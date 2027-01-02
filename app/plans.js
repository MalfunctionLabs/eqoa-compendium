/* EQOA Companion App, browser version: the rules of the stats guide, the character planner and forgiving search, with no page in them.
   Copyright (C) 2026-2027 Malfunction Labs. GNU AGPL v3 or later: see LICENSE.txt and NOTICE.txt.
   Carried over from the Windows app's C# (StatGuide, SpellBook, QuestBook, ItemBook). Tests: app/tests/plans.test.mjs */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make({ ...require('./core.js'), ...require('./books.js') }); else Object.assign(root.EQOA, make(root.EQOA));
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { sort, uniq, fits } = E, num = n => n.toLocaleString('en-US');

  /* ---- what each stat does, by the formulas of the server ---- */
  const STR = 0, STA = 1, AGI = 2, DEX = 3, WIS = 4, INT = 5, CHA = 6;
  const Names = ['STR', 'STA', 'AGI', 'DEX', 'WIS', 'INT', 'CHA'], Full = ['Strength', 'Stamina', 'Agility', 'Dexterity', 'Wisdom', 'Intelligence', 'Charisma'];
  const Tiers = ['Build these first', 'Worth having', 'Later, for raids at level 60', 'Little use'];
  /** The two stats a class's power comes from: the main one, the other. */
  const power = [[STA, STR], [DEX, AGI], [STA, STR], [STA, STR], [DEX, STA], [AGI, STA], [DEX, AGI], [WIS, DEX], [WIS, STA], [WIS, CHA], [INT, AGI], [INT, STA], [INT, CHA], [INT, DEX], [INT, WIS]];
  /** Our suggestion: first, worth having, for raids. The rest is little use. */
  const order = [
    [[STA, STR], [AGI, DEX], [WIS]], [[DEX, STR], [STA, AGI, WIS], []], [[STA, STR], [CHA, AGI, DEX], [WIS]], [[STA, STR], [INT, AGI, DEX], [WIS]], [[STR, DEX], [STA, AGI, WIS], []],
    [[STA, CHA], [AGI, STR, DEX], [WIS]], [[DEX, STR], [STA, AGI], [WIS]], [[WIS, CHA, DEX], [STA], []], [[WIS, CHA], [STA, DEX], []], [[WIS, CHA], [STA, DEX], []],
    [[DEX, INT], [STA, AGI], [WIS]], [[INT, DEX, WIS], [STA, CHA], []], [[INT, CHA], [STA, DEX], [WIS]], [[DEX, INT], [STA], [WIS]], [[WIS, DEX, INT], [STA], []]
  ];
  const factor = cls => [0, 2, 3].includes(cls) ? 24 : [1, 4, 5, 6].includes(cls) ? 16 : [7, 8, 9].includes(cls) ? 13 : 10, int = Math.trunc;
  const grows = /([^;,]*?)\s*;?\s*(?:Increase|Modified) (\d+)% (?:based on|of|by) (STR|STA|AGI|DEX|WIS|INT|CHA)\b/g;
  const thrown = /^((Explosive|Fulminant|Detonating|Frosty|Meteoric|Icy|Kinetic|Freezing) Mixtures?|Severupidus' Cocktail of Torment)$/;
  const kinds = [[/\bhate\b/i, 'hate'], [/proc/i, 'extra effect on hits'], [/mitigate|absorb/i, 'blocked damage'], [/(decrease|drain|debuff|damage).*(hitpoints|hitoints|\bhp\b)|backstab/i, 'damage'], [/increase (hitpoints|hp per tic)/i, 'healing'],
    [/maximum hp|max hp/i, 'max HP'], [/\bpower\b/i, 'power'], [/^\s*increase (armor|ac)\b/i, 'armor'], [/\b(FR|CR|LR|AR|PR|DR)\b|resist/i, p => /decrease/i.test(p) ? 'lowering resists' : 'resists'], [/charm|lull/i, 'charm and calm time'], [/decrease/i, 'weakening'], [/^/, 'buffs']];
  const what = p => { const k = kinds.find(k => k[0].test(p))[1]; return typeof k === 'string' ? k : k(p); };
  const notes = [
    [[0], WIS, 'Why a raid tank wants it: your Skin, Iron and Guard abilities add 50% to 200% of your WIS as armor, and your resists go up too. While leveling, STA and STR do more for you.'],
    [[0, 2, 3], STA, 'Tanks need HP first.'], [[0, 2, 3], STR, 'Your taunts and attack abilities grow with it, so it holds monsters on you as well as hurting them.'],
    [[2], CHA, 'Your heals grow with it.'], [[3], INT, 'Your harm and drain spells grow with it.'], [[5], STA, 'Most of your buff songs grow with STA, not CHA.'], [[5], CHA, 'Your healing and power songs grow with it.'],
    [[7], DEX, 'For damage. If you mostly heal, put CHA first.'], [[7], CHA, 'For healing. If you mostly nuke, put DEX first.'], [[8, 9], CHA, 'Your heals grow with CHA, not WIS. WIS gives you the power to cast them.'],
    [[8], WIS, 'It also makes your weakening spells stronger.'], [[8, 9], DEX, 'Only your damage spells use it.'], [[10, 13], DEX, 'Your damage spells grow with DEX, not INT.'],
    [[14], DEX, "Your spray, field and mist spells grow with it. Thrown potions don't: they use WIS."], [[10, 13], INT, "It's for power. It adds nothing to your damage spells."], [[14], INT, "It's for power, and your power draughts give more with it. It adds nothing to your damage."],
    [[10], AGI, 'Your pet buffs grow with it. The Aeromancer master class needs 175 AGI, and its Djinn Bolt grows with it.'], [[11], DEX, 'Your damage spells grow with it.'], [[11], WIS, 'Your pacts and drains grow with it.'], [[11], CHA, 'Only for charming undead.'],
    [[12], CHA, 'Your charms last longer, and your power spells grow with it.'], [[12], DEX, 'Your damage spells grow with it.'],
    [[14], WIS, 'Your thrown potions that hit at once do half your WIS as extra damage: the Explosive, Frosty and Kinetic kind, the Fire Potions and the epic cocktail.'],
    [[1, 4], WIS, 'Your heals grow a little with it.'], [[2, 3, 5, 6, 10, 12, 13], WIS, 'For the resists, in raids where spells hit hard.']
  ];
  const Guide = {
    Names, Full, Tiers,
    power: cls => power[cls],
    of: (cls, tier) => tier < 3 ? order[cls][tier] : Names.map((_, i) => i).filter(i => !order[cls].flat().includes(i)),
    tier: (cls, stat) => { const t = order[cls].findIndex(t => t.includes(stat)); return t < 0 ? 3 : t; },
    /** HP and power from level and stats alone. */
    hp: (cls, level, sta) => Math.max(int((factor(cls) * 11 + sta) * level / 11), 1),
    powerAt: (cls, level, s) => Math.max(int((560 + 2 * s[power[cls][0]] + s[power[cls][1]]) * level / 20), 1),
    resist: wis => 35 + int(wis / 7),
    /** The part of a spell's damage a resist takes off, in percent. */
    resisted: r => Math.min(315, Math.max(0, r)) * 100 / 350,
    weaponProc: dex => Math.min(3 + int(dex / 20), 25),
    buffProc: wits => Math.min(25 + int(wits / 10), 100),
    cap: level => level >= 50 ? 400 : 350,
    /** What grows with which stat, from a spell's line: "Increase AC by 1000 ; Increase 100% based on WIS" is 100% of WIS, armor. */
    read(name, line) {
      const all = [...line.matchAll(grows)].map(m => ({ stat: Names.indexOf(m[3]), percent: +m[2], what: what(m[1]) })), seen = new Set();
      const own = all.filter(g => { const k = g.stat + '|' + g.percent + '|' + g.what; return !seen.has(k) && seen.add(k); });
      return thrown.test(name) ? [...own, { stat: WIS, percent: 50, what: 'damage' }] : own;
    },
    /** The class's spells that grow with a stat, the highest level first. */
    spells: (M, cls, race, stat) => M.spellList.filter(e => M.fits(e, cls, race)).map(e => ({ e, by: Guide.read(e.name, e.row.t).filter(g => g.stat === stat) })).filter(p => p.by.length).sort(sort(p => -p.e.level, p => p.e.name)),
    /** "damage (24), armor (12)": the most first. */
    sums(spells) { const n = new Map(); for (const s of spells) for (const w of uniq(s.by.map(g => g.what))) n.set(w, (n.get(w) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map(([w, c]) => `${w} (${c})`).join(', '); },
    /** What the stat does for the class, [short, long] each. No class: for anyone. */
    does(cls, stat) {
      const all = [], n = Names[stat];
      if (stat === STA) all.push(['HP', 'Gives HP. At level 60, 10 STA is about 55 HP. More max HP also heals you a little faster over time.']);
      if (cls >= 0 && power[cls][0] === stat) all.push(['your main power stat', `Your main power stat. At level 60, 10 ${n} is 60 power.`]);
      if (cls >= 0 && power[cls][1] === stat) all.push(['some power', `Your second power stat. At level 60, 10 ${n} is 30 power.`]);
      return all.concat({
        [STR]: [['harder weapon hits', 'Raises your hardest weapon hits, by about 2 to 4 damage for every 10 STR.']],
        [AGI]: [['softer hits on you', "Makes monsters' weapon hits on you softer. It doesn't make them miss."]],
        [DEX]: [['steadier weapon hits', 'Raises your weakest weapon hits, so your damage is steadier.'], ['weapon effects', 'Weapons with an effect set it off more often: 3%, plus 1% for every 20 DEX, up to 25%. Some weapons have their own chance.'], ['harder arrows', 'With a bow or thrown weapon, raises your hardest hits.']],
        [WIS]: [['every resist', 'Every 7 WIS adds 1 to all six resists, so spells hurt you less. Resists count up to 315, which stops 90% of the damage.'], ['steadier arrows', 'With a bow or thrown weapon, raises your weakest hits.']],
        [INT]: [['buffs that add an effect to hits', 'Buffs that add an effect to your hits set it off more often: 25%, plus 1% for every 10 INT. Some buffs have their own chance.']],
        [CHA]: [['longer charm and calm spells', 'Charm and calm spells last longer, for classes that have them.']]
      }[stat] || []);
    },
    note: (cls, stat) => (notes.find(n => n[0].includes(cls) && n[1] === stat) || [0, 0, ''])[2]
  };

  /* ---- spells: how they are cast and who can get them where ---- */
  const time = s => s >= 120 ? `${+(s / 60).toFixed(1)} min` : `${+s.toFixed(1)} s`;
  const weapon = e => e <= 0 || e === 255 ? '' : 'needs ' + ['1H sword', '2H sword', '1H blunt', '2H blunt', '1H spear', '2H spear', 'ranged', 'shield'].filter((_, b) => e >> b & 1).join(' or ');
  const Ways = { start: 1, buy: 2, quest: 4, mastery: 8, master: 16, drop: 32, unknown: 64 };
  const waySaid = [[1, 'from the start'], [2, 'merchant'], [4, 'quest'], [8, 'mastery'], [16, 'master class'], [32, 'drop'], [64, 'source not known']];
  /** What the filter above the spells can be: from where. */
  const Sources = [['From anywhere', 0], ['Merchants', 2], ['Quests', 4], ['Masteries', 24], ['Drops', 32], ['Not known', 64]];

  /* ---- the planner: what a race and class is after, as "s123" for spells and "m456" for masteries ---- */
  class Plans {
    constructor(rows, M) {
      this.M = M; this.stats = rows.stats; this.raises = new Map(); this.takenBy = new Map();
      for (const m of rows.cms) this.raises.set(m.i, new Set([...m.e.matchAll(/\b(STR|STA|AGI|DEX|WIS|INT|CHA)(?:Max)?:\d/g)].map(r => Names.indexOf(r[1]))));
      for (const e of M.ranks.values()) for (const s of uniq(e.takes.flatMap(t => t.which))) { if (!this.takenBy.has(s)) this.takenBy.set(s, []); this.takenBy.get(s).push(e); }
    }
    can(race, cls) { return race < 0 || cls < 0 || Object.hasOwn(this.stats, race + '-' + cls); }
    starts(race, cls) { return this.stats[race + '-' + cls] || null; }
    key(e) { return (e.mastery ? 'm' : 's') + e.id; }
    entry(k) { return (k[0] === 'm' ? this.M.ranks : this.M.spells).get(+k.slice(1)); }
    /** Into the plan with all it needs. Taken out: with all that need it. */
    want(plan, e, cls, race) { plan.add(this.key(e)); if (e.mastery) for (const n of this.M.before(e, cls, race)) plan.add(this.key(n)); }
    drop(plan, e, cls, race) { plan.delete(this.key(e)); if (e.mastery) for (const k of [...plan]) { const o = k[0] === 'm' && this.entry(k); if (o && this.M.before(o, cls, race).includes(e)) plan.delete(k); } }
    planned(plan) { return [...plan].map(k => this.entry(k)).filter(Boolean).sort(sort(e => e.level, e => e.name)); }
    points(plan) { return this.planned(plan).reduce((n, e) => n + (e.mastery ? e.points : 0), 0); }
    /** The most mastery points at a level: 25 a level. */
    static most(level) { return level * 25; }
    /** The level by which it can all be had. */
    by(plan) { const all = this.planned(plan); return all.length ? Math.max(...all.map(e => e.level), int((this.points(plan) + 24) / 25)) : 1; }
    /** The master classes in it: the game allows a character one. */
    masters(plan) { return uniq(this.planned(plan).filter(e => e.mastery).map(e => this.M.masterOf(e)).filter(Boolean)).map(e => e.name); }
    /** What a class buys its scrolls for: [price, sellers, classes]. */
    soldTo(e, cls) { return e.mastery ? [] : (e.row.v || []).filter(v => fits(v.length > 2 ? v[2] : e.row.c, cls)); }
    tunar(plan, cls) { return this.planned(plan).map(e => this.soldTo(e, cls)).filter(s => s.length).reduce((n, s) => n + Math.min(...s.map(v => v[0])), 0); }
    ways(e, cls) {
      if (e.mastery) return e.kind === 4 ? Ways.master : Ways.mastery;
      const s = e.row, from = e.from.map(m => this.M.ranks.get(m).kind);
      const all = (s.b ? 1 : 0) | (s.v ? 2 : 0) | (s.q ? 4 : 0) | (from.some(k => k !== 4) ? 8 : 0) | (from.includes(4) ? 16 : 0) | (s.f ? 32 : 0) || 64;
      return !(all & 2) || this.soldTo(e, cls).length ? all : all & ~2 || 64;
    }
    static waysSaid(w) { return waySaid.filter(p => w & p[0]).map(p => p[1]).join(', '); }
    search(text, cls, race, ways, from, to) { return E.Masteries.match(text, this.M.spellList.filter(e => e.level >= from && e.level <= to && (!ways || this.ways(e, cls) & ways) && this.M.fits(e, cls, race))); }
    static facts(e) {
      const s = e.row;
      return [['Yourself', 'One target', 'Your group', 'Your pet'][s.s || 0] || '', s.p > 0 ? `${num(s.p)} power` : '', s.u > 0 ? `${+s.u.toFixed(1)} s cast` : 'instant', s.r > 1 ? `${time(s.r)} recast` : '', s.s === 1 && s.g < 1000 ? `range ${Math.round(s.g)}` : '', weapon(s.e || 0)].filter(Boolean).join('  \u00b7  ');
    }
  }

  /* ---- a name that's only half remembered ---- */
  /** How many letters are added, left out or wrong. */
  const slips = (a, b) => {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { let was = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const up = row[j]; row[j] = Math.min(Math.min(row[j], row[j - 1]) + 1, was + (a[i - 1] === b[j - 1] ? 0 : 1)); was = up; } }
    return row[b.length];
  };
  const least = (list, f) => { let best = list[0], n = f(best); for (const x of list) { const m = f(x); if (m < n) { n = m; best = x; } } return best; };
  const mean = a => a.reduce((n, x) => n + x, 0) / a.length;
  /** The quests whose names come closest, and the names they were taken for. */
  const close = (Q, text, cls = -1, race = -1, from = 1, to = 60, look = '') => {
    const w = E.words(text).filter(x => x.length > 2), near = w.map(() => new Map()); if (!w.length) return { found: [], meant: '' };
    const off = (i, n) => { let d = near[i].get(n); if (d === undefined) near[i].set(n, d = w[i] === n ? 0 : n.startsWith(w[i]) ? .05 : slips(w[i], n) / Math.max(w[i].length, n.length)); return d; }, best = [];
    for (const q of Q.all) {
      if (q.l < from || q.l > to || !fits(q.c, cls) || !fits(q.r, race)) continue;
      const names = look ? Q.in(q, look).split(' ').filter(Boolean) : q._names ||= uniq(`${q._name} ${q._who} ${q._things}`.split(' ').filter(Boolean)); if (!names.length) continue;
      const as = w.map((_, i) => least(names, n => off(i, n))), d = as.map((n, i) => off(i, n));
      if (Math.max(...d) <= .42 && mean(d) <= .38) best.push({ off: mean(d), q, as });
    }
    if (!best.length) return { found: [], meant: '' };
    const top = Math.min(...best.map(b => b.off)), kept = best.filter(b => b.off <= top + .04).sort(E.by(b => b.off, b => b.q.l));
    return { found: kept.map(b => b.q), meant: kept[0].as.join(' ') };
  };
  const split = t => t.toLowerCase().split(/[ ,():-]+/).map(x => x.replace(/'/g, '')).filter(Boolean);
  /** What a badly spelled item name was most likely meant to be; "" if nothing's close. */
  const meantItem = (I, text) => {
    const w = split(text); if (!w.length) return '';
    const near = w.map(() => new Map()), off = (i, n) => { let d = near[i].get(n); if (d === undefined) near[i].set(n, d = w[i] === n ? 0 : slips(w[i], n) / Math.max(w[i].length, n.length)); return d; }, most = w.length === 1 ? .42 : .5;
    let low = .38, meant = '';
    for (const i of I.all) { const names = i._words ||= split(i.name); if (!names.length) continue; const as = w.map((_, n) => least(names, x => off(n, x))), d = as.map((x, n) => off(n, x)), sum = d.reduce((a, b) => a + b, 0) / d.length; if (Math.max(...d) <= most && sum < low) { low = sum; meant = as.join(' '); } }
    return meant;
  };
  /** Both items' numbers, where either has any: [stat, was, is]. */
  const compare = (was, now) => [18, 11, ...Array(18).keys()].filter((n, i, a) => a.indexOf(n) === i).map(n => [E.Stats[n], E.Items.stat(was, n), E.Items.stat(now, n)]).filter(r => r[1] || r[2]);

  return { Guide, Plans, Ways, Sources, close, meantItem, compare };
});
