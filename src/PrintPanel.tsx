import {
  AlertDialog,
  Button,
  Checkbox,
  FileField,
  Progress,
  SegmentedControl,
  SegmentedControlItem,
  Select,
  Spinner,
  Stack,
  Text,
} from "@codeui/solid";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { getCanvas } from "./api.ts";
import { readTools, type Tool } from "./gcode.ts";
import type { Action } from "./server/commands.ts";
import type { Progress as Step } from "./server/upload.ts";
import { closestSlot, slots, slotWarning, type Slot } from "./slots.ts";
import { Dot, Group } from "./ui";
import { unwrap } from "./unwrap.ts";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Sends the file to the app, which uploads and starts it, and reports each step. */
async function send(query: URLSearchParams, file: File, report: (step: Step) => void) {
  const response = await fetch(`/upload?${query}`, { method: "POST", body: file });
  if (!response.ok || !response.body) {
    const { error } = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? `the server answered ${response.status}`);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  let finished = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop()!;
    for (const line of lines) {
      const step = JSON.parse(line) as Step;
      if ("error" in step) throw new Error(step.error);
      finished ||= step.phase === "done";
      report(step);
    }
  }
  if (!finished) throw new Error("the connection was lost: check the printer before trying again");
}

type Loaded = { tools?: Tool[]; trays?: Slot[]; trayError?: string; error?: string };

