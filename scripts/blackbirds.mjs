/**
 * Blackbirds RPG — Foundry VTT v14 game system.
 * "To be reborn, one must die."
 */
import { migrateOutsiderSecrets, migrateServitorTechniques, migrateSingleTithe, migrateRichText } from "./outsiders.mjs?v=0.6.4";
import { SYSTEM_ID, SYSTEM_VERSION, CONDITIONS, SKILLS, ATTRIBUTES, QUALITIES, richInline, richPlain } from "./config.mjs?v=0.6.4";
import { ACTOR_MODELS, ITEM_MODELS, parseQualities } from "./data-models.mjs?v=0.6.4";
import { BlackbirdsActor, BlackbirdsItem } from "./documents.mjs?v=0.6.4";
import { BlackbirdSheet, WorldBeingSheet, registerAlignmentHooks } from "./sheets/actor-sheet.mjs?v=0.6.4";
import { BlackbirdsItemSheet } from "./sheets/item-sheet.mjs?v=0.6.4";
import { registerChatListeners, rollSkill, rollAttack } from "./rolls.mjs?v=0.6.4";
import { registerFortuneSettings, registerFortuneSocket, renderFortunePanel, spendFortune, resetFortunePool } from "./fortune.mjs?v=0.6.4";
import { BlackbirdsCombat, registerCombatHooks, registerTrackerAP } from "./combat.mjs?v=0.6.4";
import { registerRules15Settings, registerRules15Hooks } from "./rules15.mjs?v=0.6.4";
import { CompendiumBrowser, registerBrowserHooks, importRows } from "./apps/browser.mjs?v=0.6.4";
import { registerKitHooks } from "./kits.mjs?v=0.6.4";
import { registerPerilSettings, registerPerilHooks } from "./peril.mjs?v=0.6.4";
import { Charactermancer, registerCharactermancerHooks, openLauncher } from "./apps/charactermancer.mjs?v=0.6.4";

const T = p => `systems/${SYSTEM_ID}/templates/${p}`;

