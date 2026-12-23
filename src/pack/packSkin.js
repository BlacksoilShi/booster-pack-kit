/**
 * Commercial 5-Channel PBR Booster Pack Skin Synthesizer:
 *  - Generates synchronized Albedo (1024x1536), Tangent-Space Normal (512x768,
 *    with procedural anisotropic aluminum foil crinkles + vertical crimp ridges +
 *    hero sculpted relief), Spot Roughness, Spot Metalness, Selective HDR Emissive,
 *    AND a dedicated Back Wrapper texture (with physical Fin Seal lighting & specs).
 *  - Flagship A (`yugioh`): Full-vivid masked hero monster cutout bursting across
 *    obsidian-sapphire temple pillars, 24K brushed-gold Millennium Eye crest & trim,
 *    crackling cyan-gold HDR emissive energy.
 *  - Flagship B (`pixel`): Award-winning Midnight Pack homage — pixel-accurate neon
 *    violet/cyan silhouette contour extracted straight from the hero's real G-Buffer
 *    `mask.png`, blazing electric-lime pixel lightning chest core, diagonal cobalt
 *    light beams, tilted chrome `MIDNIGHT PACK` typography & skewed `5 CARDS` badge!
 *  - All other series automatically inherit full-vivid hero cutout + PBR crinkle foil.
 */

import * as THREE from 'three';

const TEETH_COUNT = 44;
const SEAM_V = 0.858;

function hexToRgba(hex, alpha) {
  if (!hex || hex[0] !== '#' || hex.length !== 7) return `rgba(255,220,120,${alpha})`;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Deterministic 2D smooth value noise for authentic aluminum foil crinkles */
function hash2(ix, iy) {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmCrinkle(x, y) {
  let v = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    // Sharp ridge-folded noise mimics real metallic foil pinch folds!
    const n = valueNoise(x * freq, y * freq);
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    v += ridge * ridge * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return v;
}

/**
 * Bake reusable base anisotropic aluminum foil crinkle + heat-seal crimp heightfield (512x768)
 * once at startup, then convert heightfield + emboss overlay to a true Tangent-Space Normal Map!
 */
let _baseFoilHeight = null;
function getBaseFoilHeight(w = 512, h = 768) {
  if (_baseFoilHeight && _baseFoilHeight.w === w && _baseFoilHeight.h === h) {
    return _baseFoilHeight.data;
  }
  const data = new Float32Array(w * h);
  const topCrimpEnd = Math.round(h * 0.092);
  const botCrimpStart = Math.round(h * 0.908);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    // Crinkles concentrate along left/right tension edges & top/bottom corners where pillow pinches!
    const vEdge = Math.pow(Math.abs(v - 0.5) * 2.0, 1.5);
    const inCrimp = y < topCrimpEnd || y > botCrimpStart;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const uEdge = Math.pow(Math.abs(u - 0.5) * 2.0, 1.4);
      const pinch = Math.min(1.0, uEdge * 0.72 + vEdge * 0.58 + uEdge * vEdge * 0.9);

      if (inCrimp) {
        // Crisp parallel metallic heat-seal vertical crimp ridges
        const crimpWave = 0.5 + 0.5 * Math.cos(u * TEETH_COUNT * Math.PI * 2);
        const microH = Math.sin(v * 210) * 0.08;
        data[y * w + x] = 0.35 + crimpWave * 0.58 + microH;
      } else {
        // Anisotropic diagonal pinch folds radiating from corners & side seams
        const diag1 = fbmCrinkle(u * 6.5 + v * 2.8, v * 11.5 - u * 3.2);
        const diag2 = fbmCrinkle(u * 13.0 - v * 5.0 + 7.1, v * 7.5 + u * 4.5 + 3.4);
        const sidePinch = Math.sin((v * 24 + (u < 0.5 ? u : 1 - u) * 18) * Math.PI) * 0.5 + 0.5;
        const foilH = (diag1 * 0.62 + diag2 * 0.38) * (0.14 + 0.86 * pinch)
          + sidePinch * Math.pow(uEdge, 3.0) * 0.22;
        data[y * w + x] = 0.42 + foilH * 0.36;
      }
    }
  }
  _baseFoilHeight = { w, h, data };
  return data;
}

/** Convert height Canvas/Float32Array + optional hero normal overlay into tangent-space RGB normal Canvas */
function bakeTangentNormal(outCanvas, baseHeight, embossCanvas, heroNormalImg, heroRect, strength = 2.4) {
  const w = outCanvas.width;
  const h = outCanvas.height;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });

  const eCtx = embossCanvas.getContext('2d', { willReadFrequently: true });
  const embossData = eCtx.getImageData(0, 0, w, h).data;

  // Optional hero normal map blended cleanly in the central art zone
  let heroNData = null;
  if (heroNormalImg && heroNormalImg.naturalWidth > 0 && heroRect) {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tCtx = tmp.getContext('2d', { willReadFrequently: true });
    tCtx.fillStyle = 'rgb(128,128,255)';
    tCtx.fillRect(0, 0, w, h);
    tCtx.drawImage(heroNormalImg, heroRect.x, heroRect.y, heroRect.w, heroRect.h);
    heroNData = tCtx.getImageData(0, 0, w, h).data;
  }

  const combined = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const eh = (embossData[i * 4] / 255 - 0.5) * 0.95;
    combined[i] = baseHeight[i] + eh;
  }

  const imgOut = ctx.createImageData(w, h);
  const out = imgOut.data;
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < w - 1 ? x + 1 : w - 1;
      const dx = (combined[y * w + xp] - combined[y * w + xm]) * strength;
      const dy = (combined[yp * w + x] - combined[ym * w + x]) * strength;

      let nx = -dx;
      let ny = dy;
      let nz = 1.0;

      // Blend sculpted hero normal subtly into the central foil relief
      if (heroNData) {
        const p = (y * w + x) * 4;
        const eAlpha = embossData[p + 3] / 255;
        if (eAlpha > 0.05) {
          const hnx = (heroNData[p] / 255) * 2 - 1;
          const hny = (heroNData[p + 1] / 255) * 2 - 1;
          nx += hnx * 0.42 * eAlpha;
          ny += hny * 0.42 * eAlpha;
        }
      }

      const len = Math.hypot(nx, ny, nz) || 1;
      const p = (y * w + x) * 4;
      out[p] = Math.max(0, Math.min(255, Math.round(((nx / len) * 0.5 + 0.5) * 255)));
      out[p + 1] = Math.max(0, Math.min(255, Math.round(((ny / len) * 0.5 + 0.5) * 255)));
      out[p + 2] = Math.max(0, Math.min(255, Math.round(((nz / len) * 0.5 + 0.5) * 255)));
      out[p + 3] = 255;
    }
  }
  ctx.putImageData(imgOut, 0, 0);
}

/**
 * Extract crisp pixel-accurate silhouette body + Sobel neon outline from a real G-Buffer mask.png!
 */
function buildNeonSilhouetteCanvas(maskImg, targetW, targetH, rimHex = '#8a5cff', rimHex2 = '#4cecff') {
  const c = document.createElement('canvas');
  c.width = targetW;
  c.height = targetH;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(maskImg, 0, 0, targetW, targetH);
  const src = ctx.getImageData(0, 0, targetW, targetH).data;

  // Build crisp luminance mask
  const m = new Float32Array(targetW * targetH);
  for (let i = 0; i < targetW * targetH; i++) {
    m[i] = src[i * 4] / 255;
  }

  // Output 1: dark silhouette interior + glowing neon contour edge
  const outImg = ctx.createImageData(targetW, targetH);
  const out = outImg.data;

  // Output 2: pure emissive neon edge mask for HDR Bloom!
  const emCanvas = document.createElement('canvas');
  emCanvas.width = targetW;
  emCanvas.height = targetH;
  const emCtx = emCanvas.getContext('2d');
  const emImg = emCtx.createImageData(targetW, targetH);
  const em = emImg.data;

  const parseRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const c1 = parseRgb(rimHex);
  const c2 = parseRgb(rimHex2);

  for (let y = 3; y < targetH - 3; y++) {
    const tGrad = y / targetH;
    const rr = c1[0] + (c2[0] - c1[0]) * tGrad;
    const rg = c1[1] + (c2[1] - c1[1]) * tGrad;
    const rb = c1[2] + (c2[2] - c1[2]) * tGrad;

    for (let x = 3; x < targetW - 3; x++) {
      const idx = y * targetW + x;
      const cur = m[idx];

      // Morphological ring thickness (radius 3px -> ultra crisp visible neon silhouette!)
      let minN = 1.0;
      let maxN = 0.0;
      for (let oy = -3; oy <= 3; oy += 2) {
        const row = (y + oy) * targetW;
        for (let ox = -3; ox <= 3; ox += 2) {
          const val = m[row + x + ox];
          if (val < minN) minN = val;
          if (val > maxN) maxN = val;
        }
      }
      const edge = Math.max(0, Math.min(1, (maxN - minN) * 1.45));
      const p = idx * 4;

      if (edge > 0.14) {
        const glow = Math.min(1, edge * 1.3);
        const coreWhite = Math.max(0, (edge - 0.55) / 0.45);
        out[p] = Math.min(255, Math.round(rr * (1 - coreWhite * 0.55) + 255 * coreWhite * 0.55));
        out[p + 1] = Math.min(255, Math.round(rg * (1 - coreWhite * 0.55) + 255 * coreWhite * 0.55));
        out[p + 2] = Math.min(255, Math.round(rb * (1 - coreWhite * 0.55) + 255 * coreWhite * 0.55));
        out[p + 3] = Math.round(glow * 255);

        em[p] = out[p];
        em[p + 1] = out[p + 1];
        em[p + 2] = out[p + 2];
        em[p + 3] = Math.round(glow * 245);
      } else if (cur > 0.45) {
        // Ultra-sleek abyssal midnight silhouette fill (makes the neon edge & chest bolt pop insanely!)
        out[p] = 8;
        out[p + 1] = 10;
        out[p + 2] = 28;
        out[p + 3] = Math.round(Math.min(1, (cur - 0.42) * 3.5) * 244);
      }
    }
  }
  ctx.putImageData(outImg, 0, 0);
  emCtx.putImageData(emImg, 0, 0);
  return { silCanvas: c, emCanvas };
}

