// Where an effect sits on the map, in world units (Atlas's map pixels): a box (centre, width, height, turn).
import type { Shape, WallBlocks } from './areas';

export interface Point { x: number; y: number }

/** One effect on a map. */
/** How a plain weapon attack is drawn: a blade's swing, a thrust, a blunt blow, claws, a bite, an arrow, a thrown weapon, a crossbow bolt, a bullet or sling stone. */
export type Strike = 'slash' | 'thrust' | 'smash' | 'claw' | 'bite' | 'arrow' | 'thrown' | 'bolt' | 'bullet';

export interface Effect {
  id: string;
  /** The map file it is on (Atlas's `mapPath`). */
  map: string;
  /** The spell's name, or the effect's. */
  name: string;
  /** Its spell's school of magic (its sigil in Combat+'s HD look), when known. */
  school?: string;
  /** Its HD look as chosen in its cast window (drawn.ts); missing: Combat+'s own pick. */
  drawn?: import('./drawn').DrawnChoice;
  shape: Shape;
  /** Feet: radius (radius, emanation), side (cube), length (cone, line). */
  size: number;
  /** Line width, feet; a wall's thickness. */
  width?: number;
  /** A cone's angle at its point, degrees (missing: 53.13°, as wide at its end as it is long). */
  angle?: number;
  /** A wall's corners, from `at` (world units; in the token's own turn when it turns with one). */
  points?: Point[];
  /** The wall closes back on itself (a ring). */
  closed?: boolean;
  /** What its real Atlas walls stop ('none' or missing: drawn only). */
  blocks?: WallBlocks;
  /** Those Atlas walls' ids on the map. */
  wallIds?: string[];
  /** On a creature (Shield, Bless): drawn round its token and over it, not under it. */
  on?: boolean;
  /** Drawn as its edge only, dashed, over a faint fill (the players' view of where the DM is aiming). */
  outline?: boolean;
  /** A reach drawn as the map's 5-10-5 diagonals make it: an octagon (two diagonal squares counting three), not a circle. */
  octagon?: boolean;
  /** Centre (radius / cube at a point) or origin (cone, line, cube from the caster). */
  at: Point;
  /** A cone breathed or cast down from above (a flyer's): how far below level it's aimed (radians, to π/2 straight down). */
  tilt?: number;
  /** That cone's point: how high above the floor it starts (feet). */
  rise?: number;
  /** Direction from the origin (radians), for cones, lines and cubes from the caster. */
  dir?: number;
  /** A token it follows (emanations, areas around the caster, a beholder's eye). */
  token?: string;
  /** Where it sits from that token's centre (world units; in the token's own turn when `turn`). */
  offset?: Point;
  /** Turns with the token: `dir` and `offset` are then measured from the token's rotation. */
  turn?: boolean;
  /** The light it gives off, or the magical darkness it spreads (lasting effects): a real Atlas light. */
  light?: import('./lights').EffectLight;
  /** That Atlas light's id on the map (older versions: one light). */
  lightId?: string;
  /** Its Atlas lights' ids on the map (a wall has one per stretch). */
  lightIds?: string[];
  /** Turn of a sphere, an aura or a cube at a point (radians): its animation turned. */
  spin?: number;
  /** The animation file (vault path); none: drawn by the add-on in `colour`. */
  file?: string;
  /** Drawn: the colour at its heart (and the whole of it, without `colour2`). */
  colour: string;
  /** Drawn: the colour at its edge. */
  colour2?: string;
  /** Drawn: how see-through (0.1–1; 1 or missing: as drawn). */
  alpha?: number;
  lasting: boolean;
  /** When it was cast (ms). */
  started: number;
  /** The conditions it gives the creatures inside it (names, as the collection's conditions are called). */
  conditions?: string[];
  /** The creature it comes from (a cone, a line, an aura): never caught in its own spell. */
  caster?: string;
  /** A bolt shot at one creature (Fire Bolt): no one is caught in it. */
  bolt?: boolean;
  /** A token's condition shown as an aura (Combat+ HD): drawn only, never saved or counted. */
  condition?: boolean;
  /** A caster's flourish as they cast (Combat+ HD): a circle of light at their feet, nothing else. */
  flourish?: boolean;
  /** A plain weapon attack's swing or shot, drawn (Combat+ HD): what it is. */
  strike?: Strike;
  /** An emanation or sphere drawn and counted square, along the grid (the grid-areas setting, diagonals counting 5 ft), not round. */
  square?: boolean;
  /** An emanation or sphere along the grid where the map counts diagonals otherwise: a diamond (each diagonal 10 ft)
   * or an octagon (5-10-5), as far as the map's own count reaches; or `cells`, the squares whose middles lie inside
   * its true circle (measured straight, as Foundry and other VTTs count an area); not round. */
  reach?: 'diamond' | 'octagon' | 'cells' | 'hexes';
  /** The grid `cells` is counted on: its square's size, where its lines are (world px), and when the circle covers a
   * square (Atlas's area rule: half of it, its middle, or any of it). */
  cellGrid?: CellGrid;
  /** The hex grid `hexes` is counted on: the hexes as far as the map counts (`count: 'steps'`), or those its true
   * circle covers by Atlas's area rule. */
  hexGrid?: HexGrid;
  /** The initiative round it has been counted from (the round it was cast in, or the fight's first). */
  round?: number;
  /** Its area among Atlas's own (a kept measurement's id): Atlas draws, lights and counts it. */
  measure?: string;
  /** Atlas's look for that area (fire, frost, lightning, mist, radiance, shadow); none: the plain wash. */
  look?: string;
  /** How it's drawn where Atlas keeps areas: `area` Atlas's area only (no animation), `animation` the add-on's only (no area); missing: both. */
  draw?: 'area' | 'animation';
  /** Its Atlas area's light: `atlas` the one Atlas gives its look, `none`; missing: the spell's own. */
  areaLight?: 'atlas' | 'none';
  /** Its Atlas area goes through walls (they stop it otherwise). */
  throughWalls?: boolean;
  /** Its Atlas area is the GM's alone (players see it otherwise). */
  hidden?: boolean;
  /** Its Atlas area's colour, given in Atlas (else its look's own). */
  areaColour?: string;
  /** What it rolls (attacks, saves, damage), from its text; and who cast it (their statblock gives the DC). */
  roll?: import('./rolls').RollSpec;
  rollBy?: string;
  /** Pushes those it catches this far (game units) from where it comes from when cast; negative: pulls. */
  push?: number;
  /** Its area is difficult terrain while it lasts (kept in Atlas as a map feature); a number: feet each foot through it costs. */
  terrain?: boolean | number;
  /** Its terrain fills the air: flying creatures pay for it too. */
  terrainAir?: boolean;
  /** Atlas's map feature that makes its area difficult terrain. */
  terrainId?: string;
  /** The token it made on the map (a summoned thing): gone when the spell ends. */
  summoned?: string;
  /** How its drawn shape moves while it lasts (see `motionOf`): "breathe", "pulse-fast"…; missing: gently, as ever. */
  motion?: string;
  /** A cone that ends in an arc (as Atlas draws cones unless the game's rules make them flat). */
  coneRound?: boolean;
  /** Its area only picked who it touched: on going off, it's put on each creature it affected (Slow, Fear). */
  sticks?: boolean;
  /** Its animation on each creature it stays on (a JB2A one for creatures, when its own is JB2A's); none: drawn. */
  stickFile?: string;
}

