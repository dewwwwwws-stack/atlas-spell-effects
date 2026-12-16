// What else a spell or ability does on the map, read from its own text (nothing is looked up): pushes and pulls,
// how many bolts or areas it makes (and at which levels more), a bolt that leaps on, a thing it makes that can be
// moved, difficult terrain. Each can be changed, and saved, in the cast window.
import { UNIT, num, toGame, square, type SpellEntry, type Area } from './areas';

/**
 * Creatures a spell summons, from Atlas's token library: those named, or any that match (its type, a word in its
 * type or tags, its challenge rating up to `cr`, `perLevel` more for each slot level above the spell's own).
 */
export interface Summons {
  /** Library tokens by name (any of them; the filter isn't used then). */
  names?: string[];
  /** Its creature type: fiend, beast, fey… */
  type?: string;
  /** A word its type or tags hold: demon, devil, elemental… */
  tag?: string;
  /** The highest challenge rating at the spell's own level. */
  cr?: number;
  /** How much higher for each slot level above it. */
  perLevel?: number;
  /** How many creatures (each picked and placed in turn). */
  count?: number;
  /** The spell's own level (upcasting counts from it). */
  level?: number;
  /** Into Atlas's initiative: right after its caster (sharing their count), or rolling its own; missing: not added. */
  init?: 'after' | 'own';
  /** A familiar (Find Familiar): a warlock's Pact of the Chain adds its forms to the choice. */
  pact?: boolean;
  /** One of these to choose when cast: "One beast of challenge rating 2 or lower; two of 1 or lower…". */
  options?: { count: number; cr: number }[];
  /** More of them at a higher slot level: [slot level, how many times as many] ("twice as many with a 5th-level slot"). */
  times?: [number, number][];
  /** This many more for each slot level above the spell's own ("two additional undead creatures for each slot level above 3rd"). */
  countPer?: number;
  /** How many at a slot level: [slot level, how many] ("a 7th-level spell slot … four ghouls"). */
  countAt?: [number, number][];
  /** The highest challenge rating at a slot level: [slot level, challenge rating] ("a 9th-level spell slot … challenge rating 5"). */
  crAt?: [number, number][];
  /** (Pathfinder 2e) creature levels, not challenge ratings: the summon trait's highest level for the rank it's cast at. */
  pf?: boolean;
}
/** Pathfinder 2e's summon trait: the highest creature level at each spell rank (1st to 10th). */
export const PF_SUMMON_LEVEL = [-1, 1, 2, 3, 5, 7, 9, 11, 13, 15];

/** How many to summon, of what highest challenge rating, at this slot level (and option chosen). */
export function summonPlan(sm: Summons, slot: number, option?: number): { count: number; cr: number | undefined } {
  const opt = sm.options?.[option ?? 0];
  const above = sm.level ? Math.max(0, slot - sm.level) : 0;
  let n = opt ? opt.count : Math.max(1, sm.count ?? 1);
  for (const [lv, c] of sm.countAt ?? []) if (slot >= lv) n = Math.max(n, c);
  n += (sm.countPer ?? 0) * above;
  let times = 1;
  for (const [lv, k] of sm.times ?? []) if (slot >= lv) times = Math.max(times, k);
  n *= times;
  let cr = opt ? opt.cr : sm.cr;
  // (Pathfinder 2e: by its rank, from the summon trait)
  if (sm.pf) return { count: Math.max(1, Math.min(30, Math.round(n))), cr: PF_SUMMON_LEVEL[Math.max(1, Math.min(10, slot || sm.level || 1)) - 1] };
  if (cr !== undefined) {
    cr += (sm.perLevel ?? 0) * above;
    for (const [lv, c] of sm.crAt ?? []) if (slot >= lv) cr = Math.max(cr, c);
  }
  return { count: Math.max(1, Math.min(30, Math.round(n))), cr };
}
/** Whether a summoning changes with the slot it's cast with. */
export const summonsUpcast = (sm: Summons): boolean => !!sm.level && !!(sm.pf || sm.perLevel || sm.countPer || sm.times?.length || sm.countAt?.length || sm.crAt?.length);
const crNum = (x: string): number => x.includes('/') ? Number(x.split('/')[0]) / Number(x.split('/')[1]) : Number(x);
const ORD = String.raw`(\d+)(?:st|nd|rd|th)`;

