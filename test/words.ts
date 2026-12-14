// Statblocks in another language: your words, and dice in words Combat+ can't read. Run: esbuild --bundle --platform=node, then node.
import { setWords, rollSpecOf } from '../src/rolls';
import { abilityEntry } from '../src/areas';
let P = 0, F = 0;
const ok = (c: boolean, what: string, x?: unknown) => { if (c) P++; else F++; console.log((c ? '  ok   ' : '  FAIL ') + what + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 300))); };
const it = 'Attacco con arma da mischia: +5 al tiro per colpire, portata 1,5 m, un bersaglio. Colpito: 7 (1d8 + 3) danni taglienti.';
ok(abilityEntry('Spada lunga', it)?.plain === 'damage', 'Italian, no words set: a button that rolls its dice');
setWords('Attacco con arma da mischia = Melee Weapon Attack\nal tiro per colpire = to hit\nColpito = Hit\ndanni taglienti = slashing damage\n# a note');
const e = abilityEntry('Spada lunga', it), r = rollSpecOf(it);
ok(e?.plain === 'attack', 'with your words: an attack', e);
ok(r?.kind === 'attack' && r.bonus === 5 && r.damage[0]?.dice === '1d8+3' && r.damage[0]?.type === 'slashing', '+5 to hit, 1d8+3 slashing', r);
setWords('');
ok(abilityEntry('Morso', 'Il lupo morde: 2d4+2.')?.plain === 'damage' && rollSpecOf('Il lupo morde: 2d4+2.')?.damage[0]?.dice === '2d4+2', 'bare dice in any language: rolled');
ok(abilityEntry('Urlo', 'Spaventato per 1d4 round.') === null && abilityEntry('Heat', 'It lasts 1d4 rounds.') === null, 'a duration in dice (“1d4 round”, “1d4 rounds”): no button');
ok(rollSpecOf('The target must succeed on a DC 13 Dexterity saving throw or take 2d6 fire damage.')?.kind === 'save', 'English as before');
console.log(`\n${P} passed, ${F} failed`);
