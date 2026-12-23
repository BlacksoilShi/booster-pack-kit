/**
 * Booster Pack Kit — Core Pack-Opening Director & Interactive Orchestrator
 *
 * Pure booster-pack opening architecture (no gacha persistence / binder clutter):
 *  1. Sealed 3D PBR Pack Stage: 360° body spin inspect + carousel edition switcher + tactile top-seam foil rip
 *  2. Pluggable 3D Rip VFX Archetypes:
 *       - `duel`: 3D Fractal Lightning Strikes + Ace Monster Silhouette + Gold Shockwave
 *       - `voxel`: 352-Cube 3D Voxel Shatter -> Card Reconstruction + De-Pixelation Wave
 *  3. Card Reveal Modes:
 *       - Stack-to-Swipe (`stack`): Drag-to-peek next card metallic rim + Master Duel Fake-out Upgrade on Card #5
 *       - 5-Card Fan Spread (`fan`): Classic 5-card floating backs -> spread -> cascade/manual 180° flip
 *  4. Finale Extensions:
 *       - Real-time 3D Acrylic Graded Slab (`GEM MT 10`) with laser scan
 *       - 3D HDR Gold Pillar -> 28 Spinning Metallic Coins flying into balance capsule
 *       - Single-Card 3D Showcase (360° flip, frame toggle, slab, 2D|3D split, clay relief, 13 foil crafts)
 */

import {
  PACK_PRESETS,
  RARITIES,
  FOIL_CRAFTS,
  FOIL_CRAFT_MAP,
  getPresetTheme,
  buildRelightParams,
} from '../data/packPresets.js';
import { createPackSession, createShowcaseSession } from './session.js';
import { sound } from './audio.js';
import { Pack3DStage } from './pack/pack3d.js';
import { StudioFX } from './vfx/particles.js';
import { getCardLayoutCanvas } from './vfx/cardLayout.js';

const $ = (id) => document.getElementById(id);

const PEEK_TIER_LABELS = {
  R: 'NEXT · SILVER EDGE',
  SR: 'NEXT · VIOLET HOLO EDGE',
  SSR: 'NEXT · ✦ 24K GOLD EDGE!',
  UR: 'NEXT · ✦ ROSE-GOLD UR EDGE!',
  SP: 'NEXT · ✦ 25TH JACKPOT!!',
};

const SHOWCASE_FOIL_CYCLE = ['qcsr', 'gold_split', 'rainbow', 'glitter', 'gold', 'ink', 'prism', 'star', 'parallax'];

function getWishTierInfo(maxRank, isGodPack) {
  if (isGodPack || maxRank >= 5) return { tier: 'prism', color: '#f2ce6e' };
  if (maxRank >= 3) return { tier: 'gold', color: '#ecc158' };
  if (maxRank === 2) return { tier: 'violet', color: '#c078ff' };
  return { tier: 'blue', color: '#9cb6dc' };
}

const els = {
  rainbowCanvas: $('rainbowCanvas'),
  packCanvas: $('packCanvas'),
  fxCanvas: $('fxCanvas'),

  presetButtons: Array.from(document.querySelectorAll('#presetSwitch [data-preset]')),
  btnCardMode3D: $('btnCardMode3D'),
  btnCardMode2D: $('btnCardMode2D'),
  editionDot: $('editionDot'),
  editionLabel: $('editionLabel'),
  balanceCapsule: $('balanceCapsule'),
  balanceAmount: $('balanceAmount'),

  btnToolsToggle: $('btnToolsToggle'),
  toolsPopover: $('toolsPopover'),
  btnDemoDirector: $('btnDemoDirector'),
  btnRevealMode: $('btnRevealMode'),
  revealModeLabel: $('revealModeLabel'),
  btnFlipMode: $('btnFlipMode'),
  flipModeLabel: $('flipModeLabel'),
  btnCleanMode: $('btnCleanMode'),
  btnSound: $('btnSound'),
  icoSoundOn: $('icoSoundOn'),
  icoSoundOff: $('icoSoundOff'),

  btnPackPrev: $('btnPackPrev'),
  btnPackNext: $('btnPackNext'),

  cardsLayer: $('cardsLayer'),
  cardSlots: Array.from(document.querySelectorAll('.card-slot')),
  stageHint: $('stageHint'),
  bottomAction: $('bottomAction'),
  godPackTag: $('godPackTag'),
  btnFlipAll: $('btnFlipAll'),
  btnOpenShowcase: $('btnOpenShowcase'),
  btnOpenAnother: $('btnOpenAnother'),

  stackStage: $('stackStage'),
  stackCounter: $('stackCounter'),
  stackSubHint: $('stackSubHint'),
  stackDeckAnchor: $('stackDeckAnchor'),
  stackDepth3: $('stackDepth3'),
  stackDepth2: $('stackDepth2'),
  stackUnderPeek: $('stackUnderPeek'),
  stackPeekLabel: $('stackPeekLabel'),
  stackActiveWrap: $('stackActiveWrap'),
  stackCardHalo: $('stackCardHalo'),
  stackFakeoutRim: $('stackFakeoutRim'),
  stackGradeLaser: $('stackGradeLaser'),
  stackRelightCard: $('stackRelightCard'),
  stackFlatCard2D: $('stackFlatCard2D'),
  stackRarity: $('stackRarity'),
  stackCardName: $('stackCardName'),
  stackCraft: $('stackCraft'),
  stackFakeoutTag: $('stackFakeoutTag'),
  stackGradeSubbar: $('stackGradeSubbar'),
  btnStackNext: $('btnStackNext'),
  btnStackGrade: $('btnStackGrade'),
  btnStackSell: $('btnStackSell'),
  stackSellPrice: $('stackSellPrice'),
  btnStackToFan: $('btnStackToFan'),
  btnStackReopen: $('btnStackReopen'),

  heroShowcase: $('heroShowcase'),
  btnHeroBack: $('btnHeroBack'),
  heroDots: $('heroDots'),
  btnHeroPrev: $('btnHeroPrev'),
  btnHeroNext: $('btnHeroNext'),
  heroCardWrap: $('heroCardWrap'),
  heroCardHalo: $('heroCardHalo'),
  heroRelightCard: $('heroRelightCard'),
  heroFlatCard2D: $('heroFlatCard2D'),
  heroRarity: $('heroRarity'),
  heroCraft: $('heroCraft'),
  heroName: $('heroName'),
  heroSub: $('heroSub'),
  heroChant: $('heroChant'),
  heroLiveMode: $('heroLiveMode'),
  btnHeroFlip: $('btnHeroFlip'),
  btnHeroFrame: $('btnHeroFrame'),
  btnHeroSlab: $('btnHeroSlab'),
  btnHeroSplit: $('btnHeroSplit'),
  btnHeroClay: $('btnHeroClay'),
  btnHeroCycleFoil: $('btnHeroCycleFoil'),
  btnHeroAutoShow: $('btnHeroAutoShow'),

  toast: $('toast'),
};

const fx = new StudioFX(els.rainbowCanvas, els.fxCanvas);
const pack3d = new Pack3DStage(els.packCanvas);

const state = {
  phase: 'sealed', // 'sealed' | 'tearing' | 'inspecting' | 'voxel_rebuilding' | 'stack_reveal' | 'floating_backs' | 'flying_out' | 'ready_to_flip' | 'fanned' | 'clearing'
  presetId: 'duel',
  cardMode: '3d', // '3d' (<relight-card> G-Buffer POM) | '2d' (<flat-card-2d> pure flat 2D!)
  editionIdx: 0,
  revealMode: 'stack', // 'stack' | 'fan'
  autoFlip: true,
  cleanMode: false,
  demoRunning: false,
  currentPack: null,
  tearProgress: 0,
  hoveredSlot: -1,
  timers: [],
  demoTimers: [],

  balance: 120.0,
  displayBalance: 120.0,

  stackIdx: 0,
  stackSwipingOut: false,
  stackFakeoutRunning: false,
  stackGraded: false,
  stackSold: false,

  heroOpen: false,
  heroSlotIdx: 0,
  heroFoilIdx: 0,
  heroMode: 'normal',
  heroShowFrame: true,
  heroGraded: false,
  heroSplitAnim: false,
  heroShowTimers: [],
  toastTimer: null,
};

const cardBodies = els.cardSlots.map((slot, idx) => ({
  idx,
  slot,
  relight: slot.querySelector('.fan-relight'),
  flat2d: slot.querySelector('.fan-flat2d'),
  x: 0, y: 40, vx: 0, vy: 0,
  rot: 0, vrot: 0,
  scale: 0.72, vscale: 0,
  tx: 0, ty: 40, trot: 0, tscale: 0.72,
  opacity: 0, topacity: 0,
  stiffness: 155,
  damping: 16,
  fanX: 0, fanY: 0, fanRot: 0,
  flipped: false,
  flipping: false,
  revealedAt: 0,
  bobPhase: idx * 1.18,
  bobAmp: 0,
  targetBobAmp: 0,
}));

const decodedImages = new Map();
const imagePromises = new Map();

function preloadImage(url) {
  if (!url) return Promise.resolve(null);
  if (imagePromises.has(url)) return imagePromises.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { decodedImages.set(url, img); resolve(img); };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imagePromises.set(url, p);
  return p;
}

function clearTimers() {
  for (const id of state.timers) clearTimeout(id);
  state.timers.length = 0;
}
function later(fn, ms) {
  const id = setTimeout(fn, ms);
  state.timers.push(id);
  return id;
}

function clearHeroShowTimers() {
  for (const id of state.heroShowTimers) clearTimeout(id);
  state.heroShowTimers.length = 0;
}
function heroLater(fn, ms) {
  const id = setTimeout(fn, ms);
  state.heroShowTimers.push(id);
  return id;
}

