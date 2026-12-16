import {
  Badge,
  Button,
  Checkbox,
  IconButton,
  Island,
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
import "@codeui/solid/obsidian.css";
import "./index.css";
import { unwrap } from "./unwrap.ts";
import { getCanvas, getMessages, getPrinter, getVideo, saveSettings } from "./api.ts";
import { type Canvas, type LogEntry, type PrinterSnapshot } from "./types";
import { PrintControls } from "./PrintControls";
import {
  createTuning,
  FanSliders,
  FansOff,
  LightSwitch,
  SpeedMode,
  TuningError,
} from "./TuningControls";
import { DebugLog } from "./DebugLog";
import { SPEED_PRESETS } from "./tuning.ts";
import { Group, Row, SettingsIcon, Tile } from "./ui";
import { fmt, label, MACHINE_STATUS, PRINT_ERROR, PRINT_STATUS, progress } from "./labels";

const POLL_MS = 2000;

/** Placeholder islands that keep the layout steady while the first snapshot loads. */
function LoadingIslands() {
  return (
    <div class="grid" aria-busy="true">
      <For each={["Print", "Camera", "Temperatures", "Fans", "Lights", "CANVAS"]}>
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

/** Loads once per connected printer: never polled, and shared by every view that shows it. */
function createProbe<T>(link: () => string | null, load: () => Promise<T>) {
  const [state, setState] = createSignal<Loaded<T>>({});
  createEffect(link, (ip) => {
    setState(() => ({}));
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
  });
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
          inUse:
            t.status === 2 ||
            (canvas.active_canvas_id === u && canvas.active_tray_id === t.tray_id),
        })),
  );
}

type Tray = ReturnType<typeof trays>[number];

const trayName = (t: Tray) => t.filament_name || t.filament_type || "Empty";

function Dot(props: { color?: string; large?: boolean }) {
  return (
    <span
      class={props.large ? "dot large" : "dot"}
      style={{ background: props.color || "transparent" }}
      role="img"
      aria-label={props.color || "no color"}
    />
  );
}

