/* =====================================================================
   bubbles.js — chat bubbles, done the way Roblox's own bubble chat is
   (their ask, 2026-12-16: "default roblox chat bubble has smooth
   animation and can stack of 3"). BubbleChatConfiguration's defaults:
   up to 3 per player (MaxBubbles), 30 s each (BubbleDuration), 6 px
   between them (BubblesSpacing), RGB 250 behind RGB 57,59,61 text. The
   newest sits at the bottom, next to the head, with the tail; it grows
   in, the older ones slide up, and a 4th pushes the oldest off the top
   (as their video, measured: ~0.25 s, no overshoot). They shrink with
   distance as the name tag does (ui.js updateTags places them), hide
   behind walls, turn into one "..." bubble past 20 m (MinimizeDistance,
   40 studs: two studs to the metre here) and go past 50 m (MaxDistance,
   100 studs).
   In a match or the FFA server they also hang under the speaker's
   picture on the top bar, the newest at the top with the tail pointing
   up at it (their Rivals pictures, 2026-12-16: four of them there).
   ===================================================================== */
'use strict';

const BUB_MAX = 3, BUB_LIFE = 30, BUB_GAP = 6;     // Roblox's MaxBubbles, BubbleDuration (s), BubblesSpacing (px)
const BUB_MINI = 20, BUB_FAR = 50;                 // Roblox's MinimizeDistance 40 and MaxDistance 100 studs, in metres
const BUB_CARD_MAX = 4;                            // under a top-bar picture (their Rivals picture shows four)
const BUB_OUT_MS = 260;                            // a bubble going: fade + slide (CSS .bub.out)

