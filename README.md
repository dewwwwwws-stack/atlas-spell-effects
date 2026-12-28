# Combat+ for Atlas VTT

Spells, attacks and a bit of flair for your Atlas VTT maps.

Hit **Cast** on a statblock, point at the map, and Fireball goes off. The area's drawn, the animation plays, and if you like, everyone caught in it rolls their save and the damage is ready to apply in one click. A goblin's scimitar or a dragon's breath works the same way.

It's a homebrew side project, so expect the odd rough edge. Bug reports and ideas are very welcome.

> Fan-made and unofficial: not made or endorsed by [Atlas VTT](https://community.obsidian.md/users/atlas-vtt), Atlas Online, JB2A or Boss Loot. *Formerly **Spell Effects for AtlasVTT**: same plugin, same settings.*

## What you get
- **Spells on the map** as Atlas's own areas, so players see them in the player view and on Atlas Online. Click one to edit or end it.
- **Animations** from JB2A's and Boss Loot's (BLFX) free packs, picked for you, for attacks too. Or Combat+'s own HD animations, drawn live, with nothing to download.
- **Rolling.** Attacks, saves and damage against each target, with their defences and resistances read from the statblock. Apply the damage with a click. By your game's own rules in D&D 5e, Pathfinder 2e and Daggerheart.
- **Buttons on your statblocks.** Cast, Attack and Use beside spells, weapons, breath weapons and Multiattacks, on Atlas's DM screen too.
- **The fiddly bits.** Walls of fire, magical darkness, Misty Step, Thunderwave's push, Chain Lightning, Spiritual Weapon as a token, difficult terrain, a round counter, conditions on whoever's inside, height for flying creatures.
- **Your own spell library** and **hotkeys** for nearly everything.

Everything above works in any game system Atlas has. What Combat+ adds for yours is below.

## What Combat+ does in your game system
Combat+ reads the game system from the map's collection in Atlas, so there's nothing to set up. Areas are sized in your game's unit (feet, yards, metres, squares or range bands) and read in its wording.

| Game system | Spell effects and areas | Rolling | Extras |
|---|---|---|---|
| **D&D 5e** (2014 and 2024) | ✓ | ✓ attacks, saves, damage, advantage | the SRD's spells and creatures built in; JB2A animations picked by spell name. [More](#dd-5e) |
| **Pathfinder 2e** | ✓ cones from the caster's edge | ✓ degrees of success, heightening, multiple attack penalty, conditions | [More](#pathfinder-2e) |
| **Daggerheart** | ✓ range bands | ✓ Duality Dice, Hope and Fear, damage thresholds | [More](#daggerheart) |
| **Shadowdark, Old-School Essentials, Cairn, Call of Cthulhu, Cyberpunk RED, Draw Steel** | ✓ their units and wording | not yet | [More](#other-game-systems) |
| **A system of your own** | ✓ | as the game it's copied from | [More](#a-system-of-your-own) |

Turn effects or rolling off in the settings.

## Install
Needs Atlas VTT 0.15 or later on desktop, and Obsidian 1.10 or later (spell Bases need the Bases core plugin).

Settings → Community plugins → Browse → search **Combat+** → Install → Enable. Open an Atlas map: ✨ is in Atlas's toolbar. After each update, a **What's new** window shows what changed (turn it off there; reopen it with the command *What's new in Combat+*). In Atlas 0.25 and later, Combat+ is also listed in Atlas's updates window, which says when a newer version is out.

## Quick start
1. **Open an Atlas map** with a few tokens on it.
2. **Cast something.** ✨ → **Cast a spell effect…**, pick *Fireball*, click the map where it goes. **Esc** stops.
3. **Cast from a creature.** Open a creature's statblock in Atlas. Click the **Cast**, **Attack** or **Use** button beside a spell, attack or ability, then click the target or aim the area.
4. **Turn on rolling** (D&D 5e, Pathfinder 2e, Daggerheart). Settings → Combat+ → **Rolling**: *NPCs only* (players roll their own) or *Everyone*. Each cast now rolls against the creatures it hits, and a card shows the result. **Apply** takes the damage off.
5. **Pick a look.** Settings → **Animation style**.

### Something not working?
- **No button on an ability:** run the command *Explain the buttons on open statblocks*. Right-click an ability's name to give it a button by hand.
- **No Attack buttons, or nothing rolls:** **Rolling** is *Off*, or it's a player character and **Rolling** is *NPCs only*.
- **Nothing animates:** turn on Obsidian Settings → Atlas → Maps → **Animate maps**.
- **A flyer's breath goes down at the ground:** creatures with a Height in Atlas aim cones down at where you point. Hold **Shift** to aim level.
- **Cones are rounded (or flat) when you don't want them:** Combat+ follows Atlas's collection setting *A cone ends* (Collection settings → Grid & measurement).

## Animations
**Animation style** (top of the settings):

| Style | What you see |
|---|---|
| **Atlas Effects** | Only Atlas's own areas, in their Fire, Frost… looks: exactly what Atlas Online players see. |
| **Combat+** | Combat+'s own HD animations over Atlas's areas, drawn live on your graphics card. Nothing to download. |
| **JB2A** | JB2A's animations (about 2,100). |
| **BLFX, then JB2A** | Boss Loot's where they have one (100: Fireball, rays, breaths, heals, weapons…), JB2A's for the rest. |
| **BLFX, then Combat+'s own** | No JB2A at all. |

**Mix your own** under *Animations*: switch each pack on or off and use the arrow to change the order they're tried in. For each spell or attack, the first pack with an animation that fits wins. **Where none of them has one** picks **Combat+** or **Atlas Effects** (just Atlas's own area). A spell you **Save** with an animation always plays that one.

- **Fetched as you go.** Every pack animation is in the cast window from the start (marked ⤓). Each is downloaded the first time it's used and kept in your vault (`JB2A_DnD5e`, `BLFX`), so after that it works offline. **Download everything** gets them all at once (about 1.3 GB) for a game with no internet. JB2A already in your vault is used as it is.
- **Picked for you.** On a D&D 5e map, JB2A's pick is the spell's own animation, or one made for it under another name, else one for what it does (healing, teleporting, a curse…), else for its element and shape, else its school's sign. BLFX's is picked by name, by the damage it deals (5e's types and Pathfinder's: electricity, sonic, mental, vitality, void, bleed…) and by what it does (bursts, rings, zones, cones, rays, walls, heals, charms, pulls, pushes, pits…). Other game systems pick by name.
- **Attacks** (Settings → *Animations for attacks*): a weapon's swing or shot by the attack's name (greatsword, longbow, bite, claw, thrown rock…), or a bolt of its damage type for a magical one. Unnamed weapons use the defaults beside the switch.
- **Your own files:** `.webm` (best: see-through video), `.gif`, `.webp` or `.png` in a folder called **Spell Effects** (or the folders you pick). Name one after a spell ("Moonbeam.webm") and it's picked for it.
- **Combat+'s own looks** match the spell: fire orange and flickering, cold pale blue, lightning bright blue, acid and poison green, radiant gold, necrotic purple, healing green, otherwise its school's colours. In the cast window you can change its **Inner** and **Outer** colours, **Opacity** and **Motion** (glow, still, breathing, pulsing, shimmering or flickering; slow, normal or fast).
- **Under or over the tokens** (*Spells over tokens*): under by default; or instant spells and bolts over them; or all. Bars and names stay on top.
- **Online players** only ever see Atlas's own areas, lights, conditions, terrain and tokens. Pick *Atlas Effects*, or use the command *Atlas Online view on or off*, to see what they see: spells on a creature, bolts and walls then also get an Atlas shape so they show online.

**Combat+'s HD animations** cover every kind of spell: fire, frost, lightning, thunder, acid, poison, necrotic, radiant, force, psychic, healing, nature, webs, swarms, fog, darkness, portals, wards, time and more, as bursts, cones, lines, walls (straight, bent or round) and lasting areas. Also:
- **Bolts and rays** fly from the caster (Fire Bolt, Eldritch Blast, Magic Missile's darts, Disintegrate's beam), and plain weapon attacks show their swing, arrow, bolt or bullet.
- **On a creature:** spells show what they do to it (Bless, Hunter's Mark, Hold Person's chains, Fly, Barkskin, Polymorph…), and, with **Condition auras** on, tokens show their conditions round them (charmed, restrained, frozen, burning, invisible…).
- **Things of their own:** Spirit Guardians, Spiritual Weapon's blade, Arcane Hand, Cloud of Daggers, Dancing Lights, Flaming Sphere and the like.
- **A caster's flourish** at their feet as they cast, the spell's school sigil in ward and arcane circles, and quick colour choices in the cast window.

The animations get ready in the background once Combat+ starts, and lasting ones are drawn a little less often when lots are on the map at once, so Atlas stays smooth. On a computer whose graphics can't draw them, Combat+ falls back to a simpler drawn look on its own.

**Credits.** JB2A — Jules & Ben's Animated Assets (free pack), by Jules, Ben, gazkhan and wassily, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/); support them on [Patreon](https://www.patreon.com/jb2a). BLFX — Boss Loot FX Assets (free pack), by the Boss Loot team, used with their permission under the [License for Boss Loot FX Assets](https://github.com/boss-loot/boss-loot-assets-free/blob/main/LICENSE); support them on [Patreon](https://www.patreon.com/BossLoot). A credit and licence note is saved beside each pack's files. Because of JB2A's licence, this add-on is and stays free.

**Arcane Hand shape.** Combat+’s Arcane Hand is drawn from a shape adapted from JB2A’s Arcane Hand (Jules & Ben’s Animated Assets, free pack, by Jules, Ben, gazkhan and wassily), under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). That adaptation (in `src/handShape.ts` and built into `main.js`) is shared under the same licence, not this project’s MIT licence.

**School of magic icons.** The eight school icons drawn in Combat+’s ward and arcane circles are property of Wizards of the Coast. Combat+ for Atlas VTT is unofficial Fan Content permitted under the [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. These icons (in `src/sigils.ts` and built into `main.js`) are not covered by this project's MIT licence.

## Casting
✨ in Atlas's toolbar (or Ctrl+P → **Cast a spell effect…**) opens the cast window. Pick a spell (saved spells ★ first), check its area, animation and colour, then **Place on the map**:
- **at a point** (Fireball): click where it lands;
- **a cone or line** (Burning Hands, Lightning Bolt): click the caster, then aim;
- **round the caster** (Spirit Guardians): click the caster; it follows them;
- **at creatures**: *On a creature* (Shield, Bless) plays on each one you click and moves with them; *A bolt at creatures* (Fire Bolt, Magic Missile) shoots from the caster to each. Enter, Esc or right-click when done.

Instant spells play once; lasting ones stay until ended, even after a restart. ✨'s arrow has your last five spells, starred saved spells, **Show players where you aim**, and **End** for each lasting effect.

**Height.** Ranges and reach count a token's Height in Atlas. A flying creature's cone is aimed down at the ground (its footprint is what's caught); hold **Shift** for a level cone.

**What else a spell can do** (read from its text, changed under **Also** in the cast window):
- **Walls** (Wall of Fire, Blade Barrier): click corners (Enter or double-click to finish), or a ring's centre. **Atlas walls** can block sight, movement or both while it lasts.
- **Light and darkness**: real Atlas light (Daylight, Moonbeam) or magical darkness (Darkness, Hunger of Hadar), ringed with Atlas walls that block sight but not movement. It moves with the effect and goes when it ends. Scene lighting must be on.
- **Pushes or pulls** (Thunderwave, Thorn Whip): creatures are moved straight away from it (or towards it). Saves and walls aren't checked, so Ctrl+Z anyone who shouldn't have moved.
- **Teleports** (Misty Step, Dimension Door): click where the caster goes.
- **How many** (Magic Missile's darts, Scorching Ray), **more with level** (Eldritch Blast's beams), **leaps on** (Chain Lightning).
- **A thing that can be moved** (Spiritual Weapon, Flaming Sphere): a token of its own; delete it to end the spell.
- **Difficult terrain** (Spike Growth, Web): an Atlas map feature while it lasts.

## On the map
- **Move** an effect by dragging it (tokens come first). **Shift-drag** a cone, line or cube to turn it. **Double-click** to edit it live; attach it to a token, or detach it.
- **Click** one to pick it: drag its rotate button, its ‹ › to resize, or a wall's corner dots. Atlas's selection box picks effects along with tokens. **Delete** ends what's picked.
- **Snap to grid** (✨'s menu or the settings): areas land on grid corners; hold **Alt** to do the opposite once.
- **Ctrl+Z / Ctrl+Y** undo and redo casting, moving, editing and ending, in turn with Atlas's own history.
- **Atlas areas.** Each spell is also an Atlas area: lit, saved with the scene, stopped by walls (unless *Areas go through walls*), seen online. Move, recolour or delete it in Atlas and the spell follows. Under an animation the area is plain, in the spell's colour; Atlas's Fire, Frost… looks show where Atlas's area is all there is (Atlas Effects, *Atlas's area only*, Online view). In the cast window you can draw it *as Atlas's area only* or *animation only*, pick its Atlas look, or place it with Atlas's own Measure tool. Clicking an area's handle in Atlas shows **Edit spell…** and **End spell**; on one of your own areas, **Animate…** gives it a spell.
- **Conditions.** A creature inside a lasting spell gets *In a spell*, plus any the spell gives (Silence: Deafened), while it's inside. Creatures an instant spell hits are listed on a card. Turn off with *Mark creatures in spells*.
- **Rounds.** In a fight, each lasting spell shows how long it's been up (*Round 3 · 18 s*). Set a round's length in the box beside *Count rounds on lasting spells*.

## Statblocks
Every spell Combat+ knows gets a **Cast** button in Atlas's statblocks (spell lists, "casts *Fireball*", spells in bold or italics, under a *Spells* heading). Abilities with an area (*a 60-foot Cone*, *each creature within 30 feet*), a move (*moves up to half its Speed*, *teleports up to 30 feet*) or a heal get **Use**; with rolling on, attacks get **Attack** and Multiattacks **Use**.

- **The caster** is the token the statblock belongs to (or the one selected, or the one token linked to that note). If it can't tell, it asks you to click it.
- **Click** a button for its menu: how it's cast, each creature in range (nearest first, pick one to cast at once), *Cast with no target*, and *Edit look…*. **Click it again**, or **Shift+click**, to cast straight away. Hover to preview its look.
- **Change or remove** a button by right-clicking it. Right-click an ability's name to give an ability with nothing readable a button by hand. Removed buttons are listed in the settings to put back.
- **Abilities that move** (*the wolf moves up to 30 feet*, a dragon's Wing Attack): how far it can go shows round it; click where it lands (Ctrl+Z puts it back). What follows in the text comes next: an attack (*…then makes two Tusk attacks*), or an area placed from where it lands.
- **Save an ability's look** in the cast window: every statblock with an ability of that name uses it.
- **From the DM screen** it steps aside while you aim and comes back when you're done.
- **Spellcasters to try:** the [Fantasy Statblocks](https://github.com/javalent/fantasy-statblocks) plugin's SRD creatures, or [`examples/Battle Mage (statblock with spells).md`](examples/Battle%20Mage%20(statblock%20with%20spells).md).

## Rolling
Set **Rolling** in the settings: *Off*, *NPCs only* (player characters' saves get **Saved** / **Failed** buttons instead), or *Everyone*. Each cast rolls:
- **an attack** against each target's defence, **or each creature's save** against the DC;
- **damage** by type, with resistances, immunities and vulnerabilities (or weaknesses) from the statblock;
- **healing** and **temporary HP** (kept in an Atlas resource called *Temp HP*: add one in Atlas to see it as a bar).

Everything comes from the text and the statblocks; anything unreadable shows as **?** for you to judge. Dice are thrown with **Atlas's 3D dice** unless you turn *Roll with Atlas's dice* off.

**On the card:** change any number, **Apply damage** (Ctrl+Z undoes), **Reroll**, **Adv**, **Dis**. **Apply all** applies every waiting card. Cards close themselves a few seconds after applying (*Close cards once applied*).

**A player's roll:** right-click a roll in Atlas's dice (its card or the log) to apply it as damage, half damage, healing or temp HP, then click the creatures (Shift+click: half; middle-click a roll to skip the menu). Combatants in Atlas's initiative tracker with no token can be targeted too.

**Still yours to run:** concentration, and damage from lasting spells each turn. What's rolled in your game system: [the table above](#what-combat-does-in-your-game-system).

## D&D 5e
On a D&D 5e map (2014 or 2024), attacks hit on the target's AC (natural 20 crits, natural 1 misses), saves follow the spell's text (half on a save where it says so), cantrips scale with level, and **upcasting** gets a **Slot** picker. JB2A's pick is the spell's own animation where it has one.

**Rules handled for you:** advantage and disadvantage from conditions, range and long range; automatic crits on paralysed or unconscious targets; auto-failed saves; Magic Resistance; Evasion; **Legendary Resistance** (a button; *Reset Legendary Resistance* for a new day); damage that only lands on a hit (a spider's poison); Ice Knife's attack then save; magic weapons' extra damage types; Agonizing Blast, Empowered Evocation, Elemental Affinity and Potent Spellcasting added for you (Elemental Affinity asks its type once; *Forget chosen damage types* clears that); Sneak Attack, Divine Smite and the like with a button or the **extra damage** box (`3d6`, `2d8 radiant`); conditions from a hit with a **Give** button.

**Multiattack:** click a target for each attack in turn. Where it offers a choice, each is picked by distance, or press a number key or **Tab**.

### Built-in SRD
Turn on **Built-in SRD spells** and pick the edition (2024 or 2014): every SRD spell can be cast and rolled with no notes, and SRD creatures' breaths and auras appear under *Creature abilities*. Your own note with the same name always wins. **Add SRD notes to your vault** writes SRD creatures as Atlas statblocks, or its spells as notes, without overwriting anything.

*This plugin includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") and the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd and https://dnd.wizards.com/resources/systems-reference-document. Both are licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. The text was taken from the 5e-bits 5e-database project's transcription (https://github.com/5e-bits/5e-database).*

## Pathfinder 2e
On a map whose collection is set to Pathfinder 2e in Atlas, everything is rolled by the PF2e rules (with no system set, text written the PF2e way is: *basic Reflex*, degrees of success, *Heightened (+1)*, Strikes). Atlas's PF2e creature statblock is read for Fortitude, Reflex, Will, level, attribute modifiers, weaknesses, resistances and immunities:
- **four degrees of success** (10 over or under, natural 20 and 1 move a degree); basic saves deal double, full, half or none; a critical hit doubles damage;
- **heightening** with a **Rank** picker, cantrips at half the caster's level; **incapacitation**;
- the **multiple attack penalty**: each Strike on a statblock has **Attack**, **−5** and **−10** (agile: −4, −8), so a different weapon can be the second or third attack; a Strike's card has a *First / Second / Third attack* picker too;
- **conditions** change the rolls as PF2e counts them: circumstance and status penalties each count only the biggest of their kind. Frightened and sickened lower everything; clumsy and encumbered lower AC, Reflex and Dex-based attacks; enfeebled lowers Str-based attacks and damage (half for propulsive weapons); drained, Fortitude; stupefied, Will and spells; fatigued, AC and saves; off-guard (and prone, grabbed, restrained, paralyzed, confused, unconscious) −2 AC; unconscious −4 AC and Reflex; a prone attacker −2. Melee Strikes use Str, ranged ones Dex, finesse whichever is better at the time;
- a degree's conditions go on at their value (*Frightened 2*); persistent damage is shown and given as a condition;
- a player's own save gets a button for each degree;
- **cones** start on the edge of the caster's space (its corner when aimed diagonally) and point along the grid's eight directions. Hold **Alt** to aim freely from its middle;
- the D&D SRD's spells aren't offered on PF2e maps.

## Daggerheart
On a map whose collection is set to Daggerheart in Atlas (or text written its way):
- an adversary's attack is the GM's d20 plus its attack modifier against Evasion (a natural 20: critical damage); its standard attack line (*ATK: +2 | Club: Melee | 2d6+2 phy*) gets a button;
- a PC's Spellcast Roll or trait attack rolls the Duality Dice once against each target's Difficulty, *with Hope* or *with Fear*, matching dice a critical success;
- reaction rolls against the Difficulty given; a player's own gets **Success** / **Failure** buttons;
- damage is Hit Points marked by the target's thresholds (resistance halves it first); **Apply** marks them; an Armor Slot's effect is shown for PCs;
- Vulnerable targets give advantage, Hidden ones disadvantage.

Hope, Fear and Stress spending stay with the table.

## Other game systems
Shadowdark, Old-School Essentials, Cairn, Call of Cthulhu, Cyberpunk RED and Draw Steel get spell effects and areas in their own units and wording: Draw Steel's "3 burst" and "5 × 1 line", OSE's "Cone 90' long", Shadowdark's range bands. Cones use your system's angle unless you set **Cone angle**. Rolling isn't built for these yet (text written D&D's way may roll by D&D's rules). If your game needs something, say so: what its players ask for is how support gets added.

## A system of your own
A collection set to a game system you made in Atlas plays by the rules of the one it's copied from. Combat+ recognises a copy of Pathfinder 2e by its conditions, and one of Daggerheart by Hope and Stress. To choose by hand, open one of its maps, then **Settings → Combat+ → Your game system**, and pick Pathfinder 2e, Daggerheart, other games or Automatic.

## Commands
Ctrl+P, or give any of them a key (Settings → Combat+ → **Set hotkeys**):
- **Casting:** *Cast a spell effect…*, *Cast the last effect again*, *Cast a saved spell…*, *End a lasting effect…*, *End every lasting effect on this map*.
- **Cards:** *Apply damage from the latest card*, *Apply damage from every card*, rerolling, closing cards, marking a player's save, Legendary Resistance.
- **Switches:** each animation style, rolling, NPCs only, spell effects, *Atlas Online view*, the players' preview, areas through walls, spells over tokens, snapping, cards closing themselves, the built-in SRD spells.
- **Other:** *Explain the buttons on open statblocks*, *Reset Legendary Resistance (a new day)*, *Forget chosen damage types*, *Add SRD creatures to the vault…*, *Add the SRD spells to the vault as notes*, *Look again for spell notes and effect files*, *Find what slows Atlas down*, *What's new in Combat+*.

## Your spells
Combat+ finds your spells through **Obsidian Bases**: every note a Base shows is a spell. Its area, light and walls are read from the text ("20-foot-radius sphere", "Duration: Concentration…").

1. Have one note per spell, with its text (an import, a 5e.tools export, or your own homebrew).
2. Right-click the folder → **New base** (or filter one by tag `spell`, or by `level` not empty).
3. Settings → Combat+ → **Spell bases**: start typing its name and pick it. It says how many notes it found.

Notes with a `school` and `level`, or a `spell` tag, are found even without a Base (*Also find spell notes anywhere*). A spell with no area in its text (Shield) is still listed: set its area in the cast window and **Save**.

**Saving.** **Save** keeps how a spell is cast, as `effect-…` properties on its own note (nothing else is touched). **Save as new…** makes a spell of its own in *Spell Storage* ("Big blue Fireball"). The ★ puts it in ✨'s menu. The bin deletes it.

| Property | What it does | Example |
|---|---|---|
| `effect-area` | `radius`, `emanation`, `cone`, `cube`, `line`, `wall` | `radius` |
| `effect-size` / `effect-width` | size and a line's width or wall's thickness, in your unit | `15` / `5` |
| `effect-origin` | `point` or `caster` | `point` |
| `effect-lasting` / `effect-attach` | stays until ended / follows the caster | `true` |
| `effect-target` | `self`, `on` or `bolt` | `bolt` |
| `effect-animation` | the animation file | `[[Darkness_01_Black_600x600.webm]]` |
| `effect-colour` / `effect-colour-outer` / `effect-opacity` | a drawn look's colours, 0–1 | `#6a3cff` |
| `effect-motion` | `breathe`, `pulse-fast`, `shimmer-slow`… | `pulse` |
| `effect-angle` | a cone's angle | `90` |
| `effect-ring` / `effect-round` / `effect-walls` | a wall's ring size, ring form, and its Atlas walls (`none`, `sight`, `movement`, `solid`) | `sight` |
| `effect-light` / `effect-bright` / `effect-dim` / `effect-light-colour` | `light`, `darkness` or `none`, and its ranges and colour | `darkness` |
| `effect-look`, `effect-draw`, `effect-area-light`, `effect-players`, `effect-tool` | the Atlas area's look and options | `fire` |
| `effect-conditions`, `effect-push`, `effect-count`, `effect-chain`, `effect-chain-range`, `effect-summon`, `effect-terrain`, `effect-teleport` | what else it does | `-10` |
| `effect-range` / `effect-unit` / `effect-menu` | its range, the unit it was saved in, in ✨'s menu | `150` |
| `image` (or `effect-image`) | card art in the cast window | `[[Darkness card.png]]` |

Any can be left blank: it's then worked out from the text. Notes saved by older versions (plain `area`, `size`… with a `spell-effect` tag) still work, and move to these the next time you save.

## Writing statblocks it reads well
Combat+ reads plain text the way the books and the SRD write it; no special fields. 5e.tools tags (`{@damage 8d6}`, `{@dc 14}`), Dice Roller's `` `dice: 8d6` `` and bold dice are read too. Each entry is a name, a full stop, then its text; uses in brackets are ignored (`Fire Breath (Recharge 5–6).`).
- **Attacks:** `Melee Attack Roll: +7, reach 5 ft. Hit: 10 (2d6 + 3) Slashing damage.` (or 2014's `Melee Weapon Attack: +7 to hit…`, or a sheet's `Melee: +5 to hit. Hit: 1d8+3 Slashing.`). Several types: `… plus 4 (1d8) Cold damage`. Range: `range 80/320 ft.`
- **Saves:** `Wisdom Saving Throw: DC 11, one creature … Failure: …`
- **Areas:** `Dexterity Saving Throw: DC 21, each creature in a 60-foot Cone. Failure: 59 (17d6) Fire damage. Success: Half damage.`
- **Multiattack:** name the entries: `makes one Bite attack and two Claw attacks`, `three attacks, using Greatsword or Longbow in any combination`.
- **Heals:** `regains 10 (3d6) Hit Points`, `regain Hit Points equal to 1d10 + your Fighter level`.
- **Conditions:** `has the Prone condition`, `is Restrained`.
- **Extra damage:** `deals an extra 7 (2d6) damage when it hits`.
- **The creature:** AC, HP, abilities, saves and resistances from Atlas's statblock fields; `Legendary Resistance (3/Day)`, `Magic Resistance`, `Evasion` by name; `spell save DC 15, +7 to hit`; level from `level: 5`, `class: Warlock 5` or its CR.

## Privacy: what it reads, writes and downloads
- **Network:** only JB2A's and Boss Loot's free animations, from their public GitHubs (`raw.githubusercontent.com/Jules-Bens-Aa/JB2A_DnD5e`, `raw.githubusercontent.com/boss-loot/boss-loot-assets-free`), when one is first used or previewed, or when you press *Download everything*. Switch both packs off and it fetches nothing. No tracking, no accounts.
- **Your vault:** it reads file names and note properties to find spells and animations, and only reads the notes it finds as spells. It writes downloaded animations (with credit notes), `effect-…` properties when you **Save**, notes in *Spell Storage* for **Save as new…**, a small picture for each summoned token (in `Spell Effects/Summoned`), and SRD notes only when you ask. It never deletes or changes anything else.
- **Clipboard:** it never reads it. It only writes to it when you press **Copy** in the *Explain the buttons on open statblocks* or *Find what slows Atlas down* report, so you can paste the report into a bug report.
- **Atlas:** it reads the open map, and adds areas, lights, walls, map features, conditions and summoned tokens for spells, removing them when the spell ends. Moves use Atlas's own, so Ctrl+Z works. It relies on Atlas's internals, so an Atlas update can break something until Combat+ is updated.

## Licence
Code: MIT (see `LICENSE`). The school of magic icons (Wizards of the Coast, Fan Content Policy) and the Arcane Hand's shape (adapted from JB2A, CC BY-NC-SA 4.0) aren't covered by it: see `NOTICE.md`. JB2A's and BLFX's animations aren't part of it either: they're downloaded from their makers and stay under their own licences. The built-in SRD (`src/srd-data.ts`, made by `tools/srd/build.py`) is CC-BY-4.0, not MIT: see *Built-in SRD* for its attribution.

## Building
`npm install`, then `npm run build` (makes `main.js`). `npm run check` type-checks and `npm run lint` runs Obsidian's code rules. Pushing a tag such as `1.0.1` makes a GitHub release (see `.github/workflows/release.yml`); set the same version in `manifest.json` and `versions.json` first.
