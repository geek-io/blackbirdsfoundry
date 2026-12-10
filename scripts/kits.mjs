import { SYSTEM_ID, PATHS, STARTING_KITS } from "./config.mjs?v=0.6.3";

/**
 * Gear that comes with Paths and Weapon Techniques.
 *  - Taking a Path offers its starting Trappings (p.42), plus any trappings the compendiums do not define.
 *  - Taking a Weapon Technique brings a weapon of its kind, if the Blackbird has none.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const norm = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const CUSTOM_IMG = "icons/svg/item-bag.svg";

/** Armory and trappings compendium entries, with their folder names. */
async function gearIndex() {
  const out = [];
  for (const name of ["armory", "trappings"]) {
    const pack = game.packs.get(`${SYSTEM_ID}.${name}`);
    if (!pack) continue;
    const index = await pack.getIndex({ fields: ["system.patronage", "system.skill", "system.category", "folder"] });
    const folders = new Map(pack.folders.map(f => [f.id, f.name]));
    for (const e of index) out.push({ ...e, uuid: e.uuid ?? `Compendium.${pack.collection}.Item.${e._id}`, folderName: folders.get(e.folder) ?? "" });
  }
  return out;
}

/** The choices one kit slot offers, as [{value, label}]. */
function slotChoices(slot, gear) {
  const choices = [];
  for (const name of slot.options ?? []) {
    const hit = gear.find(g => norm(g.name) === norm(name));
    choices.push(hit ? { value: hit.uuid, label: hit.name } : { value: `custom:${name}`, label: `${name} (new trapping)` });
  }
  for (const name of slot.custom ?? []) choices.push({ value: `custom:${name}`, label: name });
  if (slot.pick) {
    const p = slot.pick;
    const list = gear.filter(g => (!p.types || p.types.includes(g.type))
      && (!p.folder || g.folderName === p.folder)
      && (!p.skill || (g.system?.skill ?? "melee") === p.skill)
      && (p.maxPatronage === undefined || (g.system?.patronage ?? 0) <= p.maxPatronage)
      && (p.minPatronage === undefined || (g.system?.patronage ?? 0) >= p.minPatronage)
      && !/^unarmed$/i.test(g.name));
    list.sort((a, b) => (b.system?.patronage ?? 0) - (a.system?.patronage ?? 0) || a.name.localeCompare(b.name));
    for (const g of list) choices.push({ value: g.uuid, label: `${g.name}${g.system?.patronage !== undefined ? ` (P${g.system.patronage})` : ""}` });
  }
  return choices;
}

/**
 * Offer a Path's starting Trappings, and room for trappings no compendium defines. Creates what is chosen.
 * @param {Actor} actor
 * @param {string} pathKey
 */
