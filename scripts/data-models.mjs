import { ATTRIBUTES, SKILLS, PERIL_TRACK, perilTrack, PATHS, TIERS, TIER_KEYS } from "./config.mjs?v=0.6.4";

const { fields } = foundry.data;
const num = (initial = 0, opts = {}) => new fields.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const str = (initial = "", opts = {}) => new fields.StringField({ required: true, blank: true, initial, ...opts });
const bool = (initial = false) => new fields.BooleanField({ initial });
const html = () => new fields.HTMLField({ required: true, blank: true, initial: "" });

function attributeSchema(initial) {
  const schema = {};
  for (const key of Object.keys(ATTRIBUTES)) {
    schema[key] = new fields.SchemaField({
      value: num(initial, { min: 0, max: 200 }),
      advances: num(0, { min: 0, max: 30 }),
      ancestry: num(0, { min: -9, max: 9 }),
      /** Optional printed Bonus for Antagonists, e.g. "35 [4]". 0 = use the tens digit. */
      override: num(0, { min: 0, max: 30 })
    });
  }
  return new fields.SchemaField(schema);
}

function skillSchema() {
  const schema = {};
  for (const key of Object.keys(SKILLS)) {
    schema[key] = new fields.SchemaField({
      ranks: num(0, { min: 0, max: 6 }),
      mod: num(0, { min: -90, max: 90 })
    });
  }
  return new fields.SchemaField(schema);
}

/** Shared by Blackbirds and Antagonists. */
class CharacterBase extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      attributes: attributeSchema(42),
      skills: skillSchema(),
      damage: new fields.SchemaField({ value: num(0, { min: 0, max: 6 }), max: num(6, { min: 6, max: 6 }) }),
      peril: new fields.SchemaField({ value: num(0, { min: 0, max: 6 }), max: num(6, { min: 6, max: 6 }) }),
      ap: new fields.SchemaField({ value: num(3, { min: 0, max: 12 }), max: num(3, { min: 0, max: 12 }) }),
      modifiers: new fields.SchemaField({
        damageThreshold: num(0, { min: -30, max: 60 }),
        perilThreshold: num(0, { min: -30, max: 60 }),
        initiative: num(0, { min: -30, max: 60 }),
        movement: num(0, { min: -30, max: 60 })
      }),
      bleeding: new fields.SchemaField({ turns: num(0, { min: 0, max: 99 }), outcome: str("knockedOut") }),
      notes: html()
    };
  }

  /** Primary Attribute Bonus = tens digit + Ancestral Modifier + Bonus Advances (p.73, 91). */
  prepareDerivedData() {
    const sys = this;
    sys.bonuses = {};
    for (const [key, attr] of Object.entries(sys.attributes)) {
      const base = attr.override > 0 ? attr.override : Math.floor(attr.value / 10);
      attr.bonus = Math.max(0, base + attr.ancestry + attr.advances);
      sys.bonuses[key] = attr.bonus;
    }

    const track = perilTrack();
    const perilMax = track.length - 1;
    sys.peril.max = perilMax;
    const peril = track[Math.min(sys.peril.value, perilMax)] ?? track[0];
    sys.perilIgnore = peril.ignore;
    // Zweihänder Reforged (optional): a flat penalty to Skill Tests, and Exhausted! never incapacitates.
    sys.perilPenalty = peril.penalty ?? 0;
    sys.perilExhausted = !!peril.exhausted;
    sys.incapacitated = track === PERIL_TRACK && sys.peril.value >= 6;
    sys.slain = sys.damage.value >= 6;

    for (const [key, skill] of Object.entries(sys.skills)) {
      const cfg = SKILLS[key];
      const attr = sys.attributes[cfg.attribute];
      skill.effectiveRanks = Math.max(0, skill.ranks - sys.perilIgnore);
      skill.base = attr.value + skill.effectiveRanks * 10 + skill.mod - sys.perilPenalty;
      skill.untrained = cfg.special && skill.ranks === 0;
      skill.label = cfg.label;
      skill.attribute = cfg.attribute;
    }
  }

  /** Damage Threshold step values (p.75). */
  static thresholdSteps(base) {
    return { base, two: base + 6, three: base + 12, slain: base + 18, text: `${base} (${base + 6}/${base + 12}/${base + 18})` };
  }
}