/** Trays of every CANVAS unit. `detailed` is the Filament view; otherwise the dashboard summary. */
function CanvasTrays(props: { canvas: Canvas; detailed?: boolean }) {
  const list = createMemo(() => trays(props.canvas));
  const active = () => list().find((t) => t.inUse);
  const range = (t: Tray) =>
    t.max_nozzle_temp ? `${t.min_nozzle_temp ?? "?"}–${t.max_nozzle_temp} °C` : "";
  const badge = (t: Tray) => (
    <Badge tone={t.inUse ? "success" : "neutral"}>
      {t.inUse ? "In use" : t.status ? "Loaded" : "Empty"}
    </Badge>
  );
  return (
    <Stack gap="3">
      <div class={props.detailed ? "slots detailed" : "slots"}>
        <For each={list()} fallback={<Text tone="muted">No connected CANVAS unit.</Text>}>
          {(t) => (
            <div class={t.inUse ? "tile slot in-use" : "tile slot"}>
              <div class="slot-head">
                <Dot color={t.filament_color} large={props.detailed} />
                <Stack gap="0" style={{ "min-width": 0 }}>
                  <Text weight="semibold">
                    {props.detailed ? "Slot " : ""}
                    {(t.tray_id ?? 0) + 1} · {trayName(t)}
                  </Text>
                  <Show when={props.detailed}>
                    <Text tone="muted" size="xs">
                      {[t.brand, t.filament_type, range(t)].filter(Boolean).join(" · ")}
                    </Text>
                  </Show>
                </Stack>
                <Show when={props.detailed}>
                  <span class="spacer" />
                  {badge(t)}
                </Show>
              </div>
              <Show when={!props.detailed}>
                <Text tone="muted" size="xs" class="value">
                  {range(t) || "-"}
                </Text>
                <div>{badge(t)}</div>
              </Show>
            </div>
          )}
        </For>
      </div>
      <Show when={props.detailed && active()}>
        {(t) => (
          <div class="tile inline">
            <Text tone="muted" size="xs">
              In the extruder
            </Text>
            <Dot color={t().filament_color} />
            <Text weight="medium">
              Slot {(t().tray_id ?? 0) + 1} · {trayName(t())}
            </Text>
          </div>
        )}
      </Show>
    </Stack>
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

/** How close to its target a heater counts as there, in °C. */
const AT_TARGET = 2;

function Temperature(props: { name: string; current?: number; target?: number; note?: string }) {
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
      <div class="split">
        <Text tone="muted" size="xs">
          {props.note ? "Read only" : "Target"}
        </Text>
        <Show when={!props.note}>
          <Text class="value" weight="semibold">
            {deg(props.target)} °C
          </Text>
        </Show>
      </div>
      <Text tone="muted" size="xs">
        {props.note ?? state().text}
      </Text>
    </div>
  );
}

const VIEWS = ["dashboard", "control", "filament", "debug"] as const;
type View = (typeof VIEWS)[number];
const VIEW_NAMES: Record<View, string> = {
  dashboard: "Dashboard",
  control: "Control",
  filament: "Filament",
  debug: "Debug",
};

function Settings(props: {
  open: boolean;
  ip: string;
  allowedHosts: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  // Null until the user types, so the field starts from the current address.
  const [draft, setDraft] = createSignal<string | null>(null);
  const [whitelist, setWhitelist] = createSignal<boolean | null>(null);
  const [hosts, setHosts] = createSignal<string | null>(null);
  const whitelisting = () => whitelist() ?? props.allowedHosts.length > 0;
  const hostList = () => hosts() ?? props.allowedHosts.join(", ");
  const [error, setError] = createSignal("");
  const [saving, setSaving] = createSignal(false);
  const close = () => {
    setDraft(null);
    setWhitelist(null);
    setHosts(null);
    setError("");
    props.onClose();
  };
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    if (saving()) return;
    setSaving(true);
    setError("");
    try {
      await unwrap(saveSettings(draft() ?? props.ip, whitelisting() ? hostList() : ""));
      close();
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
            value={draft() ?? props.ip}
            onChange={(value) => {
              setDraft(value);
              setError("");
            }}
          />
          <Stack gap="3" style={{ "margin-top": "var(--cui-space-4)" }}>
            <Checkbox
              label="Whitelist an IP or domain"
              description="Allow changes when the app is opened from these addresses. Other IPs and localhost are always allowed."
              checked={whitelisting()}
              onChange={(value) => {
                setWhitelist(value);
                setError("");
              }}
            />
            <Show when={whitelisting()}>
              <TextField
                label="IP addresses or domains"
                placeholder="nas.lan, printer.home"
                description="Separate several with commas."
                autocomplete="off"
                spellcheck={false}
                value={hostList()}
                onChange={(value) => {
                  setHosts(value);
                  setError("");
                }}
              />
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
  const link = createMemo(() => (printer()?.connected ? printer()!.ip : null));
  let camera: HTMLImageElement | undefined;
  const canvas = createProbe(link, () => unwrap(getCanvas()));
  const video = createProbe(link, () => unwrap(getVideo()));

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
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const tuning = createTuning(printer, refresh);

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
  /** When the print should end, as a clock time. Only while it is actually running. */
  const eta = () => {
    const at = printer()?.statusAt;
    const { TotalTicks: total, CurrentTicks: current } = info() ?? {};
    if (!at || !total || current === undefined || total <= current) return "";
    if (!printer()?.actions.includes("pause")) return "";
    const end = new Date(at + (total - current) * 1000);
    return `ETA ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  };
  const left = () => {
    const { TotalTicks: total, CurrentTicks: current } = info() ?? {};
    return total && current !== undefined && total > current ? `${fmt(total - current)} left` : "";
  };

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
                        <Text tone="muted" size="xs" class="value">
                          {[left(), eta()].filter(Boolean).join(" · ")}
                        </Text>
                      </div>
                      <Progress size="sm" aria-label="Print progress" value={progress(info())} />
                    </div>
                  </Show>
                  <Show when={p().statusAt}>
                    {(at) => (
                      <Text tone="muted" size="xs" class="value updated">
                        Updated
                        <br />
                        {new Date(at()).toLocaleTimeString()}
                      </Text>
                    )}
                  </Show>
                </div>
              </Island>
              <PrintControls compact actions={p().actions} onDone={refresh} />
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
        ip={printer()?.ip ?? ""}
        allowedHosts={printer()?.allowedHosts ?? []}
        onClose={() => setShowSettings(false)}
        onSaved={() => {
          setMessages([]);
          void refresh();
        }}
      />

      <main class="views" aria-label="Printer">
        <Show when={error()}>
          <Text tone="danger">{error()}</Text>
        </Show>
        <TuningError tuning={tuning} />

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
                      <Group title="Print" class="major">
                        <Stack direction="row" gap="2" align="center">
                          <Spinner label="Waiting for printer status" />
                          <Text tone="muted">Waiting for printer status…</Text>
                        </Stack>
                        <PrintControls actions={p().actions} onDone={refresh} />
                      </Group>
                    ) : undefined
                  }
                >
                  <Group
                    title="Print"
                    class="major"
                    badge={
                      <Badge tone={p().actions.includes("pause") ? "success" : "neutral"}>
                        {label(PRINT_STATUS, info()?.Status)}
                      </Badge>
                    }
                    action={
                      <Text tone="muted" size="xs" class="value">
                        {eta()}
                      </Text>
                    }
                  >
                    <Stack gap="0.5">
                      <Text size="lg" weight="semibold" class="filename">
                        {info()?.Filename || "No job"}
                      </Text>
                      <Text tone="muted" size="xs">
                        {(p().status?.CurrentStatus ?? [])
                          .map((n) => label(MACHINE_STATUS, n))
                          .join(", ")}
                      </Text>
                    </Stack>
                    <Stack gap="1.5">
                      <div class="split">
                        <Text class="value">{Math.round(progress(info()))}%</Text>
                        <Text tone="muted" size="xs" class="value">
                          {left()}
                        </Text>
                      </div>
                      <Progress aria-label="Print progress" value={progress(info())} />
                    </Stack>
                    <div class="tiles">
                      <Tile
                        name="Layer"
                        value={`${info()?.CurrentLayer ?? 0} / ${info()?.TotalLayer ?? 0}`}
                      />
                      <Tile
                        name="Elapsed"
                        value={fmt(info()?.CurrentTicks)}
                        hint={`of ${fmt(info()?.TotalTicks)}`}
                      />
                      <Tile
                        name="Speed"
                        value={`${info()?.PrintSpeedPct ?? p().status?.PrintSpeed ?? "-"} %`}
                        hint={SPEED_PRESETS.find((s) => s.pct === info()?.PrintSpeedPct)?.name}
                      />
                    </div>
                    <Show when={info()?.ErrorNumber}>
                      <div>
                        <Badge tone="danger">{label(PRINT_ERROR, info()?.ErrorNumber)}</Badge>
                      </div>
                    </Show>
                    <PrintControls
                      actions={p().actions}
                      filename={info()?.Filename}
                      onDone={refresh}
                    />
                    <SpeedMode tuning={tuning} />
                  </Group>
                </Show>

                <Group
                  title="Camera"
                  class="minor"
                  badge={
                    <Show when={video().data?.VideoUrl}>{<Badge tone="danger">Live</Badge>}</Show>
                  }
                >
                  <Show when={link()} fallback={<Text tone="muted">Printer not connected.</Text>}>
                    <Probed state={video()}>
                      {(v) =>
                        v.VideoUrl ? (
                          <>
                            <img
                              ref={(el) => (camera = el)}
                              class="camera"
                              src={v.VideoUrl}
                              alt="Live camera feed"
                            />
                            <div>
                              <Button
                                variant="secondary"
                                size="md"
                                onClick={() => void camera?.requestFullscreen()}
                              >
                                Fullscreen
                              </Button>
                            </div>
                          </>
                        ) : (
                          <Text tone="muted">No camera feed.</Text>
                        )
                      }
                    </Probed>
                  </Show>
                </Group>

                <Show when={p().status}>
                  {(s) => (
                    <>
                      <Group title="Temperatures" class="major">
                        <div class="tiles">
                          <Temperature
                            name="Nozzle"
                            current={s().TempOfNozzle}
                            target={s().TempTargetNozzle}
                          />
                          <Temperature
                            name="Bed"
                            current={s().TempOfHotbed}
                            target={s().TempTargetHotbed}
                          />
                          <Temperature
                            name="Chamber"
                            current={s().TempOfBox}
                            note="No chamber heater"
                          />
                        </div>
                      </Group>

                      <Group title="Fans" class="minor" action={<FansOff tuning={tuning} />}>
                        <FanSliders tuning={tuning} />
                      </Group>

                      <Group title="Lights" class="minor">
                        <LightSwitch tuning={tuning} />
                        <div class="tile inline">
                          <Text weight="medium">RGB light</Text>
                          <Show when={s().LightStatus?.RgbLight?.length}>
                            <Dot color={`rgb(${s().LightStatus!.RgbLight!.join(", ")})`} />
                            <Text tone="muted" size="xs" class="value">
                              {s().LightStatus!.RgbLight!.join(", ")}
                            </Text>
                          </Show>
                          <span class="spacer" />
                          <Badge
                            tone={
                              (s().LightStatus?.RgbLight ?? []).some((n) => n > 0)
                                ? "success"
                                : "neutral"
                            }
                          >
                            {(s().LightStatus?.RgbLight ?? []).some((n) => n > 0) ? "On" : "Off"}
                          </Badge>
                        </div>
                      </Group>
                    </>
                  )}
                </Show>

                <Show when={link()}>
                  <Group
                    title="CANVAS"
                    class="major"
                    action={
                      <Stack direction="row" gap="3" align="center">
                        <AutoRefill canvas={canvas().data} />
                        <Button as="a" href="#filament" ghost size="md" class="link-button outline">
                          Manage filament
                        </Button>
                      </Stack>
                    }
                  >
                    <Probed state={canvas()}>{(c) => <CanvasTrays canvas={c} />}</Probed>
                  </Group>
                </Show>
              </div>

              <div class="grid" hidden={view() !== "control"}>
                <Show
                  when={p().status}
                  fallback={
                    <Group title="Machine" class="full">
                      <Text tone="muted">No printer status.</Text>
                    </Group>
                  }
                >
                  {(s) => (
                    <>
                      <Group title="Position" class="major">
                        <div class="tiles">
                          <For each={["X", "Y", "Z"]}>
                            {(axis, i) => (
                              <Tile
                                name={axis}
                                value={`${mm(s().CurrenCoord?.split(",")[i()])} mm`}
                              />
                            )}
                          </For>
                        </div>
                      </Group>
                      <Group title="Machine" class="minor">
                        <Stack gap="0">
                          <Row name="Z offset" value={`${mm(s().ZOffset, 3)} mm`} />
                          <Row
                            name="CANVAS connected"
                            value={
                              s().AmsConnectStatus === undefined
                                ? "-"
                                : s().AmsConnectStatus
                                  ? "Yes"
                                  : "No"
                            }
                          />
                        </Stack>
                      </Group>
                    </>
                  )}
                </Show>
              </div>

              <div class="grid" hidden={view() !== "filament"}>
                <Group
                  title="CANVAS slots"
                  class="full"
                  action={<AutoRefill canvas={canvas().data} />}
                >
                  <Show when={link()} fallback={<Text tone="muted">Printer not connected.</Text>}>
                    <Probed state={canvas()}>{(c) => <CanvasTrays canvas={c} detailed />}</Probed>
                  </Show>
                </Group>
              </div>
            </>
          )}
        </Show>

        <div class="grid" hidden={view() !== "debug"}>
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
    </div>
  );
}
