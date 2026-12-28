# Combat+ 1.15.11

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
