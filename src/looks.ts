// Combat+'s own drawn looks (a spell with no animation file): what it's made of (fire, frost, lightning…) drawn in
// its colours, and kept moving. Each look is three parts, none of them heavy for the canvas:
//   - its body: a soft, glowing picture of the area (made once at its size);
//   - its detail: three pictures of what it's made of (flames, frost, bolts…), each cut to the area's shape, faded
//     one into the next (and, round ones, turned slowly), so it never stands still nor repeats a jump;
//   - its motes: a few dozen small sprites (embers, snowflakes, sparks, puffs, bubbles…) that drift, rise and fade.
// Nothing here knows of pixi: the painter (pixi.ts) turns the pictures into sprites and moves the motes.

import { coneLocal, reachPoly, type Effect, type Point, type Strike } from './geometry';

export type Style = 'fire' | 'cold' | 'lightning' | 'thunder' | 'acid' | 'poison' | 'necrotic' | 'eldritch' | 'radiant' | 'force' | 'psychic' | 'mist' | 'dark' | 'water' | 'nature' | 'arcane'
  | 'healing' | 'ward' | 'illusion' | 'portal' | 'web' | 'wind' | 'earth' | 'swarm' | 'prismatic' | 'time';
export const STYLES: readonly Style[] = ['fire', 'cold', 'lightning', 'thunder', 'acid', 'poison', 'necrotic', 'eldritch', 'radiant', 'force', 'psychic', 'mist', 'dark', 'water', 'nature', 'arcane',
  'healing', 'ward', 'illusion', 'portal', 'web', 'wind', 'earth', 'swarm', 'prismatic', 'time'];

/** Looks that hide what's in them (clouds, darkness, a swarm): drawn solid. Every other lasting look lets the floor show. */
export const OBSCURES: ReadonlySet<Style> = new Set<Style>(['mist', 'poison', 'dark', 'swarm']);

/**
 * Every spell of the System Reference Document 5.2.1 (D&D 2024), by what its drawn look is made of. Spells by any
 * other name are read by their damage, their Atlas look, their name and their colour (styleOf).
 */
