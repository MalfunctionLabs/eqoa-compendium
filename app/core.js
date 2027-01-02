/* EQOA Companion App, browser version: the rules, with no page in them.
   Copyright (C) 2026-2027 Malfunction Labs. GNU AGPL v3 or later: see LICENSE.txt and NOTICE.txt.
   Carried over from the Windows app's C# (QuestBook, FactionBook, ItemBook, Lands). Tests: app/tests/core.test.mjs */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.EQOA = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const Classes = ['Warrior', 'Ranger', 'Paladin', 'Shadowknight', 'Monk', 'Bard', 'Rogue', 'Druid', 'Shaman', 'Cleric', 'Magician', 'Necromancer', 'Enchanter', 'Wizard', 'Alchemist'];
  const Races = ['Human', 'Elf', 'Dark Elf', 'Gnome', 'Dwarf', 'Troll', 'Barbarian', 'Halfling', 'Erudite', 'Ogre'];
  const Worlds = ['Tunaria', 'Rathe Mountains', 'Odus', 'Lavastorm Mountains', 'Plane of Sky', 'Zaoran Plateau'];
  const Side = 2000;
  const by = (...keys) => (a, b) => { for (const k of keys) { const x = k(a), y = k(b); if (x < y) return -1; if (x > y) return 1; } return 0; };
  const uniq = a => [...new Set(a)];
  const plain = s => s.toLowerCase().replace(/['`\u2019]/g, '').replace(/[^\p{L}\p{Nd}]/gu, ' ');
  const words = s => plain(s).split(' ').filter(Boolean);
  const fits = (mask, n) => n < 0 || (mask >> n & 1) !== 0;
  /** "All classes", or their names, A to Z. */
  const names = (mask, list, all) => list.every((_, i) => mask >> i & 1) ? all : list.filter((_, i) => mask >> i & 1).sort().join(', ');

  /* ---- places ---- */
  class Lands {
    constructor(lands, levels) {
      this.named = new Map(lands.lands.map(l => [l[0] + ',' + l[1] + ',' + l[2], l[3]]));
      this.list = lands.lands; this.towns = lands.towns; this.levels = levels;
    }
    static cell(x, z) { return [Math.floor(x / Side), Math.floor(z / Side)]; }
    static square(x, z) { const [c, r] = Lands.cell(x, z); return (c >= 1 && c <= 26 ? String.fromCharCode(64 + c) : '') + (r >= 0 ? r + 1 : ''); }
    name(w, x, z) { const [c, r] = Lands.cell(x, z); return this.named.get(w + ',' + c + ',' + r) || ''; }
    /** Its town, or off by itself the land and its square, or nothing. */
    called(w, x, z, town) { if (town) return town; const n = this.name(w, x, z); return n ? `${n} (${Lands.square(x, z)})` : ''; }
  }

  /* ---- quests ---- */
  class Quests {
    constructor(rows, lands) {
      this.lands = lands; this.items = rows.items; this.all = rows.quests; this.byId = new Map(this.all.map(q => [q.i, q])); this.next = new Map();
      for (const q of this.all) for (const a of uniq((q.a || []).flat())) { if (!this.next.has(a)) this.next.set(a, []); this.next.get(a).push(q); }
      const item = i => this.items[i] ? this.items[i][0] : '';
      const inside = g => !g ? [] : [...(g.i || []).map(i => item(i[0])), ...(g.s || []), ...Object.values(g.c || {}).concat(g.o || []).flatMap(inside)];
      for (const q of this.all) {
        const s = q.s || [], places = [...(q.p || []), ...s.flatMap(x => (x.p || []).slice(0, 3))];
        q._name = plain(q.n);
        q._who = plain(uniq([q.g, ...s.map(x => x.w || '')]).join(' '));
        q._things = plain(uniq([...s.flatMap(x => [...(x.i || []).map(i => item(i[0])), ...inside(x.g)]), ...(q.m || [])]).join(' '));
        q._needs = plain(uniq(s.flatMap(x => (x.i || []).map(i => item(i[0])))).join(' '));
        q._gives = plain(uniq([...s.flatMap(x => inside(x.g)), ...(q.m || [])]).join(' '));
        q._towns = plain(uniq(places.flatMap(p => [p[3], lands.name(p[0], p[1], p[2])])).join(' '));
        q._all = [q._name, q._who, q._things, plain(q.o || ''), plain(s.map(x => x.j || '').join(' ')), q._towns].join(' ');
      }
    }
    /** The words of one part of a quest: its name, people, places, what it needs or gives; with no part, of all of it. */
    in(q, look) { return { name: q._name, person: q._who, place: q._towns, needs: q._needs, gives: q._gives }[look] ?? q._all; }
    /** "Starts in Blakedown (E9), goes to Mayfly Glade (E10)". Of many places a step has, the nearest to who gives it. */
    where(q) {
      const called = p => p ? this.lands.called(p[0], p[1], p[2], p[3] || '') : '', home = (q.p || [])[0], start = called(home), to = [];
      const far = p => p[0] === home[0] ? Math.hypot(p[1] - home[1], p[2] - home[2]) : 1e9;
      for (const s of q.s || []) { const all = s.p || []; if (!all.length) continue; const t = called(home ? all.reduce((a, b) => far(b) < far(a) ? b : a) : all[0]); if (t && t !== start && !to.includes(t)) to.push(t); }
      const goes = to.length ? 'goes to ' + to.slice(0, 3).join(', ') + (to.length > 3 ? ` and ${to.length - 3} more` : '') : '';
      return start ? 'Starts in ' + start + (goes && ', ' + goes) : goes && 'G' + goes.slice(1);
    }
    rank(q, w) { const has = s => w.every(x => s.includes(x)); return !w.length || has(q._name) ? 0 : has(q._who) ? 1 : has(q._things) ? 2 : 3; }
    /** By name first, then who is in it, what it needs or gives, then what is said; each by level. */
    search(text, cls = -1, race = -1, from = 1, to = 60, look = '') {
      const w = words(text);
      return this.all.filter(q => q.l >= from && q.l <= to && fits(q.c, cls) && fits(q.r, race) && w.every(x => this.in(q, look).includes(x)))
        .map(q => ({ q, k: this.rank(q, w) })).sort(by(h => h.k, h => h.q.l, h => h.q.n)).map(h => h.q);
    }
  }

  /** The quests of `some` that lead one to the next, each chain together and in order; one that stands alone is a chain of one. */
  const lines = some => {
    const at = new Map(some.map((q, i) => [q.i, i])), top = some.map((_, i) => i), groups = new Map();
    const Top = i => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; };
    some.forEach((q, i) => { for (const a of (q.a || []).flat()) if (at.has(a)) top[Top(at.get(a))] = Top(i); });
    some.forEach((q, i) => { const t = Top(i); if (!groups.has(t)) groups.set(t, []); groups.get(t).push(q); });
    return [...groups.values()].map(g => {
      const all = g.sort(by(q => q.l, q => q.i)), ids = new Set(all.map(q => q.i)), before = new Map(all.map(q => [q.i, uniq((q.a || []).flat()).filter(a => ids.has(a))])), after = new Map(), done = new Set(), line = [];
      for (const q of all) for (const b of before.get(q.i)) { if (!after.has(b)) after.set(b, []); after.get(b).push(q); }
      for (const start of all) {
        if (before.get(start.i).length) continue;
        const todo = [start];
        while (todo.length) {
          const q = todo.pop(); if (done.has(q.i) || !before.get(q.i).every(b => done.has(b))) continue;
          done.add(q.i); line.push(q); todo.push(...[...(after.get(q.i) || [])].sort(by(n => -n.l, n => -n.i)));
        }
      }
      return [...line, ...all.filter(q => !done.has(q.i))];
    });
  };

  /* ---- factions ---- */
  const word = at => at < -700 ? 'Aggressive' : at <= -350 ? 'Dubious' : at < -150 ? 'Cautious' : at < 151 ? 'Neutral' : at < 350 ? 'Friendly' : at < 700 ? 'Warm' : 'Allied';
  /** Kills, or hand-ins, from one standing to another. */
  const takes = (from, to, each) => each <= 0 || to <= from ? 0 : Math.ceil((to - from) / each);
  /** What a new character starts at: the row that names the most of its race, class and home city. */
  const begins = (f, race, cls, home) => {
    home = race !== 0 ? 0 : home === 2 ? 2 : 1;
    let best = -1, at = f.d || 0;
    for (const s of f.st || []) {
      if (s[0] >= 0 && s[0] !== race || s[1] >= 0 && s[1] !== cls || s[2] >= 0 && s[2] !== home) continue;
      const a = s[0] >= 0 ? 1 : 0, b = s[1] >= 0 ? 1 : 0, c = s[2] >= 0 ? 1 : 0, rank = (a + b + c) << 3 | a << 2 | b << 1 | c;
      if (rank > best) { best = rank; at = s[3]; }
    }
    return Math.min(2000, Math.max(-2000, at));
  };
  class Factions {
    constructor(rows) {
      this.date = rows.date; this.all = rows.factions; this.kills = rows.kills; this.moving = new Map();
      this.all.forEach((f, i) => { f.id = i; f.counts = (f.who || 0) > 0 || (f.asks || []).length > 0; });
      for (const k of this.kills) for (const m of k[2]) { if (!this.moving.has(m[0])) this.moving.set(m[0], []); this.moving.get(m[0]).push(k); }
    }
    /** Where kills raise a faction (or lower it), square by square, best first. */
    grounds(f, up = true, low = 0, high = 999) {
      const at = new Map();
      for (const k of this.moving.get(f.id) || []) {
        const worth = k[2].find(m => m[0] === f.id)[1];
        if (worth > 0 !== up) continue;
        for (const s of k[1]) {
          if (s[5] < low || s[4] > high) continue;
          const key = [s[0], ...Lands.cell(s[1], s[2]), worth].join();
          if (!at.has(key)) at.set(key, { by: worth, l: [] });
          at.get(key).l.push([k, s]);
        }
      }
      return [...at.values()].map(({ by: worth, l }) => {
        const most = l.reduce((a, b) => b[1][3] > a[1][3] ? b : a)[1], costs = new Map(), named = new Map();
        for (const [k, s] of l) {
          for (const m of k[2]) if (m[0] !== f.id && m[1] < 0) { const c = costs.get(m[0]) || { f: this.all[m[0]], by: 0, n: 0 }; c.by = Math.min(c.by, m[1]); c.n++; costs.set(m[0], c); }
          const n = k[0].toLowerCase(), o = named.get(n) || { name: k[0], many: 0 }; o.many += s[3]; named.set(n, o);
        }
        return {
          by: worth, world: most[0], x: most[1], z: most[2], many: l.reduce((n, a) => n + a[1][3], 0), low: Math.min(...l.map(a => a[1][4])), high: Math.max(...l.map(a => a[1][5])),
          names: [...named.values()].sort(by(n => -n.many, n => n.name.toLowerCase())).map(n => n.name),
          costs: [...costs.values()].map(c => ({ f: c.f, by: c.by, all: c.n === l.length })).sort(by(c => c.f.counts ? 0 : 1, c => c.by, c => c.f.n))
        };
      }).sort(by(g => -Math.abs(g.by) * g.many, g => -Math.abs(g.by), g => g.world, g => g.x));
    }
    find(text) {
      const w = text.toLowerCase().split(' ').filter(Boolean), t = text.trim().toLowerCase(), sort = n => n.startsWith('The ') ? n.slice(4) : n;
      return this.all.filter(f => (f.counts || t) && w.every(x => f.n.toLowerCase().includes(x))).sort(by(f => t && !f.counts ? 1 : 0, f => t && !f.n.toLowerCase().startsWith(t) ? 1 : 0, f => sort(f.n)));
    }
    creatures(text) {
      const t = text.trim().toLowerCase(); if (t.length < 2) return [];
      const got = new Map();
      for (const k of this.kills) { const n = k[0].toLowerCase(); if (n.includes(t)) { if (!got.has(n)) got.set(n, { name: k[0], rows: [] }); got.get(n).rows.push(k); } }
      return [...got.values()].sort(by(c => c.name.toLowerCase()));
    }
  }

  /* ---- items ---- */
  const Short = ['STR', 'STA', 'AGI', 'DEX', 'WIS', 'INT', 'CHA', 'HP', 'power', 'HP regen', 'power regen', 'AC', 'poison resist', 'disease resist', 'fire resist', 'cold resist', 'lightning resist', 'arcane resist'];
  const Stats = ['Strength', 'Stamina', 'Agility', 'Dexterity', 'Wisdom', 'Intelligence', 'Charisma', 'HP', 'Power', 'HP regen', 'Power regen', 'Armor (AC)', 'Poison resist', 'Disease resist', 'Fire resist', 'Cold resist', 'Lightning resist', 'Arcane resist', 'Weapon damage'];
  const Attacks = ['', 'One-handed slashing', 'Two-handed slashing', 'One-handed blunt', 'Two-handed blunt', 'One-handed piercing', 'Two-handed piercing', 'Bow', '', 'Crossbow', 'Throwing'];
  const Worn = { 0: 'Not worn', 1: 'Head', 2: 'Robe', 3: 'Ears', 4: 'Neck', 5: 'Chest', 6: 'Wrist (bracelet)', 7: 'Forearms (bracers)', 8: 'Fingers', 9: 'Waist', 10: 'Legs', 11: 'Feet', 12: 'Main hand', 13: 'Shield', 14: 'Either hand', 15: 'Two-handed', 16: 'Bow or thrown', 18: 'Held item', 19: 'Hands', 20: 'Fishing', 21: 'Fishing', 22: 'Crafting tool', 23: 'Crafting tool', 24: 'Crafting tool', 25: 'Crafting tool', 28: 'Back (cape)' };
  const OneHanded = 'One-handed weapon', TwoHanded = 'Two-handed weapon';
  const Slots = uniq([...Object.values(Worn).filter(s => !['Main hand', 'Either hand', 'Two-handed'].includes(s)), OneHanded, TwoHanded]);
  const letter = /[\p{L}\p{Nd}]/u;
  /** A word of the text starts with it: a ring is no earring. */
  const starts = (text, w) => { text = text.toLowerCase(); for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (i === 0 || !letter.test(text[i - 1])) return true; return false; };
  const has = (text, w) => starts(text, w) || text.includes("'") && starts(text.replace(/'/g, ''), w);
  class Items {
    constructor(rows) {
      this.who = rows.who; this.says = rows.says;
      this.all = rows.items.map((r, id) => ({ id, name: r[0], level: r[1], slot: r[2], classes: r[3], races: r[4], damage: r[5], attack: r[6], range: r[7], flags: r[8], stats: r[9], text: r[10], from: r[11], base: r[12] === null ? -1 : r[12], price: r[13], stack: r[14] }));
      for (const i of this.all) { i.where = Worn[i.slot] || 'Not worn'; i.weapon = Attacks[i.attack] || ''; i.known = i.base >= 0 || Object.keys(i.from).some(k => k !== 'n'); }
    }
    static stat(i, n) { return n === 18 ? i.damage : i.stats[n] || 0; }
    static say(i) { return [i.damage > 0 ? i.damage + ' damage' : '', ...Short.map((s, n) => i.stats[n] ? i.stats[n] + ' ' + s : '')].filter(Boolean).join(', '); }
    search(text, cls = -1, slot = '', stat = -1, upTo = 0) {
      const w = text.toLowerCase().split(/[ ,():-]+/).map(x => x.replace(/'/g, '')).filter(Boolean), who = w.map(x => this.who.map(p => has(p[0], x))), hits = [];
      for (const i of this.all) {
        if (!(cls < 0 || !i.classes || i.classes >> cls & 1) || upTo > 0 && i.level > upTo || stat >= 0 && Items.stat(i, stat) <= 0) continue;
        if (slot && !(slot === OneHanded ? i.slot === 12 || i.slot === 14 : slot === TwoHanded ? i.slot === 15 : i.where === slot)) continue;
        let name = true, all = true;
        for (let n = 0; n < w.length && all; n++) {
          if (has(i.name, w[n])) continue;
          name = false;
          all = has(i.weapon, w[n]) || i.slot > 0 && has(i.where, w[n]) || ['s', 'd'].some(k => (i.from[k] || []).some(p => who[n][p]));
        }
        if (all) hits.push({ i, how: !i.known ? 2 : name ? 0 : 1 });
      }
      return hits.sort(by(h => h.how, h => stat >= 0 ? -Items.stat(h.i, stat) : upTo > 0 ? -h.i.level : 0, h => h.i.name.toLowerCase(), h => -h.i.level));
    }
  }

  /* ---- bestiary: every creature by name (BestiaryBook) ---- */
  const upper = s => s.toUpperCase(), bare = n => n.replace(/^(a|an|the) /i, '');
  class Bestiary {
    constructor(rows) {
      this.date = rows.date;
      this.all = rows.all.map(b => ({ name: b[0], low: b[1], high: b[2], many: b[3], undead: !!(b[4] & 1), rare: !!(b[4] & 2), guard: !!(b[4] & 4), onlyRare: !!(b[4] & 8), faction: b[5] < 0 ? '' : rows.factions[b[5]].replace(/`/g, "'"), land: b[6] < 0 ? '' : rows.lands[b[6]], at: b[7], places: b[8], percent: b[9], _key: upper(b[0]), _sort: upper(bare(b[0])) }));
      this.named = new Map(); for (const b of this.all) if (!this.named.has(b._key)) this.named.set(b._key, b);
    }
    get(name) { return this.named.get(upper(name)); }
    /** Kind: '' every kind, undead, rare, guard, or folk: not guards. Those whose name begins with the words first; then by level where levels are asked for, else A to Z. */
    find(text, low = 0, high = 999, world = -1, kind = '') {
      const t = upper(text.trim().replace(/[`\u2019]/g, "'")), w = t.split(' ').filter(Boolean), byLevel = low > 0 && !w.length;
      return this.all.filter(b => b.high >= low && b.low <= high && (world < 0 || b.at.some(s => s[0] === world)) && (kind === 'folk' ? !b.guard : !kind || b[kind]) && w.every(x => b._key.includes(x)))
        .sort(by(b => w.length && !b._sort.startsWith(t) ? 1 : 0, b => byLevel ? b.low : 0, b => byLevel ? b.high : 0, b => b._sort));
    }
    /** What it is known to drop by its own name, lowest level first. */
    drops(b, items) {
      const who = new Set(items.who.flatMap((p, n) => upper(p[0]) === b._key ? [n] : [])), seen = new Set();
      return !who.size ? [] : items.all.filter(i => (i.from.d || []).some(n => who.has(n)) && !seen.has(upper(i.name)) && seen.add(upper(i.name))).sort(by(i => i.level, i => upper(i.name)));
    }
    /** What a kill moves, the rows with the most of it up first; in each, what goes up first, the most first. */
    static moves(b, factions) {
      const up = k => k[1].reduce((n, s) => n + s[3], 0);
      return factions.kills.filter(k => upper(k[0]) === b._key).sort(by(k => -up(k))).map(k => ({ at: k[1], moves: [...k[2]].sort(by(m => m[1] > 0 ? 0 : 1, m => -Math.abs(m[1]))) }));
    }
  }

  /** "3 days", "7 to 11 hours", "30 minutes". */
  const span = (s, unit) => { const n = (v, one, many) => +v.toFixed(1) + (unit ? v === 1 ? one : many : ''); return s >= 86400 ? n(s / 86400, ' day', ' days') : s >= 3600 ? n(s / 3600, ' hour', ' hours') : Math.floor(s / 60) + (unit ? ' minutes' : ''); };
  const timer = r => !r || !r[0] ? '' : r[1] > r[0] ? span(r[0], false) + ' to ' + span(r[1], true) : span(r[0], true);

  return { Classes, Races, Worlds, Side, Stats, Slots, Lands, Quests, lines, Factions, Items, Bestiary, by, uniq, plain, words, fits, names, word, takes, begins, timer };
});
