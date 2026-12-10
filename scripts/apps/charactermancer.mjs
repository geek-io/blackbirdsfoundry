/**
 * The Charactermancer: build a Blackbird step by step (pp.41–42), save the draft to chat, let the Fateweaver review it,
 * and make it flesh in the Actors tab. Nothing is saved until Save is pressed; the chat card is the draft's home.
 */
import { SYSTEM_ID, ATTRIBUTES, SKILLS, PATHS, TIERS, ANCESTRIES } from "../config.mjs?v=0.6.4";
import { grantOutsiderVitiations } from "../outsiders.mjs?v=0.6.4";
import {
  STEPS, STATUS, STARTING_RP, ATTRIBUTE_FORMULA, TIER, LINEAGE_LABEL, blankDraft, normalizeDraft, loadCatalog,
  baseAncestry, lineageOf, lineagesFor, innateGifts, choiceGifts, modifierMode, derive, validate, itemCost,
  prerequisiteSkill, rankCost, buildActorData, freeTalentTechnique
} from "./charactermancer-rules.mjs?v=0.6.4";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const FLAG = "charactermancer";
const TEMPLATE = `systems/${SYSTEM_ID}/templates/apps`;
const EDITABLE = ["draft", "review", "changes"];

/** The flag data a chat card carries. */
export const cardData = message => message?.getFlag?.(SYSTEM_ID, FLAG) ?? null;

/** The user a draft belongs to: whoever it was made for, or the card's author. */
const ownerOf = message => cardData(message)?.owner || message?.author?.id || null;

/** May this user open the draft on this card? */
export function canOpen(message, user = game.user) {
  if (!cardData(message)) return false;
  return user.isGM || ownerOf(message) === user.id || message.author?.id === user.id;
}

/* -------------------------------------------- */

