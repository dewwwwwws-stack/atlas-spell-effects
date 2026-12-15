// Effects drawn inside Atlas's own map canvas (pixi), in a layer of their own just under the tokens: tokens, their
// bars, nameplates and handles always stay on top, as on any map. The players' window is a copy of this canvas,
// so effects reach the TV through it (under Atlas's fog, as the players see the map).
//
// Atlas gives add-ons no pixi of their own, so its classes are taken from what is on the map: the viewport's own
// Container, and a Sprite and Texture from a picture on it. When they can't be found, the overlay (overlay.ts)
// draws effects instead, as before.

import { boxOf, onCreature, coneLocal, motionAt, wallPieces, wallPoints, wallThickness, gridOutline, type Effect, type Point, type Scale, type TokenAt } from './geometry';
import { artInfo, instantMs, FADE_MS, DRAWN_MS, type World } from './overlay';
import { fitOf, rangedLayout } from './trim';
import { fromFeet } from './areas';
import { call, type AtlasViewport } from './atlas';
import { PixelLook, iconOf, AURAS } from './pixel';
import { ShaderLook, keepAll, hasShader, tempoOf, natureModeOf, boltKindOf, STRIKES, markOf, thingOf, warmShaders } from './shader';
import { OBSCURES, styleOf, paletteOf, geoOf, wallGeo, bodyCanvas, detailCanvas, detailAlphas, moteCanvas, moteCount, newMote, stepMote, moteColour, tintOf, rngOf, seedOf, DETAIL, MOTES, type Geo, type Mote, type MoteKind, type Palette, type Rng, type Style } from './looks';

/** The parts of a pixi node the add-on uses. */
interface PNode {
  mask?: PNode | null;
  x: number; y: number; rotation: number; alpha: number; visible: boolean; zIndex: number; label?: string; eventMode?: string;
  parent: PNode | null; children: PNode[]; destroyed?: boolean; sortableChildren?: boolean;
  scale: { x: number; y: number; set(x: number, y?: number): void };
  addChild(c: PNode): PNode; addChildAt?(c: PNode, i: number): PNode; removeChild(c: PNode): PNode;
  destroy(options?: { children?: boolean; texture?: boolean; textureSource?: boolean }): void;
}
interface PTexture { destroy(destroySource?: boolean): void; source?: { update?(): void; alphaMode?: string } }
type AlphaMode = 'premultiply-alpha-on-upload' | 'premultiplied-alpha';
interface PSprite extends PNode { texture: PTexture; anchor: { set(x: number, y?: number): void }; width: number; height: number; tint?: number; blendMode?: string }
interface Kit {
  Container: new () => PNode; Sprite: new (texture?: PTexture) => PSprite;
  texture(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): PTexture;
  /** A video's texture, its see-through edges read as `alpha` says; its frames put on it by the add-on (`source.update`). */
  video(v: HTMLVideoElement, alpha: AlphaMode): PTexture;
}

const kits = new WeakMap<object, Kit | null>();

/** Atlas's pixi classes, found on its map (cached per viewport); null when not found. */
export function kitOf(viewport: AtlasViewport): Kit | null {
  if (kits.has(viewport)) return kits.get(viewport) ?? null;
  let kit: Kit | null = null;
  try {
    // the viewport is a Container of pixi-viewport's: its parent class is pixi's Container
    const Container = (Object.getPrototypeOf((viewport.constructor as { prototype: object }).prototype) as { constructor: new () => PNode } | null)?.constructor;
    // a plain Sprite on the map (the map's picture, a token's): its class, and its texture's (with Texture.from)
    let found: { S: new (t?: PTexture) => PSprite; from: (s: unknown) => PTexture } | null = null;
    const look = (n: unknown, depth: number): void => {
      if (found || !n || typeof n !== 'object') return;
      const o = n as Record<string, unknown>;
      const tex = o['texture'] as { constructor?: { from?: unknown } } | undefined;
      if (o['anchor'] && tex && typeof tex.constructor?.from === 'function' && !('tilePosition' in o) && !('textures' in o) && !('text' in o)) {
        const T = tex.constructor as { from: (s: unknown) => PTexture };
        found = { S: (n as { constructor: new (t?: PTexture) => PSprite }).constructor, from: (s) => T.from(s) };
        return;
      }
      if (depth > 0) for (const c of (o['children'] as unknown[] | undefined) ?? []) look(c, depth - 1);
    };
    look(viewport, 6);
    const f = found as { S: new (t?: PTexture) => PSprite; from: (s: unknown) => PTexture } | null;
    // a video not loaded by pixi: its load would guess how this machine gives a video's see-through edges from a
    // tiny test video of its own, and on some machines it guesses wrong for the real ones (crunchy, speckled, white)
    if (Container && f) {
      const from = f.from;
      if (typeof new Container().addChild === 'function') kit = {
        Container, Sprite: f.S, texture: (s) => from(s),
        video: (v, alpha) => from({ resource: v, alphaMode: alpha, autoLoad: false, autoPlay: false }),
      };
    }
  } catch { kit = null; }
  // not found yet (the map still loading): asked again later
  if (kit) kits.set(viewport, kit);
  return kit;
}

/** Each animation's bytes as an address the canvas can take (read once, kept while the add-on runs). */
const blobs = new Map<string, Promise<string | null>>();

/**
 * How a video frame's see-through parts came out, read from its pixels as the browser hands them over (nothing
 * done to them): colour brighter than its own opacity somewhere means plain colour (pixi then mixes it in as it
 * uploads), none anywhere though some pixels are part see-through means the browser has done that already.
 * Null when the frame can't tell (all solid, or all clear with no colour in it).
 */
export function alphaFromPixels(px: Uint8Array | Uint8ClampedArray): AlphaMode | null {
  let part = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    const a = px[i + 3] ?? 0;
    if (Math.max(px[i] ?? 0, px[i + 1] ?? 0, px[i + 2] ?? 0) > a + 6) return 'premultiply-alpha-on-upload';
    if (a > 8 && a < 247) part++;
  }
  return part > 50 ? 'premultiplied-alpha' : null;
}

/** Frames of a video read at most to learn how this machine gives see-through edges. */
const PROBES = 12;

/** This machine's answer, once a video has shown it (the same for every video here). */
let alphaHere: AlphaMode | null = null;
let probeGl: WebGLRenderingContext | null | undefined;

/** Reads a video's current frame as the browser gives it to the canvas: its answer, or null when it can't tell. */
function probeAlpha(v: HTMLVideoElement): AlphaMode | null {
  if (alphaHere) return alphaHere;
  try {
    const w = v.videoWidth, h = v.videoHeight;
    if (!w || !h) return null;
    if (probeGl === undefined) probeGl = createEl('canvas').getContext('webgl', { premultipliedAlpha: false });
    const gl = probeGl; if (!gl) return null;
    const tex = gl.createTexture(); const fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
    const got = alphaFromPixels(px);
    if (got) {
      alphaHere = got;
      // answered for good: the probe's canvas let go
      gl.getExtension('WEBGL_lose_context')?.loseContext(); probeGl = null;
    }
    return got;
  } catch { return null; }
}

