import { grantOutsiderVitiations } from "../outsiders.mjs?v=0.6.4";
import {
  SYSTEM_ID, ATTRIBUTES, SKILLS, PATHS, TIERS, DAMAGE_TRACK, PERIL_TRACK, perilTrack, ANCESTRIES, SIZES,
  OUTSIDER_STATIONS, AGREEMENTS, OUTSIDER_KNOWLEDGE, DEGRADATION, DEGRADATION_EFFECTS, CONDITIONS, ACCOUTERMENT_KINDS, richHTML, richInline, richPlain
} from "../config.mjs?v=0.6.4";
import { rollSkill, rollAttribute, rollAttack, castVitiation, castSpell, promptTrack, rangeText, pythonicLiturgy } from "../rolls.mjs?v=0.6.4";
import { spendFate, reclaimFate, resolveResonance, rekindle } from "../fate.mjs?v=0.6.4";
import { spendFortune } from "../fortune.mjs?v=0.6.4";
import { offerStartingKit } from "../kits.mjs?v=0.6.4";
import { rule15, getTokens, clearTokens, onFirePool, promptFlames, douse } from "../rules15.mjs?v=0.6.4";

/** A Sigil (Sigils for Blackbirds): a Talent that holds its slot for good. */
export const isSigil = item => item?.type === "talent" && (item.flags?.blackbirdsfoundry?.sigil || /^Sigil of /i.test(item.name));

/**
 * Slots in use. Weapon, Outsider and Servitor Techniques fill the Accouterment Slot first, then ordinary Technique slots.
 * Story Techniques and Afflictions take no slot.
 */
export function slotUsage(actor) {
  const items = actor.items.contents;
  const talents = items.filter(i => i.type === "talent" && i.system.slotted).length;
  const path = items.filter(i => i.type === "technique" && i.system.slotted && i.system.kind === "path").length;
  const gear = items.filter(i => i.type === "technique" && i.system.slotted && ACCOUTERMENT_KINDS.includes(i.system.kind)).length;
  const acc = Math.min(gear, actor.system.slots?.accouterment ?? 0);
  return { talents, techniques: path + (gear - acc), accouterment: acc };
}

/** Find a compendium Boon or Bane by name in the Ancestries pack. */
async function ancestryPackItems() {
  const pack = game.packs.get(`${SYSTEM_ID}.ancestries`);
  if (!pack) return [];
  return pack.getDocuments();
}

/**
 * Ancestries and Lineages (p.47–69). A base Ancestry sets the Ancestral Modifiers and brings its innate Boons and
 * Banes; a Lineage (Aes House, Daimn Element, Nephilim Court) brings the Boon it names. Choice Boons and Banes
 * ("+ one Aes Boon") are offered in a dialog. Items added this way are marked, so changing Ancestry removes them.
 */
export async function applyAncestry(actor, item) {
  const sys = item.system;
  const isLineage = !!sys.lineage;
  const key = sys.ancestry || item.name.toLowerCase();
  const label = ANCESTRIES[key] ?? item.name;
  const flag = `flags.${SYSTEM_ID}.fromAncestry`;
  const update = { "system.ancestry": key };
  const removals = [];
  if (isLineage) {
    update["system.lineage"] = sys.lineage;
    for (const i of actor.items) {
      if (i.type === "ancestry" && i.system.lineage) removals.push(i.id);
      if (i.getFlag(SYSTEM_ID, "fromAncestry") === "lineage") removals.push(i.id);
    }
  } else {
    update["system.lineage"] = "";
    for (const k of Object.keys(ATTRIBUTES)) update[`system.attributes.${k}.ancestry`] = sys.modifiers?.[k] ?? 0;
    update["system.fate.has"] = sys.fate !== false;
    if (sys.fate === false) update["system.fate.has"] = false;
    for (const i of actor.items) if (i.type === "ancestry" || i.getFlag(SYSTEM_ID, "fromAncestry")) removals.push(i.id);
  }
  // A Sigil cannot be borne by aes, daimn or nephilim.
  if (/^(aes|daimn|nephilim)/.test(key) && actor.items.some(i => isSigil(i))) ui.notifications.warn(`${label}s may never bear a Sigil; remove it.`);

  const docs = await ancestryPackItems();
  const sameAncestry = d => (d.system.ancestry ?? "").toLowerCase().replace(/ö/g, "o") === label.toLowerCase().replace(/ö/g, "o");
  const grant = [];
  const have = new Set(actor.items.filter(i => !removals.includes(i.id)).map(i => `${i.type}|${i.name}`));
  const add = (d, tag) => {
    if (!d || have.has(`${d.type}|${d.name}`)) return;
    have.add(`${d.type}|${d.name}`);
    const data = d.toObject();
    delete data._id;
    foundry.utils.setProperty(data, flag, tag);
    data._stats = { ...(data._stats ?? {}), compendiumSource: d.uuid };
    grant.push(data);
  };
  const named = text => String(text ?? "").split(/,|\+/).map(s => s.trim()).filter(s => s && !/^(one|the boon of)/i.test(s));
  const byName = (type, name) => docs.find(d => d.type === type && d.name === name)
    ?? docs.find(d => d.type === type && sameAncestry(d) && d.name.startsWith(name));
  // The Ancestry's own list of Boons and Banes, when it has one; otherwise read them from its text.
  const grants = sys.grants ?? [];
  const resolve = async g => (g.uuid ? await fromUuid(g.uuid).catch(() => null) : null) ?? byName(g.type, g.name);
  const pick = [];
  if (grants.length) {
    for (const g of grants.filter(g => g.mode === "innate")) add(await resolve(g), isLineage ? "lineage" : "innate");
    for (const type of ["boon", "bane"]) {
      const list = (await Promise.all(grants.filter(g => g.mode === "choice" && g.type === type).map(resolve))).filter(Boolean);
      if (list.length) pick.push([type, list]);
    }
  } else if (isLineage) {
    for (const n of named(sys.boons)) add(byName("boon", n), "lineage");
    for (const n of named(sys.banes)) add(byName("bane", n), "lineage");
  } else {
    for (const d of docs) if (["boon", "bane"].includes(d.type) && d.system.mandatory && sameAncestry(d)) add(d, "innate");
    // Choice Boon and Bane: "+ one Aes Boon", "One human Boon of choice".
    const wantsBoon = /one [\wö]* ?boon/i.test(sys.boons ?? "");
    const wantsBane = /one [\wö]* ?bane/i.test(sys.banes ?? "");
    // Elemental Affinity and Court Boons come with the Lineage, not as a free choice.
    const choosable = type => docs.filter(d => d.type === type && !d.system.mandatory && sameAncestry(d)
      && !/^Elemental Affinity/.test(d.name) && !(key === "nephilim" && type === "boon"));
    if (wantsBoon) pick.push(["boon", choosable("boon")]);
    if (wantsBane) pick.push(["bane", choosable("bane")]);
  }
  if (pick.length) {
    const chosen = pick.some(([, list]) => list.length) ? await foundry.applications.api.DialogV2.wait({
      window: { resizable: true, title: `${label} — choose`, icon: "ra ra-feather-wing" }, classes: ["blackbirds", "bb-roll-dialog"], position: { width: 460 },
      content: `<div class="bb-dialog"><p>${esc(actor.name)} receives the innate Boons and Banes of the ${esc(label)}. Choose the rest:</p>
        ${pick.map(([type, list]) => `<div class="form-group"><label>${type === "boon" ? "Boon" : "Bane"}</label><select name="${type}"><option value="">— choose later —</option>${list.map(d => `<option value="${d.uuid}">${esc(d.name)}</option>`).join("")}</select></div>`).join("")}</div>`,
      buttons: [{ action: "ok", label: "Take them", default: true, callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object }],
      rejectClose: false
    }) : null;
    for (const [type, list] of pick) add(list.find(d => d.uuid === chosen?.[type]), "chosen");
  }

  await actor.update(update);
  const gone = [...new Set(removals)].filter(id => actor.items.has(id));
  if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
  const own = item.toObject();
  delete own._id;
  const created = await actor.createEmbeddedDocuments("Item", [own, ...grant]);
  const boons = grant.filter(g => g.type === "boon").map(g => g.name);
  const banes = grant.filter(g => g.type === "bane").map(g => g.name);
  ui.notifications.info(`${actor.name}: ${item.name}${boons.length ? ` · Boons: ${boons.join(", ")}` : ""}${banes.length ? ` · Banes: ${banes.join(", ")}` : ""}.`);
  if (!isLineage && ["aes", "daimn", "nephilim"].includes(key)) ui.notifications.info(`Now drop a ${{ aes: "House", daimn: "Element", nephilim: "Court" }[key]} onto ${actor.name} for its Boon.`);
  return created;
}

