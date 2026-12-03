// What the add-on reads and writes of Atlas VTT: the parts of its map store, its lights, walls and tokens, and its
// canvas, as Atlas has them. Atlas gives add-ons no API, so all of it is optional: whatever isn't there is left be.

import type { WorkspaceLeaf, View } from 'obsidian';
import type { Point } from './geometry';

/** A light's look in Atlas (its editor sets more than these; they are kept as they are). */
/** A combatant of Atlas's initiative tracker: one with a token on the map, or a player at the table / an enemy added by name (no token). */
export interface InitiativeEntryLike {
  id: string; name: string; tokenId?: string; partyMemberId?: string; isNPC?: boolean; statblockPath?: string; conditions?: string[];
}

export interface AtlasEmission {
  bright?: number; dim?: number; color?: string; intensity?: number; animation?: string; angle?: number;
  sourceRadius?: number; darkness?: boolean; kind?: string;
  [field: string]: unknown;
}
export interface AtlasLight { x: number; y: number; rotation?: number; area?: Point[]; emission?: AtlasEmission; [field: string]: unknown }
export interface AtlasLightInput { x: number; y: number; rotation?: number; area?: Point[]; emission: AtlasEmission }
export interface AtlasWall { p1?: Point; p2?: Point; type?: string; blocks?: string; chainId?: string; [field: string]: unknown }
export interface AtlasWallInput { type: 'solid'; p1: Point; p2: Point; blocks?: 'sight' | 'movement'; chainId?: string }
export interface AtlasToken {
  x: number; y: number; size?: number; rotation?: number; name?: string; label?: string; offMap?: boolean;
  isHidden?: boolean; side?: string; vision?: { enabled?: boolean }; statblockName?: string;
  /** The statblock note it is linked to. */
  statblockPath?: string;
  /** Its conditions (ids of its collection's conditions). */
  conditions?: string[];
  [field: string]: unknown;
}

/** Atlas's map store's state: what is on the map, and its actions. */
export interface AtlasState {
  mapPath?: string;
  grid?: { size?: number; offsetX?: number; offsetY?: number };
  objects?: { tokens?: Record<string, AtlasToken>; lights?: Record<string, AtlasLight>; walls?: Record<string, AtlasWall>; measures?: Record<string, Record<string, unknown>>; mapFeatures?: Record<string, { id?: string; name?: string; polygon?: { x: number; y: number }[] }> };
  selectedIds?: string[];
  activeTool?: string;
  selectionMode?: string;
  lightPopover?: string | null;
  /** (before Atlas 0.21: one write for each kind of object; 0.21 on: `addObject`, `patchObject`, `removeObjects`, reached through `opsOf`) */
  addLight?: (light: AtlasLightInput) => string | undefined;
  updateLight?: (id: string, changes: Partial<AtlasLightInput> & Record<string, unknown>) => void;
  deleteLight?: (id: string) => void;
  addWall?: (wall: AtlasWallInput) => string | undefined;
  deleteWall?: (id: string) => void;
  deleteWalls?: (ids: string[]) => void;
  /** Atlas 0.21 on: an object of a kind added (walls, lights, light zones, sounds…), changed, and objects of any kind removed. */
  addObject?: (kind: string, data: Record<string, unknown>) => string;
  patchObject?: (kind: string, id: string, changes: Record<string, unknown>) => void;
  removeObjects?: (ids: readonly string[]) => void;
  /** Atlas 0.21 on: tokens added (their ids). */
  addTokens?: (data: Record<string, unknown>[]) => string[];
  openLightPopover?: (id: string) => void;
  /** Atlas's own areas (kept measurements, Atlas 0.15 on): keeps one and gives its id (null: none kept). */
  addMeasure?: (data: Record<string, unknown>) => string | null;
  updateMeasure?: (id: string, changes: Record<string, unknown>) => void;
  deleteMeasure?: (id: string) => void;
  /** Named areas of a map (Atlas 0.15): difficult terrain among them. */
  addMapFeatures?: (data: readonly { polygon: { x: number; y: number }[]; name: string; terrain?: { difficult?: true } }[]) => string[];
  updateMapFeature?: (id: string, changes: { polygon?: { x: number; y: number }[]; name?: string }) => void;
  deleteMapFeature?: (id: string) => void;
  addToken?: (data: Record<string, unknown>) => string;
  /** Changes to several tokens as one undo step (their resources: hit points…). */
  updateTokens?: (entries: Array<{ id: string; changes: Record<string, unknown> }>) => void;
  deleteToken?: (id: string) => void;
  /** Atlas's Measure tool: its choices (shape, kept, players, colour, look), and the tool in hand. */
  measureTool?: Record<string, unknown>;
  setMeasureTool?: (changes: Record<string, unknown>) => void;
  setActiveTool?: (tool: string) => void;
  /** The area whose window (popover) is open, and closing it. */
  measurePopover?: string | null;
  closeMeasurePopover?: () => void;
  /** Moves a token (its middle) to a spot on the map. */
  moveToken?: (id: string, x: number, y: number) => void;
  /** Adds or takes off a condition on these tokens (one store write). */
  setTokensCondition?: (tokenIds: string[], conditionId: string, active: boolean) => void;
  /** Atlas's initiative tracker: whether a fight is on, and its round. */
  initiative?: { isActive?: boolean; round?: number; entries?: InitiativeEntryLike[] };
  /** Changes a combatant of the initiative tracker (a tokenless one's conditions). */
  updateInitiativeEntry?: (id: string, updates: Record<string, unknown>) => void;
  currentCollectionId?: string;
  isPlayerView?: boolean;
  /** Atlas's DM screen (its statblocks), drawn over the map. */
  isDMScreenOpen?: boolean;
  setDMScreenOpen?: (open: boolean) => void;
}