/** A cone's shape, white on clear, soft at its edges: the point at the middle of its left side, its end the right side. */
const coneCanvases = new Map<string, HTMLCanvasElement>();
/** A soft-edged cone to cut an animation to its area's shape: a triangle, or round-ended at this cone's own angle (as Atlas draws it). */
function coneMask(round = false, angle?: number): HTMLCanvasElement {
  const key = round ? `r${Math.round((angle ?? 0) * 10)}` : 'flat';
  const had = coneCanvases.get(key); if (had) return had;
  const c = createEl('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    g.filter = 'blur(5px)'; g.fillStyle = '#fff';
    g.beginPath();
    coneLocal(round ? { coneRound: true, ...(angle ? { angle } : {}) } : {}, 250, 232).forEach((p, i) => { if (i) g.lineTo(127 + p.x, 128 + p.y); else g.moveTo(127 + p.x, 128 + p.y); });
    g.closePath(); g.fill();
  }
  coneCanvases.set(key, c);
  return c;
}

/** The players' view of where the DM aims: its id, and the effect drawn for it (the area, drawn, see-through). */
const AIM = 'sfx-aim';
/** The players' view of the aimed spell's range round its caster (its dashed ring), when that's shown too. */
const AIM_RANGE = 'sfx-aim-range';
export type AimLook = 'outline' | 'filled' | 'animation';
const aimOf = (e: Effect, look: AimLook): Effect => {
  const { file, light: _l, ...rest } = e; void _l;
  if (look === 'animation' && file) return { ...rest, file, id: AIM, lasting: true, alpha: 0.8 };
  return { ...rest, id: AIM, lasting: true, ...(look === 'outline' ? { outline: true } : { alpha: 0.45 }) };
};
function blobUrl(read: (path: string) => Promise<ArrayBuffer | null>, path: string): Promise<string | null> {
  let p = blobs.get(path);
  if (!p) {
    const ext = (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? '').toLowerCase();
    const type = ext === 'webm' ? 'video/webm' : ext === 'mp4' ? 'video/mp4' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : ext === 'png' ? 'image/png' : 'image/jpeg';
    p = read(path).then((b) => (b ? URL.createObjectURL(new Blob([b], { type })) : null)).catch(() => null);
    blobs.set(path, p);
    void p.then((u) => { if (!u) blobs.delete(path); });
  }
  return p;
}
/** Lets go of every animation's bytes (the add-on stopping). */
export function forgetBlobs(): void { for (const p of blobs.values()) void p.then((u) => { if (u) URL.revokeObjectURL(u); }); blobs.clear(); }

/** "#rrggbb" with an alpha, for canvas. */
function rgba(hex: string | undefined, a: number): string {
  let h = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec((hex ?? '').trim())?.[1] ?? 'ff8a2a';
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** A drawn effect's picture, w × h world units (drawn at up to 1024 pixels), its colours as in the cast window. */
function drawnCanvas(e: Effect, w: number, h: number, grid: Point[] | null = null): HTMLCanvasElement {
  const k = Math.min(1, 1024 / Math.max(w, h, 1));
  const pad = Math.max(w, h) * 0.08;                            // room for the glow
  const cw = Math.max(2, Math.round((w + pad * 2) * k)), ch = Math.max(2, Math.round((h + pad * 2) * k));
  const c = createEl('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d'); if (!g) return c;
  const c1 = e.colour, c2 = e.colour2 ?? e.colour;
  g.translate(cw / 2, ch / 2); g.scale(k, k);
  const glow = Math.max(w, h) * 0.03;
  if (e.outline) {
    // its edge, dashed, in its outer colour, over a faint wash of its inner one (none on the players' preview of
    // where you aim: on a dark floor the wash looked like light, and showed the floor under it)
    g.beginPath();
    if (e.octagon) {
      // (5-10-5's reach: out to R straight, to 2R/3 each way on a diagonal)
      const R = Math.min(w, h) / 2, d = R * 2 / 3;
      [[R, 0], [d, d], [0, R], [-d, d], [-R, 0], [-d, -d], [0, -R], [d, -d]].forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath();
    } else if ((e.shape === 'radius' || e.shape === 'emanation') && grid && grid.length) {
      grid.forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.closePath();
    } else if ((e.shape === 'radius' || e.shape === 'emanation') && !e.square) g.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2);
    else if (e.shape === 'cone') { coneLocal(e, w, h).forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.closePath(); }
    else g.rect(-w / 2, -h / 2, w, h);
    if (e.id !== AIM && e.id !== AIM_RANGE) { g.fillStyle = rgba(c1, 0.16); g.fill(); }
    const lw = Math.max(3 / k, Math.max(w, h) * 0.012);
    g.setLineDash([lw * 3, lw * 2]); g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = lw * 1.8; g.stroke();     // a dark edge under it: seen on any floor
    g.strokeStyle = rgba(c2, 1); g.lineWidth = lw; g.stroke();
    return c;
  }
  if ((e.shape === 'radius' || e.shape === 'emanation') && !e.square && !e.reach) {
    const r = Math.min(w, h) / 2;
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, r);
    rg.addColorStop(0, rgba(c1, 0.42)); rg.addColorStop(0.45, rgba(c1, 0.32)); rg.addColorStop(0.72, rgba(c2, 0.42)); rg.addColorStop(1, rgba(c2, 0.75));
    g.shadowColor = rgba(c2, 1); g.shadowBlur = glow * k * 2;
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  } else if (e.shape === 'cube' || e.shape === 'emanation' || e.shape === 'radius') {
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) / 2);
    rg.addColorStop(0, rgba(c1, 0.55)); rg.addColorStop(0.8, rgba(c2, 0.45)); rg.addColorStop(1, rgba(c2, 0.7));
    g.shadowColor = rgba(c2, 1); g.shadowBlur = glow * k * 2;
    g.fillStyle = rg;
    // (along the grid: a square, or a diamond or octagon)
    if (grid && grid.length && e.shape !== 'cube') { g.beginPath(); grid.forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.closePath(); g.fill(); }
    else g.fillRect(-w / 2, -h / 2, w, h);
  } else if (e.shape === 'line') {
    const lg = g.createLinearGradient(0, -h / 2, 0, h / 2);
    lg.addColorStop(0, rgba(c2, 0.55)); lg.addColorStop(0.5, rgba(c1, 0.85)); lg.addColorStop(1, rgba(c2, 0.55));
    g.shadowColor = rgba(c2, 1); g.shadowBlur = glow * k * 2;
    g.fillStyle = lg; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, Math.min(h / 2, w * 0.02)); g.fill();
  } else if (e.shape === 'cone') {
    // its point on the left, its far end on the right: the inner colour fading from the point, the outer on its edge
    const lg = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    lg.addColorStop(0, rgba(c1, 0.8)); lg.addColorStop(0.55, rgba(c1, 0.4)); lg.addColorStop(1, rgba(c2, 0.55));
    g.beginPath(); coneLocal(e, w, h).forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.closePath();
    g.fillStyle = lg; g.fill();
    g.shadowColor = rgba(c2, 1); g.shadowBlur = glow * k * 1.5;
    g.strokeStyle = rgba(c2, 0.9); g.lineWidth = Math.max(2 / k, Math.max(w, h) * 0.008); g.lineJoin = 'round'; g.stroke();
  }
  return c;
}

