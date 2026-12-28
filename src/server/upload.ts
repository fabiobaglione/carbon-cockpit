import { createHash, randomUUID } from "node:crypto";
import { refusal, runAction } from "./commands.ts";
import { originRefusal } from "./origin.ts";
import { Cmd, type Printer } from "./printer.ts";
import { errorText } from "../unwrap.ts";

// Upload and print, in the order and with the fields OrcaSlicer 2.5.4 uses (docs/CONTROLS.md).
const CHUNK = 1024 * 1024;
const MAX_FILE = 512 * CHUNK; // the file is held in memory while it is sent on
const CHUNK_TIMEOUT_MS = 60_000;
const CHECK_TIMEOUT_MS = 60_000;
// `CurrentStatus`: receiving a file, and checking it.
const BUSY_WITH_FILE = [2, 8];

export type SlotMapping = { t: number; canvas_id: number; tray_id: number };

export type PrintJob = {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
  leveling: boolean;
  timelapse: boolean;
  smoothPlate: boolean;
  /** Which CANVAS tray feeds each tool; empty without CANVAS. */
  slots: SlotMapping[];
};

export type Progress =
  | { phase: "uploading"; sent: number; total: number }
  | { phase: "checking" | "starting" | "done" }
  | { error: string };

export type Report = (progress: Progress) => void;

/** The name the file gets on the printer. */
export function printFileName(input: unknown) {
  const base = typeof input === "string" ? (input.split(/[\\/]/).pop() ?? "") : "";
  const stem = /^([\s\S]*)\.gcode$/i.exec(base)?.[1];
  const clean = stem
    ?.replace(/[^\p{L}\p{N} ._()+-]/gu, "_")
    .replace(/^[. ]+/, "")
    .slice(0, 100);
  if (!clean) throw new Error("choose a .gcode file");
  return `${clean}.gcode`;
}

function slotMap(input: string | null): SlotMapping[] {
  if (!input) return [];
  const list: unknown = JSON.parse(input);
  const index = (n: unknown): n is number =>
    Number.isInteger(n) && Number(n) >= 0 && Number(n) < 16;
  if (!Array.isArray(list)) throw new Error("invalid tray mapping");
  return list.map((entry) => {
    const { t, canvas_id, tray_id } = (entry ?? {}) as Record<string, unknown>;
    if (!index(t) || !index(canvas_id) || !index(tray_id)) throw new Error("invalid tray mapping");
    return { t, canvas_id, tray_id };
  });
}

/** Everything but the file, from the query of an upload. */
export function printSettings(query: URLSearchParams): Omit<PrintJob, "bytes"> {
  return {
    name: printFileName(query.get("name")),
    leveling: query.get("leveling") === "1",
    timelapse: query.get("timelapse") === "1",
    smoothPlate: query.get("plate") === "1",
    slots: slotMap(query.get("slots")),
  };
}

