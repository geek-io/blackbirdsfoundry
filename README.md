# Blackbirds for Foundry VTT

A Foundry VTT v14 game system for *Blackbirds*, the grim & perilous dark fantasy role-playing game powered by Zweihänder.

- System by: Geek IO Dev Team

<img src="assets/blackbird.svg" alt="Blackbirds" width="560">

[Official Geek IO Discord Link](https://www.geek-io.net/discord)  

All my work is always free, but a little bit of help is always appreciated!  
<a href="https://patreon.com/geekioshow"><img src="assets/Patreon-Logo.png" alt="All my work is always free, but a little bit of help is always appreciated" width="240"></a>

# v 0.6.4

- **Every window can be resized from its corner.** The bottom-right handle was hidden under the window's content; it can be grabbed again.
- **Item sheets fill their window.** The Description box grows to take the empty space.
- **Rich-text boxes.** Flavor, a trapping's Effect, an Alignment's texts, a Vitiation's Imp/Villein/Lord powers, a Technique's ability text and an Outsider's Reckoning are rich-text editors, like the Description.
- **Flavor text in its own box.** Every item has a Flavor box, filled from the book's italic lead-in: Boons, Banes, Techniques, Spells and Vitiations. The lead-in is no longer repeated at the top of the Description. Existing worlds are moved over once, on the Fateweaver's next login. Flavor also shows when an item is unfolded on a sheet or sent to chat.
- **Approving in the Charactermancer.** The Fateweaver can only approve a Blackbird that is out for review. A Blackbird the player has withdrawn cannot be approved, even from a window opened before the withdrawal.

# v 0.6.3

- **Tithe is one score.** A Blackbird has a single Tithe, owed to the Outsiders as a whole, as the book has it. It is no longer kept per Outsider, and a nephilim's Profane Geas counts in the same score. The Theurgy tab shows it with −/+, Sunset and Reckoning. Existing worlds are added up once, on the Fateweaver's next login.
  - Sunset adds +1/+2/+3 for each Pacted Imp, Villein or Lord, and +1 for the Profane Geas.
  - Wortcunning Spells now take −10 for every 10 Tithe, as Vitiations already did.
- **The Fortune pool no longer covers the player list.** It sits on top of the list and moves with it.
- **New Weaving counts who is at the table.** The suggested pool counts the players logged in, plus the Fateweaver. An aes is told from the player's assigned character.
- **Every window can be resized,** the roll and choice dialogs included.
- **Clicking an item's name unfolds it** on the sheet, showing its text with links to send it to chat or open it. Weapons attack from their chance; Spells and Vitiations are cast from the dice icon on their row.

# v 0.6.2

- The README banner fits on GitHub: the tagline is no longer cut off, and the banner is shown at a smaller size.

# v 0.6.1

- **Wortcunning Spells in the Charactermancer.** The Reward Points step lists every Wortcunning Spell at 1 RP each, as the book allows only at character creation. The chosen spells come with the Blackbird when it is made flesh.
- **Witch's Blood gives its spell.** In the Charactermancer, a Blackbird with Witch's Blood gets one Wortcunning Spell free, and the review warns until it is chosen. Dropping Witch's Blood on a Blackbird with no spells asks which one they know.
- **Optional: a free Talent and a free Technique.** A new world setting, *Charactermancer: a free Talent and a free Technique*. When it is on, the most expensive Talent and the most expensive Technique a player picks cost no RP.
- **Optional: the Zweihänder Reforged Peril Condition Track.** A new world setting. Peril runs Fine → Imperiled → −5% → −10% → −15% → Exhausted! (−20%) to Skill Tests, in place of ignored Skill Ranks, and Exhausted! does not incapacitate. Printed Antagonist attacks, Dodges and Parries take the penalty too.
  - On first reaching **Exhausted!**, a card offers to record the Affliction. It counts the Afflictions and Injuries, and at 4 or more warns that the Blackbird is Slain! unless they take a **permanent Scar**, which the card can record as a Bane.

# v 0.6.0

- **"World Beings" are now Antagonists**, everywhere they are named.
- **The Antagonist sheet is one page**, after the Zweihänder creature sheet. Attributes, Secondary Attributes, Dodge, Parry and AP sit at the top, with the condition tracks, attacks, Skills, Traits, Theurgy (when it has any), gear and lore below.
  - **Right-click an Attribute** to cycle the usual scores: 40 → 45 → 50 → 35, or 50 → 55 for Advanced-Tier Risk Factors. Shift + right-click goes backwards.
  - **Right-click a Skill** to cycle its Ranks from 0 to 3.
  - **Manual Overrides** (printed Bonuses, Thresholds, Initiative, Movement, Dodge and Parry) are tucked into a box that opens on click.
- **Action Points in the Combat Tracker:** each combatant shows their AP as pips. Owners click a pip to set AP. Player characters' AP is shown to everyone; an Antagonist's only to the GM and its observers.
- **Taking a Path offers its starting Trappings.** Drop a Path on a Blackbird and a window lists the Path's Trappings as choices, with room to add trappings no compendium defines.
- **A Weapon Technique brings its weapon:** learning, say, Axe gives the Blackbird an axe if they have none. The Charactermancer does the same.
- **Alignments are items.** Drop one on a Blackbird and it fills the Alignment box, showing its Harmony and Discord; a new one replaces the old.
- **Ancestries hold their Boons and Banes.** Each Ancestry and Lineage item lists the Boons and Banes it grants, innate and of choice. Drop more on it, switch them between innate and choice, or remove them. Taking the Ancestry gives what the list says.
- **Weapons and armor also appear in the Trappings tab**, as well as in Combat.
- **Fortune rerolls can be chained.** A rerolled test can be rerolled again with another coin, until a Critical or Supreme result stands. The old card marks itself Rerolled.
- **Click a result to see the dice.** On every Blackbirds card, click the rolled number or Damage total to show each die behind it.
- **Fortune on Damage:** a Damage card's *Fortune: make it a 6* button spends a Fortune coin (Misfortune for the GM). The last d6 becomes a 6 and explodes: another d6 is rolled and added, and every further 6 explodes again. It can be used again on the new last die.

# v 0.5.0

**The Charactermancer: build a Blackbird step by step, with the Fateweaver's review.**

- **Where:** the *Charactermancer* button at the top of the Actors tab (or `game.blackbirds.charactermancer()`). It lists your saved drafts, or begins a new Blackbird.
- **The steps follow the book** (pp.41–42, 90–92):
  - *Concept*: name, portrait, details, languages and backstory.
  - *Ancestry*: choose the Ancestry and its House, Element or Court. Set the Ancestral Modifiers (three +1 and three −1 for humans and nephilim, one more each for jötunnkin). Choose the Boon and Bane of choice; the innate ones are listed.
  - *Attributes*: roll 2d10+35 for the seven, once, in the open (the rolls go to chat). Bonuses and the Secondary Attributes are worked out for you.
  - *Path & Trappings*: choose the starting Path and pick its Trappings from the armory and trappings compendiums.
  - *Reward Points*: spend 9 RP on Bonus Advances, Skill Ranks, Talents, Techniques (Path, Servitor and Weapon), Patronage and Outsider rapport (the first imp is free). Costs, unlocked/locked and every Basic-Tier limit are checked. Pin which Talent and Techniques start slotted.
  - *First Threading*: the Fateweaver sets the Alignment and Dooming, and can leave notes.
  - *Review*: everything at a glance, with what still needs fixing.
- **Nothing saves automatically.** *Save to Chat* writes the draft to a chat card whispered to the player and the Fateweaver. Closing with unsaved changes asks first.
- **The card reopens the draft** for its player or any GM.
- **Review:** the player can *Submit for Review*. The Fateweaver can *Request Changes* (with a note), *Approve*, and *Export to Actors*, which creates the Blackbird with everything on it, owned by its player.

# v 0.4.1

- **The Accouterment Slot** now also holds an Outsider or a Servitor Technique, as well as a Weapon Technique. Servitor Techniques (Bodyguard, Falconer, Master of the Hounds) are their own kind; ones already in your world are converted on load.
- **The Bestiary is filed by Kind**, in the book's order: Accursed, Wolfen, Apocryphals, Beasts, Creatures of the Od, Daimn Forged, Elfwrought, Folk, Giants of Thule, Harbingers, The World Splinters, Lesser Outsiders, Recondites and The Aes. Servants of the Oligarchs are filed under their Oligarch. Each creature's *Kind* field is filled in to match.

# v 0.4.0

**Ancestries that build themselves, a Compendium Browser, Sigils, and the new Injury rules.**

- **Ancestries add their Boons and Banes.** Drop an Ancestry on a Blackbird and its innate Boons and Banes are added to the sheet, with a dialog to choose the "+ one Boon / Bane of choice". Dropping a Lineage (Aes House, Daimn Element, Nephilim Court) adds the Boon it grants. The Ancestral Modifiers are set, and changing Ancestry removes everything the old one added.
- **Compendium Browser and Importer.** Use the button in the Compendium, Items, Actors and Journal sidebars, or Game Settings → Compendium Browser, or `game.blackbirds.browser()`.
  - Search and filter Items, Actors and Journals by type, compendium, Path, Tier and Ancestry.
  - Open any entry, drag it onto a sheet or the sidebar, or *Give* it to your character or selected token.
  - Import one entry, or every result at once, into the world. Import keeps the compendium folders under "Blackbirds Compendium" and skips what was already imported.
- **Sigils for Blackbirds** (playtest). The Sigils of Rihtære, Eliese and Alma are in the Talents compendium, with their tiers and visions.
  - A Sigil takes a free Talent slot for good and gives −10 to Odweft.
  - It is refused to aes, daimn and nephilim.
  - A bearer cannot take Outsiders or Vitiations, or perform the Liturgy.
  - The Sigilist Patron type and *Sigilism: What is Known* are in the Rules Codex journal.
- **The Pythonic Liturgy** is now on the sheet: the circle beside each Outsider.
  - It has every modifier from p.259, and each Outsider has a Knowledge level (Rumor, Averment, Apprehension, Erudition, from *Gathering Outsiders*).
  - At Rumor, and for the untrained, the roll is Flip to Fail and every failure is Critical.
  - The Fateweaver is told privately when a Villein or Lord is out of reach.
- **Injuries.**
  - *1.5 Injury dice* (optional world setting, off by default): roll for Injury at every level a blow passes through (daimn from Level 4). Injuries become Moderate d4, Serious d6 or Grievous d8 Injury dice, rolled against the first damage die of every chain; a higher roll cancels the dice.
  - *Death Afflictions:* at Slain!, the card offers "Take a Death Affliction". It slots the Affliction, seals the Blackbird's Fate and brings them back at Level 5.
  - *The Hide of Titans* replaces Unflinching Endurance. A jötunnkin's damage card has a button that spends a Fortune, tests Toughness, and undoes the blow on a Success.
- **The Accouterment Slot.** Every Blackbird has one slot for a Weapon, Outsider or Servitor Technique, on top of their Technique slots.
- **New Aes NPCs:** the Moon Elf Commoner and the Autumn Folk Noble, with an *Aes as NPCs* journal page.
- **The rulebook's typefaces** (Adobe Garamond Pro, Minion Pro, Eskapade, Eskapade Fraktur, Bastard) are used when installed with the system. They are commercial fonts, so they are not in this repository; without them the sheet falls back to EB Garamond, IM Fell and UnifrakturMaguntia.

# v 0.3.0

**Errata, new Courts, and the Heavy is the Crown rules.**

- **Official Errata v1.3.1 is applied.**
  - *The Wheel:* Worn weapons deal −1 Damage and Frail −2. Ruined weapons roll Conjury dice (d4, no explosion) instead of d6, turn Bane dice into d6, and take −10 to hit. Armor loses 1, 2 or 4 Damage Threshold. A Ruined item that degrades again is destroyed. Point at the Wheel column on the sheet to read the effects.
  - *Brittle:* a Critical or Sublime Failure now Ruins the weapon. A Critical hit Ruins Brittle armor.
  - *Crushing (x):* no damage die rolls lower than x. A Critical removes 1 AP.
  - *Shrewd Attack* replaces Targeted Attack in the attack dialog. Aim at the vitals (Wounded) or the skull (Disoriented).
  - *Languages:* the sheet counts additional languages by [FB].
  - *Nephilim are Fateless* and get the new mandatory Bane.
  - The listed Techniques, Boons and the Child of Anhelios Affliction are corrected. Shiv deals [AB] Damage.
  - The Daimn Injury charts are reordered, with *Bent, Not Broken* and *Spitted* added.
  - Fifteen creatures hit harder with Bane of Flesh. The Bear and Dire Bear fight with Claw and Bite. Other bestiary fixes are included.
- **New content in the compendiums:**
  - *Updated Nephilim Boons* (1.11.2025), plus the new Court of Generosity and its Boon *A Throne for Thee*.
  - *Death Afflictions*: twelve for mortals, aes, daimn and nephilim.
  - *The Court of Generosity*: Trimbololio, Tachash and the Night Market, with all their Techniques and the Remnant of Transubstantiation.
  - *The Court of Humours*: Caduceus, Asclepius and Phthisic.
  - *Wormwalk*, *The Fervor* Affliction, *Superior Smithing*, the Cannon and Repeating crossbow, Gleaning Fruit, the Mask Hermetical and Bone Arrows.
  - The *Winter Elf Warrior*.
- **A Rules Codex & Errata journal** has the Spycraft Patronage table, the Night Market prices, the steps to knowing an Outsider, Bearers of Tithe, the Denizen of the Od table, and the errata that are table rules.
- **Optional 1.5 rules from the Heavy is the Crown Rules Codex.** Each is a world setting and all are off by default, so the book's rules stay the default:
  - *Effort dice:* exert for a d8 that explodes on 7–8, at +1 Peril.
  - *Bleeding & Shattering tokens:* edged and blunt critical hits leave tokens that can be cashed in. Each weapon has a new Edge setting.
  - *Flame dice & On Fire:* d4 pools that never explode, with Expose to Flames and Douse on the sheet. Burning is rolled automatically each Turn.
  - *1.5 starting Fortune:* × 3 instead of × 2.
  - The Codex's unfinished parts are not used yet: the Curse Threshold, Acts and weave points, heavenly transitions, and the Remnant of Marrow.

# v 0.2.1

**The patron's due, and the price of learning.**

- **Profane Geas for nephilim.** Every nephilim Blackbird gets a Tithe counter on the Combat tab, whether or not they practise theurgy. It is separate from any Outsider's Tithe. **Sunset** adds 1. **Reckoning** asks how much Tithe the patron's demand would remove: met, it comes off; failed, the Tithe rises by half that amount, rounded up. At 10 Tithe every Skill test takes −10 automatically. At 30 the nephilim is Slain! and the chat card says Fate cannot prevent it.
- **Locked and Unlocked.** Each Attribute and Skill now shows a padlock: open if a Path you walk unlocks it, closed if not, with the RP price at your Tier (1 RP × Tier unlocked, 2 RP × Tier locked). Clicking a Skill pip buys Ranks with RP and refunds them when lowered. The **+** beside Bonus Advances buys one. Both check the Tier limits and the RP you have left. Shift-click to change them without touching RP. Reward Points now show what is available.
- **Sort your gear and powers.** Weapons, Armor & Shields, Trappings, Talents, Techniques, Injuries, Outsiders, Vitiations and Wortcunning Spells have an A→Z button. Click it again for Z→A. Rows can still be dragged into any order by hand.
- **Quality tooltips.** Point at a weapon or armor Quality (Adaptable, Piercing (2), Slow…) on the sheet or the item to read what it does.
- **AP in combat.** Attacking with a weapon, enacting a Vitiation and casting a Spell now take their AP from the Blackbird during combat, including unlinked tokens. A Blackbird starts each combat with full AP.
- **Damage dialog.** Adaptable weapons start with "Wielded in two hands" ticked, and other weapons grey it out. The dialog is wider so its labels no longer wrap.
- **Fixed:** the Close and Toggle Controls buttons in the roll dialogs showed as empty boxes.

# v 0.2.0

**Blood, icons and Outsiders.**

- **The sheet bleeds with you.** After the Zweihänder sheet: each step down the Damage Condition Track fades another bloodstain onto the Blackbird or World Being sheet, and Slain! soaks it and reddens the edges. The stains are new artwork made for this system (`assets/blood/`).
- **New icons.** Items, creatures, injuries, Vitiations and conditions now use icons from [game-icons.net](https://game-icons.net) (CC BY 3.0), recoloured to bone, blood red or Od violet. Sheet buttons and symbols use [RPG-Awesome](https://github.com/nagoshiashumari/Rpg-Awesome) by Daniela Howe and Ivan Montiel (BSD 2-Clause). See **Credits & Licenses** below.
- **The Path emblems from the book.** The five Path emblems from *Blackbirds* replace the drawn ones, on Path items and on every Talent and Technique of a Path.
- **Outsider secrets are the Fateweaver's.** An Outsider's Weaknesses, Allies, Enmity, Goals and Favored Reckoning now sit in **Fateweaver's Notes**, which only the GM sees. Players keep its appearance, Court and Remnants. Outsiders already in a world are sorted out the first time the GM loads it.
- **Drop an Outsider, get its Vitiations.** Dragging an Outsider (an Imp, Villein or Lord) onto a sheet also adds every Vitiation of its Remnants, plus the Common ones that every Outsider can grant, each marked with the Outsider it came from. Vitiations the Blackbird already knows are skipped. The Outsider item has a new **Remnants** field that drives this.
- **Fixed:** the Wolfen Affliction was listed as "Olfen". The heading's first letter is set in a separate decorative font in the book and was being dropped.

# v 0.1.3

- **Fixed: the tabs on the Blackbird and World Being sheets did nothing when clicked.** Foundry v14 keeps the `tab` button action for its own tab system, so the sheet's own tab switching never ran. Every tab now opens, and the sheet remembers which one you were on when it redraws.

# v 0.1.2

**Coin and amulet.** The Fortune pool and the Fate amulet now look like the real things on the table.

- **Fortune coins.** The Fortune pool shows the Campaign Coins Blackbirds coins: the wheel face for Fortune and the skull face for Misfortune. Each coin is drawn as a small stacked token, and a coin lifts when you point at it.
- **Coin flips in chat.** Spending a coin posts a card showing the coin you spent turning into the other face.
- **Fate amulet.** The sheet header shows the bronze Fate amulet in place of the old gold disc. It loses its colour and darkens when Fate is spent, and goes almost black when it is sealed or the Blackbird is fateless.
- The token art lives in `assets/tokens/`. It is product artwork, so like the compendiums it stays on the local machine and the server and is not pushed to the repository. If it is missing, the sheet falls back to the old drawn coins.

# v 0.1.1

**The first Weaving.** Blackbirds can be made, rolled, wounded and slain in Foundry v14 (verified on 14.369).

- **Blackbird sheet.** The seven Primary Attributes with their Bonuses (tens digit + Ancestral Modifier + Bonus Advances), all 31 Skills with 0–3 Skill Ranks, and the Secondary Attributes worked out for you: Damage Threshold and Peril Threshold with their +6/+12/+18 steps, Initiative, Movement, Skill improvements per Tier and languages. Skills and Bonuses unlocked by the Paths you walk are picked out in gold.
- **Skill tests (p.17–22).** Click a Skill or Attribute to roll d100 under the Total Chance. The dialog takes the Difficulty Rating (Trivial to Arduous), modifiers capped at ±30, Flip to Succeed / Flip to Fail (both cancel), and an Assist die. Special Skills without Ranks are Flip to Fail. Peril ignores Skill Ranks automatically, and an Incapacitated! Blackbird cannot succeed. The card shows Critical and Sublime results and the Degrees of Success.
- **Fortune and Misfortune (p.24–26).** A Fortune pool sits above the player list. Players spend Fortune and it turns to Misfortune; the Fateweaver spends Misfortune and it turns back. **New Weaving** fills the pool with (players + Fateweaver) × 2, leaving aes out. Any test that is not Critical or Sublime can be rerolled from its chat card by spending a coin. The sheet has a **+1 AP (Fortune)** button.
- **Fate (p.28–29).** The Fate amulet sits in the sheet header. Spend it, and at the end of a Weaving flip once, then twice, then thrice to Reclaim it. When a blow would leave a Blackbird Slain!, the card offers to spend Fate.
- **Combat (p.163–177).** Initiative is 1d10 + Initiative with ties to the higher [PB], rolled again every Round (a world setting turns this off). Everyone starts the Opening Round with full AP; afterwards AP refills at the top of each Turn, one less if Stunned. Attacks, Targeted Attacks, Charge, Take Aim, Punishing, Distance bands and the −10 for each attack after the first are in the attack dialog, and AP is spent for you.
- **Dodge, Parry and Damage.** A successful attack card has Dodge and Parry buttons for the defender (with Fast, Slow, Defensive and Protective applied) and **Roll Damage**: 1d6 + the weapon's Bonus, exploding on 6, with Critical and Sublime dice, Crushing, Adaptable, Off-Hand, Surprised, Prone and Bane dice. **Apply** compares the total with each target's Damage Threshold (Piercing ignores armor), moves them down the Damage Condition Track, and rolls the Injury die at Levels 3, 4 and 5.
- **Peril.** A failed Resolve test offers to roll 1d10+1 Peril (more on Critical and Sublime Failures) and applies it against the Peril Threshold. Any sheet can **Suffer Damage** or **Suffer Peril** by hand.
- **Rekindling (p.191).** Safe or unsafe sleep restores Peril and Damage, Rekindles every Extinguished Technique and refills AP. Bleeding or Infected Blackbirds recover nothing.
- **Talents and Techniques.** Slots follow the Tier (one, two or three of each). Slotted Techniques list their three abilities; using one posts it to chat and spends its AP, and using an Extinguish ability Extinguishes the Technique until the next Rekindling.
- **Theurgy (p.259–262).** Outsiders hold their Station, Agreement and Tithe. Enacting a Vitiation asks for the Outsider, Power Level and Focus, accrues the Tithe, applies −10 per 10 Tithe, rolls Odweft (uncapped modifiers) and then the Odic dice; any 6 is an Odic Manifestation. Wortcunning Spells roll Wortcunning.
- **Alignment.** Harmony and Discord tracks with the Revelation steps at 3, 5, 7 and 10, and **Resolve Resonance** at the end of a Weaving.
- **World Being sheet** for NPCs and creatures, with printed Attribute Bonuses, Damage and Peril Thresholds, Dodge and Parry, attacks that roll their printed chance, and Misfortune Traits.
- **Conditions:** Bleeding, Blinded, Deafened, Defenseless, Disarmed, Disoriented, Engaged, Flanked, Grappled, Helpless, Knocked Out, Prone, Stunned, Surprised, Wounded, On Fire, Infected and Slain!, as token status effects.
- **Look and feel:** soot, old vellum, dried blood and tarnished gold, with UnifrakturMaguntia, IM Fell English and EB Garamond bundled (SIL Open Font License, in `assets/fonts`).
- Drag a weapon to the hotbar to make an attack macro.

**Compendiums.** The system lists nine compendiums: Armory, Trappings, Ancestries, Boons & Banes, Paths & Alignments, Talents, Techniques & Afflictions, Theurgy, Injuries and the Bestiary. Their contents are built from the rulebook and are **not** part of this repository; a copy installed from GitHub shows them empty. `tools/build-packs.mjs` builds them from `packs-src/` when you have it.

# Credits & Licenses

- **Blackbirds** is © Andrews McMeel Publishing. The Path emblems in `assets/icons/path-*.svg` are taken from the *Blackbirds* rulebook with permission. This system is an unofficial fan work.
- **Icons:** [game-icons.net](https://game-icons.net) by Lorc, Delapouite and other contributors, licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The icons in `assets/icons/gi/` were recoloured and had their square backdrop removed. Every icon, its artist and its page are listed in [`assets/icons/gi/CREDITS.txt`](assets/icons/gi/CREDITS.txt); see also [`LICENSES/game-icons.net.txt`](LICENSES/game-icons.net.txt).
- **RPG-Awesome** by Daniela Howe and Ivan Montiel, licensed under the [BSD 2-Clause "Simplified" License](LICENSES/RPG-Awesome.txt). The font and stylesheet are bundled in `assets/fonts/` and `styles/rpg-awesome.css`.
- **Fonts:** UnifrakturMaguntia, IM Fell English and EB Garamond, licensed under the SIL Open Font License (texts in `assets/fonts/`).
- **Bloodied sheet:** the idea comes from the [Zweihänder system for Foundry VTT](https://github.com/fh-fvtt/zweihander) (MIT). The bloodstain artwork is original to this system.
- **Fortune coins and Fate amulet:** artwork by [Campaign Coins](https://campaigncoins.com/collections/blackbirds). It is not in this repository (`assets/tokens/` is git-ignored).
