/**
 * Blackbirds — core rules constants.
 * Page references are to the Blackbirds RPG core book (printed page numbers).
 */

export const SYSTEM_ID = "blackbirdsfoundry";
export const SYSTEM_VERSION = "0.6.4";

/** The seven Primary Attributes (p.73–74). */
export const ATTRIBUTES = {
  combat:       { label: "Combat",       abbr: "CB", bonus: "[CB]" },
  brawn:        { label: "Brawn",        abbr: "BB", bonus: "[BB]" },
  agility:      { label: "Agility",      abbr: "AB", bonus: "[AB]" },
  perception:   { label: "Perception",   abbr: "PB", bonus: "[PB]" },
  intelligence: { label: "Intelligence", abbr: "IB", bonus: "[IB]" },
  willpower:    { label: "Willpower",    abbr: "WB", bonus: "[WB]" },
  fellowship:   { label: "Fellowship",   abbr: "FB", bonus: "[FB]" }
};

/** Skills, their Primary Attribute and whether they are Special (p.97–98). */
export const SKILLS = {
  athletics:      { label: "Athletics",       attribute: "brawn",        special: false },
  awareness:      { label: "Awareness",       attribute: "perception",   special: false },
  bargain:        { label: "Bargain",         attribute: "fellowship",   special: false },
  charm:          { label: "Charm",           attribute: "fellowship",   special: false },
  coordination:   { label: "Coordination",    attribute: "agility",      special: false },
  disguise:       { label: "Disguise",        attribute: "fellowship",   special: true },
  eavesdrop:      { label: "Eavesdrop",       attribute: "perception",   special: false },
  education:      { label: "Education",       attribute: "intelligence", special: true },
  folklore:       { label: "Folklore",        attribute: "intelligence", special: false },
  gamble:         { label: "Gamble",          attribute: "intelligence", special: false },
  guile:          { label: "Guile",           attribute: "fellowship",   special: false },
  handleAnimal:   { label: "Handle Animal",   attribute: "fellowship",   special: true },
  handleVehicle:  { label: "Handle Vehicle",  attribute: "agility",      special: true },
  heal:           { label: "Heal",            attribute: "intelligence", special: true },
  intimidate:     { label: "Intimidate",      attribute: "brawn",        special: false },
  leadership:     { label: "Leadership",      attribute: "fellowship",   special: true },
  melee:          { label: "Melee",           attribute: "combat",       special: true },
  navigation:     { label: "Navigation",      attribute: "intelligence", special: true },
  odweft:         { label: "Odweft",          attribute: "willpower",    special: true },
  ranged:         { label: "Ranged",          attribute: "combat",       special: true },
  resolve:        { label: "Resolve",         attribute: "willpower",    special: false },
  rumor:          { label: "Rumor",           attribute: "fellowship",   special: false },
  scrutinize:     { label: "Scrutinize",      attribute: "perception",   special: false },
  skulduggery:    { label: "Skulduggery",     attribute: "agility",      special: true },
  stealth:        { label: "Stealth",         attribute: "agility",      special: false },
  strategy:       { label: "Strategy",        attribute: "intelligence", special: true },
  survival:       { label: "Survival",        attribute: "perception",   special: false },
  toughness:      { label: "Toughness",       attribute: "brawn",        special: false },
  tradecraft:     { label: "Tradecraft",      attribute: "willpower",    special: true },
  warfare:        { label: "Warfare",         attribute: "combat",       special: true },
  wortcunning:    { label: "Wortcunning",     attribute: "intelligence", special: true }
};

/** Difficulty Ratings (p.19). */
export const DIFFICULTIES = {
  trivial:     { label: "Trivial",     mod: 30 },
  easy:        { label: "Easy",        mod: 20 },
  routine:     { label: "Routine",     mod: 10 },
  standard:    { label: "Standard",    mod: 0 },
  challenging: { label: "Challenging", mod: -10 },
  hard:        { label: "Hard",        mod: -20 },
  arduous:     { label: "Arduous",     mod: -30 }
};

