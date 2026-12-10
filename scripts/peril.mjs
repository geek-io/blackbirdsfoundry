import { SYSTEM_ID, reforgedPeril, perilMax } from "./config.mjs?v=0.6.4";

/**
 * Optional rule: the Zweihänder Reforged Peril Condition Track.
 * Fine → Imperiled → −5% → −10% → −15% → Exhausted! (−20%) to Skill Tests, in place of ignored Skill Ranks.
 * On first reaching Exhausted! the Blackbird suffers an Affliction. With 4 or more Afflictions and Injuries
 * whose duration is not up, they are Slain! unless they take a permanent Scar.
 */

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const { DialogV2 } = foundry.applications.api;

export function registerPerilSettings() {
  game.settings.register(SYSTEM_ID, "reforgedPeril", {
    name: "Zweihänder Reforged: Peril Condition Track",
    hint: "Peril gives −5%, −10%, −15% and −20% to Skill Tests instead of ignoring Skill Ranks. The track ends at Exhausted! (−20%), which no longer incapacitates: on first reaching it an Affliction is suffered, and with 4 or more Afflictions and Injuries the Blackbird is Slain! unless they take a permanent Scar.",
    scope: "world", config: true, type: Boolean, default: false, requiresReload: true
  });
}

/** Afflictions and Injuries the actor suffers. */
export function afflictionCount(actor) {
  return actor.items.filter(i => i.type === "injury" || (i.type === "technique" && i.system.kind === "affliction")).length;
}

export function registerPerilHooks() {
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (foundry.utils.hasProperty(changes, "system.peril.value")) options.bbPerilBefore = actor.system.peril.value;
  });
  Hooks.on("updateActor", (actor, changes, options, userId) => {
    if (userId !== game.user.id || !reforgedPeril()) return;
    if (!foundry.utils.hasProperty(changes, "system.peril.value")) return;
    const max = perilMax();
    const before = options.bbPerilBefore ?? 0;
    if (before < max && actor.system.peril.value >= max) exhaustedCard(actor);
  });
}

/** The card posted when an actor first reaches Exhausted!. */
export function exhaustedCard(actor) {
  const count = afflictionCount(actor);
  const lines = [
    `${esc(actor.name)} is <strong>Exhausted!</strong> −20% to Skill Tests.`,
    `On first reaching this state they suffer an <strong>Affliction</strong>.`,
    `Afflictions and Injuries now: <strong>${count}</strong>${count + 1 >= 4 ? ` — with this Affliction, 4 or more: unless the duration of some is up, ${esc(actor.name)} is <strong>Slain!</strong> unless they take a permanent Scar (Chapter 8: Healing & Hazards).` : "."}`
  ];
  const buttons = [
    `<button type="button" data-bb-action="exhaustedAffliction" data-actor="${actor.uuid}"><i class="ra ra-broken-bone"></i> Record the Affliction</button>`,
    `<button type="button" data-bb-action="permanentScar" data-actor="${actor.uuid}"><i class="ra ra-player-pain"></i> Take a permanent Scar</button>`
  ];
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="bb-card bb-applied peril"><header><h3>${esc(actor.name)} — Exhausted!</h3></header><div class="bb-notes">${lines.map(l => `<p>${l}</p>`).join("")}</div><div class="bb-card-buttons">${buttons.join("")}</div></div>`
  });
}

async function namedEntry({ title, icon, label, placeholder, hint }) {
  return DialogV2.wait({
    window: { resizable: true, title, icon }, classes: ["blackbirds", "bb-roll-dialog"], position: { width: 440 },
    content: `<div class="bb-dialog">
      <div class="form-group"><label>${label}</label><input type="text" name="name" placeholder="${esc(placeholder)}" autofocus></div>
      <div class="form-group stacked"><label>Effect and duration</label><textarea name="text" rows="4"></textarea></div>
      ${hint ? `<p class="hint">${hint}</p>` : ""}</div>`,
    buttons: [{ action: "ok", label: "Record", default: true, callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object }],
    rejectClose: false
  });
}

/** Record an Affliction on the actor, as an Affliction Technique so it is counted. */
export async function recordAffliction(actor) {
  const input = await namedEntry({
    title: `Affliction — ${actor.name}`, icon: "ra ra-broken-bone", label: "Affliction", placeholder: "Exhaustion",
    hint: "Recorded among the Techniques as an Affliction, so it counts toward the 4 Afflictions and Injuries. Delete it when its duration is up."
  });
  if (!input) return;
  const name = String(input.name || "").trim() || "Exhaustion";
  await actor.createEmbeddedDocuments("Item", [{
    name: `Affliction: ${name}`, type: "technique", img: `systems/${SYSTEM_ID}/assets/icons/gi/broken-bone.svg`,
    system: { kind: "affliction", tier: 1, cost: 0, description: input.text ? `<p>${esc(input.text).replace(/\n/g, "<br>")}</p>` : "<p>Suffered on reaching Exhausted! on the Peril Condition Track.</p>", source: "Zweihänder Reforged: Peril" }
  }], { bbNoKit: true });
  return actor.sheet?.render(false);
}

/** Take a permanent Scar instead of being Slain!: recorded as a Bane. */
export async function takePermanentScar(actor) {
  const input = await namedEntry({
    title: `Permanent Scar — ${actor.name}`, icon: "ra ra-player-pain", label: "Scar", placeholder: "A ragged scar",
    hint: "Recorded as a Bane. The Blackbird is not Slain!"
  });
  if (!input) return;
  const name = String(input.name || "").trim() || "Permanent Scar";
  await actor.createEmbeddedDocuments("Item", [{
    name: `Scar: ${name}`, type: "bane", img: `systems/${SYSTEM_ID}/assets/icons/gi/large-wound.svg`,
    system: { description: input.text ? `<p>${esc(input.text).replace(/\n/g, "<br>")}</p>` : "<p>A permanent Scar, taken instead of being Slain! (Chapter 8: Healing &amp; Hazards).</p>", source: "Zweihänder Reforged: Peril" }
  }]);
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="bb-card bb-applied"><div class="bb-notes"><p>${esc(actor.name)} is not Slain! and bears a permanent Scar: <strong>${esc(name)}</strong>.</p></div></div>` });
  return actor.sheet?.render(false);
}
