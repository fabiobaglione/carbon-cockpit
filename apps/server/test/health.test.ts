import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import type { Printer } from "../src/printer.ts";

const stub = (requests: Array<[number, unknown]>): Printer => ({
  snapshot: () => ({
    configured: true,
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

describe("api", () => {
  it("reports health", async () => {
    const res = await buildApp().inject("/api/health");
    expect(res.json()).toEqual({ ok: true });
  });

  it("reports an unconfigured printer", async () => {
    const res = await buildApp().inject("/api/printer");
    expect(res.json()).toMatchObject({ configured: false, connected: false });
  });

  it("returns the status snapshot and message log", async () => {
    const app = buildApp({ printer: stub([]) });
    expect((await app.inject("/api/printer")).json()).toMatchObject({
      status: { TempOfNozzle: 20 },
    });
    expect((await app.inject("/api/printer/messages")).json()).toHaveLength(1);
  });

  it("adds a scheme to the camera url", async () => {
    const res = await buildApp({ printer: stub([]) }).inject("/api/printer/video");
    expect(res.json().VideoUrl).toBe("http://192.168.1.5:3031/video");
  });

  it("returns 503 for the camera while the printer is offline", async () => {
    expect((await buildApp().inject("/api/printer/video")).statusCode).toBe(503);
  });

  it("asks the printer for the CANVAS trays", async () => {
    const requests: Array<[number, unknown]> = [];
    const res = await buildApp({ printer: stub(requests) }).inject("/api/printer/canvas");
    expect(res.statusCode).toBe(200);
    expect(requests).toEqual([[324, undefined]]);
    expect((await buildApp().inject("/api/printer/canvas")).statusCode).toBe(503);
  });

  it("has no routes that change the printer", async () => {
    const res = await buildApp({ printer: stub([]) }).inject({
      method: "POST",
      url: "/api/printer/stop",
    });
    expect(res.statusCode).toBe(404);
  });
});
