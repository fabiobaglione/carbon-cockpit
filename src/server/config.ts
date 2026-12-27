// Settings changed from the UI, kept in a per-user directory: an installed app
// (the AppImage is mounted read-only) cannot write next to its own files.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export function configFile(env = process.env, platform = process.platform) {
  const base =
    platform === "darwin"
      ? join(homedir(), "Library", "Application Support")
      : platform === "win32"
        ? env.APPDATA || join(homedir(), "AppData", "Roaming")
        : env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(base, "carbon-cockpit", "config.json");
}

/** An IPv4 address or a hostname, trimmed; null when it is neither. */
export function parseAddress(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (/^[\d.]+$/.test(value))
    return /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.|$)){4}$/.test(value) && !value.endsWith(".")
      ? value
      : null;
  const label = "[a-z\\d]([a-z\\d-]{0,61}[a-z\\d])?";
  return value.length <= 253 && new RegExp(`^${label}(\\.${label})*$`, "i").test(value)
    ? value
    : null;
}

/** A comma-separated list of addresses, lowercased; throws on one that is not valid. */
export function parseHosts(input: unknown): string[] {
  if (typeof input !== "string") throw new Error("Enter IP addresses or domains");
  const hosts = input
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  for (const host of hosts)
    if (!parseAddress(host))
      throw new Error(`"${host}" is not an IP address or a domain, such as nas.lan`);
  return [...new Set(hosts)];
}

/** A mainboard id, trimmed; "" asks for discovery, null is not an id. */
export function parseMainboardId(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim();
  return /^[\w-]{0,64}$/.test(value) ? value : null;
}

export const DEFAULT_PORT = 3000;

/** The port to share on; null when it is not one an unprivileged app can open. */
export function parsePort(input: unknown): number | null {
  return typeof input === "number" && Number.isInteger(input) && input >= 1024 && input <= 65535
    ? input
    : null;
}

export type Sharing = { share: boolean; port: number };

type Saved = {
  printerIp?: unknown;
  mainboardId?: unknown;
  allowedHosts?: unknown;
  share?: unknown;
  port?: unknown;
};

const parse = (path: string): Saved => JSON.parse(readFileSync(path, "utf8")) ?? {};

function read(path: string): Saved {
  try {
    return parse(path);
  } catch {
    return {}; // no file yet, or not valid JSON
  }
}

function save(path: string, patch: Record<string, unknown>) {
  mkdirSync(dirname(path), { recursive: true });
  // Saving over a damaged file would lose the other settings: keep a copy of it first.
  if (existsSync(path)) {
    try {
      parse(path);
    } catch {
      copyFileSync(path, path + ".damaged");
    }
  }
  // Write and rename, so a crash cannot leave a half-written file.
  writeFileSync(path + ".tmp", JSON.stringify({ ...read(path), ...patch }, null, 2) + "\n");
  renameSync(path + ".tmp", path);
}

export function loadPrinterIp(path = configFile()): string | null {
  return parseAddress(read(path).printerIp);
}

export function savePrinterIp(ip: string, path = configFile()) {
  save(path, { printerIp: ip });
}

/** The addresses whitelisted in the settings, on top of ALLOWED_HOSTS. */
export function loadAllowedHosts(path = configFile()): string[] {
  const hosts = read(path).allowedHosts;
  return Array.isArray(hosts) ? hosts.filter((h) => parseAddress(h) !== null) : [];
}

export function saveAllowedHosts(hosts: string[], path = configFile()) {
  save(path, { allowedHosts: hosts });
}

/** Null when none was ever saved: then PRINTER_MAINBOARD_ID may apply. */
export function loadMainboardId(path = configFile()): string | null {
  return parseMainboardId(read(path).mainboardId);
}

export function saveMainboardId(mainboardId: string, path = configFile()) {
  save(path, { mainboardId });
}

/** Whether the desktop app serves its web UI to the network, and on which port. */
export function loadSharing(path = configFile()): Sharing {
  const { share, port } = read(path);
  return { share: share === true, port: parsePort(port) ?? DEFAULT_PORT };
}

export function saveSharing({ share, port }: Sharing, path = configFile()) {
  save(path, { share, port });
}
