// Atlas's own spell areas (its "kept measurements", Atlas 0.15 on): each spell the add-on casts is one of them too,
// so Atlas draws its area (with its Fire, Frost… look), lights it, counts the creatures in it (as far as walls let
// it), saves it with the scene and shows it to online players; the add-on plays its animation over it. Atlas keeps
// an area as a shape and two points (world pixels): a circle round its first point as far as its second; a cone
// from its first point towards its second; a square whose near side has its first point in the middle; a line from
// its first point to its second, as wide as its width. An aura is a circle that follows a token, reaching `aura`
// game units past its space.

import { spellStyle, type Style } from './looks';
import { elementsOf, type Element } from './elements';
import { tilted, type Box, type Effect, type Point, hexPad } from './geometry';

/** Atlas's looks for an area (drawn in its own colour). */
export type AreaLook = 'fire' | 'frost' | 'lightning' | 'mist' | 'radiance' | 'shadow';
export const AREA_LOOKS: readonly AreaLook[] = ['fire', 'frost', 'lightning', 'mist', 'radiance', 'shadow'];
/** The colour Atlas draws each look in (its own swatches): a Frost area is pale blue, whatever the spell's animation's colour. */
export const LOOK_COLOURS: Readonly<Record<AreaLook, string>> = { fire: '#ec7500', frost: '#8ad1f8', lightning: '#086ddd', mist: '#ffffff', radiance: '#e0ac00', shadow: '#7852ee' };
export const LOOK_NAMES: Readonly<Record<AreaLook, string>> = { fire: 'Fire', frost: 'Frost', lightning: 'Lightning', mist: 'Mist', radiance: 'Radiance', shadow: 'Shadow' };