/** The usual cone (5e's): as wide at its end as it is long. */
export const CONE_ANGLE = 53.13;
/** A cone's width at its far end, from its length and its angle (degrees). */
export const coneWidth = (len: number, angle?: number): number => 2 * len * Math.tan(((Math.min(170, Math.max(1, angle ?? CONE_ANGLE)) / 2) * Math.PI) / 180);

export interface Box { cx: number; cy: number; w: number; h: number; rot: number }

const halfAngle = (angle?: number): number => ((Math.min(170, Math.max(1, angle ?? CONE_ANGLE)) / 2) * Math.PI) / 180;
/** A cone aimed down from above: its point `rise` feet up, `tilt` below level. */
export const tilted = (e: Partial<Pick<Effect, 'shape' | 'tilt' | 'rise'>>): boolean => (e.shape === undefined || e.shape === 'cone') && (e.tilt ?? 0) > 1e-3 && (e.rise ?? 0) > 0;
type ConeIn = Partial<Pick<Effect, 'angle' | 'coneRound' | 'tilt' | 'rise' | 'size' | 'shape' | 'square'>>;
/**
 * Inside a cone aimed down from above? A spot `x` feet along its aim from the point under its tip, `y` across, `z`
 * up from the floor. As wide at any distance as its angle makes it (5e's: as wide as it is far), out to its length:
 * a flat end there, or (round) as far as its length in every direction.
 */
export function inTiltedCone(e: ConeIn, x: number, y: number, z: number): boolean {
  const th = e.tilt ?? 0, L = e.size ?? 0, t = Math.tan(halfAngle(e.angle)), eps = 1e-6 * Math.max(1, L);
  const dx = x, dz = z - (e.rise ?? 0);
  const ax = dx * Math.cos(th) - dz * Math.sin(th);            // along its aim
  if (ax < -eps) return false;
  const px = dx - ax * Math.cos(th), pz = dz + ax * Math.sin(th);
  const off = Math.hypot(px, y, pz);                           // out from its middle
  if (off > Math.max(0, ax) * t + eps) return false;
  return e.coneRound ? Math.hypot(dx, y, dz) <= L + eps : ax <= L + eps;
}
const hull = (pts: Point[]): Point[] => {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Point[] = [], hi: Point[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
};
/**
 * Where a cone aimed down from above meets the floor (feet: x along its aim from the point under its tip, y
 * across): a circle straight down, an oval leaning, longer the flatter it's aimed. One that doesn't reach the
 * floor: its shadow on it (`ground` false), where it passes overhead.
 */
type Foot = { pts: Point[]; x0: number; x1: number; y1: number; ground: boolean };
const feet = new Map<string, Foot | null>();
export function footprint(e: ConeIn): Foot | null {
  // (worked out once for each cone: it's asked for every frame it's drawn)
  const key = `${e.tilt ?? 0}|${e.rise ?? 0}|${e.size ?? 0}|${e.angle ?? ''}|${e.coneRound ? 1 : 0}`;
  if (feet.has(key)) return feet.get(key) ?? null;
  const f = footprintOf(e);
  if (feet.size > 200) feet.clear();
  feet.set(key, f);
  return f;
}
function footprintOf(e: ConeIn): Foot | null {
  const th = e.tilt ?? 0, h = e.rise ?? 0, L = e.size ?? 0;
  if (!(L > 0) || !(h > 0)) return null;
  const al = halfAngle(e.angle), t = Math.tan(al), eps = 1e-6 * Math.max(1, L);
  const a = { x: Math.cos(th), z: -Math.sin(th) }, u = { x: Math.sin(th), z: Math.cos(th) };
  const gen = (f: number) => ({ x: a.x * Math.cos(al) + u.x * Math.cos(f) * Math.sin(al), y: Math.sin(f) * Math.sin(al), z: a.z * Math.cos(al) + u.z * Math.cos(f) * Math.sin(al) });
  const N = 180, floor: Point[] = [];
  for (let i = 0; i < N; i++) {
    const g = gen((2 * Math.PI * i) / N); if (g.z >= -1e-9) continue;
    const k = h / -g.z;                                        // along its edge to the floor
    if (e.coneRound ? k <= L + eps : k * Math.cos(al) <= L + eps) floor.push({ x: k * g.x, y: k * g.y });
  }
  if (e.coneRound) {
    // its end: as far as its length every way, where that meets the floor
    if (h < L) { const rr = Math.sqrt(L * L - h * h); for (let i = 0; i < N; i++) { const f = (2 * Math.PI * i) / N, q = { x: rr * Math.cos(f), y: rr * Math.sin(f) }; if (inTiltedCone(e, q.x, q.y, 0)) floor.push(q); } }
  } else {
    // its flat end (a disc across its aim, at its length), where that meets the floor
    const cx = a.x * L, cz = h + a.z * L, rc = L * t;
    if (Math.abs(u.z) > 1e-9) {
      const sAlong = -cz / u.z;
      if (Math.abs(sAlong) <= rc + eps) { const half = Math.sqrt(Math.max(0, rc * rc - sAlong * sAlong)); for (let i = 0; i <= 24; i++) floor.push({ x: cx + sAlong * u.x, y: -half + (2 * half * i) / 24 }); }
    } else if (Math.abs(cz) <= eps) for (let i = 0; i < N; i++) { const f = (2 * Math.PI * i) / N; floor.push({ x: cx + rc * Math.cos(f), y: rc * Math.sin(f) }); }
  }
  let pts = floor.length >= 3 ? hull(floor) : [];
  const ground = pts.length >= 3;
  if (!ground) {
    // overhead only: its shadow
    const sh: Point[] = [{ x: 0, y: 0 }];
    const reach = e.coneRound ? L : L / Math.cos(al);
    for (let i = 0; i < 72; i++) { const g = gen((2 * Math.PI * i) / 72); sh.push({ x: reach * g.x, y: reach * g.y }); }
    if (!e.coneRound) for (let i = 0; i < 72; i++) { const f = (2 * Math.PI * i) / 72; sh.push({ x: a.x * L + u.x * Math.cos(f) * L * t, y: Math.sin(f) * L * t }); }
    pts = hull(sh);
  }
  if (pts.length < 3) return null;
  let x0 = Infinity, x1 = -Infinity, y1 = 0;
  for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y1 = Math.max(y1, Math.abs(q.y)); }
  return { pts, x0, x1, y1, ground };
}
/** A round-ended cone's width (its arc's ends), from its length and angle. */
export const roundConeWidth = (len: number, angle?: number): number => 2 * len * Math.sin(halfAngle(angle));
/**
 * A cone's outline in its box's own frame (the box's middle at 0,0, its point at -w/2,0, pointing along +x): a
 * triangle, or (round) its point and an arc as far from it as it is long, as Atlas draws a cone.
 */
