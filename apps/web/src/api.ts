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
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `request failed: ${res.status}`);
  return body as T;
}

export const getPrinter = () => get<PrinterSnapshot>("/api/printer");
export const getMessages = () => get<LogEntry[]>("/api/printer/messages");
export const getVideo = () => get<{ VideoUrl?: string; Ack?: number }>("/api/printer/video");
export const discover = () => get<Array<Record<string, unknown>>>("/api/discover");
