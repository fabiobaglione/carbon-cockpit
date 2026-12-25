import { BrowserWindow } from "electrobun/main";
import { createServer, type RequestListener } from "node:http";
// Created by build-appimage.sh: a copy of the repo's dist/ next to src/.
import { listener } from "../../app-dist/server/node.js";

// Set by src/server-setup.ts: starts sharing on the network if the settings say so.
const startDesktop = (globalThis as Record<symbol, unknown>)[
  Symbol.for("carbon-cockpit.desktop")
] as (listener: RequestListener) => Promise<RequestListener>;

// The window has its own server, reachable from this machine only.
const server = createServer(await startDesktop(listener));
server.listen(0, "127.0.0.1", () => {
  const { port } = server.address() as { port: number };
  console.log(`Carbon Cockpit on http://127.0.0.1:${port}`);
  new BrowserWindow({
    title: "Carbon Cockpit",
    url: `http://127.0.0.1:${port}/`,
    frame: { width: 1200, height: 850, x: 120, y: 80 },
  });
});