export function coneLocal(e: ConeIn, w: number, h: number, n = 24): Point[] {
  // aimed down from above: where it meets the floor, in its box
  if (tilted(e)) { const f = footprint(e); if (f) return f.pts.map((q) => ({ x: ((q.x - f.x0) / Math.max(1e-9, f.x1 - f.x0) - 0.5) * w, y: (q.y / Math.max(1e-9, 2 * f.y1)) * h })); }
  if (!e.coneRound) return [{ x: -w / 2, y: 0 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }];
  const half = halfAngle(e.angle);
  const pts: Point[] = [{ x: -w / 2, y: 0 }];
  for (let i = 0; i <= n; i++) { const a = -half + (2 * half * i) / n; pts.push({ x: -w / 2 + w * Math.cos(a), y: w * Math.sin(a) * (h / 2) / Math.max(1e-9, w * Math.sin(half)) }); }
  return pts;
}
/** The same outline as percentages of its box (for SVG polygons and clip paths). */
export const conePercent = (e: ConeIn, pad = 0): Point[] => coneLocal(e, 1, 1).map((p) => ({ x: (p.x + 0.5) * 100, y: 50 + p.y * (100 + 2 * pad) }));

/** What the map says about sizes: the grid's cell in world units and how many feet one cell is. */
export interface Scale { cell: number; feetPerCell: number }

export const pxPerFoot = (s: Scale): number => (s.cell > 0 ? s.cell : 70) / (s.feetPerCell > 0 ? s.feetPerCell : 5);

/**
 * The effect's box in the world. `tokenAt` is the followed token's centre and radius (world units) now;
 * `art` is the animation's own shape where it has one: its width / height, and for a line the feet it was made
 * for (JB2A's "60ft" rays), so a longer line stretches it but keeps its thickness.
 */
export interface TokenAt { /** Its id in Atlas. */ id?: string; x: number; y: number; r: number; /** The token's rotation, radians (Atlas: degrees, clockwise). */ rot?: number; /** Picked in Atlas (its handles are showing). */ sel?: boolean; /** Off the map (Atlas keeps it aside). */ off?: boolean; /** Its height above the floor (Atlas's token height, game units; below 0: under it). */ h?: number }

const turnBy = (p: Point, a: number): Point => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });

/** Where the effect is and which way it points now: its own place, or its token's place, offset and turn. */
export function placeOf(e: Effect, tokenAt?: TokenAt | null): { at: Point; dir: number | undefined } {
  if (!e.token || !tokenAt) return { at: e.at, dir: e.dir };
  const rot = e.turn ? tokenAt.rot ?? 0 : 0;
  const off = e.offset ? turnBy(e.offset, rot) : { x: 0, y: 0 };
  return { at: { x: tokenAt.x + off.x, y: tokenAt.y + off.y }, dir: e.dir === undefined ? undefined : e.dir + rot };
}

/** Fixes an effect to a token where it is now (it keeps its place and direction); `turn`: it turns with the token. */
export function attachTo(e: Effect, tokenId: string, tokenAt: TokenAt, turn: boolean, current?: TokenAt | null): void {
  const now = placeOf(e, current ?? null);
  const rot = turn ? tokenAt.rot ?? 0 : 0;
  // a wall's corners: from the world's turn into the token's
  const was = e.token && e.turn ? current?.rot ?? 0 : 0;
  if (e.points) e.points = e.points.map((p) => turnBy(p, was - rot));
  const off = turnBy({ x: now.at.x - tokenAt.x, y: now.at.y - tokenAt.y }, -rot);
  e.token = tokenId;
  e.turn = turn || undefined;
  if (!e.turn) delete e.turn;
  if (Math.hypot(off.x, off.y) > 0.5) e.offset = off; else delete e.offset;
  if (now.dir !== undefined) e.dir = now.dir - rot;
  e.at = now.at;
}

/** Frees an effect from its token, where it is now. */
export function detach(e: Effect, tokenAt: TokenAt | null): void {
  const now = placeOf(e, tokenAt);
  if (e.points && e.token && e.turn) e.points = e.points.map((p) => turnBy(p, tokenAt?.rot ?? 0));
  e.at = now.at;
  if (now.dir !== undefined) e.dir = now.dir;
  delete e.token; delete e.offset; delete e.turn;
}

/** An effect on a creature: drawn round its token and over it (an aura that would otherwise hide under it). */
export const onCreature = (e: Effect): boolean => !!e.token && e.shape === 'emanation' && (!!e.on || !(e.size > 0));

