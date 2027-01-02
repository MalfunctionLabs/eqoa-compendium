/* EQOA Companion App, browser version: the rules of crafting, masteries and the weres, with no page in them.
   Copyright (C) 2026-2027 Malfunction Labs. GNU AGPL v3 or later: see LICENSE.txt and NOTICE.txt.
   Carried over from the Windows app's C# (CraftBook, SpellBook, WereBook, Wording). Tests: app/tests/books.test.mjs */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./core.js')); else Object.assign(root.EQOA, make(root.EQOA));
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const az = new Intl.Collator('en').compare;
  /** Sort by each key in turn; words A to Z. */
  const sort = (...keys) => (a, b) => { for (const k of keys) { const x = k(a), y = k(b), c = typeof x === 'string' ? az(x, y) : x - y; if (c) return c; } return 0; };
  const num = n => n.toLocaleString('en-US');
  const one = n => String(+n.toFixed(1));
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : '';
  const AllClasses = 32767, AllRaces = 1023;

  /* ---- the server's shorthand in plain words ---- */
  const resists = { FR: 'fire', CR: 'cold', LR: 'lightning', AR: 'arcane', PR: 'poison', DR: 'disease' };
  const statNames = { STR: 'strength', STA: 'stamina', AGI: 'agility', DEX: 'dexterity', WIS: 'wisdom', INT: 'intelligence', CHA: 'charisma' };
  const rules = [
    [/^aoe Decrease Hitpoints by (\d+)/i, '$1 damage to others near it'],
    [/^Decrease HP by (\d+) Modified (\d+%) based on (\w+)/i, '$1 damage (+$2 from $3)'],
    [/^Self Debuff Hp by (\d+) Damage Shield.*/i, 'costs you $1 HP, attackers take damage'],
    [/^Damage Shield Decrease Hitpoints by (\d+)/i, 'attackers take $1 damage'],
    [/^Damage ?Shield$/i, 'attackers take damage'],
    [/^Decrease Hitpoints by (\d+) to Self/i, 'costs you $1 HP'],
    [/^Decrease (?:Hitpoints|Hitoints|HP) by (\d+)/i, '$1 damage'],
    [/^Decrease HP via Backstab by (\d+)/i, '$1 backstab damage'],
    [/^Decrease HP per tic by (\d+)/i, '$1 damage every tick'],
    [/^Increase Hitpoints by (\d+) to Self/i, 'heals you for $1 HP'],
    [/^Increase Hitpoints by (\d+)/i, 'heals $1 HP'],
    [/^Increase HP per tic by (\d+(?: to \d+)?) to Self/i, 'heals you for $1 HP every tick'],
    [/^Increase HP per tic by (\d+(?: to \d+)?)/i, 'heals $1 HP every tick'],
    [/^Increase Power per tic by (\d+) to Self/i, 'gives you $1 power every tick'],
    [/^Increase Power per tic by (\d+)/i, '+$1 power every tick'],
    [/^Increase Power by (\d+)/i, 'restores $1 power'],
    [/^Increase Maximum Power by (\d+) for (\d+) seconds/i, '+$1 max power for $2 seconds'],
    [/^Drain HP by (\d+) give self/i, 'takes $1 HP and gives it to you'],
    [/^Drain Group (HP|Power) by (\d+)/i, 'takes $2 $1 and gives it to your group'],
    [/^Drain (HP|Power) by (\d+)/i, 'takes $2 $1'],
    [/^give to self/i, 'and gives it to you'],
    [/^Increase Hate by (\d+)/i, 'taunts (+$1 hate)'],
    [/^Decrease Hate by (\d+)/i, 'makes it hate you less (-$1 hate)'],
    [/^Set Max(?:imum)? Power to (\d+)( Teleport group to FP)?/i, 'sets your max power to $1$2'],
    [/^Set (\w+) to (\d+)/i, 'sets $1 to $2'],
    [/^Increase Movement Speed by (\d+)/i, 'run faster (+$1 speed)'],
    [/^Decrease Movement Speed by (\d+)/i, 'moves slower (-$1 speed)'],
    [/^Snare (\d+%)/i, 'slowed by $1'],
    [/^Sow$/i, 'run faster'],
    [/^Mitigate (\d+%) of melee damage up to (\d+)/i, 'blocks $1 of melee damage, $2 at most'],
    [/^Increase (Offensive|Defensive) Mod by (\d+)/i, '+$2 $1 skill'],
    [/^Decrease (Offensive|Defensive) Mod by (\d+)/i, '-$2 $1 skill'],
    [/^(?:Decrease Resist (\w+)|Decrease (\w+) Resist) by (\d+)/i, '-$3 $1$2 resist'],
    [/^(?:SELF )?Buff Resist (\w+) by (\d+)/i, '+$2 $1 resist'],
    [/^Decrease (.+?) to self by (\d+)/i, '-$2 $1 on you'],
    [/^(?:SELF )?(?:Increase|Buff) (.+?) by (\d+(?: to \d+)?) to Self/i, '+$2 $1 on you'],
    [/^(?:SELF )?(?:Increase|Buff) (.+?) by (\d+(?: to \d+)?)/i, '+$2 $1'],
    [/^Decrease (.+?) by (\d+) to Self/i, '-$2 $1 on you'],
    [/^Decrease (.+?) by (\d+)/i, '-$2 $1'],
    [/^Root$/i, 'roots it in place'], [/^Charm\b/i, 'charms it to fight for you'], [/^Lull$/i, "calms it, so it's slower to attack"],
    [/^Invis\w*( \d+ minutes)?$/i, 'invisible$1'], [/^Enduring Breath$/i, 'breathe under water'], [/^Gives Form$/i, 'changes how you look'],
    [/^Faction Change$/i, 'changes how factions see you'], [/^Pickpocket$/i, 'steals from it'],
    [/^Cure ID\?$/i, 'removes harmful effects'], [/^Add DS Proc$/i, 'attackers take damage'],
    [/^Ress?urr?ect Player: restore (\d+%) experience debt/i, 'brings a player back, with $1 of the experience lost'],
    [/^Returns you to last bind point/i, 'takes you to your bind point'],
    [/^Teleports? to (Tunaria|Odus|Rathe)( [\d.-]+)*$/i, 'teleports to a place in $1'], [/^Teleports \?$/i, 'teleports'], [/^(Teleports to Commons)\?$/i, '$1'],
    [/^This spell summons pet$|^Summons? (?:a )?pet$/i, 'summons a pet'], [/^Summons a familar/i, 'summons a familiar'], [/^Summon (?=\w)/i, 'summons ']
  ];
  const vague = /summons?( an?)?( \w+)? pet\b|cure ID|a spell\.$/i, code = /(Increase|Decrease|Drain|Set) .* by|^(Target|Self|Group|Pet)\b|\?|Power cost:|\d epic\b|^summons?( a)? pet$|a spell\.$/i;
  const clean = t => t.replace(/\uFFFD/g, ' ').replace(/CM: /g, '').replace(/ ny /g, ' by ').replace(/\s+/g, ' ').trim();
  const bare = t => t.replace(/\.+$/, '').toLowerCase();
  /** What the spell's own description says, where that's written for people. */
  function story(line, description) { const d = clean(description); return d === '' || code.test(d) || bare(d) === bare(clean(line)) ? '' : d; }
  function saying(line, description = '') {
    let t = clean(line);
    if (vague.test(t) && !/\d/.test(t)) { const better = story(line, description); if (better) return better; }
    t = t.replace(/\bbuff ((?:[A-Z]R, )+[A-Z]R) by (\d+)/g, (_, a, n) => a.split(', ').map(r => `Increase ${r} by ${n}`).join(', '));
    t = t.replace(/\bTARGET (?=\w)/g, '').replace(/(\d)(?=hate\b)/g, '$1 ');
    t = t.replace(/^Debuff|(, )Debuff/g, '$1Decrease').replace(/ and Resist (\w+) by/g, ', Decrease Resist $1 by');
    t = t.replace(/\s*;?\s*Increase (\d+%) based on (\w+)/gi, ' (+$1 from $2)');
    let who = '', time = '', near = ''; const said = [];
    for (const raw of t.split(/\s*[,;]\s*(?![^()]*\))|\s+(?=aoe )/)) {
      let p = raw.trim(); if (!p) continue;
      const is = { target: '-', self: 'You', group: 'Your group', pet: 'Your pet', 'target undead': 'Undead only', aoe: 'Everything near', 'pb ae': 'Everything near' }[p.toLowerCase()];
      if (is) { if (is !== '-') who = is; continue; }
      let m = /^(\d+(?:\.\d+)?) ?(sec|min)$/.exec(p);
      if (m) { let n = +m[1], min = m[2] === 'min'; if (!min && n >= 120) { n /= 60; min = true; } time = ` for ${one(n)}${min ? n === 1 ? ' minute' : ' minutes' : ' seconds'}`; continue; }
      if ((m = /^Radius (\d+)$/.exec(p))) { near = ` (within ${m[1]})`; continue; }
      let lead = '';
      if ((m = /^Add (Offensive|Defensive) Proc: /.exec(p))) { lead = m[1] === 'Offensive' ? 'hits can add ' : 'being hit can add '; p = p.slice(m[0].length); }
      p = p.replace(/( to Self)?( when it hits| when hit)$/, '');
      const full = rules.find(r => r[0].test(p)); if (full) p = p.replace(full[0], full[1]);
      p = lead + p;
      if (p.startsWith('and gives') && said.length) said[said.length - 1] += ' ' + p; else said.push(p);
    }
    let all = said.join(', ').replace(/\b(FR|CR|LR|AR|PR|DR)\b/g, k => resists[k] + ' resist').replace(/Maximum HP/g, 'max HP').replace(/Maximum Power/g, 'max power').replace(/Offensive skill/g, 'attack skill').replace(/Defensive skill/g, 'defence skill');
    all = all.replace(/([+-]\d+) (Pierce|Slash|Blunt|Arcane|Fire|Cold|Poison|Disease|Lightning) resist/g, k => k.toLowerCase());
    if (!all) return story(line, description);
    if (who && (who !== 'You' || all[0] === '+' || all[0] === '-')) all = who + ': ' + all;
    return cap(all) + near + time;
  }
  const tagRules = [
    [/Decrease Hitpoints/i, 'damage nuke'], [/Decrease HP per tic/i, 'damage over time dot'], [/Increase Hitpoints/i, 'heal healing'], [/Increase HP per tic/i, 'heal over time hot regen regeneration'],
    [/Increase Power/i, 'mana regen power'], [/Drain/i, 'drain lifetap tap'], [/\bRoot\b/i, 'root crowd control'], [/Snare|Decrease Movement/i, 'snare slow'], [/Increase Movement|\bSow\b/i, 'sow speed run faster'],
    [/\bsumm[uo]n.*(pet|aid)/i, 'pet summon'], [/Invis/i, 'invisible invisibility'], [/Increase Hate/i, 'taunt aggro'], [/Decrease Hate/i, 'aggro hate'], [/Teleport/i, 'teleport port gate travel'], [/Ress?urr?ect/i, 'resurrect rez revive'],
    [/Increase (STR|STA|AGI|DEX|WIS|INT|CHA|AC|Max)/i, 'buff'], [/Decrease (STR|STA|AGI|DEX|WIS|INT|CHA|AC|Max)/i, 'debuff'], [/\bGroup\b/i, 'group'], [/Damage Shield/i, 'damage shield ds'], [/Mitigate/i, 'rune absorb shield'], [/aoe|PB AE/i, 'aoe area'],
    ...Object.entries(statNames).map(([k, n]) => [new RegExp(`\\b${k}\\b`, 'i'), n]), ...Object.entries(resists).map(([k, n]) => [new RegExp(`\\b${k}\\b`, 'i'), n + ' resist'])
  ];
  const tags = line => tagRules.filter(r => r[0].test(line)).map(r => r[1]).join(' ');

  const effectNames = { Pow: 'power', PoT: 'power every tick', HoT: 'HP every tick', FR: 'fire resist', CR: 'cold resist', LR: 'lightning resist', AR: 'arcane resist', PR: 'poison resist', DR: 'disease resist', MovRate: 'run speed', 'HP Factor': 'HP factor', 'Off Mod': 'attack skill', 'Def Mod': 'defence skill' };
  /** What a mastery adds: "+10 STR, +25 max STR". */
  const effects = e => (e || '').split(',').filter(Boolean).map(p => p.split(':')).filter(p => p.length === 2 && !['NoWereIllusion', 'GracefulKick', 'Breath', 'PetLook', 'PetArt'].includes(p[0]))
    .map(([k, v]) => `${v.startsWith('-') ? '' : '+'}${v} ${effectNames[k] || (k.length === 6 && k.endsWith('Max') ? 'max ' + k.slice(0, 3) : k)}`).join(', ');

  /* ---- crafting ---- */
  const CraftNames = ['Weapons', 'Armor', 'Tailoring', 'Jewelry'], Hits = 18, CraftStats = [...E.Stats.slice(0, Hits), 'Effect on hits'];
  const shorts = ['STR', 'STA', 'AGI', 'DEX', 'WIS', 'INT', 'CHA', 'HP', 'power', 'HP regen', 'power regen', 'AC', 'poison resist', 'disease resist', 'fire resist', 'cold resist', 'lightning resist', 'arcane resist'];
  const letter = /[\p{L}\p{Nd}]/u;
  /** A word of the text starts with it: a ring is no earring. */
  const has = (text, w) => { text = text.toLowerCase(); for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (i === 0 || !letter.test(text[i - 1])) return true; return false; };
  const split = text => text.toLowerCase().split(/[ ,]/).filter(Boolean);
  const gives = r => r.adds || r.stats;
  class Crafts {
    constructor(d) {
      const of = e => { if (!e) return null; const s = Array(Hits).fill(0); for (const [k, v] of Object.entries(e)) s[k] = v; return s; }, at = new Map();
      for (const r of d.rows) {
        const o = { craft: r[0], skill: r[1], level: r[2], name: r[3], of: r[4].map(i => d.names[i]), gem: r[5] < 0 ? '' : d.names[r[5]], stats: of(r[6]), adds: of(r[7]), proc: r[8] < 0 ? '' : d.says[r[8]], ascends: r[9] === 1 }, k = o.craft + ':' + o.gem;
        if (!at.has(k)) at.set(k, { key: k, craft: o.craft, name: o.gem, makes: [] }); at.get(k).makes.push(o);
      }
      this.gems = [...at.values()].sort(sort(g => CraftNames[g.craft], g => g.name === '' ? 1 : 0, g => g.name)); this.byKey = at;
      for (const g of this.gems) {
        g.makes.sort(sort(r => -r.level, r => r.name));
        const procs = E.uniq(g.makes.map(r => r.proc).filter(Boolean));
        g.about = `${g.name || 'No gem plain'} ${CraftNames[g.craft]} ` + shorts.map((s, i) => g.name && g.makes.some(r => r.adds && r.adds[i] > 0) ? s + ' ' + CraftStats[i] : '').filter(Boolean).join(' ') + (procs.length ? ` ${procs.join(' ')} effect` : '');
      }
    }
    levels(craft) { return E.uniq(this.gems.filter(g => craft < 0 || g.craft === craft).flatMap(g => g.makes.map(r => r.level))).sort((a, b) => a - b); }
    static parts(r) { return (r.gem ? [...r.of, r.gem] : r.of).join('  +  '); }
    static say(stats) { return shorts.map((s, i) => stats[i] ? `${stats[i]} ${s}` : '').filter(Boolean).join(', '); }
    /** The gem's things at a level (0: any) that fit the words; the words that are the gem's own fit them all. */
    makes(g, text, level) { const left = split(text).filter(w => !has(g.about, w)); return g.makes.filter(r => (!level || r.level === level) && left.every(w => has(r.name, w) || r.of.some(o => has(o, w)))); }
    static most(g, stat, level) { return Math.max(0, ...g.makes.filter(r => !level || r.level === level).map(r => stat === Hits ? r.proc ? 1 : 0 : g.name ? gives(r)[stat] : 0)); }
    /** By craft, then A to Z; with a stat, the most of it first. */
    search(text, craft = -1, stat = -1, level = 0) {
      const some = this.gems.filter(g => (craft < 0 || g.craft === craft) && (stat < 0 || Crafts.most(g, stat, level) > 0)).map(g => ({ g, makes: this.makes(g, text, level) })).filter(p => p.makes.length);
      return stat < 0 ? some : some.sort(sort(p => CraftNames[p.g.craft], p => -Crafts.most(p.g, stat, level), p => p.g.name));
    }
    /** What the gem adds to these things, of the highest level among them: "14 to 35 STR". */
    static sum(makes) {
      const high = Math.max(...makes.map(r => r.level)), top = makes.filter(r => r.level === high), parts = [];
      for (let i = 0; i < Hits; i++) {
        const n = top.map(r => gives(r)[i]).filter(Boolean); if (n.length * 2 <= top.length) continue;
        const a = Math.min(...n), b = Math.max(...n); parts.push((a === b ? a : `${a} to ${b}`) + ' ' + shorts[i]);
      }
      const p = E.uniq(top.map(r => r.proc).filter(Boolean)); if (p.length) parts.push(p.slice(0, 2).join(' or ') + ' each hit');
      return parts.join(', ');
    }
  }

  /* ---- masteries ---- */
  const Kinds = ['General', 'Racial', 'Archetype', 'Class', 'Master Class'], kindOrder = [3, 4, 1, 2, 0];
  const needs = m => {
    if (!m) return '';
    const say = (t, and) => t.split(/[,|]/).map(p => p.replace(/:/g, ' ')).join(and);
    return 'needs ' + m.split(';').map(p => { const x = p.split('@'); return x.length === 2 ? `${say(x[0], x[0].includes('|') ? ' or ' : ', ')} for ${E.names(+x[1], E.Classes, 'All classes')}` : say(p, ', '); }).join(', ');
  };
  /** How many letters off one word is from another. */
  const off = (a, b) => {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i ? j ? 0 : i : j));
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  };
  const inMask = (list, mask) => list.filter((_, i) => mask >> i & 1);
  class Masteries {
    constructor(rows) {
      const people = rows.people.map(p => p[0]), cms = rows.cms.filter(m => !m.e.includes('OnlyFor')), ids = new Set(cms.map(m => m.i));
      this.quests = rows.quests; this.ranks = new Map(); this.spells = new Map(); const all = [];
      const quest = q => this.quests[q].n + ' ' + people[this.quests[q].g];
      for (const s of rows.spells) {
        const from = (s.m || []).filter(m => ids.has(m)), told = saying(s.t, s.d || '');
        const e = { id: s.i, name: s.n, level: s.l, own: s.l, classes: s.c, races: AllRaces, text: told, story: story(s.t, s.d || ''), linked: [], alone: !!(s.b || s.v || s.q || s.f), row: s, from };
        this.spells.set(s.i, e); all.push(e);
      }
      for (const m of cms) {
        const e = {
          id: m.i, name: m.n, level: m.l, classes: m.c, races: m.r, kind: m.k, points: m.o, parent: ids.has(m.p) ? m.p : 0, wants: m.w, text: m.t.replace(/\uFFFD/g, ' ').trim(), adds: effects(m.e), guess: !!m.y, linked: [], mastery: true,
          facts: [m.s > 0 ? `after ${num(m.s)} points spent` : '', needs(m.m), m.x ? (m.x.includes(';') ? 'needs the spells ' : 'needs the spell ') + m.x.replace(/; /g, ', ') : ''].filter(Boolean),
          quests: m.q.filter(q => this.quests[q]), takes: (m.z || []).map(z => ({ name: z[0], level: z[1], which: z[2].map(i => this.spells.get(i)).filter(Boolean) }))
        };
        this.ranks.set(m.i, e); all.push(e);
        for (const a of m.a) { const s = this.spells.get(a); if (s) { e.linked.push(s); s.linked.push(e); } }
      }
      const kindOf = new Map(cms.map(m => [m.i, m.k]));
      for (const e of all) {
        if (!e.mastery && e.linked.length && !e.alone) e.level = Math.max(e.level, Math.min(...e.linked.map(m => m.level)));
        if (e.text === '' || e.text === 'A spell.') { const says = e.linked.find(m => m.text); if (says) e.text = says.text; }
        const s = e.row, ways = s ? [s.b ? 'from the start' : '', s.v ? 'merchant' : '', s.q ? 'quest' : '', e.from.some(m => kindOf.get(m) !== 4) ? 'mastery' : '', e.from.some(m => kindOf.get(m) === 4) ? 'master class' : '', s.f ? 'drop' : ''].filter(Boolean).join(', ') || 'source not known' : e.kind === 4 ? 'master class' : 'mastery';
        e.words = [e.name, e.text, e.story || '', e.adds || '', s ? tags(s.t) : '', ...(s ? s.q || [] : e.quests).map(quest), ...(s ? (s.v || []).flatMap(v => v[1].map(p => people[p])) : []), ...(s ? (s.f || []).map(p => people[p]) : []),
          ...e.linked.map(l => l.name), ...(e.takes || []).map(t => t.name), ways, e.mastery ? Kinds[e.kind] : '', ...(e.classes === AllClasses ? [] : E.Classes.filter((_, c) => this.fits(e, c, -1))), ...(e.races === AllRaces ? [] : inMask(E.Races, e.races))].join(' ').toLowerCase();
      }
      const seen = new Set();
      this.spellList = all.filter(e => !e.mastery).sort(sort(e => e.level, e => e.name)).filter(e => { const k = [e.name, e.level, e.text, e.classes, e.row.s, e.row.p].join('|'); return !seen.has(k) && seen.add(k); });
      const groups = new Map();
      for (const e of all.filter(e => e.mastery).sort(sort(e => e.level, e => e.name))) { const n = e.name.replace(/ \d+$/, ''), k = [n, e.kind, e.classes, e.races].join('|'); if (!groups.has(k)) groups.set(k, { name: n, ranks: [] }); groups.get(k).ranks.push(e); }
      this.lines = [...groups.values()].map(g => {
        const ranks = g.ranks.sort(sort(e => e.level, e => e.id)), master = this.masterOf(ranks[0]);
        const line = { name: ranks.length > 1 ? g.name : ranks[0].name, kind: ranks[0].kind, ranks, first: ranks[0], master, points: ranks.reduce((n, r) => n + r.points, 0), words: [...ranks.flatMap(r => [r.words, ...r.linked.map(l => l.words)]), master ? master.name.toLowerCase() : ''].join(' ') };
        for (const r of ranks) r.line = line; return line;
      }).sort(sort(l => kindOrder.indexOf(l.kind), l => l.master && l.master.races === AllRaces ? 0 : 1, l => l.master ? l.master.name : '', l => l.master === l.first ? 0 : 1, l => l.first.level, l => l.name));
    }
    /** Whether this class and race can have it. What only masteries give is for those who can have one of them. */
    fits(e, cls, race) { return E.fits(e.classes, cls) && E.fits(e.races, race) && (e.mastery || !e.linked.length || e.alone || e.linked.some(m => this.fits(m, cls, race))); }
    masterOf(e) { if (e.kind !== 4) return null; for (let i = 0; i < 20 && e.parent; i++) { const up = this.ranks.get(e.parent); if (!up || up.kind !== 4) break; e = up; } return e; }
    /** The masteries; kind -1 for every kind. */
    search(text, cls = -1, race = -1, kind = -1, from = 1, to = 60) {
      const all = this.lines.filter(l => (kind < 0 || l.kind === kind) && l.ranks.some(r => r.level >= from && r.level <= to) && this.fits(l.first, cls, race));
      return Masteries.match(text, all);
    }
    /** The spells, by level; the same one listed twice is one. */
    spellSearch(text, cls = -1, race = -1, from = 1, to = 60) { return Masteries.match(text, this.spellList.filter(e => e.level >= from && e.level <= to && this.fits(e, cls, race))); }
    /** Every word somewhere in it, those with it in the name first. Where nothing has them, names a letter or two away. */
    static match(text, all) {
      const w = split(text).map(x => x.length > 4 && x.endsWith('s') && !x.endsWith('ss') ? x.slice(0, -1) : x); if (!w.length) return all;
      const found = all.filter(l => w.every(x => l.words.includes(x)));
      if (found.length) { const named = l => w.every(x => l.name.toLowerCase().includes(x)); return [...found.filter(named), ...found.filter(l => !named(l))]; }
      return all.filter(l => { const its = l.name.toLowerCase().split(/[ ':]/); return w.every(x => its.some(n => off(x, n) <= (x.length < 4 ? 0 : x.length < 7 ? 1 : 2))); });
    }
    /** The masteries to have bought first, the earliest first. */
    before(e, cls, race) {
      const all = [], add = of => {
        for (const g of [of.parent ? [of.parent] : [], ...of.wants]) {
          const any = g.map(i => this.ranks.get(i)).filter(Boolean), n = any.find(n => this.fits(n, cls, race)) || any[0];
          if (!n || n === e || all.includes(n)) continue;
          add(n); if (!all.includes(n)) all.push(n);
        }
      };
      add(e); return all;
    }
    /** What changes on buying a rank: what's lost beside what comes for it, and what only goes or only comes. */
    swaps(rank, cls, race) {
      let goes = rank.takes.filter(t => !t.which.length || t.which.some(s => E.fits(s.classes, cls) && E.fits(s.races, race))), comes = rank.linked.filter(s => E.fits(s.classes, cls)); const all = [];
      const pair = (g, c) => { all.push({ from: g, to: c }); goes = goes.filter(x => x !== g); comes = comes.filter(x => x !== c); };
      for (const g of [...goes]) if (goes.filter(o => o.level === g.level).length === 1) { const same = comes.filter(c => c.own === g.level); if (same.length === 1) pair(g, same[0]); }
      if (goes.length === 1 && comes.length === 1) pair(goes[0], comes[0]);
      all.push(...goes.map(g => ({ from: g, to: null })), ...comes.map(c => ({ from: null, to: c })));
      return all.sort(sort(s => s.from ? s.from.level : s.to.own));
    }
    /** What a master class opens up. */
    parts(line, cls, race) { return this.lines.filter(o => o !== line && line.master === line.first && o.master === line.first && this.fits(o.first, cls, race)); }
  }

  /* ---- weres, vampires and Were-Hunters ---- */
  const time = s => s >= 3600 ? one(s / 3600) + ' h' : s >= 120 ? one(s / 60) + ' min' : s + ' s';
  const Weres = {
    /** What a form adds and takes, stat by stat: "HP" is the most HP. */
    stats(s) { const o = {}; for (const m of (s.t || '').matchAll(/(Increase|Decrease) (Maximum HP|STR|STA|AGI|DEX|WIS|INT|CHA|AC) by (\d+)(?!%)/g)) o[m[2] === 'Maximum HP' ? 'HP' : m[2]] = (m[1] === 'Increase' ? 1 : -1) * +m[3]; return o; },
    cost(s) { return [s.p > 0 ? `${s.p} power` : '', s.u > 0 ? time(s.u) + ' cast' : '', s.r > 0 ? time(s.r) + ' recast' : ''].filter(Boolean).join('  \u00b7  '); },
    /** The game's line in plain words, with the vampires' blood said as a cost. */
    plain(s) {
      return saying(s.t).replace(/,? ?Reagent Unit of Blood x(\d+)( for [\w ]+)?$/, (_, n, t) => `${t || ''}, costs ${n} blood`).replace(/([+-]\d+) (\w+)%/g, '$1% $2').replace(/, (\d+)min (\d+)sec$/, ' for $1 min $2 s')
        .replace(/summons Unit of Blood/g, 'gives you a Unit of Blood').replace(/^[, ]+/, '');
    },
    /** A beast's forms, the weakest first: the one its change gives, then its masteries'. */
    forms(p) {
      const change = p.quests.find(q => q.role === 'change');
      return [...change.gives.flatMap(g => g[1]).map(s => ({ how: 'the change itself', level: change.l, form: s })), ...p.forms.flatMap(m => (m.a || []).map(s => ({ how: `mastery, ${m.o} points${m.p ? ', after rank 1' : ''}`, level: m.l, form: s })))];
    },
    /** Kills until a standing is reached, and the hand-ins in them. */
    until(p, standing, perSet, tails = 4) { for (let n = 1; n < 10000; n++) { const sets = Math.floor(n * p.drop / tails); if (n * p.kill + sets * perSet >= standing) return [n, sets]; } return [0, 0]; },
    say([who, least, most]) { return most !== null && most !== undefined ? least <= -2000 ? `offered until ${num(most)} with ${who}` : `offered from ${num(least)} to ${num(most)} with ${who}` : least <= 0 ? '' : `needs ${num(least)} standing with ${who}`; },
    questFor(q, cls) { return (cls < 0 ? q.ids[0] : q.ids.find(i => i[1] >> cls & 1) || q.ids[0])[0]; }
  };
  return { az, sort, cap, saying, story, effects, CraftNames, CraftStats, Crafts, Kinds, Masteries, Weres };
});