/** The five Paths (p.77–81). Unlocked Bonuses and Skills cost less RP. */
export const PATHS = {
  bb: { label: "Bow & Blade", abbr: "B&B", bonuses: ["combat", "brawn"],
        skills: ["athletics", "melee", "ranged", "toughness", "warfare"] },
  cm: { label: "Charm & Manipulation", abbr: "C&M", bonuses: ["fellowship", "willpower"],
        skills: ["bargain", "charm", "guile", "leadership", "rumor"] },
  ce: { label: "Craft & Expertise", abbr: "C&E", bonuses: ["intelligence", "perception"],
        skills: ["education", "handleAnimal", "heal", "navigation", "scrutinize", "strategy", "tradecraft", "handleVehicle"] },
  or: { label: "Od & Ritual", abbr: "O&R", bonuses: ["intelligence", "willpower"],
        skills: ["bargain", "folklore", "odweft", "resolve", "wortcunning"] },
  ss: { label: "Shadow & Subterfuge", abbr: "S&S", bonuses: ["agility", "perception"],
        skills: ["awareness", "coordination", "disguise", "eavesdrop", "gamble", "skulduggery", "stealth", "survival"] }
};

export const TIERS = {
  1: { label: "Basic", slots: 1, maxRanks: 1, maxAdvances: 2, maxTalents: 3 },
  2: { label: "Intermediate", slots: 2, maxRanks: 2, maxAdvances: 4, maxTalents: 5 },
  3: { label: "Advanced", slots: 3, maxRanks: 3, maxAdvances: 6, maxTalents: 6 }
};

export const TIER_KEYS = { 1: "basic", 2: "intermediate", 3: "advanced" };

export const ANCESTRIES = {
  human: "Human",
  aes: "Aes",
  daimn: "Daimn",
  jotunnkin: "Jötunnkin",
  nephilim: "Nephilim"
};

/** Damage Condition Track (p.178–179). Index = levels taken. */
export const DAMAGE_TRACK = [
  { label: "Unharmed", short: "—" },
  { label: "Level 1", short: "1" },
  { label: "Level 2", short: "2" },
  { label: "Level 3", short: "3", injury: "moderate" },
  { label: "Level 4", short: "4", injury: "serious" },
  { label: "Level 5", short: "5", injury: "grievous" },
  { label: "Slain!", short: "✝" }
];

/** Peril Condition Track (p.178). Index = levels taken. */
export const PERIL_TRACK = [
  { label: "Unhindered", short: "—", ignore: 0 },
  { label: "Level 1", short: "1", ignore: 0 },
  { label: "Level 2", short: "2", ignore: 0 },
  { label: "Level 3", short: "3", ignore: 1, note: "Ignore 1 Skill Rank" },
  { label: "Level 4", short: "4", ignore: 2, note: "Ignore 2 Skill Ranks" },
  { label: "Level 5", short: "5", ignore: 3, note: "Ignore 3 Skill Ranks" },
  { label: "Incapacitated!", short: "✖", ignore: 3, note: "No Skill test can succeed" }
];

/** Peril Condition Track, Zweihänder Reforged (optional rule): a flat penalty to Skill Tests instead of ignored Ranks. */
export const PERIL_TRACK_REFORGED = [
  { label: "Fine", short: "—", ignore: 0, penalty: 0 },
  { label: "Imperiled", short: "I", ignore: 0, penalty: 0, note: "Operating under minimal strain" },
  { label: "−5% to Skill Tests", short: "−5", ignore: 0, penalty: 5, note: "Blood running hot, labored breathing" },
  { label: "−10% to Skill Tests", short: "−10", ignore: 0, penalty: 10, note: "The body gives way to fatigue" },
  { label: "−15% to Skill Tests", short: "−15", ignore: 0, penalty: 15, note: "Toiling with every step, vision blurred" },
  { label: "Exhausted! −20% to Skill Tests", short: "✖", ignore: 0, penalty: 20, exhausted: true, note: "Suffer an Affliction on first reaching it" }
];

/** True when the world uses the Zweihänder Reforged Peril Condition Track. */
export function reforgedPeril() {
  try { return !!game.settings.get(SYSTEM_ID, "reforgedPeril"); } catch { return false; }
}
/** The Peril Condition Track in use. */
export const perilTrack = () => (reforgedPeril() ? PERIL_TRACK_REFORGED : PERIL_TRACK);
/** The last step of the Peril Condition Track in use (6, or 5 under Reforged). */
export const perilMax = () => perilTrack().length - 1;

