import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  configFile,
  loadAllowedHosts,
  loadPrinterIp,
  parseAddress,
  parseHosts,
  saveAllowedHosts,
  savePrinterIp,
} from "../src/server/config.ts";

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), "carbon-cockpit-"));
  dirs.push(dir);
  return join(dir, "nested", "config.json");
};
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true })));

describe("config", () => {
  it.each(["192.168.1.130", "  10.0.0.5 ", "printer.local", "centauri"])("accepts %j", (input) => {
    expect(parseAddress(input)).toBe(input.trim());
  });

  it.each(["", "999.1.1.1", "192.168.1", "192.168.1.1.", "http://printer", "a b", "host:3030", 4])(
    "rejects %j",
    (input) => {
      expect(parseAddress(input)).toBeNull();
    },
  );

  it("reads back what it saved, creating the directory", () => {
    const path = tempFile();
    expect(loadPrinterIp(path)).toBeNull();
    savePrinterIp("192.168.1.130", path);
    expect(loadPrinterIp(path)).toBe("192.168.1.130");
  });

  it("keeps the printer IP and the whitelist when the other is saved", () => {
    const path = tempFile();
    expect(loadAllowedHosts(path)).toEqual([]);
    savePrinterIp("192.168.1.130", path);
    saveAllowedHosts(["nas.lan"], path);
    savePrinterIp("192.168.1.131", path);
    expect(loadPrinterIp(path)).toBe("192.168.1.131");
    expect(loadAllowedHosts(path)).toEqual(["nas.lan"]);
  });

  it("parses a whitelist", () => {
    expect(parseHosts(" NAS.lan, 10.0.0.5,, nas.lan ")).toEqual(["nas.lan", "10.0.0.5"]);
    expect(parseHosts("")).toEqual([]);
    expect(() => parseHosts("nas.lan, http://x")).toThrow('"http://x" is not');
  });

  it("ignores a corrupt file", () => {
    const path = tempFile();
    savePrinterIp("192.168.1.130", path);
    writeFileSync(path, "{");
    expect(loadPrinterIp(path)).toBeNull();
  });

  it("uses XDG_CONFIG_HOME on Linux and APPDATA on Windows", () => {
    expect(configFile({ XDG_CONFIG_HOME: "/xdg" }, "linux")).toBe(
      join("/xdg", "carbon-cockpit", "config.json"),
    );
    expect(configFile({ APPDATA: "/roaming" }, "win32")).toBe(
      join("/roaming", "carbon-cockpit", "config.json"),
    );
  });
});
