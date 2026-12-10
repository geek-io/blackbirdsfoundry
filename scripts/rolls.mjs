import { rule15, edgeOf, getTokens, addToken, spendToken, injuryDieOf, grantInjury15 } from "./rules15.mjs?v=0.6.4";
import { SYSTEM_ID, SKILLS, ATTRIBUTES, DIFFICULTIES, DAMAGE_TRACK, PERIL_TRACK, perilTrack, perilMax, TITHE_TABLE, VITIATION_AP, OUTSIDER_STATIONS, OUTSIDER_KNOWLEDGE, richHTML } from "./config.mjs?v=0.6.4";
import { spendFortune } from "./fortune.mjs?v=0.6.4";
const INJURY_DIE_FACES = { moderate: 4, serious: 6, grievous: 8 };

const { DialogV2 } = foundry.applications.api;
const renderTemplate = (...a) => foundry.applications.handlebars.renderTemplate(...a);
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const signed = n => (n >= 0 ? `+${n}` : `${n}`);

/* ------------------------------------------------------------------ */
/*  Core d100 resolution (p.17–22)                                    */
/* ------------------------------------------------------------------ */

/** Split a d100 result into its two dice. 100 reads as "00" + "0". */
function digits(result) {
  const r = result % 100;
  return { tens: Math.floor(r / 10), units: r % 10 };
}
function fromDigits(tens, units) {
  const v = tens * 10 + units;
  return v === 0 ? 100 : v;
}

/**
 * Evaluate a d100 roll against a Total Chance.
 * @returns {{result:number, success:boolean, critical:boolean, sublime:boolean, degrees:number}}
 */
export function evaluateD100(result, total, { bonus = 0, incapacitated = false } = {}) {
  const { tens, units } = digits(result);
  const match = tens === units && result !== 100;
  const sublimeSuccess = result === 1;
  const sublimeFailure = result === 100;
  let success = !incapacitated && (sublimeSuccess || (!sublimeFailure && result <= total));
  if (incapacitated) success = false;
  const critical = sublimeSuccess || sublimeFailure || match;
  let degrees = 0;
  if (success) {
    const totalTens = Math.floor(clamp(total, 0, 999) / 10);
    degrees = Math.max(0, totalTens - tens) + (critical ? bonus * 2 : bonus);
  }
  let outcome;
  if (success) outcome = sublimeSuccess ? "sublimeSuccess" : critical ? "criticalSuccess" : "success";
  else outcome = sublimeFailure ? "sublimeFailure" : critical ? "criticalFailure" : "failure";
  return { result, success, critical, sublime: sublimeSuccess || sublimeFailure, outcome, degrees, tens, units };
}

export const OUTCOME_LABELS = {
  sublimeSuccess: "Sublime Success",
  criticalSuccess: "Critical Success",
  success: "Success",
  failure: "Failure",
  criticalFailure: "Critical Failure",
  sublimeFailure: "Sublime Failure"
};

/**
 * Pick the final result given Flip to Succeed / Fail and an optional Assist die (p.20–21).
 */
function resolveDice(rawResult, total, { flip = 0, assist = null }) {
  const { tens, units } = digits(rawResult);
  const candidates = [rawResult];
  const notes = [];
  if (flip !== 0) {
    const swapped = fromDigits(units, tens);
    if (swapped !== rawResult) candidates.push(swapped);
    notes.push(flip > 0 ? "Flip to Succeed" : "Flip to Fail");
  }
  if (assist !== null) {
    const assisted = candidates.map(c => fromDigits(assist % 10, digits(c).units));
    candidates.push(...assisted);
    notes.push(`Assist die ${assist % 10 === 0 ? "00" : (assist % 10) * 10}`);
  }
  const score = r => {
    const e = evaluateD100(r, total);
    const rank = { sublimeSuccess: 6, criticalSuccess: 5, success: 4, failure: 3, criticalFailure: 2, sublimeFailure: 1 }[e.outcome];
    return rank * 1000 - r;
  };
  let chosen;
  if (flip < 0 && assist === null) chosen = candidates.reduce((a, b) => (score(b) < score(a) ? b : a));
  else chosen = candidates.reduce((a, b) => (score(b) > score(a) ? b : a));
  // An Assist die never turns a result into a Critical Failure by choice (p.21).
  return { chosen, candidates, notes };
}

/* ------------------------------------------------------------------ */
/*  Skill test dialog                                                 */
/* ------------------------------------------------------------------ */

function difficultyOptions(selected = "standard") {
  return Object.entries(DIFFICULTIES).map(([k, d]) =>
    `<option value="${k}" ${k === selected ? "selected" : ""}>${d.label} (${signed(d.mod)}%)</option>`).join("");
}

function messageModeOptions() {
  const current = game.settings.get("core", "messageMode");
  return Object.entries(CONFIG.ChatMessage.modes).map(([k, m]) =>
    `<option value="${k}" ${k === current ? "selected" : ""}>${game.i18n.localize(m.label)}</option>`).join("");
}

/**
 * Show the test dialog. Returns null if cancelled.
 */
