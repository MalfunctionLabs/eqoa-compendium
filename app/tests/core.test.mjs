// Checks the browser version's rules against answers the Windows app gave (examples.json from Rotation Desk's web kit).
// node app/tests/core.test.mjs "<path to examples.json>"
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
const here = dirname(fileURLToPath(import.meta.url));
const E = createRequire(import.meta.url)('../core.js');
const load = p => JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const data = n => load(join(here, '..', 'data', n + '.json'));
const X = load(process.env.EQOA_EXAMPLES);
const lands = new E.Lands(data('lands'), data('levels')), quests = new E.Quests(data('quests'), lands), factions = new E.Factions(data('factions'));

test('class and race names are in the game\'s order', () => { assert.deepEqual(E.Classes, X.classes); assert.deepEqual(E.Races, X.races); });
test('standing words', () => { for (const w of X.standingWords) assert.equal(E.word(w.at), w.word, String(w.at)); });
test('kills needed', () => { for (const k of X.killsNeeded) assert.equal(E.takes(k.from, k.to, k.by), k.kills, JSON.stringify(k)); });
test('starting standings', () => {
  let n = 0;
  for (const [name, rows] of Object.entries(X.standingStarts)) {
    const f = factions.all.find(f => f.n === name); assert.ok(f, name);
    for (const [race, cls, home, at] of rows) { assert.equal(E.begins(f, race, cls, home), at, `${name} ${race} ${cls} ${home}`); n++; }
  }
  assert.ok(n > 1000);
});
test('where kills raise and lower each faction', () => {
  const trim = g => ({ by: g.by, world: g.world, x: g.x, z: g.z, many: +g.many.toFixed(3), low: g.low, high: g.high, names: g.names, costs: g.costs.map(c => ({ faction: c.f ? c.f.n : c.faction, by: c.by, all: c.all })) });
  for (const k of X.killGrounds) {
    const f = factions.all.find(f => f.n === k.faction);
    const same = (got, want, what) => assert.deepEqual(got.slice(0, want.length).map(trim).map(g => ({ ...g, names: g.names.slice(0, want.length ? 999 : 0) })), want.map(trim), `${k.faction} ${what}`);
    same(factions.grounds(f, true), k.up, 'up'); same(factions.grounds(f, true, 20, 30), k.up20to30, 'up 20 to 30'); same(factions.grounds(f, false), k.down, 'down');
  }
});
test('quest search finds the same quests in the same order', () => {
  for (const s of X.questSearch) assert.deepEqual(quests.search(s.words, s.cls, s.race, s.from, s.to).map(q => q.i), s.ids, JSON.stringify([s.words, s.cls, s.race]));
});
test('quest paths are whole and in order', () => {
  for (const k of X.questLines) assert.deepEqual(E.lines(quests.search('', k.cls)).map(l => l.map(q => q.i)), k.lines, E.Classes[k.cls]);
});
test('raid timers', () => { assert.equal(E.timer([259200, 0]), '3 days'); assert.equal(E.timer([25200, 39600]), '7 to 11 hours'); assert.equal(E.timer([1800, 0]), '30 minutes'); assert.equal(E.timer([0, 0]), ''); });
test('item search', () => {
  const items = new E.Items(data('items'));
  const ring = items.search('ring', -1, 'Fingers'); assert.ok(ring.length > 50); assert.ok(ring.filter(h => h.how === 0).every(h => /(^|[^a-z0-9])ring/i.test(h.i.name)));
  const str = items.search('', 0, '', 0, 30); assert.ok(str.every(h => h.i.level <= 30 && h.i.stats[0] > 0 && (!h.i.classes || h.i.classes & 1)));
  assert.equal(items.search('zzzzqq').length, 0);
});
