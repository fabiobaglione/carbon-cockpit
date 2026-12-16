// Settings changed from the UI, kept in a per-user directory: an installed app
// (the AppImage is mounted read-only) cannot write next to its own files.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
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

function read(path: string): { printerIp?: unknown; allowedHosts?: unknown } {
  try {
    return JSON.parse(readFileSync(path, "utf8")) ?? {};
  } catch {
    return {}; // no file yet, or not valid JSON
  }
}

function save(path: string, patch: Record<string, unknown>) {
  mkdirSync(dirname(path), { recursive: true });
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
