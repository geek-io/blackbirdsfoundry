/**
 * Charactermancer rules: the Character Creation Process (Blackbirds pp.41–42, 90–92), kept free of any UI.
 * A draft is a plain object; everything here reads it and the compendium catalog and never changes either.
 */
import { SYSTEM_ID, ATTRIBUTES, SKILLS, PATHS, TIERS, ANCESTRIES } from "../config.mjs?v=0.6.1";

export const DRAFT_VERSION = 1;
export const STARTING_RP = 9;
export const ATTRIBUTE_FORMULA = "2d10 + 35";
export const TIER = TIERS[1];

/** The steps, in book order. */
export const STEPS = [
  { key: "concept", label: "Concept", icon: "fa-solid fa-feather" },
  { key: "ancestry", label: "Ancestry", icon: "ra ra-player" },
  { key: "attributes", label: "Attributes", icon: "fa-solid fa-dice-d20" },
  { key: "path", label: "Path & Trappings", icon: "ra ra-crossed-swords" },
  { key: "rewards", label: "Reward Points", icon: "ra ra-feather-wing" },
  { key: "threading", label: "First Threading", icon: "ra ra-spiral-shell" },
  { key: "review", label: "Review", icon: "fa-solid fa-scroll" }
];

export const STATUS = {
  draft: { label: "Draft", icon: "fa-solid fa-pen-nib" },
  review: { label: "Awaiting the Fateweaver", icon: "fa-solid fa-hourglass-half" },
  changes: { label: "Changes Requested", icon: "fa-solid fa-rotate-left" },
  approved: { label: "Approved", icon: "fa-solid fa-check" },
  exported: { label: "Made Flesh", icon: "ra ra-player" }
};

/** Ancestries whose six +1/−1 modifiers are all chosen by the player. */
const CHOOSE_ALL = ["human", "nephilim"];
/** Ancestries whose modifiers come from their Lineage. */
const FROM_LINEAGE = ["aes", "daimn"];
export const LINEAGE_LABEL = { aes: "House", daimn: "Element", nephilim: "Court" };

export function blankDraft() {
  return {
    v: DRAFT_VERSION,
    name: "", img: "",
    details: { concept: "", age: "", gender: "", height: "", weight: "", appearance: "", homeland: "" },
    biography: "", languages: "",
    ancestry: "", lineage: "", mods: blankAttributes(), boon: "", bane: "",
    rolls: null,
    path: "", trappings: [],
    advances: blankAttributes(), ranks: Object.fromEntries(Object.keys(SKILLS).map(k => [k, 0])),
    talents: [], techniques: [], outsiders: [], patronage: [], spells: [],
    slotted: { talent: "", technique: "", accouterment: "" },
    threading: { alignment: "", dooming: "", notes: "" }
  };
}

function blankAttributes() {
  return Object.fromEntries(Object.keys(ATTRIBUTES).map(k => [k, 0]));
}

/** Fill any field a draft from an older version lacks. */
export function normalizeDraft(raw) {
  const base = blankDraft();
  const d = foundry.utils.mergeObject(base, foundry.utils.deepClone(raw ?? {}), { inplace: false, insertKeys: true, insertValues: true });
  for (const key of ["trappings", "talents", "techniques", "outsiders", "patronage", "spells"]) if (!Array.isArray(d[key])) d[key] = Object.values(d[key] ?? {});
  d.v = DRAFT_VERSION;
  return d;
}

/* -------------------------------------------- */
/*  Catalog: what the compendiums offer          */
/* -------------------------------------------- */

const norm = s => String(s ?? "").toLowerCase().replace(/ö/g, "o").trim();