export class BlackbirdData extends CharacterBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      ancestry: str(""),
      lineage: str(""),
      tier: num(1, { min: 1, max: 3 }),
      paths: new fields.SchemaField({
        basic: str(""), intermediate: str(""), advanced: str("")
      }),
      rp: new fields.SchemaField({ earned: num(9, { min: 0 }), spent: num(0, { min: 0 }) }),
      fate: new fields.SchemaField({
        has: bool(true),
        spent: bool(false),
        sealed: bool(false),
        weavingsSpent: num(0, { min: 0, max: 99 })
      }),
      alignment: new fields.SchemaField({
        name: str(""),
        harmony: num(0, { min: 0, max: 10 }),
        discord: num(0, { min: 0, max: 10 }),
        resonanceHarmony: num(0, { min: 0, max: 99 }),
        resonanceDiscord: num(0, { min: 0, max: 99 }),
        revelations: str("")
      }),
      dooming: str(""),
      languages: str(""),
      patronage: new fields.ArrayField(new fields.SchemaField({
        name: str(""), level: num(1, { min: 0, max: 10 }), stewardship: bool(false)
      })),
      details: new fields.SchemaField({
        concept: str(""), age: str(""), gender: str(""), height: str(""), weight: str(""),
        appearance: str(""), homeland: str("")
      }),
      skillsImproved: num(0, { min: 0 }),
      // Tithe (p.254): one score owed to the Outsiders as a whole, the nephilim's Profane Geas included (p.69).
      tithe: num(0, { min: 0, max: 999 }),
      // Before 0.6.3 the Profane Geas Tithe was kept here, apart from each Outsider's. Read only by the migration.
      geas: new fields.SchemaField({ tithe: num(0, { min: 0, max: 30 }) }),
      biography: html()
    };
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    const b = this.bonuses;
    const tier = TIERS[this.tier] ?? TIERS[1];
    this.tierLabel = tier.label;
    this.slots = { talents: tier.slots, techniques: tier.slots, accouterment: 1 };
    this.maxSkillImprovements = b.intelligence + 3;
    // Errata 1.3.1: the local tongue plus additional languages by [FB] (1–3: one, 4–6: two, 7–9: three).
    this.languageCount = b.fellowship >= 7 ? 3 : b.fellowship >= 4 ? 2 : b.fellowship >= 1 ? 1 : 0;
    this.rp.available = this.rp.earned - this.rp.spent;
    this.isNephilim = this.ancestry === "nephilim";
    this.geasPenalty = this.isNephilim && this.tithe >= 10 ? 10 : 0;
    // Theurgy: −10 to the roll and +1 Odic die for every 10 Tithe (p.260).
    this.tithePenalty = Math.floor(this.tithe / 10) * 10;
    this.initiative = b.perception + 3 + this.modifiers.initiative;
    this.movement = b.agility + 3 + this.modifiers.movement;
    this.perilThreshold = CharacterBase.thresholdSteps(b.willpower + 3 + this.modifiers.perilThreshold);

    // Unlocked Bonuses and Skills from every Path walked (p.77).
    const walked = Object.values(this.paths).filter(p => PATHS[p]);
    this.unlocked = { bonuses: new Set(), skills: new Set() };
    for (const p of walked) {
      PATHS[p].bonuses.forEach(k => this.unlocked.bonuses.add(k));
      PATHS[p].skills.forEach(k => this.unlocked.skills.add(k));
    }
    for (const [key, skill] of Object.entries(this.skills)) skill.unlocked = this.unlocked.skills.has(key);
    for (const [key, attr] of Object.entries(this.attributes)) attr.unlocked = this.unlocked.bonuses.has(key);
    this.currentPath = this.paths[TIER_KEYS[this.tier]] ?? "";

    // Sigils for Blackbirds: a Sigil bearer is at −10 to every Odweft test, slotted or not.
    this.sigils = this.parent?.items?.filter(i => i.type === "talent" && /^Sigil of /i.test(i.name)).length ?? 0;
    if (this.sigils) this.skills.odweft.base -= 10;
  }

  /** Called by the Actor once embedded items are ready, since armor alters the Threshold. */
  finalizeThresholds(armorDT) {
    this.armorDT = armorDT;
    this.damageThreshold = CharacterBase.thresholdSteps(this.bonuses.brawn + armorDT + this.modifiers.damageThreshold);
  }
}