const G = (style: Style, names: string): Array<[string, Style]> => names.split('|').map((n) => [n.trim().toLowerCase(), style]);
const SPELLS = new Map<string, Style>([
  ...G('fire', 'Burning Hands|Delayed Blast Fireball|Fire Bolt|Fire Shield|Fire Storm|Fireball|Flame Blade|Flame Strike|Flaming Sphere|Heat Metal|Hellish Rebuke|Incendiary Cloud|Meteor Swarm|Produce Flame|Scorching Ray|Searing Smite|Wall of Fire|Continual Flame|Dragon\'s Breath|Summon Dragon|Conjure Minor Elementals'),
  ...G('cold', 'Cone of Cold|Freezing Sphere|Ice Knife|Ice Storm|Ray of Frost|Sleet Storm|Wall of Ice|Simulacrum'),
  ...G('lightning', 'Call Lightning|Chain Lightning|Lightning Bolt|Shocking Grasp|Storm of Vengeance'),
  ...G('thunder', 'Shatter|Thunderwave'),
  ...G('wind', 'Gust of Wind|Wind Wall|Wind Walk|Control Weather|Feather Fall|Levitate|Fly|Reverse Gravity'),
  ...G('acid', 'Acid Arrow|Acid Splash|Vitriolic Sphere|Grease'),
  ...G('poison', 'Cloudkill|Poison Spray|Ray of Sickness|Contagion|Stinking Cloud'),
  ...G('mist', 'Fog Cloud|Gaseous Form|Sleep|Misty Step'),
  ...G('eldritch', 'Hunger of Hadar|Arms of Hadar|Black Tentacles|Evard\'s Black Tentacles|Shadow of Moil'),
  ...G('dark', 'Darkness|Blindness-Deafness|Blindness/Deafness|Darkvision'),
  ...G('necrotic', 'Blight|Circle of Death|Finger of Death|Harm|Inflict Wounds|Vampiric Touch|Chill Touch|Bestow Curse|Hex|Symbol|Animate Dead|Create Undead|Magic Jar|Speak with Dead|Eyebite|False Life|Ray of Enfeeblement'),
  ...G('radiant', 'Spirit Guardians|Sunbeam|Sunburst|Moonbeam|Guiding Bolt|Sacred Flame|Divine Smite|Shining Smite|Starry Wisp|Daylight|Light|Dancing Lights|Guardian of Faith|Conjure Celestial|Holy Aura|Bless|Divine Favor|Divine Word|Hallow|Forbiddance|Dispel Evil and Good|Protection from Evil and Good|Beacon of Hope|True Strike|Find Steed|Faerie Fire|Detect Evil and Good'),
  ...G('healing', 'Cure Wounds|Healing Word|Mass Cure Wounds|Mass Healing Word|Mass Heal|Heal|Prayer of Healing|Power Word Heal|Regenerate|Aura of Life|Lesser Restoration|Greater Restoration|Raise Dead|Resurrection|Revivify|Reincarnate|True Resurrection|Spare the Dying|Aid|Heroes\' Feast|Goodberry|Purify Food and Drink|Create Food and Water|Protection from Poison|Clone|Gentle Repose'),
  ...G('ward', 'Alarm|Antilife Shell|Antimagic Field|Arcane Lock|Counterspell|Contingency|Death Ward|Dispel Magic|Freedom of Movement|Glyph of Warding|Globe of Invulnerability|Guards and Wards|Imprisonment|Magic Circle|Mage Armor|Mind Blank|Nondetection|Pass without Trace|Planar Binding|Private Sanctum|Protection from Energy|Resistance|Sanctuary|Shield|Shield of Faith|Warding Bond|Remove Curse|Silence|Detect Poison and Disease|Sequester|Arcane Lock'),
  ...G('force', 'Arcane Hand|Arcane Sword|Blade Barrier|Eldritch Blast|Magic Missile|Disintegrate|Wall of Force|Forcecage|Tiny Hut|Resilient Sphere|Faithful Hound|Spiritual Weapon|Telekinesis|Floating Disk|Mage Hand|Unseen Servant'),
  ...G('psychic', 'Animal Friendship|Antipathy-Sympathy|Antipathy/Sympathy|Bane|Befuddlement|Calm Emotions|Charm Monster|Charm Person|Command|Compulsion|Confusion|Dissonant Whispers|Dominate Beast|Dominate Monster|Dominate Person|Enthrall|Geas|Glibness|Heroism|Hideous Laughter|Hold Monster|Hold Person|Irresistible Dance|Mass Suggestion|Mind Spike|Modify Memory|Power Word Kill|Power Word Stun|Suggestion|Vicious Mockery|Zone of Truth|Fear|Phantasmal Killer|Weird|Dream|Contact Other Plane|Detect Thoughts|Telepathic Bond|Feeblemind'),
  ...G('illusion', 'Blur|Creation|Disguise Self|Greater Invisibility|Hallucinatory Terrain|Illusory Script|Invisibility|Magic Mouth|Major Image|Minor Illusion|Mirage Arcane|Mirror Image|Mislead|Phantasmal Force|Phantom Steed|Programmed Illusion|Project Image|Seeming|Silent Image|Arcanist\'s Magic Aura'),
  ...G('prismatic', 'Prismatic Spray|Prismatic Wall|Color Spray|Colour Spray|Hypnotic Pattern|Chromatic Orb|Sorcerous Burst'),
  ...G('arcane', 'Arcane Eye|Augury|Clairvoyance|Commune|Comprehend Languages|Detect Magic|Divination|Find Traps|Find the Path|Foresight|Guidance|Hunter\'s Mark|Identify|Legend Lore|Locate Creature|Locate Object|Scrying|See Invisibility|Sending|Tongues|True Seeing|Prestidigitation|Elementalism|Wish|Fabricate|Knock|Mending|Message|Magic Weapon|Thaumaturgy|Alter Self|Polymorph|True Polymorph|Shapechange|Enhance Ability|Enlarge-Reduce|Enlarge/Reduce|Spider Climb|Jump|Animate Objects|Conjure Elemental|Shillelagh'),
  ...G('time', 'Haste|Slow|Time Stop|Longstrider|Expeditious Retreat|Blink'),
  ...G('portal', 'Dimension Door|Teleport|Teleportation Circle|Gate|Plane Shift|Word of Recall|Etherealness|Maze|Demiplane|Magnificent Mansion|Rope Trick|Secret Chest|Instant Summons|Banishment|Planar Ally|Conjure Fey|Find Familiar|Astral Projection'),
  ...G('nature', 'Barkskin|Entangle|Plant Growth|Speak with Plants|Spike Growth|Wall of Thorns|Locate Animals or Plants|Commune with Nature|Druidcraft|Awaken|Animal Shapes|Animal Messenger|Speak with Animals|Transport via Plants|Tree Stride|Conjure Animals|Conjure Woodland Beings|Ensnaring Strike'),
  ...G('earth', 'Earthquake|Move Earth|Stone Shape|Stoneskin|Wall of Stone|Meld into Stone|Flesh to Stone|Passwall'),
  ...G('water', 'Control Water|Create or Destroy Water|Tsunami|Water Breathing|Water Walk'),
  ...G('web', 'Web'),
  ...G('swarm', 'Insect Plague|Giant Insect'),
]);
/** What an SRD spell's look is made of (none for a spell it doesn't have). */
export function spellStyle(name: string | undefined): Style | undefined {
  const n = String(name ?? '').trim().toLowerCase().replace(/[’`]/g, "'");
  return SPELLS.get(n) ?? SPELLS.get(n.replace(/\s*\(.*\)\s*$/, ''));
}
/** A look's own colours (its heart, its light) and motion, for a spell of it that has none of its own. */
export const STYLE_COLOURS: Record<Style, { colour: string; colour2: string; motion: string }> = {
  fire: { colour: '#ff6a1a', colour2: '#ffd04a', motion: 'flicker' }, cold: { colour: '#8ad1f8', colour2: '#eaf8ff', motion: 'shimmer' },
  lightning: { colour: '#3a8bff', colour2: '#e0f0ff', motion: 'flicker' }, thunder: { colour: '#6c7bff', colour2: '#d0d5ff', motion: 'pulse' },
  acid: { colour: '#7fd32a', colour2: '#e0ff8a', motion: 'breathe' }, poison: { colour: '#4caf50', colour2: '#b5e07a', motion: 'breathe' },
  necrotic: { colour: '#7ad85a', colour2: '#0c1a0c', motion: 'breathe' }, eldritch: { colour: '#6b3fa0', colour2: '#1e1230', motion: 'breathe' }, radiant: { colour: '#ffd54a', colour2: '#fff6c8', motion: 'shimmer' },
  force: { colour: '#9a7bff', colour2: '#e6deff', motion: 'pulse' }, psychic: { colour: '#e055c8', colour2: '#ffc4f2', motion: 'pulse' },
  mist: { colour: '#c9d1d8', colour2: '#eef2f5', motion: 'breathe' }, dark: { colour: '#2a1640', colour2: '#050208', motion: 'breathe' },
  water: { colour: '#2f86d6', colour2: '#bfe6ff', motion: 'breathe' }, nature: { colour: '#4caf3a', colour2: '#c8f08a', motion: 'breathe' },
  arcane: { colour: '#9a5cff', colour2: '#efe0ff', motion: 'shimmer' }, healing: { colour: '#5fd35f', colour2: '#f4ffd0', motion: 'breathe' },
  ward: { colour: '#e8b83a', colour2: '#fff4d0', motion: 'shimmer' }, illusion: { colour: '#b388ff', colour2: '#ffe9fb', motion: 'shimmer' },
  portal: { colour: '#7a3cff', colour2: '#e8dcff', motion: 'pulse' }, web: { colour: '#d9d9d2', colour2: '#ffffff', motion: '' },
  wind: { colour: '#cfe3ee', colour2: '#ffffff', motion: '' }, earth: { colour: '#8a6a45', colour2: '#d8c3a0', motion: '' },
  swarm: { colour: '#3a3420', colour2: '#8a7a40', motion: '' }, prismatic: { colour: '#ff5fa2', colour2: '#7fe0ff', motion: 'shimmer' },
  time: { colour: '#3fc1c9', colour2: '#f3e3a1', motion: 'pulse' },
};

const LOOKS: Record<string, Style> = { fire: 'fire', frost: 'cold', lightning: 'lightning', mist: 'mist', radiance: 'radiant', shadow: 'dark' };
const DAMAGE: Record<string, Style> = {
  fire: 'fire', cold: 'cold', lightning: 'lightning', electricity: 'lightning', thunder: 'thunder', sonic: 'thunder', acid: 'acid', poison: 'poison',
  necrotic: 'necrotic', negative: 'necrotic', radiant: 'radiant', positive: 'radiant', force: 'force', psychic: 'psychic', mental: 'psychic',
};
const NAMES: Array<[RegExp, Style]> = [
  [/\b(pyrotechnic|fireworks?)/i, 'fire'],
  [/\b(sand|dust ?storm|quicksand)\b/i, 'earth'],
  [/\b(snakes?|serpents?|vines?|thorns?|brambles?)\b/i, 'nature'],
  [/\b(heal|cure|restor|revive|resurrect|regenerat|vitality|mend wounds)/i, 'healing'],
  [/\b(web|webs|silk)\b/i, 'web'],
  [/\b(swarm|insect|locust|bees|wasps|flies)\b/i, 'swarm'],
  [/\b(prismatic|rainbow|chromatic|colou?r spray|hypnotic)/i, 'prismatic'],
  [/\b(teleport|portal|gate|blink|planar|plane shift|dimension|summon|conjure|call(?:ing)? forth)/i, 'portal'],
  [/\b(ward|warding|protect|sanctuary|shield of|abjur|glyph|antimagic|counterspell|dispel|invulnerab)/i, 'ward'],
  [/\b(illusion|illusory|image|invisib|mirage|phantom|blur|disguise)/i, 'illusion'],
  [/\b(earth|stone|rock|quake|tremor|boulder|mud|iron)\b|petrif/i, 'earth'],
  // (a creature's rush: a pounce, a leap, a charge, a swoop)
  [/\b(wind|gust|gale|whirlwind|tornado|cyclone|levitat|gravity|zephyr|pounce|leap|charg|swoop|dash|prowl|rampage|onslaught|lunge|soar|flight)/i, 'wind'],
  [/\b(haste|slow|slowing|time|temporal|stasis|years)\b/i, 'time'],
  [/\b(darkness|shadow|gloom|night|blackness|void|tentacles?)\b/i, 'dark'],
  [/\b(fog|mist|misty|cloud|smoke|vapou?r|steam|obscur|haze|dust|sand|stinking)\b/i, 'mist'],
  [/\b(fire|flame|flaming|burning|blaze|inferno|scorch|ember|magma|lava|heat|sun ?burst|meteor|fireball|immolat)/i, 'fire'],
  [/\b(cold|frost|ice|icy|snow|sleet|freez|frozen|rime|blizzard|hail)/i, 'cold'],
  [/\b(lightning|thunderbolt|shock|storm|call lightning|spark|electric)/i, 'lightning'],
  [/\b(thunder|thunderwave|shatter|boom|sonic|wave|gust|wind|whirlwind|tornado|cyclone|repuls|cacophon)/i, 'thunder'],
  [/\b(acid|corrosive|caustic|melf|swallow|digest|rust|destroy metal|antennae)/i, 'acid'],
  [/\b(poison|venom|toxic|cloudkill|stench|miasma|blight|rot)\b/i, 'poison'],
  [/\b(hadar|tentacle|eldritch horror|far realm)/i, 'eldritch'],
  [/\b(necro|death|blight|wither|grave|harm|vampir|chill touch|spirit|soul|bone|weaken|consume life|life drain)/i, 'necrotic'],
  [/\b(radian|holy|divine|sacred|bless|guardian|dawn|daylight|light|sun|moonbeam|healing|cure|aura of|blinding|illuminat|heart sight)/i, 'radiant'],
  [/\b(force|wall of force|forcecage|tiny hut|shield|mage armou?r|magic missile)/i, 'force'],
  [/\b(psychic|mind|psionic|dissonant|confusion|fear|phantasm|charm|dominate|synaptic|gaze|possess|luring|lure|song|moan|roar)/i, 'psychic'],
  [/\b(water|tidal|wave|tsunami|flood|rain|whirlpool|maelstrom|watery|whelm|engulf|drown|submerg)/i, 'water'],
  [/\b(plant|entangle|spike growth|thorn|vine|grasping|web|wood|tree|druid|briar|insect|swarm|moss|earth|stone|mud|quake|erupting)/i, 'nature'],
];

/** Combat+'s own colours for a spell with nothing else to go by (its school, its healing, what an ability does): their looks. */
const BY_COLOUR: Record<string, Style> = {
  '#4fa3ff': 'ward', '#ffb347': 'portal', '#9fd8ff': 'arcane', '#ff7fd0': 'psychic', '#ff8a2a': 'force', '#b388ff': 'illusion',
  '#6b3fa0': 'necrotic', '#c9a227': 'arcane', '#5fd35f': 'healing', '#c9b8ff': 'mist', '#9e9e8e': 'earth', '#ffcf6b': 'radiant',
  '#3a2a5c': 'dark', '#6f8f2e': 'poison', '#5b2a6e': 'psychic', '#3fc1c9': 'time', '#cfe3ee': 'wind', '#4f8a2b': 'nature',
  '#8fa3b8': 'ward', '#c2a26b': 'earth', '#b5652b': 'earth', '#a3151b': 'necrotic',
};

/** What a drawn effect is made of: its Atlas look, else its damage, else its name, else its colour. */
export function styleOf(e: Pick<Effect, 'look' | 'roll' | 'name' | 'colour' | 'colour2'> & { drawn?: Effect['drawn'] }): Style {
  // (what it's made of, chosen in its cast window)
  if (e.drawn?.kind) return e.drawn.kind;
  const srd = spellStyle(e.name); if (srd) return srd;
  for (const d of e.roll?.damage ?? []) { const s = DAMAGE[String(d.type ?? '').toLowerCase()]; if (s) return s; }
  const l = e.look && LOOKS[e.look]; if (l) return l;
  for (const [re, s] of NAMES) if (re.test(e.name ?? '')) return s;
  // the colours Combat+ gives a spell by its school or what it does (elements.ts), each to its look
  const own = BY_COLOUR[String(e.colour ?? '').trim().toLowerCase()]; if (own) return own;
  // only weapon damage (a Trample, a Constrict, a Fling): a blow's dust and debris, not a guess from its colour (one with a colour
  // of its own, from its school or what it does, keeps that)
  const types = (e.roll?.damage ?? []).map((d) => String(d.type ?? '').toLowerCase()).filter(Boolean);
  if (types.length && types.every((t) => t === 'bludgeoning' || t === 'piercing' || t === 'slashing')) return 'earth';
  const [h, sat, lum] = hsl(e.colour);
  if (lum < 0.18) return 'dark';
  if (sat < 0.18) return 'mist';
  if (h < 0.07 || h > 0.95) return 'fire';
  if (h < 0.14) return 'fire';
  if (h < 0.2) return 'radiant';
  if (h < 0.42) return 'acid';
  if (h < 0.56) return 'cold';
  if (h < 0.7) return 'lightning';
  if (h < 0.82) return 'force';
  return 'psychic';
}

// ---- colour ----

type RGB = [number, number, number];
function rgbOf(hex: string | undefined): RGB {
  let h = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec((hex ?? '').trim())?.[1] ?? 'ff8a2a';
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hsl(hex: string | undefined): [number, number, number] {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255) as RGB;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, Math.min(1, a))})`;
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0];
/** A bright colour at `h` round the colour wheel (0–1): the rainbow prismatic and illusion looks are drawn in. */
function hue(h: number, light = 0.62): RGB {
  const f = (n: number): number => { const k = (n + h * 12) % 12; return light - 0.5 * Math.min(light, 1 - light) * 2 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
/** A colour as pixi tints take it (0xrrggbb). */
export const tintOf = (c: RGB): number => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);

/** The colours a look is drawn in: its heart, its edge, a hot (or pale) highlight and a deep shade. */
export interface Palette { core: RGB; edge: RGB; hot: RGB; deep: RGB }
export function paletteOf(e: Pick<Effect, 'colour' | 'colour2'>, style: Style): Palette {
  const core = rgbOf(e.colour), edge = rgbOf(e.colour2 ?? e.colour);
  const dark = style === 'dark' || style === 'necrotic' || style === 'eldritch';
  return { core, edge, hot: dark ? mix(edge, WHITE, 0.25) : mix(mix(core, edge, 0.5), WHITE, 0.65), deep: mix(core, BLACK, dark ? 0.85 : 0.55) };
}

// ---- randomness (the same effect draws the same way each time) ----

export type Rng = () => number;
export function rngOf(seed: number): Rng {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const seedOf = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---- the area's shape ----

/** An area's shape, in its own box (its middle at 0,0; a cone's point and a line's start on the left, at -w/2). */
export interface Geo {
  kind: 'round' | 'box' | 'cone' | 'line' | 'wall';
  w: number; h: number;
  /** Room round it for its glow (each side). */
  pad: number;
  /** The shape's path (a wall's: its line, to stroke `thick` wide). */
  path(g: CanvasRenderingContext2D): void;
  /** A wall's thickness. */
  thick?: number;
  /** A point inside it. */
  spawn(r: Rng): Point;
  /** Which way is "out" from a point: from the middle, from a cone's point, along a line, across a wall. */
  out(p: Point, r?: Rng): Point;
  /** How far across it is (its radius, half its length). */
  reach: number;
  /** A wall's line, its corners round its middle (a closed one ends where it began); and whether it's closed. */
  line?: Point[];
  closed?: boolean;
}

const norm = (x: number, y: number): Point => { const d = Math.hypot(x, y) || 1; return { x: x / d, y: y / d }; };

/**
 * How a plain weapon attack is drawn, by its name ("Longsword", "Claw", "Longbow"): bows and crossbows shoot, claws
 * and bites tear, blunt weapons smash, points thrust, blades swing; a weapon that can be thrown is thrown when the
 * target is out of reach.
 */
export function strikeOf(name: string, ranged: boolean): Strike {
  const n = name.toLowerCase();
  if (/\b(?:crossbows?|bolts?|hand crossbow|heavy crossbow|light crossbow|arbalest)\b/.test(n)) return 'bolt';
  if (/\b(?:sling|bullets?|musket|pistol|rifle|guns?|firearm|blunderbuss|shot|pellet)\b/.test(n)) return 'bullet';
  if (/\b(?:bows?|longbow|shortbow|arrows?|blowgun|needle)\b/.test(n)) return 'arrow';
  if (/\b(?:claws?|talons?|rake|rend)\b/.test(n)) return 'claw';
  if (/\b(?:bite|jaws?|fangs?|beak|maw)\b/.test(n)) return 'bite';
  if (ranged && /\b(?:javelin|dagger|dart|spear|handaxe|hand axe|light hammer|trident|throw|thrown|rock|boulder|stone|net)\b/.test(n)) return 'thrown';
  if (/\b(?:club|greatclub|mace|hammer|maul|flail|morningstar|quarterstaff|staff|slam|fist|unarmed|punch|kick|tail|hoof|hooves|stomp|tentacle|bludgeon|rock|boulder)\b/.test(n)) return 'smash';
  if (/\b(?:rapier|spear|pike|lance|trident|sting|stinger|gore|horns?|tusks?|dagger|shortsword|short sword|javelin|proboscis)\b/.test(n)) return 'thrust';
  return ranged ? 'arrow' : 'slash';
}

/** The shape of a round, cube, cone or line area, w × h. */
export function geoOf(e: Pick<Effect, 'shape'> & Partial<Pick<Effect, 'angle' | 'coneRound' | 'tilt' | 'rise' | 'size' | 'bolt' | 'square' | 'reach'>>, w: number, h: number, outline?: readonly Point[] | null): Geo {
  const pad = Math.max(w, h) * 0.08;
  // (a square emanation is drawn as a square: see the end)
  // (along the grid: a diamond or an octagon, as a box in that outline)
  // (or the squares or hexes it covers: their outline, as given, its edge drawn along them)
  const along = (e.shape === 'radius' || e.shape === 'emanation') && (e.reach === 'cells' || e.reach === 'hexes') && outline && outline.length > 2;
  if ((e.shape === 'radius' || e.shape === 'emanation') && (e.reach === 'diamond' || e.reach === 'octagon' || along)) {
    const poly = along ? [...outline] : reachPoly(e.reach as 'diamond' | 'octagon', Math.min(w, h) / 2);
    const inside = (p: Point): boolean => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-12) + a.x) c = !c; } return c; };
    return {
      kind: 'box', w, h, pad, reach: Math.max(w, h) / 2,
      path: (g) => { g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); },
      spawn: (rng) => { for (let k = 0; k < 24; k++) { const p = { x: (rng() - 0.5) * w * 0.95, y: (rng() - 0.5) * h * 0.95 }; if (inside(p)) return p; } return { x: 0, y: 0 }; },
      out: (p, rng) => (Math.hypot(p.x, p.y) < 1 && rng ? norm(rng() - 0.5, rng() - 0.5) : norm(p.x, p.y)),
    };
  }
  // (squares inside its circle: a box, kept to those squares where it's drawn)
  if ((e.shape === 'radius' || e.shape === 'emanation') && !e.square && e.reach !== 'cells' && e.reach !== 'hexes') {
    const r = Math.min(w, h) / 2;
    return {
      kind: 'round', w, h, pad, reach: r,
      path: (g) => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); },
      spawn: (rng) => { const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r * 0.95; return { x: Math.cos(a) * d, y: Math.sin(a) * d }; },
      out: (p, rng) => (Math.hypot(p.x, p.y) < r * 0.05 && rng ? norm(rng() - 0.5, rng() - 0.5) : norm(p.x, p.y)),
    };
  }
  if (e.shape === 'cone') {
    const poly = coneLocal(e, w, h);
    const inside = (p: Point): boolean => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
    return {
      kind: 'cone', w, h, pad, reach: w / 2,
      path: (g) => { g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); },
      spawn: (rng) => { for (let k = 0; k < 24; k++) { const p = { x: -w / 2 + Math.sqrt(rng()) * w, y: (rng() - 0.5) * h }; if (inside(p)) return p; } return { x: 0, y: 0 }; },
      out: (p) => norm(p.x + w / 2, p.y),
    };
  }
  if (e.shape === 'line') {
    return {
      // (a bolt: room round it for its burst where it hits)
      kind: 'line', w, h, pad: e.bolt ? Math.max(h * 1.4, Math.min(w, h * 4) * 0.08) : Math.max(h * 0.6, Math.min(w, h * 4) * 0.08), reach: w / 2,
      path: (g) => { g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, Math.min(h / 2, w * 0.02)); },
      spawn: (rng) => ({ x: (rng() - 0.5) * w * 0.98, y: (rng() - 0.5) * h * 0.85 }),
      out: () => ({ x: 1, y: 0 }),
    };
  }
  return {
    kind: 'box', w, h, pad, reach: Math.max(w, h) / 2,
    path: (g) => { g.beginPath(); g.rect(-w / 2, -h / 2, w, h); },
    spawn: (rng) => ({ x: (rng() - 0.5) * w * 0.95, y: (rng() - 0.5) * h * 0.95 }),
    out: (p, rng) => (Math.hypot(p.x, p.y) < 1 && rng ? norm(rng() - 0.5, rng() - 0.5) : norm(p.x, p.y)),
  };
}