/** Weapon damage attributes. */
export const DAMAGE_ATTRIBUTES = {
  combat: "[CB]",
  agility: "[AB]",
  brawn: "[BB]",
  none: "—"
};

/** Degradation from the Wheel (p.33, 197). */
export const DEGRADATION = ["Pristine", "Worn", "Frail", "Ruined"];

export const OUTSIDER_STATIONS = { imp: "Imp", villein: "Villein", lord: "Lord" };
export const AGREEMENTS = { none: "None", rapport: "Rapport", communion: "Communion", pact: "Pact" };

/** Tithe accrued per Vitiation by Agreement and Power Level (p.260). */
export const TITHE_TABLE = {
  rapport:   { imp: 2, villein: 4, lord: 6 },
  communion: { imp: 1, villein: 2, lord: 3 },
  pact:      { imp: 0, villein: 0, lord: 0 },
  none:      { imp: 2, villein: 4, lord: 6 }
};

/** AP cost of Vitiations by Power Level (p.260). */
export const VITIATION_AP = { imp: 1, villein: 2, lord: 3 };

/** How well a theurge knows an Outsider (Gathering Outsiders, playtest 6.9.2025). */
export const OUTSIDER_KNOWLEDGE = {
  rumor: { label: "Rumor", mod: -60, hint: "Knows it likely exists. −60%, Flip to Fail, every failure Critical; no Villeins or Lords; non-theurges cannot try." },
  averment: { label: "Averment", mod: -40, hint: "Knows for certain it exists. −40%; Villeins but no Lords." },
  apprehension: { label: "Apprehension", mod: 0, hint: "Holds a theurgic document on it, at hand. The Liturgy as written." },
  erudition: { label: "Erudition", mod: 10, hint: "Has summoned it before with a document, or was ever Pacted. +10%, and Spite drops by 1 on each success." }
};

export const INJURY_SEVERITY = { moderate: "Moderate", serious: "Serious", grievous: "Grievous" };

/** Technique kinds that may occupy the Accouterment Slot (then fall back to ordinary Technique slots). */
export const ACCOUTERMENT_KINDS = ["weapon", "outsider", "servitor"];

/** Servitor Techniques by name, for items made before the "servitor" kind existed. */
export const SERVITOR_TECHNIQUES = ["Bodyguard", "Falconer", "Master of the Hounds"];

/**
 * Starting Trappings of each Path (p.42), as choices. A slot offers named items, a filtered pick from the armory and
 * trappings compendiums, or a trapping the compendiums do not define ("custom"). "count" repeats a slot.
 */
export const STARTING_KITS = {
  bb: [
    { label: "One weapon at Patronage 3", pick: { types: ["weapon"], maxPatronage: 3 } },
    { label: "One armor at Patronage 3", pick: { types: ["armor", "shield"], maxPatronage: 3 } }
  ],
  cm: [
    { label: "A dagger or rapier", options: ["Dagger", "Rapier"] },
    { label: "Fashionable clothing or garish attire", options: ["Fashionable clothing", "Garish attire"] },
    { label: "Three alchemical concoctions", pick: { folder: "Alchemical Concoctions" }, count: 3 }
  ],
  ce: [
    { label: "A bottle of rotgut", options: ["Rotgut, one bottle"] },
    { label: "Three clean bandages", options: ["Clean bandages"], qty: 3 },
    { label: "One dose of salmiac", options: ["Salmiac, one dose"] },
    { label: "One dose of theriac", options: ["Theriac"] },
    { label: "A Melee weapon at Patronage 1 or 2", pick: { types: ["weapon"], skill: "melee", minPatronage: 1, maxPatronage: 2 } },
    { label: "Simple attire", options: ["Simple attire"] }
  ],
  or: [
    { label: "A dagger", options: ["Dagger"] },
    { label: "Loose robes", options: ["Loose robes"] },
    { label: "One dose of quickbronze elixir", options: ["Quickbronze elixir, one dose"] },
    { label: "A fragment of the Whispering Grimoire", custom: ["Fragment of the Whispering Grimoire (the Pythonic Liturgy)"] }
  ],
  ss: [
    { label: "A dose of venom or toxin", options: ["Venom", "Toxin"] },
    { label: "Dice or cards", custom: ["Dice", "Cards"] },
    { label: "Two weapons at Patronage 1 or 2", pick: { types: ["weapon"], minPatronage: 1, maxPatronage: 2 }, count: 2 },
    { label: "Dark clothing", options: ["Dark clothing"] }
  ]
};