/** One effect on the map: its node, and what it was made from (made again when its look changes). */
interface Item {
  node: PNode;
  look: string;
  sprites: PSprite[];
  textures: PTexture[];
  /** Frames read so far to learn how this machine gives see-through edges (stops once it knows). */
  probes?: number;
  video: HTMLVideoElement | null;
  drawn: boolean;
  outAt: number | null;
  /** A drawn look's moving parts (made with its body; see looks.ts). */
  rich?: Rich;
  /** A drawn look in the Pixel style: its picture, redrawn about ten times a second (see pixel.ts). */
  pix?: { look: PixelLook | ShaderLook; tex: PTexture; t0: number; reveal: number; glowTex?: PTexture; /** Drawn in Atlas's context: the textures it draws into, as last found. */ into?: [WebGLTexture | null, WebGLTexture | null] };
}

/** A drawn look as it moves: its three detail pictures fading one into the next, and its motes. */
interface Rich {
  style: Style; pal: Palette; geo: Geo;
  fx: PNode; details: PSprite[]; motes: Array<{ m: Mote; sp: PSprite }>;
  rng: Rng; t0: number; last: number; alphas?: number[]; flickAt: number;
  /** Cast in a moment (not lasting): its motes burst out from its heart. */
  instant: boolean;
  /** How much its detail and motes show: less on a creature (its token must still be seen through it). */
  soft: number;
  /** A cone or line sweeping out: the spot it shows through. */
  mask?: PSprite;
}

/** The effects of one Atlas map tab, in its canvas. */
export class PixiPainter {
  private root: PNode | null = null;
  private items = new Map<string, Item>();
  private tick = 0;

  constructor(
    private readonly kit: Kit,
    private readonly viewport: AtlasViewport,
    /** Atlas's renderer (for its DM-only overlays). */
    private readonly renderer: unknown,
    private readonly world: World,
    /** The vault file's bytes (Atlas's canvas takes pictures from the vault as their bytes, as Atlas itself does). */
    private readonly read: (path: string) => Promise<ArrayBuffer | null>,
    /** Something new to draw (an animation loaded): the add-on's loop wakes. */
    private readonly wake: () => void,
    /** Atlas's canvas wouldn't take an animation: effects are drawn over it instead. */
    private readonly fail: (e: unknown) => void,
  ) {}

  /** A texture of an animation once loaded; on failure, effects go back to being drawn over the canvas. */
  private textureOf(it: Item, source: HTMLVideoElement | HTMLImageElement): void {
    try { it.textures.push(this.kit.texture(source)); this.wake(); } catch (e) { this.fail(e); }
  }

  /** A video's texture: its see-through edges as this machine gives them (plain colour until a frame shows otherwise). */
  private videoTexture(it: Item, v: HTMLVideoElement): void {
    const alpha = probeAlpha(v);
    it.probes = alpha ? PROBES : 1;
    try { it.textures.push(this.kit.video(v, alpha ?? 'premultiply-alpha-on-upload')); this.wake(); } catch (e) { this.fail(e); }
  }

  /** A video's new frame: onto its texture (the first few read to learn its edges, if not known yet), and drawn. */
  private newFrame(it: Item, v: HTMLVideoElement): void {
    const src = it.textures[0]?.source;
    if (src) {
      if ((it.probes ?? PROBES) < PROBES) {
        it.probes = (it.probes ?? 0) + 1;
        const alpha = probeAlpha(v);
        if (alpha) { it.probes = PROBES; if (src.alphaMode !== alpha) src.alphaMode = alpha; }
      }
      src.update?.();
    }
    this.nudge();
  }

  /**
   * Their layer in the viewport: under the tokens (Atlas's tokens are at 0, the map's picture under them), so every
   * token, whatever its size or shape, stands on top of every spell, and a token Atlas doesn't draw for the players
   * (hidden, or out of their sight) leaves no trace. Atlas's lighting (at 90) lights the spells as it lights the floor.
   * Effects on a creature (Shield, Bless) go in a layer of their own just over the tokens (still under their bars,
   * handles and the lighting), each shown only in a frame where Atlas draws its creature.
   */
  /** Whether a spell is drawn over the tokens, as chosen (never an outline you're aiming, or a creature's own). */
  private overTokens(e: Effect): boolean {
    const m = this.world.above?.() ?? 'none';
    if (m === 'none' || e.outline || e.id === AIM || e.id === AIM_RANGE || e.id === 'preview' || onCreature(e)) return false;
    return m === 'all' || !e.lasting || !!e.bolt;
  }

  private layer(): PNode | null {
    const vp = this.viewport as unknown as PNode;
    if (this.root && !this.root.destroyed && this.root.parent === vp && this.box) return this.box;
    const put = (node: PNode, z: number) => {
      node.zIndex = z;
      const kids = vp.children ?? [];
      const at = kids.findIndex((k) => (k.zIndex ?? 0) > z);
      if (at >= 0 && typeof vp.addChildAt === 'function') vp.addChildAt(node, at); else vp.addChild(node);
    };
    const root = new this.kit.Container();
    root.label = 'sfx-spell-effects';
    root.eventMode = 'none';
    const box = new this.kit.Container();
    box.label = 'sfx-effects';
    root.addChild(box);
    put(root, -0.5);
    const over = new this.kit.Container();
    over.label = 'sfx-on-creatures';
    over.eventMode = 'none';
    put(over, 0.5);
    // spells drawn over the tokens (as chosen in the settings): over them, still under their bars and Atlas's handles
    const top = new this.kit.Container();
    top.label = 'sfx-over-tokens';
    top.eventMode = 'none';
    put(top, 0.6);
    // which frame is being drawn, the DM's or the players': Atlas hides its DM-only overlays for the players'
    try {
      const probe = new this.kit.Container();
      probe.label = 'sfx-dm-probe';
      const remove = call<() => void>(this.renderer, 'addDmScreenOverlay', probe);
      if (typeof remove === 'function') { this.probe = probe; this.unprobe = remove; }
    } catch { /* no DM overlays: the aim shows for the DM too */ }
    const each = () => {
      const dm = !this.probe || this.probe.visible !== false;
      // where the DM is aiming: for the players' frame only (the DM has the aiming preview itself)
      for (const k of [AIM, AIM_RANGE]) { const it = this.items.get(k); if (it && this.probe) it.node.visible = !dm; }
    };
    (root as unknown as { onRender: (() => void) | null }).onRender = each;
    // an effect on a creature: only where Atlas draws that creature (not over a hidden one, for the players)
    (over as unknown as { onRender: (() => void) | null }).onRender = () => {
      for (const [id, tok] of this.onTok) {
        const it = this.items.get(id); if (!it) continue;
        const s = this.world.shown ? this.world.shown(this.mapNow, tok) : null;
        it.node.visible = s !== false;
      }
    };
    this.root = root; this.box = box; this.over = over; this.top = top;
    return box;
  }

  private box: PNode | null = null;
  private over: PNode | null = null;
  private top: PNode | null = null;
  private probe: PNode | null = null;
  private unprobe: (() => void) | null = null;
  /** Effects on a creature, by id: their creature's token. */
  private onTok = new Map<string, string>();
  private mapNow = '';

