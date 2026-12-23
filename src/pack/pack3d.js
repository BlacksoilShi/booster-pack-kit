/**
 * V2.0 Real-Time Three.js PBR 3D Booster Pack Stage + Selective HDR Bloom + Pluggable Rip VFX:
 *  - Sculpted 64x52 inflated pillow foil mesh with sawtooth heat-sealed crimps & physical 3D Back Fin Seal
 *  - 5-channel PBR pack skins (`PackSkinSynthesizer`): full-vivid masked hero art / neon silhouette,
 *    anisotropic aluminum foil crinkle normalMap, spot roughness/metalness, HDR selective emissiveMap
 *  - HalfFloat MSAA EffectComposer + Selective UnrealBloomPass + Optical Shockwave/Chroma ImpactPostPass
 *  - 3D Glowing Studio Pedestal (dual neon rings for Pixel Pack; carved gold altar for Yu-Gi-Oh!)
 *  - Pluggable 5-Beat Rip Archetypes:
 *      • `pixel_voxel`: 3D neon tear voxels -> 16x22 352-cube Voxel Shatter & Card Reconstruction
 *      • `yugioh_lightning`: 1-3 3D Fractal Lightning Strikes + Ace Monster Silhouette Flash
 *      • `celestia_foil`: 3D foil debris + golden god-rays + shockwave
 *  - 360° pack body spin inspection + weighted carousel slide-in + 3D Gold Pillar & Coin Payout
 */

import * as THREE from 'three';
import { HdrPostPipeline } from '../vfx/post.js';
import { PackSkinSynthesizer } from './packSkin.js';
import { RipVfxEngine } from '../vfx/ripArchetypes.js';

const PACK_W = 1.94;
const PACK_H = 2.88;
const SEAM_V = 0.858;
const TEETH_COUNT = 44;

function seamY(u) {
  const base = (SEAM_V - 0.5) * PACK_H;
  const jag =
    Math.sin(u * Math.PI * 19 + 0.4) * 0.015 +
    Math.sin(u * Math.PI * 37 + 1.9) * 0.010 +
    Math.cos(u * Math.PI * 61 + 0.7) * 0.006;
  return base + jag;
}

function sawtoothOffset(u) {
  const phase = (u * TEETH_COUNT) % 1;
  const tri = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
  return tri * 0.025;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function pillowProfile(u, v) {
  const crimpBot = smoothstep(0.075, 0.14, v);
  const crimpTop = 1 - smoothstep(0.84, 0.92, v);
  const midMask = crimpBot * crimpTop;

  const sx = Math.sin(Math.PI * u);
  const sy = Math.sin(Math.PI * Math.max(0, Math.min(1, (v - 0.075) / 0.84)));
  const pillow = Math.pow(Math.max(0, sx), 0.72) * Math.pow(Math.max(0, sy), 0.54) * 0.198 * midMask;

  const crimpBand = Math.max(1 - smoothstep(0.06, 0.105, v), smoothstep(0.895, 0.94, v));
  const crimpRidge = Math.cos(u * TEETH_COUNT * Math.PI * 2) * 0.0085 * crimpBand;
  const edgeWave = Math.sin(v * Math.PI * 5 + 0.6) * 0.0028 * (1 - sx) * midMask;
  const waistScale = 1 - 0.022 * Math.sin(Math.PI * Math.max(0, Math.min(1, (v - 0.08) / 0.84))) * midMask;

  return { z: 0.011 + pillow + crimpRidge + edgeWave, waistScale };
}

/** Studio softbox PMREM environment for crisp anisotropic foil specular highlights */
function createStudioEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#131b38');

  const panelMat = (color, intensity = 1) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });

  const topBox = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), panelMat('#fff9ea', 1.95));
  topBox.position.set(0, 7.2, 2.6);
  topBox.lookAt(0, 0, 0);
  envScene.add(topBox);

  const leftStrip = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 14), panelMat('#6ec8ff', 2.2));
  leftStrip.position.set(-5.6, 0.4, 3.8);
  leftStrip.lookAt(0, 0, 0);
  envScene.add(leftStrip);

  const rightStrip = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 13), panelMat('#ffe094', 2.15));
  rightStrip.position.set(5.6, 0.4, 3.6);
  rightStrip.lookAt(0, 0, 0);
  envScene.add(rightStrip);

  const backStrip = new THREE.Mesh(new THREE.PlaneGeometry(8, 12), panelMat('#9276ff', 1.45));
  backStrip.position.set(0, 1.2, -5.5);
  backStrip.lookAt(0, 0, 0);
  envScene.add(backStrip);

  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return envRT.texture;
}