function stopDemoDirector() {
  for (const id of state.demoTimers) clearTimeout(id);
  state.demoTimers.length = 0;
  state.demoRunning = false;
  els.btnDemoDirector.classList.remove('running');
  els.btnDemoDirector.innerHTML = '<span>🎬 一键演示</span><small>D</small>';
}
function demoLater(fn, ms) {
  const id = setTimeout(fn, ms);
  state.demoTimers.push(id);
  return id;
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

function setStageHint(text, visible = true, { lifted = false } = {}) {
  if (text) els.stageHint.textContent = text;
  els.stageHint.classList.toggle('lifted', Boolean(lifted));
  els.stageHint.classList.toggle('fade-out', !visible);
}

function syncCarouselArrows() {
  const show = state.phase === 'sealed' && !state.heroOpen;
  els.btnPackPrev.hidden = !show;
  els.btnPackNext.hidden = !show;
}

function syncPresetControls() {
  els.presetButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === state.presetId);
  });
  els.btnCardMode3D.classList.toggle('active', state.cardMode === '3d');
  els.btnCardMode2D.classList.toggle('active', state.cardMode === '2d');
  document.body.classList.toggle('card-mode-2d', state.cardMode === '2d');

  const preset = PACK_PRESETS[state.presetId] || PACK_PRESETS.duel;
  const idx = state.editionIdx % preset.editions.length;
  const ed = preset.editions[idx];
  const shortTitle = ed.cnTitle.replace(/\s+/g, '').split('·').pop() || ed.cnTitle;
  els.editionLabel.textContent = `${shortTitle} · ${idx + 1}/${preset.editions.length}`;
}

/** Unified card surface renderer: updates <relight-card> (3D) AND/OR <flat-card-2d> (pure 2D) seamlessly! */
function configureCardSurface(
  relightEl,
  flat2dEl,
  cardData,
  rarityId,
  foilCraftId,
  { faceDown = false, showFrame = true, isPixel = false, graded = false, serial = null } = {}
) {
  const overlayCanvas = showFrame ? getCardLayoutCanvas(cardData, rarityId, { isPixel, serial }) : null;

  const p2d = flat2dEl
    ? flat2dEl.renderCard(cardData, rarityId, { overlayCanvas, isPixel, faceDown, graded })
    : Promise.resolve();

  if (state.cardMode === '2d') {
    return p2d;
  }

  const params = buildRelightParams(cardData, rarityId, foilCraftId, { frameBreak: showFrame, isPixel });
  if (isPixel) {
    relightEl.removeAttribute('back-src');
    relightEl.setAttribute('back-style', 'pixel');
  } else {
    relightEl.setAttribute('back-src', cardData.backSrc);
  }
  relightEl.setParams({
    ...params,
    debugMode: 'final',
    loupe: false,
    reveal: 1.0,
    pixelate: 0.0,
    graded,
    gradeScore: rarityId === 'SP' || rarityId === 'UR' ? '10' : '9.5',
    gradeLabel: rarityId === 'SP' || rarityId === 'UR' ? 'GEM MT' : 'MINT',
    gradeTitle: cardData.enName || cardData.name,
    spinMode: 'none',
  });
  if (faceDown) {
    relightEl.setOrbit(180, 0);
    relightEl.setTilt(0, 0, true);
  } else {
    relightEl.resetView();
    relightEl.setTilt(0, 0, true);
  }
  const cached = decodedImages.get(cardData.gbufferSrc);
  relightEl.setOverlay(overlayCanvas);
  return Promise.all([p2d, relightEl.loadSheet(cached || cardData.gbufferSrc)]);
}

function setCardMode(mode) {
  if (mode !== '3d' && mode !== '2d') return;
  if (state.cardMode === mode) return;
  state.cardMode = mode;
  syncPresetControls();

  // Live-sync whatever card is currently displayed so user can A/B compare 3D vs Pure 2D instantly!
  const session = state.currentPack;
  const isPixel = state.presetId === 'voxel';
  if (session) {
    if (state.phase === 'stack_reveal' && session.pulls[state.stackIdx]) {
      const pull = session.pulls[state.stackIdx];
      configureCardSurface(els.stackRelightCard, els.stackFlatCard2D, pull.card, pull.rarityId, pull.foilCraft, {
        faceDown: false,
        showFrame: true,
        isPixel,
        graded: state.stackGraded,
        serial: pull.serial,
      });
      if (mode === '3d') els.stackRelightCard.setParams({ spinMode: 'float' });
      const craft = FOIL_CRAFT_MAP[pull.foilCraft] || FOIL_CRAFTS[0];
      els.stackCraft.textContent = mode === '2d' ? '纯 2D 平面' : craft.name;
    } else if (state.heroOpen && session.pulls[state.heroSlotIdx]) {
      showHeroCardSlot(state.heroSlotIdx, { burst: false });
    } else if (state.phase === 'ready_to_flip' || state.phase === 'fanned') {
      cardBodies.forEach((b, i) => {
        const pull = session.pulls[i];
        configureCardSurface(b.relight, b.flat2d, pull.card, pull.rarityId, pull.foilCraft, {
          faceDown: !b.flipped,
          showFrame: true,
          isPixel,
          serial: pull.serial,
        });
      });
    }
  }
  showToast(mode === '2d' ? '▣ 已切换：纯 2D 平面卡面（零 WebGL / 无 3D 视差）' : '✦ 已切换：3D 立体闪卡（POM 景深 + 法线重光照）');
}

/* ==================== 5-CARD FAN PHYSICS ==================== */
function computeFanTargets() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(198, vw * 0.174, vh * 0.31);
  const idealStep = cardW + Math.min(28, Math.max(10, vw * 0.020));
  const maxTotalW = Math.max(320, vw - 64);
  const maxStep = (maxTotalW - cardW) / 4;
  const stepX = Math.min(idealStep, Math.max(cardW * 0.64, maxStep));

  const fanRots = [-2.8, 1.4, 0, -1.4, 2.8];
  const fanYs = [10, -4, -12, -4, 10];

  cardBodies.forEach((b, i) => {
    b.fanX = (i - 2) * stepX;
    b.fanY = fanYs[i];
    b.fanRot = fanRots[i];
    if (state.phase === 'ready_to_flip' || state.phase === 'fanned') {
      updateCardHoverTargets(b);
    }
  });
}

function updateCardHoverTargets(b) {
  const interactivePhase = state.phase === 'ready_to_flip' || state.phase === 'fanned';
  const isHovered = interactivePhase && !state.heroOpen && state.hoveredSlot === b.idx && !b.flipping;

  b.tx = b.fanX;
  if (!b.flipping) {
    if (!b.flipped) {
      b.ty = isHovered ? b.fanY - 18 : b.fanY;
      b.trot = isHovered ? 0 : b.fanRot;
      b.tscale = isHovered ? 1.09 : 1.0;
    } else {
      b.ty = isHovered ? b.fanY - 22 : b.fanY;
      b.trot = isHovered ? 0 : b.fanRot;
      b.tscale = isHovered ? 1.22 : 1.0;
    }
  }
  b.stiffness = isHovered ? 235 : 170;
  b.damping = isHovered ? 19 : 17;
  b.slot.classList.toggle('hovered', isHovered);
  b.slot.style.zIndex = isHovered ? '45' : b.flipping ? '38' : String(10 + b.idx);
}

let lastPhysT = performance.now();
let physClock = 0;
function tickCardPhysics(now) {
  requestAnimationFrame(tickCardPhysics);
  const dt = Math.min(0.04, (now - lastPhysT) / 1000);
  lastPhysT = now;
  physClock += dt;

  if (Math.abs(state.balance - state.displayBalance) > 0.005) {
    state.displayBalance += (state.balance - state.displayBalance) * Math.min(1, dt * 11);
    if (Math.abs(state.balance - state.displayBalance) < 0.01) state.displayBalance = state.balance;
    els.balanceAmount.textContent = state.displayBalance.toFixed(2);
  }

  if (state.heroOpen && state.heroSplitAnim && state.heroMode === 'compare') {
    const pos = 0.5 + Math.sin(physClock * 1.45) * 0.34;
    els.heroRelightCard.setParams({ splitPos: pos });
  }

  for (const b of cardBodies) {
    const k = b.stiffness;
    const d = b.damping;
    b.vx += ((b.tx - b.x) * k - b.vx * d) * dt;
    b.vy += ((b.ty - b.y) * k - b.vy * d) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    b.vrot += ((b.trot - b.rot) * k - b.vrot * d) * dt;
    b.rot += b.vrot * dt;

    b.vscale += ((b.tscale - b.scale) * k - b.vscale * d) * dt;
    b.scale += b.vscale * dt;

    b.bobAmp += (b.targetBobAmp - b.bobAmp) * Math.min(1, dt * 6);
    const bobOffset = b.bobAmp > 0.05 ? Math.sin(physClock * 2.55 + b.bobPhase) * b.bobAmp : 0;

    const opSpeed = b.topacity > b.opacity ? 16 : 10;
    b.opacity += (b.topacity - b.opacity) * Math.min(1, dt * opSpeed);

    b.slot.style.opacity = b.opacity < 0.005 ? '0' : b.opacity.toFixed(3);
    b.slot.style.transform = `translate3d(${b.x.toFixed(1)}px, ${(b.y + bobOffset).toFixed(1)}px, 0) rotate(${b.rot.toFixed(2)}deg) scale(${b.scale.toFixed(3)})`;

    if (
      b.flipped &&
      !b.flipping &&
      !state.heroOpen &&
      (state.phase === 'ready_to_flip' || state.phase === 'fanned') &&
      state.hoveredSlot !== b.idx
    ) {
      const since = Math.max(0, (now - b.revealedAt) / 1000);
      const amp = since < 1.2 ? 0.44 * (1 - since * 0.42) : 0.24;
      b.relight.setTilt(
        Math.sin(physClock * 1.35 + b.idx * 0.92) * amp,
        Math.cos(physClock * 1.05 + b.idx * 1.24) * (amp * 0.65)
      );
    }
  }
}

/* ==================== SPAWN 3D PBR BOOSTER PACK ==================== */
function hideStackStage() {
  els.stackStage.hidden = true;
  els.stackActiveWrap.classList.remove('fakeout-shiver', 'dragging', 'sold-dissolve');
  els.packCanvas.classList.remove('vfx-front');
  els.stackFakeoutRim.hidden = true;
  els.stackFakeoutRim.classList.remove('breaking');
  els.stackGradeLaser.hidden = true;
  els.stackFakeoutTag.hidden = true;
  els.stackGradeSubbar.hidden = true;
  els.stackRelightCard.setParams({ spinMode: 'none', graded: false, pixelate: 0 });
  fx.setCardAuraMode('none');
}