/** The forms Pact of the Chain adds to Find Familiar's: the 2024 rules', or the 2014 rules' (`older`). */
export function pactForms(older: boolean): string[] {
  return older ? ['Imp', 'Pseudodragon', 'Quasit', 'Sprite'] : ['Imp', 'Pseudodragon', 'Quasit', 'Skeleton', 'Slaad Tadpole', 'Sphinx of Wonder', 'Sprite', 'Venomous Snake'];
}
/** Whether a familiar's forms are the 2014 rules' (their list has the forms only those have). */
export const olderForms = (sm: Summons): boolean => !!sm.names?.some((n) => /^(?:crab|poisonous snake|sea horse|fish)$/i.test(n));

export interface More {
  /** Pushes those it catches (or its target) this far (game units) from where it comes from; negative: pulls them towards it. */
  push?: number;
  /** How many it makes: darts, rays, beams (targets to click), or areas to place. */
  count?: number;
  /** More of them at these caster levels, lowest first: [level, how many] (from its text; not kept with a saved spell). */
  steps?: [number, number][];
  /** A bolt that leaps on from its target to this many others… */
  chain?: number;
  /** …each within this far (game units) of the first. */
  chainRange?: number;
  /** It makes a thing that stays and can be moved (Spiritual Weapon): a token of its own on the map. */
  summon?: boolean;
  /** Creatures that teleport with the caster (Dimension Door's one willing creature), each clicked after they land. */
  along?: number;
  /** How far from the caster they may stand (Rescue: 60 feet); missing: 5 feet. */
  alongWithin?: number;
  /** It summons creatures (Summon Greater Demon, Conjure Animals): picked from Atlas's token library. */
  summons?: Summons;
  /**
   * Its area is difficult terrain while it lasts (true: each foot costs 2), or moving through it costs this many feet
   * a foot (Plant Growth: 4).
   */
  terrain?: boolean | number;
  /** Its terrain fills the air (webs, a swarm, fog, a wall), so flying creatures pay for it too; else it's on the ground. */
  terrainAir?: boolean;
}

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const N = String.raw`(one|two|three|four|five|six|seven|eight|nine|ten|twelve|\d+)`;
const count = (w: string | undefined): number => { const k = String(w ?? '').toLowerCase(); return WORDS[k] ?? (Number(k) || 0); };
const THINGS = String.raw`(?:darts?|rays?|beams?|bolts?|missiles?|motes?|spheres?|orbs?|lights?|blades?|arrows?|shards?|stars?|meteors?|needles?|daggers?|flames?)`;

