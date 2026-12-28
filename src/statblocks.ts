// Spells in Atlas's statblocks: the names of spells this add-on can cast are found in a statblock's spell lists
// and spellcasting text, and a small Cast button is put in front of each; it opens a menu (the caster and range,
// how it's cast, the cast window). Only text drawn as markdown gets buttons (Obsidian's output, which Atlas itself
// rewrites and draws again from scratch): text React draws is never split; its names are underlined instead (the
// CSS Custom Highlight API), and a click on one casts it. A statblock opened from a token on the map knows its
// token: that creature is the caster.

import { abilityEntry } from './areas';
import { rollSpecOf } from './rolls';

/** A spell a name in a statblock stands for. */
export interface SpellLink { key: string; name: string; /** A creature's ability, not a spell: its own text in the statblock. */ ability?: string; /** A plain attack (a sword, a bite): rolled at a creature, nothing drawn. */ attack?: boolean; /** A Multiattack: the attacks it makes, in turn (each its name and text; `alts`: the attacks it may be instead, itself first). */ multi?: MultiStep[] }
/** One attack of a Multiattack: "Greatsword or Longbow in any combination" gives each both, to choose from. */
export interface MultiStep { name: string; text: string; alts?: { name: string; text: string }[] }

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, a: 1, an: 1, once: 1, twice: 2 };
/**
 * A Multiattack's attacks, in turn, from its text and the creature's own attacks: "makes three Rend attacks", "makes
 * one Bite attack and two Claw attacks", "makes two attacks, using Scimitar or Shortbow in any combination" (the
 * first named, each time: change any on the map by clicking another of its buttons). Empty: none read.
 */
export function multiOf(text: string, attacks: { name: string; text: string }[]): MultiStep[] {
  const t = text.replace(/\s+/g, ' ');
  // (its attacks by their names, and as the text may call them: "Claw" for Claws, "Spear" for Silver Spear,
  // "longsword" for Frost Longsword: a last word only where one attack has it)
  const alias = new Map<string, { name: string; text: string }>();
  const add = (k: string, a: { name: string; text: string }, weak = false) => { const key = k.toLowerCase().trim(); if (key.length < 3) return; if (weak && alias.has(key) && alias.get(key) !== a) { alias.set(key, null as never); return; } if (!alias.has(key)) alias.set(key, a); };
  // (a magic weapon's bonus aside: "Shortsword +2" is "shortsword"; and its first word: "Trident of Fish Command" a trident)
  const plainName = (a: { name: string }) => a.name.replace(/\s*[+−–-]\s*\d+\s*$/, '').trim();
  for (const a of attacks) { for (const n of new Set([a.name.trim(), plainName(a)])) { add(n, a); add(n.endsWith('s') ? n.slice(0, -1) : n + 's', a); } }
  for (const a of attacks) { const w = plainName(a).split(/\s+/); if (w.length > 1) for (const x of [w[w.length - 1], w[0]]) { add(x, a, true); add(x.endsWith('s') ? x.slice(0, -1) : x + 's', a, true); } }
  for (const [k, v] of [...alias]) if (!v) alias.delete(k);
  const byName = (n: string) => alias.get(n.toLowerCase().trim());
  const out: MultiStep[] = [];
  /** An attack that may be any of these (the first unless chosen). */
  const either = (list: { name: string; text: string }[]): MultiStep => (list.length > 1 ? { ...list[0], alts: list } : list[0]);
  const names = [...alias.keys()].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  if (!names.length) return out;
  const num = String.raw`(\d+|one|two|three|four|five|six|seven|eight|an?|once|twice)`;
  // "three Rend attacks", "one Bite attack", "two attacks with its Claws", "attacks twice with its Longsword"
  const re = new RegExp(String.raw`\b` + num + String.raw`\s+(` + names.join('|') + String.raw`)\s+attacks?\b|\b` + num + String.raw`\s+(?:attacks?\s+)?with (?:its|their|his|her) (` + names.join('|') + String.raw`)s?\b|\battacks? (` + 'once|twice|' + String.raw`\d+ times) with (?:its|their) (` + names.join('|') + String.raw`)s?\b`, 'gi');
  for (const m of t.matchAll(re)) {
    const n = WORDS[(m[1] ?? m[3] ?? m[5] ?? '').toLowerCase()] ?? (parseInt(m[1] ?? m[3] ?? m[5] ?? '', 10) || 1);
    const a = byName(m[2] ?? m[4] ?? m[6] ?? ''); if (!a) continue;
    for (let i = 0; i < Math.min(n, 8); i++) out.push(a);
  }
  // "two Javelin or Morningstar attacks" (each either); "as many Bite attacks as it has heads" (one: click more)
  if (!out.length) for (const m of t.matchAll(new RegExp(String.raw`\b` + num + String.raw`\s+(` + names.join('|') + String.raw`)\s+or\s+(` + names.join('|') + String.raw`)\s+attacks?\b|\bas many (` + names.join('|') + String.raw`) attacks\b`, 'gi'))) {
    const n = m[1] ? WORDS[m[1].toLowerCase()] ?? (parseInt(m[1], 10) || 1) : 1;
    const list = [m[2], m[3], m[4]].map((x) => (x ? byName(x) : undefined)).filter((x): x is { name: string; text: string } => !!x);
    if (!list.length) continue;
    for (let i = 0; i < Math.min(n, 8); i++) out.push(either(list));
  }
  // "…and it uses Dreadful Glare"
  if (out.length) for (const m of t.matchAll(new RegExp(String.raw`\buses (` + names.join('|') + String.raw`)\b`, 'gi'))) { const a = byName(m[1]); if (a) out.push(a); }
  if (out.length) return out;
  // "makes two attacks, using Scimitar or Shortbow in any combination": each attack any of those it names
  const any = new RegExp(String.raw`\bmakes ` + num + String.raw`\s+(?:\w+\s+)?attacks?\b([^.]*)`, 'i').exec(t);
  if (any) {
    const n = WORDS[any[1].toLowerCase()] ?? (parseInt(any[1], 10) || 1);
    const said = [...any[2].matchAll(new RegExp(String.raw`\b(` + names.join('|') + String.raw`)\b`, 'gi'))].map((m) => byName(m[1])).filter((x): x is { name: string; text: string } => !!x);
    const list = said.filter((a, i) => said.indexOf(a) === i);
    if (list.length) for (let i = 0; i < Math.min(n, 8); i++) out.push(either(list));
  }
  if (out.length) return out;
  const count = (w: string): number => { const d = /^(\d+)d(\d+)$/i.exec(w); return d ? Number(d[1]) * Number(d[2]) : WORDS[w.toLowerCase()] ?? (parseInt(w, 10) || 1); };
  const numD = String.raw`(\d+d\d+|\d+|one|two|three|four|five|six|seven|eight|an?)`;
  const nameList = String.raw`((?:` + names.join('|') + String.raw`)s?(?:\s*,\s*(?:(?:or|and)\s+)?(?:` + names.join('|') + String.raw`)s?)*(?:,?\s+(?:or|and)\s+(?:` + names.join('|') + String.raw`)s?)?)`;
  // "two Longsword, Pistol, or Musket attacks", "any combination of three Bite, Claw, or Spear attacks", "four total
  // Tentacle and Stomp attacks", "two Unarmed Strikes", "1d4 Claw attacks" (the most)
  const listed = new RegExp(String.raw`\b(?:up to\s+)?` + numD + String.raw`\s+(?:total\s+)?` + nameList + String.raw`(?:\s+attacks?\b|(?=[\s.,;]|$))`, 'i').exec(t);
  if (listed) {
    const said = [...listed[2].matchAll(new RegExp(String.raw`(` + names.join('|') + String.raw`)`, 'gi'))].map((m) => byName(m[1])).filter((x): x is { name: string; text: string } => !!x);
    const list = said.filter((a, i) => said.indexOf(a) === i);
    if (list.length) { for (let i = 0; i < Math.min(count(listed[1]), 8); i++) out.push(either(list)); return out; }
  }
  // "uses Fire Ray twice"
  const uses = new RegExp(String.raw`\buses (` + names.join('|') + String.raw`) (twice|three times|four times|(\d+) times)\b`, 'i').exec(t);
  if (uses) { const a = byName(uses[1]); const n = uses[3] ? Number(uses[3]) : ({ twice: 2, 'three times': 3, 'four times': 4 } as Record<string, number>)[uses[2].toLowerCase()] ?? 1; if (a) { for (let i = 0; i < n; i++) out.push(a); return out; } }
  // a summoned creature's: "makes a number of Rend attacks equal to half this spell's level" (four at most: Esc when done)
  const some = new RegExp(String.raw`\bmakes a number of (?:(` + names.join('|') + String.raw`)\s+)?attacks\b`, 'i').exec(t);
  if (some) { const one = some[1] ? byName(some[1]) : undefined; const list = one ? [one] : attacks; for (let i = 0; i < 4; i++) out.push(either(list)); return out; }
  // "attacks twice with a weapon", "attacks three times with a melee weapon", "attacks twice with one of its weapons"
  // (or "attacks twice, with its longsword or dagger", "attacks three times with its daggers", "attacks twice")
  const named = /\battacks (twice|three times|four times)\b([^.]*)/i.exec(t);
  if (named) {
    const said = [...named[2].matchAll(new RegExp(String.raw`\b(` + names.join('|') + String.raw`)\b`, 'gi'))].map((m) => byName(m[1])).filter((x): x is { name: string; text: string } => !!x);
    const list = said.filter((a, i) => said.indexOf(a) === i);
    if (list.length || !/\bweapons?\b/i.test(named[2])) {
      const n = ({ twice: 2, 'three times': 3, 'four times': 4 } as Record<string, number>)[named[1].toLowerCase()] ?? 2;
      for (let i = 0; i < n; i++) out.push(either(list.length ? list : attacks));
      return out;
    }
  }
  const times = /\battacks (twice|three times|four times) with (?:a|an|one of its|its) (melee |ranged )?weapons?\b/i.exec(t);
  if (times) {
    const far = (a: { text: string }) => { const r = rollSpecOf(a.text); return !!r && (!!r.ranged || (r.short !== undefined && r.reach === undefined)); };
    const pool = times[2]?.trim() === 'melee' ? attacks.filter((a) => !far(a)) : times[2]?.trim() === 'ranged' ? attacks.filter(far) : attacks;
    const n = ({ twice: 2, 'three times': 3, 'four times': 4 } as Record<string, number>)[times[1].toLowerCase()] ?? 2;
    for (let i = 0; i < n; i++) out.push(either(pool.length ? pool : attacks));
    return out;
  }
  // "makes two melee attacks", "makes two attacks", "makes three melee attacks or two ranged attacks": each any of its
  // attacks of that kind (by distance: the melee one within reach, else the ranged one)
  const plain = new RegExp(String.raw`\bmakes? (?:up to\s+)?` + numD + String.raw`\s+(melee |ranged |weapon )?(?:weapon )?attacks?\b(?:[^.]*?\bor\s+(?:makes?\s+)?` + numD + String.raw`\s+(melee |ranged )?(?:weapon )?attacks?\b)?`, 'i').exec(t);
  if (plain) {
    const far = (a: { text: string }) => { const r = rollSpecOf(a.text); return !!r && (!!r.ranged || (r.short !== undefined && r.reach === undefined)); };
    const kind = (k: string | undefined) => (k?.trim() === 'melee' ? attacks.filter((a) => !far(a)) : k?.trim() === 'ranged' ? attacks.filter(far) : attacks);
    const pool = plain[3] ? [...kind(plain[2]), ...kind(plain[4])] : kind(plain[2]);
    const list = (pool.length ? pool : attacks).filter((a, i, all) => all.indexOf(a) === i);
    for (let i = 0; i < Math.min(count(plain[1]), 8); i++) out.push(either(list));
  }
  return out;
}

