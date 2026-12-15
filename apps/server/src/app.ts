import cors from "@fastify/cors";
import Fastify from "fastify";
import { NoPrinter, type Printer } from "./printer.ts";
import { health } from "./routes/health.ts";
import { printerRoutes } from "./routes/printer.ts";

export function buildApp(options: { printer?: Printer } = {}) {
  const printer = options.printer ?? new NoPrinter();
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  app.register(cors);
  app.register(health, { prefix: "/api" });
  app.register(printerRoutes(printer), { prefix: "/api" });
  return app;
}
