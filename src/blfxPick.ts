// Boss Loot FX (BLFX) free animations: which there are, and which a spell or an attack gets with the BLFX style
// (fetching them is blfx.ts's). The list is of one fixed version of the pack.
import LIST from './blfx-list.json';
import type { Area } from './areas';
import { elementsOf, KINDS } from './elements';
import { indexFile, type EffectFile } from './library';

export const BLFX_SHA: string = (LIST as { sha: string }).sha;

/** One of BLFX's animations: its path in the pack ("artwork/…") and its size in bytes. */
export interface BlfxFile { rel: string; bytes: number }

let all: BlfxFile[] | null = null;
/** Every animation in the free pack. */
export function blfxFiles(): BlfxFile[] {
  if (all) return all;
  const list = (LIST as { files: (string | number)[][] }).files;
  return (all = list.map(([rel, bytes]) => ({ rel: String(rel), bytes: Number(bytes) || 0 })).filter((f) => indexFile(f.rel)));
}
/** The whole free pack's size, in bytes. */
export const blfxBytes = (): number => blfxFiles().reduce((a, f) => a + f.bytes, 0);

// ── what BLFX has, for which spells and attacks ──

const S = 'artwork/05-spell/';
/** Spells by name (the SRD's): the animation made for it, or the nearest. */
const BY_NAME: Record<string, string> = {
  'fireball': `${S}level3/fireaball/Fireball_1_CARTOON_EXPLOSION`,
  'wall of fire': `${S}level4/wallOfFire/Firewall_1_CARTOON`,
  'scorching ray': `${S}homebrew/fire/EmberGaze_Ray_1`,
  'fire bolt': `${S}homebrew/fire/Pyrobast_1`,
  'burning hands': `${S}homebrew/fire/Breath_Weapon_1_Fire`,
  'fire shield': `${S}homebrew/fire/FlameShield_1`,
  'create bonfire': `${S}homebrew/fire/GroundFlames_1`,
  'hypnotic pattern': `${S}homebrew/hypnotic/Spiral_Hypnotic_Purple`,
  'cure wounds': `${S}homebrew/heal/Heal_1`,
  'healing word': `${S}homebrew/heal/Heal_1`,
  'mass cure wounds': `${S}homebrew/heal/Heal_1`,
  'mass healing word': `${S}homebrew/heal/Heal_1`,
  'heal': `${S}homebrew/heal/Heal_1`,
  'mass heal': `${S}homebrew/heal/Heal_1`,
  'prayer of healing': `${S}homebrew/heal/Heal_1`,
  'thunderwave': `${S}homebrew/shock/Wave_1_Radial`,
  'earthquake': `${S}homebrew/shock/GroundCrack_1`,
  'shocking grasp': `${S}homebrew/lightning/Radial_Lightning_Shock`,
  'arcane hand': `${S}homebrew/arcane/arm/Hand_1_Push`,
  "bigby's hand": `${S}homebrew/arcane/arm/Hand_1_Push`,
};

type Kind = 'cone' | 'line' | 'burst' | 'aura' | 'square' | 'bolt' | 'on' | 'wall' | 'zone' | 'ring';
const kindOf = (a: Area | null | undefined): Kind => {
  if (!a) return 'burst';
  if (a.target === 'bolt') return 'bolt';
  if (a.target === 'on') return 'on';
  if (a.shape === 'cone') return 'cone';
  if (a.shape === 'wall') return 'wall';
  if (a.shape === 'line') return 'line';
  if (a.shape === 'emanation' || a.from === 'caster') return a.lasting ? 'aura' : 'ring';
  if (a.lasting) return 'zone';
  return a.shape === 'cube' ? 'square' : 'burst';
};

/** The file (of those offered or downloaded) at a place in the pack; of several lengths, the 30 ft one (stretched least, as a rule). */
function at(prefix: string, files: readonly EffectFile[]): EffectFile | null {
  const p = '/' + prefix.toLowerCase();
  const found = files.filter((f) => ('/' + f.path.toLowerCase()).includes(p));
  return found.find((f) => /_30ft_/i.test(f.path)) ?? found[0] ?? null;
}

/**
 * The kinds of damage it deals, in the order it rolls them ("8d6 Fire damage", "28 (8d6) fire damage", Pathfinder's
 * "4d6 electricity damage", "1d6 persistent bleed damage"): each as its element (`bleed` for bleeding).
 */
