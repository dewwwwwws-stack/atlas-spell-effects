# Combat+ 1.14.2

- **Height counts in ranges.** A token's height (set from its right-click menu in Atlas, under **Height**) now counts wherever Combat+ measures between creatures, the same way Atlas's own ruler counts it. A dragon 30 ft up is out of a 20 ft range even when it's in the next square.
  - Picking targets in range, "within 5 ft" choices and spells that jump to nearby creatures all follow it.
  - A caster up in the air gets a smaller range ring on the ground, and can't place an area beyond it.
- **Breath from above.** A cone cast by a creature up in the air (Atlas's **Height** on its token) can now be aimed down at the ground. Point at a spot on the ground and it breathes down at it. Point right under the creature and it breathes straight down. Hold **Shift** to aim level as before.
  - What's drawn is where the cone meets the floor: a circle straight down, an oval at an angle. A dragon 80 ft up breathing an 80 ft cone straight down covers an 80 ft circle, since a cone is as wide as it is long. From 40 ft up it's a 40 ft circle, because the rest goes into the ground.
  - Who's caught is worked out in three dimensions, from each creature's feet to the top of its space. A creature flying under the dragon is caught only where the cone is wide enough at its height.
  - It follows Atlas's flat or round cone ends. Flat ends (as the rules have it) reach the full circle. A round end only reaches the floor straight below its full length.
  - With Combat+ (Smooth) or (Pixel), the exact shape is drawn. With Atlas Effects, Atlas's nearest shape is used: a circle, or a band for a long oval. With JB2A, a breath straight down plays the same element's burst instead of a cone.
- **Passes Obsidian's automatic review again.** The issues its scan found are fixed. Nothing looks or works differently.
