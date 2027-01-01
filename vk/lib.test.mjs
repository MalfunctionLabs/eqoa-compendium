import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, linkify, toUtcIso, fmtWhen, isLive, raidNeeds, canSetRank } from './lib.js';

test('ranks', () => {
  assert.deepEqual(RANKS, ['Applicant', 'Member', 'Officer', 'Elder', 'Master']);
});

test('linkify keeps markup as text and links only http(s)', () => {
  const parts = linkify('<script>x</script> https://a.b/c.');
  assert.deepEqual(parts, [
    { t: 'text', v: '<script>x</script> ' },
    { t: 'link', v: 'https://a.b/c' },
    { t: 'text', v: '.' },
  ]);
  assert.deepEqual(linkify('javascript:alert(1)'), [{ t: 'text', v: 'javascript:alert(1)' }]);
  assert.deepEqual(linkify(''), []);
  assert.deepEqual(linkify(null), []);
  assert.deepEqual(linkify('see (http://x.y/z) ok').map(p => p.v), ['see (', 'http://x.y/z', ') ok']);
});

test('isLive', () => {
  const now = new Date('2027-01-02T00:00:00Z');
  assert.equal(isLive('2027-01-01T00:01:00Z', 24, now), true);
  assert.equal(isLive('2026-12-31T23:59:00Z', 24, now), false);
  assert.equal(isLive('not a date', 24, now), false);
});

test('raidNeeds counts only yes answers and never goes below zero', () => {
  const raid = { want_tank: 2, want_healer: 1, want_dps: 0, want_support: 1 };
  const signups = [
    { role: 'tank', answer: 'yes' }, { role: 'tank', answer: 'maybe' },
    { role: 'healer', answer: 'yes' }, { role: 'healer', answer: 'yes' },
    { role: 'dps', answer: 'yes' }, { role: 'support', answer: 'no' },
  ];
  assert.deepEqual(raidNeeds(raid, signups), { tank: 1, healer: 0, dps: 0, support: 1 });
  assert.deepEqual(raidNeeds(raid, null), { tank: 2, healer: 1, dps: 0, support: 1 });
});

test('canSetRank mirrors the database rule', () => {
  assert.equal(canSetRank(3, 1, 2, false), true);
  assert.equal(canSetRank(3, 1, 4, false), false);
  assert.equal(canSetRank(3, 1, 3, false), false);
  assert.equal(canSetRank(4, 3, 4, false), false);
  assert.equal(canSetRank(4, 3, 2, false), true);
  assert.equal(canSetRank(4, 1, 3, false), true);
  assert.equal(canSetRank(2, 0, 1, false), false);
  assert.equal(canSetRank(3, 1, 2, true), false);
  assert.equal(canSetRank(3, 3, 1, false), false);
  assert.equal(canSetRank(3, 1, -1, false), false);
});

test('fmtWhen shows the same instant in the viewer zone', () => {
  const s = fmtWhen('2027-01-03T02:00:00Z', 'en-US', 'America/Denver');
  assert.match(s, /Jan 2/);
  assert.match(s, /7:00/);
  assert.match(s, /PM/);
  assert.equal(fmtWhen('nope'), '');
});

test('toUtcIso turns a local picker value into the same instant', () => {
  const v = '2027-01-02T19:00';
  assert.equal(toUtcIso(v), new Date(2027, 0, 2, 19, 0).toISOString());
  assert.equal(toUtcIso(''), '');
  assert.equal(toUtcIso('garbage'), '');
});