  /** Atlas only draws its canvas when something on it changes: a new video frame is a change it can't see. */
  private nudge(): void {
    if (!this.root) return;
    // Atlas draws its map only when it sees something change (its RenderScheduler, 0.10 on), and a video's next frame
    // put into its texture is nothing it sees: asked for, as Atlas asks of whoever does that. Where that can't be
    // reached, the layer moves by a hair, which it does see.
    const scheduler = (this.renderer as { pixiAppManager?: { renderScheduler?: unknown } } | null)?.pixiAppManager?.renderScheduler;
    if (scheduler && typeof (scheduler as { requestRender?: unknown }).requestRender === 'function') { call(scheduler, 'requestRender'); this.asked = true; }
    this.tick = (this.tick + 1) % 2;
    this.root.x = this.tick * 0.001;
  }
  /** Whether Atlas's renders are asked for directly (its scheduler found). */
  asked = false;
  /** A look's glow texture, made beside it in Atlas's context before its sprite. */
  private direct = new Map<ShaderLook, PTexture>();

  /**
   * Atlas's own graphics context (its Pixi renderer's WebGL2) and how to find a texture's handle there: HD looks are
   * drawn straight into their sprites' textures, nothing copied between contexts each frame. Copying out of a
   * context of their own (as before) made the graphics card stop and catch up with Atlas's lighting every frame:
   * slow with a few spells out, on every machine. Null where that can't be reached (then as before).
   */
  private hostOf: { gl: WebGL2RenderingContext; glOf: (t: PTexture) => WebGLTexture | null } | null | undefined;
  host(): { gl: WebGL2RenderingContext; glOf: (t: PTexture) => WebGLTexture | null } | null {
    if (this.hostOf !== undefined) return this.hostOf;
    this.hostOf = null;
    try {
      if ((window as { __sfxNoDirect?: boolean }).__sfxNoDirect) return null;
      const app = call<{ renderer?: unknown }>(this.renderer, 'getAppInstance');
      const r = app?.renderer as { gl?: unknown; texture?: { getGlSource?: (s: unknown) => { texture?: WebGLTexture } | undefined } } | undefined;
      const gl = r?.gl as WebGL2RenderingContext | undefined;
      const ts = r?.texture;
      if (!gl || typeof gl.texStorage2D !== 'function' || typeof gl.blitFramebuffer !== 'function' || typeof ts?.getGlSource !== 'function') return null;
      const glOf = (t: PTexture): WebGLTexture | null => { try { return ts.getGlSource!((t as unknown as { source: unknown }).source)?.texture ?? null; } catch { return null; } };
      this.hostOf = { gl, glOf };
    } catch { this.hostOf = null; }
    return this.hostOf;
  }
  /** HD's looks made ready (in Atlas's context where they're drawn there), in the background. */
  warm(): void { warmShaders(this.host()?.gl); }
  /** Drawn looks in the Pixel style (chunky pixels and pixel sprites) rather than the smooth one. */
  pixel = false;
  /** Drawn looks in the HD style (drawn live on the graphics card), where a kind has one (else Smooth). */
  hd = false;
  /** Pixels to a grid square, in the Pixel style. */
  pixelsPerSquare = 8;
  /** The map's square (world pixels), as the effect being placed now has it. */
  private cellPx = 70;

  /** Whether an effect is drawn here (the others are for the overlay: the one being placed). */
  static wants(e: Effect): boolean { return e.id !== 'preview' && e.id !== AIM && e.id !== AIM_RANGE; }

  /** Draws the effects of map `map` as they are now; `out` are ending (fading). */
  /**
   * `aim`: where the DM is aiming a spell, shown to the players (when that's wanted) as the area's outline,
   * drawn in its colours, before it is cast.
   */
  paint(effects: readonly Effect[], now: number, out: ReadonlySet<string>, map: string, aim: Effect | null = null, aimLook: AimLook = 'outline', aimRange: Effect | null = null): void {
    const root = this.layer(); if (!root) return;
    this.mapNow = map;
    this.onTok.clear();
    const keep = new Set<string>();
    let animating = false;
    const all = [...effects, ...(aim && aim.map === map ? [aimOf(aim, aimLook)] : []), ...(aimRange && aimRange.map === map ? [{ ...aimRange, id: AIM_RANGE, lasting: true, outline: true }] : [])];
    for (const e of all) {
      if (e.map !== map || !(PixiPainter.wants(e) || e.id === AIM || e.id === AIM_RANGE)) continue;
      const s = this.world.scale(e.map); if (!s) continue;
      const tok = e.token ? this.world.token(e.map, e.token) : null;
      if (e.token && !tok) continue;
      const look = [e.file ?? '', e.file || e.outline ? '' : styleOf(e) + (this.pixel ? `:px${this.pixelsPerSquare}` : this.hd ? ':hd' : ''), e.colour, e.colour2 ?? '', e.shape, e.octagon ? 'oct' : '', e.square ? 'sq' : '', e.reach ?? '', e.closed ? 1 : 0, e.outline ? (e.id === AIM ? 'a' : 'o') : '', onCreature(e) ? 'c' : '', this.overTokens(e) ? 't' : '', e.shape === 'wall' ? JSON.stringify(e.points ?? []) + (e.width ?? '') : '', e.drawn ? JSON.stringify(e.drawn) : ''].join('|');
      let it = this.items.get(e.id);
      if (it && it.look !== look) { this.drop(e.id); it = undefined; }
      if (!it) { it = this.make(e, look); const into = onCreature(e) && this.over ? this.over : this.top && this.overTokens(e) ? this.top : root; it.node.label = e.id === AIM || e.id === AIM_RANGE ? e.id : 'sfx-effect'; this.items.set(e.id, it); into.addChild(it.node); }
      if (onCreature(e) && e.token) this.onTok.set(e.id, e.token);
      this.place(it, e, s, tok);
      this.reachMask(it, e, s, tok);
      // fading: in, out, and an instant effect's burst
      let a = e.alpha !== undefined && e.alpha < 1 ? Math.max(0.05, e.alpha) : 1;
      if (out.has(e.id)) { it.outAt ??= now; a *= Math.max(0, 1 - (now - it.outAt) / FADE_MS); animating = true; } else it.outAt = null;
      if (!e.lasting && it.drawn && it.pix?.look instanceof ShaderLook) animating = true;     // (HD: it times its own burst)
      else if (!e.lasting && it.drawn) {
        const t = Math.min(1, (now - e.started) / DRAWN_MS);
        a *= t < 0.18 ? t / 0.18 : t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
        if (it.pix) {
          // (pixels: it bursts or sweeps out from where it starts, its picture its own size throughout)
          const u = Math.min(1, t / 0.6); it.pix.reveal = u * u * (3 - 2 * u);
        } else if ((e.shape === 'cone' || e.shape === 'line') && it.rich) {
          // a cone or a line keeps its shape: it sweeps out from where it starts, a soft front easing to its end
          const u = Math.min(1, t / 0.75), ease = u * u * (3 - 2 * u);
          this.reveal(it, it.rich.geo.w * (0.08 + 1.25 * ease), u >= 1);
        } else {
          const grow = t < 0.55 ? 0.15 + 0.85 * (t / 0.55) : 1;
          // (on top of the scale that fits its picture to the area: a picture capped at 1024 pixels is scaled up a
          // lot on a big area or a map with big squares, and setting the scale outright shrank it to a patch)
          for (const sp of it.sprites as (PSprite & { sfxBase?: { x: number; y: number } })[]) {
            const k0 = sp.sfxBase ?? { x: 1, y: 1 };
            sp.scale.set(k0.x * grow, k0.y * (e.shape === 'cone' || e.shape === 'line' ? 1 : grow));
          }
          if (it.rich) it.rich.fx.scale.set(grow, e.shape === 'cone' || e.shape === 'line' ? 1 : grow);
        }
        animating = true;
      }
      // a lasting drawn area's own motion (breathing, pulsing…), as chosen for it
      let grown = 1;
      if (e.lasting && it.drawn && e.motion && !e.outline) {
        const mv = motionAt(e.motion, now / 1000);
        a *= mv.alpha; grown = e.shape === 'wall' ? 1 : mv.scale;
        if (mv.alpha !== 1 || mv.scale !== 1) animating = true;
      }
      if (e.lasting && Math.abs(it.node.scale.x - grown) > 0.0005) it.node.scale.set(grown, grown);
      if (Math.abs(it.node.alpha - a) > 0.002) it.node.alpha = a;
      keep.add(e.id);
    }
    for (const id of [...this.items.keys()]) if (!keep.has(id)) this.drop(id);
    if (animating) this.nudge();
    void instantMs;
  }

