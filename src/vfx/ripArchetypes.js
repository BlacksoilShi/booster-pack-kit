/**
 * Pluggable 5-Beat 3D Rip Archetype VFX Engine + 3D Studio Pedestal + 3D Coin Payout
 *
 * Lives INSIDE the HDR Bloom Three.js scene (`vfxRootGroup`) so every emissive core
 * (> 1.04) triggers true selective UnrealBloomPass glow with zero per-frame allocations!
 *
 * Modules included:
 *  1. StudioPedestal3D:
 *     - `pixel`: Dual concentric neon cobalt/violet floor rings + volumetric rim light curtains
 *     - `yugioh`: Carved rotating Ancient Egyptian golden altar ring + obsidian embers + rim curtains
 *     - `celestia`: Celestial astrolabe altar ring + drifting stardust motes
 *  2. TearBurstParticles3D (InstancedMesh):
 *     - `pixel`: Tumbling 3D neon voxel cubes shooting along swipe tangent + upward warm-gold rays
 *     - `yugioh` / `celestia`: Gleaming 3D metallic foil shards & plasma diamonds along swipe tangent
 *  3. Archetype A — VoxelRebuildVFX (`pixel_voxel`, honoring @Ayoubka_ XP+ Pixel Pack):
 *     - 16 x 22 (352-instance) 3D colored cube matrix sampling the pack front albedo,
 *       exploding along Z with depth turbulence + HDR pulse, then inverting & converging
 *       into the target card's color map before seamless handoff to <relight-card>'s
 *       De-Pixelation Mosaic Sweep shader!
 *  4. Archetype B — MillenniumLightningVFX (`yugioh_lightning`, honoring Master Duel):
 *     - 1–3 dynamic camera-facing 3D fractal lightning bolts (DynamicDrawUsage ribbons)
 *       with blazing HDR cyan-gold cores + expanding Egyptian golden rune ring +
 *       massive translucent Hero Monster Silhouette flash (sampled from top card's mask.png)!
 *  5. CoinPayoutVFX (3D Spinning Gold Coins + Vertical HDR Light Pillar Collapse):
 *     - Blazing vertical gold pillar dissolves card -> explodes into 28 thick metallic 3D coins
 *       arcing along quadratic Bezier curves straight into the top-right Balance Capsule!
 */

import * as THREE from 'three';

const _m4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _col = new THREE.Color();
const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();
const _tmpC = new THREE.Vector3();

function seededRand(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Sample a 2D image/canvas into a compact cols x rows RGB Float32Array */
function sampleImageGrid(source, cols, rows) {
  const out = new Float32Array(cols * rows * 3);
  if (!source) {
    for (let i = 0; i < cols * rows; i++) {
      out[i * 3] = 0.28;
      out[i * 3 + 1] = 0.48;
      out[i * 3 + 2] = 0.95;
    }
    return out;
  }
  const c = document.createElement('canvas');
  c.width = cols;
  c.height = rows;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, cols, rows);
  const data = ctx.getImageData(0, 0, cols, rows).data;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      // Flip Y so row 0 is bottom in 3D space
      const srcY = rows - 1 - r;
      const sp = (srcY * cols + col) * 4;
      const dp = (r * cols + col) * 3;
      out[dp] = data[sp] / 255;
      out[dp + 1] = data[sp + 1] / 255;
      out[dp + 2] = data[sp + 2] / 255;
    }
  }
  return out;
}

/** Soft volumetric curtain material for stage left/right edge rim lights */
function createCurtainMaterial(hexColor, opacity = 0.28) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float xFade = sin(vUv.x * 3.14159);
        float yFade = sin(vUv.y * 3.14159);
        float pulse = 0.86 + 0.14 * sin(uTime * 1.4 + vUv.y * 4.0);
        float a = xFade * xFade * yFade * uOpacity * pulse;
        gl_FragColor = vec4(uColor * 1.25, a);
      }
    `,
  });
}

/** Glowing procedural concentric ring pedestal shader (zero-texture SDF!) */
function createPedestalShader(colorA, colorB) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uStyle: { value: 0 }, // 0: yugioh altar, 1: pixel neon rings, 2: celestia astrolabe
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uTime;
      uniform float uIntensity;
      uniform int uStyle;
      varying vec2 vUv;

      float ringGlow(float r, float target, float width) {
        float d = (r - target) / max(width, 0.001);
        return exp(-(d * d));
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        float outer = ringGlow(r, 0.84, 0.0095);
        float inner = ringGlow(r, 0.62, 0.0080);
        float halo = exp(-(r * r) * 4.5) * 0.14;

        vec3 col = vec3(0.0);
        float alpha = 0.0;

        if (uStyle == 1) {
          // Minimalist XP+ razor-thin dual neon studio floor rings
          float softOuter = ringGlow(r, 0.84, 0.042) * 0.20;
          float softInner = ringGlow(r, 0.62, 0.036) * 0.16;
          float scan = 0.88 + 0.12 * sin(ang * 4.0 - uTime * 1.6);
          col = uColorA * (outer * 1.15 + softOuter) * scan
              + uColorB * (inner * 1.05 + softInner + halo);
          alpha = clamp((outer * 0.78 + inner * 0.64 + softOuter + halo) * uIntensity, 0.0, 1.0);
        } else {
          // Restrained museum gold-sapphire hairline altar ring
          float ticks = smoothstep(0.68, 0.96, cos(ang * 24.0 + uTime * 0.35));
          float runeBand = ringGlow(r, 0.73, 0.018) * ticks * 0.42;
          col = uColorA * (outer * 1.05 + runeBand)
              + uColorB * (inner * 0.85 + halo);
          alpha = clamp((outer * 0.72 + inner * 0.56 + runeBand * 0.45 + halo) * uIntensity, 0.0, 1.0);
        }

        // Edge falloff
        float edge = 1.0 - smoothstep(0.88, 1.0, r);
        gl_FragColor = vec4(col * uIntensity, alpha * edge);
      }
    `,
  });
}

export class RipVfxEngine {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this._archetype = 'yugioh'; // 'yugioh' | 'pixel' | 'celestia'
    this._time = 0;