/** One request per 1 MiB chunk, sequentially, to the printer's upload endpoint. */
async function upload(ip: string, job: PrintJob, report: Report, signal?: AbortSignal) {
  const { name, bytes } = job;
  const md5 = createHash("md5").update(bytes).digest("hex");
  const uuid = randomUUID();
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    const chunk = bytes.subarray(offset, offset + CHUNK);
    const form = new FormData();
    form.append("Check", "1");
    form.append("S-File-MD5", md5);
    form.append("Offset", String(offset));
    form.append("Uuid", uuid);
    form.append("TotalSize", String(bytes.length));
    form.append("File", new Blob([chunk]), name);
    const timeout = AbortSignal.timeout(CHUNK_TIMEOUT_MS);
    const response = await fetch(`http://${ip}:3030/uploadFile/upload`, {
      method: "POST",
      body: form,
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const text = await response.text();
    let answer: { code?: string; messages?: Array<{ field?: unknown; message?: unknown }> } = {};
    try {
      answer = JSON.parse(text) ?? {};
    } catch {
      // not JSON: reported below
    }
    if (!response.ok || answer.code !== "000000") {
      const reasons = answer.messages?.map((m) => `${String(m.field)}: ${String(m.message)}`);
      throw new Error(
        `the printer refused the upload: ${reasons?.join(", ") || `HTTP ${response.status}`}`,
      );
    }
    report({ phase: "uploading", sent: offset + chunk.length, total: bytes.length });
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until the printer has checked the file it received. */
async function fileCheck(printer: Printer, delayMs: number) {
  const deadline = Date.now() + CHECK_TIMEOUT_MS;
  await sleep(delayMs);
  for (;;) {
    const asked = Date.now();
    await printer.request(Cmd.RefreshStatus);
    // The status comes in a message of its own, after the response.
    await sleep(delayMs);
    const { status, statusAt } = printer.snapshot();
    const machine = (status as { CurrentStatus?: number[] } | null)?.CurrentStatus;
    if (statusAt !== null && statusAt >= asked && !machine?.some((s) => BUSY_WITH_FILE.includes(s)))
      return;
    if (Date.now() > deadline)
      throw new Error("the printer is still checking the file: start it from the printer");
  }
}

const ONE_AT_A_TIME = "another file is being sent to the printer";
let sending = false;

function claim() {
  if (sending) throw new Error(ONE_AT_A_TIME);
  sending = true;
  return () => void (sending = false);
}

/** Uploads the file and starts it, if the printer is idle. One file at a time. */
export async function printFile(...args: Parameters<typeof sendFile>) {
  const release = claim();
  try {
    await sendFile(...args);
  } finally {
    release();
  }
}

/** `printFile` for a caller that already holds the claim, as `handleUpload` does. */
export async function sendFile(
  printer: Printer,
  job: PrintJob,
  report: Report,
  signal?: AbortSignal,
  delayMs = 1000,
) {
  const busy = refusal("start", printer.snapshot());
  const { ip } = printer.snapshot();
  if (busy || !ip) throw new Error(`cannot start: ${busy ?? "printer not connected"}`);
  await upload(ip, job, report, signal);
  report({ phase: "checking" });
  await fileCheck(printer, delayMs);
  // Nobody is watching any more: leave the file on the printer and do not start it.
  signal?.throwIfAborted();
  report({ phase: "starting" });
  await runAction(printer, "start", {
    Filename: `/local/${job.name}`,
    StartLayer: 0,
    Calibration_switch: job.leveling ? 1 : 0,
    PrintPlatformType: job.smoothPlate ? 1 : 0,
    Tlp_Switch: job.timelapse ? 1 : 0,
    ...(job.slots.length > 0 && { slot_map: job.slots }),
  });
  report({ phase: "done" });
}

/** The request body, given up on as soon as it passes `max` bytes, declared or not. */
async function readBody(request: Request, max: number) {
  const tooLarge = `the file is larger than ${max / CHUNK} MB`;
  if (Number(request.headers.get("content-length")) > max) throw new Error(tooLarge);
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > max) throw new Error(tooLarge);
    parts.push(part);
  }
  return new Uint8Array(Buffer.concat(parts, size));
}

const refuse = (status: number, error: string) => Response.json({ error }, { status });

type Target = {
  snapshot: () => Parameters<typeof refusal>[1];
  sendFile: (job: PrintJob, report: Report, signal?: AbortSignal) => Promise<void>;
};

/**
 * `POST /upload?name=...` with the file as the body. Answers with one JSON `Progress` per line,
 * or with `{ error }` and an error status when it cannot begin.
 */
export async function handleUpload(
  request: Request,
  printer: Target,
  maxBytes = MAX_FILE,
): Promise<Response> {
  if (request.method !== "POST") return refuse(405, "use POST");
  const forbidden = originRefusal(request);
  if (forbidden) return refuse(403, forbidden);
  if (sending) return refuse(409, ONE_AT_A_TIME);
  const busy = refusal("start", printer.snapshot());
  if (busy) return refuse(409, `cannot start: ${busy}`);

  const release = claim();
  let job: PrintJob;
  try {
    const settings = printSettings(new URL(request.url).searchParams);
    const bytes = await readBody(request, maxBytes);
    if (bytes.length === 0) throw new Error("the file is empty");
    job = { ...settings, bytes };
  } catch (e) {
    release();
    return refuse(400, errorText(e));
  }

  const abort = new AbortController();
  const lines = new ReadableStream<Uint8Array>({
    start(controller) {
      const report: Report = (progress) => {
        if (!abort.signal.aborted)
          controller.enqueue(new TextEncoder().encode(`${JSON.stringify(progress)}\n`));
      };
      void printer
        .sendFile(job, report, abort.signal)
        .catch((e) => report({ error: errorText(e) }))
        .finally(() => {
          release();
          if (!abort.signal.aborted) controller.close();
        });
    },
    cancel: () => abort.abort(),
  });
  return new Response(lines, {
    headers: {
      "content-type": "application/x-ndjson",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}
