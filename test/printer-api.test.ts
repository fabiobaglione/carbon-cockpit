import { describe, expect, it } from "vitest";
import { NoPrinter, type Printer } from "../src/server/printer.ts";
import { printerApi } from "../src/server/printer-api.ts";

const stub = (requests: Array<[number, unknown]>): Printer => ({
  snapshot: () => ({
    configured: true,
    ip: "192.168.1.5",
    connected: true,
    mainboardId: "x",
    statusAt: 1,
    status: { TempOfNozzle: 20 },
    attributes: null,
  }),
  request: async (cmd, data) => (
    requests.push([cmd, data]),
    { Ack: 0, VideoUrl: "192.168.1.5:3031/video" }
  ),
  messages: () => [{ at: 1, dir: "in", message: "pong" }],
  start() {},
  stop() {},
});

describe("printer api", () => {
  it("reports an unconfigured printer", () => {
    expect(printerApi(new NoPrinter()).snapshot()).toMatchObject({
      configured: false,
      connected: false,
    });
  });

  it("returns the status snapshot and message log", () => {
    const api = printerApi(stub([]));
    expect(api.snapshot()).toMatchObject({ status: { TempOfNozzle: 20 } });
    expect(api.messages()).toHaveLength(1);
  });

  it("adds a scheme to the camera url", async () => {
    expect((await printerApi(stub([])).video()).VideoUrl).toBe("http://192.168.1.5:3031/video");
  });

  it("rejects the camera while the printer is offline", async () => {
    await expect(printerApi(new NoPrinter()).video()).rejects.toThrow("printer not connected");
  });

  it("asks the printer for the CANVAS trays", async () => {
    const requests: Array<[number, unknown]> = [];
    await printerApi(stub(requests)).canvas();
    expect(requests).toEqual([[324, undefined]]);
    await expect(printerApi(new NoPrinter()).canvas()).rejects.toThrow("printer not connected");
  });

  const printing = (print: number, requests: Array<[number, unknown]>): Printer => ({
    ...stub(requests),
    snapshot: () => ({
      ...stub(requests).snapshot(),
      statusAt: Date.now(),
      status: { CurrentStatus: [1], PrintInfo: { Status: print } },
    }),
  });

  it.each([
    ["pause", 13, 129],
    ["resume", 6, 131],
    ["stop", 13, 130],
  ])("sends %s as command %i", async (action, print, cmd) => {
    const requests: Array<[number, unknown]> = [];
    await printerApi(printing(print, requests)).controlPrint(action);
    expect(requests).toEqual([[cmd, {}]]);
  });

  it("sends nothing for an unknown action or one the state does not allow", async () => {
    const requests: Array<[number, unknown]> = [];
    const api = printerApi(printing(13, requests));
    await expect(api.controlPrint("home")).rejects.toThrow("unknown print action");
    await expect(api.controlPrint("resume")).rejects.toThrow("the print is not paused");
    expect(requests).toEqual([]);
  });

  it("reports the actions the printer's state allows", () => {
    expect(printerApi(printing(13, [])).snapshot().actions).toEqual([
      "pause",
      "stop",
      "light",
      "fan",
      "speed",
    ]);
    expect(printerApi(printing(6, [])).snapshot().actions).toEqual([
      "resume",
      "stop",
      "light",
      "fan",
      "speed",
    ]);
    expect(printerApi(new NoPrinter()).snapshot().actions).toEqual([]);
  });

  const tunable = (requests: Array<[number, unknown]>, status: object = {}): Printer => ({
    ...stub(requests),
    snapshot: () => ({
      ...stub(requests).snapshot(),
      statusAt: Date.now(),
      status: {
        CurrentStatus: [1],
        PrintInfo: { Status: 13 },
        CurrentFanSpeed: { ModelFan: 40, AuxiliaryFan: 70, BoxFan: 0 },
        LightStatus: { SecondLight: 0, RgbLight: [0, 0, 0] },
        ...status,
      },
    }),
  });

  it.each([
    [{ kind: "light", value: true }, { LightStatus: { SecondLight: 1, RgbLight: [0, 0, 0] } }],
    [{ kind: "speed", value: 130 }, { PrintSpeedPct: 130 }],
    [
      { kind: "fan", fan: "BoxFan", value: 60 },
      { TargetFanSpeed: { ModelFan: 40, AuxiliaryFan: 70, BoxFan: 60 } },
    ],
    [{ kind: "fansOff" }, { TargetFanSpeed: { ModelFan: 0, AuxiliaryFan: 0, BoxFan: 0 } }],
  ])("tunes %j, then asks for a fresh status", async (change, data) => {
    const requests: Array<[number, unknown]> = [];
    await printerApi(tunable(requests)).tune(change);
    expect(requests).toEqual([
      [403, data],
      [0, undefined],
    ]);
  });

  it.each<[unknown, object, string]>([
    [null, {}, "unknown tuning"],
    [{ kind: "nozzle", value: 300 }, {}, "unknown tuning"],
    [{ kind: "light", value: "on" }, {}, "invalid light value"],
    [{ kind: "speed", value: 999 }, {}, "invalid print speed"],
    [{ kind: "fan", fan: "LaserFan", value: 50 }, {}, "unknown fan"],
    [{ kind: "fan", fan: "ModelFan", value: 101 }, {}, "invalid fan speed"],
    [{ kind: "fan", fan: "ModelFan", value: -1 }, {}, "invalid fan speed"],
    [{ kind: "fan", fan: "ModelFan", value: 50 }, { CurrentFanSpeed: {} }, "not reported"],
    [{ kind: "speed", value: 100 }, { CurrentStatus: [0], PrintInfo: {} }, "no print is running"],
  ])("sends nothing for %j with %j", async (change, status, error) => {
    const requests: Array<[number, unknown]> = [];
    await expect(printerApi(tunable(requests, status)).tune(change)).rejects.toThrow(error);
    expect(requests).toEqual([]);
  });

  it("exposes print control and tuning as the only operations that change the printer", () => {
    expect(Object.keys(printerApi(stub([])))).toEqual([
      "snapshot",
      "controlPrint",
      "tune",
      "messages",
      "video",
      "canvas",
      "discover",
    ]);
  });
});
