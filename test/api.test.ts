import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { controlPrint, saveSettings } from "../src/api.ts";

const request = { current: new Request("http://127.0.0.1:3000") };
const controlled = vi.fn(async () => {});
const setSharing = vi.fn(async () => {});
vi.mock("@solidjs/web", () => ({ getRequestEvent: () => ({ request: request.current }) }));
vi.mock("../src/server/desktop.ts", () => ({
  fromWindow: () => true,
  setSharing: () => setSharing(),
  sharingStatus: () => undefined,
}));
vi.mock("../src/server/instance.ts", async (original) => ({
  ...(await original<typeof import("../src/server/instance.ts")>()),
  api: () => ({ controlPrint: controlled }),
}));

const dir = mkdtempSync(join(tmpdir(), "carbon-cockpit-"));
vi.stubEnv("XDG_CONFIG_HOME", dir);
vi.stubEnv("PRINTER_IP", "");
afterAll(() => rmSync(dir, { recursive: true }));

const from = (origin: string) => {
  request.current = new Request("http://127.0.0.1:3000/_server", {
    method: "POST",
    headers: { origin },
  });
};
beforeEach(() => vi.clearAllMocks());

describe("server functions", () => {
  it("do not reach the printer for another website", async () => {
    from("http://evil.example");
    expect(await controlPrint("pause")).toEqual({
      error: "the request does not come from Carbon Cockpit",
    });
    expect(controlled).not.toHaveBeenCalled();
    from("http://127.0.0.1:3000");
    expect(await controlPrint("pause")).toBeNull();
    expect(controlled).toHaveBeenCalledOnce();
  });

  it("leave the sharing alone when the printer address is wrong", async () => {
    from("http://127.0.0.1:3000");
    const result = await saveSettings({
      ip: "not an address",
      mainboardId: "",
      allowedHosts: "",
      sharing: { share: true, port: 3000 },
    });
    expect(result).toMatchObject({ error: expect.stringContaining("IP address") });
    expect(setSharing).not.toHaveBeenCalled();
  });
});
