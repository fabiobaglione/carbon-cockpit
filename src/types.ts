import type { Action } from "./server/commands.ts";

export type Status = {
  CurrentStatus?: number[];
  PreviousStatus?: number;
  TempOfNozzle?: number;
  TempTargetNozzle?: number;
  TempOfHotbed?: number;
  TempTargetHotbed?: number;
  TempOfBox?: number;
  TempTargetBox?: number;
  CurrenCoord?: string;
  CurrentFanSpeed?: Record<string, number>;
  LightStatus?: { SecondLight?: number; RgbLight?: number[] };
  AmsConnectStatus?: number;
  ZOffset?: number;
  PrintSpeed?: number;
  PrintInfo?: {
    Status?: number;
    CurrentLayer?: number;
    TotalLayer?: number;
    CurrentTicks?: number;
    TotalTicks?: number;
    Filename?: string;
    ErrorNumber?: number;
    TaskId?: string;
    PrintSpeed?: number;
    PrintSpeedPct?: number;
    Progress?: number;
  };
};

export type Attributes = Record<string, unknown>;

export type PrinterSnapshot = {
  configured: boolean;
  ip: string | null;
  connected: boolean;
  mainboardId: string | null;
  statusAt: number | null;
  status: Status | null;
  attributes: Attributes | null;
  /** What the printer's state allows right now. */
  actions: Action[];
  /** Names whitelisted in the settings, which the app may be opened as. */
  allowedHosts: string[];
  /** The configured mainboard id; "" when it is discovered. */
  mainboardIdSetting: string;
  /** Network sharing, only in the desktop app's own window. */
  desktop?: { share: boolean; port: number; addresses: string[]; error: string };
};

export type Settings = {
  ip: string;
  mainboardId: string;
  /** Comma-separated. */
  allowedHosts: string;
  sharing?: { share: boolean; port: number };
};

export type LogEntry = { at: number; dir: "in" | "out"; message: unknown };

export type CanvasTray = {
  tray_id?: number;
  status?: number;
  filament_type?: string;
  filament_name?: string;
  brand?: string;
  filament_color?: string;
  min_nozzle_temp?: number;
  max_nozzle_temp?: number;
};
export type Canvas = {
  canvas_list?: Array<{ canvas_id?: number; connected?: number; tray_list?: CanvasTray[] }>;
  active_canvas_id?: number;
  active_tray_id?: number;
  auto_refill?: number;
};

export type Failure = { error: string };