Hooks.once("init", () => {
  console.log(`Blackbirds | Initializing system v${SYSTEM_VERSION}. The Norns are dead; Fate runs wild.`);

  game.blackbirds = { rollSkill, rollAttack, spendFortune, resetFortunePool, SKILLS, ATTRIBUTES,
    browser: filters => CompendiumBrowser.open(filters), importRows, CompendiumBrowser,
    charactermancer: messageId => messageId ? Charactermancer.open({ messageId }) : openLauncher(), Charactermancer };

  CONFIG.Actor.documentClass = BlackbirdsActor;
  CONFIG.Item.documentClass = BlackbirdsItem;
  CONFIG.Combat.documentClass = BlackbirdsCombat;
  Object.assign(CONFIG.Actor.dataModels, ACTOR_MODELS);
  Object.assign(CONFIG.Item.dataModels, ITEM_MODELS);

  CONFIG.Actor.trackableAttributes = {
    blackbird: { bar: ["damage", "peril", "ap"], value: ["initiative", "movement"] },
    worldbeing: { bar: ["damage", "peril", "ap"], value: ["initiative", "movement"] }
  };

  // Initiative Ladder: 1d10 + Initiative, ties to the higher [PB] (p.164).
  CONFIG.Combat.initiative = { formula: "1d10 + @initiative + (@PB / 100)", decimals: 2 };

  // Conditional Effects as status effects.
  CONFIG.statusEffects.length = 0;
  for (const [id, c] of Object.entries(CONDITIONS)) {
    CONFIG.statusEffects.push({ id, name: c.name, img: c.img, description: c.description });
  }
  CONFIG.specialStatusEffects.DEFEATED = "dead";

  const { DocumentSheetConfig } = foundry.applications.apps;
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, BlackbirdSheet, { types: ["blackbird"], makeDefault: true, label: "Blackbird" });
  DocumentSheetConfig.registerSheet(Actor, SYSTEM_ID, WorldBeingSheet, { types: ["worldbeing"], makeDefault: true, label: "Antagonist" });
  DocumentSheetConfig.registerSheet(Item, SYSTEM_ID, BlackbirdsItemSheet, { makeDefault: true, label: "Blackbirds Item" });

  game.settings.registerMenu(SYSTEM_ID, "compendiumBrowser", {
    name: "Compendium Browser", label: "Open the Browser", hint: "Search, filter, drag and import everything in the Blackbirds compendiums.",
    icon: "ra ra-book", type: CompendiumBrowser, restricted: false
  });
  game.settings.register(SYSTEM_ID, "outsiderSecretsMigrated", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(SYSTEM_ID, "servitorKindMigrated", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(SYSTEM_ID, "singleTitheMigrated", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(SYSTEM_ID, "richTextMigrated", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(SYSTEM_ID, "rerollInitiative", {
    name: "Re-roll Initiative every Round",
    hint: "Each Combat Round begins with a fresh Initiative roll for everyone (p.164). Turn off to keep the Opening Round's ladder.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(SYSTEM_ID, "ccFreeTalentTechnique", {
    name: "Charactermancer: a free Talent and a free Technique",
    hint: "New Blackbirds start with one Talent and one Technique at no RP cost: the most expensive of each the player chooses is free.",
    scope: "world", config: true, type: Boolean, default: false
  });
  registerFortuneSettings();
  registerRules15Settings();
  registerPerilSettings();

  Handlebars.registerHelper("bbQualities", text => {
    const esc = foundry.utils.escapeHTML ?? (t => Handlebars.escapeExpression(t));
    const html = parseQualities(text).map(q => {
      const desc = QUALITIES[q.key];
      const tip = desc ? `<strong>${esc(q.label)}${q.value ? ` (${esc(q.value)})` : ""}</strong><br>${esc(desc.replace(/\bx\b/g, q.value || "x"))}` : "";
      return `<span class="bb-quality${desc ? "" : " unknown"}"${tip ? ` data-tooltip="${esc(tip)}" data-tooltip-direction="UP"` : ""}>${esc(q.raw)}</span>`;
    }).join(", ");
    return new Handlebars.SafeString(html);
  });
  Handlebars.registerHelper("bbRich", text => richInline(text));
  Handlebars.registerHelper("bbPlain", text => richPlain(text));
  Handlebars.registerHelper("bbRange", n => Array.from({ length: Math.max(0, Number(n) || 0) }, (_, i) => i));

  foundry.applications.handlebars.loadTemplates([
    T("actor/parts/tracks.hbs"), T("actor/parts/geas.hbs"), T("actor/parts/rules15.hbs"), T("actor/parts/conditions.hbs"), T("actor/parts/weapons.hbs"),
    T("actor/parts/armor.hbs"), T("actor/parts/theurgy.hbs"), T("actor/parts/trappings.hbs")
  ]);

  registerChatListeners();
  registerCombatHooks();
  registerTrackerAP();
  registerRules15Hooks();
  registerBrowserHooks();
  registerCharactermancerHooks();
  registerAlignmentHooks();
  registerKitHooks();
  registerPerilHooks();
});

Hooks.once("ready", () => {
  registerFortuneSocket();
  renderFortunePanel();
  migrateOutsiderSecrets();
  migrateServitorTechniques();
  migrateSingleTithe();
  migrateRichText();
});
// The Fortune pool sits on top of the player list and follows it; who is logged in changes the next Weaving.
Hooks.on("renderPlayers", () => renderFortunePanel());

/** Hotbar macro support: drop a weapon to create an attack macro. */
Hooks.on("hotbarDrop", (bar, data, slot) => {
  if (data.type !== "Item") return;
  const item = fromUuidSync(data.uuid);
  if (!item?.parent || item.type !== "weapon") return;
  (async () => {
    const command = `const item = await fromUuid("${item.uuid}"); if (item) game.blackbirds.rollAttack(item.parent, item);`;
    let macro = game.macros.find(m => m.name === item.name && m.command === command);
    macro ??= await Macro.create({ name: item.name, type: "script", img: item.img, command });
    game.user.assignHotbarMacro(macro, slot);
  })();
  return false;
});