  private make(e: Effect, look: string): Item {
    const node = new this.kit.Container();
    node.eventMode = 'none';
    const it: Item = { node, look, sprites: [], textures: [], video: null, drawn: !e.file, outAt: null };
    if (e.file) {
      const file = e.file;
      const isVideo = /\.(webm|mp4)$/i.test(file);
      const feet = fromFeet(Number((/(\d+)\s*ft/i.exec(file) ?? [])[1] ?? 0) || 0);
      const learn = (w: number, h: number, ms: number) => { if (w > 0 && h > 0) artInfo.set(file, { aspect: w / h, feet, duration: ms, w, h, ft: Number((/(\d+)\s*ft/i.exec(file) ?? [])[1] ?? 0) || 0 }); };
      if (isVideo) {
        const v = createEl('video');
        v.muted = true; v.autoplay = true; v.playsInline = true; v.loop = e.lasting; v.preload = 'auto'; v.crossOrigin = 'anonymous';
        v.addEventListener('loadedmetadata', () => learn(v.videoWidth, v.videoHeight, v.duration * 1000));
        v.addEventListener('loadeddata', () => { if (it.video === v && !it.textures.length) this.videoTexture(it, v); }, { once: true });
        void blobUrl(this.read, file).then((u) => { if (u && it.video === v) { v.src = u; void v.play().catch(() => undefined); } });
        // each new frame: Atlas draws its canvas again
        const frames = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback?.bind(v);
        const onFrame = () => { if (!it.video) return; this.newFrame(it, v); if (frames) frames(onFrame); };
        if (frames) frames(onFrame); else v.addEventListener('timeupdate', () => { if (it.video) this.newFrame(it, v); });
        it.video = v;
      } else {
        const im = createEl('img');
        im.addEventListener('load', () => { learn(im.naturalWidth, im.naturalHeight, 0); if (this.items.get(e.id) === it && !it.textures.length) this.textureOf(it, im); });
        void blobUrl(this.read, file).then((u) => { if (u) im.src = u; });
      }
    }
    return it;
  }

  /**
   * An area along the grid shaped as a diamond or an octagon (the grid-areas setting on a map counting diagonals 10 ft
   * or 5-10-5): whatever it shows (its animation, Combat+'s look) kept inside that outline.
   */
  private reachMask(it: Item, e: Effect, s: Scale, tok: TokenAt | null): void {
    const kids = it.node.children ?? [];
    let m = kids.find((k) => k.label === 'sfx-reach-mask') as (PSprite & { sfxReach?: string }) | undefined;
    if (!e.reach || (e.shape !== 'radius' && e.shape !== 'emanation') || e.outline) {
      if (m) { (it.node as unknown as { mask: unknown }).mask = null; it.node.removeChild(m); m.destroy({ texture: true, textureSource: true }); }
      return;
    }
    const b = boxOf(e, s, tok, null);
    const poly = gridOutline(e, b) ?? [];
    // (made again when its outline changes: the squares inside its circle change with where it stands on the grid)
    const sig = `${e.reach}:` + poly.map((q) => `${Math.round(q.x / Math.max(1, b.w) * 512)},${Math.round(q.y / Math.max(1, b.w) * 512)}`).join(' ');
    if (!m || m.sfxReach !== sig) {
      if (m) { (it.node as unknown as { mask: unknown }).mask = null; it.node.removeChild(m); m.destroy({ texture: true, textureSource: true }); }
      const c = createEl('canvas'); c.width = 256; c.height = 256;
      const g = c.getContext('2d');
      const k = 254 / Math.max(1, b.w);
      if (g) { g.fillStyle = '#fff'; g.beginPath(); poly.forEach((p, n) => { if (n) g.lineTo(128 + p.x * k, 128 + p.y * k); else g.moveTo(128 + p.x * k, 128 + p.y * k); }); g.closePath(); g.fill(); }
      m = new this.kit.Sprite(this.kit.texture(c)) as PSprite & { sfxReach?: string };
      m.anchor.set(0.5); m.label = 'sfx-reach-mask'; m.sfxReach = sig;
      it.node.addChild(m); (it.node as unknown as { mask: unknown }).mask = m;
    }
    // (in the node's own frame: the node is at the area's middle, never turned along the grid)
    m.x = 0; m.y = 0; m.width = b.w; m.height = b.h;
  }