export async function testDialog({ title, actor, base, notes = [], extraFields = "", difficulty = "standard", flip = 0, magic = false, modifier = 0 }) {
  const content = `
  <div class="bb-dialog">
    <p class="bb-dialog-base">Base Chance <strong>${base}%</strong>${notes.length ? `<br><small>${notes.map(esc).join(" · ")}</small>` : ""}</p>
    <div class="form-group"><label>Difficulty Rating</label><select name="difficulty">${difficultyOptions(difficulty)}</select></div>
    <div class="form-group"><label>Modifiers</label><input type="number" name="modifier" value="${modifier}" step="10">
      <p class="hint">${magic ? "Magical modifiers are not capped (p.261)." : "Talents, Boons, Techniques and the like. Capped at ±30 (p.18)."}</p></div>
    <div class="form-group"><label>Flip</label><select name="flip">
      <option value="0" ${flip === 0 ? "selected" : ""}>None</option>
      <option value="1" ${flip > 0 ? "selected" : ""}>Flip to Succeed</option>
      <option value="-1" ${flip < 0 ? "selected" : ""}>Flip to Fail</option>
      <option value="2">Both (they cancel)</option></select></div>
    <div class="form-group"><label>Assisted</label><input type="checkbox" name="assist"><p class="hint">An ally hands over their tens die (p.21).</p></div>
    ${extraFields}
    <div class="form-group"><label>Visibility</label><select name="messageMode">${messageModeOptions()}</select></div>
  </div>`;
  const result = await DialogV2.wait({
    window: { resizable: true, title, icon: "ra ra-perspective-dice-random" },
    classes: ["blackbirds", "bb-roll-dialog"],
    position: { width: 440 },
    content,
    buttons: [
      { action: "roll", label: "Roll", icon: "ra ra-quill-ink", default: true,
        callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!result || result === "cancel") return null;
  return result;
}

/**
 * Perform a test and return evaluation data (does not post to chat).
 */
export async function performTest({ actor, total, bonus = 0, flip = 0, assist = false, incapacitated = false }) {
  const roll = await new Roll("1d100").evaluate();
  let assistRoll = null;
  if (assist) assistRoll = await new Roll("1d10").evaluate();
  const flipNet = flip === 2 ? 0 : clamp(flip, -1, 1);
  const { chosen, notes } = resolveDice(roll.total, total, { flip: flipNet, assist: assistRoll ? assistRoll.total : null });
  const evaluation = evaluateD100(chosen, total, { bonus, incapacitated });
  evaluation.raw = roll.total;
  evaluation.notes = notes;
  evaluation.rolls = assistRoll ? [roll, assistRoll] : [roll];
  return evaluation;
}

/* ------------------------------------------------------------------ */
/*  Chat card                                                          */
/* ------------------------------------------------------------------ */

export async function postTestCard({ actor, title, subtitle = "", evaluation, total, breakdown = [], buttons = [], extra = "", flags = {}, messageMode }) {
  const outcomeClass = evaluation.success ? "success" : "failure";
  const shown = evaluation.result === 100 ? "00" : String(evaluation.result).padStart(2, "0");
  const html = `
  <div class="bb-card bb-test ${outcomeClass} ${evaluation.critical ? "critical" : ""}">
    <header><h3>${esc(title)}</h3>${subtitle ? `<span class="bb-sub">${subtitle}</span>` : ""}</header>
    <div class="bb-roll-line">
      <span class="bb-die" title="Rolled ${evaluation.raw}">${shown}</span>
      <span class="bb-vs">vs</span>
      <span class="bb-target">${total}%</span>
    </div>
    <div class="bb-outcome ${evaluation.outcome}">${OUTCOME_LABELS[evaluation.outcome]}${evaluation.success ? ` <small>· ${evaluation.degrees} Degrees of Success</small>` : ""}</div>
    ${breakdown.length ? `<details class="bb-breakdown"><summary>Total Chance</summary><ul>${breakdown.map(b => `<li>${b}</li>`).join("")}</ul>${evaluation.notes?.length ? `<p>${evaluation.notes.map(esc).join(" · ")} (rolled ${evaluation.raw})</p>` : ""}</details>` : ""}
    ${extra}
    <div class="bb-card-buttons">
      ${buttons.join("")}
      ${!evaluation.critical ? `<button type="button" data-bb-action="fortuneReroll"><i class="ra ra-gold-bar"></i> Reroll (Fortune)</button>` : ""}
    </div>
  </div>`;
  const msgData = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: html,
    rolls: evaluation.rolls ?? [],
    flags: { [SYSTEM_ID]: { test: { total, title, ...flags }, evaluation: { result: evaluation.result, outcome: evaluation.outcome, success: evaluation.success, critical: evaluation.critical, degrees: evaluation.degrees } } }
  };
  return ChatMessage.create(msgData, { messageMode: messageMode ?? game.settings.get("core", "messageMode") });
}

/* ------------------------------------------------------------------ */
/*  Skill tests                                                        */
/* ------------------------------------------------------------------ */

export function skillBreakdown(actor, skillKey, modifiers = []) {
  const sys = actor.system;
  const skill = sys.skills[skillKey];
  const attrKey = SKILLS[skillKey].attribute;
  const attr = sys.attributes[attrKey];
  const lines = [`${ATTRIBUTES[attrKey].label} ${attr.value}%`];
  if (skill.ranks) lines.push(`${skill.effectiveRanks} of ${skill.ranks} Skill Rank${skill.ranks > 1 ? "s" : ""} ${signed(skill.effectiveRanks * 10)}`);
  if (sys.perilIgnore && skill.ranks) lines.push(`Peril: ignore ${sys.perilIgnore} Skill Rank${sys.perilIgnore > 1 ? "s" : ""}`);
  if (sys.perilPenalty) lines.push(`Peril ${signed(-sys.perilPenalty)}%`);
  if (skill.mod) lines.push(`Skill modifier ${signed(skill.mod)}`);
  return lines.concat(modifiers);
}

/**
 * Roll a Skill test for an actor.
 * @param {Actor} actor
 * @param {string} skillKey
 * @param {object} [opts]
 */
export async function rollSkill(actor, skillKey, opts = {}) {
  const sys = actor.system;
  const skill = sys.skills[skillKey];
  if (!skill) return;
  const cfg = SKILLS[skillKey];
  const notes = [];
  if (skill.untrained) notes.push("Special Skill without Ranks: Flip to Fail (p.97)");
  if (sys.perilIgnore) notes.push(`Peril: ignoring ${sys.perilIgnore} Skill Rank(s)`);
  if (sys.perilPenalty) notes.push(`Peril: ${signed(-sys.perilPenalty)}% to Skill Tests (included)`);
  if (sys.incapacitated) notes.push("Incapacitated! — no test can succeed");
  if (sys.geasPenalty) notes.push(`Profane Geas: Tithe ${sys.tithe}, −${sys.geasPenalty} applied automatically`);
  const input = opts.skipDialog ? { difficulty: opts.difficulty ?? "standard", modifier: opts.modifier ?? 0, flip: 0 } : await testDialog({
    title: `${cfg.label} Test — ${actor.name}`, actor, base: skill.base, notes,
    difficulty: opts.difficulty ?? "standard", modifier: opts.modifier ?? 0, magic: opts.magic, extraFields: opts.extraFields ?? ""
  });
  if (!input) return null;
  return executeSkillTest(actor, skillKey, input, opts);
}

export async function executeSkillTest(actor, skillKey, input, opts = {}) {
  const sys = actor.system;
  const skill = sys.skills[skillKey];
  const cfg = SKILLS[skillKey];
  const diff = DIFFICULTIES[input.difficulty] ?? DIFFICULTIES.standard;
  const rawMod = Number(input.modifier) || 0;
  const mod = opts.magic ? rawMod : clamp(rawMod, -30, 30);
  if (sys.geasPenalty) opts = { ...opts, fixedModifiers: [...(opts.fixedModifiers ?? []), { label: `Profane Geas (Tithe ${sys.tithe})`, value: -sys.geasPenalty }] };
  const extraMods = (opts.fixedModifiers ?? []).reduce((a, m) => a + m.value, 0);
  const total = skill.base + mod + diff.mod + extraMods;
  let flip = Number(input.flip) || 0;
  if (skill.untrained && !opts.ignoreUntrained) flip = flip === 1 ? 2 : flip === 2 ? 2 : -1;
  const evaluation = await performTest({ actor, total, bonus: sys.bonuses[cfg.attribute], flip, assist: !!input.assist, incapacitated: sys.incapacitated });
  const breakdown = skillBreakdown(actor, skillKey, [
    ...(opts.fixedModifiers ?? []).map(m => `${m.label} ${signed(m.value)}`),
    ...(mod ? [`Modifiers ${signed(mod)}${rawMod !== mod ? ` (capped from ${signed(rawMod)})` : ""}`] : []),
    `${diff.label} ${signed(diff.mod)}%`
  ]);
  const card = {
    actor, evaluation, total, breakdown,
    title: opts.title ?? `${cfg.label} Test`,
    subtitle: opts.subtitle ?? `${ATTRIBUTES[cfg.attribute].label} · ${skill.ranks} Rank${skill.ranks === 1 ? "" : "s"}`,
    buttons: opts.buttons?.(evaluation) ?? [],
    extra: opts.extra?.(evaluation) ?? "",
    flags: { skill: skillKey, difficulty: input.difficulty, modifier: mod, flip, kind: opts.kind ?? "skill", ...(opts.flags ?? {}) },
    messageMode: input.messageMode
  };
  if (skillKey === "resolve" && !evaluation.success && !opts.kind) {
    card.buttons.push(`<button type="button" data-bb-action="perilFromResolve"><i class="ra ra-skull"></i> Suffer ${evaluation.outcome === "sublimeFailure" ? "3d10+3" : evaluation.outcome === "criticalFailure" ? "2d10+2" : "1d10+1"} Peril</button>`);
  }
  const message = await postTestCard(card);
  return { evaluation, message, total };
}

/** Roll an unskilled Primary Attribute test. */
export async function rollAttribute(actor, attrKey) {
  const attr = actor.system.attributes[attrKey];
  const input = await testDialog({ title: `${ATTRIBUTES[attrKey].label} Test — ${actor.name}`, actor, base: attr.value });
  if (!input) return;
  const diff = DIFFICULTIES[input.difficulty] ?? DIFFICULTIES.standard;
  const mod = clamp(Number(input.modifier) || 0, -30, 30);
  const total = attr.value + mod + diff.mod;
  const evaluation = await performTest({ actor, total, bonus: attr.bonus, flip: Number(input.flip) || 0, assist: !!input.assist, incapacitated: actor.system.incapacitated });
  return postTestCard({
    actor, evaluation, total, title: `${ATTRIBUTES[attrKey].label} Test`, subtitle: `Primary Attribute · [${ATTRIBUTES[attrKey].abbr}] ${attr.bonus}`,
    breakdown: [`${ATTRIBUTES[attrKey].label} ${attr.value}%`, ...(mod ? [`Modifiers ${signed(mod)}`] : []), `${diff.label} ${signed(diff.mod)}%`],
    flags: { attribute: attrKey, kind: "attribute" }, messageMode: input.messageMode
  });
}

/* ------------------------------------------------------------------ */
/*  Attacks (p.173–177)                                                */
/* ------------------------------------------------------------------ */

function targetTokens() {
  return Array.from(game.user.targets ?? []).filter(t => t.actor);
}

export async function rollAttack(actor, weapon) {
  const sys = actor.system;
  const w = weapon.system;
  const skillKey = w.skill === "ranged" ? "ranged" : "melee";
  const skill = sys.skills[skillKey];
  const priorAttacks = actor.getTurnCount("attack");
  const targets = targetTokens();
  const printed = actor.type === "worldbeing" && w.chance > 0;
  const base = printed ? w.chance : skill.base;
  const reload = w.skill === "ranged" && w.reload ? `<p class="hint">Reload ${w.reload} AP before the next shot.</p>` : "";
  const range = rangeText(actor, weapon);
  const extraFields = `
    <fieldset class="bb-fieldset"><legend>Attack Action</legend>
      <div class="form-group"><label>Action</label><select name="action">
        <option value="attack">${skillKey === "ranged" ? "Ranged" : "Melee"} Attack (1 AP)</option>
        <option value="shrewd">Shrewd Attack (2 AP)</option>
        ${skillKey === "melee" ? `<option value="charge">Charge + Attack (2 AP + 1 AP)</option>` : ""}
      </select></div>
      <div class="form-group" data-tooltip="Shrewd Attack only, against a Mortal foe (Errata 1.3.1)"><label>Shrewd Attack aims at</label><select name="zone">
        <option value="">—</option><option value="vitals">Vitals (Wounded)</option><option value="skull">Skull (Disoriented)</option></select></div>
      <div class="form-group"><label>Earlier attacks this Turn</label><input type="number" name="prior" value="${priorAttacks}" min="0" max="9">
        <p class="hint">Each attack after the first is −10 cumulative${weapon.hasQuality("quickbronze") ? " (Quickbronze: the second is free)" : ""}.</p></div>
      <div class="form-group"><label>Take Aim</label><select name="aim"><option value="0">No</option><option value="10">1 AP (+10)</option><option value="20">2 AP (+20)</option></select></div>
      ${skillKey === "ranged" ? `<div class="form-group"><label>Distance</label><select name="distance">
        <option value="0">Short (${range.short})</option><option value="-10">Medium (−10)</option><option value="-20">Long (−20)</option><option value="-30">Extreme (−30, no exploding)</option></select></div>` : ""}
      <div class="form-group"><label>Attack a Flanked Foe</label><input type="checkbox" name="flanked"></div>
      ${rule15("tokens") && targets.some(t => getTokens(t.actor).shattering) ? `<div class="form-group" data-tooltip="Spend one of the target's Shattering tokens"><label>Cash in Shattering: cannot be Dodged or Parried</label><input type="checkbox" name="shatter"></div>` : ""}
      ${weapon.hasQuality("punishing") ? `<div class="form-group"><label>Punishing</label><input type="checkbox" name="punishing"><p class="hint">+1 AP for an extra 1d6 Damage.</p></div>` : ""}
      ${reload}
    </fieldset>
    ${targets.length ? `<p class="hint">Targets: ${targets.map(t => esc(t.name)).join(", ")}</p>` : `<p class="hint">Target tokens (T) to defend and apply Damage from the card.</p>`}`;
  const notes = [];
  if (printed) notes.push(`Printed attack chance ${w.chance}%`);
  if (!printed && skill.untrained) notes.push("Special Skill without Ranks: Flip to Fail");
  if (sys.perilIgnore && !printed) notes.push(`Peril: ignoring ${sys.perilIgnore} Skill Rank(s)`);
  if (sys.perilPenalty) notes.push(`Peril: ${signed(-sys.perilPenalty)}% to Skill Tests${printed ? "" : " (included)"}`);
  if (w.degradation) notes.push(`Weapon is ${["", "Worn", "Frail", "Ruined"][w.degradation]}`);
  const input = await testDialog({ title: `${weapon.name} — ${actor.name}`, actor, base, notes, extraFields });
  if (!input) return;

  const action = input.action ?? "attack";
  let apCost = action === "shrewd" ? 2 : action === "charge" ? 3 : 1;
  apCost += Number(input.aim) === 20 ? 2 : Number(input.aim) === 10 ? 1 : 0;
  if (input.punishing) apCost += 1;
  if (!(await actor.spendAP(apCost, weapon.name))) return;

  const fixed = [];
  let prior = Number(input.prior) || 0;
  if (weapon.hasQuality("quickbronze") && prior >= 1) prior -= 1;
  if (prior) fixed.push({ label: `Attack #${prior + 1} this Turn`, value: -10 * prior });
  if (Number(input.aim)) fixed.push({ label: "Take Aim", value: Number(input.aim) });
  if (Number(input.distance)) fixed.push({ label: "Distance", value: Number(input.distance) });
  if (input.flanked) fixed.push({ label: "Flanked foe", value: 10 });
  if (w.attackBonus) fixed.push({ label: "Weapon", value: w.attackBonus });
  if (weapon.hasQuality("signet")) fixed.push({ label: "Signet", value: 10 });
  if (rule15("tokens") && getTokens(actor).shattering) fixed.push({ label: `Shattering ×${getTokens(actor).shattering}`, value: -10 * getTokens(actor).shattering });
  let undefendable = false;
  if (input.shatter) {
    const t = targets.find(t => getTokens(t.actor).shattering);
    if (t && await spendToken(t.actor, "shattering")) undefendable = true;
  }
  if (w.degradation >= 3) fixed.push({ label: "Ruined weapon", value: -10 });

  const flags = {
    weaponId: weapon.id, weaponUuid: weapon.uuid, actorUuid: actor.uuid, action, zone: action === "shrewd" ? (input.zone || "vitals") : "",
    punishing: !!input.punishing, charge: action === "charge", extreme: Number(input.distance) === -30, undefendable,
    targets: targets.map(t => t.document.uuid), skillKey
  };
  const buttons = ev => ev.success ? [
    ...(undefendable ? [] : [
      `<button type="button" data-bb-action="defend" data-skill="coordination"><i class="ra ra-player-dodge"></i> Dodge</button>`,
      `<button type="button" data-bb-action="defend" data-skill="melee"><i class="ra ra-shield"></i> Parry</button>`]),
    `<button type="button" data-bb-action="damage"><i class="ra ra-droplet"></i> Roll Damage</button>`
  ] : [];
  const extra = ev => {
    const lines = [];
    if (ev.success && ev.critical) lines.push("Critical: the target is <strong>Defenseless</strong> to this attack and suffers an extra Damage die.");
    if (!ev.success && ev.critical) lines.push(weapon.hasQuality("brittle")
      ? `Critical Failure: <strong>${esc(weapon.name)}</strong> is Brittle and becomes <strong>Ruined</strong>${w.degradation >= 3 ? ", and as it was already Ruined it is destroyed" : ""}.`
      : `Critical Failure: <strong>${esc(weapon.name)}</strong> suffers ${ev.outcome === "sublimeFailure" ? 2 : 1} level(s) of Degradation${w.degradation + (ev.outcome === "sublimeFailure" ? 2 : 1) > 3 ? " and is destroyed" : ""}.`);
    if (action === "shrewd" && ev.success) {
      const z = input.zone || "vitals";
      lines.push(`Shrewd Attack (${z === "skull" ? "Skull" : "Vitals"}): if it causes Damage, a Mortal foe is <strong>${z === "skull" ? "Disoriented" : "Wounded"}</strong> (+1 AP to ${z === "skull" ? "Reactions" : "Movement Actions"} until the end of their next Turn).`);
      if (ev.outcome === "sublimeSuccess") lines.push("Sublime: the target falls <strong>Prone</strong> and is <strong>Disarmed</strong>.");
      else if (ev.critical) lines.push("Critical: the target is <strong>Defenseless</strong> until their next Turn ends.");
    }
    if (undefendable && ev.success) lines.push("Shattering cashed in: this attack <strong>cannot be Dodged or Parried</strong>.");
    if (targets.length) lines.push(`Targets: ${targets.map(t => esc(t.name)).join(", ")}`);
    return lines.length ? `<div class="bb-notes">${lines.map(l => `<p>${l}</p>`).join("")}</div>` : "";
  };

  let result;
  if (printed) {
    if (sys.perilPenalty) fixed.push({ label: "Peril", value: -sys.perilPenalty });
    const diff = DIFFICULTIES[input.difficulty] ?? DIFFICULTIES.standard;
    const mod = clamp(Number(input.modifier) || 0, -30, 30);
    const fixedTotal = fixed.reduce((a, m) => a + m.value, 0);
    const total = w.chance + mod + diff.mod + fixedTotal;
    const evaluation = await performTest({ actor, total, bonus: sys.bonuses.combat, flip: Number(input.flip) || 0, assist: !!input.assist, incapacitated: sys.incapacitated });
    const message = await postTestCard({
      actor, evaluation, total, title: weapon.name, subtitle: `${skillKey === "ranged" ? "Ranged" : "Melee"} attack`,
      breakdown: [`Printed chance ${w.chance}%`, ...fixed.map(m => `${m.label} ${signed(m.value)}`), ...(mod ? [`Modifiers ${signed(mod)}`] : []), `${diff.label} ${signed(diff.mod)}%`],
      buttons: buttons(evaluation), extra: extra(evaluation), flags: { ...flags, kind: "attack", difficulty: input.difficulty }, messageMode: input.messageMode
    });
    result = { evaluation, message };
  } else {
    result = await executeSkillTest(actor, skillKey, input, {
      fixedModifiers: fixed, title: weapon.name, subtitle: `${SKILLS[skillKey].label} · ${weapon.system.qualities || "no Qualities"}`,
      buttons, extra, kind: "attack", flags
    });
  }
  await actor.bumpTurnCount("attack");
  if (result?.evaluation && !result.evaluation.success && result.evaluation.critical && actor.isOwner) {
    const levels = result.evaluation.outcome === "sublimeFailure" ? 2 : 1;
    await degradeItem(weapon, weapon.hasQuality("brittle") ? Math.max(1, 3 - w.degradation) : levels);
  }
  return result;
}

export function rangeText(actor, weapon) {
  const pb = actor.system.bonuses?.perception ?? 0;
  const s = (weapon.system.rangeBase || 0) + pb;
  if (weapon.hasQuality("throwing")) return { short: `${s} strides`, medium: "—", long: "—" };
  return { short: `${s} strides`, medium: `${s * 2}`, long: `${s * 3}`, value: s };
}

/* ------------------------------------------------------------------ */
/*  Damage (p.176–177)                                                 */
/* ------------------------------------------------------------------ */

/**
 * The Wheel (Errata 1.3.1): degrade an item by some levels. Pristine → Worn → Frail → Ruined;
 * a Ruined Trapping that degrades again is destroyed.
 */
export async function degradeItem(item, levels = 1) {
  if (!item?.isOwner || !levels) return;
  const before = item.system.degradation ?? 0;
  const after = before + levels;
  const owner = item.parent;
  if (after > 3) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: owner }), content: `<div class="bb-card bb-applied"><header><h3>${esc(item.name)} is destroyed</h3></header><div class="bb-notes"><p>It was Ruined and degraded again (The Wheel).</p></div></div>` });
    return item.delete();
  }
  return item.update({ "system.degradation": after });
}