export function boxOf(e: Effect, s: Scale, tokenAt?: TokenAt | null, art?: { aspect: number; feet: number } | null): Box {
  const ppf = pxPerFoot(s);
  const place = placeOf(e, tokenAt);
  const at = place.at;
  const dir = place.dir ?? 0;
  const spin = (e.spin ?? 0) + (e.token && e.turn ? tokenAt?.rot ?? 0 : 0);
  switch (e.shape) {
    case 'radius': {
      const d = 2 * e.size * ppf + 2 * hexPad(e);
      return { cx: at.x, cy: at.y, w: d, h: d, rot: e.square || e.reach ? 0 : spin };
    }
    case 'emanation': {
      // "extends N feet from the creature in every direction": from the token's edge (an effect on a creature
      // reaches a little past it, so it shows round it)
      const r = tokenAt?.r ?? s.cell / 2;
      const d = 2 * (onCreature(e) ? r + Math.max(e.size * ppf, r * 0.3) : e.size * ppf + r) + 2 * hexPad(e);
      // (a square one: along the grid, never turned)
      return { cx: at.x, cy: at.y, w: d, h: d, rot: e.square || e.reach ? 0 : spin };
    }
    case 'cube': {
      const side = e.size * ppf;
      if (e.dir === undefined) return { cx: at.x, cy: at.y, w: side, h: side, rot: spin };
      // from the caster: the cube's near face touches the caster's edge, straight ahead
      const r = tokenAt?.r ?? s.cell / 2;
      const off = r + side / 2;
      return { cx: at.x + Math.cos(dir) * off, cy: at.y + Math.sin(dir) * off, w: side, h: side, rot: dir };
    }
    case 'cone': {
      // aimed down from above: round where it meets the floor
      const f = tilted(e) ? footprint(e) : null;
      if (f) { const mid = ((f.x0 + f.x1) / 2) * ppf; return { cx: at.x + Math.cos(dir) * mid, cy: at.y + Math.sin(dir) * mid, w: Math.max(1, (f.x1 - f.x0) * ppf), h: Math.max(1, 2 * f.y1 * ppf), rot: dir }; }
      // the cone's point at the origin, as wide at its end as its angle makes it
      const len = e.size * ppf;
      return { cx: at.x + Math.cos(dir) * len / 2, cy: at.y + Math.sin(dir) * len / 2, w: len, h: e.coneRound ? roundConeWidth(len, e.angle) : coneWidth(len, e.angle), rot: dir };
    }
    case 'wall': {
      // all of it: its corners and its thickness
      const pts = wallPoints(e, tokenAt);
      const pad = wallThickness(e, s, !!art) / 2;
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
      return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, rot: 0 };
    }
    case 'line': {
      const len = e.size * ppf;
      let h = (e.width ?? s.feetPerCell) * ppf;
      if (art && art.aspect > 0) {
        // art made for N feet: its height in feet stays (a 60 ft ray stretched to 100 ft is as thick as before)
        const madeFor = art.feet > 0 ? art.feet : e.size;
        h = (madeFor / art.aspect) * ppf;
      }
      return { cx: at.x + Math.cos(dir) * len / 2, cy: at.y + Math.sin(dir) * len / 2, w: len, h, rot: dir };
    }
  }
}

// ── walls: a path of corners (or a ring), each stretch drawn as its own piece ──

/** A wall's corners in the world now. */
export function wallPoints(e: Effect, tokenAt?: TokenAt | null): Point[] {
  const at = placeOf(e, tokenAt).at;
  const rot = e.token && e.turn ? tokenAt?.rot ?? 0 : 0;
  return (e.points?.length ? e.points : [{ x: 0, y: 0 }]).map((p) => { const q = turnBy(p, rot); return { x: at.x + q.x, y: at.y + q.y }; });
}

/** How thick a wall is drawn (world units): its own thickness, but never too thin to see or grab. */
export function wallThickness(e: Pick<Effect, 'width'>, s: Scale, art: boolean): number {
  return Math.max(e.width ?? s.feetPerCell / 5, art ? s.feetPerCell : s.feetPerCell / 2) * pxPerFoot(s);
}

/** A wall's stretches as boxes (centre, length, thickness, turn). */
export function wallPieces(e: Effect, s: Scale, tokenAt?: TokenAt | null, art = false): Box[] {
  const pts = wallPoints(e, tokenAt);
  const th = wallThickness(e, s, art);
  const out: Box[] = [];
  const n = e.closed && pts.length > 2 ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.5) continue;
    out.push({ cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, w: len, h: th, rot: Math.atan2(b.y - a.y, b.x - a.x) });
  }
  return out;
}

/** The corners of a ring wall `diameter` feet across, around (0, 0): as round as a wall of straight pieces gets. */
export function ringPoints(diameter: number, s: Scale, n = 16): Point[] {
  const r = (diameter / 2) * pxPerFoot(s);
  return Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((i / n) * 2 * Math.PI), y: r * Math.sin((i / n) * 2 * Math.PI) }));
}