// (a slash and a hyphen between words the same: a statblock's "Enlarge/Reduce" is the note "Enlarge-Reduce", whose name can't have a slash)
const norm = (s: string): string => s.toLowerCase().replace(/[’']/g, "'").replace(/\s*[/‐–-]\s*/g, '-').replace(/\s+/g, ' ').trim();
const bare = (s: string): string => norm(s.replace(/\([^)]*\)/g, '').replace(/[\s.:;,*]+$/g, ''));
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+').replace(/'/g, "['’]").replace(/-/g, '\\s*[/‐–-]\\s*');

/** Finds names in text: longest first, whole words only, any case. */
/**
 * A creature's attacks and abilities, each as its statblock button would be (an attack, a save, damage dealt or an
 * area), and its Multiattack with the attacks it makes: for a list of them away from the statblock (Table Touch's
 * combat panel). `entries`: each its name and its text.
 */
export function abilityLinksOf(entries: { name: string; text: string }[]): SpellLink[] {
  const units = entries.map((u) => ({ name: u.name.replace(/[*_]/g, '').replace(/[\s.:]+$/, '').trim(), text: u.text.replace(/[*_]/g, '') })).filter((u) => u.name);
  const withEntry = units.map((u) => ({ ...u, e: /^multiattack$/i.test(u.name) ? null : abilityEntry(u.name, u.text) }));
  const attacks = withEntry.filter((u) => u.e?.plain).map((u) => ({ name: u.name, text: u.text }));
  const out: SpellLink[] = [];
  for (const u of withEntry) {
    if (/^multiattack$/i.test(u.name)) {
      const multi = multiOf(u.text, attacks);
      if (multi.length) out.push({ key: 'ability:multiattack', name: u.name, ability: u.text, multi });
      continue;
    }
    if (!u.e || /spellcasting/i.test(u.name)) continue;
    out.push({ key: 'ability:' + norm(u.name), name: u.name, ability: u.text, ...(u.e.plain === 'attack' ? { attack: true } : {}) });
  }
  return out;
}

