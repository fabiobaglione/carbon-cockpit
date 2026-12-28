import { createSocket } from "node:dgram";
import { randomUUID } from "node:crypto";

// Elegoo SDCP v3 (see docs/SDCP.md): UDP discovery on port 3000, JSON over WebSocket on port 3030.
const WS_PORT = 3030;
const DISCOVERY_PORT = 3000;
const LOG_LIMIT = 200;
const ERROR_LIMIT = 50;
const HEARTBEAT_MS = 5000;
const SILENCE_MS = 15_000;

/**
 * Read-only commands. File list (258) and history (320, 321) are left out on purpose:
 * they made the printer drop the connection and probably crash it (see docs/SDCP.md).
 */
export const Cmd = {
  RefreshStatus: 0,
  RefreshAttributes: 1,
  /** CANVAS (multi-filament unit) tray list. Community-documented, not yet checked on our printer. */
  Canvas: 324,
  VideoStream: 386,
} as const;

/** The printer answered a command with a non-zero `Ack`: it refused it. */
export class AckError extends Error {
  cmd: number;
  ack: unknown;

  constructor(cmd: number, ack: unknown) {
    const reason = typeof ack === "number" ? ACK_REASONS[cmd]?.[ack] : undefined;
    super(`the printer refused command ${cmd}: ${reason ? `${reason} ` : ""}(Ack ${String(ack)})`);
    this.name = "AckError";
    this.cmd = cmd;
    this.ack = ack;
  }
}

/** What a non-zero Ack means, for the commands where it is known (see docs/CONTROLS.md). */
const ACK_REASONS: Record<number, Record<number, string>> = {
  // Start print.
  128: {
    1: "printer busy",
    2: "file not found",
    3: "MD5 check failed",
    4: "file I/O error",
    5: "invalid resolution",
    6: "unknown file format",
    7: "file is for another printer model",
  },
  // Jog.
  401: {
    1: "printer busy",
    2: "invalid parameter",
    3: "home this axis before moving it",
    4: "homing failed",
    5: "homing failed",
  },
};

export type PrinterSnapshot = {
  configured: boolean;
  ip: string | null;
  connected: boolean;
  mainboardId: string | null;
  /** Epoch ms of the last status message, or null. */
  statusAt: number | null;
  status: unknown;
  attributes: unknown;
};

export type LogEntry = { at: number; dir: "in" | "out"; message: unknown };

export interface Printer {
  snapshot(): PrinterSnapshot;
  /** Send a command and resolve with the response `Data.Data`. Rejects with `AckError` on a non-zero `Ack`. */
  request(cmd: number, data?: Record<string, unknown>, timeoutMs?: number): Promise<unknown>;
  /** The most recent raw messages in both directions, oldest first. */
  messages(): LogEntry[];
  /** `sdcp/error` and `sdcp/notice` messages, oldest first. Kept apart, so status traffic cannot push them out. */
  errors(): LogEntry[];
  start(): void;
  stop(): void;
}

type Pending = {
  cmd: number;
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
};

export class SdcpPrinter implements Printer {
  #ip: string;
  #mainboardId: string | null;
  #ws: WebSocket | null = null;
  #timer: NodeJS.Timeout | null = null;
  #poll: NodeJS.Timeout | null = null;
  #stopped = true;
  #status: unknown = null;
  #statusAt: number | null = null;
  #attributes: unknown = null;
  #log: LogEntry[] = [];
  #errors: LogEntry[] = [];
  #pending = new Map<string, Pending>();

  constructor(ip: string, mainboardId?: string) {
    this.#ip = ip;
    this.#mainboardId = mainboardId || null;
  }

  snapshot(): PrinterSnapshot {
    return {
      configured: true,
      ip: this.#ip,
      connected: this.#ws?.readyState === WebSocket.OPEN,
      mainboardId: this.#mainboardId,
      statusAt: this.#statusAt,
      status: this.#status,
      attributes: this.#attributes,
    };
  }

  messages() {
    return [...this.#log];
  }

  errors() {
    return [...this.#errors];
  }

  start() {
    this.#stopped = false;
    void this.#connect();
  }

  stop() {
    this.#stopped = true;
    if (this.#timer) clearTimeout(this.#timer);
    if (this.#poll) clearInterval(this.#poll);
    this.#ws?.close();
  }

  request(cmd: number, data: Record<string, unknown> = {}, timeoutMs = 5000): Promise<unknown> {
    const ws = this.#ws;
    const id = this.#mainboardId;
    if (!ws || ws.readyState !== WebSocket.OPEN || !id)
      return Promise.reject(new Error("printer not connected"));
    const requestId = randomUUID().replaceAll("-", "");
    const message = {
      Id: randomUUID().replaceAll("-", ""),
      Data: {
        Cmd: cmd,
        Data: data,
        RequestID: requestId,
        MainboardID: id,
        TimeStamp: Math.floor(Date.now() / 1000),
        From: 0,
      },
      Topic: `sdcp/request/${id}`,
    };
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(requestId);
        reject(new Error(`no response to command ${cmd}`));
      }, timeoutMs);
      this.#pending.set(requestId, { cmd, resolve, reject, timer });
      this.#record("out", message);
      ws.send(JSON.stringify(message));
    });
  }