/** A path's length (world units). */
export const pathLength = (pts: readonly Point[]): number => pts.slice(1).reduce((t, p, i) => t + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

/** `next` cut short so the path from `pts` stays within `max` world units. */
export function within(pts: readonly Point[], next: Point, max: number): Point {
  const last = pts[pts.length - 1]; if (!last) return next;
  const left = max - pathLength(pts);
  const d = Math.hypot(next.x - last.x, next.y - last.y);
  if (d <= left || d === 0) return next;
  const k = Math.max(0, left) / d;
  return { x: last.x + (next.x - last.x) * k, y: last.y + (next.y - last.y) * k };
}

// ── handles: an effect picked on the map gets a frame with handles to stretch, turn and reshape it ──

export interface Handle { id: string; x: number; y: number; cursor: string }

/** Whether it turns about its origin (a cone, a line, a cube from the caster) rather than spinning about its middle. */
export const aims = (e: Pick<Effect, 'shape' | 'dir'>): boolean => e.dir !== undefined && (e.shape === 'cone' || e.shape === 'line' || e.shape === 'cube');

/** What the picked effect shows (Atlas's look for a picked token): its outline, its controls, a size badge. */
export interface Controls {
  outline: { circle?: { cx: number; cy: number; r: number }; poly?: Point[]; closed?: boolean };
  handles: Handle[];
  /** The size badge (feet), with − and + beside it. */
  badge?: { x: number; y: number; text: string };
}

/**
 * The outline and controls of a picked effect, in world units; `px` is one screen pixel in world units, so the
 * controls keep their size and distance on screen at any zoom. Spheres, auras and cubes: a rotate disc above,
 * ‹ › on either side to drag the size, the size badge beside. Cones, lines (aimed ones): › at the far end for the
 * length, the rotate disc past it. Walls: a dot on each corner.
 */
export function controlsOf(e: Effect, s: Scale, tokenAt: TokenAt | null, b: Box, px: number): Controls {
  const c = Math.cos(b.rot), si = Math.sin(b.rot);
  const at = (lx: number, ly: number): Point => ({ x: b.cx + lx * c - ly * si, y: b.cy + lx * si + ly * c });
  const hw = b.w / 2, hh = b.h / 2;
  const h: Handle[] = [];
  const put = (id: string, p: Point, cursor: string) => h.push({ id, x: p.x, y: p.y, cursor });
  const size = (n: number) => `${Math.round(n * 10) / 10}`;
  if (e.shape === 'wall') {
    const pts = wallPoints(e, tokenAt);
    pts.forEach((p, i) => put('p' + i, p, 'move'));
    return { outline: { poly: pts, closed: !!e.closed }, handles: h };
  }
  const go = (e.shape === 'emanation' || e.shape === 'radius') ? gridOutline(e, b) : null;
  if (go && go.length) {
    put('chev-l', { x: b.cx - hw - 14 * px, y: b.cy }, 'ew-resize');
    put('chev-r', { x: b.cx + hw + 14 * px, y: b.cy }, 'ew-resize');
    return { outline: { poly: go.map((q) => ({ x: b.cx + q.x, y: b.cy + q.y })), closed: true }, handles: h, badge: { x: b.cx + hw + 50 * px, y: b.cy, text: size(e.size) } };
  }
  if ((e.shape === 'emanation' || e.shape === 'radius') && e.square) {
    put('chev-l', { x: b.cx - hw - 14 * px, y: b.cy }, 'ew-resize');
    put('chev-r', { x: b.cx + hw + 14 * px, y: b.cy }, 'ew-resize');
    return { outline: { poly: [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)], closed: true }, handles: h, badge: { x: b.cx + hw + 50 * px, y: b.cy, text: size(e.size) } };
  }
  if (e.shape === 'radius' || e.shape === 'emanation') {
    const r = hw;
    put('turn', { x: b.cx, y: b.cy - r - 24 * px }, 'grab');
    put('chev-l', { x: b.cx - r - 14 * px, y: b.cy }, 'ew-resize');
    put('chev-r', { x: b.cx + r + 14 * px, y: b.cy }, 'ew-resize');
    return { outline: { circle: { cx: b.cx, cy: b.cy, r } }, handles: h, badge: { x: b.cx + r + 50 * px, y: b.cy, text: size(e.size) } };
  }
  if (aims(e)) {
    const poly = e.shape === 'cone' ? coneLocal(e, b.w, b.h).map((q) => at(q.x, q.y)) : [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)];
    put('len', at(hw + 14 * px, 0), 'ew-resize');
    put('turn', at(hw + 46 * px, 0), 'grab');
    const side = at(hw + 14 * px, hh + 30 * px);
    return { outline: { poly, closed: true }, handles: h, badge: { x: side.x, y: side.y, text: size(e.size) } };
  }
  // a cube at a point
  const poly = [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)];
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys);
  put('turn', { x: b.cx, y: top - 24 * px }, 'grab');
  put('chev-l', { x: left - 14 * px, y: b.cy }, 'ew-resize');
  put('chev-r', { x: right + 14 * px, y: b.cy }, 'ew-resize');
  void s;
  return { outline: { poly, closed: true }, handles: h, badge: { x: right + 50 * px, y: b.cy, text: size(e.size) } };
}

/** The size badge's − and +: `by` squares less or more, `step` game units each (never under one square; an aura on a creature: from 0). */
export function stepSize(e: Effect, by: number, step = 5): void {
  const min = e.shape === 'emanation' ? 0 : step;
  e.size = Math.max(min, Math.round((e.size + by * step) / step) * step);
}

/**
 * A handle dragged to world point `p`: the effect changes (size, length, width, turn, a wall's corner).
 * `snap`: sizes in steps of one square, turns in 15° steps, wall corners on grid corners (`corner`).
 */
