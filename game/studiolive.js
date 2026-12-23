/* =====================================================================
   studiolive.js — the Map Studio's Play Test with everything still open
   (their ask, 2026-12-23: "can you make my studio's play test the same as
   roblox studio like dont close all the UI while play testing"). The game
   runs in the 3D view, in between the panels (studio.js test; core.js
   View), and the Explorer, Properties and the Command Bar are on the game
   that's running, not on the map: what's made, changed or deleted there is
   gone again when it stops, as in Roblox Studio.
     There are two of it, as Roblox's: this player's game (Client) and the
   server's. The ribbon's Client / Server button says which one the panels
   are on. On the server's, the camera isn't the player's any more: it flies
   about, as it does while you edit.
     The keyboard is the game's, or a panel's once you've clicked in one (a
   click in the 3D view gives it back).
     What's in it: Instances (rbx.js), of RbxGame's two worlds.
   ===================================================================== */
'use strict';

/** what Properties has for each class and under which heading, as Roblox Studio's (its API's own categories):
    class|heading:property,property;heading:... Only what the scripts here have (rbx_data.js), none that it hides itself */
const SDL_SHOWN = `Instance|Behavior:Archivable
Atmosphere|State:Color,Decay,Glare,Haze;Appearance:Density,Offset,StartDistance
Attachment|Transform:Position,Orientation;Appearance:Visible;Derived Data:Axis,SecondaryAxis;Derived World Data:WorldPosition,WorldOrientation,WorldAxis,WorldSecondaryAxis
ClickDetector|Image:CursorIcon;Data:MaxActivationDistance
Clouds|State:Color,Enabled;Appearance:Cover,Density
Explosion|Data:BlastPressure,BlastRadius,DestroyJointRadiusPercent,ExplosionType,Position,TimeScale,Visible
FaceInstance|Data:Face
Humanoid|Jump Settings:AutoJumpEnabled,JumpHeight,JumpPower,UseJumpPower;Control:AutoRotate,FloorMaterial,Jump,MoveDirection,PlatformStand,SeatPart,Sit,TargetPoint,WalkToPart,WalkToPoint;Game:AutomaticScalingEnabled,Health,HipHeight,MaxHealth,MaxSlopeAngle,WalkSpeed;Behavior:BreakJointsOnDeath,EvaluateStateMachine,RequiresNeck;Data:CameraOffset,DisplayDistanceType,DisplayName,HealthDisplayDistance,HealthDisplayType,NameDisplayDistance,NameOcclusion,RigType,RootPart
JointInstance|Behavior:Active,Enabled;Data:C0,C1,Part0,Part1
Light|Appearance:Brightness,Color,Enabled,Shadows
Lighting|Appearance:Ambient,Brightness,ColorShift_Bottom,ColorShift_Top,EnvironmentDiffuseScale,EnvironmentSpecularScale,GlobalShadows,LightAttenuationMode,LightingStyle,OutdoorAmbient,PrioritizeLightingQuality,ShadowSoftness;Ambient Occlusion:AmbientOcclusionIntensity;Data:ClockTime,GeographicLatitude,TimeOfDay;Exposure:ExposureCompensation;Fog:FogColor,FogEnd,FogStart
Mouse|Data:Hit,Icon,Origin,Target,TargetFilter,TargetSurface,UnitRay,ViewSizeX,ViewSizeY,X,Y
Player|Data:AccountAge,Character,DisplayName,MembershipType,UserId;Camera:CameraMaxZoomDistance,CameraMinZoomDistance,CameraMode,HealthDisplayDistance,NameDisplayDistance;Team:Neutral,Team,TeamColor
Players|Behavior:CharacterAutoLoads;Data:LocalPlayer,MaxPlayers,RespawnTime
PostEffect|State:Enabled
ProximityPrompt|Data:ActionText,ClickablePrompt,CollisionGroup,Enabled,Exclusivity,GamepadKeyCode,HoldDuration,KeyboardKeyCode,MaxActivationDistance,MaxIndicatorDistance,ObjectText,RequiresLineOfSight,Style,UIOffset
ProximityPromptService|Data:Enabled,MaxIndicatorsVisible,MaxPromptsVisible
Sky|Appearance:CelestialBodiesShown,MoonAngularSize,MoonTextureId,SkyboxBk,SkyboxDn,SkyboxFt,SkyboxLf,SkyboxOrientation,SkyboxRt,SkyboxUp,StarCount,SunAngularSize,SunTextureId
Sound|Emitter:AcousticSimulationEnabled,RollOffMaxDistance,RollOffMinDistance,RollOffMode;Asset:IsLoaded,SoundId,TimeLength;Regions:LoopRegion,PlaybackRegion;Playback:Looped,PlaybackLoudness,PlaybackRegionsEnabled,PlaybackSpeed,Playing,TimePosition,Volume;Behavior:PlayOnRemove;Routing:SoundGroup
SoundService|Data:AmbientReverb,DistanceFactor,DopplerScale,RespectFilteringEnabled,RolloffScale
StarterPlayer|Camera:CameraMaxZoomDistance,CameraMinZoomDistance,CameraMode;Character:CharacterMaxSlopeAngle,CharacterWalkSpeed;Character Jump Settings:CharacterJumpHeight,CharacterJumpPower,CharacterUseJumpPower;Data:HealthDisplayDistance,NameDisplayDistance
Team|Data:AutoAssignable,TeamColor
WeldConstraint|Behavior:Active,Enabled;Parts:Part0,Part1
BasePart|Appearance:CastShadow,Color,Material,Reflectance,Transparency;Transform:Size,Position,Orientation;Pivot:PivotOffset;Behavior:Locked;Part:Anchored,CenterOfMass,Mass,Massless,RootPriority;Collision:CanCollide,CanQuery,CanTouch,CollisionGroup;Assembly:AssemblyAngularVelocity,AssemblyCenterOfMass,AssemblyLinearVelocity,AssemblyMass,AssemblyRootPart
BaseScript|Behavior:Disabled,Enabled,RunContext
BloomEffect|State:Intensity,Size,Threshold
BlurEffect|State:Size
BoolValue|Data:Value
BrickColorValue|Data:Value
CFrameValue|Data:Value
Camera|Data:CFrame,Focus,ViewportSize;Camera:CameraSubject,CameraType,FieldOfView
Color3Value|Data:Value
ColorCorrectionEffect|State:Brightness,ColorLutIntensity,Contrast,Saturation,TintColor
ColorGradingEffect|State:TonemapperPreset
Decal|Appearance:Color3,ColorMap,EmissiveStrength,EmissiveTint,ResampleMode,Rotation,Texture,TextureContent,Transparency,UVOffset,UVScale,ZIndex
DepthOfFieldEffect|State:FarIntensity,FocusDistance,InFocusRadius,NearIntensity
GuiBase2d|Data:AbsolutePosition,AbsoluteRotation,AbsoluteSize;Selection:SelectionGroup
IntValue|Data:Value
Model|Pivot:PrimaryPart,WorldPivot
Motor|Data:CurrentAngle,DesiredAngle,MaxVelocity
BodyColors|Data:HeadColor3,LeftArmColor3,LeftLegColor3,RightArmColor3,RightLegColor3,TorsoColor3
NumberValue|Data:Value
ObjectValue|Data:Value
PlayerGui|Data:CurrentScreenOrientation,ScreenOrientation;Appearance:SelectionImageObject
PointLight|Appearance:Range
RayValue|Data:Value
SpotLight|Appearance:Angle,Face,Range
StarterGui|Behavior:InteractionMode,VirtualCursorMode;Data:ScreenOrientation,ShowDevelopmentGui
StringValue|Data:Value
SunRaysEffect|State:Intensity,Spread
SurfaceLight|Appearance:Angle,Face,Range
Vector3Value|Data:Value
GuiObject|Data:Active,AnchorPoint,AutomaticSize,BackgroundColor3,BackgroundTransparency,BorderColor3,BorderMode,BorderSizePixel,InputSink,Interactable,LayoutOrder,Position,Rotation,Size,SizeConstraint,Visible,ZIndex;Behavior:ClipsDescendants;State:GuiState;Selection:NextSelectionDown,NextSelectionLeft,NextSelectionRight,NextSelectionUp,Selectable,SelectionOrder;Appearance:SelectionImageObject
LayerCollector|Data:Enabled,ResetOnSpawn,ZIndexBehavior
Texture|Appearance:OffsetStudsU,OffsetStudsV,StudsPerTileU,StudsPerTileV
UICorner|Individual Corners:BottomLeftRadius,BottomRightRadius,TopLeftRadius,TopRightRadius;Appearance:CornerRadius
UIFlexItem|Appearance:FlexMode,GrowRatio,ItemLineAlignment,ShrinkRatio
UIGradient|Appearance:Color,Enabled,Offset,Rotation,Scale,TileMode,Transparency,Type
UIPadding|Behavior:PaddingBottom,PaddingLeft,PaddingRight,PaddingTop
UIScale|Behavior:Scale
UIStroke|Appearance:ApplyStrokeMode,BorderOffset,BorderStrokePosition,Color,LineJoinMode,StrokeSizingMode,Thickness,Transparency,ZIndex;Data:Enabled
BillboardGui|Data:Active,Adornee,AlwaysOnTop,Brightness,CurrentDistance,DistanceStep,ExtentsOffset,ExtentsOffsetWorldSpace,LightInfluence,MaxDistance,PlayerToHideFrom,Size,SizeOffset,StudsOffset,StudsOffsetWorldSpace;Behavior:ClipsDescendants
CanvasGroup|Appearance:GroupColor3,GroupTransparency
Frame|Data:Style
GuiButton|Data:AutoButtonColor,Modal,Style;Selection:Selected
Part|Part:Shape
ScreenGui|Appearance:ClipToDeviceSafeArea,SafeAreaCompatibility,ScreenInsets;Data:DisplayOrder,IgnoreGuiInset
ScrollingFrame|Scrolling:AbsoluteCanvasSize,AbsoluteWindowSize,AutomaticCanvasSize,BottomImage,CanvasPosition,CanvasSize,ElasticBehavior,HorizontalScrollBarInset,MidImage,ScrollBarImageColor3,ScrollBarImageTransparency,ScrollBarThickness,ScrollingDirection,ScrollingEnabled,TopImage,VerticalScrollBarInset,VerticalScrollBarPosition
SurfaceGuiBase|Data:Active,Adornee,Face
TextBox|Data:ClearTextOnFocus,CursorPosition,MultiLine,SelectionStart,ShowNativeInput,TextEditable;Text:ContentText,FontFace,LineHeight,MaxVisibleGraphemes,OpenTypeFeatures,OpenTypeFeaturesError,PlaceholderColor3,PlaceholderText,RichText,Text,TextBounds,TextColor3,TextDirection,TextFits,TextScaled,TextSize,TextStrokeColor3,TextStrokeTransparency,TextTransparency,TextTruncate,TextWrapped,TextXAlignment,TextYAlignment
UIAspectRatioConstraint|Behavior:AspectRatio,AspectType,DominantAxis
UIGridStyleLayout|Data:AbsoluteContentSize;Behavior:FillDirection,SortOrder;Alignment:HorizontalAlignment,VerticalAlignment
UISizeConstraint|Behavior:MaxSize,MinSize
UITextSizeConstraint|Behavior:MaxTextSize,MinTextSize
VideoFrame|Video:IsLoaded,Looped,Playing,Resolution,RollOffMaxDistance,RollOffMinDistance,RollOffMode,TimeLength,TimePosition,Video,Volume
ViewportFrame|Appearance:Ambient,LightColor,LightDirection;Data:CurrentCamera;Image:ImageColor3,ImageTransparency
Workspace|Behavior:FallenPartsDestroyHeight,Gravity;Data:CurrentCamera,DistributedGameTime
WorldModel|Behavior:UseWorkspaceCollisionGroups
ImageButton|Image:HoverImage,Image,ImageColor3,ImageRectOffset,ImageRectSize,ImageTransparency,IsLoaded,PressedImage,ResampleMode,ScaleType,SliceCenter,SliceScale,TileSize
ImageLabel|Image:Image,ImageColor3,ImageRectOffset,ImageRectSize,ImageTransparency,IsLoaded,ResampleMode,ScaleType,SliceCenter,SliceScale,TileSize
SurfaceGui|Data:AlwaysOnTop,Brightness,LightInfluence,MaxDistance,ToolPunchThroughDistance;Sizing:CanvasSize,PixelsPerStud,SizingMode;Behavior:ClipsDescendants;Appearance:ZOffset
TextButton|Text:ContentText,FontFace,LineHeight,MaxVisibleGraphemes,OpenTypeFeatures,OpenTypeFeaturesError,RichText,Text,TextBounds,TextColor3,TextDirection,TextFits,TextScaled,TextSize,TextStrokeColor3,TextStrokeTransparency,TextTransparency,TextTruncate,TextWrapped,TextXAlignment,TextYAlignment
TextLabel|Text:ContentText,FontFace,LineHeight,MaxVisibleGraphemes,OpenTypeFeatures,OpenTypeFeaturesError,RichText,Text,TextBounds,TextColor3,TextDirection,TextFits,TextScaled,TextSize,TextStrokeColor3,TextStrokeTransparency,TextTransparency,TextTruncate,TextWrapped,TextXAlignment,TextYAlignment
UIGridLayout|Data:AbsoluteCellCount,AbsoluteCellSize;Appearance:CellPadding,CellSize;Behavior:FillDirectionMaxCells,StartCorner
UIListLayout|Alignment:HorizontalFlex,ItemLineAlignment,VerticalFlex;Appearance:Padding;Behavior:Wraps
UIPageLayout|Appearance:Animated,Circular,EasingDirection,EasingStyle,Padding,TweenTime;Data:CurrentPage;Input:GamepadInputEnabled,ScrollWheelInputEnabled,TouchInputEnabled
UITableLayout|Appearance:FillEmptySpaceColumns,FillEmptySpaceRows,Padding;Behavior:MajorAxis`;
/** the services the Explorer lists, in Roblox Studio's order */
const SDL_TOP = ['Workspace', 'Players', 'Lighting', 'ReplicatedFirst', 'ReplicatedStorage', 'ServerScriptService', 'ServerStorage', 'StarterGui', 'StarterPack', 'StarterPlayer', 'Teams', 'SoundService'];
/** Properties' headings, first to last (any other: where the '' is) */
const SDL_HEADS = ['Data', 'Appearance', 'Transform', 'Pivot', 'Game', 'Control', 'Character', 'Camera', 'Text', 'Image', 'Parts', '', 'Behavior', 'Part', 'Collision', 'Assembly', 'Derived Data', 'Derived World Data'];
/** the icons of what a map has none of by itself (INST_UI has the rest) */
const SDL_ICON = { Model: 'model', Folder: 'folder', Workspace: 'map', Players: 'team', Teams: 'team', Team: 'team', Player: 'rig', Humanoid: 'human', Backpack: 'spack', PlayerGui: 'sgui', PlayerScripts: 'sps', Camera: 'cam', Terrain: 'map', Explosion: 'fx' };
/** the Studio's buttons that do in a test what they always do; those that are done on the game that's running (act). Any other is the map's */
const SDL_SAME = new Set(['tab', 'nopanels', 'layout', 'stop', 'exit', 'who', 'cat', 'uexp', 'hist', 'oclear', 'oline', 'export', 'exportdl', 'm-file', 'm-part', 'm-ui', 'm-script', 'm-obj', 'm-mat', 'm-color']);
const SDL_LIVE = new Set(['side', 'lrow', 'lref', 'fold', 'copy', 'cut', 'paste', 'pinto', 'dup', 'del', 'rename', 'group', 'folder', 'ungroup', 'selkids', 'script', 'focus', 'anchor', 'lock', 'mat', 'tmat', 'col', 'ins', 'iobj', 'iui', 'attradd', 'attrdel', 'mapset', 'mlight']);
/** the parts a test can make: Insert's names -> [class, Shape] */
const SDL_PARTS = { block: ['Part', 'Block'], ball: ['Part', 'Ball'], cyl: ['Part', 'Cylinder'], wedge: ['WedgePart'], cw: ['CornerWedgePart'], model: ['Model'], folder: ['Folder'] };
/** what the Explorer's rows show of a thing: one of these changed, or anything come, gone or moved, and it's drawn again */
const SDL_SEEN = new Set(['Name', 'Transparency', 'Enabled', 'Visible', 'Anchored', 'Color', 'Shape', 'Parent']);
const SDL_MANY = ['V3', 'V2', 'CF', 'U2', 'UD'];          // types of more than one number: a row each under a ▸
const SDL_ROWS = 900;             // rows the Explorer shows at most
const SDL_EVERY = 160;            // ms: how often the panels are brought up to what's running
const SDL_BOX = '#2fb6ff';        // round what's selected, in the 3D view (as while you edit)

