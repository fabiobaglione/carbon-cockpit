import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

// One app: the browser UI plus the server functions that talk to the printer.
export default defineConfig(({ command }) => {
  // The build evaluates server-setup: it must not connect to a saved printer, or it never exits.
  if (command === "build") process.env.CARBON_COCKPIT_BUILD = "1";
  return {
    plugins: [
      solid({
        start: { serverSetup: "./src/server-setup.ts", nodeServer: true },
        serverFunctions: true,
      }),
    ],
    server: { port: 3000, host: process.env.HOST ?? "127.0.0.1" },
  };
});
