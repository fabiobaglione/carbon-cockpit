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
  connected: boolean;
  mainboardId: string | null;
  statusAt: number | null;
  status: Status | null;
  attributes: Attributes | null;
};

export type LogEntry = { at: number; dir: "in" | "out"; message: unknown };

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok)
    throw new Error((body as { error?: string }).error ?? `request failed: ${res.status}`);
  return body as T;
}

export const getPrinter = () => get<PrinterSnapshot>("/api/printer");
export const getMessages = () => get<LogEntry[]>("/api/printer/messages");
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
  canvas_list?: Array<{ connected?: number; tray_list?: CanvasTray[] }>;
  active_canvas_id?: number;
  active_tray_id?: number;
  auto_refill?: number;
};

export const getCanvas = () => get<Canvas>("/api/printer/canvas");
export const getVideo = () => get<{ VideoUrl?: string; Ack?: number }>("/api/printer/video");
