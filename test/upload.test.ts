import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoPrinter, type Printer } from "../src/server/printer.ts";
import {
  handleUpload,
  printFile,
  printFileName,
  printSettings,
  type PrintJob,
  type Progress,
} from "../src/server/upload.ts";

/** A printer that reports `checks` status values while it checks a file, then `after`. */
function printer(sent: Array<[number, unknown]>, checks: number[][] = [], after = [0]): Printer {
  let status = { CurrentStatus: [0] };
  let statusAt = Date.now();
  return {
    snapshot: () => ({
      configured: true,
      ip: "192.0.2.1",
      connected: true,
      mainboardId: "x",
      statusAt,
      status,
      attributes: null,
    }),
    request: async (cmd, data) => {
      sent.push([cmd, data]);
      if (cmd === 0) {
        status = { CurrentStatus: checks.shift() ?? after };
        statusAt = Date.now();
      }
      return { Ack: 0 };
    },
    messages: () => [],
    errors: () => [],
    start() {},
    stop() {},
  };
}

/** The printer's upload endpoint, answering every chunk with `answer`. */
function endpoint(answer: object = { code: "000000" }) {
  const chunks: FormData[] = [];
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    chunks.push(init.body as FormData);
    return Response.json(answer);
  });
  vi.stubGlobal("fetch", fetch);
  return { chunks, fetch };
}

const job: PrintJob = {
  name: "part.gcode",
  bytes: new Uint8Array(1024 * 1024 + 5).fill(65),
  leveling: true,
  timelapse: false,
  smoothPlate: true,
  slots: [],
};

afterEach(() => vi.unstubAllGlobals());

describe("print file name", () => {
  it.each([
    ["part.gcode", "part.gcode"],
    ["C:\\prints\\Part.GCODE", "Part.gcode"],
    ["../../etc/x.gcode", "x.gcode"],
    ['a"b\n;.gcode', "a_b__.gcode"],
    [".hidden.gcode", "hidden.gcode"],
    ["città (2).gcode", "città (2).gcode"],
  ])("turns %j into %j", (input, name) => expect(printFileName(input)).toBe(name));

  it.each(["", "part.stl", ".gcode", "dir.gcode/", null])("refuses %j", (input) => {
    expect(() => printFileName(input)).toThrow("choose a .gcode file");
  });
});

describe("print settings", () => {
  it("reads the options and the tray mapping", () => {
    const query = new URLSearchParams({
      name: "a.gcode",
      timelapse: "1",
      slots: '[{"t":2,"canvas_id":0,"tray_id":1}]',
    });
    expect(printSettings(query)).toEqual({
      name: "a.gcode",
      leveling: false,
      timelapse: true,
      smoothPlate: false,
      slots: [{ t: 2, canvas_id: 0, tray_id: 1 }],
    });
  });

  it.each(["{}", "[null]", '[{"t":-1,"canvas_id":0,"tray_id":0}]', '[{"t":0,"tray_id":0}]'])(
    "refuses the mapping %s",
    (slots) => {
      expect(() => printSettings(new URLSearchParams({ name: "a.gcode", slots }))).toThrow(
        "invalid tray mapping",
      );
    },
  );
});