export function dragHandle(e: Effect, id: string, p: Point, s: Scale, tokenAt: TokenAt | null, b: Box, snap: boolean, corner: (p: Point) => Point, px = 0): void {
  const ppf = pxPerFoot(s);
  const sq = s.feetPerCell > 0 ? s.feetPerCell : 5;
  const feet = (px: number) => { const f = px / ppf; return Math.max(snap ? sq : sq / 5, snap ? Math.round(f / sq) * sq : Math.round(f * 10 / sq) * sq / 10); };
  const turnStep = (a: number) => (snap ? Math.round(a / (Math.PI / 12)) * (Math.PI / 12) : a);
  const tokRot = e.token && e.turn ? tokenAt?.rot ?? 0 : 0;
  const place = placeOf(e, tokenAt);
  // the pointer in the frame's own turn, from its middle
  const dx = p.x - b.cx, dy = p.y - b.cy, c = Math.cos(-b.rot), si = Math.sin(-b.rot);
  const lx = dx * c - dy * si, ly = dx * si + dy * c;
  if (id.startsWith('p') && e.shape === 'wall') {
    const i = Number(id.slice(1));
    const pts = wallPoints(e, tokenAt);
    if (!pts[i]) return;
    pts[i] = snap ? corner(p) : p;
    e.points = pts.map((q) => turnBy({ x: q.x - place.at.x, y: q.y - place.at.y }, -tokRot));
    if (e.closed) delete e.closed;                                // a ring reshaped is a wall of its own shape
    return;
  }
  if (id === 'turn') {
    // aimed ones turn about their origin (the handle sits past their far end); the rest spin about their middle
    if (aims(e)) e.dir = turnStep(dirTo(place.at, p)) - tokRot;
    else e.spin = turnStep(Math.atan2(p.y - b.cy, p.x - b.cx) + Math.PI / 2) - tokRot;
    return;
  }
  if (id === 'far' && aims(e)) {
    const r = e.shape === 'cube' ? tokenAt?.r ?? s.cell / 2 : 0;
    e.size = feet(Math.hypot(p.x - place.at.x, p.y - place.at.y) - r);
    e.dir = turnStep(dirTo(place.at, p)) - tokRot;
    return;
  }
  if ((id === 'n' || id === 's') && e.shape === 'line') { e.width = feet(2 * Math.abs(ly)); return; }
  // ‹ ›: the size, from how far the pointer is from the middle (less the chevron's own distance from the edge)
  if (id === 'chev-l' || id === 'chev-r') {
    const half = Math.abs(p.x - b.cx) - 14 * px;
    if (e.shape === 'cube') e.size = feet(2 * half);
    else if (e.shape === 'emanation') { const f = (half - (tokenAt?.r ?? s.cell / 2)) / ppf; e.size = Math.max(0, snap ? Math.round(f / sq) * sq : Math.round(f * 10 / sq) * sq / 10); }
    else e.size = feet(half);
    return;
  }
  // › at the far end of a cone or line: its length, along the way it points
  if (id === 'len' && aims(e)) {
    const d = place.dir ?? 0;
    const along = (p.x - place.at.x) * Math.cos(d) + (p.y - place.at.y) * Math.sin(d) - 14 * px;
    const r = e.shape === 'cube' ? tokenAt?.r ?? s.cell / 2 : 0;
    e.size = feet(along - r);
    return;
  }
  // a sphere, an aura or a cube: stretched from its middle
  const half = id.length === 2 ? Math.max(Math.abs(lx), Math.abs(ly)) : id === 'n' || id === 's' ? Math.abs(ly) : Math.abs(lx);
  if (e.shape === 'cube') e.size = feet(2 * half);
  else if (e.shape === 'emanation') e.size = feet(half - (tokenAt?.r ?? s.cell / 2));
  else e.size = feet(half);
}

/** The direction from a to b (radians). */
export const dirTo = (a: Point, b: Point): number => Math.atan2(b.y - a.y, b.x - a.x);

/** The nearest grid corner to a point (spheres and cubes are centred on corners in 5e), or the point without a grid. */
export function snapCorner(p: Point, cell: number, offset: Point = { x: 0, y: 0 }): Point {
  if (!(cell > 0)) return p;
  return { x: Math.round((p.x - offset.x) / cell) * cell + offset.x, y: Math.round((p.y - offset.y) / cell) * cell + offset.y };
}

/** Whether the world point `p` is inside the effect's shape (its box `b`): circle, square, cone or line. */
/**
 * The corners of a reach along the grid, `r` out on the straight lines: a diamond where each diagonal square counts two,
 * an octagon for 5-10-5 (two diagonal squares counting three: two thirds of it out on a diagonal).
 */
export function reachPoly(kind: 'diamond' | 'octagon', r: number): Point[] {
  if (kind === 'diamond') return [{ x: r, y: 0 }, { x: 0, y: r }, { x: -r, y: 0 }, { x: 0, y: -r }];
  const d = r * 2 / 3;
  return [{ x: r, y: 0 }, { x: d, y: d }, { x: 0, y: r }, { x: -d, y: d }, { x: -r, y: 0 }, { x: -d, y: -d }, { x: 0, y: -r }, { x: d, y: -d }];
}

/** A grid squares are counted on, and when a circle covers one (Atlas's area rule; missing: its middle). */
export interface CellGrid { size: number; x: number; y: number; rule?: 'half' | 'centre' | 'any' }

/** Whether a circle (middle `c`, radius `r`) covers the square whose corner is (x0, y0), by the grid's rule. */
function covers(c: Point, r: number, x0: number, y0: number, g: CellGrid): boolean {
  const s = g.size, rule = g.rule ?? 'centre', e = 1e-6;
  if (rule === 'centre') return Math.hypot(x0 + s / 2 - c.x, y0 + s / 2 - c.y) <= r + e;
  if (rule === 'any') { const nx = Math.max(x0, Math.min(c.x, x0 + s)), ny = Math.max(y0, Math.min(c.y, y0 + s)); return Math.hypot(nx - c.x, ny - c.y) < r - e; }
  // half of it: 8 × 8 spots across the square
  let got = 0;
  for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) if (Math.hypot(x0 + (u + 0.5) * s / 8 - c.x, y0 + (v + 0.5) * s / 8 - c.y) <= r) got++;
  return got >= 32;
}

/**
 * The squares a circle (`r` round (cx, cy)) covers on the grid `g` by its rule, as one outline (world px, from (cx, cy)): row by
 * row, down its right side and back up its left. Empty when none does.
 */
export function cellsPoly(cx: number, cy: number, r: number, g: CellGrid): Point[] {
  const s = g.size; if (!(s > 0) || !(r > 0)) return [];
  const c = { x: cx, y: cy };
  const rows: { y0: number; y1: number; x0: number; x1: number }[] = [];
  const j0 = Math.floor((cy - r - g.y) / s), j1 = Math.floor((cy + r - g.y) / s);
  const i0 = Math.floor((cx - r - g.x) / s), i1 = Math.floor((cx + r - g.x) / s);
  for (let j = j0; j <= j1; j++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = i0; i <= i1; i++) if (covers(c, r, g.x + i * s, g.y + j * s, g)) { lo = Math.min(lo, i); hi = Math.max(hi, i); }
    if (lo > hi) continue;
    rows.push({ y0: g.y + j * s - cy, y1: g.y + (j + 1) * s - cy, x0: g.x + lo * s - cx, x1: g.x + (hi + 1) * s - cx });
  }
  if (!rows.length) return [];
  const out: Point[] = [];
  for (const w of rows) { out.push({ x: w.x1, y: w.y0 }, { x: w.x1, y: w.y1 }); }
  for (let k = rows.length - 1; k >= 0; k--) { const w = rows[k]; out.push({ x: w.x0, y: w.y1 }, { x: w.x0, y: w.y0 }); }
  return out;
}

