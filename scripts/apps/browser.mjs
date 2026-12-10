import { SYSTEM_ID, PATHS, TIERS, ANCESTRIES } from "../config.mjs?v=0.6.4";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/** Index fields read from every pack: enough to filter without loading documents. */
const FIELDS = ["folder", "system.path", "system.tier", "system.ancestry", "system.kind", "system.category", "system.station",
  "system.severity", "system.patronage", "system.mandatory", "system.riskFactor", "system.size", "system.lineage", "system.cost"];

/** The label of each document type, in the order they are offered as filters. */
const TYPE_LABELS = {
  ancestry: "Ancestry", boon: "Boon", bane: "Bane", path: "Path", alignment: "Alignment",
  talent: "Talent", technique: "Technique", weapon: "Weapon", armor: "Armor", shield: "Shield", trapping: "Trapping",
  outsider: "Outsider", vitiation: "Vitiation", spell: "Spell", injury: "Injury", trait: "Trait",
  blackbird: "Blackbird", worldbeing: "Antagonist", JournalEntry: "Journal"
};

const RESULT_LIMIT = 250;
const ROOT_FOLDER = "Blackbirds Compendium";

/**
 * The Compendium Browser: every Item, Actor and Journal compendium in one searchable, filterable list.
 * Rows can be opened, dragged onto sheets or the sidebar, given to a character, or imported into the world —
 * one at a time or every result at once, keeping the compendium's folders.
 */
