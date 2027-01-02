/* EQOA Companion App, browser version: the screens. The rules are in core.js.
   Copyright (C) 2026-2027 Malfunction Labs. GNU AGPL v3 or later: see LICENSE.txt and NOTICE.txt. */
(function () {
  'use strict';
  const E = EQOA, V = '1.0.55', $ = id => document.getElementById(id), main = $('main');
  const num = n => Number(n).toLocaleString('en-US');

  /* All text from the data goes in as text, never as HTML. */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
      else if (k === 'class') e.className = v; else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
    return e;
  }
  const btn = (text, go, cls) => h('button', { type: 'button', class: cls, on: { click: go } }, text);
  const part = (title, ...kids) => { const k = kids.flat(9).filter(Boolean); return k.length ? [h('h3', {}, title), ...k] : []; };

  /* ---- what the visitor chose, kept in this browser only ---- */
  const key = 'eqoa-companion';
  let me = { race: -1, cls: -1, home: 1, raids: {}, standing: {}, layers: ['towns', 'zones'] };
  try { me = { ...me, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch (_) { /* private window, or blocked: nothing is kept */ }
  const keep = () => { try { localStorage.setItem(key, JSON.stringify(me)); } catch (_) { /* as above */ } };

  /* ---- data, each file once and only when a tab needs it ---- */
  const got = {};
  const json = n => got[n] ||= fetch(`data/${n}.json?v=${V}`).then(r => { if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.json(); }).catch(e => { delete got[n]; throw e; });
  const book = {};
  const once = (n, make) => book[n] ||= make().catch(e => { delete book[n]; throw e; });
  const lands = () => once('lands', async () => new E.Lands(await json('lands'), await json('levels')));
  const quests = () => once('quests', async () => { const l = await lands(); return new E.Quests(await json('quests'), l); });
  const factions = () => once('factions', async () => new E.Factions(await json('factions')));
  const items = () => once('items', async () => new E.Items(await json('items')));
  let L; // the lands, loaded before any tab is drawn

  const go = (...to) => { location.hash = to.map(encodeURIComponent).join('/'); };
  const show = (name, p) => btn('Show on map', () => go('map', p[0], Math.round(p[1]), Math.round(p[2]), name), 'go');
  const at = p => L.called(p[0], p[1], p[2], p[3] || '') || E.Worlds[p[0]] || '';
  const place = (name, p) => E.Worlds[p[0]] ? [h('span', { class: 'dim' }, at(p)), ' ', show(name, p)] : null;
  const questLink = (Q, id, extra) => { const q = Q.byId.get(id); return q ? h('li', {}, btn(q.n, () => go('quests', id), 'link'), h('span', { class: 'dim' }, ` level ${q.l}`), extra ? ' ' : '', extra) : null; };
  const levels = (a, b) => a === b ? `level ${a}` : `level ${a} to ${b}`;

  /** A list on one side and what was clicked on the other; on a phone, one at a time. */
  function lister({ bar, detail, hint }) {
    const list = h('div', { class: 'list' }), side = h('div', { class: 'detail' }, h('p', { class: 'dim' }, hint)), split = h('div', { class: 'split' }, list, side);
    main.replaceChildren(h('div', { class: 'bar' }, bar), split);
    let rows = [], head = '', shown = 0, current = null;
    const more = () => {
      list.querySelector('.more')?.remove();
      for (const r of rows.slice(shown, shown + 150)) list.append(r.heading ? h('h3', {}, r.heading) : h('button', { type: 'button', class: 'row', 'data-id': r.id, 'aria-current': r.id !== undefined && String(r.id) === current ? 'true' : null, on: { click: r.act || (() => go(r.tab, r.id)) } }, h('i', {}, r.level || ''), h('b', {}, r.name), r.cost ? h('small', { class: 'pay' }, `Takes ${num(r.cost)} tunar`) : '', r.text ? h('small', {}, r.text) : ''));
      shown += 150;
      if (shown < rows.length) list.append(btn(`Show more (${num(rows.length - shown)} left)`, more, 'more'));
    };
    return {
      fill(r, text, stay) { const was = list.scrollTop, upto = shown; rows = r; head = text; shown = 0; list.replaceChildren(h('p', { role: 'status' }, head)); more(); while (stay && shown < upto && shown < rows.length) more(); list.scrollTop = stay ? was : 0; },
      open(id) {
        current = id === undefined ? null : String(id);
        for (const b of list.querySelectorAll('.row')) b.dataset.id === current ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
        split.classList.toggle('open', current !== null);
        side.replaceChildren(...(current === null ? [h('p', { class: 'dim' }, hint)] : [btn('\u2190 Back to the list', () => go(tab), 'back'), ...[detail(current)].flat(9).filter(Boolean)]));
        side.scrollTop = 0;
      }
    };
  }
  const soon = f => { let t; return () => { clearTimeout(t); t = setTimeout(f, 180); }; };
  const field = (label, f) => h('input', { type: 'search', placeholder: label, 'aria-label': label, autocomplete: 'off', on: { input: soon(f) } });
  const number = (label, value, f) => { const i = h('input', { type: 'number', min: 1, max: 99, value, 'aria-label': label, on: { input: soon(f) } }); return i; };
  const pick = (label, names, value, f) => h('select', { 'aria-label': label, on: { change: f } }, names.map(([v, n]) => h('option', { value: v, selected: String(v) === String(value) }, n)));
  const level = (i, other) => Math.min(99, Math.max(1, parseInt(i.value, 10) || other));
  const yours = () => me.cls < 0 && me.race < 0 ? '' : ' for your ' + [me.race < 0 ? '' : E.Races[me.race], me.cls < 0 ? '' : E.Classes[me.cls]].filter(Boolean).join(' ');

  /* ---- quests ---- */
  async function questTab() {
    const Q = await quests(), I = Q.items;
    const text = field('Search quests: a name, a person, an item, a place', () => fill()), from = number('From level', 1, () => fill()), to = number('To level', 60, () => fill());
    const one = l => (l || []).map(i => (i[1] > 1 ? i[1] + ' ' : '') + (I[i[0]] ? I[i[0]][0] + (I[i[0]][1] ? ` (${I[i[0]][1]})` : '') : 'something')).join(', ');
    const prize = g => {
      if (!g) return [];
      const out = [one(g.i), (g.s || []).length ? 'Spell: ' + g.s.join(', ') : '', g.t ? h('span', { class: 'pay' }, num(g.t) + ' tunar') : '', g.x ? num(g.x) + ' XP' : '', (g.f || '').replace(/`/g, "'")].filter(Boolean).map(t => h('li', {}, t));
      for (const [c, p] of Object.entries(g.c || {})) if (me.cls < 0 || +c === me.cls) { const k = prize(p); if (k.length) out.push(h('li', {}, (E.Classes[c] || 'Class') + ':', h('ul', {}, k))); }
      const pick = (g.o || []).map(prize).filter(k => k.length);
      if (pick.length) out.push(h('li', {}, 'Your choice of:', h('ul', {}, pick)));
      return out;
    };
    const wide = new Set(); let paths = false;
    const modes = [['By level', false], ['Quest paths', true]].map(([n, p]) => { const b = btn(n, () => { paths = p; modes.forEach(m => m.setAttribute('aria-pressed', m === b)); fill(); }); b.setAttribute('aria-pressed', p === paths); return b; });
    const ui = lister({
      hint: 'Click a quest to see every step, what it needs and what it gives.',
      bar: [text, h('label', {}, 'Level', from), h('label', {}, 'to', to), ...modes],
      detail(id) {
        const q = Q.byId.get(+id); if (!q) return h('p', {}, 'There is no such quest.');
        const before = (q.a || []).map(g => h('li', {}, g.map((a, n) => [n ? ' or ' : '', Q.byId.has(a) ? btn(Q.byId.get(a).n, () => go('quests', a), 'link') : 'another quest'])));
        return [
          h('h2', {}, q.n),
          h('p', { class: 'dim' }, [`Level ${q.l}`, E.names(q.c, E.Classes, 'All classes'), E.names(q.r, E.Races, 'All races'), q.again ? 'Can be done again' : ''].filter(Boolean).join('  \u00b7  ')),
          q.g ? h('p', {}, 'From ', h('b', {}, q.g), ' ', (q.p || []).slice(0, 4).map(p => place(q.g, p))) : '',
          part('First do', before.length ? h('ul', {}, before) : ''),
          q.o ? h('p', { class: 'said' }, q.o) : '',
          part('Steps', (q.s || []).length ? h('ol', {}, q.s.map(s => h('li', {}, s.j || [s.k, s.w].filter(Boolean).join(': '),
            s.t ? h('div', { class: 'pay' }, `Costs ${num(s.t)} tunar`) : '', (s.i || []).length ? h('div', { class: 'dim' }, 'Needs: ' + one(s.i)) : '', s.a ? h('div', {}, 'Answer: ', h('b', {}, s.a)) : '',
            (s.p || []).slice(0, 2).map(p => h('div', {}, place(s.w || q.n, p))), (k => k.length ? h('div', { class: 'good' }, 'Gives:', h('ul', {}, k)) : '')(prize(s.g))))) : ''),
          part('Lets you buy', (q.m || []).length ? h('p', {}, q.m.join(', ')) : ''),
          part('Leads to', Q.next.has(q.i) ? h('ul', {}, Q.next.get(q.i).map(n => questLink(Q, n.i))) : '')
        ];
      }
    });
    function fill(stay) {
      const f = Q.search(text.value, me.cls, me.race, level(from, 1), level(to, 60)), w = E.words(text.value), part = new Map(), rows = [];
      // the paths: quests that lead one to the next, whole whatever the levels asked for
      let lines = E.lines(Q.search('', me.cls, me.race)).filter(l => l.length >= 3);
      for (const l of lines) l.forEach((q, n) => part.set(q.i, [n, l]));
      const one = q => { const p = part.get(q.i); rows.push({ tab: 'quests', id: q.i, level: q.l, name: q.n, cost: (q.s || []).reduce((n, s) => n + (s.t || 0), 0), text: [[q.g, q.p && q.p[0] ? at(q.p[0]) : ''].filter(Boolean).join(', '), p ? p[0] ? `Part ${p[0] + 1} of ${p[1].length}, after ${p[1][p[0] - 1].n}` : `Part 1 of ${p[1].length}` : ''].filter(Boolean).join('  \u00b7  ') }); };
      if (paths) {
        const asked = new Set(f), low = l => Math.min(...l.map(q => q.l));
        lines = lines.filter(l => l.some(q => asked.has(q))).sort(E.by(low, l => l[0].n));
        for (const l of lines) { const a = low(l), b = Math.max(...l.map(q => q.l)); rows.push({ heading: `Path: ${l[0].n}  \u00b7  ${a === b ? 'level ' + a : `levels ${a} to ${b}`}  \u00b7  ${l.length} quests in order` }); l.forEach(one); }
        ui.fill(rows, lines.length ? `${num(lines.length)} quest path${lines.length === 1 ? '' : 's'}${yours()}.${me.cls < 0 || me.race < 0 ? ' Choose your race and class at the top to see only your own.' : ''}` : 'No quest path fits this. \u201cBy level\u201d lists single quests too.'); return;
      }
      if (w.length) {
        const found = ['In the quest\u2019s name', 'By who is in it', 'By what it needs or gives', 'In what is said'], ranks = f.map(q => Q.rank(q, w)), many = new Set(ranks).size > 1;
        f.forEach((q, n) => { if (many && ranks[n] !== ranks[n - 1]) rows.push({ heading: found[ranks[n]] + ', by level' }); one(q); });
      } else {
        // one quest that many people give (a trade taught in every town) is one row until it's clicked
        const key = q => q.l + ' ' + q.n, same = new Map(); let l = 0;
        for (const q of f) if (!part.has(q.i)) { if (!same.has(key(q))) same.set(key(q), []); same.get(key(q)).push(q); }
        const fold = q => !part.has(q.i) && same.get(key(q)).length >= 3, order = q => part.get(q.i);
        for (const q of [...f].sort(E.by(q => q.l, q => fold(q) ? 1 : 0, q => order(q) ? order(q)[1][0].n : '~', q => order(q) ? order(q)[0] : 0, q => q.n))) {
          if (q.l !== l) rows.push({ heading: 'Level ' + (l = q.l) });
          if (fold(q)) {
            const k = key(q), all = same.get(k), open = wide.has(k);
            if (q === all[0]) { const towns = E.uniq(all.map(o => o.p && o.p[0] ? at(o.p[0]) : '').filter(Boolean)).sort(); rows.push({ level: q.l, name: `${open ? '\u25b4' : '\u25be'} ${q.n}`, text: `${all.length} people give it. ${open ? 'Click to close.' : 'In ' + towns.slice(0, 8).join(', ') + (towns.length > 8 ? ` and ${towns.length - 8} more` : '')}`, act: () => { open ? wide.delete(k) : wide.add(k); fill(true); } }); }
            if (!open) continue;
          }
          one(q);
        }
      }
      ui.fill(rows, f.length ? `${num(f.length)} quest${f.length === 1 ? '' : 's'}${yours()}` : `No quests found${yours()}. Try fewer words or a wider level range.`, stay === true);
    }
    fill(); return ui;
  }

  /* ---- factions ---- */
  async function factionTab() {
    const F = await factions(), Q = await quests();
    const text = field('Search: a faction, or a creature you kill', () => fill()), low = number('Creatures from level', 1, () => ui.open(now)), high = number('Creatures to level', 99, () => ui.open(now));
    let now;
    const ground = (f, g, up) => h('li', {}, h('b', { class: up ? 'good' : 'bad' }, `${g.by > 0 ? '+' : ''}${g.by} a kill`), ' ', h('span', {}, `${levels(g.low, g.high)}, about ${Math.max(1, Math.round(g.many))} there: ${g.names.slice(0, 6).join(', ')}${g.names.length > 6 ? ` and ${g.names.length - 6} more` : ''}`),
      h('div', {}, place(g.names[0], [g.world, g.x, g.z])), up && g.costs.length ? h('div', { class: 'dim' }, 'Also costs you: ' + g.costs.slice(0, 5).map(c => `${c.f.n} (${c.all ? '' : 'some, '}${c.by})`).join(', ')) : '');
    const ui = lister({
      hint: 'Click a faction to see who belongs to it, where to raise it and where you lose it.',
      bar: [text, h('label', {}, 'Creatures level', low), h('label', {}, 'to', high)],
      detail(id) {
        now = id;
        if (id.startsWith('c:')) {
          const c = F.creatures(id.slice(2)).find(c => c.name.toLowerCase() === id.slice(2).toLowerCase()); if (!c) return h('p', {}, 'There is no such creature.');
          return [h('h2', {}, c.name), c.rows.map(k => [h('h3', {}, levels(Math.min(...k[1].map(s => s[4])), Math.max(...k[1].map(s => s[5])))), k[1].slice(0, 5).map(s => h('div', {}, place(c.name, s.slice(0, 3)))),
            h('ul', {}, [...k[2]].sort(E.by(m => -m[1])).map(m => h('li', {}, h('b', { class: m[1] > 0 ? 'good' : 'bad' }, (m[1] > 0 ? '+' : '') + m[1]), ' ', btn(F.all[m[0]].n, () => go('factions', m[0]), 'link'))))])];
        }
        const f = F.all[+id]; if (!f) return h('p', {}, 'There is no such faction.');
        const start = me.race < 0 || me.cls < 0 ? null : E.begins(f, me.race, me.cls, me.home), mine = me.standing[f.n];
        const a = level(low, 1), b = level(high, 99), up = F.grounds(f, true, a, b), down = F.grounds(f, false, a, b), best = up[0] ? up[0].by : 0;
        const sum = h('p', { role: 'status' });
        const tell = v => {
          const next = [[E.takes(v, 151, best), 'Friendly', 151], [E.takes(v, 350, best), 'Warm', 350], [E.takes(v, 700, best), 'Allied', 700]].filter(n => v < n[2]);
          sum.replaceChildren(h('b', {}, E.word(v)), best && next.length ? `. At +${best} a kill (the first place below): ${next.map(n => `${num(n[0])} kills to ${n[1]}`).join(', ')}.` : '.');
        };
        const box = h('input', { type: 'number', min: -2000, max: 2000, 'aria-label': 'Your standing now', value: mine ?? start ?? 0, on: { input: () => { const v = Math.max(-2000, Math.min(2000, parseInt(box.value, 10) || 0)); me.standing[f.n] = v; keep(); tell(v); } } });
        tell(+box.value);
        return [
          h('h2', {}, f.n),
          h('p', { class: 'dim' }, start === null ? 'Choose your race and class at the top to see where you start.' : `A new ${E.Races[me.race]} ${E.Classes[me.cls]} starts at ${num(start)}: ${E.word(start)}.`),
          h('p', {}, h('label', {}, 'Your standing now ', box)), sum,
          part('Where to raise it', up.length ? h('ul', {}, up.slice(0, 30).map(g => ground(f, g, true))) : h('p', { class: 'dim' }, 'No creature of these levels raises it.')),
          part('Where you lose it', down.length ? h('ul', {}, down.slice(0, 20).map(g => ground(f, g, false))) : ''),
          part('Quests that change it', (f.pays || []).length ? h('ul', {}, f.pays.map(p => questLink(Q, p[0], h('b', { class: p[1] > 0 ? 'good' : 'bad' }, (p[1] > 0 ? '+' : '') + p[1])))) : ''),
          part('Quests that ask for it', (f.asks || []).length ? h('ul', {}, f.asks.map(p => questLink(Q, p[0], `needs ${num(p[1])}${p[2] === null || p[2] === undefined ? '' : `, up to ${num(p[2])}`}`))) : ''),
          part('Who belongs to it', (f.by || []).length ? h('p', {}, f.by.join(', ') + (f.kinds > f.by.length ? ` and ${f.kinds - f.by.length} more` : '')) : '', (f.in || []).slice(0, 8).map(s => h('div', {}, `${levels(s[4], s[5])} `, place(f.n, s.slice(0, 3)))))
        ];
      }
    });
    function fill() {
      const t = text.value, f = F.find(t), c = F.creatures(t), rows = f.map(x => ({ tab: 'factions', id: x.id, name: x.n, text: me.race < 0 || me.cls < 0 ? '' : `You start ${E.word(E.begins(x, me.race, me.cls, me.home))}` }));
      if (c.length) rows.push({ heading: 'Creatures that change a faction' }, ...c.map(x => ({ tab: 'factions', id: 'c:' + x.name, name: x.name })));
      ui.fill(rows, rows.length ? `${num(f.length)} factions${c.length ? `, ${num(c.length)} creatures` : ''}` : 'Nothing found. Try fewer letters.');
    }
    fill(); return ui;
  }

  /* ---- items ---- */
  async function itemTab() {
    const I = await items(), Q = await quests();
    const text = field('Search items: a name, a type, or who sells or drops it', () => fill()), upTo = h('input', { type: 'number', min: 0, max: 99, placeholder: 'any', 'aria-label': 'Up to level', on: { input: soon(() => fill()) } });
    const slot = pick('Where it is worn', [['', 'Worn anywhere'], ...[...E.Slots].sort().map(s => [s, s])], '', () => fill()), stat = pick('Most of a stat', [[-1, 'Any stats'], ...E.Stats.map((s, n) => [n, 'Most ' + s])], -1, () => fill());
    const people = (i, k) => (i.from[k] || []).map(n => I.who[n]).filter(Boolean);
    const folk = (i, k) => { const p = people(i, k); return p.length ? [h('ul', {}, p.slice(0, 40).map(w => h('li', {}, w[0], ' ', w.length > 1 ? place(w[0], w.slice(1)) : ''))), p.length > 40 ? h('p', { class: 'dim' }, `and ${p.length - 40} more`) : ''] : ''; };
    const qs = (i, k) => (i.from[k] || []).some(n => Q.byId.has(n)) ? h('ul', {}, i.from[k].map(n => questLink(Q, n))) : '';
    const ui = lister({
      hint: 'Click an item to see its stats and where it comes from.', bar: [text, slot, stat, h('label', {}, 'Up to level', upTo)],
      detail(id) {
        const i = I.all[+id]; if (!i) return h('p', {}, 'There is no such item.');
        return [
          h('h2', {}, i.name),
          h('p', { class: 'dim' }, [i.level ? `Level ${i.level}` : '', i.slot ? i.where : '', i.weapon, i.slot ? E.names(i.classes || 32767, E.Classes, 'All classes') : '', i.slot ? E.names(i.races || 1023, E.Races, 'All races') : ''].filter(Boolean).join('  \u00b7  ')),
          h('p', {}, E.Items.say(i)), i.text ? h('p', { class: 'said' }, i.text) : '',
          h('p', { class: 'dim' }, [i.flags & 1 ? 'No trade' : '', i.flags & 2 ? 'Lore: you can only have one' : '', i.flags & 4 ? 'No rent: gone after you log out' : '', i.stack > 1 ? `Stacks to ${num(i.stack)}` : ''].filter(Boolean).join('  \u00b7  ')),
          part(i.price > 0 ? `Sold by, for about ${num(i.price)} tunar` : 'Sold by', folk(i, 's')),
          part('Drops from', (i.from.r || []).map(n => h('p', {}, I.says[n]))),
          part(i.from.r ? 'Also dropped by' : 'Dropped by', folk(i, 'd')),
          part('Quest reward', qs(i, 'q')),
          part('Crafted', i.from.c ? h('p', {}, 'Made by crafters. The recipe is in the Windows app.') : ''),
          part('Ascended', i.base >= 0 && I.all[i.base] ? h('p', {}, 'The stronger version of ', btn(I.all[i.base].name, () => go('items', i.base), 'link')) : ''),
          part('Needed for', qs(i, 'n')),
          i.known ? '' : h('p', { class: 'dim' }, "The app doesn't know where this comes from. It may be new, from an event, or not in the game yet.")
        ];
      }
    });
    function fill() {
      const f = I.search(text.value, me.cls, slot.value, +stat.value, parseInt(upTo.value, 10) || 0), rows = []; let how = 0;
      for (const { i, how: w } of f) { if (w !== how) rows.push({ heading: (how = w) === 1 ? 'By who sells or drops it, or its type' : "The app doesn't know where these come from" }); rows.push({ tab: 'items', id: i.id, level: i.level || '', name: i.name, text: [i.weapon || (i.slot ? i.where : ''), E.Items.say(i)].filter(Boolean).join('  \u00b7  ') }); }
      ui.fill(rows, f.length ? `${num(f.length)} items${me.cls < 0 ? '' : ` a ${E.Classes[me.cls]} can use`}` : 'No items found. Try fewer words, or fewer limits.');
    }
    fill(); return ui;
  }

  /* ---- spells ---- */
  async function spellTab() {
    const S = await json('spells'), Q = await quests(), byId = new Map(S.spells.map(s => [s.i, s])), cm = new Map(S.cms.filter(m => !(m.e || '').includes('OnlyFor')).map(m => [m.i, m]));
    const ways = s => [s.b ? 'you start with it' : '', s.v ? 'sold by merchants' : '', s.q ? 'from a quest' : '', (s.m || []).some(m => cm.has(m)) ? 'from a mastery' : '', s.f ? 'dropped' : ''].filter(Boolean).join(', ');
    const text = field('Search spells: a name or what it does', () => fill()), upTo = h('input', { type: 'number', min: 1, max: 60, placeholder: 'any', 'aria-label': 'Up to level', on: { input: soon(() => fill()) } });
    const stand = n => { const p = S.people[n]; return p ? h('li', {}, p[0], ' ', (p[1] || []).slice(0, 3).map(a => place(p[0], a))) : null; };
    const ui = lister({
      hint: 'Click a spell to see what it does and where to get it.', bar: [text, h('label', {}, 'Up to level', upTo)],
      detail(id) {
        const s = byId.get(+id); if (!s) return h('p', {}, 'There is no such spell.');
        const mine = (s.v || []).filter(v => E.fits(v.length > 2 ? v[2] : s.c, me.cls)), sold = mine.length ? mine : s.v || [];
        return [
          h('h2', {}, s.n), h('p', { class: 'dim' }, [`Level ${s.l}`, E.names(s.c, E.Classes, 'All classes'), ['Yourself', 'One target', 'Your group', 'Your pet'][s.s], s.p ? `${num(s.p)} power` : ''].filter(Boolean).join('  \u00b7  ')),
          h('p', {}, s.t), s.d && s.d !== s.t ? h('p', { class: 'said' }, s.d) : '',
          me.cls >= 0 && !E.fits(s.c, me.cls) ? h('p', { class: 'bad' }, `A ${E.Classes[me.cls]} can't use this one.`) : '',
          s.b ? part('Where to get it', h('p', {}, 'You start with it.')) : '',
          sold.map(v => part(`Sold for ${num(v[0])} tunar`, h('ul', {}, v[1].map(stand)))),
          part('From a quest', (s.q || []).length ? h('ul', {}, s.q.map(n => Q.byId.has(n) ? questLink(Q, n) : S.quests[n] ? h('li', {}, `${S.quests[n].n}, level ${S.quests[n].l}`) : null)) : ''),
          part('From a mastery', (s.m || []).some(m => cm.has(m)) ? h('ul', {}, s.m.filter(m => cm.has(m)).map(m => h('li', {}, `${cm.get(m).n}, level ${cm.get(m).l}, ${cm.get(m).o} points`))) : ''),
          part('Dropped by', (s.f || []).length ? h('ul', {}, s.f.map(stand)) : ''),
          ways(s) ? '' : h('p', { class: 'dim' }, s.h || "The app doesn't know where this comes from.")
        ];
      }
    });
    function fill() {
      const w = E.words(text.value), max = parseInt(upTo.value, 10) || 99;
      const f = S.spells.filter(s => s.l <= max && E.fits(s.c, me.cls) && w.every(x => E.plain(s.n + ' ' + s.t).includes(x))).sort(E.by(s => w.every(x => E.plain(s.n).includes(x)) ? 0 : 1, s => s.l, s => s.n));
      ui.fill(f.map(s => ({ tab: 'spells', id: s.i, level: s.l, name: s.n, text: ways(s) || s.t })), f.length ? `${num(f.length)} spells${me.cls < 0 ? '' : ` for a ${E.Classes[me.cls]}`}` : 'No spells found. Try fewer words.');
    }
    fill(); return ui;
  }

  /* ---- raids ---- */
  async function raidTab() {
    const R = await json('raids'), only = h('input', { type: 'checkbox', on: { change: () => fill() } }), list = h('div', { class: 'scroll' });
    main.replaceChildren(h('div', { class: 'bar' }, h('label', {}, only, 'Only the ones I still have to kill'), h('span', { class: 'dim' }, 'Tick the ones you have killed. Ticks stay in this browser.')), list);
    async function drops(b, box, button) {
      button.disabled = true; button.textContent = 'Loading\u2026';
      try {
        const I = await items(), t = b.n.toLowerCase(), f = I.all.filter(i => (i.from.d || []).some(n => I.who[n] && I.who[n][0].toLowerCase() === t)).sort(E.by(i => i.name));
        box.replaceChildren(h('p', {}, f.length ? f.map((i, n) => [n ? ', ' : 'Drops: ', btn(i.name, () => go('items', i.id), 'link')]) : 'The item book has no drops for this one.')); button.remove();
      } catch (_) { button.disabled = false; button.textContent = 'Could not load. Try again'; }
    }
    function fill() {
      const shown = R.bosses.filter(b => !(only.checked && me.raids[b.n]));
      list.replaceChildren(...E.uniq(shown.map(b => b.g)).flatMap(g => [h('h3', {}, g), ...shown.filter(b => b.g === g).map(b => {
        const tick = h('input', { type: 'checkbox', on: { change: () => { if (tick.checked) me.raids[b.n] = 1; else delete me.raids[b.n]; keep(); if (only.checked) fill(); } } }), box = h('div', {}), t = E.timer(b.r); tick.checked = !!me.raids[b.n];
        const d = btn('Show drops', () => drops(b, box, d), 'go');
        return h('div', { class: 'raid' }, h('label', {}, tick, b.n), h('div', { class: 'dim' }, [`level ${b.l}`, t ? `back in ${t}` : '', b.i ? `level ${b.i} in an instance` : ''].filter(Boolean).join('  \u00b7  ')), b.at.slice(0, 1).map(p => place(b.n, p)), d, box);
      })]), shown.length ? '' : h('p', { class: 'wait' }, 'Every one is ticked. Well fought.'));
    }
    fill(); return { open() {} };
  }

  /* ---- about ---- */
  async function aboutTab() {
    const a = (href, t) => h('a', { href }, t);
    main.replaceChildren(h('div', { class: 'scroll' }, h('div', { class: 'prose' },
      h('h2', {}, 'About the browser version'),
      h('p', {}, `The EQOA Companion App without a download. It uses the same data as version ${V} of the Windows app.`),
      h('p', {}, h('b', {}, "Map tracking doesn't work here. "), 'A web page cannot see your game, so following your character, walking directions, game windows and floor plans need the ', a('/#app', 'free Windows app'), '. So do the crafting recipes, the gear and spell planner, masteries, and the were-beast guide for now.'),
      h('p', {}, 'Your race, class, standings and raid ticks are kept in this browser only. There is no sign-in and there are no ads.'),
      h('p', {}, "The data is from the server's open data of December 2026. The live game may have changed since."),
      h('h3', {}, 'Credits and licence'),
      h('p', {}, 'Copyright \u00a9 2026-2027 Malfunction Labs. Free software under the ', a('LICENSE.txt', 'GNU AGPL, version 3 or later'), ', without any warranty. ', a('https://github.com/MalfunctionLabs/eqoa-compendium/tree/main/app', 'Source code on GitHub'), '; this page\u2019s own files are ', a('core.js', 'core.js'), ', ', a('app.js', 'app.js'), ' and ', a('style.css', 'style.css'), '.'),
      h('p', {}, 'Built on the open ', a('https://github.com/DabDavis/eqoa-rust-client-vanilla', 'EQOA client'), ' and ', a('https://github.com/DabDavis/eqoa-server', 'server'), ' by DabDavis and contributors, whose client drew the map pictures, and ', a('https://github.com/Jadiction/EQOA-Data', 'EQOA-Data'), ' by Jadiction. ', a('NOTICE.txt', 'Full notices'), '.'),
      h('p', { class: 'dim' }, 'An unofficial fan project. It is not made, approved or supported by the owners of EverQuest or by the EQOA Classic team. EverQuest and EverQuest Online Adventures belong to their owners.'),
      h('p', {}, 'Found something wrong? ', a('mailto:eqoa@malfunctionlabs.com', 'eqoa@malfunctionlabs.com')))));
    return { open() {} };
  }

  /* ---- map ---- */
  const Kinds = { w: ['Waysenders', '#7fd4ff'], c: ['Coachmen', '#ffb347'], b: ['Bankers', '#ffe34d'], s: ['Blacksmiths', '#c8ccd4'], d: ['Dockmasters', '#5f9bff'], a: ['Bowyers', '#9be28a'] };
  async function mapTab() {
    const [idx, travel, camps, vendors] = await Promise.all([fetch(`maps/index.json?v=${V}`).then(r => { if (!r.ok) throw new Error('maps: ' + r.status); return r.json(); }), json('travel'), json('camps'), json('vendors')]);
    const layers = [['towns', 'Towns', '#fff'], ['zones', 'Zone names'], ['levels', 'Zone levels'], ['camps', 'XP camps', '#ff7a66'], ['spells', 'Spell vendors', '#d7a6ff'], ...Object.entries(Kinds).map(([k, v]) => ['k' + k, v[0], v[1]])];
    const marks = [
      ...L.towns.map(t => ({ on: 'towns', c: '#fff', n: t[0], p: [t[1], t[2], t[3], t[0]], town: true })),
      ...camps.map(c => ({ on: 'camps', c: '#ff7a66', n: c.n, p: c.p, say: () => [h('p', {}, levels(c.l[0], c.l[1])), (c.k || []).length ? h('p', { class: 'dim' }, c.k.join(', ')) : '', (c.d || []).length ? h('p', {}, 'Drops: ' + c.d.join(', ')) : ''] })),
      ...vendors.all.map(v => ({ on: 'spells', c: '#d7a6ff', n: v.n, p: [v.w, v.x, v.z, v.t], say: () => { const s = v.v.filter(r => me.cls < 0 || E.fits(r[2], me.cls)), names = E.uniq([...s].sort(E.by(r => r[1])).map(r => `${vendors.names[r[0]]} (${r[1]})`)); return [h('p', {}, names.length ? `Spell scrolls${me.cls < 0 ? '' : ` for a ${E.Classes[me.cls]}`}, with their levels: ${names.join(', ')}` : `Nothing for a ${E.Classes[me.cls]}.`)]; } })),
      ...travel.map(t => ({ on: 'k' + t.k, c: Kinds[t.k][1], n: t.n, p: [t.w, t.x, t.z, t.t], say: () => [h('p', { class: 'dim' }, Kinds[t.k][0].replace(/men$/, 'man').replace(/s$/, '')), t.to.length ? h('p', {}, 'Takes you to: ' + t.to.join(', ')) : ''] }))
    ];
    const tiles = new Map(); for (const [w, c, r] of idx.tiles) { if (!tiles.has(w)) tiles.set(w, []); tiles.get(w).push([c, r]); }
    const canvas = h('canvas', { tabindex: 0, 'aria-label': 'Map. Drag to move, scroll or pinch to zoom. With the keyboard: arrow keys, plus and minus.' }), g = canvas.getContext('2d');
    const card = h('div', { class: 'card', hidden: true, role: 'status' }), hits = h('div', { class: 'hits', hidden: true });
    const world = pick('Land', E.Worlds.map((n, i) => [i, n]).filter(([i]) => tiles.has(i)), 0, () => { pin = null; card.hidden = true; whole(+world.value); });
    const find = field('Find a town, zone, camp or person', () => search());
    const toggles = h('div', { class: 'layers' }, layers.map(([k, n, c]) => { const b = btn(n, () => { const i = me.layers.indexOf(k); if (i < 0) me.layers.push(k); else me.layers.splice(i, 1); keep(); b.setAttribute('aria-pressed', i < 0); draw(); }); b.setAttribute('aria-pressed', me.layers.includes(k)); if (c) b.style.setProperty('--c', c); return b; }));
    const box = h('div', { class: 'map' }, canvas, hits, h('div', { class: 'ctl' }, h('button', { type: 'button', 'aria-label': 'Zoom in', on: { click: () => zoom(1.6) } }, '+'), h('button', { type: 'button', 'aria-label': 'Zoom out', on: { click: () => zoom(1 / 1.6) } }, '\u2212'), h('button', { type: 'button', 'aria-label': 'Show the whole land', on: { click: () => whole(v.w) } }, '\u2922')), card);
    main.replaceChildren(h('div', { class: 'bar' }, world, find, toggles), box);

    const v = { w: 0, x: 0, z: 0, s: .05 }; let pin = null, W = 0, H = 0, asked = 0;
    const pictures = new Map();
    const picture = (c, r, big) => {
      const n = `${idx.worlds[v.w]}-${c}-${r}`, k = (big ? '' : 'small/') + n; let p = pictures.get(k);
      if (!p) { p = new Image(); p.onload = draw; p.src = `maps/${k}.jpg?v=${V}`; pictures.set(k, p); }
      return p.complete && p.naturalWidth ? p : null;
    };
    const px = (x, z) => [(x - v.x) * v.s + W / 2, (z - v.z) * v.s + H / 2];
    const seen = m => m.p[0] === v.w && me.layers.includes(m.on);
    function draw() { if (!asked) asked = requestAnimationFrame(paint); }
    function label(t, x, y, size, color) { g.font = `600 ${size}px system-ui,sans-serif`; g.textAlign = 'center'; g.lineWidth = 3.5; g.strokeStyle = '#000c'; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); }
    function paint() {
      asked = 0; if (!canvas.isConnected) return;
      const d = window.devicePixelRatio || 1; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#0c1620'; g.fillRect(0, 0, W, H);
      const side = E.Side * v.s, big = side * d > 170;
      for (const [c, r] of tiles.get(v.w) || []) {
        const [x, y] = px(c * E.Side, r * E.Side); if (x > W || y > H || x + side < 0 || y + side < 0) continue;
        const p = big && picture(c, r, true) || picture(c, r, false); if (p) g.drawImage(p, Math.floor(x), Math.floor(y), Math.ceil(side) + 1, Math.ceil(side) + 1);
      }
      if (side > 70) for (const l of L.list) if (l[0] === v.w) {
        const [x, y] = px((l[1] + .5) * E.Side, (l[2] + .12) * E.Side); if (x < -90 || x > W + 90 || y < -20 || y > H + 20) continue;
        if (me.layers.includes('zones')) label(l[3], x, y, side > 220 ? 14 : 11, '#ffe9b8');
        if (me.layers.includes('levels')) { const q = L.levels.find(q => q[0] === l[0] && q[1] === l[1] && q[2] === l[2]); if (q) label(`Lv ${q[3]}-${q[4]}`, x, y + (me.layers.includes('zones') ? 15 : 0), side > 220 ? 13 : 11, '#ffb3a3'); }
      }
      for (const m of marks) if (seen(m)) {
        const [x, y] = px(m.p[1], m.p[2]); if (x < -40 || y < -20 || x > W + 40 || y > H + 20) continue;
        g.beginPath(); g.arc(x, y, m.town ? 4 : 5.5, 0, 7); g.fillStyle = m.c; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke();
        if (m.town && side > 45 || !m.town && side > 900) label(m.n, x, y - 9, 12, '#fff');
      }
      if (pin && pin.p[0] === v.w) { const [x, y] = px(pin.p[1], pin.p[2]); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9, y - 20); g.arc(x, y - 24, 10, Math.PI * .85, Math.PI * .15); g.closePath(); g.fillStyle = '#f0c35a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#150a09'; g.stroke(); label(pin.n, x, y - 40, 14, '#fff'); }
    }
    function whole(w) {
      const t = tiles.get(w) || [[0, 0]], a = t.map(c => c[0]), b = t.map(c => c[1]), x0 = Math.min(...a), x1 = Math.max(...a) + 1, z0 = Math.min(...b), z1 = Math.max(...b) + 1;
      v.w = w; world.value = w; v.x = (x0 + x1) / 2 * E.Side; v.z = (z0 + z1) / 2 * E.Side; v.s = Math.min(W / ((x1 - x0) * E.Side), H / ((z1 - z0) * E.Side)) || .03; draw();
    }
    function zoom(by, x = W / 2, y = H / 2) { const s = Math.min(1.5, Math.max(.008, v.s * by)), a = (x - W / 2) / v.s + v.x, b = (y - H / 2) / v.s + v.z; v.s = s; v.x = a - (x - W / 2) / s; v.z = b - (y - H / 2) / s; draw(); }
    function tell(name, p, more) {
      const near = at(p), q = `${E.Worlds[p[0]]}, square ${E.Lands.square(p[1], p[2])}`;
      card.replaceChildren(h('button', { type: 'button', class: 'x', 'aria-label': 'Close', on: { click: () => { card.hidden = true; pin = null; draw(); } } }, '\u00d7'), h('h2', {}, name), h('p', { class: 'dim' }, near && near !== name ? `${near}. ` : '', q), ...[more || []].flat(9).filter(Boolean)); card.hidden = false; card.scrollTop = 0;
    }
    function jump(name, p, more) { v.w = p[0]; world.value = p[0]; v.x = p[1]; v.z = p[2]; v.s = Math.max(v.s, .22); pin = { n: name, p }; hits.hidden = true; tell(name, p, more); draw(); }
    function search() {
      const w = E.words(find.value); if (!w.length) { hits.hidden = true; return; }
      const ok = n => w.every(x => E.plain(n).includes(x)), all = [...marks.filter(m => ok(m.n)).map(m => ({ n: m.n, p: m.p, more: m.say })), ...L.list.filter(l => ok(l[3])).map(l => ({ n: l[3], p: [l[0], (l[1] + .5) * E.Side, (l[2] + .5) * E.Side, ''] }))];
      hits.replaceChildren(...(all.length ? all.slice(0, 40).map(a => h('button', { type: 'button', class: 'row', on: { click: () => jump(a.n, a.p, a.more && a.more()) } }, h('i', {}), h('b', {}, a.n), h('small', {}, at(a.p)))) : [h('p', { class: 'wait' }, 'Nothing by that name on the map.')])); hits.hidden = false;
    }
    /* mouse, pen and fingers */
    const held = new Map(); let moved = 0, apart = 0;
    const spot = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const gap = () => { const [a, b] = [...held.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); held.set(e.pointerId, spot(e)); if (held.size === 1) moved = 0; else { moved = 99; apart = gap()[0]; } hits.hidden = true; canvas.classList.add('drag'); });
    canvas.addEventListener('pointermove', e => {
      const was = held.get(e.pointerId); if (!was) return; const now = spot(e); held.set(e.pointerId, now);
      if (held.size === 1) { moved += Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1]); v.x -= (now[0] - was[0]) / v.s; v.z -= (now[1] - was[1]) / v.s; draw(); }
      else if (held.size === 2) { const [d, x, y] = gap(); if (apart) zoom(d / apart, x, y); apart = d; }
    });
    const up = e => {
      if (!held.delete(e.pointerId)) return; apart = 0; if (!held.size) canvas.classList.remove('drag');
      if (e.type !== 'pointerup' || held.size || moved > 6) return;
      const [x, y] = spot(e); let best = null, far = e.pointerType === 'touch' ? 24 : 13;
      for (const m of marks) if (seen(m)) { const [a, b] = px(m.p[1], m.p[2]), d = Math.hypot(a - x, b - y); if (d < far) { far = d; best = m; } }
      if (best) { pin = null; tell(best.n, best.p, best.say && best.say()); draw(); }
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = spot(e); zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * .002), x, y); }, { passive: false });
    canvas.addEventListener('keydown', e => {
      const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (m) { v.x += m[0] * 80 / v.s; v.z += m[1] * 80 / v.s; draw(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else return; e.preventDefault();
    });
    let first = true;
    const size = () => { const r = box.getBoundingClientRect(), d = window.devicePixelRatio || 1; if (!r.width || !r.height) return; W = r.width; H = r.height; canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); if (first) { first = false; if (!pin) whole(0); } draw(); };
    size(); new ResizeObserver(size).observe(box);
    return { open(w, x, z, n) { if (w !== undefined && tiles.has(+w) && Number.isFinite(+x) && Number.isFinite(+z)) jump(n || 'Here', [+w, +x, +z, '']); } };
  }

  /* ---- tabs ---- */
  const tabs = { map: ['Map', mapTab], quests: ['Quests', questTab], factions: ['Factions', factionTab], items: ['Items', itemTab], spells: ['Spells', spellTab], raids: ['Raids', raidTab], about: ['About', aboutTab] };
  let tab = '', ui = null, turn = 0;
  for (const [k, t] of Object.entries(tabs)) $('tabs').append(h('a', { href: '#' + k, 'data-tab': k }, t[0]));
  const left = {}, rolls = () => main.querySelector('.list, .scroll'); // each tab as it was left
  async function route(again) {
    let to; try { to = location.hash.slice(1).split('/').map(decodeURIComponent); } catch (_) { to = ['map']; }
    const next = Object.hasOwn(tabs, to[0]) ? to[0] : 'map', mine = ++turn;
    if (next !== tab || again === true || !ui) {
      if (ui && again !== true) left[tab] = { ui, nodes: [...main.childNodes], roll: rolls()?.scrollTop || 0 };
      if (again === true) for (const k in left) delete left[k];
      tab = next; ui = null; document.title = `${tabs[tab][0]} - EQOA Companion App`;
      for (const a of $('tabs').children) a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
      if (left[tab]) { ui = left[tab].ui; main.replaceChildren(...left[tab].nodes); const r = rolls(); if (r) r.scrollTop = left[tab].roll; }
      else try {
        main.replaceChildren(h('p', { class: 'wait', role: 'status' }, 'Loading\u2026'));
        L = await lands(); if (mine !== turn) return;
        // what a tab needs is fetched before it draws, so a slow one can't draw over a newer one
        const need = { quests: [quests], factions: [factions, quests], items: [items, quests], spells: [() => json('spells'), quests], raids: [() => json('raids')], map: [() => json('travel'), () => json('camps'), () => json('vendors')], about: [] }[tab];
        await Promise.all(need.map(f => f())); if (mine !== turn) return;
        const made = await tabs[tab][1](); if (mine !== turn) return; ui = made;
      } catch (e) {
        if (mine !== turn) return; console.error(e);
        main.replaceChildren(h('p', { class: 'wait' }, 'This could not be loaded. Check your connection. ', btn('Try again', () => route(true)))); return;
      }
    }
    ui.open(...to.slice(1).filter((x, i) => x !== '' || i > 0));
  }
  /* Back goes to what was looked at before, whichever tab it was in. */
  const trail = [location.hash];
  $('back').addEventListener('click', () => history.back());
  addEventListener('hashchange', () => { if (trail.length > 1 && location.hash === trail[trail.length - 2]) trail.pop(); else trail.push(location.hash); $('back').hidden = trail.length < 2; route(); });

  /* ---- who you are ---- */
  const fillWho = (id, any, names, value) => { $(id).append(h('option', { value: -1 }, any), ...names.map((n, i) => [n, i]).sort(E.by(x => x[0])).map(([n, i]) => h('option', { value: i }, n))); $(id).value = value; };
  fillWho('race', 'Any race', E.Races, me.race); fillWho('cls', 'Any class', E.Classes, me.cls); $('home').value = me.home;
  const named = () => { $('me').textContent = me.race < 0 && me.cls < 0 ? 'Choose race and class' : [me.race < 0 ? '' : E.Races[me.race], me.cls < 0 ? '' : E.Classes[me.cls]].filter(Boolean).join(' '); $('homebox').hidden = me.race !== 0; };
  named();
  $('me').addEventListener('click', () => { const w = $('who'); w.hidden = !w.hidden; $('me').setAttribute('aria-expanded', !w.hidden); });
  $('who').addEventListener('submit', e => e.preventDefault());
  $('who').addEventListener('change', () => { me.race = +$('race').value; me.cls = +$('cls').value; me.home = +$('home').value; keep(); named(); route(true); });
  route();
})();
