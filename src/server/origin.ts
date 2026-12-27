import { isIP } from "node:net";
import { loadAllowedHosts } from "./config.ts";

const configuredHosts = () => [process.env.ALLOWED_HOSTS ?? "", ...loadAllowedHosts()].join();

/**
 * Why `request` may not be answered at all, or null when it may.
 *
 * The server has no auth, and a page on a domain that resolves to this server (DNS
 * rebinding) is same-origin to it: it could read the camera and the printer. So the host
 * must be one a stranger cannot point here: an IP address, localhost, or a name
 * whitelisted in the settings or in ALLOWED_HOSTS.
 */
export function hostRefusal(request: Request, allowedHosts?: string): string | null {
  const { hostname } = new URL(request.url);
  const name = hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(name) || name === "localhost" || name.endsWith(".localhost")) return null;
  const allowed = (allowedHosts ?? configuredHosts()).split(",").map((h) => h.trim().toLowerCase());
  if (allowed.includes(name)) return null;
  return `Carbon Cockpit does not answer to "${name}": open it by IP address and whitelist this name in Settings, or list it in ALLOWED_HOSTS`;
}

/** Why `request` may not change anything, or null when it may. */
export function originRefusal(request: Request | undefined, allowedHosts?: string): string | null {
  if (!request) return "the request origin is unknown";
  const url = new URL(request.url);
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  // Compare hosts, not origins: behind a TLS proxy the page is https and this request http.
  if ((site !== null && site !== "same-origin") || !origin || hostOf(origin) !== url.host)
    return "the request does not come from Carbon Cockpit";
  return hostRefusal(request, allowedHosts);
}

function hostOf(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return null; // "null", from a sandboxed frame or a file
  }
}
