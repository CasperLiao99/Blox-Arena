/* =====================================================================
   settings_ui.js — Settings (their ask, 2026-12-10: "the same typesetting as Rivals'", from their
   video 2026-12-08 18-42-38, 24:40-28:52; in their own style, our own names and words). Tabs along
   the top, a picture over each name; on the left three sets of settings (1, 2, 3) and a settings
   code to share; in the middle the list: sections, a row for each setting with its picture and
   name and, on its right, a switch, a choice, or a number with ▲▼ and a slider under it; the ones
   that belong to another sit under it, in a little; a changed one gets a reset button. On the
   right: what the one under the pointer does (the Crosshair tab: a picture with yours on it). At
   the bottom of each tab, Reset (click it twice). The settings are Settings.data's (core.js); what
   each one does when it changes: UI.applySetting
   ===================================================================== */
'use strict';

/* the pictures (lines, 24 x 24, drawn in the text's colour) */
const ST_ICONS = {
  video: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
  audio: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19.5 5.5a9 9 0 0 1 0 13"/>',
  game: '<path d="M7 7h10a5 5 0 0 1 5 5v1.5a2.5 2.5 0 0 1-4.6 1.4L16 13H8l-1.4 1.9A2.5 2.5 0 0 1 2 13.5V12a5 5 0 0 1 5-5z"/><path d="M7.5 9.5v4M5.5 11.5h4M15.5 10.5h.01M17.5 12.5h.01"/>',
  crosshair: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  keys: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7.5 14h9"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4.5v4.5h4.5"/>',
  share: '<path d="M12 3v11M7.5 9.5L12 14l4.5-4.5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  sparkle: '<path d="M12 3l2.2 6.3L20.5 12l-6.3 2.7L12 21l-2.2-6.3L3.5 12l6.3-2.7z"/>',
  gauge: '<path d="M4.5 18a8.5 8.5 0 1 1 15 0"/><path d="M12 15l4-5"/>',
  res: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15l3-3 2 2 4-4"/>',
  bolt: '<path d="M13 2L5 13h6l-1 9 8-11h-6z"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  fps: '<path d="M5 20v-6M11 20V6M17 20v-9M2 20h20"/>',
  mouse: '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/>',
  aim: '<circle cx="12" cy="12" r="2.5"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  scope: '<circle cx="12" cy="12" r="8"/><path d="M12 4v5M12 15v5M4 12h5M15 12h5"/>',
  fire: '<path d="M4 9h12l2 2h2v3h-4l-2 6h-3.5l1.5-6H4z"/><path d="M8 9V6h4"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  lt: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  rt: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  jump: '<path d="M12 15V4M7 9l5-5 5 5"/><path d="M5 20h14"/>',
  reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M20 4.5v5h-5"/>',
  melee: '<path d="M14.5 3.5l6 6-9.5 9.5-3.5.5.5-3.5z"/><path d="M4 20l3-3"/>',
  util: '<circle cx="11" cy="14" r="6.5"/><path d="M13 7.5V5h4v3M17 5l2.5-2"/>',
  emote: '<circle cx="12" cy="12" r="9"/><path d="M8 14.5a4.5 4.5 0 0 0 8 0M9 9.5h.01M15 9.5h.01"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  pick: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
  door: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  n1: '<rect x="4" y="4" width="16" height="16" rx="3"/><text x="12" y="16.2" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor" stroke="none" font-family="Montserrat, sans-serif">1</text>',
  n2: '<rect x="4" y="4" width="16" height="16" rx="3"/><text x="12" y="16.2" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor" stroke="none" font-family="Montserrat, sans-serif">2</text>',
  n3: '<rect x="4" y="4" width="16" height="16" rx="3"/><text x="12" y="16.2" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor" stroke="none" font-family="Montserrat, sans-serif">3</text>',
  n4: '<rect x="4" y="4" width="16" height="16" rx="3"/><text x="12" y="16.2" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor" stroke="none" font-family="Montserrat, sans-serif">4</text>',
  horiz: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
  vert: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  shake: '<rect x="7" y="6" width="10" height="12" rx="2"/><path d="M3 9v6M21 9v6"/>',
  zoom: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21M8 11h6M11 8v6"/>',
  flash: '<path d="M12 2l1.8 5.2L19 5l-2.2 5.2L22 12l-5.2 1.8L19 19l-5.2-2.2L12 22l-1.8-5.2L5 19l2.2-5.2L2 12l5.2-1.8L5 5l5.2 2.2z"/>',
  nums: '<path d="M4 9l2.5-1.5V17M10 9.5a2.2 2.2 0 1 1 3.6 1.7L10 16.5h4.5M17.5 8h3l-2 3.2a2.4 2.4 0 1 1-2.2 3.5"/>',
  toggle: '<rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="16" cy="12" r="2.5"/>',
  crouch: '<circle cx="13" cy="4.5" r="2"/><path d="M13 8l-2 6 4 2v5M11 14l-4 3M12 9.5l4 2"/>',
  slide: '<circle cx="18" cy="6" r="2"/><path d="M2 20h20M16 9.5l-6 4.5-5 1.5M10 14l2.5 3.5"/>',
  touch: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11M12 10V9a1.5 1.5 0 0 1 3 0v2M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.8a6 6 0 0 1-4.9-2.6L3.6 14.6a1.5 1.5 0 0 1 2.4-1.8L9 15.5"/>',
  layout: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><path d="M14 17.3h6.5M17.3 14v6.5"/>',
  tap2: '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10" stroke-dasharray="2.5 3"/>',
  hand: '<path d="M20 12H4M9 7l-5 5 5 5"/>',
  stick: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/>',
  color: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="16" cy="10" r="1.3"/><path d="M12 21a3 3 0 0 1 0-6"/>',
  length: '<path d="M4 12h16M4 8v8M20 8v8"/>',
  gap: '<path d="M3 12h5M16 12h5M12 3v5M12 16v5"/>',
  thick: '<path d="M4 7h16" stroke-width="1.4"/><path d="M4 12h16" stroke-width="2.6"/><path d="M4 17.5h16" stroke-width="4"/>',
  dot: '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="9" stroke-dasharray="2 3"/>',
  outline: '<rect x="5" y="5" width="14" height="14" rx="2" stroke-dasharray="3 2.5"/><path d="M12 8.5v7M8.5 12h7"/>',
  still: '<path d="M12 4v5M12 15v5M4 12h5M15 12h5"/>',
  key: '<rect x="4" y="6" width="16" height="12" rx="2.5"/><path d="M9 12h6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  sets: '<path d="M4 6h16M4 12h16M4 18h10"/>'
};
const stIcon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ST_ICONS[k] || ST_ICONS.info}</svg>`;

/* the tabs: { id, n: its name, i: its picture, d: what it's for, secs: [[a section's name, rows]] }.
   A row: k the setting (Settings.data), t its control: 'toggle', 'select' (o: [[value, name]]),
   'num' (min, max, step; u: how it's shown: '%' a share, '.' two decimals, '' a whole number),
   'color'; or not a setting (x): 'button' (b: its label, act: what it does), 'keys' (keys: what to
   press). n its name, i its picture, d what it does; sub: it belongs to the row above it; show:
   shown only when that says so */
const SET_TABS = [
  { id: 'video', n: 'Video', i: 'video', d: 'How the game looks and runs, and the camera.', secs: [
    ['Performance', [
      { k: 'quality', t: 'select', n: 'Graphics', i: 'sparkle', o: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']],
        d: 'How good the world looks. Low is the fastest: no shadows and no smoothing of edges.' },
      { k: 'fpsCap', t: 'select', n: 'Max FPS', i: 'gauge', o: [[0, () => 'VSync (' + (Loop.hz || 60) + ')'], [60, '60'], [120, '120'], [144, '144'], [165, '165'], [240, '240']],
        d: () => 'The most frames a second the game draws. More is smoother and answers your mouse sooner, if your computer keeps up. VSync matches your screen.'
          + ((Loop.hz || 60) < 90 ? ' Your screen is running at ' + (Loop.hz || 60) + ' Hz: if your monitor can go higher, turn it up in Windows (Settings, Display, Advanced display). That cuts the delay more than anything here.' : '') },
      { k: 'dynRes', t: 'toggle', n: 'Dynamic Resolution', i: 'res',
        d: 'When the frame rate drops, draws at a lower resolution for a moment to keep it up.' },
      { k: 'lowLatency', t: 'toggle', n: 'Low Latency Mode', i: 'bolt',
        d: 'Puts each frame on the screen as soon as it\'s drawn, skipping a step of the browser\'s: less delay between your mouse and the screen. On some computers it flickers or tears. It switches when the game next loads.' },
      { id: 'fullscreen', x: true, t: 'button', n: 'Fullscreen', i: 'full', b: () => document.fullscreenElement ? 'EXIT' : 'ENTER',
        act: () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); },
        d: 'Fills the whole screen. A browser shows a fullscreen game with less delay than one in a window.' },
      { k: 'showFps', t: 'toggle', n: 'Show FPS', i: 'fps', d: 'The frame rate, in the top right corner.' }]],
    ['Camera', [
      { k: 'sens', t: 'num', n: 'Sensitivity', i: 'mouse', min: 0.05, max: 4, step: 0.05, u: '.',
        d: 'How fast the camera turns with your mouse. 1.00 turns as far as Roblox\'s does.' },
      { k: 'aimSens', t: 'num', n: 'While Aiming', i: 'aim', sub: true, min: 0.1, max: 2, step: 0.05, u: '%',
        d: 'How fast it turns while you aim down a gun\'s sights, as a share of your sensitivity.' },
      { k: 'scopedSens', t: 'num', n: 'While Scoped', i: 'scope', sub: true, min: 0.1, max: 2, step: 0.05, u: '%',
        d: 'How fast it turns while you look through a scope.' },
      { k: 'sensX', t: 'num', n: 'Horizontal', i: 'horiz', sub: true, min: 0.1, max: 2, step: 0.05, u: '%', d: 'Turning left and right only.' },
      { k: 'sensY', t: 'num', n: 'Vertical', i: 'vert', sub: true, min: 0.1, max: 2, step: 0.05, u: '%', d: 'Looking up and down only.' },
      { k: 'invertX', t: 'toggle', n: 'Inverted X', i: 'horiz', sub: true, d: 'Moving your mouse right turns you left.' },
      { k: 'invertY', t: 'toggle', n: 'Inverted Y', i: 'vert', sub: true, d: 'Moving your mouse up looks down.' },
      { k: 'fov', t: 'num', n: 'Field Of View', i: 'eye', min: 60, max: 110, step: 1, u: '',
        d: 'How much of the world you see at once. Wider shows more, and everything looks a little smaller.' }]],
    ['Effects', [
      { k: 'fovEffects', t: 'toggle', n: 'Gameplay Effects', i: 'zoom', d: 'The view zooms a little as you slide, aim and so on.' },
      { k: 'cameraShake', t: 'toggle', n: 'Camera Shake', i: 'shake', d: 'The view shakes when you shoot, land and get hit.' },
      { k: 'hideMuzzleFlash', t: 'toggle', n: 'Hide Muzzle Flashes', i: 'flash', d: 'No flash out of the end of your gun when it fires.' }]]
  ] },
  { id: 'audio', n: 'Audio', i: 'audio', d: 'How loud it all is.', secs: [
    ['Volume', [
      { k: 'volume', t: 'num', n: 'Master Volume', i: 'audio', min: 0, max: 1, step: 0.05, u: '%', d: 'How loud the whole game is.' }]]
  ] },
  { id: 'game', n: 'Game', i: 'game', d: 'How you play: the controls, a controller, the buttons on a touch screen, and help aiming.', secs: [
    ['Gameplay', [
      { k: 'damageNumbers', t: 'toggle', n: 'Damage Numbers', i: 'nums', d: 'Shows the damage each hit does, where it lands.' },
      { k: 'aimAnim', t: 'toggle', n: 'Aiming Animation', i: 'aim',
        d: 'Your gun comes up to your eye when you aim. Off: it stays where it is, your crosshair stays, and only the view zooms in. A scope still comes up.' }]],
    ['Controls', [
      { k: 'toggleAim', t: 'toggle', n: 'Toggle Aim', i: 'aim', d: 'Click once to aim and again to stop, instead of holding the button.' },
      { k: 'toggleCrouch', t: 'toggle', n: 'Toggle Crouch', i: 'crouch', d: 'Press once to crouch and again to stand, instead of holding the key.' },
      { k: 'easySlide', t: 'toggle', n: 'Easy Slide', i: 'slide', d: 'Crouching while you run slides as well.' },
      { k: 'ctrlScheme', t: 'select', n: 'Control Scheme', i: 'game', o: [['auto', 'Automatic'], ['mkb', 'Mouse & Keyboard'], ['pad', 'Controller'], ['touch', 'Touch Buttons']],
        d: 'What you play with. Automatic: whatever you used last (a mouse and keyboard, a controller, or a touch screen, which shows the touch buttons). Aim Assist and Auto Shoot only help with a controller or the touch buttons.' }]],
    ['Controller', [
      { k: 'padSens', t: 'num', n: 'Stick Sensitivity', i: 'stick', min: 0.1, max: 3, step: 0.05, u: '.',
        d: 'How fast the camera turns with the right stick. Pushed a little it turns slowly, for small moves; all the way, fast.' },
      { k: 'padDead', t: 'num', n: 'Stick Deadzone', i: 'stick', sub: true, min: 0, max: 0.5, step: 0.01, u: '%',
        d: 'How far a stick goes before it does anything: turn it up if yours drifts on its own.' },
      { id: 'k-pad', x: true, t: 'keys', n: 'Buttons', i: 'game', keys: ['RT shoot', 'LT aim', 'A jump', 'B crouch'],
        d: 'Left stick: move. Right stick: turn. RT: shoot. LT: aim. A: jump. B: crouch (running: slide). X: reload. Y: last weapon. LB / RB: weapons. Left stick in: slide. Right stick in: quick melee. D-pad: up inspect, right emote, down quick utility, left scoreboard. View: change weapons. Menu: settings.' }]],
    ['Touch Controls', [
      // (their Rivals video's Layout Editor, 2026-12-10: the editor, then its settings, in its order)
      { id: 'touchEdit', x: true, t: 'button', n: 'Button Layout', i: 'layout', b: () => 'EDIT',
        act: () => { if (typeof Mobile !== 'undefined') { UI.toggleMenu(false); Mobile.edit('settings'); } },
        d: 'Drag a button to move it, drag its corner to make it bigger or smaller, tap it to hide it (red) or show it again. The hotbar\'s weapons move one by one too. Three layouts of your own to switch between (1, 2, 3), and a code to share one or to use someone else\'s. Also in the game: the gear, then the layout button.' },
      { k: 'touchLeft', t: 'toggle', n: 'Left Handed Mode', i: 'hand', sub: true, d: 'The joystick and the buttons swap sides.' },
      { k: 'touchOpaque', t: 'toggle', n: 'Opaque Buttons', i: 'touch', sub: true, d: 'The buttons not see-through at all.' },
      { k: 'touchAlpha', t: 'num', n: 'Buttons Transparency', i: 'eye', sub: true, min: 0, max: 0.9, step: 0.05, u: '%', dim: () => Settings.data.touchOpaque,
        d: 'How see-through the buttons are.' },
      { k: 'touchSink', t: 'toggle', n: 'Buttons Camera Sinking', i: 'horiz', sub: true,
        d: 'Dragging a finger that\'s holding a button (shoot, aim...) turns the camera as well.' },
      { k: 'touchAmmo', t: 'toggle', n: 'Show Weapon Ammo', i: 'nums', sub: true, d: 'Each gun\'s rounds (and the rest it carries) in its hotbar slot.' },
      { k: 'touchSens', t: 'num', n: 'Touch Sensitivity', i: 'touch', sub: true, min: 0.1, max: 3, step: 0.05, u: '.',
        d: 'How fast the camera turns as you drag your finger across the screen.' },
      { k: 'touchShoot2', t: 'toggle', n: 'Double Tap to Shoot', i: 'tap2', sub: true,
        d: 'Tap the screen twice quickly and keep your finger down: you shoot while you turn, anywhere on the screen.' },
      { k: 'touchDead', t: 'num', n: 'Joystick Deadzone', i: 'stick', sub: true, min: 0, max: 0.5, step: 0.01, u: '%',
        d: 'How far you push the joystick before you start to move.' }]],
    // (Rivals' "Handicaps": a controller and the touch buttons only. assist.js)
    ['Handicaps', [
      { k: 'aimAssist', t: 'num', n: 'Aim Assist', i: 'aim', min: 0, max: 1, step: 0.05, u: '%',
        d: 'With a controller or the touch buttons: your aim is drawn toward an enemy near your crosshair (in sight, close to it), harder while you aim down sights, and turning slows a little while you\'re on them. Not while you\'re blinded. 0%: off.' },
      { k: 'autoShoot', t: 'select', n: 'Auto Shoot', i: 'fire', o: [['off', 'Disabled'], ['on', 'Enabled'], ['dynamic', 'Dynamic']],
        d: 'With a controller or the touch buttons: you shoot by yourself while an enemy is under your crosshair, after a moment (it doesn\'t aim for you). Enabled: after your Reaction Time. Dynamic: the moment depends on the weapon, longer for the hard-hitting slow ones (Sniper, Revolver, Shotgun). A Sniper has to be scoped; a melee weapon, in reach.' },
      { k: 'autoShootMs', t: 'num', n: 'Reaction Time', i: 'gauge', sub: true, min: 25, max: 1000, step: 5, u: 'ms', dim: () => Settings.data.autoShoot !== 'on',
        d: 'Auto Shoot, Enabled: how long an enemy has to be under your crosshair before it shoots (25 ms at the least).' }]]
  ] },
  { id: 'crosshair', n: 'Crosshair', i: 'crosshair', d: 'The crosshair in the middle of your screen.', secs: [
    ['Crosshair', [
      { k: 'chColor', t: 'color', n: 'Color', i: 'color', d: 'The crosshair\'s colour.' },
      { k: 'chSize', t: 'num', n: 'Length', i: 'length', min: 2, max: 20, step: 1, u: '', d: 'How long each of its lines is.' },
      { k: 'chGap', t: 'num', n: 'Spacing', i: 'gap', min: 0, max: 20, step: 1, u: '', d: 'The space in its middle.' },
      { k: 'chThick', t: 'num', n: 'Thickness', i: 'thick', min: 1, max: 6, step: 1, u: '', d: 'How thick its lines are.' },
      { k: 'chDot', t: 'toggle', n: 'Dot', i: 'dot', d: 'A dot in its middle.' },
      { k: 'chOutline', t: 'toggle', n: 'Outline', i: 'outline', d: 'A dark edge round it, so it shows on bright places too.' },
      { k: 'staticCrosshair', t: 'toggle', n: 'Static', i: 'still', d: 'It stays the same: it doesn\'t spread as you move and shoot.' },
      { k: 'crosshairWhileAiming', t: 'toggle', n: 'Show While Aiming', i: 'aim', d: 'Keeps it on the screen while you aim down sights.' }]]
  ] },
  // Hotkeys, as Rivals' (their ask, 2026-12-10): each action, its key or mouse button and its controller
  // button, both yours to change: click one, press the new one (binds.js)
  { id: 'keys', n: 'Hotkeys', i: 'keys', d: 'What each key and button does. Click a box, then press the key, mouse button or controller button you want for it (Esc: leave it; Backspace: none). Each set of settings has its own.',
    cols: ['Keyboard & Mouse', 'Controller'], secs: BIND_ACTS.map(([title, acts]) => [title, acts.map(a => ({ id: 'b-' + a.id, x: true, t: 'bind', a, n: a.n, i: a.i, d: () => a.d + Binds.also(a) }))]).concat([
    ['Always', [
      { id: 'k-look', x: true, t: 'keys', n: 'Look Around', i: 'mouse', keys: ['Mouse', 'Right Stick'], d: 'Turn the camera (its speed: Video, Camera; a controller: Game, Controller).' },
      { id: 'k-wheel', x: true, t: 'keys', n: 'Next / Previous Weapon', i: 'mouse', keys: ['Wheel'], d: 'The mouse wheel goes round your weapons (in the lobby it zooms the camera).' },
      { id: 'k-chat', x: true, t: 'keys', n: 'Chat', i: 'key', keys: ['/'], d: 'Type in the chat.' },
      { id: 'k-menu', x: true, t: 'keys', n: 'Settings', i: 'key', keys: ['Esc', 'Menu'], d: 'These settings.' }]]]) },
  { id: 'account', n: 'Account', i: 'account', d: 'Your account: your Display Name, your Username and your User ID.', reset: false, secs: [] }
];
// (what the left side's buttons say)
const ST_EXTRA = {
  pf: { n: 'Settings Sets', i: 'sets', d: 'Three sets of all your settings, each with its own touch button layout: switch between them any time. A new one starts as a copy of the one you were on.' },
  share: { n: 'Share Settings', i: 'share', d: 'Copy a code with all your settings in it to give to someone, or paste someone else\'s code to use theirs.' },
  reset: { n: 'Reset', i: 'reset', d: 'Click it twice to put every setting in this tab back to how it started.' }
};

const SetUI = {
  tab: 'video', rows: [], byId: {}, byKey: {}, def: null, infoId: undefined, armT: 0, tick: 0, born: performance.now(),

  init() {
    this.def = Settings.defaults();
    for (const t of SET_TABS) for (const [, rows] of t.secs) for (const r of rows) { if (!r.id) r.id = r.k; if (!r.x) this.byKey[r.k] = r; }
    $('st-tabs').innerHTML = SET_TABS.map(t => `<button class="st-tab" data-tab="${t.id}">${stIcon(t.i)}<span>${t.n}</span></button>`).join('');
    $('m-resume').innerHTML = stIcon('x');
    $('st-tabs').addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (b && b.dataset.tab !== this.tab) { this.tab = b.dataset.tab; Sfx.play('click', 0.5); this.render(); }
    });
    const P = $('st-prof');
    P.addEventListener('click', e => {
      const b = e.target.closest('[data-pf]');
      if (b) this.useProfile(+b.dataset.pf);
      else if (e.target.closest('[data-share]')) this.share();
    });
    P.addEventListener('mouseover', e => { const b = e.target.closest('.st-pf'); if (b) this.showInfo(b.dataset.share !== undefined ? 'share' : 'pf'); });
    const L = $('m-body');
    L.addEventListener('click', e => {
      const t = e.target, r = this.rowOf(t);
      if (t.closest('[data-reset]')) { this.resetTab(t.closest('[data-reset]')); return; }
      if (!r) return;
      if (t.closest('[data-rs]')) { if (r.t === 'bind') { Binds.reset(r.a.id); this.syncBind(); } else this.set(r, JSON.parse(JSON.stringify(this.def[r.k]))); Sfx.play('click', 0.5); }
      else if (t.closest('[data-kb]')) this.listenBind(r, t.closest('[data-kb]'));
      else if (t.closest('[data-tg]')) { this.set(r, !Settings.data[r.k]); Sfx.play('click', 0.45); }
      else if (t.closest('[data-act]')) { Sfx.play('click', 0.5); r.act(); this.sync(r); }
    });
    // ▲▼: once, then again and again while held
    L.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-st]'), r = b && this.rowOf(b);
      if (!r) return;
      e.preventDefault();
      const go = () => this.set(r, Settings.data[r.k] + r.step * +b.dataset.st);
      go(); Sfx.play('click', 0.35);
      clearTimeout(this.rep); clearInterval(this.rep2);
      this.rep = setTimeout(() => { this.rep2 = setInterval(go, 70); }, 380);
      const stop = () => { clearTimeout(this.rep); clearInterval(this.rep2); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); };
      addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
    });
    L.addEventListener('input', e => {
      const t = e.target, r = this.rowOf(t);
      if (!r) return;
      if (t.matches('[data-sl]')) this.set(r, +t.value, t);
      else if (t.matches('[data-col]')) this.set(r, t.value, t);
    });
    L.addEventListener('change', e => {
      const t = e.target, r = this.rowOf(t);
      if (!r) return;
      if (t.matches('[data-sel]')) { const o = r.o.find(([v]) => String(v) === t.value); if (o) this.set(r, o[0], t); }
      else if (t.matches('[data-val]')) { this.set(r, this.parse(r, t.value)); t.value = this.fmt(r, Settings.data[r.k]); }
    });
    // (typing a number: the game's keys stay out of it; Enter takes it)
    for (const k of ['keydown', 'keyup']) L.addEventListener(k, e => {
      if (!e.target.matches('input[data-val]') || e.key === 'Escape') return;
      e.stopPropagation();
      if (k === 'keydown' && e.key === 'Enter') e.target.blur();
    });
    L.addEventListener('mouseover', e => { const r = e.target.closest('.st-row'), rr = e.target.closest('.st-rrow'); if (r) this.showInfo(r.dataset.k); else if (rr) this.showInfo('reset'); });
    addEventListener('fullscreenchange', () => { const r = this.byId.fullscreen; if (r && G.uiOpen === 'menu') this.sync(r); });
    this.wireShare();
    this.clean();
  },
  /** a setting that isn't one of its row's (an old save, a hand-edited one): back to how it starts */
  clean() {
    const d = Settings.data;
    for (const k in this.byKey) if (this.check(k, d[k]) === undefined) d[k] = JSON.parse(JSON.stringify(this.def[k]));
    if (!Array.isArray(d.setProfiles) || d.setProfiles.length !== 3) d.setProfiles = [null, null, null];
    if (!(d.setProfile >= 0 && d.setProfile <= 2)) d.setProfile = 0;
  },
  /** the menu opened / shut (UI.toggleMenu) */
  opened() {
    this.clean();
    this.infoId = undefined;
    this.render();
    this.ver();
    clearInterval(this.tick);
    this.tick = setInterval(() => this.ver(), 1000);
  },
  closed() { clearInterval(this.tick); this.tick = 0; this.closeShare(); clearTimeout(this.rep); clearInterval(this.rep2); Binds.done(undefined); },

  // ------------------------------------------------------------ Hotkeys (binds.js)
  bindHtml(r) {
    const a = r.a, k = Binds.key(a), p = Binds.pad(a);
    return `<span class="st-bind"><button class="st-kb" data-kb="k">${escapeHtml(Binds.name(k))}</button>`
      + (a.fixed ? `<button class="st-kb fixed" tabindex="-1" disabled>${escapeHtml(Binds.name(a.fixed))}</button>`
        : `<button class="st-kb" data-kb="p">${escapeHtml(Binds.name(p))}</button>`) + '</span>';
  },
  /** every Hotkeys row shows its keys again (a key you take can be another row's too: its words change) */
  syncBind() {
    for (const x of this.rows) if (x.t === 'bind') {
      const el = $('m-body').querySelector(`.st-row[data-k="${x.id}"]`), box = el && el.querySelector('.st-bind');
      if (!box) continue;
      el.classList.toggle('ch', this.changed(x));
      box.outerHTML = this.bindHtml(x);
    }
    if (this.infoId && this.infoId.startsWith('b-')) { const id = this.infoId; this.infoId = undefined; this.showInfo(id); }
  },
  /** a box clicked: it waits for the key (or the controller button) you press next */
  listenBind(r, btn) {
    const w = btn.dataset.kb;
    if (Binds.doneKey === r.a.id + w && performance.now() - Binds.doneT < 400) return;     // (the click that just set it)
    if (Binds.cap) Binds.done(undefined);                  // (another box waiting: it keeps what it had)
    const row = $('m-body').querySelector(`.st-row[data-k="${r.id}"]`), b = row && row.querySelector(`[data-kb="${w}"]`);
    if (!b) return;
    Sfx.play('click', 0.5);
    b.classList.add('wait');
    b.textContent = w === 'p' ? 'Press a button' : 'Press a key';
    Binds.listen(r.a.id, w, b, code => { this.syncBind(); if (code !== undefined) Sfx.play('pad', 0.5); });
  },
  ver() {
    const s = Math.floor((performance.now() - this.born) / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    $('st-ver').textContent = `Version ${String(window.GAME_VERSION || 'dev').slice(0, 12)} • Uptime ${h ? h + 'h ' : ''}${m}m ${s % 60}s`;
  },
  rowOf(el) { const r = el && el.closest && el.closest('.st-row'); return r ? this.byId[r.dataset.k] : null; },

  // ------------------------------------------------------------ the list
  render() {
    const t = SET_TABS.find(x => x.id === this.tab) || SET_TABS[0];
    $('st-tabs').querySelectorAll('.st-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t.id));
    this.rows = []; this.byId = {};
    for (const tt of SET_TABS) for (const [, rows] of tt.secs) for (const r of rows) this.byId[r.id] = r;
    let h = '';
    if (t.id === 'account') h = '<div class="st-h">Account</div><div class="st-acct" id="m-acct"></div>';
    for (const [title, rows] of t.secs) {
      const shown = rows.filter(r => !r.show || r.show());
      if (!shown.length) continue;
      h += `<div class="st-h">${title}${t.cols ? `<span class="st-cols">${t.cols.map(c => `<span>${c}</span>`).join('')}</span>` : ''}</div>` + shown.map(r => { this.rows.push(r); return this.rowHtml(r); }).join('');
    }
    if (t.reset !== false) h += `<div class="st-rrow"><div class="st-rt"><b>${stIcon('reset')}Reset</b><span>Click twice to put your ${t.n} settings back to how they started</span></div>`
      + `<button class="st-rbtn" data-reset>${stIcon('reset')}</button></div>`;
    const L = $('m-body');
    L.innerHTML = h;
    L.scrollTop = 0;
    // (the list's rows rise in, one after another: opening, and a new tab. CSS .st-list.in)
    [...L.children].forEach((e, i) => e.style.setProperty('--i', Math.min(i, 12)));
    L.classList.remove('in'); void L.offsetWidth; L.classList.add('in');
    if (t.id === 'account') UI.renderAccount();
    this.renderProfiles();
    this.infoId = undefined;
    this.showInfo(this.rows.length ? this.rows[0].id : null);
    this.closeShare();
  },
  rowHtml(r) {
    const v = Settings.data[r.k];
    let ctl = '', under = '';
    if (r.t === 'toggle') ctl = `<button class="st-tg${v ? ' on' : ''}" data-tg aria-label="${r.n}"></button>`;
    else if (r.t === 'select') ctl = `<select class="st-sel" data-sel>${r.o.map(([x, n]) => `<option value="${x}"${String(v) === String(x) ? ' selected' : ''}>${typeof n === 'function' ? n() : n}</option>`).join('')}</select>`;
    else if (r.t === 'num') {
      ctl = `<span class="st-num"><span class="st-step"><button class="up" data-st="1" tabindex="-1"><i></i></button><button class="dn" data-st="-1" tabindex="-1"><i></i></button></span>`
        + `<input class="st-val" data-val value="${this.fmt(r, v)}" spellcheck="false" autocomplete="off"></span>`;
      under = `<input type="range" class="st-sl" data-sl min="${r.min}" max="${r.max}" step="${r.step}" value="${v}">`;
    } else if (r.t === 'color') ctl = `<label class="st-col" style="--c:${v}"><input type="color" data-col value="${v}"></label>`;
    else if (r.t === 'button') ctl = `<button class="btn sm st-act" data-act>${r.b()}</button>`;
    else if (r.t === 'keys') ctl = `<span class="st-keys">${r.keys.map(k => `<kbd>${k}</kbd>`).join('')}</span>`;
    else if (r.t === 'bind') ctl = this.bindHtml(r);
    // (a changed one: its reset button first in its bar, as Rivals')
    return `<div class="st-row${r.sub ? ' sub' : ''}${this.changed(r) ? ' ch' : ''}${r.dim && r.dim() ? ' dim' : ''}" data-k="${r.id}"><div class="st-box"><div class="st-in">`
      + `<button class="st-rs" data-rs title="Back to how it started">${stIcon('reset')}</button><span class="st-ic">${stIcon(r.i)}</span><span class="st-n">${r.n}</span>${ctl}</div>${under}</div></div>`;
  },
  fmt(r, v) { return r.u === '%' ? Math.round(v * 100) + '%' : r.u === '.' ? (+v).toFixed(2) : r.u === 'ms' ? Math.round(v) + ' ms' : String(Math.round(v)); },
  parse(r, s) { const n = parseFloat(String(s).replace(',', '.')); return isFinite(n) ? (r.u === '%' ? n / 100 : n) : Settings.data[r.k]; },
  fit(r, v) {
    v = clamp(+v, r.min, r.max);
    return +(Math.round((v - r.min) / r.step) * r.step + r.min).toFixed(4);
  },
  changed(r) {
    if (r.t === 'bind') return Binds.changed(r.a);
    if (r.x) return false;
    const a = Settings.data[r.k], b = this.def[r.k];
    return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) > 1e-6 : String(a) !== String(b);
  },
  /** a setting changes (from: the control that did it, left as it is) */
  set(r, v, from) {
    const d = Settings.data;
    if (r.t === 'num') { v = +v; if (!isFinite(v)) v = d[r.k]; v = this.fit(r, v); }
    if (d[r.k] !== v) {
      d[r.k] = v;
      Settings.save();
      UI.applySetting(r.k);
      if (r.k === 'lowLatency') Tasks.toast('Low Latency Mode', `It turns ${v ? 'on' : 'off'} when the game next loads: reload the page to switch it now.`, '');
    }
    this.sync(r, from);
    // (rows that only count for some choices: dimmed for the others, e.g. Reaction Time with Auto Shoot not Enabled)
    for (const x of this.rows) if (x.dim) { const el = $('m-body').querySelector(`.st-row[data-k="${x.id}"]`); if (el) el.classList.toggle('dim', !!x.dim()); }
    if (this.tab === 'crosshair') this.preview();
  },
  /** a row shows its setting again */
  sync(r, from) {
    const el = $('m-body').querySelector(`.st-row[data-k="${r.id}"]`);
    if (!el) return;
    const v = Settings.data[r.k];
    el.classList.toggle('ch', this.changed(r));
    if (r.t === 'toggle') el.querySelector('[data-tg]').classList.toggle('on', !!v);
    else if (r.t === 'num') {
      const box = el.querySelector('[data-val]'), sl = el.querySelector('[data-sl]');
      if (box !== from && document.activeElement !== box) box.value = this.fmt(r, v);
      if (sl !== from) sl.value = v;
    } else if (r.t === 'select') { const s = el.querySelector('[data-sel]'); if (s !== from) s.value = String(v); }
    else if (r.t === 'color') { el.querySelector('.st-col').style.setProperty('--c', v); const c = el.querySelector('[data-col]'); if (c !== from) c.value = v; }
    else if (r.t === 'button') el.querySelector('[data-act]').textContent = r.b();
  },
  /** Reset, clicked twice: every setting in this tab as it started */
  resetTab(btn) {
    const now = performance.now();
    if (!(now - this.armT < 2500)) {
      this.armT = now;
      btn.classList.add('armed');
      Sfx.play('click', 0.5);
      setTimeout(() => btn.classList.remove('armed'), 2500);
      return;
    }
    this.armT = 0;
    const t = SET_TABS.find(x => x.id === this.tab), d = Settings.data;
    for (const [, rows] of t.secs) for (const r of rows) if (!r.x) { d[r.k] = JSON.parse(JSON.stringify(this.def[r.k])); UI.applySetting(r.k); }
    if (t.id === 'keys') Binds.resetAll();
    Settings.save();
    Sfx.play('pad', 0.6);
    this.render();
  },

  // ------------------------------------------------------------ what it does (the right side)
  showInfo(id) {
    if (id === this.infoId) return;
    this.infoId = id;
    const t = SET_TABS.find(x => x.id === this.tab) || SET_TABS[0], r = id && (this.byId[id] || ST_EXTRA[id]);
    const ch = this.tab === 'crosshair';
    $('st-info').innerHTML = (ch ? '<div class="st-pv"><div class="pv-ch" id="st-pvch"></div></div>' : '')
      + `<div class="st-it">${stIcon(r ? r.i : t.i)}<span>${r ? r.n : t.n}</span></div><div class="st-id">${r ? (typeof r.d === 'function' ? r.d() : r.d) : t.d}</div>`;
    if (ch) this.preview();
  },
  /** the Crosshair tab's picture: yours, as big as it is in the game (its sizes are screen pixels) */
  preview() {
    const el = $('st-pvch');
    if (!el) return;
    const S = Settings.data, z = 1 / (UI.scale || 1), L = S.chSize * z, T = S.chThick * z, g = S.chGap * z;
    const sh = S.chOutline ? `0 0 0 ${z}px rgba(0,0,0,.85)` : 'none';
    const bar = (x, y, w, h, round) => `<i style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${S.chColor};box-shadow:${sh}${round ? ';border-radius:50%' : ''}"></i>`;
    const d = Math.max(2, S.chThick + 1) * z;
    el.innerHTML = bar(-T / 2, -g - L, T, L) + bar(-T / 2, g, T, L) + bar(-g - L, -T / 2, L, T) + bar(g, -T / 2, L, T) + (S.chDot ? bar(-d / 2, -d / 2, d, d, true) : '');
  },

  // ------------------------------------------------------------ the three sets, the code
  renderProfiles() {
    const cur = Settings.data.setProfile | 0;
    $('st-prof').innerHTML = [0, 1, 2].map(i => `<button class="st-pf${i === cur ? ' on' : ''}" data-pf="${i}" title="Settings ${i + 1}">${i + 1}</button>`).join('')
      + `<button class="st-pf sh" data-share title="Share settings">${stIcon('share')}</button>`;
  },
  /** every setting in a set: the rows' settings and the key binds (the touch buttons' layouts have
      their own three now, in the editor, as their Rivals video's: mobile.js) */
  keys() { return Object.keys(this.byKey).concat(['binds']); },
  snapshot() { const d = Settings.data, o = {}; for (const k of this.keys()) o[k] = JSON.parse(JSON.stringify(d[k] === undefined ? null : d[k])); return o; },
  /** a value for a setting from a set or a code, checked: undefined if it isn't one */
  check(k, v) {
    if (k === 'binds') return Binds.clean(v);
    const r = this.byKey[k];
    if (!r) return undefined;
    if (r.t === 'toggle') return typeof v === 'boolean' ? v : undefined;
    if (r.t === 'num') return typeof v === 'number' && isFinite(v) ? this.fit(r, v) : undefined;
    if (r.t === 'select') { const o = r.o.find(([x]) => String(x) === String(v)); return o ? o[0] : undefined; }
    if (r.t === 'color') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined;
    return undefined;
  },
  /** take the settings from a set or a code: how many there were */
  take(o) {
    const d = Settings.data;
    let n = 0;
    for (const k of this.keys()) {
      if (!o || !(k in o)) continue;
      const v = this.check(k, o[k]);
      if (v !== undefined) { d[k] = v; n++; }
    }
    return n;
  },
  applyAll() { for (const k of this.keys()) UI.applySetting(k); },
  useProfile(i) {
    const d = Settings.data, cur = d.setProfile | 0;
    if (i === cur || !(i >= 0 && i <= 2)) return;
    d.setProfiles[cur] = this.snapshot();
    if (d.setProfiles[i]) this.take(d.setProfiles[i]);       // (a new one: a copy of the one you were on)
    d.setProfile = i;
    Settings.save();
    this.applyAll();
    Sfx.play('click', 0.6);
    const keep = this.infoId;
    this.render();
    if (keep === 'pf') this.showInfo('pf');
  },
  code() { return 'BA1' + btoa(unescape(encodeURIComponent(JSON.stringify(this.snapshot())))); },
  importCode(s) {
    s = String(s || '').replace(/\s+/g, '');
    let o = null;
    try { if (s.startsWith('BA1')) o = JSON.parse(decodeURIComponent(escape(atob(s.slice(3))))); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return 'That isn\'t a settings code.';
    const n = this.take(o);
    if (!n) return 'There are no settings in that code.';
    Settings.save();
    this.applyAll();
    this.render();
    Tasks.toast('Settings Imported', `They're your set ${(Settings.data.setProfile | 0) + 1} now.`, '');
    return '';
  },
  share() {
    const box = $('st-share');
    if (!box.classList.contains('hidden')) { this.closeShare(); return; }
    box.innerHTML = `<div class="st-sh-t">${stIcon('share')}<b>Share Settings</b><button class="st-sh-x" data-shx title="Close">${stIcon('x')}</button></div>`
      + `<div class="st-sh-l">Paste someone else's settings code here</div><div class="st-sh-r"><input id="st-imp" placeholder="Settings code" spellcheck="false" autocomplete="off"><button class="btn sm" data-imp>IMPORT</button></div>`
      + `<div class="st-sh-l">Share all your settings by copying this</div><div class="st-sh-r"><input id="st-exp" readonly value="${this.code()}"><button class="btn sm dark" data-copy>COPY</button></div>`
      + '<div class="st-sh-e" id="st-sh-e"></div>';
    box.classList.remove('hidden');
    Sfx.play('click', 0.5);
  },
  /** the share box's buttons and boxes (once: init) */
  wireShare() {
    const box = $('st-share');
    const say = (t, bad) => { const e = $('st-sh-e'); if (e) { e.textContent = t; e.classList.toggle('bad', !!bad); } };
    box.addEventListener('click', e => {
      if (e.target.closest('[data-shx]')) this.closeShare();
      else if (e.target.closest('[data-imp]')) { const err = this.importCode($('st-imp') ? $('st-imp').value : ''); if (err) say(err, true); }
      else if (e.target.closest('[data-copy]')) {
        const inp = $('st-exp'), done = () => say('Copied! Send it to whoever you like.');
        const old = () => { inp.select(); document.execCommand('copy'); done(); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(inp.value).then(done, old); else old();
      }
    });
    // (typing a code: the game's keys stay out of it; Enter imports)
    for (const k of ['keydown', 'keyup']) box.addEventListener(k, e => {
      if (e.target.tagName !== 'INPUT' || e.key === 'Escape') return;
      e.stopPropagation();
      if (k === 'keydown' && e.key === 'Enter' && e.target.id === 'st-imp') box.querySelector('[data-imp]').click();
    });
  },
  closeShare() { const b = $('st-share'); if (b && !b.classList.contains('hidden')) { b.classList.add('hidden'); b.innerHTML = ''; } }
};