/** A wall's shape: its corners (world), `thick` wide; its box's middle, as `cx`, `cy`. */
export function wallGeo(pts: Point[], thick: number, closed: boolean): Geo & { cx: number; cy: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const ps = pts.map((p) => ({ x: p.x - cx, y: p.y - cy }));
  if (closed && ps.length > 2) ps.push(ps[0]);
  const segs: Array<{ a: Point; b: Point; len: number }> = [];
  for (let i = 1; i < ps.length; i++) { const a = ps[i - 1], b = ps[i]; const len = Math.hypot(b.x - a.x, b.y - a.y); if (len > 0) segs.push({ a, b, len }); }
  const total = segs.reduce((t, s) => t + s.len, 0) || 1;
  const at = (rng: Rng): { p: Point; n: Point } => {
    let d = rng() * total;
    for (const s of segs) { if (d <= s.len) { const t = d / s.len; const n = norm(-(s.b.y - s.a.y), s.b.x - s.a.x); return { p: { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }, n }; } d -= s.len; }
    return { p: ps[0] ?? { x: 0, y: 0 }, n: { x: 0, y: -1 } };
  };
  const w = Math.max(1, x1 - x0) + thick * 2, h = Math.max(1, y1 - y0) + thick * 2;
  return {
    kind: 'wall', w, h, pad: thick * 2.5, thick, reach: total / 2, cx, cy, line: ps, closed,
    path: (g) => { g.beginPath(); ps.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); },
    spawn: (rng) => { const { p, n } = at(rng); const off = (rng() - 0.5) * thick * 0.8; return { x: p.x + n.x * off, y: p.y + n.y * off }; },
    out: (p, rng) => {
      // across the nearest stretch, to whichever side the point lies (either, on the line)
      let best = Infinity, n: Point = { x: 0, y: -1 }, side = 0;
      for (const s of segs) {
        const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, t = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / (s.len * s.len)));
        const qx = s.a.x + dx * t, qy = s.a.y + dy * t, d = Math.hypot(p.x - qx, p.y - qy);
        if (d < best) { best = d; n = norm(-dy, dx); side = (p.x - qx) * n.x + (p.y - qy) * n.y; }
      }
      const flip = Math.abs(side) < 1e-6 ? (rng ?? Math.random)() < 0.5 : side < 0;
      return flip ? { x: -n.x, y: -n.y } : n;
    },
  };
}

// ---- pictures ----

