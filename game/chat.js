/* =====================================================================
   chat.js — Roblox-style chat: "/" to type, coloured names, system
   lines, bubbles over heads, a few commands, and chatty bots.
   ===================================================================== */
'use strict';

const BOT_LINES = {
  lobby: ['anyone wanna 1v1?', 'this lobby is so clean', 'what loadout are you running', 'shotgun is busted ngl', 'brb',
    'gg last game', 'who wants to 2v2', 'the practice dummy keeps winning', 'how do you slide jump', 'sniper only today',
    'fists double jump is so fun', 'hi!!', 'lol', 'my aim is warming up', 'just got here', 'nice avatar'],
  start: ['gl hf', 'good luck!', 'glhf everyone', 'lets go', 'ready', 'here we go'],
  kill: ['gg', 'got you', 'nice try', 'close one!', 'ez clap... jk gg', 'that was clean'],
  died: ['nice shot', 'how', 'ow', 'lag?!', 'you got me', 'ok that was good'],
  end: ['gg', 'gg wp', 'good game!', 'rematch?', 'ggs', 'that was fun']
};

// the chat window, as Roblox's (their ask, 2026-12-16): its box, the bar and the scrollbar show while the pointer is
// over it (or you're typing), and go CHAT_BG_FADE s after; the lines go after CHAT_TEXT_FADE s with nothing new or
// the pointer away (Roblox's ChatWindowBackgroundFadeOutTime 3.5 and ChatWindowTextFadeOutTime 30; the fades are
// 0.8 s, its ChatDefaultFadeDuration: index.html)
const CHAT_BG_FADE = 3.5, CHAT_TEXT_FADE = 30;