export async function offerStartingKit(actor, pathKey) {
  const kit = STARTING_KITS[pathKey];
  if (!kit) return [];
  const gear = await gearIndex();
  const slots = kit.flatMap(s => Array.from({ length: s.count ?? 1 }, (_, i) => ({ ...s, label: s.count > 1 ? `${s.label} (${i + 1} of ${s.count})` : s.label })));
  const rows = slots.map((s, i) => {
    const choices = slotChoices(s, gear);
    return `<div class="bb-kit-row">
      <label>${esc(s.label)}</label>
      <select name="slot${i}"><option value="">— none —</option>${choices.map((c, j) => `<option value="${esc(c.value)}" ${j === 0 ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select>
      <input type="number" name="qty${i}" value="${s.qty ?? 1}" min="1" max="99" data-tooltip="Quantity">
    </div>`;
  }).join("");
  const otherRow = n => `<div class="bb-kit-other"><input type="text" name="other${n}" placeholder="A keepsake, a letter, a stolen ring…"><input type="number" name="otherQty${n}" value="1" min="1" max="99"></div>`;
  const content = `<div class="bb-dialog bb-kit">
    <p>The Path of ${esc(PATHS[pathKey]?.label ?? pathKey)} begins with these Trappings. Choose, or set a slot to none.</p>
    ${rows}
    <h4>Other trappings <small>anything the compendiums do not define</small></h4>
    <div class="bb-kit-others">${otherRow(0)}${otherRow(1)}</div>
    <a class="bb-kit-add"><i class="fa-solid fa-plus"></i> Another</a>
  </div>`;
  let extra = 2;
  const input = await foundry.applications.api.DialogV2.wait({
    window: { resizable: true, title: `Starting Trappings — ${actor.name}`, icon: "ra ra-ammo-bag" }, classes: ["blackbirds", "bb-roll-dialog", "bb-kit-dialog"],
    position: { width: 520 }, content, rejectClose: false,
    buttons: [
      { action: "ok", label: "Take them", icon: "fa-solid fa-check", default: true, callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object },
      { action: "skip", label: "Not now", icon: "fa-solid fa-xmark" }
    ],
    render: (event, dialog) => {
      dialog.element.querySelector(".bb-kit-add")?.addEventListener("click", () => {
        dialog.element.querySelector(".bb-kit-others").insertAdjacentHTML("beforeend", otherRow(extra++));
      });
    }
  });
  if (!input || typeof input !== "object") return [];

  const wanted = [];
  slots.forEach((s, i) => { if (input[`slot${i}`]) wanted.push({ value: input[`slot${i}`], qty: Number(input[`qty${i}`]) || 1 }); });
  for (const [k, v] of Object.entries(input)) {
    const m = k.match(/^other(\d+)$/);
    if (m && String(v ?? "").trim()) wanted.push({ value: `custom:${String(v).trim()}`, qty: Number(input[`otherQty${m[1]}`]) || 1 });
  }
  const data = [];
  for (const w of wanted) {
    if (w.value.startsWith("custom:")) {
      data.push({ name: w.value.slice(7), type: "trapping", img: CUSTOM_IMG, system: { quantity: w.qty, category: "Miscellaneous", source: `Starting Trappings (${PATHS[pathKey]?.label ?? pathKey})` } });
      continue;
    }
    const doc = await fromUuid(w.value);
    if (!doc) continue;
    const same = data.find(d => d.name === doc.name && d.type === doc.type);
    if (same) { same.system.quantity = (same.system.quantity ?? 1) + w.qty; continue; }
    const obj = doc.toObject();
    delete obj._id;
    obj._stats = { ...(obj._stats ?? {}), compendiumSource: doc.uuid };
    if (obj.system && "quantity" in obj.system) obj.system.quantity = w.qty;
    data.push(obj);
  }
  if (!data.length) return [];
  const created = await actor.createEmbeddedDocuments("Item", data);
  ui.notifications.info(`${actor.name} takes up ${created.map(i => i.name).join(", ")}.`);
  return created;
}

/** The armory weapon a Weapon Technique is named for. */
export async function weaponForTechnique(technique) {
  const pack = game.packs.get(`${SYSTEM_ID}.armory`);
  if (!pack) return null;
  const index = await pack.getIndex();
  const hit = index.find(e => e.type === "weapon" && norm(e.name) === norm(technique.name));
  return hit ? pack.getDocument(hit._id) : null;
}

/** Witch's Blood (p.50): the Blackbird begins with a Wortcunning Spell of their choosing. */
export async function offerWitchsBloodSpell(actor) {
  const pack = game.packs.get(`${SYSTEM_ID}.theurgy`);
  if (!pack) return;
  const spells = (await pack.getIndex()).filter(e => e.type === "spell").sort((a, b) => a.name.localeCompare(b.name));
  if (!spells.length) return;
  const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
  const id = await foundry.applications.api.DialogV2.wait({
    window: { resizable: true, title: `Witch’s Blood — ${actor.name}`, icon: "ra ra-flower" }, classes: ["blackbirds", "bb-roll-dialog"], position: { width: 420 },
    content: `<div class="bb-dialog"><p>Witch’s Blood: ${esc(actor.name)} begins the Weaving knowing one Wortcunning Spell.</p>
      <div class="form-group"><label>Spell</label><select name="id">${spells.map(e => `<option value="${e._id}">${esc(e.name)}</option>`).join("")}</select></div></div>`,
    buttons: [{ action: "ok", label: "Learn it", default: true, callback: (e, b) => b.form.elements.id.value }, { action: "skip", label: "Not now" }],
    rejectClose: false
  });
  if (!id || id === "skip") return;
  const doc = await pack.getDocument(id);
  if (!doc) return;
  const obj = doc.toObject();
  delete obj._id;
  obj._stats = { ...(obj._stats ?? {}), compendiumSource: doc.uuid };
  obj.system.learned = true;
  await actor.createEmbeddedDocuments("Item", [obj], { bbNoKit: true });
}

/** A Blackbird who learns a Weapon Technique without the weapon gets one; Witch's Blood offers its spell. */
export function registerKitHooks() {
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId !== game.user.id || options.bbNoKit) return;
    const owner = item.parent;
    if (owner?.documentName === "Actor" && owner.type === "blackbird" && item.type === "boon" && /witch.s blood/i.test(item.name)
      && !owner.items.some(i => i.type === "spell")) return offerWitchsBloodSpell(owner);
  });
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId !== game.user.id || options.bbNoKit) return;
    const actor = item.parent;
    if (actor?.documentName !== "Actor" || actor.type !== "blackbird") return;
    if (item.type !== "technique" || item.system.kind !== "weapon") return;
    if (actor.items.some(i => i.type === "weapon" && norm(i.name) === norm(item.name))) return;
    const weapon = await weaponForTechnique(item);
    if (!weapon) return;
    const obj = weapon.toObject();
    delete obj._id;
    obj._stats = { ...(obj._stats ?? {}), compendiumSource: weapon.uuid };
    await actor.createEmbeddedDocuments("Item", [obj], { bbNoKit: true });
    ui.notifications.info(`${actor.name} learns ${item.name} and takes up a ${weapon.name.toLowerCase()} to wield it.`);
  });
}