const canvasOf = (w: number, h: number): HTMLCanvasElement => { const c = createEl('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c; };
/** A picture of an area: its scale (pixels a world unit) and a context with 0,0 at its middle. */
function sheet(geo: Geo, most: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D | null; k: number } {
  const W = geo.w + geo.pad * 2, H = geo.h + geo.pad * 2;
  const k = Math.min(1, most / Math.max(W, H, 1));
  const c = canvasOf(W * k, H * k);
  const g = c.getContext('2d');
  if (g) { g.translate(c.width / 2, c.height / 2); g.scale(k, k); }
  return { c, g, k };
}
/** Cuts what's drawn to the area's shape, its edge soft. */
function cut(g: CanvasRenderingContext2D, geo: Geo, k: number, soft: number): void {
  g.save();
  g.globalCompositeOperation = 'destination-in';
  g.filter = `blur(${Math.max(0.5, soft * k)}px)`;
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  geo.path(g);
  if (geo.kind === 'wall') { g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = geo.thick ?? 1; g.stroke(); } else g.fill();
  g.restore();
}

/** A soft round blob of colour. */
function blob(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number, inner = 0): void {
  const rg = g.createRadialGradient(x, y, r * inner, x, y, r);
  rg.addColorStop(0, css(c, a)); rg.addColorStop(1, css(c, 0));
  g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
/** A soft tongue (flame, wisp): `len` long along `dir`, `wid` wide. */
function tongue(g: CanvasRenderingContext2D, p: Point, dir: Point, len: number, wid: number, c: RGB, a: number): void {
  g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(dir.y, dir.x)); g.scale(len, wid);
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  rg.addColorStop(0, css(c, a)); rg.addColorStop(0.5, css(c, a * 0.45)); rg.addColorStop(1, css(c, 0));
  g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
}
/** A jagged bolt from a to b. */
function bolt(g: CanvasRenderingContext2D, a: Point, b: Point, rng: Rng, rough: number): Point[] {
  let pts = [a, b];
  for (let pass = 0; pass < 6; pass++) {
    const next: Point[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], d = Math.hypot(q.x - p.x, q.y - p.y);
      const n = norm(-(q.y - p.y), q.x - p.x), off = (rng() - 0.5) * d * rough;
      next.push({ x: (p.x + q.x) / 2 + n.x * off, y: (p.y + q.y) / 2 + n.y * off }, q);
    }
    pts = next;
  }
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  return pts;
}

/**
 * The area's body: a soft, glowing fill in its colours (made once at its size). Dark looks are deep, not lit: a
 * shadow pools in their middle.
 */
export function bodyCanvas(geo: Geo, style: Style, pal: Palette, see = 1): HTMLCanvasElement {
  const { c, g, k } = sheet(geo, 1024);
  if (!g) return c;
  const R = geo.reach, dark = style === 'dark';
  // how solid it is: clouds hide what's in them, auras and wards let the floor show through
  const strong = (dark ? 0.92 : OBSCURES.has(style) ? 0.5 : style === 'fire' || style === 'acid' || style === 'cold' || style === 'earth' ? 0.34 : 0.24) * see;
  // the glow round it
  if (!dark) {
    g.save(); g.shadowColor = css(pal.edge, 0.9); g.shadowBlur = Math.max(4, Math.max(geo.w, geo.h) * 0.05) * k;
    g.fillStyle = css(pal.edge, 0.22 * see); g.strokeStyle = css(pal.edge, 0.22 * see);
    geo.path(g); if (geo.kind === 'wall') { g.lineWidth = (geo.thick ?? 1) * 0.9; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); } else g.fill();
    g.restore();
  }
  // its fill: deeper or brighter at the heart (a cone's at its point, a line's along its middle)
  const cx = geo.kind === 'cone' ? -geo.w / 2 : 0;
  const rg = geo.kind === 'line' ? g.createLinearGradient(0, -geo.h / 2, 0, geo.h / 2) : g.createRadialGradient(cx, 0, 0, cx, 0, geo.kind === 'cone' ? geo.w : geo.kind === 'wall' ? Math.max(geo.w, geo.h) / 2 : R);
  if (geo.kind === 'line') { rg.addColorStop(0, css(pal.edge, strong * 0.8)); rg.addColorStop(0.5, css(dark ? pal.deep : pal.core, strong * 1.4)); rg.addColorStop(1, css(pal.edge, strong * 0.8)); }
  else if (dark) { rg.addColorStop(0, css(BLACK, 0.97)); rg.addColorStop(0.6, css(pal.deep, 0.93)); rg.addColorStop(1, css(pal.core, 0.75)); }
  else { rg.addColorStop(0, css(pal.core, strong * 1.25)); rg.addColorStop(0.6, css(pal.core, strong)); rg.addColorStop(0.92, css(pal.edge, strong * 1.25)); rg.addColorStop(1, css(pal.edge, strong * 1.6)); }
  g.fillStyle = rg; g.strokeStyle = rg;
  geo.path(g);
  if (geo.kind === 'wall') { g.lineWidth = geo.thick ?? 1; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); } else g.fill();
  // a bright rim (not on dark, mist or poison: they have no edge)
  if (!dark && !OBSCURES.has(style) && geo.kind !== 'wall') {
    g.save(); geo.path(g); g.clip();
    g.shadowColor = css(pal.hot, 1); g.shadowBlur = Math.max(3, R * 0.06) * k;
    g.strokeStyle = css(mix(pal.edge, WHITE, 0.3), 0.55); g.lineWidth = Math.max(1.5 / k, R * 0.025);
    geo.path(g); g.stroke(); g.restore();
  }
  cut(g, geo, k, dark ? R * 0.08 : R * 0.02);
  if (!dark) {
    // the glow again, outside the cut (it was cut away with the rest)
    const glow = canvasOf(c.width, c.height); const gg = glow.getContext('2d');
    if (gg) {
      gg.translate(c.width / 2, c.height / 2); gg.scale(k, k);
      gg.filter = `blur(${Math.max(2, Math.max(geo.w, geo.h) * 0.035 * k)}px)`;
      gg.fillStyle = css(pal.edge, 0.4); gg.strokeStyle = css(pal.edge, 0.4); geo.path(gg);
      // (see-through: a glow round its edge only, not a wash over all of it)
      if (geo.kind === 'wall') { gg.lineWidth = (geo.thick ?? 1) * 1.6; gg.lineCap = 'round'; gg.lineJoin = 'round'; gg.stroke(); }
      else if (see < 1) { gg.lineWidth = Math.max(geo.w, geo.h) * 0.04; gg.strokeStyle = css(pal.edge, 0.45); gg.stroke(); }
      else gg.fill();
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.drawImage(glow, 0, 0); g.restore();
    }
  }
  return c;
}

/** How a look's detail moves: how long one fade from picture to picture takes (s); a round one's turn (radians a second); lightning flickers. */
export interface DetailMotion { fade: number; turn: number; flicker?: boolean; add: boolean }
export const DETAIL: Record<Style, DetailMotion> = {
  fire: { fade: 0.9, turn: 0.18, add: true }, cold: { fade: 3.2, turn: 0.03, add: true }, lightning: { fade: 0.12, turn: 0, flicker: true, add: true },
  thunder: { fade: 1.6, turn: 0.05, add: true }, acid: { fade: 2.2, turn: 0.08, add: true }, poison: { fade: 3.5, turn: 0.06, add: false },
  necrotic: { fade: 2.4, turn: -0.12, add: false }, eldritch: { fade: 2.4, turn: -0.12, add: false }, radiant: { fade: 2.2, turn: 0.1, add: true }, force: { fade: 2.6, turn: 0.04, add: true },
  psychic: { fade: 1.8, turn: 0.35, add: true }, mist: { fade: 4.5, turn: 0.05, add: false }, dark: { fade: 3.8, turn: -0.06, add: false },
  water: { fade: 2.4, turn: 0.07, add: true }, nature: { fade: 3, turn: 0.02, add: false }, arcane: { fade: 2.4, turn: 0.22, add: true },
  healing: { fade: 2.6, turn: 0.06, add: true }, ward: { fade: 3, turn: 0.12, add: true }, illusion: { fade: 1.6, turn: 0.1, add: true },
  portal: { fade: 1.8, turn: 0.6, add: true }, web: { fade: 6, turn: 0, add: false }, wind: { fade: 0.9, turn: 0.9, add: true },
  earth: { fade: 3.5, turn: 0, add: false }, swarm: { fade: 0.5, turn: 0.05, add: false }, prismatic: { fade: 1.4, turn: 0.25, add: true },
  time: { fade: 3, turn: -0.15, add: true },
};

