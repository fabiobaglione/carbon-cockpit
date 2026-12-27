import { describe, expect, it } from "vitest";
import { refusal, runAction, type Action } from "../src/server/commands.ts";
import { NoPrinter, type Printer, type PrinterSnapshot } from "../src/server/printer.ts";

const snapshot = (machine: number[], print = 0): PrinterSnapshot => ({
  configured: true,
  ip: "192.168.1.5",
  connected: true,
  mainboardId: "x",
  statusAt: Date.now(),
  status: { CurrentStatus: machine, PrintInfo: { Status: print } },
  attributes: null,
});

describe("action gates", () => {
  it.each<[Action, number[], number, string | null]>([
    ["pause", [1], 13, null],
    ["pause", [0], 0, "no print is running"],
    ["pause", [1], 5, "the print is already paused"],
    ["pause", [1], 6, "the print is already paused"],
    ["pause", [1], 7, "the print is stopping"],
    ["pause", [1], 9, "no print is running"],
    ["resume", [1], 6, null],
    ["resume", [1], 13, "the print is not paused"],
    ["resume", [0], 0, "the print is not paused"],
    ["stop", [1], 13, null],
    ["stop", [1], 6, null],
    ["stop", [0], 6, null],
    ["stop", [5], 0, null],
    ["stop", [1], 7, "the print is already stopping"],
    ["stop", [0], 9, "no print is running"],
    ["light", [0], 0, null],
    ["light", [1], 13, null],
    ["fan", [0], 0, null],
    ["fan", [1], 13, null],
    ["speed", [1], 13, null],
    ["speed", [0], 6, null],
    ["speed", [0], 0, "no print is running"],
    ["speed", [1], 7, "the print is stopping"],
    ["speed", [1], 9, "no print is running"],
    ["temperature", [0], 0, null],
    ["temperature", [1], 13, null],
    ["jog", [0], 0, null],
    ["jog", [0], 8, null],
    ["jog", [0], 9, null],
    ["jog", [1], 13, "the printer is not idle"],
    ["jog", [0], 6, "the printer is not idle"],
    ["jog", [5], 0, "the printer is not idle"],
    ["jog", [], 0, "the printer is not idle"],
    ["home", [0], 0, null],
    ["home", [0, 1], 0, "the printer is not idle"],
    ["home", [0], 7, "the printer is not idle"],
    // 9 is homing. The print status is still the previous print's while a new one homes,
    // so it must neither hide stop nor allow a move.
    ["stop", [9], 9, null],
    ["stop", [9], 8, null],
    ["jog", [9], 9, "the printer is not idle"],
    ["home", [9], 9, "the printer is not idle"],
  ])("%s with machine %j and print status %i", (action, machine, print, expected) => {
    expect(refusal(action, snapshot(machine, print))).toBe(expected);
  });

  it.each<[string, Partial<PrinterSnapshot>]>([
    ["old", { statusAt: Date.now() - 60_000 }],
    ["missing", { status: null, statusAt: null }],
    ["malformed", { status: {} }],
  ])("allows only stop when the status is %s", (_name, patch) => {
    const s = { ...snapshot([1], 13), ...patch };
    expect(refusal("pause", s)).toBe("the printer state is unknown");
    expect(refusal("resume", s)).toBe("the printer state is unknown");
    for (const action of ["light", "fan", "speed", "temperature", "jog", "home"] as const)
      expect(refusal(action, s)).toBe("the printer state is unknown");
    expect(refusal("stop", s)).toBeNull();
  });

  it("allows nothing while disconnected", () => {
    for (const action of [
      "pause",
      "resume",
      "stop",
      "light",
      "fan",
      "speed",
      "temperature",
      "jog",
      "home",
    ] as const)
      expect(refusal(action, new NoPrinter().snapshot())).toBe("printer not connected");
  });
});

describe("runAction", () => {
  const stub = (state: PrinterSnapshot, sent: number[]): Printer => ({
    snapshot: () => state,
    request: async (cmd) => (sent.push(cmd), { Ack: 0 }),
    messages: () => [],
    errors: () => [],
    start() {},
    stop() {},
  });

  it.each<[Action, number, number]>([
    ["pause", 13, 129],
    ["stop", 13, 130],
    ["resume", 6, 131],
  ])("sends %s", async (action, print, cmd) => {
    const sent: number[] = [];
    await runAction(stub(snapshot([1], print), sent), action);
    expect(sent).toEqual([cmd]);
  });

  it("sends nothing when the state does not allow the action", async () => {
    const sent: number[] = [];
    await expect(runAction(stub(snapshot([0]), sent), "pause")).rejects.toThrow(
      "cannot pause: no print is running",
    );
    expect(sent).toEqual([]);
  });
});