const Bubbles = {
  layer: null, cardLayer: null, live: new Set(),

  init() { this.layer = $('bubbles'); this.cardLayer = $('scbub'); },

  /** someone said something: a bubble over their head, and under their picture on the top bar in a match */
  say(a, text) {
    text = String(text || '').slice(0, 200);
    if (!text) return;
    if (!a.bub) a.bub = this.stack(this.layer, 'bstk', 1);
    this.push(a.bub, text, BUB_MAX);
    if (this.cardEl(a)) {
      if (!a.cbub) a.cbub = this.stack(this.cardLayer, 'bstk scb', -1);
      this.push(a.cbub, text, BUB_CARD_MAX);
    }
    this.live.add(a);
  },
  has(a) { return !!(a.bub && a.bub.list.length); },

  /** a stack: an anchor with no size (placed and scaled each frame), its bubbles hanging off it. dir 1: they go up
      (over a head), -1: down (under a picture) */
  stack(layer, cls, dir) {
    const el = document.createElement('div');
    el.className = cls + ' off';
    layer.appendChild(el);
    return { el, dir, list: [], dots: null, on: false, mini: false, seen: -1, key: '' };
  },
  push(s, text, max) {
    const el = document.createElement('div');
    el.className = 'bub in';
    el.textContent = text;
    s.el.appendChild(el);
    // (its height, once: the stack is laid out by it. An anchor that's off still lays out: visibility, not display)
    const b = { el, h: el.offsetHeight || 30, t: BUB_LIFE, off: 0 };
    s.list.push(b);
    el.addEventListener('animationend', () => el.classList.remove('in'), { once: true });
    this.lay(s, s.list.length - max);
  },
  /** where each bubble goes: the newest at the anchor, each older one further out by the ones before it and the gap.
      The first `drop` (oldest) go: they move out with the rest, fading */
  lay(s, drop) {
    let off = 0;
    for (let i = s.list.length - 1; i >= 0; i--) {
      const b = s.list[i];
      b.off = off;
      b.el.classList.toggle('tail', i === s.list.length - 1);
      b.el.style.translate = `-50% ${s.dir > 0 ? -off : off}px`;
      off += b.h + BUB_GAP;
    }
    for (let i = 0; i < drop; i++) this.fade(s, s.list[0], 0);
  },
  /** a bubble goes: out of the list at once, faded (and moved on a little, `more` px) before it's removed */
  fade(s, b, more) {
    const i = s.list.indexOf(b);
    if (i < 0) return;
    s.list.splice(i, 1);
    b.el.classList.add('out');
    b.el.classList.remove('in');
    if (more) b.el.style.translate = `-50% ${s.dir > 0 ? -(b.off + more) : b.off + more}px`;
    setTimeout(() => b.el.remove(), BUB_OUT_MS);
  },
  /** everything someone has goes at once (their body went: character.js destroy) */
  clear(a) {
    for (const k of ['bub', 'cbub']) if (a[k]) { a[k].el.remove(); a[k] = null; }
    this.live.delete(a);
  },

  /** over a head (ui.js updateTags): x, y the anchor on the 3D view (the top of the name tag, or the head), k the
      distance's scale, dist in metres; vis false: hidden (dead, behind a wall, off the screen) */
  place(a, x, y, k, dist, vis) {
    const s = a.bub;
    if (!s) return;
    s.seen = G.frame;
    const on = vis && dist < BUB_FAR && s.list.length > 0;
    if (on !== s.on) { s.el.classList.toggle('off', !on); s.on = on; }
    if (!on) return;
    const mini = dist > BUB_MINI;
    if (mini !== s.mini) {
      s.mini = mini;
      if (mini && !s.dots) {
        s.dots = document.createElement('div');
        s.dots.className = 'bub dots tail';
        s.dots.innerHTML = '<i></i><i></i><i></i>';
        s.el.appendChild(s.dots);
      }
      s.el.classList.toggle('mini', mini);
    }
    const key = `${x.toFixed(1)},${y.toFixed(1)},${k.toFixed(3)}`;
    if (key !== s.key) { s.key = key; s.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(3)})`; }
    const z = 2000 - Math.round(dist * 10);               // (a nearer one's over a further one's)
    if (z !== s.z) { s.z = z; s.el.style.zIndex = z; }
  },

  /** the picture on the top bar a bubble hangs under (the FFA server's column: under its points) */
  cardEl(a) {
    // the map vote's bar (its pictures: data-vk, the vote's key for them: yours, or their server ID)
    if (G.uiOpen === 'vote' && Match.vote) {
      let key = a === G.player ? Match.vote.me : a.netId;
      if (key == null && Net.online) for (const [id, p] of Net.players) if (p.agent === a) { key = id; break; }
      const el = key != null ? UI.el['vote-top'].querySelector(`.sc-m[data-vk="${CSS.escape(String(key))}"]`) : null;
      return el && el.getClientRects().length ? el : null;
    }
    if ((G.state !== 'match' && G.state !== 'spec') || !UI.scMembers) return null;
    const m = UI.scMembers.find(m => m.a === a);
    const el = m && m.el.isConnected ? (m.el.closest('.sc-rk') || m.el) : null;
    return el && el.getClientRects().length ? el : null;       // (the bar hidden: none)
  },

  update(dt) {
    const over = G.uiOpen === 'vote' || G.uiOpen === 'picker';
    if (over !== this.over) { this.over = over; this.cardLayer.classList.toggle('over', over); }
    for (const a of this.live) {
      let any = false;
      for (const k of ['bub', 'cbub']) {
        const s = a[k];
        if (!s) continue;
        for (let i = s.list.length - 1; i >= 0; i--) { const b = s.list[i]; b.t -= dt; if (b.t <= 0) this.fade(s, b, 8); }
        if (s.list.length) any = true;
      }
      // over the head: not placed this frame (not in G.agents: in a match while you're in the lobby, or gone) = hidden
      const s = a.bub;
      if (s && s.seen !== G.frame && s.on) { s.el.classList.add('off'); s.on = false; }
      // under the top bar's picture (each frame: the bar is drawn again when someone goes down or the score changes)
      const c = a.cbub;
      if (c) {
        const el = c.list.length ? this.cardEl(a) : null;
        if (el) {
          const r = el.getBoundingClientRect(), z = UI.scale || 1;
          const x = (r.left + r.width / 2) / z, y = r.bottom / z + 7;
          const key = `${x.toFixed(1)},${y.toFixed(1)}`;
          if (key !== c.key) { c.key = key; c.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
        }
        const on = !!el;
        if (on !== c.on) { c.el.classList.toggle('off', !on); c.on = on; }
        // (out of the match and the vote: what was under the bar goes)
        if (!el && G.state !== 'match' && G.state !== 'spec' && G.uiOpen !== 'vote') { c.el.remove(); a.cbub = null; }
      }
      if (!any) this.live.delete(a);
    }
  }
};
