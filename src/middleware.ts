// Requests answered by the server itself, before pages and server functions.
import type { StartMiddleware } from "@solidjs/vite-plugin";
import { api } from "./server/instance.ts";

/** The camera, served by the app: an endless response, so it cannot be a server function. */
const video: StartMiddleware = async (event, next) => {
  const { url, signal } = event.request;
  if (new URL(url).pathname !== "/video") return next();
  try {
    return await api().video(signal);
  } catch (e) {
    return new Response(e instanceof Error ? e.message : String(e), { status: 502 });
  }
};

export default video;
