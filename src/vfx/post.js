/**
 * HDR HalfFloat EffectComposer + Selective UnrealBloomPass + Unified Optical ImpactPostPass
 *
 * Strictly follows AAA VFX rules:
 *  - HalfFloatType MSAA render target preserves > 1.0 HDR values for selective bloom
 *  - Bloom threshold >= 1.04 so only hot cores, neon rims, lightning, and glints bloom
 *  - Single unified optical ShaderPass with dormant fast-path when idle
 *  - 100% NaN-safe GLSL (no unguarded pow / normalize / division)
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const ImpactOpticalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAspect: { value: 1.777 },
    uTime: { value: 0.0 },
    uTargetUV: { value: new THREE.Vector2(0.5, 0.5) },
    uShockProgress: { value: 0.0 },
    uShockStrength: { value: 0.0 },
    uChroma: { value: 0.0 },
    uImpactFrame: { value: 0.0 },
    uImpactColor: { value: new THREE.Color('#ffe088') },
    uVignette: { value: 0.24 },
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
    uniform sampler2D tDiffuse;
    uniform float uAspect;
    uniform float uTime;
    uniform vec2 uTargetUV;
    uniform float uShockProgress;
    uniform float uShockStrength;
    uniform float uChroma;
    uniform float uImpactFrame;
    uniform vec3 uImpactColor;
    uniform float uVignette;

    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      float activeFx = uShockStrength + uChroma + uImpactFrame;

      // Dormant fast-path: preserve exact transparent alpha when no optical impact is running
      if (activeFx <= 0.001) {
        vec4 baseCol = texture2D(tDiffuse, uv);
        gl_FragColor = baseCol;
        return;
      }

      vec2 delta = uv - uTargetUV;
      vec2 aspectDelta = vec2(delta.x * uAspect, delta.y);
      float dist = length(aspectDelta);
      vec2 dir = aspectDelta / max(dist, 0.0001);
      vec2 uvDir = vec2(dir.x / max(uAspect, 0.0001), dir.y);

      float ringGlow = 0.0;
      if (uShockStrength > 0.001) {
        float waveR = uShockProgress * 1.15;
        float bandD = (dist - waveR) / 0.072;
        float ring = exp(-(bandD * bandD));
        float falloff = 1.0 - smoothstep(0.55, 1.0, uShockProgress);
        float warp = ring * uShockStrength * falloff * 0.036;
        uv -= uvDir * warp;
        ringGlow = ring * falloff * uShockStrength * 0.48;
      }

      vec2 clampedUv = clamp(uv, vec2(0.001), vec2(0.999));
      vec4 col = texture2D(tDiffuse, clampedUv);

      // Restrained optical chromatic fringe (never smears the artwork!)
      float chromaAmt = uChroma * 0.0052 + ringGlow * 0.0045;
      if (chromaAmt > 0.0004) {
        vec2 cOff = uvDir * chromaAmt;
        vec4 rS = texture2D(tDiffuse, clamp(clampedUv + cOff, vec2(0.001), vec2(0.999)));
        vec4 bS = texture2D(tDiffuse, clamp(clampedUv - cOff, vec2(0.001), vec2(0.999)));
        col.r = mix(col.r, rS.r, 0.82);
        col.b = mix(col.b, bS.b, 0.82);
        col.a = max(col.a, max(rS.a, bS.a));
      }

      // Luminous shockwave ring edge
      if (ringGlow > 0.001) {
        col.rgb += uImpactColor * ringGlow * 0.52;
        col.a = clamp(col.a + ringGlow * 0.34, 0.0, 1.0);
      }

      // Brief 1-3 frame anime/TCG impact speed-line punch on peak climax
      if (uImpactFrame > 0.002) {
        float ang = atan(aspectDelta.y, aspectDelta.x);
        float rays = 0.5 + 0.5 * sin(ang * 26.0 + uTime * 18.0);
        float raysSharp = rays * rays * rays;
        float edgeMask = smoothstep(0.18, 0.85, dist);
        float punch = uImpactFrame * (0.28 + 0.72 * raysSharp * edgeMask);
        col.rgb += uImpactColor * punch * 0.62;
        col.a = clamp(col.a + punch * 0.32, 0.0, 1.0);
      }

      gl_FragColor = col;
    }
  `,
};

export class HdrPostPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const size = new THREE.Vector2();
    renderer.getSize(size);
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);

    // Alpha-preserving HalfFloatType MSAA render target so page CSS backdrop shines seamlessly behind the 3D stage
    const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
    this.hdrTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      samples: isWebGL2 ? 4 : 0,
    });

    this.composer = new EffectComposer(renderer, this.hdrTarget);

    this.renderPass = new RenderPass(scene, camera);
    this.renderPass.clearAlpha = 0;
    this.composer.addPass(this.renderPass);

    // Selective HDR Bloom: restrained studio glow — keeps art & typography razor-sharp!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      0.26, // base strength
      0.22, // tight crisp radius
      1.08  // selective HDR threshold
    );
    // Preserve transparent canvas alpha where bloom luminance is zero so 3D halos float cleanly over DOM cards!
    this.bloomPass.compositeMaterial.fragmentShader = `
      varying vec2 vUv;
      uniform sampler2D blurTexture1;
      uniform sampler2D blurTexture2;
      uniform sampler2D blurTexture3;
      uniform sampler2D blurTexture4;
      uniform sampler2D blurTexture5;
      uniform float bloomStrength;
      uniform float bloomRadius;
      uniform float bloomFactors[NUM_MIPS];
      uniform vec3 bloomTintColors[NUM_MIPS];

      float lerpBloomFactor(const in float factor) {
        float mirrorFactor = 1.2 - factor;
        return mix(factor, mirrorFactor, bloomRadius);
      }

      void main() {
        vec3 b = bloomStrength * (
          lerpBloomFactor(bloomFactors[0]) * bloomTintColors[0] * texture2D(blurTexture1, vUv).rgb +
          lerpBloomFactor(bloomFactors[1]) * bloomTintColors[1] * texture2D(blurTexture2, vUv).rgb +
          lerpBloomFactor(bloomFactors[2]) * bloomTintColors[2] * texture2D(blurTexture3, vUv).rgb +
          lerpBloomFactor(bloomFactors[3]) * bloomTintColors[3] * texture2D(blurTexture4, vUv).rgb +
          lerpBloomFactor(bloomFactors[4]) * bloomTintColors[4] * texture2D(blurTexture5, vUv).rgb
        );
        float a = clamp(max(b.r, max(b.g, b.b)) * 1.15, 0.0, 1.0);
        gl_FragColor = vec4(b, a);
      }
    `;
    this.bloomPass.compositeMaterial.needsUpdate = true;
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.impactPass = new ShaderPass(ImpactOpticalShader);
    this.composer.addPass(this.impactPass);

    // Animated optical impulse state (zero allocation per frame)
    this._baseBloom = 0.26;
    this._bloomBoost = 0;
    this._shock = { active: false, progress: 0, speed: 1.85, strength: 0 };
    this._chroma = 0;
    this._impactFrame = 0;
    this._projTmp = new THREE.Vector3();
    this._enabled = true;
  }

  resize(w, h, dpr = 1) {
    const cw = Math.max(1, w);
    const ch = Math.max(1, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(cw, ch);
    this.bloomPass.resolution.set(cw, ch);
    this.impactPass.uniforms.uAspect.value = cw / ch;
  }

  setBaseBloom(strength = 0.36) {
    this._baseBloom = strength;
  }

  /**
   * Fire synchronized radial shockwave + chromatic dispersion + HDR bloom spike + optional impact frame.
   */
  triggerImpact({
    worldPos = null,
    color = '#ffe28a',
    shockStrength = 1.0,
    chroma = 0.85,
    bloomBoost = 0.42,
    impactFrame = 0.65,
    shockSpeed = 1.75,
  } = {}) {
    if (worldPos) {
      this._projTmp.copy(worldPos).project(this.camera);
      if (this._projTmp.z <= 1.0) {
        this.impactPass.uniforms.uTargetUV.value.set(
          Math.max(0.1, Math.min(0.9, this._projTmp.x * 0.5 + 0.5)),
          Math.max(0.1, Math.min(0.9, this._projTmp.y * 0.5 + 0.5))
        );
      }
    } else {
      this.impactPass.uniforms.uTargetUV.value.set(0.5, 0.52);
    }

    this.impactPass.uniforms.uImpactColor.value.set(color);
    this._shock.active = shockStrength > 0.01;
    this._shock.progress = 0.0;
    this._shock.strength = shockStrength;
    this._shock.speed = shockSpeed;
    this._chroma = Math.max(this._chroma, chroma);
    this._bloomBoost = Math.max(this._bloomBoost, bloomBoost);
    this._impactFrame = Math.max(this._impactFrame, impactFrame);
  }

  setTearCharge(progress, color = '#ffe28a') {
    if (progress > 0.42) {
      const t = (progress - 0.42) / 0.58;
      this.impactPass.uniforms.uImpactColor.value.set(color);
      this._chroma = Math.max(this._chroma, t * t * 0.42);
      this._bloomBoost = Math.max(this._bloomBoost, t * 0.28);
    }
  }

  reset() {
    this._shock.active = false;
    this._shock.progress = 0;
    this._shock.strength = 0;
    this._chroma = 0;
    this._bloomBoost = 0;
    this._impactFrame = 0;
    const u = this.impactPass.uniforms;
    u.uShockProgress.value = 0;
    u.uShockStrength.value = 0;
    u.uChroma.value = 0;
    u.uImpactFrame.value = 0;
    this.bloomPass.strength = this._baseBloom;
  }

  updateAndRender(dt, elapsed) {
    const u = this.impactPass.uniforms;
    u.uTime.value = elapsed;

    if (this._shock.active) {
      this._shock.progress += dt * this._shock.speed;
      if (this._shock.progress >= 1.0) {
        this._shock.active = false;
        this._shock.progress = 0;
        this._shock.strength = 0;
      }
      u.uShockProgress.value = this._shock.progress;
      u.uShockStrength.value = this._shock.strength;
    } else {
      u.uShockStrength.value = 0;
    }

    this._chroma *= Math.exp(-8.5 * dt);
    if (this._chroma < 0.002) this._chroma = 0;
    u.uChroma.value = this._chroma;

    this._impactFrame *= Math.exp(-15.0 * dt);
    if (this._impactFrame < 0.002) this._impactFrame = 0;
    u.uImpactFrame.value = this._impactFrame;

    this._bloomBoost *= Math.exp(-4.2 * dt);
    if (this._bloomBoost < 0.002) this._bloomBoost = 0;
    this.bloomPass.strength = this._baseBloom + this._bloomBoost;

    if (this._enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.hdrTarget?.dispose();
    this.composer?.dispose();
  }
}