function selectPackPreset(presetId, slideDir = 0) {
  stopDemoDirector();
  closeHeroShowcase({ instant: true });
  hideStackStage();
  state.presetId = presetId;
  state.editionIdx = 0;
  spawnFreshPack({ advanceEdition: false, slideDir });
}

function spawnFreshPack({ advanceEdition = false, customSession = null, slideDir = 0 } = {}) {
  clearTimers();
  closeHeroShowcase({ instant: true });
  hideStackStage();
  if (advanceEdition) state.editionIdx += 1;

  const preset = PACK_PRESETS[state.presetId] || PACK_PRESETS.duel;
  const theme = getPresetTheme(preset.id, state.editionIdx);
  const isPixel = preset.id === 'voxel';

  document.documentElement.style.setProperty('--pack-a', theme.gold);
  document.body.classList.toggle('theme-yugioh', preset.id === 'duel');
  document.body.classList.toggle('theme-pixel', preset.id === 'voxel');
  document.body.classList.toggle('theme-slash', preset.id === 'slash');
  document.body.classList.toggle('theme-seal', preset.id === 'seal');
  document.body.classList.toggle('theme-vortex', preset.id === 'vortex');
  fx.setStageTheme(preset.stageTheme);
  document.title = `3D 拆包方案 · ${preset.name}`;
  els.btnOpenAnother.textContent = preset.reopenLabel;
  syncPresetControls();

  const session = customSession || createPackSession(preset.id);
  const wishInfo = getWishTierInfo(session.maxRank, session.isGodPack);
  session.wishTier = wishInfo.tier;
  session.wishColor = wishInfo.color;
  session.theme = theme;

  state.currentPack = session;
  state.phase = 'sealed';
  state.tearProgress = 0;
  state.hoveredSlot = -1;
  state.stackIdx = 0;
  state.stackGraded = false;
  state.stackSold = false;

  fx.clearTearLeak();
  fx.setShowcaseAura(false);
  fx.setCardAuraMode('none');
  fx.sweepFloor();

  els.bottomAction.hidden = true;
  els.godPackTag.hidden = true;
  els.btnFlipAll.hidden = true;
  els.btnOpenShowcase.hidden = true;
  els.btnOpenAnother.hidden = true;
  els.cardsLayer.classList.remove('interactive', 'receded');
  els.packCanvas.classList.remove('passthrough', 'tearing');
  syncCarouselArrows();
  setStageHint(preset.hint, true);

  const firstCardPalette = session.pulls[0]?.card?.voxelPalette || null;
  pack3d.spawnPack(theme, wishInfo.color, { slideDir, cardPalette: firstCardPalette });

  // Preload all 5 card G-Buffers, thumbnails & masks for instant zero-hitch reveal
  session.pulls.forEach((pull, idx) => {
    const b = cardBodies[idx];
    const r = RARITIES[pull.rarityId] || RARITIES.R;
    const craft = FOIL_CRAFT_MAP[pull.foilCraft] || FOIL_CRAFTS[0];

    b.flipped = false;
    b.flipping = false;
    b.revealedAt = 0;
    b.targetBobAmp = 0;
    b.bobAmp = 0;
    b.x = 0; b.y = 44; b.vx = 0; b.vy = 0;
    b.tx = 0; b.ty = 44;
    b.rot = 0; b.vrot = 0; b.trot = 0;
    b.scale = 0.72; b.vscale = 0; b.tscale = 0.72;
    b.opacity = 0; b.topacity = 0;

    b.slot.className = `card-slot face-down r-${pull.rarityId}`;
    b.slot.style.zIndex = String(10 + idx);

    const capRarity = b.slot.querySelector('.cap-rarity');
    capRarity.className = `cap-rarity r-${pull.rarityId}`;
    capRarity.textContent = pull.rarityId;
    b.slot.querySelector('.cap-name').textContent = pull.card.name;
    b.slot.querySelector('.cap-craft').textContent = craft.name;

    preloadImage(pull.card.thumbSrc);
    preloadImage(pull.card.maskSrc);
    preloadImage(pull.card.gbufferSrc).then(() => {
      if (state.currentPack !== session) return;
      configureCardSurface(b.relight, b.flat2d, pull.card, pull.rarityId, pull.foilCraft, {
        faceDown: true,
        showFrame: true,
        isPixel,
        serial: pull.serial,
      });
    });
  });
}

/* ==================== 3D STACK-TO-SWIPE STAGE ==================== */
function openStackStage({ depixelateFirst = false } = {}) {
  const session = state.currentPack;
  if (!session) return;
  state.phase = 'stack_reveal';
  state.stackIdx = 0;
  state.stackSwipingOut = false;
  state.stackFakeoutRunning = false;
  state.stackGraded = false;
  state.stackSold = false;
  els.stackStage.hidden = false;
  pack3d.setPedestalDim(false);
  renderStackCard(0, { depixelate: depixelateFirst });
}

async function renderStackCard(idx, { depixelate = false, skipFakeout = false } = {}) {
  const session = state.currentPack;
  if (!session || !session.pulls[idx]) return;

  state.stackIdx = idx;
  state.stackSwipingOut = false;
  state.stackGraded = false;
  state.stackSold = false;
  const pull = session.pulls[idx];
  const nextPull = session.pulls[idx + 1] || null;
  const isLast = idx >= session.pulls.length - 1;
  const isPixel = state.presetId === 'voxel';
  const r = RARITIES[pull.rarityId] || RARITIES.SSR;
  const craft = FOIL_CRAFT_MAP[pull.foilCraft] || FOIL_CRAFTS[0];

  els.stackActiveWrap.style.transition = 'none';
  els.stackActiveWrap.style.transform = 'translate3d(0, 14px, 0) scale(0.92)';
  els.stackActiveWrap.style.opacity = '0';
  els.stackActiveWrap.classList.remove('fakeout-shiver', 'dragging', 'sold-dissolve');
  els.stackFakeoutRim.hidden = true;
  els.stackFakeoutRim.classList.remove('breaking');
  els.stackGradeLaser.hidden = true;
  els.stackFakeoutTag.hidden = true;
  els.stackGradeSubbar.hidden = true;

  const remaining = session.pulls.length - 1 - idx;
  els.stackDepth3.style.opacity = remaining >= 3 ? '0.54' : '0';
  els.stackDepth2.style.opacity = remaining >= 2 ? '0.78' : '0';
  els.stackUnderPeek.style.opacity = remaining >= 1 ? '1' : '0';
  els.stackUnderPeek.style.transform = '';
  els.stackUnderPeek.className = 'stack-under-peek' + (nextPull ? ` r-${nextPull.rarityId}` : '');
  els.stackPeekLabel.textContent = '';

  els.stackCounter.textContent = `CARD ${idx + 1} / ${session.pulls.length}`;
  els.stackSubHint.textContent = isLast
    ? '✦ 压轴王牌卡 · 拖拽 360° 赏玩 / 装入 3D 评级砖 / 光柱换币'
    : '向左/右滑动切下张 · 慢拖可偷看下张闪卡金属边色';

  const willFakeout = isLast && !skipFakeout && (pull.rarityId === 'SSR' || pull.rarityId === 'UR' || pull.rarityId === 'SP');
  const displayRarity = willFakeout ? 'R' : pull.rarityId;
  const displayFoil = willFakeout ? 'pbr' : pull.foilCraft;

  els.stackRarity.className = `rarity-badge r-${displayRarity}`;
  els.stackRarity.textContent = willFakeout ? 'R · 鉴定中...' : `${pull.rarityId} · ${r.name}`;
  els.stackCardName.textContent = pull.card.name;
  els.stackCraft.textContent = willFakeout ? '普通银框?' : (state.cardMode === '2d' ? '纯 2D 平面' : craft.name);

  const haloCol = willFakeout ? '#c4d4ec' : (pull.rarityId === 'SP' ? '#f2cc6c' : (pull.card.accent || r.color));
  els.stackCardHalo.style.background = `radial-gradient(circle, ${haloCol}42 0%, transparent 68%)`;

  els.btnStackNext.hidden = isLast;
  els.btnStackGrade.hidden = !isLast || willFakeout;
  els.btnStackGrade.textContent = state.cardMode === '2d' ? '🏆 2D 评级装砖 (GEM MT 10)' : '🏆 3D 评级装砖 (GEM MT 10)';
  els.btnStackSell.hidden = !isLast || willFakeout;
  els.stackSellPrice.textContent = `+${(r.price || 18.0).toFixed(2)}`;
  els.btnStackToFan.hidden = !isLast || willFakeout;
  els.btnStackReopen.hidden = !isLast || willFakeout;

  await configureCardSurface(els.stackRelightCard, els.stackFlatCard2D, pull.card, displayRarity, displayFoil, {
    faceDown: false,
    showFrame: true,
    isPixel,
    graded: false,
    serial: willFakeout ? null : pull.serial,
  });
  if (state.cardMode === '3d') els.stackRelightCard.setParams({ spinMode: 'float' });

  requestAnimationFrame(() => {
    els.stackActiveWrap.style.transition = 'transform 0.36s cubic-bezier(0.18, 1.18, 0.34, 1), opacity 0.24s ease';
    els.stackActiveWrap.style.transform = 'translate3d(0, 0, 0) scale(1)';
    els.stackActiveWrap.style.opacity = '1';
  });

  if (depixelate) {
    els.stackRelightCard.playDepixelateReveal({ durationMs: 760 });
  }

  const cardVoxelPal = pull.card.voxelPalette || pull.card.fxPalette || ['#ffe278', '#f5f0e2'];
  const rect = els.stackDeckAnchor.getBoundingClientRect();
  if (!willFakeout) {
    if (isPixel) {
      fx.setCardAuraMode('pixel_cubes', {
        cx: rect.left + rect.width * 0.5,
        cy: rect.top + rect.height * 0.5,
        cardW: rect.width,
        cardH: rect.height,
        palette: cardVoxelPal,
      });
      if (idx > 0) pack3d.emitCardVoxelBurst(cardVoxelPal, 22);
    } else if (pull.rarityId === 'SSR' || pull.rarityId === 'UR' || pull.rarityId === 'SP') {
      fx.setCardAuraMode('krackle', {
        cx: rect.left + rect.width * 0.5,
        cy: rect.top + rect.height * 0.5,
        cardW: rect.width,
        cardH: rect.height,
        palette: pull.card.fxPalette || ['#ffe278', '#f5f0e2', '#d8a63c'],
      });
    } else {
      fx.setCardAuraMode('none');
    }
    sound.playCardFlip(pull.rarityId, false);
    fx.burstCardFlip(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, pull.rarityId, cardVoxelPal);
    return;
  }

  // Master Duel Fake-Out Upgrade Sequence
  state.stackFakeoutRunning = true;
  els.stackFakeoutRim.hidden = false;
  sound.playCardFlip('R', false);

  later(() => {
    if (state.currentPack !== session || state.phase !== 'stack_reveal') return;
    els.stackActiveWrap.classList.add('fakeout-shiver');
    els.stackFakeoutRim.classList.add('breaking');
    els.stackRarity.textContent = '⚡ 能量异动...';
    sound.playFakeoutCharge();
  }, 380);

  later(() => {
    if (state.currentPack !== session || state.phase !== 'stack_reveal') return;
    state.stackFakeoutRunning = false;
    els.stackActiveWrap.classList.remove('fakeout-shiver');
    els.stackFakeoutRim.hidden = true;
    els.stackFakeoutRim.classList.remove('breaking');

    const fullParams = buildRelightParams(pull.card, pull.rarityId, pull.foilCraft, { frameBreak: true, isPixel });
    const fullOverlay = getCardLayoutCanvas(pull.card, pull.rarityId, { isPixel, serial: pull.serial });
    els.stackFlatCard2D.renderCard(pull.card, pull.rarityId, { overlayCanvas: fullOverlay, isPixel, faceDown: false, graded: false });
    if (state.cardMode === '3d') {
      els.stackRelightCard.setOverlay(fullOverlay);
      els.stackRelightCard.setParams({ ...fullParams, spinMode: 'float' });
      els.stackRelightCard.playAwakenReveal({ holdFlatMs: 0, sweepMs: 680, showcaseTilt: false });
    }

    const trueHalo = pull.rarityId === 'SP' ? '#f2cc6c' : (pull.card.accent || r.color);
    els.stackCardHalo.style.background = `radial-gradient(circle, ${trueHalo}56 0%, transparent 70%)`;
    els.stackRarity.className = `rarity-badge r-${pull.rarityId}`;
    els.stackRarity.textContent = `${pull.rarityId} · ${r.name}`;
    els.stackCraft.textContent = state.cardMode === '2d' ? '纯 2D 平面' : craft.name;
    els.stackFakeoutTag.hidden = false;

    els.btnStackGrade.hidden = false;
    els.btnStackSell.hidden = false;
    els.btnStackToFan.hidden = false;
    els.btnStackReopen.hidden = false;

    pack3d.triggerStageImpact({ color: trueHalo, shock: 1.05, chroma: 0.92, shake: 0.22, impactFrame: 0.72 });
    sound.playFakeoutBreak(pull.rarityId);
    const r2 = els.stackDeckAnchor.getBoundingClientRect();
    fx.burstCardFlip(r2.left + r2.width * 0.5, r2.top + r2.height * 0.5, pull.rarityId, pull.card.fxPalette);
    fx.triggerFlash(trueHalo, 0.30);
    fx.setCardAuraMode(isPixel ? 'pixel_cubes' : 'krackle', {
      cx: r2.left + r2.width * 0.5,
      cy: r2.top + r2.height * 0.5,
      cardW: r2.width,
      cardH: r2.height,
      palette: isPixel
        ? cardVoxelPal
        : (pull.card.fxPalette || ['#ffe278', '#f5f0e2', '#d8a63c']),
    });
    if (isPixel) pack3d.emitCardVoxelBurst(cardVoxelPal, 30);
  }, 840);
}

