import { SYSTEM_ID } from "./config.mjs?v=0.6.1";

/**
 * Initiative Ladder (p.164–165): 1d10 + Initiative, ties broken by [PB].
 * A fresh Initiative roll is made at the top of every Round.
 */
export class BlackbirdsCombat extends Combat {
  /** @override */
  async nextRound() {
    const result = await super.nextRound();
    if (game.settings.get(SYSTEM_ID, "rerollInitiative") && game.user.isGM) {
      const ids = this.combatants.filter(c => !c.isDefeated && c.actor).map(c => c.id);
      if (ids.length) {
        await this.rollInitiative(ids, { updateTurn: false, messageOptions: { flavor: `Initiative — Round ${this.round}` } });
        await this.update({ turn: 0 });
        await this.combatant?.actor?.resetTurn?.();
      }
    }
    return result;
  }
}

export function registerCombatHooks() {
  // Opening Round: everyone begins with their full complement of AP.
  Hooks.on("combatStart", async combat => {
    if (!game.user.isGM) return;
    for (const c of combat.combatants) {
      const actor = c.actor;
      if (!actor) continue;
      await actor.update({ "system.ap.value": actor.system.ap.max, [`flags.${SYSTEM_ID}.-=turn`]: null });
    }
  });

  // Joining the tracker: arrive with full AP and no attacks or casts counted yet.
  Hooks.on("createCombatant", async combatant => {
    if (!game.user.isActiveGM || !combatant.actor) return;
    const actor = combatant.actor;
    await actor.update({ "system.ap.value": actor.system.ap.max, [`flags.${SYSTEM_ID}.-=turn`]: null });
  });

  // Leaving combat: clear the per-Turn counters so the next fight starts clean.
  Hooks.on("deleteCombat", async combat => {
    if (!game.user.isActiveGM) return;
    for (const c of combat.combatants) {
      if (c.actor?.getFlag(SYSTEM_ID, "turn")) await c.actor.update({ [`flags.${SYSTEM_ID}.-=turn`]: null });
    }
  });

  // At the top of each later Turn the combatant generates their AP anew (p.165).
  Hooks.on("combatTurnChange", async (combat, prior, current) => {
    if (!game.user.isActiveGM) return;
    if (combat.round <= 1) {
      const c = combat.combatants.get(current.combatantId);
      if (c?.actor) await c.actor.update({ [`flags.${SYSTEM_ID}.-=turn`]: null });
      return;
    }
    const c = combat.combatants.get(current.combatantId);
    if (c?.actor) await c.actor.resetTurn();
  });
}

/* ------------------------------------------------------------------ */
/*  Action Points in the Combat Tracker                                */
/* ------------------------------------------------------------------ */

/** Who may see a combatant's AP: the GM, its owners and observers, and everyone for player characters. */
function canSeeAP(actor) {
  return game.user.isGM || actor.hasPlayerOwner || actor.testUserPermission(game.user, "OBSERVER");
}

/** Draw each combatant's Action Points beneath their name; owners click a pip to spend or regain AP. */
export function registerTrackerAP() {
  Hooks.on("renderCombatTracker", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const combat = app.viewed;
    if (!root || !combat) return;
    for (const li of root.querySelectorAll("li.combatant[data-combatant-id]")) {
      const combatant = combat.combatants.get(li.dataset.combatantId);
      const actor = combatant?.actor;
      if (!actor?.system?.ap || !canSeeAP(actor)) continue;
      const { value, max } = actor.system.ap;
      const pips = Array.from({ length: Math.max(max, value) }, (_, i) =>
        `<i class="bb-ap-pip ${i < value ? "full" : ""}" data-ap="${i + 1}"></i>`).join("");
      const el = document.createElement("div");
      el.className = "bb-tracker-ap";
      el.dataset.tooltip = `Action Points: ${value} of ${max}${actor.isOwner ? "<br><em>Click a pip to set AP.</em>" : ""}`;
      el.innerHTML = `<span class="bb-tracker-ap-label">AP</span>${pips}<span class="bb-tracker-ap-num">${value}/${max}</span>`;
      if (actor.isOwner) {
        el.addEventListener("click", ev => {
          ev.preventDefault();
          ev.stopPropagation();
          const pip = ev.target.closest("[data-ap]");
          if (!pip) return;
          const n = Number(pip.dataset.ap);
          actor.update({ "system.ap.value": n === actor.system.ap.value ? n - 1 : n });
        });
        el.addEventListener("dblclick", ev => ev.stopPropagation());
      }
      (li.querySelector(".token-name") ?? li).append(el);
    }
  });
  // Redraw when AP changes, on a linked actor or an unlinked token's delta.
  const redraw = () => ui.combat?.render();
  const inCombat = actor => !!actor && game.combats.some(c => c.combatants.some(cb => cb.actor === actor || cb.actorId === actor.id));
  Hooks.on("updateActor", (actor, changes) => {
    if (foundry.utils.hasProperty(changes, "system.ap") && inCombat(actor)) redraw();
  });
  Hooks.on("updateToken", (token, changes) => {
    if (foundry.utils.hasProperty(changes, "delta.system.ap") && game.combat?.combatants.some(c => c.tokenId === token.id)) redraw();
  });
}