/** One picture of what the area is made of (flames, frost, bolts…), cut to its shape; `seed` makes each different. */
export function detailCanvas(geo: Geo, style: Style, pal: Palette, seed: number): HTMLCanvasElement {
  const { c, g, k } = sheet(geo, style === 'lightning' ? 768 : 512);
  if (!g) return c;
  const rng = rngOf(seed);
  const R = Math.max(geo.reach, 1), area = geo.kind === 'wall' ? geo.reach * 2 * (geo.thick ?? 1) : geo.w * geo.h;
  // how many marks a picture gets: by how big it is against what it's drawn with, kept to a sensible few
  const many = (each: number, lo: number, hi: number): number => Math.round(Math.max(lo, Math.min(hi, area / (each * each))));
  const size = geo.kind === 'wall' ? (geo.thick ?? R * 0.1) : geo.kind === 'line' ? geo.h : R;
  g.globalCompositeOperation = DETAIL[style].add ? 'lighter' : 'source-over';
  switch (style) {
    case 'fire': {
      const n = many(size * 0.32, 18, 70);
      for (let i = 0; i < n; i++) { const p = geo.spawn(rng); const o = geo.out(p, rng); const s = size * (0.12 + rng() * 0.22); tongue(g, p, { x: o.x + (rng() - 0.5) * 1.6, y: o.y + (rng() - 0.5) * 1.6 }, s * 1.3, s * 0.5, rng() < 0.55 ? pal.edge : pal.core, 0.3); }
      for (let i = 0; i < n * 0.6; i++) { const p = geo.spawn(rng); const o = geo.out(p, rng); const s = size * (0.08 + rng() * 0.14); tongue(g, p, o, s * 1.8, s * 0.4, pal.hot, 0.35); }
      break;
    }
    case 'cold': {
      for (let i = 0; i < many(size * 0.4, 8, 30); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.15 + rng() * 0.25), mix(pal.core, WHITE, 0.4), 0.16); }
      g.lineCap = 'round';
      // frost: thin cracks branching across it
      for (let i = 0; i < many(size * 0.45, 6, 22); i++) {
        const a = geo.spawn(rng), b = { x: a.x + (rng() - 0.5) * size * 0.7, y: a.y + (rng() - 0.5) * size * 0.7 };
        const pts = bolt(g, a, b, rng, 0.35);
        g.strokeStyle = css(mix(pal.edge, WHITE, 0.7), 0.35); g.lineWidth = Math.max(0.6 / k, size * 0.006); g.stroke();
        const from = pts[Math.floor(rng() * pts.length)]; bolt(g, from, { x: from.x + (rng() - 0.5) * size * 0.3, y: from.y + (rng() - 0.5) * size * 0.3 }, rng, 0.4); g.stroke();
      }
      for (let i = 0; i < many(size * 0.28, 8, 40); i++) {
        const p = geo.spawn(rng), a = rng() * Math.PI * 2, l = size * (0.025 + rng() * 0.06);
        g.strokeStyle = css(mix(pal.edge, WHITE, 0.6), 0.5); g.lineWidth = Math.max(0.6 / k, l * 0.06);
        for (let s = 0; s < 6; s++) { const b = a + (s * Math.PI) / 3; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(b) * l, p.y + Math.sin(b) * l); g.stroke(); const m = { x: p.x + Math.cos(b) * l * 0.55, y: p.y + Math.sin(b) * l * 0.55 }; for (const t of [-0.6, 0.6]) { g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(m.x + Math.cos(b + t) * l * 0.3, m.y + Math.sin(b + t) * l * 0.3); g.stroke(); } }
      }
      for (let i = 0; i < many(size * 0.1, 20, 140); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * 0.009 * (1 + rng() * 1.5), WHITE, 0.85); }
      break;
    }
    case 'lightning': {
      for (let i = 0; i < many(size * 0.5, 4, 14); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.25 + rng() * 0.3), pal.core, 0.12); }
      const n = geo.kind === 'line' || geo.kind === 'wall' ? 3 : many(size * 0.6, 3, 7);
      for (let i = 0; i < n; i++) {
        let a: Point, b: Point;
        if (geo.kind === 'line') { a = { x: -geo.w / 2, y: (rng() - 0.5) * geo.h * 0.3 }; b = { x: geo.w / 2, y: (rng() - 0.5) * geo.h * 0.3 }; }
        else if (geo.kind === 'cone') { a = { x: -geo.w / 2, y: 0 }; b = geo.spawn(rng); b = { x: geo.w / 2 - rng() * geo.w * 0.2, y: b.y * 1.1 }; }
        else { a = geo.spawn(rng); b = geo.spawn(rng); }
        const pts = bolt(g, a, b, rng, geo.kind === 'line' ? 0.25 : 0.45);
        g.lineJoin = 'round'; g.lineCap = 'round';
        g.shadowColor = css(pal.edge, 1); g.shadowBlur = size * 0.09 * k;
        g.strokeStyle = css(mix(pal.edge, pal.core, 0.5), 0.45); g.lineWidth = Math.max(1.2 / k, size * 0.028); g.stroke();
        g.shadowBlur = size * 0.02 * k; g.shadowColor = css(WHITE, 1); g.strokeStyle = css(mix(pal.core, WHITE, 0.85), 1); g.lineWidth = Math.max(0.7 / k, size * 0.008); g.stroke();
        g.shadowBlur = 0;
        // a fork or two
        for (let f = 0; f < 2; f++) { const from = pts[Math.floor(rng() * pts.length)]; const to = { x: from.x + (rng() - 0.5) * size * 0.8, y: from.y + (rng() - 0.5) * size * 0.8 }; bolt(g, from, to, rng, 0.5); g.strokeStyle = css(mix(pal.edge, WHITE, 0.6), 0.6); g.lineWidth = Math.max(0.6 / k, size * 0.01); g.stroke(); }
      }
      break;
    }
    case 'thunder': case 'force': case 'water': {
      for (let i = 0; i < many(size * 0.45, 6, 26); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.2 + rng() * 0.3), style === 'water' ? pal.edge : pal.core, 0.12); }
      g.lineCap = 'round';
      if (geo.kind === 'round' || geo.kind === 'box') {
        const rings = style === 'force' ? 3 : 5;
        for (let i = 0; i < rings; i++) {
          const r0 = R * (0.18 + (i + rng() * 0.6) / rings * 0.8);
          g.strokeStyle = css(mix(pal.edge, WHITE, 0.35), style === 'force' ? 0.28 : 0.22); g.lineWidth = Math.max(1 / k, R * (0.012 + rng() * 0.02));
          g.beginPath();
          for (let s = 0; s <= 64; s++) { const a = (s / 64) * Math.PI * 2; const wob = 1 + (style === 'water' ? 0.05 : 0.02) * Math.sin(a * (3 + i) + rng() * 6); const x = Math.cos(a) * r0 * wob, y = Math.sin(a) * r0 * wob; if (s) g.lineTo(x, y); else g.moveTo(x, y); }
          g.stroke();
        }
      } else {
        for (let i = 0; i < many(size * 0.5, 4, 18); i++) {
          const p = geo.spawn(rng), o = geo.out(p, rng), r0 = size * (0.2 + rng() * 0.35), a0 = Math.atan2(o.y, o.x);
          g.strokeStyle = css(mix(pal.edge, WHITE, 0.35), 0.28); g.lineWidth = Math.max(1 / k, size * 0.02);
          g.beginPath(); g.arc(p.x - o.x * r0, p.y - o.y * r0, r0, a0 - 0.7, a0 + 0.7); g.stroke();
        }
      }
      if (style === 'force') {
        // a faint lattice of hexes
        const hx = size * 0.22; g.strokeStyle = css(mix(pal.edge, WHITE, 0.5), 0.14); g.lineWidth = Math.max(0.7 / k, hx * 0.04);
        const off = rng() * hx;
        for (let y = -geo.h / 2 - hx; y < geo.h / 2 + hx; y += hx * 1.5) for (let x = -geo.w / 2 - hx + ((Math.round(y / (hx * 1.5)) & 1) ? hx * 0.866 : 0) + off; x < geo.w / 2 + hx; x += hx * 1.732) {
          g.beginPath(); for (let s = 0; s <= 6; s++) { const a = Math.PI / 6 + (s * Math.PI) / 3; const px = x + Math.cos(a) * hx * 0.98, py = y + Math.sin(a) * hx * 0.98; if (s) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke();
        }
      }
      if (style === 'water') for (let i = 0; i < many(size * 0.3, 6, 24); i++) { const p = geo.spawn(rng); g.strokeStyle = css(mix(pal.edge, WHITE, 0.6), 0.3); g.lineWidth = Math.max(0.7 / k, size * 0.01); g.beginPath(); g.ellipse(p.x, p.y, size * (0.05 + rng() * 0.08), size * 0.025, rng() * Math.PI, 0, Math.PI * 2); g.stroke(); }
      break;
    }
    case 'acid': {
      for (let i = 0; i < many(size * 0.35, 10, 40); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.12 + rng() * 0.25), rng() < 0.5 ? pal.core : pal.edge, 0.22); }
      for (let i = 0; i < many(size * 0.16, 14, 70); i++) {
        const p = geo.spawn(rng), r0 = size * (0.015 + rng() * 0.05);
        g.strokeStyle = css(mix(pal.edge, WHITE, 0.5), 0.6); g.lineWidth = Math.max(0.6 / k, r0 * 0.18); g.beginPath(); g.arc(p.x, p.y, r0, 0, Math.PI * 2); g.stroke();
        blob(g, p.x - r0 * 0.35, p.y - r0 * 0.35, r0 * 0.35, WHITE, 0.6);
      }
      break;
    }
    case 'poison': case 'mist': case 'dark': case 'necrotic': case 'eldritch': {
      const dark = style === 'dark' || style === 'necrotic' || style === 'eldritch';
      const puffs = many(size * 0.38, 10, 46);
      for (let i = 0; i < puffs; i++) {
        const p = geo.spawn(rng), r0 = size * (0.2 + rng() * 0.32);
        const shade = rng();
        const col = style === 'dark' ? (shade < 0.7 ? BLACK : pal.deep) : (style === 'necrotic' || style === 'eldritch') ? (shade < 0.5 ? pal.deep : pal.core)
          : shade < 0.35 ? mix(pal.edge, BLACK, 0.35) : shade < 0.7 ? pal.core : mix(pal.core, WHITE, 0.45);
        blob(g, p.x, p.y, r0, col, dark ? 0.5 : 0.34, 0.05);
      }
      if (dark) {
        // wisps: thin curls of its lighter colour
        g.lineCap = 'round';
        for (let i = 0; i < many(size * 0.4, 6, 26); i++) {
          const p = geo.spawn(rng), a = rng() * Math.PI * 2, l = size * (0.2 + rng() * 0.35);
          g.strokeStyle = css(style === 'dark' ? mix(pal.core, WHITE, 0.15) : mix(pal.edge, WHITE, 0.2), style === 'dark' ? 0.22 : 0.3); g.lineWidth = Math.max(0.8 / k, size * 0.012);
          g.beginPath(); g.moveTo(p.x, p.y); g.bezierCurveTo(p.x + Math.cos(a) * l * 0.5, p.y + Math.sin(a) * l * 0.5, p.x + Math.cos(a + 1.4) * l * 0.8, p.y + Math.sin(a + 1.4) * l * 0.8, p.x + Math.cos(a + 2.4) * l, p.y + Math.sin(a + 2.4) * l); g.stroke();
        }
      }
      break;
    }
    case 'radiant': {
      const ox = geo.kind === 'cone' || geo.kind === 'line' ? -geo.w / 2 : 0;
      if (geo.kind !== 'wall') {
        const rays = geo.kind === 'cone' || geo.kind === 'line' ? 9 : 16;
        for (let i = 0; i < rays; i++) {
          const a = geo.kind === 'round' || geo.kind === 'box' ? (i / rays) * Math.PI * 2 + rng() * 0.3 : (rng() - 0.5) * 1.1, l = R * (geo.kind === 'cone' || geo.kind === 'line' ? 2.2 : 1.1) * (0.6 + rng() * 0.5), wd = (0.03 + rng() * 0.05);
          const lg = g.createLinearGradient(ox, 0, ox + Math.cos(a) * l, Math.sin(a) * l);
          lg.addColorStop(0, css(pal.hot, 0.24)); lg.addColorStop(1, css(pal.edge, 0));
          g.fillStyle = lg; g.beginPath(); g.moveTo(ox, 0); g.lineTo(ox + Math.cos(a - wd) * l, Math.sin(a - wd) * l); g.lineTo(ox + Math.cos(a + wd) * l, Math.sin(a + wd) * l); g.closePath(); g.fill();
        }
      }
      for (let i = 0; i < many(size * 0.16, 16, 70); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * 0.014 * (1 + rng() * 1.5), mix(pal.hot, WHITE, 0.6), 0.8); }
      break;
    }
    case 'psychic': case 'arcane': case 'ward': {
      for (let i = 0; i < many(size * 0.45, 6, 24); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.18 + rng() * 0.3), pal.core, 0.14); }
      g.lineCap = 'round';
      if (style === 'psychic') {
        for (let i = 0; i < many(size * 0.5, 4, 14); i++) {
          const p = geo.spawn(rng), r0 = size * (0.12 + rng() * 0.25), turns = 1.5 + rng(), dir = rng() < 0.5 ? 1 : -1;
          g.strokeStyle = css(mix(pal.edge, WHITE, 0.4), 0.4); g.lineWidth = Math.max(0.8 / k, size * 0.014);
          g.beginPath(); for (let s = 0; s <= 60; s++) { const t = s / 60, a = dir * t * turns * Math.PI * 2, r = r0 * t; const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (s) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
        }
      } else if (geo.kind !== 'round' && geo.kind !== 'box') {
        // glyphs scattered along it
        g.strokeStyle = css(mix(pal.edge, WHITE, 0.4), 0.45); g.lineWidth = Math.max(0.7 / k, size * 0.01);
        for (let i = 0; i < many(size * 0.35, 6, 30); i++) { const p = geo.spawn(rng), m = size * 0.08; g.save(); g.translate(p.x, p.y); g.rotate(rng() * Math.PI); g.beginPath(); g.arc(0, 0, m, 0, Math.PI * 2); g.moveTo(-m * 0.6, 0); g.lineTo(m * 0.6, 0); g.moveTo(0, -m * 0.6); g.lineTo(0, m * 0.6); g.stroke(); g.restore(); }
      } else {
        // a ring of runes: short marks round two circles
        for (const rr of [0.84, 0.66]) {
          const r0 = R * rr; g.strokeStyle = css(mix(pal.edge, WHITE, 0.4), 0.4); g.lineWidth = Math.max(0.8 / k, R * 0.012);
          g.beginPath(); g.arc(0, 0, r0, 0, Math.PI * 2); g.stroke();
          const marks = Math.round(18 * rr);
          for (let i = 0; i < marks; i++) {
            const a = (i / marks) * Math.PI * 2 + rng() * 0.05, m = R * 0.05;
            const x = Math.cos(a) * (r0 + R * 0.06 * (rr > 0.8 ? -1 : 1)), y = Math.sin(a) * (r0 + R * 0.06 * (rr > 0.8 ? -1 : 1));
            g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.beginPath();
            const kind = Math.floor(rng() * 4);
            if (kind === 0) { g.moveTo(-m / 2, -m / 2); g.lineTo(0, m / 2); g.lineTo(m / 2, -m / 2); }
            else if (kind === 1) { g.moveTo(0, -m / 2); g.lineTo(0, m / 2); g.moveTo(-m / 2, 0); g.lineTo(m / 2, 0); }
            else if (kind === 2) { g.arc(0, 0, m / 2.5, 0, Math.PI * 1.5); }
            else { g.moveTo(-m / 2, m / 2); g.lineTo(-m / 2, -m / 2); g.lineTo(m / 2, m / 2); g.lineTo(m / 2, -m / 2); }
            g.stroke(); g.restore();
          }
        }
      }
      for (let i = 0; i < many(size * 0.16, 14, 60); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * 0.013 * (1 + rng() * 1.5), mix(pal.edge, WHITE, 0.6), 0.8); }
      break;
    }
    case 'healing': {
      for (let i = 0; i < many(size * 0.45, 6, 24); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.18 + rng() * 0.3), rng() < 0.5 ? pal.core : pal.edge, 0.14); }
      // small glints, a few of them crosses of light
      for (let i = 0; i < many(size * 0.16, 14, 60); i++) {
        const p = geo.spawn(rng), r0 = size * (0.01 + rng() * 0.02);
        blob(g, p.x, p.y, r0 * 2.5, mix(pal.edge, WHITE, 0.5), 0.5);
        if (rng() < 0.35) { g.strokeStyle = css(mix(pal.edge, WHITE, 0.7), 0.7); g.lineWidth = Math.max(0.6 / k, r0 * 0.5); g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x - r0 * 3, p.y); g.lineTo(p.x + r0 * 3, p.y); g.moveTo(p.x, p.y - r0 * 3); g.lineTo(p.x, p.y + r0 * 3); g.stroke(); }
      }
      break;
    }
    case 'illusion': case 'prismatic': {
      const bands = style === 'prismatic' ? 7 : 5, h0 = rng();
      if (style === 'prismatic') {
        // bands of the rainbow: round, rings out from its heart; else stripes along it
        for (let i = 0; i < bands; i++) {
          const c = hue((h0 + i / bands) % 1);
          if (geo.kind === 'round' || geo.kind === 'box') { g.strokeStyle = css(c, 0.22); g.lineWidth = R / bands * 0.9; g.beginPath(); g.arc(0, 0, R * (i + 0.5) / bands, 0, Math.PI * 2); g.stroke(); }
          else { const y = -geo.h / 2 + (geo.h * (i + 0.5)) / bands; const ox = geo.kind === 'cone' ? -geo.w / 2 : -geo.w / 2; g.save(); g.translate(ox, 0); g.rotate(Math.atan2(y, geo.w) * (geo.kind === 'cone' ? 1 : 0)); g.fillStyle = css(c, 0.3); g.fillRect(0, geo.kind === 'cone' ? -geo.h / bands / 2 : y - geo.h / bands / 2, geo.w * 1.2, geo.h / bands); g.restore(); }
        }
      }
      for (let i = 0; i < many(size * 0.4, 8, 30); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.15 + rng() * 0.3), style === 'prismatic' ? hue(rng()) : mix(pal.core, hue(h0 + rng() * 0.3, 0.7), 0.45), 0.16); }
      // shimmer: thin wavy threads of light
      g.lineCap = 'round';
      for (let i = 0; i < many(size * 0.4, 5, 20); i++) {
        const p = geo.spawn(rng), a = rng() * Math.PI * 2, l = size * (0.25 + rng() * 0.4), amp = size * 0.03;
        g.strokeStyle = css(mix(style === 'prismatic' ? hue(rng(), 0.8) : pal.edge, WHITE, 0.4), 0.4); g.lineWidth = Math.max(0.7 / k, size * 0.01);
        g.beginPath(); for (let s2 = 0; s2 <= 24; s2++) { const t = s2 / 24, x = p.x + Math.cos(a) * l * t - Math.sin(a) * Math.sin(t * 12) * amp, y = p.y + Math.sin(a) * l * t + Math.cos(a) * Math.sin(t * 12) * amp; if (s2) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
      }
      break;
    }
    case 'portal': case 'time': {
      for (let i = 0; i < many(size * 0.5, 4, 14); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.2 + rng() * 0.3), pal.core, 0.12); }
      const centres: Point[] = geo.kind === 'round' || geo.kind === 'box' ? [{ x: 0, y: 0 }] : Array.from({ length: geo.kind === 'wall' ? 4 : 3 }, () => geo.spawn(rng));
      const r0 = geo.kind === 'round' || geo.kind === 'box' ? R * 0.92 : size * 0.45;
      g.lineCap = 'round';
      for (const c0 of centres) {
        if (style === 'portal') {
          blob(g, c0.x, c0.y, r0 * 0.35, mix(pal.edge, WHITE, 0.4), 0.35);
          const arms = 5, turn = 1.4 + rng() * 0.4;
          for (let a = 0; a < arms; a++) {
            g.strokeStyle = css(mix(pal.edge, WHITE, 0.3), 0.4); g.lineWidth = Math.max(0.8 / k, r0 * 0.025);
            g.beginPath(); for (let s2 = 0; s2 <= 40; s2++) { const t = s2 / 40, ang = (a / arms) * Math.PI * 2 + t * turn * Math.PI, r = r0 * (0.08 + 0.92 * t); const x = c0.x + Math.cos(ang) * r, y = c0.y + Math.sin(ang) * r; if (s2) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
          }
        } else {
          // time: a dial — rings, twelve marks, two hands
          g.strokeStyle = css(mix(pal.edge, WHITE, 0.3), 0.45); g.lineWidth = Math.max(0.8 / k, r0 * 0.015);
          for (const rr of [0.95, 0.78]) { g.beginPath(); g.arc(c0.x, c0.y, r0 * rr, 0, Math.PI * 2); g.stroke(); }
          for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(c0.x + Math.cos(a) * r0 * 0.8, c0.y + Math.sin(a) * r0 * 0.8); g.lineTo(c0.x + Math.cos(a) * r0 * 0.92, c0.y + Math.sin(a) * r0 * 0.92); g.stroke(); }
          const a1 = rng() * Math.PI * 2, a2 = rng() * Math.PI * 2; g.lineWidth = Math.max(1 / k, r0 * 0.025);
          g.beginPath(); g.moveTo(c0.x, c0.y); g.lineTo(c0.x + Math.cos(a1) * r0 * 0.5, c0.y + Math.sin(a1) * r0 * 0.5); g.moveTo(c0.x, c0.y); g.lineTo(c0.x + Math.cos(a2) * r0 * 0.7, c0.y + Math.sin(a2) * r0 * 0.7); g.stroke();
        }
      }
      for (let i = 0; i < many(size * 0.16, 12, 50); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * 0.012 * (1 + rng() * 1.5), mix(pal.edge, WHITE, 0.6), 0.8); }
      break;
    }
    case 'web': {
      const centres: Point[] = Array.from({ length: Math.max(1, Math.min(6, Math.round(area / (size * size) * 0.8))) }, () => geo.spawn(rng));
      if (geo.kind === 'round') centres[0] = { x: 0, y: 0 };
      g.lineCap = 'round';
      for (const c0 of centres) {
        const spokes = 9 + Math.floor(rng() * 5), reach = size * (0.7 + rng() * 0.5), a0 = rng() * Math.PI;
        const tips: number[] = Array.from({ length: spokes }, (_, i) => a0 + (i / spokes) * Math.PI * 2 + (rng() - 0.5) * 0.3);
        g.strokeStyle = css(mix(pal.edge, WHITE, 0.4), 0.55); g.lineWidth = Math.max(0.6 / k, size * 0.006);
        for (const a of tips) { g.beginPath(); g.moveTo(c0.x, c0.y); g.lineTo(c0.x + Math.cos(a) * reach, c0.y + Math.sin(a) * reach); g.stroke(); }
        for (let ring = 1; ring <= 7; ring++) {
          const rr = reach * (ring / 8) * (0.9 + rng() * 0.15);
          g.beginPath(); tips.forEach((a, i) => { const sag = 0.92; const x = c0.x + Math.cos(a) * rr * (i % 2 ? sag : 1), y = c0.y + Math.sin(a) * rr * (i % 2 ? sag : 1); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.stroke();
        }
      }
      // threads between, and dew
      for (let i = 0; i < many(size * 0.35, 6, 30); i++) { const a = geo.spawn(rng), b = geo.spawn(rng); g.strokeStyle = css(WHITE, 0.25); g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + size * 0.1, b.x, b.y); g.stroke(); }
      for (let i = 0; i < many(size * 0.2, 10, 40); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * 0.01, WHITE, 0.8); }
      break;
    }
    case 'wind': {
      g.lineCap = 'round';
      for (let i = 0; i < many(size * 0.3, 8, 40); i++) {
        const p = geo.spawn(rng), l = size * (0.25 + rng() * 0.45);
        g.strokeStyle = css(mix(pal.core, WHITE, 0.4), 0.3 + rng() * 0.2); g.lineWidth = Math.max(0.8 / k, size * (0.008 + rng() * 0.012));
        g.beginPath();
        if (geo.kind === 'round' || geo.kind === 'box') { const r = Math.hypot(p.x, p.y), a = Math.atan2(p.y, p.x); g.arc(0, 0, Math.max(r, size * 0.1), a, a + l / Math.max(r, size * 0.2)); }
        else { const o = geo.out(p, rng); g.moveTo(p.x, p.y); g.quadraticCurveTo(p.x + o.x * l * 0.5 - o.y * l * 0.1, p.y + o.y * l * 0.5 + o.x * l * 0.1, p.x + o.x * l, p.y + o.y * l); }
        g.stroke();
      }
      break;
    }
    case 'earth': {
      for (let i = 0; i < many(size * 0.35, 8, 34); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.16 + rng() * 0.3), rng() < 0.5 ? pal.core : pal.deep, 0.3); }
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (let i = 0; i < many(size * 0.5, 4, 16); i++) { const a = geo.spawn(rng), b = { x: a.x + (rng() - 0.5) * size, y: a.y + (rng() - 0.5) * size }; bolt(g, a, b, rng, 0.4); g.strokeStyle = css(mix(pal.deep, BLACK, 0.5), 0.75); g.lineWidth = Math.max(1 / k, size * 0.014); g.stroke(); }
      for (let i = 0; i < many(size * 0.22, 8, 50); i++) {
        const p = geo.spawn(rng), r0 = size * (0.025 + rng() * 0.06), sides = 5 + Math.floor(rng() * 3);
        const poly = Array.from({ length: sides }, (_, j) => { const a = (j / sides) * Math.PI * 2 + rng() * 0.4; const rr = r0 * (0.7 + rng() * 0.4); return { x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr }; });
        g.fillStyle = css(mix(pal.core, pal.edge, rng() * 0.6), 0.85); g.beginPath(); poly.forEach((q, j) => (j ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.fill();
        g.strokeStyle = css(mix(pal.edge, WHITE, 0.3), 0.5); g.lineWidth = Math.max(0.6 / k, r0 * 0.12); g.stroke();
      }
      break;
    }
    case 'swarm': {
      for (let i = 0; i < many(size * 0.4, 8, 30); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.15 + rng() * 0.25), pal.core, 0.25); }
      for (let i = 0; i < many(size * 0.05, 60, 600); i++) { const p = geo.spawn(rng); g.fillStyle = css(rng() < 0.7 ? mix(pal.core, BLACK, 0.5) : pal.edge, 0.85); g.beginPath(); g.ellipse(p.x, p.y, size * 0.008, size * 0.005, rng() * Math.PI, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'nature': {
      for (let i = 0; i < many(size * 0.4, 8, 30); i++) { const p = geo.spawn(rng); blob(g, p.x, p.y, size * (0.18 + rng() * 0.3), rng() < 0.5 ? pal.core : pal.deep, 0.3); }
      g.lineCap = 'round';
      for (let i = 0; i < many(size * 0.3, 8, 40); i++) {
        const p = geo.spawn(rng), a = rng() * Math.PI * 2, l = size * (0.15 + rng() * 0.3);
        g.strokeStyle = css(mix(pal.edge, BLACK, 0.2), 0.55); g.lineWidth = Math.max(0.8 / k, size * 0.02);
        g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo(p.x + Math.cos(a + 0.8) * l * 0.6, p.y + Math.sin(a + 0.8) * l * 0.6, p.x + Math.cos(a) * l, p.y + Math.sin(a) * l); g.stroke();
        // thorns or leaves along it
        for (let t = 0.3; t < 1; t += 0.3) { const q = { x: p.x + Math.cos(a) * l * t, y: p.y + Math.sin(a) * l * t }; g.fillStyle = css(mix(pal.edge, WHITE, 0.1), 0.5); g.beginPath(); g.ellipse(q.x, q.y, size * 0.04, size * 0.015, a + (t * 10 % 2 ? 0.9 : -0.9), 0, Math.PI * 2); g.fill(); }
      }
      break;
    }
  }
  g.globalCompositeOperation = 'source-over';
  cut(g, geo, k, style === 'dark' || style === 'mist' || style === 'poison' ? R * 0.1 : R * 0.025);
  return c;
}