/** A kept measurement as the add-on writes and reads it (Atlas's `KeptMeasure`, what of it matters here). */
export interface AreaShape {
  shape: 'circle' | 'cone' | 'square' | 'line';
  points: Point[];
  /** A line's width, world pixels. */
  width?: number;
  color?: string;
  follows?: string;
  aura?: number;
  /** Grouped with its token (`follows` without `aura`): where the token stood and how it was turned (degrees) when its points were written. */
  anchor?: { x: number; y: number; rotation: number };
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * An effect's area as Atlas keeps it, from where it lies (its box, as the add-on draws it), or null for what has
 * no area of Atlas's (a wall, an effect on a creature, a bolt). `ppf`: world pixels a game unit.
 */
export function areaOf(e: Effect, b: Box, all = false, wall?: { points: Point[]; width: number }, tok?: { x: number; y: number; rot?: number } | null): AreaShape | null {
  // (a spell on a creature, or a bolt at one, has an Atlas area only when asked for all: Atlas Online view, so online
  // players see it too: a circle round the creature, following it; a line from caster to target. So does a wall, as
  // a line along it (a straight one), or a circle round it (a ring))
  if (e.shape === 'wall' && all && wall && wall.points.length >= 2) {
    const color = e.areaColour ?? (e.look && e.look in LOOK_COLOURS ? LOOK_COLOURS[e.look as AreaLook] : e.colour);
    const ps = wall.points;
    const ringish = e.closed || ps.length > 2 && Math.hypot(ps[0].x - ps[ps.length - 1].x, ps[0].y - ps[ps.length - 1].y) < wall.width * 2;
    if (ringish || ps.length > 2) {
      const cx = ps.reduce((a, p) => a + p.x, 0) / ps.length, cy = ps.reduce((a, p) => a + p.y, 0) / ps.length;
      const r = Math.max(...ps.map((p) => Math.hypot(p.x - cx, p.y - cy)));
      if (ringish) return { shape: 'circle', points: [{ x: r1(cx), y: r1(cy) }, { x: r1(cx + r), y: r1(cy) }], color };
    }
    // a straight wall (or the longest stretch of a bent one: its other stretches are areas of their own, wallMore)
    let a = ps[0], z = ps[1], best = 0;
    for (let i = 1; i < ps.length; i++) { const l = Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y); if (l > best) { best = l; a = ps[i - 1]; z = ps[i]; } }
    return { shape: 'line', points: [{ x: r1(a.x), y: r1(a.y) }, { x: r1(z.x), y: r1(z.y) }], width: r1(wall.width), color };
  }
  if (((e.on || e.bolt) && !all) || e.shape === 'wall' || e.outline) return null;
  // the colour you gave the area in Atlas; else its look's own (as Atlas colours a look); else the spell's
  const color = e.areaColour ?? (e.look && e.look in LOOK_COLOURS ? LOOK_COLOURS[e.look as AreaLook] : e.colour);
  const dir = { x: Math.cos(b.rot), y: Math.sin(b.rot) };
  const from = (len: number): Point => ({ x: b.cx - dir.x * len / 2, y: b.cy - dir.y * len / 2 });
  switch (e.shape) {
    case 'radius':
    case 'emanation': {
      // (one along hexes is drawn out to its outer hexes' corners: its circle is its reach)
      const r = b.w / 2 - hexPad(e);
      if (!(r > 0)) return null;
      // along the grid (the grid-areas setting): Atlas's square for a square, its square turned a quarter for a
      // diamond, each grouped with its creature when round one (it moves with them); Atlas has no octagon, so an
      // octagon's area is its circle (Combat+ counts who's in it); the squares inside a circle are Atlas's circle,
      // which Atlas counts by the same area rule
      const grouped = e.token && tok ? { follows: e.token, anchor: { x: r1(tok.x), y: r1(tok.y), rotation: r1(((tok.rot ?? 0) * 180) / Math.PI) } } : {};
      if (e.reach === 'diamond') {
        const side = r * Math.SQRT2, d = { x: Math.SQRT1_2, y: Math.SQRT1_2 };
        return { shape: 'square', points: [{ x: r1(b.cx - d.x * side / 2), y: r1(b.cy - d.y * side / 2) }, { x: r1(b.cx + d.x * side / 2), y: r1(b.cy + d.y * side / 2) }], color, ...grouped };
      }
      if (e.square && e.token && tok) return { shape: 'square', points: [{ x: r1(b.cx - r), y: r1(b.cy) }, { x: r1(b.cx + r), y: r1(b.cy) }], color, ...grouped };
      // a square one not round a creature: Atlas's square
      if (e.square && !e.token) return { shape: 'square', points: [{ x: r1(b.cx - r), y: r1(b.cy) }, { x: r1(b.cx + r), y: r1(b.cy) }], color };
      const pts = [{ x: r1(b.cx), y: r1(b.cy) }, { x: r1(b.cx + r), y: r1(b.cy) }];
      // round a creature it follows: an aura (it follows them in Atlas too)
      if (e.shape === 'emanation' && e.token) return { shape: 'circle', points: pts, color, follows: e.token, aura: Math.max(0, e.size) };
      return { shape: 'circle', points: pts, color };
    }
    case 'cube': {
      const o = from(b.w);
      return { shape: 'square', points: [{ x: r1(o.x), y: r1(o.y) }, { x: r1(o.x + dir.x * b.w), y: r1(o.y + dir.y * b.w) }], color };
    }
    case 'cone': {
      // aimed down from above (Atlas draws its areas flat): Atlas's nearest, a circle, or a long oval's band
      if (tilted(e)) {
        if (b.w <= b.h * 1.3 && b.h <= b.w * 1.3) { const r = Math.max(b.w, b.h) / 2; return { shape: 'circle', points: [{ x: r1(b.cx), y: r1(b.cy) }, { x: r1(b.cx + r), y: r1(b.cy) }], color }; }
        const long = b.w >= b.h, d = long ? dir : { x: -dir.y, y: dir.x }, len = long ? b.w : b.h, wid = long ? b.h : b.w;
        return { shape: 'line', points: [{ x: r1(b.cx - d.x * len / 2), y: r1(b.cy - d.y * len / 2) }, { x: r1(b.cx + d.x * len / 2), y: r1(b.cy + d.y * len / 2) }], width: r1(wid), color };
      }
      const o = from(b.w);
      return { shape: 'cone', points: [{ x: r1(o.x), y: r1(o.y) }, { x: r1(o.x + dir.x * b.w), y: r1(o.y + dir.y * b.w) }], color };
    }
    case 'line': {
      const o = from(b.w);
      return { shape: 'line', points: [{ x: r1(o.x), y: r1(o.y) }, { x: r1(o.x + dir.x * b.w), y: r1(o.y + dir.y * b.w) }], width: r1(b.h), color };
    }
    default: return null;
  }
}

/** What of an area is compared: its shape, where it lies, its size and colour, whom it follows. */
export function areaKey(a: AreaShape | Record<string, unknown> | null | undefined): string {
  if (!a) return '';
  const pts = Array.isArray(a.points) ? (a.points as Point[]).map((p) => [Math.round(p.x), Math.round(p.y)]) : [];
  return JSON.stringify([a.shape, a.follows ? null : pts, a.follows ? null : Math.round(Number(a.width) || 0), String(a.color ?? '').toLowerCase(), a.follows ?? null, a.follows ? Number(a.aura) || 0 : null]);
}

