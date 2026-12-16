// A spell's effect defaults, kept in the properties of the spell's own note: the notes your chosen Bases show
// (your compendium's spell pages, as Atlas's loot bases use item notes), or a note the add-on makes for an effect
// of your own. Every property is named "effect-…", so none of them clashes with what your spell pages already
// hold. Notes stored by older versions (plain "area", "size"… and a "spell-effect" tag) are still read.
import type { More, Summons } from './more';
import { drawnFromProp, drawnToProp, type DrawnChoice } from './drawn';
import type { RollSpec, Ability } from './rolls';
import { square, fromFeet, currentRules, type Area, type Shape, type WallBlocks } from './areas';
import type { EffectLight } from './lights';

export const STORAGE_TAG = 'spell-effect';
export const SHAPES: readonly Shape[] = ['radius', 'emanation', 'cone', 'cube', 'line', 'wall'];
const BLOCKS: readonly WallBlocks[] = ['none', 'sight', 'movement', 'solid'];
/** The add-on's properties, without their "effect-" prefix. */
const KEYS = ['area', 'size', 'width', 'angle', 'origin', 'lasting', 'attach', 'animation', 'colour', 'colour-outer', 'motion', 'push', 'count', 'chain', 'chain-range', 'summon', 'terrain', 'terrain-air', 'opacity', 'target', 'ring', 'round', 'walls', 'light', 'bright', 'dim', 'light-colour', 'menu', 'range', 'conditions', 'unit', 'teleport', 'look', 'draw', 'area-light', 'walls', 'players', 'tool', 'drawn', 'summons', 'along', 'along-within', 'roll'] as const;
type Key = (typeof KEYS)[number];
export const prop = (k: Key): string => 'effect-' + k;

/** A stored spell: its note and its defaults. */
export interface StoredSpell {
  path: string;
  name: string;
  area: Area;
  /** The animation (a vault path), or none: drawn in `colour`. */
  file?: string;
  colour?: string;
  /** Drawn: the colour at its edge, and how see-through. */
  colour2?: string;
  /** How its drawn shape moves while it lasts ("breathe", "pulse-fast"…). */
  motion?: string;
  /** What else it does: pushes, how many, a chain, a thing it makes, difficult terrain. */
  more?: More;
  alpha?: number;
  /** Card art (a vault path): the note's "effect-image", or its own "image". */
  image?: string;
  /** Follows its caster's token (cones, lines, auras: a beholder's eye). */
  attach?: boolean;
  /** The light it gives off or the darkness it spreads; null: none (said so); missing: not said. */
  light?: EffectLight | null;
  /** In ✨'s menu, to cast in one click. */
  menu?: boolean;
  /** How far from its caster it can be cast (game units). */
  range?: number;
  /** The conditions it gives the creatures inside it (names); missing: not said (read from its text). */
  conditions?: string[];
  /** How far it teleports its caster (game units); 0: it doesn't; missing: not said (read from its text). */
  teleport?: number;
  /** Atlas's look for its area ('' none); missing: not said (from its damage or name). */
  look?: string;
  /** Combat+'s own look as chosen (what it's made of, its forms); missing: Combat+'s pick. */
  drawn?: DrawnChoice;
  /** Its rolls as set in its window: null none; missing: read from its text. */
  roll?: RollSpec | null;
  /** Its Atlas area's other choices (how it's drawn, its light, walls, players, Atlas's tool). */
  atlas?: { draw?: 'area' | 'animation'; areaLight?: 'atlas' | 'none'; throughWalls?: boolean; hidden?: boolean; tool?: boolean };
}

/** The game's units now, as a saved spell's sizes are written in ("5 feet": a square's size and its unit). */
export const unitNow = (): string => { const r = currentRules(); return `${r.perSquare} ${r.unit}`; };
/**
 * What a size saved in `saved` units ("5 feet") is worth in the game's units now (another game system: "1.5
 * meters" to a square): the same number of squares. 1 when they're the same, or the note doesn't say.
 */
