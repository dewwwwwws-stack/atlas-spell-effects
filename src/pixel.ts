// The Pixel style of Combat+'s drawn looks: a spell as chunky pixels (a few to a square), flickering about ten times
// a second, with little pixel sprites (embers, snowflakes, + signs, z's, hearts, an hourglass) instead of soft motes.
// The smooth style's looks (looks.ts) decide what a spell is made of, its colours and its motes; this draws the same
// at low resolution, one picture redrawn each frame, which the painter scales up without smoothing.

import { MOTES, OBSCURES, styleOf, paletteOf, thumbGeo, moteCount, newMote, stepMote, moteColour, rngOf, seedOf, type Geo, type Mote, type Palette, type Rng, type Style } from './looks';
import type { Effect, Point } from './geometry';

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0];

/** A sprite: rows of '#' (its colour), 'o' (its outline colour), 's' (its second colour), '.' (clear). */
type Sprite = readonly string[];
const SPRITES: Record<string, Sprite> = {
  plus: ['..#..', '..#..', '#####', '..#..', '..#..'],
  star: ['.#.', '###', '.#.'],
  flake: ['#.#', '.#.', '#.#'],
  bubble: ['.#.', '#.#', '.#.'],
  puff: ['.##.', '####', '####', '.##.'],
  leaf: ['.#', '#.'],
  z1: ['###', '..#', '.#.', '#..', '###'],
  z2: ['####', '...#', '..#.', '.#..', '#...', '####'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  skull: ['.###.', '#####', '#.#.#', '#####', '.#.#.'],
  glassA: ['#####', '.#s#.', '..s..', '.#.#.', '#...#', '#####'],
  glassB: ['#####', '.#.#.', '..s..', '.#s#.', '#sss#', '#####'],
  chevron: ['#..#..', '.#..#.', '..#..#', '.#..#.', '#..#..'],
  bang: ['##', '##', '##', '..', '##'],
  shield: ['#####', '#sss#', '#sss#', '.#s#.', '..#..'],
  swirl: ['.###.', '#...#', '#.#.#', '#..#.', '.##..'],
};

/** The looks that, lasting, show only their edge and a sprinkle of pixels (an aura, a ward, a zone): others stay solid. */
export const AURAS: ReadonlySet<Style> = new Set<Style>(['radiant', 'healing', 'ward', 'arcane', 'psychic', 'force', 'time', 'illusion', 'necrotic', 'eldritch', 'thunder']);

/** The little sign a spell that stays on a creature shows over it (Sleep's z's, a charm's hearts), if it has one. */
export type Icon = 'plus' | 'z' | 'heart' | 'hourglass' | 'chevron' | 'skull' | 'bang' | 'shield' | 'swirl';
export function iconOf(e: Pick<Effect, 'name' | 'conditions'>, style: Style): Icon | null {
  const n = `${e.name ?? ''} ${(e.conditions ?? []).join(' ')}`.toLowerCase();
  if (/\bsleep|unconscious|catnap|slumber/.test(n)) return 'z';
  if (/\bhaste|alacrity|expeditious|longstrider/.test(n)) return 'chevron';
  if (/\bslow|time stop|stasis/.test(n)) return 'hourglass';
  if (/\bcharm|hypnotic|friends?\b|calm emotions|belaborment|enthrall|suggestion|dominate/.test(n)) return 'heart';
  if (/\bfear|frighten|weird|terror|dread|phantasmal killer/.test(n)) return 'bang';
  if (/\bconfus|befuddle|bane\b|crown of madness/.test(n)) return 'swirl';
  if (style === 'healing') return 'plus';
  if (style === 'necrotic' || style === 'eldritch') return 'skull';
  if (style === 'ward') return 'shield';
  if (style === 'time') return 'hourglass';
  return null;
}

/** How a style's pixels flicker (changes a second), how much of its area they cover, and the colours they take. */
interface Fill { speed: number; cover: number; ramp: (p: Palette) => RGB[] }
const bright = (p: Palette): RGB[] => [mix(p.hot, WHITE, 0.3), p.hot, p.edge, p.core, mix(p.core, p.deep, 0.5)];
const cloud = (p: Palette): RGB[] => [mix(p.core, WHITE, 0.35), mix(p.core, WHITE, 0.15), p.core, mix(p.core, p.edge, 0.5), mix(p.core, p.deep, 0.35)];
const FILL: Record<Style, Fill> = {
  fire: { speed: 10, cover: 0.8, ramp: (p) => [[255, 246, 200], mix(p.edge, WHITE, 0.2), p.edge, p.core, mix(p.core, [122, 30, 14], 0.6)] },
  cold: { speed: 3, cover: 0.6, ramp: (p) => [WHITE, mix(p.edge, WHITE, 0.5), p.edge, p.core, mix(p.core, p.deep, 0.3)] },
  lightning: { speed: 14, cover: 0.22, ramp: (p) => [p.core, mix(p.core, p.edge, 0.5)] },
  thunder: { speed: 4, cover: 0.3, ramp: bright },
  acid: { speed: 4, cover: 0.8, ramp: bright },
  poison: { speed: 2, cover: 0.93, ramp: cloud },
  necrotic: { speed: 2.5, cover: 0.85, ramp: (p) => [p.edge, mix(p.core, p.edge, 0.4), p.core, p.deep, mix(p.deep, BLACK, 0.5)] },
  eldritch: { speed: 2.5, cover: 0.85, ramp: (p) => [p.edge, mix(p.core, p.edge, 0.4), p.core, p.deep, mix(p.deep, BLACK, 0.5)] },
  radiant: { speed: 5, cover: 0.6, ramp: (p) => [WHITE, mix(p.edge, WHITE, 0.4), p.edge, p.core] },
  force: { speed: 4, cover: 0.45, ramp: bright },
  psychic: { speed: 5, cover: 0.5, ramp: bright },
  mist: { speed: 1.5, cover: 0.95, ramp: cloud },
  dark: { speed: 1.2, cover: 0.97, ramp: (p) => [BLACK, mix(BLACK, p.deep, 0.5), p.deep, mix(p.deep, p.core, 0.5)] },
  water: { speed: 3, cover: 0.75, ramp: (p) => [mix(p.edge, WHITE, 0.4), p.edge, p.core, mix(p.core, p.deep, 0.4)] },
  nature: { speed: 1.5, cover: 0.7, ramp: (p) => [p.edge, mix(p.edge, p.core, 0.5), p.core, mix(p.core, p.deep, 0.5)] },
  arcane: { speed: 4, cover: 0.4, ramp: bright },
  healing: { speed: 4, cover: 0.45, ramp: bright },
  ward: { speed: 3, cover: 0.35, ramp: bright },
  illusion: { speed: 5, cover: 0.5, ramp: bright },
  portal: { speed: 6, cover: 0.6, ramp: bright },
  web: { speed: 0, cover: 0, ramp: (p) => [WHITE, p.edge, p.core] },
  wind: { speed: 8, cover: 0.12, ramp: (p) => [WHITE, p.edge, p.core] },
  earth: { speed: 1, cover: 0.8, ramp: (p) => [p.edge, mix(p.edge, p.core, 0.5), p.core, mix(p.core, p.deep, 0.4), p.deep] },
  swarm: { speed: 12, cover: 0.55, ramp: (p) => [p.deep, mix(p.deep, BLACK, 0.5), p.core] },
  prismatic: { speed: 6, cover: 0.7, ramp: bright },
  time: { speed: 3, cover: 0.35, ramp: bright },
};

/** A look's area across, in its own pixels (a creature's token, for its signs). */
const geo0 = (l: PixelLook): number => l.across;
const hash = (x: number, y: number, t: number): number => { const s = Math.sin(x * 12.9898 + y * 78.233 + t * 37.719) * 43758.5453; return s - Math.floor(s); };
/** Looks whose pixels run hot at their heart and cool to their edge. */
const RADIAL: ReadonlySet<Style> = new Set<Style>(['fire', 'cold', 'acid', 'radiant', 'thunder', 'force', 'psychic', 'arcane', 'healing', 'ward', 'illusion', 'time', 'water']);
const RAINBOW: RGB[] = [[255, 95, 162], [255, 179, 71], [255, 242, 107], [127, 227, 107], [95, 216, 255], [138, 123, 255], [224, 123, 255]];

/** A mote drawn as pixels: where it is, and its colour. */
interface Dot { m: Mote; rgb: RGB }
/** A sign rising over a creature. */
interface Sign { x: number; y: number; age: number; life: number }

export interface PixelOpts {
  /** World pixels to one of its pixels (a square's width over how many it takes). */
  cell: number;
  /** Going off in a moment (it sweeps or bursts out, then fades): not lasting. */
  instant: boolean;
  /** A lasting area that hides nothing: only its edge and a sprinkle inside, the floor showing through. */
  see: boolean;
  /** On a creature (its token must still show): its sign over it, and its edge. */
  onCreature: boolean;
  icon: Icon | null;
  seed: string;
}

/**
 * One drawn look in pixels: `canvas` holds its picture, `cell` world pixels to a pixel, centred on its area's middle
 * (as the smooth looks' pictures are: its area plus room round it). `draw(t, reveal)` redraws it for `t` seconds in.
 */
export class PixelLook {
  readonly canvas: HTMLCanvasElement;
  readonly cell: number;
  /** Its area across (not its room round it), in its pixels. */
  readonly across: number;
  private readonly g: CanvasRenderingContext2D | null;
  private readonly w: number;
  private readonly h: number;
  /** How far inside its area each pixel is (0: out; 1: in), and its edge pixels. */
  private readonly mask: Float32Array;
  private readonly rim: Uint8Array;
  /** A web's threads, made once. */
  private readonly threads: Uint8Array | null = null;
  private readonly ramp: RGB[];
  private readonly fill: Fill;
  private readonly rng: Rng;
  private readonly dots: Dot[] = [];
  private readonly signs: Sign[] = [];
  private readonly origin: Point;
  private readonly far: number;
  private readonly img: ImageData | null;
  private signAt = 0;
  private last = -1;

  constructor(private readonly geo: Geo, private readonly style: Style, private readonly pal: Palette, private readonly o: PixelOpts) {
    // (on a creature: room above it for its signs to rise into)
    const room = o.onCreature ? o.cell * 12 : 0;
    const W = geo.w + geo.pad * 2 + room, H = geo.h + geo.pad * 2 + room;
    // its pixels: as many to a square as asked, but never more than 192 across (a huge area gets bigger pixels)
    this.cell = Math.max(o.cell, Math.max(W, H) / 192);
    this.w = Math.max(4, Math.ceil(W / this.cell));
    this.h = Math.max(4, Math.ceil(H / this.cell));
    this.across = Math.max(geo.w, geo.h) / this.cell;
    this.canvas = createEl('canvas'); this.canvas.width = this.w; this.canvas.height = this.h;
    this.g = this.canvas.getContext('2d');
    this.img = this.g ? this.g.createImageData(this.w, this.h) : null;
    this.rng = rngOf(seedOf(o.seed));
    this.fill = FILL[style];
    this.ramp = this.fill.ramp(pal);
    // its shape, at its pixels
    const m = createEl('canvas'); m.width = this.w; m.height = this.h;
    const mg = m.getContext('2d');
    this.mask = new Float32Array(this.w * this.h); this.rim = new Uint8Array(this.w * this.h);
    if (mg) {
      mg.translate(this.w / 2, this.h / 2); mg.scale(1 / this.cell, 1 / this.cell);
      mg.fillStyle = '#fff'; mg.strokeStyle = '#fff';
      geo.path(mg);
      if (geo.kind === 'wall') { mg.lineWidth = Math.max(this.cell * 1.5, geo.thick ?? 1); mg.lineCap = 'round'; mg.lineJoin = 'round'; mg.stroke(); }
      else if (o.onCreature) { mg.lineWidth = this.cell * 1.2; mg.stroke(); }
      else mg.fill();
      const a = mg.getImageData(0, 0, this.w, this.h).data;
      for (let i = 0; i < this.mask.length; i++) this.mask[i] = (a[i * 4 + 3] ?? 0) / 255;
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x; if (this.mask[i] < 0.5) continue;
        const out = (xx: number, yy: number) => xx < 0 || yy < 0 || xx >= this.w || yy >= this.h || this.mask[yy * this.w + xx] < 0.5;
        if (out(x - 1, y) || out(x + 1, y) || out(x, y - 1) || out(x, y + 1)) this.rim[i] = 1;
      }
    }
    // where it starts from (a cone's point, a line's near end, else its middle), and how far it reaches from there
    this.origin = geo.kind === 'cone' || geo.kind === 'line' ? { x: this.w / 2 - geo.w / 2 / this.cell, y: this.h / 2 } : { x: this.w / 2, y: this.h / 2 };
    this.far = geo.kind === 'cone' || geo.kind === 'line' ? geo.w / this.cell : geo.kind === 'box' ? Math.hypot(geo.w, geo.h) / 2 / this.cell : geo.reach / this.cell;
    if (style === 'web') this.threads = this.spin();
    // its motes, as pixels (fewer of them: each is bigger than a smooth one)
    if (!o.onCreature) for (const spec of MOTES[style]) {
      for (let n = Math.ceil(moteCount(geo, spec) * 0.6); n > 0; n--) this.dots.push({ m: newMote(geo, spec, this.rng, !o.instant, o.instant), rgb: moteColour(spec, pal, this.rng) });
    }
  }

  /** A web's threads: spokes from a few hubs, and rings round them. */
  private spin(): Uint8Array {
    const t = new Uint8Array(this.w * this.h);
    const hubs = Math.max(1, Math.min(5, Math.round((this.w * this.h) / 900)));
    for (let k = 0; k < hubs; k++) {
      let p = this.geo.spawn(this.rng); if (k === 0 && this.geo.kind === 'round') p = { x: 0, y: 0 };
      const cx = this.w / 2 + p.x / this.cell, cy = this.h / 2 + p.y / this.cell, reach = Math.min(this.w, this.h) * 0.6;
      const spokes = 9 + Math.floor(this.rng() * 4);
      for (let s = 0; s < spokes; s++) { const a = (s / spokes) * Math.PI * 2 + this.rng() * 0.3; for (let r = 0; r < reach; r += 1) this.dot(t, cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      for (let ring = 4; ring < reach; ring += 4 + this.rng() * 2) for (let a = 0; a < Math.PI * 2; a += 1 / ring) if (this.rng() < 0.85) this.dot(t, cx + Math.cos(a) * ring, cy + Math.sin(a) * ring);
    }
    return t;
  }
  private dot(t: Uint8Array, x: number, y: number): void { const i = Math.round(y) * this.w + Math.round(x); if (x >= 0 && y >= 0 && x < this.w && y < this.h && this.mask[i] > 0.5) t[i] = 1; }

  /**
   * Redraws it for `t` seconds since it began, `reveal` of it shown (0 to 1: a burst or a sweep from where it starts);
   * false when it's too soon to (its pixels change about ten times a second).
   */
  draw(t: number, reveal = 1): boolean {
    const frame = Math.floor(t * 11);
    if (frame === this.last || !this.g || !this.img) return false;
    const dt = this.last < 0 ? 0 : (frame - this.last) / 11;
    this.last = frame;
    const d = this.img.data; d.fill(0);
    const put = (x: number, y: number, c: RGB, a = 255) => {
      x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = (y * this.w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a;
    };
    const reach = reveal >= 1 ? Infinity : this.far * reveal;
    const shown = (x: number, y: number) => reach === Infinity || Math.hypot(x - this.origin.x, y - this.origin.y) <= reach;
    const f = this.fill, ramp = this.ramp, st = this.style, tick = Math.floor(t * f.speed);
    // its area: flickering pixels in its colours (a see-through one: its edge, and a sprinkle inside)
    const cover = this.o.onCreature ? 0 : this.o.see ? 0.07 : f.cover;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x, k = this.mask[i]; if (k < 0.5 || !shown(x, y)) continue;
      const rim = this.rim[i] === 1;
      if (this.threads) { if (this.threads[i]) put(x, y, hash(x, y, Math.floor(t * 2)) < 0.04 ? WHITE : ramp[1], 150); continue; }
      const n = hash(x >> (st === 'mist' || st === 'poison' || st === 'dark' ? 1 : 0), y >> (st === 'mist' || st === 'poison' || st === 'dark' ? 1 : 0), tick);
      const edge = rim && (this.o.see || this.o.onCreature) ? 0.75 : 0;
      if (n > Math.max(cover, edge)) continue;
      let c: RGB;
      if (st === 'prismatic') c = RAINBOW[((Math.floor(Math.hypot(x - this.origin.x, y - this.origin.y) / 3 - t * 6) % 7) + 7) % 7];
      else if (st === 'portal') { const a = Math.atan2(y - this.origin.y, x - this.origin.x), r = Math.hypot(x - this.origin.x, y - this.origin.y); c = ramp[Math.floor(((a + r * 0.25 - t * 3) / (Math.PI * 2)) * 10 % ramp.length + ramp.length) % ramp.length]; }
      else if (RADIAL.has(st) && !this.o.see) {
        // hotter at its heart (a cone's point, a line's start), cooler and more ragged out to its edge
        const dn = Math.min(1, Math.hypot(x - this.origin.x, y - this.origin.y) / Math.max(1, this.far));
        const m = hash(x + 7, y + 3, tick);
        if (n > cover * (1 - dn * 0.45)) continue;
        c = ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor((dn * 0.75 + m * 0.45) * ramp.length)))];
      }
      else c = ramp[Math.min(ramp.length - 1, Math.floor((n / Math.max(cover, edge, 0.01)) * ramp.length))];
      put(x, y, rim && !this.o.see ? mix(c, ramp[0], 0.3) : c, this.o.see && !rim ? 200 : 255);
    }
    // lightning: a few jagged bolts across it each frame
    if (st === 'lightning' && !this.o.onCreature && hash(frame, 1, 2) < 0.75) {
      const bolts = this.geo.kind === 'line' ? 1 : 2;
      for (let b = 0; b < bolts; b++) {
        let x = this.origin.x, y = this.origin.y;
        if (this.geo.kind !== 'line' && this.geo.kind !== 'cone') { const p = this.geo.spawn(this.rng); x = this.w / 2 + p.x / this.cell; y = this.h / 2 + p.y / this.cell; }
        const ang = this.geo.kind === 'line' || this.geo.kind === 'cone' ? (this.rng() - 0.5) * 0.6 : this.rng() * Math.PI * 2;
        for (let s = 0; s < this.far * 1.2; s++) {
          x += Math.cos(ang); y += Math.sin(ang) + (this.rng() - 0.5) * 2;
          const i = Math.round(y) * this.w + Math.round(x);
          if (x < 0 || y < 0 || x >= this.w || y >= this.h || this.mask[i] < 0.5) break;
          if (!shown(x, y)) break;
          put(x, y, WHITE); if (this.rng() < 0.3) put(x, y + (this.rng() < 0.5 ? 1 : -1), mix(this.pal.edge, WHITE, 0.5));
        }
      }
    }
    // its motes, as pixels: a dot, a cross of light, a snowflake, a puff, a bubble, a streak
    for (const dt0 of this.dots) {
      let look = stepMote(dt0.m, dt, this.rng);
      if (!look) { dt0.m = newMote(this.geo, dt0.m.spec, this.rng, false); look = { alpha: 0, scale: 1 }; }
      const mm = dt0.m, x = this.w / 2 + mm.x / this.cell, y = this.h / 2 + mm.y / this.cell;
      if (!shown(x, y) || hash(x, y, frame) > look.alpha + 0.15) continue;
      const kind = mm.spec.kind, c = dt0.rgb;
      const big = mm.size * look.scale / this.cell;
      if (kind === 'ring') { const r = Math.max(1, big / 2), keep = 0.8 * (mm.spec.alpha ?? 1); for (let a = 0; a < Math.PI * 2; a += 0.9 / r) if (hash(a * 9, r, frame) < keep) put(x + Math.cos(a) * r, y + Math.sin(a) * r, c, 170); continue; }
      if (kind === 'streak') { const l = Math.max(2, Math.round(big)), ux = mm.vx, uy = mm.vy, n = Math.hypot(ux, uy) || 1; for (let s = 0; s < l; s++) put(x - (ux / n) * s, y - (uy / n) * s, s === 0 ? WHITE : c); continue; }
      const spr = kind === 'flake' ? SPRITES.flake : kind === 'spark' ? SPRITES.star : kind === 'bubble' ? SPRITES.bubble : kind === 'puff' ? SPRITES.puff : kind === 'leaf' ? SPRITES.leaf : null;
      if (spr && big >= 2.2) this.sprite(put, spr, x, y, c, null);
      else { put(x, y, c); if (big > 1.4) put(x + 1, y, c); }
    }
    // on a creature: its sign rising over it, now and then
    if (this.o.icon) {
      if (t >= this.signAt) { this.signs.push({ x: this.w / 2 + (this.rng() - 0.5) * geo0(this) * 0.5, y: this.h / 2 - geo0(this) * 0.45, age: 0, life: 2.2 + this.rng() }); this.signAt = t + (this.o.icon === 'hourglass' ? 99 : 0.9 + this.rng() * 0.6); }
      for (const s of this.signs) {
        s.age += dt;
        const ic = this.o.icon, k = s.age / s.life;
        if (ic === 'hourglass') { s.age = Math.min(s.age, 0.5); this.sprite(put, Math.floor(t / 2) % 2 ? SPRITES.glassB : SPRITES.glassA, this.w / 2, this.h / 2 - geo0(this) * 0.62 + Math.round(Math.sin(t * 1.5)), [232, 212, 138], [58, 46, 18], mix(this.pal.core, WHITE, 0.2)); continue; }
        s.y -= dt * geo0(this) * 0.45; if (ic === 'z' || ic === 'chevron') s.x += dt * geo0(this) * (ic === 'chevron' ? 0.5 : 0.15);
        if (k > 0.7 && frame % 2) continue;
        const spr = ic === 'plus' ? SPRITES.plus : ic === 'z' ? (k < 0.5 ? SPRITES.z1 : SPRITES.z2) : ic === 'heart' ? SPRITES.heart : ic === 'skull' ? SPRITES.skull : ic === 'chevron' ? SPRITES.chevron : ic === 'bang' ? SPRITES.bang : ic === 'shield' ? SPRITES.shield : SPRITES.swirl;
        const col: RGB = ic === 'plus' ? [107, 224, 107] : ic === 'z' ? [223, 232, 255] : ic === 'heart' ? (frame % 4 < 2 ? [255, 127, 191] : [255, 95, 168]) : ic === 'skull' ? [201, 166, 255] : ic === 'chevron' ? [255, 213, 74] : ic === 'bang' ? [255, 90, 70] : mix(this.pal.edge, WHITE, 0.3);
        this.sprite(put, spr, s.x, s.y, k < 0.12 ? mix(col, WHITE, 0.6) : col, mix(col, BLACK, 0.75), mix(this.pal.core, WHITE, 0.2));
      }
      for (let i = this.signs.length - 1; i >= 0; i--) if (this.signs[i].age >= this.signs[i].life) this.signs.splice(i, 1);
    }
    this.g.putImageData(this.img, 0, 0);
    return true;
  }

  /** A sprite at x, y (its middle), in colour `c`, with a 1-pixel outline in `out` if given. */
  private sprite(put: (x: number, y: number, c: RGB, a?: number) => void, s: Sprite, x: number, y: number, c: RGB, out: RGB | null, second?: RGB): void {
    const x0 = Math.round(x - s[0].length / 2), y0 = Math.round(y - s.length / 2);
    if (out) s.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') { put(x0 + i - 1, y0 + j, out); put(x0 + i + 1, y0 + j, out); put(x0 + i, y0 + j - 1, out); put(x0 + i, y0 + j + 1, out); } });
    s.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '#') put(x0 + i, y0 + j, c); else if (ch === 's') put(x0 + i, y0 + j, second ?? c); } });
  }
}

/** A still of a spell's Pixel look for the cast window's "Drawn" tile, `px` pixels square, its pixels kept square. */
export function pixelThumb(e: Pick<Effect, 'shape' | 'angle' | 'coneRound' | 'look' | 'roll' | 'name' | 'colour' | 'colour2' | 'alpha'> & { lasting?: boolean }, px = 160): HTMLCanvasElement {
  const style = styleOf(e), pal = paletteOf(e, style);
  const { geo, cx, cy } = thumbGeo(e, px);
  const look = new PixelLook(geo, style, pal, { cell: px / 40, instant: false, see: !!e.lasting && !OBSCURES.has(style) && AURAS.has(style), onCreature: false, icon: null, seed: e.name ?? 'x' });
  look.draw(1.2);
  const c = createEl('canvas'); c.width = px; c.height = px;
  const g = c.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = false;
    g.globalAlpha = e.alpha !== undefined && e.alpha < 1 ? Math.max(0.1, e.alpha) : 1;
    const W = look.canvas.width * look.cell, H = look.canvas.height * look.cell;
    g.drawImage(look.canvas, cx - W / 2, cy - H / 2, W, H);
  }
  return c;
}
