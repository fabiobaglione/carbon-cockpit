import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  configFile,
  loadAllowedHosts,
  loadMainboardId,
  loadSharing,
  parseMainboardId,
  parsePort,
  saveMainboardId,
  saveSharing,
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

  it("saves the mainboard id and tells an empty one from none", () => {
    const path = tempFile();
    expect(loadMainboardId(path)).toBeNull();
    saveMainboardId("", path);
    expect(loadMainboardId(path)).toBe("");
    expect(parseMainboardId(" 0a1B-2 ")).toBe("0a1B-2");
    expect(parseMainboardId("a/b")).toBeNull();
  });

  it("does not share until told to", () => {
    const path = tempFile();
    expect(loadSharing(path)).toEqual({ share: false, port: 3000 });
    saveSharing({ share: true, port: 8080 }, path);
    expect(loadSharing(path)).toEqual({ share: true, port: 8080 });
    expect([80, 1024.5, 70000, "3000"].map(parsePort)).toEqual([null, null, null, null]);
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

it("keeps a copy of a damaged config file before writing over it", () => {
  const path = tempFile();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "{ broken");
  savePrinterIp("192.168.1.130", path);
  expect(loadPrinterIp(path)).toBe("192.168.1.130");
  expect(readFileSync(path + ".damaged", "utf8")).toBe("{ broken");
});