/** What a spell's text says it does beside its area. `area`: its area as read (a thing to move has none, or a small one). */
export function moreOf(spell: SpellEntry, area?: Area | null): More {
  const t = String(spell.descFull ?? spell.desc ?? '').replace(/\s+/g, ' ');
  const out: More = {};
  if (!t) return out;
  let m: RegExpExecArray | null;
  // ("can't be pushed": not that)
  const denied = (at: number): boolean => /\b(?:can['’]?t|cannot|isn['’]?t|aren['’]?t|not|never|without being)\s+(?:be\s+)?$/i.test(t.slice(Math.max(0, at - 24), at));
  // pushed 10 feet away / pulled up to 10 feet towards (Draw Steel: "push 3", in squares)
  if ((m = new RegExp(String.raw`\b(push|pull)(?:ed|es|s|ing)?\b(?![^.;]{0,20}\b(?:can't|cannot|isn't|aren't|not)\b)[^.;]{0,60}?(\d+(?:\.\d+)?)\s*-?\s*` + UNIT, 'i').exec(t)) && !denied(m.index)) {
    const d = toGame(num(m[2]), m[3] ?? '');
    if (d > 0) out.push = m[1].toLowerCase() === 'pull' ? -d : d;
  } else if ((m = /\b(push|pull)\s+(\d+)\b/i.exec(t)) && !denied(m.index)) {
    const d = num(m[2]) * square();
    if (d > 0) out.push = m[1].toLowerCase() === 'pull' ? -d : d;
  }
  // "You create three glowing darts", "hurl three fiery rays", "at four different points"
  if ((m = new RegExp(String.raw`\b(?:creat|hurl|fir|launch|mak|shoot|conjur|loos|fling|throw|summon|send)\w*\s+(?:up to\s+)?` + N + String.raw`\s+(?:[\w'’-]+\s+){0,3}?` + THINGS + String.raw`\b(?!\s+at\s+(?:levels?\s+\d|\d+(?:st|nd|rd|th)\s+level))`, 'i').exec(t))
    ?? (m = new RegExp(String.raw`\bat\s+` + N + String.raw`\s+(?:different\s+|separate\s+)?(?:points|locations|spots)\b`, 'i').exec(t))) {
    const n = count(m[1]); if (n > 1 && n <= 12) out.count = n;
  }
  // "two beams at level 5, three beams at level 11" / "two beams at 5th level"
  const steps: [number, number][] = [];
  for (const s of t.matchAll(new RegExp(N + String.raw`\s+[\w'’-]+\s+at\s+(?:levels?\s+(\d+)|(\d+)(?:st|nd|rd|th)\s+level)`, 'gi'))) {
    const n = count(s[1]), lv = Number(s[2] ?? s[3]);
    if (n > 1 && n <= 12 && lv > 0 && lv <= 30) steps.push([lv, n]);
  }
  if (steps.length) out.steps = steps.sort((a, b) => a[0] - b[0]);
  // "leap from that target to as many as three other targets, each … within 30 feet of the first"
  if ((m = new RegExp(String.raw`\b(?:leap|jump|arc|bounce|chain)s?\b[^.]*?\b(?:as many as|up to)\s+` + N + String.raw`\s+other\b[^.]*?\bwithin\s+(\d+(?:\.\d+)?)\s*-?\s*` + UNIT, 'i').exec(t))) {
    const n = count(m[1]), r = toGame(num(m[2]), m[3] ?? '');
    if (n > 0 && r > 0) { out.chain = n; out.chainRange = r; }
  }
  // "you can move the weapon up to 20 feet": a thing of its own (its area none, or no bigger than a square)
  if (/\bmove\s+(?:it|the\s+[\w'’-]+(?:\s+[\w'’-]+)?)\s+up to\s+\d/i.test(t) && (!area || area.target || area.size <= square())) out.summon = true;
  // a thing of its own that isn't moved by the spell: "The servant springs into existence…" (Unseen Servant), "You
  // conjure a phantom watchdog in an unoccupied space" (Faithful Hound)
  if (/\b(?:servant|hound|watchdog|steed|guardian)\s+springs? into existence\b|\bconjure an? (?:phantom |spectral |invisible )?(?:watchdog|hound|servant)\b/i.test(t) && (!area || area.target || area.size <= square())) out.summon = true;
  // "You can also teleport one willing creature", "bring up to eight willing creatures with you"
  if ((m = new RegExp(String.raw`\b(?:also\s+)?(?:teleport|bring|take)\s+(?:along\s+)?(?:up to\s+)?` + N + String.raw`\s+(?:other\s+)?willing creatures?\b`, 'i').exec(t))
    ?? (m = new RegExp(String.raw`\b` + N + String.raw`\s+(?:other\s+)?willing creatures?\b[^.]{0,60}\balso teleports?\b`, 'i').exec(t))) {
    const k = count(m[1]); if (k > 0 && k <= 12) out.along = k;
    const w = new RegExp(String.raw`willing creatures?[^.]{0,20}\bwithin (\d+(?:\.\d+)?)\s*-?\s*` + UNIT, 'i').exec(t);
    if (out.along && w) { const d = toGame(num(w[1]), w[2] ?? ''); if (d > square()) out.alongWithin = d; }
  }
  let sm = summonsOf(t);
  // a creature with a stat block of its own, the spell's: "See the stat block for its statistics" (Tiny Servant)
  if (!sm && /\bsee the stat ?block\b/i.test(t) && spell.name) { sm = summonsOf(t.replace(/\bsee the stat ?block\b/i, `uses the ${spell.name} stat block`)); }
  if (sm) out.summons = { ...sm, ...(spell.level && (sm.pf || sm.perLevel || sm.countPer || sm.times || sm.countAt || sm.crAt) ? { level: spell.level } : {}) };
  if (/\bdifficult terrain\b/i.test(t) && !/\b(?:ignore|ignores|ignoring|unaffected by|isn['’]t slowed by|(?:doesn['’]t|does not|don['’]t|do not|no longer) counts? as|isn['’]t|is not)\b[^.]{0,30}difficult terrain/i.test(t) && !/\bdifficult terrain\b[^.]{0,60}\binto ordinary terrain\b/i.test(t)) out.terrain = true;
  // moving through it costs more than that: "must spend 4 feet of movement for every 1 foot it moves" (Plant Growth),
  // "each foot … costs 4 feet of movement" (Transmute Rock), "every foot of movement through the fog costs 2 extra
  // feet", Pathfinder's greater difficult terrain (each square three)
  const W: Record<string, number> = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5 };
  const nw = (x: string) => W[x.toLowerCase()] ?? Number(x);
  let cost = 0;
  if ((m = /\bspend\s+(\d+|two|three|four|five)\s+feet of movement for (?:every|each)\s+(?:1|one)\s+foot\b/i.exec(t))) cost = nw(m[1]);
  else if ((m = /\b(?:each|every)\s+foot\b[^.]{0,60}?\bcosts?\s+(\d+|two|three|four|five)\s+feet of movement\b/i.exec(t))) cost = nw(m[1]);
  else if ((m = /\b(?:each|every)\s+foot of movement\s+(?:through|in|within)\b[^.]{0,40}?\bcosts?\s+(\d+|an?|one|two|three|four)\s+(?:extra|additional|more)\s+f(?:ee|oo)t\b/i.exec(t))) cost = nw(m[1]) + 1;
  else if (/\bgreater difficult terrain\b/i.test(t)) cost = 3;
  if (cost >= 2) out.terrain = cost === 2 ? true : cost;
  // what's difficult: the ground (rubble, plants, mud, grease, ice: a flying creature passes over it) or the air
  // through it (webs, a swarm, fog, wind, a wall)
  if (out.terrain && /\b(?:webs?|webbing|fog|mist|cloud|swarms?|insects|locusts|wind|gust|whirling|gravity|spirits|blackness|darkness|wall)\b/i.test(t) && !/\b(?:the ground|ground in|ground within|floor)\b[^.]{0,60}\bdifficult terrain\b|\bdifficult terrain\b[^.]{0,40}\b(?:on the ground|ground)\b/i.test(t)) out.terrainAir = true;
  return out;
}

