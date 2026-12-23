/* =====================================================================
   studiocode.js — the Map Studio's script editor (their ask, 2026-12-22:
   "add LocalScript and Script and ModuleScript ... script use Lua the same
   as roblox studio"). A script double-clicked in the Explorer opens in a
   tab over the 3D view, as Roblox Studio's; the map's own tab goes back to
   the 3D view. What's typed is the map's as you type (studio.js setSrc: only
   that script's text is sent, so others can work on the rest; two in the same
   one at once: both keep what they've typed), mistakes are
   underlined (luau.js reads it the way it'll run), names are finished for
   you: Roblox's classes and what's in this map. The typing itself is
   CodeMirror's (5.65, from the same place three.js comes from); without it,
   a plain box.
   Keys, as Roblox Studio's: Ctrl+F find, Ctrl+H replace, Ctrl+Shift+F find in
   every script, Ctrl+P open one by name, Ctrl+G go to a line, Alt+F this
   script's functions, Ctrl+/ comment, Ctrl+] Ctrl+[ indent, Alt+Up Alt+Down
   move a line, Ctrl+Shift+K delete a line, Ctrl+D the next one like it,
   Ctrl+click or Ctrl+F12 where a name's made, Alt+click another cursor,
   Alt+Shift+F tidy its indents, Ctrl+= Ctrl+- Ctrl+0 its size, Ctrl+Alt+K its
   row in the Explorer.
   ===================================================================== */
'use strict';

const SC_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/';
/** CodeMirror's files, each with the hash it must have (nothing else is run if the place it comes from changes it) */
const SC_FILES = [['codemirror.min.css', 'zaeBlB/vwYsDRSlFajnDd7OydJ0cWk+c2OWybl3eSUf6hW2EbhlCsQPqKr3gkznT'], ['addon/hint/show-hint.min.css', 'TU/qRI67N04B589luYdn1ZMRIGgJic3GB1WsvLJTRh92VO26vpxI4dCKiDtsR4fw'],
  ['addon/fold/foldgutter.min.css', 'lENpJzDaUuHSHqXgx1AS0L3FWb6wmvqGlEMJQ7c/13RO5V/IB/rSu3R/o9Cdh+js'], ['codemirror.min.js', 'ZYmwuq4n2gOcNxMSiJ6jyTj+BbIrilr7p6dlq6q5nmSWKmsH9UU4K1qqjycMkfmR'],
  ['keymap/sublime.min.js', 'jNYZKWiaeym/4d2j+LoPFitrqzDLoy5fVJm9FdqU5vJqYttlT1Gz072i+6plf4wK'], ['addon/edit/matchbrackets.min.js', 'LjCI3E8qhhxXZvu7+FCvqx9eZYSowFvuJ7z54KsgI/BDPGKEuysqCg/vYiKHvC4Y'],
  ['addon/edit/closebrackets.min.js', '69mJoUoPPF/C7qPs6lLjvXvrt6w225+rmxWqGO3a1glVjITdnnwPQOtG9FRTd2Ni'], ['addon/comment/comment.min.js', 'B6Af6BES5glvxvAPc9Vrl9t1lHx1k3iL8AcT1XmsmlEVZudSW8E+8CA1TxVbdQbj'],
  ['addon/search/searchcursor.min.js', 'ILkploZWukdp1VMmzMnE+32H0mgy2e+w29evc4grALGOqIRGBgbBGrwkX7a6zK7y'], ['addon/search/match-highlighter.min.js', 'fmb0rlOwGyvAtMq/ECpMkU1lFeaOviaWlBmCsbrY9c45wMZbZ2JZlUW55sEmZ2XW'],
  ['addon/hint/show-hint.min.js', 'qCnKPgNYgVO8RO19jShRRAfU75+KVnN1cQy+8CPX/TTwJsUEJ/EpnwKx2UOyLx8c'], ['addon/fold/foldcode.min.js', 'W02BpSarmulrXSlX8vGo+pIMmj77J5/466I8FNZUadgZnzCRDW0voXoe9lVELNx6'],
  ['addon/fold/foldgutter.min.js', 'Ac/3zEI5dlnDOqcbGRHTFqD6PaE02DrexbwN3Gkp05zzHS/Lml381fYFxc/Ltg8T'], ['addon/selection/active-line.min.js', 'hcxaXyAtJ30s2NeDu1OHWsQRiHiWuYLTbI596+YFb+f2pFhzO0mDuahZziRPPDxg']];
/** what a new one starts as (Roblox Studio's) */
const SC_NEW = { Script: 'print("Hello world!")\n', LocalScript: 'print("Hello world!")\n', ModuleScript: 'local module = {}\n\nreturn module\n' };
const SC_SAVE = 450, SC_SAVE_MAX = 2500;        // ms after the last key it's sent; at most this long while typing goes on
const SC_KW = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'for', 'function', 'if', 'in', 'local', 'not', 'or', 'repeat', 'return', 'then', 'until', 'while', 'continue', 'self']);
const SC_ATOM = new Set(['true', 'false', 'nil']);
/** what the values that aren't Instances have on them (after a dot; with () after a colon) */
const SC_DT = {
  Vector3: 'X Y Z Magnitude Unit Lerp() Dot() Cross() FuzzyEq() Abs() Max() Min() Floor() Ceil() Angle()', Vector2: 'X Y Magnitude Unit Lerp() Dot() Cross() Abs() Max() Min() Floor() Ceil()',
  CFrame: 'Position Rotation X Y Z LookVector RightVector UpVector XVector YVector ZVector Inverse() Lerp() ToWorldSpace() ToObjectSpace() PointToWorldSpace() PointToObjectSpace() VectorToWorldSpace() VectorToObjectSpace() ToEulerAnglesXYZ() ToEulerAnglesYXZ() ToOrientation() ToAxisAngle() GetComponents() Orthonormalize()',
  Color3: 'R G B Lerp() ToHSV() ToHex()', UDim2: 'X Y Width Height Lerp()', UDim: 'Scale Offset', BrickColor: 'Name Number Color r g b', NumberRange: 'Min Max', Ray: 'Origin Direction Unit ClosestPoint() Distance()',
  RaycastResult: 'Instance Position Normal Material Distance', EnumItem: 'Name Value EnumType IsA()', RBXScriptSignal: 'Connect() Once() Wait() ConnectParallel()', RBXScriptConnection: 'Connected Disconnect()',
  RaycastParams: 'FilterDescendantsInstances FilterType IgnoreWater CollisionGroup RespectCanCollide AddToFilter()', OverlapParams: 'FilterDescendantsInstances FilterType MaxParts CollisionGroup RespectCanCollide AddToFilter()',
  TweenInfo: 'Time EasingStyle EasingDirection RepeatCount Reverses DelayTime', Random: 'NextNumber() NextInteger() NextUnitVector() Shuffle() Clone()', DateTime: 'UnixTimestamp UnixTimestampMillis ToIsoDate() ToUniversalTime() ToLocalTime() FormatLocalTime() FormatUniversalTime()'
};
/** the script engine's own functions (rbx.js; the rest are luau.js's, rbx_types.js's), and what task has */
const SC_VMFN = ['wait', 'spawn', 'delay', 'tick', 'time', 'elapsedTime', 'require', 'settings', 'UserSettings', 'version', 'getfenv'];
const SC_TASK = ['wait', 'spawn', 'defer', 'delay', 'cancel', 'synchronize', 'desynchronize'];
/** functions that take nothing: their ( ) with the cursor after it, not in it, as Roblox Studio's */
const SC_NOARG = new Set(('Clone ClearAllChildren Destroy Remove GetActor GetAttributes GetChildren GetDescendants GetFullName GetTags GetAxis GetSecondaryAxis GetConstraints GetCanRedo GetCanUndo ResetWaypoints Redo Undo CreateCollection GetAllTags GetAllBoundActionInfo '
  + 'GetCurrentLocalToolIcon UnbindAllActions CloseInspectMenu DismissNotification GetEmotesMenuOpen GetGameplayPausedNotificationEnabled GetGuiInset GetInspectMenuEnabled IsTenFootInterface GetAccessories GetAppliedDescription GetMoveVelocity GetPlayingAnimationTracks GetState '
  + 'GetStatuses RemoveAccessories UnequipTools GetMinutesAfterMidnight GetMoonDirection GetMoonPhase GetSunDirection GetPivot ClearCharacterAppearance GetJoinData GetMouse GetNetworkPing HasAppearanceLoaded IsVerified LoadCharacter LoadCharacterAsync GetPlayers InputHoldBegin '
  + 'InputHoldEnd RemoveDefaultLoadingScreen IsClient IsEdit IsRunMode IsRunning IsServer IsStudio Pause Play Resume Stop GetTeams RebalanceTeams Cancel GetConnectedGamepads GetDeviceAcceleration GetDeviceGravity GetDeviceRotation GetFocusedTextBox GetKeysPressed GetLastInputType '
  + 'GetMouseButtonsPressed GetMouseDelta GetMouseLocation GetNavigationGamepads RecenterUserHeadCFrame BreakJoints MakeJoints CanSetNetworkOwnership GetJoints GetMass GetNetworkOwner GetNetworkOwnershipAuto GetNoCollisionConstraints GetRenderCFrame GetRootPart GetTouchingParts '
  + 'IsGrounded SetNetworkOwnershipAuto GetLargestCutoffDistance GetPanSpeed GetRoll GetTiltSpeed ZoomToExtents GetBoundingBox GetExtentsSize GetModelCFrame GetModelSize GetPersistentPlayers GetPrimaryPartCFrame GetScale ResetOrientationToIdentity SetIdentityOrientation '
  + 'GetServerTimeNow IsLoaded CaptureFocus IsFocused GetScrollVelocity ResetScrollVelocity GetMaxCollisionGroups GetRegisteredCollisionGroups GetNumAwakeParts GetPhysicsThrottling GetRealPhysicsFPS Next Previous Wait Disconnect Inverse Orthonormalize GetComponents '
  + 'ToEulerAnglesXYZ ToEulerAnglesYXZ ToOrientation ToAxisAngle ToHSV ToHex Abs Floor Ceil NextUnitVector ToIsoDate ToUniversalTime ToLocalTime synchronize desynchronize now clock running isyieldable tick time elapsedTime settings UserSettings version gcinfo').split(' '));