const Chat = {
  log: null, input: null, wrap: null, typing: false, lastActivity: 0, hover: false, hoverT: 0, bgOn: null, quiet: null,
  init() {
    this.wrap = $('chat'); this.log = $('chat-log'); this.input = $('chat-in');
    // the pointer over it: a mouse's; a finger's touch counts until one lands somewhere else
    this.wrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.setHover(true); });
    this.wrap.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') this.setHover(false); });
    addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') this.setHover(this.wrap.contains(e.target)); }, true);
    this.input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = this.input.value.trim(); this.input.value = ''; if (t) this.send(t); this.blur(); e.preventDefault(); }
      else if (e.key === 'Escape') { this.input.value = ''; this.blur(); e.preventDefault(); }
    });
    this.input.addEventListener('focus', () => { this.typing = true; this.wake(); });
    this.input.addEventListener('blur', () => { this.typing = false; this.hoverT = performance.now(); });     // (its box goes CHAT_BG_FADE after)
    addEventListener('keydown', e => {
      if (this.typing) return;
      if ((e.key === '/' || e.code === 'Slash') && (!G.uiOpen || G.uiOpen === 'vote' || G.uiOpen === 'picker')) { e.preventDefault(); this.focus(); }
    });
    this.wake();
  },
  isTyping() { return this.typing; },
  focus() { this.input.focus(); this.wake(); },
  blur() { this.input.blur(); this.typing = false; },
  // (the touch button: open, the box shows as if a finger were on it)
  toggle() { if (this.wrap.classList.contains('hidden')) { this.wrap.classList.remove('hidden'); this.setHover(true); this.setHover(false); } else if (!this.typing) this.wrap.classList.add('hidden'); },
  /** something new in it: the lines show (not the box: Roblox's) */
  wake() { this.lastActivity = performance.now(); },
  setHover(on) { if (this.hover && !on) this.hoverT = performance.now(); this.hover = on; },
  line(html) {
    const d = document.createElement('div');
    d.className = 'm';
    d.innerHTML = html;
    this.log.appendChild(d);
    while (this.log.children.length > 60) this.log.firstChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
    d.dataset.t = performance.now();
    this.wake();
  },
  add(name, text, color) {
    this.line(`<b style="color:${color || nameColor(name)}">${escapeHtml(name)}:</b> ${escapeHtml(text)}`);
    Sfx.play('chat', 0.4);
  },
  system(text) { this.line(`<span class="sys"><b>[System]</b> ${escapeHtml(text)}</span>`); },
  send(text) {
    const p = G.player, heard = RbxGame.chatted(text);          // (Player.Chatted, a map's scripts': rbx_game.js)
    if (text[0] === '/') { this.command(text, heard); return; }
    // online: the server sends it back to everyone (you too), so all see the same order
    if (Net.online) { Net.chat(text.slice(0, 150)); return; }
    this.add(p.name, text, G.state === 'match' && TEAMS[p.team] ? TEAMS[p.team].ui : Progress.nameColorOf(p));
    p.say(text);
    // bots sometimes answer
    const others = G.agents.filter(a => a.kind === 'npc' || a.kind === 'bot');
    if (others.length && Math.random() < 0.45) {
      const b = pick(others);
      const low = text.toLowerCase();
      let reply = pick(['lol', 'true', 'fr', 'haha', 'yeah', 'ok', 'same']);
      if (/\b(hi|hello|hey|sup)\b/.test(low)) reply = pick(['hi!', 'hey', 'hello :)', 'yo']);
      else if (/gg/.test(low)) reply = pick(['gg', 'ggs', 'gg wp']);
      else if (/1v1|duel|fight/.test(low)) reply = pick(['bet', 'on the 1v1 pad', 'sure lol']);
      setTimeout(() => this.say(b, reply), rand(900, 2400));
    }
  },
  say(agent, text) {
    if (!agent || !G.agents.includes(agent)) return;
    const col = G.state === 'match' && TEAMS[agent.team] ? TEAMS[agent.team].ui : Progress.nameColorOf(agent);
    this.add(agent.name, text, col);
    agent.say(text);
  },
  botLine(agent, kind) { this.say(agent, pick(BOT_LINES[kind] || BOT_LINES.lobby)); },
  command(text, heard) {
    const [cmd, ...rest] = text.slice(1).split(' ');
    const arg = rest.join(' ').trim();
    const p = G.player;
    switch (cmd.toLowerCase()) {
      case 'e': case 'emote':
        if (arg === 'dance' || arg === 'dance2') { p.emote = 'dance'; this.system('Dancing! Move to stop.'); }
        else this.system('Emotes: /e dance');
        break;
      case 'help': this.system('Commands: /e dance · /fps · /name <name> · /lobby (leave match) · /clear'); break;
      case 'fps': Settings.data.showFps = !Settings.data.showFps; Settings.save(); UI.applySetting('showFps'); break;
      case 'name':
        if (Account.user) { this.system('Your name is your Display Name: change it in Settings, Account.'); break; }
        if (arg) { const v = arg.slice(0, 20).replace(/[^\w ]/g, ''); if (v) { Settings.data.name = v; p.name = v; Settings.save(); this.system('Name changed to ' + v); Net.sendMe(); } }
        break;
      case 'lobby': if (G.state === 'match') Match.leave(); else if (G.state === 'range') Range.backToLobby(); else if (G.state === 'spec') Spec.stop(); break;
      case 'clear': this.log.innerHTML = ''; break;
      default: if (!heard) this.system('Unknown command. Try /help');          // (heard: maybe one of the map's own)
    }
  },
  update() {
    const now = performance.now();
    // (the pointer taken by the game, turning the camera: not over it any more)
    if (this.hover && document.pointerLockElement) this.setHover(false);
    const active = this.typing || this.hover;
    const bg = active || now - this.hoverT < CHAT_BG_FADE * 1000;
    if (bg !== this.bgOn) { this.bgOn = bg; this.wrap.classList.toggle('bg', bg); }
    const quiet = !bg && now - Math.max(this.lastActivity, this.hoverT) > CHAT_TEXT_FADE * 1000;
    if (quiet !== this.quiet) { this.quiet = quiet; this.wrap.classList.toggle('quiet', quiet); }
    // over the map vote and the weapon pick (you can chat in them: their ask, 2026-12-16)
    const ov = G.uiOpen === 'vote' ? 'vote' : G.uiOpen === 'picker' ? 'pick' : '';
    if (ov !== this.ov) { this.ov = ov; this.wrap.classList.toggle('ov-on', !!ov); this.wrap.classList.toggle('ov-vote', ov === 'vote'); }
  }
};
