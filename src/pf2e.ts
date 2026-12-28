// Pathfinder Second Edition (Remaster) rolls: read from a spell's, ability's or Strike's own text and the statblocks
// of its caster and targets (nothing is looked up). Four degrees of success, a basic save's damage, heightening,
// persistent damage, incapacitation, weaknesses and resistances, the multiple attack penalty, and the conditions
// each degree gives.

import type { CastRoll, DamagePart, Edge, Outcome, RollRow, RollSpec, Stats, Target } from './rolls';

export type PfSave = 'fort' | 'ref' | 'will';
export const PF_SAVE_LABEL: Record<PfSave, string> = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' };
/** A degree of success: 0 critical failure, 1 failure, 2 success, 3 critical success. */
export type Degree = 0 | 1 | 2 | 3;

/** What a PF2e text says beyond its plain damage. */
export interface PfInfo {
  /** Its save (a basic one: its damage by the degree), or none (an attack, or damage outright). */
  save?: PfSave; basic?: boolean;
  /** What each degree says, in its own words: [critical failure, failure, success, critical success]. */
  degrees?: (string | undefined)[];
  /** Its rank (a cantrip's is the caster's, half its level rounded up), and whether it's a cantrip. */
  rank: number; cantrip?: boolean;
  /** Heightened (+N): every N ranks above its own, this much more damage (and persistent damage). */
  every?: number; add?: DamagePart[]; addPersistent?: DamagePart[];
  /** Heightened (5th): at that rank and above, this much more, or this damage instead. */
  at?: { rank: number; add?: DamagePart[]; to?: DamagePart[] }[];
  /** Persistent damage it deals with its damage (on a failure or a hit), and only on a critical (an attack's). */
  persistent?: DamagePart[]; critPersistent?: DamagePart[];
  /** The incapacitation trait: one whose level is more than twice its rank does a degree better. */
  incap?: boolean;
  /** A Strike: agile (its second and third attacks −4 and −8, not −5 and −10). */
  strike?: boolean; agile?: boolean;
  /**
   * A Strike's kind and traits, for the attribute it uses: a ranged one (Dex to hit; thrown: Str to damage; propulsive:
   * half Str), finesse (Str or Dex to hit, whichever is better). Else melee: Str to hit and to damage.
   */
  ranged?: boolean; finesse?: boolean; thrown?: boolean; propulsive?: boolean;
}

const PF_TYPES = 'acid|bludgeoning|cold|electricity|fire|force|mental|piercing|poison|slashing|sonic|spirit|vitality|void|bleed|precision|positive|negative|good|evil|lawful|chaotic|holy|unholy|untyped|physical';
const DMG = new RegExp(String.raw`(\d+d\d+(?:\s*[+−–-]\s*\d+)?|\b\d+\b)\s+(?:(persistent)\s+)?(?:(${PF_TYPES})\s+)?damage\b`, 'gi');
/** PF2e's conditions with a value, and those without (the ones a spell's degrees give). */
const VALUED = ['Clumsy', 'Doomed', 'Drained', 'Enfeebled', 'Frightened', 'Sickened', 'Slowed', 'Stunned', 'Stupefied', 'Wounded', 'Dying'];
const PLAIN = ['Blinded', 'Confused', 'Controlled', 'Dazzled', 'Deafened', 'Fascinated', 'Fatigued', 'Fleeing', 'Grabbed', 'Immobilized', 'Off-Guard', 'Paralyzed', 'Petrified', 'Prone', 'Restrained', 'Unconscious', 'Quickened', 'Invisible', 'Concealed', 'Hidden'];

const plain = (t: string): string => t.replace(/\*\*|__/g, '').replace(/[ \t]+/g, ' ');
const cleanDice = (d: string): string => d.replace(/\s+/g, '').replace(/[−–]/g, '-');

/** The damage a run of text deals: "6d6 fire damage", "1d4 persistent fire damage", "2d8+7 piercing plus 1d6 fire". */
export function damageIn(text: string): { now: DamagePart[]; persistent: DamagePart[] } {
  const now: DamagePart[] = [], persistent: DamagePart[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(DMG)) {
    // (a number alone counts only as "N damage" or "N persistent X damage": not "level 2 damage")
    if (!/d/.test(m[1]) && !m[2] && !m[3]) continue;
    const p = { dice: cleanDice(m[1]), type: (m[3] ?? '').toLowerCase() };
    const k = `${m[2] ? 'p' : ''}${p.dice}|${p.type}`;
    if (seen.has(k)) continue; seen.add(k);
    (m[2] ? persistent : now).push(p);
  }
  return { now, persistent };
}

/** A Strike's damage as a statblock gives it: "2d8+7 piercing plus 1d6 fire and 1d4 persistent fire". */
export function strikeDamage(text: string): { now: DamagePart[]; persistent: DamagePart[] } {
  const now: DamagePart[] = [], persistent: DamagePart[] = [];
  for (const part of text.split(/\bplus\b|\band\b|,/i)) {
    const m = new RegExp(String.raw`(\d+d\d+(?:\s*[+−–-]\s*\d+)?|\d+)\s+(persistent\s+)?(${PF_TYPES})?`, 'i').exec(part);
    if (!m) continue;
    (m[2] ? persistent : now).push({ dice: cleanDice(m[1]), type: (m[3] ?? '').toLowerCase() });
  }
  return { now, persistent };
}

/** The conditions a degree's words give, with their values: "Frightened 2 and Fleeing for 1 round" → Frightened 2, Fleeing. */
export function condsIn(text: string | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const n of VALUED) { const m = new RegExp(String.raw`\b${n}\s+(\d+)\b`, 'i').exec(text); if (m) out.push(`${n} ${m[1]}`); }
  for (const n of PLAIN) if (new RegExp(String.raw`\b${n.replace('-', '[- ]?')}\b`, 'i').test(text) && !new RegExp(String.raw`\b(?:not|isn['’]t|no longer)\s+${n}`, 'i').test(text)) out.push(n);
  return out;
}

