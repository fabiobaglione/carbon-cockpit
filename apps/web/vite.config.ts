import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [solid()],
  server: {
    port: 5173,
    // Forward API calls to the Fastify server so the browser stays same-origin in development.
    proxy: {
      "/api": process.env.API_URL ?? "http://127.0.0.1:3000",
    },
  },
});
