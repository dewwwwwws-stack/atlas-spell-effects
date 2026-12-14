// Combat+'s own (HD) look for a spell, as chosen in its cast window: what it's made of and its forms, over what
// Combat+ would pick by itself from the spell's name, damage and colours. Saved in a note as words.
import type { Style } from './looks';

/** What's chosen; anything missing: Combat+'s own pick. */
export interface DrawnChoice {
  /** What it's made of (fire, frost, a ward…). */
  kind?: Style;
  /** Nature's form: 0 overgrowth, 1 vines, 2 thorns, 3 flowers, 4 grass. */
  form?: number;
  /** How its time runs: 1 as usual, 2.2 fast, -0.45 slow and backwards, 0 held still. */
  time?: number;
  /** The sigil drawn in ward and arcane looks: a school, or 'none'. */
  sigil?: string;
  /** A lasting area: the floor shows through it (true), or it hides what's in it (false). */
  see?: boolean;
  /** A thing it conjures (see THINGS); 0 none. */
  thing?: number;
  /** On a creature: the mark it leaves (see MARKS); 0 its kind's own look. */
  mark?: number;
  /** A bolt: how it flies (see BOLTS). */
  bolt?: number;
}

export const KINDS: readonly [Style, string][] = [
  ['fire', 'Fire'], ['cold', 'Frost'], ['lightning', 'Lightning'], ['thunder', 'Thunder'], ['acid', 'Acid'], ['poison', 'Poison'],
  ['necrotic', 'Necrotic'], ['radiant', 'Radiant'], ['force', 'Force'], ['psychic', 'Psychic'], ['eldritch', 'Eldritch'], ['arcane', 'Arcane'],
  ['healing', 'Healing'], ['ward', 'Ward'], ['illusion', 'Illusion'], ['portal', 'Portal'], ['time', 'Time'], ['prismatic', 'Prismatic'],
  ['mist', 'Mist or fog'], ['dark', 'Darkness'], ['water', 'Water'], ['wind', 'Wind'], ['earth', 'Earth and stone'], ['nature', 'Plants'],
  ['web', 'Webs'], ['swarm', 'A swarm'],
];
export const FORMS: readonly string[] = ['Overgrowth', 'Vines', 'Thorns', 'Flowers', 'Grass'];
export const TIMES: readonly [number, string, string][] = [[1, 'usual', 'As usual'], [2.2, 'fast', 'Fast'], [-0.45, 'backwards', 'Slow and backwards'], [0, 'still', 'Held still']];
export const SIGILS: readonly string[] = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'];
export const THINGS: readonly [number, string, string][] = [
  [0, 'none', 'None'], [1, 'spirits', 'Spirits circling'], [2, 'daggers', 'Whirling daggers'], [3, 'lights', 'Floating lights'],
  [4, 'sphere', 'A sphere of fire'], [5, 'weapon', 'A spectral weapon'], [6, 'hand', 'A great spectral hand'],
];
export const MARKS: readonly [number, string, string][] = [
  [0, 'none', 'Its kind’s own look'], [1, 'blade', 'A blade circling it'], [2, 'reticle', 'A hunter’s reticle'], [3, 'sleep', 'Sleep'],
  [4, 'daze', 'A daze of stars'], [5, 'hearts', 'Hearts (charmed)'], [6, 'dread', 'Dread (frightened)'], [7, 'blessing', 'A blessing'],
  [8, 'curse', 'A curse'], [9, 'music', 'Music'], [10, 'shell', 'A shell of force'], [12, 'chains', 'Chains'], [13, 'smite', 'A blow of light'],
  [14, 'size', 'Growing or shrinking'], [15, 'blinded', 'Blinded'], [16, 'deafened', 'Deafened'], [17, 'exhaustion', 'Exhaustion'],
  [18, 'grappled', 'Grappled'], [19, 'incapacitated', 'Incapacitated'], [20, 'invisible', 'Invisible'], [21, 'paralysed', 'Paralysed'],
  [22, 'petrified', 'Petrified (stone)'], [23, 'poisoned', 'Poisoned'], [24, 'prone', 'Prone'], [25, 'frozen', 'Frozen'], [26, 'slowed', 'Slowed'],
  [27, 'hasted', 'Hasted'], [28, 'burning', 'Burning'], [29, 'bleeding', 'Bleeding'], [30, 'bark', 'Bark skin'], [31, 'aloft', 'Aloft (flying)'],
  [32, 'sight', 'Sight'], [33, 'water', 'Water'], [34, 'shape', 'Changing shape'],
];
export const BOLTS: readonly [number, string, string][] = [
  [1, 'orb', 'An orb'], [2, 'beam', 'A beam'], [3, 'darts', 'Darts'], [4, 'lightning', 'A stroke of lightning'],
  [5, 'slash', 'A slash'], [6, 'thrust', 'A thrust'], [7, 'smash', 'A smash'], [8, 'claw', 'Claws'], [9, 'bite', 'A bite'],
  [10, 'arrow', 'An arrow'], [11, 'thrown', 'A thrown weapon'], [12, 'bolt', 'A crossbow bolt'], [13, 'bullet', 'A sling bullet'],
];

