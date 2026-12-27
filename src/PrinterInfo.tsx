import { DataList, Stack, Text } from "@codeui/solid";
import { For, Show } from "solid-js";
import { json } from "./labels";
import type { LogEntry, PrinterSnapshot } from "./types";
import { Group, Raw } from "./ui";

const NETWORKS: Record<string, string> = { wlan: "Wi-Fi", eth: "Ethernet" };

const connected = (value: unknown) =>
  value === undefined ? undefined : value ? "Connected" : "Not connected";

/** What the printer says about itself. */
export function PrinterInfo(props: { printer: PrinterSnapshot | null }) {
  const rows = () => {
    const a = props.printer?.attributes ?? {};
    const free = Number(a.RemainingMemory);
    const network = typeof a.NetworkStatus === "string" ? a.NetworkStatus : "";
    const values: Array<[string, unknown]> = [
      ["Name", a.Name],
      ["Model", a.MachineName],
      ["Firmware", a.FirmwareVersion],
      ["IP address", a.MainboardIP ?? props.printer?.ip],
      ["Mainboard ID", a.MainboardID ?? props.printer?.mainboardId],
      ["Network", NETWORKS[network] ?? network],
      ["USB drive", connected(a.UsbDiskStatus)],
      // In bytes, assumed: the SDCP spec is for other printers and says bits.
      ["Free storage", free > 0 ? `${(free / 1e9).toFixed(1)} GB` : undefined],
      ["Camera", connected(a.CameraStatus)],
    ];
    return values.filter(([, value]) => value !== undefined && value !== null && value !== "");
  };
  return (
    <Group title="Printer">
      <Show
        when={props.printer?.attributes}
        fallback={<Text tone="muted">The printer has not sent its details.</Text>}
      >
        <DataList>
          <For each={rows()}>
            {([name, value]) => <DataList.Item label={name}>{String(value)}</DataList.Item>}
          </For>
        </DataList>
      </Show>
    </Group>
  );
}

type Fault = { Topic?: string; Data?: { Data?: { ErrorCode?: unknown; Type?: unknown } } };

function summary(entry: LogEntry) {
  const { Topic, Data } = (entry.message ?? {}) as Fault;
  const kind = Topic?.startsWith("sdcp/notice/") ? "Notice" : "Error";
  const code = Data?.Data?.ErrorCode ?? Data?.Data?.Type;
  const known = typeof code === "string" || typeof code === "number";
  return `${new Date(entry.at).toLocaleString()} · ${kind}${known ? ` · code ${code}` : ""}`;
}

/** The error and notice messages since the app connected, newest first. */
export function PrinterErrors(props: { errors: LogEntry[] }) {
  return (
    <Group title="Printer errors">
      <For
        each={props.errors.toReversed()}
        fallback={<Text tone="muted">The printer has reported none since the app connected.</Text>}
      >
        {(entry) => (
          <Stack gap="1">
            <Text weight="medium">{summary(entry)}</Text>
            <Raw>{json(entry.message)}</Raw>
          </Stack>
        )}
      </For>
    </Group>
  );
}
