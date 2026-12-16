import { Button, Slider, Switch, Text } from "@codeui/solid";
import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { tunePrinter } from "./api.ts";
import { FANS, SPEED_PRESETS, type Fan, type Tuning } from "./tuning.ts";
import type { PrinterSnapshot, Status } from "./types.ts";
import { unwrap } from "./unwrap.ts";
import { FAN_NAMES } from "./ui";

/** How long the arrow keys must rest before the fan speed is sent. */
const KEY_IDLE_MS = 500;
/** How long to wait for the status to show a change before trusting the status again. */
const CONFIRM_MS = 8000;

function shows(status: Status | null | undefined, change: Tuning) {
  switch (change.kind) {
    case "light":
      return Boolean(status?.LightStatus?.SecondLight) === change.value;
    case "speed":
      return status?.PrintInfo?.PrintSpeedPct === change.value;
    case "fan":
      return status?.CurrentFanSpeed?.[change.fan] === change.value;
    case "fansOff":
      return FANS.every((fan) => status?.CurrentFanSpeed?.[fan] === 0);
  }
}

/** The state shared by the tuning controls, which sit in different cards. */
export function createTuning(printer: () => PrinterSnapshot | null, onDone: () => Promise<void>) {
  // A change the status does not show yet. Everything is locked meanwhile: a fan command
  // carries all three fans, so one built on the old status would undo this change.
  const [pending, setPending] = createSignal<Tuning | null>(null);
  const [error, setError] = createSignal("");
  // Signal writes are batched, so `pending` alone would let two changes in one tick through.
  let sending = false;
  const release = () => {
    sending = false;
    setPending(null);
  };
  const status = () => printer()?.status;

  createEffect(
    () => {
      const change = pending();
      return change !== null && shows(status(), change);
    },
    (confirmed) => {
      if (confirmed) release();
    },
  );
  createEffect(pending, (change) => {
    if (!change) return;
    const timer = setTimeout(release, CONFIRM_MS);
    return () => clearTimeout(timer);
  });

  const send = async (change: Tuning) => {
    if (sending || shows(status(), change)) return;
    sending = true;
    setPending(change);
    setError("");
    try {
      await unwrap(tunePrinter(change));
      await onDone();
    } catch (e) {
      release();
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return {
    send,
    error,
    locked: (action: "light" | "speed" | "fan") =>
      pending() !== null || !printer()?.actions.includes(action),
    light: () => {
      const change = pending();
      return change?.kind === "light" ? change.value : Boolean(status()?.LightStatus?.SecondLight);
    },
    speed: () => {
      const change = pending();
      return change?.kind === "speed" ? change.value : status()?.PrintInfo?.PrintSpeedPct;
    },
    fan: (name: Fan) => {
      const change = pending();
      if (change?.kind === "fansOff") return 0;
      return change?.kind === "fan" && change.fan === name
        ? change.value
        : (status()?.CurrentFanSpeed?.[name] ?? 0);
    },
  };
}

type Controller = ReturnType<typeof createTuning>;

export function TuningError(props: { tuning: Controller }) {
  return (
    <Show when={props.tuning.error()}>
      <Text tone="danger" role="alert">
        {props.tuning.error()}
      </Text>
    </Show>
  );
}

export function SpeedMode(props: { tuning: Controller }) {
  // Plain buttons on purpose: a SegmentedControl selects its first option by itself when
  // the value matches none, and calls onChange, which would send Silent to the printer.
  return (
    <div class="inline-row">
      <Text tone="muted" size="xs">
        Speed mode
      </Text>
      <div class="choices" role="group" aria-label="Speed mode">
        <For each={SPEED_PRESETS}>
          {(preset) => (
            <Button
              size="md"
              variant="secondary"
              ghost={props.tuning.speed() !== preset.pct}
              aria-pressed={props.tuning.speed() === preset.pct ? "true" : "false"}
              disabled={props.tuning.locked("speed")}
              onClick={() => void props.tuning.send({ kind: "speed", value: preset.pct })}
            >
              {preset.name} {preset.pct}%
            </Button>
          )}
        </For>
      </div>
    </div>
  );
}

export function LightSwitch(props: { tuning: Controller }) {
  return (
    <div class="tile inline switch-row">
      <Switch
        label="Chamber light"
        checked={props.tuning.light()}
        disabled={props.tuning.locked("light")}
        onChange={(value) => void props.tuning.send({ kind: "light", value })}
      />
    </div>
  );
}

export function FansOff(props: { tuning: Controller }) {
  return (
    <Button
      class="outline"
      ghost
      disabled={props.tuning.locked("fan") || FANS.every((f) => props.tuning.fan(f) === 0)}
      onClick={() => void props.tuning.send({ kind: "fansOff" })}
    >
      All off
    </Button>
  );
}

export function FanSliders(props: { tuning: Controller }) {
  return (
    <For each={FANS}>
      {(name) => {
        // Set while the thumb is moving, so a status poll does not pull it back.
        const [drag, setDrag] = createSignal<number | null>(null);
        let idle: ReturnType<typeof setTimeout> | undefined;
        let draft: number | null = null;
        const commit = () => {
          clearTimeout(idle);
          const value = draft;
          draft = null;
          setDrag(null);
          if (value !== null) void props.tuning.send({ kind: "fan", fan: name, value });
        };
        onCleanup(() => clearTimeout(idle));
        return (
          // For a key press `onChangeEnd` only fires on blur, so send once the keys rest.
          <div
            onKeyUp={() => {
              clearTimeout(idle);
              idle = setTimeout(commit, KEY_IDLE_MS);
            }}
          >
            <Slider
              label={FAN_NAMES[name]}
              showValue
              getValueLabel={({ values }) => `${values[0]}%`}
              step={10}
              value={drag() ?? props.tuning.fan(name)}
              disabled={props.tuning.locked("fan")}
              onChange={(value) => {
                draft = value;
                setDrag(value);
              }}
              onChangeEnd={commit}
            />
          </div>
        );
      }}
    </For>
  );
}
