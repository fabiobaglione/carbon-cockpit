import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { Type } from "typebox";
import { Cmd, discover, type Printer } from "../printer.ts";

const Snapshot = Type.Object({
  configured: Type.Boolean(),
  connected: Type.Boolean(),
  mainboardId: Type.Union([Type.String(), Type.Null()]),
  statusAt: Type.Union([Type.Number(), Type.Null()]),
  status: Type.Any(),
  attributes: Type.Any(),
});
const Failure = Type.Object({ error: Type.String() });

/** Read-only routes: nothing here changes the printer. */
export const printerRoutes =
  (printer: Printer): FastifyPluginAsyncTypebox =>
  async (app) => {
    app.get("/printer", { schema: { response: { 200: Snapshot } } }, async () =>
      printer.snapshot(),
    );

    // Raw SDCP traffic in both directions, to compare the printer with docs/SDCP.md.
    app.get(
      "/printer/messages",
      { schema: { response: { 200: Type.Array(Type.Any()) } } },
      async () => printer.messages(),
    );

    // Asks the printer to start its camera stream and returns the MJPEG URL.
    app.get(
      "/printer/video",
      { schema: { response: { 200: Type.Any(), 503: Failure } } },
      async (_req, reply) => {
        try {
          // The printer replies with a bare "ip:3031/video"; the browser needs a scheme.
          const res = (await printer.request(Cmd.VideoStream, { Enable: 1 })) as {
            VideoUrl?: string;
          };
          const url = res.VideoUrl;
          return url && !/^https?:\/\//.test(url) ? { ...res, VideoUrl: `http://${url}` } : res;
        } catch (e) {
          return reply.code(503).send({ error: String(e instanceof Error ? e.message : e) });
        }
      },
    );

    // CANVAS trays, on demand only: Cmd 324 is unverified on our firmware, so it is never polled.
    app.get(
      "/printer/canvas",
      { schema: { response: { 200: Type.Any(), 503: Failure } } },
      async (_req, reply) => {
        try {
          return await printer.request(Cmd.Canvas);
        } catch (e) {
          return reply.code(503).send({ error: String(e instanceof Error ? e.message : e) });
        }
      },
    );

    // Find printers on the LAN, to learn the IP and mainboard id.
    app.get(
      "/discover",
      { schema: { response: { 200: Type.Array(Type.Any()), 503: Failure } } },
      async (_req, reply) => {
        try {
          return await discover("255.255.255.255");
        } catch (e) {
          return reply.code(503).send({ error: String(e instanceof Error ? e.message : e) });
        }
      },
    );
  };