function advanceStackCard(dir = 1) {
  const session = state.currentPack;
  if (!session || state.phase !== 'stack_reveal' || state.stackSwipingOut || state.stackFakeoutRunning) return;
  if (state.stackIdx >= session.pulls.length - 1) return;

  state.stackSwipingOut = true;
  sound.playStackSwipe();
  els.stackActiveWrap.style.transition = 'transform 0.30s cubic-bezier(0.32, 0, 0.82, 0.35), opacity 0.26s ease';
  els.stackActiveWrap.style.transform = `translate3d(${dir * 420}px, -48px, 0) rotate(${dir * 22}deg) scale(0.90)`;
  els.stackActiveWrap.style.opacity = '0';

  later(() => {
    if (state.currentPack !== session || state.phase !== 'stack_reveal') return;
    renderStackCard(state.stackIdx + 1);
  }, 250);
}

function triggerStackGradeSlab() {
  const session = state.currentPack;
  const pull = session?.pulls?.[state.stackIdx];
  if (!pull || state.stackFakeoutRunning || state.stackSold) return;

  if (state.stackGraded) {
    state.stackGraded = false;
    els.stackRelightCard.setParams({ graded: false });
    els.stackFlatCard2D.setGraded(false);
    els.stackGradeSubbar.hidden = true;
    els.btnStackGrade.textContent = state.cardMode === '2d' ? '🏆 2D 评级装砖 (GEM MT 10)' : '🏆 3D 评级装砖 (GEM MT 10)';
    return;
  }

  sound.playGradeScan();
  els.stackGradeLaser.hidden = false;
  els.stackGradeLaser.style.animation = 'none';
  void els.stackGradeLaser.offsetWidth;
  els.stackGradeLaser.style.animation = '';

  later(() => {
    if (state.phase !== 'stack_reveal') return;
    els.stackGradeLaser.hidden = true;
    state.stackGraded = true;
    const isTop = pull.rarityId === 'SP' || pull.rarityId === 'UR';
    els.stackRelightCard.setParams({
      graded: true,
      gradeScore: isTop ? '10' : '9.5',
      gradeLabel: isTop ? 'GEM MT' : 'MINT+',
      gradeTitle: pull.card.enName || pull.card.name,
    });
    els.stackFlatCard2D.setGraded(true, {
      title: pull.card.enName || pull.card.name,
      score: isTop ? 'GEM MT 10' : 'MINT+ 9.5',
    });
    els.stackGradeSubbar.hidden = false;
    els.btnStackGrade.textContent = '✓ 已封入 3D 评级砖 (点击卸砖)';
    pack3d.triggerStageImpact({ color: '#f2cc6c', shock: 0.72, chroma: 0.42, shake: 0.12, impactFrame: 0.32 });
    const rect = els.stackDeckAnchor.getBoundingClientRect();
    fx.burstCardFlip(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 'SP', ['#ffe888', '#f5f0e2']);
    showToast(`🏆 评级完成：${isTop ? 'GEM MT 10' : 'MINT+ 9.5'} · 已封入 3D 亚克力砖！`);
  }, 640);
}

function triggerStackSellForCoins() {
  const session = state.currentPack;
  const pull = session?.pulls?.[state.stackIdx];
  if (!pull || state.stackFakeoutRunning || state.stackSold) return;

  state.stackSold = true;
  const payout = pull.rarity?.price || 24.5;
  els.btnStackSell.hidden = true;
  els.btnStackGrade.hidden = true;
  els.stackUnderPeek.style.opacity = '0';
  els.stackDepth2.style.opacity = '0';
  els.stackDepth3.style.opacity = '0';
  fx.setCardAuraMode('none');

  els.packCanvas.classList.add('vfx-front');
  els.stackActiveWrap.classList.add('sold-dissolve');
  later(() => els.packCanvas.classList.remove('vfx-front'), 1900);

  const balRect = els.balanceCapsule.getBoundingClientRect();
  const targetNdcX = ((balRect.left + balRect.width * 0.5) / Math.max(1, window.innerWidth)) * 2 - 1;
  const targetNdcY = -(((balRect.top + balRect.height * 0.5) / Math.max(1, window.innerHeight)) * 2 - 1);

  let coinHits = 0;
  const perCoin = payout / 28;
  sound.playFakeoutBreak('SSR');

  pack3d.triggerCoinPayout({
    targetNdcX,
    targetNdcY,
    onEachCoinArrive: () => {
      coinHits += 1;
      state.balance += perCoin;
      if (coinHits % 2 === 1) sound.playCoinTick(coinHits);
      els.balanceCapsule.classList.add('bump');
      clearTimeout(els.balanceCapsule._bumpT);
      els.balanceCapsule._bumpT = setTimeout(() => els.balanceCapsule.classList.remove('bump'), 110);
    },
  });

  showToast(`🪙 卡面已化为光柱分解，+${payout.toFixed(2)} 入账！`);
}

function transitionStackToFanOverview() {
  const session = state.currentPack;
  if (!session) return;
  hideStackStage();
  state.phase = 'fanned';
  els.cardsLayer.classList.add('interactive');
  computeFanTargets();

  const isPixel = state.presetId === 'voxel';
  cardBodies.forEach((b, i) => {
    const pull = session.pulls[i];
    b.flipped = true;
    b.flipping = false;
    b.revealedAt = performance.now();
    b.targetBobAmp = 0;
    b.slot.classList.remove('face-down');
    b.slot.classList.add('can-interact', 'flipped', 'caption-visible', 'aura-active');
    b.x = 0; b.y = 0; b.scale = 0.88; b.opacity = 1; b.topacity = 1;
    b.tx = b.fanX; b.ty = b.fanY; b.trot = b.fanRot; b.tscale = 1.0;
    configureCardSurface(b.relight, b.flat2d, pull.card, pull.rarityId, pull.foilCraft, {
      faceDown: false,
      showFrame: true,
      isPixel,
      serial: pull.serial,
    });
  });

  els.btnFlipAll.hidden = true;
  els.godPackTag.hidden = !session.isGodPack;
  els.btnOpenShowcase.hidden = false;
  els.btnOpenAnother.hidden = false;
  els.bottomAction.hidden = false;
  pack3d.setPedestalDim(true);
}

