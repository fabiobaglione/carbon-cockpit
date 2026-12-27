import { describe, expect, it } from "vitest";
import { readTools } from "../src/gcode.ts";

const config = "; filament_colour = #FF0000;#00FF00;#0000FF\n; filament_type = PLA;PLA;PETG\n";

describe("readTools", () => {
  it("lists only the tools the file changes to, by their own number", async () => {
    const file = new Blob([
      `; header T5\nT2\nG1 X0 ; T1\nM109 S200 T1\nT0 ; change\nT1000\n${config}`,
    ]);
    expect(await readTools(file)).toEqual([
      { tool: 0, type: "PLA", color: "#FF0000" },
      { tool: 2, type: "PETG", color: "#0000FF" },
    ]);
  });

  it("takes tool 0 for a file without tool changes", async () => {
    expect(await readTools(new Blob([`G28\r\n${config.replaceAll("\n", "\r\n")}`]))).toEqual([
      { tool: 0, type: "PLA", color: "#FF0000" },
    ]);
  });

  it("finds lines split between the pieces it reads", async () => {
    const parts = ["G28\nT", "1\n; filament_ty", "pe = PLA;ABS"];
    expect(await readTools(new Blob(parts))).toEqual([{ tool: 1, type: "ABS", color: "" }]);
    const large = new Blob(["G1 X1\n".repeat(100_000), "T3\n"]);
    expect(await readTools(large)).toEqual([{ tool: 3, type: "", color: "" }]);
  });
});