/** Composite full-vivid hero cutout masked cleanly by its real G-Buffer mask.png */
function buildMaskedHeroCutout(albedoImg, maskImg, targetW, targetH) {
  const c = document.createElement('canvas');
  c.width = targetW;
  c.height = targetH;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(albedoImg, 0, 0, targetW, targetH);

  if (maskImg && maskImg.naturalWidth > 0) {
    const aImg = ctx.getImageData(0, 0, targetW, targetH);
    const mCanvas = document.createElement('canvas');
    mCanvas.width = targetW;
    mCanvas.height = targetH;
    const mCtx = mCanvas.getContext('2d', { willReadFrequently: true });
    mCtx.drawImage(maskImg, 0, 0, targetW, targetH);
    const mData = mCtx.getImageData(0, 0, targetW, targetH).data;

    for (let i = 0; i < targetW * targetH; i++) {
      const p = i * 4;
      const mv = mData[p] / 255;
      // Preserve crisp foreground subject + subtle dramatic halo blend near edges
      const alpha = Math.max(0, Math.min(1, (mv - 0.14) / 0.34));
      aImg.data[p + 3] = Math.round(alpha * 255);
    }
    ctx.putImageData(aImg, 0, 0);
  }
  return c;
}

export class PackSkinSynthesizer {
  constructor() {
    this.albedoCanvas = document.createElement('canvas');
    this.albedoCanvas.width = 1024;
    this.albedoCanvas.height = 1536;
    this.albedoCtx = this.albedoCanvas.getContext('2d');

    this.normalCanvas = document.createElement('canvas');
    this.normalCanvas.width = 512;
    this.normalCanvas.height = 768;

    this.embossCanvas = document.createElement('canvas');
    this.embossCanvas.width = 512;
    this.embossCanvas.height = 768;
    this.embossCtx = this.embossCanvas.getContext('2d');

    this.roughCanvas = document.createElement('canvas');
    this.roughCanvas.width = 512;
    this.roughCanvas.height = 768;
    this.roughCtx = this.roughCanvas.getContext('2d');

    this.metalCanvas = document.createElement('canvas');
    this.metalCanvas.width = 512;
    this.metalCanvas.height = 768;
    this.metalCtx = this.metalCanvas.getContext('2d');

    this.emissiveCanvas = document.createElement('canvas');
    this.emissiveCanvas.width = 512;
    this.emissiveCanvas.height = 768;
    this.emissiveCtx = this.emissiveCanvas.getContext('2d');

    this.backCanvas = document.createElement('canvas');
    this.backCanvas.width = 512;
    this.backCanvas.height = 768;
    this.backCtx = this.backCanvas.getContext('2d');

    this.backNormalCanvas = document.createElement('canvas');
    this.backNormalCanvas.width = 512;
    this.backNormalCanvas.height = 768;

    // Three.js Textures
    this.albedoTex = new THREE.CanvasTexture(this.albedoCanvas);
    this.albedoTex.colorSpace = THREE.SRGBColorSpace;
    this.albedoTex.anisotropy = 8;

    this.normalTex = new THREE.CanvasTexture(this.normalCanvas);
    this.normalTex.anisotropy = 4;

    this.backNormalTex = new THREE.CanvasTexture(this.backNormalCanvas);
    this.backNormalTex.anisotropy = 4;

    this.roughTex = new THREE.CanvasTexture(this.roughCanvas);
    this.roughTex.anisotropy = 4;

    this.metalTex = new THREE.CanvasTexture(this.metalCanvas);
    this.metalTex.anisotropy = 4;

    this.emissiveTex = new THREE.CanvasTexture(this.emissiveCanvas);
    this.emissiveTex.colorSpace = THREE.SRGBColorSpace;
    this.emissiveTex.anisotropy = 4;

    this.backTex = new THREE.CanvasTexture(this.backCanvas);
    this.backTex.colorSpace = THREE.SRGBColorSpace;
    this.backTex.anisotropy = 4;

    this._baseHeight = getBaseFoilHeight(512, 768);
    // Bake pure aluminum foil crinkle normal for the pack back once (zero front hero bleed-through!)
    const flatEmboss = document.createElement('canvas');
    flatEmboss.width = 512;
    flatEmboss.height = 768;
    const feCtx = flatEmboss.getContext('2d');
    feCtx.fillStyle = '#808080';
    feCtx.fillRect(0, 0, 512, 768);
    bakeTangentNormal(this.backNormalCanvas, this._baseHeight, flatEmboss, null, null, 2.5);
    this.backNormalTex.needsUpdate = true;

    this._imgCache = new Map();
    this._cutoutCache = new Map();
    this._silCache = new Map();
  }