export class Pack3DStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    this.camera.position.set(0, 0, 7.35);
    this._baseFov = 34;

    this.envMap = createStudioEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    const hemi = new THREE.HemisphereLight('#f2f6ff', '#262244', 0.72);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff6e2', 1.65);
    key.position.set(2.8, 4.2, 5.4);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight('#70c6ff', 0.85);
    fill.position.set(-4.4, 1.4, 3.6);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight('#ffd478', 0.56);
    rim.position.set(0.4, -4.4, 3.6);
    this.scene.add(rim);

    // Pooled dynamic HDR flash light (intensity 0 at rest!)
    this.flashLight = new THREE.PointLight('#ffe498', 0, 9.5, 1.6);
    this.flashLight.position.set(0, 0.8, 2.2);
    this.scene.add(this.flashLight);

    // 5-Channel Commercial PBR Pack Skin Synthesizer
    this.skin = new PackSkinSynthesizer();

    // Pluggable 3D VFX Engine (Pedestal + Tear Voxels/Shards + Voxel Matrix + Fractal Lightning + Coins)
    this.vfx = new RipVfxEngine(this.scene, this.camera);

    // HalfFloat Selective HDR Bloom + Optical Shockwave/Chroma Post Pipeline
    this.post = new HdrPostPipeline(this.renderer, this.scene, this.camera);

    this.packRoot = new THREE.Group();
    this.scene.add(this.packRoot);

    this.bodyGroup = new THREE.Group();
    this.packRoot.add(this.bodyGroup);

    this._buildPackMeshes();

    this.theme = {
      id: 'yugioh',
      style: 'yugioh',
      enTop: 'YU-GI-OH! · DUEL MONSTERS',
      cnTitle: '游 戏 王 · 青 眼 传 说',
      subTitle: 'LEGEND OF BLUE EYES · 5 CARDS',
      c1: '#0e1836',
      c2: '#1f3670',
      c3: '#070a18',
      gold: '#f7d276',
      accent: '#62d4ff',
    };
    this.wishColor = '#ffd466';
    this.energyGlow = 0;
    this._lastDrawnGlow = -1;
    this._hovering = false;
    this._inspectSpinning = false;

    this.tearProgress = 0;
    this.mode = 'sealed';

    // Camera impact & 5-Beat Hitstop state
    this._camShake = 0;
    this._camFovBoost = 0;
    this._hitstopLeft = 0;
    this._flashIntensity = 0;
    this._baseCamZ = 7.35;

    this.pose = {
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0,
      targetX: 0, targetY: 0,
      rotX: 0, rotY: 0, rotZ: 0,
      inspectYaw: 0, inspectPitch: 0,
      velInspectYaw: 0,
      targetRotX: 0, targetRotY: 0, targetRotZ: 0,
      scale: 1,
    };

    this.stripFly = {
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rotX: 0, rotY: 0, rotZ: 0,
      vrotX: 0, vrotY: 0, vrotZ: 0,
      age: 0,
    };

    this._lastT = performance.now();
    this._t = 0;
    this._resize = this._resize.bind(this);
    this._tick = this._tick.bind(this);

    this._resize();
    window.addEventListener('resize', this._resize);
    this._redrawArtwork(true);
    this._raf = requestAnimationFrame(this._tick);
  }

  _buildPackMeshes() {
    const segX = 64;
    const segYBody = 52;
    const segYStrip = 14;

    // Commercial 5-channel PBR metallic foil front wrapper!
    this.foilMat = new THREE.MeshPhysicalMaterial({
      map: this.skin.albedoTex,
      normalMap: this.skin.normalTex,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.skin.roughTex,
      metalnessMap: this.skin.metalTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: this.skin.emissiveTex,
      emissiveIntensity: 1.55, // > 1.04 triggers crisp selective HDR Bloom on neon rims & Millennium Eye!
      metalness: 1.0,
      roughness: 1.0,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      iridescence: 0.56,
      iridescenceIOR: 1.38,
      iridescenceThicknessRange: [150, 460],
      envMapIntensity: 1.15,
      side: THREE.FrontSide,
      transparent: true,
    });

    // Dedicated Back Wrapper PBR material with pure crinkle normal (zero front relief bleed-through!)
    this.backOuterMat = new THREE.MeshPhysicalMaterial({
      map: this.skin.backTex,
      normalMap: this.skin.backNormalTex,
      normalScale: new THREE.Vector2(0.75, 0.75),
      metalness: 0.58,
      roughness: 0.28,
      clearcoat: 0.52,
      iridescence: 0.36,
      envMapIntensity: 1.05,
      side: THREE.FrontSide,
      transparent: true,
    });

    // Gleaming champagne-silver metallic inner foil lining!
    this.innerFoilMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f7f0de'),
      metalness: 0.82,
      roughness: 0.18,
      clearcoat: 0.60,
      envMapIntensity: 1.45,
      side: THREE.BackSide,
      transparent: true,
    });

    const buildBodySide = (sign) => {
      const geo = new THREE.BufferGeometry();
      const count = (segX + 1) * (segYBody + 1);
      const pos = new Float32Array(count * 3);
      const basePos = new Float32Array(count * 3);
      const uvs = new Float32Array(count * 2);
      const indices = [];

      let ptr = 0;
      let uvPtr = 0;
      for (let iy = 0; iy <= segYBody; iy++) {
        const ty = iy / segYBody;
        for (let ix = 0; ix <= segX; ix++) {
          const u = ix / segX;
          const yBot = -PACK_H * 0.5 + sawtoothOffset(u);
          const yTop = seamY(u);
          const y = yBot + (yTop - yBot) * ty;
          const v = (y + PACK_H * 0.5) / PACK_H;
          const prof = pillowProfile(u, v);
          const x = (u - 0.5) * PACK_W * prof.waistScale;
          const z = sign * prof.z;

          pos[ptr] = basePos[ptr] = x;
          pos[ptr + 1] = basePos[ptr + 1] = y;
          pos[ptr + 2] = basePos[ptr + 2] = z;
          ptr += 3;

          // Flip U on back side so back wrapper text & barcode read left-to-right when rotated 180°!
          uvs[uvPtr++] = sign > 0 ? u : (1 - u);
          uvs[uvPtr++] = v;
        }
      }

      for (let iy = 0; iy < segYBody; iy++) {
        for (let ix = 0; ix < segX; ix++) {
          const a = iy * (segX + 1) + ix;
          const b = a + 1;
          const c = a + (segX + 1);
          const d = c + 1;
          if (sign > 0) indices.push(a, b, d, a, d, c);
          else indices.push(a, d, b, a, c, d);
        }
      }

      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      geo.userData = { basePos, segX, segY: segYBody, sign };
      return geo;
    };

    this.bodyFrontGeo = buildBodySide(1);
    this.bodyBackGeo = buildBodySide(-1);

    this.bodyFrontMesh = new THREE.Mesh(this.bodyFrontGeo, this.foilMat);
    this.bodyFrontInner = new THREE.Mesh(this.bodyFrontGeo, this.innerFoilMat);
    this.bodyBackMesh = new THREE.Mesh(this.bodyBackGeo, this.backOuterMat);
    this.bodyBackInner = new THREE.Mesh(this.bodyBackGeo, this.innerFoilMat);

    // Physical 3D Back Fin Seal Flap (authentic vertical heat-sealed fold along rear center!)
    const finGeo = new THREE.PlaneGeometry(0.16, PACK_H * 0.84, 2, 16);
    const fPos = finGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const lx = fPos.getX(i);
      const ly = fPos.getY(i);
      const v = (ly + PACK_H * 0.5) / PACK_H;
      const prof = pillowProfile(0.5, v);
      // Folded slightly flat to the right along the rear pillow curve
      const edgeT = (lx / 0.16) + 0.5;
      fPos.setX(i, edgeT * 0.14);
      fPos.setZ(i, -(prof.z + 0.015 + Math.sin(edgeT * Math.PI * 0.5) * 0.032));
    }
    finGeo.computeVertexNormals();
    this.backFinMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1a264e'),
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 0.5,
      side: THREE.DoubleSide,
      transparent: true,
    });
    this.backFinMesh = new THREE.Mesh(finGeo, this.backFinMat);
    this.backFinMesh.position.y = -0.14;

    // HDR Glowing jagged inner tear rim (toneMapped: false so HDR values bloom cleanly!)
    this.tearLipGeo = new THREE.BufferGeometry();
    const lipPos = new Float32Array((segX + 1) * 2 * 3);
    const lipIdx = [];
    for (let ix = 0; ix < segX; ix++) {
      const a = ix * 2;
      lipIdx.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }
    this.tearLipGeo.setAttribute('position', new THREE.BufferAttribute(lipPos, 3));
    this.tearLipGeo.setIndex(lipIdx);
    this.tearLipMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fff2b8').multiplyScalar(2.2),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    this.tearLipMesh = new THREE.Mesh(this.tearLipGeo, this.tearLipMat);

    this.bodyGroup.add(
      this.bodyFrontMesh,
      this.bodyFrontInner,
      this.bodyBackMesh,
      this.bodyBackInner,
      this.backFinMesh,
      this.tearLipMesh
    );

    // Peelable 3D Top Crimp Strip
    this.stripGeo = new THREE.BufferGeometry();
    const sCount = (segX + 1) * (segYStrip + 1);
    const sPos = new Float32Array(sCount * 3);
    const sBase = new Float32Array(sCount * 3);
    const sUvs = new Float32Array(sCount * 2);
    const sIdx = [];

    let sp = 0;
    let su = 0;
    for (let iy = 0; iy <= segYStrip; iy++) {
      const ty = iy / segYStrip;
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const yBot = seamY(u);
        const yTop = PACK_H * 0.5 - sawtoothOffset(u);
        const y = yBot + (yTop - yBot) * ty;
        const v = (y + PACK_H * 0.5) / PACK_H;
        const prof = pillowProfile(u, v);
        const x = (u - 0.5) * PACK_W * prof.waistScale;
        const z = prof.z + 0.002;

        sPos[sp] = sBase[sp] = x;
        sPos[sp + 1] = sBase[sp + 1] = y;
        sPos[sp + 2] = sBase[sp + 2] = z;
        sp += 3;

        sUvs[su++] = u;
        sUvs[su++] = v;
      }
    }
    for (let iy = 0; iy < segYStrip; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iy * (segX + 1) + ix;
        const b = a + 1;
        const c = a + (segX + 1);
        const d = c + 1;
        sIdx.push(a, b, d, a, d, c);
      }
    }

    this.stripGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.stripGeo.setAttribute('uv', new THREE.BufferAttribute(sUvs, 2));
    this.stripGeo.setIndex(sIdx);
    this.stripGeo.computeVertexNormals();
    this.stripGeo.userData = { basePos: sBase, segX, segY: segYStrip };

    this.stripGroup = new THREE.Group();
    this.stripFrontMesh = new THREE.Mesh(this.stripGeo, this.foilMat);
    this.stripBackMesh = new THREE.Mesh(this.stripGeo, this.innerFoilMat);
    this.stripGroup.add(this.stripFrontMesh, this.stripBackMesh);
    this.packRoot.add(this.stripGroup);
  }

  _redrawArtwork(fullRebuild = false) {
    this._lastDrawnGlow = this.energyGlow;
    const activeTheme = this.theme;
    this.skin.render(activeTheme, this.wishColor, this.energyGlow, {
      fullRebuild,
      onAssetLoaded: () => {
        if (this.theme === activeTheme) {
          this.skin.render(activeTheme, this.wishColor, this.energyGlow, { fullRebuild: true });
        }
      },
    });
    this.backFinMat.color.set(activeTheme.c1 || '#18244a');
  }

  /** Progressive 3D vertex peel & curl along organic jagged tear seam */
  setTearProgress(p) {
    const prog = Math.max(0, Math.min(1, p));
    this.tearProgress = prog;

    const { basePos, segX, segY } = this.stripGeo.userData;
    const pos = this.stripGeo.attributes.position.array;

    for (let iy = 0; iy <= segY; iy++) {
      const ty = iy / segY;
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const idx = (iy * (segX + 1) + ix) * 3;
        const bx = basePos[idx];
        const by = basePos[idx + 1];
        const bz = basePos[idx + 2];

        if (u >= prog || prog <= 0.002) {
          pos[idx] = bx;
          pos[idx + 1] = by;
          pos[idx + 2] = bz;
        } else {
          const d = prog - u;
          const hingeX = (prog - 0.5) * PACK_W;
          const localX = bx - hingeX;
          const curlR = 0.44 + 0.14 * ty;
          const theta = Math.min(Math.PI * 1.05, d * 3.15);

          const liftY = Math.pow(d, 1.15) * 0.56 + Math.sin(theta) * 0.14 * ty;
          const rollX = hingeX + localX * Math.cos(theta * 0.42) + Math.sin(theta * 0.65) * 0.14;
          const rollZ = bz + (1 - Math.cos(theta)) * curlR + Math.sin(d * Math.PI) * 0.12;

          pos[idx] = rollX;
          pos[idx + 1] = by + liftY;
          pos[idx + 2] = rollZ;
        }
      }
    }
    this.stripGeo.attributes.position.needsUpdate = true;
    this.stripGeo.computeVertexNormals();

    for (const geo of [this.bodyFrontGeo, this.bodyBackGeo]) {
      const bd = geo.userData;
      const arr = geo.attributes.position.array;
      const bArr = bd.basePos;
      for (let iy = 0; iy <= bd.segY; iy++) {
        const ty = iy / bd.segY;
        const topInflate = smoothstep(0.76, 1.0, ty);
        if (topInflate <= 0) continue;
        for (let ix = 0; ix <= bd.segX; ix++) {
          const u = ix / bd.segX;
          const idx = (iy * (bd.segX + 1) + ix) * 3;
          const openAmt = u < prog ? smoothstep(prog, Math.max(0, prog - 0.16), u) : 0;
          arr[idx] = bArr[idx];
          arr[idx + 1] = bArr[idx + 1] - openAmt * topInflate * 0.024;
          arr[idx + 2] = bArr[idx + 2] + bd.sign * openAmt * topInflate * 0.095;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
    }

    const lipArr = this.tearLipGeo.attributes.position.array;
    const fArr = this.bodyFrontGeo.attributes.position.array;
    const topRowOffset = this.bodyFrontGeo.userData.segY * (segX + 1);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const clampedIx = Math.min(segX, Math.round(Math.min(u, prog) * segX));
      const fIdx = (topRowOffset + clampedIx) * 3;
      const lx = fArr[fIdx];
      const ly = fArr[fIdx + 1];
      const lz = fArr[fIdx + 2] + 0.009;

      const outIdx = ix * 6;
      lipArr[outIdx] = lx;
      lipArr[outIdx + 1] = ly + 0.022;
      lipArr[outIdx + 2] = lz;
      lipArr[outIdx + 3] = lx;
      lipArr[outIdx + 4] = ly - 0.026;
      lipArr[outIdx + 5] = lz;
    }
    this.tearLipGeo.attributes.position.needsUpdate = true;
    const lipHex = prog > 0.12 ? this.wishColor : '#fff6d8';
    this.tearLipMat.color.set(lipHex).multiplyScalar(1.8 + prog * 1.6);
    this.tearLipMat.opacity = prog > 0.02 ? 0.96 : 0;
  }

  /**
   * Spawn a fresh booster pack with optional weighted Carousel slide-in (`slideDir = -1 | 0 | 1`).
   */
  spawnPack(themeConfig, wishColor = '#ffd466', { slideDir = 0, cardPalette = null } = {}) {
    this.theme = themeConfig;
    this.wishColor = wishColor;
    this.cardPalette = cardPalette;
    this.energyGlow = 0;
    this._hovering = false;
    this._inspectSpinning = false;
    this._hitstopLeft = 0;

    this.vfx.clearTransient();
    this.vfx.setThemeStyle(themeConfig.style || 'celestia', themeConfig.gold || '#ffd870', themeConfig.accent || '#58bcff');
    this.vfx.setPedestalVisibility(1.0);
    this.post.reset();
    this.post.setBaseBloom(themeConfig.style === 'pixel' ? 0.30 : 0.24);
    this._redrawArtwork(true);

    this.mode = 'sealed';
    this.packRoot.visible = true;
    this.bodyGroup.visible = true;
    this.stripGroup.visible = true;

    this.foilMat.opacity = 1;
    this.backOuterMat.opacity = 1;
    this.backFinMat.opacity = 1;
    this.innerFoilMat.opacity = 1;
    this.foilMat.emissiveIntensity = themeConfig.style === 'pixel' ? 1.48 : 1.25;

    if (this.stripGroup.parent !== this.packRoot) {
      this.packRoot.add(this.stripGroup);
    }
    this.stripGroup.position.set(0, 0, 0);
    this.stripGroup.rotation.set(0, 0, 0);
    this.stripFly.active = false;
    this.setTearProgress(0);

    // Weighted Carousel horizontal arc OR overhead drop-in entrance!
    if (slideDir !== 0) {
      this.pose.x = slideDir * 3.6;
      this.pose.vx = -slideDir * 2.4;
      this.pose.y = 0.25;
      this.pose.vy = 0;
      this.pose.rotY = slideDir * 0.72;
      this.pose.rotZ = -slideDir * 0.14;
      this.pose.rotX = -0.06;
    } else {
      this.pose.x = 0;
      this.pose.vx = 0;
      this.pose.y = 2.35;
      this.pose.vy = -1.1;
      this.pose.rotX = -0.15;
      this.pose.rotY = -0.48;
      this.pose.rotZ = -0.08;
    }
    this.pose.targetX = 0;
    this.pose.targetY = 0;
    this.pose.inspectYaw = 0;
    this.pose.inspectPitch = 0;
    this.pose.velInspectYaw = 0;
    this.pose.targetRotX = 0;
    this.pose.targetRotY = 0;
    this.pose.targetRotZ = 0;
    this.pose.scale = 0.88;
  }

  /* ==================== 360° PACK BODY INSPECTION ROTATION ==================== */
  startBodyInspect() {
    if (this.mode !== 'sealed') return;
    this._inspectSpinning = true;
    this.pose.velInspectYaw = 0;
  }

  dragBodyInspect(dx, dy) {
    if (!this._inspectSpinning || this.mode !== 'sealed') return;
    const dYaw = dx * 0.0125;
    const dPitch = dy * 0.0085;
    this.pose.inspectYaw += dYaw;
    this.pose.inspectPitch = Math.max(-0.55, Math.min(0.55, this.pose.inspectPitch + dPitch));
    this.pose.velInspectYaw = dYaw * 14;
  }

  endBodyInspect() {
    this._inspectSpinning = false;
  }

  resetBodyInspect() {
    this.pose.inspectYaw = Math.round(this.pose.inspectYaw / (Math.PI * 2)) * Math.PI * 2;
    this.pose.inspectPitch = 0;
    this.pose.velInspectYaw = 0;
  }

  setHoverTilt(nx, ny) {
    if (this.mode !== 'sealed' || this._inspectSpinning) return;
    this._hovering = true;
    this.pose.targetRotY = nx * 0.34;
    this.pose.targetRotX = ny * 0.22;
    this.pose.targetRotZ = -nx * 0.04;
  }

  resetHoverTilt() {
    if (this.mode !== 'sealed') return;
    this._hovering = false;
    this.pose.targetRotX = 0;
    this.pose.targetRotY = 0;
    this.pose.targetRotZ = 0;
  }

  /**
   * 5-Beat Anticipation during tear swipe:
   *  - Emits 3D neon voxels (Pixel Pack) or gleaming foil shards (Yu-Gi-Oh!/Celestia) along tear front
   *  - Charges upward god-rays, emissive energy & optical chromatic anticipation past 50%
   */
  setTearingState(active, progress = 0, swipeDir = 1) {
    if (active) {
      this.mode = 'tearing';
      // Gently snap back to front face if user spun pack before ripping
      this.pose.inspectYaw += (Math.round(this.pose.inspectYaw / (Math.PI * 2)) * Math.PI * 2 - this.pose.inspectYaw) * 0.28;
      this.pose.inspectPitch *= 0.72;

      this.energyGlow = Math.min(1, progress * 1.28);
      if (Math.abs(this.energyGlow - this._lastDrawnGlow) > 0.07) {
        this._redrawArtwork(false);
      }
      this.setTearProgress(progress);
      this.vfx.setTearGlow(progress, this.wishColor);
      this.post.setTearCharge(progress, this.wishColor);
      this.foilMat.emissiveIntensity = (this.theme?.style === 'pixel' ? 1.75 : 1.45) + progress * 1.5;

      // Emit 3D tear cubes / metallic flakes straight from the active rip vertex!
      if (progress > 0.05) {
        const wx = this.packRoot.position.x + (progress - 0.5) * PACK_W;
        const wy = this.packRoot.position.y + seamY(progress);
        this.vfx.emitTearDebris(wx, wy, 0.22, {
          count: this.theme?.style === 'pixel' ? 5 : 3,
          dirX: swipeDir >= 0 ? 1 : -1,
          tierColor: this.wishColor,
          isPixel: this.theme?.style === 'pixel',
          cardPalette: this.cardPalette,
        });
      }

      this.pose.targetRotY = 0.08 + progress * 0.16;
      this.pose.targetRotX = -progress * 0.09;
      this.pose.targetRotZ = -progress * 0.09;
    } else if (this.mode === 'tearing') {
      this.mode = 'sealed';
      this.energyGlow = 0;
      this.foilMat.emissiveIntensity = this.theme?.style === 'pixel' ? 1.75 : 1.45;
      this._redrawArtwork(false);
      this.setTearProgress(0);
      this.vfx.setTearGlow(0, this.wishColor);
      this.resetHoverTilt();
    }
  }

  /**
   * 5-Beat Climax Eruption:
   *  - Triggers brief 75ms Hitstop + radial optical shockwave + chromatic pulse + FOV punch + shake
   *  - Dispatches theme-specific 3D VFX Archetype:
   *      • `pixel`: Voxel Shatter -> Target Card Reconstruction (`16x22` 3D cube matrix!)
   *      • `yugioh`: 1-3 3D Fractal Lightning Strikes + Ace Monster Silhouette Flash!
   *      • `celestia`: Classic tactile foil strip flight + 3D burst + pouch drop
   */
  triggerErupt({
    archetype = null,
    maxRank = 3,
    targetCardImg = null,
    targetCardPalette = null,
    targetCardEmissive = null,
    silhouetteImg = null,
    onVoxelConverged = null,
    onArchetypeReveal = null,
  } = {}) {
    const useArch = archetype || (this.theme?.style || 'celestia');

    this.energyGlow = 1.0;
    this._redrawArtwork(false);
    this.setTearProgress(1.0);

    // 5-Beat Climax: crisp disciplined Hitstop + FOV punch + restrained optical shockwave (zero glare mud!)
    const isBigHit = maxRank >= 3;
    this._hitstopLeft = isBigHit ? 0.075 : 0.045;
    this._camShake = isBigHit ? 0.14 : 0.08;
    this._camFovBoost = isBigHit ? 4.2 : 2.2;
    this._flashIntensity = isBigHit ? 4.2 : 2.6;
    this.flashLight.color.set(this.wishColor);

    this.post.triggerImpact({
      worldPos: new THREE.Vector3(0, 0.35, 0),
      color: this.wishColor,
      shockStrength: isBigHit ? 0.72 : 0.45,
      chroma: isBigHit ? 0.42 : 0.24,
      bloomBoost: isBigHit ? 0.22 : 0.14,
      impactFrame: isBigHit ? 0.24 : 0.12,
    });

    // Detach & launch physical top foil strip in 3D
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    this.stripGroup.getWorldPosition(worldPos);
    this.stripGroup.getWorldQuaternion(worldQuat);
    this.scene.add(this.stripGroup);
    this.stripGroup.position.copy(worldPos);
    this.stripGroup.quaternion.copy(worldQuat);
    this.stripFly = {
      active: true,
      x: worldPos.x,
      y: worldPos.y,
      z: worldPos.z + 0.25,
      vx: 2.55,
      vy: 3.45,
      vz: 0.75,
      rotX: this.stripGroup.rotation.x,
      rotY: this.stripGroup.rotation.y,
      rotZ: this.stripGroup.rotation.z,
      vrotX: 4.1,
      vrotY: 5.0,
      vrotZ: -3.6,
      age: 0,
    };

    // Burst 3D tear debris along full top opening (colored by the card inside!)
    for (let k = 0; k < 5; k++) {
      this.vfx.emitTearDebris((k - 2) * 0.42, seamY(0.5), 0.24, {
        count: useArch === 'pixel' ? 12 : 8,
        dirX: (k - 2) * 0.5,
        tierColor: this.wishColor,
        isPixel: useArch === 'pixel',
        cardPalette: targetCardPalette || this.cardPalette,
      });
    }

    if (useArch === 'pixel') {
      // ARCHETYPE B: Pack shatters into 352 3D card-authentic voxels & rebuilds into the card!
      this.mode = 'hidden';
      this.bodyGroup.visible = false;
      this.vfx.triggerVoxelRebuild(this.skin.albedoCanvas, targetCardImg, {
        onConverged: onVoxelConverged,
        cardPalette: targetCardPalette || this.cardPalette,
        cardEmissive: targetCardEmissive,
      });
      return;
    }

    if (useArch === 'slash') {
      // ARCHETYPE C: Katana Blade Crescent + Diagonal Fault-Line Rupture!
      this.vfx.triggerSlashRupture({
        color: this.theme?.accent || '#ff4834',
        accentColor: this.wishColor,
      });
      this.mode = 'ejecting';
      // Cleave lower pouch sharply diagonally down-left along the 31° katana cut!
      this.pose.targetX = -1.15;
      this.pose.targetY = -1.65;
      this.pose.vx = -3.8;
      this.pose.vy = -2.4;
      this.pose.targetRotZ = 0.28;
      this.pose.targetRotX = 0.16;
      return;
    }

    if (useArch === 'seal') {
      // ARCHETYPE D: Wax Seal Cross Fracture + 72-Shard 3D Crystal Shatter!
      this.mode = 'hidden';
      this.bodyGroup.visible = false;
      this.vfx.triggerCrystalShatter({
        color: this.theme?.gold || '#ecc064',
        accentColor: this.theme?.accent || '#d83828',
        onReveal: onArchetypeReveal,
      });
      return;
    }

    if (useArch === 'vortex') {
      // ARCHETYPE E: 6-Tendril Singularity Implosion -> Starlight Burst!
      this.mode = 'imploding';
      this.pose.targetY = 0;
      this.pose.targetRotZ = 1.65;
      this.vfx.triggerVortexImplosion({
        color: this.theme?.accent || '#98c8ff',
        coreColor: '#ffffff',
        onImplosionPop: () => {
          this.mode = 'hidden';
          this.bodyGroup.visible = false;
          this.triggerStageImpact({ color: this.theme?.accent || '#98c8ff', shock: 0.92, chroma: 0.56, shake: 0.15, impactFrame: 0.26 });
          onArchetypeReveal?.();
        },
      });
      return;
    }

    if (useArch === 'yugioh') {
      // ARCHETYPE A: 1-3 3D Fractal Lightning Strikes + Ace Monster Silhouette Flash!
      const strikes = maxRank >= 4 ? 3 : maxRank >= 3 ? 2 : 1;
      this.vfx.triggerDuelLightning({
        strikes,
        color: this.theme?.accent || '#62d4ff',
        accentColor: this.wishColor,
        silhouetteImg,
      });
    }

    this.mode = 'ejecting';
    this.pose.targetY = -1.28;
    this.pose.vy = -3.6;
    this.pose.targetRotX = 0.14;
    this.pose.targetRotY = 0;
    this.pose.targetRotZ = 0;
  }

  emitCardVoxelBurst(cardPalette, count = 24) {
    this.vfx.emitCardVoxelBurst(cardPalette, count);
  }

  /** Trigger optical impact punch + camera shake (reused for Fake-out Upgrade shatter & Graded Slab slam!) */
  triggerStageImpact({ color = '#ffe088', shock = 0.9, chroma = 0.75, shake = 0.16, impactFrame = 0.55 } = {}) {
    this._camShake = Math.max(this._camShake, shake);
    this._camFovBoost = Math.max(this._camFovBoost, 3.2);
    this._flashIntensity = Math.max(this._flashIntensity, 5.5);
    this.flashLight.color.set(color);
    this.post.triggerImpact({
      worldPos: new THREE.Vector3(0, 0, 0),
      color,
      shockStrength: shock,
      chroma,
      bloomBoost: 0.40,
      impactFrame,
    });
  }

  /** Trigger 3D Gold Light Pillar Collapse + 28 Spinning 3D Gold Coins flying to balance HUD! */
  triggerCoinPayout({ targetNdcX = 0.78, targetNdcY = 0.86, onEachCoinArrive = null } = {}) {
    this.triggerStageImpact({ color: '#ffdd66', shock: 0.75, chroma: 0.45, shake: 0.12, impactFrame: 0.35 });
    this.vfx.triggerCoinPayout({ targetNdcX, targetNdcY, onEachCoinArrive });
  }

  dropPouchOut() {
    if (this.mode === 'hidden') return;
    this.mode = 'falling';
    this.pose.vy = -2.4;
    this.pose.targetRotZ = 0.14;
    this.pose.targetRotX = 0.34;
  }

  setPedestalDim(dimmed = false) {
    this.vfx.setPedestalVisibility(dimmed ? 0.42 : 1.0);
  }

  getScreenBounds() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.packRoot.updateMatrixWorld(true);

    const projectLocal = (lx, ly, lz = 0.12) => {
      const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(this.packRoot.matrixWorld);
      v.project(this.camera);
      return {
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h,
      };
    };

    const tl = projectLocal(-PACK_W * 0.5, PACK_H * 0.5);
    const br = projectLocal(PACK_W * 0.5, -PACK_H * 0.5);
    const seamLeft = projectLocal(-PACK_W * 0.5, seamY(0.1));
    const seamRight = projectLocal(PACK_W * 0.5, seamY(0.9));

    return {
      left: Math.min(tl.x, br.x),
      right: Math.max(tl.x, br.x),
      top: Math.min(tl.y, br.y),
      bottom: Math.max(tl.y, br.y),
      width: Math.abs(br.x - tl.x),
      height: Math.abs(br.y - tl.y),
      cx: (tl.x + br.x) * 0.5,
      cy: (tl.y + br.y) * 0.5,
      seamY: (seamLeft.y + seamRight.y) * 0.5,
      seamLeftX: seamLeft.x,
      seamWidth: Math.abs(seamRight.x - seamLeft.x),
    };
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = w / Math.max(1, h);
    this._baseCamZ = w < 720 ? 8.4 : 7.35;
    this.camera.position.z = this._baseCamZ;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.post.resize(w, h, dpr);
  }

  _tick(now) {
    this._raf = requestAnimationFrame(this._tick);
    const rawDt = Math.min(0.05, (now - this._lastT) / 1000);
    this._lastT = now;

    // 5-Beat Hitstop: briefly freeze heavy motion for 50–85ms at rip climax for tactile impact weight!
    let dt = rawDt;
    if (this._hitstopLeft > 0) {
      this._hitstopLeft -= rawDt;
      dt = rawDt * 0.14;
    }
    this._t += dt;

    // Camera FOV punch + damped micro screen-shake
    if (this._camFovBoost > 0.02 || this._camShake > 0.002) {
      this._camFovBoost *= Math.exp(-8.5 * rawDt);
      this._camShake *= Math.exp(-11.0 * rawDt);
      const nextFov = this._baseFov + this._camFovBoost;
      if (Math.abs(this.camera.fov - nextFov) > 0.02) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      const sx = (Math.sin(now * 0.085) + Math.cos(now * 0.143)) * 0.5 * this._camShake;
      const sy = (Math.cos(now * 0.097) - Math.sin(now * 0.131)) * 0.5 * this._camShake;
      this.camera.position.set(sx, sy, this._baseCamZ);
    } else {
      if (Math.abs(this.camera.fov - this._baseFov) > 0.01) {
        this.camera.fov = this._baseFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.set(0, 0, this._baseCamZ);
    }

    // Dynamic pooled climax flash point light
    if (this._flashIntensity > 0.02) {
      this._flashIntensity *= Math.exp(-7.5 * rawDt);
      this.flashLight.intensity = this._flashIntensity;
    } else {
      this.flashLight.intensity = 0;
    }

    const p = this.pose;
    const smooth = 1 - Math.exp(-13 * dt);

    if (this.mode === 'falling') {
      p.vy -= 17 * dt;
      p.y += p.vy * dt;
      p.rotX += (p.targetRotX - p.rotX) * smooth;
      p.rotZ += (p.targetRotZ - p.rotZ) * smooth;
      const alpha = Math.max(0, Math.min(1, 1 - (-p.y - 1.5) / 2.2));
      this.foilMat.opacity = alpha;
      this.backOuterMat.opacity = alpha;
      this.backFinMat.opacity = alpha;
      this.innerFoilMat.opacity = alpha;
      this.tearLipMat.opacity = alpha;
      if (p.y < -5.8) {
        this.bodyGroup.visible = false;
        if (!this.stripFly.active) this.mode = 'hidden';
      }
      this.packRoot.position.set(p.x, p.y, p.z);
      this.packRoot.rotation.set(p.rotX, p.rotY, p.rotZ);
    } else if (this.mode === 'imploding') {
      p.rotZ += 6.2 * dt;
      p.rotY += 4.5 * dt;
      p.scale = Math.max(0.02, p.scale * Math.exp(-6.5 * dt));
      this.packRoot.position.set(p.x, p.y, p.z);
      this.packRoot.rotation.set(p.rotX, p.rotY, p.rotZ);
      this.packRoot.scale.setScalar(p.scale);
    } else if (this.mode !== 'hidden') {
      const stiffness = this.mode === 'ejecting' ? 140 : 185;
      const damping = this.mode === 'ejecting' ? 15 : 16;
      const ax = (p.targetX - p.x) * stiffness - p.vx * damping;
      const ay = (p.targetY - p.y) * stiffness - p.vy * damping;
      p.vx += ax * dt;
      p.vy += ay * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Inertia decay when user flings the pack to inspect its 360° back fin seal!
      if (!this._inspectSpinning && Math.abs(p.velInspectYaw) > 0.005) {
        p.inspectYaw += p.velInspectYaw * dt;
        p.velInspectYaw *= Math.exp(-5.0 * dt);
      }

      const floatY = this.mode === 'sealed' ? Math.sin(this._t * 1.9) * 0.048 : 0;
      const idleRotY = this.mode === 'sealed' && !this._hovering && !this._inspectSpinning
        ? Math.sin(this._t * 0.92) * 0.165
        : 0;
      const idleRotX = this.mode === 'sealed' && !this._hovering && !this._inspectSpinning
        ? Math.cos(this._t * 0.72) * 0.055
        : 0;
      // Tactile resistance tremor intensifies past 52% tear progress!
      const resistTremor = this.mode === 'tearing' && this.tearProgress > 0.05
        ? (0.012 + Math.max(0, this.tearProgress - 0.5) * 0.055)
        : 0;
      const jitterX = resistTremor > 0 ? Math.sin(now * 0.11) * resistTremor : 0;
      const jitterY = resistTremor > 0 ? Math.cos(now * 0.15) * resistTremor * 0.65 : 0;

      const wantRotX = p.targetRotX + idleRotX + p.inspectPitch;
      const wantRotY = p.targetRotY + idleRotY + p.inspectYaw;
      p.rotX += (wantRotX - p.rotX) * smooth;
      p.rotY += (wantRotY - p.rotY) * smooth;
      p.rotZ += (p.targetRotZ - p.rotZ) * smooth;
      p.scale += (1 - p.scale) * smooth;

      this.packRoot.position.set(p.x + jitterX, p.y + floatY + jitterY, p.z);
      this.packRoot.rotation.set(p.rotX, p.rotY, p.rotZ);
      this.packRoot.scale.setScalar(p.scale);
    }

    if (this.stripFly.active) {
      const sf = this.stripFly;
      sf.age += dt;
      sf.vx *= Math.pow(0.985, dt * 60);
      sf.vy -= 10.2 * dt;
      sf.x += sf.vx * dt;
      sf.y += sf.vy * dt;
      sf.z += sf.vz * dt;
      sf.rotX += sf.vrotX * dt;
      sf.rotY += sf.vrotY * dt;
      sf.rotZ += sf.vrotZ * dt;

      this.stripGroup.position.set(sf.x, sf.y, sf.z);
      this.stripGroup.rotation.set(sf.rotX, sf.rotY, sf.rotZ);

      if (sf.age > 1.75 || sf.y < -5.5) {
        sf.active = false;
        this.stripGroup.visible = false;
        if (this.mode === 'falling' && !this.bodyGroup.visible) this.mode = 'hidden';
      }
    }

    // Update 3D Pedestal, Tear Voxels, Voxel Matrix, Lightning, Silhouette & 3D Coins!
    this.vfx.update(dt);

    // Render full HDR Selective Bloom + Optical ImpactPostPass!
    this.post.updateAndRender(rawDt, this._t);
  }
}
