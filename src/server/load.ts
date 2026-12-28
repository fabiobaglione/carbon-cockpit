import { HEATERS } from "../heat.ts";
import { trays } from "../slots.ts";
import type { Canvas } from "../types.ts";
import { Cmd, type Printer } from "./printer.ts";
import { printFile } from "./upload.ts";

/** The touchscreen changes filament at 250 °C, whatever the material. */
const MIN_LOAD_TEMP = 250;

/**
 * SDCP has no load command, so loading a CANVAS tray is a print of this file, with the tray
 * mapped to T0. The commands follow Elegoo's start G-code (see docs/CONTROLS.md).
 */
export function loadGcode(temp: number) {
  return `; Carbon Cockpit: load the CANVAS tray mapped to T0.
M400
G90
M83
G28
G1 Z50 F1200
M729
M109 S${temp}
M6211 A1 L200 T0 Q${temp} R${temp} S${temp}
T0
M400
M104 S0
M106 S0
M84
`;
}

/** Feeds the tray to the nozzle. `input` comes from the browser; the temperature from the printer. */
export async function loadTray(printer: Printer, input: unknown, delayMs?: number) {
  const { canvas_id, tray_id } = (input ?? {}) as Record<string, unknown>;
  const canvas = (await printer.request(Cmd.Canvas)) as Canvas;
  const list = trays(canvas);
  const tray = list.find((t) => t.canvas_id === canvas_id && t.tray_id === tray_id);
  if (!tray?.status) throw new Error("that tray is not loaded with filament");
  if (tray.inUse) throw new Error("that tray is already loaded");
  const active = list.find((t) => t.inUse);
  if (!tray.max_nozzle_temp) throw new Error("the tray has no nozzle temperature set");
  // One temperature for the whole change, hot enough for the new filament and the old one.
  const temp = Math.min(
    HEATERS.nozzle.max,
    Math.max(MIN_LOAD_TEMP, tray.max_nozzle_temp, active?.min_nozzle_temp ?? 0),
  );
  await printFile(
    printer,
    {
      name: `load-filament-${temp}.gcode`,
      bytes: new TextEncoder().encode(loadGcode(temp)),
      leveling: false,
      timelapse: false,
      smoothPlate: false,
      slots: [{ t: 0, canvas_id: tray.canvas_id, tray_id: tray.tray_id }],
    },
    () => {},
    undefined,
    delayMs,
  );
}
