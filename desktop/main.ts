import { BrowserWindow } from "electrobun/main";
import { createServer } from "node:http";
// Created by build-appimage.sh: a copy of the repo's dist/ next to src/.
import { listener } from "../../app-dist/server/node.js";

const server = createServer(listener);
server.listen(0, "127.0.0.1", () => {
  const { port } = server.address() as { port: number };
  console.log(`Carbon Cockpit on http://127.0.0.1:${port}`);
  new BrowserWindow({
    title: "Carbon Cockpit",
    url: `http://127.0.0.1:${port}/`,
    frame: { width: 1200, height: 850, x: 120, y: 80 },
  });
});
