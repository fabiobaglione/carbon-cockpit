import {
  Badge,
  Button,
  Checkbox,
  DataList,
  IconButton,
  Island,
  IslandContent,
  Progress,
  Skeleton,
  Spinner,
  Stack,
  Text,
  TextField,
  Dialog,
  DialogPanelContent,
  DialogPanelFooter,
} from "@codeui/solid";
import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import "./index.css";
import { unwrap } from "./unwrap.ts";
import {
  findPrinters,
  getCanvas,
  getErrors,
  getMessages,
  getPrinter,
  saveSettings,
} from "./api.ts";
import type { Discovered } from "./server/printer.ts";
import { type Canvas, type LogEntry, type PrinterSnapshot } from "./types";
import { PrintControls } from "./PrintControls";
import { createLoader, LoadButton } from "./LoadTray";
import {
  createTuning,
  FanSliders,
  FansOff,
  LightSwitch,
  SpeedMode,
  TuningError,
} from "./TuningControls";
import { DebugLog } from "./DebugLog";
import { Temperatures } from "./TemperatureControls";
import { MoveControls } from "./MotionControls";
import { SPEED_PRESETS } from "./tuning.ts";
import { Dot, Group, Section, SettingsIcon } from "./ui";
import { PrintPanel } from "./PrintPanel";
import { PrinterErrors, PrinterInfo } from "./PrinterInfo";
import { fmt, label, MACHINE_STATUS, PRINT_ERROR, PRINT_STATUS, progress } from "./labels";

const POLL_MS = 2000;

/** Placeholder islands that keep the layout steady while the first snapshot loads. */
function LoadingIslands() {
  return (
    <div class="grid" aria-busy="true">
      <For each={["Print", "Temperatures", "Fans", "Lights"]}>
        {(title) => (
          <Group title={title}>
            <Skeleton height="1.25rem" width="60%" />
            <Skeleton height="5rem" radius="var(--cui-radius-md)" />
          </Group>
        )}
      </For>
    </div>
  );
}

type Loaded<T> = { data?: T; error?: string };

/**
 * Loads once per connected printer, and again when `again` changes: never polled, and shared by
 * every view that shows it.
 */
function createProbe<T>(link: () => string | null, load: () => Promise<T>, again: () => unknown) {
  const [state, setState] = createSignal<Loaded<T>>({});
  let last: string | null = null;
  createEffect(
    () => [link(), again()] as const,
    ([ip]) => {
      // Another printer: drop what the old one said. The same one: keep it until the new read.
      if (ip !== last) setState(() => ({}));
      last = ip;
      if (!ip) return;
      let stale = false;
      load().then(
        (data) => {
          if (!stale) setState(() => ({ data }));
        },
        (e) => {
          if (!stale) setState(() => ({ error: e instanceof Error ? e.message : String(e) }));
        },
      );
      return () => {
        stale = true;
      };
    },
  );
  return state;
}

/** The loading and error states of a probe, and its content once it arrived. */
function Probed<T>(props: { state: Loaded<T>; children: (data: T) => JSX.Element }) {
  return (
    <>
      <Show when={props.state.error}>
        <Text tone="danger">{props.state.error}</Text>
      </Show>
      <Show when={props.state.data === undefined && !props.state.error}>
        <Skeleton height="10rem" radius="var(--cui-radius-md)" aria-busy="true" />
      </Show>
      <Show when={props.state.data !== undefined}>{props.children(props.state.data as T)}</Show>
    </>
  );
}

function trays(canvas: Canvas) {
  return (canvas.canvas_list ?? []).flatMap((unit, u) =>
    unit.connected === 0
      ? []
      : (unit.tray_list ?? []).map((t) => ({
          ...t,
          canvas_id: unit.canvas_id ?? u,
          inUse:
            t.status === 2 ||
            (canvas.active_canvas_id === u && canvas.active_tray_id === t.tray_id),
        })),
  );
}

type Tray = ReturnType<typeof trays>[number];

const trayName = (t: Tray) => t.filament_name || t.filament_type || "Empty";