/** Read the system compendiums once: ancestries, Boons, Banes, Paths, Alignments, Talents, Techniques, imps, gear. */
export async function loadCatalog() {
  const pack = name => game.packs.get(`${SYSTEM_ID}.${name}`);
  const read = async (name, fields) => {
    const p = pack(name);
    if (!p) return [];
    const index = await p.getIndex({ fields });
    return index.map(e => ({ ...e, uuid: e.uuid ?? `Compendium.${p.collection}.Item.${e._id}`, system: e.system ?? {} }));
  };
  const ancestryDocs = (await pack("ancestries")?.getDocuments()) ?? [];
  const ancestries = ancestryDocs.map(d => ({ uuid: d.uuid, name: d.name, img: d.img, type: d.type, system: d.system.toObject?.() ?? foundry.utils.deepClone(d.system), description: d.system.description ?? "" }));
  const fate = await read("fate", ["system.key", "system.trappings", "system.description"]);
  const talents = await read("talents", ["system.path", "system.tier", "system.cost", "system.prerequisite", "flags"]);
  const techniques = await read("techniques", ["system.path", "system.tier", "system.cost", "system.prerequisite", "system.kind"]);
  const theurgy = await read("theurgy", ["system.station", "system.domains"]);
  const armory = await read("armory", ["system.patronage", "folder"]);
  const trappings = await read("trappings", ["system.patronage", "system.category"]);
  const byUuid = new Map();
  const all = [...ancestries, ...fate, ...talents, ...techniques, ...theurgy, ...armory, ...trappings];
  for (const e of all) byUuid.set(e.uuid, e);
  return {
    byUuid,
    bases: ancestries.filter(a => a.type === "ancestry" && !a.system.lineage),
    lineages: ancestries.filter(a => a.type === "ancestry" && a.system.lineage),
    boons: ancestries.filter(a => a.type === "boon"),
    banes: ancestries.filter(a => a.type === "bane"),
    paths: fate.filter(e => e.type === "path"),
    alignments: fate.filter(e => e.type === "alignment"),
    talents: talents.filter(e => e.type === "talent"),
    techniques: techniques.filter(e => e.type === "technique"),
    imps: theurgy.filter(e => e.type === "outsider" && e.system.station === "imp"),
    spells: theurgy.filter(e => e.type === "spell"),
    gear: [...armory, ...trappings].filter(e => ["weapon", "armor", "shield", "trapping"].includes(e.type))
  };
}

const sameAncestry = (doc, key) => norm(doc.system.ancestry) === norm(ANCESTRIES[key] ?? key);

export function baseAncestry(cat, draft) {
  return cat.bases.find(a => (a.system.ancestry || norm(a.name)) === draft.ancestry) ?? null;
}
export function lineageOf(cat, draft) {
  return draft.lineage ? cat.lineages.find(l => l.uuid === draft.lineage) ?? null : null;
}
export function lineagesFor(cat, key) {
  return cat.lineages.filter(l => l.system.ancestry === key);
}

const named = text => String(text ?? "").split(/,|\+/).map(s => s.trim()).filter(s => s && !/^(one|the boon of)/i.test(s));

/** The Boons and Banes the Ancestry and Lineage grant without choice. */
export function innateGifts(cat, draft) {
  const key = draft.ancestry;
  if (!key) return { boons: [], banes: [] };
  const boons = cat.boons.filter(b => b.system.mandatory && sameAncestry(b, key));
  const banes = cat.banes.filter(b => b.system.mandatory && sameAncestry(b, key));
  const lineage = lineageOf(cat, draft);
  if (lineage) {
    for (const n of named(lineage.system.boons)) {
      const b = cat.boons.find(x => x.name === n) ?? cat.boons.find(x => sameAncestry(x, key) && x.name.startsWith(n));
      if (b && !boons.includes(b)) boons.push(b);
    }
  }
  return { boons, banes };
}

/** Whether the Ancestry offers a Boon / Bane of choice, and from which list. */
export function choiceGifts(cat, draft) {
  const base = baseAncestry(cat, draft);
  if (!base) return { boon: null, bane: null };
  const key = draft.ancestry;
  const wantsBoon = /one [\wö]* ?boon/i.test(base.system.boons ?? "");
  const wantsBane = /one [\wö]* ?bane/i.test(base.system.banes ?? "");
  const choosable = list => list.filter(d => !d.system.mandatory && sameAncestry(d, key) && !/^Elemental Affinity/.test(d.name));
  return {
    boon: wantsBoon && key !== "nephilim" ? choosable(cat.boons) : null,
    bane: wantsBane ? choosable(cat.banes) : null
  };
}

