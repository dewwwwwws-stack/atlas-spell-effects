# Combat+ changelog

## 1.15.11

### All games

- **Condition auras show with no spell on the map.** A creature's condition auras (Charmed's hearts, Restrained's chains…) only appeared while some spell effect was out, and went away with the last one. Now they show whenever the creature has the condition.
- **Your own game systems play by the rules they're copied from.** A system of your own made from Pathfinder 2e (such as "PF2e Modified") now gets everything Combat+ does for Pathfinder 2e. Combat+ recognises it from Pathfinder's conditions; one made from Daggerheart, from Hope and Stress. To choose by hand, open one of its maps, then **Settings → Combat+ → Your game system**, and pick Pathfinder 2e, Daggerheart, other games or Automatic.
- **Combat+ is listed in Atlas's updates window** (Atlas 0.25 and later), beside Atlas, with its release notes. When a newer Combat+ is out, Atlas shows it there along with what changed.
- **The README now starts from your game system:** what Combat+ does in every game, then a table of what it adds in each one, with a section for each. From now on, these notes are grouped the same way.

### Pathfinder 2e

- **Second and third attacks from the statblock.** Each Strike on a statblock now has **−5** and **−10** beside its **Attack** button (agile: −4 and −8), so you can attack with different weapons in one turn: a sword first, then a dagger at −5.
- **Conditions count the way PF2e counts them.** Penalties of the same kind no longer add up: only the biggest circumstance penalty and the biggest status penalty count (frightened 1 and clumsy 2 on AC is −2, not −3). Also fixed or added:
  - **Unconscious:** off-guard (−2 AC), plus −4 to AC and Reflex. It was giving −4 AC only.
  - **Fatigued:** −1 to AC and saves.
  - **Encumbered:** counts as clumsy 1.
  - **Confused:** leaves the creature off-guard.
  - **A prone attacker:** −2 to its attacks.
- **Clumsy and enfeebled by attribute.** Melee Strikes use Strength, ranged ones Dexterity, and finesse ones whichever is better at the time, worked out from the statblock's attribute modifiers. Enfeebled also lowers the damage of melee and thrown weapons, and of propulsive ones by half.

## 1.15.10

- **Pathfinder 2e: cones start where the rules say.** On a PF2e map, a cone from a creature now points along one of the grid's eight directions, and starts on the edge of the creature's space instead of its middle: at the middle of the side it faces when aimed straight, at the corner when aimed diagonally. So its first square touches the creature's space. Turning it afterwards keeps it that way. Hold **Alt** while aiming for the old way: from the middle, in any direction. Other games' cones are unchanged.

## 1.15.9

- **Roll cards no longer end up hidden behind Atlas's dice results.** Combat+'s card moves below Atlas's dice cards while they show, but when several stood there at once and reached past the bottom of the map, it went back to its usual place, underneath them, with its Apply button out of reach. Now it goes beside them when there's no room below, and in front of them if the map is too narrow for that. It goes back to the top right once the dice results have gone.
- **It moves out of the way sooner** after a roll, instead of sitting under the dice results for a moment first.
- **Two maps open side by side:** each map's cards now make way only for that map's own dice results.

**Also in this version, from 1.15.8:**

- **Pathfinder 2e: a turn's Strikes, one card each.** A Strike's card now has a **Second attack (−5)** button (−4 if agile), and then **Third attack (−10)**. Each rolls a new card against the same targets at the right penalty. The earlier card stays as it is, applied or not, and doesn't close on its own while its next attack is still to come. Once another creature's card comes up, the turn is taken as over and the card closes on its own as usual. The "which attack" choice is still there for re-rolling a card at a different attack number, and there's a hotkey command for the next attack too.
- **Fixes around a turn's attacks:** the "Reroll the latest card" hotkeys now keep the attack's penalty (they rolled it as a first attack), and a creature added to a card from initiative is rolled at the card's attack penalty and with the attacker's conditions (Frightened 2 and so on).
- **Atlas's dice cards show the bonus.** When Combat+ rolls with Atlas's dice, the attack or save now shows as, say, `1d20+5` with its total, instead of a bare `1d20`. Combat+'s own card always counted the bonus; Atlas's card just didn't show it. Daggerheart's Duality Dice now show in Atlas's log as **Hope** and **Fear** (they were labelled "damage"), healing and temporary hit points are labelled as such, and a Spellcast Roll no longer throws a spare d6 when nobody has advantage.
- **Daggerheart: a player character's thresholds are found more often.** When a target's own token has no note linked, Combat+ now also looks at the token-library player character of the same name or picture, and then at a note named after the character. That covers a player added to initiative from the party (no token on the map) and a token placed before its note was linked. The token library is also read if it hasn't been opened yet this session.
- **A clearer card when the note is found but has no thresholds.** It now says the note lacks them (add `major` and `severe`, or `thresholds: 8/15`), instead of saying there's no note at all.
- Tidier for Obsidian's plugin review: two needless escapes removed from Daggerheart's threshold reading.

## 1.15.7

- **Tidier for Obsidian's plugin review.** Areas along the grid (diamonds, octagons, squares and hexes) are now cut to shape from code rather than the stylesheet, which Obsidian's checker flags as only partly supported; they look the same. Four needless type assertions removed.
- **The spell window's Rolls speak each game's language.** On a Pathfinder 2e map: *A saving throw* is **Fortitude, Reflex or Will**, with **Basic save**, **Heightened (+1)** and its rank, **Cantrip** and **Incapacitation**; an attack can be **a Strike** (and agile); PF2e's damage types. On a Daggerheart map: **a reaction roll** with its trait (Agility … Knowledge) and Difficulty, **an attack or Spellcast Roll** (an adversary's d20 or a PC's Duality Dice), **Physical / Magic** damage, **direct**, and dice from the caster's Proficiency. All of it is kept in the spell's note.
- **Daggerheart thresholds found under more names.** A player character's note can give them as *Major Threshold* / *Severe Threshold*, *majorThreshold*, *thresholds: 8/15* (or *8, 15*, a list, or *major* and *severe* inside it), inside a group such as *stats:*, or in its text or a table. A token with no note of its own is read from its library token's note. When none are found, the card says what to add.
- **Pathfinder 2e summons.** *Summon Animal*, *Summon Fey*, *Summon Undead* and the other summon-trait spells now open the summon window: any library creature with that trait (or any of several, "plant or fungus"), up to the level the summon trait gives for the rank it's cast at (−1 at 1st up to 15 at 10th), with a **Rank** choice. Creatures show their level, not a challenge rating.
- **Pathfinder 2e temporary Hit Points** (*False Vitality* and the like) are given from the card, more at a higher rank.
- **Cards say what a roll was against:** Daggerheart's Evasion or Difficulty; PF2e's critical saves against the DC. PF2e cards call advantage and disadvantage **Fortune** and **Misfortune**.

## 1.15.6

- **Areas along the grid is now a choice of three** (Settings → *Areas along the grid*), for spheres, cylinders and emanations (Fireball, Moonbeam, Spirit Guardians):
  - **Round**, as drawn (the default).
  - **As the map counts diagonals**: a square where diagonals count 5 ft, an octagon for 5-10-5, a diamond where they count 10 ft, and the squares a true circle covers where the map measures straight.
  - **Measured straight (Foundry)**, new: always the squares the area's true circle covers, as Foundry and other VTTs count an area on a grid, whatever the map counts for movement. Which squares count follows Atlas's own area rule (half of a square covered, its middle, or any of it), so Combat+, Atlas's rings and the drawn outline all agree. Set Atlas's rule to *its centre* for Foundry's way exactly.
- **Atlas's own areas follow the shape too.** A square goes into Atlas as Atlas's square area, and a diamond as its square turned a quarter, so Atlas draws, lights and counts the same squares; round a creature, they're grouped with it and move with it. The squares inside a circle are Atlas's circle, which Atlas counts by the same rule. Atlas has no octagon, so an octagon's Atlas area is its circle, and Combat+ counts who's in the octagon itself.
- Cubes, cones and lines are unchanged: a cube already lies along the grid, and cones and lines are caught by Atlas's area rule as before. A spell's range always follows the map's diagonal rule, as Atlas's ruler does.
- **Round areas are true circles.** Fireball and other round areas in Combat+ HD settle into a clean circle once they've burst out (and lasting ones always are), instead of a ragged edge that looked different every time.
- **Pathfinder 2e.** Combat+ now reads and rolls Pathfinder 2e spells and creatures by the PF2e rules. It follows the game system set for the map's collection in Atlas: on a Pathfinder 2e map everything is rolled the PF2e way, on a D&D map never. With no system set, the wording decides. D&D and other systems work exactly as before.
  - **Four degrees of success.** Saves and attacks come out as critical success, success, failure or critical failure: 10 over or under the DC moves a degree, and a natural 20 or 1 moves one more. The card says which.
  - **Basic saves:** double damage on a critical failure, full on a failure, half on a success, none on a critical success. A spell's own degrees ("Critical Failure The target is frightened 3…") give each creature what its degree says.
  - **Strikes:** a critical hit doubles the damage. A Strike's card has a **First / Second / Third attack** choice for the multiple attack penalty (−5 and −10, or −4 and −8 when agile), and rolls again when you change it.
  - **Heightening:** a spell cast at a higher rank adds its "Heightened (+1)" or "Heightened (5th)" damage. Cantrips are cast at half their caster's level, rounded up. The card has a **Rank** choice to roll again at another rank.
  - **Incapacitation:** a creature more than twice the spell's rank gets a degree better on its save.
  - **Conditions count:** frightened and sickened (the worse of the two), clumsy, drained, stupefied and enfeebled change the rolls they should, on targets and casters alike. Off-guard, prone, grabbed and the like lower AC by 2.
  - **Weaknesses, resistances and immunities** from a creature's statblock are used for each damage type, including physical, energy, all damage and "except".
  - **Persistent damage** is shown on the card and given as Atlas's Persistent Damage condition.
  - **Valued conditions:** a button on the card gives each creature the condition its degree gives, at its value (Frightened 2). A creature that already has a higher value keeps it.
  - **A player's own save** gets four buttons, one for each degree they rolled.
  - **Creatures:** Atlas's PF2e creature statblock is read: its Fortitude, Reflex, Will, level, AC, weaknesses, resistances and immunities. Every Strike gets its attack button, and an ability with a DC ("DC 33 basic Reflex") gets its save button.
