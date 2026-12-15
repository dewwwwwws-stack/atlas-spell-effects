# Combat+ 1.15.5

- **Areas along the grid, spheres too.** *Square emanations* is now **Areas along the grid**, and covers spheres (Fireball, Shatter, Darkness) as well as emanations (Spirit Guardians). With it on, an area follows the grid the way your map counts diagonals: a **square** where diagonals count 5 ft (the D&D default), an **octagon** for 5-10-5, a **diamond** where they count 10 ft, and round as before where the map measures straight. A 20 ft Fireball on a 5 ft-diagonal map covers 8 × 8 squares. Who's caught is counted the same way. Combat+'s own look is drawn in that shape; an animation pack's picture (JB2A's, BLFX's) is cut to an octagon or diamond, but its round picture can't fill a square's corners, so there Atlas's square area shows the edge.
  - A square goes into Atlas as Atlas's own square area. Atlas has no octagon or diamond area, so those are drawn and counted by Combat+ alone (with *Atlas Online view*, online players see Atlas's nearest, a circle).
  - Auras that follow a creature still show round in Atlas.
  - Off by default, as before.