// ---- motes ----

/** The small sprites a look's motes are made of (white, tinted as they're drawn). */
export type MoteKind = 'glow' | 'spark' | 'flake' | 'puff' | 'ring' | 'bubble' | 'streak' | 'leaf';
/** A mote's picture, white on clear, 64 pixels. */
export function moteCanvas(kind: MoteKind): HTMLCanvasElement {
  const c = canvasOf(64, 64); const g = c.getContext('2d'); if (!g) return c;
  g.translate(32, 32);
  switch (kind) {
    case 'glow': blob(g, 0, 0, 30, WHITE, 1, 0.05); blob(g, 0, 0, 10, WHITE, 1); break;
    case 'spark': blob(g, 0, 0, 30, WHITE, 0.5); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -30); g.lineTo(4, -4); g.lineTo(30, 0); g.lineTo(4, 4); g.lineTo(0, 30); g.lineTo(-4, 4); g.lineTo(-30, 0); g.lineTo(-4, -4); g.closePath(); g.fill(); break;
    case 'flake': g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; for (let s = 0; s < 6; s++) { const a = (s * Math.PI) / 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); g.stroke(); for (const t of [-0.6, 0.6]) { g.beginPath(); g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); g.lineTo(Math.cos(a) * 15 + Math.cos(a + t) * 9, Math.sin(a) * 15 + Math.sin(a + t) * 9); g.stroke(); } } blob(g, 0, 0, 14, WHITE, 0.6); break;
    case 'puff': for (const [x, y, r] of [[0, 0, 26], [-10, -6, 16], [11, 5, 15], [4, -11, 13]]) blob(g, x, y, r, WHITE, 0.55, 0.1); break;
    case 'ring': g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.shadowColor = '#fff'; g.shadowBlur = 4; g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.stroke(); break;
    case 'bubble': g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); g.stroke(); blob(g, -9, -9, 8, WHITE, 0.9); blob(g, 0, 0, 24, WHITE, 0.15); break;
    case 'streak': { const lg = g.createLinearGradient(-30, 0, 30, 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.75, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.beginPath(); g.ellipse(0, 0, 30, 5, 0, 0, Math.PI * 2); g.fill(); break; }
    case 'leaf': g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(0, -18, 26, 0); g.quadraticCurveTo(0, 18, -26, 0); g.fill(); break;
  }
  return c;
}