/** Atlas's collections (its asset service): a collection's settings, its conditions among them. */
export interface AtlasAssets {
  getCollectionSettings(collectionId: string): { conditions?: { id: string; name: string; color?: string; icon?: string }[]; [k: string]: unknown };
  updateCollectionSettings(collectionId: string, settings: Record<string, unknown>): Promise<void>;
}

/** Atlas's undo history (a store of its own). */
export interface AtlasHistoryState { pastStates?: unknown[]; futureStates?: unknown[]; undo?: () => void; redo?: () => void; untracked?: (fn: () => void) => void }
export interface AtlasHistory {
  getState(): AtlasHistoryState;
  subscribe?(listener: (state: AtlasHistoryState) => void): () => void;
  untracked?<T>(fn: () => T): T;
}

export interface AtlasStore {
  getState(): AtlasState;
  /** Atlas's store edits a draft: what the function changes is the change. */
  setState?(change: (draft: AtlasState) => void): void;
  subscribe?(listener: (state: unknown, before: unknown) => void): () => void;
  temporal?: AtlasHistory;
}

/** A node of Atlas's canvas (pixi): only what the add-on looks at. */
export interface CanvasNode {
  label?: string;
  children?: CanvasNode[];
  parent?: CanvasNode | null;
  position?: { x: number; y: number };
  visible?: boolean;
  destroyed?: boolean;
  /** Hidden by this add-on (one of its lights' markers). */
  sfxHidden?: boolean;
}

/** Atlas's map viewport (pixi-viewport). */
export interface AtlasViewport extends CanvasNode {
  x?: number; y?: number;
  scale?: { x: number; y: number };
  toWorld?(x: number, y: number): Point;
  toScreen?(x: number, y: number): Point;
  on?(event: string, fn: () => void): void;
  off?(event: string, fn: () => void): void;
}

/** Atlas's map view (an Obsidian view): its store and its renderer, found through its services. */
export interface AtlasView extends View {
  atlasStore?: AtlasStore;
  serviceManager?: unknown;
}

/** The players' view on a map: what part of it they see (Atlas's renderer's `playersView`). */
/**
 * What the player window shows of a tab's map while it shows it live; null when it shows none. Atlas 0.22 moved it
 * from its renderer to the renderer's map layers.
 */
export function playersViewOf(renderer: unknown): PlayersView | null {
  return call<PlayersView>(renderer, 'playersView') ?? call<PlayersView>(field(renderer, 'layers'), 'playersView') ?? null;
}

export interface PlayersView { view?: { left: number; top: number; right: number; bottom: number }; rotation?: number }