    this._buildPedestal();
    this._buildTearParticles();
    this._buildVoxelMatrix();
    this._buildLightningSystem();
    this._buildSilhouettePlane();
    this._buildCoinPayout();
    this._buildSlashRupture();
    this._buildCrystalShatter();
    this._buildVortexGate();
  }

  /* ==================== 1. 3D STUDIO PEDESTAL & VOLUMETRIC RIM CURTAINS ==================== */
  _buildPedestal() {
    this.pedestalGroup = new THREE.Group();
    this.root.add(this.pedestalGroup);

    this.pedestalMat = createPedestalShader('#e6c272', '#4c9cff');
    const diskGeo = new THREE.PlaneGeometry(4.5, 4.5);
    this.pedestalMesh = new THREE.Mesh(diskGeo, this.pedestalMat);
    this.pedestalMesh.rotation.x = -Math.PI * 0.44;
    this.pedestalMesh.position.set(0, -1.86, -0.35);
    this.pedestalGroup.add(this.pedestalMesh);

    // Keep side curtains invisible (pure clean dark studio backdrop — zero loud neon wall blobs!)
    this.leftCurtainMat = createCurtainMaterial('#284898', 0.0);
    this.rightCurtainMat = createCurtainMaterial('#523298', 0.0);
    const curtainGeo = new THREE.PlaneGeometry(1, 1);
    this.leftCurtain = new THREE.Mesh(curtainGeo, this.leftCurtainMat);
    this.rightCurtain = new THREE.Mesh(curtainGeo, this.rightCurtainMat);
    this.leftCurtain.visible = false;
    this.rightCurtain.visible = false;
    this.pedestalGroup.add(this.leftCurtain, this.rightCurtain);

    // Subtle upward warm-gold god-ray sheet behind top tear seam
    this.godRayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#ffe28a') },
        uIntensity: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        uniform float uIntensity;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          if (uIntensity <= 0.002) discard;
          vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
          float r = length(vec2(p.x * 1.25, max(0.0, p.y)));
          float ang = atan(p.x, max(0.05, p.y));
          float rays = 0.52 + 0.48 * sin(ang * 14.0 + uTime * 2.2) * cos(ang * 7.0 - uTime * 1.4);
          // Strict zero-at-boundary elliptical mask prevents any rectangular plane cutoff under Bloom!
          float edgeX = smoothstep(0.0, 0.30, vUv.x) * smoothstep(1.0, 0.70, vUv.x);
          float edgeY = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.38, vUv.y);
          float edgeMask = edgeX * edgeX * edgeY;
          float fan = exp(-r * 2.35) * edgeMask;
          float core = exp(-((p.x * 3.1) * (p.x * 3.1) + (p.y * 5.6) * (p.y * 5.6))) * edgeMask;
          float val = (fan * (0.45 + 0.75 * rays) + core * 1.65) * uIntensity;
          gl_FragColor = vec4(uColor * (1.2 + core * 1.35), clamp(val, 0.0, 1.0));
        }
      `,
    });
    this.godRayMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.2), this.godRayMat);
    this.godRayMesh.position.set(0, 2.02, -0.18);
    this.root.add(this.godRayMesh);
  }

  /* ==================== 2. ZERO-ALLOC 3D TEAR & AMBIENT VOXEL/SHARD PARTICLES ==================== */
  _buildTearParticles() {
    this._maxTearP = 180;
    const cubeGeo = new THREE.BoxGeometry(0.072, 0.072, 0.072);
    this._tearMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      toneMapped: false, // Allows HDR > 1.0 colors to trigger selective Bloom!
    });
    this.tearMesh = new THREE.InstancedMesh(cubeGeo, this._tearMat, this._maxTearP);
    this.tearMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tearMesh.frustumCulled = false;

    this._tearPool = [];
    for (let i = 0; i < this._maxTearP; i++) {
      this._tearPool.push({
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        size: 1,
        sx: 1, sy: 1, sz: 1,
        life: 0, maxLife: 1,
        gravity: 2.2,
        hdr: 1.4,
        r: 1, g: 0.9, b: 0.6,
      });
      _scale.set(0, 0, 0);
      _m4.compose(_pos, _quat, _scale);
      this.tearMesh.setMatrixAt(i, _m4);
      this.tearMesh.setColorAt(i, _col.setRGB(1, 1, 1));
    }
    this.tearMesh.instanceMatrix.needsUpdate = true;
    this.tearMesh.instanceColor.needsUpdate = true;
    this.root.add(this.tearMesh);
    this._tearCursor = 0;
  }

  emitTearDebris(worldX, worldY, worldZ, { count = 6, dirX = 1, tierColor = '#ffd866', isPixel = false, cardPalette = null } = {}) {
    const baseCol = new THREE.Color(tierColor);
    const palette = Array.isArray(cardPalette) && cardPalette.length
      ? cardPalette.map((hex) => new THREE.Color(hex))
      : isPixel
        ? [baseCol, new THREE.Color('#dcecff'), new THREE.Color('#ffe494'), new THREE.Color('#ffffff')]
        : [baseCol, new THREE.Color('#ffffff'), new THREE.Color('#ffd870'), new THREE.Color('#e8effa')];

    for (let i = 0; i < count; i++) {
      const p = this._tearPool[this._tearCursor];
      this._tearCursor = (this._tearCursor + 1) % this._maxTearP;
      const c = palette[Math.floor(Math.random() * palette.length)];
      const spread = (Math.random() - 0.5) * 1.8;
      p.active = true;
      p.x = worldX + (Math.random() - 0.5) * 0.14;
      p.y = worldY + (Math.random() - 0.5) * 0.08;
      p.z = worldZ + 0.16 + Math.random() * 0.25;
      p.vx = dirX * (0.8 + Math.random() * 1.9) + spread * 0.9;
      p.vy = (isPixel ? 1.4 : 0.85) + Math.random() * 2.3;
      p.vz = (Math.random() - 0.25) * 1.8;
      p.rx = Math.random() * 6.28;
      p.ry = Math.random() * 6.28;
      p.rz = Math.random() * 6.28;
      p.vrx = (Math.random() - 0.5) * 9;
      p.vry = (Math.random() - 0.5) * 9;
      p.vrz = (Math.random() - 0.5) * 9;
      p.size = isPixel ? (0.75 + Math.random() * 1.15) : (0.55 + Math.random() * 0.85);
      p.sx = isPixel ? 1 : 1.5;
      p.sy = isPixel ? 1 : 0.45;
      p.sz = isPixel ? 1 : 0.22;
      p.life = 0;
      p.maxLife = isPixel ? (0.65 + Math.random() * 0.55) : (0.48 + Math.random() * 0.40);
      p.gravity = isPixel ? 1.65 : 2.9;
      p.hdr = isPixel ? 1.75 : 1.55;
      p.r = c.r;
      p.g = c.g;
      p.b = c.b;
    }
  }

  /** Burst card-colored 3D voxel cubes around the center stage when cycling cards in Voxel mode */
  emitCardVoxelBurst(cardPalette = ['#dcecff', '#48b8ff', '#ffe494'], count = 26) {
    const colors = (Array.isArray(cardPalette) && cardPalette.length ? cardPalette : ['#dcecff', '#ffe494'])
      .map((hex) => new THREE.Color(hex));
    for (let i = 0; i < count; i++) {
      const p = this._tearPool[this._tearCursor];
      this._tearCursor = (this._tearCursor + 1) % this._maxTearP;
      const c = colors[i % colors.length];
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const rx = Math.cos(ang);
      const ry = Math.sin(ang);
      p.active = true;
      p.x = rx * (0.72 + Math.random() * 0.35);
      p.y = ry * (1.05 + Math.random() * 0.45);
      p.z = 0.25 + Math.random() * 0.35;
      p.vx = rx * (1.1 + Math.random() * 1.45);
      p.vy = ry * (1.1 + Math.random() * 1.35) + 0.45;
      p.vz = 0.6 + Math.random() * 1.4;
      p.rx = Math.random() * 6.28;
      p.ry = Math.random() * 6.28;
      p.rz = Math.random() * 6.28;
      p.vrx = (Math.random() - 0.5) * 8;
      p.vry = (Math.random() - 0.5) * 8;
      p.vrz = (Math.random() - 0.5) * 8;
      p.size = 0.85 + Math.random() * 0.95;
      p.sx = 1; p.sy = 1; p.sz = 1;
      p.life = 0;
      p.maxLife = 0.58 + Math.random() * 0.42;
      p.gravity = 1.15;
      p.hdr = 1.25;
      p.r = c.r; p.g = c.g; p.b = c.b;
    }
  }

  /* ==================== 3. ARCHETYPE A: 16x22 3D VOXEL SHATTER -> REBUILD ==================== */
  _buildVoxelMatrix() {
    this._vCols = 16;
    this._vRows = 22;
    this._vCount = this._vCols * this._vRows; // 352 crisp 3D cubes!

    const packW = 1.94;
    const packH = 2.86;
    const cellW = packW / this._vCols;
    const cellH = packH / this._vRows;

    const geo = new THREE.BoxGeometry(cellW * 0.88, cellH * 0.88, cellW * 0.88);
    this._voxelMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.36,
      metalness: 0.12,
      emissive: new THREE.Color('#1a2038'),
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 1,
    });
    this.voxelMesh = new THREE.InstancedMesh(geo, this._voxelMat, this._vCount);
    this.voxelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.voxelMesh.frustumCulled = false;
    this.voxelMesh.visible = false;

    this._voxels = [];
    for (let r = 0; r < this._vRows; r++) {
      for (let c = 0; c < this._vCols; c++) {
        const idx = r * this._vCols + c;
        const bx = (c + 0.5 - this._vCols * 0.5) * cellW;
        const by = (r + 0.5 - this._vRows * 0.5) * cellH;
        const dist = Math.hypot(bx, by);
        const ang = Math.atan2(by, bx);
        const s1 = seededRand(idx * 3.1 + 1.7);
        const s2 = seededRand(idx * 5.3 + 9.2);
        const s3 = seededRand(idx * 7.9 + 4.1);
        this._voxels.push({
          bx, by,
          // Tight, cohesive sculptural 3D pixel wave (never scatters off-screen into flat grey dust!)
          ex: bx + Math.cos(ang) * (0.14 + s1 * 0.44) + (s2 - 0.5) * 0.22,
          ey: by + Math.sin(ang) * (0.12 + s2 * 0.42) + (s3 - 0.5) * 0.20,
          ez: (s1 - 0.36) * 1.48 + (1.2 - dist) * 0.34,
          rotSpeedX: (s1 - 0.5) * 10,
          rotSpeedY: (s2 - 0.5) * 10,
          rotSpeedZ: (s3 - 0.5) * 7,
          delay: (1.0 - r / this._vRows) * 0.16 + s3 * 0.06,
          tx: bx * 0.96,
          ty: by * 0.96,
          srcR: 0.22, srcG: 0.42, srcB: 0.96,
          dstR: 0.20, dstG: 0.35, dstB: 0.92,
        });
        _m4.identity();
        this.voxelMesh.setMatrixAt(idx, _m4);
        this.voxelMesh.setColorAt(idx, _col.setRGB(1, 1, 1));
      }
    }
    this.voxelMesh.instanceMatrix.needsUpdate = true;
    this.voxelMesh.instanceColor.needsUpdate = true;
    this.root.add(this.voxelMesh);

    this._voxelAnim = { active: false, age: 0, duration: 1.18, onConverged: null, firedConverged: false };
  }

  /**
   * Launch Card-Aware 3D Voxel Shatter -> Target Card Reconstruction!
   *  - Dynamically samples BOTH pack cover & target card artwork (`targetImage`) AND adopts
   *    the target card's own signature palette & emissive tint so every pulled card explodes
   *    in its own unmistakable chromatic voxels (crimson/orange for Red-Eyes, emerald/violet
   *    for Dark Magician, scarlet/gold for Slifer, ice-silver/sapphire for Blue-Eyes, etc.)!
   */
  triggerVoxelRebuild(packCanvas, targetImage, { onConverged = null, cardPalette = null, cardEmissive = '#1a2038' } = {}) {
    const srcGrid = sampleImageGrid(packCanvas, this._vCols, this._vRows);
    const dstGrid = sampleImageGrid(targetImage, this._vCols, this._vRows);
    const palCols = (Array.isArray(cardPalette) && cardPalette.length ? cardPalette : ['#dcecff', '#ffe494'])
      .map((hex) => new THREE.Color(hex));

    // Dynamically match voxel material emissive tint to THIS card (never fixed blue!)
    this._voxelMat.emissive.set(cardEmissive || '#1a2038');
    this._voxelMat.emissiveIntensity = 0.24;

    // Boost chroma while preserving true hue identity (no grey washout, no blue bias!)
    const boostCardColor = (r, g, b, palCol, tintAmt) => {
      const avg = (r + g + b) / 3;
      let sr = Math.max(0.03, Math.min(1, avg + (r - avg) * 1.75));
      let sg = Math.max(0.03, Math.min(1, avg + (g - avg) * 1.75));
      let sb = Math.max(0.03, Math.min(1, avg + (b - avg) * 1.75));
      if (palCol && tintAmt > 0) {
        sr = sr * (1 - tintAmt) + palCol.r * tintAmt;
        sg = sg * (1 - tintAmt) + palCol.g * tintAmt;
        sb = sb * (1 - tintAmt) + palCol.b * tintAmt;
      }
      return [sr, sg, sb];
    };

    for (let i = 0; i < this._vCount; i++) {
      const v = this._voxels[i];
      const palCol = palCols[i % palCols.length];
      // Immediately showcase THIS card's true 16x22 artwork colors + signature voxel palette right on shatter
      // (only 18% pack-foil shell memory at t=0, transitioning to 100% authentic card mosaic!)
      const mixR = dstGrid[i * 3] * 0.82 + srcGrid[i * 3] * 0.18;
      const mixG = dstGrid[i * 3 + 1] * 0.82 + srcGrid[i * 3 + 1] * 0.18;
      const mixB = dstGrid[i * 3 + 2] * 0.82 + srcGrid[i * 3 + 2] * 0.18;
      [v.srcR, v.srcG, v.srcB] = boostCardColor(mixR, mixG, mixB, palCol, 0.34);
      const dstLuma = dstGrid[i * 3] * 0.3 + dstGrid[i * 3 + 1] * 0.59 + dstGrid[i * 3 + 2] * 0.11;
      const accentBoost = dstLuma > 0.52 ? 0.22 : 0.10;
      [v.dstR, v.dstG, v.dstB] = boostCardColor(dstGrid[i * 3], dstGrid[i * 3 + 1], dstGrid[i * 3 + 2], palCol, accentBoost);
    }

    this._voxelAnim.active = true;
    this._voxelAnim.age = 0;
    this._voxelAnim.duration = 1.12;
    this._voxelAnim.onConverged = onConverged;
    this._voxelAnim.firedConverged = false;
    this.voxelMesh.visible = true;
    this._voxelMat.opacity = 1;
  }

  /* ==================== 4. ARCHETYPE B: YU-GI-OH! 3D FRACTAL LIGHTNING + SILHOUETTE ==================== */
  _buildLightningSystem() {
    this._bolts = [];
    this._boltSegs = 22;
    for (let b = 0; b < 3; b++) {
      const vertCount = (this._boltSegs + 1) * 2;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);
      const idx = [];
      for (let i = 0; i <= this._boltSegs; i++) {
        const t = i / this._boltSegs;
        uvs[i * 4] = 0;
        uvs[i * 4 + 1] = t;
        uvs[i * 4 + 2] = 1;
        uvs[i * 4 + 3] = t;
        if (i < this._boltSegs) {
          const a = i * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(idx);

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uEdgeColor: { value: new THREE.Color('#58dcff') },
          uAlpha: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform vec3 uCoreColor;
          uniform vec3 uEdgeColor;
          uniform float uAlpha;
          varying vec2 vUv;
          void main() {
            if (uAlpha <= 0.002) discard;
            float d = abs(vUv.x - 0.5) * 2.0;
            float core = exp(-(d * d) * 14.0);
            float halo = exp(-(d * d) * 2.8);
            float tipFade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
            vec3 col = mix(uEdgeColor * 2.1, uCoreColor * 3.4, core);
            gl_FragColor = vec4(col, (halo * 0.85 + core * 0.45) * tipFade * uAlpha);
          }
        `,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this._bolts.push({
        mesh,
        geo,
        mat,
        active: false,
        delay: 0,
        age: 0,
        duration: 0.44,
        seed: b * 17.3 + 1.1,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        width: 0.14,
      });
    }
  }

  _rebuildBoltGeometry(bolt, jitterSeed) {
    const posAttr = bolt.geo.getAttribute('position');
    const arr = posAttr.array;
    const N = this._boltSegs;
    let ptr = 0;

    for (let i = 0; i <= N; i++) {
      const t = i / N;
      _tmpA.lerpVectors(bolt.start, bolt.end, t);
      const env = Math.sin(t * Math.PI);
      const jx = (seededRand(bolt.seed + i * 3.7 + jitterSeed * 19.1) - 0.5) * 0.72 * env;
      const jy = (seededRand(bolt.seed + i * 5.1 + jitterSeed * 11.7) - 0.5) * 0.18 * env;
      const jz = (seededRand(bolt.seed + i * 8.3 + jitterSeed * 7.3) - 0.5) * 0.42 * env;
      _tmpA.x += jx;
      _tmpA.y += jy;
      _tmpA.z += jz;

      // Camera-facing perpendicular ribbon width
      const halfW = bolt.width * (0.42 + 0.58 * (1.0 - t * 0.55));
      arr[ptr++] = _tmpA.x - halfW;
      arr[ptr++] = _tmpA.y;
      arr[ptr++] = _tmpA.z;
      arr[ptr++] = _tmpA.x + halfW;
      arr[ptr++] = _tmpA.y;
      arr[ptr++] = _tmpA.z;
    }
    posAttr.needsUpdate = true;
  }

  _buildSilhouettePlane() {
    this._silTex = null;
    this._silMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uMaskTex: { value: null },
        uColor: { value: new THREE.Color('#ffd86b') },
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uMaskTex;
        uniform vec3 uColor;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          if (uAlpha <= 0.002) discard;
          float m = texture2D(uMaskTex, vUv).r;
          // Crisp edge + fiery inner energy silhouette with soft border fade (zero quad edge!)
          float edgeMask = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x)
                         * smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float mL = texture2D(uMaskTex, vUv + vec2(-0.008, 0.0)).r;
          float mR = texture2D(uMaskTex, vUv + vec2(0.008, 0.0)).r;
          float mU = texture2D(uMaskTex, vUv + vec2(0.0, 0.008)).r;
          float mD = texture2D(uMaskTex, vUv + vec2(0.0, -0.008)).r;
          float rim = clamp((abs(mL - mR) + abs(mU - mD)) * 2.2, 0.0, 1.0);
          float body = smoothstep(0.32, 0.72, m);
          float val = (body * 0.42 + rim * 1.45) * edgeMask;
          vec3 col = uColor * (1.2 + rim * 1.6);
          gl_FragColor = vec4(col, val * uAlpha);
        }
      `,
    });
    this._silMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 5.2), this._silMat);
    this._silMesh.position.set(0, 0.15, -0.95);
    this._silMesh.visible = false;
    this.root.add(this._silMesh);
    this._silAnim = { active: false, age: 0, duration: 0.92 };
  }

  /**
   * Launch Yu-Gi-Oh! Master Duel-style 1–3 3D Fractal Lightning Strikes + Ace Monster Silhouette Flash!
   */
  triggerDuelLightning({ strikes = 3, color = '#62d8ff', accentColor = '#ffd868', silhouetteImg = null } = {}) {
    const count = Math.max(1, Math.min(3, strikes));
    const starts = [
      new THREE.Vector3(-0.35, 3.6, 0.2),
      new THREE.Vector3(1.15, 3.5, 0.35),
      new THREE.Vector3(-1.25, 3.4, 0.3),
    ];
    const ends = [
      new THREE.Vector3(0.05, -0.4, 0.25),
      new THREE.Vector3(0.42, -0.9, 0.1),
      new THREE.Vector3(-0.48, -0.85, 0.15),
    ];

    for (let i = 0; i < 3; i++) {
      const bolt = this._bolts[i];
      if (i < count) {
        bolt.active = true;
        bolt.delay = i * 0.11;
        bolt.age = 0;
        bolt.duration = 0.42;
        bolt.start.copy(starts[i]);
        bolt.end.copy(ends[i]);
        bolt.width = i === 0 ? 0.19 : 0.13;
        bolt.mat.uniforms.uEdgeColor.value.set(i === 1 ? accentColor : color);
        bolt.mesh.visible = false;
      } else {
        bolt.active = false;
        bolt.mesh.visible = false;
      }
    }

    // Flash massive Ace Monster Silhouette behind the altar for SSR/UR/SP pulls!
    if (silhouetteImg && silhouetteImg.naturalWidth > 0) {
      if (this._silTex) this._silTex.dispose();
      this._silTex = new THREE.Texture(silhouetteImg);
      this._silTex.needsUpdate = true;
      this._silMat.uniforms.uMaskTex.value = this._silTex;
      this._silMat.uniforms.uColor.value.set(accentColor);
      this._silAnim.active = true;
      this._silAnim.age = 0;
      this._silMesh.visible = true;
    }
  }

  /* ==================== 5. 3D GOLD LIGHT PILLAR COLLAPSE + SPINNING COINS PAYOUT ==================== */
  _buildCoinPayout() {
    // Blazing vertical golden pillar when dissolving a card into coins (@Ayoubka_ right screen!)
    this._pillarMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color('#ffda66') },
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          if (uAlpha <= 0.002) discard;
          float dx = abs(vUv.x - 0.5) * 2.0;
          float dy = abs(vUv.y - 0.5) * 2.0;
          float core = smoothstep(0.95, 0.25, dx) * smoothstep(1.0, 0.45, dy);
          float glow = exp(-(dx * dx) * 3.8) * (1.0 - smoothstep(0.65, 1.0, dy));
          vec3 col = mix(uColor * 2.1, vec3(2.8, 2.6, 2.0), core);
          gl_FragColor = vec4(col, clamp((core + glow * 0.65) * uAlpha, 0.0, 1.0));
        }
      `,
    });
    this._pillarMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.35), this._pillarMat);
    this._pillarMesh.position.set(0, 0.05, 0.45);
    this._pillarMesh.visible = false;
    this.root.add(this._pillarMesh);
    this._pillarAnim = { active: false, age: 0, duration: 0.42 };

    // 28 crisp metallic 3D gold coins (low emissive so metallic shading & rim glint read cleanly!)
    this._coinCount = 28;
    const coinGeo = new THREE.CylinderGeometry(0.142, 0.142, 0.036, 24);
    coinGeo.rotateX(Math.PI * 0.5);
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#f5c84c',
      emissive: '#784808',
      emissiveIntensity: 0.24,
      metalness: 0.96,
      roughness: 0.15,
    });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, this._coinCount);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.visible = false;
    this.root.add(this.coinMesh);

    this._coins = [];
    for (let i = 0; i < this._coinCount; i++) {
      this._coins.push({
        active: false,
        age: 0,
        delay: 0,
        duration: 0.85,
        p0: new THREE.Vector3(),
        p1: new THREE.Vector3(),
        p2: new THREE.Vector3(),
        vrx: 0, vry: 0, vrz: 0,
      });
    }
    this._coinActiveCount = 0;
  }

  /**
   * Dissolve card into golden HDR pillar -> burst 28 spinning 3D coins to target screen NDC (top-right balance)!
   */
  triggerCoinPayout({ targetNdcX = 0.78, targetNdcY = 0.86, onEachCoinArrive = null } = {}) {
    this._pillarAnim.active = true;
    this._pillarAnim.age = 0;
    this._pillarMesh.visible = true;
    this._pillarMesh.scale.set(1.15, 1.0, 1);

    // Project target NDC onto z = 0.4 plane
    const dist = this.camera.position.z - 0.4;
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * dist;
    const halfW = halfH * this.camera.aspect;
    const tx = targetNdcX * halfW;
    const ty = targetNdcY * halfH;

    this._onCoinArrive = onEachCoinArrive;
    this._coinActiveCount = this._coinCount;
    this.coinMesh.visible = true;

    for (let i = 0; i < this._coinCount; i++) {
      const c = this._coins[i];
      const ang = (i / this._coinCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const rad = 1.15 + Math.random() * 1.55;
      c.active = true;
      c.age = 0;
      c.delay = 0.08 + i * 0.022;
      c.duration = 0.78 + Math.random() * 0.26;
      c.p0.set((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.48, 0.48);
      c.p1.set(Math.cos(ang) * rad, Math.sin(ang) * rad - 0.22, 0.95 + Math.random() * 0.55);
      c.p2.set(tx, ty, 0.45);
      c.vrx = 6 + Math.random() * 9;
      c.vry = 9 + Math.random() * 11;
      c.vrz = (Math.random() - 0.5) * 8;
    }
  }

  /* ==================== 6. ARCHETYPE C: 3D KATANA SLASH & FAULT-LINE RUPTURE (`slash`) ==================== */
  _buildSlashRupture() {
    // Sweeping crescent katana blade arc (non-circular tapered slash ribbon!)
    this._slashArcMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color('#ff5238') },
        uCore: { value: new THREE.Color('#fff4cc') },
        uProgress: { value: 0 },
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        uniform vec3 uCore;
        uniform float uProgress;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          if (uAlpha <= 0.002) discard;
          // Crescent taper along X, razor blade profile along Y
          float head = smoothstep(uProgress + 0.06, uProgress - 0.14, vUv.x);
          float tail = smoothstep(max(0.0, uProgress - 0.62), max(0.02, uProgress - 0.12), vUv.x);
          float span = head * tail;
          float arch = sin(vUv.x * 3.14159) * 0.24;
          float dy = abs((vUv.y - 0.5) - arch * 0.65);
          float width = mix(0.02, 0.22, pow(max(0.0001, sin(vUv.x * 3.14159)), 0.7));
          float blade = exp(-pow(dy / max(width, 0.005), 2.0) * 5.2);
          float core = exp(-pow(dy / max(width * 0.28, 0.003), 2.0) * 8.0);
          float a = clamp((blade * 0.9 + core * 0.8) * span * uAlpha, 0.0, 1.0);
          vec3 col = mix(uColor * 1.9, uCore * 2.9, clamp(core, 0.0, 1.0));
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this._slashArcMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.75), this._slashArcMat);
    this._slashArcMesh.rotation.z = 0.54; // ~31° diagonal Iaido cut!
    this._slashArcMesh.position.set(0, 0.04, 0.62);
    this._slashArcMesh.visible = false;
    this.root.add(this._slashArcMesh);

    // Glowing diagonal fault-line rift lingering across the cleaved pack
    this._riftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color('#ff5838') },
        uAlpha: { value: 0 },
        uWidth: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        uniform float uAlpha;
        uniform float uWidth;
        varying vec2 vUv;
        void main() {
          if (uAlpha <= 0.002) discard;
          float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          float dy = abs(vUv.y - 0.5) * 2.0;
          float core = exp(-pow(dy / max(0.08 * uWidth, 0.008), 2.0) * 6.0);
          float halo = exp(-pow(dy / max(0.45 * uWidth, 0.04), 2.0) * 2.5);
          vec3 col = mix(uColor * 1.85, vec3(2.8, 2.6, 2.2), core);
          gl_FragColor = vec4(col, clamp((core + halo * 0.55) * endFade * uAlpha, 0.0, 1.0));
        }
      `,
    });
    this._riftMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.52), this._riftMat);
    this._riftMesh.rotation.z = 0.54;
    this._riftMesh.position.set(0, 0.04, 0.52);
    this._riftMesh.visible = false;
    this.root.add(this._riftMesh);

    // 48 Instanced razor spark streaks shooting along the 31° slash tangent
    this._slashSparkCount = 48;
    const spGeo = new THREE.BoxGeometry(0.32, 0.022, 0.022);
    const spMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.96, toneMapped: false });
    this._slashSparksMesh = new THREE.InstancedMesh(spGeo, spMat, this._slashSparkCount);
    this._slashSparksMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._slashSparksMesh.frustumCulled = false;
    this._slashSparksMesh.visible = false;
    this.root.add(this._slashSparksMesh);
    this._slashSparks = [];
    for (let i = 0; i < this._slashSparkCount; i++) {
      this._slashSparks.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.6, r: 1, g: 0.5, b: 0.2, active: false });
    }
    this._slashAnim = { active: false, age: 0, duration: 0.72 };
  }

  triggerSlashRupture({ color = '#ff4834', accentColor = '#ffe488' } = {}) {
    this._slashAnim.active = true;
    this._slashAnim.age = 0;
    this._slashArcMesh.visible = true;
    this._riftMesh.visible = true;
    this._slashSparksMesh.visible = true;
    this._slashArcMat.uniforms.uColor.value.set(color);
    this._slashArcMat.uniforms.uCore.value.set(accentColor);
    this._riftMat.uniforms.uColor.value.set(color);

    const cMain = new THREE.Color(color);
    const cAcc = new THREE.Color(accentColor);
    const cW = new THREE.Color('#ffffff');
    const cosA = Math.cos(0.54);
    const sinA = Math.sin(0.54);

    for (let i = 0; i < this._slashSparkCount; i++) {
      const s = this._slashSparks[i];
      const u = (i / this._slashSparkCount) * 2 - 1;
      const r1 = seededRand(i * 4.7 + 1.3);
      const r2 = seededRand(i * 9.1 + 2.9);
      const sign = i % 2 === 0 ? 1 : -1;
      const spd = 2.6 + r1 * 4.8;
      s.active = true;
      s.x = u * 1.45 * cosA;
      s.y = 0.04 + u * 1.45 * sinA;
      s.z = 0.45 + (r2 - 0.5) * 0.25;
      s.vx = sign * cosA * spd + (r2 - 0.5) * 1.1;
      s.vy = sign * sinA * spd + (r1 - 0.3) * 1.2;
      s.vz = (r2 - 0.35) * 1.8;
      s.life = 0;
      s.maxLife = 0.36 + r1 * 0.34;
      const col = i % 4 === 0 ? cW : i % 2 === 0 ? cAcc : cMain;
      s.r = col.r; s.g = col.g; s.b = col.b;
    }
  }

  /* ==================== 7. ARCHETYPE D: 72-SHARD 3D CRYSTAL SEAL SHATTER (`seal`) ==================== */
  _buildCrystalShatter() {
    // Orthogonal cross fissure flash across the sealed pack
    this._crossMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color('#f4c458') },
        uAlpha: { value: 0 },
        uSpread: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        uniform float uAlpha;
        uniform float uSpread;
        varying vec2 vUv;
        void main() {
          if (uAlpha <= 0.002) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float lim = max(0.05, uSpread);
          float hArm = exp(-abs(p.y) * 28.0) * smoothstep(lim, lim * 0.2, abs(p.x));
          float vArm = exp(-abs(p.x) * 28.0) * smoothstep(lim, lim * 0.2, abs(p.y));
          float core = exp(-dot(p, p) * 20.0);
          float v = clamp((hArm + vArm) * 0.95 + core * 1.4, 0.0, 1.0);
          vec3 col = mix(uColor * 1.9, vec3(2.8, 2.5, 2.0), clamp(core, 0.0, 1.0));
          gl_FragColor = vec4(col, v * uAlpha);
        }
      `,
    });
    this._crossMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.0), this._crossMat);
    this._crossMesh.position.set(0, 0, 0.55);
    this._crossMesh.visible = false;
    this.root.add(this._crossMesh);

    // 72 sharp crystalline shards (Octahedron facets stretched into dark obsidian & gold splinters)
    this._shardCount = 72;
    const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
    this._shardMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.78,
      roughness: 0.18,
      emissive: new THREE.Color('#5a2808'),
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 1,
    });
    this._shardMesh = new THREE.InstancedMesh(shardGeo, this._shardMat, this._shardCount);
    this._shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._shardMesh.frustumCulled = false;
    this._shardMesh.visible = false;
    this.root.add(this._shardMesh);

    this._shards = [];
    for (let i = 0; i < this._shardCount; i++) {
      this._shards.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0,
        sx: 1, sy: 1, sz: 1,
      });
    }
    this._shatterAnim = { active: false, age: 0, duration: 0.96, firedReveal: false, onReveal: null };
  }

  triggerCrystalShatter({ color = '#ecc064', accentColor = '#d83828', onReveal = null } = {}) {
    this._shatterAnim.active = true;
    this._shatterAnim.age = 0;
    this._shatterAnim.firedReveal = false;
    this._shatterAnim.onReveal = onReveal;
    this._crossMesh.visible = true;
    this._shardMesh.visible = true;
    this._shardMat.opacity = 1;
    this._crossMat.uniforms.uColor.value.set(color);

    const cGold = new THREE.Color(color);
    const cAcc = new THREE.Color(accentColor);
    const cObs = new THREE.Color('#28221e');

    for (let i = 0; i < this._shardCount; i++) {
      const s = this._shards[i];
      const r1 = seededRand(i * 3.7 + 0.5);
      const r2 = seededRand(i * 6.3 + 4.1);
      const r3 = seededRand(i * 8.9 + 1.9);
      const col = i % 6;
      const row = Math.floor(i / 6);
      const bx = ((col + 0.5) / 6 - 0.5) * 1.85;
      const by = ((row + 0.5) / 12 - 0.5) * 2.75;
      const ang = Math.atan2(by, bx) + (r1 - 0.5) * 0.45;
      const radialSpd = 1.9 + Math.hypot(bx, by) * 1.85 + r2 * 2.2;
      s.x = bx;
      s.y = by;
      s.z = 0.16 + r3 * 0.18;
      s.vx = Math.cos(ang) * radialSpd;
      s.vy = Math.sin(ang) * radialSpd + 0.95;
      s.vz = 1.2 + r1 * 2.6;
      s.rx = r1 * 6.28; s.ry = r2 * 6.28; s.rz = r3 * 6.28;
      s.vrx = (r1 - 0.5) * 14; s.vry = (r2 - 0.5) * 14; s.vrz = (r3 - 0.5) * 12;
      s.sx = 0.55 + r1 * 0.95;
      s.sy = 1.15 + r2 * 1.35;
      s.sz = 0.24 + r3 * 0.30;

      const pick = i % 5 === 0 ? cAcc : i % 3 === 0 ? cGold : cObs;
      const boost = i % 3 === 0 ? 1.55 : 1.05;
      this._shardMesh.setColorAt(i, _col.setRGB(pick.r * boost, pick.g * boost, pick.b * boost));
    }
    if (this._shardMesh.instanceColor) this._shardMesh.instanceColor.needsUpdate = true;
  }

  /* ==================== 8. ARCHETYPE E: 6-TENDRIL 3D SINGULARITY VORTEX (`vortex`) ==================== */
  _buildVortexGate() {
    // 6 curved 3D inward-suction spline ribbons (non-circular spiral tendrils!)
    this._tendrilCount = 6;
    this._tendrilSegs = 28;
    this._tendrils = [];
    this._tendrilMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color('#98c8ff') },
        uCore: { value: new THREE.Color('#ffffff') },
        uPhase: { value: 0 },
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        uniform vec3 uCore;
        uniform float uPhase;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          if (uAlpha <= 0.002) discard;
          // Traveling bright pulse flowing INWARD along vUv.x (0 = outer tip, 1 = center singularity)
          float pulse = exp(-pow((vUv.x - uPhase) * 3.8, 2.0));
          float across = sin(vUv.y * 3.14159);
          float tipFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
          float a = clamp((0.32 + pulse * 0.95) * across * across * tipFade * uAlpha, 0.0, 1.0);
          vec3 col = mix(uColor * 1.6, uCore * 2.5, clamp(pulse, 0.0, 1.0));
          gl_FragColor = vec4(col, a);
        }
      `,
    });

    for (let k = 0; k < this._tendrilCount; k++) {
      const segs = this._tendrilSegs;
      const positions = new Float32Array((segs + 1) * 2 * 3);
      const uvs = new Float32Array((segs + 1) * 2 * 2);
      const indices = [];
      const baseAng = (k / this._tendrilCount) * Math.PI * 2;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs; // 0 = outer rim, 1 = center singularity
        const rad = (1 - t) * 3.1;
        const ang = baseAng + t * 2.2;
        const cx = Math.cos(ang) * rad;
        const cy = Math.sin(ang) * rad;
        const cz = (1 - t) * 0.45 + 0.35;
        const halfW = (0.04 + Math.sin(t * Math.PI) * 0.12);
        const nx = -Math.sin(ang) * halfW;
        const ny = Math.cos(ang) * halfW;
        const vi = i * 6;
        positions[vi] = cx - nx; positions[vi + 1] = cy - ny; positions[vi + 2] = cz;
        positions[vi + 3] = cx + nx; positions[vi + 4] = cy + ny; positions[vi + 5] = cz;
        const ui = i * 4;
        uvs[ui] = t; uvs[ui + 1] = 0;
        uvs[ui + 2] = t; uvs[ui + 3] = 1;
        if (i < segs) {
          const a = i * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, this._tendrilMat);
      mesh.visible = false;
      this.root.add(mesh);
      this._tendrils.push(mesh);
    }

    // 60 Platinum Starlight Diamond Splinters bursting out after implosion dip!
    this._starCount = 60;
    const starGeo = new THREE.OctahedronGeometry(0.08, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.96, toneMapped: false });
    this._starMesh = new THREE.InstancedMesh(starGeo, starMat, this._starCount);
    this._starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._starMesh.frustumCulled = false;
    this._starMesh.visible = false;
    this.root.add(this._starMesh);
    this._stars = [];
    for (let i = 0; i < this._starCount; i++) {
      this._stars.push({ ang: 0, spd: 3, zSpd: 1, lane: 0, r: 1, g: 1, b: 1 });
    }
    this._vortexAnim = { active: false, age: 0, duration: 0.98, firedPop: false, onImplosionPop: null };
  }

  triggerVortexImplosion({ color = '#98c8ff', coreColor = '#ffffff', onImplosionPop = null } = {}) {
    this._vortexAnim.active = true;
    this._vortexAnim.age = 0;
    this._vortexAnim.firedPop = false;
    this._vortexAnim.onImplosionPop = onImplosionPop;
    this._tendrilMat.uniforms.uColor.value.set(color);
    this._tendrilMat.uniforms.uCore.value.set(coreColor);
    for (const m of this._tendrils) {
      m.visible = true;
      m.rotation.z = 0;
      m.scale.set(1, 1, 1);
    }
    this._starMesh.visible = false;

    const cMain = new THREE.Color(color);
    const cW = new THREE.Color(coreColor);
    for (let i = 0; i < this._starCount; i++) {
      const s = this._stars[i];
      const r1 = seededRand(i * 5.1 + 1.2);
      const r2 = seededRand(i * 7.7 + 3.8);
      // 8-ray geometric starlight lanes (structured, never messy circular cloud!)
      const laneAng = (Math.floor(i % 8) / 8) * Math.PI * 2;
      s.ang = laneAng + (r1 - 0.5) * 0.14;
      s.spd = 2.4 + r2 * 4.2;
      s.zSpd = 0.6 + r1 * 2.0;
      const pick = i % 3 === 0 ? cW : cMain;
      s.r = pick.r; s.g = pick.g; s.b = pick.b;
    }
  }

  /* ==================== THEME & TEAR STATE SYNC ==================== */
  setThemeStyle(style, primaryHex = '#ffd870', secondaryHex = '#58bcff') {
    this._archetype = style === 'pixel' ? 'pixel' : style === 'yugioh' ? 'yugioh' : 'celestia';
    const u = this.pedestalMat.uniforms;
    u.uStyle.value = this._archetype === 'pixel' ? 1 : this._archetype === 'yugioh' ? 0 : 2;
    u.uColorA.value.set(this._archetype === 'pixel' ? '#3c7aff' : primaryHex);
    u.uColorB.value.set(this._archetype === 'pixel' ? '#9c54ff' : secondaryHex);

    this.leftCurtainMat.uniforms.uColor.value.set(
      this._archetype === 'pixel' ? '#2c68ff' : this._archetype === 'yugioh' ? '#d89b36' : '#3a8cff'
    );
    this.rightCurtainMat.uniforms.uColor.value.set(
      this._archetype === 'pixel' ? '#8c48ff' : this._archetype === 'yugioh' ? '#48b8ff' : '#c684ff'
    );
  }

  setTearGlow(progress, wishColor = '#ffe28a') {
    this.godRayMat.uniforms.uColor.value.set(wishColor);
    const target = progress > 0.04 ? Math.min(1.35, Math.pow(progress, 1.35) * 1.35) : 0;
    this.godRayMat.uniforms.uIntensity.value = target;
  }

  setPedestalVisibility(intensity = 1.0) {
    this.pedestalMat.uniforms.uIntensity.value = intensity * 0.66;
  }

  clearTransient() {
    this._voxelAnim.active = false;
    this.voxelMesh.visible = false;
    this._silAnim.active = false;
    this._silMesh.visible = false;
    this._slashAnim.active = false;
    this._slashArcMesh.visible = false;
    this._riftMesh.visible = false;
    this._slashSparksMesh.visible = false;
    this._shatterAnim.active = false;
    this._crossMesh.visible = false;
    this._shardMesh.visible = false;
    this._vortexAnim.active = false;
    for (const m of this._tendrils) m.visible = false;
    this._starMesh.visible = false;
    this.godRayMat.uniforms.uIntensity.value = 0;
    for (const b of this._bolts) {
      b.active = false;
      b.mesh.visible = false;
    }
  }

  /* ==================== ZERO-ALLOC PER-FRAME UPDATE ==================== */
  update(dt) {
    this._time += dt;
    this.pedestalMat.uniforms.uTime.value = this._time;
    this.leftCurtainMat.uniforms.uTime.value = this._time;
    this.rightCurtainMat.uniforms.uTime.value = this._time;
    this.godRayMat.uniforms.uTime.value = this._time;

    // Rapidly decay god-ray after erupt so no lingering wash remains over revealed cards!
    if (this.godRayMat.uniforms.uIntensity.value > 0.001) {
      this.godRayMat.uniforms.uIntensity.value *= Math.exp(-3.8 * dt);
    }

    // 1. Update 3D Tear Voxels / Metallic Foil Shards
    let anyTearDirty = false;
    for (let i = 0; i < this._maxTearP; i++) {
      const p = this._tearPool[i];
      if (!p.active) continue;
      anyTearDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _scale.set(0, 0, 0);
        _m4.compose(_pos.set(0, -99, 0), _quat, _scale);
        this.tearMesh.setMatrixAt(i, _m4);
        continue;
      }
      const u = p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      p.vx *= Math.exp(-1.8 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const s = p.size * (1.0 - u * u);
      _pos.set(p.x, p.y, p.z);
      _euler.set(p.rx, p.ry, p.rz);
      _quat.setFromEuler(_euler);
      _scale.set(s * p.sx, s * p.sy, s * p.sz);
      _m4.compose(_pos, _quat, _scale);
      this.tearMesh.setMatrixAt(i, _m4);

      const boost = p.hdr * (1.0 - u * 0.45);
      this.tearMesh.setColorAt(i, _col.setRGB(p.r * boost, p.g * boost, p.b * boost));
    }
    if (anyTearDirty) {
      this.tearMesh.instanceMatrix.needsUpdate = true;
      if (this.tearMesh.instanceColor) this.tearMesh.instanceColor.needsUpdate = true;
    }

    // 2. Update 16x22 3D Voxel Shatter -> Card Rebuild Matrix!
    if (this._voxelAnim.active) {
      this._voxelAnim.age += dt;
      const tNorm = Math.min(1, this._voxelAnim.age / this._voxelAnim.duration);

      for (let i = 0; i < this._vCount; i++) {
        const v = this._voxels[i];
        const localT = Math.max(0, Math.min(1, (tNorm - v.delay * 0.65) / (1 - v.delay * 0.65)));

        let px, py, pz, rotAmp, sc, colorMix, hdrGlow;
        if (localT < 0.44) {
          // Beat A: Pack shatters outward into 3D floating cube cloud — card colors ignite immediately!
          const p = easeOutExpo(localT / 0.44);
          px = v.bx + (v.ex - v.bx) * p;
          py = v.by + (v.ey - v.by) * p;
          pz = v.ez * p;
          rotAmp = p * 1.1;
          sc = 1.0 + Math.sin(p * Math.PI) * 0.25;
          colorMix = Math.min(1, p * 0.72);
          hdrGlow = 1.04 + p * 0.34;
        } else {
          // Beat B: Voxels lock 100% onto target card's true 16x22 pixel map & converge cleanly!
          const p = easeInOutCubic((localT - 0.44) / 0.56);
          px = v.ex + (v.tx - v.ex) * p;
          py = v.ey + (v.ty - v.ey) * p;
          pz = v.ez * (1.0 - p);
          rotAmp = (1.0 - p) * 1.1;
          sc = 1.0 + (1.0 - p) * 0.14;
          colorMix = 0.72 + p * 0.28;
          hdrGlow = 1.38 - p * 0.30;
        }

        _pos.set(px, py, pz);
        _euler.set(v.rotSpeedX * rotAmp * 0.3, v.rotSpeedY * rotAmp * 0.3, v.rotSpeedZ * rotAmp * 0.2);
        _quat.setFromEuler(_euler);
        _scale.set(sc, sc, sc * (1.0 - colorMix * 0.55));
        _m4.compose(_pos, _quat, _scale);
        this.voxelMesh.setMatrixAt(i, _m4);

        const rr = (v.srcR + (v.dstR - v.srcR) * colorMix) * hdrGlow;
        const gg = (v.srcG + (v.dstG - v.srcG) * colorMix) * hdrGlow;
        const bb = (v.srcB + (v.dstB - v.srcB) * colorMix) * hdrGlow;
        this.voxelMesh.setColorAt(i, _col.setRGB(rr, gg, bb));
      }
      this.voxelMesh.instanceMatrix.needsUpdate = true;
      if (this.voxelMesh.instanceColor) this.voxelMesh.instanceColor.needsUpdate = true;

      if (tNorm >= 0.86 && !this._voxelAnim.firedConverged) {
        this._voxelAnim.firedConverged = true;
        this._voxelAnim.onConverged?.();
      }
      if (tNorm >= 0.86) {
        this._voxelMat.opacity = Math.max(0, 1.0 - (tNorm - 0.86) / 0.14);
      }
      if (tNorm >= 1.0) {
        this._voxelAnim.active = false;
        this.voxelMesh.visible = false;
      }
    }

    // 3. Update Yu-Gi-Oh! 3D Fractal Lightning Bolts (24fps stepped crackling!)
    for (const bolt of this._bolts) {
      if (!bolt.active) continue;
      if (bolt.delay > 0) {
        bolt.delay -= dt;
        continue;
      }
      bolt.age += dt;
      if (bolt.age >= bolt.duration) {
        bolt.active = false;
        bolt.mesh.visible = false;
        continue;
      }
      bolt.mesh.visible = true;
      const u = bolt.age / bolt.duration;
      const stepFrame = Math.floor(bolt.age * 24);
      this._rebuildBoltGeometry(bolt, stepFrame);
      // Fast snap-on flicker, then smooth decay
      const flicker = u < 0.25 ? (0.75 + 0.25 * Math.sin(u * 60)) : Math.pow(1.0 - (u - 0.25) / 0.75, 1.6);
      bolt.mat.uniforms.uAlpha.value = flicker;
    }

    // 4. Update Ace Monster Silhouette Flash
    if (this._silAnim.active) {
      this._silAnim.age += dt;
      const u = this._silAnim.age / this._silAnim.duration;
      if (u >= 1) {
        this._silAnim.active = false;
        this._silMesh.visible = false;
      } else {
        const alpha = u < 0.18 ? (u / 0.18) * 0.72 : Math.pow(1.0 - (u - 0.18) / 0.82, 1.8) * 0.72;
        this._silMat.uniforms.uAlpha.value = alpha;
        const sc = 0.92 + u * 0.24;
        this._silMesh.scale.set(sc, sc, 1);
      }
    }

    // 5. Update Gold Pillar Dissolve + 3D Spinning Gold Coins Bezier Payout!
    if (this._pillarAnim.active) {
      this._pillarAnim.age += dt;
      const u = this._pillarAnim.age / this._pillarAnim.duration;
      if (u >= 1) {
        this._pillarAnim.active = false;
        this._pillarMesh.visible = false;
      } else {
        // Compress horizontally into a blazing laser column, then vanish into coins!
        const sx = u < 0.45 ? (1.25 - (u / 0.45) * 0.88) : 0.37 * (1.0 - (u - 0.45) / 0.55);
        const sy = 1.0 + u * 0.28;
        this._pillarMesh.scale.set(Math.max(0.02, sx), sy, 1);
        this._pillarMat.uniforms.uAlpha.value = u < 0.25 ? u / 0.25 : 1.0 - (u - 0.25) / 0.75;
      }
    }

    if (this._coinActiveCount > 0) {
      let alive = 0;
      for (let i = 0; i < this._coinCount; i++) {
        const c = this._coins[i];
        if (!c.active) {
          _scale.set(0, 0, 0);
          _m4.compose(_pos.set(0, -99, 0), _quat, _scale);
          this.coinMesh.setMatrixAt(i, _m4);
          continue;
        }
        if (c.delay > 0) {
          c.delay -= dt;
          alive++;
          _scale.set(0, 0, 0);
          _m4.compose(_pos.set(0, -99, 0), _quat, _scale);
          this.coinMesh.setMatrixAt(i, _m4);
          continue;
        }
        c.age += dt;
        const u = c.age / c.duration;
        if (u >= 1) {
          c.active = false;
          _scale.set(0, 0, 0);
          _m4.compose(_pos.set(0, -99, 0), _quat, _scale);
          this.coinMesh.setMatrixAt(i, _m4);
          this._onCoinArrive?.();
          continue;
        }
        alive++;
        // Quadratic Bezier: burst outward to p1, then arc smoothly into balance capsule p2!
        const t = easeInOutCubic(u);
        const inv = 1 - t;
        _tmpB.copy(c.p0).multiplyScalar(inv * inv);
        _tmpC.copy(c.p1).multiplyScalar(2 * inv * t);
        _pos.copy(c.p2).multiplyScalar(t * t).add(_tmpB).add(_tmpC);

        _euler.set(c.age * c.vrx, c.age * c.vry, c.age * c.vrz);
        _quat.setFromEuler(_euler);
        const sc = u < 0.14 ? (u / 0.14) : (u > 0.85 ? (1.0 - (u - 0.85) / 0.15) * 0.65 + 0.35 : 1.0);
        _scale.set(sc, sc, sc);
        _m4.compose(_pos, _quat, _scale);
        this.coinMesh.setMatrixAt(i, _m4);
      }
      this.coinMesh.instanceMatrix.needsUpdate = true;
      this._coinActiveCount = alive;
      if (alive === 0) this.coinMesh.visible = false;
    }

    // 6. Update Archetype C: 3D Katana Slash Arc + Fault-Line Rift + Tangent Sparks
    if (this._slashAnim.active) {
      this._slashAnim.age += dt;
      const u = this._slashAnim.age / this._slashAnim.duration;
      if (u >= 1) {
        this._slashAnim.active = false;
        this._slashArcMesh.visible = false;
        this._riftMesh.visible = false;
        this._slashSparksMesh.visible = false;
      } else {
        const arcP = Math.min(1.4, u * 3.8);
        this._slashArcMat.uniforms.uProgress.value = arcP;
        this._slashArcMat.uniforms.uAlpha.value = u < 0.36 ? 1.0 : Math.max(0, 1.0 - (u - 0.36) / 0.24);
        this._riftMat.uniforms.uAlpha.value = u < 0.14 ? u / 0.14 : Math.pow(1.0 - (u - 0.14) / 0.86, 1.5);
        this._riftMat.uniforms.uWidth.value = u < 0.22 ? 1.45 : Math.max(0.2, 1.45 - (u - 0.22) * 1.6);

        for (let i = 0; i < this._slashSparkCount; i++) {
          const s = this._slashSparks[i];
          if (!s.active) continue;
          s.life += dt;
          if (s.life >= s.maxLife) {
            s.active = false;
            _scale.set(0, 0, 0);
            _m4.compose(_pos.set(0, -99, 0), _quat, _scale);
            this._slashSparksMesh.setMatrixAt(i, _m4);
            continue;
          }
          const su = s.life / s.maxLife;
          s.vx *= Math.exp(-2.8 * dt);
          s.vy = s.vy * Math.exp(-2.6 * dt) - 1.4 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          _pos.set(s.x, s.y, s.z);
          _euler.set(0, 0, Math.atan2(s.vy, s.vx));
          _quat.setFromEuler(_euler);
          const sc = 1.0 - su * su;
          _scale.set(sc * 1.25, sc, sc);
          _m4.compose(_pos, _quat, _scale);
          this._slashSparksMesh.setMatrixAt(i, _m4);
          const boost = 2.0 * (1 - su * 0.4);
          this._slashSparksMesh.setColorAt(i, _col.setRGB(s.r * boost, s.g * boost, s.b * boost));
        }
        this._slashSparksMesh.instanceMatrix.needsUpdate = true;
        if (this._slashSparksMesh.instanceColor) this._slashSparksMesh.instanceColor.needsUpdate = true;
      }
    }

    // 7. Update Archetype D: Cross Fracture + 72-Shard 3D Crystal Shatter
    if (this._shatterAnim.active) {
      this._shatterAnim.age += dt;
      const u = this._shatterAnim.age / this._shatterAnim.duration;
      if (u >= 1) {
        this._shatterAnim.active = false;
        this._crossMesh.visible = false;
        this._shardMesh.visible = false;
      } else {
        this._crossMat.uniforms.uSpread.value = Math.min(1.05, u * 4.5);
        this._crossMat.uniforms.uAlpha.value = u < 0.16 ? u / 0.16 : Math.max(0, 1.0 - (u - 0.16) / 0.34);

        const burstT = Math.max(0, u - 0.08);
        for (let i = 0; i < this._shardCount; i++) {
          const s = this._shards[i];
          if (burstT > 0) {
            s.vy -= 4.2 * dt;
            s.vx *= Math.exp(-1.1 * dt);
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.z += s.vz * dt;
            s.rx += s.vrx * dt;
            s.ry += s.vry * dt;
            s.rz += s.vrz * dt;
          }
          const fade = u > 0.62 ? Math.max(0, 1 - (u - 0.62) / 0.38) : 1;
          _pos.set(s.x, s.y, s.z);
          _euler.set(s.rx, s.ry, s.rz);
          _quat.setFromEuler(_euler);
          _scale.set(s.sx * fade, s.sy * fade, s.sz * fade);
          _m4.compose(_pos, _quat, _scale);
          this._shardMesh.setMatrixAt(i, _m4);
        }
        this._shardMesh.instanceMatrix.needsUpdate = true;
        this._shardMat.opacity = u > 0.65 ? Math.max(0, 1 - (u - 0.65) / 0.35) : 1;

        if (u >= 0.34 && !this._shatterAnim.firedReveal) {
          this._shatterAnim.firedReveal = true;
          this._shatterAnim.onReveal?.();
        }
      }
    }

    // 8. Update Archetype E: 6-Tendril 3D Singularity Implosion -> Starlight Lane Burst
    if (this._vortexAnim.active) {
      this._vortexAnim.age += dt;
      const u = this._vortexAnim.age / this._vortexAnim.duration;
      if (u >= 1) {
        this._vortexAnim.active = false;
        for (const m of this._tendrils) m.visible = false;
        this._starMesh.visible = false;
      } else if (u < 0.44) {
        // Beat 1-2: Inward suction spiral ribbons contracting into singularity!
        const p = u / 0.44;
        this._tendrilMat.uniforms.uPhase.value = p * 1.15;
        this._tendrilMat.uniforms.uAlpha.value = p < 0.82 ? 0.95 : (1 - p) / 0.18;
        const sc = 1.0 - p * 0.68;
        for (const m of this._tendrils) {
          m.visible = true;
          m.rotation.z = p * 2.4;
          m.scale.set(sc, sc, 1);
        }
      } else {
        // Beat 3-5: Implosion pop -> structured 8-lane diamond starlight burst!
        for (const m of this._tendrils) m.visible = false;
        if (!this._vortexAnim.firedPop) {
          this._vortexAnim.firedPop = true;
          this._starMesh.visible = true;
          this._vortexAnim.onImplosionPop?.();
        }
        const bp = (u - 0.44) / 0.56;
        const ease = easeOutExpo(bp);
        for (let i = 0; i < this._starCount; i++) {
          const s = this._stars[i];
          const dist = ease * s.spd;
          _pos.set(Math.cos(s.ang) * dist, Math.sin(s.ang) * dist, 0.35 + ease * s.zSpd);
          _euler.set(0, 0, s.ang);
          _quat.setFromEuler(_euler);
          const sc = (1 - bp * bp) * 1.15;
          _scale.set(sc * 2.2, sc * 0.55, sc * 0.55);
          _m4.compose(_pos, _quat, _scale);
          this._starMesh.setMatrixAt(i, _m4);
          const boost = 2.1 * (1 - bp * 0.45);
          this._starMesh.setColorAt(i, _col.setRGB(s.r * boost, s.g * boost, s.b * boost));
        }
        this._starMesh.instanceMatrix.needsUpdate = true;
        if (this._starMesh.instanceColor) this._starMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  dispose() {
    this._silTex?.dispose();
  }
}