export class Charactermancer extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["blackbirds", "bb-charactermancer"],
    tag: "form",
    window: { title: "Charactermancer", icon: "ra ra-quill-ink", resizable: true },
    position: { width: 1000, height: 780 },
    form: { handler: Charactermancer.#onSubmit, submitOnChange: true, closeOnSubmit: false },
    actions: {
      step: Charactermancer.#onStep,
      next: Charactermancer.#onNext,
      ancestry: Charactermancer.#onAncestry,
      path: Charactermancer.#onPath,
      rollAttributes: Charactermancer.#onRollAttributes,
      clearRolls: Charactermancer.#onClearRolls,
      advance: Charactermancer.#onAdvance,
      rank: Charactermancer.#onRank,
      toggleItem: Charactermancer.#onToggleItem,
      slot: Charactermancer.#onSlot,
      addPatron: Charactermancer.#onAddPatron,
      removePatron: Charactermancer.#onRemovePatron,
      addGear: Charactermancer.#onAddGear,
      removeGear: Charactermancer.#onRemoveGear,
      openDoc: Charactermancer.#onOpenDoc,
      pickImage: Charactermancer.#onPickImage,
      save: Charactermancer.#onSave,
      submitReview: Charactermancer.#onSubmitReview,
      withdraw: Charactermancer.#onWithdraw,
      requestChanges: Charactermancer.#onRequestChanges,
      approve: Charactermancer.#onApprove,
      exportActor: Charactermancer.#onExport,
      openActor: Charactermancer.#onOpenActor
    }
  };

  static PARTS = {
    nav: { template: `${TEMPLATE}/charactermancer-nav.hbs` },
    body: { template: `${TEMPLATE}/charactermancer-body.hbs`, scrollable: [".bb-cm-body", ".bb-cm-gear-list"] },
    footer: { template: `${TEMPLATE}/charactermancer-footer.hbs` }
  };

  /** Open a draft from its chat card, or a new one. One window per card. */
  static async open({ messageId = null } = {}) {
    const message = messageId ? game.messages.get(messageId) : null;
    if (messageId && !message) return ui.notifications.warn("That Charactermancer card no longer exists.");
    if (message && !canOpen(message)) return ui.notifications.warn("Only the Blackbird's player or the Fateweaver may open this draft.");
    const existing = message ? Charactermancer.forMessage(message.id) : null;
    if (existing) return existing.render({ force: true });
    const app = new Charactermancer({ id: `bb-charactermancer-${foundry.utils.randomID(8)}`, message });
    await app.render({ force: true });
    return app;
  }

  constructor({ message = null, ...options } = {}) {
    super(options);
    this.#messageId = message?.id ?? null;
    this.#load(message);
  }

  #messageId;
  #catalog = null;
  draft = blankDraft();
  status = "draft";
  revision = 0;
  owner = game.user.id;
  actorUuid = "";
  history = [];
  step = "concept";
  dirty = false;
  #gearFilter = "";

  get message() { return this.#messageId ? game.messages.get(this.#messageId) : null; }
  get messageId() { return this.#messageId; }

  /** The open window editing this card, if any. */
  static forMessage(messageId) {
    for (const app of foundry.applications.instances.values()) if (app instanceof Charactermancer && app.messageId === messageId) return app;
    return null;
  }

  get title() {
    return `Charactermancer — ${this.draft.name?.trim() || "a new Blackbird"}${this.dirty ? " •" : ""}`;
  }

  #load(message) {
    const data = cardData(message);
    if (!data) {
      this.draft = blankDraft();
      this.status = "draft";
      this.revision = 0;
      this.owner = game.user.id;
      this.actorUuid = "";
      this.history = [];
      return;
    }
    this.draft = normalizeDraft(data.draft);
    this.status = data.status ?? "draft";
    this.revision = data.revision ?? 0;
    this.owner = ownerOf(message);
    this.actorUuid = data.actorUuid ?? "";
    this.history = foundry.utils.deepClone(data.history ?? []);
    this.dirty = false;
  }

  /** Reload from the card after someone else saved it (unless there are unsaved edits here). */
  refreshFromMessage() {
    const message = this.message;
    if (!message) return;
    const data = cardData(message);
    if ((data?.revision ?? 0) === this.revision) return;
    if (this.dirty) {
      ui.notifications.warn(`${this.draft.name || "This draft"} was saved elsewhere; your unsaved changes here will overwrite it if you save.`);
      // Keep the unsaved edits, but follow the card's status (submitted, withdrawn, approved) so the buttons are right.
      if (data?.status && data.status !== this.status) {
        this.status = data.status;
        this.history = foundry.utils.deepClone(data.history ?? this.history);
        this.render();
      }
      return;
    }
    this.#load(message);
    this.render();
  }

  /* -------------------------------------------- */
  /*  Permissions                                  */
  /* -------------------------------------------- */

  get isGM() { return game.user.isGM; }
  get isOwner() { return this.owner === game.user.id; }
  /** The player edits until the Fateweaver approves; the Fateweaver may always edit, until it is made flesh. */
  get canEdit() {
    if (this.status === "exported") return false;
    return this.isGM || (this.isOwner && EDITABLE.includes(this.status));
  }

  /* -------------------------------------------- */
  /*  Rendering                                    */
  /* -------------------------------------------- */

  async _prepareContext(options) {
    this.#catalog ??= await loadCatalog();
    const cat = this.#catalog;
    const draft = this.draft;
    const d = derive(cat, draft);
    const v = validate(cat, draft, d);
    const issuesFor = step => ({ errors: v.errors.filter(e => e.step === step).length, warnings: v.warnings.filter(e => e.step === step).length });
    const steps = STEPS.map((s, i) => ({ ...s, n: i + 1, active: s.key === this.step, ...issuesFor(s.key) }));
    const context = {
      draft, d, v, steps, step: this.step, stepIndex: STEPS.findIndex(s => s.key === this.step),
      is: Object.fromEntries(STEPS.map(s => [s.key, s.key === this.step])),
      isGM: this.isGM, isOwner: this.isOwner, canEdit: this.canEdit, dirty: this.dirty,
      status: this.status, statusInfo: STATUS[this.status] ?? STATUS.draft, saved: !!this.message,
      ownerName: game.users.get(this.owner)?.name ?? "Unknown", actorUuid: this.actorUuid,
      startingRP: STARTING_RP, tier: TIER, isLast: this.step === STEPS.at(-1).key
    };
    const builder = {
      concept: this.#conceptContext, ancestry: this.#ancestryContext, attributes: this.#attributesContext,
      path: this.#pathContext, rewards: this.#rewardsContext, threading: this.#threadingContext, review: this.#reviewContext
    }[this.step];
    Object.assign(context, await builder.call(this, cat, draft, d, v));
    return context;
  }

  async _preparePartContext(partId, context) {
    context.partId = partId;
    return context;
  }

  #conceptContext(cat, draft) {
    return {
      canBrowse: game.user.can("FILES_BROWSE"),
      portrait: draft.img || "icons/svg/mystery-man.svg"
    };
  }

  #ancestryContext(cat, draft, d) {
    const key = draft.ancestry;
    const base = baseAncestry(cat, draft);
    const ancestries = cat.bases.map(a => {
      const k = a.system.ancestry || a.name.toLowerCase();
      return { key: k, uuid: a.uuid, name: a.name, img: a.img, selected: k === key, modifierText: a.system.modifierText, boons: a.system.boons, banes: a.system.banes, fateless: a.system.fate === false };
    });
    const mode = modifierMode(draft);
    const lineage = lineageOf(cat, draft);
    const fixed = base ? Object.fromEntries(Object.entries(base.system.modifiers ?? {})) : {};
    const modRows = Object.entries(ATTRIBUTES).map(([k, cfg]) => {
      const choice = Math.sign(Number(draft.mods?.[k]) || 0);
      return {
        key: k, label: cfg.label, abbr: cfg.abbr, choice, fixed: fixed[k] ?? 0,
        lineage: mode === "lineage" ? lineage?.system.modifiers?.[k] ?? 0 : 0,
        total: d.mods[k], locked: mode === "one" && (fixed[k] ?? 0) !== 0,
        options: [1, 0, -1].map(n => ({ value: n, label: n > 0 ? "+1" : n < 0 ? "−1" : "—", selected: n === choice }))
      };
    });
    const innate = innateGifts(cat, draft);
    const choice = choiceGifts(cat, draft);
    const opt = (list, chosen) => list?.map(e => ({ uuid: e.uuid, name: e.name, selected: e.uuid === chosen })) ?? null;
    return {
      ancestries, base, mode, modRows,
      lineageLabel: LINEAGE_LABEL[key] ?? "", lineages: lineagesFor(cat, key).map(l => ({ uuid: l.uuid, name: l.name, selected: l.uuid === draft.lineage, text: l.system.modifierText || l.system.boons })),
      lineage, innateBoons: innate.boons, innateBanes: innate.banes,
      boonChoices: opt(choice.boon, draft.boon), baneChoices: opt(choice.bane, draft.bane),
      chosenBoon: cat.byUuid.get(draft.boon), chosenBane: cat.byUuid.get(draft.bane),
      plusCount: modRows.filter(r => r.choice > 0).length, minusCount: modRows.filter(r => r.choice < 0).length,
      needPlus: mode === "all" ? 3 : 1, fateNote: base ? (base.system.fate === false ? "Fateless: this Blackbird has no Fate to spend." : key === "human" ? "Humans receive a Fate amulet at the First Threading." : "") : ""
    };
  }

  #attributesContext(cat, draft, d) {
    const rows = Object.values(d.attributes);
    return { rows, rolls: draft.rolls, formula: ATTRIBUTE_FORMULA, rolledBy: draft.rolls?._by, rolledAt: draft.rolls?._at ? new Date(draft.rolls._at).toLocaleString() : "" };
  }

  #pathContext(cat, draft) {
    const paths = Object.entries(PATHS).map(([key, p]) => {
      const item = cat.paths.find(e => e.system.key === key);
      return {
        key, label: p.label, abbr: p.abbr, selected: key === draft.path, uuid: item?.uuid, img: item?.img,
        bonuses: p.bonuses.map(b => ATTRIBUTES[b].abbr).join(", "), skills: p.skills.map(s => SKILLS[s].label).join(", "),
        trappings: item?.system.trappings ?? ""
      };
    });
    const selected = paths.find(p => p.selected);
    const gear = cat.gear.map(g => ({ uuid: g.uuid, name: g.name, img: g.img, type: g.type, patronage: g.system.patronage ?? 0, category: g.system.category || g.type, search: `${g.name} ${g.system.category || g.type}`.toLowerCase() }));
    const trappings = draft.trappings.map((t, i) => ({ ...t, index: i }));
    return { paths, selected, gear, trappings, gearFilter: this.#gearFilter };
  }

  #rewardsContext(cat, draft, d) {
    const path = PATHS[draft.path];
    const advances = Object.values(d.attributes).map(a => ({ ...a, canAdd: a.advances < TIER.maxAdvances, canRemove: a.advances > 0 }));
    const skills = Object.entries(SKILLS).map(([k, s]) => ({
      key: k, label: s.label, abbr: ATTRIBUTES[s.attribute].abbr, rank: draft.ranks[k] || 0, unlocked: !!path?.skills.includes(k), cost: rankCost(draft, k)
    }));
    const row = e => ({
      uuid: e.uuid, name: e.name, img: e.img, cost: itemCost(e), prerequisite: e.system.prerequisite,
      free: d.free.talent === e.uuid || d.free.technique === e.uuid,
      chosen: draft.talents.includes(e.uuid) || draft.techniques.includes(e.uuid),
      slottedTalent: draft.slotted.talent === e.uuid, slottedTechnique: draft.slotted.technique === e.uuid, slottedAcc: draft.slotted.accouterment === e.uuid,
      kind: e.system.kind || "path", accEligible: ["weapon", "servitor"].includes(e.system.kind), ready: (() => {
        const skill = prerequisiteSkill(e);
        return !skill || (draft.ranks[skill] || 0) > 0;
      })()
    });
    const byName = (a, b) => a.name.localeCompare(b.name);
    const talents = cat.talents.filter(t => t.system.path === draft.path && t.system.tier === 1).sort(byName).map(row);
    const pathTechniques = cat.techniques.filter(t => (t.system.kind || "path") === "path" && t.system.path === draft.path && t.system.tier === 1).sort(byName).map(row);
    const weaponTechniques = cat.techniques.filter(t => t.system.kind === "weapon").sort(byName).map(row);
    const servitorTechniques = cat.techniques.filter(t => t.system.kind === "servitor").sort(byName).map(row);
    const imps = cat.imps.slice().sort(byName).map(e => ({ uuid: e.uuid, name: e.name, img: e.img, chosen: draft.outsiders.includes(e.uuid), domains: e.system.domains }));
    const patronage = draft.patronage.map((p, i) => ({ ...p, index: i, cost: 3 * (Number(p.level) || 0) }));
    const spells = cat.spells.slice().sort(byName).map(e => ({ uuid: e.uuid, name: e.name, img: e.img, chosen: draft.spells.includes(e.uuid) }));
    return {
      path, advances, skills, talents, pathTechniques, weaponTechniques, servitorTechniques, imps, patronage, spells,
      spellsFree: d.spellsFree, freeTalentTechnique: freeTalentTechnique(),
      maxSkills: d.secondary?.skillImprovements ?? "—", outsiderFreeUsed: draft.outsiders.length > 0
    };
  }

  #threadingContext(cat, draft) {
    const alignments = cat.alignments.slice().sort((a, b) => a.name.localeCompare(b.name)).map(a => ({ name: a.name, uuid: a.uuid, selected: a.name === draft.threading.alignment }));
    const alignment = cat.alignments.find(a => a.name === draft.threading.alignment);
    const players = game.users.filter(u => !u.isGM || u.id === this.owner).map(u => ({ id: u.id, name: u.name, selected: u.id === this.owner }));
    const base = baseAncestry(cat, draft);
    return { alignments, alignment, players, isHuman: draft.ancestry === "human", fateless: base?.system.fate === false, notes: draft.threading.notes };
  }

  #reviewContext(cat, draft, d, v) {
    const base = baseAncestry(cat, draft);
    const lineage = lineageOf(cat, draft);
    const innate = innateGifts(cat, draft);
    const names = list => list.map(u => cat.byUuid.get(u)?.name).filter(Boolean);
    const skills = Object.entries(draft.ranks).filter(([, r]) => r > 0).map(([k, r]) => `${SKILLS[k].label} ${r}`);
    const errorsByStep = STEPS.map(s => ({ ...s, errors: v.errors.filter(e => e.step === s.key), warnings: v.warnings.filter(e => e.step === s.key) }))
      .filter(s => s.errors.length || s.warnings.length);
    return {
      summary: {
        ancestry: [base?.name, lineage?.name].filter(Boolean).join(" · "),
        boons: [...innate.boons.map(b => b.name), cat.byUuid.get(draft.boon)?.name].filter(Boolean).join(", "),
        banes: [...innate.banes.map(b => b.name), cat.byUuid.get(draft.bane)?.name].filter(Boolean).join(", "),
        path: PATHS[draft.path]?.label ?? "", skills: skills.join(", "),
        talents: names(draft.talents).join(", "), techniques: names(draft.techniques).join(", "),
        outsiders: names(draft.outsiders).join(", "),
        spells: names(draft.spells).join(", "),
        patronage: draft.patronage.map(p => `${p.name || "?"} ${p.level}`).join(", "),
        trappings: draft.trappings.map(t => `${t.name}${t.qty > 1 ? ` ×${t.qty}` : ""}`).join(", ")
      },
      errorsByStep, clean: !v.errors.length,
      history: this.history.slice().reverse().map(h => ({ ...h, label: STATUS[h.status]?.label ?? h.status, when: new Date(h.time).toLocaleString(), user: game.users.get(h.user)?.name ?? "?" }))
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    // Gear search filters the list in place, without a re-render.
    const search = this.element.querySelector(".bb-cm-gear-search");
    if (search) {
      const apply = () => {
        const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
        this.#gearFilter = search.value;
        this.element.querySelectorAll(".bb-cm-gear-list [data-search]").forEach(el => {
          el.hidden = words.length ? !words.every(w => el.dataset.search.includes(w)) : false;
        });
      };
      search.addEventListener("input", apply);
      apply();
    }
    this.window.title.textContent = this.title;
  }

  /* -------------------------------------------- */
  /*  Editing                                      */
  /* -------------------------------------------- */

  #touch() {
    this.dirty = true;
    return this.render();
  }

  /** Paths a form field may write, and who may write them. */
  static #FIELDS = [
    [/^name$|^img$|^languages$|^biography$|^details\.\w+$/, "edit"],
    [/^lineage$|^boon$|^bane$|^mods\.\w+$/, "edit"],
    [/^trappings\.\d+\.qty$/, "edit"],
    [/^patronage\.\d+\.(name|level)$/, "edit"],
    [/^rolls\.\w+\.total$/, "gm"],
    [/^threading\.(alignment|dooming|notes)$/, "gm"],
    [/^owner$/, "gm"]
  ];

  static async #onSubmit(event, form, formData) {
    if (!this.canEdit) return;
    let changed = false;
    for (const [key, raw] of Object.entries(formData.object)) {
      const rule = Charactermancer.#FIELDS.find(([re]) => re.test(key));
      if (!rule) continue;
      if (rule[1] === "gm" && !this.isGM) continue;
      let value = raw;
      if (key === "owner") {
        if (value && value !== this.owner) { this.owner = value; changed = true; }
        continue;
      }
      if (/^mods\./.test(key)) value = Math.sign(Number(value) || 0);
      if (/\.(qty|level)$/.test(key)) value = Math.max(1, Math.min(key.endsWith("level") ? 10 : 999, Number(value) || 1));
      if (/^rolls\./.test(key)) {
        if (!this.draft.rolls) continue;
        value = Math.max(0, Math.min(200, Number(value) || 0));
      }
      if (foundry.utils.getProperty(this.draft, key) === value) continue;
      foundry.utils.setProperty(this.draft, key, value);
      changed = true;
    }
    if (changed) return this.#touch();
  }

  static #onStep(event, target) {
    this.step = target.dataset.step;
    this.render();
  }

  static #onNext(event, target) {
    const i = STEPS.findIndex(s => s.key === this.step) + Number(target.dataset.dir || 1);
    if (STEPS[i]) {
      this.step = STEPS[i].key;
      this.render();
    }
  }

  static #onAncestry(event, target) {
    if (!this.canEdit) return;
    const key = target.dataset.key;
    if (this.draft.ancestry === key) return;
    Object.assign(this.draft, { ancestry: key, lineage: "", boon: "", bane: "" });
    for (const k of Object.keys(this.draft.mods)) this.draft.mods[k] = 0;
    return this.#touch();
  }

  static #onPath(event, target) {
    if (!this.canEdit) return;
    const key = target.dataset.key;
    if (this.draft.path === key) return;
    this.draft.path = key;
    // Path Talents and Techniques of another Path no longer fit.
    const cat = this.#catalog;
    const keep = u => {
      const e = cat.byUuid.get(u);
      return e && (!e.system.path || e.system.path === key) && (e.type === "talent" ? true : (e.system.kind || "path") !== "path" || e.system.path === key);
    };
    this.draft.talents = this.draft.talents.filter(keep);
    this.draft.techniques = this.draft.techniques.filter(keep);
    this.#cleanSlots();
    return this.#touch();
  }

  /** Roll 2d10+35 for each Primary Attribute, in the open, once. */
  static async #onRollAttributes() {
    if (!this.canEdit) return;
    if (this.draft.rolls && !this.isGM) return ui.notifications.warn("The Primary Attributes are already rolled. Ask the Fateweaver to clear them.");
    const rolls = {};
    const list = [];
    for (const [k, cfg] of Object.entries(ATTRIBUTES)) {
      const roll = await new Roll(ATTRIBUTE_FORMULA).evaluate();
      rolls[k] = { total: roll.total, dice: roll.dice[0]?.results.map(r => r.result) ?? [] };
      list.push({ roll, label: cfg.label, abbr: cfg.abbr });
    }
    rolls._by = game.user.name;
    rolls._at = Date.now();
    this.draft.rolls = rolls;
    const whisper = [...new Set([...game.users.filter(u => u.isGM).map(u => u.id), this.owner, game.user.id])];
    await ChatMessage.create({
      speaker: { alias: this.draft.name?.trim() || "Charactermancer" },
      whisper,
      rolls: list.map(l => l.roll),
      content: `<div class="bb-card bb-cm-rolls"><header><h3><i class="fa-solid fa-dice-d20"></i> Primary Attributes</h3><span class="bb-sub">${esc(this.draft.name || "A new Blackbird")} · ${ATTRIBUTE_FORMULA} each</span></header>
        <table>${list.map(l => `<tr><th>${esc(l.label)}</th><td>${l.roll.dice[0].results.map(r => r.result).join(" + ")} + 35</td><td class="bb-cm-roll-total">${l.roll.total}</td><td>[${Math.floor(l.roll.total / 10)}]</td></tr>`).join("")}</table></div>`
    });
    return this.#touch();
  }

  static async #onClearRolls() {
    if (!this.isGM || !this.draft.rolls) return;
    const ok = await DialogV2.confirm({ window: { resizable: true, title: "Clear the rolls?" }, content: "<p>Let the player roll the seven Primary Attributes again?</p>" });
    if (!ok) return;
    this.draft.rolls = null;
    return this.#touch();
  }

  static #onAdvance(event, target) {
    if (!this.canEdit) return;
    const k = target.dataset.key;
    const n = (Number(this.draft.advances[k]) || 0) + Number(target.dataset.dir);
    if (n < 0 || n > TIER.maxAdvances) return;
    this.draft.advances[k] = n;
    return this.#touch();
  }

  static #onRank(event, target) {
    if (!this.canEdit) return;
    const k = target.dataset.key;
    this.draft.ranks[k] = (this.draft.ranks[k] || 0) >= TIER.maxRanks ? 0 : TIER.maxRanks;
    // A Weapon or Servitor Technique cannot stay without its Skill Rank.
    if (!this.draft.ranks[k]) {
      const cat = this.#catalog;
      this.draft.techniques = this.draft.techniques.filter(u => prerequisiteSkill(cat.byUuid.get(u)) !== k);
      this.#cleanSlots();
    }
    return this.#touch();
  }

  static #onToggleItem(event, target) {
    if (!this.canEdit) return;
    const uuid = target.dataset.uuid;
    const list = target.dataset.list;
    const arr = this.draft[list];
    if (!Array.isArray(arr)) return;
    const i = arr.indexOf(uuid);
    if (i >= 0) arr.splice(i, 1);
    else {
      const entry = this.#catalog.byUuid.get(uuid);
      const skill = prerequisiteSkill(entry);
      if (skill && !(this.draft.ranks[skill] > 0)) return ui.notifications.warn(`${entry.name} needs 1 Skill Rank in ${SKILLS[skill].label} first.`);
      arr.push(uuid);
      // The first Talent and Technique are slotted for you.
      if (list === "talents" && !this.draft.slotted.talent) this.draft.slotted.talent = uuid;
      if (list === "techniques") {
        const acc = ["weapon", "servitor"].includes(entry?.system.kind);
        if (acc && !this.draft.slotted.accouterment) this.draft.slotted.accouterment = uuid;
        else if (!acc && !this.draft.slotted.technique) this.draft.slotted.technique = uuid;
      }
    }
    this.#cleanSlots();
    return this.#touch();
  }

  /** Choose which Talent / Technique occupies each slot at the first Weaving. */
  static #onSlot(event, target) {
    if (!this.canEdit) return;
    const { slot, uuid } = target.dataset;
    this.draft.slotted[slot] = this.draft.slotted[slot] === uuid ? "" : uuid;
    // One item, one slot.
    for (const other of Object.keys(this.draft.slotted)) if (other !== slot && this.draft.slotted[other] === uuid) this.draft.slotted[other] = "";
    return this.#touch();
  }

  #cleanSlots() {
    const s = this.draft.slotted;
    if (!this.draft.talents.includes(s.talent)) s.talent = "";
    if (!this.draft.techniques.includes(s.technique)) s.technique = "";
    if (!this.draft.techniques.includes(s.accouterment)) s.accouterment = "";
  }

  static #onAddPatron() {
    if (!this.canEdit) return;
    this.draft.patronage.push({ name: "", level: 1 });
    return this.#touch();
  }

  static #onRemovePatron(event, target) {
    if (!this.canEdit) return;
    this.draft.patronage.splice(Number(target.dataset.index), 1);
    return this.#touch();
  }

  static #onAddGear(event, target) {
    if (!this.canEdit) return;
    const entry = this.#catalog.byUuid.get(target.dataset.uuid);
    if (!entry) return;
    const have = this.draft.trappings.find(t => t.uuid === entry.uuid);
    if (have) have.qty = (Number(have.qty) || 1) + 1;
    else this.draft.trappings.push({ uuid: entry.uuid, name: entry.name, img: entry.img, qty: 1 });
    return this.#touch();
  }

  static #onRemoveGear(event, target) {
    if (!this.canEdit) return;
    this.draft.trappings.splice(Number(target.dataset.index), 1);
    return this.#touch();
  }

  static async #onOpenDoc(event, target) {
    const doc = await fromUuid(target.dataset.uuid);
    doc?.sheet?.render(true);
  }

  static #onPickImage() {
    if (!this.canEdit) return;
    const FP = foundry.applications.apps.FilePicker.implementation;
    new FP({ type: "image", current: this.draft.img, callback: path => { this.draft.img = path; this.#touch(); } }).browse();
  }

  /* -------------------------------------------- */
  /*  Saving, review and export                    */
  /* -------------------------------------------- */

  /** Write the draft to its chat card (made on first save). */
  async #save(status = this.status, note = "") {
    let message = this.message;
    if (message && (cardData(message)?.revision ?? 0) !== this.revision && !this.isGM) {
      const ok = await DialogV2.confirm({ window: { resizable: true, title: "Saved elsewhere" }, content: "<p>This draft was saved by someone else since you opened it. Overwrite their version?</p>" });
      if (!ok) return null;
    }
    const prev = this.status;
    this.status = status;
    if (status !== prev || !message) this.history.push({ status, user: game.user.id, time: Date.now(), note });
    this.revision += 1;
    const data = {
      draft: foundry.utils.deepClone(this.draft), status: this.status, revision: this.revision,
      owner: this.owner, actorUuid: this.actorUuid, history: this.history, savedBy: game.user.id, savedAt: Date.now()
    };
    const content = await this.#cardHTML(data);
    const whisper = [...new Set([...game.users.filter(u => u.isGM).map(u => u.id), this.owner])];
    if (message && message.canUserModify(game.user, "update")) {
      await message.update({ content, whisper, [`flags.${SYSTEM_ID}.${FLAG}`]: data });
    } else {
      if (message) ui.notifications.info("You cannot change that card, so the draft is saved to a new one.");
      message = await ChatMessage.create({
        speaker: { alias: this.draft.name?.trim() || "Charactermancer" }, whisper, content,
        flags: { [SYSTEM_ID]: { [FLAG]: data } }
      });
      this.#messageId = message.id;
    }
    this.dirty = false;
    this.render();
    return message;
  }

  async #cardHTML(data) {
    const cat = this.#catalog ??= await loadCatalog();
    const d = derive(cat, data.draft);
    const v = validate(cat, data.draft, d);
    const base = baseAncestry(cat, data.draft);
    const lineage = lineageOf(cat, data.draft);
    return foundry.applications.handlebars.renderTemplate(`${TEMPLATE}/charactermancer-card.hbs`, {
      draft: data.draft, img: data.draft.img || "icons/svg/mystery-man.svg",
      status: STATUS[data.status] ?? STATUS.draft, statusKey: data.status,
      ancestry: [base?.name, lineage?.name].filter(Boolean).join(" · "), path: PATHS[data.draft.path]?.label ?? "",
      bonuses: d.rolled ? Object.values(d.attributes).map(a => ({ abbr: a.abbr, bonus: a.bonus })) : null,
      rp: d.rp, errors: v.errors.length, warnings: v.warnings.length,
      owner: game.users.get(data.owner)?.name ?? "", savedBy: game.user.name,
      note: data.history.at(-1)?.note ?? ""
    });
  }

  static async #onSave() {
    if (!this.canEdit) return;
    await this.#save(this.status === "changes" ? "draft" : this.status);
    ui.notifications.info(`${this.draft.name || "The Blackbird"} is saved to chat.`);
  }

  static async #onSubmitReview() {
    if (!this.canEdit) return;
    const v = validate(this.#catalog, this.draft);
    if (v.errors.length) {
      const ok = await DialogV2.confirm({ window: { resizable: true, title: "Submit with problems?" }, content: `<p>${v.errors.length} problem${v.errors.length === 1 ? "" : "s"} remain (see Review). Submit to the Fateweaver anyway?</p>` });
      if (!ok) return;
    }
    await this.#save("review", "Submitted for review");
    ui.notifications.info("Submitted to the Fateweaver for review.");
  }

  static async #onWithdraw() {
    if (!this.isOwner || this.status !== "review") return;
    await this.#save("draft", "Withdrawn from review");
  }

  static async #onRequestChanges() {
    if (!this.isGM) return;
    const note = await DialogV2.prompt({
      window: { resizable: true, title: "Request changes" },
      content: `<div class="bb-dialog"><p>What should the player change? (Shown on the card and in First Threading.)</p><textarea name="note" rows="5" style="width:100%">${esc(this.draft.threading.notes)}</textarea></div>`,
      ok: { label: "Send back", callback: (e, b) => b.form.elements.note.value }, rejectClose: false
    });
    if (note === null || note === undefined) return;
    this.draft.threading.notes = note;
    await this.#save("changes", note);
  }

  static async #onApprove() {
    if (!this.isGM) return;
    // Only a Blackbird out for review can be approved. Check the card itself: the player may have withdrawn it
    // since this window was opened.
    const live = cardData(this.message)?.status ?? "draft";
    if (live !== "review") {
      if (live !== this.status) { this.status = live; this.history = foundry.utils.deepClone(cardData(this.message)?.history ?? this.history); this.render(); }
      return ui.notifications.warn(live === "draft" && this.history.at(-1)?.note === "Withdrawn from review"
        ? "The player withdrew this Blackbird from review. It can be approved once they submit it again."
        : "Only a Blackbird submitted for review can be approved.");
    }
    const v = validate(this.#catalog, this.draft);
    if (v.errors.length) {
      const ok = await DialogV2.confirm({ window: { resizable: true, title: "Approve with problems?" }, content: `<p>${v.errors.length} problem${v.errors.length === 1 ? "" : "s"} remain. Approve anyway?</p>` });
      if (!ok) return;
    }
    await this.#save("approved", "Approved");
  }

  /** Make the Blackbird flesh: create the Actor, owned by its player. */
  static async #onExport() {
    if (!this.isGM) return ui.notifications.warn("Only the Fateweaver may bring a Blackbird into the Actors tab.");
    if (this.status !== "approved") {
      const ok = await DialogV2.confirm({ window: { resizable: true, title: "Not yet approved" }, content: "<p>This Blackbird has not been approved. Create the Actor anyway?</p>" });
      if (!ok) return;
    }
    const { data, outsiders } = await buildActorData(this.#catalog, this.draft, this.owner);
    const actor = await Actor.implementation.create(data);
    if (!actor) return;
    for (const uuid of outsiders) {
      const src = await fromUuid(uuid);
      if (src) await grantOutsiderVitiations(actor, src);
    }
    this.actorUuid = actor.uuid;
    await this.#save("exported", `Made flesh as ${actor.name}`);
    ui.notifications.info(`${actor.name} has joined the Actors tab, owned by ${game.users.get(this.owner)?.name ?? "the player"}.`);
    actor.sheet.render(true);
  }

  static async #onOpenActor() {
    const actor = this.actorUuid ? await fromUuid(this.actorUuid) : null;
    if (!actor) return ui.notifications.warn("That Actor no longer exists.");
    if (!actor.testUserPermission(game.user, "OBSERVER")) return ui.notifications.warn("You cannot see that Actor yet.");
    actor.sheet.render(true);
  }

  /** Unsaved edits are lost on close: ask first. */
  async close(options = {}) {
    if (this.dirty && !options.force) {
      const choice = await DialogV2.wait({
        window: { resizable: true, title: "Unsaved changes" }, content: `<p>${esc(this.draft.name || "This Blackbird")} has unsaved changes.</p>`,
        buttons: [
          { action: "save", label: "Save to chat", icon: "fa-solid fa-floppy-disk", default: true },
          { action: "discard", label: "Discard", icon: "fa-solid fa-trash" },
          { action: "cancel", label: "Keep editing", icon: "fa-solid fa-xmark" }
        ], rejectClose: false
      });
      if (!choice || choice === "cancel") return this;
      if (choice === "save") await this.#save(this.status === "changes" ? "draft" : this.status);
    }
    return super.close(options);
  }
}

