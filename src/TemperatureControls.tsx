import { AlertDialog, Button, Stack, Text, TextField } from "@codeui/solid";
import { createSignal, Show } from "solid-js";
import { setTemperatures } from "./api.ts";
import { HEATERS, type Heater, type Targets } from "./heat.ts";
import type { PrinterSnapshot, Status } from "./types.ts";
import { unwrap } from "./unwrap.ts";
import { Group } from "./ui";

/** How close to its target a heater counts as there, in °C. */
const AT_TARGET = 2;

function describe(targets: Targets) {
  return (Object.keys(targets) as Heater[])
    .map((h) => `${HEATERS[h].name} to ${targets[h] ? `${targets[h]} °C` : "off"}`)
    .join(", ");
}

function Temperature(props: {
  name: string;
  current?: number;
  target?: number;
  /** A sensor without a heater: shows this instead of a target. */
  note?: string;
  heater?: Heater;
  disabled?: boolean;
  onSet?: (value: number) => void;
}) {
  // Null until the user types, so the field follows the printer's target.
  const [draft, setDraft] = createSignal<string | null>(null);
  const current = () => String(Math.round(props.target ?? 0));
  const parsed = () => (/^\d{1,3}$/.test(draft() ?? "") ? Number(draft()) : null);
  const edited = () => parsed() !== null && draft() !== current();
  const deg = (n?: number) => (n === undefined ? "-" : (Math.round(n * 10) / 10).toFixed(1));
  const ratio = () => {
    const { current, target } = props;
    return current !== undefined && target ? Math.min(100, (current / target) * 100) : 0;
  };
  const state = () => {
    const { current, target } = props;
    if (current === undefined || !target) return { tone: "off", text: "Heater off" };
    const gap = target - current;
    if (gap > AT_TARGET) return { tone: "heating", text: `Heating · ${Math.round(gap)} °C to go` };
    if (gap < -AT_TARGET) return { tone: "heating", text: "Cooling down" };
    return { tone: "ready", text: "At target" };
  };
  return (
    <div class="tile temp">
      <Text tone="muted" size="xs">
        {props.name}
      </Text>
      <Text class="value reading" weight="semibold">
        {deg(props.current)} °C
      </Text>
      <div
        class={`meter ${state().tone}`}
        role="progressbar"
        aria-label={`${props.name} temperature against its target`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio())}
      >
        <div style={{ width: `${ratio()}%` }} />
      </div>
      <Show
        when={props.heater}
        fallback={
          <Text tone="muted" size="xs">
            Read only
          </Text>
        }
      >
        {(heater) => (
          <form
            class="target"
            onSubmit={(event) => {
              event.preventDefault();
              const n = parsed();
              if (props.disabled || n === null || !edited()) return;
              props.onSet?.(Math.min(HEATERS[heater()].max, n));
              setDraft(null);
            }}
          >
            <TextField
              aria-label={`${props.name} target`}
              inputmode="numeric"
              autocomplete="off"
              maxlength={3}
              value={draft() ?? current()}
              disabled={props.disabled}
              validationState={draft() !== null && parsed() === null ? "invalid" : undefined}
              onChange={(next) => setDraft(next.replace(/\D/g, ""))}
            />
            <Text tone="muted">°C</Text>
            <Show when={edited()}>
              <Button type="submit" variant="primary" size="md" disabled={props.disabled}>
                Set
              </Button>
            </Show>
          </form>
        )}
      </Show>
      <Text tone="muted" size="xs">
        {props.note ?? state().text}
      </Text>
    </div>
  );
}

/** Nozzle, bed and chamber. Every change of a target is confirmed first. */
export function Temperatures(props: {
  printer: PrinterSnapshot;
  status: Status;
  onDone: () => Promise<void>;
}) {
  const [ask, setAsk] = createSignal<Targets | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const locked = () => busy() || !props.printer.actions.includes("temperature");
  const printing = () => props.printer.actions.some((a) => a === "pause" || a === "resume");
  const apply = async (targets: Targets) => {
    setBusy(true);
    setError("");
    try {
      await unwrap(setTemperatures(targets));
      await props.onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Group title="Temperatures" class="major">
      <div class="inline-row">
        <Button
          class="outline"
          ghost
          size="md"
          disabled={locked()}
          onClick={() => setAsk({ nozzle: 0, bed: 0 })}
        >
          Cool down
        </Button>
      </div>
      <div class="tiles temps">
        <Temperature
          name="Nozzle"
          heater="nozzle"
          current={props.status.TempOfNozzle}
          target={props.status.TempTargetNozzle}
          disabled={locked()}
          onSet={(nozzle) => setAsk({ nozzle })}
        />
        <Temperature
          name="Bed"
          heater="bed"
          current={props.status.TempOfHotbed}
          target={props.status.TempTargetHotbed}
          disabled={locked()}
          onSet={(bed) => setAsk({ bed })}
        />
        <Temperature name="Chamber" current={props.status.TempOfBox} note="No chamber heater" />
      </div>
      <Show when={error()}>
        <Text tone="danger" role="alert">
          {error()}
        </Text>
      </Show>
      <AlertDialog open={ask() !== null} onOpenChange={(open) => !open && setAsk(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay />
          <AlertDialog.Content>
            <AlertDialog.Title>Change temperature?</AlertDialog.Title>
            <AlertDialog.Description>
              {describe(ask() ?? {})}.
              {printing() ? " A print is in progress: a wrong temperature can ruin it." : ""}
            </AlertDialog.Description>
            <Stack direction="row" gap="2" justify="end">
              <AlertDialog.CloseButton>Cancel</AlertDialog.CloseButton>
              <Button
                variant="primary"
                onClick={() => {
                  const targets = ask();
                  setAsk(null);
                  if (targets) void apply(targets);
                }}
              >
                Confirm
              </Button>
            </Stack>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog>
    </Group>
  );
}
