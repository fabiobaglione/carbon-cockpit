import { Badge, Button, Collapsible, Progress, Skeleton, Spinner, Stack, Text } from "@codeui/solid";
import { createSignal, For, onSettled, Show } from "solid-js";
import { getMessages, getPrinter, getVideo, type LogEntry, type PrinterSnapshot } from "./api";
import { FAN_NAMES, Group, Row, Tile } from "./ui";
import { fmt, json, label, MACHINE_STATUS, PRINT_ERROR, PRINT_STATUS, progress } from "./labels";

const POLL_MS = 2000;

/** Placeholder islands that keep the layout steady while the first snapshot loads. */
function LoadingIslands() {
  return (
    <div class="grid" aria-busy="true">
      <For each={["Print", "Temperatures", "Fans", "Lights"]}>
        {(title) => (
          <Group title={title}>
            <Skeleton height="1.25rem" width="60%" />
            <Skeleton height="5rem" radius="var(--cui-radius-lg)" />
          </Group>
        )}
      </For>
    </div>
  );
}

/** A read-only section that loads on demand and shows the raw JSON. */
function Probe(props: { wide?: boolean; title: string; load: () => Promise<unknown>; extra?: (data: unknown) => any }) {
  const [data, setData] = createSignal<unknown>(undefined);
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const run = async () => {
    setBusy(true);
    try {
      setData(await props.load());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Group title={props.title} wide={props.wide} action={<Button size="sm" loading={busy()} onClick={run}>Load</Button>}>
      <Show when={error()}>
        <Text tone="danger">{error()}</Text>
      </Show>
      <Show when={busy() && data() === undefined}>
        <Skeleton height="10rem" radius="var(--cui-radius-lg)" aria-busy="true" />
      </Show>
      <Show when={data() !== undefined}>
        {props.extra?.(data())}
        <pre class="raw">{json(data())}</pre>
      </Show>
    </Group>
  );
}

export function App() {
  const [printer, setPrinter] = createSignal<PrinterSnapshot | null>(null);
  const [error, setError] = createSignal("");
  const [messages, setMessages] = createSignal<LogEntry[]>([]);
  const [showMessages, setShowMessages] = createSignal(false);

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

  const deg = (n?: number) => (n === undefined ? "-" : (Math.round(n * 10) / 10).toFixed(1));
  const temp = (a?: number, b?: number) => ({ value: `${deg(a)} °C`, hint: `target ${deg(b)} °C` });

  return (
    <div class="page">
      <header class="header">
        <Text as="h1" size="lg" weight="semibold">Carbon Cockpit</Text>
        <Show when={printer()}>
          {(p) => (
            <Stack direction="row" gap="2" align="center">
              <Text tone="muted" size="xs" class="value">
                {p().statusAt ? `Updated ${new Date(p().statusAt!).toLocaleTimeString()}` : ""}
              </Text>
              <Badge tone={p().connected ? "success" : "neutral"}>
                {!p().configured ? "Not configured" : p().connected ? "Connected" : "Connecting…"}
              </Badge>
            </Stack>
          )}
        </Show>
      </header>

      <Show when={error()}>
        <Text tone="danger" style={{ padding: "0 16px" }}>{error()}</Text>
      </Show>

      <Show when={printer()} fallback={<LoadingIslands />}>
        {(p) => (
          <div class="grid">
            <Show when={!p().configured}>
              <Group title="Printer" wide>
                <Text tone="muted">PRINTER_IP is not set on the server.</Text>
              </Group>
            </Show>

            <Show
              when={p().status}
              fallback={
                p().configured ? (
                  <Group title="Print">
                    <Stack direction="row" gap="2" align="center">
                      <Spinner label="Waiting for printer status" />
                      <Text tone="muted">Waiting for printer status…</Text>
                    </Stack>
                  </Group>
                ) : undefined
              }
            >
              {(s) => (
                <>
                  <Group title="Print">
                    <Stack gap="1">
                      <Text weight="medium">{s().PrintInfo?.Filename || "No job"}</Text>
                      <Text tone="muted" size="xs">
                        {label(PRINT_STATUS, s().PrintInfo?.Status)} · {(s().CurrentStatus ?? []).map((n) => label(MACHINE_STATUS, n)).join(", ")}
                      </Text>
                    </Stack>
                    <Progress aria-label="Print progress" showValue value={progress(s().PrintInfo)} />
                    <div class="tiles">
                      <Tile name="Layer" value={`${s().PrintInfo?.CurrentLayer ?? 0} / ${s().PrintInfo?.TotalLayer ?? 0}`} />
                      <Tile name="Time" value={fmt(s().PrintInfo?.CurrentTicks)} hint={`of ${fmt(s().PrintInfo?.TotalTicks)}`} />
                      <Tile name="Speed" value={`${s().PrintInfo?.PrintSpeedPct ?? s().PrintSpeed ?? "-"} %`} />
                    </div>
                    <Show when={s().PrintInfo?.ErrorNumber}>
                      <Badge tone="danger">{label(PRINT_ERROR, s().PrintInfo?.ErrorNumber)}</Badge>
                    </Show>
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
                          <Progress size="sm" showValue value={pct} label={FAN_NAMES[key] ?? key} />
                        )}
                      </For>
                    </Stack>
                  </Group>

                  <Group title="Lights">
                    <div class="tiles">
                      <Tile
                        name="Chamber light"
                        value={s().LightStatus?.SecondLight ? "On" : "Off"}
                        hint={s().LightStatus?.SecondLight === undefined ? "unknown" : undefined}
                      />
                      <Tile
                        name="RGB light"
                        value={(s().LightStatus?.RgbLight ?? []).some((n) => n > 0) ? "On" : "Off"}
                        hint={(s().LightStatus?.RgbLight ?? []).join(", ") || undefined}
                      />
                    </div>
                  </Group>

                  <Group title="Machine">
                    <Stack gap="0">
                      <Row name="Position" value={s().CurrenCoord} />
                      <Row name="Z offset" value={s().ZOffset} />
                      <Row name="AMS connected" value={s().AmsConnectStatus} />
                      <Row name="Mainboard ID" value={p().mainboardId} />
                    </Stack>
                  </Group>
                </>
              )}
            </Show>

            <Probe
              title="Camera"
              wide
              load={getVideo}
              extra={(v) => {
                const url = (v as { VideoUrl?: string }).VideoUrl;
                return url ? <img class="camera" src={url} alt="Live camera feed" /> : null;
              }}
            />

            <Group title="Raw data" wide>
              <Collapsible trigger="Status">
                <pre class="raw">{json(p().status)}</pre>
              </Collapsible>
              <Collapsible trigger="Attributes">
                <pre class="raw">{json(p().attributes)}</pre>
              </Collapsible>
            </Group>
          </div>
        )}
      </Show>

      <div class="grid">
        <Group
          title="Message log"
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
                <pre class="raw">
                  {new Date(m.at).toLocaleTimeString()} {m.dir === "in" ? "<-" : "->"} {typeof m.message === "string" ? m.message : json(m.message)}
                </pre>
              )}
            </For>
          </Show>
        </Group>
      </div>
    </div>
  );
}
