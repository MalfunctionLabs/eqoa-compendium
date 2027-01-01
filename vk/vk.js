// Violent Knights guild hall. Every rule about who may read or write is enforced by the database;
// this page only hides what the database would refuse. User text only ever reaches the page as text nodes.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.116.0';
import { RANKS, CLASSES, ROLES, linkify, toUtcIso, toLocalInput, fmtWhen, fmtDay, ago, isLive, raidNeeds, canSetRank } from './lib.js';

const sb = createClient('https://rgptpqjdxwpshiqolksa.supabase.co', 'sb_publishable_qjGqHfZiCNjzmld4Dn4W1g_KFCH79GM',
  { auth: { flowType: 'pkce', storageKey: 'vk-auth' } });

const FOUNDERS = [['Controversy', 'Master'], ['And', 'Elder'], ['Labs', 'Elder'], ['Shocks', 'Elder'], ['Awes', 'Elder']];
const HERE = location.origin + location.pathname;

let me = null;            // { user, member } when signed in
let members = new Map();  // user_id -> member row
let boards = [];
let tick = 0;

const $ = id => document.getElementById(id);
const view = $('view');
const rank = () => (me && me.member ? me.member.rank : 0);
const uid = () => (me ? me.user.id : null);

// ---------- DOM helpers ----------
function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return n;
}

function bodyText(text) {
  return el('div', { class: 'body' }, linkify(text).map(p => p.t === 'link'
    ? el('a', { href: p.v, target: '_blank', rel: 'noopener noreferrer nofollow' }, p.v)
    : p.v));
}

function avatar(m) {
  const url = m && m.avatar_url;
  if (url && url.startsWith('https://cdn.discordapp.com/')) {
    return el('img', { class: 'av', src: url, alt: '', width: 32, height: 32, loading: 'lazy', referrerPolicy: 'no-referrer' });
  }
  return el('span', { class: 'av none', 'aria-hidden': 'true' }, ((m && m.name) || '?').slice(0, 1).toUpperCase());
}

const nameOf = id => (members.get(id) || {}).name || 'A former Knight';
const rankOf = id => RANKS[(members.get(id) || {}).rank || 0];

let sayTimer;
function say(msg, bad) {
  const s = $('say');
  s.textContent = msg;
  s.className = 'say' + (bad ? ' bad' : '');
  s.hidden = false;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { s.hidden = true; }, bad ? 9000 : 5000);
}

function friendly(e) {
  const m = (e && e.message) || String(e);
  if ((e && e.code === '42501') || /row-level security|permission denied|not allowed/i.test(m)) return "You're not allowed to do that.";
  if (/violates check constraint/i.test(m)) return 'Something in that form is too long, too short or out of range.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Could not reach the guild records. Check your connection and try again.';
  return m;
}

async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

async function attempt(fn, okMsg) {
  try { await fn(); if (okMsg) say(okMsg); return true; }
  catch (e) { say(friendly(e), true); return false; }
}

function form(props, onsubmit, ...kids) {
  const f = el('form', { class: 'form', ...props }, kids);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const b = f.querySelector('button[type=submit]');
    if (b) b.disabled = true;
    try { await onsubmit(Object.fromEntries(new FormData(f)), f); } finally { if (b) b.disabled = false; }
  });
  return f;
}

const field = (label, control, hint) => el('label', { class: 'f' }, el('span', {}, label), control, hint && el('small', {}, hint));
const check = (label, name, on) => el('label', { class: 'f check' }, el('input', { type: 'checkbox', name, checked: !!on }), label);
const select = (name, options, value) => el('select', { name }, options.map(o => {
  const [v, t] = Array.isArray(o) ? o : [o, o];
  return el('option', { value: v, selected: String(v) === String(value) }, t);
}));
const submit = (text, cls) => el('button', { type: 'submit', class: 'btn ' + (cls || '') }, text);
const button = (text, cls, onclick) => el('button', { type: 'button', class: 'btn ' + (cls || ''), onclick }, text);
const empty = text => el('p', { class: 'empty' }, text);

function drawer(title, content, open) {
  return el('details', { open: !!open }, el('summary', {}, title), content);
}

// ---------- session ----------
async function loadMembers() {
  const rows = await q(sb.from('vk_members').select('user_id,name,avatar_url,rank,joined_at'));
  members = new Map(rows.map(r => [r.user_id, r]));
  if (me && members.has(uid())) me.member = members.get(uid());
}

async function onSession(session) {
  const user = session && session.user;
  if (!user) { me = null; }
  else if (!me || me.user.id !== user.id) {
    me = { user, member: null };
    const md = user.user_metadata || {};
    const name = (md.custom_claims && md.custom_claims.global_name) || md.full_name || md.name || md.user_name || 'Knight';
    try { me.member = await q(sb.rpc('vk_sign_in', { p_name: name, p_avatar: md.avatar_url || null })); }
    catch (e) { say('Signed in, but the guild records did not answer: ' + friendly(e), true); }
  } else return;
  try { await loadMembers(); } catch (e) { /* the view will report it */ }
  drawHead();
  route();
}

function signIn() {
  return attempt(async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: HERE } });
    if (error) throw error;
  });
}