  /** Where an effect's sprites go: its box, its art fitted (a wall's copies along it). */
  private place(it: Item, e: Effect, s: Scale, tok: TokenAt | null): void {
    if (s.cell > 0) this.cellPx = s.cell;
    const info = e.file ? artInfo.get(e.file) : undefined;
    const tex = it.textures[0];
    if (e.file && !tex) return;                                     // its animation still loading
    if (e.shape === 'wall') {
      if (tex && e.file) this.placeWallArt(it, e, s, tok, tex, info);
      else this.placeDrawnWall(it, e, s, tok);
      return;
    }
    const b = boxOf(e, s, tok, info ? { aspect: info.aspect, feet: info.feet } : null);
    it.node.x = b.cx; it.node.y = b.cy; it.node.rotation = b.rot;
    if (!tex) {
      // drawn: made at its size (again when the size changes)
      const key = `${Math.round(b.w)}x${Math.round(b.h)}${e.coneRound ? 'r' : ''}`;
      const sp0 = it.sprites[0] as (PSprite & { sfxKey?: string }) | undefined;
      if (!sp0 || sp0.sfxKey !== key) {
        for (const sp of it.sprites) { it.node.removeChild(sp); sp.destroy({ texture: true, textureSource: true }); }
        this.undress(it);
        if (e.outline) {
          const canvas = drawnCanvas(e, b.w, b.h, (e.shape === 'radius' || e.shape === 'emanation') ? gridOutline(e, b) : null);
          const sp = new this.kit.Sprite(this.kit.texture(canvas)) as PSprite & { sfxKey?: string };
          sp.anchor.set(0.5); sp.sfxKey = key;
          // the picture has room round it for the glow: the shape itself is the box
          const padK = Math.max(b.w, b.h) * 0.08;
          sp.width = b.w + padK * 2; sp.height = b.h + padK * 2;
          (sp as PSprite & { sfxBase?: { x: number; y: number } }).sfxBase = { x: sp.scale.x, y: sp.scale.y };
          it.node.addChild(sp); it.sprites = [sp];
        } else {
          this.dress(it, e, geoOf(e, b.w, b.h, (e.shape === 'radius' || e.shape === 'emanation') ? gridOutline(e, b) : null), { x: 0, y: 0 });
          (it.sprites[0] as PSprite & { sfxKey?: string }).sfxKey = key;
        }
      }
      return;
    }
    if (!it.sprites.length) {
      const sp = new this.kit.Sprite(tex); sp.anchor.set(0.5); it.node.addChild(sp); it.sprites = [sp];
      // a cone: its art kept inside the cone (soft-edged), whatever shape its picture is
      if (e.shape === 'cone') {
        const m = new this.kit.Sprite(this.kit.texture(coneMask(!!e.coneRound, e.angle))); m.anchor.set(0.5); m.label = 'sfx-cone-mask';
        it.node.addChild(m); (sp as unknown as { mask: unknown }).mask = m;
      }
    }
    const sp = it.sprites[0];
    if (!sp) return;
    for (const m of it.node.children ?? []) if (m.label === 'sfx-cone-mask') { (m as unknown as PSprite).width = b.w * 1.04; (m as unknown as PSprite).height = b.h * 1.12; }
    // a JB2A ray or bolt: its shot from the caster's middle to the target's, scaled the same both ways (stretching
    // only its length squashes it)
    const rl = e.shape === 'line' && info?.w && info.h && info.ft ? rangedLayout(info.w, info.ft) : null;
    if (rl && info?.w && info.h) {
      const k = b.w / rl.span;
      sp.width = info.w * k; sp.height = info.h * k;
      sp.x = -b.w / 2 + (info.w / 2 - rl.start) * k; sp.y = 0;
      return;
    }
    // art with room round its picture: the picture fills the area (a cone to its full length)
    const fo = (e.shape === 'cone' || e.shape === 'line' || ((e.shape === 'radius' || e.shape === 'emanation') && !e.on)) ? fitOf(this.world.trim(e.file ?? ''), e.shape) : null;
    if (fo) {
      sp.width = b.w * fo.w / 100; sp.height = b.h * fo.h / 100;
      sp.x = (fo.l + fo.w / 2) / 100 * b.w - b.w / 2; sp.y = (fo.t + fo.h / 2) / 100 * b.h - b.h / 2;
    } else { sp.width = b.w; sp.height = b.h; sp.x = 0; sp.y = 0; }
  }

  /** A wall's art: copies along each stretch, overlapping (a ring's art once round it). */
  private placeWallArt(it: Item, e: Effect, s: Scale, tok: TokenAt | null, tex: PTexture, info?: { aspect: number }): void {
    let pieces = wallPieces(e, s, tok, true);
    const pts = wallPoints(e, tok);
    const ringArt = !!e.closed && /(ring|circle|sphere)/i.test(e.file ?? '') && pts.length > 2;
    if (ringArt) {
      const cx = pts.reduce((t, p) => t + p.x, 0) / pts.length, cy = pts.reduce((t, p) => t + p.y, 0) / pts.length;
      const r = Math.max(...pts.map((p) => Math.hypot(p.x - cx, p.y - cy)));
      const d = 2 * r + (pieces[0]?.h ?? 0);
      pieces = [{ cx, cy, w: d, h: d, rot: 0 }];
    }
    const OVER = 0.18;
    const want: { cx: number; cy: number; w: number; h: number; rot: number }[] = [];
    const last = pieces.length - 1;
    pieces.forEach((b0, i) => {
      let b = b0;
      if (!ringArt) {
        const ext = b.h * 0.15;
        const es = i > 0 || e.closed ? ext : 0, ee = i < last || e.closed ? ext : 0;
        const c = Math.cos(b.rot), si = Math.sin(b.rot), shift = (ee - es) / 2;
        b = { cx: b.cx + c * shift, cy: b.cy + si * shift, w: b.w + es + ee, h: b.h, rot: b.rot };
      }
      const tile = info && info.aspect > 0 ? b.h * info.aspect : b.w;
      const n = ringArt || !(info && info.aspect > 0) ? 1 : Math.max(1, Math.round((b.w - OVER * tile) / ((1 - OVER) * tile)));
      const len = n > 1 ? b.w / (n - (n - 1) * OVER) : b.w;
      const c = Math.cos(b.rot), si = Math.sin(b.rot);
      for (let k = 0; k < n; k++) {
        const along = -b.w / 2 + len / 2 + k * (1 - OVER) * len;
        want.push({ cx: b.cx + c * along, cy: b.cy + si * along, w: len, h: b.h, rot: b.rot });
      }
    });
    while (it.sprites.length < want.length) { const sp = new this.kit.Sprite(tex); sp.anchor.set(0.5); it.node.addChild(sp); it.sprites.push(sp); }
    while (it.sprites.length > want.length) { const sp = it.sprites.pop(); if (sp) { it.node.removeChild(sp); sp.destroy(); } }
    it.node.x = 0; it.node.y = 0; it.node.rotation = 0;
    want.forEach((w, i) => { const sp = it.sprites[i]; if (!sp) return; sp.x = w.cx; sp.y = w.cy; sp.rotation = w.rot; sp.width = w.w; sp.height = w.h; });
  }

  /** A wall drawn in its colours: one picture of the whole wall (made again when it changes). */
  private placeDrawnWall(it: Item, e: Effect, s: Scale, tok: TokenAt | null): void {
    const pts = wallPoints(e, tok);
    const thick = wallThickness(e, s, false);
    const key = JSON.stringify(pts.map((p) => [Math.round(p.x), Math.round(p.y)])) + thick.toFixed(1);
    const sp0 = it.sprites[0] as (PSprite & { sfxKey?: string }) | undefined;
    if (sp0 && sp0.sfxKey === key) return;
    for (const sp of it.sprites) { it.node.removeChild(sp); sp.destroy({ texture: true, textureSource: true }); }
    this.undress(it);
    it.node.x = 0; it.node.y = 0; it.node.rotation = 0;
    if (pts.length < 2) return;
    const geo = wallGeo(pts, thick, !!e.closed);
    this.dress(it, e, geo, { x: geo.cx, y: geo.cy });
    (it.sprites[0] as PSprite & { sfxKey?: string }).sfxKey = key;
  }

  /** The white pictures motes are made of, one of each kind (tinted as each is drawn). */
  private moteTex = new Map<MoteKind, PTexture>();
  private moteTexture(kind: MoteKind): PTexture {
    let t = this.moteTex.get(kind);
    if (!t) { t = this.kit.texture(moteCanvas(kind)); this.moteTex.set(kind, t); }
    return t;
  }