/** How the Ancestral Modifiers are set for this Ancestry. */
export function modifierMode(draft) {
  if (CHOOSE_ALL.includes(draft.ancestry)) return "all";
  if (draft.ancestry === "jotunnkin") return "one";
  if (FROM_LINEAGE.includes(draft.ancestry)) return "lineage";
  return "none";
}

/** Final Ancestral Modifier for each Primary Attribute Bonus. */
export function ancestralModifiers(cat, draft) {
  const out = blankAttributes();
  const base = baseAncestry(cat, draft);
  if (!base) return out;
  const mode = modifierMode(draft);
  for (const k of Object.keys(out)) {
    out[k] += base.system.modifiers?.[k] ?? 0;
    if (mode === "lineage") out[k] += lineageOf(cat, draft)?.system.modifiers?.[k] ?? 0;
    if (mode === "all" || mode === "one") out[k] += Math.sign(Number(draft.mods?.[k]) || 0);
  }
  return out;
}

/* -------------------------------------------- */
/*  Derived numbers                              */
/* -------------------------------------------- */

const pathOf = draft => PATHS[draft.path] ?? null;
const unlockedBonus = (draft, k) => !!pathOf(draft)?.bonuses.includes(k);
const unlockedSkill = (draft, k) => !!pathOf(draft)?.skills.includes(k);

export function advanceCost(draft, k) { return unlockedBonus(draft, k) ? 1 : 2; }
export function rankCost(draft, k) { return unlockedSkill(draft, k) ? 1 : 2; }

/** Cost of a Talent or Technique bought at Basic Tier (p.91–92). */
export function itemCost(entry) {
  if (!entry) return 0;
  if (entry.type === "talent") return Math.max(1, entry.system.cost || 1);
  const kind = entry.system.kind || "path";
  if (kind === "weapon") return 1;
  if (kind === "servitor") return 2;
  return Math.max(2, entry.system.cost || 2);
}

/** World option: one Talent and one Technique free at character creation. */
export function freeTalentTechnique() {
  try { return !!game.settings.get(SYSTEM_ID, "ccFreeTalentTechnique"); } catch { return false; }
}

/** Wortcunning Spells the Blackbird gets free at character creation: one for Witch's Blood (p.50). */
export function freeSpells(cat, draft) {
  const boons = [...innateGifts(cat, draft).boons.map(b => b.name), cat.byUuid.get(draft.boon)?.name];
  return boons.some(n => /witch.s blood/i.test(n ?? "")) ? 1 : 0;
}