export function unitFactor(saved: unknown): number {
  const m = /^\s*([\d.]+)\s+(\w+)\s*$/.exec(typeof saved === 'string' ? saved : '');
  const per = m ? Number(m[1]) : NaN;
  const r = currentRules();
  if (!m || !(per > 0) || (per === r.perSquare && m[2] === r.unit)) return 1;
  return r.perSquare / per;
}
const scaled = (v: number, k: number): number => (k === 1 ? v : Math.round(v * k * 100) / 100);
/** A saved spell's Atlas area choices (only what's said: the rest as Atlas does it). */
function atlasFrom(fm: Record<string, unknown>): { atlas?: NonNullable<StoredSpell['atlas']> } {
  const g = (k: Key) => fm[prop(k)];
  const draw = String(g('draw') ?? '').toLowerCase(), light = String(g('area-light') ?? '').toLowerCase();
  const no = (v: unknown) => v === false || /^(false|no|off)$/i.test(String(v ?? ''));
  const out: NonNullable<StoredSpell['atlas']> = {
    ...(draw === 'area' || draw === 'animation' ? { draw } : {}),
    ...(light === 'atlas' || light === 'none' ? { areaLight: light } : {}),
    ...(no(g('walls')) ? { throughWalls: true } : {}),
    ...(no(g('players')) ? { hidden: true } : {}),
    ...(/^atlas$/i.test(String(g('tool') ?? '')) ? { tool: true } : {}),
  };
  return Object.keys(out).length ? { atlas: out } : {};
}

/** A list property: a YAML list, or names separated by commas. */
const listOf = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined);

