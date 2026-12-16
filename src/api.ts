"use server";
// Server functions: the browser calls these, they run on the server next to the printer.
// A thrown error reaches the browser without its message in production, so the printer
// commands that can fail (the printer is offline, or does not answer) return it instead.
import { getRequestEvent } from "@solidjs/web";
import { api, setPrinterIp as applyPrinterIp } from "./server/instance.ts";
import { loadAllowedHosts, parseHosts, saveAllowedHosts } from "./server/config.ts";
import { originRefusal } from "./server/origin.ts";
import type { Action } from "./server/commands.ts";
import type { Targets } from "./heat.ts";
import type { Move } from "./motion.ts";
import type { Tuning } from "./tuning.ts";
import type { Canvas, Failure, LogEntry, PrinterSnapshot, Video } from "./types.ts";

const failure = (e: unknown): Failure => ({ error: e instanceof Error ? e.message : String(e) });

/** Every server function that changes something runs through here. */
async function command<T>(run: () => T | Promise<T>): Promise<T | Failure> {
  try {
    const refused = originRefusal(getRequestEvent()?.request);
    if (refused) throw new Error(refused);
    return await run();
  } catch (e) {
    return failure(e);
  }
}

export async function getPrinter() {
  return { ...api().snapshot(), allowedHosts: loadAllowedHosts() } as PrinterSnapshot;
}

export async function saveSettings(ip: string, allowedHosts: string): Promise<null | Failure> {
  return command(() => {
    const hosts = parseHosts(allowedHosts);
    // Only a new address replaces the connection. No printer yet and none typed is fine.
    if (ip !== (api().snapshot().ip ?? "")) applyPrinterIp(ip);
    saveAllowedHosts(hosts);
    return null;
  });
}

export async function controlPrint(action: Action): Promise<null | Failure> {
  return command(async () => {
    await api().controlPrint(action);
    return null;
  });
}

export async function tunePrinter(change: Tuning): Promise<null | Failure> {
  return command(async () => {
    await api().tune(change);
    return null;
  });
}

export async function setTemperatures(targets: Targets): Promise<null | Failure> {
  return command(async () => {
    await api().heat(targets);
    return null;
  });
}

export async function movePrinter(move: Move): Promise<null | Failure> {
  return command(async () => {
    await api().move(move);
    return null;
  });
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