/** The skill a Weapon or Servitor Technique's prerequisite names ("1 Skill Rank in Handle Animal"). */
export function prerequisiteSkill(entry) {
  const m = String(entry?.system?.prerequisite ?? "").match(/Skill Rank in ([A-Za-z' ]+)/i);
  if (!m) return null;
  const label = m[1].trim().toLowerCase();
  return Object.entries(SKILLS).find(([, s]) => s.label.toLowerCase() === label)?.[0] ?? null;
}

/** Everything the draft adds up to: Bonuses, Secondary Attributes, RP, counts. */
export function derive(cat, draft) {
  const mods = ancestralModifiers(cat, draft);
  const attributes = {};
  for (const [k, cfg] of Object.entries(ATTRIBUTES)) {
    const value = draft.rolls?.[k]?.total ?? null;
    const adv = Number(draft.advances?.[k]) || 0;
    const tens = value === null ? null : Math.floor(value / 10);
    attributes[k] = {
      key: k, label: cfg.label, abbr: cfg.abbr, value, tens, mod: mods[k], advances: adv,
      bonus: tens === null ? null : Math.max(0, tens + mods[k] + adv),
      unlocked: unlockedBonus(draft, k), cost: advanceCost(draft, k)
    };
  }
  const b = k => attributes[k].bonus ?? 0;
  const rolled = !!draft.rolls;
  const secondary = rolled ? {
    damageThreshold: b("brawn"), perilThreshold: b("willpower") + 3, initiative: b("perception") + 3, movement: b("agility") + 3,
    skillImprovements: b("intelligence") + 3,
    languages: b("fellowship") >= 7 ? 3 : b("fellowship") >= 4 ? 2 : b("fellowship") >= 1 ? 1 : 0
  } : null;

  const skillsImproved = Object.values(draft.ranks ?? {}).filter(r => r > 0).length;
  const talents = draft.talents.map(u => cat.byUuid.get(u)).filter(Boolean);
  const techniques = draft.techniques.map(u => cat.byUuid.get(u)).filter(Boolean);
  const spells = draft.spells.map(u => cat.byUuid.get(u)).filter(Boolean);
  const rp = { advances: 0, ranks: 0, talents: 0, techniques: 0, patronage: 0, outsiders: 0, spells: 0 };
  for (const k of Object.keys(ATTRIBUTES)) rp.advances += (Number(draft.advances?.[k]) || 0) * advanceCost(draft, k);
  for (const [k, r] of Object.entries(draft.ranks ?? {})) rp.ranks += (Number(r) || 0) * rankCost(draft, k);
  for (const t of talents) rp.talents += itemCost(t);
  for (const t of techniques) rp.techniques += itemCost(t);
  for (const p of draft.patronage) rp.patronage += 3 * (Number(p.level) || 0);
  rp.outsiders = Math.max(0, draft.outsiders.length - 1) * 2;
  // Wortcunning Spells: 1 RP each, bought only at character creation (p.89); Witch's Blood gives one.
  const spellsFree = freeSpells(cat, draft);
  rp.spells = Math.max(0, spells.length - spellsFree);
  // World option: the most expensive Talent and the most expensive Technique are free.
  const free = { talent: null, technique: null };
  if (freeTalentTechnique()) {
    const dearest = list => list.reduce((best, t) => (!best || itemCost(t) > itemCost(best) ? t : best), null);
    free.talent = dearest(talents);
    free.technique = dearest(techniques);
    if (free.talent) rp.talents -= itemCost(free.talent);
    if (free.technique) rp.techniques -= itemCost(free.technique);
  }
  rp.spent = Object.values(rp).reduce((a, n) => a + n, 0);
  rp.total = STARTING_RP;
  rp.left = STARTING_RP - rp.spent;

  const pathTechniques = techniques.filter(t => ["path", "servitor"].includes(t.system.kind || "path"));
  const weaponTech = skill => techniques.filter(t => t.system.kind === "weapon" && prerequisiteSkill(t) === skill).length;
  return {
    attributes, secondary, rolled, mods, rp, skillsImproved, talents, techniques, spells, spellsFree,
    free: { talent: free.talent?.uuid ?? "", technique: free.technique?.uuid ?? "" },
    counts: {
      talents: talents.length, techniques: pathTechniques.length,
      weaponMelee: weaponTech("melee"), weaponRanged: weaponTech("ranged")
    }
  };
}

/* -------------------------------------------- */
/*  Validation                                   */
/* -------------------------------------------- */

/** Problems that block approval (errors) and things worth a second look (warnings), by step. */
export function validate(cat, draft, d = derive(cat, draft)) {
  const errors = [];
  const warnings = [];
  const err = (step, text) => errors.push({ step, text });
  const warn = (step, text) => warnings.push({ step, text });

  if (!draft.name.trim()) err("concept", "The Blackbird has no name.");
  if (!draft.details.concept.trim()) warn("concept", "No concept written yet.");

  const base = baseAncestry(cat, draft);
  if (!base) err("ancestry", "Choose an Ancestry.");
  else {
    const mode = modifierMode(draft);
    if (LINEAGE_LABEL[draft.ancestry] && !draft.lineage) err("ancestry", `Choose a ${LINEAGE_LABEL[draft.ancestry]}.`);
    const chosen = Object.values(draft.mods ?? {}).map(n => Math.sign(Number(n) || 0));
    const plus = chosen.filter(n => n > 0).length;
    const minus = chosen.filter(n => n < 0).length;
    if (mode === "all" && (plus !== 3 || minus !== 3)) err("ancestry", `Choose three +1 and three −1 Ancestral Modifiers (now ${plus} and ${minus}).`);
    if (mode === "one") {
      if (plus !== 1 || minus !== 1) err("ancestry", "Choose one more +1 and one more −1 Ancestral Modifier.");
      const fixed = Object.entries(base.system.modifiers ?? {}).filter(([, v]) => v).map(([k]) => k);
      if (fixed.some(k => Math.sign(Number(draft.mods?.[k]) || 0))) err("ancestry", "The chosen modifiers must fall on Bonuses the Ancestry does not already change.");
    }
    const choice = choiceGifts(cat, draft);
    if (choice.boon && !draft.boon) err("ancestry", "Choose the Ancestry's Boon.");
    if (choice.bane && !draft.bane) err("ancestry", "Choose the Ancestry's Bane.");
  }

  if (!d.rolled) err("attributes", "Roll the seven Primary Attributes.");
  if (!PATHS[draft.path]) err("path", "Choose a starting Path.");
  if (!draft.trappings.length) warn("path", "No starting Trappings chosen.");

  if (d.rp.left < 0) err("rewards", `${-d.rp.left} RP overspent.`);
  else if (d.rp.left > 0) warn("rewards", `${d.rp.left} RP unspent (kept for later).`);
  for (const a of Object.values(d.attributes)) if (a.advances > TIER.maxAdvances) err("rewards", `${a.label}: at most ${TIER.maxAdvances} Bonus Advances at Basic Tier.`);
  for (const [k, r] of Object.entries(draft.ranks)) if (r > TIER.maxRanks) err("rewards", `${SKILLS[k].label}: at most ${TIER.maxRanks} Skill Rank at Basic Tier.`);
  if (d.secondary && d.skillsImproved > d.secondary.skillImprovements) err("rewards", `Only ${d.secondary.skillImprovements} Skills may be improved this Tier ([IB] + 3); ${d.skillsImproved} are.`);
  if (d.counts.talents > TIER.maxTalents) err("rewards", `At most ${TIER.maxTalents} Talents at Basic Tier.`);
  if (d.counts.techniques > 3) err("rewards", "At most 3 Techniques at Basic Tier (Weapon Techniques aside).");
  if (d.counts.weaponMelee > (draft.ranks.melee || 0)) err("rewards", "Melee Weapon Techniques cannot outnumber Melee Skill Ranks.");
  if (d.counts.weaponRanged > (draft.ranks.ranged || 0)) err("rewards", "Ranged Weapon Techniques cannot outnumber Ranged Skill Ranks.");
  for (const t of d.techniques) {
    const skill = prerequisiteSkill(t);
    if (skill && !(draft.ranks[skill] > 0)) err("rewards", `${t.name} needs 1 Skill Rank in ${SKILLS[skill].label}.`);
    if ((t.system.kind || "path") === "path" && t.system.path !== draft.path) err("rewards", `${t.name} belongs to another Path.`);
  }
  for (const t of d.talents) if (t.system.path && t.system.path !== draft.path) err("rewards", `${t.name} belongs to another Path.`);
  for (const p of draft.patronage) if (!String(p.name ?? "").trim()) warn("rewards", "A Patronage has no patron named.");
  if (d.spellsFree && d.spells.length < d.spellsFree) warn("rewards", "Witch's Blood: choose the Wortcunning Spell the Blackbird begins with.");
  if (d.talents.length && !draft.slotted.talent) warn("rewards", "No Talent chosen for the Talent slot.");
  if (d.techniques.length && !draft.slotted.technique && !draft.slotted.accouterment) warn("rewards", "No Technique chosen for a slot.");

  if (!draft.threading.alignment) warn("threading", "The Fateweaver has not set an Alignment.");
  if (!draft.threading.dooming.trim()) warn("threading", "No Dooming recorded.");
  return { errors, warnings };
}

/* -------------------------------------------- */
/*  The actor it becomes                         */
/* -------------------------------------------- */

/** Build the Actor's creation data. Items are loaded from the compendiums. */
export async function buildActorData(cat, draft, ownerId) {
  const d = derive(cat, draft);
  const base = baseAncestry(cat, draft);
  const lineage = lineageOf(cat, draft);
  const flag = (data, tag) => foundry.utils.setProperty(data, `flags.${SYSTEM_ID}.fromAncestry`, tag);
  const items = [];
  const seen = new Set();
  const add = async (uuid, patch = {}, tag = null) => {
    if (!uuid) return null;
    const doc = await fromUuid(uuid);
    if (!doc) return null;
    const key = `${doc.type}|${doc.name}`;
    if (tag && seen.has(key)) return null;
    seen.add(key);
    const data = doc.toObject();
    delete data._id;
    data._stats = { ...(data._stats ?? {}), compendiumSource: doc.uuid };
    foundry.utils.mergeObject(data, patch);
    if (tag) flag(data, tag);
    items.push(data);
    return data;
  };

  if (base) await add(base.uuid);
  if (lineage) await add(lineage.uuid);
  const innate = innateGifts(cat, draft);
  for (const b of innate.boons) await add(b.uuid, {}, lineage && named(lineage.system.boons).some(n => b.name.startsWith(n)) ? "lineage" : "innate");
  for (const b of innate.banes) await add(b.uuid, {}, "innate");
  await add(draft.boon, {}, "chosen");
  await add(draft.bane, {}, "chosen");
  // The Path of Od & Ritual opens the Odsight (p.42).
  if (draft.path === "or" && !items.some(i => i.type === "boon" && i.name === "Odsight")) {
    const odsight = cat.boons.find(b => b.name === "Odsight");
    if (odsight) await add(odsight.uuid);
  }
  const alignment = cat.alignments.find(a => a.name === draft.threading.alignment);
  if (alignment) await add(alignment.uuid);
  for (const t of draft.trappings) await add(t.uuid, { system: { quantity: Math.max(1, Number(t.qty) || 1) } });
  for (const u of draft.talents) await add(u, { system: { slotted: draft.slotted.talent === u } });
  for (const u of draft.spells) await add(u, { system: { learned: true } });
  for (const u of draft.techniques) await add(u, { system: { slotted: draft.slotted.technique === u || draft.slotted.accouterment === u } });
  // A Weapon Technique brings its weapon, unless one is already among the Trappings.
  const wnorm = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  for (const t of draft.techniques.map(u => cat.byUuid.get(u)).filter(t => t?.system.kind === "weapon")) {
    if (items.some(i => i.type === "weapon" && wnorm(i.name) === wnorm(t.name))) continue;
    const weapon = cat.gear.find(g => g.type === "weapon" && wnorm(g.name) === wnorm(t.name));
    if (weapon) await add(weapon.uuid);
  }
  const outsiders = [];
  for (const u of draft.outsiders) {
    const data = await add(u, { system: { agreement: "rapport" } });
    if (data) outsiders.push(u);
  }

  const system = {
    ancestry: draft.ancestry,
    lineage: lineage?.system.lineage ?? "",
    tier: 1,
    paths: { basic: draft.path, intermediate: "", advanced: "" },
    rp: { earned: STARTING_RP, spent: Math.min(STARTING_RP, d.rp.spent) },
    fate: { has: base?.system.fate !== false, spent: false, sealed: false, weavingsSpent: 0 },
    alignment: { name: draft.threading.alignment ?? "" },
    dooming: draft.threading.dooming ?? "",
    languages: draft.languages ?? "",
    patronage: draft.patronage.filter(p => String(p.name ?? "").trim()).map(p => ({ name: p.name, level: Number(p.level) || 1, stewardship: false })),
    details: { ...draft.details },
    skillsImproved: d.skillsImproved,
    biography: draft.biography ? `<p>${foundry.utils.escapeHTML(draft.biography).replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br>")}</p>` : "",
    attributes: {}, skills: {}
  };
  for (const [k, a] of Object.entries(d.attributes)) system.attributes[k] = { value: a.value ?? 42, ancestry: a.mod, advances: a.advances };
  for (const [k, r] of Object.entries(draft.ranks)) system.skills[k] = { ranks: Number(r) || 0 };

  const data = {
    name: draft.name.trim() || "Nameless Blackbird",
    type: "blackbird",
    img: draft.img || undefined,
    system, items,
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE, ...(ownerId ? { [ownerId]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER } : {}) },
    prototypeToken: { name: draft.name.trim() || "Blackbird", actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY,
      sight: { enabled: true }, ...(draft.img ? { texture: { src: draft.img } } : {}) },
    flags: { [SYSTEM_ID]: { charactermancer: true } }
  };
  return { data, outsiders };
}
