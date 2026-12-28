// Combat+ for Atlas VTT (formerly Spell Effects for AtlasVTT): spell effects, areas and D&D 5e rolls on Atlas VTT maps.
// Cast from the command palette or the ribbon: pick a spell (your spell list says its area), pick its animation
// (JB2A or your own files; or one the add-on draws), click the caster / aim / click where it lands. It plays on
// your map and on the player window (the TV) at the right place and size; lasting ones stay until you end them.
import { Component, FuzzySuggestModal, MarkdownRenderer, Plugin, Modal, Menu, Notice, PluginSettingTab, Setting, setIcon, TFile, MarkdownView, parseYaml, type App, type TextComponent, type WorkspaceLeaf, type SettingDefinitionItem } from 'obsidian';
import { BaseReader, basesReady } from './bases';
import CHANGES from './changelog.json';
import { jb2aFiles, fetchJb2a, fetchAll } from './jb2a';
import { blfxFiles, fetchBlfx, blfxMissing, writeBlfxCredit, blfxSpell, blfxAttack } from './blfx';
import { measureArt, hasReach, type Trim } from './trim';
import { kitOf, PixiPainter, forgetBlobs, type AimLook } from './pixi';
import { lookThumb, strikeOf, styleOf, paletteOf as lookPalette, thumbGeo, OBSCURES } from './looks';
import { markOf, variantsFor, hasShader, ShaderLook, tempoOf, natureModeOf, thingOf, boltKindOf } from './shader';
import { AURAS } from './pixel';
import { pixelThumb } from './pixel';
import { areaOf as atlasAreaOf, wallMore, areaKey, effectFromArea, lookOf, areaCarries, atlasLightOf, toolShapeOf, AREA_LOOKS, LOOK_NAMES, LOOK_COLOURS, type AreaShape, type AreaLook } from './measures';
import { moreOf, countAt, hasMore, terrainCost, pactForms, olderForms, summonPlan, summonsUpcast, type More, type Summons } from './more';
import { hasDrawn, KINDS, FORMS, TIMES, SIGILS, THINGS, MARKS, BOLTS, type DrawnChoice } from './drawn';
import { burstFor, fiveEFile } from './fives';
import { attackFile, MELEE_DEFAULTS, MELEE_NAMES, RANGED_DEFAULTS, RANGED_NAMES } from './attacks';
import { paletteOf } from './elements';
import { rollSpecOf, setWords, statsOf, rollAgainst, withThrower, type Thrower, addExtra, type RollSpec, type CastRoll, type Edge, type Stats, type Ability, setRuleSystem, ruleSystemNow } from './rolls';
import { condValue, PF_SAVE_LABEL, type PfSave } from './pf2e';
import { IN_SPELL_ID, IN_SPELL, ROUND_SECS, idsOf, upFor, timeOf, secondsOf, spellConditions, type ConditionDef } from './conditions';
import { call, field, playersViewOf, type AtlasAssets, type Tab, type AtlasView, type AtlasViewport, type AtlasState, type CanvasNode, type PlayersView, type Measurement, type InitiativeEntryLike, opsOf } from './atlas';
import { FolderSuggest, BaseSuggest } from './suggest';
import { SpellNames, StatblockLinker, abilityLinksOf, type SpellLink } from './statblocks';
import { areaOf, abilityEntry, targetOf, fallbackArea, describe, rangeOf, teleportOf, walkOf, thenOf, toGame, type Walk, setRules, unitLabel, square, squares, fromFeet, type GameUnitType, type Area, type Shape, type SpellEntry, type WallBlocks } from './areas';
import { indexFiles, indexFile, matchesFor, defaultFor, hintsOf, coloursOf, search, nearestLength, type EffectFile } from './library';
import { isStored, storedFrom, writeDefaults, clearDefaults, baseFile, noteName, unitFactor, unitNow, type StoredSpell } from './storage';
import { looksLikeItem, looksLikeSpell, looksLikeStatblock, spellFromNote } from './notes';
import { loadSrd, splitNote, type SrdEdition } from './srd';
import { lightOf, placedLights, adoptLook, lightKey, LIGHT_COLOUR, type EffectLight } from './lights';

import { boxOf, tilted, inTiltedCone, wallThickness, dirTo, hitEffect, MOTIONS, MOTION_SPEEDS, motionOf, motionKey, snapCorner, placeOf, pxPerFoot, attachTo, detach, wallPieces, wallPoints, ringPoints, pathLength, within, controlsOf, stepSize, dragHandle, aims, CONE_ANGLE, coneLocal, type Box, type Effect, type Point, type Scale, type TokenAt, type HexGrid } from './geometry';
import { Painter, artInfo, instantMs, FADE_MS, paintHandles, drawnSample, moving, type Surface, type World, type Mapping } from './overlay';

const ATLAS_VIEW = 'atlas-vtt';
const PLAYER_VIEW = 'atlas-vtt-local-player';
const PLAYER_CANVAS = 'atlas-player-canvas';

/** `p`, or the nearest point to it no further than `reach` from `c`. */
/** How many of the spells cast last are kept (✨'s menu, the cast window). */
const RECENT = 5;
const uid = () => 'fx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** A preset, from versions before 1.4: made into a saved spell (a note of its own) when the add-on loads. */
export interface Preset { id: string; name: string; of: string; area: Area; file?: string; colour: string; colour2?: string; alpha?: number; attach?: boolean; light?: EffectLight | null }
/** What a spell's text gives for the choices that newer versions of Combat+ read better. */
interface ReadNow { more: More; conditions: string[]; teleport: number; light: EffectLight | null; look: string }
/** A stable text of a value, to compare (keys in order). */
function stable(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : x) ?? 'undefined';
}
/**
 * A spell's remembered choices, leaving out those the DM never changed from what its text gave: those are read from
 * its text again, so a newer Combat+'s reading reaches them. Remembered by 1.15.2 or older (what its text gave then
 * isn't known): what those didn't read yet is added (the creatures it summons, those it brings along).
 */
function settled(r: Remembered, now: ReadNow): Remembered {
  const out: Remembered = { ...r };
  if (r.read) {
    if (out.more !== undefined && stable(out.more) === stable(r.read.more)) delete out.more;
    if (out.conditions !== undefined && stable(out.conditions) === stable(r.read.conditions)) delete out.conditions;
    if (out.teleport !== undefined && out.teleport === r.read.teleport) delete out.teleport;
    if (out.light !== undefined && stable(out.light) === stable(r.read.light)) delete out.light;
    if (out.look !== undefined && out.look === r.read.look) delete out.look;
    return out;
  }
  if (out.more) {
    const m: More = { ...out.more };
    if (now.more.summons) m.summons = m.summons ? { ...now.more.summons, ...m.summons } : now.more.summons;
    if (now.more.along && m.along === undefined) { m.along = now.more.along; if (now.more.alongWithin) m.alongWithin = now.more.alongWithin; }
    out.more = m;
  }
  return out;
}

interface Remembered { /** What its text gave when this was kept: a choice still the same is read from its text again (a newer Combat+ reads more). Missing: kept by 1.15.2 or older. */ read?: ReadNow; /** Its rolls as set in its window (null: none; missing: from its text). */ roll?: RollSpec | null; /** Combat+'s own look as chosen. */ drawn?: DrawnChoice; /** The animation packs in use (in order) when it was cast: a pack's animation picked again after they change. */ styleWas?: string; /** An ability given its button by hand (its text names nothing the add-on reads): its shape and size are these. */ own?: boolean; /** How it moves its creature (null: it doesn't), when changed from its text's. */ walk?: Walk | null; more?: More; motion?: string; atlas?: AtlasChoices; look?: string; teleport?: number; conditions?: string[]; range?: number; unit?: string; angle?: number; target?: 'on' | 'bolt'; self?: boolean; colour2?: string; alpha?: number; file?: string; colour?: string; shape?: Shape; size?: number; width?: number; from?: 'caster' | 'point'; lasting?: boolean; sticks?: boolean; light?: EffectLight | null; ring?: number; round?: boolean; blocks?: WallBlocks }
interface Settings {
  folders: string;                 // vault folders with effect files, comma-separated; '' = any folder named like JB2A or "Spell Effects"
  remember: Record<string, Remembered>;
  /** Casters whose Find Familiar offers Pact of the Chain's forms, or doesn't, as last ticked (by token name). */
  pactChain: Record<string, boolean>;
  /** Buttons taken away by hand (right-click: Take its button away): 'spell:<name>' or 'ability:<name>', any case. */
  noButton: string[];
  /** Saved abilities (not spells), by name: how every statblock's Fire Breath looks. Their shape and size come from each statblock's own text. */
  abilities: Record<string, Remembered>;
  lasting: Effect[];               // lasting effects, kept between sessions
  snap: boolean;
  /** Where a sphere or cube cast at a point lands when snapping: by its size (an odd number of squares across: a square's middle; even: a grid corner), always a grid corner, or always a square's middle. */
  snapTo: 'auto' | 'corner' | 'centre';
  /** Your statblocks' own words, read as the English ones: one pair a line, "yours = English". */
  words: string;
  storage: string;                 // the folder for new spell notes (effects of your own)
  bases: string[];                 // .base files whose notes are spells
  presets: Preset[];               // older versions' presets, not made into saved spells yet
  showAim: boolean;                // the players see where a spell is aimed, before it is cast
  aimLook: AimLook;                // how: its outline, filled in, or its animation
  aimWho: 'all' | 'players';       // whose: every spell's, or only those cast by a player's character
  aimRange: boolean;               // the spell's range round its caster too (its dashed ring)
  /** How Combat+'s own drawn looks are drawn: smooth and glowing, or chunky pixels with pixel sprites. */
  drawnStyle: 'smooth' | 'pixel' | 'hd';
  /** With animation packs: a spell none of them has an animation for, drawn by Combat+ ('drawn', in drawnStyle) or shown as Atlas's own area alone ('atlas'). */
  restLook: 'drawn' | 'atlas';
  /** Pixels to a grid square, in the Pixel style. */
  pixelsPerSquare: number;
  jb2aFolder: string;              // where JB2A animations are downloaded to
  jb2aOffer: boolean;              // offer every JB2A animation (downloaded when first used)
  /** Combat+'s own drawn animations only: JB2A's (in the vault or offered) left out. */
  noJb2a: boolean;
  /** Offer Boss Loot's free BLFX animations too (fetched when first used). */
  blfxOffer: boolean;
  /** Where BLFX animations are downloaded to. */
  blfxFolder: string;
  /** The animation packs in the order they're tried: a spell or attack gets the first one's that has one that fits. */
  packOrder: ('jb2a' | 'blfx')[];
  orphanLights: { map: string; id: string; wall?: boolean }[];   // lights of ended effects on maps that weren't open: removed when they are
  noteSpells: boolean;             // offer the vault's spell notes (notes whose properties say they are spells)
  artTrim: Record<string, Trim | 0>;   // where each animation's picture is in its frame (0: looked, nothing to trim)
  coneAngle: number;               // a cone's angle when a spell doesn't say; 0: the game system's, from Atlas
  /** Roll attacks, saves and damage when a spell is cast (D&D 5e), shown on its card. */
  rolling: boolean;
  /** The SRD's spells built in (spells with no note of yours), from this edition; and where its notes are written. */
  srdSpells: boolean; srdEdition: SrdEdition; srdFolder: string;
  /** Who it rolls for: everyone, or only creatures that aren't player characters (players roll their own). */
  rollWho: 'all' | 'npcs';
  /** A card closes itself a few seconds after its damage is applied (while the pointer's off it). */
  autoClose: boolean;
  /** Post each roll's results to Atlas's table log, when a table is running. */
  rollPost: boolean;
  /** Combat+'s rolls thrown with Atlas's own dice (its 3D dice and dice log), where the map has them. */
  atlasDice: boolean;
  /** The newest version whose changes you've seen (what's new shows once after each update); show them after an update. */
  seenVersion: string;
  whatsNew: boolean;
  /** Legendary Resistance used, by map and token ("map|token"): reset by hand on the card. */
  legendary: Record<string, number>;
  /** Choices a statblock doesn't say, asked for once: "<note>|Elemental Affinity" → "fire". */
  chosen?: Record<string, string>;
  /** The name of the Atlas resource that holds temporary hit points (a bar, once it's added in Atlas). */
  tempResource: string;
  /** Play animations (off: spells are their areas only, rolls and all else the same). */
  animations: boolean;
  /** Spells drawn over the tokens: none (all under them), the instant ones and bolts, or all. */
  above: 'none' | 'instant' | 'all';
  markCreatures: boolean;          // "In a spell" and a spell's conditions on the creatures inside it
  /** Combat+ (HD): an aura on each token for each of its conditions (Charmed, Restrained, Burning…). */
  conditionAuras: boolean;
  /** Emanations drawn and counted square, along the grid (as the 2024 rules on a grid), not round. */
  squareEmanations: boolean;
  /** Spheres and emanations: round (off), along the grid as the map counts diagonals, or the squares whose middles lie in their true circle (measured straight, as Foundry counts). Missing: from `squareEmanations`. */
  gridAreas?: 'off' | 'map' | 'euclid';
  showRounds: boolean;             // how long each lasting spell has been up, by Atlas's initiative, beside it
  /** Every spell's and ability's area goes through walls (each one's own choice aside). */
  throughWalls: boolean;
  atlasAreas: boolean;             // each spell one of Atlas's own areas too (Atlas 0.15 on)
  /** Atlas Online view: only what online players see (Atlas's own areas, lights, conditions, tokens); no animations or drawn shapes. */
  online: boolean;
  /** Plain attacks animated (a sword's swing, an arrow), from the attacker to the target; and the defaults when no weapon's named. */
  attackAnims: boolean; attackMelee: string; attackRanged: string;
  areas: Record<string, { map: string; effect: string; mine: boolean; piece?: number }>; // those areas (by their Atlas id), to take away with their spells
  /** A game system of your own (Atlas's preset id): whose rules it plays by ('pf2e', 'daggerheart', 'other'); none: found from its conditions. */
  systemRules: Record<string, string>;
  roundSecs: Record<string, number>; // a round's length in seconds you set, for each game system (Atlas's preset id); 0: rounds only; none: the system's own
  marks: Mark[];                   // the conditions the add-on put on creatures (and takes off again)
  /** What spells have put in Atlas beside areas and lights (difficult terrain, summoned tokens): taken away when their spell ends. */
  made: { map: string; effect: string; kind: 'terrain' | 'token'; id: string }[];
  caught: Caught[];                // creatures hit by instant spells, shown till you close their card
  recent: Pending[];               // the spells cast last, newest first
}
/** A condition the add-on keeps on a creature for a spell: `on` (put on by it), `off` (you took it off while the creature was still inside), `theirs` (it had it already). */
interface Mark { map: string; from: string; token: string; cond: string; state: 'on' | 'off' | 'theirs' }
/** Creatures hit by an instant spell (Fireball): a card of them, till you close it. */
interface Caught {
  id: string; map: string; name: string; tokens: { id: string; name: string }[];
  /** Its rolls against each one (rolling on), and what made them, to roll again. */
  roll?: CastRoll; spec?: RollSpec; by?: string; level?: number | null; edge?: Edge; slot?: number;
  /** (Pathfinder 2e) a Strike's place in its turn: 0 the first, 1 the second, 2 the third (the multiple attack penalty). */
  attackNo?: number;
  /** (Pathfinder 2e) its next Strike this turn was rolled, on a card of its own. */
  followed?: boolean;
  /** The attacker's extra damage on a hit (Sneak Attack), offered as buttons; and those already added. */
  extras?: { name: string; dice: string; type?: string }[]; added?: string[];
  /** A roll from Atlas's dice (a player's), its total applied by hand to creatures picked: damage, or healing. */
  manual?: { total: number; heal?: boolean; temp?: boolean };
  /** A push or pull that waits on its saves: where from, how far, and where each it moved stood before (to put back). */
  push?: { from: Point; dist: number; r: number; at?: Record<string, Point> };
}
/** A card's row in words: its roll and what came of it ("17+5 = 22 vs AC 15: hit, 14"). */
function rowText(r: import('./rolls').RollRow, withDamage = true): string {
  const OUT: Record<string, string> = r.hp
    // (Daggerheart: a success or failure, a critical; damage as Hit Points marked)
    ? { crit: 'critical success', hit: 'success', miss: 'failure', failed: 'failure', saved: 'success', critSaved: 'critical success', damage: '', heal: '', unknown: '?' }
    : r.degree !== undefined
    // (Pathfinder 2e's four degrees)
    ? { crit: 'critical hit', hit: 'hit', miss: 'miss', fumble: 'critical miss', critFailed: 'critical failure', failed: 'failure', saved: 'success', critSaved: 'critical success', unknown: '?' }
    : { crit: 'crit!', hit: 'hit', miss: 'miss', fumble: 'natural 1, miss', failed: 'failed', saved: 'saved', critSaved: 'critical success', critFailed: 'critical failure', damage: '', heal: '', unknown: '?' };
  const dice = r.d20 ? `${r.d20.length > 1 ? `[${r.d20.join(', ')}] ` : ''}${r.kept}${r.bonus !== undefined ? `${r.bonus >= 0 ? '+' : ''}${r.bonus} = ${(r.kept ?? 0) + r.bonus}` : ''}${r.against !== undefined ? ` vs ${r.vs ?? (r.outcome === 'failed' || r.outcome === 'saved' || r.outcome === 'critFailed' || r.outcome === 'critSaved' ? 'DC' : 'AC')} ${r.against}` : ''}` : '';
  const out = OUT[r.outcome] ?? '';
  return [dice, out].filter(Boolean).join(': ') + (withDamage ? `${dice || out ? ', ' : ''}${r.hp ? (r.outcome === 'heal' ? `clears ${r.damage} HP` : `marks ${r.damage} HP`) : r.outcome === 'heal' ? `heals ${r.damage}` : `${r.damage} damage`}${r.why ? ` (${r.why})` : ''}` : '');
}

/**
 * How many squares across a token is. Atlas's size is a multiplier, not squares: Medium 1, Large 1.5, Huge 2,
 * Gargantuan 2.5, and a token covers 2 × size − 1 squares (Large 2, Huge 3, Gargantuan 4; Tiny and Small less than 1).
 */
export function cellsAcross(size: unknown): number {
  const s = typeof size === 'number' && size > 0 ? size : 1;
  return Math.max(0.5, 2 * s - 1);
}

/**
 * The centres of the squares a token covers (Atlas's way: each square whose centre is inside it; one placed where
 * squares meet, the square its centre is in).
 */
export function cellsUnder(k: { x: number; y: number; r: number }, cell: number, off: Point): Point[] {
  const centre = (p: Point): Point => ({ x: off.x + (Math.floor((p.x - off.x) / cell) + 0.5) * cell, y: off.y + (Math.floor((p.y - off.y) / cell) + 0.5) * cell });
  const reach = k.r, tol = cell * 0.01, step = cell / 2, span = Math.ceil(reach / step) + 1;
  const found = new Map<string, Point>();
  for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) {
    const c = centre({ x: k.x + i * step, y: k.y + j * step }), key = `${Math.round(c.x * 8)},${Math.round(c.y * 8)}`;
    if (found.has(key)) continue;
    if (Math.abs(c.x - k.x) < reach - tol && Math.abs(c.y - k.y) < reach - tol) found.set(key, c);
  }
  return found.size ? [...found.values()] : [centre(k)];
}

/** A target that's a combatant of the initiative tracker with no token: `init:` and its entry's id. */
const INIT = 'init:';

/** A press on a Multiattack's attack buttons (not on the map under them). */
const onAlts = (e: Event): boolean => !!(e.target as Element | null)?.closest?.('.sfx-alts');

/** The parts of Atlas's store the add-on draws from (and anything about levels: what's shown changes with them). */
const STORE_KEYS = ['objects', 'selectedIds', 'grid', 'isDMScreenOpen', 'isPlayerView', 'measureTool', 'measurePopover', 'lightPopover', 'activeTool', 'selectionMode', 'mapPath', 'currentCollectionId', 'initiative'];
/** Whether a change to Atlas's store touches what the add-on draws from (no earlier state to compare: it may). */
export function storeMatters(now: unknown, before: unknown): boolean {
  if (!now || !before || typeof now !== 'object' || typeof before !== 'object') return true;
  const a = now as Record<string, unknown>, b = before as Record<string, unknown>;
  for (const k of STORE_KEYS) if (a[k] !== b[k]) return true;
  for (const k in a) if (/level/i.test(k) && typeof a[k] !== 'function' && a[k] !== b[k]) return true;
  return false;
}

/** A canvas, whichever window it's in (a popped-out one's too). */
const isCanvas = (c: unknown): c is HTMLCanvasElement => !!c && typeof (c as Node).instanceOf === 'function' && (c as Node).instanceOf(HTMLCanvasElement);

/** Game systems with their own spells and rules: the D&D SRD's aren't offered on their maps. */
const NOT_DND = new Set(['builtin:pathfinder2e', 'builtin:daggerheart']);
const DEFAULTS: Settings = { folders: '', online: false, attackAnims: false, attackMelee: 'slash', attackRanged: 'arrow', autoClose: true, srdSpells: false, srdEdition: '2024', srdFolder: 'Combat+ SRD', rolling: false, rollWho: 'all', rollPost: false, atlasDice: true, seenVersion: '', whatsNew: true, above: 'none', legendary: {}, tempResource: 'Temp HP', animations: true, made: [], remember: {}, pactChain: {}, abilities: {}, noButton: [], lasting: [], snap: true, snapTo: 'auto', words: '', storage: 'Spell Storage', bases: [], presets: [], jb2aFolder: 'JB2A_DnD5e', jb2aOffer: true, noJb2a: false, blfxOffer: true, blfxFolder: 'BLFX', packOrder: ['jb2a', 'blfx'], noteSpells: true, orphanLights: [], coneAngle: 0, artTrim: {}, showAim: false, aimLook: 'outline', aimWho: 'all', aimRange: false, drawnStyle: 'hd', restLook: 'drawn', pixelsPerSquare: 8, markCreatures: true, conditionAuras: true, squareEmanations: false, showRounds: true, atlasAreas: true, throughWalls: false, areas: {}, roundSecs: {}, systemRules: {}, marks: [], caught: [], recent: [] };

/** A spell to pick in the cast window: a saved one, or a spell note (from a Base or found in the vault). */
export interface Choice { key: string; name: string; source: 'stored' | 'note'; entry?: SpellEntry; stored?: StoredSpell; notePath?: string; /** A creature's ability from a statblock (Fire Breath), not a spell. */ ability?: boolean; /** Whose ability it is (its creature's name). */ owner?: string; /** A built-in SRD spell (no note of its own). */ srd?: boolean }


/** What is being cast: the area and look, before it is placed. */
/**
 * Which of a Multiattack's attacks this one is: the one chosen (Tab), else by distance: in reach of a melee one,
 * that; beyond it, a ranged one that reaches (else any ranged one); else the first.
 */
/** Names in order, as localeCompare puts them but faster (thousands of creatures' abilities are sorted). */
const byName = new Intl.Collator();
/** When a note last changed (unknown: read it again). */
function changedAt(f: TFile): number | undefined { const st = (f as { stat?: { mtime?: number } }).stat; return typeof st?.mtime === 'number' ? st.mtime : undefined; }
function pickOpt(s: Step, feet: number | undefined, choice: number | null): StepOpt {
  const all = s.alts?.length ? s.alts : [s];
  if (choice !== null) return all[choice % all.length];
  if (all.length === 1 || feet === undefined) return all[0];
  const ranged = (o: StepOpt) => !!o.roll.ranged || (o.roll.short !== undefined && o.roll.reach === undefined);
  const melee = all.filter((o) => !ranged(o));
  if (melee.some((o) => feet <= (o.roll.reach ?? 5) + 0.01)) return melee.find((o) => feet <= (o.roll.reach ?? 5) + 0.01)!;
  const far = all.filter(ranged);
  return far.find((o) => feet <= (o.roll.long ?? o.roll.short ?? Infinity) + 0.01) ?? far[0] ?? all[0];
}
/** One attack of a Multiattack: its name, roll and animation; `alts`, the attacks it may be instead (itself first). */
interface StepOpt { name: string; roll: RollSpec; file?: string }
interface Step extends StepOpt { alts?: StepOpt[] }
interface Pending { name: string; key: string; area: Area; /** (Pathfinder 2e) a Strike's attack this turn: 1 the second, 2 the third. */ attackNo?: number; /** Combat+'s own look as chosen in its cast window. */ drawn?: DrawnChoice; /** Its animation on each creature it stays on (Area.sticks). */ stickFile?: string; /** A creature's ability that moves it ("moves up to half its Speed, and it makes one Rend attack"): how far, and what it does after. */ walk?: Walk; file?: string; colour: string; colour2?: string; /** How its drawn shape moves while it lasts. */ motion?: string; /** What it rolls, from its text. */ roll?: RollSpec; /** A plain attack: rolled at each creature clicked, with nothing drawn. */ plain?: boolean; /** A Multiattack: the attacks it makes, one for each creature clicked, in turn. */ sequence?: Step[]; /** What else it does (pushes, how many, a chain, a thing it makes, difficult terrain). */ more?: More; alpha?: number; attach?: boolean; light?: EffectLight; /** How far from its caster it can be cast (feet, from the edge of their space). */ range?: number; /** The conditions it gives the creatures inside it (names). */ conditions?: string[]; /** It teleports its caster up to this far (game units). */ teleport?: number; /** Atlas's look for its area (fire, frost…); '' or missing: none. */ look?: string; /** Its Atlas area's choices (Atlas 0.15 on). */ atlas?: AtlasChoices }
/** A spell's Atlas area, as chosen in the cast window: how it's drawn, its light, walls, players, how it's placed. */
interface AtlasChoices { draw?: 'area' | 'animation'; areaLight?: 'atlas' | 'none'; throughWalls?: boolean; hidden?: boolean; tool?: boolean }
/** A spell's remembered choices in the game's units now (remembered in another game system's: the same squares). */
function inUnitsNow(r: Remembered | undefined): Remembered | undefined {
  if (!r) return r;
  const k = unitFactor(r.unit); if (k === 1) return r;
  const sc = (v: number | undefined) => (v === undefined ? v : Math.round(v * k * 100) / 100);
  const light = r.light ? { ...r.light, bright: sc(r.light.bright) ?? 0, dim: sc(r.light.dim) ?? 0 } : r.light;
  return { ...r, size: sc(r.size), width: sc(r.width), ring: sc(r.ring), light, ...(r.teleport ? { teleport: sc(r.teleport) } : {}), ...(r.more ? { more: { ...r.more, ...(r.more.push ? { push: sc(Math.abs(r.more.push))! * Math.sign(r.more.push) } : {}), ...(r.more.chainRange ? { chainRange: sc(r.more.chainRange)! } : {}), ...(r.more.alongWithin ? { alongWithin: sc(r.more.alongWithin)! } : {}) } } : {}), unit: unitNow() };
}
/** The conditions part of an effect made from a pending spell. */
const condsOf = (p: Pending): Partial<Effect> => {
  const a = p.atlas ?? {};
  return { ...(p.drawn ? { drawn: { ...p.drawn } } : {}), ...(p.roll ? { roll: p.roll } : {}), ...(p.more?.push ? { push: p.more.push } : {}), ...(p.more?.terrain ? { terrain: p.more.terrain, ...(p.more.terrainAir ? { terrainAir: true } : {}) } : {}), ...(p.motion ? { motion: p.motion } : {}), ...(p.conditions?.length ? { conditions: [...p.conditions] } : {}), ...(p.look ? { look: p.look } : {}), ...(a.draw ? { draw: a.draw } : {}), ...(a.areaLight ? { areaLight: a.areaLight } : {}), ...(a.throughWalls ? { throughWalls: true } : {}), ...(a.hidden ? { hidden: true } : {}) };
};

/** What casting a spell from a statblock's menu does, in a few words (`who`: its caster, when known). */
function castWord(p: Pending, who: string | null): string {
  const a = p.area;
  const aims = a.shape === 'cone' || a.shape === 'line' || (a.shape === 'cube' && a.from === 'caster');
  if (a.shape === 'wall') return 'Draw it on the map';
  if (a.target === 'bolt') return who ? 'Click a target on the map' : 'Click the caster, then a target';
  if (a.target) return a.self ? (who ? `Cast on ${who}` : 'Click the caster on the map') : 'Click a token on the map';
  if (a.from === 'caster') return aims ? (who ? 'Aim it on the map' : 'Click the caster, then aim') : who ? `Cast on ${who}` : 'Click the caster on the map';
  return 'Click where it goes on the map';
}

export default class AtlasSpellEffects extends Plugin {
  settings: Settings = { ...DEFAULTS };
  /** Waits before looking again (spells, the vault's files, spell Bases). */
  private timers: { rs?: number; ri?: number; rb?: number } = {};
  files: EffectFile[] = [];
  effects: Effect[] = [];
  private painters = new Map<object, Painter>();          // by view or player document
  private loop = 0;
  private placing: { tab: Tab; pending: Pending; caster: { x: number; y: number; token?: string; r: number } | null; preview: Effect | null; stop: () => void; hint: HTMLElement; /** The spell's range round its caster. */ range?: Effect | null; /** Who casts it, when known (a statblock's creature). */ by?: string; /** Whether each caster is a player's character (looked up once). */ pcs?: Map<string, boolean> } | null = null;
  /** Ctrl (Cmd) held while aiming: whether the players see it flipped, for this spell. */
  private aimFlip = false;
  private flipWatched = new WeakSet<Document>();
  private saveTimer: number | null = null;
  last: Pending | null = null;
  stored: StoredSpell[] = [];
  noteChoices: Choice[] = [];
  /** Creatures' abilities with an area, from their statblock notes (Fire Breath, Adult Red Dragon's): apart from the spells. */
  abilityChoices: Choice[] = [];
  private creatureNotes: string[] = [];
  private readers: BaseReader[] = [];
  /** Each chosen Base's notes, and how reading it went. */
  baseNotes = new Map<string, string[]>();
  baseState = new Map<string, 'ok' | 'missing' | 'no-bases'>();
  /** "Download everything" while it runs. */
  dl: { done: number; total: number; failed: number; stop: boolean } | null = null;
  dlListener: (() => void) | null = null;

  async onload(): Promise<void> {
    const loaded = ((await this.loadData()) ?? {}) as Partial<Settings> & Record<string, unknown>;
    this.settings = { ...DEFAULTS, ...loaded };
    setWords(this.settings.words);
    // (a new install: nothing saved before, so nothing to tell about what changed)
    const installed = Object.keys(loaded).length > 0;
    const firstBases = !('bases' in loaded);
    // the old default (5e's) gives way to Atlas's game system; an angle someone chose stays
    if (this.settings.coneAngle === CONE_ANGLE) this.settings.coneAngle = 0;
    // (Combat+'s Smooth and Pixel looks gave way to HD: whoever had one has HD now)
    if (this.settings.drawnStyle !== 'hd') this.settings.drawnStyle = 'hd';
    basesReady(this);
    // an older version's spell list from GitHub: gone (spells come from your vault)
    const old = this.settings as unknown as Record<string, unknown>;
    if ('repo' in old || 'spells' in old) { for (const k of ['repo', 'branch', 'spellPath', 'spells']) delete old[k]; void this.save(); }
    this.effects = (this.settings.lasting ?? []).filter((e) => e && e.id && e.map);
    this.addSettingTab(new EffectSettings(this.app, this));
    this.addRibbonIcon('sparkles', 'Cast a spell effect', () => this.openCast());
    this.addCommand({ id: 'reset-legendary-resistance', name: 'Reset Legendary Resistance (a new day)', callback: () => { this.settings.legendary = {}; this.saveSoon(); new Notice('Combat+: Legendary Resistance reset for every creature.'); } });
    this.addCommand({ id: 'cast', name: 'Cast a spell effect…', callback: () => this.openCast() });
    this.addCommand({ id: 'cast-again', name: 'Cast the last effect again', callback: () => (this.last ? this.place(this.last) : this.openCast()) });
    this.addCommand({ id: 'preset', name: 'Cast a saved spell…', callback: () => new SavedPicker(this.app, this).open() });
    this.addCommand({ id: 'end', name: 'End a lasting effect…', callback: () => new EndModal(this.app, this).open() });
    this.addCommand({ id: 'end-all', name: 'End every lasting effect on this map', callback: () => this.endAllHere() });
    this.addCommand({ id: 'snap', name: 'Snap effects to the grid on or off', callback: () => { void this.toggleSnap(); } });
    this.addCommand({ id: 'check-slowness', name: 'Find what slows Atlas down (measures for 15 seconds while you play)', callback: () => this.checkSlowness() });
    this.addCommand({ id: 'explain-statblocks', name: 'Explain the buttons on open statblocks (what was found, and why not)', callback: () => this.explainStatblocks() });
    this.addCommand({ id: 'forget-choices', name: 'Forget chosen damage types (Elemental Affinity…)', callback: () => {
      const n = Object.keys(this.settings.chosen ?? {}).length;
      this.settings.chosen = {}; this.saveSoon();
      new Notice(n ? `Combat+: forgot ${n} chosen damage type${n === 1 ? '' : 's'}. You'll be asked again.` : 'Combat+: nothing chosen yet.');
    } });
    this.addCommand({ id: 'apply-all', name: 'Apply damage from every card (the whole turn)', checkCallback: (checking) => {
      const t = this.atlasTab(); const map = t ? this.mapOf(t) : null;
      const ok = this.settings.caught.some((x) => x.map === map && this.hasToApply(x));
      if (!checking && ok) this.applyAll();
      return ok;
    } });
    this.addCommand({ id: 'apply-latest', name: 'Apply damage from the latest card', checkCallback: (checking) => {
      const t = this.atlasTab(); const map = t ? this.mapOf(t) : null;
      const ok = this.settings.caught.some((x) => x.map === map && x.roll?.rows.some((r) => !r.applied && (r.damage > 0 || !!r.temp)));
      if (!checking && ok) this.applyLatest();
      return ok;
    } });
    this.registerInterval(window.setInterval(() => { this.autoCloseCards(); this.backToDmScreen(); }, 500));
    // ── cards, from the keyboard ──
    const latest = (want: (c: Caught) => boolean): Caught | undefined => { const t = this.atlasTab(); const map = t ? this.mapOf(t) : null; return [...this.settings.caught].reverse().find((x) => x.map === map && want(x)); };
    const cmd = (id: string, name: string, find: () => unknown, run: () => void) => this.addCommand({ id, name, checkCallback: (checking) => { const ok = !!find(); if (ok && !checking) run(); return ok; } });
    cmd('close-latest', 'Close the latest card', () => latest(() => true), () => { const c = latest(() => true); if (c) this.closeCaught(c.id); });
    cmd('close-all', 'Close every card on this map', () => latest(() => true), () => { const t = this.atlasTab(); const map = t ? this.mapOf(t) : null; for (const c of this.settings.caught.filter((x) => x.map === map)) this.closeCaught(c.id); });
    for (const [id, name, edge] of [['reroll-latest', 'Reroll the latest card', 'normal'], ['reroll-latest-advantage', 'Reroll the latest card with advantage', 'advantage'], ['reroll-latest-disadvantage', 'Reroll the latest card with disadvantage', 'disadvantage']] as const) {
      const can = (c: Caught) => !!c.roll && !!c.spec && !c.roll.rows.some((r) => r.applied);
      cmd(id, name, () => latest(can), () => { const c = latest(can); const t = c && this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (c && t && c.spec) void this.rollOn(t, c.id, c.name, c.spec, c.tokens.map((k) => k.id), c.by, edge, c.slot, c.attackNo); });
    }
    // (Pathfinder 2e) the latest Strike's next attack this turn
    cmd('next-attack-latest', 'Next attack (Pathfinder 2e Strike) from the latest card', () => latest((c) => this.nextStrike(c) !== null), () => { const c = latest((x) => this.nextStrike(x) !== null); if (c) this.nextAttack(c.id); });
    for (const [id, name, saved] of [['player-saved', 'The next player’s save on the latest card: saved', true], ['player-failed', 'The next player’s save on the latest card: failed', false]] as const) {
      const can = (c: Caught) => !!c.roll?.rows.some((r) => r.own && !r.applied);
      cmd(id, name, () => latest(can), () => { const c = latest(can); const r = c?.roll?.rows.find((x) => x.own && !x.applied); if (c && r) this.ownSave(c.id, r.id, saved); });
    }
    { const can = (c: Caught) => !!c.roll?.rows.some((r) => r.onSave && !r.applied);
      cmd('legendary-latest', 'Use Legendary Resistance on the latest card', () => latest(can), () => { const c = latest(can); const r = c?.roll?.rows.find((x) => x.onSave && !x.applied); if (c && r) this.useLegendary(c.id, r.id); }); }
    // ── effects ──
    cmd('end-latest', 'End the newest lasting effect on this map', () => this.newestLasting(), () => { const e = this.newestLasting(); if (e) this.end(e.id); });
    // ── switches ──
    const flip = (id: string, name: string, get: () => boolean, set: (v: boolean) => void, said: (v: boolean) => string, after?: () => void) => this.addCommand({ id, name, callback: () => { void (async () => { set(!get()); await this.save(); this.wake(); after?.(); new Notice(`Combat+: ${said(get())}`); })(); } });
    flip('toggle-rolling', 'Rolling on or off', () => this.settings.rolling, (v) => { this.settings.rolling = v; }, (v) => `rolling ${v ? `on (${this.settings.rollWho === 'npcs' ? 'NPCs only' : 'everyone'})` : 'off'}.`, () => this.rescanStatblocks());
    this.addCommand({ id: 'rolling-who', name: 'Rolling for everyone or NPCs only', callback: () => { void (async () => { this.settings.rollWho = this.settings.rollWho === 'npcs' ? 'all' : 'npcs'; await this.save(); this.rescanStatblocks(); new Notice(`Combat+: rolling for ${this.settings.rollWho === 'npcs' ? 'NPCs only' : 'everyone'}${this.settings.rolling ? '' : ' (rolling is off)'}.`); })(); } });
    flip('toggle-online', 'Atlas Online view on or off', () => this.settings.online, (v) => { this.settings.online = v; }, (v) => v ? 'Atlas Online view: only what online players see.' : 'Atlas Online view off: animations and drawn effects shown.');
    flip('toggle-effects', 'Spell effects (animations) on or off', () => this.settings.animations, (v) => { this.settings.animations = v; }, (v) => `spell effects ${v ? 'on' : 'off'}.`);
    for (const [k, v] of [['atlas', 'Atlas Effects (works with Online)'], ['drawn', 'Combat+'], ['jb2a', 'JB2A'], ['blfx', 'BLFX, then JB2A'], ['blfxdrawn', 'BLFX, then Combat+’s own']] as const)
      this.addCommand({ id: `style-${k}`, name: `Animation style: ${v}`, callback: () => { void this.setStyle(k).then(() => new Notice(`Combat+: ${v}.`)); } });
    flip('toggle-aim-preview', 'Show players the area while you aim, on or off', () => this.settings.showAim, (v) => { this.settings.showAim = v; }, (v) => `players ${v ? 'see' : 'don’t see'} the area while you aim.`);
    flip('toggle-walls', 'Areas go through walls, on or off', () => this.settings.throughWalls, (v) => { this.settings.throughWalls = v; }, (v) => `areas ${v ? 'go through' : 'stop at'} walls.`);
    flip('toggle-auto-close', 'Close cards once applied, on or off', () => this.settings.autoClose, (v) => { this.settings.autoClose = v; }, (v) => `cards ${v ? 'close themselves once applied' : 'stay until closed'}.`);
    flip('toggle-srd', 'Built-in SRD spells on or off', () => this.settings.srdSpells, (v) => { this.settings.srdSpells = v; }, (v) => `built-in SRD spells ${v ? 'on' : 'off'}.`, () => { void this.readSrd(); });
    this.addCommand({ id: 'over-tokens', name: 'Spells over tokens: none, instant ones, or all', callback: () => { void (async () => { const next = { none: 'instant', instant: 'all', all: 'none' } as const; this.settings.above = next[this.settings.above]; await this.save(); this.wake(); new Notice(`Combat+: ${({ none: 'spells under the tokens', instant: 'instant spells and bolts over the tokens', all: 'every spell over the tokens' } as const)[this.settings.above]}.`); })(); } });
    this.addCommand({ id: 'srd-creatures', name: 'Add SRD creatures to the vault…', callback: () => { void this.pickSrdCreatures(); } });
    this.addCommand({ id: 'srd-spells', name: 'Add the SRD spells to the vault as notes', callback: () => { void this.writeSrd('spells').then((n) => new Notice(`Combat+: ${n} SRD spell notes added.`)); } });
    this.addCommand({ id: 'whats-new', name: 'What’s new in Combat+', callback: () => this.showWhatsNew() });
    this.addCommand({ id: 'reload', name: 'Look again for spell notes and effect files', callback: () => { this.indexVault(); this.indexSpells(); } });
    this.app.workspace.onLayoutReady(() => {
      // from an older version: its Spell Storage folder's Base becomes the first spell Base
      if (firstBases) { const b = `${this.storageFolder()}/${this.storageFolder().split('/').pop()}.base`; if (this.app.vault.getAbstractFileByPath(b)) { this.settings.bases = [b]; void this.save(); } }
      this.indexVault(); this.indexSpells(); void this.readSrd(); void this.startBases(); this.linkStatblocks(); this.wake();
      void this.presetsToSaved();
      this.whatsNewAfterUpdate(installed);
      this.joinAtlasUpdates();
    });
    this.registerEvent(this.app.vault.on('modify', (f) => { if (this.settings.bases.includes(f.path)) void this.startBases(); }));
    const respell = () => { window.clearTimeout(this.timers.rs); this.timers.rs = window.setTimeout(() => this.indexSpells(true), 800); };
    this.registerEvent(this.app.metadataCache.on('changed', respell));
    this.registerEvent(this.app.metadataCache.on('resolved', respell));
    const reindex = () => { window.clearTimeout(this.timers.ri); this.timers.ri = window.setTimeout(() => this.indexVault(), 1500); };
    this.registerEvent(this.app.vault.on('create', reindex));
    this.registerEvent(this.app.vault.on('delete', reindex));
    this.registerEvent(this.app.vault.on('rename', reindex));
    this.registerEvent(this.app.workspace.on('layout-change', () => this.wake()));
    // another tab brought to the front (the map's hidden): its cards go with it, and come back with it
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => { this.wake(); window.setTimeout(() => this.wake(), 120); }));
    this.registerInterval(window.setInterval(() => { this.rects = new WeakMap(); this.wake(); this.bars(); this.linkStatblocks(); }, 2000));
    this.app.workspace.onLayoutReady(() => this.bars());
    this.registerEvent(this.app.workspace.on('layout-change', () => window.setTimeout(() => this.bars(), 300)));
  }

  // ── moving effects: drag one like a token (Shift-drag turns a cone, line or cube), right-click to end it ──
  private dragDocs = new WeakSet<Document>();
  private dragging: { tab: Tab; id: string; start: Point; startX: number; startY: number; orig: Effect; moved: boolean; alt?: boolean; turned?: boolean; handle?: string; group?: Effect[]; before: string } | null = null;
  /** The effects picked on the map (outlined on the DM's view; one alone has its controls). */
  selected: { ids: string[]; tab: Tab } | null = null;
  /** Picks one effect (or none); `add`: adds it to those picked, or takes it out again. */
  select(fx: Effect | null, tab?: Tab, add = false): void {
    if (!fx || !tab) { this.selected = null; this.wake(); return; }
    if (add && this.selected && this.selected.tab.view === tab.view) {
      const ids = this.selected.ids.includes(fx.id) ? this.selected.ids.filter((i) => i !== fx.id) : [...this.selected.ids, fx.id];
      this.selected = ids.length ? { ids, tab } : null;
    } else this.selected = { ids: [fx.id], tab };
    this.wake();
  }
  isPicked(id: string): boolean { return !!this.selected?.ids.includes(id); }
  /** Effects inside the box (or lasso) Atlas drew: picked too, as the tokens in it are. */
  private marquee: { tab: Tab; pts: Point[]; x: number; y: number; add: boolean } | null = null;
  private cursorSet: HTMLCanvasElement | null = null;
  private swallowClick = false;

  /** The effect's box on a tab now (following its token, with its art's shape). */
  boxFor(e: Effect, t: Tab): Box {
    const info = e.file ? artInfo.get(e.file) : undefined;
    return boxOf(e, this.scaleOf(t), e.token ? this.tokenOf(t, e.token) : null, info ? { aspect: info.aspect, feet: info.feet } : null);
  }

  /** The topmost effect under a world point on a tab (the last cast is on top). */
  effectAt(t: Tab, p: Point): Effect | null {
    const map = this.mapOf(t);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      if (e.map !== map || (e.token && !this.tokenOf(t, e.token))) continue;
      // one with an Atlas area: Atlas's own handle picks it (its popover has the spell's buttons)
      if (e.measure && t.store.getState()?.objects?.measures?.[e.measure] && this.areasOn(t)) continue;
      const pieces = e.shape === 'wall' ? wallPieces(e, this.scaleOf(t), e.token ? this.tokenOf(t, e.token) : null, !!e.file) : undefined;
      if (hitEffect(e, this.boxFor(e, t), p, pieces)) return e;
    }
    return null;
  }

  private hookDrag(doc: Document): void {
    if (this.dragDocs.has(doc)) return;
    this.dragDocs.add(doc);
    const tabAt = (ev: MouseEvent): { t: Tab; p: Point } | null => {
      for (const t of this.atlasTabs()) {
        if (t.canvas.ownerDocument !== doc || !t.canvas.isConnected || !this.sizeOf(t.canvas).w) continue;
        const r = this.rectOf(t.canvas);
        if (ev.clientX < r.left || ev.clientY < r.top || ev.clientX > r.right || ev.clientY > r.bottom) continue;
        // only presses on the map itself (or the effects layer over it), not on Atlas's toolbars and panels: what the
        // event is on (the browser knows it already; asking where the pointer is makes it lay the page out again)
        const tgt = ev.target as Node | null;
        const under = tgt && tgt.nodeType === 1 ? tgt as Element : doc.elementFromPoint(ev.clientX, ev.clientY);
        if (under !== t.canvas && !(under as HTMLElement | null)?.closest?.('.sfx-layer')) continue;
        const p = call<Point>(t.viewport, 'toWorld', ev.clientX - r.left, ev.clientY - r.top);
        if (p && Number.isFinite(p.x)) return { t, p: { x: p.x, y: p.y } };
      }
      return null;
    };
    const stopAll = (ev: Event) => { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); };
    const down = (ev: PointerEvent) => {
      if (this.placing || ev.button !== 0) return;
      const at = tabAt(ev); if (!at) return;
      this.dodgeLights(at.t, at.p);
      // the picked effect's controls: the size badge's − and +, or a control to drag (turn, size, a wall corner)
      const target = ev.target as HTMLElement | null;
      const sel = this.selected?.ids.length === 1 ? this.effects.find((e) => e.id === this.selected!.ids[0]) : null;
      const step = target?.closest?.('[data-step]') as HTMLElement | null;
      if (step && sel) { stopAll(ev); const before = this.snapshot(); stepSize(sel, Number(step.dataset.step), square()); this.commit(before); this.changed(); return; }
      const handle = target?.closest?.('.sfx-ctl') as HTMLElement | null;
      if (handle && sel) {
        stopAll(ev);
        this.dragging = { tab: at.t, id: sel.id, start: at.p, startX: ev.clientX, startY: ev.clientY, orig: JSON.parse(JSON.stringify(sel)) as Effect, moved: false, handle: handle.dataset.handle ?? '', before: this.snapshot() };
        return;
      }
      if (this.tokenAt(at.t, at.p)) { if (this.selected && !ev.shiftKey) this.select(null); return; }   // a token wins: Atlas moves it
      const fx = this.effects.length ? this.effectAt(at.t, at.p) : null;
      if (!fx) {
        // empty map: let go of the picked ones (Shift keeps them); watch the box Atlas draws, to pick effects in it
        if (this.selected && !ev.shiftKey) this.select(null);
        const tool = at.t.store?.getState?.()?.activeTool;
        if (this.effects.length && (tool === 'select' || tool === 'move')) this.marquee = { tab: at.t, pts: [at.p], x: ev.clientX, y: ev.clientY, add: ev.shiftKey };
        return;
      }
      stopAll(ev);
      // dragging one of several picked: they all move
      const group = this.isPicked(fx.id) && this.selected!.ids.length > 1 ? this.effects.filter((e) => this.isPicked(e.id) && e.id !== fx.id).map((e): Effect => structuredClone(e)) : undefined;
      this.dragging = { tab: at.t, id: fx.id, start: at.p, startX: ev.clientX, startY: ev.clientY, orig: JSON.parse(JSON.stringify(fx)) as Effect, moved: false, before: this.snapshot(), ...(group ? { group } : {}) };
    };
    let hoverAt: MouseEvent | null = null, hoverFrame = 0;
    const move = (ev: PointerEvent) => {
      const d = this.dragging;
      if (!d && this.marquee) {
        const mq = this.marquee, r = mq.tab.canvas.getBoundingClientRect();
        const w = call<Point>(mq.tab.viewport, 'toWorld', ev.clientX - r.left, ev.clientY - r.top);
        if (w && Number.isFinite(w.x)) mq.pts.push({ x: w.x, y: w.y });
      }
      if (!d) {
        // Ctrl / ⌘ over a token: Atlas opens its statblock, which then knows its creature
        if (ev.ctrlKey || ev.metaKey) { const at = tabAt(ev); if (at) this.trackHover(at.t, at.p); }
        // the pointer over an effect (not a token): a move cursor, as over a token (looked at once a frame, not on
        // every move of the mouse: finding what's under it makes the browser lay the page out)
        // (nor while a button is held: a token or the map being dragged, Atlas's own cursor)
        if (this.placing || !this.effects.length || ev.buttons) return;
        hoverAt = { clientX: ev.clientX, clientY: ev.clientY, target: ev.target } as MouseEvent;
        if (!hoverFrame) hoverFrame = (doc.defaultView ?? window).requestAnimationFrame(() => {
          hoverFrame = 0; const e2 = hoverAt; if (!e2 || this.dragging) return;
          const at = tabAt(e2);
          const over = !!at && !this.tokenAt(at.t, at.p) && !!this.effectAt(at.t, at.p);
          if (over && at) { if (!at.t.canvas.hasClass('sfx-cursor-move')) { at.t.canvas.addClass('sfx-cursor-move'); this.cursorSet = at.t.canvas; } }
          else if (this.cursorSet) { this.cursorSet.removeClass('sfx-cursor-move'); this.cursorSet = null; }
        });
        return;
      }
      stopAll(ev);
      if (!d.moved && Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) < 4) return;
      d.moved = true;
      const r = d.tab.canvas.getBoundingClientRect();
      const w = call<Point>(d.tab.viewport, 'toWorld', ev.clientX - r.left, ev.clientY - r.top);
      const fx = this.effects.find((e) => e.id === d.id);
      if (!w || !fx) return;
      if (d.handle) {
        const tok = fx.token ? this.tokenOf(d.tab, fx.token) : null;
        const px = 1 / Math.max(1e-6, d.tab.viewport?.scale?.x ?? 1);
        dragHandle(fx, d.handle, { x: w.x, y: w.y }, this.scaleOf(d.tab), tok, this.boxFor(fx, d.tab), this.snapOn(ev), (q) => this.snapPoint(d.tab, q, ev), px);
        if (d.handle === 'turn' || d.handle === 'far') this.pfConeSeat(d.tab, fx, { x: w.x, y: w.y }, ev.altKey);
        this.wake();
        return;
      }
      const o = d.orig;
      const tok = o.token ? this.tokenOf(d.tab, o.token) : null;
      const place = placeOf(o, tok);
      if (ev.shiftKey && o.dir !== undefined) {
        // Shift: turn it about its origin, towards the pointer (still on its token, if it has one)
        const rot = o.token && o.turn ? tok?.rot ?? 0 : 0;
        let a = dirTo(place.at, w);
        if (this.snapOn(ev)) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);   // 15° steps
        fx.dir = a - rot;
        this.pfConeSeat(d.tab, fx, w, ev.altKey);
        d.turned = true;
      } else {
        // moved off its token, it stays where it is put
        fx.at = { x: place.at.x + (w.x - d.start.x), y: place.at.y + (w.y - d.start.y) };
        if (place.dir !== undefined) fx.dir = place.dir;
        delete fx.token; delete fx.offset; delete fx.turn;
        // the others picked go the same way (those on a token stay with it)
        for (const g of d.group ?? []) {
          const e = this.effects.find((x) => x.id === g.id); if (!e || g.token) continue;
          e.at = { x: g.at.x + (w.x - d.start.x), y: g.at.y + (w.y - d.start.y) };
        }
      }
      d.alt = ev.altKey;
      this.wake();
    };
    const up = (ev: PointerEvent) => {
      const mq = this.marquee; this.marquee = null;
      if (mq && !this.dragging && Math.hypot(ev.clientX - mq.x, ev.clientY - mq.y) > 6) {
        // the box (or lasso) Atlas drew: the effects whose middle is in it are picked too
        const lasso = mq.tab.store?.getState?.()?.selectionMode === 'lasso' && mq.pts.length > 2;
        const a = mq.pts[0], b = mq.pts[mq.pts.length - 1];
        const inside = (p: Point) => lasso ? inPolygon(p, mq.pts) : p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
        const map = this.mapOf(mq.tab);
        const ids = this.effects.filter((e) => e.map === map && (!e.token || this.tokenOf(mq.tab, e.token)) && inside(this.middleOf(e, mq.tab))).map((e) => e.id);
        const keep = mq.add && this.selected && this.selected.tab.view === mq.tab.view ? this.selected.ids : [];
        const all = [...new Set([...keep, ...ids])];
        this.selected = all.length ? { ids: all, tab: mq.tab } : null;
        this.wake();
      }
      const d = this.dragging; if (!d) return;
      stopAll(ev);
      this.dragging = null;
      this.swallowClick = true; window.setTimeout(() => { this.swallowClick = false; }, 0);
      const fx = this.effects.find((e) => e.id === d.id);
      if (!fx) return;
      if (!d.moved) { if (!d.handle) this.select(fx, d.tab, ev.shiftKey); return; }   // a click: pick it (Shift: add it)
      if (d.handle) { this.commit(d.before); this.changed(); return; }
      // moved (not turned), off a token: spheres, cubes and the points of cones and lines land on grid corners
      if (!d.turned && !fx.token && fx.shape !== 'emanation' && !(fx.shape === 'wall' && fx.closed)) {
        const was = fx.at;
        fx.at = this.snapPoint(d.tab, fx.at, { altKey: d.alt ?? ev.altKey }, this.acrossOf(fx.shape, fx.size));
        // the others picked keep their places relative to it
        for (const g of d.group ?? []) { const e = this.effects.find((x) => x.id === g.id); if (e && !g.token) e.at = { x: e.at.x + fx.at.x - was.x, y: e.at.y + fx.at.y - was.y }; }
      }
      this.commit(d.before);
      if (fx.lasting) this.saveSoon();
    };
    const swallowClick = (ev: MouseEvent) => { if (this.dragging || this.swallowClick) { this.swallowClick = false; stopAll(ev); } };
    const menu = (ev: MouseEvent) => {
      if (this.placing || !this.effects.length) return;
      const at = tabAt(ev); if (!at || this.tokenAt(at.t, at.p)) return;
      const fx = this.effectAt(at.t, at.p); if (!fx) return;
      stopAll(ev);
      const m = new Menu();
      m.addItem((i) => i.setTitle(`Edit ${fx.name}…`).setIcon('pencil').onClick(() => new EditModal(this.app, this, fx.id, at.t).open()));
      m.addItem((i) => i.setTitle(`End ${fx.name}`).setIcon('x').onClick(() => this.end(fx.id)));
      m.showAtMouseEvent(ev);
    };
    const dbl = (ev: MouseEvent) => {
      if (this.placing || !this.effects.length) return;
      const at = tabAt(ev); if (!at || this.tokenAt(at.t, at.p)) return;
      const fx = this.effectAt(at.t, at.p); if (!fx) return;
      stopAll(ev);
      new EditModal(this.app, this, fx.id, at.t).open();
    };
    const keys = (ev: KeyboardEvent) => {
      if (!this.selected || this.placing) return;
      const t = ev.target as HTMLElement | null;
      if (t?.closest?.('input, textarea, [contenteditable=true], .modal')) return;
      if (ev.key === 'Escape') { this.select(null); stopAll(ev); }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') { const ids = this.selected.ids; this.select(null); this.endMany(ids); stopAll(ev); }
    };
    // Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z): heard on the window before Atlas hears them; the add-on's step if it's the latest
    const history = (ev: KeyboardEvent) => {
      if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
      const k = ev.key.toLowerCase();
      const redo = k === 'y' || (k === 'z' && ev.shiftKey);
      if (k !== 'z' && k !== 'y') return;
      const t = ev.target as HTMLElement | null;
      if (t?.closest?.('input, textarea, select, [contenteditable=true], .modal, .cm-editor')) return;
      const tab = this.atlasTab(); if (!tab || tab.canvas.ownerDocument !== doc) return;
      const act = doc.activeElement as HTMLElement | null;
      if (act && act !== doc.body && !(tab.view?.containerEl as HTMLElement | undefined)?.contains(act)) return;
      if (this.undoOrRedo(redo)) stopAll(ev);
    };
    // Atlas's own Undo and Redo buttons, the same way
    const buttons = (ev: MouseEvent) => {
      // Atlas's toolbar buttons carry Lucide's undo / redo arrow (their name is hidden text, in the user's language)
      const b = (ev.target as HTMLElement | null)?.closest?.('button') as HTMLElement | null;
      if (!b) return;
      const icon = b.querySelector('svg')?.getAttribute('class') ?? '';
      const label = (b.getAttribute('aria-label') ?? b.querySelector('.sr-only')?.textContent ?? '').toLowerCase();
      const kind = /lucide-undo/.test(icon) || /^undo\b/.test(label) ? 'undo' : /lucide-redo/.test(icon) || /^redo\b/.test(label) ? 'redo' : null;
      if (!kind) return;
      const tab = this.atlasTab(); if (!tab || !(tab.view?.containerEl as HTMLElement | undefined)?.contains(b)) return;
      if (this.undoOrRedo(kind === 'redo')) stopAll(ev);
    };
    const win = doc.defaultView;
    win?.addEventListener('keydown', history, { capture: true });
    doc.addEventListener('click', buttons, { capture: true });
    this.register(() => { win?.removeEventListener('keydown', history, { capture: true }); doc.removeEventListener('click', buttons, { capture: true }); });
    for (const t of this.atlasTabs()) this.watchAtlasHistory(t);
    const opts = { capture: true } as AddEventListenerOptions;
    doc.addEventListener('keydown', keys, opts);
    doc.addEventListener('dblclick', dbl, opts);
    doc.addEventListener('pointerdown', down, opts);
    doc.addEventListener('pointermove', move, opts);
    doc.addEventListener('pointerup', up, opts);
    doc.addEventListener('click', swallowClick, opts);
    doc.addEventListener('contextmenu', menu, opts);
    this.register(() => {
      doc.removeEventListener('keydown', keys, opts);
      doc.removeEventListener('dblclick', dbl, opts);
      doc.removeEventListener('pointerdown', down, opts);
      doc.removeEventListener('pointermove', move, opts);
      doc.removeEventListener('pointerup', up, opts);
      doc.removeEventListener('click', swallowClick, opts);
      doc.removeEventListener('contextmenu', menu, opts);
      if (this.cursorSet) this.cursorSet.removeClass('sfx-cursor-move');
    });
  }

  // ── a tool in Atlas's main toolbar: ✨ casts, its arrow opens Cast again / Lasting effects ──
  /** Puts the tool into every Atlas tab's toolbar (again, when Atlas has redrawn it), and brings it up to date. */
  bars(): void {
    for (const t of this.atlasTabs()) {
      this.hookDrag(t.canvas.ownerDocument);
      const root: HTMLElement | null = t.view.containerEl ?? t.canvas.parentElement;
      if (!root) continue;
      const toolbar = root.querySelector<HTMLElement>('.atlas-main-toolbar');
      let tool = root.querySelector<HTMLElement>('.sfx-tool');
      if (tool && toolbar && tool.parentElement !== toolbar) { tool.remove(); tool = null; }
      if (!tool) tool = this.makeTool(toolbar, root);
      // Atlas's controls come and go: the tool stays last, before the bar's end controls
      if (toolbar) {
        const endEl = toolbar.querySelector(':scope > .atlas-toolbar-end');
        if (endEl ? tool.nextElementSibling !== endEl : toolbar.lastElementChild !== tool) toolbar.insertBefore(tool, endEl);
      }
      this.updateTool(tool, t);
    }
  }

  private makeTool(toolbar: HTMLElement | null, root: HTMLElement): HTMLElement {
    // made in the toolbar (or the tab), then put in its place
    const item = (toolbar ?? root).createDiv({ cls: 'atlas-toolbar-item sfx-tool' });
    const group = item.createDiv({ cls: 'atlas-tool-button' });
    const cast = group.createEl('button', { cls: 'btn btn--toolbar btn--icon clickable-icon sfx-cast' });
    try { setIcon(cast, 'sparkles'); } catch { cast.textContent = '✨'; }
    cast.createSpan({ cls: 'sfx-badge' });
    cast.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (this.placing) this.placing.stop(); else this.openCast(); });
    const more = group.createEl('button', { cls: 'btn btn--toolbar atlas-tool-button-chevron clickable-icon sfx-more' });
    more.setAttribute('aria-label', 'Spell effects: more');
    try { setIcon(more, 'chevron-down'); } catch { more.textContent = '▾'; }
    more.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.openToolMenu(e); });
    group.append(cast, more);
    if (toolbar) {
      toolbar.insertBefore(item, toolbar.querySelector(':scope > .atlas-toolbar-end'));
    } else {
      // no main toolbar found (another Atlas version): a little bar of its own at the top right of the map
      item.addClass('sfx-floating');
      if (getComputedStyle(root).position === 'static') root.addClass('sfx-relative');
      root.appendChild(item);
    }
    return item;
  }

  /** The arrow's menu: cast again, the lasting effects on this map, end them. */
  openToolMenu(e: MouseEvent): void {
    const menu = new Menu();
    menu.addItem((i) => i.setTitle('Cast a spell effect…').setIcon('sparkles').onClick(() => this.openCast()));
    // the spells cast last: again, as they were cast
    const recent = this.settings.recent.length ? this.settings.recent : this.last ? [this.last] : [];
    if (recent.length) {
      menu.addSeparator();
      recent.forEach((l, n) => menu.addItem((i) => i.setTitle(`Cast ${l.name} again`).setIcon(n ? 'history' : 'repeat').onClick(() => this.place(l))));
    }
    const quick = this.stored.filter((st) => st.menu);
    if (quick.length) {
      menu.addSeparator();
      for (const st of quick) menu.addItem((i) => i.setTitle(st.name).setIcon('star').onClick(() => { void this.castSaved(st); }));
    }
    menu.addSeparator();
    menu.addItem((i) => { i.setTitle('Spell AoE player preview').setIcon('crosshair').onClick(() => { this.settings.showAim = !this.settings.showAim; void this.save(); this.wake(); }); i.setChecked?.(this.settings.showAim); });
    menu.addItem((i) => { i.setTitle('Snap to grid (Alt: the other way)').setIcon('grid').onClick(() => { void this.toggleSnap(); }); i.setChecked?.(this.settings.snap); });
    const here = this.lastingHere();
    if (here.length) {
      menu.addSeparator();
      // each told apart from the others (pointing at one outlines it on the map)
      for (const fx of here) menu.addItem((i) => {
        const l = this.labelOf(fx, here);
        i.setTitle(`End ${l.name} (${l.detail})`).setIcon('x').onClick(() => { this.showOnMap(null); this.end(fx.id); });
        const dom = (i as unknown as { dom?: HTMLElement }).dom;
        dom?.addEventListener('mouseenter', () => this.showOnMap(fx)); dom?.addEventListener('mouseleave', () => this.showOnMap(null));
      });
      if (here.length > 1) menu.addItem((i) => i.setTitle('End them all').setIcon('trash-2').onClick(() => this.endAllHere()));
      menu.addItem((i) => i.setTitle('Lasting effects…').setIcon('list').onClick(() => new EndModal(this.app, this).open()));
    }
    menu.onHide(() => this.showOnMap(null));
    menu.showAtMouseEvent(e);
  }

  /** A saved spell straight onto the map (its animation fetched first, if it is a JB2A one not downloaded yet). */
  async castSaved(st: StoredSpell): Promise<void> {
    if (!this.atlasTab()) { new Notice('Combat+: open an Atlas map first.'); return; }
    const c = this.choices().find((x) => x.stored?.path === st.path);
    if (!c) return;
    const m = new CastModal(this.app, this);
    await m.pick(c);
    this.place(await m.pending());
  }

  /**
   * Presets (before 1.4) become saved spells: each a note of its own, in ✨'s menu as before. One saved spell is
   * one thing to know about, kept, changed and deleted the same way.
   */
  async presetsToSaved(): Promise<void> {
    const ps = this.settings.presets;
    if (!ps.length) return;
    let done = 0;
    for (const pr of ps) {
      try {
        await this.storeSpell({ name: pr.name }, { area: { ...pr.area }, file: pr.file, colour: pr.colour, colour2: pr.colour2, alpha: pr.alpha, attach: pr.attach, light: pr.light ?? null, menu: true });
        this.settings.presets = this.settings.presets.filter((x) => x.id !== pr.id); done++;
      } catch (e) { console.error('Combat+: could not keep a preset as a saved spell', pr.name, e); }
    }
    await this.save();
    this.namesChanged();
    if (done) new Notice(`Combat+: your ${done === 1 ? 'preset is' : `${done} presets are`} now saved spells, in ${this.storageFolder()} (and still in ✨’s menu).`);
  }

  private updateTool(tool: HTMLElement, t: Tab): void {
    const cast = tool.querySelector<HTMLButtonElement>('.sfx-cast');
    const badge = tool.querySelector<HTMLElement>('.sfx-badge');
    const placingHere = !!this.placing && this.placing.tab.view === t.view;
    const map = this.mapOf(t);
    const n = this.effects.filter((e) => e.lasting && e.map === map).length;
    cast?.classList.toggle('is-active', placingHere);
    cast?.setAttribute('aria-label', placingHere ? 'Stop placing the effect' : 'Cast a spell effect' + (n ? ` (${n} lasting on this map)` : ''));
    if (badge) badge.textContent = n ? String(n) : '';
  }

  onunload(): void {
    window.clearTimeout(this.recheckSoon);
    window.clearTimeout(this.condTimer);
    this.placing?.stop();
    this.manualPick?.();
    if (this.loop) window.cancelAnimationFrame(this.loop);
    // Atlas's movement ruler as it was
    for (const undo of this.rulerUndo) undo();
    this.rulerUndo = [];
    for (const p of this.painters.values()) p.stop();
    this.painters.clear();
    for (const p of this.pixiPainters.values()) p.stop();
    this.pixiPainters.clear();
    forgetBlobs();
    // everything it put on the page (a card left behind would stay, its × dead, after an update)
    for (const d of this.docs()) d.querySelectorAll('.sfx-layer,.sfx-tool,.sfx-caught,.sfx-pop,.sfx-hint').forEach((el) => el.remove());
    for (const r of this.readers) r.stop();
    if (this.dl) this.dl.stop = true;
    for (const l of this.linkers.values()) l.stop();
    this.linkers.clear();
  }

  // ── spells in Atlas's statblocks ──
  private linkers = new Map<Document, StatblockLinker>();
  /** Every statblock looked at again (its buttons: attacks come and go with rolling). */
  rescanStatblocks(): void { for (const l of this.linkers.values()) l.scan(); }
  private names: SpellNames | null = null;
  /** The token whose statblock Atlas opened (the one under the pointer as it opened). */
  private hoverTok: { tab: Tab; id: string; at: number } | null = null;
  private windowTok = new WeakMap<Element, { tab: Tab; id: string }>();
  /** Spell names changed (spells read or saved): looked for again. */
  namesChanged(): void {
    // (the same names as before, read again: nothing to look at again in the open statblocks)
    const sig = `${this.stored.map((x) => x.path + '\u0001' + x.name).join('\u0002')}|${this.noteChoices.map((c) => c.key + '\u0001' + c.name + (c.entry ? '+' : '')).join('\u0002')}|${this.abilityChoices.map((c) => c.key).join('\u0002')}`;
    this.names = null;
    if (sig === this.namesSig) return;
    this.namesSig = sig;
    for (const l of this.linkers.values()) l.soon();
  }
  private namesSig = '';

  /** The names this add-on can cast: spells with an area, and saved ones. */
  spellNames(): SpellNames {
    if (this.names) return this.names;
    const links: SpellLink[] = [];
    const seen = new Set<string>();
    // every spell (one with no area is cast on its caster, or at a point), by its name and its other names: a
    // note's aliases, and the name without its inventor ("Acid Arrow" for "Melf's Acid Arrow", as 2024 names it)
    const off = new Set(this.settings.noButton ?? []);
    const add = (key: string, name: string) => { const k = name.trim().toLowerCase(); if (off.has('spell:' + this.abilityKey(name))) return; if (k.length >= 3 && !seen.has(k)) { links.push({ key, name: name.trim() }); seen.add(k); } };
    const all = this.choices().filter((c) => !!c.stored || !!c.entry || !!c.notePath);
    for (const c of all) add(c.key, c.name);
    for (const c of all) {
      const f = c.notePath ? this.app.vault.getAbstractFileByPath(c.notePath) : null;
      const al = f instanceof TFile ? this.app.metadataCache.getFileCache(f)?.frontmatter?.['aliases'] as unknown : undefined;
      for (const a of Array.isArray(al) ? al : typeof al === 'string' ? al.split(',') : []) if (typeof a === 'string') add(c.key, a);
      // (two words or more left: "Hunter's Mark" isn't "Mark")
      const m = /^[\p{L}.-]+['’]s\s+(\S+\s+\S.*)$/u.exec(c.name.trim());
      if (m) add(c.key, m[1]);
    }
    return (this.names = new SpellNames(links));
  }

  /** Every open window's statblocks are read (the main one, and windows popped out). */
  linkStatblocks(): void {
    const docs = new Set<Document>([document, ...this.docs()]);
    for (const d of docs) {
      if (this.linkers.has(d) || !d.body) continue;
      const l = new StatblockLinker(d, () => this.spellNames(), (link, how) => void this.castFromStatblock(link, how), (link, how) => void this.statblockMenu(link, how), (sb) => { if (sb.closest('.atlas-statblock-preview-window')) this.tokenOfStatblock(sb); }, (link, how) => this.peekButton(link, how));
      // (an attack does something when it's rolled, or animated)
      l.attacks = (sb) => { if (!this.settings.rolling) return this.settings.attackAnims; const k = this.settings.rollWho === 'npcs' ? this.tokenOfStatblock(sb) : null; return !(k && this.isPC(k.tab, k.id)) || this.settings.attackAnims; };
      l.own = (name) => !!this.settings.abilities[this.abilityKey(name)]?.own;
      l.removed = (name) => (this.settings.noButton ?? []).includes('ability:' + this.abilityKey(name));
      l.context = (link, how) => this.buttonMenu(link, how);
      // an ability's name right-clicked: give it a button by hand, or change or take away the one given
      this.registerDomEvent(d, 'contextmenu', (ev: MouseEvent) => this.abilityMenu(ev, l), { capture: true });
      // a roll in Atlas's dice (its card, its log, the table's log) right-clicked: its total to creatures; a middle click: straight to picking them
      this.registerDomEvent(d, 'contextmenu', (ev: MouseEvent) => this.rollMenu(ev), { capture: true });
      this.registerDomEvent(d, 'mousedown', (ev: MouseEvent) => { if (ev.button === 1 && this.rollAt(ev.target)) { ev.preventDefault(); ev.stopPropagation(); } }, { capture: true });
      this.registerDomEvent(d, 'auxclick', (ev: MouseEvent) => {
        if (ev.button !== 1) return; const r = this.rollAt(ev.target); if (!r) return;
        ev.preventDefault(); ev.stopPropagation();
        this.applyRollBy(r, { heal: false, half: false, pick: true });
      }, { capture: true });
      l.start(); this.linkers.set(d, l);
    }
    for (const [d, l] of this.linkers) if (!docs.has(d) || !d.defaultView) { l.stop(); this.linkers.delete(d); }
  }

  /** Notes the token under the pointer on a map, so a statblock Atlas opens for it knows it. */
  trackHover(t: Tab, p: Point): void {
    const tok = this.tokenAt(t, p);
    if (tok) this.hoverTok = { tab: t, id: tok.id, at: Date.now() };
  }
  /** The token a statblock belongs to: one opened over the map from a token (Ctrl / ⌘ + hover). */
  private tokenOfStatblock(sb: HTMLElement): { tab: Tab; id: string } | null {
    const win = sb.closest('.atlas-statblock-preview-window');
    if (!win) {
      const t = this.atlasTab(); const st = t?.store.getState?.();
      const tokens = st?.objects?.tokens ?? {};
      const sel = (st?.selectedIds ?? []).filter((id: string) => tokens[id]);
      // a statblock note open in a tab, or Atlas's statblock pane ("Edit statblock" on a token): the token on the
      // map linked to that note (the selected one, where several share it)
      const leaf = this.app.workspace.getLeavesOfType('markdown').find((l) => l.view.containerEl.contains(sb))
        ?? (() => { let found: WorkspaceLeaf | undefined; this.app.workspace.iterateAllLeaves((l) => { if (!found && l.view.containerEl.contains(sb)) found = l; }); return found; })();
      const v = leaf?.view;
      const fp = v instanceof MarkdownView ? v.file?.path : (() => { const f = field(v, 'file'); return f instanceof TFile ? f.path : field(v, 'path'); })();
      // (a statblock on Atlas's DM screen is in the map's own view: its note, not the map's file)
      const path = this.dmScreenPath(sb) ?? (typeof fp === 'string' && /\.md$/i.test(fp) ? fp : undefined);
      if (t && path) {
        const linked = Object.entries(tokens).filter(([, tok]) => tok.statblockPath === path && !tok.offMap).map(([id]) => id);
        const picked = linked.length === 1 ? linked[0] : linked.find((id) => sel.length === 1 && sel[0] === id);
        if (picked) return { tab: t, id: picked };
        // its note known, but no token of it is picked: not whichever token happens to be selected (a player's)
        return null;
      }
      // elsewhere (Atlas's side panel…): the one token selected on the map, if there is one
      if (t && sel.length === 1) return { tab: t, id: sel[0] };
      return null;
    }
    // a window Atlas opened for a token on a map (Ctrl / ⌘ + hover): Atlas keeps it by its token
    for (const tab of this.atlasTabs()) {
      const open = field(call<unknown>(tab.view.serviceManager, 'getNotePreviewUIManager'), 'activePreviews');
      if (!(open instanceof Map)) continue;
      for (const [key, pv] of open as Map<unknown, unknown>) {
        if (typeof key !== 'string' || field(pv, 'element') !== win) continue;
        const id = key.slice(key.lastIndexOf('::') + 2);
        if (tab.store.getState()?.objects?.tokens?.[id]) { this.windowTok.set(win, { tab, id }); return { tab, id }; }
      }
    }
    let t = this.windowTok.get(win);
    if (!t && this.hoverTok && Date.now() - this.hoverTok.at < 5000) { t = { tab: this.hoverTok.tab, id: this.hoverTok.id }; this.windowTok.set(win, t); }
    return t ?? null;
  }

  /**
   * What a statblock's button casts: the spell, or (an ability: Fire Breath) its area read from its own text there.
   * (An ability is no spell: it's in no spell list, and saving it keeps a preset by its name, not a spell note.)
   */
  private choiceOf(link: SpellLink): Choice | null {
    if (link.ability === undefined) return this.choices().find((x) => x.key === link.key) ?? null;
    if (link.multi?.length) {
      // a Multiattack: its first attack's entry (its reach or range: the longest of them), named for it
      const entries = link.multi.map((x) => abilityEntry(x.name, x.text)).filter((e): e is SpellEntry => !!e);
      if (!entries.length) return null;
      const far = Math.max(0, ...entries.map((e) => parseFloat(String(e.range ?? '')) || 0));
      const entry: SpellEntry = { ...entries[0], key: `ability:${link.name.toLowerCase()}:multi`, name: link.name, ...(far ? { range: `${far} ft.` } : {}) };
      return { key: entry.key, name: link.name, source: 'note', entry, ability: true };
    }
    // (one given its button by hand: what you gave it, first, whatever its text reads as: "2d6+1 Physical Damage" read
    // as damage dealt straight to a creature, which played nothing, the shape and look you'd set skipped)
    const own = this.settings.abilities[this.abilityKey(link.name)]?.own;
    const entry = own ? this.ownEntry(link.name, link.ability) : abilityEntry(link.name, link.ability);
    return entry ? { key: entry.key, name: link.name, source: 'note', entry, ability: true } : null;
  }
  /** An ability given its button by hand: its text, and what was saved for it (its shape and size, its look). */
  private ownEntry(name: string, text: string): SpellEntry {
    return { key: `ability:${name.replace(/\s+/g, ' ').trim().toLowerCase()}:own`, name, range: '', duration: 'Instantaneous', descFull: text.replace(/\s+/g, ' ').trim(), ability: true };
  }
  /** Each statblock looked at again: its buttons as they are now (an ability given or taken its button by hand). */
  relink(): void { for (const l of this.linkers.values()) l.soon(); }

  /** Your words changed: every statblock's buttons read again (after a moment's typing). */
  wordsChanged(): void {
    window.clearTimeout(this.wordsTimer);
    this.wordsTimer = window.setTimeout(() => {
      void this.save();
      this.names = null;
      for (const l of this.linkers.values()) { l.dropButtons(() => true); l.scan(); }
    }, 600);
  }
  private wordsTimer = 0;

  /**
   * An ability's name right-clicked in a statblock: one with no button can be given one by hand (its shape, size,
   * range and look chosen in the cast window, then saved: every statblock with an ability of that name has it);
   * one given its button so can be changed, or have it taken away. One with a button of its own (read from its
   * text) has its button's menu instead, and the right-click is left to Atlas.
   */
  private abilityMenu(ev: MouseEvent, l: StatblockLinker): void {
    const t = ev.target as Node | null;
    const el = t ? (t.nodeType === 1 ? t as Element : t.parentElement) : null;
    const u = el ? l.abilityAt(el) : null;
    if (!u) return;
    const k = this.abilityKey(u.name), mine = this.settings.abilities[k];
    if (u.button) {
      const link = l.linkNamed(u.statblock, u.name);
      if (!link) return;
      ev.preventDefault(); ev.stopPropagation();
      this.buttonMenu(link, { statblock: u.statblock, x: ev.clientX, y: ev.clientY });
      return;
    }
    ev.preventDefault(); ev.stopPropagation();
    const menu = new Menu();
    if ((this.settings.noButton ?? []).includes('ability:' + k)) {
      menu.addItem((i) => i.setTitle(`Put ${u.name}'s button back`).setIcon('undo-2').onClick(() => { void this.putBack('ability:' + k, u.name); }));
      menu.showAtPosition({ x: ev.clientX, y: ev.clientY }, el?.ownerDocument);
      (field(menu, 'dom') as HTMLElement | undefined)?.addClass?.('sfx-sb-menu');
      return;
    }
    menu.addItem((i) => i.setTitle(mine?.own ? `Change ${u.name}'s button…` : `Give ${u.name} a Use button…`).setIcon('zap').onClick(() => { void this.ownAbility(u); }));
    if (mine?.own) menu.addItem((i) => i.setTitle('Take its button away').setIcon('trash-2').onClick(() => { void (async () => {
      delete this.settings.abilities[k]; await this.save(); this.relink();
      new Notice(`Combat+: ${u.name} has no button now.`);
    })(); }));
    menu.showAtPosition({ x: ev.clientX, y: ev.clientY }, el?.ownerDocument);
    (field(menu, 'dom') as HTMLElement | undefined)?.addClass?.('sfx-sb-menu');
  }
  /** A taken-away button's key: 'spell:<name>' or 'ability:<name>'. */
  offKey(link: SpellLink): string { return (link.ability !== undefined ? 'ability:' : 'spell:') + this.abilityKey(link.name); }

  /**
   * A Cast, Use or Attack button right-clicked (or the name it stands in front of): change it in the cast window,
   * put it back as its text reads it, or take it away (from every statblock: right-click the name, or the settings,
   * to put it back).
   */
  buttonMenu(link: SpellLink, how: { statblock: HTMLElement; x: number; y: number }): void {
    this.peekButton(null, null);
    const k = this.abilityKey(link.name);
    const ability = link.ability !== undefined;
    const mine = ability ? this.settings.abilities[k] : undefined;
    const c = this.choiceOf(link);
    const saved = ability ? !!mine && !mine.own : !!(c?.entry && this.settings.remember[c.entry.key]);
    const what = link.attack || link.multi?.length ? 'Attack' : ability ? 'Use' : 'Cast';
    const menu = new Menu();
    menu.addItem((i) => i.setTitle(`${what} button: ${link.name}`).setIcon(link.attack || link.multi?.length ? 'sword' : ability ? 'zap' : 'sparkles').setDisabled(true));
    menu.addSeparator();
    menu.addItem((i) => i.setTitle(`Edit ${link.name}…`).setIcon('pencil').onClick(() => { void (async () => {
      if (mine?.own && link.ability !== undefined) { await this.ownAbility({ name: link.name, text: link.ability, statblock: how.statblock }); return; }
      if (!c) return;
      const m = new CastModal(this.app, this);
      await m.pick(c);
      m.casterToken = this.tokenOfStatblock(how.statblock)?.id;
      m.open();
    })(); }));
    if (saved) menu.addItem((i) => i.setTitle('Undo my changes (read from its text again)').setIcon('rotate-ccw').onClick(() => { void (async () => {
      if (ability) delete this.settings.abilities[k];
      if (c?.entry) delete this.settings.remember[c.entry.key];
      await this.save(); this.relink();
      new Notice(`Combat+: ${link.name} is read from its text again.`);
    })(); }));
    menu.addItem((i) => i.setTitle('Take its button away').setIcon('trash-2').onClick(() => { void this.takeAway(link); }));
    menu.showAtPosition({ x: how.x, y: how.y }, how.statblock.ownerDocument);
    (field(menu, 'dom') as HTMLElement | undefined)?.addClass?.('sfx-sb-menu');
  }

  /** A button taken away, from every statblock (a hand-given one: forgotten). */
  async takeAway(link: SpellLink): Promise<void> {
    const k = this.abilityKey(link.name), key = this.offKey(link);
    if (link.ability !== undefined && this.settings.abilities[k]?.own) delete this.settings.abilities[k];
    else if (!this.settings.noButton.includes(key)) this.settings.noButton.push(key);
    await this.save();
    this.names = null;
    for (const l of this.linkers.values()) { l.dropButtons((x) => this.offKey(x) === key); l.soon(); }
    new Notice(`Combat+: ${link.name} has no button now. Right-click its name to put it back${link.ability !== undefined ? '' : ' (or see Combat+’s settings: Buttons taken away)'}.`, 7000);
  }

  /** A button taken away, put back. */
  async putBack(key: string, name: string): Promise<void> {
    this.settings.noButton = this.settings.noButton.filter((x) => x !== key);
    await this.save();
    this.names = null; this.relink();
    new Notice(`Combat+: ${name} has its button back.`);
  }

  /** The cast window for an ability to give a button by hand: choose its shape, size and look, then Save. */
  private async ownAbility(u: { name: string; text: string; statblock: HTMLElement }): Promise<void> {
    const entry = this.ownEntry(u.name, u.text);
    const m = new CastModal(this.app, this);
    await m.pick({ key: entry.key, name: u.name, source: 'note', entry, ability: true });
    m.casterToken = this.tokenOfStatblock(u.statblock)?.id;
    m.open();
    if (!this.settings.abilities[this.abilityKey(u.name)]?.own) new Notice(`Combat+: choose how ${u.name} looks (its shape, size and range too), then Save: it gets a Use button in every statblock that has it.`, 8000);
  }
  /** A Multiattack's attacks put on its cast: one roll each, in turn (a creature's own attacks: not spells). */
  private withSequence(p: Pending, link: SpellLink): Pending {
    if (!link.multi?.length) return p;
    const seq: Step[] = [];
    const opt = (x: { name: string; text: string }): StepOpt | null => {
      const r = rollSpecOf(x.text); if (!r) return null;
      // animated attacks: each its own weapon's swing or shot
      const ranged = !!r.ranged || (r.short !== undefined && r.reach === undefined);
      const saved = this.settings.abilities[this.abilityKey(x.name)]?.file;
      const file = this.settings.attackAnims ? saved ? saved : this.attackFileFor(x.name, x.text, ranged, { shape: 'line', size: squares(6), width: square(), from: 'caster', lasting: false, target: 'bolt' })?.path : undefined;
      return { name: x.name, roll: { ...r, spell: false }, ...(file ? { file } : {}) };
    };
    for (const x of link.multi) {
      const alts = (x.alts ?? [x]).map(opt).filter((o): o is StepOpt => !!o);
      if (alts.length) seq.push(alts.length > 1 ? { ...alts[0], alts } : alts[0]);
    }
    return seq.length ? { ...p, plain: true, sequence: seq, roll: seq[0].roll } : p;
  }
  /** A saved ability's key: its name, any case. */
  abilityKey(name: string): string { return name.replace(/\s+/g, ' ').trim().toLowerCase(); }

  /**
   * For other plugins (Table Touch's combat panel): a creature's attacks and abilities as links, to cast with
   * castFromStatblock just as their statblock buttons do. `entries`: each its name and its text.
   */
  abilityLinks(entries: { name: string; text: string }[]): SpellLink[] { return abilityLinksOf(entries); }

  /** A spell clicked in a statblock: cast it (its creature as the caster), or Shift: open it in the cast window. */
  async castFromStatblock(link: SpellLink, how: { shift: boolean; statblock: HTMLElement; attackNo?: number }): Promise<void> {
    const tok = this.tokenOfStatblock(how.statblock);
    const c = this.choiceOf(link);
    if (!c) return;
    const m = new CastModal(this.app, this);
    await m.pick(c);
    if (how.shift) { m.casterToken = tok?.id; m.open(); return; }
    const p = this.withSequence(await m.pending(), link);
    // (a Pathfinder 2e Strike's second or third attack this turn, from its statblock's −5 / −10)
    if (how.attackNo) p.attackNo = how.attackNo;
    if (!this.atlasTab()) { new Notice('Combat+: open an Atlas map first.'); return; }
    this.leaveDmScreen(how.statblock);
    this.walkFrom = p.walk ? how.statblock : null;
    this.place(p, tok && this.mapOf(tok.tab) === this.mapOf(this.atlasTab()!) ? tok.id : undefined);
  }
  /** The statblock a moving ability was used from: its attack after the move is that statblock's. */
  private walkFrom: HTMLElement | null = null;
  /** A move to make once the rest of its ability has been placed (Wing Attack's fly after its buffet). */
  private walkNext: { tab: Tab; pending: Pending; token: string | undefined; statblock: HTMLElement | null } | null = null;
  /** The move after its ability, once nothing's being placed (it was placed, or stopped: the move can be stopped too). */
  private walkWhenFree(): void {
    const w = this.walkNext;
    if (!w || this.placing) return;
    this.walkNext = null;
    this.walkFrom = w.statblock;
    this.teleportCast(w.tab, w.pending, w.token, true);
  }

  /**
   * How fast a token's creature moves (game units): its statblock's Speed ("30 ft., fly 60 ft."), its flying, swimming,
   * climbing or burrowing one for `mode` when it has one; or six squares when it says none.
   */
  speedOf(tab: Tab, tokenId: string | undefined, mode?: Walk['mode']): number {
    // (one that states none: the collection's speed for such creatures, as Atlas's movement rules have it)
    const mv = this.collectionValue(tab, 'movement') as { speed?: unknown } | undefined;
    const fallback = typeof mv?.speed === 'number' && mv.speed > 0 ? mv.speed : squares(6);
    const tok = tokenId ? tab.store.getState()?.objects?.tokens?.[tokenId] as Record<string, unknown> | undefined : undefined;
    const texts: string[] = [];
    const path = typeof tok?.['statblockPath'] === 'string' ? tok['statblockPath'] : '';
    const f = path ? this.app.vault.getAbstractFileByPath(path) : null;
    if (f instanceof TFile) {
      const fm: Record<string, unknown> | undefined = this.app.metadataCache.getFileCache(f)?.frontmatter;
      for (const k of ['speed', 'speeds', 'movement']) if (fm?.[k] !== undefined) texts.push(typeof fm[k] === 'string' || typeof fm[k] === 'number' ? String(fm[k]) : JSON.stringify(fm[k]));
    }
    // (or the open statblock it was used from)
    const sb = this.walkFrom?.textContent ?? '';
    const said = /\bSpeed\b[\s:]*([^\n]{0,80})/i.exec(sb); if (said) texts.push(said[1]);
    for (const t of texts) {
      const one = (re: RegExp) => { const m = re.exec(t); return m ? toGame(Number(m[1]), m[2] ?? '') : 0; };
      const N = String.raw`(\d+(?:\.\d+)?)\s*-?\s*(ft\.?|feet|foot|'|m\b|meters?|metres?|yards?|yds?|squares?)?`;
      const wanted = mode ? one(new RegExp(String.raw`\b` + mode + String.raw`(?:ing)?\b["':\s]*` + N, 'i')) : 0;
      const walk = one(new RegExp(String.raw`^\s*["']?(?:walk(?:ing)?["':\s]*)?` + N, 'i')) || one(new RegExp(String.raw`\bwalk(?:ing)?\b["':\s]*` + N, 'i'));
      if (wanted > 0) return wanted;
      if (walk > 0) return walk;
    }
    return fallback;
  }

  /**
   * For 15 seconds, while the DM drags tokens or plays as usual: how smooth Atlas is (frames, long stalls), how
   * often its map changes and how long each change takes everyone listening, and how much of that is Combat+'s own
   * (each part of it timed). Shown in a window, to copy and send. Nothing is changed.
   */
  checkSlowness(): void {
    if (this.measuring) { new Notice('Combat+: already measuring.'); return; }
    this.measuring = true;
    const SECS = 15;
    new Notice(`Combat+: measuring for ${SECS} seconds. Drag tokens around now, as when it lags.`, 6000);
    const mine = new Map<string, { n: number; ms: number; worst: number }>();
    let depth = 0;
    const undo: (() => void)[] = [];
    const self = this as unknown as Record<string, unknown>;
    // Combat+'s own parts, timed
    for (const k of ['frame', 'chores', 'paintSelection', 'watchAtlasPlacing', 'syncAreas', 'syncLights', 'catchPending', 'syncConditions', 'paintCaught', 'paintPopover', 'paintRounds', 'hideMarkers', 'syncWalls', 'syncMade', 'bars', 'linkStatblocks', 'hook', 'indexSpells', 'indexVault', 'noteEntry']) {
      const f = self[k]; if (typeof f !== 'function') continue;
      const had = Object.prototype.hasOwnProperty.call(self, k);
      self[k] = function (this: unknown, ...a: unknown[]) {
        const t0 = performance.now(); depth++;
        try { return (f as (...x: unknown[]) => unknown).apply(this, a); } finally {
          depth--; const d = performance.now() - t0; const e = mine.get(k) ?? { n: 0, ms: 0, worst: 0 }; e.n++; e.ms += d; e.worst = Math.max(e.worst, d); mine.set(k, e);
        }
      };
      undo.push(() => { if (had) self[k] = f; else delete self[k]; });
    }
    for (const l of this.linkers.values()) {
      const o = l as unknown as Record<string, unknown>; const f = o['scan']; if (typeof f !== 'function') continue;
      o['scan'] = function (this: unknown, ...a: unknown[]) { const t0 = performance.now(); depth++; try { return (f as (...x: unknown[]) => unknown).apply(this, a); } finally { depth--; const d = performance.now() - t0; const e = mine.get('statblock buttons') ?? { n: 0, ms: 0, worst: 0 }; e.n++; e.ms += d; e.worst = Math.max(e.worst, d); mine.set('statblock buttons', e); } };
      undo.push(() => { o['scan'] = f; });
    }
    // Atlas's map changes: how many (its own actions change it without going through setState, so it's listened to)
    const store = { n: 0, tokens: 0, ownWrites: 0 };
    for (const t of this.atlasTabs()) {
      if (typeof t.store.subscribe !== 'function') continue;
      const off = t.store.subscribe((now: unknown, before: unknown) => {
        store.n++; if (depth > 0) store.ownWrites++;
        if ((now as AtlasState | undefined)?.objects?.tokens !== (before as AtlasState | undefined)?.objects?.tokens) store.tokens++;
      });
      undo.push(() => { if (typeof off === 'function') off(); });
    }
    // notes changing in the vault (Atlas saving, a character synced): each makes add-ons look at the vault again
    let vaultChanges = 0;
    const onChange = () => { vaultChanges++; };
    this.app.metadataCache.on('changed', onChange);
    undo.push(() => this.app.metadataCache.off('changed', onChange));
    // how smooth: frames and long stalls (anything at all over 50 ms)
    const frames: number[] = []; let last = performance.now(), raf = 0;
    const tick = (now: number) => { frames.push(now - last); last = now; raf = window.requestAnimationFrame(tick); };
    raf = window.requestAnimationFrame(tick);
    const stalls: number[] = [];
    let po: PerformanceObserver | null = null;
    try { po = new PerformanceObserver((list) => { for (const e of list.getEntries()) stalls.push(e.duration); }); po.observe({ type: 'longtask', buffered: false }); } catch { po = null; }
    window.setTimeout(() => {
      window.cancelAnimationFrame(raf); po?.disconnect();
      for (const u of undo.reverse()) { try { u(); } catch { /* gone */ } }
      this.measuring = false;
      const ms = (n: number) => `${Math.round(n)} ms`;
      const slow = frames.filter((f) => f > 50);
      const ownTotal = mine.get('frame')?.ms ?? 0;
      const choresTotal = mine.get('chores')?.ms ?? 0;
      const ours = ownTotal + (this.effects.length ? 0 : choresTotal) + (mine.get('statblock buttons')?.ms ?? 0) + (mine.get('linkStatblocks')?.ms ?? 0) + (mine.get('indexSpells')?.ms ?? 0) + (mine.get('indexVault')?.ms ?? 0) + (mine.get('noteEntry')?.ms ?? 0);
      const st = this.atlasTab()?.store.getState?.();
      const count = (o: unknown) => o && typeof o === 'object' ? Object.keys(o).length : 0;
      const out: string[] = [
        `Combat+ ${this.manifest.version}: ${SECS} seconds measured.`,
        `Map: ${count(st?.objects?.tokens)} tokens, ${count(st?.objects?.lights)} lights, ${count(st?.objects?.walls)} walls, ${count(st?.objects?.measures)} areas; Combat+ effects: ${this.effects.length}.`,
        '',
        `Smoothness: ${frames.length} frames (${(frames.length / SECS).toFixed(0)} a second); ${slow.length} took over 50 ms, the worst ${ms(Math.max(0, ...frames))}.`,
        `Long stalls (anything over 50 ms): ${po ? `${stalls.length}, ${ms(stalls.reduce((a, b) => a + b, 0))} in all, the worst ${ms(Math.max(0, ...stalls))}` : 'can\'t be measured here'}.`,
        `Atlas's map changed ${store.n} times (${store.tokens} of them tokens); Combat+ made ${store.ownWrites} of those changes (its lights, areas and walls following what moved).`,
        `Notes changed in the vault: ${vaultChanges} (Atlas saving, a character synced, a pip pressed: each makes add-ons look at the vault again).`,
        '',
        `Combat+'s own time: about ${ms(ours)} in ${SECS} seconds (${(ours / (SECS * 10)).toFixed(1)}% of the time).`,
        ...[...mine.entries()].sort((a, b) => b[1].ms - a[1].ms).filter(([, e]) => e.n).map(([k, e]) => `  ${k}: ${e.n} times, ${ms(e.ms)} (the worst ${e.worst.toFixed(1)} ms)`),
        '',
        ours > 0.15 * Math.max(1, stalls.reduce((a, b) => a + b, 0)) && ours > 300
          ? 'Combat+ takes a fair share of the time: send this to whoever looks after it.'
          : stalls.length || slow.length > frames.length / 10
            ? 'Atlas is slow here, but most of the time isn\'t Combat+\'s. Try again with other add-ons off (one at a time) to find which.'
            : 'No real slowness was measured. Try again while it lags.',
      ];
      const text = out.join('\n');
      const m = new Modal(this.app);
      m.titleEl.setText('Combat+: what slows Atlas down');
      m.contentEl.createEl('pre', { text, cls: 'sfx-explain' });
      new Setting(m.contentEl).addButton((b) => b.setButtonText('Copy').setCta().onClick(() => { void navigator.clipboard.writeText(text).then(() => new Notice('Combat+: copied.')); }));
      m.open();
    }, SECS * 1000);
  }
  private measuring = false;

  /**
   * Why a statblock's entries have (or don't have) their buttons: every open statblock, each entry, with the
   * settings and the token that decide it. Shown in a window, to copy and send.
   */
  explainStatblocks(): void {
    this.linkStatblocks();
    for (const l of this.linkers.values()) l.scan();
    const out: string[] = [
      `Combat+ ${this.manifest.version}: rolling ${this.settings.rolling ? 'on' : 'off'} (for ${this.settings.rollWho === 'npcs' ? 'NPCs only' : 'everyone'}); animations for attacks ${this.settings.attackAnims ? 'on' : 'off'}.`,
    ];
    let n = 0;
    for (const l of this.linkers.values()) for (const e of l.explain()) {
      n++;
      const k = this.tokenOfStatblock(e.statblock);
      const who = k ? `${String((k.tab.store.getState()?.objects?.tokens?.[k.id] as { name?: string } | undefined)?.name ?? k.id)}${this.isPC(k.tab, k.id) ? ' (a player character)' : ''}` : 'no token found for it';
      out.push('', `${e.name}: its token ${who}`, ...e.lines.map((x) => `  - ${x}`));
    }
    if (!n) out.push('', 'No statblock is open. Open one (hover a token with Ctrl, or open its note), then run this again.');
    const text = out.join('\n');
    const m = new Modal(this.app);
    m.titleEl.setText('Combat+: the buttons on open statblocks');
    m.contentEl.createEl('pre', { text, cls: 'sfx-explain' });
    new Setting(m.contentEl).addButton((b) => b.setButtonText('Copy').setCta().onClick(() => { void navigator.clipboard.writeText(text).then(() => new Notice('Combat+: copied.')); }));
    m.open();
  }

  // ── Atlas's DM screen: a cast from one of its statblocks shows the map, and the screen comes back once done ──
  /** The note of a statblock on the DM screen (Atlas keeps each there by its note: React's key of its place). */
  private dmScreenPath(sb: HTMLElement): string | undefined {
    const item = sb.closest('.atlas-dm-statblock-feed-item'); if (!item) return undefined;
    const fk = Object.keys(item).find((k) => k.startsWith('__reactFiber$'));
    let fiber = fk ? field(item, fk) : undefined;
    for (let i = 0; fiber && i < 6; i++) {
      const props = field(fiber, 'memoizedProps');
      const path = field(props, 'path');
      if (typeof path === 'string' && path) return path;
      if (i === 0) { const key = field(fiber, 'key'); if (typeof key === 'string' && /\.md$/i.test(key)) return key.replace(/^\.\$/, ''); }
      fiber = field(fiber, 'child');
    }
    return undefined;
  }
  /** Told once (each time Obsidian starts) that a player character's cast isn't rolled. */
  private toldPlayers = false;
  /** Where to go back to once a cast from the DM screen is done: its map's tab, and the cards the cast made. */
  private dmReturn: { tab: Tab; cards: Set<string>; quiet: number } | null = null;
  /** A cast from a statblock on the DM screen: the screen's put away, so the map shows (back once it's done). */
  private leaveDmScreen(sb: HTMLElement): void {
    if (!sb.closest('.atlas-dm-statblock-feed-item, .atlas-dm-screen')) return;
    const t = this.atlasTabs().find((x) => x.leaf.view.containerEl.contains(sb)) ?? this.atlasTab();
    const st = t?.store.getState?.();
    if (!t || !st?.isDMScreenOpen || typeof st.setDMScreenOpen !== 'function') return;
    st.setDMScreenOpen(false);
    this.dmReturn = { tab: t, cards: new Set(), quiet: 0 };
  }
  /**
   * Back to the DM screen once nothing's left to do there: no spell being aimed, and every card the cast made
   * applied (or with nothing to apply) or closed; a moment later, to see it land. Opened again by you: done.
   */
  private backToDmScreen(): void {
    const r = this.dmReturn; if (!r) return;
    const st = r.tab.store.getState?.();
    if (!st || st.isDMScreenOpen || !r.tab.canvas.isConnected) { this.dmReturn = null; return; }
    const busy = !!this.placing || [...r.cards].some((id) => { const c = this.settings.caught.find((x) => x.id === id); return !!c?.roll && !this.cardDone(c); });
    if (busy) { r.quiet = 0; return; }
    if (!r.quiet) { r.quiet = Date.now(); return; }
    if (Date.now() - r.quiet < 1500) return;
    this.dmReturn = null;
    st.setDMScreenOpen?.(true);
  }

  /**
   * A statblock's Cast button: a menu of the caster and the spell's range, the way it's cast (the map takes it
   * from there), and the cast window.
   */
  async statblockMenu(link: SpellLink, how: { statblock: HTMLElement; x: number; y: number }): Promise<void> {
    const tok = this.tokenOfStatblock(how.statblock);
    const c = this.choiceOf(link);
    if (!c) return;
    const m = new CastModal(this.app, this);
    await m.pick(c);
    const p = this.withSequence(await m.pending(), link);
    const tab = this.atlasTab();
    const here = tok && tab && this.mapOf(tok.tab) === this.mapOf(tab) ? tok : null;
    const who = here ? this.tokenName(here.tab, here.id) : null;
    const range = p.range && p.range > 0 ? `${p.range} ${unitLabel()}` : '';
    this.peekButton(null, null);
    // pressed again (its menu open, or just shut by this very press): cast straight away, its usual way
    const key = `${link.key}|${link.name}`, last = this.sbMenu;
    if (last && last.key === key && (last.open || Date.now() - last.hidden < 600)) {
      this.sbMenu = null;
      if (last.open) last.menu.hide();
      if (!this.atlasTab()) { new Notice('Combat+: open an Atlas map first.'); return; }
      this.leaveDmScreen(how.statblock);
      this.place(p, here?.id);
      return;
    }
    const menu = new Menu();
    const mine = { key, open: true, hidden: 0, menu };
    this.sbMenu = mine;
    menu.onHide(() => { mine.open = false; mine.hidden = Date.now(); });
    // what it is, first (the statblock may be gone by the time you pick: one opened by hovering a token)
    const attack = !!link.attack || !!link.multi?.length;
    // (its name: pressed, as pressing the button again: cast its usual way)
    const go = () => {
      if (!this.atlasTab()) { new Notice('Combat+: open an Atlas map first.'); return; }
      this.leaveDmScreen(how.statblock);
      this.place(p, here?.id);
    };
    menu.addItem((i) => i.setTitle(`${attack ? 'Attack' : link.ability !== undefined ? 'Use' : 'Cast'}: ${link.name}`).setIcon(attack ? 'sword' : link.ability !== undefined ? 'zap' : 'sparkles').onClick(go));
    menu.addItem((i) => i.setTitle([who ? `By ${who}` : 'No caster on the map', range].filter(Boolean).join('   ·   ')).setIcon('user').setDisabled(true));
    menu.addSeparator();
    menu.addItem((i) => i.setTitle(castWord(p, who)).setIcon('wand-sparkles').onClick(go));
    // its animation once on the caster, aimed at no one (a flourish: the DM deals with what it does)
    // (not a plain attack: there's nothing to see)
    if (!p.plain) menu.addItem((i) => {
      i.setTitle('Cast with no target').setIcon('sparkle').setDisabled(!here);
      if (here) i.onClick(() => { this.leaveDmScreen(how.statblock); this.castOnCaster(p, here.tab, here.id); });
    });
    // a creature to cast it on, straight from the list (in range of the caster, nearest first)
    const a = p.area;
    if (a.target && !a.self && tab) {
      // (a bolt from a caster not on the map: only those not on it either, where nothing's drawn)
      const all = this.targetsFor(tab, p, here?.id).filter((k) => a.target !== 'bolt' || here || k.tokenless);
      // those on the map, nearest first, up to 12; then every one in the initiative tracker with no token (never cut off)
      const max = 12;
      const onMap = all.filter((k) => !k.tokenless), off = all.filter((k) => k.tokenless);
      const list = [...onMap.slice(0, max), ...off];
      if (list.length) {
        menu.addSeparator();
        for (const k of list) {
          menu.addItem((i) => i.setTitle(k.tokenless ? `${k.name}   ·   in initiative, no token` : k.ft === null ? k.name : `${k.name}   ·   ${k.ft} ${unitLabel()}`).setIcon(k.tokenless ? 'swords' : 'crosshair').onClick(() => { this.leaveDmScreen(how.statblock); this.castOnTarget(tab, p, k.id, here?.id); }));
        }
        if (onMap.length > max) menu.addItem((i) => i.setTitle(`${onMap.length - max} more: click them on the map`).setDisabled(true));
        menu.addSeparator();
      } else if (here && p.range) {
        menu.addItem((i) => i.setTitle(`No one within ${p.range} ${unitLabel()}`).setIcon('crosshair').setDisabled(true));
      }
    }
    if (!p.plain || (this.settings.attackAnims && link.attack && !link.multi?.length)) menu.addItem((i) => i.setTitle(p.plain ? 'Edit animation…' : 'Edit look…').setIcon('palette').onClick(() => { m.casterToken = tok?.id; m.open(); }));
    menu.showAtPosition({ x: how.x, y: how.y }, how.statblock.ownerDocument);
    (field(menu, 'dom') as HTMLElement | undefined)?.addClass?.('sfx-sb-menu');
  }

  /** The statblock button's menu last opened (pressed again: it casts). */
  private sbMenu: { key: string; open: boolean; hidden: number; menu: Menu } | null = null;
  private peekSeq = 0;

  /**
   * The pointer over a statblock's Cast or Use button: a small card beside it of what it will look like (its
   * animation playing, or its area's shape in its colour), its area and look. Off it (null): gone.
   */
  peekButton(link: SpellLink | null, how: { statblock: HTMLElement; rect: DOMRect } | null): void {
    const seq = ++this.peekSeq;
    for (const d of this.docs()) d.querySelectorAll('.sfx-sb-peek').forEach((el) => el.remove());
    document.querySelectorAll('.sfx-sb-peek').forEach((el) => el.remove());
    if (!link || !how) return;
    // a plain attack or save has no look to show
    if (link.ability !== undefined && !this.settings.abilities[this.abilityKey(link.name)]?.own && abilityEntry(link.name, link.ability)?.plain) return;
    window.setTimeout(() => { void (async () => {
      if (seq !== this.peekSeq) return;
      const c = this.choiceOf(link); if (!c) return;
      const m = new CastModal(this.app, this);
      await m.pick(c);
      if (seq !== this.peekSeq || !how.statblock.isConnected) return;
      const v = m.view();
      const doc = how.statblock.ownerDocument, win = doc.defaultView ?? window;
      const card = doc.body.createDiv({ cls: 'sfx-sb-peek' });
      const art = card.createDiv({ cls: 'sfx-peek-art' });
      const ef = v.file ? this.files.find((f) => f.path === v.file) : undefined;
      const tf = v.file ? this.app.vault.getAbstractFileByPath(v.file) : null;
      const lookColour = v.look && v.look in LOOK_COLOURS ? LOOK_COLOURS[v.look as AreaLook] : v.colour;
      if (ef?.remote) { if (ef.thumb) { const i = art.createEl('img'); i.src = ef.thumb; i.onerror = () => i.remove(); } }
      else if (tf instanceof TFile && ef?.video) { const vid = art.createEl('video'); vid.muted = true; vid.loop = true; vid.autoplay = true; vid.src = this.app.vault.getResourcePath(tf); void vid.play()?.catch?.(() => undefined); }
      else if (tf instanceof TFile) { const i = art.createEl('img'); i.src = this.app.vault.getResourcePath(tf); }
      else {
        // no animation: its area's shape, in its colour
        const sh = art.createDiv({ cls: `sfx-peek-shape is-${v.area.target ? 'emanation' : v.area.shape}` });
        sh.setCssProps({ '--sfx-peek': lookColour });
      }
      const text = card.createDiv({ cls: 'sfx-peek-text' });
      text.createDiv({ cls: 'sfx-peek-name', text: v.name });
      text.createDiv({ cls: 'sfx-peek-line', text: describe(v.area) + (v.area.lasting ? ' · stays' : '') });
      const bits = [v.look && v.look in LOOK_NAMES ? `${LOOK_NAMES[v.look as AreaLook]} look` : '', ef ? ef.name.replace(/_\d+x\d+$/, '').replace(/_/g, ' ') : 'No animation (drawn as its area)'].filter(Boolean);
      text.createDiv({ cls: 'sfx-peek-line sfx-muted', text: bits.join(' · ') });
      const sw = text.createDiv({ cls: 'sfx-peek-swatch' }); sw.setCssProps({ '--sfx-peek': lookColour });
      // beside the button, kept on screen
      const w = 260, h = 96;
      const left = Math.max(8, Math.min(how.rect.right + 10, win.innerWidth - w - 8));
      const top = Math.max(8, Math.min(how.rect.top - 8, win.innerHeight - h - 8));
      card.setCssStyles({ left: `${Math.round(left)}px`, top: `${Math.round(how.rect.right + 10 + w > win.innerWidth ? how.rect.bottom + 8 : top)}px` });
    })(); }, 220);
  }

  /** A spell's animation played once on its caster, at no one. */
  castOnCaster(p: Pending, t: Tab, token: string): void {
    const at = this.tokenOf(t, token); if (!at) return;
    this.cast({ id: uid(), map: this.mapOf(t), name: p.name, shape: 'emanation', size: 0, on: true, token, at: { x: at.x, y: at.y }, colour: p.colour, ...(p.colour2 ? { colour2: p.colour2 } : {}), ...(p.alpha ? { alpha: p.alpha } : {}), ...(p.file ? { file: p.file } : {}), lasting: false, started: Date.now() });
  }

  // ── spell Bases ──
  /** Reads every chosen Base (again), live: its notes are spells. */
  async startBases(): Promise<void> {
    for (const r of this.readers) r.stop();
    this.readers = []; this.baseNotes.clear(); this.baseState.clear();
    const respell = () => { window.clearTimeout(this.timers.rb); this.timers.rb = window.setTimeout(() => this.indexSpells(true), 300); };
    for (const path of this.settings.bases) {
      const r = new BaseReader(this.app, path, (paths) => { this.baseNotes.set(path, paths); respell(); });
      this.readers.push(r);
      this.baseState.set(path, await r.start());
    }
    respell();
  }

  /** A token on the map by its id: its name and the note it's linked to. */
  tokenById(t: Tab, id: string): { name?: string; statblockPath?: string } | undefined {
    const tok = t.store.getState()?.objects?.tokens?.[id] as { name?: unknown; statblockPath?: unknown } | undefined;
    return tok ? { ...(typeof tok.name === 'string' ? { name: tok.name } : {}), ...(typeof tok.statblockPath === 'string' ? { statblockPath: tok.statblockPath } : {}) } : undefined;
  }
  /** Whether a note's text says this (false: no such note, or it can't be read). */
  async notesSay(path: string, what: RegExp): Promise<boolean> {
    const f = this.app.vault.getAbstractFileByPath(path.replace(/^\/+/, ''));
    if (!(f instanceof TFile)) return false;
    try { return what.test(await this.app.vault.cachedRead(f)); } catch { return false; }
  }

  async save(): Promise<void> {
    this.names = null;                                             // saved spells may have changed
    this.settings.lasting = this.effects.filter((e) => e.lasting);
    await this.saveData(this.settings);
  }
  private saveSoon(): void { if (this.saveTimer) window.clearTimeout(this.saveTimer); this.saveTimer = window.setTimeout(() => { this.saveTimer = null; void this.save(); }, 600); }

  // ── the spell list and the effect files ──
  storageFolder(): string { return (this.settings.storage || 'Spell Storage').trim().replace(/^\/+|\/+$/g, '') || 'Spell Storage'; }

  /** A link in a note's property as a vault path: the file it finds, or a path to a JB2A file not downloaded yet. */
  resolver(from: string): (link: string) => string | null {
    const mc = this.app.metadataCache;
    return (link: string) => mc.getFirstLinkpathDest(link, from)?.path ?? (this.app.vault.getAbstractFileByPath(link) || this.files.some((f) => f.path === link) ? link : null);
  }

  /** The spells: notes with saved effect defaults (anywhere), the chosen Bases' notes, and (if wanted) other spell notes. */
  indexSpells(keep = false): void {
    // (`keep`: a note changed in the vault, so what's unchanged is kept as read; else, all read afresh)
    if (!keep) { this.noteRead.clear(); this.abilitiesRead.clear(); this.abilityPaths = ''; }
    const mc = this.app.metadataCache;
    const inBases = new Set([...this.baseNotes.values()].flat());
    const stored: StoredSpell[] = [];
    const notes: Choice[] = [];
    const creatures: string[] = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      const cache = mc.getFileCache(f);
      const fm: Record<string, unknown> | null = cache?.frontmatter ?? null;
      const tags = (cache?.tags ?? []).map((t) => t.tag);
      // a creature's statblock is never a spell (its abilities are listed apart)
      if (looksLikeStatblock(fm, tags)) { if (inBases.has(f.path) || this.settings.noteSpells) creatures.push(f.path); continue; }
      // nor is a magic item or weapon ("Reliquary of Holy Memories (Very Rare)")
      if (looksLikeItem(fm, tags)) continue;
      if (isStored(fm)) {
        stored.push(storedFrom(f.path, fm ?? {}, this.resolver(f.path)));
      } else if (inBases.has(f.path) || (this.settings.noteSpells && looksLikeSpell(fm, (cache?.tags ?? []).map((t) => t.tag)))) {
        const name = String(fm?.['name'] ?? f.basename);
        const c: Choice = { key: 'note:' + f.path, name, source: 'note', notePath: f.path };
        // (read before and unchanged since: as it was read, without reading it again)
        const was = this.noteRead.get(f.path);
        if (was && was.mtime === changedAt(f) && was.mtime !== undefined) c.entry = was.entry;
        notes.push(c);
      }
    }
    stored.sort((a, b) => byName.compare(a.name, b.name));
    this.stored = stored;
    this.noteChoices = notes;
    this.creatureNotes = creatures;
    this.namesChanged();
    void this.readNotes(notes).then(() => this.readAbilities(notes));
  }

  /**
   * The abilities with an area in creatures' statblock notes (their actions, traits, bonus actions, reactions,
   * legendary and lair actions), each named for itself ("Fire Breath", "Adult Red Dragon" its owner). Notes that
   * turned out to be statblocks only when read (a statblock block in their text) are among them, not the spells.
   */
  private async readAbilities(notes: Choice[]): Promise<void> {
    const paths = [...this.creatureNotes];
    const run = ++this.abilityRun;
    const found = notes.filter((c) => !!c.notePath && this.statblockBodies.has(c.notePath));
    for (const c of found) if (c.notePath && !paths.includes(c.notePath)) paths.push(c.notePath);
    if (found.length) this.noteChoices = this.noteChoices.filter((c) => !found.includes(c));
    const out: Choice[] = [];
    // (nothing read again and the same creatures: the list as it was, not sorted again)
    let fresh = false;
    const LISTS = ['traits', 'actions', 'bonus_actions', 'reactions', 'legendary_actions', 'lair_actions', 'mythic_actions', 'regional_effects', 'spells_and_actions'];
    for (const path of paths) {
      if (run !== this.abilityRun) return;
      const f = this.app.vault.getAbstractFileByPath(path); if (!(f instanceof TFile)) continue;
      const was = this.abilitiesRead.get(path);
      if (was && was.mtime !== undefined && was.mtime === changedAt(f)) { out.push(...was.out); continue; }
      fresh = true;
      const mine: Choice[] = [];
      const fm = (this.app.metadataCache.getFileCache(f)?.frontmatter ?? {}) as Record<string, unknown>;
      let text = ''; try { text = await this.app.vault.cachedRead(f); } catch { continue; }
      let fence: Record<string, unknown> = {};
      const m = /```statblock[^\n]*\n([\s\S]*?)```/.exec(text);
      if (m) { try { const y: unknown = parseYaml(m[1]); if (y && typeof y === 'object') fence = y as Record<string, unknown>; } catch { /* not YAML */ } }
      const all = { ...fm, ...fence };
      const owner = String(all['name'] ?? f.basename);
      const seen = new Set<string>();
      for (const key of LISTS) {
        const list = all[key]; if (!Array.isArray(list)) continue;
        for (const it of list) {
          if (!it || typeof it !== 'object') continue;
          const o = it as Record<string, unknown>;
          const raw = String(o['name'] ?? '').trim(); const desc = String(o['desc'] ?? o['description'] ?? o['entries'] ?? '');
          const name = raw.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[.:]\s*$/, '').trim();
          if (!name || seen.has(name.toLowerCase())) continue;
          const entry = abilityEntry(name, desc); if (!entry || entry.plain) continue;
          seen.add(name.toLowerCase());
          mine.push({ key: `${entry.key}@${path}`, name, source: 'note', entry, ability: true, owner, notePath: path });
        }
      }
      this.abilitiesRead.set(path, { mtime: changedAt(f), out: mine });
      out.push(...mine);
    }
    const sig = paths.join('\n');
    if (!fresh && sig === this.abilityPaths) return;
    this.abilityPaths = sig;
    out.sort((a, b) => byName.compare(a.name, b.name) || byName.compare(a.owner ?? '', b.owner ?? ''));
    this.ownAbilities = out;
    this.joinAbilities();
  }
  /** Creatures' abilities from your notes, and (built-in SRD on) the SRD's creatures', where you have none of that creature. */
  private ownAbilities: Choice[] = [];
  private srdAbilities: Choice[] = [];
  private joinAbilities(): void {
    const mine = new Set(this.ownAbilities.map((c) => (c.owner ?? '').toLowerCase()));
    const srd = this.srdHere() ? this.srdAbilities.filter((c) => !mine.has((c.owner ?? '').toLowerCase())) : [];
    this.abilityChoices = [...this.ownAbilities, ...srd].sort((a, b) => byName.compare(a.name, b.name) || byName.compare(a.owner ?? '', b.owner ?? ''));
    this.namesChanged();
  }
  /**
   * What each note was read as, by its path, while it is unchanged (its time of change the same): a spell note's
   * entry, a creature's abilities. Any note changing in the vault (a map saved, a character synced, a pip pressed)
   * looks at the vault again, and only what changed is read again: reading every spell and creature each time
   * stalled Atlas for seconds with a big bestiary.
   */
  private noteRead = new Map<string, { mtime: number | undefined; entry: SpellEntry }>();
  private abilitiesRead = new Map<string, { mtime: number | undefined; out: Choice[] }>();
  private abilityPaths = '';
  /** Notes found to hold a statblock block when their text was read. */
  private statblockBodies = new Set<string>();
  private abilityRun = 0;

  /** Reads the spell notes' text, so the cast window knows which have an area (and their light) before one is picked. */
  private async readNotes(notes: Choice[]): Promise<void> {
    for (const c of notes) { if (this.noteChoices !== notes) return; await this.noteEntry(c); }
    this.namesChanged();
  }
  private storedChoices = new Map<string, Choice>();

  /** Every spell the cast window offers: stored ones first, then spell notes (one per name). */
  choices(): Choice[] {
    const seen = new Set<string>();
    const out: Choice[] = [];
    const add = (c: Choice) => { const k = c.name.trim().toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push(c); };
    const byName = new Map(this.noteChoices.filter((n) => n.entry).map((n) => [n.name.trim().toLowerCase(), n.entry!]));
    for (const st of this.stored) {
      const c = (this.storedChoices.get(st.path)?.stored === st ? this.storedChoices.get(st.path) : null) ?? { key: 'stored:' + st.path, name: st.name, source: 'stored' as const, stored: st, notePath: st.path };
      const entry = c.entry ?? byName.get(st.name.trim().toLowerCase()); if (entry) c.entry = entry;
      this.storedChoices.set(st.path, c); add(c);
    }
    for (const n of this.noteChoices) add(n);
    // the SRD's, where you have none of that name
    if (this.srdHere()) for (const c of this.srdChoices) add(c);
    return out;
  }

  /** A picker of the SRD's creatures (its edition's), or all of them: written as Atlas statblock notes. */
  async pickSrdCreatures(): Promise<void> {
    const book = (await loadSrd())[this.settings.srdEdition];
    const ALL = `All ${Object.keys(book.monsters).length} creatures`;
    const m = new SrdPicker(this.app, [ALL, ...Object.keys(book.monsters)], (n) => { void this.writeSrd('monsters', n === ALL ? undefined : [n]).then((k) => new Notice(k ? `Combat+: ${k === 1 && n !== ALL ? n : `${k} creatures`} added to ${this.settings.srdFolder}.` : 'Combat+: already in your vault.')); });
    m.setPlaceholder(`An SRD creature (${book.source}) to add as an Atlas statblock note`);
    m.open();
  }

  /** The built-in SRD spells (its edition's), read as spell notes are. */
  srdChoices: Choice[] = [];
  private srdRun = 0;
  /** The built-in SRD spells read again (on, off, or another edition). */
  async readSrd(): Promise<void> {
    const run = ++this.srdRun;
    if (!this.settings.srdSpells) { this.srdChoices = []; this.srdAbilities = []; this.joinAbilities(); return; }
    let book; try { book = (await loadSrd())[this.settings.srdEdition]; } catch (e) { console.error('Combat+: the built-in SRD could not be read', e); return; }
    if (run !== this.srdRun || !book) return;
    const out: Choice[] = [];
    for (const [name, md] of Object.entries(book.spells)) {
      const { fm, text } = splitNote(md, parseYaml);
      const entry = spellFromNote(`srd/${this.settings.srdEdition}/${name}.md`, { ...fm, name }, text);
      out.push({ key: `srd:${this.settings.srdEdition}:${name.toLowerCase()}`, name, source: 'note', entry, srd: true });
    }
    this.srdChoices = out;
    // its creatures' abilities with an area (a breath, an aura, a burst): castable from the cast window too
    const abil: Choice[] = [];
    for (const [owner, md] of Object.entries(book.monsters)) {
      const { fm } = splitNote(md, parseYaml);
      for (const key of ['traits', 'actions', 'bonus_actions', 'reactions', 'legendary_actions']) {
        const list = fm[key]; if (!Array.isArray(list)) continue;
        for (const it of list) {
          const o = (it ?? {}) as Record<string, unknown>;
          const name = String(o['name'] ?? '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
          const entry = name ? abilityEntry(name, String(o['desc'] ?? '')) : null; if (!entry || entry.plain) continue;
          abil.push({ key: `${entry.key}@srd/${this.settings.srdEdition}/${owner}`, name, source: 'note', entry, ability: true, owner, srd: true });
        }
      }
    }
    this.srdAbilities = abil;
    this.joinAbilities();
  }

  /**
   * The SRD's notes written into the vault (`kind`: its spells or its creatures; `names`: just these), under the SRD
   * folder; notes already there are left as they are. The number written.
   */
  async writeSrd(kind: 'spells' | 'monsters', names?: string[]): Promise<number> {
    const book = (await loadSrd())[this.settings.srdEdition];
    const root = (this.settings.srdFolder.trim() || 'Combat+ SRD').replace(/\/+$/, '');
    const folder = `${root}/${kind === 'spells' ? 'Spells' : 'Bestiary'} (${book.source})`;
    const vault = this.app.vault;
    for (const p of [root, folder]) if (!vault.getAbstractFileByPath(p)) await vault.createFolder(p);
    let n = 0;
    for (const [name, md] of Object.entries(book[kind])) {
      if (names && !names.includes(name)) continue;
      const path = `${folder}/${noteName(name)}.md`;
      if (vault.getAbstractFileByPath(path)) continue;
      await vault.create(path, md); n++;
    }
    return n;
  }

  /** A spell note's text, read when it is picked. */
  async noteEntry(c: Choice): Promise<SpellEntry | null> {
    if (c.entry) return c.entry;
    const f = c.notePath ? this.app.vault.getAbstractFileByPath(c.notePath) : null;
    if (!(f instanceof TFile)) return null;
    const fm: Record<string, unknown> | null = this.app.metadataCache.getFileCache(f)?.frontmatter ?? null;
    const body = await this.app.vault.cachedRead(f);
    if (looksLikeStatblock(fm, [], body) || looksLikeItem(fm, [], body)) { this.statblockBodies.add(f.path); return null; }
    c.entry = spellFromNote(f.path, fm, body);
    this.noteRead.set(f.path, { mtime: changedAt(f), entry: c.entry });
    return c.entry;
  }

  /** Saves a spell's defaults onto its own note's properties (a note in the folder for your own effects, for one without). */
  async storeSpell(c: { name: string; stored?: StoredSpell; entry?: SpellEntry; notePath?: string }, d: { area: Area; file?: string | undefined; colour?: string | undefined; colour2?: string | undefined; motion?: string | undefined; more?: More | undefined; alpha?: number | undefined; attach?: boolean | undefined; light?: EffectLight | null | undefined; menu?: boolean | undefined; range?: number | undefined; conditions?: string[] | undefined; teleport?: number | undefined; look?: string | undefined; atlas?: AtlasChoices | undefined; drawn?: DrawnChoice | undefined; roll?: RollSpec | null | undefined }): Promise<string> {
    const vault = this.app.vault;
    let file: TFile | null = null;
    // the spell's own note (a stored one, or the one its Base or the vault shows)
    for (const p of [c.stored?.path, c.notePath]) { const f = p ? vault.getAbstractFileByPath(p) : null; if (!file && f instanceof TFile) file = f; }
    if (!file) {
      // an effect of your own: a note in the folder for new spell notes, shown by that folder's Base
      const folder = this.storageFolder();
      if (!vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
      const base = `${folder}/${folder.split('/').pop()}.base`;
      if (!vault.getAbstractFileByPath(base)) await vault.create(base, baseFile(folder));
      if (!this.settings.bases.includes(base)) { this.settings.bases = [...this.settings.bases, base]; await this.save(); void this.startBases(); }
      let path = `${folder}/${noteName(c.name)}.md`;
      for (let i = 2; vault.getAbstractFileByPath(path); i++) path = `${folder}/${noteName(c.name)} ${i}.md`;
      const text = c.entry?.descFull ? `\n${c.entry.descFull.trim()}\n` : '\n';
      file = await vault.create(path, `---\nname: ${JSON.stringify(c.name)}\n---\n${text}`);
    }
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => writeDefaults(fm, d));
    // known at once (Obsidian reads the note's properties again in a moment)
    const fm: Record<string, unknown> = { name: c.name };
    writeDefaults(fm, d);
    const st = storedFrom(file.path, fm, this.resolver(file.path));
    this.stored = [...this.stored.filter((x) => x.path !== file.path), st].sort((a, b) => a.name.localeCompare(b.name));
    this.namesChanged();
    return file.path;
  }

  /** Whether a saved spell's note is one the add-on made (a spell of your own): deleting it deletes the note. */
  ownNote(path: string): boolean { return path.startsWith(this.storageFolder() + '/'); }

  /**
   * A saved spell gone: a note the add-on made goes to the bin; a spell page of yours keeps everything but its
   * effect-… properties (it is cast from its text again).
   */
  async forgetSpell(st: StoredSpell): Promise<void> {
    const f = this.app.vault.getAbstractFileByPath(st.path);
    if (f instanceof TFile) {
      if (this.ownNote(st.path)) await this.app.fileManager.trashFile(f);
      else await this.app.fileManager.processFrontMatter(f, (fm: Record<string, unknown>) => clearDefaults(fm));
    }
    this.stored = this.stored.filter((x) => x.path !== st.path);
    this.storedChoices.delete(st.path);
    this.namesChanged();
  }

  /** A JB2A animation (in its download folder, or any folder named for it). */
  isJb2a(path: string): boolean { return path.startsWith(this.jb2aRoot() + '/') || /(^|\/)[^/]*jb2a[^/]*\//i.test(path); }
  /** A BLFX animation (in its download folder). */
  isBlfx(path: string): boolean { return path.startsWith(this.blfxRoot() + '/'); }
  /** An animation from a downloaded pack (JB2A's or BLFX's): none with Combat+'s own drawn looks. */
  isPack(path: string): boolean { return this.isJb2a(path) || this.isBlfx(path); }
  /** Which of the animation styles (presets) the settings make (custom: any other mix, set below them). */
  styleNow(): 'atlas' | 'drawn' | 'jb2a' | 'blfx' | 'blfxdrawn' | 'custom' {
    const s = this.settings;
    if (s.online) return 'atlas';
    if (!s.animations || !s.atlasAreas) return 'custom';
    if (s.noJb2a) return 'drawn';
    const p = this.packsOn().join('>');
    return p === 'jb2a' || p === 'jb2a>blfx' ? 'jb2a' : p === 'blfx>jb2a' ? 'blfx' : p === 'blfx' ? 'blfxdrawn' : 'custom';
  }
  /** Sets one of the animation styles (presets of the packs, their order, and Combat+'s own looks). */
  async setStyle(v: 'atlas' | 'drawn' | 'jb2a' | 'blfx' | 'blfxdrawn'): Promise<void> {
    const s = this.settings;
    s.atlasAreas = true;
    if (v === 'atlas') s.online = true;
    else {
      s.online = false; s.animations = true; s.noJb2a = v === 'drawn';
      if (v === 'jb2a') { s.jb2aOffer = true; s.packOrder = ['jb2a', 'blfx']; }
      if (v === 'blfx') { s.jb2aOffer = true; s.blfxOffer = true; s.packOrder = ['blfx', 'jb2a']; }
      if (v === 'blfxdrawn') { s.jb2aOffer = false; s.blfxOffer = true; s.packOrder = ['blfx', 'jb2a']; }
    }
    await this.save(); this.indexVault(); this.wake();
  }
  /** The animation packs in use, in the order they're tried (none with Combat+'s own looks, or animations off). */
  packsOn(): ('jb2a' | 'blfx')[] {
    const s = this.settings;
    if (s.noJb2a || !s.animations) return [];
    const order: ('jb2a' | 'blfx')[] = (s.packOrder?.length ? s.packOrder : ['jb2a', 'blfx'] as const).filter((k, i, a) => (k === 'jb2a' || k === 'blfx') && a.indexOf(k) === i);
    for (const k of ['jb2a', 'blfx'] as const) if (!order.includes(k)) order.push(k);
    return order.filter((k) => (k === 'jb2a' ? s.jb2aOffer : s.blfxOffer));
  }
  /** Moves a pack one place up the order it's tried in. */
  async movePack(k: 'jb2a' | 'blfx'): Promise<void> {
    const o: ('jb2a' | 'blfx')[] = this.settings.packOrder?.length ? [...this.settings.packOrder] : ['jb2a', 'blfx'];
    for (const x of ['jb2a', 'blfx'] as const) if (!o.includes(x)) o.push(x);
    const i = o.indexOf(k); if (i <= 0) return;
    o.splice(i, 1); o.splice(i - 1, 0, k);
    this.settings.packOrder = o; await this.save(); this.indexVault(); this.wake();
  }
  /** The packs in use as one word (what a remembered animation was picked with). */
  packSig(): string { return this.packsOn().join('>') || 'drawn'; }
  /** What JB2A's picks choose from: your own files and JB2A's (not BLFX's, which are picked by what they are). */
  jb2aPool(): EffectFile[] {
    // (kept until the list of files changes: asked for several times on every cast)
    if (this.pool?.from !== this.files) this.pool = { from: this.files, files: this.files.filter((f) => f.pack !== 'blfx' && !this.isBlfx(f.path)) };
    return this.pool.files;
  }
  private pool: { from: EffectFile[]; files: EffectFile[] } | null = null;
  /** A spell's or ability's animation: the first pack in use that has one that fits, else one of your own named for it. */
  spellFile(name: string, text: string | undefined, school: string | undefined, area: Area | null | undefined): EffectFile | null {
    const dnd = this.systemOf().startsWith('builtin:dnd5e');
    for (const k of this.packsOn()) {
      const f = k === 'blfx' ? blfxSpell(name, text, area, this.files) : dnd ? fiveEFile(name, text, school, area ?? null, this.jb2aPool()) : null;
      if (f) return f;
    }
    return defaultFor(name, area?.shape ?? null, this.jb2aPool(), hintsOf(text, name));
  }
  /** An attack's animation: the first pack in use that has one for that weapon (JB2A's: by what it is, else your default swing or shot). */
  attackFileFor(name: string, text: string, ranged: boolean, bolt: Area): EffectFile | null {
    for (const k of this.packsOn()) {
      const f = k === 'blfx' ? blfxAttack(name, text, ranged, this.files)
        : attackFile(name, text, this.jb2aPool(), { melee: MELEE_DEFAULTS[this.settings.attackMelee] ?? '', ranged: RANGED_DEFAULTS[this.settings.attackRanged] ?? '' }, (said) => fiveEFile(name, said, undefined, bolt, this.jb2aPool()), ranged);
      if (f) return f;
    }
    return null;
  }
  folders(): string[] { return this.settings.folders.split(',').map((f) => f.trim().replace(/^\/+|\/+$/g, '')).filter(Boolean); }
  jb2aRoot(): string { return (this.settings.jb2aFolder || 'JB2A_DnD5e').trim().replace(/^\/+|\/+$/g, '') || 'JB2A_DnD5e'; }
  blfxRoot(): string { return (this.settings.blfxFolder || 'BLFX').trim().replace(/^\/+|\/+$/g, '') || 'BLFX'; }
  /** After an update, once: what changed since the version you last saw (as Atlas does for its own). */
  /**
   * Atlas 0.25's updates window (its Update Hub): Combat+ signs in there with its release notes, so it is listed beside
   * Atlas, with a newer release and its notes shown once one is out (Atlas reads them off the repository). Signed in
   * again whenever Atlas announces its API (a reload of Atlas); an older Atlas has none, and nothing happens.
   */
  joinAtlasUpdates(): void {
    const join = (api: unknown): void => {
      const signIn = (api as { companions?: { signIn?: (c: unknown) => () => void } } | undefined)?.companions?.signIn;
      if (typeof signIn !== 'function') return;
      this.leaveAtlasUpdates?.();
      try {
        const notes = CHANGES.releases.filter((r) => /^\d+\.\d+\.\d+$/.test(r.version)).slice(0, 40)
          .map((r) => ({ version: r.version, markdown: r.notes.replace(/^#\s+Combat\+[^\n]*\n+/, '') }));
        this.leaveAtlasUpdates = signIn({ id: this.manifest?.id || 'atlas-spell-effects', repository: 'dewwwwwws-stack/atlas-spell-effects', needsApi: { major: 0, minor: 4 }, notes });
      } catch (e) { console.warn('Combat+: could not join Atlas’s updates window', e); }
    };
    if (this.joinedAtlasUpdates) return;
    this.joinedAtlasUpdates = true;
    join(field(field(field(field(this.app, 'plugins'), 'plugins'), 'atlas-vtt'), 'api'));
    const ws = this.app.workspace as unknown as { on(name: string, cb: (api: unknown) => void): import('obsidian').EventRef };
    this.registerEvent(ws.on('atlas-vtt:api-ready', (api) => join(api)));
    this.registerEvent(ws.on('atlas-vtt:api-unload', () => { this.leaveAtlasUpdates = null; }));
    this.register(() => { this.leaveAtlasUpdates?.(); this.leaveAtlasUpdates = null; });
  }
  private joinedAtlasUpdates = false;
  private leaveAtlasUpdates: (() => void) | null = null;
  whatsNewAfterUpdate(installed: boolean): void {
    const v = this.manifest?.version, s = this.settings;
    if (!v || !/^\d+(\.\d+)*$/.test(v)) return;
    if (s.seenVersion && newer(v, s.seenVersion) <= 0) return;
    // a new install, or turned off: noted as seen, nothing shown
    if (!installed || !s.whatsNew) { s.seenVersion = v; void this.save(); return; }
    this.showWhatsNew();
  }
  /** What's new: every version's changes, newest first; those since you last looked open. Seen once it's closed. */
  showWhatsNew(): void {
    const v = this.manifest?.version ?? '';
    new WhatsNewModal(this.app, this, v, this.settings.seenVersion, () => {
      if (v && (!this.settings.seenVersion || newer(v, this.settings.seenVersion) > 0)) { this.settings.seenVersion = v; void this.save(); }
    }).open();
  }

  indexVault(): void {
    const want = this.folders();
    const root = this.jb2aRoot() + '/', broot = this.blfxRoot() + '/';
    const paths = this.app.vault.getFiles().map((f) => f.path).filter((p) => {
      if (this.settings.noJb2a && this.isPack(p)) return false;
      // (a pack switched off: its files neither offered nor picked; a spell saved with one still plays it)
      if (!this.settings.jb2aOffer && this.isJb2a(p)) return false;
      if (!this.settings.blfxOffer && this.isBlfx(p)) return false;
      if (p.startsWith(root) || p.startsWith(broot)) return true;
      if (want.length) return want.some((w) => p === w || p.startsWith(w + '/'));
      return /(^|\/)[^/]*jb2a[^/]*\//i.test(p) || /(^|\/)spell effects\//i.test(p);
    });
    const files = indexFiles(paths);
    if (this.settings.jb2aOffer && !this.settings.noJb2a) {
      // every JB2A animation not in the vault yet (in any folder): offered, fetched when it is first used
      const have = new Set(paths.map((p) => { const i = p.indexOf('Library/'); return i >= 0 ? p.slice(i) : p; }));
      for (const j of jb2aFiles()) {
        if (have.has(j.rel)) continue;
        const f = indexFile(root + j.rel); if (!f) continue;
        f.remote = j.rel; if (j.thumb) f.thumb = j.thumb;
        files.push(f);
      }
    }
    if (this.settings.blfxOffer && !this.settings.noJb2a) {
      // every BLFX animation not in the vault yet: offered, fetched when it is first used
      const have = new Set(paths);
      for (const b of blfxFiles()) {
        if (have.has(broot + b.rel)) continue;
        const f = indexFile(broot + b.rel); if (!f) continue;
        f.remote = b.rel; f.pack = 'blfx';
        files.push(f);
      }
    }
    this.files = files;
  }

  /** Makes sure an animation is in the vault (a JB2A one is fetched the first time); false when it can't be. */
  async ensureFile(path: string | undefined): Promise<boolean> {
    if (!path) return true;
    const f = this.files.find((x) => x.path === path);
    if (!f?.remote) return true;
    const from = f.pack === 'blfx' ? 'BLFX' : 'JB2A';
    const n = new Notice(`Combat+: getting ${f.name.replace(/_/g, ' ')} from ${from}…`, 0);
    try {
      if (f.pack === 'blfx') await fetchBlfx(this.app, this.blfxRoot(), f.remote);
      else await fetchJb2a(this.app, this.jb2aRoot(), f.remote);
      delete f.remote;
      return true;
    } catch (e) {
      new Notice(`Combat+: could not get that animation from ${from} (` + (e instanceof Error ? e.message : String(e)) + '). Drawn instead.', 8000);
      return false;
    } finally { n.hide(); }
  }

  /** Fetches every JB2A animation not in the vault yet (a few at a time; Stop ends it). */
  async downloadEverything(): Promise<void> {
    if (this.dl) return;
    this.dl = { done: 0, total: 0, failed: 0, stop: false };
    const dl = this.dl;
    const tell = () => this.dlListener?.();
    try {
      const s = this.settings;
      // BLFX's (small) first, then JB2A's
      const bl = s.blfxOffer ? blfxMissing(this.app, this.blfxRoot()) : [];
      let bdone = 0, bfail = 0;
      if (bl.length) {
        await writeBlfxCredit(this.app, this.blfxRoot());
        dl.total = bl.length;
        for (const f of bl) { if (dl.stop) break; try { await fetchBlfx(this.app, this.blfxRoot(), f.rel); bdone++; } catch { bfail++; } dl.done = bdone; dl.failed = bfail; tell(); }
      }
      const r = s.jb2aOffer && !dl.stop ? await fetchAll(this.app, this.jb2aRoot(), (done, total, failed) => { dl.done = bdone + done; dl.total = bl.length + total; dl.failed = bfail + failed; tell(); }, () => dl.stop) : { done: 0, failed: 0, total: 0 };
      const failed = r.failed + bfail;
      new Notice(`Combat+: ${dl.stop ? 'stopped after' : 'downloaded'} ${r.done + bdone} animations${failed ? `, ${failed} failed (Download everything again to retry them)` : ''}.`, 10000);
    } finally { this.dl = null; this.indexVault(); tell(); }
  }

  // ── Atlas ──
  atlasTabs(): Tab[] {
    const out: Tab[] = [];
    for (const leaf of this.app.workspace.getLeavesOfType(ATLAS_VIEW)) {
      const view = leaf.view as AtlasView;
      const rs = call(view?.serviceManager, 'getRendererService');
      const renderer = call(rs, 'getRenderer'), viewport = call<AtlasViewport>(rs, 'getViewport');
      const canvas = field(call(renderer, 'getAppInstance'), 'canvas');
      if (!view?.atlasStore || !renderer || !viewport || !isCanvas(canvas)) continue;
      out.push({ leaf, view, store: view.atlasStore, renderer, viewport, canvas });
    }
    return out;
  }

  /** The Atlas tab you're working in: the active one, else the one showing. */
  atlasTab(): Tab | null {
    const all = this.atlasTabs();
    const active = this.app.workspace.getMostRecentLeaf?.();
    const t = all.find((x) => x.leaf === active) ?? all.find((x) => x.canvas.isConnected && this.sizeOf(x.canvas).w > 0) ?? all[0] ?? null;
    // (the rules its rolls follow: its game system's, looked at again when the map changes and every few seconds)
    const map = t ? this.mapOf(t) : ''; const now = Date.now();
    if (t && (map !== this.sysSeen.map || now - this.sysSeen.at > 5000)) {
      const sid = this.systemOf(t); const was = this.sysSeen.sid;
      this.sysSeen = { map, at: now, sid }; setRuleSystem(sid, this.rulesOf(t, sid));
      // (the SRD's D&D spells and creatures: offered on a D&D map, not a Pathfinder or Daggerheart one)
      if (was !== undefined && was !== sid && this.settings.srdSpells) this.joinAbilities();
    }
    return t;
  }
  /** The built-in SRD spells (D&D 5e) are offered here: they're on, and the open map isn't another game's (Pathfinder 2e, Daggerheart). */
  /** The rules of the open map's game system looked at again (one of your own set to another game's). */
  rulesChanged(): void { const was = this.sysSeen.sid; this.sysSeen = { map: '\0', at: 0, sid: was }; this.atlasTab(); if (this.settings.srdSpells) this.joinAbilities(); this.wake(); }
  srdHere(): boolean { return this.settings.srdSpells && !NOT_DND.has(this.sysSeen.sid ?? '') && ruleSystemNow() !== 'pf2e' && ruleSystemNow() !== 'daggerheart'; }
  /**
   * The rules a game system of your own plays by: as set in the settings, else found from it (Pathfinder 2e's
   * conditions: Pathfinder 2e; Hope and Stress: Daggerheart). '': Atlas's own system (it says), or none found.
   */
  rulesOf(t: Tab | null, sid: string): string {
    if (!sid || sid.startsWith('builtin:')) return '';
    const set = this.settings.systemRules?.[sid]; if (set) return set;
    return this.rulesFound(t);
  }
  /** What a system of your own looks like it is, from the map's collection: 'pf2e', 'daggerheart' or ''. */
  rulesFound(t: Tab | null): string {
    const names = new Set(this.conditionDefs(t).map((c) => c.name.toLowerCase().replace(/[^a-z]/g, '')));
    const PF = ['offguard', 'flatfooted', 'clumsy', 'drained', 'enfeebled', 'stupefied', 'doomed', 'quickened', 'wounded', 'dying'];
    if (PF.filter((n) => names.has(n)).length >= 3) return 'pf2e';
    const res = this.collectionValue(t, 'resources');
    const rn = new Set(Array.isArray(res) ? res.map((r) => String((r as { name?: unknown })?.name ?? '').toLowerCase()) : []);
    if (rn.has('hope') && rn.has('stress')) return 'daggerheart';
    return '';
  }
  private sysSeen: { map: string; at: number; sid?: string } = { map: '\0', at: 0 };

  mapOf(t: Tab): string { return String(t.store.getState()?.mapPath ?? ''); }

  scaleOf(t: Tab): Scale {
    const gridSize = field(call(t.renderer, 'getGridOptions'), 'size');
    const cell = (typeof gridSize === 'number' ? gridSize : undefined) ?? t.store.getState()?.grid?.size ?? 70;
    // the map's measurement (its game unit, and how many to a cell), as Atlas's drag ruler reads it. Every size
    // the add-on keeps is in these game units, as Atlas's own lights and rulers are.
    const m = call<Measurement>(field(call(t.renderer, 'getTokenRenderer'), 'dragRuler'), 'settingsProvider');
    const dist = m?.unitDistance;
    const per = typeof dist === 'number' && Number.isFinite(dist) && dist > 0 ? dist : 5;
    this.readSystem(m, per);
    const g = (t.store.getState()?.grid ?? {}) as { type?: string; enabled?: boolean };
    const gt = field(call(t.renderer, 'getGridOptions'), 'type') ?? g.type;
    this.hex = gt === 'hex-horizontal' ? 'flat' : gt === 'hex-vertical' ? 'pointy' : null;
    this.squares = !this.hex && g.enabled !== false && gt !== 'none' && gt !== 'gridless';
    const d = m?.diagonalRule;
    this.diagonal = d === 'alternating' || d === 'euclidean' || d === 'manhattan' ? d : 'equidistant';
    return { cell, feetPerCell: per };
  }

  /** How the open map counts diagonal steps (Atlas's collection setting; a hex grid counts hex steps). */
  diagonal: 'equidistant' | 'alternating' | 'euclidean' | 'manhattan' = 'equidistant';
  /** The open map's hex grid ('flat': columns, Atlas's hex-horizontal; 'pointy': rows), or null for squares. */
  hex: 'flat' | 'pointy' | null = null;
  /** A grid of squares (not hexes, not none): distances between creatures are counted square to square. */
  squares = true;
  /** When an area catches a creature (Atlas's collection setting): half a square of its space covered, its middle, or any of it. */
  cellRule: 'half' | 'centre' | 'any' = 'half';

  /** Whether difficult terrain costs a move double in the collection's rules (Atlas's Difficult terrain setting). */
  difficultDouble = false;

  /**
   * What moving through a spot costs a foot, in feet: 1, or more in difficult terrain: Atlas's map features marked
   * difficult (double, where the collection's rules price it), and lasting spells that make it (Spike Growth: double;
   * Plant Growth: 4 feet a foot). Where they overlap, the dearest.
   */
  terrainAt(t: Tab, p: Point, who: TerrainWho = {}): number {
    let most = 1;
    if (who.free) return 1;
    const st = t.store.getState?.();
    const lvl = (st as { viewedLevel?: string } | undefined)?.viewedLevel;
    // (a flying creature passes over what's on the ground: Atlas's rubble, plants, grease)
    if (this.difficultDouble && !who.fly) {
      // (not those Combat+ made for a spell: the spell's own cost counts, below)
      const mine = new Set(this.effects.map((e) => e.terrainId).filter(Boolean));
      for (const [fid, f] of Object.entries((st?.objects?.mapFeatures ?? {}) as Record<string, { polygon?: Point[]; terrain?: { difficult?: boolean }; level?: string }>)) {
        if (mine.has(fid) || !f?.terrain?.difficult || !Array.isArray(f.polygon) || f.polygon.length < 3 || (f.level && lvl && f.level !== lvl)) continue;
        if (inPolygon(p, f.polygon)) { most = Math.max(most, 2); break; }
      }
    }
    const map = this.mapOf(t);
    for (const e of this.effects) {
      if (e.map !== map || !e.terrain || !e.lasting || e.id === 'preview') continue;
      if (who.fly && !e.terrainAir) continue;
      if (who.webs && /\bweb/i.test(e.name)) continue;
      const c = e.terrain === true ? (this.difficultDouble ? 2 : 1) : terrainCost(e.terrain);
      if (c <= most) continue;
      const pieces = e.shape === 'wall' ? wallPieces(e, this.scaleOf(t), e.token ? this.tokenOf(t, e.token) : null, !!e.file) : undefined;
      if (hitEffect(e, this.boxFor(e, t), p, pieces)) most = c;
    }
    return most;
  }

  /**
   * What difficult terrain costs a creature on this move: a flying move passes over the ground's; nothing for one whose
   * statblock says it ignores difficult terrain ("ignores difficult terrain", "isn't slowed by…", Land's Stride),
   * one with Freedom of Movement on it, or a move set so by hand; webs nothing for Spider Climb or Web Walker.
   */
  terrainWho(t: Tab, token: string | undefined, sb: HTMLElement | null, walk?: Walk): TerrainWho {
    const texts: string[] = [];
    if (sb?.textContent) texts.push(sb.textContent);
    const tok = token ? t.store.getState()?.objects?.tokens?.[token] as Record<string, unknown> | undefined : undefined;
    const path = typeof tok?.['statblockPath'] === 'string' ? tok['statblockPath'] : '';
    const f = path ? this.app.vault.getAbstractFileByPath(path) : null;
    if (f instanceof TFile) { const fm = this.app.metadataCache.getFileCache(f)?.frontmatter; if (fm) texts.push(JSON.stringify(fm)); }
    const said = texts.join('\n');
    const map = this.mapOf(t);
    // up in the air: its token raised above the floor, or with a condition that makes it airborne (Flying)
    const conds = Array.isArray(tok?.['conditions']) ? (tok?.['conditions'] as unknown[]).map(String) : [];
    const defs = conds.length ? this.conditionDefs(t) as { id: string; name: string; effect?: string }[] : [];
    const aloft = (typeof tok?.['elevation'] === 'number' && tok['elevation'] > 0) || conds.some((id) => { const d = defs.find((x) => x.id === id); return d?.effect === 'airborne' || /^(?:flying|airborne|levitating)$/i.test(d?.name ?? ''); });
    const freedom = !!token && this.effects.some((e) => e.map === map && e.token === token && /\bfreedom of movement\b/i.test(e.name));
    // (its own: not "the target ignores difficult terrain", an ally's, or another creature's)
    const IGN = /\b(?:ignores?|ignoring)\s+(?:all\s+)?(?:nonmagical\s+)?difficult terrain\b|\b(?:isn['’]t|is not|aren['’]t|are not)\s+(?:slowed|affected|hindered)\s+by\s+(?:nonmagical\s+)?difficult terrain\b|\bdifficult terrain\s+(?:doesn['’]t|does not)\s+(?:cost|slow)\b|\bLand['’]s Stride\b|\bcosts? (?:it|them|you) no extra movement\b/gi;
    const own = [...said.matchAll(IGN)].some((m) => !/\b(?:target|targets|ally|allies|creatures?|others|you|your)\b[^.]{0,20}$/i.test(said.slice(Math.max(0, (m.index ?? 0) - 30), m.index)));
    const free = !!walk?.free || freedom || own;
    const webs = /\b(?:Spider Climb|Web Walker|Web Sense|ignores movement restrictions caused by webbing)\b/i.test(said);
    return { ...(walk?.mode === 'fly' || aloft ? { fly: true } : {}), ...(free ? { free: true } : {}), ...(webs ? { webs: true } : {}) };
  }

  /** Atlas's movement rulers Combat+ prices terrain for, and how to put each back. */
  private rulers = new WeakSet<object>();
  private rulerUndo: (() => void)[] = [];

  /**
   * Atlas's movement ruler (dragging a token by hand), taught what Atlas's own rules can't say: terrain dearer than
   * double (Plant Growth: 4 ft a foot), and creatures that pay less (flying, raised off the floor or airborne, over
   * the ground's; a statblock that ignores it; Spider Climb in webs; Freedom of Movement). What Atlas counts stays
   * Atlas's; only the difference is added, so its ruler, its movement steps and the move counted for the turn agree.
   */
  hookRuler(t: Tab): void {
    const dr = field(call(t.renderer, 'getTokenRenderer'), 'dragRuler') as { cost?: (...a: unknown[]) => number; tokenId?: string | null } | undefined;
    if (!dr || typeof dr.cost !== 'function' || this.rulers.has(dr)) return;
    this.rulers.add(dr);
    const own = Object.prototype.hasOwnProperty.call(dr, 'cost') ? dr.cost : undefined;
    const orig = dr.cost.bind(dr);
    dr.cost = (points: unknown, grid: unknown, settings: unknown, size?: unknown) => {
      const base = orig(points, grid, settings, size);
      try { return Math.max(0, base + this.rulerExtra(t, dr.tokenId ?? null, points as Point[], typeof size === 'number' ? size : undefined)); } catch { return base; }
    };
    this.rulerUndo.push(() => { if (own) dr.cost = own; else delete dr.cost; this.rulers.delete(dr); });
  }

  /** What Combat+ adds to Atlas's ruler for a drag (cells; below 0: less): its own price of the path, less Atlas's. */
  rulerExtra(t: Tab, token: string | null, points: readonly Point[], size?: number): number {
    if (!token || !Array.isArray(points) || points.length < 2) return 0;
    const map = this.mapOf(t);
    const st = t.store.getState?.();
    const feats = Object.values((st?.objects?.mapFeatures ?? {}) as Record<string, { terrain?: { difficult?: boolean } }>);
    const spells = this.effects.filter((e) => e.map === map && !!e.terrain && e.lasting && e.id !== 'preview');
    const atlasHas = this.difficultDouble && feats.some((f) => !!f?.terrain?.difficult);
    if (!atlasHas && !spells.length) return 0;
    const who = this.terrainWho(t, token, null);
    // (nothing Atlas counts otherwise: no one ignoring it, no terrain dearer than double)
    if (!who.fly && !who.free && !who.webs && !spells.some((e) => terrainCost(e.terrain) > 2 || (e.terrain === true && !this.difficultDouble))) return 0;
    const cell = this.scaleOf(t).cell;
    const tok = st?.objects?.tokens?.[token];
    const r = (Math.max(1, Math.round(typeof size === 'number' && size > 0 ? size : cellsAcross(tok?.size))) * cell) / 2;
    const mine = new Map<string, number>(), atlas = new Map<string, number>();
    const memo = (m: Map<string, number>, f: (p: Point) => number) => (p: Point) => { const k = `${Math.round(p.x)},${Math.round(p.y)}`; let v = m.get(k); if (v === undefined) { v = f(p); m.set(k, v); } return v; };
    const polys = this.difficultDouble ? Object.values((st?.objects?.mapFeatures ?? {}) as Record<string, { polygon?: Point[]; terrain?: { difficult?: boolean } }>).filter((f) => f?.terrain?.difficult && Array.isArray(f.polygon) && f.polygon.length >= 3) : [];
    const ours = memo(mine, (p) => this.terrainAt(t, p, who));
    const theirs = memo(atlas, (p) => polys.some((f) => inPolygon(p, f.polygon!)) ? 2 : 1);
    let diff = 0;
    const pts: Point[] = (points as unknown[]).filter((q): q is Point => !!q && typeof (q as Point).x === 'number' && typeof (q as Point).y === 'number');
    for (let i = 1; i < pts.length; i++) diff += this.moveCost(t, pts[i - 1], pts[i], r, ours) - this.moveCost(t, pts[i - 1], pts[i], r, theirs);
    return diff / cell;
  }

  /**
   * What a creature's move straight from `a` to `b` costs (world units), as Atlas's movement ruler counts it: its
   * length by the diagonal rule, and each step into difficult terrain (any square of its space) what it costs again
   * (Plant Growth: three times again). `r`: half the creature's size. `at`: what a spot costs (kept, as it's asked often).
   */
  moveCost(t: Tab, a: Point, b: Point, r: number, at: (p: Point) => number = (p) => this.terrainAt(t, p)): number {
    const cell = this.scaleOf(t).cell;
    const length = this.ruleDist(t, b.x - a.x, b.y - a.y, cell);
    if (!(cell > 0)) return length;
    let extra = 0;
    if (this.hex) {
      const steps = Math.round(length / cell);
      for (let k = 1; k <= steps; k++) {
        const q = this.hexCentre(t, { x: a.x + (b.x - a.x) * k / steps, y: a.y + (b.y - a.y) * k / steps });
        const m = at(q); if (m > 1) extra += (m - 1) * cell;
      }
      return length + extra;
    }
    const cols = Math.round((b.x - a.x) / cell), rows = Math.round((b.y - a.y) / cell);
    const steps = Math.max(Math.abs(cols), Math.abs(rows));
    if (!steps) return length;
    const n = Math.max(1, Math.round((2 * r) / cell));
    const share = length / steps;
    let col = 0, row = 0, diagonals = 0;
    for (let k = 1; k <= steps; k++) {
      const nc = Math.round((cols * k) / steps), nr = Math.round((rows * k) / steps);
      const diagonal = nc !== col && nr !== row;
      let cost = share;
      if (this.diagonal === 'alternating') cost = (diagonal && diagonals % 2 === 1 ? 2 : 1) * cell;
      else if (this.diagonal === 'manhattan') cost = (diagonal ? 2 : 1) * cell;
      else if (this.diagonal === 'equidistant') cost = cell;
      if (diagonal) diagonals++;
      col = nc; row = nr;
      // the squares of its space there: the dearest of them
      const cx = a.x + col * cell, cy = a.y + row * cell;
      let m = 1;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m = Math.max(m, at({ x: cx - r + (i + 0.5) * cell, y: cy - r + (j + 0.5) * cell }));
      if (m > 1) extra += (m - 1) * cost;
    }
    return length + extra;
  }

  /** Whether the map has a grid at all (Atlas's Grid on): without one nothing snaps. */
  gridOn(t: Tab): boolean { return (t.store.getState()?.grid as { enabled?: boolean } | undefined)?.enabled !== false; }
  /** Whether tokens snap to the grid in Atlas (its Snap to grid), turned round while Alt is held. */
  tokenSnap(t: Tab, ev?: { altKey?: boolean } | null): boolean {
    const g = t.store.getState()?.grid as { enabled?: boolean; snapToGrid?: boolean } | undefined;
    if (g?.enabled === false) return false;
    return (g?.snapToGrid !== false) !== !!ev?.altKey;
  }
  /** The middle of the hex nearest `p` (Atlas's own hex layout: its origin the top-left of hex 0,0's box). */
  hexCentre(t: Tab, p: Point): Point {
    const g = (t.store.getState()?.grid ?? {}) as { offsetX?: number; offsetY?: number };
    const size = this.scaleOf(t).cell, rad = size / Math.sqrt(3), pointy = this.hex === 'pointy';
    const ox = (g.offsetX ?? 0) + (pointy ? size : 2 * rad) / 2, oy = (g.offsetY ?? 0) + (pointy ? 2 * rad : size) / 2;
    const dx = p.x - ox, dy = p.y - oy;
    const fq = pointy ? ((Math.sqrt(3) / 3) * dx - dy / 3) / rad : ((2 / 3) * dx) / rad;
    const fr = pointy ? ((2 / 3) * dy) / rad : (-dx / 3 + (Math.sqrt(3) / 3) * dy) / rad;
    const fs = -fq - fr;
    let q = Math.round(fq), r = Math.round(fr); const s = Math.round(fs);
    const qd = Math.abs(q - fq), rd = Math.abs(r - fr), sd = Math.abs(s - fs);
    if (qd > rd && qd > sd) q = -r - s; else if (rd > sd) r = -q - s;
    return pointy ? { x: ox + size * (q + r / 2), y: oy + 1.5 * rad * r } : { x: ox + 1.5 * rad * q, y: oy + size * (r + q / 2) };
  }

  /**
   * How far apart two points are as the map's rules count it (world units): on a square grid a diagonal square counts
   * as one (D&D), 5-10-5, two, or its true length, as the collection's diagonal rule says.
   */
  ruleDist(t: Tab, dx: number, dy: number, cellSize?: number, rise = 0): number {
    const cell = cellSize ?? this.scaleOf(t).cell;
    const whole = (v: number) => { const r = Math.round(v); return Math.abs(v - r) < 1e-3 ? r : v; };
    // a height between them (cells): a third way to go, counted under the same rule, as Atlas's own ruler counts it
    if (rise) {
      let straight: number, diagonal: number, euclid: number;
      if (this.hex) { const steps = this.ruleDist(t, dx, dy, cell) / cell; straight = steps; diagonal = 0; euclid = steps; }
      else { const a = whole(Math.abs(dx) / cell), b = whole(Math.abs(dy) / cell); diagonal = Math.min(a, b); straight = Math.max(a, b) - diagonal; euclid = Math.hypot(a, b); }
      const climb = whole(Math.abs(rise)), steps = straight + diagonal;
      const rule = this.diagonal;
      const cells = rule === 'euclidean' ? Math.hypot(euclid, climb) : rule === 'manhattan' ? straight + 2 * diagonal + climb
        : rule === 'alternating' ? Math.max(steps, climb) + Math.floor((climb <= steps ? Math.max(diagonal, climb) : steps) / 2) : Math.max(steps, climb);
      return cells * cell;
    }
    if (this.hex) {
      // hex steps, as Atlas counts them: the cube distance (whole between hex middles)
      const rad = cell / Math.sqrt(3), pointy = this.hex === 'pointy';
      const q = pointy ? ((Math.sqrt(3) / 3) * dx - dy / 3) / rad : ((2 / 3) * dx) / rad;
      const r = pointy ? ((2 / 3) * dy) / rad : (-dx / 3 + (Math.sqrt(3) / 3) * dy) / rad;
      return whole((Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2) * cell;
    }
    const a = whole(Math.abs(dx) / cell), b = whole(Math.abs(dy) / cell);
    const hi = Math.max(a, b), lo = Math.min(a, b);
    const cells = this.diagonal === 'euclidean' ? Math.hypot(a, b) : this.diagonal === 'manhattan' ? a + b : this.diagonal === 'alternating' ? hi + (Number.isInteger(lo) ? Math.floor(lo / 2) : lo / 2) : hi;
    return cells * cell;
  }

  /** The farthest point toward p that is within max of c, as the map's rules count it. */
  clampRule(t: Tab, c: Point, p: Point, max: number, dist?: (q: Point) => number): Point {
    const cell = this.scaleOf(t).cell;
    const far = dist ?? ((q: Point) => this.ruleDist(t, q.x - c.x, q.y - c.y, cell));
    if (far(p) <= max + 0.5) return p;
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (far({ x: c.x + (p.x - c.x) * m, y: c.y + (p.y - c.y) * m }) <= max) lo = m; else hi = m; }
    return { x: c.x + (p.x - c.x) * lo, y: c.y + (p.y - c.y) * lo };
  }

  /**
   * How far apart two creatures are as the rules count it (game units): square to nearest square, diagonals by the
   * map's rule, next to each other 5 ft. `half`: the least half-size a space is (a tiny creature's is still a square).
   */
  feetApart(t: Tab, a: { x: number; y: number; r: number; h?: number }, b: { x: number; y: number; r: number; h?: number }, half = 0): number {
    const s = this.scaleOf(t); const ppf = pxPerFoot(s);
    // (one up in the air and one on the floor: the height between them counts too)
    const rise = Math.abs((a.h ?? 0) - (b.h ?? 0)) / square();
    // two creatures on a square grid: from the nearest square one stands on to the nearest the other does, as
    // Atlas's ruler counts it (next to a dragon is 5 ft wherever along its side, and however it was dragged)
    if (this.squares && a.r > 0 && b.r > 0) {
      const g = (t.store.getState()?.grid ?? {}) as { offsetX?: number; offsetY?: number };
      const off = { x: g.offsetX ?? 0, y: g.offsetY ?? 0 };
      const ca = cellsUnder(a, s.cell, off), cb = cellsUnder(b, s.cell, off);
      let near = Infinity;
      for (const p of ca) for (const q of cb) near = Math.min(near, this.ruleDist(t, Math.abs(q.x - p.x), Math.abs(q.y - p.y), s.cell, rise));
      if (Number.isFinite(near)) return Math.max(square(), near / ppf);
    }
    const pad = Math.max(a.r, half) + Math.max(b.r, half) - s.cell;
    const d = this.ruleDist(t, Math.max(0, Math.abs(b.x - a.x) - pad), Math.max(0, Math.abs(b.y - a.y) - pad), s.cell, rise);
    return Math.max(square(), d / ppf);
  }

  /** How far to go along a direction (unit vector) to cover `want` (world units) as the map's rules count it. */
  ruleAlong(t: Tab, ux: number, uy: number, want: number): number {
    const cell = this.scaleOf(t).cell;
    let lo = 0, hi = want * 2;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (this.ruleDist(t, ux * m, uy * m, cell) <= want + 0.5) lo = m; else hi = m; }
    return lo;
  }

  /**
   * A sphere or emanation along the grid (the grid-areas setting): as far as the map counts it, a square where
   * diagonals count 5 ft, a diamond where they count 10, an octagon for 5-10-5; round where it measures straight, on
   * hexes, and for a spell on a creature.
   */
  gridArea(t: Tab, a: Pick<Area, 'shape' | 'target'>): { square?: true; reach?: 'diamond' | 'octagon' | 'cells' | 'hexes'; cellGrid?: { size: number; x: number; y: number; rule: 'half' | 'centre' | 'any' }; hexGrid?: HexGrid } {
    const mode = this.gridAreasMode();
    if (mode === 'off' || a.target || (a.shape !== 'radius' && a.shape !== 'emanation')) return {};
    const cell = this.scaleOf(t).cell;
    // on hexes: the hexes as many steps out as it reaches, as the map counts; or those its true circle covers
    if (this.hex) {
      const g = (t.store.getState()?.grid ?? {}) as { offsetX?: number; offsetY?: number };
      return { reach: 'hexes', hexGrid: { size: cell, x: g.offsetX ?? 0, y: g.offsetY ?? 0, pointy: this.hex === 'pointy', rule: this.cellRule, ...(mode === 'euclid' ? {} : { count: 'steps' as const }) } };
    }
    // the squares whose middles lie inside its true circle: as chosen, or where the map measures straight
    const cells = () => { const g = (t.store.getState()?.grid ?? {}) as { offsetX?: number; offsetY?: number }; return { reach: 'cells' as const, cellGrid: { size: cell, x: g.offsetX ?? 0, y: g.offsetY ?? 0, rule: this.cellRule } }; };
    if (mode === 'euclid' || this.diagonal === 'euclidean') return cells();
    if (this.diagonal === 'equidistant') return { square: true };
    if (this.diagonal === 'manhattan') return { reach: 'diamond' };
    return { reach: 'octagon' };
  }
  /** How spheres and emanations are shaped (the setting; one saved before it was a choice: on or off). */
  gridAreasMode(): 'off' | 'map' | 'euclid' { return this.settings.gridAreas ?? (this.settings.squareEmanations ? 'map' : 'off'); }

  /** A reach round a point drawn as the map's rules make it: a square where diagonals count as one, a diamond where they count as two, an octagon for 5-10-5, else a circle. */
  reachShape(t: Tab, base: Omit<Effect, 'shape' | 'size'>, radius: number): Effect {
    this.scaleOf(t);
    if (!this.hex && this.diagonal === 'equidistant') return { ...base, shape: 'cube', size: 2 * radius };
    if (!this.hex && this.diagonal === 'manhattan') return { ...base, shape: 'cube', size: radius * Math.SQRT2, spin: Math.PI / 4 };
    // (5-10-5: two diagonal squares count three, so it reaches less far on a diagonal: an octagon; the circle drawn
    // before let the aim stop short of it there)
    if (!this.hex && this.diagonal === 'alternating') return { ...base, shape: 'radius', size: radius, octagon: true };
    return { ...base, shape: 'radius', size: radius };
  }

  /** The game system Atlas measures the open map with (its collection's): what the settings show. */
  atlasSystem: { perSquare: number; unit: string; cone: number; coneRound: boolean; bands: string[] } | null = null;
  private systemKey = '';
  /** Atlas's game system, read with the map's measurement: spell text is read with its units and range bands. */
  private readSystem(m: Measurement | undefined, perCell: number): void {
    if (!m) return;
    const t = m.unitType;
    const unit: GameUnitType = t === 'meters' || t === 'yards' || t === 'units' || t === 'custom' ? t : 'feet';
    const per = typeof m.ruleDistance === 'number' && m.ruleDistance > 0 ? m.ruleDistance : perCell;
    const bands = (m.rangeBands ?? []).filter((b) => b && typeof b.name === 'string' && b.maxSquares > 0);
    const cone = typeof m.coneAngle === 'number' && m.coneAngle > 0 && m.coneAngle < 180 ? m.coneAngle : CONE_ANGLE;
    const coneRound = m.coneEnd !== 'flat';
    const name = typeof m.unitName === 'string' ? m.unitName.trim() : '';
    this.cellRule = m.areaCellRule === 'centre' || m.areaCellRule === 'any' ? m.areaCellRule : 'half';
    this.difficultDouble = m.difficultTerrain === 'double';
    const key = JSON.stringify([per, unit, cone, coneRound, bands, name]);
    if (key === this.systemKey) return;
    this.systemKey = key;
    setRules({ unit, perSquare: per, bands: bands.map((b) => ({ name: b.name, squares: b.maxSquares })), ...(name ? { name } : {}) });
    // saved spells read again in this game system's units (one saved in another's: the same squares)
    window.setTimeout(() => this.indexSpells(), 0);
    this.atlasSystem = { perSquare: per, unit: unitLabel(), cone, coneRound, bands: bands.map((b) => b.name) };
    this.namesChanged();
  }

  /**
   * The name of the game system the open map plays by, as Atlas names it ("D&D 5e", "Daggerheart", or your own
   * system's name): from its collection's own file (atlas-vtt/collections/<collection>/collection.json). Null when
   * the map isn't in a collection, or it can't be read.
   */
  async systemName(): Promise<string | null> {
    const t = this.atlasTab(); if (!t) return null;
    const id = /collections\/([^/]+)\//.exec(this.mapOf(t))?.[1];
    if (!id) return null;
    const ad = this.app.vault.adapter;
    const read = async (path: string): Promise<Record<string, unknown> | null> => {
      try { const v: unknown = JSON.parse(await ad.read(path)); return v && typeof v === 'object' ? v as Record<string, unknown> : null; } catch { return null; }
    };
    const col = await read(`atlas-vtt/collections/${id}/collection.json`);
    const sid = field(col?.['settings'], 'systemPresetId');
    if (typeof sid !== 'string' || !sid) return null;
    const BUILT_IN: Record<string, string> = { dnd5e: 'D&D 5e', pathfinder2e: 'Pathfinder 2e', daggerheart: 'Daggerheart', shadowdark: 'Shadowdark', ose: 'Old-School Essentials', cairn: 'Cairn', coc7e: 'Call of Cthulhu', cyberpunkred: 'Cyberpunk RED', drawsteel: 'Draw Steel' };
    if (sid.startsWith('builtin:')) return BUILT_IN[sid.slice(8)] ?? null;
    // one of your own: its file in Atlas's system presets folder
    try {
      const ls = await ad.list('atlas-vtt/system-presets');
      for (const f of ls.files.filter((x) => x.endsWith('.json'))) { const p = await read(f); if (p?.['id'] === sid && typeof p['name'] === 'string') return p['name']; }
    } catch { /* no presets folder */ }
    return null;
  }

  /** A cone's angle when its spell doesn't say: the one set in the settings, else the game system's (Atlas's). */
  /** Whether cones end round (Atlas's game system says; round unless it makes them flat, as Atlas does). */
  coneRound(): boolean {
    const t = this.atlasTab(); if (t) this.scaleOf(t);
    return this.atlasSystem?.coneRound ?? true;
  }

  coneAngle(fromAtlas = false): number {
    if (!fromAtlas && this.settings.coneAngle > 0) return this.settings.coneAngle;
    const t = this.atlasTab(); if (t) this.scaleOf(t);
    return this.atlasSystem?.cone ?? CONE_ANGLE;
  }

  tokenOf(t: Tab, id: string): TokenAt | null {
    const tok = t.store.getState()?.objects?.tokens?.[id];
    if (!tok || !Number.isFinite(tok.x) || !Number.isFinite(tok.y)) return null;
    const cell = this.scaleOf(t).cell;
    const h = typeof tok.elevation === 'number' && Number.isFinite(tok.elevation) ? Math.max(-100_000, Math.min(100_000, tok.elevation)) : 0;
    return { x: tok.x, y: tok.y, r: (cellsAcross(tok.size) * cell) / 2, rot: ((Number(tok.rotation) || 0) * Math.PI) / 180, ...(h ? { h } : {}) };
  }

  tokenName(t: Tab, id: string): string {
    const e = this.entryOf(t, id); if (e) return e.name || 'a combatant';
    const tok = t.store.getState()?.objects?.tokens?.[id]; return String(tok?.name || tok?.label || 'a token');
  }

  /**
   * A combatant of Atlas's initiative tracker without a token on the map (a player at the table, an enemy added by
   * name), by the id Combat+ gives it as a target: `init:` and its entry's id.
   */
  entryOf(t: Tab, id: string): InitiativeEntryLike | null {
    if (!id.startsWith(INIT)) return null;
    const want = id.slice(INIT.length);
    return (t.store.getState()?.initiative?.entries ?? []).find((e) => e?.id === want) ?? null;
  }
  /** The combatants in Atlas's initiative tracker with no token on this map, as targets. */
  tokenlessCombatants(t: Tab): { id: string; name: string }[] {
    const toks = t.store.getState()?.objects?.tokens ?? {};
    return (t.store.getState()?.initiative?.entries ?? []).filter((e) => e && e.id && (!e.tokenId || !toks[e.tokenId])).map((e) => ({ id: INIT + e.id, name: e.name || 'a combatant' }));
  }

  /** Snapping to the grid: the setting, turned round while Alt is held. */
  snapOn(ev?: { altKey?: boolean } | null): boolean { return this.settings.snap !== !!ev?.altKey; }

  /** A point on the grid's corners when snapping is on. */
  /**
   * A point snapped to the grid. `across`: an area's width in squares (a sphere's or cube's), where it lands by the
   * setting: by its size (odd: a square's middle, as a 5-foot Cloud of Daggers fills a square; even: a grid corner),
   * or always one or the other. Without it (a cone's or line's point, a caster's spot): a grid corner.
   */
  snapPoint(t: Tab, p: Point, ev?: { altKey?: boolean } | null, across?: number): Point {
    if (!this.snapOn(ev) || !this.gridOn(t)) return p;
    this.scaleOf(t);
    if (this.hex) return this.hexCentre(t, p);
    const g = t.store.getState()?.grid ?? {};
    const cell = this.scaleOf(t).cell, off = { x: g.offsetX ?? 0, y: g.offsetY ?? 0 };
    const to = this.settings.snapTo ?? 'auto';
    const mid = across !== undefined && (to === 'centre' || (to === 'auto' && Math.round(across) % 2 === 1));
    if (!mid) return snapCorner(p, cell, off);
    return snapCorner(p, cell, { x: off.x + cell / 2, y: off.y + cell / 2 });
  }

  /** An area's width in squares, for where it snaps: a sphere's across, a cube's side. */
  acrossOf(shape: string, size: number): number | undefined {
    if (shape !== 'radius' && shape !== 'cube') return undefined;
    const n = (shape === 'radius' ? 2 * size : size) / square();
    return n > 0 ? n : undefined;
  }

  async toggleSnap(): Promise<void> { this.settings.snap = !this.settings.snap; await this.save(); new Notice(`Combat+: snap to grid ${this.settings.snap ? 'on' : 'off'} (hold Alt for the other)`); }

  tokenAt(t: Tab, p: Point): { id: string; x: number; y: number; r: number } | null {
    const tokens = t.store.getState()?.objects?.tokens ?? {};
    let best: { id: string; x: number; y: number; r: number; d: number } | null = null;
    for (const [id, tok] of Object.entries(tokens)) {
      if (!Number.isFinite(tok?.x) || tok.offMap) continue;
      const at = this.tokenOf(t, id); if (!at) continue;
      const d = Math.hypot(at.x - p.x, at.y - p.y);
      if (d <= at.r && (!best || d < best.d)) best = { id, ...at, d };
    }
    return best;
  }

  docs(): Document[] {
    const out = new Set<Document>([document]);
    for (const l of this.app.workspace.getLeavesOfType(PLAYER_VIEW)) { out.add(l.view.containerEl.ownerDocument); }
    for (const t of this.atlasTabs()) out.add(t.canvas.ownerDocument);
    return [...out];
  }

  /** Animations looked at, or being looked at, for where their picture is (see trim.ts). */
  private trimming = new Set<string>();
  private trimQueue: string[] = [];
  /** Where an animation's picture is in its frame: known, or looked at soon (one at a time). */
  trimOf(path: string): Trim | null {
    const known = this.settings.artTrim[path];
    // measured before the reach of a burst was: looked at again, once
    if (known !== undefined && !(known && !hasReach(known) && !this.trimming.has(path))) return known || null;
    if (known) { this.trimming.add(path); this.trimQueue.push(path); if (this.trimQueue.length === 1) void this.nextTrim(); return known; }
    if (!this.trimming.has(path)) {
      this.trimming.add(path); this.trimQueue.push(path);
      if (this.trimQueue.length === 1) void this.nextTrim();
    }
    return null;
  }
  private async nextTrim(): Promise<void> {
    const path = this.trimQueue[0]; if (!path) return;
    let got: Trim | null = null;
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) { try { got = await measureArt(await this.app.vault.readBinary(f), path); } catch { got = null; } }
    this.settings.artTrim[path] = got ?? 0;
    this.saveSoon();
    this.wake();
    this.trimQueue.shift();
    if (this.trimQueue.length) void this.nextTrim();
  }

  private world(): World {
    return {
      trim: (path) => this.trimOf(path),
      above: () => this.settings.above,
      scale: (map) => { const t = this.atlasTabs().find((x) => this.mapOf(x) === map); return t ? this.scaleOf(t) : null; },
      token: (map, id) => { const t = this.atlasTabs().find((x) => this.mapOf(x) === map); return t ? this.tokenOf(t, id) : null; },
      url: (path) => { const f = this.app.vault.getAbstractFileByPath(path); return f instanceof TFile ? this.app.vault.getResourcePath(f) : null; },
      tokens: (map, players) => {
        const t = this.atlasTabs().find((x) => this.mapOf(x) === map); if (!t) return [];
        const all = t.store.getState()?.objects?.tokens ?? {};
        const picked = new Set<string>(t.store.getState()?.selectedIds ?? []);
        const out: TokenAt[] = [];
        for (const [id, tok] of Object.entries(all)) {
          // the players see through to every token Atlas shows them (not hidden ones: a hole would give them away;
          // one out of their sight Atlas's own lighting and fog still hide, under the hole)
          if (players && (tok?.isHidden || tok?.offMap)) continue;
          const at = this.tokenOf(t, id); if (at) out.push(players ? { ...at, id } : { ...at, id, sel: picked.has(id), ...(tok.offMap ? { off: true } : {}) });
        }
        return out;
      },
      shown: (map, id) => {
        const t = this.atlasTabs().find((x) => this.mapOf(x) === map); if (!t) return null;
        const sprites = field(call(t.renderer, 'getTokenRenderer'), 'tokenSprites');
        const sp = field(sprites, id) as { visible?: boolean; alpha?: number; parent?: unknown } | undefined;
        if (!sp || typeof sp.visible !== 'boolean') return null;
        return sp.visible && (sp.alpha ?? 1) > 0;
      },
    };
  }

  /**
   * An element's size on the page (and where it sits in its parent), kept by a ResizeObserver: read every frame, it
   * would make the browser lay the page out again each time (after Atlas's and the add-on's own changes), which
   * slows Atlas down. Read straight off the element where the browser has no ResizeObserver.
   */
  private sizes = new WeakMap<Element, { w: number; h: number; left: number; top: number; ro: ResizeObserver | null }>();
  /** Where an element is on the page, as last read (again after it's resized, and every couple of seconds). */
  private rects = new WeakMap<Element, DOMRect>();
  rectOf(el: HTMLElement): DOMRect {
    this.sizeOf(el);
    let r = this.rects.get(el);
    if (!r) { r = el.getBoundingClientRect(); this.rects.set(el, r); }
    return r;
  }
  private sizeOf(el: HTMLElement, where = false): { w: number; h: number; left: number; top: number } {
    let z = this.sizes.get(el);
    const RO = el.ownerDocument.defaultView?.ResizeObserver;
    if (!z || !RO) {
      z = { w: el.offsetWidth, h: el.offsetHeight, left: where ? el.offsetLeft : 0, top: where ? el.offsetTop : 0, ro: null };
      if (RO) {
        const zz = z;
        zz.ro = new RO(() => { this.rects.delete(el); zz.w = el.offsetWidth; zz.h = el.offsetHeight; if (where) { zz.left = el.offsetLeft; zz.top = el.offsetTop; } this.wake(); });
        zz.ro.observe(el); const ro = zz.ro; this.register(() => ro.disconnect());
        this.sizes.set(el, zz);
      }
    }
    return z;
  }

  /** The layer over a DM tab's map canvas. */
  private tabSurface(t: Tab): Surface {
    return {
      doc: t.canvas.ownerDocument,
      layer: () => {
        // (hidden: no size, as last measured; asking the page whether it shows would make it lay out again)
        const parent = t.canvas.parentElement; if (!parent || !t.canvas.isConnected) return null;
        { const z0 = this.sizeOf(t.canvas, true); if (!z0.w && !z0.h) return null; }
        let el = parent.querySelector<HTMLElement>(':scope > .sfx-layer');
        if (!el) {
          el = parent.createDiv({ cls: 'sfx-layer' });
          if (getComputedStyle(parent).position === 'static') parent.addClass('sfx-relative');
          t.canvas.insertAdjacentElement('afterend', el);
        }
        const z = this.sizeOf(t.canvas, true);
        const k = `${z.left}|${z.top}|${z.w}|${z.h}`;
        if (el.dataset.at !== k) { el.dataset.at = k; el.setCssStyles({ position: 'absolute', left: z.left + 'px', top: z.top + 'px', width: z.w + 'px', height: z.h + 'px', transform: 'none' }); }
        return el;
      },
      mapping: (): Mapping | null => {
        const vp = t.viewport;
        const scale = vp?.scale?.x;
        const toScreen = vp?.toScreen?.bind(vp);
        if (!toScreen || !scale || !(scale > 0)) return null;
        return { toLocal: (x, y) => { const p = toScreen(x, y); return { x: p.x, y: p.y }; }, scale };
      },
      shows: (map) => this.mapOf(t) === map,
      size: () => this.sizeOf(t.canvas, true),
    };
  }

  /** The layer over the player window's canvas, turned with the TV; it follows what players see (their own view too). */
  private playerSurface(doc: Document): Surface {
    // what the players see, worked out once a frame (asked for by every effect drawn)
    let at = -1, seen: { t: Tab; pv: PlayersView } | null = null;
    const live = () => {
      if (at === this.frameNo) return seen;
      at = this.frameNo; seen = null;
      for (const t of this.atlasTabs()) { const pv = playersViewOf(t.renderer); if (pv?.view) { seen = { t, pv }; break; } }
      return seen;
    };
    return {
      doc,
      layer: () => {
        const c = doc.getElementById(PLAYER_CANVAS) as HTMLCanvasElement | null; if (!c || !live()) return null;
        let el = doc.body.querySelector<HTMLElement>(':scope > .sfx-layer');
        // plain DOM only here: the player window may not have Obsidian's element helpers
        if (!el) el = doc.body.createDiv({ cls: 'sfx-layer sfx-tv' });
        const z = this.sizeOf(c);
        const k = `${z.w}|${z.h}`;
        if (el.dataset.at !== k) { el.dataset.at = k; el.style.width = `${z.w}px`; el.style.height = `${z.h}px`; }
        return el;
      },
      mapping: (): Mapping | null => {
        const c = doc.getElementById(PLAYER_CANVAS) as HTMLCanvasElement | null; const l = live();
        const v = l?.pv.view;
        if (!c || !v) return null;
        const vw = v.right - v.left, vh = v.bottom - v.top;
        const z = this.sizeOf(c); const bw = c.width, bh = c.height, boxW = z.w, boxH = z.h;
        if (!(vw > 0 && vh > 0 && bw > 0 && bh > 0)) return null;
        const s = Math.max(boxW / bw, boxH / bh);                 // object-fit: cover
        return { toLocal: (x, y) => ({ x: ((x - v.left) / vw * bw - bw / 2) * s + boxW / 2, y: ((y - v.top) / vh * bh - bh / 2) * s + boxH / 2 }), scale: bw / vw * s };
      },
      shows: (map) => { const l = live(); return !!l && this.mapOf(l.t) === map; },
      size: () => { const c = doc.getElementById(PLAYER_CANVAS) as HTMLCanvasElement | null; return c ? this.sizeOf(c) : { w: 0, h: 0 }; },
      players: true,
    };
  }

  /** Starts the drawing loop when there is something to draw. */
  /**
   * The loop runs only while something changes (the camera, an effect, a token, the TV's view) and for a moment
   * after; then it sleeps until woken (Atlas changed, the map was panned or zoomed, an effect was touched). A
   * loop that never sleeps keeps the browser drawing every frame next to Atlas, which slows Atlas down.
   */
  wake(): void {
    this.still = 0;
    this.hook();
    if (this.loop) return;
    // nothing drawn: its chores only, once a frame however often it's woken (a drag wakes it at the mouse's rate, up
    // to a thousand times a second, and Atlas's store changes more than once a frame)
    if (this.idle()) {
      if (!this.choresAsked) this.choresAsked = window.requestAnimationFrame(() => { this.choresAsked = 0; if (!this.idle()) { this.wake(); return; } this.clearPainters(); this.chores(); });
      return;
    }
    const step = () => {
      this.loop = 0;
      this.frame();
      const busy = !!this.placing || !!this.dragging || this.lightMoving.size > 0 || this.effects.some((e) => !e.lasting);
      if (this.idle()) { this.clearPainters(); return; }
      // one loop only: a wake() during the frame has already asked for the next one
      if (!this.loop && (busy || this.still < 6)) this.loop = window.requestAnimationFrame(step);
    };
    this.loop = window.requestAnimationFrame(step);
  }
  /** Frames in a row with nothing changed. */
  private still = 0;
  /**
   * Nothing to draw: no effects, none being placed, and no token with a condition that has an aura (drawn with no
   * spell out too: they were only drawn while one was).
   */
  private idle(): boolean { return !this.effects.length && !this.placing && !this.aurasAny(); }
  /** Whether a token on an open map has a condition with an aura, by its map's state (Atlas makes a new one on any change). */
  private aurasSeen = new WeakMap<object, { any: boolean; at: number }>();
  private aurasAny(): boolean {
    if (!this.settings.conditionAuras) return false;
    const now = Date.now();
    for (const t of this.atlasTabs()) {
      const st = t.store.getState?.(); if (!st || typeof st !== 'object') continue;
      // (looked at again now and then too: a condition's look can change in the collection's settings alone)
      const was = this.aurasSeen.get(st);
      if (was && now - was.at < 3000) { if (was.any) return true; continue; }
      const tokens = (st.objects?.tokens ?? {}) as Record<string, { conditions?: unknown[] }>;
      let any = false, defs: ConditionDef[] | null = null;
      for (const id of Object.keys(tokens)) {
        const conds = tokens[id]?.conditions; if (!Array.isArray(conds) || !conds.length) continue;
        defs ??= this.conditionDefs(t);
        if (conds.some((c) => String(c) !== IN_SPELL_ID && !!markOf(defs?.find((d) => d.id === String(c))?.name ?? ''))) { any = true; break; }
      }
      this.aurasSeen.set(st, { any, at: now });
      if (any) return true;
    }
    return false;
  }
  /** The next frame's chores, asked for (nothing drawn). */
  private choresAsked = 0;
  private lastSig = '';
  private hooked = new WeakSet<object>();
  /** Wakes the loop on what moves things: Atlas's store, its camera, the TV window's pointer and wheel. */
  private hook(): void {
    const wake = () => this.wake();
    for (const t of this.atlasTabs()) {
      this.watchAtlasHistory(t);
      // (only for what the add-on draws from: Atlas changes its store all the time for things it doesn't (fog, what
      // the player window shows, dice, its own windows), and waking for each of those kept the add-on drawing)
      if (t.store && !this.hooked.has(t.store) && typeof t.store.subscribe === 'function') { this.hooked.add(t.store); this.register(t.store.subscribe((now: unknown, before: unknown) => { if (storeMatters(now, before)) wake(); })); }
      const vp = t.viewport;
      if (vp && !this.hooked.has(vp) && typeof vp.on === 'function') {
        this.hooked.add(vp);
        for (const ev of ['moved', 'zoomed', 'moved-end', 'zoomed-end']) vp.on(ev, wake);
        this.register(() => { for (const ev of ['moved', 'zoomed', 'moved-end', 'zoomed-end']) vp.off?.(ev, wake); });
      }
    }
    for (const d of this.docs()) {
      if (this.hooked.has(d)) continue;
      this.hooked.add(d);
      const o = { capture: true, passive: true } as AddEventListenerOptions;
      // (the pointer moving only while a button's held: something being dragged, which Atlas may show before it says
      // so; a plain move of the mouse woke the loop every time, anywhere in Obsidian)
      const moved = (e: Event) => { if ((e as PointerEvent).buttons) wake(); };
      d.addEventListener('pointermove', moved, o);
      for (const ev of ['pointerdown', 'pointerup', 'wheel', 'keydown']) d.addEventListener(ev, wake, o);
      d.defaultView?.addEventListener('resize', wake);
      this.register(() => { d.removeEventListener('pointermove', moved, o); for (const ev of ['pointerdown', 'pointerup', 'wheel', 'keydown']) d.removeEventListener(ev, wake, o); d.defaultView?.removeEventListener('resize', wake); });
    }
  }
  /** Everything a frame draws from: when it is the same as last frame's, the loop can go to sleep. */
  private signature(): string {
    const parts: unknown[] = [this.effects, this.placing?.preview ?? null, this.selected?.ids ?? [], artInfo.size];
    for (const t of this.atlasTabs()) {
      const vp = t.viewport;
      const z = t.canvas ? this.sizeOf(t.canvas) : null;
      parts.push(vp?.x, vp?.y, vp?.scale?.x, z?.w, z?.h, this.idOf(t.store?.getState?.()?.objects?.tokens));
      const pv = playersViewOf(t.renderer);
      if (pv?.view) parts.push(pv.view.left, pv.view.top, pv.view.right, pv.view.bottom);
    }
    return JSON.stringify(parts);
  }
  private ids = new WeakMap<object, number>(); private nextId = 1;
  private idOf(o: unknown): number { if (!o || typeof o !== 'object') return 0; let n = this.ids.get(o); if (!n) { n = this.nextId++; this.ids.set(o, n); } return n; }

  private clearPainters(): void { for (const p of this.painters.values()) p.stop(); for (const p of this.pixiPainters.values()) p.stop(); }

  /** One frame: instant effects run out, every surface is drawn. */
  frameNo = 0;
  frame(now = Date.now()): void {
    this.frameNo++;
    const sig = this.signature();
    if (sig === this.lastSig) this.still++; else { this.still = 0; this.lastSig = sig; }
    const out = new Set<string>();
    const before = this.effects.length;
    const still = this.effects.filter((e) => {
      if (e.lasting) return true;
      const ms = instantMs(e);
      if (now - e.started >= ms) return false;
      if (now - e.started >= ms - FADE_MS) out.add(e.id);
      return true;
    });
    if (still.length !== before) { this.effects = still; this.saveSoon(); }
    const world = this.world();
    const live = new Set<object>();
    // in Atlas's own canvas, under the tokens, where it can be; else over it (the overlay)
    let inCanvas = false;
    // (a spell drawn as Atlas's area alone has no animation: Atlas draws it)
    // (Atlas Online view: none, as online players see none: only Atlas's own areas, lights and tokens; you still see where you aim)
    const drawn = this.drawnNow();
    for (const t of this.atlasTabs()) {
      const kit = this.noCanvas.has(t.viewport) ? null : kitOf(t.viewport);
      let mine = drawn;
      if (kit) {
        let pp = this.pixiPainters.get(t.view);
        // Atlas's canvas went wrong for effects once: drawn over it from then on (as before)
        const giveUp = (e: unknown) => { this.noCanvas.add(t.viewport); this.pixiPainters.get(t.view)?.stop(); this.pixiPainters.delete(t.view); console.error('Combat+: drawing in Atlas’s canvas went wrong; drawing over it instead', e); this.wake(); };
        if (!pp) { pp = new PixiPainter(kit, t.viewport, t.renderer, world, (path) => this.readFile(path), () => this.wake(), giveUp); this.pixiPainters.set(t.view, pp); }
        // (Combat+'s look is HD; Smooth only where HD can't run: a computer whose graphics can't, Pixel no more)
        pp.pixel = false; pp.hd = true;
        // (HD's looks made ready in the background as soon as it's chosen: not when the first spell of a kind is cast)
        // (in Atlas's own context, where they're drawn)
        if (pp.hd && !this.warmed) { this.warmed = true; pp.warm(); } pp.pixelsPerSquare = this.settings.pixelsPerSquare > 1 ? this.settings.pixelsPerSquare : 8;
        const px = pp, map = this.mapOf(t), pl = this.placing;
        const shown = pl && pl.tab.view === t.view && this.aimShown();
        const aim = shown ? pl.preview : null, aimRange = shown && this.settings.aimRange ? pl.range ?? null : null;
        let fine = true;
        const auras = pp.hd ? this.conditionAuras(t, map, now) : [];
        try { px.paint(auras.length ? [...drawn, ...auras] : drawn, now, out, map, aim, this.settings.aimLook, aimRange); } catch (e) { fine = false; giveUp(e); }
        if (fine) { inCanvas = true; mine = drawn.filter((e) => !PixiPainter.wants(e)); }
      }
      let p = this.painters.get(t.view); if (!p) { p = new Painter(this.tabSurface(t), world); this.painters.set(t.view, p); }
      const pl = this.placing;
      const dom = p, list = mine; this.safely('drawing over the map', () => dom.paint(list, now, out, pl && pl.tab.view === t.view ? [pl.preview, pl.range ?? null] : null)); live.add(t.view);
    }
    for (const [k, p] of this.pixiPainters) if (!live.has(k)) { p.stop(); this.pixiPainters.delete(k); }
    // the TV is a copy of Atlas's canvas: effects in it reach the TV that way
    if (!inCanvas) for (const l of this.app.workspace.getLeavesOfType(PLAYER_VIEW)) {
      const doc = l.view.containerEl.ownerDocument;
      let p = this.painters.get(doc); if (!p) { p = new Painter(this.playerSurface(doc), world); this.painters.set(doc, p); }
      const pp = p, aim = this.aimShown() ? this.placing?.preview ?? null : null; this.safely('drawing on the TV', () => pp.paint(drawn, now, out, aim)); live.add(doc);
    }
    for (const [k, p] of this.painters) if (!live.has(k)) { p.stop(); this.painters.delete(k); }
    this.chores();
  }

  /**
   * What's kept in step with Atlas whether or not a spell is drawn: its areas, lights, walls and conditions, the
   * cards of who was hit, the spell's part of Atlas's area window. Run every frame, and on every wake-up when no
   * spell is on the map (a card closed, an area clicked).
   */
  private chores(): void {
    // a move waiting for its ability to be placed
    if (this.walkNext) this.safely('moving after', () => this.walkWhenFree());
    // each on its own: one going wrong never stops the others (lights and walls are kept in step whatever happens)
    this.safely('selection', () => this.paintSelection());
    this.safely('placing with Atlas’s tool', () => this.watchAtlasPlacing());
    this.safely('areas', () => this.syncAreas());
    this.safely('range for online players', () => this.syncRangeArea());
    this.safely('lights', () => this.syncLights());
    this.safely('catching', () => this.catchPending());
    this.safely('conditions', () => this.syncConditions());
    this.safely('caught', () => this.paintCaught());
    this.safely('Atlas’s area window', () => this.paintPopover());
    this.safely('rounds', () => this.paintRounds());
    this.safely('markers', () => this.hideMarkers());
    this.safely('walls', () => this.syncWalls());
    this.safely('terrain and summoned things', () => this.syncMade());
    this.safely('the movement ruler', () => { for (const t of this.atlasTabs()) this.hookRuler(t); });
  }

  /** The effects drawn in each Atlas tab's canvas. */
  private pixiPainters = new Map<object, PixiPainter>();
  /** Atlas canvases that wouldn't take effects (they are drawn over these). */
  private noCanvas = new WeakSet<object>();

  /** A vault file's bytes (null: not there). */
  async readFile(path: string): Promise<ArrayBuffer | null> {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof TFile ? this.app.vault.readBinary(f) : null;
  }

  /** Runs one part of a frame; a failure is reported once (in the console) instead of stopping the rest. */
  private failed = new Set<string>();
  private safely(what: string, f: () => void): void {
    try { f(); }
    catch (e) {
      if (this.failed.has(what)) return;
      this.failed.add(what);
      console.error(`Combat+: ${what} went wrong`, e);
      new Notice(`Combat+: ${what} went wrong (${e instanceof Error ? e.message : String(e)}). The rest carries on.`, 12000);
    }
  }

  /** The picked effects' outlines (and one alone's controls), on the DM's view of their map. */
  private paintSelection(): void {
    const sel = this.selected;
    if (sel) { const ids = sel.ids.filter((id) => this.effects.some((e) => e.id === id)); if (ids.length !== sel.ids.length) this.selected = ids.length ? { ids, tab: sel.tab } : null; }
    const now = this.selected;
    for (const t of this.atlasTabs()) {
      const p = this.painters.get(t.view); if (!p) continue;
      const layer = p.surface.layer(), m = layer ? p.surface.mapping() : null;
      if (!now || now.tab.view !== t.view || !m) { paintHandles(layer, m, null); continue; }
      const sc = this.scaleOf(t);
      const list = this.effects.filter((e) => now.ids.includes(e.id) && e.map === this.mapOf(t)).flatMap((e) => {
        const tok = e.token ? this.tokenOf(t, e.token) : null;
        if (e.token && !tok) return [];
        return [controlsOf(e, sc, tok, this.boxFor(e, t), 1 / m.scale)];
      });
      paintHandles(layer, m, list);
    }
  }

  /** An effect's middle (where a box picks it): its centre, or a cone or line's middle. */
  middleOf(e: Effect, t: Tab): Point { const b = this.boxFor(e, t); return { x: b.cx, y: b.cy }; }

  // ── Atlas's own areas: each spell one of them too (Atlas 0.15 on) ──
  /** What was last written to, or seen of, each effect's Atlas area: its shape (to tell who changed it), its light, its look. */
  private areaSeen = new Map<string, { shape: string; light: string; look: string; opts?: string; at?: Point }>();
  /** Effects whose light their Atlas area gives (so the add-on puts up none of its own). */
  private areaLight = new Set<string>();

  /**
   * The effects the add-on draws itself: not those Atlas draws (a spell that's only its area), and none in Atlas Online
   * view (online players see none of them: only Atlas's own areas, lights and tokens).
   */
  drawnNow(): Effect[] { return this.settings.online ? [] : this.effects.filter((e) => !((e.draw === 'area' || this.atlasOnly(e)) && e.measure)); }
  /**
   * A spell none of the animation packs has an animation for, with Atlas Effects for the rest (Settings → Animation
   * files): shown as Atlas's own area alone, as the Atlas Effects style shows it (a bolt, a spell on a creature or a
   * wall too). Combat+ still draws one that Atlas has no area for.
   */
  /**
   * The look (Fire, Frost…) a spell's Atlas area is given. None under an animation Combat+ plays on your screen: the
   * flames would be drawn twice, and an area looks the same to everyone. Kept where Atlas's area is all there is
   * (Atlas Effects, Atlas Online view, effects off, "Atlas's area only"), and on an area you drew yourself.
   */
  areaLook(e: Effect): string {
    const look = e.look && (AREA_LOOKS as readonly string[]).includes(e.look) ? e.look : '';
    if (!look) return '';
    const s = this.settings;
    const animated = !s.online && s.animations && e.draw !== 'area' && !this.atlasOnly(e);
    const yours = !!e.measure && !!s.areas[e.measure] && !s.areas[e.measure].mine;
    return animated && !yours ? '' : look;
  }
  atlasOnly(e: Effect): boolean {
    const s = this.settings;
    return !s.online && !s.noJb2a && s.animations && s.restLook === 'atlas' && !e.file && e.draw !== 'animation' && !e.id.startsWith('preview');
  }

  /**
   * Atlas Online: players see only Atlas's own things, so while you aim a spell they're shown (as set: its range, for
   * whose spells), its range ring is put up as a plain Atlas area (no look), moved as the caster is chosen, and taken
   * away when the aiming ends. Outside Atlas's undo.
   */
  private rangeArea: { tab: Tab; id: string; key: string } | null = null;
  syncRangeArea(): void {
    const pl = this.placing;
    const ring = pl?.range ?? null;
    const want = pl && ring && this.settings.online && this.settings.showAim && this.settings.aimRange && this.areasOn(pl.tab) && this.aimShown()
      ? atlasAreaOf({ ...ring, id: 'preview-range' }, boxOf(ring, this.scaleOf(pl.tab), null), true) : null;
    const had = this.rangeArea;
    if (had && (!want || had.tab !== pl?.tab)) {
      const st = had.tab.store.getState?.(); const del = st ? opsOf(st).deleteMeasure : undefined;
      if (st && del && st.objects?.measures?.[had.id]) this.untracked(had.tab, () => del(had.id));
      this.rangeArea = null;
    }
    if (!want || !pl) return;
    const key = areaKey(want);
    const st = pl.tab.store.getState();
    if (this.rangeArea) {
      if (this.rangeArea.key === key) return;
      const up = opsOf(st).updateMeasure, id = this.rangeArea.id;
      if (up && st.objects?.measures?.[id]) { this.untracked(pl.tab, () => up(id, { ...want })); this.rangeArea.key = key; return; }
      this.rangeArea = null;
    }
    const made: { id: string | null } = { id: null };
    this.untracked(pl.tab, () => { made.id = st.addMeasure!({ ...want, walls: false }); });
    if (typeof made.id === 'string' && made.id) this.rangeArea = { tab: pl.tab, id: made.id, key };
  }

  /** Whether a map tab's Atlas keeps areas (0.15 on) and the add-on is to use them. */
  areasOn(t: Tab): boolean {
    const st = t.store.getState?.();
    // (Atlas 0.21 on: changed and removed as any object, `patchObject` and `removeObjects`)
    const ops = st ? opsOf(st) : null;
    return (this.settings.atlasAreas || this.settings.online) && !!st && typeof st.addMeasure === 'function' && !!ops?.deleteMeasure && !!ops.updateMeasure && !st.isPlayerView;
  }

  /** Atlas's light for an effect's area: as the add-on would put it up, in Atlas's words; null for none. */
  private areaLightOf(t: Tab, e: Effect, a: AreaShape | null): Record<string, unknown> | null {
    if (e.areaLight === 'none' || !a) return null;
    if (e.areaLight === 'atlas') { const sc = this.scaleOf(t); return atlasLightOf(a, e.look, pxPerFoot(sc), sc.cell, e.colour); }
    if (!e.light || !e.lasting || !areaCarries(a, e.light.mode === 'darkness')) return null;
    const tok = e.token ? this.tokenOf(t, e.token) : null;
    const pl = placedLights(e, e.light, this.boxFor(e, t), tok, pxPerFoot(this.scaleOf(t)))[0];
    return pl ? { ...pl.emission } : null;
  }

  /**
   * Keeps each spell's Atlas area in step with it, both ways: made when it's cast (or when its map opens, for one
   * from before), changed when the add-on changes the spell, the spell changed when you change the area in Atlas
   * (its handles, its colour), the spell ended when you delete the area in Atlas, and the area deleted when the
   * spell ends. Written outside Atlas's undo: the add-on's spells have their own.
   */
  syncAreas(): void {
    let changed = false;
    const ended: string[] = [];
    for (const t of this.atlasTabs()) {
      if (!this.areasOn(t)) {
        // switched off: the areas the add-on made go (the spells stay, drawn by the add-on alone)
        const st0 = t.store.getState?.(); const map0 = this.mapOf(t);
        const del0 = st0 ? opsOf(st0).deleteMeasure : undefined;
        if (!st0 || st0.isPlayerView || !del0) continue;
        for (const [id, rec] of Object.entries(this.settings.areas)) {
          if (rec.map !== map0) continue;
          if (rec.mine && st0.objects?.measures?.[id]) this.untracked(t, () => del0(id));
          delete this.settings.areas[id]; changed = true;
        }
        for (const e of this.effects) if (e.map === map0 && e.measure) { delete e.measure; this.areaSeen.delete(e.id); this.areaLight.delete(e.id); changed = true; }
        continue;
      }
      const st = t.store.getState(); const map = this.mapOf(t);
      const measures = st.objects?.measures ?? {};
      const sc = this.scaleOf(t); const ppf = pxPerFoot(sc);
      const live = new Set<string>();
      for (const e of this.effects) {
        // (one drawn as its animation alone has no Atlas area, except in Atlas Online view, where that's all there is)
        if (e.map !== map || e.id.startsWith('preview') || (e.draw === 'animation' && !this.settings.online)) continue;
        const tok = e.token ? this.tokenOf(t, e.token) : null;
        if (e.token && !tok) continue;
        const want = atlasAreaOf(e, boxOf(e, sc, tok), this.settings.online || this.atlasOnly(e), e.shape === 'wall' ? { points: wallPoints(e, tok), width: wallThickness(e, sc, false) } : undefined, tok);
        if (!want) continue;
        if (this.fitCone(e, t)) changed = true;
        // through walls, the GM's alone: as chosen in the cast window
        const pierce = !!e.throughWalls || this.settings.throughWalls;
        const opts = { walls: pierce ? false : undefined, hidden: e.hidden ? true : undefined };
        const optsKey = JSON.stringify(opts);
        const light = this.areaLightOf(t, e, want);
        const lightKey = JSON.stringify(light);
        const look = this.areaLook(e);
        if (light) this.areaLight.add(e.id); else this.areaLight.delete(e.id);
        const m = e.measure ? measures[e.measure] : undefined;
        if (e.measure && !m) {
          // deleted in Atlas (by you, or Atlas's undo): the spell ends with it; one never made yet is made below
          if (this.areaSeen.has(e.id) || this.settings.areas[e.measure]) { ended.push(e.id); delete this.settings.areas[e.measure]; this.areaSeen.delete(e.id); changed = true; continue; }
          delete e.measure;
        }
        if (!e.measure) {
          const made: { id: string | null } = { id: null };
          this.untracked(t, () => { made.id = st.addMeasure!({ ...want, ...(pierce ? { walls: false } : {}), ...(e.hidden ? { hidden: true } : {}), ...(light ? { light } : {}), ...(look ? { effect: look } : {}) }); });
          const id = made.id;
          if (typeof id === 'string' && id) {
            e.measure = id; this.settings.areas[id] = { map, effect: e.id, mine: true };
            this.areaSeen.set(e.id, { shape: areaKey(want), light: lightKey, look, opts: optsKey, at: want.points[0] });
            live.add(id); changed = true;
          }
          continue;
        }
        live.add(e.measure);
        const seen = this.areaSeen.get(e.id);
        const now = areaKey(m);
        if (seen && now !== seen.shape) {
          // changed in Atlas: the spell takes its new shape, place, size and colour
          // (a wall keeps its corners: moved as a whole, by as far as its area's first end moved)
          const p0 = Array.isArray(m?.['points']) ? (m?.['points'] as Point[])[0] : undefined;
          const was = this.areaSeen.get(e.id)?.at;
          const moved = e.shape === 'wall' ? (p0 && was && e.at ? { ...e, at: { x: e.at.x + p0.x - was.x, y: e.at.y + p0.y - was.y } } : null) : effectFromArea(e, m as unknown as AreaShape, ppf, sc.cell);
          if (moved) { Object.assign(e, moved); if (!moved.token) { delete e.token; delete e.offset; delete e.turn; } if (moved.dir === undefined) delete e.dir; }
          const tk2 = e.token ? this.tokenOf(t, e.token) : null;
          const again = atlasAreaOf(e, boxOf(e, sc, tk2), this.settings.online || this.atlasOnly(e), e.shape === 'wall' ? { points: wallPoints(e, tk2), width: wallThickness(e, sc, false) } : undefined, tk2);
          this.areaSeen.set(e.id, { ...seen, shape: areaKey(again ?? m), at: (again ?? (m as unknown as AreaShape)).points?.[0] });
          // (a wall's own area put where the wall now is, its length and corners as they were)
          if (e.shape === 'wall' && again && areaKey(again) !== now) { this.untracked(t, () => opsOf(st).updateMeasure!(e.measure!, { points: again.points, width: again.width })); this.areaSeen.set(e.id, { ...seen, shape: areaKey(again), at: again.points[0] }); }
          changed = true;
          continue;
        }
        // changed by the add-on (moved, resized, its light or look): Atlas's area too
        const changes: Record<string, unknown> = {};
        if (!seen || areaKey(want) !== seen.shape) Object.assign(changes, { shape: want.shape, points: want.points, width: want.width, color: want.color, follows: want.follows, aura: want.aura });
        if (!seen || lightKey !== seen.light) changes['light'] = light ?? undefined;
        if (!seen || look !== seen.look) changes['effect'] = look || undefined;
        if (!seen || (seen.opts !== undefined && optsKey !== seen.opts)) Object.assign(changes, opts);
        if (Object.keys(changes).length) {
          this.untracked(t, () => opsOf(st).updateMeasure!(e.measure!, changes));
          this.areaSeen.set(e.id, { shape: areaKey(want), light: lightKey, look, opts: seen?.opts !== undefined || !seen ? optsKey : undefined, at: want.points[0] });
        }
      }
      // a wall with corners: its other stretches, a line of Atlas's each (an Atlas line is straight). Deleted in
      // Atlas: the spell ends, as with its own area; moved there: put back along the wall.
      for (const e of this.effects) {
        if (e.map !== map || e.shape !== 'wall' || !e.measure || !live.has(e.measure) || ended.includes(e.id)) continue;
        const tok = e.token ? this.tokenOf(t, e.token) : null;
        const more = wallMore(e, { points: wallPoints(e, tok), width: wallThickness(e, sc, false) });
        const pierce = !!e.throughWalls || this.settings.throughWalls;
        const look = this.areaLook(e);
        const had = Object.entries(this.settings.areas).filter(([, r]) => r.map === map && r.effect === e.id && r.piece);
        if (had.some(([id]) => !measures[id] && this.areaSeen.has(`${e.id}#${id}`))) { ended.push(e.id); continue; }
        more.forEach((line, i) => {
          const light = this.areaLightOf(t, e, line);
          const key = JSON.stringify([areaKey(line), light, look, pierce, !!e.hidden]);
          const id = had.find(([, r]) => r.piece === i + 1)?.[0];
          if (id && measures[id]) {
            live.add(id);
            const seenKey = `${e.id}#${id}`;
            if (this.areaSeen.get(seenKey)?.shape === key && areaKey(measures[id]) === areaKey(line)) return;
            this.untracked(t, () => opsOf(st).updateMeasure!(id, { shape: 'line', points: line.points, width: line.width, color: line.color, light: light ?? undefined, effect: look || undefined, walls: pierce ? false : undefined, hidden: e.hidden ? true : undefined }));
            this.areaSeen.set(seenKey, { shape: key, light: '', look });
            return;
          }
          if (id) delete this.settings.areas[id];
          const made: { id: string | null } = { id: null };
          this.untracked(t, () => { made.id = st.addMeasure!({ ...line, ...(pierce ? { walls: false } : {}), ...(e.hidden ? { hidden: true } : {}), ...(light ? { light } : {}), ...(look ? { effect: look } : {}) }); });
          if (typeof made.id === 'string' && made.id) {
            this.settings.areas[made.id] = { map, effect: e.id, mine: true, piece: i + 1 };
            this.areaSeen.set(`${e.id}#${made.id}`, { shape: key, light: '', look });
            live.add(made.id); changed = true;
          }
        });
      }
      // the areas of spells that have ended (or were undone): gone with them
      for (const [id, rec] of Object.entries(this.settings.areas)) {
        if (rec.map !== map || live.has(id)) continue;
        if (rec.mine && measures[id]) this.untracked(t, () => opsOf(st).deleteMeasure!(id));
        if (rec.piece) this.areaSeen.delete(`${rec.effect}#${id}`);
        delete this.settings.areas[id]; changed = true;
      }
    }
    if (ended.length) this.endMany(ended);
    if (changed) this.saveSoon();
  }

  // ── conditions: "In a spell" on creatures inside a spell, and the conditions a spell gives them ──
  /** Collections asked to take the "In a spell" condition (once each). */
  private markerAsked = new Set<string>();

  /** The collection a map tab's map is in (its folder in Atlas's collections), or the store's own. */
  collectionOf(t: Tab): string | null {
    const id = /collections\/([^/]+)\//.exec(this.mapOf(t))?.[1] ?? t.store.getState()?.currentCollectionId;
    return typeof id === 'string' && id ? id : null;
  }

  /** Atlas's collections (through the tab's services). */
  private assetsOf(t: Tab): AtlasAssets | null {
    const a = call<AtlasAssets>(t.view.serviceManager, 'getAssetService');
    return a && typeof a.getCollectionSettings === 'function' ? a : null;
  }

  /** Each condition's aura as first seen on a token (its id: token and condition), so it carries on smoothly. */
  private auraSince = new Map<string, number>();
  /**
   * Combat+ (HD): an aura on each token for each of its conditions that has one (Charmed: hearts; Restrained: chains;
   * Burning: flames…), drawn while it has it. Not saved, not counted: only drawn.
   */
  private conditionAuras(t: Tab, map: string, now: number): Effect[] {
    if (!this.settings.conditionAuras) return [];
    const st = t.store.getState?.();
    const tokens = (st?.objects?.tokens ?? {}) as Record<string, { x?: number; y?: number; conditions?: unknown[]; hidden?: boolean }>;
    const ids = Object.keys(tokens); if (!ids.length) return [];
    const defs = this.conditionDefs(t) as (ConditionDef & { color?: string })[];
    const out: Effect[] = [], seen = new Set<string>();
    for (const id of ids) {
      const tok = tokens[id]; const conds = Array.isArray(tok?.conditions) ? tok.conditions.map(String) : [];
      for (const c of conds) {
        if (c === IN_SPELL_ID) continue;
        const d = defs.find((x) => x.id === c); if (!d || !markOf(d.name)) continue;
        const key = `cond:${id}:${c}`; seen.add(key);
        if (!this.auraSince.has(key)) this.auraSince.set(key, now);
        const colour = typeof d.color === 'string' && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#c9b8ff';
        out.push({ id: key, map, name: d.name, shape: 'emanation', size: 0, at: { x: tok.x ?? 0, y: tok.y ?? 0 }, token: id, on: true, lasting: true, condition: true, colour, colour2: '#ffffff', started: this.auraSince.get(key) ?? now });
      }
    }
    for (const k of [...this.auraSince.keys()]) if (!seen.has(k) && ids.some((i) => k.startsWith(`cond:${i}:`))) this.auraSince.delete(k);
    return out;
  }

  /** The conditions of the open map's collection (its game system's, and the DM's own). */
  conditionDefs(t: Tab | null = this.atlasTab()): ConditionDef[] {
    if (!t) return [];
    const id = this.collectionOf(t); const a = this.assetsOf(t);
    if (!id || !a) return [];
    try { return (a.getCollectionSettings(id).conditions ?? []).filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string'); } catch { return []; }
  }

  /** One of the open map's collection settings (Atlas's), or undefined. */
  collectionValue(t: Tab | null, key: string): unknown {
    if (!t) return undefined;
    const id = this.collectionOf(t); const a = this.assetsOf(t);
    try { return id && a ? a.getCollectionSettings(id)[key] : undefined; } catch { return undefined; }
  }

  /**
   * A token's hit points among its Atlas resources: the collection's resource for them (its field `hp`, or named
   * HP, Hit Points or Health), and whether it fills up as damage is taken (marked, as Daggerheart's are) or drains.
   */
  hpOf(t: Tab, res: Record<string, { current: number; max: number }>): { key: string; fills: boolean } | null {
    const defs = this.collectionValue(t, 'resources');
    if (Array.isArray(defs)) {
      const d = (defs as { key?: string; name?: string; field?: string; direction?: string }[]).find((x) => x && typeof x.key === 'string' && res[x.key] && (/^(hp|hit_?points|health)$/i.test(x.field ?? '') || /^(hp|hit points|health)$/i.test((x.name ?? '').trim())));
      if (d?.key) return { key: d.key, fills: d.direction === 'fills' };
    }
    const k = ['hp', 'health', 'hitpoints'].find((x) => res[x]);
    return k ? { key: k, fills: false } : null;
  }

  /** The game system a tab's map plays by (Atlas's preset id for it, from its collection), or "" when it can't tell. */
  systemOf(t: Tab | null = this.atlasTab()): string {
    if (!t) return '';
    const id = this.collectionOf(t); const a = this.assetsOf(t);
    try { const v = id && a ? a.getCollectionSettings(id)['systemPresetId'] : undefined; return typeof v === 'string' ? v : ''; } catch { return ''; }
  }

  /** How long a round lasts in a map's game system (seconds): as you set it, else the game's own; undefined: rounds only. */
  roundSecs(t: Tab | null = this.atlasTab()): number | undefined {
    const sid = this.systemOf(t);
    const v = this.settings.roundSecs[sid] ?? ROUND_SECS[sid] ?? (this.rulesOf(t, sid) === 'pf2e' ? 6 : undefined);
    return typeof v === 'number' && v > 0 ? v : undefined;
  }

  /** The names of the collection's conditions a spell can give (not the add-on's own marker). */
  /** Extra damage (Sneak Attack, Divine Smite…) rolled onto every row of a card that hit. False: not read. */
  async addExtraDamage(id: string, text: string, from?: string): Promise<boolean> {
    const c = this.settings.caught.find((x) => x.id === id); if (!c?.roll || !text.trim()) return false;
    const t = this.atlasTabs().find((x) => this.mapOf(x) === c.map);
    const type = c.spec?.damage[0]?.type ?? '';
    let done = false;
    for (const r of c.roll.rows) {
      if (r.applied || !(r.outcome === 'hit' || r.outcome === 'crit' || r.outcome === 'unknown')) continue;
      const stats = t ? await this.statsOfToken(t, r.id) : null;
      if (!addExtra(r, text, type, stats, c.spec?.spell !== false)) return false;
      done = true;
    }
    if (done && from) c.added = [...(c.added ?? []), from];
    if (done) { this.saveSoon(); this.wake(); }
    return done;
  }
  /** A player's own save, as they rolled it: its row saved or failed, with its damage then. */
  ownSave(id: string, token: string, saved: boolean): void {
    const c = this.settings.caught.find((x) => x.id === id); const r = c?.roll?.rows.find((x) => x.id === token);
    if (!r?.own || r.applied) return;
    const d = saved ? r.own.saved : r.own.failed;
    Object.assign(r, { outcome: saved ? 'saved' : 'failed', rolled: d.rolled, damage: d.damage, note: 'their player rolled' });
    if (d.why) r.why = d.why; else delete r.why;
    delete r.own;
    if (!saved && c?.push && !c.push.at?.[token]) { const t = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (t) this.pushNow(t, c.name, c.push.dist, c.push.from, c.push.r, [token], c); }
    this.saveSoon(); this.wake();
  }
  /** (Pathfinder 2e) a player's own save, as they rolled it: its degree, with its damage and conditions then. */
  ownDegree(id: string, token: string, d: number): void {
    const c = this.settings.caught.find((x) => x.id === id); const r = c?.roll?.rows.find((x) => x.id === token);
    const at = r?.ownDegrees?.[d]; if (!r || !at || r.applied) return;
    const OUTS = ['critFailed', 'failed', 'saved', 'critSaved'] as const;
    Object.assign(r, { outcome: OUTS[d], degree: d, rolled: at.rolled, damage: at.damage, note: 'their player rolled' });
    if (at.why) r.why = at.why; else delete r.why;
    if (at.conds?.length) r.conds = at.conds; else delete r.conds;
    delete r.ownDegrees;
    this.saveSoon(); this.wake();
  }
  /** A condition put on a creature from a hit card (once; not tracked: you take it off). */
  giveCondition(map: string, token: string, name: string, b?: HTMLElement): void {
    const t = this.atlasTabs().find((x) => this.mapOf(x) === map); const st = t?.store.getState?.();
    if (!t || !st) return;
    // (a valued one, Pathfinder 2e's "Frightened 2": its value, or the one it has if higher; they don't add up)
    const { name: bare, value } = condValue(name);
    const [id] = idsOf([bare], this.conditionDefs(t)); if (!id) { new Notice(`Combat+: no “${bare}” condition in this collection.`); return; }
    // (one in the initiative tracker with no token keeps its conditions there)
    const en = this.entryOf(t, token);
    if (en) {
      if (typeof st.updateInitiativeEntry !== 'function') return;
      const vals = (en as { conditionValues?: Record<string, number> }).conditionValues ?? {};
      st.updateInitiativeEntry(en.id, { conditions: [...new Set([...(en.conditions ?? []), id])], ...(value ? { conditionValues: { ...vals, [id]: Math.max(vals[id] ?? 0, value) } } : {}) });
    } else {
      if (typeof st.setTokensCondition !== 'function') return;
      st.setTokensCondition([token], id, true);
      const had = ((st.objects?.tokens?.[token] as { conditionValues?: Record<string, number> } | undefined)?.conditionValues ?? {})[id] ?? 0;
      const setV = (st as unknown as { setTokensConditionValue?: (ids: string[], c: string, v: number) => void }).setTokensConditionValue;
      if (value && typeof setV === 'function' && value > had) setV([token], id, value);
    }
    if (b) { b.textContent = `${name} given`; b.toggleAttribute('disabled', true); }
  }
  conditionNames(t: Tab | null = this.atlasTab()): string[] { return this.conditionDefs(t).filter((c) => c.id !== IN_SPELL_ID).map((c) => c.name); }

  /** Puts "In a spell" among the collection's conditions, if it isn't there yet. True when it is there now. */
  private ensureMarker(t: Tab): boolean {
    const defs = this.conditionDefs(t);
    if (defs.some((c) => c.id === IN_SPELL_ID)) return true;
    const id = this.collectionOf(t); const a = this.assetsOf(t);
    if (!id || !a || this.markerAsked.has(id)) return false;
    this.markerAsked.add(id);
    void a.updateCollectionSettings(id, { conditions: [...defs, { ...IN_SPELL }] }).then(() => this.wake()).catch((e: unknown) => { console.error('Combat+: could not add the “In a spell” condition', e); });
    return false;
  }

  /**
   * Whether an area catches a creature, as the collection's area rule says (Atlas's "an area covers a cell when"):
   * each square of its space is caught when half of it is covered (the default), its middle is, or any of it is.
   */
  caughtBy(e: Effect, b: ReturnType<typeof boxOf>, at: { x: number; y: number; r: number }, cell: number, pieces?: ReturnType<typeof wallPieces>, hitAt?: (p: Point) => boolean): boolean {
    const hit = hitAt ?? ((p: Point) => hitEffect(e, b, p, pieces));
    const n = Math.max(1, Math.round((2 * at.r) / cell));
    const side = (2 * at.r) / n;
    // (a wall or a creature smaller than a square: any of it, as before)
    const rule = e.shape === 'wall' ? 'any' : this.cellRule;
    const k = rule === 'centre' ? 1 : 5;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x0 = at.x - at.r + i * side, y0 = at.y - at.r + j * side;
      if (k === 1) { if (hit({ x: x0 + side / 2, y: y0 + side / 2 })) return true; continue; }
      // a square's spots: 5 × 5, from just inside its edges
      let got = 0;
      for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) {
        const p = { x: x0 + side * (0.04 + 0.92 * u / (k - 1)), y: y0 + side * (0.04 + 0.92 * v / (k - 1)) };
        if (hit(p)) { got++; if (rule === 'any') return true; }
      }
      if (rule === 'half' && got * 2 >= k * k) return true;
    }
    return false;
  }

  /** The tokens inside an effect on a tab's map now (any part of their space: their middle, or round it). */
  insideOf(t: Tab, e: Effect): string[] {
    const tokens = t.store.getState()?.objects?.tokens ?? {};
    // its Atlas area: Atlas's own count (its grid's rule, as far as walls let it), as Atlas rings them
    // (an octagon's Atlas area is only its circle: Combat+ counts it)
    const counted = e.measure && e.shape !== 'wall' && !tilted(e) && e.reach !== 'octagon' && !(e.reach === 'hexes' && e.hexGrid?.count === 'steps') && this.areasOn(t) ? this.atlasCount(t, e.measure) : null;
    // (a healing burst around its caster heals them too: Second Wind cast as an area, a healing aura)
    const selfToo = e.roll?.kind === 'heal' && (e.shape === 'emanation' || e.shape === 'radius');
    const leftOut = (id: string) => !selfToo && (id === e.caster || (e.shape === 'emanation' && id === e.token));
    // (a spell on a creature: that creature; first, as Atlas's count of the area round it left the creature itself out,
    // so its conditions went on nobody)
    if (e.on) { const own = e.token ? tokens[e.token] : undefined; return e.token && own && !own.offMap ? [e.token] : []; }
    if (counted) return counted.filter((id) => tokens[id] && !tokens[id].offMap && !leftOut(id));
    const s = this.scaleOf(t);
    const follow = e.token ? this.tokenOf(t, e.token) : null;
    if (e.token && !follow) return [];
    const b = boxOf(e, s, follow);
    const pieces = e.shape === 'wall' ? wallPieces(e, s, follow) : undefined;
    const out: string[] = [];
    for (const [id, tok] of Object.entries(tokens)) {
      // a cone, a line or an aura from its caster: the others in it, not the caster
      if (tok.offMap || leftOut(id)) continue;
      const at = this.tokenOf(t, id); if (!at) continue;
      // a cone aimed down from above: in three dimensions, each spot of the creature from its feet to its head
      // (as tall as its space is wide), and where it stands or flies
      if (tilted(e)) {
        const ppf = pxPerFoot(s), pl = placeOf(e, follow), d = pl.dir ?? 0, cs = Math.cos(d), sn = Math.sin(d);
        const foot = at.h ?? 0, tall = Math.max(1, (2 * at.r) / ppf);
        const hit3 = (p: Point) => { const dx = (p.x - pl.at.x) / ppf, dy = (p.y - pl.at.y) / ppf, x = dx * cs + dy * sn, y = -dx * sn + dy * cs; return [0, 0.25, 0.5, 0.75, 1].some((k) => inTiltedCone(e, x, y, foot + k * tall)); };
        if (this.caughtBy(e, b, at, s.cell, pieces, hit3)) out.push(id);
        continue;
      }
      if (this.caughtBy(e, b, at, s.cell, pieces)) out.push(id);
    }
    return out;
  }

  /**
   * Brings the conditions the add-on keeps in step: on every creature inside a lasting spell, "In a spell" and the
   * spell's conditions, off again when it leaves or the spell ends; on every creature caught in an instant spell
   * and not dealt with yet, "In a spell". Only what the add-on put on is taken off: a condition the creature had
   * already stays, and one you take off while it's still inside stays off.
   */
  private condKey = new WeakMap<object, string>();
  private condAt = new WeakMap<object, number>();
  private condTimer = 0;
  syncConditions(): void {
    // (a spell's own conditions go on whatever this setting says: it only adds the “In a spell” marker)
    if (!this.settings.markCreatures && !this.settings.marks.length && !this.effects.some((e) => e.lasting && e.conditions?.length)) return;
    let changed = false;
    for (const t of this.atlasTabs()) {
      const st = t.store.getState?.(); if (!st || st.isPlayerView || typeof st.setTokensCondition !== 'function') continue;
      const map = this.mapOf(t);
      const tokens = st.objects?.tokens ?? {};
      // (the same tokens, areas, spells and marks as last time: nothing to do; worked out every frame otherwise)
      const lasting = this.effects.filter((e) => e.map === map && e.lasting);
      const defs = this.conditionDefs(t);
      const key = [this.idOf(tokens), this.idOf(st.objects?.measures), this.idOf(this.settings.marks), this.settings.markCreatures, defs.map((d) => d.id).join(','), JSON.stringify(lasting)].join('|');
      if (this.condKey.get(t.view) === key) continue;
      // (while tokens are dragged: at most five times a second, and once more when they stop)
      const since = Date.now() - (this.condAt.get(t.view) ?? 0);
      const rest = (k: string | undefined) => k?.slice(k.indexOf('|'));
      if (since < 200 && rest(this.condKey.get(t.view)) === rest(key)) { if (!this.condTimer) this.condTimer = window.setTimeout(() => { this.condTimer = 0; this.wake(); }, 210 - since); continue; }
      this.condAt.set(t.view, Date.now());
      const marker = this.settings.markCreatures && this.ensureMarker(t);
      // what should be on, by whom: "effect|token|condition"
      const want = new Map<string, { from: string; token: string; cond: string }>();
      for (const e of this.effects) {
        if (e.map !== map || !e.lasting || e.bolt || e.outline || e.id.startsWith('preview')) continue;
        const conds = [...(marker ? [IN_SPELL_ID] : []), ...idsOf(e.conditions ?? [], defs)];
        if (!conds.length) continue;
        for (const token of this.insideOf(t, e)) for (const cond of conds) want.set(`${e.id}|${token}|${cond}`, { from: e.id, token, cond });
      }
      // (an instant spell's conditions go on once as it's cast, and stay: see giveConditions)
      const has = (token: string, cond: string) => (tokens[token]?.conditions ?? []).includes(cond);
      const add = new Map<string, string[]>(), drop = new Map<string, string[]>();
      const push = (m: Map<string, string[]>, cond: string, token: string) => { const l = m.get(cond) ?? []; if (!l.includes(token)) l.push(token); m.set(cond, l); };
      const kept: typeof this.settings.marks = [];
      const known = new Set<string>();
      for (const m of this.settings.marks) {
        if (m.map !== map) { kept.push(m); continue; }
        const key = `${m.from}|${m.token}|${m.cond}`;
        if (want.has(key)) {
          known.add(key);
          // taken off by you while still inside: left off
          if (m.state === 'on' && !has(m.token, m.cond)) { kept.push({ ...m, state: 'off' }); changed = true; } else kept.push(m);
          continue;
        }
        // no longer wanted: off, unless another spell still holds it on the creature
        changed = true;
        if (m.state === 'on' && has(m.token, m.cond) && ![...want.values()].some((w) => w.token === m.token && w.cond === m.cond)) push(drop, m.cond, m.token);
      }
      for (const [key, w] of want) {
        if (known.has(key)) continue;
        changed = true;
        const other = kept.some((m) => m.map === map && m.token === w.token && m.cond === w.cond && m.state === 'on');
        if (has(w.token, w.cond) && !other) kept.push({ map, ...w, state: 'theirs' });
        else { kept.push({ map, ...w, state: 'on' }); if (!has(w.token, w.cond)) push(add, w.cond, w.token); }
      }
      if (changed) this.settings.marks = kept;
      if (add.size || drop.size) this.untracked(t, () => {
        for (const [cond, ids] of add) st.setTokensCondition!(ids, cond, true);
        for (const [cond, ids] of drop) st.setTokensCondition!(ids, cond, false);
      });
      this.condKey.set(t.view, [this.idOf(t.store.getState?.()?.objects?.tokens ?? {}), this.idOf(st.objects?.measures), this.idOf(this.settings.marks), this.settings.markCreatures, defs.map((d) => d.id).join(','), JSON.stringify(lasting)].join('|'));
    }
    if (changed) this.saveSoon();
  }

  /** A spell's effect shaped as one of Atlas's areas is (its place, size, colour and whom it follows), on that area. */
  private effectOnArea(t: Tab, id: string, p: Pending): Effect | null {
    const m = t.store.getState()?.objects?.measures?.[id];
    if (!m) return null;
    const sc = this.scaleOf(t);
    const base: Effect = { id: uid(), map: this.mapOf(t), name: p.name, shape: m['follows'] ? 'emanation' : 'radius', size: 0, at: { x: 0, y: 0 }, colour: typeof m['color'] === 'string' ? m['color'] : p.colour, lasting: true, started: Date.now(), ...(p.colour2 ? { colour2: p.colour2 } : {}), ...(p.alpha ? { alpha: p.alpha } : {}), ...(p.file ? { file: p.file } : {}), ...(p.light ? { light: { ...p.light } } : {}), ...condsOf(p) };
    return effectFromArea(base, m as unknown as AreaShape, pxPerFoot(sc), sc.cell);
  }

  /** A spell put on one of Atlas's own areas: its animation over it, its conditions…; the area stays Atlas's (ending the spell leaves it). */
  animateArea(p: Pending, t: Tab, id: string, mine = false): void {
    const e = this.effectOnArea(t, id, p);
    if (!e) { new Notice('Combat+: that area isn’t on the map any more.'); return; }
    e.measure = id;
    if (!p.area.lasting) e.lasting = false;
    // its look and light stay as you set them in Atlas, unless the spell names its own
    const m = t.store.getState()?.objects?.measures?.[id];
    const had = typeof m?.['effect'] === 'string' && (AREA_LOOKS as readonly string[]).includes(m['effect']) ? m['effect'] : '';
    if (p.look) e.look = p.look; else if (had) e.look = had; else delete e.look;
    // its colour as you left it (when not its look's own)
    const own = e.look && e.look in LOOK_COLOURS ? LOOK_COLOURS[e.look as AreaLook] : e.colour;
    const given = typeof m?.['color'] === 'string' ? m['color'] : '';
    if (/^#[0-9a-f]{6}$/i.test(given) && given.toLowerCase() !== own.toLowerCase()) e.areaColour = given; else delete e.areaColour;
    this.settings.areas[id] = { map: e.map, effect: e.id, mine };
    // (drawn for the spell with Atlas's tool: the spell's choices; one of yours: as you left it, but what the spell names)
    this.areaSeen.set(e.id, mine ? { shape: areaKey(m), light: '', look: '', opts: '' } : { shape: areaKey(m), light: p.light || p.atlas?.areaLight ? '' : JSON.stringify(null), look: p.look ? '' : had });
    this.cast(e);
  }

  /**
   * A spell placed with Atlas's own Measure tool: the tool is picked with the spell's shape and look (kept, and
   * shown to players as chosen), and the area you draw becomes the spell's (its animation over it); Atlas's tool as
   * it was afterwards. Esc stops.
   */
  placeWithAtlas(t: Tab, pending: Pending): void {
    const st = t.store.getState();
    const shape = toolShapeOf(pending.area);
    if (!shape || typeof st.setMeasureTool !== 'function' || typeof st.setActiveTool !== 'function') { this.place({ ...pending, atlas: { ...pending.atlas, tool: false } }); return; }
    const before = new Set(Object.keys(st.objects?.measures ?? {}));
    const was = { tool: st.activeTool, options: st.measureTool ? { ...st.measureTool } : null };
    const sc = this.scaleOf(t);
    st.setMeasureTool({ mode: shape, keep: true, players: !pending.atlas?.hidden, color: pending.colour, effect: pending.look || null, ...(shape === 'line' ? { lineWidth: Math.max(1, Math.round((pending.area.width ?? sc.feetPerCell) / sc.feetPerCell)) } : {}) });
    st.setActiveTool('measure');
    const doc = t.canvas.ownerDocument;
    const hint = (t.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint', text: `${pending.name}: draw it with Atlas’s Measure tool (${describe(pending.area)})   ·   Esc to stop` });
    const restore = () => { const s2 = t.store.getState(); s2.setActiveTool?.(was.tool ?? 'select'); if (was.options) s2.setMeasureTool?.(was.options); };
    const opts = { capture: true } as AddEventListenerOptions;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && this.atlasPlacing?.tab === t) { this.atlasPlacing.stop(); restore(); } };
    doc.addEventListener('keydown', key, opts);
    this.placing?.stop();
    this.atlasPlacing = { tab: t, pending, before, stop: () => { doc.removeEventListener('keydown', key, opts); hint.remove(); this.atlasPlacing = null; }, restore };
  }

  /** A spell being placed with Atlas's Measure tool. */
  private atlasPlacing: { tab: Tab; pending: Pending; before: Set<string>; stop: () => void; restore: () => void } | null = null;

  /** Placing with Atlas's tool: the area you've just kept becomes the spell's. */
  private watchAtlasPlacing(): void {
    const ap = this.atlasPlacing; if (!ap) return;
    const ms = ap.tab.store.getState()?.objects?.measures ?? {};
    const fresh = Object.keys(ms).find((id) => !ap.before.has(id) && ms[id]?.['shape'] !== 'ruler');
    if (!fresh) return;
    ap.stop(); ap.restore();
    this.animateArea(ap.pending, ap.tab, fresh, true);
  }

  /** The tokens Atlas counts in one of its areas (null: this Atlas can't say, or hasn't drawn it yet). */
  private atlasCount(t: Tab, id: string): string[] | null {
    if (typeof field(t.renderer, 'tokensInMeasure') !== 'function') return null;
    if (!t.store.getState()?.objects?.measures?.[id]) return null;
    const ids: unknown = call<unknown>(t.renderer, 'tokensInMeasure', id);
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : null;
  }

  /** Instant spells just cast, whose creatures are counted once Atlas has their area (a moment after). */
  private toCatch = new Map<string, number>();

  /** Counts the creatures of instant spells just cast, once their Atlas areas are there (or at once, without them). */
  catchPending(now = Date.now()): void {
    for (const [id, at] of this.toCatch) {
      const e = this.effects.find((x) => x.id === id);
      const t = e ? this.atlasTabs().find((x) => this.mapOf(x) === e.map) : undefined;
      if (!e || !t) { this.toCatch.delete(id); continue; }
      const age = now - at;
      if (this.areasOn(t) && atlasAreaOf(e, this.boxFor(e, t)) && age < 1500) {
        // its Atlas area made and drawn (a moment, so a count of nobody is a real one)
        if (!e.measure || !this.atlasCount(t, e.measure) || (age < 300 && !this.atlasCount(t, e.measure)!.length)) continue;
      }
      this.toCatch.delete(id);
      // (rolled: pushed once their saves are in, only those that failed)
      if (!this.catchIn(e)) this.pushCaught(e, t);
    }
  }

  /** A token of this size put on the grid as Atlas has them (an odd-sized one's middle in a square's, an even one's on a corner). */
  private gridSpot(t: Tab, q: Point, r: number, ev?: { altKey?: boolean } | null): Point {
    // as Atlas puts tokens down: its Snap to grid (Alt the other way), on its grid's squares or hexes
    if (!this.tokenSnap(t, ev)) return q;
    const cell = this.scaleOf(t).cell, cells = Math.max(1, Math.round((2 * r) / cell));
    if (this.hex) return this.hexCentre(t, q);
    const g = t.store.getState()?.grid ?? {}; const off = { x: g.offsetX ?? 0, y: g.offsetY ?? 0 };
    if (cells % 2 === 0) return snapCorner(q, cell, off);
    const c = snapCorner({ x: q.x - cell / 2, y: q.y - cell / 2 }, cell, off);
    return { x: c.x + cell / 2, y: c.y + cell / 2 };
  }

  /**
   * A token pushed `dist` (game units) straight away from `from`; negative: pulled towards it, no nearer than
   * touching (`fromR`: how big what pulls it is). The token moves in Atlas (its own undo step). True: it moved.
   */
  shove(t: Tab, id: string, from: Point, dist: number, fromR = 0): boolean {
    const st = t.store.getState(); const k = this.tokenOf(t, id);
    if (!k || !dist || typeof st?.moveToken !== 'function') return false;
    const gap = Math.hypot(k.x - from.x, k.y - from.y); if (gap < 0.5) return false;
    const ux = (k.x - from.x) / gap, uy = (k.y - from.y) / gap;
    // (as the map counts it: pushed 10 ft diagonally on a D&D grid is 2 squares)
    let d = this.ruleAlong(t, ux, uy, Math.abs(dist) * pxPerFoot(this.scaleOf(t)));
    if (dist < 0) d = -Math.min(d, Math.max(0, gap - fromR - k.r));
    if (Math.abs(d) < 0.5) return false;
    let to = this.gridSpot(t, { x: k.x + ux * d, y: k.y + uy * d }, k.r);
    // its square on the grid no further than it goes (5-10-5: the second diagonal is 10 ft)
    const want = Math.abs(dist) * pxPerFoot(this.scaleOf(t)), cell = this.scaleOf(t).cell;
    for (let i = 1; i <= 6 && this.ruleDist(t, to.x - k.x, to.y - k.y, cell) > want + 0.5; i++) { const dd = Math.sign(d) * Math.max(0, Math.abs(d) - i * cell / 2); to = this.gridSpot(t, { x: k.x + ux * dd, y: k.y + uy * dd }, k.r); }
    if (Math.hypot(to.x - k.x, to.y - k.y) < 0.5) return false;
    st.moveToken(id, to.x, to.y);
    return true;
  }

  /** A spell that pushes or pulls, just cast: those in its area it can move (not its caster), and from where. */
  private pushOf(e: Effect, t: Tab): { from: Point; r: number; ids: string[] } | null {
    if (!e.push || e.bolt || e.on || e.outline || e.id === 'preview') return null;
    const own = e.token ? this.tokenOf(t, e.token) : null;
    const from = own ? { x: own.x, y: own.y } : e.at;
    const ids: string[] = [];
    for (const id of this.insideOf(t, e)) {
      if (id === e.token || id === e.caster) continue;
      const k = this.tokenOf(t, id); if (!k) continue;
      // (a caster the cone starts from, not named: whoever stands on its point)
      if (!own && Math.hypot(k.x - from.x, k.y - from.y) <= k.r + 1) continue;
      ids.push(id);
    }
    return { from, r: own?.r ?? 0, ids };
  }
  /** A spell that pushes or pulls, not rolled: everyone in its area moves (whether they saved is yours to judge). */
  private pushCaught(e: Effect, t: Tab): void {
    const p = this.pushOf(e, t); if (!p || !e.push) return;
    this.pushNow(t, e.name, e.push, p.from, p.r, p.ids);
  }
  /** These pushed (or pulled) now; where each stood kept on its card, to put back. How many moved. */
  private pushNow(t: Tab, name: string, dist: number, from: Point, r: number, ids: string[], card?: Caught): number {
    let n = 0;
    for (const id of ids) {
      const k = this.tokenOf(t, id); if (!k) continue;
      const was = { x: k.x, y: k.y };
      if (this.shove(t, id, from, dist, r)) { n++; if (card?.push) (card.push.at ??= {})[id] = was; }
    }
    if (n) new Notice(`${name}: ${dist > 0 ? 'pushed' : 'pulled'} ${n} creature${n === 1 ? '' : 's'} ${Math.abs(dist)} ${unitLabel()}. Ctrl+Z puts each back.`);
    if (card) this.saveSoon();
    this.wake();
    return n;
  }
  /**
   * A push once its rolls are in: only those that failed their save or were hit. A save yours or a player's to
   * judge waits: marking a player's save failed on the card pushes them then.
   */
  private pushRolled(t: Tab, cardId: string, name: string, dist: number, from: Point, r: number, ids: string[], roll: CastRoll | null): void {
    const rows = roll?.rows ?? [];
    const out = (id: string) => rows.find((x) => x.id === id)?.outcome;
    const go = ids.filter((id) => { const o = out(id); return o !== undefined && o !== 'saved' && o !== 'critSaved' && o !== 'miss' && o !== 'fumble' && o !== 'unknown'; });
    const wait = ids.filter((id) => out(id) === 'unknown');
    const card = this.settings.caught.find((c) => c.id === cardId);
    if (card) card.push = { from, dist, r };
    this.pushNow(t, name, dist, from, r, go, card);
    if (wait.length) new Notice(`${name}: ${wait.length} creature${wait.length === 1 ? '' : 's'} not ${dist > 0 ? 'pushed' : 'pulled'} yet, their save yours to judge. Mark a player's save failed on the card and they move; anyone else, move by hand if they fail.`, 8000);
  }

  /** The caster's level, where its statblock's note gives one (its properties: level, or a class with a number): for spells that grow with it. */
  levelOf(t: Tab, token: string | undefined): number | null {
    if (!token) return null;
    const tok = t.store.getState()?.objects?.tokens?.[token] as Record<string, unknown> | undefined;
    for (const key of ['statblockPath', 'notePath'] as const) {
      const path = tok?.[key]; if (typeof path !== 'string' || !path) continue;
      const fm: Record<string, unknown> | undefined = this.app.metadataCache.getCache(path)?.frontmatter; if (!fm) continue;
      for (const k of Object.keys(fm)) {
        if (!/^(?:character[ _-]?|total[ _-]?|char[ _-]?)?(?:level|lvl)$/i.test(k)) continue;
        const n = Number(String(fm[k]).match(/\d+/)?.[0]);
        if (n > 0 && n <= 30) return n;
      }
      // "class: Warlock 5", "classes: [Fighter 3, Wizard 2]"
      for (const k of Object.keys(fm)) {
        if (!/^class(?:es)?$/i.test(k)) continue;
        const total = [...String(Array.isArray(fm[k]) ? (fm[k] as unknown[]).join(', ') : fm[k]).matchAll(/\b(\d{1,2})\b/g)].reduce((a, m) => a + Number(m[1]), 0);
        if (total > 0 && total <= 30) return total;
      }
      // a creature without levels: "a 9th-level spellcaster" in its text, else its challenge rating (at least 1), for
      // its cantrips' damage and beams
      const all = JSON.stringify(fm);
      const sc = /\b(\d{1,2})(?:st|nd|rd|th)-level spellcaster\b/i.exec(all);
      if (sc) return Number(sc[1]);
      const crv = fm['cr'] ?? fm['challenge'] ?? fm['challenge_rating'];
      if (crv !== undefined && crv !== null && crv !== '') { const v = String(crv).trim(); const n = /^(\d+)\s*\/\s*(\d+)/.test(v) ? 0 : Number(v.match(/\d+/)?.[0]); return Math.min(30, Math.max(1, n || 1)); }
    }
    return null;
  }

  /**
   * After a targeted spell lands on a creature: it's pushed from (or pulled towards) the caster, and a bolt that
   * leaps on goes from it to the nearest others in reach of it (each its own bolt).
   */
  private afterTarget(t: Tab, pending: Pending, target: string | null, caster: Point | null, casterId?: string): void {
    // rolling on, but not for this caster (a player character, rolling for NPCs only): said once, so it's no mystery
    if (target && pending.roll && this.settings.rolling && !this.rollsFor(t, casterId) && casterId && !this.toldPlayers) {
      this.toldPlayers = true;
      new Notice(`Combat+: ${this.tokenName(t, casterId)} is a player character and rolling is set to NPCs only, so they roll their own. Settings → Rolling → Everyone rolls for them too.`, 8000);
    }
    const m0 = pending.more;
    const rolled = !!(target && this.rollsFor(t, casterId) && pending.roll);
    if (target && this.rollsFor(t, casterId) && pending.roll) {
      const after = pending.roll.after;
      const rid = uid();
      void this.rollOn(t, rid, pending.name, pending.roll, [target], casterId, 'normal', undefined, pending.attackNo).then((roll) => {
        // an instant spell's conditions on it, if it failed its save or was hit (they stay once the spell is over)
        const o0 = roll?.rows[0]?.outcome;
        if (!pending.area.lasting && pending.conditions?.length && o0 !== 'saved' && o0 !== 'critSaved' && o0 !== 'miss' && o0 !== 'fumble') this.giveConditions(t, { lasting: false, conditions: pending.conditions }, [target]);
        // pushed (Repelling Blast, Thunderwave's one) only on a hit or a failed save
        if (m0?.push && caster) window.setTimeout(() => this.pushRolled(t, rid, pending.name, m0.push ?? 0, caster, 0, [target], roll), 350);
        // what follows (Ice Knife's burst, hit or miss; a spider's poison, on a hit): its save for the target and those
        // near it, on a card of its own
        if (!after) return;
        const o = roll?.rows[0]?.outcome;
        if (after.onHit && (o === 'miss' || o === 'fumble')) return;
        void this.rollOn(t, uid(), `${pending.name}: ${after.near ? 'burst' : 'save'}`, after, this.near(t, target, after.near ?? 0), casterId);
      });
    }
    // (a bolt with nothing rolled: its conditions on the one it hit, once)
    if (target && !rolled && !pending.area.lasting && pending.area.target === 'bolt' && pending.conditions?.length) this.giveConditions(t, { lasting: false, conditions: pending.conditions }, [target]);
    const m = pending.more; if (!m || !target) return;
    const k = this.tokenOf(t, target); if (!k) return;
    if (m.chain && pending.area.target === 'bolt') {
      const ppf = pxPerFoot(this.scaleOf(t)), reach = (m.chainRange ?? 6 * square()) * ppf;
      const toks = t.store.getState()?.objects?.tokens ?? {};
      const near: { id: string; d: number }[] = [];
      for (const id of Object.keys(toks)) {
        if (id === target) continue;
        const o = this.tokenOf(t, id); if (!o) continue;
        if (caster && Math.hypot(o.x - caster.x, o.y - caster.y) <= o.r + 1) continue;          // not back to the caster
        const d = this.feetApart(t, k, o) * ppf;
        if (d <= reach + 0.5) near.push({ id, d });
      }
      const plain: Pending = { ...pending }; delete plain.more;
      near.sort((x, y) => x.d - y.d).slice(0, m.chain).forEach((o, i) => window.setTimeout(() => {
        const fx = this.targetEffect(t, plain, { x: k.x, y: k.y }, uid(), { x: 0, y: 0 }, o.id);
        if (fx) this.castTarget(fx, plain);
      }, 220 + i * 90));
    }
    if (m.push && caster && !rolled) window.setTimeout(() => { if (this.shove(t, target, caster, m.push ?? 0)) this.wake(); }, 350);
  }

  /**
   * A spell whose area only picked who it touched (Slow, Fear, Hypnotic Pattern): now on each creature it affected,
   * in its look, lasting till taken off (the creature saves, the spell ends). Creatures with no token: on the card only.
   */
  private stickOn(t: Tab, e: Effect, ids: string[]): void {
    for (const id of ids) {
      const k = this.tokenOf(t, id); if (!k) continue;
      const fx: Effect = {
        id: uid(), map: e.map, name: e.name, shape: 'emanation', size: 0, at: { x: k.x, y: k.y }, token: id, on: true, lasting: true, started: Date.now(),
        colour: e.colour, ...(e.colour2 ? { colour2: e.colour2 } : {}), ...(e.alpha ? { alpha: e.alpha } : {}), ...(e.look ? { look: e.look } : {}),
        ...(e.caster ? { caster: e.caster } : {}), ...(e.rollBy ? { rollBy: e.rollBy } : {}), ...(e.motion ? { motion: e.motion } : {}), ...(e.drawn ? { drawn: { ...e.drawn } } : {}),
        // (an animation's spell: the pack's one for a creature; Combat+'s own look otherwise; Atlas's area only: its look)
        ...(e.file && e.stickFile && e.draw !== 'area' ? { file: e.stickFile } : {}), ...(e.draw ? { draw: e.draw } : {}),
      };
      this.cast(fx);
    }
  }

  /**
   * An instant spell's conditions (Cause Fear: Frightened) put on the creatures it affected, as it's cast: they stay
   * once the spell is over, till you take them off (Combat+ doesn't take them off again).
   */
  private giveConditions(t: Tab, e: { lasting?: boolean; conditions?: string[] }, ids: string[]): void {
    if (e.lasting || !e.conditions?.length || !ids.length) return;
    const st = t.store.getState?.(); if (!st || st.isPlayerView || typeof st.setTokensCondition !== 'function') return;
    const conds = idsOf(e.conditions, this.conditionDefs(t)); if (!conds.length) return;
    const tokens = st.objects?.tokens ?? {};
    this.untracked(t, () => { for (const c of conds) { const to = ids.filter((id) => tokens[id] && !(tokens[id].conditions ?? []).includes(c)); if (to.length) st.setTokensCondition!(to, c, true); } });
  }

  /** An instant spell (Fireball) just went off: the creatures it hit, on a card. */
  private catchIn(e: Effect): boolean {
    // (one on a creature: its conditions on it, and nothing else to catch)
    // (rolled at it: given once its save or attack is in, to it only if it failed or was hit)
    if (!e.lasting && e.on && e.conditions?.length) { const t0 = this.atlasTabs().find((x) => this.mapOf(x) === e.map); if (t0 && !(e.roll && this.rollsFor(t0, e.rollBy ?? e.caster))) this.giveConditions(t0, e, this.insideOf(t0, e)); }
    if (e.lasting || e.bolt || e.outline || e.on) return false;
    const tr = this.atlasTabs().find((x) => this.mapOf(x) === e.map);
    if (tr && this.rollsFor(tr, e.rollBy ?? e.caster) && e.roll) {
      const t = tr;
      const ids = this.insideOf(t, e);
      const push = this.pushOf(e, t);
      // (a spell that stays on those it affects: on each that failed its save, or whose save is yours to judge)
      if (ids.length) void this.rollOn(t, e.id, e.name, e.roll, ids, e.rollBy ?? e.caster).then((roll) => {
        const failed = roll ? roll.rows.filter((r) => r.outcome === 'failed' || r.outcome === 'critFailed' || r.outcome === 'unknown').map((r) => r.id) : ids;
        if (e.sticks) this.stickOn(t, e, failed);
        // (its conditions on those that failed their saves (or whose saves are yours to judge), those it hit, or all it
        // reached when nothing was rolled against them; one that saved or was missed: none)
        this.giveConditions(t, e, roll ? roll.rows.filter((r) => r.outcome !== 'saved' && r.outcome !== 'critSaved' && r.outcome !== 'miss' && r.outcome !== 'fumble').map((r) => r.id) : ids);
        // (pushed only once the saves are in: those that failed)
        if (push && e.push) this.pushRolled(t, e.id, e.name, e.push, push.from, push.r, push.ids, roll);
      });
      return true;
    }
    const t = this.atlasTabs().find((x) => this.mapOf(x) === e.map); if (!t) return false;
    const ids = this.insideOf(t, e); if (!ids.length) return false;
    if (e.sticks) this.stickOn(t, e, ids);
    this.giveConditions(t, e, ids);
    if (!this.settings.markCreatures) return false;
    if (this.settings.caught.some((c) => c.id === e.id)) return false;
    this.settings.caught.push({ id: e.id, map: e.map, name: e.name, tokens: ids.map((id) => ({ id, name: this.tokenName(t, id) })) });
    this.saveSoon();
    return false;
  }

  /**
   * Atlas's own window for one of its areas (its handle clicked): the spell's part of it, under Atlas's choices. For
   * a spell's area: its name, Edit spell… and End spell. For one of yours without a spell: Animate…, to put a spell's
   * animation (and conditions…) on it.
   */
  paintPopover(tries = 0): void {
    for (const t of this.atlasTabs()) {
      const st = t.store.getState?.(); if (!st || !this.areasOn(t)) continue;
      const id = typeof st.measurePopover === 'string' ? st.measurePopover : null;
      const doc = t.canvas.ownerDocument;
      const pop = doc.querySelector<HTMLElement>('.atlas-measure-popover');
      if (!id || !pop) { if (id && tries < 10) window.setTimeout(() => this.paintPopover(tries + 1), 40); continue; }
      const m = st.objects?.measures?.[id];
      if (!m || m['shape'] === 'ruler') continue;
      const fx = this.effects.find((e) => e.measure === id || e.id === this.settings.areas[id]?.effect);
      const key = `${id}|${fx?.id ?? ''}|${fx?.name ?? ''}`;
      const had = pop.querySelector<HTMLElement>(':scope > .sfx-pop');
      if (had?.dataset.k === key) continue;
      had?.remove();
      const box = pop.createDiv({ cls: 'atlas-light-popover__section sfx-pop' });
      box.dataset.k = key;
      // before Atlas's own last row (select tokens, delete)
      const last = pop.querySelector(':scope > .atlas-light-popover__actions');
      if (last) pop.insertBefore(box, last);
      const head = box.createDiv({ cls: 'sfx-pop-head' });
      setIcon(head.createSpan({ cls: 'sfx-pop-icon' }), 'sparkles');
      head.createSpan({ cls: 'sfx-pop-name', text: fx ? fx.name : 'Combat+' });
      const row = box.createDiv({ cls: 'sfx-pop-buttons' });
      const close = () => t.store.getState().closeMeasurePopover?.();
      if (fx) {
        const ed = row.createEl('button', { cls: 'sfx-pop-btn', text: 'Edit spell…' });
        ed.onclick = () => { close(); new EditModal(this.app, this, fx.id, t).open(); };
        const end = row.createEl('button', { cls: 'sfx-pop-btn', text: 'End spell' });
        end.onclick = () => { close(); this.end(fx.id); };
      } else {
        const an = row.createEl('button', { cls: 'sfx-pop-btn mod-cta', text: 'Animate…' });
        an.onclick = () => { close(); const cm = new CastModal(this.app, this); cm.forArea = { tab: t, id }; cm.open(); };
      }
    }
  }

  /** A map tab's mark, for its card (several tabs: a card each). */
  private viewKeys = new WeakMap<object, string>();
  /** This copy of the add-on (an update loads a new one): its cards are its own. */
  private readonly instanceKey = uid();
  /** What each of a card's buttons does. */
  private caughtActs = new WeakMap<Element, () => void>();
  private viewKey(t: Tab): string { let k = this.viewKeys.get(t.view); if (!k) { k = uid(); this.viewKeys.set(t.view, k); } return k; }

  /**
   * The cards' × heard first, on the window, by where the pointer is (Atlas listens to the pointer over its map
   * before anything on the page hears it).
   */
  private caughtWins = new WeakSet<Document>();
  private hookCaughtClicks(doc: Document): void {
    if (this.caughtWins.has(doc)) return;
    this.caughtWins.add(doc);
    const win = doc.defaultView; if (!win) return;
    const hit = (e: MouseEvent): HTMLElement | null => {
      for (const b of Array.from(doc.querySelectorAll<HTMLElement>('.sfx-caught .sfx-caught-x'))) {
        const r = b.getBoundingClientRect();
        if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2) return b;
      }
      return null;
    };
    const inCard = (e: MouseEvent): boolean => !!(e.target as Element | null)?.closest?.('.sfx-caught') || Array.from(doc.querySelectorAll<HTMLElement>('.sfx-caught')).some((c) => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const b = hit(e);
      if (b) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); if (b.dataset.caught) this.closeCaught(b.dataset.caught); return; }
      // the rest of the card: its own (not the map's)
      if (inCard(e)) { e.stopPropagation(); e.stopImmediatePropagation(); }
    };
    const quiet = (e: MouseEvent) => {
      if (!inCard(e)) return;
      e.stopPropagation(); e.stopImmediatePropagation();
      // the card's own buttons (Apply damage, Reroll…): the map's never hear of them, so they're answered here
      if (e.type === 'click' && e.button === 0) {
        const el = (e.target as Element | null)?.closest?.('[data-act]');
        const fn = el ? this.caughtActs.get(el) : undefined;
        if (fn && !(el as HTMLButtonElement).disabled) { e.preventDefault(); fn(); return; }
      }
      // a pointerdown that never reached us: the release or the click closes it instead
      if (e.button === 0 && (e.type === 'mouseup' || e.type === 'pointerup' || e.type === 'click')) { const b = hit(e); if (b?.dataset.caught) { e.preventDefault(); this.closeCaught(b.dataset.caught); } }
    };
    this.registerDomEvent(win, 'pointerdown', down, { capture: true });
    // typing a damage number in a card: not Atlas's shortcuts
    this.registerDomEvent(win, 'keydown', (e: KeyboardEvent) => { const el = e.target as Element | null; if (el?.closest?.('.sfx-caught')) e.stopPropagation(); }, { capture: true });
    // the window resized (a sidebar opened): the cards follow the map's corner
    this.registerDomEvent(win, 'resize', () => this.wake());
    for (const ev of ['mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'] as const) this.registerDomEvent(win, ev, quiet, { capture: true });
  }

  /** Cards whose damage is all applied: when (or when the pointer last left them), to close a few seconds on. */
  private doneAt = new Map<string, number>();
  /** Cards done with, closed once they've been left alone for a few seconds (not while the pointer's on one). */
  private autoCloseCards(): void {
    if (!this.doneAt.size) return;
    const now = Date.now();
    for (const [id, at] of [...this.doneAt]) {
      if (!this.settings.autoClose || !this.settings.caught.some((c) => c.id === id)) { this.doneAt.delete(id); continue; }
      const over = this.atlasTabs().some((t) => !!t.canvas.ownerDocument.querySelector(`.sfx-caught-card[data-caught="${CSS.escape(id)}"]:hover`));
      if (over) { this.doneAt.set(id, now); continue; }
      if (now - at >= 4000) { this.doneAt.delete(id); this.closeCaught(id); }
    }
  }
  /** Whether a card has nothing left to do: no damage, healing or temp HP to apply, no player's save or Legendary Resistance to answer. */
  private cardDone(c: Caught): boolean {
    // (a roll to apply by hand with no one on it yet: waiting for them)
    if (c.manual && !c.roll?.rows.length) return false;
    // (a Strike with another to come this turn: kept until that's rolled, or closed, or another creature's card comes:
    // its turn is over)
    if (this.nextStrike(c) !== null) {
      const at = this.settings.caught.indexOf(c);
      if (!this.settings.caught.slice(at + 1).some((x) => x.map === c.map && x.by !== c.by)) return false;
    }
    return !!c.roll && !c.roll.rows.some((r) => (!r.applied && (r.damage > 0 || !!r.temp)) || !!r.own || (!!r.onSave && !r.applied));
  }
  /** (Pathfinder 2e) a Strike card's next attack this turn (1 the second, 2 the third); null when none is left, or it's rolled. */
  private nextStrike(c: Caught): number | null {
    if (!c.spec?.pf?.strike || !c.roll || c.followed) return null;
    const n = (c.attackNo ?? 0) + 1;
    return n <= 2 ? n : null;
  }
  /** (Pathfinder 2e) the next Strike this turn against the same creatures, at its multiple attack penalty, on a card of its own. */
  nextAttack(id: string): void {
    const c = this.settings.caught.find((x) => x.id === id); if (!c?.spec) return;
    const n = this.nextStrike(c); if (n === null) return;
    const t = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (!t) return;
    c.followed = true;
    void this.rollOn(t, uid(), c.name, c.spec, c.tokens.map((k) => k.id), c.by, 'normal', c.slot, n);
    this.saveSoon(); this.wake();
  }
  /** Whether a card has damage, healing or temp HP still to apply. */
  private hasToApply(c: Caught): boolean { return !!c.roll?.rows.some((r) => !r.applied && (r.damage > 0 || !!r.temp)); }
  /** Every card on the open map with damage (or healing, or temp HP) still to apply: applied, oldest first. How many. */
  applyAll(): number {
    const t = this.atlasTab(); const map = t ? this.mapOf(t) : null;
    const ids = this.settings.caught.filter((x) => x.map === map && this.hasToApply(x)).map((x) => x.id);
    for (const id of ids) this.applyRoll(id);
    return ids.length;
  }
  /** The newest card on the open map with damage (or healing, or temp HP) still to apply: applied. */
  applyLatest(): boolean {
    const t = this.atlasTab(); const map = t ? this.mapOf(t) : null;
    const c = [...this.settings.caught].reverse().find((x) => x.map === map && x.roll?.rows.some((r) => !r.applied && (r.damage > 0 || !!r.temp)));
    if (!c) return false;
    this.applyRoll(c.id); return true;
  }
  closeCaught(id: string): void {
    if (!this.settings.caught.some((c) => c.id === id)) return;     // closed already (by an earlier event of the same click)
    this.settings.caught = this.settings.caught.filter((x) => x.id !== id);
    this.saveSoon(); this.wake();
  }

  /**
   * The cards of creatures hit by instant spells, over each map they're on (yours only). Kept in the tab's own
   * frame, outside Atlas's map (whose pointer handling would take the clicks), over its top right.
   */
  /**
   * A caster's damage bonus whose type its statblock doesn't say (Elemental Affinity): the type chosen for it before,
   * else asked for, once, when it casts a spell that could get it.
   */
  private async chooseBonuses(t: Tab, by: string, caster: Stats, spec: RollSpec): Promise<void> {
    const tok = t.store.getState()?.objects?.tokens?.[by] as Record<string, unknown> | undefined;
    const who = String(tok?.statblockPath ?? tok?.notePath ?? tok?.name ?? by);
    for (const b of caster.bonuses ?? []) {
      if (!b.choose || b.type) continue;
      const key = `${who}|${b.name}`;
      let got = this.settings.chosen?.[key];
      if (!got && spec.spell !== false && spec.damage.some((d) => b.choose!.includes(d.type))) {
        const name = String(tok?.name ?? 'This caster');
        got = await new Promise<string | undefined>((done) => {
          let picked = false;
          const m = new SrdPicker(this.app, b.choose!.map((x) => x[0].toUpperCase() + x.slice(1)), (x) => { picked = true; done(x.toLowerCase()); });
          m.setPlaceholder(`${name}'s ${b.name}: which damage type? (asked once)`);
          const close = typeof m.onClose === 'function' ? m.onClose.bind(m) : () => undefined;
          m.onClose = () => { close(); window.setTimeout(() => { if (!picked) done(undefined); }, 50); };
          m.open();
        });
        if (got) { this.settings.chosen = { ...(this.settings.chosen ?? {}), [key]: got }; this.saveSoon(); }
      }
      if (got) { b.type = got; delete b.choose; }
    }
  }
  /** A creature's statblock numbers (AC, saves, resistances, its spell DC): from its note's properties and statblock. */
  async statsOfToken(t: Tab, id: string | undefined): Promise<Stats | null> {
    if (!id) return null;
    const tok = (this.entryOf(t, id) ?? t.store.getState()?.objects?.tokens?.[id]) as Record<string, unknown> | undefined;
    // (its own links, else its library token's: a player character's note linked there and not on the placed token)
    const toks = t.store.getState()?.objects?.tokens ?? {};
    const en = this.entryOf(t, id);
    // (an initiative entry with a token: that token; a player at the table has none)
    const placed = (toks[id] ?? (en?.tokenId ? toks[en.tokenId] : undefined)) as { assetId?: string; imagePath?: string; name?: string; statblockPath?: string; notePath?: string } | undefined;
    type Lib = { id: string; name?: string; imagePath?: string; statblockPath?: string; playerCharacter?: boolean };
    const svc = call<{ loadedTokenAssets?: () => Lib[]; getTokenAssets?: () => Promise<Lib[]> }>(t.view.serviceManager, 'getAssetService');
    let lib: Lib[] = [];
    try { lib = typeof svc?.loadedTokenAssets === 'function' ? svc.loadedTokenAssets() : []; } catch { lib = []; }
    // (the library not read yet this session: read it)
    if (!lib.length && typeof svc?.getTokenAssets === 'function') { try { lib = await svc.getTokenAssets(); } catch { lib = []; } }
    const libPath = placed ? lib.find((x) => (placed.assetId !== undefined && x.id === placed.assetId) || (!!placed.imagePath && x.imagePath === placed.imagePath))?.statblockPath : undefined;
    // a player character with no note linked where it stands (a party member added to initiative, a token placed
    // before its note was linked): the library's player character of that name or picture, else a note of its name
    const name = String(tok?.['name'] ?? placed?.name ?? '').trim();
    const image = String(tok?.['imagePath'] ?? placed?.imagePath ?? '');
    const pcLib = lib.filter((x) => x.playerCharacter === true && !!x.statblockPath);
    const byName = name ? pcLib.find((x) => (x.name ?? '').trim().toLowerCase() === name.toLowerCase())?.statblockPath : undefined;
    const byImage = image ? pcLib.find((x) => x.imagePath === image)?.statblockPath : undefined;
    const pc = !!en?.partyMemberId || this.isPC(t, id);
    const named = pc && name ? this.app.metadataCache.getFirstLinkpathDest(name, '')?.path : undefined;
    for (const path of [tok?.['statblockPath'], tok?.['notePath'], placed?.statblockPath, placed?.notePath, libPath, byName, byImage, named]) {
      if (typeof path !== 'string' || !path) continue;
      const f = this.app.vault.getAbstractFileByPath(path); if (!(f instanceof TFile)) continue;
      const fm = (this.app.metadataCache.getFileCache(f)?.frontmatter ?? {}) as Record<string, unknown>;
      let text = '';
      try { text = await this.app.vault.cachedRead(f); } catch { /* unreadable: its properties alone */ }
      // a statblock fence's YAML wins over the note's properties
      let fence: Record<string, unknown> = {};
      const m = /```statblock[^\n]*\n([\s\S]*?)```/.exec(text);
      if (m) { try { const y: unknown = parseYaml(m[1]); if (y && typeof y === 'object') fence = y as Record<string, unknown>; } catch { /* not YAML */ } }
      return statsOf({ ...fm, ...fence }, text);
    }
    return null;
  }

  /** A spell's rolls against these creatures, onto its card (and Atlas's table log, if asked and a table runs). */
  async rollOn(t: Tab, id: string, name: string, spec: RollSpec, ids: string[], by: string | undefined, edge: Edge = 'normal', slot?: number, attackNo?: number): Promise<CastRoll | null> {
    try { return await this.rollOnNow(t, id, name, spec, ids, by, edge, slot, attackNo); } catch (e) {
      // never silently: say so, and why
      console.error('Combat+: could not roll', name, e);
      new Notice(`Combat+: couldn’t roll ${name}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }
  private async rollOnNow(t: Tab, id: string, name: string, spec: RollSpec, ids: string[], by: string | undefined, edge: Edge, slot?: number, attackNo?: number): Promise<CastRoll | null> {
    const caster = await this.statsOfToken(t, by);
    if (caster) await this.chooseBonuses(t, by!, caster, spec);
    const c0 = by ? this.tokenOf(t, by) : null;
    const map = this.mapOf(t);
    const targets = await Promise.all(ids.map((k) => this.rollTarget(t, k, c0, map)));
    const level = this.levelOf(t, by);
    const roll = withThrower(this.throwerFor(t, by, name), () => rollAgainst(spec, caster, targets, { level, edge, slot: slot ?? null, ...(by ? { casterConds: this.condNames(t, by), casterValues: this.condValues(t, by) } : {}), ...(attackNo ? { map: attackNo } : {}) }));
    const c: Caught = { id, map, name, tokens: targets.map((x) => ({ id: x.id, name: x.name })), roll, spec, ...(by ? { by } : {}), level, edge, ...(slot ? { slot } : {}), ...(attackNo ? { attackNo } : {}), ...(spec.kind === 'attack' && caster?.extras?.length ? { extras: caster.extras } : {}) };
    const at = this.settings.caught.findIndex((x) => x.id === id);
    if (at >= 0) this.settings.caught[at] = c; else this.settings.caught.push(c);
    if (this.dmReturn && this.mapOf(this.dmReturn.tab) === map) this.dmReturn.cards.add(id);
    this.saveSoon(); this.wake();
    if (this.settings.rollPost) void this.postRoll(c);
    return roll;
  }

  /**
   * Atlas's own dice for a card's rolls (Settings → Rolling): thrown on the map with its 3D dice, into its dice log,
   * each named for who rolls it and what for; null where the map has none (an older Atlas): rolled here.
   */
  throwerFor(t: Tab, by: string | undefined, name: string): Thrower | null {
    if (!this.settings.atlasDice) return null;
    const tool = call<unknown>(call(t.view.serviceManager, 'getToolController'), 'getDiceTool');
    if (!tool || typeof field(tool, 'rollDice') !== 'function') return null;
    const casterName = by ? this.tokenName(t, by) : undefined;
    return (formula, whose, kind, edge) => {
      const who = whose ?? (by ? { id: by, name: casterName ?? '' } : null);
      const source = { type: 'statblock', ...(who?.id && !who.id.startsWith(INIT) ? { tokenId: who.id } : {}), ...(who?.name ? { tokenName: who.name } : {}), abilityName: `${name} (${kind})` };
      const res = call<{ total?: unknown; rolls?: { value?: unknown; dropped?: boolean; rerolled?: boolean }[] }>(tool, 'rollDice', formula, source, undefined, edge && edge !== 'normal' ? { advantage: edge } : undefined);
      if (!res || typeof res.total !== 'number' || !Number.isFinite(res.total)) return null;
      const dice = Array.isArray(res.rolls) ? res.rolls.filter((d) => typeof d?.value === 'number') : [];
      return { total: res.total, kept: dice.filter((d) => !d.dropped && !d.rerolled).map((d) => d.value as number), all: dice.filter((d) => !d.rerolled).map((d) => d.value as number) };
    };
  }
  /** A creature as a roll's target: its statblock, conditions, how far from the caster, whether it's hurt, whether its player rolls. */
  private async rollTarget(t: Tab, k: string, c0: TokenAt | null, map: string): Promise<import('./rolls').Target> {
      const tk = this.tokenOf(t, k);
      // as the rules count it: next to the caster is 5 ft (a square), one square between them 10 ft
      const feet = c0 && tk ? this.feetApart(t, c0, tk) : undefined;
      const stats = await this.statsOfToken(t, k);
      // Legendary Resistance left today
      if (stats?.legendary) stats.legendary = Math.max(0, stats.legendary - (this.settings.legendary[`${map}|${k}`] ?? 0));
      const hp = ((t.store.getState()?.objects?.tokens?.[k] as { resources?: Record<string, { current: number; max: number }> } | undefined)?.resources ?? {});
      const hk = this.hpOf(t, hp);
      const hurt = !!hk && hp[hk.key].max > 0 && (hk.fills ? hp[hk.key].current > 0 : hp[hk.key].current < hp[hk.key].max);
      const pc = this.isPC(t, k);
      const own = this.settings.rollWho === 'npcs' && pc;
      return { ...(pc ? { pc } : {}), id: k, name: this.tokenName(t, k), stats, conds: this.condNames(t, k), condValues: this.condValues(t, k), ...(feet !== undefined ? { feet: Math.round(feet * 10) / 10 } : {}), ...(hurt ? { hurt } : {}), ...(own ? { own } : {}) };
  }

  /**
   * One more creature on a spell's card, rolled for as the rest were (a player at the table caught in a Fireball,
   * in the initiative tracker with no token): its row added, the others left as they were rolled.
   */
  async addToCard(cardId: string, k: string): Promise<void> {
    const c = this.settings.caught.find((x) => x.id === cardId); if (!c?.roll || !c.spec || c.roll.rows.some((r) => r.id === k)) return;
    const t = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (!t) return;
    const caster = await this.statsOfToken(t, c.by);
    const target = await this.rollTarget(t, k, c.by ? this.tokenOf(t, c.by) : null, c.map);
    const spec = c.spec;
    const more = withThrower(this.throwerFor(t, c.by, c.name), () => rollAgainst(spec, caster, [target], { level: c.level ?? null, edge: c.edge ?? 'normal', slot: c.slot ?? null, ...(c.by ? { casterConds: this.condNames(t, c.by), casterValues: this.condValues(t, c.by) } : {}), ...(c.attackNo ? { map: c.attackNo } : {}) }));
    const row = more.rows[0]; if (!row) return;
    c.roll.rows.push(row); c.tokens.push({ id: k, name: target.name });
    this.saveSoon(); this.wake();
  }

  /** A card's rolls as one line each, posted to Atlas's table log (as the GM), when a table is running. */
  private async postRoll(c: Caught): Promise<void> {
    const atlas = (this.app as unknown as { plugins?: { plugins?: Record<string, { tableChat?: { running?: boolean; post?: (p: { text: string }) => Promise<unknown> } | null }> } }).plugins?.plugins?.['atlas-vtt'];
    const chat = atlas?.tableChat;
    if (!c.roll || !chat?.running || typeof chat.post !== 'function') return;
    const lines = [`**${c.name}**: ${c.roll.header}${c.roll.damageText ? ` · ${c.roll.damageText}` : ''}`, ...c.roll.rows.map((r) => `${r.name}: ${rowText(r)}`)];
    try { await chat.post({ text: lines.join('\n') }); } catch { /* the table refused it: the card still has it */ }
  }

  /** A token's conditions as names (and ids), for rolls: Paralyzed, Prone… */
  /** A creature's valued conditions (Pathfinder 2e's Frightened 2), by name in lower case. */
  condValues(t: Tab, id: string): Record<string, number> {
    const tok = (this.entryOf(t, id) ?? t.store.getState()?.objects?.tokens?.[id]) as { conditionValues?: Record<string, number> } | undefined;
    const defs = this.conditionDefs(t); const out: Record<string, number> = {};
    for (const [cid, v] of Object.entries(tok?.conditionValues ?? {})) { const n = defs.find((d) => d.id === cid)?.name ?? cid; if (typeof v === 'number') out[n.toLowerCase()] = v; }
    return out;
  }
  condNames(t: Tab, id: string): string[] {
    const ids = (((this.entryOf(t, id) ?? t.store.getState()?.objects?.tokens?.[id]) as { conditions?: unknown } | undefined)?.conditions ?? []) as unknown[];
    const defs = this.conditionDefs(t);
    return ids.map((x) => String(x)).map((x) => defs.find((d) => d.id === x)?.name ?? x);
  }

  /** A failed save turned by Legendary Resistance: saved, its damage then, one use gone for the day. */
  useLegendary(cardId: string, rowId: string): void {
    const c = this.settings.caught.find((x) => x.id === cardId); const r = c?.roll?.rows.find((x) => x.id === rowId);
    if (!c || !r?.onSave || r.applied) return;
    Object.assign(r, { outcome: 'saved', rolled: r.onSave.rolled, damage: r.onSave.damage, legendary: true, note: [r.note, 'Legendary Resistance'].filter(Boolean).join('; ') });
    if (!r.onSave.why) delete r.why; else r.why = r.onSave.why;
    delete r.onSave; delete r.temp;
    // (pushed for the save it failed: back where it stood)
    const was = c.push?.at?.[rowId];
    if (was) { const t = this.atlasTabs().find((x) => this.mapOf(x) === c.map); const st = t?.store.getState(); if (typeof st?.moveToken === 'function') st.moveToken(rowId, was.x, was.y); delete c.push!.at![rowId]; }
    const k = `${c.map}|${rowId}`; this.settings.legendary[k] = (this.settings.legendary[k] ?? 0) + 1;
    this.saveSoon(); this.wake();
  }

  /**
   * A token's temporary hit points, kept on the token as one of its Atlas resources: the one it has already (Temp HP,
   * temp, thp…), else the one named in the settings ("Temp HP": temp-hp). Added in Atlas as a resource of that
   * name, it shows as a bar.
   */
  private tempOf(t: Tab, id: string): { key: string; value: number; max: number } {
    const res = ((t.store.getState()?.objects?.tokens?.[id] as { resources?: Record<string, { current: number; max: number }> } | undefined)?.resources) ?? {};
    const named = (this.settings.tempResource || 'Temp HP').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'temp-hp';
    const key = (res[named] ? named : undefined) ?? Object.keys(res).find((k) => /^(?:temp|thp|temp[-_ ]?hp|temporary[-_ ]?(?:hit[-_ ]?points|hp))(?:-\d+)?$/i.test(k)) ?? named;
    return { key, value: res[key]?.current ?? 0, max: res[key]?.max ?? 0 };
  }

  // ── a roll from Atlas's dice (a player's), applied by hand ──

  /**
   * The roll an element of Atlas's dice belongs to: a roll's card (its toast, the players' rolls too), an entry of its
   * dice log, or a roll in the table's log (Atlas Online): its total, who rolled it, what for, and its dice.
   */
  rollAt(target: EventTarget | null): { total: number; who: string; what: string; formula: string } | null {
    const el = (target as Element | null)?.closest?.('.atlas-dice-toast, .dice-log-entry, .atlas-online-log__row--roll');
    if (!el) return null;
    const txt = (sel: string) => (el.querySelector(sel)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const pick = (...sels: string[]) => sels.map(txt).find(Boolean) ?? '';
    const totalText = pick('.atlas-dice-toast__total', '.dice-log-entry__total', '.atlas-online-log__roll-total');
    const m = /-?\d+/.exec(totalText); if (!m) return null;          // still rolling ("…")
    return {
      total: Number(m[0]),
      who: pick('.atlas-dice-toast__name', '.dice-log-entry__token-name', '.atlas-online-log__roll-who'),
      what: pick('.atlas-dice-toast__ability', '.dice-log-entry__ability-name', '.atlas-online-log__roll-ability', '.atlas-online-log__roll-flavor'),
      formula: pick('.atlas-dice-toast__formula', '.dice-log-entry__formula', '.atlas-online-log__roll-formula'),
    };
  }

  /** A roll right-clicked: its total as damage (whole or half) or healing, to creatures clicked on the map or those selected. */
  rollMenu(ev: MouseEvent): void {
    const r = this.rollAt(ev.target); if (!r) return;
    ev.preventDefault(); ev.stopPropagation();
    const t = this.atlasTab();
    const sel = t ? (t.store.getState()?.selectedIds ?? []).filter((id) => !!t.store.getState()?.objects?.tokens?.[id]) : [];
    const half = Math.floor(r.total / 2);
    const menu = new Menu();
    menu.addItem((i) => i.setTitle(`${[r.who, r.what].filter(Boolean).join(': ') || 'Roll'}   ·   ${r.total}`).setIcon('dices').setDisabled(true));
    menu.addSeparator();
    menu.addItem((i) => i.setTitle(`Damage ${r.total}: click creatures on the map (middle-click the roll)`).setIcon('swords').onClick(() => this.applyRollBy(r, { heal: false, half: false, pick: true })));
    menu.addItem((i) => i.setTitle(`Half damage ${half} (saved): click creatures`).setIcon('shield-half').onClick(() => this.applyRollBy(r, { heal: false, half: true, pick: true })));
    menu.addItem((i) => i.setTitle(`Healing ${r.total}: click creatures`).setIcon('heart-pulse').onClick(() => this.applyRollBy(r, { heal: true, half: false, pick: true })));
    menu.addItem((i) => i.setTitle(`Temp HP ${r.total}: click creatures`).setIcon('shield-plus').onClick(() => this.applyRollBy(r, { heal: false, temp: true, half: false, pick: true })));
    if (sel.length) {
      menu.addSeparator();
      menu.addItem((i) => i.setTitle(`Damage ${r.total} to the ${sel.length === 1 ? 'one' : sel.length} selected`).setIcon('swords').onClick(() => this.applyRollBy(r, { heal: false, half: false, pick: false, ids: sel })));
      menu.addItem((i) => i.setTitle(`Half damage ${half} to the ${sel.length === 1 ? 'one' : sel.length} selected`).setIcon('shield-half').onClick(() => this.applyRollBy(r, { heal: false, half: true, pick: false, ids: sel })));
      menu.addItem((i) => i.setTitle(`Healing ${r.total} to the ${sel.length === 1 ? 'one' : sel.length} selected`).setIcon('heart-pulse').onClick(() => this.applyRollBy(r, { heal: true, half: false, pick: false, ids: sel })));
      menu.addItem((i) => i.setTitle(`Temp HP ${r.total} to the ${sel.length === 1 ? 'one' : sel.length} selected`).setIcon('shield-plus').onClick(() => this.applyRollBy(r, { heal: false, temp: true, half: false, pick: false, ids: sel })));
    }
    // those in the initiative tracker with no token on the map (an enemy added by name, a player at the table): straight onto its card
    const off = t ? this.tokenlessCombatants(t) : [];
    if (off.length) {
      menu.addSeparator();
      for (const k of off.slice(0, 10)) menu.addItem((i) => i.setTitle(`Damage ${r.total} to ${k.name}   ·   no token`).setIcon('swords').onClick(() => this.applyRollBy(r, { heal: false, half: false, pick: false, ids: [k.id] })));
      if (off.length > 10) menu.addItem((i) => i.setTitle(`${off.length - 10} more: Add from initiative… on its card`).setDisabled(true));
    }
    menu.showAtPosition({ x: ev.clientX, y: ev.clientY }, (ev.target as Element).ownerDocument);
  }

  /**
   * A roll's card for applying it by hand: a row for each creature, its damage whole or halved (a row's Half button,
   * or Shift as it's clicked), changed as you like, applied with the card's Apply as any roll is (temporary hit points
   * first; hit points that fill). `pick`: creatures clicked on the map after, one by one.
   */
  applyRollBy(r: { total: number; who: string; what: string; formula: string }, how: { heal: boolean; temp?: boolean; half: boolean; pick: boolean; ids?: string[] }): void {
    const t = this.atlasTab(); if (!t) { new Notice('Combat+: open an Atlas map first.'); return; }
    const id = uid(), map = this.mapOf(t);
    const name = [r.who, r.what].filter(Boolean).join(': ') || 'A roll';
    const c: Caught = { id, map, name, tokens: [], manual: { total: r.total, ...(how.heal ? { heal: true } : {}), ...(how.temp ? { temp: true } : {}) }, roll: { header: how.temp ? `gives ${r.total} temporary hit points` : `${how.heal ? 'heals' : 'deals'} ${r.total}`, damageText: r.formula ? `${r.formula} = ${r.total}` : '', rows: [] } };
    this.settings.caught.push(c);
    for (const k of how.ids ?? []) this.addToManual(id, k, how.half);
    this.saveSoon(); this.wake();
    if (how.pick) this.pickForManual(t, id, how.half);
  }

  /** A creature put on a hand-applied roll's card (or, already on it, taken off). */
  addToManual(cardId: string, token: string, half = false): void {
    const c = this.settings.caught.find((x) => x.id === cardId); if (!c?.roll || !c.manual) return;
    const t = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (!t) return;
    const at = c.roll.rows.findIndex((x) => x.id === token);
    if (at >= 0) { if (!c.roll.rows[at].applied) { c.roll.rows.splice(at, 1); c.tokens = c.tokens.filter((k) => k.id !== token); } }
    else {
      const whole = c.manual.total, dmg = half ? Math.floor(whole / 2) : whole;
      // (temporary hit points: as a spell gives them, the higher of those it has and these)
      if (c.manual.temp) c.roll.rows.push({ id: token, name: this.tokenName(t, token), outcome: 'heal', rolled: whole, damage: 0, temp: whole });
      else c.roll.rows.push({ id: token, name: this.tokenName(t, token), outcome: c.manual.heal ? 'heal' : 'damage', rolled: whole, damage: dmg, whole, ...(half ? { half: true } : {}) });
      c.tokens.push({ id: token, name: this.tokenName(t, token) });
    }
    this.saveSoon(); this.wake();
  }

  /** A hand-applied roll's row: its damage halved (a save), or whole again. */
  halveRow(cardId: string, token: string): void {
    const c = this.settings.caught.find((x) => x.id === cardId); const r = c?.roll?.rows.find((x) => x.id === token);
    if (!r || r.applied || r.whole === undefined) return;
    r.half = !r.half; if (!r.half) delete r.half;
    r.damage = r.half ? Math.floor(r.whole / 2) : r.whole;
    this.saveSoon(); this.wake();
  }

  /** Creatures clicked on the map, one after another, onto a hand-applied roll's card: Shift for half; Enter, Esc or a right-click when done. */
  /** Creatures being clicked onto a hand-applied roll's card: how to stop. */
  private manualPick: (() => void) | null = null;
  pickForManual(tab: Tab, cardId: string, half: boolean): void {
    this.placing?.stop();
    const c = this.settings.caught.find((x) => x.id === cardId); if (!c?.manual) return;
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint' });
    const say = (pre = '') => { const n = c.roll?.rows.length ?? 0; hint.textContent = `${pre}${c.name} (${c.manual!.temp ? `temp HP ${c.manual!.total}` : c.manual!.heal ? 'heals' : half ? `half: ${Math.floor(c.manual!.total / 2)}` : c.manual!.total}): click creatures to put them on its card (again: take off)${c.manual!.heal || c.manual!.temp ? '' : '  ·  Shift+click: half'}  ·  ${n ? `${n} so far  ·  ` : ''}Enter or right-click when done, then Apply on the card`; };
    say();
    const opts = { capture: true } as AddEventListenerOptions;
    const inside = (e: MouseEvent) => { const r = tab.canvas.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
    const stop = () => { doc.removeEventListener('pointerdown', down, opts); doc.removeEventListener('keydown', key, opts); doc.removeEventListener('contextmenu', ctx, opts); window.setTimeout(() => doc.removeEventListener('click', eat, opts), 0); hint.remove(); if (this.manualPick === stop) this.manualPick = null; };
    const eat = (e: Event) => { if (inside(e as MouseEvent)) { e.preventDefault(); e.stopPropagation(); } };
    const down = (e: PointerEvent) => {
      if (!inside(e) || e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      const r = tab.canvas.getBoundingClientRect();
      const w = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      const tok = w ? this.tokenAt(tab, { x: w.x, y: w.y }) : null;
      if (!tok) { say('That is not a token. '); return; }
      this.addToManual(cardId, tok.id, half || e.shiftKey);
      say();
    };
    const ctx = (e: MouseEvent) => { if (!inside(e)) return; e.preventDefault(); e.stopPropagation(); stop(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); stop(); } };
    this.manualPick?.(); this.manualPick = stop;
    doc.addEventListener('pointerdown', down, opts); doc.addEventListener('keydown', key, opts); doc.addEventListener('click', eat, opts); doc.addEventListener('contextmenu', ctx, opts);
  }

  /** A card's damage taken off its creatures' hit points in Atlas (one undo step); each row once. */
  applyRoll(id: string): void {
    const c = this.settings.caught.find((x) => x.id === id); if (!c?.roll) return;
    const t = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (!t) return;
    const st = t.store.getState(); const toks = st?.objects?.tokens ?? {};
    const changes: { id: string; changes: Record<string, unknown> }[] = [];
    let missing = 0;
    const tell: string[] = [];
    for (const r of c.roll.rows) {
      if (r.applied || !(r.damage > 0 || (r.temp ?? 0) > 0)) continue;
      // one in the initiative tracker with no token: no hit points in Atlas to change; said, for you to tell them
      if (this.entryOf(t, r.id)) { tell.push(`${r.name}: ${r.outcome === 'heal' ? `heals ${r.damage}` : r.damage > 0 ? `${r.damage} damage` : ''}${r.temp ? `${r.damage > 0 ? ', ' : ''}${r.temp} temp HP` : ''}`); r.applied = true; continue; }
      const tok = toks[r.id] as { resources?: Record<string, { current: number; max: number }> } | undefined;
      const res = { ...(tok?.resources ?? {}) };
      const hpr = this.hpOf(t, res); const key = hpr?.key;
      const tmp = this.tempOf(t, r.id);
      let left = r.damage, temp = tmp.value;
      // temporary hit points go first; new ones replace old if more (they don't add up) (healing never touches them)
      if (left > 0 && temp > 0 && r.outcome !== 'heal') { const used = Math.min(temp, left); temp -= used; left -= used; }
      if ((r.temp ?? 0) > temp) temp = r.temp ?? 0;
      if (left > 0 && !key) { missing++; continue; }
      // (hit points that fill as they're marked, as Daggerheart's do: damage adds, healing takes away)
      const up = (n: number) => Math.min(res[key!].max, res[key!].current + n), down = (n: number) => Math.max(0, res[key!].current - n);
      if (key && hpr && left > 0 && r.outcome === 'heal') { res[key] = { ...res[key], current: hpr.fills ? down(left) : up(left) }; left = 0; }
      if (key && hpr && left > 0) res[key] = { ...res[key], current: hpr.fills ? up(left) : down(left) };
      // the bar: full when given, emptying as they're used; gone (no maximum) once none are left
      if (temp !== tmp.value || (r.temp ?? 0) > 0) res[tmp.key] = temp > 0 ? { current: temp, max: (r.temp ?? 0) >= temp && (r.temp ?? 0) > tmp.value ? temp : Math.max(tmp.max, temp) } : { current: 0, max: 0 };
      changes.push({ id: r.id, changes: { resources: res } });
      r.applied = true;
    }
    if (changes.length && typeof st?.updateTokens === 'function') st.updateTokens(changes);
    if (missing) new Notice(`Combat+: ${missing} creature${missing === 1 ? ' has' : 's have'} no hit points in Atlas; take their damage off by hand.`);
    if (tell.length) new Notice(`Combat+: no token, so tell them: ${tell.join(' · ')}`, 12000);
    this.saveSoon(); this.wake();
  }

  /** Whether a map is on screen (its tab in front, its canvas laid out). */
  private shown(t: Tab): boolean {
    const c = t.canvas; if (!c.isConnected) return false;
    const z = this.sizeOf(c);
    return z.w > 0 && z.h > 0;
  }

  /** Atlas's dice results showing: the cards placed again in a moment (they move back up once those go). */
  private recheckSoon = 0;
  /** HD's looks asked to be made ready. */
  private warmed = false;
  /**
   * Where Atlas's dice results stand over each map (by its view), as last measured: how far down and how far left
   * they reach, and how tall the map's cards are. None showing: not in here.
   */
  private toastsAt = new Map<string, { bottom: number; left: number; tall: number }>();
  /**
   * Measures Atlas's dice results again in a moment, and moves the cards if they've changed. Never in a frame: the
   * cards were placed every frame, and measuring the results made the browser lay the whole page out again each
   * time, while Atlas's dice rolled: Atlas lagged badly. Now a few times a second, and only while a card shows.
   */
  private recheckCards(wait = 400): void {
    // (a card just painted: looked at sooner, so it isn't left under the results it came with)
    if (this.recheckSoon) { if (wait >= 400) return; window.clearTimeout(this.recheckSoon); }
    this.recheckSoon = window.setTimeout(() => {
      this.recheckSoon = 0;
      let changed = false, any = false;
      const seen = new Set<string>();
      const tabs = this.atlasTabs();
      // (each of Atlas's results belongs to the map it stands over at the top: the one whose right edge is nearest,
      // however far left a docked panel puts them)
      const owner = (el: DOMRect, doc: Document): Tab | undefined => {
        let best: Tab | undefined, gap = Infinity;
        for (const t of tabs) {
          if (t.canvas.ownerDocument !== doc) continue;
          const r = this.rectOf(t.canvas);
          if (el.right < r.left || el.left > r.right + 100 || el.bottom < r.top || el.top > r.bottom) continue;
          const g = Math.abs(r.right - el.right); if (g < gap) { gap = g; best = t; }
        }
        return best;
      };
      for (const t of tabs) {
        const doc = t.canvas.ownerDocument, view = this.viewKey(t);
        const box = doc.body.querySelector<HTMLElement>(`:scope > .sfx-caught[data-view="${view}"]`);
        if (!box) continue;
        any = true;
        const r = this.rectOf(t.canvas);
        let bottom = 0, left = Infinity;
        // (Atlas's result cards, and its 3D dice panels while they roll: one leaving is going, not counted. Only this
        // map's own, at its top right: another map beside it has its own results)
        for (const el of Array.from(doc.querySelectorAll<HTMLElement>('.atlas-dice-toast:not(.atlas-dice-toast--exiting), .atlas-dice-roll:not(.atlas-dice-roll--leaving)'))) {
          const b = el.getBoundingClientRect();
          if (b.width > 0 && b.bottom > r.top && owner(b, doc) === t) { bottom = Math.max(bottom, b.bottom); left = Math.min(left, b.left); }
        }
        if (!bottom) continue;
        seen.add(view);
        const was = this.toastsAt.get(view), tall = box.scrollHeight;
        if (!was || Math.abs(was.bottom - bottom) > 1 || Math.abs(was.left - left) > 1 || Math.abs(was.tall - tall) > 1) { this.toastsAt.set(view, { bottom, left, tall }); changed = true; }
      }
      for (const k of [...this.toastsAt.keys()]) if (!seen.has(k)) { this.toastsAt.delete(k); changed = true; }
      if (changed) this.paintCaught();
      // (Atlas's results come up a moment after the dice are thrown, and go a few seconds later: looked for again, as
      // long as a card shows)
      if (any) this.recheckCards();
    }, wait);
  }

  /**
   * Where a map's cards go: its top right; below Atlas's dice results while they show there; beside them when there's
   * no room left below (many dice at once, a short map); and in front of them when there's no room beside either. Never
   * under them, where Apply can't be reached.
   */
  private cardsPlace(r: DOMRect, winH: number, at?: { bottom: number; left: number; tall: number }): { top: number; left: number; room: number; front: boolean } {
    const end = winH - 8, mapEnd = Math.min(r.bottom, end), top = r.top + 56, left = r.right - 272;
    const put = (y: number, x: number, front = false) => ({ top: Math.round(y), left: Math.round(x), room: Math.max(120, Math.round(end - y)), front });
    if (!at) return put(top, left);
    const below = Math.max(top, at.bottom + 10);
    if (below + at.tall <= end && below + Math.min(at.tall, 160) <= mapEnd) return put(below, left);
    const beside = at.left - 270;
    if (beside >= r.left + 8) return put(top, beside);
    // (a narrow map: a long list of creatures can still scroll below them)
    if (mapEnd - below >= 160) return put(below, left);
    return put(top, left, true);
  }

  paintCaught(): void {
    // a card whose map isn't showing (its tab behind another, or closed): gone until it shows again
    const showing = new Set(this.atlasTabs().filter((t) => this.shown(t)).map((t) => this.viewKey(t)));
    for (const d of this.docs()) d.body.querySelectorAll<HTMLElement>(':scope > .sfx-caught').forEach((el) => { if (!showing.has(el.dataset.view ?? '')) el.remove(); });
    for (const t of this.atlasTabs()) {
      const doc = t.canvas.ownerDocument;
      const list = this.settings.caught.filter((c) => c.map === this.mapOf(t));
      // on the page itself, over the map's top right (out of Atlas's map and its layers, which take its clicks)
      // cards left by an earlier copy of the add-on (before an update or a reload): gone
      doc.body.querySelectorAll<HTMLElement>(':scope > .sfx-caught').forEach((el) => { if (el.dataset.owner !== this.instanceKey) el.remove(); });
      let box = doc.body.querySelector<HTMLElement>(`:scope > .sfx-caught[data-view="${this.viewKey(t)}"]`);
      if (!list.length || !this.shown(t)) { box?.remove(); continue; }
      const r = this.rectOf(t.canvas);
      if (!box) { box = doc.body.createDiv({ cls: 'sfx-caught' }); box.dataset.view = this.viewKey(t); box.dataset.owner = this.instanceKey; }
      this.hookCaughtClicks(doc);
      // (clear of Atlas's own dice results while they show, top right too; back up once they go. Where they reach is
      // measured a few times a second, away from the frames: here it's only read)
      const p = this.cardsPlace(r, doc.defaultView?.innerHeight ?? r.bottom, this.toastsAt.get(this.viewKey(t)));
      const place = `${p.top}|${p.left}|${p.room}|${p.front ? 1 : 0}`;
      // (Atlas's results stand at 10003: in front of them only when there's nowhere else)
      if (box.dataset.at !== place) { box.dataset.at = place; box.setCssStyles({ top: `${p.top}px`, left: `${p.left}px`, maxHeight: `${p.room}px`, zIndex: p.front ? '10004' : '' }); }
      const key = JSON.stringify(list);
      if (box.dataset.k === key) continue;
      box.dataset.k = key; box.empty(); this.recheckCards(60);
      // two cards or more with damage to apply (a Multiattack, a turn's attacks): all at once, at the top
      const pending = list.filter((c) => this.hasToApply(c));
      if (pending.length > 1) {
        const bar = box.createDiv({ cls: 'sfx-caught-card sfx-caught-all' });
        const total = new Map<string, { name: string; n: number }>();
        for (const c of pending) for (const r of c.roll?.rows ?? []) {
          if (r.applied || !(r.damage > 0) || r.outcome === 'heal') continue;
          const was = total.get(r.id); total.set(r.id, { name: r.name, n: (was?.n ?? 0) + r.damage });
        }
        const b = bar.createEl('button', { cls: 'sfx-roll-btn mod-cta sfx-caught-all-btn', text: `Apply all (${pending.length} cards)` }); b.dataset.act = '1';
        this.caughtActs.set(b, () => { this.applyAll(); });
        if (total.size) bar.createDiv({ cls: 'sfx-caught-all-sum', text: [...total.values()].map((x) => `${x.name} ${x.n}`).join(' · ') });
      }
      for (const c of list) {
        // nothing left to do on it (its damage applied; or none to apply: all missed or saved): it closes itself a
        // few seconds on, once the pointer's off it (one with nothing applied waits a little longer, to be read)
        if (this.settings.autoClose && c.roll && !this.doneAt.has(c.id) && this.cardDone(c)) this.doneAt.set(c.id, Date.now() + (c.roll.rows.some((r) => r.applied) ? 0 : 4000));
        const card = box.createDiv({ cls: 'sfx-caught-card' }); card.dataset.caught = c.id;
        const head = card.createDiv({ cls: 'sfx-caught-head' });
        setIcon(head.createSpan({ cls: 'sfx-caught-icon' }), 'sparkles');
        head.createSpan({ cls: 'sfx-caught-title', text: c.name });
        head.createSpan({ cls: 'sfx-caught-count', text: c.roll ? c.roll.header : `${c.tokens.length} hit` });
        const x = head.createEl('button', { cls: 'clickable-icon sfx-caught-x', attr: { 'aria-label': 'Close' } }); setIcon(x, 'x');
        x.dataset.caught = c.id;
        x.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); this.closeCaught(c.id); };
        if (!c.roll) { for (const k of c.tokens) card.createDiv({ cls: 'sfx-caught-row' }).createSpan({ cls: 'sfx-caught-name', text: k.name }); continue; }
        if (c.roll.damageText) card.createDiv({ cls: 'sfx-roll-dmg', text: c.roll.damageText });
        // what a failed save (or a successful one) does besides damage: its own words
        if (c.spec?.onFail) card.createDiv({ cls: 'sfx-roll-effect', text: `Failed: ${c.spec.onFail}` });
        if (c.spec?.onSuccess) card.createDiv({ cls: 'sfx-roll-effect', text: `Saved: ${c.spec.onSuccess}` });
        const t3 = this.atlasTabs().find((x) => this.mapOf(x) === c.map);
        for (const r of c.roll.rows) {
          const row = card.createDiv({ cls: `sfx-caught-row sfx-roll-row is-${r.outcome}${r.applied ? ' is-applied' : ''}` });
          const left = row.createDiv({ cls: 'sfx-roll-who' });
          left.createSpan({ cls: 'sfx-caught-name', text: r.name });
          left.createSpan({ cls: 'sfx-roll-dice', text: rowText(r, false) });
          if (r.why) left.createSpan({ cls: 'sfx-roll-why', text: r.why });
          if (r.note) left.createSpan({ cls: 'sfx-roll-why', text: r.note });
          if (r.extra?.length) left.createSpan({ cls: 'sfx-roll-why', text: r.extra.join(', ') });
          if (r.outcome === 'heal') left.createSpan({ cls: 'sfx-roll-why', text: r.applied ? 'healed' : 'heals (change the amount at the right)' });
          if (r.temp) left.createSpan({ cls: 'sfx-roll-why', text: `gains ${r.temp} temporary hit points` });
          const had = t3 ? this.tempOf(t3, r.id).value : 0;
          if (had > 0 && r.damage > 0 && !r.applied) left.createSpan({ cls: 'sfx-roll-why', text: `${had} temporary hit points go first` });
          // a player's own save: what they rolled, told to you
          if (r.ownDegrees && !r.applied) {
            ['Critical failure', 'Failure', 'Success', 'Critical success'].forEach((text, d) => {
              const b = left.createEl('button', { cls: 'sfx-roll-btn sfx-roll-own', text }); b.dataset.act = '1';
              this.caughtActs.set(b, () => this.ownDegree(c.id, r.id, d));
            });
          }
          if (r.own && !r.applied) {
            for (const [text, saved] of (r.hp ? [['Success', true], ['Failure', false]] : [['Saved', true], ['Failed', false]]) as [string, boolean][]) {
              const b = left.createEl('button', { cls: 'sfx-roll-btn sfx-roll-own', text }); b.dataset.act = '1';
              this.caughtActs.set(b, () => this.ownSave(c.id, r.id, saved));
            }
          }
          // a roll applied by hand: halved for a save, or whole
          if (c.manual && !c.manual.heal && !c.manual.temp && r.whole !== undefined && !r.applied) {
            const b = left.createEl('button', { cls: 'sfx-roll-btn sfx-roll-half' + (r.half ? ' is-on' : ''), text: r.half ? 'Half (saved): whole again' : 'Saved: half' }); b.dataset.act = '1';
            this.caughtActs.set(b, () => this.halveRow(c.id, r.id));
          }
          if (r.onSave && !r.applied) {
            const b = left.createEl('button', { cls: 'sfx-roll-btn sfx-roll-lr', text: 'Use Legendary Resistance' }); b.dataset.act = '1';
            this.caughtActs.set(b, () => this.useLegendary(c.id, r.id));
          }
          // the conditions it gives, on a failed save or a hit (or what you judge): one click each, yours to take off
          const condsHere = c.spec?.pf ? (r.conds ?? []) : c.spec?.conds?.length && ['failed', 'hit', 'crit', 'unknown'].includes(r.outcome) ? c.spec.conds : [];
          if (condsHere.length) {
            for (const name of condsHere) {
              const { name: bare, value } = condValue(name);
              const [cid] = t3 ? idsOf([bare], this.conditionDefs(t3)) : [];
              const holder = t3 ? ((t3 && this.entryOf(t3, r.id)) ?? t3.store.getState?.()?.objects?.tokens?.[r.id]) as { conditions?: string[]; conditionValues?: Record<string, number> } | undefined : undefined;
              const on = !!cid && !!holder && (holder.conditions ?? []).includes(cid) && (!value || (holder.conditionValues?.[cid] ?? 0) >= value);
              const b = left.createEl('button', { cls: 'sfx-roll-btn sfx-roll-cond', text: on ? `${name} given` : `Give ${name}` }); b.dataset.act = '1';
              if (on) b.toggleAttribute('disabled', true);
              this.caughtActs.set(b, () => this.giveCondition(c.map, r.id, name, b));
            }
          }
          const dmg = row.createEl('input', { cls: 'sfx-roll-input', attr: { type: 'number', min: '0', 'aria-label': `Damage to ${r.name}` } });
          dmg.value = String(r.damage); dmg.disabled = !!r.applied; if (!r.damage && (r.temp || (!c.spec?.damage.length && !c.spec?.weapon))) dmg.hidden = true;
          dmg.setAttribute('aria-label', `${r.outcome === 'heal' ? 'Healing' : 'Damage'} to ${r.name}`);
          dmg.addEventListener('change', () => { const n = Math.max(0, Math.round(Number(dmg.value) || 0)); r.damage = n; dmg.value = String(n); this.saveSoon(); box.dataset.k = JSON.stringify(list); });
        }
        const acts = card.createDiv({ cls: 'sfx-roll-acts' });
        const act = (text: string, fn: () => void, cls = '') => { const b = acts.createEl('button', { cls: 'sfx-roll-btn ' + cls, text }); b.dataset.act = '1'; this.caughtActs.set(b, fn); return b; };
        const left = c.roll.rows.some((r) => !r.applied && (r.damage > 0 || (r.temp ?? 0) > 0));
        // a roll applied by hand: more creatures, clicked on the map or from the initiative tracker (those with no token too)
        // (a spell's card: one more rolled for, from the initiative tracker: a player at the table caught in it, with no token)
        if (c.manual || (c.spec && !c.roll.rows.some((r) => r.applied))) {
          if (c.manual && !c.roll.rows.length) card.createDiv({ cls: 'sfx-roll-effect', text: `Click creatures on the map to put them here${c.manual.heal || c.manual.temp ? '' : ' (Shift+click: half)'}.` });
          if (c.manual) act('Add: click creatures', () => { const t4 = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (t4) this.pickForManual(t4, c.id, false); });
          const t4 = this.atlasTabs().find((x) => this.mapOf(x) === c.map);
          const fight = t4 ? (t4.store.getState()?.initiative?.entries ?? []).filter((e) => e?.id) : [];
          if (t4 && fight.length) {
            const sel = acts.createEl('select', { cls: 'sfx-roll-slot sfx-roll-add', attr: { 'aria-label': 'Add a combatant' } });
            sel.createEl('option', { value: '', text: 'Add from initiative…' });
            const toks = t4.store.getState()?.objects?.tokens ?? {};
            for (const e of fight) {
              const k = e.tokenId && toks[e.tokenId] ? e.tokenId : INIT + e.id;
              if (c.roll.rows.some((x) => x.id === k)) continue;
              sel.createEl('option', { value: k, text: k.startsWith(INIT) ? `${e.name} (no token)` : e.name });
            }
            if (sel.options.length < 2) sel.remove();
            sel.addEventListener('change', () => { if (!sel.value) return; if (c.manual) this.addToManual(c.id, sel.value); else void this.addToCard(c.id, sel.value); });
          }
        }
        // (nothing to apply where it deals no damage and gives no hit points: a grapple, a charm)
        if (c.spec?.damage.length !== 0 || c.spec?.weapon || c.roll.rows.some((r) => r.temp || r.damage > 0)) act(left ? (c.spec?.kind === 'heal' || c.manual?.heal ? 'Apply healing' : c.roll.rows.some((r) => r.damage > 0) ? 'Apply damage' : 'Give temp HP') : 'Applied', () => this.applyRoll(c.id), 'mod-cta').toggleAttribute('disabled', !left);
        const again = (edge: Edge, slot = c.slot) => () => { const t2 = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (t2 && c.spec) void this.rollOn(t2, c.id, c.name, c.spec, c.tokens.map((k) => k.id), c.by, edge, slot, c.attackNo); };
        // (Pathfinder 2e) its rank (a heightened spell, a cantrip), and a Strike's place in the turn: rolled again at it
        const pfs = c.spec?.pf;
        if (pfs && (pfs.every || pfs.at?.length || pfs.cantrip) && !c.roll.rows.some((r) => r.applied)) {
          const sel = acts.createEl('select', { cls: 'sfx-roll-slot', attr: { 'aria-label': 'Spell rank' } });
          for (let lv = pfs.cantrip ? 1 : pfs.rank; lv <= 10; lv++) sel.createEl('option', { value: String(lv), text: `Rank ${lv}` });
          sel.value = String(c.roll.slot ?? c.slot ?? pfs.rank);
          sel.addEventListener('change', () => again(c.edge ?? 'normal', Number(sel.value))());
        }
        if (pfs?.strike && !c.roll.rows.some((r) => r.applied)) {
          const sel = acts.createEl('select', { cls: 'sfx-roll-slot', attr: { 'aria-label': 'Which attack this turn' } });
          const pen = pfs.agile ? [0, 4, 8] : [0, 5, 10];
          ['First attack', `Second (−${pen[1]})`, `Third (−${pen[2]})`].forEach((text, i) => sel.createEl('option', { value: String(i), text }));
          sel.value = String(c.attackNo ?? 0);
          sel.addEventListener('change', () => { const t2 = this.atlasTabs().find((x) => this.mapOf(x) === c.map); if (t2 && c.spec) void this.rollOn(t2, c.id, c.name, c.spec, c.tokens.map((k) => k.id), c.by, c.edge ?? 'normal', c.slot, Number(sel.value)); });
        }
        // the next Strike this turn: a card of its own, this one kept as it is (applied or not)
        const next = this.nextStrike(c);
        if (next !== null) {
          const pen = pfs?.agile ? [0, 4, 8] : [0, 5, 10];
          act(`${next === 1 ? 'Second' : 'Third'} attack (−${pen[next]})`, () => this.nextAttack(c.id)).title = 'Roll the next Strike this turn against the same targets, on a new card';
        }
        // a higher slot (a spell that does more with one): rolled again at it
        if (!pfs && c.spec?.level && (c.spec.upcast || c.spec.tempUp) && !c.roll.rows.some((r) => r.applied)) {
          const sel = acts.createEl('select', { cls: 'sfx-roll-slot', attr: { 'aria-label': 'Spell slot level' } });
          for (let lv = c.spec.level; lv <= 9; lv++) sel.createEl('option', { value: String(lv), text: `Slot ${lv}` });
          sel.value = String(c.slot ?? c.spec.level);
          sel.addEventListener('change', () => again(c.edge ?? 'normal', Number(sel.value))());
        }
        // extra damage on a hit (Sneak Attack, Divine Smite, Hex): typed in, rolled for each creature hit
        const hits = c.roll.rows.filter((r) => !r.applied && (r.outcome === 'hit' || r.outcome === 'crit' || r.outcome === 'unknown'));
        if (c.spec?.kind === 'attack' && hits.length) {
          // the attacker's own (Sneak Attack +3d6): one click, when its rules are met; once each
          for (const x of c.extras ?? []) {
            const done = (c.added ?? []).includes(x.name);
            const b = act(done ? `${x.name} added` : `${x.name} +${x.dice}`, () => { void this.addExtraDamage(c.id, `${x.dice}${x.type ? ` ${x.type}` : ''}`, x.name); });
            b.title = `Add ${x.dice}${x.type ? ` ${x.type}` : ''} damage to each creature hit`;
            if (done) b.toggleAttribute('disabled', true);
          }
          const extra = acts.createDiv({ cls: 'sfx-roll-extra' });
          const box2 = extra.createEl('input', { cls: 'sfx-roll-extra-input', attr: { type: 'text', placeholder: 'Extra: 3d6, 2d8 radiant', 'aria-label': 'Extra damage on a hit' } });
          const add = extra.createEl('button', { cls: 'sfx-roll-btn', text: 'Add' }); add.dataset.act = '1';
          const go = () => { void this.addExtraDamage(c.id, box2.value).then((ok) => { if (!ok) { box2.addClass('is-bad'); box2.focus(); } }); };
          this.caughtActs.set(add, go);
          box2.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        }
        if (!c.roll.rows.some((r) => r.applied)) { act('Reroll', again('normal')); // (Pathfinder 2e calls them fortune and misfortune: roll twice, the higher or the lower)
          const pfc = !!c.spec?.pf;
          act(pfc ? 'Fortune' : 'Adv', again('advantage')).title = pfc ? 'Roll again with fortune (twice, the higher)' : 'Roll again with advantage';
          act(pfc ? 'Misfortune' : 'Dis', again('disadvantage')).title = pfc ? 'Roll again with misfortune (twice, the lower)' : 'Roll again with disadvantage'; }
      }
    }
  }

  /**
   * How long each lasting spell has been up, by Atlas's initiative: counted from the round it was cast in (or the
   * fight's first round), shown by it on your map only. Nothing ends on its own.
   */
  paintRounds(): void {
    let changed = false;
    for (const t of this.atlasTabs()) {
      const st = t.store.getState?.(); if (!st) continue;
      const map = this.mapOf(t);
      const ini = st.initiative;
      const round = ini?.isActive && typeof ini.round === 'number' && ini.round > 0 ? ini.round : 0;
      const on = round > 0;
      const shown: { e: Effect; text: string }[] = [];
      for (const e of this.effects) {
        if (e.map !== map || !e.lasting) continue;
        if (!on) { if (e.round !== undefined) { delete e.round; changed = true; } continue; }
        // a new fight (its rounds start again): counted from its first round
        if (e.round === undefined || e.round > round) { e.round = round; changed = true; }
        if (this.settings.showRounds) shown.push({ e, text: upFor(round - e.round, this.roundSecs(t)) });
      }
      const sf = this.tabSurface(t); const layer = sf.layer(); const m = sf.mapping();
      const had = layer?.querySelector<HTMLElement>(':scope > .sfx-rounds') ?? null;
      if (!layer || !m || !shown.length) { had?.remove(); continue; }
      const box = had ?? layer.createDiv({ cls: 'sfx-rounds' });
      const s = this.scaleOf(t);
      const els = Array.from(box.children) as HTMLElement[];
      shown.forEach(({ e, text }, i) => {
        const el = els[i] ?? box.createDiv({ cls: 'sfx-round' });
        const follow = e.token ? this.tokenOf(t, e.token) : null;
        const b = boxOf(e, s, follow);
        const top = Math.min(b.h, b.w) / 2;
        const p = m.toLocal(b.cx, b.cy - (e.shape === 'wall' ? 0 : top));
        if (el.textContent !== text) el.textContent = text;
        el.setCssStyles({ left: `${Math.round(p.x)}px`, top: `${Math.round(p.y)}px` });
      });
      for (const el of els.slice(shown.length)) el.remove();
    }
    if (changed) this.saveSoon();
  }

  // ── lights and darkness: real Atlas lights, kept with their effects ──
  private lightKeys = new Map<string, string>();      // effect id -> the light last written to Atlas
  private lightAt = new Map<string, number>();        // effect id -> when it was last written (moving ones: a few times a second)
  private mapSeen = new Map<string, number>();        // map -> when it was first seen open

  /** Atlas's write for a light, outside the undo history (Ctrl+Z is for the DM's own changes). */
  private untracked(t: Tab, fn: () => void): void {
    const h = t.store?.temporal?.getState?.();
    if (h && typeof h.untracked === 'function') h.untracked(fn); else fn();
  }

  /**
   * A press on a token that carries a spell's light (an aura's, at its middle): the token is what's pressed, not the
   * light's marker on top of it (Atlas would take the marker, and drag the light off its spell). The light steps
   * aside while Atlas looks at the press, and is back at once. Not in Atlas's lighting tool, where lights are worked
   * on: there the marker is pressed as ever.
   */
  private dodgeLights(t: Tab, p: Point): void {
    const st = t.store.getState?.(); const upd = st ? opsOf(st).updateLight : undefined; if (!st || !upd || st.activeTool === 'wall') return;
    const tok = this.tokenAt(t, p); if (!tok) return;
    const map = this.mapOf(t), lights = st.objects?.lights ?? {};
    const at = this.tokenOf(t, tok.id); if (!at) return;
    const back: { id: string; x: number; y: number }[] = [];
    for (const e of this.effects) {
      if (e.map !== map || e.token !== tok.id) continue;
      for (const id of e.lightIds ?? []) {
        const l = lights[id];
        if (l && Math.hypot(l.x - at.x, l.y - at.y) <= at.r + 1) back.push({ id, x: l.x, y: l.y });
      }
    }
    if (!back.length) return;
    this.untracked(t, () => { for (const b of back) upd(b.id, { x: b.x + 1e7, y: b.y + 1e7 }); });
    const restore = () => {
      const now = t.store.getState?.(); if (!now) return;
      const have = back.filter((b) => { const l = now.objects?.lights?.[b.id]; return !!l && l.x > 5e6; });
      // (where its token is by now: a press that already moved it)
      const upd2 = opsOf(now).updateLight;
      if (have.length && upd2) this.untracked(t, () => { for (const b of have) upd2(b.id, { x: b.x, y: b.y }); });
      this.wake();
    };
    window.setTimeout(restore, 0);
  }

  /** Brings each effect's Atlas light up to date: made, moved, changed, removed. */
  syncLights(now = Date.now()): void {
    let saved = false;
    for (const t of this.atlasTabs()) {
      const st = t.store.getState?.(); const ops = st ? opsOf(st) : null; if (!st || !ops?.addLight || !ops.deleteLight || !ops.updateLight) continue;
      const map = this.mapOf(t);
      const lights = st.objects?.lights ?? {};
      if (!this.mapSeen.has(map)) this.mapSeen.set(map, now);
      const seen = this.mapSeen.get(map)!;
      // lights of effects ended while this map was closed
      const orphans = this.settings.orphanLights.filter((o) => o.map === map);
      if (orphans.length) {
        for (const o of orphans) {
          if (o.wall) { if (st.objects?.walls?.[o.id] && ops.deleteWalls) this.untracked(t, () => ops.deleteWalls!([o.id])); }
          else if (lights[o.id]) this.untracked(t, () => ops.deleteLight!(o.id));
        }
        this.settings.orphanLights = this.settings.orphanLights.filter((o) => o.map !== map); saved = true;
      }
      for (const e of this.effects) {
        if (e.map !== map) continue;
        // an older version's single light id: one of a list now
        if (e.lightId) { e.lightIds = [e.lightId]; delete e.lightId; }
        const ids = e.lightIds ?? [];
        // (its Atlas area gives it, where Atlas keeps areas: none of the add-on's own)
        const wants = !!e.light && e.lasting && !(this.areaLight.has(e.id) && this.areasOn(t));
        if (!wants) {
          if (ids.length) { const have = ids.filter((id) => lights[id]); if (have.length) this.untracked(t, () => { for (const id of have) ops.deleteLight!(id); }); delete e.lightIds; this.lightKeys.delete(e.id); saved = true; }
          continue;
        }
        const tok = e.token ? this.tokenOf(t, e.token) : null;
        if (e.token && !tok) continue;
        // changed in Atlas's own light editor: kept with the spell (and on all of a wall's lights)
        const wrote = this.lightWritten.get(e.id)?.[0]?.emission as Record<string, unknown> | undefined;
        const now0 = ids.length ? lights[ids[0]]?.emission : undefined;
        if (wrote && now0 && ids.length === (this.lightWritten.get(e.id)?.length ?? -1) && adoptLook(e.light!, wrote, now0, e.shape === 'cone')) saved = true;
        const sc = this.scaleOf(t);
        const pls = placedLights(e, e.light!, this.boxFor(e, t), tok, pxPerFoot(sc), e.shape === 'wall' ? wallPieces(e, sc, tok, false) : []);
        const key = JSON.stringify(pls.map(lightKey));
        const inputs = pls.map((pl) => ({ x: pl.x, y: pl.y, rotation: pl.rotation, area: pl.area, emission: pl.emission }));
        const have = ids.filter((id) => lights[id]);
        if (ids.length && have.length === ids.length && ids.length === inputs.length) {
          // unchanged, and Atlas's lights still where they were put (dragged off by hand: put back)
          if (this.lightKeys.get(e.id) === key && have.every((id, n) => Math.abs(lights[id].x - inputs[n].x) < 0.5 && Math.abs(lights[id].y - inputs[n].y) < 0.5)) { this.lightMoving.delete(e.id); continue; }
          // A point light (darkness too) moves live, as Atlas's own do: only its place is written, and Atlas
          // traces a moving light cheaply until it rests. A light over a whole area (a line, a cube, a wall) is
          // worked out again in full by Atlas at every change, so it is written once it stands still a moment.
          const heavy = pls.some((pl) => !!pl.area);
          if (heavy) {
            if (this.dragging?.id === e.id) { this.wake(); continue; }
            const mv = this.lightMoving.get(e.id);
            if (!mv || mv.key !== key) { this.lightMoving.set(e.id, { key, since: now }); this.wake(); continue; }
            if (now - mv.since < 180) { this.wake(); continue; }
            this.lightMoving.delete(e.id);
          } else if (now - (this.lightAt.get(e.id) ?? 0) < 33) { this.wake(); continue; }
          // only what changed: a light that moves keeps its look
          const was = this.lightWritten.get(e.id) ?? [];
          const changes = inputs.map((input, n) => {
            const w = was[n];
            const change: Record<string, unknown> = { x: input.x, y: input.y };
            if (!w || JSON.stringify(w.rotation) !== JSON.stringify(input.rotation)) change['rotation'] = input.rotation;
            if (!w || JSON.stringify(w.area) !== JSON.stringify(input.area)) change['area'] = input.area;
            if (!w || JSON.stringify(w.emission) !== JSON.stringify(input.emission)) change['emission'] = input.emission;
            return { id: ids[n], change };
          });
          this.untracked(t, () => this.updateLights(t, changes));
        } else if (ids.length && !have.length && this.lightKeys.has(e.id)) {
          continue;                                              // removed in Atlas (deleted or undone): left so
        } else {
          // none yet, a different number (a wall reshaped), or a kept effect whose lights aren't there: made (again),
          // once the map has had a moment to load its own
          if (ids.length && !have.length && now - seen < 2500) { this.wake(); continue; }
          if (this.dragging?.id === e.id && ids.length) { this.wake(); continue; }
          const made: string[] = [];
          this.untracked(t, () => {
            for (const id of have) ops.deleteLight!(id);
            for (const input of inputs) {
              const { rotation, area, ...rest } = input;
              const id = ops.addLight!({ ...rest, ...(rotation !== undefined ? { rotation } : {}), ...(area ? { area } : {}) });
              if (id) made.push(id);
            }
          });
          if (!made.length) continue;
          e.lightIds = made; saved = true;
        }
        this.lightKeys.set(e.id, key); this.lightAt.set(e.id, now); this.lightWritten.set(e.id, inputs);
      }
    }
    if (saved) this.saveSoon();
  }
  /**
   * Several of Atlas's lights changed at once: one change to its map, so Atlas works its lighting out once, not
   * once a light. (Atlas's store takes a change as a draft to edit; a store that doesn't is written light by light.)
   */
  private updateLights(t: Tab, changes: { id: string; change: Record<string, unknown> }[]): void {
    const st = t.store.getState();
    const upd = opsOf(st).updateLight;
    if (changes.length < 2 || typeof t.store.setState !== 'function') { if (upd) for (const c of changes) upd(c.id, c.change); return; }
    t.store.setState?.((d: AtlasState) => {
      for (const { id, change } of changes) {
        const l = d?.objects?.lights?.[id]; if (!l) continue;
        for (const [k, v] of Object.entries(change)) { if (v === undefined) delete l[k]; else l[k] = v; }
      }
    });
  }

  /** Atlas's markers for the lights of spells are hidden: the spell is what shows where it is. */
  private markerLayers = new WeakMap<object, CanvasNode | number>();
  hideMarkers(): void {
    for (const t of this.atlasTabs()) {
      const had = this.markerLayers.get(t.viewport);
      let layer: CanvasNode | null = typeof had === 'object' && !had.destroyed && had.parent ? had : null;
      if (!layer) {
        // looked for not long ago and not there: looked for again in a while
        if (typeof had === 'number' && Date.now() - had < 2000) continue;
        const look = (c: CanvasNode | null | undefined, depth: number): CanvasNode | null => {
          for (const ch of c?.children ?? []) { if (ch?.label === 'light-markers') return ch; if (depth > 0) { const f = look(ch, depth - 1); if (f) return f; } }
          return null;
        };
        layer = look(t.viewport, 3) ?? look(t.viewport?.parent, 3);
        if (!layer) { this.markerLayers.set(t.viewport, Date.now()); continue; }
        this.markerLayers.set(t.viewport, layer);
      }
      const lights = t.store.getState()?.objects?.lights ?? {};
      const ours = new Set<string>();
      const map = this.mapOf(t);
      for (const e of this.effects) if (e.map === map) for (const id of e.lightIds ?? []) { const l = lights[id]; if (l) ours.add(`${Math.round(l.x)},${Math.round(l.y)}`); }
      for (const m of layer.children ?? []) {
        const p = m?.position; if (!p) continue;
        const mine = ours.has(`${Math.round(p.x)},${Math.round(p.y)}`);
        if (mine && m.visible) { m.visible = false; m.sfxHidden = true; }
        else if (!mine && m.sfxHidden) { m.visible = true; m.sfxHidden = false; }
      }
    }
  }

  /** A light whose effect is moving: where it is now, and since when (it is written once it stays put). */
  private lightMoving = new Map<string, { key: string; since: number }>();
  /** What was last written for each light. */
  private lightWritten = new Map<string, { x: number; y: number; rotation?: number | undefined; area?: { x: number; y: number }[] | undefined; emission: unknown }[]>();

  private wallKeys = new Map<string, string>();       // effect id -> the walls last written to Atlas

  /** A wall effect's real Atlas walls: made, moved (once it is put down), changed, removed. */
  syncWalls(now = Date.now()): void {
    let saved = false;
    for (const t of this.atlasTabs()) {
      const st = t.store.getState?.(); const wops = st ? opsOf(st) : null; if (!st || !wops?.addWall || !wops.deleteWalls) continue;
      const map = this.mapOf(t);
      const walls = st.objects?.walls ?? {};
      const seen = this.mapSeen.get(map) ?? now;
      for (const e of this.effects) {
        if (e.map !== map) continue;
        // a wall that blocks; or magical darkness, which nothing sees into, out of or through (light included)
        const dark = this.darkEdge(e, t);
        const wants = dark ? true : e.shape === 'wall' && e.lasting && !!e.blocks && e.blocks !== 'none';
        const have = (e.wallIds ?? []).filter((id) => walls[id]);
        if (!wants) {
          if (e.wallIds) { if (have.length) this.untracked(t, () => wops.deleteWalls!(have)); delete e.wallIds; this.wallKeys.delete(e.id); saved = true; }
          continue;
        }
        if (this.dragging?.id === e.id) continue;                   // while it is dragged: once it lands
        const tok = e.token ? this.tokenOf(t, e.token) : null;
        if (e.token && !tok) continue;
        const pts = dark ?? wallPoints(e, tok);
        const closed = dark ? true : !!e.closed;
        const blocks = dark ? 'sight' : e.blocks;
        const key = JSON.stringify([pts.map((p) => [Math.round(p.x), Math.round(p.y)]), closed, blocks]);
        if (e.wallIds?.length && have.length) {
          if (this.wallKeys.get(e.id) === key) { this.lightMoving.delete('w' + e.id); continue; }
          // moving (on a moving token): made again once it stands still a moment
          const mv = this.lightMoving.get('w' + e.id);
          if (!mv || mv.key !== key) { this.lightMoving.set('w' + e.id, { key, since: now }); this.wake(); continue; }
          if (now - mv.since < 180) { this.wake(); continue; }
          this.lightMoving.delete('w' + e.id);
          this.untracked(t, () => wops.deleteWalls!(have));
        } else if (e.wallIds?.length && this.wallKeys.has(e.id)) {
          continue;                                                  // removed in Atlas (deleted or undone): left so
        } else if (e.wallIds?.length && now - seen < 2500) { this.wake(); continue; }
        const ids: string[] = [];
        const n = closed && pts.length > 2 ? pts.length : pts.length - 1;
        this.untracked(t, () => {
          for (let i = 0; i < n; i++) {
            const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
            if (Math.hypot(p2.x - p1.x, p2.y - p1.y) < 0.5) continue;
            const id = wops.addWall!({ type: 'solid', p1: { x: p1.x, y: p1.y }, p2: { x: p2.x, y: p2.y }, ...(blocks === 'sight' || blocks === 'movement' ? { blocks } : {}), chainId: 'sfx-' + e.id });
            if (id) ids.push(id);
          }
        });
        e.wallIds = ids; saved = true;
        this.wallKeys.set(e.id, key); this.lightAt.set('w' + e.id, now);
      }
    }
    if (saved) this.saveSoon();
  }

  /**
   * Magical darkness's edge, as corners of a closed ring of sight-blocking Atlas walls (null: not darkness that
   * lasts). Tokens can't see into it, out of it or across it, and light doesn't pass through it; they can still walk in.
   */
  darkEdge(e: Effect, t: Tab): Point[] | null {
    if (e.id === 'preview' || !e.lasting || e.light?.mode !== 'darkness' || e.shape === 'wall') return null;
    return this.outline(e, t);
  }

  /** An area's outline as corners (a circle: a many-sided ring just outside it); null for a wall, or one whose token is gone. */
  outline(e: Effect, t: Tab): Point[] | null {
    if (e.shape === 'wall') return null;
    if (e.token && !this.tokenOf(t, e.token)) return null;
    const b = this.boxFor(e, t);
    const turn = (x: number, y: number): Point => ({ x: b.cx + x * Math.cos(b.rot) - y * Math.sin(b.rot), y: b.cy + x * Math.sin(b.rot) + y * Math.cos(b.rot) });
    const hw = b.w / 2, hh = b.h / 2;
    if (e.shape === 'radius' || e.shape === 'emanation') {
      // just outside the circle (the walls' straight pieces stay outside what is dark), one piece per ~5 ft
      const n = Math.max(12, Math.min(48, Math.round((Math.PI * b.w) / Math.max(1, this.scaleOf(t).cell))));
      const r = hw / Math.cos(Math.PI / n);
      return Array.from({ length: n }, (_, i) => ({ x: b.cx + r * Math.cos((2 * Math.PI * i) / n), y: b.cy + r * Math.sin((2 * Math.PI * i) / n) }));
    }
    if (e.shape === 'cone') return coneLocal(e, b.w, b.h, 12).map((q) => turn(q.x, q.y));
    return [turn(-hw, -hh), turn(hw, -hh), turn(hw, hh), turn(-hw, hh)];
  }

  private terrainKeys = new Map<string, string>();

  /**
   * What spells keep in Atlas beside their areas and lights, brought up to date: a lasting area that is difficult
   * terrain has a map feature of its shape (named after it; Atlas's movement ruler counts it), following it as it
   * moves; a summoned thing has its token. Each goes when its spell ends (or, a token taken off the map by hand,
   * its spell ends).
   */
  syncMade(): void {
    let changed = false;
    for (const t of this.atlasTabs()) {
      const st = t.store.getState?.(); if (!st) continue;
      const map = this.mapOf(t);
      const feats = st.objects?.mapFeatures ?? {}, toks = st.objects?.tokens ?? {};
      for (const e of this.effects) {
        if (e.map !== map || e.id === 'preview') continue;
        // a summoned thing taken off the map: its spell is over
        // (not while a map is still loading its tokens)
        if (e.summoned && !toks[e.summoned] && Object.keys(toks).length > 0 && Date.now() - (e.started ?? 0) > 1500) { window.setTimeout(() => this.end(e.id), 0); continue; }
        if (!e.terrain || !e.lasting || e.on || e.bolt || typeof st.addMapFeatures !== 'function') continue;
        const poly = this.outline(e, t); if (!poly || poly.length < 3) continue;
        const pts = poly.map((q) => ({ x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10 }));
        const key = JSON.stringify(pts);
        if (!e.terrainId || !feats[e.terrainId]) {
          let ids: string[] = [];
          this.untracked(t, () => { ids = st.addMapFeatures?.([{ polygon: pts, name: e.name, terrain: { difficult: true } }]) ?? []; });
          if (!ids[0]) continue;
          e.terrainId = ids[0]; this.terrainKeys.set(e.id, key);
          this.settings.made.push({ map, effect: e.id, kind: 'terrain', id: ids[0] });
          changed = true;
        } else if (this.terrainKeys.get(e.id) !== key) {
          const had = this.terrainKeys.has(e.id), id = e.terrainId;
          this.terrainKeys.set(e.id, key);
          // (first seen since a reload: only moved if it isn't where it should be)
          if (had || JSON.stringify(feats[id]?.polygon ?? null) !== key) this.untracked(t, () => opsOf(st).updateMapFeature?.(id, { polygon: pts }));
        }
      }
      // their spell over (or no longer difficult terrain): taken away
      const keep: typeof this.settings.made = [];
      for (const m of this.settings.made) {
        if (m.map !== map) { keep.push(m); continue; }
        const e = this.effects.find((x) => x.id === m.effect);
        const still = !!e && (m.kind === 'terrain' ? !!e.terrain && e.terrainId === m.id : e.summoned === m.id);
        if (still) { keep.push(m); continue; }
        this.untracked(t, () => { const o = opsOf(st); if (m.kind === 'terrain') { if (feats[m.id]) o.deleteMapFeature?.(m.id); } else if (toks[m.id]) o.deleteToken?.(m.id); });
        if (e && m.kind === 'terrain' && e.terrainId === m.id) delete e.terrainId;
        this.terrainKeys.delete(m.effect);
        changed = true;
      }
      if (keep.length !== this.settings.made.length) this.settings.made = keep;
    }
    if (changed) this.saveSoon();
  }

  /** A summoned thing's token picture: a soft disc in the spell's colour with its initials, kept in the vault (made once per spell and colour). */
  private async summonImage(name: string, colour: string): Promise<string> {
    const safe = name.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'Summoned';
    const folder = 'Spell Effects/Summoned';
    const path = `${folder}/${safe} ${colour.replace('#', '')}.png`;
    if (this.app.vault.getAbstractFileByPath(path)) return path;
    const c = createEl('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d'); if (!g) return '';
    const grad = g.createRadialGradient(128, 128, 10, 128, 128, 124);
    // (a short colour, "#4a4", made long first: "#4a400" isn't a colour, and the token was never made)
    const c6 = /^#[0-9a-f]{3}$/i.test(colour) ? '#' + colour.slice(1).split('').map((x) => x + x).join('') : colour;
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, c6); grad.addColorStop(1, /^#[0-9a-f]{6}$/i.test(c6) ? c6 + '00' : 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,.62)'; g.font = '600 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(safe.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join(''), 128, 134);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png')); if (!blob) return '';
    try {
      for (const part of ['Spell Effects', folder]) if (!this.app.vault.getAbstractFileByPath(part)) await this.app.vault.createFolder(part);
      await this.app.vault.createBinary(path, await blob.arrayBuffer());
    } catch { if (!this.app.vault.getAbstractFileByPath(path)) return ''; }
    return path;
  }

  /**
   * A summoned thing (Spiritual Weapon, Flaming Sphere) put on the map: a token of its own, named after the spell,
   * with the spell's animation and light on it. It's moved like any token; ending the spell takes it away.
   */
  async summonAt(t: Tab, pending: Pending, at: Point): Promise<void> {
    const st = t.store.getState();
    const addTok = st ? opsOf(st).addToken : undefined;
    if (!addTok) { new Notice('Combat+: this Atlas can’t be given tokens by an add-on; it’s placed as an area instead.'); return; }
    const img = await this.summonImage(pending.name, pending.colour);
    if (!img) { new Notice('Combat+: couldn’t make the token’s picture.'); return; }
    const a = pending.area;
    const cells = Math.max(1, Math.min(4, Math.round((2 * (a.target ? 0 : a.size)) / square()) || 1));
    const spot = this.gridSpot(t, at, (cells * this.scaleOf(t).cell) / 2);
    const id = addTok({ kind: 'character', name: pending.name, x: spot.x, y: spot.y, imagePath: img, size: cells, showNameplate: true });
    if (!id) return;
    const plain: Pending = { ...pending }; delete plain.more;
    const fx: Effect = { id: uid(), map: this.mapOf(t), name: pending.name, shape: 'emanation', size: 0, at: { x: spot.x, y: spot.y }, token: id, on: true, lasting: true, summoned: id,
      colour: pending.colour, ...(pending.colour2 ? { colour2: pending.colour2 } : {}), ...(pending.alpha ? { alpha: pending.alpha } : {}), started: Date.now(), ...(pending.file ? { file: pending.file } : {}), ...(pending.light ? { light: { ...pending.light } } : {}), ...condsOf(plain) };
    this.settings.made.push({ map: fx.map, effect: fx.id, kind: 'token', id });
    if (pending.file) await this.ensureFile(pending.file).then(() => this.indexVault()).catch(() => undefined);
    this.cast(fx);
  }

  /** An ended effect's light goes (now, or when its map is next open). */
  private dropLight(e: Effect): void {
    const t = this.atlasTabs().find((x) => this.mapOf(x) === e.map);
    const st = t?.store.getState?.();
    if (e.wallIds?.length) {
      const have = e.wallIds.filter((id) => st?.objects?.walls?.[id]);
      const dw = st ? opsOf(st).deleteWalls : undefined;
      if (t && st && dw && have.length) this.untracked(t, () => dw(have));
      else if (!t) for (const id of e.wallIds) this.settings.orphanLights.push({ map: e.map, id, wall: true });
      this.wallKeys.delete(e.id);
    }
    const ids = e.lightIds ?? (e.lightId ? [e.lightId] : []);
    if (!ids.length) return;
    const have = ids.filter((id) => st?.objects?.lights?.[id]);
    const dl = st ? opsOf(st).deleteLight : undefined;
    if (t && st && dl && have.length) this.untracked(t, () => { for (const id of have) dl(id); });
    else if (!t) for (const id of ids) this.settings.orphanLights.push({ map: e.map, id });
    this.lightKeys.delete(e.id);
  }

  // ── casting ──
  openCast(): void {
    if (!this.atlasTab()) { new Notice('Combat+: open an Atlas map first.'); return; }
    new CastModal(this.app, this).open();
  }

  remember(key: string, r: Remembered): void { this.settings.remember[key] = r; this.saveSoon(); }

  /**
   * A spell's range round its caster, as a ring to show while placing, and how far that reaches (world units,
   * from the caster's centre: their space's edge plus the range). Null without a range (Self, or not said).
   */
  rangeRing(tab: Tab, pending: Pending, caster: { x: number; y: number; r: number; h?: number }): { ring: Effect; reach: number; far?: (q: Point) => number } | null {
    const ft = pending.range;
    if (!ft || !(ft > 0)) return null;
    const ppf = pxPerFoot(this.scaleOf(tab));
    let reach = caster.r + ft * ppf;
    // a caster up in the air (or below the floor): the height counts, so the ring on the ground is smaller
    if (caster.h) {
      const cell = this.scaleOf(tab).cell, rise = Math.abs(caster.h) / square(), r = caster.r;
      const far = (q: Point) => r + this.ruleDist(tab, Math.max(0, Math.abs(q.x - caster.x) - r), Math.max(0, Math.abs(q.y - caster.y) - r), cell, rise);
      if (far(caster) > reach + 0.5) return { reach: 0, far, ring: this.reachShape(tab, { id: 'preview-range', map: this.mapOf(tab), name: pending.name, at: { x: caster.x, y: caster.y }, colour: pending.colour, lasting: false, started: 0 }, 0.01) };
      let lo = 0, hi = reach;
      for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (far({ x: caster.x + m, y: caster.y }) <= reach + 0.5) lo = m; else hi = m; }
      return { reach, far, ring: this.reachShape(tab, { id: 'preview-range', map: this.mapOf(tab), name: pending.name, at: { x: caster.x, y: caster.y }, colour: pending.colour, lasting: false, started: 0 }, lo / ppf) };
    }
    return { reach, ring: this.reachShape(tab, { id: 'preview-range', map: this.mapOf(tab), name: pending.name, at: { x: caster.x, y: caster.y }, colour: pending.colour, lasting: false, started: 0 }, reach / ppf) };
  }

  /**
   * A spell that teleports its caster (Misty Step, Dimension Door): the caster (from the statblock, or clicked),
   * how far they can go shown round them, then a click where they go. Its animation plays where they leave and where
   * they arrive, and the token moves there (Atlas's own move: Ctrl+Z puts it back), its space on the grid.
   */
  teleportCast(tab: Tab, pending: Pending, casterToken?: string, walk = false, after?: (token: string) => void): void {
    const sbFrom = this.walkFrom;
    this.walkFrom = null;
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint' });
    const reach = pending.teleport ?? 0;
    let caster: { id: string; x: number; y: number; r: number } | null = null;
    const goes = walk ? `${pending.walk?.mode === 'fly' ? 'flies' : pending.walk?.mode === 'swim' ? 'swims' : pending.walk?.mode === 'climb' ? 'climbs' : pending.walk?.mode === 'burrow' ? 'burrows' : 'moves'}` : 'teleports';
    const say = () => { hint.textContent = `${pending.name}: ` + (caster ? `click where ${this.tokenName(tab, caster.id)} ${goes} to (up to ${Math.round(reach * 10) / 10} ${unitLabel()}${rough ? ', difficult terrain costing more' : ''})${pending.walk?.then ? `, then its ${pending.walk.count && pending.walk.count > 1 ? `${pending.walk.count} ` : ''}${pending.walk.then} attack${pending.walk.count && pending.walk.count > 1 ? 's' : ''}` : ''}` : `click the token that ${goes}`) + '   ·   Esc to stop'; };
    const toWorld = (e: PointerEvent | MouseEvent): Point | null => {
      const r = tab.canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) return null;
      const p = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      return p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null;
    };
    const ppf = pxPerFoot(this.scaleOf(tab));
    const map = this.mapOf(tab);
    // what each spot costs to move through, looked up once each while placing
    const costs = new Map<string, number>();
    let who: TerrainWho = {};
    const terrain = (p: Point): number => { const k = `${Math.round(p.x)},${Math.round(p.y)}`; let v = costs.get(k); if (v === undefined) { v = this.terrainAt(tab, p, who); costs.set(k, v); } return v; };
    let rough = walk && (this.effects.some((e) => e.map === map && !!e.terrain && e.lasting) || (this.difficultDouble && Object.values(tab.store.getState()?.objects?.mapFeatures ?? {}).some((f) => !!(f as { terrain?: { difficult?: boolean } })?.terrain?.difficult)));
    // where the token lands: within reach of where it stands (middle to middle), its space on the grid
    const landing = (p: Point, ev?: { altKey?: boolean }): Point | null => {
      if (!caster) return null;
      const max = reach * ppf;
      // (as the map counts distance: on a D&D grid a diagonal square is 5 ft, so 15 ft reaches 3 squares diagonally;
      // a creature that moves pays for difficult terrain on the way, as Atlas's movement ruler counts it: a teleport doesn't)
      const far = (q: Point) => walk ? this.moveCost(tab, caster!, q, caster!.r, terrain) : this.ruleDist(tab, q.x - caster!.x, q.y - caster!.y);
      const clamp = (q: Point): Point => this.clampRule(tab, caster!, q, max, far);
      const tok = t0();
      const cells = Math.max(1, Math.round(cellsAcross(tok?.size)));
      const cell = this.scaleOf(tab).cell;
      // (where Atlas would put it down: an odd-sized token's middle in a square's middle, an even one's on a corner, a hex's middle)
      const snap = (q: Point): Point => this.gridSpot(tab, q, (cells * cell) / 2, ev);
      let q = snap(clamp(p));
      // snapped past its reach: a spot nearer, half a square at a time
      for (let i = 1; i <= 8 && far(q) > max + 0.5; i++) {
        const d = Math.hypot(q.x - caster.x, q.y - caster.y); if (d === 0) break;
        const k = Math.max(0, d - i * cell / 2) / d;
        q = snap({ x: caster.x + (q.x - caster.x) * k, y: caster.y + (q.y - caster.y) * k });
      }
      return far(q) <= max + 0.5 ? q : { x: caster.x, y: caster.y };
    };
    const t0 = () => (caster ? tab.store.getState()?.objects?.tokens?.[caster.id] : undefined);
    const ghost = (q: Point): Effect => ({ id: 'preview', map, name: pending.name, shape: 'radius', size: (caster?.r ?? 0) / ppf, at: q, colour: pending.colour, ...(pending.colour2 ? { colour2: pending.colour2 } : {}), outline: true, lasting: false, started: 0 });
    const ring = (): Effect | null => (caster ? this.reachShape(tab, { id: 'preview-range', map, name: pending.name, at: { x: caster.x, y: caster.y }, colour: pending.colour, lasting: false, started: 0 }, reach + caster.r / ppf) : null);
    const choose = (id: string): boolean => {
      const at = this.tokenOf(tab, id); if (!at) return false;
      caster = { id, x: at.x, y: at.y, r: at.r };
      if (this.placing) this.placing.by = id;
      // (what terrain costs this creature: it flies, or ignores it)
      if (walk) { who = this.terrainWho(tab, id, sbFrom, pending.walk); costs.clear(); if (who.free || (who.fly && !this.effects.some((e) => e.map === map && !!e.terrain && e.lasting && e.terrainAir))) rough = false; }
      if (this.placing) this.placing.range = ring();
      say(); this.wake();
      return true;
    };
    const move = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      const q = landing(p, e);
      this.placing.preview = q ? ghost(q) : null;
      // (how far it is, as the map counts it, said as the pointer moves)
      if (q && caster && !walk) { const d = this.ruleDist(tab, q.x - caster.x, q.y - caster.y) / pxPerFoot(this.scaleOf(tab)); hint.textContent = `${pending.name}: click where ${this.tokenName(tab, caster.id)} teleports to · ${Math.round(d)} of ${Math.round(reach)} ${unitLabel()}${(pending.more?.along ?? 0) > 0 ? ` · then who comes along` : ''}   ·   right-click or Esc to stop`; }
    };
    const down = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.button === 2) { this.placing.stop(); return; }
      if (e.button !== 0) return;
      if (!caster) { const tok = this.tokenAt(tab, p); if (tok) choose(tok.id); return; }
      const q = landing(p, e); const from = { x: caster.x, y: caster.y }; const id = caster.id;
      this.placing.stop();
      if (!q) return;
      if (!walk) {
        this.teleportTo(tab, pending, id, from, q);
        // (Dimension Door: one willing creature beside them comes too, put beside where they land)
        const along = pending.more?.along ?? 0;
        if (along > 0) { window.setTimeout(() => this.bringAlong(tab, pending, id, from, q, along, () => { if (after) after(id); }), 60); return; }
      } else {
        // moved (Atlas's own move: Ctrl+Z puts it back)
        const st = tab.store.getState();
        if (Math.hypot(q.x - from.x, q.y - from.y) >= 1 && typeof st.moveToken === 'function') st.moveToken(id, q.x, q.y);
      }
      // then the rest of the ability from where it is now, or its attack from its statblock, at whoever's clicked
      if (after) { window.setTimeout(() => after(id), 60); return; }
      const then = pending.walk?.then;
      if (!then) return;
      // ("its Drill or Wrecking Ball attack": the first of them it has a button for)
      const linker = sbFrom ? this.linkers.get(sbFrom.ownerDocument) : undefined;
      const link = sbFrom && linker ? then.split(/\s+or\s+/i).map((n) => linker.linkNamed(sbFrom, n)).find(Boolean) ?? null : null;
      // ("makes two Tusk attacks": each in turn, as a Multiattack's are)
      const n = pending.walk?.count ?? 1;
      const go = link && n > 1 ? { ...link, multi: Array.from({ length: n }, () => ({ name: link.name, text: link.ability ?? '' })) } : link;
      if (go && sbFrom) window.setTimeout(() => { void this.castFromStatblock(go, { shift: false, statblock: sbFrom }); }, 60);
      else new Notice(`Combat+: now its ${then} attack.`);
    };
    const swallow = (e: Event) => { const pe = e as PointerEvent; if (toWorld(pe)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); this.placing?.stop(); } };
    const opts = { capture: true } as AddEventListenerOptions;
    doc.addEventListener('pointermove', move, opts);
    doc.addEventListener('pointerdown', down, opts);
    doc.addEventListener('pointerup', swallow, opts);
    doc.addEventListener('click', swallow, opts);
    doc.addEventListener('contextmenu', swallow, opts);
    doc.addEventListener('keydown', key, opts);
    const stop = () => {
      for (const [ev, fn] of [['pointermove', move], ['pointerdown', down], ['pointerup', swallow], ['click', swallow], ['contextmenu', swallow], ['keydown', key]] as const) doc.removeEventListener(ev, fn as EventListener, opts);
      hint.remove();
      if (this.placing?.tab === tab) this.placing = null;
    };
    this.placing = { tab, pending, caster: null, preview: null, stop: () => { stop(); this.bars(); this.wake(); }, hint, range: null };
    // the caster: the statblock's creature, or the one token selected
    const sel = (tab.store.getState()?.selectedIds ?? []).filter((id: string) => tab.store.getState()?.objects?.tokens?.[id]);
    if (!(casterToken && choose(casterToken)) && !(sel.length === 1 && choose(sel[0]))) say();
    this.wake();
  }

  /**
   * A spell's riders, read once: `main` it has a cast of its own (an area, targets, a wall); `thingAfter` its thing
   * is put down after it (an area shaped from its caster: a line, a cone, an emanation), not where it's aimed.
   */
  ridersOf(p: Pending): { main: boolean; hasArea: boolean; teleport: boolean; thingAfter: boolean; creatures: boolean; any: boolean } {
    const a = p.area;
    const hasArea = !a.target && !a.self && a.shape !== 'wall' && (a.size ?? 0) > 0;
    // (a summoning read as cast "at a point/creature" with nothing to do there, no roll, conditions or push: no
    // target to click first, straight to its creatures)
    // (a save that's the summoned creature's own, Summon Greater Demon's to break free, isn't one)
    const idleTarget = !!a.target && !!p.more?.summons && !p.roll?.damage.length && !p.conditions?.length && !p.more?.push && !p.more?.chain;
    const main = hasArea || (!!a.target && !idleTarget) || a.shape === 'wall';
    const teleport = (p.teleport ?? 0) > 0;
    const thingAfter = !!p.more?.summon && (!main || a.shape === 'wall' || (hasArea && a.from === 'caster'));
    const creatures = !!p.more?.summons;
    return { main, hasArea, teleport, thingAfter, creatures, any: (main && teleport) || thingAfter || creatures };
  }

  /**
   * After the main cast (`at`: where it landed), its riders in turn: the caster teleports, then its thing appears,
   * then the creatures it summons. Esc on any one ends those after it too.
   */
  riders(tab: Tab, pending: Pending, casterId: string | undefined, at?: Point): void {
    const r = this.ridersOf(pending);
    const rest: Pending = { ...pending, area: { shape: 'radius', size: square() / 2, from: 'point', lasting: true }, teleport: undefined };
    const summons = (by: string | undefined, near?: Point) => { if (r.creatures) window.setTimeout(() => this.summonPlace(tab, { ...rest, more: { summons: pending.more!.summons! } }, by, near), 60); };
    const things = (by: string | undefined, near?: Point) => {
      if (!r.thingAfter) { summons(by, near); return; }
      window.setTimeout(() => this.summonPlace(tab, { ...rest, more: { summon: true } }, by, near, (p) => summons(by, p)), 60);
    };
    if (r.teleport) { window.setTimeout(() => this.teleportCast(tab, { ...rest, more: pending.more?.along ? { along: pending.more.along, ...(pending.more.alongWithin ? { alongWithin: pending.more.alongWithin } : {}) } : undefined, teleport: pending.teleport }, casterId, false, (id) => things(id)), 60); return; }
    things(casterId, at);
  }

  /**
   * After a cast, what it puts on the map: the spell's own thing after a line (click where), or creatures from Atlas's
   * token library (the DM picks each from those that match, then clicks where it appears).
   */
  summonPlace(tab: Tab, pending: Pending, casterId: string | undefined, near?: Point, done?: (at: Point) => void): void {
    const sm = pending.more?.summons;
    if (!sm) {
      const cells = Math.max(1, Math.round((2 * Math.max(pending.area.size, square() / 2)) / square()));
      this.pickSpot(tab, pending, 'click where it appears', cells, casterId, (p) => { void this.summonAt(tab, pending, p); done?.(p); }, near);
      return;
    }
    // what's chosen in the first window (slot level, option, how many, Pact of the Chain) holds for the rest
    const plan: SummonChoice = { slot: sm.level ?? 0, option: 0, pact: undefined };
    const total = () => plan.count ?? summonPlan(sm, plan.slot, plan.option).count;
    const next = (i: number): void => {
      if (i >= total()) return;
      new SummonPicker(this.app, this, tab, pending.name, sm, plan, i, casterId, (pick) => {
        if (!pick) return;
        const cells = Math.max(1, Math.round(cellsAcross(pick.size)));
        this.pickSpot(tab, pending, `click where ${pick.name} appears`, cells, casterId, (p) => { this.summonCreature(tab, pending, pick, p, casterId); window.setTimeout(() => next(i + 1), 60); });
      }).open();
    };
    next(0);
  }

  /**
   * A statblock note's fields: its properties, and those in its ```statblock block (a note with its statblock inline
   * keeps its type, stats and the rest there), as read last by loadStatblocks; else its properties alone.
   */
  statblockFields(path: string | undefined): Record<string, unknown> {
    if (!path) return {};
    const fm: Record<string, unknown> = this.app.metadataCache.getCache(path)?.frontmatter ?? {};
    const read = this.sbFields.get(path);
    return read ? { ...fm, ...read.f } : fm;
  }
  private sbFields = new Map<string, { mtime: number; f: Record<string, unknown> }>();
  /** Reads these statblock notes' ```statblock blocks (each again only once changed). */
  async loadStatblocks(paths: (string | undefined)[]): Promise<void> {
    for (const path of new Set(paths)) {
      if (!path) continue;
      const f = this.app.vault.getAbstractFileByPath(path); if (!(f instanceof TFile)) continue;
      const was = this.sbFields.get(path);
      const mt = f.stat?.mtime ?? 0;
      if (was && mt && was.mtime === mt) continue;
      let text = ''; try { text = await this.app.vault.cachedRead(f); } catch { continue; }
      let fence: Record<string, unknown> = {};
      const m = /```statblock[^\n]*\n([\s\S]*?)```/.exec(text);
      if (m) { try { const y: unknown = parseYaml(m[1]); if (y && typeof y === 'object') fence = y as Record<string, unknown>; } catch { /* not YAML */ } }
      this.sbFields.set(path, { mtime: mt, f: fence });
    }
  }

  /** The library's tokens a summoning can bring: those it names, or those that match (from their statblocks). */
  summonable(t: Tab, sm: Summons, slot: number, extra: string[] = [], option = 0): { asset: LibToken; cr: number | null; named?: boolean }[] {
    const svc = call<{ loadedTokenAssets?: () => LibToken[] }>(t.view.serviceManager, 'getAssetService');
    let lib: LibToken[] = [];
    try { lib = typeof svc?.loadedTokenAssets === 'function' ? svc.loadedTokenAssets() ?? [] : []; } catch { lib = []; }
    const fmOf = (a: LibToken): Record<string, unknown> => this.statblockFields(a.statblockPath);
    const low = (x: unknown) => String(x ?? '').trim().toLowerCase();
    const out: { asset: LibToken; cr: number | null; named?: boolean }[] = [];
    const max = summonPlan(sm, slot, option).cr ?? Infinity;
    const names = [...(sm.names ?? []), ...extra].map(low).filter(Boolean);
    // (named ones only, unless it also takes any of a type or challenge rating: "or another Beast that has a
    // Challenge Rating of 0")
    const byFilter = !sm.names || sm.type !== undefined || sm.tag !== undefined || sm.cr !== undefined;
    for (const a of lib) {
      if (!a || typeof a.imagePath !== 'string' || a.playerCharacter) continue;
      // (Pathfinder 2e: its level, not a challenge rating)
      const fm = fmOf(a), cr = sm.pf ? levelOfFm(fm) : crOf(fm);
      if (names.includes(low(a.name)) || names.includes(low(fm['name']))) { out.push({ asset: a, cr, named: true }); continue; }
      if (!byFilter) continue;
      // (its type, subtype and tags as the statblock and the library give them: "fiend (demon)", tags: [demon])
      const said = [fm['type'], fm['subtype'], fm['creature_type'], fm['creatureType'], fm['race'], fm['tags'], fm['traits'], a.tags].flat(2).map(low).join(' ');
      // (any of several: "plant|fungus")
      const word = (w: string) => w.split('|').some((x) => new RegExp(String.raw`\b${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\b`, 'i').test(said));
      if (sm.type && !word(sm.type)) continue;
      if (sm.tag && !word(sm.tag)) continue;
      if (Number.isFinite(max) && (cr === null || cr > max + 1e-9)) continue;
      out.push({ asset: a, cr });
    }
    // (those it names first, as it lists them; then the highest challenge rating)
    return out.sort((x, y) => Number(!!y.named) - Number(!!x.named) || (y.cr ?? -1) - (x.cr ?? -1) || x.asset.name.localeCompare(y.asset.name));
  }

  /** A library creature put on the map as Atlas puts one: its picture, size, statblock and its collection resources. */
  private summonCreature(t: Tab, pending: Pending, a: LibToken, at: Point, casterId?: string): void {
    const st = t.store.getState();
    const add = st ? opsOf(st).addToken : undefined;
    if (!add) { new Notice('Combat+: this Atlas can’t be given tokens by an add-on.'); return; }
    const fm = this.statblockFields(a.statblockPath);
    const resources: Record<string, { current: number; max: number }> = {};
    const defs = this.collectionValue(t, 'resources');
    if (Array.isArray(defs)) for (const d of defs as { key?: string; field?: string; direction?: string }[]) {
      if (!d || typeof d.key !== 'string' || typeof d.field !== 'string') continue;
      const v = resourceValue(fieldAt(fm, d.field), d.direction === 'fills');
      if (v) resources[d.key] = v;
    }
    const id = add({ kind: 'character', name: a.name, x: at.x, y: at.y, imagePath: a.imagePath, assetId: a.id, ...(a.size ? { size: a.size } : {}), ...(a.showRing !== undefined ? { showRing: a.showRing } : {}), ...(a.statblockPath ? { statblockPath: a.statblockPath } : {}), ...(Object.keys(resources).length ? { resources } : {}) });
    if (!id) { new Notice(`Combat+: couldn’t add ${a.name}.`); return; }
    const init = pending.more?.summons?.init;
    if (init) this.safely('adding to initiative', () => this.joinInitiative(t, id, init, casterId, fm));
    // the spell's animation where it appears
    const ppf = pxPerFoot(this.scaleOf(t));
    const r = (Math.max(1, cellsAcross(a.size)) * this.scaleOf(t).cell) / 2;
    this.cast({ id: uid(), map: this.mapOf(t), name: pending.name, shape: 'radius', size: r / ppf, at: { x: at.x, y: at.y }, colour: pending.colour, ...(pending.colour2 ? { colour2: pending.colour2 } : {}), ...(pending.alpha ? { alpha: pending.alpha } : {}), ...(pending.look ? { look: pending.look } : {}), lasting: false, started: Date.now() });
  }

  /**
   * A summoned creature into Atlas's initiative: right after its caster, on their count (or at the end when the caster
   * isn't in it), or rolling its own with its statblock's initiative bonus (else its Dexterity modifier).
   */
  private joinInitiative(t: Tab, id: string, how: 'after' | 'own', casterId: string | undefined, fm: Record<string, unknown>): void {
    type S = Record<string, unknown> & { objects?: { tokens?: Record<string, { name?: string; imagePath?: string; statblockPath?: string }> }; initiative?: { entries?: { id: string; tokenId?: string; partyMemberId?: string; name?: string; initiative?: number; tieBreak?: number; initiativeModifier?: number; modifierByHand?: boolean; rolledModifier?: number }[] } };
    const st = t.store.getState() as unknown as S;
    const add = st['addToInitiative'] as ((e: Record<string, unknown>) => string) | undefined;
    if (typeof add !== 'function') { new Notice('Combat+: this Atlas can’t be given initiative entries by an add-on.'); return; }
    const tok = st.objects?.tokens?.[id];
    const eid = add({ tokenId: id, name: tok?.name ?? 'Summoned', initiative: 0, awaitingInitiative: true, initiativeModifier: 0, ...(tok?.imagePath ? { imagePath: tok.imagePath } : {}), isNPC: true, ...(tok?.statblockPath ? { statblockPath: tok.statblockPath } : {}) });
    const s2 = t.store.getState() as unknown as S;
    if (how === 'own') {
      const roll = s2['rollEntryInitiative'] as ((id: string, roll?: string, mod?: number | null) => void) | undefined;
      const bonus = Number(fm['initiative'] ?? fm['init']);
      const stats = Array.isArray(fm['stats']) ? fm['stats'] as unknown[] : null;
      const dex = Number(stats ? stats[1] : fm['dex'] ?? fm['DEX']);
      const mod = Number.isFinite(bonus) && fm['initiative'] !== undefined ? bonus : Number.isFinite(dex) ? Math.floor((dex - 10) / 2) : null;
      if (typeof roll === 'function' && eid) roll(eid, undefined, mod);
    } else {
      const entries = s2.initiative?.entries ?? [];
      // the caster's entry: by its token; a player in the party list has none, so by the library token it was placed
      // from, else by name
      const ctok: { name?: string; assetId?: string } | undefined = casterId ? s2.objects?.tokens?.[casterId] : undefined;
      const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
      const isCaster = (e: { tokenId?: string; partyMemberId?: string; name?: string }) => (!!casterId && e.tokenId === casterId) || (!e.tokenId && !!e.partyMemberId && (e.partyMemberId === ctok?.assetId || same(e.name, ctok?.name)));
      const ci = casterId ? entries.findIndex((e) => e.tokenId === casterId) : -1;
      const caster = ci >= 0 ? entries[ci] : entries.find(isCaster);
      const up = s2['updateInitiativeEntry'] as ((id: string, ch: Record<string, unknown>) => void) | undefined;
      if (caster && eid && typeof up === 'function') {
        up(eid, { initiative: caster.initiative ?? 0 });
        // (on its caster's count, just below its caster's tie-break (Atlas 0.23's Act Now), so a later sort keeps it
        // right after them; set after its number, which would clear it)
        const own = caster.modifierByHand || (caster.initiativeModifier ?? 0) !== 0 ? caster.initiativeModifier : undefined;
        const tb = caster.tieBreak ?? own ?? caster.rolledModifier ?? 0;
        up(eid, { tieBreak: tb - 0.001 });
        // right after its caster (the order follows the numbers; ties as Atlas left them, then put after them)
        const s3 = t.store.getState() as unknown as S;
        const list = s3.initiative?.entries ?? [];
        const from = list.findIndex((e) => e.id === eid), at = list.findIndex((e) => e.id === caster.id);
        const re = s3['reorderInitiative'] as ((a: number, b: number) => void) | undefined;
        if (from >= 0 && at >= 0 && from !== at + 1 && typeof re === 'function') re(from, from > at ? at + 1 : at);
        // (on the caster's own number, whatever else changed it on the way)
        const mine = ((t.store.getState() as unknown as S).initiative?.entries ?? []).find((e) => e.id === eid);
        if (mine && mine.initiative !== caster.initiative) { up(eid, { initiative: caster.initiative ?? 0 }); up(eid, { tieBreak: tb - 0.001 }); }
      }
    }
    ((t.store.getState() as unknown as S)['setInitiativeTrackerOpen'] as ((o: boolean) => void) | undefined)?.(true);
  }

  /**
   * Click a spot on the map (its ring of the spell's range round a known caster, the spot kept within it), a ghost of
   * the token's space under the pointer, snapped as Atlas puts a token of that size down. Right-click or Esc: none.
   */
  private pickSpot(tab: Tab, pending: Pending, what: string, cells: number, casterId: string | undefined, done: (p: Point) => void, near?: Point): void {
    this.placing?.stop();
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint' });
    hint.textContent = `${pending.name}: ${what} (right-click or Esc: none)`;
    const sc = this.scaleOf(tab), ppf = pxPerFoot(sc), half = (cells * sc.cell) / 2, map = this.mapOf(tab);
    const rc = casterId ? this.tokenOf(tab, casterId) : null;
    const reach = rc && !near ? this.rangeRing(tab, pending, rc) : null;
    const toWorld = (e: PointerEvent | MouseEvent): Point | null => {
      const r = tab.canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) return null;
      const p = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      return p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null;
    };
    const spot = (p: Point, e?: { altKey?: boolean }): Point => {
      const q = reach && rc ? (reach.far && reach.reach === 0 ? { x: rc.x, y: rc.y } : this.clampRule(tab, rc, p, reach.reach, reach.far)) : p;
      return this.gridSpot(tab, q, half, e);
    };
    const ghost = (q: Point): Effect => ({ id: 'preview', map, name: pending.name, shape: 'radius', size: half / ppf, at: q, colour: pending.colour, outline: true, lasting: false, started: 0 });
    const move = (e: PointerEvent) => { const p = toWorld(e); if (p && this.placing) this.placing.preview = ghost(spot(p, e)); };
    const down = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.button === 2) { this.placing.stop(); return; }
      if (e.button !== 0) return;
      const q = spot(p, e);
      this.placing.stop();
      done(q);
    };
    const swallow = (e: Event) => { if (toWorld(e as PointerEvent)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); this.placing?.stop(); } };
    const opts = { capture: true } as AddEventListenerOptions;
    const evs = [['pointermove', move], ['pointerdown', down], ['pointerup', swallow], ['click', swallow], ['contextmenu', swallow], ['keydown', key]] as const;
    for (const [ev, fn] of evs) doc.addEventListener(ev, fn as EventListener, opts);
    const stop = () => {
      for (const [ev, fn] of evs) doc.removeEventListener(ev, fn as EventListener, opts);
      hint.remove();
      if (this.placing?.tab === tab) this.placing = null;
    };
    this.placing = { tab, pending, caster: null, preview: near ? ghost(this.gridSpot(tab, near, half)) : null, stop: () => { stop(); this.bars(); this.wake(); }, hint, range: reach?.ring ?? null, ...(casterId ? { by: casterId } : {}) };
    this.wake();
  }

  /**
   * Creatures that teleport with the caster (Dimension Door's one willing creature): clicked, each within 5 feet of
   * where the caster stood, then put in the free space beside where they arrived nearest its own side of them. Enter,
   * Esc or right-click: no more.
   */
  private bringAlong(tab: Tab, pending: Pending, casterId: string, from: Point, to: Point, n: number, done: () => void): void {
    this.placing?.stop();
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint' });
    const sc = this.scaleOf(tab), ppf = pxPerFoot(sc), map = this.mapOf(tab);
    let left = n;
    const say = () => { hint.textContent = `${pending.name}: click ${n > 1 ? `up to ${left} more creature${left === 1 ? '' : 's'}` : 'a creature'} that was within ${pending.more?.alongWithin ?? square()} ${unitLabel()} of ${this.tokenName(tab, casterId)} to bring along   ·   Enter or Esc: none${n > 1 ? ' more' : ''}`; };
    const toWorld = (e: PointerEvent | MouseEvent): Point | null => {
      const r = tab.canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) return null;
      const p = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      return p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null;
    };
    const near = (id: string): boolean => {
      const k = this.tokenOf(tab, id); const c = this.tokenOf(tab, casterId); if (!k || !c) return false;
      // (as if the caster still stood where they left: their space's edge to its)
      const gap = this.ruleDist(tab, Math.max(0, Math.abs(k.x - from.x) - k.r - c.r), Math.max(0, Math.abs(k.y - from.y) - k.r - c.r)) / ppf;
      return gap <= (pending.more?.alongWithin ?? square()) + 0.5;
    };
    const spotFor = (id: string): Point | null => {
      const k = this.tokenOf(tab, id); const c = this.tokenOf(tab, casterId); if (!k || !c) return null;
      const toks = tab.store.getState()?.objects?.tokens ?? {};
      const free = (q: Point) => !Object.keys(toks).some((o) => { if (o === id) return false; const t = this.tokenOf(tab, o); return !!t && Math.abs(t.x - q.x) < t.r + k.r - 1 && Math.abs(t.y - q.y) < t.r + k.r - 1; });
      const step = sc.cell, want = Math.atan2(k.y - from.y, k.x - from.x);
      const ring: Point[] = [];
      const reach = c.r + k.r;
      for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) {
        const q = this.gridSpot(tab, { x: to.x + dx * step / 2, y: to.y + dy * step / 2 }, k.r);
        const gap = Math.max(Math.abs(q.x - to.x), Math.abs(q.y - to.y)) - reach;
        if (gap < -1 || gap > step + 1) continue;
        if (!ring.some((r) => Math.hypot(r.x - q.x, r.y - q.y) < 1)) ring.push(q);
      }
      const ang = (q: Point) => { const a = Math.abs(Math.atan2(q.y - to.y, q.x - to.x) - want); return Math.min(a, 2 * Math.PI - a); };
      return ring.filter(free).sort((a, b) => ang(a) - ang(b))[0] ?? null;
    };
    const finish = () => { this.placing?.stop(); window.setTimeout(done, 60); };
    const down = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.button === 2) { finish(); return; }
      if (e.button !== 0) return;
      const tok = this.tokenAt(tab, p);
      if (!tok || tok.id === casterId) return;
      if (!near(tok.id)) { new Notice(`Combat+: ${this.tokenName(tab, tok.id)} wasn’t within ${pending.more?.alongWithin ?? square()} ${unitLabel()} of ${this.tokenName(tab, casterId)}.`); return; }
      const q = spotFor(tok.id);
      if (!q) { new Notice(`Combat+: no free space beside ${this.tokenName(tab, casterId)} for ${this.tokenName(tab, tok.id)}.`); return; }
      this.teleportTo(tab, pending, tok.id, { x: tok.x, y: tok.y }, q);
      if (--left <= 0) { finish(); return; }
      say();
    };
    const move = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      const tok = this.tokenAt(tab, p);
      this.placing.preview = tok && tok.id !== casterId && near(tok.id) ? { id: 'preview', map, name: pending.name, shape: 'radius', size: tok.r / ppf, at: { x: tok.x, y: tok.y }, colour: pending.colour, outline: true, lasting: false, started: 0 } : null;
    };
    const swallow = (e: Event) => { if (toWorld(e as PointerEvent)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); finish(); } };
    const opts = { capture: true } as AddEventListenerOptions;
    const evs = [['pointermove', move], ['pointerdown', down], ['pointerup', swallow], ['click', swallow], ['contextmenu', swallow], ['keydown', key]] as const;
    for (const [ev, fn] of evs) doc.addEventListener(ev, fn as EventListener, opts);
    say();
    this.placing = { tab, pending, caster: null, preview: null, hint, by: casterId, stop: () => { for (const [ev, fn] of evs) doc.removeEventListener(ev, fn as EventListener, opts); hint.remove(); if (this.placing?.tab === tab) this.placing = null; this.bars(); this.wake(); } };
    this.wake();
  }

  /** The teleport itself: its animation where they leave and where they arrive, and the token moved there. */
  teleportTo(tab: Tab, pending: Pending, id: string, from: Point, to: Point): void {
    const at = this.tokenOf(tab, id); const st = tab.store.getState();
    if (!at || typeof st.moveToken !== 'function') { new Notice('Combat+: couldn’t move that token.'); return; }
    const ppf = pxPerFoot(this.scaleOf(tab));
    const map = this.mapOf(tab);
    const puff = (p: Point): Effect => ({ id: uid(), map, name: pending.name, shape: 'radius', size: at.r / ppf, at: { x: p.x, y: p.y }, colour: pending.colour, ...(pending.colour2 ? { colour2: pending.colour2 } : {}), ...(pending.alpha ? { alpha: pending.alpha } : {}), ...(pending.file ? { file: pending.file } : {}), bolt: true, lasting: false, started: Date.now() });
    this.cast(puff(from));
    if (Math.hypot(to.x - from.x, to.y - from.y) < 1) return;
    st.moveToken(id, to.x, to.y);
    this.cast(puff(to));
  }

  /** Click the caster / aim / click the spot on the Atlas map, then it plays. */
  place(pending: Pending, casterToken?: string): void {
    const tab = this.atlasTab();
    if (!tab) { new Notice('Combat+: open an Atlas map first.'); return; }
    this.placing?.stop();
    this.last = pending;
    // the spells cast last, newest first (the same spell once)
    if (!pending.plain) this.settings.recent = [pending, ...this.settings.recent.filter((r) => r.name !== pending.name || r.key !== pending.key)].slice(0, RECENT);
    this.saveSoon();
    // riders: what a spell does after its main cast (its area, its targets, its wall), in this order: the caster
    // teleports (click where, within the distance set in the spell), then its thing appears (click where), then the
    // creatures it summons (the DM picks each, then clicks where). Any of them goes with any shape. With no main
    // cast at all (Misty Step; a summoning with no area) the riders are all there is.
    const r = this.ridersOf(pending);
    if (!r.main && (r.teleport || r.creatures || r.thingAfter)) { this.riders(tab, pending, casterToken); return; }
    // a creature's ability that moves it: how far (its Speed's part, or so many feet), then where to; then its attack,
    // or the rest of the ability (its area, its save) from where it lands; or the rest first, then the move
    if (pending.walk) {
      const reach = pending.walk.size ?? (pending.walk.of ?? 1) * this.speedOf(tab, casterToken, pending.walk.mode);
      const move: Pending = { ...pending, teleport: reach };
      const rest: Pending | null = pending.key.endsWith(':move') ? null : { ...pending, walk: undefined };
      if (!rest || pending.walk.first) { this.teleportCast(tab, move, casterToken, true, rest ? (id) => this.place(rest, id) : undefined); return; }
      const from = this.walkFrom;
      this.walkNext = { tab, pending: move, token: casterToken, statblock: from };
      this.walkFrom = null;
      this.place(rest, casterToken);
      this.wake();
      return;
    }
    // (Atlas's own tool draws one area and can't say who cast it: not with riders, several areas, or a thing)
    const thing = !!pending.more?.summon && !pending.area.self && pending.area.target !== 'bolt' && !r.thingAfter;
    if (pending.atlas?.tool && pending.atlas.draw !== 'animation' && this.areasOn(tab) && toolShapeOf(pending.area) && !r.any && !thing && (pending.more?.count ?? 1) <= 1 && !pending.more?.steps?.length) { this.placeWithAtlas(tab, pending); return; }
    if (pending.area.shape === 'wall') { this.drawWall(tab, pending, casterToken, r.any ? (at) => this.riders(tab, pending, casterToken, at) : undefined); return; }
    const summon = thing;
    if (pending.area.target && !summon) { this.castAt(tab, pending, casterToken, 0, r.any ? (by, at) => this.riders(tab, pending, by ?? casterToken, at) : undefined); return; }
    // (a summoned thing: put at a point, whatever its area)
    const a: Area = summon ? { shape: 'radius', size: pending.area.target ? square() / 2 : Math.max(pending.area.size, square() / 2), from: 'point', lasting: true } : pending.area;
    // several areas (Meteor Swarm's four), placed one after another
    const many = !summon && a.from === 'point' && (pending.more?.count ?? 1) > 1 ? Math.min(12, pending.more?.count ?? 1) : 1;
    let placed = 0;
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint' });
    const needsCaster = a.from === 'caster';
    const aims = a.shape === 'cone' || a.shape === 'line' || (a.shape === 'cube' && a.from === 'caster');
    const say = () => { hint.textContent = `${pending.name}: ` + (needsCaster && !this.placing?.caster ? `first click the caster’s token (it starts from them${aims ? '; then aim' : ''})` : aims ? 'aim and click' + (a.shape === 'cone' && (this.tokenOf(tab, this.placing?.caster?.token ?? casterToken ?? '')?.h ?? 0) > 0 ? ' (they’re up in the air: point at the ground to breathe down at it, right under them for straight down; hold Shift to aim level)' : '') : reach ? `click where it goes (within its ${pending.range} ${unitLabel()} range, shown round the caster)` : 'click where it goes') + (many > 1 ? `   ·   ${placed + 1} of ${many}` : '') + '   ·   Esc to stop'; };
    const toWorld = (e: PointerEvent | MouseEvent): Point | null => {
      const r = tab.canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) return null;
      const p = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      return p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null;
    };
    let alt = false, level = false, lastDir = 0;
    // a spell cast at a point, by a known caster (a statblock's creature): its range shows round them, and the
    // area can't go beyond it
    const rc = casterToken && !needsCaster ? this.tokenOf(tab, casterToken) : null;
    const reach = rc ? this.rangeRing(tab, pending, rc) : null;
    const inRange = (p: Point): Point => reach && rc ? (reach.far && reach.reach === 0 ? { x: rc.x, y: rc.y } : this.clampRule(tab, rc, p, reach.reach, reach.far)) : p;
    // a cone shown (and cast) as Atlas will draw it
    const effectAt = (q: Point, id: string): Effect | null => { const fx = shapeAt(q, id); if (fx) this.fitCone(fx, tab); return fx; };
    const shapeAt = (q: Point, id: string): Effect | null => {
      const map = this.mapOf(tab); const sc = this.scaleOf(tab);
      const p = aims || needsCaster ? q : inRange(q);
      const base = { id, map, ...(casterToken ? { rollBy: casterToken } : {}), name: pending.name, shape: a.shape, size: a.size, ...this.gridArea(tab, a), ...(a.width ? { width: a.width } : {}), ...(a.shape === 'cone' ? { angle: a.angle ?? this.coneAngle(), ...(this.coneRound() ? { coneRound: true } : {}) } : {}), ...(a.sticks && !a.lasting ? { sticks: true, ...(pending.stickFile ? { stickFile: pending.stickFile } : {}) } : {}), colour: pending.colour, ...(pending.colour2 ? { colour2: pending.colour2 } : {}), ...(pending.alpha ? { alpha: pending.alpha } : {}), lasting: a.lasting, started: Date.now(), ...(pending.file ? { file: pending.file } : {}), ...(pending.light && id !== 'preview' ? { light: { ...pending.light } } : {}), ...condsOf(pending) };
      const c = this.placing?.caster;
      if (needsCaster && !c) {
        // before the caster is chosen: show the area on whatever is under the pointer
        const tok = this.tokenAt(tab, p);
        return { ...base, at: tok ? { x: tok.x, y: tok.y } : p, ...(aims ? { dir: 0 } : {}) };
      }
      // a cone from a caster up in the air: breathed down at the spot pointed to (straight down right under them);
      // Shift aims it level
      const up = a.shape === 'cone' && c?.token && !level ? this.tokenOf(tab, c.token)?.h ?? 0 : 0;
      if (aims && c && up > 0) {
        const away = Math.hypot(p.x - c.x, p.y - c.y) / pxPerFoot(sc), below = away < square() / 2;
        if (!below) lastDir = dirTo(c, p);
        const file = pending.file ? burstFor(pending.file, this.files)?.path : undefined;
        if (file && id !== 'preview') void this.ensureFile(file).catch(() => undefined);
        const { file: _cone, ...plain } = base; void _cone;
        return { ...plain, ...(file ? { file } : {}), at: { x: c.x, y: c.y }, dir: lastDir, tilt: below ? Math.PI / 2 : Math.atan2(up, away), rise: up, ...(c.token ? { caster: c.token } : {}), ...(c.token && pending.attach ? { token: c.token } : {}) };
      }
      if (aims && c) {
        const fx: Effect = { ...base, at: { x: c.x, y: c.y }, dir: dirTo(c, p), ...(c.token ? { caster: c.token } : {}), ...(c.token && (pending.attach || a.shape === 'cube') ? { token: c.token } : {}) };
        this.pfConeSeat(tab, fx, p, alt);
        return fx;
      }
      if (needsCaster && c) return { ...base, at: { x: c.x, y: c.y }, ...(c.token ? { token: c.token, caster: c.token } : {}) };
      void sc;
      const at = a.shape === 'radius' || a.shape === 'cube' ? inRange(this.snapPoint(tab, p, { altKey: alt }, this.acrossOf(a.shape, a.size))) : p;
      return { ...base, at };
    };
    let lastAt: Point | null = null, keyShift = false;
    const move = (e: PointerEvent) => {
      alt = e.altKey; level = e.shiftKey || keyShift;
      const p = toWorld(e); if (!p || !this.placing) return;
      lastAt = p;
      this.placing.preview = effectAt(p, 'preview');
    };
    const down = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.button === 2) { this.placing.stop(); return; }
      if (e.button !== 0) return;
      alt = e.altKey; level = e.shiftKey || keyShift;
      if (needsCaster && !this.placing.caster) {
        const tok = this.tokenAt(tab, p);
        const q = tok ? p : this.snapPoint(tab, p, e);                 // a spot on empty ground lands on a grid corner
        this.placing.caster = tok ? { x: tok.x, y: tok.y, token: tok.id, r: tok.r } : { x: q.x, y: q.y, r: 0 };
        if (aims) { say(); this.placing.preview = effectAt(p, 'preview'); return; }
      }
      const fx = effectAt(p, uid());
      // several of them (Meteor Swarm's four): placed one after another
      if (fx && many > 1 && ++placed < many) { this.cast(fx); say(); return; }
      const casterNow = this.placing.caster;
      this.placing.stop();
      if (fx && summon) { void this.summonAt(tab, pending, fx.at); if (r.teleport || r.creatures) this.riders(tab, { ...pending, more: { ...pending.more, summon: undefined } }, casterNow?.token ?? casterToken, fx.at); }
      else if (fx) { this.cast(fx); if (r.any) this.riders(tab, pending, casterNow?.token ?? casterToken, fx.at); }
    };
    const swallow = (e: Event) => { const pe = e as PointerEvent; if (toWorld(pe)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); this.placing?.stop(); } };
    // Shift (aim a flyer's cone level): as soon as it's pressed or let go, whichever window has the keys, the aim
    // shown again where the pointer is
    const shift = (e: KeyboardEvent) => {
      if (e.key !== 'Shift') return;
      const now = e.type === 'keydown';
      keyShift = now;
      if (now === level) return;
      level = now;
      if (lastAt && this.placing?.caster) { this.placing.preview = effectAt(lastAt, 'preview'); this.wake(); }
    };
    const unshift = () => { keyShift = false; if (level) { level = false; if (lastAt && this.placing?.caster) { this.placing.preview = effectAt(lastAt, 'preview'); this.wake(); } } };
    const keyDocs = [...new Set([doc, typeof activeDocument !== 'undefined' ? activeDocument : doc, document])];
    for (const d of keyDocs) { d.addEventListener('keydown', shift, true); d.addEventListener('keyup', shift, true); d.defaultView?.addEventListener('blur', unshift); }
    const opts = { capture: true } as AddEventListenerOptions;
    doc.addEventListener('pointermove', move, opts);
    doc.addEventListener('pointerdown', down, opts);
    doc.addEventListener('pointerup', swallow, opts);
    doc.addEventListener('click', swallow, opts);
    doc.addEventListener('contextmenu', swallow, opts);
    doc.addEventListener('keydown', key, opts);
    const stop = () => {
      for (const d of keyDocs) { d.removeEventListener('keydown', shift, true); d.removeEventListener('keyup', shift, true); d.defaultView?.removeEventListener('blur', unshift); }
      doc.removeEventListener('pointermove', move, opts);
      doc.removeEventListener('pointerdown', down, opts);
      doc.removeEventListener('pointerup', swallow, opts);
      doc.removeEventListener('click', swallow, opts);
      doc.removeEventListener('contextmenu', swallow, opts);
      doc.removeEventListener('keydown', key, opts);
      hint.remove();
      if (this.placing?.tab === tab) this.placing = null;
    };
    this.placing = { tab, pending, caster: null, preview: null, stop: () => { stop(); this.bars(); }, hint, range: reach?.ring ?? null, ...(casterToken ? { by: casterToken } : {}) };
    // cast from a creature's statblock: that creature is the caster already
    const ct = casterToken && needsCaster ? this.tokenOf(tab, casterToken) : null;
    if (ct) {
      this.placing.caster = { x: ct.x, y: ct.y, token: casterToken!, r: ct.r };
      if (!aims) { const fx = effectAt({ x: ct.x, y: ct.y }, uid()); this.placing.stop(); if (fx) this.cast(fx); return; }
    }
    this.bars();
    say();
    this.wake();
  }

  /**
   * Cast at creatures: click each target token (or a spot). `on`: the effect plays on it (and stays on it, for a
   * spell that lasts); `bolt`: it shoots from the caster (clicked first, or the statblock's creature) to it.
   * Keep clicking for more targets; Esc, Enter or a right-click when done.
   */
  private castAt(tab: Tab, pending: Pending, casterToken?: string, done = 0, then?: (by: string | undefined, at: Point | undefined) => void): void {
    const a = pending.area;
    // the caster's token, when it's clicked first (a bolt cast from the cast window): theirs are the rolls' bonuses and level
    let by = casterToken;
    const bolt = a.target === 'bolt';
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint' });
    const ct = casterToken ? this.tokenOf(tab, casterToken) : null;
    let caster: { x: number; y: number } | null = ct ? { x: ct.x, y: ct.y } : null;
    let count = done;
    // (done targeting, at least one cast: what follows it, its riders (a teleport, things or creatures summoned))
    let lastAt: Point | undefined;
    const finish = () => { const go = count > 0; this.placing?.stop(); if (go && then) then(by, lastAt); };
    // how many it makes (darts, rays; more beams as the caster's level goes up): it stops by itself after the last
    const totalFor = (who: string | undefined) => pending.sequence?.length ? pending.sequence.length : pending.more && ((pending.more.count ?? 1) > 1 || pending.more.steps?.length) ? countAt(pending.more, this.levelOf(tab, who)) : 0;
    let total = totalFor(casterToken);
    const ring = (c: { x: number; y: number; r: number } | null) => { if (this.placing) this.placing.range = c ? this.rangeRing(tab, pending, c)?.ring ?? null : null; };
    const toWorld = (e: PointerEvent | MouseEvent): Point | null => {
      const r = tab.canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) return null;
      const p = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      return p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null;
    };
    // a Multiattack's choice of attack, as buttons under the hint (also Tab, or 1, 2… and 0 for by distance)
    const alts = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-alts' });
    let hovered = '';
    const showAlts = () => {
      const al = altsNow();
      alts.empty();
      alts.toggleClass('sfx-hidden', !al);
      if (!al) return;
      const opts: [number | null, string][] = [[null, hovered ? `By distance (${hovered})` : 'By distance'], ...al.map((o, i): [number, string] => [i, o.name])];
      opts.forEach(([v, label], i) => {
        const b = alts.createEl('button', { cls: 'sfx-alt' + (choice === v || (v !== null && choice !== null && choice % al.length === v) ? ' is-on' : ''), text: `${i}  ${label}` });
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); choice = v; say(); });
      });
    };
    const say = () => {
      showAlts();
      hint.textContent = `${pending.name}: ` + (bolt && !caster ? 'click the caster (a token, or a spot)   ·   Esc to stop'
        : a.self ? 'click the caster’s token   ·   Esc to stop'
        : pending.sequence?.length && total > 1 ? `attack ${Math.min(total, count + 1)} of ${total}: ${(() => { const al = altsNow(); return al ? (choice === null ? `${al.map((o) => o.name).join(' or ')} (by distance)` : al[choice % al.length].name) + '   ·   Tab, a number key or the buttons below to switch' : pending.sequence[Math.min(count, pending.sequence.length - 1)].name; })()}   ·   click a target   ·   Esc when done`
        : total > 1 ? `click target ${Math.min(total, count + 1)} of ${total} (the same one again for more than one on it)   ·   Esc when done`
        : count ? 'click another target, or Esc / right-click when done' : 'click a target (a creature, or a spot)   ·   Esc to stop');
    };
    // a Multiattack's next attack where it may be one of several (Greatsword or Longbow): picked by how far the
    // target is (in reach: the melee one), or Tab to choose
    let choice: number | null = null;
    const step = (p: Point | null): Pending => {
      if (!pending.sequence?.length) return pending;
      const tok = p ? this.tokenAt(tab, p) : null;
      return this.stepOf(pending, count, { feet: tok ? this.feetBetween(tab, by, tok.id) : undefined, choice });
    };
    const altsNow = () => pending.sequence?.[Math.min(count, pending.sequence.length - 1)]?.alts;
    const effect = (id: string, p: Point): Effect | null => this.targetEffect(tab, step(p), caster, id, p);
    const move = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      this.placing.preview = effect('preview', p); this.wake();
      if (altsNow() && choice === null) {
        const tok = this.tokenAt(tab, p);
        const name = tok ? (pickOpt(pending.sequence![Math.min(count, pending.sequence!.length - 1)], this.feetBetween(tab, by, tok.id), null).name) : '';
        if (name !== hovered) { hovered = name; showAlts(); }
      }
    };
    const down = (e: PointerEvent) => {
      if (onAlts(e)) return;
      const p = toWorld(e); if (!p || !this.placing) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.button === 2) { finish(); return; }
      if (e.button !== 0) return;
      if (bolt && !caster) {
        const tok = this.tokenAt(tab, p);
        caster = tok ? { x: tok.x, y: tok.y } : this.snapPoint(tab, p, e);
        if (tok) { by = tok.id; total = totalFor(by); if (this.placing) this.placing.by = by; }
        ring({ ...caster, r: tok?.r ?? 0 });
        say(); return;
      }
      const fx = effect(uid(), p);
      if (fx) { const st = step(p); this.castTarget(fx, st); count++; lastAt = p; choice = null; this.afterTarget(tab, st, this.tokenAt(tab, p)?.id ?? null, caster, by); }
      if (fx && a.self) { finish(); return; }          // only the caster: done
      if (fx && total > 1 && count >= total) { finish(); return; }          // its last dart, ray or beam: done
      say();
    };
    const swallow = (e: Event) => { if (!onAlts(e) && toWorld(e as PointerEvent)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); finish(); return; }
      // a Multiattack's next attack: the next of those it may be
      const al = altsNow();
      if (e.key === 'Tab' && al) { e.preventDefault(); e.stopPropagation(); choice = choice === null ? 0 : choice + 1; if (choice >= al.length) choice = null; say(); }
      if (al && /^[0-9]$/.test(e.key) && Number(e.key) <= al.length) { e.preventDefault(); e.stopPropagation(); choice = e.key === '0' ? null : Number(e.key) - 1; say(); }
    };
    const opts = { capture: true } as AddEventListenerOptions;
    const evs: [string, EventListener][] = [['pointermove', move as EventListener], ['pointerdown', down as EventListener], ['pointerup', swallow], ['click', swallow], ['contextmenu', swallow], ['keydown', key as EventListener]];
    for (const [k, f] of evs) doc.addEventListener(k, f, opts);
    const stop = () => {
      for (const [k, f] of evs) doc.removeEventListener(k, f, opts);
      hint.remove();
      alts.remove();
      if (this.placing?.tab === tab) this.placing = null;
    };
    this.placing = { tab, pending, caster: null, preview: null, stop: () => { stop(); this.bars(); this.wake(); }, hint, ...(by ? { by } : {}) };
    // on the caster only, and the caster known (cast from their statblock): on them at once
    if (a.self && ct) {
      const fx = effect(uid(), { x: ct.x, y: ct.y }); this.placing.stop();
      // (rolled on them as a clicked target is: Second Wind's healing, a self-buff's save)
      if (fx) { const st = step(null); this.castTarget(fx, st); this.afterTarget(tab, st, casterToken ?? null, caster, by); then?.(by, { x: ct.x, y: ct.y }); }
      return;
    }
    ring(ct);
    this.bars();
    say();
    this.wake();
  }

  /** A targeted spell's effect: on the token at `p` (or the spot), or a bolt from `caster` to it. */
  private targetEffect(tab: Tab, pending: Pending, caster: Point | null, id: string, p: Point, on?: string): Effect | null {
    const a = pending.area;
    const bolt = a.target === 'bolt';
    const tok = on ? (() => { const k = this.tokenOf(tab, on); return k ? { ...k, id: on } : null; })() : this.tokenAt(tab, p);
    const base = { id, map: this.mapOf(tab), name: pending.name, colour: pending.colour, ...(pending.colour2 ? { colour2: pending.colour2 } : {}), ...(pending.alpha ? { alpha: pending.alpha } : {}), started: Date.now(), ...(pending.file ? { file: pending.file } : {}), ...condsOf(pending) };
    if (bolt) {
      if (!caster) return null;
      const to = tok ? { x: tok.x, y: tok.y } : p;
      const len = Math.hypot(to.x - caster.x, to.y - caster.y) / pxPerFoot(this.scaleOf(tab));
      if (len < 1) return null;
      // the animation in the length nearest the distance (JB2A makes rays for 5 to 90 ft)
      const file = pending.file ? nearestLength(pending.file, this.files.filter((f) => !f.remote), len / Math.max(1e-6, fromFeet(1))) : undefined;
      return { ...base, ...(file ? { file } : {}), bolt: true, shape: 'line', size: Math.round(len * 10) / 10, width: a.width ?? square(), at: { x: caster.x, y: caster.y }, dir: dirTo(caster, to), lasting: false };
    }
    return { ...base, shape: 'emanation', size: a.size, at: tok ? { x: tok.x, y: tok.y } : p, ...(tok ? { token: tok.id } : {}), on: true, lasting: a.lasting, ...(pending.light && id !== 'preview' ? { light: { ...pending.light } } : {}) };
  }

  /** A targeted spell's effect cast (a bolt: its animation in the length nearest the distance, fetched from JB2A the first time it's needed). */
  private castTarget(fx: Effect, pending: Pending): void {
    // a plain attack: only its roll (afterTarget), nothing on the map (unless attacks are animated)
    // (animated: an attack's swing or shot only, from the attacker; not a save at one creature)
    // (a save or damage at one creature, animated too: a flash of what it's made of on the creature, going off once)
    if (pending.plain && pending.roll?.kind !== 'heal' && !(this.settings.attackAnims && (pending.area.target === 'bolt' || pending.roll?.kind === 'save' || pending.roll?.kind === 'damage'))) return;
    if (pending.plain && pending.roll?.kind !== 'heal' && !fx.bolt) fx.lasting = false;
    // a plain weapon attack with no animation file: drawn (Combat+ HD) as its weapon's swing or shot (a magical one's
    // damage type still shoots its bolt)
    if (pending.plain && fx.bolt && !pending.file) {
      const types = (pending.roll?.damage ?? []).map((d) => d.type.toLowerCase()).filter(Boolean);
      if (types.every((t) => /^(?:bludgeoning|piercing|slashing)$/.test(t))) fx.strike = strikeOf(pending.name, !!pending.roll?.ranged || fx.size > (pending.roll?.reach ?? 5) + 5);
    }
    if (fx.bolt && pending.file) {
      const want = nearestLength(pending.file, this.files, fx.size / Math.max(1e-6, fromFeet(1)));
      // (fetched from JB2A first if it isn't in the vault yet: a melee swing has one length, so it's the same file)
      void (async () => {
        if (await this.ensureFile(want)) { if (want !== fx.file) fx.file = want; this.indexVault(); }
        else if (want !== fx.file && await this.ensureFile(fx.file)) this.indexVault();
        this.cast(fx);
      })();
    } else this.cast(fx);
  }

  /**
   * Whether the players see where you're aiming now: the setting (everyone's spells, or only a player's character's,
   * when its caster is known), flipped while Ctrl (Cmd) is held.
   */
  private aimShown(): boolean {
    const pl = this.placing; if (!pl) return false;
    // (Ctrl watched on the map's window, and the main one, whichever has the keys)
    this.watchFlip(pl.tab.canvas.ownerDocument); this.watchFlip(document);
    let show = this.settings.showAim;
    if (show && this.settings.aimWho === 'players') {
      const by = pl.caster?.token ?? pl.by;
      if (!by) show = false;
      else { pl.pcs ??= new Map(); let pc = pl.pcs.get(by); if (pc === undefined) { pc = this.isPC(pl.tab, by); pl.pcs.set(by, pc); } show = pc; }
    }
    return this.aimFlip ? !show : show;
  }
  /** Ctrl (Cmd) watched on a window with a map: held while aiming flips whether the players see it. */
  private watchFlip(doc: Document): void {
    if (this.flipWatched.has(doc)) return;
    this.flipWatched.add(doc);
    const set = (v: boolean) => { if (v === this.aimFlip) return; this.aimFlip = v; if (this.placing) this.wake(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Control' || e.key === 'Meta') set(e.type === 'keydown'); };
    const ptr = (e: PointerEvent) => set(e.ctrlKey || e.metaKey);
    this.registerDomEvent(doc, 'keydown', key, true); this.registerDomEvent(doc, 'keyup', key, true);
    this.registerDomEvent(doc, 'pointermove', ptr, { capture: true, passive: true });
    if (doc.defaultView) this.registerDomEvent(doc.defaultView, 'blur', () => set(false));
  }

  /**
   * A player character's token: marked so in Atlas's token library (the one it was placed from, or one sharing its
   * statblock note).
   */
  isPC(t: Tab, id: string): boolean {
    const en = this.entryOf(t, id); if (en) return !!en.partyMemberId || en.isNPC === false;
    const tok = t.store.getState()?.objects?.tokens?.[id] as { playerCharacter?: boolean; assetId?: string; imagePath?: string; statblockPath?: string } | undefined;
    if (!tok) return false;
    if (tok.playerCharacter === true) return true;
    const svc = call<{ loadedTokenAssets?: () => { id: string; playerCharacter?: boolean; imagePath?: string; statblockPath?: string }[] }>(t.view.serviceManager, 'getAssetService');
    let lib: { id: string; playerCharacter?: boolean; imagePath?: string; statblockPath?: string }[] = [];
    try { lib = typeof svc?.loadedTokenAssets === 'function' ? svc.loadedTokenAssets() : []; } catch { lib = []; }
    const own = lib.find((a) => (tok.assetId !== undefined && a.id === tok.assetId) || (!!tok.imagePath && a.imagePath === tok.imagePath));
    if (own) return own.playerCharacter === true;
    return !!tok.statblockPath && lib.some((a) => a.playerCharacter === true && a.statblockPath === tok.statblockPath);
  }
  /** Whether a cast by `caster` is rolled: rolling on, and (NPCs only) not a player character's own. */
  rollsFor(t: Tab, caster: string | undefined): boolean {
    return this.settings.rolling && !(this.settings.rollWho === 'npcs' && !!caster && this.isPC(t, caster));
  }

  /** A Multiattack's attack number `i` (its name and roll); anything else as it is. */
  private stepOf(p: Pending, i: number, pick: { feet?: number; choice?: number | null } = {}): Pending {
    const s = p.sequence?.[Math.min(i, (p.sequence?.length ?? 1) - 1)];
    if (!s) return p;
    const o = pickOpt(s, pick.feet, pick.choice ?? null);
    return { ...p, name: `${p.name}: ${o.name}`, roll: o.roll, ...(o.file ? { file: o.file } : {}) };
  }
  /** How far apart two tokens are, as the rules count it (next to each other: 5 ft). */
  feetBetween(t: Tab, a: string | undefined, b: string | undefined): number | undefined {
    const ka = a ? this.tokenOf(t, a) : null, kb = b ? this.tokenOf(t, b) : null;
    if (!ka || !kb) return undefined;
    // (from the edge of each one's space, as Atlas measures: a tiny one's space is still a square)
    return this.feetApart(t, ka, kb, this.scaleOf(t).cell / 2);
  }

  /** A creature and those within `feet` of it (as the rules count: next to it, 5 ft). */
  near(t: Tab, id: string, feet: number): string[] {
    const k = this.tokenOf(t, id); if (!k) return [id];
    const out = [id];
    for (const o of Object.keys(t.store.getState()?.objects?.tokens ?? {})) {
      if (o === id) continue;
      const p = this.tokenOf(t, o); if (!p) continue;
      const gap = this.feetApart(t, k, p, this.scaleOf(t).cell / 2);
      if (feet > 0 && gap <= feet + 0.5) out.push(o);
    }
    return out;
  }

  /** The creatures a targeted spell could go on: in its range of the caster, nearest first (no caster: everyone). */
  targetsFor(t: Tab, pending: Pending, caster?: string): { id: string; name: string; ft: number | null; tokenless?: boolean }[] {
    const toks = t.store.getState()?.objects?.tokens ?? {};
    const c = caster ? this.tokenOf(t, caster) : null;
    const ppf = pxPerFoot(this.scaleOf(t));
    const reach = c && pending.range && pending.range > 0 ? pending.range * ppf : Infinity;
    const out: { id: string; name: string; ft: number | null; tokenless?: boolean }[] = [];
    // (a heal can be on the healer too: "a creature you touch")
    const self = pending.roll?.kind === 'heal';
    for (const id of Object.keys(toks)) {
      if (id === caster && !self) continue;
      const k = this.tokenOf(t, id); if (!k) continue;
      // how far, as the rules count it: square to square, diagonals as the map counts them (next to it: 5 ft)
      const ft = id === caster ? 0 : c ? this.feetApart(t, c, k) : 0;
      if (ft * ppf > reach + 0.5 * ppf) continue;
      out.push({ id, name: this.tokenName(t, id) + (id === caster ? ' (self)' : ''), ft: id === caster ? 0 : c ? Math.round(ft / square()) * square() : null });
    }
    out.sort((x, y) => (x.ft ?? 0) - (y.ft ?? 0) || x.name.localeCompare(y.name));
    // and those in the initiative tracker with no token on the map (players at the table): where they are isn't known,
    // so after the rest, whatever the range
    for (const k of this.tokenlessCombatants(t)) out.push({ id: k.id, name: k.name, ft: null, tokenless: true });
    return out;
  }

  /** A targeted spell cast straight on a creature (picked from the Cast menu), from its caster. */
  castOnTarget(t: Tab, pending: Pending, target: string, caster?: string): void {
    // one in the initiative tracker with no token: nothing to show on the map; its rolls on a card
    if (this.entryOf(t, target)) {
      this.last = pending;
      const first = pending.sequence?.length ? this.stepOf(pending, 0, {}) : pending;
      if (!first.roll || !this.rollsFor(t, caster)) new Notice(`Combat+: ${first.name} on ${this.tokenName(t, target)} (no token on the map).`);
      this.afterTarget(t, first, target, null, caster);
      return;
    }
    const k = this.tokenOf(t, target); if (!k) return;
    const c = caster ? this.tokenOf(t, caster) : null;
    this.last = pending;
    if (!pending.plain) this.settings.recent = [pending, ...this.settings.recent.filter((r) => r.name !== pending.name || r.key !== pending.key)].slice(0, RECENT);
    this.saveSoon();
    const first = pending.sequence?.length ? this.stepOf(pending, 0, { feet: this.feetBetween(t, caster, target) }) : pending;
    const fx = this.targetEffect(t, first, c ? { x: c.x, y: c.y } : null, uid(), { x: k.x, y: k.y }, target);
    if (!fx) return;
    this.castTarget(fx, first);
    this.afterTarget(t, first, target, c ? { x: c.x, y: c.y } : null, caster);
    // more than one to send (Magic Missile's darts): the rest are clicked on the map
    const total = pending.sequence?.length ? pending.sequence.length : pending.more && ((pending.more.count ?? 1) > 1 || pending.more.steps?.length) ? countAt(pending.more, this.levelOf(t, caster)) : 0;
    if (total > 1) this.castAt(t, pending, caster, 1);
  }

  /**
   * A wall: click its corners one after another (on grid corners when snapping), up to the spell's length;
   * Enter, a double-click or a right-click finishes it. A ring: click its centre.
   */
  private drawWall(tab: Tab, pending: Pending, casterToken?: string, then?: (at: Point) => void): void {
    const a = pending.area;
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint' });
    const round = !!a.round && (a.ring ?? 0) > 0;
    const ppf = () => pxPerFoot(this.scaleOf(tab));
    const max = () => a.size * ppf();
    const pts: Point[] = [];
    let next: Point | null = null;
    const toWorld = (e: PointerEvent | MouseEvent): Point | null => {
      const r = tab.canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) return null;
      const p = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      return p && Number.isFinite(p.x) ? { x: p.x, y: p.y } : null;
    };
    const wall = (id: string, path: Point[], closed: boolean): Effect => ({
      id, map: this.mapOf(tab), name: pending.name, shape: 'wall', size: closed ? a.ring ?? a.size : a.size, width: a.width ?? 1,
      at: path[0], points: path.map((p) => ({ x: p.x - path[0].x, y: p.y - path[0].y })), ...(closed ? { closed: true } : {}),
      ...(a.blocks && a.blocks !== 'none' && id !== 'preview' ? { blocks: a.blocks } : {}),
      colour: pending.colour, ...(pending.colour2 ? { colour2: pending.colour2 } : {}), ...(pending.alpha ? { alpha: pending.alpha } : {}), lasting: a.lasting, started: Date.now(), ...(pending.file ? { file: pending.file } : {}), ...condsOf(pending),
      ...(pending.light && id !== 'preview' ? { light: { ...pending.light } } : {}),
    });
    const ring = (id: string, c: Point): Effect => wall(id, ringPoints(a.ring!, this.scaleOf(tab)).map((p) => ({ x: c.x + p.x, y: c.y + p.y })), true);
    const say = () => {
      const used = Math.round(pathLength(next ? [...pts, next] : pts) / ppf());
      hint.textContent = `${pending.name}: ` + (round ? 'click the ring’s centre'
        : !pts.length ? `click where the wall starts (up to ${a.size} ${unitLabel()})`
        : `click the next corner · ${used} of ${a.size} ${unitLabel()} · Enter, double-click or right-click to finish · Backspace takes a corner back`) + '   ·   Esc to stop';
    };
    const show = () => {
      if (!this.placing) return;
      if (round) this.placing.preview = next ? ring('preview', next) : null;
      else this.placing.preview = pts.length && next ? wall('preview', [...pts, next], false) : null;
      say(); this.wake();
    };
    const finish = () => {
      const path = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.5);
      this.placing?.stop();
      if (path.length >= 2) { this.cast(wall(uid(), path, false)); then?.(path[path.length - 1]); }
    };
    const aim = (e: PointerEvent | MouseEvent, p: Point): Point => {
      const q = this.snapPoint(tab, p, e);
      return round || !pts.length ? q : within(pts, q, max());
    };
    const move = (e: PointerEvent) => { const p = toWorld(e); if (!p || !this.placing) return; next = aim(e, p); show(); };
    const down = (e: PointerEvent) => {
      const p = toWorld(e); if (!p || !this.placing) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.button === 2) { if (pts.length >= 2) finish(); else this.placing.stop(); return; }
      if (e.button !== 0) return;
      const q = aim(e, p);
      if (round) { this.placing.stop(); this.cast(ring(uid(), q)); then?.(q); return; }
      const last = pts[pts.length - 1];
      if (last && Math.hypot(q.x - last.x, q.y - last.y) < 1) { finish(); return; }   // the same spot again: a double-click
      pts.push(q); next = q;
      if (pathLength(pts) >= max() - 0.5) { finish(); return; }                       // as long as the spell allows
      show();
    };
    const swallow = (e: Event) => { if (toWorld(e as PointerEvent)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); this.placing?.stop(); }
      else if (e.key === 'Enter') { e.preventDefault(); finish(); }
      else if (e.key === 'Backspace' && pts.length) { e.preventDefault(); pts.pop(); show(); }
    };
    const opts = { capture: true } as AddEventListenerOptions;
    const evs: [string, EventListener][] = [['pointermove', move as EventListener], ['pointerdown', down as EventListener], ['pointerup', swallow], ['click', swallow], ['dblclick', swallow], ['contextmenu', swallow], ['keydown', key as EventListener]];
    for (const [k, f] of evs) doc.addEventListener(k, f, opts);
    const stop = () => {
      for (const [k, f] of evs) doc.removeEventListener(k, f, opts);
      hint.remove();
      if (this.placing?.tab === tab) this.placing = null;
    };
    this.placing = { tab, pending, caster: null, preview: null, stop: () => { stop(); this.bars(); this.wake(); }, hint, ...(casterToken ? { by: casterToken } : {}) };
    this.bars();
    say();
    this.wake();
  }

  /** An effect was changed: draw it again, keep it (lasting ones), and bring the toolbar up to date. */
  changed(): void { this.saveSoon(); this.wake(); window.setTimeout(() => this.bars(), 0); }

  /** An effect's look changed (another animation or colour): its elements are made again. */
  refresh(id: string): void { for (const p of this.painters.values()) p.forget(id); this.wake(); }

  /** Click a token on the map (Esc stops); `done` gets its id. */
  pickToken(tab: Tab, prompt: string, done: (id: string) => void): void {
    this.placing?.stop();
    const doc = tab.canvas.ownerDocument;
    const hint = (tab.canvas.parentElement ?? doc.body).createDiv({ cls: 'sfx-hint', text: prompt + '   ·   Esc to stop' });
    const opts = { capture: true } as AddEventListenerOptions;
    const stop = () => { doc.removeEventListener('pointerdown', down, opts); doc.removeEventListener('keydown', key, opts); doc.removeEventListener('click', eat, opts); hint.remove(); };
    const eat = (e: Event) => { const r = tab.canvas.getBoundingClientRect(); const pe = e as MouseEvent; if (pe.clientX >= r.left && pe.clientX <= r.right && pe.clientY >= r.top && pe.clientY <= r.bottom) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    const down = (e: PointerEvent) => {
      const r = tab.canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      const w = call<Point>(tab.viewport, 'toWorld', e.clientX - r.left, e.clientY - r.top);
      const tok = w ? this.tokenAt(tab, { x: w.x, y: w.y }) : null;
      if (!tok) { hint.textContent = 'That is not a token. ' + prompt + '   ·   Esc to stop'; return; }
      stop(); window.setTimeout(() => doc.removeEventListener('click', eat, opts), 0); doc.addEventListener('click', eat, opts);
      done(tok.id);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); stop(); } };
    doc.addEventListener('pointerdown', down, opts); doc.addEventListener('keydown', key, opts); doc.addEventListener('click', eat, opts);
  }

  /**
   * A Pathfinder 2e cone from its caster, as the game aims one: along one of the grid's eight directions, its point on
   * the edge of the caster's space (aimed straight: the middle of the side it faces) or on its corner (aimed
   * diagonally), so its first square touches the caster's space. Aimed towards `toward`; `free` (Alt): as other games
   * do, from the caster's middle, any way. Nothing changes for other games, hex grids, a cone with no caster on the
   * map, or one aimed down from above. True: changed.
   */
  pfConeSeat(t: Tab, e: Effect, toward: Point, free = false): boolean {
    if (e.shape !== 'cone' || !e.caster || tilted(e) || e.hexGrid || ruleSystemNow() !== 'pf2e') return false;
    const c = this.tokenOf(t, e.caster); if (!c) return false;
    const away = Math.hypot(toward.x - c.x, toward.y - c.y);
    // (the pointer on the caster: the way it already faces)
    const was = placeOf(e, e.token ? this.tokenOf(t, e.token) : null).dir ?? 0;
    const raw = away > 1 ? dirTo(c, toward) : was;
    let dir = raw, at = { x: c.x, y: c.y };
    if (!free) {
      dir = Math.round(raw / (Math.PI / 4)) * (Math.PI / 4);
      const sx = Math.round(Math.cos(dir)), sy = Math.round(Math.sin(dir));
      at = { x: c.x + sx * c.r, y: c.y + sy * c.r };
    }
    e.at = at; e.dir = dir;
    // (on its caster: kept there, at that spot of its space)
    if (e.token) { const tok = this.tokenOf(t, e.token); if (tok) attachTo(e, e.token, tok, !!e.turn); }
    return true;
  }

  /**
   * A cone that is one of Atlas's areas: drawn as Atlas draws it (its game's cone angle, and round-ended unless its
   * rules make cones flat), so the add-on's cone and Atlas's are the same shape. True: changed.
   */
  fitCone(e: Effect, t: Tab | null = this.atlasTab()): boolean {
    if (e.shape !== 'cone' || !t || e.bolt || e.outline) return false;
    this.scaleOf(t);                                               // Atlas's rules read
    const round = this.atlasSystem?.coneRound ?? true;
    // (its angle as Atlas's only where Atlas draws it too: one of its areas)
    const area = this.areasOn(t) && e.draw !== 'animation' && !e.on;
    const angle = area ? this.atlasSystem?.cone ?? CONE_ANGLE : e.angle;
    if (e.angle === angle && !!e.coneRound === round) return false;
    if (angle !== undefined) e.angle = angle;
    if (round) e.coneRound = true; else delete e.coneRound;
    return true;
  }

  cast(e: Effect): void {
    if (e.file && (!this.settings.animations || (this.settings.noJb2a && this.isPack(e.file)))) delete e.file;
    // its school (its sigil in the HD look), from its spell's note or the SRD
    if (!e.school) { const n = e.name.toLowerCase(); const c = [...this.noteChoices, ...this.srdChoices].find((x) => x.name.toLowerCase() === n && x.entry?.school); if (c?.entry?.school) e.school = c.entry.school; }
    this.fitCone(e, this.atlasTabs().find((x) => this.mapOf(x) === e.map) ?? null);
    window.setTimeout(() => this.bars(), 0);
    const before = this.snapshot();
    this.effects.push(e);
    this.flourish(e);
    if (e.lasting) { this.commit(before); this.saveSoon(); }
    if (!e.lasting || e.push) { this.toCatch.set(e.id, Date.now()); this.catchPending(); }
    this.wake();
  }

  /** When each caster last flourished (one flourish for a spell cast at several creatures). */
  private flourished = new Map<string, number>();
  /** Combat+ (HD): a caster's flourish as they cast a spell (a circle of light at their feet, a second). */
  private flourish(e: Effect): void {
    const by = e.caster ?? e.rollBy;
    if (!by || e.flourish || e.strike || e.outline || e.id === 'preview' || e.id.startsWith('preview') || !hasShader('arcane') || this.styleNow() !== 'drawn') return;
    if (e.token === by && e.on) return;                    // (on the caster itself: that is its look)
    const now = Date.now(); if (now - (this.flourished.get(by) ?? 0) < 1500) return;
    this.flourished.set(by, now);
    this.effects.push({ id: uid(), map: e.map, name: e.name, shape: 'emanation', size: 0, at: { ...e.at }, token: by, on: true, flourish: true, colour: e.colour, ...(e.colour2 ? { colour2: e.colour2 } : {}), lasting: false, started: now });
  }

  end(id: string): void { this.endMany([id]); }

  /** Ends these effects (one undo step). */
  endMany(ids: string[]): void {
    window.setTimeout(() => this.bars(), 0);
    const before = this.snapshot();
    for (const e of this.effects) if (ids.includes(e.id)) this.dropLight(e);
    this.effects = this.effects.filter((e) => !ids.includes(e.id));
    this.commit(before);
    this.saveSoon(); this.wake();
  }

  // ── undo and redo: the add-on's own steps, taken in turn with Atlas's (whichever was last) ──
  private undoSteps: { at: number; before: string; after: string }[] = [];
  private redoSteps: { at: number; before: string; after: string }[] = [];
  private travelling = false;
  /** When each of Atlas's undo (and redo) steps was made, per map view: to tell whose step is the latest. */
  private atlasTimes = new WeakMap<object, { past: number[]; future: number[]; p: number; f: number }>();

  /** The lasting effects as they are (what undo puts back); the Atlas lights and walls they keep are left out. */
  snapshot(): string {
    return JSON.stringify(this.effects.filter((e) => e.lasting).map((e) => { const { lightId, lightIds, wallIds, ...rest } = e; void lightId; void lightIds; void wallIds; return rest; }));
  }
  /** Something was done since `before`: an undo step, if it changed anything. */
  commit(before: string): void {
    if (this.travelling) return;
    const after = this.snapshot();
    if (after === before) return;
    this.undoSteps.push({ at: Date.now(), before, after });
    if (this.undoSteps.length > 100) this.undoSteps.shift();
    this.redoSteps = [];
  }
  /** Puts the lasting effects back as a snapshot has them (their lights and walls follow). */
  private restore(snap: string): void {
    const want = JSON.parse(snap) as Effect[];
    const now = new Map(this.effects.filter((e) => e.lasting).map((e) => [e.id, e]));
    const keep = new Set(want.map((e) => e.id));
    for (const e of now.values()) if (!keep.has(e.id)) this.dropLight(e);
    const back = want.map((w): Effect => {
      const had = now.get(w.id);
      return { ...w, ...(had?.lightIds ? { lightIds: had.lightIds } : {}), ...(had?.wallIds ? { wallIds: had.wallIds } : {}) };
    });
    for (const e of back) { if (!now.has(e.id)) { this.lightKeys.delete(e.id); this.wallKeys.delete(e.id); } for (const p of this.painters.values()) p.forget(e.id); }
    this.effects = [...this.effects.filter((e) => !e.lasting), ...back];
    if (this.selected) { const ids = this.selected.ids.filter((id) => keep.has(id)); this.selected = ids.length ? { ids, tab: this.selected.tab } : null; }
    this.saveSoon(); this.wake(); window.setTimeout(() => this.bars(), 0);
  }
  undo(): boolean {
    const s = this.undoSteps.pop(); if (!s) return false;
    this.travelling = true; try { this.restore(s.before); } finally { this.travelling = false; }
    this.redoSteps.push({ ...s, at: Date.now() });
    return true;
  }
  redo(): boolean {
    const s = this.redoSteps.pop(); if (!s) return false;
    this.travelling = true; try { this.restore(s.after); } finally { this.travelling = false; }
    this.undoSteps.push({ ...s, at: Date.now() });
    return true;
  }
  /** Notes when Atlas makes, undoes and redoes its steps (its history store's stacks growing and shrinking). */
  private watchAtlasHistory(t: Tab): void {
    const h = t.store?.temporal;
    if (!h || typeof h.subscribe !== 'function' || this.atlasTimes.has(h)) return;
    const st = h.getState?.() ?? {};
    const rec = { past: [] as number[], future: [] as number[], p: st.pastStates?.length ?? 0, f: st.futureStates?.length ?? 0 };
    this.atlasTimes.set(h, rec);
    this.register(h.subscribe((s) => {
      const p = s?.pastStates?.length ?? 0, f = s?.futureStates?.length ?? 0, now = Date.now();
      for (let i = rec.p; i < p; i++) rec.past.push(now);
      for (let i = p; i < rec.p; i++) rec.past.pop();
      for (let i = rec.f; i < f; i++) rec.future.push(now);
      for (let i = f; i < rec.f; i++) rec.future.pop();
      rec.p = p; rec.f = f;
    }));
  }
  /** Ctrl+Z (or Atlas's Undo button): the add-on's step when it is the latest, else Atlas's own. True: done here. */
  undoOrRedo(redo: boolean): boolean {
    const t = this.atlasTab(); if (!t) return false;
    this.watchAtlasHistory(t);
    const times = t.store?.temporal ? this.atlasTimes.get(t.store.temporal) : undefined;
    const theirs = (redo ? times?.future : times?.past)?.at(-1) ?? -1;
    const atlasHas = redo ? (t.store?.temporal?.getState?.()?.futureStates?.length ?? 0) > 0 : (t.store?.temporal?.getState?.()?.pastStates?.length ?? 0) > 0;
    const mine = (redo ? this.redoSteps : this.undoSteps).at(-1);
    if (!mine) return false;
    if (atlasHas && theirs > mine.at) return false;               // Atlas's step is the more recent: Atlas takes it
    return redo ? this.redo() : this.undo();
  }

  /** The newest lasting effect on the open map. */
  newestLasting(): Effect | undefined {
    const t = this.atlasTab(); if (!t) return undefined;
    const map = this.mapOf(t);
    return [...this.effects].reverse().find((e) => e.map === map && e.lasting);
  }
  /** Obsidian's hotkeys, showing this add-on's commands. */
  openHotkeys(): void {
    type Search = { setValue?: (v: string) => void; inputEl?: HTMLInputElement; onChanged?: () => void };
    const setting = (this.app as unknown as { setting?: { open?: () => void; openTabById?: (id: string) => void; activeTab?: { searchComponent?: Search; searchInputEl?: HTMLInputElement; updateHotkeyVisibility?: () => void } } }).setting;
    try {
      setting?.open?.(); setting?.openTabById?.('hotkeys');
      // the search typed in, as if by hand (setting its text alone doesn't filter the list): once the tab's drawn
      window.setTimeout(() => {
        try {
          const tab = setting?.activeTab;
          const input = tab?.searchComponent?.inputEl ?? tab?.searchInputEl ?? activeDocument.querySelector<HTMLInputElement>('.vertical-tab-content .search-input-container input, .vertical-tab-content input[type="search"]');
          tab?.searchComponent?.setValue?.('Combat+');
          if (input) { input.value = 'Combat+'; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); }
          tab?.searchComponent?.onChanged?.();
          tab?.updateHotkeyVisibility?.();
        } catch { /* the list as it is */ }
      }, 60);
    } catch { new Notice('Combat+: open Settings → Hotkeys and search for “Combat+”.'); }
  }
  endAllHere(): void {
    const t = this.atlasTab(); if (!t) return;
    const map = this.mapOf(t);
    const n = this.effects.filter((e) => e.map === map && e.lasting).length;
    const before = this.snapshot();
    for (const e of this.effects) if (e.map === map && e.lasting) this.dropLight(e);
    this.effects = this.effects.filter((e) => e.map !== map || !e.lasting);
    this.commit(before);
    this.saveSoon(); this.wake(); this.bars();
    new Notice(`Combat+: ended ${n} lasting effect${n === 1 ? '' : 's'}`);
  }

  /**
   * How to tell an effect from others: its name (numbered when several share it, oldest first) and what sets it
   * apart: its size, whom it is on or which token it is nearest, how long ago it was cast.
   */
  labelOf(fx: Effect, among: Effect[]): { name: string; detail: string } {
    const same = among.filter((e) => e.name === fx.name).sort((a, b) => a.started - b.started);
    const name = same.length > 1 ? `${fx.name} #${same.indexOf(fx) + 1}` : fx.name;
    const t = this.atlasTabs().find((x) => this.mapOf(x) === fx.map);
    const bits: string[] = [fx.shape === 'wall' ? 'wall' : describe({ shape: fx.shape, size: fx.size, ...(fx.width ? { width: fx.width } : {}), from: 'point', lasting: true })];
    if (t) {
      if (fx.token) bits.push(`on ${this.tokenName(t, fx.token)}`);
      else {
        // the nearest token, and how far: "10 ft from Bandit"
        const b = this.boxFor(fx, t); const ppf = pxPerFoot(this.scaleOf(t));
        let best: { id: string; d: number } | null = null;
        for (const id of Object.keys(t.store.getState()?.objects?.tokens ?? {})) {
          const tok = this.tokenOf(t, id); if (!tok) continue;
          const d = this.ruleDist(t, Math.max(0, Math.abs(tok.x - b.cx) - tok.r), Math.max(0, Math.abs(tok.y - b.cy) - tok.r));
          if (!best || d < best.d) best = { id, d };
        }
        if (best) { const st = square(), ft = Math.round(best.d / ppf / st) * st; bits.push(ft <= st ? `by ${this.tokenName(t, best.id)}` : `${Math.round(ft * 10) / 10} ${unitLabel()} from ${this.tokenName(t, best.id)}`); }
      }
    }
    const min = Math.round((Date.now() - fx.started) / 60000);
    bits.push(min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`);
    return { name, detail: bits.join(' · ') };
  }

  /** Opens Atlas's own editor (its popover, with its range rings) on an effect's light. */
  editAtlasLight(fx: Effect): void {
    const t = this.atlasTabs().find((x) => this.mapOf(x) === fx.map);
    const id = fx.lightIds?.find((l) => t?.store.getState()?.objects?.lights?.[l]);
    if (!t || !id) { new Notice('This spell’s light isn’t on the map yet.'); return; }
    const st = t.store.getState();
    if (typeof st.openLightPopover === 'function') st.openLightPopover(id);
    else new Notice('This version of Atlas can’t open its light editor from here.');
  }

  /** Outlines an effect on its map while the pointer is over its name (a menu or the end window); `null`: as it was. */
  private shownBefore: { ids: string[]; tab: Tab } | null | undefined;
  showOnMap(fx: Effect | null): void {
    if (fx) {
      const t = this.atlasTabs().find((x) => this.mapOf(x) === fx.map); if (!t) return;
      if (this.shownBefore === undefined) this.shownBefore = this.selected;
      this.selected = { ids: [fx.id], tab: t };
    } else if (this.shownBefore !== undefined) {
      this.selected = this.shownBefore && this.shownBefore.ids.some((id) => this.effects.some((e) => e.id === id)) ? this.shownBefore : null;
      this.shownBefore = undefined;
    }
    this.wake();
  }

  lastingHere(): Effect[] { const t = this.atlasTab(); const map = t ? this.mapOf(t) : ''; return this.effects.filter((e) => e.lasting && e.map === map); }
}



const SHAPE_LABEL: Record<Shape, string> = { radius: 'Sphere', emanation: 'Around caster', cone: 'Cone', cube: 'Cube', line: 'Line', wall: 'Wall' };
/** The cast window's area choices: the shapes, and "On a creature" (an aura that fits it, cast at creatures). */
type AreaChoice = Shape | 'on';
const AREA_CHOICES: [AreaChoice, string][] = [['radius', 'Sphere'], ['emanation', 'Around caster'], ['on', 'On a creature'], ['cone', 'Cone'], ['cube', 'Cube'], ['line', 'Line'], ['wall', 'Wall']];

/** What the animation-and-colour picker shows, and how it hands back a choice. */
interface LookCtx {
  app: App; plugin: AtlasSpellEffects; name: string; shape: Shape; size: number; file: string | undefined; colour: string; fileQuery: string;
  colour2?: string | undefined; alpha?: number | undefined; angle?: number | undefined; motion?: string | undefined;
  /** Atlas's look, and what it rolls: what its drawn look is made of (fire, frost…). */
  look?: string | undefined; roll?: import('./rolls').RollSpec | undefined; coneRound?: boolean;
  /** Combat+'s own look as chosen, and what kind of spell it is (which of its forms apply). */
  drawn?: DrawnChoice | undefined; bolt?: boolean; onCreature?: boolean; lasting?: boolean; wall?: boolean;
  set(change: { file?: string | undefined; colour?: string; colour2?: string | undefined; alpha?: number | undefined; fileQuery?: string; motion?: string | undefined; drawn?: DrawnChoice | undefined }, rerender: boolean): void;
}

/**
 * The animation (pictures to pick from, a search for any) in `anim`, and its colour and opacity in `colour`:
 * shared by the cast and edit windows. The first picture is always the drawn effect, in its shape and colours.
 */
function lookPicker(anim: HTMLElement, colourEl: HTMLElement, c: LookCtx): void {
  const P = c.plugin;
  const ah = anim.createDiv({ cls: 'sfx-section-head' });
  ah.createSpan({ cls: 'sfx-label', text: 'Animation' });
  const fq = ah.createEl('input', { type: 'search', placeholder: 'Search all animations…', value: c.fileQuery, cls: 'sfx-push' });
  fq.onchange = () => c.set({ fileQuery: fq.value }, true);
  const tiles = anim.createDiv({ cls: 'sfx-grid' });
  // first: drawn by the add-on, as it will look
  const drawn = tiles.createDiv({ cls: 'sfx-tile sfx-tile-drawn' + (!c.file ? ' is-on' : '') });
  drawn.title = 'Drawn by the add-on in your colours: no animation file';
  const dt = drawn.createDiv({ cls: 'sfx-thumb' });
  const sample = drawnSample(dt, c.shape, c.colour, c.colour2, c.alpha, c.angle, c.motion);
  // the look itself, as the map will draw it (made of fire, frost…), over the plain shape (kept for its motion)
  try { const spec = { shape: c.shape, angle: c.angle, coneRound: c.coneRound, look: c.look, roll: c.roll, name: c.name, colour: c.colour, colour2: c.colour2, alpha: c.alpha, ...(c.drawn ? { drawn: c.drawn } : {}) }; const th = P.settings.drawnStyle === 'pixel' ? pixelThumb(spec) : lookThumb(spec); th.addClass('sfx-look-thumb'); dt.appendChild(th); sample.addClass('sfx-under-thumb'); } catch { /* the plain shape stays */ }
  dt.createSpan({ cls: 'sfx-badge', text: 'Custom' });
  drawn.createSpan({ cls: 'sfx-tile-name', text: 'Drawn' });
  drawn.onclick = () => c.set({ file: undefined }, true);
  const cur = c.file ? P.files.find((x) => x.path === c.file) : undefined;
  const found = c.fileQuery ? search(c.fileQuery, P.files, 36).map((file) => ({ file })) : matchesFor(c.name, c.shape, P.files, 23);
  if (cur && !found.some((m) => m.file.family === cur.family)) found.unshift({ file: cur });
  for (const m of found) {
    const t = tiles.createDiv({ cls: 'sfx-tile' + (cur && cur.family === m.file.family ? ' is-on' : '') });
    t.title = m.file.path;
    const tf = c.app.vault.getAbstractFileByPath(m.file.path);
    const url = tf instanceof TFile ? c.app.vault.getResourcePath(tf) : '';
    const th = t.createDiv({ cls: 'sfx-thumb' });
    if (m.file.remote) {
      // not downloaded yet: JB2A's still preview, and a mark that it comes when used
      t.title = m.file.path + '\nFrom JB2A: downloaded when you use it';
      if (m.file.thumb) { const i = th.createEl('img'); i.src = m.file.thumb; i.loading = 'lazy'; i.onerror = () => i.remove(); }
      const dl = th.createSpan({ cls: 'sfx-dl' }); setIcon(dl, 'download');
    } else if (m.file.video) {
      const v = th.createEl('video'); v.muted = true; v.loop = true; v.preload = 'metadata'; v.src = url + '#t=0.6';
      t.onmouseenter = () => { void v.play()?.catch?.(() => undefined); }; t.onmouseleave = () => v.pause();
    } else { const i = th.createEl('img'); i.src = url; }
    t.createSpan({ cls: 'sfx-tile-name', text: m.file.name.replace(/_\d+x\d+$/, '').replace(/_/g, ' ') });
    t.onclick = () => c.set({ file: m.file.path }, true);
  }
  if (!found.length && c.fileQuery) anim.createDiv({ cls: 'sfx-empty', text: 'No animation by that name.' });

  // colour and opacity
  const row = colourEl.createDiv({ cls: 'sfx-fields sfx-flush sfx-colours' });
  if (cur) {
    row.createSpan({ cls: 'sfx-label sfx-flush', text: 'Colour' });
    const sw = row.createDiv({ cls: 'sfx-swatches' });
    const cols = coloursOf(cur, P.files, c.size / Math.max(1e-6, fromFeet(1)));
    for (const k of cols) { const b = sw.createEl('button', { text: k.colour, cls: k.file.path === c.file ? 'is-on' : '' }); b.onclick = () => c.set({ file: k.file.path }, true); }
    if (cols.length <= 1) sw.createSpan({ cls: 'sfx-muted', text: 'This animation comes in one colour' });
  } else {
    // drawn: a colour at its heart and one at its edge (or one colour for both)
    const sw = row.createDiv({ cls: 'sfx-swatches' });
    sw.createSpan({ cls: 'sfx-label sfx-flush', text: 'Inner' });
    const k = sw.createEl('input', { type: 'color', value: c.colour }); k.title = 'The colour at its heart';
    sw.createSpan({ cls: 'sfx-label sfx-flush', text: 'Outer' });
    const k2 = sw.createEl('input', { type: 'color', value: c.colour2 ?? c.colour }); k2.title = 'The colour at its edge';
    k2.disabled = !c.colour2;
    const ml = sw.createEl('label', { cls: 'sfx-toggle' }); const match = ml.createEl('input', { type: 'checkbox' }); match.checked = !c.colour2; ml.appendText('Outer matches inner');
    // quick picks: its kind's colours (JB2A's colours of it, as it were), each inner and outer
    const picks = variantsFor(c.name, styleOf({ name: c.name, colour: c.colour, ...(c.colour2 ? { colour2: c.colour2 } : {}), ...(c.look ? { look: c.look } : {}), ...(c.roll ? { roll: c.roll } : {}) }));
    if (picks.length) {
      const pr = row.createDiv({ cls: 'sfx-swatches sfx-picks' });
      pr.createSpan({ cls: 'sfx-label sfx-flush', text: 'Quick colours' });
      for (const [name, a1, a2] of picks) {
        const b = pr.createEl('button', { cls: 'sfx-pick', attr: { 'aria-label': name, title: name } });
        b.style.setProperty('--a', a1); b.style.setProperty('--b', a2);
        if (c.colour.toLowerCase() === a1.toLowerCase() && (c.colour2 ?? '').toLowerCase() === a2.toLowerCase()) b.addClass('is-on');
        b.onclick = () => c.set({ colour: a1, colour2: a2 }, true);
      }
    }
    k.oninput = () => { sample.style.setProperty('--c', k.value); if (match.checked) { k2.value = k.value; } c.set({ colour: k.value }, false); };
    k2.oninput = () => { sample.style.setProperty('--c2', k2.value); c.set({ colour2: k2.value }, false); };
    match.onchange = () => {
      k2.disabled = match.checked;
      if (match.checked) { k2.value = k.value; sample.style.removeProperty('--c2'); c.set({ colour2: undefined }, false); }
      else { sample.style.setProperty('--c2', k2.value); c.set({ colour2: k2.value }, false); }
    };
  }
  if (!cur) {
    // drawn: how it moves while it lasts (the sample shows it)
    const mv = row.createDiv({ cls: 'sfx-swatches sfx-motion' });
    mv.createSpan({ cls: 'sfx-label sfx-flush', text: 'Motion' });
    const now = motionOf(c.motion);
    const kind = mv.createEl('select'); for (const [k, label] of MOTIONS) kind.createEl('option', { value: k, text: label }); kind.value = now.kind;
    kind.title = 'How the drawn area moves while it lasts on the map';
    mv.createSpan({ cls: 'sfx-label sfx-flush', text: 'Speed' });
    const speed = mv.createEl('select'); for (const [k, label] of MOTION_SPEEDS) speed.createEl('option', { value: k, text: label }); speed.value = now.speed;
    const put = () => { speed.disabled = kind.value === 'still'; const m = motionKey(kind.value, kind.value === 'still' ? '' : speed.value); moving(sample, m); c.set({ motion: m }, false); };
    speed.disabled = now.kind === 'still';
    kind.onchange = put; speed.onchange = put;
    drawnRows(colourEl, c);
    livePreview(colourEl, c);
  }
  // how see-through, drawn or animated
  const op = row.createDiv({ cls: 'sfx-opacity' });
  op.createSpan({ cls: 'sfx-label sfx-flush', text: 'Opacity' });
  const a = op.createEl('input', { type: 'range', value: String(Math.round((c.alpha ?? 1) * 100)) }); a.min = '10'; a.max = '100'; a.step = '5';
  const av = op.createSpan({ cls: 'sfx-num', text: `${Math.round((c.alpha ?? 1) * 100)}%` });
  a.oninput = () => { av.setText(`${a.value}%`); const v = Number(a.value) / 100; sample.style.setProperty('--sfx-alpha', String(Math.max(0.05, v))); c.set({ alpha: v >= 1 ? undefined : v }, false); };
}

/** What a wall's real Atlas walls stop: nothing (drawn only), sight, movement, or everything. */
function wallsPicker(pane: HTMLElement, blocks: WallBlocks | undefined, lasting: boolean, set: (b: WallBlocks) => void): void {
  const box = pane.createDiv({ cls: 'sfx-walls' });
  box.createDiv({ cls: 'sfx-label', text: 'Atlas walls' });
  const seg = box.createDiv({ cls: 'sfx-seg' });
  const on = blocks ?? 'none';
  const opts: [WallBlocks, string, string][] = [
    ['none', 'None', 'Only drawn: nothing is stopped'],
    ['sight', 'Blocks sight', 'Stops sight (Wall of Fire, Wall of Thorns): tokens can still cross it'],
    ['movement', 'Blocks movement', 'Stops tokens, but sight and light pass (Wall of Force)'],
    ['solid', 'Solid', 'Stops sight, light and tokens (Wall of Stone, Wall of Ice)'],
  ];
  for (const [k, t, tip] of opts) { const b = seg.createEl('button', { text: t, cls: on === k ? 'is-on' : '' }); b.title = tip; b.onclick = () => set(k); }
  if (on !== 'none') {
    const f = box.createDiv({ cls: 'sfx-fields' });
    const n = f.createSpan({ cls: 'sfx-chip', text: lasting ? 'Real Atlas walls along it while it lasts; they go when it ends' : 'Only on lasting effects: tick “Lasts until ended”' });
    if (!lasting) n.addClass('sfx-warn');
  }
}

/** Whether a point is inside a polygon (a lasso). */
/**
 * Who's moving, for what difficult terrain costs them: flying (over the ground's), ignoring it all (a trait that says
 * so, Freedom of Movement, set by hand), or webs alone (Spider Climb, Web Walker).
 */
interface TerrainWho { fly?: boolean; free?: boolean; webs?: boolean }

function inPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Light or darkness from the area: a real Atlas light while the effect lasts. */
function lightPicker(pane: HTMLElement, light: EffectLight | null, lasting: boolean, set: (l: EffectLight | null) => void): void {
  const box = pane.createDiv({ cls: 'sfx-light' });
  box.createDiv({ cls: 'sfx-label', text: 'Light' });
  const seg = box.createDiv({ cls: 'sfx-seg' });
  const mode = light?.mode ?? 'none';
  const opts: [string, string][] = [['none', 'None'], ['light', 'Gives light'], ['darkness', 'Magical darkness']];
  for (const [k, t] of opts) {
    const b = seg.createEl('button', { text: t, cls: mode === k ? 'is-on' : '' });
    b.onclick = () => set(k === 'none' ? null : k === 'darkness' ? { mode: 'darkness', bright: 0, dim: light?.dim ?? squares(3) } : { mode: 'light', bright: light?.mode === 'light' ? light.bright : squares(4), dim: light?.mode === 'light' ? light.dim : squares(8), ...(light?.colour ? { colour: light.colour } : {}) });
  }
  const f = box.createDiv({ cls: 'sfx-fields' });
  if (light?.mode === 'light') {
    f.createSpan({ text: 'Bright' });
    const b = f.createEl('input', { type: 'number', value: String(light.bright) }); b.min = '0';
    f.createSpan({ text: `${unitLabel()}, dim to` });
    const d = f.createEl('input', { type: 'number', value: String(light.dim) }); d.min = '0';
    f.createSpan({ text: unitLabel() });
    const c = f.createEl('input', { type: 'color', value: light.colour || LIGHT_COLOUR }); c.title = 'The light’s colour';
    const upd = () => { const bv = Math.max(0, Number(b.value) || 0), dv = Math.max(bv, Number(d.value) || 0); light.bright = bv; light.dim = dv || bv; light.colour = c.value; set(light); };
    b.onchange = upd; d.onchange = upd; c.onchange = upd;
  }
  if (light) {
    const n = f.createSpan({ cls: 'sfx-chip', text: !lasting ? 'Only on lasting effects: tick “Lasts until ended”' : light.mode === 'darkness' ? 'Atlas’s magical darkness over the area, while it lasts (needs scene lighting on)' : 'A real Atlas light while it lasts (needs scene lighting on)' });
    if (!lasting) n.addClass('sfx-warn');
  }
}

/** Double-click an effect: change it as it stands on the map (every change shows at once, on the TV too). */
class EditModal extends Modal {
  private fileQuery = '';
  constructor(app: App, private readonly plugin: AtlasSpellEffects, private readonly id: string, private readonly tab: Tab) { super(app); }
  private fx(): Effect | undefined { return this.plugin.effects.find((e) => e.id === this.id); }
  /** The effects as they were when the editor opened: all its changes are one undo step. */
  private before = '';
  private ended = false;
  onOpen(): void {
    this.modalEl.addClass('sfx-modal'); this.modalEl.addClass('sfx-edit');
    this.before = this.plugin.snapshot();
    this.render();
  }
  private changed(rerender = false): void { this.plugin.changed(); if (rerender) this.render(); }
  private render(): void {
    const fx = this.fx(); const el = this.contentEl; el.empty();
    if (!fx) { this.close(); return; }
    const P = this.plugin, t = this.tab;
    this.titleEl.setText('Edit effect');
    const pane = el.createDiv({ cls: 'sfx-pane' });
    const head = pane.createDiv({ cls: 'sfx-head' });
    const name = head.createEl('input', { type: 'text', value: fx.name }); name.oninput = () => { fx.name = name.value || 'Effect'; this.changed(); };
    head.createSpan({ cls: 'sfx-chip', text: SHAPE_LABEL[fx.shape] });
    const body = pane.createDiv({ cls: 'sfx-body' });
    const bottom = pane.createDiv({ cls: 'sfx-bottom' });

    // size and turn
    const sz = body.createDiv(); sz.createDiv({ cls: 'sfx-label', text: 'Size' });
    const f = sz.createDiv({ cls: 'sfx-fields sfx-flush' });
    if (fx.shape === 'wall') {
      const sc = P.scaleOf(t);
      if (fx.closed) {
        f.createSpan({ text: 'Diameter' });
        const dia = f.createEl('input', { type: 'number', value: String(fx.size) }); dia.min = '1';
        // the ring made again at the new size, about the same centre
        dia.oninput = () => {
          const v = Number(dia.value); if (!(v > 0) || !fx.points?.length) return;
          const pts = fx.points; const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
          const ring = ringPoints(v, sc, pts.length);
          fx.at = { x: fx.at.x + cx + ring[0].x, y: fx.at.y + cy + ring[0].y };
          fx.points = ring.map((p) => ({ x: p.x - ring[0].x, y: p.y - ring[0].y }));
          fx.size = v; this.changed();
        };
        f.createSpan({ text: unitLabel() });
      } else {
        f.createSpan({ cls: 'sfx-chip', text: `${Math.round(pathLength(fx.points ?? []) / pxPerFoot(sc))} ${unitLabel()} long, ${(fx.points?.length ?? 1) - 1} stretch${(fx.points?.length ?? 1) - 1 === 1 ? '' : 'es'}` });
      }
      f.createSpan({ text: 'Thickness' });
      const th = f.createEl('input', { type: 'number', value: String(fx.width ?? 1) }); th.min = '0.1'; th.step = '0.5';
      th.oninput = () => { const v = Number(th.value); if (v > 0) { fx.width = v; this.changed(); } };
      f.createSpan({ text: unitLabel() });
    } else {
    f.createSpan({ text: fx.shape === 'radius' || fx.shape === 'emanation' ? 'Radius' : fx.shape === 'cube' ? 'Side' : 'Length' });
    const size = f.createEl('input', { type: 'number', value: String(fx.size) }); size.min = '1';
    size.oninput = () => { const v = Number(size.value); if (v > 0) { fx.size = v; this.changed(); } };
    f.createSpan({ text: unitLabel() });
    }
    if (fx.shape === 'line') {
      f.createSpan({ text: 'Width' }); const w = f.createEl('input', { type: 'number', value: String(fx.width ?? square()) });
      w.oninput = () => { const v = Number(w.value); if (v > 0) { fx.width = v; this.changed(); } }; f.createSpan({ text: unitLabel() });
    }
    if (fx.shape === 'cone') {
      f.createSpan({ text: 'Angle' }); const an = f.createEl('input', { type: 'number', value: String(Math.round((fx.angle ?? CONE_ANGLE) * 100) / 100) }); an.min = '1'; an.max = '170';
      an.oninput = () => { const v = Number(an.value); if (v >= 1 && v <= 170) { fx.angle = v; this.changed(); } }; f.createSpan({ text: '°' });
    }
    if (fx.shape !== 'wall') {
      const tok = fx.token ? P.tokenOf(t, fx.token) : null;
      // aimed ones turn about their origin; spheres, auras and cubes at a point spin their animation
      const shown = () => Math.round((((aims(fx) ? placeOf(fx, tok).dir ?? 0 : (fx.spin ?? 0) + (fx.token && fx.turn ? tok?.rot ?? 0 : 0)) * 180) / Math.PI % 360 + 360) % 360);
      f.createSpan({ text: 'Turn' });
      const range = f.createEl('input', { type: 'range', value: String(shown()) }); range.min = '0'; range.max = '359'; range.step = P.settings.snap ? '15' : '1';
      const deg = f.createEl('input', { type: 'number', value: String(shown()) }); deg.step = range.step;
      const set = (v: number) => { const rot = fx.token && fx.turn ? tok?.rot ?? 0 : 0; const a = (v * Math.PI) / 180 - rot; if (aims(fx)) fx.dir = a; else fx.spin = a; this.changed(); };
      range.oninput = () => { deg.value = range.value; set(Number(range.value)); };
      deg.oninput = () => { range.value = deg.value; set(Number(deg.value) || 0); };
      f.createSpan({ text: '°' });
    }
    const lab = f.createEl('label', { cls: 'sfx-toggle' }); const last = lab.createEl('input', { type: 'checkbox' }); last.checked = fx.lasting; lab.appendText('Lasts until ended');
    last.onchange = () => { fx.lasting = last.checked; if (fx.lasting) fx.started = Date.now(); this.changed(true); };

    // its token
    const at = body.createDiv(); at.createDiv({ cls: 'sfx-label', text: 'Token' });
    const af = at.createDiv({ cls: 'sfx-fields sfx-flush' });
    if (fx.token) {
      af.createSpan({ text: `Attached to ${P.tokenName(t, fx.token)}: it moves with them` });
      const tl = af.createEl('label', { cls: 'sfx-toggle' }); const turn = tl.createEl('input', { type: 'checkbox' }); turn.checked = !!fx.turn; tl.appendText('Turns with them');
      turn.onchange = () => { const tok = P.tokenOf(t, fx.token!); if (tok) attachTo(fx, fx.token!, tok, turn.checked, tok); this.changed(true); };
      const free = af.createEl('button', { text: 'Detach' }); free.onclick = () => { detach(fx, P.tokenOf(t, fx.token!)); this.changed(true); };
    } else {
      af.createSpan({ text: 'Not attached' });
      const pick = af.createEl('button', { text: 'Attach to a token…' });
      pick.onclick = () => {
        this.close();
        P.pickToken(t, `Click the token ${fx.name} should follow`, (id) => {
          const tok = P.tokenOf(t, id); const e = this.fx();
          if (tok && e) { attachTo(e, id, tok, e.dir !== undefined, null); P.changed(); }
          new EditModal(this.app, P, this.id, t).open();
        });
      };
    }

    if (fx.shape === 'wall') wallsPicker(body, fx.blocks, fx.lasting, (b) => { if (b === 'none') delete fx.blocks; else fx.blocks = b; this.changed(true); });

    // light or darkness
    lightPicker(body, fx.light ?? null, fx.lasting, (l) => {
      if (l) fx.light = { ...l, ...(fx.light?.look && l.mode === fx.light.mode ? { look: fx.light.look } : {}) }; else delete fx.light;
      this.changed(true);
    });
    // everything else about the light, in Atlas's own light editor (what is set there stays with the spell)
    const lbox = body.querySelector<HTMLElement>('.sfx-light:last-of-type') ?? body.querySelector<HTMLElement>('.sfx-light');
    if (lbox && fx.light && fx.lasting && fx.lightIds?.length) {
      const row = lbox.createDiv({ cls: 'sfx-fields' });
      const more = row.createEl('button', { text: 'More light settings…' });
      more.title = 'Atlas’s own light editor for this spell’s light: colour, beam, intensity, softness, flicker and more';
      more.onclick = () => { this.close(); P.editAtlasLight(fx); };
      if (fx.light.look) {
        row.createSpan({ cls: 'sfx-muted', text: 'Changed in Atlas’s editor' });
        const reset = row.createEl('button', { text: 'Reset' });
        reset.onclick = () => { if (fx.light) delete fx.light.look; this.changed(true); this.render(); };
      }
    }

    // look
    lookPicker(body.createDiv(), bottom, { app: this.app, plugin: P, drawn: fx.drawn, bolt: !!fx.bolt, onCreature: !!fx.on, lasting: fx.lasting, wall: fx.shape === 'wall', name: fx.name, coneRound: !!fx.coneRound, look: fx.look, roll: fx.roll, shape: fx.shape, angle: fx.angle, size: fx.size, file: fx.file, colour: fx.colour, colour2: fx.colour2, alpha: fx.alpha, motion: fx.motion, fileQuery: this.fileQuery,
      set: (c, re) => {
        if ('motion' in c) { if (c.motion) fx.motion = c.motion; else delete fx.motion; P.refresh(fx.id); P.changed(); }
        if ('drawn' in c) { if (hasDrawn(c.drawn)) fx.drawn = { ...c.drawn }; else delete fx.drawn; P.refresh(fx.id); P.changed(); }
        if ('colour2' in c) { if (c.colour2) fx.colour2 = c.colour2; else delete fx.colour2; P.refresh(fx.id); }
        if ('alpha' in c) { if (c.alpha !== undefined) fx.alpha = c.alpha; else delete fx.alpha; P.refresh(fx.id); }
        if ('fileQuery' in c) this.fileQuery = c.fileQuery ?? '';
        if ('file' in c) { if (c.file) { fx.file = c.file; void P.ensureFile(c.file).then(() => { P.indexVault(); P.refresh(fx.id); }); } else delete fx.file; P.refresh(fx.id); }
        if (c.colour) { fx.colour = c.colour; P.refresh(fx.id); }
        this.changed(re);
      } });

    // snapping, end, done
    const foot = bottom.createDiv({ cls: 'sfx-foot' });
    const sl = foot.createEl('label', { cls: 'sfx-toggle sfx-saved' }); const snap = sl.createEl('input', { type: 'checkbox' }); snap.checked = P.settings.snap; sl.appendText('Snap to grid');
    snap.onchange = () => { void P.toggleSnap(); this.render(); };
    const end = foot.createEl('button', { text: 'End effect', cls: 'mod-warning' }); end.onclick = () => { this.plugin.commit(this.before); this.ended = true; P.end(fx.id); this.close(); };
    const done = foot.createEl('button', { text: 'Done', cls: 'mod-cta' }); done.onclick = () => this.close();
  }
  onClose(): void { if (!this.ended) this.plugin.commit(this.before); this.contentEl.empty(); }
}

class CastModal extends Modal {
  private choice: Choice | null = null;
  private name = 'Effect';
  private area: Area = { shape: 'radius', size: squares(4), from: 'point', lasting: false };
  private file: string | undefined;
  private colour = '#ff8a2a';
  private colour2: string | undefined;
  private motion: string | undefined;
  /** Combat+'s own look as chosen here (what it's made of, its forms). */
  private drawn: DrawnChoice | undefined;
  /** Its rolls as set here: null none, missing from its text. */
  private roll: RollSpec | null | undefined;
  /** What else it does (from its text, or as changed here). */
  private more: More = {};
  private alpha: number | undefined;
  private attach = false;
  private light: EffectLight | null = null;
  /** The conditions it gives the creatures inside it (names of the collection's conditions). */
  private conditions: string[] = [];
  /** How far from its caster it can be cast (game units): from its text, or as saved. */
  private range: number | undefined;
  /** How far it teleports its caster (game units); 0: it doesn't. */
  private teleport = 0;
  /** How a creature's ability moves it (no area of its own): how far, and what it does after. */
  private walk: Walk | null = null;
  /** Whether the move was changed here (kept when saved; else read from its text each time). */
  private walkSet = false;
  /** What the spell's text gives now (kept with its choices, to tell which the DM changed). */
  private readNow: ReadNow | undefined;
  /** The sections opened or closed by hand, kept while the window is open. */
  private opened = new Set<string>();
  private closed = new Set<string>();
  /** Atlas's look for its area (fire, frost…); '': none. */
  private look: AreaLook | '' = '';
  /** Its Atlas area's other choices: how it's drawn, its light, walls, players, how it's placed. */
  private atlas: AtlasChoices = {};
  /** Cast from a statblock: its creature is the caster. */
  casterToken: string | undefined;
  /** Opened for one of Atlas's own areas: the spell goes on it (its animation, conditions…), where it lies. */
  forArea: { tab: Tab; id: string } | undefined;
  private query = '';
  private fileQuery = '';
  private saved = '';
  private listScroll = 0;
  /** The list's groups that are folded shut. */
  private folded = new Set<string>();
  constructor(app: App, private readonly plugin: AtlasSpellEffects) { super(app); }

  onOpen(): void {
    this.modalEl.addClass('sfx-modal'); this.modalEl.addClass('sfx-cast');
    this.titleEl.setText('Cast a spell effect');
    if (this.choice) { this.render(); return; }      // opened with a spell already picked
    const last = this.plugin.last;
    if (last) { const c = this.plugin.choices().find((x) => x.name === last.name); if (c) void this.pick(c); else this.render(); } else this.render();
  }

  /** A spell picked: as it was saved, or what its text says (and the best animation for it). */

  async pick(c: Choice | null): Promise<void> {
    this.choice = c; this.saved = '';
    this.readNow = undefined;
    const P = this.plugin;
    this.colour2 = undefined; this.alpha = undefined; this.motion = undefined; this.drawn = undefined; this.roll = undefined;
    if (c?.stored) {
      const st = c.stored;
      this.name = st.name; this.area = { ...st.area }; this.file = st.file; this.colour = st.colour ?? this.colour; this.attach = !!st.attach;
      this.colour2 = st.colour2; this.alpha = st.alpha; this.motion = st.motion; this.drawn = st.drawn ? { ...st.drawn } : undefined; this.roll = st.roll === undefined ? undefined : st.roll && structuredClone(st.roll);
      this.light = st.light !== undefined ? st.light : lightOf(c.entry ?? null, this.area);
      this.conditions = st.conditions ?? spellConditions(c.entry ?? null, P.conditionNames());
      this.range = st.range ?? (c.entry ? rangeOf(c.entry) ?? undefined : undefined);
      this.teleport = st.teleport ?? (c.entry ? teleportOf(c.entry) ?? 0 : 0);
      { const read = c.entry ? moreOf(c.entry, this.area) : {}; this.more = st.more ? { ...st.more, ...(read.steps ? { steps: read.steps } : {}) } : read; }
      this.atlas = { ...(st.atlas ?? {}) };
      this.look = st.look !== undefined ? ((AREA_LOOKS as readonly string[]).includes(st.look) ? st.look as AreaLook : '') : lookOf(c.entry ?? null) ?? '';
      this.saved = `Saved in ${st.path}`;
    } else if (c) {
      const entry = await P.noteEntry(c);
      // (a Touch spell with a look of its own on a creature, its text naming a weapon or the like, not a creature:
      // Magic Weapon, Shillelagh: on the creature you click, not a spot placed by hand)
      const touchMark = entry && /^touch/i.test(String(entry.range ?? '').trim()) && markOf(entry.name) > 0;
      const a = entry ? areaOf(entry) ?? targetOf(entry) ?? (touchMark ? { shape: 'emanation' as const, size: 0, from: 'caster' as const, target: 'on' as const, lasting: !/^instant/i.test(String(entry.duration ?? '')) } : fallbackArea(entry)) : null;
      // an ability: its saved preset (by name, for every statblock), with this statblock's own shape and size
      const preset = c.ability ? P.settings.abilities[P.abilityKey(c.name)] : undefined;
      let r = entry ? inUnitsNow(preset ?? P.settings.remember[entry.key]) : undefined;
      // (one given its button by hand: what was saved is its shape and size; its text names none)
      if (preset && r && a && !preset.own) {
        const same = r.shape === a.shape;
        r = { ...r, shape: a.shape, size: a.size, from: a.from };
        delete r.width; delete r.ring; delete r.round; delete r.target; delete r.self;
        if (!same) { delete r.angle; delete r.blocks; }
        if (a.target) r.target = a.target;
        if (a.self) r.self = true;
      }
      if (preset) this.saved = 'Saved ability';
      this.name = c.name;
      this.area = { shape: r?.shape ?? a?.shape ?? 'radius', size: r?.size ?? a?.size ?? squares(4), ...((r?.width ?? a?.width) ? { width: r?.width ?? a?.width } : {}), ...(r?.angle ? { angle: r.angle } : {}), from: r?.from ?? a?.from ?? 'point', lasting: r?.lasting ?? a?.lasting ?? false,
        ...((r?.ring ?? a?.ring) ? { ring: r?.ring ?? a?.ring } : {}), ...(r?.round ? { round: true } : {}), ...((r?.blocks ?? a?.blocks) ? { blocks: r?.blocks ?? a?.blocks } : {}), ...((r ? r.target : a?.target) ? { target: (r ? r.target : a?.target)! } : {}), ...((r ? r.self : a?.self) ? { self: true } : {}), ...((r?.sticks ?? a?.sticks) ? { sticks: true } : {}) };
      if (this.area.target === 'on' && !r) this.area.size = a?.size ?? 0;
      // D&D 5e: the JB2A free pack's best fit for the spell (its own, else by what it is); other systems: by its name
      // the BLFX style: BLFX's animation where it has one that fits
      // (a pack's animation remembered from casting it with the other of the JB2A and BLFX styles: picked again for
      // this one; one saved by hand stays)
      const stale = !preset && !!r?.file && P.isPack(r.file) && (r.styleWas ?? 'jb2a>blfx') !== P.packSig();
      this.file = entry?.plain && entry.plain !== 'heal' ? undefined : r && !stale ? r.file : P.spellFile(c.name, entry?.descFull ?? entry?.desc, entry?.school, this.area)?.path;
      // a plain attack, animated (Settings → Animations for attacks): from the attacker to the target, its weapon's
      // swing or shot (a magical one, its damage type's bolt), else the default for melee or ranged
      // (one saved for it, Edit animation… then Save: that one, for every statblock's attack of this name)
      if (entry?.plain === 'attack' && P.settings.attackAnims) {
        const text = entry.descFull ?? entry.desc ?? '';
        const spec = rollSpecOf(text);
        const ranged = !!spec && (!!spec.ranged || (spec.short !== undefined && spec.reach === undefined));
        this.area = { shape: 'line', size: squares(6), width: square(), from: 'caster', lasting: false, target: 'bolt' };
        const bolt = this.area;
        this.file = r?.file ?? P.attackFileFor(c.name, text, ranged, bolt)?.path;
      }
      if (r?.colour) this.colour = r.colour;
      this.colour2 = r?.colour2; this.alpha = r?.alpha; this.motion = r?.motion; this.drawn = r?.drawn ? { ...r.drawn } : undefined; this.roll = r?.roll === undefined ? undefined : r.roll && structuredClone(r.roll);
      // no animation (none fits, or JB2A's are off): drawn in what it's made of (Fire Bolt orange and flickering,
      // Ray of Frost pale blue), else its school's colours
      if (!this.file && !r?.colour) { const pal = paletteOf(c.name, entry?.descFull ?? entry?.desc, entry?.school); if (pal) { this.colour = pal.colour; this.colour2 = r?.colour2 ?? pal.colour2; this.motion = r?.motion ?? (pal.motion || undefined); } }
      this.attach = false;
      // what its text gives now; a choice the DM never changed is read from it again
      const readMore = entry ? moreOf(entry, this.area) : {};
      { const { steps, ...rest } = readMore; void steps; this.readNow = { more: rest, conditions: spellConditions(entry, P.conditionNames()), teleport: entry ? teleportOf(entry) ?? 0 : 0, light: lightOf(entry, this.area), look: lookOf(entry) ?? '' }; }
      if (r) r = settled(r, this.readNow);
      this.light = r && r.light !== undefined ? r.light : this.readNow.light;
      this.conditions = r?.conditions ?? spellConditions(entry, P.conditionNames());
      this.range = entry ? rangeOf(entry) ?? undefined : undefined;
      this.teleport = r?.teleport ?? (entry ? teleportOf(entry) ?? 0 : 0);
      // a creature's ability that moves it: on its own ("moves up to half its Speed, and it makes one Rend attack"),
      // or with its area or save before or after ("Each creature within 10 feet… then fly up to half its flying
      // speed"); one that teleports it, with the attack it makes after ("…and it makes one Lashing Maw attack")
      const said = String(entry?.descFull ?? '');
      const then = entry?.ability && this.teleport > 0 ? thenOf(said) : null;
      this.walk = entry?.ability && !this.teleport ? walkOf(said) : then ? { then: then.then, ...(then.count > 1 ? { count: then.count } : {}), first: true } : null;
      this.walkSet = r?.walk !== undefined;
      if (r?.walk !== undefined) this.walk = r.walk;
      this.more = r?.more ? { ...r.more, ...(readMore.steps ? { steps: readMore.steps } : {}) } : readMore;
      this.atlas = { ...(r?.atlas ?? {}) };
      this.look = r?.look !== undefined ? ((AREA_LOOKS as readonly string[]).includes(r.look) ? r.look as AreaLook : '') : lookOf(entry) ?? '';
    } else {
      this.name = 'Effect'; this.light = null; this.conditions = []; this.range = undefined; this.teleport = 0; this.look = ''; this.atlas = {}; this.more = {};
    }
    this.render();
  }

  private render(): void {
    const el = this.contentEl; el.empty();
    const grid = el.createDiv({ cls: 'sfx-castwin' });
    const sideEl = grid.createDiv({ cls: 'sfx-side' });
    this.renderSide(sideEl);
    this.renderPane(grid.createDiv({ cls: 'sfx-pane' }));
    // the list keeps its place when the window is drawn again
    const list = sideEl.querySelector('.sfx-list');
    if (list) { list.scrollTop = this.listScroll; list.addEventListener('scroll', () => { this.listScroll = list.scrollTop; }); }
  }

  /** The creature abilities' group starts folded (there can be hundreds), once. */
  private openedAbilities = false;

  private renderSide(side: HTMLElement): void {
    const P = this.plugin;
    side.createDiv({ cls: 'sfx-side-title', text: 'Cast a spell effect' });
    const sb = side.createDiv({ cls: 'sfx-search' });
    setIcon(sb.createSpan({ cls: 'sfx-search-icon' }), 'search');
    const q = sb.createEl('input', { type: 'search', placeholder: 'Search spells and abilities…', value: this.query });
    const list = side.createDiv({ cls: 'sfx-list' });
    const fill = () => {
      list.empty();
      const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
      const all = P.choices().filter((c) => words.every((w) => c.name.toLowerCase().includes(w)));
      const stored = all.filter((c) => c.source === 'stored');
      // without a search: the spells you stored, then the ones whose text names an area
      const rest = all.filter((c) => c.source !== 'stored' && (words.length || (c.entry && areaOf(c.entry)))).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })).slice(0, 80);
      // a group: a header that folds it (Atlas's library sections), then its rows
      const group = (name: string, count: number): HTMLElement | null => {
        const shut = this.folded.has(name) && !words.length;
        const h = list.createDiv({ cls: 'sfx-group' + (shut ? ' is-shut' : '') });
        setIcon(h.createSpan({ cls: 'sfx-chev' }), 'chevron-down');
        h.createSpan({ text: name });
        h.createSpan({ cls: 'sfx-count', text: String(count) });
        h.onclick = () => { if (this.folded.has(name)) this.folded.delete(name); else this.folded.add(name); fill(); };
        return shut ? null : list.createDiv({ cls: 'sfx-rows' });
      };
      const row = (into: HTMLElement, cls: string, icon: string, name: string, note: string, on: boolean, click: () => void) => {
        const it = into.createDiv({ cls: 'sfx-item ' + cls + (on ? ' is-on' : '') });
        setIcon(it.createSpan({ cls: 'sfx-star' }), icon);
        it.createSpan({ cls: 'sfx-name', text: name });
        it.createEl('small', { text: note });
        it.onclick = click;
      };
      const item = (g: HTMLElement, c: Choice) => {
        const a = c.stored ? c.stored.area : c.entry ? areaOf(c.entry) : null;
        row(g, c.source === 'stored' ? 'sfx-saved-row' : '', c.source === 'stored' ? 'star' : 'wand-2', c.name, a ? (a.target === 'bolt' ? 'bolts' : a.target === 'on' ? (a.self ? 'on the caster' : 'on creatures') : describe(a).replace(' around the caster', a.shape === 'emanation' ? ' around' : '')) : c.source === 'note' ? 'note' : '', this.choice?.key === c.key, () => { void this.pick(c); });
      };
      // the spells cast last (without a search), newest first
      const recent = words.length ? [] : P.settings.recent.map((r) => all.find((c) => c.key === r.key) ?? all.find((c) => c.name.toLowerCase() === r.name.toLowerCase())).filter((c, i, a): c is Choice => !!c && a.indexOf(c) === i);
      if (recent.length) { const g = group('Recent', recent.length); if (g) for (const c of recent) item(g, c); }
      if (stored.length) { const g = group('Saved spells', stored.length); if (g) for (const c of stored) item(g, c); }
      if (rest.length) { const g = group(words.length ? 'Other spells' : 'Spells with an area', rest.length); if (g) for (const c of rest) item(g, c); }
      // creatures' abilities, apart from the spells: each named for itself, its creature beside it
      const abil = P.abilityChoices.filter((c) => words.every((w) => c.name.toLowerCase().includes(w) || (c.owner ?? '').toLowerCase().includes(w)));
      if (abil.length) {
        if (!words.length && !this.folded.has('Creature abilities') && !this.openedAbilities) { this.folded.add('Creature abilities'); this.openedAbilities = true; }
        const g = group('Creature abilities', abil.length);
        if (g) for (const c of abil.slice(0, 400)) {
          const a = c.entry ? areaOf(c.entry) : null;
          row(g, 'sfx-ability-row', 'swords', c.name, [a ? describe(a) : '', c.owner ?? ''].filter(Boolean).join(' · '), this.choice?.key === c.key, () => { void this.pick(c); });
        }
      }
      const own = list.createDiv({ cls: 'sfx-rows' });
      row(own, 'sfx-own', 'plus', 'An effect of your own', '', this.choice === null, () => { void this.pick(null); });
      if (!all.length && words.length && !abil.length) list.createDiv({ cls: 'sfx-empty', text: 'No spell or ability by that name.' });
    };
    q.oninput = () => { this.query = q.value; fill(); };
    fill();
    window.setTimeout(() => q.focus(), 0);
  }

  private renderPane(pane: HTMLElement): void {
    const P = this.plugin;
    // head: name, where it comes from, its card art
    const head = pane.createDiv({ cls: 'sfx-head' });
    const img = this.choice?.stored?.image ? this.app.vault.getAbstractFileByPath(this.choice.stored.image) : null;
    if (img instanceof TFile) { const i = head.createEl('img', { cls: 'sfx-card' }); i.src = this.app.vault.getResourcePath(img); }
    const ht = head.createDiv({ cls: 'sfx-head-text' });
    if (this.choice) ht.createEl('h3', { text: this.name });
    else { const n = ht.createEl('input', { type: 'text', value: this.name, placeholder: 'Name' }); n.oninput = () => { this.name = n.value || 'Effect'; }; }
    const acts = head.createDiv({ cls: 'sfx-head-actions' });
    ht.createSpan({ cls: 'sfx-chip', text: this.choice?.ability ? (P.settings.abilities[P.abilityKey(this.name)] ? 'Saved ability' : 'Ability') : this.choice?.source === 'stored' ? 'Saved' : this.choice?.source === 'note' ? 'Spell note' : 'Your own effect' });

    // what it does, in a line under its name
    ht.createDiv({ cls: 'sfx-head-sum', text: this.summary() });

    // the settings scroll, in sections; the buttons stay in view below them
    const body = pane.createDiv({ cls: 'sfx-body sfx-cards' });
    const bottom = pane.createDiv({ cls: 'sfx-bottom' });
    // a section: its title and what it's set to; the area and the look always open, the rest folded unless set
    const sec = (id: string, title: string, val: string, set: boolean, always = false): HTMLElement => {
      const d = body.createEl('details', { cls: 'sfx-sec' + (set ? ' is-set' : '') + (always ? ' is-main' : '') });
      d.open = always || this.opened.has(id) || (set && !this.closed.has(id));
      d.ontoggle = () => { if (always) { d.open = true; return; } if (d.open) { this.opened.add(id); this.closed.delete(id); } else { this.opened.delete(id); this.closed.add(id); } };
      const sm = d.createEl('summary');
      sm.createSpan({ cls: 'sfx-sec-title', text: title });
      if (val) sm.createSpan({ cls: 'sfx-sec-val', text: val });
      return d.createDiv({ cls: 'sfx-sec-body' });
    };
    const drop = (el: HTMLElement) => { if (!el.querySelector('button, input, select, .setting-item')) el.closest('details')?.remove(); };
    // (an ability that only moves its creature: its move first, its area folded away)
    const onlyMoves = !!this.walk && !!this.choice?.entry?.key.endsWith(':move') && !(this.teleport > 0);
    const moveSec = (): void => {
      const moves = this.teleport > 0 ? `Teleports up to ${this.teleport} ${unitLabel()}` : this.walk ? this.walkText() : '';
      const mv = sec('move', 'Movement', moves || 'None', !!moves, onlyMoves);
      this.teleportPicker(mv);
      this.walkPicker(mv);
    };
    if (onlyMoves) moveSec();
    // area
    const area = onlyMoves ? sec('area', 'Area', 'None: it only moves', false) : sec('area', 'Area', '', true, true);
    const seg = area.createDiv({ cls: 'sfx-seg sfx-seg-wide' });
    const chosen: AreaChoice = this.area.target === 'on' ? 'on' : this.area.shape;
    for (const [c, label] of AREA_CHOICES) {
      const b = seg.createEl('button', { text: label, cls: chosen === c ? 'is-on' : '' });
      if (c === 'on') {
        b.title = 'The effect plays on a creature, round its token (Shield, Bless, Hold Person): on the caster, or on each creature you click';
        b.onclick = () => { this.area = { ...this.area, shape: 'emanation', from: 'caster', target: 'on', size: 0 }; this.render(); };
        continue;
      }
      const k = c;
      b.onclick = () => { if (this.area.target === 'on') { delete this.area.target; delete this.area.self; if (!this.area.size) this.area.size = squares(2); } this.area = { ...this.area, shape: k, from: k === 'radius' || k === 'cube' ? this.area.from : k === 'wall' ? 'point' : 'caster' }; if (k === 'line' && !this.area.width) this.area.width = square(); if (k === 'wall' && !this.area.width) this.area.width = fromFeet(1); if (k === 'wall' && this.area.lasting === false) this.area.lasting = true; if (this.area.target && !((k === 'line' && this.area.target === 'bolt') || (k === 'emanation' && this.area.target === 'on'))) delete this.area.target; this.render(); };
    }
    const f = area.createDiv({ cls: 'sfx-fields' });
    const fo = area.createDiv({ cls: 'sfx-fields sfx-opts' });
    const lab = (t: string) => f.createSpan({ text: t });
    if (this.area.shape === 'wall') {
      const ws = f.createDiv({ cls: 'sfx-seg' });
      for (const [k, t] of [[false, 'Straight'], [true, 'Ring']] as const) {
        const b = ws.createEl('button', { text: t, cls: !!this.area.round === k ? 'is-on' : '' });
        b.onclick = () => { this.area.round = k || undefined; if (!k) delete this.area.round; if (k && !this.area.ring) this.area.ring = squares(4); this.render(); };
      }
    }
    if (this.area.shape === 'wall' && this.area.round) {
      lab('Diameter');
      const dia = f.createEl('input', { type: 'number', value: String(this.area.ring ?? squares(4)) }); dia.min = '1';
      dia.onchange = () => { this.area.ring = Math.max(1, Number(dia.value) || this.area.ring || squares(4)); };
      lab(unitLabel());
    } else {
      if (this.area.target === 'bolt') lab('From the caster to each target');
      else {
      if (this.area.target === 'on') {
        const who = f.createDiv({ cls: 'sfx-seg' });
        for (const [k, t] of [[true, 'The caster'], [false, 'Each creature you click']] as const) {
          const b = who.createEl('button', { text: t, cls: !!this.area.self === k ? 'is-on' : '' });
          b.onclick = () => { if (k) this.area.self = true; else delete this.area.self; this.render(); };
        }
      }
      lab(this.area.target === 'on' ? 'Reaching' : this.area.shape === 'radius' || this.area.shape === 'emanation' ? 'Radius' : this.area.shape === 'cube' ? 'Side' : this.area.shape === 'wall' ? 'Up to' : 'Length');
      const size = f.createEl('input', { type: 'number', value: String(this.area.size) }); size.min = this.area.target === 'on' ? '0' : '1';
      size.onchange = () => { const v = Number(size.value); this.area.size = this.area.target === 'on' ? Math.max(0, Number.isFinite(v) ? v : 0) : Math.max(1, v || this.area.size); };
      }
      lab(this.area.shape === 'wall' ? `${unitLabel()} long` : this.area.target === 'on' ? `${unitLabel()} past its space` : unitLabel());
    }
    if (this.area.shape === 'wall') {
      lab('Thickness'); const w = f.createEl('input', { type: 'number', value: String(this.area.width ?? 1) }); w.min = '0.1'; w.step = '0.5';
      w.onchange = () => { this.area.width = Math.max(0.1, Number(w.value) || 1); }; lab(unitLabel());
    }
    if (this.area.shape === 'line') {
      lab('Width'); const w = f.createEl('input', { type: 'number', value: String(this.area.width ?? square()) }); w.onchange = () => { this.area.width = Math.max(0.1, Number(w.value) || square()); }; lab(unitLabel());
    }
    if (this.area.shape === 'cone') {
      lab('Angle');
      const an = f.createEl('input', { type: 'number', value: String(Math.round((this.area.angle ?? P.coneAngle()) * 100) / 100) }); an.min = '1'; an.max = '170'; an.step = '1';
      an.title = 'The cone’s angle at its point. The default (in the settings) suits your game: 53° is 5e’s (as wide as it is long), 90° Pathfinder’s';
      an.onchange = () => { const v = Number(an.value); if (v >= 1 && v <= 170) this.area.angle = v; else { delete this.area.angle; an.value = String(P.coneAngle()); } this.render(); };
      lab('°');
    }
    if (this.area.shape === 'radius' || this.area.shape === 'cube') {
      const o = f.createDiv({ cls: 'sfx-seg' });
      for (const [k, t] of [['point', 'At a point'], ['caster', 'From the caster']] as const) {
        const b = o.createEl('button', { text: t, cls: this.area.from === k ? 'is-on' : '' });
        b.onclick = () => { this.area.from = k; this.render(); };
      }
    }
    const toggle = (text: string, on: boolean, set: (v: boolean) => void, title = '') => {
      const l = fo.createEl('label', { cls: 'sfx-toggle' }); if (title) l.title = title;
      const c = l.createEl('input', { type: 'checkbox' }); c.checked = on; c.onchange = () => set(c.checked); l.appendText(text);
    };
    if (this.area.shape === 'line') {
      toggle('A bolt at creatures (click each)', this.area.target === 'bolt', (v) => {
        if (v) this.area.target = 'bolt'; else delete this.area.target;
        this.render();
      }, 'Click each target token after casting: it shoots to it from the caster');
    }
    if (this.area.target !== 'bolt') toggle('Lasts until ended', this.area.lasting, (v) => { this.area.lasting = v; this.render(); });
    // (Slow, Fear, Hypnotic Pattern: the area only picks who it touches; the spell stays on them)
    if (!this.area.target && !this.area.lasting) toggle('Stays on those it affects', !!this.area.sticks, (v) => { if (v) this.area.sticks = true; else delete this.area.sticks; this.render(); }, 'The area shows as it’s cast, then the spell stays on each creature that fails its save, till you end it on them');
    toggle('Snap to grid', P.settings.snap, () => { void P.toggleSnap(); }, 'Areas land on the grid (where: in Combat+’s settings), sizes go in whole squares (Alt: the other way)');
    if (!this.area.target && (this.area.shape === 'cone' || this.area.shape === 'line' || (this.area.shape === 'cube' && this.area.from === 'caster') || (this.area.shape === 'radius' && this.area.from === 'caster'))) {
      toggle('Follows the caster', this.attach, (v) => { this.attach = v; }, 'It moves with the caster’s token (a beholder’s eye, a breath that stays)');
    }

    if (this.area.shape === 'wall') wallsPicker(area, this.area.blocks, this.area.lasting, (b) => { this.area.blocks = b; this.render(); });

    // how it looks: its animation, its colours
    const lookBox = sec('look', 'Look', '', true, true);

    // the rest, folded: each says what it's set to
    const m = this.more;
    if (!onlyMoves) moveSec();
    const li = sec('light', 'Light', this.light?.mode === 'light' ? `Bright ${this.light.bright}, dim ${this.light.dim} ${unitLabel()}` : this.light?.mode === 'darkness' ? 'Magical darkness' : 'None', !!this.light);
    lightPicker(li, this.light, this.area.lasting, (l) => { this.light = l; this.render(); });
    // (an instant spell's too: they go on as it's cast and stay; a bolt's on the one it hits)
    {
      const rs = this.rollNow();
      const ro = sec('rolls', 'Rolls', `${this.roll === undefined ? 'From its text: ' : ''}${rollSummary(rs)}`, this.roll !== undefined);
      this.rollPicker(ro);
      const co = sec('conds', 'Conditions', this.conditions.length ? this.conditions.join(', ') : 'None', this.conditions.length > 0);
      this.conditionsPicker(co);
    }
    const also = [m.push ? `${m.push > 0 ? 'Pushes' : 'Pulls'} ${Math.abs(m.push)} ${unitLabel()}` : '', (m.count ?? 1) > 1 ? `${m.count} of them` : '', m.chain ? `Leaps to ${m.chain} more` : '', m.summon ? 'A thing to move' : '', m.summons ? (m.summons.names?.length ? `Summons ${m.summons.names.join(', ')}` : 'Summons creatures') : '', m.terrain ? 'Difficult terrain' : ''].filter(Boolean).join(' · ');
    const al = sec('also', 'Also', also || 'Nothing else', !!also);
    this.morePicker(al); drop(al);
    if (this.area.target !== 'bolt' && this.area.target !== 'on' && this.area.shape !== 'wall') {
      const draw = this.atlas.draw === 'area' ? 'Atlas’s area only' : this.atlas.draw === 'animation' ? 'Animation only' : 'Animation over Atlas’s area';
      const at = sec('atlas', 'Atlas area', draw, !!this.atlas.draw || !!this.atlas.hidden || !!this.atlas.tool);
      this.atlasPicker(at); drop(at);
    }

    lookPicker(lookBox.createDiv(), lookBox.createDiv({ cls: 'sfx-look-colours' }), { app: this.app, plugin: P, drawn: this.drawn, bolt: this.area.target === 'bolt', onCreature: this.area.target === 'on', lasting: this.area.lasting, wall: this.area.shape === 'wall', name: this.name === 'Effect' ? '' : this.name, coneRound: P.coneRound(), look: this.look || undefined, roll: rollSpecOf(this.choice?.entry?.descFull ?? this.choice?.entry?.desc) ?? undefined, shape: this.area.shape, angle: this.area.angle ?? P.coneAngle(), size: this.area.size, file: this.file, colour: this.colour, colour2: this.colour2, alpha: this.alpha, fileQuery: this.fileQuery,
      set: (c, re) => {
        if ('file' in c) this.file = c.file;
        if (c.colour !== undefined) this.colour = c.colour;
        if ('colour2' in c) this.colour2 = c.colour2;
        if ('motion' in c) this.motion = c.motion;
        if ('drawn' in c) this.drawn = hasDrawn(c.drawn) ? c.drawn : undefined;
        if ('alpha' in c) this.alpha = c.alpha;
        if (c.fileQuery !== undefined) this.fileQuery = c.fileQuery;
        if (re) this.render();
      } });

    // go
    const foot = bottom.createDiv({ cls: 'sfx-foot' });
    foot.createSpan({ cls: 'sfx-saved', text: this.saved });
    // saving: one kind of thing, a saved spell (kept in a note's effect-… properties)
    const st = this.choice?.stored;
    const look = () => ({ area: { ...this.area }, file: this.file, colour: this.colour, colour2: this.colour2, motion: this.motion, more: this.kept(), alpha: this.alpha, attach: this.attach, light: this.light, range: this.range, conditions: [...this.conditions], teleport: this.teleport, look: this.look, atlas: { ...this.atlas }, drawn: hasDrawn(this.drawn) ? { ...this.drawn } : undefined, roll: this.roll === undefined ? undefined : this.roll && structuredClone(this.roll) });
    const keep = async (btn: { disabled: boolean }, c: { name: string; stored?: StoredSpell; entry?: SpellEntry; notePath?: string }, menu: boolean | undefined) => {
      btn.disabled = true;
      try {
        const path = await P.storeSpell(c, { ...look(), menu });
        this.choice = P.choices().find((x) => x.stored?.path === path) ?? this.choice; this.saved = `Saved in ${path}`;
        this.render();
      } catch (e) { new Notice('Combat+: could not save it (' + (e instanceof Error ? e.message : String(e)) + ')'); btn.disabled = false; }
    };
    if (st) {
      const own = P.ownNote(st.path);
      const del = acts.createEl('button', { cls: 'clickable-icon sfx-icon-btn sfx-danger', attr: { 'aria-label': 'Delete saved spell' } }); setIcon(del, 'trash-2');
      del.title = own ? `Deletes this saved spell (its note, ${st.path}, goes to the bin)` : `Takes this spell’s saved settings off its note (${st.path}); it is cast from its text again`;
      del.onclick = () => new ConfirmModal(this.app, `Delete “${st.name}”?`,
        own ? `Its note, ${st.path}, goes to Obsidian’s bin (you can get it back from there).`
          : `Its saved settings come off its note, ${st.path}. The note itself stays as it is, and the spell is cast from its text again.`,
        'Delete', async () => {
          await P.forgetSpell(st); this.saved = `Deleted “${st.name}”`;
          this.choice = own ? null : P.choices().find((x) => x.notePath === st.path && !x.stored) ?? null;
          if (this.choice) await this.pick(this.choice); else this.render();
        }).open();
      // in ✨'s menu: a star, filled when it is
      const mc = acts.createEl('button', { cls: 'clickable-icon sfx-icon-btn' + (st.menu ? ' is-on' : ''), attr: { 'aria-label': st.menu ? 'In the ✨ menu (click to take it off)' : 'Add to the ✨ menu, to cast in one click' } });
      setIcon(mc, 'star');
      mc.onclick = () => { void keep(mc, { name: st.name, stored: st }, !st.menu); };
      acts.prepend(mc);
    }
    if (this.choice?.ability) {
      // an ability (not a spell): a preset by its name, kept with the add-on's settings, for every statblock that has it
      const k = P.abilityKey(this.name);
      if (P.settings.abilities[k]) {
        const del = acts.createEl('button', { cls: 'clickable-icon sfx-icon-btn sfx-danger', attr: { 'aria-label': 'Delete saved ability' } }); setIcon(del, 'trash-2');
        del.title = `Deletes what’s saved for ${this.name}; it’s read from each statblock’s text again`;
        del.onclick = () => new ConfirmModal(this.app, `Delete “${this.name}”?`, 'Its saved animation, colours and choices go. The ability stays in its statblocks, read from their text.', 'Delete', async () => {
          delete P.settings.abilities[k]; delete P.settings.remember[this.choice?.entry?.key ?? ''];
          await P.save(); P.relink(); const c = this.choice; await this.pick(c); this.saved = `Deleted “${this.name}”`; this.render();
        }).open();
      }
      const own = !!this.choice.entry?.key.endsWith(':own');
      const store = foot.createEl('button', { text: P.settings.abilities[k] ? 'Save changes' : own ? 'Save its button' : 'Save' });
      store.title = `From now on, ${this.name} looks like this in every statblock that has it (its shape and size still come from each statblock). Saved as an ability, not a spell.`;
      store.onclick = async () => { P.settings.abilities[k] = { ...this.memo(), ...(own ? { own: true } : {}) }; await P.save(); if (own) P.relink(); this.saved = own ? 'Saved: it has a Use button now' : 'Saved ability'; this.render(); };
    }
    const sp = this.choice?.ability ? createEl('button') : foot.createEl('button', { text: 'Save as new…' });
    sp.title = `Keeps all of this as a spell of its own, under a new name (a note in ${P.storageFolder()}): a blue Fireball, a small Darkness…`;
    sp.onclick = () => new NameModal(this.app, this.choice ? `${this.name} (${describe(this.area)})` : this.name, async (name) => {
      await keep(sp, { name, ...(this.choice?.entry ? { entry: this.choice.entry } : {}) }, true);
    }).open();
    const target = st?.path ?? this.choice?.notePath;
    const store = this.choice?.ability ? createEl('button') : foot.createEl('button', { text: st ? 'Save changes' : 'Save' });
    store.title = target ? `From now on, ${this.name} is cast like this (kept in ${target}, as its effect-… properties)` : `Keeps this as a spell of your own: a note in ${P.storageFolder()}`;
    store.onclick = () => { void keep(store, { name: this.name, ...(st ? { stored: st } : {}), ...(this.choice?.entry ? { entry: this.choice.entry } : {}), ...(this.choice?.notePath ? { notePath: this.choice.notePath } : {}) }, st ? st.menu : !this.choice); };
    const go = foot.createEl('button', { cls: 'mod-cta', text: 'Place on the map' });
    go.onclick = async () => {
      go.disabled = true;
      const p = await this.pending();
      this.close();
      if (this.forArea) P.animateArea(p, this.forArea.tab, this.forArea.id);
      else P.place(p, this.casterToken);
    };
  }

  /** What's set up now, to be shown (nothing fetched, nothing remembered). */
  view(): { name: string; area: Area; file: string | undefined; colour: string; look: string } {
    return { name: this.name, area: { ...this.area }, file: this.file, colour: this.colour, look: this.look };
  }

  /** The choices made here, to be remembered. */
  memo(): Remembered {
    return { ...(this.readNow ? { read: this.readNow } : {}), styleWas: this.plugin.packSig(), unit: unitNow(), more: this.kept(), ...(hasDrawn(this.drawn) ? { drawn: { ...this.drawn } } : {}), ...(this.roll !== undefined ? { roll: this.roll && structuredClone(this.roll) } : {}), ...(this.motion ? { motion: this.motion } : {}), ...(this.file ? { file: this.file } : {}), colour: this.colour, ...(this.colour2 ? { colour2: this.colour2 } : {}), ...(this.alpha ? { alpha: this.alpha } : {}), shape: this.area.shape, size: this.area.size, ...(this.area.width ? { width: this.area.width } : {}), ...(this.area.angle ? { angle: this.area.angle } : {}), from: this.area.from, lasting: this.area.lasting, ...(this.area.sticks ? { sticks: true } : {}), light: this.light, ...(this.area.ring ? { ring: this.area.ring } : {}), ...(this.area.round ? { round: true } : {}), ...(this.area.blocks ? { blocks: this.area.blocks } : {}), ...(this.area.target ? { target: this.area.target } : {}), ...(this.area.self ? { self: true } : {}), conditions: [...this.conditions], teleport: this.teleport, ...(this.walkSet ? { walk: this.walk } : {}), look: this.look, atlas: { ...this.atlas } };
  }

  /** What is set up now, ready to place (its animation fetched first; a spell's choices remembered). */
  async pending(): Promise<Pending> {
      const P = this.plugin;
      if (!(await P.ensureFile(this.file))) this.file = undefined;
      P.indexVault();
      const key = this.choice?.entry?.key ?? this.choice?.key ?? 'effect';
      if (this.choice && !this.choice.stored) P.remember(key, this.memo());
      const range = this.range;
      // (a spell that stays on those it affects, animated: the pack's animation for a creature, for each of them)
      let stickFile: string | undefined;
      if (this.area.sticks && !this.area.lasting && this.file) {
        const f = fiveEFile(this.name, this.choice?.entry?.descFull ?? this.choice?.entry?.desc, this.choice?.entry?.school, { shape: 'emanation', size: 0, from: 'caster', lasting: true, target: 'on' }, P.files);
        if (f && await P.ensureFile(f.path)) { stickFile = f.path; P.indexVault(); }
      }
      // (as set in its window, or read from its text)
      const spec = this.roll === null ? null : this.roll ? structuredClone(this.roll) : rollSpecOf(this.choice?.entry?.descFull ?? this.choice?.entry?.desc);
      if (spec) {
        const lv = Number(this.choice?.entry?.level);
        if (lv > 0 && lv <= 9 && !(this.roll && this.roll.level)) { spec.level = lv; if (spec.after) spec.after.level ??= lv; }
        // (Pathfinder 2e: its rank, up to 10; a cantrip's is its caster's, when cast)
        if (spec.pf && !(this.roll && this.roll.pf)) { if (lv > 0 && lv <= 10) { spec.pf.rank = lv; spec.level = lv; } else if (lv === 0 || this.choice?.entry?.level === 0) spec.pf.cantrip = true; }
        if (spec.after) spec.after.spell = !this.choice?.ability;
        spec.spell = !this.choice?.ability;
        // which spell it is, for the caster's damage bonuses (Empowered Evocation: an Evocation spell)
        if (!this.choice?.ability) { spec.spellName = this.choice?.name; if (this.choice?.entry?.school) spec.school = this.choice.entry.school; if (lv === 0 || (this.choice?.entry?.level !== undefined && Number(this.choice.entry.level) === 0)) spec.cantrip = true; }
        // a magic weapon's attack: "+2 Greatsword", "Frost Brand (Very Rare)", "magic weapon" in its text
        if (this.choice?.entry?.plain === 'attack' && /(?:^|\s)\+\d\b|\((?:uncommon|rare|very rare|legendary|artifact|artefact)\)|\bmagic(?:al)? (?:weapon|attack)/i.test(`${this.choice.name} ${this.choice.entry.descFull ?? ''}`)) spec.magic = true;
        // (a lasting one's conditions follow its area instead)
        if (this.conditions.length && spec.kind !== 'damage' && !this.area.lasting) spec.conds = [...this.conditions];
      }
      return { name: this.name, key, ...(hasDrawn(this.drawn) && !this.file ? { drawn: { ...this.drawn } } : {}), ...(stickFile ? { stickFile } : {}), ...(this.choice?.entry?.plain ? { plain: true } : {}), ...(spec ? { roll: spec } : {}), ...(hasMore(this.more) ? { more: { ...this.more } } : {}), ...(this.motion ? { motion: this.motion } : {}), ...(range ? { range } : {}), ...(this.conditions.length && this.area.target !== 'bolt' ? { conditions: [...this.conditions] } : {}), area: { ...this.area }, ...(this.file ? { file: this.file } : {}), colour: this.colour, ...(this.colour2 ? { colour2: this.colour2 } : {}), ...(this.alpha ? { alpha: this.alpha } : {}), ...(this.attach ? { attach: true } : {}), ...(this.light ? { light: { ...this.light } } : {}), ...(this.teleport > 0 ? { teleport: this.teleport } : {}), ...(this.walk ? { walk: { ...this.walk } } : {}), ...(this.look ? { look: this.look } : {}), ...(Object.keys(this.atlas).length ? { atlas: { ...this.atlas } } : {}) };
  }
  /**
   * Its Atlas area (Atlas 0.15 on, where the add-on uses Atlas's areas): Atlas's own choices for it (its look, its
   * light, walls, who sees it), whether there's an animation over it, and whether it's placed with Atlas's Measure
   * tool or the add-on's aiming.
   */
  private atlasPicker(body: HTMLElement): void {
    const P = this.plugin;
    const t = P.atlasTab();
    if (!t || !P.areasOn(t)) return;
    const box = body.createDiv({ cls: 'sfx-atlas-area' });
    box.createDiv({ cls: 'sfx-label', text: 'Atlas area' });
    const set = (k: keyof AtlasChoices, v: AtlasChoices[keyof AtlasChoices] | undefined) => { const a: Record<string, unknown> = { ...this.atlas }; if (v === undefined || v === false) delete a[k]; else a[k] = v; this.atlas = a; };
    new Setting(box).setName('Drawn as').setDesc('Atlas’s area is what online players see.')
      .addDropdown((d) => d.addOptions({ both: 'Animation over Atlas’s area', area: 'Atlas’s area only', animation: 'Animation only' }).setValue(this.atlas.draw ?? 'both').onChange((v) => { set('draw', v === 'area' || v === 'animation' ? v : undefined); this.render(); }));
    if (this.atlas.draw === 'animation') return;
    new Setting(box).setName('Look').setDesc('How Atlas draws the area. Picked from its damage or name.')
      .addDropdown((d) => {
        d.addOption('', 'None');
        for (const l of AREA_LOOKS) d.addOption(l, LOOK_NAMES[l]);
        d.setValue(this.look).onChange((v) => { this.look = (AREA_LOOKS as readonly string[]).includes(v) ? v as AreaLook : ''; });
      });
    new Setting(box).setName('Light').setDesc('The spell’s (its text, or the Light above), the one Atlas gives its look (Fire flickers, Radiance shines, Shadow darkens), or none.')
      .addDropdown((d) => d.addOptions({ spell: 'The spell’s', atlas: 'Atlas’s for its look', none: 'None' }).setValue(this.atlas.areaLight ?? 'spell').onChange((v) => set('areaLight', v === 'atlas' || v === 'none' ? v : undefined)));
    if (this.plugin.settings.throughWalls) new Setting(box).setName('Stops at walls').setDesc('Off for every area: “Areas go through walls” is on in the add-on’s settings.').addToggle((tg) => tg.setValue(false).setDisabled(true));
    else new Setting(box).setName('Stops at walls').addToggle((tg) => tg.setValue(!this.atlas.throughWalls).onChange((v) => set('throughWalls', !v || undefined)));
    new Setting(box).setName('Players see it').addToggle((tg) => tg.setValue(!this.atlas.hidden).onChange((v) => set('hidden', !v || undefined)));
    if (toolShapeOf(this.area)) new Setting(box).setName('Place with Atlas’s Measure tool').setDesc('Draw it with Atlas’s own tool (its snapping, its cone) instead of aiming here.')
      .addToggle((tg) => tg.setValue(!!this.atlas.tool).onChange((v) => set('tool', v || undefined)));
  }

  /** What else it does, as kept with a saved spell (its level steps are read from its text each time). */
  private kept(): More { const { steps, ...rest } = this.more; void steps; return rest; }

  /**
   * What else it does on the map, each read from its text and changeable here: pushes and pulls, how many it makes,
   * a bolt that leaps on, a thing that can be moved, difficult terrain. Only those that fit its kind are shown.
   */
  private morePicker(body: HTMLElement): void {
    const a = this.area, m = this.more;
    const bolt = a.target === 'bolt', aimed = !!a.target, wall = a.shape === 'wall';
    // (what it casts first: an area, targets or a wall; none for a spell that only teleports or only summons)
    const hasArea = !aimed && !a.self && !wall && a.size > 0;
    const main = hasArea || aimed || wall;
    // its thing put down after the cast (a line, cone or emanation from the caster; a wall; nothing else cast), or
    // the thing itself is what's aimed (Spiritual Weapon, Flaming Sphere)
    const thingAfter = !main || wall || (hasArea && a.from === 'caster');
    const thingIsIt = !!m.summon && !thingAfter && !bolt && !a.self;
    const box = body.createDiv({ cls: 'sfx-more' });
    box.createDiv({ cls: 'sfx-label', text: 'Also' });
    // the order its riders come in, said once
    const after = [this.teleport > 0 && main ? 'the caster teleports' : '', m.summon && thingAfter ? 'its thing appears (click where)' : '', m.summons ? 'its creatures are summoned' : ''].filter(Boolean);
    if (after.length) box.createDiv({ cls: 'sfx-note', text: `${main ? 'Once it’s cast' : this.teleport > 0 ? 'After the teleport' : 'When cast'}: ${after.join(', then ')}.` });
    const num = (row: Setting, value: number, set: (n: number) => void, min = 0) => row.addText((t) => { t.inputEl.type = 'number'; t.inputEl.addClass('sfx-num'); t.setValue(String(value)); t.onChange((v) => { const n = Number(v); if (Number.isFinite(n) && n >= min) set(n); }); });
    // pushes and pulls (what it catches: nothing to push for a spell with no area or targets, or a thing that's all it makes)
    if (main && !a.self && !thingIsIt) {
    const pr = new Setting(box).setName('Pushes or pulls')
      .setDesc(m.push ? `${m.push > 0 ? 'Pushes' : 'Pulls'} ${aimed ? 'its target' : 'those it catches'} ${Math.abs(m.push)} ${unitLabel()} ${m.push > 0 ? 'away from' : 'towards'} ${a.from === 'point' && !aimed ? 'its middle' : 'the caster'} when it’s cast. The tokens move (Ctrl+Z puts each back).` : 'Off: no one is moved.');
    pr.addDropdown((d) => d.addOption('', 'No').addOption('push', 'Pushes').addOption('pull', 'Pulls').setValue(!m.push ? '' : m.push > 0 ? 'push' : 'pull').onChange((v) => { const d0 = Math.abs(m.push ?? 0) || 2 * square(); if (!v) delete m.push; else m.push = v === 'pull' ? -d0 : d0; this.render(); }));
    if (m.push) num(pr, Math.abs(m.push), (n) => { if (n > 0) m.push = (m.push ?? 1) < 0 ? -n : n; }, 0);
    }
    // how many
    if (main && !wall && !thingIsIt && (!a.self && a.from !== 'caster' || aimed)) {
      const steps = m.steps?.length ? ` More as the caster’s level goes up (${m.steps.map(([lv, c]) => `${c} at level ${lv}`).join(', ')}), when cast from a statblock that gives its level.` : '';
      const cr = new Setting(box).setName('How many').setDesc(((m.count ?? 1) > 1 || steps ? (aimed ? `${bolt ? 'Bolts' : 'Targets'} to click, one after another; it stops by itself after the last.` : 'Areas to place, one after another.') : 'One.') + steps);
      num(cr, m.count ?? 1, (n) => { const k = Math.round(n); if (k > 1) m.count = Math.min(12, k); else delete m.count; }, 1);
    }
    // a bolt that leaps on
    if (bolt) {
      const ch = new Setting(box).setName('Leaps on').setDesc(m.chain ? `From its target on to the ${m.chain} nearest other creature${m.chain === 1 ? '' : 's'} within ${m.chainRange ?? 30} ${unitLabel()} of it.` : 'Off: it stops at its target.');
      ch.addToggle((t) => t.setValue(!!m.chain).onChange((v) => { if (v) { m.chain = m.chain || 3; m.chainRange = m.chainRange || 6 * square(); } else { delete m.chain; delete m.chainRange; } this.render(); }));
      if (m.chain) { num(ch, m.chain, (n) => { if (n >= 1) m.chain = Math.min(12, Math.round(n)); }, 1); num(ch, m.chainRange ?? 30, (n) => { if (n > 0) m.chainRange = n; }); }
    }
    // a thing that can be moved
    if (!bolt && !a.self && (thingAfter || (a.lasting && (a.from === 'point' || aimed)))) {
      new Setting(box).setName('A thing that can be moved').setDesc(m.summon ? `${thingAfter ? (main ? 'After it’s cast, click where it appears. ' : 'Click where it appears. ') : ''}It’s put on the map as a token of its own, named after the spell, with its animation on it: drag it like any token (players can, online). Ending the spell takes it away.` : 'Off: it’s an area on the map.')
        .addToggle((t) => t.setValue(!!m.summon).onChange((v) => { if (v) m.summon = true; else delete m.summon; this.render(); }));
    }
    // creatures it summons, from Atlas's token library
    {
      const sm = m.summons;
      const row = new Setting(box).setName('Summons creatures').setDesc(!sm ? 'Off.' : sm.names?.length
        ? `When cast, the DM picks ${sm.names.length > 1 ? 'one of these' : 'this'} from Atlas’s token library, then clicks where it appears.`
        : `When cast, the DM picks from the library’s tokens that match (from their statblocks), then clicks where it appears.${(sm.count ?? 1) > 1 ? ` ${sm.count} times, one after another.` : ''}`);
      row.addDropdown((d) => d.addOption('', 'No').addOption('names', 'These creatures').addOption('filter', 'Any that match').setValue(!sm ? '' : sm.names ? 'names' : 'filter').onChange((v) => {
        if (!v) delete m.summons; else if (v === 'names') m.summons = { names: sm?.names ?? [] }; else m.summons = { cr: sm?.cr ?? 1, ...(sm?.type ? { type: sm.type } : {}), ...(sm?.tag ? { tag: sm.tag } : {}), ...(sm?.perLevel ? { perLevel: sm.perLevel } : {}), ...(sm?.count ? { count: sm.count } : {}) };
        this.render();
      }));
      if (sm?.names) {
        new Setting(box).setName('Creatures').setDesc('Token names in Atlas’s library, separated by commas.')
          .addText((t) => t.setPlaceholder('Bestial Spirit').setValue(sm.names!.join(', ')).onChange((v) => { sm.names = v.split(',').map((x) => x.trim()).filter(Boolean); }));
        // "…, or another Beast that has a Challenge Rating of 0" (Find Familiar)
        new Setting(box).setName('Or any other').setDesc(sm.type ? `Any other ${sm.type} up to the challenge rating beside it, as well as those named.` : 'A creature type (beast, fey…) to offer as well as those named, up to a challenge rating. Empty: only those named.')
          .addText((t) => t.setPlaceholder('beast').setValue(sm.type ?? '').onChange((v) => { const x = v.trim().toLowerCase(); if (x) { sm.type = x; sm.cr ??= 0; } else { delete sm.type; delete sm.cr; } }))
          .addText((t) => { t.inputEl.type = 'number'; t.inputEl.min = '0'; t.inputEl.step = '0.125'; t.inputEl.addClass('sfx-num'); t.setPlaceholder('CR').setValue(sm.cr !== undefined ? String(sm.cr) : '').onChange((v) => { const n = Number(v); if (v.trim() && Number.isFinite(n) && n >= 0) sm.cr = n; else delete sm.cr; }); });
        if (sm.pact) new Setting(box).setName('A familiar').setDesc('Its summon window offers Pact of the Chain’s forms too, ticked for a caster whose note names it.');
      } else if (sm) {
        new Setting(box).setName('Creature type').setDesc('Its type in the statblock (fiend, beast, fey…). Empty: any.')
          .addText((t) => t.setPlaceholder('fiend').setValue(sm.type ?? '').onChange((v) => { const x = v.trim().toLowerCase(); if (x) sm.type = x; else delete sm.type; }));
        new Setting(box).setName('Also says').setDesc('A word its type, subtype or tags must hold (demon, devil…). Empty: none.')
          .addText((t) => t.setPlaceholder('demon').setValue(sm.tag ?? '').onChange((v) => { const x = v.trim().toLowerCase(); if (x) sm.tag = x; else delete sm.tag; }));
        num(new Setting(box).setName('Highest challenge rating').setDesc('At the spell’s own level.'), sm.cr ?? 0, (n) => { sm.cr = n; }, 0);
        num(new Setting(box).setName('Higher for each slot level above').setDesc('Upcast: how much the highest challenge rating goes up per level. 0: it doesn’t.'), sm.perLevel ?? 0, (n) => { if (n > 0) sm.perLevel = n; else delete sm.perLevel; }, 0);
        num(new Setting(box).setName('How many creatures'), sm.count ?? 1, (n) => { const k = Math.round(n); if (k > 1) sm.count = Math.min(12, k); else delete sm.count; }, 1);
      }
      if (sm) new Setting(box).setName('Initiative').setDesc(sm.init === 'after' ? 'Each joins Atlas’s initiative right after its caster, on their count.' : sm.init === 'own' ? 'Each joins Atlas’s initiative and rolls its own (its statblock’s bonus, else its Dexterity).' : 'Not added to initiative.')
        .addDropdown((d) => d.addOption('', 'Not added').addOption('after', 'Right after the caster').addOption('own', 'Rolls its own').setValue(sm.init ?? '').onChange((v) => { if (v === 'after' || v === 'own') sm.init = v; else delete sm.init; this.render(); }));
    }
    // difficult terrain
    if (main && !aimed && a.lasting) {
      const tc = terrainCost(m.terrain);
      const row = new Setting(box).setName('Difficult terrain').setDesc(!tc ? 'Off.' : `While it lasts, moving through its area costs ${tc} ${unitLabel()} for every 1 ${unitLabel()}${tc === 2 ? ' (difficult terrain)' : ''}: Combat+ counts it when a creature’s ability moves it. It’s also difficult terrain in Atlas (a map feature named after it, which Atlas’s movement ruler counts as double; the GM’s alone).`)
        .addToggle((t) => t.setValue(!!tc).onChange((v) => { if (v) m.terrain = true; else delete m.terrain; this.render(); }));
      if (tc) new Setting(box).setName('Fills the air').setDesc(m.terrainAir ? 'Webs, a swarm, fog, a wall: flying creatures pay for it too.' : 'On the ground: a flying creature passes over it.')
        .addToggle((t) => t.setValue(!!m.terrainAir).onChange((v) => { if (v) m.terrainAir = true; else delete m.terrainAir; this.render(); }));
      if (tc) row.addDropdown((d) => d.addOptions({ '2': 'Each foot costs 2 (difficult)', '3': 'Each foot costs 3', '4': 'Each foot costs 4 (Plant Growth)' }).setValue(String(Math.min(4, Math.max(2, Math.round(tc))))).onChange((v) => { const n = Number(v); m.terrain = n > 2 ? n : true; this.render(); }));
    }
  }

  /** What it does, in a few words: "60 ft cone · lasts until ended · then it moves". */
  private summary(): string {
    const a = this.area;
    const moves = this.teleport > 0 ? `Teleports up to ${this.teleport} ${unitLabel()}${this.walk?.then ? `, then its ${this.walk.then} attack` : ''}` : this.walk ? this.walkText() : '';
    if (moves && this.choice?.entry?.key.endsWith(':move')) return moves;
    const what = describe(a);
    const parts = [what.charAt(0).toUpperCase() + what.slice(1), a.lasting ? 'lasts until ended' : '', moves ? moves.charAt(0).toLowerCase() + moves.slice(1) : ''];
    return parts.filter(Boolean).join(' · ');
  }
  /** How it moves its creature, in a few words: "Moves half its Speed, then its Rend attack". */
  private walkText(): string {
    const w = this.walk; if (!w) return '';
    const verb = w.mode === 'fly' ? 'Flies' : w.mode === 'swim' ? 'Swims' : w.mode === 'climb' ? 'Climbs' : w.mode === 'burrow' ? 'Burrows' : 'Moves';
    const far = w.size !== undefined ? `up to ${w.size} ${unitLabel()}` : w.of === 0.5 ? 'half its Speed' : w.of === 2 ? 'twice its Speed' : w.of && w.of !== 1 ? `${w.of}× its Speed` : 'its Speed';
    const when = this.choice?.entry?.key.endsWith(':move') ? '' : w.first ? ' first' : ' after';
    return `${verb} ${far}${when}${w.then ? `, then its ${w.count && w.count > 1 ? `${w.count} ` : ''}${w.then} attack${w.count && w.count > 1 ? 's' : ''}` : ''}`;
  }
  /** Whether it moves its creature (a creature's ability: "moves up to half its Speed"), how far, and when. */
  private walkPicker(body: HTMLElement): void {
    if (this.teleport > 0) return;
    const w = this.walk;
    const own = this.choice?.entry?.key.endsWith(':move');
    const row = new Setting(body.createDiv({ cls: 'sfx-walk' })).setName('Moves the creature')
      .setDesc(w ? `${this.walkText()}. Click where it goes: its token moves there (Ctrl+Z puts it back, Esc skips).` : 'Off: it stays where it is.');
    row.addToggle((t) => t.setValue(!!w).onChange((v) => { this.walkSet = true; this.walk = v ? (walkOf(String(this.choice?.entry?.descFull ?? '')) ?? { of: 1, first: true }) : null; this.render(); }));
    if (!w) return;
    row.addDropdown((d) => d.addOptions({ '0.5': 'Half its Speed', '1': 'Its Speed', '2': 'Twice its Speed', set: 'A set distance' }).setValue(w.size !== undefined ? 'set' : String(w.of ?? 1)).onChange((v) => {
      this.walkSet = true;
      const { size, of, ...rest } = w; void size; void of;
      this.walk = v === 'set' ? { ...rest, size: w.size ?? squares(6) } : { ...rest, of: Number(v) };
      this.render();
    }));
    if (w.size !== undefined) row.addText((t) => { t.inputEl.type = 'number'; t.inputEl.addClass('sfx-num'); t.setValue(String(w.size)); t.onChange((v) => { const n = Number(v); if (n > 0) { this.walkSet = true; this.walk = { ...w, size: n }; } }); });
    new Setting(body.createDiv({ cls: 'sfx-walk' })).setName('How it moves').setDesc(w.mode === 'fly' ? 'Flying: difficult terrain on the ground costs it nothing (webs, a swarm or fog still do).' : 'Difficult terrain on the way costs it more, as Atlas’s movement ruler counts it.')
      .addDropdown((d) => d.addOptions({ walk: 'On foot', fly: 'Flies', swim: 'Swims', climb: 'Climbs', burrow: 'Burrows' }).setValue(w.mode ?? 'walk').onChange((v) => { this.walkSet = true; const { mode, ...rest } = w; void mode; this.walk = v === 'walk' ? rest : { ...rest, mode: v as Walk['mode'] }; this.render(); }));
    new Setting(body.createDiv({ cls: 'sfx-walk' })).setName('Ignores difficult terrain').setDesc('Costs it nothing anywhere. (Also on its own when its statblock says so, or Freedom of Movement is on it.)')
      .addToggle((t) => t.setValue(!!w.free).onChange((v) => { this.walkSet = true; const { free, ...rest } = w; void free; this.walk = v ? { ...rest, free: true } : rest; this.render(); }));
    if (!own) new Setting(body.createDiv({ cls: 'sfx-walk' })).setName('When').setDesc('Before the rest of it (placed from where it lands), or after.')
      .addDropdown((d) => d.addOptions({ first: 'Moves first', after: 'Moves after' }).setValue(w.first ? 'first' : 'after').onChange((v) => { this.walkSet = true; this.walk = { ...w, first: v === 'first' }; this.render(); }));
  }

  /** Its rolls now: as set here, or read from its text. */
  private rollNow(): RollSpec | null {
    return this.roll !== undefined ? this.roll : rollSpecOf(this.choice?.entry?.descFull ?? this.choice?.entry?.desc);
  }

  /**
   * What it rolls, to change by hand: an attack (its bonus, else its caster's), a save (which, its DC, else its
   * caster's, half on a success), damage with no roll, or healing; its damage, each part's dice and type; and more
   * dice for each slot level above its own. "From its text" goes back to what Combat+ reads.
   */
  private rollPicker(body: HTMLElement): void {
    const box = body.createDiv({ cls: 'sfx-rolls' });
    const r = this.rollNow();
    const kind = this.roll === undefined ? 'text' : this.roll === null ? 'none' : this.roll.kind;
    // (which game's rolls: the spell's own, else the open map's)
    const sys = ruleSystemNow();
    const game: 'pf2e' | 'daggerheart' | 'dnd' = r?.pf ? 'pf2e' : r?.dh ? 'daggerheart' : sys === 'pf2e' ? 'pf2e' : sys === 'daggerheart' ? 'daggerheart' : 'dnd';
    const KINDS: Record<string, string> = game === 'pf2e' ? { text: 'From its text', none: 'Nothing', attack: 'An attack roll (spell attack or Strike)', save: 'A saving throw (Fortitude, Reflex or Will)', damage: 'Damage (no roll)', heal: 'Healing' }
      : game === 'daggerheart' ? { text: 'From its text', none: 'Nothing', attack: 'An attack or Spellcast Roll', save: 'A reaction roll', damage: 'Damage (no roll)', heal: 'Clears Hit Points' }
      : { text: 'From its text', none: 'Nothing', attack: 'An attack roll', save: 'A saving throw', damage: 'Damage (no roll)', heal: 'Healing' };
    const head = new Setting(box).setName('What it rolls').setDesc(this.roll === undefined ? `As read from its text: ${rollSummary(r)}.` : this.roll === null ? 'Nothing: it’s only drawn.' : 'As you set it here.');
    head.addDropdown((d) => d.addOptions(KINDS).setValue(kind).onChange((v) => {
      if (v === 'text') this.roll = undefined;
      else if (v === 'none') this.roll = null;
      else {
        const base: RollSpec = r ? structuredClone(r) : { kind: 'damage', damage: [] };
        base.kind = v as RollSpec['kind'];
        if (game === 'dnd' && v === 'save' && !base.save) base.save = 'dex';
        if (game === 'pf2e') {
          const pf = base.pf ?? (base.pf = { rank: base.level ?? 1 });
          if (v === 'save') { pf.save ??= 'ref'; if (pf.basic === undefined) pf.basic = true; base.half = pf.basic; } else delete pf.save;
          if (v !== 'attack') { delete pf.strike; delete pf.agile; }
        }
        if (game === 'daggerheart') {
          const dh = base.dh ?? (base.dh = { roll: 'none', dice: [] });
          dh.roll = v === 'save' ? 'reaction' : v === 'attack' ? (dh.roll === 'attack' ? 'attack' : 'duality') : 'none';
          if (v === 'save') dh.trait = TRAIT_NAMES.some(([k]) => k === dh.trait) ? dh.trait : 'agility';
          if (v === 'heal') dh.heal = true; else delete dh.heal;
          base.damage = base.damage.map((p) => ({ ...p, type: /^mag/i.test(p.type) ? 'magic' : v === 'heal' ? '' : 'physical' }));
        }
        if (v === 'heal') base.damage = base.damage.slice(0, 1).map((p) => ({ dice: p.dice, type: '' }));
        if (!base.damage.length) base.damage = [{ dice: v === 'heal' ? (game === 'daggerheart' ? '1' : '1d8') : '1d6', type: v === 'heal' ? '' : game === 'daggerheart' ? 'magic' : 'fire' }];
        this.roll = base;
      }
      this.render();
    }));
    const s = this.roll;
    if (!s) return;
    const num = (row: Setting, value: number | undefined, placeholder: string, set: (n: number | undefined) => void) => row.addText((t) => { t.inputEl.type = 'number'; t.inputEl.addClass('sfx-num'); t.setPlaceholder(placeholder); t.setValue(value === undefined ? '' : String(value)); t.onChange((v) => { const n = Number(v); set(v.trim() === '' || !Number.isFinite(n) ? undefined : n); }); });
    const pf = s.pf, dh = s.dh;
    if (s.kind === 'attack' && dh) {
      // (Daggerheart: an adversary's d20 against Evasion, or a PC's Duality Dice against Difficulty)
      new Setting(box).setName('Who rolls').addDropdown((d) => d.addOptions({ duality: 'A PC: Spellcast Roll (Duality Dice vs Difficulty)', attack: 'An adversary: attack (d20 vs Evasion)' }).setValue(dh.roll === 'attack' ? 'attack' : 'duality').onChange((v) => { dh.roll = v as 'attack' | 'duality'; this.render(); }));
      if (dh.roll === 'attack') num(new Setting(box).setName('Attack modifier').setDesc('Empty: its adversary’s ATK.'), s.bonus, 'adversary’s', (n) => { if (n === undefined) delete s.bonus; else s.bonus = Math.round(n); });
      else num(new Setting(box).setName('Difficulty').setDesc('Empty: each target’s own Difficulty.'), dh.difficulty, 'target’s', (n) => { if (n === undefined) delete dh.difficulty; else dh.difficulty = Math.round(n); });
    } else if (s.kind === 'attack') {
      num(new Setting(box).setName('Attack bonus').setDesc('Empty: its caster’s spell attack bonus (or asked on its card).'), s.bonus, 'caster’s', (n) => { if (n === undefined) delete s.bonus; else s.bonus = Math.round(n); });
      // (Pathfinder 2e: a Strike, its card asking which attack this turn; agile)
      if (pf) {
        new Setting(box).setName('A Strike').setDesc('Its card asks which attack it is this turn (the multiple attack penalty).').addToggle((t) => t.setValue(!!pf.strike).onChange((v) => { if (v) pf.strike = true; else { delete pf.strike; delete pf.agile; } this.render(); }));
        if (pf.strike) new Setting(box).setName('Agile').setDesc('Its second and third attacks −4 and −8, not −5 and −10.').addToggle((t) => t.setValue(!!pf.agile).onChange((v) => { if (v) pf.agile = true; else delete pf.agile; }));
      }
    }
    if (s.kind === 'save' && pf) {
      new Setting(box).setName('Saving throw').addDropdown((d) => d.addOptions(PF_SAVE_LABEL).setValue(pf.save ?? 'ref').onChange((v) => { pf.save = v as PfSave; }));
      num(new Setting(box).setName('DC').setDesc('Empty: its caster’s spell DC (or asked on its card).'), s.dc, 'caster’s', (n) => { if (n === undefined) delete s.dc; else s.dc = Math.round(n); });
      new Setting(box).setName('Basic save').setDesc('Critical failure double damage, failure full, success half, critical success none.').addToggle((t) => t.setValue(!!pf.basic).onChange((v) => { if (v) { pf.basic = true; s.half = true; } else { delete pf.basic; delete s.half; } }));
    } else if (s.kind === 'save' && dh) {
      new Setting(box).setName('Reaction roll').addDropdown((d) => d.addOptions(Object.fromEntries(TRAIT_NAMES)).setValue(dh.trait ?? 'agility').onChange((v) => { dh.trait = v; }));
      num(new Setting(box).setName('Difficulty').setDesc('Empty: its caster’s Difficulty.'), dh.difficulty, 'caster’s', (n) => { if (n === undefined) delete dh.difficulty; else dh.difficulty = Math.round(n); });
      new Setting(box).setName('Half damage on a success').addToggle((t) => t.setValue(!!dh.half).onChange((v) => { if (v) dh.half = true; else delete dh.half; }));
    } else if (s.kind === 'save') {
      new Setting(box).setName('Saving throw').addDropdown((d) => d.addOptions({ str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }).setValue(s.save ?? 'dex').onChange((v) => { s.save = v as Ability; }));
      num(new Setting(box).setName('DC').setDesc('Empty: its caster’s spell save DC (or asked on its card).'), s.dc, 'caster’s', (n) => { if (n === undefined) delete s.dc; else s.dc = Math.round(n); });
      new Setting(box).setName('Half damage on a success').addToggle((t) => t.setValue(!!s.half).onChange((v) => { if (v) s.half = true; else delete s.half; }));
    }
    // its damage (or healing): each part
    const heal = s.kind === 'heal';
    const types = game === 'pf2e' ? ['acid', 'bleed', 'bludgeoning', 'cold', 'electricity', 'fire', 'force', 'mental', 'piercing', 'poison', 'precision', 'slashing', 'sonic', 'spirit', 'vitality', 'void']
      : game === 'daggerheart' ? ['physical', 'magic']
      : ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
    const parts = box.createDiv({ cls: 'sfx-roll-parts' });
    parts.createDiv({ cls: 'sfx-label', text: heal ? (dh ? 'Hit Points cleared' : 'Healing') : s.kind === 'attack' ? (dh ? 'Damage on a success' : 'Damage on a hit') : s.kind === 'save' ? (pf ? (pf.basic ? 'Damage (basic save: by its degree)' : 'Damage on a failure') : dh ? 'Damage on a failure' : 'Damage on a failed save') : 'Damage' });
    s.damage.forEach((p, i) => {
      const row = parts.createDiv({ cls: 'sfx-roll-part' });
      const dice = row.createEl('input', { type: 'text', value: p.dice, attr: { placeholder: '2d6+3', 'aria-label': 'Dice' } });
      dice.onchange = () => { const v = dice.value.replace(/\s+/g, ''); if (/^\d+(?:d\d+)?(?:[+-]\d+(?:d\d+)?)*$/i.test(v)) { p.dice = v; dice.removeClass('is-bad'); } else dice.addClass('is-bad'); };
      if (!heal) {
        const ty = row.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Damage type' } });
        for (const t of ['', ...types]) ty.createEl('option', { value: t, text: t ? t.charAt(0).toUpperCase() + t.slice(1) : 'No type' });
        ty.value = types.includes(p.type) ? p.type : '';
        ty.onchange = () => { p.type = ty.value; };
      }
      const del = row.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': 'Take this away' } }); setIcon(del, 'x');
      del.onclick = () => { s.damage.splice(i, 1); this.render(); };
    });
    if (!heal || !s.damage.length) {
      const add = parts.createEl('button', { text: heal ? 'Add healing' : 'Add damage' });
      add.onclick = () => { s.damage.push({ dice: heal ? '1d8' : '1d6', type: heal ? '' : s.damage[0]?.type ?? types[0] }); this.render(); };
    }
    // (Daggerheart: direct damage, and dice as many as the caster's Proficiency)
    if (dh && !heal) {
      new Setting(box).setName('Direct damage').setDesc('No Armor Slot can be marked against it.').addToggle((t) => t.setValue(!!dh.direct).onChange((v) => { if (v) dh.direct = true; else delete dh.direct; }));
      new Setting(box).setName('Dice from the caster’s Proficiency').setDesc('Write its damage as d8+2: it rolls as many d8s as their Proficiency.').addToggle((t) => t.setValue(dh.per === 'proficiency').onChange((v) => { if (v) dh.per = 'proficiency'; else delete dh.per; }));
      return;
    }
    if (dh) return;
    // (Pathfinder 2e: Heightened (+1), its rank, incapacitation)
    if (pf) {
      if (heal) new Setting(box).setName('Add the caster’s spellcasting modifier').addToggle((t) => t.setValue(!!s.healMod).onChange((v) => { if (v) s.healMod = true; else delete s.healMod; }));
      const hu = new Setting(box).setName('Heightened (+1)').setDesc('Dice added for each rank above its own (its card has a Rank choice). Empty: none. Then its rank.');
      hu.addText((t) => { t.setPlaceholder('2d6'); t.setValue(pf.every === 1 && pf.add?.[0] ? pf.add[0].dice : ''); t.onChange((v) => { const x = v.replace(/\s+/g, ''); if (/^\d+d\d+$/i.test(x)) { pf.every = 1; pf.add = [{ dice: x, type: s.damage[0]?.type ?? '' }]; } else if (!x) { delete pf.every; delete pf.add; } }); });
      num(hu, pf.rank, 'rank', (n) => { if (n !== undefined && n >= 1 && n <= 10) { pf.rank = Math.round(n); s.level = pf.rank; } });
      new Setting(box).setName('Cantrip').setDesc('Cast at half its caster’s level, rounded up.').addToggle((t) => t.setValue(!!pf.cantrip).onChange((v) => { if (v) pf.cantrip = true; else delete pf.cantrip; }));
      if (s.kind === 'save') new Setting(box).setName('Incapacitation').setDesc('A creature more than twice its rank does a degree better.').addToggle((t) => t.setValue(!!pf.incap).onChange((v) => { if (v) pf.incap = true; else delete pf.incap; }));
      return;
    }
    if (heal) new Setting(box).setName('Add the caster’s spellcasting modifier').addToggle((t) => t.setValue(!!s.healMod).onChange((v) => { if (v) s.healMod = true; else delete s.healMod; }));
    // more at higher levels
    const up = new Setting(box).setName('More for each slot level above').setDesc('Dice added for each spell slot level above its own (its card has a slot choice). Empty: none.');
    up.addText((t) => { t.setPlaceholder('1d6'); t.setValue(s.upcast ?? ''); t.onChange((v) => { const x = v.replace(/\s+/g, ''); if (/^\d+d\d+$/i.test(x)) s.upcast = x; else if (!x) delete s.upcast; }); });
    num(up, s.level, 'its level', (n) => { if (n !== undefined && n >= 0 && n <= 9) s.level = Math.round(n); else delete s.level; });
  }

  /** Whether it teleports its caster, and how far (from its text: "you teleport up to 30 feet"). */
  private teleportPicker(body: HTMLElement): void {
    // (an ability that moves its creature on foot has its move instead)
    if (this.walk && !(this.teleport > 0)) return;
    const row = new Setting(body.createDiv({ cls: 'sfx-teleport' })).setName('Teleports the caster')
      .setDesc(this.teleport > 0 ? (this.area.shape === 'line' && this.area.from === 'caster' && !this.area.target ? 'Aim the line from the caster: once it’s cast, they teleport to its far end. The token moves (Ctrl+Z puts it back).' : `Up to ${this.teleport} ${unitLabel()}: click the caster, then where they go. The token moves (Ctrl+Z puts it back).`) : 'Off: the caster stays where they are.');
    row.addToggle((t) => t.setValue(this.teleport > 0).onChange((v) => { this.teleport = v ? (this.choice?.entry ? teleportOf(this.choice.entry) ?? this.range ?? 30 : this.range ?? 30) : 0; this.render(); }));
    if (this.teleport > 0) row.addText((t) => { t.inputEl.type = 'number'; t.inputEl.addClass('sfx-num'); t.setValue(String(this.teleport)); t.onChange((v) => { const n = Number(v); if (n > 0) this.teleport = n; }); });
    // (Dimension Door's one willing creature)
    if (this.teleport > 0 && !this.walk) {
      const m = this.more;
      new Setting(body.createDiv({ cls: 'sfx-teleport' })).setName('Brings creatures along')
        .setDesc((m.along ?? 0) > 0 ? `After they land, click up to ${m.along} creature${m.along === 1 ? '' : 's'} that stood within 5 ${unitLabel()} of them: each lands beside them.` : 'None: the caster goes alone.')
        .addText((t) => { t.inputEl.type = 'number'; t.inputEl.addClass('sfx-num'); t.setValue(String(m.along ?? 0)); t.onChange((v) => { const k = Math.round(Number(v)); if (k > 0) m.along = Math.min(8, k); else delete m.along; }); });
    }
  }

  /** The conditions it gives creatures inside it: the collection's, each on or off (pre-set from its text). */
  private conditionsPicker(body: HTMLElement): void {
    const P = this.plugin;
    const box = body.createDiv({ cls: 'sfx-conds' });
    box.createDiv({ cls: 'sfx-label', text: 'Conditions' });
    const names = P.conditionNames();
    const desc = box.createDiv({ cls: 'sfx-desc' });
    if (!names.length) { desc.setText('Open an Atlas map to choose the conditions this spell gives (its collection’s game system has them).'); return; }
    desc.setText(this.area.lasting
      ? 'Creatures it’s on get these while the spell lasts (and “In a spell”, if Mark creatures in spells is on); take one off a creature that saves.'
      : 'Creatures it affects get these as it’s cast, and keep them after: only those that fail their save or are hit, when it’s rolled. Take them off when they end.');
    const chips = box.createDiv({ cls: 'sfx-chips' });
    // ones it gives that this collection doesn't have still show, so they aren't lost
    for (const n of [...names, ...this.conditions.filter((c) => !names.some((x) => x.toLowerCase() === c.toLowerCase()))]) {
      const on = this.conditions.some((c) => c.toLowerCase() === n.toLowerCase());
      const b = chips.createEl('button', { cls: 'sfx-chip-btn' + (on ? ' is-on' : ''), text: n });
      b.onclick = () => { this.conditions = on ? this.conditions.filter((c) => c.toLowerCase() !== n.toLowerCase()) : [...this.conditions, n]; this.render(); };
    }
  }

  onClose(): void { this.contentEl.empty(); }
}

/** "Are you sure?": a question, and a button that does it. */
class ConfirmModal extends Modal {
  constructor(app: App, private readonly title: string, private readonly text: string, private readonly yes: string, private readonly done: () => void | Promise<void>) { super(app); }
  onOpen(): void {
    this.modalEl.addClass('sfx-modal');
    this.titleEl.setText(this.title);
    const el = this.contentEl;
    el.createEl('p', { text: this.text });
    const foot = el.createDiv({ cls: 'sfx-foot' });
    foot.createEl('button', { text: 'Cancel' }).onclick = () => this.close();
    const ok = foot.createEl('button', { text: this.yes, cls: 'mod-warning' });
    ok.onclick = () => { this.close(); void this.done(); };
    window.setTimeout(() => ok.focus(), 0);
  }
  onClose(): void { this.contentEl.empty(); }
}

/** A name for a new saved spell. */
class NameModal extends Modal {
  constructor(app: App, private readonly start: string, private readonly done: (name: string) => void | Promise<void>) { super(app); }
  onOpen(): void {
    this.titleEl.setText('Save as a new spell');
    const el = this.contentEl;
    el.createEl('p', { text: 'Its name, as it shows in the cast window’s Saved spells and in ✨’s menu:' });
    const n = el.createEl('input', { type: 'text', value: this.start, cls: 'sfx-wide' });
    const foot = el.createDiv({ cls: 'sfx-foot' });
    foot.createEl('button', { text: 'Cancel' }).onclick = () => this.close();
    const ok = foot.createEl('button', { text: 'Save', cls: 'mod-cta' });
    const go = () => { const v = n.value.trim(); if (!v) return; this.close(); void this.done(v); };
    ok.onclick = go; n.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    window.setTimeout(() => { n.focus(); n.select(); }, 0);
  }
  onClose(): void { this.contentEl.empty(); }
}

/** "Cast a saved spell…": the saved spells (the ones in ✨'s menu first), one click each. */
class SavedPicker extends Modal {
  constructor(app: App, private readonly plugin: AtlasSpellEffects) { super(app); }
  onOpen(): void {
    this.modalEl.addClass('sfx-modal'); this.modalEl.addClass('sfx-edit');
    this.titleEl.setText('Cast a saved spell');
    const el = this.contentEl;
    const ss = [...this.plugin.stored].sort((a, b) => Number(!!b.menu) - Number(!!a.menu));
    if (!ss.length) { el.createDiv({ cls: 'sfx-empty', text: 'No saved spells yet. In the cast window, set a spell up as you like it and press “Save”.' }); return; }
    const box = el.createDiv({ cls: 'sfx-list' });
    for (const st of ss) {
      const it = box.createDiv({ cls: 'sfx-item' });
      setIcon(it.createSpan({ cls: 'sfx-star' }), 'star'); it.createSpan({ cls: 'sfx-name', text: st.name }); it.createEl('small', { text: describe(st.area) });
      it.onclick = () => { this.close(); void this.plugin.castSaved(st); };
    }
  }
  onClose(): void { this.contentEl.empty(); }
}

class EndModal extends Modal {
  constructor(app: App, private readonly plugin: AtlasSpellEffects) { super(app); }
  onOpen(): void {
    this.modalEl.addClass('sfx-modal'); this.modalEl.addClass('sfx-endwin');
    // its backdrop lighter (the map seen behind it)
    this.containerEl.addClass('sfx-endwin-bg');
    this.titleEl.setText('Lasting effects on this map');
    this.render();
  }
  private render(): void {
    const P = this.plugin;
    const el = this.contentEl; el.empty();
    const list = P.lastingHere().sort((a, b) => a.name.localeCompare(b.name) || a.started - b.started);
    if (!list.length) { el.createDiv({ cls: 'sfx-empty', text: 'None on this map.' }); return; }
    el.createDiv({ cls: 'sfx-muted', text: 'Point at one to see it outlined on the map.' });
    const box = el.createDiv({ cls: 'sfx-list sfx-endlist' });
    for (const e of list) {
      const l = P.labelOf(e, list);
      const it = box.createDiv({ cls: 'sfx-item sfx-end-row' });
      setIcon(it.createSpan({ cls: 'sfx-star' }), e.shape === 'cone' ? 'triangle' : e.shape === 'line' ? 'minus' : e.shape === 'cube' ? 'square' : e.shape === 'wall' ? 'brick-wall' : 'circle');
      const tx = it.createDiv({ cls: 'sfx-name' });
      tx.createDiv({ cls: 'sfx-end-name', text: l.name });
      tx.createDiv({ cls: 'sfx-end-detail', text: l.detail });
      it.onmouseenter = () => P.showOnMap(e); it.onmouseleave = () => P.showOnMap(null);
      const b = it.createEl('button', { text: 'End' });
      b.onclick = (ev) => { ev.stopPropagation(); P.showOnMap(null); P.end(e.id); this.render(); };
    }
    const foot = el.createDiv({ cls: 'sfx-foot' });
    const all = foot.createEl('button', { text: 'End them all', cls: 'mod-warning' }); all.onclick = () => { P.showOnMap(null); P.endAllHere(); this.render(); };
    const done = foot.createEl('button', { text: 'Done' }); done.onclick = () => this.close();
  }
  onClose(): void { this.plugin.showOnMap(null); this.contentEl.empty(); }
}

/** "Download everything": what it fetches, before it starts. */
/** How two versions compare: above 0 when the first is newer. */
export function newer(a: string, b: string): number {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}

/** What's new in Combat+: each version's release notes; the ones since you last looked open, the rest folded. */
class WhatsNewModal extends Modal {
  /** What the notes are rendered for: let go when the window closes. */
  private readonly part = new Component();
  constructor(app: App, private readonly plugin: AtlasSpellEffects, private readonly version: string, private readonly seen: string, private readonly done: () => void) { super(app); }
  onOpen(): void {
    const P = this.plugin, el = this.contentEl;
    this.part.load();
    this.modalEl.addClass('sfx-whatsnew');
    this.titleEl.setText(`What’s new in Combat+${this.version ? ` ${this.version}` : ''}`);
    const all = CHANGES.releases
      .filter((r) => !this.version || newer(r.version, this.version) <= 0);
    const isNew = (r: { version: string }): boolean => this.seen ? newer(r.version, this.seen) > 0 : r.version === this.version;
    const list = el.createDiv({ cls: 'sfx-whatsnew-list' });
    all.forEach((r, i) => {
      const d = list.createEl('details', { cls: 'sfx-release' });
      if (isNew(r) || (i === 0 && !all.some(isNew))) d.open = true;
      const sum = d.createEl('summary');
      sum.createSpan({ text: r.version, cls: 'sfx-release-v' });
      if (isNew(r)) sum.createSpan({ text: 'New', cls: 'sfx-release-new' });
      // (its own "# Combat+ x.y.z" heading: the summary says it)
      const body = d.createDiv({ cls: 'sfx-release-body' });
      void MarkdownRenderer.render(this.app, r.notes.replace(/^#\s+Combat\+[^\n]*\n+/, ''), body, '', this.part);
    });
    const foot = el.createDiv({ cls: 'sfx-foot' });
    const lab = foot.createEl('label', { cls: 'sfx-whatsnew-pref' });
    const box = lab.createEl('input', { type: 'checkbox' }); box.checked = P.settings.whatsNew;
    lab.appendText(' Show this after each update');
    box.onchange = () => { P.settings.whatsNew = box.checked; void P.save(); };
    foot.createEl('button', { text: 'Close', cls: 'mod-cta' }).onclick = () => this.close();
  }
  onClose(): void { this.part.unload(); this.contentEl.empty(); this.done(); }
}

class DownloadModal extends Modal {
  constructor(app: App, private readonly plugin: AtlasSpellEffects, private readonly done: () => void) { super(app); }
  onOpen(): void {
    const P = this.plugin;
    const left = P.files.filter((f) => f.remote).length;
    this.titleEl.setText('Download every animation');
    const el = this.contentEl;
    const bl = P.files.filter((f) => f.remote && f.pack === 'blfx').length, jb = left - bl;
    el.createEl('p', { text: `This fetches the ${left} animations not in your vault yet${jb ? `: ${jb} of JB2A’s (about 1.2 GB in all) from JB2A’s GitHub into “${P.jb2aRoot()}”` : ''}${bl ? `${jb ? ', and' : ':'} ${bl} of BLFX’s (about 70 MB) from Boss Loot’s GitHub into “${P.blfxRoot()}”` : ''}. Ones you already have are skipped, so you can stop and carry on later.` });
    el.createEl('p', { text: 'Without it, each animation is fetched the first time you use it. If your vault syncs (Obsidian Sync, iCloud, OneDrive…), the whole pack will sync too.' });
    el.createEl('p', { text: 'JB2A’s free pack is by Jules, Ben, gazkhan and wassily, shared under CC BY-NC-SA 4.0; BLFX’s free pack is by the Boss Loot team, used with their permission. A credit and licence note is saved with each.' });
    const foot = el.createDiv({ cls: 'sfx-foot' });
    foot.createEl('button', { text: 'Cancel' }).onclick = () => this.close();
    const go = foot.createEl('button', { text: `Download ${left} animations`, cls: 'mod-cta' });
    go.onclick = () => { this.close(); void P.downloadEverything(); this.done(); };
  }
  onClose(): void { this.contentEl.empty(); }
}

/** A pick from a list of names (the SRD's creatures). */
class SrdPicker extends FuzzySuggestModal<string> {
  constructor(app: App, private readonly items: string[], private readonly chosen: (name: string) => void) { super(app); }
  getItems(): string[] { return this.items; }
  getItemText(n: string): string { return n; }
  onChooseItem(n: string): void { this.chosen(n); }
}

class EffectSettings extends PluginSettingTab {
  constructor(app: App, private readonly plugin: AtlasSpellEffects) { super(app, plugin); }
  hide(): void { this.plugin.dlListener = null; }

  /**
   * The settings, for Obsidian's settings search (1.13 on): each heading's rows, each drawn by the same code that
   * draws it in the tab.
   */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return this.sections().map((sec) => ({
      type: 'group' as const,
      ...(sec.heading ? { heading: sec.heading } : {}),
      items: sec.rows.map((r) => ({ name: r.name, ...(r.desc !== undefined ? { desc: r.desc } : {}), render: (st: Setting) => { r.render(st); } })),
    }));
  }

  display(): void { this.redraw(); }

  /** The tab drawn again (its counts and lists up to date). */
  private redraw(): void {
    const el = this.containerEl; el.empty();
    for (const sec of this.sections()) {
      if (sec.heading) new Setting(el).setName(sec.heading).setHeading();
      for (const r of sec.rows) { const st = new Setting(el).setName(r.name); if (r.desc !== undefined) st.setDesc(r.desc); r.render(st); }
    }
  }

  /** The settings, by heading: each row's name, description and controls. */
  private sections(): { heading?: string; rows: { name: string; desc?: string | DocumentFragment; render: (st: Setting) => void }[] }[] {
    const p = this.plugin, s = p.settings;
    type Row = { name: string; desc?: string | DocumentFragment; render: (st: Setting) => void };
    const top: Row[] = [], anims: Row[] = [], map: Row[] = [], rolls: Row[] = [], game: Row[] = [], spells: Row[] = [], srd: Row[] = [];
    const toggle = (name: string, desc: string, get: () => boolean, put: (v: boolean) => void): Row => ({
      name, desc, render: (st) => { st.addToggle((t) => t.setValue(get()).onChange((v) => { void (async () => { const was = p.styleNow(); put(v); await p.save(); p.wake(); if (p.styleNow() !== was) this.redraw(); })(); })); },
    });
    const folder = (st: Setting, place: string, get: () => string, put: (v: string) => void, after?: () => void, many = false): void => {
      st.addText((t) => {
        const set = async (v: string): Promise<void> => { put(v.trim()); await p.save(); after?.(); };
        t.setPlaceholder(place).setValue(get()).onChange((v) => { void set(v); });
        new FolderSuggest(this.app, t.inputEl, set, many);
      });
    };

    // ── at the top: what it looks like, whether it rolls ──
    top.push({ name: 'Combat+ for Atlas VTT', desc: 'Spell effects, areas and rolls (D&D 5e, Pathfinder 2e, Daggerheart) on your Atlas maps. Cast with ✨ in Atlas’s toolbar, or from a statblock.', render: (st) => {
      st.addButton((b) => b.setButtonText('What’s new').onClick(() => p.showWhatsNew()));
      st.addButton((b) => b.setButtonText('Set hotkeys').onClick(() => p.openHotkeys()));
    } });
    top.push({
      name: 'Animation style',
      desc: 'Atlas Effects: only Atlas’s own areas, as online players see them. Combat+: its own animations, drawn live on your graphics card, nothing to download. JB2A and BLFX: free animation packs, each animation fetched the first time it’s used. For another mix, set the packs under Animations.',
      render: (st) => { st.addDropdown((d) => {
        d.addOption('atlas', 'Atlas Effects (works with Online)').addOption('drawn', 'Combat+').addOption('jb2a', 'JB2A').addOption('blfx', 'BLFX, then JB2A').addOption('blfxdrawn', 'BLFX, then Combat+’s own');
        const now = p.styleNow(); if (now === 'custom') d.addOption('custom', 'Custom (set below)');
        d.setValue(now).onChange((v) => { if (v === 'custom') return; void (async () => {
          await p.setStyle(v as 'atlas' | 'drawn' | 'jb2a' | 'blfx' | 'blfxdrawn'); this.redraw();
        })(); });
      }); },
    });
    top.push(toggle('Spell effects', 'Off: no animations. Areas, rolls, conditions and pushes still work.', () => s.animations, (v) => { s.animations = v; }));
    // (the games it rolls for; another's map is told so)
    const sysId = p.systemOf(); const rolledHere = !sysId || /^builtin:(dnd5e|pathfinder2e|daggerheart)/.test(sysId);
    top.push({ name: 'Rolling', desc: `Rolls spells, abilities and attacks against the creatures they hit, from their statblocks, with results on a card. D&D 5e and 2024, Pathfinder 2e and Daggerheart, by the game system set on the map’s collection in Atlas${rolledHere ? '' : ' (your open map is another game’s: its rolls are read as D&D’s)'}.`, render: (st) => { st.addDropdown((d) => d.addOption('off', 'Off').addOption('npcs', 'NPCs only (players roll their own)').addOption('all', 'Everyone').setValue(!s.rolling ? 'off' : s.rollWho).onChange((v) => { void (async () => { s.rolling = v !== 'off'; if (v === 'npcs' || v === 'all') s.rollWho = v; await p.save(); p.wake(); p.rescanStatblocks(); this.redraw(); })(); })); } });

    // ── animations: the packs in the order they're tried, then what shows where none has one ──
    const remote = p.files.filter((f) => f.remote).length;
    const order = (s.packOrder?.length ? [...s.packOrder] : ['jb2a', 'blfx']).filter((k, n, a) => (k === 'jb2a' || k === 'blfx') && a.indexOf(k) === n) as ('jb2a' | 'blfx')[];
    for (const k of ['jb2a', 'blfx'] as const) if (!order.includes(k)) order.push(k);
    const jbLeft = p.files.filter((f) => f.remote && f.pack !== 'blfx').length, blLeft = p.files.filter((f) => f.remote && f.pack === 'blfx').length;
    const PACKS = {
      jb2a: { name: 'JB2A', desc: `About 2,100 animations, nearly every spell${jbLeft ? ` (${jbLeft} not downloaded yet)` : ''}.`, get: () => s.jb2aOffer, put: (v: boolean) => { s.jb2aOffer = v; } },
      blfx: { name: 'BLFX', desc: `Boss Loot’s 100 animations: Fireball, rays, breaths, heals, weapons…${blLeft ? ` (${blLeft} not downloaded yet)` : ''} Used with their permission.`, get: () => s.blfxOffer, put: (v: boolean) => { s.blfxOffer = v; } },
    };
    order.forEach((k, n) => {
      const pk = PACKS[k];
      anims.push({
        name: `${n + 1}. ${pk.name}`,
        desc: `${pk.desc} ${n === 0 ? 'Tried first.' : 'Tried next.'}`,
        render: (st) => {
          if (n > 0) st.addExtraButton((b) => b.setIcon('arrow-up').setTooltip(`Try ${pk.name} first`).onClick(() => { void (async () => { await p.movePack(k); this.redraw(); })(); }));
          st.addToggle((t) => t.setValue(pk.get()).onChange((v) => { void (async () => { pk.put(v); await p.save(); p.indexVault(); this.redraw(); })(); }));
        },
      });
    });
    anims.push({
      name: 'Where none of them has one',
      desc: 'Combat+ draws it, or Atlas Effects shows just Atlas’s own area. A spell saved with an animation always plays that one.',
      render: (st) => { st.addDropdown((d) => d.addOption('drawn', 'Combat+').addOption('atlas', 'Atlas Effects').setValue(s.restLook === 'atlas' ? 'atlas' : 'drawn').onChange((v) => { void (async () => {
        s.restLook = v === 'atlas' ? 'atlas' : 'drawn';
        await p.save(); p.wake(); this.redraw();
      })(); })); },
    });
    anims.push({ name: 'Animations for attacks', desc: 'Attacks play their weapon’s swing or shot, or a bolt of their damage type; a save or damage at one creature flashes on it.', render: (st) => {
      if (s.attackAnims) {
        st.addDropdown((d) => { for (const [k, v] of Object.entries(MELEE_NAMES)) d.addOption(k, v); d.setValue(s.attackMelee).onChange((v) => { void (async () => { s.attackMelee = v; await p.save(); })(); }); d.selectEl.title = 'For a melee attack whose weapon isn’t named'; });
        st.addDropdown((d) => { for (const [k, v] of Object.entries(RANGED_NAMES)) d.addOption(k, v); d.setValue(s.attackRanged).onChange((v) => { void (async () => { s.attackRanged = v; await p.save(); })(); }); d.selectEl.title = 'For a ranged attack whose weapon isn’t named'; });
      }
      st.addToggle((t) => t.setValue(s.attackAnims).onChange((v) => { void (async () => { s.attackAnims = v; await p.save(); this.redraw(); })(); }));
    } });
    anims.push({
      name: 'Download everything',
      desc: 'JB2A by Jules, Ben, gazkhan and wassily (CC BY-NC-SA 4.0); BLFX by the Boss Loot team. Support them on Patreon for their full packs.',
      render: (dls) => {
        const credit = 'JB2A by Jules, Ben, gazkhan and wassily (CC BY-NC-SA 4.0); BLFX by the Boss Loot team. Support them on Patreon for their full packs.';
        const show = () => {
          const d = p.dl;
          dls.setDesc((d ? `Downloading… ${d.done} of ${d.total || '…'}${d.failed ? `, ${d.failed} failed` : ''}. You can close this; it carries on.` : remote ? `Get all ${remote} animations you don’t have yet (JB2A about 1.2 GB, BLFX about 70 MB) to work offline.` : 'Every animation is in your vault.') + ' ' + credit);
        };
        show();
        dls.addButton((b) => {
          const set = () => { b.setButtonText(p.dl ? 'Stop' : 'Download everything'); b.setDisabled(!p.dl && !remote); };
          set();
          b.onClick(() => { if (p.dl) { p.dl.stop = true; return; } new DownloadModal(this.app, p, () => { set(); show(); }).open(); });
          p.dlListener = () => { show(); set(); };
        });
      },
    });
    anims.push({
      name: 'Animation folders',
      desc: `JB2A’s, BLFX’s, then any of your own (comma-separated). Found: ${p.files.length - remote} files.`,
      render: (st) => {
        folder(st, 'JB2A_DnD5e', () => s.jb2aFolder, (v) => { s.jb2aFolder = v || 'JB2A_DnD5e'; }, () => p.indexVault());
        folder(st, 'BLFX', () => s.blfxFolder, (v) => { s.blfxFolder = v || 'BLFX'; }, () => p.indexVault());
        folder(st, 'Spell Effects', () => s.folders, (v) => { s.folders = v; }, () => p.indexVault(), true);
        st.addExtraButton((b) => b.setIcon('refresh-cw').setTooltip('Look again').onClick(() => { p.indexVault(); this.redraw(); }));
      },
    });

    // ── on the map ──
    map.push(toggle('Spells as Atlas areas', 'Each spell is also an Atlas area: lit, saved with the scene, stopped by walls, seen online. Move or delete it in Atlas and the spell follows.', () => s.atlasAreas, (v) => { s.atlasAreas = v; }));
    map.push({ name: 'Spells over tokens', desc: 'Token bars and names stay on top either way.', render: (st) => { st.addDropdown((d) => d.addOption('none', 'Under the tokens').addOption('instant', 'Instant spells and bolts over them').addOption('all', 'All over them').setValue(s.above).onChange((v) => { void (async () => { s.above = v === 'all' || v === 'instant' ? v : 'none'; await p.save(); p.wake(); })(); })); } });
    map.push(toggle('Condition auras', 'Combat+: tokens show their conditions round them: hearts when charmed, chains when restrained, flames when burning, and the rest.', () => s.conditionAuras, (v) => { s.conditionAuras = v; }));
    map.push({ name: 'Areas along the grid', desc: 'Spheres and emanations (Fireball, Spirit Guardians). Round: as drawn. As the map counts diagonals: a square where diagonals count 5 ft, an octagon for 5-10-5, a diamond where they count 10 ft, the squares inside the circle where it measures straight. Measured straight: always the squares whose middles lie inside the true circle, as Foundry counts. On hexes: the hexes as many steps out as it reaches, or (measured straight) those the circle covers. Who’s caught counts the same way.', render: (st) => { st.addDropdown((d) => d.addOption('off', 'Round').addOption('map', 'As the map counts diagonals').addOption('euclid', 'Measured straight (Foundry)').setValue(p.gridAreasMode()).onChange((v) => { const m = v === 'map' || v === 'euclid' ? v : 'off'; s.gridAreas = m; s.squareEmanations = m !== 'off'; void p.save(); })); } });
    map.push(toggle('Areas go through walls', 'Off: areas stop at walls (each spell can still go through, in its cast window).', () => s.throughWalls, (v) => { s.throughWalls = v; }));
    map.push(toggle('Mark creatures in spells', 'Creatures in a lasting spell get an “In a spell” condition. (The conditions a spell gives, Silence’s Deafened, go on either way.)', () => s.markCreatures, (v) => { s.markCreatures = v; }));
    map.push({
      name: 'Show players where you aim',
      desc: 'On the player window, before you cast. Hold Ctrl (Cmd on a Mac) while aiming to flip it for that spell. Also in the ✨ menu.',
      render: (st) => { st.addDropdown((d) => d.addOptions({ off: 'Off', outline: 'Outline', filled: 'Filled', animation: 'Animation' }).setValue(s.showAim ? s.aimLook : 'off').onChange((v) => { void (async () => {
        s.showAim = v !== 'off'; if (v !== 'off') s.aimLook = v === 'filled' || v === 'animation' ? v : 'outline';
        await p.save(); p.wake(); this.redraw();
      })(); })); },
    });
    if (s.showAim) {
      map.push({
        name: 'Whose spells players see aimed',
        desc: 'Players’ characters only: a monster’s spell stays hidden (its caster known from its statblock or clicked). Ctrl (Cmd) flips it either way.',
        render: (st) => { st.addDropdown((d) => d.addOptions({ all: 'Everyone’s', players: 'Players’ characters only' }).setValue(s.aimWho).onChange((v) => { void (async () => { s.aimWho = v === 'players' ? 'players' : 'all'; await p.save(); p.wake(); })(); })); },
      });
      map.push(toggle('Show players the spell’s range', 'Its dashed ring round the caster too, while you aim.', () => s.aimRange, (v) => { s.aimRange = v; }));
    }

    // ── rolling (when it's on) ──
    if (s.rolling) {
      rolls.push(toggle('Roll with Atlas’s dice', 'Atlas’s 3D dice, on the map and in its dice log. Off: Combat+ rolls quietly.', () => s.atlasDice, (v) => { s.atlasDice = v; }));
      rolls.push(toggle('Post rolls to the table log', 'When an online table is running.', () => s.rollPost, (v) => { s.rollPost = v; }));
      rolls.push(toggle('Close cards once applied', 'A few seconds after their damage is applied.', () => s.autoClose, (v) => { s.autoClose = v; }));
      rolls.push({ name: 'Temporary HP resource', desc: 'The Atlas resource temporary HP goes in. Add one by this name in Atlas to see it as a bar.', render: (st) => { st.addText((t) => t.setPlaceholder('Temp HP').setValue(s.tempResource).onChange((v) => { void (async () => { s.tempResource = v.trim() || 'Temp HP'; await p.save(); })(); })); } });
    }

    // ── your game ──
    const sys = p.atlasSystem;
    game.push({
      name: 'Your game system',
      desc: sys
        ? `From Atlas: ${sys.perSquare} ${sys.unit} to a square, ${Math.round(sys.cone * 100) / 100}° cones${sys.bands.length ? `, range bands ${sys.bands.join(', ')}` : ''}. Change it in the collection’s settings.`
        : 'Read from Atlas once a map is open.',
      render: (st) => {
        void p.systemName().then((n) => { if (n) st.setName(`Your game system: ${n}`); });
        // (a system of your own: whose rules it plays by, for what Combat+ does differently in some games)
        const own = p.systemOf();
        if (own && !own.startsWith('builtin:')) {
          const found = p.rulesFound(p.atlasTab());
          const NAMES: Record<string, string> = { pf2e: 'Pathfinder 2e', daggerheart: 'Daggerheart', other: 'Other games (D&D-like)' };
          st.descEl.createDiv({ text: 'A system of your own: Combat+ plays it by the rules chosen here (Pathfinder 2e: its rolls, degrees of success, cones from the edge of the caster’s space; Daggerheart: Hope and Fear).' });
          st.addDropdown((d) => d.addOption('', `Automatic${found ? ` (${NAMES[found]})` : ''}`).addOption('pf2e', NAMES.pf2e).addOption('daggerheart', NAMES.daggerheart).addOption('other', NAMES.other)
            .setValue(s.systemRules?.[own] ?? '').onChange((v) => { void (async () => {
              s.systemRules ??= {};
              if (v) s.systemRules[own] = v; else delete s.systemRules[own];
              await p.save(); p.rulesChanged();
            })(); }));
        }
      },
    });
    game.push({
      name: 'Cone angle',
      desc: 'Empty: your game system’s.',
      render: (st) => { st.addText((t) => {
        t.setPlaceholder(`${Math.round(p.coneAngle(true) * 100) / 100} (from Atlas)`);
        t.setValue(s.coneAngle > 0 ? String(Math.round(s.coneAngle * 100) / 100) : '');
        t.inputEl.type = 'number'; t.inputEl.min = '1'; t.inputEl.max = '170';
        t.onChange((v) => { void (async () => { const n = Number(v); if (!v.trim()) s.coneAngle = 0; else if (n >= 1 && n <= 170) s.coneAngle = n; else return; await p.save(); })(); });
      }); },
    });
    game.push({ name: 'Snap to grid', desc: 'Areas land on the grid. Hold Alt to do the opposite once.', render: (st) => { st.addToggle((t) => t.setValue(s.snap).onChange((v) => { void (async () => { s.snap = v; await p.save(); })(); })); } });
    game.push({
      name: 'Your statblocks’ words',
      desc: 'Statblocks in another language (or worded your own way): one pair a line, your words = the English ones Combat+ reads, e.g. “Attacco con arma da mischia = Melee Weapon Attack”, “Colpito = Hit”, “tiro salvezza su Destrezza = Dexterity saving throw”, “danni da fuoco = fire damage”. Longer ones are read first. Dice in words it can’t read still get a button that rolls them.',
      render: (st) => {
        st.addTextArea((t) => {
          t.setPlaceholder('Attacco con arma da mischia = Melee Weapon Attack\nColpito = Hit').setValue(s.words ?? '');
          t.inputEl.rows = 6; t.inputEl.addClass('sfx-words');
          t.onChange((v) => { s.words = v; setWords(v); p.wordsChanged(); });
        });
      },
    });
    game.push({
      name: 'Where spheres and cubes land',
      desc: 'When snapping. By size: one an odd number of squares across (a 5-foot cube, as Cloud of Daggers) fills squares, its middle in a square’s middle; an even number (a 20-foot-radius sphere) has its middle on a grid corner. Or always one of them, as your table rules.',
      render: (st) => { st.addDropdown((d) => d.addOption('auto', 'By size').addOption('corner', 'Grid corners').addOption('centre', 'Square middles').setValue(s.snapTo ?? 'auto').onChange((v) => { void (async () => { s.snapTo = v as Settings['snapTo']; await p.save(); })(); })); },
    });
    // a round's length: the game system's, as you set it (game systems differ; some have none)
    const sid = p.systemOf();
    const own = ROUND_SECS[sid];
    game.push({
      name: 'Count rounds on lasting spells',
      desc: sid ? `Shows “Round 3” on each, on your screen only. The box: a round’s length (“6 seconds”); empty for rounds only.${own ? ` The game’s own: ${timeOf(own)}.` : ''}` : 'Shows “Round 3” on each, on your screen only. Open an Atlas map to set a round’s length.',
      render: (len) => {
        let box: TextComponent | null = null;
        if (s.showRounds) {
          len.addText((t) => {
            box = t;
            t.setPlaceholder('Rounds only');
            const cur = p.roundSecs(); t.setValue(cur ? timeOf(cur) : '');
            t.setDisabled(!sid);
            // emptied: rounds only (even where the game has a length of its own)
            t.onChange((v) => { void (async () => { const n = secondsOf(v); s.roundSecs[sid] = n > 0 ? n : 0; await p.save(); p.wake(); })(); });
          });
          if (sid && own) len.addExtraButton((b) => b.setIcon('rotate-ccw').setTooltip(`Back to the game’s own (${timeOf(own)})`).onClick(() => { void (async () => { delete s.roundSecs[sid]; box?.setValue(timeOf(own)); await p.save(); p.wake(); })(); }));
        }
        len.addToggle((t) => t.setValue(s.showRounds).onChange((v) => { void (async () => { s.showRounds = v; await p.save(); p.wake(); this.redraw(); })(); }));
      },
    });

    // ── spells ──
    spells.push({
      name: 'Spell bases',
      desc: basesReady() ? `Every note these Bases show is a spell. In the cast window now: ${p.noteChoices.length} spell notes.` : 'Needs Obsidian 1.10 or later with the Bases core plugin on.',
      render: (st) => {
        // the Bases chosen, each with its count, and a box to add one
        const list = st.settingEl.createDiv({ cls: 'sfx-baselist' });
        st.settingEl.addClass('sfx-bases-row');
        for (const b of s.bases) {
          const bst = p.baseState.get(b), n = p.baseNotes.get(b)?.length;
          new Setting(list).setName(b).setDesc(bst === 'missing' ? 'Not found: moved or renamed?' : bst === 'no-bases' ? 'Bases is off.' : n !== undefined ? `${n} notes` : 'Reading…')
            .addButton((x) => x.setIcon('x').setTooltip('Remove').onClick(() => { void (async () => { s.bases = s.bases.filter((y) => y !== b); await p.save(); await p.startBases(); this.redraw(); })(); }));
        }
        new Setting(list).setName('Add a base').setDesc('Start typing its name.')
          .addText((t) => {
            t.setPlaceholder('Compendium/Spells.base');
            new BaseSuggest(this.app, t.inputEl, async (path) => { if (!s.bases.includes(path)) { s.bases = [...s.bases, path]; await p.save(); await p.startBases(); } window.setTimeout(() => this.redraw(), 400); });
          });
      },
    });
    spells.push({
      name: 'Also find spell notes anywhere',
      desc: 'Notes outside your Bases with a school and level, or a “spell” tag.',
      render: (st) => { st.addToggle((t) => t.setValue(s.noteSpells).onChange((v) => { void (async () => { s.noteSpells = v; await p.save(); p.indexSpells(); this.redraw(); })(); })); },
    });
    spells.push({
      name: 'Folder for your saved effects',
      desc: `Where “Save as new…” puts them. You have ${p.stored.length}.`,
      render: (st) => { folder(st, 'Spell Storage', () => s.storage, (v) => { s.storage = v || 'Spell Storage'; }); },
    });
    // buttons taken away by hand (right-click a button: Take its button away)
    if (s.noButton.length) spells.push({
      name: 'Buttons taken away',
      desc: 'Click one to put its button back in statblocks.',
      render: (st) => {
        for (const key of s.noButton) {
          const name = key.replace(/^(spell|ability):/, '');
          st.addButton((b) => b.setButtonText(`${name} (${key.startsWith('spell:') ? 'spell' : 'ability'}) ↺`).setTooltip('Put its button back').onClick(() => { void p.putBack(key, name).then(() => this.redraw()); }));
        }
      },
    });

    // ── the SRD ──
    srd.push({
      name: 'Built-in SRD spells',
      desc: 'Cast any SRD spell with no note of its own (yours win if they share a name). D&D maps only: not offered on a Pathfinder 2e or Daggerheart one. From the SRD 5.2.1 and 5.1 by Wizards of the Coast LLC, under CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/legalcode).',
      render: (st) => {
        st.addDropdown((d) => d.addOption('2024', 'D&D 2024 (SRD 5.2.1)').addOption('2014', 'D&D 2014 (SRD 5.1)').setValue(s.srdEdition).onChange((v) => { void (async () => { s.srdEdition = v === '2014' ? '2014' : '2024'; await p.save(); await p.readSrd(); })(); }));
        st.addToggle((t) => t.setValue(s.srdSpells).onChange((v) => { void (async () => { s.srdSpells = v; await p.save(); await p.readSrd(); this.redraw(); })(); }));
      },
    });
    srd.push({
      name: 'Add SRD notes to your vault',
      desc: 'Its creatures as Atlas statblocks, or its spells as notes you can edit, in this folder. Notes already there are kept.',
      render: (st) => {
        folder(st, 'Combat+ SRD', () => s.srdFolder, (v) => { s.srdFolder = v || 'Combat+ SRD'; });
        st.addButton((b) => b.setButtonText('Creatures…').onClick(() => { void p.pickSrdCreatures(); }));
        st.addButton((b) => b.setButtonText('All spells').onClick(() => { void p.writeSrd('spells').then((n) => new Notice(`Combat+: ${n} SRD spell notes added.`)); }));
      },
    });
    return ([{ rows: top }, { heading: 'Animations', rows: anims }, { heading: 'On the map', rows: map }, { heading: 'Rolling', rows: rolls }, { heading: 'Your game', rows: game }, { heading: 'Spells', rows: spells }, { heading: 'Built-in SRD (D&D 5e)', rows: srd }] as { heading?: string; rows: Row[] }[]).filter((x) => x.rows.length);
  }
}


/** A token in Atlas's library. */
interface LibToken { id: string; name: string; tags?: string[]; collection?: string; imagePath: string; size?: number; showRing?: boolean; statblockPath?: string; playerCharacter?: boolean }

/** A statblock's level (Pathfinder 2e: −1 and up), or null. */
function levelOfFm(fm: Record<string, unknown>): number | null {
  const m = /^\s*([-–−]?\d+)/.exec(String(fm['level'] ?? fm['Level'] ?? '')); return m ? Number(m[1].replace(/[–−]/, '-')) : null;
}
/** A statblock's challenge rating (5, "1/2", "5 (1,800 XP)", { rating: 5 }), or null. */
function crOf(fm: Record<string, unknown>): number | null {
  for (const k of ['cr', 'challenge', 'challenge_rating', 'challengeRating', 'CR']) {
    let v = fm[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) v = (v as Record<string, unknown>)['cr'] ?? (v as Record<string, unknown>)['rating'];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const m = /^\s*(\d+)(?:\s*\/\s*(\d+))?/.exec(String(v ?? ''));
    if (m) return m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1]);
  }
  return null;
}

/** A dotted field of a statblock (`hp`, `stats.0`, `resources.mana`), as Atlas's resources read them. */
function fieldAt(rec: Record<string, unknown>, path: string): unknown {
  let v: unknown = rec;
  for (const part of path.split('.').map((x) => x.trim()).filter(Boolean)) {
    if (Array.isArray(v)) v = /^\d+$/.test(part) ? v[Number(part)] : undefined;
    else if (v && typeof v === 'object') { const o = v as Record<string, unknown>; v = part in o ? o[part] : o[Object.keys(o).find((k) => k.toLowerCase() === part.toLowerCase()) ?? '']; }
    else return undefined;
  }
  return v;
}

/** A resource's starting value as Atlas reads one: a number, "12/27", "45 (6d10+12)", or { current, max }. */
function resourceValue(v: unknown, spent: boolean): { current: number; max: number } | null {
  const n = (x: unknown): number | null => { if (typeof x === 'string' && /^\d+(?:\.\d+)?$/.test(x.trim())) x = Number(x); return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null; };
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>; const max = n(o['max']); const cur = n(o['current'] ?? o['value'] ?? (spent ? 0 : max));
    return max !== null && cur !== null ? { current: Math.min(cur, max), max } : null;
  }
  if (typeof v === 'string') {
    const f = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(v.trim()); if (f) return resourceValue({ current: f[1], max: f[2] }, spent);
    const noted = /^(\d+(?:\.\d+)?)\s*\([^()]*\)$/.exec(v.trim()); if (noted) v = noted[1];
  }
  const max = n(v);
  return max === null ? null : { current: spent ? 0 : max, max };
}

const crText = (cr: number | null): string => cr === null ? 'CR ?' : `CR ${cr === 0.125 ? '1/8' : cr === 0.25 ? '1/4' : cr === 0.5 ? '1/2' : String(cr)}`;

/** The DM picks a creature to summon from Atlas's library: those the spell names, or those that match. */
/** A summoning's choices, made in its first window and kept for the creatures after: slot level, option, how many. */
interface SummonChoice { slot: number; option: number; /** As the DM set it; missing: as the spell says. */ count?: number; pact: boolean | undefined }

class SummonPicker extends Modal {
  private picked = false;
  constructor(app: App, private readonly plugin: AtlasSpellEffects, private readonly tab: Tab, private readonly title: string, private readonly sm: Summons, private readonly plan: SummonChoice, private readonly index: number, private readonly casterId: string | undefined, private readonly done: (pick: LibToken | null) => void) { super(app); }
  private get slot(): number { return this.plan.slot; }
  onOpen(): void {
    this.modalEl.addClass('sfx-modal'); this.modalEl.addClass('sfx-summon');
    const el = this.contentEl;
    const sm = this.sm;
    const plan = this.plan;
    const total = () => plan.count ?? summonPlan(sm, plan.slot, plan.option).count;
    const heading = () => this.titleEl.setText(`Summon: ${this.title}${total() > 1 ? ` (${this.index + 1} of ${total()})` : ''}`);
    heading();
    const what = sm.names ? sm.names.join(', ') || 'no creatures named' : [sm.type, sm.tag].filter(Boolean).join(', ') || 'any creature';
    // (its own two columns, not Obsidian's window's: a theme can lay that out its own way)
    const body = el.createDiv({ cls: 'sfx-summon-body' });
    const left = body.createDiv({ cls: 'sfx-summon-pick' });
    const view = body.createDiv({ cls: 'sfx-summon-view' });
    const info = left.createDiv({ cls: 'sfx-note' });
    const bar = left.createDiv({ cls: 'sfx-summon-bar' });
    const box = left.createDiv({ cls: 'sfx-list' });
    let filter = '';
    let shown: LibToken | null = null;
    // the creature looked at: its token and its statblock's main lines
    const show = (a: LibToken | null, cr: number | null) => {
      if (a === shown) return;
      shown = a; view.empty();
      if (!a) { view.createDiv({ cls: 'sfx-muted', text: 'Point at a creature to see it here.' }); return; }
      const pic = view.createDiv({ cls: 'sfx-summon-token' });
      const src = imageUrl(this.app, a.imagePath);
      if (src) { const i = pic.createEl('img'); i.src = src; i.alt = a.name; i.onerror = () => i.remove(); }
      view.createDiv({ cls: 'sfx-summon-name', text: a.name });
      const fm = this.plugin.statblockFields(a.statblockPath);
      const s = statLines(fm, cr);
      if (s.kind) view.createDiv({ cls: 'sfx-summon-kind', text: s.kind });
      const grid = view.createDiv({ cls: 'sfx-summon-stats' });
      for (const [k, v] of s.lines) { grid.createSpan({ cls: 'sfx-label', text: k }); grid.createSpan({ text: v }); }
      if (s.abilities.length) {
        const ab = view.createDiv({ cls: 'sfx-summon-abilities' });
        for (const [k, v] of s.abilities) { const c = ab.createDiv(); c.createDiv({ cls: 'sfx-label', text: k }); c.createDiv({ text: v }); }
      }
      if (!s.lines.length && !s.abilities.length) view.createDiv({ cls: 'sfx-muted', text: a.statblockPath ? 'Its statblock gives none of its numbers in its properties.' : 'No statblock linked to this token.' });
      if (a.statblockPath) {
        const b = view.createEl('button', { text: 'Open its statblock' });
        b.onclick = () => { void this.app.workspace.openLinkText(a.statblockPath!, '', 'tab'); };
      }
      const go = view.createEl('button', { cls: 'mod-cta', text: `Summon ${a.name}` });
      go.onclick = () => { this.picked = true; this.close(); this.done(a); };
    };
    // (the library read once per slot level, not at each letter typed in the search)
    const cache = new Map<string, ReturnType<AtlasSpellEffects['summonable']>>();
    // a familiar: Pact of the Chain's forms too, for a warlock with it (its caster's note says so, or as last ticked)
    const caster = this.casterId ? this.plugin.tokenById(this.tab, this.casterId) : undefined;
    const who = caster?.name?.trim() ?? '';
    let pact = plan.pact ?? false;
    const extra = (): string[] => (pact ? pactForms(olderForms(sm)) : []);
    const draw = () => {
      heading();
      const k = `${this.slot}|${pact}|${plan.option}`;
      let all = cache.get(k);
      if (!all) { all = this.plugin.summonable(this.tab, sm, this.slot, extra(), plan.option); cache.set(k, all); }
      const max = summonPlan(sm, plan.slot, plan.option).cr ?? null;
      const also = sm.names && sm.type ? `, or any other ${sm.type}${max !== null ? ` of challenge rating ${crText(max).slice(3)} or lower` : ''}` : '';
      info.setText(`From Atlas’s token library: ${what}${pact ? `, ${extra().join(', ')} (Pact of the Chain)` : ''}${also}${max !== null && !sm.names ? (sm.pf ? `, level ${max} or lower` : `, challenge rating ${crText(max).slice(3)} or lower`) : ''}. Point at one to see it; click to summon it.`);
      box.empty();
      const list = all.filter((x) => !filter || x.asset.name.toLowerCase().includes(filter));
      if (!list.length) { box.createDiv({ cls: 'sfx-empty', text: all.length ? 'None match that search.' : sm.names ? 'No token with that name is in Atlas’s library. Add its token there, or change the name in the spell’s window.' : 'No token in Atlas’s library matches. Their statblocks need a type and challenge rating; or change what it summons in the spell’s window.' }); show(null, null); return; }
      for (const { asset, cr } of list.slice(0, 200)) {
        const it = box.createDiv({ cls: 'sfx-item' });
        const th = it.createSpan({ cls: 'sfx-summon-thumb' });
        const src = imageUrl(this.app, asset.imagePath);
        if (src) { const i = th.createEl('img'); i.src = src; i.loading = 'lazy'; i.onerror = () => i.remove(); }
        it.createSpan({ cls: 'sfx-name', text: asset.name }); it.createEl('small', { text: sm.pf ? (cr === null ? 'level ?' : `level ${cr}`) : crText(cr) });
        it.onmouseenter = () => { box.querySelectorAll('.is-on').forEach((x) => x.removeClass('is-on')); it.addClass('is-on'); show(asset, cr); };
        it.onclick = () => { this.picked = true; this.close(); this.done(asset); };
      }
      const first = list[0]; shown = null; show(first.asset, first.cr); box.querySelector('.sfx-item')?.addClass('is-on');
    };
    // (chosen in the first window only: the creatures after it follow it)
    const first = this.index === 0;
    if (first && summonsUpcast(sm) && sm.level) {
      plan.slot = Math.max(sm.level, plan.slot);
      const sel = bar.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Spell slot level' } });
      for (let lv = sm.level; lv <= (sm.pf ? 10 : 9); lv++) sel.createEl('option', { value: String(lv), text: `${sm.pf ? 'Rank' : 'Slot'} ${lv}` });
      sel.value = String(plan.slot);
      sel.onchange = () => { plan.slot = Number(sel.value); delete plan.count; howMany(); draw(); };
    }
    // "One beast of challenge rating 2 or lower, two of 1 or lower…": which
    if (first && sm.options && sm.options.length > 1) {
      const sel = bar.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'What appears' } });
      sm.options.forEach((o, i) => sel.createEl('option', { value: String(i), text: `${o.count} of ${crText(o.cr)} or lower` }));
      sel.value = String(plan.option);
      sel.onchange = () => { plan.option = Number(sel.value); delete plan.count; howMany(); draw(); };
    }
    // how many in all, as the spell says at this slot level; the DM can change it ("up to", a creature counted twice)
    let howMany = () => { /* none */ };
    if (first) {
      const lab = bar.createEl('label', { cls: 'sfx-summon-count', attr: { title: 'How many to summon in all, one after another (Esc stops early)' } });
      lab.appendText('How many');
      const n = lab.createEl('input', { type: 'number', attr: { min: '1', max: '30', step: '1' } });
      howMany = () => { n.value = String(total()); };
      howMany();
      n.onchange = () => { const k = Math.round(Number(n.value)); if (Number.isFinite(k) && k >= 1) plan.count = Math.min(30, k); else delete plan.count; howMany(); heading(); };
    }
    if (sm.pact && first) {
      const lab = bar.createEl('label', { cls: 'sfx-summon-pact', attr: { title: 'A warlock with Pact of the Chain can choose these forms too' } });
      const tick = lab.createEl('input', { type: 'checkbox' });
      lab.appendText('Pact of the Chain');
      const remembered = who ? this.plugin.settings.pactChain[who] : undefined;
      pact = remembered ?? false; plan.pact = pact;
      tick.checked = pact;
      tick.onchange = () => {
        pact = tick.checked; plan.pact = pact;
        if (who) { this.plugin.settings.pactChain[who] = pact; void this.plugin.save(); }
        draw();
      };
      // (not ticked before for this caster: ticked when the caster's note names it)
      if (remembered === undefined && caster?.statblockPath) void this.plugin.notesSay(caster.statblockPath, /\bpact of the chain\b/i).then((yes) => { if (yes && !pact && this.contentEl.isConnected) { pact = true; plan.pact = true; tick.checked = true; draw(); } });
    }
    const find = bar.createEl('input', { type: 'search', attr: { placeholder: 'Search by name' } });
    find.oninput = () => { filter = find.value.trim().toLowerCase(); draw(); };
    window.setTimeout(() => find.focus(), 0);
    // (their statblocks read first: a note with its statblock inline keeps its type and stats in its block)
    info.setText('Reading the library’s statblocks…');
    const svc = call<{ loadedTokenAssets?: () => LibToken[] }>(this.tab.view.serviceManager, 'getAssetService');
    let lib: LibToken[] = []; try { lib = svc?.loadedTokenAssets?.() ?? []; } catch { lib = []; }
    void this.plugin.loadStatblocks(lib.map((a) => a.statblockPath)).finally(() => { if (this.contentEl.isConnected) draw(); });
  }
  onClose(): void { this.contentEl.empty(); if (!this.picked) this.done(null); }
}

/** A token's picture to show: a vault file's, or a web or app address as it is. */
function imageUrl(app: App, path: string | undefined): string {
  if (!path) return '';
  if (/^(?:https?|app|data|blob|file):/i.test(path)) return path;
  const f = app.vault.getAbstractFileByPath(path.replace(/^\/+/, ''));
  return f instanceof TFile ? app.vault.getResourcePath(f) : '';
}

/** A statblock's main lines from its properties (Fantasy Statblocks' and the like): its kind, AC, HP, speed, abilities. */
function statLines(fm: Record<string, unknown>, cr: number | null): { kind: string; lines: [string, string][]; abilities: [string, string][] } {
  const str = (v: unknown): string => Array.isArray(v) ? v.map(str).filter(Boolean).join(', ') : v && typeof v === 'object' ? Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k} ${str(x)}`).join(', ') : v === undefined || v === null ? '' : String(v);
  const kind = [[str(fm['size']), [str(fm['type']), fm['subtype'] ? `(${str(fm['subtype'])})` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' '), str(fm['alignment'])].filter(Boolean).join(', ').replace(/^\w/, (c) => c.toUpperCase());
  const lines: [string, string][] = [];
  const put = (k: string, v: unknown) => { const s = str(v).trim(); if (s) lines.push([k, s]); };
  put('Armour Class', fm['ac'] ?? fm['armor_class'] ?? fm['armour_class']);
  put('Hit Points', [str(fm['hp'] ?? fm['hit_points']), fm['hit_dice'] ? `(${str(fm['hit_dice'])})` : ''].filter(Boolean).join(' '));
  put('Speed', fm['speed']);
  if (cr !== null) lines.push(['Challenge', crText(cr).slice(3)]);
  const names = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
  const keys = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const stats = Array.isArray(fm['stats']) ? fm['stats'] as unknown[] : keys.map((k) => fm[k] ?? fm[k.toUpperCase()]);
  const abilities: [string, string][] = [];
  stats.slice(0, 6).forEach((v, i) => { const n = Number(v); if (Number.isFinite(n) && v !== undefined && v !== null && v !== '') abilities.push([names[i], `${n} (${Math.floor((n - 10) / 2) >= 0 ? '+' : ''}${Math.floor((n - 10) / 2)})`]); });
  return { kind, lines, abilities: abilities.length === 6 ? abilities : [] };
}

/**
 * Combat+'s own look, chosen: what it's made of (else Combat+'s pick from its name, damage and colours), and the forms
 * that kind has (nature's vines or thorns, a ward's sigil, a thing it conjures, the mark on a creature, how a bolt
 * flies, how its time runs, whether the floor shows through). Each "Automatic" says what Combat+ would pick.
 */
function drawnRows(el: HTMLElement, c: LookCtx): void {
  const d: DrawnChoice = { ...(c.drawn ?? {}) };
  const box = el.createDiv({ cls: 'sfx-fields sfx-flush sfx-drawn' });
  const auto = styleOf({ name: c.name, colour: c.colour, ...(c.colour2 ? { colour2: c.colour2 } : {}), ...(c.look ? { look: c.look } : {}), ...(c.roll ? { roll: c.roll } : {}) });
  const kind = d.kind ?? auto;
  const label = (k: string) => KINDS.find(([x]) => x === k)?.[1] ?? k;
  const put = (re = true) => c.set({ drawn: hasDrawn(d) ? { ...d } : undefined }, re);
  const row = (name: string, title: string) => { const r = box.createDiv({ cls: 'sfx-swatches' }); r.createSpan({ cls: 'sfx-label sfx-flush', text: name }); r.title = title; return r; };
  const select = <T,>(r: HTMLElement, opts: readonly [T | undefined, string][], now: T | undefined, set: (v: T | undefined) => void) => {
    const s = r.createEl('select');
    opts.forEach(([, l], i) => s.createEl('option', { value: String(i), text: l }));
    s.value = String(Math.max(0, opts.findIndex(([v]) => v === now)));
    s.onchange = () => { set(opts[Number(s.value)]?.[0]); put(); };
  };
  // what it's made of
  {
    // (another kind chosen: its own colours with it, as its quick colours' first; change them after as you like)
    const r = row('Made of', 'What Combat+ draws it as (its HD look). Automatic: from its name, damage and colours.');
    const opts: [string | undefined, string][] = [[undefined, `Automatic (${label(auto)})`], ...KINDS.map(([k, l]): [string, string] => [k, l])];
    const sel = r.createEl('select');
    opts.forEach(([, l], i) => sel.createEl('option', { value: String(i), text: l }));
    sel.value = String(Math.max(0, opts.findIndex(([v]) => v === d.kind)));
    sel.onchange = () => {
      const v = opts[Number(sel.value)]?.[0] as DrawnChoice['kind'] | undefined;
      if (v) d.kind = v; else delete d.kind;
      const pick = v ? variantsFor(c.name, v)[0] : undefined;
      c.set({ drawn: hasDrawn(d) ? { ...d } : undefined, ...(pick ? { colour: pick[1], colour2: pick[2] } : {}) }, true);
    };
  }
  // its forms, where its kind has them
  if (kind === 'nature') select<number>(row('Form', 'What grows.'), [[undefined, 'Automatic'], ...FORMS.map((f, i): [number, string] => [i, f])], d.form, (v) => { if (v === undefined) delete d.form; else d.form = v; });
  if (kind === 'ward' || kind === 'arcane') select<string>(row('Sigil', 'The school sigil drawn in it.'), [[undefined, 'Its spell’s school'], ['none', 'None'], ...SIGILS.map((x): [string, string] => [x, x.charAt(0).toUpperCase() + x.slice(1)])], d.sigil, (v) => { if (v === undefined) delete d.sigil; else d.sigil = v; });
  if (!c.bolt && !c.onCreature) select<number>(row('Conjures', 'A thing drawn in it, as Spirit Guardians’ spirits or Cloud of Daggers’ blades.'), [[undefined, 'Automatic'], ...THINGS.map(([n, , l]): [number, string] => [n, l])], d.thing, (v) => { if (v === undefined) delete d.thing; else d.thing = v; });
  if (c.onCreature) select<number>(row('Mark', 'What it shows on the creature it’s on.'), [[undefined, 'Automatic'], ...MARKS.map(([n, , l]): [number, string] => [n, l])], d.mark, (v) => { if (v === undefined) delete d.mark; else d.mark = v; });
  if (c.bolt) select<number>(row('Flies as', 'How the bolt goes to its target.'), [[undefined, 'Automatic'], ...BOLTS.map(([n, , l]): [number, string] => [n, l])], d.bolt, (v) => { if (v === undefined) delete d.bolt; else d.bolt = v; });
  select<number>(row('Time', 'How its animation runs (Haste fast, Slow backwards, Time Stop held).'), [[undefined, 'Automatic'], ...TIMES.map(([n, , l]): [number, string] => [n, l])], d.time, (v) => { if (v === undefined) delete d.time; else d.time = v; });
  if (c.lasting && !c.wall) select<boolean>(row('Floor', 'While it lasts: whether the map shows through it, or it hides what’s in it (fog, darkness).'), [[undefined, 'Automatic'], [true, 'Shows through'], [false, 'Hidden under it']], d.see, (v) => { if (v === undefined) delete d.see; else d.see = v; });
}

/** The spell window's moving preview of Combat+'s own look (one at a time: a new one stops the last). */
let previewStop: (() => void) | null = null;
/**
 * Combat+'s HD look as the map will draw it, moving, in the spell window: what it's made of, its forms, its colours,
 * lasting (looping) or going off (again every few seconds). Where HD can't run, its still picture.
 */
function livePreview(el: HTMLElement, c: LookCtx): void {
  previewStop?.(); previewStop = null;
  const box = el.createDiv({ cls: 'sfx-live' });
  box.createDiv({ cls: 'sfx-label sfx-flush', text: 'Preview' });
  const stage = box.createDiv({ cls: 'sfx-live-stage' });
  const spec = { shape: c.shape, angle: c.angle, coneRound: c.coneRound, look: c.look, roll: c.roll, name: c.name, colour: c.colour, colour2: c.colour2, alpha: c.alpha, ...(c.drawn ? { drawn: c.drawn } : {}) };
  const style = styleOf(spec);
  if (!hasShader(style)) { try { stage.appendChild(lookThumb(spec, 220)); } catch { /* none */ } return; }
  const px = 300;
  const { geo } = thumbGeo(spec, px);
  const pal = lookPalette(spec, style);
  const d = c.drawn ?? {};
  const lasting = c.lasting !== false;
  const see = lasting && !c.wall && (d.see ?? (!OBSCURES.has(style) && AURAS.has(style)));
  const make = () => new ShaderLook(geo, style, pal, {
      instant: !lasting, see, onCreature: !!c.onCreature, seconds: 1.6, cellPx: px / 8, seed: c.name || 'preview',
      tempo: d.time ?? tempoOf(c.name), ...(d.sigil ? { school: d.sigil } : {}), mode: style === 'nature' ? d.form ?? natureModeOf(c.name) : 0,
      bolt: c.bolt ? d.bolt ?? boltKindOf(c.name, style) : 0, mark: c.onCreature ? d.mark ?? markOf(c.name) : 0, thing: !c.bolt && !c.onCreature ? d.thing ?? thingOf(c.name) : 0,
  });
  let look: ShaderLook;
  try { look = make(); } catch { try { stage.appendChild(lookThumb(spec, px)); } catch { /* none */ } return; }
  look.canvas.addClass('sfx-live-canvas');
  if (c.alpha !== undefined && c.alpha < 1) look.canvas.style.opacity = String(Math.max(0.1, c.alpha));
  stage.appendChild(look.canvas);
  const t0 = performance.now();
  let raf = 0, made = 0;
  const step = (now: number) => {
    raf = 0;
    if (!box.isConnected) { stop(); return; }
    // (one that goes off: again every few seconds)
    const t = (now - t0) / 1000;
    // (one that goes off: made again for each go)
    const round = lasting ? 0 : Math.floor(t / 2.6);
    if (round !== made) { made = round; const old = look; try { look = make(); } catch { stop(); return; } old.canvas.replaceWith(look.canvas); look.canvas.addClass('sfx-live-canvas'); if (c.alpha !== undefined && c.alpha < 1) look.canvas.style.opacity = String(Math.max(0.1, c.alpha)); try { old.dispose(); } catch { /* gone */ } }
    try { look.draw(lasting ? t : t % 2.6); } catch { stop(); return; }
    raf = (box.win ?? window).requestAnimationFrame(step);
  };
  const stop = () => { if (raf) (box.win ?? window).cancelAnimationFrame(raf); raf = 0; try { look.dispose(); } catch { /* gone */ } if (previewStop === stop) previewStop = null; };
  previewStop = stop;
  raf = window.requestAnimationFrame(step);
}

/** A spell's rolls in a few words: "Dex save DC ?, half: 8d6 fire". */
/** Daggerheart's traits, for its reaction rolls. */
const TRAIT_NAMES: [string, string][] = [['agility', 'Agility'], ['strength', 'Strength'], ['finesse', 'Finesse'], ['instinct', 'Instinct'], ['presence', 'Presence'], ['knowledge', 'Knowledge']];
function rollSummary(r: RollSpec | null): string {
  if (!r) return 'nothing';
  // (Pathfinder 2e and Daggerheart, in their own words)
  if (r.pf || r.dh) {
    const dmg = r.damage.filter((p) => p.dice !== '0').map((p) => `${p.dice}${p.type ? ` ${p.type}` : ''}`).join(' + ');
    const what = r.pf ? (r.kind === 'save' ? `${r.pf.basic ? 'basic ' : ''}${PF_SAVE_LABEL[r.pf.save ?? 'ref']} save${r.dc ? ` DC ${r.dc}` : ''}` : r.kind === 'attack' ? `${r.pf.strike ? 'Strike' : 'attack'}${r.bonus !== undefined ? ` ${r.bonus >= 0 ? '+' : ''}${r.bonus}` : ''}` : r.kind === 'heal' ? 'healing' : 'damage')
      : r.dh!.roll === 'reaction' ? `${r.dh!.trait ? r.dh!.trait[0].toUpperCase() + r.dh!.trait.slice(1) + ' ' : ''}Reaction Roll${r.dh!.difficulty ? ` (${r.dh!.difficulty})` : ''}` : r.dh!.roll === 'duality' ? 'Spellcast Roll' : r.dh!.roll === 'attack' ? `attack${r.bonus !== undefined ? ` ${r.bonus >= 0 ? '+' : ''}${r.bonus}` : ''}` : r.kind === 'heal' ? 'clears Hit Points' : 'damage';
    return `${what}${dmg ? `: ${dmg}` : ''}${r.pf?.every && r.pf.add?.length ? ` (+${r.pf.add[0].dice} a rank)` : ''}`;
  }
  const dmg = r.damage.map((p) => `${p.dice}${p.type ? ` ${p.type}` : ''}`).join(' + ');
  const what = r.kind === 'attack' ? `attack${r.bonus !== undefined ? ` ${r.bonus >= 0 ? '+' : ''}${r.bonus}` : ''}` : r.kind === 'save' ? `${(r.save ?? 'dex').toUpperCase()} save${r.dc ? ` DC ${r.dc}` : ''}${r.half ? ', half' : ''}` : r.kind === 'heal' ? 'healing' : 'damage';
  return `${what}${dmg ? `: ${dmg}` : ''}${r.upcast ? ` (+${r.upcast} a slot level)` : ''}`;
}