/** The map's measurement, as Atlas's drag ruler reads it. */
export interface Measurement {
  unitDistance?: number; unitType?: string;
  /** Game units one rules square spans (the collection's, whatever the scene sets). */
  ruleDistance?: number;
  /** The game system's range bands (Daggerheart, Shadowdark), and its cone's angle. */
  rangeBands?: readonly { name: string; maxSquares: number }[];
  coneAngle?: number;
  /** How Atlas ends a measured cone: 'round' (unset) or 'flat'. */
  coneEnd?: string;
  /** How diagonal steps count on square grids: 'equidistant' (unset: each 1, as D&D 5e), 'alternating' (5-10-5), 'euclidean', 'manhattan'. */
  diagonalRule?: string;
  /** The unit's name as the GM typed it ("mi", "ly"), the scene's or the collection's. */
  unitName?: string;
  /** When a measured area covers a cell: 'half' (unset), 'centre' or 'any'. */
  areaCellRule?: string;
  /** What a cell of difficult terrain costs a token's move: 'double', or 'none' (unset). */
  difficultTerrain?: string;
}

/** What the add-on reads of one Atlas map tab. */
export interface Tab { leaf: WorkspaceLeaf; view: AtlasView; store: AtlasStore; renderer: unknown; viewport: AtlasViewport; canvas: HTMLCanvasElement }

/** Calls `target[method](...args)` if there is such a method; whatever it gives (undefined if none, or it threw). */
export function call<T = unknown>(target: unknown, method: string, ...args: unknown[]): T | undefined {
  if (!target || (typeof target !== 'object' && typeof target !== 'function')) return undefined;
  const f = (target as Record<string, unknown>)[method];
  if (typeof f !== 'function') return undefined;
  try { return (f as (...a: unknown[]) => T).apply(target, args); } catch { return undefined; }
}

/** A field of something unknown, if it is an object. */
export function field(target: unknown, name: string): unknown {
  return target && (typeof target === 'object' || typeof target === 'function') ? (target as Record<string, unknown>)[name] : undefined;
}

/**
 * Atlas's writes the add-on makes, whichever Atlas it is: one for each kind of object before 0.21 (`addLight`,
 * `deleteWall`, `updateMeasure`…), the same through `addObject`, `patchObject` and `removeObjects` from 0.21 on, where
 * those went. Each is missing (undefined) where neither is there.
 */
export interface AtlasOps {
  addLight?: (light: AtlasLightInput) => string | undefined;
  updateLight?: (id: string, changes: Record<string, unknown>) => void;
  deleteLight?: (id: string) => void;
  addWall?: (wall: AtlasWallInput) => string | undefined;
  deleteWalls?: (ids: string[]) => void;
  updateMeasure?: (id: string, changes: Record<string, unknown>) => void;
  deleteMeasure?: (id: string) => void;
  updateMapFeature?: (id: string, changes: Record<string, unknown>) => void;
  deleteMapFeature?: (id: string) => void;
  addToken?: (data: Record<string, unknown>) => string | undefined;
  deleteToken?: (id: string) => void;
}

export function opsOf(st: AtlasState): AtlasOps {
  const fn = (k: string): ((...a: unknown[]) => unknown) | undefined => {
    const f = (st as unknown as Record<string, unknown>)[k];
    return typeof f === 'function' ? (f as (...a: unknown[]) => unknown) : undefined;
  };
  const add = fn('addObject'), patch = fn('patchObject'), remove = fn('removeObjects');
  const old = <T>(k: string): T | undefined => fn(k) as T | undefined;
  const removeOne = remove ? (id: string) => { remove([id]); } : undefined;
  return {
    addLight: old('addLight') ?? (add ? (light) => add('lights', light) as string : undefined),
    updateLight: old('updateLight') ?? (patch ? (id, ch) => { patch('lights', id, ch); } : undefined),
    deleteLight: old('deleteLight') ?? removeOne,
    addWall: old('addWall') ?? (add ? (wall) => add('walls', wall) as string : undefined),
    deleteWalls: old('deleteWalls') ?? (remove ? (ids) => { remove(ids); } : undefined),
    updateMeasure: old('updateMeasure') ?? (patch ? (id, ch) => { patch('measures', id, ch); } : undefined),
    deleteMeasure: old('deleteMeasure') ?? removeOne,
    updateMapFeature: old('updateMapFeature') ?? (patch ? (id, ch) => { patch('mapFeatures', id, ch); } : undefined),
    deleteMapFeature: old('deleteMapFeature') ?? removeOne,
    addToken: old('addToken') ?? (fn('addTokens') ? (data) => (fn('addTokens')!([data]) as string[] | undefined)?.[0] : undefined),
    deleteToken: old('deleteToken') ?? removeOne,
  };
}