/* -------------------------------------------- */
/*  Launcher and hooks                           */
/* -------------------------------------------- */

/** The drafts this user may open, newest first. */
export function visibleDrafts() {
  return game.messages.filter(m => canOpen(m)).sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

/** Start a new Blackbird, or reopen a saved draft. */
export async function openLauncher() {
  const drafts = visibleDrafts();
  if (!drafts.length) return Charactermancer.open();
  const rows = drafts.map(m => {
    const data = cardData(m);
    const st = STATUS[data.status] ?? STATUS.draft;
    return `<li class="bb-cm-launch-row" data-message-id="${m.id}">
      <img src="${esc(data.draft?.img || "icons/svg/mystery-man.svg")}" alt="">
      <span class="bb-cm-launch-name">${esc(data.draft?.name || "Nameless Blackbird")}</span>
      <span class="bb-cm-launch-owner">${esc(game.users.get(data.owner)?.name ?? m.author?.name ?? "")}</span>
      <span class="bb-cm-status ${data.status}"><i class="${st.icon}"></i> ${st.label}</span></li>`;
  }).join("");
  await DialogV2.wait({
    window: { resizable: true, title: "Charactermancer", icon: "ra ra-quill-ink" }, classes: ["blackbirds", "bb-cm-launcher"], position: { width: 520 },
    content: `<p>Begin a new Blackbird, or open a saved draft:</p><ol class="bb-cm-launch-list">${rows}</ol>`,
    buttons: [{ action: "new", label: "Begin a new Blackbird", icon: "ra ra-quill-ink", default: true, callback: () => Charactermancer.open() }],
    render: (event, dialog) => {
      dialog.element.querySelectorAll(".bb-cm-launch-row").forEach(li => li.addEventListener("click", () => {
        Charactermancer.open({ messageId: li.dataset.messageId });
        dialog.close();
      }));
    },
    rejectClose: false
  });
}

export function registerCharactermancerHooks() {
  // Actors tab: the way in.
  Hooks.on("renderActorDirectory", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector(".bb-open-charactermancer")) return;
    const target = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
    if (!target) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bb-open-charactermancer";
    btn.innerHTML = `<i class="ra ra-quill-ink"></i> Charactermancer`;
    btn.addEventListener("click", ev => { ev.preventDefault(); openLauncher(); });
    target.append(btn);
  });
  // The chat card's button.
  Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!cardData(message)) return;
    html.querySelectorAll("[data-bb-cm]").forEach(btn => {
      if (!canOpen(message)) { btn.remove(); return; }
      btn.addEventListener("click", ev => {
        ev.preventDefault();
        if (btn.dataset.bbCm === "actor") {
          const uuid = cardData(message).actorUuid;
          return uuid && fromUuid(uuid).then(a => a?.testUserPermission(game.user, "OBSERVER") ? a.sheet.render(true) : ui.notifications.warn("You cannot see that Actor yet."));
        }
        Charactermancer.open({ messageId: message.id });
      });
    });
  });
  // Someone else saved the card: refresh an open, unchanged window.
  Hooks.on("updateChatMessage", message => {
    if (!cardData(message)) return;
    Charactermancer.forMessage(message.id)?.refreshFromMessage();
  });
}
