/**
 * Daggerheart: its rolls read from a feature's or domain card's text, and rolled by its rules.
 *
 * - An adversary's attack: the GM's d20 plus its attack modifier against each target's Evasion (an adversary's:
 *   its Difficulty); a natural 20 succeeds and adds its damage dice's highest total.
 * - A PC's attack or Spellcast Roll: the Duality Dice (two d12s, Hope and Fear) plus its trait against each
 *   target's Difficulty, one roll for all; matching dice a critical success (with Hope).
 * - A reaction roll: each target's, against the Difficulty given (else the one making them roll); a critical success
 *   ignores what it would do on a success.
 * - Damage: rolled once for all; resistance halves it (rounded up), immunity ignores it; then the target's thresholds
 *   say how many Hit Points it marks (1 below Major, 2 from Major, 3 from Severe, none at 0).
 * - Advantage and disadvantage: a d6 added or taken away (the GM: a second d20, the higher or lower kept); against a
 *   Vulnerable target with advantage, a Hidden one with disadvantage.
 */
import type { CastRoll, Edge, RollRow, RollSpec, Stats, Target, Outcome } from './rolls';

export type DhType = 'phy' | 'mag' | '';
export interface DhPart { dice: string; type: DhType }
export interface DhInfo {
  /** Who rolls it: an adversary's d20 attack, a PC's Duality Dice (an attack or a Spellcast Roll), or each target's reaction roll. */
  roll: 'attack' | 'duality' | 'reaction' | 'none';
  /** The trait it's rolled with (a reaction roll's, a trait attack's). */
  trait?: string;
  /** A Difficulty it names ("Agility Reaction Roll (14)", "Spellcast Roll (13)"). */
  difficulty?: number;
  dice: DhPart[];
  /** Its dice count from the caster: their Proficiency, or their Spellcast trait. */
  per?: 'proficiency' | 'spellcast';
  /** Direct damage: no Armor Slots against it. */
  direct?: boolean;
  /** A reaction roll's damage on a success: half. */
  half?: boolean;
  /** It clears Hit Points (healing). */
  heal?: boolean;
  /** An attack modifier that's dice ("ATK: +2d4"): rolled and added. */
  atkDice?: string;
}
export interface DhStats {
  difficulty?: number; evasion?: number; major?: number; severe?: number; hp?: number; atk?: number; armor?: number;
  resist: DhType[]; immune: DhType[]; minion?: number; proficiency?: number; spellcast?: number;
  traits: Record<string, number>;
}

const TRAITS = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'];
const num = (s: string | undefined): number | undefined => { if (s === undefined) return undefined; const n = Number(String(s).replace(/[−–]/, '-').replace(/\s+/g, '')); return Number.isFinite(n) ? n : undefined; };
const plain = (t: string): string => t.replace(/\*+|_+/g, '').replace(/[−–]/g, '-');
const typeOf = (w: string | undefined): DhType => { const x = (w ?? '').toLowerCase(); return x.startsWith('phy') ? 'phy' : x.startsWith('mag') ? 'mag' : ''; };
/** "phy", "mag", "phy/mag": its types. */
const typesOf = (w: string | undefined): DhType[] => (w ?? 'phy').split('/').map(typeOf).filter(Boolean);
const DICE = String.raw`(\d*d\d+(?:\s*[+-]\s*\d+)?|\d+)`;

/** Text written the Daggerheart way: a reaction roll, a Spellcast Roll, an adversary's stat line or standard attack. */
export function isDhText(text: string): boolean {
  const t = plain(text);
  return /\b(?:Agility|Strength|Finesse|Instinct|Presence|Knowledge)\s+Reaction\s+Roll\b/.test(t) || /\bSpellcast\s+Roll\b/.test(t)
    || /\bDifficulty:?\s*\d+\s*\|\s*Thresholds\b/i.test(t) || /\bATK:?\s*[+-]?\d+\s*\|/.test(t);
}

