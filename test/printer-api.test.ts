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
    expect(printerApi(printing(13, [])).snapshot().actions).toEqual(["pause", "stop"]);
    expect(printerApi(printing(6, [])).snapshot().actions).toEqual(["resume", "stop"]);
    expect(printerApi(new NoPrinter()).snapshot().actions).toEqual([]);
  });

  it("exposes print control as the only operation that changes the printer", () => {
    expect(Object.keys(printerApi(stub([])))).toEqual([
      "snapshot",
      "controlPrint",
      "messages",
      "video",
      "canvas",
      "discover",
    ]);
  });
});