/** Choose a G-code file, its options and its CANVAS trays, and print it. */
export function PrintPanel(props: { actions: Action[]; canvas: boolean }) {
  const [file, setFile] = createSignal<File | null>(null);
  const [loaded, setLoaded] = createSignal<Loaded>({});
  const [chosen, setChosen] = createSignal<Record<number, string>>({});
  const [leveling, setLeveling] = createSignal(false);
  const [timelapse, setTimelapse] = createSignal(false);
  const [plate, setPlate] = createSignal("0");
  const [step, setStep] = createSignal<Step | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [started, setStarted] = createSignal("");
  const [reload, setReload] = createSignal(0);

  // A memo: `props.canvas` is read from a status that is replaced on every poll.
  const hasCanvas = createMemo(() => props.canvas);

  createEffect(
    () => [file(), hasCanvas(), reload()] as const,
    ([selected, canvas]) => {
      setLoaded(() => ({}));
      setChosen(() => ({}));
      if (!selected) return;
      let stale = false;
      const trays = canvas
        ? unwrap(getCanvas()).then(
            (c) => ({ trays: slots(c) }),
            (e) => ({ trayError: message(e) }),
          )
        : Promise.resolve({});
      Promise.all([readTools(selected), trays]).then(
        ([tools, found]) => {
          if (!stale) setLoaded(() => ({ tools, ...found }));
        },
        (e) => {
          if (!stale) setLoaded(() => ({ error: message(e) }));
        },
      );
      return () => {
        stale = true;
      };
    },
  );

  const trays = () => loaded().trays ?? [];
  const trayFor = (tool: Tool) =>
    trays().find((s) => s.label === chosen()[tool.tool]) ?? closestSlot(tool, trays());
  /** With CANVAS trays to choose from, every tool needs one. */
  const unmapped = () => trays().length > 0 && (loaded().tools ?? []).some((t) => !trayFor(t));
  const idle = () => props.actions.includes("start");
  const ready = () => Boolean(file() && loaded().tools) && !unmapped() && idle() && !busy();

  const print = async () => {
    const selected = file();
    if (!selected) return;
    const map =
      trays().length === 0
        ? []
        : (loaded().tools ?? []).map((tool) => {
            const { canvas_id, tray_id } = trayFor(tool)!;
            return { t: tool.tool, canvas_id, tray_id };
          });
    const query = new URLSearchParams({
      name: selected.name,
      leveling: leveling() ? "1" : "0",
      timelapse: timelapse() ? "1" : "0",
      plate: plate(),
      slots: JSON.stringify(map),
    });
    setBusy(true);
    setError("");
    setStarted("");
    try {
      await send(query, selected, setStep);
      setStarted(selected.name);
    } catch (e) {
      setError(message(e));
    } finally {
      setStep(null);
      setBusy(false);
    }
  };

  const sent = () => {
    const s = step();
    return s && "phase" in s && s.phase === "uploading" ? (100 * s.sent) / s.total : undefined;
  };
  const doing = () => {
    const s = step();
    if (!s || !("phase" in s)) return "Sending the file to Carbon Cockpit…";
    if (s.phase === "uploading") return "Sending the file to the printer…";
    if (s.phase === "checking") return "The printer is checking the file…";
    return "Starting the print…";
  };

  return (
    <Group title="Print a file" class="full">
      <FileField
        label="G-code file"
        accept=".gcode"
        disabled={busy()}
        onFileChange={({ acceptedFiles }) => {
          setFile(acceptedFiles[0] ?? null);
          setError("");
          setStarted("");
        }}
      />
      <Show when={loaded().error}>
        <Text tone="danger">{loaded().error}</Text>
      </Show>
      <Show when={file() && !loaded().tools && !loaded().error}>
        <Stack direction="row" gap="2" align="center">
          <Spinner label="Reading the file" />
          <Text tone="muted">Reading the file…</Text>
        </Stack>
      </Show>

      <Show when={props.canvas && loaded().tools}>
        <Stack gap="2">
          <div class="group-header">
            <Text as="h3" weight="medium">
              CANVAS trays
            </Text>
            <span class="spacer" />
            <Button
              variant="secondary"
              size="md"
              disabled={busy()}
              onClick={() => setReload((n) => n + 1)}
            >
              Read trays again
            </Button>
          </div>
          <Show when={loaded().trayError}>
            <Text tone="danger">
              The trays could not be read ({loaded().trayError}). The printer will use its own
              order.
            </Text>
          </Show>
          <Show when={trays().length > 0}>
            <For each={loaded().tools}>
              {(tool) => (
                <div class="tile">
                  <div class="slot-head">
                    <Dot color={tool.color} />
                    <Text weight="medium">
                      T{tool.tool}
                      {tool.type ? ` · ${tool.type}` : ""}
                    </Text>
                    <span aria-hidden="true">→</span>
                    <Dot color={trayFor(tool)?.color} />
                    <div class="tray-select">
                      <Select
                        aria-label={`Tray for T${tool.tool}`}
                        placeholder="Choose a tray"
                        options={trays().map((s) => s.label)}
                        value={trayFor(tool)?.label ?? null}
                        disabled={busy()}
                        onChange={(value) => {
                          if (value) setChosen((c) => ({ ...c, [tool.tool]: value }));
                        }}
                      />
                    </div>
                  </div>
                  <Show when={trayFor(tool) && slotWarning(tool, trayFor(tool)!)}>
                    {(warning) => (
                      <Text tone="danger" size="xs">
                        {warning()}
                      </Text>
                    )}
                  </Show>
                </div>
              )}
            </For>
          </Show>
        </Stack>
      </Show>

      <Checkbox
        label="Level the bed first"
        checked={leveling()}
        disabled={busy()}
        onChange={setLeveling}
      />
      <Checkbox
        label="Record a timelapse"
        checked={timelapse()}
        disabled={busy()}
        onChange={setTimelapse}
      />
      <div class="row">
        <Text weight="medium">Build plate</Text>
        <span class="spacer" />
        <SegmentedControl
          aria-label="Build plate"
          class="segments"
          size="md"
          value={plate()}
          onChange={setPlate}
        >
          <SegmentedControlItem value="0">Textured PEI</SegmentedControlItem>
          <SegmentedControlItem value="1">Smooth</SegmentedControlItem>
        </SegmentedControl>
      </div>

      <AlertDialog>
        <AlertDialog.Trigger as={Button} variant="primary" size="lg" disabled={!ready()}>
          Upload and print…
        </AlertDialog.Trigger>
        <AlertDialog.Portal>
          <AlertDialog.Overlay />
          {/* Cancel comes first, so it takes the initial focus and Enter does not start a print. */}
          <AlertDialog.Content>
            <AlertDialog.Title>Start printing?</AlertDialog.Title>
            <AlertDialog.Description>
              {file()?.name} will be sent to the printer and started. Make sure the build plate is
              clear.
            </AlertDialog.Description>
            <Stack direction="row" gap="2" justify="end">
              <AlertDialog.CloseButton>Cancel</AlertDialog.CloseButton>
              <AlertDialog.CloseButton as={Button} variant="primary" onClick={() => void print()}>
                Start print
              </AlertDialog.CloseButton>
            </Stack>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog>
      <Show when={!idle() && !busy()}>
        <Text tone="muted">A print can start only while the printer is connected and idle.</Text>
      </Show>
      <Show when={busy()}>
        <Stack gap="1" role="status">
          <Text>{doing()}</Text>
          <Show when={sent() !== undefined} fallback={<Spinner label={doing()} />}>
            <Progress aria-label="Upload progress" value={sent()} showValue />
          </Show>
          <Text tone="muted" size="xs">
            Keep this page open: closing it cancels the print.
          </Text>
        </Stack>
      </Show>
      <Show when={started()}>
        <Text role="status">The printer started {started()}.</Text>
      </Show>
      <Show when={error()}>
        <Text tone="danger" role="alert">
          {error()}
        </Text>
      </Show>
    </Group>
  );
}
