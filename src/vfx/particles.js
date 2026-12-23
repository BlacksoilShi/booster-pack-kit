/**
 * Genshin Celestia Wish FX Engine (2-Layer Canvas):
 *  - Back layer (rainbowCanvas, z:4):
 *      1. Serene ambient Celestia starfield + gently rising golden/azure stardust motes
 *      2. Tear-reactive Wish Energy rays pouring out of the torn 3D foil slit
 *         (blue = R, violet = SR, blazing 24K gold = SSR/UR, prismatic = SP/God Pack)
 *      3. Dramatic Wish Starlight Eruption + sweeping curved meteor streaks when torn open
 *  - Front layer (fxCanvas, z:26):
 *      1. Crisp 4-point Primogem tear sparks along the jagged foil seam
 *      2. Swirling golden/prismatic wish stardust & floating ribbons on pack burst
 *      3. Per-card 180° flip explosion: shockwave ring + 4-point lens starburst +
 *         elemental character sparks synced to the exact midpoint of each card flip!
 */

const WISH_THEMES = {
  blue: {
    core: '#ffffff',
    primary: '#62c8ff',
    secondary: '#9ae6ff',
    rays: ['#58bcff', '#86dcff', '#c2f0ff', '#4a98ff'],
    glow: 'rgba(98, 200, 255, 0.42)',
  },
  violet: {
    core: '#ffffff',
    primary: '#c47cff',
    secondary: '#f0b8ff',
    rays: ['#a85cff', '#d28eff', '#7ac8ff', '#ef9cff'],
    glow: 'rgba(196, 124, 255, 0.48)',
  },
  gold: {
    core: '#ffffff',
    primary: '#ffd452',
    secondary: '#ff9b34',
    rays: ['#fff1a8', '#ffd24c', '#ffaa32', '#ffe484', '#ff8e28'],
    glow: 'rgba(255, 206, 78, 0.58)',
  },
  prism: {
    core: '#ffffff',
    primary: '#ffe680',
    secondary: '#ff7ec6',
    rays: ['#ff7ec6', '#ffe478', '#6cf2d6', '#72c6ff', '#d48cff', '#fff4b8'],
    glow: 'rgba(255, 218, 130, 0.62)',
  },
  ygo_gold: {
    core: '#ffffff',
    primary: '#f4ce6a',
    secondary: '#e8dfce',
    rays: ['#fff6d2', '#ecc158', '#f5f0e2', '#d8a63c', '#ffebb0'],
    glow: 'rgba(244, 206, 106, 0.56)',
  },
  platinum: {
    core: '#ffffff',
    primary: '#dce8fa',
    secondary: '#98c4f8',
    rays: ['#ffffff', '#dce8fa', '#a6ccff', '#c4d4ec', '#eef4ff'],
    glow: 'rgba(182, 212, 248, 0.52)',
  },
};

export class StudioFX {
  constructor(rainbowCanvas, fxCanvas) {
    this.rCanvas = rainbowCanvas;
    this.rCtx = rainbowCanvas.getContext('2d');
    this.fCanvas = fxCanvas;
    this.fCtx = fxCanvas.getContext('2d');

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = 0;
    this.height = 0;

    this.ambientStars = [];
    this.leak = { active: false, x: 0, y: 0, width: 260, progress: 0, tier: 'gold' };
    this.eruption = null;
    this.stageGlow = { active: false, tier: 'gold', alpha: 0 };
    this.showcaseAura = { active: false, color: '#ffd452', secondary: '#5ec4ff', alpha: 0 };
    this.cardAura = { mode: 'none', cx: 0, cy: 0, cardW: 320, cardH: 480, palette: ['#66f0ff', '#b072ff', '#ffe866'], items: [] };
    this.screenFlash = { alpha: 0, color: '#ffeaa0' };
    this.stageTheme = 'yugioh'; // 'yugioh' | 'celestia'

    this.meteors = [];
    this.sparks = [];
    this.rings = [];
    this.flares = [];

    this._last = performance.now();
    this._t = 0;
    this._resize = this._resize.bind(this);
    this._tick = this._tick.bind(this);

    this._resize();
    this._initAmbientStars();
    window.addEventListener('resize', this._resize);
    this._raf = requestAnimationFrame(this._tick);
  }

