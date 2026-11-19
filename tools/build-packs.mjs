/**
 * Build the Blackbirds compendium packs (LevelDB) from packs-src/*.json.
 * Usage: node tools/build-packs.mjs [path/to/classic-level]
 * The compendium content is kept out of the public repository; see README.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const levelPath = process.argv[2];
const { ClassicLevel } = levelPath ? await import(pathToFileURL(levelPath).href) : await import("classic-level");

const srcDir = path.join(root, "packs-src");
const outDir = path.join(root, "packs");
fs.mkdirSync(outDir, { recursive: true });

for (const file of fs.readdirSync(srcDir).filter(f => f.endsWith(".json")).sort()) {
  const pack = JSON.parse(fs.readFileSync(path.join(srcDir, file), "utf8"));
  const dir = path.join(outDir, pack.name);
  fs.rmSync(dir, { recursive: true, force: true });
  const db = new ClassicLevel(dir, { valueEncoding: "json" });
  await db.open();
  const batch = db.batch();
  const coll = pack.type === "Actor" ? "actors" : pack.type === "JournalEntry" ? "journal" : "items";
  for (const folder of pack.folders) batch.put(`!folders!${folder._id}`, folder);
  for (const doc of pack.docs) {
    const d = structuredClone(doc);
    if (coll === "actors") {
      const items = d.items ?? [];
      d.items = items.map(i => i._id);
      d.effects = [];
      for (const it of items) batch.put(`!actors.items!${d._id}.${it._id}`, { ...it, effects: [] });
    } else if (coll === "journal") {
      const pages = d.pages ?? [];
      d.pages = pages.map(pg => pg._id);
      for (const pg of pages) batch.put(`!journal.pages!${d._id}.${pg._id}`, pg);
    } else {
      d.effects = [];
    }
    batch.put(`!${coll}!${d._id}`, d);
  }
  await batch.write();
  await db.compactRange("\x00", "\xff").catch(() => {});
  await db.close();
  console.log(`${pack.name}: ${pack.docs.length} documents, ${pack.folders.length} folders`);
}
