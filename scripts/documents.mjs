import { SYSTEM_ID, ITEM_ICONS, DAMAGE_TRACK, PERIL_TRACK, perilTrack } from "./config.mjs?v=0.6.4";

export class BlackbirdsActor extends Actor {
  /** @override */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const proto = {};
    if (this.type === "blackbird") {
      proto.actorLink = true;
      proto.disposition = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    }
    proto["bar1.attribute"] = "damage";
    proto["bar2.attribute"] = "peril";
    proto.displayBars = CONST.TOKEN_DISPLAY_MODES.OWNER;
    this.updateSource({ prototypeToken: proto });
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    const sys = this.system;
    let armorDT = 0;
    for (const item of this.items) {
      if (!["armor", "shield"].includes(item.type) || !item.system.equipped) continue;
      let dt = item.system.damageThreshold;
      const q = item.system.qualityList;
      const shoddy = q.find(x => x.key === "shoddy");
      if (shoddy) dt -= Number(shoddy.value) || 1;
      if (q.some(x => x.key === "signet")) dt += 2;
      if (q.some(x => x.key === "lessermetals")) dt -= 1;
      // The Wheel (Errata 1.3.1): Worn −1 (min 1), Frail −2 (min 0), Ruined −4 (min 0).
      const deg = item.system.degradation ?? 0;
      if (deg === 1) dt = Math.max(Math.min(dt, 1), dt - 1);
      else if (deg === 2) dt -= 2;
      else if (deg >= 3) dt -= 4;
      armorDT += Math.max(0, dt);
    }
    sys.finalizeThresholds?.(armorDT);
    sys.damageLabel = DAMAGE_TRACK[sys.damage.value]?.label ?? "";
    sys.perilLabel = perilTrack()[Math.min(sys.peril.value, sys.peril.max ?? 6)]?.label ?? "";
  }

  /** @override */
  getRollData() {
    const data = { ...super.getRollData() };
    data.initiative = this.system.initiative ?? 0;
    data.bonuses = { ...(this.system.bonuses ?? {}) };
    for (const [k, v] of Object.entries(this.system.attributes ?? {})) {
      data[`${k.slice(0, 1).toUpperCase()}B`] = v.bonus;
    }
    data.CB = this.system.bonuses?.combat ?? 0;
    data.BB = this.system.bonuses?.brawn ?? 0;
    data.AB = this.system.bonuses?.agility ?? 0;
    data.PB = this.system.bonuses?.perception ?? 0;
    data.IB = this.system.bonuses?.intelligence ?? 0;
    data.WB = this.system.bonuses?.willpower ?? 0;
    data.FB = this.system.bonuses?.fellowship ?? 0;
    return data;
  }

  get isBlackbird() { return this.type === "blackbird"; }

  /** Flags tracking repeated Actions within a single Turn (p.166–167). */
  /**
   * This actor's Combatant in an active encounter, or null. An actor counts as in combat as soon as it
   * is on an active Combat's tracker, whether or not the Fateweaver has pressed Begin Combat yet.
   * An unlinked token's Combatant is found from the token's own actor or from its base actor.
   */
  get combatant() {
    const combats = [game.combat, ...game.combats.filter(c => c.active && c !== game.combat)].filter(Boolean);
    for (const combat of combats) {
      const c = combat.combatants.find(c => c.actor === this || (this.isToken ? c.tokenId === this.token?.id : c.actorId === this.id));
      if (c) return c;
    }
    return null;
  }

  /** The actor whose AP and turn counters count in combat: the Combatant's (token) actor, else this one. */
  get combatActor() {
    return this.combatant?.actor ?? this;
  }

  /** Attacks, casts and so on made this Turn. Only counted in combat. */
  getTurnCount(key) {
    if (!this.combatant) return 0;
    return this.combatActor.getFlag(SYSTEM_ID, `turn.${key}`) ?? 0;
  }

  async bumpTurnCount(key) {
    const target = this.combatActor;
    if (!this.combatant || !target.isOwner) return;
    return target.setFlag(SYSTEM_ID, `turn.${key}`, this.getTurnCount(key) + 1);
  }

  /**
   * Change the Blackbird's Tithe: one score for every Outsider, and for the nephilim's Profane Geas (p.69, p.254).
   * A nephilim who reaches 30 Tithe is Slain! outright; Fate cannot prevent it.
   * @param {object} [options]  silent: post no card (the caller reports the change itself).
   */
  async adjustTithe(delta, reason = "", { silent = false } = {}) {
    if (this.type !== "blackbird" || !delta) return;
    const neph = this.system.isNephilim;
    const before = this.system.tithe;
    const after = Math.clamp(before + delta, 0, neph ? 30 : 999);
    if (after === before) return;
    await this.update({ "system.tithe": after });
    const lines = [`<p><strong>${neph ? "Profane Geas · " : ""}Tithe</strong> ${before} → <strong>${after}</strong>${reason ? ` <em>(${foundry.utils.escapeHTML(reason)})</em>` : ""}</p>`];
    const tens = n => Math.floor(n / 10);
    if (tens(after) !== tens(before)) lines.push(tens(after)
      ? `<p>Theurgy: <strong>−${tens(after) * 10}</strong> to the roll and +${tens(after)} Odic ${tens(after) > 1 ? "dice" : "die"}.</p>`
      : "<p>Theurgy is no longer weighed down by Tithe.</p>");
    if (neph && before < 10 && after >= 10) lines.push("<p>The patron's due weighs on them: <strong>−10 to all Skill tests</strong>.</p>");
    if (neph && before >= 10 && after < 10) lines.push("<p>The weight lifts. No more −10 to Skill tests.</p>");
    if (neph && after >= 30) {
      await this.update({ "system.damage.value": 6 });
      await this.toggleStatusEffect("dead", { active: true, overlay: true });
      lines.push("<p class=\"bb-slain\"><strong>Slain!</strong> The patron collects. Fate may not be spent to prevent this death.</p>");
    }
    if (silent && !(neph && after >= 30)) return;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content: `<div class="blackbirds bb-chat bb-geas-card">${lines.join("")}</div>` });
  }

  async resetTurn() {
    const stunned = this.statuses.has("stunned") ? 1 : 0;
    const max = this.system.ap.max;
    await this.update({ "system.ap.value": Math.max(0, max - stunned), [`flags.${SYSTEM_ID}.-=turn`]: null });
  }

  /**
   * Spend Action Points in combat (p.165). Outside combat everything is free.
   * The AP come off the Combatant's own actor, so an unlinked token pays from its token.
   * @returns {Promise<boolean>} false when there are not enough AP left (the action should not happen).
   */
  async spendAP(cost, label = "") {
    if (!cost || !this.combatant) return true;
    const target = this.combatActor;
    const ap = target.system.ap.value;
    if (ap < cost) {
      ui.notifications.warn(game.i18n.format("BB.NotEnoughAP", { name: target.name, cost, label, ap }));
      return false;
    }
    await target.update({ "system.ap.value": ap - cost });
    return true;
  }

  /** Equipped weapons. */
  get readiedWeapons() {
    return this.items.filter(i => i.type === "weapon" && (i.system.equipped || i.system.natural));
  }

  get armorItems() {
    return this.items.filter(i => i.type === "armor" && i.system.equipped);
  }
}

export class BlackbirdsItem extends Item {
  /** @override */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (!data.img || data.img === Item.DEFAULT_ICON) {
      const img = ITEM_ICONS[this.type];
      if (img) this.updateSource({ img });
    }
  }

  get isPhysical() { return ["weapon", "armor", "shield", "trapping"].includes(this.type); }

  hasQuality(key) {
    return (this.system.qualityList ?? []).some(q => q.key === key);
  }

  qualityValue(key, fallback = 0) {
    const q = (this.system.qualityList ?? []).find(x => x.key === key);
    if (!q) return 0;
    const n = Number(String(q.value).replace(/[^\d\-+]/g, ""));
    return Number.isFinite(n) && q.value !== "" ? n : fallback;
  }
}
