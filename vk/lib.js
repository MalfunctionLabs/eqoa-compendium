// Small helpers for the Violent Knights page. No DOM, no network, so they can be tested with node --test.

export const RANKS = ['Applicant', 'Member', 'Officer', 'Elder', 'Master'];

export const CLASSES = ['Warrior', 'Paladin', 'Shadowknight', 'Ranger', 'Monk', 'Bard', 'Rogue', 'Druid', 'Shaman',
  'Cleric', 'Magician', 'Necromancer', 'Enchanter', 'Wizard', 'Alchemist'];

export const ROLES = [['tank', 'Tank'], ['healer', 'Healer'], ['dps', 'Damage'], ['support', 'Support']];

// Splits text into plain parts and http(s) links. Everything else, markup included, stays plain text.
export function linkify(text) {
  const s = text == null ? '' : String(text);
  const out = [];
  const re = /https?:\/\/[^\s<>"']+/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    let url = m[0];
    const trail = url.match(/[.,!?;:)\]]+$/);
    if (trail) url = url.slice(0, -trail[0].length);
    if (url.length <= 8) continue;
    if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) });
    out.push({ t: 'link', v: url });
    last = m.index + url.length;
    re.lastIndex = last;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}

// Value of <input type="datetime-local"> (viewer's own zone) to a UTC ISO string.
export function toUtcIso(localValue) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(localValue || '');
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return isNaN(d) ? '' : d.toISOString();
}

// UTC ISO string to a <input type="datetime-local"> value in the viewer's zone.
export function toLocalInput(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fmtWhen(iso, locale, timeZone) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short', timeZone,
  }).format(d);
}

export function fmtDay(iso, locale) {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso + 'T12:00:00' : iso);
  if (isNaN(d)) return '';
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' }).format(d);
}

export function ago(iso, now = new Date()) {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const min = Math.max(0, Math.round((now.getTime() - t) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 60 ? `${d} d ago` : fmtDay(iso);
}

export function isLive(createdIso, hours, now = new Date()) {
  const t = new Date(createdIso).getTime();
  if (isNaN(t)) return false;
  return now.getTime() - t < hours * 3600000;
}

export function raidNeeds(raid, signups) {
  const need = { tank: 0, healer: 0, dps: 0, support: 0 };
  for (const k of Object.keys(need)) {
    const have = (signups || []).filter(s => s.role === k && s.answer === 'yes').length;
    need[k] = Math.max(0, (raid['want_' + k] || 0) - have);
  }
  return need;
}

// Same rule as the database function vk_set_rank.
export function canSetRank(myRank, targetRank, newRank, sameUser) {
  if (sameUser || myRank < 3) return false;
  if (targetRank >= myRank) return false;
  if (!Number.isInteger(newRank) || newRank < 0) return false;
  return newRank < myRank;
}
