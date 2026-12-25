export const MACHINE_STATUS = [
  "Idle",
  "Printing",
  "File transferring",
  "Calibrating",
  "Device testing",
  "Leveling",
  "Unknown (6)",
  "Unknown (7)",
  "File checking",
  "Homing",
  "Loading or unloading filament", // unloading observed on the Centauri Carbon (10)
];

// From the SDCP spec. The Centauri may report other values: the UI shows unknown ones as numbers.
export const PRINT_STATUS = [
  "Idle",
  "Homing",
  "Dropping",
  "Exposing",
  "Lifting",
  "Pausing",
  "Paused",
  "Stopping",
  "Stopped",
  "Complete",
  "File checking",
  "Unknown (11)",
  "Unknown (12)",
  "Printing", // observed on the Centauri Carbon (13)
];

export const PRINT_ERROR = [
  "None",
  "File MD5 check failed",
  "File read failed",
  "Resolution mismatch",
  "Format mismatch",
  "Machine model mismatch",
];

export const label = (names: string[], n: number | undefined) =>
  n === undefined ? "-" : (names[n] ?? `Unknown (${n})`);

// SDCP has no progress field: derive the percentage from the layer counts.
// Firmware V1.4.49 does send `Progress` (percent); fall back to layers.
export function progress(
  info: { CurrentLayer?: number; TotalLayer?: number; Progress?: number } | undefined,
) {
  if (info?.Progress !== undefined) return info.Progress;
  const total = info?.TotalLayer ?? 0;
  return total > 0 ? Math.min(100, ((info?.CurrentLayer ?? 0) / total) * 100) : 0;
}

// Ticks are seconds on the Centauri Carbon (the SDCP spec says ms).
export function fmt(seconds: number | undefined) {
  if (seconds === undefined) return "-";
  const s = Math.round(seconds);
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

export const json = (value: unknown) => JSON.stringify(value, null, 2);
