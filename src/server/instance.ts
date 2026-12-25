import {
  loadMainboardId,
  loadPrinterIp,
  parseAddress,
  parseMainboardId,
  saveMainboardId,
  savePrinterIp,
} from "./config.ts";
import { NoPrinter, SdcpPrinter, type Printer } from "./printer.ts";
import { printerApi } from "./printer-api.ts";

const key = Symbol.for("carbon-cockpit.printer");
const g = globalThis as { [key]?: Printer };

function connect(printer: Printer) {
  printer.start();
  return (g[key] = printer);
}

/** The configured printer: what was saved from the UI wins, the environment is the default. */
export function printerConfig() {
  const ip = loadPrinterIp() ?? process.env.PRINTER_IP ?? "";
  // PRINTER_MAINBOARD_ID belongs to PRINTER_IP: another address discovers its own.
  const fromEnv = ip === process.env.PRINTER_IP ? process.env.PRINTER_MAINBOARD_ID : "";
  return { ip, mainboardId: loadMainboardId() ?? fromEnv ?? "" };
}

/** The one printer connection of this process (the printer accepts only about 5 clients). */
export function getPrinter(): Printer {
  if (g[key]) return g[key];
  const { ip, mainboardId } = printerConfig();
  if (!ip) {
    console.warn("No printer IP: set it in the app settings or with PRINTER_IP");
    return connect(new NoPrinter());
  }
  return connect(new SdcpPrinter(ip, mainboardId));
}

/** Saves the printer and, when it changed, replaces the connection with one to it. */
export function setPrinter(ipInput: unknown, idInput: unknown) {
  const current = printerConfig();
  const mainboardId = parseMainboardId(idInput);
  if (mainboardId === null) throw new Error("A mainboard ID has only letters, digits and dashes");
  // No printer yet and none typed is fine.
  if (ipInput === "" && !current.ip) return;
  const ip = parseAddress(ipInput);
  if (!ip) throw new Error("Enter an IP address or a hostname, such as 192.168.1.50");
  if (ip === current.ip && mainboardId === current.mainboardId) return;
  savePrinterIp(ip);
  saveMainboardId(mainboardId);
  g[key]?.stop();
  connect(new SdcpPrinter(ip, mainboardId));
}

export const api = () => printerApi(getPrinter());