/**
 * Optional 1.5 rule, Effort: the chain's first d6 becomes an Effort die (d8 exploding on 7–8).
 * Bane dice never take Effort.
 */
function effortDie(term, { face, explode, crushMod, dice }) {
  if (face !== 6) return term;
  const rest = dice - 1;
  const eff = `1d8${explode ? "x>=7" : ""}${crushMod}`;
  return rest > 0 ? `${eff} + ${rest}d6${explode}${crushMod}` : eff;
}

export function damageFormula(actor, weapon, { critical = false, sublime = false, punishing = false, charge = false, extreme = false, extraDice = 0, adaptable = false, offhand = false, effort = false } = {}) {
  const w = weapon.system;
  const bane = w.bane;
  const ruined = (w.degradation ?? 0) >= 3;
  // Errata 1.3.1: Crushing (x) — no damage die can roll lower than x.
  const crushMin = weapon.hasQuality("crushing") ? (weapon.qualityValue("crushing", 3) || 3) : 0;
  const parts = [];
  const match = String(w.damageDice || "1d6").match(/^(\d+)d(\d+)$/i);
  const baseCount = match ? Number(match[1]) : 1;
  const dice = baseCount + (critical ? (sublime ? 2 : 1) : 0) + (punishing ? 1 : 0) + (charge ? 1 : 0) + extraDice;
  let face = bane ? 10 : match ? Number(match[2]) : 6;
  let explode = extreme ? "" : bane ? "x>=9" : face === 6 ? "x6" : "";
  // Errata 1.3.1, The Wheel: a Ruined weapon rolls Conjury dice (d4, no explosion) in place of d6s; Bane dice become d6s.
  if (ruined) {
    if (bane) { face = 6; explode = extreme ? "" : "x6"; }
    else if (face === 6) { face = 4; explode = ""; }
  }
  // Codex: Blackpowder damage dice explode on 4, 5 or 6.
  if (weapon.hasQuality("blackpowder") && face === 6 && explode) explode = "x>=4";
  const crushMod = crushMin > 1 && crushMin <= face ? `min${crushMin}` : "";
  parts.push(`${dice}d${face}${explode}${crushMod}`);
  if (effort) parts[0] = effortDie(parts[0], { face, explode, crushMod, dice });
  const attrBonus = w.damageAttribute && w.damageAttribute !== "none" ? actor.system.bonuses[w.damageAttribute] : 0;
  let flat = attrBonus + (w.damageBonus || 0);
  if (adaptable && weapon.hasQuality("adaptable")) flat += 1;
  if (offhand) flat += 1;
  if (weapon.hasQuality("signet")) flat += 2;
  const shoddy = weapon.hasQuality("shoddy") ? (weapon.qualityValue("shoddy", 1) || 1) : 0;
  flat -= shoddy;
  if (weapon.hasQuality("lessermetals")) flat -= 1;
  if (w.degradation === 1) flat -= 1;
  if (w.degradation === 2) flat -= 2;
  if (flat) parts.push(String(flat));
  return parts.join(" + ").replace("+ -", "- ");
}

