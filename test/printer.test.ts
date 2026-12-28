import { afterEach, describe, expect, it, vi } from "vitest";
import { AckError, Cmd, SdcpPrinter } from "../src/server/printer.ts";

class FakeSocket extends EventTarget {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 1;
  sent: Array<{ Data: { RequestID: string } }> = [];

  constructor() {
    super();
    FakeSocket.last = this;
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  close() {}
  reply(data: unknown) {
    const message = {
      Topic: "sdcp/response/x",
      Data: { RequestID: this.sent.at(-1)!.Data.RequestID, Data: data },
    };
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
}

describe("SdcpPrinter.request", () => {
  let printer: SdcpPrinter;
  afterEach(() => {
    printer.stop();
    vi.unstubAllGlobals();
  });

  const send = async (cmd: number, reply: unknown) => {
    vi.stubGlobal("WebSocket", FakeSocket);
    printer = new SdcpPrinter("192.0.2.1", "x");
    printer.start();
    await vi.waitFor(() => expect(FakeSocket.last).toBeDefined());
    const result = printer.request(cmd, {}, 200);
    FakeSocket.last.reply(reply);
    return result;
  };

  it.each([{ Ack: 0, VideoUrl: "a" }, { canvas_list: [] }])("resolves with %j", async (data) => {
    await expect(send(386, data)).resolves.toEqual(data);
  });

  it.each([1, -1])("rejects on Ack %i", async (ack) => {
    const result = send(129, { Ack: ack });
    await expect(result).rejects.toBeInstanceOf(AckError);
    await expect(result).rejects.toMatchObject({ cmd: 129, ack });
  });

  it("says that an axis must be homed before a jog", async () => {
    await expect(send(401, { Ack: 3 })).rejects.toThrow(
      "the printer refused command 401: home this axis before moving it (Ack 3)",
    );
  });

  it("names the reason a print did not start", async () => {
    await expect(send(128, { Ack: 2 })).rejects.toThrow(
      "the printer refused command 128: file not found (Ack 2)",
    );
  });
});

describe("SdcpPrinter heartbeat", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("drops a silent connection, without waiting for close, and reconnects", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    const printer = new SdcpPrinter("192.0.2.1", "x");
    printer.start();
    const first = FakeSocket.last;
    await vi.advanceTimersByTimeAsync(12_000);
    const waiting = expect(printer.request(Cmd.Canvas, {}, 60_000)).rejects.toThrow(
      "closed the connection",
    );
    await vi.advanceTimersByTimeAsync(3000);
    await waiting;
    expect(printer.snapshot().connected).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(FakeSocket.last).not.toBe(first);
    expect(printer.snapshot().connected).toBe(true);
    printer.stop();
  });
});

describe("SdcpPrinter.errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps error and notice messages apart from the rest of the traffic", async () => {
    vi.stubGlobal("WebSocket", FakeSocket);
    const printer = new SdcpPrinter("192.0.2.1", "x");
    printer.start();
    await vi.waitFor(() => expect(FakeSocket.last).toBeDefined());
    const receive = (Topic: string) =>
      FakeSocket.last.dispatchEvent(
        new MessageEvent("message", { data: JSON.stringify({ Topic }) }),
      );
    receive("sdcp/error/x");
    for (let i = 0; i < 300; i++) receive("sdcp/status/x");
    receive("sdcp/notice/x");
    expect(printer.errors().map((e) => (e.message as { Topic: string }).Topic)).toEqual([
      "sdcp/error/x",
      "sdcp/notice/x",
    ]);
    printer.stop();
  });
});
