/* EQOA Companion App, browser version: which map pictures to fetch, and when.
   Copyright (C) 2026-2027 Malfunction Labs. GNU AGPL v3 or later; see /app/.
   Only what's on screen is asked for, a few at a time, and a picture that fails is asked for again. */
(function (root) {
  'use strict';
  /** The pictures a square needs, by how many pixels wide it is on screen: 0 is the whole-land picture alone. */
  const tier = need => need <= 160 ? 0 : need <= 320 ? 256 : need <= 700 ? 512 : 1024;

  /** fetch one picture: done(picture), failed(). Gives back a way to stop it. */
  const picture = (url, done, failed) => { const p = new Image(); p.onload = () => done(p); p.onerror = failed; p.src = url; return () => { p.onload = p.onerror = null; p.src = ''; }; };

  class Squares {
    constructor({ changed, load = picture, atOnce = 6, room = 40, waits = [1, 3, 8, 15, 30], slow = 45 }) { Object.assign(this, { changed, load, atOnce, room, waits, slow, all: new Map(), list: [], busy: 0, tick: 0 }); }
    /** What's on screen now, the most wanted first. All else that is waiting or on its way is dropped. */
    want(urls) {
      const now = new Set(urls), was = new Set(this.list); this.list = [...now];
      for (const [u, p] of this.all) if (!now.has(u) && p.state !== 'ok' || p.state === 'bad' && !was.has(u)) this.drop(u);
      this.pump();
    }
    /** Ask again for what failed: the connection is back, or the map is. */
    again() { for (const [u, p] of this.all) if (p.state === 'bad') this.drop(u); this.pump(); }
    get(url) { const p = this.all.get(url); if (!p || p.state !== 'ok') return null; p.used = ++this.tick; return p.pic; }
    drop(url) { const p = this.all.get(url); if (!p) return; clearTimeout(p.timer); if (p.state === 'load') { this.busy--; p.state = 'gone'; p.stop(); } p.state = 'gone'; this.all.delete(url); }
    pump() { for (const u of this.list) { if (this.busy >= this.atOnce) return; const p = this.all.get(u); if (!p || p.state === 'again') this.ask(u, p || { tries: 0 }); } }
    ask(url, p) {
      this.all.set(url, p); p.state = 'load'; this.busy++; let over = false;
      const end = () => { if (over || p.state !== 'load') return false; over = true; clearTimeout(p.timer); this.busy--; return true; };
      const failed = () => {
        if (!end()) return; p.state = 'bad'; const wait = this.waits[Math.min(p.tries++, this.waits.length - 1)]; // and on, for as long as it's on screen
        p.timer = setTimeout(() => { p.state = 'again'; this.pump(); }, wait * 1000); this.pump();
      };
      // one that never answers would hold up the rest
      p.timer = setTimeout(() => { const stop = p.stop; failed(); stop(); }, this.slow * 1000);
      p.stop = () => {}; p.stop = this.load(url, pic => { if (!end()) return; p.state = 'ok'; p.pic = pic; p.used = ++this.tick; this.trim(); this.pump(); this.changed(); }, failed) || p.stop;
    }
    /** Let the ones not seen for longest go; never one that's on screen. */
    trim() {
      const ok = [...this.all].filter(([, p]) => p.state === 'ok'), on = new Set(this.list); let over = ok.length - this.room; if (over <= 0) return;
      for (const [u] of ok.filter(([u]) => !on.has(u)).sort((a, b) => a[1].used - b[1].used)) { if (over-- <= 0) return; this.drop(u); }
    }
  }
  const out = { Squares, tier };
  if (typeof module === 'object' && module.exports) module.exports = out; else Object.assign(root.EQOA, out);
})(typeof self === 'undefined' ? this : self);
