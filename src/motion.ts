// Shared by the UI and the server, which accepts nothing else. See docs/CONTROLS.md.
export const AXES = ["X", "Y", "Z"] as const;
export type Axis = (typeof AXES)[number];

export const HOME_AXES = [...AXES, "XYZ"] as const;

export const JOG_STEPS = [0.1, 1, 10, 50];
/** Z− raises the bed toward the nozzle, so one jog in that direction stays short. */
export const MAX_STEP_TO_NOZZLE = 10;

export type Move =
  { kind: "home"; axis: (typeof HOME_AXES)[number] } | { kind: "jog"; axis: Axis; step: number };