export class SpellNames {
  private re: RegExp | null = null;
  private byName = new Map<string, SpellLink>();
  constructor(links: Iterable<SpellLink>) {
    for (const l of links) { const n = norm(l.name); if (n.length >= 3 && !this.byName.has(n)) this.byName.set(n, l); }
    const names = [...this.byName.keys()].sort((a, b) => b.length - a.length);
    if (names.length) this.re = new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  }
  get size(): number { return this.byName.size; }
  /** The spell a text is, as the whole of it ("Fireball", "Misty Step (2/day)."), or null. */
  exact(text: string): SpellLink | null { return this.byName.get(bare(text.replace(/^[\s•·*\-–]+/, ''))) ?? null; }
  /**
   * Whether a text is a run of spells: two names or more, after a label ("Magic Initiate (Wizard): Fire Bolt, Mage
   * Hand, Shield"), split at commas, semicolons, "and", "or"; nearly all of them spells.
   */
  isRun(text: string): boolean {
    // after its label: a colon, a full stop ("Magic Initiate (Wizard). Fire Bolt, …") or a dash
    const tail = text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/:|\.\s|\s[—–-]\s/).pop() ?? '';
    const items = tail.split(/[,;/•·]|\band\b|\bor\b/i).map((t) => t.trim()).filter((t) => t.length > 0);
    if (items.length < 2) return false;
    const spells = items.filter((t) => this.exact(t)).length;
    return spells >= 2 && spells >= Math.ceil(items.length * 0.8);
  }
  /** The spells named in `text`, where. */
  find(text: string): { start: number; end: number; link: SpellLink }[] {
    if (!this.re) return [];
    const out: { start: number; end: number; link: SpellLink }[] = [];
    this.re.lastIndex = 0;
    for (let m: RegExpExecArray | null; (m = this.re.exec(text)); ) {
      // the name itself (after the character before it, which isn't part of it)
      const start = m.index + m[1].length, name = m[2];
      const link = this.byName.get(norm(name));
      if (link) out.push({ start, end: start + name.length, link });
      if (name.length === 0) this.re.lastIndex++;
    }
    return out;
  }
}

/** What a heading or label says the part under it is: spells, or gear and the like (where "Shield" is a shield). */
export function headingKind(text: string): 'spell' | 'gear' | null {
  if (/magic items?/i.test(text)) return 'gear';
  if (/spell|cantrip|\bmagic\b|ritual|grimoire|invocation|incantation|mystic arcanum|\bprepared\b|\bpowers?\b|\bprayers?\b|\bmiracles?\b|\bpsionics?\b/i.test(text)) return 'spell';
  if (/inventory|equipment|\bgear\b|\bitems?\b|weapons?|armou?r|possessions|treasure|loot|currency|coins|proficienc|languages|skills|tools?\b|senses|conditions/i.test(text)) return 'gear';
  return null;
}

/** Text that is about spellcasting (not a spell's name that is also a word, as "light" in "dim light"). */
export const SPELL_TEXT = /spellcast|\bcasts?\b|\bspells?\b|at will|\/day|cantrips?|\(\d+ slots?\)|\d+(st|nd|rd|th)[- ]level|spell save dc|casting time|\bcomponents?\b|\bconc(entration)?\b|\britual\b/i;

const STATBLOCK = '.atlas-statblock, .atlas-sb-sheet, .atlas-statblock-preview-window, [class*="statblock"]';
/** The add-on's own things on screen: never read for spells. */
const OWN = '.sfx-caught, .sfx-layer, .sfx-hint, .sfx-castwin, .sfx-edit, .sfx-tool, .sfx-sb-tip';
/** A spell list's row: its Cast button and its name, one spell a line. */
const ROW = 'sfx-sb-row';
/** What's left between a list's spells once each has its own line: commas, "and", "or". */
const SEP = /^[\s,;]*(?:\b(?:and|or)\b)?[\s,;]*$/i;
const LIST = '.atlas-sb-spell-list, .atlas-sb-spell-header, .atlas-sb-spells-block';
/** Text no one sees: a hidden label (Atlas's "Edit trait name" on an editable statblock), the add-on's own buttons. */
const UNSEEN = '[hidden], [aria-hidden="true"], .sr-only, .visually-hidden';
/** An element's text as it reads on screen: without its hidden labels ("GreatswordEdit trait name" is "Greatsword"). */
export function shownText(n: Node | null | undefined): string {
  if (!n) return '';
  if (n.nodeType === 3) return (n as Text).data;
  if (n.nodeType !== 1 && n.nodeType !== 11) return '';
  if (n.nodeType === 1 && ((n as Element).matches(UNSEEN) || (n as Element).classList.contains(CAST_BTN))) return '';
  let out = '';
  for (const c of Array.from(n.childNodes)) out += shownText(c);
  // (an entry's labelled parts, Atlas's "Type Melee" "Attack +15" "Damage 2d8+7": drawn apart, read apart)
  if (n.nodeType === 1 && (n as Element).classList.contains('atlas-sb-entry-extra')) out += ' ';
  return out;
}
const HL = 'sfx-spell';
/** The Cast button's class (its word is drawn by CSS, so it's no text of the statblock's). */
export const CAST_BTN = 'sfx-sb-cast';
/** Inline elements a name may sit in, as the whole of their text: the button goes in front of them. */
const WRAP = 'a, strong, em, b, i, span';
/** A node React draws (and would draw again its own way): not split, nothing put beside it. */
const reacts = (n: Node): boolean => Object.keys(n).some((k) => k.startsWith('__react'));

type Hit = { node: Text; start: number; end: number; link: SpellLink };
/** The CSS Custom Highlight API (Chromium's; not in every DOM typing yet). */
interface HighlightWindow { Highlight?: new (...ranges: Range[]) => object; CSS?: { highlights?: { set(name: string, h: object): void; delete(name: string): void } } }
/** Where a point falls in the text (the two names browsers give it). */
interface CaretDocument { caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null }

