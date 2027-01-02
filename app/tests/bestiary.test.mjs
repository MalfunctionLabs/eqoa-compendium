// Checks the bestiary's rules against the data itself, worked out a second, plain way. node --test app/tests/bestiary.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
const here = dirname(fileURLToPath(import.meta.url)), E = createRequire(import.meta.url)('../core.js');
const data = n => JSON.parse(readFileSync(join(here, '..', 'data', n + '.json'), 'utf8').replace(/^\uFEFF/, ''));
const raw = data('bestiary'), B = new E.Bestiary(raw), F = new E.Factions(data('factions')), I = new E.Items(data('items'));

test('every creature is there, once, and opens by name in any case', () => {
  assert.equal(B.all.length, raw.all.length); assert.equal(B.named.size, raw.all.length);
  for (const r of raw.all) { const b = B.get(r[0].toLowerCase()); assert.equal(b.name, r[0]); assert.ok(b.at.length > 0 && b.places >= b.at.length, r[0]); assert.ok(b.low <= b.high); }
});
test('places are on a land we know, the most first', () => { for (const b of B.all) for (const [n, s] of b.at.entries()) { assert.ok(E.Worlds[s[0]], b.name); assert.ok(!n || b.at[n - 1][3] >= s[3] - .051, b.name); } });
test('search: words, level, land and kind', () => {
  assert.equal(B.find('').length, B.all.length);
  for (const t of ['skel', 'orc war', "dragon", 'GIANT rat']) { const w = t.toLowerCase().split(' '); assert.equal(B.find(t).length, raw.all.filter(r => w.every(x => r[0].toLowerCase().includes(x))).length, t); assert.ok(B.find(t).length, t); }
  for (const [a, b] of [[1, 10], [51, 60], [61, 999]]) { const f = B.find('', a, b); assert.equal(f.length, raw.all.filter(r => r[2] >= a && r[1] <= b).length); for (let n = 1; n < f.length; n++) assert.ok(f[n - 1].low <= f[n].low); }
  for (let w = 0; w < 6; w++) assert.equal(B.find('', 0, 999, w).length, raw.all.filter(r => r[7].some(s => s[0] === w)).length);
  const flag = { undead: 1, rare: 2, guard: 4 }; for (const k in flag) assert.equal(B.find('', 0, 999, -1, k).length, raw.all.filter(r => r[4] & flag[k]).length, k);
  assert.equal(B.find('', 0, 999, -1, 'folk').length + B.find('', 0, 999, -1, 'guard').length, B.all.length);
});
test('names that begin with the words come first, without their a, an or the', () => {
  const f = B.find('skeleton'), first = f.map(b => b.name.toLowerCase().replace(/^(a|an|the) /, '').startsWith('skeleton')); assert.ok(first[0]); assert.equal(first.lastIndexOf(true) + 1, first.filter(Boolean).length);
});
test('a curly apostrophe finds the straight one', () => { const b = B.all.find(b => b.name.includes("'")); assert.ok(B.find(b.name.replace(/'/g, '\u2019')).includes(b)); });
test('drops are the items that list it', () => {
  let n = 0;
  for (const b of B.all.filter((_, i) => i % 40 === 0)) { const want = new Set(I.all.filter(i => (i.from.d || []).some(p => I.who[p][0].toLowerCase() === b.name.toLowerCase())).map(i => i.name.toUpperCase())), got = B.drops(b, I); assert.deepEqual(new Set(got.map(i => i.name.toUpperCase())), want, b.name); assert.equal(got.length, want.size); n += got.length; }
  assert.ok(n > 0);
});
test('factions: each is in the Factions tab, and what a kill moves is the same there', () => {
  for (const b of B.all) if (b.faction) assert.ok(F.all.some(f => f.n === b.faction), b.faction);
  let n = 0; for (const b of B.all.filter((_, i) => i % 25 === 0)) { const m = E.Bestiary.moves(b, F), there = F.creatures(b.name).find(c => c.name.toLowerCase() === b.name.toLowerCase()); assert.equal(m.length, there ? there.rows.length : 0, b.name); n += m.length; } assert.ok(n > 0);
});