/** what an event gives the function that's connected to it (the names Roblox's docs have) */
const SC_EV = { Touched: 'otherPart', TouchEnded: 'otherPart', PlayerAdded: 'player', PlayerRemoving: 'player', CharacterAdded: 'character', CharacterRemoving: 'character', Chatted: 'message', Triggered: 'playerWhoTriggered', TriggerEnded: 'player', PromptButtonHoldBegan: 'player',
  PromptButtonHoldEnded: 'player', PromptShown: 'inputType', PromptTriggered: 'prompt, player', MouseClick: 'player', RightMouseClick: 'player', MouseHoverEnter: 'player', MouseHoverLeave: 'player', OnServerEvent: 'player, ...', OnClientEvent: '...', Event: '...', InputBegan: 'input, gameProcessed', InputEnded: 'input, gameProcessed',
  InputChanged: 'input, gameProcessed', Heartbeat: 'deltaTime', RenderStepped: 'deltaTime', PreRender: 'deltaTime', PreSimulation: 'deltaTime', PostSimulation: 'deltaTime', PreAnimation: 'deltaTime', Stepped: 'time, deltaTime', ChildAdded: 'child', ChildRemoved: 'child', DescendantAdded: 'descendant',
  DescendantRemoving: 'descendant', Changed: 'property', AttributeChanged: 'attribute', AncestryChanged: 'child, parent', HealthChanged: 'health', StateChanged: 'old, new', Running: 'speed', Jumping: 'active', MoveToFinished: 'reached', Completed: 'playbackState', Activated: 'inputObject, clickCount', FocusLost: 'enterPressed, inputObject',
  MouseEnter: 'x, y', MouseLeave: 'x, y' };