export class CompendiumBrowser extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "bb-compendium-browser",
    classes: ["blackbirds", "bb-browser"],
    tag: "div",
    window: { title: "Blackbirds Compendium Browser", icon: "ra ra-book", resizable: true },
    position: { width: 980, height: 720 },
    actions: {
      open: CompendiumBrowser.#onOpen,
      importOne: CompendiumBrowser.#onImportOne,
      importAll: CompendiumBrowser.#onImportAll,
      give: CompendiumBrowser.#onGive,
      reset: CompendiumBrowser.#onReset,
      more: CompendiumBrowser.#onMore,
      reindex: CompendiumBrowser.#onReindex
    }
  };

  static PARTS = {
    filters: { template: `systems/${SYSTEM_ID}/templates/apps/browser-filters.hbs` },
    results: { template: `systems/${SYSTEM_ID}/templates/apps/browser-results.hbs`, scrollable: [".bb-browser-list"] }
  };

  /** Open the browser (one window at a time). */
  static open(filters = {}) {
    const app = foundry.applications.instances.get("bb-compendium-browser") ?? new CompendiumBrowser();
    Object.assign(app.filters, filters);
    app.render({ force: true });
    return app;
  }

  filters = { text: "", kind: "Item", types: [], pack: "", path: "", tier: "", ancestry: "", allPacks: false };
  limit = RESULT_LIMIT;
  #index = null;

  /* -------------------------------------------- */

  /** Build (once) a flat index of every visible pack. */
  async #buildIndex() {
    if (this.#index) return this.#index;
    const rows = [];
    for (const pack of game.packs) {
      if (!pack.visible) continue;
      if (!["Item", "Actor", "JournalEntry"].includes(pack.documentName)) continue;
      const system = pack.metadata.packageType === "system" && pack.metadata.packageName === SYSTEM_ID;
      const index = await pack.getIndex({ fields: pack.documentName === "JournalEntry" ? ["folder"] : FIELDS });
      const folderPath = new Map();
      const pathOf = id => {
        if (!id) return "";
        if (folderPath.has(id)) return folderPath.get(id);
        const f = pack.folders.get(id);
        const p = f ? [pathOf(f.folder?.id ?? f._source?.folder), f.name].filter(Boolean).join(" / ") : "";
        folderPath.set(id, p);
        return p;
      };
      for (const e of index) {
        const sys = e.system ?? {};
        const type = pack.documentName === "JournalEntry" ? "JournalEntry" : e.type;
        const folder = pathOf(e.folder);
        rows.push({
          uuid: e.uuid ?? `Compendium.${pack.collection}.${pack.documentName}.${e._id}`, id: e._id, name: e.name,
          img: e.img || (type === "JournalEntry" ? "icons/svg/book.svg" : "icons/svg/item-bag.svg"),
          type, typeLabel: TYPE_LABELS[type] ?? type, kind: pack.documentName, pack: pack.collection, packLabel: pack.metadata.label,
          system, folder,
          path: sys.path ?? "", tier: sys.tier ? String(sys.tier) : "", ancestry: String(sys.ancestry ?? "").toLowerCase().replace(/ö/g, "o"),
          tags: CompendiumBrowser.#tags(type, sys),
          search: `${e.name} ${folder} ${sys.category ?? ""} ${sys.kind ?? ""}`.toLowerCase()
        });
      }
    }
    rows.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
    return (this.#index = rows);
  }

  static #tags(type, sys) {
    const tags = [];
    if (sys.path && PATHS[sys.path]) tags.push(PATHS[sys.path].abbr);
    if (["talent", "technique"].includes(type) && sys.tier) tags.push(TIERS[sys.tier]?.label ?? `Tier ${sys.tier}`);
    if (type === "technique" && sys.kind && sys.kind !== "path") tags.push(sys.kind[0].toUpperCase() + sys.kind.slice(1));
    if (["boon", "bane"].includes(type) && sys.ancestry) tags.push(sys.ancestry + (sys.mandatory ? " · innate" : ""));
    if (type === "ancestry" && sys.lineage) tags.push("Lineage");
    if (type === "vitiation" && sys.category) tags.push(sys.category);
    if (type === "outsider" && sys.station) tags.push(sys.station[0].toUpperCase() + sys.station.slice(1));
    if (type === "injury" && sys.severity) tags.push(sys.severity[0].toUpperCase() + sys.severity.slice(1));
    if (sys.patronage) tags.push(`Patronage ${sys.patronage}`);
    if (type === "worldbeing" && sys.riskFactor) tags.push(String(sys.riskFactor).replace(/^Suggested for /, ""));
    return tags;
  }

  #filtered() {
    const f = this.filters;
    const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
    return (this.#index ?? []).filter(r => {
      if (r.kind !== f.kind) return false;
      if (!f.allPacks && !r.pack.startsWith(`${SYSTEM_ID}.`) && !f.pack) return false;
      if (f.pack && r.pack !== f.pack) return false;
      if (f.types.length && !f.types.includes(r.type)) return false;
      if (f.path && r.path !== f.path) return false;
      if (f.tier && r.tier !== f.tier) return false;
      if (f.ancestry && r.ancestry !== f.ancestry) return false;
      return words.every(w => r.search.includes(w));
    });
  }

  /* -------------------------------------------- */

  async _prepareContext() {
    await this.#buildIndex();
    const f = this.filters;
    const rows = this.#index.filter(r => r.kind === f.kind && (f.allPacks || r.pack.startsWith(`${SYSTEM_ID}.`) || r.pack === f.pack));
    const types = [...new Set(rows.map(r => r.type))].sort((a, b) => Object.keys(TYPE_LABELS).indexOf(a) - Object.keys(TYPE_LABELS).indexOf(b));
    const packs = [...new Map(this.#index.filter(r => r.kind === f.kind && (f.allPacks || r.pack.startsWith(`${SYSTEM_ID}.`))).map(r => [r.pack, r.packLabel])).entries()];
    const results = this.#filtered();
    return {
      filters: f,
      kinds: [["Item", "Items"], ["Actor", "Actors"], ["JournalEntry", "Journals"]].map(([k, l]) => ({ key: k, label: l, active: f.kind === k })),
      types: types.map(t => ({ key: t, label: TYPE_LABELS[t] ?? t, checked: f.types.includes(t) })),
      packs: packs.map(([k, l]) => ({ key: k, label: l, selected: f.pack === k })),
      paths: Object.entries(PATHS).map(([k, p]) => ({ key: k, label: p.label, selected: f.path === k })),
      tiers: Object.entries(TIERS).map(([k, t]) => ({ key: k, label: t.label, selected: f.tier === k })),
      ancestries: Object.entries(ANCESTRIES).map(([k, l]) => ({ key: k, label: l, selected: f.ancestry === k })),
      showItemFilters: f.kind === "Item",
      results: results.slice(0, this.limit),
      total: results.length,
      more: results.length > this.limit,
      canImport: game.user.isGM || game.user.can(`${f.kind === "JournalEntry" ? "JOURNAL" : f.kind.toUpperCase()}_CREATE`),
      canGive: f.kind === "Item" && !!this.#recipient(),
      recipient: this.#recipient()?.name ?? ""
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const html = this.element;
    // Filters re-render only the results, so the search box keeps its focus.
    const filterForm = html.querySelector(".bb-browser-filters");
    if (filterForm && !filterForm.dataset.bound) {
      filterForm.dataset.bound = "1";
      filterForm.addEventListener("submit", ev => ev.preventDefault());
      const update = foundry.utils.debounce(() => this.#readFilters(), 150);
      filterForm.addEventListener("input", update);
      filterForm.addEventListener("change", ev => {
        if (ev.target.name === "kind" || ev.target.name === "allPacks") this.#readFilters(true);
        else update();
      });
    }
    for (const row of html.querySelectorAll(".bb-browser-row[data-uuid]")) {
      row.setAttribute("draggable", "true");
      row.addEventListener("dragstart", ev => {
        const r = row.dataset;
        ev.dataTransfer.setData("text/plain", JSON.stringify({ type: r.kind, uuid: r.uuid }));
      });
    }
  }

  #readFilters(full = false) {
    const form = this.element.querySelector(".bb-browser-filters");
    if (!form) return;
    const fd = new foundry.applications.ux.FormDataExtended(form).object;
    const kind = fd.kind || this.filters.kind;
    const kindChanged = kind !== this.filters.kind;
    Object.assign(this.filters, {
      text: fd.text ?? "", kind, allPacks: !!fd.allPacks,
      types: kindChanged ? [] : [...form.querySelectorAll("input[name='type']:checked")].map(i => i.value),
      pack: kindChanged ? "" : fd.pack ?? "", path: fd.path ?? "", tier: fd.tier ?? "", ancestry: fd.ancestry ?? ""
    });
    this.limit = RESULT_LIMIT;
    return this.render({ parts: full || kindChanged ? ["filters", "results"] : ["results"] });
  }

  /** Who "Give" hands an item to: the selected token's actor, else the user's character. */
  #recipient() {
    const token = canvas?.tokens?.controlled?.[0]?.actor;
    const actor = token ?? game.user.character;
    return actor?.isOwner ? actor : null;
  }

  /* -------------------------------------------- */

  static async #onOpen(event, target) {
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    const doc = uuid ? await fromUuid(uuid) : null;
    doc?.sheet?.render(true);
  }

  static async #onGive(event, target) {
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    const actor = this.#recipient();
    const doc = uuid ? await fromUuid(uuid) : null;
    if (!actor || !doc) return ui.notifications.warn("Select a token you own, or assign yourself a character.");
    const sheet = actor.sheet;
    // Go through the sheet's drop logic so Ancestries, Paths, Outsiders and Sigils behave as when dragged.
    try {
      if (typeof sheet._onDropItem !== "function") throw new Error("no drop handler");
      await sheet._onDropItem(new DragEvent("drop"), doc);
    } catch (err) {
      console.warn("Blackbirds | Give fell back to a plain copy", err);
      await actor.createEmbeddedDocuments("Item", [doc.toObject()]);
    }
    ui.notifications.info(`${doc.name} → ${actor.name}`);
  }

  static async #onImportOne(event, target) {
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    const row = this.#index.find(r => r.uuid === uuid);
    if (!row) return;
    const [doc] = await importRows([row]);
    if (doc) ui.notifications.info(`Imported ${doc.name} into the world.`);
  }

  static async #onImportAll() {
    const rows = this.#filtered();
    if (!rows.length) return;
    const ok = await DialogV2.confirm({
      window: { resizable: true, title: "Import into the World" }, classes: ["blackbirds"],
      content: `<p>Import <strong>${rows.length}</strong> ${rows.length === 1 ? "entry" : "entries"} into the world, keeping the compendium folders under “${ROOT_FOLDER}”?</p><p class="hint">Entries already imported from the same compendium entry are skipped.</p>`
    });
    if (!ok) return;
    const created = await importRows(rows, { skipExisting: true, progress: true });
    ui.notifications.info(`Imported ${created.length} of ${rows.length}.`);
  }

  static #onReset() {
    this.filters = { text: "", kind: this.filters.kind, types: [], pack: "", path: "", tier: "", ancestry: "", allPacks: this.filters.allPacks };
    this.limit = RESULT_LIMIT;
    this.render({ parts: ["filters", "results"] });
  }

  static #onMore() {
    this.limit += RESULT_LIMIT;
    this.render({ parts: ["results"] });
  }

  static #onReindex() {
    this.#index = null;
    this.render({ parts: ["filters", "results"] });
  }
}

