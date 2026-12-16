// node calc.test.js  — 예시 값은 여기에만 있고 실제 데이터에 섞이지 않는다.
import assert from 'node:assert/strict';
import { activeMinutes, costParts, missing, overlaps, rank, toKRW, slot } from './calc.js';

const a = { flight: 300000, arrive: '11:00', depart: '18:00', hotel: 100000, rooms: 1, transfer: 10000,
  transferMin: 30, local: 10000, food: 40000, admission: 50000, pref: 4 };
const b = { ...a, flight: 400000, arrive: '07:00', depart: '21:00', pref: 5 };

// 손계산: 300000 + 100000×1×3/2 + 10000 + (10000+40000)×4 + 50000 = 710000
assert.equal(Object.values(costParts(a, 2)).reduce((x, y) => x + y), 710000);
// 첫날 12:30~22:00 = 570, 중간 840×2, 마지막 08:00~15:30 = 450 → 2700
assert.equal(activeMinutes(a), 2700);
// b: 첫날 08:30~22:00 = 810, 마지막 08:00~18:30 = 630 → 3120
assert.equal(activeMinutes(b), 3120);
const [first, second] = rank({ a, b, c: { ...a, food: '' } }, 2, { cost: 50, time: 30, pref: 20 });
// a: 50 + 2700/3120×30 + 80×0.2 = 91.96 / b: 710/810×50 + 30 + 20 = 93.83
assert.equal(first.id, 'b');
assert.equal(first.score.toFixed(2), '93.83');
assert.equal(second.score.toFixed(2), '91.96');
assert.deepEqual(missing({ ...a, food: '' }), ['식비']);

const it = (id, start, end, day = 0) => ({ id, start, end, day });
assert.deepEqual([...overlaps([it(1, '10:00', '11:00'), it(2, '10:30', '12:00'), it(3, '12:00', '13:00'), it(4, '10:00', '11:00', 1)])], [1, 2]);
assert.equal(toKRW(1000, 'JPY', 900), 9000);
assert.equal(toKRW(1000, 'JPY', ''), null);
assert.equal(toKRW('', 'KRW', 900), null);
assert.equal(slot('21:00'), '밤');
console.log('ok');