const yes = (v: unknown) => v === true || v === 'true' || v === 'yes' || v === 1;
const numOf = (v: unknown, d: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
/** A property that links a file: "[[Darkness_01_Black.webm]]", "![[card.png]]", or a plain path. */
export const linkOf = (v: unknown): string => {
  const s = Array.isArray(v) ? String(v[0] ?? '') : typeof v === 'string' ? v : '';
  const m = /!?\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/.exec(s);
  return (m ? m[1] : s).trim();
};

type FM = Record<string, unknown> | null | undefined;
const hasTag = (fm: FM) => { const t = fm?.['tags']; return (Array.isArray(t) ? t : typeof t === 'string' ? [t] : []).some((x) => String(x).replace(/^#/, '').toLowerCase() === STORAGE_TAG); };
/** A note stored by an older version: plain property names. */
const isLegacy = (fm: FM): boolean => !!fm && fm[prop('area')] === undefined && ((fm['area'] !== undefined && SHAPES.includes(String(fm['area']).toLowerCase() as Shape)) || hasTag(fm));
/** One of the add-on's properties ("effect-size", or "size" in an older note). */
function get(fm: Record<string, unknown>, k: Key): unknown {
  // (left blank, as in a note made from a template: not said, so read from the spell's text)
  const v = fm[prop(k)];
  if (v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length && k !== 'conditions')) return undefined;
  if (v !== undefined) return v;
  if (!isLegacy(fm)) return undefined;
  return k === 'walls' ? fm['blocks'] : k === 'colour' ? fm['colour'] ?? fm['color'] : k === 'light-colour' ? fm['light-colour'] ?? fm['light-color'] : fm[k];
}

/** Whether a note holds effect defaults. */
export function isStored(fm: FM): boolean {
  if (!fm) return false;
  if (SHAPES.includes(String(fm[prop('area')] ?? '').toLowerCase() as Shape)) return true;
  return isLegacy(fm);
}

/**
 * A stored spell from its note. `resolve` turns a property's link into a vault path (Obsidian finds the file
 * the way a link in the note would).
 */
export function storedFrom(path: string, fm: Record<string, unknown>, resolve: (link: string) => string | null): StoredSpell {
  const name = (typeof fm['name'] === 'string' && fm['name'].trim()) || path.split('/').pop()!.replace(/\.md$/i, '');
  // saved in another game system's units: the same squares in this one's
  const k = unitFactor(get(fm, 'unit'));
  const a = String(get(fm, 'area') ?? '').toLowerCase();
  const shape = (SHAPES.includes(a as Shape) ? a : 'radius') as Shape;
  const origin = String(get(fm, 'origin') ?? '').toLowerCase();
  const blocks = String(get(fm, 'walls') ?? '').toLowerCase() as WallBlocks;
  const tg = String(get(fm, 'target') ?? '').toLowerCase();
  const target = (tg === 'on' || tg === 'self') && shape === 'emanation' ? 'on' as const : tg === 'bolt' && shape === 'line' ? 'bolt' as const : undefined;
  const area: Area = {
    shape,
    size: target === 'on' && Number(get(fm, 'size')) >= 0 ? scaled(Number(get(fm, 'size')) || 0, k) : scaled(numOf(get(fm, 'size'), fromFeet(shape === 'line' || shape === 'wall' ? 30 : 15) / k), k),
    ...(target ? { target } : {}),
    ...(tg === 'self' && target === 'on' ? { self: true } : {}),
    ...(shape === 'line' ? { width: scaled(numOf(get(fm, 'width'), square() / k), k) } : shape === 'wall' ? { width: scaled(numOf(get(fm, 'width'), fromFeet(1) / k), k) } : {}),
    ...(shape === 'cone' && Number(get(fm, 'angle')) > 0 ? { angle: Number(get(fm, 'angle')) } : {}),
    ...(shape === 'wall' && Number(get(fm, 'ring')) > 0 ? { ring: scaled(Number(get(fm, 'ring')), k) } : {}),
    ...(shape === 'wall' && yes(get(fm, 'round')) ? { round: true } : {}),
    ...(shape === 'wall' && BLOCKS.includes(blocks) ? { blocks } : {}),
    from: shape === 'cone' || shape === 'line' || shape === 'emanation' ? 'caster' : shape === 'wall' ? 'point' : origin === 'caster' || origin === 'self' ? 'caster' : 'point',
    lasting: yes(get(fm, 'lasting')),
  };
  const anim = linkOf(get(fm, 'animation'));
  const img = linkOf(fm['effect-image'] ?? fm['image']);
  const file = anim ? resolve(anim) ?? undefined : undefined;
  const image = img ? resolve(img) ?? undefined : undefined;
  const lm = String(get(fm, 'light') ?? '').toLowerCase().trim();
  const feet = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? scaled(n, k) : 0; };
  const lcv = get(fm, 'light-colour'); const lc = typeof lcv === 'string' ? lcv : '';
  const light: EffectLight | null | undefined =
    lm === 'darkness' ? { mode: 'darkness', bright: 0, dim: area.size } :
    lm === 'light' || lm === 'bright' || lm === 'dim' ? { mode: 'light', bright: feet(get(fm, 'bright')), dim: Math.max(feet(get(fm, 'dim')), feet(get(fm, 'bright'))) || area.size, ...(lc ? { colour: lc } : {}) } :
    lm === 'none' || lm === 'no' || lm === 'false' ? null : undefined;
  const col = get(fm, 'colour'), col2 = get(fm, 'colour-outer'), op = Number(fm[prop('opacity')]);
  const mo = get(fm, 'motion');
  const more: More = {};
  const n = (key: 'push' | 'count' | 'chain' | 'chain-range'): number => { const v = Number(get(fm, key)); return Number.isFinite(v) ? v : 0; };
  if (n('push')) more.push = scaled(Math.abs(n('push')), k) * Math.sign(n('push'));
  if (n('count') > 1) more.count = Math.round(n('count'));
  if (n('chain') > 0) { more.chain = Math.round(n('chain')); more.chainRange = scaled(n('chain-range') || 30, k); }
  if (yes(get(fm, 'summon'))) more.summon = true;
  if (n2(get(fm, 'along')) > 0) { more.along = Math.min(8, Math.round(n2(get(fm, 'along')))); if (n2(get(fm, 'along-within')) > 0) more.alongWithin = scaled(n2(get(fm, 'along-within')), k); }
  { const sm = summonsFrom(get(fm, 'summons')); if (sm) more.summons = sm; }
  { const tc = Number(get(fm, 'terrain')); if (tc > 2) more.terrain = tc; else if (yes(get(fm, 'terrain')) || tc === 2) more.terrain = true; if (more.terrain && yes(get(fm, 'terrain-air'))) more.terrainAir = true; }
  // (a note that says nothing of them: read from the spell's text instead; one that says "no": none)
  const said = (['push', 'count', 'chain', 'summon', 'summons', 'terrain'] as const).some((key) => get(fm, key) !== undefined);
  return { path, name, area, ...(said ? { more } : {}), ...(typeof mo === 'string' && mo.trim() ? { motion: mo.trim().toLowerCase() } : {}), ...(file ? { file } : {}), ...(typeof col === 'string' ? { colour: col } : {}), ...(typeof col2 === 'string' ? { colour2: col2 } : {}), ...(op > 0 && op < 1 ? { alpha: op } : op > 1 && op < 100 ? { alpha: op / 100 } : {}), ...(image ? { image } : {}), ...(yes(get(fm, 'attach')) ? { attach: true } : {}), ...(light !== undefined ? { light } : {}), ...(yes(fm[prop('menu')]) ? { menu: true } : {}), ...(Number(get(fm, 'range')) > 0 ? { range: scaled(Number(get(fm, 'range')), k) } : {}), ...(listOf(get(fm, 'conditions')) ? { conditions: listOf(get(fm, 'conditions'))! } : {}), ...(get(fm, 'teleport') !== undefined && Number.isFinite(Number(get(fm, 'teleport'))) ? { teleport: scaled(Math.max(0, Number(get(fm, 'teleport'))), k) } : {}), ...(typeof get(fm, 'look') === 'string' ? { look: String(get(fm, 'look')).trim().toLowerCase() === 'none' ? '' : String(get(fm, 'look')).trim().toLowerCase() } : {}), ...(drawnFromProp(get(fm, 'drawn')) ? { drawn: drawnFromProp(get(fm, 'drawn'))! } : {}), ...rollFrom(get(fm, 'roll')), ...atlasFrom(fm) };
}

/** Writes a spell's defaults into a note's properties (keeps everything else in them; an older note's plain ones are moved over). */
export function writeDefaults(fm: Record<string, unknown>, s: { area: Area; file?: string | undefined; colour?: string | undefined; colour2?: string | undefined; motion?: string | undefined; more?: More | undefined; alpha?: number | undefined; attach?: boolean | undefined; light?: EffectLight | null | undefined; menu?: boolean | undefined; range?: number | undefined; conditions?: string[] | undefined; teleport?: number | undefined; look?: string | undefined; atlas?: StoredSpell['atlas'] | undefined; drawn?: DrawnChoice | undefined; roll?: RollSpec | null | undefined }): void {
  if (isLegacy(fm)) {
    for (const k of [...KEYS, 'blocks', 'color', 'light-color']) delete fm[k];
    if (Array.isArray(fm['tags'])) { fm['tags'] = (fm['tags'] as unknown[]).filter((t) => String(t).replace(/^#/, '').toLowerCase() !== STORAGE_TAG); if (!(fm['tags'] as unknown[]).length) delete fm['tags']; }
    else if (hasTag(fm)) delete fm['tags'];
  }
  const set = (k: Key, v: unknown) => { if (v === undefined) delete fm[prop(k)]; else fm[prop(k)] = v; };
  const a = s.area;
  set('area', a.shape);
  set('size', a.size);
  set('width', a.shape === 'line' ? a.width ?? square() : a.shape === 'wall' ? a.width ?? fromFeet(1) : undefined);
  set('angle', a.shape === 'cone' && a.angle ? a.angle : undefined);
  set('origin', a.shape === 'radius' || a.shape === 'cube' ? (a.from === 'caster' ? 'caster' : 'point') : undefined);
  set('ring', a.shape === 'wall' && a.ring ? a.ring : undefined);
  set('round', a.shape === 'wall' && a.round ? true : undefined);
  set('walls', a.shape === 'wall' ? a.blocks ?? 'none' : undefined);
  set('target', a.target === 'on' && a.self ? 'self' : a.target);
  set('lasting', a.lasting);
  set('animation', s.file ? `[[${s.file}]]` : undefined);
  set('colour', s.colour);
  set('colour-outer', s.colour2);
  set('motion', s.motion || undefined);
  if (s.more) {
    // (each one said, so that what its text says isn't read back in over a choice to turn it off)
    set('push', s.more.push ?? 0); set('count', s.more.count ?? 1); set('chain', s.more.chain ?? 0);
    set('chain-range', s.more.chain ? s.more.chainRange : undefined); set('summon', !!s.more.summon); set('terrain', typeof s.more.terrain === 'number' && s.more.terrain > 2 ? s.more.terrain : !!s.more.terrain); set('terrain-air', s.more.terrain && s.more.terrainAir ? true : undefined);
  }
  set('opacity', s.alpha !== undefined && s.alpha < 1 ? s.alpha : undefined);
  set('attach', s.attach ? true : undefined);
  set('light', !s.light ? 'none' : s.light.mode === 'darkness' ? 'darkness' : 'light');
  set('bright', s.light?.mode === 'light' ? s.light.bright : undefined);
  set('dim', s.light?.mode === 'light' ? s.light.dim : undefined);
  set('light-colour', s.light?.mode === 'light' && s.light.colour ? s.light.colour : undefined);
  set('menu', s.menu ? true : undefined);
  set('range', s.range && s.range > 0 ? s.range : undefined);
  set('conditions', s.conditions ? [...s.conditions] : undefined);
  set('teleport', s.teleport !== undefined ? s.teleport : undefined);
  set('look', s.look !== undefined ? (s.look || 'none') : undefined);
  set('drawn', drawnToProp(s.drawn));
  set('summons', s.more?.summons ? summonsTo(s.more.summons) : undefined);
  set('along', s.more?.along ? s.more.along : undefined);
  set('along-within', s.more?.along && s.more.alongWithin ? s.more.alongWithin : undefined);
  set('roll', s.roll === null ? 'none' : s.roll ? rollTo(s.roll) : undefined);
  const ac = s.atlas ?? {};
  set('draw', ac.draw); set('area-light', ac.areaLight); set('walls', ac.throughWalls ? false : undefined); set('players', ac.hidden ? false : undefined); set('tool', ac.tool ? 'atlas' : undefined);
  // the units its sizes are in (read again in another game system's units)
  set('unit', unitNow());
}

/** Takes a spell's saved settings off its note (everything else in it stays): it is cast from its text again. */
export function clearDefaults(fm: Record<string, unknown>): void {
  // an older note's plain properties go too (writing moves them over; then they are taken off)
  if (isLegacy(fm)) writeDefaults(fm, { area: { shape: 'radius', size: 1, from: 'point', lasting: false } });
  for (const k of KEYS) delete fm[prop(k)];
}

/** A file name for a spell's note. */
export const noteName = (name: string): string => name.replace(/[\\/:*?"<>|#^[\]]/g, '').trim() || 'Spell';

/** A Base that shows the folder's spells and their defaults as a table. */
export function baseFile(folder: string): string {
  return `filters:
  and:
    - file.inFolder("${folder.replace(/"/g, '\\"')}")
    - file.ext == "md"
views:
  - type: table
    name: Spells
    order:
      - file.name
${KEYS.map((k) => `      - ${prop(k)}`).join('\n')}
`;
}

/** Creatures a saved spell summons, as a note's property: "creatures: [Bestial Spirit]", or "type: fiend, also: demon, cr: 5, per-level: 1". */
function summonsTo(sm: Summons): Record<string, unknown> {
  return { ...summonsToBase(sm), ...upcastTo(sm) };
}
/** A summoning's choices and its higher slot levels, as properties ("choices: [2 of 1, 4 of 1/2]", "times: [5: 2]"). */
function upcastTo(sm: Summons): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  if (sm.options?.length) o['choices'] = sm.options.map((x) => ({ count: x.count, cr: x.cr }));
  if (sm.times?.length) o['times'] = sm.times.map(([lv, k]) => [lv, k]);
  if (sm.countPer) o['count-per-level'] = sm.countPer;
  if (sm.countAt?.length) o['count-at'] = sm.countAt.map(([lv, k]) => [lv, k]);
  if (sm.crAt?.length) o['cr-at'] = sm.crAt.map(([lv, k]) => [lv, k]);
  if (sm.level && sm.names) o['level'] = sm.level;
  if ((sm.count ?? 1) > 1 && sm.names) o['count'] = sm.count;
  return o;
}
function upcastFrom(o: Record<string, unknown>): Partial<Summons> {
  const out: Partial<Summons> = {};
  const pairs = (v: unknown): [number, number][] => Array.isArray(v) ? v.filter((x): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every((y) => Number.isFinite(Number(y)))).map(([a, b]) => [Number(a), Number(b)]) : [];
  if (Array.isArray(o['choices'])) { const c = (o['choices'] as unknown[]).map((x) => x && typeof x === 'object' ? { count: Number((x as Record<string, unknown>)['count']), cr: Number((x as Record<string, unknown>)['cr']) } : null).filter((x): x is { count: number; cr: number } => !!x && x.count > 0 && Number.isFinite(x.cr)); if (c.length) out.options = c; }
  const t = pairs(o['times']); if (t.length) out.times = t;
  const cp = Number(o['count-per-level']); if (Number.isFinite(cp) && cp > 0) out.countPer = cp;
  const ca = pairs(o['count-at']); if (ca.length) out.countAt = ca;
  const cr = pairs(o['cr-at']); if (cr.length) out.crAt = cr;
  return out;
}
function summonsToBase(sm: Summons): Record<string, unknown> {
  if (sm.names) return { creatures: [...sm.names], ...(sm.type ? { type: sm.type } : {}), ...(sm.cr !== undefined ? { cr: sm.cr } : {}), ...(sm.init ? { initiative: sm.init } : {}), ...(sm.pact ? { familiar: true } : {}) };
  const o: Record<string, unknown> = {};
  if (sm.type) o['type'] = sm.type;
  if (sm.tag) o['also'] = sm.tag;
  if (sm.cr !== undefined) o['cr'] = sm.cr;
  if (sm.perLevel) o['per-level'] = sm.perLevel;
  if (sm.level) o['level'] = sm.level;
  if ((sm.count ?? 1) > 1) o['count'] = sm.count;
  if (sm.init) o['initiative'] = sm.init;
  if (sm.pact) o['familiar'] = true;
  if (sm.pf) o['game'] = 'pf2e';
  return o;
}
function summonsFrom(v: unknown): Summons | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const n = (x: unknown): number | undefined => { const k = Number(x); return x !== undefined && x !== null && x !== '' && Number.isFinite(k) && k >= 0 ? k : undefined; };
  const iv = o['initiative'];
  const init: Pick<Summons, 'init'> = iv === 'after' ? { init: 'after' } : iv === 'own' ? { init: 'own' } : {};
  const pact: Pick<Summons, 'pact'> = o['familiar'] === true ? { pact: true } : {};
  if (Array.isArray(o['creatures'])) {
    const ty = typeof o['type'] === 'string' && o['type'].trim() ? { type: o['type'].trim().toLowerCase() } : {};
    const cr0 = n(o['cr']);
    const lv0 = n(o['level']), c0 = n(o['count']);
    return { names: (o['creatures'] as unknown[]).map((x) => String(x).trim()).filter(Boolean), ...ty, ...(cr0 !== undefined ? { cr: cr0 } : {}), ...(lv0 ? { level: lv0 } : {}), ...(c0 && c0 > 1 ? { count: Math.min(30, Math.round(c0)) } : {}), ...init, ...pact, ...upcastFrom(o) };
  }
  const sm: Summons = { ...pact };
  if (typeof o['type'] === 'string' && o['type'].trim()) sm.type = o['type'].trim().toLowerCase();
  if (typeof o['also'] === 'string' && o['also'].trim()) sm.tag = o['also'].trim().toLowerCase();
  const cr = n(o['cr']); if (cr !== undefined) sm.cr = cr;
  const pl = n(o['per-level']); if (pl) sm.perLevel = pl;
  const lv = n(o['level']); if (lv) sm.level = lv;
  const c = n(o['count']); if (c && c > 1) sm.count = Math.min(12, Math.round(c));
  if (o['game'] === 'pf2e') sm.pf = true;
  Object.assign(sm, init, upcastFrom(o));
  return Object.keys(sm).length ? sm : undefined;
}

const n2 = (v: unknown): number => { const k = Number(v); return Number.isFinite(k) ? k : 0; };

const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const ROLL_KINDS = ['attack', 'save', 'damage', 'heal'] as const;
/** A spell's rolls as set in its window, as a note's property: "kind: save, save: dex, half: true, damage: [8d6 fire]". */
function rollTo(r: RollSpec): Record<string, unknown> {
  const o: Record<string, unknown> = { kind: r.kind };
  if (r.kind === 'attack' && r.bonus !== undefined) o['bonus'] = r.bonus;
  if (r.kind === 'save') { o['save'] = r.save ?? 'dex'; if (r.dc !== undefined) o['dc'] = r.dc; if (r.half) o['half'] = true; }
  o['damage'] = r.damage.map((p) => `${p.dice}${p.type ? ` ${p.type}` : ''}`);
  if (r.healMod) o['add-modifier'] = true;
  if (r.upcast) o['per-slot-level'] = r.upcast;
  if (r.level) o['level'] = r.level;
  // (Pathfinder 2e: its save by name, basic, a Strike, Heightened (+1), rank; Daggerheart: who rolls, the trait, Difficulty)
  if (r.pf) {
    o['game'] = 'pf2e'; delete o['half'];
    if (r.kind === 'save') { o['save'] = { fort: 'fortitude', ref: 'reflex', will: 'will' }[r.pf.save ?? 'ref']; if (r.pf.basic) o['basic'] = true; if (r.pf.incap) o['incapacitation'] = true; }
    if (r.pf.strike) o['strike'] = true; if (r.pf.agile) o['agile'] = true;
    if (r.pf.every === 1 && r.pf.add?.[0]) o['per-rank'] = r.pf.add[0].dice;
    if (r.pf.cantrip) o['cantrip'] = true;
    o['rank'] = r.pf.rank; delete o['level'];
  }
  if (r.dh) {
    o['game'] = 'daggerheart'; delete o['save']; delete o['half'];
    o['roll'] = r.dh.roll;
    if (r.dh.trait) o['trait'] = r.dh.trait;
    if (r.dh.difficulty !== undefined) o['difficulty'] = r.dh.difficulty;
    if (r.dh.half) o['half'] = true; if (r.dh.direct) o['direct'] = true; if (r.dh.per) o['dice-per'] = r.dh.per;
  }
  return o;
}
function rollFrom(v: unknown): { roll?: RollSpec | null } {
  if (typeof v === 'string' && /^(none|no|false)$/i.test(v.trim())) return { roll: null };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const o = v as Record<string, unknown>;
  const kind = ROLL_KINDS.find((k) => k === String(o['kind'] ?? '').trim().toLowerCase());
  if (!kind) return {};
  const damage = (Array.isArray(o['damage']) ? o['damage'] as unknown[] : []).map((x) => /^\s*([\d+d-]+)\s*([a-z]*)\s*$/i.exec(String(x))).filter((m): m is RegExpExecArray => !!m).map((m) => ({ dice: m[1], type: (m[2] ?? '').toLowerCase() }));
  const r: RollSpec = { kind, damage };
  const n = (x: unknown): number | undefined => { const k = Number(x); return x !== undefined && x !== null && x !== '' && Number.isFinite(k) ? k : undefined; };
  if (kind === 'attack' && n(o['bonus']) !== undefined) r.bonus = n(o['bonus']);
  if (kind === 'save') { const sv = ABILITIES.find((a) => a === String(o['save'] ?? '').trim().toLowerCase().slice(0, 3)); r.save = sv ?? 'dex'; if (n(o['dc']) !== undefined) r.dc = n(o['dc']); if (o['half'] === true) r.half = true; }
  if (o['add-modifier'] === true) r.healMod = true;
  if (typeof o['per-slot-level'] === 'string' && /^\d+d\d+$/i.test(o['per-slot-level'].trim())) r.upcast = o['per-slot-level'].trim();
  if (n(o['level']) !== undefined) r.level = n(o['level']);
  const game = String(o['game'] ?? '').toLowerCase();
  if (game === 'pf2e' || game === 'pathfinder2e') {
    delete r.save; delete r.half;
    const rank = n(o['rank']) ?? n(o['level']) ?? 1;
    const pf: NonNullable<RollSpec['pf']> = { rank };
    r.level = rank;
    if (kind === 'save') { const sv = String(o['save'] ?? '').toLowerCase(); pf.save = sv.startsWith('fort') ? 'fort' : sv.startsWith('will') ? 'will' : 'ref'; if (o['basic'] === true) { pf.basic = true; r.half = true; } if (o['incapacitation'] === true) pf.incap = true; }
    if (o['strike'] === true) pf.strike = true; if (o['agile'] === true) pf.agile = true;
    if (o['cantrip'] === true) pf.cantrip = true;
    const pr = String(o['per-rank'] ?? '').trim(); if (/^\d+d\d+$/i.test(pr)) { pf.every = 1; pf.add = [{ dice: pr, type: damage[0]?.type ?? '' }]; }
    r.pf = pf;
  }
  if (game === 'daggerheart') {
    delete r.save; delete r.half;
    const roll = String(o['roll'] ?? '');
    const dh: NonNullable<RollSpec['dh']> = { roll: roll === 'attack' || roll === 'duality' || roll === 'reaction' ? roll : 'none', dice: [] };
    if (typeof o['trait'] === 'string') dh.trait = o['trait'].toLowerCase();
    if (n(o['difficulty']) !== undefined) dh.difficulty = n(o['difficulty']);
    if (o['half'] === true) dh.half = true; if (o['direct'] === true) dh.direct = true;
    if (o['dice-per'] === 'proficiency' || o['dice-per'] === 'spellcast') dh.per = o['dice-per'];
    if (kind === 'heal') dh.heal = true;
    r.dh = dh;
  }
  return { roll: r };
}
