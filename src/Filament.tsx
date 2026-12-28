import { Badge, Stack, Text } from "@codeui/solid";
import { createMemo, For, Show } from "solid-js";
import { createLoader, LoadButton } from "./LoadTray";
import { trays } from "./slots.ts";
import type { Canvas } from "./types.ts";
import { Dot } from "./ui";

type Tray = ReturnType<typeof trays>[number];

const trayName = (t: Tray) => t.filament_name || t.filament_type || "Empty";

/** Trays of every CANVAS unit, in full: the Filament view. */
export function CanvasTrays(props: {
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
              <Stack gap="0" class="slot-name">
                <Text weight="semibold">
                  Slot {(t.tray_id ?? 0) + 1} · {trayName(t)}
                </Text>
                <Text tone="muted" size="xs">
                  {[t.brand, t.filament_type, range(t)].filter(Boolean).join(" · ")}
                </Text>
              </Stack>
              <div class="slot-end">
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
          </div>
        )}
      </For>
    </div>
  );
}

/** The dashboard summary of the trays, under the camera. */
export function SpoolStrip(props: { canvas: Canvas }) {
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
export function CurrentFilament(props: { canvas?: Canvas }) {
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

export function AutoRefill(props: { canvas?: Canvas }) {
  return (
    <Show when={props.canvas?.auto_refill !== undefined}>
      <Text tone="muted" size="xs">
        Auto refill {props.canvas?.auto_refill ? "on" : "off"}
      </Text>
    </Show>
  );
}