/**
 * A hex grid as Atlas lays it out: `size` across a hex's flat sides, its lines' origin (x, y) the top-left of hex 0,0's
 * box; pointy-topped hexes in rows (Atlas's hex-vertical) or flat-topped in columns (hex-horizontal). An area on it
 * covers the hexes as many steps out as it reaches (`count: 'steps'`), or those its true circle covers by `rule`.
 */
export interface HexGrid { size: number; x: number; y: number; pointy: boolean; rule?: 'half' | 'centre' | 'any'; count?: 'steps' }
const SQ3 = Math.sqrt(3);
/** How far past its reach an area along hexes is drawn: to its outer hexes' corners (its box is that much bigger). */
export function hexPad(e: Pick<Effect, 'reach' | 'hexGrid'>): number { return e.reach === 'hexes' && e.hexGrid ? e.hexGrid.size / SQ3 : 0; }
function hexOrigin(g: HexGrid): Point { const rad = g.size / SQ3; return { x: g.x + (g.pointy ? g.size : 2 * rad) / 2, y: g.y + (g.pointy ? 2 * rad : g.size) / 2 }; }
/** The hex a point is in (axial q, r). */
export function hexAt(g: HexGrid, p: Point): [number, number] {
  const rad = g.size / SQ3, o = hexOrigin(g), dx = p.x - o.x, dy = p.y - o.y;
  const fq = g.pointy ? ((SQ3 / 3) * dx - dy / 3) / rad : ((2 / 3) * dx) / rad;
  const fr = g.pointy ? ((2 / 3) * dy) / rad : (-dx / 3 + (SQ3 / 3) * dy) / rad;
  const fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr); const s = Math.round(fs);
  const qd = Math.abs(q - fq), rd = Math.abs(r - fr), sd = Math.abs(s - fs);
  if (qd > rd && qd > sd) q = -r - s; else if (rd > sd) r = -q - s;
  return [q, r];
}
/** A hex's middle. */
export function hexMiddle(g: HexGrid, q: number, r: number): Point {
  const rad = g.size / SQ3, o = hexOrigin(g);
  return g.pointy ? { x: o.x + g.size * (q + r / 2), y: o.y + 1.5 * rad * r } : { x: o.x + 1.5 * rad * q, y: o.y + g.size * (r + q / 2) };
}
/** A hex's six corners round its middle `m`. */
function hexCorners(g: HexGrid, m: Point): Point[] {
  const rad = g.size / SQ3;
  return [0, 1, 2, 3, 4, 5].map((i) => { const a = (Math.PI / 3) * i + (g.pointy ? Math.PI / 6 : 0); return { x: m.x + rad * Math.cos(a), y: m.y + rad * Math.sin(a) }; });
}
function inPoly(poly: readonly Point[], p: Point): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-12) + a.x) c = !c; }
  return c;
}
const hexSets = new Map<string, Set<string>>();
/** The hexes an area (`r` round c) covers, as "q,r". */
export function hexesOf(c: Point, r: number, g: HexGrid): Set<string> {
  const key = `${c.x.toFixed(2)},${c.y.toFixed(2)},${r.toFixed(2)},${g.size},${g.x},${g.y},${g.pointy},${g.rule ?? ''},${g.count ?? ''}`;
  const had = hexSets.get(key); if (had) return had;
  const out = new Set<string>();
  if (g.size > 0 && r > 0) {
    const [q0, r0] = hexAt(g, c);
    const n = Math.ceil(r / g.size) + 2;
    // (as many whole steps as it reaches: an emanation's half a hex for its creature's own hex left over)
    const steps = Math.floor(r / g.size + 0.01);
    for (let dq = -n; dq <= n; dq++) for (let dr = Math.max(-n, -dq - n); dr <= Math.min(n, -dq + n); dr++) {
      const q = q0 + dq, rr = r0 + dr;
      if (g.count === 'steps') { if ((Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2 <= steps) out.add(`${q},${rr}`); continue; }
      const m = hexMiddle(g, q, rr), rule = g.rule ?? 'centre';
      if (rule === 'centre') { if (Math.hypot(m.x - c.x, m.y - c.y) <= r + 1e-6) out.add(`${q},${rr}`); continue; }
      // (half of it, or any of it: spots across the hex)
      const poly = hexCorners(g, m), rad = g.size / SQ3; let got = 0, all = 0;
      for (let u = 0; u < 10; u++) for (let v = 0; v < 10; v++) {
        const p = { x: m.x - rad + (u + 0.5) * rad / 5, y: m.y - rad + (v + 0.5) * rad / 5 };
        if (!inPoly(poly, p)) continue; all++;
        if (Math.hypot(p.x - c.x, p.y - c.y) <= r) got++;
      }
      if (rule === 'any' ? got > 0 : got * 2 >= all) out.add(`${q},${rr}`);
    }
  }
  if (hexSets.size > 64) hexSets.clear();
  hexSets.set(key, out);
  return out;
}
/** The outline of the hexes an area covers (world px, from c): their outer edges, joined. */
export function hexesPoly(c: Point, r: number, g: HexGrid): Point[] {
  const set = hexesOf(c, r, g); if (!set.size) return [];
  const k = (p: Point) => `${Math.round(p.x * 100)},${Math.round(p.y * 100)}`;
  const edges = new Map<string, [Point, Point]>();
  for (const id of set) {
    const [q, rr] = id.split(',').map(Number); const cs = hexCorners(g, hexMiddle(g, q, rr));
    for (let i = 0; i < 6; i++) {
      const a = cs[i], b = cs[(i + 1) % 6], ka = k(a), kb = k(b), key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (edges.has(key)) edges.delete(key); else edges.set(key, [a, b]);
    }
  }
  // (the outer edges, walked round: the longest loop, the area's own edge)
  const from = new Map<string, Point[]>();
  for (const [a, b] of edges.values()) { (from.get(k(a)) ?? from.set(k(a), []).get(k(a))!).push(b); (from.get(k(b)) ?? from.set(k(b), []).get(k(b))!).push(a); }
  const seen = new Set<string>(); let best: Point[] = [];
  for (const [a] of edges.values()) {
    if (seen.has(k(a))) continue;
    const loop: Point[] = []; let prev: Point | null = null, cur = a;
    for (let guard = 0; guard < 10000; guard++) {
      loop.push(cur); seen.add(k(cur));
      const next = (from.get(k(cur)) ?? []).find((p) => !prev || k(p) !== k(prev)); if (!next) break;
      prev = cur; cur = next; if (k(cur) === k(a)) break;
    }
    if (loop.length > best.length) best = loop;
  }
  return best.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
}

/** The outline of an area along the grid (from its middle, world px): its diamond, octagon, squares or hexes; null when it has none. */
export function gridOutline(e: Pick<Effect, 'reach' | 'cellGrid' | 'hexGrid'>, b: Box): Point[] | null {
  if (e.reach === 'hexes' && e.hexGrid) return hexesPoly({ x: b.cx, y: b.cy }, b.w / 2 - hexPad(e), e.hexGrid);
  if (e.reach === 'diamond' || e.reach === 'octagon') return reachPoly(e.reach, b.w / 2);
  if (e.reach === 'cells' && e.cellGrid) return cellsPoly(b.cx, b.cy, b.w / 2, e.cellGrid);
  return null;
}

export function hitEffect(e: Pick<Effect, 'shape'> & ConeIn & { square?: boolean; reach?: Effect['reach']; cellGrid?: CellGrid; hexGrid?: HexGrid }, b: Box, p: Point, pieces?: readonly Box[]): boolean {
  if (e.shape === 'wall' && pieces) return pieces.some((q) => hitEffect({ shape: 'line' }, q, p));
  const dx = p.x - b.cx, dy = p.y - b.cy;
  const c = Math.cos(-b.rot), s = Math.sin(-b.rot);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;            // in the box's own frame
  switch (e.shape) {
    case 'radius':
    case 'emanation': {
      // along the grid: a square, a diamond or an octagon (never turned); else round
      const r = b.w / 2;
      if (e.square) return Math.abs(dx) <= r && Math.abs(dy) <= b.h / 2;
      if (e.reach === 'diamond') return Math.abs(dx) + Math.abs(dy) <= r;
      if (e.reach === 'octagon') { const a = Math.abs(dx), c2 = Math.abs(dy); return Math.max(a, c2) + Math.min(a, c2) / 2 <= r; }
      // the square it's in counts if that square's middle is inside the circle
      if (e.reach === 'cells' && e.cellGrid && e.cellGrid.size > 0) {
        const g = e.cellGrid, s = g.size;
        return covers({ x: b.cx, y: b.cy }, r, g.x + Math.floor((p.x - g.x) / s) * s, g.y + Math.floor((p.y - g.y) / s) * s, g);
      }
      // the hex it's in counts if the area covers that hex
      if (e.reach === 'hexes' && e.hexGrid && e.hexGrid.size > 0) return hexesOf({ x: b.cx, y: b.cy }, r - hexPad(e), e.hexGrid).has(hexAt(e.hexGrid, p).join(','));
      return Math.hypot(dx, dy) <= r;
    }
    case 'cone': {
      if (tilted(e)) { const poly = coneLocal(e, b.w, b.h); let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const q = poly[i], r = poly[j]; if ((q.y > ly) !== (r.y > ly) && lx < ((r.x - q.x) * (ly - q.y)) / (r.y - q.y || 1e-12) + q.x) c = !c; } return c; }
      if (e.coneRound) { const ax = lx + b.w / 2; return Math.hypot(ax, ly) <= b.w && Math.abs(Math.atan2(ly, ax)) <= halfAngle(e.angle); }
      if (lx < -b.w / 2 || lx > b.w / 2) return false;
      const along = (lx + b.w / 2) / b.w;                         // 0 at the point, 1 at the far end
      return Math.abs(ly) <= along * b.h / 2;
    }
    default:
      return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
  }
}

