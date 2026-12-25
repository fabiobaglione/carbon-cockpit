import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type RequestListener, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSharing } from "../src/server/config.ts";
import {
  fromWindow,
  setSharing,
  sharingStatus,
  startDesktop,
  stopDesktop,
} from "../src/server/desktop.ts";

/** Answers whether the request counts as coming from the app's window. */
const app: RequestListener = (req, res) => {
  const headers = req.headers as Record<string, string>;
  res.end(String(fromWindow(new Request("http://app/", { headers }))));
};

const listen = (server: Server, port = 0) =>
  new Promise<number>((resolve) =>
    server.listen(port, "0.0.0.0", () => resolve((server.address() as { port: number }).port)),
  );
const freePort = async () => {
  const server = createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
};
const ask = (port: number) =>
  fetch(`http://127.0.0.1:${port}/`, {
    headers: { "x-carbon-window": "1", connection: "close" },
  }).then((r) => r.text());

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "carbon-cockpit-"));
  // configFile() reads these on Linux and Windows; macOS goes by HOME.
  vi.stubEnv("XDG_CONFIG_HOME", dir);
  vi.stubEnv("APPDATA", dir);
  vi.stubEnv("HOME", dir);
});
afterEach(() => {
  stopDesktop();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true });
});

describe("desktop sharing", () => {
  it("is not available outside the desktop app", async () => {
    await expect(setSharing({ share: true, port: 3000 })).rejects.toThrow("only available");
    expect(fromWindow(new Request("http://a/", { headers: { "x-carbon-window": "1" } }))).toBe(
      false,
    );
  });

  it("serves the network without letting it pose as the window", async () => {
    const window = createServer(await startDesktop(app));
    const windowPort = await listen(window);
    const port = await freePort();
    await setSharing({ share: true, port });
    expect(await ask(port)).toBe("false");
    expect(await ask(windowPort)).toBe("true");
    await setSharing({ share: false, port });
    await expect(ask(port)).rejects.toThrow();
    window.close();
  });

  it("starts as saved", async () => {
    await startDesktop(app);
    const port = await freePort();
    await setSharing({ share: true, port });
    stopDesktop();
    await startDesktop(app);
    expect(await ask(port)).toBe("false");
  });

  it("keeps the old port when the new one is taken", async () => {
    await startDesktop(app);
    const port = await freePort();
    await setSharing({ share: true, port });
    const other = createServer();
    const taken = await listen(other);
    await expect(setSharing({ share: true, port: taken })).rejects.toThrow("cannot open port");
    expect(await ask(port)).toBe("false");
    expect(loadSharing()).toEqual({ share: true, port });
    other.close();
  });

  it("reports a saved port it cannot open", async () => {
    await startDesktop(app);
    const port = await freePort();
    await setSharing({ share: true, port });
    stopDesktop();
    const other = createServer();
    await listen(other, port);
    await startDesktop(app);
    expect(sharingStatus().error).toContain("cannot open port");
    other.close();
  });
});