export async function rollDamage(message) {
  const f = message.flags?.[SYSTEM_ID];
  const test = f?.test;
  const actor = test?.actorUuid ? await fromUuid(test.actorUuid) : ChatMessage.getSpeakerActor(message.speaker);
  const weapon = actor?.items.get(test?.weaponId);
  if (!actor || !weapon) return ui.notifications.warn("The weapon for this attack can no longer be found.");
  const ev = f.evaluation;
  const bleedTarget = rule15("tokens") ? (await Promise.all((test.targets ?? []).map(u => fromUuid(u)))).map(t => t?.actor).find(a => a && getTokens(a).bleeding) : null;
  const content = `<div class="bb-dialog">
    <div class="form-group" data-tooltip="${weapon.hasQuality("adaptable") ? "Adaptable: +1 Damage when wielded in two hands (p.204)." : "This weapon is not Adaptable."}"><label>Wielded in two hands (Adaptable)</label><input type="checkbox" name="adaptable" ${weapon.hasQuality("adaptable") ? "checked" : "disabled"}></div>
    <div class="form-group"><label>Off-Hand weapon/shield in the other hand</label><input type="checkbox" name="offhand"></div>
    <div class="form-group"><label>Target Surprised</label><input type="checkbox" name="surprised"></div>
    <div class="form-group"><label>Target Prone</label><input type="checkbox" name="prone"></div>
    <div class="form-group"><label>Mounted strike vs. foot</label><input type="checkbox" name="mounted"></div>
    <div class="form-group"><label>Bane Damage (iron vs. aes, etc.)</label><input type="checkbox" name="bane" ${weapon.system.bane ? "checked" : ""}></div>
    <div class="form-group"><label>Extra Damage dice</label><input type="number" name="extra" value="0" min="0" max="9"></div>
    ${rule15("effort") ? `<div class="form-group" data-tooltip="1.5 rule: the first d6 becomes a d8 that explodes on 7–8; you suffer 1 level of Peril. Not with Bane dice."><label>Exert: Effort die (+1 Peril)</label><input type="checkbox" name="effort" ${weapon.system.bane ? "disabled" : ""}></div>` : ""}
    ${bleedTarget ? `<div class="form-group" data-tooltip="Spend one of ${esc(bleedTarget.name)}'s ${getTokens(bleedTarget).bleeding} Bleeding token(s)"><label>Cash in Bleeding</label><select name="bleed"><option value="">—</option><option value="die">+1d6 Damage</option><option value="explode">A damage die explodes (+1d6, exploding)</option></select></div>` : ""}
  </div>`;
  const input = await DialogV2.wait({
    window: { resizable: true, title: `Damage — ${weapon.name}` }, classes: ["blackbirds", "bb-roll-dialog"], position: { width: 420 }, content, rejectClose: false,
    buttons: [{ action: "ok", label: "Roll Damage", default: true, callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object }, { action: "cancel", label: "Cancel" }]
  });
  if (!input || input === "cancel") return;
  let extraDice = (Number(input.extra) || 0) + (input.surprised ? 1 : 0) + (input.prone ? 1 : 0) + (input.mounted ? 1 : 0);
  let bleedNote = "";
  if (input.bleed && bleedTarget && await spendToken(bleedTarget, "bleeding")) {
    extraDice += 1;
    bleedNote = input.bleed === "explode" ? "Bleeding cashed in: a damage die explodes." : "Bleeding cashed in: +1d6.";
  }
  const effort = !!input.effort && !input.bane;
  const tmp = weapon.clone({ "system.bane": !!input.bane }, { keepId: true });
  const formula = damageFormula(actor, tmp, {
    critical: ev.success && ev.critical, sublime: ev.outcome === "sublimeSuccess", punishing: test.punishing,
    charge: test.charge, extreme: test.extreme, extraDice, adaptable: !!input.adaptable, offhand: !!input.offhand, effort
  });
  if (effort && (actor.isOwner || game.user.isGM)) await actor.update({ "system.peril.value": Math.min(perilMax(), actor.system.peril.value + 1) });
  const roll = await new Roll(formula, actor.getRollData()).evaluate();
  // 1.5 Injury dice: the worst Injury die is rolled against the first die of the chain; higher cancels every damage die.
  let total = roll.total;
  let injuryNote = "";
  const injDie = rule15("injuries") ? injuryDieOf(actor) : 0;
  if (injDie && roll.dice.length) {
    const injRoll = await new Roll(`1d${injDie}`).evaluate();
    const first = roll.dice[0].results[0]?.result ?? 0;
    const cancelled = injRoll.total > first;
    if (cancelled) total = Math.max(0, roll.total - roll.dice.reduce((a, d) => a + d.total, 0));
    injuryNote = `Injured: Injury die d${injDie} rolls <strong>${injRoll.total}</strong> against the first damage die (${first})${cancelled ? ` — <strong>every damage die is cancelled</strong>; ${total} Damage stands.` : " — the blow lands true."}`;
    if (game.modules.get("dice-so-nice")?.active) game.dice3d?.showForRoll(injRoll, game.user, true);
  }
  const piercing = weapon.hasQuality("piercing") ? (weapon.qualityValue("piercing", 1) || 1) : 0;
  const vicious = weapon.hasQuality("vicious");
  const lastD6 = total === roll.total ? lastSix(roll) : null;
  const content2 = `<div class="bb-card bb-damage">
    <header><h3>${esc(weapon.name)} — Damage</h3><span class="bb-sub">${esc(formula)}</span></header>
    <div class="bb-damage-total">${total}</div>
    <div class="bb-notes">${piercing ? `<p>Piercing: ignores up to ${piercing} armor Damage Threshold.</p>` : ""}${vicious ? "<p>Vicious: roll an extra Injury die.</p>" : ""}
      ${weapon.hasQuality("staggering") ? "<p>Staggering: target must Resist with Toughness or be shoved out of Engagement.</p>" : ""}
      ${weapon.hasQuality("entangling") ? "<p>Entangling: target must Resist a Grapple or Takedown.</p>" : ""}
      ${weapon.hasQuality("immolate") ? "<p>Immolate: target makes a Flip to Succeed Coordination test or is set On Fire.</p>" : ""}
      ${ev.critical && weapon.hasQuality("biting") ? `<p>Biting: the target begins Bleeding (${["A Trickle of Red", "A Trickle of Red", "Scarlet Torrent", "Arterial Spray"][weapon.qualityValue("biting", 1) || 1]}).</p>` : ""}
      ${ev.critical && weapon.hasQuality("crushing") ? "<p>Crushing: the target loses 1 AP (if it is your size or smaller).</p>" : ""}
      ${weapon.system.degradation >= 3 ? "<p>Ruined weapon: Conjury dice (d4, no explosion) in place of d6s.</p>" : ""}
      ${weapon.hasQuality("blackpowder") ? "<p>Blackpowder: Damage applies to everyone within 1 stride of the target.</p>" : ""}
      ${effort ? `<p>Effort: ${esc(actor.name)} suffers 1 level of Peril.</p>` : ""}${injuryNote ? `<p>${injuryNote}</p>` : ""}${bleedNote ? `<p>${bleedNote}</p>` : ""}
      ${rule15("tokens") && ev.critical && edgeOf(weapon) ? `<p>${edgeOf(weapon) === "edged" ? "Edged" : "Blunt"} critical: a Mortal foe of similar size it Damages gains a <strong>${edgeOf(weapon) === "edged" ? "Bleeding" : "Shattering"}</strong> token.</p>` : ""}
    </div>
    <div class="bb-card-buttons"><button type="button" data-bb-action="applyDamage"><i class="ra ra-bleeding-hearts"></i> Apply to targeted / selected</button>${lastD6 !== null ? EXPLODE_BUTTON : ""}${rule15("tokens") && getTokens(actor).shattering ? `<button type="button" data-bb-action="shatterReroll" data-tooltip="Spend one of ${esc(actor.name)}'s Shattering tokens: reroll this Damage and keep the lower"><i class="ra ra-broken-bone"></i> Shatter: reroll, keep lower</button>` : ""}</div>
  </div>`;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), content: content2, rolls: [roll],
    flags: { [SYSTEM_ID]: { damage: { total, piercing, vicious, weaponName: weapon.name, targets: test.targets ?? [], zone: test.zone, critical: !!(ev.success && ev.critical), edge: edgeOf(weapon), formula, actorUuid: actor.uuid, lastD6 } } }
  });
}

const EXPLODE_BUTTON = `<button type="button" data-bb-action="fortuneExplode" data-tooltip="Spend a Fortune coin (Misfortune for the Fateweaver): the last d6 becomes a 6 and explodes"><i class="ra ra-gold-bar"></i> Fortune: make it a 6</button>`;

/** The last d6 rolled in a Damage roll, or null when it has none (Bane d10s, Conjury d4s). */
function lastSix(roll) {
  let last = null;
  for (const die of roll.dice) {
    if (die.faces !== 6) continue;
    for (const r of die.results) if (r.active !== false && !r.discarded) last = r.result;
  }
  return last;
}

/**
 * Fortune on Damage (p.26): the most recent d6 is treated as a 6 and explodes. Roll another d6 and add it;
 * each 6 explodes again. Players spend Fortune; the Fateweaver spends Misfortune.
 */
async function fortuneExplode(message) {
  const dmg = message.flags?.[SYSTEM_ID]?.damage;
  if (!dmg) return;
  if (dmg.lastD6 === null || dmg.lastD6 === undefined) return ui.notifications.warn("There is no d6 left to turn.");
  const attacker = dmg.actorUuid ? await fromUuid(dmg.actorUuid) : ChatMessage.getSpeakerActor(message.speaker);
  const isGM = game.user.isGM;
  if (!isGM && !attacker?.isOwner) return ui.notifications.warn("Only the attacker's player can spend Fortune on this Damage.");
  if (!message.canUserModify(game.user, "update")) return ui.notifications.warn("Ask the Fateweaver: this card is not yours to change.");
  const ok = await spendFortune(isGM ? "misfortune" : "fortune", `${dmg.weaponName}: a ${dmg.lastD6} becomes a 6`);
  if (!ok) return;
  const roll = await new Roll("1d6x6").evaluate();
  if (game.modules.get("dice-so-nice")?.active) await game.dice3d?.showForRoll(roll, game.user, true);
  const results = roll.dice[0].results.map(r => r.result);
  const gained = (6 - dmg.lastD6) + roll.total;
  const total = dmg.total + gained;
  const note = `<p class="bb-explode"><i class="ra ra-gold-bar"></i> ${isGM ? "Misfortune" : "Fortune"}: a <strong>${dmg.lastD6}</strong> becomes a <strong>6</strong> and explodes — ${results.join(" → ")}${results.length > 1 ? " (6s explode again)" : ""}. <strong>+${gained}</strong> Damage.</p>`;
  const content = message.content
    .replace(/<div class="bb-damage-total">\d+<\/div>/, `<div class="bb-damage-total">${total}</div>`)
    .replace('<div class="bb-notes">', `<div class="bb-notes">${note}`);
  await message.update({
    content,
    rolls: [...message.rolls, roll].map(r => JSON.stringify(r.toJSON())),
    [`flags.${SYSTEM_ID}.damage.total`]: total,
    [`flags.${SYSTEM_ID}.damage.lastD6`]: results.at(-1)
  });
}

