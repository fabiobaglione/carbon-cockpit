// Requests answered by the server itself, before pages and server functions.
import type { StartMiddleware } from "@solidjs/vite-plugin";
import { api } from "./server/instance.ts";
import { handleUpload } from "./server/upload.ts";

/** The camera, served by the app: an endless response, so it cannot be a server function. */
const routes: StartMiddleware = async (event, next) => {
  const { url, signal } = event.request;
  const { pathname } = new URL(url);
  // A whole G-code file is too large for a server function.
  if (pathname === "/upload") return handleUpload(event.request, api());
  if (pathname !== "/video") return next();
  try {
    return await api().video(signal);
  } catch (e) {
    return new Response(e instanceof Error ? e.message : String(e), { status: 502 });
  }
};

export default routes;