function drawHead() {
  const who = $('who');
  if (!me) who.replaceChildren(button('Sign in with Discord', 'sm', signIn));
  else who.replaceChildren(avatar(me.member), el('span', {}, el('b', {}, (me.member && me.member.name) || 'Knight'), ' · ', RANKS[rank()]),
    button('Sign out', 'alt sm', () => sb.auth.signOut()));
  $('tab-officers').hidden = rank() < 2;
}

// ---------- routing ----------
const routes = { hall, forums, thread, roster, raids, kills, officers, charter: async () => [] };
const titles = { hall: 'Deck', forums: 'Forums', thread: 'Forums', roster: 'Roster', raids: 'Raids', kills: 'Kill board', officers: 'Officers', charter: 'Charter' };

async function route() {
  let [name, arg] = location.hash.replace(/^#/, '').split('/');
  if (!routes[name]) name = 'hall';
  const tab = name === 'thread' ? 'forums' : name;
  for (const a of $('tabs').querySelectorAll('a')) {
    if (a.getAttribute('href') === '#' + tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.title = titles[name] + ' | The Siege Deck';
  $('charter-text').hidden = name !== 'charter';
  const my = ++tick;
  if (!view.firstElementChild || view.dataset.route !== name) view.replaceChildren(el('p', { class: 'mute' }, 'Loading…'));
  try {
    const nodes = await routes[name](arg);
    if (my !== tick) return;
    view.dataset.route = name;
    view.replaceChildren(...[].concat(nodes).filter(Boolean));
  } catch (e) {
    if (my !== tick) return;
    view.replaceChildren(el('p', { class: 'err' }, 'Could not load this part of the Siege Deck. ' + friendly(e)), button('Try again', 'alt sm', route));
  }
}

// ---------- Hall ----------
async function hall() {
  const now = Date.now();
  const iso = h => new Date(now - h * 3600000).toISOString();
  await loadBoards();
  const [raidsRows, threads, killsRows, shields, myApp] = await Promise.all([
    q(sb.from('vk_raids').select('*').gte('starts_at', iso(3)).order('starts_at').limit(2)),
    q(sb.from('vk_threads').select('id,board,author,title,created_at,last_post_at,lfg_levels,lfg_class,lfg_zone').order('last_post_at', { ascending: false }).limit(40)),
    q(sb.from('vk_kills').select('*').order('killed_on', { ascending: false }).limit(5)),
    rank() >= 1 ? q(sb.from('vk_shield_calls').select('*').is('cleared_at', null).gte('created_at', iso(2)).order('created_at', { ascending: false })) : [],
    me && rank() === 0 ? q(sb.from('vk_applications').select('*').eq('user_id', uid()).maybeSingle()) : null,
  ]);
  const lfg = threads.filter(t => t.board === 'lfg' && isLive(t.created_at, 24));
  const talk = threads.filter(t => t.board !== 'lfg').slice(0, 5);
  const knights = [...members.values()].filter(m => m.rank >= 1).length;

  const out = [];
  if (rank() >= 1) out.push(shieldCard(shields));
  out.push(joinCard(myApp));

  out.push(el('div', { class: 'grid', style: 'margin-top:16px' },
    el('div', { class: 'card' }, el('h3', {}, 'Next raid'),
      raidsRows.length ? el('ul', { class: 'list' }, raidsRows.map(r => el('li', {},
        el('a', { class: 't-title', href: '#raids' }, r.target), el('span', { class: 'meta' }, fmtWhen(r.starts_at)))))
        : empty('No raid on the board. Elders post them on the Raids tab.')),
    el('div', { class: 'card' }, el('h3', {}, 'Looking for group'),
      lfg.length ? el('ul', { class: 'list' }, lfg.slice(0, 5).map(t => el('li', {},
        el('a', { class: 't-title', href: '#thread/' + t.id }, t.title),
        el('span', { class: 'meta' }, [t.lfg_levels && 'Levels ' + t.lfg_levels, t.lfg_class, t.lfg_zone, ago(t.created_at)].filter(Boolean).join(' · ')))))
        : empty('Nobody is looking right now.'),
      el('p', { style: 'margin-top:10px' }, el('a', { href: '#forums/lfg' }, 'Open the LFG board'))),
    el('div', { class: 'card' }, el('h3', {}, 'Latest talk'),
      talk.length ? el('ul', { class: 'list' }, talk.map(t => el('li', {},
        el('a', { class: 't-title', href: '#thread/' + t.id }, t.title),
        el('span', { class: 'meta' }, boardName(t.board) + ' · ' + nameOf(t.author) + ' · ' + ago(t.last_post_at)))))
        : empty('The boards are quiet. Start something.')),
    el('div', { class: 'card' }, el('h3', {}, 'Latest kills'),
      killsRows.length ? el('ul', { class: 'list' }, killsRows.map(k => el('li', {},
        el('b', {}, k.target), ' ', el('span', { class: 'meta' }, fmtDay(k.killed_on)))))
        : empty('Nothing downed yet. The first one goes here.'),
      el('p', { style: 'margin-top:10px' }, el('a', { href: '#kills' }, 'See the kill board')))));

  out.push(el('div', { class: 'card', style: 'margin-top:16px' },
    el('h3', {}, 'The Violent Vow ', el('small', {}, knights ? `· ${knights} sworn ${knights === 1 ? 'Knight' : 'Knights'} on this page` : '')),
    el('p', { class: 'vow' }, el('i', {}, 'By steel and spell, by shield and song, I stand with the Knights, where I belong. I guard my own, I break the rest, and I ride out violent, at the guild’s behest.')),
    el('p', { style: 'margin-top:10px' }, el('a', { href: '#charter' }, 'Read the charter'))));
  return out;
}

function shieldCard(shields) {
  const list = shields.length ? el('ul', { class: 'list' }, shields.map(s => el('li', {},
    el('div', { class: 'row' }, el('span', { class: 'pill red' }, 'Shield call'), el('b', {}, nameOf(s.user_id)), el('span', {}, 'in ' + s.zone),
      el('span', { class: 'meta' }, ago(s.created_at))),
    s.what && bodyText(s.what),
    (s.user_id === uid() || rank() >= 2) && el('div', { class: 'row', style: 'margin-top:8px' },
      button('Stand down', 'alt sm', async () => {
        if (await attempt(() => q(sb.from('vk_shield_calls').update({ cleared_at: new Date().toISOString() }).eq('id', s.id)), 'Shield call cleared.')) route();
      })))))
    : el('p', { class: 'mute' }, 'No Knight is calling for help. The first tenet: the Shield comes first.');
  const f = form({ class: 'form inline' }, async v => {
    if (await attempt(() => q(sb.from('vk_shield_calls').insert({ user_id: uid(), zone: v.zone.trim(), what: v.what.trim() })), 'Shield call raised. Knights on the Deck will see it for two hours.')) route();
  },
    field('Zone', el('input', { name: 'zone', required: true, maxLength: 60, placeholder: 'Where are you?' })),
    field('What you need', el('input', { name: 'what', maxLength: 300, placeholder: 'Corpse run, bad pull, a rez…' })),
    submit('Raise the Shield', 'shield'));
  return el('div', { class: 'card red' }, el('h3', {}, 'Shield calls'), list, drawer('I need help', f));
}

function joinCard(app) {
  if (rank() >= 1) return null;
  if (!me) {
    return el('div', { class: 'card' }, el('h3', {}, 'Ride with us'),
      el('p', {}, 'Anyone can read the boards, the roster and the kill board. Posting, raid sign-ups and the rest are for sworn Knights. Sign in with Discord to apply.'),
      el('div', { class: 'row', style: 'margin-top:12px' }, button('Sign in with Discord', '', signIn), el('a', { class: 'btn alt', href: '#charter' }, 'Read the charter')));
  }
  if (app && app.status === 'pending') {
    return el('div', { class: 'card' }, el('h3', {}, 'Your application is in'),
      el('p', {}, `You applied as ${app.char_name}, level ${app.level} ${app.class}. An Officer will look at it. Find us in game in the meantime.`));
  }
  if (app && app.status === 'declined') {
    return el('div', { class: 'card' }, el('h3', {}, 'Application closed'),
      el('p', {}, 'Your application was not accepted this time. Talk to an Officer in game if you think that was a mistake.'));
  }
  const f = form({}, async v => {
    const ok = await attempt(() => q(sb.from('vk_applications').insert({
      user_id: uid(), char_name: v.char_name.trim(), class: v.class, level: +v.level, note: v.note.trim() })), 'Application sent.');
    if (ok) route();
  },
    el('div', { class: 'form inline' },
      field('Character name', el('input', { name: 'char_name', required: true, maxLength: 40 })),
      field('Class', select('class', CLASSES)),
      field('Level', el('input', { name: 'level', type: 'number', min: 1, max: 60, required: true, value: 1 }))),
    field('Why the Violent Knights?', el('textarea', { name: 'note', maxLength: 1000, placeholder: 'A line or two is plenty.' })),
    el('div', {}, submit('Apply to join')));
  return el('div', { class: 'card' }, el('h3', {}, 'Apply to join'),
    el('p', { style: 'margin-bottom:12px' }, 'By applying you take the vow and the five tenets in the charter.'), f);
}

// ---------- Forums ----------
const boardName = slug => (boards.find(b => b.slug === slug) || {}).name || slug;

async function loadBoards() {
  if (!boards.length) boards = await q(sb.from('vk_boards').select('*').order('sort'));
}

async function forums(slug) {
  await loadBoards();
  const board = boards.find(b => b.slug === slug);
  if (!board) return boardList();
  const canRead = board.public_read || rank() >= 1;
  const head = [el('p', { class: 'crumb' }, el('a', { href: '#forums' }, 'Forums'), ' / ' + board.name),
    el('div', { class: 'spread' }, el('h2', {}, board.name), el('span', { class: 'mute' }, board.blurb))];
  if (!canRead) return [...head, el('div', { class: 'card' }, el('p', {}, 'This board is for sworn Knights only.'))];

  let query = sb.from('vk_threads').select('id,author,title,pinned,locked,created_at,last_post_at,lfg_levels,lfg_class,lfg_zone')
    .eq('board', slug).order('pinned', { ascending: false }).order('last_post_at', { ascending: false }).limit(200);
  if (slug === 'lfg') query = query.gte('created_at', new Date(Date.now() - 24 * 3600000).toISOString());
  const threads = (await q(query)).filter(t => slug !== 'lfg' || isLive(t.created_at, 24));

  const list = threads.length ? el('div', { class: 'card' }, el('ul', { class: 'list' }, threads.map(t => el('li', {},
    el('a', { class: 't-title', href: '#thread/' + t.id }, t.pinned && el('span', { class: 'pill' }, 'Pinned'), t.locked && el('span', { class: 'pill steel' }, 'Locked'), t.title),
    slug === 'lfg' && el('span', { class: 'meta' }, [t.lfg_levels && 'Levels ' + t.lfg_levels, t.lfg_class && 'Need ' + t.lfg_class, t.lfg_zone].filter(Boolean).join(' · '), ' · '),
    el('span', { class: 'meta' }, nameOf(t.author) + ' · ' + ago(t.last_post_at))))))
    : el('div', { class: 'card' }, empty(slug === 'lfg' ? 'Nobody is looking for a group right now.' : 'No threads yet. Be the first.'));

  let composer = null;
  if (rank() >= 1) {
    const f = form({}, async v => {
      const row = { board: slug, author: uid(), title: v.title.trim(), body: v.body.trim() };
      if (slug === 'lfg') Object.assign(row, { lfg_levels: v.lfg_levels.trim() || null, lfg_class: v.lfg_class.trim() || null, lfg_zone: v.lfg_zone.trim() || null });
      try { const made = await q(sb.from('vk_threads').insert(row).select('id').single()); location.hash = '#thread/' + made.id; }
      catch (e) { say(friendly(e), true); }
    },
      field('Title', el('input', { name: 'title', required: true, maxLength: 120 })),
      slug === 'lfg' && el('div', { class: 'form inline' },
        field('Level range', el('input', { name: 'lfg_levels', maxLength: 40, placeholder: '20-25' })),
        field('Class needed', el('input', { name: 'lfg_class', maxLength: 60, placeholder: 'Healer, any' })),
        field('Zone', el('input', { name: 'lfg_zone', maxLength: 60, placeholder: 'Blackburrow' }))),
      field(slug === 'lfg' ? 'Details' : 'Post', el('textarea', { name: 'body', required: true, maxLength: 8000 }), slug === 'lfg' ? 'LFG posts drop off the board after 24 hours.' : null),
      el('div', {}, submit('Post thread')));
    composer = drawer(slug === 'lfg' ? 'Post an LFG' : 'Start a thread', f);
  } else {
    composer = el('p', { class: 'mute small', style: 'margin-top:12px' }, me ? 'Only sworn Knights can post. Apply from the Deck.' : 'Sign in and join to post.');
  }
  return [...head, list, composer];
}

async function boardList() {
  const rows = await q(sb.from('vk_threads').select('board,created_at').limit(2000));
  const count = slug => rows.filter(r => r.board === slug && (slug !== 'lfg' || isLive(r.created_at, 24))).length;
  return [el('h2', {}, 'Forums'), el('div', { class: 'boards' }, boards.map(b => {
    const open = b.public_read || rank() >= 1;
    const n = count(b.slug);
    return el('a', { class: 'card board', href: '#forums/' + b.slug }, el('b', {}, b.name), el('span', {}, b.blurb),
      el('span', { class: 'meta', style: 'display:block;margin-top:6px' },
        open ? (b.slug === 'lfg' ? `${n} looking now` : `${n} ${n === 1 ? 'thread' : 'threads'}`) : 'Knights only'));
  }))];
}

async function thread(id) {
  await loadBoards();
  if (!/^[0-9a-f-]{36}$/i.test(id || '')) return [el('p', {}, 'That thread link is not valid.'), el('a', { href: '#forums' }, 'Back to the forums')];
  const [t, posts] = await Promise.all([
    q(sb.from('vk_threads').select('*').eq('id', id).maybeSingle()),
    q(sb.from('vk_posts').select('*').eq('thread', id).order('created_at').limit(1000)),
  ]);
  if (!t) return [el('p', {}, 'That thread is gone, or it is on a board for Knights only.'), el('a', { href: '#forums' }, 'Back to the forums')];
  const mod = rank() >= 2, mine = t.author === uid() && rank() >= 1;
  const setFlag = (col, val, msg) => async () => { if (await attempt(() => q(sb.from('vk_threads').update({ [col]: val }).eq('id', id)), msg)) route(); };
  const onePost = (p, isHead) => el('div', { class: 'post' }, avatar(members.get(p.author)),
    el('div', {}, el('div', { class: 'row' }, el('span', { class: 'by' }, nameOf(p.author)), el('span', { class: 'meta' }, rankOf(p.author) + ' · ' + ago(p.created_at))),
      bodyText(p.body),
      !isHead && (mod || (p.author === uid() && rank() >= 1)) && el('div', { class: 'row', style: 'margin-top:8px' },
        button('Delete', 'danger sm', async () => {
          if (!confirm('Delete this reply? This cannot be undone.')) return;
          if (await attempt(() => q(sb.from('vk_posts').delete().eq('id', p.id)), 'Reply deleted.')) route();
        }))));

  const out = [
    el('p', { class: 'crumb' }, el('a', { href: '#forums' }, 'Forums'), ' / ', el('a', { href: '#forums/' + t.board }, boardName(t.board))),
    el('h2', {}, t.title),
    el('p', { class: 'row', style: 'margin:-8px 0 12px' }, t.pinned && el('span', { class: 'pill' }, 'Pinned'), t.locked && el('span', { class: 'pill steel' }, 'Locked'),
      t.board === 'lfg' && el('span', { class: 'meta' }, [t.lfg_levels && 'Levels ' + t.lfg_levels, t.lfg_class && 'Need ' + t.lfg_class, t.lfg_zone].filter(Boolean).join(' · ')),
      t.board === 'lfg' && !isLive(t.created_at, 24) && el('span', { class: 'pill steel' }, 'Expired')),
    el('div', { class: 'card' }, onePost(t, true), posts.map(p => onePost(p, false))),
  ];
  if (mod || mine) {
    out.push(el('div', { class: 'row', style: 'margin-top:12px' },
      mod && button(t.pinned ? 'Unpin' : 'Pin', 'alt sm', setFlag('pinned', !t.pinned, t.pinned ? 'Unpinned.' : 'Pinned.')),
      mod && button(t.locked ? 'Unlock' : 'Lock', 'alt sm', setFlag('locked', !t.locked, t.locked ? 'Unlocked.' : 'Locked.')),
      button('Delete thread', 'danger sm', async () => {
        if (!confirm('Delete this whole thread and its replies? This cannot be undone.')) return;
        if (await attempt(() => q(sb.from('vk_threads').delete().eq('id', id)), 'Thread deleted.')) location.hash = '#forums/' + t.board;
      })));
  }
  if (rank() >= 1 && !t.locked) {
    out.push(el('div', { class: 'card', style: 'margin-top:14px' }, el('h3', {}, 'Reply'), form({}, async (v, f) => {
      if (await attempt(() => q(sb.from('vk_posts').insert({ thread: id, author: uid(), body: v.body.trim() })))) { f.reset(); route(); }
    }, el('textarea', { name: 'body', required: true, maxLength: 8000, 'aria-label': 'Your reply' }), el('div', {}, submit('Post reply')))));
  } else if (t.locked) out.push(el('p', { class: 'mute small', style: 'margin-top:12px' }, 'This thread is locked.'));
  else out.push(el('p', { class: 'mute small', style: 'margin-top:12px' }, me ? 'Only sworn Knights can reply.' : 'Sign in and join to reply.'));
  return out;
}

// ---------- Roster ----------
async function roster(arg) {
  const [chars] = await Promise.all([q(sb.from('vk_characters').select('*').order('is_main', { ascending: false }).order('level', { ascending: false })), loadMembers()]);
  const mentorsOnly = arg === 'mentors';
  const byUser = new Map();
  for (const c of chars) { if (!byUser.has(c.user_id)) byUser.set(c.user_id, []); byUser.get(c.user_id).push(c); }
  const knights = [...members.values()].filter(m => m.rank >= 1 && (!mentorsOnly || (byUser.get(m.user_id) || []).some(c => c.mentor_note)));

  const out = [el('div', { class: 'spread' }, el('h2', {}, mentorsOnly ? 'Mentors' : 'Roster'),
    el('a', { class: 'btn alt sm', href: mentorsOnly ? '#roster' : '#roster/mentors' }, mentorsOnly ? 'Show everyone' : 'Show mentors'))];
  if (mentorsOnly) out.push(el('p', { class: 'mute', style: 'margin-bottom:14px' }, 'The fifth tenet: leave them better. These Knights have offered to teach.'));

  for (let r = 4; r >= 1; r--) {
    const group = knights.filter(m => m.rank === r).sort((a, b) => a.name.localeCompare(b.name));
    if (!group.length) continue;
    out.push(el('h3', { class: 'rank-h' }, RANKS[r] + (group.length > 1 && r !== 4 ? 's' : '')), el('div', { class: 'knights' }, group.map(m => el('div', { class: 'knight' },
      avatar(m), el('div', {}, el('span', { class: 'name' }, m.name),
        el('ul', {}, (byUser.get(m.user_id) || []).map(c => el('li', {},
          el('b', {}, c.name), ` · ${c.level} ${c.class} `, c.is_main && el('span', { class: 'pill' }, 'Main'), c.raid_ready && el('span', { class: 'pill steel' }, 'Raid ready'),
          c.mentor_note && el('div', { class: 'meta' }, 'Teaches: ' + c.mentor_note))),
          !(byUser.get(m.user_id) || []).length && el('li', { class: 'meta' }, 'No characters listed yet.')))))));
  }
  if (!knights.length) {
    out.push(mentorsOnly ? empty('No mentors listed yet. Add a note to one of your characters to offer.')
      : el('div', { class: 'card' }, el('h3', {}, 'Founding Knights'),
        el('ul', { class: 'founders' }, FOUNDERS.map(([n, r]) => el('li', {}, n, el('small', {}, r)))),
        el('p', { class: 'mute', style: 'margin-top:10px' }, 'The full roster fills in as Knights sign in and list their characters.')));
  }
  if (rank() >= 1) out.push(myCharacters(byUser.get(uid()) || []));
  return out;
}

function myCharacters(mine) {
  const editor = (c) => form({}, async v => {
    const row = { name: v.name.trim(), class: v.class, level: +v.level, is_main: v.is_main === 'on', raid_ready: v.raid_ready === 'on', mentor_note: v.mentor_note.trim() || null };
    const ok = await attempt(() => q(c ? sb.from('vk_characters').update(row).eq('id', c.id) : sb.from('vk_characters').insert({ ...row, user_id: uid() })), c ? 'Character saved.' : 'Character added.');
    if (ok) route();
  },
    el('div', { class: 'form inline' },
      field('Name', el('input', { name: 'name', required: true, maxLength: 40, value: c ? c.name : '' })),
      field('Class', select('class', CLASSES, c && c.class)),
      field('Level', el('input', { name: 'level', type: 'number', min: 1, max: 60, required: true, value: c ? c.level : 1 })),
      check('Main', 'is_main', c && c.is_main), check('Raid ready', 'raid_ready', c && c.raid_ready)),
    field('I can teach (optional)', el('input', { name: 'mentor_note', maxLength: 200, value: (c && c.mentor_note) || '', placeholder: 'Freeport routes, tanking, tradeskills…' }), 'Filling this in lists you as a mentor.'),
    el('div', { class: 'row' }, submit(c ? 'Save' : 'Add character', 'sm'),
      c && button('Remove', 'danger sm', async () => {
        if (!confirm(`Remove ${c.name} from the roster? Raid sign-ups made with this character go too.`)) return;
        if (await attempt(() => q(sb.from('vk_characters').delete().eq('id', c.id)), 'Character removed.')) route();
      })));
  return el('div', { class: 'card', style: 'margin-top:22px' }, el('h3', {}, 'Your characters'),
    mine.map(c => drawer(`${c.name} · ${c.level} ${c.class}`, editor(c))), drawer('Add a character', editor(null), !mine.length));
}

// ---------- Raids ----------
async function raids() {
  const [rows, signups, chars] = await Promise.all([
    q(sb.from('vk_raids').select('*').order('starts_at').limit(300)),
    q(sb.from('vk_raid_signups').select('*').limit(5000)),
    q(sb.from('vk_characters').select('id,user_id,name,class,level')),
  ]);
  const charOf = new Map(chars.map(c => [c.id, c]));
  const mine = chars.filter(c => c.user_id === uid());
  const cutoff = Date.now() - 4 * 3600000;
  const upcoming = rows.filter(r => new Date(r.starts_at).getTime() >= cutoff);
  const past = rows.filter(r => new Date(r.starts_at).getTime() < cutoff).reverse();

  const card = r => {
    const ss = signups.filter(s => s.raid === r.id);
    const need = raidNeeds(r, ss);
    const short = ROLES.filter(([k]) => need[k] > 0).map(([k, label]) => `${need[k]} ${label.toLowerCase()}${need[k] > 1 && (k === 'tank' || k === 'healer') ? 's' : ''}`);
    const wantsAny = ROLES.some(([k]) => r['want_' + k] > 0);
    const my = ss.find(s => s.user_id === uid());
    const isPast = new Date(r.starts_at).getTime() < cutoff;
    const who = s => { const c = charOf.get(s.character); return c ? `${c.name} (${c.level} ${c.class})` : nameOf(s.user_id); };
    return el('div', { class: 'card' },
      el('div', { class: 'spread', style: 'margin-bottom:4px' }, el('h3', { style: 'margin:0;font-size:1.25rem' }, r.target),
        !isPast && wantsAny && el('span', { class: 'need' + (short.length ? '' : ' full') }, short.length ? 'Still need: ' + short.join(', ') : 'Full group')),
      el('p', {}, el('b', {}, fmtWhen(r.starts_at)), el('span', { class: 'meta' }, ' · your time · led by ' + nameOf(r.leader))),
      r.notes && bodyText(r.notes),
      el('div', { class: 'roles' }, ROLES.map(([k, label]) => {
        const yes = ss.filter(s => s.role === k && s.answer === 'yes'), maybe = ss.filter(s => s.role === k && s.answer === 'maybe');
        return el('div', { class: 'role' }, el('b', {}, label, el('span', {}, `${yes.length} / ${r['want_' + k]}`)),
          el('ul', {}, yes.map(s => el('li', {}, who(s))), maybe.map(s => el('li', { class: 'maybe' }, who(s) + ' (maybe)'))));
      })),
      ss.some(s => s.answer === 'no') && el('p', { class: 'meta' }, 'Can’t make it: ' + ss.filter(s => s.answer === 'no').map(s => nameOf(s.user_id)).join(', ')),
      !isPast && rank() >= 1 && (mine.length
        ? form({ class: 'form inline', style: 'margin-top:10px' }, async v => {
          const ok = await attempt(() => q(sb.from('vk_raid_signups').upsert({ raid: r.id, user_id: uid(), character: v.character, role: v.role, answer: v.answer }, { onConflict: 'raid,user_id' })), 'Sign-up saved.');
          if (ok) route();
        },
          field('Character', select('character', mine.map(c => [c.id, `${c.name} · ${c.level} ${c.class}`]), my && my.character)),
          field('Role', select('role', ROLES, my && my.role)),
          field('Coming?', select('answer', [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']], my && my.answer)),
          submit(my ? 'Update' : 'Sign up', 'sm'))
        : el('p', { class: 'mute small' }, 'List a character on the ', el('a', { href: '#roster' }, 'Roster'), ' tab to sign up.')),
      rank() >= 3 && el('div', {}, drawer('Edit raid', raidForm(r)), el('div', { class: 'row', style: 'margin-top:10px' },
        button('Delete raid', 'danger sm', async () => {
          if (!confirm(`Delete the ${r.target} raid and its sign-ups? This cannot be undone.`)) return;
          if (await attempt(() => q(sb.from('vk_raids').delete().eq('id', r.id)), 'Raid deleted.')) route();
        }))));
  };

  const out = [el('h2', {}, 'Raids'), el('p', { class: 'mute', style: 'margin:-8px 0 14px' }, 'Times are shown in your own time zone.')];
  out.push(upcoming.length ? el('div', { class: 'stack' }, upcoming.map(card)) : el('div', { class: 'card' }, empty('No raids planned. Elders can post one below.')));
  if (rank() >= 3) out.push(drawer('Plan a raid', raidForm(null)));
  if (past.length) out.push(drawer(`Past raids (${past.length})`, el('div', { class: 'stack' }, past.slice(0, 30).map(card))));
  return out;
}

function raidForm(r) {
  const num = (name, label) => field(label, el('input', { name, type: 'number', min: 0, max: 40, required: true, value: r ? r[name] : 0 }));
  return form({}, async v => {
    const starts_at = toUtcIso(v.when);
    if (!starts_at) return say('Pick a date and time for the raid.', true);
    const row = { target: v.target.trim(), starts_at, notes: v.notes.trim(), want_tank: +v.want_tank, want_healer: +v.want_healer, want_dps: +v.want_dps, want_support: +v.want_support };
    const ok = await attempt(() => q(r ? sb.from('vk_raids').update(row).eq('id', r.id) : sb.from('vk_raids').insert({ ...row, leader: uid() })), r ? 'Raid saved.' : 'Raid posted.');
    if (ok) route();
  },
    el('div', { class: 'form inline' },
      field('Target', el('input', { name: 'target', required: true, maxLength: 80, value: r ? r.target : '' })),
      field('When (your time)', el('input', { name: 'when', type: 'datetime-local', required: true, value: r ? toLocalInput(r.starts_at) : '' }))),
    el('div', { class: 'form inline' }, num('want_tank', 'Tanks wanted'), num('want_healer', 'Healers wanted'), num('want_dps', 'Damage wanted'), num('want_support', 'Support wanted')),
    field('Notes', el('textarea', { name: 'notes', maxLength: 2000, value: r ? r.notes : '', placeholder: 'Meet spot, level range, what to bring.' })),
    el('div', {}, submit(r ? 'Save raid' : 'Post raid', 'sm')));
}

// ---------- Kill board and loot ----------
async function kills() {
  const [rows, loot] = await Promise.all([
    q(sb.from('vk_kills').select('*').order('killed_on', { ascending: false }).limit(500)),
    rank() >= 1 ? q(sb.from('vk_loot').select('*').order('created_at', { ascending: false }).limit(300)) : [],
  ]);
  const elder = rank() >= 3;
  const del = (table, id, what) => button('Remove', 'danger sm', async () => {
    if (!confirm(`Remove ${what}? This cannot be undone.`)) return;
    if (await attempt(() => q(sb.from(table).delete().eq('id', id)), 'Removed.')) route();
  });
  const out = [el('h2', {}, 'Kill board'),
    rows.length ? el('div', { class: 'card scroll' }, el('table', { class: 'kills' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Target'), el('th', {}, 'Date'), el('th', {}, 'Led by'), el('th', {}, 'Notes'), elder && el('th', {}, ''))),
      el('tbody', {}, rows.map(k => el('tr', {}, el('td', {}, k.target), el('td', {}, fmtDay(k.killed_on)), el('td', {}, k.led_by), el('td', {}, k.note),
        elder && el('td', {}, del('vk_kills', k.id, k.target)))))))
      : el('div', { class: 'card' }, empty('Nothing downed yet. What we pull, we kill, and it gets written here.'))];
  if (elder) {
    out.push(drawer('Record a kill', form({}, async v => {
      const ok = await attempt(() => q(sb.from('vk_kills').insert({ target: v.target.trim(), killed_on: v.killed_on, led_by: v.led_by.trim(), note: v.note.trim(), added_by: uid() })), 'Kill recorded.');
      if (ok) route();
    },
      el('div', { class: 'form inline' },
        field('Target', el('input', { name: 'target', required: true, maxLength: 80 })),
        field('Date', el('input', { name: 'killed_on', type: 'date', required: true, value: toLocalInput(new Date().toISOString()).slice(0, 10) })),
        field('Led by', el('input', { name: 'led_by', maxLength: 40 }))),
      field('Notes', el('input', { name: 'note', maxLength: 300 })),
      el('div', {}, submit('Record kill', 'sm')))));
  }

  out.push(el('h2', { style: 'margin-top:30px' }, 'Loot log'));
  if (rank() < 1) out.push(el('div', { class: 'card' }, el('p', {}, 'The loot log is open to sworn Knights. Loot follows need, and every call is written down where the guild can see it.')));
  else {
    out.push(loot.length ? el('div', { class: 'card' }, el('ul', { class: 'list' }, loot.map(l => el('li', {},
      el('div', { class: 'row' }, el('span', { class: 'pill' + (l.need ? '' : ' steel') }, l.need ? 'Need' : 'Greed'), el('b', {}, l.item), el('span', {}, 'to ' + l.winner),
        el('span', { class: 'meta' }, [l.raid_target, fmtDay(l.created_at), 'logged by ' + nameOf(l.logged_by)].filter(Boolean).join(' · ')),
        elder && del('vk_loot', l.id, l.item))))))
      : el('div', { class: 'card' }, empty('No loot logged yet.')));
    if (elder) {
      out.push(drawer('Log a drop', form({}, async v => {
        const ok = await attempt(() => q(sb.from('vk_loot').insert({ item: v.item.trim(), winner: v.winner.trim(), need: v.need === 'need', raid_target: v.raid_target.trim(), logged_by: uid() })), 'Drop logged.');
        if (ok) route();
      },
        el('div', { class: 'form inline' },
          field('Item', el('input', { name: 'item', required: true, maxLength: 80 })),
          field('Went to', el('input', { name: 'winner', required: true, maxLength: 40 })),
          field('Call', select('need', [['need', 'Need'], ['greed', 'Greed']])),
          field('From', el('input', { name: 'raid_target', maxLength: 80, placeholder: 'Raid or camp' }))),
        el('div', {}, submit('Log drop', 'sm')))));
    }
  }
  return out;
}

// ---------- Officers ----------
async function officers() {
  if (rank() < 2) return [el('h2', {}, 'Officers'), el('p', {}, 'This room is for Officers, Elders and the Master.')];
  const [apps] = await Promise.all([q(sb.from('vk_applications').select('*').eq('status', 'pending').order('created_at')), loadMembers()]);
  const decide = (a, yes) => async () => {
    if (!yes && !confirm(`Decline ${nameOf(a.user_id)}?`)) return;
    if (await attempt(() => q(sb.rpc('vk_decide_application', { p_user: a.user_id, p_accept: yes })), yes ? 'Sworn in. Welcome them.' : 'Application declined.')) route();
  };
  const out = [el('h2', {}, 'Applications'),
    apps.length ? el('div', { class: 'stack' }, apps.map(a => el('div', { class: 'card' },
      el('div', { class: 'row' }, avatar(members.get(a.user_id)), el('b', {}, nameOf(a.user_id)), el('span', { class: 'meta' }, `as ${a.char_name} · level ${a.level} ${a.class} · ${ago(a.created_at)}`)),
      a.note && bodyText(a.note),
      el('div', { class: 'row', style: 'margin-top:10px' }, button('Accept', 'sm', decide(a, true)), button('Decline', 'danger sm', decide(a, false))))))
      : el('div', { class: 'card' }, empty('No applications waiting.'))];

  if (rank() >= 3) {
    const list = [...members.values()].filter(m => m.rank >= 1).sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));
    out.push(el('h2', { style: 'margin-top:30px' }, 'Ranks'), el('div', { class: 'card' }, el('ul', { class: 'list' }, list.map(m => {
      const options = [0, 1, 2, 3, 4].filter(r => r === m.rank || canSetRank(rank(), m.rank, r, m.user_id === uid()));
      const label = r => (r === 0 ? 'Remove from the guild' : RANKS[r]);
      return el('li', {}, el('div', { class: 'row' }, avatar(m), el('b', {}, m.name), el('span', { class: 'meta' }, RANKS[m.rank]),
        options.length > 1 && form({ class: 'row', style: 'margin-left:auto' }, async v => {
          const r = +v.rank;
          if (r === m.rank) return;
          if (r === 0 && !confirm(`Remove ${m.name} from the guild? They will have to apply again.`)) return;
          if (await attempt(() => q(sb.rpc('vk_set_rank', { p_user: m.user_id, p_rank: r })), `${m.name} is now ${r === 0 ? 'out of the guild' : (r === 1 ? 'a ' : 'an ') + RANKS[r]}.`)) route();
        }, el('select', { name: 'rank', 'aria-label': 'Rank for ' + m.name, style: 'width:auto' }, options.map(r => el('option', { value: r, selected: r === m.rank }, label(r)))), submit('Set', 'alt sm'))));
    }))));
  }
  return out;
}

// ---------- start ----------
window.addEventListener('hashchange', route);
const params = new URLSearchParams(location.search);
if (params.get('error_description') || params.get('error')) {
  say('Discord sign-in did not finish: ' + (params.get('error_description') || params.get('error')), true);
  history.replaceState(null, '', location.pathname + location.hash);
}
drawHead();
sb.auth.onAuthStateChange((event, session) => { setTimeout(() => onSession(session), 0); });
loadMembers().catch(() => {}).then(() => { if (!me) route(); });