  /**
   * A drawn look on `it`: its body (glowing, in its colours), three pictures of what it's made of fading one into
   * the next, and its motes; all centred at `at` (in its node), the pictures `geo`'s size and its room for glow.
   */
  private dress(it: Item, e: Effect, geo: Geo, at: Point): void {
    const style = styleOf(e), pal = paletteOf(e, style);
    if (this.hd && !this.pixel && hasShader(style)) {
      const see = e.lasting && geo.kind !== 'wall' && (e.drawn?.see ?? (!OBSCURES.has(style) && AURAS.has(style)));
      const host = this.host();
      const opts = { instant: !e.lasting, see, onCreature: onCreature(e), seconds: DRAWN_MS / 1000, cellPx: this.cellPx, seed: e.id, tempo: e.drawn?.time ?? tempoOf(e.name), school: e.drawn?.sigil ?? e.school, mode: style === 'nature' ? e.drawn?.form ?? natureModeOf(e.name) : 0, bolt: e.bolt ? e.drawn?.bolt ?? (e.strike ? STRIKES.indexOf(e.strike) + 5 : boltKindOf(e.name, style)) : 0, mark: onCreature(e) ? (e.flourish ? 11 : e.drawn?.mark ?? markOf(e.name)) : 0, thing: !e.bolt && !e.flourish && !e.condition ? e.drawn?.thing ?? thingOf(e.name) : 0 };
      let look = new ShaderLook(geo, style, pal, { ...opts, ...(host ? { gl: host.gl } : {}) });
      // (its clock: from when it was cast, so a look made again part-way through carries on where it was)
      const t0 = performance.now() - Math.max(0, Date.now() - e.started);
      let tex = this.kit.texture(look.canvas);
      let into: [WebGLTexture | null, WebGLTexture | null] | undefined;
      if (look.direct && host) {
        // drawn in Atlas's context, straight into its sprites' textures (made, blank, the canvas's size)
        const gt = look.glow ? this.kit.texture(look.glow) : null;
        into = [host.glOf(tex), gt ? host.glOf(gt) : null];
        if (into[0]) { look.into_(into[0], into[1]); if (gt) this.direct.set(look, gt); }
        else { look.dispose(); look = new ShaderLook(geo, style, pal, opts); tex = this.kit.texture(look.canvas); into = undefined; }
      }
      look.draw(Math.max(0, (performance.now() - t0) / 1000));
      const sp = new this.kit.Sprite(tex); sp.anchor.set(0.5); sp.label = 'sfx-hd';
      sp.width = geo.w + geo.pad * 2; sp.height = geo.h + geo.pad * 2; sp.x = at.x; sp.y = at.y;
      it.node.addChild(sp); it.sprites = [sp];
      // the light it adds: a second picture over it, added, so it glows on a bright map as on a dark one
      let glowTex: PTexture | undefined;
      if (look.glow) {
        glowTex = this.direct.get(look) ?? this.kit.texture(look.glow);
        const gs = new this.kit.Sprite(glowTex); gs.anchor.set(0.5); gs.blendMode = 'add'; gs.label = 'sfx-hd-glow';
        gs.width = sp.width; gs.height = sp.height; gs.x = sp.x; gs.y = sp.y;
        it.node.addChild(gs); it.sprites.push(gs);
      }
      it.pix = { look, tex, t0, reveal: 1, glowTex, ...(into ? { into } : {}) };
      this.direct.delete(look);
      this.spin();
      return;
    }
    if (this.pixel) {
      const on = onCreature(e);
      const look = new PixelLook(geo, style, pal, { cell: this.cellPx / Math.max(2, this.pixelsPerSquare), instant: !e.lasting, see: e.lasting && !OBSCURES.has(style) && AURAS.has(style) && geo.kind !== 'wall', onCreature: on, icon: on ? iconOf(e, style) : null, seed: e.id });
      look.draw(0, e.lasting ? 1 : 0);
      // (its pixels kept square when scaled up: no smoothing)
      const tex = this.kit.texture({ resource: look.canvas, scaleMode: 'nearest' } as unknown as HTMLCanvasElement);
      try { const src = tex.source as { scaleMode?: string } | undefined; if (src) src.scaleMode = 'nearest'; } catch { /* as made */ }
      const sp = new this.kit.Sprite(tex); sp.anchor.set(0.5);
      sp.width = look.canvas.width * look.cell; sp.height = look.canvas.height * look.cell; sp.x = at.x; sp.y = at.y;
      it.node.addChild(sp); it.sprites = [sp];
      it.pix = { look, tex, t0: performance.now(), reveal: e.lasting ? 1 : 0 };
      this.spin();
      return;
    }
    const W = geo.w + geo.pad * 2, H = geo.h + geo.pad * 2;
    const sized = (sp: PSprite) => { sp.anchor.set(0.5); sp.width = W; sp.height = H; };
    // a lasting area that hides nothing (an aura, a ward, a zone) lets the floor and those in it show through
    const see = e.lasting && !OBSCURES.has(style) ? 0.55 : 1;
    const body = new this.kit.Sprite(this.kit.texture(bodyCanvas(geo, style, pal, see)));
    sized(body); body.x = at.x; body.y = at.y;
    (body as PSprite & { sfxBase?: { x: number; y: number } }).sfxBase = { x: body.scale.x, y: body.scale.y };
    it.node.addChild(body); it.sprites = [body];
    const fx = new this.kit.Container(); fx.eventMode = 'none'; fx.x = at.x; fx.y = at.y; fx.label = 'sfx-look';
    it.node.addChild(fx);
    const seed = seedOf(e.id);
    const details: PSprite[] = [];
    for (let i = 0; i < 3; i++) {
      const sp = new this.kit.Sprite(this.kit.texture(detailCanvas(geo, style, pal, seed + i * 7919)));
      sized(sp); sp.alpha = 0; if (DETAIL[style].add) sp.blendMode = 'add';
      fx.addChild(sp); details.push(sp);
    }
    const rng = rngOf(seed ^ 0x9e3779b9);
    const instant = !e.lasting;
    const motes: Rich['motes'] = [];
    for (const spec of MOTES[style]) {
      const tex = this.moteTexture(spec.kind);
      for (let n = Math.round(moteCount(geo, spec) * (onCreature(e) ? 0.5 : 1)); n > 0; n--) {
        const sp = new this.kit.Sprite(tex); sp.anchor.set(0.5); sp.alpha = 0; sp.tint = tintOf(moteColour(spec, pal, rng));
        if (spec.add) sp.blendMode = 'add';
        fx.addChild(sp); motes.push({ m: newMote(geo, spec, rng, !instant, instant), sp });
      }
    }
    it.rich = { style, pal, geo, fx, details, motes, rng, t0: performance.now(), last: 0, flickAt: 0, instant, soft: (onCreature(e) ? 0.5 : 1) * (see < 1 ? 0.6 : 1) };
    this.spin();
  }

