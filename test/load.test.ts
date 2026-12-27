import { afterEach, describe, expect, it, vi } from "vitest";
import { loadTray } from "../src/server/load.ts";
import type { Printer } from "../src/server/printer.ts";

function printer(sent: Array<[number, unknown]>, active = -1): Printer {
  const canvas = {
    active_canvas_id: 0,
    active_tray_id: active,
    canvas_list: [
      {
        canvas_id: 0,
        connected: 1,
        tray_list: [
          { tray_id: 0, status: 1, min_nozzle_temp: 240, max_nozzle_temp: 260 },
          { tray_id: 1, status: 1, min_nozzle_temp: 190, max_nozzle_temp: 230 },
          { tray_id: 2, status: 0, max_nozzle_temp: 230 },
        ],
      },
    ],
  };
  return {
    snapshot: () => ({
      configured: true,
      ip: "192.0.2.1",
      connected: true,
      mainboardId: "x",
      statusAt: Date.now(),
      status: { CurrentStatus: [0] },
      attributes: null,
    }),
    request: async (cmd, data) => {
      sent.push([cmd, data]);
      return cmd === 324 ? canvas : { Ack: 0 };
    },
    messages: () => [],
    errors: () => [],
    start() {},
    stop() {},
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("load a CANVAS tray", () => {
  it.each([
    [1, -1, 250], // never below what the touchscreen uses
    [0, -1, 260], // hotter for a filament that needs it
    [1, 0, 250],
  ])("loads tray %i with tray %i active at %i °C", async (tray_id, active, temp) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ code: "000000" })),
    );
    const sent: Array<[number, unknown]> = [];
    await loadTray(printer(sent, active), { canvas_id: 0, tray_id }, 0);
    expect(sent.at(-1)).toEqual([
      128,
      expect.objectContaining({
        Filename: `/local/load-filament-${temp}.gcode`,
        slot_map: [{ t: 0, canvas_id: 0, tray_id }],
      }),
    ]);
  });

  it.each([
    ["empty", 2, -1],
    ["unknown", 9, -1],
    ["already loaded", 1, 1],
  ])("refuses an %s tray without sending anything", async (_why, tray_id, active) => {
    const sent: Array<[number, unknown]> = [];
    await expect(loadTray(printer(sent, active), { canvas_id: 0, tray_id }, 0)).rejects.toThrow();
    expect(sent.map(([cmd]) => cmd)).toEqual([324]);
  });
});
