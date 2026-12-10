import {
  SYSTEM_ID, ATTRIBUTES, PATHS, DIFFICULTIES, DAMAGE_ATTRIBUTES, DEGRADATION, OUTSIDER_STATIONS, AGREEMENTS,
  INJURY_SEVERITY, TECHNIQUE_KINDS, ANCESTRIES, TIERS, OUTSIDER_KNOWLEDGE
} from "../config.mjs?v=0.6.4";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const TextEditor = () => foundry.applications.ux.TextEditor.implementation;

export class BlackbirdsItemSheet extends HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["blackbirds", "bb-sheet", "item"],
    position: { width: 600, height: 680 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      addAbility: BlackbirdsItemSheet.#onAddAbility,
      removeAbility: BlackbirdsItemSheet.#onRemoveAbility,
      openGrant: BlackbirdsItemSheet.#onOpenGrant,
      toggleGrant: BlackbirdsItemSheet.#onToggleGrant,
      removeGrant: BlackbirdsItemSheet.#onRemoveGrant
    }
  };

  static PARTS = { sheet: { template: `systems/${SYSTEM_ID}/templates/item/item.hbs`, scrollable: [".bb-item-body"] } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.document;
    context.item = item;
    context.system = item.system;
    context.editable = this.isEditable;
    context.type = item.type;
    context.typeLabel = game.i18n.localize(`TYPES.Item.${item.type}`);
    context.is = Object.fromEntries(["weapon", "armor", "shield", "trapping", "talent", "technique", "boon", "bane", "ancestry", "path", "alignment", "vitiation", "spell", "outsider", "trait", "injury"].map(t => [t, item.type === t]));
    context.physical = ["weapon", "armor", "shield", "trapping"].includes(item.type);
    context.options = {
      skill: { melee: "Melee", ranged: "Ranged" },
      edge: { "": "Guess from the name", edged: "Edged (Bleeding)", blunt: "Blunt (Shattering)", none: "Neither" },
      damageAttribute: DAMAGE_ATTRIBUTES,
      degradation: Object.fromEntries(DEGRADATION.map((d, i) => [i, d])),
      path: { "": "—", ...Object.fromEntries(Object.entries(PATHS).map(([k, p]) => [k, p.label])) },
      tier: Object.fromEntries(Object.entries(TIERS).map(([k, t]) => [k, t.label])),
      difficulty: Object.fromEntries(Object.entries(DIFFICULTIES).map(([k, d]) => [k, `${d.label} (${d.mod >= 0 ? "+" : ""}${d.mod}%)`])),
      station: OUTSIDER_STATIONS,
      agreement: AGREEMENTS,
      knowledge: Object.fromEntries(Object.entries(OUTSIDER_KNOWLEDGE).map(([k, v]) => [k, `${v.label} (${v.mod >= 0 ? "+" : ""}${v.mod}%)`])),
      severity: INJURY_SEVERITY,
      kind: TECHNIQUE_KINDS,
      ancestry: { "": "—", ...ANCESTRIES }
    };
    context.attributeMods = Object.entries(ATTRIBUTES).map(([k, a]) => ({ key: k, label: a.label, value: item.system.modifiers?.[k] ?? 0 }));
    const enrich = s => TextEditor().enrichHTML(s ?? "", { relativeTo: item, secrets: item.isOwner });
    context.abilities = await Promise.all((item.system.abilities ?? []).map(async (a, i) => ({ ...a, index: i, enrichedText: await enrich(a.text) })));
    // Every free-text box is a rich-text editor, Flavor first, as the book prints it.
    const sys = item.system;
    const rich = [{ label: "Flavor", name: "system.flavor", value: sys.flavor, size: "small", cls: "bb-flavor" }];
    if (item.type === "trapping") rich.push({ label: "Effect", name: "system.effect", value: sys.effect, size: "small" });
    if (item.type === "alignment") rich.push(
      { label: "Quintessential examples", name: "system.examples", value: sys.examples, size: "small" },
      { label: "Harmony", name: "system.harmony", value: sys.harmony, size: "small" },
      { label: "Discord", name: "system.discord", value: sys.discord, size: "small" },
      { label: "Challenges", name: "system.challenges", value: sys.challenges, size: "small" });
    if (item.type === "vitiation") for (const k of ["imp", "villein", "lord"])
      rich.push({ label: OUTSIDER_STATIONS[k], name: `system.levels.${k}`, value: sys.levels?.[k], size: "small" });
    if (item.type === "outsider" && game.user.isGM)
      rich.push({ label: "Reckoning", hint: "Only the Fateweaver sees this", name: "system.reckoning", value: sys.reckoning, size: "small", cls: "bb-gm-only" });
    context.richFields = await Promise.all(rich.map(async f => ({ ...f, value: f.value ?? "", enriched: await enrich(f.value) })));
    if (item.type === "ancestry") {
      const grants = (item.system.grants ?? []).map((g, i) => ({ ...g, index: i, typeLabel: g.type === "bane" ? "Bane" : "Boon" }));
      context.grantGroups = [
        { key: "innate", label: "Innate", hint: "always granted", empty: "Drop the Boons and Banes every member has.", items: grants.filter(g => g.mode === "innate") },
        { key: "choice", label: "Of choice", hint: "one of each type is chosen", empty: "Drop the Boons and Banes to choose from.", items: grants.filter(g => g.mode === "choice") }
      ];
    }
    context.enrichedDescription = await TextEditor().enrichHTML(item.system.description ?? "", { relativeTo: item, secrets: item.isOwner });
    // Outsider secrets are the Fateweaver's alone, whoever owns the item.
    context.isGM = game.user.isGM;
    if (item.type === "outsider" && context.isGM) {
      context.enrichedGmNotes = await TextEditor().enrichHTML(item.system.gmNotes ?? "", { relativeTo: item, secrets: true });
    }
    return context;
  }

  /** @override — keep array fields as arrays when submitted from the form. */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    const abil = data.system?.abilities;
    if (abil && !Array.isArray(abil)) data.system.abilities = Object.keys(abil).sort((a, b) => a - b).map(k => abil[k]);
    return data;
  }

  /** Boons and Banes dropped on an Ancestry join its list (innate, or a choice when dropped on that column). */
  async _onDropDocument(event, document) {
    const item = this.document;
    if (item.type === "ancestry" && document?.documentName === "Item" && ["boon", "bane"].includes(document.type)) {
      if (!this.isEditable) return null;
      const grants = foundry.utils.deepClone(item._source.system.grants ?? []);
      if (grants.some(g => g.uuid === document.uuid || (g.type === document.type && g.name === document.name))) {
        ui.notifications.info(`${item.name} already grants ${document.name}.`);
        return null;
      }
      const mode = event.target?.closest?.(".bb-grant-group")?.classList.contains("choice") ? "choice"
        : (document.system.mandatory === false && !item.system.lineage ? "choice" : "innate");
      grants.push({ uuid: document.uuid, name: document.name, img: document.img, type: document.type, mode });
      await item.update({ "system.grants": grants });
      return document;
    }
    return super._onDropDocument(event, document);
  }

  static async #onOpenGrant(event, target) {
    const g = this.document.system.grants?.[Number(target.dataset.index)];
    const doc = g?.uuid ? await fromUuid(g.uuid) : null;
    if (doc) doc.sheet.render(true);
    else ui.notifications.warn(`${g?.name ?? "That item"} can no longer be found.`);
  }

  static async #onToggleGrant(event, target) {
    const grants = foundry.utils.deepClone(this.document._source.system.grants ?? []);
    const g = grants[Number(target.dataset.index)];
    if (!g) return;
    g.mode = g.mode === "innate" ? "choice" : "innate";
    await this.document.update({ "system.grants": grants });
  }

  static async #onRemoveGrant(event, target) {
    const grants = foundry.utils.deepClone(this.document._source.system.grants ?? []);
    grants.splice(Number(target.dataset.index), 1);
    await this.document.update({ "system.grants": grants });
  }

  static async #onAddAbility() {
    const list = foundry.utils.deepClone(this.document._source.system.abilities ?? []);
    list.push({ name: "New ability", cost: "", type: "", extinguish: false, text: "" });
    await this.document.update({ "system.abilities": list });
  }

  static async #onRemoveAbility(event, target) {
    const list = foundry.utils.deepClone(this.document._source.system.abilities ?? []);
    list.splice(Number(target.dataset.index), 1);
    await this.document.update({ "system.abilities": list });
  }
}