/** How a look's motes behave. `size` is against the area's reach (a line's or wall's width); speeds, a second. */
export interface MoteSpec {
  kind: MoteKind;
  /** About how many to an area as big across as 10 of its motes (kept between 8 and 60). */
  density: number;
  size: [number, number];
  /** How fast they go out (or in, below 0), against the area's size, a second. */
  out: number;
  /** How much they wander (sideways and round). */
  drift: number;
  /** How long one lasts (s). */
  life: [number, number];
  /** Turn a second (radians). */
  spin: number;
  /** Grow over their life (rings, puffs): from × to. */
  grow?: [number, number];
  /** Which of the look's colours they take. */
  colour: 'hot' | 'core' | 'edge' | 'white' | 'deep' | 'rainbow';
  add: boolean;
  /** Twinkle: fade in and out quickly, many times over their life. */
  twinkle?: boolean;
  /** Point the way they go (streaks). */
  aim?: boolean;
  /** How strongly they show (1: fully). */
  alpha?: number;
}
export const MOTES: Record<Style, MoteSpec[]> = {
  healing: [
    { kind: 'glow', density: 1, size: [0.02, 0.05], out: 0.06, drift: 0.05, life: [1.6, 3], spin: 0, colour: 'edge', add: true },
    { kind: 'spark', density: 0.5, size: [0.03, 0.06], out: 0.02, drift: 0.02, life: [0.8, 1.6], spin: 0.4, colour: 'white', add: true, twinkle: true },
  ],
  ward: [
    { kind: 'ring', density: 0.1, size: [0.4, 0.7], out: 0, drift: 0, life: [2.4, 3.6], spin: 0, grow: [0.5, 1.2], colour: 'edge', add: true, alpha: 0.3 },
    { kind: 'spark', density: 0.5, size: [0.02, 0.04], out: 0, drift: 0.03, life: [0.8, 1.6], spin: 0, colour: 'white', add: true, twinkle: true },
  ],
  illusion: [
    { kind: 'glow', density: 0.9, size: [0.03, 0.06], out: 0.02, drift: 0.2, life: [1.2, 2.4], spin: 0, colour: 'rainbow', add: true },
    { kind: 'spark', density: 0.4, size: [0.02, 0.05], out: 0, drift: 0.05, life: [0.6, 1.2], spin: 0.6, colour: 'white', add: true, twinkle: true },
  ],
  prismatic: [
    { kind: 'spark', density: 0.9, size: [0.03, 0.06], out: 0.2, drift: 0.2, life: [0.6, 1.4], spin: 1.5, colour: 'rainbow', add: true, twinkle: true },
    { kind: 'glow', density: 0.6, size: [0.03, 0.07], out: 0.08, drift: 0.1, life: [1, 2], spin: 0, colour: 'rainbow', add: true },
  ],
  portal: [
    { kind: 'glow', density: 1.2, size: [0.02, 0.05], out: -0.25, drift: 0.4, life: [1, 2], spin: 0, colour: 'edge', add: true },
    { kind: 'streak', density: 0.4, size: [0.06, 0.1], out: -0.3, drift: 0.5, life: [0.5, 1], spin: 0, colour: 'hot', add: true, aim: true },
  ],
  time: [
    { kind: 'glow', density: 0.9, size: [0.015, 0.035], out: 0, drift: 0.25, life: [2, 3.5], spin: 0, colour: 'edge', add: true },
    { kind: 'ring', density: 0.08, size: [0.4, 0.7], out: 0, drift: 0, life: [3, 4], spin: 0, grow: [1.3, 0.3], colour: 'hot', add: true, alpha: 0.3 },
  ],
  web: [
    { kind: 'spark', density: 0.4, size: [0.015, 0.03], out: 0, drift: 0, life: [1, 2.5], spin: 0, colour: 'white', add: true, twinkle: true },
  ],
  wind: [
    { kind: 'streak', density: 1.2, size: [0.08, 0.16], out: 0.6, drift: 0.5, life: [0.5, 1.1], spin: 0, colour: 'white', add: true, aim: true },
    { kind: 'leaf', density: 0.25, size: [0.02, 0.04], out: 0.5, drift: 0.6, life: [0.8, 1.6], spin: 4, colour: 'core', add: false },
  ],
  earth: [
    { kind: 'puff', density: 0.5, size: [0.12, 0.24], out: 0.04, drift: 0.05, life: [2, 4], spin: 0.2, grow: [0.6, 1.3], colour: 'edge', add: false },
    { kind: 'glow', density: 0.3, size: [0.015, 0.03], out: 0.1, drift: 0.2, life: [0.6, 1.2], spin: 0, colour: 'deep', add: false },
  ],
  swarm: [
    { kind: 'glow', density: 3, size: [0.008, 0.016], out: 0, drift: 1.4, life: [0.4, 1], spin: 0, colour: 'deep', add: false },
  ],
  fire: [
    { kind: 'glow', density: 1.6, size: [0.03, 0.08], out: 0.22, drift: 0.12, life: [0.6, 1.4], spin: 0, colour: 'hot', add: true },
    { kind: 'spark', density: 0.5, size: [0.015, 0.035], out: 0.45, drift: 0.25, life: [0.5, 1.1], spin: 2, colour: 'white', add: true, twinkle: true },
  ],
  cold: [
    { kind: 'flake', density: 0.9, size: [0.03, 0.07], out: 0.04, drift: 0.08, life: [2.5, 4.5], spin: 0.8, colour: 'white', add: true },
    { kind: 'spark', density: 0.6, size: [0.02, 0.05], out: 0, drift: 0.01, life: [0.8, 1.6], spin: 0, colour: 'white', add: true, twinkle: true },
  ],
  lightning: [
    { kind: 'spark', density: 1.1, size: [0.02, 0.05], out: 0.1, drift: 0.35, life: [0.15, 0.4], spin: 6, colour: 'white', add: true, twinkle: true },
    { kind: 'streak', density: 0.5, size: [0.06, 0.12], out: 0.6, drift: 0.5, life: [0.12, 0.3], spin: 0, colour: 'hot', add: true, aim: true },
  ],
  thunder: [
    { kind: 'ring', density: 0.18, size: [0.25, 0.5], out: 0, drift: 0.02, life: [1.2, 2], spin: 0, grow: [0.2, 1.6], colour: 'hot', add: true, alpha: 0.6 },
    { kind: 'glow', density: 0.6, size: [0.03, 0.06], out: 0.15, drift: 0.2, life: [0.8, 1.5], spin: 0, colour: 'edge', add: true },
  ],
  acid: [
    { kind: 'bubble', density: 1.1, size: [0.03, 0.08], out: 0, drift: 0.03, life: [0.8, 2], spin: 0, grow: [0.3, 1.2], colour: 'edge', add: true },
    { kind: 'glow', density: 0.6, size: [0.04, 0.08], out: 0.05, drift: 0.06, life: [1.2, 2.4], spin: 0, colour: 'core', add: true },
  ],
  poison: [
    { kind: 'puff', density: 0.7, size: [0.18, 0.34], out: 0.04, drift: 0.06, life: [3, 6], spin: 0.15, grow: [0.7, 1.3], colour: 'core', add: false },
    { kind: 'bubble', density: 0.4, size: [0.02, 0.05], out: 0, drift: 0.04, life: [1, 2], spin: 0, grow: [0.4, 1.1], colour: 'edge', add: true },
  ],
  necrotic: [
    { kind: 'puff', density: 0.6, size: [0.16, 0.3], out: -0.06, drift: 0.08, life: [2.5, 5], spin: -0.4, grow: [1.2, 0.6], colour: 'deep', add: false },
    { kind: 'glow', density: 0.8, size: [0.02, 0.05], out: -0.18, drift: 0.12, life: [1.2, 2.5], spin: 0, colour: 'edge', add: true },
  ],
  eldritch: [
    { kind: 'puff', density: 0.6, size: [0.16, 0.3], out: -0.06, drift: 0.08, life: [2.5, 5], spin: -0.4, grow: [1.2, 0.6], colour: 'deep', add: false },
    { kind: 'glow', density: 0.8, size: [0.02, 0.05], out: -0.18, drift: 0.12, life: [1.2, 2.5], spin: 0, colour: 'edge', add: true },
  ],
  radiant: [
    { kind: 'glow', density: 1, size: [0.02, 0.06], out: 0.08, drift: 0.05, life: [1.5, 3], spin: 0, colour: 'hot', add: true },
    { kind: 'spark', density: 0.5, size: [0.03, 0.06], out: 0.03, drift: 0.02, life: [0.8, 1.6], spin: 0.6, colour: 'white', add: true, twinkle: true },
  ],
  force: [
    { kind: 'ring', density: 0.12, size: [0.3, 0.6], out: 0, drift: 0, life: [2, 3.2], spin: 0, grow: [0.3, 1.4], colour: 'edge', add: true, alpha: 0.35 },
    { kind: 'spark', density: 0.5, size: [0.02, 0.04], out: 0, drift: 0.04, life: [0.8, 1.6], spin: 0, colour: 'white', add: true, twinkle: true },
  ],
  psychic: [
    { kind: 'ring', density: 0.16, size: [0.2, 0.4], out: 0, drift: 0.03, life: [1.4, 2.4], spin: 0, grow: [1.4, 0.2], colour: 'edge', add: true, alpha: 0.45 },
    { kind: 'glow', density: 0.9, size: [0.02, 0.05], out: -0.05, drift: 0.3, life: [1, 2.2], spin: 0, colour: 'hot', add: true },
  ],
  mist: [
    { kind: 'puff', density: 0.8, size: [0.22, 0.42], out: 0.03, drift: 0.05, life: [4, 8], spin: 0.08, grow: [0.8, 1.25], colour: 'core', add: false },
  ],
  dark: [
    { kind: 'puff', density: 0.9, size: [0.2, 0.4], out: -0.02, drift: 0.05, life: [3.5, 7], spin: -0.12, grow: [1.1, 0.8], colour: 'deep', add: false },
    { kind: 'glow', density: 0.35, size: [0.015, 0.035], out: -0.1, drift: 0.08, life: [1.5, 3], spin: 0, colour: 'edge', add: true },
  ],
  water: [
    { kind: 'ring', density: 0.4, size: [0.06, 0.14], out: 0, drift: 0.02, life: [1.2, 2.2], spin: 0, grow: [0.2, 1.3], colour: 'white', add: true, alpha: 0.45 },
    { kind: 'glow', density: 0.6, size: [0.03, 0.06], out: 0.06, drift: 0.12, life: [1, 2], spin: 0, colour: 'edge', add: true },
  ],
  nature: [
    { kind: 'leaf', density: 0.8, size: [0.03, 0.06], out: 0.03, drift: 0.1, life: [2, 4], spin: 1.2, colour: 'edge', add: false },
    { kind: 'glow', density: 0.4, size: [0.02, 0.04], out: 0.02, drift: 0.05, life: [1.5, 3], spin: 0, colour: 'hot', add: true },
  ],
  arcane: [
    { kind: 'glow', density: 1, size: [0.02, 0.05], out: 0.05, drift: 0.2, life: [1.4, 2.6], spin: 0, colour: 'hot', add: true },
    { kind: 'spark', density: 0.4, size: [0.03, 0.05], out: 0, drift: 0.03, life: [0.8, 1.5], spin: 0.5, colour: 'white', add: true, twinkle: true },
  ],
};

