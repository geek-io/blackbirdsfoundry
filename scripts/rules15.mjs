import { SYSTEM_ID, DIFFICULTIES } from "./config.mjs?v=0.6.3";

/**
 * Optional rules from the "Heavy is the Crown" Rules Codex (Blackbirds 1.5 draft).
 * Every one is a world setting and off by default, so the book's rules stay the default.
 */
export const RULES15 = {
  effort: { name: "1.5 Rules: Effort dice", hint: "When rolling Damage a Blackbird may exert themself: the first d6 becomes an Effort die (d8, explodes on 7–8) and they suffer 1 level of Peril. Bane dice cannot take Effort." },
  tokens: { name: "1.5 Rules: Bleeding & Shattering tokens", hint: "A Critical hit that Damages a foe with an edged weapon gives a Bleeding token, with a blunt weapon a Shattering token (3 at most). Bleeding: −10 per token to Parry and Dodge. Shattering: −10 per token to attacks. Tokens can be cashed in for extra Damage, undefendable attacks or forced rerolls." },
  flames: { name: "1.5 Rules: Flame dice & On Fire", hint: "Flames are pools of d4 that never explode. Each 4 rolled risks setting the target On Fire; burning grows by a die for every 4. Adds Expose to Flames and Douse to the sheet." },
  injuries: { name: "1.5 Rules: Injury dice", hint: "Roll for Injury at every Damage level a blow passes through (3, 4 and 5; daimn from 4). An Injury is no longer drawn from the charts: it is an Injury die — Moderate d4, Serious d6, Grievous d8 — rolled against the first die of every Damage chain the Blackbird rolls. If it rolls higher, all their damage dice are cancelled. Slain! also offers a Death Affliction." },
  fortune: { name: "1.5 Rules: Starting Fortune", hint: "The Fortune Pool begins each Weaving with (non-aes Blackbirds + Fateweaver) × 3 coins, plus 1 for each aes Blackbird, instead of × 2." }
};

export function registerRules15Settings() {
  for (const [key, cfg] of Object.entries(RULES15)) {
    game.settings.register(SYSTEM_ID, `rules15.${key}`, { ...cfg, scope: "world", config: true, type: Boolean, default: false, requiresReload: false });
  }
}

export const rule15 = key => {
  try { return !!game.settings.get(SYSTEM_ID, `rules15.${key}`); } catch { return false; }
};

/* ------------------------------------------------------------------ */
/*  Bleeding & Shattering tokens                                      */
/* ------------------------------------------------------------------ */

const EDGED = /sword|sabre|saber|axe|dagger|knife|shiv|glaive|halberd|scythe|sickle|cleaver|falchion|machete|razor|claw|talon|blade|bill|poleaxe|scimitar|kukri|patta|katar|estoc|rapier/i;
const BLUNT = /mace|hammer|club|cudgel|maul|flail|morning ?star|staff|stave|fist|unarmed|brawl|sap|knuckle|pommel|pick|crowbar|bludgeon|shield|sling|stone/i;

/** "edged", "blunt" or "" — the weapon's own setting first, otherwise a guess from its name. */
export function edgeOf(weapon) {
  const set = weapon?.system?.edge;
  if (set === "none") return "";
  if (set === "edged" || set === "blunt") return set;
  const name = weapon?.name ?? "";
  if (EDGED.test(name)) return "edged";
  if (BLUNT.test(name)) return "blunt";
  return "";
}

export function getTokens(actor) {
  const t = actor?.getFlag(SYSTEM_ID, "tokens") ?? {};
  return { bleeding: Number(t.bleeding) || 0, shattering: Number(t.shattering) || 0 };
}

async function setTokens(actor, tokens) {
  if (!actor?.isOwner && !game.user.isGM) return;
  return actor.setFlag(SYSTEM_ID, "tokens", { bleeding: Math.max(0, tokens.bleeding), shattering: Math.max(0, tokens.shattering) });
}

/** Add a token if the target has fewer than three in all. Returns true if one was added. */
export async function addToken(actor, kind) {
  const t = getTokens(actor);
  if (t.bleeding + t.shattering >= 3) return false;
  t[kind] += 1;
  await setTokens(actor, t);
  return true;
}

export async function spendToken(actor, kind, n = 1) {
  const t = getTokens(actor);
  if (t[kind] < n) return false;
  t[kind] -= n;
  await setTokens(actor, t);
  return true;
}

