import { SegmentedControl, SegmentedControlItem, Slider, Switch, Text } from "@codeui/solid";
import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { tunePrinter } from "./api.ts";
import { FANS, SPEED_PRESETS, type Fan, type Tuning } from "./tuning.ts";
import type { PrinterSnapshot } from "./types.ts";
import { unwrap } from "./unwrap.ts";
import { FAN_NAMES, Group } from "./ui";

/** How long the arrow keys must rest before the fan speed is sent. */
const KEY_IDLE_MS = 500;
/** How long to wait for the status to show a change before trusting the status again. */
const CONFIRM_MS = 8000;

/** Chamber light, print speed preset and the three fans. */
export function TuningControls(props: { printer: PrinterSnapshot; onDone: () => Promise<void> }) {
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
  const status = () => props.printer.status;
  const reported = (change: Tuning) =>
    change.kind === "light"
      ? Boolean(status()?.LightStatus?.SecondLight)
      : change.kind === "speed"
        ? status()?.PrintInfo?.PrintSpeedPct
        : status()?.CurrentFanSpeed?.[change.fan];

  createEffect(
    () => {
      const change = pending();
      return change !== null && reported(change) === change.value;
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
    if (sending || reported(change) === change.value) return;
    sending = true;
    setPending(change);
    setError("");
    try {
      await unwrap(tunePrinter(change));
      await props.onDone();
    } catch (e) {
      release();
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const locked = (kind: Tuning["kind"]) =>
    pending() !== null || !props.printer.actions.includes(kind);

  const light = () => {
    const change = pending();
    return change?.kind === "light" ? change.value : Boolean(status()?.LightStatus?.SecondLight);
  };
  const speed = () => {
    const change = pending();
    return change?.kind === "speed" ? change.value : status()?.PrintInfo?.PrintSpeedPct;
  };
  const fan = (name: Fan) => {
    const change = pending();
    return change?.kind === "fan" && change.fan === name
      ? change.value
      : (status()?.CurrentFanSpeed?.[name] ?? 0);
  };

  return (
    <>
      <Show when={error()}>
        <Text tone="danger" role="alert" class="tuning-error">
          {error()}
        </Text>
      </Show>
      <Group title="Print speed" class="major">
        <SegmentedControl
          aria-label="Print speed"
          fluid
          // A speed that is not a preset (set elsewhere) selects nothing.
          value={String(speed() ?? "")}
          disabled={locked("speed")}
          onChange={(value) => void send({ kind: "speed", value: Number(value) })}
        >
          <For each={SPEED_PRESETS}>
            {(preset) => (
              <SegmentedControlItem value={String(preset.pct)}>{preset.name}</SegmentedControlItem>
            )}
          </For>
        </SegmentedControl>
        <Text tone="muted" size="xs">
          {props.printer.actions.includes("speed")
            ? `Current: ${speed() ?? "-"} %`
            : "Available while a print is running."}
        </Text>
      </Group>
      <Group title="Light" class="minor">
        <Switch
          label="Chamber light"
          checked={light()}
          disabled={locked("light")}
          onChange={(value) => void send({ kind: "light", value })}
        />
      </Group>
      <Group title="Fans" class="full">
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
              if (value !== null) void send({ kind: "fan", fan: name, value });
            };
            onCleanup(() => clearTimeout(idle));
            // For a key press `onChangeEnd` only fires on blur, so send once the keys rest.
            return (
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
                  value={drag() ?? fan(name)}
                  disabled={locked("fan")}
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
      </Group>
    </>
  );
}
