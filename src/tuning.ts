// Shared by the UI and the server, which accepts nothing else. Values from docs/CONTROLS.md.
export const FANS = ["ModelFan", "AuxiliaryFan", "BoxFan"] as const;
export type Fan = (typeof FANS)[number];

export const SPEED_PRESETS = [
  { name: "Silent", pct: 50 },
  { name: "Balanced", pct: 100 },
  { name: "Sport", pct: 130 },
  { name: "Ludicrous", pct: 160 },
];

export type Tuning =
  | { kind: "light"; value: boolean }
  | { kind: "speed"; value: number }
  | { kind: "fan"; fan: Fan; value: number }
  | { kind: "fansOff" };
