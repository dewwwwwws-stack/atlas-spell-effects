// Users' reports, checked on the readers: Toll of the Dead's card, Dimension Door's mishap, a willing creature along.
import { rollSpecOf, rollAgainst, statsOf } from '../src/rolls';
import { moreOf } from '../src/more';
import { teleportOf } from '../src/areas';
let P = 0, F = 0;
const ok = (c: boolean, what: string, x?: unknown) => { if (c) P++; else F++; console.log((c ? '  ok   ' : '  FAIL ') + what + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 300))); };
// (paraphrased, not the books' words)
const toll = 'Choose a creature you can see. It must succeed on a Wisdom saving throw or take 1d8 Necrotic damage. If the target is missing any of its Hit Points, it instead takes 1d12 Necrotic damage.';
const s = rollSpecOf(toll)!;
ok(s.kind === 'save' && s.damage[0].dice === '1d8' && s.hurt?.dice === '1d12', 'a d8 save, a d12 instead on one missing hit points', s);
const caster = statsOf({}, 'Spell save DC 15'), orc = statsOf({ wis: 8 }, '');
const r = rollAgainst(s, caster, [{ id: 'a', name: 'Hurt', stats: orc, hurt: true }, { id: 'b', name: 'Fine', stats: orc }], { level: 1, random: (() => { const q = [0.99, 0.99, 0.01, 0.01]; return () => q.shift() ?? 0.01; })() });
ok(/1d8 necrotic: \d+; 1d12 necrotic if missing hit points: \d+/.test(r.damageText), 'its card shows both dice', r.damageText);
ok(r.rows[0].damage === 12 && r.rows[1].damage === 8, 'each takes its own: the hurt one the d12 (12), the other the d8 (8)', r.rows.map((x) => x.damage));
const door = 'You teleport to a location within range. You can also teleport one willing creature within 5 feet of you. If you would arrive in an occupied space, you and any creature traveling with you each take 4d6 Force damage, and the teleportation fails.';
ok(rollSpecOf(door) === null, 'a teleport whose only damage is its own mishap rolls nothing');
ok(moreOf({ key: 'x', name: 'Door', descFull: door }).along === 1, 'it brings one willing creature along');
ok(teleportOf({ key: 'x', name: 'Strike', range: '30 feet', descFull: 'Make a melee spell attack against each target. On a hit, a target takes 6d10 Force damage. You then teleport to an unoccupied space within 5 feet of one of the targets.' }) === 35, 'a teleport after its cast, to beside a target: its range and 5 feet more');
console.log(`\n${P} passed, ${F} failed`);