/* -------------------------------------------- */
/*  Importer                                     */
/* -------------------------------------------- */

const COLLECTIONS = { Item: () => game.items, Actor: () => game.actors, JournalEntry: () => game.journal };

/** Find or create a world folder chain for a compendium folder path. */
async function worldFolder(type, segments, cache) {
  let parent = null;
  const chain = [ROOT_FOLDER, ...segments];
  for (let i = 0; i < chain.length; i++) {
    const key = `${type}|${chain.slice(0, i + 1).join("/")}`;
    if (cache.has(key)) { parent = cache.get(key); continue; }
    let folder = game.folders.find(f => f.type === type && f.name === chain[i] && (f.folder?.id ?? null) === (parent?.id ?? null));
    folder ??= await Folder.create({ name: chain[i], type, folder: parent?.id ?? null, sorting: "a" });
    cache.set(key, folder);
    parent = folder;
  }
  return parent;
}

/**
 * Import compendium rows into the world, mirroring their folders.
 * @returns {Promise<Document[]>}
 */
export async function importRows(rows, { skipExisting = false, progress = false } = {}) {
  const cache = new Map();
  const created = [];
  const bar = progress && rows.length > 20 ? ui.notifications.info("Importing…", { progress: true }) : null;
  let n = 0;
  for (const row of rows) {
    n++;
    const collection = COLLECTIONS[row.kind]?.();
    const pack = game.packs.get(row.pack);
    if (!collection || !pack) continue;
    if (skipExisting && collection.some(d => d._stats?.compendiumSource === row.uuid)) continue;
    const segments = [pack.metadata.label, ...(row.folder ? row.folder.split(" / ") : [])];
    const folder = await worldFolder(row.kind, segments, cache);
    const doc = await collection.importFromCompendium(pack, row.id, { folder: folder.id }, { keepId: false });
    if (doc) created.push(doc);
    bar?.update?.({ pct: n / rows.length, message: `Importing ${row.name}` });
  }
  bar?.update?.({ pct: 1 });
  return created;
}

/* -------------------------------------------- */
/*  Sidebar buttons                              */
/* -------------------------------------------- */

export function registerBrowserHooks() {
  const add = (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector(".bb-open-browser")) return;
    const target = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
    if (!target) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bb-open-browser";
    btn.innerHTML = `<i class="ra ra-book"></i> Compendium Browser`;
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const kind = app.documentName ?? (app.id === "compendium" ? "Item" : "Item");
      CompendiumBrowser.open({ kind: ["Item", "Actor", "JournalEntry"].includes(kind) ? kind : "Item" });
    });
    target.append(btn);
  };
  for (const hook of ["renderCompendiumDirectory", "renderItemDirectory", "renderActorDirectory", "renderJournalDirectory"]) Hooks.on(hook, add);
}