/** How a drawn area can move while it lasts. */
export const MOTIONS: readonly [string, string][] = [['', 'Gentle glow'], ['still', 'Still'], ['breathe', 'Breathing'], ['pulse', 'Pulsing'], ['shimmer', 'Shimmering'], ['flicker', 'Flickering']];
export const MOTION_SPEEDS: readonly [string, string][] = [['slow', 'Slow'], ['', 'Normal'], ['fast', 'Fast']];
/** A motion as kept ("breathe-fast"): its kind, and how long one round of it takes against the usual (slow 1.8, fast 0.5). */
export function motionOf(m: string | undefined): { kind: string; speed: string; time: number } {
  const [kind = '', speed = ''] = String(m ?? '').trim().toLowerCase().split('-');
  const ok = MOTIONS.some(([k]) => k === kind) ? kind : '';
  const sp = speed === 'slow' || speed === 'fast' ? speed : '';
  return { kind: ok, speed: sp, time: sp === 'slow' ? 1.8 : sp === 'fast' ? 0.5 : 1 };
}
/** A kind and a speed as kept; undefined for the usual (gentle, normal). */
export const motionKey = (kind: string, speed: string): string | undefined => (kind || speed ? `${kind || 'glow'}${speed ? '-' + speed : ''}` : undefined);
/**
 * A moving drawn area at time `t` (seconds): how see-through (× its own) and how big (× its size). The canvas
 * painter's; styles.css says the same for the page's.
 */
export function motionAt(m: string | undefined, t: number): { alpha: number; scale: number } {
  const { kind, time } = motionOf(m);
  const w = (period: number, phase = 0) => Math.sin((2 * Math.PI * t) / (period * time) + phase);
  switch (kind) {
    case 'still': return { alpha: 1, scale: 1 };
    case 'breathe': return { alpha: 0.9 + 0.1 * w(3.6), scale: 1 + 0.035 * w(3.6) };
    case 'pulse': return { alpha: 0.4 + 0.6 * (0.5 + 0.5 * w(1.6)), scale: 1 };
    case 'shimmer': return { alpha: 0.84 + 0.16 * ((w(1.1) + w(0.63, 1.3) + w(0.37, 2.1)) / 3), scale: 1 };
    case 'flicker': { const n = (w(0.31) + w(0.17, 0.9) + w(0.11, 2.4)) / 3; return { alpha: 0.72 + 0.28 * Math.max(-1, Math.min(1, n * 1.6)), scale: 1 + 0.008 * w(0.23) }; }
    default: return { alpha: 0.89 + 0.11 * w(2.4), scale: 1 };
  }
}
