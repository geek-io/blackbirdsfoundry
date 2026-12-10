import { SYSTEM_ID } from "./config.mjs?v=0.6.3";

const { DialogV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const card = (title, body, cls = "") => `<div class="bb-card ${cls}"><header><h3>${esc(title)}</h3></header><div class="bb-notes">${body}</div></div>`;

/** Spend the Fate amulet (p.28–29). */
export async function spendFate(actor, reason = "") {
  const fate = actor.system.fate;
  if (fate.sealed) return ui.notifications.warn(`${actor.name}'s Fate is sealed.`);
  if (!fate.has) return ui.notifications.warn(`${actor.name} holds no Fate.`);
  if (fate.spent) return ui.notifications.warn(`${actor.name} has already spent their Fate.`);
  const ok = await DialogV2.confirm({
    window: { resizable: true, title: "Spend Fate" }, classes: ["blackbirds"],
    content: `<p>Turn ${esc(actor.name)}'s Fate amulet to tails${reason ? ` ${esc(reason)}` : ""}? Fate rewrites what has just happened, and is not easily Reclaimed.</p>`
  });
  if (!ok) return;
  const update = { "system.fate.spent": true, "system.fate.weavingsSpent": 0 };
  if (actor.system.damage.value >= 6 && /slain/i.test(reason)) update["system.damage.value"] = 5;
  await actor.update(update);
  if (update["system.damage.value"] !== undefined) await actor.toggleStatusEffect("dead", { active: false });
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: card("Fate is spent", `<p>${esc(actor.name)} was not fated to fall here${reason ? ` — ${esc(reason)}` : ""}. The amulet turns to tails.</p>`, "bb-fate") });
}

/** At the end of a Weaving, flip once, then twice, then thrice (max 3) to Reclaim Fate (p.29). */
export async function reclaimFate(actor) {
  const fate = actor.system.fate;
  if (!fate.spent) return ui.notifications.info(`${actor.name}'s Fate is not spent.`);
  const flips = Math.min(3, fate.weavingsSpent + 1);
  const roll = await new Roll(`${flips}d2`).evaluate();
  const results = roll.dice[0].results.map(r => (r.result === 1 ? "heads" : "tails"));
  const reclaimed = results.includes("heads");
  await actor.update({ "system.fate.spent": !reclaimed, "system.fate.weavingsSpent": reclaimed ? 0 : fate.weavingsSpent + 1 });
  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: card("Reclaiming Fate", `<p>${flips} flip${flips > 1 ? "s" : ""}: ${results.join(", ")}.</p><p>${reclaimed ? "<strong>Fate is Reclaimed.</strong> The amulet begins the next Weaving heads up." : "Fate remains spent."}</p>`, "bb-fate")
  });
}

/** Resolve Harmonious and Discordant Resonance at the end of a Weaving (p.88). */
export async function resolveResonance(actor) {
  const a = actor.system.alignment;
  let h = a.resonanceHarmony;
  let d = a.resonanceDiscord;
  if (!h && !d) return ui.notifications.info("No Resonance to resolve.");
  const lines = [];
  // Step 1: cancel opposing Resonance.
  let side = h >= d ? "harmony" : "discord";
  let value = Math.abs(h - d);
  if (h && d) lines.push(`Harmonious ${h} and Discordant ${d} cancel to ${value} ${side === "harmony" ? "Harmonious" : "Discordant"}.`);
  let steps = 0;
  // Step 2: tens move the track at once.
  if (value >= 10) {
    steps += Math.floor(value / 10);
    lines.push(`${Math.floor(value / 10)} step(s) for every full 10 Resonance.`);
    value = value % 10;
  }
  // Step 3: roll against what remains.
  let rollHtml = "";
  let roll = null;
  if (value > 0) {
    roll = await new Roll("1d10").evaluate();
    if (roll.total >= value) { steps += 1; rollHtml = `<p>1d10 = ${roll.total} ≥ ${value}: the track moves 1 step.</p>`; }
    else rollHtml = `<p>1d10 = ${roll.total} &lt; ${value}: the Resonance fades without moving the track.</p>`;
  }
  const field = side === "harmony" ? "harmony" : "discord";
  const before = a[field];
  const after = Math.min(10, before + steps);
  const revelations = [3, 5, 7, 10].filter(v => before < v && after >= v);
  await actor.update({ [`system.alignment.${field}`]: after, "system.alignment.resonanceHarmony": 0, "system.alignment.resonanceDiscord": 0 });
  const body = `${lines.map(l => `<p>${l}</p>`).join("")}${rollHtml}<p>${side === "harmony" ? "Harmony" : "Discord"} ${before} → <strong>${after}</strong>.</p>${revelations.length ? `<p class="bb-revelation">Revelation at ${revelations.join(", ")} ${side === "harmony" ? "Harmony" : "Discord"} — tell the Fateweaver (p.89).</p>` : ""}`;
  const data = { speaker: ChatMessage.getSpeaker({ actor }), content: card(`Resonance — ${a.name || "Alignment"}`, body, "bb-resonance") };
  if (roll) data.rolls = [roll];
  return ChatMessage.create(data);
}

/** A Rekindling: sleep, recover, Rekindle Techniques (p.191–192). */
export async function rekindle(actor) {
  const sys = actor.system;
  const blocked = actor.statuses.has("bleeding") || actor.statuses.has("infected");
  const choice = await DialogV2.wait({
    window: { resizable: true, title: `Rekindling — ${actor.name}` }, classes: ["blackbirds", "bb-roll-dialog"],
    content: `<div class="bb-dialog"><p>At least 8 hours of respite, with 6 hours of uninterrupted sleep.</p>
      ${blocked ? "<p class=\"bb-warning\">Bleeding or Infected: no levels of Damage or Peril are restored.</p>" : ""}
      <p>Extinguished Techniques Rekindle and Talents and Techniques may be reslotted.</p></div>`,
    buttons: [
      { action: "safe", label: "Safe sleep", icon: "ra ra-fire", default: true },
      { action: "unsafe", label: "Unsafe sleep", icon: "ra ra-moon-sun" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!choice || choice === "cancel") return;
  const safe = choice === "safe";
  const update = { "system.ap.value": sys.ap.max };
  let peril = sys.peril.value, damage = sys.damage.value;
  if (!blocked) {
    peril = safe ? 0 : Math.max(0, peril - 1);
    damage = damage >= 6 ? damage : Math.max(0, damage - (safe ? 2 : 1));
    update["system.peril.value"] = peril;
    update["system.damage.value"] = damage;
  }
  await actor.update(update);
  const extinguished = actor.items.filter(i => i.type === "technique" && i.system.extinguished);
  if (extinguished.length) await actor.updateEmbeddedDocuments("Item", extinguished.map(i => ({ _id: i.id, "system.extinguished": false })));
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: card("Rekindling", `<p>${esc(actor.name)} sleeps ${safe ? "in safety" : "uneasily, somewhere unsafe"}.</p>
      <p>Peril: ${sys.peril.value} → ${peril} · Damage: ${sys.damage.value} → ${damage}</p>
      ${extinguished.length ? `<p>Rekindled: ${extinguished.map(i => esc(i.name)).join(", ")}.</p>` : ""}
      <p>Injuries need treatment and time (p.192–196); Heal tests and Bind Wounds are separate.</p>`, "bb-rekindle")
  });
}