- **Areas along hexes.** On a hex map, *Areas along the grid* now follows the hexes: a sphere or emanation covers the hexes as many steps out as it reaches (Fireball: 4 steps, 61 hexes), drawn as their outline (every look's edge, frost's ice or radiant's glow, follows the hexes), and who's caught counts the same hexes. *Measured straight* takes the hexes its true circle covers, by the collection's area rule. Before, hex maps always got a round area.
- **Checked against the whole of Pathfinder 2e's spells and Monster Core:** every one of the 780 spells with a save is read with the right save and basic or not. All 1,031 Strikes and 551 of 552 creature saves are read right; the odd one out is a creature's save against itself. Every D&D spell, creature and ability in both SRDs reads exactly as it did in 1.15.6.
- **Daggerheart.** On a map whose collection is set to Daggerheart in Atlas, Combat+ rolls by Daggerheart's rules (with no system set, text written the Daggerheart way is):
  - **An adversary's attack:** the GM's d20 plus its attack modifier against each target's Evasion; a natural 20 succeeds and adds the damage dice's highest total. Its standard attack line (*ATK: +2 | Club: Melee | 2d6+2 phy*) gets a button.
  - **A PC's Spellcast Roll or trait attack:** the Duality Dice once against each target's Difficulty; the card says *with Hope* or *with Fear*, and matching dice are a critical success with critical damage. Damage *using your Proficiency* or *Spellcast trait* rolls that many dice.
  - **Reaction rolls:** against the Difficulty given (else the one making them roll), half damage on a success where it says so; a player's own gets **Success** and **Failure** buttons.
  - **Damage as Hit Points marked:** resistance halves it first, immunity ignores it, then the thresholds say 1, 2 or 3 HP (none at 0); Apply marks them in Atlas. A PC with armour is told what an Armor Slot would bring it to (not for direct damage). Minions go down to any damage.
  - **Vulnerable** targets are rolled against with advantage, **Hidden** ones with disadvantage; the card offers the conditions a spell gives.
  - Checked against the Daggerheart SRD: all 130 adversaries' Difficulty, thresholds, HP and attacks, all 165 attacking features, and 77 of 79 domain cards that roll (the other two roll more than one way). D&D and Pathfinder 2e read exactly as before.
- **Set up for Pathfinder 2e and Daggerheart maps:**
  - The **built-in SRD spells** (D&D's) are no longer offered on a Pathfinder 2e or Daggerheart map, where they'd have been read by the wrong rules; they come back on a D&D map.
  - **Condition auras** for their own conditions: Off-Guard, Clumsy, Stupefied, Drained, Enfeebled, Doomed, Fleeing, Fascinated, Controlled, Dazzled, Concealed, Immobilized, Grabbed, Persistent Damage; Daggerheart's Vulnerable.
  - Daggerheart knows which targets are player characters (from Atlas's party), so they roll the Duality Dice and get the Armor Slot note even when their statblock only has an Armor number. Hit Points that fill up as they're marked are marked that way.
  - The settings say which games Combat+ rolls for, and warn on another game's map.

## 1.15.5

- **Areas along the grid, spheres too.** *Square emanations* is now **Areas along the grid**, and covers spheres (Fireball, Shatter, Darkness) as well as emanations (Spirit Guardians). With it on, an area follows the grid the way your map counts diagonals: a **square** where diagonals count 5 ft (the D&D default), an **octagon** for 5-10-5, a **diamond** where they count 10 ft, and round as before where the map measures straight. A 20 ft Fireball on a 5 ft-diagonal map covers 8 × 8 squares. Who's caught is counted the same way. Combat+'s own look is drawn in that shape; an animation pack's picture (JB2A's, BLFX's) is cut to an octagon or diamond, but its round picture can't fill a square's corners, so there Atlas's square area shows the edge.
  - A square goes into Atlas as Atlas's own square area. Atlas has no octagon or diamond area, so those are drawn and counted by Combat+ alone (with *Atlas Online view*, online players see Atlas's nearest, a circle).
  - Auras that follow a creature still show round in Atlas.
  - Off by default, as before.

## 1.15.4

- **Summons that go right after their caster find a player's entry too.** A player in Atlas's party list has no token in the tracker, so a summon of theirs (Find Steed, Summon Beast and the like) was left without a number. Now it's matched by the token the player was placed from, or by name, and goes on the player's number, right behind them.
- **The range on your map is the octagon it really is.** On a map counting diagonals 5-10-5, your view drew the spell's range as a circle while the player view drew it as an octagon, so where you aimed stopped short of the circle on a diagonal. Your view now draws the octagon too.

## 1.15.3

- **Spells pick up what a new version reads.** Once a spell had been cast, Combat+ remembered everything about it, including what it had read from its text at the time, and kept using that. So a spell first cast on an older version never got what a newer one reads. Find Familiar, cast before 1.15.1, kept summoning nothing and only played its animation. Now Combat+ remembers only what you change. Everything else is read from the spell's text again, so updates reach it. Spells remembered by older versions get the creatures they summon and those they bring along, keeping everything else you'd set.
- **The summon window lays itself out.** It no longer relies on how Obsidian lays out a window, which some setups broke: the list was squeezed to one side and the creature you point at didn't show.
- **Find Familiar offers every form it allows:** the forms it names first, then any other Beast of challenge rating 0 in Atlas's token library.
- **Pact of the Chain.** Find Familiar's summon window has a *Pact of the Chain* tickbox that adds its forms: Imp, Pseudodragon, Quasit, Skeleton, Slaad Tadpole, Sphinx of Wonder, Sprite and Venomous Snake (Imp, Pseudodragon, Quasit and Sprite with the 2014 rules). It's ticked by itself for a caster whose note names Pact of the Chain, and remembers what you last ticked for each caster.
- **Summoned creatures join initiative as their spell says.** "It rolls its own Initiative" (Find Familiar) rolls its own. "Shares your Initiative count … immediately after yours" (Animate Objects, Giant Insect, Summon Dragon and the like) goes right after its caster. You can still change it in the cast window.
- **Every summoning spell checked** (the SRD's, both rule sets, and a full library of others):
  - **How many, and of what.** The summon window now asks, when it matters, which **slot level** it's cast with and **what appears** (the 2014 Conjure Animals, Conjure Woodland Beings and Conjure Minor Elementals: one of CR 2, two of CR 1, four of CR 1/2 or eight of CR 1/4; Summon Lesser Demons' table). It then summons that many, one after another, more at higher slots: "twice as many with a 5th-level slot", "two additional undead creatures for each slot level above 3rd", Create Undead's four, five and six ghouls, Conjure Celestial's CR 5 at 9th level. A **How many** box shows the total, and you can change it (Esc stops early).
  - **Now read:** the 2014 Animate Dead and Create Undead (skeletons, zombies, ghouls, ghasts, wights, mummies), Danse Macabre, the 2014 Find Steed's forms (warhorse, pony, camel, elk, mastiff), the 2014 Phantom Steed (riding horse), the 2014 Giant Insect (giant centipede, spider, wasp, scorpion), Tiny Servant, Flock of Familiars (with Pact of the Chain), Druid Grove's awakened trees, Sticks to Snakes' four snakes.
  - **Things of their own:** Unseen Servant and the 2014 Faithful Hound now put a token down too.
  - Summon Lesser Demons rolls its own initiative, as a group.
  - The 2024 Conjure spells (Animals, Elemental, Fey, Celestial and the rest) aren't creatures with stat blocks, so they stay areas or a thing of their own, as before.
- **In the cast window**, *Summons creatures* → *These creatures* has *Or any other*: a creature type and challenge rating to offer as well as those named.

## 1.15.1

- **Much faster animations.** Combat+'s spell animations are now drawn inside Atlas's own map drawing instead of being copied into it frame by frame, which is what made them lag. Lasting spells also share one steady clock, and Atlas is only asked to redraw when an animation has actually changed. Each frame, Atlas's drawing settings are saved and put back once for all spells together, not once per spell. With several spells on the map, Combat+'s own work per frame dropped by over a hundred times in testing.
- **Riders work with every kind of spell, together.** A spell's main cast (an area, creatures clicked, a bolt or a wall) comes first, as usual. Then, in this order:
  1. The caster teleports, if *Teleports the caster* is on. You click where; their ring shows the distance set in the spell, and they can't land further.
  2. Its thing appears, if *A thing that can be moved* is on and the spell's area starts from its caster, or it's a wall. You click where.
  3. Its creatures are summoned (see below).

  The cast window's *Also* section says this order whenever a spell has riders. Before, a rider took the cast over and the area never showed. A spell with nothing else to cast (Misty Step) is just its riders.
- **The cast window only offers what can work.** *Pushes or pulls*, *How many* and *Difficult terrain* now show for walls and for spells that teleport too. They're hidden where there's nothing for them to act on: a spell that only teleports or only summons, or a thing that is all a spell makes. *A thing that can be moved* is offered for cones, lines, cubes and walls too.
- **Atlas's Measure tool is skipped for spells it can't do:** several areas (Meteor Swarm), riders, or a thing. Combat+ places those itself, so nothing is lost.
- **Choose Combat+'s own look for a spell.** In the cast window, or the window of a spell already on the map, pick *Drawn*. Under its colours you can now choose:
  - **Made of:** fire, frost, lightning, necrotic, a ward, webs, plants and the rest. *Automatic* names what Combat+ would pick by itself. Picking another kind also brings that kind's colours, which you can change after.
  - **Form:** what plants grow as (vines, thorns, flowers, grass).
  - **Sigil:** a ward's or arcane look's school sigil, or none.
  - **Conjures:** a thing drawn in it, such as circling spirits or whirling daggers.
  - **Mark:** what a spell on a creature shows on it, such as chains, hearts or a blessing.
  - **Flies as:** how a bolt goes, such as an orb, a beam, darts or an arrow.
  - **Time:** as usual, fast, slow and backwards, or held still.
  - **Floor:** whether the map shows through a lasting area or it hides what's in it.

  Saved spells keep these choices. Before, Combat+ always picked the look from the spell's name, so a Fireball could only ever be fire.
- **Set a spell's rolls yourself.** The spell window has a new *Rolls* section. Leave it *From its text*, or choose *Nothing*, *An attack roll*, *A saving throw*, *Damage (no roll)* or *Healing*. Then set:
  - the attack bonus, or the save, its DC and half on a success (empty bonus or DC: the caster's own);
  - each part of its damage, dice and type, adding or taking away parts;
  - the dice added for each slot level above its own.

  Saved spells keep these.
- **A moving preview of Combat+'s look** in the spell window, under its choices. It follows what it's made of, its forms and its colours as you change them. A spell that goes off at once replays every few seconds.
- **Dimension Door, and spells like it:**
  - Damage the caster takes on a mishap ("you … each take 4d6 Force damage, and the teleportation fails") is no longer rolled at the creatures around them. This also applies to Contact Other Plane, Thought Form, Wish and Life Transference.
  - While you choose where to go, the hint shows how far it is ("120 of 500 ft").
  - It can bring creatures along. After the caster lands, click a creature that stood within 5 feet of them, and it lands beside them, on its own side. The cast window's *Brings creatures along* sets how many; it's read from the spell's text ("You can also teleport one willing creature").
- **Summoning shows what you're picking.** The list shows each token's picture, and beside it the creature you point at: its picture, type, Armour Class, hit points, speed, challenge and ability scores, with a button to open its statblock.
- **Summoned creatures can join initiative.** Under *Summons creatures*, *Initiative* can be:
  - *Not added*;
  - *Right after the caster*, on the caster's count;
  - *Rolls its own*, with its statblock's initiative bonus or its Dexterity.

  A creature put right after its caster stays there when Atlas re-sorts the tracker. Creatures whose statblock is kept inline in their note (as Fantasy Statblocks writes them) are matched by the type and stats in that block.
- **A sweep of every spell and creature**, the SRD's and a full library of non-SRD ones (about 1,350 spells and 28,000 creature abilities), checked against 1.15.0:
  - **Summons read from more spells:**
    - by a stat block's name: Animate Objects, Spirit of Death, Sticks to Snakes;
    - from a list of forms: Find Familiar, Find Greater Steed;
    - corpses that rise: Animate Dead (Skeleton or Zombie), Create Undead (Ghoul, and Ghasts, Wights and Mummies at higher levels);
    - the 2014 Conjure spells: a creature type and its challenge rating.

    A summoned creature's own save (Summon Greater Demon's) no longer asks for a target first.
  - **More damage read:**
    - "Force damage equal to 1d8 plus your spellcasting ability modifier" (Spiritual Weapon, Flame Blade, Arcane Sword);
    - a choice of types ("5d8 Acid, Cold, Fire, Lightning, or Thunder damage", Glyph of Warding);
    - a set amount with a save ("20 Radiant damage", Guardian of Faith);
    - Delayed Blast Fireball's 12d6 base;
    - "15 (1d12 + 4 plus 1d8) slashing damage".
  - **Creatures:**
    - An attack written only as "+7 to hit, reach 10 ft." now gets its attack button.
    - A burst round a creature named in its own text ("each creature within 20 feet of" a creature named in its text: Wing Attacks, Frightful Presence) is now an area round it, not one creature.
    - Hit-point lines ("95 (7d12 + 49) plus … per player character") no longer get a dice button.
  - **Teleports after a spell's cast** are read too: "You then teleport to an unoccupied space within 5 feet of one of the targets" (Steel Wind Strike), "…of the end of the Line", "…within the spell's area".
  - A spell can bring a willing creature from further than 5 feet when its text says so ("One willing creature within 60 feet … also teleports"); Thunder Step brings one along too.
  - **Conditions:**
    - Ones listed together are all read ("falls prone, becoming incapacitated": Hideous Laughter; Divine Word's Stunned).
    - Ones a spell takes away are not given ("have the Blinded, Deafened, and Poisoned conditions removed", Mass Heal).
  - **A creature's save or damage at one creature** (a glare, a spit, a smite) now flashes in Combat+'s look on the creature when *Animations for attacks* is on. Before, only attacks were animated.
  - **Looks by name:** fireworks are fire, sand is earth, snakes and vines are plants.
- **Saved spells keep their summons.** Before, saving a spell dropped the creatures it summons.
- **Summon creatures from Atlas's token library.** In the cast window, under *Also* → *Summons creatures*, pick either:
  - *These creatures*: tokens by name.
  - *Any that match*: a creature type (fiend), a word its type or tags hold (demon), the highest challenge rating, and how much higher it goes for each slot level above the spell's own.

  When cast, after any other part of the spell, you pick from the matching tokens (with a slot level choice when it upcasts), then click where it appears, within the spell's range. It comes in as Atlas puts one down: its picture, size, statblock and hit points. Spells that name a stat block (Summon Beast's Bestial Spirit) or a challenge rating (Summon Greater Demon: a demon of CR 5 or lower, +1 per slot level) are set up from their text.
- **Where spheres and cubes land.** Settings → *Where spheres and cubes land*:
  - *By size* (the new default): an area an odd number of squares across, such as a 5-foot cube like Cloud of Daggers, fills squares. One an even number across, such as a 20-foot-radius sphere, sits on a grid corner as before.
  - *Grid corners* or *Square middles*: always that, if your table rules it so.
- **Statblocks in any language.** Settings → *Your statblocks' words*: one pair a line, your words = the English ones (for example "Attacco con arma da mischia = Melee Weapon Attack", "Colpito = Hit"). Your statblocks then get the same attack, save and damage buttons as English ones. Dice in words Combat+ can't read at all still get a button that rolls them, but not dice that say how long something lasts ("1d4 rounds").
- **Toll of the Dead (and spells like it):** the card now shows both dice, the 1d8 and the 1d12 for a creature missing hit points, so each creature's damage matches what's shown.
- **Show players only your players' aims.** Settings → *Show players where you aim* → *Whose spells players see aimed*: *Players' characters only* keeps a monster's aim and range hidden. Hold **Ctrl** (Cmd on a Mac) while aiming to flip it for that one spell, either way.
- **Show players the spell's range.** Settings → *Show players the spell's range*: its dashed ring round the caster shows on the player window too, while you aim. With *Atlas Online view* on, it's shown to online players as a plain Atlas area while you aim, and taken away when you cast.
- **The range ring matches the map's diagonals.** On a map counting diagonals 5-10-5 the ring is drawn as an octagon, as far as the spell really reaches. The area now goes right up to it on a diagonal too; before, the circle went further than the spell could.
- **Conditions from spells:**
  - The conditions you pick for a spell now go on whether *Mark creatures in spells* is on or off (that setting only adds the "In a spell" marker).
  - A spell cast **on a creature** now gives it its conditions (before, it gave them to nobody).
  - An **instant** spell can give conditions too. They go on as it's cast (when it's rolled, only on those that fail their save or are hit) and stay after the spell is over, until you take them off.
- **A button you add by hand always does what you set**, whatever its text reads as: "2d6+1 Physical Damage" no longer skips the shape and look you gave it.
- **Cards stay below Atlas's rolling 3D dice**, not only its result cards.
- **Licence:** the licence file is the plain MIT licence again, so GitHub recognises it. The notes on the school icons and the Arcane Hand's shape moved to NOTICE.md.

## 1.15.0

- **New: Combat+'s HD animations.** Combat+'s own animations are now drawn live on your graphics card, in place of the old Smooth and Pixel looks. If you had either, you have HD now. Every kind of spell has its own look (fire, frost, lightning, thunder, acid, poison, necrotic, radiant, force, psychic, healing, nature, webs, swarms, fog, darkness, portals, wards, time and more) as bursts, cones, lines, walls (straight, bent or round) and lasting areas.
- **Bolts and rays** fly from the caster: Fire Bolt's orb, Eldritch Blast's and Disintegrate's beams, Magic Missile's and Scorching Ray's darts, lightning that forks. Plain weapon attacks show their swing, arrow, crossbow bolt or sling bullet.
- **Spells on a creature show what they do to it:** a blade circling it for Magic Weapon, a reticle for Hunter's Mark, chains for Hold Person, bark for Barkskin, wind for Fly, an eye for True Seeing, a swirl for Polymorph, and many more.
- **Touch spells that work on a creature** (Magic Weapon, Shillelagh) now go on the creature you click, showing their mark, instead of a spot you place by hand.
- **Creature abilities get fitting looks:** a Trample, Constrict or Fling shows dust and debris, a Swallow acid, a Pounce or Charge a rush of wind, a gaze or roar a psychic ripple, a Slowing Breath slowed time.
- **Condition auras** (Settings → *Condition auras*): tokens show their conditions round them: hearts when charmed, chains when restrained, ice when frozen, flames when burning, a shimmer when invisible, and the rest of Atlas's conditions.
- **Things of their own:** Spirit Guardians' spirits, Spiritual Weapon's and Arcane Sword's blades, Arcane Hand, Cloud of Daggers, Dancing Lights, Flaming Sphere.
- **A caster's flourish** at their feet as they cast, the spell's **school of magic sigil** in ward and arcane circles, and **quick colours** for each kind in the cast window.
- **Square emanations** (Settings → *Square emanations*): areas round a creature as squares along the grid, not circles.
- **Kept smooth:** the animations get ready in the background once Combat+ starts, so casting never stops the map; with lots of lasting spells out at once, each is drawn a little less often. On a computer whose graphics can't draw them, Combat+ uses a simpler drawn look on its own.
- **Credits:** the Arcane Hand's shape is adapted from JB2A's (CC BY-NC-SA 4.0); the school icons are Wizards of the Coast's, used under its Fan Content Policy. Both are noted in the README and LICENSE.

## 1.14.6

- **Less lag while spells are cast and Atlas's dice roll.** Keeping Combat+'s cards below Atlas's dice results (new in 1.14.5) measured those results over and over while things moved on the map, which made the whole page lay itself out again each time, just as Atlas's dice were rolling. They're now measured a few times a second in the background, only while a Combat+ card is showing.

## 1.14.5

- **A button you add by hand always shows.** An ability like "2d6+1 Magic Damage" was read as damage dealt straight to a creature, so the button you'd given it disappeared while attack buttons were off. A button you add yourself now always stays.
- **Cards no longer hide under Atlas's dice results.** While Atlas shows its dice results in the top right, the Combat+ cards move down below them. Once the results go, the cards move back up.

## 1.14.4

- **No more Atlas flames under animations.** A spell's Atlas area used to get Atlas's own Fire, Frost… look even with a BLFX, JB2A or Combat+ animation playing over it. The flames were drawn twice and stayed behind on lasting spells. Now the area under an animation is plain, in the spell's colour. The look is kept where Atlas's area is all there is: the Atlas Effects style, *Atlas's area only*, the Online view, and areas you drew yourself.
- **Fixed for Obsidian's review:** the What's new window let go of what it draws when it closes, instead of holding on to it until Obsidian quits. Two needless type casts were removed.
- **The README says how the clipboard is used:** never read, only written when you press **Copy** on a report.

## 1.14.3

- **Fixed: Shift sometimes missed when aiming a breath from a flying creature.** Holding Shift aims a flyer's cone level instead of down at the ground, but Combat+ only noticed Shift when the mouse moved, and only on the map's own window. When it missed it, the breath stayed aimed down, and its footprint looked like a cone with a rounded end. Now Shift takes effect the moment you press or release it, without moving the mouse, even when the keyboard is focused on another pane or a pop-out window.
- **Fixed: healing yourself didn't roll.** A heal cast on its own caster (a Second Wind spell note, "Cast on <caster>") played its animation but rolled nothing. Now it rolls, shows its card and heals. A healing area around the caster heals the caster too. Damaging areas still leave the caster out.
- **Healing abilities in statblocks get a Use button.** "You regain Hit Points equal to 1d10 + 1", a troll's "regains 15 Hit Points", "regains 10 (3d6) Hit Points", a potion's "regain 2d4 + 2 Hit Points": a **Use** button rolls the healing and applies it to the creature itself. One that heals another ("a creature you touch regains…") asks who, and the healer can pick themselves. "+ your Fighter level" adds the creature's level.
- **Fixed: melee reach to big creatures.** Distances between creatures are now counted square to square, as Atlas's own ruler counts them. Standing next to a dragon is 5 ft wherever along its side you are, even if its token was dragged slightly off the grid.
- **Rolls thrown with Atlas's 3D dice.** Combat+'s rolls are now thrown with Atlas's own dice, on the map and into its dice log, so everyone sees them land. Each throw is labelled with who rolls it and what for: a Fireball's saves under each creature caught, its damage under the caster. The card uses the numbers Atlas's dice came to, and advantage and disadvantage follow Atlas's dice rules. Settings → Rolling → **Roll with Atlas's dice** turns it off. With no Atlas dice available (an older Atlas), Combat+ rolls as before.
- **The README has a Quick start** and a short "Something not working?" list.
- **New: Boss Loot's BLFX animations.** Boss Loot's free BLFX pack (100 animations, about 70 MB) is built in alongside JB2A's, used with the Boss Loot team's permission.
  - Every BLFX animation is in the cast window. Each is fetched from Boss Loot's GitHub the first time it's used, into a **BLFX** folder in your vault, with a credit and licence note beside it.
  - A new animation style, **BLFX (JB2A for the rest)**: a spell or attack BLFX has an animation for gets it, and JB2A's covers everything else. That means Fireball, Wall of Fire, Scorching Ray, Fire Bolt, fire breaths and cones, Cure Wounds and other heals, Hypnotic Pattern, Thunderwave, Earthquake, lightning bursts, and bows, spears, greatswords, greataxes, halberds, flails, clubs and rapiers.
  - Switching between the JB2A and BLFX styles re-picks the animation for spells you've cast before. Spells you've **Saved** keep theirs.
  - **Download everything** fetches BLFX's too. Switching **BLFX** off (Settings → Animations) stops it.
- **Animation packs in your own order.** Settings → Animations now lists the packs (JB2A, BLFX) in the order they're tried. Each can be on or off, and an arrow moves it up. For each spell or attack, Combat+ uses the first pack with an animation that fits. For spells none of the packs covers, **Where none of them has one** chooses Combat+ (Smooth), Combat+ (Pixel) or **Atlas Effects**. Atlas Effects shows the spell only as Atlas's own area, in its Fire, Frost and other looks, as online players see it (bolts, spells on a creature and walls too). If Atlas can't show an area for it, Combat+ still draws it. The Animation style list has quick presets: JB2A, **BLFX, then JB2A**, **BLFX, then Combat+'s own** (no JB2A at all). Any other mix shows as Custom. Switching a pack off stops its animations being offered or picked. A spell you've Saved with one still plays it.
- **BLFX matched across whole spell lists.** BLFX animations are matched by what a spell actually deals, with Pathfinder's damage types too (electricity, sonic, mental, vitality, void, spirit, persistent bleed), and by what it does:
  - fire bursts, rings, burning zones, cones, rays and walls;
  - lightning, thunder, force, psychic and radiant bursts and shots;
  - heals, charms and trances, laughter and madness;
  - pulls and gravity, force pushes, pits, quakes and fissures, bleeding, binding chains and wind blasts.

  Damage a spell only mentions doesn't count: extra damage on a hit, a teleport's mishap, something that only burns if set alight, or "can't be charmed".
- **What's new pops up after an update.** Like Atlas's own, a window shows what changed since the version you last used, with the newest open and older versions folded below. Untick *Show this after each update* to stop it. Reopen it any time with the command *What's new in Combat+* or the button at the top of the settings.
- **Tidier settings.** Fewer rows with shorter descriptions: the animation packs, fallback look, attack animations and folders are together under **Animations**. *Show players the area while you aim* and *Preview style* are now one list, **Show players where you aim** (Off, Outline, Filled, Animation). The round length sits beside *Count rounds on lasting spells*. Each SRD setting is now one row. *Atlas Online view* is the **Atlas Effects** style, or its command.
- **A shorter README**, regrouped into Animations, Casting, On the map, Statblocks, Rolling and Your spells.
- **Faster.** Breaths aimed down from above work out their footprint once instead of every frame. Choosing animations reuses the JB2A file list instead of rebuilding it several times a cast.

## 1.14.2

- **Height counts in ranges.** A token's height (set from its right-click menu in Atlas, under **Height**) now counts wherever Combat+ measures between creatures, the same way Atlas's own ruler counts it. A dragon 30 ft up is out of a 20 ft range even when it's in the next square.
  - Picking targets in range, "within 5 ft" choices and spells that jump to nearby creatures all follow it.
  - A caster up in the air gets a smaller range ring on the ground, and can't place an area beyond it.
- **Breath from above.** A cone cast by a creature up in the air (Atlas's **Height** on its token) can now be aimed down at the ground. Point at a spot on the ground and it breathes down at it. Point right under the creature and it breathes straight down. Hold **Shift** to aim level as before.
  - What's drawn is where the cone meets the floor: a circle straight down, an oval at an angle. A dragon 80 ft up breathing an 80 ft cone straight down covers an 80 ft circle, since a cone is as wide as it is long. From 40 ft up it's a 40 ft circle, because the rest goes into the ground.
  - Who's caught is worked out in three dimensions, from each creature's feet to the top of its space. A creature flying under the dragon is caught only where the cone is wide enough at its height.
  - It follows Atlas's flat or round cone ends. Flat ends (as the rules have it) reach the full circle. A round end only reaches the floor straight below its full length.
  - With Combat+ (Smooth) or (Pixel), the exact shape is drawn. With Atlas Effects, Atlas's nearest shape is used: a circle, or a band for a long oval. With JB2A, a breath straight down plays the same element's burst instead of a cone.
- **Passes Obsidian's automatic review again.** The issues its scan found are fixed. Nothing looks or works differently.

## 1.14.1

- **The Pixel look is now its own animation style.** The **Animation style** list at the top of Combat+'s settings now reads **Atlas Effects (works with Online)**, **Combat+ (Smooth)**, **Combat+ (Pixel)** and **JB2A**, so you pick Pixel in the same place as the others. The separate "Combat+ look" setting is gone. **Pixels to a square** is still under animation files when Pixel is on.
- Each style has its own command ("Animation style: Combat+ (Pixel)" and so on), so you can give any of them a hotkey.
- **Slightly lighter drawing for Combat+ (Smooth).** The parts of a smooth look that have faded out are no longer drawn at all. Nothing looks different.

## 1.14.0

- **New drawn looks.** Spells drawn by Combat+ itself (the "Drawn" choice, used when there's no animation file) now look like what they're made of, and they move:
  - **Fire** flickers with flames and drifting embers. **Frost** has frost cracks, ice crystals, falling snowflakes and glints. **Lightning** crackles with forking bolts and sparks. **Thunder** sends out shock rings.
  - **Acid** bubbles, **poison** and **mist** roll as clouds, **necrotic** swirls inward, and **darkness** is deep and inky, with faint wisps.
  - **Radiant** shines with rays and rising motes. **Force** shows a shimmering hex ward, **psychic** spirals, and **water**, **nature** (vines and leaves) and **arcane** (a ring of runes) each have their own look.
    - Ten more looks for spells that deal no damage: **healing** (soft glow and glints), **ward** (a ring of runes, for abjurations like Silence or Magic Circle), **illusion** (shimmering), **prismatic** (rainbow bands), **portal** (a swirling vortex, for teleports and summons), **time** (a dial, for Haste and Slow), **web** (threads and dew), **wind** (rushing streaks), **earth** (cracks and rubble) and **swarm** (buzzing insects).
- **Every spell in the 2024 SRD (5.2.1) has its own look and colours**, all 339 of them: Spirit Guardians is radiant, Web is white threads (not fire, even though fire burns it), Insect Plague is a swarm, Teleportation Circle is a portal, and so on. Other spells and creature abilities are matched by their damage type, then their Atlas look, then their name, then their colour. You can still pick your own colours.
- **Auras and zones are see-through.** Lasting areas that don't block sight (Spirit Guardians, Silence, Magic Circle, a ward or a healing aura) now show the floor and the creatures in them. Clouds, darkness and swarms stay solid, since they block sight.
- **Spells going off** burst out from where they start, with sparks flung outward, then fade. Fireball grows from its centre. Cones and lines keep their shape and sweep out smoothly from their point, rather than stretching.
- **Cones follow Atlas's cone setting everywhere.** If your game system makes cones round-ended (Atlas's default) or flat-ended, Combat+'s own cones now match it too, not only those that are Atlas areas. That includes the aiming preview and the cast window's tile, and it changes who a cone catches in the same way it does in Atlas.
- **Lasting spells** keep moving gently for as long as they last: pictures slowly fading one into the next, and motes drifting, without any jumps.
- **Walls** drawn with corners get the same looks along every stretch.
- **Effects on a creature** (Shield, Bless and the like) are drawn more lightly, so the token still shows through.
- The cast window's **Drawn** tile now shows the look as it will appear on the map.
- **New: a Pixel look.** In Combat+'s settings, under animations, **Combat+ look** offers **Smooth** (the glowing looks above) or **Pixel**. Pixel draws spells in chunky pixels that flicker about ten times a second, like an old game:
  - Fireballs burst hot at the heart and ragged at the edge, and cones and lines sweep out.
  - Clouds and darkness are solid. Auras like Spirit Guardians or Silence are just a ring of pixels and a sprinkle inside.
  - Webs are threads, and motes become pixel sprites: embers, snowflakes, sparks, bubbles and leaves.
  - Spells that stay on a creature show a little pixel sign rising over its token: **+** for healing, **z z Z** for Sleep, hearts for charms, an hourglass for Slow, chevrons for Haste, a **!** for fear, a skull for necrotic, a shield for wards.
  - **Pixels to a square** (4–16) sets how chunky it is. A command, "Combat+ look: Pixel or Smooth", switches between the two.
  - It only changes Combat+'s own drawn looks: JB2A animations and Atlas's areas are drawn as before.
- **Spells whose area only picks who they affect.** For Slow, Fear, Hypnotic Pattern, Sleep, Confusion, Calm Emotions, Weird and Faerie Fire, the area is there only while you cast: it shows who's caught, then it's gone. The spell then stays on each creature that failed its save, as a soft ring in the spell's look, until you end it on that creature (when it saves, or the spell ends). Without rolling, it goes on every creature caught. Other spells are read the same way from their own text: if the creatures in its area save or are left with something that lasts ("for the duration", "until the spell ends", "until the end of its next turn"), and nothing says the area itself stays (no creature entering it or ending its turn there, no terrain, light, darkness or cloud in it, no moving it), the spell stays on those creatures instead. You can always tick or untick **Stays on those it affects** in the cast window.
- **Better looks for spells with nothing else to go by.** A spell with no damage type, no Atlas look and no telling name used to be guessed from its school's colour, so conjurations came out as fire and abjurations as lightning. Each school now has its own look: abjuration a ward, conjuration a portal, divination and transmutation arcane runes, enchantment psychic, illusion shimmering, necromancy necrotic. Healing spells get the healing look, and summoning spells get a portal.
- **Spells that stay on creatures, in every style.** With Combat+'s drawn looks, each affected creature gets a soft ring in the spell's look. With JB2A animations, each gets JB2A's animation for a creature, picked for that spell. With Atlas areas only, each gets an Atlas area following its token.
- **The Atlas look follows the spell's own look.** For SRD spells, the Atlas look (fire, frost, lightning, mist, radiance, shadow) now matches the drawn look. Web no longer gets fire, Fire Shield gets fire rather than frost, and spells Atlas has no look for get none.
- **Fixed: a light radius read as the spell's area.** A spell cast on one creature that makes it glow (Starry Wisp, and similar spells that set a creature alight or outline it in light) was drawn as a big circle the size of its light. It's now cast at the creature: a bolt for an attack, or on the creature.
- **Fixed: breaths and beams used again left on the map.** For spells whose cone or line is used again with an action on later turns (Dragon's Breath, and similar breath, beam and wave spells), the area now goes off each time, like a Fireball, instead of staying on the map for the whole duration. Cast it again for each use.
- **Fixed: pushed even after a successful save.** When Combat+ rolls the saves, a spell that pushes or pulls (Thunderwave, Gust of Wind and the like) now waits for the rolls. Only creatures that failed their save, or were hit, are moved. A player rolling their own save is left in place until you mark it failed on the card. A failed save turned by Legendary Resistance puts the creature back. Without rolling, Combat+ can't know who saved, so everyone in the area is still moved, and Ctrl+Z puts them back.
- **Better JB2A animations for spells that do no damage.** Areas that used to get their school's plain circle now get the nearest animation in the free pack, by what the spell does, for any spell list:
  - Illusions over an area shimmer, and wards and blessing auras glow a soft blue.
  - A hush or antimagic zone is a dome, and a warning spell like Alarm sweeps like radar. A trap gets chains, and a light gets a glowing orb.
  - Songs get music notes, and charms over an area get hearts. Plants that grow get plant growth, walls of stone get falling rocks, and spells that move the ground crack it.
  - Gust of Wind now uses its own animation, and a healing aura of 1 hit point is shown as healing.
  - Cones and glyphs or circles drawn on the ground (Magic Circle, Hallow, Glyph of Warding) are as before, because the pack has nothing closer.

## 1.13.20

- **Works with Atlas 0.22.** Atlas 0.22 moved the part that says what the player window is showing, so spells stopped appearing on the players' screen (the TV or player window). Combat+ now finds it in either place, so spells show for players again on Atlas 0.22, and older Atlas works as before. Everything else Combat+ uses in Atlas (areas, walls, lights, tokens, initiative, the dice log, statblocks, the drag ruler and the map's layers) was checked against Atlas 0.22 and is unchanged.

## 1.13.19

- **Fixed: animations stuck as still pictures on newer Atlas.** Since Atlas 0.20, Atlas only redraws its map when it sees something change, and a video moving on to its next frame isn't something it notices by itself. Combat+ now asks Atlas to redraw on every new frame, so spells animate again: Fireball, Fire Breath and other cones, Wall of Fire and other walls, lasting spheres like Darkness, and everything else. Older Atlas works as before.

- **Fixed: a wall drawn with corners became one straight Atlas area.** With Atlas areas only (Atlas Online view), a wall you zigzag now gets an Atlas line along every stretch, with the wall's look on each. Dragging the wall's area in Atlas moves the whole wall, corners and all; deleting any of its lines ends the spell, as with any area. Creatures are counted along the wall itself, not along its one longest stretch (and a ring wall catches only the ring, not everyone inside it).

## 1.13.18

- **Fixed: Atlas areas, and more, with Atlas 0.21.** Atlas 0.21 changed how add-ons add, change and remove things on a map, and Combat+ was still using the old way. Combat+ now works with both, so it's fixed on 0.21 and still works on older Atlas. On Atlas 0.21, these had stopped working and now work again:
  - **Spells as Atlas areas:** no area was made at all.
  - **Spells' Atlas lights:** Darkness, Light, Daylight and others.
  - **Wall spells' walls:** Wall of Stone and others.
  - **Spells' difficult terrain:** Spike Growth and others, moved or ended with the spell.
  - **Summoned tokens.**

- **Temp HP from a roll.** Right-click a roll in Atlas's dice (its card, the dice log, or the table's log) and choose **Temp HP**: click creatures on the map, or give them to the tokens you have selected. Its card's **Give temp HP** gives them as a spell would: they don't add up, so a creature keeps whichever is higher, what it has or these.

## 1.13.17

**Combatants with no token on the map**

- Combatants in Atlas's initiative tracker who have no token on the map (players at the table, enemies added by name) are now in a spell's list of targets. They come after those on the map, marked "in initiative, no token".
- Cast on one, and its rolls go on a card as usual. A player character rolls their own save, if you roll for NPCs only.
- Applying the card tells you what to tell them ("Ari: 14 damage"), as Atlas keeps no hit points for them.
- Conditions given from the card go on their initiative entry.
- **Caught in an area:** a spell's card (Fireball) has **Add from initiative…**. Pick one there (a player at the table with no token, or a creature the area missed) and they're rolled for like the rest. Everyone already on the card keeps their roll.
- They're always listed, however many creatures are on the map. Only those on the map are cut to the nearest 12.
- A ranged spell from a caster with no token can still be cast at them.

**Applying a player's roll**

- **Right-click a roll** in Atlas's dice to apply its total to creatures. This works on a roll's card, an entry in the dice log, or a roll in the table's log on Atlas Online. Choose:
  - **Damage**, **Half damage** (a save) or **Healing**, then click creatures on the map.
  - Or the same to the tokens you have selected.
  - Or **Damage to** one of those in the initiative tracker with no token on the map (an enemy added by name, a player at the table), straight from the menu.
- **Middle-click a roll** to go straight to clicking creatures, for its full damage.
- While clicking creatures, Shift+click one for half. Click one again to take it off. Press Enter, Esc or right-click when done.
- The roll gets a card like any other:
  - Each creature's damage can be changed.
  - **Saved: half** halves it.
  - **Add: click creatures** and **Add from initiative…** (combatants with no token too) put more on it.
  - **Apply** takes it off their hit points: temporary hit points first, as always, and hit points that fill (Daggerheart) fill.
- It doesn't check whether it hit. That's yours to judge.

## 1.13.16

Combat+ now follows more of your collection's and scene's Atlas settings:

- **Grid off:** on a map with Atlas's grid turned off, nothing snaps.
- **Snap to grid:** a creature that moves, teleports or is pushed lands where Atlas would put it down. With Atlas's **Snap to grid** off, it lands where you click (Alt for the other way). Areas still snap as Combat+'s own snap setting says.
- **Hex grids:** areas and tokens snap to a hex's middle, and distances (moves, teleports, ranges, reach, pushes) count hex steps, as Atlas's ruler does.
- **When an area catches a creature** (Grid and measurement → an area covers a cell when): half of a square covered (Atlas's default, and the 2024 rule), its middle, or any of it. This is for areas Combat+ draws itself; Atlas's own areas already used it.
- **Custom units:** a custom unit shows its own name ("mi", "ly"), the scene's where it sets one.
- **Hit points:** damage and healing go to the collection's own hit point resource, whatever it's called. Hit points that fill as they're marked (as Daggerheart's do) go up with damage and down with healing.
- **A creature with no speed:** a creature whose statblock states no speed moves as far as the collection's movement rules give such creatures.

**Difficult terrain on the way:**

- A creature whose ability moves it ("moves up to half its Speed") now pays for difficult terrain on the way, as Atlas's movement ruler counts it: each square of rubble or Spike Growth costs double. Atlas's own difficult terrain counts where the collection's rules price it (Grid and measurement → Difficult terrain).
- **Spells that cost more than double** are read from their text: Plant Growth and Transmute Rock (each foot costs 4), Wall of Sand (3), Druid Grove's fog ("2 extra feet": 3), and Pathfinder's greater difficult terrain (3). Where terrains overlap, the dearest counts. A teleport pays nothing.
- **Who ignores it:**
  - **Flying:** a flying move (or a token raised above the floor, or airborne) ("fly up to half its flying speed") passes over difficult terrain on the ground (rubble, Spike Growth, Plant Growth, Grease), but still pays for terrain that fills the air (Web, Insect Plague, fog, wind, a wall). Which one a spell makes is read from its text, and can be changed in the cast window (**Fills the air**).
  - **The creature's statblock:** a creature whose statblock or note says it ignores difficult terrain ("ignores difficult terrain", "isn't slowed by difficult terrain", Land's Stride) pays nothing. "The target ignores difficult terrain" doesn't count: that's another creature.
  - **Spider Climb and Web Walker:** webs cost nothing; other terrain still does.
  - **Freedom of Movement:** with it on the creature, nothing.
  - **By hand:** the cast window's Movement section has **How it moves** (on foot, flies, swims, climbs, burrows) and **Ignores difficult terrain**.
- The hint says when difficult terrain is costing more. The outline round the creature still shows its full reach.
- In the cast window, **Difficult terrain** (under Also) now has a choice of how much each foot costs: 2, 3 or 4.
- **Dragging a token by hand:** Atlas's movement ruler now counts the same way. Plant Growth costs 4 a foot there too, and a token that's flying pays nothing for terrain on the ground. A token counts as flying when it's raised above the floor (its height) or has a condition that makes it airborne. A creature whose statblock ignores difficult terrain, a spider in webs and Freedom of Movement count too. Combat+ only adds the difference to what Atlas counts, so the ruler's label, its movement colours and the distance counted for the turn all agree. (A player dragging over Atlas Online sees Atlas's own count.)
- A spell that says something "doesn't count as difficult terrain" (Kinetic Jaunt) or turns it "into ordinary terrain" (Speak with Plants) no longer makes difficult terrain.

## 1.13.15

- **Right-click any button to change it or take it away.** Right-click a Cast, Use or Attack button in a statblock (or the name it stands in front of) for its menu:
  - **Edit…** opens it in the cast window: its shape, size, range, animation, colours and the rest. Save there and it looks that way in every statblock that has it.
  - **Undo my changes** (once you've saved some) reads it from its text again.
  - **Take its button away** removes the button from every statblock that has it. The name stays as it is.
- **Putting a button back:** right-click the ability's name and pick **Put its button back**, or press it in Combat+'s settings under **Spells → Buttons taken away**, which lists every one you've taken away (spells too).

## 1.13.14

- **Distances follow your map's diagonal rule.** How far a creature can move or teleport (Misty Step, a gnoll's half Speed), a spell's range, who's in reach, how far apart two creatures are (melee or ranged for a Multiattack), how far a push or pull goes (Thunderwave, Thorn Whip) and how far a spell leaps on (Chain Lightning) now count diagonals the way your collection's **Grid and measurement → Diagonals** setting says, as Atlas's own ruler does. D&D's default (every diagonal 5 ft) lets 15 ft reach 3 squares diagonally, and the reach shows as a square. "Alternate 1 and 2 (5/10/5)", the optional rule in the 2024 DMG and Pathfinder's rule, counts every second diagonal as 10 ft. "Every diagonal counts 2" shows a diamond and "Exact distance" a circle. Hex grids count straight across.

## 1.13.13

- **Abilities that move the creature get a Use button.** "The gnoll moves up to half its Speed, and it makes one Rend attack", "the wolf moves up to 30 feet", "the spirit magically teleports up to 30 feet", Pathfinder's "Strides twice", Draw Steel's "shifts up to 2 squares", Daggerheart's "moves anywhere within Far range". How far it can go shows round the creature (half its Speed reads its statblock's Speed, and its flying speed for "fly up to half its flying speed"). Click where it goes and its token moves there; Ctrl+Z puts it back, Esc skips the move.
- **Whatever else the ability does follows in its order:**
  - an attack after the move or teleport ("…and it makes one Rend attack", "then makes two Tusk attacks") starts as soon as it lands: click who it hits;
  - an area or a save after the move (a shock wave "at the end of this movement", "each creature whose space it enters") is placed from where it lands;
  - an area or a save before it (a dragon's Wing Attack, "…can then fly up to half its flying speed") is placed first, then the move.
- A pushed target, an ally moving, or something the creature makes ("the ooze moves 10 feet") isn't read as the creature's own move.
- **A tidier cast window.** Settings are grouped into cards: Area and Look are always open; Movement, Light, Conditions, Also and Atlas area fold away and show what each is set to, so you can see everything at a glance and open only what you need. The colour sits with the animation, the animation list no longer takes over the window, and a line at the top sums up what will be placed. For an ability that only moves the creature, Movement comes first. Movement can also be set by hand: how far (half, its or twice its Speed, or a set distance) and whether it moves before or after the rest.

## 1.13.12

- **Give any ability a Use button.** An ability whose text names nothing Combat+ can read had no button and no way to get one. Now right-click its name in the statblock and pick **Give … a Use button**. The cast window opens: choose its shape, size, range and look, then **Save its button**. Every statblock with an ability of that name then has a **Use** button for it. Right-click its name again to change it or take the button away.
- **Daggerheart features read better.** Besides "all targets within Close range" (an area round the adversary), Combat+ now reads:
  - "in front of it within Close range" as a cone;
  - "in a line within Far range" as a line;
  - "a point within Far range … all targets within Very Close range of that point" as a circle placed up to Far away;
  - "make an attack against a target within Close range" as cast on the creature you click, within that range;
  - a *Passive* feature with an area as an aura that stays on the map.
- **Every game system Atlas has, read better.** A sweep of how each system's statblocks word their areas:
  - *Pathfinder 2e*: auras ("(aura, olfactory) 30 feet", always on) and a burst's range ("10-foot burst within 60 feet");
  - *Old-School Essentials*: "Cone 90' long", "Line 100' long, 5' wide", "Cloud 50' × 40' × 20'" and "All within 30'";
  - *Cairn*: "in a cone" with no size (three squares) and "all adjacent targets";
  - *Call of Cthulhu*: "everyone within 3 yards" and "a gas cloud with a radius of 5 yards";
  - *Cyberpunk RED*: "a 3m wide cone, 8m long" and "a 10m/yds x 10m/yds square area";
  - *Shadowdark*: "One target within far range", "creatures within close range of it", "a line, near length";
  - *Draw Steel*: "2 aura" (always on), "10 wall within 10", and strikes ("Distance Melee 1 / Ranged 10, Target One creature"; "Melee 1 or ranged 5" reaches 5), cast on the creature you click.
  - in any game: "anyone meeting its gaze within 30'" is round the creature, and "out to a radius of 30 feet" round itself (or round the point it names).
  In D&D, a few monsters' abilities read better too: wails and howls on "each creature within 30 feet" are now an area round the creature, "a 5-foot-wide line that is 60 feet long" a line, and "pollen out to a radius of 30 feet" a circle round it. Storm of Vengeance is now its 300-foot circle.

## 1.13.11

- **Less work when a note changes.** When a note changes and no creature's statblock did, the list of creatures' abilities is no longer sorted all over again (with a big bestiary that is thousands of names), and names are put in order faster when it is.
- **Smoother with effects on the map.** To show a move cursor over an effect, Combat+ asked the browser what was under the pointer once a frame. That made the browser lay out the whole window again every frame, even while a token was being dragged. It now uses what the browser already knows about the pointer, and doesn't look at all while a button is held.

## 1.13.10

- **No more long freezes when a note changes.** Whenever any note in the vault changed (Atlas saving, a character synced, a pip pressed), Combat+ read every spell note and every creature's statblock again. With a big bestiary that could freeze Atlas for a second or more, over and over while you played. It now reads again only the notes that changed, and leaves the open statblocks alone unless what can be cast changed.
- **Find what slows Atlas down, more telling.** It now counts every change of Atlas's map (it missed most before) and how many notes changed in the vault while it measured, and it times Combat+'s reading of notes too.

## 1.13.9

- **Smoother token dragging.** With no spell effects on the map, Combat+ did its upkeep (areas, lights, conditions, cards) on every mouse movement while a button was held. A fast mouse sends up to a thousand of those a second, so dragging a token could make it run many times a frame. It now runs once a frame at most.
- **New command: Find what slows Atlas down.** Run it, then drag tokens around for 15 seconds as you would when it lags. A window then shows how smooth Atlas was, how often the map changed and how long that took, and how much of the time was Combat+'s own, part by part. Copy it and send it on. It changes nothing.

## 1.13.8

- **Spell notes from a template.** An `effect-…` property left blank, as in a note made from a spell template, now counts as not said, and Combat+ works it out from the spell's text. Before, a blank push, count, chain, teleport or conditions was read as "none", which could switch off what the text says the spell does.
- **Spells on a player's Spells tab castable again.** A statblock with tabs (Actions, Spells, Features…) keeps its other tabs hidden, and Combat+ only adds buttons to what's showing. It no longer noticed when you opened the Spells tab, so those spells got no Cast buttons. It now does.
- **Better wiring for a big bestiary.** Every action, trait and reaction in about 4,500 statblocks and every one of about 700 spells was checked:
  - *Multiattack:* far more are followed. That includes plain wording ("makes two melee attacks", "makes three melee attacks or two ranged attacks", "attacks twice, with its longsword or dagger", "uses Fire Ray twice"), weapons named loosely ("two longsword attacks" for a Frost Longsword, a Shortsword +2), "any combination of three Bite, Claw, or Spear attacks", and a summoned creature's "a number of attacks equal to half this spell's level" (up to four; press Esc when done). Of about 370 that weren't followed, about 20 are left, mostly Eye Rays, which aren't attacks.
  - *Summoned creatures* (spirits, familiars, companions): attacks written "Bonus equals your spell attack modifier" or "+3 plus PB to hit" now get an Attack button. The card asks for the bonus, and "+ the spell's level" or "plus PB" can be added on it.
  - *Damage dealt straight to a creature* ("…deals 9 (2d8) force damage to that creature") now gets a Use button that rolls it. Extra damage that rides on another attack is still left alone.
  - *An attack followed by a save in the same sentence* ("…piercing damage and the target must succeed on…") has its damage read again.
  - *Spell names with a slash:* "Enlarge/Reduce" or "Blindness/Deafness" in a statblock now matches your note "Enlarge-Reduce" (a note's name can't have a slash).
  - *More attack animations by name:* spines, thorns and barbs fly as darts; serrated and lancing bolts are crossbow bolts; orbs and jets fly as magic missiles; a few more bites and claws by name.
- **For Atlas Table Touch's combat panel.** Combat+ now gives other add-ons a creature's attacks and abilities (its Multiattack too), worked out just as its statblock buttons are, so players can attack from the player window as well as cast. Nothing changes in Combat+ itself.

## 1.13.7

- **Faster again.** Combat+ was still making Atlas sluggish:
  - With any spell on the map, every movement of the mouse anywhere in Obsidian made it redraw, so it redrew constantly while you worked. Now only dragging something does.
  - Atlas updates its data all the time for things Combat+ doesn't use (fog, the player window, dice, its own panels). Combat+ was redrawing for every one of those; now it only redraws for changes to tokens, areas, lights, walls, the grid, selection and the like.
  - It was rechecking statblocks for buttons whenever anything on the page changed. Now it only does so when a statblock changes.
  - Pointing at the map no longer makes the browser work out the whole page layout on every mouse move, and the hit cards remember where the map is.
- **Breath weapons and other big areas drawn at their full size.** With *Combat+ animations*, an instant area's burst could shrink to a small wedge in the middle of the area, most noticeably on a big cone (a dragon's 90 ft breath) on a map with large grid squares. The burst's grow-in replaced the scaling that fits the picture to the area instead of adding to it. It's now drawn at its full size.
- **Monster abilities matched up for all three animation styles.** Every area ability in the SRD (2014 and 2024) and the bestiary was checked, about 2,500 of them, for its JB2A animation, Combat+'s own colours, and Atlas's area look:
  - *JB2A:* Wing Attack makes a gust of air instead of a volley of arrows. Death Burst and Death Throes explode in their own element (frost, poison, lightning, necrotic…) instead of always fire. A one-off burst round a creature plays as a burst, while auras (Fire Aura, Cold Aura) keep their ring. Auras that deal a set amount of damage ("takes 10 necrotic damage") now get their element's animation.
  - *Combat+ colours:* a Darkness Aura is dark, not lamp-yellow. Antimagic, time, wind, plants, blood and rallying auras get their own colours instead of the default.
  - *Atlas looks (what Atlas areas only shows):* poison, sleep, slowing, weakening, paralysing and repulsion breaths, stenches and spores get Mist. Illumination gets Radiance. Something that only mentions fire without dealing it (a Harpy's Luring Song) gets no Fire look.
  - *Attacks:* a Purple Worm's or Kraken's Bite is now an attack again. It had been read as an area because of what it says about a creature "within 10 feet" after being swallowed.
- **Choosing a Multiattack's attack.** Where a Multiattack can use more than one attack, buttons appear under the hint: *By distance*, then each attack. Click one, press its number key (**0** for by distance), or press **Tab** to step through them. While it's going by distance, the first button shows which attack the creature under the pointer would get.

## 1.13.6

- **Faster.** Combat+ was making Atlas sluggish on busy maps, worst with lasting spells up and tokens being dragged. It kept asking the browser to lay the whole page out again mid-frame, and rechecked who was standing in each spell on every frame. Now it remembers the map's size, checks spells at most five times a second while tokens move, and its drawing loop goes back to sleep sooner. In testing with 120 tokens and four lasting spells, its work while dragging went down to about a third, and while idle to about an eighth.
- **Big creatures' reach.** A Huge or Gargantuan creature's reach and range now count from the edge of its space, the way Atlas measures. Combat+ had read Atlas's token size as a number of squares, so a Gargantuan dragon was treated as 2½ squares across instead of 4. A Multiattack now picks the melee attack for a creature standing next to a big token's edge.
- **Animation style, in one place.** Settings → **Animation style** has three choices: *Atlas areas only* (just what Atlas Online players see), *Combat+ animations, with Atlas areas* (its own drawn animations, no JB2A), or *JB2A animations, with Atlas areas*. There are commands for each too.
- **Quicker casting from statblocks.** Clicking the top line of a statblock button's menu ("Attack: Multiattack", "Cast: Fireball") casts straight away, like clicking the button twice. **Shift+click** the button to skip the menu entirely.

## 1.13.5

### Fixes

- **Statblocks from Fantasy Statblocks notes now get their buttons** (the Warrior Commander, the Warrior Veteran). Atlas puts a hidden "Edit" label on each name and text of such a statblock, and sets the name right against its text, so Combat+ read "GreatswordEdit trait name" and found no attack. It now reads the text as it shows on screen.
- **Edit an attack's animation.** With animations for attacks on, an attack's button menu now has **Edit animation…**: pick the animation in the cast window and Save. It's used for every attack of that name from then on, Multiattacks included. Before, there was no way to open it, and a saved one was ignored.
- **Attack animations picked by name, much more often.** Every attack in the SRD (2014 and 2024) and the full bestiary was checked: about 9,000 attacks. Bites now get a bite, slams and tails a heavy blow, crab pincers a pincer, flails and morningstars a flail, sickles and hooks a sickle, battleaxes a battleaxe, whips, vines and tongues a lash, touches an unarmed strike, branches and lutes a club, and so on. Only about 1 in 100 attacks still falls back to your default (nets, garrotes and the odd one-off).
- **Players' weapons get the right animation too.** Every SRD and PHB weapon on the character sheet was checked, plus magic weapons and your players' own gear. A magic weapon with its own name (Blade of the Chosen, Dwarven Thrower, Focus Breaker) now plays its base weapon's animation, because the updated character sheet says what it is ("*Greatsword · Melee:*"). Unarmed Strikes get a plain punch (a glowing one only if it deals magic damage), laser and antimatter guns a laser, and the hoopak's ranged attack a sling stone. Magic weapons like a Lightning Launcher now fire the bolt of their damage type.

## 1.13.4

### New

- **Explain the buttons on open statblocks** (a command). Lists every open statblock's entries, whether each got a Cast, Attack or Use button, and if not, why: rolling off, attack animations off, no attack found in its text, and so on. Copy it to send with a bug report.

### Fixes

- **Attack animations now download before they play.** A melee attack's JB2A animation (a spear's thrust, a greatsword's swing) that wasn't in the vault yet played as a plain coloured square. It's now fetched from JB2A first.
- **Statblocks on Atlas's DM screen** find their own creature by their note. Before, with rolling set to NPCs only, a statblock there could be taken for whichever token was selected (a player's), and its attacks got no buttons.
- **One awkward entry no longer stops a statblock's other buttons.** If something goes wrong reading one entry, the rest still get their buttons, and the problem is shown in the console and in the Explain command.

## 1.13.3

### New

- **Elemental Affinity asks for its damage type.** When a Draconic Sorcerer's statblock only says "Elemental Affinity", you're asked which type (Acid, Cold, Fire, Lightning or Poison) the first time they cast a spell it could apply to, and it's remembered for that character. If they resist exactly one of those types, that's used without asking. The command *Forget chosen damage types* clears the answers.
- **Spell notes stay with their spell.** In a statblock's spell list, a note in brackets after a spell, like *(ritual)* or *(1/day, Magic Initiate)*, now stays on that spell's line instead of getting a line of its own.
- **A friendlier README**, with paragraphs that no longer break oddly in Obsidian's plugin browser.

## 1.13.2

### New

- **Multiattacks with a choice** ("three attacks, using Greatsword or Longbow in any combination"): each attack is picked by how far the target is. Within reach it's the melee one, further off the ranged one. Press **Tab** while aiming to choose the next one yourself; the hint says which attack is next. With animations for attacks on, each attack plays its own weapon's animation.
- **Bonuses to spell damage, added for you:** Agonizing Blast (Charisma to Eldritch Blast), Empowered Evocation (Intelligence to Evocation spells), Elemental Affinity (Charisma to spells of the dragon's damage type) and Potent Spellcasting (Wisdom to cantrips), when the caster's statblock names them. The card shows each one, for example *8d6 fire + 4 (Empowered Evocation)*.
- **Genie's Wrath:** a Genie warlock's attack cards get a button for it (proficiency bonus, in the patron's damage type).

### Fixes

- **Attack buttons now show with only animations for attacks on.** Before, statblock attacks only got buttons with rolling on.

## 1.13.1

### New

- **Apply all.** When two or more cards have damage waiting (a Multiattack, or a whole turn's attacks), an **Apply all** button at the top of the cards applies every one at once, with each creature's total shown. It has a hotkey command too: *Apply damage from every card (the whole turn)*.
- **Casting from Atlas's DM screen.** A statblock's Cast, Use or Attack button on the DM screen knows its creature, puts the DM screen away so you can see the map, and brings it back once you've finished aiming and applied the damage.
- **The Cast, Use or Attack menu now says what it's for** at the top (for example *Cast: Eldritch Blast*, then *By Archmage*), so you can tell even if the statblock has closed.

### Fixes

- **"In a spell" no longer gets stuck.** Only lasting spells (Darkness, Spirit Guardians…) put it on creatures. Instant spells and attacks no longer do, and any left over from before are taken off.
- **A bolt cast from the cast window** (Eldritch Blast, Fire Bolt) now rolls as the caster you click first: their attack bonus, and their level for extra beams. Before, it rolled with no caster.
- **A roll that fails now says so.** If a cast can't be rolled, a message says why instead of nothing happening. If a player character's cast isn't rolled because rolling is set to NPCs only, you're told once.
- **Player character sheets in Atlas:** a save attack written as "Failed save: 2d6 Psychic" now rolls its damage, and the sheet's Defences count as resistances.
- **Built-in SRD creature notes** now list saving throws by the ability's full name (dexterity, not dex), so Atlas's own 5E statblock shows them. Notes already written keep the old names until you write them again from the SRD.

## 1.13.0

### New

- **Animations for attacks (optional).** Turn on *Animations for attacks* (Settings → On the map) and plain attacks play an animation from the attacker to the target, picked by the weapon's name: a greatsword's swing, a longbow's arrow, a crossbow bolt, a thrown rock, a bite or claw strike, a punch. Magical attacks, like a mage's Arcane Burst, get the bolt of their damage type (Force, Fire…). Attacks with no named weapon use a default you choose for melee and for ranged, and any attack's animation can be changed and saved in its cast window. Every attack in the SRD was checked: all but 7 get their own weapon's animation.
- **What a save does besides damage** is shown on the card. A gold dragon's Weakening Breath, a medusa's gaze or Hold Person shows "Failed: …" (and "Saved: …" where it says) in the ability's own words. **Give** buttons still appear where a condition is named.
- **Atlas Online view.** A new switch at the top of the settings shows only what online players see: Atlas's own areas (with their Fire, Frost… looks), lights, conditions, terrain and summoned tokens. Animations and drawn shapes are hidden on your screen and the player window, since they never reach Atlas Online. While it's on, spells are made as Atlas areas. You still see where you're aiming. It has a hotkey command too.
  - **More shows up online:** in this view, spells on a creature (Bless, Hold Person) get an Atlas circle that follows it, bolts (Fire Bolt) get an Atlas line from caster to target, and walls (Wall of Fire) get an Atlas line along them, or a circle for a ring.
- **The built-in SRD's creature abilities.** With the built-in SRD on, every SRD creature's breath weapons, auras and bursts are listed in the cast window's Creature abilities, with no notes needed. Your own creature notes still come first.

### Fixes

- **The Set hotkeys button** now filters Obsidian's hotkeys list to Combat+'s commands (it filled in the search but didn't apply it).
- **In Atlas Online view,** spells set to show their animation only now get an Atlas area too, so online players still see them.
- **With animations for attacks on,** saves at one creature (Stunning Strike and the like) no longer draw a shape on the target; only attacks animate.
- **A spell's drawn colour** comes from its name and school, not from words its text uses in passing (like "dim light").

- **Every SRD creature ability now has a colour of its own** when drawn without JB2A: sleeping and slowing breaths, petrifying gazes, glows, darkness, stenches, fear auras, songs, dust and wing buffets no longer fall back to orange.
- **"Damage of the type chosen"** (a half-dragon's breath) is now rolled.

- **The introduction at the top of the settings** now shows as soon as they open, not only after you change something.

## 1.12.1

### Improvements

- **Cards close themselves.** Once a card's damage is applied, it closes a few seconds later, after the pointer has moved off it. A card with nothing to apply (everyone missed or saved) closes too, a little later so there's time to read it. You can turn this off in Settings → Rolling.
- **Apply damage from the keyboard.** A new command, *Apply damage from the latest card*, applies the newest card's damage. Give it a hotkey in Settings → Hotkeys.
- **Lots more hotkeys**, with a **Set hotkeys** button at the top of the settings that opens Obsidian's hotkeys showing only Combat+'s commands. Commands you can give a key to:
  - **Cards:** apply the latest damage, close the latest card or every card, reroll the latest card (normally, with advantage or with disadvantage), mark the next player's save as saved or failed, and use Legendary Resistance.
  - **Effects:** end the newest lasting effect (as well as cast again, end every lasting effect and the others already there).
  - **Switches:** rolling on or off, rolling for everyone or NPCs only, spell effects, the players' area preview, areas through walls, spells over tokens, cards closing themselves, and the built-in SRD spells.
- **Middle-click to cast straight away.** Middle-click a statblock's Cast, Use or Attack button to go straight to clicking a token on the map, without the menu.
- **Hit and miss colours swapped:** a hit, a crit or a failed save is green, and a miss or a successful save is red, as seen by whoever's attacking.
- **Matching colours without JB2A.** A spell with no animation (JB2A's turned off, or none fits) is now drawn in colours that suit it, by damage type or school, with a fitting motion (fire flickers, frost shimmers), instead of always orange.
- **Animations for more creature abilities.** Abilities that do no damage (a stench, an ink cloud, a fear aura, a roar, a song, a glow) now get a fitting JB2A animation. A few SRD spells get better ones too (summons, wards, Wish, Power Word Kill, Incendiary Cloud).

### Fixes

- **Notes imported from 5e.tools** (or with Fantasy Statblocks' tags) are read properly. Damage like `{@damage 8d6}`, DCs like `{@dc 14}`, attack bonuses like `{@hit 6}` and higher-slot damage are now picked up, so spells like Fireball roll their damage. So are the Dice Roller plugin's inline dice (`` `dice: 8d6` ``) and dice in bold.
- **The built-in SRD's 2024 Mule** no longer has the Octopus's traits and attacks, which were copied onto it by mistake in the source data.

## 1.12.0

### New

- **Choose who rolling is for:** Off, NPCs only, or Everyone (Settings → Rolling). With **NPCs only**, player characters' own attacks and spells aren't rolled, since their players roll them. Their saves wait on the card for **Saved** or **Failed**, with the right damage either way. A token counts as a player character when it's marked as one in Atlas's token library.
- **Multiattack.** With rolling on, a statblock's Multiattack gets a **Use** button. Click it, then click a target for each attack in turn ("one Bite attack and two Claw attacks": a Bite card, then two Claw cards). Where it offers a choice ("two Greatsword or Heavy Crossbow attacks"), the first is used; use the other attack's own button instead if you like.
- **Built-in SRD (optional).** Every spell in the D&D System Reference Document is built in, so spells in a statblock's list can be cast and rolled with no spell notes in your vault. Choose D&D 2024 (SRD 5.2.1) or D&D 2014 (SRD 5.1) in the settings. It's off by default: turn on **Built-in SRD spells** in the settings. Your own notes always win.
- **Add SRD creatures and spells to your vault.** Write any SRD creature (or all of them) as an Atlas statblock note, ready to link to a token, or every SRD spell as a note you can edit. Settings → Built-in SRD, or the commands.
- **A guide to how statblocks and spells are read**, in the README, for writing your own.
- **Attacks that only grapple or restrain** (a spider's web, a roper's tendril) get an Attack button too.
- **Better default animations for SRD spells.** Every SRD spell was checked against JB2A's free pack: each spell with its own JB2A animation uses it, and summons, wards, Wish, Power Word Kill and a few others now get a fitting one instead of a generic or wrong one.

### Fixes

- **Cantrips cast by creatures without levels now scale.** A monster's Eldritch Blast gets its extra beams, and its cantrip damage grows, using "a 9th-level spellcaster" from its statblock, or else its challenge rating.

## 1.11.3

### New

- **Healing is rolled.** Cure Wounds, Healing Word, Mass Cure Wounds, Prayer of Healing and others roll their healing, plus the caster's spellcasting modifier where the spell says so, with more for a higher slot. **Apply healing** raises each creature's hit points, never past their maximum.

### Fixes

- **Ice Knife is an attack again, then a save.** Its attack roll is made against the target (1d10 Piercing). Hit or miss, a second card rolls the Dexterity save for the target and every creature within 5 feet (2d6 Cold, more with a higher slot). The same goes for attacks with a damaging rider, like a giant spider's bite: its poison save is rolled on a hit only.
- **Attacks with a rider save stay attacks.** A bite that "must succeed on a Strength saving throw or have the Prone condition" is rolled as an attack, with **Give Prone** on its card, instead of as a save.
- **Attacks with more than one range use the farthest.** "Reach 5 ft. or range 150 ft." reaches 150 feet, not 5, so creatures further away show up in its menu.
- **Normal and long range.** A longbow (range 150/600) has disadvantage past 150 feet and is marked out of range past 600. An attack with one range (*range 150 ft.*) is marked out of range past it. A ranged attack at a creature next to the attacker has disadvantage, unless that creature can't act.
- **Distances are counted as D&D counts them.** A creature next to you is 5 ft away (it showed 0 ft before), diagonals count the same as straight lines, and "within 5 feet" no longer takes in a creature one square further.
- **Damage that comes later isn't added to the first hit.** Moonfire, Vitriolic Sphere, Melf's Acid Arrow, Enervation and others roll only what lands now, not what lands at the end of the target's next turn. Half on a save is read from "half the initial damage" too.
- **One damage type, not both, where you choose.** Spirit Guardians (Radiant *or* Necrotic) and Fire Shield (warm *or* chill) roll one type, not both added together.
- **Toll the Dead** rolls d12s instead of d8s on a creature missing any hit points.
- **Booming Blade and Green-Flame Blade** roll the weapon attack. Type your weapon's damage in the card's extra damage box; the 1d8 for moving isn't added on the hit.
- **Smites** (Divine, Searing, Thunderous…) deal their damage when cast, with no save of their own.
- **Hex, Hunter's Mark and Divine Favor** don't roll anything when cast. Add their dice to your hits with the extra damage box.
- **Higher slots grow the right damage.** Throw Glaive's Fire damage grows, not its Slashing. Wordings like "the damage increases by 1d8, for each slot level above 1st" (Catapult) are read now.
- **A type you choose** ("6d6 damage of the chosen type") is rolled, with no resistance applied.

## 1.11.2

### New name: Combat+ for Atlas VTT

**Spell Effects for AtlasVTT is now Combat+ for Atlas VTT**, since it now does attacks and rolling as well as spell effects. It's the same plugin: you don't need to reinstall, and your settings, saved spells and folders stay as they are.

- The settings page, messages and README use the new name.
- The plugin's description now mentions the optional D&D 5e rolls.

## 1.11.1

### New

- **Weapon attacks and one-target abilities can be rolled.** With rolling on, a statblock's attacks get an **Attack** button: a monster's *Bite*, a player's *Longsword*, a magic weapon. Abilities that make one creature save, like *Stunning Strike* or a mummy's *Dreadful Glare*, get a **Use** button. Click it, then click the target (or pick one from its menu). The hit or save is rolled against the target's statblock, with damage and crits, and shown on the card. Nothing is drawn on the map.
- **Conditions from a hit or a failed save.** When an attack or ability gives a condition (*Stunned*, *Grappled*, *Prone*), its row on the card gets a **Give** button that puts it on the token. You take it off yourself.
- **Extra damage on a hit:** an attack's card has a box for extra damage, like Sneak Attack (`3d6`) or Divine Smite (`2d8 radiant`). It's rolled for each creature hit, doubled on a crit.
- **Sneak Attack and similar, from the statblock.** If the attacker's statblock has Sneak Attack, Martial Advantage or another "extra damage when it hits" trait, its attack card gets a button like **Sneak Attack +3d6**. Press it when the rules are met. A player's Sneak Attack goes up with their Rogue level.
- **Magic weapons:** extra damage dice and types are all rolled (*2d6+6 Slashing plus 1d8 Cold*), and a magic weapon's hit gets past resistance to nonmagical attacks.
- **Effects and rolling are separate switches**, at the top of the settings. Turn **Spell effects** off and you can still cast spells, make attacks and use breath weapons with rolling. Or turn **Rolling** off and just use the effects.
- **Rolling is for D&D 5e (2014) and D&D 2024 only.** The settings now say so, and warn you if the open map uses another game system.

### Fixes

- **Creatures' statblocks no longer show up as spells** in the cast window. Their abilities with an area are listed in their own **Creature abilities** group instead, each under its own name (*Fire Breath*, not *Adult Brass Dragon*), with the creature beside it. Search finds them by either.
- **Magic items and weapons are never treated as spells**, even if they're in a spell Base.
- **Words inside an ability's name no longer get a Cast button.** *Magic Resistance* isn't the *Resistance* cantrip; a spell that starts a name (*Misty Step (3/Day)*) still counts.
- **The hit card no longer stays on screen when you switch to another tab.** It hides while its map isn't showing and comes back with it.

### Settings

- **Tidied up:** grouped into Spells, On the map, Players, Your game, Rolling and Animation files, with shorter descriptions.
- The **Spell bases** list now sits under its description at full width, instead of being squashed into a narrow column.
- **Temporary HP resource** and **Post rolls to the table log** only show when rolling is on.

## 1.11.0

### New

- **Rolling attacks, saves and damage (D&D 5e).** Turn it on in the settings. Each cast rolls an attack against every target's AC, or every creature's save against the DC, and its damage. Read from the spell's text and the statblocks. Edit any damage on the card, then **Apply damage** takes it off their hit points in Atlas. Reroll, with advantage or disadvantage if you like.
- **D&D's rules built in:** crits (and automatic crits on Paralyzed or Unconscious creatures within 5 ft), advantage and disadvantage from conditions, automatic failed saves, Magic Resistance, Evasion, Legendary Resistance (a button on the card), resistances, immunities and vulnerabilities, upcasting (a slot picker on the card), and temporary hit points, kept on each token as a **Temp HP** resource (add one in Atlas to see it as a bar).
- **Better default animations for D&D 5e spells.** Spells with no animation saved now get the JB2A free pack's best fit (by name, what they do, their damage type, shape and school) instead of a generic circle.
- **Spells over tokens** (a setting): draw instant spells and bolts, or every spell, on top of the creatures instead of under them.
- **Post rolls to the table log**, when an online table is running.
- **Animations can be turned off**, keeping everything else.

## 1.10.1

### Fixes

- Cast and Use buttons, and the map itself, are recognised properly in popped-out windows (the type checks flagged by Obsidian's plugin review).
- The cone in the hover preview is drawn in a way every supported Obsidian version shows (the styles flagged by the review).
- A cone's animation is cut to the cone's real angle (it was cut at D&D's angle whatever the game system).

## 1.10.0

### New

- **Pushes and pulls.** Thunderwave, Thorn Whip and the like move the creatures they catch (or their target) away from or towards the caster. Ctrl+Z puts each back.
- **How many.** Magic Missile's three darts, Scorching Ray's three rays: click that many targets and it stops by itself. Meteor Swarm's areas are placed one after another.
- **More with the caster's level.** Eldritch Blast makes two beams at level 5, three at 11, four at 17, when cast from a statblock whose note gives a level.
- **Chain spells.** Chain Lightning's bolt leaps on from its target to the nearest others in reach.
- **Summoned things.** Spiritual Weapon, Flaming Sphere, Mage Hand: a token of its own with the spell's animation on it, to drag like any token. Ending the spell takes it away.
- **Difficult terrain.** Spike Growth, Entangle, Web, Grease: while the spell lasts its area is difficult terrain in Atlas, counted by the movement ruler.
- **Motion for drawn areas.** A drawn area (no animation) can be still, breathing, pulsing, shimmering or flickering, slow to fast.

All of these are read from the spell's own text and can be changed and saved under **Also** in the cast window.

## 1.9.1

### New

- **Areas go through walls** (Settings → Spell Effects). Turn it on and every spell's and ability's area ignores walls: drawn at its full size, counting the creatures behind them. Off (as before), an area stops at walls unless *Stops at walls* is turned off for that spell in the cast window.

- **Press a Cast or Use button twice to cast straight away.** The first press opens its menu as before; a second press casts it the usual way (a breath to aim from the dragon, a blast to click where it goes).
- **Edit look…** in the button's menu opens the cast window to change the animation and colours (it replaces *Open in the cast window…*).
- **Point at a Cast or Use button to see what it will look like:** a small card with its animation, its area and its look.

### Fixes

- **Cones and lines no longer all start with Cone of Cold (or a lightning bolt).** A spell or ability with no animation named after it now starts with one that fits it: Fire Breath gets the fire breath, as a cone or a line to match. One with nothing to go by (Sleep Breath) starts with no animation, just its area; you can still pick one in the cast window.
- **Looks and animations are picked for every game system Atlas supports,** not just D&D. Pathfinder's electricity, sonic, vitality and void, and Draw Steel's holy and corruption, are read as lightning, thunder, radiant and necrotic. In systems where damage has no kind (Old-School Essentials, Shadowdark, Cairn, Cyberpunk RED, Daggerheart, Call of Cthulhu), the words round it are read: *a cone of fire*, *a cloud of chlorine gas*, *Frost Breath*.

## 1.9.0

### New

- **Use buttons for abilities that aren't spells.** Any ability in a statblock whose text names an area (a dragon's Fire Breath, a beholder's Antimagic Cone, an aura, a blast at a point) gets a **Use** button. It works like Cast: aim or place it from the creature's token, or open it in the cast window. Its shape, size, range, look and whether it lasts are read from the ability's own text.
- An ability that lists several effects (*1: Clinging Flames… 2: Freezing Waves…*) gets a button for each.
- **Save an ability's look.** Open an ability in the cast window and press **Save**. It's kept as an ability, not a spell: no spell note, and it isn't in your spell lists. Every statblock with an ability of that name then uses what you saved, each with its own shape and size.

### Fixes

- **Dragging a token with an aura no longer grabs the aura's light.** The light's marker sat on top of the token and took the click. The token is now what you pick up. In Atlas's lighting tool the light can still be clicked as usual.
- A spell's look now comes from its first damage type that has one (*Bludgeoning plus Cold*: Frost).

## 1.8.4

### Fixes

- **Fireball (and other bursts) fill their circle.** JB2A's explosions leave empty room round the blast, so it stopped short of the area's edge. The animation is now grown until the blast itself reaches the edge (stray sparks may go a little past it).

## 1.8.3

### Fixes

- **The × on the "hit" card closes it.** Once the spell had finished playing, the add-on went to sleep and never redrew the card, so × seemed to do nothing. It now redraws straight away.
- **Spell Effects' buttons in Atlas's area window show up with no spell on the map** (*Animate…* on an area of your own), for the same reason.

## 1.8.2

### Fixes

- **The × on the "hit" card really closes it now.** After an update, the old copy of the add-on left its card behind with a × that did nothing, sitting under the new one. Old cards are cleared, and × also answers a plain click.
- **Cones match Atlas's.** The cone you aim is now the shape Atlas draws: your game's cone angle, rounded at the end (or flat, if your game's rules say so). Circles, squares and lines already matched.
- The same spell can no longer show up on the "hit" card twice.
- Tidied the code flagged by Obsidian's plugin review (no change to how anything works).
- Releases now come with GitHub's build attestations, so anyone can check `main.js` and `styles.css` were built from this repo.
- The README now says plainly what the add-on looks through in your vault, and why.

## 1.8.1

### New

- **Pick a target from the Cast menu.** Spells cast at creatures (Fire Bolt, Hold Person…) now list every creature in range, nearest first, with the distance. Pick one and it's cast straight away.
- **Spell Effects inside Atlas's own area window.** Click an area's handle: a spell's area has **Edit spell…** and **End spell**; one of your own areas has **Animate…**. This replaces ✨ → *Animate one of Atlas's areas…*.

### Fixes

- **The × on the "hit" card closes it now.** Atlas's map was swallowing the click.
- **Cone of Cold (and other spells with a look) show in the look's colour.** Frost is pale blue, not the spell's orange. A colour you set in Atlas is still kept.
- Settings show up in Obsidian's settings search (Obsidian 1.13 and later).
- Tidied the code and styles flagged by Obsidian's plugin review.

## 1.8.0

### What's new: works with Atlas 0.15's own spell areas

- **Every spell is one of Atlas's own areas too**, with the animation on top. Atlas draws it, saves it with the scene, and **online players see it**.
- **Atlas's looks:** Fire, Frost, Lightning, Mist, Radiance or Shadow, picked from the spell's damage or name. Change it in the cast window.
- **Atlas lights it:** a spell's light or magical darkness is now the area's own.
- **Both ways:** move, resize or recolour the area in Atlas and the spell follows; delete it and the spell ends.
- **Animate Atlas's own areas:** ✨ → *Animate one of Atlas's areas…*, click an area you kept with the Measure tool, and pick a spell.
- **Who's in a spell** is now Atlas's own count, so walls stop spells for conditions and the "hit" card.
- **Atlas's own area choices in the cast window:** draw it as the animation over Atlas's area, Atlas's area only, or the animation only (the add-on's own way); its look, its light (the spell's, or Atlas's for its look), whether walls stop it and whether players see it. Saved spells keep them.
- **Place with Atlas's Measure tool:** draw the spell's area with Atlas's own tool (its snapping and cone), and the spell goes on it.

Older Atlas versions work as before. Turn it off with **Spells as Atlas areas** in the settings.

## 1.7.2

### What's new

- **Teleporting.** Misty Step, Far Step, Dimension Door and Thunder Step move the caster's token. Click where they go (their reach shows round them); the animation plays where they leave and arrive. Ctrl+Z puts them back.
- **Spell lists, one spell a line,** each with its Cast button, like a character sheet.
- **Spell names written as your notes write them:** "fire bolt" in a statblock reads "Fire Bolt".
- **Attack cantrips get Cast buttons too** (Fire Bolt in a player's Attacks), and the hover tip no longer gets a button of its own.

### Fixes

- **The "hit" card is simpler:** just who an instant spell hit, no Failed/Saved buttons. Its × now closes it (the map was taking the click).
- **The players' aim preview no longer looks like light** on a dark map (its faint fill is gone; the dashed outline stays).

## 1.7.1

### Fixes

- **Casting from a token's statblock knows the caster again.** A statblock window opened from a token no longer says "No caster on the map" when you press Cast a while after opening it. "Edit statblock" from a token's menu finds its token too.
- **The caster isn't caught in their own spell.** Lightning Bolt, Burning Hands and other lines, cones and auras from a caster no longer list or mark the caster.
- **No Cast button on the "to resolve" card.** The card's spell name was being mistaken for a statblock.

## 1.7.0

### What's new

- **Creatures in spells are marked.** A creature inside a lasting spell gets Atlas's **In a spell** condition, plus the spell's own conditions (Silence: Deafened, Darkness: Blinded, Web: Restrained…), while it's inside. They come off when it leaves or the spell ends. Take a condition off a creature that saves and it stays off.
- **Instant spells to resolve.** Creatures caught in Fireball and the like are listed on a small card beside the map (yours only). Press **Failed** to give them the spell's conditions, or **Saved**.
- **Choose a spell's conditions** in the cast window's new **Conditions** row. They're read from the spell's text to start with.
- **Spell turn tracker.** During a fight, each lasting spell shows how many rounds it has been up (*Round 3*) beside it, on your screen only. Nothing ends on its own. Where the game system's round has a length (D&D and Pathfinder 6 seconds, Old-School Essentials and Cairn 10, Cyberpunk RED 3) it shows the time too (*Round 3 · 12 s*). Set or change it for any system with **Round length** in the settings.
- **Recent spells** at the top of ✨'s menu and the cast window.
- **Cast with no target** in a statblock's Cast menu plays the animation on the caster.
- **Saved spells keep their range** (so "Save as new…" spells show their range ring), and their sizes follow your game system's units if it changes.

## 1.6.0

### What's new

- **Cast buttons in statblocks.** Every spell the add-on knows in an Atlas statblock now has a small **Cast** button in front of its name, instead of being underlined. It opens a menu showing who's casting and the spell's range, how it's cast (*Click where it goes on the map*, *Aim it on the map*, *Click a token on the map*, *Cast on Archmage*…), and *Open in the cast window…* to change it first.
- **Fewer spells missed, in player statblocks especially.** Spells are now also found under any heading, label or tab about spells (*Spells*, *Cantrips*, *Prepared*…), as chips or entries of their own, in a feat or feature that lists them (*Magic Initiate: Fire Bolt, Mage Hand, Shield*), and, for names of two words or more (*Misty Step*), anywhere in a statblock that has spells. Things under *Equipment*, *Inventory* or *Magic Items* are left alone, so a shield stays a shield.

## 1.5.3

### What's new

- **Animations no longer look crunchy or glitchy on some computers.** On some machines, animated spells showed up washed-out white, with coloured specks and jagged, blocky edges. The add-on now checks how your computer hands over each animation's see-through edges, instead of trusting a guess that was sometimes wrong, so animations look as JB2A made them.

## 1.5.2

### What's new

- **Bolts and rays hit their target.** Guiding Bolt, Scorching Ray, Eldritch Blast, Fire Bolt, Ray of Frost, Magic Missile and the like are now laid out the way JB2A makes them (and Foundry's Sequencer plays them): the shot leaves the caster's middle and its impact lands on the target's middle, scaled evenly, so it's no longer squashed or stopping short.
- **The right length for the distance.** JB2A makes each bolt for 5, 15, 30, 60 and 90 ft; the one nearest the distance is used (fetched from JB2A the first time).
- **Cones stay cone-shaped.** An animation that isn't cone-shaped itself (fog, mist, darkness…) is now trimmed to the cone, with soft edges.
- **The cast window's list is A to Z**, and a long note ("bolts", "on creatures") no longer pushes a saved spell's name out of sight.

## 1.5.1

### What's new

- **Spells sit behind the tokens again.** Every token, whatever its size, stands on top of every spell, with nothing cut out of the spell around it. That also fixes the players seeing where a token was standing in darkness: a token the players can't see (hidden, or in darkness) leaves no trace.
- Spells are lit by Atlas's scene lighting, like the floor, as before.
- Effects on a creature (Shield, Bless) sit just over their token, and only show to the players when they can see that creature.

## 1.5.0

### What's new

- **"On a creature" in the Area row.** Shield, Bless, Hold Person and the like play on the creature, round its token and over it, so they're always seen (before, an effect the size of a token hid under it). Choose **The caster** or **Each creature you click**. A spell with a range of Self and no area (Shield) is on the caster: from a statblock it lands at once, otherwise one click on the caster.
- **Deleting a saved spell asks "Are you sure?" in a pop-up**, and nothing moves around.
- **A tidier cast window, more like Atlas's own:** the star (✨ menu) and the bin (Delete) sit at the top beside the name; Area, Light and Animation are set apart by dividers; Snap to grid is with the area; the buttons fit on one row.
- **"Spell AoE player preview"** is the new name for showing players where you're aiming (and *Player preview style* for how it looks).
- **The settings name your game system** as Atlas has it ("D&D 5e", "Daggerheart", or your own).

## 1.4.0

### What's new

- **Saved spells: one thing instead of presets and defaults.** Set a spell up as you like it, then:
  - **Save**: that spell is cast like this from now on (written onto its own note);
  - **Save as new…**: a second version under its own name ("Big blue Fireball");
  - **In ✨ menu**: cast it in one click from the map's ✨ button;
  - **Delete** a spell of your own, or **Forget saved** on one of your spell pages (its note is kept, only the effect settings come off).

  Your presets become saved spells automatically, still in ✨'s menu.
- **Players see where you aim** (optional, in ✨'s menu or the settings): while you place a spell, the players' screen shows its area, so they can see what it will cover before you cast.
- **Spells stay visible in the dark.** They're drawn above Atlas's scene lighting, so Darkness, and any spell in a dim room, shows at full strength. Tokens, their bars and handles stay on top.
- **Magical darkness blocks sight.** Darkness puts up a ring of sight-blocking Atlas walls round its edge: no one sees into, out of or through it, and light doesn't pass through. Tokens can still walk in. The walls move with it and go when it ends.
- **A step-by-step guide to setting up spell Bases** in the README.
- **Range when casting from a statblock.** A spell cast at a point (Fireball) shows its range as a dashed ring round the caster and can't be placed beyond it. A cone or line (Lightning Bolt) always starts from the caster. The caster is found from the statblock: the token it was opened from, the token selected on the map, or the one token linked to a statblock note open in a tab. If it can't tell, it asks you to click the caster first.
- **Choose what the players see while you aim:** an outline (the default), filled, or the spell's own animation.
- **Every game system built into Atlas.** Units, cone angle and range bands come from the map's collection in Atlas. Sizes and ranges are in your game's own unit, as Atlas's lights and rulers are: feet, yards (Call of Cthulhu), metres (Cyberpunk RED) or squares (Draw Steel). Spell text in each game's wording is read too: "20-foot burst", "6 m radius", "20' radius", "10 yards", "3 burst", "within Very Close range", "a Near-sized cube". Size steps are one square. The cone angle setting is now only an override.
- **A statblock template with spells** (`examples/` on GitHub), and a guide to where to get statblocks with spells.
- **Every spell in a statblock can be cast**, including ones with no area (Shield lands on its caster; Mage Hand on a square in range). Spells are found in 2024 Spellcasting actions, Pathfinder's spell lines, Fantasy Statblocks' layout, Atlas's spell tabs, actions named after a spell, and links to spell notes, and by their other names (a note's aliases, "Hideous Laughter" for "Tasha's Hideous Laughter").

## 1.3.0

### What's new

- **Tokens always on top.** Spells are now drawn inside Atlas's own map, just under the tokens: tokens, HP bars, nameplates, rotate and resize handles all stay on top at any zoom, with nothing cut out of the animations. The players' screen gets spells straight from Atlas's map too, under its fog of war.
- **A spell's light fills its area.** A lit sphere is bright to its edge; a lit cone is bright right to its far corners, at the cone's own angle.
- **Ranges set in Atlas's light editor stay**, along with everything else set there.
- **More statblock spells are found:** spells named inside an action or reaction's text (Dispel Magic, Counterspell, Fireball in "Evocation Barrage"…), not only in spell lists.
- Behind the scenes: typed throughout, so Obsidian's review has (almost) nothing left to warn about.

Note: spells now sit under Atlas's scene lighting like the floor does, so in a dark room a spell without its own light looks dim.

## 1.2.3

### What's new

- **Tokens' bars, nameplates and handles show through lasting spells** (not only the token itself), with soft edges.
- **More light settings…** in a spell's edit window opens Atlas's own light editor on the spell's light: colour, beam, intensity, softness, flicker and the rest. What you set there stays with the spell (also when you move it), and **Reset** puts it back.
- A spell's light can no longer drift away from the spell: if it's moved apart, it's put back.

## 1.2.2

### What's new

- **Much less lag with lit spells and walls**: the add-on could end up redrawing the map thousands of times a second while a lit effect moved. It now draws once per screen refresh.
- **Cast window redesign**, in Atlas's own style: the spell list fills the left side, and the colour, opacity and buttons always stay in view at the bottom.
- **Drawn effects come first** in the animations, with a live preview of the shape in your colours, and an "Outer matches inner" option.
- **Cone angle**: set any cone's angle (53° for D&D 5e, 90° for Pathfinder…), with a default in the settings.
- **Drawn cones use both colours**: inner at the point, outer at the far end and edges.
- **Ending effects**: effects with the same name are numbered and say where they are and when they were cast; pointing at one outlines it on the map.
- **JB2A cones and rays reach their full length**: the empty space around each animation is measured once and trimmed away.
- **Tokens show through lasting effects** (players see only their own tokens through them).
- **Lighting**: darkness follows as you drag it; walls of light are lit by point lights along them (much lighter for Atlas); spell lights no longer show Atlas's light markers.
- Needs Obsidian 1.10 or later.