  /** A soft round spot, white at its heart, clear at its edge: what a cone or line sweeping out shows through. */
  private revealTex: PTexture | null = null;
  /**
   * Shows a drawn cone or line only within `r` of where it starts (its point; a line's near end), the edge soft;
   * `done`: all of it again.
   */
  private reveal(it: Item, r: number, done: boolean): void {
    const rich = it.rich; if (!rich) return;
    let m = rich.mask;
    if (done) { if (m) { it.node.mask = null; it.node.removeChild(m); m.destroy(); rich.mask = undefined; } return; }
    if (!m) {
      if (!this.revealTex) {
        const c = createEl('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
        if (g) { const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128); rg.addColorStop(0, '#fff'); rg.addColorStop(0.72, '#fff'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 256, 256); }
        this.revealTex = this.kit.texture(c);
      }
      m = new this.kit.Sprite(this.revealTex); m.anchor.set(0.5); m.label = 'sfx-reveal';
      m.x = rich.fx.x - rich.geo.w / 2; m.y = rich.fx.y;
      it.node.addChild(m); it.node.mask = m; rich.mask = m;
    }
    m.width = m.height = Math.max(1, r * 2);
  }

  /** Takes a drawn look's moving parts off (made again with its body). */
  private undress(it: Item): void {
    if (it.pix?.look instanceof ShaderLook) it.pix.look.dispose();
    it.pix = undefined;
    const r = it.rich; if (!r) return;
    if (r.mask) { it.node.mask = null; it.node.removeChild(r.mask); r.mask.destroy(); }
    it.rich = undefined;
    for (const sp of r.details) sp.texture.destroy(true);
    r.fx.parent?.removeChild(r.fx);
    r.fx.destroy({ children: true });
  }

  /** The loop that moves drawn looks, while there are any (each frame asks Atlas to draw again). */
  private raf = 0;
  private spin(): void {
    if (this.raf) return;
    const step = () => {
      this.raf = 0;
      // (Atlas asked to draw again only when a look changed: a lasting HD one changes 30 times a second, or fewer
      // with many out; every frame, Atlas drew its whole map, lighting and all, twice as often as needed)
      this.changed = false;
      if (this.animateLooks(performance.now())) { if (this.changed) this.nudge(); this.raf = window.requestAnimationFrame(step); }
    };
    this.raf = window.requestAnimationFrame(step);
  }

  /** Whether a look changed this frame (so Atlas should draw again). */
  private changed = false;
  /** Moves every drawn look on to `now`; whether any are left to move. */
  private animateLooks(now: number): boolean {
    // (every look drawn in Atlas's context this frame inside one save and restore of its state)
    // (their textures looked up first, outside it: Pixi may bind a texture making it, and keeps its own note of that)
    const h = this.host();
    let direct = false;
    if (h) for (const it of this.items.values()) {
      const px = it.pix;
      if (!px?.into || !(px.look instanceof ShaderLook) || it.node.destroyed) continue;
      direct = true;
      const now2: [WebGLTexture | null, WebGLTexture | null] = [h.glOf(px.tex), px.glowTex ? h.glOf(px.glowTex) : null];
      if (now2[0] && (now2[0] !== px.into[0] || now2[1] !== px.into[1])) { px.into = now2; px.look.into_(now2[0], now2[1]); }
    }
    if (h && direct) { let r = false; keepAll(h.gl, () => { r = this.animateLooks1(now); }); return r; }
    return this.animateLooks1(now);
  }
  private animateLooks1(now: number): boolean {
    let any = false;
    for (const it of this.items.values()) {
      if (it.pix && !it.node.destroyed) {
        any = true;
        const px = it.pix;
        if (px.into && px.look instanceof ShaderLook) {
          // drawn in Atlas's context: into its textures (found again above: Atlas may have made one afresh), nothing uploaded
          if (px.look.draw((now - px.t0) / 1000, px.reveal)) this.changed = true;
          continue;
        }
        if (px.look.draw((now - px.t0) / 1000, px.reveal)) { px.tex.source?.update?.(); px.glowTex?.source?.update?.(); this.changed = true; }
        continue;
      }
      const r = it.rich; if (!r || it.node.destroyed) continue;
      any = true; this.changed = true;
      const dt = r.last ? Math.min(0.1, (now - r.last) / 1000) : 0; r.last = now;
      const t = (now - r.t0) / 1000;
      // its detail: one picture into the next (lightning: a new bolt now and then); round ones turn slowly
      const m = DETAIL[r.style];
      if (!m.flicker || now >= r.flickAt) {
        r.alphas = detailAlphas(r.style, t, r.rng, m.flicker ? r.alphas : undefined);
        if (m.flicker) r.flickAt = now + 50 + r.rng() * 90;
      }
      const round = r.geo.kind === 'round';
      r.details.forEach((sp, i) => {
        const a = (r.alphas?.[i] ?? 0) * r.soft;
        if (Math.abs(sp.alpha - a) > 0.004) sp.alpha = a;
        // (a picture faded out isn't drawn at all: each is a whole area's worth of blending)
        const shown = a > 0.004; if (sp.visible !== shown) sp.visible = shown;
        if (round && m.turn) sp.rotation = m.turn * t * (i === 1 ? -0.7 : 1) + i * 2.1;
      });
      // its motes: on their way, and new ones where old ones end
      for (const o of r.motes) {
        let look = stepMote(o.m, dt, r.rng);
        if (!look) { o.m = newMote(r.geo, o.m.spec, r.rng, false); look = { alpha: 0, scale: o.m.spec.grow?.[0] ?? 1 }; }
        const mm = o.m, sp = o.sp;
        sp.x = mm.x; sp.y = mm.y;
        sp.rotation = mm.spec.aim ? Math.atan2(mm.vy, mm.vx) : mm.rot;
        const px = mm.size * look.scale;
        sp.width = mm.spec.aim ? px * 3 : px; sp.height = px;
        sp.alpha = look.alpha * (mm.spec.add ? 0.9 : 0.75) * (mm.spec.alpha ?? 1) * r.soft;
        const shown = sp.alpha > 0.004; if (sp.visible !== shown) sp.visible = shown;
      }
    }
    return any;
  }

  /** Drops an effect (made again when next painted). */
  drop(id: string): void {
    const it = this.items.get(id); if (!it) return;
    this.items.delete(id);
    if (it.video) { const v = it.video; it.video = null; v.pause(); v.removeAttribute('src'); v.load(); }
    this.undress(it);
    const drawn = it.drawn || !it.textures.length;
    it.node.parent?.removeChild(it.node);
    it.node.destroy({ children: true, texture: drawn, textureSource: drawn });
    for (const t of it.textures) t.destroy(true);
  }

  /** Everything off the map. */
  stop(): void {
    for (const id of [...this.items.keys()]) this.drop(id);
    if (this.raf) { window.cancelAnimationFrame(this.raf); this.raf = 0; }
    for (const t of this.moteTex.values()) t.destroy(true);
    this.moteTex.clear();
    this.revealTex?.destroy(true); this.revealTex = null;
    this.unprobe?.(); this.unprobe = null; this.probe = null;
    if (this.root) { this.root.parent?.removeChild(this.root); this.root.destroy({ children: true }); this.root = null; }
    if (this.over) { this.over.parent?.removeChild(this.over); this.over.destroy({ children: true }); }
    if (this.top) { this.top.parent?.removeChild(this.top); this.top.destroy({ children: true }); }
    this.top = null;
    this.box = null; this.over = null; this.onTok.clear();
  }
}