/** How many it makes when cast by a caster of this level (null: unknown, its least). */
export function countAt(more: More | undefined, level: number | null | undefined): number {
  let n = Math.max(1, more?.count ?? 1);
  if (level && more?.steps) for (const [lv, c] of more.steps) if (level >= lv) n = Math.max(n, c);
  return n;
}

/** Whether there's anything in it. */
/** What moving a foot through a terrain costs, in feet (0: it isn't terrain). */
export const terrainCost = (t: boolean | number | undefined): number => t === true ? 2 : typeof t === 'number' && t > 1 ? t : 0;

export const hasMore = (m: More | undefined): boolean => !!m && (!!m.push || (m.count ?? 0) > 1 || !!m.steps?.length || !!m.chain || !!m.summon || !!m.summons || !!m.along || !!m.terrain);

const TYPES = 'aberration|beast|celestial|construct|dragon|elemental|fey|fiend|giant|humanoid|monstrosity|ooze|plant|undead';
const TAGS = 'demon|devil|yugoloth|elemental|dinosaur|shapechanger|titan|angel';
/**
 * The creatures a spell's text says it summons: "the Bestial Spirit stat block" (that creature), or "a demon of your
 * choice … of challenge rating 5 or lower … increases by 1 for each slot level above 4th", "fey spirits that take the
 * form of beasts … challenge rating 2 or lower". Null when it summons none.
 */