/**
 * A bent wall's other stretches (all but its longest, which is its own area, areaOf), each a line of Atlas's: an
 * Atlas line is straight, so a wall drawn with corners is as many lines as it has stretches. None for a straight
 * wall or a ring.
 */
export function wallMore(e: Effect, wall: { points: Point[]; width: number }): AreaShape[] {
  const ps = wall.points;
  if (e.shape !== 'wall' || ps.length < 3) return [];
  const main = areaOf(e, { x: 0, y: 0, w: 0, h: 0 } as unknown as Box, true, wall);
  if (!main || main.shape !== 'line') return [];
  const out: AreaShape[] = []; let skipped = false;
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1], z = ps[i];
    if (!(Math.hypot(z.x - a.x, z.y - a.y) > 0)) continue;
    const line: AreaShape = { shape: 'line', points: [{ x: r1(a.x), y: r1(a.y) }, { x: r1(z.x), y: r1(z.y) }], width: main.width, color: main.color };
    if (!skipped && areaKey(line) === areaKey(main)) { skipped = true; continue; }
    out.push(line);
  }
  return out;
}

/**
 * An effect brought to an area changed in Atlas (dragged by its handles, resized, recoloured): its shape, place,
 * size and colour as the area now is (game units; `ppf` world pixels a unit, `cell` a square's). What doesn't
 * change: its animation, its light, its conditions. Null where Atlas's area is of no shape the effect can take.
 */
export function effectFromArea(e: Effect, a: AreaShape, ppf: number, cell: number): Effect | null {
  const [o, end] = a.points;
  if (!o || !end || !(ppf > 0)) return null;
  const dx = end.x - o.x, dy = end.y - o.y, len = Math.hypot(dx, dy);
  // a colour other than its look's own: given in Atlas, kept for its area (the animation keeps its own)
  const given = typeof a.color === 'string' && /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : undefined;
  const own = e.look && e.look in LOOK_COLOURS ? LOOK_COLOURS[e.look as AreaLook] : e.colour;
  const areaColour = given && given.toLowerCase() !== own.toLowerCase() ? given : undefined;
  const { token: _t, offset: _o, turn: _u, dir: _d, areaColour: _c, ...rest } = e; void _t; void _o; void _u; void _d; void _c;
  const base: Effect = { ...rest, ...(areaColour ? { areaColour } : {}) };
  // (a square or diamond grouped with its creature: as it was, round them; its size is the spell's)
  if (a.follows && a.aura === undefined && (e.square || e.reach)) { const { areaColour: _c3, ...keep } = e; void _c3; return { ...keep, ...(areaColour ? { areaColour } : {}), token: a.follows }; }
  if (a.follows) { const { areaColour: _c2, ...keep } = e; void _c2; return { ...keep, ...(areaColour ? { areaColour } : {}), shape: 'emanation', token: a.follows, size: Math.max(0, Number(a.aura) || 0) }; }
  if (!(len > 0)) return null;
  const dir = Math.atan2(dy, dx);
  switch (a.shape) {
    case 'circle':
      // an emanation not round a creature reaches half a square past its middle (as the add-on draws one)
      return e.shape === 'emanation' ? { ...base, shape: 'emanation', at: { x: o.x, y: o.y }, size: Math.max(0, (len - cell / 2) / ppf) } : { ...base, shape: 'radius', at: { x: o.x, y: o.y }, size: len / ppf };
    case 'square':
      // a sphere or emanation along the grid, moved or resized in Atlas: still that, its middle and reach from its square
      if ((e.square || e.reach === 'diamond') && (e.shape === 'radius' || e.shape === 'emanation')) {
        const half = e.reach === 'diamond' ? len / Math.SQRT2 : len / 2;
        return { ...base, at: { x: o.x + dx / 2, y: o.y + dy / 2 }, size: Math.max(0, (e.shape === 'emanation' ? half - cell / 2 : half) / ppf) };
      }
      return { ...base, shape: 'cube', at: { x: o.x + dx / 2, y: o.y + dy / 2 }, size: len / ppf, spin: dir };
    case 'cone':
      return { ...base, shape: 'cone', at: { x: o.x, y: o.y }, dir, size: len / ppf };
    case 'line':
      return { ...base, shape: 'line', at: { x: o.x, y: o.y }, dir, size: len / ppf, ...(Number(a.width) > 0 ? { width: Number(a.width) / ppf } : {}) };
    default: return null;
  }
}

/**
 * The look a spell's area takes in Atlas, from its name, its damage and its text: fire, cold (frost), lightning,
 * radiant (radiance), necrotic and magical darkness (shadow), fog, mist and clouds (mist). Null: none (the plain
 * wash).
 */
