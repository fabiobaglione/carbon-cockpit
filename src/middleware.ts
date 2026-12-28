// Requests answered by the server itself, before pages and server functions.
import type { StartMiddleware } from "@solidjs/vite-plugin";
import { api } from "./server/instance.ts";
import { handleUpload } from "./server/upload.ts";
import { hostRefusal } from "./server/origin.ts";
import { errorText } from "./unwrap.ts";

/**
 * Refuses unknown host names for every request. Also serves the camera: an endless response,
 * so it cannot be a server function.
 */
const routes: StartMiddleware = async (event, next) => {
  const { url, signal } = event.request;
  const refused = hostRefusal(event.request);
  if (refused) return new Response(refused, { status: 403 });
  const { pathname } = new URL(url);
  // A whole G-code file is too large for a server function.
  if (pathname === "/upload") return handleUpload(event.request, api());
  if (pathname !== "/video") return next();
  try {
    return await api().video(signal);
  } catch (e) {
    return new Response(errorText(e), { status: 502 });
  }
};

export default routes;
