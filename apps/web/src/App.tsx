import { Button, Progress, Stack, Text } from "@codeui/solid";
import { createSignal, For, onSettled, Show } from "solid-js";
import { discover, getMessages, getPrinter, getVideo, type LogEntry, type PrinterSnapshot } from "./api";
import { fmt, json, label, MACHINE_STATUS, PRINT_ERROR, PRINT_STATUS, progress } from "./labels";

const POLL_MS = 2000;

/** A read-only section that loads on demand and shows the raw JSON. */
function Probe(props: { title: string; load: () => Promise<unknown>; extra?: (data: unknown) => any }) {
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
    <Stack gap="2">
      <Stack direction="row" gap="2" align="center">
        <Text weight="semibold">{props.title}</Text>
        <Button size="sm" loading={busy()} onClick={run}>Load</Button>
      </Stack>
      <Show when={error()}>
        <Text tone="danger">{error()}</Text>
      </Show>
      <Show when={data() !== undefined}>
        {props.extra?.(data())}
        <pre class="raw">{json(data())}</pre>
      </Show>
    </Stack>
  );
}

function Row(props: { name: string; value: unknown }) {
  return (
    <Stack direction="row" gap="2">
      <Text tone="muted">{props.name}</Text>
      <Text>{String(props.value ?? "-")}</Text>
    </Stack>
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

  return (
    <Stack gap="4" style={{ padding: "24px", "max-width": "860px", margin: "0 auto" }}>
      <Text as="h1" size="xl" weight="semibold">Carbon Cockpit</Text>
      <Show when={error()}>
        <Text tone="danger">{error()}</Text>
      </Show>
      <Show when={printer()} fallback={<Text>Loading…</Text>}>
        {(p) => (
          <Stack gap="4">
            <Stack gap="1">
              <Text>
                {!p().configured ? "PRINTER_IP is not set on the server" : p().connected ? "Connected" : "Connecting…"}
              </Text>
              <Row name="Mainboard ID" value={p().mainboardId} />
              <Row name="Last status" value={p().statusAt ? new Date(p().statusAt!).toLocaleTimeString() : null} />
            </Stack>

            <Show when={p().status}>
              {(s) => (
                <Stack gap="2">
                  <Text weight="semibold">Status</Text>
                  <Row name="Machine" value={(s().CurrentStatus ?? []).map((n) => label(MACHINE_STATUS, n)).join(", ")} />
                  <Row name="Print state" value={label(PRINT_STATUS, s().PrintInfo?.Status)} />
                  <Row name="Error" value={label(PRINT_ERROR, s().PrintInfo?.ErrorNumber)} />
                  <Row name="Nozzle" value={`${s().TempOfNozzle ?? "-"} / ${s().TempTargetNozzle ?? "-"} °C`} />
                  <Row name="Bed" value={`${s().TempOfHotbed ?? "-"} / ${s().TempTargetHotbed ?? "-"} °C`} />
                  <Row name="Chamber" value={`${s().TempOfBox ?? "-"} / ${s().TempTargetBox ?? "-"} °C`} />
                  <Row name="Position" value={s().CurrenCoord} />
                  <Row name="Z offset" value={s().ZOffset} />
                  <Row name="Speed" value={`${s().PrintInfo?.PrintSpeedPct ?? s().PrintSpeed ?? "-"} %`} />
                  <Row
                    name="Fans"
                    value={Object.entries(s().CurrentFanSpeed ?? {}).map(([k, v]) => `${k} ${v}%`).join(", ")}
                  />
                  <Row name="Lights" value={`second light ${s().LightStatus?.SecondLight ?? "-"}, RGB ${(s().LightStatus?.RgbLight ?? []).join(",") || "-"}`} />
                  <Row name="AMS connected" value={s().AmsConnectStatus} />
                  <Row name="Job" value={s().PrintInfo?.Filename || "none"} />
                  <Progress aria-label="Print progress" showValue value={progress(s().PrintInfo)} />
                  <Row name="Layer" value={`${s().PrintInfo?.CurrentLayer ?? 0} / ${s().PrintInfo?.TotalLayer ?? 0}`} />
                  <Row name="Time" value={`${fmt(s().PrintInfo?.CurrentTicks)} / ${fmt(s().PrintInfo?.TotalTicks)}`} />
                </Stack>
              )}
            </Show>

            <Stack gap="2">
              <Text weight="semibold">Raw status</Text>
              <pre class="raw">{json(p().status)}</pre>
              <Text weight="semibold">Raw attributes</Text>
              <pre class="raw">{json(p().attributes)}</pre>
            </Stack>
          </Stack>
        )}
      </Show>

      <Probe
        title="Camera"
        load={getVideo}
        extra={(v) => {
          const url = (v as { VideoUrl?: string }).VideoUrl;
          return url ? <img src={url} alt="Live camera feed" style={{ "max-width": "100%" }} /> : null;
        }}
      />
      <Probe title="Discover printers on the LAN" load={discover} />

      <Stack gap="2">
        <Stack direction="row" gap="2" align="center">
          <Text weight="semibold">Message log</Text>
          <Button
            size="sm"
            onClick={() => {
              setShowMessages(!showMessages());
              void refresh();
            }}
          >
            {showMessages() ? "Hide" : "Show"}
          </Button>
        </Stack>
        <Show when={showMessages()}>
          <For each={[...messages()].reverse().slice(0, 50)}>
            {(m) => (
              <pre class="raw">
                {new Date(m.at).toLocaleTimeString()} {m.dir === "in" ? "<-" : "->"} {typeof m.message === "string" ? m.message : json(m.message)}
              </pre>
            )}
          </For>
        </Show>
      </Stack>
    </Stack>
  );
}