/** Trays of every CANVAS unit, in full: the Filament view. */
function CanvasTrays(props: {
  canvas: Canvas;
  canLoad: boolean;
  loader: ReturnType<typeof createLoader>;
}) {
  const list = createMemo(() => trays(props.canvas));
  const range = (t: Tray) =>
    t.max_nozzle_temp ? `${t.min_nozzle_temp ?? "?"}–${t.max_nozzle_temp} °C` : "";
  return (
    <div class="slots">
      <For each={list()} fallback={<Text tone="muted">No connected CANVAS unit.</Text>}>
        {(t) => (
          <div class={t.inUse ? "tile slot in-use" : "tile slot"}>
            <div class="slot-head">
              <Dot color={t.filament_color} large />
              <Stack gap="0" style={{ "min-width": 0 }}>
                <Text weight="semibold">
                  Slot {(t.tray_id ?? 0) + 1} · {trayName(t)}
                </Text>
                <Text tone="muted" size="xs">
                  {[t.brand, t.filament_type, range(t)].filter(Boolean).join(" · ")}
                </Text>
              </Stack>
              <span class="spacer" />
              <Badge tone={t.inUse ? "success" : "neutral"}>
                {t.inUse ? "In use" : t.status ? "Loaded" : "Empty"}
              </Badge>
              <LoadButton
                name={`slot ${(t.tray_id ?? 0) + 1} · ${trayName(t)}`}
                disabled={!props.canLoad || props.loader.busy() || !t.status || t.inUse}
                onConfirm={() => props.loader.load(t.canvas_id, t.tray_id ?? 0)}
              />
            </div>
          </div>
        )}
      </For>
    </div>
  );
}

/** The dashboard summary of the trays, under the camera. */
function SpoolStrip(props: { canvas: Canvas }) {
  const list = createMemo(() => trays(props.canvas));
  return (
    <div class="spools">
      <For each={list()} fallback={<Text tone="muted">No connected CANVAS unit.</Text>}>
        {(t) => (
          <div class={t.inUse ? "tile slot in-use" : "tile slot"}>
            <div class="slot-head">
              <Dot color={t.filament_color} large />
              <Stack gap="0" style={{ "min-width": 0 }}>
                <Text weight="semibold">{trayName(t)}</Text>
                <Text tone="muted" size="xs">
                  Slot {(t.tray_id ?? 0) + 1}
                  {t.inUse ? ", in use" : t.status ? "" : ", empty"}
                </Text>
              </Stack>
            </div>
          </div>
        )}
      </For>
    </div>
  );
}