export async function clearTokens(actor) {
  if (actor?.getFlag(SYSTEM_ID, "tokens")) await actor.unsetFlag(SYSTEM_ID, "tokens");
}

/* ------------------------------------------------------------------ */
/*  Flame dice & On Fire                                              */
/* ------------------------------------------------------------------ */

export const FLAME_SOURCES = [
  { dice: 1, label: "Torch or flaming weapon" },
  { dice: 2, label: "Magical flaming weapon (Basic)" },
  { dice: 3, label: "Campfire, or magical flaming weapon (Advanced)" },
  { dice: 5, label: "Bonfire" },
  { dice: 6, label: "Burning house or forest fire" },
  { dice: 10, label: "Lava (just touching it)" }
];

/** Coordination difficulty by the number of 4s rolled (or dice in the burning pool). */
export function flameDifficulty(n) {
  return n <= 1 ? "routine" : n === 2 ? "standard" : n === 3 ? "challenging" : n === 4 ? "hard" : "arduous";
}
const DIFF_ORDER = ["trivial", "easy", "routine", "standard", "challenging", "hard", "arduous"];
const easier = (key, steps) => DIFF_ORDER[Math.max(0, DIFF_ORDER.indexOf(key) - steps)];

export const onFirePool = actor => Number(actor?.getFlag(SYSTEM_ID, "onFire")) || 0;

async function setOnFire(actor, dice) {
  dice = Math.min(6, Math.max(0, dice));
  if (dice) await actor.setFlag(SYSTEM_ID, "onFire", dice);
  else await actor.unsetFlag(SYSTEM_ID, "onFire");
  await actor.toggleStatusEffect("onFire", { active: dice > 0 });
}

/**
 * Roll a pool of Flame dice against the actor. Burning: the actor is already On Fire, so no
 * Coordination test; every 4 grows their own pool for next Turn.
 */
export async function exposeToFlames(actor, dice, { source = "Flames" } = {}) {
  const { applyDamage } = await import("./rolls.mjs?v=0.6.3");
  const { executeSkillTest } = await import("./rolls.mjs?v=0.6.3");
  const burning = onFirePool(actor);
  const total = dice + burning;
  const roll = await new Roll(`${total}d4`).evaluate();
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${source}: ${total} Flame ${total === 1 ? "die" : "dice"}${burning ? ` (incl. ${burning} already burning)` : ""} — Flame dice do not explode` });
  const fours = roll.dice[0].results.filter(r => r.result === 4).length;
  await applyDamage(actor, roll.total, { source });
  if (!fours) return;
  if (burning) return setOnFire(actor, burning + fours);
  const difficulty = flameDifficulty(fours);
  const result = await executeSkillTest(actor, "coordination", { difficulty, modifier: 0, flip: 0 }, {
    title: "Catch fire?", subtitle: `${fours} × 4 rolled — ${DIFFICULTIES[difficulty].label} Coordination`, kind: "flames"
  });
  if (result?.evaluation && !result.evaluation.success) {
    await setOnFire(actor, fours);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="bb-card bb-applied"><header><h3>${foundry.utils.escapeHTML(actor.name)} is On Fire!</h3></header><div class="bb-notes"><p>They burn for <strong>${fours}d4</strong> at the start of their next Turn, more for every 4.</p></div></div>` });
  }
}

/** Start of the burning actor's Turn: roll their own pool; 4s add dice for next Turn (max 6). */
export async function burnTurn(actor) {
  const pool = onFirePool(actor);
  if (!pool) return;
  const { applyDamage } = await import("./rolls.mjs?v=0.6.3");
  const roll = await new Roll(`${pool}d4`).evaluate();
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `On Fire: ${pool}d4` });
  const fours = roll.dice[0].results.filter(r => r.result === 4).length;
  await applyDamage(actor, roll.total, { source: "On Fire" });
  if (fours) await setOnFire(actor, pool + fours);
}

