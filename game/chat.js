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

const Chat = {
  log: null, input: null, wrap: null, typing: false, lastActivity: 0,
  init() {
    this.wrap = $('chat'); this.log = $('chat-log'); this.input = $('chat-in');
    this.input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = this.input.value.trim(); this.input.value = ''; if (t) this.send(t); this.blur(); e.preventDefault(); }
      else if (e.key === 'Escape') { this.input.value = ''; this.blur(); e.preventDefault(); }
    });
    this.input.addEventListener('focus', () => { this.typing = true; this.wake(); });
    this.input.addEventListener('blur', () => { this.typing = false; });
    addEventListener('keydown', e => {
      if (this.typing) return;
      if ((e.key === '/' || e.code === 'Slash') && !G.uiOpen) { e.preventDefault(); this.focus(); }
    });
    this.wake();
  },
  isTyping() { return this.typing; },
  focus() { this.input.focus(); this.wake(); },
  blur() { this.input.blur(); this.typing = false; },
  toggle() { if (this.wrap.classList.contains('hidden')) { this.wrap.classList.remove('hidden'); } else if (!this.typing) this.wrap.classList.add('hidden'); },
  wake() { this.lastActivity = performance.now(); this.wrap.classList.remove('faded'); },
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
    const p = G.player;
    if (text[0] === '/') { this.command(text); return; }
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
  command(text) {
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
      default: this.system('Unknown command. Try /help');
    }
  },
  update() {
    // fade like Roblox when nobody is chatting
    if (!this.typing && performance.now() - this.lastActivity > 12000 && !this.wrap.classList.contains('faded')) {
      this.wrap.classList.add('faded');
      const now = performance.now();
      for (const m of this.log.children) if (now - (+m.dataset.t) > 30000) m.classList.add('old');
    }
  }
};
