/* =====================================================================
   studioui.js — the Map Studio's panels (studio.js has the map, the camera
   and the handles). Laid out as Roblox Studio's (their ask, 2026-12-16;
   2026-12-17: "the same as roblox studio and editable UI like roblox
   studio"), in a plain grey editor's look (2026-12-22: "more professional
   looking instead of dark blue UIs and chubby looking"). Along the top: File, the tabs (Home, Model, Test,
   View), Undo / Redo, the map's name, who's editing, Publish and Exit; under
   it the tab's ribbon. Then the panels, each a window you can move, dock,
   float, size or close (studiodock.js): the Toolbox down the left (the
   shapes, ready-made parts, starts and materials), Explorer over Properties
   down the right (Properties in Roblox's groups: Data, Appearance,
   Behavior, Part, Transform), Output along the bottom (what's happened:
   who came, what was published, what went wrong); Team Create (who's
   editing, and their chat) and the Map History from View. A status line
   along the bottom. It's the website's (their ask, 2026-12-17): the maps
   are listed on Create (site.js), whose Edit opens this on its own page
   (studiopage.js).
   On a touch screen (their answer, 2026-12-17) the same, and a few round
   buttons on the 3D view for what the keys do there (studio.js: the
   fingers): up and down, Multi (Shift), Box (a box to select with), Look
   at it (F), the panels out of the way.
   ===================================================================== */
'use strict';

/** a part's ClassName: its Explorer icon, its tip */
const SDU_CLASS_IC = { RangeDoor: 'door', QueuePad: 'qpad', QueueScreen: 'qscreen', Camera: 'cam' };
const sduClassIc = v => (isThumbCam(v) ? 'tcam' : SDU_CLASS_IC[sdProps(v).cn]);
const SDU_CLASS_TIP = {
  RangeDoor: 'A RangeDoor: walked into, in the lobby, it takes you to the Shooting Range',
  QueuePad: 'A QueuePad: stood on in the lobby, it queues you for its GameMode on its Team\'s side; its Screen shows who\'s on it',
  QueueScreen: 'A QueueScreen: shows who\'s on the QueuePads linked to it (their Screen is its ScreenId), the 3-2-1 as a match starts',
  Camera: 'A Camera: looks along its Front, never drawn in the game. A ViewportFrame\'s CurrentCamera can be it; one named ThumbnailCamera takes the map\'s picture (Create\'s card, the vote\'s)'
};
const SDU_ICONS = {
  select: 'M5 3l13 8.2-5.8 1.3 3.4 6.6-2.3 1.2-3.4-6.7L5 18z',
  move: 'M12 2l3.5 3.5h-2.3V11H19V8.7l3.5 3.3-3.5 3.3V13h-5.8v5.5h2.3L12 22l-3.5-3.5h2.3V13H5v2.3L1.5 12 5 8.7V11h5.8V5.5H8.5z',
  scale: 'M3 3h7v2H6.4l4.3 4.3-1.4 1.4L5 6.4V10H3zm18 18h-7v-2h3.6l-4.3-4.3 1.4-1.4 4.3 4.3V14h2z',
  rotate: 'M12 4a8 8 0 0 1 7.4 5H22l-3.5 4.5L15 9h2.2A6 6 0 1 0 18 14h2.1A8 8 0 1 1 12 4z',
  part: 'M12 2 3 7v10l9 5 9-5V7zm0 2.3L18.7 8 12 11.7 5.3 8zM5 9.7l6 3.3v6.7l-6-3.3zm8 10V13l6-3.3v6.7z',
  ramp: 'M2 20h20V6z',
  ball: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM8.2 6.6A6.2 6.2 0 0 0 6 10.4l1.9.5a4.3 4.3 0 0 1 1.5-2.6z',
  cyl: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3zm2 0c0 .6 2.2 1.5 5 1.5S17 6.6 17 6s-2.2-1.5-5-1.5S7 5.4 7 6z',
  cw: 'M4 18 17 4l3 12-10 5zm4.6-.4 3.8 1.4 5.3-2.8-1.6-6.6z',
  start: 'M12 2a5 5 0 0 1 5 5c0 3.6-5 9-5 9s-5-5.4-5-9a5 5 0 0 1 5-5zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 19h14v3H5z',
  copy: 'M8 3h11a2 2 0 0 1 2 2v11h-2V5H8zM4 7h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm0 2v11h11V9z',
  paste: 'M9 2h6v2h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3zm0 4H6v14h12V6h-3v2H9z',
  cut: 'M9.6 8.2A3.5 3.5 0 1 0 8 9.5l2.6 2.5L8 14.5a3.5 3.5 0 1 0 1.6 1.3L12 13.4l7 6.6h2v-1L13.4 12 21 4.9V4h-2l-7 6.6zM6.5 8a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm0 11a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  dup: 'M4 4h10v2H6v8H4zm4 4h12v12H8zm2 2v8h8v-8z',
  del: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zm3 2v8h2v-8zm4 0v8h2v-8z',
  undo: 'M12.5 8c-2.6 0-5 1-6.9 2.6L2 7v9h9l-3.6-3.6A8 8 0 0 1 20.1 16l2.4-.8A10.5 10.5 0 0 0 12.5 8z',
  redo: 'M11.5 8c2.6 0 5 1 6.9 2.6L22 7v9h-9l3.6-3.6A8 8 0 0 0 3.9 16l-2.4-.8A10.5 10.5 0 0 1 11.5 8z',
  play: 'M7 4v16l13-8z',
  stop: 'M6 6h12v12H6z',
  pub: 'M12 2 5 9h4v6h6V9h4zM5 18h14v3H5z',
  exit: 'M10 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9v-2.5h8.5v-13H10zM8 7.5l1.8 1.8-1.5 1.5H15v2.4H8.3l1.5 1.5L8 16.5 3.5 12z',
  mat: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
  color: 'M12 3c5 0 9 3.6 9 8 0 2.8-2.2 4-4.5 4H15a1.5 1.5 0 0 0-1 2.6c.3.3.5.8.5 1.2 0 1.2-1 2.2-2.5 2.2-5 0-9-4-9-9s4-9 9-9zM7.5 12a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm3-4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm5 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  plus: 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z',
  hist: 'M13 3a9 9 0 1 1-8.5 12h2.2A7 7 0 1 0 6 9.5L8.5 12H2V5.5l2.6 2.6A9 9 0 0 1 13 3zm-1 4h2v5.2l4 2.4-1 1.7-5-3z',
  up: 'M12 5 4.5 13.5h5V19h5v-5.5h5z',
  down: 'M12 19l7.5-8.5h-5V5h-5v5.5h-5z',
  multi: 'M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm0 10h8v8h-8zm2 2v4h4v-4zM3 13h8v8H3zm2 2v4h4v-4z',
  box: 'M3 3h4v2H5v2H3zm6 0h6v2H9zm8 0h4v4h-2V5h-2zM3 9h2v6H3zm16 0h2v6h-2zM3 17h2v2h2v2H3zm16 0h2v4h-4v-2h2zM9 19h6v2H9z',
  eye: 'M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  panels: 'M3 4h18v16H3zm2 2v12h4V6zm6 0v12h8V6z',
  turnY: 'M12 5c4.4 0 8 1.8 8 4.5 0 1.7-1.5 3.1-3.8 3.9l-.5-2c1.4-.5 2.3-1.2 2.3-1.9C18 8.3 15.4 7 12 7s-6 1.3-6 2.5c0 .8 1.2 1.6 3 2.1V10l3.5 3-3.5 3v-2.4C5.9 13 4 11.4 4 9.5 4 6.8 7.6 5 12 5zm-1 12h2v3h-2z',
  tipX: 'M5 19V9a6 6 0 0 1 10.2-4.3L17 3v6h-6l2.4-2.4A4 4 0 0 0 7 9v10zm6 0v-6h9v6z',
  upright: 'M4 19h16v2H4zm6-14h4v12h-4z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z',
  tbox: 'M9 4h6a1 1 0 0 1 1 1v2h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4V5a1 1 0 0 1 1-1zm1 3h4V6h-4zM5 12v6h14v-6h-5v2h-4v-2z',
  out: 'M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v12h16V6zm2 2.5 1.4-1.4 4.4 4.4-4.4 4.4L6 14.5l3-3zM12 15h6v2h-6z',
  team: 'M8 11a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zm8 0a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM2 19c0-3 2.7-5 6-5s6 2 6 5v1H2zm13.5-4.9c2.9.1 6.5 1.4 6.5 4.4V20h-6v-1c0-1.9-.2-3.4-.5-4.9z',
  explorer: 'M3 3h7v5H7v3h4v-1h7v5h-7v-2H7v4h4v-1h7v5h-7v-2H5V8H3z',
  props: 'M3 5h4v2H3zm6 0h12v2H9zM3 11h4v2H3zm6 0h12v2H9zM3 17h4v2H3zm6 0h12v2H9z',
  reset: 'M12 4a8 8 0 1 1-7.7 10h2.1A6 6 0 1 0 8 7.8L10 10H4V4l2.5 2.5A8 8 0 0 1 12 4z',
  map: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1 2.1A8 8 0 0 0 4.1 11H8c.1-2.6.9-5 2-6.9zm2 0c1.1 1.9 1.9 4.3 2 6.9h3.9A8 8 0 0 0 13 4.1zM10 11h4c-.2-2.5-1-4.6-2-6-1 1.4-1.8 3.5-2 6zm-5.9 2A8 8 0 0 0 11 19.9c-1.1-1.9-1.9-4.3-2-6.9zm5.9 0c.2 2.5 1 4.6 2 6 1-1.4 1.8-3.5 2-6zm6 0c-.1 2.6-.9 5-2 6.9a8 8 0 0 0 6.9-6.9z',
  chev: 'M7 9.5 12 15l5-5.5z',
  // (the objects in a part: instances.js INST_UI)
  sgui: 'M3 3h18v13H3zm2 2v9h14V5zm2 2h10v2H7zm0 3h7v2H7zM9 18h6v3H9z',
  bgui: 'M2 3h20v11H2zm2 2v7h16V5zm2 2h12v3H6zM11 14h2v7h-2z',
  tlabel: 'M4 4h16v5h-2.5V6.5h-4v11H16V20H8v-2.5h2.5v-11h-4V9H4z',
  frame: 'M3 5h18v14H3zm2 2v10h14V7z',
  prompt: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm0 2a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zm3 2.5h6v2h-4V11h3.5v2H11v1.5h4v2H9z',
  bulb: 'M12 2a7 7 0 0 1 4 12.7V17H8v-2.3A7 7 0 0 1 12 2zM9 18h6v2H9zm1 3h4v1h-4z',
  // (Models and Folders, Roblox Studio's)
  model: 'M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM8 13h8v8H8zm2 2v4h4v-4z',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  ungroup: 'M2 2h7v7H2zm13 0h7v7h-7zM2 15h7v7H2zm13 0h7v7h-7zM10.5 10.5h3v3h-3z',
  sun: 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11 1h2v4h-2zm0 18h2v4h-2zM1 11h4v2H1zm18 0h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8L7 8.4zm11.4 11.4 1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4l2.8-2.8 1.4 1.4-2.8 2.8zM15.6 7l2.8-2.8 1.4 1.4L17 8.4z',
  // (2026-12-21: every Roblox Studio UI class, Textures, Rigs, the RangeDoor, the Explorer's menu. Drawn even-odd: SDU_EO)
  screen: 'M2 4h20v13H2zm2 2v9h16V6zM6 8h7v2H6zm2 11h8v2H8z',
  tbtn: 'M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm4 3v2h3v5h2v-5h3V9z',
  tbox2: 'M2 6h20v12H2zm2 2v8h16V8zm2 2h2v4H6z',
  image: 'M3 4h18v16H3zm2 2v12h14V6zm1 11 3.5-4.5 2.5 3 3.5-4.5L18 17zM8.5 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  ibtn: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm1 13h14l-4.5-6-3.5 4.5-2-2.5zM8 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  scroll: 'M3 3h18v18H3zm2 2v14h11V5zm12 0v14h2V5zm0 2h2v5h-2z',
  cgroup: 'M3 3h12v12H3zm6 6h12v12H9z',
  viewport: 'M2 4h20v16H2zm2 2v12h16V6zm8 1.5 4.5 2.5v5L12 17.5 7.5 15v-5z',
  video: 'M2 5h20v14H2zm2 2v10h16V7zm6 2v6l5-3z',
  uicorner: 'M4 20V11a7 7 0 0 1 7-7h9v3h-9a4 4 0 0 0-4 4v9z',
  uistroke: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm0 2a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z',
  uigrad: 'M3 3h18v18H3zm2 2v14L19 5z',
  uipad: 'M3 3h18v18H3zm2 2v14h14V5zm3 3h8v8H8z',
  uiscale: 'M3 3h7v2H6.4l4.3 4.3-1.4 1.4L5 6.4V10H3zm18 18h-7v-2h3.6l-4.3-4.3 1.4-1.4 4.3 4.3V14h2z',
  uilist: 'M4 5h16v3H4zm0 5.5h16v3H4zM4 16h16v3H4z',
  uigrid: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
  uitable: 'M3 4h18v16H3zm2 2v3h5V6zm7 0v3h7V6zM5 11v3h5v-3zm7 0v3h7v-3zM5 16v2h5v-2zm7 0v2h7v-2z',
  uipage: 'M8 2h12v16H8zM4 6h2v14h12v2H4z',
  uiaspect: 'M2 6h20v12H2zm2 2v8h16V8zM6 10h4v1.5H7.5V14H6zm12 4h-4v-1.5h2.5V10H18z',
  uisize: 'M2 4h2v16H2zm18 0h2v16h-2zM9 11h6v2H9zm-4 1 4-4v8zm14 0-4 4V8z',
  uitsize: 'M3 5h10v3H9.5v11h-3V8H3zm13 4h5l-2.5-3zm0 6h5l-2.5 3z',
  uiflex: 'M2 7h6v10H2zm8-2h12v14H10zm2 2v10h8V7z',
  texture: 'M3 3h18v18H3zm2 2v14h14V5zM5 5h7v7H5zm7 7h7v7h-7z',
  decal: 'M4 3h11l5 5v13H4zm2 2v14h12V9h-4V5zm1 12 3-4 2 2.5 2.5-3L17 17z',
  door: 'M4 21V3h12v2H6v14h10v2zM13 4l7 2v14l-7 2zm2 7.5v2h1.5v-2z',
  cam: 'M4 6h11a2 2 0 0 1 2 2v2l4.5-3v10L17 14v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
  tcam: 'M4 7h11a2 2 0 0 1 2 2v1.5l4-2.5v8l-4-2.5V15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm2 3v2h3v-2z',
  qpad: 'M3 15l9-5 9 5-9 5zm9-13a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  qscreen: 'M3 4h18v12H3zm2 2v8h14V6zm3 12h8v2H8zm1-10h2v2H9zm4 0h2v2h-2zm-4 3h6v1H9z',
  weld: 'M3 3h8v8H3zM13 13h8v8h-8zM9.7 11h1.9v1.4H13v1.9h1.4V13H13v-1.6h-1.6z',
  weldc: 'M3 3h8v8H3zm2 2v4h4V5zM13 13h8v8h-8zm2 2v4h4v-4zM11 9.6L14.4 13 13 14.4 9.6 11z',
  attach: 'M12 2a1 1 0 0 1 1 1v4.1a5 5 0 0 1 0 9.8V21a1 1 0 0 1-2 0v-4.1a5 5 0 0 1 0-9.8V3a1 1 0 0 1 1-1zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  rig: 'M9 2h6v5H9zM7 8h10v7H7zM3 8h3v7H3zm15 0h3v7h-3zM7 16h4.5v6H7zm5.5 0H17v6h-4.5z',
  rigdps: 'M9 2h6v5H9zM7 8h10v7H7zm5 1.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 1.2a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6zM3 8h3v7H3zm15 0h3v7h-3zM7 16h4.5v6H7zm5.5 0H17v6h-4.5z',
  human: 'M12 2.500a3.300 3.300 0 1 1 0 6.600 3.300 3.300 0 0 1 0-6.600zM6 10h12v6.500h-2.300V22h-2.900v-4.500h-1.600V22H8.300v-5.500H6z',
  motor: 'M3 3h5.500v5.500H3zM15.500 15.500H21V21h-5.500zM12 7.300a4.700 4.700 0 1 1 0 9.400 4.700 4.700 0 0 1 0-9.400zm0 2.400a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600z',
  anim: 'M4 5h2.500v14H4zm4.500 0H10v14H8.500zM12 5l9 7-9 7z',
  bodyc: 'M9 2h2.500v5H9zm3.500 0H15v5h-2.500zM6 8h5.500v7H6zm6.500 0H18v7h-5.500zM7.500 16h4v6h-4zm5 0h4v6h-4z',
  sgsvc: 'M3 4h18v16H3zm2 4v10h14V8zm2 2h6v2H7zm0 3h4v2H7z',
  upload: 'M12 3l5 5h-3.5v6h-3V8H7zM4 15h3v3h10v-3h3v6H4z',
  export: 'M14 3h7v7l-2.6-2.6-5.4 5.4-1.8-1.8 5.4-5.4zM5 5h6v2H7v10h10v-4h2v6H5z',
  orient: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM12 6l3 6H9z',
  anchor: 'M12 2a3 3 0 0 1 1 5.8V10h4v2h-4v7.9a6 6 0 0 0 5-4.9l-1.5-.5L19 11l1.5 4.5-1.6-.6A8 8 0 0 1 12 22a8 8 0 0 1-6.9-7.1l-1.6.6L5 11l2.5 3.5-1.5.5a6 6 0 0 0 5 4.9V12H7v-2h4V7.8A3 3 0 0 1 12 2zm0 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  rename: 'M4 17.2V20h2.8l8.3-8.3-2.8-2.8zM19.7 7.3a1 1 0 0 0 0-1.4l-1.6-1.6a1 1 0 0 0-1.4 0l-1.3 1.3 2.8 2.8z',
  align: 'M3 19h18v2H3zM7 9h10v9H7zm4-7h2v4.2l1.6-1.6 1.4 1.4-4 4-4-4 1.4-1.4 1.6 1.6z',
  chevR: 'M9.5 7 15 12l-5.5 5z',
  // (2026-12-22: the lights, and what goes in Lighting)
  spot: 'M9 2h6l1 5H8zM7.5 8.5h9L21 20H3zm2 2L6.3 18h11.4l-3.2-7.5z',
  surfl: 'M3 3h18v4H3zm1 6h2v5H4zm4.7 0h2v8h-2zm4.6 0h2v8h-2zM18 9h2v5h-2zM4 19h16v2H4z',
  sky: 'M3 3h18v18H3zm2 2v9.5l4-3.5 4 4 3-2 3 2.5V5zm10 1.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  atmo: 'M3 6h12a2 2 0 1 0-2-2h-2a4 4 0 1 1 4 4H3zm0 5h16a3.5 3.5 0 1 1-3.5 3.5h2A1.5 1.5 0 1 0 19 13H3zm0 5h9a3 3 0 1 1-3 3h2a1 1 0 1 0 1-1H3z',
  cloud: 'M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 17.9 9.6 4.3 4.3 0 0 1 17.5 18z',
  fx: 'M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7zM18.5 15l1 2.6 2.5.9-2.5 1-1 2.5-1-2.5-2.5-1 2.5-.9z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
  // (2026-12-22: scripts, events, values, the services)
  script: 'M5 2h10l5 5v15H5zm2 2v16h11V8h-4V4zm2 6h7v1.6H9zm0 3.2h7v1.6H9zm0 3.2h5V18H9z',
  lscript: 'M5 2h10l5 5v15H5zm2 2v16h11V8h-4V4zm5.5 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM8.5 18.5c0-2 1.6-3.3 4-3.3s4 1.3 4 3.3z',
  mscript: 'M5 2h10l5 5v15H5zm2 2v16h11V8h-4V4zm5.5 5.4 4 2.2v4.6l-4 2.2-4-2.2v-4.6zm0 1.9-2.2 1.2v2.6l2.2 1.2 2.2-1.2v-2.6z',
  remote: 'M13 2 4 14h6l-1 8 9-12h-6z',
  remotef: 'M13 2 4 14h6l-1 8 9-12h-6zM3 3h5v2H3zm13 16h5v2h-5z',
  bind: 'M4 11h9V7l7 5-7 5v-4H4z',
  bindf: 'M4 7h9V4l7 4.500-7 4.500V10H4zm16 7v3h-9v3l-7-4.500 7-4.500v3z',
  config: 'M4 6h8.200a3 3 0 0 1 5.600 0H20v2h-2.200a3 3 0 0 1-5.600 0H4zm0 10h2.200a3 3 0 0 1 5.600 0H20v2h-8.200a3 3 0 0 1-5.600 0H4z',
  valstr: 'M3 4h18v16H3zm2 2v12h14V6zm2 3h10v1.800h-4.100V16h-1.800v-5.200H7z',
  valnum: 'M3 4h18v16H3zm2 2v12h14V6zm6 2.500h2V16h-2v-5l-1.800.900-.700-1.500z',
  valbool: 'M3 4h18v16H3zm2 2v12h14V6zm5.600 9.700-3-3L9 11.300l1.600 1.600L15 8.500l1.400 1.400z',
  valcol: 'M3 4h18v16H3zm2 2v12h14V6zm7 1.800c2 2.300 3.200 3.900 3.200 5.400a3.200 3.200 0 0 1-6.400 0c0-1.500 1.200-3.100 3.200-5.400z',
  valv3: 'M3 4h18v16H3zm2 2v12h14V6zm6.200 1.500h1.600v5l3.700 2.100-.800 1.400L12 13.900 8.300 16l-.800-1.400 3.700-2.100z',
  valobj: 'M3 4h18v16H3zm2 2v12h14V6zm7 1.800 4 2.200v4.400l-4 2.200-4-2.200V10z',
  cdet: 'M9 2v4H7V2zM3 7h4v2H3zm9-2.500 1.400 1.400-2.200 2.200-1.400-1.400zM9 9l12 4.500-5 2.200-2.200 5z',
  sound: 'M3 9h4l5-5v16l-5-5H3zm11.500-1.500a5.500 5.500 0 0 1 0 9zm0-4a9.500 9.500 0 0 1 0 17v-2.200a7.500 7.500 0 0 0 0-12.600z',
  snds: 'M3 9h4l5-5v16l-5-5H3zm11.500-1.500a5.500 5.500 0 0 1 0 9zm0-4a9.500 9.500 0 0 1 0 17v-2.200a7.500 7.500 0 0 0 0-12.600z',
  rfirst: 'M4 3h16v18H4zm2 2v14h12V5zm5 2.500h2.200V16H11v-6l-1.800.800-.800-1.800z',
  rstore: 'M3 4h18v5H3zm2 1.700v1.600h2V5.700zM3 10h11v5H3zm2 1.700v1.600h2v-1.600zM3 16h9v5H3zm2 1.700v1.600h2v-1.600zM18 11l4 4.500h-2.700V20h-2.600v-4.500H14z',
  sstore: 'M3 4h18v5H3zm2 1.700v1.600h2V5.700zM3 10h18v5H3zm2 1.700v1.600h2v-1.600zM3 16h18v5H3zm2 1.700v1.600h2v-1.600z',
  sss: 'M3 3h18v6H3zm2 2v2h2V5zM3 11h10v10H3zm2 2v1.500h6V13zm0 3v1.500h6V16zm11-5 5 5-5 5-1.500-1.500L18 16l-3.500-3.500z',
  spack: 'M9 3h6v3h1a3 3 0 0 1 3 3v12H5V9a3 3 0 0 1 3-3h1zm1.500 1.500V6h3V4.500zM8 11v2h8v-2zm0 4v4h8v-4z',
  splayer: 'M12 2.500a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-5 3.500-8.500 8-8.500S20 16 20 21z',
  sps: 'M9 3a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM2 19c0-4.500 3-7.500 7-7.500 1.600 0 3 .500 4.200 1.300V19zm13-7h7v10h-7zm1.500 1.800v1.400h4v-1.400zm0 3v1.400h4v-1.400z',
  scs: 'M9 2h6v5H9zM7 8h10v5h-3v9h-2.500v-6H11v6H8.500v-8H7zM18 14h5v8h-5zm1.200 1.500V17h2.600v-1.500zm0 3V20h2.600v-1.500z',
  cmd: 'M3 4h18v16H3zm2 2v12h14V6zm1.500 3L8 7.600l4.400 4.400L8 16.400 6.500 15l3-3zM13 14.500h5v1.800h-5z',
  mark: 'M6 3h12v18l-6-4.500L6 21zm2 2v12l4-3 4 3V5z', marked: 'M6 3h12v18l-6-4.500L6 21z',
  find: 'M10.500 3a7.500 7.500 0 0 1 5.900 12.100l4.700 4.700-1.500 1.500-4.700-4.700A7.500 7.500 0 1 1 10.500 3zm0 2.100a5.400 5.400 0 1 0 0 10.800 5.400 5.400 0 0 0 0-10.800z'
};
/** the icons drawn even-odd (a shape inside another cut out of it, whichever way it's drawn) */
const SDU_EO = new Set(['screen', 'tbtn', 'tbox2', 'image', 'ibtn', 'scroll', 'cgroup', 'viewport', 'video', 'uistroke', 'uigrad', 'uipad', 'uitable', 'uiaspect', 'uiflex',
  'texture', 'decal', 'door', 'rigdps', 'motor', 'sgsvc', 'orient', 'anchor', 'spot', 'sky', 'script', 'lscript', 'mscript', 'valstr', 'valnum', 'valbool', 'valcol', 'valv3', 'valobj', 'rfirst', 'rstore', 'sstore', 'sss', 'spack', 'sps', 'scs', 'cmd']);
const sduSvg = (k, cls) => `<svg class="${cls || 'sdi'} i-${k}" viewBox="0 0 24 24"><path${SDU_EO.has(k) ? ' fill-rule="evenodd"' : ''} d="${SDU_ICONS[k] || SDU_ICONS.frame}"/></svg>`;
/** one of the game's pictures (instances.js INST_IMAGES), or an uploaded one (its id): a little picture of it */
const sduImg = id => (!id || id === 'none' ? '<i class="sd-imgn"></i>' : INST_IMAGES[id] ? `<svg class="sd-imgp" viewBox="0 0 24 24"><path d="${INST_IMAGES[id]}"/></svg>`
  : /^[a-f0-9]{16}$/.test(id) ? `<img class="sd-imgp" alt="" src="/tex/${id}">` : '<i class="sd-imgn"></i>');