/* ------------------------------------------------------------------ */
/*  Damage and Peril Condition Tracks (p.177–179)                      */
/* ------------------------------------------------------------------ */

export function levelsFor(amount, threshold) {
  if (amount >= threshold + 18) return 99;
  if (amount >= threshold + 12) return 3;
  if (amount >= threshold + 6) return 2;
  if (amount >= threshold) return 1;
  return 0;
}

export async function applyDamage(actor, amount, { piercing = 0, vicious = false, source = "", ignoreThreshold = false, critical = false } = {}) {
  const sys = actor.system;
  // Errata 1.3.1, Brittle: a Critical or Sublime Success against someone in Brittle armor Ruins it.
  if (critical && (actor.isOwner || game.user.isGM)) {
    for (const armor of actor.items.filter(i => ["armor", "shield"].includes(i.type) && i.system.equipped && i.hasQuality?.("brittle"))) {
      await degradeItem(armor, Math.max(1, 3 - armor.system.degradation));
    }
  }
  const ignored = Math.min(piercing, sys.armorDT ?? 0);
  const threshold = ignoreThreshold ? 0 : sys.damageThreshold.base - ignored;
  const levels = levelsFor(amount, threshold);
  const before = sys.damage.value;
  const after = Math.min(6, before + levels);
  const lines = [`${amount} Damage vs. Damage Threshold ${threshold}${ignored ? ` (Piercing ignores ${ignored})` : ""}`];
  if (!levels) lines.push("The blow fails to wound.");
  else if (levels === 99) lines.push("<strong>Slain!</strong> The blow exceeds the Threshold by 18 or more.");
  else lines.push(`Moves <strong>${levels}</strong> level${levels > 1 ? "s" : ""} down the Damage Condition Track: <strong>${DAMAGE_TRACK[after].label}</strong>.`);
  let injuryHtml = "";
  const created = [];
  const daimn = /daimn/i.test(sys.ancestry ?? "");
  const canEdit = actor.isOwner || game.user.isGM;
  // Book (p.178): only the most severe level reached is rolled. 1.5 draft: every level passed through, daimn from Level 4.
  const checks = [];
  if (levels && rule15("injuries")) {
    for (let lvl = Math.max(before + 1, daimn ? 4 : 3); lvl <= Math.min(after, 5); lvl++) checks.push(lvl);
  } else if (levels && after < 6 && after >= 3) checks.push(after);
  for (const lvl of checks) {
    const severity = DAMAGE_TRACK[lvl].injury;
    const label = severity[0].toUpperCase() + severity.slice(1);
    const roll = await new Roll(`${vicious ? 2 : 1}d6`).evaluate();
    const six = roll.dice[0].results.some(r => r.result === 6);
    let result = "no Injury.";
    if (six && rule15("injuries")) {
      const item = canEdit ? await grantInjury15(actor, severity) : null;
      if (item) created.push(item.id);
      result = `<strong>${label} Injury!</strong> (Injury die d${INJURY_DIE_FACES[severity]})`;
    } else if (six) {
      result = `<strong>${label} Injury!</strong> <button type="button" data-bb-action="rollInjury" data-severity="${severity}" data-actor="${actor.uuid}">Roll on the Injury chart</button>`;
    }
    injuryHtml += `<p>Injury die at ${DAMAGE_TRACK[lvl].label} (${severity}): ${roll.dice[0].results.map(r => r.result).join(", ")} — ${result}</p>`;
    if (game.modules.get("dice-so-nice")?.active) game.dice3d?.showForRoll(roll, game.user, true);
  }
  if (actor.isOwner || game.user.isGM) {
    await actor.update({ "system.damage.value": after });
    if (after >= 6) await actor.toggleStatusEffect("dead", { active: true, overlay: true });
  }
  const fate = after >= 6 && actor.type === "blackbird" && actor.system.fate.has && !actor.system.fate.spent && !actor.system.fate.sealed
    ? `<p class="bb-fate-hint">${esc(actor.name)} may spend their Fate amulet to avoid being Slain! <button type="button" data-bb-action="spendFate" data-actor="${actor.uuid}">Spend Fate</button></p>` : "";
  // Death Afflictions (Codex): instead of dying, the player may take one on.
  const deathAff = after >= 6 && actor.type === "blackbird"
    ? `<p class="bb-fate-hint">${fate ? "Or, at" : "At"} the player’s choosing, ${esc(actor.name)} may take on a Death Affliction instead of dying. <button type="button" data-bb-action="deathAffliction" data-actor="${actor.uuid}"><i class="ra ra-skull"></i> Take a Death Affliction</button></p>` : "";
  // Jötunnkin: The Hide of Titans (formerly Unflinching Endurance).
  const hide = levels && actor.items.some(i => i.type === "boon" && /hide of titans|unflinching endurance/i.test(i.name))
    ? `<p class="bb-fate-hint">The Hide of Titans: spend a Fortune and test Toughness to shrug off this Damage and its Injuries. <button type="button" data-bb-action="hideOfTitans" data-actor="${actor.uuid}" data-before="${before}" data-injuries="${created.join(",")}"><i class="ra ra-muscle-up"></i> The Hide of Titans</button></p>` : "";
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="bb-card bb-applied"><header><h3>${esc(actor.name)}${source ? ` — ${esc(source)}` : ""}</h3></header><div class="bb-notes">${lines.map(l => `<p>${l}</p>`).join("")}${injuryHtml}${hide}${fate}${deathAff}</div></div>`
  });
}

export async function applyPeril(actor, amount, { source = "" } = {}) {
  const sys = actor.system;
  const threshold = sys.perilThreshold.base;
  const levels = levelsFor(amount, threshold);
  const before = sys.peril.value;
  const max = perilMax();
  const track = perilTrack();
  const after = Math.min(max, before + (levels === 99 ? max : levels));
  const lines = [`${amount} Peril vs. Peril Threshold ${threshold}`];
  if (!levels) lines.push("They steel themselves; no Peril is taken.");
  else lines.push(`Moves <strong>${Math.min(levels, max)}</strong> level(s) down the Peril Condition Track: <strong>${track[after].label}</strong>${track[after].note ? ` — ${track[after].note}` : ""}.`);
  if (actor.isOwner || game.user.isGM) await actor.update({ "system.peril.value": after });
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="bb-card bb-applied peril"><header><h3>${esc(actor.name)}${source ? ` — ${esc(source)}` : ""}</h3></header><div class="bb-notes">${lines.map(l => `<p>${l}</p>`).join("")}</div></div>`
  });
}