const KIND_SET = new Set<string>(KINDS.map(([k]) => k));
const byKey = (list: readonly [number, string, string][], v: unknown): number | undefined => {
  const s = String(v ?? '').trim().toLowerCase();
  return list.find(([, k, l]) => k === s || l.toLowerCase() === s)?.[0];
};
const keyOf = (list: readonly [number, string, string][], n: number | undefined): string | undefined => n === undefined ? undefined : list.find(([x]) => x === n)?.[1];

/** Whether anything is chosen. */
export const hasDrawn = (d: DrawnChoice | undefined): d is DrawnChoice => !!d && Object.values(d).some((v) => v !== undefined);

/** As a note's property: words ("kind: cold, time: still"). */
export function drawnToProp(d: DrawnChoice | undefined): Record<string, unknown> | undefined {
  if (!hasDrawn(d)) return undefined;
  const out: Record<string, unknown> = {};
  if (d.kind) out['kind'] = d.kind;
  if (d.form !== undefined) out['form'] = (FORMS[d.form] ?? FORMS[0]).toLowerCase();
  if (d.time !== undefined) out['time'] = TIMES.find(([n]) => n === d.time)?.[1] ?? 'usual';
  if (d.sigil) out['sigil'] = d.sigil;
  if (d.see !== undefined) out['see-through'] = d.see;
  if (d.thing !== undefined) out['thing'] = keyOf(THINGS, d.thing);
  if (d.mark !== undefined) out['mark'] = keyOf(MARKS, d.mark);
  if (d.bolt !== undefined) out['bolt'] = keyOf(BOLTS, d.bolt);
  return out;
}

/** Read back from a note's property (anything it can't read: Combat+'s own pick). */
export function drawnFromProp(v: unknown): DrawnChoice | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const d: DrawnChoice = {};
  const kind = String(o['kind'] ?? '').trim().toLowerCase(); if (KIND_SET.has(kind)) d.kind = kind as Style;
  const form = FORMS.findIndex((f) => f.toLowerCase() === String(o['form'] ?? '').trim().toLowerCase()); if (form >= 0) d.form = form;
  const time = TIMES.find(([, k]) => k === String(o['time'] ?? '').trim().toLowerCase()); if (time) d.time = time[0];
  const sigil = String(o['sigil'] ?? '').trim().toLowerCase(); if (sigil === 'none' || SIGILS.includes(sigil)) d.sigil = sigil;
  if (typeof o['see-through'] === 'boolean') d.see = o['see-through'];
  const thing = byKey(THINGS, o['thing']); if (thing !== undefined) d.thing = thing;
  const mark = byKey(MARKS, o['mark']); if (mark !== undefined) d.mark = mark;
  const bolt = byKey(BOLTS, o['bolt']); if (bolt !== undefined) d.bolt = bolt;
  return hasDrawn(d) ? d : undefined;
}
