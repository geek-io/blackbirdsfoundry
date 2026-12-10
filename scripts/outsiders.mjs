import { SYSTEM_ID, SERVITOR_TECHNIQUES } from "./config.mjs?v=0.6.4";

/**
 * Outsiders (p.258–262, 352–379).
 * - What a theurge would not know (Weaknesses, Allies, Enmity, Goals, Favored Reckoning) lives in
 *   system.gmNotes, which only the Fateweaver sees.
 * - Dropping an Outsider onto a sheet also brings every Vitiation of its Remnants, plus the Common
 *   Remnant, which the book makes "accessible to all Outsiders".
 */

/** The Remnants of the Od, in the order the book lists them. */
export const REMNANTS = ["Bestial Power", "Chimera", "Clairvoyance", "Deceit", "Esotaria", "Helotry", "Illusion",
  "Impossibility", "Marrow", "Martiality", "Necromancy", "Phrenic", "Quintessence", "Transubstantiation"];

/** Headings in an Outsider's write-up that are for the Fateweaver's eyes only. */
const SECRET_HEADINGS = ["Weaknesses", "Weakness", "Allies", "Enmity", "Goals", "Favored Reckoning"];

/** Read the Remnants an Outsider offers, from its Remnants field or, failing that, its offer sentence. */
export function outsiderRemnants(item) {
  const sys = item.system ?? {};
  const listed = String(sys.remnants ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (listed.length) return listed;
  const offer = String(sys.vitiations ?? "").split(/offers remnants of/i)[1]?.split("(")[0] ?? "";
  return REMNANTS.filter(r => offer.includes(r));
}

/**
 * Move the secret paragraphs of an Outsider's description into GM notes.
 * @returns {object|null} an update for the item, or null when there is nothing to move.
 */
export function splitOutsiderSecrets(item) {
  const sys = item.system;
  if (sys.gmNotes) return null;
  const pub = [], secret = [];
  for (const para of String(sys.description ?? "").match(/<p>[\s\S]*?<\/p>/g) ?? []) {
    const heading = para.match(/^<p><strong>([^<:]+):<\/strong>/)?.[1]?.trim();
    (SECRET_HEADINGS.includes(heading) ? secret : pub).push(para);
  }
  let offer = String(sys.vitiations ?? "");
  const leaked = offer.match(/\s*WEAKNESS:\s*(.*)$/);
  if (leaked) { secret.unshift(`<p><strong>Weaknesses:</strong> ${leaked[1].trim()}</p>`); offer = offer.slice(0, leaked.index).trim(); }
  if (!secret.length) return null;
  return {
    "system.description": pub.join(""), "system.gmNotes": secret.join(""), "system.vitiations": offer,
    "system.remnants": sys.remnants || outsiderRemnants(item).join(", ")
  };
}

/** The Vitiations an Outsider teaches, read from the system's Theurgy compendium. */
export async function vitiationsFor(item) {
  const pack = game.packs.get(`${SYSTEM_ID}.theurgy`);
  if (!pack) return [];
  const wanted = new Set([...outsiderRemnants(item), "Common"]);
  const docs = await pack.getDocuments({ type: "vitiation" });
  return docs.filter(v => wanted.has(v.system.category));
}

/**
 * Give an actor every Vitiation its new Outsider teaches, skipping those it already knows.
 * Each one is marked with the Outsider it came from.
 */
export async function grantOutsiderVitiations(actor, outsider) {
  const known = new Set(actor.items.filter(i => i.type === "vitiation").map(i => i.name));
  const fresh = (await vitiationsFor(outsider)).filter(v => !known.has(v.name));
  if (!fresh.length) return [];
  const data = fresh.map(v => {
    const obj = v.toObject();
    delete obj._id;
    obj.system.outsider = outsider.name;
    obj._stats = { ...(obj._stats ?? {}), compendiumSource: v.uuid };
    return obj;
  });
  const created = await actor.createEmbeddedDocuments("Item", data);
  const remnants = [...new Set(fresh.map(v => v.system.category))].join(", ");
  ui.notifications.info(`${outsider.name} teaches ${actor.name} ${created.length} Vitiation${created.length === 1 ? "" : "s"} of ${remnants}.`);
  return created;
}

/** One-time migration: hide the secrets of Outsiders already in the world. Fateweaver only. */
export async function migrateOutsiderSecrets() {
  if (!game.user.isActiveGM) return;
  const done = game.settings.get(SYSTEM_ID, "outsiderSecretsMigrated");
  if (done) return;
  let count = 0;
  const fix = async item => {
    if (item.type !== "outsider") return;
    const update = splitOutsiderSecrets(item);
    if (update) { await item.update(update); count++; }
  };
  for (const item of game.items) await fix(item);
  for (const actor of game.actors) for (const item of actor.items) await fix(item);
  await game.settings.set(SYSTEM_ID, "outsiderSecretsMigrated", true);
  if (count) ui.notifications.info(`Blackbirds: moved the secrets of ${count} Outsider${count === 1 ? "" : "s"} into GM notes.`);
}

/** One-time migration: Servitor Techniques made as Path Techniques become the "servitor" kind (Accouterment-eligible). Fateweaver only. */
export async function migrateServitorTechniques() {
  if (!game.user.isActiveGM) return;
  if (game.settings.get(SYSTEM_ID, "servitorKindMigrated")) return;
  const fix = items => items.filter(i => i.type === "technique" && i.system.kind === "path" && SERVITOR_TECHNIQUES.includes(i.name))
    .map(i => ({ _id: i.id, "system.kind": "servitor" }));
  const world = fix(game.items.contents);
  if (world.length) await Item.updateDocuments(world);
  let count = world.length;
  for (const actor of game.actors) {
    const updates = fix(actor.items.contents);
    if (updates.length) { await actor.updateEmbeddedDocuments("Item", updates); count += updates.length; }
  }
  await game.settings.set(SYSTEM_ID, "servitorKindMigrated", true);
  if (count) ui.notifications.info(`Blackbirds: ${count} Servitor Technique${count === 1 ? "" : "s"} may now occupy the Accouterment Slot.`);
}

/**
 * One-time migration (0.6.3): Tithe is one score for the Blackbird (p.254). Before, each Outsider kept its own
 * and the Profane Geas kept another; they are added together. Fateweaver only. Unlinked tokens are covered too.
 */
export async function migrateSingleTithe() {
  if (!game.user.isActiveGM) return;
  if (game.settings.get(SYSTEM_ID, "singleTitheMigrated")) return;
  let count = 0;
  const fix = async actor => {
    if (actor?.type !== "blackbird") return;
    const outsiders = actor.items.filter(i => i.type === "outsider" && i.system.tithe > 0);
    const geas = actor.system.geas?.tithe ?? 0;
    const total = outsiders.reduce((n, o) => n + o.system.tithe, 0) + geas;
    if (!total) return;
    const max = actor.system.isNephilim ? 30 : 999;
    await actor.update({ "system.tithe": Math.min(max, (actor.system.tithe ?? 0) + total), "system.geas.tithe": 0 });
    if (outsiders.length) await actor.updateEmbeddedDocuments("Item", outsiders.map(o => ({ _id: o.id, "system.tithe": 0 })));
    count++;
  };
  for (const actor of game.actors) await fix(actor);
  for (const scene of game.scenes) for (const token of scene.tokens) if (!token.actorLink) await fix(token.actor);
  await game.settings.set(SYSTEM_ID, "singleTitheMigrated", true);
  if (count) ui.notifications.info(`Blackbirds: Tithe is now one score. Added up the Tithe of ${count} Blackbird${count === 1 ? "" : "s"}.`);
}

/**
 * One-time migration (0.6.4): the italic Flavor that opened an item's description moves into its Flavor box
 * (it was shown twice for Boons, Banes and Techniques), and the free-text boxes that are now rich-text editors
 * get their plain text as paragraphs. World items, Actors' items and unlinked tokens. Fateweaver only.
 */
export async function migrateRichText() {
  if (!game.user.isActiveGM) return;
  if (game.settings.get(SYSTEM_ID, "richTextMigrated")) return;
  const LEAD = /^\s*<p>\s*<em>([\s\S]*?)<\/em>\s*<\/p>\s*/;
  const isHTML = s => /<[a-z][\s\S]*>/i.test(s);
  const paras = s => String(s).split(/\n+/).map(p => p.trim()).filter(Boolean).map(p => `<p>${foundry.utils.escapeHTML(p)}</p>`).join("");
  const plain = s => { const d = document.createElement("div"); d.innerHTML = s ?? ""; return (d.textContent ?? "").replace(/\s+/g, " ").trim(); };
  const fix = item => {
    const src = item._source.system ?? {};
    const u = {};
    const desc = src.description ?? "";
    const m = desc.match(LEAD);
    const flavor = String(src.flavor ?? "").trim();
    if (m) {
      const lead = m[1].trim();
      if (!flavor || plain(flavor) === plain(lead) || plain(lead).startsWith(plain(flavor).slice(0, 60))) {
        u["system.flavor"] = `<p>${lead}</p>`;
        u["system.description"] = desc.slice(m[0].length);
      }
    }
    if (!u["system.flavor"] && flavor && !isHTML(flavor)) u["system.flavor"] = paras(flavor);
    const keys = { trapping: ["effect"], alignment: ["examples", "harmony", "discord", "challenges"], outsider: ["reckoning"] }[item.type] ?? [];
    for (const k of keys) if (src[k] && !isHTML(src[k])) u[`system.${k}`] = paras(src[k]);
    if (item.type === "vitiation") for (const k of ["imp", "villein", "lord"]) if (src.levels?.[k] && !isHTML(src.levels[k])) u[`system.levels.${k}`] = paras(src.levels[k]);
    if (item.type === "technique" && (src.abilities ?? []).some(a => a.text && !isHTML(a.text)))
      u["system.abilities"] = src.abilities.map(a => ({ ...a, text: a.text && !isHTML(a.text) ? paras(a.text) : a.text }));
    return Object.keys(u).length ? { _id: item.id, ...u } : null;
  };
  let count = 0;
  const world = game.items.contents.map(fix).filter(Boolean);
  if (world.length) { await Item.updateDocuments(world); count += world.length; }
  const actors = [...game.actors];
  for (const scene of game.scenes) for (const token of scene.tokens) if (!token.actorLink && token.actor) actors.push(token.actor);
  for (const actor of actors) {
    const updates = actor.items.contents.map(fix).filter(Boolean);
    if (updates.length) { await actor.updateEmbeddedDocuments("Item", updates); count += updates.length; }
  }
  await game.settings.set(SYSTEM_ID, "richTextMigrated", true);
  if (count) ui.notifications.info(`Blackbirds: Flavor and rich text moved into place for ${count} item${count === 1 ? "" : "s"}.`);
}
