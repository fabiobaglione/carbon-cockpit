import type { Status } from "../types.ts";
import type { Printer, PrinterSnapshot } from "./printer.ts";

/** A status older than this says nothing about what the printer is doing now (it is polled every 5 s). */
const MAX_STATUS_AGE_MS = 15_000;

// From docs/SDCP.md: machine state (`CurrentStatus`) and print state (`PrintInfo.Status`).
const IDLE = 0;
const PRINTING = 1;
const PAUSING = 5;
const PAUSED = 6;
const STOPPING = 7;
const STOPPED = 8;
const COMPLETE = 9;

/** A move may only be answered once the axes have stopped, and homing takes a while. */
const MOTION_TIMEOUT_MS = 60_000;

type Gate = {
  cmd: number;
  /** How long to wait for the printer's answer, when the default is too short. */
  timeoutMs?: number;
  /** Also allowed while the status is missing or old. */
  withoutStatus?: boolean;
  /** Why the printer's state does not allow the action, or null when it does. */
  refuse: (machine: number[], print: number | undefined) => string | null;
};

function refuseIfBusy(machine: number[], print: number | undefined) {
  // An allowlist, for moves and new prints: after a print the status stays at stopped or complete.
  const printIdle = print === undefined || [IDLE, STOPPED, COMPLETE].includes(print);
  if (!printIdle || machine.length === 0 || !machine.every((s) => s === IDLE))
    return "the printer is not idle";
  return null;
}

/** The printer answers a start only after it has opened the file. */
const START_TIMEOUT_MS = 30_000;

/**
 * Every action that changes the printer, with the states it is allowed in.
 * A new control gets an entry here and is sent with `runAction`.
 */
export const ACTIONS = {
  start: { cmd: 128, timeoutMs: START_TIMEOUT_MS, refuse: refuseIfBusy },
  pause: {
    cmd: 129,
    refuse: (machine, print) => {
      if (!machine.includes(PRINTING)) return "no print is running";
      if (print === PAUSING || print === PAUSED) return "the print is already paused";
      if (print === STOPPING) return "the print is stopping";
      if (print === STOPPED || print === COMPLETE) return "no print is running";
      return null;
    },
  },
  resume: {
    cmd: 131,
    refuse: (_machine, print) => (print === PAUSED ? null : "the print is not paused"),
  },
  stop: {
    cmd: 130,
    // Stopping is the safe direction: missing information must not block it.
    withoutStatus: true,
    refuse: (machine, print) => {
      if (print === STOPPING) return "the print is already stopping";
      // Not just "printing": the leveling before a print reports [5].
      if (print !== PAUSED && machine.length > 0 && machine.every((s) => s === IDLE))
        return "no print is running";
      return null;
    },
  },
  // Live tuning: all three are command 403, with different `Data`.
  light: { cmd: 403, refuse: () => null },
  fan: { cmd: 403, refuse: () => null },
  speed: {
    cmd: 403,
    refuse: (machine, print) => {
      if (print === PAUSED) return null;
      if (print === STOPPING) return "the print is stopping";
      if (!machine.includes(PRINTING) || print === STOPPED || print === COMPLETE)
        return "no print is running";
      return null;
    },
  },
  temperature: { cmd: 403, refuse: () => null },
  jog: { cmd: 401, timeoutMs: MOTION_TIMEOUT_MS, refuse: refuseIfBusy },
  home: { cmd: 402, timeoutMs: MOTION_TIMEOUT_MS, refuse: refuseIfBusy },
} satisfies Record<string, Gate>;

export type Action = keyof typeof ACTIONS;

/** Why `action` is not allowed right now, or null when it is. */
export function refusal(action: Action, snapshot: PrinterSnapshot, now = Date.now()) {
  if (!snapshot.connected) return "printer not connected";
  const gate: Gate = ACTIONS[action];
  const status = snapshot.status as Status | null;
  const fresh = snapshot.statusAt !== null && now - snapshot.statusAt <= MAX_STATUS_AGE_MS;
  if (!fresh || !Array.isArray(status?.CurrentStatus))
    return gate.withoutStatus ? null : "the printer state is unknown";
  return gate.refuse(status.CurrentStatus, status.PrintInfo?.Status);
}

/** The actions the printer's state allows right now. */
export function allowedActions(snapshot: PrinterSnapshot) {
  return (Object.keys(ACTIONS) as Action[]).filter((a) => !refusal(a, snapshot));
}

/** Sends `action` if the printer's state allows it. Rejects when it does not, or when the printer refuses. */
export async function runAction(
  printer: Printer,
  action: Action,
  data: Record<string, unknown> = {},
) {
  const reason = refusal(action, printer.snapshot());
  if (reason) throw new Error(`cannot ${action}: ${reason}`);
  const gate: Gate = ACTIONS[action];
  return printer.request(gate.cmd, data, gate.timeoutMs);
}