const { HandlebarsApplicationMixin } = foundry.applications.api;
const TextEditor = () => foundry.applications.ux.TextEditor.implementation;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

class BlackbirdsBaseActorSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["blackbirds", "bb-sheet", "actor"],
    position: { width: 860, height: 860 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      // Not "tab": ApplicationV2 reserves that action for its own tab groups and never calls ours.
      bbTab: BlackbirdsBaseActorSheet.#onTab,
      rollSkill: BlackbirdsBaseActorSheet.#onRollSkill,
      rollAttribute: BlackbirdsBaseActorSheet.#onRollAttribute,
      rollAttack: BlackbirdsBaseActorSheet.#onRollAttack,
      setTrack: BlackbirdsBaseActorSheet.#onSetTrack,
      setRank: BlackbirdsBaseActorSheet.#onSetRank,
      itemEdit: BlackbirdsBaseActorSheet.#onItemEdit,
      itemDelete: BlackbirdsBaseActorSheet.#onItemDelete,
      itemCreate: BlackbirdsBaseActorSheet.#onItemCreate,
      itemChat: BlackbirdsBaseActorSheet.#onItemChat,
      itemExpand: BlackbirdsBaseActorSheet.#onItemExpand,
      toggleEquip: BlackbirdsBaseActorSheet.#onToggleEquip,
      toggleSlot: BlackbirdsBaseActorSheet.#onToggleSlot,
      toggleExtinguish: BlackbirdsBaseActorSheet.#onToggleExtinguish,
      useAbility: BlackbirdsBaseActorSheet.#onUseAbility,
      castVitiation: BlackbirdsBaseActorSheet.#onCastVitiation,
      pythonicLiturgy: BlackbirdsBaseActorSheet.#onPythonicLiturgy,
      castSpell: BlackbirdsBaseActorSheet.#onCastSpell,
      suffer: BlackbirdsBaseActorSheet.#onSuffer,
      spendFate: BlackbirdsBaseActorSheet.#onSpendFate,
      reclaimFate: BlackbirdsBaseActorSheet.#onReclaimFate,
      resolveResonance: BlackbirdsBaseActorSheet.#onResolveResonance,
      rekindle: BlackbirdsBaseActorSheet.#onRekindle,
      addPatron: BlackbirdsBaseActorSheet.#onAddPatron,
      removePatron: BlackbirdsBaseActorSheet.#onRemovePatron,
      toggleCondition: BlackbirdsBaseActorSheet.#onToggleCondition,
      adjustAP: BlackbirdsBaseActorSheet.#onAdjustAP,
      fortuneAP: BlackbirdsBaseActorSheet.#onFortuneAP,
      adjustQuantity: BlackbirdsBaseActorSheet.#onAdjustQuantity,
      setDegradation: BlackbirdsBaseActorSheet.#onSetDegradation,
      autoSort: BlackbirdsBaseActorSheet.#onAutoSort,
      clearTokens: BlackbirdsBaseActorSheet.#onClearTokens,
      exposeFlames: BlackbirdsBaseActorSheet.#onExposeFlames,
      douse: BlackbirdsBaseActorSheet.#onDouse,
      buyAdvance: BlackbirdsBaseActorSheet.#onBuyAdvance,
      geasAdjust: BlackbirdsBaseActorSheet.#onGeasAdjust,
      geasSunset: BlackbirdsBaseActorSheet.#onGeasSunset,
      geasReckoning: BlackbirdsBaseActorSheet.#onGeasReckoning
    }
  };

  /** Active tab, kept between renders. */
  _activeTab = "main";

  get title() { return this.document.name; }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const sys = actor.system;
    context.actor = actor;
    context.system = sys;
    context.source = actor._source.system;
    context.editable = this.isEditable;
    context.owner = actor.isOwner;
    context.isGM = game.user.isGM;
    context.isBlackbird = actor.type === "blackbird";
    context.activeTab = this._activeTab;
    const tier = sys.tier ?? 1;
    context.attributes = Object.entries(ATTRIBUTES).map(([key, cfg]) => ({
      key, ...cfg, ...sys.attributes[key], source: actor._source.system.attributes[key], unlocked: sys.attributes[key].unlocked,
      advances: actor._source.system.attributes[key].advances ?? 0, advMax: tier * 2, advCost: tier * (sys.attributes[key].unlocked ? 1 : 2)
    }));
    const skills = Object.entries(SKILLS).map(([key, cfg]) => {
      const s = sys.skills[key];
      return {
        key, label: cfg.label, special: cfg.special, attrAbbr: ATTRIBUTES[cfg.attribute].abbr,
        ranks: s.ranks, effective: s.effectiveRanks, base: s.base, mod: s.mod, untrained: s.untrained, unlocked: s.unlocked, rankCost: tier * (s.unlocked ? 1 : 2),
        pips: [1, 2, 3].map(n => ({ n, filled: s.ranks >= n, ignored: s.ranks >= n && n > s.effectiveRanks }))
      };
    });
    const half = Math.ceil(skills.length / 2);
    context.skillColumns = [skills.slice(0, half), skills.slice(half)];
    context.damageTrack = DAMAGE_TRACK.map((t, i) => ({ ...t, index: i, active: sys.damage.value === i, passed: i <= sys.damage.value && i > 0 }));
    const pv = Math.min(sys.peril.value, sys.peril.max ?? 6);
    context.perilTrack = perilTrack().map((t, i) => ({ ...t, index: i, active: pv === i, passed: i <= pv && i > 0 }));
    context.dt = sys.damageThreshold;
    context.pt = sys.perilThreshold;

    // Items by type.
    const byType = {};
    for (const item of actor.items.contents.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))) {
      (byType[item.type] ??= []).push(item);
    }
    context.items = byType;
    context.weapons = (byType.weapon ?? []).map(w => ({
      item: w, id: w.id, name: w.name, img: w.img, system: w.system,
      skillLabel: w.system.skill === "ranged" ? "Ranged" : "Melee",
      chance: actor.type === "worldbeing" && w.system.chance ? w.system.chance : sys.skills[w.system.skill === "ranged" ? "ranged" : "melee"].base + (w.system.attackBonus || 0),
      damage: `1d6+${w.system.damageAttribute === "none" ? 0 : sys.bonuses[w.system.damageAttribute]}${w.system.damageBonus ? (w.system.damageBonus > 0 ? `+${w.system.damageBonus}` : w.system.damageBonus) : ""}`.replace("1d6", w.system.damageDice || "1d6"),
      range: w.system.skill === "ranged" ? rangeText(actor, w).short : (w.hasQuality("reach") ? "Engaged / 1 stride" : "Engaged"),
      degradation: DEGRADATION[w.system.degradation], wheelTip: DEGRADATION_EFFECTS[w.system.degradation]
    }));
    context.armor = [...(byType.armor ?? []), ...(byType.shield ?? [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(a => ({ item: a, id: a.id, name: a.name, img: a.img, system: a.system, degradation: DEGRADATION[a.system.degradation], wheelTip: DEGRADATION_EFFECTS[a.system.degradation], kind: a.type }));
    context.trappings = byType.trapping ?? [];
    context.talents = byType.talent ?? [];
    context.techniques = (byType.technique ?? []).map(t => ({ item: t, id: t.id, name: t.name, img: t.img, system: t.system }));
    context.alignmentItem = byType.alignment?.[0] ?? null;
    context.boons = byType.boon ?? [];
    context.banes = byType.bane ?? [];
    context.traits = byType.trait ?? [];
    context.injuries = byType.injury ?? [];
    context.vitiations = byType.vitiation ?? [];
    context.spells = byType.spell ?? [];
    context.outsiders = (byType.outsider ?? []).map(o => ({ item: o, id: o.id, name: o.name, img: o.img, system: o.system, station: OUTSIDER_STATIONS[o.system.station], agreement: AGREEMENTS[o.system.agreement], knowledge: OUTSIDER_KNOWLEDGE[o.system.knowledge]?.label ?? "", knowledgeHint: OUTSIDER_KNOWLEDGE[o.system.knowledge]?.hint ?? "" }));
    const usage = slotUsage(actor);
    context.slottedTalents = usage.talents;
    context.slottedTechniques = usage.techniques;
    context.slottedAccouterment = usage.accouterment;
    context.slots = sys.slots;
    context.conditions = Object.entries(CONDITIONS).filter(([k]) => k !== "dead").map(([id, c]) => ({ id, ...c, active: actor.statuses.has(id) }));
    context.inCombat = !!actor.combatant;
    {
      const t = getTokens(actor);
      const r = { tokens: rule15("tokens"), flames: rule15("flames") };
      context.rules15 = { ...r, any: r.tokens || r.flames, bleedPips: Array(t.bleeding).fill(0), shatterPips: Array(t.shattering).fill(0), tokenCount: t.bleeding + t.shattering, onFire: onFirePool(actor) };
    }

    context.enriched = {
      notes: await TextEditor().enrichHTML(sys.notes ?? "", { relativeTo: actor, secrets: actor.isOwner }),
      biography: await TextEditor().enrichHTML(sys.biography ?? "", { relativeTo: actor, secrets: actor.isOwner }),
      description: await TextEditor().enrichHTML(sys.description ?? "", { relativeTo: actor, secrets: actor.isOwner })
    };
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#applyTab();
    this.#applyBlood();
    // Unfold again the items that were open before this render.
    for (const id of this._expandedItems) {
      const rows = this.element.querySelectorAll(`.bb-item[data-item-id="${id}"]`);
      if (!rows.length) this._expandedItems.delete(id);
      for (const row of rows) await this.#unfold(row);
    }
    // Item rows are draggable for moving to other sheets and sorting.
    this.element.querySelectorAll("[data-item-id].bb-item").forEach(li => {
      li.setAttribute("draggable", "true");
      li.addEventListener("dragstart", ev => {
        const item = this.document.items.get(li.dataset.itemId);
        if (!item) return;
        ev.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
      });
    });
    this.element.querySelectorAll("input[data-item-field]").forEach(input => {
      input.addEventListener("change", async ev => {
        ev.stopPropagation();
        const item = this.document.items.get(input.closest("[data-item-id]")?.dataset.itemId);
        if (!item) return;
        const value = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
        await item.update({ [input.dataset.itemField]: value });
      });
    });
  }

  /** @override — keep array fields as arrays when submitted from the form. */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    const pat = data.system?.patronage;
    if (pat && !Array.isArray(pat)) data.system.patronage = Object.keys(pat).sort((a, b) => a - b).map(k => pat[k]);
    return data;
  }

  /**
   * Blood on the sheet, after the Zweihänder sheet: one more stain for each level down the
   * Damage Condition Track, and everything soaked when Slain! The overlay sits behind the
   * content in the window frame, so it survives part re-renders and can fade between levels.
   */
  #applyBlood() {
    const el = this.element;
    let layer = el.querySelector(":scope > .bb-blood");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "bb-blood";
      layer.setAttribute("aria-hidden", "true");
      layer.innerHTML = [1, 2, 3, 4, 5].map(n => `<i class="bb-stain-${n}"></i>`).join("");
      el.prepend(layer);
    }
    const level = Math.clamp(Number(this.actor.system.damage?.value) || 0, 0, 6);
    for (let n = 0; n <= 6; n++) el.classList.toggle(`bb-blood-${n}`, n === level);
  }

  #applyTab() {
    const tab = this._activeTab;
    this.element.querySelectorAll(".bb-tabs [data-tab]").forEach(a => a.classList.toggle("active", a.dataset.tab === tab));
    this.element.querySelectorAll(".bb-tab-body[data-tab]").forEach(s => s.classList.toggle("active", s.dataset.tab === tab));
  }

  /** @override — Ancestry and Path items configure the sheet instead of being embedded twice. */
  async _onDropItem(event, item) {
    if (!this.isEditable) return null;
    const actor = this.document;
    if (actor.type === "blackbird" && item.type === "ancestry") return applyAncestry(actor, item);
    if (actor.type === "blackbird" && isSigil(item)) {
      if (/^(aes|daimn|nephilim)/i.test(actor.system.ancestry ?? "")) {
        ui.notifications.warn(`Aes, daimn and nephilim may never bear a Sigil — it is anathema to their nature.`);
        return null;
      }
      if (actor.items.some(i => ["outsider", "vitiation"].includes(i.type))) {
        ui.notifications.warn(`${actor.name} deals with Outsiders. A Sigil bearer may never be a theurge, advocate, or use Vitiations.`);
      }
      const used = slotUsage(actor).talents;
      if (used >= actor.system.slots.talents) {
        ui.notifications.warn("A Sigil needs a free Talent slot, which it takes for good. Unslot a Talent first.");
        return null;
      }
      const data = item.toObject();
      data.system.slotted = true;
      return actor.createEmbeddedDocuments("Item", [data]);
    }
    if (actor.type === "blackbird" && ["outsider", "vitiation"].includes(item.type) && actor.system.sigils) {
      ui.notifications.warn(`${actor.name} bears a Sigil and may never deal with Outsiders or use Vitiations.`);
      return null;
    }
    // One Alignment at a time: the new one replaces the old, and names the Alignment track.
    if (actor.type === "blackbird" && item.type === "alignment") {
      if (item.parent?.uuid === actor.uuid) return null;
      const old = actor.items.filter(i => i.type === "alignment").map(i => i.id);
      if (old.length) await actor.deleteEmbeddedDocuments("Item", old);
      const data = item.toObject();
      delete data._id;
      data._stats = { ...(data._stats ?? {}), compendiumSource: item.uuid };
      const created = await actor.createEmbeddedDocuments("Item", [data]);
      await actor.update({ "system.alignment.name": item.name });
      return created;
    }
    if (actor.type === "blackbird" && item.type === "path") {
      const key = item.system.key;
      const tierKey = { 1: "basic", 2: "intermediate", 3: "advanced" }[actor.system.tier];
      await actor.update({ [`system.paths.${tierKey}`]: key });
      ui.notifications.info(`${actor.name} walks the Path of ${item.name.replace(/^The Path of /i, "")} this Tier.`);
      await offerStartingKit(actor, key);
      return null;
    }
    if (item.type === "outsider" && item.parent?.uuid !== actor.uuid) {
      if (actor.items.some(i => i.type === "outsider" && i.name === item.name)) {
        ui.notifications.warn(`${actor.name} already has a relationship with ${item.name}.`);
        return null;
      }
      // The Outsider arrives with every Vitiation of its Remnants (and the Common ones).
      const result = await super._onDropItem(event, item);
      await grantOutsiderVitiations(actor, item);
      return result;
    }
    return super._onDropItem(event, item);
  }

  /* ---------------------------- Actions ----------------------------- */

  static #itemFrom(target) {
    const id = target.closest("[data-item-id]")?.dataset.itemId;
    return this.document.items.get(id);
  }

  static #onTab(event, target) {
    this._activeTab = target.dataset.tab;
    this.#applyTab();
  }

  static #onRollSkill(event, target) { return rollSkill(this.document, target.dataset.skill); }
  static #onRollAttribute(event, target) { return rollAttribute(this.document, target.dataset.attribute); }
  static #onRollAttack(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (item) return rollAttack(this.document, item);
  }

  static async #onSetTrack(event, target) {
    const track = target.dataset.track;
    let value = Number(target.dataset.value);
    if (this.document.system[track].value === value) value = Math.max(0, value - 1);
    await this.document.update({ [`system.${track}.value`]: value });
    if (track === "damage") await this.document.toggleStatusEffect("dead", { active: value >= 6, overlay: true });
  }

  /**
   * Skill Ranks. On a Blackbird, raising Ranks spends RP (1 RP × Tier unlocked, 2 RP × Tier locked, p.92)
   * and lowering them refunds at the current Tier's price. Shift-click sets Ranks without touching RP.
   */
  static async #onSetRank(event, target) {
    const actor = this.document;
    const key = target.dataset.skill;
    let n = Number(target.dataset.rank);
    const current = actor._source.system.skills[key].ranks;
    if (current === n) n -= 1;
    n = Math.max(0, n);
    if (actor.type !== "blackbird" || event.shiftKey || n === current) {
      return actor.update({ [`system.skills.${key}.ranks`]: n });
    }
    const sys = actor.system;
    const label = SKILLS[key]?.label ?? key;
    const each = sys.tier * (sys.skills[key].unlocked ? 1 : 2);
    const update = { [`system.skills.${key}.ranks`]: n };
    if (n > current) {
      if (n > sys.tier) return ui.notifications.warn(`${label}: at ${TIERS[sys.tier]?.label ?? "this"} Tier a Skill can hold at most ${sys.tier} Rank${sys.tier === 1 ? "" : "s"} (p.92). Shift-click to override.`);
      const cost = each * (n - current);
      if (cost > sys.rp.available) return ui.notifications.warn(`${label}: ${n - current} Rank${n - current === 1 ? "" : "s"} cost ${cost} RP; only ${sys.rp.available} RP available. Shift-click to set without RP.`);
      if (sys.skillsImproved >= sys.maxSkillImprovements) ui.notifications.warn(`${actor.name} has already improved ${sys.skillsImproved} of ${sys.maxSkillImprovements} Skills this Tier.`);
      update["system.rp.spent"] = sys.rp.spent + cost;
      update["system.skillsImproved"] = sys.skillsImproved + 1;
      await actor.update(update);
      ui.notifications.info(`${actor.name}: ${label} Rank ${n} for ${cost} RP (${sys.skills[key].unlocked ? "unlocked" : "locked"}).`);
    } else {
      const refund = each * (current - n);
      update["system.rp.spent"] = Math.max(0, sys.rp.spent - refund);
      update["system.skillsImproved"] = Math.max(0, sys.skillsImproved - 1);
      await actor.update(update);
      ui.notifications.info(`${actor.name}: ${label} lowered to ${n} Rank${n === 1 ? "" : "s"}, ${refund} RP refunded at this Tier's price.`);
    }
  }

  /** Buy one Bonus Advance (1 RP × Tier unlocked, 2 RP × Tier locked; at most 2 × Tier per Attribute, p.92). */
  static async #onBuyAdvance(event, target) {
    const actor = this.document;
    const key = target.dataset.attribute;
    const sys = actor.system;
    const current = actor._source.system.attributes[key].advances ?? 0;
    const label = ATTRIBUTES[key]?.label ?? key;
    if (event.shiftKey) return actor.update({ [`system.attributes.${key}.advances`]: current + 1 });
    if (current + 1 > sys.tier * 2) return ui.notifications.warn(`${label}: at most ${sys.tier * 2} Bonus Advances at this Tier (p.92).`);
    const cost = sys.tier * (sys.attributes[key].unlocked ? 1 : 2);
    if (cost > sys.rp.available) return ui.notifications.warn(`${label}: a Bonus Advance costs ${cost} RP; only ${sys.rp.available} RP available.`);
    await actor.update({ [`system.attributes.${key}.advances`]: current + 1, "system.rp.spent": sys.rp.spent + cost });
    ui.notifications.info(`${actor.name}: +1 [${ATTRIBUTES[key].abbr}] Bonus Advance for ${cost} RP (${sys.attributes[key].unlocked ? "unlocked" : "locked"}).`);
  }

  static #onItemEdit(event, target) { BlackbirdsBaseActorSheet.#itemFrom.call(this, target)?.sheet.render(true); }

  static async #onItemDelete(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { resizable: true, title: `Remove ${item.name}?` }, content: `<p>Remove <strong>${esc(item.name)}</strong> from ${esc(this.document.name)}?</p>` });
    if (ok) await item.delete();
  }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const label = game.i18n.localize(`TYPES.Item.${type}`);
    const data = { name: `New ${label}`, type };
    if (target.dataset.skill) data.system = { skill: target.dataset.skill };
    const [item] = await this.document.createEmbeddedDocuments("Item", [data]);
    item?.sheet.render(true);
  }

  /** Item rows unfolded on this sheet, kept across re-renders. */
  _expandedItems = new Set();

  /** Clicking an item's name unfolds it in place: its text, with a link to send it to chat. */
  static async #onItemExpand(event, target) {
    const row = target.closest("[data-item-id]");
    const id = row?.dataset.itemId;
    if (!id) return;
    if (this._expandedItems.has(id)) { this._expandedItems.delete(id); this.#summaryOf(row)?.remove(); row.classList.remove("expanded"); }
    else { this._expandedItems.add(id); await this.#unfold(row); }
  }

  #summaryOf(row) {
    return row.tagName === "TR"
      ? (row.nextElementSibling?.classList.contains("bb-item-summary-row") ? row.nextElementSibling : null)
      : row.querySelector(":scope > .bb-item-summary");
  }

  async #unfold(row) {
    const item = this.document.items.get(row.dataset.itemId);
    if (!item || this.#summaryOf(row)) return;
    const sys = item.system;
    const desc = await TextEditor().enrichHTML(sys.description ?? "", { relativeTo: item });
    const bits = [];
    if (sys.prerequisite) bits.push(`<p class="bb-sub">Prerequisite: ${esc(sys.prerequisite)}</p>`);
    if (sys.flavor) bits.push(`<div class="bb-flavor-text">${richHTML(sys.flavor)}</div>`);
    if (sys.effect) bits.push(richHTML(sys.effect));
    if (item.type === "technique") for (const a of sys.abilities ?? []) bits.push(`<p><strong>✠ ${esc(a.name)}</strong>${a.cost || a.type ? ` (${esc([a.cost, a.type].filter(Boolean).join(", "))})` : ""}: ${richInline(a.text)}</p>`);
    if (sys.distance || sys.duration) bits.push(`<p class="bb-sub">${[sys.distance && `Distance: ${esc(sys.distance)}`, sys.duration && `Duration: ${esc(sys.duration)}`].filter(Boolean).join(" · ")}</p>`);
    if (item.type === "vitiation") for (const k of ["imp", "villein", "lord"]) if (sys.levels?.[k]) bits.push(`<p><strong>${OUTSIDER_STATIONS[k]}:</strong> ${richInline(sys.levels[k])}</p>`);
    const body = bits.join("") + desc;
    const html = `${body.trim() ? body : `<p class="bb-empty">Nothing is written of it.</p>`}<p class="bb-summary-links"><a data-action="itemChat"><i class="ra ra-speech-bubble"></i> Send to chat</a> <a data-action="itemEdit"><i class="ra ra-quill-ink"></i> Open</a></p>`;
    let el;
    if (row.tagName === "TR") {
      el = document.createElement("tr");
      el.className = "bb-item-summary-row";
      el.dataset.itemId = item.id;
      el.innerHTML = `<td colspan="${row.children.length}"><div class="bb-item-summary">${html}</div></td>`;
      row.after(el);
    } else {
      el = document.createElement("div");
      el.className = "bb-item-summary";
      el.innerHTML = html;
      row.append(el);
    }
    row.classList.add("expanded");
  }

  static async #onItemChat(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    const TE = TextEditor();
    const desc = await TE.enrichHTML(item.system.description ?? "", { relativeTo: item });
    let extra = "";
    if (item.system.flavor) extra += `<div class="bb-flavor-text">${richHTML(item.system.flavor)}</div>`;
    if (item.type === "technique") extra += item.system.abilities.map(a => `<p><strong>✠ ${esc(a.name)}</strong>${a.cost || a.type ? ` (${esc([a.cost, a.type].filter(Boolean).join(", "))})` : ""}: ${richInline(a.text)}</p>`).join("");
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.document }),
      content: `<div class="bb-card bb-item-card"><header><img src="${item.img}" alt=""><h3>${esc(item.name)}</h3></header>${item.system.prerequisite ? `<p class="bb-sub">Prerequisite: ${esc(item.system.prerequisite)}</p>` : ""}<div class="bb-notes">${extra}${desc}</div></div>`
    });
  }

  static async #onToggleEquip(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    if (!item.system.equipped && item.type === "armor" && this.document.armorItems.length) {
      ui.notifications.info("Only one suit of armor adds its Damage Threshold Modifier; the others are unequipped.");
      await this.document.updateEmbeddedDocuments("Item", this.document.armorItems.map(a => ({ _id: a.id, "system.equipped": false })));
    }
    if (!item.system.equipped && item.type === "armor" && /aes/i.test(this.document.system.ancestry ?? "") && /iron|steel|chain|plate|brigandine/i.test(item.name)) {
      ui.notifications.warn("The aes may neither wear iron-based armor nor wield iron (Ironbane, p.57).");
    }
    await item.update({ "system.equipped": !item.system.equipped });
  }

  static async #onToggleSlot(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    const actor = this.document;
    const slotting = !item.system.slotted;
    if (slotting && actor.type === "blackbird") {
      const usage = slotUsage(actor);
      if (item.type === "talent") {
        if (usage.talents >= actor.system.slots.talents) ui.notifications.warn(`All ${actor.system.slots.talents} Talent slot(s) are filled. Unslot one first, or spend a Fortune to reslot.`);
        if (usage.talents >= actor.system.slots.talents) return;
      } else if (item.type === "technique" && ACCOUTERMENT_KINDS.includes(item.system.kind)) {
        // Weapon, Outsider and Servitor Techniques fill the Accouterment Slot first, then a Technique slot.
        if (usage.accouterment >= actor.system.slots.accouterment && usage.techniques >= actor.system.slots.techniques) {
          ui.notifications.warn("The Accouterment Slot and every Technique slot are filled.");
          return;
        }
      } else if (item.type === "technique" && item.system.kind === "path") {
        if (usage.techniques >= actor.system.slots.techniques) ui.notifications.warn(`All ${actor.system.slots.techniques} Technique slot(s) are filled.`);
        if (usage.techniques >= actor.system.slots.techniques) return;
      }
    }
    if (!slotting && isSigil(item)) {
      return ui.notifications.warn("A Sigil is stigmatised into the flesh: it holds its Talent slot for good.");
    }
    if (!slotting && item.type === "technique" && item.system.extinguished) {
      return ui.notifications.warn("An Extinguished Technique cannot be reslotted until it is Rekindled (p.30).");
    }
    await item.update({ "system.slotted": slotting });
  }

  static async #onToggleExtinguish(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (item) await item.update({ "system.extinguished": !item.system.extinguished });
  }

  static async #onUseAbility(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    const ability = item.system.abilities[Number(target.dataset.index)];
    if (!ability) return;
    const actor = this.document;
    if (ability.extinguish && item.system.extinguished) return ui.notifications.warn(`${item.name} is Extinguished until the next Rekindling.`);
    const ap = Number(String(ability.cost).match(/(\d+)\s*AP/i)?.[1] ?? 0);
    if (ap && !(await actor.spendAP(ap, ability.name))) return;
    if (ability.extinguish) await item.update({ "system.extinguished": true, "system.slotted": true });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="bb-card bb-ability ${ability.extinguish ? "extinguish" : ""}"><header><img src="${item.img}" alt=""><h3>${esc(ability.name)}</h3><span class="bb-sub">${esc(item.name)}${ability.cost || ability.type ? ` · ${esc([ability.cost, ability.type].filter(Boolean).join(", "))}` : ""}</span></header>
        <div class="bb-notes"><p>${esc(ability.text)}</p>${ability.extinguish ? "<p class=\"bb-extinguished\">The Technique is Extinguished until the next Rekindling.</p>" : ""}</div></div>`
    });
  }

  static #onPythonicLiturgy(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (item) return pythonicLiturgy(this.document, item);
  }
  static #onCastVitiation(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (item) return castVitiation(this.document, item);
  }
  static #onCastSpell(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (item) return castSpell(this.document, item);
  }
  static #onSuffer(event, target) { return promptTrack(this.document, target.dataset.track); }
  static #onSpendFate() { return spendFate(this.document, ""); }
  static #onReclaimFate() { return reclaimFate(this.document); }
  static #onResolveResonance() { return resolveResonance(this.document); }
  static #onRekindle() { return rekindle(this.document); }

  static async #onAddPatron() {
    const list = foundry.utils.deepClone(this.document._source.system.patronage ?? []);
    list.push({ name: "New patron", level: 1, stewardship: false });
    await this.document.update({ "system.patronage": list });
  }
  static async #onRemovePatron(event, target) {
    const list = foundry.utils.deepClone(this.document._source.system.patronage ?? []);
    list.splice(Number(target.dataset.index), 1);
    await this.document.update({ "system.patronage": list });
  }
  static async #onToggleCondition(event, target) {
    await this.document.toggleStatusEffect(target.dataset.condition);
  }
  static async #onAdjustAP(event, target) {
    const ap = this.document.system.ap;
    const delta = Number(target.dataset.delta);
    await this.document.update({ "system.ap.value": Math.max(0, Math.min(12, ap.value + delta)) });
  }
  static async #onFortuneAP() {
    if (await spendFortune("fortune", `+1 AP for ${this.document.name}`)) {
      await this.document.update({ "system.ap.value": this.document.system.ap.value + 1 });
    }
  }
  static async #onAdjustQuantity(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (item) await item.update({ "system.quantity": Math.max(0, item.system.quantity + Number(target.dataset.delta)) });
  }
  /** Alphabetise one section's items (A→Z; Z→A if already A→Z). Rows can still be dragged into any order afterwards. */
  static async #onAutoSort(event, target) {
    const types = (target.dataset.types ?? "").split(",").filter(Boolean);
    const items = this.document.items.filter(i => types.includes(i.type)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    if (items.length < 2) return;
    const cmp = (a, b) => a.name.localeCompare(b.name, game.i18n.lang, { sensitivity: "base", numeric: true });
    const asc = [...items].sort(cmp);
    const alreadyAsc = asc.every((it, i) => it.id === items[i].id);
    const ordered = alreadyAsc ? asc.reverse() : asc;
    const step = CONST.SORT_INTEGER_DENSITY ?? 100000;
    await this.document.updateEmbeddedDocuments("Item", ordered.map((it, i) => ({ _id: it.id, sort: (i + 1) * step })));
  }
  static async #onClearTokens() { await clearTokens(this.document); }
  static async #onExposeFlames() { await promptFlames(this.document); }
  static async #onDouse() { await douse(this.document); }
  static async #onGeasAdjust(event, target) {
    await this.document.adjustTithe(Number(target.dataset.delta), "adjusted by hand");
  }
  static async #onGeasSunset() {
    // Each sunset: +1 for the Profane Geas, and +1/+2/+3 for every Pacted Imp/Villein/Lord (p.69, p.255).
    const actor = this.document;
    const pact = { imp: 1, villein: 2, lord: 3 };
    const pacted = actor.items.filter(i => i.type === "outsider" && i.system.agreement === "pact");
    const parts = [];
    let total = 0;
    if (actor.system.isNephilim) { total += 1; parts.push("Profane Geas +1"); }
    for (const o of pacted) { const n = pact[o.system.station] ?? 1; total += n; parts.push(`${o.name} +${n}`); }
    if (!total) return ui.notifications.info("Nothing is owed at sunset: no Profane Geas and no Pacted Outsider.");
    await actor.adjustTithe(total, `the sun sets: ${parts.join(", ")}`);
  }
  /** A reckoning: met, it reduces Tithe by its amount; failed, Tithe rises by half that amount, rounded up (p.69). */
  static async #onGeasReckoning() {
    const actor = this.document;
    const result = await foundry.applications.api.DialogV2.wait({
      window: { resizable: true, title: `Reckoning — ${actor.name}`, icon: "ra ra-scroll-unfurled" },
      classes: ["blackbirds", "bb-roll-dialog"], position: { width: 420 },
      content: `<div class="bb-dialog">
        <p class="hint">The patron's demand, however cryptic, is the Fateweaver's to set. Its name stays hidden.</p>
        <div class="form-group"><label>Tithe this reckoning would remove</label><input type="number" name="amount" value="1" min="1" max="30"></div>
        <div class="form-group"><label>What was demanded</label><input type="text" name="demand" placeholder="Turn over the third stone by the ford"></div>
      </div>`,
      buttons: [
        { action: "met", label: "Reckoning met", icon: "ra ra-hand", default: true, callback: (e, b) => ({ met: true, ...new foundry.applications.ux.FormDataExtended(b.form).object }) },
        { action: "failed", label: "Reckoning failed", icon: "ra ra-broken-skull", callback: (e, b) => ({ met: false, ...new foundry.applications.ux.FormDataExtended(b.form).object }) }
      ],
      rejectClose: false
    });
    if (!result) return;
    const amount = Math.max(1, Number(result.amount) || 1);
    const demand = String(result.demand ?? "").trim();
    if (result.met) await actor.adjustTithe(-amount, `reckoning met${demand ? `: ${demand}` : ""}`);
    else await actor.adjustTithe(Math.ceil(amount / 2), `reckoning failed${demand ? `: ${demand}` : ""}`);
  }
  static async #onSetDegradation(event, target) {
    const item = BlackbirdsBaseActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    const next = (item.system.degradation + 1) % 4;
    await item.update({ "system.degradation": next });
  }
}

export class BlackbirdSheet extends BlackbirdsBaseActorSheet {
  static DEFAULT_OPTIONS = { classes: ["blackbird"] };
  static PARTS = { sheet: { template: `systems/${SYSTEM_ID}/templates/actor/blackbird.hbs`, scrollable: [".bb-tab-body"] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    context.tiers = Object.entries(TIERS).map(([k, t]) => ({ value: Number(k), label: t.label, selected: Number(k) === sys.tier }));
    context.pathOptions = { "": "—", ...Object.fromEntries(Object.entries(PATHS).map(([k, p]) => [k, p.label])) };
    context.ancestryOptions = { "": "—", ...ANCESTRIES };
    context.pathRows = [
      { key: "basic", label: "Basic", value: sys.paths.basic },
      { key: "intermediate", label: "Intermediate", value: sys.paths.intermediate },
      { key: "advanced", label: "Advanced", value: sys.paths.advanced }
    ];
    context.currentPathLabel = PATHS[sys.currentPath]?.label ?? "—";
    context.harmonyPips = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ n, filled: sys.alignment.harmony >= n, revelation: [3, 5, 7, 10].includes(n) }));
    context.discordPips = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ n, filled: sys.alignment.discord >= n, revelation: [3, 5, 7, 10].includes(n) }));
    context.patronage = (sys.patronage ?? []).map((p, i) => ({ ...p, index: i }));
    context.geasPips = Array.from({ length: 30 }, (_, i) => ({ n: i + 1, filled: sys.tithe > i, mark: (i + 1) % 10 === 0 }));
    context.fateState = sys.fate.sealed ? "sealed" : !sys.fate.has ? "none" : sys.fate.spent ? "spent" : "ready";
    return context;
  }
}

/** Deleting the Alignment item clears the name it gave the Alignment track. */
export function registerAlignmentHooks() {
  Hooks.on("deleteItem", (item, options, userId) => {
    if (userId !== game.user.id || item.type !== "alignment") return;
    const actor = item.parent;
    if (actor?.type === "blackbird" && actor.system.alignment.name === item.name && !actor.items.some(i => i.type === "alignment")) {
      actor.update({ "system.alignment.name": "" });
    }
  });
}

/** Usual Primary Attribute scores for Antagonists, as in the Zweihänder creature sheet: by Risk Factor Tier. */
export function attributeCycle(riskFactor) {
  return /advanced/i.test(riskFactor ?? "") ? [50, 55] : [40, 45, 50, 35];
}

/** Antagonists: one page, after the Zweihänder creature sheet. */
export class WorldBeingSheet extends BlackbirdsBaseActorSheet {
  static DEFAULT_OPTIONS = { classes: ["worldbeing"], position: { width: 820, height: 860 } };
  static PARTS = { sheet: { template: `systems/${SYSTEM_ID}/templates/actor/worldbeing.hbs`, scrollable: [".bb-wb-body"] } };

  /** Whether the Manual Overrides box is open; kept across redraws. */
  _overridesOpen = false;

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    context.sizeOptions = SIZES;
    context.dodge = sys.printed.dodge || sys.skills.coordination.base;
    context.parry = sys.printed.parry || sys.skills.melee.base;
    context.hasTheurgy = !!(context.outsiders.length || context.vitiations.length || context.spells.length);
    context.attributeCycle = attributeCycle(sys.riskFactor).join(" → ");
    context.overridesOpen = this._overridesOpen;
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const details = this.element.querySelector(".bb-overrides");
    details?.addEventListener("toggle", () => { this._overridesOpen = details.open; });
    if (!this.isEditable) return;
    const actor = this.document;
    const step = (list, current, back) => {
      const i = list.indexOf(current);
      const n = list.length;
      return list[i < 0 ? (back ? n - 1 : 0) : (((i + (back ? -1 : 1)) % n) + n) % n];
    };
    // Right-click an Attribute: cycle the usual scores for its Risk Factor (Shift: backwards).
    this.element.querySelectorAll(".bb-wb-attr[data-attribute]").forEach(el => el.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      const key = el.dataset.attribute;
      const value = step(attributeCycle(actor.system.riskFactor), actor._source.system.attributes[key].value, ev.shiftKey);
      actor.update({ [`system.attributes.${key}.value`]: value });
    }));
    // Right-click a Skill: cycle its Ranks 0 → 3 (Shift: backwards).
    this.element.querySelectorAll(".bb-wb-skill[data-skill]").forEach(el => el.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      const key = el.dataset.skill;
      const value = step([0, 1, 2, 3], actor._source.system.skills[key]?.ranks ?? 0, ev.shiftKey);
      actor.update({ [`system.skills.${key}.ranks`]: value });
    }));
  }
}
