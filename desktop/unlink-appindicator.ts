// Electrobun's prebuilt wrapper links against libayatana-appindicator for tray icons, which this
// app does not use. Its calls into the library are lazily bound, so dropping the DT_NEEDED entry
// is enough to load it on a system without the library. Usage: bun unlink-appindicator.ts <file.so>
import { readFileSync, writeFileSync } from "node:fs";

const LIBRARY = "libayatana-appindicator3.so.1";
const [PT_LOAD, PT_DYNAMIC, DT_NULL, DT_NEEDED, DT_STRTAB] = [1, 2, 0, 1, 5];

const path = process.argv[2]!;
const elf = readFileSync(path);
const u64 = (offset: number) => Number(elf.readBigUInt64LE(offset));

const headers = Array.from({ length: elf.readUInt16LE(0x38) }, (_, i) => {
  const at = u64(0x20) + i * elf.readUInt16LE(0x36);
  return {
    type: elf.readUInt32LE(at),
    offset: u64(at + 8),
    vaddr: u64(at + 16),
    size: u64(at + 32),
  };
});
const dynamic = headers.find((h) => h.type === PT_DYNAMIC);
if (!dynamic) throw new Error(`${path}: no dynamic section`);

const entries: number[] = [];
for (let at = dynamic.offset; u64(at) !== DT_NULL; at += 16) entries.push(at);

const strtabAddr = u64(entries.find((at) => u64(at) === DT_STRTAB)! + 8);
const load = headers.find(
  (h) => h.type === PT_LOAD && h.vaddr <= strtabAddr && strtabAddr < h.vaddr + h.size,
)!;
const strtab = strtabAddr - load.vaddr + load.offset;
const name = (at: number) => {
  const start = strtab + u64(at + 8);
  return elf.toString("utf8", start, elf.indexOf(0, start));
};

const entry = entries.find((at) => u64(at) === DT_NEEDED && name(at) === LIBRARY);
if (entry === undefined) throw new Error(`${path}: does not link against ${LIBRARY}`);

// Move the following entries, including the DT_NULL terminator, over it.
elf.copyWithin(entry, entry + 16, entries.at(-1)! + 32);
writeFileSync(path, elf);
