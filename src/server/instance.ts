import { loadPrinterIp, parseAddress, savePrinterIp } from "./config.ts";
import { NoPrinter, SdcpPrinter, type Printer } from "./printer.ts";
import { printerApi } from "./printer-api.ts";

const key = Symbol.for("carbon-cockpit.printer");
const g = globalThis as { [key]?: Printer };

function connect(printer: Printer) {
  printer.start();
  return (g[key] = printer);
}

/** The one printer connection of this process (the printer accepts only about 5 clients). */
export function getPrinter(): Printer {
  if (g[key]) return g[key];
  // The address saved from the UI wins; the environment is the default.
  const saved = loadPrinterIp();
  const ip = saved ?? process.env.PRINTER_IP;
  if (!ip) {
    console.warn("No printer IP: set it in the app settings or with PRINTER_IP");
    return connect(new NoPrinter());
  }
  // PRINTER_MAINBOARD_ID belongs to PRINTER_IP: a saved address discovers its own.
  return connect(new SdcpPrinter(ip, saved ? undefined : process.env.PRINTER_MAINBOARD_ID));
}

/** Saves the printer address and replaces the connection with one to it. */
export function setPrinterIp(input: unknown) {
  const ip = parseAddress(input);
  if (!ip) throw new Error("Enter an IP address or a hostname, such as 192.168.1.50");
  savePrinterIp(ip);
  g[key]?.stop();
  connect(new SdcpPrinter(ip));
}

export const api = () => printerApi(getPrinter());
