/** One filament a G-code file prints with. `tool` is the number in its `T` commands. */
export type Tool = { tool: number; type: string; color: string };

// A tool change, or the filament settings OrcaSlicer writes at the end of the file.
const LINE = /^(?:T(\d{1,2})(?=[ \t\r;]|$)|; (filament_type|filament_colour) = (.*))/gm;
const MAX_TOOLS = 16; // four CANVAS units; higher numbers are not filaments

/** The tools a file uses, with their material and color when it says. Read in pieces: files are large. */
export async function readTools(file: Blob): Promise<Tool[]> {
  const used = new Set<number>();
  const settings: Record<string, string[]> = {};
  const scan = (text: string) => {
    for (const [, tool, key, value] of text.matchAll(LINE)) {
      if (tool !== undefined) {
        if (Number(tool) < MAX_TOOLS) used.add(Number(tool));
      } else {
        settings[key!] = value!.split(";").map((v) => v.trim().replace(/^"|"$/g, ""));
      }
    }
  };
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const text = rest + value;
    const end = text.lastIndexOf("\n") + 1;
    scan(text.slice(0, end));
    rest = text.slice(end);
  }
  scan(rest);
  // A single-filament file may have no tool change at all.
  if (used.size === 0) used.add(0);
  return [...used]
    .sort((a, b) => a - b)
    .map((tool) => ({
      tool,
      type: settings.filament_type?.[tool] ?? "",
      color: settings.filament_colour?.[tool] ?? "",
    }));
}