function initStackInteraction() {
  let active = false;
  let startX = 0;
  let startY = 0;
  let curDx = 0;
  let moved = false;

  els.stackActiveWrap.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'stack_reveal' || state.stackSwipingOut || state.stackFakeoutRunning || state.stackSold) return;
    if (state.stackIdx >= (state.currentPack?.pulls?.length || 5) - 1) return;

    active = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    curDx = 0;
    els.stackActiveWrap.classList.add('dragging');
    els.stackActiveWrap.style.transition = 'none';
    try { els.stackActiveWrap.setPointerCapture(e.pointerId); } catch {}
  });

  els.stackActiveWrap.addEventListener('pointermove', (e) => {
    if (!active) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    curDx = dx;
    if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;

    const rot = Math.max(-22, Math.min(22, dx * 0.085));
    els.stackActiveWrap.style.transform = `translate3d(${dx}px, ${dy * 0.25}px, 0) rotate(${rot}deg)`;

    const peekAmt = Math.min(1, Math.abs(dx) / 90);
    const nextPull = state.currentPack?.pulls?.[state.stackIdx + 1];
    if (nextPull && peekAmt > 0.16) {
      els.stackUnderPeek.classList.add('peeking');
      els.stackUnderPeek.style.transform = `translate3d(${-Math.sign(dx) * peekAmt * 10}px, 0, -4px) scale(${0.96 + peekAmt * 0.032})`;
      els.stackPeekLabel.textContent = PEEK_TIER_LABELS[nextPull.rarityId] || 'NEXT CARD';
    } else {
      els.stackUnderPeek.classList.remove('peeking');
      els.stackUnderPeek.style.transform = 'translate3d(0px, 3px, -12px) scale(0.945)';
      els.stackPeekLabel.textContent = '';
    }
  });

  const endDrag = (e) => {
    if (!active) return;
    active = false;
    els.stackActiveWrap.classList.remove('dragging');
    try { els.stackActiveWrap.releasePointerCapture(e.pointerId); } catch {}
    els.stackUnderPeek.classList.remove('peeking');
    els.stackUnderPeek.style.transform = 'translate3d(0px, 3px, -12px) scale(0.945)';

    if (Math.abs(curDx) >= 92) advanceStackCard(curDx >= 0 ? 1 : -1);
    else if (!moved) advanceStackCard(1);
    else {
      els.stackActiveWrap.style.transition = 'transform 0.32s cubic-bezier(0.18, 1.25, 0.36, 1)';
      els.stackActiveWrap.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
    }
  };
  els.stackActiveWrap.addEventListener('pointerup', endDrag);
  els.stackActiveWrap.addEventListener('pointercancel', endDrag);
}

/* ==================== CLASSIC 5-CARD FAN FLIP REVEAL ==================== */
function flipCard(idx) {
  const b = cardBodies[idx];
  const session = state.currentPack;
  if (!b || !session || b.flipped || b.flipping) return;
  const pull = session.pulls[idx];
  if (!pull) return;

  const is5Star = pull.rarityId === 'SSR' || pull.rarityId === 'UR' || pull.rarityId === 'SP';
  b.flipping = true;
  b.flipped = true;
  b.targetBobAmp = 0;
  b.slot.style.zIndex = '42';

  b.stiffness = is5Star ? 195 : 175;
  b.damping = is5Star ? 14 : 15;
  b.vy -= is5Star ? 380 : 230;
  b.ty = b.fanY - (is5Star ? 30 : 18);
  b.tscale = is5Star ? 1.15 : 1.08;
  b.trot = 0;

  b.relight.setOrbit(0, 0);
  b.relight.setTilt(is5Star ? 0.52 : 0.36, -0.22);
  b.flat2d.setFaceDown(false, false);
  sound.playCardFlip(pull.rarityId, false);

  later(() => {
    if (state.currentPack !== session) return;
    b.slot.classList.remove('face-down');
    b.slot.classList.add('flipped', 'caption-visible', 'flip-flash-burst');
    const rect = b.slot.querySelector('.card-frame').getBoundingClientRect();
    fx.burstCardFlip(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, pull.rarityId, pull.card.fxPalette);
    if (is5Star) {
      fx.triggerFlash(pull.rarityId === 'SP' ? '#f6d67a' : '#ecc158', pull.rarityId === 'SP' ? 0.24 : 0.16);
      if (pull.rarityId === 'SP') {
        pack3d.triggerStageImpact({ color: '#f2cc6c', shock: 0.72, chroma: 0.48, shake: 0.11, impactFrame: 0.35 });
      }
    }
  }, 95);

  later(() => {
    if (state.currentPack !== session) return;
    b.flipping = false;
    b.revealedAt = performance.now();
    updateCardHoverTargets(b);
    checkAllFlipped(session);
  }, is5Star ? 360 : 280);
}

function cascadeFlipRemaining({ initialDelay = 0 } = {}) {
  const session = state.currentPack;
  if (!session) return;
  let delay = initialDelay;
  cardBodies.forEach((b, i) => {
    if (b.flipped || b.flipping) return;
    const pull = session.pulls[i];
    const is5Star = pull.rarityId === 'SSR' || pull.rarityId === 'UR' || pull.rarityId === 'SP';
    if (is5Star && delay > initialDelay) delay += 210;
    const scheduledAt = delay;
    later(() => {
      if (state.currentPack === session && !b.flipped && !b.flipping) flipCard(i);
    }, scheduledAt);
    delay += is5Star ? 430 : 300;
  });
}

function findBestPullSlot(session) {
  if (!session?.pulls?.length) return 0;
  let bestIdx = 0;
  let bestRank = -1;
  session.pulls.forEach((p, idx) => {
    const r = RARITIES[p.rarityId]?.rank || 1;
    if (r >= bestRank) { bestRank = r; bestIdx = idx; }
  });
  return bestIdx;
}

function checkAllFlipped(session) {
  if (state.currentPack !== session || !cardBodies.every((b) => b.flipped)) return;
  state.phase = 'fanned';
  setStageHint('', false);
  els.btnFlipAll.hidden = true;
  els.godPackTag.hidden = !session.isGodPack;
  els.btnOpenShowcase.hidden = false;
  els.btnOpenAnother.hidden = false;
  els.bottomAction.hidden = false;
  cardBodies.forEach(updateCardHoverTargets);
}

/* ==================== 5-BEAT TEAR & RIP ARCHETYPE DIRECTOR ==================== */
function completeTearAndErupt() {
  if (state.phase !== 'sealed' && state.phase !== 'tearing') return;
  if (!state.currentPack) return;

  const session = state.currentPack;
  const preset = PACK_PRESETS[state.presetId] || PACK_PRESETS.duel;
  const archetype = preset.archetype;

  setStageHint('', false);
  syncCarouselArrows();
  els.packCanvas.classList.remove('tearing');
  els.packCanvas.classList.add('passthrough');

  const acePull = session.pulls[findBestPullSlot(session)];
  const firstPull = session.pulls[0];
  const aceMaskImg = decodedImages.get(acePull.card.maskSrc) || null;
  const firstThumbImg = decodedImages.get(firstPull.card.thumbSrc) || null;

  if (archetype === 'pixel') {
    state.phase = 'voxel_rebuilding';
    sound.playVoxelRebuild();
    const targetPal = firstPull.card.voxelPalette || firstPull.card.fxPalette;
    const targetEmissive = firstPull.card.voxelEmissive || '#1a2038';
    fx.triggerFlash(firstPull.card.accent || '#88e8ff', 0.22);
    const launchVoxel = (img) => {
      if (state.currentPack !== session) return;
      pack3d.triggerErupt({
        archetype: 'pixel',
        maxRank: session.maxRank,
        targetCardImg: img,
        targetCardPalette: targetPal,
        targetCardEmissive: targetEmissive,
        onVoxelConverged: () => {
          if (state.currentPack !== session) return;
          if (state.revealMode === 'stack') openStackStage({ depixelateFirst: state.cardMode === '3d' });
          else launchFanCardsFromCenter(session, { depixelate: state.cardMode === '3d' });
        },
      });
    };
    if (firstThumbImg) launchVoxel(firstThumbImg);
    else preloadImage(firstPull.card.thumbSrc).then(launchVoxel);
    return;
  }

  if (archetype === 'slash') {
    sound.playSlashCut();
    fx.triggerFlash(session.theme?.accent || '#ff5238', 0.24);
    pack3d.triggerErupt({ archetype: 'slash', maxRank: session.maxRank });
    if (state.revealMode === 'stack') {
      state.phase = 'floating_backs';
      later(() => {
        if (state.currentPack !== session) return;
        pack3d.dropPouchOut();
        openStackStage({ depixelateFirst: false });
      }, 540);
    } else {
      launchFanCardsFromPouch(session);
    }
    return;
  }

  if (archetype === 'seal') {
    state.phase = 'voxel_rebuilding';
    sound.playCrystalShatter();
    fx.triggerFlash(session.theme?.gold || '#ecc064', 0.22);
    pack3d.triggerErupt({
      archetype: 'seal',
      maxRank: session.maxRank,
      onArchetypeReveal: () => {
        if (state.currentPack !== session) return;
        if (state.revealMode === 'stack') openStackStage({ depixelateFirst: false });
        else launchFanCardsFromCenter(session, { depixelate: false });
      },
    });
    return;
  }

  if (archetype === 'vortex') {
    state.phase = 'voxel_rebuilding';
    sound.playVortexImplode();
    pack3d.triggerErupt({
      archetype: 'vortex',
      maxRank: session.maxRank,
      onArchetypeReveal: () => {
        if (state.currentPack !== session) return;
        fx.triggerFlash(session.theme?.accent || '#98c8ff', 0.22);
        if (state.revealMode === 'stack') openStackStage({ depixelateFirst: false });
        else launchFanCardsFromCenter(session, { depixelate: false });
      },
    });
    return;
  }

  sound.playLightningStrikes(session.maxRank >= 4 ? 3 : 2);
  sound.playWishErupt(session.maxRank, session.isGodPack);
  fx.triggerFlash(session.wishColor, session.maxRank >= 3 ? 0.16 : 0.10);

  pack3d.triggerErupt({
    archetype: 'yugioh',
    maxRank: session.maxRank,
    silhouetteImg: aceMaskImg,
  });

  if (state.revealMode === 'stack') {
    state.phase = 'floating_backs';
    later(() => {
      if (state.currentPack !== session) return;
      pack3d.dropPouchOut();
      openStackStage({ depixelateFirst: false });
    }, 640);
    return;
  }

  launchFanCardsFromPouch(session);
}