/** Prompt for an amount, then apply Damage or Peril. */
export async function promptTrack(actor, kind) {
  const label = kind === "peril" ? "Peril" : "Damage";
  const value = await DialogV2.prompt({
    window: { resizable: true, title: `Suffer ${label} — ${actor.name}` }, classes: ["blackbirds", "bb-roll-dialog"],
    content: `<div class="bb-dialog"><div class="form-group"><label>${label} (number or formula)</label><input type="text" name="amount" value="${kind === "peril" ? "1d10+1" : "1d6"}" autofocus></div>
      ${kind === "damage" ? `<div class="form-group"><label>Piercing</label><input type="number" name="piercing" value="0" min="0" max="9"></div>` : ""}</div>`,
    ok: { label: "Apply", callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object },
    rejectClose: false
  });
  if (!value) return;
  let amount = Number(value.amount);
  if (!Number.isFinite(amount)) {
    const roll = await new Roll(String(value.amount), actor.getRollData()).evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${label} roll` });
    amount = roll.total;
  }
  return kind === "peril" ? applyPeril(actor, amount) : applyDamage(actor, amount, { piercing: Number(value.piercing) || 0 });
}

/* ------------------------------------------------------------------ */
/*  Defence: Dodge & Parry (p.172, 176)                                */
/* ------------------------------------------------------------------ */

export async function defend(actor, skillKey, attackMessage) {
  const test = attackMessage.flags?.[SYSTEM_ID]?.test ?? {};
  const attacker = test.actorUuid ? await fromUuid(test.actorUuid) : null;
  const weapon = attacker?.items.get(test.weaponId);
  if (actor.statuses.has("defenseless") || actor.statuses.has("helpless") || actor.statuses.has("surprised")) {
    return ui.notifications.warn(`${actor.name} is Defenseless and cannot use Reactions.`);
  }
  if (attackMessage.flags?.[SYSTEM_ID]?.evaluation?.critical) {
    return ui.notifications.warn("A Critical Success leaves the target Defenseless to this attack (p.175).");
  }
  const isParry = skillKey === "melee";
  const shield = actor.items.find(i => i.type === "shield" && i.system.equipped);
  if (isParry && test.skillKey === "ranged" && !(shield?.hasQuality("protective") || actor.readiedWeapons.some(w => w.hasQuality("protective")))) {
    return ui.notifications.warn("Only a shield or Protective weapon can Parry a Ranged Attack.");
  }
  const fixed = [];
  const diffMap = { trivial: "arduous", easy: "hard", routine: "challenging", standard: "standard", challenging: "routine", hard: "easy", arduous: "trivial" };
  const difficulty = diffMap[test.difficulty] ?? "standard";
  if (test.undefendable) return ui.notifications.warn("A Shattering token was cashed in: this attack cannot be Dodged or Parried.");
  if (rule15("tokens") && getTokens(actor).bleeding) fixed.push({ label: `Bleeding ×${getTokens(actor).bleeding}`, value: -10 * getTokens(actor).bleeding });
  if (weapon?.hasQuality("fast")) fixed.push({ label: "Fast weapon", value: -(weapon.qualityValue("fast", 10) || 10) });
  if (weapon?.hasQuality("slow")) fixed.push({ label: "Slow weapon", value: 10 });
  if (isParry) {
    const defensive = actor.readiedWeapons.concat(shield ? [shield] : []).find(i => i.hasQuality("defensive"));
    if (defensive) fixed.push({ label: `${defensive.name} (Defensive)`, value: defensive.qualityValue("defensive", 10) || 10 });
    if (test.skillKey === "ranged" && shield?.hasQuality("protective") && shield.qualityValue("protective")) fixed.push({ label: "Protective", value: shield.qualityValue("protective") });
  }
  const printed = actor.type === "worldbeing" && (isParry ? actor.system.printed.parry : actor.system.printed.dodge);
  if (printed && actor.system.perilPenalty) fixed.push({ label: "Peril", value: -actor.system.perilPenalty });
  const disoriented = actor.statuses.has("disoriented") ? 1 : 0;
  const label = isParry ? "Parry" : "Dodge";
  const input = await testDialog({
    title: `${label} — ${actor.name}`, actor, base: printed || actor.system.skills[skillKey].base, difficulty,
    notes: [`vs. ${weapon?.name ?? "attack"}`, ...fixed.map(f => `${f.label} ${signed(f.value)}`), `Costs ${1 + disoriented} AP${disoriented ? " (Disoriented)" : ""}`]
  });
  if (!input) return;
  if (!(await actor.spendAP(1 + disoriented, label))) return;
  const buttons = ev => [];
  const extra = ev => {
    if (!ev.success) return `<div class="bb-notes"><p>The blow lands.</p></div>`;
    const lines = ["All Damage is avoided."];
    if (ev.critical) lines.push("Critical: no AP is spent" + (isParry && test.skillKey !== "ranged" ? ` and ${ev.outcome === "sublimeSuccess" ? "two Opportunity Attacks" : "an Opportunity Attack"} may be made.` : "."));
    if (!isParry && ev.outcome === "sublimeSuccess") lines.push("+3 Damage Threshold for the rest of the Round.");
    return `<div class="bb-notes">${lines.map(l => `<p>${l}</p>`).join("")}</div>`;
  };
  let result;
  if (printed) {
    const diff = DIFFICULTIES[input.difficulty];
    const mod = clamp(Number(input.modifier) || 0, -30, 30);
    const total = printed + mod + diff.mod + fixed.reduce((a, f) => a + f.value, 0);
    const evaluation = await performTest({ actor, total, bonus: actor.system.bonuses[isParry ? "combat" : "agility"], flip: Number(input.flip) || 0 });
    result = { evaluation };
    await postTestCard({ actor, evaluation, total, title: label, subtitle: `vs. ${esc(weapon?.name ?? "attack")}`, extra: extra(evaluation), breakdown: [`Printed ${label} ${printed}%`, ...fixed.map(f => `${f.label} ${signed(f.value)}`), `${diff.label} ${signed(diff.mod)}%`], flags: { kind: "defense" }, messageMode: input.messageMode });
  } else {
    result = await executeSkillTest(actor, skillKey, input, { fixedModifiers: fixed, title: label, subtitle: `vs. ${esc(weapon?.name ?? "attack")}`, extra, buttons, kind: "defense" });
  }
  if (result?.evaluation?.success && result.evaluation.critical && game.combat?.started) {
    await actor.update({ "system.ap.value": actor.system.ap.value + 1 + disoriented });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/*  Theurgy (p.259–262) and Wortcunning                                */
/* ------------------------------------------------------------------ */

export async function castVitiation(actor, vitiation) {
  const outsiders = actor.items.filter(i => i.type === "outsider");
  const odweft = actor.system.skills.odweft;
  const outsiderOptions = outsiders.length
    ? outsiders.map(o => `<option value="${o.id}">${esc(o.name)} (${OUTSIDER_STATIONS[o.system.station]}, ${o.system.agreement})</option>`).join("")
    : `<option value="">No Outsider — Temporary Deal (Tithe set by the Fateweaver)</option>`;
  const extraFields = `
    <fieldset class="bb-fieldset"><legend>Vitiation</legend>
      <div class="form-group"><label>Outsider</label><select name="outsider">${outsiderOptions}</select></div>
      <div class="form-group"><label>Power Level</label><select name="power"><option value="imp">Imp (1 AP)</option><option value="villein">Villein (2 AP)</option><option value="lord">Lord (3 AP)</option></select></div>
      <div class="form-group"><label>Focus Level</label><select name="focus"><option value="0">None</option><option value="1">1 (+10, 1 Odic die)</option><option value="2">2 (+20, 2 Odic dice)</option><option value="3">3 (+30, 3 Odic dice)</option></select></div>
      <div class="form-group"><label>Extra Tithe (Temporary Deal)</label><input type="number" name="extraTithe" value="0" min="0"></div>
      <div class="form-group"><label>Earlier casts this Turn</label><input type="number" name="prior" value="${actor.getTurnCount("cast")}" min="0"></div>
      <div class="form-group"><label>Gagged / cannot speak</label><input type="checkbox" name="gagged"></div>
    </fieldset>`;
  const input = await testDialog({ title: `${vitiation.name} — ${actor.name}`, actor, base: odweft.base, magic: true, extraFields,
    notes: odweft.untrained ? ["Special Skill without Ranks: Flip to Fail"] : [] });
  if (!input) return;
  const outsider = actor.items.get(input.outsider);
  const power = input.power ?? outsider?.system.station ?? "imp";
  if (!(await actor.spendAP(VITIATION_AP[power], vitiation.name))) return;
  const agreement = outsider?.system.agreement ?? "none";
  const tithe = (TITHE_TABLE[agreement]?.[power] ?? 0) + (Number(input.extraTithe) || 0);
  // One Tithe score for the Blackbird, whichever Outsider is called upon (p.254).
  const oldTithe = actor.system.tithe ?? 0;
  if (tithe && actor.type === "blackbird") await actor.adjustTithe(tithe, vitiation.name, { silent: true });
  const newTithe = actor.type === "blackbird" ? actor.system.tithe : oldTithe;
  const focus = Number(input.focus) || 0;
  const fixed = [];
  if (focus) fixed.push({ label: `Focus ${focus}`, value: focus * 10 });
  const tithePenalty = Math.floor(newTithe / 10) * 10;
  if (tithePenalty) fixed.push({ label: `Tithe ${newTithe}`, value: -tithePenalty });
  if (Number(input.prior)) fixed.push({ label: `Vitiation #${Number(input.prior) + 1} this Turn`, value: -10 * Number(input.prior) });
  if (input.gagged) fixed.push({ label: "Gagged", value: -10 });
  const odicCount = focus + Math.floor(newTithe / 10);
  let odicRoll = null;
  if (odicCount > 0) odicRoll = await new Roll(`${odicCount}d6`).evaluate();
  const sixes = odicRoll ? odicRoll.dice[0].results.filter(r => r.result === 6).length : 0;
  const levelText = vitiation.system.levels?.[power] ?? "";
  const extra = ev => `<div class="bb-notes">
      <p><strong>${OUTSIDER_STATIONS[power]}</strong> Power Level${outsider ? ` via ${esc(outsider.name)}` : ""}. Tithe +${newTithe - oldTithe} (now ${newTithe}).</p>
      ${vitiation.system.distance ? `<p>Distance: ${esc(vitiation.system.distance)} · Duration: ${esc(vitiation.system.duration)}</p>` : ""}
      ${levelText ? richHTML(levelText) : ""}
      <p class="bb-odic ${sixes ? "manifest" : ""}">Odic dice (${odicCount}): ${odicRoll ? odicRoll.dice[0].results.map(r => `<span class="${r.result === 6 ? "six" : ""}">${r.result}</span>`).join(" ") : "none"}${sixes ? ` — <strong>Odic Manifestation! (${sixes} × 6)</strong>` : ""}</p>
      ${!ev.success && ev.critical ? "<p>Critical Failure: this Vitiation cannot be used again until the sun sets and rises (p.260).</p>" : ""}
    </div>`;
  const result = await executeSkillTest(actor, "odweft", input, { magic: true, fixedModifiers: fixed, title: vitiation.name, subtitle: `Vitiation · ${esc(vitiation.system.category)}`, extra, kind: "vitiation" });
  await actor.bumpTurnCount("cast");
  if (odicRoll && game.modules.get("dice-so-nice")?.active) game.dice3d?.showForRoll(odicRoll, game.user, true);
  return result;
}

/* ------------------------------------------------------------------ */
/*  The Pythonic Liturgy (p.258–260; Gathering Outsiders 6.9.2025)     */
/* ------------------------------------------------------------------ */

const LITURGY_CHECKS = [
  ["private", "An extremely private place", 10], ["skyclad", "The theurge is skyclad", 10], ["advocateSkyclad", "The advocate is also skyclad", 10],
  ["trappings", "Special trappings particular to the Outsider", 10], ["introduced", "Introduced or assisted by an Outsider of its Court", 10],
  ["trueName", "Knowing its True Name", 30], ["vestige", "Owning a vestige it left behind", 10],
  ["allyPact", "Pacted to an ally of its Court", 10], ["enemyPact", "Pacted to an enemy of its Court", -10],
  ["pactedElsewhere", "It is pacted to another theurge", -30], ["makeshift", "Makeshift or at-hand reagents", -20],
  ["noPatron", "No patron would provide reagents", -10]
];
const LITURGY_SELECTS = {
  goal: { label: "Seeking", options: [["0", "Rapport / introduction (±0)"], ["-10", "Communion (−10)"], ["-30", "a Pact (−30)"]] },
  ritual: { label: "Time performing the ritual", options: [["-10", "1 hour (−10)"], ["10", "10 hours (+10)"], ["20", "100 hours (+20)"]] },
  prep: { label: "Time preparing", options: [["-10", "1 hour (−10)"], ["10", "10 hours (+10)"], ["20", "100 hours (+20)"]] },
  sacrifice: { label: "Sacrifice", options: [["0", "None"], ["10", "An animal as large as a calf (+10)"], ["20", "A human (+20)"]] },
  patron: { label: "Patron provides reagents", options: [["0", "No"], ["10", "Patronage 1–3 (+10)"], ["20", "Patronage 4–6 (+20)"], ["30", "Patronage 7+ (+30)"]] },
  place: { label: "The place", options: [["0", "Ordinary"], ["10", "Thin veil / bloom of Od (+10)"], ["20", "Thinner (+20)"], ["30", "Thinnest (+30)"], ["-10", "Walled off from the Od (−10)"], ["-20", "More walled off (−20)"], ["-30", "Sealed from the Od (−30)"]] }
};

/** Perform the Pythonic Liturgy to summon an Outsider the actor knows. */
export async function pythonicLiturgy(actor, outsider) {
  const sys = actor.system;
  const odweft = sys.skills.odweft;
  if (actor.items.some(i => i.type === "talent" && /^Sigil of /i.test(i.name))) {
    return ui.notifications.warn(`${actor.name} bears a Sigil and may never perform the Pythonic Liturgy.`);
  }
  const theurge = actor.type !== "blackbird" || Object.values(sys.paths ?? {}).includes("or");
  const knowledge = outsider.system.knowledge || "apprehension";
  const known = OUTSIDER_KNOWLEDGE[knowledge];
  const station = outsider.system.station;
  if (!theurge && knowledge !== "apprehension" && knowledge !== "erudition") {
    return ui.notifications.warn(`Only a theurge may attempt the Liturgy at ${known.label}. ${actor.name} needs a document on ${outsider.name} (Apprehension).`);
  }
  const sel = (name, cfg) => `<div class="form-group"><label>${cfg.label}</label><select name="${name}">${cfg.options.map(([v, l], i) => `<option value="${v}" ${(name === "goal" ? { rapport: "-10", communion: "-30" }[outsider.system.agreement] === v : i === 0) ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
  const extraFields = `<fieldset class="bb-fieldset bb-liturgy"><legend>The Liturgy — ${esc(outsider.name)}</legend>
    ${Object.entries(LITURGY_SELECTS).map(([k, c]) => sel(k, c)).join("")}
    <div class="form-group"><label>People present with no tie to the Od</label><input type="number" name="mundane" value="0" min="0" max="20"></div>
    <div class="bb-check-grid">${LITURGY_CHECKS.map(([k, l, v]) => `<label class="checkbox"><input type="checkbox" name="${k}"> ${l} (${signed(v)})</label>`).join("")}</div>
  </fieldset>`;
  const notes = [`${known.label}: ${known.hint}`];
  if (!theurge) notes.push("Untrained Liturgy: −60, Flip to Fail, any failure is Critical");
  const input = await testDialog({ title: `Pythonic Liturgy — ${outsider.name}`, actor, base: odweft.base, magic: true, extraFields, notes,
    flip: knowledge === "rumor" || !theurge ? -1 : 0 });
  if (!input) return;
  const fixed = [];
  if (known.mod) fixed.push({ label: `Knowledge: ${known.label}`, value: known.mod });
  if (!theurge) fixed.push({ label: "Untrained Liturgy", value: -60 });
  fixed.push({ label: `Contacting ${OUTSIDER_STATIONS[station] === "Imp" ? "an" : "a"} ${OUTSIDER_STATIONS[station]}`, value: { imp: -10, villein: -20, lord: -30 }[station] ?? -10 });
  if (outsider.system.agreement === "rapport") fixed.push({ label: "Has Rapport with it", value: 10 });
  if (outsider.system.agreement === "communion" || outsider.system.agreement === "pact") fixed.push({ label: "Has Communion with it", value: 20 });
  for (const [k, cfg] of Object.entries(LITURGY_SELECTS)) {
    const v = Number(input[k]) || 0;
    if (v) fixed.push({ label: `${cfg.label}: ${cfg.options.find(o => o[0] === String(input[k]))?.[1] ?? v}`, value: v });
  }
  if (Number(input.mundane)) fixed.push({ label: `${input.mundane} present without a tie to the Od`, value: -10 * Number(input.mundane) });
  for (const [k, l, v] of LITURGY_CHECKS) if (input[k]) fixed.push({ label: l, value: v });
  let flip = Number(input.flip) || 0;
  if ((knowledge === "rumor" || !theurge) && flip !== -1) flip = flip === 1 ? 2 : -1;
  const failCritical = knowledge === "rumor" || !theurge;
  const barred = (knowledge === "rumor" && station !== "imp") || (knowledge === "averment" && station === "lord");
  const extra = ev => {
    const lines = [];
    if (!ev.success && (ev.critical || failCritical)) lines.push("<p><strong>Critical Failure:</strong> something horrible answers — an unwanted Outsider or a vicissitude of the Od spills out (p.259).</p>");
    else if (!ev.success) lines.push("<p>A mistake in the work: the Outsider does not appear. The process must begin again.</p>");
    if (ev.success) {
      lines.push(`<p><strong>${esc(outsider.name)} manifests.</strong> The Fateweaver secretly rolls Spite. Anyone present sees it; the uninitiated may suffer Peril.</p>`);
      if (knowledge === "erudition") lines.push("<p>Erudition: Spite is reduced by 1.</p>");
    }
    return `<div class="bb-notes">${lines.join("")}</div>`;
  };
  const result = await executeSkillTest(actor, "odweft", { ...input, flip }, { magic: true, fixedModifiers: fixed, title: "The Pythonic Liturgy",
    subtitle: `${esc(outsider.name)} · ${OUTSIDER_STATIONS[station]}`, extra, kind: "liturgy" });
  if (barred) await ChatMessage.create({ content: `<div class="bb-card"><p><strong>Fateweaver only:</strong> at ${known.label}, ${esc(outsider.name)} (${OUTSIDER_STATIONS[station]}) cannot be reached. Whatever the roll, the Liturgy fails, and ${esc(actor.name)} does not know why.</p></div>`,
    whisper: game.users.filter(u => u.isGM).map(u => u.id) });
  // A successful summoning teaches the Outsider at least to Apprehension.
  if (result?.evaluation?.success && !barred && (knowledge === "rumor" || knowledge === "averment") && outsider.isOwner) {
    await outsider.update({ "system.knowledge": "apprehension" });
  }
  return result;
}

export async function castSpell(actor, spell) {
  if (!(await actor.spendAP(1, spell.name))) return;
  const fixed = [];
  const prior = actor.getTurnCount("cast");
  if (prior) fixed.push({ label: `Spell #${prior + 1} this Turn`, value: -10 * prior });
  // The Wortcunning test takes −10 for every 10 Tithe the caster has (p.289).
  if (actor.system.tithePenalty) fixed.push({ label: `Tithe ${actor.system.tithe}`, value: -actor.system.tithePenalty });
  const r = await rollSkill(actor, "wortcunning", {
    difficulty: spell.system.difficulty || "standard", title: spell.name, subtitle: "Wortcunning Spell", kind: "spell", fixedModifiers: fixed,
    extra: () => spell.system.distance ? `<div class="bb-notes"><p>Distance: ${esc(spell.system.distance)} · Duration: ${esc(spell.system.duration)}</p></div>` : ""
  });
  await actor.bumpTurnCount("cast");
  return r;
}

/* ------------------------------------------------------------------ */
/*  Chat card listeners                                                */
/* ------------------------------------------------------------------ */

function controlledOrTargetedActors(message) {
  const ids = message?.flags?.[SYSTEM_ID]?.damage?.targets ?? message?.flags?.[SYSTEM_ID]?.test?.targets ?? [];
  const targeted = Array.from(game.user.targets).map(t => t.actor).filter(Boolean);
  if (targeted.length) return targeted;
  const controlled = canvas.tokens?.controlled.map(t => t.actor).filter(Boolean) ?? [];
  if (controlled.length) return controlled;
  return ids.map(uuid => fromUuidSync(uuid)?.actor).filter(Boolean);
}

export function registerChatListeners() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    html.querySelectorAll("[data-bb-action]").forEach(btn => {
      btn.addEventListener("click", ev => onChatAction(ev, message));
    });
    addDiceDetail(message, html);
  });
}

