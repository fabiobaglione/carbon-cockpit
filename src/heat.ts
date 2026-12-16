// Shared by the UI and the server. Limits from docs/CONTROLS.md.
export const HEATERS = {
  nozzle: { name: "Nozzle", key: "TempTargetNozzle", max: 320 },
  bed: { name: "Bed", key: "TempTargetHotbed", max: 110 },
} as const;
export type Heater = keyof typeof HEATERS;

/** New targets in °C. A heater that is left out keeps its target. */
export type Targets = Partial<Record<Heater, number>>;

export const PREHEAT: Array<{ name: string } & Required<Targets>> = [
  { name: "PLA", nozzle: 210, bed: 60 },
  { name: "PETG", nozzle: 240, bed: 70 },
  { name: "ASA", nozzle: 260, bed: 100 },
];
