import { SIGILS_PNG } from './sigils';
import { HAND_PNG } from './handShape';
// Combat+ (HD): looks drawn on the graphics card, live, by a small program for each kind of spell (a shader). Nothing
// to download: each is a few kilobytes of code, and no two casts come out the same.
//
// How it works:
//   - One WebGL canvas, shared by every effect (a browser allows only a few), draws each effect in turn; each effect
//     keeps its own small 2D canvas, which the painter hands to Atlas's map as a picture, as a video's frames are.
//   - An effect's shape (a burst, a cone, a line, a cube, a wall) is turned once into a small picture of numbers, its
//     field: whether each point is inside it, how far it is from where the spell starts, which way across it lies,
//     and how deep inside it is. Each kind's program reads that field, so one program draws every shape.
//   - Where WebGL 2 isn't there, or a kind has no program yet, the painter draws the Smooth look instead.

import type { Geo, Palette, Style } from './looks';
import type { Strike } from './geometry';
import { seedOf, STYLES } from './looks';

export interface ShaderOpts {
  /** Atlas's own graphics context (WebGL2): drawn there, straight into the textures its sprites show. Without it, on
   * Combat+'s own canvas and copied out each frame (much slower beside Atlas's lighting). */
  gl?: WebGL2RenderingContext;
  /** Going off in a moment (bursting or sweeping out, then gone): not lasting. */
  instant: boolean;
  /** A lasting area that hides nothing (an aura, a ward): the floor shows through, its edge the brightest. */
  see: boolean;
  /** On a creature: its token must still show. */
  onCreature: boolean;
  /** How long it goes off for (instant), seconds. */
  seconds: number;
  /** World pixels to a grid square. */
  cellPx: number;
  seed: string;
  /** How its time runs: 1 as usual, 2 twice as fast, -1 backwards, 0 held still (time spells: Haste, Slow, Time Stop). */
  tempo?: number;
  /** Its spell's school of magic: its sigil, drawn by ward and arcane looks. */
  school?: string;
  /** Which of its kind's forms (nature: 0 overgrowth, 1 vines, 2 thorns, 3 flowers, 4 grass). */
  mode?: number;
  /** A bolt shot at one creature, and how it flies (see boltKindOf); 0 or none: not a bolt. */
  bolt?: number;
  /** A mark on a creature (see markOf); 0 or none: its kind's own look. */
  mark?: number;
  /** A thing it conjures (see thingOf); 0 or none: its kind's own look. */
  thing?: number;
}

// ---- the programs ----

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

/** What every program shares: its inputs, noise, and reading the field. */
const COMMON = `#version 300 es
precision highp float;
uniform sampler2D uField;   // r: inside, g: from where it starts (0..1), b: across (0..1), a: depth (0.5 its edge, 1 its heart, 0 as far out)
uniform float uT;           // seconds since it began
uniform float uP;           // 0..1 through an instant one; -1: lasting
uniform float uSeed;
uniform vec2  uRes;         // its canvas, pixels
uniform float uUnit;        // canvas pixels to a grid square
uniform vec2  uOrigin;      // where it starts, canvas pixels
uniform float uFar;         // how far it reaches from there, canvas pixels
uniform int   uKind;        // 0 round, 1 box, 2 cone, 3 line, 4 wall
uniform float uSee;         // 1: a see-through lasting area
uniform float uOn;          // 1: on a creature
uniform vec3  uCore, uEdge, uHot, uDeep;
uniform float uTempo;       // how its time runs (time spells): 1 as usual, below 0 backwards, 0 held
uniform int uZ;             // always 0: added to every loop's length, so the Windows shader compiler can't copy
                            // a loop out pass by pass (it did, everywhere: a look took seconds to make, the map stopped)
uniform float uClosed;      // a wall that's a ring (it ends where it began): 1
uniform float uAlong;       // a wall's length, canvas pixels (its field's b: how far along it, 0..1)
uniform float uMode;        // which of its kind's forms (nature: 0 overgrowth, 1 vines, 2 thorns, 3 flowers, 4 grass)
uniform sampler2D uSigils;  // the schools' icons, side by side
uniform float uSigilsOn;    // 1 once they have loaded
uniform sampler2D uHandTex; // the great hand's shape (its edge, lines, shading)
uniform float uHandOn;      // 1 once it has loaded
uniform float uBolt;        // a bolt shot at one creature: 1 an orb, 2 a beam, 3 darts, 4 lightning; a weapon's 5 slash,
                            // 6 thrust, 7 smash, 8 claw, 9 bite, 10 arrow, 11 thrown, 12 crossbow bolt, 13 bullet (0: not a bolt)
uniform float uThing;       // a thing it conjures (see thingOf; 0: none)
uniform float uMark;        // a mark on a creature (see markOf; 0: none)
uniform float uFam;         // its kind (its place in the list of them: fire 0, cold 1 …)
uniform float uSchool;      // its school's sigil: 0 abjuration … 7 transmutation; -1 none        // 0: its colour over the map; 1: the light it adds (drawn added, so it glows on a bright map too)
layout(location = 0) out vec4 outColor;   // its colour over the map
layout(location = 1) out vec4 outLight;   // the light it adds (drawn added, so it glows on a bright map too)

float hash1(float n) { return fract(sin(n) * 43758.5453123); }
vec3 hash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(dot(hash3(i), f), dot(hash3(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
                 mix(dot(hash3(i + vec3(0,1,0)), f - vec3(0,1,0)), dot(hash3(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
             mix(mix(dot(hash3(i + vec3(0,0,1)), f - vec3(0,0,1)), dot(hash3(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
                 mix(dot(hash3(i + vec3(0,1,1)), f - vec3(0,1,1)), dot(hash3(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5 + uZ; i++) { s += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 3 + uZ; i++) { s += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }

vec4 field(vec2 px) { return textureLod(uField, px / uRes, 0.0); }
// where a canvas pixel is, in grid squares
vec2 sq(vec2 px) { return px / uUnit; }
// ---- shared by every kind: where this pixel is, and how far through it is ----
vec2 PX; vec4 FLD; float INSIDE, G, ACROSS, SD, DEPTH, R, T, TIME, S; vec2 REL, DIR; bool LAST;
void setup() {
  PX = gl_FragCoord.xy; FLD = field(PX);
  INSIDE = FLD.r; G = FLD.g; ACROSS = FLD.b; SD = FLD.a * 2.0 - 1.0; DEPTH = max(SD, 0.0);
  if (uKind == 4) {
    // a ring wall's start meets its end: how far along it, blended between its four nearest points the short way
    // round (blended straight, 'the very end' and 'the very start' made a line of the middle across it)
    vec2 sz = vec2(textureSize(uField, 0)), tp = PX / uRes * sz - 0.5, f = fract(tp); ivec2 b = ivec2(floor(tp));
    ivec2 hi = ivec2(sz) - 1;
    float b00 = texelFetch(uField, clamp(b, ivec2(0), hi), 0).b, b10 = texelFetch(uField, clamp(b + ivec2(1, 0), ivec2(0), hi), 0).b;
    float b01 = texelFetch(uField, clamp(b + ivec2(0, 1), ivec2(0), hi), 0).b, b11 = texelFetch(uField, clamp(b + ivec2(1, 1), ivec2(0), hi), 0).b;
    b10 -= floor(b10 - b00 + 0.5); b01 -= floor(b01 - b00 + 0.5); b11 -= floor(b11 - b00 + 0.5);
    ACROSS = fract(mix(mix(b00, b10, f.x), mix(b01, b11, f.x), f.y));
  }
  REL = PX - uOrigin; R = length(REL) / max(uFar, 1.0); DIR = length(REL) > 0.0 ? REL / length(REL) : vec2(0.0);
  LAST = uP < 0.0; T = LAST ? 0.5 : uP; TIME = uT; S = uSeed * 17.0;
}
// along a wall, in squares (0 at its start); and across it, in squares off its middle line (either side)
float alongWall() {
  float a = ACROSS * uAlong / uUnit;
  // a ring: folded back on itself halfway round, so its end meets its start with nothing to tell them apart
  if (uClosed > 0.5) { float hl = 0.5 * uAlong / uUnit; a = hl - abs(a - hl); }
  return a;
}
float acrossWall() { float r = INSIDE > 0.5 ? INSIDE - 0.55 : INSIDE; return G * 6.0 * uFar / uUnit * (r < 0.225 ? -1.0 : 1.0); }
// a wall, top-down: along it and off its middle line (either side), in squares; and half its thickness
vec2 wallUV() { return vec2(alongWall(), acrossWall()); }
float wallHalf() { return max(uFar / uUnit, 0.08); }
// an instant one bursting or sweeping out from where it starts: how far it has got (lasting: all the way)
float reach(float speed) { return LAST ? 1.2 : 1.0 - exp(-T * speed); }
// shown where it has reached, soft at its front
float front(float at, float soft) { return smoothstep(at + soft, at - soft, G); }
// inside its shape, 'soft' of its depth soft at the edge (ragged by 'wob')
float shape(float soft, float wob) { return smoothstep(-soft, soft, SD + wob); }
// an instant one's opacity over its time: in quickly, out at the end
float life(float inAt, float outFrom) { return LAST ? 1.0 : smoothstep(0.0, inAt, T) * (1.0 - smoothstep(outFrom, 1.0, T)); }
// a see-through lasting area (an aura) or one on a creature: its edge bright, its middle faint
float aura(float mid) { return (uSee > 0.5 || uOn > 0.5) ? mix(mid, 1.0, smoothstep(0.55, 0.05, DEPTH)) : 1.0; }
// cells: (distance to the nearest point, to the next nearest), and the nearest's own number
vec3 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 o = vec2(float(x), float(y)); vec2 h = fract(sin(vec2(dot(i + o, vec2(127.1, 311.7)), dot(i + o, vec2(269.5, 183.3)))) * 43758.5453);
    vec2 r = o + h - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h.x; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
float ridge(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4 + uZ; i++) { s += a * (1.0 - abs(noise(p))); p = p * 2.1 + vec3(3.1, 1.7, 5.3); a *= 0.5; } return s; }
// a point of light, 'r' canvas pixels
float spot(vec2 p, float r) { vec2 d = PX - p; return exp(-dot(d, d) / (r * r)); }
// a random point inside its shape (n: which), canvas pixels
vec2 somewhere(float n) {
  float a = hash1(n * 1.31) * 6.2831853, d = sqrt(hash1(n * 2.71));
  if (uKind == 2) { float u = sqrt(hash1(n * 2.71)); return uOrigin + vec2(u, (hash1(n * 4.4) - 0.5) * u * 0.9) * uFar; }
  if (uKind == 3) return uOrigin + vec2(hash1(n * 2.71), (hash1(n * 4.4) - 0.5) * 0.06) * uFar;
  if (uKind == 1) return uOrigin + vec2(hash1(n * 2.71) - 0.5, hash1(n * 4.4) - 0.5) * uFar * 1.35;
  return uOrigin + vec2(cos(a), sin(a)) * d * uFar * ((uOn > 0.5 || uSee > 0.5) ? 1.0 : 0.95);
}
// motes: one in some cells of a grid 'sp' canvas pixels across, each living 'cycle' seconds (staggered) and drifting
// 'drift' cells over its life; (brightness here, how far through its life). Any shape, walls too: masked by the field.
vec2 motes(float sp, float size, vec2 drift, float cycle, float chance) {
  vec2 c = PX / sp, i = floor(c); float best = 0.0, ph = 0.0;
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = i + vec2(float(x), float(y));
    float h = fract(sin(dot(id, vec2(12.9898, 78.233)) + uSeed * 31.0) * 43758.5453);
    if (h > chance) continue;
    float h2 = fract(h * 13.7), h3 = fract(h * 71.3);
    float life = fract(TIME / (cycle * (0.7 + 0.6 * h2)) + h3);
    vec2 p = id + vec2(fract(h * 5.1), fract(h * 9.7)) + drift * life;
    float d = length(c - p) * sp;
    float k = exp(-d * d / (size * size)) * sin(3.14159 * life);
    if (k > best) { best = k; ph = life; }
  }
  return vec2(best, ph);
}
// a jagged bolt from 'a' to 'b' (canvas pixels), 'n' its pattern (change it to re-strike): how close this pixel is
float bolt(vec2 a, vec2 b, float n, float rough, float width) {
  vec2 ab = b - a; float L = max(length(ab), 1.0); vec2 d = ab / L, nrm = vec2(-d.y, d.x);
  vec2 rel = PX - a; float u = dot(rel, d) / L, v = dot(rel, nrm);
  if (u < -0.02 || u > 1.02) return 0.0;
  float env = sin(3.14159 * clamp(u, 0.0, 1.0));
  float path = (noise(vec3(u * 7.0, n, 1.3)) * 0.7 + noise(vec3(u * 23.0, n, 7.1)) * 0.3) * rough * L * env;
  float dd = abs(v - path);
  return exp(-dd / width) + 0.6 * exp(-dd / (width * 7.0));
}
// a hexagon grid: how near this point is to a cell's edge (0 on it), and the cell's own number
vec2 hexes(vec2 p) {
  const vec2 k = vec2(1.0, 1.7320508);
  vec2 a = mod(p, k) - k * 0.5, b = mod(p - k * 0.5, k) - k * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 id = p - g;
  vec2 q = abs(g);
  float e = 0.5 - max(dot(q, normalize(k)), q.x);
  return vec2(e, fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453));
}
// a ring of runes round where it starts, 'at' of its reach out, turning: how much this pixel is a rune's stroke
float runes(float at, float width, float count, float turn) {
  if (uKind != 0 && uKind != 1) return 0.0;
  float ang = atan(REL.y, REL.x) / 6.2831853 + 0.5 + turn;
  float seg = floor(ang * count), f = fract(ang * count);
  float h = hash1(seg + S * 3.0);
  float band = smoothstep(width, width * 0.6, abs(R - at));
  float edge = smoothstep(width * 0.18, 0.0, abs(abs(R - at) - width * 0.85));
  // each rune: a few strokes, across and along the band
  float x = (R - at) / width;
  float s1 = smoothstep(0.12, 0.0, abs(f - 0.25 - 0.5 * h)) * step(abs(x), 0.55);
  float s2 = smoothstep(0.09, 0.0, abs(x - (h - 0.5) * 0.8)) * step(0.2, f) * step(f, 0.8) * step(0.35, fract(h * 7.0));
  float s3 = smoothstep(0.08, 0.0, abs(f - 0.5)) * step(abs(x - 0.3 * (fract(h * 3.0) - 0.5)), 0.35);
  return max(edge, band * max(s1, max(s2, s3)) * step(0.15, f) * step(f, 0.85));
}
// soft rays out from where it starts, n of them, turning: 0..1 (no seam where the angle wraps: they come round whole)
float rayN(float n, float turn) { float a = atan(REL.y, REL.x) + turn * 6.2831853; return 0.5 + 0.5 * (sin(a * n) * 0.6 + sin(a * floor(n * 1.6) + 1.3) * 0.4); }
// rays of light out from where it starts, turning slowly
float rays(float count, float sharp, float turn) {
  float ang = atan(REL.y, REL.x) + turn;
  float r1 = pow(0.5 + 0.5 * sin(ang * count + noise(vec3(ang * 2.0, TIME * 0.3, S)) * 2.0), sharp);
  float r2 = pow(0.5 + 0.5 * sin(ang * count * 1.7 - TIME * 0.4 + 1.3), sharp * 1.5);
  return max(r1, r2 * 0.7);
}
// along a cone or line (squares from where it starts) and across it (squares off its middle): it points along +x
vec2 jet() { return REL / uUnit; }
// a wall's own shape a little below this point (flames lick up from it, drips hang down): its signed depth there
float wallBelow(float by) { return field(PX - vec2(0.0, by)).a * 2.0 - 1.0; }
// a jagged run of peaks along x (ice, rock)
float jag3(float x) { float i = floor(x), f = fract(x); return mix(hash1(i * 1.7 + S), hash1((i + 1.0) * 1.7 + S), f) * 2.0 - 1.0; }
// lines: how near this point is to a segment, and to a ring
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float ringD(vec2 p, vec2 c, float r) { return abs(length(p - c) - r); }
/**
 * A school's sigil, p from -1 to 1 across it: how much this point is its strokes. Combat+'s own sigils, one for each
 * school (an unknown school: a small ring).
 */
float sigilDrawn(vec2 p, float which, float w) {
  float d = 9.0;
  if (which < -0.5) { // not known: a small ring
    d = ringD(p, vec2(0.0), 0.18);
  } else if (which < 0.5) { // abjuration: a shield, a bar down it
    d = min(seg(p, vec2(-0.5, 0.55), vec2(0.5, 0.55)), min(seg(p, vec2(-0.5, 0.55), vec2(-0.5, 0.0)), seg(p, vec2(0.5, 0.55), vec2(0.5, 0.0))));
    d = min(d, min(seg(p, vec2(-0.5, 0.0), vec2(0.0, -0.65)), seg(p, vec2(0.5, 0.0), vec2(0.0, -0.65))));
    d = min(d, seg(p, vec2(0.0, 0.38), vec2(0.0, -0.32)));
  } else if (which < 1.5) { // conjuration: a triangle rising from a line, a point above it
    d = min(seg(p, vec2(0.0, 0.42), vec2(-0.5, -0.38)), min(seg(p, vec2(0.0, 0.42), vec2(0.5, -0.38)), seg(p, vec2(-0.62, -0.5), vec2(0.62, -0.5))));
    d = min(d, ringD(p, vec2(0.0, 0.66), 0.06));
  } else if (which < 2.5) { // divination: a pupil in a ring of eight rays
    d = ringD(p, vec2(0.0), 0.22);
    for (int k = 0; k < 8 + uZ; k++) { float a = float(k) * 0.785398; d = min(d, seg(p, vec2(cos(a), sin(a)) * 0.38, vec2(cos(a), sin(a)) * (k % 2 == 0 ? 0.68 : 0.55))); }
  } else if (which < 3.5) { // enchantment: two rings bound together
    d = min(ringD(p, vec2(-0.2, 0.0), 0.36), ringD(p, vec2(0.2, 0.0), 0.36));
  } else if (which < 4.5) { // evocation: a diamond throwing out four rays
    vec2 q = abs(p); d = abs(q.x + q.y - 0.36) * 0.7071;
    d = min(d, min(min(seg(p, vec2(0.0, 0.46), vec2(0.0, 0.72)), seg(p, vec2(0.0, -0.46), vec2(0.0, -0.72))), min(seg(p, vec2(0.46, 0.0), vec2(0.72, 0.0)), seg(p, vec2(-0.46, 0.0), vec2(-0.72, 0.0)))));
  } else if (which < 5.5) { // illusion: a crescent and the dot it hides
    float outer = length(p) - 0.55, cut = length(p - vec2(0.22, 0.12)) - 0.45;
    d = abs(max(outer, -cut)); d = min(d, ringD(p, vec2(0.22, 0.12), 0.05));
  } else if (which < 6.5) { // necromancy: a ring on a staff, a crossbar
    d = min(ringD(p, vec2(0.0, 0.38), 0.2), min(seg(p, vec2(0.0, 0.18), vec2(0.0, -0.66)), seg(p, vec2(-0.32, -0.2), vec2(0.32, -0.2))));
  } else { // transmutation: two triangles meeting point to point
    d = min(min(seg(p, vec2(-0.45, 0.58), vec2(0.45, 0.58)), min(seg(p, vec2(-0.45, 0.58), vec2(0.0, 0.0)), seg(p, vec2(0.45, 0.58), vec2(0.0, 0.0)))),
            min(seg(p, vec2(-0.45, -0.58), vec2(0.45, -0.58)), min(seg(p, vec2(-0.45, -0.58), vec2(0.0, 0.0)), seg(p, vec2(0.45, -0.58), vec2(0.0, 0.0)))));
  }
  return smoothstep(w, w * 0.35, d);
}
// a school's icon (Wizards of the Coast's, from the strip of them), 'p' across it -1..1 (up is up); 'which' the school
// (0 abjuration … 7 transmutation; below 0: not known, a small ring). Until the strip has loaded, drawn sigils.
float sigil(vec2 p, float which, float w) {
  if (which < -0.5 || uSigilsOn < 0.5) return sigilDrawn(p, which, w);
  vec2 uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return textureLod(uSigils, vec2((floor(which + 0.5) + uv.x) / 8.0, uv.y), 0.0).r;
}
// a ring of the eight schools' sigils round where it starts, at 'at' of its reach, 'size' across, turning
float sigilRing(float at, float size, float turn) {
  float ang = atan(REL.y, REL.x) / 6.2831853 + 0.5 + turn;
  float n = 8.0, k = floor(ang * n + 0.5);
  float a = (k / n - 0.5 - turn) * 6.2831853;
  vec2 c = vec2(cos(a), sin(a)) * at;
  vec2 p = (REL / max(uFar, 1.0) - c) / size;
  // each upright as you look at it
  return sigil(p, mod(k, 8.0), 0.075);
}
// a strip of the schools' sigils along x (one a square long), y across (-0.5 to 0.5)
float sigilStrip(vec2 uv) { float cell = floor(uv.x); vec2 p = vec2(fract(uv.x) - 0.5, uv.y) / 0.42; return sigil(p, mod(cell, 8.0), 0.08); }
// a strip of glyphs along x (a cell a square long), y across it (-0.5 to 0.5): how much this point is a stroke
float glyphs(vec2 uv, float w) {
  float cell = floor(uv.x), f = fract(uv.x) - 0.5, y = uv.y;
  float h = hash1(cell * 7.3 + S * 3.0);
  if (h < 0.12) return 0.0;
  float d = 9.0;
  d = min(d, seg(vec2(f, y), vec2(-0.25 + 0.2 * fract(h * 3.0), 0.3), vec2(-0.25 + 0.2 * fract(h * 3.0), -0.3)));
  if (fract(h * 5.0) > 0.4) d = min(d, seg(vec2(f, y), vec2(-0.25, 0.3 * (fract(h * 11.0) - 0.5)), vec2(0.25, 0.3 * (fract(h * 13.0) - 0.5))));
  if (fract(h * 7.0) > 0.5) d = min(d, ringD(vec2(f, y), vec2(0.15, 0.0), 0.12));
  if (fract(h * 17.0) > 0.55) d = min(d, seg(vec2(f, y), vec2(0.05, -0.3), vec2(0.25, 0.3)));
  return smoothstep(w, w * 0.35, d);
}
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
// premultiplied, as Atlas's map draws
// (soft at the picture's own edges, so nothing ever shows its square)
float edgeFade() {
  vec2 len = vec2(0.05 * min(uRes.x, uRes.y));
  if (uRes.y < uRes.x * 0.35 && uBolt < 0.5) len.y = uRes.y * 0.38;   // a thin one (a line): its glow fades before its edge
  vec2 e = min(gl_FragCoord.xy, uRes - gl_FragCoord.xy) / len;
  float f = clamp(min(e.x, e.y), 0.0, 1.0);
  return f * f * (3.0 - 2.0 * f);
}
// its colour, laid over the map (pass 0); and the light it adds on top (pass 1), which glows on any map
void emit2(vec3 c, float a, vec3 light) {
  float f = edgeFade();
  vec3 l = clamp(light, 0.0, 1.0) * f; outLight = vec4(l, max(l.r, max(l.g, l.b)));
  a = clamp(a, 0.0, 1.0) * f;
  outColor = vec4(min(c, vec3(1.0)) * a, a);
}
void emit(vec3 c, float a) { emit2(c, a, vec3(0.0)); }
`;

/** Fire: a ball that bursts out white-hot, churns, cools to red and smoke; or flames that keep burning. */
/** The shared volume (fire's way of drawing, for the other kinds to build on). */
const VOL = `
vec3 vramp(float h);
// ---- the volume: churning, self-shaded billows, as fire is drawn; every kind builds on it ----
// (a kind writes vramp(h): its colour for a heat 0..1, dark to white-hot; then sets these and calls volume())
float vTurb = 0.42;      // billow size: higher, smaller billows
float vWarp = 1.6;       // how much they roll over
float vSpeed = 1.0;      // how fast they churn
float vRise = 0.12;      // lasting: how fast they drift
float vSharp = 1.8;      // as it cools, how much it breaks into cells
float vRag = 0.30;       // how ragged its edge
float vGrow = 11.0;      // instant: how fast it bursts out
float vDense = 0.62;     // instant: when it stops being solid
float vCoolAt = 0.95;    // instant: by when it has cooled
float vCooled = 0.30;    // its heat, cooled (1: never cools)
float vLastHeat = 0.75;  // a lasting one's heat
float vFlash = 0.9;      // the flash at its heart, early on
float vSmoke = 1.0;      // how much smoke it leaves
vec3 vSmokeCol = vec3(0.09, 0.08, 0.075);
float vRing = 1.0;       // a blast ring as it bursts
float vSwirl = 0.0;      // turning round its heart as it goes
float vLight = 0.35;     // the light it adds
float vFacet = 0.0;      // broken into facets, like ice
float vFlicker = 0.15;   // a lasting one's flicker
float vSoft = 0.0;       // how see-through its middle (0 solid)
float vHeatMul = 1.0;    // how hot overall (lower: less of it white)
struct Vol { vec3 col; float a; vec3 light; float heat; float body; float n; float n2; float front; };

// a burst, a cube, a lasting area, an aura, one on a creature
Vol volBurst() {
  Vol v;
  vec2 px = PX; float g = G, sd = SD, depth = DEPTH, r = R;
  bool lasting = LAST; float t = lasting ? 0.55 : T, time = TIME * vSpeed;
  float dense = lasting ? 0.55 : 1.0 - smoothstep(0.18, vDense, t);
  float cool = lasting ? 0.25 : smoothstep(0.18, vCoolAt, t);
  vec2 rel = REL;
  if (vSwirl != 0.0) { float an = vSwirl * (lasting ? TIME * 0.15 : t) * (1.2 - min(r, 1.0)); rel = mat2(cos(an), -sin(an), sin(an), cos(an)) * rel; }
  float grow = lasting ? 1.05 : (1.0 - exp(-t * vGrow)) * 1.02 + 0.05 * smoothstep(0.35, 1.0, t);
  vec3 q = lasting ? vec3(sq(uOrigin + rel) * vTurb + vec2(0.0, -time * vRise), time * 0.45 + S)
                   : vec3(sq(rel) * vTurb / (0.45 + 0.55 * min(grow, 1.0)), t * 6.2 * vSpeed + S);
  vec2 warp = vec2(fbm3(q + vec3(0.0, 0.0, 4.0)), fbm3(q + vec3(5.2, 1.3, 7.0)));
  float n = fbm(q + vec3(warp * vWarp, 0.0));
  float n2 = fbm3(vec3(sq(uOrigin + rel) * vTurb * 2.6, (lasting ? time * 1.4 : t * 9.6 * vSpeed) + S) + vec3(warp, 0.0));
  // (ragged only while it bursts out; once out, or lasting, its edge is its shape's own: a true circle)
  float settle = (uKind == 0 || uKind == 1) ? (lasting ? 1.0 : smoothstep(0.80, 1.0, grow)) : 0.0;
  float front = grow * (1.0 + mix(vRag * n + vRag * 0.5 * n2, 0.45, settle));
  float body = smoothstep(front, front * mix(0.72, 0.86, dense), g);
  body *= smoothstep(-0.04, mix(0.08, 0.03, settle), sd + mix(0.10 * n + 0.06 * n2, 0.0, settle));
  float cl = clamp(0.5 + 0.9 * n + 0.5 * n2, 0.0, 1.0);
  cl = pow(cl, mix(0.9, vSharp, lasting ? 0.4 : smoothstep(0.1, 0.6, t)));
  cl = mix(cl, 0.72 + 0.28 * cl, dense);
  // lit from its heart: billows facing it bright, their far sides in shadow
  float nIn = fbm(q + vec3(warp * vWarp - (lasting ? vec2(0.0, 0.22) : DIR * 0.22), 0.0));
  float shade = clamp(0.9 + 2.5 * (n - nIn), mix(0.45, 0.78, dense), 1.3);
  if (vFacet > 0.0) {
    vec3 c = cells(sq(uOrigin + rel) * 1.25 + S);
    shade = mix(shade, 0.5 + 0.8 * hash1(c.z * 7.0), vFacet);
    cl = mix(cl, cl + 0.5 * smoothstep(0.07, 0.0, c.y - c.x), vFacet);
  }
  float heat = body * (0.25 + 0.95 * cl) * shade * (1.0 - min(g / max(front, 0.001), 1.0) * 0.35);
  heat *= lasting ? vLastHeat : mix(1.1, vCooled, cool);
  if (!lasting) heat += exp(-r * r / (0.01 + 0.05 * grow * grow)) * (1.0 - smoothstep(0.0, 0.2, t)) * vFlash * (uKind == 0 || uKind == 1 ? 1.0 : 0.4);
  if (lasting) heat *= 1.0 - vFlicker + vFlicker * sin(TIME * 9.0 + n2 * 6.0);
  heat *= vHeatMul;
  if (uSee > 0.5 || uOn > 0.5) heat *= mix(0.25, 1.0, smoothstep(0.55, 0.05, depth));
  if (vSoft > 0.0) heat *= mix(1.0, 0.35 + 0.65 * smoothstep(0.35, 0.95, g / max(front, 0.01)), vSoft);
  float smokeN = fbm3(vec3(sq(px) * 0.5 - DIR * TIME * 0.25, TIME * 0.5 + S + 9.0)) * 0.5 + 0.5;
  float smoke = lasting ? 0.0 : smoothstep(front * 1.15, front * 0.45, g + 0.12 * smokeN) * smoothstep(-0.12, 0.06, sd + 0.08 * smokeN)
    * smoothstep(0.2, 0.6, t) * (1.0 - smoothstep(0.75, 1.0, t)) * (0.2 + 0.8 * smokeN * smokeN) * vSmoke;
  vec3 col = vramp(heat);
  float glow = smoothstep(0.08, 0.55, heat + 0.25 * dense * body);
  float a = clamp(glow * 1.3 + smoke * 0.75, 0.0, 1.0);
  col = mix(vSmokeCol * (0.6 + 0.8 * smokeN), col, clamp(glow * 1.6, 0.0, 1.0));
  float halo = (1.0 - body) * exp(-max(-sd, 0.0) * 6.0) * smoothstep(front * 1.1, front * 0.8, g) * step(-0.6, sd) * (lasting ? 0.35 : 1.0 - smoothstep(0.05, 0.6, t));
  col = mix(col, mix(uCore, uEdge, 0.4), halo * (1.0 - a)); a = max(a, halo * 0.5);
  vec3 light = vramp(heat) * smoothstep(0.4, 0.9, heat) * vLight + mix(uCore, uEdge, 0.4) * halo * vLight * 0.6;
  if (!lasting && uKind == 0 && vRing > 0.0) {
    float Rs = 1.12 * (1.0 - exp(-t * 7.0));
    float ring = exp(-pow((r - Rs) / (0.014 + 0.03 * t), 2.0)) * (1.0 - smoothstep(0.04, 0.32, t)) * (0.55 + 0.45 * n2) * vRing;
    vec3 rc = mix(vramp(1.0), vec3(1.0), 0.4);
    col = mix(col, rc, clamp(ring, 0.0, 1.0) * 0.9); a = max(a, clamp(ring, 0.0, 1.0) * 0.9); light += rc * ring * 0.5;
  }
  if (!lasting) a *= 1.0 - smoothstep(0.85, 1.0, t);
  v.col = col; v.a = a; v.light = light; v.heat = heat; v.body = body; v.n = n; v.n2 = n2; v.front = front;
  return v;
}
// a cone or a line: a gout streaming out from where it starts
Vol volJet() {
  Vol v;
  vec2 j = jet();
  float spread = uKind == 2 ? 1.0 : 0.0;
  float len = LAST ? 1.0 : reach(5.5) * 1.05;
  float flow = TIME * (LAST ? 3.0 : 5.5) * vSpeed;
  float tw = vTurb / 0.42;
  vec2 wq = vec2(fbm3(vec3(j * vec2(0.3, 0.8) * tw - vec2(flow * 0.6, 0.0), S + 2.0)), fbm3(vec3(j * vec2(0.3, 0.8) * tw - vec2(flow * 0.6, 0.0), S + 8.0)));
  float n = fbm(vec3(j.x * 0.5 * tw - flow + wq.x * vWarp * 0.95, j.y * (1.1 - 0.4 * spread) * tw + wq.y * vWarp * 0.75, S + TIME * 0.7 * vSpeed));
  float n2 = fbm3(vec3(j.x * 1.4 * tw - flow * 1.6, j.y * 2.6 * tw + wq.x, S + 3.0 + TIME * vSpeed));
  float rag = (uKind == 3 ? 0.85 : 0.4) * vRag / 0.3;
  float body = smoothstep(-0.02, 0.3, SD + rag * n + 0.2 * n2 + 0.1) * smoothstep(len + 0.1, len - 0.15, G + 0.2 * n);
  float cool = LAST ? 0.2 : smoothstep(0.42, vCoolAt, T);
  float hot = clamp(0.5 + 0.9 * n + 0.4 * n2, 0.0, 1.0);
  float heat = body * (1.2 - 0.6 * G) * (0.22 + 0.9 * pow(hot, vSharp * 1.1)) * (LAST ? vLastHeat : mix(1.0, vCooled, cool));
  heat += body * smoothstep(0.5, 1.0, DEPTH) * 0.15 * (1.0 - cool) * (1.0 - G);
  heat *= vHeatMul;
  if (vFacet > 0.0) { vec3 c = cells(j * 1.4 + S); heat *= mix(1.0, 0.6 + 0.7 * hash1(c.z * 7.0), vFacet); heat += vFacet * 0.4 * body * smoothstep(0.07, 0.0, c.y - c.x); }
  float src = exp(-dot(j - vec2(0.25, 0.0), j - vec2(0.25, 0.0)) / (0.04 + 0.06 * spread)) * (LAST ? 0.7 : 1.0 - smoothstep(0.35, 0.6, T)) * smoothstep(-0.2, 0.0, SD) * vFlash;
  vec3 col = vramp(heat);
  float a = smoothstep(0.05, 0.4, heat);
  vec3 hotC = mix(vramp(1.0), vec3(1.0), 0.5);
  col = mix(col, hotC, src); a = max(a, src);
  if (!LAST) {
    float sm = fbm3(vec3(j.x * 0.35 - TIME * 1.2, j.y * 0.6, S + 9.0 + TIME * 0.4)) * 0.5 + 0.5;
    float smoke = smoothstep(0.0, 0.2, SD + 0.25 * sm) * smoothstep(0.38, 0.6, T) * smoothstep(T * 1.3 - 0.35, T * 1.3 - 0.6, G) * (1.0 - smoothstep(0.75, 1.0, T)) * sm * vSmoke;
    col = mix(col, vSmokeCol * (0.7 + 0.6 * sm), smoke * (1.0 - a * 0.7)); a = max(a, smoke * 0.85);
    a *= 1.0 - smoothstep(0.85, 1.0, T);
  }
  v.col = col; v.a = a; v.light = vramp(heat) * smoothstep(0.4, 0.9, heat) * vLight + hotC * src * 0.6; v.heat = heat; v.body = body; v.n = n; v.n2 = n2; v.front = len;
  return v;
}
// a wall, from above: a band of it, tongues streaming out of both sides
Vol volWall() {
  Vol v;
  vec2 w = wallUV(); float hw = wallHalf(), side = abs(w.y);
  float out1 = TIME * 1.7 * vSpeed, tw = vTurb / 0.42;
  float tongue = fbm(vec3(w.x * 1.1 * tw, side * 0.9 * tw - out1, S + TIME * 0.45 * vSpeed + (w.y > 0.0 ? 0.0 : 5.0))) * 0.5 + 0.5;
  float reachOut = hw * (1.0 + 3.0 * vRag / 0.3 * tongue * tongue) + 0.12;
  float n = fbm(vec3(w.x * 0.8 * tw, side * 1.3 * tw - out1 * 1.3, TIME * 0.6 * vSpeed + S + 4.0));
  float body = smoothstep(reachOut, reachOut * 0.55, side + 0.12 * n);
  float heat = body * (0.45 + 0.6 * pow(n * 0.5 + 0.5, vSharp * 0.6)) * (1.15 - 0.6 * clamp(side / reachOut, 0.0, 1.0)) * (1.0 - vFlicker * 0.6 + vFlicker * 0.6 * sin(TIME * 11.0 + n * 7.0)) * min(vLastHeat / 0.75, 1.2);
  if (vFacet > 0.0) { vec3 c = cells(w * vec2(1.4, 2.0) + S); heat *= mix(1.0, 0.6 + 0.7 * hash1(c.z * 7.0), vFacet); heat += vFacet * 0.4 * body * smoothstep(0.07, 0.0, c.y - c.x); }
  vec3 col = vramp(heat * 1.05);
  float a = smoothstep(0.05, 0.4, heat);
  v.col = col; v.a = a; v.light = vramp(heat) * smoothstep(0.45, 0.9, heat) * vLight; v.heat = heat; v.body = body; v.n = n; v.n2 = n; v.front = reachOut;
  return v;
}
Vol volume() { if (uKind == 2 || uKind == 3) return volJet(); if (uKind == 4) return volWall(); return volBurst(); }
// specks: thrown out and dying (0), thrown out then drifting down, twinkling (1), rising and winking out (2),
// drawn in to its heart (3); 'c0' their colour new, 'c1' old
void vSparks(inout vec3 col, inout float a, inout vec3 light, int mode, int count, vec3 c0, vec3 c1, float size) {
  vec3 sp = vec3(0.0); float sa = 0.0;
  bool jetK = uKind == 2 || uKind == 3;
  // (a wall: worked out along it and across it, so they follow it however it bends)
  vec2 Q = uKind == 4 ? uOrigin + wallUV() * uUnit : PX;
  for (int i = 0; i < 48 + uZ; i++) {
    if (i >= count) break;
    float fi = float(i) + uSeed * 100.0;
    float ang = hash1(fi * 1.31) * 6.2831853;
    float spd = 0.7 + 0.8 * hash1(fi * 2.17);
    float lifeT = 0.45 + 0.45 * hash1(fi * 5.3);
    vec2 p; float tt;
    vec2 at = uOrigin + vec2(cos(ang), sin(ang)) * sqrt(hash1(fi * 9.3)) * uFar * 0.9;
    if (jetK) at = uOrigin + vec2(hash1(fi * 9.3), (hash1(fi * 4.4) - 0.5) * (uKind == 2 ? hash1(fi * 9.3) * 1.2 : 0.25)) * uFar;
    if (uKind == 4) at = uOrigin + vec2(hash1(fi * 9.3) * uAlong, 0.0);
    if (uOn > 0.5 || uSee > 0.5) at = uOrigin + vec2(cos(ang), sin(ang)) * uFar * (0.88 + 0.14 * hash1(fi * 9.3));
    if (LAST || mode >= 2) {
      float cyc = 1.6 + 1.6 * hash1(fi * 8.1);
      float ph = fract(TIME / cyc + hash1(fi * 3.7));
      tt = ph;
      if (uKind == 4) p = at + vec2(sin(fi + TIME * 2.0) * 0.08, (hash1(fi * 6.1) < 0.5 ? -1.0 : 1.0) * (wallHalf() * 0.5 + 0.6 * ph)) * uUnit;
      else if (mode == 3) p = uOrigin + (at - uOrigin) * (1.0 - ph * 0.8);
      else p = at + vec2(sin(fi + TIME * 2.0) * 0.08, (mode == 1 ? -0.25 : 0.35) * ph) * uUnit;
      if (!LAST) tt = max(tt, smoothstep(0.7, 1.0, T));
    } else {
      float born = hash1(fi * 3.7) * 0.15;
      tt = clamp((T - born) / lifeT, 0.0, 1.0);
      if (T < born || tt >= 1.0) continue;
      vec2 vv = vec2(cos(ang), sin(ang));
      if (jetK) vv = normalize(vec2(1.0, (hash1(fi * 4.4) - 0.5) * (uKind == 2 ? 1.0 : 0.15)));
      p = uOrigin + vv * spd * (1.0 - exp(-tt * 3.2)) * uFar * 1.05;
      if (mode == 1) p += vec2(0.0, -tt * tt * 0.4) * uUnit;
    }
    vec2 d2 = Q - p;
    float sz = (0.06 + 0.08 * hash1(fi * 7.1)) * uUnit * size * (uOn > 0.5 ? 0.6 : 1.0);
    float tw = mode == 1 ? pow(0.5 + 0.5 * sin(TIME * 14.0 + fi * 13.0), 3.0) : (0.7 + 0.3 * sin(TIME * 9.0 + fi * 13.0));
    float k = exp(-dot(d2, d2) / (sz * sz)) * (1.0 - tt) * tw * (mode >= 2 ? smoothstep(0.0, 0.15, tt) : 1.0);
    sp += mix(c0, c1, tt) * k * 1.6; sa = max(sa, k);
  }
  float keep = (uKind == 4) ? 1.0 : smoothstep(-0.25, 0.02, SD);
  col = mix(col, clamp(sp, 0.0, 1.0) / max(sa, 0.001), clamp(sa, 0.0, 1.0) * keep);
  a = max(a, clamp(sa, 0.0, 1.0) * keep);
  light += sp * keep * 0.6;
}
// a 5-step colour ramp: 'd' near black, then its deep colour, its heart, its edge, then 'top' at its hottest
vec3 ramp5(float h, vec3 d, vec3 top) {
  h = clamp(h, 0.0, 1.0);
  vec3 c = mix(d, uDeep, smoothstep(0.05, 0.28, h));
  c = mix(c, uCore, smoothstep(0.25, 0.50, h));
  c = mix(c, mix(uCore, uEdge, 0.7), smoothstep(0.48, 0.72, h));
  return mix(c, top, smoothstep(0.78, 1.05, h));
}
`;

const FIRE = `
vec3 ramp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c = mix(vec3(0.10, 0.08, 0.07), uDeep, smoothstep(0.05, 0.28, h));
  c = mix(c, uCore, smoothstep(0.25, 0.50, h));
  c = mix(c, mix(uCore, uEdge, 0.7), smoothstep(0.48, 0.72, h));
  c = mix(c, mix(uHot, vec3(1.0), 0.25), smoothstep(0.78, 1.05, h));
  return c;
}
// a gout or jet of flame from where it starts: white-hot at the source, streaming, flinging embers, smoke trailing after
void fireJet() {
  setup();
  vec2 j = jet();
  float spread = uKind == 2 ? 1.0 : 0.0;
  float len = LAST ? 1.0 : reach(5.5) * 1.05;
  float flow = TIME * (LAST ? 3.0 : 5.5);
  // churning flame, stretched along the jet and swept out along it, warped so it rolls
  vec2 wq = vec2(fbm3(vec3(j * vec2(0.3, 0.8) - vec2(flow * 0.6, 0.0), S + 2.0)), fbm3(vec3(j * vec2(0.3, 0.8) - vec2(flow * 0.6, 0.0), S + 8.0)));
  float n = fbm(vec3(j.x * 0.5 - flow + wq.x * 1.5, j.y * (1.1 - 0.4 * spread) + wq.y * 1.2, S + TIME * 0.7));
  float n2 = fbm3(vec3(j.x * 1.4 - flow * 1.6, j.y * 2.6 + wq.x, S + 3.0 + TIME));
  // the flame: behind its front, its sides and tip torn into tongues
  float rag = uKind == 3 ? 0.85 : 0.4;
  float body = smoothstep(-0.02, 0.3, SD + rag * n + 0.2 * n2 + 0.1) * smoothstep(len + 0.1, len - 0.15, G + 0.2 * n);
  float cool = LAST ? 0.2 : smoothstep(0.42, 0.9, T);
  float hot = clamp(0.5 + 0.9 * n + 0.4 * n2, 0.0, 1.0);
  float heat = body * (1.2 - 0.6 * G) * (0.22 + 0.9 * hot * hot) * mix(1.0, 0.25, cool);
  heat += body * smoothstep(0.5, 1.0, DEPTH) * 0.15 * (1.0 - cool) * (1.0 - G);
  // the source: a small white-hot point, early on
  float src = exp(-dot(j - vec2(0.25, 0.0), j - vec2(0.25, 0.0)) / (0.04 + 0.06 * spread)) * (LAST ? 0.7 : 1.0 - smoothstep(0.35, 0.6, T)) * smoothstep(-0.2, 0.0, SD);
  vec3 col = ramp(heat);
  float a = smoothstep(0.05, 0.4, heat);
  col = mix(col, mix(uHot, vec3(1.0, 0.95, 0.7), 0.5), src); a = max(a, src);
  // smoke trailing after, from the source outwards
  if (!LAST) {
    float sm = fbm3(vec3(j.x * 0.35 - TIME * 1.2, j.y * 0.6, S + 9.0 + TIME * 0.4)) * 0.5 + 0.5;
    float smoke = smoothstep(0.0, 0.2, SD + 0.25 * sm) * smoothstep(0.38, 0.6, T) * smoothstep(T * 1.3 - 0.35, T * 1.3 - 0.6, G) * (1.0 - smoothstep(0.75, 1.0, T)) * sm;
    col = mix(col, vec3(0.14, 0.12, 0.11) * (0.7 + 0.6 * sm), smoke * (1.0 - a * 0.7)); a = max(a, smoke * 0.85);
  }
  // embers flung forwards
  vec2 mo = motes(uUnit * 0.4, uUnit * 0.05, vec2(2.2, 0.0), LAST ? 1.2 : 0.6, 0.45);
  float k = mo.x * smoothstep(-0.15, 0.05, SD) * step(G, len + 0.15);
  col = mix(col, mix(uHot, vec3(1.0, 0.8, 0.3), mo.y), k); a = max(a, k);
  if (!LAST) a *= 1.0 - smoothstep(0.85, 1.0, T);
  emit(col, a);
}
// a wall of fire, seen from above: a roaring band of flame, tongues streaming out of both sides, embers drifting off
void fireWall() {
  setup();
  vec2 w = wallUV(); float hw = wallHalf(), side = abs(w.y);
  float out1 = TIME * 1.7;
  float tongue = fbm(vec3(w.x * 1.1, side * 0.9 - out1, S + TIME * 0.45 + (w.y > 0.0 ? 0.0 : 5.0))) * 0.5 + 0.5;
  float reachOut = hw * (1.0 + 3.0 * tongue * tongue) + 0.12;
  float n = fbm(vec3(w.x * 0.8, side * 1.3 - out1 * 1.3, TIME * 0.6 + S + 4.0));
  float body = smoothstep(reachOut, reachOut * 0.55, side + 0.12 * n);
  float heat = body * (0.45 + 0.6 * (n * 0.5 + 0.5)) * (1.15 - 0.6 * clamp(side / reachOut, 0.0, 1.0)) * (0.9 + 0.1 * sin(TIME * 11.0 + n * 7.0));
  vec3 col = ramp(heat * 1.05);
  float a = smoothstep(0.05, 0.4, heat);
  vec2 mo = motes(uUnit * 0.45, uUnit * 0.05, vec2(0.0, 0.0), 1.3, 0.35);
  float k = mo.x * smoothstep(reachOut + 0.6, reachOut * 0.8, side);
  col = mix(col, mix(uHot, vec3(1.0, 0.75, 0.3), mo.y), k); a = max(a, k);
  vec3 light = ramp(heat) * smoothstep(0.45, 0.9, heat) * 0.35;
  emit2(col, a, light);
}
void main() {
  if (uKind == 2 || uKind == 3) { fireJet(); return; }
  if (uKind == 4) { fireWall(); return; }
  vec2 px = gl_FragCoord.xy;
  vec4 F = field(px);
  float inside = F.r, g = F.g, sd = F.a * 2.0 - 1.0, depth = max(sd, 0.0);
  float S = uSeed * 17.0;
  float t = uP < 0.0 ? 0.55 : uP;                 // a lasting fire burns as at its height, cooled a little
  float time = uT;
  bool lasting = uP < 0.0;
  float dense = lasting ? 0.55 : 1.0 - smoothstep(0.18, 0.62, t);
  float cool = lasting ? 0.25 : smoothstep(0.18, 0.95, t);
  vec2 rel = px - uOrigin;
  float r = length(rel) / max(uFar, 1.0);
  vec2 dir = length(rel) > 0.0 ? normalize(rel) : vec2(0.0);

  // how far it has burst or swept out: all of it, lasting
  float grow = lasting ? 1.05 : (1.0 - exp(-t * 11.0)) * 1.02 + 0.05 * smoothstep(0.35, 1.0, t);
  // churning fire flowing outwards (looked up further in as it grows, so its billows ride out with it)
  vec3 q = lasting ? vec3(sq(px) * 0.42 + vec2(0.0, -time * 0.12), time * 0.45 + S)
                   : vec3(sq(rel) * 0.42 / (0.45 + 0.55 * min(grow, 1.0)), t * 6.2 + S);
  vec2 warp = vec2(fbm3(q + vec3(0.0, 0.0, 4.0)), fbm3(q + vec3(5.2, 1.3, 7.0)));
  float n = fbm(q + vec3(warp * 1.6, 0.0));
  float n2 = fbm3(vec3(sq(px) * 1.1, (lasting ? time * 1.4 : t * 9.6) + S) + vec3(warp, 0.0));
  // its edge: ragged, tongues of flame reaching out; and its front, while it bursts or sweeps out
  // (ragged only while it bursts out; once out, or lasting, its edge is its shape's own: a true circle)
  float settle = (uKind == 0 || uKind == 1) ? (lasting ? 1.0 : smoothstep(0.80, 1.0, grow)) : 0.0;
  float front = grow * (1.0 + mix(0.30 * n + 0.15 * n2, 0.45, settle));
  float body = smoothstep(front, front * mix(0.72, 0.86, dense), g);
  body *= smoothstep(-0.04, mix(0.08, 0.03, settle), sd + mix(0.10 * n + 0.06 * n2, 0.0, settle));
  // billows: bright churning cells, soot between them as it cools
  float cells = clamp(0.5 + 0.9 * n + 0.5 * n2, 0.0, 1.0);
  cells = pow(cells, mix(0.9, 1.8, lasting ? 0.4 : smoothstep(0.1, 0.6, t)));
  cells = mix(cells, 0.72 + 0.28 * cells, dense);
  // light from its heart: billows facing it bright, their far sides in shadow
  float nIn = fbm(q + vec3(warp * 1.6 - (lasting ? vec2(0.0, 0.22) : dir * 0.22), 0.0));
  float shade = clamp(0.9 + 2.5 * (n - nIn), mix(0.45, 0.78, dense), 1.3);
  float heat = body * (0.25 + 0.95 * cells) * shade * (1.0 - min(g / max(front, 0.001), 1.0) * 0.35);
  heat *= mix(1.1, 0.30, cool);
  if (!lasting) heat += exp(-r * r / (0.01 + 0.05 * grow * grow)) * (1.0 - smoothstep(0.0, 0.2, t)) * 0.9 * (uKind == 0 || uKind == 1 ? 1.0 : 0.4);
  if (lasting) heat *= 0.85 + 0.15 * sin(time * 9.0 + n2 * 6.0);        // a flicker
  // a see-through lasting fire (an aura): its edge burns, its middle only glimmers
  if (uSee > 0.5 || uOn > 0.5) heat *= mix(0.25, 1.0, smoothstep(0.55, 0.05, depth));

  // smoke: billows taking over as it cools, gone at the end
  float smokeN = fbm3(vec3(sq(px) * 0.5 - dir * time * 0.25, time * 0.5 + S + 9.0)) * 0.5 + 0.5;
  float smoke = lasting ? 0.0 : smoothstep(front * 1.15, front * 0.45, g + 0.12 * smokeN) * smoothstep(-0.12, 0.06, sd + 0.08 * smokeN)
    * smoothstep(0.2, 0.6, t) * (1.0 - smoothstep(0.75, 1.0, t)) * (0.2 + 0.8 * smokeN * smokeN);

  vec3 col = ramp(heat);
  float glow = smoothstep(0.08, 0.55, heat + 0.25 * dense * body);
  float a = clamp(glow * 1.3 + smoke * 0.75, 0.0, 1.0);
  col = mix(vec3(0.09, 0.08, 0.075) * (0.6 + 0.8 * smokeN), col, clamp(glow * 1.6, 0.0, 1.0));

  // light thrown round it while it burns hot
  float halo = (1.0 - body) * exp(-max(-sd, 0.0) * 6.0) * smoothstep(front * 1.1, front * 0.8, g) * step(-0.6, sd) * (lasting ? 0.35 : 1.0 - smoothstep(0.05, 0.6, t));
  col = mix(col, mix(uCore, uEdge, 0.4), halo * (1.0 - a));
  a = max(a, halo * 0.5);

  // a burst's blast ring, early on
  if (!lasting && uKind == 0) {
    float Rs = 1.12 * (1.0 - exp(-t * 7.0));
    float ring = exp(-pow((r - Rs) / (0.014 + 0.03 * t), 2.0)) * (1.0 - smoothstep(0.04, 0.32, t)) * (0.55 + 0.45 * n2);
    col = mix(col, mix(uHot, vec3(1.0, 0.82, 0.55), 0.6), ring * 0.9);
    a = max(a, ring * 0.9);
  }

  // embers: thrown out and dying (instant); rising and winking out (lasting)
  vec3 sparks = vec3(0.0); float sa = 0.0;
  for (int i = 0; i < 44 + uZ; i++) {
    float fi = float(i) + uSeed * 100.0;
    float ang = hash1(fi * 1.31) * 6.2831853;
    float spd = 0.7 + 0.8 * hash1(fi * 2.17);
    float life = 0.45 + 0.45 * hash1(fi * 5.3);
    vec2 p; float k0, tt;
    if (lasting) {
      float cyc = 1.6 + 1.6 * hash1(fi * 8.1);
      float ph = fract(time / cyc + hash1(fi * 3.7));
      tt = ph;
      vec2 at = uOrigin + vec2(cos(ang), sin(ang)) * sqrt(hash1(fi * 9.3)) * uFar * 0.9;
      if (uKind == 2 || uKind == 3) at = uOrigin + vec2(hash1(fi * 9.3), (hash1(fi * 4.4) - 0.5) * 0.4) * uFar;
      if (uOn > 0.5 || uSee > 0.5) at = uOrigin + vec2(cos(ang), sin(ang)) * uFar * (0.88 + 0.14 * hash1(fi * 9.3));
      p = at + vec2(sin(fi + time * 2.0) * 0.08, 0.35 * ph) * uUnit;
    } else {
      float born = hash1(fi * 3.7) * 0.15;
      tt = clamp((t - born) / life, 0.0, 1.0);
      if (t < born || tt >= 1.0) continue;
      vec2 v = vec2(cos(ang), sin(ang));
      if (uKind == 2 || uKind == 3) v = normalize(vec2(1.0, (hash1(fi * 4.4) - 0.5) * (uKind == 2 ? 1.0 : 0.15)));
      p = uOrigin + v * spd * (1.0 - exp(-tt * 3.2)) * uFar * 1.05;
    }
    vec2 d2 = px - p;
    float sz = (0.06 + 0.08 * hash1(fi * 7.1)) * uUnit * (uOn > 0.5 ? 0.6 : 1.0);
    float k = exp(-dot(d2, d2) / (sz * sz)) * (1.0 - tt) * (0.6 + 0.4 * sin(time * 30.0 + fi * 13.0));
    sparks += mix(mix(uHot, vec3(1.0, 0.85, 0.4), 0.5), uCore, tt) * k * 1.6;
    sa = max(sa, k);
  }
  float keep = smoothstep(-0.2, 0.02, sd);
  col += sparks * keep; a = max(a, clamp(sa, 0.0, 1.0) * keep);

  if (!lasting) a *= 1.0 - smoothstep(0.85, 1.0, t);
  emit(col, a);
}`;

const COLD = VOL + `
// frost crystals: fine feathery lines (for what's left behind and frozen ground)
float feathers(vec2 p) { return smoothstep(0.82, 0.97, ridge(vec3(p * 2.4, S + 1.0))) + 0.6 * smoothstep(0.86, 0.98, ridge(vec3(p * 5.5, S + 4.0))); }
// a burst of ice: a flash, a star of crystal spikes shooting out, a ring of frost and snow; then the spikes go
void iceBurst() {
  setup();
  vec2 p = REL / max(uFar, 1.0);
  float r = length(p), ang = atan(p.y, p.x);
  float grow = smoothstep(0.05, 0.3, T), gone = 1.0 - smoothstep(0.6, 0.95, T);
  // spikes: each a tapering crystal out from the heart, lit down one face and shadowed down the other
  float n = 18.0;
  float sect = floor((ang + 3.14159) / 6.2831853 * n);
  float spike = 0.0, face = 0.0;
  for (int k = -1; k <= 1 + uZ; k++) {
    float id = mod(sect + float(k), n);
    float aim = (id + 0.5 + (hash1(id * 3.1 + S) - 0.5) * 0.7) / n * 6.2831853 - 3.14159;
    float len = (0.45 + 0.5 * hash1(id * 7.7 + S)) * grow;
    float da = atan(sin(ang - aim), cos(ang - aim));
    float across = da * r, along = r / max(len, 0.001);
    float width = (0.07 + 0.04 * hash1(id * 5.3 + S)) * (1.0 - along) * len;
    float inSpike = step(along, 1.0) * smoothstep(width, width * 0.8, abs(across));
    if (inSpike > spike) { spike = inSpike; face = across > 0.0 ? 1.0 : 0.0; }
  }
  spike *= gone;
  vec3 col = mix(mix(uCore, uDeep, 0.35), mix(uEdge, vec3(1.0), 0.5), face);
  col = mix(col, vec3(1.0), smoothstep(0.25, 0.0, r) * 0.6);
  float a = spike * 0.95;
  // the flash, and a ring of frost spreading
  float flash = exp(-r * r * 12.0) * (1.0 - smoothstep(0.0, 0.3, T));
  float ringR = reach(5.0) * 0.95;
  float ring = exp(-pow((r - ringR) / (0.03 + 0.05 * T), 2.0)) * (1.0 - smoothstep(0.35, 0.8, T));
  vec2 sn = motes(uUnit * 0.3, uUnit * 0.04, vec2(0.0, -0.4), 0.8, 0.5);
  float snow = sn.x * smoothstep(ringR + 0.05, ringR - 0.2, r) * (1.0 - smoothstep(0.5, 1.0, T));
  float mist = smoothstep(ringR, ringR * 0.5, r) * (fbm3(vec3(p * 3.0, TIME + S)) * 0.5 + 0.5) * 0.3 * (1.0 - smoothstep(0.4, 0.9, T));
  col = mix(col, mix(uCore, uEdge, 0.6), mist * (1.0 - a)); a = max(a, mist);
  col = mix(col, mix(uEdge, vec3(1.0), 0.5), ring); a = max(a, ring * 0.85);
  col = mix(col, vec3(1.0), max(flash, snow)); a = max(a, max(flash, snow));
  vec3 light = uCore * (ring * 0.6 + mist * 0.3) + vec3(1.0) * (flash + snow * 0.6 + spike * face * 0.3);
  a *= shape(0.2, 0.0);
  emit2(col, a, light);
}
// lasting cold (Sleet Storm): a sheet of cracked ice, its plates catching the light, frost round its rim, sleet driving across
void iceSheet() {
  setup();
  vec2 q = sq(PX);
  vec3 c = cells(q * 0.9 + S), c2 = cells(q * 2.4 + S + 5.0);
  vec2 tilt = (vec2(hash1(c.z * 13.0), hash1(c.z * 29.0)) - 0.5);
  float shine = clamp(0.55 + dot(tilt, vec2(-0.7, 0.7)) * 0.9, 0.0, 1.0);
  float crack = smoothstep(0.06, 0.0, c.y - c.x), crack2 = smoothstep(0.04, 0.0, c2.y - c2.x) * 0.5;
  float sweep = pow(0.5 + 0.5 * sin(dot(q, vec2(0.35, 0.25)) - TIME * 0.8 + c.z * 3.0), 12.0);
  vec3 col = mix(mix(uCore, uDeep, 0.3), mix(uCore, uEdge, 0.6), shine);
  col = mix(col, vec3(1.0), max(crack * 0.85, crack2));
  float rimF = smoothstep(0.25, 0.0, DEPTH) * (fbm3(vec3(q * 2.0, S)) * 0.5 + 0.6);
  col = mix(col, vec3(0.95, 0.98, 1.0), rimF * 0.7);
  float m = shape(0.04, 0.06 * (fbm3(vec3(q * 1.5, S)) - 0.0));
  float a = m * (0.62 + 0.2 * shine + 0.15 * rimF);
  // sleet driving across, and glints
  float sleet = pow(max(noise(vec3(q.x * 1.2 + q.y * 0.6 + TIME * 3.0, q.y * 6.0 - TIME * 1.5, S)), 0.0), 3.0) * 2.0;
  vec2 gl = motes(uUnit * 0.4, uUnit * 0.035, vec2(0.0), 1.5, 0.4);
  col = mix(col, vec3(1.0), clamp(sleet * 0.6 + gl.x, 0.0, 1.0) * m);
  vec3 light = (vec3(1.0) * (gl.x * 0.7 + sweep * 0.25 + crack * 0.12) + uCore * 0.05) * m;
  a *= aura(0.3);
  emit2(col, a, light);
}
/** Cold: a blast of frosty air streaming out with shards and glitter, leaving frost crystals behind; a burst of ice spikes; lasting, a sheet of cracked ice under driving sleet; walls of jagged ice. */
void oldMain() {
  if (uP >= 0.0 && (uKind == 0 || uKind == 1)) { iceBurst(); return; }
  if (uP < 0.0 && (uKind == 0 || uKind == 1) && uOn < 0.5) { iceSheet(); return; }
  setup();
  float m = shape(0.08, 0.0);
  float grain = noise(vec3(sq(PX) * 7.0, floor(TIME * 12.0) * 0.3 + S)) * 0.5 + 0.5;
  if (uKind == 4) {
    // a wall of ice, seen from above: clear blocks along it, jagged crystals jutting out of both sides
    vec2 w = wallUV(); float hw = wallHalf(), side = abs(w.y);
    float jut = pow(abs(jag3(w.x * 2.2 + (w.y > 0.0 ? 0.0 : 17.0))), 1.5);
    float reachOut = hw * (1.0 + 1.3 * jut) + 0.04;
    float body = smoothstep(reachOut + 0.03, reachOut - 0.03, side);
    vec3 c = cells(vec2(w.x * 1.3, w.y * 2.0) + S);
    float facet = smoothstep(0.07, 0.0, c.y - c.x);
    float sheen = pow(0.5 + 0.5 * sin(w.x * 0.9 + w.y * 2.0 - TIME * 0.7 + c.z * 4.0), 8.0);
    vec3 col = mix(mix(uCore, uDeep, 0.25), uEdge, 0.3 + 0.5 * c.z);
    col = mix(col, vec3(1.0), max(facet * 0.75, sheen * 0.6));
    col = mix(col, uDeep, smoothstep(reachOut * 0.7, reachOut, side) * 0.35);
    emit2(col, body * (0.82 + 0.18 * facet), vec3(1.0) * sheen * body * 0.25);
    return;
  }
  // where it flows: out along a cone or line, out from the middle of a round one
  bool radial = !(uKind == 2 || uKind == 3);
  vec2 f = radial ? vec2(R * uFar / uUnit, 0.0) : jet();
  float len = LAST ? 1.2 : reach(5.0) * 1.05;
  float flow = LAST ? TIME * 0.5 : TIME * 4.0;
  // the frosty air: churning, streaming out (as a gout of fire does, but soft and cold)
  vec3 q = radial ? vec3(DIR * 2.2 + REL / uUnit * 0.25 - DIR * flow * 0.6, S + TIME * 0.4) : vec3(f.x * 0.45 - flow, f.y * 1.0, S + TIME * 0.5);
  float n = fbm(q);
  float n2 = fbm3(q * 2.3 + 4.0);
  float reachM = LAST ? 1.0 : smoothstep(len + 0.08, len - 0.12, G + 0.12 * n);
  float air = smoothstep(-0.05, 0.35, SD + 0.35 * n + 0.1) * reachM;
  float dens = clamp(0.45 + 0.7 * n + 0.3 * n2, 0.0, 1.0);
  // streaks of ice racing out with it
  vec3 sA = radial ? vec3(DIR * 9.0, f.x * 0.12 - (LAST ? TIME * 0.8 : T * 7.0) + S) : vec3(f.x * 0.12 - (LAST ? TIME * 0.8 : T * 7.0), f.y * 3.6, S);
  float st = pow(1.0 - abs(noise(sA)), 18.0) * smoothstep(0.3, 1.2, f.x);
  // shards: small bright flecks flung out
  vec2 save = PX; if (!radial) PX -= vec2(TIME * uUnit * 4.0, 0.0);
  vec2 sh = motes(uUnit * 0.3, uUnit * 0.05, radial ? vec2(0.0) : vec2(1.5, 0.0), 0.5, 0.55);
  PX = save;
  // what's left behind: frost crystals in patches, glittering
  float frostAt = smoothstep(0.42, 0.62, fbm3(vec3(sq(PX) * 0.7, S + 11.0)) * 0.5 + 0.5 + 0.25 * DEPTH);
  float fz = feathers(sq(PX));
  float glit = pow(max(noise(vec3(sq(PX) * 4.0, floor(TIME * 6.0) + S)), 0.0), 5.0) * 6.0;
  vec3 col; float a; vec3 light = vec3(0.0);
  if (LAST) {
    // lasting: frozen ground, swirling flurries, falling snow
    vec2 sn = motes(uUnit * 0.33, uUnit * 0.045, vec2(0.4, -1.4), 2.4, 0.6);
    float ground = m * (0.3 + 0.35 * frostAt + 0.35 * fz * frostAt);
    float flurry = m * smoothstep(0.45, 0.85, dens) * 0.35;
    col = mix(uCore, mix(uCore, uEdge, 0.6), frostAt);
    col = mix(col, vec3(1.0), fz * frostAt * 0.8);
    a = max(ground, flurry);
    col = mix(col, mix(uEdge, vec3(1.0), 0.5), flurry * (1.0 - ground));
    col = mix(col, vec3(1.0), sn.x * m); a = max(a, sn.x * m * 0.95);
    col = mix(col, vec3(1.0), glit * m * frostAt); a = max(a, glit * m * frostAt);
    a *= aura(0.3);
    light = vec3(0.7, 0.85, 1.0) * (sn.x + glit * frostAt) * m * 0.3;
  } else {
    float blast = air * (1.0 - smoothstep(0.4, 0.7, T));
    float after = m * smoothstep(0.28, 0.55, T) * frostAt * (1.0 - smoothstep(0.72, 1.0, T));
    col = mix(mix(uCore, uEdge, 0.35), mix(uEdge, vec3(1.0), 0.5), dens);
    col *= 0.9 + 0.2 * grain;
    a = blast * (0.25 + 0.6 * dens);
    float streak = blast * st;
    col = mix(col, vec3(1.0), streak); a = max(a, streak);
    float shard = sh.x * blast * 1.2;
    col = mix(col, vec3(1.0), clamp(shard, 0.0, 1.0)); a = max(a, clamp(shard, 0.0, 1.0));
    // the frost left behind, its crystals and glitter
    vec3 fc = mix(mix(uCore, uEdge, 0.5), vec3(1.0), fz * 0.8);
    col = mix(col, fc, after); a = max(a, after * (0.55 + 0.35 * fz));
    col = mix(col, vec3(1.0), glit * (blast + after)); a = max(a, glit * (blast + after));
    // the source: a bright cold flash where it leaves the caster (or bursts)
    float src = (radial ? exp(-R * R * 14.0) : exp(-dot(f, f) / 0.35)) * (1.0 - smoothstep(0.15, 0.45, T));
    col = mix(col, vec3(1.0), src); a = max(a, src);
    light = vec3(0.75, 0.9, 1.0) * (src * 0.8 + streak * 0.35 + shard * 0.4 + glit * (blast + after) * 0.4);
  }
  emit2(col, a, light);
}

vec3 vramp(float h) { return ramp5(h, vec3(0.04, 0.07, 0.14), mix(uEdge, vec3(1.0), 0.5)); }
/** Cold, on the shared volume: a churning blast of frost, broken into ice facets, spikes of crystal shooting out of a burst, glittering shards thrown and falling; lasting, a frozen haze over ice under driving sleet. */
void main() {
  setup();
  if (uKind == 4) { oldMain(); return; }
  vTurb = 0.55; vWarp = 1.1; vSharp = 1.3; vFacet = 0.55; vHeatMul = 0.78; vFlash = 0.45; vCooled = 0.55; vCoolAt = 0.9; vLastHeat = 0.95; vFlicker = 0.05;
  vSmokeCol = mix(uEdge, vec3(0.92, 0.96, 1.0), 0.6); vSmoke = 1.3; vLight = 0.4; vSpeed = LAST ? 0.4 : 0.8; vRise = 0.05;
  Vol v = volume();
  vec3 col = v.col; float a = v.a; vec3 light = v.light;
  // a burst: crystal spikes shooting out of it
  if (!LAST && (uKind == 0 || uKind == 1)) {
    vec2 p = REL / max(uFar, 1.0); float r = length(p), ang = atan(p.y, p.x);
    float grow = smoothstep(0.03, 0.25, T), gone = 1.0 - smoothstep(0.55, 0.9, T);
    float n = 16.0, sect = floor((ang + 3.14159) / 6.2831853 * n), spike = 0.0, face = 0.0;
    for (int k = -1; k <= 1 + uZ; k++) {
      float id = mod(sect + float(k), n);
      float aim = (id + 0.5 + (hash1(id * 3.1 + S) - 0.5) * 0.7) / n * 6.2831853 - 3.14159;
      float len = (0.4 + 0.55 * hash1(id * 7.7 + S)) * grow;
      float across = atan(sin(ang - aim), cos(ang - aim)) * r, along = r / max(len, 0.001);
      float width = (0.06 + 0.04 * hash1(id * 5.3 + S)) * (1.0 - along) * len;
      float inS = step(along, 1.0) * smoothstep(width, width * 0.75, abs(across));
      if (inS > spike) { spike = inS; face = across > 0.0 ? 1.0 : 0.0; }
    }
    spike *= gone;
    vec3 sc = mix(mix(uDeep, uCore, 0.6), mix(uEdge, vec3(1.0), 0.7), face);
    col = mix(col, sc, spike * 0.9); a = max(a, spike * 0.9); light += vec3(1.0) * spike * face * 0.25;
  }
  // lasting: a sheet of ice under the haze, sleet driving across it
  if (LAST && (uKind == 0 || uKind == 1) && uOn < 0.5) {
    vec2 q = sq(PX); vec3 c = cells(q * 0.8 + S);
    float crack = smoothstep(0.05, 0.0, c.y - c.x);
    float sheet = shape(0.05, 0.0) * (0.35 + 0.2 * hash1(c.z * 9.0));
    vec3 ic = mix(mix(uDeep, uCore, 0.5 + 0.4 * hash1(c.z * 9.0)), vec3(1.0), crack * 0.7);
    col = mix(ic, col, clamp(a * 1.2, 0.0, 1.0)); a = max(a, sheet + crack * 0.3 * shape(0.05, 0.0));
    float sleet = pow(max(noise(vec3(q.x * 1.2 + q.y * 0.6 + TIME * 3.0, q.y * 6.0 - TIME * 1.5, S)), 0.0), 3.0) * 2.0 * shape(0.05, 0.0);
    col = mix(col, vec3(1.0), clamp(sleet * 0.6, 0.0, 1.0)); a = max(a, clamp(sleet * 0.5, 0.0, 1.0));
  }
  vSparks(col, a, light, 1, LAST ? 30 : 44, vec3(1.0), mix(uCore, uEdge, 0.5), 0.8);
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const LIGHTNING = VOL + `
// a zig-zag: straight runs between sharp kinks, big ones and small ones
float jag(float u, float seed, float N) { float i = floor(u * N), f = fract(u * N); return mix(hash1(i * 1.7 + seed * 13.1), hash1((i + 1.0) * 1.7 + seed * 13.1), f) * 2.0 - 1.0; }
float zig(float u, float seed) { return jag(u, seed, 7.0) * 0.55 + jag(u, seed + 3.7, 23.0) * 0.28 + jag(u, seed + 7.1, 61.0) * 0.12; }
// its path, crawling: one zig-zag melting into the next, 'rate' times a second (never a jump)
float crawl(float u, float seed, float rate) {
  float t = TIME * rate + seed * 0.37, k = floor(t), f = smoothstep(0.0, 1.0, fract(t));
  return mix(zig(u, seed + k * 1.31), zig(u, seed + (k + 1.0) * 1.31), f);
}
// a bolt from a to b: (white core, glow); 'amp' how far it kinks, a share of its length
vec2 zap(vec2 a, vec2 b, float seed, float amp, float w, float rate) {
  vec2 ab = b - a; float L = max(length(ab), 1.0); vec2 d = ab / L, nr = vec2(-d.y, d.x);
  vec2 rel = PX - a; float u = dot(rel, d) / L, v = dot(rel, nr);
  if (u < -0.4 || u > 1.4) return vec2(0.0);
  float env = sqrt(clamp(u, 0.0, 1.0)) * (1.0 - 0.35 * u);
  float uc = clamp(u, 0.0, 1.0);
  float dd = length(vec2((u - uc) * L, v - crawl(uc, seed, rate) * amp * L * env));
  float tip = smoothstep(1.0, 0.85, uc);
  return vec2(exp(-dd / w), exp(-dd / (w * 5.0)) * 0.7 + exp(-dd / (w * 16.0)) * 0.3) * tip;
}
vec2 alongZap(vec2 a, vec2 b, float seed, float amp, float u, float rate) {
  vec2 ab = b - a; float L = max(length(ab), 1.0); vec2 d = ab / L, nr = vec2(-d.y, d.x);
  return a + d * u * L + nr * crawl(u, seed, rate) * amp * L * sqrt(u) * (1.0 - 0.35 * u);
}
// splinters: short thin cracks of light branching off a bolt from a to b, each flickering in and out (a crackle)
vec2 splinters(vec2 a, vec2 b, float seed, float amp, float w, float rate, int n) {
  vec2 z = vec2(0.0); float L = length(b - a); vec2 dir = (b - a) / max(L, 1.0);
  for (int i = 0; i < 6 + uZ; i++) {
    if (i >= n) break;
    float fi = float(i);
    float tick = floor(TIME * (9.0 + 5.0 * hash1(seed + fi)));                      // when it flickers
    float k = hash1(seed * 1.3 + fi * 7.1 + tick * 0.37);
    if (k < 0.35) continue;
    float u0 = 0.12 + 0.8 * hash1(seed * 2.7 + fi * 3.3);
    vec2 p0 = alongZap(a, b, seed, amp, u0, rate);
    float t = (hash1(seed + fi * 5.1 + tick) < 0.5 ? -1.0 : 1.0) * (0.5 + 0.7 * hash1(seed * 9.9 + fi + tick));
    vec2 dr = vec2(dir.x * cos(t) - dir.y * sin(t), dir.x * sin(t) + dir.y * cos(t));
    float len = L * (0.06 + 0.14 * hash1(seed * 4.4 + fi * 1.7 + tick));
    z = max(z, zap(p0, p0 + dr * len, seed + fi * 13.0 + tick, amp * 2.0, w * 0.45, rate * 2.0) * (0.55 + 0.45 * k));
  }
  return z;
}
vec2 forked(vec2 a, vec2 b, float seed, float amp, float w, float rate) {
  vec2 z = zap(a, b, seed, amp, w, rate);
  float u0 = 0.35 + 0.3 * hash1(seed * 3.3);
  vec2 p0 = alongZap(a, b, seed, amp, u0, rate);
  vec2 dir = normalize(b - a); float t = (hash1(seed * 5.1) < 0.5 ? -1.0 : 1.0) * (0.45 + 0.35 * hash1(seed * 7.7));
  vec2 dr = vec2(dir.x * cos(t) - dir.y * sin(t), dir.x * sin(t) + dir.y * cos(t));
  z = max(z, zap(p0, p0 + dr * length(b - a) * 0.4, seed + 11.0, amp * 1.3, w * 0.7, rate) * 0.8);
  z = max(z, splinters(a, b, seed, amp, w, rate, 4));
  return z;
}
// arcs: one to some cells of a grid 'gap' squares across, each with a life of its own: it strikes, crawls, flares
// and fades, staggered so there's always one somewhere. 'way' the way they run (zero: any way). (core, glow)
vec2 arcs(vec2 q, float gap, float share, float way, float w, float jit) {
  vec2 g = q / gap, home = floor(g + 0.5); vec2 lit = vec2(0.0);
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = home + vec2(float(x), float(y));
    float h = hash1(dot(id, vec2(12.7, 31.3)) + S);
    float cyc = 1.1 + 1.4 * fract(h * 7.3);
    float t = TIME / cyc + h, life = fract(t), born = floor(t);
    if (life > share) continue;
    float l = life / share;
    float flare = (1.0 - l * l) * smoothstep(0.0, 0.05, l);
    float hh = hash1(h * 91.0 + born * 1.7);
    float ang = way != 0.0 ? way + (hh - 0.5) * 0.5 : hh * 6.2831853;
    vec2 c = (id + (vec2(hash1(hh * 3.1), hash1(hh * 5.7)) - 0.5) * vec2(0.6, 0.6 * jit)) * gap;
    vec2 dv = vec2(cos(ang), sin(ang)) * gap * (0.55 + 0.35 * hash1(hh * 9.1));
    vec2 save = PX; PX = q * uUnit;
    vec2 z = zap((c - dv) * uUnit, (c + dv) * uUnit, hh * 40.0 + born, 0.16, w, 2.5);
    PX = save;
    lit = max(lit, z * flare);
  }
  return lit;
}
/** Lightning: forked bolts that crawl and re-shape smoothly, white-hot in an electric glow; arcs that strike and fade across lasting ones. */
void oldMain() {
  setup();
  float rch = reach(16.0) * 1.03;
  float w = uUnit * 0.028;
  vec2 z = vec2(0.0);
  float live = LAST ? 1.0 : 1.0 - smoothstep(0.55, 1.0, T);
  if (!LAST && uKind == 3) {
    vec2 a = uOrigin, b = uOrigin + vec2(uFar * rch, 0.0);
    z = max(zap(a, b, S, 0.025, w * 1.3, 6.0), max(zap(a, b, S + 1.0, 0.045, w * 0.8, 7.0) * 0.75, zap(a, b, S + 2.0, 0.06, w * 0.6, 8.0) * 0.55));
    z = max(z, arcs(jet(), 2.0, 0.5, 0.001, w * 0.6, 0.1) * 0.6 * smoothstep(-0.2, 0.1, SD));
  } else if (!LAST && uKind == 2) {
    for (int k = 0; k < 4 + uZ; k++) {
      float fk = float(k);
      float ang = (fk / 3.0 - 0.5) * 0.7 + (hash1(S + fk) - 0.5) * 0.15;
      vec2 b = uOrigin + vec2(cos(ang), sin(ang)) * uFar * rch * (0.8 + 0.2 * hash1(S * 3.0 + fk));
      z = max(z, forked(uOrigin, b, S + fk * 9.0, 0.07, w, 5.0));
    }
  } else if (!LAST && uKind != 4) {
    for (int k = 0; k < 6 + uZ; k++) {
      float fk = float(k);
      float ang = (fk + 0.4 * hash1(S + fk)) / 6.0 * 6.2831853;
      vec2 b = uOrigin + vec2(cos(ang), sin(ang)) * uFar * rch * (0.75 + 0.25 * hash1(S * 3.0 + fk));
      z = max(z, forked(uOrigin, b, S + fk * 9.0, 0.08, w, 5.0));
    }
  } else if (uKind == 4) {
    // a wall: arcs running along it
    // (across it: how far off its middle line, in squares)
    vec2 wq = vec2(alongWall(), acrossWall());
    z = max(arcs(wq, 1.6, 0.8, 0.001, w * 0.9, 0.0), arcs(wq + vec2(0.8, 0.0), 1.6, 0.6, 0.001, w * 0.7, 0.0) * 0.8);
  } else {
    // lasting: arcs striking every which way across it, crackles between
    z = max(arcs(sq(PX), 2.4, uOn > 0.5 ? 0.6 : 0.45, 0.0, w, 1.0), arcs(sq(PX) + 7.3, 1.2, 0.35, 0.0, w * 0.6, 1.0) * 0.7);
  }
  // a lasting one (not on a creature): a storm cloud churning over it, lit from inside where it flashes
  float cloud = 0.0, lit = 0.0;
  if (LAST && uOn < 0.5 && uKind != 4) {
    vec2 q = sq(PX) * 0.5 + vec2(TIME * 0.05, TIME * 0.03);
    vec3 c1 = cells(q + S), c2 = cells(q * 2.1 + S + 3.0);
    float puff = smoothstep(1.0, 0.0, c1.x) * 0.55 + smoothstep(0.9, 0.0, c2.x) * 0.3;
    float cn = fbm3(vec3(q * 0.8, TIME * 0.12 + S)) * 0.5 + 0.5;
    cloud = clamp(puff * 1.1 + 0.45 * cn - 0.1 + 0.25 * DEPTH, 0.0, 1.0);
    // flashes: a patch of it lit up from within now and then, flickering
    vec3 fc = cells(sq(PX) * 0.3 + S + 9.0);
    float fph = fract(TIME * 0.45 + fc.z * 7.0);
    float flick = smoothstep(0.0, 0.04, fph) * (1.0 - smoothstep(0.04, 0.2, fph));
    lit = flick * smoothstep(0.65, 0.0, fc.x) * smoothstep(0.0, 0.6, fc.y - fc.x) * cloud;   // (faded to nothing at its patch's edge: no hard-edged wedge lit)
    z = max(z, z * 0.0);
  }
  float m = shape(0.12, 0.0);
  float core = clamp(z.x * 1.2, 0.0, 1.0) * m * live, glow = clamp(z.y, 0.0, 1.0) * m * live;
  // the flash where it starts, and a bloom of the colour round it
  vec2 jj = jet();
  float src = 0.0, bloom = 0.0;
  if (!LAST) {
    src = ((uKind == 2 || uKind == 3) ? exp(-dot(jj, jj) / 0.2) : exp(-R * R * 30.0)) * (1.0 - smoothstep(0.0, 0.5, T));
    bloom = ((uKind == 2 || uKind == 3) ? exp(-dot(jj, jj) / 1.5) : exp(-R * R * 6.0)) * (1.0 - smoothstep(0.0, 0.6, T));
  }
  // over the map: a faint charge in the colour, and the bolts' halo darker than the map so they read on bright ground
  float charge = (LAST ? 0.06 + 0.06 * (fbm3(vec3(sq(PX) * 0.6, TIME * 0.4 + S)) * 0.5 + 0.5) : 0.0) * shape(0.2, 0.0);
  float a = max(charge, max(glow * 0.55, max(core, max(bloom * 0.45, src))));
  vec3 col = mix(uCore * 0.8, mix(uCore, uEdge, 0.6), smoothstep(0.3, 1.0, glow));
  col = mix(col, vec3(1.0), max(core, src));
  // the storm cloud under the bolts: dark slate, its tops paler, glowing where a flash lights it
  if (cloud > 0.0) {
    vec3 cc = mix(mix(uDeep, vec3(0.16, 0.17, 0.22), 0.6), mix(uDeep, vec3(0.55, 0.58, 0.66), 0.5), cloud * 0.6);
    cc = mix(cc, mix(uCore, uEdge, 0.5), lit);
    float ca = shape(0.08, 0.0) * (0.45 + 0.45 * cloud);
    col = mix(cc, col, max(core, glow * 0.6)); a = max(a, ca);
  }
  // the light it adds
  vec3 light = uCore * (glow * 0.9 + bloom * 0.6 + lit * 0.8) + mix(uEdge, vec3(1.0), 0.6) * (core + src + lit * 0.3);
  emit2(col, a, light);
}

vec3 vramp(float h) {
  if (LAST && uOn < 0.5) { h = clamp(h, 0.0, 1.0); vec3 slate = vec3(0.14, 0.15, 0.2); return mix(mix(slate * 0.6, mix(uDeep, slate, 0.6), smoothstep(0.1, 0.5, h)), mix(uDeep, vec3(0.62, 0.65, 0.74), 0.55), smoothstep(0.5, 1.0, h)); }
  return ramp5(h, vec3(0.03, 0.04, 0.1), vec3(1.0));
}
/** Lightning, on the shared volume: a crackling flash of plasma that splits into forked bolts and dies to wisps; lasting, a churning storm cloud lit from inside as bolts crackle across it. */
void main() {
  setup();
  if (uKind == 4) { oldMain(); return; }
  bool storm = LAST && uOn < 0.5;
  vHeatMul = storm ? 1.0 : 0.62; vFlash = 0.5;
  vTurb = storm ? 0.3 : 0.6; vWarp = storm ? 2.0 : 2.4; vSpeed = storm ? 0.6 : 2.0; vSharp = 2.4; vGrow = 18.0; vDense = 0.35; vCooled = 0.1; vCoolAt = 0.7;
  vSmokeCol = vec3(0.14, 0.15, 0.2); vSmoke = 0.7; vLight = storm ? 0.0 : 0.7; vFlicker = storm ? 0.0 : 0.4; vLastHeat = storm ? 1.0 : 0.35; vRing = 0.8; vRise = 0.04;
  Vol v = volume();
  vec3 col = v.col; float a = v.a; vec3 light = v.light;
  if (storm) a = max(a, shape(0.1, 0.1 * v.n) * 0.55);
  // bolts over it
  float rch = reach(16.0) * 1.03, w = uUnit * 0.028;
  vec2 z = vec2(0.0);
  float live = LAST ? 1.0 : 1.0 - smoothstep(0.5, 0.9, T);
  if (!LAST && uKind == 3) {
    vec2 aa = uOrigin, b = uOrigin + vec2(uFar * rch, 0.0);
    z = max(zap(aa, b, S, 0.025, w * 1.3, 6.0), max(zap(aa, b, S + 1.0, 0.045, w * 0.8, 7.0) * 0.75, zap(aa, b, S + 2.0, 0.06, w * 0.6, 8.0) * 0.55));
    z = max(z, splinters(aa, b, S, 0.025, w * 1.2, 6.0, 6));
  } else if (!LAST && uKind == 2) {
    for (int k = 0; k < 4 + uZ; k++) { float fk = float(k); float ang = (fk / 3.0 - 0.5) * 0.7 + (hash1(S + fk) - 0.5) * 0.15;
      z = max(z, forked(uOrigin, uOrigin + vec2(cos(ang), sin(ang)) * uFar * rch * (0.8 + 0.2 * hash1(S * 3.0 + fk)), S + fk * 9.0, 0.07, w, 5.0)); }
  } else if (!LAST) {
    for (int k = 0; k < 6 + uZ; k++) { float fk = float(k); float ang = (fk + 0.4 * hash1(S + fk)) / 6.0 * 6.2831853;
      z = max(z, forked(uOrigin, uOrigin + vec2(cos(ang), sin(ang)) * uFar * rch * (0.75 + 0.25 * hash1(S * 3.0 + fk)), S + fk * 9.0, 0.08, w, 5.0)); }
  } else {
    z = max(arcs(sq(PX), 2.4, uOn > 0.5 ? 0.6 : 0.4, 0.0, w, 1.0), arcs(sq(PX) + 7.3, 1.3, 0.3, 0.0, w * 0.6, 1.0) * 0.7);
  }
  float m = shape(0.12, 0.0);
  float stutter = 0.88 + 0.12 * noise(vec3(TIME * 6.0, S, 0.0));   // (a gentle waver, never a strobe)
  float core = clamp(z.x * 1.2, 0.0, 1.0) * m * live * stutter, glow = clamp(z.y, 0.0, 1.0) * m * live * (0.8 + 0.2 * stutter);
  // the storm lit from inside where it flashes: near the bolts, and in patches now and then
  if (storm) {
    vec3 fc = cells(sq(PX) * 0.3 + S + 9.0);
    float fph2 = fract(TIME * 0.45 + fc.z * 7.0);
    float flick = smoothstep(0.0, 0.04, fph2) * (1.0 - smoothstep(0.04, 0.2, fph2));
    float lit = clamp(flick * smoothstep(0.65, 0.0, fc.x) * smoothstep(0.0, 0.6, fc.y - fc.x) * 0.8 + glow * 1.5, 0.0, 1.0) * smoothstep(0.2, 0.8, v.heat + 0.3);   // (a soft round glow inside its patch, never reaching its edge: no hard-edged band lit)
    col = mix(col, mix(uCore, uEdge, 0.6), lit * 0.8); light += uCore * lit * 0.8;
  }
  col = mix(col, mix(uCore, uEdge, 0.6), glow * 0.7); a = max(a, glow * 0.55);
  col = mix(col, vec3(1.0), core); a = max(a, core);
  light += uCore * glow * 0.9 + mix(uEdge, vec3(1.0), 0.6) * core;
  if (!storm) vSparks(col, a, light, 0, 24, vec3(1.0), uCore, 0.5);
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const THUNDER = VOL + `
/** Thunder: a blinding ball of sound that swells, then bursts into a great faint dome with a bright rim, dust and sparks flung out; lasting, booms that pulse out. */
void oldMain() {
  setup();
  bool dir = uKind == 2 || uKind == 3;
  float d = uKind == 4 ? abs(wallUV().y) / max(wallHalf() * 2.5, 0.1) : dir ? G : R;
  float n = fbm3(vec3(sq(PX) * 0.7, TIME * 0.8 + S));
  float m = uKind == 4 ? smoothstep(1.0, 0.8, d) : shape(0.05, 0.0);
  vec3 col = uCore; float a = 0.0; vec3 light = vec3(0.0);
  float t = LAST ? fract(TIME * 0.5) : T;
  // 1: the ball, swelling white-hot with a rim of its colour
  float ballR = (dir ? 0.22 : 0.45) * smoothstep(0.0, 0.22, t);
  float pop = smoothstep(0.22, 0.32, t);
  float bd = dir ? length(jet()) / max(uFar / uUnit, 0.01) : R;
  float ball = smoothstep(ballR + 0.02, ballR - 0.04, bd + 0.03 * n) * (1.0 - pop);
  float rim = exp(-pow((bd - ballR) / 0.04, 2.0)) * (1.0 - pop) * step(0.01, ballR);
  // 2: the shock, racing out from where it burst: a thin bright rim, the air behind streaked with dust
  float front = 0.3 + 0.78 * (1.0 - exp(-max(t - 0.22, 0.0) * 6.0));
  float after = pop * (1.0 - smoothstep(0.55, 1.0, t));
  float shock = exp(-pow((d - front) / 0.025, 2.0)) * after;
  float inside = smoothstep(front + 0.02, front - 0.08, d) * after;
  vec3 sA = dir ? vec3(jet().y * 4.0, G * 3.0 - t * 6.0, S) : vec3(DIR * 7.0, R * 2.0 - t * 5.0 + S);
  float dust = pow(1.0 - abs(noise(sA)), 6.0) * inside * smoothstep(0.1, 0.6, d / max(front, 0.01));
  float haze = inside * (0.12 + 0.1 * n);
  // sparks flung out ahead
  vec2 mo = motes(uUnit * 0.35, uUnit * 0.045, vec2(0.0), 0.45, 0.4);
  float sp = mo.x * smoothstep(front + 0.12, front - 0.3, d) * after;
  col = mix(uCore, mix(uEdge, vec3(1.0), 0.4), 0.4 + 0.6 * n);
  a = max(haze, dust * 0.5);
  col = mix(col, mix(uEdge, vec3(1.0), 0.7), max(dust, shock));
  a = max(a, shock * 0.8);
  col = mix(col, vec3(1.0), ball); a = max(a, ball);
  col = mix(col, uCore, rim * (1.0 - ball)); a = max(a, rim);
  col = mix(col, vec3(1.0), sp); a = max(a, sp);
  // the light: the ball's blaze, the rim's shine, sparks
  float bloom = exp(-pow(max(bd - ballR, 0.0) / 0.12, 2.0)) * (1.0 - pop) * step(0.01, ballR);
  light = vec3(1.0) * ball * 0.6 + uCore * (rim * 0.8 + bloom * 0.6) + mix(uEdge, vec3(1.0), 0.5) * (shock * 0.5 + sp * 0.6 + dust * 0.25);
  if (LAST) {
    // between booms, the air keeps rippling with sound, and a second boom is always on its way
    float t2 = fract(TIME * 0.5 + 0.5);
    float front2 = 0.3 + 0.78 * (1.0 - exp(-max(t2 - 0.22, 0.0) * 6.0));
    float shock2 = exp(-pow((d - front2) / 0.025, 2.0)) * smoothstep(0.22, 0.32, t2) * (1.0 - smoothstep(0.55, 1.0, t2));
    float hum = (0.1 + 0.08 * (0.5 + 0.5 * sin(d * 40.0 - TIME * 8.0))) * (0.7 + 0.3 * n);
    col = mix(col, mix(uEdge, vec3(1.0), 0.6), shock2); a = max(a, max(shock2 * 0.8, hum));
    light += mix(uEdge, vec3(1.0), 0.5) * shock2 * 0.5 + uCore * hum * 0.4;
  }
  a *= m * (LAST ? aura(0.45) : 1.0);
  light *= m;
  emit2(col, a, light);
}

vec3 vramp(float h) { return ramp5(h, vec3(0.06, 0.06, 0.1), vec3(1.0)); }
/** Thunder, on the shared volume: a blinding thump that bursts out as a rolling wall of air and dust, shock rings racing out ahead; lasting, booms that roll out again and again; a wall, a rolling band of it booming out of both sides. */
void main() {
  setup();
  vTurb = 0.36; vWarp = 2.2; vSpeed = 1.3; vGrow = 15.0; vDense = 0.3; vCooled = 0.12; vCoolAt = 0.6; vSharp = 1.6; vRing = 1.6; vSoft = 0.7;
  vSmokeCol = mix(vec3(0.62, 0.58, 0.52), uDeep, 0.25); vSmoke = 0.8; vHeatMul = 0.85; vLight = 0.6; vLastHeat = 0.45; vFlicker = 0.25; vRag = 0.18;
  Vol v = volume();
  vec3 col = v.col; float a = v.a; vec3 light = v.light;
  // shock rings racing out (instant), or pulsing out every so often (lasting)
  float rings = 0.0;
  for (int k = 0; k < 3 + uZ; k++) {
    float fk = float(k);
    float ph = LAST ? fract(TIME * 0.45 + fk / 3.0) : clamp((T - fk * 0.08) / 0.55, 0.0, 1.0);
    float at = (uKind == 2 || uKind == 3) ? G : R;
    if (uKind == 4) at = abs(wallUV().y) / max(wallHalf() * 5.0, 0.5);
    float rr = 1.0 - pow(1.0 - ph, 2.0);
    float wob = 0.02 * noise(vec3(DIR * 4.0, fk + S));
    rings += exp(-pow((at - rr * 1.02 + wob) / (0.012 + 0.03 * ph), 2.0)) * (1.0 - ph) * (ph > 0.0 ? 1.0 : 0.0) * (1.0 - fk * 0.25);
  }
  rings *= uKind == 4 ? smoothstep(1.0, 0.3, abs(wallUV().y) / max(wallHalf() * 5.0, 0.5)) : shape(0.3, 0.0);
  vec3 rc = mix(uEdge, vec3(1.0), 0.5);
  col = mix(col, rc, clamp(rings, 0.0, 1.0) * 0.85); a = max(a, clamp(rings, 0.0, 1.0) * 0.75); light += rc * rings * 0.5;
  vSparks(col, a, light, 0, 30, mix(uEdge, vec3(1.0), 0.6), vec3(0.6, 0.55, 0.5), 0.6);
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const ACID = VOL + `
// a spray of acid: a glossy stream from the source fanning into a fine spray of droplets, hissing as it lands
void acidJet() {
  setup();
  vec2 j = jet();
  float len = LAST ? 1.0 : reach(6.0) * 1.05;
  float flow = TIME * (LAST ? 2.5 : 6.0);
  float n = fbm(vec3(j.x * 0.55 - flow, j.y * 1.3, S + TIME * 0.5));
  float spread = uKind == 2 ? 1.0 : 0.0;
  float reachM = smoothstep(len + 0.06, len - 0.1, G + 0.08 * n);
  // the stream: glossy and thick by the source, thinning out
  float stream = smoothstep(0.0, 0.3, SD + (uKind == 3 ? 0.7 : 0.35) * n - 0.15 * G) * reachM * (1.0 - smoothstep(0.35, 0.95, G) * 0.75);
  // the spray: fine droplets streaming out along it, denser by its middle
  vec2 save = PX; PX -= vec2(TIME * uUnit * (LAST ? 2.0 : 5.5), 0.0);
  vec2 d1 = motes(uUnit * 0.16, uUnit * 0.045, vec2(1.5, 0.0), 0.5, 0.85);
  vec2 d2 = motes(uUnit * 0.28, uUnit * 0.07, vec2(1.0, 0.0), 0.7, 0.7);
  PX = save;
  float spray = max(d1.x, d2.x) * smoothstep(-0.25, 0.25, SD + 0.3 * n) * reachM * smoothstep(0.05, 0.4, G);
  float liquid = max(stream, smoothstep(0.25, 0.7, spray));
  float e = 0.05;
  float gx = fbm3(vec3((j.x + e) * 0.55 - flow, j.y * 1.3, S)) - fbm3(vec3(j.x * 0.55 - flow, (j.y + e) * 1.3, S));
  float gloss = pow(clamp(0.5 + gx * 10.0, 0.0, 1.0), 5.0);
  vec3 col = mix(uDeep, uCore, 0.6 + 0.4 * n);
  col = mix(col, uEdge, smoothstep(0.2, 0.9, n) * 0.5);
  col = mix(col, vec3(1.0), gloss * 0.55 * stream);
  float a = liquid * 0.95;
  // a haze of fumes over the spray, thickening where it lands
  float fm = fbm3(vec3(sq(PX) * 0.5 - vec2(TIME * 0.5, 0.0), TIME * 0.3 + S)) * 0.5 + 0.5;
  float fa = smoothstep(-0.15, 0.25, SD + 0.2 * fm) * fm * (0.18 + 0.25 * G) * reachM * (LAST ? 1.0 : smoothstep(0.1, 0.5, T));
  col = mix(col, mix(uEdge, vec3(0.92), 0.4), fa * (1.0 - a)); a = max(a, fa);
  if (!LAST) a *= 1.0 - smoothstep(0.8, 1.0, T);
  emit(col, a);
}
// a wall of acid, seen from above: a seething glossy band oozing out of both sides, bubbles bursting in it
void acidWall() {
  setup();
  vec2 w = wallUV(); float hw = wallHalf(), side = abs(w.y);
  float ooze = fbm3(vec3(w.x * 1.4, (w.y > 0.0 ? 0.0 : 3.0) + TIME * 0.15, S)) * 0.5 + 0.5;
  float reachOut = hw * (1.0 + 1.4 * ooze * ooze) + 0.05;
  float n = fbm(vec3(sq(PX) * 0.9, TIME * 0.5 + S));
  float body = smoothstep(reachOut, reachOut * 0.8, side + 0.08 * n);
  vec3 c = cells(sq(PX) * 2.4 + S);
  float ph = fract(TIME * 0.7 + c.z * 7.0);
  float bub = smoothstep(0.05, 0.0, abs(c.x - (0.08 + 0.3 * ph))) * (1.0 - ph) * step(0.45, c.z) * body * smoothstep(0.0, 0.12, c.y - c.x);
  float e = 0.05;
  float gl = pow(clamp(0.5 + (fbm3(vec3(sq(PX) * 0.9 + vec2(e, 0.0), TIME * 0.5 + S)) - fbm3(vec3(sq(PX) * 0.9 + vec2(0.0, e), TIME * 0.5 + S))) * 10.0, 0.0, 1.0), 5.0);
  vec3 col = mix(uDeep, uCore, 0.55 + 0.45 * n);
  col = mix(col, uEdge, smoothstep(0.3, 0.9, n) * 0.5);
  col = mix(col, vec3(1.0), gl * 0.5 * body);
  col = mix(col, mix(uEdge, vec3(1.0), 0.6), bub);
  col = mix(col, uDeep * 0.7, smoothstep(reachOut * 0.75, reachOut, side) * 0.6);
  emit(col, max(body * 0.93, bub));
}
/** Acid: a splash of glossy green that spreads, bubbles and hisses; lasting, a bubbling pool; a spray from a cone or line; a dripping wall. */
void oldMain() {
  if (uKind == 2 || uKind == 3) { acidJet(); return; }
  if (uKind == 4) { acidWall(); return; }
  setup();
  float rch = reach(8.0);
  vec2 q = sq(PX) * 0.7;
  float n = fbm(vec3(q, S + TIME * (LAST ? 0.25 : 0.6)));
  float n2 = fbm3(vec3(q * 2.2, S + 4.0 + TIME * 0.4));
  // the liquid: blobby, thicker towards its heart, flung out in droplets at its front
  float lq = n + 0.55 * smoothstep(0.0, 0.5, DEPTH) - 0.15 + (LAST ? 0.15 : 0.0);
  float body = smoothstep(0.02, 0.08, lq) * shape(0.05, 0.08 * n) * front(rch * (1.0 + 0.2 * n2), 0.05);
  // gloss: light from the top left catching its ripples
  float e = 0.04;
  float nx = fbm(vec3(q + vec2(e, 0.0), S + TIME * (LAST ? 0.25 : 0.6))) - n;
  float ny = fbm(vec3(q + vec2(0.0, e), S + TIME * (LAST ? 0.25 : 0.6))) - n;
  float gloss = pow(clamp(0.5 + (nx - ny) * 18.0, 0.0, 1.0), 6.0);
  vec3 col = mix(uDeep, uCore, smoothstep(0.02, 0.35, lq));
  col = mix(col, uEdge, smoothstep(0.3, 0.9, n2 + 0.3 * lq) * 0.6);
  col = mix(col, uDeep * 0.7, smoothstep(0.12, 0.02, lq) * 0.8);
  col = mix(col, vec3(1.0), gloss * 0.7);
  float a = body * (0.75 + 0.25 * n2);
  // bubbles: rings that swell and pop
  vec3 c = cells(sq(PX) * 2.2 + S);
  float ph = fract(TIME * 0.7 + c.z * 7.0);
  float br = 0.08 + 0.3 * ph;
  float bub = smoothstep(0.05, 0.0, abs(c.x - br)) * (1.0 - ph) * step(0.45, c.z) * body * smoothstep(0.0, 0.12, c.y - c.x);   // (faded at its patch's edge: no ring cut straight)
  col = mix(col, mix(uEdge, vec3(1.0), 0.6), bub); a = max(a, bub);
  // fumes
  float fm = fbm3(vec3(sq(PX) * 0.4 - vec2(0.0, TIME * 0.2), TIME * 0.3 + S)) * 0.5 + 0.5;
  float fa = shape(0.2, 0.0) * fm * 0.25 * (LAST ? 1.0 : smoothstep(0.2, 0.6, T));
  col = mix(col, mix(uCore, vec3(0.9), 0.5), fa * (1.0 - a)); a = max(a, fa);
  a *= life(0.04, 0.7) * aura(0.3);
  emit(col, a);
}

vec3 vramp(float h) { return ramp5(h, vec3(0.05, 0.08, 0.02), mix(uEdge, vec3(1.0, 1.0, 0.85), 0.6)); }
/** Acid, on the shared volume: a splash of bubbling acid, glossy and churning, droplets flung out and sizzling; fumes rising off it; lasting, a seething pool, bubbles swelling and popping. */
void main() {
  setup();
  vTurb = 0.38; vWarp = 0.7; vSharp = 1.0; vSpeed = LAST ? 0.35 : 0.7; vCooled = 0.7; vCoolAt = 1.0; vLastHeat = 0.7; vFlicker = 0.0; vFlash = 0.3; vRing = 0.3; vRag = 0.16;
  vSmokeCol = mix(uDeep, vec3(0.5, 0.55, 0.4), 0.5); vSmoke = 0.35; vLight = 0.2; vRise = 0.03;
  Vol v = volume();
  // liquid: its edge crisp, its body one glossy pool (deeper colour where it's deeper), not billows
  float liq = smoothstep(0.18, 0.32, v.a);
  float deep = smoothstep(0.1, 0.9, v.heat);
  vec3 col = mix(mix(uDeep, uCore, 0.35), mix(uCore, uEdge, 0.35), deep);
  float a = max(liq * 0.88, v.a * (1.0 - liq) * 0.6); vec3 light = v.light * 0.5;
  // its rim: a darker meniscus, a bright line just inside it
  float rim = smoothstep(0.18, 0.3, v.a) * smoothstep(0.55, 0.3, v.a);
  col = mix(col, uDeep * 0.6, rim * 0.6);
  // gloss: the surface catching the light, its ripples moving
  float e = 0.05; vec2 q = (uKind == 4 ? wallUV() : sq(PX)) * 1.1;
  float h0 = fbm3(vec3(q, TIME * 0.5 + S)) + v.n * 0.4, hx = fbm3(vec3(q + vec2(e, 0.0), TIME * 0.5 + S)) + v.n * 0.4, hy = fbm3(vec3(q + vec2(0.0, e), TIME * 0.5 + S)) + v.n * 0.4;
  vec3 nrm = normalize(vec3((h0 - hx) / e, (h0 - hy) / e, 1.6));
  vec3 rf = reflect(vec3(0.0, 0.0, -1.0), nrm);
  float spec = pow(max(dot(rf, normalize(vec3(-0.4, 0.5, 0.75))), 0.0), 40.0) + 0.35 * pow(max(dot(rf, normalize(vec3(0.5, -0.3, 0.8))), 0.0), 12.0);
  spec *= liq;
  col = mix(col, vec3(1.0, 1.0, 0.92), clamp(spec, 0.0, 1.0) * 0.85); light += vec3(1.0) * spec * 0.35;
  // bubbles swelling and popping
  vec3 c = cells(q * 1.6 + S + floor(TIME * 0.0));
  float ph = fract(TIME * (0.5 + hash1(c.z * 3.0)) + c.z * 9.0);
  float br = 0.12 + 0.25 * ph;
  float bub = smoothstep(0.03, 0.0, abs(c.x - br)) * step(ph, 0.85) * step(0.4, hash1(c.z * 5.0)) * smoothstep(0.3, 0.6, v.heat);
  col = mix(col, mix(uEdge, vec3(1.0), 0.6), bub * 0.8); a = max(a, bub * 0.8 * v.body);
  vSparks(col, a, light, LAST ? 2 : 0, LAST ? 16 : 40, mix(uEdge, vec3(1.0), 0.3), uDeep, LAST ? 0.6 : 1.1);
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const POISON = VOL + `
#define GLOWING 0.0
/** Poison (and mist): a billowing cloud of round, lumpy puffs, lit from above, rolling out and churning. */
void oldMain() {
  setup();
  float rch = LAST ? 1.2 : reach(4.5) * 1.1;
  vec2 drift = vec2(TIME * 0.06, TIME * 0.03);
  if (uKind == 2 || uKind == 3) drift = vec2(-TIME * (LAST ? 0.4 : 1.4), 0.0);
  vec2 q = (uKind == 4 ? wallUV() : sq(PX)) * 0.55 + drift;
  if (uKind == 2 || uKind == 3) q = jet() * vec2(0.5, 0.8) + drift;
  // puffs: round lumps of different sizes, each bulging up in the middle
  vec3 c1 = cells(q + S);
  vec3 c2 = cells(q * 2.1 + S + 3.0);
  vec3 c3 = cells(q * 4.3 + S + 6.0);
  float puff = smoothstep(1.0, 0.0, c1.x) * 0.5 + smoothstep(0.9, 0.0, c2.x) * 0.3 + smoothstep(0.8, 0.0, c3.x) * 0.2;
  float n = fbm(vec3(q * 0.8, TIME * 0.15 + S)) * 0.5 + 0.5;
  float dens = clamp(puff * 1.25 + 0.35 * n - 0.15 + 0.3 * DEPTH, 0.0, 1.0);
  // its edge: scalloped by the puffs
  float m = smoothstep(-0.06, 0.12, SD + 0.22 * (puff - 0.5) + 0.08 * (n - 0.5)) * smoothstep(rch + 0.05, rch - 0.15, G + 0.12 * (1.0 - puff));
  if (uKind == 4) { float hw = wallHalf(); float rOut = hw * (1.2 + 1.6 * puff); m = smoothstep(rOut, rOut * 0.65, abs(wallUV().y)); dens = clamp(dens + 0.2, 0.0, 1.0); }
  // lit from the top: each puff light on top, shadowed underneath
  vec3 u1 = cells(q + S + vec2(0.0, -0.18));
  float top = clamp((c1.x - u1.x) * 2.5 + 0.5, 0.0, 1.0);
  float lit = clamp(0.35 + 0.75 * top * smoothstep(0.9, 0.2, c1.x) + 0.25 * n, 0.0, 1.0);
  vec3 sick = mix(uCore, vec3(dot(uCore, vec3(0.33))), 0.35);
  vec3 col = mix(uDeep, sick, smoothstep(0.1, 0.8, dens));
  col = mix(col, mix(uEdge, vec3(0.9, 0.95, 0.75), 0.3), lit * 0.4);
  col *= 0.8 + 0.3 * lit;
  // a fine grain through it, like JB2A's
  float grain = noise(vec3(sq(PX) * 6.0, TIME * 0.8 + S)) * 0.5 + 0.5;
  col *= 0.92 + 0.16 * grain;
  float a = m * (0.3 + 0.5 * dens);
  a *= life(0.08, 0.6) * aura(0.35);
  // a burst of mist (Misty Step): it swirls and glows as it goes
  vec3 light = vec3(0.0);
  if (!LAST && uKind != 2 && uKind != 3 && uKind != 4) {
    float sw = fbm3(vec3(vec2(cos(atan(REL.y, REL.x) + TIME * 2.0), sin(atan(REL.y, REL.x) + TIME * 2.0)) * 1.5 + R * 2.0, TIME + S)) * 0.5 + 0.5;
    light = mix(uCore, uEdge, sw) * smoothstep(0.45, 0.9, dens * sw + 0.2) * m * (1.0 - smoothstep(0.3, 0.9, T)) * GLOWING;
  }
  emit2(col, a, light);
}

vec3 vramp(float h) { return ramp5(h, uDeep * 0.35, mix(uEdge, vec3(1.0), 0.25)); }
/** Poison, on the shared volume: great soft billows of choking gas, rolling and curling over each other, darker in their folds, spores drifting in it. */
void main() {
  setup();
  bool jetK = uKind == 2 || uKind == 3;
  vTurb = 0.4; vWarp = 3.2; vSpeed = jetK ? 1.3 : 0.55; vSharp = 1.7; vGrow = jetK ? 11.0 : 5.5; vDense = 0.5; vCooled = 0.6; vCoolAt = 1.0; vFlash = 0.1; vRing = 0.0; vRag = 0.55;
  vLastHeat = 0.7; vFlicker = 0.0; vSmoke = 0.9; vSmokeCol = mix(uDeep, uCore, 0.3) * 0.7; vLight = 0.1; vRise = 0.06; vSoft = 0.3;
  Vol v = volume();
  // gas: wisps and curls, thin where it thins, never a solid lump
  float wisp = smoothstep(0.15, 0.75, v.heat);
  vec3 col = v.col; float a = v.a * (0.28 + 0.5 * wisp); vec3 light = v.light;
  // spray (a cone or line): a fine mist of droplets streaming out
  if (jetK) {
    vec2 j = jet();
    float streak = pow(max(noise(vec3(j.x * 0.9 - TIME * 7.0, j.y * 9.0, S)), 0.0), 2.0) * 2.5;
    float fine = pow(max(noise(vec3(j.x * 2.5 - TIME * 10.0, j.y * 18.0, S + 3.0)), 0.0), 3.0) * 4.0;
    float sprayOn = smoothstep(-0.1, 0.15, SD) * smoothstep(reach(6.0) * 1.05 + 0.05, reach(6.0) - 0.1, G) * (LAST ? 1.0 : 1.0 - smoothstep(0.55, 0.9, T));
    float spray = clamp(streak + fine, 0.0, 1.0) * sprayOn;
    col = mix(col, mix(uCore, uEdge, 0.6), spray * 0.8); a = max(a, spray * 0.55);
  }
  vSparks(col, a, light, jetK && !LAST ? 0 : 2, jetK ? 48 : 22, mix(uEdge, vec3(1.0), 0.4), uCore, jetK ? 0.35 : 0.45);
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const NECROTIC = VOL + `
vec3 vramp(float h) { h = clamp(h, 0.0, 1.0); vec3 c = mix(vec3(0.015, 0.02, 0.015), mix(uEdge, uDeep, 0.5), smoothstep(0.05, 0.4, h)); c = mix(c, uCore * 0.85, smoothstep(0.45, 0.8, h)); return mix(c, mix(uCore, vec3(0.9, 1.0, 0.85), 0.5), smoothstep(0.85, 1.05, h)); }
// wisps of life being drawn in: thin glowing streaks spiralling in to 'to' (squares, round it), 'n' of them round
float drain(vec2 rel, float n, float speed, float twist) {
  float r = length(rel), ang = atan(rel.y, rel.x);
  float sp = ang + twist / (0.6 + r) + 3.14159265 / n;   // spiralling: the nearer the heart, the more they've turned (none along the middle)
  float k = sp / 6.2831853 * n;
  float idk = floor(k + 0.5), off = (k - idk) / n * 6.2831853 * r;
  float id = mod(idk, n);                             // (the same streak either side of where the angle wraps round)
  float h = hash1(id * 3.7 + S);
  // each a broken streak, its pieces racing inwards
  float run = fract(r * (0.8 + 0.5 * h) + TIME * speed * (0.8 + 0.4 * h) + h * 7.0);
  // a bright head racing in, a long fading tail behind it
  float piece = speed < 0.0 ? smoothstep(1.0, 0.97, run) * pow(run, 2.2) : smoothstep(0.0, 0.03, run) * pow(1.0 - run, 2.2);   // (flowing out: its head leads, outermost)
  float w = 0.02 + 0.025 * r;
  return smoothstep(w, 0.0, abs(off)) * piece;
}
/** Necrotic: the life drawn out of everything in it: a pall of black smoke settling over it, sickly wisps of life streaming in to its heart, a cold glow there; the ground greying as it withers. */
void main() {
  setup();
  bool jetK = uKind == 2 || uKind == 3;
  vTurb = 0.4; vWarp = 2.2; vSwirl = -1.6; vSpeed = LAST ? 0.5 : 0.8; vSharp = 2.2; vCooled = 0.3; vCoolAt = 0.95; vFlash = 0.0; vRing = 0.0; vRag = 0.4;
  vSmoke = 1.6; vSmokeCol = vec3(0.03, 0.035, 0.03); vLight = 0.45; vLastHeat = 0.55; vFlicker = 0.1; vRise = -0.04; vHeatMul = 0.85;
  Vol v = volume();
  vec3 col = v.col; float a = v.a; vec3 light = v.light;
  // the wisps of life, streaming in from its edge to its heart (a cone or line: back to where it starts)
  vec2 rel = jetK ? jet() * vec2(1.0, 2.0) : REL / max(uUnit, 1.0);
  float on = LAST ? 1.0 : smoothstep(0.15, 0.35, T) * (1.0 - smoothstep(0.75, 1.0, T));
  // (not on a line: squeezed into it, they ran down its middle as a dashed line)
  float wisp = uKind == 4 || uKind == 3 ? 0.0 : drain(rel, jetK ? 7.0 : 11.0, jetK ? -0.9 : 0.6, jetK ? 0.0 : 1.8) * on * shape(0.2, 0.0);
  vec3 wc = mix(uCore, vec3(0.85, 1.0, 0.8), 0.35);
  col = mix(col, wc, wisp * 0.9); a = max(a, wisp * 0.85); light += uCore * wisp * 0.7;
  // the cold glow at its heart, as it feeds (round ones and where a cone or line starts)
  float heart = uKind == 4 ? 0.0 : exp(-dot(rel, rel) / (jetK ? 0.15 : 0.5 + 0.02 * uFar / uUnit)) * on * (0.7 + 0.3 * sin(TIME * 5.0));
  col = mix(col, wc, heart * 0.7); a = max(a, heart * 0.7); light += uCore * heart * 0.6;
  // the ground withering: drained to grey under it
  if (uKind != 4) { float wither = shape(0.1, 0.0) * 0.18 * (LAST ? 1.0 : smoothstep(0.3, 0.7, T) * (1.0 - smoothstep(0.85, 1.0, T))); col = mix(vec3(0.32, 0.33, 0.3), col, clamp(a * 1.4, 0.0, 1.0)); a = max(a, wither); }
  vSparks(col, a, light, jetK ? (LAST ? 2 : 0) : 3, 34, wc, uCore, 0.45);
  a *= aura(0.4);
  emit2(col, a, light);
}`;

const ELDRITCH = VOL + `
/** Necrotic: black tendrils writhing out from a sickly glowing heart, a haze of the colour round them, motes of death drifting; cones and lines reach with them, walls sprout them from both sides. */
// the tendrils at this point: (how much it's in one, how near its edge); 'base' the point they grow from, 'way' (zero: all round)
vec2 tendrils(vec2 base, float n, float len, float way, float spread) {
  vec2 rel = (PX - base) / max(uUnit, 1.0);
  float r = length(rel), ang = atan(rel.y, rel.x);
  float best = 0.0, edge = 0.0;
  float sect = floor((ang + 3.14159) / 6.2831853 * n);
  for (int k = -1; k <= 1 + uZ; k++) {
    float id = mod(sect + float(k), n);
    float aim = way != 0.0 ? way + (hash1(id * 2.3 + S) - 0.5) * spread : (id + 0.5 + (hash1(id * 3.1 + S) - 0.5) * 0.5) / n * 6.2831853 - 3.14159;
    float L = len * (0.6 + 0.4 * hash1(id * 7.7 + S));
    float u = r / max(L, 0.01);
    if (u > 1.0) continue;
    float writhe = sin(r * 2.6 - TIME * (1.8 + hash1(id) * 1.4) + id * 2.0) * 0.32 * u + sin(r * 5.3 + TIME * 2.3 + id) * 0.09 * u;
    float da = atan(sin(ang - aim - writhe / max(r, 0.3)), cos(ang - aim - writhe / max(r, 0.3)));
    float across = abs(da) * r;
    float width = (0.22 + 0.1 * hash1(id * 5.0 + S)) * pow(1.0 - u, 0.7) + 0.02;
    float inT = smoothstep(width, width * 0.6, across);
    if (inT > best) { best = inT; edge = smoothstep(width * 0.5, width, across); }
  }
  return vec2(best, edge);
}
void oldMain() {
  setup();
  float grow = LAST ? 1.0 : smoothstep(0.0, 0.3, T) * (1.0 - 0.3 * smoothstep(0.55, 0.95, T));
  vec2 t = vec2(0.0);
  float reachSq = uFar / max(uUnit, 1.0);
  if (uKind == 2 || uKind == 3) {
    t = tendrils(uOrigin, uKind == 2 ? 7.0 : 3.0, reachSq * grow * 1.05, 0.0001, uKind == 2 ? 0.8 : 0.08);
  } else if (uKind == 4) {
    // from points along the wall's line, out of either side
    vec2 w = wallUV(); float cell = floor(w.x / 1.2);
    float side = w.y > 0.0 ? 1.0 : -1.0;
    vec2 lp = vec2(fract(w.x / 1.2) - 0.5, abs(w.y) / 1.2);
    float r = length(lp) * 1.2, ang = atan(lp.y, lp.x);
    float aim = 1.5708 + (hash1(cell * 3.3 + side + S) - 0.5) * 0.9;
    float writhe = sin(r * 2.6 - TIME * 2.0 + cell) * 0.35 * r;
    float across = abs(atan(sin(ang - aim - writhe), cos(ang - aim - writhe))) * r;
    float L = wallHalf() * 2.0 + 0.8 * hash1(cell * 7.1 + side + S);
    float u = r / L, width = 0.2 * pow(max(1.0 - u, 0.0), 0.7);
    float band = smoothstep(wallHalf() + 0.05, wallHalf() - 0.05, abs(w.y));
    t = vec2(max(band, step(u, 1.0) * smoothstep(width, width * 0.6, across)), smoothstep(width * 0.5, width, across) * (1.0 - band));
  } else {
    t = tendrils(uOrigin, uOn > 0.5 ? 8.0 : 14.0, reachSq * grow * (uOn > 0.5 ? 1.3 : 1.0), 0.0, 0.0);
  }
  float m = (uKind == 4 ? 1.0 : shape(0.3, 0.0));
  float tend = t.x * m;
  // its heart: a swirl of the colour, glowing (round ones), and a haze of it round the tendrils
  vec2 p = REL / max(uFar, 1.0);
  float sw = fbm3(vec3(vec2(cos(atan(p.y, p.x) + TIME * 0.8), sin(atan(p.y, p.x) + TIME * 0.8)) * 2.0 + length(p) * 3.0, TIME * 0.4 + S)) * 0.5 + 0.5;
  float heart = (uKind == 0 || uKind == 1) ? smoothstep(0.32, 0.0, length(p)) * (0.6 + 0.4 * sw) * grow : 0.0;
  float haze = t.y * tend * 0.0 + smoothstep(0.0, 0.6, tend) * (1.0 - tend) * 0.0;
  float halo = (1.0 - t.x) * smoothstep(0.0, 1.0, tendrils(uOrigin + vec2(0.0), 14.0, reachSq * grow * 1.1, 0.0, 0.0).x) * 0.0;
  vec3 col = mix(uDeep * 0.6, uDeep, t.y);
  col = mix(col, uCore, t.y * 0.8);
  float a = tend;
  col = mix(col, mix(uCore, uEdge, 0.3), heart * (1.0 - tend * 0.5)); a = max(a, heart * 0.9);
  // the glow of the colour round each tendril (drawn as added light), and motes of death drifting up
  vec2 mo = motes(uUnit * 0.6, uUnit * 0.06, vec2(0.1, -0.9), LAST ? 2.5 : 1.2, 0.4);
  float mote = mo.x * m * grow;
  col = mix(col, uCore, mote * (1.0 - a)); a = max(a, mote * 0.8);
  vec3 light = uCore * (t.y * tend * 0.7 + heart * 0.6 + mote * 0.4);
  if (!LAST) a *= 1.0 - smoothstep(0.75, 1.0, T);
  a *= aura(0.4);
  emit2(col, a, light);
}

vec3 vramp(float h) { h = clamp(h, 0.0, 1.0); vec3 c = mix(vec3(0.02, 0.01, 0.03), uDeep * 0.5 + uCore * 0.1, smoothstep(0.05, 0.35, h)); c = mix(c, uCore, smoothstep(0.4, 0.75, h)); return mix(c, mix(uCore, vec3(1.0), 0.45), smoothstep(0.8, 1.05, h)); }
/** Eldritch (Hunger and Arms of Hadar, Black Tentacles): a swirling burst of black smoke, the colour glowing in its folds, tendrils writhing out of it, motes drawn in. */
void main() {
  setup();
  vTurb = 0.4; vWarp = 2.4; vSwirl = 2.2; vSpeed = LAST ? 0.6 : 1.0; vSharp = 2.0; vCooled = 0.35; vCoolAt = 0.95; vFlash = 0.6; vRing = 0.0;
  vSmoke = 1.3; vSmokeCol = vec3(0.04, 0.03, 0.05); vLight = 0.5; vLastHeat = 0.6; vFlicker = 0.08; vRise = -0.03;
  Vol v = volume();
  vec3 col = v.col; float a = v.a; vec3 light = v.light;
  // tendrils writhing out of it
  float grow = LAST ? 1.0 : smoothstep(0.0, 0.3, T) * (1.0 - 0.3 * smoothstep(0.55, 0.95, T));
  float reachSq = uFar / max(uUnit, 1.0);
  vec2 t = vec2(0.0);
  if (uKind == 2 || uKind == 3) t = tendrils(uOrigin, uKind == 2 ? 7.0 : 3.0, reachSq * grow * 1.05, 0.0001, uKind == 2 ? 0.8 : 0.08);
  else if (uKind != 4) t = tendrils(uOrigin, uOn > 0.5 ? 8.0 : 12.0, reachSq * grow * (uOn > 0.5 ? 1.3 : 1.05), 0.0, 0.0);
  float tend = t.x * (uKind == 4 ? 0.0 : shape(0.35, 0.0)) * (LAST ? 1.0 : 1.0 - smoothstep(0.75, 1.0, T));
  vec3 tc = mix(vec3(0.03, 0.02, 0.04), uCore * 0.9, t.y * 0.8);
  col = mix(col, tc, tend); a = max(a, tend); light += uCore * t.y * tend * 0.6;
  vSparks(col, a, light, 3, 30, mix(uCore, vec3(1.0), 0.3), uCore, 0.5);
  a *= aura(0.4);
  emit2(col, a, light);
}`;

const RADIANT = VOL + `
// a wall of light: a bright line down its middle, beams streaming out of either side, motes rising off it
void radiantWall() {
  setup();
  vec2 w = wallUV(); float hw = wallHalf(), side = abs(w.y);
  float breathe = 0.85 + 0.15 * sin(TIME * 1.6);
  float core = exp(-pow(side / max(hw * 0.5, 0.05), 2.0)) * breathe;
  float beams = smoothstep(0.45, 0.95, noise(vec3(w.x * 2.2, TIME * 0.35, S)) * 0.5 + 0.5) * exp(-side / max(hw * 2.2, 0.1));
  float glow = exp(-side / max(hw * 1.2, 0.1));
  vec2 mo = motes(uUnit * 0.5, uUnit * 0.045, vec2(0.0, 0.9), 2.4, 0.5);
  float mote = mo.x * smoothstep(hw * 3.0, hw, side);
  vec3 col = mix(uCore, mix(uEdge, vec3(1.0), 0.6), core);
  float a = max(max(core * 0.85, glow * 0.25), max(beams * 0.35, mote * 0.8));
  vec3 light = mix(uEdge, vec3(1.0), 0.5) * (core * 0.8 + mote * 0.6) + uCore * (beams * 0.6 + glow * 0.3);
  emit2(col, a, light);
}
/** Radiant: a column of holy light seen from above: a starburst at its heart, soft rings of light, a bright rim, motes and spirits drifting; a beam along a line or cone. */
void oldMain() {
  if (uKind == 4) { radiantWall(); return; }
  setup();
  bool dir = uKind == 2 || uKind == 3;
  float rch = reach(7.0);
  float m = shape(0.06, 0.0) * front(rch, 0.06);
  float t = LAST ? 1.0 : T;
  float breathe = 0.85 + 0.15 * sin(TIME * 1.6);
  vec2 j = jet();
  // the heart: a star of light, long thin spikes and a soft core
  vec2 hp = dir ? j : REL / uUnit;
  float hr = length(hp);
  float ang = atan(hp.y, hp.x);
  float spikes = pow(abs(cos(ang * 2.0)), 60.0) * exp(-hr * 1.1) + pow(abs(cos(ang * 2.0 + 0.785)), 90.0) * exp(-hr * 1.8) * 0.7;
  float core = exp(-hr * hr * 2.2);
  float heart = (core + spikes) * (LAST ? breathe : 1.0 - smoothstep(0.4, 0.9, t));
  // rings of light (round ones), or the beam (a line or cone): soft, slowly breathing
  float rings = 0.0, beam = 0.0;
  if (dir) {
    float across = abs(j.y) / max(uKind == 2 ? 0.25 + G * 2.0 : uFar * 0.001 + 0.5, 0.1);
    beam = exp(-across * across * 3.0) * smoothstep(-0.1, 0.2, SD) * (0.6 + 0.4 * noise(vec3(j.x * 0.8 - TIME * 3.0, 0.0, S)));
  } else {
    for (int k = 0; k < 3 + uZ; k++) { float fk = float(k); float at = 0.35 + 0.25 * fk + 0.03 * sin(TIME * (0.7 + fk * 0.3) + fk); rings += exp(-pow((R - at) / (0.03 + 0.015 * fk), 2.0)) * (0.5 - 0.1 * fk); }
    rings *= breathe;
  }
  float rim = exp(-pow(SD / 0.035, 2.0)) * (dir ? 0.5 : 1.0);
  // light filling it, finer rays turning slowly through it
  float rays = dir ? 0.0 : smoothstep(0.55, 1.0, rayN(16.0, TIME * 0.05)) * 0.25;
  float fill = m * (0.12 + 0.1 * exp(-R * R * 2.0) + rays);
  // motes drifting up, and spirits gliding round (an aura)
  vec2 mo = motes(uUnit * 0.5, uUnit * 0.045, vec2(0.0, 0.9), 2.4, 0.5);
  float spirit = 0.0;
  if (uSee > 0.5 || (LAST && !dir)) {
    float sa = atan(REL.y, REL.x) - TIME * 0.5;
    float band = exp(-pow((R - 0.62 - 0.12 * sin(sa * 3.0 + TIME)) / 0.05, 2.0));
    spirit = band * smoothstep(0.6, 0.95, noise(vec3(sa * 2.0, TIME * 0.3, S))) * 0.9;
  }
  vec3 col = mix(uCore, uEdge, 0.4);
  float a = fill;
  a = max(a, m * (rings * 0.55 + beam * 0.5 + rim * 0.75 + mo.x * 0.8 + spirit * 0.7));
  a = max(a, heart * 0.8 * shape(0.3, 0.0));
  col = mix(col, mix(uEdge, vec3(1.0), 0.6), clamp(rings + rim + heart + spirit, 0.0, 1.0));
  vec3 light = (mix(uEdge, vec3(1.0), 0.5) * (heart * 0.9 + rim * 0.5 + mo.x * 0.6 + spirit * 0.5) + uCore * (rings * 0.6 + beam * 0.8 + rays * m * 0.5)) * (LAST ? 1.0 : 1.0 - smoothstep(0.6, 1.0, t));
  light *= max(m, heart);
  if (!LAST) a *= 1.0 - smoothstep(0.7, 1.0, t);
  a *= aura(0.4);
  emit2(col, a, light);
}

vec3 vramp(float h) { return ramp5(h, mix(uDeep, uCore, 0.5) * 0.8, vec3(1.0)); }
/** Radiant, on the shared volume: a soft blaze of holy light, rays streaming out of it, its heart white, motes rising; lasting, a column of light, its rays turning slowly. */
void main() {
  setup();
  if (uKind == 4) { radiantWall(); return; }
  vTurb = 0.3; vWarp = 1.0; vSpeed = 0.6; vSharp = 0.7; vCooled = 0.4; vCoolAt = 0.95; vFlash = 1.2; vRing = 1.2; vSmoke = 0.0; vLight = 0.9; vLastHeat = 0.85; vHeatMul = 0.85; vFlicker = 0.06; vSoft = 0.6; vRise = 0.0;
  Vol v = volume();
  vec3 col = v.col; float a = v.a * 0.85; vec3 light = v.light;
  // rays of light out of it
  float ry = (uKind == 2 || uKind == 3) ? pow(0.5 + 0.5 * sin(jet().y * 5.0 + noise(vec3(jet().y * 2.0, TIME * 0.5, S)) * 3.0), 6.0) * smoothstep(-0.1, 0.2, SD)
           : rays(9.0, 16.0, 0.0) * (0.35 + 0.65 * smoothstep(0.3, 0.8, noise(vec3(atan(REL.y, REL.x) * 3.0, TIME * 0.7, S)) * 0.5 + 0.5)) * smoothstep(1.05, 0.15, R) * smoothstep(0.0, 0.25, R);
  float on = (LAST ? 0.8 : smoothstep(0.0, 0.15, T) * (1.0 - smoothstep(0.6, 1.0, T))) * shape(0.2, 0.0);
  ry *= on * (0.35 + 0.65 * v.body);
  vec3 rc = mix(uEdge, vec3(1.0), 0.6);
  col = mix(col, rc, ry * 0.4); a = max(a, ry * 0.3); light += rc * ry * 0.5;
  vSparks(col, a, light, 2, 30, vec3(1.0), uEdge, 0.5);
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const FORCE = VOL + `
// force through a cone, line or wall: a plane of hexagons, lit by the front sweeping out (each cell flaring as it
// passes, then going out one by one); a wall, a barrier of them with bright edges and a sheen running along it
void forceShape() {
  setup();
  bool wall = uKind == 4;
  vec2 q = wall ? wallUV() : jet();
  vec2 hx = hexes(q * (wall ? 1.8 : 1.3) + vec2(S));
  float lines = smoothstep(0.07, 0.0, hx.x);
  float front = LAST ? 9.0 : reach(5.0) * 1.05;
  float d = wall ? 0.0 : G;
  float passed = smoothstep(front + 0.03, front - 0.03, d);
  float flare = wall ? 0.0 : exp(-pow((d - front) / 0.07, 2.0)) * (LAST ? 0.0 : 1.0);
  float out1 = LAST ? 1.0 : 1.0 - smoothstep(0.45 + 0.4 * hx.y, 0.55 + 0.4 * hx.y, T);
  float m = (wall ? smoothstep(wallHalf() * 1.05 + 0.03, wallHalf() * 1.05 - 0.03, abs(q.y)) : shape(0.03, 0.0)) * passed * out1;
  float lit = 0.5 + 0.5 * sin(hx.y * 30.0 + TIME * 3.0 - d * 6.0);
  float sheen = wall ? exp(-pow(fract(q.x * 0.12 - TIME * 0.25) - 0.5, 2.0) * 80.0) : 0.0;
  float beam = uKind == 3 ? exp(-pow(q.y / 0.12, 2.0)) * (0.6 + 0.4 * sin(q.x * 3.0 - TIME * 10.0)) : 0.0;
  float edge = wall ? smoothstep(0.05, 0.0, abs(abs(q.y) - wallHalf())) : exp(-pow(SD / 0.04, 2.0));
  vec3 col = mix(uCore, uEdge, lit * 0.4);
  float a = m * (0.06 + 0.08 * lit * lit);
  col = mix(col, mix(uCore, uEdge, 0.6), lines); a = max(a, m * lines * (0.3 + 0.3 * lit));
  col = mix(col, vec3(1.0), clamp(flare + sheen + beam, 0.0, 1.0) * 0.6); a = max(a, (flare * shape(0.1, 0.0) + (sheen + beam + edge * 0.7) * m));
  vec3 light = mix(uEdge, vec3(1.0), 0.5) * (flare * shape(0.1, 0.0) * 0.8 + (sheen * 0.5 + beam * 0.7 + edge * 0.4 + lines * lit * 0.25) * m);
  emit2(col, a, light);
}
/** Force: shimmering planes of hexagons, a shockwave as it lands, its edges bright like glass. */
void oldMain() {
  if (uKind == 2 || uKind == 3 || uKind == 4) { forceShape(); return; }
  setup();
  float rch = reach(10.0);
  vec2 hx = hexes(sq(PX) * 1.4 + vec2(S));
  float lit = 0.5 + 0.5 * sin(hx.y * 30.0 + TIME * 3.0 - R * 6.0);
  float m = shape(0.03, 0.0) * front(rch, 0.04);
  float lines = smoothstep(0.06, 0.0, hx.x);
  vec3 col = mix(uCore, uEdge, lit * 0.5);
  float a = m * (0.08 + 0.1 * lit * lit);
  col = mix(col, mix(uCore, uEdge, 0.6), lines * (0.5 + 0.5 * lit)); a = max(a, m * lines * (0.35 + 0.3 * lit));
  // its edge, like the edge of glass
  float edge = exp(-pow(SD / 0.035, 2.0)) * (uKind == 3 ? 0.6 : 1.0);
  col = mix(col, vec3(1.0), edge * 0.6); a = max(a, edge * 0.9 * front(rch, 0.04));
  // the blow landing: a shockwave out
  if (!LAST) {
    float sw = exp(-pow((G - reach(6.0) * 1.05) / (0.03 + 0.05 * T), 2.0)) * (1.0 - smoothstep(0.1, 0.5, T)) * shape(0.1, 0.0);
    col = mix(col, vec3(1.0), sw * 0.7); a = max(a, sw);
  } else {
    // a slow shimmer sweeping across it
    float sweep = exp(-pow(fract(dot(sq(PX), vec2(0.07, 0.05)) - TIME * 0.18) - 0.5, 2.0) * 60.0) * m;
    col = mix(col, vec3(1.0), sweep * 0.5); a = max(a, sweep * 0.5);
  }
  a *= life(0.02, 0.6) * aura(0.4);
  emit(col, a);
}

vec3 vramp(float h) { return ramp5(h, uDeep * 0.4, vec3(1.0)); }
/** Force, on the shared volume: a hammer of energy bursting out, a shockwave racing ahead, a shell of hexagons flashing where it strikes; lasting, a shimmering wall of hexagons. */
void main() {
  setup();
  if (LAST || uKind == 4) { oldMain(); return; }
  vTurb = 0.5; vWarp = 0.9; vSpeed = 1.4; vSharp = 1.6; vGrow = 16.0; vDense = 0.35; vCooled = 0.12; vCoolAt = 0.7; vRing = 2.0; vSmoke = 0.0; vLight = 0.7; vSoft = 0.5; vRag = 0.15;
  Vol v = volume();
  vec3 col = v.col; float a = v.a; vec3 light = v.light;
  vec2 hx = hexes(sq(PX) * 1.6);
  float edge = smoothstep(0.06, 0.0, hx.x);
  float sweep = (uKind == 2 || uKind == 3) ? G : R;
  float wave = exp(-pow((sweep - reach(6.0) * 1.02) / 0.12, 2.0)) * (1.0 - smoothstep(0.5, 0.9, T));
  float br = smoothstep(0.49, 0.51, T);                 // when the shell shatters
  float hexL = edge * (wave + 0.15 * v.body * (1.0 - smoothstep(0.3, 0.8, T))) * shape(0.1, 0.0) * (0.6 + 0.4 * hx.y) * (1.0 - br);
  vec3 hc = mix(uEdge, vec3(1.0), 0.5);
  col = mix(col, hc, clamp(hexL, 0.0, 1.0)); a = max(a, clamp(hexL, 0.0, 1.0) * 0.9); light += hc * hexL * 0.6;
  // the shell of hexagons shattering: just before, cracks flash along every edge; then each hexagon breaks into three
  // wedges, and every wedge flies out from the heart on its own, tumbling (its face catching the light as it turns),
  // spreading apart from its neighbours, fading out
  float crackFlash = smoothstep(0.42, 0.5, T) * (1.0 - smoothstep(0.5, 0.56, T));
  col = mix(col, vec3(1.0), edge * crackFlash * shape(0.1, 0.0)); a = max(a, edge * crackFlash * shape(0.1, 0.0)); light += vec3(1.0) * edge * crackFlash * 0.6;
  if (T > 0.5) {
    const float SC = 1.6;                               // (hexagons a square across: as the shell drew them)
    vec2 Q = (PX - uOrigin) / max(uUnit, 1.0) * SC;
    float tt = (T - 0.5) / 0.5;
    // where this point might have come from: back in along its way out, about as far as the shards have gone
    float push = 1.0 + 1.1 * tt, ease0 = 1.0 - pow(1.0 - tt, 2.0);
    vec2 g0 = (Q - (length(Q) > 0.01 ? normalize(Q) : vec2(0.0)) * ease0 * 1.0) / push;
    vec2 hx0 = hexes(g0);
    const vec2 kk = vec2(1.0, 1.7320508);
    vec2 aa = mod(g0, kk) - kk * 0.5, bb = mod(g0 - kk * 0.5, kk) - kk * 0.5;
    vec2 near = g0 - (dot(aa, aa) < dot(bb, bb) ? aa : bb);     // the centre of the hexagon it was in
    float shard = 0.0, face = 0.0, rim = 0.0;
    for (int n = 0; n < 19 + uZ; n++) {
      // (it and the two rings of hexagons round it)
      float fn = float(n);
      vec2 off = n == 0 ? vec2(0.0) : n < 7 ? vec2(cos((fn - 1.0) * 1.0472), sin((fn - 1.0) * 1.0472)) : n < 13 ? 2.0 * vec2(cos((fn - 7.0) * 1.0472), sin((fn - 7.0) * 1.0472)) : 1.7320508 * vec2(cos((fn - 13.0) * 1.0472 + 0.5236), sin((fn - 13.0) * 1.0472 + 0.5236));
      vec2 C = near + off;
      // (snapped to the lattice, and named by whole numbers: the same hexagon for every point of it)
      vec2 ij = vec2(floor(C.x * 2.0 + 0.5), floor(C.y / 0.8660254 + 0.5));
      C = vec2(ij.x * 0.5, ij.y * 0.8660254);
      float h = hash1(ij.x * 17.31 + ij.y * 91.73 + S);
      // only hexagons that were in it
      vec2 at = uOrigin + C / SC * uUnit;
      if (field(at).a < 0.5) continue;
      float tc = clamp((T - 0.5 - h * 0.06) / 0.5, 0.0, 1.0); if (tc <= 0.0) continue;
      vec2 way = length(C) > 0.01 ? normalize(C) : vec2(1.0, 0.0);
      for (int w = 0; w < 3 + uZ; w++) {
        float fw = float(w);
        float mid = (fw + 0.5) * 2.0944 + h * 6.2831853;          // its wedge's middle, an angle
        vec2 wdir = vec2(cos(mid), sin(mid));
        float hw = fract(h * 7.31 + fw * 0.37);
        // flying: out from the heart (faster for the far ones), apart from its fellows, slowing; turning as it goes
        float ease = 1.0 - pow(1.0 - tc, 2.0);
        vec2 move = way * (length(C) * 1.1 * tc + (0.6 + 0.8 * hw) * ease) + wdir * 0.35 * ease;
        float spin = (hw - 0.5) * 7.0 * ease;
        vec2 l = Q - (C + move);
        l = mat2(cos(-spin), -sin(-spin), sin(-spin), cos(-spin)) * l / (1.0 - 0.35 * tc);   // (shrinking as it goes)
        // inside the hexagon, and inside this wedge (its sector), short of the cracks between them
        vec2 la = abs(l);
        float e = 0.5 - max(dot(la, normalize(kk)), la.x);
        if (e < 0.0) continue;
        float an = atan(l.y, l.x) - h * 6.2831853;
        float sect = mod(an, 6.2831853) / 2.0944;
        if (floor(sect) != fw) continue;
        float fs = fract(sect);
        float cut = min(fs, 1.0 - fs) * 2.0944 * length(l);       // how far from the cracks
        float inS = smoothstep(0.0, 0.02, e) * smoothstep(0.0, 0.025, cut - 0.01) * (1.0 - tc * tc);
        if (inS > shard) {
          shard = inS;
          face = 0.5 + 0.5 * cos(spin * 2.5 + h * 9.0 + fw);
          rim = smoothstep(0.05, 0.0, min(e, cut)) * inS;
        }
      }
    }
    vec3 sc = mix(mix(uCore, uDeep, 0.3), mix(uEdge, vec3(1.0), 0.6), face);
    col = mix(col, sc, shard * 0.85); a = max(a, shard * (0.3 + 0.4 * face));
    col = mix(col, vec3(1.0), rim * 0.7); a = max(a, rim * 0.9);
    light += mix(uEdge, vec3(1.0), 0.5) * (shard * face * face * 0.6 + rim * 0.5);
  }
  vSparks(col, a, light, 0, 20, vec3(1.0), uCore, 0.5);
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const PSYCHIC = VOL + `
// a mind blast: waves of psychic force racing out from the source, each a bright crest over a dark trough, the air
// between shivering with static; colours splitting at the crests
void mindBlast() {
  setup();
  bool wall = uKind == 4;
  float d = wall ? abs(wallUV().y) / max(wallHalf() * 3.0, 0.1) : G;
  float speed = LAST ? 0.8 : 3.2;
  float lane = wall ? wallUV().x : (uKind == 2 ? (ACROSS - 0.5) * 12.0 : jet().y * 2.0);
  float wob = 0.03 * sin(lane * 2.0 + TIME * 3.0) + 0.02 * noise(vec3(lane * 1.5, TIME * 2.0, S));
  float ph = (d + wob) * (wall ? 5.0 : 7.0) - TIME * speed;
  float wave = sin(ph * 6.2831853);
  float crest = smoothstep(0.55, 0.95, wave), trough = smoothstep(-0.4, -0.95, wave);
  float rch = LAST ? 1.2 : reach(4.0) * 1.1;
  float m = (wall ? smoothstep(1.0, 0.7, d) : smoothstep(-0.05, 0.15, SD + 0.1 * noise(vec3(lane, TIME, S)))) * smoothstep(rch + 0.05, rch - 0.1, d) * (1.0 - (LAST ? 0.0 : smoothstep(0.65, 1.0, T)));
  float fade = 1.0 - 0.6 * d;
  float stat = smoothstep(0.7, 0.95, noise(vec3(sq(PX) * 6.0, floor(TIME * 20.0) + S))) * 0.6;
  vec3 col = mix(uDeep, uCore, 0.5);
  col = mix(col, uDeep * 0.5, trough * 0.6);
  col = mix(col, mix(uCore, uEdge, 0.6), crest);
  // the colours splitting either side of each crest
  float split = smoothstep(0.5, 0.95, sin((ph + 0.06) * 6.2831853)) - crest * 0.5;
  col += vec3(-0.1, 0.25, 0.3) * max(split, 0.0) * 0.6;
  float a = m * fade * (0.18 + 0.55 * crest + 0.25 * trough + stat * 0.3);
  vec3 light = mix(uCore, uEdge, 0.5) * crest * m * fade * 0.7 + vec3(1.0) * stat * m * 0.25;
  // the source: a flash where the mind lashes out
  if (!wall) { float src = exp(-dot(jet(), jet()) / 0.3) * (LAST ? 0.5 + 0.5 * sin(TIME * 4.0) : 1.0 - smoothstep(0.0, 0.5, T)); light += mix(uEdge, vec3(1.0), 0.5) * src; a = max(a, src * 0.8); }
  emit2(col, a, light);
}
/** Psychic: rippling, twisting bands of pink and violet that pulse inward and out; a shiver of sparks; a mind blast through cones, lines and walls. */
void oldMain() {
  if (uKind == 2 || uKind == 3 || uKind == 4) { mindBlast(); return; }
  setup();
  float rch = reach(7.0);
  vec2 w = vec2(fbm3(vec3(sq(PX) * 0.4, TIME * 0.3 + S)), fbm3(vec3(sq(PX) * 0.4 + 9.0, TIME * 0.3 + S)));
  float ang = atan(REL.y, REL.x);
  float spiral = sin(ang * 3.0 + R * 14.0 - TIME * 4.0 + w.x * 4.0);
  float bands = sin(G * 22.0 - TIME * 5.0 + w.y * 5.0);
  float pat = 0.5 + 0.5 * (uKind == 0 || uKind == 1 ? mix(spiral, bands, 0.4) : bands);
  float m = shape(0.06, 0.06 * w.x) * front(rch * (1.0 + 0.1 * w.y), 0.06);
  vec3 col = mix(uCore, uEdge, smoothstep(0.3, 1.0, pat));
  col = mix(col, uDeep, smoothstep(0.35, 0.0, pat) * 0.6);
  float a = m * (0.3 + 0.55 * smoothstep(0.2, 0.9, pat));
  // a pulse rushing in to the mind at its heart
  float pin = exp(-pow((R - (1.0 - fract(TIME * 0.9))) / 0.05, 2.0)) * m;
  col = mix(col, vec3(1.0, 0.9, 1.0), pin * 0.6); a = max(a, pin * 0.7);
  vec2 mo = motes(uUnit * 0.45, uUnit * 0.05, vec2(0.0), 0.6, 0.35);
  float k = mo.x * shape(0.1, 0.0);
  col = mix(col, vec3(1.0), k); a = max(a, k);
  a *= life(0.04, 0.6) * aura(0.3);
  emit(col, a);
}

vec3 vramp(float h) { return ramp5(h, uDeep * 0.3, mix(uEdge, vec3(1.0), 0.6)); }
/** Psychic, on the shared volume: a swirling vortex of mind-stuff spiralling out, waves of thought rippling ahead of it, flickering. */
void main() {
  setup();
  if (uKind == 4) { oldMain(); return; }
  vTurb = 0.45; vWarp = 2.8; vSwirl = 4.0; vSpeed = 1.1; vSharp = 1.7; vCooled = 0.3; vCoolAt = 0.9; vFlash = 0.8; vRing = 0.0; vSmoke = 0.5; vSmokeCol = uDeep * 0.5; vLight = 0.6; vLastHeat = 0.6; vFlicker = 0.2; vSoft = 0.4;
  Vol v = volume();
  vec3 col = v.col; float a = v.a; vec3 light = v.light;
  // ripples of thought racing out
  float at = (uKind == 2 || uKind == 3) ? G : R;
  float rip = pow(0.5 + 0.5 * sin(at * 28.0 - TIME * (LAST ? 5.0 : 12.0) + v.n * 3.0), 10.0) * shape(0.2, 0.0);
  rip *= LAST ? 0.45 : smoothstep(0.0, 0.1, T) * (1.0 - smoothstep(0.55, 0.95, T)) * smoothstep(reach(6.0) + 0.05, reach(6.0) - 0.2, at);
  vec3 rc = mix(uEdge, vec3(1.0), 0.4);
  col = mix(col, rc, rip * 0.7); a = max(a, rip * 0.6); light += rc * rip * 0.5;
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const HEALING = VOL + `
vec3 vramp(float h) { h = clamp(h, 0.0, 1.0); return mix(mix(uCore, uEdge, 0.15), mix(uEdge, vec3(1.0, 1.0, 0.92), 0.6), smoothstep(0.2, 0.95, h)); }
/** Healing: a warm glow welling up round its heart, soft and see-through in its middle; motes of light spiralling up round it, little stars of light winking; a gentle ring of it breathing out. */
void main() {
  setup();
  vTurb = 0.32; vWarp = 1.2; vSpeed = 0.45; vSharp = 0.8; vGrow = 7.0; vDense = 0.9; vCooled = 0.55; vCoolAt = 1.0; vFlash = 0.9; vRing = 0.6;
  vSmoke = 0.0; vLight = 0.8; vLastHeat = 0.55; vFlicker = 0.05; vSoft = 0.85; vRise = 0.12; vHeatMul = 0.85;
  Vol v = volume();
  vec3 col = v.col; float a = v.a * 0.5;
  vec3 light = v.light;
  // motes of light spiralling up round it
  float on = LAST ? 1.0 : smoothstep(0.05, 0.2, T) * (1.0 - smoothstep(0.7, 1.0, T));
  // (rising, each swaying a little its own way: nothing turns as a whole)
  vec2 save = PX; PX = PX + vec2(sin(PX.y / uUnit * 2.0 + TIME * 1.3) * uUnit * 0.08, 0.0);
  vec2 mo = motes(uUnit * 0.45, uUnit * 0.06, vec2(0.0, -0.9), LAST ? 2.2 : 1.1, 0.45);
  PX = save;
  float k = mo.x * shape(0.25, 0.0) * on;
  // little four-pointed stars winking
  vec2 cq = fract(PX / (uUnit * 0.9) + S) - 0.5; float ch = hash1(dot(floor(PX / (uUnit * 0.9) + S), vec2(3.1, 7.3)));
  float wink = pow(max(sin(TIME * 2.0 + ch * 30.0), 0.0), 8.0) * step(0.7, ch);
  float star = (smoothstep(0.03, 0.0, abs(cq.x)) * smoothstep(0.22, 0.0, abs(cq.y)) + smoothstep(0.03, 0.0, abs(cq.y)) * smoothstep(0.22, 0.0, abs(cq.x))) * wink * shape(0.2, 0.0) * on;
  vec3 wc = mix(uEdge, vec3(1.0), 0.6);
  col = mix(col, wc, clamp(k + star, 0.0, 1.0)); a = max(a, clamp(k + star, 0.0, 1.0));
  light += wc * (k * 0.8 + star * 0.9);
  // a gentle ring breathing out
  float ring = exp(-pow((G - fract(TIME * (LAST ? 0.3 : 0.8)) * 1.02) / 0.04, 2.0)) * shape(0.15, 0.0) * on * 0.6;
  col = mix(col, wc, ring); a = max(a, ring * 0.6); light += uEdge * ring * 0.4;
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const WARD = `
/** Ward: a circle of protection drawn in light: rings and runes turning, the school's sigil at its heart, a shield of hexagons rippling; a band of runes along a line or wall, arcs of them sweeping out a cone. */
void main() {
  setup();
  float rch = reach(8.0);
  float m = shape(0.03, 0.0) * front(rch, 0.05);
  float lw = 1.4 / max(uFar, 1.0);
  float lines = 0.0;
  if (uKind == 0 || uKind == 1) {
    float rr = R;
    lines = max(lines, smoothstep(lw * 2.0, 0.0, abs(rr - 0.92)) + smoothstep(lw * 1.5, 0.0, abs(rr - 0.7)));
    lines = max(lines, sigilRing(0.81, 0.1, TIME * 0.012));
    if (uSchool > -0.5) lines = max(lines, sigil(REL / max(uFar, 1.0) / 0.5, uSchool, 0.055));
  } else if (uKind == 4) {
    vec2 w = wallUV(); float hw = wallHalf();
    lines = max(smoothstep(0.05, 0.0, abs(abs(w.y) - hw * 0.85)), sigilStrip(vec2(w.x * 1.2 - TIME * 0.3, w.y / max(hw * 1.4, 0.1))) * step(abs(w.y), hw * 0.75));
  } else {
    vec2 j = jet();
    if (uKind == 3) lines = max(smoothstep(0.06, 0.0, abs(DEPTH - 0.08) * 2.0), sigilStrip(vec2(j.x * 1.2 - TIME * 0.6, j.y / 0.55)));
    else { float arcs = fract(G * 4.0 - TIME * 0.6); lines = smoothstep(0.08, 0.0, abs(arcs - 0.5) - 0.02) * 0.6; lines = max(lines, sigilStrip(vec2((ACROSS - 0.5) * 24.0, (arcs - 0.5) * 1.6)) * step(abs(arcs - 0.5), 0.32)); }
  }
  lines *= m;
  vec2 hx = hexes(sq(PX) * 1.1 + vec2(S));
  float ripple = 0.5 + 0.5 * sin(R * 18.0 - TIME * 2.5);
  float hexL = smoothstep(0.05, 0.0, hx.x) * (0.25 + 0.5 * ripple) * m;
  float fill = m * (0.1 + 0.08 * ripple);
  float edge = exp(-pow(SD / 0.035, 2.0)) * front(rch, 0.05);
  vec3 col = mix(uDeep, uCore, 0.6);
  float a = max(fill, hexL * 0.35);
  col = mix(col, uCore, max(hexL, lines) * 0.8); a = max(a, lines * 0.9);
  col = mix(col, uEdge, edge * 0.6); a = max(a, edge * 0.7);
  vec3 light = mix(uCore, uEdge, 0.5) * (lines * 0.8 + edge * 0.5 + hexL * 0.25);
  if (!LAST) { float fl = exp(-R * R * 6.0) * (1.0 - smoothstep(0.0, 0.3, T)); light += vec3(1.0) * fl; a = max(a, fl * 0.6 * shape(0.3, 0.0)); a *= 1.0 - smoothstep(0.65, 1.0, T); }
  a *= aura(0.5);
  emit2(col, a, light);
}`;

const ARCANE = `
/** Arcane: a magic circle of light: rings, circles orbiting inside, the eight schools' sigils round it and its own at its heart, sparkles; a stream of arcane light along a line, a cone, a wall. */
void main() {
  setup();
  float rch = reach(8.0);
  float m = shape(0.05, 0.0) * front(rch, 0.06);
  float lw = 1.4 / max(uFar, 1.0);
  float lines = 0.0;
  float n = fbm3(vec3(sq(PX) * 0.5, TIME * 0.35 + S)) * 0.5 + 0.5;
  if (uKind == 0 || uKind == 1) {
    vec2 p = REL / max(uFar, 1.0);
    lines = smoothstep(lw * 2.2, 0.0, abs(R - 0.92)) + smoothstep(lw * 1.4, 0.0, abs(R - 0.84));
    // circles orbiting inside it, each at its own pace, as a spell being shaped
    for (int k = 0; k < 4 + uZ; k++) {
      float fk = float(k);
      float a = TIME * (0.25 + 0.12 * fk) * (mod(fk, 2.0) < 0.5 ? 1.0 : -1.0) + fk * 1.7;
      float orbit = 0.3 + 0.12 * fk, size = 0.2 - 0.03 * fk;
      lines = max(lines, smoothstep(lw * 1.6, 0.0, ringD(p, vec2(cos(a), sin(a)) * orbit, size)));
    }
    lines = max(lines, smoothstep(lw * 1.5, 0.0, ringD(p, vec2(0.0), 0.62)));
    lines = max(lines, sigilRing(0.73, 0.075, -TIME * 0.015));
    if (uSchool > -0.5) lines = max(lines, sigil(p / 0.3, uSchool, 0.06));
  } else if (uKind == 4) {
    vec2 w = wallUV(); float hw = wallHalf();
    lines = max(smoothstep(0.04, 0.0, abs(abs(w.y) - hw * 0.8)), sigilStrip(vec2(w.x * 1.2 + TIME * 0.4, w.y / max(hw * 1.3, 0.1))) * step(abs(w.y), hw * 0.7));
  } else {
    vec2 j = jet();
    float stream = pow(1.0 - abs(noise(vec3(j.x * 0.4 - TIME * 3.0, j.y * 3.0, S))), 8.0);
    lines = stream * 0.8;
    if (uKind == 3) lines = max(lines, sigilStrip(vec2(j.x * 1.2 - TIME * 1.2, j.y / 0.55)) * 0.8);
  }
  lines = clamp(lines, 0.0, 1.0) * m;
  vec3 col = mix(uDeep, uCore, 0.5 + 0.4 * n);
  float a = m * (0.12 + 0.12 * n);
  col = mix(col, uCore, lines * 0.8); a = max(a, lines * 0.9);
  vec2 rp = vec2(cos(TIME * 0.4) * REL.x - sin(TIME * 0.4) * REL.y, sin(TIME * 0.4) * REL.x + cos(TIME * 0.4) * REL.y);
  vec2 save = PX; PX = uOrigin + rp;
  vec2 mo = motes(uUnit * 0.45, uUnit * 0.045, vec2(0.0), 1.2, 0.45);
  PX = save;
  float k = mo.x * m; col = mix(col, vec3(1.0), k); a = max(a, k);
  vec3 light = mix(uCore, uEdge, 0.4) * (lines * 0.9 + n * m * 0.12) + vec3(1.0) * k * 0.7;
  if (!LAST) { float fl = exp(-R * R * 6.0) * (1.0 - smoothstep(0.0, 0.3, T)); light += vec3(1.0) * fl; a = max(a, fl * 0.6 * shape(0.3, 0.0)); a *= 1.0 - smoothstep(0.65, 1.0, T); }
  a *= aura(0.45);
  emit2(col, a, light);
}`;

const DARK = `
/** Darkness: a pall of black that rolls out and swallows the light, a faint sheen where it moves. */
void main() {
  setup();
  float rch = reach(5.0);
  vec2 q = sq(PX) * 0.35 + vec2(TIME * 0.04, -TIME * 0.03);
  vec2 w = vec2(fbm3(vec3(q, TIME * 0.1 + S)), fbm3(vec3(q + 4.1, TIME * 0.1 + S)));
  float d = fbm(vec3(q + w * 1.5, TIME * 0.08 + S)) * 0.5 + 0.5;
  float m = shape(0.1, 0.15 * (d - 0.5)) * front(rch * (0.95 + 0.25 * d), 0.1);
  if (uKind == 4) { float hw = wallHalf(); float rOut = hw * (1.1 + 1.4 * d); m = smoothstep(rOut, rOut * 0.6, abs(wallUV().y)); }
  float dens = clamp(0.55 + 0.6 * d + 0.3 * DEPTH, 0.0, 1.0);
  float sheen = smoothstep(0.55, 0.75, d) * (1.0 - smoothstep(0.75, 0.9, d));
  vec3 col = mix(uDeep, uCore, sheen * 0.6);
  float a = m * dens * 0.95;
  // tendrils reaching at its edge
  float ten = smoothstep(0.6, 0.85, ridge(vec3(sq(PX) * 0.9 + w, TIME * 0.2 + S))) * smoothstep(0.3, 0.0, SD) * smoothstep(-0.12, -0.02, SD) * front(rch, 0.1);
  a = max(a, ten * 0.8);
  a *= life(0.08, 0.65) * aura(0.4);
  emit(col, a);
}`;

const WATER = `
/** Water: a glossy surface catching the light, ripples and foam; a splash that bursts out in a crown of droplets; a rushing stream; a wall of churning water. */
void main() {
  setup();
  bool dir = uKind == 2 || uKind == 3;
  float rch = reach(6.0);
  vec2 q = sq(PX);
  vec2 flowV = dir ? vec2(TIME * (LAST ? 1.2 : 3.5), 0.0) : vec2(TIME * 0.12, TIME * 0.05);
  if (uKind == 4) { vec2 w = wallUV(); q = vec2(w.x, w.y); flowV = vec2(TIME * 0.6, 0.0); }
  // the surface: travelling waves of a few sizes and ways (their slopes worked out exactly: cheap, and smooth)
  vec2 qq = q - flowV;
  float warp = noise(vec3(qq * 0.35, TIME * 0.2 + S)) * 1.5;
  float h1 = 0.0, h2 = 0.0; vec2 grad = vec2(0.0);
  for (int k = 0; k < 5 + uZ; k++) {
    float fk = float(k);
    float a = fk * 2.39996 + S;
    vec2 dv = vec2(cos(a), sin(a));
    float fr = 1.1 + fk * 0.75, amp = 0.5 / (1.0 + fk * 0.9);
    float ph = dot(qq, dv) * fr + TIME * (0.9 + fk * 0.35) + warp * (1.0 + fk * 0.3);
    h1 += sin(ph) * amp; grad += dv * cos(ph) * amp * fr;
  }
  h2 = h1 * 0.5;
  vec3 nrm = normalize(vec3(-grad * 0.9, 1.0));
  float spec = pow(max(dot(nrm, normalize(vec3(-0.4, 0.5, 0.75))), 0.0), 40.0);
  float glint = pow(max(dot(nrm, normalize(vec3(0.3, -0.2, 0.93))), 0.0), 120.0);
  // light dancing on the bottom: fine bright threads
  float c1 = abs(sin((q.x + h1 * 0.8) * 2.3 + TIME * 0.8) + sin((q.y + h2 * 0.8) * 2.1 - TIME * 0.6) * 0.8);
  float caustic = smoothstep(0.12, 0.0, c1) * 0.35;
  // rings spreading where drops fall
  vec3 rc = cells(q * 0.7 + S);
  float rph = fract(TIME * 0.35 + rc.z * 5.0);
  float ripple = smoothstep(0.04, 0.0, abs(rc.x - rph * 0.6)) * (1.0 - rph) * step(0.5, rc.z) * smoothstep(0.0, 0.15, rc.y - rc.x);
  caustic = max(caustic, ripple * 0.6);
  float hw = uKind == 4 ? wallHalf() : 0.0;
  float edgeN = noise(vec3(q * 1.3, TIME * 0.6 + S)) * 0.7;
  float m = uKind == 4 ? smoothstep(hw * (1.4 + 0.5 * edgeN), hw * (1.0 + 0.3 * edgeN), abs(wallUV().y)) : shape(0.04, 0.05 * edgeN) * front(rch * (1.0 + 0.06 * edgeN), 0.05);
  float deep = uKind == 4 ? 1.0 - abs(wallUV().y) / max(hw * 1.4, 0.01) : smoothstep(0.0, 0.5, DEPTH);
  vec3 col = mix(mix(uCore, uEdge, 0.35), uDeep, deep * 0.7);
  col = mix(col, mix(uEdge, vec3(1.0), 0.5), caustic * (1.0 - deep * 0.6));
  col = mix(col, vec3(1.0), spec * 0.7);
  float a = m * (0.55 + 0.3 * deep);
  // foam round its edge (and on the crests of a stream)
  float foamN = noise(vec3(q * 3.0, TIME * 0.9 + S + 6.0)) * 0.35 + noise(vec3(q * 6.5, TIME * 1.2 + S)) * 0.2 + 0.5;
  float edgeBand = uKind == 4 ? smoothstep(hw * 0.6, hw * 1.3, abs(wallUV().y)) : exp(-pow(SD / 0.08, 2.0));
  float foam = m * edgeBand * smoothstep(0.45, 0.7, foamN);
  if (dir) foam = max(foam, m * smoothstep(0.62, 0.8, foamN + h1 * 0.5) * 0.8);
  col = mix(col, vec3(1.0), foam * 0.9); a = max(a, foam);
  vec3 light = vec3(1.0) * (spec * 0.35 + glint * 0.8) * m + mix(uEdge, vec3(1.0), 0.5) * caustic * m * 0.15;
  // a splash (instant, round): a crown of droplets bursting out, a ring of foam, the water slapping down
  if (!LAST && !dir && uKind != 4) {
    float crown = reach(9.0) * 1.05;
    float ringF = exp(-pow((R - crown) / (0.03 + 0.04 * T), 2.0)) * (1.0 - smoothstep(0.3, 0.75, T));
    vec2 save = PX; PX = uOrigin + REL / max(0.2, crown);
    vec2 dr = motes(uUnit * 0.22, uUnit * 0.04, vec2(0.0), 0.6, 0.7);
    PX = save;
    float drops = dr.x * smoothstep(crown + 0.15, crown - 0.05, R) * smoothstep(crown - 0.35, crown - 0.05, R) * (1.0 - smoothstep(0.35, 0.8, T));
    col = mix(col, vec3(1.0), max(ringF, drops)); a = max(a, max(ringF, drops) * shape(0.3, 0.0));
    light += vec3(1.0) * (ringF * 0.3 + drops * 0.5);
    a *= 1.0 - smoothstep(0.75, 1.0, T) * (1.0 - smoothstep(0.0, 0.4, DEPTH) * 0.0);
  }
  if (dir && !LAST) {
    // the front of the rush, a white crest of spray
    float crest = exp(-pow((G - rch) / 0.05, 2.0)) * shape(0.2, 0.0) * (1.0 - smoothstep(0.4, 0.8, T));
    col = mix(col, vec3(1.0), crest); a = max(a, crest);
    a *= 1.0 - smoothstep(0.8, 1.0, T);
  }
  a *= aura(0.35);
  emit2(col, a, light);
}`;

const NATURE = `
// plants: a leafy rosette in some cells of a grid 'gap' squares across, each sprouting when 'born' says (0..1 of its
// growth), its leaves fanning open; (how much leaf, how lit, flower)
vec3 plants(vec2 q, float gap, float born) {
  vec2 g = q / gap, i = floor(g); vec3 best = vec3(0.0);
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = i + vec2(float(x), float(y));
    float h = hash1(dot(id, vec2(17.1, 31.7)) + S);
    if (h > 0.7) continue;
    vec2 c = (id + 0.2 + 0.6 * vec2(hash1(h * 3.1), hash1(h * 5.7))) * gap;
    float due = hash1(h * 9.9) * 0.3;
    float g0 = clamp((born - due) / 0.45, 0.0, 1.0);
    if (g0 <= 0.0) continue;
    float sizeL = gap * (0.32 + 0.2 * hash1(h * 4.4)) * (1.0 - pow(1.0 - g0, 3.0));
    vec2 rel = q - c; float r = length(rel); if (r > sizeL * 1.05) continue;
    float lobes = 5.0 + floor(hash1(h * 6.6) * 3.0);
    float sway = sin(TIME * 1.1 + h * 20.0) * 0.06;
    float ang = atan(rel.y, rel.x) + h * 6.28 + sway;
    float sect = floor(ang / 6.2831853 * lobes + 0.5);
    float aim = sect / lobes * 6.2831853;
    float da = atan(sin(ang - aim), cos(ang - aim));
    float u = r / sizeL;
    float halfW = 0.55 / lobes * 6.2831853 * 0.5 * sin(3.14159 * clamp(u, 0.0, 1.0)) * 1.1;
    float inL = smoothstep(halfW, halfW * 0.7, abs(da)) * step(u, 1.0);
    float rib = smoothstep(0.12, 0.0, abs(da) / max(halfW, 0.01)) * 0.5;
    float lit = 0.6 + 0.4 * sin(aim + 0.8) - rib;
    if (inL > best.x) best = vec3(inL, lit, 0.0);
  }
  return best;
}
// brambles: arching canes in a grid 'gap' squares across, each a bent bow of woody stem with sharp thorns along its
// outer side, growing out along itself as 'born' lets it; (cane, thorn, how lit)
vec3 brambles(vec2 q, float gap, float born) {
  vec2 g = q / gap, i = floor(g); vec3 best = vec3(0.0);
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = i + vec2(float(x), float(y));
    for (int k = 0; k < 2 + uZ; k++) {
      float h = hash1(dot(id, vec2(13.7, 7.9)) + float(k) * 31.0 + S);
      vec2 c = (id + vec2(hash1(h * 2.3), hash1(h * 5.1))) * gap;
      float R = gap * (0.55 + 0.6 * hash1(h * 7.7));
      float a0 = hash1(h * 9.3) * 6.2831853, span = 1.6 + 1.6 * hash1(h * 4.1);
      float due = hash1(h * 3.3) * 0.35;
      float grown = clamp((born - due) / 0.5, 0.0, 1.0); if (grown <= 0.0) continue;
      vec2 rel = q - c; float r = length(rel);
      float an = mod(atan(rel.y, rel.x) - a0 + 6.2831853, 6.2831853);
      if (an > span * grown) continue;
      float w = gap * 0.045 * (1.0 - 0.5 * an / span);
      float d = r - R * (1.0 + 0.14 * sin(an * 2.3 + h * 9.0) + 0.05 * sin(an * 7.1 + h * 3.0));
      float cane = smoothstep(w, w * 0.5, abs(d));
      // thorns: every so far along its outer side, a hooked spike pointing out (and on along it)
      float step_ = gap * 0.22, along = an * R;
      float u = mod(along + hash1(h) * step_, step_) - step_ * 0.5;
      float tl = gap * 0.15, tw = gap * 0.035;
      float hh = d - w * 0.6;
      float hook = u + hh * 0.5;                                  // (leaning along the cane)
      float thorn = step(0.0, hh) * smoothstep(0.004, 0.0, abs(hook) - tw * max(1.0 - hh / tl, 0.0)) * step(hh, tl);
      float lit = 0.5 + 0.5 * clamp(-d / max(w, 0.001), -1.0, 1.0);
      if (max(cane, thorn) > max(best.x, best.y)) best = vec3(cane, thorn, lit);
    }
  }
  return best;
}
// grass: blades in a grid 'gap' squares across, each from its root out its own way, swaying, as long as 'born' lets it
// (how much blade, how far up it this point is)
vec2 grass(vec2 q, float gap, float born, float salt) {
  vec2 g = q / gap, i = floor(g); vec2 best = vec2(0.0);
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = i + vec2(float(x), float(y));
    float h = hash1(dot(id, vec2(17.3, 41.9)) + S + salt);
    vec2 root = (id + 0.15 + 0.7 * vec2(hash1(h * 2.1), hash1(h * 4.7))) * gap;
    float due = hash1(h * 8.3) * 0.35;
    float g0 = clamp((born - due) / 0.5, 0.0, 1.0); if (g0 <= 0.0) continue;
    float ang = h * 6.2831853 + sin(TIME * 1.4 + root.x * 1.3 + root.y) * 0.18;
    vec2 dv = vec2(cos(ang), sin(ang));
    float len = gap * (1.2 + 1.3 * hash1(h * 5.5)) * (1.0 - pow(1.0 - g0, 2.0));
    vec2 rel = q - root; float u = clamp(dot(rel, dv) / max(len, 0.001), 0.0, 1.0);
    // a slight curve, and tapering to a point
    vec2 nrm = vec2(-dv.y, dv.x);
    float bend = u * u * gap * 0.35 * (hash1(h * 9.1) - 0.5);
    float d = length(rel - dv * u * len - nrm * bend);
    float w = gap * 0.13 * (1.0 - u);
    float on = smoothstep(w + 0.005, w * 0.5, d) * step(0.0, dot(rel, dv) + 0.01);
    if (on > best.x) best = vec2(on, u);
  }
  return best;
}
// flowers: some cells of a grid 'gap' across hold one, opening as 'born' lets it: (petal, centre, which colour)
vec3 flowers(vec2 q, float gap, float born, float share) {
  vec2 g = q / gap, i = floor(g); vec3 best = vec3(0.0);
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = i + vec2(float(x), float(y));
    float h = hash1(dot(id, vec2(23.7, 11.3)) + S + 7.0);
    if (h > share) continue;
    vec2 c = (id + 0.25 + 0.5 * vec2(hash1(h * 3.3), hash1(h * 6.1))) * gap;
    float due = hash1(h * 4.4) * 0.3;
    float g0 = clamp((born - due - 0.25) / 0.45, 0.0, 1.0); if (g0 <= 0.0) continue;
    float size = gap * (0.22 + 0.12 * hash1(h * 7.7)) * smoothstep(0.0, 1.0, g0);
    vec2 rel = q - c; float r = length(rel), ang = atan(rel.y, rel.x) + h * 6.28 + sin(TIME * 0.9 + h * 10.0) * 0.08;
    float petals = 5.0 + floor(hash1(h * 2.2) * 2.0);
    float edge = size * (0.55 + 0.45 * abs(cos(ang * petals * 0.5)));
    float petal = smoothstep(edge, edge * 0.85, r);
    float mid = smoothstep(size * 0.28, size * 0.2, r);
    if (petal > best.x) best = vec3(petal, mid, hash1(h * 13.0));
  }
  return best;
}
/** Nature: things growing up out of the ground and spreading out from its heart: an overgrowth of grass, leafy plants, vines and flowers; or just vines, thorny brambles, a carpet of flowers, or long grass (its form). */
void main() {
  setup();
  int mode = int(uMode + 0.5);
  float grow = LAST ? smoothstep(0.0, 3.0, TIME) : reach(3.0);
  vec2 q = uKind == 4 ? wallUV() : sq(PX);
  float wob = fbm3(vec3(q * 0.6, S)) * 0.5 + 0.5;
  // where it has reached, and how long ago (the nearer the heart, or the wall's line, the sooner)
  float from = uKind == 4 ? abs(q.y) / max(wallHalf() * 3.0, 0.5) : G;
  float born = grow * 1.35 - from * 0.9 + (wob - 0.5) * 0.15;
  float m = uKind == 4 ? smoothstep(1.0, 0.6, from) : shape(0.06, 0.08 * (wob - 0.5));
  float wGrass = mode == 4 ? 1.0 : mode == 3 ? 0.6 : mode == 0 ? 0.8 : mode == 1 ? 0.3 : 0.2;
  float wVine = mode == 1 ? 1.0 : mode == 2 ? 1.0 : mode == 0 ? 0.8 : 0.0;
  float wPlant = mode == 0 ? 1.0 : mode == 1 ? 0.5 : 0.0;
  float wFlower = mode == 3 ? 0.75 : mode == 0 ? 0.18 : mode == 4 ? 0.04 : 0.0;
  bool thorny = mode == 2;
  // the ground under it: a wash of green (so it reads as difficult ground), mossy
  float moss = smoothstep(-0.2, 0.3, born) * m;
  vec3 col = mix(uDeep * 0.7, uCore * 0.8, wob);
  float a = moss * (0.22 + 0.12 * wob);
  vec3 light = vec3(0.0);
  // grass: two layers of blades, the far darker
  if (wGrass > 0.0) {
    vec2 g1 = grass(q, mode == 4 ? 0.2 : 0.28, born, 0.0), g2 = grass(q + 1.7, mode == 4 ? 0.15 : 0.22, born - 0.1, 3.0);
    float k2 = g2.x * m * wGrass, k1 = g1.x * m * wGrass;
    col = mix(col, mix(uDeep, uCore, 0.5 + 0.5 * g2.y), k2 * 0.9); a = max(a, k2 * 0.85);
    col = mix(col, mix(uCore, uEdge, g1.y * 0.8), k1); a = max(a, k1);
  }
  // vines (and brambles): ridges of noise warped so they twist and curl, round like stems
  if (thorny) {
    // brambles: woody canes arching every which way, sharp pale thorns along them, a shadow under each
    vec3 b = brambles(q, 0.9, born) * m;
    vec3 sh = brambles(q + vec2(-0.05, 0.06), 0.9, born) * m;
    float shadow = max(sh.x, sh.y) * (1.0 - max(b.x, b.y));
    col = mix(col, vec3(0.05, 0.05, 0.03), shadow * 0.6); a = max(a, shadow * 0.45);
    vec3 wood = mix(vec3(0.16, 0.12, 0.07), mix(vec3(0.38, 0.3, 0.17), uCore * 0.7, 0.35), b.z);
    col = mix(col, wood, b.x); a = max(a, b.x);
    vec3 spike = mix(vec3(0.55, 0.48, 0.36), vec3(0.95, 0.9, 0.78), b.z);
    col = mix(col, spike, b.y); a = max(a, b.y);
  } else if (wVine > 0.0) {
    vec2 w = vec2(fbm3(vec3(q * 0.35, S)), fbm3(vec3(q * 0.35 + 4.0, S)));
    vec2 vq = q * (thorny ? 0.75 : 0.55) + w * 1.6;
    float e = 0.02;
    float n0 = noise(vec3(vq, S + 2.0)), nx = noise(vec3(vq + vec2(e, 0.0), S + 2.0)), ny = noise(vec3(vq + vec2(0.0, e), S + 2.0));
    float d1 = abs(n0) / max(length(vec2(nx - n0, ny - n0)) / e, 0.2) / 0.55;
    float W1 = thorny ? 0.09 : 0.11;
    // each vine reaches out as it grows: shown where it has been born
    float vb = smoothstep(0.0, 0.2, born - 0.1 * noise(vec3(vq * 2.0, S)));
    float vine = smoothstep(W1, W1 * 0.7, d1) * m * vb * wVine;
    float rnd = clamp(1.0 - d1 / W1, 0.0, 1.0);
    vec3 vc = thorny ? mix(vec3(0.2, 0.15, 0.08), mix(uDeep, uCore, 0.4), rnd) : mix(uDeep * 0.8, uCore, rnd);
    vc = mix(vc, uEdge, smoothstep(0.6, 1.0, rnd) * 0.4);
    // a shadow beside it
    col = mix(col, uDeep * 0.3, smoothstep(W1 * 1.9, W1, d1) * m * vb * wVine * 0.4 * (1.0 - vine));
    a = max(a, smoothstep(W1 * 1.9, W1, d1) * m * vb * wVine * 0.3);
    col = mix(col, vc, vine); a = max(a, vine);
    // thorns along them (brambles: many, long; vines: a few) and leaves (vines)
    float tn = noise(vec3(q * (thorny ? 7.0 : 9.0), S + 9.0));
    float thorn = smoothstep(W1 * (thorny ? 2.4 : 1.6), W1, d1) * (1.0 - vine) * smoothstep(thorny ? 0.35 : 0.6, thorny ? 0.65 : 0.85, tn) * m * vb;
    col = mix(col, thorny ? vec3(0.85, 0.8, 0.6) * 0.7 : uDeep * 0.5, thorn); a = max(a, thorn);
    if (!thorny) {
      vec3 lc = cells(q * 2.6 + S);
      float near = smoothstep(W1 * 3.5, W1 * 1.3, d1) * (1.0 - vine);
      float leaf = smoothstep(0.38, 0.22, length((fract(q * 2.6 + S) - 0.5 - (vec2(hash1(lc.z * 9.0), hash1(lc.z * 7.0)) - 0.5) * 0.4) * vec2(1.0, 2.2))) * step(0.45, lc.z) * near * m * smoothstep(0.1, 0.4, born);
      col = mix(col, mix(uCore, uEdge, 0.3 + 0.5 * lc.z), leaf); a = max(a, leaf);
    }
  }
  // leafy plants
  if (wPlant > 0.0) {
    vec3 pl = plants(q, 1.1, born) * m;
    col = mix(col, mix(uDeep, mix(uCore, uEdge, 0.4), pl.y), pl.x); a = max(a, pl.x);
  }
  // flowers opening
  if (wFlower > 0.0) {
    vec3 fl = flowers(q, mode == 3 ? 0.55 : 0.8, born, wFlower) * m;
    vec3 pc = mix(uEdge, mix(vec3(1.0, 0.95, 0.98), uEdge, 0.4), step(0.5, fl.z));
    pc = mix(pc, vec3(1.0, 0.85, 0.35), step(0.85, fl.z));
    col = mix(col, pc, fl.x); a = max(a, fl.x);
    col = mix(col, vec3(1.0, 0.85, 0.3), fl.y); a = max(a, fl.y);
    light += pc * fl.x * 0.08;
  }
  // a stir of seeds and pollen (lasting)
  vec2 mo = motes(uUnit * 0.6, uUnit * 0.035, vec2(0.15, -0.2), 3.0, LAST ? 0.25 : 0.0);
  col = mix(col, mix(uEdge, vec3(1.0), 0.6), mo.x * m * 0.7); a = max(a, mo.x * m * 0.6);
  if (!LAST) a *= 1.0 - smoothstep(0.85, 1.0, T);
  a *= aura(0.45);
  emit2(col, a, light);
}`;

const EARTH = `
/** Earth: the ground broken into raised slabs, lit from above, dark cracks between; a quake that splits the ground out from its heart, rubble and dust thrown up; a wall of stone blocks. */
void main() {
  setup();
  vec2 q = uKind == 4 ? wallUV() : sq(PX);
  float rch = reach(5.5);
  vec3 light3 = normalize(vec3(-0.5, 0.6, 0.65));
  vec3 col; float a;
  if (uKind == 4) {
    // a wall of stone: courses of blocks along it, mortar between, each block lit on its top-left edge
    float hw = wallHalf();
    float rowH = max(hw * 0.7, 0.25);
    float row = floor((q.y + hw * 2.0) / rowH);
    vec2 b = vec2(q.x * 1.4 + row * 0.5 * 1.0, (q.y + hw * 2.0) / rowH);
    vec2 f = fract(b), id = floor(b);
    float edge = min(min(f.x, 1.0 - f.x) * 0.7, min(f.y, 1.0 - f.y));
    float tone = 0.75 + 0.25 * hash1(dot(id, vec2(7.1, 3.3)) + S);
    float lit = smoothstep(0.0, 0.12, f.y) * 0.15 - smoothstep(0.88, 1.0, f.y) * 0.25 + smoothstep(0.0, 0.1, f.x) * 0.1;
    float jagged = hw * (1.0 + 0.25 * abs(jag3(q.x * 3.0 + (q.y > 0.0 ? 0.0 : 9.0))));
    float body = smoothstep(jagged + 0.04, jagged - 0.04, abs(q.y));
    col = mix(uDeep, uCore, tone + lit);
    col = mix(col, uDeep * 0.5, smoothstep(0.07, 0.02, edge));
    col *= 0.9 + 0.2 * (fbm3(vec3(q * 3.0, S)) * 0.5 + 0.5);
    emit(col, body);
    return;
  }
  // slabs: each tilted a little its own way, lit from the top left
  vec3 c = cells(q * 0.85 + S);
  float gap = c.y - c.x;
  vec2 tilt = (vec2(hash1(c.z * 13.0), hash1(c.z * 29.0)) - 0.5) * 0.9;
  float lift = LAST ? 1.0 : smoothstep(0.0, 0.25, T) * (1.0 - 0.6 * smoothstep(0.4, 0.9, T));
  float shade = clamp(0.62 + dot(normalize(vec3(tilt * lift, 1.0)), light3) * 0.45, 0.0, 1.2);
  float bevel = smoothstep(0.02, 0.12, gap);
  float crack = 1.0 - smoothstep(0.015, 0.06, gap);
  float grain = fbm3(vec3(q * 2.5, S + 3.0)) * 0.5 + 0.5;
  // the quake: fissures splitting out from its heart (instant), the ground broken where it has reached
  float fiss = 0.0, branch = 0.0, glowC = 0.0;
  {
    float spread = LAST ? smoothstep(0.0, 2.5, TIME) * 1.05 : rch;
    // main cracks: jagged lines out from the heart, thinning as they go; branches splitting off further out
    vec2 cp = uKind == 3 ? vec2(G * 4.0, (ACROSS - 0.5) * 3.0) : REL / max(uUnit, 1.0);
    float cr = uKind == 3 ? G * uFar / uUnit : length(cp);
    float ca = uKind == 3 ? (ACROSS - 0.5) * 3.0 : atan(cp.y, cp.x);
    for (int set = 0; set < 2 + uZ; set++) {
      float n = set == 0 ? 7.0 : 15.0, start = set == 0 ? 0.0 : 0.35;
      float sect = floor((ca + 3.14159) / 6.2831853 * n);
      for (int k = -1; k <= 1 + uZ; k++) {
        float id = mod(sect + float(k), n) + float(set) * 40.0;
        float aim = (mod(sect + float(k), n) + 0.5 + (hash1(id * 3.7 + S) - 0.5) * 0.8) / n * 6.2831853 - 3.14159;
        float bend = (noise(vec3(cr * 1.6, id, S)) + 0.4 * noise(vec3(cr * 5.0, id + 9.0, S))) * 0.9 / max(cr, 0.4);
        float off = abs(atan(sin(ca - aim - bend), cos(ca - aim - bend))) * cr;
        float len = (0.55 + 0.45 * hash1(id * 1.3 + S)) * uFar / uUnit;
        float u = cr / max(len, 0.01);
        float wdt = 0.09 * (1.0 - u) * (set == 0 ? 1.0 : 0.6) + 0.015;
        float on = smoothstep(wdt, wdt * 0.4, off) * step(u, 1.0) * step(start * uFar / uUnit, cr) * smoothstep(spread + 0.02, spread - 0.06, G);
        if (set == 0) fiss = max(fiss, on); else branch = max(branch, on * hash1(id * 8.1 + S) * 1.4);
      }
    }
    branch = min(branch, 1.0);
    float pulse = LAST ? 0.65 + 0.35 * sin(TIME * 1.6 - G * 6.0) : 1.0 - smoothstep(0.5, 1.0, T);
    glowC = max(fiss, branch * 0.7) * pulse;
    fiss = max(fiss, branch * 0.8);
  }
  float m = shape(0.05, 0.08 * (grain - 0.5)) * (LAST ? 1.0 : smoothstep(rch + 0.05, rch - 0.1, G + 0.1 * grain));
  if (m < 0.01) { crack = 0.0; fiss = 0.0; }
  col = mix(uDeep, uCore, 0.45 + 0.4 * grain) * shade;
  col = mix(col, uEdge, (1.0 - bevel) * 0.25 * step(0.5, dot(tilt, vec2(-1.0, 1.0)) + 0.5));
  col = mix(col, uDeep * 0.35, crack);
  col = mix(col, uDeep * 0.25, fiss);
  col = mix(col, mix(uEdge, vec3(1.0, 0.8, 0.45), 0.6), smoothstep(0.2, 0.9, glowC));
  a = m * (0.75 + 0.2 * crack);
  // rubble thrown up, and dust
  vec2 mo = motes(uUnit * 0.4, uUnit * 0.07, vec2(0.2, -0.5), LAST ? 3.0 : 0.8, LAST ? 0.15 : 0.35);
  float rub = mo.x * shape(0.15, 0.0) * (LAST ? 0.6 : smoothstep(0.0, 0.3, T) * (1.0 - smoothstep(0.5, 0.9, T)));
  col = mix(col, uDeep * 0.6, rub); a = max(a, rub);
  float dust = fbm3(vec3(q * 0.4 + vec2(TIME * 0.1, -TIME * 0.15), TIME * 0.3 + S)) * 0.5 + 0.5;
  float da = shape(0.2, 0.1 * dust) * dust * (LAST ? 0.15 : 0.5 * smoothstep(0.05, 0.3, T) * (1.0 - smoothstep(0.55, 1.0, T)));
  vec3 dustC = mix(uEdge, vec3(0.85, 0.8, 0.72), 0.5);
  col = a > 0.01 ? mix(col, dustC, da * (1.0 - a * 0.5)) : dustC; a = max(a, da);
  if (!LAST) a *= 1.0 - smoothstep(0.8, 1.0, T);
  a *= aura(0.4);
  emit2(col, a, mix(uEdge, vec3(1.0, 0.7, 0.3), 0.5) * glowC * m * 0.7);
}`;

const WIND = `
/** Wind: streaks of air rushing and swirling, dust and leaves carried along. */
void main() {
  setup();
  float rch = reach(6.0);
  // which way the air flows: out along a line or cone, swirling round a round one
  vec2 flow = uKind == 2 || uKind == 3 ? vec2(1.0, 0.0) : (uKind == 4 ? vec2(0.0, -1.0) : DIR);
  vec2 side = vec2(-flow.y, flow.x);
  // (round ones: along each spoke out from the middle, and round it, so the streaks run straight out)
  vec2 p = (uKind == 0 || uKind == 1) ? vec2(R * uFar / uUnit, atan(REL.y, REL.x) * 3.0) : vec2(dot(sq(PX), flow), dot(sq(PX), side));
  bool radial = uKind == 0 || uKind == 1;
  float st = radial ? noise(vec3(DIR * 6.0, p.x * 0.35 - TIME * 2.2 + S)) : noise(vec3(p.x * 0.35 - TIME * 2.2, p.y * 4.0, S));
  float st2 = radial ? noise(vec3(DIR * 11.0 + 3.0, p.x * 0.6 - TIME * 3.0 + S)) : noise(vec3(p.x * 0.6 - TIME * 3.0, p.y * 7.0 + 3.0, S + 1.0));
  float streak = smoothstep(0.12, 0.45, st) * 0.75 + smoothstep(0.2, 0.5, st2) * 0.5;
  float m = shape(0.1, 0.0) * front(rch, 0.08);
  vec3 col = mix(mix(uDeep, uCore, 0.5), vec3(1.0), smoothstep(0.4, 1.1, streak));
  float a = m * (0.1 + 0.6 * streak);
  vec2 save = PX; PX = PX - flow * TIME * uUnit * 1.5;
  vec2 mo = motes(uUnit * 0.7, uUnit * 0.05, vec2(0.0), 1.5, 0.3);
  PX = save;
  float k = mo.x * m;
  col = mix(col, vec3(0.55, 0.5, 0.4), k * 0.7); a = max(a, k * 0.7);
  a *= life(0.05, 0.65) * aura(0.4);
  emit(col, a);
}`;

const WEB = `
// a thread from a to b, sagging a little to one side: (how much thread, how far along)
vec2 thread(vec2 q, vec2 a, vec2 b, float sag, float w) {
  vec2 ab = b - a; float L = max(length(ab), 0.001); vec2 d = ab / L, nr = vec2(-d.y, d.x);
  float u = clamp(dot(q - a, d) / L, 0.0, 1.0);
  float off = dot(q - a, nr) - sag * L * 4.0 * u * (1.0 - u);
  float dd = length(vec2((dot(q - a, d) / L - u) * L, off));
  return vec2(smoothstep(w, w * 0.3, dd), u);
}
// the web: anchor points scattered over it; threads strung from each to its neighbours (spun out from the heart:
// each only once 'spun' has reached both its ends), finer threads crossing between, and here and there an orb
float webAt(vec2 q, float spun, out float glint) {
  vec2 g = q / 1.4, i = floor(g); float lines = 0.0; glint = 0.0;
  vec2 pts[9]; float born[9];
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = i + vec2(float(x), float(y));
    float h = hash1(dot(id, vec2(7.31, 3.17)) + S);
    vec2 c = (id + 0.2 + 0.6 * vec2(hash1(h * 2.7), hash1(h * 5.9))) * 1.4;
    int k = (y + 1) * 3 + (x + 1);
    pts[k] = c;
    // when the web reaches this anchor: from the heart (or the wall's line) out
    vec2 cpx = c * uUnit;
    float far = uKind == 4 ? abs(c.y) / max(wallHalf() * 3.0, 0.5) : length(cpx - uOrigin) / max(uFar, 1.0);
    born[k] = spun * 1.4 - far;
  }
  for (int k = 0; k < 9 + uZ; k++) {
    for (int k2 = 0; k2 < 9 + uZ; k2++) {
      if (k2 <= k) continue;
      vec2 a = pts[k], b = pts[k2];
      float L = length(b - a); if (L > 2.3) continue;
      float hk = hash1(float(k * 9 + k2) + dot(a, vec2(1.3, 2.1)));
      if (hk < 0.25) continue;
      // spun out from the anchor reached first, along to the other
      float b0 = min(born[k], born[k2]);
      float along = clamp(max(born[k], born[k2]) / 0.25, 0.0, 1.0);
      if (along <= 0.0) continue;
      vec2 from = born[k] >= born[k2] ? a : b, to = born[k] >= born[k2] ? b : a;
      vec2 th = thread(q, from, to, (hk - 0.6) * 0.15, 0.04);
      float shown = th.x * step(th.y, along) * smoothstep(-0.1, 0.1, b0 + 0.25);
      lines = max(lines, shown * (0.7 + 0.3 * hk));
      // dew beads along it
      glint = max(glint, shown * step(0.93, fract(th.y * L * 3.0 + hk * 7.0)) * step(0.5, hk));
    }
  }
  // finer threads criss-crossing between (a sheet), where it is thick
  float sheet = smoothstep(0.3, 0.7, fbm3(vec3(q * 0.5, S + 2.0)) * 0.5 + 0.5);
  vec2 fq = q * 5.0;
  float fine = max(smoothstep(0.05, 0.0, abs(fract(dot(fq, vec2(0.8, 0.6)) + noise(vec3(fq * 0.3, S)) * 0.6) - 0.5) / 5.0 * 5.0 - 0.0) , smoothstep(0.05, 0.0, abs(fract(dot(fq, vec2(-0.5, 0.86)) + noise(vec3(fq * 0.3, S + 4.0)) * 0.6) - 0.5)));
  lines = max(lines, fine * sheet * 0.6 * smoothstep(0.3, 0.9, spun * 1.4 - (uKind == 4 ? 0.0 : G)));
  return lines;
}
/** Web: thick sheets of sticky web spun out from its heart: threads strung anchor to anchor, finer threads criss-crossing between them in sheets, dew glinting, each casting a faint shadow. */
void main() {
  setup();
  float spun = LAST ? smoothstep(0.0, 3.0, TIME) : smoothstep(0.0, 0.7, T);
  vec2 q = uKind == 4 ? wallUV() : sq(PX);
  float m = uKind == 4 ? smoothstep(wallHalf() * 3.0, wallHalf() * 1.8, abs(q.y)) : shape(0.06, 0.0);
  float glint, g2;
  float web = webAt(q, spun, glint);
  float shadow = webAt(q + vec2(-0.06, 0.07), spun, g2);
  // cottony clumps where it's thickest
  float cot = smoothstep(0.6, 0.85, fbm3(vec3(q * 0.9, S)) * 0.5 + 0.5) * 0.4 * smoothstep(0.6, 1.0, spun);
  vec3 col = mix(uCore, uEdge, 0.7);
  float a = m * max(web, cot);
  col = mix(uDeep * 0.5, col, smoothstep(0.0, 0.3, web + cot));
  a = max(a, m * shadow * 0.28 * (1.0 - web));
  float gl = glint * m * (0.6 + 0.4 * sin(TIME * 3.0 + q.x * 5.0));
  col = mix(col, vec3(1.0), gl); a = max(a, gl);
  if (!LAST) a *= 1.0 - smoothstep(0.85, 1.0, T);
  a *= aura(0.5);
  emit2(col, a, vec3(1.0) * gl * 0.4);
}`;

const SWARM = `
// the flow the swarm rides: a slowly turning swirl (curl of noise), so it streams and eddies
vec2 flowAt(vec2 q) {
  float e = 0.15;
  float n = noise(vec3(q * 0.35, TIME * 0.15 + S));
  float nx = noise(vec3((q + vec2(e, 0.0)) * 0.35, TIME * 0.15 + S)), ny = noise(vec3((q + vec2(0.0, e)) * 0.35, TIME * 0.15 + S));
  return vec2(ny - n, -(nx - n)) / e;
}
// one layer of critters: each in a cell of a grid 'size' across, carried along the flow, buzzing; (body, wings)
vec2 critters(vec2 q, float size, float speed, float salt, float share) {
  vec2 body = vec2(0.0);
  vec2 v0 = flowAt(q);
  // carried along: look back up the flow, so each one travels with it
  vec2 qq = q - v0 * TIME * speed * 0.6;
  vec2 g = qq / size, i = floor(g);
  for (int y = -1; y <= 1 + uZ; y++) for (int x = -1; x <= 1 + uZ; x++) {
    vec2 id = i + vec2(float(x), float(y));
    float h = hash1(dot(id, vec2(12.9, 78.2)) + salt + S);
    if (h > share) continue;
    float ph = TIME * (3.0 + 4.0 * fract(h * 7.0)) + h * 6.28;
    vec2 c = id + 0.5 + vec2(cos(ph), sin(ph * 1.37)) * 0.25 + (vec2(hash1(h * 3.0), hash1(h * 5.0)) - 0.5) * 0.4;
    vec2 v = normalize(v0 + vec2(-sin(ph), cos(ph * 1.37)) * 0.6 + 0.001);
    vec2 d = (g - c) * size;
    vec2 l = vec2(dot(d, v), dot(d, vec2(-v.y, v.x)));
    float s = size * 0.12;
    body.x = max(body.x, smoothstep(1.0, 0.55, length(l / vec2(s * 1.5, s * 0.6))));
    body.y = max(body.y, smoothstep(1.0, 0.2, length((l - vec2(s * 0.15, 0.0)) / vec2(s * 0.7, s * 1.7))) * (0.5 + 0.5 * sin(TIME * 70.0 + h * 9.0)));
  }
  return body;
}
/** Swarm: a seething cloud of critters streaming and eddying on swirling currents, thickest in moving clumps, each a dark body on a blur of wings, their shadows under them. */
void main() {
  setup();
  float rch = reach(4.5);
  vec2 q = uKind == 4 ? wallUV() : sq(PX);
  // where it's thick: clumps drifting with the flow
  vec2 drift = flowAt(q) * 0.5;
  float thick = fbm3(vec3(q * 0.45 - drift * TIME * 0.3, TIME * 0.25 + S)) * 0.5 + 0.5;
  float m = (uKind == 4 ? smoothstep(wallHalf() * 2.4, wallHalf() * 1.2, abs(q.y)) : shape(0.12, 0.15 * (thick - 0.5))) * front(rch, 0.1);
  float share = mix(0.35, 0.95, smoothstep(0.3, 0.75, thick));
  vec2 c1 = critters(q, 0.7, 1.0, 0.0, share);
  vec2 c2 = critters(q + 3.1, 0.5, 1.4, 5.0, share * 0.9);
  vec2 sh = critters(q + vec2(-0.09, 0.11), 0.7, 1.0, 0.0, share);
  float body = max(c1.x, c2.x * 0.85) * m, wing = max(c1.y, c2.y) * m * 0.55;
  // the haze of the swarm: a dark blur of far-off ones
  float haze = m * smoothstep(0.3, 0.8, thick) * 0.45;
  vec3 col = mix(uDeep, uCore, 0.25);
  float a = haze;
  col = mix(col, uDeep * 0.3, sh.x * m * 0.5); a = max(a, sh.x * m * 0.3);
  col = mix(col, mix(uEdge, vec3(1.0), 0.5), wing * (1.0 - body)); a = max(a, wing * 0.5);
  col = mix(col, uDeep * 0.25, body); a = max(a, body);
  if (!LAST) a *= 1.0 - smoothstep(0.8, 1.0, T);
  a *= aura(0.4);
  emit(col, a);
}`;

const ILLUSION = `
/** Illusion: a shimmer like oil on water, colours sliding across it, glints that come and go. */
void main() {
  setup();
  float rch = reach(7.0);
  vec2 q = (uKind == 4 ? wallUV() : sq(PX)) * 0.5;
  float n = fbm(vec3(q + vec2(TIME * 0.05, 0.0), TIME * 0.25 + S));
  float m = (uKind == 4 ? smoothstep(wallHalf() * 1.6, wallHalf() * 0.9, abs(wallUV().y)) : shape(0.08, 0.06 * n)) * front(rch, 0.08);
  vec3 iri = hue(n * 1.2 + G * 0.6 + TIME * 0.06 + S);
  vec3 col = mix(mix(uCore, uEdge, 0.5), iri, 0.45);
  float band = 0.5 + 0.5 * sin(n * 12.0 + TIME * 1.5);
  float a = m * (0.2 + 0.35 * band);
  vec2 mo = motes(uUnit * 0.5, uUnit * 0.05, vec2(0.0), 1.4, 0.35);
  float k = mo.x * m; col = mix(col, vec3(1.0), k); a = max(a, k);
  vec3 light = iri * band * m * 0.1 + vec3(1.0) * k * 0.5;
  a *= life(0.04, 0.6) * aura(0.35);
  emit2(col, a, light);
}`;

const PORTAL = `
// a rift along a line or a wall: a slit of void, its lips blazing, sparks spilling off them
void rift() {
  setup();
  bool wall = uKind == 4;
  vec2 w = wall ? wallUV() : jet();
  float hw = wall ? wallHalf() : 0.5;
  float open = LAST ? 1.0 : smoothstep(0.0, 0.25, T) * (1.0 - smoothstep(0.7, 0.95, T));
  float lip = hw * open * (0.75 + 0.35 * noise(vec3(w.x * 1.2, TIME * 0.7, S)));
  float side = abs(w.y);
  float inside = smoothstep(lip + 0.03, lip - 0.05, side) * (wall ? 1.0 : smoothstep(-0.2, 0.0, SD + 0.3));
  float rimN = noise(vec3(w.x * 2.0, TIME * 2.0, S)) * 0.5 + 0.5;
  float rim = exp(-pow((side - lip) / (0.04 + 0.04 * rimN), 2.0)) * step(0.01, open);
  float halo = exp(-max(side - lip, 0.0) * 4.0) * (1.0 - inside) * step(0.01, open) * 0.6;
  vec2 st = motes(uUnit * 0.3, uUnit * 0.025, vec2(-0.6, 0.0), 2.5, 0.35);
  vec3 col = mix(uDeep * 0.25, uCore * 0.4, fbm3(vec3(w * 1.2 - vec2(TIME * 0.3, 0.0), S)) * 0.5 + 0.5);
  float a = inside * 0.92;
  col = mix(col, vec3(1.0), st.x * inside);
  col = mix(col, mix(uCore, uEdge, rimN), rim); a = max(a, rim);
  col = mix(col, uCore, halo * (1.0 - a)); a = max(a, halo * 0.45);
  vec3 light = mix(uCore, uEdge, rimN) * (rim * 0.9 + halo * 0.5) + vec3(1.0) * st.x * inside * 0.5;
  emit2(col, a, light);
}
/** Portal: a rift of dark void, stars turning in its depths, its rim blazing; it opens and closes in a flash (a teleport). */
void main() {
  if (uKind == 3 || uKind == 4) { rift(); return; }
  setup();
  bool dir = uKind == 2 || uKind == 3;
  float t = LAST ? 0.5 : T;
  float open = LAST ? 1.0 : smoothstep(0.0, 0.25, t) * (1.0 - smoothstep(0.7, 0.95, t));
  float d = dir ? G : R;
  float rad = (dir ? 1.0 : 0.92) * open;
  float edgeN = fbm3(vec3(DIR * 2.0, TIME * 0.8 + S)) * 0.08;
  float inside = smoothstep(rad + 0.02, rad - 0.04, d + edgeN) * shape(0.05, 0.0);
  // the void: dark, swirling in, its stars turning
  float ang = atan(REL.y, REL.x);
  float swirl = fbm3(vec3(vec2(cos(ang - TIME * 0.6 + log(max(R, 0.05)) * 2.0), sin(ang - TIME * 0.6 + log(max(R, 0.05)) * 2.0)) * 1.5, TIME * 0.2 + S));
  vec3 deep = mix(uDeep * 0.25, uCore * 0.45, smoothstep(-0.2, 0.6, swirl) * smoothstep(0.0, rad, d));
  vec2 save = PX; float sr = TIME * 0.5 / (0.25 + R); PX = uOrigin + vec2(cos(sr) * REL.x - sin(sr) * REL.y, sin(sr) * REL.x + cos(sr) * REL.y) * (1.0 + 0.15 * fract(TIME * 0.2));
  vec2 st = motes(uUnit * 0.3, uUnit * 0.025, vec2(0.0), 2.5, 0.35);
  PX = save;
  // the rim: blazing, flickering tongues of light licking in and out
  float rimN = noise(vec3(ang * 3.0 / 6.2831853 * 6.0, TIME * 2.0, S)) * 0.5 + 0.5;
  float rim = exp(-pow((d - rad + edgeN) / (0.025 + 0.03 * rimN), 2.0)) * step(0.02, open);
  float halo = exp(-max(d - rad, 0.0) * 10.0) * (1.0 - inside) * step(0.02, open) * smoothstep(-0.2, 0.0, SD);
  // the flash of it opening (instant: arriving, leaving)
  float flash = LAST ? 0.0 : exp(-R * R * 6.0) * (1.0 - smoothstep(0.0, 0.2, t)) + exp(-R * R * 4.0) * smoothstep(0.75, 0.85, t) * (1.0 - smoothstep(0.85, 1.0, t));
  vec3 col = deep; float a = inside * 0.9;
  col = mix(col, vec3(1.0), st.x * inside);
  col = mix(col, mix(uCore, uEdge, rimN), rim); a = max(a, rim);
  col = mix(col, uCore, halo * (1.0 - a)); a = max(a, halo * 0.45);
  col = mix(col, vec3(1.0), flash); a = max(a, flash * shape(0.3, 0.0));
  vec3 light = mix(uCore, uEdge, rimN) * (rim * 0.9 + halo * 0.5) + vec3(1.0) * (flash + st.x * inside * 0.5);
  a *= aura(0.6);
  emit2(col, a, light);
}`;

const PRISMATIC = `
/** Prismatic: bands of every colour racing out and shifting, sparkling. */
void main() {
  setup();
  float rch = reach(7.0);
  float n = fbm3(vec3(sq(PX) * 0.4, TIME * 0.4 + S));
  float m = shape(0.06, 0.05 * n) * front(rch * (1.0 + 0.1 * n), 0.06);
  float h = G * 2.2 - TIME * 0.5 + n * 0.6 + (uKind == 2 || uKind == 3 ? ACROSS * 0.5 : 0.0);
  vec3 col = mix(hue(h), vec3(1.0), 0.15);
  float band = 0.5 + 0.5 * sin(h * 6.2831853 * 3.5);
  float a = m * (0.45 + 0.35 * band);
  vec2 mo = motes(uUnit * 0.45, uUnit * 0.05, vec2(0.0, -0.4), 1.0, 0.4);
  float k = mo.x * m; col = mix(col, vec3(1.0), k); a = max(a, k);
  if (!LAST) { float fl = exp(-R * R * 8.0) * (1.0 - smoothstep(0.0, 0.3, T)); col = mix(col, vec3(1.0), fl); a = max(a, fl * shape(0.3, 0.0)); }
  a *= life(0.04, 0.65) * aura(0.35);
  emit(col, a);
}`;

const TIME = `
/** Time: a great clock of light: rings, ticks, hands sweeping round, golden sand streaming; Haste runs it fast, Slow backwards, Time Stop holds it. */
void main() {
  setup();
  // (a clock's hands run the other way to the angle here: forwards, as a clock goes)
  float tt = -TIME * uTempo;
  float held = 1.0 - smoothstep(0.0, 0.05, abs(uTempo));
  float rch = reach(8.0);
  float m = shape(0.04, 0.0) * front(rch, 0.06);
  float lw = 1.6 / max(uFar, 1.0);
  float lines = 0.0;
  bool round = uKind == 0 || uKind == 1;
  float ang = atan(REL.y, REL.x) / 6.2831853 + 0.5;
  if (round) {
    lines = smoothstep(lw * 2.2, 0.0, abs(R - 0.9)) + smoothstep(lw * 1.4, 0.0, abs(R - 0.62)) + smoothstep(lw, 0.0, abs(R - 0.3));
    float ticks = step(fract(ang * 60.0), 0.22) * smoothstep(0.035, 0.02, abs(R - 0.83)) + step(fract(ang * 12.0), 0.07) * smoothstep(0.06, 0.045, abs(R - 0.79));
    float inner = step(fract(ang * 12.0 - tt * 0.08), 0.12) * smoothstep(0.04, 0.025, abs(R - 0.55));
    // (each starts at a time of its own, so a held one shows a time of its own)
    float hand = smoothstep(lw * 2.0, 0.0, abs(fract(ang - tt * 0.2 + hash1(S * 3.1 + 1.0) + 0.5) - 0.5) * 6.2831853 * R) * step(R, 0.78);
    float hand2 = smoothstep(lw * 3.5, 0.0, abs(fract(ang - tt * 0.03 + hash1(S * 5.7 + 2.0) + 0.5) - 0.5) * 6.2831853 * R) * step(R, 0.5);
    lines = clamp(lines + ticks + inner + hand + hand2, 0.0, 1.0);
  } else if (uKind == 4) {
    vec2 w = wallUV(); float hw = wallHalf();
    lines = smoothstep(0.05, 0.0, abs(abs(w.y) - hw * 0.8)) + step(fract(w.x * 2.0 - tt * 0.5), 0.1) * step(abs(w.y), hw * 0.6);
  } else {
    lines = step(fract(G * 14.0 - tt * 0.6), 0.08) * 0.7 + smoothstep(0.05, 0.0, abs(DEPTH - 0.06));
  }
  lines *= m;
  // sand: golden grains streaming round it, the way its time runs (held still, they hang)
  float st = tt * 0.35 / (0.3 + R);
  vec2 rp = vec2(cos(st) * REL.x - sin(st) * REL.y, sin(st) * REL.x + cos(st) * REL.y);
  vec2 save = PX; PX = round ? uOrigin + rp : PX - vec2(tt * uUnit * 1.2, 0.0);
  float keepT = TIME; TIME = held > 0.5 ? 0.37 : TIME;
  vec2 sand = motes(uUnit * 0.38, uUnit * 0.04, vec2(0.0), 2.0, 0.5);
  TIME = keepT; PX = save;
  // a ripple through it, as if time itself bent
  float rip = 0.5 + 0.5 * sin(R * 20.0 - tt * 2.0);
  float shimmer = held > 0.5 ? 0.5 + 0.5 * sin(TIME * 6.0 + R * 30.0) : 1.0;
  vec3 col = mix(uDeep, uCore, 0.5 + 0.2 * rip);
  float a = m * (0.1 + 0.07 * rip);
  col = mix(col, uDeep, lines * 0.7); a = max(a, lines * 0.85);
  col = mix(col, uEdge, sand.x * m); a = max(a, sand.x * m * 0.9);
  vec3 light = (mix(uEdge, vec3(1.0), 0.3) * lines * 0.8 + uEdge * sand.x * m * 0.7 + uCore * rip * m * 0.08) * shimmer;
  if (!LAST) { float fl = exp(-R * R * 6.0) * (1.0 - smoothstep(0.0, 0.3, T)); light += vec3(1.0) * fl; a = max(a, fl * 0.5 * shape(0.3, 0.0)); a *= 1.0 - smoothstep(0.7, 1.0, T); }
  a *= aura(0.5);
  emit2(col, a, light);
}`;

/** A mark on a creature (any kind): see its main. */
const MARK = `
// a glyph's stroke: how near to the segment a-b (squares), 'w' thick
float stroke(vec2 p, vec2 a, vec2 b, float w) { return smoothstep(w, w * 0.4, seg(p, a, b)); }
// a five-pointed star, 'r' across, at p
float star5(vec2 p, float r) { float an = atan(p.y, p.x), d = length(p); float k = cos(3.14159 / 5.0) / cos(mod(an + 3.14159 / 2.0, 6.2831853 / 5.0) - 3.14159 / 5.0); return smoothstep(r * mix(0.45, 1.0, k * k * k) + 0.01, r * mix(0.45, 1.0, k * k * k) - 0.01, d); }
// a heart, 'r' across, at p (point down)
float heart(vec2 p, float r) { p /= r; p.x = abs(p.x); float lobe = length(p - vec2(0.3, 0.2)) - 0.32; float tip = max(p.x * 0.85 - p.y * 0.55 - 0.32, -p.y - 0.75); tip = max(tip, p.y - 0.25); float d = min(lobe, tip); return smoothstep(0.05, -0.02, d); }
// a sword (point up), 'h' long, at p
float sword(vec2 p, float h) {
  vec2 q = p / h;
  float blade = smoothstep(0.012, 0.0, abs(q.x) - 0.055 * (1.0 - smoothstep(0.55, 0.85, q.y))) * step(-0.18, q.y) * step(q.y, 0.85);
  float guard = smoothstep(0.012, 0.0, abs(q.y + 0.2) - 0.025) * step(abs(q.x), 0.2);
  float grip = smoothstep(0.012, 0.0, abs(q.x) - 0.03) * step(-0.42, q.y) * step(q.y, -0.2);
  float pom = smoothstep(0.05, 0.035, length(q - vec2(0.0, -0.46)));
  return max(max(blade, guard), max(grip, pom));
}
// a quaver (music note), 'h' tall, at p
float note(vec2 p, float h) {
  vec2 q = p / h;
  float head = smoothstep(0.02, 0.0, length((q - vec2(-0.12, -0.38)) * vec2(1.0, 1.5)) - 0.16);
  float stem = smoothstep(0.03, 0.01, abs(q.x - 0.03)) * step(-0.38, q.y) * step(q.y, 0.5);
  float flag = smoothstep(0.03, 0.0, abs(q.x - 0.03 - 0.25 * (0.5 - q.y)) - 0.02) * step(0.1, q.y) * step(q.y, 0.5);
  return max(head, max(stem, flag));
}

// ---- things a spell conjures (uThing): spirits circling, daggers whirling, floating lights, a sphere of fire, a
// spectral weapon, a great spectral hand ----
// smooth union: a and b blended over 'k'
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
// a tapering capsule from a (radius ra) to b (radius rb)
float sdTaper(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}
// a finger from its knuckle 'k', pointing along 'dir' (radians from up), 'len' long, curling by 'curl' (0..1): two
// joints, each bending further, tapering to a rounded tip
float sdFinger(vec2 p, vec2 k, float dir, float len, float w, float curl) {
  // (a grip, seen from above: the fingers fold down towards you, so they look shorter, bending only a little)
  float a1 = dir, a2 = dir + curl * 0.15, a3 = dir + curl * 0.3;
  float f = 1.0 - 0.6 * curl;
  vec2 j1 = k + vec2(-sin(a1), cos(a1)) * len * 0.45 * f;
  vec2 j2 = j1 + vec2(-sin(a2), cos(a2)) * len * 0.32 * f;
  vec2 tp = j2 + vec2(-sin(a3), cos(a3)) * len * 0.23 * f;
  float d = sdTaper(p, k, j1, w, w * 0.9);
  d = smin(d, sdTaper(p, j1, j2, w * 0.9, w * 0.82), 0.015);
  d = smin(d, sdTaper(p, j2, tp, w * 0.82, w * 0.72), 0.012);
  return d;
}
// a hand, palm towards you, fingers up: a palm wider at the knuckles, rounded off at its heel (no wrist), four
// tapering jointed fingers fanned a little (curling into a grip by 'curl'), a thumb set low and out; smoothly joined
// how full the hand is: 0 slender (a grip), 1 broad and friendly (a great spell hand)
float HAND_FULL = 0.0;
float sdHand(vec2 p, float curl) {
  // the palm: rounded, wider at the knuckles than the wrist
  vec2 q = p - vec2(0.0, -0.08);
  float wTop = mix(0.165, 0.19, HAND_FULL), wBot = mix(0.13, 0.17, HAND_FULL), hh = 0.16;
  float wy = mix(wBot, wTop, clamp((q.y + hh) / (2.0 * hh), 0.0, 1.0));
  vec2 b = vec2(abs(q.x) - wy, abs(q.y) - hh);
  float d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.05;
  // (a spell's great hand: a wrist and forearm too, fading out where it ends)
  if (HAND_FULL > 0.5) d = smin(d, sdTaper(p, vec2(0.0, -0.22), vec2(0.02, -0.7), 0.125, 0.11), 0.06);
  // the fingers
  for (int i = 0; i < 4 + uZ; i++) {
    float fi = float(i), x = (-0.14 + fi * 0.093) * mix(1.0, 1.22, HAND_FULL);
    float len = (fi == 1.0 ? 0.42 : fi == 2.0 ? 0.4 : fi == 0.0 ? 0.37 : 0.3) * mix(1.0, 1.08, HAND_FULL);
    float w = (fi == 3.0 ? 0.033 : 0.039) * mix(1.0, 1.25, HAND_FULL);
    vec2 k = vec2(x, 0.13 - abs(fi - 1.5) * 0.03);
    d = smin(d, sdFinger(p, k, (1.5 - fi) * mix(0.13, 0.1, HAND_FULL), len, w, curl), 0.022);
  }
  // the thumb: from low on the palm's side, out and up, two joints
  vec2 t0 = vec2(mix(0.14, 0.17, HAND_FULL), -0.1);
  float ta = -0.9 + curl * 0.6;
  vec2 t1 = t0 + vec2(-sin(ta), cos(ta)) * mix(0.17, 0.18, HAND_FULL);
  vec2 t2 = t1 + vec2(-sin(ta + 0.35 + curl * 0.5), cos(ta + 0.35 + curl * 0.5)) * mix(0.15, 0.15, HAND_FULL);
  d = smin(d, sdTaper(p, t0, t1, 0.058 * mix(1.0, 1.25, HAND_FULL), 0.046 * mix(1.0, 1.25, HAND_FULL)), 0.035);
  d = smin(d, sdTaper(p, t1, t2, 0.046 * mix(1.0, 1.25, HAND_FULL), 0.038 * mix(1.0, 1.25, HAND_FULL)), 0.012);
  return d;
}
void thingMain(int kind) {
  vec2 rel = REL / max(uUnit, 1.0);
  float far = uFar / max(uUnit, 1.0);
  float r = length(rel), ang = atan(rel.y, rel.x);
  float on = LAST ? 1.0 : smoothstep(0.0, 0.12, T) * (1.0 - smoothstep(0.8, 1.0, T));
  vec3 c1 = uCore, c2 = mix(uEdge, vec3(1.0), 0.45);
  vec3 col = c1; float a = 0.0; vec3 light = vec3(0.0);
  float inside = shape(0.05, 0.0);
  if (kind == 1) {
    // spirits circling it: wisps with bright heads and long trails, bobbing in and out; a faint glow of the ground
    float wash = inside * (0.1 + 0.05 * sin(TIME * 1.5 + r * 3.0));
    float rim = exp(-pow(SD / 0.05, 2.0)) * 0.5;
    col = c1; a = max(wash, rim * 0.6); light += c1 * rim * 0.4;
    for (int i = 0; i < 6 + uZ; i++) {
      float fi = float(i);
      float sp = 0.9 + 0.25 * hash1(fi + S);
      float a0 = TIME * sp + fi * 1.047;
      float orbit = far * (0.62 + 0.12 * sin(TIME * 1.3 + fi * 2.0));
      vec2 hp = vec2(cos(a0), sin(a0)) * orbit;
      float head = exp(-dot(rel - hp, rel - hp) / (0.02 * far));
      float behind = mod(a0 - ang, 6.2831853);
      float wob = sin(behind * 9.0 - TIME * 6.0 + fi) * 0.025 * far * behind;
      float trail = exp(-pow((r - orbit + wob) / ((0.05 + 0.05 * behind) * far), 2.0)) * exp(-behind * 1.6) * step(behind, 2.4);
      float g = max(head, trail * 0.85);
      col = mix(col, mix(c1, c2, head), g); a = max(a, g * 0.9); light += mix(c1, c2, head) * g * 0.7;
    }
  } else if (kind == 2) {
    // daggers whirling: each tumbling round its own little circle, catching the light
    vec3 steel = mix(vec3(0.82, 0.85, 0.9), c2, 0.15);
    float streak = pow(max(noise(vec3(ang * 3.0, r * 2.0 - TIME * 2.0, S)), 0.0), 2.0) * inside * 0.3;
    col = mix(col, steel, streak); a = max(a, streak);
    for (int i = 0; i < 9 + uZ; i++) {
      float fi = float(i);
      vec2 c = (vec2(hash1(fi * 3.1 + S), hash1(fi * 5.7 + S)) - 0.5) * far * 0.9;
      float sp = 3.0 + 2.0 * hash1(fi * 7.7 + S), a0 = TIME * sp + fi;
      vec2 hp = c + vec2(cos(a0), sin(a0)) * far * 0.22;
      float spin = TIME * 9.0 + fi * 2.0;
      vec2 q = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * (rel - hp) / max(far * 0.9, 0.3);
      float blade = smoothstep(0.012, 0.0, abs(q.y) - 0.04 * (1.0 - clamp(q.x / 0.3, 0.0, 1.0))) * step(-0.02, q.x) * step(q.x, 0.3);
      float hilt = smoothstep(0.01, 0.0, abs(q.y) - 0.02) * step(-0.16, q.x) * step(q.x, -0.02) + smoothstep(0.01, 0.0, abs(q.x + 0.02) - 0.012) * step(abs(q.y), 0.07);
      float shine = 0.5 + 0.5 * sin(spin * 2.0);
      col = mix(col, mix(steel * 0.8, vec3(1.0), shine), blade); a = max(a, blade);
      col = mix(col, vec3(0.3, 0.22, 0.15), clamp(hilt, 0.0, 1.0) * (1.0 - blade)); a = max(a, clamp(hilt, 0.0, 1.0));
      light += vec3(1.0) * blade * shine * 0.4;
    }
  } else if (kind == 3) {
    // floating lights, bobbing and weaving, each in a halo
    for (int i = 0; i < 4 + uZ; i++) {
      float fi = float(i);
      vec2 hp = vec2(sin(TIME * (0.7 + 0.2 * fi) + fi * 1.7), cos(TIME * (0.6 + 0.15 * fi) + fi * 2.3)) * far * 0.55;
      float d2 = dot(rel - hp, rel - hp);
      float core = exp(-d2 / 0.006), halo = exp(-d2 / 0.08) * (0.8 + 0.2 * sin(TIME * 7.0 + fi * 3.0));
      col = mix(col, mix(c1, vec3(1.0), core), max(core, halo * 0.5)); a = max(a, max(core, halo * 0.45));
      light += mix(c1, vec3(1.0), core) * (core + halo * 0.8);
    }
  } else if (kind == 4) {
    // a sphere of fire, rolling: churning flame wrapped round a ball, its edge darker, flames licking off it
    float R = far * 0.85, rr = r / R;
    float z = sqrt(max(1.0 - rr * rr, 0.0));
    vec3 nrm = vec3(rel / R, z);
    float rot = TIME * 0.9;
    vec3 sp = vec3(nrm.x * cos(rot) - nrm.z * sin(rot), nrm.y, nrm.x * sin(rot) + nrm.z * cos(rot));
    float n = fbm(sp * 2.5 + vec3(0.0, -TIME * 0.4, S)), n2 = fbm3(sp * 6.0 + vec3(TIME, 0.0, S));
    float heat = clamp(0.45 + 0.7 * n + 0.35 * n2, 0.0, 1.0) * (0.55 + 0.6 * z);
    float ball = smoothstep(1.02, 0.98, rr);
    float tongue = smoothstep(1.35, 1.0, rr + 0.25 * (noise(vec3(ang * 3.0, TIME * 2.0, S)) * 0.5 + 0.5)) * (1.0 - ball) * 0.9;
    float h = max(heat * ball, tongue * (0.5 + 0.4 * n2));
    vec3 fc = mix(mix(vec3(0.12, 0.05, 0.03), uDeep, smoothstep(0.05, 0.3, h)), uCore, smoothstep(0.3, 0.55, h));
    fc = mix(fc, mix(uHot, vec3(1.0, 0.95, 0.8), 0.4), smoothstep(0.65, 1.0, h));
    col = fc; a = max(ball, smoothstep(0.1, 0.4, tongue * h * 2.0));
    light += fc * smoothstep(0.5, 0.9, h) * 0.7 + uCore * exp(-max(rr - 1.0, 0.0) * 6.0) * (1.0 - ball) * 0.3;
  } else if (kind == 5) {
    // a spectral weapon, hovering: a great blade of light bobbing, now and then swinging
    float bob = sin(TIME * 2.0) * 0.06 * far;
    float swing = pow(max(sin(TIME * 0.9), 0.0), 8.0) * 1.2;
    vec2 q = rel - vec2(0.0, bob);
    q = mat2(cos(swing), -sin(swing), sin(swing), cos(swing)) * q;
    float sw = sword(q, far * 1.5);
    float halo = smoothstep(0.0, 1.0, sword(q / 1.12, far * 1.5)) * (1.0 - sw);
    col = mix(c1, c2, sw); a = max(sw * 0.85, halo * 0.35); light += mix(c1, c2, 0.5) * (sw * 0.7 + halo * 0.5);
  } else {
    if (uHandOn > 0.5) {
      // the great hand, after JB2A's: a solid hand in its colour, softly shaded, its outline and lines drawn dark, a
      // fuzzy glow of magic round it, its shadow beside it on the ground; it bobs gently, breathing
      float S3 = max(far * 1.0, 0.3) * (1.0 + 0.015 * sin(TIME * 2.2));   // (the picture fills its area)
      vec2 hq = (rel - vec2(0.0, sin(TIME * 1.6) * 0.03 * far)) / S3;
      vec2 uv = vec2(hq.x * 0.5 + 0.5, 0.5 - hq.y * 0.5);
      vec4 tx = textureLod(uHandTex, clamp(uv, 0.0, 1.0), 0.0);
      float inPic = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      float dd = mix(1.0, (tx.r - 0.5) / 3.0 * 2.0, inPic);      // (in the hand's own units, 2 across)
      vec2 suv = uv + vec2(0.06, -0.07);
      float sd2 = (textureLod(uHandTex, clamp(suv, 0.0, 1.0), 0.0).r - 0.5) / 3.0 * 2.0;
      float shadow = smoothstep(0.06, -0.08, sd2) * 0.4 * smoothstep(0.98, 0.86, suv.y) * step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
      float wrist = smoothstep(0.98, 0.86, uv.y);                    // (fading a little where the wrist ends)
      float body = smoothstep(0.01, -0.01, dd) * wrist;
      float halo = exp(-max(dd, 0.0) / 0.09) * smoothstep(0.28, 0.12, dd) * (0.55 + 0.45 * (noise(vec3(hq * 9.0, TIME * 0.7 + S)) * 0.5 + 0.5)) * (1.0 - body) * wrist;
      vec3 light1 = mix(uCore, uEdge, 0.55), mid1 = mix(uDeep, uCore, 0.75);
      vec3 hc = mix(mid1, light1, smoothstep(0.1, 0.95, tx.b));
      float ink = smoothstep(0.25, 0.75, tx.g) * inPic;
      hc = mix(hc, vec3(0.03, 0.04, 0.08), ink);
      col = mix(vec3(0.04, 0.04, 0.06), uCore, halo);
      a = max(shadow * (1.0 - halo), halo * 0.75);
      col = mix(col, hc, body); a = max(a, body * 0.95);
      col = mix(col, vec3(0.03, 0.04, 0.08), ink * (1.0 - body) * wrist); a = max(a, ink * wrist);
      light += uCore * halo * 0.9 + light1 * body * 0.15;
    } else {
    // a great spectral hand, made of glowing magic: see-through, brightest at its rim as light through a ghost, energy
    // swirling slowly inside it, its heel trailing away into wisps of magic rather than ending, sparkles about it, a
    // soft shadow under it; it bobs, and now and then closes into a grip
    HAND_FULL = 1.0;
    float curl = pow(max(sin(TIME * 0.7), 0.0), 6.0) * 0.8;
    float bob = sin(TIME * 1.6) * 0.035;
    float S2 = max(far * 1.55, 0.5);
    mat2 tiltM = mat2(0.97, 0.24, -0.24, 0.97);
    vec2 q = tiltM * ((rel - vec2(0.0, bob * far)) / S2);
    float d = sdHand(q, curl);
    vec2 qs = tiltM * ((rel - vec2(0.1 * far, -0.2 * far - bob * far * 0.5)) / S2);
    float shadow = smoothstep(0.08, -0.06, sdHand(qs, curl)) * 0.3 * smoothstep(-0.5, -0.1, qs.y);
    // its heel melts away downward: the hand fades out below the palm, into wisps
    float heel = smoothstep(-0.78, -0.5, q.y + 0.06 * noise(vec3(q * 7.0, TIME * 0.6 + S)));   // (its forearm fading out)
    float body = smoothstep(0.01, -0.012, d) * heel;
    float rimL = exp(-pow(d / 0.014, 2.0)) * heel;                       // light at its edge (a fresnel glow)
    float inner = smoothstep(0.0, -0.09, d);                              // how deep inside it
    // energy flowing inside it, up towards the fingers
    float flow = fbm3(vec3(q * 4.0 + vec2(0.0, -TIME * 0.35), TIME * 0.25 + S)) * 0.5 + 0.5;
    float swirl = pow(flow, 2.0);
    // wisps of magic streaming from its heel, curling away
    vec2 wq = q - vec2(0.02, -0.6);
    float wispN = fbm3(vec3(wq.x * 5.0 + sin(wq.y * 6.0 + TIME) * 0.4, wq.y * 2.5 + TIME * 0.8, S + 3.0)) * 0.5 + 0.5;
    float wisps = smoothstep(0.45, 0.75, wispN) * smoothstep(0.32 + 0.35 * max(-wq.y, 0.0), 0.04, abs(wq.x + 0.1 * sin(wq.y * 5.0 + TIME * 1.3))) * smoothstep(-0.8, -0.3, wq.y) * smoothstep(0.15, -0.1, wq.y);
    vec3 deep = mix(uDeep, uCore, 0.55), mid = mix(uCore, uEdge, 0.35), bright = mix(uEdge, vec3(1.0), 0.55);
    vec3 hc = mix(deep, mid, clamp(swirl * 1.2 + 0.25 * (1.0 - inner), 0.0, 1.0));
    hc = mix(hc, bright, pow(flow, 5.0) * 0.6 * inner);                 // bright threads of it
    hc = mix(hc, mix(mid, bright, 0.55), rimL * 0.8);
    // its rounded form: lit from above left
    hc = mix(hc, bright, smoothstep(0.1, 0.5, q.y - q.x * 0.6) * inner * 0.25);
    vec2 mo = motes(uUnit * 0.3, uUnit * 0.04, vec2(0.0, -0.4), 1.2, 0.3);
    float spark = mo.x * (smoothstep(0.15, -0.02, d + 0.05) * (1.0 - body * 0.6) + smoothstep(0.25, 0.0, length(q - vec2(0.02, -0.68))) * 1.5);
    float halo = exp(-max(d, 0.0) / 0.05) * (1.0 - body) * heel;
    col = mix(uDeep * 0.4, mid, halo);
    a = max(shadow, halo * 0.5);
    col = mix(col, mix(mid, bright, wispN * 0.7), wisps); a = max(a, wisps * 0.75);
    col = mix(col, hc, body); a = max(a, body * (0.62 + 0.2 * swirl + 0.18 * rimL));
    col = mix(col, vec3(1.0), spark); a = max(a, spark);
    light += mid * (halo * 0.8 + body * 0.25 + wisps * 0.5) + bright * (rimL * 0.7 + spark);
    }
  }
  a = clamp(a, 0.0, 1.0) * on * edgeFade();
  emit2(col, a, light * on);
}
/** A mark on a creature, for a spell that blesses, curses, marks or charms one (its kind: see markOf): a glowing blade
 * circling it (Magic Weapon), a hunter's reticle, sleep's drifting Zs, stars of a daze, hearts, dread, a blessing's
 * rising motes, a curse's sinking ones, music notes, a shell of force. */
void main() {
  setup();
  if (uThing > 0.5) { thingMain(int(uThing + 0.5)); return; }
  int kind = int(uMark + 0.5);
  vec2 rel = REL / max(uUnit, 1.0);
  float rt = uFar / max(uUnit, 1.0) * 0.77;           // the creature's own reach (its token's edge)
  float r = length(rel), ang = atan(rel.y, rel.x);
  float on = LAST ? 1.0 : smoothstep(0.0, 0.12, T) * (1.0 - smoothstep(0.8, 1.0, T));
  vec3 c1 = uCore, c2 = mix(uEdge, vec3(1.0), 0.4);
  float m = 0.0, glow = 0.0; vec3 col = c1;
  float ring = exp(-pow((r - rt * 1.02) / 0.05, 2.0)) * (0.4 + 0.25 * sin(TIME * 2.5));
  if (kind == 1) {
    // a glowing blade circling it, sparkles trailing
    float a0 = TIME * 1.3;
    vec2 at = vec2(cos(a0), sin(a0)) * rt * 0.98;
    vec2 tang = vec2(-sin(a0), cos(a0));
    vec2 q = rel - at; q = vec2(dot(q, vec2(tang.y, -tang.x)), dot(q, tang));
    float sw = sword(q.yx * vec2(-1.0, 1.0), min(rt * 0.6, 0.55));
    float trail = exp(-pow((r - rt * 0.98) / 0.05, 2.0)) * exp(-mod(a0 - ang, 6.2831853) * 1.4);
    m = max(sw, trail * 0.6); glow = trail + sw;
    col = mix(c1, c2, sw);
    m = max(m, ring * 0.6);
  } else if (kind == 2) {
    // a reticle: four brackets closing in and turning, a dot at its heart
    float turn = TIME * 0.6 + (LAST ? 0.0 : (1.0 - smoothstep(0.0, 0.3, T)) * 2.0);
    float tight = LAST ? 1.0 : 0.7 + 0.3 * smoothstep(0.0, 0.3, T);
    vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * rel;
    float R2 = rt * 1.12 / tight;
    float brk = 0.0;
    for (int k = 0; k < 4 + uZ; k++) {
      float a = float(k) * 1.5708; vec2 d = vec2(cos(a), sin(a)), n = vec2(-d.y, d.x);
      vec2 c = d * R2;
      brk = max(brk, stroke(q, c + n * 0.18, c - n * 0.18, 0.035));
      brk = max(brk, stroke(q, c + n * 0.18, c + n * 0.18 - d * 0.14, 0.035));
      brk = max(brk, stroke(q, c - n * 0.18, c - n * 0.18 - d * 0.14, 0.035));
    }
    float cross = (stroke(rel, vec2(-0.1, 0.0), vec2(0.1, 0.0), 0.02) + stroke(rel, vec2(0.0, -0.1), vec2(0.0, 0.1), 0.02)) * 0.0;
    m = max(brk, cross); glow = brk; col = mix(c1, c2, 0.5);
  } else if (kind == 3 || kind == 5 || kind == 9 || kind == 4) {
    // things drifting up off it (Zs, hearts, notes) or circling over it (a daze's stars)
    for (int i = 0; i < 4 + uZ; i++) {
      float fi = float(i);
      vec2 p; float size, fade = 1.0;
      if (kind == 4) {
        float a = TIME * 2.2 + fi * 1.5708;
        p = vec2(cos(a) * rt * 0.75, rt * 0.55 + sin(a) * rt * 0.25);
        size = 0.13 + 0.03 * sin(a);
      } else {
        float cyc = 2.4, ph = fract(TIME / cyc + fi / 4.0);
        p = vec2((hash1(fi * 3.1 + floor(TIME / cyc + fi / 4.0)) - 0.5) * rt * 0.9 + sin(ph * 6.0 + fi) * 0.08, rt * 0.3 + ph * rt * 1.3);
        size = (kind == 3 ? 0.15 : 0.13) * (0.7 + 0.6 * ph);
        fade = smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.6, 1.0, ph));
      }
      vec2 q = rel - p;
      float g = 0.0;
      if (kind == 3) { vec2 z = q / size; g = max(max(stroke(z, vec2(-0.5, 0.5), vec2(0.5, 0.5), 0.14), stroke(z, vec2(0.5, 0.5), vec2(-0.5, -0.5), 0.14)), stroke(z, vec2(-0.5, -0.5), vec2(0.5, -0.5), 0.14)); }
      else if (kind == 4) g = star5(q, size);
      else if (kind == 5) g = heart(q, size);
      else g = note(q, size * 2.2);
      m = max(m, g * fade);
    }
    glow = m; col = kind == 3 ? mix(c2, vec3(1.0), 0.5) : mix(c1, c2, 0.4);
  } else if (kind == 7 || kind == 8) {
    // a blessing: motes of light rising off it, chevrons lifting; a curse: dark motes sinking, chevrons pressing down
    float up = kind == 7 ? 1.0 : -1.0;
    vec2 save = PX; PX = PX - vec2(0.0, -up * TIME * uUnit * 0.5);
    vec2 mo = motes(uUnit * 0.3, uUnit * 0.05, vec2(0.0), 1.6, 0.5);
    PX = save;
    float near = smoothstep(rt * 1.35, rt * 0.9, r);
    float chev = 0.0;
    for (int i = 0; i < 2 + uZ; i++) {
      float ph = fract(TIME * 0.5 + float(i) * 0.5);
      float y = up * (rt * 0.2 + ph * rt * 0.8);
      vec2 q = vec2(abs(rel.x), (rel.y - y) * up);
      chev = max(chev, smoothstep(0.035, 0.0, abs(q.y - (0.22 - q.x * 0.8) * 0.5)) * step(q.x, 0.25) * smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.6, 1.0, ph)));
    }
    m = max(mo.x * near, chev * 0.9); m = max(m, ring * 0.5);
    glow = m; col = kind == 7 ? mix(c1, c2, 0.5) : mix(uDeep, c1, 0.5);
  } else if (kind == 6) {
    // dread: dark wisps clawing in round it, trembling
    float shake = sin(TIME * 40.0) * 0.01;
    float wisp = pow(max(noise(vec3(ang * 3.0, r * 4.0 + TIME * 3.0, S)), 0.0), 2.0) * 3.0;
    float band = smoothstep(rt * 1.4, rt * 1.0, r + shake) * smoothstep(rt * 0.75, rt * 0.95, r);
    m = clamp(wisp * band, 0.0, 1.0) * 0.85; glow = m * 0.4; col = mix(vec3(0.05), uDeep, 0.5);
  } else if (kind == 11) {
    // a flourish as they cast: a circle of light at their feet, swelling and fading, motes lifting off it
    float t = LAST ? fract(TIME * 0.5) : T;
    float R2 = rt * (0.9 + 0.5 * smoothstep(0.0, 0.5, t));
    float c = exp(-pow((r - R2) / 0.035, 2.0)) + exp(-pow((r - R2 * 0.8) / 0.02, 2.0)) * 0.7;
    float ticks = step(fract(ang / 6.2831853 * 24.0 + TIME * 0.3), 0.15) * exp(-pow((r - R2 * 0.9) / 0.03, 2.0));
    vec2 mo = motes(uUnit * 0.25, uUnit * 0.04, vec2(0.0, -1.2), 0.9, 0.5);
    float lift = mo.x * smoothstep(R2 * 1.1, R2 * 0.6, r);
    float fade = (1.0 - smoothstep(0.4, 0.9, t)) * smoothstep(0.0, 0.08, t);
    m = (max(c, ticks) + lift) * fade; glow = m; col = mix(c1, c2, 0.5);
  } else if (kind == 12) {
    // chains wrapped round it, links catching the light, rattling taut
    float shake = sin(TIME * 30.0) * 0.004 * (LAST ? 0.3 : 1.0);
    float links = 0.0;
    for (int k = 0; k < 2 + uZ; k++) {
      float tilt = k == 0 ? 0.45 : -0.45;
      vec2 q = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * rel;
      q.y *= 2.6;                                         // a loop round it, seen slanting
      float rr = length(q), an = atan(q.y, q.x);
      float u = an / 6.2831853 * 26.0, cell = floor(u), fu = fract(u) - 0.5;
      vec2 l = vec2(fu * 0.42, (rr - rt * 1.02 + shake) * (mod(cell, 2.0) < 0.5 ? 1.0 : 2.2));
      float ring = abs(length(l * vec2(1.0, 2.0)) - 0.12) - 0.04;
      links = max(links, smoothstep(0.02, 0.0, ring));
    }
    m = links; glow = links * 0.3; col = mix(vec3(0.38, 0.4, 0.44), c2, 0.2);
  } else if (kind == 13) {
    // a blow of light: a flash on it, a shaft of light down onto it, a ring bursting out
    float t = T;
    float flash = exp(-r * r / (0.05 * rt * rt + 0.01)) * (1.0 - smoothstep(0.0, 0.35, t));
    float ringR = rt * (0.6 + 1.0 * (1.0 - exp(-t * 6.0)));
    float rg = exp(-pow((r - ringR) / (0.04 + 0.05 * t), 2.0)) * (1.0 - smoothstep(0.1, 0.6, t));
    float rays = pow(max(sin(ang * 8.0 + 1.3), 0.0), 12.0) * smoothstep(rt * 1.6, 0.0, r) * (1.0 - smoothstep(0.05, 0.4, t));
    m = clamp(flash + rg + rays * 0.8, 0.0, 1.0); glow = m; col = mix(c2, vec3(1.0), flash);
  } else if (kind == 14) {
    // growing (or shrinking): rings swelling out from it, arrows pointing out at its edge
    float ph = fract(TIME * 0.6);
    float rg = exp(-pow((r - rt * (0.7 + 0.6 * ph)) / 0.04, 2.0)) * (1.0 - ph);
    float arrows = 0.0;
    for (int k = 0; k < 4 + uZ; k++) {
      float a = float(k) * 1.5708 + 0.785; vec2 d = vec2(cos(a), sin(a)), n = vec2(-d.y, d.x);
      vec2 c = d * rt * (1.05 + 0.08 * sin(TIME * 4.0));
      arrows = max(arrows, max(stroke(rel, c, c - d * 0.12 + n * 0.09, 0.025), stroke(rel, c, c - d * 0.12 - n * 0.09, 0.025)));
    }
    m = max(rg, arrows); glow = m; col = mix(c1, c2, 0.5);
  } else if (kind == 15) {
    // blinded: a dark fog winding round its head, a closed eye over it
    float fog = smoothstep(0.35, 0.8, noise(vec3(ang * 2.0 - TIME * 0.8, r * 3.0, S)) * 0.5 + 0.5) * smoothstep(rt * 1.25, rt * 0.95, r) * smoothstep(rt * 0.5, rt * 0.85, r);
    vec2 e = rel - vec2(0.0, rt * 0.72);
    float lid = smoothstep(0.03, 0.0, abs(length(e * vec2(1.0, 2.2) + vec2(0.0, 0.18)) - 0.22) - 0.01) * step(e.y, -0.0 + 0.02) * step(abs(e.x), 0.22);
    float lash = 0.0;
    for (int k = -1; k <= 1 + uZ; k++) { float x = float(k) * 0.1; lash = max(lash, stroke(e, vec2(x, -0.1 + 0.02 * abs(float(k))), vec2(x * 1.4, -0.17), 0.018)); }
    m = max(fog * 0.75, max(lid, lash)); glow = max(lid, lash) * 0.5; col = mix(vec3(0.06, 0.06, 0.08), c2, max(lid, lash));
  } else if (kind == 16) {
    // deafened: sound waves either side of it, struck through, fading in and out
    float waves = 0.0;
    for (int sgn = 0; sgn < 2 + uZ; sgn++) {
      vec2 q = (vec2(sgn == 0 ? rel.x : -rel.x, rel.y) - vec2(rt * 0.62, 0.0)) / max(rt * 1.4, 0.3);
      float rr = length(q + vec2(0.25, 0.0)), aa = atan(q.y, q.x + 0.25);
      for (int k = 0; k < 3 + uZ; k++) {
        float R2 = 0.28 + float(k) * 0.12, ph = fract(TIME * 0.8 - float(k) * 0.33);
        waves = max(waves, smoothstep(0.025, 0.0, abs(rr - R2)) * step(abs(aa), 0.75) * (0.3 + 0.7 * (1.0 - ph)));
      }
      waves = max(waves, stroke(q, vec2(-0.02, -0.22), vec2(0.42, 0.22), 0.025));
    }
    m = waves; glow = waves * 0.5; col = mix(c1, c2, 0.5);
  } else if (kind == 17) {
    // exhaustion: drops of sweat falling off it, a heavy dull haze sinking round it
    float drops = 0.0;
    for (int i = 0; i < 4 + uZ; i++) {
      float fi = float(i), ph = fract(TIME * 0.5 + fi * 0.25);
      vec2 p0 = vec2((hash1(fi + floor(TIME * 0.5 + fi * 0.25)) - 0.5) * rt * 1.4, rt * 0.9 - ph * rt * 1.2);
      vec2 q = (rel - p0) / max(rt * 0.13, 0.05);
      float d = length(vec2(q.x, q.y + 0.4 * max(q.y, 0.0))) - 0.6 + 0.3 * max(q.y, 0.0);
      drops = max(drops, smoothstep(0.1, -0.1, d) * smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.7, 1.0, ph)));
    }
    float haze = smoothstep(rt * 1.3, rt * 0.9, r) * smoothstep(rt * 0.6, rt * 0.95, r) * (0.25 + 0.15 * sin(TIME * 1.2 - r * 6.0));
    m = max(drops, haze); glow = drops * 0.4; col = mix(vec3(0.45, 0.35, 0.25), vec3(0.75, 0.9, 1.0), drops);
  } else if (kind == 18) {
    // grappled: two great hands (the Arcane Hand's) reaching in from either side and gripping it, squeezing now and
    // then, a glow of magic round them
    float squeeze = 0.04 * pow(max(sin(TIME * 2.0), 0.0), 4.0);
    float hands = 0.0, ink = 0.0, shade = 0.0, halo = 0.0;
    for (int k = 0; k < 2 + uZ; k++) {
      float sgn = k == 0 ? 1.0 : -1.0;
      vec2 w = vec2(rel.x * sgn, rel.y) - vec2(rt * (0.8 - squeeze), rt * 0.05);
      vec2 hq = vec2(w.y, -w.x) / max(rt * 0.52, 0.2);                    // (its fingers pointing in at it)
      if (uHandOn > 0.5) {
        vec2 uv = vec2(hq.x * 0.5 + 0.5, 0.5 - hq.y * 0.5);
        float inPic = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        vec4 tx = textureLod(uHandTex, clamp(uv, 0.0, 1.0), 0.0);
        float dd = mix(1.0, (tx.r - 0.5) / 3.0 * 2.0, inPic);
        float fade = smoothstep(0.98, 0.6, uv.y + 0.08 * noise(vec3(hq * 6.0, TIME * 0.5 + S)));   // (its wrist melting away)
        float b = smoothstep(0.012, -0.012, dd) * fade;
        if (b > hands) { hands = b; shade = tx.b; }
        ink = max(ink, smoothstep(0.25, 0.75, tx.g) * inPic * fade);
        halo = max(halo, exp(-max(dd, 0.0) / 0.08) * smoothstep(0.28, 0.12, dd) * fade);
      } else {
        float d = sdHand(hq * 0.8 + vec2(0.0, 0.12), 0.5);
        hands = max(hands, smoothstep(0.01, -0.01, d)); ink = max(ink, exp(-pow(d / 0.015, 2.0)));
      }
    }
    vec3 hc = mix(mix(uDeep, c1, 0.75), mix(c1, uEdge, 0.55), smoothstep(0.1, 0.95, shade));
    col = mix(c1, hc, hands); col = mix(col, vec3(0.03, 0.04, 0.08), ink);
    m = max(max(hands * 0.95, ink), halo * (1.0 - hands) * 0.6); glow = halo * 0.7 + hands * 0.1;
  } else if (kind == 19) {
    // incapacitated: a slow spiral turning over its head, wobbling
    vec2 q = rel - vec2(0.0, rt * 0.95);
    float rr = length(q), aa = atan(q.y, q.x) - TIME * 1.5;
    float sp = smoothstep(0.03, 0.0, abs(fract(rr / 0.07 - aa / 6.2831853) - 0.5) * 0.07 - 0.004) * step(rr, 0.24);
    m = sp; glow = sp * 0.5; col = mix(c1, c2, 0.6);
  } else if (kind == 20) {
    // invisible: a ripple of bent light round its edge, flowing, faint sparkles in it
    float n = noise(vec3(ang * 4.0 + TIME, r * 6.0 - TIME * 2.0, S));
    float rim = exp(-pow((r - rt * (1.0 + 0.04 * n)) / 0.04, 2.0)) * (0.35 + 0.35 * n);
    vec2 mo = motes(uUnit * 0.25, uUnit * 0.03, vec2(0.0), 1.8, 0.35);
    float sp = mo.x * smoothstep(rt * 1.15, rt * 0.6, r);
    m = max(rim, sp * 0.8); glow = m; col = vec3(0.92, 0.95, 1.0);
  } else if (kind == 21) {
    // paralysed: held rigid: a band of light locked round it, slowly brightening and dimming (never flashing), stiff
    // bars across it like a cage, a few specks creeping round
    float slow = 0.6 + 0.4 * sin(TIME * 1.2);
    float band = exp(-pow((r - rt * 0.98) / 0.035, 2.0)) * slow;
    float bars = smoothstep(0.02, 0.0, abs(fract(ang / 6.2831853 * 16.0) - 0.5) * 6.2831853 / 16.0 * r) * smoothstep(rt * 1.08, rt * 1.0, r) * smoothstep(rt * 0.82, rt * 0.9, r) * 0.55;
    float creep = 0.0;
    for (int i = 0; i < 3 + uZ; i++) { float a0 = TIME * 0.4 + float(i) * 2.094; vec2 p0 = vec2(cos(a0), sin(a0)) * rt * 0.98; creep = max(creep, exp(-dot(rel - p0, rel - p0) / 0.003)); }
    m = max(max(band, bars), creep); glow = m * 0.6; col = mix(c1, c2, max(band, creep));
  } else if (kind == 22) {
    // petrified: grey stone creeping over its edge, cracked, the cracks darker
    vec3 cc = cells(rel * 7.0 + S);
    float crack = smoothstep(0.06, 0.0, cc.y - cc.x);
    float creep = LAST ? 1.0 : smoothstep(0.0, 0.5, T);
    float band = smoothstep(rt * 1.08, rt * 1.0, r) * smoothstep(rt * (1.0 - 0.45 * creep), rt * (1.0 - 0.45 * creep) + 0.06, r);
    float tone = 0.45 + 0.2 * hash1(cc.z * 9.0);
    m = band * 0.85; glow = 0.0; col = mix(vec3(tone), vec3(0.18), crack);
  } else if (kind == 23) {
    // poisoned: sickly green bubbles rising off it and popping, a green haze round it
    vec3 g1 = vec3(0.35, 0.75, 0.25), g2 = vec3(0.75, 1.0, 0.5);
    float bub = 0.0;
    for (int i = 0; i < 5 + uZ; i++) {
      float fi = float(i), ph = fract(TIME * 0.6 + fi * 0.2);
      vec2 p0 = vec2((hash1(fi * 3.0 + floor(TIME * 0.6 + fi * 0.2)) - 0.5) * rt * 1.5, -rt * 0.4 + ph * rt * 1.5);
      float R2 = 0.035 + 0.05 * ph;
      bub = max(bub, smoothstep(0.015, 0.0, abs(length(rel - p0) - R2)) * (1.0 - smoothstep(0.8, 1.0, ph)));
    }
    float haze = smoothstep(rt * 1.3, rt * 0.9, r) * smoothstep(rt * 0.5, rt * 0.95, r) * (0.25 + 0.2 * (noise(vec3(rel * 4.0, TIME * 0.6 + S)) * 0.5 + 0.5));
    m = max(bub, haze); glow = bub * 0.5; col = mix(g1, g2, bub);
  } else if (kind == 24) {
    // prone: knocked flat: a puff of dust round its feet, chevrons pressing down
    float dust = smoothstep(rt * 1.3, rt * 0.9, length(rel * vec2(1.0, 1.8) + vec2(0.0, rt * 0.6))) * (0.3 + 0.3 * (noise(vec3(rel * 5.0, TIME * 0.5 + S)) * 0.5 + 0.5));
    float chev = 0.0;
    for (int i = 0; i < 2 + uZ; i++) {
      float ph = fract(TIME * 0.7 + float(i) * 0.5), y = rt * 1.1 - ph * rt * 0.6;
      vec2 q = vec2(abs(rel.x), y - rel.y);
      chev = max(chev, smoothstep(0.03, 0.0, abs(q.y - (0.18 - q.x * 0.8) * 0.5)) * step(q.x, 0.2) * smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.6, 1.0, ph)));
    }
    m = max(dust, chev); glow = chev * 0.5; col = mix(vec3(0.6, 0.52, 0.42), c2, chev);
  } else if (kind == 25) {
    // frozen: encased in ice, as the cold looks are: a crust of faceted plates round it, each tilted to the light,
    // white cracks between, frost on its rim, a cold mist, glints
    vec3 ice1 = vec3(0.45, 0.68, 0.88), ice2 = vec3(0.92, 0.97, 1.0);
    vec3 cc = cells(rel * 6.0 + S);
    vec2 tilt = vec2(hash1(cc.z * 13.0), hash1(cc.z * 29.0)) - 0.5;
    float shine = clamp(0.55 + dot(tilt, vec2(-0.7, 0.7)) * 1.1, 0.0, 1.0);
    float crack = smoothstep(0.05, 0.0, cc.y - cc.x);
    float crust = smoothstep(rt * 1.1, rt * 1.0, r + 0.03 * noise(vec3(ang * 5.0, S, 0.0))) * smoothstep(rt * 0.45, rt * 0.7, r);
    float rimF = exp(-pow((r - rt * 1.02) / 0.05, 2.0)) * (0.6 + 0.4 * (noise(vec3(ang * 9.0, S, 1.0)) * 0.5 + 0.5));
    float sweep = pow(0.5 + 0.5 * sin(dot(rel, vec2(3.0, 2.0)) - TIME * 1.2 + cc.z * 3.0), 14.0) * crust;
    vec2 mo = motes(uUnit * 0.22, uUnit * 0.03, vec2(0.0), 1.4, 0.35);
    float glint = mo.x * smoothstep(rt * 1.3, rt * 0.6, r);
    float mist = smoothstep(rt * 1.35, rt * 1.0, r) * (1.0 - crust) * (0.25 + 0.15 * (noise(vec3(rel * 3.0, TIME * 0.4 + S)) * 0.5 + 0.5));
    col = mix(mix(ice1 * 0.75, ice1, shine), ice2, max(crack * 0.8, max(rimF, sweep)));
    col = mix(col, ice2, glint);
    m = max(max(crust * (0.55 + 0.25 * shine), rimF), max(glint, mist)); glow = glint + sweep * 0.5 + rimF * 0.3;
  } else if (kind == 26) {
    // slowed: thick rings sinking slowly in on it, an hourglass over it, its sand trickling
    float ph = fract(TIME * 0.25);
    float ring = exp(-pow((r - rt * (1.35 - 0.4 * ph)) / 0.05, 2.0)) * smoothstep(0.0, 0.3, ph) * (1.0 - ph);
    vec2 q = (rel - vec2(0.0, rt * 1.05)) / 0.16;
    float glass = max(stroke(q, vec2(-0.6, 0.8), vec2(0.6, 0.8), 0.12), stroke(q, vec2(-0.6, -0.8), vec2(0.6, -0.8), 0.12));
    glass = max(glass, max(stroke(q, vec2(-0.5, 0.8), vec2(0.5, -0.8), 0.1), stroke(q, vec2(0.5, 0.8), vec2(-0.5, -0.8), 0.1)));
    float sand = step(abs(q.x), 0.06) * step(-0.75, q.y) * step(q.y, 0.0) * step(0.5, fract(q.y * 4.0 + TIME * 1.5));
    m = max(ring * 0.8, max(glass, sand)); glow = m * 0.5; col = mix(c1, c2, 0.5);
  } else if (kind == 27) {
    // hasted: streaks of speed whooshing round it, a bright glint racing along them
    float st = 0.0;
    for (int k = 0; k < 3 + uZ; k++) {
      float fk = float(k), a0 = TIME * 5.0 + fk * 2.094;
      float behind = mod(a0 - ang, 6.2831853);
      float R2 = rt * (1.05 + 0.08 * fk);
      st = max(st, exp(-pow((r - R2) / 0.025, 2.0)) * exp(-behind * 2.0) * step(behind, 1.6));
    }
    m = st; glow = st; col = mix(c1, vec3(1.0), st);
  } else if (kind == 28) {
    // burning: flames licking up round its edge, embers lifting off them
    float flick = noise(vec3(ang * 4.0, r * 5.0 - TIME * 4.0, S)) * 0.5 + 0.5;
    float h = smoothstep(rt * (1.05 + 0.3 * flick), rt * 0.9, r) * smoothstep(rt * 0.65, rt * 0.9, r) * (0.5 + 0.8 * flick);
    vec3 fc = mix(vec3(0.6, 0.1, 0.02), vec3(1.0, 0.55, 0.1), smoothstep(0.2, 0.7, h));
    fc = mix(fc, vec3(1.0, 0.92, 0.6), smoothstep(0.75, 1.1, h));
    vec2 mo = motes(uUnit * 0.3, uUnit * 0.035, vec2(0.0, -1.0), 1.0, 0.4);
    float emb = mo.x * smoothstep(rt * 1.5, rt * 0.8, r);
    m = max(smoothstep(0.1, 0.5, h), emb); glow = h + emb; col = mix(fc, vec3(1.0, 0.8, 0.4), emb);
  } else if (kind == 29) {
    // bleeding: drops of red falling from it
    float drops = 0.0;
    for (int i = 0; i < 4 + uZ; i++) {
      float fi = float(i), ph = fract(TIME * 0.7 + fi * 0.25);
      vec2 p0 = vec2((hash1(fi + floor(TIME * 0.7 + fi * 0.25) * 3.0) - 0.5) * rt * 1.3, -rt * 0.3 - ph * rt * 0.8);
      vec2 q = (rel - p0) / max(rt * 0.14, 0.05);
      float d = length(vec2(q.x, q.y + 0.4 * max(q.y, 0.0))) - 0.6 + 0.3 * max(q.y, 0.0);
      drops = max(drops, smoothstep(0.1, -0.1, d) * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.75, 1.0, ph)));
    }
    m = drops; glow = 0.0; col = vec3(0.6, 0.05, 0.05);
  } else if (kind == 30) {
    // bark skin: rough bark grown over it, its ridges running round, darker in the grooves, moss in the cracks
    float grow = LAST ? 1.0 : smoothstep(0.0, 0.5, T);
    float ridge = abs(sin(ang * 20.0 + noise(vec3(rel * 6.0, S)) * 4.0 + r * 8.0));
    float band = smoothstep(rt * 1.08, rt * 1.0, r) * smoothstep(rt * (1.0 - 0.4 * grow), rt * (1.0 - 0.4 * grow) + 0.05, r);
    vec3 bark = mix(vec3(0.22, 0.15, 0.08), vec3(0.48, 0.35, 0.2), smoothstep(0.1, 0.9, ridge));
    float moss = smoothstep(0.65, 0.85, noise(vec3(rel * 9.0, S + 2.0)) * 0.5 + 0.5) * (1.0 - ridge);
    m = band * 0.9; glow = 0.0; col = mix(bark, vec3(0.35, 0.5, 0.2), moss * 0.7);
  } else if (kind == 31) {
    // aloft: lifted on the air: a soft shadow below it, wisps of wind curling round it, a feather now and then drifting
    float sh = smoothstep(rt * 0.85, rt * 0.45, length((rel + vec2(-rt * 0.12, rt * 0.3)) * vec2(1.0, 1.5))) * 0.2;
    float wis = 0.0;
    for (int k = 0; k < 3 + uZ; k++) {
      float fk = float(k), a0 = TIME * 1.4 + fk * 2.094;
      float behind = mod(a0 - ang, 6.2831853);
      float R2 = rt * (1.02 + 0.06 * sin(TIME * 2.0 + fk * 3.0) + 0.05 * behind);
      wis = max(wis, exp(-pow((r - R2) / 0.03, 2.0)) * exp(-behind * 1.4) * step(behind, 2.2));
    }
    float ph = fract(TIME * 0.35);
    vec2 fp = vec2(sin(ph * 9.0) * rt * 0.3 + rt * 0.5, rt * 0.9 - ph * rt * 1.6);
    vec2 fq = mat2(cos(ph * 6.0), -sin(ph * 6.0), sin(ph * 6.0), cos(ph * 6.0)) * (rel - fp) / max(rt * 0.12, 0.03);
    float feather = smoothstep(1.0, 0.8, length(fq * vec2(2.6, 0.9))) * smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.7, 1.0, ph));
    col = mix(vec3(0.05), vec3(0.95, 0.97, 1.0), max(wis, feather)); m = max(sh, max(wis * 0.8, feather * 0.85)); glow = wis * 0.6 + feather * 0.3;
  } else if (kind == 32) {
    // sight: an eye of light opening over it, a ring of vision sweeping round it
    vec2 e = (rel - vec2(0.0, rt * 0.72)) / max(rt * 0.28, 0.06);
    float open = LAST ? 0.9 + 0.1 * sin(TIME * 1.3) : smoothstep(0.0, 0.3, T);
    float lid = abs(e.y) - 0.45 * open * (1.0 - e.x * e.x);
    float eye = smoothstep(0.08, -0.02, lid) * step(abs(e.x), 1.0);
    float outline = smoothstep(0.08, 0.0, abs(lid)) * step(abs(e.x), 1.0);
    float iris = smoothstep(0.38, 0.3, length(e)) * eye, pupil = smoothstep(0.17, 0.12, length(e)) * eye;
    float sweep = exp(-pow((r - rt * 1.0) / 0.03, 2.0)) * pow(0.5 + 0.5 * cos(ang - TIME * 1.5), 6.0);
    col = mix(c2, c1, iris); col = mix(col, uDeep * 0.4, pupil); col = mix(col, vec3(1.0), outline * 0.6);
    m = max(max(eye * 0.85, outline), sweep); glow = outline * 0.5 + sweep + iris * 0.3;
  } else if (kind == 33) {
    // water: a sheath of water round it, ripples running round it, bubbles rising
    float wave = exp(-pow((r - rt * (1.0 + 0.03 * sin(ang * 6.0 - TIME * 3.0))) / 0.05, 2.0));
    float bub = 0.0;
    for (int i = 0; i < 6 + uZ; i++) {
      float fi = float(i), ph = fract(TIME * 0.45 + fi / 6.0);
      vec2 p0 = vec2((hash1(fi * 3.0 + floor(TIME * 0.45 + fi / 6.0)) - 0.5) * rt * 1.4 + sin(ph * 8.0 + fi) * 0.04, -rt * 0.6 + ph * rt * 1.6);
      bub = max(bub, smoothstep(0.012, 0.0, abs(length(rel - p0) - (0.025 + 0.03 * ph))) * (1.0 - smoothstep(0.85, 1.0, ph)));
    }
    vec3 wc = mix(vec3(0.25, 0.55, 0.85), vec3(0.85, 0.95, 1.0), wave);
    col = mix(wc, vec3(1.0), bub); m = max(wave * 0.75, bub); glow = wave * 0.4 + bub * 0.5;
  } else if (kind == 34) {
    // changing shape: motes of magic spiralling in on it, a swirl closing round it, a flash as it changes
    float t = LAST ? fract(TIME * 0.3) : T;
    float spiral = smoothstep(0.03, 0.0, abs(fract(ang / 6.2831853 * 3.0 + r * 2.5 - TIME * 1.2) - 0.5) * 0.2) * smoothstep(rt * 1.3, rt * 0.4, r) * (1.0 - smoothstep(0.5, 0.8, t));
    vec2 save = PX; float sr = -TIME * 2.0 / (0.3 + r); vec2 rr = PX - uOrigin;
    PX = uOrigin + vec2(cos(sr) * rr.x - sin(sr) * rr.y, sin(sr) * rr.x + cos(sr) * rr.y);
    vec2 mo = motes(uUnit * 0.25, uUnit * 0.04, vec2(0.0), 1.0, 0.45);
    PX = save;
    float flash = exp(-r * r / (0.08 * rt * rt + 0.01)) * smoothstep(0.45, 0.6, t) * (1.0 - smoothstep(0.6, 0.85, t));
    col = mix(c1, c2, spiral); col = mix(col, vec3(1.0), flash);
    m = max(max(spiral * 0.7, mo.x * smoothstep(rt * 1.3, rt * 0.3, r)), flash); glow = m;
  } else {
    // a shell of force round it: hexagons flashing as it forms, then a faint shimmer, its edge bright
    vec2 hx = hexes(rel * 4.0);
    float shellR = rt * 1.12;
    float inS = smoothstep(shellR + 0.03, shellR - 0.03, r);
    float flash = LAST ? 0.3 + 0.2 * sin(TIME * 2.0 + hx.y * 6.0) : 1.0 - smoothstep(0.1, 0.5, T);
    float lines = smoothstep(0.06, 0.0, hx.x) * inS * (0.3 + 0.7 * flash) * smoothstep(rt * 0.5, shellR, r);
    float edge = exp(-pow((r - shellR) / 0.035, 2.0));
    m = max(lines * 0.8, edge * 0.9); m = max(m, inS * 0.08); glow = lines + edge; col = mix(c1, c2, 0.5 + 0.5 * edge);
  }
  float a = clamp(m, 0.0, 1.0) * on;
  emit2(col, a, mix(c1, c2, 0.5) * clamp(glow, 0.0, 1.0) * on * 0.7);
}`;

/** A bolt shot at one creature (any kind): see its main. */
const BOLT = VOL + `
vec3 vramp(float h) {
  bool darkK = uFam == 6.0 || uFam == 7.0 || uFam == 12.0;
  return darkK ? ramp5(h * 0.9, vec3(0.02, 0.02, 0.03), mix(uCore, vec3(1.0), 0.4)) : ramp5(h, uDeep * 0.5, vec3(1.0, 1.0, 0.95));
}
// a crooked line from a to b (squares), its kinks crawling: how near this point is to it (core, glow)
vec2 zig(vec2 q, vec2 a, vec2 b, float seed, float amp, float w) {
  vec2 ab = b - a; float L = max(length(ab), 0.01); vec2 d = ab / L, nr = vec2(-d.y, d.x);
  float u = dot(q - a, d) / L, v = dot(q - a, nr);
  if (u < -0.1 || u > 1.1) return vec2(0.0);
  float uc = clamp(u, 0.0, 1.0);
  float k = floor(TIME * 14.0);
  float j = 0.0, f = 1.0;
  for (int i = 0; i < 4 + uZ; i++) { float N = 5.0 * pow(2.3, float(i)); float x = uc * N; float i0 = floor(x); float fr = fract(x);
    j += mix(hash1(i0 * 1.7 + seed + k * 3.1 + float(i) * 11.0), hash1((i0 + 1.0) * 1.7 + seed + k * 3.1 + float(i) * 11.0), fr) * 2.0 * f - f; f *= 0.5; }
  float env = sin(3.14159 * uc);
  float dd = length(vec2((u - uc) * L, v - j * amp * L * env * 0.25));
  return vec2(exp(-dd / w), exp(-dd / (w * 5.0)) * 0.7 + exp(-dd / (w * 14.0)) * 0.3);
}

// ---- a weapon attack's swing or shot (bolt kinds 5 on): steel, catching the light, sparks where it lands ----
// sparks flying out from where it lands, at 't0' (0..1 of its time)
float hitSparks(vec2 rel, float t0) {
  float t = (T - t0) / 0.3; if (t <= 0.0 || t >= 1.0) return 0.0;
  float s = 0.0;
  for (int i = 0; i < 9 + uZ; i++) {
    float fi = float(i), ang = hash1(fi * 3.1 + S) * 6.2831853, sp = 0.4 + 0.5 * hash1(fi * 7.3 + S);
    vec2 dv = vec2(cos(ang), sin(ang));
    float along = dot(rel, dv), across = abs(dot(rel, vec2(-dv.y, dv.x)));
    float head = sp * (1.0 - pow(1.0 - t, 2.0)), len = 0.12 * (1.0 - t);
    s = max(s, smoothstep(0.02, 0.0, across) * step(head - len, along) * step(along, head) * (1.0 - t));
  }
  return s;
}
void strike(int kind, vec2 j, vec2 end, float L, inout vec3 col, inout float a, inout vec3 light) {
  vec3 steel = mix(vec3(0.84, 0.87, 0.92), uEdge, 0.12), glint = vec3(1.0);
  // (a blow in reach: drawn half again a square's size, so it reads over a token)
  if (kind <= 9) j = end + (j - end) / 1.5;
  vec2 rel = j - end;
  // a dark wash under the strokes so they read on a pale floor
  float under = 0.0;
  float ease;
  if (kind == 5) {
    // a blade's swing: a crescent swept across the target from the attacker's side, its edge bright, a fading trail
    vec2 piv = end - vec2(0.55, 0.0); vec2 pr = j - piv;
    float r = length(pr), ang = atan(pr.y, pr.x);
    float t = clamp((T - 0.04) / 0.26, 0.0, 1.0); ease = 1.0 - pow(1.0 - t, 3.0);
    float a0 = 1.25, a1 = -1.25, head = mix(a0, a1, ease);
    float behind = ang - head;                            // (the trail: angles it has already swept)
    float inArc = step(0.0, behind) * step(ang, a0);
    float R = 0.78, w = 0.15 * exp(-behind * 1.3);
    float band = smoothstep(w, w * 0.3, abs(r - R)) * inArc * exp(-behind * 1.2);
    under = smoothstep(w * 2.2, w, abs(r - R)) * inArc * exp(-behind * 1.2) * 0.35;
    float edge = smoothstep(0.035, 0.0, abs(r - R - w * 0.6)) * inArc * exp(-behind * 2.0);
    float fade = 1.0 - smoothstep(0.35, 0.75, T);
    col = mix(col, steel, band * fade); a = max(a, band * 0.75 * fade);
    col = mix(col, glint, edge * fade); a = max(a, edge * fade);
    light += glint * (edge * 0.6 + band * 0.2) * fade;
  } else if (kind == 6) {
    // a thrust: a point driven in along the line, a streak behind it
    float t = clamp((T - 0.04) / 0.18, 0.0, 1.0); ease = 1.0 - pow(1.0 - t, 2.0);
    float hx = mix(end.x - 1.3, end.x + 0.1, ease), back = hx - j.x;
    float streak = smoothstep(0.05, 0.0, abs(j.y)) * step(0.0, back) * exp(-back * 2.5) * step(back, 1.2);
    float tip = exp(-dot(j - vec2(hx, 0.0), j - vec2(hx, 0.0)) / 0.006);
    under = smoothstep(0.12, 0.04, abs(j.y)) * step(0.0, back) * exp(-back * 2.5) * step(back, 1.2) * 0.3;
    float fade = 1.0 - smoothstep(0.3, 0.6, T);
    col = mix(col, steel, streak * fade); a = max(a, streak * 0.8 * fade);
    col = mix(col, glint, tip * fade); a = max(a, tip * fade); light += glint * (tip + streak * 0.3) * fade;
  } else if (kind == 7) {
    // a blunt blow: it lands with a thump, a ring of force and a puff of dust, the ground cracking under it
    float t = clamp((T - 0.15) / 0.5, 0.0, 1.0);
    float r = length(rel);
    float ring = exp(-pow((r - 0.85 * (1.0 - exp(-t * 6.0))) / (0.03 + 0.05 * t), 2.0)) * (1.0 - t) * step(0.0, T - 0.15);
    float dust = smoothstep(0.75 * (0.4 + t), 0.2, r + 0.15 * fbm3(vec3(rel * 4.0, t * 3.0 + S))) * smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.4, 1.0, t)) * 0.6;
    float ang = atan(rel.y, rel.x), sect = floor((ang + 3.14159) / 6.2831853 * 7.0);
    float aim = (sect + 0.5 + (hash1(sect + S) - 0.5) * 0.6) / 7.0 * 6.2831853 - 3.14159;
    float crack = smoothstep(0.03, 0.0, abs(atan(sin(ang - aim - jag3(r * 8.0 + sect) * 0.15), cos(ang - aim - jag3(r * 8.0 + sect) * 0.15))) * r) * step(r, 0.55 * smoothstep(0.0, 0.2, t)) * (1.0 - smoothstep(0.5, 1.0, t)) * step(0.0, T - 0.15);
    // the blow coming in: a blur from the attacker's side, just before it lands
    float come = smoothstep(0.0, 0.15, T) * (1.0 - step(0.15, T));
    float blur = exp(-dot(j - vec2(end.x - 0.6 * (1.0 - come), 0.0), j - vec2(end.x - 0.6 * (1.0 - come), 0.0)) / 0.04) * come;
    vec3 dustC = vec3(0.6, 0.55, 0.48);
    col = mix(col, dustC, dust); a = max(a, dust);
    col = mix(col, vec3(0.15, 0.12, 0.1), crack * 0.8); a = max(a, crack * 0.7);
    col = mix(col, steel, max(ring, blur) * 0.9); a = max(a, max(ring * 0.8, blur * 0.6)); light += glint * ring * 0.4;
  } else if (kind == 8) {
    // claws: three tearing strokes raked across it, one after another
    float fade = 1.0 - smoothstep(0.4, 0.8, T);
    vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * rel;            // raked on a slant
    for (int i = 0; i < 3 + uZ; i++) {
      float fi = float(i);
      float t = clamp((T - 0.04 - fi * 0.035) / 0.14, 0.0, 1.0);
      float off = (fi - 1.0) * 0.17;
      float u = (q.x + 0.55) / 1.1;                          // 0..1 along the stroke
      float curve = off + 0.08 * sin(u * 3.14159);
      float w = 0.05 * sin(clamp(u, 0.0, 1.0) * 3.14159) + 0.006;
      float on = smoothstep(w, w * 0.3, abs(q.y - curve)) * step(0.0, u) * step(u, t);
      under = max(under, smoothstep(w * 3.0, w, abs(q.y - curve)) * step(0.0, u) * step(u, t) * 0.4);
      float glow = exp(-abs(q.y - curve) / 0.06) * step(0.0, u) * step(u, t) * 0.5;
      col = mix(col, mix(steel, glint, on), max(on, glow * 0.6) * fade); a = max(a, max(on, glow * 0.5) * fade);
      light += glint * on * 0.4 * fade;
    }
  } else if (kind == 9) {
    // a bite: two rows of teeth snapping shut on it
    float t = clamp((T - 0.05) / 0.16, 0.0, 1.0); ease = t * t;
    float gap = mix(0.5, 0.02, ease);
    float fade = 1.0 - smoothstep(0.35, 0.7, T);
    float teeth = 0.0;
    for (int k = 0; k < 2 + uZ; k++) {
      float sgn = k == 0 ? 1.0 : -1.0;
      vec2 q = vec2(rel.x, rel.y * sgn);
      float jawY = gap + 0.25 * q.x * q.x;                  // each jaw a curve, its teeth pointing in
      float tooth = abs(fract(q.x * 5.0) - 0.5) * 2.0;        // zig-zag
      float edge = jawY - 0.07 * (1.0 - tooth);
      teeth = max(teeth, smoothstep(0.02, 0.0, abs(q.y - edge) - 0.016) * step(abs(q.x), 0.55));
      under = max(under, smoothstep(0.08, 0.0, abs(q.y - edge) - 0.016) * step(abs(q.x), 0.6) * 0.35);
    }
    float snap = exp(-dot(rel, rel) / 0.05) * smoothstep(0.85, 1.0, t) * (1.0 - smoothstep(0.25, 0.45, T));
    col = mix(col, glint, teeth * fade); a = max(a, teeth * fade);
    col = mix(col, glint, snap); a = max(a, snap * 0.8); light += glint * (teeth * 0.3 * fade + snap * 0.6);
  } else {
    // shots: an arrow (10), a thrown weapon tumbling (11), a crossbow bolt (12), a sling stone or bullet (13); each
    // flying from the attacker to the target; an arrow or bolt then stuck in it a moment
    float fly = kind == 10 ? 0.22 : kind == 12 ? 0.16 : kind == 13 ? 0.12 : 0.3;
    float t = clamp(T / fly, 0.0, 1.0);
    float hx = mix(0.3, end.x - (kind == 10 || kind == 12 ? 0.12 : 0.0), t);
    vec2 p = j - vec2(hx, 0.0);
    float stay = 1.0 - smoothstep(0.65, 0.9, T);
    float flying = 1.0 - step(1.0, t);
    vec3 wood = vec3(0.36, 0.25, 0.15), iron = vec3(0.22, 0.22, 0.24);
    if (kind == 10 || kind == 12) {
      bool bolt = kind == 12;
      float L = bolt ? 0.5 : 0.8, th = bolt ? 0.022 : 0.016;
      // the shaft, its head (a dark iron point ahead), its fletching (two vanes swept back at its tail)
      float shaft = smoothstep(th, th * 0.5, abs(p.y)) * step(-L, p.x) * step(p.x, 0.0);
      float hl = bolt ? 0.1 : 0.13, hw = bolt ? 0.05 : 0.045;
      float head = smoothstep(0.008, 0.0, abs(p.y) - hw * (1.0 - clamp(p.x / hl, 0.0, 1.0))) * step(0.0, p.x) * step(p.x, hl);
      float fl = bolt ? 0.12 : 0.2, fw = bolt ? 0.04 : 0.055;
      float u = (p.x + L) / fl;                            // 0 at its tail, 1 where the vanes begin
      float vane = step(0.0, u) * step(u, 1.0) * step(th * 0.5, abs(p.y)) * smoothstep(0.006, 0.0, abs(p.y) - (th + fw * clamp(1.0 - u * 0.8, 0.0, 1.0)) * smoothstep(1.0, 0.75, u));
      vec3 vaneC = bolt ? vec3(0.3, 0.28, 0.25) : mix(vec3(0.75, 0.15, 0.12), vec3(0.95, 0.92, 0.88), step(0.5, fract(u * 2.0)));
      float trail = smoothstep(0.03, 0.0, abs(j.y)) * step(j.x, hx - L) * exp(-(hx - L - j.x) * (bolt ? 1.2 : 2.5)) * flying * (bolt ? 0.8 : 0.35);
      vec3 trailC = bolt ? vec3(1.0, 0.75, 0.35) : vec3(1.0);
      col = mix(col, trailC, trail); a = max(a, trail * 0.6); light += trailC * trail * (bolt ? 0.6 : 0.1);
      float body = max(shaft, vane) * stay;
      col = mix(col, mix(wood, vaneC, vane), body); a = max(a, body);
      col = mix(col, mix(iron, vec3(0.8), smoothstep(-0.02, 0.02, p.y) * 0.3), head * stay); a = max(a, head * stay);
    } else if (kind == 13) {
      // a bullet or sling stone: a hot glowing slug, a long tracer streak behind it, a flash where it was loosed
      float slug = exp(-dot(p, p) / 0.0025) * flying;
      float streak = smoothstep(0.035, 0.0, abs(j.y)) * step(j.x, hx) * exp(-(hx - j.x) * 2.2) * flying;
      float flash = exp(-dot(j - vec2(0.3, 0.0), j - vec2(0.3, 0.0)) / 0.02) * (1.0 - smoothstep(0.0, 0.1, T));
      vec3 hot = vec3(1.0, 0.8, 0.35);
      col = mix(col, hot, max(streak * 0.8, flash)); a = max(a, max(streak * 0.7, flash));
      col = mix(col, vec3(1.0, 0.97, 0.85), slug); a = max(a, slug);
      light += hot * (streak * 0.7 + flash + slug);
    } else {
      float spin = TIME * 25.0 * flying;
      vec2 q = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p;
      float blade = smoothstep(0.012, 0.0, abs(q.y) - 0.035 * (1.0 - clamp(q.x / 0.22, 0.0, 1.0))) * step(-0.02, q.x) * step(q.x, 0.22);
      float hilt = smoothstep(0.01, 0.0, abs(q.y) - 0.02) * step(-0.14, q.x) * step(q.x, -0.02);
      float shape_ = max(blade, hilt);
      col = mix(col, mix(vec3(0.3, 0.22, 0.15), steel, blade), shape_ * stay); a = max(a, shape_ * stay);
      float blur = exp(-dot(p, p) / 0.03) * 0.35 * flying;
      col = mix(col, steel, blur * (1.0 - shape_)); a = max(a, blur * (1.0 - shape_) * 0.5);
      col = mix(col, glint, blade * stay * 0.5); light += glint * blade * 0.3 * stay;
    }
  }
  col = mix(col, vec3(0.08, 0.07, 0.07), under * (1.0 - a)); a = max(a, under);
  // sparks where it lands
  float landAt = kind == 5 ? 0.16 : kind == 6 ? 0.18 : kind == 7 ? 0.15 : kind == 8 ? 0.1 : kind == 9 ? 0.2 : kind == 10 ? 0.22 : kind == 12 ? 0.16 : kind == 13 ? 0.12 : 0.3;
  float sp = hitSparks(rel, landAt);
  col = mix(col, vec3(1.0, 0.95, 0.8), sp); a = max(a, sp); light += vec3(1.0, 0.9, 0.7) * sp * 0.6;
}
/** A bolt shot at one creature, by its kind: an orb streaking along with a churning trail and bursting where it hits
 * (most); a beam that lances out, holds and fades (rays, Disintegrate, Eldritch Blast); three darts weaving in (Magic
 * Missile); a crackling stroke of lightning. Its colours and its burst are its kind's. */
void main() {
  setup();
  int kind = int(uBolt + 0.5);
  vec2 j = jet();
  float L = uFar / max(uUnit, 1.0);
  vec2 end = vec2(L, 0.0);
  vec3 col = vec3(0.0); float a = 0.0; vec3 light = vec3(0.0);
  float arrive = kind == 2 || kind == 4 ? 0.12 : 0.36;      // when it reaches its target
  float ti = clamp((T - arrive) / (1.0 - arrive), 0.0, 1.0);
  bool fireK = uFam == 0.0, coldK = uFam == 1.0, darkK = uFam == 6.0 || uFam == 7.0 || uFam == 12.0;
  // the burst where it hits: a little churning ball, swelling and fading (after it arrives)
  if (T > arrive && kind < 5) {
    vec2 rel = j - end; float r = length(rel);
    float R1 = (kind == 3 ? 0.5 : 0.85) * (1.0 - exp(-ti * 9.0));
    float n = fbm(vec3(rel * 2.2 / max(R1, 0.2), ti * 5.0 + S)), n2 = fbm3(vec3(rel * 5.0, ti * 7.0 + S));
    float body = smoothstep(R1 * (1.0 + 0.3 * n), R1 * 0.6, r) * (1.0 - smoothstep(0.35, 0.85, ti));
    float heat = body * (0.35 + 0.9 * clamp(0.5 + n + 0.5 * n2, 0.0, 1.0)) * mix(1.15, 0.25, smoothstep(0.0, 0.7, ti));
    heat += exp(-r * r / 0.03) * (1.0 - smoothstep(0.0, 0.25, ti)) * 1.2;
    float ring = exp(-pow((r - R1 * 1.15) / 0.05, 2.0)) * (1.0 - smoothstep(0.0, 0.4, ti));
    float smoke = (fireK || darkK) ? smoothstep(R1 * 1.3, R1 * 0.5, r + 0.2 * n2) * smoothstep(0.2, 0.5, ti) * (1.0 - smoothstep(0.7, 1.0, ti)) * 0.7 : 0.0;
    vec3 bc = vramp(heat);
    float ba = clamp(smoothstep(0.05, 0.45, heat) * 1.3, 0.0, 1.0);
    vec3 smokeC = darkK ? vec3(0.03, 0.04, 0.03) : vec3(0.12, 0.1, 0.09);
    bc = mix(smokeC, bc, clamp(ba * 1.5, 0.0, 1.0)); ba = max(ba, smoke);
    col = bc; a = ba; light = vramp(heat) * smoothstep(0.4, 0.9, heat) * 0.8;
    vec3 rc = mix(vramp(1.0), vec3(1.0), 0.4);
    col = mix(col, rc, ring * 0.8); a = max(a, ring * 0.8); light += rc * ring * 0.5;
  }
  if (kind == 1) {
    // an orb streaking along, its trail churning behind it
    float u = clamp(T / arrive, 0.0, 1.0);
    float head = L * (u * u * 0.35 + u * 0.65);
    float live = 1.0 - step(1.0, u);
    vec2 hp = vec2(head, 0.0);
    float behind = head - j.x;
    float n = fbm(vec3(j.x * 1.6 - TIME * 9.0, j.y * 4.0, S)), n2 = fbm3(vec3(j.x * 4.0 - TIME * 14.0, j.y * 9.0, S + 3.0));
    float tw = 0.3 * exp(-max(behind, 0.0) * 0.5) + 0.03;
    float trail = smoothstep(tw, tw * 0.2, abs(j.y + n * 0.12 * min(behind, 1.5))) * step(0.0, behind) * exp(-max(behind, 0.0) / (coldK ? 0.8 : 1.4)) * live;
    float d = length(j - hp);
    float orb = exp(-d * d / 0.06) * live;
    float heat = trail * (0.5 + 0.8 * clamp(0.5 + n + 0.6 * n2, 0.0, 1.0)) * exp(-max(behind, 0.0) * 0.35) + orb * 1.4;
    vec3 c = vramp(heat); float ca = clamp(smoothstep(0.04, 0.4, heat) * 1.3, 0.0, 1.0);
    col = mix(col, c, ca); a = max(a, ca);
    light += vramp(heat) * smoothstep(0.35, 0.9, heat) * 0.9 + uCore * exp(-d * d / 0.25) * live * 0.4;
    // specks shed off it
    vec2 save = PX; PX = PX + vec2(TIME * uUnit * 3.0, 0.0);
    vec2 mo = motes(uUnit * 0.25, uUnit * 0.035, vec2(0.0), 0.5, 0.35);
    PX = save;
    float k = mo.x * smoothstep(1.6, 0.0, behind) * step(0.0, behind) * smoothstep(0.5, 0.1, abs(j.y)) * live;
    col = mix(col, mix(vramp(0.9), vec3(1.0), 0.5), k); a = max(a, k); light += vramp(0.9) * k * 0.5;
  } else if (kind == 2) {
    // a beam lancing out to it, holding, then thinning and gone
    float reachB = L * smoothstep(0.0, arrive, T);
    float on = smoothstep(0.0, 0.04, T) * (1.0 - smoothstep(0.55, 0.85, T));
    float thin = 1.0 - 0.7 * smoothstep(0.45, 0.85, T);
    float inB = smoothstep(-0.45, -0.05, j.x) * smoothstep(reachB + 0.1, reachB - 0.05, j.x);
    float wob = noise(vec3(j.x * 3.0 - TIME * 20.0, S, TIME * 3.0)) * 0.03;
    // strands wound round it (Eldritch Blast and its like crackle; others ripple)
    float tw1 = sin(j.x * 9.0 - TIME * 30.0) * 0.09 * thin, tw2 = sin(j.x * 9.0 - TIME * 30.0 + 3.14159) * 0.09 * thin;
    float core = exp(-pow((j.y - wob) / (0.035 * thin), 2.0));
    float glow = exp(-abs(j.y - wob) / (0.16 * thin));
    float strands = (exp(-pow((j.y - tw1) / 0.02, 2.0)) + exp(-pow((j.y - tw2) / 0.02, 2.0))) * (0.6 + 0.4 * noise(vec3(j.x * 6.0, TIME * 10.0, S)));
    float src = exp(-dot(j, j) / 0.05) * on;
    float b = inB * on;
    vec3 c = mix(uCore, mix(uEdge, vec3(1.0), 0.4), glow);
    float ca = clamp((glow * 0.6 + strands * 0.7) * b + src, 0.0, 1.0);
    col = mix(col, c, ca); a = max(a, ca);
    col = mix(col, vec3(1.0), clamp(core * b + src, 0.0, 1.0)); a = max(a, clamp(core * b, 0.0, 1.0));
    light += uCore * (glow * 0.9 + strands * 0.6) * b + vec3(1.0) * (core * b + src) * 0.8;
  } else if (kind == 3) {
    // three darts weaving in, one after another
    for (int i = 0; i < 3 + uZ; i++) {
      float fi = float(i);
      float u = clamp((T - fi * 0.06) / 0.32, 0.0, 1.0);
      if (u <= 0.0 || u >= 1.0) continue;
      float side = (fi - 1.0) * 0.9 + (hash1(S + fi) - 0.5) * 0.4;
      // where it is, and its path (an arc out to the side and back)
      float x = L * u;
      vec2 hp = vec2(x, side * sin(3.14159 * u) * min(L * 0.25, 1.5));
      float back = 0.0;
      for (int k = 0; k < 6 + uZ; k++) {
        float uk = max(u - float(k) * 0.02, 0.0);
        vec2 pk = vec2(L * uk, side * sin(3.14159 * uk) * min(L * 0.25, 1.5));
        float dk = length(j - pk);
        back = max(back, exp(-dk * dk / (0.012 + 0.004 * float(k))) * (1.0 - float(k) / 6.0));
      }
      float d = length(j - hp);
      float head = exp(-d * d / 0.008);
      vec3 c = mix(uCore, mix(uEdge, vec3(1.0), 0.6), back);
      col = mix(col, c, back * 0.9); a = max(a, back * 0.9);
      col = mix(col, vec3(1.0), head); a = max(a, head);
      light += uCore * back * 0.8 + vec3(1.0) * head * 0.6 + uCore * exp(-d * d / 0.1) * 0.3;
    }
  } else if (kind >= 5) {
    strike(kind, j, end, L, col, a, light);
  } else {
    // a stroke of lightning, crackling and flickering, forks splintering off it
    float on = smoothstep(0.0, 0.03, T) * (1.0 - smoothstep(0.5, 0.8, T));
    float reachZ = smoothstep(0.0, arrive, T);
    vec2 z = zig(j, vec2(0.0), end * reachZ, S, 0.35, 0.03);
    z = max(z, zig(j, vec2(0.0), end * reachZ, S + 9.0, 0.5, 0.018) * 0.6);
    for (int i = 0; i < 3 + uZ; i++) {
      float fi = float(i), u0 = 0.25 + 0.2 * fi;
      float tick = floor(TIME * 12.0 + fi);
      vec2 p0 = end * reachZ * u0;
      vec2 p1 = p0 + vec2(0.6, (hash1(tick + fi * 7.0 + S) - 0.5) * 1.6) * min(L * 0.25, 1.2);
      z = max(z, zig(j, p0, p1, S + fi * 5.0 + tick, 0.5, 0.015) * 0.6 * step(0.35, hash1(tick * 3.0 + fi)));
    }
    float stutter = 0.88 + 0.12 * noise(vec3(TIME * 6.0, S, 0.0));   // (a gentle waver, never a strobe)
    float core = clamp(z.x * 1.2, 0.0, 1.0) * on * stutter, glow = clamp(z.y, 0.0, 1.0) * on;
    col = mix(col, mix(uCore, uEdge, 0.6), glow * 0.7); a = max(a, glow * 0.55);
    col = mix(col, vec3(1.0), core); a = max(a, core);
    light += uCore * glow * 0.9 + mix(uEdge, vec3(1.0), 0.6) * core;
  }
  if (T > 0.92) a *= 1.0 - smoothstep(0.92, 1.0, T);
  emit2(col, a, light);
}`;

const MIST = POISON.replace('#define GLOWING 0.0', '#define GLOWING 0.9');

const PROGRAMS: Partial<Record<Style, string>> = { mist: MIST, dark: DARK, water: WATER, nature: NATURE, earth: EARTH, wind: WIND, web: WEB, swarm: SWARM, illusion: ILLUSION, portal: PORTAL, prismatic: PRISMATIC, time: TIME, fire: FIRE, cold: COLD, lightning: LIGHTNING, thunder: THUNDER, acid: ACID, poison: POISON, necrotic: NECROTIC, eldritch: ELDRITCH, radiant: RADIANT, force: FORCE, psychic: PSYCHIC, healing: HEALING, ward: WARD, arcane: ARCANE };

/**
 * Colour variants for each kind, as JB2A has them: [name, heart, edge]. The first is its own. A spell's colours can
 * be any; these are quick picks in the cast window.
 */
export const VARIANTS: Record<Style, Array<[string, string, string, number?]>> = {
  fire: [['Orange', '#ff6a1a', '#ffd04a'], ['Red', '#d8261a', '#ff8a3a'], ['Blue', '#2f6bff', '#a8e4ff'], ['Green', '#2fbf3a', '#d4ff7a'], ['Purple', '#8a3cff', '#ff9af0'], ['Black', '#3a1a2a', '#ff5a1a']],
  cold: [['Ice blue', '#8ad1f8', '#eaf8ff'], ['Deep blue', '#3a7bd8', '#cfe8ff'], ['White', '#cfdce6', '#ffffff'], ['Teal', '#3fc1c9', '#dafffb'], ['Purple', '#9a8aff', '#efe9ff']],
  lightning: [['Blue', '#3a8bff', '#e0f0ff'], ['Purple', '#9a5cff', '#f0e0ff'], ['Yellow', '#ffd23a', '#fffbe0'], ['Green', '#3aff7a', '#e0ffe8'], ['Red', '#ff3a4a', '#ffe0e0'], ['Dark', '#5a2aa8', '#c8b0ff']],
  thunder: [['Blue', '#6c7bff', '#d0d5ff'], ['Teal', '#3fc1d9', '#d8fbff'], ['Purple', '#a06cff', '#eadcff'], ['White', '#aab4c8', '#ffffff'], ['Orange', '#ff8a3a', '#ffe2c8']],
  acid: [['Green', '#7fd32a', '#e0ff8a'], ['Yellow', '#d8d22a', '#fffaa0'], ['Teal', '#2ad3a0', '#b0ffe8'], ['Orange', '#e8942a', '#ffd88a'], ['Purple', '#a03ad8', '#f0a0ff']],
  poison: [['Green', '#4caf50', '#b5e07a'], ['Yellow', '#a8a83a', '#e8e890'], ['Purple', '#7a4aa8', '#c8a8e8'], ['Brown', '#7a6a3a', '#c8b890'], ['Dark green', '#2a5a2a', '#7aa86a']],
  necrotic: [['Sickly green', '#7ad85a', '#0c1a0c'], ['Grave green', '#3aa86a', '#0e2a1a'], ['Bone', '#d8d4b8', '#141410'], ['Blood', '#c83a3a', '#1a0808'], ['Purple', '#9a5ad8', '#140a1e']],
  eldritch: [['Purple', '#6b3fa0', '#1e1230'], ['Green', '#3aa86a', '#0e2a1a'], ['Red', '#a82a3a', '#2a0a10'], ['Black', '#3a3a4a', '#08080c'], ['Blue', '#3a5aa8', '#0a1430']],
  radiant: [['Gold', '#ffd54a', '#fff6c8'], ['White', '#e8e8e0', '#ffffff'], ['Silver moon', '#b8d0ff', '#f4f8ff'], ['Rose', '#ffa8c8', '#fff0f6'], ['Sun orange', '#ffa83a', '#fff0c8']],
  force: [['Violet', '#9a7bff', '#e6deff'], ['Blue', '#4a8aff', '#dceaff'], ['Green', '#4adf8a', '#dcffe8'], ['Pink', '#ff6ad0', '#ffe0f6'], ['Gold', '#e8c04a', '#fff4d0'], ['White', '#dfe6f2', '#ffffff']],
  psychic: [['Pink', '#e055c8', '#ffc4f2'], ['Purple', '#8a3cff', '#e0c8ff'], ['Teal', '#2ac8c8', '#c8ffff'], ['Red', '#e0304a', '#ffc8d0'], ['Green', '#5ad84a', '#d8ffc8']],
  mist: [['White', '#c9d1d8', '#eef2f5'], ['Grey', '#8a9098', '#d0d4d8'], ['Blue', '#9ab8d8', '#e0ecf8'], ['Green', '#a8c8a0', '#e8f4e0'], ['Purple', '#b0a0d0', '#ece6f8']],
  dark: [['Black', '#2a1640', '#050208'], ['Purple', '#4a1a6a', '#0a0410'], ['Blue', '#1a2a5a', '#02040a'], ['Red', '#5a1a1a', '#0a0202'], ['Green', '#1a4a2a', '#020a04']],
  water: [['Blue', '#2f86d6', '#bfe6ff'], ['Teal', '#1fb0b0', '#c0fff4'], ['Deep sea', '#1a4a9a', '#8ac0f0'], ['Green', '#3a9a6a', '#c0f0d0'], ['Murky', '#5a6a4a', '#b8c0a0']],
  nature: [['Overgrowth', '#4caf3a', '#c8f08a', 0], ['Vines', '#3f9a2e', '#b8e878', 1], ['Thorns', '#3a6a2a', '#a8c878', 2], ['Flowers', '#4caf3a', '#ffb8d8', 3], ['Grass', '#5abf3a', '#d8f890', 4], ['Autumn', '#a8642a', '#f0c060', 0], ['Dark', '#2a4a2a', '#7aa860', 0], ['Frost', '#5a8a7a', '#d0f0e8', 0]],
  arcane: [['Purple', '#9a5cff', '#efe0ff'], ['Blue', '#5aa9ff', '#e6f3ff'], ['Green', '#4adf8a', '#e0ffe8'], ['White', '#c8d0e0', '#ffffff'], ['Yellow', '#ffd23a', '#fff8d8']],
  healing: [['Green', '#5fd35f', '#f4ffd0'], ['Gold', '#ffd25a', '#fffbe0'], ['Blue', '#5ab8ff', '#e0f4ff'], ['Pink', '#ff8ac8', '#fff0f8'], ['White', '#d8e8d8', '#ffffff']],
  ward: [['Gold', '#e8b83a', '#fff4d0'], ['Blue', '#4fa3ff', '#e2f1ff'], ['Green', '#3ac88a', '#d8fff0'], ['Purple', '#8a5cff', '#ece0ff'], ['Red', '#e04a4a', '#ffe0e0']],
  illusion: [['Lilac', '#b388ff', '#ffe9fb'], ['Rainbow', '#ff88c8', '#88e8ff'], ['Blue', '#88b0ff', '#e8f0ff'], ['Gold', '#e8c070', '#fff8e0'], ['Green', '#88e0a8', '#efffe8']],
  portal: [['Purple', '#7a3cff', '#e8dcff'], ['Blue', '#3a7aff', '#dce8ff'], ['Green', '#2ad86a', '#d8ffe4'], ['Orange', '#ff8a2a', '#ffe4c8'], ['Red', '#e02a3a', '#ffd8dc']],
  web: [['White', '#d9d9d2', '#ffffff'], ['Grey', '#9a9a90', '#e0e0d8'], ['Black', '#3a3a3a', '#a0a0a0'], ['Green', '#a8c890', '#e8ffd8'], ['Red', '#c86a6a', '#ffd8d8']],
  wind: [['White', '#cfe3ee', '#ffffff'], ['Dust', '#c8b48a', '#f0e6d0'], ['Blue', '#8ab8e8', '#e8f4ff'], ['Green', '#a8d8a0', '#ecffe8'], ['Grey', '#9aa4ae', '#e4e8ec']],
  earth: [['Brown', '#8a6a45', '#d8c3a0'], ['Grey stone', '#7a7a78', '#cfcfca'], ['Red rock', '#a0543a', '#e8b8a0'], ['Sand', '#c8a870', '#f0e0b8'], ['Dark', '#4a3a2a', '#a08a70']],
  swarm: [['Insects', '#3a3420', '#8a7a40'], ['Locusts', '#5a5a2a', '#b0a850'], ['Bees', '#4a3a10', '#e8b830'], ['Spiders', '#2a2a2a', '#7a7a7a'], ['Rats', '#4a3a30', '#9a8a7a']],
  prismatic: [['Rainbow', '#ff5fa2', '#7fe0ff'], ['Pastel', '#ffb8d8', '#b8f0ff'], ['Fire and ice', '#ff6a2a', '#6ab8ff'], ['Dusk', '#8a3cff', '#ff8a3a'], ['Aurora', '#3affa8', '#8a5aff']],
  time: [['Teal', '#3fc1c9', '#f3e3a1'], ['Gold', '#e8b83a', '#fff4d0'], ['Blue', '#4a7aff', '#dce8ff'], ['Silver', '#a8b0c0', '#ffffff'], ['Purple', '#8a5cff', '#ece0ff']],
};

/** Colour picks for the looks that aren't a kind of their own (marks on creatures, conjured things, weapons). */
export const MAGIC_VARIANTS: Array<[string, string, string]> = [['Arcane blue', '#4f8cff', '#d8e8ff'], ['Violet', '#8a5cff', '#ece0ff'], ['Green', '#3ac86a', '#d8ffe4'], ['Gold', '#e8b83a', '#fff4d0'], ['Red', '#e0404a', '#ffd8dc'], ['White', '#c8d0dc', '#ffffff'], ['Shadow', '#3a2a4a', '#9a8ab0']];
/** The colour picks for a spell (by its name and kind): its kind's, or (a mark, a thing it conjures) the magic ones. */
export function variantsFor(name: string, style: Style): Array<[string, string, string, number?]> {
  return markOf(name) || thingOf(name) ? MAGIC_VARIANTS : VARIANTS[style] ?? [];
}

const SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'];
/** A school's number for its sigil (by its name or its first letter, as 5e.tools writes it); -1 when not known. */
export function schoolNo(school: string | undefined): number {
  const s = String(school ?? '').trim().toLowerCase(); if (!s) return -1;
  const i = SCHOOLS.findIndex((x) => x === s || x.startsWith(s) || (s.length === 1 && x[0] === s) || (s === 'v' && x === 'evocation'));
  return i;
}

/** Which form of nature a spell takes, by its name: vines, thorns, flowers, grass, or (else) overgrowth. */
export function natureModeOf(name: string | undefined): number {
  const n = String(name ?? '').toLowerCase();
  if (/thorn|spike|bramble|briar/.test(n)) return 2;
  if (/vine|entangl|grasp|tendril|ensnar|root/.test(n)) return 1;
  if (/flower|blossom|bloom|petal|druidcraft|garden/.test(n)) return 3;
  if (/grass|meadow|field|pass without trace/.test(n)) return 4;
  return 0;
}

/** A weapon attack's swing or shot, as a bolt's kind (5 on, in this order). */
export const STRIKES: readonly Strike[] = ['slash', 'thrust', 'smash', 'claw', 'bite', 'arrow', 'thrown', 'bolt', 'bullet'];

/**
 * The thing a spell conjures, by its name: 1 spirits circling (Spirit Guardians), 2 whirling daggers (Cloud of
 * Daggers), 3 floating lights (Dancing Lights), 4 a sphere of fire (Flaming Sphere), 5 a spectral weapon (Spiritual
 * Weapon, Arcane Sword), 6 a great spectral hand (Arcane Hand); 0 its kind's own look.
 */
export function thingOf(name: string | undefined): number {
  const n = String(name ?? '').toLowerCase();
  if (/spirit guardians|guardian spirits|\bspirits\b/.test(n)) return 1;
  if (/cloud of daggers|daggers|blade (?:storm|swarm)|whirling blades/.test(n)) return 2;
  if (/dancing lights|\bwisps?\b|will-o|\blights\b/.test(n)) return 3;
  if (/flaming sphere|sphere of fire|fire sphere|\bball of fire\b/.test(n)) return 4;
  if (/spiritual weapon|arcane sword|mordenkainen'?s sword|spectral (?:weapon|blade|sword)|\bsword of\b/.test(n)) return 5;
  if (/arcane hand|bigby|interposing hand|clenched fist|forceful hand|grasping hand|\bmage hand\b|spectral hand/.test(n)) return 6;
  return 0;
}

/**
 * The mark a spell on one creature leaves, by its name: 1 a blade circling it (Magic Weapon, Shillelagh),
 * 2 a reticle (Hunter's Mark, Hex), 3 sleep, 4 a daze's stars (stunned, confused), 5 hearts (charmed), 6 dread
 * (frightened), 7 a blessing (Bless, Aid, Heroism), 8 a curse (Bane, Bestow Curse), 9 music (Bardic Inspiration),
 * 10 a shell of force (Shield, Mage Armor, Shield of Faith), 12 chains (Hold Person, grappled, restrained), 13 a
 * blow of light (Divine Smite, a smite, Sneak Attack), 14 growing or shrinking (Enlarge/Reduce); conditions: 15
 * blinded, 16 deafened, 17 exhaustion, 18 grappled, 19 incapacitated, 20 invisible, 21 paralysed, 22 petrified, 23
 * poisoned, 24 prone, 25 frozen, 26 slowed, 27 hasted, 28 burning, 29 bleeding; buffs: 30 bark skin, 31 aloft (Fly,
 * Levitate, Feather Fall), 32 sight (Darkvision, True Seeing), 33 water (Water Breathing), 34 changing shape
 * (Polymorph); 11 is a caster's flourish as they cast; 0 its kind's own look.
 */
export function markOf(name: string | undefined): number {
  const n = String(name ?? '').toLowerCase();
  if (/divine smite|\bsmite\b|sneak attack|\bstunning strike|\bsmiting\b/.test(n)) return 13;
  // (what a spell does to the one it's on, by name)
  if (/heat metal/.test(n)) return 28;
  if (/irresistible dance/.test(n)) return 9;
  if (/hideous laughter/.test(n)) return 19;
  if (/resilient sphere|mind blank|nondetection|sequester|intellect fortress|blade ward/.test(n)) return 10;
  if (/telekinesis/.test(n)) return 18;
  if (/barkskin|bark ?skin|\bwooden\b/.test(n)) return 30;
  if (/stoneskin|stone ?skin|investiture of stone/.test(n)) return 22;
  if (/\bfly\b|\bflying\b|levitat|feather fall|wind walk|airborne|\baloft\b|hover/.test(n)) return 31;
  if (/\bjump\b|longstrider|expeditious|alacrity|zephyr|\bdash\b|\bspeedy\b/.test(n)) return 27;
  if (/darkvision|see invisibility|true seeing|beast sense|clairvoyan|foresight|prescience|arcane eye|witch sight|\bsight\b/.test(n)) return 32;
  if (/water breathing|water walk|\bwet\b|\bdrenched\b|\bsoaked\b|air bubble|underwater|submerged/.test(n)) return 33;
  if (/polymorph|shapechang|animal shapes|alter self|otherworldly guise|transform|wild shape/.test(n)) return 34;
  if (/freedom of movement/.test(n)) return 7;
  if (/magic weapon|shillelagh|elemental weapon|holy weapon|divine favou?r|true strike|magic stone|weapon of|blessed weapon|spirit shroud/.test(n)) return 1;
  if (/enlarge|reduce|\bgrow(?:th)?\b|\bshrink/.test(n)) return 14;
  if (/\bgrappl|\bgrabbed\b/.test(n)) return 18;
  // (Pathfinder 2e's and Daggerheart's own conditions, each to the nearest look)
  if (/persistent damage/.test(n)) return 29;
  if (/\bimmobili[sz]ed\b/.test(n)) return 12;
  if (/\bconcealed\b|\bundetected\b|\bunnoticed\b/.test(n)) return 20;
  if (/\bdazzled\b/.test(n)) return 15;
  if (/\bcontrolled\b|\bfascinated\b/.test(n)) return 5;
  if (/\bfleeing\b/.test(n)) return 6;
  if (/\bdoomed\b/.test(n)) return 8;
  if (/\bdrained\b|\benfeebled\b|\bencumbered\b/.test(n)) return 17;
  if (/\bclumsy\b|\bstupefied\b|\boff-?guard\b|\bflat-?footed\b|\bvulnerable\b/.test(n)) return 4;
  if (/\bchains?\b|manacle|shackle|\bbind(?:ing)?\b|restrain|hold person|hold monster|\bfetter|entangled/.test(n)) return 12;
  if (/\bblind/.test(n)) return 15;
  if (/\bdeaf|\bsilenc/.test(n)) return 16;
  if (/exhaust|\bfatigu|\btired/.test(n)) return 17;
  if (/incapacitat/.test(n)) return 19;
  if (/invisib|\bunseen\b|\bhidden\b|ethereal/.test(n)) return 20;
  if (/paraly/.test(n)) return 21;
  if (/petrif|\bstone\b|flesh to stone/.test(n)) return 22;
  if (/poison|\bsicken|\bnause|\bdiseas/.test(n)) return 23;
  if (/\bprone\b|knocked down|\btripped/.test(n)) return 24;
  if (/frozen|\bfreez|\bchilled\b|\bfrostbit/.test(n)) return 25;
  if (/\bslow(?:ed)?\b/.test(n)) return 26;
  if (/\bhaste(?:d)?\b|\bquickened\b/.test(n)) return 27;
  if (/burning|on fire|\bignit|\baflame|\bscorch/.test(n)) return 28;
  if (/bleed|\bwound(?:ed)?\b|bloodied/.test(n)) return 29;
  if (/hunter'?s mark|\bhex\b|\bmarked\b|\bmark of\b|\bquarry\b/.test(n)) return 2;
  if (/\bsleep|asleep|slumber|unconscious|\bdrowsy|\bdying\b|\bstable\b|\bstabili[sz]ed\b/.test(n)) return 3;
  if (/\bstun|\bdaze|confus|befuddl|\bdizzy|surprised/.test(n)) return 4;
  if (/\bcharm|\bdominat|suggestion|\bfriends\b|enthrall|\bbeguil/.test(n)) return 5;
  if (/\bfear\b|frighten|\bterror|\bdread|\bscare/.test(n)) return 6;
  if (/\bbless(?:ed)?\b|\baid\b|heroism|guidance|\bresistance\b|beacon of hope|enhance ability|motivational|\bboon\b|inspiring/.test(n)) return 7;
  if (/\bbaned?\b|\bcurse|\bhexed\b|\bmalison/.test(n)) return 8;
  if (/bardic|inspiration|\binspired\b|song of|countercharm|\bmusic|\bmelody/.test(n)) return 9;
  if (/\bshield(?:ed)?\b|mage armou?r|shield of faith|protection from|sanctuary|warding bond|\bward\b/.test(n)) return 10;
  return 0;
}

/** How a bolt flies, by its spell's name and kind: 3 darts (Magic Missile), 2 a beam (rays, Disintegrate, Eldritch
 * Blast), 4 a stroke of lightning (lightning), else 1 an orb (Fire Bolt, Ice Knife, Chill Touch, Guiding Bolt…). */
export function boltKindOf(name: string | undefined, style: Style): number {
  const n = String(name ?? '').toLowerCase();
  if (/magic missile|scorching ray|\bdarts?\b/.test(n)) return 3;
  if (style === 'lightning') return 4;
  if (/disintegrat|eldritch blast|\bray\b|\bray of|\bbeam\b|\blance\b/.test(n)) return 2;
  return 1;
}

/** How a spell's time runs, by its name: Haste and its like forwards and fast, Slow slow and backwards, Time Stop held. */
export function tempoOf(name: string | undefined): number {
  const n = String(name ?? '').toLowerCase();
  if (/time stop|temporal stasis|stasis|hold monster|hold person/.test(n)) return 0;
  if (/\bslow(?:ing|ed)?\b|weight of years|reverse|rewind|undo|temporal shunt/.test(n)) return -0.45;
  if (/haste|expeditious|longstrider|quicken|swift|celerity/.test(n)) return 2.2;
  return 1;
}

/** Whether a kind of spell has a program of its own (else it's drawn Smooth). */
export function hasShader(style: Style): boolean { return !!PROGRAMS[style] && !!gpu(); }

// ---- the shared WebGL canvas ----

type ProgKey = Style | 'bolt' | 'mark';
/** A program still being made by the graphics driver (in the background, where it can: asked after, never waited on). */
interface Making { p: WebGLProgram; v: WebGLShader; f: WebGLShader }
/**
 * Where the looks are drawn: Combat+'s own little canvas (copied out each frame), or Atlas's own graphics context
 * (`host`), drawn straight into the textures Atlas's sprites show, with nothing copied between them.
 */
interface Gpu { gl: WebGL2RenderingContext; canvas: HTMLCanvasElement | null; host: boolean; progs: Map<ProgKey, Prog | null>; making: Map<ProgKey, Making>; par: boolean; buf: WebGLBuffer; vao: WebGLVertexArrayObject | null; fb: WebGLFramebuffer | null; pics: WebGLTexture[]; fw: number; fh: number; pictures: Map<string, WebGLTexture | null>; lost: boolean }
interface Prog { p: WebGLProgram; loc: number; u: Record<string, WebGLUniformLocation | null> }
let shared: Gpu | null | undefined;
const UNIFORMS = ['uField', 'uT', 'uP', 'uSeed', 'uRes', 'uUnit', 'uOrigin', 'uFar', 'uKind', 'uSee', 'uOn', 'uCore', 'uEdge', 'uHot', 'uDeep', 'uTempo', 'uAlong', 'uClosed', 'uSchool', 'uMode', 'uSigils', 'uSigilsOn', 'uBolt', 'uFam', 'uMark', 'uThing', 'uHandTex', 'uHandOn'];

function gpu(): Gpu | null {
  if (shared !== undefined) return shared;
  shared = null;
  try {
    if (typeof document === 'undefined') return null;
    const canvas = createEl('canvas'); canvas.width = canvas.height = 256;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true, depth: false, stencil: false });
    if (!gl) return null;
    const buf = gl.createBuffer(); if (!buf) return null;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); shared = undefined; });
    // (the driver's own threads make programs where it can: Windows took seconds over each, the map stopped meanwhile)
    const par = !!gl.getExtension('KHR_parallel_shader_compile');
    shared = { gl, canvas, host: false, progs: new Map(), making: new Map(), par, buf, vao: vaoFor(gl, buf), fb: null, pics: [], fw: 0, fh: 0, pictures: new Map(), lost: false };
  } catch { shared = null; }
  return shared;
}

/** Its one triangle's corners, read as attribute 0 (every program has `p` there). */
function vaoFor(gl: WebGL2RenderingContext, buf: WebGLBuffer): WebGLVertexArrayObject | null {
  const vao = gl.createVertexArray(); if (!vao) return null;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return vao;
}

/**
 * Atlas's own graphics context, kept for its looks: drawn into Atlas's textures directly. Every change Combat+ makes
 * to the context's settings is put back as it was (see keep), so Atlas's renderer finds them as it left them.
 */
const hosts = new WeakMap<WebGL2RenderingContext, Gpu>();
export function hostGpu(gl: WebGL2RenderingContext): Gpu | null {
  const had = hosts.get(gl); if (had) return had.lost ? null : had;
  if (typeof gl.texStorage2D !== 'function' || gl.isContextLost()) return null;
  let made: Gpu | null = null;
  keep(gl, () => {
    const buf = gl.createBuffer(); if (!buf) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const par = !!gl.getExtension('KHR_parallel_shader_compile');
    made = { gl, canvas: null, host: true, progs: new Map(), making: new Map(), par, buf, vao: vaoFor(gl, buf), fb: null, pics: [], fw: 0, fh: 0, pictures: new Map(), lost: false };
  });
  if (!made) return null;
  const g: Gpu = made;
  const cv = gl.canvas;
  try { (cv as HTMLCanvasElement).addEventListener?.('webglcontextlost', () => { g.lost = true; }); } catch { /* none */ }
  hosts.set(gl, g);
  return g;
}

/**
 * Runs `fn` on a context Combat+ shares with Atlas, and puts back everything it may change: the program, the
 * framebuffers, the triangle being drawn, the textures bound and samplers on the units it uses, the viewport, what's
 * switched on (blending, scissor, depth, stencil, culling), the clear colour, what's written, and how pictures are
 * read in. (Pixi keeps its own record of these and doesn't look again: any left changed would draw Atlas wrong.)
 */
/** The context whose state is already kept (all of a frame's looks drawn inside one `keep`). */
let keeping: WebGL2RenderingContext | null = null;
/**
 * Draws all of `fn`'s looks in Atlas's context with its state saved once and put back once (each look on its own
 * read about forty settings back from the graphics driver, and wrote them again, thirty times a second).
 */
export function keepAll(gl: WebGL2RenderingContext, fn: () => void): void {
  if (keeping === gl) { fn(); return; }
  keep(gl, () => { keeping = gl; try { fn(); } finally { keeping = null; } });
}
function keep(gl: WebGL2RenderingContext, fn: () => void): void {
  // (inside keepAll: only the plain start each look expects; the saving and putting back is done once round them all)
  if (keeping === gl) {
    for (let i = 0; i < 3; i++) gl.bindSampler(i, null);
    for (const c of [gl.BLEND, gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.CULL_FACE]) gl.disable(c);
    gl.colorMask(true, true, true, true);
    fn();
    return;
  }
  const P = (k: number): unknown => gl.getParameter(k);
  const prog = P(gl.CURRENT_PROGRAM) as WebGLProgram | null;
  const draw = P(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, read = P(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  const vao = P(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null, abuf = P(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
  const unit = P(gl.ACTIVE_TEXTURE) as number;
  const units = [0, 1, 2].map((i) => { gl.activeTexture(gl.TEXTURE0 + i); return { t: P(gl.TEXTURE_BINDING_2D) as WebGLTexture | null, s: P(gl.SAMPLER_BINDING) as WebGLSampler | null }; });
  const vp = P(gl.VIEWPORT) as Int32Array;
  const caps = [gl.BLEND, gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.CULL_FACE].map((c) => [c, gl.isEnabled(c)] as const);
  const clear = P(gl.COLOR_CLEAR_VALUE) as Float32Array, mask = P(gl.COLOR_WRITEMASK) as boolean[];
  const align = P(gl.UNPACK_ALIGNMENT) as number, flip = P(gl.UNPACK_FLIP_Y_WEBGL) as boolean, pre = P(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean;
  try {
    for (let i = 0; i < 3; i++) gl.bindSampler(i, null);
    for (const [c] of caps) gl.disable(c);
    gl.colorMask(true, true, true, true);
    fn();
  } finally {
    gl.useProgram(prog);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, abuf);
    units.forEach((u, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, u.t); gl.bindSampler(i, u.s); });
    gl.activeTexture(unit);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    for (const [c, on] of caps) { if (on) gl.enable(c); else gl.disable(c); }
    gl.clearColor(clear[0], clear[1], clear[2], clear[3]); gl.colorMask(mask[0], mask[1], mask[2], mask[3]);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, align); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre);
  }
}
/** Runs `fn` on its context: as it is (Combat+'s own), or kept as Atlas left it (Atlas's). */
const on = (g: Gpu, fn: () => void): void => { if (g.host) keep(g.gl, fn); else fn(); };

/** An offscreen target at least w×h with two pictures (its colour, the light it adds), drawn in one go. */
function target(g: Gpu, w: number, h: number): WebGLFramebuffer | null {
  const gl = g.gl;
  if (g.fb && g.fw >= w && g.fh >= h) return g.fb;
  if (g.fb) gl.deleteFramebuffer(g.fb);
  for (const t of g.pics) gl.deleteTexture(t);
  g.fw = Math.max(g.fw, w, 64); g.fh = Math.max(g.fh, h, 64);
  const fb = gl.createFramebuffer(); if (!fb) return null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  g.pics = [0, 1].map((i) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, g.fw, g.fh);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    return t;
  });
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  g.fb = ok ? fb : null;
  return g.fb;
}

/** Pictures the looks draw from (the schools' icons, the great hand's shape), on the graphics card once loaded. */
function picture(g: Gpu, src: string): WebGLTexture | null {
  const pictures = g.pictures;
  if (pictures.has(src) || typeof Image === 'undefined') return pictures.get(src) ?? null;
  pictures.set(src, null);
  const img = new Image();
  img.onload = () => on(g, () => {
    const gl = g.gl, t = gl.createTexture(); if (!t) return;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    pictures.set(src, t);
  });
  img.src = src;
  return null;
}
const sigils = (g: Gpu): WebGLTexture | null => picture(g, SIGILS_PNG);

/** Its source: a kind's own, or the bolts' or the marks'. */
function sourceOf(key: ProgKey): string | undefined { return key === 'bolt' ? BOLT : key === 'mark' ? MARK : PROGRAMS[key]; }

/** Starts making a program (nothing waits on it); null when it can't be. */
function startMaking(g: Gpu, key: ProgKey, salt = ''): Making | null {
  const src = sourceOf(key); if (!src) return null;
  const gl = g.gl;
  const v = gl.createShader(gl.VERTEX_SHADER), f = gl.createShader(gl.FRAGMENT_SHADER), p = gl.createProgram();
  if (!v || !f || !p) return null;
  gl.shaderSource(v, VERT); gl.compileShader(v);
  // (the speed test marks them, so it sees them made from scratch as the first time ever)
  const test = (window as { __sfxShaderSalt?: string }).__sfxShaderSalt ?? '';
  gl.shaderSource(f, COMMON + src + salt + test); gl.compileShader(f);
  gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
  return { p, v, f };
}

/** A made program, ready to draw with (null: it failed). */
function finish(g: Gpu, key: ProgKey, m: Making): Prog | null {
  const gl = g.gl;
  let out: Prog | null = null;
  if (gl.getProgramParameter(m.p, gl.LINK_STATUS)) {
    const u: Prog['u'] = {}; for (const n of UNIFORMS) u[n] = gl.getUniformLocation(m.p, n);
    out = { p: m.p, loc: gl.getAttribLocation(m.p, 'p'), u };
  } else {
    console.warn('Combat+ HD look:', key, gl.getShaderInfoLog(m.f) || gl.getProgramInfoLog(m.p));
    gl.deleteProgram(m.p);
  }
  gl.deleteShader(m.v); gl.deleteShader(m.f);
  return out;
}

/**
 * A kind's program: null while it's still being made in the background (its look waits, the map carries on), or if it
 * can't be. Where the driver can't make it in the background, made there and then, as before.
 */
function program(g: Gpu, key: ProgKey): Prog | null {
  if (g.progs.has(key)) return g.progs.get(key) ?? null;
  let m = g.making.get(key);
  if (!m) {
    const made = startMaking(g, key);
    if (!made) { g.progs.set(key, null); return null; }
    m = made; g.making.set(key, m);
  }
  // (0x91B1: COMPLETION_STATUS_KHR: asked without waiting)
  if (g.par && !g.gl.getProgramParameter(m.p, 0x91B1)) return null;
  g.making.delete(key);
  const out = finish(g, key, m);
  g.progs.set(key, out);
  return out;
}

/** Every program there is. */
export const SHADER_KEYS: ProgKey[] = [...(Object.keys(PROGRAMS) as Style[]), 'bolt', 'mark'];

/**
 * Starts making every HD program in the background, so a spell's look is ready when it's cast (with HD chosen). Only
 * where the driver can make them in the background: elsewhere each is made when first needed.
 */
export function warmShaders(gl?: WebGL2RenderingContext): void {
  const g = gl ? hostGpu(gl) : gpu(); if (!g || !g.par) return;
  if (warmed.has(g)) return;
  warmed.add(g);
  for (const k of SHADER_KEYS) if (!g.progs.has(k) && !g.making.has(k)) { const m = startMaking(g, k); if (m) g.making.set(k, m); else g.progs.set(k, null); }
  // then each drawn once, tiny, one at a time between frames as each is made (Windows finishes making it only when
  // it's first drawn: done now, not when a spell is cast)
  const left = new Set(SHADER_KEYS);
  const step = () => {
    for (const k of left) {
      if (!g.progs.has(k)) continue;                       // still being made
      left.delete(k);
      const pr = g.progs.get(k); if (pr) drawOnce(g, pr);
      break;                                                // one a turn
    }
    for (const k of left) if (!g.progs.has(k)) program(g, k);   // (asks after those being made)
    if (left.size) window.setTimeout(step, 120);
  };
  window.setTimeout(step, 120);
}

const warmed = new WeakSet<Gpu>();
/**
 * A program drawn once into a tiny target of the looks' kind: what Windows needs to finish making it. (Not waited on:
 * on Atlas's context a wait would hold up its frame.)
 */
function drawOnce(g: Gpu, pr: Prog): void {
  on(g, () => {
    const gl = g.gl, fb = target(g, 4, 4); if (!fb) return;
    gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 4, 4);
    gl.bindVertexArray(g.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  });
}

/** Whether a kind's HD look is ready to draw (its program made). */
export function shaderReady(key: ProgKey): boolean { const g = gpu(); return !!g && !!program(g, key); }

/** For the speed test: how long the driver takes to make each program, made one at a time and waited on (ms); each
 * marked so the browser can't use one it kept from before. */
export function timeShaders(keys: ProgKey[] = SHADER_KEYS): Record<string, number> {
  const out: Record<string, number> = {};
  const g = gpu(); if (!g) return out;
  for (const k of keys) {
    const gl = g.gl;
    const t = performance.now(); const m = startMaking(g, k, `\n// ${Math.random()}`); if (!m) continue;
    gl.getProgramParameter(m.p, gl.LINK_STATUS);
    // (and drawn once, into the same kind of target the looks draw into: Windows makes part of it only then)
    const fb = target(g, 4, 4);
    if (fb && gl.getProgramParameter(m.p, gl.LINK_STATUS)) {
      gl.useProgram(m.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 4, 4);
      gl.bindVertexArray(g.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    out[k] = performance.now() - t;
    gl.deleteProgram(m.p); gl.deleteShader(m.v); gl.deleteShader(m.f);
  }
  return out;
}

// ---- an effect's field ----

/** Its shape as numbers (see the top): `w`×`h` pixels, `k` of them a world pixel. */
export function fieldOf(geo: Geo, w: number, h: number, k: number, onCreature: boolean): { data: Uint8Array; origin: { x: number; y: number }; far: number; along: number } {
  const c = createEl('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  const inside = new Float32Array(w * h);
  if (g) {
    g.translate(w / 2, h / 2); g.scale(k, k);
    g.fillStyle = '#fff'; g.strokeStyle = '#fff';
    geo.path(g);
    if (geo.kind === 'wall') { g.lineWidth = Math.max(2 / k, geo.thick ?? 1); g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
    else if (onCreature) { g.lineWidth = Math.max(2 / k, Math.min(geo.w, geo.h) * 0.2); g.stroke(); }
    else g.fill();
    const a = g.getImageData(0, 0, w, h).data;
    for (let i = 0; i < inside.length; i++) inside[i] = (a[i * 4 + 3] ?? 0) / 255;
  }
  // how deep inside each point is, and how far outside: steps to the nearest point on the other side (two passes)
  const dist = (on: (i: number) => boolean, edgeOut: boolean): Float32Array => {
    const big = 1e6, d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = on(i) ? big : 0;
    const pass = (back: boolean) => {
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        const x = back ? w - 1 - xx : xx, y = back ? h - 1 - yy : yy, i = y * w + x; if (!d[i]) continue;
        const sx = back ? 1 : -1, sy = back ? 1 : -1;
        let m = d[i];
        const nx = x + sx, ny = y + sy;
        const at = (cx: number, cy: number, step: number) => { if (cx < 0 || cy < 0 || cx >= w || cy >= h) { if (edgeOut) m = Math.min(m, step); return; } m = Math.min(m, d[cy * w + cx] + step); };
        at(nx, y, 1); at(x, ny, 1); at(nx, ny, 1.414); at(x - sx, ny, 1.414);
        d[i] = m;
      }
    };
    pass(false); pass(true);
    return d;
  };
  const d = dist((i) => inside[i] > 0.5, true);
  const out = dist((i) => inside[i] <= 0.5, false);
  let deepest = 1; for (let i = 0; i < d.length; i++) if (d[i] > deepest) deepest = d[i];
  // where it starts (a cone's point, a line's near end, else its middle), and how far it reaches from there
  const lead = geo.kind === 'cone' || geo.kind === 'line';
  const origin = lead ? { x: w / 2 - (geo.w / 2) * k, y: h / 2 } : { x: w / 2, y: h / 2 };
  const far = Math.max(1, (lead ? geo.w : geo.kind === 'box' ? Math.hypot(geo.w, geo.h) / 2 : geo.kind === 'wall' ? (geo.thick ?? 10) / 2 : geo.reach) * k);
  // along a wall: how far along its line the nearest point of it is, as a share of its length
  let along: Float32Array | null = null, side: Float32Array | null = null, total = 0;
  if (geo.kind === 'wall' && geo.line && geo.line.length > 1) {
    const pts = geo.line.map((p) => ({ x: w / 2 + p.x * k, y: h / 2 + p.y * k }));
    const segs: { ax: number; ay: number; dx: number; dy: number; len: number; from: number }[] = [];
    for (let i = 1; i < pts.length; i++) { const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y, len = Math.hypot(dx, dy); if (len > 0) { segs.push({ ax: pts[i - 1].x, ay: pts[i - 1].y, dx, dy, len, from: total }); total += len; } }
    along = new Float32Array(w * h); side = new Float32Array(w * h);
    const half = Math.max(1, ((geo.thick ?? 10) / 2) * k);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let best = Infinity, at = 0, sd = 0;
      segs.forEach((sg, si) => {
        const raw = ((x + 0.5 - sg.ax) * sg.dx + (y + 0.5 - sg.ay) * sg.dy) / (sg.len * sg.len);
        const t = Math.max(0, Math.min(1, raw));
        const qx = sg.ax + sg.dx * t, qy = sg.ay + sg.dy * t, d = (x + 0.5 - qx) ** 2 + (y + 0.5 - qy) ** 2;
        if (d < best) {
          best = d; at = sg.from + t * sg.len;
          void si;
          sd = ((x + 0.5 - sg.ax) * sg.dy - (y + 0.5 - sg.ay) * sg.dx < 0 ? -1 : 1) * Math.sqrt(d);
        }
      });
      along[y * w + x] = total > 0 ? at / total : 0;
      // how far off its line (0 on it, 1 six half-thicknesses off): never flips, so it blends cleanly; which side is
      // kept apart (in the r channel)
      side[y * w + x] = Math.min(1, Math.abs(sd) / (half * 6)) * (sd < 0 ? -1 : 1);
    }
  }
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = ((h - 1 - y) * w + x) * 4;          // (WebGL's rows run bottom to top)
    const dx = x + 0.5 - origin.x, dy = y + 0.5 - origin.y;
    let from = Math.hypot(dx, dy) / far;
    if (geo.kind === 'wall') from = side ? Math.abs(side[i]) : 1 - Math.min(1, d[i] / Math.max(1, deepest));
    const across = along ? along[i] : geo.kind === 'line' ? 0.5 + dy / Math.max(1, geo.h * k) : geo.kind === 'cone' ? 0.5 + Math.atan2(dy, Math.max(0.001, dx)) / Math.PI : (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1;
    // (a wall: which side of its line: outside it 0.1 one way, 0.35 the other; inside it 0.65 and 0.9)
    data[o] = Math.round((side ? (inside[i] > 0.5 ? 0.65 : 0.1) + (side[i] < 0 ? 0 : 0.25) : inside[i]) * 255);
    data[o + 1] = Math.round(Math.min(1, from) * 255);
    data[o + 2] = Math.round(Math.max(0, Math.min(1, across)) * 255);
    // signed: 0.5 at its edge, up to 1 at its heart, down to 0 as far outside as it is deep
    const sd = inside[i] > 0.5 ? d[i] / deepest : -Math.min(1e5, out[i]) / deepest;
    data[o + 3] = Math.round(Math.max(0, Math.min(1, 0.5 + 0.5 * sd)) * 255);
  }
  // (WebGL's origin is at the bottom: so are these)
  return { data, origin: { x: origin.x, y: h - origin.y }, far, along: total };
}

// ---- a look ----

const KIND: Record<Geo['kind'], number> = { round: 0, box: 1, cone: 2, line: 3, wall: 4 };
/** Kinds that add light of their own (a second picture, drawn added). */
const GLOWS: ReadonlySet<Style> = new Set<Style>(['mist', 'water', 'fire', 'lightning', 'thunder', 'radiant', 'force', 'psychic', 'arcane', 'ward', 'healing', 'portal', 'prismatic', 'time', 'cold', 'illusion', 'earth', 'necrotic', 'eldritch']);
/** Most pixels across an effect's picture (it's drawn bigger on the map, smoothly: these looks have no fine lines). */
const MOST = 320;
/** Most pixels across its field (read between its pixels). */
const FIELD = 160;

/** Lasting looks being drawn now, and when each was last drawn (ms): how busy the map is. */
const drawing = new Map<object, number>();
/** How many lasting looks are being drawn (those drawn in the last second). */
function busy(now: number): number {
  let n = 0;
  for (const [k, at] of drawing) { if (now - at > 1000) drawing.delete(k); else n++; }
  return n;
}
/** Up to this many lasting looks at full speed; more, and each is drawn that much less often (so many at once, the map stays smooth). */
const FULL = 8;

/** A spell's look drawn live (see the top): `canvas` is its picture, redrawn by draw() (or Atlas's texture, drawn into). */
export class ShaderLook {
  readonly canvas: HTMLCanvasElement;
  /** It times its own burst and fade: the painter leaves its opacity and size alone. */
  readonly ownTiming = true;
  private readonly g: CanvasRenderingContext2D | null;
  private tex: WebGLTexture | null = null;
  private readonly origin: { x: number; y: number };
  private readonly far: number;
  private readonly along: number;
  /** A wall that is a ring. */
  private readonly closed: boolean;
  private readonly unit: number;
  /** The light it adds, drawn added over the map (its kinds that glow); null for those that don't. */
  readonly glow: HTMLCanvasElement | null = null;
  private readonly gg: CanvasRenderingContext2D | null = null;
  private readonly seed: number;
  private last = -1;
  private gone = false;
  /** Where it's drawn: Combat+'s own canvas, or Atlas's context (then into `into`, Atlas's own textures). */
  private readonly gp: Gpu | null;
  /** Drawn into Atlas's textures (its colour, the light it adds): a framebuffer onto each. */
  private into: (WebGLFramebuffer | null)[] | null = null;

  constructor(private readonly geo: Geo, private readonly style: Style, private readonly pal: Palette, private readonly o: ShaderOpts) {
    const W = geo.w + geo.pad * 2, H = geo.h + geo.pad * 2;
    const k = Math.min(1, MOST / Math.max(W, H, 1));
    this.canvas = createEl('canvas');
    this.canvas.width = Math.max(4, Math.round(W * k)); this.canvas.height = Math.max(4, Math.round(H * k));
    this.gp = o.gl ? hostGpu(o.gl) : gpu();
    // (drawn in Atlas's context: its picture is Atlas's texture, not this canvas, which only gives its size)
    this.g = this.gp?.host ? null : this.canvas.getContext('2d');
    this.unit = Math.max(2, o.cellPx * k);
    this.seed = (seedOf(o.seed) % 1000) / 1000;
    // its field, smaller, read between its pixels
    const kf = Math.min(1, FIELD / Math.max(W, H, 1));
    const fw = Math.max(4, Math.round(W * kf)), fh = Math.max(4, Math.round(H * kf));
    const f = fieldOf(geo, fw, fh, kf, o.onCreature);
    const toCanvas = this.canvas.width / fw;
    this.origin = { x: f.origin.x * toCanvas, y: f.origin.y * toCanvas };
    this.far = f.far * toCanvas;
    this.along = f.along * toCanvas;
    this.closed = geo.kind === 'wall' && !!geo.closed;
    if (GLOWS.has(style)) {
      this.glow = createEl('canvas'); this.glow.width = this.canvas.width; this.glow.height = this.canvas.height;
      this.gg = this.gp?.host ? null : this.glow.getContext('2d');
    }
    const gp = this.gp;
    if (gp) on(gp, () => {
      const gl = gp.gl;
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, f.data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
  }

  /** Whether it's drawn in Atlas's own context: then its textures are given it (into), not copied from its canvases. */
  get direct(): boolean { return !!this.gp?.host; }

  /**
   * Atlas's textures to draw into (drawn in Atlas's context): its colour's and, for a kind that glows, the light's.
   * Each the size of its canvas.
   */
  into_(colour: WebGLTexture, light: WebGLTexture | null): void {
    const gp = this.gp; if (!gp?.host) return;
    on(gp, () => {
      const gl = gp.gl;
      for (const fb of this.into ?? []) if (fb) gl.deleteFramebuffer(fb);
      this.into = [colour, light].map((t) => {
        if (!t) return null;
        const fb = gl.createFramebuffer(); if (!fb) return null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        if (!ok) { gl.deleteFramebuffer(fb); return null; }
        return fb;
      });
    });
  }

  /**
   * Draws it `t` seconds after it began (`reveal` is ignored: it times its own burst or sweep); false when nothing
   * changed (a lasting one is drawn 30 times a second, but flowing ones (water, fire, wind) and instant ones every frame;
   * an instant one, once over, no more).
   */
  draw(t: number, _reveal = 1): boolean {
    const gp = this.gp;
    if (this.gone || !gp || gp.lost || (!gp.host && !this.g) || (gp.host && !this.into?.[0])) return false;
    // instant ones at 60 a second for their moment; lasting ones (flowing kinds too) at 30, all on one clock, so
    // together they ask Atlas to draw again 30 times a second at most (each kept its own before, from when it was
    // cast: two out of step made 60, more made more); with a lot of them on the map, less often, down to 12
    let frame: number;
    if (this.o.instant) frame = Math.floor(t * 60);
    else {
      const now = performance.now(); drawing.set(this, now);
      const n = busy(now);
      const rate = n > FULL ? Math.max(12, 30 * FULL / n) : 30;
      frame = Math.floor(now / 1000 * rate);
    }
    if (frame === this.last) return false;
    const pr = program(gp, this.o.bolt && this.geo.kind === 'line' ? 'bolt' : (this.o.mark && this.o.onCreature) || this.o.thing ? 'mark' : this.style);
    if (!pr || !this.tex) return false;
    this.last = frame;
    const p = this.o.instant ? Math.min(1, t / Math.max(0.1, this.o.seconds)) : -1;
    let drew = false;
    on(gp, () => { drew = this.render(gp, pr, t, p); });
    if (this.o.instant && p >= 1) this.gone = true;
    return drew;
  }

  /** Its picture drawn once into the target, then into its own pictures: Atlas's textures, or its canvases. */
  private render(gp: Gpu, pr: Prog, t: number, p: number): boolean {
    const gl = gp.gl, w = this.canvas.width, h = this.canvas.height;
    // (its two pictures made first: making them binds other textures)
    const fb = target(gp, w, h); if (!fb) return false;
    gl.useProgram(pr.p);
    gl.bindVertexArray(gp.vao);
    const sg = sigils(gp);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sg);
    const hd = this.o.thing === 6 || (this.o.onCreature && this.o.mark === 18) ? picture(gp, HAND_PNG) : null;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, hd);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    const u = pr.u, c = (x: [number, number, number]) => [x[0] / 255, x[1] / 255, x[2] / 255] as const;
    gl.uniform1i(u.uField, 0); gl.uniform1f(u.uT, t); gl.uniform1f(u.uP, p); gl.uniform1f(u.uSeed, this.seed);
    gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uUnit, this.unit);
    gl.uniform2f(u.uOrigin, this.origin.x, this.origin.y); gl.uniform1f(u.uFar, this.far);
    gl.uniform1i(u.uKind, KIND[this.geo.kind]); gl.uniform1f(u.uSee, this.o.see ? 1 : 0); gl.uniform1f(u.uOn, this.o.onCreature ? 1 : 0);
    gl.uniform3f(u.uCore, ...c(this.pal.core)); gl.uniform3f(u.uEdge, ...c(this.pal.edge)); gl.uniform3f(u.uHot, ...c(this.pal.hot)); gl.uniform3f(u.uDeep, ...c(this.pal.deep));
    gl.uniform1f(u.uTempo, this.o.tempo ?? 1); gl.uniform1f(u.uAlong, Math.max(1, this.along)); gl.uniform1f(u.uClosed, this.closed ? 1 : 0);
    gl.uniform1f(u.uSchool, schoolNo(this.o.school)); gl.uniform1f(u.uMode, this.o.mode ?? 0);
    gl.uniform1f(u.uBolt, this.geo.kind === 'line' ? this.o.bolt ?? 0 : 0); gl.uniform1f(u.uFam, STYLES.indexOf(this.style)); gl.uniform1f(u.uMark, this.o.onCreature ? this.o.mark ?? 0 : 0); gl.uniform1f(u.uThing, this.o.thing ?? 0);
    gl.uniform1i(u.uSigils, 1); gl.uniform1f(u.uSigilsOn, sg ? 1 : 0);
    gl.uniform1i(u.uHandTex, 2); gl.uniform1f(u.uHandOn, hd ? 1 : 0);
    // drawn once, into its two pictures (its colour, the light it adds)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, w, h);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
    if (gp.host) {
      // Atlas's context: each copied onto Atlas's own texture, on the graphics card (turned the right way up: a
      // texture's first row is its picture's top), nothing read back
      for (const i of [0, 1]) {
        const dst = this.into?.[i]; if (!dst) continue;
        gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
        gl.blitFramebuffer(0, 0, w, h, 0, h, w, 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return true;
    }
    // its own canvas: each onto the shared canvas's bottom-left corner and from there onto its own picture
    const cv = gp.canvas!;
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    for (const [i, g] of [[0, this.g], [1, this.gg]] as const) {
      if (!g) continue;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      g.clearRect(0, 0, w, h);
      g.drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }

  /** Lets go of what it holds on the graphics card. */
  dispose(): void {
    drawing.delete(this);
    this.gone = true;
    const gp = this.gp; if (!gp || gp.lost) return;
    const gl = gp.gl;
    if (this.tex) gl.deleteTexture(this.tex);
    for (const fb of this.into ?? []) if (fb) gl.deleteFramebuffer(fb);
    this.tex = null; this.into = null;
  }
}