/** Each drawn look's nearest of Atlas's looks (none where Atlas has nothing like it). */
const ATLAS_LOOK: Partial<Record<Style, AreaLook>> = { fire: 'fire', cold: 'frost', lightning: 'lightning', poison: 'mist', mist: 'mist', radiant: 'radiance', healing: 'radiance', necrotic: 'shadow', eldritch: 'shadow', dark: 'shadow' };

export function lookOf(spell: { name?: string; descFull?: string; damageInflict?: unknown } | null | undefined): AreaLook | null {
  if (!spell) return null;
  const name = String(spell.name ?? '');
  const text = String(spell.descFull ?? '');
  // an SRD spell: its own look's (Web: none, though fire burns it; Fire Shield: fire, not the frost of its other choice)
  const srd = spellStyle(name);
  if (srd) return ATLAS_LOOK[srd] ?? null;
  // what it's made of (its kinds of damage, as its game system writes them): the first with a look
  const LOOKS: Partial<Record<Element, AreaLook>> = { fire: 'fire', cold: 'frost', lightning: 'lightning', radiant: 'radiance', necrotic: 'shadow' };
  // (a spell list's own "damageInflict", where it has one: surer than its text)
  const given = (Array.isArray(spell.damageInflict) ? spell.damageInflict.map((d) => String(d ?? '')) : String(spell.damageInflict ?? '').split(/[^\p{L}]+/u)).filter(Boolean).map((d) => `${d} damage`).join(', ');
  if (/darkness/i.test(name) || /magical darkness/i.test(text)) return 'shadow';
  if (/\b(fog|mist|cloud|smoke|steam)\b/i.test(name)) return 'mist';
  // a creature's gas or spores (a poison or sleep breath, a stench): a mist; its light (Illumination): radiance
  if (/\b(?:poison|noxious|toxic|sleep|slowing|weakening|paraly[sz]ing|repulsion|euphoria|stench|fetid|spores?|miasma|vapou?rs?|gas|dust)\b/i.test(name)) return 'mist';
  if (/\billuminat|\bradiance\b|\bluminous\b/i.test(name)) return 'radiance';
  // (its text's elements only where it does damage: a Harpy's song, luring creatures into fire, is no fire)
  for (const e of [...(given ? elementsOf('', given) : []), ...(/\bdamage\b/i.test(text) ? elementsOf(name, text) : elementsOf(name, ''))]) { const l = LOOKS[e]; if (l) return l; }
  return null;
}

/** Whether an area of Atlas's can give this light: any light; a darkness only round a point (a circle, an aura). */
export const areaCarries = (a: AreaShape | null, darkness: boolean): boolean => !!a && (!darkness || a.shape === 'circle');

/**
 * The light Atlas gives an area of this look (as its Measure tool does on a lit scene): Fire and Lightning flicker,
 * Radiance shines steady, Shadow round a point is a magical darkness; Frost, Mist and none give none. Sized by the
 * area as Atlas sizes it (game units: `ppf` world pixels a unit, `cell` a square's pixels).
 */
export function atlasLightOf(a: AreaShape, look: string | undefined, ppf: number, cell: number, color: string): Record<string, unknown> | null {
  const [o, e] = a.points;
  if (!o || !e || !(ppf > 0) || !look) return null;
  const len = Math.hypot(e.x - o.x, e.y - o.y);
  const units = (w: number): number => Math.round((w / ppf) * 10) / 10;
  let bright: number, dim: number;
  if (a.shape === 'circle' || a.shape === 'cone') { bright = units(len); dim = units(2 * len); } else {
    const across = a.shape === 'line' ? Math.min(a.width ?? cell, len) : len;
    const d = Math.max(cell, across / 2);
    bright = units(d / 2); dim = units(d);
  }
  if (look === 'shadow') return a.shape === 'circle' ? { bright: 0, dim: bright, color, intensity: 1, animation: 'none', darkness: true } : null;
  if (look === 'fire' || look === 'lightning') return { bright, dim, color, intensity: 1, animation: 'torch' };
  if (look === 'radiance') return { bright, dim, color, intensity: 1, animation: 'none' };
  return null;
}

/** Atlas's Measure tool's shape for a spell's area (null: one it hasn't: a wall, an effect on a creature, a bolt). */
export function toolShapeOf(area: { shape: string; target?: string }): 'circle' | 'cone' | 'square' | 'line' | null {
  if (area.target) return null;
  return area.shape === 'radius' || area.shape === 'emanation' ? 'circle' : area.shape === 'cone' ? 'cone' : area.shape === 'cube' ? 'square' : area.shape === 'line' ? 'line' : null;
}