export const TECHNIQUE_KINDS = {
  path: "Path Technique",
  weapon: "Weapon Technique",
  outsider: "Outsider Technique",
  servitor: "Servitor Technique",
  story: "Story Technique",
  affliction: "Affliction"
};

export const SIZES = { small: "Small", normal: "Normal", large: "Large", huge: "Huge", gargantuan: "Gargantuan" };

/** Conditional Effects in combat (p.165) — registered as status effects. */
export const CONDITIONS = {
  bleeding:     { name: "Bleeding",     img: "systems/blackbirdsfoundry/assets/icons/gi/bleeding-wound.svg",
                  description: "Will be Knocked Out or Slain! in a number of Turns unless the flow is stanched (bandage 3 AP, cauterize 1 AP)." },
  blinded:      { name: "Blinded",      img: "systems/blackbirdsfoundry/assets/icons/gi/blindfold.svg",
                  description: "Cannot Dodge or Parry; Flip to Fail any Skill test involving sight." },
  deafened:     { name: "Deafened",     img: "systems/blackbirdsfoundry/assets/icons/gi/silenced.svg",
                  description: "On Initiative, succeed at Awareness or do not add [PB]." },
  defenseless:  { name: "Defenseless",  img: "systems/blackbirdsfoundry/assets/icons/gi/broken-shield.svg",
                  description: "Cannot use any Reactions whatsoever." },
  disarmed:     { name: "Disarmed",     img: "systems/blackbirdsfoundry/assets/icons/gi/drop-weapon.svg",
                  description: "Weapon lands 3 strides away; weapon hand unusable until the following Turn." },
  disoriented:  { name: "Disoriented",  img: "systems/blackbirdsfoundry/assets/icons/gi/spiral-bloom.svg",
                  description: "Reactions cost +1 AP." },
  engaged:      { name: "Engaged",      img: "systems/blackbirdsfoundry/assets/icons/gi/sword-clash.svg",
                  description: "Leaving the Engagement triggers Opportunity Attacks, save through Maneuver." },
  flanked:      { name: "Flanked",      img: "systems/blackbirdsfoundry/assets/icons/gi/divert.svg",
                  description: "Attacks against this combatant are made at +10." },
  grappled:     { name: "Grappled",     img: "systems/blackbirdsfoundry/assets/icons/gi/grab.svg",
                  description: "No Combat Actions save to Resist at the start of the Turn." },
  helpless:     { name: "Helpless",     img: "systems/blackbirdsfoundry/assets/icons/gi/manacles.svg",
                  description: "No Actions or Reactions; may be Slain! with a successful attack." },
  knockedOut:   { name: "Knocked Out",  img: "systems/blackbirdsfoundry/assets/icons/gi/knockout.svg",
                  description: "Unconscious and Helpless until awakened." },
  prone:        { name: "Prone",        img: "systems/blackbirdsfoundry/assets/icons/gi/falling.svg",
                  description: "On the ground; attackers add 1d6 Damage." },
  stunned:      { name: "Stunned",      img: "systems/blackbirdsfoundry/assets/icons/gi/knocked-out-stars.svg",
                  description: "Begin Turn with 1 less AP." },
  surprised:    { name: "Surprised",    img: "systems/blackbirdsfoundry/assets/icons/gi/surprised.svg",
                  description: "Suffers an additional 1d6 Damage and cannot use Reactions." },
  wounded:      { name: "Wounded",      img: "systems/blackbirdsfoundry/assets/icons/gi/arrow-flights.svg",
                  description: "Movement Actions cost +1 AP." },
  onFire:       { name: "On Fire",      img: "systems/blackbirdsfoundry/assets/icons/gi/flame.svg",
                  description: "Burning. See Set On Fire (p.204)." },
  infected:     { name: "Infected",     img: "systems/blackbirdsfoundry/assets/icons/gi/virus.svg",
                  description: "Cannot recover Damage or Peril, nor recuperate Injuries, until treated by bloodletting. −1 Brawn per untreated day." },
  dead:         { name: "Slain!",       img: "systems/blackbirdsfoundry/assets/icons/gi/dead-head.svg",
                  description: "The grave yawns wide." }
};