/** A condition with its value split ("Frightened 2" → Frightened, 2). */
export function condValue(name: string): { name: string; value?: number } {
  const m = /^(.*?)\s+(\d+)$/.exec(name.trim());
  return m ? { name: m[1], value: Number(m[2]) } : { name: name.trim() };
}

/** Whether a text is written the PF2e way: a Defense or a basic save, a degree of success, a Heightened line, a Strike. */
/** A creature's save with its DC, as Pathfinder 2e writes it: "DC 33 basic Reflex", "(DC 30 Will save)". */
const PF_DC = /\bDC\s*(\d+)\s+(basic\s+)?(Fortitude|Reflex|Will)\b(?!\s+(?:half|negates|partial|disbelief)\b)/i;
export function isPf2eText(text: string): boolean {
  const t = plain(text);
  return /\b(?:Defense|Saving Throw)\s*:?\s*(?:basic\s+)?(?:Fortitude|Reflex|Will|AC)\b/i.test(t)
    || /\bbasic\s+(?:Fortitude|Reflex|Will)\s+sav(?:e|ing throw)\b/i.test(t)
    || /\b(?:Fortitude|Reflex|Will)\s+save\b[^]*\bCritical (?:Success|Failure)\b/i.test(t)
    || /\bHeightened\s*\((?:\+\d+|\d+(?:st|nd|rd|th))\)/i.test(t)
    || /\bspell attack roll\b[^]*\bCritical Success\b/i.test(t)
    // (a Strike: "Melee ◆ jaws +15 (reach 10 feet), Damage 2d8+7 piercing"; not D&D's "Melee Attack Roll: +5 … Hit: …")
    || /^\s*(?:Melee|Ranged)\b(?![^\n]*(?:\bAttack(?: Roll)?:|\bto hit\b|\bHit:))[^\n]*[+−–-]\d+[^\n]*\bDamage\b/m.test(t)
    // (a Strike as Atlas's PF2e statblock shows it: "Type Melee Actions ◆ Attack +15 Traits agile Damage 2d8+7 piercing")
    || /\bAttack\s+[+−–-]\d+\b[^\n]*?\bDamage\s+\d+d\d+/.test(t) || /\bType\s+(?:Melee|Ranged)\b[^\n]*?\bAttack\s+[+−–-]\d+/.test(t)
    // (a creature's own DC: "DC 33 basic Reflex", "Saving Throw DC 22 Fortitude"; not Pathfinder 1e's "DC 15 Reflex half")
    || PF_DC.test(t);
}

/**
 * A PF2e spell's, ability's or Strike's rolls from its text, or null when it rolls nothing. Its rank: `rank` (a
 * cantrip: 0, the caster's then). Its degrees are read from their own lines ("Critical Success The target is
 * unaffected."), its heightening from its Heightened lines.
 */
