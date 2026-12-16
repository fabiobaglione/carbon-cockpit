import {
  Badge,
  Button,
  Checkbox,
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
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import "@codeui/solid/obsidian.css";
import "./index.css";
import { unwrap } from "./unwrap.ts";
import { getCanvas, getMessages, getPrinter, getVideo, saveSettings } from "./api.ts";
import { type Canvas, type LogEntry, type PrinterSnapshot } from "./types";
import { PrintControls } from "./PrintControls";
import { FAN_NAMES, Group, Raw, Row, Tile } from "./ui";
import { fmt, json, label, MACHINE_STATUS, PRINT_ERROR, PRINT_STATUS, progress } from "./labels";

const POLL_MS = 2000;

/** Placeholder islands that keep the layout steady while the first snapshot loads. */
function LoadingIslands() {
  return (
    <div class="grid" aria-busy="true">
      <For each={["Print", "Machine", "Temperatures", "Fans", "Lights"]}>
        {(title) => (
          <Group title={title} primary={title === "Print"}>
            <Skeleton height="1.25rem" width="60%" />
            <Skeleton height="5rem" radius="var(--cui-radius-lg)" />
          </Group>
        )}
      </For>
    </div>
  );
}

/** A read-only section that loads once when it appears. */
function Probe(props: {
  wide?: boolean;
  title: string;
  load: () => Promise<unknown>;
  render: (data: unknown) => JSX.Element;
}) {
  const [data, setData] = createSignal<unknown>(undefined);
  const [error, setError] = createSignal("");
  onSettled(() => {
    props.load().then(setData, (e) => setError(e instanceof Error ? e.message : String(e)));
  });
  return (
    <Group title={props.title} wide={props.wide}>
      <Show when={error()}>
        <Text tone="danger">{error()}</Text>
      </Show>
      <Show when={data() === undefined && !error()}>
        <Skeleton height="10rem" radius="var(--cui-radius-lg)" aria-busy="true" />
      </Show>
      <Show when={data() !== undefined}>{props.render(data())}</Show>
    </Group>
  );
}

/** Trays of every CANVAS unit: color swatch, material, temperature range, loaded or in use. */
function CanvasTrays(props: { canvas: Canvas }) {
  const trays = () =>
    (props.canvas.canvas_list ?? []).flatMap((unit, u) =>
      unit.connected === 0 ? [] : (unit.tray_list ?? []).map((t) => ({ ...t, unit: u })),
    );
  const inUse = (t: { tray_id?: number; status?: number; unit: number }) =>
    t.status === 2 ||
    (props.canvas.active_canvas_id === t.unit && props.canvas.active_tray_id === t.tray_id);
  return (
    <Stack gap="2">
      <For each={trays()} fallback={<Text tone="muted">No connected CANVAS unit.</Text>}>
        {(t) => (
          <Stack direction="row" gap="2" align="center">
            <span
              class="swatch"
              style={{ background: t.filament_color || "transparent" }}
              role="img"
              aria-label={t.filament_color || "no color"}
            />
            <Stack gap="0" style={{ flex: 1 }}>
              <Text weight="medium">
                Slot {(t.tray_id ?? 0) + 1} · {t.filament_name || t.filament_type || "Empty"}
              </Text>
              <Text tone="muted" size="xs">
                {[
                  t.brand,
                  t.filament_type,
                  t.max_nozzle_temp ? `${t.min_nozzle_temp ?? "?"}-${t.max_nozzle_temp} °C` : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || "-"}
              </Text>
            </Stack>
            <Show
              when={inUse(t)}
              fallback={<Badge tone="neutral">{t.status ? "Loaded" : "Empty"}</Badge>}
            >
              <Badge tone="success">In use</Badge>
            </Show>
          </Stack>
        )}
      </For>
      <Show when={props.canvas.auto_refill !== undefined}>
        <Row name="Auto refill" value={props.canvas.auto_refill ? "On" : "Off"} />
      </Show>
    </Stack>
  );
}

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
  const [printer, setPrinter] = createSignal<PrinterSnapshot | null>(null);
  const [error, setError] = createSignal("");
  const [messages, setMessages] = createSignal<LogEntry[]>([]);
  const [showMessages, setShowMessages] = createSignal(false);
  // The camera and CANVAS load once, so they remount per connected printer.
  const link = createMemo(() => (printer()?.connected ? printer()!.ip : null));
  const links = createMemo(() => (link() ? [link()] : []));

  const refresh = async () => {
    try {
      setPrinter(await getPrinter());
      if (showMessages()) setMessages(await getMessages());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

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
  const deg = (n?: number) => (n === undefined ? "-" : (Math.round(n * 10) / 10).toFixed(1));
  const temp = (a?: number, b?: number) => ({ value: `${deg(a)} °C`, hint: `target ${deg(b)} °C` });

  return (
    <div class="page">
      <header class="header">
        <Stack direction="row" gap="2" align="center">
          <img src="/logo.svg" alt="" width="28" height="28" />
          <Text as="h1" size="lg" weight="semibold">
            Carbon Cockpit
          </Text>
        </Stack>
        <Show when={printer()}>
          {(p) => (
            <Stack direction="row" gap="2" align="center">
              <Text tone="muted" size="xs" class="value">
                {p().statusAt ? `Updated ${new Date(p().statusAt!).toLocaleTimeString()}` : ""}
              </Text>
              <Badge tone={p().connected ? "success" : "neutral"}>
                {!p().configured ? "Not configured" : p().connected ? "Connected" : "Connecting…"}
              </Badge>
              <Button size="sm" onClick={() => setShowSettings(true)}>
                Settings
              </Button>
            </Stack>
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

      <Island as="main" class="shell" aria-label="Printer">
        <IslandContent padding="3">
          <Stack gap="3">
            <Text as="h2" size="md" weight="semibold">
              Printer
            </Text>
            <Show when={error()}>
              <Text tone="danger" style={{ padding: "0 var(--cui-space-4)" }}>
                {error()}
              </Text>
            </Show>

            <Show when={printer()} fallback={<LoadingIslands />}>
              {(p) => (
                <div class="grid">
                  <Show when={!p().configured}>
                    <Group title="Configuration" wide>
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
                        <Group title="Print" primary>
                          <Stack direction="row" gap="2" align="center">
                            <Spinner label="Waiting for printer status" />
                            <Text tone="muted">Waiting for printer status…</Text>
                          </Stack>
                          <PrintControls actions={p().actions} onDone={refresh} />
                        </Group>
                      ) : undefined
                    }
                  >
                    {(s) => (
                      <>
                        <Group title="Print" primary>
                          <Stack gap="1">
                            <Text weight="medium">{s().PrintInfo?.Filename || "No job"}</Text>
                            <Text tone="muted" size="xs">
                              {label(PRINT_STATUS, s().PrintInfo?.Status)} ·{" "}
                              {(s().CurrentStatus ?? [])
                                .map((n) => label(MACHINE_STATUS, n))
                                .join(", ")}
                            </Text>
                          </Stack>
                          <Progress
                            aria-label="Print progress"
                            showValue
                            value={progress(s().PrintInfo)}
                          />
                          <div class="tiles">
                            <Tile
                              name="Layer"
                              value={`${s().PrintInfo?.CurrentLayer ?? 0} / ${s().PrintInfo?.TotalLayer ?? 0}`}
                            />
                            <Tile
                              name="Time"
                              value={fmt(s().PrintInfo?.CurrentTicks)}
                              hint={`of ${fmt(s().PrintInfo?.TotalTicks)}`}
                            />
                            <Tile
                              name="Speed"
                              value={`${s().PrintInfo?.PrintSpeedPct ?? s().PrintSpeed ?? "-"} %`}
                            />
                          </div>
                          <Show when={s().PrintInfo?.ErrorNumber}>
                            <Badge tone="danger">
                              {label(PRINT_ERROR, s().PrintInfo?.ErrorNumber)}
                            </Badge>
                          </Show>
                          <PrintControls
                            actions={p().actions}
                            filename={s().PrintInfo?.Filename}
                            onDone={refresh}
                          />
                        </Group>

                        <Group title="Machine">
                          <Stack gap="3">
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
                          </Stack>
                        </Group>

                        <Group title="Temperatures">
                          <div class="tiles">
                            <Tile name="Nozzle" {...temp(s().TempOfNozzle, s().TempTargetNozzle)} />
                            <Tile name="Bed" {...temp(s().TempOfHotbed, s().TempTargetHotbed)} />
                            <Tile name="Chamber" {...temp(s().TempOfBox, s().TempTargetBox)} />
                          </div>
                        </Group>

                        <Group title="Fans">
                          <Stack gap="3">
                            <For each={Object.entries(s().CurrentFanSpeed ?? {})}>
                              {([key, pct]) => (
                                <Progress
                                  size="sm"
                                  showValue
                                  value={pct}
                                  label={FAN_NAMES[key] ?? key}
                                />
                              )}
                            </For>
                          </Stack>
                        </Group>

                        <Group title="Lights">
                          <div class="tiles">
                            <Tile
                              name="Chamber light"
                              value={s().LightStatus?.SecondLight ? "On" : "Off"}
                              hint={
                                s().LightStatus?.SecondLight === undefined ? "unknown" : undefined
                              }
                            />
                            <Tile
                              name="RGB light"
                              value={
                                (s().LightStatus?.RgbLight ?? []).some((n) => n > 0) ? "On" : "Off"
                              }
                              hint={(s().LightStatus?.RgbLight ?? []).join(", ") || undefined}
                            />
                          </div>
                        </Group>
                      </>
                    )}
                  </Show>

                  <For each={links()}>
                    {() => (
                      <Probe
                        title="CANVAS"
                        load={() => unwrap(getCanvas())}
                        render={(c) => <CanvasTrays canvas={c as Canvas} />}
                      />
                    )}
                  </For>
                </div>
              )}
            </Show>
          </Stack>
        </IslandContent>
      </Island>

      <div class="grid">
        <For
          each={links()}
          fallback={
            <Group title="Camera" wide>
              <Text tone="muted">Printer not connected.</Text>
            </Group>
          }
        >
          {() => (
            <Probe
              title="Camera"
              wide
              load={() => unwrap(getVideo())}
              render={(v) => {
                const url = (v as { VideoUrl?: string }).VideoUrl;
                return url ? (
                  <img class="camera" src={url} alt="Live camera feed" />
                ) : (
                  <Text tone="muted">No camera feed.</Text>
                );
              }}
            />
          )}
        </For>
        <Group
          title="Message log"
          wide
          action={
            <Button
              size="sm"
              onClick={() => {
                setShowMessages(!showMessages());
                void refresh();
              }}
            >
              {showMessages() ? "Hide" : "Show"}
            </Button>
          }
        >
          <Show when={showMessages()}>
            <Show when={messages().length === 0}>
              <Stack direction="row" gap="2" align="center">
                <Spinner label="Loading messages" />
                <Text tone="muted">Loading messages…</Text>
              </Stack>
            </Show>
            <For each={[...messages()].reverse().slice(0, 50)}>
              {(m) => (
                <Raw>
                  {new Date(m.at).toLocaleTimeString()} {m.dir === "in" ? "<-" : "->"}{" "}
                  {typeof m.message === "string" ? m.message : json(m.message)}
                </Raw>
              )}
            </For>
          </Show>
        </Group>
      </div>
    </div>
  );
}