export function summonsOf(text: string): Summons | null {
  const t = text.replace(/\s+/g, ' ');
  let sm = summonsRead(t);
  // "the same rules and options for a familiar conjured by the Find Familiar spell" (Flock of Familiars)
  if (!sm && /\bfamiliars?\b[^.]{0,80}\bfind familiar\b/i.test(t) && /\bsummon|\bconjur/i.test(t)) sm = { type: 'beast', cr: 0, pact: true, init: 'own' };
  if (!sm) return null;
  // one of a list to choose: "One beast of challenge rating 2 or lower - Two beasts of challenge rating 1 or lower…",
  // "Two demons of challenge rating 1 or lower; Four demons of challenge rating 1/2 or lower…"
  // (a table run together: "…or lower3-4Four demons…or lowerThe DM…")
  const tt = t.replace(/\b(or lower)(?=[A-Z0-9])/g, '$1. ');
  const opts = [...tt.matchAll(/(?<![a-z])(one|two|three|four|five|six|eight|ten|twelve)\s+(?:[\w-]+\s+){0,2}?of challenge rating (\d+(?:\/\d+)?) or lower\b/gi)].map((m) => ({ count: count(m[1]), cr: crNum(m[2]) }));
  const seen = new Set<string>();
  const options = opts.filter((o) => o.count > 0 && !seen.has(`${o.count}|${o.cr}`) && seen.add(`${o.count}|${o.cr}`));
  if (options.length >= 2 && !sm.names) { sm.options = options; sm.cr = Math.max(...options.map((o) => o.cr)); delete sm.count; }
  // how many: "Choose up to three corpses", "pierce up to five … corpses", "animate up to four trees", "summon three familiars"
  if (!sm.count && !sm.options) {
    const m = /\b(?:choose|pierce|animate|summon|conjure|target)\w*\s+(?:up to\s+)?(two|three|four|five|six|eight|ten|twelve|\d+)\s+(?!additional\b)(?:[\w-]+\s+){0,3}?(?:corpses?|piles?|objects?|creatures?|familiars?|spirits?|demons?|beasts?|trees?|humanoids?|sticks?)\b/i.exec(t);
    const k = count(m?.[1]); if (k > 1 && k <= 12) sm.count = k;
  }
  // more at higher levels: "two additional undead creatures for each slot level above 3rd", "an additional familiar for
  // each spell slot level above 2"
  const per = /\b(one|an?|two|three|four|\d+)\s+additional\s+(?:[\w-]+\s+){0,2}?(?:corpses?|creatures?|undead|objects?|familiars?|ghouls?|spirits?|demons?|beasts?|elementals?)\s+for each (?:spell )?slot level above\b/i.exec(t);
  if (per) { const k = /^an?$/i.test(per[1]) ? 1 : count(per[1]); if (k > 0) sm.countPer = k; }
  // "twice as many with a 5th-level slot, three times as many with a 7th-level"; "a spell slot of 6th or 7th level, you
  // summon twice as many demons"
  const times: [number, number][] = [];
  const TIMES: Record<string, number> = { twice: 2, 'three times': 3, 'four times': 4 };
  for (const m of t.matchAll(new RegExp(String.raw`\b(twice|three times|four times) as many\b[^.;]{0,30}?\bwith an? ${ORD}-level`, 'gi'))) times.push([Number(m[2]), TIMES[m[1].toLowerCase()]]);
  for (const m of t.matchAll(new RegExp(String.raw`\bslot of ${ORD}(?: or \d+(?:st|nd|rd|th))? level\b[^.]{0,40}?\b(twice|three times|four times) as many\b`, 'gi'))) times.push([Number(m[1]), TIMES[m[2].toLowerCase()]]);
  if (times.length) sm.times = times;
  // "using a 7th-level spell slot, you can animate or reassert control over four ghouls"; "If you use a level 8 spell
  // slot, … five Ghouls"
  const at: [number, number][] = [];
  for (const m of t.matchAll(/\b(?:using an?|use an?)\s+(?:(\d+)(?:st|nd|rd|th)-level|level (\d+))\s+spell slot,\s+you can (?:animate|summon)[^.]{0,30}?\b(?:over\s+)?(two|three|four|five|six|seven|eight|\d+)\b/gi)) { const lv = Number(m[1] ?? m[2]), k = count(m[3]); if (lv && k) at.push([lv, k]); }
  if (at.length) sm.countAt = at;
  // "When you cast this spell using a 9th-level spell slot, you summon a celestial of challenge rating 5 or lower"
  const crs: [number, number][] = [];
  for (const m of t.matchAll(new RegExp(String.raw`\busing an? ${ORD}-level spell slot, you summon [^.]{0,40}?\bchallenge rating (\d+(?:\/\d+)?) or lower`, 'gi'))) crs.push([Number(m[1]), crNum(m[2])]);
  if (crs.length) sm.crAt = crs;
  // how it joins initiative: "It rolls its own Initiative" (Find Familiar); "shares your Initiative count, but it takes
  // its turn immediately after yours" (the 2024 Summon spells)
  if (/\brolls? (?:its|their) own initiative\b|\broll initiative for the summoned\b/i.test(t)) sm.init = 'own';
  else if (/\bshares? your initiative\b|\bturns? immediately after yours\b/i.test(t)) sm.init = 'after';
  if (/\b(?:gain|gains) the service of a familiar\b/i.test(t)) sm.pact = true;
  return sm;
}
function summonsRead(t: string): Summons | null {
  // (Pathfinder 2e: "You summon a creature that has the animal trait and whose level is –1": any of that trait, its
  // level by the rank it's cast at)
  // ("the plant or fungus trait", "the celestial, monitor, or fiend trait": any of them)
  const pf = /\b(?:summon|conjure) (?:a|an|up to \w+) (?:common )?(?:[\w-]+ )?(?:creatures?|inhabitants?[^.]{0,40}?) (?:that has|that have|with) the ([\w-]+(?:,? (?:or )?[\w-]+)*) traits?\b[^.]{0,40}?\blevel is ([-–−]?\d+)/i.exec(t);
  if (pf) return { type: pf[1].toLowerCase().split(/,\s*(?:or\s+)?|\s+or\s+/).filter(Boolean).join('|'), cr: Number(pf[2].replace(/[–−]/, '-')), pf: true };
  // "uses the Animated Object stat block", "the reaper spirit stat block" (not "its stat block")
  const block = /\b(?:uses?|use|has|with|see)\s+the\s+((?!(?:its|their|your|creature'?s?|monster'?s?)\b)[\w'’-]+(?:\s+[\w'’-]+){0,3}?)\s+stat ?block\b/i.exec(t);
  const title = (x: string) => x.trim().replace(/\b\w/g, (c) => c.toUpperCase());
  if (block && !/^(?:same|following|new|appropriate)$/i.test(block[1].trim())) return { names: [title(block[1])] };
  // "The creature uses the statistics for a riding horse, except…", "These trees have the same statistics as an awakened tree"
  const stats = /(?<!\bmight\s)\b(?:uses?|use|has|have)\s+the\s+(?:same\s+)?statistics\s+(?:for|of|as)\s+an?\s+([a-z][\w'’-]*(?:\s+[a-z][\w'’-]*){0,2}?)(?=\s*(?:,|\.|\bexcept\b|\bwhich\b|\())/i.exec(t);
  if (stats && !/^(?:chosen|normal|new|creature|beast)\b/i.test(stats[1])) return { names: [title(stats[1])] };
  // a form chosen from a list: "takes an animal form you choose: Bat, Cat, Frog…, or another Beast", "takes on a form
  // you choose: a griffon, a pegasus…"
  // (or "takes on a form that you choose, such as a warhorse, a pony, a camel, an elk, or a mastiff")
  const forms = /\b(?:takes?|assumes?)\s+(?:on\s+)?(?:an?\s+|the\s+)?(?:\w+\s+)?form(?:\s+(?:that\s+)?(?:you choose|of your choice))?\s*(?::|,\s*such as)\s*([^.]+)\./i.exec(t);
  if (forms) {
    const list = forms[1].split(/,\s*(?:or\s+)?|\s+or\s+/).map((x) => x.replace(/\([^)]*\)/g, '').replace(/^(?:an?|the)\s+/i, '').trim()).filter((x) => x && !/\banother\b|\bany\b|\bchallenge\b/i.test(x) && x.split(' ').length <= 3);
    if (list.length >= 2) {
      const out: Summons = { names: list.map(title) };
      // "…, or another Beast that has a Challenge Rating of 0": any of that type up to it too
      const other = new RegExp(String.raw`\b(?:another|any other)\s+(${TYPES})\s+(?:that has|with|of)\s+(?:a\s+)?(?:challenge rating|CR)\s+(?:of\s+)?(\d+(?:\/\d+)?)`, 'i').exec(forms[1]);
      if (other) { out.type = other[1].toLowerCase(); out.cr = other[2].includes('/') ? Number(other[2].split('/')[0]) / Number(other[2].split('/')[1]) : Number(other[2]); }
      return out;
    }
  }
  // a corpse or bones made a creature: "becomes … a Skeleton if you chose bones or a Zombie if you chose a corpse",
  // "Each one becomes a Ghoul"; and more at higher levels: "two Ghasts or Wights, or two Mummies"
  if (/\b(?:animat|becomes?\b)/i.test(t) && /\b(?:corpses?|bones|undead|becomes? an? giant)\b/i.test(t)) {
    const names = new Set<string>();
    const NOT = /^(?:undead|construct|creatures?|beasts?|fiends?|celestials?|elementals?|fey|corpses?|objects?|targets?|piles?|bones?|humanoids?|spirits?|additional|nonmagical|small|medium|large|huge|tiny|hit|slot|levels?|hours?|minutes?|rounds?|turns?|times|feet|foot|miles?|allies|ally|more|different|other|single|new|normal|willing|hostile|friendly|loyal)$/i;
    const up = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
    for (const m of t.matchAll(/\b(?:becomes?\b[^.]{0,40}?\b|or\s+)an?\s+([A-Za-z][a-z'’-]+)\b(?=\s+(?:if|under|that|which|\(|,|\.))/g)) if (!NOT.test(m[1])) names.add(up(m[1]));
    // "a centipede becomes a giant centipede, a spider becomes a giant spider…" (the 2014 Giant Insect)
    for (const m of t.matchAll(/\bbecomes? an? giant ([a-z][a-z'’-]+)\b/gi)) names.add(`Giant ${up(m[1])}`);
    for (const m of t.matchAll(/\bwhether it is an?\s+([a-z][a-z'’-]+)\s+or an?\s+([a-z][a-z'’-]+)/gi)) for (const x of [m[1], m[2]]) if (!NOT.test(x)) names.add(up(x));
    // (more at higher levels: "four ghouls", "two ghasts or wights"; not the insects a giant one is made from)
    if (names.size) {
      const single = (raw: string) => raw.endsWith('ies') ? raw.slice(0, -3) + 'y' : raw.replace(/(?:es|s)$/, (e) => (/(?:ch|sh|x|ss)es$/.test(raw) ? '' : e === 'es' ? 'e' : ''));
      if (![...names].some((x) => x.startsWith('Giant '))) for (const m of t.matchAll(/\b(?:two|three|four|five|six|seven|eight|\d+)\s+([A-Za-z][a-z'’-]+?(?:ies|es|s))\b(?:\s+or\s+([A-Za-z][a-z'’-]+?(?:ies|es|s))\b)?/g)) {
        for (const raw of [m[1], m[2]]) {
          if (!raw || NOT.test(raw)) continue;
          const one = single(raw);
          if (!NOT.test(one) && one.length > 2) names.add(up(one));
        }
      }
      return { names: [...names] };
    }
  }
  if (!/\b(?:summon|conjur|call(?:s|ed)? forth|bring forth|appears?)\w*/i.test(t)) return null;
  const cr = /\b(?:challenge rating|CR)\s*(\d+(?:\/\d+)?)\s*or lower\b/i.exec(t) ?? /\b(?:challenge rating|CR)\s*(?:of\s*)?(\d+(?:\/\d+)?)\b/i.exec(t);
  if (!cr || !/\b(?:summon|conjur|call(?:s|ed)? forth)\w*/i.test(t)) return null;
  const v = cr[1].includes('/') ? Number(cr[1].split('/')[0]) / Number(cr[1].split('/')[1]) : Number(cr[1]);
  const around = t.slice(Math.max(0, cr.index - 220), cr.index + 40);
  const tag = new RegExp(String.raw`\b(${TAGS})s?\b`, 'i').exec(around)?.[1]?.toLowerCase();
  // (a demon or devil is a fiend: its type from that first, not from another creature the text names nearby)
  const OF_TAG: Record<string, string> = { demon: 'fiend', devil: 'fiend', yugoloth: 'fiend', angel: 'celestial', dinosaur: 'beast', elemental: 'elemental', titan: 'giant' };
  const type = (tag ? OF_TAG[tag] : undefined) ?? new RegExp(String.raw`\b(${TYPES})s?\b(?![^.]{0,40}\bblood\b)`, 'i').exec(t.slice(Math.max(0, cr.index - 120), cr.index + 40))?.[1]?.toLowerCase();
  const per = /\b(?:increases?|goes up|rises?)\s+by\s+(\d+)\s+for (?:each|every) (?:spell )?slot level above\b/i.exec(t)?.[1];
  const n = /\b(?:summon|conjur)\w*\s+(one|two|three|four|five|six|seven|eight|\d+)\b/i.exec(t)?.[1];
  const out: Summons = { cr: v };
  if (type) out.type = type;
  if (tag && tag !== type) out.tag = tag;
  if (per) out.perLevel = Number(per);
  const k = count(n); if (k > 1 && k <= 12) out.count = k;
  return out;
}
