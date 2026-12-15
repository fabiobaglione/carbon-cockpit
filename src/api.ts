"use server";
// Server functions: the browser calls these, they run on the server next to the printer.
// A thrown error reaches the browser without its message in production, so the printer
// commands that can fail (the printer is offline, or does not answer) return it instead.
import { api, setPrinterIp as applyPrinterIp } from "./server/instance.ts";
import type { Canvas, Failure, LogEntry, PrinterSnapshot, Video } from "./types.ts";

const failure = (e: unknown): Failure => ({ error: e instanceof Error ? e.message : String(e) });

export async function getPrinter() {
  return api().snapshot() as PrinterSnapshot;
}

export async function setPrinterIp(ip: string): Promise<null | Failure> {
  try {
    applyPrinterIp(ip);
    return null;
  } catch (e) {
    return failure(e);
  }
}

export async function getMessages() {
  return api().messages() as LogEntry[];
}

export async function getCanvas(): Promise<Canvas | Failure> {
  try {
    return (await api().canvas()) as Canvas;
  } catch (e) {
    return failure(e);
  }
}

export async function getVideo(): Promise<Video | Failure> {
  try {
    return (await api().video()) as Video;
  } catch (e) {
    return failure(e);
  }
}