describe("upload and print", () => {
  it("sends the chunks, waits for the file check and starts, like OrcaSlicer", async () => {
    const { chunks, fetch } = endpoint();
    const sent: Array<[number, unknown]> = [];
    const steps: Progress[] = [];
    await printFile(printer(sent, [[8], [8]]), job, (s) => steps.push(s), undefined, 0);

    expect(fetch.mock.calls[0]![0]).toBe("http://192.0.2.1:3030/uploadFile/upload");
    expect(chunks.map((c) => [c.get("Offset"), (c.get("File") as File).size])).toEqual([
      ["0", 1024 * 1024],
      ["1048576", 5],
    ]);
    expect(Object.fromEntries(chunks[0]!)).toMatchObject({
      Check: "1",
      "S-File-MD5": createHash("md5").update(job.bytes).digest("hex"),
      TotalSize: String(job.bytes.length),
    });
    expect(chunks[1]!.get("Uuid")).toBe(chunks[0]!.get("Uuid"));
    expect((chunks[0]!.get("File") as File).name).toBe("part.gcode");

    expect(sent.map(([cmd]) => cmd)).toEqual([0, 0, 0, 128]);
    expect(sent.at(-1)![1]).toEqual({
      Filename: "/local/part.gcode",
      StartLayer: 0,
      Calibration_switch: 1,
      PrintPlatformType: 1,
      Tlp_Switch: 0,
    });
    expect(steps.map((s) => "phase" in s && s.phase)).toEqual([
      "uploading",
      "uploading",
      "checking",
      "starting",
      "done",
    ]);
  });

  it("sends the tray mapping when there is one", async () => {
    endpoint();
    const sent: Array<[number, unknown]> = [];
    const slots = [{ t: 0, canvas_id: 0, tray_id: 3 }];
    await printFile(printer(sent), { ...job, slots }, () => {}, undefined, 0);
    expect(sent.at(-1)![1]).toMatchObject({ slot_map: slots });
  });

  it("stops at the printer's refusal of a chunk", async () => {
    const { fetch } = endpoint({ code: "111111", messages: [{ field: "File", message: -3 }] });
    const sent: Array<[number, unknown]> = [];
    await expect(printFile(printer(sent), job, () => {}, undefined, 0)).rejects.toThrow(
      "the printer refused the upload: File: -3",
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(sent).toEqual([]);
  });

  it("does not start when the printer is busy after the upload", async () => {
    endpoint();
    const sent: Array<[number, unknown]> = [];
    await expect(printFile(printer(sent, [], [1]), job, () => {}, undefined, 0)).rejects.toThrow(
      "cannot start: the printer is not idle",
    );
    expect(sent.map(([cmd]) => cmd)).not.toContain(128);
  });

  it("does not start once the viewer has left", async () => {
    endpoint();
    const sent: Array<[number, unknown]> = [];
    const abort = new AbortController();
    const report = (s: Progress) => {
      if ("phase" in s && s.phase === "checking") abort.abort();
    };
    await expect(printFile(printer(sent), job, report, abort.signal, 0)).rejects.toThrow();
    expect(sent.map(([cmd]) => cmd)).not.toContain(128);
  });

  it("uploads nothing without a printer", async () => {
    const { fetch } = endpoint();
    await expect(printFile(new NoPrinter(), job, () => {})).rejects.toThrow(
      "printer not connected",
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("POST /upload", () => {
  const post = (query: string, origin = "http://127.0.0.1:3000", body = "G28\n") =>
    new Request(`http://127.0.0.1:3000/upload?${query}`, {
      method: "POST",
      headers: { origin },
      body,
    });
  const target = (sendFile = vi.fn(async () => {})) => ({
    snapshot: () => printer([]).snapshot(),
    sendFile,
  });

  it.each<[string, Request, number]>([
    ["another site", post("name=a.gcode", "http://evil.example"), 403],
    ["another file type", post("name=a.stl"), 400],
    ["an empty file", post("name=a.gcode", undefined, ""), 400],
    ["a read", new Request("http://127.0.0.1:3000/upload"), 405],
  ])("refuses %s", async (_name, request, status) => {
    const t = target();
    expect((await handleUpload(request, t)).status).toBe(status);
    expect(t.sendFile).not.toHaveBeenCalled();
  });

  it("refuses while the printer is not there", async () => {
    const offline = { snapshot: () => new NoPrinter().snapshot(), sendFile: vi.fn() };
    const response = await handleUpload(post("name=a.gcode"), offline);
    expect(await response.json()).toEqual({ error: "cannot start: printer not connected" });
  });

  it("answers with one line per step, ending with the error", async () => {
    const t = {
      ...target(),
      sendFile: async (_job: PrintJob, report: (s: Progress) => void) => {
        report({ phase: "checking" });
        throw new Error("boom");
      },
    };
    const response = await handleUpload(post("name=a.gcode"), t);
    expect(await response.text()).toBe('{"phase":"checking"}\n{"error":"boom"}\n');
  });

  it("is refused at once while another file, such as a filament load, is being sent", async () => {
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => (answer = resolve)));
    const load = printFile(printer([]), job, () => {}, undefined, 0);
    const t = target();
    const request = post("name=a.gcode");
    expect((await handleUpload(request, t)).status).toBe(409);
    expect(request.bodyUsed).toBe(false);
    answer(Response.json({ code: "111111" }));
    await expect(load).rejects.toThrow("refused the upload");
  });

  it("stops reading a body of undeclared size at the limit", async () => {
    let pulled = 0;
    const body = new ReadableStream({
      pull(controller) {
        pulled++;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });
    const request = new Request("http://127.0.0.1:3000/upload?name=a.gcode", {
      method: "POST",
      headers: { origin: "http://127.0.0.1:3000" },
      body,
      duplex: "half",
    } as RequestInit);
    const response = await handleUpload(request, target(), 2 * 1024 * 1024);
    expect(await response.json()).toEqual({ error: "the file is larger than 2 MB" });
    expect(pulled).toBeLessThan(10);
  });

  it("takes one file at a time", async () => {
    let finish = () => {};
    const slow = target(vi.fn(() => new Promise<void>((resolve) => (finish = resolve))));
    const first = await handleUpload(post("name=a.gcode"), slow);
    expect((await handleUpload(post("name=b.gcode"), slow)).status).toBe(409);
    finish();
    await first.text();
    const next = await handleUpload(post("name=c.gcode"), target());
    expect(next.status).toBe(200);
    await next.text();
  });
});