export class WorldBeingData extends CharacterBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      kind: str(""),
      size: str("normal"),
      riskFactor: str(""),
      mortal: bool(true),
      printed: new fields.SchemaField({
        damageThreshold: num(0, { min: 0, max: 99 }),
        perilThreshold: num(0, { min: 0, max: 99 }),
        initiative: num(0, { min: 0, max: 99 }),
        movement: num(0, { min: 0, max: 99 }),
        dodge: num(0, { min: 0, max: 200 }),
        parry: num(0, { min: 0, max: 200 })
      }),
      description: html()
    };
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    const b = this.bonuses;
    const p = this.printed;
    this.initiative = (p.initiative || b.perception + 3) + this.modifiers.initiative;
    this.movement = (p.movement || b.agility + 3) + this.modifiers.movement;
    this.perilThreshold = CharacterBase.thresholdSteps((p.perilThreshold || b.willpower + 3) + this.modifiers.perilThreshold);
    this.tierLabel = "";
    this.slots = { talents: 0, techniques: 0, accouterment: 0 };
  }

  finalizeThresholds(armorDT) {
    this.armorDT = armorDT;
    const base = this.printed.damageThreshold ? this.printed.damageThreshold : this.bonuses.brawn + armorDT;
    this.damageThreshold = CharacterBase.thresholdSteps(base + this.modifiers.damageThreshold);
  }
}

/* ------------------------------------------------------------------ */
/*  Items                                                             */
/* ------------------------------------------------------------------ */

class ItemBase extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    // Flavor (rich text): the italic lead-in the book prints before an item's rules.
    return { description: html(), flavor: html(), source: str("") };
  }
}

class PhysicalBase extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      patronage: num(0, { min: 0, max: 20 }),
      quantity: num(1, { min: 0 }),
      equipped: bool(false),
      qualities: str(""),
      degradation: num(0, { min: 0, max: 3 })
    };
  }
}

export class WeaponData extends PhysicalBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      skill: str("melee", { choices: ["melee", "ranged"] }),
      damageAttribute: str("combat", { choices: ["combat", "agility", "brawn", "none"] }),
      damageDice: str("1d6"),
      damageBonus: num(0, { min: -20, max: 50 }),
      attackBonus: num(0, { min: -60, max: 60 }),
      range: str(""),
      rangeBase: num(0, { min: 0, max: 99 }),
      reload: num(0, { min: 0, max: 9 }),
      hands: str("1"),
      bane: bool(false),
      natural: bool(false),
      /** Edge for the optional 1.5 Bleeding/Shattering tokens: "" guesses from the name. */
      edge: str("", { choices: ["", "edged", "blunt", "none"] }),
      /** Printed attack chance for Antagonist attacks (0 = compute from Skill). */
      chance: num(0, { min: 0, max: 200 })
    };
  }

  get qualityList() { return parseQualities(this.qualities); }
}

export class ArmorData extends PhysicalBase {
  static defineSchema() {
    return { ...super.defineSchema(), damageThreshold: num(0, { min: -10, max: 30 }) };
  }
  get qualityList() { return parseQualities(this.qualities); }
}

export class ShieldData extends ArmorData {}

export class TrappingData extends PhysicalBase {
  static defineSchema() {
    return { ...super.defineSchema(), category: str(""), effect: str(""), consumable: bool(false) };
  }
}

export class TalentData extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      path: str(""),
      tier: num(1, { min: 1, max: 3 }),
      prerequisite: str(""),
      cost: num(1, { min: 0, max: 9 }),
      slotted: bool(false)
    };
  }
}

export class TechniqueData extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      kind: str("path"),
      path: str(""),
      tier: num(1, { min: 1, max: 3 }),
      prerequisite: str(""),
      cost: num(2, { min: 0, max: 9 }),
      abilities: new fields.ArrayField(new fields.SchemaField({
        name: str(""),
        cost: str(""),
        type: str(""),
        extinguish: bool(false),
        text: str("")
      })),
      slotted: bool(false),
      extinguished: bool(false)
    };
  }
}

