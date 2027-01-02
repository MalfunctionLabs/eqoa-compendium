// Checks the stats guide, the planner, quest search and item search against what the Windows app's own C# answers.
// EQOA_PLANS = the answers, as JSON, from a small program built on the app's StatGuide, SpellBook, QuestBook and ItemBook. EQOA_EXAMPLES = the kit's own examples.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
const need = createRequire(import.meta.url), E = { ...need('../core.js'), ...need('../books.js'), ...need('../plans.js') }, G = E.Guide;
const load = p => JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, '')), data = n => load(join(dirname(fileURLToPath(import.meta.url)), '..', 'data', n + '.json'));
const X = load(process.env.EQOA_PLANS), K = load(process.env.EQOA_EXAMPLES), rows = data('spells'), M = new E.Masteries(rows), P = new E.Plans(rows, M), Q = new E.Quests(data('quests'), new E.Lands(data('lands'), data('levels'))), I = new E.Items(data('items'));
const looks = ['', 'name', 'person', 'place', 'needs', 'gives'], ids = a => a.map(x => x.id);

test('who can play what, and starting stats', () => {
  const can = []; for (let r = 0; r < 10; r++) for (let c = 0; c < 15; c++) if (P.can(r, c)) can.push([r, c]); assert.deepEqual(can, K.canPlay);
  for (const [k, v] of Object.entries(K.startingStats)) assert.equal(P.starts(...k.split('-')).map((n, i) => `${G.Names[i]} ${n}`).join('  '), v);
});
test('which stats to build, and what each does', () => {
  assert.deepEqual([...Array(15).keys()].map(c => [0, 1, 2, 3].map(t => [...G.of(c, t)])), K.statTiers);
  for (const d of X.does) { assert.deepEqual(G.does(d.c, d.s), d.does); assert.equal(G.note(d.c, d.s), d.note, `${d.c} ${d.s}`); if (d.c >= 0) assert.equal(G.tier(d.c, d.s), d.tier); }
});
test('HP, power, resists and effects', () => {
  assert.ok(K.hpAndPower.length && K.fromOneStat.length);
  for (const h of K.hpAndPower) assert.deepEqual([G.hp(h.cls, h.level, h.stats[1]), G.powerAt(h.cls, h.level, h.stats), G.cap(h.level)], [h.hp, h.power, h.cap]);
  for (const s of K.fromOneStat) { assert.deepEqual([G.resist(s.stat), G.weaponProc(s.stat), G.buffProc(s.stat)], [s.resistFromWis, s.weaponProcFromDex, s.buffProc]); assert.ok(Math.abs(G.resisted(s.stat) - s.percentResistedAt) < .001); }
});
test('the abilities a stat makes stronger, and what raises it', () => {
  for (const g of X.grow) {
    const l = G.spells(M, g.cls, g.race, g.s), why = `${g.cls} ${g.race} ${g.s}`; assert.equal(G.sums(l), g.sums, why);
    assert.deepEqual(l.map(x => ({ Id: x.e.id, by: x.by.map(b => [b.stat, b.percent, b.what]) })), g.spells, why);
    assert.deepEqual(M.lines.filter(x => M.fits(x.first, g.cls, g.race) && x.ranks.some(r => P.raises.get(r.id).has(g.s))).map(x => x.first.id), g.raise, why);
  }
});
test('plans: what comes along, what goes, the cost and the level', () => {
  assert.ok(X.plans.length > 50);
  for (const x of X.plans) {
    const plan = new Set(); for (const d of x.did) P[d[0] === '+' ? 'want' : 'drop'](plan, P.entry(d.slice(1)), x.cls, x.race);
    assert.deepEqual([P.planned(plan).map(e => P.key(e)), P.points(plan), P.by(plan), P.masters(plan), P.tunar(plan, x.cls)], [x.plan, x.points, x.by, x.masters, x.tunar], x.did.join(' '));
  }
});
test('spells: how they are cast, where they are from, what takes them', () => {
  for (const [id, facts, taken, ways] of X.facts) { const e = M.spells.get(id); assert.deepEqual([E.Plans.facts(e), ids(P.takenBy.get(e) || []), [-1, 0, 7, 13].map(c => P.ways(e, c))], [facts, taken, ways], e.name); }
  for (const w of X.ways) assert.deepEqual(ids(P.search('', w.cls, w.race, w.ways, 1, 60)), w.ids, JSON.stringify([w.ways, w.cls, w.race]));
});
test('quest search by part, and the closest spelling', () => {
  for (const x of X.looks) {
    const look = looks[x.look], why = JSON.stringify([x.t, look, x.cls, x.race]), c = E.close(Q, x.t, x.cls, x.race, 1, 60, look);
    assert.deepEqual(Q.search(x.t, x.cls, x.race, 1, 60, look).map(q => q.i), x.ids, why); assert.deepEqual([c.found.map(q => q.i), c.meant], [x.close, x.meant], why);
  }
});
test('where a quest starts and goes', () => { for (const [id, said] of X.where) assert.equal(Q.where(Q.byId.get(id)), said, String(id)); });
test('items: the closest spelling, and two side by side', () => {
  for (const [t, m] of X.meant) assert.equal(E.meantItem(I, t), m, t);
  for (const c of X.compare) assert.deepEqual(E.compare(I.all[c.x], I.all[c.y]), c.rows, `${c.x} ${c.y}`);
});