export function pfSpecOf(text: string, rank = 1, name = ''): RollSpec | null {
  const raw = text.replace(/\r/g, '');
  const t = plain(raw);
  // the parts: its body; its degrees; its Heightened lines
  const cut = (s: string): number => { const m = /(?:^|\n)\s*(?:Critical Success|Success|Failure|Critical Failure|Heightened\s*\()/i.exec(s); return m ? m.index : s.length; };
  const body = t.slice(0, cut(t));
  const degrees: (string | undefined)[] = [undefined, undefined, undefined, undefined];
  const LABEL: Record<string, Degree> = { 'critical failure': 0, failure: 1, success: 2, 'critical success': 3 };
  for (const m of t.matchAll(/(?:^|\n)\s*(Critical Success|Success|Failure|Critical Failure)\b[ \t]*([^\n]*(?:\n(?!\s*(?:Critical Success|Success|Failure|Critical Failure|Heightened\s*\()\b)[^\n]+)*)/gi)) {
    const d = LABEL[m[1].toLowerCase()];
    if (degrees[d] === undefined) degrees[d] = m[2].trim();
  }
  // "As failure, and the target is Fleeing" / "The effect of a failure, plus…": the degree below's too
  if (degrees[0] && /\bas (?:a )?failure\b|\bthe effects? of (?:a )?failure\b/i.test(degrees[0]) && degrees[1]) degrees[0] = `${degrees[1]} ${degrees[0]}`;
  if (degrees[3] && /\bas (?:a )?success\b/i.test(degrees[3]) && degrees[2]) degrees[3] = `${degrees[2]} ${degrees[3]}`;
  const anyDegree = degrees.some((x) => x !== undefined);
  const cantrip = rank === 0 || /\bcantrip\b/i.test(t.slice(0, 400));
  const pf: PfInfo = { rank: Math.max(1, rank), ...(cantrip ? { cantrip: true } : {}), ...(anyDegree ? { degrees } : {}) };
  if (/\bincapacitation\b/i.test(t)) pf.incap = true;
  // its save
  const def = /\b(?:Defense|Saving Throw)\s*:?\s*(basic\s+)?(Fortitude|Reflex|Will|AC)\b/i.exec(t)
    ?? (() => { const m = PF_DC.exec(t); return m ? Object.assign([m[0], m[2], m[3]], { index: m.index, input: t }) as unknown as RegExpExecArray : null; })()
    ?? /\b(basic\s+)?(Fortitude|Reflex|Will)\s+sav(?:e|ing throw)\b/i.exec(t);
  // (its own DC, a creature's; a spell's is its caster's)
  const ownDc = PF_DC.exec(t);
  const SAVE: Record<string, PfSave> = { fortitude: 'fort', reflex: 'ref', will: 'will' };
  // a Strike, as a statblock writes it: "Melee ◆ jaws +15 [+10/+5] (reach 10 feet), Damage 2d8+7 piercing plus 1d6 fire"
  const strike = /^\s*([Mm]elee|[Rr]anged)\b[^\n]*?([+−–-]\d+)\s*(?:\[[^\]]*\])?[^\n]*?\bDamage\s+([^\n;]+?)(?:\.\s|\.?$)/m.exec(t)
    ?? /()\bAttack\s+([+−–-]\d+)\b[^\n]*?\bDamage\s+(\d+(?:d\d+)?\b[^\n;]*?)(?:\.\s|\.?$)/m.exec(t)
    // (one with no damage: a Tongue that grabs, a Web that entangles)
    ?? /()\bType\s+(?:Melee|Ranged)\b[^\n]*?\bAttack\s+([+−–-]\d+)\b()/.exec(t);
  const spellAttack = /\bspell attack roll\b|\bmake an? (?:melee |ranged )?(?:spell )?attack\b|\bDefense\s*:?\s*AC\b/i.test(body) || (def && /^AC$/i.test(def[2]));
  let kind: RollSpec['kind'];
  let temp: string | undefined, tempUp: number | undefined;
  let damage: DamagePart[]; let persistent: DamagePart[] = [];
  let bonus: number | undefined;
  if (strike && !def) {
    kind = 'attack';
    bonus = Number(strike[2].replace(/[−–]/, '-'));
    const d = strikeDamage(strike[3]);
    damage = d.now; persistent = d.persistent;
    pf.strike = true;
    const line = t.slice(t.lastIndexOf('\n', strike.index) + 1, (t.indexOf('\n', strike.index) + 1 || t.length + 1) - 1);
    if (/\bagile\b/i.test(line)) pf.agile = true;
    if (/^ranged$/i.test(strike[1]) || /\bType\s+Ranged\b/i.test(line) || /\brange(?: increment)?\s+\d+/i.test(line)) pf.ranged = true;
    if (/\bfinesse\b/i.test(line)) pf.finesse = true;
    if (/\bthrown\b/i.test(line)) pf.thrown = true;
    if (/\bpropulsive\b/i.test(line)) pf.propulsive = true;
  } else {
    const d = damageIn(body);
    damage = d.now; persistent = d.persistent;
    const heal = /\brestores?\s+(\d+d\d+(?:\s*\+\s*\d+)?)\s+Hit Points\b/i.exec(body);
    // (temporary Hit Points: "You gain 10 temporary Hit Points"; heightened "The temporary Hit Points increase by 3")
    const tempM = /\b(?:gains?|gets?)\s+(\d+d\d+(?:\s*\+\s*\d+)?|\d+)\s+temporary Hit Points\b/i.exec(body);
    if (tempM) { temp = cleanDice(tempM[1]); const up = /temporary Hit Points increase by (\d+)/i.exec(t); if (up) tempUp = Number(up[1]); }
    if (def && SAVE[def[2].toLowerCase()]) { kind = 'save'; pf.save = SAVE[def[2].toLowerCase()]; if (def[1]) pf.basic = true; }
    else if (spellAttack) kind = 'attack';
    else if (heal && !damage.length) { kind = 'heal'; damage = [{ dice: cleanDice(heal[1]), type: '' }]; }
    else if (damage.length) kind = 'damage';
    else if (temp && !anyDegree) kind = 'heal';
    else if (anyDegree) kind = 'save';
    else return null;
    if (kind === 'save' && !pf.save && anyDegree) pf.save = 'will';
  }
  // persistent damage in its degrees: an attack's critical (Ignition), a save's failure
  const critP = damageIn(degrees[3] ?? '').persistent;
  if (kind === 'attack' && critP.length) pf.critPersistent = critP;
  const failP = damageIn(degrees[1] ?? '').persistent;
  if (kind === 'save' && failP.length && !persistent.length) persistent = failP;
  if (persistent.length) pf.persistent = persistent;
  // heightening: "Heightened (+1) The damage increases by 2d6." / "Heightened (+2) The initial damage increases by 1d6
  // and the persistent damage by 1d4." / "Heightened (5th) The damage increases to 10d6."
  for (const m of t.matchAll(/Heightened\s*\((\+\d+|\d+)(?:st|nd|rd|th)?\)\s*([^\n]*)/gi)) {
    const add: DamagePart[] = [], addP: DamagePart[] = [], to: DamagePart[] = [];
    const clauses = m[2].split(/\band\b(?! (?:the )?(?:\w+ )?damage each)|;|,\s*and\b/i).filter((c) => /\d/.test(c));
    // (its initial damage where it says so, else the first that names damage; others (a burning square's, an
    // additional die's) aren't its damage)
    const initial = clauses.filter((c) => /\binitial\b/i.test(c) && !/persistent/i.test(c));
    const plainOnes = clauses.filter((c) => !/persistent/i.test(c) && /damage|hit points|healing|amount/i.test(c) && !/\b(?:additional|splash|burning|aura|each turn|ends? its turn)\b/i.test(c));
    const mains = initial.length ? initial : plainOnes.slice(0, 1);
    for (const clause of [...mains, ...clauses.filter((c) => /persistent/i.test(c))]) {
      const pers = /persistent/i.test(clause);
      const by = /\b(?:by|plus)\s+(\d+d\d+(?:\s*\+\s*\d+)?)\b/i.exec(clause) ?? (pers ? /\b(?:by|plus)\s+(\d+)\b/i.exec(clause) : null);
      const into = /\bincreases? to\s+(\d+d\d+(?:\s*\+\s*\d+)?)/i.exec(clause);
      const types = [...clause.matchAll(new RegExp(String.raw`\b(${PF_TYPES})\b`, 'gi'))].map((x) => x[1].toLowerCase());
      // ("the fire damage and spirit damage each increase by 1d6": each)
      const each = /\beach\b/i.test(clause) && types.length > 1 ? types : [types[0] ?? ''];
      for (const typ of each) {
        const part = (dice: string): DamagePart => ({ dice: cleanDice(dice), type: typ && !pers ? typ : '' });
        if (into) to.push(part(into[1]));
        else if (by) (pers ? addP : add).push(part(by[1]));
      }
    }
    if (m[1].startsWith('+')) { pf.every = Number(m[1].slice(1)); if (add.length) pf.add = add; if (addP.length) pf.addPersistent = addP; }
    else if (add.length || to.length) (pf.at ??= []).push({ rank: Number(m[1]), ...(add.length ? { add } : {}), ...(to.length ? { to } : {}) });
  }
  const conds = [...new Set([...condsIn(degrees[1]), ...condsIn(degrees[0])].map((c) => condValue(c).name))];
  return {
    kind, damage, ...(temp ? { temp } : {}), ...(tempUp ? { tempUp } : {}), ...(bonus !== undefined ? { bonus } : {}), ...(ownDc && kind === 'save' ? { dc: Number(ownDc[1]) } : {}), ...(pf.basic ? { half: true } : {}),
    level: pf.rank, spell: !pf.strike, ...(name ? { spellName: name } : {}), ...(cantrip ? { cantrip: true } : {}),
    ...(conds.length ? { conds } : {}), pf,
  };
}

/** Adds dice to a part's ("2d6" + "2d6" → "4d6"; "1d8+4" + "1d8" → "2d8+4"; else "2d6+1d4"). */
function plus(a: string, b: string): string {
  const x = /^(\d+)d(\d+)([+-]\d+)?$/.exec(a), y = /^(\d+)d(\d+)([+-]\d+)?$/.exec(b);
  if (x && y && x[2] === y[2]) { const k = Number(x[3] ?? 0) + Number(y[3] ?? 0); return `${Number(x[1]) + Number(y[1])}d${x[2]}${k ? (k > 0 ? '+' : '') + k : ''}`; }
  return `${a}+${b}`;
}
function addParts(base: DamagePart[], more: DamagePart[]): DamagePart[] {
  const out = base.map((p) => ({ ...p }));
  for (const m of more) {
    const i = m.type ? out.findIndex((p) => p.type === m.type) : 0;
    if (i >= 0 && out[i]) out[i] = { ...out[i], dice: plus(out[i].dice, m.dice) }; else out.push({ ...m });
  }
  return out;
}

/** A PF2e spell's rank when cast: the one chosen, else its own; a cantrip's, half the caster's level rounded up. */
export function rankOf(pf: PfInfo, slot: number | null | undefined, level: number | null | undefined): number {
  if (slot && slot > 0) return Math.min(10, slot);
  if (pf.cantrip) return Math.max(1, Math.ceil((level ?? 1) / 2));
  return pf.rank;
}

/** Its damage and persistent damage at a rank: its Heightened (+N) steps, and its Heightened (Nth) lines up to it. */
export function pfDamageAt(spec: RollSpec, rank: number): { now: DamagePart[]; persistent: DamagePart[] } {
  const pf = spec.pf!;
  let now = spec.damage.map((p) => ({ ...p })), persistent = (pf.persistent ?? []).map((p) => ({ ...p }));
  const steps = pf.every ? Math.floor(Math.max(0, rank - pf.rank) / pf.every) : 0;
  for (let i = 0; i < steps; i++) { if (pf.add) now = addParts(now, pf.add); if (pf.addPersistent) persistent = addParts(persistent, pf.addPersistent); }
  for (const a of (pf.at ?? []).filter((x) => x.rank <= rank).sort((x, y) => x.rank - y.rank)) {
    if (a.to) now = a.to.map((p, i) => ({ dice: p.dice, type: p.type || now[i]?.type || now[0]?.type || '' }));
    if (a.add) now = addParts(now, a.add);
  }
  return { now, persistent };
}

/** The degree of a check against a DC: 10 over a critical success, 10 under a critical failure; a 20 a step better, a 1 a step worse. */
export function degreeOf(total: number, dc: number, natural: number): Degree {
  let d: number = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
  if (natural === 20) d = Math.min(3, d + 1);
  if (natural === 1) d = Math.max(0, d - 1);
  return d as Degree;
}

// ── statblocks ──

/** A PF2e statblock's numbers: its Fortitude, Reflex and Will, level, weaknesses and resistances (by type, how much). */
export interface PfStats { saves: Partial<Record<PfSave, number>>; level?: number; /** Its Strength and Dexterity modifiers. */ str?: number; dex?: number; weak: Record<string, number>; res: Record<string, number>; resExcept?: Record<string, string> }

/** "cold iron 5, good 5", "fire 10, physical 5 (except silver)", "all damage 5 (except force)": type → amount. */
export function amountsOf(v: unknown): { by: Record<string, number>; except: Record<string, string> } {
  const by: Record<string, number> = {}, except: Record<string, string> = {};
  const s = Array.isArray(v) ? v.map((x) => typeof x === 'object' && x ? Object.values(x as Record<string, unknown>).join(' ') : String(x)).join(', ') : String(v ?? '');
  for (const m of s.matchAll(/([a-z][a-z' -]*?)\s+(\d+)(?:\s*\(([^)]*)\))?/gi)) {
    const k = m[1].trim().toLowerCase().replace(/^all damage$/, 'all').replace(/\s+damage$/, '');
    by[k] = Math.max(by[k] ?? 0, Number(m[2]));
    if (m[3] && /except/i.test(m[3])) except[k] = m[3].replace(/^\s*except\s*/i, '').toLowerCase();
  }
  return { by, except };
}

/** PF2e numbers from a statblock's fields and text, or null when it has none (a 5e statblock). */
export function pfStatsOf(f: Record<string, unknown>, text: string): PfStats | null {
  const get = (...keys: string[]): unknown => { for (const k of keys) { const hit = Object.keys(f).find((x) => x.toLowerCase().replace(/[\s-]+/g, '_') === k); if (hit && f[hit] !== undefined && f[hit] !== null && f[hit] !== '') return f[hit]; } return undefined; };
  const num = (v: unknown): number | undefined => { const n = Number(String(v ?? '').replace(/[−–]/, '-').match(/[+-]?\d+/)?.[0]); return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : undefined; };
  const saves: Partial<Record<PfSave, number>> = {};
  const fort = num(get('fort', 'fortitude')), ref = num(get('ref', 'reflex')), will = num(get('will'));
  if (fort !== undefined) saves.fort = fort; if (ref !== undefined) saves.ref = ref; if (will !== undefined) saves.will = will;
  // or in its text: "Fort +12, Ref +9, Will +7"
  const t = text.replace(/\*\*|__/g, '');
  for (const [k, re] of [['fort', /\bFort(?:itude)?\s*([+−–-]\d+)/i], ['ref', /\bRef(?:lex)?\s*([+−–-]\d+)/i], ['will', /\bWill\s*([+−–-]\d+)/i]] as const) {
    if (saves[k] === undefined) { const m = re.exec(t); if (m) saves[k] = Number(m[1].replace(/[−–]/, '-')); }
  }
  if (!Object.keys(saves).length) return null;
  const w = amountsOf(get('weaknesses', 'weakness')), r = amountsOf(get('resistances', 'resistance'));
  const lv = num(get('level'));
  // (its attribute modifiers: Atlas's row of six, Str first; or "Str +4, Dex +2" in its text)
  let str: number | undefined, dex: number | undefined;
  const at = get('attributes', 'attribute_modifiers');
  const row = Array.isArray(at) ? (Array.isArray(at[0]) ? at[0] as unknown[] : at) : null;
  if (row && row.length >= 2) { str = num(row[0]); dex = num(row[1]); }
  else if (at && typeof at === 'object') { const o = at as Record<string, unknown>; const k = (n: string) => Object.keys(o).find((x) => x.toLowerCase().startsWith(n)); str = num(o[k('str') ?? '']); dex = num(o[k('dex') ?? '']); }
  if (str === undefined) { const m = /\bStr(?:ength)?\s*([+−–-]\d+)/.exec(t); if (m) str = Number(m[1].replace(/[−–]/, '-')); }
  if (dex === undefined) { const m = /\bDex(?:terity)?\s*([+−–-]\d+)/.exec(t); if (m) dex = Number(m[1].replace(/[−–]/, '-')); }
  return { saves, ...(lv !== undefined ? { level: lv } : {}), ...(str !== undefined ? { str } : {}), ...(dex !== undefined ? { dex } : {}), weak: w.by, res: r.by, ...(Object.keys(r.except).length ? { resExcept: r.except } : {}) };
}

/** A PF2e caster's spell DC and spell attack from its statblock: its spellcasting entries, or "DC 25, attack +17" in its text. */
export function pfSpellNumbers(f: Record<string, unknown>, text: string): { dc?: number; hit?: number } {
  const all = `${text} ${JSON.stringify(f)}`.replace(/\*\*|__/g, '');
  const dc = /"dc"\s*:\s*"?(\d+)/i.exec(all) ?? /\bSpells?\s+DC\s*(\d+)/i.exec(all) ?? /\bspell DC\s*(\d+)/i.exec(all);
  const hit = /"attack"\s*:\s*"?([+−–-]?\d+)/i.exec(all) ?? /\bDC\s*\d+\s*,\s*attack\s*([+−–-]\d+)/i.exec(all) ?? /\bspell attack(?: modifier| roll)?\s*([+−–-]\d+)/i.exec(all);
  return { ...(dc ? { dc: Number(dc[1]) } : {}), ...(hit ? { hit: Number(hit[1].replace(/[−–]/, '-')) } : {}) };
}

// ── conditions that change a roll ──

const PHYSICAL = ['bludgeoning', 'piercing', 'slashing'];
/** A condition's value on a creature (its name, any case), 0 without it; a plain one (Off-Guard) counts 1. */
function valueOf(t: { conds?: readonly string[]; condValues?: Readonly<Record<string, number>> }, name: string): number {
  const has = (t.conds ?? []).some((c) => c.toLowerCase().replace(/\s+\d+$/, '') === name.toLowerCase());
  if (!has) return 0;
  return Math.max(1, t.condValues?.[name.toLowerCase()] ?? Number((t.conds ?? []).find((c) => c.toLowerCase().startsWith(name.toLowerCase()))?.match(/\d+$/)?.[0] ?? 1));
}

/** Damage of one type on a creature: immune none; its weakness added and resistance taken off (each the biggest that applies). */
export function pfDamageOn(amount: number, type: string, s: Stats | null): { damage: number; why?: string } {
  if (!s || amount <= 0) return { damage: amount };
  if (type && s.immune.includes(type)) return { damage: 0, why: `immune to ${type}` };
  const p = s.pf; if (!p) return { damage: amount };
  const keys = [type, ...(PHYSICAL.includes(type) ? ['physical'] : []), ...(type && !PHYSICAL.includes(type) ? ['energy'] : []), 'all'].filter(Boolean);
  const weak = Math.max(0, ...keys.map((k) => p.weak[k] ?? 0));
  const res = Math.max(0, ...keys.filter((k) => !(p.resExcept?.[k] && type && p.resExcept[k].includes(type))).map((k) => p.res[k] ?? 0));
  const d = Math.max(0, amount + weak - res);
  const why = [weak ? `weak ${type || 'all'} +${weak}` : '', res ? `resists ${type || 'all'} −${res}` : ''].filter(Boolean).join(', ');
  return { damage: d, ...(why ? { why } : {}) };
}

type Who = { conds?: readonly string[]; condValues?: Readonly<Record<string, number>> };
/** What a penalty is to: a defence, or a roll of the creature's own by the attribute it uses. */
export type PenOn = 'ac' | 'fort' | 'ref' | 'will' | 'str' | 'dex' | 'spell' | 'check';
/** Conditions that leave a creature off-guard (−2 circumstance to AC). */
const OFF_GUARD = ['off-guard', 'flat-footed', 'prone', 'grabbed', 'restrained', 'paralyzed', 'confused', 'unconscious'];
/**
 * A creature's penalty to one roll or defence from its conditions, as PF2e counts them: circumstance and status
 * penalties each only the biggest of their kind, the two added. Status: frightened and sickened (everything); clumsy
 * and encumbered (clumsy 1) to AC, Reflex and Dex rolls; enfeebled to Str rolls; drained to Fortitude; stupefied to
 * Will and spells; fatigued −1 to AC and saves; unconscious −4 to AC and Reflex. Circumstance: off-guard (and what
 * leaves it so) −2 to AC; prone −2 to its own attacks. `why`: what counted.
 */
export function pfPenalty(x: Who, on: PenOn, attack = false): { total: number; why: string } {
  const st: [string, number][] = [['frightened', valueOf(x, 'frightened')], ['sickened', valueOf(x, 'sickened')]];
  const clumsy = Math.max(valueOf(x, 'clumsy'), valueOf(x, 'encumbered') ? 1 : 0);
  const clumsyName = valueOf(x, 'clumsy') >= clumsy ? 'clumsy' : 'encumbered';
  if (on === 'ac' || on === 'ref' || on === 'dex') st.push([clumsyName, clumsy]);
  if (on === 'str') st.push(['enfeebled', valueOf(x, 'enfeebled')]);
  if (on === 'fort') st.push(['drained', valueOf(x, 'drained')]);
  if (on === 'will' || on === 'spell') st.push(['stupefied', valueOf(x, 'stupefied')]);
  if (on === 'ac' || on === 'fort' || on === 'ref' || on === 'will') st.push(['fatigued', valueOf(x, 'fatigued') ? 1 : 0]);
  if ((on === 'ac' || on === 'ref') && valueOf(x, 'unconscious')) st.push(['unconscious', 4]);
  const top = st.reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0] as [string, number]);
  let circ = 0, circWhy = '';
  if (on === 'ac') { const o = OFF_GUARD.find((c) => valueOf(x, c) > 0); if (o) { circ = 2; circWhy = o === 'off-guard' || o === 'flat-footed' ? o : `${o}: off-guard`; } }
  if (attack && valueOf(x, 'prone')) { circ = 2; circWhy = 'prone'; }
  const why = [top[1] ? `${top[0]} −${top[1]}` : '', circ ? `${circWhy} −${circ}` : ''].filter(Boolean).join(', ');
  return { total: top[1] + circ, why };
}

/**
 * A Strike's attack penalty from its attacker's conditions, by the attribute it uses: melee, Str; ranged (thrown too),
 * Dex; finesse, whichever is better now (by its Str and Dex when its statblock gives them; else the smaller penalty).
 */
function strikePenalty(pf: PfInfo, me: Who, caster: Stats | null): { total: number; why: string } {
  const s = pfPenalty(me, 'str', true), d = pfPenalty(me, 'dex', true);
  if (pf.ranged) return d;
  if (!pf.finesse) return s;
  const S = caster?.pf?.str, D = caster?.pf?.dex;
  if (S !== undefined && D !== undefined) {
    const best = Math.max(S - s.total, D - d.total), pen = Math.max(S, D) - best;
    const dexNow = D - d.total > S - s.total;
    return { total: pen, why: pen ? `${(dexNow ? d : s).why} (finesse: ${dexNow ? 'Dex' : 'Str'})` : '' };
  }
  return d.total < s.total ? { total: d.total, why: d.why ? `${d.why} (finesse: Dex)` : '' } : s;
}

/** A Strike's damage penalty from enfeebled, where Strength adds to its damage: melee and thrown; propulsive, half. */
function strikeDamagePenalty(pf: PfInfo, me: Who, caster: Stats | null): { total: number; why: string } {
  const x = valueOf(me, 'enfeebled'); if (!x || !pf.strike) return { total: 0, why: '' };
  if (!pf.ranged || pf.thrown) return { total: x, why: `enfeebled −${x} damage` };
  if (!pf.propulsive) return { total: 0, why: '' };
  // (propulsive: half its Strength modifier, rounded down; all of it when negative)
  const half = (v: number) => (v < 0 ? v : Math.floor(v / 2));
  const S = caster?.pf?.str;
  const pen = S !== undefined ? half(S) - half(S - x) : Math.ceil(x / 2);
  return pen ? { total: pen, why: `enfeebled −${pen} damage (propulsive)` } : { total: 0, why: '' };
}

// ── the roll ──

const OUT_SAVE: Outcome[] = ['critFailed', 'failed', 'saved', 'critSaved'];
const OUT_ATTACK: Outcome[] = ['fumble', 'miss', 'hit', 'crit'];

/** How much of its damage a save's degree deals: a basic save's double, full, half, none; else as its degree says. */
function shareOf(spec: RollSpec, d: Degree): number {
  const pf = spec.pf!;
  if (pf.basic || !pf.degrees) return [2, 1, 0.5, 0][d];
  const words = pf.degrees[d] ?? '';
  if (/\bdouble damage\b/i.test(words)) return 2;
  if (/\bhalf damage\b|\bhalf the damage\b/i.test(words)) return 0.5;
  if (/\bfull damage\b|\btakes? (?:the )?damage\b|\bdamage\b/i.test(words)) return 1;
  if (/\bunaffected\b|\bno damage\b|\bno effect\b/i.test(words)) return 0;
  return [2, 1, 0.5, 0][d];
}

/**
 * A PF2e roll against each target. A save against the caster's spell DC (or the DC its text gives): each one's
 * Fortitude, Reflex or Will; four degrees; a basic save's damage doubled, full, halved or none, its damage rolled
 * once for all. An attack against each one's AC: a critical hit's damage doubled. Conditions lower rolls, defences
 * and DCs as `pfPenalty` counts them (each kind of penalty only its biggest); a Strike's by the attribute it uses, and
 * enfeebled its Strength damage. The multiple attack penalty (`map`: the second or third attack) on a Strike.
 */
export function rollPf2e(spec: RollSpec, caster: Stats | null, targets: (Target & { condValues?: Readonly<Record<string, number>> })[], opts: {
  level?: number | null; slot?: number | null; edge?: Edge; random?: () => number; casterConds?: readonly string[];
  casterValues?: Readonly<Record<string, number>>; map?: number;
  d20: (edge: Edge, whose: { id: string; name: string } | null, kind: string, mod?: number) => { r: number[]; k: number };
  roll: (formula: string, crit: boolean, kind?: string) => { total: number; text: string };
}): CastRoll {
  const pf = spec.pf!;
  const rank = rankOf(pf, opts.slot, opts.level);
  const { now, persistent } = pfDamageAt(spec, rank);
  const me = { conds: opts.casterConds, condValues: opts.casterValues };
  const head = (h: string) => `${h} · rank ${rank}${pf.cantrip ? ' (cantrip)' : ''}`;
  const dmgText = now.map((p) => `${p.dice}${p.type ? ` ${p.type}` : ''}`).join(' + ');
  const pText = persistent.map((p) => `${p.dice} persistent${p.type ? ` ${p.type}` : ''}`).join(' + ');
  const onTarget = (parts: { total: number; type: string }[], share: number, s: Stats | null) => {
    let rolled = 0, damage = 0; const whys: string[] = [];
    for (const p of parts) {
      const base = share === 0.5 ? Math.floor(p.total / 2) : Math.floor(p.total * share);
      rolled += base;
      const d = pfDamageOn(base, p.type, s); damage += d.damage; if (d.why) whys.push(d.why);
    }
    return { rolled, damage, ...(whys.length ? { why: whys.join(', ') } : {}) };
  };
  const incapShift = (t: Target): number => (pf.incap && t.stats?.pf?.level !== undefined && t.stats.pf.level > 2 * rank ? 1 : 0);
  // (a degree's conditions on a creature, and persistent damage as its own condition)
  const condsAt = (d: Degree, pers: boolean): string[] => {
    const c = condsIn(pf.degrees?.[d]);
    if (pers) c.push('Persistent Damage');
    return [...new Set(c)];
  };
  if (spec.kind === 'save') {
    const save = pf.save ?? 'will';
    const dc0 = spec.dc ?? caster?.dc;
    // (the caster's spell DC: stupefied lowers it too; a creature's own DC for an ability, only what lowers everything)
    const dcPen = pfPenalty(me, spec.dc === undefined ? 'spell' : 'check');
    const dc = dc0 === undefined ? undefined : dc0 - dcPen.total;
    const rolled = now.map((p) => ({ total: opts.roll(p.dice, false).total, type: p.type }));
    const rows = targets.map((t): RollRow => {
      const base = t.stats?.pf?.saves[save];
      const p = pfPenalty(t, save), pen = p.total;
      const bonus = base === undefined ? undefined : base - pen;
      // a player's own save: its damage and conditions at each degree, for the one they rolled
      if (t.own) {
        const ownDegrees = ([0, 1, 2, 3] as Degree[]).map((d) => { const pers = d <= 1 && persistent.length > 0; const c = condsAt(d, pers); return { ...onTarget(rolled, shareOf(spec, d), t.stats), ...(c.length ? { conds: c } : {}) }; });
        return { id: t.id, name: t.name, ...(bonus !== undefined ? { bonus } : {}), ...(dc !== undefined ? { against: dc } : {}), outcome: 'unknown', ...ownDegrees[1], note: 'their player rolls this save', ownDegrees };
      }
      const { r, k } = opts.d20(opts.edge ?? 'normal', { id: t.id, name: t.name }, 'save', bonus);
      if (bonus === undefined || dc === undefined) return { id: t.id, name: t.name, d20: r, kept: k, ...(dc !== undefined ? { against: dc } : {}), outcome: 'unknown', ...onTarget(rolled, shareOf(spec, 1), t.stats), note: bonus === undefined ? `no ${PF_SAVE_LABEL[save]} on its statblock` : 'no spell DC: set it on the caster' };
      let d = degreeOf(k + bonus, dc, k);
      const shift = incapShift(t); if (shift) d = Math.min(3, d + shift) as Degree;
      const share = shareOf(spec, d);
      const tot = onTarget(rolled, share, t.stats);
      const pers = d <= 1 && persistent.length > 0;
      const note = [shift ? 'incapacitation: a degree better' : '', pen ? `${PF_SAVE_LABEL[save]} −${pen} (${p.why})` : '', dcPen.total ? `DC −${dcPen.total} (caster: ${dcPen.why})` : '', pers ? `${pText} damage` : ''].filter(Boolean).join('; ');
      const conds = condsAt(d, pers);
      return { id: t.id, name: t.name, d20: r, kept: k, bonus, against: dc, outcome: OUT_SAVE[d], ...tot, note, ...(conds.length ? { conds } : {}), degree: d };
    });
    return { header: head(`${pf.basic ? 'basic ' : ''}${PF_SAVE_LABEL[save]} save${dc === undefined ? ' (DC ?)' : ` DC ${dc}`}`), damageText: rolled.length ? `${dmgText}: ${rolled.map((p) => p.total).join(' + ')}${pText ? `; ${pText} on a failure` : ''}` : '', rows, slot: rank };
  }
  if (spec.kind === 'attack') {
    const mapPen = !pf.strike || !opts.map ? 0 : (pf.agile ? [0, 4, 8] : [0, 5, 10])[Math.min(2, opts.map)];
    const own = spec.bonus ?? caster?.hit;
    const cp = pf.strike ? strikePenalty(pf, me, caster) : pfPenalty(me, 'spell', true), casterPen = cp.total;
    const dp = strikeDamagePenalty(pf, me, caster);
    const bonus = own === undefined ? undefined : own - mapPen - casterPen;
    const rows = targets.map((t): RollRow => {
      const ap = pfPenalty(t, 'ac'), acPen = ap.total;
      const ac = t.stats?.ac === undefined ? undefined : t.stats.ac - acPen;
      const { r, k } = opts.d20(opts.edge ?? 'normal', null, 'attack', bonus);
      let d: Degree | undefined = bonus === undefined || ac === undefined ? undefined : degreeOf(k + bonus, ac, k);
      const shift = d !== undefined ? incapShift(t) : 0; if (shift && d !== undefined) d = Math.max(0, d - shift) as Degree;
      const outcome: Outcome | 'unknown' = d === undefined ? 'unknown' : OUT_ATTACK[d];
      const hits = d === undefined || d >= 2;
      const crit = d === 3;
      const parts = now.map((p) => ({ total: opts.roll(p.dice, false).total, type: p.type }));
      // (enfeebled: less from Strength, off its first damage, at least 1)
      if (dp.total && parts[0]) parts[0].total = Math.max(1, parts[0].total - dp.total);
      const tot = hits ? onTarget(parts, crit ? 2 : 1, t.stats) : { rolled: 0, damage: 0 };
      const pers = hits && (persistent.length > 0 || (crit && !!pf.critPersistent?.length));
      const persText = [crit && persistent.length ? persistent.map((p) => `${p.dice} persistent ${p.type} (doubled)`).join(' + ') : pText, crit ? (pf.critPersistent ?? []).map((p) => `${p.dice} persistent ${p.type}`).join(' + ') : ''].filter(Boolean).join(' + ');
      const note = [mapPen ? `−${mapPen} (attack ${Math.min(3, (opts.map ?? 0) + 1)})` : '', casterPen ? `−${casterPen} (attacker: ${cp.why})` : '', dp.total && hits ? dp.why : '', acPen ? `AC −${acPen} (${ap.why})` : '', shift ? 'incapacitation: a degree worse' : '', pers ? `${persText} damage` : ''].filter(Boolean).join('; ');
      const conds = d !== undefined ? condsAt(d, pers) : [];
      return { id: t.id, name: t.name, d20: r, kept: k, ...(bonus !== undefined ? { bonus } : {}), ...(ac !== undefined ? { against: ac } : {}), outcome, ...tot, ...(note ? { note } : {}), ...(conds.length ? { conds } : {}), ...(d !== undefined ? { degree: d } : {}) };
    });
    return { header: head(`${pf.strike ? 'Strike' : 'Spell attack'} ${bonus === undefined ? '(bonus ?)' : `${bonus >= 0 ? '+' : ''}${bonus}`}`), damageText: `${dmgText}${pText ? `; ${pText}` : ''}`, rows, slot: rank };
  }
  if (spec.kind === 'heal') {
    const r = now[0] ? opts.roll(now[0].dice, false, 'healing') : { total: 0, text: '' };
    // (and temporary Hit Points, more at a higher rank)
    const above = Math.max(0, (rank ?? pf.rank) - pf.rank) * (spec.tempUp ?? 0);
    const tp = spec.temp ? (above ? (/^\d+$/.test(spec.temp) ? String(Number(spec.temp) + above) : `${spec.temp}+${above}`) : spec.temp) : undefined;
    const tr = tp ? opts.roll(tp, false, 'temporary Hit Points').total : 0;
    return { header: head(now[0] ? 'Healing' : 'Temporary Hit Points'), damageText: [now[0] ? `${now[0].dice}: ${r.total}` : '', tp ? `${tp} temporary: ${tr}` : ''].filter(Boolean).join('; '), rows: targets.map((t) => ({ id: t.id, name: t.name, outcome: 'heal' as const, rolled: r.total, damage: r.total, ...(tp ? { temp: tr } : {}) })), slot: rank };
  }
  const rolled = now.map((p) => ({ total: opts.roll(p.dice, false).total, type: p.type }));
  return {
    header: head('Damage'), damageText: `${dmgText}: ${rolled.map((p) => p.total).join(' + ')}${pText ? `; ${pText}` : ''}`,
    rows: targets.map((t) => ({ id: t.id, name: t.name, outcome: 'damage' as const, ...onTarget(rolled, 1, t.stats), ...(persistent.length ? { note: `${pText} damage`, conds: ['Persistent Damage'] } : {}) })), slot: rank,
  };
}