/** where a function itself is what's wanted (a name of one goes in as it is, no ( )), and what's shown as soon as one of these is typed */
const SC_WANT = /(?:([A-Za-z_]\w*)(?:\([^()]*\))?\s*:\s*(?:Connect|Once|ConnectParallel)\s*\(|\b(?:task\s*\.\s*)?(?:spawn|defer)\s*\(|\bx?pcall\s*\(|\b(?:task\s*\.\s*)?delay\s*\([^,()]*,|\bOn(?:Server|Client)?Invoke\s*=)\s*$/;
const SC_THEN = /^(?:Connect|Once|ConnectParallel|spawn|defer|x?pcall|GetService|WaitForChild|FindFirst\w+|IsA|new)$/;
const SC_API = { C3: 'Color3', V3: 'Vector3', V2: 'Vector2', CF: 'CFrame', U2: 'UDim2', UD: 'UDim', BC: 'BrickColor', NR: 'NumberRange', RY: 'Ray' };

const SdCode = {
  tabs: [],               // the scripts open: { id, path, i (its own id), c, name, doc, text (as the map has it), dirty, err }
  cur: null,              // the one showing; null: the 3D view
  cm: null, el: null, size: 14, box: '', pal: null, find: null,

  // ---------------------------------------------------------------- CodeMirror, fetched the first time a script is opened
  load() {
    if (this.got) return this.got;
    const add = (f, h) => new Promise((ok, no) => {
      const css = f.endsWith('.css'), e = document.createElement(css ? 'link' : 'script');
      if (css) { e.rel = 'stylesheet'; e.href = SC_CDN + f; } else { e.src = SC_CDN + f; e.async = false; }
      e.integrity = 'sha384-' + h; e.crossOrigin = 'anonymous';
      e.onload = ok; e.onerror = () => no(new Error(f));
      document.head.appendChild(e);
    });
    const late = new Promise((ok, no) => setTimeout(() => no(new Error('slow')), 15000));
    // (the language first: what's known in it colours the words)
    const files = Promise.race([Promise.all(SC_FILES.map(([f, h]) => add(f, h))), late]).then(() => true, () => false);
    // (the language couldn't be had: the plain box, nothing checked; tried again with the next script opened)
    return (this.got = RbxGame.load().then(() => files).then(ok => { if (ok) this.lang(); return ok; }).catch(() => { this.got = null; return false; }));
  },
  /** Luau for CodeMirror: its colours, its indents */
  lang() {
    const known = new Set([...Luau.std().keys()].concat([...RbxT.G.keys()], ['game', 'workspace', 'script', 'plugin', 'shared', '_G', 'Instance', 'Enum', 'task', 'Game', 'Workspace'], SC_VMFN));
    this.known = known;
    const long = (s, st) => { const end = ']' + '='.repeat(st.long) + ']'; if (s.skipTo(end)) { s.match(end); st.long = -1; } else s.skipToEnd(); return st.cls; };
    // (a string in `backquotes`: {what's in these} is Lua again)
    const tick = (s, st) => { let c; while ((c = s.next())) { if (c === '\\') s.next(); else if (c === '`') { st.tk.pop(); break; } else if (c === '{') { st.tk[st.tk.length - 1] = 1; break; } } return 'string'; };
    CodeMirror.defineMode('luau', () => ({
      startState: () => ({ long: -1, cls: '', tk: [], lvl: 0, prev: '', fn: false }), lineComment: '--', blockCommentStart: '--[[', blockCommentEnd: ']]', fold: 'luau',
      electricInput: /^\s*(?:end|else|elseif|until|\}|\)|\]).?$/,
      token(s, st) {
        if (st.long >= 0) return long(s, st);
        if (st.tk.length && st.tk[st.tk.length - 1] === 0) return tick(s, st);
        if (s.eatSpace()) return null;
        const pv = st.prev, c = s.next();
        if (c === '-' && s.eat('-')) { const m = s.match(/^\[(=*)\[/); if (m) { st.long = m[1].length; st.cls = 'comment'; return long(s, st); } s.skipToEnd(); return 'comment'; }
        st.prev = c;
        if (c === '[') { const m = s.match(/^(=*)\[/); if (m) { st.long = m[1].length; st.cls = 'string'; return long(s, st); } st.lvl++; return 'bracket'; }
        if (c === '"' || c === '\'') { let e = false, q; while ((q = s.next()) != null) { if (q === c && !e) break; e = !e && q === '\\'; } return 'string'; }
        if (c === '`') { st.tk.push(0); return tick(s, st); }
        if (/\d/.test(c) || (c === '.' && /\d/.test(s.peek() || ''))) { if (!(c === '0' && s.match(/^[xXbB][\da-fA-F_]+/))) s.match(/^[\d_]*\.?[\d_]*(?:[eE][+-]?\d+)?/); return 'number'; }
        if (/[A-Za-z_]/.test(c)) {
          s.eatWhile(/\w/);
          const w = st.prev = s.current(), after = s.string.slice(s.pos), dot = (pv === '.' || pv === ':') && !/\.\.\s*$/.test(s.string.slice(0, s.start));
          if (dot) return st.fn || /^\s*[({"'`]/.test(after) ? 'def' : 'property';
          if (SC_ATOM.has(w)) return 'atom';
          if (SC_KW.has(w) && !(w === 'continue' && /^\s*[=(.]/.test(after))) {
            // (what opens a block and what ends one. if x then y else z, as a value: neither)
            if (w === 'if') { if (!pv || !/^(?:[=(,{[<>~+*/%^#-]|\.|return|and|or|not)$/.test(pv)) st.lvl++; }
            else if (w === 'do' || w === 'function' || w === 'repeat') st.lvl++; else if (w === 'end' || w === 'until') st.lvl = Math.max(0, st.lvl - 1);
            st.fn = w === 'function';
            return w === 'self' ? 'variable-2' : 'keyword';
          }
          // (type, export and const are words of the language only where a line begins with them: a thing can be called that too)
          if ((w === 'type' || w === 'export' || w === 'const') && /^\s*$/.test(s.string.slice(0, s.start).replace('export', '')) && /^\s+[A-Za-z_]/.test(after)) return 'keyword';
          if (st.fn || /^\s*(?:\(|"|'|\{(?!\s*$))/.test(after) && !known.has(w)) { if (!/^\s*[.:]/.test(after)) return 'def'; }
          return known.has(w) ? 'builtin' : null;
        }
        if (c === '(' || c === '{') { if (c === '(') st.fn = false; if (c === '{' && st.tk.length) st.tk[st.tk.length - 1]++; st.lvl++; return 'bracket'; }
        if (c === ')' || c === '}' || c === ']') { if (c === '}' && st.tk.length && --st.tk[st.tk.length - 1] === 0) return 'string'; st.lvl = Math.max(0, st.lvl - 1); return 'bracket'; }
        s.eatWhile(/[=<>~.+\-*/%^#:]/);
        if (/^\.\.\.?$/.test(s.current())) st.prev = '=';
        return 'operator';
      },
      indent(st, after) { return st.long >= 0 ? CodeMirror.Pass : Math.max(0, st.lvl - (/^\s*(?:end\b|else\b|elseif\b|until\b|[)}\]])/.test(after) ? 1 : 0)) * 4; }
    }));
    CodeMirror.registerHelper('fold', 'luau', (cm, at) => {
      const a = at.line ? cm.getStateAfter(at.line - 1).lvl : 0, b = cm.getStateAfter(at.line).lvl;
      if (b <= a) return undefined;
      for (let i = at.line + 1; i < cm.lineCount(); i++) if (cm.getStateAfter(i).lvl <= a) return i > at.line + 1 ? { from: CodeMirror.Pos(at.line, cm.getLine(at.line).length), to: CodeMirror.Pos(i, cm.getLine(i).search(/\S|$/)) } : undefined;
      return undefined;
    });
  },

  // ---------------------------------------------------------------- its place: over the 3D view, a tab for each script
  make() {
    const el = this.el = document.createElement('div');
    el.className = 'sc hidden';
    el.innerHTML = '<div class="sc-tabs"></div><div class="sc-body hidden"><div class="sc-host"></div><div class="sc-st"><span></span><b></b></div></div>';
    StudioUI.el.appendChild(el);
    el.querySelector('.sc-tabs').addEventListener('click', e => {
      const t = e.target.closest('[data-t]');
      if (!t) return;
      const k = +t.dataset.t;
      if (e.target.closest('.sc-x')) this.close(this.tabs[k]); else this.show(k < 0 ? null : this.tabs[k]);
      Sfx.play('click', 0.3);
    });
    el.querySelector('.sc-tabs').addEventListener('auxclick', e => { const t = e.target.closest('[data-t]'); if (t && e.button === 1 && +t.dataset.t >= 0) { e.preventDefault(); this.close(this.tabs[+t.dataset.t]); } });
    el.querySelector('.sc-st b').addEventListener('click', () => { const E = this.cur && this.cur.err; if (E) this.goto(E.line, E.col); });
    try { this.size = clamp(+localStorage.getItem('wr.sdCodeSize') || 14, 8, 40); } catch (e) { /* (private mode) */ }
  },
  /** each frame (studio.js): kept over the 3D view, between the panels; sent when it's time */
  tick() {
    if (!this.el || !this.tabs.length) return;
    const V = Studio.viewRect(), key = [V.x, V.y, V.w, V.h, UI.scale].join();
    if (key !== this.box) {
      this.box = key;
      Object.assign(this.el.style, { left: V.x + 'px', top: V.y + 'px', width: V.w + 'px', height: V.h + 'px' });
      if (this.cm) { this.font(); if (this.cur) this.cm.refresh(); }
    }
    const now = performance.now();
    for (const t of this.tabs) if (t.dirty && (now - t.at > SC_SAVE || now - t.from > SC_SAVE_MAX)) this.save(t);
  },
  /** (the page is drawn bigger or smaller with the window (body's zoom); CodeMirror measures in real pixels, so it isn't) */
  font() { const z = UI.scale || 1, h = this.el.querySelector('.sc-host'); h.style.zoom = 1 / z; h.style.fontSize = this.size * z + 'px'; },
  tabsHtml() {
    const box = this.el.querySelector('.sc-tabs');
    box.innerHTML = `<button class="sc-tab${this.cur ? '' : ' on'}" data-t="-1" title="The 3D view">${sduSvg('map')}<span>${escapeHtml(Studio.meta.name)}</span></button>`
      + this.tabs.map((t, i) => `<button class="sc-tab${this.cur === t ? ' on' : ''}${t.err ? ' err' : ''}" data-t="${i}" title="${escapeHtml(this.where(t))}">${sduSvg(INST_UI[t.c].ic)}<span>${escapeHtml(t.name)}</span><i class="sc-x" title="Close">×</i></button>`).join('');
    const on = box.querySelector('.on');
    if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.el.classList.toggle('hidden', !this.tabs.length);
    this.el.classList.toggle('open', !!this.cur);
    this.el.querySelector('.sc-body').classList.toggle('hidden', !this.cur);
  },
  /** "ServerScriptService.Rounds.Main" */
  where(t) { const v = Studio.view.get(t.id), f = v && Inst.find(v, t.path); return f ? [sdIsSvc(v) ? sdSvcName(v) : 'Workspace.' + sduNameOf(v)].concat(f.chain.map(k => k.n || k.c)).join('.') : t.name; },
  node(t) { const v = Studio.view.get(t.id); return v && sdHolds(v) ? Inst.find(v, t.path) : null; },

  // ---------------------------------------------------------------- open, show, close
  async open(id, path, line, col) {
    if (!Studio.on) return;
    if (!this.el || !this.el.isConnected) { this.make(); this.box = ''; }
    const v = Studio.view.get(id), f = v && Inst.find(v, path);
    if (!f || !INST_SCRIPTS.includes(f.kid.c)) return;
    let t = this.tabs.find(x => x.id === id && x.path.join('/') === path.join('/'));
    if (!t) { t = { id, path: path.slice(), i: f.kid.i, c: f.kid.c, name: f.kid.n || f.kid.c, doc: null, text: f.kid.src || '', dirty: false, err: null }; this.tabs.push(t); }
    this.want = t;
    const ok = await this.load();
    if (!this.tabs.includes(t) || !Studio.on || this.want !== t) return;
    if (!this.cm) this.editor(ok);
    this.show(t);
    if (line) this.goto(line - 1, col || 0);
  },
  openAt(at) { this.open(at.id, at.path, at.line); },
  show(t) {
    if (this.cur && this.cur !== t) this.save(this.cur);
    this.palOff(); this.findOff();
    this.cur = t; this.want = t;
    this.tabsHtml();
    this.tick();
    if (!t) { if (document.activeElement && this.el.contains(document.activeElement)) document.activeElement.blur(); return; }
    if (this.plain) { this.plain.value = t.text; this.plain.focus(); return; }
    if (!t.doc) t.doc = CodeMirror.Doc(t.text, 'luau');
    if (this.cm.getDoc() !== t.doc) this.cm.swapDoc(t.doc);
    this.font();
    this.cm.refresh();
    if (Input.scheme !== 'touch') this.cm.focus();
    this.check();
    this.stat();
  },
  close(t) {
    if (!t) return;
    this.save(t);
    const i = this.tabs.indexOf(t);
    this.tabs.splice(i, 1);
    if (this.cur === t) { this.cur = null; this.show(this.tabs[Math.min(i, this.tabs.length - 1)] || null); } else this.tabsHtml();
  },
  /** out of the Studio (or into another map): all of them shut */
  leave() { this.saveAll(); this.tabs = []; this.cur = this.want = null; this.cm = this.plain = null; this.box = ''; if (this.el) { this.el.remove(); this.el = null; } },
  goto(l, c, l2, c2) {
    if (!this.cm) return;
    const a = { line: l, ch: c || 0 };
    this.cm.setSelection(a, l2 === undefined ? a : { line: l2, ch: c2 });
    this.cm.scrollIntoView({ from: { line: Math.max(0, l - 6), ch: 0 }, to: { line: l + 6, ch: 0 } });
    if (Input.scheme !== 'touch') this.cm.focus();
  },

  // ---------------------------------------------------------------- what's typed goes in the map; what others type comes in here
  save(t) {
    if (!t || !t.dirty) return;
    t.dirty = false;
    const s = this.plain ? this.plain.value : t.doc.getValue();
    if (s === t.text || !this.node(t)) return;
    const on = instSum(t.text), now = Date.now(), st = !t.said || now - t.said > 30000;          // (the map's history: a step each half a minute, not each word)
    t.text = s;
    if (st) t.said = now;
    Studio.setSrc(t.id, t.path, s, st, on);
  },
  saveAll() { for (const t of this.tabs) this.save(t); },
  /** the map changed (yours or someone else's): a script moved, renamed, gone, or typed in by someone else */
  sync() {
    if (!this.el || !this.tabs.length) return;
    let drawn = false;
    for (const t of this.tabs.slice()) {
      let f = this.node(t);
      if (!f || f.kid.i !== t.i) {
        // (moved: where it is now)
        let at = null;
        const look = (id, l, p) => { for (const o of l || []) { if (at) return; if (o.i === t.i && o.c === t.c) { at = { id, path: p.concat(o.i) }; return; } look(id, o.k, p.concat(o.i)); } };
        for (const [id, v] of Studio.view) { if (sdHolds(v)) look(id, Inst.kids(v), []); if (at) break; }
        if (!at) { t.dirty = false; const i = this.tabs.indexOf(t); this.tabs.splice(i, 1); if (this.cur === t) { this.cur = null; this.show(null); } drawn = true; continue; }
        t.id = at.id; t.path = at.path; f = this.node(t); drawn = true;
      }
      const n = f.kid.n || f.kid.c, s = f.kid.src || '';
      if (n !== t.name) { t.name = n; drawn = true; }
      if (s === t.text) continue;
      // (someone else has typed in it. So have you, since it was sent last: both, as the server does it (server.js sdTyped))
      const to = t.dirty && (this.plain || t.doc) ? instMerge(t.text, s, this.plain ? this.plain.value : t.doc.getValue()) : s;
      t.text = s;
      this.fresh(t, to);
    }
    if (drawn) this.tabsHtml();
  },
  /** t's text is s now: only what's different is changed, so your cursor stays where it is */
  fresh(t, s) {
    const P = this.plain;
    if (P ? this.cur !== t : !t.doc) return;
    const old = P ? P.value : t.doc.getValue();
    let a = 0, b = 0;
    while (a < old.length && a < s.length && old[a] === s[a]) a++;
    while (b < old.length - a && b < s.length - a && old[old.length - 1 - b] === s[s.length - 1 - b]) b++;
    if (P) {
      const [i, j] = [P.selectionStart, P.selectionEnd].map(x => (x <= a ? x : x >= old.length - b ? x + s.length - old.length : a));
      P.value = s; P.setSelectionRange(i, j);
      return;
    }
    this.mute = true;
    t.doc.replaceRange(s.slice(a, s.length - b), t.doc.posFromIndex(a), t.doc.posFromIndex(old.length - b), '+others');
    this.mute = false;
  },

  // ---------------------------------------------------------------- the editor
  /** CodeMirror's options, the editor's and the Command Bar's (studiocmd.js): how Lua's typed, the keys both have. keys: more of them (or
      others); more: other options */
  opts(keys, more) {
    const K = CodeMirror.keyMap.sublime, run = k => c => (typeof K[k] === 'string' ? c.execCommand(K[k]) : K[k](c));
    return Object.assign({
      mode: 'luau', theme: 'wr', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: true, smartIndent: true, matchBrackets: true, autoCloseBrackets: true, styleActiveLine: true, keyMap: 'sublime',
      foldGutter: true, gutters: ['CodeMirror-linenumbers', 'CodeMirror-foldgutter'], highlightSelectionMatches: { showToken: /\w/, annotateScrollbar: false, minChars: 2 }, viewportMargin: 30, cursorScrollMargin: 40,
      configureMouse: (c, kind, e) => (e.altKey ? { unit: 'char', addNew: true, moveOnDrag: false } : { addNew: false }), foldOptions: { widget: '…' },
      extraKeys: Object.assign({
        Enter: () => this.onEnter(), Tab: c => { if (c.somethingSelected()) c.indentSelection('add'); else c.replaceSelection('\t', 'end', '+input'); }, 'Shift-Tab': 'indentLess',
        'Ctrl-/': c => c.toggleComment({ indent: true }), 'Ctrl-]': 'indentMore', 'Ctrl-[': 'indentLess', 'Alt-Up': run('Shift-Ctrl-Up'), 'Alt-Down': run('Shift-Ctrl-Down'), 'Shift-Ctrl-K': 'deleteLine', 'Shift-Ctrl-Backspace': 'delWrappedLineLeft',
        'Ctrl-Alt-Up': run('Ctrl-Alt-Up'), 'Ctrl-Alt-Down': run('Ctrl-Alt-Down'), 'Ctrl-D': run('Ctrl-D'), 'Shift-Alt-L': run('Alt-F3'), 'Shift-Alt-I': run('Shift-Ctrl-L'), 'Ctrl-U': 'undoSelection', 'Ctrl-Space': () => this.hint(true),
        'Ctrl-F12': c => this.decl(c.getCursor()), 'Shift-Alt-F': () => this.tidy(), 'Ctrl-E': c => c.foldCode(c.getCursor(), null, 'fold'), 'Shift-Ctrl-E': c => c.foldCode(c.getCursor(), null, 'unfold'),
        'Ctrl-K': false, 'Ctrl-L': false, 'Ctrl-M': false, 'Ctrl-J': false, 'Ctrl-T': false, 'Shift-Ctrl-D': false
      }, keys)
    }, more);
  },
  /** what else both do: names finished as they're typed, Ctrl+click to where one's made, Ctrl and the wheel for its size */
  wire(cm) {
    // (Enter or Tab so soon after a letter that the list hasn't caught up with it: that's on the next frame, late on a computer that's busy, and
    // CodeMirror takes an Enter in between and forgets it. The list catches up now, and has the key as it always does)
    cm.on('keydown', (c, e) => {
      const q = c.state.completionActive, w = q && q.widget;
      if (w && w.keyMap && !w.keyMap.Down && ['Enter', 'NumpadEnter', 'Tab'].includes(e.code)) { cancelAnimationFrame(q.debounce); q.update(false); }
    });
    cm.on('inputRead', (c, ch) => { if (ch.origin === '+input' && ch.text.length === 1 && /^[\w.:"']$/.test(ch.text[0].slice(-1)) && !c.state.completionActive) this.hint(false); });
    cm.on('mousedown', (c, e) => { if (e.button === 0 && (e.ctrlKey || e.metaKey) && !e.altKey) { e.preventDefault(); this.decl(c.coordsChar({ left: e.clientX, top: e.clientY })); } });
    cm.getWrapperElement().addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
  },
  editor(ok) {
    const host = this.el.querySelector('.sc-host');
    this.font();
    if (!ok) {
      // (CodeMirror couldn't be fetched: a plain box)
      const p = this.plain = this.cm = document.createElement('textarea');
      p.className = 'sc-plain'; p.spellcheck = false;
      p.refresh = p.setSelection = p.scrollIntoView = () => undefined;
      p.addEventListener('input', () => this.typed());
      p.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); p.setRangeText('\t', p.selectionStart, p.selectionEnd, 'end'); this.typed(); } });
      host.appendChild(p);
      return;
    }
    const cm = this.cm = CodeMirror(host, this.opts({
      'Alt-F': () => this.palette('fn'), 'Ctrl-F': () => this.findOn(false), 'Ctrl-H': () => this.findOn(true), F3: () => this.findGo(1), 'Shift-F3': () => this.findGo(-1), 'Ctrl-G': () => this.palette('line'), 'Shift-Ctrl-F': () => this.palette('all'), 'Ctrl-P': () => this.palette('open'),
      Esc: c => { if (this.find) this.findOff(); else if (c.listSelections().length > 1) c.execCommand('singleSelection'); else return CodeMirror.Pass; return undefined; }
    }));
    cm.on('change', (c, ch) => { if (!this.mute && ch.origin !== 'setValue') this.typed(); clearTimeout(this.chkT); this.chkT = setTimeout(() => this.check(), 260); });
    cm.on('swapDoc', () => { clearTimeout(this.chkT); });
    cm.on('cursorActivity', () => this.stat());
    this.wire(cm);
  },
  typed() {
    const t = this.cur, now = performance.now();
    if (!t) return;
    if (!t.dirty) { t.dirty = true; t.from = now; }
    t.at = now;
    SdLive.typed();
  },
  /** (the Command Bar's may run it: studiocmd.js) */
  onEnter() { this.enter(); },
  /** Enter: the indent of where it is; after then, do, function(), repeat: a step in, with its end put under it if it hasn't one */
  enter() {
    const cm = this.cm, one = cm.listSelections().length === 1 && !cm.somethingSelected(), p = cm.getCursor(), L = cm.getLine(p.line);
    const before = L.slice(0, p.ch), m = one && /(?:\b(then|do|repeat|else)|\bfunction\b[^()]*\([^()]*\)(?:\s*:\s*[\w.?{}[\]<>, ]+)?)\s*$/.exec(before.replace(/--.*$/, ''));
    if (m && m[1] !== 'else' && /^[\s)]*[,)]?\s*$/.test(L.slice(p.ch))) {
      const last = cm.getStateAfter(cm.lastLine(), true), depth = l => (l.match(/^\s*/)[0].replace(/\t/g, '    ').length);
      let need = last.lvl > 0;
      if (need) for (let i = p.line + 1; i < cm.lineCount(); i++) { const x = cm.getLine(i); if (!x.trim()) continue; if (depth(x) > depth(L)) need = false; else if (depth(x) === depth(L) && /^\s*(?:end|until|else|elseif)\b/.test(x)) need = false; break; }
      if (need) {
        const ind = L.match(/^\s*/)[0], end = m[1] === 'repeat' ? 'until ' : 'end';
        cm.operation(() => { cm.replaceRange('\n' + ind + '\t\n' + ind + end, p, p, '+input'); cm.setCursor({ line: p.line + 1, ch: ind.length + 1 }); });
        return;
      }
    }
    cm.execCommand('newlineAndIndent');
  },
  /** Alt+Shift+F: every line's indent as it should be, no spaces left at the ends */
  tidy() { const cm = this.cm; cm.operation(() => { for (let i = 0; i < cm.lineCount(); i++) { const l = cm.getLine(i), e = l.replace(/\s+$/, ''); if (e !== l && cm.getStateAfter(i).long < 0) cm.replaceRange('', { line: i, ch: e.length }, { line: i, ch: l.length }, '+tidy'); cm.indentLine(i, 'smart'); } }); },
  zoom(d) { this.size = d ? clamp(this.size + d, 8, 40) : 14; try { localStorage.setItem('wr.sdCodeSize', this.size); } catch (e) { /* (private mode) */ } this.font(); this.cm.refresh(); },
  /** a key while it has the keyboard (studio.js key, before anything else): the ones the browser would take, or the Studio's. True: done */
  key(e, ctl, alt, shift) {
    if (!this.cur || !this.el || !this.el.contains(document.activeElement)) return false;
    const c = e.code;
    if (ctl && c === 'KeyS') { this.saveAll(); UI.toast('Every change is saved as you make it.'); return true; }
    if (ctl && (c === 'Equal' || c === 'NumpadAdd')) { this.zoom(1); return true; }
    if (ctl && (c === 'Minus' || c === 'NumpadSubtract')) { this.zoom(-1); return true; }
    if (ctl && (c === 'Digit0' || c === 'Numpad0')) { this.zoom(0); return true; }
    if (ctl && alt && c === 'KeyK') { const t = this.cur; if (SdLive.on) SdLive.show(t.id, t.path); else Studio.selectObj(t.id, t.path); SdDock.open('explorer'); return true; }
    if (!this.plain && ctl && !alt && !shift && c === 'KeyP') { this.palette('open'); return true; }
    if (!this.plain && ctl && !alt && shift && c === 'KeyF') { this.palette('all'); return true; }
    if (!this.plain && ctl && !alt && !shift && (c === 'KeyF' || c === 'KeyG' || c === 'KeyH')) { if (c === 'KeyG') this.palette('line'); else this.findOn(c === 'KeyH'); return true; }
    return false;
  },
  stat() {
    const t = this.cur, st = this.el && this.el.querySelector('.sc-st');
    if (!t || !st || this.plain) return;
    const p = this.cm.getCursor(), E = t.err;
    st.firstChild.textContent = `${this.where(t)}   Ln ${p.line + 1}, Col ${p.ch + 1}`;
    st.lastChild.textContent = E ? `Line ${E.line + 1}: ${E.message}` : '';
  },

  // ---------------------------------------------------------------- mistakes: read as it'll be run (luau.js)
  check() {
    const t = this.cur, cm = this.cm;
    if (!t || this.plain || !t.doc) return;
    const info = { globals: [], locals: [] }, had = !!t.err;
    for (const m of t.marks || []) m.clear();
    t.marks = []; t.err = null;
    const mark = (l, a, b, cls, title) => { const len = (cm.getLine(l) || '').length; if (a >= len) a = Math.max(0, len - 1); t.marks.push(cm.markText({ line: l, ch: a }, { line: l, ch: Math.max(a + 1, Math.min(b, Math.max(len, a + 1))) }, { className: cls, attributes: { title } })); };
    try { Luau.parse(cm.getValue(), info); }
    catch (e) { if (e.line) { const l = Math.min(cm.lineCount() - 1, e.line - 1), m = String(e.message); t.err = { line: l, col: e.col, message: m }; mark(l, e.col, e.end, 'sc-err', m); } }
    if (!t.err) { const made = new Set(); for (const m of cm.getValue().matchAll(/^\s*function\s+([A-Za-z_]\w*)\s*\(|^\s*([A-Za-z_]\w*)\s*=[^=]/gm)) made.add(m[1] || m[2]); let n = 0; for (const g of info.globals) { const nm = g.n; if (this.known.has(nm) || made.has(nm) || ++n > 60) continue; mark(g.l - 1, g.c, g.e, 'sc-warn', `Unknown global '${nm}'`); } }
    t.locals = info.locals;
    if (!!t.err !== had) this.tabsHtml();
    this.stat();
  },

  // ---------------------------------------------------------------- where a name's made
  decl(p) {
    const cm = this.cm, w = cm.findWordAt(p), s = cm.getRange(w.anchor, w.head);
    if (!/^[A-Za-z_]\w*$/.test(s)) return;
    const R = [new RegExp(`\\bfunction\\s+(?:[\\w.]+[.:])?(${s})\\s*\\(`), new RegExp(`\\b(?:local|const)\\s+function\\s+(${s})\\b`), new RegExp(`\\b(?:local|const)\\s+[^=]*?\\b(${s})\\b`), new RegExp(`\\bfunction\\b[^()]*\\([^()]*?\\b(${s})\\b`), new RegExp(`\\bfor\\s+[^=]*?\\b(${s})\\b[^=]*?(?:=|\\bin\\b)`), new RegExp(`(?:^|\\s)(?:[\\w.]+\\.)?(${s})\\s*=[^=]`)];
    const hit = l => { const L = cm.getLine(l); for (const r of R) { const m = r.exec(L); if (m) return m.index + m[0].lastIndexOf(m[1]); } return -1; };
    for (let l = p.line; l >= 0; l--) { const c = hit(l); if (c >= 0) { this.goto(l, c, l, c + s.length); return; } }
    for (let l = p.line + 1; l < cm.lineCount(); l++) { const c = hit(l); if (c >= 0) { this.goto(l, c, l, c + s.length); return; } }
  },

  // ---------------------------------------------------------------- a list to pick from: scripts by name (Ctrl+P), this one's functions (Alt+F), what's found in all of them (Ctrl+Shift+F), a line (Ctrl+G)
  /** every script in the map: [{ id, path, name, c, src }] */
  all() {
    const out = [], walk = (id, l, p, pre) => { for (const o of l || []) { const n = pre + '.' + (o.n || o.c); if (INST_SCRIPTS.includes(o.c)) out.push({ id, path: p.concat(o.i), name: o.n || o.c, full: n.slice(1), c: o.c, src: o.src || '' }); walk(id, o.k, p.concat(o.i), n); } };
    this.saveAll();
    for (const [id, v] of Studio.view) if (sdHolds(v)) walk(id, Inst.kids(v), [], '.' + (sdIsSvc(v) ? sdSvcName(v) : sduNameOf(v)));
    return out;
  },
  palette(kind) {
    this.palOff(); this.findOff();
    const el = document.createElement('div'), P = this.pal = { kind, el, l: [], i: 0 }, cm = this.cm;
    el.className = 'sc-pal';
    el.innerHTML = `<input placeholder="${{ open: 'Open a script by its name', fn: 'A function in this script', all: 'Find in every script', line: `Go to line (1 to ${cm.lineCount()})` }[kind]}" spellcheck="false"><div class="sc-pl"></div>`;
    this.el.querySelector('.sc-body').appendChild(el);
    const inp = el.firstChild, box = el.lastChild;
    if (kind === 'all' && cm.somethingSelected() && !cm.getSelection().includes('\n')) inp.value = cm.getSelection();
    const base = kind === 'open' || kind === 'all' ? this.all() : [];
    const draw = () => {
      const q = inp.value, lo = q.toLowerCase();
      if (kind === 'open') P.l = base.filter(s => s.full.toLowerCase().includes(lo)).map(s => ({ ic: INST_UI[s.c].ic, a: s.name, b: s.full, go: () => this.open(s.id, s.path) }));
      else if (kind === 'fn') { P.l = []; cm.eachLine(L => { const m = /\bfunction\s+([\w.:]+)|\b(?:local|const)\s+([A-Za-z_]\w*)\s*(?::[^=]*)?=\s*function\b/.exec(L.text), n = m && (m[1] || m[2]); if (n && n.toLowerCase().includes(lo)) { const l = cm.getLineNumber(L); P.l.push({ a: n, b: 'line ' + (l + 1), go: () => this.goto(l, 0) }); } }); }
      else if (kind === 'line') P.l = [];
      else { P.l = []; if (q) for (const s of base) s.src.split('\n').forEach((x, l) => { const c = x.toLowerCase().indexOf(lo); if (c >= 0 && P.l.length < 300) P.l.push({ ic: INST_UI[s.c].ic, a: x.trim().slice(0, 120), b: `${s.name}:${l + 1}`, go: async () => { await this.open(s.id, s.path, l + 1); this.goto(l, c, l, c + q.length); } }); }); }
      P.i = 0;
      box.innerHTML = P.l.slice(0, 300).map((x, i) => `<button data-i="${i}"${i ? '' : ' class="on"'}>${x.ic ? sduSvg(x.ic) : ''}<span>${escapeHtml(x.a)}</span><small>${escapeHtml(x.b)}</small></button>`).join('') || (kind === 'line' ? '' : `<div>${q || kind !== 'all' ? 'Nothing like that.' : ''}</div>`);
    };
    const go = i => { const x = P.l[i]; if (kind === 'line') { const n = parseInt(inp.value, 10); this.palOff(); if (n > 0) this.goto(Math.min(cm.lineCount(), n) - 1, 0); else cm.focus(); return; } this.palOff(); if (x) x.go(); else cm.focus(); };
    inp.addEventListener('input', draw);
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.code === 'Escape') { e.preventDefault(); this.palOff(); cm.focus(); } else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); go(P.i); }
      else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); const B = box.querySelectorAll('button'); if (!B.length) return; B[P.i].classList.remove('on'); P.i = (P.i + (e.code === 'ArrowDown' ? 1 : -1) + B.length) % B.length; B[P.i].classList.add('on'); B[P.i].scrollIntoView({ block: 'nearest' }); }
    });
    box.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); go(+b.dataset.i); } });
    inp.addEventListener('blur', () => setTimeout(() => { if (this.pal === P) this.palOff(); }, 120));
    draw();
    inp.focus(); inp.select();
  },
  palOff() { if (this.pal) { const e = this.pal.el; this.pal = null; e.remove(); } },

  // ---------------------------------------------------------------- find and replace in this one
  findOn(rep) {
    this.palOff();
    const cm = this.cm, sel = cm.somethingSelected() && !cm.getSelection().includes('\n') ? cm.getSelection() : '';
    if (!this.find) {
      const el = document.createElement('div');
      el.className = 'sc-find';
      el.innerHTML = `<div><input class="q" placeholder="Find" spellcheck="false"><small></small><button data-k="case" title="Match case">Aa</button><button data-k="prev" title="The one before (Shift+Enter)">${sduSvg('up')}</button><button data-k="next" title="The next (Enter)">${sduSvg('down')}</button><button data-k="x" title="Close (Esc)">${sduSvg('x')}</button></div>`
        + '<div class="r hidden"><input class="w" placeholder="Replace with" spellcheck="false"><button data-k="one">Replace</button><button data-k="all">All</button></div>';
      this.el.querySelector('.sc-body').appendChild(el);
      this.find = { el, marks: [], hits: [], cs: false };
      // (a button of its leaves the keyboard where it is: on a button, the next Ctrl+Z was the Studio's, the map's last change)
      el.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
      el.addEventListener('click', e => { const b = e.target.closest('button'), k = b && b.dataset.k; if (k === 'case') { this.find.cs = !this.find.cs; b.classList.toggle('on', this.find.cs); this.findAll(); } else if (k === 'prev') this.findGo(-1); else if (k === 'next') this.findGo(1); else if (k === 'x') { this.findOff(); cm.focus(); } else if (k) this.replace(k === 'all'); });
      el.querySelector('.q').addEventListener('input', () => { this.findAll(); this.findGo(0); });
      el.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); this.findOff(); cm.focus(); } else if (e.code === 'Enter' || e.code === 'F3') { e.preventDefault(); if (e.target.classList.contains('w')) this.replace(false); else this.findGo(e.shiftKey ? -1 : 1, true); } });
    }
    const F = this.find, q = F.el.querySelector('.q');
    if (rep) F.el.querySelector('.r').classList.remove('hidden');
    if (sel) q.value = sel;
    this.findAll();
    q.focus(); q.select();
  },
  findAll() {
    const F = this.find, cm = this.cm, q = F.el.querySelector('.q').value;
    cm.operation(() => {
      for (const m of F.marks) m.clear();
      F.marks = []; F.hits = [];
      if (q) for (let c = cm.getSearchCursor(q, { line: 0, ch: 0 }, { caseFold: !F.cs }); F.hits.length < 2000 && c.findNext();) { F.hits.push([c.from(), c.to()]); if (F.marks.length < 500) F.marks.push(cm.markText(c.from(), c.to(), { className: 'sc-hit' })); }
    });
    F.el.querySelector('small').textContent = q ? `${F.hits.length || 'No'} found` : '';
  },
  /** to the next one (d 1), the one before (-1), the first from the cursor on (0) */
  findGo(d, keep) {
    const F = this.find, cm = this.cm;
    if (!F || !F.hits.length) return;
    const at = cm.getCursor(d < 0 || !d ? 'from' : 'to'), cmp = CodeMirror.cmpPos;
    let i = d < 0 ? F.hits.length - 1 : 0;
    if (d < 0) { while (i > 0 && cmp(F.hits[i][0], at) >= 0) i--; if (cmp(F.hits[i][0], at) >= 0) i = F.hits.length - 1; }
    else { while (i < F.hits.length && cmp(F.hits[i][0], at) < 0) i++; if (i >= F.hits.length) i = 0; }
    const [a, b] = F.hits[i], q = document.activeElement;
    cm.setSelection(a, b); cm.scrollIntoView({ from: a, to: b }, 80);
    F.el.querySelector('small').textContent = `${i + 1} of ${F.hits.length}`;
    if (keep !== undefined && q && F.el.contains(q)) q.focus();
  },
  replace(all) {
    const F = this.find, cm = this.cm, w = F.el.querySelector('.w').value;
    if (!F.hits.length) return;
    if (all) cm.operation(() => { for (const [a, b] of F.hits.slice().reverse()) cm.replaceRange(w, a, b, '+replace'); });
    else { const s = cm.getSelection(), q = F.el.querySelector('.q').value; if (F.cs ? s === q : s.toLowerCase() === q.toLowerCase()) cm.replaceSelection(w, 'end', '+replace'); }
    this.findAll();
    if (!all) this.findGo(1, true);
  },
  findOff() { const F = this.find; if (!F) return; this.find = null; for (const m of F.marks) m.clear(); F.el.remove(); },

  // ---------------------------------------------------------------- names finished: Roblox's own, this script's, this map's
  /** what's in a place of the map: { t: 'svc' | 'item' | 'obj' | 'game', ... } -> [{ n, c, at }] */
  kidsAt(at) {
    if (!at) return [];
    const obj = (id, l, p) => (l || []).map(o => ({ n: o.n || o.c, c: o.c, at: { t: 'obj', id, path: p.concat(o.i) } })), item = id => { const v = Studio.view.get(id); return { n: sduNameOf(v), c: sdIsGroup(v) ? SD_GROUPS[v.g].n : sdIsPart(v) ? (v[9] ? 'WedgePart' : sdProps(v).s === 'cw' ? 'CornerWedgePart' : 'Part') : sdIsRig(v) ? 'Model' : 'SpawnLocation', at: { t: 'item', id } }; };
    if (at.t === 'game') return Object.keys(INST_K.svcs).filter(u => u !== 'sps' && u !== 'scs').map(u => ({ n: INST_K.svcs[u], c: INST_K.svcs[u], at: { t: 'item', id: SD_SVC_ID(u) } })).concat([{ n: 'Players', c: 'Players' }]);
    if (at.t === 'obj') { const f = Inst.find(Studio.view.get(at.id), at.path); return f ? obj(at.id, f.kid.k, at.path) : []; }
    const v = Studio.view.get(at.id), own = v ? obj(at.id, Inst.kids(v), []) : [];
    if (sdIsSvc(v) && v.u === 'splayer') return ['sps', 'scs'].map(u => ({ n: INST_K.svcs[u], c: INST_K.svcs[u], at: { t: 'item', id: SD_SVC_ID(u) } }));
    return own.concat((Studio.childMap().get(sdIsSvc(v) ? (v.u === 'ws' ? '' : ' ') : at.id) || []).filter(id => !sdIsSvc(Studio.view.get(id)) && !sdIsStart(Studio.view.get(id))).map(item));
  },
  upAt(at) {
    if (at.t === 'obj' && at.path.length > 1) { const p = at.path.slice(0, -1); return { cls: Inst.find(Studio.view.get(at.id), p).kid.c, at: { t: 'obj', id: at.id, path: p } }; }
    const v = Studio.view.get(at.id), up = at.t === 'obj' ? at.id : sdParent(v);
    if (at.t === 'item' && sdIsSvc(v)) return { cls: 'DataModel', at: { t: 'game' } };
    const id = up || SD_SVC_ID('ws'), x = Studio.view.get(id);
    return { cls: sdIsSvc(x) ? sdSvcName(x) : sdIsPart(x) ? 'Part' : sdIsGroup(x) ? SD_GROUPS[x.g].n : 'Model', at: { t: 'item', id } };
  },
  /** what an expression is: { cls, at } an Instance of that class, { dt } a value, { lib } a library, { en } an Enum; null: not known */
  typeOf(x, deep) {
    const m = x.trim().match(/^([A-Za-z_]\w*)((?:\s*\([^()]*(?:\([^()]*\)[^()]*)*\))?)((?:\s*[.:]\s*[A-Za-z_]\w*(?:\s*\([^()]*(?:\([^()]*\)[^()]*)*\))?)*)$/);
    if (!m || deep > 6) return null;
    const cm = this.cm, H = Luau.std();
    let T = null, n = m[1];
    if (n === 'game') T = { cls: 'DataModel', at: { t: 'game' } }; else if (n === 'workspace') T = { cls: 'Workspace', at: { t: 'item', id: SD_SVC_ID('ws') } };
    else if (n === 'script') T = { cls: this.cur.c, at: { t: 'obj', id: this.cur.id, path: this.cur.path } }; else if (n === 'Enum') T = { en: '' };
    else {
      // (a local: what it was last set to, above here; a parameter with its type written)
      const r = new RegExp(`\\b(?:local|const)\\s+${n}\\s*(?::\\s*([\\w.]+)\\s*)?(?:=\\s*(.+))?$|[(,]\\s*${n}\\s*:\\s*([\\w.]+)|\\bfor\\s+[\\w_]+\\s*,\\s*${n}\\s+in\\b(.*)$`);
      for (let l = cm.getCursor().line; l >= 0 && !T; l--) {
        const q = r.exec(cm.getLine(l).replace(/\s*(?:--.*)?$/, ''));
        if (!q) continue;
        const ty = q[1] || q[3];
        if (ty) T = Rbx.CLS.has(ty) ? { cls: ty } : SC_DT[ty] ? { dt: ty } : null;
        else if (q[2]) T = this.typeOf(q[2].replace(/;$/, ''), (deep || 0) + 1) || { none: true }; else T = { cls: /GetPlayers|Players/.test(q[4] || '') ? 'Player' : 'Instance' };
      }
      if (!T && (RbxT.G.has(n) || H.has(n) || n === 'Instance' || n === 'task')) T = { lib: n };
      if (T && T.none) return null;
    }
    for (const st of m[3].matchAll(/([.:])\s*([A-Za-z_]\w*)\s*(\([^()]*(?:\([^()]*\)[^()]*)*\))?/g)) {
      if (!T) return null;
      const [, , k, call] = st, arg = call ? (call.match(/["']([^"']+)["']/) || [])[1] : null;
      if (T.en !== undefined) { T = T.en ? { dt: 'EnumItem' } : { en: k }; continue; }
      if (T.lib) { T = T.lib === 'Instance' && k === 'new' ? { cls: arg || 'Instance' } : SC_DT[T.lib] ? { dt: T.lib } : null; continue; }
      if (T.dt) { const V3s = /^(Position|LookVector|RightVector|UpVector|XVector|YVector|ZVector|Unit|Normal|Origin|Direction)$/; T = T.dt === 'RaycastResult' && k === 'Instance' ? { cls: 'BasePart' } : V3s.test(k) ? { dt: 'Vector3' } : /^(Rotation|Inverse|Lerp|ToWorldSpace|ToObjectSpace)$/.test(k) ? { dt: T.dt } : k === 'Connect' || k === 'Once' ? { dt: 'RBXScriptConnection' } : null; continue; }
      const C = Rbx.CLS.get(T.cls), M = C && C.m[k];
      if (k === 'Parent' && T.at) { T = this.upAt(T.at); continue; }
      if (k === 'GetService' || k === 'FindService') { const u = Object.keys(INST_K.svcs).find(x2 => INST_K.svcs[x2] === arg); T = arg ? { cls: arg, at: u ? { t: 'item', id: SD_SVC_ID(u) } : null } : null; continue; }
      if (/^(WaitForChild|FindFirstChild)$/.test(k)) { const f = this.kidsAt(T.at).find(y => y.n === arg); T = f ? { cls: f.c, at: f.at } : { cls: 'Instance' }; continue; }
      if (/^(FindFirstChildOfClass|FindFirstChildWhichIsA|FindFirstAncestorOfClass|FindFirstAncestorWhichIsA)$/.test(k)) { T = { cls: arg || 'Instance' }; continue; }
      if (k === 'Clone') continue;
      if (k === 'Raycast') { T = { dt: 'RaycastResult' }; continue; }
      if (M) { const ty = String(M.t || ''); T = M.k === 'e' ? { dt: 'RBXScriptSignal' } : /^I/.test(ty) && Rbx.CLS.has(ty.slice(1)) ? { cls: ty.slice(1) } : SC_API[ty] ? { dt: SC_API[ty] } : /^E/.test(ty) ? { dt: 'EnumItem' } : k === 'Character' ? { cls: 'Model' } : null; continue; }
      const f = this.kidsAt(T.at).find(y => y.n === k);
      T = f ? { cls: f.c, at: f.at } : T.cls === 'DataModel' && Rbx.CLS.has(k) ? { cls: k } : null;
    }
    return T;
  },
  /** the names that fit at the cursor: { list, from, to } */
  names(forced) {
    const cm = this.cm, p = cm.getCursor(), L = cm.getLine(p.line), before = L.slice(0, p.ch), tok = cm.getTokenAt(p), out = [];
    if (tok.type === 'comment') return null;
    // (fn: it's a function: 1, or 0 if it takes nothing: accepted, its ( ) comes with it: call)
    const want = SC_WANT.exec(before.replace(/\w*$/, '')), call = (c, d, x) => this.call(c, d, x), arg = n => (SC_NOARG.has(n) ? 0 : 1);
    const add = (n, k, tip, fn) => out.push(Object.assign({ text: n, displayText: n, className: 'sc-h ' + k, tip }, fn === undefined || want ? null : { fn, hint: call })), word = /[A-Za-z_]\w*$/.exec(before), w = word ? word[0] : '', from = p.ch - w.length;
    // (in quotes: a service's name, a class's, a child's)
    // (or none yet, "GetService(": they come with it)
    const names = 'GetService|new|IsA|FindFirstChildOfClass|FindFirstChildWhichIsA|FindFirstAncestorOfClass|WaitForChild|FindFirstChild', bare = new RegExp(`([\\w.:]*?)([.:])(${names})\\s*\\(\\s*(\\w*)$`).exec(before);
    const q = new RegExp(`([\\w.:]*?)([.:])(${names})\\s*\\(?\\s*["']([\\w ]*)$`).exec(before) || (tok.type !== 'string' && bare && (bare[3] !== 'new' || /Instance$/.test(bare[1])) ? bare : null);
    if (q) {
      const f = p.ch - q[4].length;
      if (q[3] === 'GetService') { for (const [n, C] of Rbx.CLS) if (C.svc) add(n, 'c'); } else if (q[3] === 'new') { if (!/Instance$/.test(q[1])) return null; for (const [n, C] of Rbx.CLS) if (C.make) add(n, 'c'); }
      else if (/Child$/.test(q[3]) && !/IsA/.test(q[3])) { const T = this.typeOf(q[1], 0); for (const k of this.kidsAt(T && T.at)) add(k.n, 'o', k.c); } else for (const n of Rbx.CLS.keys()) add(n, 'c');
      if (q === bare) for (const x of out) { x.key = x.text; x.text = x.displayText = '"' + x.text + '"'; }
      const l = this.pick(out, q[4], f, p, forced);
      if (l || q !== bare || !w) return l;          // (a variable's name typed there: the names, as anywhere)
      out.length = 0;
    }
    if (tok.type === 'string') return null;
    const mem = /([A-Za-z_][\w.:]*(?:\([^()]*(?:\([^()]*\)[^()]*)*\)[\w.:]*)*)\s*([.:])$/.exec(before.slice(0, from));
    if (mem && !/\.\.$/.test(before.slice(0, from))) {
      const T = this.typeOf(mem[1], 0), col = mem[2] === ':';
      if (!T) return null;
      if (T.en !== undefined) { if (T.en) { const e = RbxT.ENUMS.get(T.en); for (const i of e ? e.items : []) add(i.name, 'v'); } else for (const n of RbxT.ENUMS.keys()) add(n, 'c'); }
      else if (T.lib) { if (T.lib === 'Instance') { add('new', 'm', '', 1); add('fromExisting', 'm', '', 1); } else if (T.lib === 'task') for (const k of SC_TASK) add(k, 'm', '', arg(k)); else { const t = RbxT.G.get(T.lib) || Luau.std().get(T.lib); if (t && t.h) for (const [k, v] of t.h) { const n = Luau.dec(k), f = v instanceof Luau.LFn; add(n, f ? 'm' : 'v', '', f ? (/^(?:Raycast|Overlap)Params$/.test(T.lib) ? 0 : arg(n)) : undefined); } } }
      else if (T.dt) for (const n of (SC_DT[T.dt] || '').split(' ')) { const fn = n.endsWith('()'); if (fn === col) add(fn ? n.slice(0, -2) : n, fn ? 'm' : 'p', '', fn ? arg(n.slice(0, -2)) : undefined); }
      else {
        const C = Rbx.CLS.get(T.cls) || Rbx.CLS.get('Instance');
        for (const k in C.m) { const M = C.m[k]; if (col ? M.k === 'm' : M.k !== 'm') add(k, M.k === 'm' ? 'm' : M.k === 'e' ? 'e' : 'p', '', M.k === 'm' ? arg(k) : undefined); }
        if (!col) for (const k of this.kidsAt(T.at)) if (/^[A-Za-z_]\w*$/.test(k.n)) add(k.n, 'o', k.c);
      }
      return this.pick(out, w, from, p, forced);
    }
    if (!w && !forced && !want) return null;
    if (/\b(?:local|const|function)\s+\w*$/.test(before) && !forced) return null;
    const text = cm.getRange({ line: 0, ch: 0 }, { line: p.line, ch: from }).replace(/--\[\[[\s\S]*?\]\]|--.*|"[^"\n]*"|'[^'\n]*'/g, ' ');
    // (this script's own functions: whether each takes anything)
    const fns = new Map(), std = Luau.std();
    for (const m of text.matchAll(/\bfunction\s+([A-Za-z_]\w*)\s*(?:<[^<>()]*>\s*)?\(\s*(\)?)|\b([A-Za-z_]\w*)\s*=\s*function\s*\(\s*(\)?)/g)) fns.set(m[1] || m[3], (m[1] ? m[2] : m[4]) ? 0 : 1);
    const isFn = n => (fns.has(n) ? fns.get(n) : std.get(n) instanceof Luau.LFn || SC_VMFN.includes(n) ? arg(n) : undefined);
    const seen = new Set(), once = (n, k) => { if (!seen.has(n)) { seen.add(n); add(n, k, '', k === 'k' ? undefined : isFn(n)); } };
    // (a function wanted there: a new one, with what the event gives it, then this script's own)
    if (want) {
      const ps = SC_EV[want[1]] || '';
      out.push({ text: 'function', key: 'function', displayText: `function(${ps}) … end`, className: 'sc-h m', hint: (c, d) => this.newFn(c, d, ps) });
      if (!w && !forced) { for (const n of fns.keys()) once(n, 'v'); return this.pick(out, '', from, p, true); }
    }
    for (const m of text.matchAll(/\b(?:(?:local|const)\s+(?:function\s+)?|function\s+(?:[\w.:]*\()?|for\s+|[(,]\s*)([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)/g)) for (const n of m[1].split(/\s*,\s*/)) if (n !== 'function' && !SC_KW.has(n)) once(n, 'v');
    for (const n of SC_KW) once(n, 'k'); once('const', 'k'); for (const n of SC_ATOM) once(n, 'k'); for (const n of this.known) once(Luau.dec(n), 'g');
    return this.pick(out, w, from, p, forced);
  },
  /** those that start with what's typed (then those that have it in them), a few of them */
  pick(l, w, from, p, forced) {
    const lo = w.toLowerCase(), key = x => x.key || x.text, a = l.filter(x => key(x).toLowerCase().startsWith(lo)), b = lo.length > 1 ? l.filter(x => { const t = key(x).toLowerCase(); return !t.startsWith(lo) && t.includes(lo); }) : [];
    const s = x => (x.hint && x.fn === undefined ? -1 : key(x).startsWith(w) ? 0 : 1), all = a.sort((x, y) => s(x) - s(y) || (x.text < y.text ? -1 : 1)).concat(b.sort((x, y) => (x.text < y.text ? -1 : 1))).slice(0, 80);
    if (!all.length || (all.length === 1 && all[0].text === w && !forced && (all[0].fn === undefined || this.called(p)))) return null;
    return { list: all, from: CodeMirror.Pos(p.line, from), to: p };
  },
  /** is what's right after p a call's already: "(", a string, a table? */
  called(p) { return /^\s*(?:[({"'`]|\[=*\[)/.test(this.cm.getLine(p.line).slice(p.ch)); },
  /** a function's name accepted (Enter, Tab, a click): its ( ) with it (their ask, 2026-12-23: "add "()" like when enter on a function or
      other need "()""), as Roblox Studio's: the cursor in it, or after it if it takes nothing. One that's given a function or a name in
      quotes: what that can be, shown at once */
  call(cm, d, x) {
    const has = this.called(d.to), at = d.from.ch + x.text.length;
    cm.operation(() => {
      cm.replaceRange(x.text + (has ? '' : '()'), d.from, d.to, 'complete');
      cm.setCursor({ line: d.from.line, ch: at + (has ? 0 : x.fn ? 1 : 2) });
    });
    if (!has && SC_THEN.test(x.text)) setTimeout(() => { if (this.cm === cm && cm.hasFocus() && !cm.state.completionActive) this.hint(false); }, 0);
  },
  /** a new function written where one's wanted: its names, a line to write in, its end */
  newFn(cm, d, ps) {
    const ind = cm.getLine(d.from.line).match(/^\s*/)[0];
    cm.operation(() => { cm.replaceRange(`function(${ps})\n${ind}\t\n${ind}end`, d.from, d.to, 'complete'); cm.setCursor({ line: d.from.line + 1, ch: ind.length + 1 }); });
  },
  /** what the hints are shown in, the editor's and the Command Bar's: over the whole page, from its corner. (In a box further in, CodeMirror's
      show-hint puts a list that has to open upward far off: it adds the box's place where it should take it off) */
  popIn() {
    let e = StudioUI.el.querySelector('.sc-pop');
    if (!e) { e = document.createElement('div'); e.className = 'sc-pop'; StudioUI.el.appendChild(e); }
    const z = UI.scale || 1;
    e.style.zoom = 1 / z; e.style.fontSize = this.fsize() * z + 'px';
    return e;
  },
  fsize() { return this.size; },
  hint(forced) {
    const cm = this.cm;
    // (Enter on a name that's typed in full is a new line, not just the list shut: "do", Enter)
    const full = c => { const p = c.getCursor(), w = /\w*$/.exec(c.getLine(p.line).slice(0, p.ch))[0]; return !!this.hintAt && this.hintAt.text === w; };
    cm.showHint({ hint: () => { try { const d = this.names(forced); if (d) CodeMirror.on(d, 'select', x => { this.hintAt = x; }); return d; } catch (e) { return null; } }, completeSingle: forced, alignWithWord: true, closeCharacters: /[\s()[\]{};,"']/, container: this.popIn(),
      extraKeys: { Enter: (c, h) => { if (full(c) && (this.hintAt.fn === undefined || this.called(c.getCursor()))) { h.close(); this.onEnter(); } else h.pick(); }, Tab: (c, h) => { h.pick(); } } });
  }
};
