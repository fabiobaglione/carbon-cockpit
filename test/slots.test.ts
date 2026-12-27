import { describe, expect, it } from "vitest";
import { closestSlot, slots, slotWarning } from "../src/slots.ts";
import { trays } from "../src/slots.ts";

const tray = (tray_id: number, filament_type: string, filament_color: string, status = 1) => ({
  tray_id,
  filament_type,
  filament_color,
  status,
});

const list = slots({
  canvas_list: [
    {
      canvas_id: 0,
      connected: 1,
      tray_list: [
        tray(0, "PETG", "#FF0000"),
        tray(1, "PLA", "#202020"),
        tray(2, "PLA", "#EE1111"),
        tray(3, "PLA", "#FF0000", 0),
      ],
    },
    { canvas_id: 1, connected: 0, tray_list: [tray(0, "PLA", "#FF0000")] },
  ],
});
const red = { tool: 0, type: "PLA", color: "#FF0000" };

describe("CANVAS slots", () => {
  it("lists the trays of the connected units", () => {
    expect(list.map((s) => s.label)).toEqual([
      "Slot 1 · PETG",
      "Slot 2 · PLA",
      "Slot 3 · PLA",
      "Slot 4 · empty",
    ]);
  });

  it("suggests a loaded tray of the same material, with the closest color", () => {
    expect(closestSlot(red, list)?.tray_id).toBe(2);
    expect(closestSlot({ ...red, type: "ABS" }, list)?.tray_id).toBe(0);
    expect(closestSlot(red, [list[3]!])).toBeUndefined();
  });

  it("warns about an empty tray and another material", () => {
    expect(slotWarning(red, list[3]!)).toBe("This tray is empty.");
    expect(slotWarning(red, list[0]!)).toContain("sliced for PLA");
    expect(slotWarning(red, list[2]!)).toBe("");
  });
});

it("finds the tray in use by unit id, not by the unit's position", () => {
  const unit = (canvas_id: number) => ({ canvas_id, tray_list: [{ tray_id: 0, status: 1 }] });
  const list = trays({ canvas_list: [unit(1), unit(0)], active_canvas_id: 0, active_tray_id: 0 });
  expect(list.map((t) => t.inUse)).toEqual([false, true]);
});
