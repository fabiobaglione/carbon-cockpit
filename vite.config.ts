import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

// One app: the browser UI plus the server functions that talk to the printer.
export default defineConfig({
  plugins: [
    solid({
      start: { serverSetup: "./src/server-setup.ts", nodeServer: true },
      serverFunctions: true,
    }),
  ],
  server: { port: 3000, host: process.env.HOST ?? "127.0.0.1" },
});
