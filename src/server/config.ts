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

export function loadPrinterIp(path = configFile()): string | null {
  try {
    return parseAddress(JSON.parse(readFileSync(path, "utf8"))?.printerIp);
  } catch {
    return null; // no file yet, or not valid JSON
  }
}

export function savePrinterIp(ip: string, path = configFile()) {
  mkdirSync(dirname(path), { recursive: true });
  // Write and rename, so a crash cannot leave a half-written file.
  writeFileSync(path + ".tmp", JSON.stringify({ printerIp: ip }, null, 2) + "\n");
  renameSync(path + ".tmp", path);
}
