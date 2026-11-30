# Combat+ 1.13.19

- **Fixed: animations stuck as still pictures on newer Atlas.** Since Atlas 0.20, Atlas only redraws its map when it sees something change, and a video moving on to its next frame isn't something it notices by itself. Combat+ now asks Atlas to redraw on every new frame, so spells animate again: Fireball, Fire Breath and other cones, Wall of Fire and other walls, lasting spheres like Darkness, and everything else. Older Atlas works as before.

- **Fixed: a wall drawn with corners became one straight Atlas area.** With Atlas areas only (Atlas Online view), a wall you zigzag now gets an Atlas line along every stretch, with the wall's look on each. Dragging the wall's area in Atlas moves the whole wall, corners and all; deleting any of its lines ends the spell, as with any area. Creatures are counted along the wall itself, not along its one longest stretch (and a ring wall catches only the ring, not everyone inside it).