  #record(dir: "in" | "out", message: unknown) {
    this.#log.push({ at: Date.now(), dir, message });
    if (this.#log.length > LOG_LIMIT) this.#log.shift();
  }

  #retry() {
    if (this.#stopped) return;
    this.#timer = setTimeout(() => void this.#connect(), 3000);
  }

  async #connect() {
    try {
      this.#mainboardId ??= (await discover(this.#ip, 3000))[0]?.MainboardID ?? null;
    } catch {
      // fall through to the retry below
    }
    if (this.#stopped) return; // stopped while discovery was running
    if (!this.#mainboardId) return this.#retry();
    const ws = new WebSocket(`ws://${this.#ip}:${WS_PORT}/websocket`);
    this.#ws = ws;
    let heard = Date.now();
    const drop = () => {
      if (this.#ws !== ws) return; // already dropped
      this.#ws = null;
      if (this.#poll) clearInterval(this.#poll);
      for (const [id, p] of this.#pending) {
        clearTimeout(p.timer);
        p.reject(new Error(`the printer closed the connection while handling command ${p.cmd}`));
        this.#pending.delete(id);
      }
      ws.close();
      this.#retry();
    };
    // Status is pushed on change; the periodic refresh doubles as the heartbeat. A printer that
    // lost power or Wi-Fi often never closes the connection, so silence drops it too.
    this.#poll = setInterval(() => {
      if (Date.now() - heard >= SILENCE_MS) return drop();
      if (ws.readyState === WebSocket.OPEN) void this.request(Cmd.RefreshStatus).catch(() => {});
    }, HEARTBEAT_MS);
    ws.addEventListener("open", () => {
      void this.request(Cmd.RefreshAttributes).catch(() => {});
      void this.request(Cmd.RefreshStatus).catch(() => {});
    });
    ws.addEventListener("message", (event) => {
      if (this.#ws !== ws) return;
      heard = Date.now();
      this.#onMessage(String(event.data));
    });
    ws.addEventListener("error", () => ws.close());
    ws.addEventListener("close", drop);
  }

  #onMessage(raw: string) {
    let msg: {
      Status?: unknown;
      Attributes?: unknown;
      Topic?: string;
      Data?: { RequestID?: string; Data?: unknown };
    };
    try {
      msg = JSON.parse(raw);
    } catch {
      this.#record("in", raw); // "pong" and anything else that is not JSON
      return;
    }
    this.#record("in", msg);
    if (/^sdcp\/(error|notice)\//.test(msg.Topic ?? "")) {
      this.#errors.push({ at: Date.now(), dir: "in", message: msg });
      if (this.#errors.length > ERROR_LIMIT) this.#errors.shift();
    }
    if (msg.Status) {
      this.#status = msg.Status;
      this.#statusAt = Date.now();
    }
    if (msg.Attributes) this.#attributes = msg.Attributes;
    const requestId = msg.Data?.RequestID;
    const pending = requestId ? this.#pending.get(requestId) : undefined;
    if (requestId && pending && msg.Topic?.startsWith("sdcp/response/")) {
      clearTimeout(pending.timer);
      this.#pending.delete(requestId);
      const data = msg.Data?.Data;
      const ack = (data as { Ack?: unknown } | null | undefined)?.Ack;
      if (ack !== undefined && ack !== 0) pending.reject(new AckError(pending.cmd, ack));
      else pending.resolve(data);
    }
  }
}

export type Discovered = {
  Name?: string;
  MachineName?: string;
  MainboardIP?: string;
  MainboardID: string;
  FirmwareVersion?: string;
  ProtocolVersion?: string;
};

/**
 * Send the SDCP discovery probe and collect replies for `timeoutMs`.
 * `address` is the printer IP, or a broadcast address such as 255.255.255.255.
 */
export function discover(address: string, timeoutMs = 2000): Promise<Discovered[]> {
  return new Promise((resolve, reject) => {
    const found = new Map<string, Discovered>();
    const socket = createSocket("udp4");
    const finish = () => {
      clearTimeout(timer);
      socket.close();
      resolve([...found.values()]);
    };
    const timer = setTimeout(finish, timeoutMs);
    socket.on("error", (err) => {
      clearTimeout(timer);
      socket.close();
      reject(err);
    });
    socket.on("message", (buf, rinfo) => {
      try {
        const data = JSON.parse(buf.toString()).Data;
        if (typeof data?.MainboardID === "string")
          found.set(data.MainboardID, { MainboardIP: rinfo.address, ...data });
      } catch {
        // ignore unrelated datagrams
      }
    });
    socket.bind(() => {
      socket.setBroadcast(true);
      socket.send("M99999", DISCOVERY_PORT, address);
    });
  });
}

/** Stand-in used when PRINTER_IP is not set. */
export class NoPrinter implements Printer {
  snapshot(): PrinterSnapshot {
    return {
      configured: false,
      ip: null,
      connected: false,
      mainboardId: null,
      statusAt: null,
      status: null,
      attributes: null,
    };
  }
  request(): Promise<unknown> {
    return Promise.reject(new Error("printer not connected"));
  }
  messages(): LogEntry[] {
    return [];
  }
  errors(): LogEntry[] {
    return [];
  }
  start() {}
  stop() {}
}