/** the GUI classes the UI button lists (Roblox Studio's Home, UI), in its order */
const SDU_UI = ['ScreenGui', 'Frame', 'TextLabel', 'TextButton', 'TextBox', 'ImageLabel', 'ImageButton', 'ScrollingFrame', 'CanvasGroup', 'ViewportFrame', 'VideoFrame'];
/** Insert Object's groups: [name, the classes' kind (instances.js INST_SCHEMA t)] */
const SDU_OBJ_CATS = [['Scripts', 'script'], ['Events and functions', 'net'], ['Values', 'val'], ['In Lighting', 'light'], ['In a part', 'part'], ['Welds', 'weld'], ['3D', '3d'], ['GUIs', 'gui'], ['GUI objects', 'obj'], ['UI modifiers', 'mod'], ['In a Rig', 'rig']];
/** Properties' groups for an object, as Roblox Studio orders them (any other after them, Tags and Attributes last) */
const SDU_OBJ_ORDER = ['Appearance', 'Ambient Occlusion', 'Data', 'Game', 'Control', 'Jump Settings', 'Parts', 'Exposure', 'Fog', 'Text', 'Image', 'Sizing', 'Scrolling', 'Input', 'Interaction', 'Behavior', 'Movement', 'Playback', 'Localization', 'Selection', 'Transform', 'State'];
/** a texture to upload: made at most this many pixels a side, and this many bytes (server.js TEX_MAX) */
const SDU_TEX_PX = 1024, SDU_TEX_MAX = 600 * 1024;
const sduNum = v => (Math.round(v * 1000) / 1000).toString();
/** the numbers in Properties with a slider, from where to where (their ask, 2026-12-23: "make a slider more the small range number in
    properties like 1 to 10 or like 0 to 1 like roblox studio"): Roblox Studio's own list (its ReflectionMetadata.xml), lengths in
    studs; and any other that can't go past 10 (sduSlide) */
const SDU_SLIDE = {
  Transparency: [0, 1], Reflectance: [0, 1], BackgroundTransparency: [0, 1], ImageTransparency: [0, 1], TextTransparency: [0, 1], TextStrokeTransparency: [0, 1], GroupTransparency: [0, 1], ScrollBarImageTransparency: [0, 1], LightInfluence: [0, 1],
  BorderSizePixel: [0, 100], Rotation: [-180, 180], ScrollBarThickness: [0, 100], LineHeight: [0, 3], TextSize: [1, 100], MinTextSize: [1, 100], MaxTextSize: [1, 100], Thickness: [0, 25], AspectRatio: [0, 10], TweenTime: [0, 5], FillDirectionMaxCells: [0, 20], PixelsPerStud: [10, 200], MaxDistance: [0, 1000],
  Volume: [0, 10], PlaybackSpeed: [0, 20], Range: [0, 120], Angle: [0, 180], Density: [0, 1], Offset: [0, 1], StartDistance: [0, 10000], Haze: [0, 10], Glare: [0, 10], Cover: [0, 1], Contrast: [-1, 1], Saturation: [-1, 1], FocusDistance: [0, 200], InFocusRadius: [0, 50], NearIntensity: [0, 1], FarIntensity: [0, 1],
  Intensity: [0, 1], Spread: [0, 1], AmbientOcclusionIntensity: [0, 1], EnvironmentDiffuseScale: [0, 1], EnvironmentSpecularScale: [0, 1], ExposureCompensation: [-3, 3], ShadowSoftness: [0, 1], GeographicLatitude: [0, 360], ClockTime: [0, 24], Elasticity: [0, 1], Friction: [0, 2], TimeScale: [0, 1],
  'Lighting.Brightness': [0, 10], 'SurfaceGui.Brightness': [0, 10], 'BillboardGui.Brightness': [0, 10], 'ColorCorrectionEffect.Brightness': [-1, 1], 'PointLight.Brightness': [0, 40], 'SpotLight.Brightness': [0, 40], 'SurfaceLight.Brightness': [0, 40], 'BloomEffect.Threshold': [0.8, 4], 'BloomEffect.Size': [0, 56], 'BlurEffect.Size': [0, 56], 'UIScale.Scale': [0.1, 10]
};
/** a slider for the property n of class c ('' where it has none): f its field, v its value, lim how far it can go [from, to, decimals] */
function sduSlide(c, n, f, v, lim) {
  const r = SDU_SLIDE[c + '.' + n] || SDU_SLIDE[n] || (lim && lim[1] - lim[0] <= 10 ? lim : null);
  if (!r) return '';
  const lo = lim ? Math.max(r[0], lim[0]) : r[0], hi = lim ? Math.min(r[1], lim[1]) : r[1], st = Math.max([5, 1, 0.5, 0.1, 0.05].find(x => x <= (hi - lo) / 100) || 0.01, lim && lim[2] !== undefined ? 10 ** -lim[2] : 0);
  return `<input type="range" class="sd-sl${v === '' ? ' mix' : ''}" data-f="${f}" min="${lo}" max="${hi}" step="${st}" value="${v === '' ? lo : v}" aria-label="${n}">`;
}
/** a thing's Name: the Explorer's, and the one a script finds it by (a part without one: Part, as rbx_map.js makes it) */
function sduNameOf(v) {
  if (sdIsGroup(v)) return v.n || SD_GROUPS[v.g].n;
  if (sdIsRig(v)) return v.n || SD_RIGS[v.rg].n;
  if (sdIsSvc(v)) return sdSvcName(v);
  if (!sdIsPart(v)) return v && SD_SIDES[v.sp] ? SD_SIDES[v.sp].n : 'Start';
  return v[10] || sdProps(v).cn || 'Part';
}
/** how high a start or a Rig says it is, in units: a Rig as its HumanoidRootPart is (its PrimaryPart, Roblox's pivot of a character: 3 studs over its feet) */
const sduAtY = v => v.y + (sdIsRig(v) ? 1.5 : 0);
/** of a Rig's body, what a part's Properties leave out: the game draws it as its characters are, whatever these say */
const SDU_LIMB_HIDE = ['mat', 'rf', 'cs', 'shp', 'lk'];
/** beside a part with no Name of its own (the game's own maps have many): what it's made of, or its shape */
function sduKindOf(v) {
  if (!sdIsPart(v) || v[10] || sdProps(v).cn) return '';
  const sh = sdShape(v);
  return sh === 'block' ? (MAT_BY[v[7]] ? MAT_BY[v[7]].n : 'Plastic') : SDU_SHAPES.find(x => x[0] === sh)[1];
}
/** how long ago a time was, in words (as the website's: site.js) */
function sduAgo(ms) {
  if (!ms) return 'a while ago';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return 'just now';
  const u = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [2592000, 'month'], [31536000, 'year']];
  let i = 0;
  while (i < u.length - 1 && s >= u[i + 1][0]) i++;
  const n = Math.floor(s / u[i][0]);
  return `${n} ${u[i][1]}${n === 1 ? '' : 's'} ago`;
}
/** a time as a date and a clock (a history entry's, on hover) */
const sduWhen = ms => (ms ? new Date(ms).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '');      // (in the game's English)
/** what Restore on a history entry does, in words (the website's History says the same: sitecreate.js) */
function sduRestoreTip(e) {
  const t = sduWhen(e.k === 'edit' ? e.t0 || e.at : e.at);
  return e.k === 'pub' ? `Put the map back as it was published${e.rev ? ` (version ${e.rev})` : ''}, ${t}`
    : e.k === 'new' ? `Put the map back as it was when it was started, ${t}`
      : e.k === 'restore' ? `Put the map back as it was before this restore, ${t}`
        : `Put the map back as it was before ${e.by || 'these'}'s changes, ${t}`;
}
/** the touch pad's buttons (studio.js's fingers do the rest): [action, label, icon, held (true) or a toggle / a press] */
const SDU_TPAD = [['up', 'Up', 'up', true], ['down', 'Down', 'down', true], ['multi', 'Multi', 'multi'], ['box', 'Box', 'box'], ['look', 'Look at', 'eye'], ['panels', 'Panels', 'panels']];
/** the panels, as View lists them: [id, name, icon] */
const SDU_PANELS = [['explorer', 'Explorer', 'explorer'], ['props', 'Properties', 'props'], ['toolbox', 'Toolbox', 'tbox'], ['output', 'Output', 'out'], ['team', 'Team Create', 'team'], ['hist', 'Map History', 'hist']];
/** where they start, as Roblox Studio's: the Toolbox down the left, Explorer over Properties down the right, Output along
    the bottom; Team Create and the Map History shut (View) */
const SDU_LAYOUT = {
  L: { w: 250, s: [{ t: ['toolbox'], a: 'toolbox', f: 1 }] },
  R: { w: 290, s: [{ t: ['explorer'], a: 'explorer', f: 0.42 }, { t: ['props'], a: 'props', f: 0.58 }] },
  B: { h: 140, s: [{ t: ['output'], a: 'output', f: 1 }] },
  F: [], off: ['team', 'hist'], last: {}
};
const SDU_TABS = [['home', 'Home'], ['model', 'Model'], ['test', 'Test'], ['view', 'View']];
/** a shape as Properties names it (Roblox's own names) and its icon */
const SDU_SHAPES = [['block', 'Block', 'part'], ['ball', 'Ball', 'ball'], ['cyl', 'Cylinder', 'cyl'], ['wedge', 'Wedge', 'ramp'], ['cw', 'CornerWedge', 'cw']];
const SDU_OUT_MAX = 600;           // Output's lines kept
/** Properties' tips for the map's own settings (studio.js SD_THEME) */
const SDU_MAP_TIPS = {
  skyTop: 'The sky straight up (a Sky in Lighting with pictures takes its place)', skyHorizon: 'The sky down by the horizon', ground: 'The ground that goes on for ever under the map',
  clouds: 'The game\'s own clouds, when Lighting has no Clouds in it', roofShadow: 'A roof shades what\'s under it (an indoor map)'
};
/** the services as the Explorer lists them, after the Workspace (Roblox Studio's order: their ask, 2026-12-22, "add ... other Services like
    ServerScriptService ReplicatedStorage ServerStorage"), each with those in it (the StarterPlayer's two) */
const SDU_SVCS = [['light'], ['rfirst'], ['rstore'], ['sss'], ['sstore'], ['sgui'], ['spack'], ['splayer', 'sps', 'scs'], ['snd']];