function launchFanCardsFromCenter(session, { depixelate = false } = {}) {
  state.phase = 'ready_to_flip';
  els.cardsLayer.classList.add('interactive');
  computeFanTargets();
  cardBodies.forEach((b) => {
    b.x = 0; b.y = 0; b.scale = 0.86; b.opacity = 1; b.topacity = 1;
    b.stiffness = 152; b.damping = 16;
    b.tx = b.fanX; b.ty = b.fanY; b.trot = b.fanRot; b.tscale = 1.0;
    b.targetBobAmp = 6.5;
    b.slot.classList.add('can-interact', 'aura-active');
    if (depixelate) b.relight.playDepixelateReveal({ durationMs: 700 });
  });
  els.btnFlipAll.hidden = false;
  els.bottomAction.hidden = false;
  if (state.autoFlip) cascadeFlipRemaining({ initialDelay: 320 });
}

function launchFanCardsFromPouch(session) {
  state.phase = 'floating_backs';
  computeFanTargets();
  const floatY = [-116, -142, -162, -140, -112];
  const floatX = [-30, -15, 0, 15, 30];
  const floatRot = [-7.5, -3.8, 0, 3.8, 7.5];

  cardBodies.forEach((b, i) => {
    b.x = 0; b.y = 54; b.scale = 0.82; b.rot = 0; b.vx = 0; b.vy = 0;
    b.opacity = 1; b.topacity = 1; b.stiffness = 108; b.damping = 14;
    b.relight.setOrbit(180, 0);
    b.relight.setTilt(0, 0, true);
    later(() => {
      if (state.currentPack !== session) return;
      b.vy = -560; b.tx = floatX[i]; b.ty = floatY[i]; b.trot = floatRot[i]; b.tscale = 0.94;
      b.relight.setTilt((i - 2) * 0.14, -0.18);
    }, i * 38);
  });

  later(() => {
    if (state.currentPack !== session) return;
    state.phase = 'flying_out';
    pack3d.dropPouchOut();
    els.cardsLayer.classList.add('interactive');
    sound.playCardsFlyOut();
    const arcY = [-36, -64, -76, -64, -36];
    const arcRot = [-11, -5.5, 0, 5.5, 11];
    cardBodies.forEach((b, i) => {
      later(() => {
        if (state.currentPack !== session) return;
        b.stiffness = 135; b.damping = 14;
        b.tx = b.fanX * 0.86; b.ty = arcY[i]; b.trot = arcRot[i]; b.tscale = 1.03;
      }, i * 36);
    });
  }, 620);

  later(() => {
    if (state.currentPack !== session) return;
    state.phase = 'ready_to_flip';
    cardBodies.forEach((b, i) => {
      later(() => {
        if (state.currentPack !== session) return;
        b.stiffness = 152; b.damping = 16;
        b.tx = b.fanX; b.ty = b.fanY; b.trot = b.fanRot; b.tscale = 1.0;
        b.targetBobAmp = 6.5;
        b.slot.classList.add('can-interact', 'aura-active');
        b.relight.setTilt(0, 0);
      }, i * 42);
    });
    els.btnFlipAll.hidden = false;
    els.bottomAction.hidden = false;
    if (!state.autoFlip) setStageHint('✦ 点击卡背逐张翻开 · 金光为高阶立体闪卡 ✦', true, { lifted: true });
  }, 920);

  later(() => {
    if (state.currentPack === session && state.autoFlip) cascadeFlipRemaining({ initialDelay: 0 });
  }, 1500);
}