export class BoonData extends ItemBase {
  static defineSchema() {
    return { ...super.defineSchema(), ancestry: str(""), mandatory: bool(false) };
  }
}
export class BaneData extends BoonData {}

export class AncestryData extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      ancestry: str(""),
      lineage: str(""),
      modifiers: new fields.SchemaField(Object.fromEntries(Object.keys(ATTRIBUTES).map(k => [k, num(0, { min: -3, max: 3 })]))),
      modifierText: str(""),
      boons: str(""),
      banes: str(""),
      fate: bool(true),
      /** The Boons and Banes this Ancestry or Lineage grants: innate ones always, choice ones offered when it is taken. */
      grants: new fields.ArrayField(new fields.SchemaField({
        uuid: str(""), name: str(""), img: str(""),
        type: str("boon", { choices: ["boon", "bane"] }),
        mode: str("innate", { choices: ["innate", "choice"] })
      }))
    };
  }
}

export class PathData extends ItemBase {
  static defineSchema() {
    return { ...super.defineSchema(), key: str(""), trappings: str("") };
  }
}

export class AlignmentData extends ItemBase {
  static defineSchema() {
    return { ...super.defineSchema(), examples: str(""), harmony: str(""), discord: str(""), challenges: str("") };
  }
}

export class VitiationData extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      category: str(""),
      distance: str(""),
      duration: str(""),
      levels: new fields.SchemaField({ imp: str(""), villein: str(""), lord: str("") }),
      outsider: str("")
    };
  }
}

export class SpellData extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      difficulty: str("standard"),
      distance: str(""),
      duration: str(""),
      learned: bool(true)
    };
  }
}

export class OutsiderData extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      station: str("imp", { choices: ["imp", "villein", "lord"] }),
      agreement: str("rapport", { choices: ["none", "rapport", "communion", "pact"] }),
      // Not used since 0.6.3: Tithe is one score on the Blackbird. Kept so the migration can read old worlds.
      tithe: num(0, { min: 0, max: 999 }),
      domains: str(""),
      vitiations: str(""),
      /** Comma-separated Remnants of the Od this Outsider offers (drives the Vitiations it teaches). */
      remnants: str(""),
      reckoning: str(""),
      /** Gathering Outsiders: how well the theurge knows it. */
      knowledge: str("apprehension", { choices: ["rumor", "averment", "apprehension", "erudition"] }),
      /** Weaknesses, Allies, Enmity, Goals and Favored Reckoning: for the Fateweaver only. */
      gmNotes: html()
    };
  }
}

export class TraitData extends ItemBase {
  static defineSchema() {
    return { ...super.defineSchema(), misfortune: str(""), ap: str(""), action: str("") };
  }
}

export class InjuryData extends ItemBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      severity: str("moderate", { choices: ["moderate", "serious", "grievous"] }),
      roll: num(0, { min: 0, max: 6 }),
      daimn: bool(false),
      bleeding: str(""),
      recuperating: bool(false)
    };
  }
}

/** Parse "Piercing (2), Reach, Slow" into [{key, label, value}]. */
export function parseQualities(text) {
  if (!text) return [];
  return text.split(/,(?![^(]*\))/).map(s => s.trim()).filter(Boolean).map(raw => {
    const m = raw.match(/^([A-Za-z\- ]+?)\s*(?:\(([^)]*)\))?$/);
    const label = (m?.[1] ?? raw).trim();
    const value = m?.[2]?.trim() ?? "";
    return { key: label.toLowerCase().replace(/[^a-z]/g, ""), label, value, raw };
  });
}

export const ACTOR_MODELS = { blackbird: BlackbirdData, worldbeing: WorldBeingData };
export const ITEM_MODELS = {
  weapon: WeaponData, armor: ArmorData, shield: ShieldData, trapping: TrappingData,
  talent: TalentData, technique: TechniqueData, boon: BoonData, bane: BaneData,
  ancestry: AncestryData, path: PathData, alignment: AlignmentData,
  vitiation: VitiationData, spell: SpellData, outsider: OutsiderData,
  trait: TraitData, injury: InjuryData
};
