import { Cmd, discover, type Printer } from "./printer.ts";

/** Read-only operations on the printer: nothing here changes it. */
export function printerApi(printer: Printer) {
  return {
    snapshot: () => printer.snapshot(),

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