/* ==================== SINGLE-CARD 3D SHOWCASE ==================== */
function renderHeroDots() {
  const session = state.currentPack;
  if (!session) return;
  els.heroDots.innerHTML = '';
  session.pulls.forEach((pull, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hero-dot r-${pull.rarityId}` + (idx === state.heroSlotIdx ? ' active' : '');
    btn.innerHTML = `<span class="hero-dot-pip"></span><span>${pull.card.name}</span>`;
    btn.addEventListener('click', () => {
      sound.playClick();
      clearHeroShowTimers();
      showHeroCardSlot(idx);
    });
    els.heroDots.appendChild(btn);
  });
}

function setHeroVisualMode(mode) {
  state.heroMode = mode;
  state.heroSplitAnim = mode === 'compare';
  els.btnHeroSplit.setAttribute('aria-pressed', String(mode === 'compare'));
  els.btnHeroClay.setAttribute('aria-pressed', String(mode === 'clay'));

  if (state.cardMode === '2d') {
    els.heroLiveMode.textContent = state.heroGraded
      ? '🏆 GEM MT 10 · 纯 2D 平面评级保护壳'
      : '▣ 纯 2D 平面卡面（零 WebGL / 仅普通 2D 卡图 + 高清矢量卡框）';
    return;
  }

  if (mode === 'compare') {
    els.heroRelightCard.setParams({ debugMode: 'compare', splitPos: 0.5, spinMode: 'float' });
    els.heroLiveMode.textContent = '◐ 2D 平面原画 ∣ 3D 实时重光照对比';
  } else if (mode === 'clay') {
    els.heroRelightCard.setParams({ debugMode: 'clay', spinMode: 'float' });
    els.heroLiveMode.textContent = '🗿 2×2 G-Buffer 实时法线与深度浮雕白模';
  } else {
    els.heroRelightCard.setParams({ debugMode: 'final', spinMode: 'float' });
    els.heroLiveMode.textContent = state.heroGraded
      ? '🏆 GEM MT 10 · 3D 亚克力评级保护砖'
      : '✦ 实时 3D 裸眼视差 · GGX 金属高光 · 全息镀膜';
  }
}

async function showHeroCardSlot(slotIdx, { burst = true } = {}) {
  const session = state.currentPack;
  if (!session || !session.pulls[slotIdx]) return;
  state.heroSlotIdx = slotIdx;
  const pull = session.pulls[slotIdx];
  const card = pull.card;
  const r = RARITIES[pull.rarityId] || RARITIES.SSR;
  const craft = FOIL_CRAFT_MAP[pull.foilCraft] || FOIL_CRAFTS[0];
  const isPixel = state.presetId === 'voxel';

  state.heroFoilIdx = Math.max(0, SHOWCASE_FOIL_CYCLE.indexOf(pull.foilCraft));
  els.heroRarity.className = `rarity-badge r-${pull.rarityId}`;
  els.heroRarity.textContent = `${pull.rarityId} · ${r.name}`;
  els.heroCraft.textContent = state.cardMode === '2d' ? '纯 2D 平面' : craft.name;
  els.heroName.textContent = card.name;
  els.heroSub.textContent = `${card.enName} · ${card.subtitle}`;
  els.heroChant.textContent = card.chant;

  const primary = pull.rarityId === 'SP' ? '#f2cc6c' : (card.accent || r.color);
  els.heroCardHalo.style.background = `radial-gradient(circle, ${primary}55 0%, transparent 72%)`;
  fx.setShowcaseAura(true, primary, '#f5f0e2');
  renderHeroDots();

  els.heroCardWrap.style.animation = 'none';
  void els.heroCardWrap.offsetWidth;
  els.heroCardWrap.style.animation = '';

  await configureCardSurface(els.heroRelightCard, els.heroFlatCard2D, card, pull.rarityId, pull.foilCraft, {
    faceDown: false,
    showFrame: state.heroShowFrame,
    isPixel,
    graded: state.heroGraded,
    serial: pull.serial,
  });
  setHeroVisualMode('normal');

  const rect = els.heroCardWrap.getBoundingClientRect();
  if (rect.width > 0) {
    const heroPal = card.voxelPalette || card.fxPalette || ['#ffe278', '#f5f0e2'];
    fx.setCardAuraMode(isPixel ? 'pixel_cubes' : 'krackle', {
      cx: rect.left + rect.width * 0.5,
      cy: rect.top + rect.height * 0.5,
      cardW: rect.width,
      cardH: rect.height,
      palette: heroPal,
    });
    if (burst) fx.burstCardFlip(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, pull.rarityId, heroPal);
  }
}

async function openHeroShowcase(slotIdx = 0, { autoShow = false } = {}) {
  const session = state.currentPack;
  if (!session) return;
  clearHeroShowTimers();
  hideStackStage();
  state.heroOpen = true;
  state.hoveredSlot = -1;
  document.body.classList.add('hero-open');
  els.cardsLayer.classList.add('receded');
  els.bottomAction.hidden = true;
  els.heroShowcase.hidden = false;
  syncCarouselArrows();

  await showHeroCardSlot(slotIdx, { burst: true });
  if (autoShow) playHeroAutoReel();
}

function closeHeroShowcase({ instant = false } = {}) {
  if (!state.heroOpen && els.heroShowcase.hidden) return;
  clearHeroShowTimers();
  state.heroOpen = false;
  state.heroSplitAnim = false;
  document.body.classList.remove('hero-open');
  els.heroShowcase.hidden = true;
  els.heroRelightCard.setParams({ spinMode: 'none', debugMode: 'final', graded: false });
  els.cardsLayer.classList.remove('receded');
  fx.setShowcaseAura(false);
  fx.setCardAuraMode('none');
  syncCarouselArrows();

  if (!instant && state.phase === 'fanned') {
    els.bottomAction.hidden = false;
    cardBodies.forEach(updateCardHoverTargets);
  }
}

function playHeroAutoReel() {
  if (!state.heroOpen) return;
  clearHeroShowTimers();
  setHeroVisualMode('normal');
  els.heroRelightCard.setOrbit(0, 0);
  els.heroRelightCard.setParams({ spinMode: 'float' });

  heroLater(() => { if (state.heroOpen) { sound.playClick(); setHeroVisualMode('compare'); } }, 2200);
  heroLater(() => { if (state.heroOpen) { sound.playClick(); setHeroVisualMode('clay'); } }, 4600);
  heroLater(() => {
    if (!state.heroOpen) return;
    setHeroVisualMode('normal');
    sound.playFlip();
    els.heroRelightCard.setOrbit(180, 0);
    els.heroLiveMode.textContent = '↻ 360° 实体烫金卡背检视';
  }, 6200);
  heroLater(() => {
    if (!state.heroOpen) return;
    sound.playFlip();
    els.heroRelightCard.setOrbit(0, 0);
    setHeroVisualMode('normal');
  }, 7650);
}

/* ==================== ONE-CLICK DEMO DIRECTOR ==================== */
function startDemoDirector() {
  if (state.demoRunning) {
    stopDemoDirector();
    showToast('已停止自动演示');
    return;
  }

  state.demoRunning = true;
  els.btnDemoDirector.classList.add('running');
  els.btnDemoDirector.innerHTML = '<span>⏹ 停止演示</span><small>D</small>';

  const demoSession = createShowcaseSession(state.presetId);
  spawnFreshPack({ advanceEdition: false, customSession: demoSession });

  demoLater(() => { if (state.demoRunning) quickAnimatedTear(); }, 1050);

  if (state.revealMode === 'stack') {
    const startSwipeAt = state.presetId === 'voxel' ? 3200 : state.presetId === 'vortex' ? 2900 : 2700;
    [0, 1, 2, 3].forEach((_, idx) => {
      demoLater(() => {
        if (state.demoRunning && state.phase === 'stack_reveal') advanceStackCard(idx % 2 === 0 ? 1 : -1);
      }, startSwipeAt + idx * 820);
    });
    demoLater(() => {
      if (state.demoRunning && state.phase === 'stack_reveal' && !state.stackGraded) triggerStackGradeSlab();
    }, startSwipeAt + 4 * 820 + 1800);
    demoLater(() => stopDemoDirector(), startSwipeAt + 4 * 820 + 4800);
  } else {
    demoLater(() => {
      if (state.demoRunning) openHeroShowcase(findBestPullSlot(state.currentPack), { autoShow: true });
    }, 7350);
    demoLater(() => stopDemoDirector(), 16200);
  }
}

/* ==================== 3D PACK CANVAS INTERACTION ==================== */
function initPackCanvasInteraction() {
  let dragMode = 'none';
  let dragStartX = 0;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;

  els.packCanvas.addEventListener('pointermove', (e) => {
    if (state.phase === 'sealed' && dragMode === 'none') {
      const b = pack3d.getScreenBounds();
      const nx = Math.max(-1.2, Math.min(1.2, (e.clientX - b.cx) / Math.max(120, b.width * 0.95)));
      const ny = Math.max(-1.2, Math.min(1.2, (e.clientY - b.cy) / Math.max(160, b.height * 0.85)));
      pack3d.setHoverTilt(nx, ny);
      return;
    }

    if (dragMode === 'inspect' && state.phase === 'inspecting') {
      pack3d.dragBodyInspect(e.clientX - lastX, e.clientY - lastY);
      lastX = e.clientX;
      lastY = e.clientY;
      return;
    }

    if (dragMode !== 'tear' || state.phase !== 'tearing') return;
    const b = pack3d.getScreenBounds();
    const usableW = Math.max(110, b.seamWidth * 0.82);
    const rawDx = Math.max(0, e.clientX - Math.min(dragStartX, b.seamLeftX + b.seamWidth * 0.25));
    let prog = Math.min(1, rawDx / usableW);
    if (prog > 0.55) prog = 0.55 + Math.pow((prog - 0.55) / 0.45, 1.18) * 0.45;

    const now = performance.now();
    const vel = Math.abs(e.clientX - lastX) / Math.max(8, now - lastT);
    const dir = e.clientX >= lastX ? 1 : -1;
    lastX = e.clientX;
    lastT = now;

    const wishTier = state.currentPack?.wishTier || 'gold';
    state.tearProgress = prog;
    pack3d.setTearingState(true, prog, dir);
    fx.setTearLeak(b.seamLeftX, b.seamY, b.seamWidth, prog, wishTier);

    if (vel > 0.04) {
      sound.playTearStep(prog, vel * 1.45);
      fx.emitTearSparks(b.seamLeftX + prog * b.seamWidth, b.seamY, 4, wishTier);
    }

    if (prog >= 0.76) {
      dragMode = 'none';
      try { els.packCanvas.releasePointerCapture(e.pointerId); } catch {}
      completeTearAndErupt();
    }
  });

  els.packCanvas.addEventListener('pointerleave', () => {
    if (state.phase === 'sealed' && dragMode === 'none') pack3d.resetHoverTilt();
  });

  els.packCanvas.addEventListener('pointerdown', (e) => {
    if (state.phase !== 'sealed') return;
    const b = pack3d.getScreenBounds();
    const hitX = e.clientX >= b.left - 34 && e.clientX <= b.right + 34;
    const hitY = e.clientY >= b.top - 26 && e.clientY <= b.bottom + 14;
    if (!hitX || !hitY) return;

    e.preventDefault();
    stopDemoDirector();
    dragStartX = e.clientX;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = performance.now();

    if (e.clientY <= b.top + b.height * 0.36) {
      dragMode = 'tear';
      state.phase = 'tearing';
      state.tearProgress = 0;
      setStageHint('', false);
      syncCarouselArrows();
      els.packCanvas.classList.add('tearing');
      pack3d.setTearingState(true, 0.02, 1);
      sound.playTearStep(0.05, 0.75);
    } else {
      dragMode = 'inspect';
      state.phase = 'inspecting';
      els.packCanvas.classList.add('tearing');
      pack3d.startBodyInspect();
    }
    try { els.packCanvas.setPointerCapture(e.pointerId); } catch {}
  });

  els.packCanvas.addEventListener('dblclick', () => {
    if (state.phase === 'sealed') pack3d.resetBodyInspect();
  });

  const endDrag = (e) => {
    if (dragMode === 'inspect') {
      dragMode = 'none';
      state.phase = 'sealed';
      els.packCanvas.classList.remove('tearing');
      pack3d.endBodyInspect();
      try { els.packCanvas.releasePointerCapture(e.pointerId); } catch {}
      return;
    }
    if (dragMode !== 'tear' || state.phase !== 'tearing') return;
    dragMode = 'none';
    try { els.packCanvas.releasePointerCapture(e.pointerId); } catch {}
    els.packCanvas.classList.remove('tearing');

    if (state.tearProgress >= 0.48) {
      completeTearAndErupt();
    } else {
      state.phase = 'sealed';
      state.tearProgress = 0;
      sound.playTearSnapBack();
      fx.clearTearLeak();
      pack3d.setTearingState(false, 0);
      syncCarouselArrows();
      setStageHint((PACK_PRESETS[state.presetId] || PACK_PRESETS.duel).hint, true);
    }
  };
  els.packCanvas.addEventListener('pointerup', endDrag);
  els.packCanvas.addEventListener('pointercancel', endDrag);
}

function quickAnimatedTear() {
  if (state.phase !== 'sealed') return;
  state.phase = 'tearing';
  setStageHint('', false);
  syncCarouselArrows();
  els.packCanvas.classList.add('tearing');
  pack3d.setTearingState(true, 0.02, 1);

  let t = 0;
  const wishTier = state.currentPack?.wishTier || 'gold';
  const step = () => {
    if (state.phase !== 'tearing') return;
    t += 0.044;
    const p = Math.min(1, t);
    const b = pack3d.getScreenBounds();
    state.tearProgress = p;
    pack3d.setTearingState(true, p, 1);
    fx.setTearLeak(b.seamLeftX, b.seamY, b.seamWidth, p, wishTier);
    sound.playTearStep(p, 1.35);
    fx.emitTearSparks(b.seamLeftX + p * b.seamWidth, b.seamY, 4, wishTier);
    if (p >= 0.86) completeTearAndErupt();
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function initFanCardInteractions() {
  cardBodies.forEach((b) => {
    b.slot.addEventListener('pointerenter', () => {
      if (state.heroOpen || (state.phase !== 'ready_to_flip' && state.phase !== 'fanned')) return;
      state.hoveredSlot = b.idx;
      sound.playCardHover();
      cardBodies.forEach(updateCardHoverTargets);
    });

    b.slot.addEventListener('pointermove', (e) => {
      if (state.heroOpen || (state.phase !== 'ready_to_flip' && state.phase !== 'fanned')) return;
      if (state.hoveredSlot !== b.idx) {
        state.hoveredSlot = b.idx;
        cardBodies.forEach(updateCardHoverTargets);
      }
      if (b.flipping) return;
      const rect = b.slot.querySelector('.card-frame').getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      if (state.cardMode === '2d') b.flat2d?.setSheen(nx, ny);
      else b.relight.setTilt(b.flipped ? nx : nx * 0.45, b.flipped ? ny : ny * 0.45);
    });

    b.slot.addEventListener('pointerleave', () => {
      if (state.hoveredSlot === b.idx) {
        state.hoveredSlot = -1;
        cardBodies.forEach(updateCardHoverTargets);
      }
      if (!b.flipping) b.relight.setTilt(0, 0);
    });

    b.slot.addEventListener('click', () => {
      if (state.heroOpen || !state.currentPack) return;
      if (state.phase !== 'ready_to_flip' && state.phase !== 'fanned') return;
      if (!b.flipped) { flipCard(b.idx); return; }
      if (b.flipping) return;
      sound.playClick();
      openHeroShowcase(b.idx);
    });
  });

  window.addEventListener('resize', computeFanTargets);
}

function toggleCleanMode(force) {
  state.cleanMode = typeof force === 'boolean' ? force : !state.cleanMode;
  document.body.classList.toggle('clean-mode', state.cleanMode);
  els.btnCleanMode.setAttribute('aria-pressed', String(state.cleanMode));
  showToast(state.cleanMode ? '已进入纯净录屏模式（按 H 恢复 · 按 D 一键演示）' : '已恢复操作界面');
}

/* ==================== CONTROLS & SHORTCUTS ==================== */
function bindControls() {
  els.presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.preset;
      if (state.presetId === id && state.phase === 'sealed') return;
      sound.playClick();
      const order = ['duel', 'voxel', 'slash', 'seal', 'vortex'];
      const dir = order.indexOf(id) >= order.indexOf(state.presetId) ? 1 : -1;
      selectPackPreset(id, dir);
    });
  });

  els.btnCardMode3D.addEventListener('click', () => { sound.playClick(); setCardMode('3d'); });
  els.btnCardMode2D.addEventListener('click', () => { sound.playClick(); setCardMode('2d'); });

  els.btnPackPrev.addEventListener('click', () => {
    if (state.phase !== 'sealed') return;
    sound.playClick();
    const len = (PACK_PRESETS[state.presetId] || PACK_PRESETS.duel).editions.length;
    state.editionIdx = (state.editionIdx + len - 1) % len;
    spawnFreshPack({ advanceEdition: false, slideDir: -1 });
  });
  els.btnPackNext.addEventListener('click', () => {
    if (state.phase !== 'sealed') return;
    sound.playClick();
    const len = (PACK_PRESETS[state.presetId] || PACK_PRESETS.duel).editions.length;
    state.editionIdx = (state.editionIdx + 1) % len;
    spawnFreshPack({ advanceEdition: false, slideDir: 1 });
  });

  els.btnToolsToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    sound.playClick();
    const open = els.toolsPopover.hidden;
    els.toolsPopover.hidden = !open;
    els.btnToolsToggle.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => {
    if (!els.toolsPopover.hidden && !e.target.closest('.tools-menu-wrap')) {
      els.toolsPopover.hidden = true;
      els.btnToolsToggle.setAttribute('aria-expanded', 'false');
    }
  });

  els.btnDemoDirector.addEventListener('click', () => {
    sound.playClick();
    els.toolsPopover.hidden = true;
    startDemoDirector();
  });

  els.btnRevealMode.addEventListener('click', () => {
    sound.playClick();
    state.revealMode = state.revealMode === 'stack' ? 'fan' : 'stack';
    const isStack = state.revealMode === 'stack';
    els.btnRevealMode.setAttribute('aria-pressed', String(isStack));
    els.revealModeLabel.textContent = isStack ? '叠牌偷看' : '五卡扇形';
    showToast(isStack ? '已切换：3D 叠牌逐张偷看 + 压轴假动作升阶' : '已切换：经典 5 卡扇形展开');
  });

  els.btnFlipMode.addEventListener('click', () => {
    sound.playClick();
    state.autoFlip = !state.autoFlip;
    els.btnFlipMode.setAttribute('aria-pressed', String(state.autoFlip));
    els.flipModeLabel.textContent = state.autoFlip ? '自动连翻' : '手动点翻';
    showToast(state.autoFlip ? '扇形模式：飞出后自动连翻' : '扇形模式：手动逐张点翻');
    if (state.autoFlip && state.phase === 'ready_to_flip') cascadeFlipRemaining({ initialDelay: 60 });
  });

  els.btnCleanMode.addEventListener('click', () => {
    sound.playClick();
    els.toolsPopover.hidden = true;
    toggleCleanMode();
  });

  els.btnSound.addEventListener('click', () => {
    const next = !sound.enabled;
    sound.setEnabled(next);
    els.btnSound.setAttribute('aria-pressed', String(next));
    els.icoSoundOn.hidden = !next;
    els.icoSoundOff.hidden = next;
    if (next) sound.playClick();
    showToast(next ? '已开启音效' : '已静音');
  });

  els.btnStackNext.addEventListener('click', () => advanceStackCard(1));
  els.btnStackGrade.addEventListener('click', () => triggerStackGradeSlab());
  els.btnStackSell.addEventListener('click', () => triggerStackSellForCoins());
  els.btnStackToFan.addEventListener('click', () => { sound.playClick(); transitionStackToFanOverview(); });
  els.btnStackReopen.addEventListener('click', () => {
    sound.playClick();
    stopDemoDirector();
    spawnFreshPack({ advanceEdition: true, slideDir: 1 });
  });

  els.btnFlipAll.addEventListener('click', () => {
    if (state.phase !== 'ready_to_flip') return;
    sound.playClick();
    els.btnFlipAll.hidden = true;
    setStageHint('', false);
    cascadeFlipRemaining({ initialDelay: 0 });
  });

  els.btnOpenShowcase.addEventListener('click', () => {
    if (!state.currentPack) return;
    sound.playClick();
    openHeroShowcase(findBestPullSlot(state.currentPack));
  });

  els.btnOpenAnother.addEventListener('click', () => {
    if (state.phase === 'clearing') return;
    stopDemoDirector();
    sound.playClick();
    state.phase = 'clearing';
    state.hoveredSlot = -1;
    els.bottomAction.hidden = true;
    cardBodies.forEach((b, i) => {
      b.slot.classList.remove('can-interact', 'caption-visible', 'hovered', 'aura-active');
      later(() => { b.ty = b.fanY + 130; b.tscale = 0.82; b.topacity = 0; }, i * 24);
    });
    later(() => spawnFreshPack({ advanceEdition: true, slideDir: 1 }), 310);
  });

  els.heroRelightCard.addEventListener('facechange', (e) => {
    if (e.detail?.showingBack) els.heroLiveMode.textContent = '↻ 360° 实体烫金卡背检视';
    else if (state.heroMode === 'normal') setHeroVisualMode('normal');
  });

  els.heroFlatCard2D.addEventListener('facechange', (e) => {
    if (state.cardMode !== '2d') return;
    if (e.detail?.showingBack) els.heroLiveMode.textContent = '↻ 纯 2D 实体卡背检视';
    else setHeroVisualMode('normal');
  });

  els.btnHeroBack.addEventListener('click', () => { sound.playClick(); stopDemoDirector(); closeHeroShowcase(); });
  els.btnHeroPrev.addEventListener('click', () => { sound.playClick(); clearHeroShowTimers(); showHeroCardSlot((state.heroSlotIdx + 4) % 5); });
  els.btnHeroNext.addEventListener('click', () => { sound.playClick(); clearHeroShowTimers(); showHeroCardSlot((state.heroSlotIdx + 1) % 5); });
  els.btnHeroFlip.addEventListener('click', () => {
    clearHeroShowTimers();
    sound.playFlip();
    if (state.cardMode === '2d') els.heroFlatCard2D.flip();
    else els.heroRelightCard.flip();
  });
  els.btnHeroFrame.addEventListener('click', () => {
    clearHeroShowTimers();
    sound.playClick();
    state.heroShowFrame = !state.heroShowFrame;
    els.btnHeroFrame.setAttribute('aria-pressed', String(state.heroShowFrame));
    const pull = state.currentPack?.pulls?.[state.heroSlotIdx];
    if (pull) {
      const ov = state.heroShowFrame ? getCardLayoutCanvas(pull.card, pull.rarityId, { isPixel: state.presetId === 'voxel', serial: pull.serial }) : null;
      els.heroRelightCard.setOverlay(ov);
      els.heroFlatCard2D.renderCard(pull.card, pull.rarityId, {
        overlayCanvas: ov,
        isPixel: state.presetId === 'voxel',
        faceDown: false,
        graded: state.heroGraded,
      });
    }
    showToast(state.heroShowFrame ? '❖ 已开启卡框与文字排版' : '已切换纯净无框原画');
  });
  els.btnHeroSlab.addEventListener('click', () => {
    clearHeroShowTimers();
    sound.playGradeScan();
    state.heroGraded = !state.heroGraded;
    els.btnHeroSlab.setAttribute('aria-pressed', String(state.heroGraded));
    els.heroRelightCard.setParams({ graded: state.heroGraded });
    const pull = state.currentPack?.pulls?.[state.heroSlotIdx];
    els.heroFlatCard2D.setGraded(state.heroGraded, {
      title: pull?.card?.enName || pull?.card?.name || 'CARD',
      score: pull?.rarityId === 'SP' || pull?.rarityId === 'UR' ? 'GEM MT 10' : 'MINT+ 9.5',
    });
    setHeroVisualMode('normal');
    showToast(state.heroGraded ? '🏆 已封入评级保护壳' : '已取出评级保护壳');
  });
  els.btnHeroSplit.addEventListener('click', () => { clearHeroShowTimers(); sound.playClick(); setHeroVisualMode(state.heroMode === 'compare' ? 'normal' : 'compare'); });
  els.btnHeroClay.addEventListener('click', () => { clearHeroShowTimers(); sound.playClick(); setHeroVisualMode(state.heroMode === 'clay' ? 'normal' : 'clay'); });
  els.btnHeroCycleFoil.addEventListener('click', () => {
    clearHeroShowTimers();
    sound.playClick();
    state.heroFoilIdx = (state.heroFoilIdx + 1) % SHOWCASE_FOIL_CYCLE.length;
    const foilId = SHOWCASE_FOIL_CYCLE[state.heroFoilIdx];
    const craft = FOIL_CRAFT_MAP[foilId] || FOIL_CRAFTS[0];
    const foilPower = foilId === 'rainbow' || foilId === 'qcsr' ? 1.12 : 0.96;
    const etchPower = foilId === 'glitter' || foilId === 'etch' ? 0.56 : foilId === 'rainbow' ? 0.42 : 0.12;
    setHeroVisualMode('normal');
    els.heroRelightCard.setParams({ foilMode: foilId, foil: foilPower, etch: etchPower });
    els.heroCraft.textContent = craft.name;
    showToast(`✦ 已切换工艺：${craft.name}`);
  });
  els.btnHeroAutoShow.addEventListener('click', () => { sound.playClick(); playHeroAutoReel(); });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') { toggleCleanMode(); return; }
    if (e.key === '2') { setCardMode(state.cardMode === '2d' ? '3d' : '2d'); return; }
    if (e.key === 'd' || e.key === 'D') { startDemoDirector(); return; }
    if (e.key === 'Escape') {
      if (!els.toolsPopover.hidden) { els.toolsPopover.hidden = true; return; }
      if (state.heroOpen) { stopDemoDirector(); closeHeroShowcase(); return; }
      if (state.cleanMode) { toggleCleanMode(false); return; }
      return;
    }
    if (state.heroOpen) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); els.btnHeroPrev.click(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); els.btnHeroNext.click(); return; }
      if (e.code === 'Space') { e.preventDefault(); els.btnHeroFlip.click(); return; }
      return;
    }
    if (state.phase === 'stack_reveal') {
      if (e.key === 'ArrowRight' || e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (state.stackIdx < (state.currentPack?.pulls?.length || 5) - 1) advanceStackCard(1);
        else if (!state.stackGraded && !state.stackSold) triggerStackGradeSlab();
        return;
      }
      return;
    }
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (state.phase === 'sealed') quickAnimatedTear();
      else if (state.phase === 'ready_to_flip') els.btnFlipAll.click();
      else if (state.phase === 'fanned') els.btnOpenAnother.click();
    }
  });
}

/* ==================== BOOT ==================== */
initPackCanvasInteraction();
initStackInteraction();
initFanCardInteractions();
bindControls();
spawnFreshPack({ advanceEdition: false });
requestAnimationFrame(tickCardPhysics);
