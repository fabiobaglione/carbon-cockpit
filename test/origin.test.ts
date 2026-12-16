import { describe, expect, it } from "vitest";
import { originRefusal } from "../src/server/origin.ts";

const check = (url: string, headers: Record<string, string>, allowed = "") =>
  originRefusal(new Request(url, { method: "POST", headers }), allowed);
const same = (origin: string, allowed = "") =>
  check(`${origin}/_server`, { origin, "sec-fetch-site": "same-origin" }, allowed);

describe("request origin", () => {
  it.each([
    "http://127.0.0.1:3000",
    "http://192.168.1.20:3000",
    "http://[::1]:3000",
    "http://localhost:3000",
    "http://app.localhost",
  ])("allows the app at %s", (origin) => {
    expect(same(origin)).toBeNull();
  });

  it.each(["http://evil.example:3000", "http://localhost.evil.example", "http://nas.lan:3000"])(
    "refuses a same-origin page on an unlisted name: %s",
    (origin) => {
      expect(same(origin)).toContain("whitelist this name in Settings");
    },
  );

  it("allows a listed name", () => {
    expect(same("http://nas.lan:3000", "other.lan, NAS.lan")).toBeNull();
  });

  it("allows a TLS proxy that keeps the Host", () => {
    expect(check("http://nas.lan/_server", { origin: "https://nas.lan" }, "nas.lan")).toBeNull();
  });

  it.each<[string, Record<string, string>]>([
    ["cross-site", { origin: "http://evil.example", "sec-fetch-site": "cross-site" }],
    ["same-site", { origin: "http://127.0.0.1:8080", "sec-fetch-site": "same-site" }],
    ["another port", { origin: "http://127.0.0.1:8080" }],
    ["an opaque origin", { origin: "null" }],
    ["no Origin", {}],
    ["only Sec-Fetch-Site", { "sec-fetch-site": "same-origin" }],
  ])("refuses %s", (_name, headers) => {
    expect(check("http://127.0.0.1:3000/_server", headers)).toBe(
      "the request does not come from Carbon Cockpit",
    );
  });

  it("refuses when there is no request", () => {
    expect(originRefusal(undefined)).toBe("the request origin is unknown");
  });
});
