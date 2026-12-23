/* =====================================================================
   prompts.js — what a map's ProximityPrompts look like (their ask,
   2026-12-23: "make the proximityprompt's UI more better make the appear
   animation the same as roblox studio and disappear animation the same as
   roblox studio and make the weird little white thing disappear").
     Roblox's own, number for number: its sizes, colours and tweens are
   those of the script that draws its default prompt (the ProximityPrompt.lua
   that comes with Roblox Studio), the pictures drawn here again as shapes.
     It shows: the key fades in at once (0.06 s), the dark box behind it
   and the words in 0.2 s, the words sliding out from under the key. Held
   (a HoldDuration): the box and the words go, the key grows, a ring fills
   round it. Used: it fades away, and comes back once the key's let go of.
   Out of reach: it goes the way it came.
     Which ones show, their keys and what they do: instances.js (Inst.tick).
   ===================================================================== */
'use strict';

const PP_RING = 2 * Math.PI * 26.5;          // the ring's way round (58 across, 5 thick)
const PP_BACK = 0.5;                         // s: a ring let go of runs back
/** the keys that aren't a letter: what's on them, and its size (Roblox's) */
const PP_KEYS = {
  LeftControl: ['Ctrl', 12], RightControl: ['Ctrl', 12], LeftAlt: ['Alt', 12], RightAlt: ['Alt', 12], F10: ['F10', 12], F11: ['F11', 12], F12: ['F12', 12],
  PageUp: ['PgUp', 8], PageDown: ['PgDn', 8], Home: ['Home', 8], End: ['End', 10], Insert: ['Ins', 10], Delete: ['Del', 10],
  Quote: ['\'', 14], Comma: [',', 14], Period: ['.', 14], Backquote: ['`', 14], Semicolon: [';', 14], Slash: ['/', 14], BackSlash: ['\\', 14], Minus: ['-', 14], Equals: ['=', 14], LeftBracket: ['[', 14], RightBracket: [']', 14],
  Zero: ['0', 14], One: ['1', 14], Two: ['2', 14], Three: ['3', 14], Four: ['4', 14], Five: ['5', 14], Six: ['6', 14], Seven: ['7', 14], Eight: ['8', 14], Nine: ['9', 14]
};
/** those with a picture on them (24 x 24) */
const PP_ICONS = {
  Return: 'M18 6v6.5H8.5M11.8 9 8 12.7l3.8 3.7', Backspace: 'M9 7h10v10H9l-5-5zM12 10l4 4M16 10l-4 4', LeftShift: 'M12 5.5 5.5 12H9v6h6v-6h3.5z', RightShift: 'M12 5.5 5.5 12H9v6h6v-6h3.5z',
  Tab: 'M5 9h12M14 6l3 3-3 3M19 6v6M19 15H7M10 12l-3 3 3 3M5 12v6', Space: 'M5 10v5h14v-5',
  Up: 'M12 18V7M7.5 11 12 6.5 16.5 11', Down: 'M12 6v11M7.5 13l4.500 4.500L16.500 13', Left: 'M18 12H7M11 7.500 6.500 12l4.500 4.500', Right: 'M6 12h11M13 7.500l4.500 4.500-4.500 4.500'
};
/** a finger tapping (25 x 31), for a touch screen */
const PP_TAP = '<svg class="ppx-ic" viewBox="0 0 25 31" style="width:25px;height:31px"><path fill="#fff" stroke="none" d="M9.300 8.500a2.300 2.300 0 0 1 4.600 0v7l5.600 1.200c2 .5 3.200 2 3 4l-.6 4.800c-.300 2.600-2 4.200-4.500 4.200h-4.600c-1.500 0-2.800-.6-3.700-1.800l-5.700-7.300c-1.200-1.600.7-3.700 2.500-2.600l3.400 2.100z"/><path fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" d="M6.200 11a6 6 0 1 1 10.800 0"/></svg>';
const _ppV = new THREE.Vector3();

