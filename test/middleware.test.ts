import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import routes from "../src/middleware.ts";

const video = vi.fn(async () => new Response("frame"));
vi.mock("../src/server/instance.ts", () => ({ api: () => ({ video }) }));

const dir = mkdtempSync(join(tmpdir(), "carbon-cockpit-"));
vi.stubEnv("XDG_CONFIG_HOME", dir);
afterAll(() => rmSync(dir, { recursive: true }));

const get = (url: string) =>
  routes({ request: new Request(url) } as never, async () => new Response("page"));

describe("host check on every request", () => {
  it.each(["/", "/video", "/_server"])("refuses an unlisted name at %s", async (path) => {
    const response = (await get(`http://evil.example:3000${path}`)) as Response;
    expect(response.status).toBe(403);
    expect(await response.text()).toContain("ALLOWED_HOSTS");
    expect(video).not.toHaveBeenCalled();
  });

  it.each(["http://192.168.1.20:3000", "http://localhost:3000"])("answers at %s", async (base) => {
    expect(await ((await get(`${base}/video`)) as Response).text()).toBe("frame");
    expect(await ((await get(`${base}/`)) as Response).text()).toBe("page");
  });
});