export function dealt(text: string): string[] {
  const out: string[] = [];
  // (not extra damage on a hit (Hunter's Mark), nor a mishap's (a teleport into a space that's taken), nor what an
  // area does only if something sets it alight (a web that burns))
  const plain = text.split(/(?<=[.!?])\s+/).filter((x) => !/\b(?:extra|additional)\b[^.]{0,60}\bdamage\b|\bmishaps?\b|\boccupied\b|\bwould arrive\b|\b(?:set on fire|catch(?:es)? fire|ignite[sd]?|burn(?:s|ed)? away)\b/i.test(x)).join(' ');
  text = plain;
  const re = /\b(?:\d+d\d+|\d+)\)?(?:\s*[+−-]\s*\d+)?(?:\s*\+\s*your [a-z ]{3,30}?modifier)?\s+(?:persistent\s+)?([a-z]+)\s+damage\b/gi;
  for (let m; (m = re.exec(text));) {
    const w = m[1].toLowerCase();
    const el = w === 'bleed' ? 'bleed' : KINDS[w];
    if (el && !out.includes(el)) out.push(el);
  }
  return out;
}

/** What a spell or ability does, by its words (any game's, any spell list's): BLFX's animation for it, and where it fits. */
const DOES: [(n: string, t: string, kind: Kind, hurts: string[]) => boolean, string][] = [
  // laughter, madness
  [(n, t) => /\blaugh|\bmadness\b|\binsanity\b/i.test(n) || /\bfalls? (?:prone )?(?:into fits of|laughing)\b|\buncontrollabl[ey] laugh/i.test(t), 'artwork/06-ability/madness/'],
  // a charm, a trance (charmed, fascinated, hypnotised)
  [(n, t, kind) => kind !== 'bolt' && (/\bhypno|\bmesmer|\bfascinat|\benthrall|\bcharm\b/i.test(n) || /\b(?:has|have|is|are|be|becomes?) (?:the )?(?:charmed|fascinated)\b|\b(?:charmed|fascinated) condition\b/i.test(t.split(/(?<=[.!?])\s+/).filter((x) => !/\b(?:isn['’]t|aren['’]t|can['’]?t|cannot|not|immun\w*|ends?|suppress\w*|advantage|protect\w*|free[sd]?)\b/i.test(x)).join(' '))), `${S}homebrew/hypnotic/Spiral_Hypnotic_Purple`],
  // pulled in, gravity, a void that swallows
  [(n, t, kind) => kind !== 'bolt' && kind !== 'line' && (/\bgravit|\bvortex\b|\bblack hole\b|\bsingularity\b|\bimplosion\b/i.test(n) || /\bpulled? (?:up to )?\d+ (?:feet|ft)\.? (?:toward|towards)\b|\bpulls? (?:each|every|the) [^.]{0,30}\btoward/i.test(t)), `${S}homebrew/air/Vortex_Hole`],
  // a fire whirlwind
  [(n, t, _k, hurts) => hurts[0] === 'fire' && /\bwhirl|\btornado|\bcyclone|\bfire ?storm|\bvortex\b/i.test(`${n} ${t.slice(0, 200)}`), `${S}homebrew/fire/Tornado_1_Fire`],
  // bleeding (Pathfinder's persistent bleed), blood
  [(n, _t, _k, hurts) => hurts.includes('bleed') || /\bblood|\bhemorrh|\bhaemorrh|\bexsanguin/i.test(n), `${S}homebrew/shock/Blood_1_Splatter`],
  // the ground: cracked, shaken, split; a pit
  [(n, t, kind) => kind !== 'bolt' && kind !== 'on' && (/\bpit\b|\bsinkhole\b|\bhole\b/i.test(n) || /\b(?:creates?|opens?) (?:a|an) [^.]{0,20}\b(?:pit|hole|sinkhole)\b/i.test(t)), `${S}homebrew/shock/Hole_1_Dust`],
  [(n, t, kind) => kind === 'line' && (/\bfissure|\bcrack|\brift\b|\bquake|\btremor|\bearth/i.test(n) || /\bthe ground (?:splits|cracks|tears)\b/i.test(t)), `${S}homebrew/shock/Crack_1_LINE`],
  [(n, t, kind) => kind !== 'bolt' && kind !== 'on' && (/\bquake|\btremor|\bfissure|\bshatter(?:ed)? (?:the )?ground|\bseism|\bground ?(?:slam|pound|crack)|\bstomp\b|\bearth ?(?:shake|ripple)/i.test(n) || /\bthe ground (?:shakes|trembles|heaves|ruptures|cracks|splits)\b|\bfissures? (?:opens?|open up)\b/i.test(t)), `${S}homebrew/shock/GroundCrack_1`],
  // pushed by a force (a hand, a shove of magic)
  [(n, t, kind, hurts) => (kind === 'on' || kind === 'bolt') && (/\bhand\b|\bshove|\brepuls|\bpush/i.test(n) || (/\bpushed? (?:up to )?\d+ (?:feet|ft)/i.test(t) && (!hurts.length || hurts[0] === 'force'))), `${S}homebrew/arcane/arm/Hand_1_Push`],
  // bound in chains
  [(n, t) => /\bchain(?:s|ed)?\b|\bshackle|\bmanacle/i.test(n) && /\brestrained\b|\bbound\b|\bimmobili[sz]ed\b|\bgrappled\b/i.test(t), 'artwork/02-equipment/chain/Chain_3_Round'],
  // wind, a gust (shot at one creature)
  [(n, t, kind) => kind === 'bolt' && /\bwind\b|\bgust\b|\bair\b|\bgale\b|\bzephyr\b/i.test(`${n} ${t.slice(0, 160)}`), `${S}homebrew/air/Dust_1_Burst`],
  // a magic arrow, dart or missile of force
  [(n, _t, kind, hurts) => kind === 'bolt' && hurts[0] === 'force' && /\barrow|\bmissile|\bdart|\bbolt|\bshard|\bspear/i.test(n), `${S}homebrew/arcane/arrow/Arrow_Arcane_Shot_Blue`],
  // a conjured blade of force, thought or light, swung at one creature
  [(n, _t, kind, hurts) => (kind === 'on' || kind === 'bolt') && /\bblade|\bsword|\bweapon|\bscythe|\bedge\b/i.test(n) && ['force', 'psychic', 'radiant'].includes(hurts[0] ?? ''), `${S}homebrew/arcane/sword/Mindflame_Incision`],
  // a burst of light (radiant, or a flash that blinds)
  [(n, t, kind, hurts) => (kind === 'burst' || kind === 'ring' || kind === 'on' || kind === 'square') && (hurts[0] === 'radiant' || ((/\bflash|\bflare|\bdazzl|\bblind|\bsun ?burst|\bstarburst/i.test(n) || /\bflash(?:es)? of (?:bright |brilliant |blinding )?light\b/i.test(t)) && /\bblinded\b/i.test(t))), 'artwork/08-misc/flare/Star_1_Flare'],
];

/** By what it's made of and its shape, for what DOES doesn't name (a creature's Fire Breath, a homebrew blast). */
const BY_ELEMENT: Partial<Record<string, Partial<Record<Kind, string>>>> = {
  // (burst, square: instant; zone: an area that lasts; aura: one round its caster that lasts; ring: one round its caster at once)
  fire: { burst: `${S}level3/fireaball/Fireball_1_CARTOON_EXPLOSION`, square: `${S}level3/fireaball/Fireball_1_CARTOON_EXPLOSION`, zone: `${S}homebrew/fire/GroundFlames_1`, ring: `${S}homebrew/fire/Shockwave_1_Fire`, aura: `${S}homebrew/fire/FlameShield_1`, cone: `${S}homebrew/fire/Breath_Weapon_1_Fire`, bolt: `${S}homebrew/fire/Pyrobast_1`, line: `${S}homebrew/fire/Beam_1_YELLOW`, wall: `${S}level4/wallOfFire/Firewall_1_CARTOON`, on: 'artwork/05-spell/homebrew/cast/Bubble_1_Fire_Explosion_Front' },
  lightning: { burst: `${S}homebrew/lightning/Radial_Lightning_Shock`, zone: `${S}homebrew/lightning/Radial_Lightning_Shock`, ring: `${S}homebrew/lightning/Radial_Lightning_Shock`, aura: `${S}homebrew/lightning/Radial_Lightning_Shock`, on: `${S}homebrew/lightning/Radial_Lightning_Shock` },
  thunder: { burst: `${S}homebrew/shock/Wave_1_Radial`, square: `${S}homebrew/shock/Wave_1_Radial`, ring: `${S}homebrew/shock/Wave_1_Radial`, aura: `${S}homebrew/shock/Wave_1_Radial`, on: `${S}homebrew/shock/Wave_1_Radial` },
  force: { burst: `${S}homebrew/impact/Explosion_2_Radial_PURPLE`, square: `${S}homebrew/impact/Explosion_2_Radial_PURPLE`, bolt: `${S}homebrew/arcane/arrow/Arrow_Arcane_Shot_Blue`, ring: `${S}homebrew/impact/Explosion_2_Radial_PURPLE`, on: `${S}homebrew/impact/Explosion_2_Radial_PURPLE` },
  psychic: { burst: `${S}homebrew/impact/Explosion_2_Radial_PURPLE`, ring: `${S}homebrew/impact/Explosion_2_Radial_PURPLE`, on: `${S}homebrew/impact/Explosion_2_Radial_PURPLE`, bolt: `${S}homebrew/hypnotic/Range_Intro_Beam_Hypnotic`, line: `${S}homebrew/hypnotic/Range_Intro_Beam_Hypnotic` },
  radiant: { bolt: `${S}homebrew/fire/Beam_1_YELLOW`, line: `${S}homebrew/fire/Beam_1_YELLOW`, burst: 'artwork/08-misc/flare/Star_1_Flare', ring: 'artwork/08-misc/flare/Star_1_Flare', on: 'artwork/08-misc/flare/Star_1_Flare' },
};
const HEAL = `${S}homebrew/heal/Heal_1`;

/** BLFX's animation for a spell or ability, if it has one that fits: by its name, else what it does and deals and its shape. */
export function blfxSpell(name: string, text: string | undefined, area: Area | null | undefined, files: readonly EffectFile[]): EffectFile | null {
  const n = name.toLowerCase().replace(/^.*?:\s*/, '').trim();
  const own = BY_NAME[n] ?? BY_NAME[n.replace(/^[a-z]+'s /, '')];
  if (own) { const f = at(own, files); if (f) return f; }
  const t = (text ?? '').replace(/\s+/g, ' ');
  const hurts = dealt(t);
  // healing (dice or a number of hit points back), dealing no damage
  if (!hurts.length && /\bregains?\b[^.]{0,60}?\b(?:\d+d\d+|\d+)\b[^.]{0,40}?\bhit points?\b|\bregains? (?:a number of )?hit points? equal to\b/i.test(t)) { const f = at(HEAL, files); if (f) return f; }
  // no area to show it on (a smite, a weapon made magic): only by its name
  if (!area) return null;
  const kind = kindOf(area);
  for (const [does, p] of DOES) if (does(name, t, kind, hurts)) { const f = at(p, files); if (f) return f; }
  // what it deals (the first kind it rolls), else what its name says it's made of ("Flame Blade")
  const els = hurts.length ? hurts : elementsOf(name, '');
  const first = els[0];
  const p = first ? BY_ELEMENT[first]?.[kind] : undefined;
  if (p) { const f = at(p, files); if (f) return f; }
  return null;
}

/** Weapons BLFX has an attack for: a swing or thrust, or a shot (an arrow, a thrown spear). */
const WEAPONS: [RegExp, { melee?: string; ranged?: string }][] = [
  [/\b(?:long|short)?bows?\b|\barrows?\b|\bcrossbow\b/, { ranged: 'artwork/01-weapon/arrow/Vortex_Arrow_1' }],
  [/\bspears?\b|\bjavelins?\b|\btrident\b|\bpike\b/, { melee: 'artwork/01-weapon/spear/Flintfang_Spear_ATTACK', ranged: 'artwork/01-weapon/spear/Flintfang_Spear_RANGE' }],
  [/\bflail\b|\bmorningstar\b/, { melee: 'artwork/01-weapon/flail/' }],
  [/\bgreataxe\b|\bbattleaxe\b|\baxe\b/, { melee: 'artwork/01-weapon/greataxe/' }],
  [/\bgreatclub\b|\bclub\b|\bmaul\b|\bwarhammer\b/, { melee: 'artwork/01-weapon/greatclub/' }],
  [/\bgreatsword\b|\blongsword\b/, { melee: 'artwork/01-weapon/greatsword/' }],
  [/\bhalberd\b|\bglaive\b/, { melee: 'artwork/01-weapon/halberd/' }],
  [/\brapier\b|\bshortsword\b|\bscimitar\b/, { melee: 'artwork/01-weapon/rapier/' }],
];
/** BLFX's animation for an attack (a sword, a bow), if it has one for that weapon. */
export function blfxAttack(name: string, text: string, ranged: boolean, files: readonly EffectFile[]): EffectFile | null {
  const lead = (/^[\s*_]*([^:]{1,60}?)[\s*_]*:/.exec(text)?.[1] ?? '').toLowerCase();
  for (const said of [lead, name.toLowerCase()]) {
    if (!said) continue;
    for (const [re, w] of WEAPONS) {
      if (!re.test(said)) continue;
      const p = ranged ? w.ranged : w.melee;
      if (p) { const f = at(p, files); if (f) return f; }
    }
  }
  return null;
}