const Prompts = {
  box: null, all: [],          // the page's layer for them; those on it: st (instances.js) with el (its element), gone (s since it was put away; null: showing)

  /** a prompt comes into reach: its box made, faded in. (Style Custom: none, a script draws its own, as Roblox's) */
  show(st) {
    st.prog = 0; st.back = 0; st.gone = null; st.at = st.at || new THREE.Vector3();
    if (st.k.sty === 'custom') return;
    this.box = this.box || document.getElementById('prompts');
    if (!this.box) return;
    const el = st.el = document.createElement('div');
    el.className = 'ppx off';
    // (a tap on it, or a click (ClickablePrompt), is its key: held, for one with a HoldDuration)
    el.addEventListener('pointerdown', e => { if (Inst.press(st)) { e.preventDefault(); e.stopPropagation(); } });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, () => { st.tap = false; });
    this.box.appendChild(el);
    this.all.push(st);
    this.words(st);
    void el.offsetWidth;          // (drawn once put away, so that it fades in)
    el.classList.add('in');
  },
  /** out of reach (or its part's gone): faded out, then off the page */
  hide(st) {
    if (!st.el || st.gone !== null) return;
    st.gone = 0;
    st.el.classList.remove('in', 'tap', 'held');
  },
  /** every one gone at once (another map) */
  clear() { for (const st of this.all) if (st.el) st.el.remove(); this.all = []; },

  /** its key and its words, made again when they've changed (a script's changed them, a controller's picked up) */
  words(st) {
    const k = st.k, sc = Input.scheme, key = sc === 'touch' ? '' : Inst.keyName(k), as = [sc, key, k.at, k.ot, k.hold > 0].join('\n');
    if (as === st.as) return;
    st.as = as;
    const at = String(k.at === undefined || k.at === null ? '' : k.at), ot = String(k.ot || '');
    st.el.innerHTML = '<div class="ppx-f"><div class="ppx-in"><div class="ppx-sc"><i class="ppx-o"></i>'
      + (k.hold > 0 ? `<svg class="ppx-r" viewBox="0 0 58 58"><circle cx="29" cy="29" r="26.5" stroke-dasharray="${PP_RING.toFixed(2)}" stroke-dashoffset="${PP_RING.toFixed(2)}"/></svg>` : '')
      + this.keyHtml(sc, key) + '</div></div>'
      + (at || ot ? `<div class="ppx-t${ot ? ' two' : ''}">${ot ? `<span class="ppx-ot">${escapeHtml(ot)}</span>` : ''}<span class="ppx-at">${escapeHtml(at)}</span></div>` : '') + '</div>';
    st.ring = st.el.querySelector('.ppx-r'); st.arc = st.ring && st.ring.firstElementChild;
  },
  keyHtml(sc, key) {
    if (sc === 'touch') return PP_TAP;
    if (sc === 'pad') return `<b class="ppx-k pad"><span>${escapeHtml(key)}</span></b>`;
    const ic = PP_ICONS[key];
    if (ic) return `<b class="ppx-k"><svg viewBox="0 0 24 24"><path d="${ic}"/></svg></b>`;
    const [t, z] = PP_KEYS[key] || [key, key.length > 2 ? Math.max(8, 14 - key.length) : 14];
    return `<b class="ppx-k"><span style="font-size:${z}px">${escapeHtml(t)}</span></b>`;
  },

  /** each frame, once the camera's where it is: every one on its part, its ring as far round as it's been held */
  frame(cam, dt) {
    if (!this.all.length) return;
    const z = View.scale, tap = Input.scheme === 'touch';
    for (let i = this.all.length - 1; i >= 0; i--) {
      const st = this.all[i], el = st.el, k = st.k;
      if (st.gone !== null) { st.gone += dt; if (st.gone >= 0.2) { el.remove(); this.all.splice(i, 1); continue; } }
      else {
        this.words(st);
        Inst.centre(st.pr, st.at);
        const cl = el.classList, held = !!st.holding;
        cl.toggle('held', held); cl.toggle('in', !st.fired); cl.toggle('tap', tap || !!k.cp);
      }
      if (st.arc) {
        if (st.holding) { st.prog = Math.min(1, st.hold / k.hold); st.from = st.prog; st.back = 0; }
        else if (st.prog > 0) { st.back += dt; const t = Math.min(1, st.back / PP_BACK); st.prog = st.from * (1 - t) * (1 - t); }          // (Quad Out)
        st.arc.setAttribute('stroke-dashoffset', (PP_RING * (1 - st.prog)).toFixed(2));
        st.ring.style.visibility = st.prog > 0.01 ? '' : 'hidden';
      }
      const c = _ppV.copy(st.at).project(cam), on = c.z < 1 && Math.abs(c.x) <= 1.2 && Math.abs(c.y) <= 1.2;
      el.classList.toggle('off', !on);
      if (!on) continue;
      const uo = k.uo || [0, 0];
      el.style.transform = `translate(${((c.x + 1) / 2 * View.w / z + uo[0]).toFixed(1)}px, ${((1 - c.y) / 2 * View.h / z + uo[1]).toFixed(1)}px)`;
    }
  }
};