/** Watches one document's Atlas statblocks. */
export class StatblockLinker {
  /** The names with no button (in text React draws): underlined, a click casts. */
  private hits: Hit[] = [];
  private buttons = new WeakMap<Element, SpellLink>();
  private obs: MutationObserver | null = null;
  private timer = 0;
  private tip: HTMLElement | null = null;
  private hover: Hit | null = null;
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly doc: Document,
    private readonly names: () => SpellNames,
    /** A spell name clicked: `shift` for the cast window; `statblock` is the statblock's element (for its token). */
    private readonly cast: (link: SpellLink, how: { shift: boolean; statblock: HTMLElement; x: number; y: number; attackNo?: number }) => void,
    /** A Cast button pressed: its menu, at `x`, `y`. */
    private readonly menu: (link: SpellLink, how: { statblock: HTMLElement; x: number; y: number }) => void = () => {},
    /** A statblock seen (each look): its window's token can be noted while the pointer that opened it is fresh. */
    private readonly seen: (statblock: HTMLElement) => void = () => {},
    /** The pointer over a Cast button (its look is shown beside it), or off it (null). */
    private readonly peek: (link: SpellLink | null, how: { statblock: HTMLElement; rect: DOMRect } | null) => void = () => {},
  ) {}

  /** Whether plain attacks (a sword, a bite) get a button: only while rolling is on (they'd do nothing else). */
  attacks: (statblock: HTMLElement) => boolean = () => false;
  /** Whether an ability has a button given it by hand (its name: one whose text names nothing the add-on reads). */
  own: (name: string) => boolean = () => false;
  /** Whether an ability's button was taken away by hand (its name): none is put on it, anywhere. */
  removed: (name: string) => boolean = () => false;
  /** A button right-clicked: its menu to change it or take it away, at `x`, `y`. */
  context: (link: SpellLink, how: { statblock: HTMLElement; x: number; y: number }) => void = () => {};
  /** Takes away the buttons on show whose link `drop` picks (a spell's button taken away by hand). */
  dropButtons(drop: (link: SpellLink) => boolean): void {
    for (const b of Array.from(this.doc.querySelectorAll('.' + CAST_BTN))) {
      const l = this.buttons.get(b); if (!l || !drop(l)) continue;
      const row = b.parentElement?.classList.contains(ROW) ? b.parentElement : null;
      b.remove();
      if (row) row.replaceWith(...Array.from(row.childNodes));
    }
  }
  /** Each ability name in a statblock with no button, by its name's element: to give it one by hand (right-click). */
  private bare = new WeakMap<Element, { name: string; text: string }>();
  /** A statblock's button by its name ("Rend", "Bite"): its link, or null (no button by that name there). */
  linkNamed(statblock: HTMLElement, name: string): SpellLink | null {
    const want = name.toLowerCase().trim();
    const bare = (s: string) => s.toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').replace(/[.:]+\s*$/, '').trim();
    const like = (n: string) => n === want ? 2 : n.startsWith(want + ' ') || n.split(/\s+/).includes(want) ? 1 : 0;
    let best: SpellLink | null = null;
    for (const b of Array.from(statblock.querySelectorAll<HTMLElement>('.' + CAST_BTN))) {
      const l = this.buttons.get(b); if (!l) continue;
      const k = like(bare(l.name));
      if (k === 2) return l;
      if (k && !best) best = l;
    }
    if (best) return best;
    // (an attack with no button, rolling being off: made from its own text, as its button would be)
    for (const el of Array.from(statblock.querySelectorAll('[data-sfx-ability]'))) {
      const u = this.bare.get(el); if (!u || !like(bare(u.name))) continue;
      const e = abilityEntry(u.name, u.text);
      if (e) return { key: 'ability:' + norm(u.name), name: u.name, ability: u.text, ...(e.plain === 'attack' ? { attack: true } : {}) };
    }
    return null;
  }
  /** The ability whose name is at `el` (or round it) in a statblock, with or without a button, or null. */
  abilityAt(el: Element): { name: string; text: string; statblock: HTMLElement; button: boolean } | null {
    const at = el.closest('[data-sfx-ability]');
    const sb = at?.closest<HTMLElement>(STATBLOCK);
    const u = at ? this.bare.get(at) : undefined;
    if (!at || !sb || !u) return null;
    const prev = at.previousSibling;
    return { ...u, statblock: sb, button: !!(prev?.instanceOf(Element) && prev.classList.contains(CAST_BTN)) };
  }
  /** What each statblock's entries got, and why not (Explain statblock buttons), by statblock, from the last look. */
  private why = new WeakMap<HTMLElement, string[]>();
  /** Something that went wrong on a look, once each (the rest of the statblock is still done). */
  private told = new Set<string>();
  private problem(what: string, e: unknown): string {
    const msg = `${what}: ${e instanceof Error ? e.message : String(e)}`;
    if (!this.told.has(msg)) { this.told.add(msg); console.error('Combat+: ' + msg, e); }
    return msg;
  }
  /** The statblocks open now, and what their entries got (and why not), for the Explain command. */
  explain(): { statblock: HTMLElement; name: string; lines: string[] }[] {
    return this.roots().filter((sb) => !sb.closest(OWN)).map((sb) => ({
      statblock: sb,
      name: (sb.querySelector('.atlas-sb-title, .atlas-sb-name, h1, h2, h3, .statblock-name')?.textContent ?? '').trim() || '(a statblock)',
      lines: this.why.get(sb) ?? ['(not looked at yet)'],
    }));
  }

  start(): void {
    const d = this.doc;
    // (only changes in or to a statblock: Atlas's page changes all the time elsewhere, and looking over every
    // statblock again for each of those kept the add-on busy)
    const about = (n: Node | null): boolean => {
      if (!n) return false;
      const el = n.nodeType === 1 ? n as Element : n.parentElement;
      if (!el) return false;
      if (el.classList?.contains(CAST_BTN)) return false;
      // (never the page itself: Atlas marks <body> with a class naming statblocks while one's window is shown)
      const c = el.closest?.(STATBLOCK);
      return (!!c && c !== this.doc.body && c !== this.doc.documentElement) || (n.nodeType === 1 && n !== this.doc.body && !!(n as Element).querySelector?.(STATBLOCK));
    };
    this.obs = new MutationObserver((recs) => {
      for (const r of recs) {
        if (about(r.target) && !(r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every((x) => x.nodeType === 1 && (x as Element).classList.contains(CAST_BTN)))) { this.soon(); return; }
        for (const x of r.addedNodes) if (x.nodeType === 1 && about(x)) { this.soon(); return; }
        for (const x of r.removedNodes) if (x.nodeType === 1 && ((x as Element).matches?.(STATBLOCK) || (x as Element).querySelector?.(STATBLOCK))) { this.soon(); return; }
      }
    });
    this.watch();
    const opts = { capture: true } as AddEventListenerOptions;
    const move = (e: PointerEvent) => this.over(e);
    const down = (e: PointerEvent) => this.press(e);
    const click = (e: MouseEvent) => { if (this.at(e) && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
    d.addEventListener('pointermove', move, opts);
    d.addEventListener('pointerdown', down, opts);
    d.addEventListener('click', click, opts);
    this.off.push(() => { d.removeEventListener('pointermove', move, opts); d.removeEventListener('pointerdown', down, opts); d.removeEventListener('click', click, opts); });
    this.scan();
  }

  // (and a part of one shown or hidden: a statblock's tab opened, its Spells, whose text was hidden when looked at)
  private watch(): void { this.obs?.observe(this.doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden'] }); }

  stop(): void {
    this.obs?.disconnect(); this.obs = null;
    for (const b of Array.from(this.doc.querySelectorAll('.' + CAST_BTN))) b.remove();
    for (const f of this.off.splice(0)) f();
    (this.doc.defaultView as (Window & HighlightWindow) | null)?.CSS?.highlights?.delete(HL);
    this.tip?.remove(); this.tip = null;
    this.doc.body.classList.remove('sfx-sb-over');
    window.clearTimeout(this.timer);
  }

  /** Looks again soon (a statblock opened, or redrew itself). */
  soon(): void { window.clearTimeout(this.timer); this.timer = window.setTimeout(() => this.scan(), 120); }

  /** The statblocks on the page: the outermost of nested ones (never the page itself). */
  private roots(): HTMLElement[] {
    const real = [...this.doc.querySelectorAll<HTMLElement>(STATBLOCK)].filter((el) => el !== this.doc.body && el !== this.doc.documentElement);
    return real.filter((el) => !real.some((o) => o !== el && o.contains(el)));
  }

  /** Finds the spell names in every statblock and underlines them. */
  scan(): void {
    const names = this.names();
    let hits: Hit[] = [];
    if (names.size) {
      const all = [...this.doc.querySelectorAll<HTMLElement>(STATBLOCK)];
      // the outermost of nested ones only (a sheet inside a preview window is read once)
      // (never the page itself: Atlas marks <body> while a statblock window is shown, with a class that names them)
      const real = all.filter((el) => el !== this.doc.body && el !== this.doc.documentElement);
      const roots = real.filter((el) => !real.some((o) => o !== el && o.contains(el)));
      for (const sb of roots) {
        // the add-on's own cards and windows (a spell's name in a title) are no statblocks
        if (sb.closest(OWN)) continue;
        this.seen(sb);
        if (sb.closest('.sfx-modal, .modal')) continue;
        const spelly = /\bspells?\b|cantrips?|spellcasting/i.test(sb.textContent ?? '');
        const kinds = new Map<Element, 'spell' | 'gear' | null>();
        const walker = this.doc.createTreeWalker(sb, NodeFilter.SHOW_TEXT);
        const about = new Map<Element, boolean>();
        /** Blocks not under gear, in a statblock that has spells: a name of two words or more counts in any text there. */
        const loose = new Map<Element, boolean>();
        const display = new Map<Element, string>();
        for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
          const text = n.data; if (text.trim().length < 3) continue;
          const host = n.parentElement; if (!host || host.closest('input, textarea, [contenteditable=true], ' + UNSEEN + ', ' + OWN)) continue;
          // a spell list, or a paragraph about spellcasting: the block the name is in (Atlas sets a trait's text in
          // spans and links, inside a block of its own)
          const unit = host.closest(LIST) ?? this.blockOf(host, sb, display);
          let ok = about.get(unit);
          if (ok === undefined) {
            // a spell list, text about spellcasting (a name set in bold or italics in a statblock that has spells: below)
            // or under a heading or label about spells ("Spells", "Cantrips", a "Magic" tab); or, not under one about
            // gear, a name that is the whole of its block (a chip, a list item, a table cell, an entry's heading) in a
            // statblock that has spells, or a run of spell names ("Magic Initiate: Fire Bolt, Mage Hand")
            const t = shownText(unit);
            const kind = this.kindOf(unit, sb, kinds);
            ok = !!unit.closest(LIST) || SPELL_TEXT.test(t) || kind === 'spell'
              || (kind !== 'gear' && ((spelly && !!names.exact(t)) || names.isRun(t)));
            about.set(unit, ok);
            loose.set(unit, spelly && kind !== 'gear');
          }
          // (this text's own: a name in bold or italics, not the rest of its block)
          if (!ok && spelly && host.closest('strong, em, b, i')) ok = true;
          if (!ok) {
            // a name standing on its own in bold, italics or a link ("***Fireball (Recharge 5–6).***", "[[Shield]]"):
            // a spell, wherever it is
            const own = host.closest('strong, em, b, i, a');
            const t = own && sb.contains(own) ? (own.textContent ?? '').replace(/\([^)]*\)/g, '').replace(/[\s.:;,*]+$/g, '').trim() : null;
            // or a name of two words or more ("Misty Step", "Cure Wounds": not words of other text), in a statblock
            // that has spells, not under gear; one word ("Light", "Shield") needs one of the above
            const many = loose.get(unit) === true;
            for (const f of names.find(text)) {
              const said = text.slice(f.start, f.end);
              if ((t !== null && (norm(f.link.name) === norm(t) || norm(said) === norm(t))) || (many && /\s/.test(said.trim()))) hits.push({ node: n, ...f });
            }
            continue;
          }
          // in an ability's own name set in bold or italics ("Magic Resistance", "Blazing Light"), only a spell that
          // starts that name counts ("Misty Step (3/Day)"), never a word inside it
          const head = host.closest('.atlas-sb-trait-name, strong, em, b, i');
          const named = head && sb.contains(head) ? (head.textContent ?? '').replace(/^[\s*_]+/, '') : null;
          for (const f of names.find(text)) {
            if (named !== null) {
              const said = text.slice(f.start, f.end);
              if (text.slice(0, f.start).trim() !== '' || !named.toLowerCase().startsWith(said.toLowerCase())) continue;
            }
            hits.push({ node: n, ...f });
          }
        }
      }
    }
    // a button in front of each name (the last in a text first, so the earlier ones' places hold); the rest underlined
    this.obs?.disconnect();
    const left: Hit[] = [];
    try {
      this.tidy();
      const lists = new Set<HTMLElement>();
      // (each on its own: one that goes wrong leaves the rest done)
      for (const h of [...hits].sort((a, b) => a.node === b.node ? b.start - a.start : 0)) {
        try {
          const list = this.button(h);
          if (!list) left.push(h); else if (list !== true) lists.add(list);
        } catch (e) { this.problem(`a Cast button for ${h.link.name}`, e); }
      }
      for (const l of lists) { try { this.columns(l); } catch (e) { this.problem('a spell list laid out', e); } }
      this.abilities(this.roots());
    } finally { this.obs?.takeRecords(); this.watch(); }
    this.hits = left;
    hits = left;
    const w = this.doc.defaultView as (Window & HighlightWindow) | null;
    const H = w?.Highlight, reg = w?.CSS?.highlights;
    if (H && reg) {
      const ranges = hits.map((h) => { const r = this.doc.createRange(); r.setStart(h.node, h.start); r.setEnd(h.node, h.end); return r; });
      if (ranges.length) reg.set(HL, new H(...ranges)); else reg.delete(HL);
    }
  }

  /**
   * Puts a Cast button in front of a name (once). In a spell list, the name and its button get a line of their own
   * (the list is returned, to be laid out in a column). False where it can't: a name inside a longer text React
   * draws (React's text is never split; a name that is the whole of it gets its button in front of it).
   */
  private button(h: Hit): boolean | HTMLElement {
    const n = h.node;
    if (!n.parentNode) return false;
    const said = n.data.slice(h.start, h.end);
    const whole = h.start === 0 && bare(n.data) === bare(said);
    const react = reacts(n);
    // written as its note writes it ("fire bolt": "Fire Bolt"), where only its capitals differ (text React draws is
    // left as it is)
    if (!react && said !== h.link.name && said.length === h.link.name.length && said.toLowerCase() === h.link.name.toLowerCase()) n.replaceData(h.start, said.length, h.link.name);
    if (react && !whole) return false;
    const list = !react ? n.parentElement?.closest<HTMLElement>(LIST) ?? null : null;
    // the name is the whole of its text and of the inline elements round it: in front of the outermost of them
    let before: Node = n;
    if (whole) {
      for (let el = n.parentElement; el && el.matches(WRAP) && !el.matches(STATBLOCK) && !el.classList.contains(ROW) && (react || !reacts(el)) && bare(el.textContent ?? '') === bare(n.data); el = el.parentElement) before = el;
    } else if (h.start > 0) before = n.splitText(h.start);
    // in a list: the name alone in its text (what follows it, ", light", stays after it)
    if (list && before === n && h.end - h.start < n.data.length && h.start === 0) n.splitText(h.end);
    else if (list && before !== n && before.nodeType === Node.TEXT_NODE && h.end - h.start < (before as Text).data.length) (before as Text).splitText(h.end - h.start);
    const prev = before.previousSibling;
    const mine = (el: Node | null): el is Element => !!el && el.instanceOf(Element) && el.classList.contains(CAST_BTN) && this.buttons.get(el)?.key === h.link.key;
    if (mine(prev)) return list ?? true;
    const parent = before.parentElement; if (!parent) return false;
    const b = this.put(parent, before, h.link, said || h.link.name);
    if (list) {
      // its own line: the button and the name together
      const row = parent.createSpan({ cls: ROW });
      parent.insertBefore(row, b); row.append(b, before);
    }
    return list ?? true;
  }

  /** A Cast (an ability's: Use) button made and put in front of `before`; `said` is the text it stands before. */
  private put(parent: HTMLElement, before: Node, link: SpellLink, said: string): HTMLElement {
    // made in its own window's document (a popped-out window's too), then put in front of the name
    const b = parent.createSpan({ cls: CAST_BTN + (link.ability !== undefined ? ' is-ability' : '') + (link.attack ? ' is-attack' : '') });
    b.setAttribute('role', 'button'); b.tabIndex = 0;
    b.setAttribute('aria-label', `${link.attack ? 'Attack with' : link.ability !== undefined ? 'Use' : 'Cast'} ${link.name}`);
    b.dataset.spell = said;
    this.buttons.set(b, link);
    const open = (e: Event, x: number, y: number) => {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      const sb = b.closest<HTMLElement>(STATBLOCK); const link = this.buttons.get(b);
      if (sb && link) this.menu(link, { statblock: sb, x, y });
    };
    const quiet = (e: Event) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
    b.addEventListener('pointerdown', quiet);
    b.addEventListener('mousedown', quiet);
    b.addEventListener('pointerenter', () => { const sb = b.closest<HTMLElement>(STATBLOCK); const l = this.buttons.get(b); if (sb && l) this.peek(l, { statblock: sb, rect: b.getBoundingClientRect() }); });
    b.addEventListener('pointerleave', () => this.peek(null, null));
    b.addEventListener('click', (e) => {
      // Shift+click: straight to clicking a token on the map, as a second click on the button does (no menu)
      if (e.shiftKey) {
        quiet(e);
        const sb = b.closest<HTMLElement>(STATBLOCK); const link = this.buttons.get(b);
        if (sb && link) this.cast(link, { shift: false, statblock: sb, x: e.clientX, y: e.clientY });
        return;
      }
      const r = b.getBoundingClientRect(); open(e, r.left, r.bottom);
    });
    // a middle click: straight to clicking a token on the map (no menu)
    b.addEventListener('auxclick', (e) => {
      if (e.button !== 1) return;
      quiet(e);
      const sb = b.closest<HTMLElement>(STATBLOCK); const link = this.buttons.get(b);
      if (sb && link) this.cast(link, { shift: false, statblock: sb, x: e.clientX, y: e.clientY });
    });
    // right-click: change it, or take it away
    b.addEventListener('contextmenu', (e) => {
      quiet(e);
      const sb = b.closest<HTMLElement>(STATBLOCK); const link = this.buttons.get(b);
      if (sb && link) this.context(link, { statblock: sb, x: e.clientX, y: e.clientY });
    });
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { const r = b.getBoundingClientRect(); open(e, r.left, r.bottom); } });
    // (a Pathfinder 2e Strike: its second and third attacks this turn too, each a click, at their multiple attack
    // penalty: another weapon's can follow any)
    const pf = link.attack && link.ability ? rollSpecOf(link.ability)?.pf : undefined;
    if (pf?.strike) {
      const pen = pf.agile ? [4, 8] : [5, 10];
      ['Second', 'Third'].forEach((word, i) => {
        const m = b.createSpan({ cls: 'sfx-sb-map', text: `−${pen[i]}` });
        m.setAttribute('role', 'button'); m.tabIndex = 0;
        m.setAttribute('aria-label', `${word} attack this turn with ${link.name} (−${pen[i]})`); m.title = `${word} attack this turn (−${pen[i]})`;
        const go = (e: Event, x: number, y: number) => {
          quiet(e);
          const sb = b.closest<HTMLElement>(STATBLOCK); const l = this.buttons.get(b);
          if (sb && l) this.cast(l, { shift: false, statblock: sb, x, y, attackNo: i + 1 });
        };
        m.addEventListener('pointerdown', quiet); m.addEventListener('mousedown', quiet); m.addEventListener('contextmenu', quiet);
        m.addEventListener('click', (e) => go(e, e.clientX, e.clientY));
        m.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { const r = m.getBoundingClientRect(); go(e, r.left, r.bottom); } });
      });
    }
    parent.insertBefore(b, before);
    return b;
  }

  /**
   * A creature's abilities with an area (Fire Breath's cone, an aura): a Use button in front of each one's name.
   * Atlas's own entries (a name, then its text; a list in it, each "1: Clinging Flames. …" its own), and in other
   * statblocks a paragraph or list item that starts with its name in bold or italics. One whose name is a spell
   * keeps its Cast button.
   */
  private abilities(roots: HTMLElement[]): void {
    const keep = new Set<Element>();
    const lead = (t: string): string | null => /^\s*(?:\d+\s*[:.)]\s*)?(\p{Lu}[^.:!?\n]{1,48}?)\s*(?:\([^)]*\))?\s*[.:]\s/u.exec(t)?.[1] ?? null;
    const clean = (t: string): string => t.replace(/\([^)]*\)/g, '').replace(/^[\s\d:.)]+(?=\p{L})/u, '').replace(/[\s.:;,*]+$/g, '').trim();
    for (const sb of roots) {
      if (sb.closest(OWN) || sb.closest('.sfx-modal, .modal')) continue;
      const why: string[] = [];
      this.why.set(sb, why);
      try { this.abilitiesOf(sb, keep, why, lead, clean); } catch (e) { why.push(this.problem('this statblock', e)); }
    }
    for (const b of Array.from(this.doc.querySelectorAll('.' + CAST_BTN + '.is-ability'))) if (!keep.has(b)) b.remove();
  }

  private abilitiesOf(sb: HTMLElement, keep: Set<Element>, why: string[], lead: (t: string) => string | null, clean: (t: string) => string): void {
    {
      const attacksOn = this.attacks(sb);
      const units: { anchor: Node; name: string; text: string }[] = [];
      for (const tr of Array.from(sb.querySelectorAll<HTMLElement>('.atlas-sb-trait'))) {
        if (tr.matches('.atlas-sb-pane-entry-editor') || tr.closest(LIST)) continue;
        const nameEl = tr.querySelector(':scope > .atlas-sb-trait-name'); if (!nameEl) continue;
        // its name, then its text, a space between (Fantasy Statblocks-style entries set them side by side: "GreatswordMelee…")
        let own = `${shownText(nameEl).trim()} ${Array.from(tr.childNodes).filter((c) => c !== nameEl).map(shownText).join('')}`;
        for (const li of Array.from(tr.querySelectorAll('li'))) {
          const t = shownText(li), nm = lead(t);
          const first = Array.from(li.childNodes).find((c) => !(c.instanceOf(Element) && c.classList.contains(CAST_BTN)));
          const ae = nm ? abilityEntry(nm, t) : null;
          if (!nm || !first || !ae || (ae.plain && !this.attacks(sb))) continue;
          units.push({ anchor: first, name: nm, text: t }); own = own.replace(t, ' ');
        }
        const nm = clean(shownText(nameEl));
        if (nm && !/spellcasting/i.test(nm)) units.push({ anchor: nameEl, name: nm, text: own });
      }
      for (const blk of Array.from(sb.querySelectorAll<HTMLElement>('p, li'))) {
        if (blk.closest('.atlas-sb-trait, ' + LIST + ', ' + OWN)) continue;
        const el = Array.from(blk.children).find((c) => !c.classList.contains(CAST_BTN));
        if (!el || !el.matches('strong, em, b')) continue;
        const t = shownText(blk), nm = clean(shownText(el));
        if (nm.length < 3 || nm.length > 60 || !t.trimStart().startsWith(shownText(el).trim())) continue;
        units.push({ anchor: el, name: nm, text: t });
      }
      // its attacks, for a Multiattack to make
      const attacksHere = units.map((u) => ({ name: u.name, text: u.text, e: abilityEntry(u.name, u.text) })).filter((u) => u.e?.plain).map((u) => ({ name: u.name, text: u.text }));
      for (const u of units) {
       try {
        // (each one's name can be right-clicked: to give it a button by hand, change the one it has, or take it away)
        if (u.anchor.instanceOf(Element)) { u.anchor.setAttribute('data-sfx-ability', u.name); this.bare.set(u.anchor, { name: u.name, text: u.text }); }
        if (this.removed(u.name)) {
          const prev = u.anchor.previousSibling;
          // (a spell of that name keeps its own button: that's taken away as a spell's)
          if (!(prev?.instanceOf(Element) && prev.classList.contains(CAST_BTN) && !prev.classList.contains('is-ability'))) { why.push(`${u.name}: no button (you took it away: right-click its name to put it back)`); continue; }
        }
        if (/^multiattack$/i.test(u.name.trim())) {
          const seq = attacksOn ? multiOf(u.text, attacksHere) : [];
          const prev = u.anchor.previousSibling;
          if (!attacksOn) { why.push(`${u.name}: no button (attack buttons are off for this creature: rolling is off, or it's a player's and rolling is for NPCs only; and animations for attacks are off)`); continue; }
          if (!seq.length) { why.push(`${u.name}: no button (none of the attacks it names was found here; its attacks: ${attacksHere.map((a) => a.name).join(', ') || 'none'})`); continue; }
          why.push(`${u.name}: Use button (${seq.map((x) => (x.alts ?? [x]).map((o) => o.name).join(' or ')).join(', then ')})`);
          const link: SpellLink = { key: 'ability:multiattack', name: u.name, ability: u.text, multi: seq };
          if (prev?.instanceOf(Element) && prev.classList.contains(CAST_BTN)) { if (prev.classList.contains('is-ability')) { this.buttons.set(prev, link); keep.add(prev); } continue; }
          const parent = u.anchor.parentElement; if (!parent) continue;
          keep.add(this.put(parent, u.anchor, link, shownText(u.anchor) || u.name));
          continue;
        }
        // (one you gave a button by hand keeps it, whatever its text reads as: "2d6+1 Magic Damage" read as damage dealt
        // straight to a creature, which has no button while attack buttons are off, hid the button you gave it)
        const ae = this.own(u.name) ? { plain: undefined } : abilityEntry(u.name, u.text);
        if (!ae) { why.push(`${u.name}: no button (no attack, save, damage or area found in its text: right-click its name to give it one)`); continue; }
        if (ae.plain && ae.plain !== 'heal' && !attacksOn) { why.push(`${u.name}: no button (an attack, and attack buttons are off for this creature: rolling is off, or it's a player's and rolling is for NPCs only; and animations for attacks are off)`); continue; }
        const link: SpellLink = { key: 'ability:' + norm(u.name), name: u.name, ability: u.text, ...(ae.plain === 'attack' ? { attack: true } : {}) };
        const prev = u.anchor.previousSibling;
        if (prev?.instanceOf(Element) && prev.classList.contains(CAST_BTN)) {
          // there already (its text kept up to date); a spell of that name keeps its own button
          if (prev.classList.contains('is-ability')) { this.buttons.set(prev, link); prev.classList.toggle('is-attack', !!link.attack); keep.add(prev); why.push(`${u.name}: ${link.attack ? 'Attack' : 'Use'} button`); }
          else why.push(`${u.name}: Cast button (a spell in your library has this name: ${(prev as HTMLElement).dataset.spell ?? ''})`);
          continue;
        }
        const parent = u.anchor.parentElement; if (!parent) { why.push(`${u.name}: no button (nowhere to put it)`); continue; }
        keep.add(this.put(parent, u.anchor, link, shownText(u.anchor) || u.name));
        why.push(`${u.name}: ${link.attack ? 'Attack' : 'Use'} button`);
       } catch (e) { why.push(`${u.name}: ` + this.problem(u.name, e)); }
      }
    }
  }

  /**
   * A spell list laid out one spell a line: each Cast button and name on its own row, the commas and "and"s between
   * them hidden, any other text (its level, a spell the add-on doesn't know) a line of its own.
   */
  private columns(list: HTMLElement): void {
    list.classList.add('sfx-sb-cols');
    for (const host of new Set(Array.from(list.querySelectorAll('.' + ROW)).map((r) => r.parentElement).filter((p): p is HTMLElement => !!p))) {
      for (const c of Array.from(host.childNodes)) {
        if (c.nodeType !== Node.TEXT_NODE) continue;
        const t = c as Text;
        if (SEP.test(t.data)) { const sep = host.createSpan({ cls: 'sfx-sb-sep' }); host.insertBefore(sep, t); sep.append(t); continue; }
        // other text: a line of its own, without the commas round it (they're hidden, not lost)
        const lead = /^[\s,;]+/.exec(t.data)?.[0] ?? '';
        const tail = /[\s,;]+$/.exec(t.data.slice(lead.length))?.[0] ?? '';
        const body = t.data.slice(lead.length, t.data.length - tail.length);
        // a note in brackets just after a spell ("(ritual)", "(1/day, Magic Initiate)"): on that spell's line
        let before: ChildNode | null = t.previousSibling;
        while (before instanceof HTMLElement && before.classList.contains('sfx-sb-sep')) before = before.previousSibling;
        if (body.startsWith('(') && before instanceof HTMLElement && before.classList.contains(ROW) && !before.classList.contains('is-plain')) {
          const note = host.createSpan({ cls: 'sfx-sb-note' });
          note.append(' ' + body);
          before.append(note);
          t.data = tail;
          if (tail) { const s2 = host.createSpan({ cls: 'sfx-sb-sep' }); host.insertBefore(s2, t); s2.append(t); } else t.remove();
          continue;
        }
        const rest = host.createSpan({ cls: ROW + ' is-plain' });
        host.insertBefore(rest, t);
        if (lead) { const s1 = host.createSpan({ cls: 'sfx-sb-sep' }); s1.append(lead); host.insertBefore(s1, rest); }
        if (tail) { const s2 = host.createSpan({ cls: 'sfx-sb-sep' }); s2.append(tail); host.insertBefore(s2, rest.nextSibling); }
        t.data = body; rest.append(t);
      }
    }
  }

  /**
   * Buttons whose name is gone (Atlas drew that part again): taken away, their rows with them, so none stands in
   * front of the wrong thing.
   */
  private tidy(): void {
    for (const b of Array.from(this.doc.querySelectorAll<HTMLElement>('.' + CAST_BTN))) {
      const next = b.nextSibling;
      if (next && bare(shownText(next)).startsWith(bare(b.dataset.spell ?? '\u0000'))) continue;
      const row = b.parentElement?.classList.contains(ROW) ? b.parentElement : null;
      b.remove();
      if (row) row.replaceWith(...Array.from(row.childNodes));
    }
  }

  /**
   * What the nearest heading or label over `el` (within the statblock) says its part is: a label of its own or of a
   * block round it (Atlas's labelled lines, section headings, a tab's name), or a heading just before it.
   */
  private kindOf(el: Element, sb: Element, seen: Map<Element, 'spell' | 'gear' | null>): 'spell' | 'gear' | null {
    const HEAD = 'h1, h2, h3, h4, h5, h6, [role=heading], .atlas-sb-section-heading, .atlas-sb-label, .atlas-sb-section-toggle, summary, th, dt';
    const found: Element[] = [];
    let kind: 'spell' | 'gear' | null = null;
    for (let at: Element | null = el; at && kind === null; at = at === sb ? null : at.parentElement) {
      const known = seen.get(at);
      if (known !== undefined) { kind = known; break; }
      found.push(at);
      const texts: string[] = [];
      // its own label (a tab's panel is named by its tab)
      const by = at.getAttribute('aria-labelledby');
      if (by) texts.push(this.doc.getElementById(by)?.textContent ?? '');
      for (const c of Array.from(at.children)) if (c !== el && !c.contains(el) && c.matches(HEAD)) { texts.push(c.textContent ?? ''); break; }
      // a heading just before it
      if (at !== sb) for (let p = at.previousElementSibling, i = 0; p && i < 30; p = p.previousElementSibling, i++) {
        if (p.matches(HEAD)) { texts.push(p.textContent ?? ''); break; }
      }
      for (const t of texts) { kind = headingKind(t); if (kind) break; }
    }
    for (const f of found) seen.set(f, kind);
    return kind;
  }

  /** The nearest element round `el` that is a block of text (not a span or link in a line), within `root`. */
  private blockOf(el: Element, root: Element, seen: Map<Element, string>): Element {
    const view = this.doc.defaultView;
    let at: Element | null = el;
    for (let i = 0; at && i < 10; i++, at = at.parentElement) {
      if (at.matches('p, li, td, dd, blockquote, h1, h2, h3, h4, h5, h6')) return at;
      let d = seen.get(at);
      if (d === undefined) { d = view ? view.getComputedStyle(at).display : 'block'; seen.set(at, d); }
      if (!d.startsWith('inline') && d !== 'contents' && d !== 'none') return at;
      if (at === root) return at;
    }
    return el;
  }

  /** The spell name under the pointer, if any. */
  private at(e: MouseEvent): Hit | null {
    if (!this.hits.length) return null;
    const t = e.target as Element | null;
    if (!t?.closest?.(STATBLOCK)) return null;
    const d = this.doc as Document & CaretDocument;
    let node: Node | null = null, off = 0;
    // (the standard way: Obsidian's Chromium has it)
    if (d.caretPositionFromPoint) { const p = d.caretPositionFromPoint(e.clientX, e.clientY); if (p) { node = p.offsetNode; off = p.offset; } }
    if (!node || node.nodeType !== 3) return null;
    for (const h of this.hits) {
      if (h.node !== node || off < h.start || off > h.end) continue;
      // the caret lands beside a letter: check the pointer is really over the name
      const r = this.doc.createRange(); r.setStart(h.node, h.start); r.setEnd(h.node, h.end);
      if ([...r.getClientRects()].some((b) => e.clientX >= b.left - 1 && e.clientX <= b.right + 1 && e.clientY >= b.top - 1 && e.clientY <= b.bottom + 1)) return h;
    }
    return null;
  }

  private over(e: PointerEvent): void {
    const h = this.at(e);
    if (h !== this.hover) {
      this.hover = h;
      this.doc.body.classList.toggle('sfx-sb-over', !!h);
      if (h && !this.tip) { this.tip = this.doc.body.createDiv({ cls: 'sfx-sb-tip' }); }
      if (!h) { this.tip?.remove(); this.tip = null; }
      else this.tip!.setText(`✨ Cast ${h.link.name}   ·   Shift: open in the cast window`);
    }
    if (this.tip) { this.tip.style.left = `${e.clientX}px`; this.tip.style.top = `${e.clientY}px`; }
  }

  private press(e: PointerEvent): void {
    if (e.button !== 0 || e.ctrlKey || e.metaKey) return;                   // Ctrl / ⌘ click: Atlas's own (a link opens)
    const h = this.at(e); if (!h) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    this.tip?.remove(); this.tip = null; this.hover = null; this.doc.body.classList.remove('sfx-sb-over');
    const sb = (e.target as Element).closest(STATBLOCK) as HTMLElement;
    this.cast(h.link, { shift: e.shiftKey, statblock: sb, x: e.clientX, y: e.clientY });
  }
}
