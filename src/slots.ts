import type { Tool } from "./gcode.ts";
import type { Canvas } from "./types.ts";

/** A CANVAS tray that can feed a tool. */
export type Slot = {
  canvas_id: number;
  tray_id: number;
  label: string;
  type: string;
  color: string;
  loaded: boolean;
};

/** The trays of every connected CANVAS unit, in one list. */
export function trays(canvas: Canvas) {
  return (canvas.canvas_list ?? []).flatMap((unit, index) => {
    if (unit.connected === 0) return [];
    const canvas_id = unit.canvas_id ?? index;
    return (unit.tray_list ?? []).map((t) => {
      const tray_id = t.tray_id ?? 0;
      const active = canvas.active_canvas_id === canvas_id && canvas.active_tray_id === tray_id;
      return { ...t, canvas_id, tray_id, inUse: t.status === 2 || active };
    });
  });
}

export function slots(canvas: Canvas): Slot[] {
  return trays(canvas).map((t) => {
    const { canvas_id, tray_id } = t;
    const where = `${canvas_id ? `Unit ${canvas_id + 1}, slot` : "Slot"} ${tray_id + 1}`;
    const loaded = Boolean(t.status);
    const what = loaded ? t.filament_name || t.filament_type || "Unknown filament" : "empty";
    return {
      canvas_id,
      tray_id,
      label: `${where} · ${what}`,
      type: t.filament_type ?? "",
      color: t.filament_color ?? "",
      loaded,
    };
  });
}

const rgb = (color: string) => {
  const hex = /^#?([0-9a-f]{6})/i.exec(color)?.[1];
  return hex ? [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) : null;
};

/** How far apart two colors are; unknown ones are farther than any known pair. */
function distance(a: string, b: string) {
  const from = rgb(a);
  const to = rgb(b);
  return from && to ? Math.hypot(...from.map((v, i) => v - to[i]!)) : 1000;
}

const sameType = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

/** The loaded tray to suggest: the tool's material first, then the closest color. */
export function closestSlot(tool: Tool, list: Slot[]) {
  const score = (s: Slot) =>
    (sameType(tool.type, s.type) ? 0 : 10_000) + distance(tool.color, s.color);
  return list.filter((s) => s.loaded).sort((a, b) => score(a) - score(b))[0];
}

/** What is wrong with feeding `tool` from `slot`, or "". */
export function slotWarning(tool: Tool, slot: Slot) {
  if (!slot.loaded) return "This tray is empty.";
  if (tool.type && slot.type && !sameType(tool.type, slot.type))
    return `The file is sliced for ${tool.type}, but this tray holds ${slot.type}.`;
  return "";
}