/** The tray that is feeding the printer now, as a small card. */
function CurrentFilament(props: { canvas?: Canvas }) {
  const active = () => (props.canvas ? trays(props.canvas).find((t) => t.inUse) : undefined);
  return (
    <Show when={active()} fallback={<Text tone="muted">No filament in use.</Text>}>
      {(t) => (
        <div class="tile slot in-use">
          <div class="slot-head">
            <Dot color={t().filament_color} large />
            <Stack gap="0" style={{ "min-width": 0 }}>
              <Text weight="semibold">
                Slot {(t().tray_id ?? 0) + 1} · {trayName(t())}
              </Text>
              <Text tone="muted" size="xs">
                {[
                  t().brand,
                  t().filament_type,
                  t().max_nozzle_temp
                    ? `${t().min_nozzle_temp ?? "?"}–${t().max_nozzle_temp} °C`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </Stack>
          </div>
        </div>
      )}
    </Show>
  );
}

function AutoRefill(props: { canvas?: Canvas }) {
  return (
    <Show when={props.canvas?.auto_refill !== undefined}>
      <Text tone="muted" size="xs">
        Auto refill {props.canvas?.auto_refill ? "on" : "off"}
      </Text>
    </Show>
  );
}

const VIEWS = ["dashboard", "print", "control", "filament", "debug"] as const;
type View = (typeof VIEWS)[number];
const VIEW_NAMES: Record<View, string> = {
  dashboard: "Dashboard",
  print: "Print",
  control: "Control",
  filament: "Filament",
  debug: "Debug",
};

function Settings(props: {
  open: boolean;
  printer: PrinterSnapshot | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Null until the user types, so each field starts from the current value.
  const [draft, setDraft] = createSignal<string | null>(null);
  const [boardId, setBoardId] = createSignal<string | null>(null);
  const [whitelist, setWhitelist] = createSignal<boolean | null>(null);
  const [hosts, setHosts] = createSignal<string | null>(null);
  const [share, setShare] = createSignal<boolean | null>(null);
  const [port, setPort] = createSignal<string | null>(null);
  const ip = () => props.printer?.ip ?? "";
  const desktop = () => props.printer?.desktop;
  const allowedHosts = () => props.printer?.allowedHosts ?? [];
  const whitelisting = () => whitelist() ?? allowedHosts().length > 0;
  const hostList = () => hosts() ?? allowedHosts().join(", ");
  const sharing = () => share() ?? desktop()?.share ?? false;
  const portText = () => port() ?? String(desktop()?.port ?? "");
  // A mainboard id belongs to one printer: a new address drops it unless it was typed too.
  const mainboardId = () =>
    boardId() ??
    ((draft() ?? ip()).trim() === ip() ? (props.printer?.mainboardIdSetting ?? "") : "");
  const [error, setError] = createSignal("");
  const [saving, setSaving] = createSignal(false);
  // Null until a search has run.
  const [found, setFound] = createSignal<Discovered[] | null>(null);
  const [searching, setSearching] = createSignal(false);
  const find = async () => {
    setSearching(true);
    setFound(null);
    setError("");
    try {
      setFound(await unwrap(findPrinters()));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  };
  const edit = (set: () => void) => {
    set();
    setError("");
  };
  const reset = () => {
    setDraft(null);
    setBoardId(null);
    setWhitelist(null);
    setHosts(null);
    setShare(null);
    setPort(null);
    setFound(null);
    setError("");
  };
  const close = () => {
    reset();
    props.onClose();
  };
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    if (saving()) return;
    setSaving(true);
    setError("");
    // Stay open after sharing starts, to show the address.
    const started = sharing() && (!desktop()?.share || portText() !== String(desktop()?.port));
    try {
      await unwrap(
        saveSettings({
          ip: (draft() ?? ip()).trim(),
          mainboardId: mainboardId(),
          allowedHosts: whitelisting() ? hostList() : "",
          // Left out, not undefined: the arguments are sent as JSON.
          ...(desktop() && { sharing: { share: sharing(), port: Number(portText()) } }),
        }),
      );
      if (started) reset();
      else close();
      props.onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && close()} size="xs" title="Settings">
      <form onSubmit={save}>
        <DialogPanelContent>
          <TextField
            label="Printer IP address"
            placeholder="192.168.1.50"
            autocomplete="off"
            spellcheck={false}
            value={draft() ?? ip()}
            onChange={(value) => edit(() => setDraft(value))}
          />
          <Stack gap="3" style={{ "margin-top": "var(--cui-space-4)" }}>
            <Stack gap="2" align="start">
              <Button type="button" variant="secondary" disabled={searching()} onClick={find}>
                {searching() ? "Searching…" : "Find my printer"}
              </Button>
              <Show when={found()}>
                {(list) => (
                  <For
                    each={list()}
                    fallback={
                      <Text tone="muted" role="status">
                        No printer answered. It must be on the same network as this app's server,
                        and a firewall there can block the answers.
                      </Text>
                    }
                  >
                    {(p) => (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          edit(() => {
                            setDraft(p.MainboardIP ?? "");
                            setBoardId(p.MainboardID);
                          })
                        }
                      >
                        Use {p.Name || p.MachineName || "printer"} at {p.MainboardIP}
                      </Button>
                    )}
                  </For>
                )}
              </Show>
            </Stack>
            <TextField
              label="Printer mainboard ID (optional)"
              description="Only if the printer is not found, for example over a VPN."
              autocomplete="off"
              spellcheck={false}
              value={mainboardId()}
              onChange={(value) => edit(() => setBoardId(value))}
            />
            <Show when={desktop()}>
              {(d) => (
                <>
                  <Checkbox
                    label="Share on my network"
                    description="Open this app from other devices. Anyone on your network can then control the printer: there is no password."
                    checked={sharing()}
                    onChange={(value) => edit(() => setShare(value))}
                  />
                  <Show when={sharing()}>
                    <TextField
                      label="Port"
                      inputmode="numeric"
                      autocomplete="off"
                      value={portText()}
                      onChange={(value) => edit(() => setPort(value))}
                    />
                    <Show when={d().error}>
                      <Text tone="danger">{d().error}</Text>
                    </Show>
                    <Show
                      when={d().share && !d().error}
                      fallback={<Text tone="muted">Save to start sharing.</Text>}
                    >
                      <Text>
                        Open from other devices:{" "}
                        {d().addresses.join(" or ") || "no network connection"}
                      </Text>
                    </Show>
                  </Show>
                </>
              )}
            </Show>
            {/* The app's own window needs no whitelist: it matters once others can open it. */}
            <Show when={!desktop() || sharing()}>
              <Checkbox
                label="Whitelist an IP or domain"
                description="Allow changes when the app is opened from these addresses. Other IPs and localhost are always allowed."
                checked={whitelisting()}
                onChange={(value) => edit(() => setWhitelist(value))}
              />
              <Show when={whitelisting()}>
                <TextField
                  label="IP addresses or domains"
                  placeholder="nas.lan, printer.home"
                  description="Separate several with commas."
                  autocomplete="off"
                  spellcheck={false}
                  value={hostList()}
                  onChange={(value) => edit(() => setHosts(value))}
                />
              </Show>
            </Show>
            <Show when={error()}>
              <Text tone="danger" role="alert">
                {error()}
              </Text>
            </Show>
          </Stack>
        </DialogPanelContent>
        <DialogPanelFooter>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving()}>
            Save
          </Button>
        </DialogPanelFooter>
      </form>
    </Dialog>
  );
}

export default function App() {
  const [showSettings, setShowSettings] = createSignal(false);
  const [view, setView] = createSignal<View>("dashboard");
  const [printer, setPrinter] = createSignal<PrinterSnapshot | null>(null);
  const [error, setError] = createSignal("");
  const [messages, setMessages] = createSignal<LogEntry[]>([]);
  const [showMessages, setShowMessages] = createSignal(false);
  const [errors, setErrors] = createSignal<LogEntry[]>([]);
  const link = createMemo(() => (printer()?.connected ? printer()!.ip : null));
  let camera: HTMLImageElement | undefined;
  // A load, or a print, changes which tray is in use: read them again when the printer is done.
  const idle = createMemo(() => Boolean(printer()?.actions.includes("start")));
  const canvas = createProbe(link, () => unwrap(getCanvas()), idle);
  // A new address for every connection, so the browser never shows a stale stream.
  const feed = createMemo(() => (link() ? `/video?t=${Date.now()}` : ""));
  const [failedFeed, setFailedFeed] = createSignal("");

  onSettled(() => {
    const read = () => setView(VIEWS.find((v) => `#${v}` === location.hash) ?? "dashboard");
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  });

  const refresh = async () => {
    try {
      setPrinter(await getPrinter());
      if (showMessages()) setMessages(await getMessages());
      if (view() === "debug") setErrors(await getErrors());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const tuning = createTuning(printer, refresh);
  const loader = createLoader(refresh);

  onSettled(() => {
    void refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  });

  /** Millimetres, rounded; float noise like 1e-14 becomes 0 and never "-0". */
  const mm = (v?: number | string, digits = 2) => {
    const n = Number(v);
    return v === undefined || v === "" || !Number.isFinite(n)
      ? "-"
      : (Math.round(n * 10 ** digits) / 10 ** digits || 0).toFixed(digits);
  };
  const info = () => printer()?.status?.PrintInfo;
  /** The dashboard has its own layout once there is a status to lay out. */
  const hero = () => view() === "dashboard" && Boolean(printer()?.status);
  const updated = () => {
    const at = printer()?.statusAt;
    return at ? new Date(at).toLocaleTimeString() : "-";
  };
  const speed = () => info()?.PrintSpeedPct ?? printer()?.status?.PrintSpeed;
  /** When the print should end, as a clock time. Only while it is actually running. */
  const eta = () => {
    const at = printer()?.statusAt;
    const { TotalTicks: total, CurrentTicks: current } = info() ?? {};
    if (!at || !total || current === undefined || total <= current) return "";
    if (!printer()?.actions.includes("pause")) return "";
    const end = new Date(at + (total - current) * 1000);
    return end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };
  const left = () => {
    const { TotalTicks: total, CurrentTicks: current } = info() ?? {};
    return total && current !== undefined && total > current ? fmt(total - current) : "";
  };

  /** What the machine reports, without the state the badge already shows. */
  const machine = () =>
    (printer()?.status?.CurrentStatus ?? [])
      .map((n) => label(MACHINE_STATUS, n))
      .filter((state) => state !== label(PRINT_STATUS, info()?.Status))
      .join(", ");

  return (
    <div class="page">
      <header class="header">
        <Stack direction="row" gap="2" align="center">
          <img src="/logo.svg" alt="" width="28" height="28" />
          <Text as="h1" size="lg" weight="semibold">
            Carbon Cockpit
          </Text>
        </Stack>
        <nav class="nav" aria-label="Sections">
          <For each={VIEWS}>
            {(v) => (
              <a href={`#${v}`} aria-current={view() === v ? "page" : undefined}>
                {VIEW_NAMES[v]}
              </a>
            )}
          </For>
        </nav>
        <Show when={printer()}>
          {(p) => (
            <div class="header-end">
              <Island variant="default" class="status">
                <div class="status-content">
                  <span class="connection">
                    <span class={p().connected ? "led on" : "led"} aria-hidden="true" />
                    <Text size="xs">
                      {!p().configured
                        ? "Not configured"
                        : p().connected
                          ? "Connected"
                          : "Connecting…"}
                    </Text>
                  </span>
                  <Show when={p().status}>
                    <span class="status-divider" aria-hidden="true" />
                    <div class="status-print">
                      <div class="status-line">
                        <Text size="xs" weight="semibold">
                          {label(PRINT_STATUS, info()?.Status)}
                        </Text>
                        <Text size="xs" class="value">
                          {Math.round(progress(info()))}%
                        </Text>
                      </div>
                      <Progress size="sm" aria-label="Print progress" value={progress(info())} />
                    </div>
                  </Show>
                </div>
              </Island>
              <IconButton
                size="md"
                variant="secondary"
                aria-label="Settings"
                title="Settings"
                onClick={() => setShowSettings(true)}
              >
                <SettingsIcon />
              </IconButton>
            </div>
          )}
        </Show>
      </header>

      <Settings
        open={showSettings()}
        printer={printer()}
        onClose={() => setShowSettings(false)}
        onSaved={() => {
          setMessages([]);
          setErrors([]);
          void refresh();
        }}
      />

      <div class={hero() ? "layout hero" : "layout"}>
        <main class="views" aria-label="Printer">
          <div class="alerts">
            <Show when={error()}>
              <Text tone="danger">{error()}</Text>
            </Show>
            <TuningError tuning={tuning} />
          </div>

          <Show when={printer()} fallback={<LoadingIslands />}>
            {(p) => (
              <>
                <div class="grid" hidden={view() !== "dashboard"}>
                  <Show when={!p().configured}>
                    <Group title="Configuration" class="full">
                      <Stack gap="3" align="start">
                        <Text tone="muted">Set the IP address of your printer to connect.</Text>
                        <Button variant="primary" onClick={() => setShowSettings(true)}>
                          Set printer IP
                        </Button>
                      </Stack>
                    </Group>
                  </Show>

                  <Show
                    when={p().status}
                    fallback={
                      p().configured ? (
                        <Group
                          title="Print"
                          class="major"
                          action={<PrintControls actions={p().actions} onDone={refresh} />}
                        >
                          <Stack direction="row" gap="2" align="center">
                            <Spinner label="Waiting for printer status" />
                            <Text tone="muted">Waiting for printer status…</Text>
                          </Stack>
                        </Group>
                      ) : undefined
                    }
                  >
                    <Island as="section" variant="main" class="print" aria-label="Print">
                      <IslandContent>
                        <div class="print-body">
                          <div class="group-header">
                            <Badge tone={p().actions.includes("pause") ? "success" : "neutral"}>
                              {label(PRINT_STATUS, info()?.Status)}
                            </Badge>
                            <span class="spacer" />
                            <Show when={eta()}>
                              <Text tone="muted" class="value">
                                Ends {eta()}
                              </Text>
                            </Show>
                          </div>
                          <Stack gap="0.5">
                            <Text size="lg" weight="semibold" class="filename">
                              {info()?.Filename || "No job"}
                            </Text>
                            <Show when={machine()}>
                              <Text tone="muted" size="xs">
                                {machine()}
                              </Text>
                            </Show>
                          </Stack>
                          <Show when={info()?.Filename}>
                            <div>
                              <div class="remaining value">
                                {left() || `${Math.round(progress(info()))}%`}
                              </div>
                              <Text tone="muted">
                                {left() ? `left, ${Math.round(progress(info()))}% done` : "done"}
                              </Text>
                            </div>
                            <Progress aria-label="Print progress" value={progress(info())} />
                          </Show>
                          <DataList>
                            <DataList.Item label="Layer">
                              {`${info()?.CurrentLayer ?? 0} / ${info()?.TotalLayer ?? 0}`}
                            </DataList.Item>
                            <DataList.Item label="Elapsed">
                              {`${fmt(info()?.CurrentTicks)} of ${fmt(info()?.TotalTicks)}`}
                            </DataList.Item>
                            {/* A preset shows in the buttons below; any other speed only here. */}
                            <Show
                              when={
                                speed() !== undefined &&
                                !SPEED_PRESETS.some((s) => s.pct === speed())
                              }
                            >
                              <DataList.Item label="Speed">{`${speed()}%`}</DataList.Item>
                            </Show>
                          </DataList>
                          <Show when={info()?.ErrorNumber}>
                            <div>
                              <Badge tone="danger">{label(PRINT_ERROR, info()?.ErrorNumber)}</Badge>
                            </div>
                          </Show>
                          <div class="print-foot">
                            <PrintControls
                              actions={p().actions}
                              filename={info()?.Filename}
                              onDone={refresh}
                            />
                            <SpeedMode tuning={tuning} />
                          </div>
                        </div>
                      </IslandContent>
                    </Island>
                  </Show>

                  <Show when={p().status}>
                    {(s) => (
                      <Island variant="main" class="settings-card">
                        <IslandContent>
                          <div class="settings">
                            <Temperatures printer={p()} status={s()} onDone={refresh} />

                            <Section title="Fans" action={<FansOff tuning={tuning} />}>
                              <FanSliders tuning={tuning} />
                            </Section>

                            <Section title="Lights">
                              <LightSwitch tuning={tuning} />
                              <div class="row">
                                <Text weight="medium">RGB light</Text>
                                <span class="spacer" />
                                <Show
                                  when={(s().LightStatus?.RgbLight ?? []).some((n) => n > 0)}
                                  fallback={<Text tone="muted">Off</Text>}
                                >
                                  <Text tone="muted" size="xs" class="value">
                                    {s().LightStatus!.RgbLight!.join(", ")}
                                  </Text>
                                  <Dot color={`rgb(${s().LightStatus!.RgbLight!.join(", ")})`} />
                                </Show>
                              </div>
                            </Section>
                          </div>
                        </IslandContent>
                      </Island>
                    )}
                  </Show>
                </div>

                <div class="grid" hidden={view() !== "print"}>
                  <PrintPanel
                    actions={p().actions}
                    canvas={Boolean(p().status?.AmsConnectStatus)}
                  />
                </div>

                <div class="grid" hidden={view() !== "control"}>
                  <Show
                    when={p().status}
                    fallback={
                      <Group title="Move" class="full">
                        <Text tone="muted">No printer status.</Text>
                      </Group>
                    }
                  >
                    {(s) => (
                      <>
                        <MoveControls
                          printer={p()}
                          position={(i) => mm(s().CurrenCoord?.split(",")[i])}
                          zOffset={mm(s().ZOffset, 3)}
                          onDone={refresh}
                        />
                      </>
                    )}
                  </Show>
                </div>

                <div class="grid" hidden={view() !== "filament"}>
                  <Group
                    title="CANVAS slots"
                    class="full"
                    badge={
                      <Show when={p().status?.AmsConnectStatus !== undefined}>
                        <span class="connection">
                          <span
                            class={p().status?.AmsConnectStatus ? "led on" : "led"}
                            aria-hidden="true"
                          />
                          <Text size="xs" tone="muted">
                            {p().status?.AmsConnectStatus ? "Connected" : "Not connected"}
                          </Text>
                        </span>
                      </Show>
                    }
                    action={<AutoRefill canvas={canvas().data} />}
                  >
                    <Show when={link()} fallback={<Text tone="muted">Printer not connected.</Text>}>
                      <Probed state={canvas()}>
                        {(c) => (
                          <CanvasTrays
                            canvas={c}
                            canLoad={p().actions.includes("start")}
                            loader={loader}
                          />
                        )}
                      </Probed>
                      <Show when={loader.error()}>
                        <Text tone="danger" role="alert">
                          {loader.error()}
                        </Text>
                      </Show>
                    </Show>
                  </Group>
                </div>
              </>
            )}
          </Show>

          <div class="grid" hidden={view() !== "debug"}>
            <PrinterInfo printer={printer()} />
            <PrinterErrors errors={errors()} />
            <DebugLog
              messages={messages()}
              shown={showMessages()}
              onToggle={() => {
                setShowMessages(!showMessages());
                void refresh();
              }}
            />
          </div>
        </main>

        <aside class="side" aria-label="Camera and filament">
          <Island as="section" variant="main" class="camera-card" aria-label="Camera">
            <IslandContent>
              <Stack gap="2">
                <Show when={link()} fallback={<Text tone="muted">Printer not connected.</Text>}>
                  <Show
                    when={failedFeed() !== feed()}
                    fallback={<Text tone="muted">No camera feed.</Text>}
                  >
                    <div class="video">
                      <img
                        ref={(el) => (camera = el)}
                        class="camera"
                        src={feed()}
                        alt="Live camera feed"
                        onError={() => setFailedFeed(feed())}
                      />
                      <span class="video-live">
                        <Badge tone="danger">Live</Badge>
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        class="video-full"
                        onClick={() => void camera?.requestFullscreen()}
                      >
                        Fullscreen
                      </Button>
                    </div>
                  </Show>
                </Show>
                <Show when={!hero() && printer()}>
                  <DataList>
                    <DataList.Item label="Updated">{updated()}</DataList.Item>
                  </DataList>
                </Show>
              </Stack>
            </IslandContent>
          </Island>
          <Show
            when={hero()}
            fallback={
              <Group title="Current filament">
                <Show when={link()} fallback={<Text tone="muted">Printer not connected.</Text>}>
                  <Probed state={canvas()}>{(c) => <CurrentFilament canvas={c} />}</Probed>
                </Show>
              </Group>
            }
          >
            <Island as="section" variant="main" class="filament-card" aria-label="CANVAS">
              <IslandContent>
                <Stack gap="2">
                  <Show when={link()}>
                    <Probed state={canvas()}>{(c) => <SpoolStrip canvas={c} />}</Probed>
                  </Show>
                  <div class="group-header">
                    <Text tone="muted" size="xs" class="value">
                      Updated {updated()}
                    </Text>
                    <AutoRefill canvas={canvas().data} />
                    <span class="spacer" />
                    <Button as="a" href="#filament" ghost size="md" class="link-button">
                      Manage filament
                    </Button>
                  </div>
                </Stack>
              </IslandContent>
            </Island>
          </Show>
        </aside>
      </div>
    </div>
  );
}
