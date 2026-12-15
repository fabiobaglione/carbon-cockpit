import { NoPrinter, SdcpPrinter, type Printer } from "./printer.ts";
import { printerApi } from "./printer-api.ts";

const key = Symbol.for("carbon-cockpit.printer");
const g = globalThis as { [key]?: Printer };

/** The one printer connection of this process (the printer accepts only about 5 clients). */
export function getPrinter(): Printer {
  if (!g[key]) {
    const ip = process.env.PRINTER_IP;
    if (!ip) console.warn("PRINTER_IP is not set: the printer is not connected");
    const printer = ip ? new SdcpPrinter(ip, process.env.PRINTER_MAINBOARD_ID) : new NoPrinter();
    printer.start();
    g[key] = printer;
  }
  return g[key];
}

export const api = () => printerApi(getPrinter());