/** What a feature's or domain card's text rolls, the Daggerheart way; null when it rolls nothing. */
export function dhSpecOf(text: string): RollSpec | null {
  const t = plain(text);
  const info: DhInfo = { roll: 'none', dice: [] };
  // its damage: "1d12+3 physical damage", "2d4+9 direct magic damage", "d8+2 magic damage using your Proficiency"
  const dmg = new RegExp(DICE + String.raw`\s+(direct\s+)?(physical|magic|phy|mag)\s+damage`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = dmg.exec(t))) { info.dice.push({ dice: m[1].replace(/\s+/g, ''), type: typeOf(m[3]) }); if (m[2]) info.direct = true; if (info.dice.length >= 1) break; }
  if (/using your Proficiency/i.test(t)) info.per = 'proficiency';
  else if (/using your Spellcast trait/i.test(t)) info.per = 'spellcast';
  // an adversary's standard attack: "ATK: +1 | Longbow: Far | 1d8+3 phy"
  const std = new RegExp(String.raw`\bATK:?\s*([+-]?\d+(?:d\d+)?)\s*\|\s*([^|:]+?):?\s*\|?\s*([A-Za-z ]+?)\s*\|\s*` + DICE + String.raw`\s*((?:phy|mag|physical|magic)(?:\s*\/\s*(?:phy|mag|physical|magic))?)?`, 'i').exec(t);
  const react = /\b(?:(Agility|Strength|Finesse|Instinct|Presence|Knowledge)\s+)?Reaction\s+Roll(?:\s*\((\d+)\))?/i.exec(t);
  const spell = /\bSpellcast\s+Roll(?:\s*\((\d+)\))?/i.exec(t);
  const trait = /\bmake an?\s+(Agility|Strength|Finesse|Instinct|Presence|Knowledge)\s+Roll(?:\s*\((\d+)\))?\s+against/i.exec(t);
  const attack = /\bmake an attack\b/i.test(t) || /\battack (?:against|all)\b/i.test(t);
  const heal = /\bclear\s+(\d*d\d+(?:[+-]\d+)?|\d+|an?)\s+(?:Hit Points?|HP)\b/i.exec(t);
  const spec: RollSpec = { kind: 'damage', damage: [], dh: info };
  // (a reaction roll that comes first: one after a Spellcast Roll is what that roll's success brings)
  const first = (x: RegExpExecArray | null) => !!x && !!react && x.index < react.index;
  if (react && (!std || react.index < (std.index ?? 0)) && !first(spell) && !first(trait)) {
    info.roll = 'reaction'; info.trait = (react[1] ?? '').toLowerCase();
    if (react[2]) info.difficulty = Number(react[2]);
    if (/succeed\w*\s+(?:on it\s+)?take half|on a success,? (?:they |the target )?takes? half|half damage on a success/i.test(t)) info.half = true;
    spec.kind = 'save';
  } else if (spell || trait) {
    info.roll = 'duality';
    const d = spell?.[1] ?? trait?.[2]; if (d) info.difficulty = Number(d);
    if (trait) info.trait = trait[1].toLowerCase(); else info.trait = 'spellcast';
    spec.kind = 'attack';
  } else if (std) {
    info.roll = 'attack';
    if (/d/.test(std[1])) info.atkDice = std[1].replace(/^\+/, ''); else spec.bonus = Number(std[1]);
    // (both types, "phy/mag": its damage is each, so only resisting both halves it)
    const ts = typesOf(std[5]); info.dice = ts.map((ty, i) => ({ dice: i ? '0' : std[4].replace(/\s+/g, ''), type: ty }));
    spec.kind = 'attack';
  } else if (attack) {
    info.roll = 'attack'; spec.kind = 'attack';
  } else if (heal && !info.dice.length) {
    info.heal = true; const n = /^an?$/i.test(heal[1]) ? '1' : heal[1];
    info.dice = [{ dice: n, type: '' }]; spec.kind = 'heal';
  } else if (!info.dice.length) return null;
  spec.damage = info.dice.map((p) => ({ dice: p.dice, type: p.type === 'phy' ? 'physical' : p.type === 'mag' ? 'magic' : '' }));
  // the conditions it gives on a hit or a failure
  const conds = [...new Set([...t.matchAll(/\b(?:becomes?|making them|is|are|they're|be)\s+(?:temporarily\s+)?(Vulnerable|Restrained|Hidden)\b/gi)].map((x) => x[1][0].toUpperCase() + x[1].slice(1).toLowerCase()))];
  if (conds.length) spec.conds = conds;
  if (info.roll === 'none' && !info.heal && !info.dice.length) return null;
  return spec;
}

/** A Daggerheart statblock's numbers: its fields, else its text ("Difficulty: 10 | Thresholds: 4/8 | HP: 3"). */
export function dhStatsOf(f: Record<string, unknown>, text: string): DhStats | null {
  const t = plain(text);
  // (a property by any of its names, however written, "Major Threshold", "majorThreshold", "major-threshold", and inside
  // a group of them, "thresholds: {major: 8}" or "stats: {evasion: 12}")
  const key = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const filled = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== '';
  const find = (o: Record<string, unknown>, ks: string[], depth: number): unknown => {
    for (const k of ks) { const hit = Object.keys(o).find((x) => key(x) === key(k)); if (hit && filled(o[hit]) && typeof o[hit] !== 'object') return o[hit]; }
    for (const k of ks) { const hit = Object.keys(o).find((x) => key(x) === key(k)); if (hit && filled(o[hit]) && Array.isArray(o[hit])) return o[hit]; }
    if (depth > 0) for (const v of Object.values(o)) if (v && typeof v === 'object' && !Array.isArray(v)) { const got = find(v as Record<string, unknown>, ks, depth - 1); if (got !== undefined) return got; }
    return undefined;
  };
  const get = (...keys: string[]): unknown => find(f, keys, 3);
  const n = (v: unknown): number | undefined => num(String(v ?? '').match(/[+-]?\d+/)?.[0]);
  const s: DhStats = { resist: [], immune: [], traits: {} };
  s.difficulty = n(get('difficulty')) ?? num(/\bDifficulty:?\s*(\d+)/i.exec(t)?.[1]);
  s.evasion = n(get('evasion')) ?? num(/\bEvasion:?\s*(\d+)/i.exec(t)?.[1]);
  // its thresholds: "8/15", "8, 15", [8, 15], or Major and Severe on their own (in properties or its text)
  const thv = get('thresholds', 'damage_thresholds', 'damagethreshold', 'threshold');
  const th = Array.isArray(thv) ? thv.join('/') : String(thv ?? '') || (/\b(?:Damage\s+)?Thresholds?\s*[:|]?\s*(\d+\s*[/,|]\s*\d+)/i.exec(t)?.[1] ?? '');
  const tm = /(\d+)\s*[/,|]\s*(\d+)/.exec(th);
  const words = (w: string) => num(new RegExp(String.raw`\b${w}(?:\s+(?:damage\s+)?threshold)?\s*[:|]?\s*\|?\s*(\d+)`, 'i').exec(t)?.[1]);
  s.major = n(get('major', 'major_threshold', 'threshold_major', 'major_damage', 'major_damage_threshold')) ?? num(tm?.[1]) ?? words('Major');
  s.severe = n(get('severe', 'severe_threshold', 'threshold_severe', 'severe_damage', 'severe_damage_threshold')) ?? num(tm?.[2]) ?? words('Severe');
  s.hp = n(get('hp', 'hit_points')) ?? num(/\bHP:?\s*(\d+)/.exec(t)?.[1]);
  s.atk = n(get('atk', 'attack', 'attack_modifier')) ?? num(/\bATK:?\s*([+-]?\d+)/.exec(t)?.[1]);
  s.armor = n(get('armor', 'armor_score', 'armor_slots')) ?? num(/\bArmor(?:\s+Score)?:?\s*(\d+)/i.exec(t)?.[1]);
  s.proficiency = n(get('proficiency')) ?? num(/\bProficiency:?\s*(\d+)/i.exec(t)?.[1]);
  for (const k of TRAITS) { const v = n(get(k)) ?? num(new RegExp(String.raw`\b${k}:?\s*([+-]?\d+)`, 'i').exec(t)?.[1]); if (v !== undefined) s.traits[k] = v; }
  // its Spellcast trait: a number, or the trait it is ("Spellcast: Knowledge")
  const sc = get('spellcast', 'spellcast_trait') ?? /\bSpellcast(?:\s+trait)?:?\s*([+-]?\d+|Agility|Strength|Finesse|Instinct|Presence|Knowledge)\b/i.exec(t)?.[1];
  if (sc !== undefined) { const v = n(sc); s.spellcast = v ?? s.traits[String(sc).toLowerCase()]; }
  for (const m of t.matchAll(/\b(?:is |are )?resist(?:ant|ance) to (physical|magic)(?: and (physical|magic))? damage/gi)) { s.resist.push(typeOf(m[1])); if (m[2]) s.resist.push(typeOf(m[2])); }
  for (const m of t.matchAll(/\bimmun(?:e|ity) to (physical|magic) damage/gi)) s.immune.push(typeOf(m[1]));
  const mn = /\bMinion\s*\((\d+)\)/i.exec(t); if (mn) s.minion = Number(mn[1]);
  // (Atlas's Daggerheart statblock is its generic creature: its Armor number, where nothing else says, is its Difficulty)
  if (s.difficulty === undefined && s.evasion === undefined) { const ac = n(get('ac', 'armor_class')); if (ac !== undefined) s.difficulty = ac; }
  if (s.difficulty === undefined && s.evasion === undefined && s.major === undefined) return null;
  return s;
}

/** The Hit Points a damage total marks against thresholds (1, 2 or 3; none at 0). */
export function hpMarked(total: number, major: number | undefined, severe: number | undefined): number | undefined {
  if (total <= 0) return 0;
  if (major === undefined || severe === undefined) return undefined;
  return total >= severe ? 3 : total >= major ? 2 : 1;
}
const SEV = ['none', 'Minor', 'Major', 'Severe'];

/** The highest a formula's dice can roll ("3d6+2": 18). */
export function diceMax(f: string): number { const m = /^(\d*)d(\d+)/.exec(f.replace(/\s+/g, '')); return m ? (Number(m[1] || 1)) * Number(m[2]) : 0; }

/** A damage total on a creature: its resistance and immunity, then its thresholds; and with an Armor Slot (a PC's). */
function onTarget(total: number, types: DhType[], s: DhStats | undefined, direct: boolean, half: boolean, pc = s?.evasion !== undefined && s.difficulty === undefined): { rolled: number; damage: number; why?: string } {
  let d = half ? Math.ceil(total / 2) : total; const why: string[] = [];
  const all = (list: DhType[]) => types.length > 0 && types.every((x) => x && list.includes(x));
  if (s && all(s.immune)) return { rolled: d, damage: 0, why: 'immune' };
  if (s && all(s.resist)) { d = Math.ceil(d / 2); why.push('resistant: halved'); }
  if (s?.minion !== undefined && d > 0) return { rolled: d, damage: s.hp ?? 1, why: [...why, `Minion: defeated${d >= s.minion ? `, and ${Math.floor(d / s.minion)} more within range` : ''}`].join('; ') };
  const marks = hpMarked(d, s?.major, s?.severe);
  if (marks === undefined) return { rolled: d, damage: d === 0 ? 0 : 1, why: [...why, `${d} damage: ${s ? 'no thresholds on their note (add major and severe, or thresholds: 8/15)' : 'no statblock or note to read thresholds from'}, 1 HP marked (judge it)`].join('; ') };
  why.push(`${d} damage: ${SEV[marks]}${marks ? `, ${marks} HP` : ''}`);
  // (a PC's armour: an Armor Slot takes it a threshold down)
  if (s && pc && (s.armor ?? 0) > 0 && !direct && marks > 0) why.push(`an Armor Slot: ${marks - 1} HP`);
  return { rolled: d, damage: marks, why: why.join('; ') };
}

const has = (conds: readonly string[] | undefined, n: string) => !!conds?.some((c) => c.toLowerCase().includes(n));
/** Advantage and disadvantage on a roll against a target: Vulnerable gives advantage, Hidden disadvantage; they cancel. */
function edgeOn(base: Edge, t: Target): { edge: Edge; note: string } {
  const a = base === 'advantage' || has(t.conds, 'vulnerable'), d = base === 'disadvantage' || has(t.conds, 'hidden');
  const why = [has(t.conds, 'vulnerable') ? 'advantage: Vulnerable' : '', has(t.conds, 'hidden') ? 'disadvantage: Hidden' : ''].filter(Boolean).join('; ');
  return { edge: a && d ? 'normal' : a ? 'advantage' : d ? 'disadvantage' : 'normal', note: why };
}

export function rollDaggerheart(spec: RollSpec, caster: Stats | null, targets: Target[], opts: {
  edge?: Edge; d20: (edge: Edge, whose: { id: string; name: string } | null, kind: string, mod?: number) => { r: number[]; k: number };
  roll: (formula: string, crit: boolean, kind?: string) => { total: number; text: string };
}): CastRoll {
  const info = spec.dh!; const me = caster?.dh;
  const base = opts.edge ?? 'normal';
  // its dice: as many as the caster's Proficiency or Spellcast trait where it says so
  const count = info.per === 'proficiency' ? me?.proficiency ?? 1 : info.per === 'spellcast' ? Math.max(0, me?.spellcast ?? 1) : undefined;
  // (its damage as set: read from its text, or changed in its window)
  const src: DhPart[] = spec.damage.length ? spec.damage.map((p) => ({ dice: p.dice, type: typeOf(p.type) })) : info.dice;
  const parts = src.filter((p) => p.dice !== '0').map((p) => ({ ...p, dice: /^d\d/.test(p.dice) ? `${count ?? 1}${p.dice}` : p.dice }));
  const formula = parts.map((p) => `${p.dice}${p.type ? ` ${p.type}` : ''}`).join(' + ');
  const types = src.map((p) => p.type).filter(Boolean);
  const rollAll = (crit: boolean) => { let total = 0; const txt: string[] = []; for (const p of parts) { const r = opts.roll(p.dice, false); total += r.total + (crit ? diceMax(p.dice) : 0); txt.push(String(r.total) + (crit ? ` + ${diceMax(p.dice)}` : '')); } return { total, text: txt.join(' + ') }; };
  const perNote = info.per && count === undefined ? '' : info.per === 'proficiency' && me?.proficiency === undefined ? 'Proficiency ? (1 used)' : info.per === 'spellcast' && me?.spellcast === undefined ? 'Spellcast ? (1 used)' : '';
  const rowOf = (t: Target, outcome: Outcome | 'unknown', dmg: { rolled: number; damage: number; why?: string }, extra: Partial<RollRow>): RollRow =>
    ({ id: t.id, name: t.name, outcome, ...dmg, hp: true, ...extra });

  if (info.heal) {
    const r = opts.roll(parts[0]?.dice ?? '1', false, 'healing');
    return { header: 'Clears Hit Points', damageText: `${parts[0]?.dice ?? '1'}: ${r.total}`, rows: targets.map((t) => ({ id: t.id, name: t.name, outcome: 'heal' as const, rolled: r.total, damage: r.total, hp: true })) };
  }

  // an adversary's attack: the GM's d20 against Evasion (or an adversary's Difficulty)
  if (info.roll === 'attack') {
    // (an attack modifier that's dice: rolled once)
    const bonus = info.atkDice ? opts.roll(info.atkDice, false).total : spec.bonus ?? me?.atk;
    // (its damage rolled once, after the first attack roll)
    const dmgRoll = { n: undefined as unknown as { total: number; text: string }, c: undefined as { total: number; text: string } | undefined };
    const rows = targets.map((t): RollRow => {
      const s = t.stats?.dh; const against = s?.evasion ?? s?.difficulty;
      const e = edgeOn(base, t);
      const { r, k } = opts.d20(e.edge, null, 'attack', bonus);
      const crit = k === 20;
      if (!dmgRoll.n) dmgRoll.n = rollAll(false);
      const hits = crit || (bonus !== undefined && against !== undefined ? k + bonus >= against : undefined);
      if (crit && !dmgRoll.c) dmgRoll.c = { total: dmgRoll.n.total + parts.reduce((a, p) => a + diceMax(p.dice), 0), text: `${dmgRoll.n.text} + ${parts.reduce((a, p) => a + diceMax(p.dice), 0)}` };
      const total = crit ? dmgRoll.c!.total : dmgRoll.n.total;
      const outcome: Outcome | 'unknown' = hits === undefined ? 'unknown' : crit ? 'crit' : hits ? 'hit' : 'miss';
      const dmg = hits === false ? { rolled: 0, damage: 0 } : onTarget(total, types, s, !!info.direct, false, t.pc ?? undefined);
      const note = [e.note, crit ? 'natural 20: its dice’s highest added' : '', bonus === undefined ? 'attack modifier ?' : '', against === undefined ? 'Evasion ?' : ''].filter(Boolean).join('; ');
      return rowOf(t, outcome, dmg, { d20: r, kept: k, vs: s?.evasion !== undefined ? 'Evasion' : 'Difficulty', ...(bonus !== undefined ? { bonus } : {}), ...(against !== undefined ? { against } : {}), ...(note ? { note } : {}), ...(hits !== false && spec.conds?.length ? { conds: spec.conds } : {}) });
    });
    return { header: `Attack ${bonus === undefined ? '(modifier ?)' : `${info.atkDice ? `+${info.atkDice} (${bonus})` : `${bonus >= 0 ? '+' : ''}${bonus}`}`} vs Evasion`, damageText: parts.length && dmgRoll.n ? `${formula}: ${dmgRoll.n.total}${dmgRoll.c ? ` (critical: ${dmgRoll.c.total})` : ''}` : '', rows };
  }

  // a PC's attack or Spellcast Roll: the Duality Dice once, against each target's Difficulty
  if (info.roll === 'duality') {
    const trait = info.trait ?? 'spellcast';
    const bonus = trait === 'spellcast' ? me?.spellcast : me?.traits[trait];
    const hope = opts.roll('1d12', false, 'Hope').total, fear = opts.roll('1d12', false, 'Fear').total;
    const crit = hope === fear;
    const withWhat = crit ? 'critical success' : hope > fear ? 'with Hope' : 'with Fear';
    const n = rollAll(false), c = crit ? { total: n.total + parts.reduce((a, p) => a + diceMax(p.dice), 0) } : null;
    // (the d6 of advantage or disadvantage: thrown once, only when someone has it)
    let six: number | undefined;
    const advDieNow = () => (six ??= opts.roll('1d6', false, 'advantage die').total);
    const rows = targets.map((t): RollRow => {
      const s = t.stats?.dh; const against = info.difficulty ?? s?.difficulty ?? s?.evasion;
      const e = edgeOn(base, t);
      const sum = hope + fear + (bonus ?? 0) + (e.edge === 'advantage' ? advDieNow() : e.edge === 'disadvantage' ? -advDieNow() : 0);
      const hits = crit || (against !== undefined ? sum >= against : undefined);
      const outcome: Outcome | 'unknown' = hits === undefined ? 'unknown' : crit ? 'crit' : hits ? 'hit' : 'miss';
      const dmg = !parts.length || hits === false ? { rolled: 0, damage: 0 } : onTarget(c ? c.total : n.total, types, s, !!info.direct, false);
      const note = [`${hope} Hope + ${fear} Fear${e.edge !== 'normal' ? ` ${e.edge === 'advantage' ? '+' : '−'} ${advDieNow()} (${e.edge})` : ''}: ${sum} ${withWhat}`, e.note, bonus === undefined ? `${trait} ? (+0 used)` : '', perNote].filter(Boolean).join('; ');
      return rowOf(t, outcome, dmg, { ...(bonus !== undefined ? { bonus } : {}), ...(against !== undefined ? { against } : {}), note, ...(hits !== false && spec.conds?.length ? { conds: spec.conds } : {}) });
    });
    return { header: `${trait === 'spellcast' ? 'Spellcast Roll' : `${trait[0].toUpperCase()}${trait.slice(1)} Roll`}: ${withWhat}`, damageText: parts.length ? `${formula}: ${n.total}${c ? ` (critical: ${c.total})` : ''}` : '', rows };
  }

  // a reaction roll: each target's, against the Difficulty it names, else the one making them roll
  if (info.roll === 'reaction') {
    const dc = info.difficulty ?? me?.difficulty;
    const n = parts.length ? rollAll(false) : { total: 0, text: '' };
    const trait = info.trait ?? '';
    const rows = targets.map((t): RollRow => {
      const s = t.stats?.dh;
      const pcT = t.pc ?? (s?.evasion !== undefined && s.difficulty === undefined);
      const failed = parts.length ? onTarget(n.total, types, s, !!info.direct, false, pcT) : { rolled: 0, damage: 0 };
      const saved = parts.length && info.half ? onTarget(n.total, types, s, !!info.direct, true, pcT) : { rolled: 0, damage: 0 };
      const conds = spec.conds?.length ? { conds: spec.conds } : {};
      // a player's own: Success or Failure on its card
      if (t.own) return rowOf(t, 'unknown', failed, { ...(dc !== undefined ? { against: dc } : {}), note: `their player rolls a ${trait ? trait[0].toUpperCase() + trait.slice(1) + ' ' : ''}Reaction Roll`, own: { saved, failed }, ...conds });
      const isPc = pcT;
      const e = edgeOn(base, t);
      let sum: number, crit: boolean, note: string, kept: number | undefined, d20: number[] | undefined;
      const bonus = isPc ? s?.traits[trait] : undefined;
      if (isPc) {
        // (a PC rolled for: the Duality Dice and their trait)
        const h = opts.roll('1d12', false, 'Hope').total, f = opts.roll('1d12', false, 'Fear').total, a = e.edge === 'normal' ? 0 : opts.roll('1d6', false, 'advantage die').total;
        crit = h === f; sum = h + f + (bonus ?? 0) + (e.edge === 'advantage' ? a : -a);
        note = `${h} Hope + ${f} Fear: ${sum}${crit ? ', critical success' : ''}${bonus === undefined ? `; ${trait} ? (+0 used)` : ''}`;
      } else {
        // (an adversary: the GM's d20; a natural 20 succeeds)
        const g = opts.d20(e.edge, { id: t.id, name: t.name }, 'save'); d20 = g.r; kept = g.k;
        crit = g.k === 20; sum = g.k; note = crit ? 'natural 20: succeeds' : '';
      }
      note = [note, e.note, dc === undefined ? 'Difficulty ?' : ''].filter(Boolean).join('; ');
      const ok = crit || (dc !== undefined ? sum >= dc : undefined);
      if (ok === undefined) return rowOf(t, 'unknown', failed, { ...(d20 ? { d20, kept } : {}), note, ...conds });
      // (a critical success ignores what it would do on a success: no damage)
      const outcome: Outcome = crit && isPc ? 'critSaved' : ok ? 'saved' : 'failed';
      return rowOf(t, outcome, outcome === 'failed' ? failed : outcome === 'critSaved' ? { rolled: 0, damage: 0 } : saved, { vs: 'Difficulty', ...(d20 ? { d20, kept } : {}), ...(bonus !== undefined ? { bonus } : {}), ...(dc !== undefined ? { against: dc } : {}), note, ...(outcome === 'failed' ? conds : {}) });
    });
    return { header: `${trait ? trait[0].toUpperCase() + trait.slice(1) + ' ' : ''}Reaction Roll${dc === undefined ? ' (Difficulty ?)' : ` (${dc})`}`, damageText: parts.length ? `${formula}: ${n.total}${info.half ? '; half on a success' : ''}` : '', rows };
  }

  // damage with no roll: on each target
  const n = rollAll(false);
  return { header: 'Damage', damageText: `${formula}: ${n.total}`, rows: targets.map((t) => rowOf(t, 'damage', onTarget(n.total, types, t.stats?.dh, !!info.direct, false), {})) };
}
