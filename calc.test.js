// node calc.test.js  — 예시 값은 여기에만 있고 실제 데이터에 섞이지 않는다.
import assert from 'node:assert/strict';
import { overlaps, toKRW, slot, likes } from './calc.js';

const it = (id, start, end, day = 0) => ({ id, start, end, day });
assert.deepEqual([...overlaps([it(1, '10:00', '11:00'), it(2, '10:30', '12:00'), it(3, '12:00', '13:00'), it(4, '10:00', '11:00', 1)])], [1, 2]);
assert.equal(toKRW(1000, 'JPY', 900), 9000);
assert.equal(toKRW(1000, 'JPY', ''), null);
assert.equal(toKRW('', 'KRW', 900), null);
assert.equal(slot('21:00'), '밤');
assert.equal(likes({ title: 'a', like_a: true, like_b: false, like_c: true }), 2);
console.log('ok');
