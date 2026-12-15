import { buildApp } from "./app.ts";
import { NoPrinter, SdcpPrinter } from "./printer.ts";

const ip = process.env.PRINTER_IP;
const printer = ip ? new SdcpPrinter(ip, process.env.PRINTER_MAINBOARD_ID) : new NoPrinter();
const app = buildApp({ printer });
if (!ip) app.log.warn("PRINTER_IP is not set: the printer is not connected");

printer.start();
app.addHook("onClose", async () => printer.stop());

await app.listen({ port: Number(process.env.PORT ?? 3000), host: process.env.HOST ?? "127.0.0.1" });
