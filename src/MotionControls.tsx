import {
  Button,
  DataList,
  SegmentedControl,
  SegmentedControlItem,
  Statistic,
  StatisticGroup,
  Text,
} from "@codeui/solid";
import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { movePrinter, setTemperatures } from "./api.ts";
import { AXES, JOG_STEPS, MAX_STEP_TO_NOZZLE, type Axis, type Move } from "./motion.ts";
import type { PrinterSnapshot } from "./types.ts";
import { label, MACHINE_STATUS } from "./labels.ts";
import { unwrap } from "./unwrap.ts";
import { Group, HomeIcon } from "./ui";

/** Jog and homing. `position` formats the coordinate of an axis; `zOffset` is in mm. */
export function MoveControls(props: {
  printer: PrinterSnapshot;
  position: (index: number) => string;
  zOffset: string;
  onDone: () => Promise<void>;
}) {
  const [step, setStep] = createSignal(10);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  // Signal writes are batched, so `busy` alone would let two clicks in one tick through.
  let sending = false;
  const idle = () => props.printer.actions.includes("jog");
  const locked = () => busy() || !idle();
  const homing = () => props.printer.status?.CurrentStatus?.includes(9) ?? false;
  // A remote home stalls until the printer gets a nozzle temperature command (docs/CONTROLS.md).
  // Only offered while the heater is off: once it heats, the printer is getting on with it.
  const stalled = () => homing() && props.printer.status?.TempTargetNozzle === 0;
  const run = async (command: () => Promise<unknown>) => {
    if (sending) return;
    sending = true;
    setBusy(true);
    setError("");
    try {
      await command();
      await props.onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      sending = false;
      setBusy(false);
    }
  };
  const send = (move: Move) => run(() => unwrap(movePrinter(move)));
  const Jog = (p: { axis: Axis; sign: 1 | -1; hint?: string; children: JSX.Element }) => (
    <Button
      variant="secondary"
      class={`jog ${p.axis.toLowerCase()}${p.sign > 0 ? "-plus" : "-minus"}`}
      aria-label={`${p.axis} ${p.sign > 0 ? "plus" : "minus"}${p.hint ? `, ${p.hint}` : ""}`}
      title={p.hint}
      disabled={locked() || (p.axis === "Z" && p.sign * step() < -MAX_STEP_TO_NOZZLE)}
      onClick={() => void send({ kind: "jog", axis: p.axis, step: p.sign * step() })}
    >
      {p.children}
    </Button>
  );
  return (
    <Group
      title="Move"
      class="major"
      action={
        <div class="inline-row">
          <Text tone="muted" size="xs">
            Step (mm)
          </Text>
          <SegmentedControl
            aria-label="Step size in mm"
            class="segments"
            size="md"
            value={String(step())}
            onChange={(value) => setStep(Number(value))}
          >
            <For each={JOG_STEPS}>
              {(mm) => <SegmentedControlItem value={String(mm)}>{mm}</SegmentedControlItem>}
            </For>
          </SegmentedControl>
        </div>
      }
    >
      <div class="move">
        <div class="pad">
          <Text tone="muted" size="xs">
            X / Y
          </Text>
          <div class="pad-xy">
            <Jog axis="Y" sign={1}>
              Y+
            </Jog>
            <Jog axis="X" sign={-1}>
              X−
            </Jog>
            <Button
              variant="primary"
              class="jog home"
              aria-label="Home all axes"
              title="Home all axes"
              disabled={locked()}
              onClick={() => void send({ kind: "home", axis: "XYZ" })}
            >
              <HomeIcon />
            </Button>
            <Jog axis="X" sign={1}>
              X+
            </Jog>
            <Jog axis="Y" sign={-1}>
              Y−
            </Jog>
          </div>
        </div>
        <div class="pad">
          <Text tone="muted" size="xs">
            Z (bed)
          </Text>
          {/* On this printer the bed is the Z axis: Z− raises it toward the nozzle. */}
          <div class="pad-z">
            <Jog axis="Z" sign={-1} hint="bed up">
              Z−
            </Jog>
            <Button
              variant="secondary"
              class="jog"
              aria-label="Home Z"
              title="Home Z"
              disabled={locked()}
              onClick={() => void send({ kind: "home", axis: "Z" })}
            >
              <HomeIcon />
            </Button>
            <Jog axis="Z" sign={1} hint="bed down">
              Z+
            </Jog>
          </div>
        </div>
        <div class="move-side">
          <Text tone="muted" size="xs">
            Position
          </Text>
          <StatisticGroup label="Position" minItemWidth="6.5rem">
            <For each={AXES}>
              {(axis, i) => <Statistic label={axis} value={props.position(i())} unit="mm" />}
            </For>
          </StatisticGroup>
          <DataList>
            <DataList.Item label="Z offset">{props.zOffset} mm</DataList.Item>
          </DataList>
          <div class="move-homes">
            <For each={["X", "Y"] as const}>
              {(axis) => (
                <Button
                  variant="secondary"
                  size="md"
                  disabled={locked()}
                  onClick={() => void send({ kind: "home", axis })}
                >
                  Home {axis}
                </Button>
              )}
            </For>
          </div>
          <Show
            when={idle()}
            fallback={
              <div class="notice">
                Movement is locked until the printer is idle. It reports:{" "}
                {(props.printer.status?.CurrentStatus ?? [])
                  .map((n) => label(MACHINE_STATUS, n))
                  .join(", ") || "nothing"}
                .
              </div>
            }
          >
            <Text tone="muted" size="xs">
              Z− raises the bed toward the nozzle, at most {MAX_STEP_TO_NOZZLE} mm at a time. Homing
              any axis heats the nozzle to 140 °C: clear the bed first.
            </Text>
          </Show>
          <Show when={stalled()}>
            <Text tone="muted" size="xs">
              If nothing moves, the printer is waiting for a nozzle temperature. This sets it to 40
              °C; the printer then heats to 140 °C to finish homing and turns the heater off.
            </Text>
            <div>
              <Button
                variant="primary"
                size="md"
                disabled={busy()}
                onClick={() => void run(() => unwrap(setTemperatures({ nozzle: 40 })))}
              >
                Continue homing
              </Button>
            </div>
          </Show>
          <Show when={error()}>
            <Text tone="danger" role="alert">
              {error()}
            </Text>
          </Show>
        </div>
      </div>
    </Group>
  );
}