/** Douse the flames: 1 AP (2 AP and Prone for one step easier), each helper one step easier. */
export async function douse(actor) {
  const pool = onFirePool(actor);
  if (!pool) return ui.notifications.info(`${actor.name} is not On Fire.`);
  const { executeSkillTest } = await import("./rolls.mjs?v=0.6.3");
  const input = await foundry.applications.api.DialogV2.wait({
    window: { resizable: true, title: `Douse the flames — ${actor.name}`, icon: "ra ra-water-drop" },
    classes: ["blackbirds", "bb-roll-dialog"], position: { width: 420 },
    content: `<div class="bb-dialog">
      <p class="hint">Burning with ${pool}d4: ${DIFFICULTIES[flameDifficulty(pool)].label} Coordination.</p>
      <div class="form-group"><label>Drop and roll (2 AP, Prone, one step easier)</label><input type="checkbox" name="prone"></div>
      <div class="form-group"><label>Adjacent helpers (1 AP Reaction each, max 2)</label><input type="number" name="helpers" value="0" min="0" max="2"></div>
    </div>`,
    buttons: [{ action: "ok", label: "Douse", default: true, callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object }],
    rejectClose: false
  });
  if (!input) return;
  if (!(await actor.spendAP(input.prone ? 2 : 1, "Douse"))) return;
  const steps = (input.prone ? 1 : 0) + Math.min(2, Number(input.helpers) || 0);
  const difficulty = easier(flameDifficulty(pool), steps);
  const result = await executeSkillTest(actor, "coordination", { difficulty, modifier: 0, flip: 0 }, { title: "Douse the flames", subtitle: `${pool}d4 burning`, kind: "flames" });
  if (input.prone) await actor.toggleStatusEffect("prone", { active: true });
  if (result?.evaluation?.success) await setOnFire(actor, 0);
}

export async function promptFlames(actor) {
  const input = await foundry.applications.api.DialogV2.wait({
    window: { resizable: true, title: `Expose to Flames — ${actor.name}`, icon: "ra ra-fire" },
    classes: ["blackbirds", "bb-roll-dialog"], position: { width: 420 },
    content: `<div class="bb-dialog">
      <div class="form-group"><label>Source</label><select name="dice">${FLAME_SOURCES.map(s => `<option value="${s.dice}">${s.label} (${s.dice}d4)</option>`).join("")}</select></div>
      <div class="form-group"><label>Or a number of Flame dice</label><input type="number" name="custom" value="" min="1" max="20"></div>
      <p class="hint">Flame dice never explode. Each 4 rolled may set the target On Fire.</p>
    </div>`,
    buttons: [{ action: "ok", label: "Roll Flame dice", default: true, callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object }],
    rejectClose: false
  });
  if (!input) return;
  const dice = Number(input.custom) || Number(input.dice) || 1;
  return exposeToFlames(actor, dice);
}

export function registerRules15Hooks() {
  Hooks.on("combatTurnChange", async (combat, prior, current) => {
    if (!game.user.isActiveGM || !rule15("flames")) return;
    const actor = combat.combatants.get(current.combatantId)?.actor;
    if (actor && onFirePool(actor)) await burnTurn(actor);
  });
  Hooks.on("deleteCombat", async combat => {
    if (!game.user.isActiveGM) return;
    for (const c of combat.combatants) if (c.actor) await clearTokens(c.actor);
  });
}

/* ------------------------------------------------------------------ */
/*  Injury dice                                                        */
/* ------------------------------------------------------------------ */

/** The Injury die of each severity (1.5 draft). */
export const INJURY_DIE = { moderate: 4, serious: 6, grievous: 8 };

/** Faces of the worst Injury die the actor suffers, or 0. */
export function injuryDieOf(actor) {
  let worst = 0;
  for (const i of actor?.items ?? []) if (i.type === "injury") worst = Math.max(worst, INJURY_DIE[i.system.severity] ?? 0);
  return worst;
}

/** Give an actor a generic 1.5 Injury of a severity. Returns the created item. */
export async function grantInjury15(actor, severity) {
  const label = severity[0].toUpperCase() + severity.slice(1);
  const [item] = await actor.createEmbeddedDocuments("Item", [{
    name: `${label} Injury`, type: "injury", img: `systems/${SYSTEM_ID}/assets/icons/gi/bleeding-wound.svg`,
    system: {
      severity, daimn: /daimn/i.test(actor.system.ancestry ?? ""),
      description: `<p>A ${label} Injury: roll a <strong>1d${INJURY_DIE[severity]}</strong> Injury die against the first die of each Damage chain. If it rolls higher, every damage die is cancelled. The worst Injury die applies.</p><p>Recuperation and healing times are those of a ${label} Injury (p.192–196).</p>`,
      source: "Blackbirds 1.5 draft"
    }
  }]);
  return item;
}
