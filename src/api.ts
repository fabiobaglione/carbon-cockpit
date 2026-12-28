"use server";
// Server functions: the browser calls these, they run on the server next to the printer.
// A thrown error reaches the browser without its message in production, so the printer
// commands that can fail (the printer is offline, or does not answer) return it instead.
import { getRequestEvent } from "@solidjs/web";
import { api, parsePrinter, printerConfig, setPrinter } from "./server/instance.ts";
import { fromWindow, setSharing, sharingStatus } from "./server/desktop.ts";
import { loadAllowedHosts, parseHosts, saveAllowedHosts } from "./server/config.ts";
import { originRefusal } from "./server/origin.ts";
import type { Action } from "./server/commands.ts";
import type { Discovered } from "./server/printer.ts";
import type { Targets } from "./heat.ts";
import type { Move } from "./motion.ts";
import type { Tuning } from "./tuning.ts";
import type { Canvas, Failure, LogEntry, PrinterSnapshot, Settings } from "./types.ts";
import { errorText } from "./unwrap.ts";

const failure = (e: unknown): Failure => ({ error: errorText(e) });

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
  return {
    ...api().snapshot(),
    allowedHosts: loadAllowedHosts(),
    mainboardIdSetting: printerConfig().mainboardId,
    desktop: fromWindow(getRequestEvent()?.request) ? sharingStatus() : undefined,
  } as PrinterSnapshot;
}

export async function saveSettings(settings: Settings): Promise<null | Failure> {
  return command(async () => {
    // Everything is checked before anything is saved.
    const hosts = parseHosts(settings.allowedHosts);
    parsePrinter(settings.ip, settings.mainboardId);
    if (settings.sharing) {
      if (!fromWindow(getRequestEvent()?.request))
        throw new Error("sharing can only be changed in the desktop app's window");
      await setSharing(settings.sharing);
    }
    setPrinter(settings.ip, settings.mainboardId);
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

export async function loadFilament(tray: {
  canvas_id: number;
  tray_id: number;
}): Promise<null | Failure> {
  return command(async () => {
    await api().loadTray(tray);
    return null;
  });
}

export async function getMessages() {
  return api().messages() as LogEntry[];
}

export async function getErrors() {
  return api().errors() as LogEntry[];
}

/** Printers that answer on the server's network. It sends a broadcast, so it is checked like a change. */
export async function findPrinters(): Promise<Discovered[] | Failure> {
  return command(() => api().discover());
}

export async function getCanvas(): Promise<Canvas | Failure> {
  try {
    return (await api().canvas()) as Canvas;
  } catch (e) {
    return failure(e);
  }
}
