// Checks crafting, masteries and the weres against what the Windows app's own C# answers.
// EQOA_BOOKS = the answers, as JSON, from a small program built on the app's CraftBook, SpellBook and WereBook.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
const here = dirname(fileURLToPath(import.meta.url)), B = createRequire(import.meta.url)('../books.js');
const load = p => JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, '')), data = n => load(join(here, '..', 'data', n + '.json'));
const X = load(process.env.EQOA_BOOKS), crafts = new B.Crafts(data('crafts')), M = new B.Masteries(data('spells')), W = data('weres');
const ids = a => a.map(x => x.id);

test('every gem, recipe, part and stat', () => {
  assert.ok(X.crafts.length > 50);
  assert.deepEqual(crafts.gems.map(g => g.key), X.crafts.map(g => g.key));
  X.crafts.forEach((g, n) => { const m = crafts.gems[n]; assert.equal(B.Crafts.sum(m.makes), g.sum, g.key); assert.deepEqual(m.makes.map(r => [r.name, r.level, r.skill, B.Crafts.parts(r), B.Crafts.say(r.stats), r.proc]), g.makes, g.key); });
  X.craftLevels.forEach((l, n) => assert.deepEqual(crafts.levels(n - 1), l));
});
test('craft search', () => { for (const s of X.craftSearch) assert.deepEqual(crafts.search(s.T, s.C, s.S, s.L).map(p => [p.g.key, p.makes.length, B.Crafts.sum(p.makes)]), s.found, JSON.stringify([s.T, s.C, s.S, s.L])); });
test('what every spell does, in plain words', () => { for (const [id, level, text, story] of X.spells) { const s = M.spells.get(id); assert.deepEqual([s.level, s.text, s.story], [level, text, story], `${id} ${s.row.t}`); } });
test('every mastery, its ranks and their order', () => { assert.ok(X.lines.length > 200); assert.deepEqual(M.lines.map(l => ({ Name: l.name, Kind: l.kind, ids: ids(l.ranks), master: l.master ? l.master.id : 0, Points: l.points })), X.lines); });
test('what every rank costs, needs and gives', () => {
  const bag = t => t.split(/[ ,\u00b7]+/).sort().join(' '); // the classes named are A to Z here
  for (const r of X.ranks) { const e = M.ranks.get(r.Id); assert.deepEqual([e.level, e.points, e.text, e.adds, bag(e.facts.join(' ')), e.guess, ids(e.linked), e.quests], [r.Level, r.Points, r.Text, r.Adds, bag(r.Facts), r.Guess, r.gives, r.quests], e.name); }
});
test('what to buy first, and what a rank swaps', () => {
  for (const p of X.before) for (const r of p.rows) { const e = M.ranks.get(r.Id); assert.deepEqual(ids(M.before(e, p.cls, p.race)), r.ids, e.name); assert.deepEqual(M.swaps(e, p.cls, p.race).map(s => [s.from ? s.from.name : null, s.from ? s.from.level : null, s.to ? s.to.id : null]), r.swaps, e.name); }
});
test('mastery search', () => { for (const s of X.masterySearch) assert.deepEqual(M.search(s.T, s.C, s.R, s.K, s.F, s.To).map(l => l.first.id), s.ids, JSON.stringify([s.T, s.C, s.R, s.K, s.F, s.To])); });
test('spell and item search, as the kit has them', () => {
  const K = load(process.env.EQOA_EXAMPLES), I = new (createRequire(import.meta.url)('../core.js').Items)(data('items'));
  assert.ok(K.spellSearch.length && K.itemSearch.length);
  for (const s of K.spellSearch) assert.deepEqual(M.spellSearch(s.words, s.cls, s.race, s.from, s.to).slice(0, s.finds.length).map(e => ({ Name: e.name, Level: e.level })), s.finds, JSON.stringify(s.words));
  for (const s of K.itemSearch) assert.deepEqual(I.search(s.words, s.cls, s.slot, s.stat, s.upTo).slice(0, s.finds.length).map(h => ({ Id: h.i.id, Name: h.i.name, How: h.how })), s.finds, JSON.stringify(s.words));
});
test('weres, vampires and Were-Hunters', () => {
  assert.deepEqual(W.paths.map(p => p.k), X.weres.map(p => p.Key));
  const spell = s => [s.n, B.Weres.plain(s), B.Weres.cost(s)];
  X.weres.forEach((x, n) => {
    const p = W.paths[n];
    if (x.forms) { assert.deepEqual(B.Weres.forms(p).map(f => ({ How: f.how, Level: f.level, Name: f.form.n, stats: B.Weres.stats(f.form) })), x.forms); assert.deepEqual(B.Weres.until(p, 1000, 250), x.until); }
    x.quests.forEach((q, i) => { const o = p.quests[i]; assert.deepEqual([o.n, (o.asks || []).map(B.Weres.say), [...Array(16).keys()].map(c => B.Weres.questFor(o, c - 1)), (o.gives || []).flatMap(g => g[1]).map(spell)], [q.Name, q.asks, q.ids, q.spells], q.Name); });
    assert.deepEqual([...(p.forms || []), ...(p.masteries || []), ...W.shared].map(m => ({ Name: m.n, does: B.effects(m.e), spells: (m.a || []).map(spell) })), x.masteries);
  });
});
