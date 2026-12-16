import { allowedActions, runAction } from "./commands.ts";
import { Cmd, discover, type Printer } from "./printer.ts";

const PRINT_ACTIONS = ["pause", "resume", "stop"] as const;

/** Operations on the printer. Only `controlPrint` changes what it is doing. */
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