const StudioUI = {
  el: null, menu: null, expT: 0,
  log: [], made: null,      // the open map's history
  chat: [],                 // Team Create's chat: [{ id, name, c, text, at }]
  panelsHidden: false,
  tab: 'home', P: null, outLines: [], cats: new Set(), matPics: {}, uexp: new Set(),

  init() {
    const el = this.el = document.createElement('div');
    el.id = 'studio'; el.className = 'hidden';
    document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-sd]'); if (b && el.contains(b) && !b.disabled) this.act(b.dataset.sd, b, e); });
    // (a row double-clicked: the camera to it, as Roblox Studio's; an object's, to its part)
    el.addEventListener('dblclick', e => {
      if (e.target.closest('.sd-tw, .sd-add')) return;
      if (SdLive.on) { const q = e.target.closest('.sd-row.lv'); if (q && !this.renaming) SdLive.twice(q); return; }          // (a test: the game that's running)
      const r = e.target.closest('.sd-row[data-id]');
      if (!r || this.renaming) return;
      if (r.dataset.p) Studio.selectObj(r.dataset.id, r.dataset.p.split('/')); else Studio.select([r.dataset.id]);
      // (a script: open, to write in, as Roblox Studio's)
      const ob = r.dataset.p ? Studio.objNow() : null;
      if (ob && INST_SCRIPTS.includes(ob.kid.c)) { SdCode.open(r.dataset.id, r.dataset.p.split('/')); return; }
      Studio.focus();
    });
    // (the Explorer as Roblox Studio's (their ask, 2026-12-21): a row hovered lights its part in the 3D view; held down on
    // the empty space, a box that selects the rows it crosses; right-click, its menu)
    el.addEventListener('pointerover', e => {
      const r = e.target.closest && e.target.closest('.sd-list .sd-row[data-id]');
      if (r || e.target.closest('.sd-list')) Studio.setHover(r ? r.dataset.id : null);
    });
    el.addEventListener('pointerout', e => { if (e.target.closest && e.target.closest('.sd-list') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.sd-list'))) Studio.setHover(null); });
    el.addEventListener('pointerdown', e => {
      this.mqDown(e);
      // (a row that's pressed stays on the page till it's let go: the list drawn again under the pointer (a change of someone
      // else's, the last click's own), and the click was nobody's)
      this.exHeld = e.button === 0 && !this.mq && !!e.target.closest('.sd-list .sd-row');
    });
    const free = () => { if (!this.exHeld) return; this.exHeld = false; setTimeout(() => { if (this.exLate) this.renderExplorer(); }, 0); };
    el.addEventListener('click', free, true);
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(free, 0));
    addEventListener('pointermove', e => this.mqMove(e));
    addEventListener('pointerup', e => this.mqUp(e));
    addEventListener('pointercancel', e => this.mqUp(e, true));
    el.addEventListener('contextmenu', e => {
      const list = e.target.closest('.sd-list');
      if (!list) { if (e.target.closest('.sd-menu')) e.preventDefault(); return; }
      e.preventDefault();
      if (this.renaming) return;
      if (SdLive.on) { SdLive.ctxMenu(e.clientX, e.clientY, e.target.closest('.sd-row.lv')); return; }
      const r = e.target.closest('.sd-row[data-sd]'), at = r ? { sd: r.dataset.sd, id: r.dataset.id, p: r.dataset.p || '' } : null;
      // (a row that's one of those selected: the menu's for them all, parts and objects alike, as Roblox Studio's)
      if (at && at.sd === 'orow') { if (!Studio.objList().some(o => o.id === at.id && o.path.join('/') === at.p)) Studio.selectObj(at.id, at.p.split('/')); }
      else if (at && at.sd === 'row' && (!Studio.sel.includes(at.id) || Studio.objNow())) Studio.select([at.id]);
      else if (!at) Studio.select([]);
      this.ctxMenu(e.clientX, e.clientY, at);
    });
    // (the Explorer's rows dragged, as Roblox Studio's: a part onto a Model or a Folder, into it; onto Workspace, out of them
    // all. What's in a part too (their ask, 2026-12-22: "the inner instances ... drag to move"): a Decal, a SurfaceGui, a
    // Frame... onto another part, another GUI, the StarterGui: into it. All that's selected goes together, one Undo)
    el.addEventListener('dragstart', e => {
      // (held down on a row's empty space: the box (mqDown), not a drag of the row)
      if (this.mq || this.renaming) { e.preventDefault(); return; }
      const r = e.target.closest && e.target.closest('.sd-row[draggable]');
      if (!r) return;
      const o = r.dataset.p ? { id: r.dataset.id, path: r.dataset.p.split('/') } : null, all = r.classList.contains('on');
      if (SdLive.on) { this.dragSet = { live: SdLive.dragSet(r) }; if (!this.dragSet.live.length) { this.dragSet = null; e.preventDefault(); return; } }
      else this.dragSet = all ? { ids: Studio.objNow() ? [] : Studio.roots(), objs: Studio.objTops() } : { ids: o ? [] : [r.dataset.id], objs: o ? [o] : [] };
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', 'sd'); } catch (err) { /* ignore */ }
    });
    const rowTo = r => ({ id: r.classList.contains('ws') ? SD_SVC_ID('ws') : r.dataset.id, path: r.dataset.p ? r.dataset.p.split('/') : [] });
    const dropAt = e => {
      const D = this.dragSet, r = D && e.target.closest('.sd-list .sd-row');
      if (!r) return null;
      if (D.live) return SdLive.on && SdLive.dropOk(D.live, r) ? r : null;
      if (r.classList.contains('ws') || r.classList.contains('gr')) return (D.ids.length && !D.ids.includes(r.dataset.id)) || D.objs.some(o => (Studio.is3d(o) && o.id !== r.dataset.id) || Studio.fits(o, rowTo(r))) ? r : null;
      if (!Studio.view.has(r.dataset.id)) return null;
      // (parts onto a ViewportFrame, or what's in one: into it: their ask, 2026-12-22, view3d.js. Onto ReplicatedStorage... too)
      return D.objs.some(o => Studio.fits(o, rowTo(r))) || (D.ids.length && !Studio.no3d(D.ids, rowTo(r))) ? r : null;
    };
    el.addEventListener('dragover', e => {
      const t = dropAt(e), r = this.dragSet && e.target.closest('.sd-list .sd-row');
      if (this.dropEl && this.dropEl !== t) this.dropEl.classList.remove('drop');
      this.dropEl = t;
      // (held over a row that's folded away: it opens)
      const tw = r && r.querySelector('.sd-tw:not(.none):not(.open)'), k = tw ? tw.dataset.k : null;
      if (k !== this.dragOn) { this.dragOn = k; clearTimeout(this.dragT); if (k) this.dragT = setTimeout(() => { if (this.dragSet && this.dragOn === k && tw.isConnected) this.act('fold', tw); }, 650); }
      if (!t) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      t.classList.add('drop');
    });
    const dragOff = () => { if (this.dropEl) this.dropEl.classList.remove('drop'); clearTimeout(this.dragT); this.dropEl = this.dragSet = this.dragOn = null; };
    el.addEventListener('drop', e => {
      const t = dropAt(e), D = this.dragSet;
      dragOff();
      if (!t) return;
      e.preventDefault();
      if (D.live) { SdLive.drop(D.live, t); return; }
      if (t.classList.contains('ws') || t.classList.contains('gr')) {
        const pid = t.classList.contains('ws') ? null : t.dataset.id, o3 = D.objs.filter(o => Studio.is3d(o)), rest = D.objs.filter(o => !Studio.is3d(o) && Studio.fits(o, rowTo(t)));
        if (D.ids.length) Studio.reparent(D.ids, pid);
        if (o3.length) Studio.out3d(o3, pid);
        if (rest.length) Studio.moveObjs(rest, rowTo(t));          // (a Script: in it)
        return;
      }
      if (D.objs.some(o => Studio.fits(o, rowTo(t)))) Studio.moveObjs(D.objs, rowTo(t));
      if (D.ids.length && !Studio.no3d(D.ids, rowTo(t))) Studio.into3d(D.ids, rowTo(t));
    });
    el.addEventListener('dragend', dragOff);
    el.addEventListener('change', e => { if (e.target.classList.contains('sd-sl')) this.slide(e.target, true); else this.change(e.target); });
    el.addEventListener('pointerup', e => { if (e.target.classList.contains('sd-sl')) setTimeout(() => { if (this.sliding) this.slide(this.sliding, true); if (e.target.isConnected) e.target.blur(); }, 0); });
    el.addEventListener('input', e => {
      const t = e.target;
      if (t.classList.contains('sd-sl')) { this.slide(t); return; }
      if (t.classList.contains('sd-q')) { this.q = t.value.trim().toLowerCase(); this.renderExplorer(); }
      else if (t.classList.contains('sd-tq')) { this.tq = t.value.trim().toLowerCase(); this.renderToolbox(); }
      else if (t.classList.contains('sd-mq2')) this.filterMats(t);
    });
    el.addEventListener('keydown', e => {
      if (e.target.classList.contains('sd-ci2') && e.code === 'Enter') { this.sendChat(e.target); e.stopPropagation(); return; }
      if (e.target.classList.contains('sd-numv') && e.code === 'Escape') { e.target.value = e.target.defaultValue; e.target.blur(); e.stopPropagation(); return; }
      if (e.target.tagName === 'INPUT' && e.code === 'Enter') e.target.blur();
      if (e.code !== 'Escape') e.stopPropagation();
    });
    el.addEventListener('pointerdown', e => {
      const box = e.target.closest('.sd-num');
      if (!box || e.target.closest('button')) return;
      const inp = box.querySelector('.sd-numv');
      if (document.activeElement === inp) return;
      e.preventDefault(); inp.focus(); inp.select();
    });
    el.addEventListener('mouseover', e => { const b = e.target.closest('button'); if (b && b !== this.hov) { this.hov = b; Sfx.play('hover', 0.25); } });
    // (the touch pad's Up and Down: held while a finger's on them)
    el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-tp]'); if (b) this.tpad(b, true, e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { const b = e.target.closest('[data-tp]'); if (b) this.tpad(b, false, e); });
    // (a press anywhere but a menu: it shuts)
    // (and whether the Explorer has the keyboard's arrows: exKey, the last press in it)
    addEventListener('pointerdown', e => {
      this.exOn = !!(e.target.closest && e.target.closest('.sdp-explorer .sd-list'));
      if (this.menu && !this.menu.contains(e.target) && !e.target.closest('[data-sd^="m-"]')) this.closeMenus();
    }, true);
  },
  typing() { const a = document.activeElement; return !!a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && this.el.contains(a); },

  // ---------------------------------------------------------------- the map's history (their ask, 2026-12-17)
  /** the history of the map that's open, as the server sent it with the map (sd_open) */
  setHist(log, made) { this.log = Array.isArray(log) ? log.slice() : []; this.made = made || null; this.renderHist(); },
  /** the server: an entry in the open map's history, new or grown */
  onHist(m) {
    if (!m.e || !Studio.on || m.id !== Studio.id) return;
    const j = this.log.findIndex(x => x.i === m.e.i);
    if (j >= 0) this.log.splice(j, 1);
    else if (m.e.k === 'pub') this.out(`${m.e.by || 'Someone'} published it${m.e.rev ? ` (version ${m.e.rev})` : ''}: everyone has it now.`, 'ok');
    else if (m.e.k === 'unpub') this.out(`${m.e.by || 'Someone'} took it out of the game.`, 'warn');
    else if (m.e.k === 'restore') this.out(m.e.toK === 'orig' ? `${m.e.by || 'Someone'} restored it to the original.` : `${m.e.by || 'Someone'} restored it to how it was ${sduWhen(m.e.toAt)}.`, 'warn');
    this.log.push(m.e);
    this.renderHist();
  },
  /** a sd_saved came: the times in the history move on */
  histSaved() { this.renderHist(); },
  /** the ribbon's History: the Map History panel (studiodock.js) */
  openHist() { SdDock.open('hist'); Sfx.play('click', 0.4); },
  /** the history's entries, newest first (log null: still coming) */
  histHtml(log, made) {
    const by = n => `<b>${escapeHtml(n || 'Someone')}</b>`;
    // (their ask, 2026-12-21: "I want the history restoreable": an entry the server kept the map from (e.pre) has Restore:
    // the map as it was just before it, for an edit; as published, for a publish)
    const line = e => {
      const base = e.base && MapStore.built[e.base] ? MapStore.built[e.base].name : null;
      const what = e.k === 'new' ? `${by(e.by)} started it${base ? ` from ${escapeHtml(base)}` : ''}`
        : e.k === 'pub' ? `${by(e.by)} published it${e.rev ? ` (version ${e.rev})` : ''}`
          : e.k === 'unpub' ? `${by(e.by)} took it out of the game`
            : e.k === 'restore' ? (e.toK === 'orig' ? `${by(e.by)} restored it to the original` : `${by(e.by)} restored it to how it was ${escapeHtml(sduWhen(e.toAt))}`)
              : `${by(e.by)} changed it${e.n ? `: ${e.n} ${e.n === 1 ? 'change' : 'changes'}` : ''}`;
      const span = e.k === 'edit' && e.t0 && e.at - e.t0 > 90000 ? ` (over ${Math.round((e.at - e.t0) / 60000)} min)` : '';
      const rs = e.pre ? `<button class="sd-hr" data-sd="restore" data-i="${e.i}" title="${escapeHtml(sduRestoreTip(e))}">${sduSvg('reset')}Restore</button>` : '';
      return `<div class="sd-he ${e.k}"><i></i><div><div class="sd-hw">${what}${span}</div>`
        + `<div class="sd-ht" title="${escapeHtml(sduWhen(e.at))}">${sduAgo(e.at)} · ${escapeHtml(sduWhen(e.at))}</div></div>${rs}</div>`;
    };
    const L = log ? log.slice().reverse() : null;
    // (an older draft, from before the history: who made it isn't known, only what's happened since)
    const madeLine = made && !(log || []).some(e => e.k === 'new') ? `<div class="sd-he new"><i></i><div><div class="sd-hw">${by(made.by)} started it</div><div class="sd-ht">${escapeHtml(sduWhen(made.at))}</div></div></div>` : '';
    // (the original (their ask, 2026-12-21: "there should be a one more option and thats original and it lets you to restore
    // the original one like other restore"): last, under where it was started, the game's own map it was made from)
    const b = Studio.base && MapStore.built[Studio.base];
    const orig = b ? `<div class="sd-he orig"><i></i><div><div class="sd-hw">The original: the game's own <b>${escapeHtml(b.name)}</b></div><div class="sd-ht">as the game has it now</div></div>`
      + `<button class="sd-hr" data-sd="rorig" title="Put the map back to the game's own ${escapeHtml(b.name)} (the map as it is now stays in the history)">${sduSvg('reset')}Restore</button></div>` : '';
    return `<div class="sd-hl" data-keep-scroll>${!L ? '<div class="sd-hn">Loading…</div>' : L.length || madeLine || orig ? L.map(line).join('') + madeLine + orig : '<div class="sd-hn">Nothing yet: changes and publishes show here.</div>'}</div>`
      + '<div class="sd-hf">Who started it, who changed it and how much (as Undo counts them), who published it: the last 150. Restore puts the map back as it was then (for everyone editing); it\'s in the history too, so it can be undone the same way.</div>';
  },
  /** Restore on entry i: asked first */
  restore(i) {
    const e = this.log.find(x => x.i === i);
    if (!e || !e.pre) return;
    this.ask(`${sduRestoreTip(e)}? Everyone editing sees it at once, and it's not published till someone publishes it. Undo can't take it back, but restoring again can (it's in the history).`, 'Restore', () => Net.send({ t: 'sd_restore', i }));
  },
  /** the open map's, in its panel */
  renderHist() {
    if (!Studio.on || !this.P) return;
    // (the game's own map it was made from: the history's last row, histHtml)
    this.P.hist.innerHTML = this.histHtml(this.log, this.made);
  },
  // ---------------------------------------------------------------- the studio
  enter() {
    this.q = ''; this.tq = ''; this.shut = new Set([SD_SVC_ID('splayer')]); this.opened = new Set(); this.objAt = null; this.uexp = new Set(); this.renaming = false; this.mq = null;
    this.outLines = []; this.chat = []; this.ribTab = null;
    this.el.innerHTML = '<svg class="sd-gsv"></svg><div class="sd-top"></div><div class="sd-rib"></div><div class="sd-stat"></div>'
      + '<div class="sd-tags"></div><div class="sd-mq hidden"></div><div class="sd-tip hidden"></div><div class="sd-note"></div>'
      + `<div class="sd-stick">${MOB_DOT_A.map(() => '<b></b>').join('')}<i></i></div>`
      + `<div class="sd-tpad">${SDU_TPAD.map(([k, n, ic]) => `<button class="sd-tb" data-tp="${k}" aria-label="${n}">${sduSvg(ic)}<span>${n}</span></button>`).join('')}</div>`
      + `<div class="sd-test hidden"><span>${sduSvg('play')}Testing</span><button data-sd="stop">${sduSvg('stop')}Stop</button></div>`;
    // (a ribbon wider than the window: the wheel slides it along)
    this.el.querySelector('.sd-rib').addEventListener('wheel', e => { const r = e.currentTarget; if (r.scrollWidth > r.clientWidth) { r.scrollLeft += e.deltaY || e.deltaX; e.preventDefault(); } }, { passive: false });
    // the panels: their bodies made once, moved about by the docks (studiodock.js)
    this.P = {};
    for (const [id] of SDU_PANELS) { const p = document.createElement('div'); p.className = 'sdp sdp-' + id; this.P[id] = p; }
    this.P.explorer.innerHTML = '<input class="sd-q" placeholder="Filter workspace" maxlength="30"><div class="sd-list" data-keep-scroll></div>';
    this.P.props.innerHTML = '<div class="sd-pb" data-keep-scroll></div>';
    this.P.toolbox.innerHTML = '<input class="sd-tq" placeholder="Search the Toolbox" maxlength="30"><div class="sd-tbx" data-keep-scroll></div>';
    this.P.output.innerHTML = '<div class="sd-oh"><span>What\'s happened in this map, newest last</span><button class="sd-oc" data-sd="oclear">Clear</button></div><div class="sd-ol" data-keep-scroll></div>';
    this.P.team.innerHTML = '<div class="sd-tml" data-keep-scroll></div><div class="sd-chat"><div class="sd-chh">Chat</div><div class="sd-cl2" data-keep-scroll></div>'
      + '<input class="sd-ci2" maxlength="200" placeholder="Say something to everyone editing"></div>';
    SdDock.init(this.el, Object.fromEntries(SDU_PANELS.map(([id, n]) => [id, { n, el: this.P[id] }])), SDU_LAYOUT);
    SdDock.onChange = () => { if (this.tab === 'view') this.renderRibbon(); };
    SdCmd.make();                       // (the Command Bar, along the foot: studiocmd.js)
    const st = this.el.querySelector('.sd-stick');
    this.stk = { el: st, knob: st.querySelector('i'), dots: [...st.querySelectorAll('b')] };
    this.el.classList.remove('hidden');
    this.propKey = null;
    this.renderTop();
    this.renderRibbon();
    this.renderToolbox();
    this.render();
    this.renderWho();
    this.renderHist();
    this.renderOutput();
    this.renderChat();
    this.out(`Opened ${Studio.meta.name}${Studio.base ? ` (made from ${(MapStore.built[Studio.base] || {}).name || Studio.base})` : ''}.`);
    this.touch();
  },
  leave() {
    this.closeMenus();
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
    this.stk = null; this.P = null;
  },
  /** now: drawn at once (a click that selects: the Explorer's row and Properties in the same frame, their ask 2026-12-21:
      "fix why when select a child under a parent it always highlight the parent first then child") */
  render(now) {
    if (!Studio.on || !this.P) return;
    SdCode.sync();              // (a script moved, renamed, taken out: its tab, studiocode.js)
    this.renderProps();
    // (the list: not more than a few times a second, a drag streams changes)
    const t = performance.now();
    if (now || t - this.expT > 150) { clearTimeout(this.expTo); this.expT = t; this.renderExplorer(); }
    else { clearTimeout(this.expTo); this.expTo = setTimeout(() => { this.expT = performance.now(); this.renderExplorer(); }, 160); }
    this.status();
    this.renderTools();
    if (this.tab === 'home' || this.tab === 'model') { const k = [this.selLocked(), this.selAnchored(), this.selOri()].join(); if (k !== this.ribSel) this.renderRibbon(); }      // (Lock, Anchor, Orientation as they are)
  },

  // ---------------------------------------------------------------- the top: File, the tabs, the map, who's on it
  renderTop() {
    const t = this.el && this.el.querySelector('.sd-top');
    if (!t || !Studio.on) return;
    // (made once; after that only what's changed changes (their ask, 2026-12-18: clicks "refreshed the whole page"):
    // the tab's bar slides only to a new tab, only someone who's just come pops in)
    if (!t.querySelector('.sd-tabs')) {
      t.innerHTML = `<button class="sd-file" data-sd="m-file">File${sduSvg('chev')}</button>`
        + `<div class="sd-tabs">${SDU_TABS.map(([k, n]) => `<button class="sd-tab" data-sd="tab" data-k="${k}">${n}</button>`).join('')}</div>`
        + `<div class="sd-qa"><button class="sd-qb" data-sd="undo" title="Undo (Ctrl+Z)">${sduSvg('undo')}</button><button class="sd-qb" data-sd="redo" title="Redo (Ctrl+Y)">${sduSvg('redo')}</button></div>`
        + `<div class="sd-qa"><button class="sd-qb go" data-sd="test" title="Play (F5)" aria-label="Play">${sduSvg('play')}</button><button class="sd-qb no" data-sd="stop" title="Stop (Shift+F5)" aria-label="Stop">${sduSvg('stop')}</button></div>`
        + '<div class="sd-name"></div><div class="sd-heads"></div>'
        + `<button class="sd-pubb" data-sd="pub" title="Put this map in the game">${sduSvg('pub')}Publish</button>`
        + `<button class="sd-exb" data-sd="exit" title="Back to Create, on the website">${sduSvg('exit')}Exit</button>`;
    }
    t.querySelectorAll('.sd-tab').forEach(b => b.classList.toggle('on', b.dataset.k === this.tab));
    const name = t.querySelector('.sd-name'), nh = `<b>${escapeHtml(Studio.meta.name)}</b><span class="sd-tc">Team Create</span>${Studio.live ? '<span class="sd-tc live">In the game</span>' : ''}`;
    if (name._h !== nh) { name._h = nh; name.innerHTML = nh; }
    const others = [...Studio.who.values()];
    redraw(t.querySelector('.sd-heads'), others.slice(0, 6).map(w => `<button class="sd-head" data-key="${w.id}" data-sd="who" data-id="${w.id}" style="--wc:${w.c}" title="${escapeHtml(w.name)}: go to their camera"><img src="${UI.headshot({ colors: w.colors })}" alt=""></button>`).join('')
      + `${others.length > 6 ? `<span class="sd-more2" data-key="more">+${others.length - 6}</span>` : ''}<span class="sd-head me" data-key="me" style="--wc:${Studio.me}" title="You"><img src="${UI.headshot(G.player)}" alt=""></span>`);
  },
  /** the tab's ribbon (Roblox Studio's groups) */
  renderRibbon() {
    const r = this.el && this.el.querySelector('.sd-rib');
    if (!r || !Studio.on) return;
    const B = (k, label, icon, title, cls) => `<button class="sd-b${cls ? ' ' + cls : ''}" data-sd="${k}" title="${escapeHtml(title || label)}">${sduSvg(icon)}<span>${label}</span></button>`;
    // (small, three to a column, as Roblox Studio's Clipboard)
    const S = (k, label, icon, title, cls) => `<button class="sd-s${cls ? ' ' + cls : ''}" data-sd="${k}" title="${escapeHtml(title || label)}">${sduSvg(icon)}<span>${label}</span></button>`;
    const sel = (f, list, cur, txt) => `<select class="sd-sel" data-f="${f}">${list.map(s => `<option value="${s}"${s === cur ? ' selected' : ''}>${txt(s)}</option>`).join('')}</select>`;
    const G2 = (label, body, cls) => `<div class="sd-g${cls ? ' ' + cls : ''}"><div class="sd-gb">${body}</div><div class="sd-gl">${label}</div></div>`;
    const tools = G2('Tools', B('t-select', 'Select', 'select', 'Select (1)') + B('t-move', 'Move', 'move', 'Move (2)') + B('t-scale', 'Scale', 'scale', 'Scale (3)')
      + B('t-rotate', 'Rotate', 'rotate', 'Rotate (4): by the Rotate snap\'s steps, any angle with it off'));
    const lock = this.selLocked();
    this.ribSel = [lock, this.selAnchored(), this.selOri()].join();
    // (Play, Stop, and whose game the panels are on while it's being tested, as Roblox Studio's Client / Server: their ask, 2026-12-23)
    const srv = SdLive.on && SdLive.side === 'server', playT = 'Play (F5): walk the map as a player, in the 3D view; the panels stay, on the game that\'s running', stopT = 'Stop (Shift+F5): back to editing, everything as it was';
    const side = [srv ? 'Server' : 'Client', srv ? 'sss' : 'screen', 'In a test, whose game the Explorer, Properties and the Command Bar are on: the player\'s (Client), or the server\'s (Server: the camera flies then). Click for the other', srv ? 'on' : ''];
    let h = '';
    if (this.tab === 'home') {
      h = G2('Clipboard', B('paste', 'Paste', 'paste', 'Paste (Ctrl+V)') + `<div class="sd-col">${S('copy', 'Copy', 'copy', 'Copy (Ctrl+C)')}${S('cut', 'Cut', 'cut', 'Cut (Ctrl+X)')}${S('dup', 'Duplicate', 'dup', 'Duplicate (Ctrl+D)')}</div>`)
        + tools
        + G2('Insert', B('m-part', 'Part', 'part', 'Insert a part: Block, Sphere, Cylinder, Wedge, Corner Wedge, or a ready-made one, or a start', 'dd')
          + B('m-ui', 'UI', 'screen', 'Insert a ScreenGui or a GUI object: into what\'s selected, else a new ScreenGui in the StarterGui (on every player\'s screen)', 'dd')
          + B('m-rig', 'Rig', 'rig', 'Rig Builder: a DPS Rig (its damage a second over its head) or a Rig, to shoot at', 'dd')
          + B('m-script', 'Script', 'script', 'A new Script, LocalScript or ModuleScript: into what\'s selected, else where Roblox Studio puts one', 'dd')
          + `<div class="sd-col">${S('m-obj', 'Object', 'plus', 'Insert Object: every class there is, into what\'s selected')}${S('v-toolbox', 'Toolbox', 'tbox', 'The Toolbox (View)')}</div>`)
        + G2('Edit', B('m-mat', 'Material', 'mat', 'Material of what\'s selected', 'dd') + B('m-color', 'Color', 'color', 'Color of what\'s selected', 'dd')
          + `<div class="sd-col">${S('lock', lock ? 'Unlock' : 'Lock', 'lock', 'Locked: not selected by clicking it in the 3D view (the Explorer still can)', lock ? 'on' : '')}${S('del', 'Delete', 'del', 'Delete (Del)')}${S('focus', 'Look at', 'eye', 'Look at it (F)')}</div>`)
        + G2('Test', B('test', 'Play', 'play', playT, 'go') + `<div class="sd-col">${S('stop', 'Stop', 'stop', stopT, 'no')}${S('side', ...side)}</div>`)
        + G2('Group', `<div class="sd-col">${S('group', 'Group', 'model', 'Group as a Model (Ctrl+G): moves, scales and turns as one; a click on one of its parts selects it (Alt+click: the part)')}${S('folder', 'Folder', 'folder', 'Group as a Folder (Ctrl+Alt+G): only keeps them together in the Explorer')}${S('ungroup', 'Ungroup', 'ungroup', 'Ungroup (Ctrl+U): what was in it left where it was')}</div>`)
        + G2('Settings', B('mapset', 'Map', 'map', 'The map\'s own settings: its name, its sky\'s colours, its ground (Properties)') + B('mlight', 'Lighting', 'sun', 'Lighting: the sun, the ambient, the fog, the time of day (Properties)'));
    } else if (this.tab === 'model') {
      h = tools
        + G2('Snap to Grid', `<div class="sd-set">${this.snapBox('turn', 'Rotate turns this far a step. Untick it: any angle')}`
          + this.snapBox('snap', 'Move and Scale go this far a step. Untick it: any distance')
          + `<button class="sd-tg sd-loc" data-sd="local" title="The handles along the part's own sides, or the world's (Ctrl+L)">Local</button>`
          + `<button class="sd-tg sd-aa${Studio.autoAlign ? ' on' : ''}" data-sd="align" title="On: a part you drag in the 3D view rests on what's under the pointer (its face against it), as Roblox Studio's. Off: it slides along at its own height">${sduSvg('align')}Auto Align</button></div>`)
        + G2('Parts', B('m-part', 'Part', 'part', 'Insert a part', 'dd') + B('m-mat', 'Material', 'mat', '', 'dd') + B('m-color', 'Color', 'color', '', 'dd')
          + `<div class="sd-col">${S('lock', lock ? 'Unlock' : 'Lock', 'lock', 'Locked: not selected by clicking it in the 3D view', lock ? 'on' : '')}${S('dup', 'Duplicate', 'dup', 'Duplicate (Ctrl+D)')}${S('del', 'Delete', 'del', 'Delete (Del)')}</div>`)
        + G2('Turn', `<div class="sd-col">${S('turnY', 'Round', 'turnY', 'A quarter turn round (Ctrl+R)')}${S('tipX', 'Tip', 'tipX', 'Tipped over a quarter (Ctrl+T)')}${S('upright', 'Upright', 'upright', 'Orientation 0, 0, 0')}</div>`)
        + G2('Physics', B('anchor', this.selAnchored() === false ? 'Anchor' : 'Unanchor', 'anchor', 'Anchored: it stays where it is. Unanchored: it falls, lands, and players push it (in the game)', this.selAnchored() === false ? 'on' : '')
          + B('ori', 'Orientation', 'orient', 'Show Orientation: the blue F on its Front, the green cone its Up', this.selOri() ? 'on' : ''))
        + G2('Welds', B('weld', 'Weld', 'weldc', 'Weld parts together with WeldConstraints: the two selected, or each of those selected that touch another. One selected: click the other. None: click the two')
          + `<div class="sd-col">${S('showw', 'Show Welds', 'eye', 'A line for every weld, between its two parts (one that\'s selected, or its part, always shows)', Studio.showWelds ? 'on' : '')}</div>`)
        + G2('Group', `<div class="sd-col">${S('group', 'Group', 'model', 'Group as a Model (Ctrl+G)')}${S('folder', 'Folder', 'folder', 'Group as a Folder (Ctrl+Alt+G)')}${S('ungroup', 'Ungroup', 'ungroup', 'Ungroup (Ctrl+U)')}</div>`)
        + G2('Camera', `<div class="sd-set one"><label class="sd-snap">Fly speed${sel('speed', [0.5, 1, 2, 4], Studio.speed, s => s + '×')}</label>${S('focus', 'Look at it', 'eye', 'The camera to what\'s selected (F)')}</div>`);
    } else if (this.tab === 'test') {
      h = G2('Test', B('test', 'Play', 'play', playT, 'go') + B('stop', 'Stop', 'stop', stopT, 'no') + B('side', ...side))
        + G2('Publish', B('pub', 'Publish', 'pub', 'Put this map in the game', 'ok') + B('hist', 'History', 'hist', 'Who changed and published this map'))
        + G2('Export', B('export', 'To game', 'export', 'Save it into your Web Rivals folder as game\\maps\\<id>.json: the game\'s own map from then on (Publish.bat sends it online)')
          + B('exportdl', 'Download', 'export', 'Download the map file, to put in game\\maps yourself')
          + (Studio.base ? B('rorig', 'Original', 'reset', 'Restore Original: back to the game\'s own map this was made from') : ''))
        + G2('Exit', B('exit', 'Exit', 'exit', 'Back to Create, on the website', 'no'));
    } else {
      h = G2('Show', SDU_PANELS.map(([id, n, ic]) => B('v-' + id, n, ic, (SdDock.isOpen(id) ? 'Shut ' : 'Open ') + n, SdDock.isOpen(id) ? 'on' : '')).join('')
          + B('v-cmd', 'Command Bar', 'cmd', (SdCmd.S && SdCmd.S.open ? 'Shut' : 'Open') + ' the Command Bar: Lua run on the map as you edit it (Ctrl+9 goes to it)', SdCmd.S && SdCmd.S.open ? 'on' : ''))
        + G2('3D View', B('screenui', 'Screen UI', 'screen', 'The StarterGui\'s ScreenGuis over the 3D view while you edit, to see and to drag (Test always has them)', SdObj.showUi ? 'on' : ''))
        + G2('Layout', B('layout', 'Reset', 'reset', 'Every panel back where it started (Roblox Studio\'s)') + B('nopanels', this.panelsHidden ? 'Show all' : 'Hide all', 'panels', 'Every panel out of the way, for room (and back)', this.panelsHidden ? 'on' : ''));
    }
    // (its groups slide in for a new tab; drawn again for the same one (a View button, a snap), they're just there)
    r.classList.toggle('calm', this.ribTab === this.tab);
    this.ribTab = this.tab;
    r.innerHTML = h;
    this.renderTools();
  },
  /** a Snap to Grid box (SD_SNAPBOX): its tick (on or off), the step typed in it, its unit, the ▼'s list (as Roblox Studio's) */
  snapBox(f, title) {
    const b = SD_SNAPBOX[f], on = Studio[b.on] > 0, v = Math.round(Studio[b.v] * b.k * 1000) / 1000;
    return `<div class="sd-snap${on ? '' : ' off'}" title="${escapeHtml(title)}"><label class="sd-tick"><input type="checkbox" data-f="${f}On"${on ? ' checked' : ''}><i></i>${b.n}</label>`
      + `<span class="sd-num"><input class="sd-numv" data-f="${f}" value="${v}" inputmode="decimal" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${b.n} step">`
      + `<i class="sd-unit">${b.unit.trim()}</i><button class="sd-numdd" data-sd="m-${f}" title="The usual steps" aria-label="The usual steps"><svg viewBox="0 0 10 6"><path d="M0 0h10L5 6z"/></svg></button></span></div>`;
  },
  renderTools() {
    if (!this.el) return;
    this.el.querySelectorAll('[data-sd^="t-"]').forEach(b => b.classList.toggle('on', b.dataset.sd === 't-' + Studio.tool));
    const loc = this.el.querySelector('.sd-loc');
    if (loc) { loc.classList.toggle('on', Studio.local); loc.textContent = Studio.local ? 'Local' : 'World'; }
    // (in a test: what's the map's own waits till it's over)
    for (const b of this.el.querySelectorAll('.sd-top [data-sd], .sd-rib [data-sd]')) { const k = b.dataset.sd; b.disabled = SdLive.on ? !SdLive.can(k) : k === 'stop' || k === 'side'; }
  },
  selLocked() { const L = Studio.leaves(); return L.length > 0 && L.every(id => { const v = Studio.view.get(id); return !sdIsPart(v) || sdProps(v).l; }) && L.some(id => sdIsPart(Studio.view.get(id))); },
  /** the parts selected: all Anchored (true), all not (false), mixed or none (null) */
  selAnchored() {
    const P = Studio.leaves().map(id => Studio.view.get(id)).filter(sdIsPart);
    if (!P.length) return null;
    const a = P.filter(v => sdProps(v).a !== 0).length;
    return a === P.length ? true : a === 0 ? false : null;
  },
  /** every part selected has Show Orientation on */
  selOri() { const P = Studio.leaves().filter(id => sdIsPart(Studio.view.get(id))); return P.length > 0 && P.every(id => Studio.showOri.has(id)); },

  // ---------------------------------------------------------------- menus (Part, Material, Color, File)
  /** a menu under a button: what's in it */
  openMenu(kind, btn) {
    const r0 = (btn.closest('.sd-num') || btn).getBoundingClientRect(), fromCtx = !!btn.closest('.sd-menu.ctx');
    if (this.closeMenus() === kind && !fromCtx) return;
    const m = document.createElement('div');
    m.className = 'sd-menu';
    m.dataset.k = kind;
    const live = SdLive.on ? SdLive.menuHtml(kind) : '';          // (in a test: what goes in the game that's running)
    if (live) { m.innerHTML = live; m.dataset.l = btn.dataset.l || ''; if (kind === 'm-obj') m.classList.add('objs'); }
    else if (kind === 'm-part') {
      const groups = {};
      for (const [k, t] of Object.entries(SD_INSERT)) (groups[t.g] = groups[t.g] || []).push(`<button class="sd-mi" data-sd="ins" data-k="${k}">${sduSvg(t.ic)}${t.n}</button>`);
      m.innerHTML = Object.entries(groups).map(([g, l]) => `<div class="sd-mh">${g}</div>${l.join('')}`).join('')
        + '<div class="sd-mh">Starts</div>' + Object.entries(SD_SIDES).map(([k, s]) => `<button class="sd-mi" data-sd="ins" data-k="${k}"><i class="sd-dot" style="background:${s.c}"></i>${s.n}</button>`).join('')
        + '<div class="sd-mh">Group</div>' + Object.values(SD_GROUPS).map(g => `<button class="sd-mi" data-sd="ins" data-k="${g.ic}">${sduSvg(g.ic)}${g.n}</button>`).join('')
        + '<div class="sd-mh">Rigs</div>' + ['rigd', 'rign'].map(k => { const R = SD_RIGS[k[3]]; return `<button class="sd-mi" data-sd="ins" data-k="${k}">${sduSvg(R.ic)}${R.n}</button>`; }).join('')
        + `<div class="sd-mh">Objects <small>in what's selected</small></div><button class="sd-mi" data-sd="m-obj">${sduSvg('plus')}Insert Object…</button>`;
    } else if (kind === 'm-rig') {
      // (Roblox Studio's Rig Builder, the game's own two)
      m.innerHTML = '<div class="sd-mh">Rig Builder <small>R15</small></div>' + ['rigd', 'rign'].map(k => { const R = SD_RIGS[k[3]]; return `<button class="sd-mi" data-sd="ins" data-k="${k}" title="${k === 'rigd' ? 'Shows the damage it takes a second (DPS) and all it has taken (Total) over its head. Health: inf' : 'Grey, 100 Health: it falls down and stands again'}">${sduSvg(R.ic)}${R.n}</button>`; }).join('');
    } else if (kind === 'm-script') {
      m.innerHTML = '<div class="sd-mh">Script <small>into what\'s selected</small></div>' + INST_SCRIPTS.map(c => `<button class="sd-mi" data-sd="iui" data-k="${c}" title="${escapeHtml(INST_UI[c].tip)}">${sduSvg(INST_UI[c].ic)}${c}</button>`).join('');
    } else if (kind === 'm-ui') {
      m.innerHTML = '<div class="sd-mh">UI <small>into what\'s selected, or the StarterGui</small></div>'
        + SDU_UI.map(c => `<button class="sd-mi" data-sd="iui" data-k="${c}" title="${escapeHtml(INST_UI[c].tip)}">${sduSvg(INST_UI[c].ic)}${c}</button>`).join('')
        + '<div class="sd-mh">In a GUI object</div>' + INST_MODS.map(c => `<button class="sd-mi" data-sd="iui" data-k="${c}" title="${escapeHtml(INST_UI[c].tip)}">${sduSvg(INST_UI[c].ic)}${c}</button>`).join('');
      m.classList.add('tall');
    } else if (kind === 'm-obj') {
      // (Roblox Studio's Insert Object: what can go in the row's thing (the Explorer's +, a path in it: data-p), or in what's
      // selected; every class, by kind, with a search. A Model's or a Folder's: parts and the rest)
      const id = btn.dataset.id || '', p = btn.dataset.p || '', v = id ? Studio.view.get(id) : null;
      m.dataset.id = id; m.dataset.p = p;
      if (sdIsGroup(v) || (sdIsRig(v) && !p) || (sdIsSvc(v) && v.u === 'ws' && !p)) {
        // (a Model, a Folder, the Workspace: parts, and the objects that go in it, a Script first: their ask, 2026-12-22. A Rig, a Model too)
        const own = Inst.canHold(Inst.rootOf(v), Inst.kids(v)), it = (act, k, ic, n) => `<button class="sd-mi" data-sd="${act}" data-k="${k}" data-n="${escapeHtml(n.toLowerCase())}">${ic}${escapeHtml(n)}</button>`;
        const objs = SDU_OBJ_CATS.map(([n, t]) => { const l = own.filter(c => INST_SCHEMA[c].t === t); return l.length ? `<div class="sd-og"><div class="sd-mh">${n}</div>${l.map(c => it('iobj', c, sduSvg(INST_UI[c].ic), c)).join('')}</div>` : ''; });
        m.classList.add('objs');
        m.innerHTML = '<input class="sd-mq2" placeholder="Search objects" maxlength="30"><div class="sd-mscroll"><div class="sd-og"><div class="sd-mh">Insert in it</div>'
          + Object.values(SD_GROUPS).map(x => it('gins', x.ic, sduSvg(x.ic), x.n)).join('') + Object.entries(SD_INSERT).slice(0, 5).map(([k, t]) => it('gins', k, sduSvg(t.ic), t.n)).join('') + '</div>' + objs.slice(0, 3).join('')
          + (sdIsRig(v) ? objs.splice(-1)[0] : '') + '<div class="sd-og"><div class="sd-mh">Ready-made</div>' + Object.entries(SD_INSERT).slice(5).map(([k, t]) => it('gins', k, sduSvg(t.ic), t.n)).join('')
          + ['rigd', 'rign'].map(k => { const R = SD_RIGS[k[3]]; return it('gins', k, sduSvg(R.ic), R.n); }).join('') + Object.entries(SD_SIDES).map(([k, x]) => it('gins', k, `<i class="sd-dot" style="background:${x.c}"></i>`, x.n)).join('') + '</div>'
          + objs.slice(3).join('') + '</div>';
      } else {
        let inside = null, had = null;
        if (sdHolds(v)) { const f = p ? Inst.find(v, p.split('/')) : null; inside = f ? f.kid.c : Inst.rootOf(v); had = f ? f.kid.k : Inst.kids(v); }
        const list = inside ? Inst.canHold(inside, had) : Object.keys(INST_SCHEMA), act = inside ? 'iobj' : 'iui';
        m.classList.add('objs');
        m.innerHTML = `<input class="sd-mq2" placeholder="Search objects" maxlength="30"><div class="sd-mscroll">`
          + SDU_OBJ_CATS.map(([n, t]) => { const l = list.filter(c => INST_SCHEMA[c].t === t); return l.length ? `<div class="sd-og"><div class="sd-mh">${n}</div>${l.map(c => `<button class="sd-mi" data-sd="${act}" data-k="${c}" data-n="${c.toLowerCase()}" title="${escapeHtml(INST_UI[c].tip)}">${sduSvg(INST_UI[c].ic)}${c}</button>`).join('')}</div>` : ''; }).join('')
          + (list.length ? '' : '<div class="sd-hn">Nothing goes in that.</div>') + '</div>';
      }
    } else if (kind === 'm-img') {
      // (an Image property's ▼: the game's pictures, the ones uploaded, and Upload (their ask, 2026-12-21: "so I can upload my own textures"))
      m.classList.add('wide', 'imgs');
      m.dataset.f = btn.dataset.f;
      this.texList === undefined ? this.loadTex() : 0;
      m.innerHTML = this.imgMenuHtml(btn.dataset.cur || 'none');
    } else if (kind === 'm-mat') {
      m.classList.add('wide', 'mats');
      const cur = this.selKind();
      m.innerHTML = `<input class="sd-mq2" placeholder="Search materials" maxlength="20"><div class="sd-mscroll">${this.matGroups(cur, 'mat')}</div>`;
    } else if (kind === 'm-color') {
      m.classList.add('wide');
      m.innerHTML = '<div class="sd-mh">Color</div><div class="sd-sw">' + SD_SWATCH.map(c => `<button class="sd-swb" data-sd="col" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('') + '</div>'
        + `<label class="sd-cl">Any colour<input type="color" class="sd-ci" data-f="colorPick" value="${this.selColor()}"></label>`;
    } else if (kind === 'm-turn' || kind === 'm-snap') {
      const f = kind.slice(2), b = SD_SNAPBOX[f], cur = Studio[b.on];
      m.classList.add('snaps');
      m.innerHTML = `<div class="sd-mh">${b.n} step</div>` + b.list.map(s => `<button class="sd-mi${Math.abs(s - cur * b.k) < 1e-6 ? ' on' : ''}" data-sd="snapset" data-f="${f}" data-v="${s}">${s ? s + b.unit : 'Off'}</button>`).join('');
    } else if (kind === 'm-file') {
      m.innerHTML = `<button class="sd-mi" data-sd="pub">${sduSvg('pub')}Publish to the game…</button><button class="sd-mi" data-sd="hist">${sduSvg('hist')}Map history</button>`
        + (Studio.base ? `<button class="sd-mi" data-sd="rorig">${sduSvg('reset')}Restore Original…</button>` : '')
        + `<button class="sd-mi" data-sd="export">${sduSvg('export')}Export to the game folder</button><button class="sd-mi" data-sd="exportdl">${sduSvg('export')}Download the map file</button>`
        + `<button class="sd-mi" data-sd="mapset">${sduSvg('map')}Map settings</button><button class="sd-mi" data-sd="mlight">${sduSvg('sun')}Lighting</button><button class="sd-mi" data-sd="layout">${sduSvg('reset')}Reset the layout</button>`
        + `<button class="sd-mi no" data-sd="exit">${sduSvg('exit')}Exit to Create</button>`;
    }
    this.el.appendChild(m);
    const r = r0, z = UI.scale || 1;
    if (fromCtx) {
      // (from the right-click menu's own Insert Object: beside it, kept on the screen)
      m.style.left = Math.max(4, Math.min(r.right / z + 2, innerWidth / z - m.offsetWidth - 8)) + 'px';
      m.style.maxHeight = (innerHeight / z - 16) + 'px';
      m.style.top = Math.max(8, Math.min(r.top / z, innerHeight / z - m.offsetHeight - 8)) + 'px';
    } else {
      m.style.left = Math.max(4, Math.min(r.left / z, innerWidth / z - m.offsetWidth - 8)) + 'px';
      // (under the button; over it when it's cut off there and there's more room above (Properties' Material, low on the screen))
      const below = innerHeight / z - r.bottom / z - 10, above = r.top / z - 10, h = m.offsetHeight, up = h > below && above > below;
      m.style.maxHeight = (up ? above : below) + 'px';
      m.style.top = (up ? r.top / z - 2 - Math.min(h, above) : r.bottom / z + 2) + 'px';
    }
    this.menu = m;
    this.fillMatPics(m);
    const q = m.querySelector('.sd-mq2');
    if (q && Input.scheme !== 'touch') q.focus({ preventScroll: true });
  },
  closeMenus() {
    const m = this.menu;
    if (!m) return null;
    this.menu = null;
    m.remove();
    return m.dataset.k;
  },
  selColor() {
    for (const id of Studio.leaves()) { const v = Studio.view.get(id); if (sdIsPart(v)) return v[6]; }
    return '#a3a2a5';
  },
  selKind() {
    const ks = Studio.leaves().map(id => Studio.view.get(id)).filter(sdIsPart).map(v => v[7]);
    return ks.length && ks.every(k => k === ks[0]) ? ks[0] : null;
  },
  /** every material as a ball of it, in groups (the game's own, Roblox's, the old maps'): act k on a click */
  matGroups(cur, act) {
    const groups = [['Game', []], ['Roblox', []], ['Old maps', []]];
    for (const m of MAT_LIST) {
      const g = m.g === 'Game' ? 0 : m.g ? 2 : 1;
      groups[g][1].push(`<button class="sd-mat${cur === m.k ? ' on' : ''}" data-sd="${act}" data-k="${m.k}" data-n="${escapeHtml(m.n.toLowerCase())}" title="${escapeHtml(m.n)}">`
        + `<img alt="" data-mk="${m.k}"${this.matPics[m.k] ? ` src="${this.matPics[m.k]}"` : ''}><span>${escapeHtml(m.n)}</span></button>`);
    }
    return groups.filter(([, l]) => l.length).map(([g, l]) => `<div class="sd-mh">${g}</div><div class="sd-mats">${l.join('')}</div>`).join('');
  },
  /** the balls' pictures (World.matPic: one lit ball of each), drawn a few a frame and kept */
  fillMatPics(host) {
    const todo = [...host.querySelectorAll('img[data-mk]:not([src])')];
    if (!todo.length) return;
    const step = () => {
      for (let n = 0; n < 4 && todo.length; n++) {
        const img = todo.shift(), k = img.dataset.mk, d = MAT_BY[k];
        if (!this.matPics[k] && d) this.matPics[k] = World.matPic(k, d.c);
        if (this.matPics[k]) for (const o of this.el.querySelectorAll(`img[data-mk="${k}"]:not([src])`)) o.src = this.matPics[k];
      }
      if (todo.length && this.el.contains(host)) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  filterMats(inp) {
    const q = inp.value.trim().toLowerCase(), box = inp.parentElement;
    box.querySelectorAll('.sd-mat, .sd-mi[data-n]').forEach(b => { b.style.display = !q || b.dataset.n.includes(q) ? '' : 'none'; });
    // (Insert Object's: a group with nothing left in it, its heading gone too)
    box.querySelectorAll('.sd-og').forEach(g => { g.style.display = [...g.querySelectorAll('.sd-mi')].some(b => b.style.display !== 'none') ? '' : 'none'; });
  },

  // ---------------------------------------------------------------- what the buttons do
  act(k, b, e) {
    if (SdLive.on && SdLive.act(k, b, e)) return;          // (in a test: the game that's running. studiolive.js)
    if (b && b.closest && b.closest('.sd-menu.ctx') && !k.startsWith('m-')) this.closeMenus();      // (the right-click menu: gone once something's picked)
    if (k.startsWith('t-')) { Studio.setTool(k.slice(2)); Sfx.play('click', 0.4); return; }
    if (k.startsWith('m-')) { this.openMenu(k, b); Sfx.play('click', 0.4); return; }
    if (k.startsWith('v-')) { this.closeMenus(); if (k === 'v-cmd') SdCmd.toggle(); else SdDock.toggle(k.slice(2)); this.renderRibbon(); Sfx.play('click', 0.4); return; }
    switch (k) {
      case 'tab': this.tab = b.dataset.k; this.renderTop(); this.renderRibbon(); break;
      case 'paste': Studio.paste(false); break;
      case 'copy': Studio.copy(); break;
      case 'cut': if (Studio.copy()) Studio.del(); break;
      case 'dup': Studio.paste(true); break;
      case 'del': Studio.del(); break;
      case 'undo': Studio.undo(); break;
      case 'redo': Studio.redo(); break;
      case 'focus': if (Studio.sel.length) Studio.focus(); else UI.toast('Select something first.'); break;
      case 'hist': this.closeMenus(); this.openHist(); return;
      case 'mapset': this.closeMenus(); Studio.select([]); SdDock.open('props'); this.out('Properties: the Workspace, the map\'s own settings.'); break;
      case 'layout': this.closeMenus(); SdDock.reset(); SdCmd.toggle(true); this.renderRibbon(); this.out('The panels are back where they started.'); break;
      case 'nopanels': this.setPanels(!this.panelsHidden); this.renderRibbon(); break;
      case 'screenui': SdObj.showUi = !SdObj.showUi; SdObj.off(); Inst.screenDirty = true; this.renderRibbon(); break;
      case 'local': Studio.setLocal(!Studio.local); break;
      case 'test': this.closeMenus(); Studio.test(); break;
      case 'stop': Studio.stopTest(); break;
      case 'pub': this.closeMenus(); this.ask(`Publish "${Studio.meta.name}"? Everyone gets it at once.${Studio.base ? ' It takes the original ' + (MapStore.built[Studio.base] || {}).name + '\'s place.' : ' Then pick which modes vote on it: Create, Maps for Each Mode, on the website.'}`, 'Publish', () => Studio.publish()); break;
      case 'unpub': this.ask('Take this map back out of the game?' + (Studio.base ? ' The original comes back.' : ''), 'Take it out', () => Net.send({ t: 'sd_unpub', id: Studio.id }), true); break;
      case 'exit': this.closeMenus(); if (StudioPage.on) StudioPage.exit(); else Studio.leave(); break;
      case 'ins': this.closeMenus(); Studio.insert(b.dataset.k); break;
      case 'gins': { const m = b.closest('.sd-menu'), id = m && m.dataset.id; this.closeMenus(); Studio.insert(b.dataset.k, id); break; }
      case 'iobj': {
        // (from the Explorer's +: into that part, that GUI object, the StarterGui (data-p: where in it); else into what's selected)
        const m = b.closest('.sd-menu'), id = m && m.dataset.id;
        this.closeMenus();
        Studio.insertObj(b.dataset.k, id ? { id, path: m.dataset.p ? m.dataset.p.split('/') : [] } : null);
        break;
      }
      case 'iui': this.closeMenus(); Studio.insertUi(b.dataset.k); break;
      case 'wsrow': if (this.mqEat) { this.mqEat = false; return; } Studio.select([]); return;
      case 'tclook': Studio.tcamLook(b.dataset.id); return;
      case 'tcset': Studio.tcamSet(b.dataset.id); return;
      case 'qsel': { const k2 = b.dataset.k; for (const [i, v] of Studio.view) if (sdIsPart(v) && sdProps(v).cn === 'QueueScreen' && sdProps(v).qi === k2) { Studio.select([i]); StudioUI.openTo && StudioUI.openTo(i); return; } UI.toast('No QueueScreen is "' + k2 + '".'); return; }
      case 'fold': { const k2 = b.dataset.k, S = b.dataset.gr ? this.opened : this.shut; if (S.has(k2)) S.delete(k2); else S.add(k2); this.renderExplorer(); return; }
      case 'orow': case 'row':
        if (this.mqEat) { this.mqEat = false; return; }
        if (e.target.closest('.sd-tw, .sd-add') || this.renaming) return;
        this.pickRow(b, e.ctrlKey || e.metaKey || Studio.tMulti, e.shiftKey);
        break;
      case 'align': Studio.setAlign(!Studio.autoAlign); break;
      case 'anchor': {
        const a = this.selAnchored();
        if (a === null && !Studio.leaves().some(id => sdIsPart(Studio.view.get(id)))) { UI.toast('Select some parts first.'); return; }
        this.closeMenus();
        Studio.edit(v => (sdIsPart(v) ? sdWithProps(v, { a: a === false ? null : 0 }) : v), true);
        this.out(a === false ? `Anchored ${Studio.leaves().length}: they stay where they are.` : `Unanchored ${Studio.leaves().length}: in the game they fall and land, and players push them.`);
        this.renderRibbon();
        break;
      }
      case 'ori': this.closeMenus(); Studio.toggleOri(Studio.leaves()); this.renderRibbon(); break;
      case 'pinto': {
        // (Paste Into, Roblox Studio's: into what's selected: the objects in each part of them, the parts in the Model or Folder)
        this.closeMenus();
        const ob = Studio.objNow(), one = Studio.sel.length === 1 ? Studio.sel[0] : null;
        Studio.paste(false, ob ? { id: Studio.obj.id, path: Studio.obj.path } : one ? (sdHasItems(Studio.view.get(one)) ? one : { id: one, path: [] }) : null);
        break;
      }
      case 'rename': this.closeMenus(); this.rename(); return;
      case 'script': { this.closeMenus(); const o = Studio.objNow(); if (o && INST_SCRIPTS.includes(o.kid.c)) SdCode.open(Studio.obj.id, Studio.obj.path); break; }
      case 'oline': { const L = this.outLines[+b.dataset.i]; if (L && L.at) SdCode.openAt(L.at); return; }          // (an error in Output: to its line)
      case 'weld': this.closeMenus(); Studio.weld(); break;
      case 'fit3d': Studio.fit3d(); break;
      case 'showw': Studio.showWelds = !Studio.showWelds; Studio.ovDirty = true; this.renderRibbon(); break;
      case 'ref': this.askRef(b.dataset.f); break;
      case 'refx': this.setRef(b.dataset.f, null); break;
      case 'refgo': Studio.selectAt(b.dataset.id); break;
      case 'pprim': { const id = Studio.sel[0], m = Studio.modelOf(id); if (m) Studio.setPrimary(m, Studio.primaryOf(m) === id ? null : id); break; }      // (the right-click menu's)
      case 'selkids': this.closeMenus(); Studio.selectChildren(); break;
      case 'rorig': this.closeMenus(); Studio.restoreOrig(); break;
      case 'export': this.closeMenus(); Studio.exportMap(false); break;
      case 'exportdl': this.closeMenus(); Studio.exportMap(true); break;
      case 'uexp': { const k2 = b.dataset.k; if (this.uexp.has(k2)) this.uexp.delete(k2); else this.uexp.add(k2); this.renderProps(true); break; }
      case 'img': { const m = b.closest('.sd-menu'), f = m && m.dataset.f; this.closeMenus(); if (f) this.setImg(f, b.dataset.v); break; }
      case 'imgup': { const inp = b.parentElement.querySelector('.sd-upf'); if (inp) inp.click(); return; }
      case 'texdel': { e.stopPropagation(); this.delTex(b.dataset.v); return; }
      case 'attradd': this.addAttr(b); break;
      case 'attrdel': { const n = b.dataset.n; if (!Studio.objNow() && !Studio.svcNow()) { this.editMarks(m => { delete m.attrs[n]; return m; }); break; } Studio.editObj(k => { const a = Object.assign({}, k.attrs || {}); delete a[n]; k.attrs = a; return k; }); this.renderProps(true); break; }
      case 'group': Studio.group('m'); break;
      case 'folder': Studio.group('f'); break;
      case 'ungroup': Studio.ungroup(); break;
      case 'restore': this.restore(+b.dataset.i); return;
      case 'mlight': { this.closeMenus(); const L = Studio.svc('light'); if (L) Studio.select([L[0]]); SdDock.open('props'); this.renderProps(true); break; }
      case 'snapset': this.closeMenus(); Studio.setSnap(b.dataset.f, +b.dataset.v); this.renderRibbon(); this.status(); break;
      case 'mat': this.closeMenus(); this.setMat(b.dataset.k); break;
      case 'tmat': this.setMat(b.dataset.k); break;
      case 'col': this.closeMenus(); this.setColor(b.dataset.c); break;
      case 'who': Studio.goTo(+b.dataset.id); break;
      case 'cat': { const c = b.dataset.k; if (this.cats.has(c)) this.cats.delete(c); else this.cats.add(c); this.renderProps(true); break; }
      case 'side': Studio.edit(v => (sdIsPart(v) ? v : Object.assign(v, { sp: b.dataset.k }))); break;
      case 'lock': {
        if (!Studio.leaves().some(id => sdIsPart(Studio.view.get(id)))) { UI.toast('Select some parts first.'); return; }
        const on = !this.selLocked();
        Studio.edit(v => (sdIsPart(v) ? sdWithProps(v, { l: on ? 1 : null }) : v), true);
        this.out(on ? `Locked ${Studio.sel.length}: clicking them in the 3D view won't select them now (the Explorer still can).` : `Unlocked ${Studio.sel.length}.`);
        this.renderRibbon();
        break;
      }
      case 'oclear': this.outLines = []; this.renderOutput(); break;
      // (Properties' quick turns: Ctrl+R, Ctrl+T, and upright again; for a touch screen too)
      case 'turnY': Studio.turnSel(1); return;
      case 'tipX': Studio.turnSel(0); return;
      case 'upright': Studio.edit(v => (sdIsPart(v) ? sdWithOri(v, [0, 0, 0]) : v)); break;
    }
    if (k !== 'row' && k !== 'who' && k !== 'orow' && k !== 'uexp') Sfx.play('click', 0.4);
  },
  /** a material on what's selected. Glass, Neon and the Ceiling light kept as they look: their Transparency said
      outright (the old maps' glass was see-through by itself, their lights walked through: world.js partTr, partSolid),
      and whether a part collides is its own (Roblox's: a material doesn't change it) */
  setMat(k) {
    if (!Studio.leaves().some(id => sdIsPart(Studio.view.get(id)))) { UI.toast('Select some parts first.'); return; }
    Studio.edit(v => {
      if (!sdIsPart(v)) return v;
      const t = sdProps(v).t;
      v[7] = k;
      return k === 'glass' || k === 'neon' || k === 'ceilLight' ? sdWithProps(v, { t: typeof t === 'number' ? t : 0 }) : v;
    }, true);
    this.out(`Material: ${MAT_BY[k] ? MAT_BY[k].n : k}.`);
  },
  setColor(c) {
    if (!Studio.leaves().some(id => sdIsPart(Studio.view.get(id)))) { UI.toast('Select some parts first.'); return; }
    const col = '#' + new THREE.Color(c).getHexString();
    Studio.edit(v => { if (sdIsPart(v)) v[6] = col; return v; }, true);
  },
  sliding: null,          // the slider being dragged: Properties isn't drawn again under it till it's let go of
  /** a slider moved: what it's for goes with it, as often as the map can be drawn again; let go of (end): all of it one Undo */
  slide(t, end) {
    const n = t.parentElement && t.parentElement.querySelector('.sd-n'), now = performance.now();
    if (n) n.value = sduNum(+t.value);
    t.classList.remove('mix');
    this.sliding = t;
    if (!end && now - (this.slideAt || 0) < Math.min(400, Math.max(40, 2 * (this.slideLag || 0)))) { if (!this.slideT) this.slideT = setTimeout(() => { this.slideT = 0; if (this.sliding) this.slide(this.sliding); }, 45); return; }
    clearTimeout(this.slideT); this.slideT = 0; this.slideAt = now;
    if (this.slidV !== t.value) { Studio.oneStep(true); this.slidV = t.value; this.change(t); requestAnimationFrame(() => requestAnimationFrame(() => { this.slideLag = performance.now() - now - 17; })); }
    if (!end) return;
    this.sliding = null; this.slidV = null;
    Studio.oneStep(false);
    this.renderProps(true);
  },
  /** a value typed or picked in a panel */
  change(t) {
    const f = t.dataset.f;
    if (!f) return;
    if (SdLive.on && SdLive.change(t)) return;
    const num = () => { const n = parseFloat(t.value); return Number.isFinite(n) ? n : null; };
    if (f && f.startsWith('mk:')) { this.changeMarks(f.slice(3), t, num); return; }
    if (f === 'snap' || f === 'turn') {          // (a number, its unit after it or not; 0 or Off: off; anything else: as it was)
      const s = t.value.trim().replace(',', '.'), n = /^off$/i.test(s) ? 0 : parseFloat(s);
      if (Number.isFinite(n)) Studio.setSnap(f, n);
      this.renderRibbon(); this.status(); return;
    }
    if (f === 'vec') { this.changeVec(t); return; }
    if (f === 'snapOn' || f === 'turnOn') { Studio.setSnap(f.slice(0, -2), null, t.checked); this.renderRibbon(); this.status(); return; }
    if (f === 'speed') { Studio.speed = +t.value; return; }
    if (f === 'colorPick') { this.setColor(t.value); return; }
    if (f === 'mname') { const n = t.value.trim(); if (n) { Studio.putMeta({ name: n.slice(0, 24) }); this.renderTop(); } return; }
    if (f.startsWith('lt:')) {        // (the map's Lighting: SD_THEME)
      const k = f.slice(3), F = SD_THEME[k];
      if (!F) return;
      let v;
      if (F.k === 'col') v = t.value.toLowerCase();
      else if (F.k === 'bool') v = t.checked;
      else { const n = num(); if (n === null) { this.renderProps(true); return; } v = Math.round(clamp(F.k === 'studs' ? n / SD_STUD : n, F.lo, F.hi) * 1000) / 1000; }
      Studio.putMeta({ theme: { [k]: v } });
      return;
    }
    if (t.classList.contains('sd-upf')) { const file = t.files && t.files[0], m = t.closest('.sd-menu'), fk = m && m.dataset.f; t.value = ''; this.closeMenus(); this.uploadTex(file, fk); return; }
    // (a QueuePad's, a QueueScreen's: queuePadProps, queueScreenProps)
    if (f === 'qm' || f === 'qt' || f === 'qs') {
      const x = f === 'qt' ? +t.value | 0 : t.value;
      Studio.edit(v => {
        if (!sdIsPart(v) || sdProps(v).cn !== 'QueuePad') return v;
        const p = { [f]: x === '' ? null : x };
        if (f === 'qm') { const st = stationOf(x); if (st && (sdProps(v).qt | 0) >= st.teams.length) p.qt = null; }      // (a side the mode hasn't: Team A)
        return sdWithProps(v, p);
      });
      this.renderProps(true);
      return;
    }
    if (f === 'qi') {
      const id = Studio.sel.find(i => sdIsPart(Studio.view.get(i))), n = t.value.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
      if (!n || !Studio.renameScreen(id, n)) { if (n) UI.toast(`Another QueueScreen is "${n}" already.`); }
      this.renderProps(true);
      return;
    }
    if (f === 'tfov') { const n = num(); if (n === null) { this.renderProps(true); return; } const x = Math.round(clamp(n, 1, 120)); Studio.edit(v => (isCam(v) ? sdWithProps(v, { fov: x }) : v)); this.renderProps(true); return; }
    if (f === 'qf' || f === 'qb' || f === 'qc' || f === 'qa' || f === 'qat' || f === 'qg') {
      const p = f === 'qat' ? { qa: t.checked ? null : '#3d8bff' } : f === 'qg' ? { qg: t.checked ? null : 0 } : { [f]: f === 'qf' ? t.value : t.value.toLowerCase() };
      Studio.edit(v => (sdIsPart(v) && sdProps(v).cn === 'QueueScreen' ? sdWithProps(v, p) : v));
      this.renderProps(true);
      return;
    }
    if (f === 'anch') { Studio.edit(v => (sdIsPart(v) ? sdWithProps(v, { a: t.checked ? null : 0 }) : v)); this.renderRibbon(); return; }
    if (f.startsWith('rg:')) { this.changeRig(f.slice(3), t, num); return; }
    if (f.startsWith('o:')) {         // (an object's, or a service's: instances.js INST_SCHEMA; a length typed in studs)
      const ob = Studio.objNow() || Studio.svcNow();
      if (!ob) return;
      // (Lighting's TimeOfDay: its ClockTime as a clock, "14:30:00")
      if (f === 'o:tod') {
        const m = /^\s*(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?\s*$/.exec(t.value);
        if (m && +m[1] <= 24) Studio.editObj(k => { k.ti = clamp(+m[1] + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600, 0, 24); return k; });
        this.renderProps(true);
        return;
      }
      const parts = f.split(':'), key = parts[1], ix = parts[2], c = ob.kid.c, full = instFull(ob.kid);
      if (key === 'n') { const n = t.value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 64); Studio.editObj(k => { if (n) k.n = n; else delete k.n; return k; }); this.renderExplorer(); return; }
      const P = INST_SCHEMA[c].p.find(p => p[0] === key);
      if (!P) return;
      const [, ty, op] = P, m = (INST_LEN[c] || []).includes(key) ? SD_STUD : 1;
      // (numbers out of what was typed: "{0.5, 0},{0, 50}", "0, 8", "1 2 3")
      const nums = s => (String(s).match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) || []).map(Number);
      let val;
      if (ty === 'bool') val = t.checked;
      else if ((ty === 'v2' || ty === 'v3') && ix === undefined) {
        // ("1, 2, 3" typed in one box: a "—" or nothing where one stays as it was)
        // (one number: both of a Vector2, 0.5 in an AnchorPoint: 0.5, 0.5)
        const L = ty === 'v2' ? 2 : 3;
        let bits = t.value.split(/[,;]/);
        if (bits.length === 1) bits = t.value.trim().split(/\s+/);
        if (bits.length === 1 && (ty === 'v2' || (c === 'Part' && key === 'sz'))) bits = Array(L).fill(bits[0]);
        if (bits.length !== L) { this.renderProps(true); return; }
        val = full[key].slice();
        bits.forEach((b, i) => { const n = parseFloat(b); if (Number.isFinite(n)) val[i] = n / m; });
      } else if (ty === 'num' || ty === 'v2' || ty === 'v3' || ((ty === 'u2' || ty === 'ud') && ix !== undefined)) {
        const n = num();
        if (n === null) { this.renderProps(true); return; }
        if (ty === 'num') val = n / m; else { val = full[key].slice(); val[+ix] = n / m; }
      } else if (ty === 'u2' || ty === 'ud') {
        // (their ask, 2026-12-22: "the number <= 1 it usually means scale number like if only type in 0.5 then it'll become
        // 0.5, 0, 0.5, 0 ... if numbers bigger than one then it means Offset like if type in only 100 then it'll become 0, 100,
        // 0, 100". Two numbers: X and Y, each by the same rule (1, 40: as wide as it's in, 40 pixels high))
        const a = nums(t.value), L = ty === 'u2' ? 4 : 2, one = n => (Math.abs(n) <= 1 ? [n, 0] : [0, n]);
        if (a.length === L) val = a;
        else if (a.length === 1) val = ty === 'u2' ? one(a[0]).concat(one(a[0])) : one(a[0]);
        else if (ty === 'u2' && a.length === 2) val = one(a[0]).concat(one(a[1]));
        else { this.renderProps(true); return; }
      } else if (ty === 'tags') val = t.value.split(',').map(x => x.trim()).filter(Boolean);
      else if (ty === 'cseq' || ty === 'nseq') {
        // (a sequence typed as "time value, time value": "0 #ffffff, 1 #3d8bff", "0 0, 1 1")
        val = t.value.split(',').map(x => x.trim().split(/\s+/)).filter(x => x.length === 2).map(([a, b]) => [parseFloat(a), ty === 'cseq' ? ('#' + b.replace(/^#/, '')).toLowerCase() : parseFloat(b)]);
        if (ty === 'cseq') val = val.map(([a, b]) => [a, /^#[0-9a-f]{3}$/.test(b) ? '#' + b.slice(1).split('').map(x => x + x).join('') : b]);
      } else if (ty === 'attrs') {
        const an = ix, cur = (full.attrs || {})[an];
        if (cur === undefined) return;
        const x = this.attrTyped(cur, t, num);
        if (x === undefined) { this.renderProps(true); return; }
        val = Object.assign({}, full.attrs, { [an]: x });
      } else val = t.value;
      Studio.editObj(k => { k[key] = instVal(val, ty, op, full[key]); return k; });
      this.renderProps(true);
      return;
    }
    if (f === 'wsgv') { const n = num(), W = Studio.svc('ws'); if (n === null || !W) { this.renderProps(true); return; } Studio.put([[W[0], INST_K.svc(Object.assign({}, W[1], { gv: n }), true)]]); this.renderProps(true); return; }
    if (f === 'gname') { const n = t.value.replace(/\s+/g, ' ').trim().slice(0, 32); if (n) Studio.renameGroup(n); else this.renderProps(true); return; }
    if (f === 'gsc') { const n = num(); if (n === null || !(n > 0)) { this.renderProps(true); return; } Studio.scaleGroup(Studio.sel[0], clamp(n, 0.01, 100)); return; }
    { const g = /^go([xyz])$/.exec(f); if (g) { const n = num(), gm = Studio.view.get(Studio.sel[0]); if (n === null || !gm) { this.renderProps(true); return; } const o = this.groupOriNow(Studio.sel[0]); o['xyz'.indexOf(g[1])] = n; Studio.orientGroup(Studio.sel[0], o); return; } }
    { const g = /^gp([xyz])$/.exec(f); if (g) { const n = num(); if (n === null) { this.renderProps(true); return; } Studio.moveGroup(Studio.sel[0], 'xyz'.indexOf(g[1]), n / SD_STUD); return; } }
    if (f === 'name') { const n = t.value.trim().slice(0, 32); Studio.edit(v => (sdIsPart(v) ? sdWithName(v, n) : v)); return; }
    if (f === 'collide') { Studio.edit(v => { if (sdIsPart(v)) v[8] = t.checked; return v; }); return; }
    if (f === 'shadow') { Studio.edit(v => (sdIsPart(v) ? sdWithProps(v, { cs: t.checked ? null : 0 }) : v)); return; }
    if (f === 'locked') { Studio.edit(v => (sdIsPart(v) ? sdWithProps(v, { l: t.checked ? 1 : null }) : v)); this.renderRibbon(); return; }
    if (f === 'tr' || f === 'refl') {
      const n = num();
      if (n === null) { this.renderProps(true); return; }
      const x = Math.round(clamp(n, 0, 1) * 1000) / 1000;
      Studio.edit(v => (sdIsPart(v) ? sdWithProps(v, f === 'tr' ? { t: x } : { r: x }) : v));
      return;
    }
    if (f === 'shape') { this.setShape(t.value); return; }
    if (f === 'rise') { Studio.edit(v => { if (sdIsPart(v) && v[9]) v[9] = t.value; return v; }); return; }
    if (f === 'team') { Studio.edit(v => (sdIsPart(v) ? v : Object.assign(v, { sp: t.value }))); return; }
    const m = /^(p|s|o)([xyz])$/.exec(f);
    if (m) {
      const n = num();
      if (n === null) { this.renderProps(true); return; }
      const ax = 'xyz'.indexOf(m[2]);
      const u = m[1] === 'o' ? n : n / SD_STUD;          // (Size and Position typed in studs)
      Studio.edit(v => {
        if (m[1] === 'p') { if (sdIsPart(v)) v[ax] = sdR(u); else v[m[2]] = sdR(sdIsRig(v) && ax === 1 ? u - 1.5 : u); }
        else if (m[1] === 's') { if (sdIsPart(v)) { v[3 + ax] = Math.max(0.01, sdR(u)); sdShapeSize(v, ax); } }
        else if (sdIsPart(v)) { const o = (sdOri(v) || [0, 0, 0]).slice(); o[ax] = n; return sdWithOri(v, o); }
        return v;
      });
      return;
    }
    if (f === 'yaw') { const n = num(); if (n !== null) Studio.edit(v => (sdIsPart(v) ? v : Object.assign(v, { yaw: n * Math.PI / 180 }))); }
  },
  /** a Vector3 typed as Roblox Studio's ("100, 5, 140": its fields data-fs, px,py,pz or sx,sy,sz or ox,oy,oz, or gpx..): every
      number in one edit (one Undo); "—" or nothing for one: that stays as it is (the ones selected differ there) */
  /** a Model's Orientation as Properties shows it: its PrimaryPart's, else its own */
  groupOriNow(id) { const pp = Studio.primaryOf(id), g = Studio.view.get(id); return ((pp ? sdOri(Studio.view.get(pp)) : g && g.o) || [0, 0, 0]).slice(); },
  changeVec(t) {
    const fs = (t.dataset.fs || '').split(',');
    let bits = t.value.split(/[,;]/);
    if (bits.length === 1) bits = t.value.trim().split(/\s+/);          // ("1 2 3" too)
    // (one number in Size: every side of it (their ask, 2026-12-22: "if only type in 3 it'll become 3, 3, 3 automatically when
    // player hit enter"). A Position or an Orientation isn't the same three times over: as it was)
    if (bits.length === 1 && fs[0] === 'sx') bits = [bits[0], bits[0], bits[0]];
    if (fs.length !== 3 || bits.length !== 3) { this.renderProps(true); return; }
    const n = bits.map(b => { const x = parseFloat(b.trim()); return Number.isFinite(x) ? x : null; });
    if (n.every(x => x === null)) { this.renderProps(true); return; }
    if (/^go/.test(fs[0])) { const o = this.groupOriNow(Studio.sel[0]); n.forEach((x, ax) => { if (x !== null) o[ax] = x; }); Studio.orientGroup(Studio.sel[0], o); return; }
    const g = /^gp/.test(fs[0]);
    if (g) { n.forEach((x, ax) => { if (x !== null) Studio.moveGroup(Studio.sel[0], ax, x / SD_STUD); }); return; }
    const k = fs[0][0];
    Studio.edit(v => {
      if (k === 'o') { if (!sdIsPart(v)) return v; const o = (sdOri(v) || [0, 0, 0]).slice(); n.forEach((x, ax) => { if (x !== null) o[ax] = x; }); return sdWithOri(v, o); }
      n.forEach((x, ax) => {
        if (x === null) return;
        const u = sdR(x / SD_STUD);
        if (k === 'p') { if (sdIsPart(v)) v[ax] = u; else v['xyz'[ax]] = sdIsRig(v) && ax === 1 ? sdR(u - 1.5) : u; }
        else if (k === 's' && sdIsPart(v)) { v[3 + ax] = Math.max(0.01, u); sdShapeSize(v, ax); }
      });
      return v;
    });
    this.renderProps(true);
  },
  /** Properties' Shape (Roblox's): a Ball's sizes made one (its smallest), a Cylinder's two across it; a Wedge is the old ramp */
  setShape(s) {
    Studio.edit(v => {
      if (!sdIsPart(v)) return v;
      let n = sdWithProps(v, { s: s === 'ball' || s === 'cyl' || s === 'cw' ? s : null });
      n[9] = s === 'wedge' ? (v[9] || '+z') : 0;
      // (its Size kept as it was (their ask, 2026-12-22: "changing shape shouldnt change the size"): a Ball is drawn as big as
      // its smallest side, a Cylinder as wide as the smaller of its Y and Z, inside it, till its Size is changed)
      return n;
    });
  },

  // ---------------------------------------------------------------- Explorer
  renderExplorer() {
    const box = this.P && this.P.explorer.querySelector('.sd-list');
    if (!box || !Studio.on || this.renaming) return;          // (not while a row's being renamed: it'd go)
    if (this.exHeld) { this.exLate = true; return; }          // (nor while one's pressed: as soon as it's let go)
    this.exLate = false;
    if (SdLive.on) { SdLive.explorer(box); return; }          // (a test: the game that's running)
    const sel = new Set(Studio.sel), q = this.q || '', mark = new Map(), ob = Studio.objNow() ? Studio.obj : null, obp = ob ? ob.path.join('/') : '';
    const obSet = new Set((Studio.objs || []).map(o => o.id + '/' + o.path.join('/')));          // (more objects selected with it)
    for (const w of Studio.who.values()) for (const id of w.sel || []) if (!mark.has(id)) mark.set(id, w.c);
    // (Roblox Studio's tree (their ask, 2026-12-21: "add folder model"; "the same functions as roblox studio"): the Workspace,
    // its Models and Folders (an arrow folds one away; dragged onto one, a row goes in it), the parts, rigs and starts in
    // them, what's in a part under it however deep; then Lighting and the StarterGui (its ScreenGuis). + on a row, hovered:
    // Insert Object. Held down on the empty space: a box (mqDown); right-click: the menu (ctxMenu))
    const fold = (key, open, gr) => `<i class="sd-tw${open ? ' open' : ''}" data-sd="fold" data-k="${key}"${gr ? ' data-gr="1"' : ''} title="${open ? 'Fold away' : 'Show what\'s in it'}">${sduSvg('chev')}</i>`;
    const plus = (id, p) => `<i class="sd-add" data-sd="m-obj" data-id="${id}"${p ? ` data-p="${p}"` : ''} title="Insert Object">${sduSvg('plus')}</i>`;
    const named = k => (k.n || k.c).toLowerCase();
    const deep = list => (list || []).some(k => named(k).includes(q) || deep(k.k));
    const out = [], order = [];
    let n = 0, cut = 0;
    // (an item's objects, however deep: each its row, under it; flt: only those that match the filter (and what they're in); body: a Rig's own
    // among them (instances.js RIG_BODY): folded away till they're opened, as a character's in Roblox Studio)
    const objRows = (id, list, path, d, flt, body) => {          // (order: every row's key as shown, for Shift: pickRow)
      for (const k of list || []) {
        if (flt && !named(k).includes(q) && !deep(k.k)) continue;
        if (++n > 900) { cut++; continue; }
        const own = body && body.find(x => x.i === k.i), p = path.concat(k.i), ps = p.join('/'), key = id + '/' + ps, kids = k.k || [], so = kids.length > 0 && ((own ? this.opened.has(key) : !this.shut.has(key)) || !!q);
        const U = INST_UI[k.c] || { ic: 'frame' }, ic = k.c === 'Part' ? (SDU_SHAPES.find(x => x[0] === (/^[+-]/.test(k.shp) ? 'wedge' : k.shp)) || SDU_SHAPES[0])[2] : U.ic;
        order.push(id + '|' + ps);
        out.push(`<button class="sd-row ob${(ob && ob.id === id && obp === ps) || obSet.has(id + '/' + ps) ? ' on' : ''}${k.on === false ? ' ghost' : ''}" data-sd="orow" data-id="${id}" data-p="${ps}" draggable="true" style="--d:${d}" title="${escapeHtml(k.c)}">`
          + `${kids.length ? fold(key, so, !!own) : '<i class="sd-tw none"></i>'}${sduSvg(ic)}<span>${escapeHtml(k.n || k.c)}</span>${instHolds(k.c) ? plus(id, ps) : ''}</button>`);
        if (so) objRows(id, kids, p, d + 1, flt && (!!own || !named(k).includes(q)), own && own.k);
      }
    };
    const nameOf = sduNameOf;
    const iconOf = v => (sdIsGroup(v) ? SD_GROUPS[v.g].ic : sdIsRig(v) ? SD_RIGS[v.rg].ic : sdIsPart(v) ? (sduClassIc(v) || SDU_SHAPES.find(x => x[0] === sdShape(v))[2]) : 'start');
    const C = Studio.childMap();
    // (filtering: a row shows if it or anything in it matches; what's in a Model shows under it)
    const hit = new Map();
    const matches = id => {
      if (hit.has(id)) return hit.get(id);
      hit.set(id, false);
      const v = Studio.view.get(id);
      let m = (nameOf(v) + ' ' + sduKindOf(v)).toLowerCase().includes(q);
      if (!m) m = deep(Inst.kids(v));
      if (!m && sdHasItems(v)) m = (C.get(id) || []).some(matches);
      hit.set(id, m);
      return m;
    };
    // (the order: Models and Folders first, then parts, then rigs, then starts, each as they came)
    const rank = v => (sdIsGroup(v) ? 0 : sdIsPart(v) ? 1 : sdIsRig(v) ? 2 : 3);
    const sorted = ids => ids.filter(id => !sdIsSvc(Studio.view.get(id))).sort((x, y) => rank(Studio.view.get(x)) - rank(Studio.view.get(y)));
    const walk = (id, d) => {
      const v = Studio.view.get(id);
      if (!v || (q && !matches(id))) return;
      if (++n > 900 && !sel.has(id)) { cut++; return; }
      const isP = sdIsPart(v), isG = sdIsGroup(v), isM = sdHasItems(v), pr = isP ? sdProps(v) : {}, kids = Inst.kids(v), inG = isM ? sorted(C.get(id) || []) : [];          // (isM: a Rig too)
      const has = inG.length > 0 || kids.length > 0, open = has && ((isM ? this.opened.has(id) : !this.shut.has(id)) || !!q);
      const chip = isG ? '' : `<i class="sd-chip" style="background:${isP ? v[6] : sdIsRig(v) ? (v.c || SD_RIGS[v.rg].c)[1] : (SD_SIDES[v.sp] || {}).c || '#fff'}"></i>`;
      order.push(id);
      out.push(`<button class="sd-row${isM ? ' gr' : ''}${sdIsRig(v) ? ' rg' : ''}${sel.has(id) && !(ob && ob.id === id) ? ' on' : ''}${pr.t >= 1 ? ' ghost' : ''}" data-sd="row" data-id="${id}" draggable="true" style="--d:${d}${mark.has(id) ? ';--wc:' + mark.get(id) : ''}">`
        + `${has ? fold(id, open, isM) : '<i class="sd-tw none"></i>'}${sduSvg(iconOf(v))}<span>${escapeHtml(nameOf(v))}${sduKindOf(v) ? ` <em>${escapeHtml(sduKindOf(v))}</em>` : ''}</span>${sdIsStart(v) ? '' : plus(id)}${pr.l ? sduSvg('lock', 'sdi lk') : ''}${pr.a === 0 ? '<i class="sd-unanch" title="Unanchored: it falls (physics)"></i>' : ''}${chip}${mark.has(id) ? '<i class="sd-wm"></i>' : ''}</button>`);
      if (!open) return;
      // (a Rig: its body, then what's been put in it. Filtered: only what's called that in it, not all its body because the Rig is)
      if (isM && !isG) objRows(id, kids, [], d + 1, !!q, RIG_BODY);
      for (const c of inG) walk(c, d + 1);
      if (!isM || isG) objRows(id, kids, [], d + 1, !!q && !nameOf(v).toLowerCase().includes(q));
    };
    // (their ask, 2026-12-21: "new added ScreenGui should be look like under the StarterGui and not in the workspace": the
    // Workspace a row of its own as Roblox Studio's, folding away, the services after it at its level, never in it)
    const wsOpen = !this.shut.has('ws') || !!q;
    const W = Studio.svc('ws');          // (what's straight in the Workspace: a Script...)
    if (wsOpen) { for (const id of sorted(C.get('') || [])) walk(id, 1); if (W) objRows(W[0], Inst.kids(W[1]), [], 1, !!q); }
    let parts = 0;
    for (const v of Studio.view.values()) if (sdIsPart(v) && !isCam(v)) parts++;
    // (the services after the Workspace, as Roblox Studio lists them: Lighting, the StarterGui; what's in each under it)
    const svc = [], hitSvc = u => { const S = Studio.svc(u); return !!S && (sdSvcName(S[1]).toLowerCase().includes(q) || deep(Inst.kids(S[1]))); };
    const svcRow = (u, subs, d) => {
      const S = Studio.svc(u);
      if (!S) return;
      const [id, v] = S, name = sdSvcName(v), U = INST_UI[name], kids = Inst.kids(v), low = name.toLowerCase(), has = kids.length > 0 || subs.length > 0, open = has && (!this.shut.has(id) || !!q);
      if (q && !hitSvc(u) && !subs.some(hitSvc)) return;
      svc.push(`<button class="sd-row svc${sel.has(id) && !(ob && ob.id === id) ? ' on' : ''}" data-sd="row" data-id="${id}" style="--d:${d}${mark.has(id) ? ';--wc:' + mark.get(id) : ''}" title="${escapeHtml(U.tip)}">`
        + `${has ? fold(id, open) : '<i class="sd-tw none"></i>'}${sduSvg(U.ic)}<span>${name}</span>${INST_SCHEMA[name].h === 1 ? plus(id) : ''}${mark.has(id) ? '<i class="sd-wm"></i>' : ''}</button>`);
      if (!open) return;
      // (their rows: made in out as every object row is, then moved here, after the Workspace's)
      const at0 = out.length; objRows(id, kids, [], d + 1, !!q && !low.includes(q)); svc.push(...out.splice(at0));
      for (const s of subs) svcRow(s, [], d + 1);
    };
    for (const [u, ...subs] of SDU_SVCS) svcRow(u, subs, 0);
    this.rowOrder = order;
    const html = `<button class="sd-row svc ws" data-sd="wsrow" style="--d:0" title="The map: its parts, Models, Folders, rigs and starts. Drag a row here: out of every Model and Folder">${fold('ws', wsOpen)}${sduSvg('map')}<span>Workspace</span>${W ? plus(W[0]) : ''}<small class="sd-wsn">${parts === 1 ? "1 part" : `${parts} parts`}</small></button>${out.join('')}`
      + (cut ? `<div class="sd-more">${cut} more: filter to find them</div>` : '') + (!out.length && q ? '<div class="sd-more">Nothing in the Workspace called that.</div>' : '')
      + svc.join('') + '<div class="sd-lpad"></div>';
    // (as it is already: left alone. A row's double-click comes after its second click: drawn again by that one, it was lost)
    if (html !== this.exHtml || !box.firstChild) box.innerHTML = this.exHtml = html;
    if (this.mq && this.mq.box) box.appendChild(this.mq.box);
    const on = box.querySelector('.sd-row.on'), at = Studio.sel[0] + (ob ? '/' + obp : '');
    if (on && this.scrollSel !== at) { this.scrollSel = at; on.scrollIntoView({ block: 'nearest' }); }
  },
  /** a row's key: an item's id, or an object's: its item's id | its path */
  rowKey(r) { return r.dataset.l ? 'l' + r.dataset.l : r.dataset.sd === 'orow' ? r.dataset.id + '|' + r.dataset.p : r.dataset.id || 'ws'; },
  /** a row picked, as Roblox Studio's: it alone; ctrl: it added or taken off; shift: every row from the last one picked to it.
      Parts and what's in them alike */
  pickRow(r, ctrl, shift) {
    if (SdLive.on) { this.exAt = this.rowKey(r); SdLive.pick(r, ctrl, shift); return; }
    if (Studio.want) { Studio.gotPart(r.dataset.sd === 'row' ? r.dataset.id : Inst.limb(Studio.view.get(r.dataset.id), [r.dataset.p]) ? r.dataset.id + '/' + r.dataset.p : 'obj'); return; }          // (a part's asked for: this one; a Rig's Head too)
    const key = this.exAt = this.rowKey(r), ord = this.rowOrder || [], at = k => { const [id, p] = k.split('|'); return p ? { id, path: p.split('/') } : { id }; };
    if (shift && this.anchor && ord.includes(this.anchor) && ord.includes(key)) {
      const i = ord.indexOf(this.anchor), j = ord.indexOf(key), span = ord.slice(Math.min(i, j), Math.max(i, j) + 1).map(at);
      Studio.selectObjs(span.filter(x => x.path), span.filter(x => !x.path).map(x => x.id), ctrl);
      return;
    }
    this.anchor = key;
    const { id, path } = at(key);
    if (ctrl || shift) Studio.toggle(id, path); else if (path) Studio.selectObj(id, path); else Studio.select([id]);
  },
  /** a key while the Explorer has the keyboard (the last press was in it), as Roblox Studio's: the arrows up and down a row
      (Shift: those between too), right opens one or goes in it, left goes out of it or folds it away, Home and End. true: done */
  exKey(code, shift) {
    const box = this.exOn && this.P && this.P.explorer.querySelector('.sd-list');
    if (!box || !SdDock.isOpen('explorer')) return false;
    const rows = [...box.querySelectorAll('.sd-row')], keys = rows.map(r => this.rowKey(r));
    let i = keys.indexOf(this.exAt);
    if (i < 0) i = rows.findIndex(r => r.classList.contains('on'));
    if (i < 0) i = 0;
    const r = rows[i], tw = r.querySelector('.sd-tw:not(.none)'), depth = x => +x.style.getPropertyValue('--d') || 0;
    let j = i;
    if (code === 'ArrowDown') j = i + 1; else if (code === 'ArrowUp') j = i - 1; else if (code === 'Home') j = 0; else if (code === 'End') j = rows.length - 1;
    else if (code === 'ArrowRight') { if (tw && !tw.classList.contains('open')) { this.act('fold', tw); return true; } if (tw) j = i + 1; }
    else if (tw && tw.classList.contains('open')) { this.act('fold', tw); return true; }          // (left, on an open one: folded; else out to what it's in)
    else { const d = depth(r); for (j = i - 1; j > 0 && depth(rows[j]) >= d; j--); }
    j = clamp(j, 0, rows.length - 1);
    this.exAt = keys[j];
    if (rows[j].dataset.sd === 'wsrow') Studio.select([]); else this.pickRow(rows[j], false, shift && code !== 'ArrowLeft' && code !== 'ArrowRight');
    const now = [...box.querySelectorAll('.sd-row')].find(x => this.rowKey(x) === this.exAt);
    if (now) now.scrollIntoView({ block: 'nearest' });
    return true;
  },
  /** Ctrl+Shift+X (Roblox Studio's): the Explorer's search */
  findRow() { SdDock.open('explorer'); const q = this.P.explorer.querySelector('.sd-q'); q.focus(); q.select(); },
  /** Ctrl+I (Roblox Studio's): Insert Object, by the selected row's +, or from the ribbon */
  insertMenu() {
    this.closeMenus();
    const r = this.P.explorer.querySelector('.sd-row.on .sd-add');
    if (!r && this.tab !== 'home') { this.tab = 'home'; this.renderTop(); this.renderRibbon(); }
    const b = r && r.getClientRects().length ? r : this.el.querySelector('.sd-rib [data-sd="m-obj"]');
    if (b) this.openMenu('m-obj', b);
  },
  /** Shift+2, Alt+R (Roblox Studio's): the Move step's box (f: snap), or the Rotate step's (turn), to type in */
  stepBox(f) {
    if (this.tab !== 'model') { this.tab = 'model'; this.renderTop(); this.renderRibbon(); }
    const i = this.el.querySelector(`.sd-numv[data-f="${f}"]`);
    if (i) { i.focus(); i.select(); }
  },
  /** the Models and Folders id is in, open (not it): its row shows; path (an object in it): what it's in open too */
  reveal(id, path) {
    if (!this.opened) return;
    for (let p = sdParent(Studio.view.get(id)), n = 0; p && n < 64; p = sdParent(Studio.view.get(p)), n++) this.opened.add(p);
    if (id === SD_SVC_ID('sps') || id === SD_SVC_ID('scs')) this.shut.delete(SD_SVC_ID('splayer'));
    if (path && path.length) { const m = sdHasItems(Studio.view.get(id)); if (m) this.opened.add(id); this.shut.delete(id); for (let d = 1; d < path.length; d++) { const k = id + '/' + path.slice(0, d).join('/'); this.shut.delete(k); if (m) this.opened.add(k); } }
  },
  /** it open in the Explorer (and path in it: a list of ids, or one id) */
  openTo(id, path) {
    if (!this.shut) return;
    this.shut.delete(id);
    const m = sdHasItems(Studio.view.get(id)), p = Array.isArray(path) ? path : path ? [path] : [];
    if (m) this.opened.add(id);
    for (let d = 1; d <= p.length; d++) { const k = id + '/' + p.slice(0, d).join('/'); this.shut.delete(k); if (m) this.opened.add(k); }
    for (let q = sdParent(Studio.view.get(id)), n = 0; q && n < 64; q = sdParent(Studio.view.get(q)), n++) this.opened.add(q);      // (the Models and Folders it's in, open)
  },

  // ---------------------------------------------------------------- the Explorer's box (their ask, 2026-12-21: "holding left
  // mouse button on the empty area that has no text and it'll start the box select like roblox studio")
  /** held down on the Explorer's empty space (below the rows, or a row's own past its name): ready for a box */
  mqDown(e) {
    if (e.button !== 0 || this.renaming || Input.scheme === 'touch' || SdLive.on) return;
    const list = e.target.closest && e.target.closest('.sd-list');
    if (!list) return;
    let t = e.target;
    // (a name's field goes on to the row's right end: past its last letter it's the row's empty part)
    const nm = t.closest('.sd-row span');
    if (nm) { const g = document.createRange(); g.selectNodeContents(nm); if (e.clientX > g.getBoundingClientRect().right + 3) t = nm.closest('.sd-row'); }
    const row = t.classList.contains('sd-row') ? t : null;
    if (!(t === list || row || t.classList.contains('sd-more') || t.classList.contains('sd-lpad') || t.classList.contains('sd-chip'))) return;
    const r = list.getBoundingClientRect(), z = UI.scale || 1;
    this.mq = { list, x0: (e.clientX - r.left) / z + list.scrollLeft, y0: (e.clientY - r.top) / z + list.scrollTop, cx: e.clientX, cy: e.clientY, lx: e.clientX, ly: e.clientY,
      add: e.ctrlKey || e.metaKey || e.shiftKey, on: false, empty: !row };
  },
  mqMove(e) {
    const M = this.mq;
    if (!M) return;
    M.lx = e.clientX; M.ly = e.clientY;
    if (!M.on) {
      if (Math.hypot(e.clientX - M.cx, e.clientY - M.cy) < 5) return;
      M.on = true;
      M.box = document.createElement('div');
      M.box.className = 'sd-emq';
      this.closeMenus();
    }
    this.mqDraw();
  },
  /** the box drawn to the pointer, and the rows it crosses lit (selected as it's let go) */
  mqDraw() {
    const M = this.mq, L = M.list.isConnected ? M.list : this.P && this.P.explorer.querySelector('.sd-list');
    if (!L) return;
    M.list = L;
    if (!M.box.isConnected) L.appendChild(M.box);
    const r = L.getBoundingClientRect(), z = UI.scale || 1;
    // (the pointer past the top or bottom: the list scrolls with it)
    if (M.ly < r.top + 6) L.scrollTop -= Math.min(24, (r.top + 6 - M.ly) / z + 4); else if (M.ly > r.bottom - 6) L.scrollTop += Math.min(24, (M.ly - r.bottom + 6) / z + 4);
    const x1 = clamp((M.lx - r.left) / z, 0, L.clientWidth) + L.scrollLeft, y1 = clamp((M.ly - r.top) / z, 0, L.clientHeight) + L.scrollTop;
    const top = Math.min(M.y0, y1), bot = Math.max(M.y0, y1), left = Math.min(M.x0, x1), right = Math.max(M.x0, x1);
    Object.assign(M.box.style, { left: left + 'px', top: top + 'px', width: Math.max(1, right - left) + 'px', height: Math.max(1, bot - top) + 'px' });
    const ids = [], objs = [];
    // (an object's row too: a Texture, a ProximityPrompt, a Decal... (their ask, 2026-12-22))
    for (const row of L.querySelectorAll('.sd-row[data-sd="row"], .sd-row[data-sd="orow"]')) {
      const rt = row.offsetTop, inside = rt + row.offsetHeight > top && rt < bot;
      row.classList.toggle('mq', inside);
      if (!inside) continue;
      if (row.dataset.sd === 'orow') objs.push({ id: row.dataset.id, path: row.dataset.p.split('/') });
      else if (!row.classList.contains('svc')) ids.push(row.dataset.id);
    }
    M.ids = ids; M.objs = objs;
  },
  /** let go: what the box crossed selected (Ctrl or Shift held as it began: added); a click on the empty space below the rows,
      nothing selected (Roblox Studio's) */
  mqUp(e, cancel) {
    const M = this.mq;
    if (!M) return;
    this.mq = null;
    if (M.box) M.box.remove();
    if (M.list) M.list.querySelectorAll('.sd-row.mq').forEach(r => r.classList.remove('mq'));
    if (!M.on) {
      if (!cancel && M.empty && Studio.sel.length && !(e.ctrlKey || e.metaKey || e.shiftKey)) Studio.select([]);
      return;
    }
    if (cancel) return;
    this.mqEat = true;
    setTimeout(() => { this.mqEat = false; }, 0);           // (the click that follows the box: not a row's)
    const ids = M.ids || [], objs = M.objs || [];
    this.exAt = null;
    if (objs.length) { Studio.selectObjs(objs, ids, M.add); this.anchor = ids.length ? ids[0] : objs[0].id + '|' + objs[0].path.join('/'); return; }
    if (M.add) Studio.selectObjs([], ids, true); else Studio.select(ids);
    if (ids.length) this.anchor = ids[0];
  },

  // ---------------------------------------------------------------- the Explorer's right-click menu (their ask, 2026-12-21: "right
  // click on it like roblox studio to choose like the Show Orientation")
  ctxMenu(x, y, at) {
    this.closeMenus();
    const m = document.createElement('div');
    m.className = 'sd-menu ctx'; m.dataset.k = 'ctx';
    const ob = Studio.objNow(), has = Studio.sel.length > 0, one = Studio.sel.length === 1 ? Studio.view.get(Studio.sel[0]) : null;
    const parts = Studio.leaves().filter(id => sdIsPart(Studio.view.get(id))), groups = Studio.sel.filter(id => sdIsGroup(Studio.view.get(id)));
    const svcOnly = has && !ob && Studio.sel.every(id => sdIsSvc(Studio.view.get(id)));
    const C = Studio.clip, clip = !!C && C.list.length + C.objs.length > 0;
    const into = ob ? instHolds(ob.kid.c) : one ? sdHolds(one) : parts.length > 1 && clip && C.objs.length > 0;
    const kids = ob ? Studio.objList().some(o => (Inst.find(Studio.view.get(o.id), o.path).kid.k || []).length > 0)
      : groups.length > 0 || Studio.sel.some(id => { const v = Studio.view.get(id); return sdHolds(v) && Inst.kids(v).length > 0; });
    const anch = this.selAnchored(), lock = this.selLocked();
    const I = (k, label, ic, key, dis, on, extra) => `<button class="sd-mi${on ? ' on' : ''}" data-sd="${k}"${dis ? ' disabled' : ''}${extra || ''}>${ic ? sduSvg(ic) : '<i class="sd-mi-sp"></i>'}<span>${label}</span>${on ? sduSvg('check', 'sdi ck') : ''}${key ? `<small>${key}</small>` : ''}</button>`;
    const sep = '<div class="sd-msep"></div>', inM = one && !ob && sdIsPart(one) ? Studio.modelOf(Studio.sel[0]) : null;
    const ip = at && at.sd === 'orow' ? ` data-id="${at.id}" data-p="${at.p}"` : one && !ob ? ` data-id="${Studio.sel[0]}"` : '';
    m.innerHTML = (ob && INST_SCRIPTS.includes(ob.kid.c) ? I('script', 'Open Script', 'script', 'Double-click') + sep : '') + I('cut', 'Cut', 'cut', 'Ctrl+X', !has || svcOnly) + I('copy', 'Copy', 'copy', 'Ctrl+C', !has || svcOnly) + I('paste', 'Paste', 'paste', 'Ctrl+V', !clip)
      + I('pinto', 'Paste Into', 'paste', 'Ctrl+Shift+V', !clip || !into) + I('dup', 'Duplicate', 'dup', 'Ctrl+D', !has || svcOnly) + I('del', 'Delete', 'del', 'Del', !has || svcOnly)
      + I('rename', 'Rename', 'rename', 'F2', !((ob && Studio.objList().length === 1 && !Inst.std(ob.v, Studio.obj.path)) || (one && !ob && !(Studio.objs || []).length && !sdIsSvc(one) && !sdIsStart(one))))
      + sep + I('group', 'Group', 'model', 'Ctrl+G', !has || !!ob || svcOnly) + I('folder', 'Group as a Folder', 'folder', 'Ctrl+Alt+G', !has || !!ob || svcOnly) + I('ungroup', 'Ungroup', 'ungroup', 'Ctrl+U', !groups.length)
      + (inM ? I('pprim', 'PrimaryPart', 'model', '', false, Studio.primaryOf(inM) === Studio.sel[0], ` title="The part ${escapeHtml(Studio.view.get(inM).n)} is moved, turned and scaled by"`) : '')
      + I('selkids', 'Select Children', 'select', '', !kids) + I('focus', 'Zoom to', 'eye', 'F', !has || svcOnly)
      + sep + I('ori', 'Show Orientation', 'orient', '', !parts.length, parts.length > 0 && this.selOri())
      + I('anchor', 'Anchored', 'anchor', 'Alt+A', !parts.length, anch === true) + I('lock', 'Locked', 'lock', 'Alt+L', !parts.length, lock)
      + sep + I('m-obj', 'Insert Object', 'plus', 'Ctrl+I', !into && !(at === null), false, ip + ' data-more="1"');
    this.el.appendChild(m);
    const z = UI.scale || 1;
    m.style.left = Math.max(4, Math.min(x / z, innerWidth / z - m.offsetWidth - 8)) + 'px';
    m.style.top = Math.max(4, Math.min(y / z, innerHeight / z - m.offsetHeight - 8)) + 'px';
    this.menu = m;
    Sfx.play('click', 0.3);
  },
  /** F2, the right-click menu's Rename: the row's name typed over in it (Enter: kept; Esc: as it was) */
  rename() {
    const ob = Studio.objNow(), id = Studio.sel[0], v = id && Studio.view.get(id);
    if (!this.P || (!ob && (!v || Studio.sel.length !== 1 || sdIsSvc(v) || sdIsStart(v)))) return;
    if (ob && Inst.std(ob.v, Studio.obj.path)) { UI.toast('A Rig\'s own body keeps its names: the game (and scripts) find its parts and Motor6Ds by them.'); Sfx.play('empty', 0.5); return; }
    const row = this.P.explorer.querySelector(ob ? `.sd-row.ob[data-id="${id}"][data-p="${Studio.obj.path.join('/')}"]` : `.sd-row[data-sd="row"][data-id="${id}"]`);
    if (!row) return;
    const cur = ob ? ob.kid.n || ob.kid.c : sdIsGroup(v) ? v.n || SD_GROUPS[v.g].n : sdIsRig(v) ? v.n || SD_RIGS[v.rg].n : v[10] || '';
    this.renameIn(row, cur, ob ? 64 : 32, n => this.applyName(n));
  },
  /** a row's name typed over in it: cur what it is, max its longest, fn(the new one) if it's another */
  renameIn(row, cur, max, fn) {
    const span = row.querySelector('span'), inp = document.createElement('input');
    inp.className = 'sd-ren'; inp.value = cur; inp.maxLength = max; inp.spellcheck = false;
    span.replaceWith(inp);
    this.exHtml = '';          // (drawn anew once it's named)
    row.draggable = false;
    this.renaming = true;
    inp.focus(); inp.select();
    const done = ok => {
      if (!this.renaming) return;
      this.renaming = false;
      const n = inp.value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
      if (ok && n !== cur) fn(n);
      this.renderExplorer();
    };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Enter') { e.preventDefault(); done(true); } else if (e.code === 'Escape') { e.preventDefault(); done(false); } });
    inp.addEventListener('blur', () => done(true));
    for (const t of ['click', 'dblclick', 'pointerdown']) inp.addEventListener(t, e => e.stopPropagation());
  },
  /** what's selected named n (an object, a Model or a Folder, a part, a rig) */
  applyName(n) {
    const ob = Studio.objNow();
    if (ob) { Studio.editObj(k => { if (n) k.n = n; else delete k.n; return k; }); return; }
    const v = Studio.view.get(Studio.sel[0]);
    if (sdIsGroup(v)) { if (n) Studio.renameGroup(n); }
    else if (sdIsRig(v)) Studio.edit(x => { if (!sdIsRig(x)) return x; if (n) x.n = n; else delete x.n; return x; });
    else if (sdIsPart(v)) Studio.edit(x => (sdIsPart(x) ? sdWithName(x, n) : x));
  },

  // ---------------------------------------------------------------- Properties (Roblox's groups: Data, Appearance, Behavior, Part, Transform)
  /** what its rows are made of: a number's field, a row, a heading with its rows, a tick, a list */
  kit() {
    const numIn = (f, v, w) => `<input class="sd-n${w ? ' ' + w : ''}" data-f="${f}" value="${v === '' ? '' : sduNum(v)}" placeholder="—">`;
    // (the name in full in its tip: a long one's cut short in a narrow panel)
    const row = (label, html, tip) => `<div class="sdq-r" title="${escapeHtml(label + (tip ? '\n' + tip : ''))}"><span><u>${label}</u></span><div>${html}</div></div>`;
    const cat = (k, label, rows) => `<button class="sdq-c${this.cats.has(k) ? ' shut' : ''}" data-sd="cat" data-k="${k}">${sduSvg('chev')}${label}</button>${this.cats.has(k) ? '' : rows}`;
    // (a tick, as Roblox Studio's; a dash: the ones selected differ)
    const ck = (f, on) => `<label class="sd-ck"><input type="checkbox" data-f="${f}"${on === true ? ' checked' : ''}><i${on === '' ? ' class="mix"' : ''}></i></label>`;
    const opt = (f, list, cur) => `<select class="sd-sel" data-f="${f}">${cur === '' ? '<option value="" selected>—</option>' : ''}${list.map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    return { numIn, row, cat, ck, opt };
  },
  renderProps(force) {
    const box = this.P && this.P.props.querySelector('.sd-pb');
    if (!box || this.sliding) return;
    if (SdLive.on) { SdLive.props(box, force); return; }          // (a test: the game that's running)
    if (!force && this.typing() && box.contains(document.activeElement)) return;      // (not while you're typing in it)
    const vals = Studio.sel.map(id => Studio.view.get(id)).filter(Boolean), ob = Studio.objNow();
    // (a Model's Position is its parts' box: that, not every part, says when it's changed)
    // (and its PrimaryPart, turned where it is)
    const gb = vals.some(sdIsGroup) ? Studio.boxOf(Studio.leaves()) : null, gp = gb && Studio.sel.length === 1 ? Studio.view.get(Studio.primaryOf(Studio.sel[0])) : null;
    const key = JSON.stringify([Studio.sel, vals, Studio.meta, Studio.live, this.touchOn, [...this.cats], ob ? Studio.obj.path : 0, (Studio.objs || []).length, gb ? [gb.lo, gb.hi, gp && sdOri(gp)] : 0, [...this.uexp], (this.texList || []).length]);
    if (!force && key === this.propKey) return;
    this.propKey = key;
    const { numIn, row, cat, ck, opt } = this.kit();
    const stud = v => (v === '' ? '' : sdStud(v));          // (a length as it's shown: studs, their ask 2026-12-21)
    const same = (list, f) => { const a = list.map(f); return a.every(x => x === a[0]) ? a[0] : ''; };
    // (a Vector3 as Roblox Studio shows it (their ask, 2026-12-21: "use comma like this 100, 5, 140 instead of each number
    // each box so creator can copy and paste"): one box, "x, y, z" ("—" where the ones selected differ); its ▸, X, Y and Z
    // each on its own row. fs: the fields each number is (px, py, pz...), vs: their values as shown)
    const vec = (label, fs, vs, tip, names) => {
      const ek = 'v:' + fs.join(','), open = this.uexp.has(ek), txt = vs.map(v => (v === '' ? '—' : sduNum(v))).join(', ');
      let html = row(label, `<i class="sd-ux${open ? ' open' : ''}" data-sd="uexp" data-k="${ek}">${sduSvg('chevR')}</i><input class="sd-t sd-vec" data-f="vec" data-fs="${fs.join(',')}" value="${txt}" spellcheck="false">`, tip);
      if (open) fs.forEach((f, i) => { html += `<div class="sdq-r sub"><span>${(names || 'XYZ')[i]}</span><div>${numIn(f, vs[i])}</div></div>`; });
      return html;
    };
    if (ob) { box.innerHTML = this.objProps(ob, { numIn, row, cat, ck, opt }); return; }
    const sv = Studio.svcNow();
    if (sv) { box.innerHTML = this.objProps(sv, { numIn, row, cat, ck, opt }); return; }
    if (!vals.length) {
      const m = Studio.meta, th = m.theme;
      let parts = 0, starts = 0, groups = 0;
      for (const v of Studio.view.values()) { if (sdIsPart(v)) parts += isCam(v) ? 0 : 1; else if (sdIsGroup(v)) groups++; else if (sdIsStart(v)) starts++; }
      const ext = Studio.extent();
      // (the map's own: its sky's colours, its ground. Its light is Lighting's, a row of its own in the Explorer: their ask,
      // 2026-12-22)
      const own = Object.entries(SD_THEME).filter(([, F]) => !F.old).map(([k, F]) => {
        const v = th[k] !== undefined && th[k] !== null && th[k] !== '' ? th[k] : F.d;
        if (F.k === 'col') return row(F.n, `<input type="color" data-f="lt:${k}" value="${v || th.skyHorizon || '#dbe8f5'}">`, SDU_MAP_TIPS[k]);
        if (F.k === 'bool') return row(F.n, ck('lt:' + k, !!v), SDU_MAP_TIPS[k]);
        return row(F.n, numIn('lt:' + k, F.k === 'studs' ? sdStud(v) : v), SDU_MAP_TIPS[k]);
      }).join('');
      box.innerHTML = `<div class="sdq-t">${sduSvg('map')}Workspace <small>the map</small></div>`
        + cat('data', 'Data', row('Name', `<input class="sd-t" data-f="mname" maxlength="24" value="${escapeHtml(m.name)}">`))
        + cat('beh', 'Behavior', row('Gravity', numIn('wsgv', (W => (W && W[1].gv !== undefined ? W[1].gv : 196.2))(Studio.svc('ws'))), INST_UI.Workspace.p.gv[2]))
        + cat('own', 'Map', own)
        + cat('game', 'In the game', `<div class="sd-info">${parts} parts · ${starts} starts${groups ? ` · ${groups} Models and Folders` : ''} · it reaches ${Math.round(sdStud(ext[0]))} × ${Math.round(sdStud(ext[1]))} studs<br>No edge of its own: put up Invisible Walls (Part, Ready-made) where players must stop.<br>${Studio.live ? 'Published: people play it.' : 'Not published yet.'}`
          + `${Studio.base ? `<br>Made from ${escapeHtml((MapStore.built[Studio.base] || {}).name || Studio.base)}: published, it takes its place.` : ''}</div>`
          + (Studio.live ? '<button class="sd-wide no" data-sd="unpub">Take it out of the game</button>' : '')
          + `<button class="sd-wide" data-sd="hist" title="Who changed and published it, and Restore">${sduSvg('hist')}Map history</button>`)
        + `<div class="sd-hint">These are the map's own settings; its light is in Lighting (the Explorer). Lengths are in studs, as Roblox Studio's. ${this.touchOn ? 'Tap' : 'Click'} a part to see its own.</div>`;
      return;
    }
    const groups = vals.filter(sdIsGroup);
    if (groups.length === vals.length) { box.innerHTML = this.groupProps(groups, gb, { numIn, row, cat, ck, opt, same, vec }); return; }
    const items = vals.filter(v => !sdIsGroup(v) && !sdIsSvc(v)), parts = items.filter(sdIsPart), starts = items.filter(sdIsStart), rigs = items.filter(sdIsRig);
    if (rigs.length && rigs.length === items.length) { box.innerHTML = (groups.length ? `<div class="sd-hint">and ${groups.length} Models and Folders.</div>` : '') + this.rigProps(rigs, { numIn, row, cat, ck, opt, same, stud, vec }); return; }
    const cls = parts.length ? same(parts, v => sdProps(v).cn || 'Part') : 'Part';
    const title = vals.length === 1 ? (parts.length ? cls : 'Start') : `${vals.length} selected`;
    let html = `<div class="sdq-t">${sduSvg(parts.length ? (parts.length === 1 ? sduClassIc(parts[0]) : SDU_CLASS_IC[cls]) || 'part' : 'start')}${title}${vals.length === 1 && parts.length && parts[0][10] ? ` <small>${escapeHtml(parts[0][10])}</small>` : ''}</div>`;
    if (groups.length) html += `<div class="sd-hint">and ${groups.length} ${groups.length === 1 ? 'Model or Folder' : 'Models and Folders'}: what's here is for the parts and starts selected.</div>`;
    const px = same(items, v => (sdIsPart(v) ? v[0] : v.x)), py = same(items, v => (sdIsPart(v) ? v[1] : sduAtY(v))), pz = same(items, v => (sdIsPart(v) ? v[2] : v.z));
    if (parts.length) {
      const P = parts, sp = f => same(P, f), pr = v => sdProps(v);
      const col = sp(v => v[6]), kind = sp(v => v[7]), shape = sp(v => sdShape(v)), ramp = sp(v => v[9] || 0);
      const tr = sp(v => (typeof pr(v).t === 'number' ? pr(v).t : partTr(v, null))), refl = sp(v => pr(v).r || 0);
      const mb = MAT_BY[kind];
      html += cat('data', 'Data', row('Name', `<input class="sd-t" data-f="name" maxlength="32" value="${escapeHtml(sp(v => v[10] || ''))}" placeholder="${P.length > 1 ? '—' : 'Part'}">`)
        + row('ClassName', `<span class="sdq-ro">${cls || 'mixed'}</span>`, SDU_CLASS_TIP[cls] || ''));
      if (cls === 'QueuePad') html += this.queuePadProps(P, { row, cat, opt, same });
      if (cls === 'QueueScreen') html += this.queueScreenProps(P, { row, cat, opt, same, ck });
      if (cls === 'Camera') {
        const id1 = P.length === 1 ? Studio.sel.find(i => sdIsPart(Studio.view.get(i))) : null;
        html += cat('tcam', 'Camera', row('FieldOfView', numIn('tfov', same(P, v => sdProps(v).fov || 70)), 'How wide it sees, in degrees up and down (Roblox\'s: 70)')
          + (id1 ? `<button class="sd-wide" data-sd="tclook" data-id="${id1}" title="The camera where it is: what it sees">${sduSvg('tcam')}Look Through</button>`
            + `<button class="sd-wide" data-sd="tcset" data-id="${id1}" title="It where the camera is now, facing the way it does">${sduSvg('tcam')}Set From View</button>` : '')
          + `<div class="sd-hint">${!P.every(isThumbCam) ? 'Named ThumbnailCamera, it takes the map\'s picture. A ViewportFrame\'s CurrentCamera can be it.'
            : [...Studio.view.values()].filter(isThumbCam).length > 1 ? 'There\'s more than one ThumbnailCamera: the picture is taken from the first.' : 'The map\'s picture is taken from it (its name says so).'}</div>`);
      }
      // (a Camera's: Roblox's have none of a part's look, size or physics)
      const cam = cls === 'Camera';
      if (!cam) html += cat('look', 'Appearance',
        row('Color', `<button class="sdq-col" data-sd="m-color" title="Pick a colour"><i style="background:${col || '#888'}"></i><span>${col || 'mixed'}</span></button>`)
        + row('Material', `<button class="sdq-mat" data-sd="m-mat" title="Pick a material">${mb ? `<img alt="" data-mk="${kind}"${this.matPics[kind] ? ` src="${this.matPics[kind]}"` : ''}>` : ''}<span>${mb ? escapeHtml(mb.n) : 'mixed'}</span>${sduSvg('chev')}</button>`)
        + row('Reflectance', numIn('refl', refl, 'hs') + sduSlide('Part', 'Reflectance', 'refl', refl, [0, 1, 3]), 'How much of the sky it shows, 0 to 1')
        + row('Transparency', numIn('tr', tr, 'hs') + sduSlide('Part', 'Transparency', 'tr', tr, [0, 1, 3]), 'How see-through it is, 0 to 1 (1: not drawn; it still collides if CanCollide is on)')
        + row('CastShadow', ck('shadow', sp(v => pr(v).cs !== 0))));
      if (!cam) html += cat('beh', 'Behavior', row('Anchored', ck('anch', sp(v => pr(v).a !== 0)), 'Off: in the game it falls, lands and players push it (physics). It stays put here, in the Studio')
        + row('CanCollide', ck('collide', sp(v => v[8])), 'Off: you walk through it')
        + row('Locked', ck('locked', sp(v => !!pr(v).l)), 'Not selected by clicking it in the 3D view (the Explorer still can)'));
      if (!cam) html += cat('part', 'Part', row('Shape', opt('shape', SDU_SHAPES.map(([k, n]) => [k, n]), shape))
        + (shape === 'wedge' ? row('Rises Toward', opt('rise', [['+x', '+X'], ['-x', '-X'], ['+z', '+Z'], ['-z', '-Z']], ramp)) : ''));
      // (Roblox's Orientation: degrees round x, y and z, turned y first, then x, then z. Size and Position in studs)
      const ori = i => sp(v => (sdOri(v) || [0, 0, 0])[i]);
      html += cat('xf', 'Transform', (cam ? '' : vec('Size', ['sx', 'sy', 'sz'], [stud(sp(v => v[3])), stud(sp(v => v[4])), stud(sp(v => v[5]))], (shape === 'ball' ? 'A Ball is as big every way. ' : shape === 'cyl' ? 'A Cylinder lies along its X; Y and Z are how wide it is. ' : '') + 'In studs, X, Y, Z. One number: every side'))
        + vec('Position', ['px', 'py', 'pz'], [stud(px), stud(py), stud(pz)], 'Its middle, in studs: X, Y, Z')
        + vec('Orientation', ['ox', 'oy', 'oz'], [ori(0), ori(1), ori(2)], 'Degrees round X, Y and Z')
        + row('Turn', `<button class="sd-tg ic" data-sd="turnY" title="A quarter turn round (Ctrl+R)">${sduSvg('turnY')}Round</button>`
          + `<button class="sd-tg ic" data-sd="tipX" title="Tipped over a quarter (Ctrl+T)">${sduSvg('tipX')}Tip</button>`
          + `<button class="sd-tg ic" data-sd="upright" title="Orientation 0, 0, 0">${sduSvg('upright')}Upright</button>`));
      if (P.length === 1 && !cam) {
        const kids = Inst.kids(P[0]);
        html += cat('objs', 'Objects', `<div class="sd-info">${kids.length ? kids.map(k => escapeHtml(k.n || k.c)).join(', ') : 'Nothing in it yet.'}</div>`
          + `<button class="sd-wide" data-sd="m-obj" data-id="${Studio.sel.find(id => sdIsPart(Studio.view.get(id)))}" title="A SurfaceGui, a BillboardGui, a ProximityPrompt, a Texture, a Decal, a PointLight">${sduSvg('plus')}Insert Object</button>`);
      }
    }
    if (parts.length) html += this.markRows(parts, { numIn, row, cat, ck });
    if (rigs.length) html += `<div class="sd-hint">and ${rigs.length} rig${rigs.length === 1 ? '' : 's'}: select only them for their Health.</div>`;
    if (starts.length) {
      const team = same(starts, x => x.sp);
      const yaw = same(starts, x => Math.round(x.yaw * 180 / Math.PI));
      html += cat('start', 'Start', row('Team', opt('team', Object.entries(SD_SIDES).map(([k, x]) => [k, x.n]), team)) + row('Facing', `${numIn('yaw', yaw)}<b>°</b>`));
      if (!parts.length) html += cat('xf', 'Transform', vec('Position', ['px', 'py', 'pz'], [stud(px), stud(py), stud(pz)], 'In studs: X, Y, Z'));
    }
    html += `<div class="sd-hint">${this.touchOn ? 'Drag the handles (Move, Scale, Rotate), or type here. A part slopes at any angle: Orientation, or the Rotate rings.'
      : 'Drag the handles (Move, Scale, Rotate), or type here. Shift while dragging: no snapping; Ctrl on Scale: both sides at once. Ctrl+G groups them as a Model.'}</div>`;
    box.innerHTML = html;
    this.fillMatPics(box);
  },
  /** a QueuePad's own: its GameMode, its Team (the mode's sides), the QueueScreen it's linked to (by its ScreenId) */
  queuePadProps(P, h) {
    const { row, cat, opt, same } = h, pr = v => sdProps(v), mode = same(P, v => pr(v).qm || '1v1'), st = stationOf(mode);
    const screens = [...Studio.view.values()].filter(v => sdIsPart(v) && pr(v).cn === 'QueueScreen' && pr(v).qi);
    const qs = same(P, v => pr(v).qs || '');
    return cat('queue', 'Queue', row('GameMode', opt('qm', QUEUE_STATIONS.map(s => [s.id, s.label]), mode), 'Which match it queues for: its own queue, as the lobby\'s pads')
      + row('Team', opt('qt', (st ? st.teams : [1, 1, 1]).map((n, t) => [String(t), `Team ${'ABC'[t]} (${['blue', 'red', 'green'][t]}, ${n})`]), String(same(P, v => pr(v).qt | 0))), 'Which side of the match standing on it puts you on. More than one pad for a side: one queue')
      + row('Screen', opt('qs', [['', 'None']].concat(screens.map(v => [pr(v).qi, `${v[10] || 'QueueScreen'} (${pr(v).qi})`])).concat(qs && !screens.some(v => pr(v).qi === qs) ? [[qs, qs + ' (missing)']] : []), qs),
        'The QueueScreen that shows who\'s on it (its ScreenId)')
      + (qs ? `<button class="sd-wide" data-sd="qsel" data-k="${escapeHtml(qs)}" title="Select the QueueScreen it's linked to">${sduSvg('qscreen')}Select its screen</button>` : ''));
  },
  /** a QueueScreen's own: its ScreenId (a QueuePad's Screen), the face it's on, its colours, its grid */
  queueScreenProps(P, h) {
    const { row, cat, opt, same, ck } = h, pr = v => sdProps(v), one = P.length === 1 ? P[0] : null;
    const pads = one ? [...Studio.view.values()].filter(v => sdIsPart(v) && pr(v).cn === 'QueuePad' && pr(v).qs === pr(one).qi).length : 0;
    const qas = P.map(v => pr(v).qa || ''), qa = qas.every(x => x === qas[0]) ? qas[0] : null;          // (null: they differ)
    return cat('qscr', 'Queue Screen', (one ? row('ScreenId', `<input class="sd-t" data-f="qi" maxlength="24" value="${escapeHtml(pr(one).qi || '')}">`, 'A QueuePad\'s Screen is this name. Letters, numbers, - and _') : '')
      + (one ? row('Linked Pads', `<span class="sdq-ro">${pads}</span>`, 'The QueuePads that show on it (read-only)') : '')
      + row('Face', opt('qf', [['F', 'Front'], ['B', 'Back'], ['R', 'Right'], ['L', 'Left'], ['T', 'Top'], ['U', 'Bottom']], same(P, v => pr(v).qf || 'F')), 'Which face of it the picture is on')
      + row('BackgroundColor3', `<input type="color" data-f="qb" value="${same(P, v => pr(v).qb || '#0c1526') || '#0c1526'}">`)
      + row('TextColor3', `<input type="color" data-f="qc" value="${same(P, v => pr(v).qc || '#ffffff') || '#ffffff'}">`)
      + row('Team Color', ck('qat', qa === '' ? true : qa === null ? '' : false), 'Its edge and the TEAM line in the colour of its pad\'s side; off: AccentColor3')
      + (qa ? row('AccentColor3', `<input type="color" data-f="qa" value="${qa}">`) : '')
      + row('Grid', ck('qg', same(P, v => pr(v).qg !== 0)), 'The faint lines behind it'));
  },
  /** a field that holds a part (a Model's PrimaryPart, a weld's Part0), as Roblox Studio's Properties: its name; clicked, the
      next part clicked in the 3D view or the Explorer is it (Studio.wantPart). Beside it: select that part, and none (×) */
  refIn(f, id) {
    // (one of a Rig's body: 'k3f0a1/RightHand', shown by its name, the Rig's in its tip)
    const v = id ? Studio.valOf(id) : null, ok = sdIsPart(v), on = !!Studio.want && Studio.want.key === f, of = ok && id.includes('/') ? ` (it's ${escapeHtml(sduNameOf(Studio.view.get(Welds.item(id))))}'s)` : '';
    return `<button class="sd-ref${on ? ' on' : ''}" data-sd="ref" data-f="${f}" title="${on ? 'Click a part (Esc: never mind)' : 'Pick a part: click it in the 3D view or the Explorer' + of}">${ok && !on ? sduSvg(sduClassIc(v) || 'part') : ''}<span>${on ? 'Click a part…' : ok ? escapeHtml(sduNameOf(v)) : 'None'}</span></button>`
      + (ok ? `<button class="sd-adel" data-sd="refgo" data-id="${id}" title="Select it">${sduSvg('select')}</button><button class="sd-adel" data-sd="refx" data-f="${f}" title="None">${sduSvg('x')}</button>` : '');
  },
  /** what a ViewportFrame's CurrentCamera, a Model in one's PrimaryPart can be: [[id, name]] */
  refList(ob, k, key) {
    if (key === 'cam') return View3D.cams(k.k, []).map(x => [x.i, x.n || 'Camera']).concat([...Studio.view].filter(([, v]) => isCam(v)).map(([id, v]) => [id, `${v[10] || 'Camera'} (Workspace)`]));
    const out = [], walk = l => { for (const x of l || []) { if (x.c === 'Part') out.push([x.i, x.n || 'Part']); else if (V3_KINDS.includes(x.c)) walk(x.k); } };
    walk(k.k);
    return out;
  },
  /** a reference field clicked: a part asked for (again: never mind) */
  askRef(f) {
    if (Studio.want && Studio.want.key === f) { Studio.wantPart(null); return; }
    if (f === 'gpp') {
      const m = Studio.sel[0], g = Studio.view.get(m);
      if (!g || g.g !== 'm') return;
      Studio.wantPart({ key: f, say: `Click the part in ${g.n} that's its PrimaryPart (Esc: never mind)`, ok: id => (Studio.isIn(id, m) ? '' : `That part isn't in ${g.n}: its PrimaryPart has to be.`),
        done: id => { Studio.setPrimary(m, id); this.renderProps(true); } });
      return;
    }
    // (an object's: a weld's Part0, Part1)
    const ob = Studio.objNow(), key = f.slice(2);
    if (!ob || !f.startsWith('o:')) return;
    const L = instLabel(ob.kid.c, key), other = key === 'p0' ? 'p1' : key === 'p1' ? 'p0' : null, two = other && Studio.refFull(Studio.obj.id, ob.kid[other]);
    Studio.wantPart({ key: f, limbs: true, say: `Click the part to be ${L[0]} (Esc: never mind)`, ok: id => (other && two === id ? `That's its ${instLabel(ob.kid.c, other)[0]} already: they have to be two parts.` : ''), done: id => this.setRef(f, id) });
  },
  setRef(f, id) {
    if (f === 'gpp') Studio.setPrimary(Studio.sel[0], id);
    else if (f.startsWith('o:') && Studio.obj) { const r = Studio.refKept(Studio.obj.id, id) || ''; Studio.editObj(k => { k[f.slice(2)] = r; return k; }); Sfx.play('equip', 0.4); }
    this.renderProps(true);
  },
  /** a part's asked for, or not any more: what for, over the 3D view's foot; its field lit up */
  wanting() {
    const w = Studio.want, n = this.el && this.el.querySelector('.sd-note');
    if (!n) return;
    if (w) { this.note(w.say); clearTimeout(this.noteT); } else n.classList.remove('on');
    if (Studio.on) this.renderProps(true);
  },
  /** Properties for Models and Folders (all that's selected): Name; a Model's PrimaryPart, its Position and Orientation (its
      pivot's), its Scale, the Size of the box round what's in it, in studs, as Roblox Studio's Model has (Pivot) */
  groupProps(groups, bx, h) {
    const { numIn, row, cat, same, vec } = h, one = groups.length === 1 ? groups[0] : null, cls = same(groups, g => g.g);
    const leaves = Studio.leaves(), np = leaves.filter(id => sdIsPart(Studio.view.get(id))).length, ns = leaves.length - np;
    let html = `<div class="sdq-t">${sduSvg(SD_GROUPS[cls || 'm'].ic)}${one ? SD_GROUPS[one.g].n : `${groups.length} selected`}${one ? ` <small>${escapeHtml(one.n)}</small>` : ''}</div>`;
    html += cat('data', 'Data', row('Name', `<input class="sd-t" data-f="gname" maxlength="32" value="${escapeHtml(same(groups, g => g.n))}" placeholder="—">`)
      + row('ClassName', `<span class="sdq-ro">${cls ? SD_GROUPS[cls].n : 'mixed'}</span>`));
    if (one && one.g === 'm') {
      const id = Studio.sel[0], pv = bx ? Studio.pivotOf(id) : null, pp = Studio.primaryOf(id), at = pp ? 'its PrimaryPart' : 'its middle';
      html += cat('pivot', 'Pivot', row('PrimaryPart', this.refIn('gpp', pp), 'The part in it that says where the Model is and which way it\'s turned: Position, Orientation, Scale and the Rotate handles go by it. None: the middle of the box round what\'s in it')
        + (pv ? vec('Position', ['gpx', 'gpy', 'gpz'], [sdStud(pv.p.x), sdStud(pv.p.y), sdStud(pv.p.z)], `Where ${at} is, in studs (X, Y, Z): everything in it moves with it`)
          + vec('Orientation', ['gox', 'goy', 'goz'], pp ? (sdOri(Studio.view.get(pp)) || [0, 0, 0]).slice() : (one.o || [0, 0, 0]).slice(), `Degrees round X, Y and Z (Roblox's order): everything in it turns round ${at}. The Rotate handles change it too`)
          + row('Scale', numIn('gsc', one.sc || 1), `Everything in it, bigger or smaller every way at once round ${at} (Roblox's Model Scale): 2 is twice as big as it was made`) : ''));
      const sz = pv && Studio.boxIn(leaves, pv.q);
      if (sz) html += cat('xf', 'Transform', row('Size', `<span class="sdq-ro sd-sel-all">${[sz.half.x, sz.half.y, sz.half.z].map(x => sduNum(sdStud(sdR(x * 2)))).join(', ')}</span>`, 'The box round what\'s in it, turned as the Model is, in studs (X, Y, Z)'));
    }
    html += cat('in', 'In it', `<div class="sd-info">${np} parts${ns ? ` · ${ns} starts` : ''}</div>`
      + (one ? `<button class="sd-wide" data-sd="m-obj" data-id="${Studio.sel[0]}" data-p="">${sduSvg('plus')}Insert Object in it</button>` : '')
      + `<button class="sd-wide" data-sd="ungroup" title="What's in it left where it is (Ctrl+U)">${sduSvg('ungroup')}Ungroup</button>`);
    html += this.markRows(groups, h);
    html += `<div class="sd-hint">${cls === 'f' ? 'A Folder only keeps things together in the Explorer: drag rows onto it.'
      : `A Model moves, scales and turns as one. ${this.touchOn ? 'Tapping' : 'Clicking'} one of its parts in the 3D view selects it${this.touchOn ? '' : ' (Alt+click: just the part)'}. Scale's handles make it bigger every way at once, as Roblox Studio's. With a PrimaryPart (yellow in the 3D view), it turns and scales round that part.`}</div>`;
    return html;
  },
  /** Properties for an object in a part (instances.js): its class's, in Roblox's groups (INST_UI), lengths in studs */
  objProps(ob, h) {
    const { numIn, row, cat, ck, opt } = h, k = instFull(ob.kid), c = k.c, U = INST_UI[c] || { ic: 'frame', tip: c, p: {} }, S = INST_SCHEMA[c], len = INST_LEN[c] || [], svc = !!ob.svc;
    const groups = {}, push = (g, r) => (groups[g] = groups[g] || []).push(r), ro = v => `<span class="sdq-ro">${escapeHtml(String(v))}</span>`;
    const ns = x => sduNum(x), path = svc ? c : Studio.obj.path.join('/');
    // (one of a Rig's own body (instances.js RIG_BODY); that, a part of it: as big as it is, and where its Motor6D has it)
    const own = svc ? null : Inst.std(ob.v, Studio.obj.path), limb = !!own && c === 'Part';
    for (const [key, ty, op] of S.p) {
      if ((U.hide && U.hide.includes(key)) || (limb && SDU_LIMB_HIDE.includes(key))) continue;
      const L = instLabel(c, key);
      if (limb && (key === 'sz' || (key === 'ori' && own.i !== 'HumanoidRootPart'))) { push(L[1], row(L[0], `<span class="sdq-ro sd-sel-all">${k[key].map(x => ns(key === 'sz' ? x * SD_STUD : x)).join(', ')}</span>`, key === 'sz' ? 'In studs. A body\'s parts are as big as they are (read-only)' : 'As its Motor6D has it: turn that one\'s C0 (read-only)')); continue; }
      let label = L[0], tip = L[2] || '', v = k[key], html;
      if (limb && key === 'pos') tip = 'In studs. All of the Rig goes there with it, as it hangs together by its Motor6Ds';
      else if (limb && key === 'ori') tip = 'Which way the Rig faces: Y. It stays upright';
      if (c === 'ProximityPrompt' && key === 'arg') {           // (its Target: only for an Action that has one)
        const A = INST_ARG[k.act];
        if (!A) continue;
        label = A[0]; tip = A[1];
      }
      const m = len.includes(key) ? SD_STUD : 1, f = 'o:' + key;
      if (ty === 'src') { push(L[1], row(label, `<button class="sd-tg ic" data-sd="script">${sduSvg(U.ic)}Open${v ? ` (${v.split('\n').length} lines)` : ''}</button>`, 'Its Lua: double-click its row in the Explorer opens it too')); continue; }
      if (ty === 'num') { const sl = sduSlide(c, label, f, v * m, [op[0] * m, op[1] * m, op[2]]); html = numIn(f, v * m, sl ? 'hs' : '') + sl; }
      // (what's in a ViewportFrame or a Model isn't in the 3D view to click: picked from a list)
      else if (ty === 'ref' && (c === 'ViewportFrame' || c === 'Model')) { const L2 = this.refList(ob, k, key), cur = L2.some(x => x[0] === v) ? v : ''; html = opt(f, [['', 'None']].concat(L2.map(([i, n]) => [i, escapeHtml(n)])), cur === '' ? null : cur); }
      else if (ty === 'ref') html = this.refIn(f, svc ? v : Studio.refFull(Studio.obj.id, v));
      else if (ty === 'mat') html = opt(f, SD_MATS.map(([mk, n]) => [mk, escapeHtml(n)]), v);
      else if (ty === 'bool') html = ck(f, v === true);
      else if (ty === 'col') html = `<input type="color" data-f="${f}" value="${v}"><span class="sdq-cv">[${new THREE.Color(v).toArray().map(x => Math.round(x * 255)).join(', ')}]</span>`;
      else if (ty === 'enum') html = opt(f, L[3] || op.map(x => [x, x[0].toUpperCase() + x.slice(1)]), v);
      else if (ty === 'text') html = `<input class="sd-t" data-f="${f}" maxlength="${op}" value="${escapeHtml(v)}" spellcheck="false">`;
      else if (ty === 'img') html = `<button class="sd-imgb" data-sd="m-img" data-f="${f}" data-cur="${v}" title="Pick a picture, or upload one">${sduImg(v)}<span>${v === 'none' ? 'None' : INST_IMAGES[v] ? v[0].toUpperCase() + v.slice(1) : this.texName(v)}</span>${sduSvg('chev')}</button>`;
      else if (ty === 'u2' || ty === 'ud') {
        // (Roblox's UDim2 {XScale, XOffset},{YScale, YOffset} (a UDim: Scale, Offset), typed as it shows; its ▸: each on its own)
        const ek = path + ':' + key, open = this.uexp.has(ek);
        const txt = ty === 'u2' ? `{${ns(v[0])}, ${ns(v[1])}},{${ns(v[2])}, ${ns(v[3])}}` : `${ns(v[0])}, ${ns(v[1])}`;
        html = `<i class="sd-ux${open ? ' open' : ''}" data-sd="uexp" data-k="${ek}">${sduSvg('chevR')}</i><input class="sd-t" data-f="${f}" value="${txt}" spellcheck="false">`;
        push(L[1], row(label, html, tip || (ty === 'u2' ? 'Scale (0 to 1 of what it\'s in) and Offset (pixels), X then Y. One number: 1 or less is Scale, more is Offset, both ways' : 'Scale and Offset (pixels). One number: 1 or less is Scale, more is Offset')));
        if (open) {
          const sub = ty === 'u2' ? [['X Scale', 0], ['X Offset', 1], ['Y Scale', 2], ['Y Offset', 3]] : [['Scale', 0], ['Offset', 1]];
          for (const [n2, i] of sub) push(L[1], `<div class="sdq-r sub"><span>${n2}</span><div>${numIn(`${f}:${i}`, v[i])}</div></div>`);
        }
        continue;
      } else if (ty === 'tags') html = `<input class="sd-t" data-f="${f}" value="${escapeHtml(v.join(', '))}" placeholder="Add a tag (commas between)" spellcheck="false">`;
      else if (ty === 'cseq' || ty === 'nseq') {
        const txt = v.map(([t2, x]) => `${ns(t2)} ${ty === 'cseq' ? x : ns(x)}`).join(', ');
        const bar = ty === 'cseq' ? `linear-gradient(90deg, ${v.map(([t2, x]) => `${x} ${t2 * 100}%`).join(', ')})` : `linear-gradient(90deg, ${v.map(([t2, x]) => `rgba(255,255,255,${1 - x}) ${t2 * 100}%`).join(', ')})`;
        html = `<i class="sd-seq" style="background:${bar}"></i><input class="sd-t" data-f="${f}" value="${escapeHtml(txt)}" spellcheck="false">`;
      } else if (ty === 'attrs') {
        // (Roblox's Attributes: each its own row, its value as its type is; + Add Attribute)
        push('Attributes', this.attrRows(v, f, h));
        continue;
      } else if (ty === 'v2' || ty === 'v3') {
        const ek = path + ':' + key, open = this.uexp.has(ek);
        html = `<i class="sd-ux${open ? ' open' : ''}" data-sd="uexp" data-k="${ek}">${sduSvg('chevR')}</i><input class="sd-t sd-vec" data-f="${f}" value="${v.map(x => ns(x * m)).join(', ')}" spellcheck="false">`;
        push(L[1], row(label, html, tip));
        if (open) v.forEach((x, i) => push(L[1], `<div class="sdq-r sub"><span>${'XYZ'[i]}</span><div>${numIn(`${f}:${i}`, x * m)}</div></div>`));
        continue;
      } else html = v.map((x, i) => numIn(`${f}:${i}`, x * m)).join('');
      push(L[1], row(label, html, tip));
    }
    // (Lighting's TimeOfDay, as Roblox's: its ClockTime, "14:30:00")
    if (c === 'Lighting') {
      const s = Math.round(k.ti * 3600), p2 = n => String(n).padStart(2, '0');
      push('Data', row('TimeOfDay', `<input class="sd-t" data-f="o:tod" maxlength="8" value="${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}" spellcheck="false">`, 'The ClockTime, as a clock: hours, minutes, seconds'));
    }
    // (Roblox's read-only ones: where it is and how big on its GUI, a text's own; GuiState)
    const info = svc ? null : Inst.info(ob.v, Studio.obj.path);
    if (info && info.r) {
      push('Data', row('AbsolutePosition', ro(`${Math.round(info.r.x)}, ${Math.round(info.r.y)}`), 'Where it is on its GUI, in pixels (read-only)')
        + row('AbsoluteRotation', ro(ns(info.r.rot || 0)), 'Read-only') + row('AbsoluteSize', ro(`${Math.round(info.r.w)}, ${Math.round(info.r.h)}`), 'How big it is on its GUI, in pixels (read-only)'));
    }
    if (info && info.content !== undefined && INST_TEXTS.includes(c)) {
      push('Text', row('ContentText', ro(info.content.slice(0, 60) || ' '), 'The text without its RichText tags (read-only)')
        + row('TextBounds', ro((info.bounds || [0, 0]).map(x => Math.round(x)).join(', ')), 'How big the text is, in pixels (read-only)') + row('TextFits', ro(info.fits ? 'true' : 'false'), 'Read-only'));
    }
    // (a weld's Active, as Roblox's, read-only: is it holding them)
    if (S.t === 'weld') push('Behavior', row('Active', ro(Welds.active(Object.assign({}, k, { p0: Studio.refFull(Studio.obj.id, k.p0), p1: Studio.refFull(Studio.obj.id, k.p1) }), r => sdIsPart(Studio.valOf(r))) ? 'true' : 'false'), 'Is it holding two parts together: Enabled, with a Part0 and a Part1 that are there (read-only)'));
    // (a Rig's Humanoid: what the Rig's own Properties show of it too, rigProps; its body's R15)
    if (c === 'Humanoid' && sdIsRig(ob.v)) {
      const R = SD_RIGS[ob.v.rg], hp = x => (x === 'inf' ? 'inf' : ns(x));
      push('Data', row('DisplayName', `<input class="sd-t" data-f="rg:dn" maxlength="32" value="${escapeHtml(ob.v.dn || '')}" placeholder="${escapeHtml(sduNameOf(ob.v))}">`, 'The name over its head (empty: its Model\'s Name)') + row('RigType', ro('R15'), 'What its body is: fifteen parts and its HumanoidRootPart (read-only)'));
      push('Game', row('Health', `<input class="sd-t" data-f="rg:hp" value="${hp(ob.v.hp !== undefined ? ob.v.hp : R.hp)}" spellcheck="false">`, 'A number, or inf: it never goes down') + row('MaxHealth', `<input class="sd-t" data-f="rg:mhp" value="${hp(ob.v.mhp !== undefined ? ob.v.mhp : R.mhp)}" spellcheck="false">`, 'A number, or inf'));
    }
    if (S.t === 'obj') push('State', row('GuiState', ro('Idle'), 'Read-only (Idle, Hover, Press... as a player uses it)'));
    // (an Attachment's read-only ones, as Roblox's: where it is in the world, which ways its Axis and SecondaryAxis point)
    const ab = c === 'Attachment' ? Studio.attBase(ob.v, Studio.obj.id, Studio.obj.path) : null;
    if (ab) {
      const q = ab.q, w = instAttPos(k, ab.p, q, new THREE.Vector3()), qa = q.clone().multiply(instQuat(k.ori));
      const e = new THREE.Euler().setFromQuaternion(qa, 'YXZ'), D = 180 / Math.PI, f3 = a => a.map(x => ns(Math.abs(x) < 5e-4 ? 0 : x)).join(', ');
      push('Data', row('WorldPosition', `<span class="sdq-ro sd-sel-all">${f3([w.x, w.y, w.z].map(x => x * SD_STUD))}</span>`, 'Where it is in the world, in studs (read-only)')
        + row('WorldOrientation', `<span class="sdq-ro sd-sel-all">${f3([e.x * D, e.y * D, e.z * D])}</span>`, 'Read-only')
        + row('Axis', `<span class="sdq-ro sd-sel-all">${f3(SD_AX[0].clone().applyQuaternion(qa).toArray())}</span>`, 'Its X in the world (read-only)')
        + row('SecondaryAxis', `<span class="sdq-ro sd-sel-all">${f3(SD_AX[1].clone().applyQuaternion(qa).toArray())}</span>`, 'Its Y in the world (read-only)'));
    }
    const where = svc ? (c === 'StarterPlayerScripts' || c === 'StarterCharacterScripts' ? 'StarterPlayer' : 'game') : ob.gui ? ob.gui.n || ob.gui.c : sdIsPart(ob.v) ? ob.v[10] || 'its part' : sduNameOf(ob.v);
    let out = `<div class="sdq-t">${sduSvg(U.ic)}${escapeHtml(k.n || c)} <small>${svc ? 'a service' : `${c} in ${escapeHtml(where)}`}</small></div>`;
    const more = svc ? 0 : (Studio.objs || []).length;
    if (more) out += `<div class="sd-hint">and ${more} more selected: a change here goes to every ${c} selected; Delete, Ctrl+C and Ctrl+D take them all.</div>`;
    const data = row('Name', svc || own ? ro(own ? own.n : c) : `<input class="sd-t" data-f="o:n" maxlength="64" value="${escapeHtml(k.n || '')}" placeholder="${c}">`) + row('ClassName', ro(c)) + row('Parent', ro(where)) + (groups.Data || []).join('');
    const names = SDU_OBJ_ORDER.concat(Object.keys(groups).filter(g => !SDU_OBJ_ORDER.includes(g) && g !== 'Tags' && g !== 'Attributes'), ['Tags', 'Attributes']);
    for (const g of names) {
      if (g === 'Data') out += cat('o-Data', 'Data', data);
      else if (groups[g]) out += cat('o-' + g, g, groups[g].join(''));
    }
    if (c === 'ViewportFrame' || (c === 'Camera' && ob.chain && ob.chain.some(x => x.c === 'ViewportFrame'))) out += `<button class="sd-wide" data-sd="fit3d" title="Its Camera put where all that's in it shows">${sduSvg('eye')}Fit the Camera to what's in it</button>`;
    if (instHolds(c)) out += `<button class="sd-wide" data-sd="m-obj" data-id="${svc ? ob.id : Studio.obj.id}" data-p="${svc ? '' : path}">${sduSvg('plus')}Insert Object in it</button>`;
    out += `<div class="sd-hint">${limb ? 'One of the Rig\'s body: moved, all of the Rig goes with it. Alt+click selects one in the 3D view' : escapeHtml(U.tip)}.${svc || own ? '' : ' Delete takes it out; Ctrl+C, Ctrl+V, Ctrl+D copy it; F2 renames it.'}</div>`;
    return out;
  },
  /** Properties for rigs (all that's selected): Roblox's Rig is a Model with a Humanoid: its Name, the Humanoid's DisplayName,
      Health and MaxHealth (a number, or "inf": their ask, 2026-12-21), RespawnTime, Body Colors, where it stands */
  rigProps(R, h) {
    const { numIn, row, cat, opt, same, stud, vec } = h, one = R.length === 1 ? R[0] : null, kind = same(R, r => r.rg);
    const hpOf = r => (r.hp !== undefined ? r.hp : SD_RIGS[r.rg].hp), mhpOf = r => (r.mhp !== undefined ? r.mhp : SD_RIGS[r.rg].mhp);
    const hpTxt = x => (x === '' ? '' : x === 'inf' ? 'inf' : sduNum(x)), col = i => same(R, r => (r.c || SD_RIGS[r.rg].c)[i]);
    const yaw = same(R, r => Math.round(r.yaw * 180 / Math.PI));
    let html = `<div class="sdq-t">${sduSvg(kind ? SD_RIGS[kind].ic : 'rig')}${one ? escapeHtml(one.n || SD_RIGS[one.rg].n) : R.length + ' selected'} <small>${kind ? SD_RIGS[kind].n : 'Rigs'}</small></div>`;
    html += cat('data', 'Data', row('Name', `<input class="sd-t" data-f="rg:n" maxlength="32" value="${escapeHtml(same(R, r => r.n || ''))}" placeholder="${kind ? SD_RIGS[kind].n : '—'}">`)
      + row('ClassName', '<span class="sdq-ro">Model</span>')
      + row('PrimaryPart', '<span class="sdq-ro">HumanoidRootPart</span>' + (one ? `<button class="sd-adel" data-sd="refgo" data-id="${Studio.sel[0]}/HumanoidRootPart" title="Select it">${sduSvg('select')}</button>` : ''), 'What says where the Model is, as every character\'s (read-only)')
      + row('Rig', opt('rg:rg', [['d', 'DPS Rig'], ['n', 'Rig']], kind), 'A DPS Rig shows over its head, while it is being hit, the damage it takes a second (DPS) and all it has taken (Total). Its bar runs out in 3 seconds: then they start again'));
    html += cat('hum', 'Humanoid', row('DisplayName', `<input class="sd-t" data-f="rg:dn" maxlength="32" value="${escapeHtml(same(R, r => r.dn || ''))}" placeholder="its Name">`, 'The name over its head (empty: its Name)')
      + row('Health', `<input class="sd-t" data-f="rg:hp" value="${hpTxt(same(R, hpOf))}" placeholder="—" spellcheck="false">`, 'A number, or inf: it never goes down (MaxHealth goes inf with it). Never more than MaxHealth, as Roblox\'s')
      + row('MaxHealth', `<input class="sd-t" data-f="rg:mhp" value="${hpTxt(same(R, mhpOf))}" placeholder="—" spellcheck="false">`, 'A number, or inf')
      + row('RespawnTime', numIn('rg:rs', same(R, r => (r.rs !== undefined ? r.rs : SD_RIG_RS))), 'Seconds till it stands again, full, once it\'s down (0: it stays down)'));
    html += cat('look', 'Body Colors', row('Skin', `<input type="color" data-f="rg:c0" value="${col(0) || '#a3a2a5'}">`, 'Its Head and its hands')
      + row('Shirt', `<input type="color" data-f="rg:c1" value="${col(1) || '#a3a2a5'}">`, 'Its torso and its arms') + row('Pants', `<input type="color" data-f="rg:c2" value="${col(2) || '#a3a2a5'}">`, 'Its legs. (Its Body Colors in the Explorer: each arm and leg by itself)'));
    html += cat('xf', 'Transform', vec('Position', ['px', 'py', 'pz'], [stud(same(R, r => r.x)), stud(same(R, sduAtY)), stud(same(R, r => r.z))], 'Where its HumanoidRootPart is, in studs: X, Y, Z. Its feet are 3 studs under that')
      + row('Orientation', `${numIn('yaw', yaw)}<b>°</b>`, 'Which way it faces: degrees round Y'));
    if (one) html += `<button class="sd-wide" data-sd="m-obj" data-id="${Studio.sel[0]}" data-p="">${sduSvg('plus')}Insert Object in it</button>`;
    html += this.markRows(R, h);
    html += `<div class="sd-hint">A Model made as Roblox's characters are (R15): its parts, held together by Motor6Ds, a Humanoid and Body Colors are in it (the Explorer; Alt+click picks one of its parts). To shoot at, in the lobby, the Shooting Range and a test (not in a match). Move and Rotate move it; it doesn't scale.</div>`;
    return html;
  },
  /** a rig's property typed (Properties' rg:...) */
  changeRig(k, t, num) {
    const def = (v, f) => (v[f] !== undefined ? v[f] : SD_RIGS[v.rg][f]);
    if (k === 'n' || k === 'dn') {
      const n = t.value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 32);
      Studio.edit(v => { if (!sdIsRig(v)) return v; if (n) v[k] = n; else delete v[k]; return v; });
      this.renderExplorer(); return;
    }
    if (k === 'rg') { Studio.edit(v => (sdIsRig(v) ? Object.assign(v, { rg: t.value === 'd' ? 'd' : 'n' }) : v)); return; }
    if (k === 'hp' || k === 'mhp') {
      const s = t.value.trim().toLowerCase();
      let x = /^(inf|infinity|math\.huge|\u221e)$/.test(s) ? 'inf' : parseFloat(s);
      if (x !== 'inf' && !Number.isFinite(x)) { this.renderProps(true); return; }
      if (x !== 'inf') x = Math.round(clamp(x, 0, 1e6) * 100) / 100;
      Studio.edit(v => {
        if (!sdIsRig(v)) return v;
        v[k] = x;
        if (k === 'hp' && x === 'inf') v.mhp = 'inf';         // (Health inf: it can't go down, whatever MaxHealth was)
        // (Roblox's Humanoid: Health never more than MaxHealth)
        if (sdHp(def(v, 'hp'), 100) > sdHp(def(v, 'mhp'), 100)) v.hp = def(v, 'mhp');
        return v;
      });
      this.renderProps(true); return;
    }
    if (k === 'rs') { const n = num(); if (n === null) { this.renderProps(true); return; } const x = Math.round(clamp(n, 0, 60) * 10) / 10; Studio.edit(v => { if (!sdIsRig(v)) return v; if (x === SD_RIG_RS) delete v.rs; else v.rs = x; return v; }); return; }
    if (k[0] === 'c') {
      const i = +k[1], c = t.value.toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(c)) return;
      Studio.edit(v => { if (!sdIsRig(v)) return v; const l = (v.c || SD_RIGS[v.rg].c).slice(); l[i] = c; v.c = l; return v; });
    }
  },
  /** Attributes as Properties shows them (an object's; a part's, a Model's: markRows): a row each, its value as its type is ({ mix }: not the
      same on everything selected), and + Add */
  attrRows(v, f, { ck, numIn }) {
    return Object.entries(v).map(([an, x0]) => {
      const af = `${f}:${an}`, mix = !!x0 && x0.mix !== undefined, x = mix ? x0.mix : x0;
      const inp = typeof x === 'boolean' ? ck(af, mix ? '' : x) : typeof x === 'number' ? numIn(af, mix ? '' : x)
        : x && x.c ? `<input type="color" data-f="${af}" value="${x.c}">` : `<input class="sd-t" data-f="${af}" value="${mix ? '' : x && x.v ? x.v.map(sduNum).join(', ') : escapeHtml(x)}"${mix ? ' placeholder="—"' : ''} maxlength="200" spellcheck="false">`;
      return `<div class="sdq-r" title="${escapeHtml(an)}"><span><u>${escapeHtml(an)}</u></span><div>${inp}<button class="sd-adel" data-sd="attrdel" data-n="${escapeHtml(an)}" title="Delete it">${sduSvg('x')}</button></div></div>`;
    }).join('') + `<div class="sd-aadd"><input class="sd-t sd-an" maxlength="50" placeholder="Name" spellcheck="false"><select class="sd-sel sd-aty"><option value="s">string</option><option value="n">number</option><option value="b">boolean</option><option value="c">Color3</option><option value="v">Vector3</option></select><button class="sd-tg" data-sd="attradd">${sduSvg('plus')}Add</button></div>`;
  },
  /** an attribute's value as it's typed in its field (cur: what it is now, for its type). undefined: not one */
  attrTyped(cur, t, num) {
    if (typeof cur === 'boolean') return t.checked;
    if (typeof cur === 'number') { const n = num(); return n === null ? undefined : n; }
    if (cur && cur.c) return { c: t.value.toLowerCase() };
    if (cur && cur.v) { const a = (t.value.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) || []).map(Number); return a.length === 3 ? { v: a } : undefined; }
    return t.value;
  },
  /** Tags and Attributes of parts, Models, Folders and Rigs, as Roblox Studio has on everything (a script's CollectionService and
      GetAttribute; until 2026-12-23 only the objects in them had any): those all of vals have */
  markRows(vals, h) {
    const M = vals.map(v => (sdIsPart(v) ? sdProps(v) : v)), ty = x => (x && typeof x === 'object' ? (x.c ? 'c' : 'v') : typeof x), A = {};
    const tags = (M[0].tags || []).filter(t => M.every(m => (m.tags || []).includes(t)));
    for (const [k, x] of Object.entries(M[0].attrs || {})) if (M.every(m => m.attrs && m.attrs[k] !== undefined && ty(m.attrs[k]) === ty(x))) A[k] = M.every(m => JSON.stringify(m.attrs[k]) === JSON.stringify(x)) ? x : { mix: x };
    this.marksNow = { tags, attrs: A };
    return h.cat('tags', 'Tags', h.row('Tags', `<input class="sd-t" data-f="mk:tags" value="${escapeHtml(tags.join(', '))}" placeholder="Add a tag (commas between)" spellcheck="false">`, 'What a script finds it by: CollectionService:GetTagged'))
      + h.cat('attrs', 'Attributes', this.attrRows(A, 'mk:attrs', h));
  },
  /** f: { tags, attrs } of one → what they are now; for everything selected, one Undo */
  editMarks(f) {
    const ch = [];
    for (const id of Studio.sel) {
      const v = Studio.view.get(id);
      if (!v || sdIsStart(v) || sdIsSvc(v)) continue;
      const m = sdIsPart(v) ? sdProps(v) : v, n = sdWithMarks(v, f({ tags: (m.tags || []).slice(), attrs: Object.assign({}, m.attrs) }));
      if (JSON.stringify(n) !== JSON.stringify(v)) ch.push([id, n]);
    }
    if (ch.length) Studio.put(ch);
    this.renderProps(true);
  },
  /** one of them typed (Properties' mk:...). The tags one has that the others haven't stay */
  changeMarks(k, t, num) {
    const was = this.marksNow || { tags: [], attrs: {} };
    if (k === 'tags') {
      const now = t.value.split(',').map(x => x.trim()).filter(Boolean);
      this.editMarks(m => { m.tags = m.tags.filter(x => !was.tags.includes(x) || now.includes(x)).concat(now.filter(x => !m.tags.includes(x))); return m; });
      return;
    }
    const an = k.slice(6), c0 = was.attrs[an], x = c0 === undefined ? undefined : this.attrTyped(c0 && c0.mix !== undefined ? c0.mix : c0, t, num);
    if (x === undefined) this.renderProps(true); else this.editMarks(m => { m.attrs[an] = x; return m; });
  },
  /** Attributes' + Add: a new one by the name typed, its type's empty value */
  addAttr(b) {
    const box = b.closest('.sd-aadd'), n = box.querySelector('.sd-an').value.trim(), ty = box.querySelector('.sd-aty').value;
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,49}$/.test(n) || /^RBX/i.test(n)) { UI.toast('An attribute\'s name: letters, digits and _, not starting with a digit (nor RBX).'); return; }
    const val = { s: '', n: 0, b: false, c: { c: '#ffffff' }, v: { v: [0, 0, 0] } }[ty];
    if (!Studio.objNow() && !Studio.svcNow()) { this.editMarks(m => { if (m.attrs[n] === undefined && Object.keys(m.attrs).length < 32) m.attrs[n] = val; return m; }); return; }
    Studio.editObj(k => { const a = Object.assign({}, k.attrs || {}); if (a[n] === undefined && Object.keys(a).length < 32) a[n] = val; k.attrs = a; return k; });
    this.renderProps(true);
  },

  // ---------------------------------------------------------------- textures (their ask, 2026-12-21: "add Textures ... so I can
  // upload my own textures"): an Image property's ▼, the game's pictures and the ones uploaded (server.js texup)
  imgMenuHtml(cur) {
    const b = (v, html, n, del) => `<button class="sd-imgo${v === cur ? ' on' : ''}" data-sd="img" data-v="${v}" title="${escapeHtml(n)}">${html}<span>${escapeHtml(n)}</span>${del ? `<i class="sd-tdel" data-sd="texdel" data-v="${v}" title="Take it off this list (maps that use it keep it)">${sduSvg('x')}</i>` : ''}</button>`;
    const up = this.texList, mine = (up || []).map(e => b(e.id, sduImg(e.id), e.n, true)).join('');
    return '<div class="sd-mh">The game\'s</div><div class="sd-imgs">' + b('none', '<i class="sd-imgn"></i>', 'None') + INST_IMG_NAMES.map(n => b(n, sduImg(n), n[0].toUpperCase() + n.slice(1))).join('') + '</div>'
      + `<div class="sd-mh">Uploaded <small>by the Owner and admins</small></div>${up === undefined || up === null ? '<div class="sd-hn">Loading…</div>' : mine ? `<div class="sd-imgs">${mine}</div>` : '<div class="sd-hn">None yet.</div>'}`
      + `<div class="sd-upr"><button class="sd-wide" data-sd="imgup">${sduSvg('upload')}Upload a picture…</button><input type="file" class="sd-upf" data-f="upf" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" hidden></div>`
      + '<div class="sd-hn">PNG, JPEG or WebP: made at most 1024 pixels a side. A Texture repeats it (StudsPerTile), a Decal stretches it over the face.</div>';
  },
  /** an uploaded picture's name (its id: the list's, or a short id) */
  texName(id) { const e = (this.texList || []).find(x => x.id === id); return e ? e.n : 'Uploaded ' + String(id).slice(0, 6); },
  async loadTex() {
    this.texList = null;
    const r = await api('POST', 'texlist', { token: Account.token });
    this.texList = r && r.ok && Array.isArray(r.list) ? r.list : [];
    this.refreshImgMenu();
    this.renderProps(true);
  },
  refreshImgMenu() {
    const m = this.menu;
    if (m && m.dataset.k === 'm-img') { const cur = m.querySelector('.sd-imgo.on'); m.innerHTML = this.imgMenuHtml(cur ? cur.dataset.v : 'none'); }
  },
  /** the picture picked for an object's Image property (f: 'o:key') */
  setImg(f, v) {
    const key = f.split(':')[1];
    Studio.editObj(k => { k[key] = v; return k; });
    this.renderProps(true);
  },
  /** a picture from this computer: made at most SDU_TEX_PX a side (a PNG if it fits, else WebP, else JPEG), up to the server,
      then the property it was picked for (f) set to it */
  async uploadTex(file, f) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { this.flash('That isn\'t a picture: PNG, JPEG or WebP.', 'err'); return; }
    this.flash(`Uploading ${file.name}…`);
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('bad')); i.src = url; });
      let k = Math.min(1, SDU_TEX_PX / Math.max(img.naturalWidth, img.naturalHeight)), d = null, w = 0, h = 0;
      for (let tries = 0; tries < 6 && !d; tries++, k *= 0.75) {
        w = Math.max(1, Math.round(img.naturalWidth * k)); h = Math.max(1, Math.round(img.naturalHeight * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        for (const [t, q] of [['image/png'], ['image/webp', 0.9], ['image/jpeg', 0.85]]) {
          const s = cv.toDataURL(t, q);
          if (s.startsWith('data:' + t) && s.length * 0.75 <= SDU_TEX_MAX) { d = s; break; }
        }
      }
      if (!d) { this.flash('That picture is too big to upload.', 'err'); return; }
      const r = await api('POST', 'texup', { token: Account.token, d, n: file.name, w, h });
      if (!r || !r.ok) { this.flash(r && r.error ? r.error : 'Couldn\'t upload it: try again.', 'err'); return; }
      this.texList = r.list || this.texList;
      if (f && f.startsWith('o:')) this.setImg(f, r.id);
      this.flash(`Uploaded ${file.name} (${w} × ${h}).`, 'ok');
    } catch (e) { this.flash('Couldn\'t read that picture.', 'err'); }
    finally { URL.revokeObjectURL(url); }
  },
  async delTex(id) {
    const r = await api('POST', 'texdel', { token: Account.token, id });
    if (r && r.ok) { this.texList = r.list; this.refreshImgMenu(); }
  },
  /** an uploaded picture has come (instances.js Inst.image): Properties' little pictures are there now */
  onImage() { if (Studio.on && Studio.objNow() && !this.typing()) this.renderProps(true); },

  // ---------------------------------------------------------------- Toolbox (down the left, as Roblox Studio's)
  renderToolbox() {
    const box = this.P && this.P.toolbox.querySelector('.sd-tbx');
    if (!box) return;
    const q = this.tq || '', has = n => !q || n.toLowerCase().includes(q);
    // (a class's name breaks between its words: "Proximity" over "Prompt", not cut short)
    const br = n => escapeHtml(n).replace(/([a-z])(?=[A-Z])/g, '$1<wbr>').replace(/^UI(?=[A-Z])/, 'UI<wbr>');
    const tile = (k, n, ic, extra) => (has(n) ? `<button class="sd-tt" data-sd="ins" data-k="${k}" title="Insert ${escapeHtml(n)}">${ic}<span>${br(n)}</span>${extra || ''}</button>` : '');
    const sec = (n, body) => (body ? `<div class="sd-mh">${n}</div><div class="sd-tts">${body}</div>` : '');
    const groups = {};
    for (const [k, t] of Object.entries(SD_INSERT)) groups[t.g] = (groups[t.g] || '') + tile(k, t.n, sduSvg(t.ic));
    let h = Object.entries(groups).map(([g, b]) => sec(g, b)).join('');
    h += sec('Starts', Object.entries(SD_SIDES).map(([k, s]) => tile(k, s.n, `<i class="sd-dot" style="background:${s.c}"></i>`)).join(''));
    h += sec('Group', Object.values(SD_GROUPS).map(g => tile(g.ic, g.n, sduSvg(g.ic))).join(''));
    h += sec('Rigs', ['rigd', 'rign'].map(k => tile(k, SD_RIGS[k[3]].n, sduSvg(SD_RIGS[k[3]].ic))).join(''));
    // (Roblox Studio's objects, into what's selected (a GUI object with nothing to go in: a new ScreenGui): instances.js)
    for (const [n, t] of SDU_OBJ_CATS) {
      h += sec(n, Object.keys(INST_SCHEMA).filter(c => INST_SCHEMA[c].t === t && has(c)).map(c => `<button class="sd-tt" data-sd="iui" data-k="${c}" title="${escapeHtml(INST_UI[c].tip)}: into what's selected">${sduSvg(INST_UI[c].ic)}<span>${br(c)}</span></button>`).join(''));
    }
    const mats = MAT_LIST.filter(m => has(m.n)).map(m => `<button class="sd-mat" data-sd="tmat" data-k="${m.k}" data-n="${escapeHtml(m.n.toLowerCase())}" title="${escapeHtml(m.n)}: on what's selected">`
      + `<img alt="" data-mk="${m.k}"${this.matPics[m.k] ? ` src="${this.matPics[m.k]}"` : ''}><span>${escapeHtml(m.n)}</span></button>`).join('');
    if (mats) h += `<div class="sd-mh">Materials <small>on what's selected</small></div><div class="sd-mats">${mats}</div>`;
    box.innerHTML = h || '<div class="sd-hn">Nothing called that.</div>';
    this.fillMatPics(box);
  },

  // ---------------------------------------------------------------- Output
  /** a line in Output (kind: '' what happened, ok, warn, err, info, pr a script's print). at: the script and the line it's from ({ id, path,
      line, src: who said it, 'Server - Script:3' }): a click on it goes there, as Roblox Studio's. The same one again straight after: counted on it (x2, x3...) */
  out(text, kind, at) {
    const d = new Date(), L = this.outLines[this.outLines.length - 1], s = String(text);
    if (L && at && L.at && L.text === s && L.k === (kind || '') && L.at.line === at.line && L.at.src === at.src) { L.n = (L.n || 1) + 1; L.t = d.toLocaleTimeString('en-GB'); this.outSoon(); return; }
    this.outLines.push({ t: d.toLocaleTimeString('en-GB'), text: s, k: kind || '', at: at || null });
    if (this.outLines.length > SDU_OUT_MAX) this.outLines.splice(0, this.outLines.length - SDU_OUT_MAX);
    if (at) this.outSoon(); else this.renderOutput();
  },
  /** (a script may print thousands of lines: drawn once a frame) */
  outSoon() { if (!this.outT) this.outT = requestAnimationFrame(() => { this.outT = 0; this.renderOutput(); }); },
  renderOutput() {
    const box = this.P && this.P.output.querySelector('.sd-ol');
    if (!box) return;
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
    box.innerHTML = this.outLines.map((l, i) => `<div class="sd-oln ${l.k}${l.at && l.at.id ? ' sd-lnk' : ''}"${l.at && l.at.id ? ` data-sd="oline" data-i="${i}" title="Go to line ${l.at.line}"` : ''}><b>${l.t}</b><span>${escapeHtml(l.text)}${l.n > 1 ? ` <i>(x${l.n})</i>` : ''}${l.at && l.at.src ? `<em>${escapeHtml(l.at.src)}</em>` : ''}</span></div>`).join('') || '<div class="sd-hn">Nothing yet.</div>';
    if (end) box.scrollTop = box.scrollHeight;
  },

  // ---------------------------------------------------------------- Team, tags, status
  renderWho() {
    this.renderTop();
    const box = this.P && this.P.team.querySelector('.sd-tml');
    if (box) {
      // (someone's selection changing redraws their row only: the others stay, and nobody pops in again)
      const me = `<div class="sd-tmr me" data-key="me" style="--wc:${Studio.me}"><img src="${UI.headshot(G.player)}" alt=""><span><b>You</b><small>Editing</small></span></div>`;
      redraw(box, me + [...Studio.who.values()].map(w => `<button class="sd-tmr" data-key="${w.id}" data-sd="who" data-id="${w.id}" style="--wc:${w.c}" title="Go to their camera">`
        + `<img src="${UI.headshot({ colors: w.colors })}" alt=""><span><b>${escapeHtml(w.name)}</b><small>Editing · ${(w.sel || []).length ? (w.sel || []).length + ' selected' : 'nothing selected'}</small></span>${sduSvg('eye')}</button>`).join(''));
    }
    this.status();
  },
  makeTag(w) {
    const layer = this.el.querySelector('.sd-tags'), t = document.createElement('div');
    t.className = 'sd-tag';
    t.style.setProperty('--wc', w.c);
    t.textContent = w.name;
    const s = document.createElement('div');
    s.className = 'sd-tag sel';
    s.style.setProperty('--wc', w.c);
    s.textContent = w.name;
    layer.append(t, s);
    w.stag = s;
    const both = { remove() { t.remove(); s.remove(); }, el: t };
    return both;
  },
  /** the others' names over their cameras and over what they've selected */
  placeTags() {
    const v = Studio._v, z = UI.scale || 1, cam = World.camera;
    const put = (el, x, y, z3) => {
      v.set(x, y, z3).project(cam);
      const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      el.style.display = on ? '' : 'none';
      if (on) el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth / z).toFixed(1)}px, ${((1 - v.y) / 2 * innerHeight / z).toFixed(1)}px) translate(-50%, -100%)`;
    };
    for (const w of Studio.who.values()) {
      if (!w.tag) continue;
      if (w.at && w.mesh.visible) put(w.tag.el, w.at.x, w.at.y + 0.8, w.at.z); else w.tag.el.style.display = 'none';
      const bx = w.sel && w.sel.length ? Studio.boxOf(w.sel) : null;
      if (bx) put(w.stag, bx.c.x, bx.hi.y + 0.3, bx.c.z); else w.stag.style.display = 'none';
    }
    // (the touch pad and the hints follow the control scheme: a phone's, or a mouse's)
    if (this.touchOn !== (Input.scheme === 'touch')) this.touch();
  },
  /** a question in the middle of the screen: Cancel, or ok (fn) */
  ask(text, ok, fn, danger) {
    const box = document.createElement('div');
    box.className = 'sd-ask';
    box.innerHTML = `<div class="sd-askb"><div class="sd-askt">${escapeHtml(text)}</div><div class="sd-askr"><button class="sd-ab">Cancel</button><button class="sd-ab go${danger ? ' no' : ''}">${escapeHtml(ok)}</button></div></div>`;
    const close = () => { box.classList.add('out'); setTimeout(() => box.remove(), 150); };
    box.querySelector('.sd-ab').onclick = () => { close(); Sfx.play('click', 0.4); };
    box.querySelector('.sd-ab.go').onclick = () => { close(); fn(); };
    box.addEventListener('click', e => { if (e.target === box) close(); });
    box.addEventListener('keydown', e => e.stopPropagation());
    document.body.appendChild(box);
    Sfx.play('click', 0.5);
  },
  toastWho(w, what) { UI.toast(`${w.name} ${what} the edit.`); this.out(`${w.name} ${what} the edit.`, what === 'joined' ? 'ok' : ''); },
  // ---------------------------------------------------------------- Team Create's chat (Roblox Studio's: the Team Create panel)
  sendChat(inp) {
    const t = inp.value.trim();
    if (!t) return;
    inp.value = '';
    Net.send({ t: 'sd_chat', text: t.slice(0, 200) });
  },
  /** the server: someone's chat line (yours too) */
  onChat(m) {
    if (!Studio.on) return;
    this.chat.push({ id: m.id, name: String(m.name || ''), c: m.c || '#fff', text: String(m.text || ''), n: this.chatN = (this.chatN || 0) + 1 });
    if (this.chat.length > 100) this.chat.shift();
    this.renderChat();
    if (m.id !== Net.id && !SdDock.isOpen('team')) { UI.toast(`${m.name}: ${m.text}`); this.out(`${m.name}: ${m.text}`); }
    Sfx.play('click', 0.25);
  },
  renderChat() {
    const box = this.P && this.P.team.querySelector('.sd-cl2');
    if (!box) return;
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
    // (only the new line comes in)
    redraw(box, this.chat.map(l => `<div class="sd-cm" data-key="c${l.n}" style="--wc:${l.c}"><b>${escapeHtml(l.name)}</b><span>${escapeHtml(l.text)}</span></div>`).join('')
      || '<div class="sd-hn" data-key="none">Nothing said yet. Everyone with this map open sees what you say here.</div>');
    if (end) box.scrollTop = box.scrollHeight;
  },
  /** something to tell: a toast, and a line in Output (kind: err for what went wrong) */
  flash(text, kind) { if (!Studio.on) { UI.toast(text); return; } this.note(text, kind); this.out(text, kind); },
  /** something to tell, a while over the foot of the 3D view (UI.toast's while the Studio's open: the game's own is in the HUD,
      which the Studio hides, so a button with nothing to do seemed broken (their "the buttons not working well", 2026-12-22)) */
  note(text, kind) {
    const n = this.el && this.el.querySelector('.sd-note');
    if (!n) return;
    n.textContent = text;
    n.classList.toggle('err', kind === 'err');
    n.classList.add('on');
    clearTimeout(this.noteT);
    this.noteT = setTimeout(() => { if (Studio.want) { n.textContent = Studio.want.say; n.classList.remove('err'); } else n.classList.remove('on'); }, Math.min(7000, 1800 + String(text).length * 45));          // (a part still asked for: what for)
  },
  status() {
    const box = this.el && this.el.querySelector('.sd-stat');
    if (!box || !Studio.on) return;
    if (SdLive.on) { box.innerHTML = SdLive.statusHtml(); return; }
    const n = Studio.who.size + 1;
    box.innerHTML = `<span class="sd-sv${Studio.saved ? '' : ' busy'}">${Studio.saved ? 'Saved' : 'Saving…'}</span><span>${n === 1 ? 'Only you editing' : n + ' editing'}</span>`
      + `<span>${Studio.sel.length ? (Studio.obj ? Studio.objList().length : Studio.sel.length + (Studio.objs || []).length) + ' selected' : 'Nothing selected'}</span><span>Move ${Studio.snap ? sdStud(Studio.snap) + ' studs' : 'off'} · Rotate ${Studio.turnSnap ? Studio.turnSnap + '°' : 'any angle'}${Studio.local ? ' · Local' : ''} · Auto Align ${Studio.autoAlign ? 'on' : 'off'}</span>`
      + (this.touchOn ? '<span class="sd-keys">Drag: look · Left thumb: fly · Two fingers: pinch to fly in and out, slide to move · Tap: select · Tap twice: look at it, or the GUI or Decal on a part</span>'
        : '<span class="sd-keys">Right-drag: look · WASD: fly · Q/E: down/up · Shift: slow · Wheel: in/out · F: look at it · F2: rename · Double-click: the GUI or Decal on a part · Alt+click: a part in a Model · Shift while dragging: no snap · Ctrl on Scale: both sides</span>');
  },
  /** a box being dragged on nothing (null: gone) */
  marquee(x0, y0, x1, y1) {
    const m = this.el && this.el.querySelector('.sd-mq');
    if (!m) return;
    if (x0 === null || x0 === undefined) { m.classList.add('hidden'); return; }
    const z = UI.scale || 1;
    m.classList.remove('hidden');
    Object.assign(m.style, { left: Math.min(x0, x1) / z + 'px', top: Math.min(y0, y1) / z + 'px', width: Math.abs(x1 - x0) / z + 'px', height: Math.abs(y1 - y0) / z + 'px' });
  },
  /** the angle a Rotate drag has turned, by the pointer (deg null: gone) */
  turnTip(deg, x, y) {
    const d = Math.round(deg * 10) / 10;
    this.tipAt(deg === null || deg === undefined ? null : (d > 0 ? '+' : '') + d + '°', x, y);
  },
  /** a word or two by the pointer as something's dragged (null: gone) */
  tipAt(text, x, y) {
    const t = this.el && this.el.querySelector('.sd-tip');
    if (!t) return;
    if (!text) { t.classList.add('hidden'); return; }
    const z = UI.scale || 1;
    t.textContent = text;
    t.style.left = (x / z + 18) + 'px'; t.style.top = (y / z - 30) + 'px';
    t.classList.remove('hidden');
  },
  /** a test begins or ends: the panels stay (their ask, 2026-12-23), on the game that's running (studiolive.js) */
  testing(on) {
    document.body.classList.toggle('sd-testing', on);
    const t = this.el.querySelector('.sd-test');
    if (t) t.classList.toggle('hidden', !on);          // (its Stop: on a touch screen only, index.html; the ribbon and the top have theirs)
    this.closeMenus();
    // (a phone has no room for both: its panels out of the way for the test (View, Show all), back after it)
    if (on ? this.touchOn && !this.panelsHidden : this.hidFor) { this.hidFor = on; this.setPanels(on); }
    this.renderRibbon();
    this.status();
    if (on) this.out('Play test: the Explorer, Properties and the Command Bar are on the game that\'s running. Shift+F5 (Stop) goes back to editing, everything as it was.');
  },

  // ---------------------------------------------------------------- touch (their answer, 2026-12-17: phones too)
  /** the touch pad, the hints and the stick shown as the control scheme is (Input.scheme: touch, or a mouse's) */
  touch() {
    this.touchOn = Input.scheme === 'touch';
    document.body.classList.toggle('sd-touch', this.touchOn);
    if (!this.touchOn && this.panelsHidden) this.setPanels(false);
    this.renderPad();
    this.status();
    this.renderProps(true);
  },
  renderPad() {
    if (!this.el) return;
    this.el.querySelectorAll('[data-tp]').forEach(b => {
      const k = b.dataset.tp;
      b.classList.toggle('on', (k === 'multi' && Studio.tMulti) || (k === 'box' && Studio.tBox) || (k === 'panels' && this.panelsHidden));
    });
  },
  /** a touch pad button down (on: true) or let go */
  tpad(b, on, e) {
    const k = b.dataset.tp;
    if (k === 'up' || k === 'down') {
      if (on) { try { b.setPointerCapture(e.pointerId); } catch (err) { /* (gone) */ } }
      b.classList.toggle('on', on);
      Studio.tUpDown = on ? (k === 'up' ? 1 : -1) : 0;
      return;
    }
    if (on || e.type !== 'pointerup') return;          // (a toggle or a press: on letting go, once)
    if (k === 'multi') Studio.tMulti = !Studio.tMulti;
    else if (k === 'box') Studio.tBox = !Studio.tBox;
    else if (k === 'look') { if (Studio.sel.length) Studio.focus(); else UI.toast('Select something first.'); }
    else if (k === 'panels') this.setPanels(!this.panelsHidden);
    this.renderPad();
    Sfx.play('click', 0.4);
  },
  /** every panel out of the way (a phone's screen is small; View's Hide all), or back */
  setPanels(hide) {
    this.panelsHidden = !!hide;
    document.body.classList.toggle('sd-nopanels', this.panelsHidden);
    this.renderPad();
  },
  /** the fly stick under the left thumb, drawn as the game's (mobile.js drawStick; f null: gone) */
  drawStick(f) {
    const S = this.stk;
    if (!S) return;
    if (!f) { S.el.classList.remove('on'); for (const d of S.dots) { d._a = 0; d.style.opacity = 0; } return; }
    S.el.classList.add('on');
    Mobile.drawStick.call(S, f);
  }
};