export const ITEM_ICONS = {
  weapon: "systems/blackbirdsfoundry/assets/icons/gi/broadsword.svg",
  armor: "systems/blackbirdsfoundry/assets/icons/gi/breastplate.svg",
  shield: "systems/blackbirdsfoundry/assets/icons/gi/round-shield.svg",
  trapping: "systems/blackbirdsfoundry/assets/icons/gi/knapsack.svg",
  talent: "systems/blackbirdsfoundry/assets/icons/gi/star-swirl.svg",
  technique: "systems/blackbirdsfoundry/assets/icons/gi/lightning-tear.svg",
  boon: "systems/blackbirdsfoundry/assets/icons/gi/laurel-crown.svg",
  bane: "systems/blackbirdsfoundry/assets/icons/gi/cursed-star.svg",
  ancestry: "systems/blackbirdsfoundry/assets/icons/gi/person.svg",
  path: "systems/blackbirdsfoundry/assets/icons/gi/path-distance.svg",
  alignment: "systems/blackbirdsfoundry/assets/icons/gi/scales.svg",
  vitiation: "systems/blackbirdsfoundry/assets/icons/gi/magic-swirl.svg",
  spell: "systems/blackbirdsfoundry/assets/icons/gi/herbs-bundle.svg",
  outsider: "systems/blackbirdsfoundry/assets/icons/gi/imp-laugh.svg",
  trait: "systems/blackbirdsfoundry/assets/icons/gi/jawbone.svg",
  injury: "systems/blackbirdsfoundry/assets/icons/gi/bleeding-wound.svg"
};