/** A mote as it moves: where it is (in the area's box), which way it goes, how old it is. */
export interface Mote { spec: MoteSpec; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; rot: number; spin: number; phase: number }

/** How many motes of a kind an area gets. */
export function moteCount(geo: Geo, spec: MoteSpec): number {
  const size = (geo.kind === 'wall' ? (geo.thick ?? geo.reach * 0.1) : geo.kind === 'line' ? geo.h : geo.reach);
  const each = size * (spec.size[0] + spec.size[1]) / 2 * 10;
  const area = geo.kind === 'wall' ? geo.reach * 2 * (geo.thick ?? 1) * 2.5 : geo.kind === 'line' ? geo.w * geo.h * 2.5 : geo.w * geo.h;
  return Math.round(Math.max(geo.kind === 'line' || geo.kind === 'wall' ? 6 : 8, Math.min(60, spec.density * area / Math.max(1, each * each) * 10)));
}

/** A new mote somewhere in the area (`burst`: at the area's heart, flung out, as a spell goes off). */
export function newMote(geo: Geo, spec: MoteSpec, rng: Rng, fresh: boolean, burst = false): Mote {
  const size = geo.kind === 'wall' ? (geo.thick ?? geo.reach * 0.1) : geo.kind === 'line' ? geo.h : geo.reach;
  let p = geo.spawn(rng);
  if (burst && geo.kind !== 'wall') {
    const o = geo.kind === 'cone' || geo.kind === 'line' ? { x: -geo.w / 2, y: 0 } : { x: 0, y: 0 };
    p = { x: o.x + (p.x - o.x) * 0.15, y: o.y + (p.y - o.y) * 0.15 };
  }
  const o = geo.out(p, rng);
  const speed = geo.reach * (burst ? 1.6 + rng() * 0.8 : spec.out * (0.6 + rng() * 0.8));
  const side = geo.reach * spec.drift * (rng() - 0.5) * 2;
  const life = spec.life[0] + rng() * (spec.life[1] - spec.life[0]);
  return {
    spec, x: p.x, y: p.y,
    vx: o.x * speed + -o.y * side, vy: o.y * speed + o.x * side,
    age: fresh ? rng() * life : 0, life, size: size * (spec.size[0] + rng() * (spec.size[1] - spec.size[0])),
    rot: rng() * Math.PI * 2, spin: spec.spin * (rng() < 0.5 ? -1 : 1) * (0.5 + rng()), phase: rng() * Math.PI * 2,
  };
}

/** Moves a mote on by `dt` seconds; its look now (alpha and scale against its size). False once it's done. */
export function stepMote(m: Mote, dt: number, rng: Rng): { alpha: number; scale: number } | null {
  m.age += dt;
  if (m.age >= m.life) return null;
  // a little wander, as smoke and embers do
  const wob = m.spec.drift * 0.6;
  m.vx += (rng() - 0.5) * wob * Math.abs(m.vx + m.vy + 1) * dt; m.vy += (rng() - 0.5) * wob * Math.abs(m.vx + m.vy + 1) * dt;
  m.x += m.vx * dt; m.y += m.vy * dt; m.rot += m.spin * dt;
  const t = m.age / m.life;
  let alpha = Math.sin(Math.PI * t);
  if (m.spec.twinkle) alpha *= 0.35 + 0.65 * Math.abs(Math.sin(m.phase + m.age * 9));
  const g = m.spec.grow; const scale = g ? g[0] + (g[1] - g[0]) * t : 1;
  if (g && g[1] > g[0]) alpha = Math.min(alpha, 1 - t * 0.9);
  return { alpha, scale };
}

/** The colour of a mote of `spec` in `pal`. */
export function moteColour(spec: MoteSpec, pal: Palette, rng: Rng = Math.random): RGB {
  if (spec.colour === 'rainbow') return hue(rng(), 0.65);
  return spec.colour === 'white' ? mix(pal.hot, WHITE, 0.6) : pal[spec.colour];
}

/** How much each of the three detail pictures shows at `t` seconds (they fade one into the next; lightning flickers). */
export function detailAlphas(style: Style, t: number, rng: Rng, was?: number[]): number[] {
  const m = DETAIL[style];
  if (m.flicker) {
    // one bolt at a time, now and then none, changing every few hundredths of a second
    if (was && rng() > 0.35) return was;
    const on = Math.floor(rng() * 4);
    return [0, 1, 2].map((i) => (i === on ? 0.7 + rng() * 0.3 : 0));
  }
  return [0, 1, 2].map((i) => { const ph = (t / m.fade / 3 + i / 3) % 1; return Math.max(0, Math.sin(ph * Math.PI)) ** 1.5; });
}

/**
 * A still of a drawn look for the cast window's "Drawn" tile, `px` pixels square: its body and one picture of
 * what it's made of, in its shape and colours, as it will look on the map.
 */
export function lookThumb(e: Pick<Effect, 'shape' | 'angle' | 'coneRound' | 'look' | 'roll' | 'name' | 'colour' | 'colour2' | 'alpha'>, px = 160): HTMLCanvasElement {
  const style = styleOf(e), pal = paletteOf(e, style);
  const c = canvasOf(px, px); const g = c.getContext('2d'); if (!g) return c;
  const { geo, cx, cy } = thumbGeo(e, px);
  const W = geo.w + geo.pad * 2, H = geo.h + geo.pad * 2;
  g.globalAlpha = e.alpha !== undefined && e.alpha < 1 ? Math.max(0.1, e.alpha) : 1;
  g.drawImage(bodyCanvas(geo, style, pal), cx - W / 2, cy - H / 2, W, H);
  g.globalCompositeOperation = DETAIL[style].add ? 'lighter' : 'source-over';
  g.drawImage(detailCanvas(geo, style, pal, seedOf(e.name ?? '') || 1), cx - W / 2, cy - H / 2, W, H);
  return c;
}

/** The shape a still of a look is drawn in, `px` pixels square, and where its middle is. */
export function thumbGeo(e: Pick<Effect, 'shape' | 'angle' | 'coneRound'>, px: number): { geo: Geo; cx: number; cy: number } {
  let geo: Geo, cx = px / 2; const cy = px / 2;
  if (e.shape === 'wall') {
    const s = px * 0.8;
    const w = wallGeo([{ x: 0, y: s * 0.72 }, { x: s * 0.4, y: s * 0.3 }, { x: s * 0.62, y: s * 0.55 }, { x: s, y: s * 0.12 }], s * 0.09, false);
    geo = w;
  } else if (e.shape === 'line') geo = geoOf(e, px * 0.78, px * 0.16);
  else if (e.shape === 'cone') { const w = px * 0.62; geo = geoOf({ shape: 'cone', angle: e.angle, coneRound: e.coneRound }, w, Math.min(px * 0.85, (e.coneRound ? 2 * w * Math.sin(((e.angle ?? 53.13) / 2) * Math.PI / 180) : 2 * w * Math.tan(((e.angle ?? 53.13) / 2) * Math.PI / 180)))); cx = px / 2 + px * 0.02; }
  else if (e.shape === 'cube') geo = geoOf(e, px * 0.54, px * 0.54);
  else geo = geoOf(e, px * 0.66, px * 0.66);
  return { geo, cx, cy };
}