  _resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    for (const c of [this.rCanvas, this.fCanvas]) {
      c.width = Math.max(1, Math.round(this.width * this.dpr));
      c.height = Math.max(1, Math.round(this.height * this.dpr));
    }
    if (!this.ambientStars.length) this._initAmbientStars();
  }

  _initAmbientStars() {
    this.ambientStars = [];
    const count = 72;
    for (let i = 0; i < count; i++) {
      this.ambientStars.push({
        x: Math.random() * Math.max(800, this.width),
        y: Math.random() * Math.max(600, this.height),
        vy: -(5 + Math.random() * 14),
        vx: (Math.random() - 0.5) * 4,
        r: 1.0 + Math.random() * 2.4,
        isFourPoint: i % 4 === 0,
        phase: Math.random() * Math.PI * 2,
        twinkleSpd: 1.4 + Math.random() * 2.6,
        color: i % 3 === 0 ? '#ffe7a6' : i % 3 === 1 ? '#b8e4ff' : '#ffffff',
        baseAlpha: 0.22 + Math.random() * 0.45,
      });
    }
  }

  setTearLeak(leftX, topY, packWidth, progress, tier = 'gold') {
    this.leak.active = progress > 0.03;
    this.leak.x = leftX;
    this.leak.y = topY;
    this.leak.width = packWidth;
    this.leak.progress = Math.max(0, Math.min(1, progress));
    this.leak.tier = WISH_THEMES[tier] ? tier : 'gold';
  }

  clearTearLeak() {
    this.leak.active = false;
    this.leak.progress = 0;
  }

  setStageTheme(theme) {
    this.stageTheme = theme === 'yugioh' ? 'yugioh' : 'celestia';
  }

  setStageGlow(active, tier = 'gold') {
    this.stageGlow.active = Boolean(active);
    if (WISH_THEMES[tier]) this.stageGlow.tier = tier;
  }

  setShowcaseAura(active, color = '#ffd452', secondary = '#62c8ff') {
    this.showcaseAura.active = Boolean(active);
    if (color) this.showcaseAura.color = color;
    if (secondary) this.showcaseAura.secondary = secondary;
  }

  /**
   * Card-Bound Living 3D Aura (orbits around the showcased card):
   *  - 'pixel_cubes': Floating rotating shaded 3D pixel cubes (honoring @Ayoubka_ Charizard ex!)
   *  - 'krackle': Marvel Snap Kirby Crackle energy clusters + electric gold/cyan rim glints
   *  - 'none': Off
   */
  setCardAuraMode(mode = 'none', { cx = null, cy = null, cardW = 320, cardH = 480, palette = null } = {}) {
    this.cardAura.mode = mode;
    this.cardAura.cx = cx ?? this.width * 0.5;
    this.cardAura.cy = cy ?? this.height * 0.46;
    this.cardAura.cardW = cardW;
    this.cardAura.cardH = cardH;
    if (Array.isArray(palette) && palette.length) this.cardAura.palette = palette;
    if (mode === 'none') {
      this.cardAura.items = [];
      return;
    }
    const count = mode === 'pixel_cubes' ? 18 : 14;
    this.cardAura.items = [];
    for (let i = 0; i < count; i++) {
      const side = i % 4;
      const t = Math.random();
      this.cardAura.items.push({
        side,
        t,
        orbitAng: (i / count) * Math.PI * 2,
        orbitRadX: cardW * (0.60 + Math.random() * 0.34),
        orbitRadY: cardH * (0.55 + Math.random() * 0.26),
        speed: (0.24 + Math.random() * 0.42) * (i % 2 === 0 ? 1 : -1),
        bobPhase: Math.random() * Math.PI * 2,
        size: mode === 'pixel_cubes' ? (5 + Math.random() * 7) : (3.5 + Math.random() * 6.5),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.8,
        colorIdx: i,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  triggerFlash(color = '#fff2c2', intensity = 0.28) {
    this.screenFlash.color = color;
    this.screenFlash.alpha = Math.max(this.screenFlash.alpha, intensity);
  }

  /** Dramatic Genshin Wish starlight eruption + sweeping golden/violet meteors */
  eruptWish(cx, cy, tier = 'gold') {
    const useTier = WISH_THEMES[tier] ? tier : 'gold';
    const th = WISH_THEMES[useTier];
    this.leak.active = false;
    this.eruption = { cx, cy, tier: useTier, age: 0, duration: 1.85 };
    this.setStageGlow(true, useTier);

    // Sweeping Wish shooting meteors arcing out of the open pack
    const meteorCount = useTier === 'prism' ? 7 : useTier === 'gold' ? 5 : 3;
    for (let i = 0; i < meteorCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spreadAngle = -Math.PI * 0.5 + side * (0.28 + (i * 0.17) % 0.65);
      const speed = 560 + Math.random() * 360;
      this.meteors.push({
        x: cx + (Math.random() - 0.5) * 44,
        y: cy + 8,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed,
        color: th.rays[i % th.rays.length],
        life: 0,
        maxLife: 0.62 + Math.random() * 0.32,
        width: useTier === 'gold' || useTier === 'prism' ? 4.4 : 3.2,
        trail: [],
      });
    }

    // Center Primogem lens flare
    this.flares.push({
      x: cx,
      y: cy - 10,
      color: th.primary,
      secondary: th.secondary,
      maxSize: useTier === 'prism' ? 195 : useTier === 'gold' ? 168 : 120,
      life: 0,
      maxLife: 0.72,
    });

    // Radiant wish stardust particles swirling upward
    this.burstWishStars(cx, cy, useTier, useTier === 'prism' ? 78 : useTier === 'gold' ? 62 : 42);
  }

  emitTearSparks(x, y, count = 4, tier = 'gold') {
    const th = WISH_THEMES[tier] || WISH_THEMES.gold;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.88 + Math.random() * Math.PI * 0.76;
      const spd = 80 + Math.random() * 195;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 55,
        size: 2.6 + Math.random() * 3.8,
        color: th.rays[Math.floor(Math.random() * th.rays.length)],
        isStar: Math.random() < 0.68,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 6,
        gravity: 240,
        drag: 0.96,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.28,
      });
    }
  }

  _resolveTheme(tier) {
    if (this.stageTheme === 'yugioh' && (tier === 'prism' || tier === 'gold')) {
      return WISH_THEMES.ygo_gold;
    }
    if (this.stageTheme === 'vortex') {
      return WISH_THEMES.platinum;
    }
    return WISH_THEMES[tier] || WISH_THEMES.gold;
  }

  burstWishStars(cx, cy, tier = 'gold', count = 56) {
    const th = this._resolveTheme(tier);
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.12;
      const spd = 160 + Math.random() * 520;
      this.sparks.push({
        x: cx + (Math.random() - 0.5) * 90,
        y: cy + (Math.random() - 0.5) * 26,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 3.0 + Math.random() * 5.8,
        color: i % 5 === 0 ? '#ffffff' : th.rays[i % th.rays.length],
        isStar: i % 3 !== 0,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 5.5,
        gravity: 120,
        drag: 0.955,
        life: 0,
        maxLife: 0.78 + Math.random() * 0.75,
      });
    }
  }

  /** Individual 180° card flip reveal explosion (Primogem starburst + shockwave + elemental sparks!) */
  burstCardFlip(x, y, rarityId = 'SR', palette = null) {
    const is5Star = rarityId === 'SSR' || rarityId === 'UR' || rarityId === 'SP';
    const tier = rarityId === 'SP' ? 'prism' : is5Star ? 'gold' : rarityId === 'SR' ? 'violet' : 'blue';
    const th = this._resolveTheme(tier);
    const colors = Array.isArray(palette) && palette.length
      ? [...th.rays, ...palette, '#ffffff']
      : [...th.rays, '#ffffff'];

    // Crisp shockwave ring expanding out from the flipped card
    this.rings.push({
      x,
      y,
      color: th.primary,
      secondary: th.secondary,
      maxR: rarityId === 'SP' ? 190 : is5Star ? 162 : rarityId === 'SR' ? 122 : 92,
      lineW: is5Star ? 4.2 : 2.6,
      life: 0,
      maxLife: is5Star ? 0.62 : 0.46,
    });

    // Radiant 4-point Primogem cross-starburst right at flip apex!
    this.flares.push({
      x,
      y,
      color: th.primary,
      secondary: th.secondary,
      maxSize: rarityId === 'SP' ? 165 : is5Star ? 138 : rarityId === 'SR' ? 96 : 68,
      life: 0,
      maxLife: is5Star ? 0.58 : 0.40,
    });

    // Elemental 4-point stars + luminous motes
    const count = rarityId === 'SP' ? 54 : rarityId === 'UR' ? 44 : rarityId === 'SSR' ? 38 : rarityId === 'SR' ? 24 : 16;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (is5Star ? 140 : 95) + Math.random() * (is5Star ? 340 : 210);
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 26,
        y: y + (Math.random() - 0.5) * 34,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (is5Star ? 45 : 20),
        size: (is5Star ? 3.5 : 2.5) + Math.random() * (is5Star ? 5.8 : 3.6),
        color: colors[i % colors.length],
        isStar: i % 2 === 0,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 6.5,
        gravity: 95,
        drag: 0.945,
        life: 0,
        maxLife: (is5Star ? 0.72 : 0.52) + Math.random() * 0.45,
      });
    }
  }

  sweepFloor() {
    this.setStageGlow(false);
    for (const s of this.sparks) {
      s.maxLife = Math.min(s.maxLife, s.life + 0.25);
    }
  }

  _drawFourPointStar(ctx, x, y, rOuter, rInner, color, alpha, rot = 0) {
    if (alpha <= 0.005 || rOuter <= 0.5) return;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawWishRay(ctx, x0, y0, aStart, aEnd, length, color, alpha) {
    const midA = (aStart + aEnd) * 0.5;
    const halfSpread = (aEnd - aStart) * 0.5;
    const drawTri = (spreadMul, aMul, lenMul) => {
      const a0 = midA - halfSpread * spreadMul;
      const a1 = midA + halfSpread * spreadMul;
      const len = length * lenMul;
      const grad = ctx.createLinearGradient(
        x0, y0,
        x0 + Math.cos(midA) * len,
        y0 + Math.sin(midA) * len
      );
      grad.addColorStop(0.0, hexToRgba('#ffffff', alpha * aMul * 0.85));
      grad.addColorStop(0.22, hexToRgba(color, alpha * aMul * 0.65));
      grad.addColorStop(0.68, hexToRgba(color, alpha * aMul * 0.16));
      grad.addColorStop(1.0, hexToRgba(color, 0));

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(a0) * len, y0 + Math.sin(a0) * len);
      ctx.lineTo(x0 + Math.cos(a1) * len, y0 + Math.sin(a1) * len);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    };
    // Layered soft outer veil + slender luminous inner beam (volumetric Celestia light!)
    drawTri(1.65, 0.32, 0.96);
    drawTri(0.95, 0.45, 1.0);
    drawTri(0.38, 0.68, 0.88);
  }

  _drawAstrolabeBackdrop(ctx) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.485;
    const baseR = Math.min(this.width, this.height) * 0.36;
    const boost = this.showcaseAura.alpha * 0.65 + (this.leak.active ? this.leak.progress * 0.6 : 0);
    const baseOp = 0.085 + boost * 0.10;
    const accentCol = this.showcaseAura.alpha > 0.05 ? this.showcaseAura.color : '#f4d182';

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle soft celestial halo separating the dark indigo 3D foil pack from the sky!
    const rim = ctx.createRadialGradient(0, 0, baseR * 0.12, 0, 0, baseR * 1.38);
    rim.addColorStop(0, hexToRgba(accentCol, 0.08 + this.showcaseAura.alpha * 0.14));
    rim.addColorStop(0.52, hexToRgba(this.showcaseAura.alpha > 0.05 ? this.showcaseAura.secondary : '#4a98ff', 0.055 + this.showcaseAura.alpha * 0.08));
    rim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.38, 0, Math.PI * 2);
    ctx.fill();

    // Outer slowly rotating astrolabe compass ring
    ctx.save();
    ctx.rotate(this._t * 0.055);
    ctx.strokeStyle = hexToRgba(accentCol, baseOp);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = hexToRgba(accentCol, baseOp * 0.68);
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 24 delicate astrolabe degree ticks
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI * 2) / 24;
      const r0 = i % 3 === 0 ? baseR * 0.91 : baseR * 0.955;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * baseR, Math.sin(a) * baseR);
      ctx.stroke();
    }

    // 4 cardinal micro-stars orbiting the outer ring
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      this._drawFourPointStar(ctx, Math.cos(a) * baseR, Math.sin(a) * baseR, 8, 2.4, accentCol, baseOp * 2.2);
    }
    ctx.restore();

    // Counter-rotating inner geometry: Ancient Egyptian Millennium Seal vs Celestia Octagon!
    ctx.save();
    ctx.rotate(-this._t * 0.04);
    ctx.strokeStyle = hexToRgba(accentCol, baseOp * 0.72);
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.74, 0, Math.PI * 2);
    ctx.stroke();

    if (this.stageTheme === 'yugioh') {
      // Iconic Millennium Inverted Triangle + Upward Seal Triangle (Hexagram of Duel Monsters!)
      const triR = baseR * 0.72;
      for (const rotOffset of [Math.PI / 2, -Math.PI / 2]) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = rotOffset + (i * Math.PI * 2) / 3;
          const px = Math.cos(a) * triR;
          const py = Math.sin(a) * triR;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      // Subtle Millennium Eye almond outline at center
      ctx.beginPath();
      ctx.ellipse(0, 0, baseR * 0.24, baseR * 0.11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.075, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 4);
        const s = baseR * 0.51;
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.restore();
      }
    }
    ctx.restore();

    ctx.restore();
  }

  _renderBackground(dt) {
    const ctx = this.rCtx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.width, this.height);

    // 0. Smoothly interpolate showcase aura + draw rotating Celestia Astrolabe Magic Circle
    const targetShowcase = this.showcaseAura.active ? 1 : 0;
    this.showcaseAura.alpha += (targetShowcase - this.showcaseAura.alpha) * Math.min(1, dt * 4.2);
    this._drawAstrolabeBackdrop(ctx);

    // 1. Ambient Celestia twinkling starfield & rising golden stardust
    for (const st of this.ambientStars) {
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      if (st.y < -12) { st.y = this.height + 12; st.x = Math.random() * this.width; }
      if (st.x < -12) st.x = this.width + 12;
      if (st.x > this.width + 12) st.x = -12;

      const twinkle = 0.52 + 0.48 * Math.sin(this._t * st.twinkleSpd + st.phase);
      const a = st.baseAlpha * twinkle;
      if (st.isFourPoint) {
        this._drawFourPointStar(ctx, st.x, st.y, st.r * 2.4, st.r * 0.62, st.color, a);
      } else {
        ctx.fillStyle = hexToRgba(st.color, a);
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Soft celestial stage glow behind the revealed formation
    const targetGlow = this.stageGlow.active ? 1 : 0;
    this.stageGlow.alpha += (targetGlow - this.stageGlow.alpha) * Math.min(1, dt * 3.5);
    if (this.stageGlow.alpha > 0.01) {
      const th = this._resolveTheme(this.stageGlow.tier);
      const gx = this.width * 0.5;
      const gy = this.height * 0.48;
      const gr = Math.min(this.width, this.height) * 0.52;
      const g = ctx.createRadialGradient(gx, gy, 20, gx, gy, gr);
      g.addColorStop(0, hexToRgba(th.primary, 0.16 * this.stageGlow.alpha));
      g.addColorStop(0.5, hexToRgba(th.secondary, 0.06 * this.stageGlow.alpha));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Live Wish Energy beams leaking UP out of the torn 3D foil slit!
    if (this.leak.active && this.leak.progress > 0.03) {
      const { x, y, width, progress, tier } = this.leak;
      const th = this._resolveTheme(tier);
      const openW = Math.max(22, width * progress);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Bright slit glow pool
      const slitCx = x + openW * 0.5;
      const poolR = 70 + progress * 155;
      const pool = ctx.createRadialGradient(slitCx, y + 6, 6, slitCx, y + 6, poolR);
      pool.addColorStop(0, hexToRgba('#ffffff', 0.65 * progress));
      pool.addColorStop(0.32, hexToRgba(th.primary, 0.58 * progress));
      pool.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.arc(slitCx, y + 6, poolR, 0, Math.PI * 2);
      ctx.fill();

      // Volumetric golden/violet rays streaming upward from the slit
      const rayCount = 12;
      const totalFan = 0.68 + progress * 0.82;
      const startA = -Math.PI * 0.5 - totalFan * 0.5;
      const stepA = totalFan / rayCount;
      const baseLen = 95 + progress * 190;

      for (let i = 0; i < rayCount; i++) {
        const u = (i + 0.5) / rayCount;
        const bx = x + u * openW;
        const sway = Math.sin(this._t * 5.2 + i * 0.7) * 0.025;
        const a0 = startA + i * stepA + sway;
        const a1 = a0 + stepA * 0.72;
        const len = baseLen * (0.78 + 0.34 * Math.sin(u * Math.PI + this._t * 2.4));
        this._drawWishRay(
          ctx,
          bx, y + 10,
          a0, a1,
          len,
          th.rays[i % th.rays.length],
          Math.min(0.88, 0.25 + progress * 0.68)
        );
      }
      ctx.restore();
    }

    // 4. Dramatic Genshin Wish Starlight Eruption behind the rising 5 card backs!
    if (this.eruption) {
      const e = this.eruption;
      e.age += dt;
      if (e.age >= e.duration) {
        this.eruption = null;
      } else {
        const th = this._resolveTheme(e.tier);
        const t = e.age / e.duration;
        const grow = t < 0.22 ? easeOutBack(t / 0.22) : 1.0;
        const fade = t < 0.45 ? 1.0 : Math.pow(1 - (t - 0.45) / 0.55, 1.65);
        const maxLen = Math.min(this.width * 0.58, this.height * 0.72) * (0.72 + 0.36 * grow);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Radiant Celestia solar bloom behind cards
        const bloom = ctx.createRadialGradient(e.cx, e.cy - 36, 12, e.cx, e.cy - 36, maxLen * 0.78);
        bloom.addColorStop(0, hexToRgba('#ffffff', fade * 0.85));
        bloom.addColorStop(0.26, hexToRgba(th.primary, fade * 0.52));
        bloom.addColorStop(0.62, hexToRgba(th.secondary, fade * 0.20));
        bloom.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(e.cx, e.cy - 36, maxLen * 0.78, 0, Math.PI * 2);
        ctx.fill();

        // Sweeping volumetric Wish god-rays
        const bands = 20;
        const totalFan = Math.PI * 1.08;
        const startA = -Math.PI * 0.5 - totalFan * 0.5;
        const stepA = totalFan / bands;
        for (let i = 0; i < bands; i++) {
          const u = (i + 0.5) / bands;
          const rotDrift = Math.sin(this._t * 1.8 + i) * 0.015;
          const a0 = startA + i * stepA + rotDrift;
          const a1 = a0 + stepA * 0.62;
          const len = maxLen * (0.76 + 0.30 * Math.sin(i * 1.9 + this._t * 3.0));
          this._drawWishRay(
            ctx,
            e.cx + (u - 0.5) * 44,
            e.cy + 8,
            a0, a1,
            len,
            th.rays[i % th.rays.length],
            fade * 0.72
          );
        }
        ctx.restore();
      }
    }

    // 5. Curved Genshin Wish shooting meteors arcing across the sky!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.life += dt;
      if (m.life >= m.maxLife) { this.meteors.splice(i, 1); continue; }
      m.vy += 320 * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.trail.push([m.x, m.y]);
      if (m.trail.length > 16) m.trail.shift();

      const alpha = 1 - m.life / m.maxLife;
      if (m.trail.length >= 2) {
        for (let j = 1; j < m.trail.length; j++) {
          const frac = j / m.trail.length;
          ctx.strokeStyle = hexToRgba(m.color, alpha * frac * 0.88);
          ctx.lineWidth = m.width * frac;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(m.trail[j - 1][0], m.trail[j - 1][1]);
          ctx.lineTo(m.trail[j][0], m.trail[j][1]);
          ctx.stroke();
        }
      }
      this._drawFourPointStar(ctx, m.x, m.y, 13 * alpha, 3.6 * alpha, '#ffffff', alpha);
    }
    ctx.restore();

    ctx.restore();
  }

  _renderForeground(dt) {
    const ctx = this.fCtx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';

    // 1. Shockwave rings on card flip!
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) { this.rings.splice(i, 1); continue; }
      const p = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - p, 3);
      const radius = 14 + r.maxR * eased;
      const alpha = (1 - p) * (1 - p);

      ctx.strokeStyle = hexToRgba(r.color, alpha * 0.92);
      ctx.lineWidth = r.lineW * (1 - p * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.55);
      ctx.lineWidth = Math.max(1, r.lineW * 0.45 * (1 - p));
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Radiant 4-point Primogem cross-starbursts!
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life += dt;
      if (f.life >= f.maxLife) { this.flares.splice(i, 1); continue; }
      const p = f.life / f.maxLife;
      const scale = p < 0.24 ? easeOutBack(p / 0.24) : 1 - (p - 0.24) * 0.42;
      const alpha = p < 0.22 ? p / 0.22 : Math.pow(1 - (p - 0.22) / 0.78, 1.5);
      const sz = f.maxSize * Math.max(0.1, scale);

      const halo = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, sz * 0.75);
      halo.addColorStop(0, hexToRgba('#ffffff', alpha * 0.92));
      halo.addColorStop(0.35, hexToRgba(f.color, alpha * 0.55));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(f.x, f.y, sz * 0.75, 0, Math.PI * 2);
      ctx.fill();

      this._drawFourPointStar(ctx, f.x, f.y, sz, sz * 0.14, f.color, alpha * 0.85, p * 0.35);
      this._drawFourPointStar(ctx, f.x, f.y, sz * 0.72, sz * 0.12, '#ffffff', alpha * 0.95, p * 0.35);
      this._drawFourPointStar(ctx, f.x, f.y, sz * 0.46, sz * 0.10, f.secondary, alpha * 0.65, Math.PI / 4 - p * 0.35);
    }

    // 3. 4-point Primogem stars & elemental sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) { this.sparks.splice(i, 1); continue; }
      const drag = Math.pow(s.drag, dt * 60);
      s.vx *= drag;
      s.vy = s.vy * drag + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vrot * dt;

      const alpha = Math.pow(1 - s.life / s.maxLife, 1.25);
      if (s.isStar) {
        this._drawFourPointStar(ctx, s.x, s.y, s.size * 1.45, s.size * 0.38, s.color, alpha, s.rot);
      } else {
        ctx.fillStyle = hexToRgba(s.color, alpha);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3b. Card-Bound Living 3D Aura (Floating Pixel Cubes or Kirby Crackle Energy Orbs!)
    if (this.cardAura.mode !== 'none' && this.cardAura.items.length) {
      const ca = this.cardAura;
      const cx = ca.cx || this.width * 0.5;
      const cy = ca.cy || this.height * 0.46;
      const pal = ca.palette;
      for (const it of ca.items) {
        it.orbitAng += it.speed * dt;
        it.rot += it.vrot * dt;
        const px = cx + Math.cos(it.orbitAng) * it.orbitRadX;
        const py = cy + Math.sin(it.orbitAng) * it.orbitRadY + Math.sin(this._t * 2.1 + it.bobPhase) * 9;
        const pulse = 0.48 + 0.52 * Math.sin(this._t * 3.0 + it.pulsePhase);
        const col = pal[it.colorIdx % pal.length];

        if (ca.mode === 'pixel_cubes') {
          // Crisp solid-faceted floating 3D pixel cube using source-over so each card's distinct hue stays rich & vivid!
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.translate(px, py);
          ctx.rotate(it.rot);
          ctx.globalAlpha = 0.62 + 0.36 * pulse;
          const s = it.size * 1.12;
          ctx.fillStyle = col;
          ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
          // Top specular facet + bottom shadow edge for crisp physical voxel block depth
          ctx.fillStyle = 'rgba(255,255,255,0.38)';
          ctx.fillRect(-s * 0.5, -s * 0.5, s, s * 0.28);
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(-s * 0.5, s * 0.24, s, s * 0.26);
          ctx.strokeStyle = 'rgba(255,255,255,0.52)';
          ctx.lineWidth = 1;
          ctx.strokeRect(-s * 0.5, -s * 0.5, s, s);
          ctx.restore();
        } else {
          // Marvel Snap Kirby Crackle: dense dark-core radiant energy orb + luminous rim halo!
          ctx.save();
          const r = it.size * (0.72 + 0.42 * pulse);
          const g = ctx.createRadialGradient(px, py, r * 0.15, px, py, r * 1.45);
          g.addColorStop(0, hexToRgba('#ffffff', 0.9 * pulse));
          g.addColorStop(0.45, hexToRgba(col, 0.72 * pulse));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r * 1.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 4. Subtle impact screen flash (on tear pop & 5-star gold flip!)
    if (this.screenFlash.alpha > 0.004) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - dt * 1.45);
      const cx = this.width * 0.5;
      const cy = this.height * 0.48;
      const r = Math.max(this.width, this.height) * 0.72;
      const fl = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      fl.addColorStop(0, hexToRgba('#ffffff', this.screenFlash.alpha * 0.95));
      fl.addColorStop(0.38, hexToRgba(this.screenFlash.color, this.screenFlash.alpha * 0.52));
      fl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fl;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  _tick(now) {
    this._raf = requestAnimationFrame(this._tick);
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this._t += dt;
    this._renderBackground(dt);
    this._renderForeground(dt);
  }
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function hexToRgba(hex, alpha) {
  if (!hex || !hex.startsWith('#') || hex.length !== 7) return `rgba(255,212,102,${alpha.toFixed(3)})`;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}