const SdLive = {
  on: false,                      // a test's on
  came: false,                    // ... and its worlds are up (their language is fetched first, the first time)
  side: 'client',                 // whose game the panels are on: this player's, or the server's
  keys: false,                    // a panel has the keyboard, not the game
  sel: [],                        // what's selected in it
  opened: new Set(),              // the rows that are open in the Explorer
  anchor: null,                   // the row Shift goes on from
  clip: null,                     // what's been copied: { side, l }
  keep: null,                     // what was selected in the map: selected again after
  told: false,                    // (that a script changed in a test counts from the next one on: said once)
  nums: new WeakMap(), numN: 0,   // an Instance -> its number in the panels' HTML
  rows: new Map(), order: [],     // the rows there are: a number -> its Instance; the Instances from top to bottom
  cells: [], propKey: '', propSel: '', heads: new Map(), shown: null,          // Properties' fields: { el, f, n, m, sub, k, s }; what they're for; a class -> its headings
  drawT: 0, stale: false, lines: [], seenSel: null,

  /** the world the panels are on (null: not up yet) */
  vm() { return this.on && RbxGame.on ? (this.side === 'server' ? RbxGame.sv : RbxGame.cv) : null; },
  /** the camera's the editor's, not the player's: on the server's game, with a mouse (a phone's fingers are the game's) */
  get free() { return this.on && this.side === 'server' && Input.scheme !== 'touch'; },

  // ---------------------------------------------------------------- begun, over
  init() {
    // who has the keyboard: whatever was pressed last
    addEventListener('pointerdown', e => {
      if (!this.on || !e.target.closest) return;
      if (e.target === Input.canvas || e.target.closest('#hud, #prompts, #screengui, #t-pad, #t-btns, #t-stick')) this.focus(false);
      else if (e.target.closest('#studio .sdk, #studio .sc, #studio .sd-cmd, #studio .sd-menu')) this.focus(true);
    }, true);
    // (the free camera: a click in the 3D view selects, as while you edit)
    Input.canvas.addEventListener('click', e => { if (this.free && this.came && !Input.locked) this.pickAt(e); });
  },
  focus(on) {
    if (!on) { const a = document.activeElement; if (a && a !== document.body && StudioUI.el.contains(a)) a.blur(); }
    if (this.keys === on) return;
    this.keys = on;
    this.letGo();
    StudioUI.status();
  },
  letGo() { Input.clearHeld(); Studio.keys.clear(); },
  /** a test begins (studio.js test, before the map's own selection goes) */
  begin() {
    const ob = Studio.objNow();
    this.keep = { ids: ob ? [] : Studio.sel.slice(), objs: ob ? Studio.objList().map(o => ({ id: o.id, path: o.path.slice() })) : [] };
    this.on = true; this.came = this.told = this.keys = false; this.side = 'client'; this.sel = []; this.opened = new Set(); this.anchor = this.clip = this.seenSel = null;
    this.nums = new WeakMap(); this.rows = new Map(); this.order = []; this.cells = []; this.propKey = this.propSel = ''; this.drawT = 0; this.stale = true;
  },
  /** ... and is over: the map's panels again, what was selected in it selected */
  end() {
    this.on = this.came = this.keys = false; this.sel = []; this.clip = this.anchor = null; this.opened = new Set(); this.rows = new Map(); this.order = []; this.cells = [];
    for (const m of this.lines) { World.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.lines = [];
    document.body.classList.remove('sd-server');
    const K = this.keep || { ids: [], objs: [] }, ids = K.ids.filter(id => Studio.view.has(id)), objs = K.objs.filter(o => Studio.view.has(o.id) && Inst.find(Studio.view.get(o.id), o.path));
    this.keep = null;
    StudioUI.exHtml = ''; StudioUI.propKey = null; StudioUI.scrollSel = null;
    if (objs.length) Studio.selectObjs(objs, [], false); else Studio.select(ids);
  },
  /** each frame of a test */
  tick() {
    const vm = this.vm(), now = performance.now();
    if (vm && !this.came) { this.came = true; this.arrive(vm); }
    if (now - this.drawT > SDL_EVERY) {
      this.drawT = now;
      if (this.sel.some(q => q.dead || !q.top)) { this.sel = this.sel.filter(q => !q.dead && q.top); this.stale = true; StudioUI.status(); }
      if (this.stale) StudioUI.renderExplorer();
      StudioUI.renderProps();
    }
    this.outline();
  },
  /** the worlds are up: what was open and selected in the map is in them too */
  arrive(vm) {
    for (const w of [RbxGame.cv, RbxGame.sv]) if (w) w.hooks.push({ set: (o, k) => { if (SDL_SEEN.has(k)) this.stale = true; }, par: () => { this.stale = true; } });
    // (Models and Folders are folded away till they're opened, the rest open till it's folded away: studioui.js renderExplorer)
    const U = StudioUI, was = q => { const F = q.from; if (F) return F.path.length || !(q.cls.name === 'Model' || q.cls.name === 'Folder') ? !U.shut.has([F.id, ...F.path].join('/')) : U.opened.has(F.id); const u = Object.keys(INST_K.svcs).find(k => INST_K.svcs[k] === q.cls.name); return !!u && !U.shut.has(SD_SVC_ID(u)); };
    for (const q of vm.game.all()) if (q.kids.length && was(q)) this.opened.add(q);
    this.opened.add(vm.workspace);
    this.select(this.keep.ids.map(id => this.find(vm, id)).concat(this.keep.objs.map(o => this.find(vm, o.id, o.path))));
  },
  /** one of the map's selected in it, if it's still there (the script editor's Ctrl+Alt+K) */
  show(id, path) { const vm = this.vm(), q = vm && this.find(vm, id, path); if (q) this.select([q]); else StudioUI.note('It isn\'t in the game that\'s running.'); },
  /** what a thing of the map's (an item's id, where in it) became */
  find(vm, id, path) {
    const v = Studio.view.get(id);
    let q = (vm.items && vm.items.get(id)) || null;
    if (!q && v && sdIsSvc(v)) { const n = INST_K.svcs[v.u]; q = n ? vm.service(n) || vm.service('StarterPlayer').kid(n) : null; }
    for (const i of path || []) q = (q && q.kids.find(k => k.from && k.from.path[k.from.path.length - 1] === i)) || null;
    return q && !q.dead ? q : null;
  },
  /** the panels on the other one's game: what's selected and open there too, where it's in both */
  turn() {
    if (!this.came) return;
    const was = this.sel, open = [...this.opened];
    this.side = this.side === 'client' ? 'server' : 'client';
    const vm = this.vm(), N = this.side === 'server' ? RbxGame.sn : RbxGame.cn, there = q => (q.cls.svc ? vm.service(q.cls.name) : (q.id !== null && N.get(q.id)) || null);
    this.opened = new Set(open.map(there).filter(Boolean)); this.opened.add(vm.workspace); this.anchor = null;
    document.body.classList.toggle('sd-server', this.free);
    // (the camera let go of where it is; back on the player's game, the player's own again)
    if (this.free) {
      const c = World.camera, r = new THREE.Euler().setFromQuaternion(c.quaternion, 'YXZ');
      Object.assign(Studio.cam, { x: c.position.x, y: c.position.y, z: c.position.z, yaw: r.y, pitch: clamp(r.x, -1.55, 1.55) });
      G.cam.mode = 'tp';
      Input.unlock();
    }
    this.letGo();
    this.select(was.map(there));
    StudioUI.renderRibbon();
    StudioUI.note(this.side === 'server' ? 'The server\'s game: the Explorer, Properties and the Command Bar are on it, and the camera flies.' : 'The player\'s game (Client): the Explorer, Properties and the Command Bar are on it.');
  },

  // ---------------------------------------------------------------- what's selected
  num(q) { let n = this.nums.get(q); if (!n) this.nums.set(q, n = ++this.numN); return n; },
  select(l) {
    this.sel = [...new Set(l.filter(q => q && !q.dead))];
    for (const q of this.sel) for (let p = q.parent; p; p = p.parent) this.opened.add(p);
    this.draw();
  },
  draw() { StudioUI.renderExplorer(); StudioUI.renderProps(); StudioUI.status(); StudioUI.renderTools(); },
  /** the outermost of what's selected */
  tops() { const s = new Set(this.sel); return this.sel.filter(q => { for (let p = q.parent; p; p = p.parent) if (s.has(p)) return false; return true; }); },
  /** a row clicked: it alone; ctrl: it too, or not any more; shift: every one from the last to it */
  pick(r, ctrl, shift) {
    const q = this.rows.get(+r.dataset.l), O = this.order;
    if (!q) return;
    if (shift && this.anchor && O.includes(this.anchor)) {
      const i = O.indexOf(this.anchor), j = O.indexOf(q), l = O.slice(Math.min(i, j), Math.max(i, j) + 1);
      this.select(ctrl ? this.sel.concat(l) : l);
      return;
    }
    this.anchor = q;
    this.select(!ctrl ? [q] : this.sel.includes(q) ? this.sel.filter(x => x !== q) : this.sel.concat(q));
  },
  /** a click in the 3D view: the part there, or the Model it's in (Alt: the part itself), as while you edit */
  pickAt(e) {
    const vm = this.vm(), r = Studio.rayAt(e.clientX, e.clientY), T = RbxT, o = T.v3(r.origin.x * 2, r.origin.y * 2, r.origin.z * 2), d = T.v3(r.direction.x, r.direction.y, r.direction.z), add = e.ctrlKey || e.metaKey || e.shiftKey;
    let best = null, t = 4000;
    for (const q of vm.parts) { if (q.val('Locked')) continue; const h = RbxLib.ray(RbxLib.solid(q), o, d, t); if (h && h.t < t) { t = h.t; best = q; } }
    if (best && !e.altKey) for (let p = best.parent; p && p !== vm.workspace; p = p.parent) if (p.cls.name === 'Model') best = p;
    if (!best) { if (!add) this.select([]); return; }
    this.anchor = best;
    this.select(!add ? [best] : this.sel.includes(best) ? this.sel.filter(x => x !== best) : this.sel.concat(best));
  },

  // ---------------------------------------------------------------- the Explorer
  icon(q) {
    const c = q.cls.name;
    if (q.is('BasePart')) return { ball: 'ball', cyl: 'cyl', wedge: 'ramp', corner: 'cw' }[RbxLib.shapeOf(q)] || 'part';
    if (SDL_ICON[c]) return SDL_ICON[c];
    if (INST_UI[c]) return INST_UI[c].ic;
    return q.is('JointInstance') ? 'weld' : q.is('LuaSourceContainer') ? 'script' : 'config';
  },
  name(q) { return Luau.dec(q.name); },
  /** what's in it, as the Explorer lists it: in the Workspace the Camera, then Models and Folders, then parts, then the rest */
  kids(q) {
    if (q.cls.name !== 'Workspace') return q.kids;
    const rank = o => (o.cls.name === 'Camera' ? 0 : o.cls.name === 'Model' || o.cls.name === 'Folder' ? 1 : o.is('BasePart') ? 2 : 3);
    return q.kids.map((o, i) => [rank(o), i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  },
  explorer(box) {
    const U = StudioUI, vm = this.vm();
    let html = '<div class="sd-hn">Starting the game…</div>';
    this.stale = false;
    if (vm) {
      const q = U.q || '', sel = new Set(this.sel), out = [], rows = this.rows = new Map(), order = this.order = [], hit = new Map();
      let n = 0, cut = 0;
      const has = o => { let h = hit.get(o); if (h === undefined) { h = this.name(o).toLowerCase().includes(q) || o.cls.name.toLowerCase() === q; for (const k of o.kids) if (has(k)) h = true; hit.set(o, h); } return h; };
      const shut = o => (o.cls.m.Visible ? o.val('Visible') === false : false);
      const walk = (o, d, svc) => {
        if (q && !has(o)) return;
        if (++n > SDL_ROWS && !sel.has(o)) { cut++; return; }
        const l = this.num(o), some = o.kids.length > 0, open = some && (this.opened.has(o) || !!q), part = o.is('BasePart');
        const off = part ? o.val('Transparency') >= 1 : o.is('BaseScript') || o.is('LayerCollector') ? !o.val('Enabled') : shut(o);
        rows.set(l, o); order.push(o);
        out.push(`<button class="sd-row lv${svc ? ' svc' : ''}${sel.has(o) ? ' on' : ''}${off ? ' ghost' : ''}" data-sd="lrow" data-l="${l}"${svc ? '' : ' draggable="true"'} style="--d:${d}" title="${o.cls.name}">`
          + (some ? `<i class="sd-tw${open ? ' open' : ''}" data-sd="fold" data-k="${l}" title="${open ? 'Fold away' : 'Show what\'s in it'}">${sduSvg('chev')}</i>` : '<i class="sd-tw none"></i>')
          + `${sduSvg(this.icon(o))}<span>${escapeHtml(this.name(o))}</span><i class="sd-add" data-sd="m-obj" data-l="${l}" title="Insert Object">${sduSvg('plus')}</i>`
          + (part && !o.char ? `${o.val('Anchored') ? '' : '<i class="sd-unanch" title="Unanchored: it falls (physics)"></i>'}<i class="sd-chip" style="background:${RbxT.toHex(o.val('Color'))}"></i>` : '') + '</button>');
        if (open) for (const k of this.kids(o)) walk(k, d + 1);
      };
      for (const s of SDL_TOP) { const o = vm.game.kids.find(k => k.cls.name === s); if (o) walk(o, 0, true); }
      html = out.join('') + (cut ? `<div class="sd-more">${cut} more: filter to find them</div>` : '') + (!out.length ? '<div class="sd-more">Nothing in the game called that.</div>' : '') + '<div class="sd-lpad"></div>';
    }
    if (html !== U.exHtml || !box.firstChild) { const y = box.scrollTop; box.innerHTML = U.exHtml = html; box.scrollTop = y; }
    const top = this.sel[0] || null;
    if (top !== this.seenSel) { const on = box.querySelector('.sd-row.on'); if (on || !top) { this.seenSel = top; if (on) on.scrollIntoView({ block: 'nearest' }); } }
  },
  row(q) { const l = this.nums.get(q), box = StudioUI.P && StudioUI.P.explorer.querySelector('.sd-list'); return (l && box && box.querySelector(`.sd-row[data-l="${l}"]`)) || null; },
  /** a row clicked twice: a script opens; on the server's game, the camera goes to it */
  twice(r) { const q = this.rows.get(+r.dataset.l); if (!q) return; if (q.is('LuaSourceContainer')) this.open(q); else if (this.free) { this.select([q]); this.look(); } },
  /** the right-click menu */
  ctxMenu(x, y, r) {
    const U = StudioUI, q = r && this.rows.get(+r.dataset.l);
    if (!this.came) return;
    if (q && !this.sel.includes(q)) this.select([q]); else if (!q) this.select([]);
    U.closeMenus();
    const S = this.sel, one = S.length === 1 ? S[0] : null, fix = !S.length || S.every(o => this.fixed(o)), clip = !!this.clip && this.clip.side === this.side, groups = S.some(o => o.cls.name === 'Model' || o.cls.name === 'Folder');
    const I = (k, label, ic, key, dis) => `<button class="sd-mi" data-sd="${k}"${k === 'm-obj' && one ? ` data-l="${this.num(one)}" data-more="1"` : ''}${dis ? ' disabled' : ''}>${ic ? sduSvg(ic) : '<i class="sd-mi-sp"></i>'}<span>${label}</span>${key ? `<small>${key}</small>` : ''}</button>`, sep = '<div class="sd-msep"></div>';
    const m = document.createElement('div');
    m.className = 'sd-menu ctx'; m.dataset.k = 'ctx';
    m.innerHTML = (one && one.is('LuaSourceContainer') ? I('script', 'Open Script', 'script', 'Double-click') + sep : '') + I('cut', 'Cut', 'cut', 'Ctrl+X', fix) + I('copy', 'Copy', 'copy', 'Ctrl+C', fix) + I('paste', 'Paste', 'paste', 'Ctrl+V', !clip)
      + I('pinto', 'Paste Into', 'paste', 'Ctrl+Shift+V', !clip || !one) + I('dup', 'Duplicate', 'dup', 'Ctrl+D', fix) + I('del', 'Delete', 'del', 'Del', fix) + I('rename', 'Rename', 'rename', 'F2', !one || fix)
      + sep + I('group', 'Group', 'model', 'Ctrl+G', fix) + I('folder', 'Group as a Folder', 'folder', 'Ctrl+Alt+G', fix) + I('ungroup', 'Ungroup', 'ungroup', 'Ctrl+U', !groups)
      + I('selkids', 'Select Children', 'select', '', !S.some(o => o.kids.length)) + (this.free ? I('focus', 'Zoom to', 'eye', 'F', !S.some(o => this.boxOf(o))) : '')
      + sep + I('m-obj', 'Insert Object', 'plus', '', !one);
    U.el.appendChild(m);
    const z = UI.scale || 1;
    m.style.left = Math.max(4, Math.min(x / z, innerWidth / z - m.offsetWidth - 8)) + 'px';
    m.style.top = Math.max(4, Math.min(y / z, innerHeight / z - m.offsetHeight - 8)) + 'px';
    U.menu = m;
    Sfx.play('click', 0.3);
  },
  /** a menu's rows in a test (studioui.js openMenu): Insert Object, every class there is, by kind (in what the + was on, or what's selected);
      Part, those a test can make. '': as it always is */
  menuHtml(kind) {
    if (kind === 'm-part') return '<div class="sd-mh">Parts <small>in the game that\'s running</small></div>' + Object.keys(SDL_PARTS).map(k => `<button class="sd-mi" data-sd="ins" data-k="${k}">${sduSvg(SD_INSERT[k] ? SD_INSERT[k].ic : k)}${SD_INSERT[k] ? SD_INSERT[k].n : SDL_PARTS[k][0]}</button>`).join('') + `<button class="sd-mi" data-sd="m-obj">${sduSvg('plus')}Insert Object…</button>`;
    if (kind !== 'm-obj') return '';
    if (!this.came) return '<div class="sd-hn">Starting the game…</div>';
    const b = c => `<button class="sd-mi" data-sd="iobj" data-k="${c}" data-n="${c.toLowerCase()}"${INST_UI[c] ? ` title="${escapeHtml(INST_UI[c].tip)}"` : ''}>${sduSvg(SDL_ICON[c] || (INST_UI[c] ? INST_UI[c].ic : /Part$/.test(c) ? 'part' : /Weld|Motor|Joint/.test(c) ? 'weld' : 'config'))}${c}</button>`;
    const g = (n, l) => (l.length ? `<div class="sd-og"><div class="sd-mh">${n}</div>${l.map(b).join('')}</div>` : ''), can = c => { const C = Rbx.CLS.get(c); return !!C && C.make && !C.svc; };
    const first = ['Part', 'WedgePart', 'CornerWedgePart', 'Model', 'Folder'].filter(can), had = new Set(first);
    const cats = SDU_OBJ_CATS.map(([n, t]) => { const l = Object.keys(INST_SCHEMA).filter(c => INST_SCHEMA[c].t === t && !had.has(c) && can(c)); for (const c of l) had.add(c); return g(n, l); });
    return '<input class="sd-mq2" placeholder="Search objects" maxlength="30"><div class="sd-mscroll">' + g('Parts and groups', first) + cats.join('') + g('More', [...Rbx.CLS.keys()].filter(c => can(c) && !had.has(c)).sort()) + '</div>';
  },

  // ---------------------------------------------------------------- Properties
  /** class c's headings: [[heading, [names]]] */
  headsOf(cls) {
    let H = this.heads.get(cls);
    if (H) return H;
    if (!this.shown) this.shown = new Map(SDL_SHOWN.split('\n').map(l => { const [c, r] = l.split('|'); return [c, r.split(';').map(x => { const [g, p] = x.split(':'); return [g, p.split(',')]; })]; }));
    const M = new Map();
    for (let c = cls; c; c = c.sup) for (const [g, l] of this.shown.get(c.name) || []) M.set(g, (M.get(g) || []).concat(l.filter(n => cls.m[n] && cls.m[n].k === 'p')));
    H = [...M].map(([g, l]) => [g, g === 'Transform' ? l : [...new Set(l)].sort()]);
    this.heads.set(cls, H);
    return H;
  },
  /** property n of a class, its field (m: its member, rbx.js) */
  field(c, n, m, h) {
    const f = 'l:' + n, t = m.t, ro = `<span class="sdq-ro sd-sel-all" data-ro="${n}"></span>`;
    if (t[0] === 'I' && (t.length === 1 || Rbx.CLS.has(t.slice(1)))) return `<button class="sd-ref" data-sd="lref" data-k="${n}" title="Select it"><span data-ro="${n}"></span></button>`;
    if (m.ro || t === 'FT') return t === 'any' || t === 'PP' ? '' : ro;
    if (t[0] === 'E') return `<select class="sd-sel" data-f="${f}">${RbxT.ENUMS.get(t.slice(1)).items.map(e => `<option value="${e.name}">${e.name}</option>`).join('')}</select>`;
    if (SDL_MANY.includes(t)) return `<i class="sd-ux${StudioUI.uexp.has(f) ? ' open' : ''}" data-sd="uexp" data-k="${f}">${sduSvg('chevR')}</i><input class="sd-t sd-vec" data-f="${f}" spellcheck="false">`;
    switch (t) {
      case 'b': return h.ck(f, false);
      case 'n': case 'd': case 'i': { const s = sduSlide(c, n, f, 0, null); return h.numIn(f, 0, s ? 'hs' : '') + s; }
      case 's': return `<input class="sd-t" data-f="${f}" maxlength="5000" spellcheck="false">`;
      case 'C3': return `<input type="color" data-f="${f}"><span class="sdq-ro" data-ro="${n}"></span>`;
      case 'NR': case 'NS': case 'CS': case 'RC': case 'BC': return `<input class="sd-t" data-f="${f}" spellcheck="false">`;
    }
    return '';
  },
  /** the rows under one that's open: a Vector3's X, Y and Z, a CFrame's Position and Orientation... */
  subs(n, t) { return { V3: ['X', 'Y', 'Z'], V2: ['X', 'Y'], CF: ['Position', 'Orientation'], U2: ['X Scale', 'X Offset', 'Y Scale', 'Y Offset'], UD: ['Scale', 'Offset'] }[t].map((l, i) => `<div class="sdq-r sub"><span>${l}</span><div><input class="${t === 'CF' ? 'sd-t sd-vec' : 'sd-n'}" data-f="l:${n}:${i}" spellcheck="false"></div></div>`).join(''); },
  props(box, force) {
    const U = StudioUI, vm = this.vm();
    this.sel = this.sel.filter(q => !q.dead && !!q.top);
    const l = this.sel, one = l.length === 1 ? l[0] : null, at = q => (q.at ? [...q.at].map(([k, v]) => k + ':' + Luau.typeOf(v)).join() : '');
    const who = JSON.stringify([!!vm, this.side, l.map(q => this.num(q))]), key = who + JSON.stringify([[...U.cats], [...U.uexp], one ? at(one) : 0]);
    // (the same thing still, or a field of it's being typed in: only its values)
    if (box.firstChild && !force && (key === this.propKey || (who === this.propSel && U.typing() && box.contains(document.activeElement)))) { this.refresh(); return; }
    const y = who === this.propSel ? box.scrollTop : 0;
    this.propKey = key; this.propSel = who; this.cells = [];
    if (!vm || !l.length) {
      box.innerHTML = `<div class="sd-hint">${vm ? 'Pick something in the Explorer. It\'s the game that\'s running: what you change in it shows at once, and it\'s all as it was again when the test stops.' : 'Starting the game…'}</div>`;
      return;
    }
    const h = U.kit(), c0 = l[0].cls, row = h.row, G = new Map([['Data', []]]), svc = l.some(q => q.cls.svc), all = n => l.every(q => q.cls.m[n] && q.cls.m[n].k === 'p' && q.cls.m[n].t === c0.m[n].t);
    G.get('Data').push(row('Name', svc ? '<span class="sdq-ro" data-ro="Name"></span>' : '<input class="sd-t" data-f="l:Name" maxlength="100" spellcheck="false">') + row('ClassName', '<span class="sdq-ro sd-sel-all" data-ro="ClassName"></span>')
      + row('Parent', '<button class="sd-ref" data-sd="lref" data-k="Parent" title="Select it"><span data-ro="Parent"></span></button>'));
    for (const [g, names] of this.headsOf(c0)) for (const n of names) {
      const m = c0.m[n], x = all(n) ? this.field(c0.is.has('BasePart') ? 'Part' : c0.name, n, m, h) : '';
      if (!x) continue;
      if (!G.has(g)) G.set(g, []);
      G.get(g).push(row(n, x) + (!m.ro && U.uexp.has('l:' + n) && SDL_MANY.includes(m.t) ? this.subs(n, m.t) : ''));
    }
    if (one && one.is('LuaSourceContainer')) G.get('Data').push(row('Source', `<button class="sd-tg ic" data-sd="script">${sduSvg('script')}Open</button>`, 'The script, as the map has it'));
    const mid = SDL_HEADS.indexOf(''), rank = g => { const i = SDL_HEADS.indexOf(g); return i < 0 ? mid : i; };
    let out = `<div class="sdq-t">${sduSvg(this.icon(l[0]))}${one ? escapeHtml(this.name(one)) : l.length + ' selected'} <small>${one ? c0.name + ' · ' : ''}${this.side === 'server' ? 'Server' : 'Client'}</small></div>`;
    for (const [g, r] of [...G].sort((a, b) => rank(a[0]) - rank(b[0]))) out += h.cat('l-' + g, g, r.join(''));
    out += h.cat('tags', 'Tags', row('Tags', '<input class="sd-t" data-f="l#" placeholder="Add a tag (commas between)" spellcheck="false">', 'What a script finds it by: CollectionService:GetTagged'));
    if (one) out += h.cat('attrs', 'Attributes', this.attrs(one, h));
    box.innerHTML = out + '<div class="sd-hint">The game that\'s running: what you change here is gone when the test stops.</div>';
    for (const el of box.querySelectorAll('[data-f], [data-ro]')) {
      const f = el.dataset.f || 'l:' + el.dataset.ro, [, n, sub] = /^l:(\w+)(?::(\d))?$/.exec(f) || [];
      if (!n && !/^l[#@]/.test(f)) continue;
      this.cells.push({ el, f, n: n || null, m: n && n !== 'Parent' ? c0.m[n] : null, sub: sub === undefined ? -1 : +sub, k: el.dataset.ro ? 'ro' : el.tagName === 'SELECT' ? 'sel' : el.type === 'checkbox' ? 'ck' : el.type === 'range' ? 'sl' : el.type === 'color' ? 'col' : 'in', s: undefined });
    }
    this.refresh();
    box.scrollTop = y;
  },
  /** one's Attributes, a row each, as while you edit (studioui.js attrRows) */
  attrs(q, h) {
    const A = {};
    for (const [k, v] of q.at || []) { const x = RbxMap.attrOf(v); A[Luau.dec(k)] = x === undefined ? Luau.dec(Luau.tostr(v)) : x; }
    return StudioUI.attrRows(A, 'l@', h).replace(/data-f="l@:/g, 'data-f="l@');
  },
  /** a value as its field shows it. sub: one of its numbers (subs) */
  text(v, t, sub) {
    const n = x => (x === Infinity ? 'inf' : x === -Infinity ? '-inf' : x === x ? sduNum(x) : 'nan'), l = a => a.map(n).join(', ');
    if (v === undefined || v === null) return t[0] === 'I' ? 'None' : '';
    if (v instanceof Rbx.Inst) return this.name(v);
    switch (t) {
      case 'b': return v ? 'true' : 'false';
      case 'n': case 'd': case 'i': return n(v);
      case 's': return Luau.dec(v);
      case 'C3': return `[${[v.r, v.g, v.b].map(x => Math.round(x * 255)).join(', ')}]`;
      case 'BC': return Luau.dec(Luau.tostr(v));
      case 'V3': return sub >= 0 ? n([v.x, v.y, v.z][sub]) : l([v.x, v.y, v.z]);
      case 'V2': return sub >= 0 ? n([v.x, v.y][sub]) : l([v.x, v.y]);
      case 'CF': { const o = sub !== 0 ? RbxMap.degOf(v).map(x => Math.round(x * 1000) / 1000) : null; return sub === 1 ? l(o) : l([v.x, v.y, v.z]) + (sub === 0 ? '' : '; ' + l(o)); }
      case 'U2': return sub >= 0 ? n([v.xs, v.xo, v.ys, v.yo][sub]) : `{${n(v.xs)}, ${n(v.xo)}},{${n(v.ys)}, ${n(v.yo)}}`;
      case 'UD': return sub >= 0 ? n([v.s, v.o][sub]) : l([v.s, v.o]);
      case 'NS': return v.k.map(p => `${n(p.t)} ${n(p.v)}`).join(', ');
      case 'CS': return v.k.map(p => `${n(p.t)} ${RbxT.toHex(p.v)}`).join(', ');
      case 'FT': return Luau.dec(String(v.f)).replace(/^.*\/|\.json$/g, '') + (v.w.name === 'Regular' ? '' : ' ' + v.w.name) + (v.s.name === 'Italic' ? ' Italic' : '');
    }
    return t[0] === 'E' ? v.name : Luau.dec(Luau.tostr(v));
  },
  /** each field as what it's for is now (not the one that's being typed in, or dragged) */
  refresh() {
    const l = this.sel, S = StudioUI.sliding, A = document.activeElement;
    if (!l.length) return;
    for (const c of this.cells) {
      if ((c.el === A && c.k === 'in') || (S && S.dataset.f === c.f)) continue;
      const of = q => {
        if (c.f === 'l#') return [...(q.tags || [])].map(t => Luau.dec(t)).join(', ');
        if (c.f.startsWith('l@')) { const v = q.at && q.at.get(Luau.enc(c.f.slice(2))), x = RbxMap.attrOf(v); return typeof x === 'boolean' ? String(x) : typeof x === 'number' ? sduNum(x) : x && x.c ? x.c : x && x.v ? x.v.map(sduNum).join(', ') : x === undefined ? (v === undefined ? '' : Luau.dec(Luau.tostr(v))) : x; }
        if (c.n === 'Parent') return q.parent ? this.name(q.parent) : 'None';
        const v = q.val(c.n);
        return c.k === 'col' ? RbxT.toHex(v) : this.text(v, c.m.t, c.sub);
      };
      let s;
      try { s = of(l[0]); for (let i = 1; i < l.length && s !== null; i++) if (of(l[i]) !== s) s = null; } catch (e) { s = ''; }
      if (s === c.s) continue;
      c.s = s;
      const el = c.el;
      if (c.k === 'ck') { el.checked = s === 'true'; el.nextElementSibling.className = s === null ? 'mix' : ''; }
      else if (c.k === 'sl') { el.classList.toggle('mix', s === null); if (s !== null) el.value = s; }
      else if (c.k === 'ro') { el.textContent = s === null ? '—' : s; el.title = s && s.length > 24 ? s : ''; }
      else if (c.k === 'sel') { if (s === null) el.selectedIndex = -1; else el.value = s; }
      else if (c.k === 'col') el.value = s === null ? '#888888' : s;
      else { el.value = s === null ? '' : s; el.placeholder = s === null ? '—' : c.f === 'l#' ? 'Add a tag (commas between)' : ''; }
    }
  },
  /** what was typed in a field, as a value of its type (undefined: it isn't one). cur: what it is now */
  parse(s, t, sub, cur) {
    const T = RbxT, one = x => (/^[-+]?(inf|infinity|math\.huge)$/i.test(x.trim()) ? (x.trim()[0] === '-' ? -Infinity : Infinity) : parseFloat(x)), num = x => { const n = one(x); return n === n ? n : undefined; };
    const a = (s.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) || []).map(Number), part = (l, k) => { const n = num(s); if (n === undefined) return null; const q = l.slice(); q[k] = n; return q; };
    // ("1, 2, 3"; a dash or nothing where one stays as it is; one number: all of them, if they can be the same)
    const some = (now, same) => { const b = s.split(/[,;]/).length > 1 ? s.split(/[,;]/) : s.trim().split(/\s+/); if (b.length === 1 && same) { const n = num(b[0]); return n === undefined ? null : now.map(() => n); } if (b.length !== now.length) return null; return b.map((x, i) => { const n = num(x); return n === undefined ? now[i] : n; }); };
    let v;
    switch (t) {
      case 'n': case 'd': return num(s);
      case 'i': { const n = num(s); return n === undefined ? n : Math.trunc(n); }
      case 's': return Luau.enc(s);
      case 'C3': return /^#[0-9a-f]{6}$/i.test(s) ? T.hex3(s.toLowerCase()) : a.length === 3 ? T.rgb(...a) : undefined;
      case 'BC': { const b = T.bc(Luau.enc(s.trim())); return Luau.dec(Luau.tostr(b)).toLowerCase() === s.trim().toLowerCase() ? b : undefined; }
      case 'V3': v = sub >= 0 ? part([cur.x, cur.y, cur.z], sub) : some([cur.x, cur.y, cur.z], true); return v ? T.v3(...v) : undefined;
      case 'V2': v = sub >= 0 ? part([cur.x, cur.y], sub) : some([cur.x, cur.y], true); return v ? T.v2(...v) : undefined;
      case 'CF': {
        const turned = (d, p) => T.ofYXZ(...d.map(x => x * Math.PI / 180)).at(p);
        if (sub === 1) { v = some(RbxMap.degOf(cur)); return v ? turned(v, { x: cur.x, y: cur.y, z: cur.z }) : undefined; }
        if (sub < 0 && a.length === 6) return turned(a.slice(3), { x: a[0], y: a[1], z: a[2] });
        v = some([cur.x, cur.y, cur.z]); return v ? cur.at({ x: v[0], y: v[1], z: v[2] }) : undefined;
      }
      case 'U2': {
        if (sub >= 0) { v = part([cur.xs, cur.xo, cur.ys, cur.yo], sub); return v ? T.u2(...v) : undefined; }
        const w = n => (Math.abs(n) <= 1 ? [n, 0] : [0, n]);          // (as while you edit: one number, 1 or less, is a Scale, more is pixels)
        v = a.length === 4 ? a : a.length === 1 ? w(a[0]).concat(w(a[0])) : a.length === 2 ? w(a[0]).concat(w(a[1])) : null;
        return v ? T.u2(...v) : undefined;
      }
      case 'UD': v = sub >= 0 ? part([cur.s, cur.o], sub) : a.length === 2 ? a : a.length === 1 ? (Math.abs(a[0]) <= 1 ? [a[0], 0] : [0, a[0]]) : null; return v ? new T.UD(...v) : undefined;
      case 'NR': return a.length === 1 ? new T.NR(a[0], a[0]) : a.length === 2 ? new T.NR(a[0], a[1]) : undefined;
      case 'RC': return a.length === 4 ? new T.RC(...a) : undefined;
      case 'NS': case 'CS': {
        const l = s.split(',').map(x => x.trim().split(/\s+/)).filter(x => x.length === 2).map(([x, y]) => [parseFloat(x), t === 'NS' ? parseFloat(y) : /^#[0-9a-f]{6}$/i.test(y) ? T.hex3(y.toLowerCase()) : null]);
        if (l.length < 2 || l[0][0] !== 0 || l[l.length - 1][0] !== 1 || l.some(([x, y], i) => !(x >= 0) || y === null || y !== y || (i && x < l[i - 1][0]))) return undefined;
        return t === 'NS' ? new T.NS(l.map(p => new T.NK(...p))) : new T.CS(l.map(p => new T.CK(...p)));
      }
    }
    return t[0] === 'E' ? T.en(t.slice(1), s) || undefined : undefined;
  },
  /** a field changed (studioui.js change): in everything that's selected. false: not one of these */
  change(t) {
    const f = t.dataset.f || '', vm = this.vm();
    if (f === 'colorPick') { this.act('col', { dataset: { c: t.value } }); return true; }
    if (!/^l[:#@]/.test(f)) return !/^(snap|turn|snapOn|turnOn|speed)$/.test(f);          // (the grid's steps, the camera's speed: as always; anything else is the map's)
    if (!vm) return true;
    const bad = [];
    for (const q of this.sel) {
      try {
        if (f === 'l#') {
          const now = new Set(t.value.split(',').map(x => x.trim()).filter(Boolean).map(x => Luau.enc(x)));
          for (const x of [...(q.tags || [])]) if (!now.has(x)) q.tag(x, false);
          for (const x of now) q.tag(x, true);
        } else if (f[1] === '@') {
          const k = Luau.enc(f.slice(2)), cur = RbxMap.attrOf(q.at && q.at.get(k)), x = cur === undefined ? undefined : StudioUI.attrTyped(cur, t, () => { const n = parseFloat(t.value); return Number.isFinite(n) ? n : null; });
          if (x !== undefined) q.setAttr(k, RbxMap.attrTo(x));
        } else {
          const [, n, sub] = /^l:(\w+)(?::(\d))?$/.exec(f), m = q.cls.m[n], v = m.t === 'b' ? t.checked : this.parse(t.value, m.t, sub === undefined ? -1 : +sub, q.val(n));
          if (v !== undefined && !(n === 'Name' && !t.value.trim())) q.lset(n, v);
        }
      } catch (e) { bad.push(Luau.dec(String(Luau.errOf(e).value))); }
    }
    vm.drain();
    if (bad.length) StudioUI.note(bad[0], 'err');
    for (const c of this.cells) if (c.f === f) c.s = undefined;          // (as it is now, whatever was typed)
    if (!StudioUI.sliding) this.refresh();
    if (f === 'l:Name') StudioUI.renderExplorer();
    return true;
  },

  // ---------------------------------------------------------------- what the buttons and keys do
  /** can this button be used in a test (studioui.js renderTools: the others are greyed) */
  can(k) { return SDL_SAME.has(k) || SDL_LIVE.has(k) || k.startsWith('v-'); },
  /** a button of the Studio's. true: done here; false: it does what it always does */
  act(k, b, e) {
    if (b && b.closest && b.closest('.sd-rib, .sd-top')) b.blur();          // (or Space, a jump in the game, would press it again)
    if (!this.can(k)) { StudioUI.closeMenus(); StudioUI.note('That\'s for the map: stop the test first (Shift+F5).'); return true; }
    if (!SDL_LIVE.has(k)) return false;
    const vm = this.vm(), S = this.sel, m0 = b && b.closest && b.closest('.sd-menu'), into = (m0 && m0.dataset.l && this.rows.get(+m0.dataset.l)) || null;
    if (k !== 'lrow' && k !== 'fold') StudioUI.closeMenus();
    if (!vm) return true;
    try {
      switch (k) {
        case 'side': this.turn(); break;
        case 'lrow': if (e.target.closest('.sd-tw, .sd-add') || StudioUI.renaming) return true; StudioUI.pickRow(b, e.ctrlKey || e.metaKey || Studio.tMulti, e.shiftKey); return true;
        case 'fold': { const q = this.rows.get(+b.dataset.k); if (q) { if (this.opened.has(q)) this.opened.delete(q); else this.opened.add(q); StudioUI.renderExplorer(); } return true; }
        case 'lref': { const v = S.length ? (b.dataset.k === 'Parent' ? S[0].parent : S[0].val(b.dataset.k)) : null; if (v && v.top) this.select([v]); else StudioUI.note(v ? 'It isn\'t in the game (its Parent is nil).' : 'There\'s nothing there.'); break; }
        case 'copy': this.copy(); break;
        case 'cut': if (this.copy()) this.del(); break;
        case 'paste': this.paste(null); break;
        case 'pinto': this.paste(S[0]); break;
        case 'dup': { const l = this.tops().filter(q => !this.fixed(q)).map(q => { const c = q.clone(); if (c) c.move(q.parent); return c; }); if (l.length) this.select(l); else StudioUI.note('Select something first.'); break; }
        case 'del': this.del(); break;
        case 'rename': this.rename(); return true;
        case 'group': case 'folder': {
          const l = this.tops().filter(q => !this.fixed(q));
          if (!l.length) { StudioUI.note('Select something first.'); break; }
          const g = vm.make(k === 'group' ? 'Model' : 'Folder');
          g.move(l[0].parent); for (const q of l) q.move(g);
          this.opened.add(g); this.select([g]);
          break;
        }
        case 'ungroup': { const out = []; for (const g of S.filter(q => (q.cls.name === 'Model' || q.cls.name === 'Folder') && !this.fixed(q))) { for (const q of g.kids.slice()) { q.move(g.parent); out.push(q); } g.destroy(); } if (out.length) this.select(out); break; }
        case 'selkids': this.select([].concat(...S.map(q => q.kids))); break;
        case 'script': if (S.length) this.open(S[0]); break;
        case 'focus': this.look(); break;
        case 'anchor': case 'lock': { const n = k === 'anchor' ? 'Anchored' : 'Locked', P = this.partsIn(S), on = !P.every(q => q.val(n)); if (P.length) for (const q of P) q.set(n, on); else StudioUI.note('Select some parts first.'); break; }
        case 'mat': case 'tmat': this.paint('Material', RbxMap.matTo(b.dataset.k)); break;
        case 'col': this.paint('Color', RbxT.hex3('#' + new THREE.Color(b.dataset.c).getHexString())); break;
        case 'ins': case 'iobj': case 'iui': this.insert(b.dataset.k, into); break;
        case 'attradd': {
          const box = b.closest('.sd-aadd'), n = box.querySelector('.sd-an').value.trim(), ty = box.querySelector('.sd-aty').value;
          if (!/^[A-Za-z_][A-Za-z0-9_]{0,49}$/.test(n) || /^RBX/i.test(n)) { StudioUI.note('An attribute\'s name: letters, digits and _, not starting with a digit (nor RBX).'); return true; }
          if (S[0]) S[0].setAttr(n, { s: '', n: 0, b: false, c: RbxT.c3(1, 1, 1), v: RbxT.O3 }[ty]);
          break;
        }
        case 'attrdel': if (S[0]) S[0].setAttr(Luau.enc(b.dataset.n), undefined); break;
        case 'mapset': this.select([vm.workspace]); SdDock.open('props'); break;
        case 'mlight': this.select([vm.service('Lighting')]); SdDock.open('props'); break;
      }
    } catch (x) { StudioUI.note(Luau.dec(String(Luau.errOf(x).value)), 'err'); }
    vm.drain();
    this.draw();
    Sfx.play('click', 0.4);
    return true;
  },
  /** what can't be taken out or copied: a service, a Player and what comes with one, the camera you see by */
  fixed(q) { return !!q.cls.svc || (!q.cls.make && !q.is('BasePart')) || (!!q.parent && q.parent.cls.name === 'Player') || (q.cls.name === 'Camera' && q === q.vm.workspace.val('CurrentCamera')); },
  copy() {
    const l = this.tops().filter(q => !this.fixed(q)).map(q => q.clone(true)).filter(Boolean);
    if (!l.length) { StudioUI.note(this.sel.length ? `${this.sel[0].cls.name} can't be copied.` : 'Select something first.'); return false; }
    this.clip = { side: this.side, l };
    return true;
  },
  paste(into) {
    const C = this.clip, vm = this.vm();
    if (!C) { StudioUI.note('Copy something in the game first.'); return; }
    if (C.side !== this.side) { StudioUI.note(`That was copied on the ${C.side === 'server' ? 'Server' : 'Client'}: paste it there.`); return; }
    const l = C.l.map(q => q.clone(true)).filter(Boolean);
    for (const q of l) q.move(into || vm.workspace);
    if (into) this.opened.add(into);
    this.select(l);
  },
  del() {
    const l = this.tops(), ok = l.filter(q => !this.fixed(q));
    if (!ok.length) { StudioUI.note(l.length ? `${l[0].cls.name} can't be deleted.` : 'Select something first.'); return; }
    for (const q of ok) q.destroy();
    this.select([]);
  },
  rename() {
    const q = this.sel.length === 1 ? this.sel[0] : null, row = q && this.row(q);
    if (row && !this.fixed(q)) StudioUI.renameIn(row, this.name(q), 100, n => { if (n) { q.lset('Name', Luau.enc(n)); this.vm().drain(); } });
  },
  paint(n, v) {
    const P = this.partsIn(this.sel);
    if (!P.length) { StudioUI.note('Select some parts first.'); return; }
    for (const q of P) q.set(n, v);
  },
  partsIn(l) { const s = new Set(); for (const q of l) q.each(o => { if (o.is('BasePart')) s.add(o); }); return [...s]; },
  /** a new one: k a class, or one of Insert's parts. into: what it goes in (else what's selected, or where Roblox Studio puts one) */
  insert(k, into) {
    const vm = this.vm(), P = SDL_PARTS[k], c = P ? P[0] : k, C = Rbx.CLS.get(c);
    if (!C || !C.make) { StudioUI.note('That\'s for the map: stop the test first (Shift+F5).'); return; }
    // (a part, a Model: in the Workspace, or what of it is selected that can hold one)
    const one = into || (this.sel.length === 1 ? this.sel[0] : null), P3 = C.is.has('PVInstance'), holds = one && (into || !P3 || (one.top === vm.workspace && !one.is('BasePart')));
    const to = holds ? one : C.is.has('GuiBase2d') ? (vm.me && vm.me.kid('PlayerGui')) || vm.service('StarterGui') : vm.workspace, q = vm.make(c);
    if (C.is.has('BasePart')) {
      const at = Studio.aimPoint().p, size = k === 'ball' || k === 'cyl' || k === 'cw' ? RbxT.v3(2, 2, 2) : RbxT.v3(4, 1, 2);
      q.p.Size = size; q.p.CFrame = RbxT.cf(at.x * 2, at.y * 2 + size.y / 2 + 0.05, at.z * 2);
      if (P && P[1] && P[1] !== 'Block') q.p.Shape = RbxT.en('PartType', P[1]);
    }
    q.move(to);
    this.opened.add(to);
    this.select([q]);
  },
  /** a script of the map's, opened where it's written (its text in the map: it counts from the next test on) */
  open(q) {
    if (!q.is('LuaSourceContainer')) return;
    const F = q.from;
    if (F && F.path && F.path.length && Studio.view.has(F.id) && Inst.find(Studio.view.get(F.id), F.path)) SdCode.open(F.id, F.path);
    else StudioUI.note('This one was made while the test runs: it isn\'t in the map.');
  },
  /** a script's been typed in while a test runs */
  typed() { if (this.on && !this.told) { this.told = true; StudioUI.note('Saved in the map. This test goes on with the script as it was: play it again to try the change.'); } },
  /** the Command Bar's: run on the game the panels are on. false: it can't be read */
  run(src) {
    const vm = this.vm();
    if (!vm) { StudioUI.note('The game is still starting.'); return false; }
    vm.host.sel = () => this.sel; vm.host.pick = l => { this.select(l); };
    const th = vm.command(src);
    this.draw();
    return !!th;
  },
  /** a key pressed in a test (studio.js key). true: it's been dealt with, the game doesn't get it */
  key(e, ctl, alt, shift, typing) {
    const c = e.code, U = StudioUI, go = k => { this.act(k, null, e); return true; };
    if (c === 'Escape') {
      if (Guis.typing) return false;
      if (U.closeMenus()) return true;
      if (typing) { document.activeElement.blur(); return true; }
      if (!Input.locked) U.note('Stop, up there (or Shift+F5), ends the test.');
      return true;
    }
    if (typing) return false;
    if (!this.keys) {
      if (!this.free) return false;
      Studio.keys.add(c);
      if (c === 'KeyF' && !ctl) this.look();
      return !/^F\d+$/.test(c);
    }
    // (a panel has the keyboard: Roblox Studio's keys, on what's selected in the game)
    if (this.free) Studio.keys.add(c);
    if (!ctl && !alt && /^(Arrow|Home|End)/.test(c) && U.exKey(c, shift)) return true;
    if (ctl && !e.altKey && !shift && c === 'KeyK') { U.act('oclear'); return true; }
    if (ctl && shift && c === 'KeyX') { U.findRow(); return true; }
    if (ctl) {
      const K = { KeyC: 'copy', KeyX: 'cut', KeyV: shift ? 'pinto' : 'paste', KeyD: 'dup', KeyG: e.altKey ? 'folder' : 'group', KeyU: 'ungroup' }[c];
      return K ? go(K) : !/^F\d+$/.test(c);
    }
    if (c === 'F2') return go('rename');
    if (c === 'Delete' || c === 'Backspace') return go('del');
    if (c === 'KeyF' && this.free) return go('focus');
    return !/^F\d+$/.test(c);
  },
  /** rows dragged onto another: into it */
  dragSet(r) { const q = this.rows.get(+r.dataset.l); return q ? (this.sel.includes(q) ? this.tops() : [q]).filter(x => !this.fixed(x)) : []; },
  dropOk(l, r) { const p = r && r.dataset.l && this.rows.get(+r.dataset.l); return !!p && l.length > 0 && l.every(q => !q.dead && q !== p && q.parent !== p && !p.within(q)); },
  drop(l, r) {
    const p = this.rows.get(+r.dataset.l);
    try { for (const q of l) q.lset('Parent', p); } catch (e) { StudioUI.note(Luau.dec(String(Luau.errOf(e).value)), 'err'); }
    this.vm().drain(); this.opened.add(p); this.select(l);
  },

  // ---------------------------------------------------------------- the 3D view
  /** the box round it, in studs: { cf, size } (null: there's no part in it, or it isn't in the Workspace) */
  boxOf(q) {
    const ws = q.vm.workspace;
    if (q.top !== ws || q === ws) return null;
    if (q.is('BasePart')) return { cf: RbxLib.cfOf(q), size: RbxLib.szOf(q) };
    if (q.is('Model') || q.cls.name === 'Folder') return q.all().some(o => o.is('BasePart')) ? RbxLib.bounds(q, q.is('Model') ? RbxLib.pivot(q).rot() : RbxT.CF0) : null;
    const p = q.up('BasePart');
    return p ? { cf: RbxLib.cfOf(p), size: RbxLib.szOf(p) } : null;
  },
  /** each of what's selected with its box round it, where it is this frame */
  outline() {
    const vm = this.vm(), l = vm ? this.sel.slice(0, 60) : [];
    let n = 0;
    for (const q of l) {
      const b = q.dead ? null : this.boxOf(q);
      if (!b || !Number.isFinite(b.size.x + b.size.y + b.size.z + b.cf.x + b.cf.y + b.cf.z)) continue;
      let m = this.lines[n];
      if (!m) {
        const p = [], h = 0.5;
        for (const [a, c] of [[-h, -h], [-h, h], [h, -h], [h, h]]) p.push(-h, a, c, h, a, c, a, -h, c, a, h, c, a, c, -h, a, c, h);
        m = this.lines[n] = sdLines(p, SDL_BOX, 2.6);
        m.matrixAutoUpdate = false;
        World.scene.add(m);
      }
      const R = b.cf.m, x = b.size.x / 2, y = b.size.y / 2, z = b.size.z / 2;
      m.matrix.set(R[0] * x, R[1] * y, R[2] * z, b.cf.x / 2, R[3] * x, R[4] * y, R[5] * z, b.cf.y / 2, R[6] * x, R[7] * y, R[8] * z, b.cf.z / 2, 0, 0, 0, 1);
      m.matrixWorldNeedsUpdate = true; m.visible = true;
      n++;
    }
    for (let i = n; i < this.lines.length; i++) this.lines[i].visible = false;
    if (n && World.renderer) SD_LINE_U.res.value.copy(World.renderer.getDrawingBufferSize(Studio._rb || (Studio._rb = new THREE.Vector2())));
  },
  /** the free camera to what's selected (F) */
  look() {
    const b = this.free && this.sel.length ? this.boxOf(this.sel[0]) : null;
    if (!b) { StudioUI.note(this.free ? 'Select something in the 3D view first.' : 'The camera is the player\'s: Server, in the ribbon, lets go of it.'); return; }
    const c = Studio.cam, R = Math.max(3, Math.hypot(b.size.x, b.size.y, b.size.z) / 2) * 0.9 + 4;
    c.x = b.cf.x / 2 + Math.sin(c.yaw) * Math.cos(c.pitch) * R; c.y = b.cf.y / 2 - Math.sin(c.pitch) * R; c.z = b.cf.z / 2 + Math.cos(c.yaw) * Math.cos(c.pitch) * R;
  },
  /** the line along the foot */
  statusHtml() {
    const keys = StudioUI.touchOn ? 'Stop, up there, ends the test · Panels: View, Show all'
      : `${this.free ? 'Right-drag: look · WASD: fly · Click: select · F: look at it' : 'Click the view: play · Esc: the mouse back'} · Shift+F5: Stop · Client / Server (Home, Test): whose game the panels are on`;
    return `<span class="sd-sv live">Testing: ${this.side === 'server' ? 'Server' : 'Client'}</span><span>${this.sel.length ? this.sel.length + ' selected' : 'Nothing selected'}</span>`
      + `<span>${this.keys ? 'The keyboard is the panels\': click the view to give it back' : this.free ? 'The keyboard is the camera\'s' : 'The keyboard is the game\'s'}</span><span class="sd-keys">${keys}</span>`;
  }
};
