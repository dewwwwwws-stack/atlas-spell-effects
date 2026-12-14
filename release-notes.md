# Combat+ 1.15.1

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
