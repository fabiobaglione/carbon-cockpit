import { isIP } from "node:net";
import { loadAllowedHosts } from "./config.ts";

/**
 * Why `request` may not change anything, or null when it may.
 *
 * The server has no auth, so any page open in the browser could try to call it. Solid
 * already refuses cross-site calls, but it compares `Origin` with the request's own Host:
 * a page on a domain that resolves to this server (DNS rebinding) is same-origin to it.
 * So the host must also be one a stranger cannot point here: an IP address, localhost,
 * or a name whitelisted in the settings or in ALLOWED_HOSTS.
 */
export function originRefusal(
  request: Request | undefined,
  allowedHosts = [process.env.ALLOWED_HOSTS ?? "", ...loadAllowedHosts()].join(),
): string | null {
  if (!request) return "the request origin is unknown";
  const url = new URL(request.url);
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  // Compare hosts, not origins: behind a TLS proxy the page is https and this request http.
  if ((site !== null && site !== "same-origin") || !origin || hostOf(origin) !== url.host)
    return "the request does not come from Carbon Cockpit";
  const name = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(name) || name === "localhost" || name.endsWith(".localhost")) return null;
  const allowed = allowedHosts.split(",").map((h) => h.trim().toLowerCase());
  if (allowed.includes(name)) return null;
  return `changes are not allowed from "${name}": open Carbon Cockpit by IP address and whitelist this name in Settings`;
}

function hostOf(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return null; // "null", from a sandboxed frame or a file
  }
}
