// The map's pictures: node --test squares.test.mjs
import test, { mock } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { Squares, tier } = createRequire(import.meta.url)('../squares.js');

mock.timers.enable({ apis: ['setTimeout'] });
const make = o => { const sent = new Map(), log = [], stopped = []; let drawn = 0; const s = new Squares({ changed: () => drawn++, load: (u, done, failed) => { sent.set(u, { done, failed }); log.push(u); return () => stopped.push(u); }, ...o }); return { s, sent, log, stopped, drawn: () => drawn, ok: u => sent.get(u).done('pic ' + u), bad: u => sent.get(u).failed() }; };
const names = (n, p = 's') => Array.from({ length: n }, (_, i) => p + i);

test('the size of picture follows the pixels it needs', () => assert.deepEqual([1, 160, 161, 320, 321, 700, 701].map(tier), [0, 0, 256, 256, 512, 512, 1024]));

test('six at a time, in the order asked', () => {
  const m = make(); m.s.want(names(20)); assert.deepEqual(m.log, names(6));
  m.ok('s2'); assert.equal(m.log.length, 7); assert.equal(m.log[6], 's6'); assert.equal(m.s.get('s2'), 'pic s2'); assert.equal(m.s.get('s3'), null); assert.equal(m.drawn(), 1);
});

test('what went off screen is dropped, and its slot is free at once', () => {
  const m = make(); m.s.want(names(20)); m.ok('s0'); m.s.want(['s1', ...names(8, 't')]);
  assert.ok(m.stopped.includes('s3') && !m.stopped.includes('s1')); assert.equal(m.s.busy, 6); assert.ok(!m.log.includes('s7')); assert.equal(m.s.get('s0'), 'pic s0');
  m.sent.get('s3').done('late'); m.sent.get('s4').failed(); assert.equal(m.s.get('s3'), null); assert.equal(m.s.busy, 6);
});

test('a failed one is asked for until it comes, and at once when it is back on screen', () => {
  {
    const m = make(), n = () => m.log.length; m.s.want(['a']); m.bad('a'); assert.equal(n(), 1);
    for (const wait of [1, 3, 8, 15, 30, 30]) { const had = n(); mock.timers.tick(wait * 1000 - 1); assert.equal(n(), had); mock.timers.tick(1); assert.equal(n(), had + 1); m.bad('a'); }
    const had = n(); m.s.want(['a']); assert.equal(n(), had);
    m.s.want(['b']); m.s.want(['a']); assert.equal(m.log.at(-1), 'a'); m.bad('a'); m.s.again(); assert.equal(m.log.at(-1), 'a'); m.ok('a'); assert.equal(m.s.get('a'), 'pic a');
  }
});

test('one that never answers gives up its slot', () => {
  { const m = make({ atOnce: 1, slow: 5 }); m.s.want(['a', 'b']); mock.timers.tick(5000); assert.deepEqual(m.log, ['a', 'b']); assert.deepEqual(m.stopped, ['a']); m.ok('b'); mock.timers.tick(1000); assert.deepEqual(m.log, ['a', 'b', 'a']); m.ok('a'); assert.equal(m.s.busy, 0); }
});

test('the ones not seen for longest are let go, never one on screen', () => {
  const m = make({ room: 10, atOnce: 99 }); m.s.want(names(8)); names(8).forEach(m.ok); m.s.get('s0');
  m.s.want(names(6, 't')); names(6, 't').forEach(m.ok); const left = [...m.s.all.keys()]; assert.equal(left.length, 10); assert.ok(left.includes('s0') && !left.includes('s1')); assert.ok(names(6, 't').every(u => left.includes(u)));
  m.s.want(names(15, 'u')); names(15, 'u').forEach(m.ok); assert.ok(names(15, 'u').every(u => m.s.get(u)));
});

test('a long wander never jams or piles up', () => {
  const m = make({ room: 40 }); let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n;
  for (let i = 0; i < 3000; i++) { if (i % 3 === 0) { const at = rnd(200); m.s.want(names(20).map((_, k) => 'q' + (at + k))); } const open = [...m.s.all].filter(([, p]) => p.state === 'load').map(([u]) => u); assert.equal(open.length, m.s.busy); assert.ok(m.s.busy <= 6); if (open.length) m.ok(open[rnd(open.length)]); assert.ok([...m.s.all.values()].filter(p => p.state === 'ok').length <= 40); }
  for (let k = 0; k < 40; k++) for (const [u, p] of [...m.s.all]) if (p.state === 'load') m.ok(u); assert.ok(m.s.list.every(u => m.s.get(u)));
});
