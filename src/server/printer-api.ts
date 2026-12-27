import { HEATERS, type Heater } from "../heat.ts";
import { AXES, HOME_AXES, JOG_STEPS, MAX_STEP_TO_NOZZLE } from "../motion.ts";
import type { Status } from "../types.ts";
import { FANS, SPEED_PRESETS } from "../tuning.ts";
import { allowedActions, runAction, type Action } from "./commands.ts";
import { loadTray } from "./load.ts";
import { Cmd, discover, type Printer } from "./printer.ts";
import { sendFile, type PrintJob, type Report } from "./upload.ts";

const PRINT_ACTIONS = ["pause", "resume", "stop"] as const;

/** The action and `Data` for a tuning change. `input` comes from the browser, so it is checked here. */
function tuning(input: unknown, status: Status | null): [Action, Record<string, unknown>] {
  const { kind, value, fan } = (input ?? {}) as Record<string, unknown>;
  if (kind === "light") {
    if (typeof value !== "boolean") throw new Error(`invalid light value: ${String(value)}`);
    // Like the printer's own UI: the whole object from the status, modified.
    return ["light", { LightStatus: { ...status?.LightStatus, SecondLight: value ? 1 : 0 } }];
  }
  if (kind === "speed") {
    if (!SPEED_PRESETS.some((p) => p.pct === value))
      throw new Error(`invalid print speed: ${String(value)}`);
    return ["speed", { PrintSpeedPct: value }];
  }
  if (kind === "fansOff")
    return ["fan", { TargetFanSpeed: Object.fromEntries(FANS.map((f) => [f, 0])) }];
  if (kind === "fan") {
    if (!FANS.some((f) => f === fan)) throw new Error(`unknown fan: ${String(fan)}`);
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100)
      throw new Error(`invalid fan speed: ${String(value)}`);
    // The printer's own UI always sends all three, so the other two come from the status.
    const current = status?.CurrentFanSpeed;
    const speeds = Object.fromEntries(
      FANS.map((f) => {
        const pct = f === fan ? value : current?.[f];
        if (typeof pct !== "number") throw new Error("the printer has not reported its fan speeds");
        return [f, pct];
      }),
    );
    return ["fan", { TargetFanSpeed: speeds }];
  }
  throw new Error(`unknown tuning: ${String(kind)}`);
}

/** One `Data` per heater, clamped to its limits. All of `input` is checked before anything is sent. */
function temperatures(input: unknown) {
  const entries = Object.entries((input ?? {}) as Record<string, unknown>);
  if (entries.length === 0) throw new Error("no temperature to set");
  return entries.map(([heater, value]) => {
    if (!Object.hasOwn(HEATERS, heater)) throw new Error(`unknown heater: ${heater}`);
    if (typeof value !== "number" || !Number.isFinite(value))
      throw new Error(`invalid ${heater} temperature: ${String(value)}`);
    const { key, max } = HEATERS[heater as Heater];
    return { [key]: Math.min(max, Math.max(0, Math.round(value))) };
  });
}

/** The action and `Data` for a move. */
function motion(input: unknown): [Action, Record<string, unknown>] {
  const { kind, axis, step } = (input ?? {}) as Record<string, unknown>;
  if (kind === "home") {
    if (!HOME_AXES.some((a) => a === axis)) throw new Error(`unknown axis: ${String(axis)}`);
    return ["home", { Axis: axis }];
  }
  if (kind === "jog") {
    if (!AXES.some((a) => a === axis)) throw new Error(`unknown axis: ${String(axis)}`);
    if (typeof step !== "number" || !JOG_STEPS.includes(Math.abs(step)))
      throw new Error(`invalid step: ${String(step)}`);
    if (axis === "Z" && step < -MAX_STEP_TO_NOZZLE)
      throw new Error(`the bed moves at most ${MAX_STEP_TO_NOZZLE} mm at a time toward the nozzle`);
    return ["jog", { Axis: axis, Step: step }];
  }
  throw new Error(`unknown move: ${String(kind)}`);
}

/** Operations on the printer. */
export function printerApi(printer: Printer) {
  return {
    snapshot: () => {
      const snapshot = printer.snapshot();
      return { ...snapshot, actions: allowedActions(snapshot) };
    },

    /** Pause, resume or stop the print. `input` comes from the browser, so it is checked here. */
    async controlPrint(input: unknown) {
      const action = PRINT_ACTIONS.find((a) => a === input);
      if (!action) throw new Error(`unknown print action: ${String(input)}`);
      await runAction(printer, action);
    },

    /** Change the chamber light, the print speed preset or a fan. */
    async tune(input: unknown) {
      const [action, data] = tuning(input, printer.snapshot().status as Status | null);
      await runAction(printer, action, data);
      // Do not wait for the 5 s poll to show the new value.
      void printer.request(Cmd.RefreshStatus).catch(() => {});
    },

    /** Set the nozzle target, the bed target or both. */
    async heat(input: unknown) {
      try {
        // One command per heater, like the printer's own UI.
        for (const data of temperatures(input)) await runAction(printer, "temperature", data);
      } finally {
        void printer.request(Cmd.RefreshStatus).catch(() => {});
      }
    },

    /** Home or jog the axes. */
    async move(input: unknown) {
      const [action, data] = motion(input);
      await runAction(printer, action, data);
      void printer.request(Cmd.RefreshStatus).catch(() => {});
    },

    /** Feed a CANVAS tray to the nozzle. */
    loadTray: (input: unknown) => loadTray(printer, input),

    /** Raw SDCP traffic in both directions, to compare the printer with docs/SDCP.md. */
    messages: () => printer.messages(),

    /** The printer's error and notice messages. */
    errors: () => printer.errors(),

    /** Upload a G-code file and start printing it. For `handleUpload`, which holds the claim. */
    sendFile: (job: PrintJob, report: Report, signal?: AbortSignal) =>
      sendFile(printer, job, report, signal),

    /**
     * Starts the printer's camera and relays its MJPEG stream, so the browser never needs to
     * reach the printer. `signal` aborts when the viewer leaves, which closes the camera connection.
     */
    async video(signal?: AbortSignal) {
      const res = (await printer.request(Cmd.VideoStream, { Enable: 1 })) as { VideoUrl?: string };
      const { ip } = printer.snapshot();
      if (!res.VideoUrl || !ip) throw new Error("the printer has no camera feed");
      // The printer replies with a bare "ip:3031/video". Only the port and path are taken from
      // it: the server fetches from the configured printer and nowhere else.
      const url = new URL(`http://${res.VideoUrl.replace(/^https?:\/\//, "")}`);
      url.hostname = ip;
      const camera = await fetch(url, { signal, redirect: "error" });
      if (!camera.ok) {
        await camera.body?.cancel();
        throw new Error(`the printer camera answered ${camera.status}`);
      }
      return new Response(camera.body, {
        headers: {
          "content-type": camera.headers.get("content-type") ?? "application/octet-stream",
          "cache-control": "no-store",
          // nginx would otherwise buffer the endless response.
          "x-accel-buffering": "no",
        },
      });
    },

    /** CANVAS trays, on demand only: Cmd 324 is unverified on our firmware, so it is never polled. */
    canvas: () => printer.request(Cmd.Canvas),

    /** Find printers on the LAN, to learn the IP and mainboard id. */
    discover: () => discover("255.255.255.255"),
  };
}