/** Short rules summaries for weapon / armor / shield Qualities (Blackbirds p.219–222), shown as hover tooltips. "(x)" is the value in parentheses. */
export const QUALITIES = {
  adaptable: "Held in two hands for an Attack: +1 Damage.",
  biting: "Critical or Sublime Success causes Bleeding: (1) A Trickle of Red, (2) Scarlet Torrent, (3) Arterial Spray.",
  breaker: "After a Parry against (or by) a Finesse Melee weapon, spend 1 AP to break that weapon.",
  blackpowder: "Damage dice explode on 4, 5 or 6 and hit everyone within 1 stride of the target. Critical Failure: 1 Misfortune makes it explode (full Damage within 2 strides, destroyed), otherwise it breaks; Sublime Failure: it explodes. Needs 2 crew at 3 AP each, or the attack is Flip to Fail.",
  brittle: "Errata: a weapon becomes Ruined on the wielder's Critical or Sublime Failure; armor becomes Ruined when a Critical or Sublime Success is rolled against its wearer.",
  crushing: "Errata: no damage die rolls lower than x (3 if no value). On a Critical Success the target loses 1 AP, if it is your size or smaller.",
  cumbersome: "Lose 1 Skill Rank (or x) in Coordination, Stealth and Combat Skills while wielding Finesse weapons.",
  defensive: "+10 Base Chance (or x) to Parry Melee weapons with it.",
  disarming: "Foes threatened with Disarm by it suffer −10 (or x) to Resist.",
  enchanted: "Can Damage creatures harmed only by magic or enchanted weapons.",
  entangling: "On a hit the foe must Resist a Grapple or Takedown (your choice), adjusted by x.",
  envenomed: "Anyone struck must pass a Toughness test or take x poison Damage. Smeared venom is spent after the first hit.",
  fast: "Foes struck by it suffer −10 (or x) to Dodge or Parry.",
  finesse: "Always uses [AB] for Damage.",
  fitted: "Only usable by the person it was made for, unless refitted.",
  formation: "Shield only: +10 Parry (or x) while adjacent to an ally who also has a shield in use.",
  heavy: "Move freely for [BB] Turns of combat, then a Toughness test each Turn or gain 1 Peril. Travelling in it costs 1 Peril per hour.",
  immolate: "After a hit the foe makes a Flip to Succeed Coordination test or is set On Fire.",
  intricate: "Hard to repair: −10 (or x) to Tradecraft to repair or craft, needs a forge, and crafting takes twice as long.",
  lessermetals: "Copper or bronze: Patronage +1 to obtain, armor −1 Damage Threshold, weapons −1 Damage. Does not interfere with empowering Vitiations.",
  offhand: "Held in the off hand while attacking with a Melee weapon in the primary hand: +1 Damage to that weapon.",
  piercing: "Ignores 1 (or x) Damage Threshold from armor.",
  protective: "Shield can Parry Ranged attacks, adjusted by x if given.",
  pummeling: "Always uses [BB] for Damage.",
  punishing: "Spend 1 extra AP to add 1d6 to Total Damage.",
  quickbronze: "Aes bronze: Enchanted, may deal Bane Damage, no penalty on the second attack in a Turn. Armor ignores Heavy/Cumbersome, or gives +10 Dodge. Patronage +5.",
  repeating: "Fires x times (3 if no value) before it must be Loaded again; no AP spent to Load between those shots.",
  reach: "Strike foes you are Engaged with or 1 stride away. Opportunity Attack on anyone who Charges or Runs at you.",
  rediron: "Dragon's Blood: Enchanted, may deal Bane Damage (especially to Outsiders and things of the Od), +10 to hit magical creatures, theurges and the Witches Blood. Armor gives +10 to Resist magic. Patronage +5, no Degradation.",
  shoddy: "Badly made: armor −1 Damage Threshold (or x), weapons −1 Damage (or x).",
  signet: "Guildmaster's work: weapons +10 Base Chance and +2 Damage; armor and shields +2 Damage Threshold. Patronage +3, no Degradation.",
  slow: "Opponents gain +10 to Parry and Dodge attacks made with it.",
  staggering: "The foe must Resist with Toughness when struck or shoved out of the Engagement; that Movement provokes no Opportunity Attacks.",
  throwing: "Cannot use Medium, Long or Extreme Distances.",
  vicious: "Adds an extra 1d6 Injury die when checking for Injuries.",
  weepingash: "Wood of Yggdrasil: Enchanted, may deal Bane Damage, cannot be Disarmed, no Degradation. Once per Rekindling, 2 AP + 1 Fortune to reshape into another Melee weapon of the same handedness.",
  workable: "Easy to repair: +10 (or x) to Tradecraft to repair or craft it."
};

/** The Wheel (Errata 1.3.1): what each step of Degradation does. */
export const DEGRADATION_EFFECTS = [
  "Pristine.",
  "Worn: weapons −1 Damage; armor −1 Damage Threshold (min 1). Patronage −1 to acquire.",
  "Frail: weapons −2 Damage; armor −2 Damage Threshold (min 0). Patronage −2 to acquire.",
  "Ruined: weapons roll Conjury dice (d4, no explosion) instead of d6, Bane dice become d6, −10 to hit; armor −4 Damage Threshold (min 0). Degrading again destroys it."
];

/* ------------------------------------------------------------------ */
/*  Rich text: fields edited in the sheet's rich-text boxes. Older     */
/*  worlds may still hold plain text, which is escaped instead.        */
/* ------------------------------------------------------------------ */
const isHTML = s => /<[a-z][\s\S]*>/i.test(s);
/** A rich-text field as block HTML. */
export function richHTML(s) {
  s = String(s ?? "").trim();
  if (!s) return "";
  return isHTML(s) ? s : s.split(/\n+/).map(p => `<p>${foundry.utils.escapeHTML(p)}</p>`).join("");
}
/** A rich-text field to run on inside a sentence: a single paragraph loses its <p>. */
export function richInline(s) {
  s = String(s ?? "").trim();
  if (!s) return "";
  if (!isHTML(s)) return foundry.utils.escapeHTML(s);
  const one = s.match(/^<p>([\s\S]*?)<\/p>$/);
  return one && !one[1].includes("<p") ? one[1] : s;
}
/** A rich-text field as plain text, for tooltips. */
export function richPlain(s) {
  const div = document.createElement("div");
  div.innerHTML = richHTML(s);
  return (div.textContent ?? "").replace(/\s+/g, " ").trim();
}