  _loadImg(src, onReady) {
    if (!src) return null;
    if (this._imgCache.has(src)) {
      const entry = this._imgCache.get(src);
      return entry.loaded ? entry.img : null;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const entry = { img, loaded: false };
    this._imgCache.set(src, entry);
    img.onload = () => {
      entry.loaded = true;
      onReady?.();
    };
    img.src = src;
    return null;
  }

  /**
   * Render all 5 PBR channels + Back Wrapper for the given theme & live tear glow state.
   */
  render(theme, wishColor = '#ffd466', glow = 0, { fullRebuild = true, onAssetLoaded = null } = {}) {
    const heroAlbedo = this._loadImg(theme.heroArtSrc, onAssetLoaded);
    const heroMask = this._loadImg(theme.heroMaskSrc, onAssetLoaded);
    const heroNormal = this._loadImg(theme.heroNormalSrc, onAssetLoaded);

    if (theme.style === 'pixel') {
      this._renderPixelPack(theme, wishColor, glow, heroMask, fullRebuild);
    } else if (theme.style === 'yugioh') {
      this._renderYugiohPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild);
    } else if (theme.style === 'slash') {
      this._renderSlashPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild);
    } else if (theme.style === 'seal') {
      this._renderSealPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild);
    } else if (theme.style === 'vortex') {
      this._renderVortexPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild);
    } else {
      this._renderCollectorPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild);
    }

    if (fullRebuild) {
      this._renderBackWrapper(theme);
      this.normalTex.needsUpdate = true;
      this.roughTex.needsUpdate = true;
      this.metalTex.needsUpdate = true;
      this.backTex.needsUpdate = true;
    }
    this.albedoTex.needsUpdate = true;
    this.emissiveTex.needsUpdate = true;
  }

  _drawCommonCrimpsAndSheen(ctx, w, h, goldColor, topDark = 'rgba(0,0,0,0.34)') {
    const crimpH = Math.round(h * 0.088);
    // Cylindrical vertical foil sheen
    const sheen = ctx.createLinearGradient(0, 0, w, 0);
    sheen.addColorStop(0, 'rgba(0,0,0,0.38)');
    sheen.addColorStop(0.11, 'rgba(255,255,255,0.18)');
    sheen.addColorStop(0.26, 'rgba(255,255,255,0.01)');
    sheen.addColorStop(0.50, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.84, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    // Metallic vertical crimp teeth along top & bottom seals
    for (let i = 0; i < TEETH_COUNT; i++) {
      const x = (i / TEETH_COUNT) * w;
      const cw = w / TEETH_COUNT;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(x, 0, cw * 0.44, crimpH);
      ctx.fillRect(x, h - crimpH, cw * 0.44, crimpH);
      ctx.fillStyle = topDark;
      ctx.fillRect(x + cw * 0.44, 0, cw * 0.56, crimpH);
      ctx.fillRect(x + cw * 0.44, h - crimpH, cw * 0.56, crimpH);
    }

    // Crisp horizontal heat-seal separator hairline
    ctx.fillStyle = goldColor;
    ctx.fillRect(0, crimpH, w, 4);
    ctx.fillRect(0, h - crimpH - 4, w, 4);
    return crimpH;
  }

  _drawTearNotchAndPerf(ctx, w, h, accentColor) {
    const seamPxY = Math.round((1 - SEAM_V) * h);
    ctx.save();
    ctx.strokeStyle = hexToRgba(accentColor, 0.48);
    ctx.lineWidth = 2.2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(46, seamPxY);
    ctx.lineTo(w - 46, seamPxY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Left & right physical tear V-notches
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(0, seamPxY - 15);
    ctx.lineTo(28, seamPxY);
    ctx.lineTo(0, seamPxY + 15);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, seamPxY - 13);
    ctx.lineTo(w - 22, seamPxY);
    ctx.lineTo(w, seamPxY + 13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ==================== FLAGSHIP B: PIXEL NEON · MIDNIGHT PACK ==================== */
  _renderPixelPack(theme, wishColor, glow, heroMask, fullRebuild) {
    const ctx = this.albedoCtx;
    const w = this.albedoCanvas.width;
    const h = this.albedoCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.47;

    // 1. Abyssal cobalt-indigo foil gradient
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, h * 0.72);
    bg.addColorStop(0, theme.c2 || '#1c2b78');
    bg.addColorStop(0.54, theme.c1 || '#0b1442');
    bg.addColorStop(1, theme.c3 || '#05081a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle isometric pixel grid etched into the metallic indigo substrate
    ctx.save();
    ctx.strokeStyle = 'rgba(116, 178, 255, 0.09)';
    ctx.lineWidth = 1.4;
    const step = 44;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 140);
      ctx.lineTo(x, h - 140);
      ctx.stroke();
    }
    for (let y = 140; y < h - 140; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    // Diagonal electric-cobalt & violet volumetric light beams (signature Midnight Pack look!)
    ctx.save();
    const beam1 = ctx.createLinearGradient(w * 0.1, h * 0.75, w * 0.95, h * 0.25);
    beam1.addColorStop(0, 'rgba(64, 142, 255, 0.0)');
    beam1.addColorStop(0.38, 'rgba(98, 178, 255, 0.26)');
    beam1.addColorStop(0.5, 'rgba(164, 118, 255, 0.36)');
    beam1.addColorStop(0.65, 'rgba(72, 224, 255, 0.16)');
    beam1.addColorStop(1, 'rgba(64, 142, 255, 0.0)');
    ctx.fillStyle = beam1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.18);
    ctx.lineTo(w, h * 0.42);
    ctx.lineTo(0, h * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Center neon aura behind silhouette
    const aura = ctx.createRadialGradient(cx, cy, 40, cx, cy, 380 + glow * 130);
    aura.addColorStop(0, hexToRgba(glow > 0.1 ? wishColor : '#7a5cff', 0.46 + glow * 0.45));
    aura.addColorStop(0.52, 'rgba(46, 110, 255, 0.26)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // 2. Hero Neon-Outlined Silhouette extracted live from real G-Buffer mask.png!
    let silData = null;
    const silKey = `${theme.heroMaskSrc}_${theme.accent}_${theme.gold}`;
    if (heroMask && heroMask.naturalWidth > 0) {
      if (!this._silCache.has(silKey)) {
        this._silCache.set(
          silKey,
          buildNeonSilhouetteCanvas(heroMask, 512, 768, theme.accent || '#8c5cff', '#4cf0ff')
        );
      }
      silData = this._silCache.get(silKey);
    }

    const silRect = { x: 148, y: 158, w: 728, h: 960 };
    if (silData) {
      ctx.save();
      ctx.shadowColor = '#7e5cff';
      ctx.shadowBlur = 32;
      ctx.drawImage(silData.silCanvas, silRect.x, silRect.y, silRect.w, silRect.h);
      ctx.restore();
    } else {
      // Crisp geometric electric-fox placeholder before mask loads
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#080b20';
      ctx.strokeStyle = '#8b64ff';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, 20, 210, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Blazing Electric-Lime/Gold Pixel Lightning Chest Core (iconic focal anchor!)
    const drawBolt = (c2d, bx, by, sc, fill) => {
      c2d.save();
      c2d.translate(bx, by);
      c2d.scale(sc, sc);
      c2d.fillStyle = fill;
      c2d.beginPath();
      c2d.moveTo(14, -56);
      c2d.lineTo(-34, 8);
      c2d.lineTo(-2, 8);
      c2d.lineTo(-18, 58);
      c2d.lineTo(36, -8);
      c2d.lineTo(4, -8);
      c2d.closePath();
      c2d.fill();
      c2d.restore();
    };
    ctx.save();
    ctx.shadowColor = '#d8ff48';
    ctx.shadowBlur = 34;
    drawBolt(ctx, cx - 12, cy + 78, 1.38, '#e8ff5c');
    drawBolt(ctx, cx - 12, cy + 78, 0.84, '#ffffff');
    ctx.restore();

    // Floating crisp pixel voxel accent squares scattered in upper/mid space
    const voxelAccents = [
      [190, 310, 22, '#5ceeff'], [835, 340, 26, '#b078ff'], [158, 760, 18, '#e8ff5c'],
      [860, 680, 24, '#5ceeff'], [240, 960, 16, '#c484ff'], [790, 910, 20, '#ffd85c'],
      [310, 270, 14, '#ffffff'], [720, 260, 16, '#7ce8ff'],
    ];
    for (const [vx, vy, vs, vc] of voxelAccents) {
      ctx.fillStyle = vc;
      ctx.fillRect(vx, vy, vs, vs);
    }

    // 4. Top-Right Angled Wireframe Badge ("5 CARDS" — signature XP+ graphic touch!)
    ctx.save();
    ctx.translate(w - 178, 286);
    ctx.rotate(0.11);
    ctx.strokeStyle = 'rgba(176, 212, 255, 0.85)';
    ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(8, 14, 42, 0.72)';
    ctx.fillRect(-74, -44, 148, 88);
    ctx.strokeRect(-74, -44, 148, 88);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 44px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText('5', 0, 6);
    ctx.fillStyle = '#92d8ff';
    ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText('3D CARDS', 0, 32);
    ctx.restore();

    // 5. Clean Midnight Scrim + Bold Tilted Chrome-White Packaging Typography ("MIDNIGHT PACK")
    const titleScrim = ctx.createLinearGradient(0, h - 540, 0, h - 140);
    titleScrim.addColorStop(0, 'rgba(5, 8, 26, 0)');
    titleScrim.addColorStop(0.45, 'rgba(6, 10, 32, 0.86)');
    titleScrim.addColorStop(1, 'rgba(5, 8, 24, 0.96)');
    ctx.fillStyle = titleScrim;
    ctx.fillRect(0, h - 540, w, 400);

    ctx.save();
    ctx.translate(cx, h - 332);
    ctx.rotate(-0.075);
    ctx.textAlign = 'center';
    // Chromatic cyan-violet offset shadow
    ctx.fillStyle = 'rgba(72, 232, 255, 0.65)';
    ctx.font = 'italic 900 118px -apple-system, BlinkMacSystemFont, "Inter", "Arial Black", sans-serif';
    ctx.fillText(theme.packWord1 || 'MIDNIGHT', -5, -18);
    ctx.fillStyle = 'rgba(182, 92, 255, 0.65)';
    ctx.fillText(theme.packWord1 || 'MIDNIGHT', 5, -12);

    const titleGrad = ctx.createLinearGradient(0, -110, 0, 120);
    titleGrad.addColorStop(0, '#ffffff');
    titleGrad.addColorStop(0.55, '#e8f4ff');
    titleGrad.addColorStop(1, '#98c4ff');
    ctx.fillStyle = titleGrad;
    ctx.shadowColor = 'rgba(54, 140, 255, 0.72)';
    ctx.shadowBlur = 24;
    ctx.fillText(theme.packWord1 || 'MIDNIGHT', 0, -15);
    ctx.font = 'italic 900 94px -apple-system, BlinkMacSystemFont, "Inter", "Arial Black", sans-serif';
    ctx.fillText(theme.packWord2 || 'PACK', 0, 82);
    ctx.restore();

    // Bottom clean collector micro-line
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(188, 224, 255, 0.78)';
    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(theme.subTitle || 'VOXEL REBUILD · 3D G-BUFFER SERIES', cx, h - 180);
    ctx.restore();

    // 6. Metallic Crimp Seals + Seam Perforation
    this._drawCommonCrimpsAndSheen(ctx, w, h, '#78c8ff');
    this._drawTearNotchAndPerf(ctx, w, h, '#6cecff');

    // 7. Selective HDR Emissive Map (drives true UnrealBloomPass glow on silhouette rim, bolt, title & seam!)
    const em = this.emissiveCtx;
    const ew = this.emissiveCanvas.width;
    const eh = this.emissiveCanvas.height;
    em.fillStyle = '#000000';
    em.fillRect(0, 0, ew, eh);
    if (silData) {
      em.drawImage(silData.emCanvas, silRect.x * 0.5, silRect.y * 0.5, silRect.w * 0.5, silRect.h * 0.5);
    }
    drawBolt(em, (cx - 12) * 0.5, (cy + 78) * 0.5, 0.76, '#f2ff6e');
    for (const [vx, vy, vs, vc] of voxelAccents) {
      em.fillStyle = vc;
      em.fillRect(vx * 0.5, vy * 0.5, vs * 0.5, vs * 0.5);
    }
    // Seam charge-up glow during tearing!
    if (glow > 0.02) {
      const seamY = Math.round((1 - SEAM_V) * eh);
      const sg = em.createLinearGradient(0, seamY - 36, 0, seamY + 46);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, hexToRgba(wishColor, Math.min(1, glow * 1.15)));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      em.fillStyle = sg;
      em.fillRect(0, seamY - 36, ew, 82);
    }

    if (!fullRebuild) return;

    // 8. Spot Roughness & Metalness Maps (matte midnight body vs gleaming metallic crimps, logo & beams!)
    const rCtx = this.roughCtx;
    const mCtx = this.metalCtx;
    rCtx.fillStyle = 'rgb(112,112,112)'; // ~0.44 satin metallic foil base
    rCtx.fillRect(0, 0, ew, eh);
    mCtx.fillStyle = 'rgb(156,156,156)'; // ~0.61 aluminum foil base
    mCtx.fillRect(0, 0, ew, eh);

    // Mirror-bright metallic crimp seals
    const crimpH = Math.round(eh * 0.088);
    rCtx.fillStyle = 'rgb(42,42,42)';
    rCtx.fillRect(0, 0, ew, crimpH);
    rCtx.fillRect(0, eh - crimpH, ew, crimpH);
    mCtx.fillStyle = 'rgb(235,235,235)';
    mCtx.fillRect(0, 0, ew, crimpH);
    mCtx.fillRect(0, eh - crimpH, ew, crimpH);

    // Velvet-matte silhouette interior so neon rim contrasts strongly!
    if (silData) {
      rCtx.save();
      rCtx.globalAlpha = 0.72;
      rCtx.drawImage(silData.silCanvas, silRect.x * 0.5, silRect.y * 0.5, silRect.w * 0.5, silRect.h * 0.5);
      rCtx.restore();
    }

    // 9. Emboss height overlay + Tangent-Space Crinkle Normal Map!
    const eb = this.embossCtx;
    eb.fillStyle = '#808080';
    eb.fillRect(0, 0, ew, eh);
    if (silData) {
      eb.drawImage(silData.emCanvas, silRect.x * 0.5, silRect.y * 0.5, silRect.w * 0.5, silRect.h * 0.5);
    }
    drawBolt(eb, (cx - 12) * 0.5, (cy + 78) * 0.5, 0.78, '#ffffff');
    bakeTangentNormal(this.normalCanvas, this._baseHeight, this.embossCanvas, null, null, 2.8);
  }

  /* ==================== FLAGSHIP A: YU-GI-OH! COMMERCIAL COLLECTOR PACK ==================== */
  _renderYugiohPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild) {
    const ctx = this.albedoCtx;
    const w = this.albedoCanvas.width;
    const h = this.albedoCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const gold = theme.gold || '#f7d276';
    const accent = theme.accent || '#62d4ff';

    // 1. Deep obsidian-sapphire metallic substrate
    const bg = ctx.createRadialGradient(cx, cy - 40, 30, cx, cy, h * 0.74);
    bg.addColorStop(0, theme.c2 || '#213a78');
    bg.addColorStop(0.52, theme.c1 || '#0d1532');
    bg.addColorStop(1, theme.c3 || '#060712');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle carved Egyptian stone chevron pattern & dynamic diagonal foil slash
    ctx.save();
    const slash = ctx.createLinearGradient(0, h * 0.2, w, h * 0.8);
    slash.addColorStop(0, 'rgba(0,0,0,0)');
    slash.addColorStop(0.45, hexToRgba(accent, 0.14));
    slash.addColorStop(0.52, hexToRgba(gold, 0.24));
    slash.addColorStop(0.62, 'rgba(0,0,0,0)');
    ctx.fillStyle = slash;
    ctx.fillRect(0, 140, w, h - 280);
    ctx.restore();

    // 2. FULL-VIVID MASKED HERO MONSTER (Blue-Eyes / Slifer / Dark Magician bursting in full glory!)
    const heroRectFull = { x: 46, y: 224, w: w - 92, h: Math.round((w - 92) * 1.38) };
    if (heroAlbedo && heroAlbedo.naturalWidth > 0) {
      const cutKey = `cut_${theme.heroArtSrc}`;
      if (!this._cutoutCache.has(cutKey) && heroMask && heroMask.naturalWidth > 0) {
        this._cutoutCache.set(cutKey, buildMaskedHeroCutout(heroAlbedo, heroMask, 720, 1080));
      }
      const cutout = this._cutoutCache.get(cutKey) || heroAlbedo;

      // Energy aura directly behind the monster silhouette
      const heroGlow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 430 + glow * 140);
      heroGlow.addColorStop(0, hexToRgba(glow > 0.08 ? wishColor : accent, 0.56 + glow * 0.4));
      heroGlow.addColorStop(0.48, hexToRgba(gold, 0.26));
      heroGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = heroGlow;
      ctx.fillRect(0, 150, w, h - 300);

      ctx.save();
      ctx.beginPath();
      ctx.rect(42, 224, w - 84, h - 410);
      ctx.clip();
      ctx.shadowColor = hexToRgba(accent, 0.55);
      ctx.shadowBlur = 28;
      ctx.drawImage(cutout, heroRectFull.x, heroRectFull.y, heroRectFull.w, heroRectFull.h);
      ctx.restore();

      // Dramatic lower dark vignette so bottom gold title reads with razor-sharp commercial contrast
      const footFade = ctx.createLinearGradient(0, h - 480, 0, h - 135);
      footFade.addColorStop(0, 'rgba(6, 7, 18, 0)');
      footFade.addColorStop(0.52, 'rgba(6, 7, 18, 0.78)');
      footFade.addColorStop(1, 'rgba(6, 7, 18, 0.96)');
      ctx.fillStyle = footFade;
      ctx.fillRect(0, h - 480, w, 345);
    }

    // 3. 24K Brushed Gold Metallic Gradient & Carved Egyptian Bevel Frame
    const goldGrad = ctx.createLinearGradient(0, 160, w, h - 160);
    goldGrad.addColorStop(0, '#fff5cc');
    goldGrad.addColorStop(0.28, gold);
    goldGrad.addColorStop(0.56, '#b07b22');
    goldGrad.addColorStop(0.82, '#ffe9a4');
    goldGrad.addColorStop(1, '#c89234');

    const padX = 42;
    const topY = 224;
    const botY = h - 172;
    ctx.save();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 6;
    ctx.strokeRect(padX, topY, w - padX * 2, botY - topY);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 232, 166, 0.56)';
    ctx.strokeRect(padX + 14, topY + 14, w - (padX + 14) * 2, botY - topY - 28);

    // Top collector metallic header banner ("YU-GI-OH! · DUEL MONSTERS")
    const headGrad = ctx.createLinearGradient(0, topY, 0, topY + 106);
    headGrad.addColorStop(0, 'rgba(8, 10, 24, 0.94)');
    headGrad.addColorStop(1, 'rgba(8, 10, 24, 0.42)');
    ctx.fillStyle = headGrad;
    ctx.fillRect(padX + 3, topY + 3, w - padX * 2 - 6, 102);

    ctx.fillStyle = goldGrad;
    ctx.textAlign = 'center';
    ctx.font = '900 36px Georgia, "Times New Roman", serif';
    ctx.fillText(theme.enTop || 'YU-GI-OH! · DUEL MONSTERS', cx, topY + 62);

    // Compact metallic "5 CARDS" corner seal
    ctx.fillStyle = 'rgba(10, 12, 28, 0.88)';
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 3;
    ctx.fillRect(w - 190, topY + 114, 124, 58);
    ctx.strokeRect(w - 190, topY + 114, 124, 58);
    ctx.fillStyle = '#fff5cc';
    ctx.font = '900 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('5 CARDS', w - 128, topY + 150);

    // Iconic Floating 24K Millennium Pyramid Crest centered cleanly above title band
    const pCx = cx;
    const pCy = h - 418;
    const pScale = 0.62;
    ctx.save();
    ctx.translate(pCx, pCy);
    ctx.scale(pScale, pScale);
    ctx.shadowColor = hexToRgba(gold, 0.72);
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.moveTo(-124, -76);
    ctx.lineTo(124, -76);
    ctx.lineTo(0, 118);
    ctx.closePath();
    const pyrGrad = ctx.createLinearGradient(-110, -76, 110, 118);
    pyrGrad.addColorStop(0, '#fff7d4');
    pyrGrad.addColorStop(0.45, '#f2c154');
    pyrGrad.addColorStop(0.8, '#8c5d12');
    pyrGrad.addColorStop(1, '#ffe496');
    ctx.fillStyle = pyrGrad;
    ctx.fill();
    ctx.strokeStyle = '#fff6d0';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Millennium Eye etched inside pyramid
    ctx.fillStyle = '#120c1a';
    ctx.beginPath();
    ctx.ellipse(0, -14, 48, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3be';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = glow > 0.1 ? wishColor : accent;
    ctx.beginPath();
    ctx.arc(0, -14, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -14, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Bottom Metallic Collector Title Banner
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#fff7d8';
    ctx.font = '900 62px "Songti SC", "STSong", "PingFang SC", Georgia, serif';
    ctx.fillText(theme.cnTitle || '游 戏 王 · 青 眼 传 说', cx, botY - 82);

    ctx.shadowBlur = 0;
    ctx.fillStyle = gold;
    ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(theme.subTitle || 'LEGEND OF BLUE EYES · 25TH FOIL', cx, botY - 34);
    ctx.restore();

    // 5. Metallic Crimp Seals + Seam Perforation
    this._drawCommonCrimpsAndSheen(ctx, w, h, goldGrad);
    this._drawTearNotchAndPerf(ctx, w, h, gold);

    // 6. Selective HDR Emissive Map (Millennium Eye core, accent rim lightning, seam charge!)
    const em = this.emissiveCtx;
    const ew = this.emissiveCanvas.width;
    const eh = this.emissiveCanvas.height;
    em.fillStyle = '#000000';
    em.fillRect(0, 0, ew, eh);

    // Glowing Millennium Eye iris
    const eyeG = em.createRadialGradient(pCx * 0.5, (pCy - 9) * 0.5, 2, pCx * 0.5, (pCy - 9) * 0.5, 42 + glow * 45);
    eyeG.addColorStop(0, '#ffffff');
    eyeG.addColorStop(0.35, hexToRgba(glow > 0.1 ? wishColor : accent, 0.92));
    eyeG.addColorStop(1, 'rgba(0,0,0,0)');
    em.fillStyle = eyeG;
    em.beginPath();
    em.arc(pCx * 0.5, (pCy - 9) * 0.5, 42 + glow * 45, 0, Math.PI * 2);
    em.fill();

    // Subtle glowing gold corner pips
    em.fillStyle = hexToRgba(gold, 0.55 + glow * 0.45);
    em.fillRect(padX * 0.5, topY * 0.5, (w - padX * 2) * 0.5, 3);
    em.fillRect(padX * 0.5, botY * 0.5 - 3, (w - padX * 2) * 0.5, 3);

    if (glow > 0.02) {
      const seamY = Math.round((1 - SEAM_V) * eh);
      const sg = em.createLinearGradient(0, seamY - 36, 0, seamY + 46);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, hexToRgba(wishColor, Math.min(1, glow * 1.15)));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      em.fillStyle = sg;
      em.fillRect(0, seamY - 36, ew, 82);
    }

    if (!fullRebuild) return;

    // 7. Spot Roughness & Metalness Separation (Matte obsidian body vs 24K Gold mirror foil!)
    const rCtx = this.roughCtx;
    const mCtx = this.metalCtx;
    rCtx.fillStyle = 'rgb(138,138,138)'; // ~0.54 luxury velvet matte substrate
    rCtx.fillRect(0, 0, ew, eh);
    mCtx.fillStyle = 'rgb(74,74,74)'; // ~0.29 low-metal matte base
    mCtx.fillRect(0, 0, ew, eh);

    const crimpH = Math.round(eh * 0.088);
    // Mirror-bright 24K gold crimps + outer border + Millennium Pyramid crest!
    rCtx.fillStyle = 'rgb(38,38,38)';
    rCtx.fillRect(0, 0, ew, crimpH);
    rCtx.fillRect(0, eh - crimpH, ew, crimpH);
    rCtx.strokeStyle = 'rgb(34,34,34)';
    rCtx.lineWidth = 6;
    rCtx.strokeRect(padX * 0.5, topY * 0.5, (w - padX * 2) * 0.5, (botY - topY) * 0.5);

    mCtx.fillStyle = 'rgb(238,238,238)';
    mCtx.fillRect(0, 0, ew, crimpH);
    mCtx.fillRect(0, eh - crimpH, ew, crimpH);
    mCtx.strokeStyle = 'rgb(240,240,240)';
    mCtx.lineWidth = 6;
    mCtx.strokeRect(padX * 0.5, topY * 0.5, (w - padX * 2) * 0.5, (botY - topY) * 0.5);

    // Pyramid metallic gold gloss patch
    const fillPyr = (c2d, col) => {
      c2d.save();
      c2d.translate(pCx * 0.5, pCy * 0.5);
      c2d.scale(pScale * 0.5, pScale * 0.5);
      c2d.beginPath();
      c2d.moveTo(-124, -76);
      c2d.lineTo(124, -76);
      c2d.lineTo(0, 118);
      c2d.closePath();
      c2d.fillStyle = col;
      c2d.fill();
      c2d.restore();
    };
    fillPyr(rCtx, 'rgb(32,32,32)');
    fillPyr(mCtx, 'rgb(245,245,245)');

    // 8. Emboss Height + Hero Sculpted Normal + Anisotropic Foil Crinkle Normal Map!
    const eb = this.embossCtx;
    eb.fillStyle = '#808080';
    eb.fillRect(0, 0, ew, eh);
    eb.strokeStyle = '#dcdcdc';
    eb.lineWidth = 5;
    eb.strokeRect(padX * 0.5, topY * 0.5, (w - padX * 2) * 0.5, (botY - topY) * 0.5);
    fillPyr(eb, '#ffffff');
    const heroRectHalf = {
      x: heroRectFull.x * 0.5,
      y: heroRectFull.y * 0.5,
      w: heroRectFull.w * 0.5,
      h: heroRectFull.h * 0.5,
    };
    bakeTangentNormal(this.normalCanvas, this._baseHeight, this.embossCanvas, heroNormal, heroRectHalf, 2.6);
  }

  /* ==================== OTHER COLLECTOR SERIES (GENSHIN / HSR / ARKNIGHTS / ETC.) ==================== */
  _renderCollectorPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild) {
    // Reuse the full-vivid masked hero + gold collector template with series accents & star crest!
    const ctx = this.albedoCtx;
    const w = this.albedoCanvas.width;
    const h = this.albedoCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const gold = theme.gold || '#f4d182';
    const accent = theme.accent || '#58c8ff';

    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, h * 0.72);
    bg.addColorStop(0, theme.c2 || '#1b387c');
    bg.addColorStop(0.55, theme.c1 || '#0e1d4a');
    bg.addColorStop(1, theme.c3 || '#070f28');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Astrolabe circles etched behind hero
    ctx.save();
    ctx.strokeStyle = hexToRgba(gold, 0.20);
    ctx.lineWidth = 2;
    for (const r of [240, 320, 410]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const heroRectFull = { x: 52, y: 224, w: w - 104, h: Math.round((w - 104) * 1.38) };
    if (heroAlbedo && heroAlbedo.naturalWidth > 0) {
      const cutKey = `cut_${theme.heroArtSrc}`;
      if (!this._cutoutCache.has(cutKey) && heroMask && heroMask.naturalWidth > 0) {
        this._cutoutCache.set(cutKey, buildMaskedHeroCutout(heroAlbedo, heroMask, 720, 1080));
      }
      const cutout = this._cutoutCache.get(cutKey) || heroAlbedo;

      const aura = ctx.createRadialGradient(cx, cy, 30, cx, cy, 400 + glow * 130);
      aura.addColorStop(0, hexToRgba(glow > 0.08 ? wishColor : accent, 0.48 + glow * 0.4));
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 150, w, h - 300);

      ctx.save();
      ctx.beginPath();
      ctx.rect(46, 224, w - 92, h - 410);
      ctx.clip();
      ctx.drawImage(cutout, heroRectFull.x, heroRectFull.y, heroRectFull.w, heroRectFull.h);
      ctx.restore();

      const footFade = ctx.createLinearGradient(0, h - 480, 0, h - 135);
      footFade.addColorStop(0, 'rgba(7, 13, 34, 0)');
      footFade.addColorStop(0.54, 'rgba(7, 13, 34, 0.76)');
      footFade.addColorStop(1, 'rgba(7, 13, 34, 0.96)');
      ctx.fillStyle = footFade;
      ctx.fillRect(0, h - 480, w, 345);
    }

    const goldGrad = ctx.createLinearGradient(0, 160, w, h - 160);
    goldGrad.addColorStop(0, '#fff5cc');
    goldGrad.addColorStop(0.35, gold);
    goldGrad.addColorStop(0.7, '#b58732');
    goldGrad.addColorStop(1, '#ffebb0');

    const padX = 46;
    const topY = 224;
    const botY = h - 172;
    ctx.save();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 5;
    ctx.strokeRect(padX, topY, w - padX * 2, botY - topY);
    ctx.fillStyle = goldGrad;
    ctx.textAlign = 'center';
    ctx.font = '800 32px Georgia, "Times New Roman", serif';
    ctx.fillText(theme.enTop || 'COLLECTOR SERIES', cx, topY + 62);

    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fff5d4';
    ctx.font = '800 58px "Songti SC", "STSong", "PingFang SC", Georgia, serif';
    ctx.fillText(theme.cnTitle || '星 门 祈 愿', cx, botY - 82);
    ctx.shadowBlur = 0;
    ctx.fillStyle = gold;
    ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(theme.subTitle || 'COLLECTOR EDITION · 5 CARDS', cx, botY - 34);
    ctx.restore();

    this._drawCommonCrimpsAndSheen(ctx, w, h, goldGrad);
    this._drawTearNotchAndPerf(ctx, w, h, gold);

    const em = this.emissiveCtx;
    const ew = this.emissiveCanvas.width;
    const eh = this.emissiveCanvas.height;
    em.fillStyle = '#000000';
    em.fillRect(0, 0, ew, eh);
    if (glow > 0.02) {
      const seamY = Math.round((1 - SEAM_V) * eh);
      const sg = em.createLinearGradient(0, seamY - 36, 0, seamY + 46);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, hexToRgba(wishColor, Math.min(1, glow * 1.15)));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      em.fillStyle = sg;
      em.fillRect(0, seamY - 36, ew, 82);
    }

    if (!fullRebuild) return;
    const rCtx = this.roughCtx;
    const mCtx = this.metalCtx;
    rCtx.fillStyle = 'rgb(124,124,124)';
    rCtx.fillRect(0, 0, ew, eh);
    mCtx.fillStyle = 'rgb(112,112,112)';
    mCtx.fillRect(0, 0, ew, eh);
    const crimpH = Math.round(eh * 0.088);
    rCtx.fillStyle = 'rgb(40,40,40)';
    rCtx.fillRect(0, 0, ew, crimpH);
    rCtx.fillRect(0, eh - crimpH, ew, crimpH);
    mCtx.fillStyle = 'rgb(232,232,232)';
    mCtx.fillRect(0, 0, ew, crimpH);
    mCtx.fillRect(0, eh - crimpH, ew, crimpH);

    const eb = this.embossCtx;
    eb.fillStyle = '#808080';
    eb.fillRect(0, 0, ew, eh);
    eb.strokeStyle = '#dcdcdc';
    eb.lineWidth = 4;
    eb.strokeRect(padX * 0.5, topY * 0.5, (w - padX * 2) * 0.5, (botY - topY) * 0.5);
    bakeTangentNormal(
      this.normalCanvas,
      this._baseHeight,
      this.embossCanvas,
      heroNormal,
      { x: heroRectFull.x * 0.5, y: heroRectFull.y * 0.5, w: heroRectFull.w * 0.5, h: heroRectFull.h * 0.5 },
      2.4
    );
  }

  /* ==================== ARCHETYPE 3: LACQUER VERMILION KATANA SEAL (`slash`) ==================== */
  _renderSlashPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild) {
    const ctx = this.albedoCtx;
    const w = this.albedoCanvas.width;
    const h = this.albedoCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const gold = theme.gold || '#f4c868';
    const accent = theme.accent || '#ff4834';

    // Deep Japanese Urushi Lacquer substrate with fine horizontal Damascus grain
    const bg = ctx.createRadialGradient(cx, cy - 60, 40, cx, cy, h * 0.72);
    bg.addColorStop(0, theme.c2 || '#4d141c');
    bg.addColorStop(0.54, theme.c1 || '#22090d');
    bg.addColorStop(1, theme.c3 || '#0c0406');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 224, 168, 0.055)';
    ctx.lineWidth = 1.4;
    for (let y = 160; y < h - 160; y += 14) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.quadraticCurveTo(cx, y + Math.sin(y * 0.05) * 14, w - 40, y);
      ctx.stroke();
    }
    ctx.restore();

    // Full-vivid hero monster cutout
    const heroRect = { x: 54, y: 220, w: w - 108, h: Math.round((w - 108) * 1.38) };
    if (heroAlbedo && heroAlbedo.naturalWidth > 0) {
      const cutKey = `cut_${theme.heroArtSrc}`;
      if (!this._cutoutCache.has(cutKey) && heroMask && heroMask.naturalWidth > 0) {
        this._cutoutCache.set(cutKey, buildMaskedHeroCutout(heroAlbedo, heroMask, 720, 1080));
      }
      const cutout = this._cutoutCache.get(cutKey) || heroAlbedo;
      ctx.save();
      ctx.beginPath();
      ctx.rect(48, 220, w - 96, h - 392);
      ctx.clip();
      ctx.drawImage(cutout, heroRect.x, heroRect.y, heroRect.w, heroRect.h);
      ctx.restore();

      const footFade = ctx.createLinearGradient(0, h - 490, 0, h - 135);
      footFade.addColorStop(0, 'rgba(12, 4, 6, 0)');
      footFade.addColorStop(0.56, 'rgba(12, 4, 6, 0.80)');
      footFade.addColorStop(1, 'rgba(10, 3, 5, 0.96)');
      ctx.fillStyle = footFade;
      ctx.fillRect(0, h - 490, w, 355);
    }

    // Diagonal 32° forged blade crease across the pack (telegraphs the Katana Fault-Line Rupture!)
    ctx.save();
    ctx.strokeStyle = hexToRgba(glow > 0.06 ? wishColor : accent, 0.44 + glow * 0.52);
    ctx.lineWidth = 4 + glow * 5;
    ctx.beginPath();
    ctx.moveTo(54, h * 0.62);
    ctx.lineTo(w - 54, h * 0.34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(54, h * 0.62);
    ctx.lineTo(w - 54, h * 0.34);
    ctx.stroke();
    ctx.restore();

    // Vertical Japanese Gold-Trimmed Seal Banner + Vermilion Hanko Stamp on top-right
    ctx.save();
    const bx = w - 156;
    const by = 248;
    ctx.fillStyle = 'rgba(10, 4, 6, 0.88)';
    ctx.fillRect(bx, by, 76, 260);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, 76, 260);

    ctx.fillStyle = accent;
    ctx.fillRect(bx + 12, by + 16, 52, 52);
    ctx.strokeStyle = '#ffebb8';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(bx + 16, by + 20, 44, 44);
    ctx.fillStyle = '#fff5dc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 30px "Songti SC", "STSong", serif';
    ctx.fillText(theme.sealKanji || '斩', bx + 38, by + 43);

    ctx.fillStyle = gold;
    ctx.font = '800 26px "Songti SC", "STSong", serif';
    ['封', '印', '拔', '刀'].forEach((ch, idx) => {
      ctx.fillText(ch, bx + 38, by + 98 + idx * 38);
    });
    ctx.restore();

    // Double vermilion-gold outer lacquer frame + crisp typography
    const goldGrad = ctx.createLinearGradient(0, 160, w, h - 160);
    goldGrad.addColorStop(0, '#fff5cc');
    goldGrad.addColorStop(0.5, gold);
    goldGrad.addColorStop(1, '#c89232');
    ctx.save();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 5;
    ctx.strokeRect(46, 220, w - 92, h - 392);
    ctx.strokeStyle = hexToRgba(accent, 0.72);
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 230, w - 112, h - 412);

    ctx.textAlign = 'left';
    ctx.fillStyle = gold;
    ctx.font = '800 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(theme.enTop || 'IAIDO BLADE · VERMILION', 74, 270);

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.88)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fff4d8';
    ctx.font = '800 56px "Songti SC", "STSong", "PingFang SC", serif';
    ctx.fillText(theme.cnTitle || '漆 金 拔 刀 · 红 莲 斩', cx, h - 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = gold;
    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(theme.subTitle || 'FAULT-LINE BLADE RUPTURE · 5 CARDS', cx, h - 202);
    ctx.restore();

    this._drawCommonCrimpsAndSheen(ctx, w, h, goldGrad);
    this._drawTearNotchAndPerf(ctx, w, h, accent);

    // Emissive channel: glowing diagonal blade line + tear slit
    const em = this.emissiveCtx;
    const ew = this.emissiveCanvas.width;
    const eh = this.emissiveCanvas.height;
    em.fillStyle = '#000000';
    em.fillRect(0, 0, ew, eh);
    em.strokeStyle = hexToRgba(glow > 0.05 ? wishColor : accent, 0.36 + glow * 0.64);
    em.lineWidth = 4 + glow * 8;
    em.beginPath();
    em.moveTo(27, eh * 0.62);
    em.lineTo(ew - 27, eh * 0.34);
    em.stroke();
    if (glow > 0.02) {
      const seamY = Math.round((1 - SEAM_V) * eh);
      const sg = em.createLinearGradient(0, seamY - 36, 0, seamY + 46);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, hexToRgba(wishColor, Math.min(1, glow * 1.15)));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      em.fillStyle = sg;
      em.fillRect(0, seamY - 36, ew, 82);
    }

    if (!fullRebuild) return;
    this._bakeStandardPbrChannels(ew, eh, { baseRough: 96, baseMetal: 148, heroNormal, heroRect }, (eb) => {
      eb.strokeStyle = '#ececec';
      eb.lineWidth = 4;
      eb.strokeRect(23, 110, ew - 46, eh - 196);
      // Carved katana slash groove in tangent normal map!
      eb.strokeStyle = '#383838';
      eb.lineWidth = 5;
      eb.beginPath();
      eb.moveTo(27, eh * 0.62);
      eb.lineTo(ew - 27, eh * 0.34);
      eb.stroke();
    });
  }

  /* ==================== ARCHETYPE 4: ANTIQUE WAX-SEAL & RIBBON COLLECTOR POUCH (`seal`) ==================== */
  _renderSealPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild) {
    const ctx = this.albedoCtx;
    const w = this.albedoCanvas.width;
    const h = this.albedoCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.49;
    const gold = theme.gold || '#ecc064';
    const accent = theme.accent || '#c82a2a';

    // Matte antique espresso/parchment foil substrate with subtle woven cross-linen grain
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, h * 0.72);
    bg.addColorStop(0, theme.c2 || '#3b2c1d');
    bg.addColorStop(0.56, theme.c1 || '#1d1610');
    bg.addColorStop(1, theme.c3 || '#0b0806');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 228, 168, 0.045)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 18) {
      ctx.beginPath(); ctx.moveTo(i, 140); ctx.lineTo(i, h - 140); ctx.stroke();
    }
    for (let j = 140; j < h - 140; j += 18) {
      ctx.beginPath(); ctx.moveTo(0, j); ctx.lineTo(w, j); ctx.stroke();
    }
    ctx.restore();

    // Subtle recessed antique hero illustration behind the sealed ribbons
    const heroRect = { x: 64, y: 230, w: w - 128, h: Math.round((w - 128) * 1.36) };
    if (heroAlbedo && heroAlbedo.naturalWidth > 0) {
      const cutKey = `cut_${theme.heroArtSrc}`;
      if (!this._cutoutCache.has(cutKey) && heroMask && heroMask.naturalWidth > 0) {
        this._cutoutCache.set(cutKey, buildMaskedHeroCutout(heroAlbedo, heroMask, 720, 1080));
      }
      const cutout = this._cutoutCache.get(cutKey) || heroAlbedo;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.rect(52, 224, w - 104, h - 404);
      ctx.clip();
      ctx.drawImage(cutout, heroRect.x, heroRect.y, heroRect.w, heroRect.h);
      ctx.restore();

      const footFade = ctx.createLinearGradient(0, h - 480, 0, h - 135);
      footFade.addColorStop(0, 'rgba(11, 8, 6, 0)');
      footFade.addColorStop(0.54, 'rgba(11, 8, 6, 0.82)');
      footFade.addColorStop(1, 'rgba(11, 8, 6, 0.96)');
      ctx.fillStyle = footFade;
      ctx.fillRect(0, h - 480, w, 345);
    }

    // Crossed Antique Silk Ribbons (vertical + horizontal gold-edged straps)
    const sealY = cy + 16;
    ctx.save();
    ctx.fillStyle = 'rgba(14, 10, 8, 0.76)';
    ctx.fillRect(cx - 38, 224, 76, h - 404);
    ctx.fillRect(52, sealY - 34, w - 104, 68);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 34, 224); ctx.lineTo(cx - 34, h - 180);
    ctx.moveTo(cx + 34, 224); ctx.lineTo(cx + 34, h - 180);
    ctx.moveTo(52, sealY - 30); ctx.lineTo(w - 52, sealY - 30);
    ctx.moveTo(52, sealY + 30); ctx.lineTo(w - 52, sealY + 30);
    ctx.stroke();

    // Central Sculpted Wax Seal Stamp!
    const waxR = 112;
    const waxGrad = ctx.createRadialGradient(cx - 28, sealY - 28, 12, cx, sealY, waxR);
    waxGrad.addColorStop(0, '#ff8e72');
    waxGrad.addColorStop(0.32, accent);
    waxGrad.addColorStop(0.84, '#4e0c12');
    waxGrad.addColorStop(1, '#240508');
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const r = waxR + Math.sin(a * 7) * 5 + Math.cos(a * 11) * 3;
      const px = cx + Math.cos(a) * r;
      const py = sealY + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = waxGrad;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(255, 220, 160, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, sealY, 82, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, sealY, 70, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = '#fff0cc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 32px Georgia, serif';
    ctx.fillText(theme.waxText || 'SEAL', cx, sealY + 2);
    ctx.restore();

    // Ornate corner gold clasps & typography
    const goldGrad = ctx.createLinearGradient(0, 160, w, h - 160);
    goldGrad.addColorStop(0, '#fff5cc');
    goldGrad.addColorStop(0.5, gold);
    goldGrad.addColorStop(1, '#9c6e22');
    ctx.save();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 5;
    ctx.strokeRect(52, 224, w - 104, h - 404);
    ctx.textAlign = 'center';
    ctx.fillStyle = gold;
    ctx.font = '800 26px Georgia, serif';
    ctx.fillText(theme.enTop || 'IMPERIAL ARCHIVE · WAX SEAL', cx, 274);
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fff5d8';
    ctx.font = '800 54px "Songti SC", "STSong", "PingFang SC", serif';
    ctx.fillText(theme.cnTitle || '古 董 火 漆 · 皇 室 封 印', cx, h - 252);
    ctx.shadowBlur = 0;
    ctx.fillStyle = gold;
    ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(theme.subTitle || '72-SHARD CRYSTAL SHATTER · 5 CARDS', cx, h - 204);
    ctx.restore();

    this._drawCommonCrimpsAndSheen(ctx, w, h, goldGrad);
    this._drawTearNotchAndPerf(ctx, w, h, gold);

    // Emissive: glowing fracture veins radiating from central wax seal along ribbons as tear builds
    const em = this.emissiveCtx;
    const ew = this.emissiveCanvas.width;
    const eh = this.emissiveCanvas.height;
    em.fillStyle = '#000000';
    em.fillRect(0, 0, ew, eh);
    const eGrad = em.createRadialGradient(ew * 0.5, sealY * 0.5, 4, ew * 0.5, sealY * 0.5, 92 + glow * 80);
    eGrad.addColorStop(0, hexToRgba(glow > 0.05 ? wishColor : accent, 0.32 + glow * 0.68));
    eGrad.addColorStop(1, 'rgba(0,0,0,0)');
    em.fillStyle = eGrad;
    em.fillRect(0, 0, ew, eh);
    if (glow > 0.02) {
      const seamY = Math.round((1 - SEAM_V) * eh);
      const sg = em.createLinearGradient(0, seamY - 36, 0, seamY + 46);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, hexToRgba(wishColor, Math.min(1, glow * 1.15)));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      em.fillStyle = sg;
      em.fillRect(0, seamY - 36, ew, 82);
    }

    if (!fullRebuild) return;
    this._bakeStandardPbrChannels(ew, eh, { baseRough: 146, baseMetal: 96, heroNormal, heroRect }, (eb) => {
      eb.strokeStyle = '#d8d8d8';
      eb.lineWidth = 4;
      eb.strokeRect(26, 112, ew - 52, eh - 202);
      // Raised physical wax seal disc in normal map!
      eb.fillStyle = '#f2f2f2';
      eb.beginPath();
      eb.arc(ew * 0.5, sealY * 0.5, 56, 0, Math.PI * 2);
      eb.fill();
      eb.strokeStyle = '#525252';
      eb.lineWidth = 4;
      eb.beginPath();
      eb.arc(ew * 0.5, sealY * 0.5, 41, 0, Math.PI * 2);
      eb.stroke();
    });
  }

  /* ==================== ARCHETYPE 5: OBSIDIAN MIRROR STAR-GATE (`vortex`) ==================== */
  _renderVortexPack(theme, wishColor, glow, heroAlbedo, heroMask, heroNormal, fullRebuild) {
    const ctx = this.albedoCtx;
    const w = this.albedoCanvas.width;
    const h = this.albedoCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.47;
    const plat = theme.gold || '#e8effa';
    const accent = theme.accent || '#98c8ff';

    // Liquid obsidian chrome mirror substrate
    const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, h * 0.70);
    bg.addColorStop(0, theme.c2 || '#1a243e');
    bg.addColorStop(0.52, theme.c1 || '#0a0d18');
    bg.addColorStop(1, theme.c3 || '#04050a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Fine platinum celestial coordinate meridians & perspective diamond star-gate
    ctx.save();
    ctx.strokeStyle = hexToRgba(plat, 0.22);
    ctx.lineWidth = 1.6;
    [180, 290, 395].forEach((r) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.76, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r * 0.76, cy);
      ctx.closePath();
      ctx.stroke();
    });
    // Vertical & horizontal astronomical crosshairs
    ctx.strokeStyle = hexToRgba(accent, 0.28);
    ctx.beginPath();
    ctx.moveTo(cx, 210); ctx.lineTo(cx, h - 180);
    ctx.moveTo(56, cy); ctx.lineTo(w - 56, cy);
    ctx.stroke();
    ctx.restore();

    // Masked hero emerging through the diamond star-gate
    const heroRect = { x: 64, y: 230, w: w - 128, h: Math.round((w - 128) * 1.36) };
    if (heroAlbedo && heroAlbedo.naturalWidth > 0) {
      const cutKey = `cut_${theme.heroArtSrc}`;
      if (!this._cutoutCache.has(cutKey) && heroMask && heroMask.naturalWidth > 0) {
        this._cutoutCache.set(cutKey, buildMaskedHeroCutout(heroAlbedo, heroMask, 720, 1080));
      }
      const cutout = this._cutoutCache.get(cutKey) || heroAlbedo;
      const aura = ctx.createRadialGradient(cx, cy, 20, cx, cy, 340 + glow * 140);
      aura.addColorStop(0, hexToRgba(glow > 0.06 ? wishColor : accent, 0.42 + glow * 0.45));
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 150, w, h - 300);

      ctx.save();
      ctx.beginPath();
      ctx.rect(52, 224, w - 104, h - 404);
      ctx.clip();
      ctx.drawImage(cutout, heroRect.x, heroRect.y, heroRect.w, heroRect.h);
      ctx.restore();

      const footFade = ctx.createLinearGradient(0, h - 490, 0, h - 135);
      footFade.addColorStop(0, 'rgba(4, 5, 10, 0)');
      footFade.addColorStop(0.54, 'rgba(4, 5, 10, 0.80)');
      footFade.addColorStop(1, 'rgba(4, 5, 10, 0.96)');
      ctx.fillStyle = footFade;
      ctx.fillRect(0, h - 490, w, 355);
    }

    // Minimal brutalist-luxury platinum frame & typography
    const platGrad = ctx.createLinearGradient(0, 160, w, h - 160);
    platGrad.addColorStop(0, '#ffffff');
    platGrad.addColorStop(0.45, plat);
    platGrad.addColorStop(0.8, '#7e8ea8');
    platGrad.addColorStop(1, '#eef4ff');
    ctx.save();
    ctx.strokeStyle = platGrad;
    ctx.lineWidth = 4.2;
    ctx.strokeRect(50, 222, w - 100, h - 400);
    ctx.textAlign = 'center';
    ctx.fillStyle = plat;
    ctx.font = '800 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(theme.enTop || 'OBSIDIAN MIRROR · STAR GATE', cx, 268);
    ctx.shadowColor = 'rgba(0,0,0,0.88)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px "Songti SC", "STSong", "PingFang SC", serif';
    ctx.fillText(theme.cnTitle || '黑 曜 星 门 · 银 穹 裂 隙', cx, h - 252);
    ctx.shadowBlur = 0;
    ctx.fillStyle = accent;
    ctx.font = '700 21px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(theme.subTitle || '6-TENDRIL SINGULARITY · 5 CARDS', cx, h - 204);
    ctx.restore();

    this._drawCommonCrimpsAndSheen(ctx, w, h, platGrad);
    this._drawTearNotchAndPerf(ctx, w, h, plat);

    const em = this.emissiveCtx;
    const ew = this.emissiveCanvas.width;
    const eh = this.emissiveCanvas.height;
    em.fillStyle = '#000000';
    em.fillRect(0, 0, ew, eh);
    // Glowing center singularity reticle
    em.strokeStyle = hexToRgba(glow > 0.05 ? wishColor : accent, 0.32 + glow * 0.68);
    em.lineWidth = 2.5 + glow * 3;
    const dr = 95;
    em.beginPath();
    em.moveTo(ew * 0.5, cy * 0.5 - dr);
    em.lineTo(ew * 0.5 + dr * 0.76, cy * 0.5);
    em.lineTo(ew * 0.5, cy * 0.5 + dr);
    em.lineTo(ew * 0.5 - dr * 0.76, cy * 0.5);
    em.closePath();
    em.stroke();
    if (glow > 0.02) {
      const seamY = Math.round((1 - SEAM_V) * eh);
      const sg = em.createLinearGradient(0, seamY - 36, 0, seamY + 46);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, hexToRgba(wishColor, Math.min(1, glow * 1.15)));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      em.fillStyle = sg;
      em.fillRect(0, seamY - 36, ew, 82);
    }

    if (!fullRebuild) return;
    // Ultra-mirror liquid obsidian chrome PBR channel!
    this._bakeStandardPbrChannels(ew, eh, { baseRough: 52, baseMetal: 214, heroNormal, heroRect }, (eb) => {
      eb.strokeStyle = '#ececec';
      eb.lineWidth = 3.5;
      eb.strokeRect(25, 111, ew - 50, eh - 200);
      eb.beginPath();
      eb.moveTo(ew * 0.5, cy * 0.5 - 145);
      eb.lineTo(ew * 0.5 + 110, cy * 0.5);
      eb.lineTo(ew * 0.5, cy * 0.5 + 145);
      eb.lineTo(ew * 0.5 - 110, cy * 0.5);
      eb.closePath();
      eb.stroke();
    });
  }

  _bakeStandardPbrChannels(ew, eh, { baseRough = 110, baseMetal = 130, heroNormal = null, heroRect = null }, drawEmboss) {
    const rCtx = this.roughCtx;
    const mCtx = this.metalCtx;
    rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
    rCtx.fillRect(0, 0, ew, eh);
    mCtx.fillStyle = `rgb(${baseMetal},${baseMetal},${baseMetal})`;
    mCtx.fillRect(0, 0, ew, eh);
    const crimpH = Math.round(eh * 0.088);
    rCtx.fillStyle = 'rgb(36,36,36)';
    rCtx.fillRect(0, 0, ew, crimpH);
    rCtx.fillRect(0, eh - crimpH, ew, crimpH);
    mCtx.fillStyle = 'rgb(236,236,236)';
    mCtx.fillRect(0, 0, ew, crimpH);
    mCtx.fillRect(0, eh - crimpH, ew, crimpH);

    const eb = this.embossCtx;
    eb.fillStyle = '#808080';
    eb.fillRect(0, 0, ew, eh);
    drawEmboss?.(eb);
    bakeTangentNormal(
      this.normalCanvas,
      this._baseHeight,
      this.embossCanvas,
      heroNormal,
      heroRect ? { x: heroRect.x * 0.5, y: heroRect.y * 0.5, w: heroRect.w * 0.5, h: heroRect.h * 0.5 } : null,
      2.4
    );
  }

  /** Realistic Booster Pack Back Wrapper (with center Fin Seal lighting, foil specs & barcode!) */
  _renderBackWrapper(theme) {
    const ctx = this.backCtx;
    const w = this.backCanvas.width;
    const h = this.backCanvas.height;
    const cx = w * 0.5;

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, theme.c3 || '#070a18');
    bg.addColorStop(0.5, theme.c1 || '#101a3c');
    bg.addColorStop(1, theme.c3 || '#060812');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Center vertical Fin Seal fold shading
    const fin = ctx.createLinearGradient(cx - 26, 0, cx + 26, 0);
    fin.addColorStop(0, 'rgba(0,0,0,0)');
    fin.addColorStop(0.42, 'rgba(0,0,0,0.45)');
    fin.addColorStop(0.50, 'rgba(255,255,255,0.22)');
    fin.addColorStop(0.58, 'rgba(0,0,0,0.36)');
    fin.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fin;
    ctx.fillRect(cx - 26, 0, 52, h);

    // Authentic metallic collector spec blocks & mini barcode on back of pack
    ctx.save();
    ctx.fillStyle = 'rgba(220, 232, 255, 0.52)';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('BANANA 3 // 2×2 G-BUFFER', 36, 156);
    ctx.fillText('5 COLLECTOR 3D CARDS', 36, 178);
    ctx.fillText('POM + GGX + HOLO FOIL', 36, 200);

    // Authentic foil barcode strip at bottom-left
    ctx.fillStyle = 'rgba(240, 244, 255, 0.85)';
    ctx.fillRect(38, h - 188, 136, 62);
    ctx.fillStyle = '#090c18';
    for (let i = 0; i < 24; i++) {
      const bw = (i * 7) % 3 === 0 ? 4 : 2;
      ctx.fillRect(46 + i * 5, h - 180, bw, 44);
    }

    // Drop rate table on right half of back!
    ctx.fillStyle = 'rgba(244, 212, 134, 0.72)';
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('DROP ODDS · 3D FOIL', cx + 30, 156);
    ctx.fillStyle = 'rgba(205, 220, 248, 0.62)';
    ctx.fillText('SP 25TH / RAINBOW  9%', cx + 30, 182);
    ctx.fillText('UR SAR MICRO-ETCH 22%', cx + 30, 204);
    ctx.fillText('SSR 24K GILDED    38%', cx + 30, 226);
    ctx.fillText('GOD PACK JACKPOT  3%', cx + 30, 248);
    ctx.restore();

    this._drawCommonCrimpsAndSheen(ctx, w, h, theme.gold || '#78c8ff');
  }

  dispose() {
    this.albedoTex?.dispose();
    this.normalTex?.dispose();
    this.roughTex?.dispose();
    this.metalTex?.dispose();
    this.emissiveTex?.dispose();
    this.backTex?.dispose();
  }
}
