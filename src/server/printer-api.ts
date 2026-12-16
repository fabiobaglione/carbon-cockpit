import type { Status } from "../types.ts";
import { FANS, SPEED_PRESETS } from "../tuning.ts";
import { allowedActions, runAction, type Action } from "./commands.ts";
import { Cmd, discover, type Printer } from "./printer.ts";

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

/** Operations on the printer. Only `controlPrint` and `tune` change what it is doing. */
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

    /** Raw SDCP traffic in both directions, to compare the printer with docs/SDCP.md. */
    messages: () => printer.messages(),

    /** Asks the printer to start its camera stream and returns the MJPEG URL. */
    async video() {
      // The printer replies with a bare "ip:3031/video"; the browser needs a scheme.
      const res = (await printer.request(Cmd.VideoStream, { Enable: 1 })) as { VideoUrl?: string };
      const url = res.VideoUrl;
      return url && !/^https?:\/\//.test(url) ? { ...res, VideoUrl: `http://${url}` } : res;
    },

    /** CANVAS trays, on demand only: Cmd 324 is unverified on our firmware, so it is never polled. */
    canvas: () => printer.request(Cmd.Canvas),

    /** Find printers on the LAN, to learn the IP and mainboard id. */
    discover: () => discover("255.255.255.255"),
  };
}