/** Click a result on a Blackbirds card to see every die behind it. */
async function addDiceDetail(message, html) {
  const card = html.querySelector(".bb-card");
  if (!card || !message.rolls?.length || !message.isContentVisible || card.querySelector(".bb-dice-detail")) return;
  const tips = await Promise.all(message.rolls.map(r => r.getTooltip().catch(() => "")));
  const detail = document.createElement("div");
  detail.className = "bb-dice-detail";
  detail.hidden = true;
  detail.innerHTML = message.rolls.map((r, i) => `<div class="bb-dice-roll"><div class="bb-dice-formula">${esc(r.formula)} = <strong>${r.total}</strong></div>${tips[i]}</div>`).join("");
  const anchor = card.querySelector(".bb-card-buttons") ?? null;
  card.insertBefore(detail, anchor);
  const toggle = ev => {
    ev.preventDefault();
    detail.hidden = !detail.hidden;
    card.classList.toggle("bb-dice-open", !detail.hidden);
  };
  const targets = card.querySelectorAll(".bb-die, .bb-damage-total, .bb-roll-total, .bb-cm-roll-total, .bb-dice-toggle");
  targets.forEach(t => {
    t.classList.add("bb-dice-clickable");
    t.dataset.tooltip ??= "Click to see the dice";
    t.addEventListener("click", toggle);
  });
  if (!targets.length) {
    const header = card.querySelector("header");
    const link = document.createElement("a");
    link.className = "bb-dice-toggle bb-dice-clickable";
    link.dataset.tooltip = "See the dice";
    link.innerHTML = `<i class="fa-solid fa-dice"></i>`;
    link.addEventListener("click", toggle);
    (header ?? card).append(link);
  }
}

async function onChatAction(event, message) {
  event.preventDefault();
  const btn = event.currentTarget;
  const action = btn.dataset.bbAction;
  const speakerActor = ChatMessage.getSpeakerActor(message.speaker);
  switch (action) {
    case "damage": {
      if (!speakerActor?.isOwner && !game.user.isGM) return ui.notifications.warn("Only the attacker's owner can roll Damage.");
      return rollDamage(message);
    }
    case "applyDamage": {
      const dmg = message.flags[SYSTEM_ID].damage;
      const actors = controlledOrTargetedActors(message);
      if (!actors.length) return ui.notifications.warn("Target or select the tokens that take the Damage.");
      for (const a of actors) {
        if (!a.isOwner && !game.user.isGM) { ui.notifications.warn(`You do not own ${a.name}.`); continue; }
        const levelsBefore = a.system.damage.value;
        await applyDamage(a, dmg.total, { piercing: dmg.piercing, vicious: dmg.vicious, source: dmg.weaponName, critical: !!dmg.critical });
        if (rule15("tokens") && dmg.critical && dmg.edge && a.system.damage.value > levelsBefore && a.system.damage.value < 6) {
          const kind = dmg.edge === "edged" ? "bleeding" : "shattering";
          if (await addToken(a, kind)) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: a }), content: `<div class="bb-card bb-applied"><div class="bb-notes"><p>${esc(a.name)} gains a <strong>${kind === "bleeding" ? "Bleeding" : "Shattering"}</strong> token (${kind === "bleeding" ? "−10 to Parry and Dodge" : "−10 to attacks"} per token).</p></div></div>` });
        }
      }
      return;
    }
    case "shatterReroll": {
      const dmg = message.flags[SYSTEM_ID].damage;
      const attacker = dmg.actorUuid ? await fromUuid(dmg.actorUuid) : speakerActor;
      if (!attacker || !(await spendToken(attacker, "shattering"))) return ui.notifications.warn("No Shattering token left to spend.");
      const roll = await new Roll(dmg.formula, attacker.getRollData()).evaluate();
      const total = Math.min(roll.total, dmg.total);
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: attacker }), flavor: `Shattering: Damage rerolled (${roll.total}); the lower, <strong>${total}</strong>, stands.` });
      await message.update({ [`flags.${SYSTEM_ID}.damage.total`]: total, content: message.content.replace(/<div class="bb-damage-total">\d+<\/div>/, `<div class="bb-damage-total">${total}</div>`) });
      return;
    }
    case "defend": {
      const actors = (canvas.tokens?.controlled.map(t => t.actor) ?? []).filter(a => a?.isOwner);
      const fallback = game.user.character && !actors.length ? [game.user.character] : [];
      const list = actors.length ? actors : fallback;
      if (!list.length) return ui.notifications.warn("Select the token that defends.");
      for (const a of list) await defend(a, btn.dataset.skill, message);
      return;
    }
    case "fortuneReroll": return fortuneReroll(message);
    case "fortuneExplode": return fortuneExplode(message);
    case "perilFromResolve": {
      if (!speakerActor) return;
      const outcome = message.flags[SYSTEM_ID].evaluation.outcome;
      const formula = outcome === "sublimeFailure" ? "3d10+3" : outcome === "criticalFailure" ? "2d10+2" : "1d10+1";
      const roll = await new Roll(formula).evaluate();
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: speakerActor }), flavor: "Peril from a failed Resolve test" });
      return applyPeril(speakerActor, roll.total, { source: "Resolve" });
    }
    case "rollInjury": {
      const actor = await fromUuid(btn.dataset.actor);
      return rollInjury(actor, btn.dataset.severity);
    }
    case "spendFate": {
      const actor = await fromUuid(btn.dataset.actor);
      if (!actor?.isOwner) return;
      const { spendFate } = await import("./fate.mjs?v=0.6.4");
      return spendFate(actor, "to avoid being Slain!");
    }
    case "hideOfTitans": {
      const actor = await fromUuid(btn.dataset.actor);
      if (!actor?.isOwner) return;
      if (btn.disabled) return;
      if (!(await spendFortune("fortune", "The Hide of Titans"))) return;
      btn.disabled = true;
      const r = await rollSkill(actor, "toughness", { title: "The Hide of Titans", subtitle: "Resist Damage and Injury", kind: "hideOfTitans" });
      if (!r?.evaluation?.success) return;
      const before = Number(btn.dataset.before) || 0;
      const ids = (btn.dataset.injuries || "").split(",").filter(id => actor.items.has(id));
      await actor.update({ "system.damage.value": before });
      if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
      if (before < 6 && actor.statuses?.has("dead")) await actor.toggleStatusEffect("dead", { active: false });
      return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="bb-card bb-applied"><div class="bb-notes"><p><strong>The Hide of Titans:</strong> ${esc(actor.name)} takes neither the Damage nor the Injury of that blow.</p></div></div>` });
    }
    case "deathAffliction": {
      const actor = await fromUuid(btn.dataset.actor);
      if (!actor?.isOwner) return;
      return takeDeathAffliction(actor);
    }
    case "exhaustedAffliction":
    case "permanentScar": {
      const actor = await fromUuid(btn.dataset.actor);
      if (!actor?.isOwner) return;
      const { recordAffliction, takePermanentScar } = await import("./peril.mjs?v=0.6.4");
      return action === "permanentScar" ? takePermanentScar(actor) : recordAffliction(actor);
    }
  }
}

/** Which Death Affliction list an ancestry draws from. */
function deathAfflictionGroup(actor) {
  const a = String(actor.system.ancestry ?? "").toLowerCase();
  if (a.startsWith("aes")) return "Aes";
  if (a.startsWith("daimn")) return "Daimn";
  if (a.startsWith("nephilim")) return "Nephilim";
  return "Mortal";
}

/**
 * Death Afflictions (Codex): instead of dying, the Blackbird takes one on. It fills their highest Technique slot,
 * they can never again gain Fate and they gain Sealed Fate. They return at Level 5 of the Damage Condition Track.
 */
export async function takeDeathAffliction(actor) {
  const pack = game.packs.get(`${SYSTEM_ID}.techniques`);
  if (!pack) return ui.notifications.warn("The Techniques compendium is missing.");
  const group = deathAfflictionGroup(actor);
  const docs = (await pack.getDocuments({ type: "technique" }))
    .filter(d => d.folder?.name === group && d.folder?.folder?.name === "Death Afflictions");
  if (!docs.length) return ui.notifications.warn(`No ${group} Death Afflictions found in the compendium.`);
  const choice = await DialogV2.wait({
    window: { resizable: true, title: `Death Affliction — ${actor.name}`, icon: "ra ra-skull" }, classes: ["blackbirds", "bb-roll-dialog"], position: { width: 480 },
    content: `<div class="bb-dialog"><p>${esc(actor.name)} does not die. Choose a ${group} Death Affliction. It fills the highest-Tier Technique slot; they can never again gain Fate and gain Sealed Fate.</p>
      <div class="form-group"><label>Affliction</label><select name="id">${docs.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></div></div>`,
    buttons: [{ action: "ok", label: "Take it on", icon: "ra ra-skull", default: true, callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object.id }, { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  const doc = docs.find(d => d.id === choice);
  if (!doc) return;
  const data = doc.toObject();
  delete data._id;
  data.system.slotted = true;
  data._stats = { ...(data._stats ?? {}), compendiumSource: doc.uuid };
  await actor.createEmbeddedDocuments("Item", [data]);
  await actor.update({ "system.damage.value": 5, "system.fate.has": false, "system.fate.sealed": true });
  if (actor.statuses?.has("dead")) await actor.toggleStatusEffect("dead", { active: false });
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="bb-card bb-applied"><header><h3>${esc(actor.name)} — ${esc(doc.name)}</h3></header><div class="bb-notes"><p>Death would not have them. ${esc(actor.name)} rises at Level 5, bearing a Death Affliction. Their Fate is Sealed.</p></div></div>` });
}

/** Reroll a non-critical test by spending Fortune (players) or Misfortune (GM) (p.26). */
async function fortuneReroll(message) {
  const f = message.flags?.[SYSTEM_ID];
  if (!f?.test || f.evaluation?.critical) return;
  // Each card is rerolled once; the new card can be rerolled again, until a Critical or Supreme result stands.
  if (f.rerolled) return ui.notifications.warn("This result has already been rerolled — reroll the newest card instead.");
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  const isGM = game.user.isGM;
  if (!isGM && !actor?.isOwner) return;
  const ok = await spendFortune(isGM ? "misfortune" : "fortune", `reroll ${f.test.title}`);
  if (!ok) return;
  const total = f.test.total;
  const skillKey = f.test.skill;
  const bonus = skillKey ? actor.system.bonuses[SKILLS[skillKey].attribute] : 0;
  const evaluation = await performTest({ actor, total, bonus, flip: f.test.flip ?? 0, incapacitated: actor?.system.incapacitated });
  if (message.canUserModify(game.user, "update")) {
    await message.update({
      [`flags.${SYSTEM_ID}.rerolled`]: true,
      content: message.content.replace(/<button type="button" data-bb-action="fortuneReroll">[\s\S]*?<\/button>/, `<span class="bb-rerolled"><i class="ra ra-gold-bar"></i> Rerolled</span>`)
    });
  }
  const count = (f.test.rerolls ?? 0) + 1;
  const buttons = [];
  if (f.test.kind === "attack" && evaluation.success) {
    buttons.push(`<button type="button" data-bb-action="defend" data-skill="coordination"><i class="ra ra-player-dodge"></i> Dodge</button>`,
      `<button type="button" data-bb-action="defend" data-skill="melee"><i class="ra ra-shield"></i> Parry</button>`,
      `<button type="button" data-bb-action="damage"><i class="ra ra-droplet"></i> Roll Damage</button>`);
  }
  return postTestCard({
    actor, evaluation, total, title: `${f.test.title.replace(/ \(reroll( ×\d+)?\)$/, "")} (reroll${count > 1 ? ` ×${count}` : ""})`,
    subtitle: isGM ? "Misfortune spent" : "Fortune spent", buttons,
    flags: { ...f.test, rerolls: count }
  });
}

/* ------------------------------------------------------------------ */
/*  Injuries                                                           */
/* ------------------------------------------------------------------ */

export async function rollInjury(actor, severity) {
  const daimn = actor?.system?.ancestry?.toLowerCase?.().includes("daimn");
  const roll = await new Roll("1d6").evaluate();
  const pack = game.packs.get(`${SYSTEM_ID}.injuries`);
  let item = null;
  if (pack) {
    const docs = await pack.getDocuments();
    item = docs.find(d => d.system.severity === severity && d.system.roll === roll.total && !!d.system.daimn === !!daimn)
      ?? docs.find(d => d.system.severity === severity && d.system.roll === roll.total);
  }
  const name = item?.name ?? `${severity} Injury (${roll.total})`;
  if (item && actor?.isOwner) await actor.createEmbeddedDocuments("Item", [item.toObject()]);
  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="bb-card bb-injury"><header><h3>${esc(severity[0].toUpperCase() + severity.slice(1))} Injury — ${esc(name)}</h3></header>${item ? `<div class="bb-notes">${item.system.description}</div>` : "<p>No Injury compendium found; consult the Injury charts (p.180–189).</p>"}</div>`
  });
}
