/**
 * <relight-card> — Zero-Dependency Single-File WebGL G-Buffer 3D Parallax & Holographic Relighting Web Component
 *
 * Consumes a single 2x2 Gemini Nano Banana 3 G-Buffer image:
 *   Top-Left     (Q1): RGB Albedo
 *   Top-Right    (Q2): Metric Depth (near = white, far = black)
 *   Bottom-Left  (Q3): OpenGL Tangent-Space 3D Normal Map
 *   Bottom-Right (Q4): Subject / Foil Mask
 *
 * Features:
 *   - Parallax Occlusion Mapping (POM) with 32-step raymarch + 6-step binary refinement + edge anti-tear guard
 *   - Glare-free sRGB-preserving sculptural relighting + 16-step clamped penumbra relief self-shadowing
 *   - Black-ink overprint protection, highlight roll-off shoulder, and bevel-gated chroma-tinted GGX specular
 *   - Tactile SAR fingerprint / guilloché micro-etch grooves (`etch`) + Spot-UV crystal dispersion
 *   - 5 classic holographic finishes plus 5 print finishes (`prism`, `cosmos` w/ vintage orbs, `gold`, `pbr`, `etch` SAR texture)
 *   - Interactive 2.38x Optical Jeweler's Loupe (`loupe` or Hold Alt) & Live 2D|3D Split Compare (`debug-mode="compare"`)
 *   - Full 360° drag-to-orbit rotation, dynamic metallic slab-edge shimmer, and 4 embossed collector card backs
 *   - Idle sleep + offscreen/tab-hidden pause + backface WebGL skip + WebGL context-loss recovery
 *
 * Zero external dependencies. Drop into any HTML page via <script type="module" src="relight-card.js"></script>.
 */

const VERT_SRC = `#version 100
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Zero-dependency WebGL 1.0 Fragment Shader: POM + Sculptural Relight + SAR Micro-Etch + Optical Loupe
const FRAG_SRC = `#version 100
precision highp float;

varying vec2 vUv;

uniform sampler2D uTex;
uniform vec2  uTexSize;       // Full 2x2 texture size in pixels
uniform vec2  uTilt;          // Normalized tangent view tilt (-1.48..1.48)
uniform vec3  uLightPos;      // Dynamic spotlight position in card tangent space
uniform vec3  uLightColor;    // Key spotlight RGB tint
uniform vec3  uRimColor;      // Secondary rim light RGB tint
uniform float uDepth;         // POM depth amplitude (0.0 .. 0.14, default 0.068)
uniform float uNormalScale;   // Normal relief strength (0.0 .. 2.2, default 1.28)
uniform float uLightPower;    // Spotlight intensity (0.0 .. 2.4, default 1.08)
uniform float uAmbient;       // Base ambient fill (0.15 .. 1.0, default 0.42)
uniform float uMetallic;      // Armor/bevel specular boost (0.0 .. 1.5, default 0.80)
uniform float uShadowStr;     // Heightfield self-shadow strength (0.0 .. 1.0, default 0.58)
uniform float uFoil;          // Holographic foil intensity (0.0 .. 1.5, default 0.72)
uniform int   uFoilRegion;    // Q4 coverage: full, background, subject
uniform int   uLenticular;    // Secondary print: off, ink, gilded
uniform float uPrintMix;      // Uniform across the card, driven by yaw only
uniform int   uFoilMode;      // 0..4 classic, 5..9 print, 10: QCSR 25th, 11: Ink Split, 12: Gold Split
uniform float uEtch;          // Tactile SAR micro-etched ridge intensity (0.0 .. 1.2, default 0.52)
uniform float uReveal;        // 0.0 = dead flat 2D card, 1.0 = full 3D relit holo card
uniform float uWavePos;       // Awakening light sweep progress (-0.4 .. 1.5)
uniform float uTime;          // Elapsed seconds for micro-shimmer
uniform int   uDebugMode;     // 0: Final, 1: Albedo, 2: Depth, 3: Normal, 4: Mask, 5: 2x2 Quad, 6: Clay, 7: 2D|3D Compare
uniform int   uRenderStyle;   // 0: Collector TCG (default), 1: Fine-Art Matte Portrait
uniform float uSplitPos;      // Live 2D|3D split X coordinate (0.08 .. 0.92) when uDebugMode == 7
uniform vec3  uLoupe;         // (uvX, uvY, openProgress 0..1) for 2.38x Optical Jeweler's Loupe
uniform float uFrameBreak;    // 0..1 Automatic G-Buffer 3D Frame-Break metallic inner TCG frame
uniform vec3  uFrameTint;     // Metallic inner frame RGB tint
uniform int   uFrameStyle;    // 0: Ornate Gold, 1: Cyber Neon Pixel, 2: Prismatic Rainbow
uniform float uPixelate;      // 0..1 Dynamic De-Pixelation Mosaic Materialization Sweep
uniform sampler2D uOverlayTex;// High-DPI 1024x1536 Commercial Full-Art TCG Typography & Bevel Overlay
uniform float uHasOverlay;    // 1.0 when commercial TCG overlay texture is bound

// Half-texel guarded 2x2 quadrant sampler (prevents cross-quadrant bilinear bleeding)
vec2 qUv(vec2 uv, vec2 q) {
  vec2 pad = 2.0 / max(uTexSize * 0.5, vec2(64.0));
  vec2 c = clamp(uv, pad, 1.0 - pad);
  return (q + c) * 0.5;
}

vec3 sampleAlbedo(vec2 uv)    { return texture2D(uTex, qUv(uv, vec2(0.0, 1.0))).rgb; }
float sampleDepth(vec2 uv)    { return texture2D(uTex, qUv(uv, vec2(1.0, 1.0))).r; }
vec3 sampleNormalRaw(vec2 uv) { return texture2D(uTex, qUv(uv, vec2(0.0, 0.0))).rgb; }
float sampleMask(vec2 uv)     { return texture2D(uTex, qUv(uv, vec2(1.0, 0.0))).r; }

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 holoSpectrum(float t) {
  return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
}

// Recessed-plane holographic stars (parallax-displaced behind the subject)
float foilBand(float x, float width) {
  float t = x / width;
  return exp(-t * t);
}

// Each cell owns a fixed emboss and a different reflection angle.
vec3 foilStars(vec2 uv, float sweep, float scale) {
  vec2 cell = uv * scale;
  vec2 id = floor(cell);
  float seed = hash21(id);
  vec2 p = fract(cell) - 0.5 + (vec2(hash21(id + 2.4), hash21(id - 7.1)) - 0.5) * 0.42;
  float a = atan(p.y, p.x + 0.00001) + 0.55 * seed;
  float r = (0.11 + 0.16 * seed) * (0.71 + 0.29 * cos(a * 5.0));
  float star = 1.0 - smoothstep(r - 0.044, r + 0.044, length(p));
  float flash = foilBand(sweep + (seed - 0.5) * 0.68, 0.17);
  return step(0.32, seed) * star * (0.06 + 1.35 * flash)
       * (0.34 + holoSpectrum(seed + sweep * 0.68));
}

// Depth-coupled 3D collector print finishes: recessed foil planes drift deeper behind the subject
// (strictly opposite to foreground POM and occluded by cast shadows), while foreground highlights
// wrap along sculpted 3D normals, bevels, and relief shadows.
vec3 printFinish(
  vec3 base, vec2 pomUv, float aspect, vec3 N, vec3 V, vec3 L,
  float ndh, float fresnel, float mask, float relief, float depth,
  float shadow, float bgCast, float strength, float inkGuard
) {
  vec2 p = (pomUv - 0.5) * vec2(aspect, 1.0);
  vec2 tilt = uTilt + (uLightPos.xy - vec2(0.45, 0.55)) * 0.11;
  float normalBend = dot(N.xy, vec2(0.76, -0.58));
  float NdotL = max(dot(N, L), 0.0);
  float shadowMask = mix(0.32, 1.0, shadow);
  float heroInk = mix(0.22, 1.0, inkGuard);

  // Recessed background plane shifts in the TRUE deep direction (+uTilt.x, -uTilt.y), opposite to foreground POM
  vec2 deepOffset = vec2(uTilt.x * aspect, -uTilt.y) * 0.088 * (1.0 - depth);
  vec2 farP = p + deepOffset;
  float d = dot(farP, vec2(0.78, -0.62));
  float sweep = d + dot(tilt, vec2(0.54, -0.40));
  float sculptedSweep = dot(p, vec2(0.78, -0.62)) + dot(tilt, vec2(0.54, -0.40))
                      + normalBend * 0.28 + (depth - 0.5) * 0.22;

  // Strict shadowbox separation: foreground occludes recessed foil AND casts a moving shadow onto it
  float bgPlane = (1.0 - mask * 0.88) * mix(0.26, 1.0, bgCast);
  float heroRidge = mask * (pow(ndh, 8.5) * (0.30 + 0.70 * relief) + fresnel * (0.22 + 0.78 * relief) * 0.56) * shadowMask * heroInk;
  float heroSoft = mask * (smoothstep(0.18, 0.92, NdotL) * (0.14 + 0.86 * relief) * 0.44 + fresnel * relief * 0.54) * shadowMask * heroInk;
  vec3 tint = holoSpectrum(1.30 * sweep + normalBend * 0.45 + tilt.x * 0.45);
  vec3 shine = vec3(0.0);

  if (uFoilMode == 5) {
    // 5: Dual-Depth Parallax Holo — deep cool prism tucked in recessed cavity + opposing warm gilded relief on hero
    float farRib = 0.86 + 0.14 * sin((farP.x * 0.78 - farP.y * 0.62) * 84.0);
    float farBand = (foilBand(sweep - 0.08, 0.13) + 0.38 * foilBand(sweep + 0.25, 0.095)) * bgPlane * farRib;
    float nearCoord = p.x + 0.34 * p.y - tilt.x * 0.54 + tilt.y * 0.24 + normalBend * 0.32 + (depth - 0.5) * 0.28;
    float nearBand = foilBand(nearCoord, 0.14);
    vec3 coolDeep = mix(vec3(0.12, 0.58, 0.96), tint, 0.50);
    vec3 warmNear = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.93, 0.74), pow(ndh, 6.0));
    shine = farBand * coolDeep * 0.40 * inkGuard
          + nearBand * (heroRidge * 1.15 + mask * relief * 0.24 * shadowMask * heroInk) * warmNear
          + heroRidge * coolDeep * 0.20;
  } else if (uFoilMode == 6) {
    // 6: Sparkling Star Holo — two deep parallax star planes behind hero + normal-bent laser prism stripes
    vec2 midP = p + vec2(uTilt.x * aspect, -uTilt.y) * 0.042 * (1.0 - depth * 0.5);
    float bgStripe = foilBand(sweep, 0.018) + 0.68 * foilBand(sweep + 0.062, 0.008)
                   + 0.56 * foilBand(sweep - 0.175, 0.013);
    float heroStripe = foilBand(sculptedSweep, 0.036) + 0.65 * foilBand(sculptedSweep - 0.16, 0.022);
    vec3 stars = foilStars(farP, sweep, 15.0) + foilStars(midP + 0.24, sweep * 1.05, 27.0) * 0.62;
    vec3 prism = 0.24 + holoSpectrum(sweep * 5.2 + farP.y * 0.90 + normalBend * 0.65);
    vec3 bgGlow = bgPlane * (stars * 0.78 + prism * (bgStripe * 0.66 + 0.10 * foilBand(sweep, 0.22)));
    vec3 fgGlow = heroRidge * (0.36 + holoSpectrum(sculptedSweep * 4.2 + 0.18)) * (0.50 + heroStripe * 1.08);
    shine = (bgGlow * inkGuard + fgGlow) * 0.86;
  } else if (uFoilMode == 7) {
    // 7: Illustration Satin-Rim — deep golden backlight behind hero + velvet 3D specular & silhouette rim
    vec2 delta = farP - vec2(-0.10, 0.14) + tilt * vec2(0.46, -0.34);
    float halo = foilBand(length(delta), 0.34);
    vec3 warmTone = mix(vec3(1.0, 0.79, 0.44), holoSpectrum(1.1 * sweep + normalBend * 0.55 + 0.12), 0.30);
    vec3 rimTone = mix(vec3(1.0, 0.86, 0.58), vec3(1.0, 0.64, 0.78), 0.35 + 0.35 * sin(tilt.x * 2.4 + p.y * 2.0));
    float fleck = pow(hash21(floor(p * 145.0)), 13.0) * (0.25 + 0.75 * NdotL) * shadowMask;
    float lumaLift = smoothstep(0.10, 0.65, dot(base, vec3(0.299, 0.587, 0.114)));
    vec3 bgHalo = warmTone * halo * bgPlane * (0.36 + 0.22 * lumaLift) * inkGuard;
    vec3 fgSculpt = warmTone * heroSoft * (0.38 + 0.62 * halo) * 0.46
                  + rimTone * fresnel * mask * (0.26 + 0.74 * relief) * 0.44 * shadowMask * heroInk
                  + vec3(1.0, 0.94, 0.78) * fleck * (bgPlane * 0.46 * inkGuard + heroRidge * 1.25) * 0.72;
    shine = bgHalo + fgSculpt;
  } else if (uFoilMode == 8) {
    // 8: Sculpted Rainbow Secret Rare — pearl-metallic thin-film iridescence bent over 3D normals & depth
    float bgArc = farP.x * 0.86 + farP.y * 0.42 + dot(farP, farP) * 0.44 + dot(tilt, vec2(-0.68, 0.40));
    float fgArc = p.x * 0.86 + p.y * 0.42 + dot(p, p) * 0.38 + dot(tilt, vec2(-0.68, 0.40))
                + normalBend * 0.62 + (depth - 0.5) * 0.38;
    vec3 bgRain = holoSpectrum(1.18 * bgArc + 0.22);
    vec3 fgRain = holoSpectrum(1.22 * fgArc + 0.18);
    bgRain = mix(vec3(dot(bgRain, vec3(0.333))), bgRain, 1.18);
    fgRain = mix(vec3(0.96, 0.94, 0.98), fgRain, 0.72);
    float bgRibbon = foilBand(bgArc, 0.40) * 0.52 + foilBand(bgArc - 0.28, 0.20) * 0.22;
    float fgMetal = heroRidge * 0.84 + mask * relief * smoothstep(0.18, 0.90, NdotL) * 0.19 * shadowMask * heroInk;
    shine = bgRain * bgRibbon * bgPlane * 0.50 * inkGuard
          + fgRain * fgMetal * (0.56 + 0.44 * foilBand(fgArc, 0.52));
  } else {
    // 9: Topographic Micro-Engraved Glitter — Nyquist-safe 3D contour grooves + depth-separated diamond flakes
    float contour = farP.y + 0.042 * sin(farP.x * 11.0 + farP.y * 4.5) + 0.013 * sin(farP.x * 23.0)
                  + depth * 0.40 + dot(N.xy, vec2(0.072, -0.058));
    float lines = 0.5 + 0.5 * cos(6.283185 * contour * 74.0);
    float fineEdge = smoothstep(0.24, 0.90, lines);
    float bgFlake = hash21(floor(farP * 215.0));
    float fgFlake = hash21(floor(p * 235.0));
    float bgSpark = foilBand(sweep + (bgFlake - 0.5) * 0.82, 0.052);
    float fgSpark = foilBand(sculptedSweep + (fgFlake - 0.5) * 0.78, 0.056);
    float hotBg = foilBand(sweep + 0.05 * sin(farP.x * 14.0), 0.22);
    float hotFg = foilBand(sculptedSweep + 0.05 * sin(p.x * 14.0), 0.26);
    vec3 goldPrism = mix(vec3(1.0, 0.84, 0.46), holoSpectrum(1.85 * sweep + normalBend * 0.55 + 0.24 * bgFlake), 0.38);
    vec3 fgGlint = mix(vec3(1.0, 0.90, 0.62), holoSpectrum(2.0 * sculptedSweep + 0.24 * fgFlake), 0.36);
    vec3 bgEtch = goldPrism * bgPlane * (hotBg * (0.04 + 0.33 * fineEdge) + bgSpark * bgSpark * 1.02) * inkGuard;
    vec3 fgEtch = fgGlint * (heroRidge * (0.34 + 0.68 * fineEdge * hotFg) + mask * relief * fgSpark * fgSpark * 0.68 * shadowMask * heroInk);
    float grooveCarve = (1.0 - fineEdge) * hotBg * bgPlane * 0.12 * inkGuard;
    shine = bgEtch * 0.84 + fgEtch * 0.90 - base * grooveCarve;
  }

  return base + strength * shine;
}

// Parallax Occlusion Mapping (centered depth pivot + 32 linear steps + 6 binary refinement steps = 1/2048 precision)
vec2 parallaxOcclusion(vec2 uv, vec3 viewDir, float depthAmp, out float hitDepth) {
  float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float borderGuard = uHasOverlay > 0.5
    ? smoothstep(0.026, 0.088, edgeDist)
    : smoothstep(0.0, 0.042, edgeDist);
  float amp = depthAmp * borderGuard;
  if (amp < 0.0005) {
    hitDepth = sampleDepth(uv);
    return uv;
  }

  vec2 maxShift = (viewDir.xy / max(viewDir.z, 0.50)) * amp;
  vec2 startUv = uv + maxShift * 0.56;
  vec2 endUv   = uv - maxShift * 0.44;
  vec2 deltaUv = (endUv - startUv) / 32.0;

  float curLayer = 1.0;
  float layerStep = 1.0 / 32.0;
  vec2 curUv = startUv;
  float curH = sampleDepth(curUv);

  for (int i = 0; i < 32; i++) {
    if (curLayer <= curH) break;
    curUv += deltaUv;
    curLayer -= layerStep;
    curH = sampleDepth(curUv);
  }

  vec2 loUv = curUv - deltaUv;
  vec2 hiUv = curUv;
  float loL = curLayer + layerStep;
  float hiL = curLayer;
  for (int j = 0; j < 6; j++) {
    vec2 midUv = 0.5 * (loUv + hiUv);
    float midL = 0.5 * (loL + hiL);
    float midH = sampleDepth(midUv);
    if (midL > midH) { loUv = midUv; loL = midL; }
    else             { hiUv = midUv; hiL = midL; }
  }

  vec2 finalUv = 0.5 * (loUv + hiUv);
  hitDepth = sampleDepth(finalUv);
  vec2 minUv = uHasOverlay > 0.5 ? vec2(0.024, 0.018) : vec2(0.002);
  return clamp(finalUv, minUv, vec2(1.0) - minUv);
}

// Multi-scale depth-slope shoulder & crevice AO reconstruction (carves crisp 3D ridges + recessed folds)
vec4 crossHeightDiff(vec2 uv, vec2 radius, float h, float limit) {
  vec4 dh = vec4(
    sampleDepth(uv - vec2(radius.x, 0.0)),
    sampleDepth(uv + vec2(radius.x, 0.0)),
    sampleDepth(uv - vec2(0.0, radius.y)),
    sampleDepth(uv + vec2(0.0, radius.y))
  ) - h;
  return dh * inversesqrt(vec4(1.0) + dh * dh / (limit * limit));
}

vec3 sculptReliefNormal(vec2 uv, float h, vec3 baseN, float amount, out float recess) {
  recess = 0.0;
  if (amount <= 0.001) return baseN;
  vec2 texel = 2.0 / max(uTexSize, vec2(128.0));
  vec4 fine = crossHeightDiff(uv, texel * 2.5, h, 0.06);
  vec4 broad = crossHeightDiff(uv, texel * 11.5, h, 0.16);
  vec4 heights = fine * 3.8 + broad * 1.45;
  vec2 slope = heights.xz - heights.yw;
  recess = clamp(dot(fine * 3.2 + broad * 0.85, vec4(1.0)), -0.45, 0.70);
  float midLift = 1.0 - smoothstep(0.24, 0.82, length(baseN.xy));
  vec2 delta = 0.45 * midLift * baseN.xy + slope * 0.68 * uNormalScale;
  return normalize(vec3(baseN.xy + amount * delta, baseN.z));
}

// Soft moving floating drop shadow cast by foreground silhouette onto the recessed background plane
float floatingDropShadow(vec2 uv, vec3 lightDir, vec3 viewDir, float depthAmp, float baseH) {
  if (uShadowStr <= 0.001 || depthAmp <= 0.001) return 1.0;
  vec2 castDir = (lightDir.xy / max(lightDir.z, 0.50)) * 0.42 - (viewDir.xy / max(viewDir.z, 0.55)) * 0.16;
  float clen = length(castDir);
  if (clen > 1.25) castDir *= (1.25 / clen);
  vec2 proj = castDir * min(depthAmp, 0.11) * 0.58;
  vec2 perp = vec2(-proj.y, proj.x) * 0.34;
  float occ = 0.0;
  float h0 = sampleDepth(uv + proj * 0.42);
  float h1 = sampleDepth(uv + proj * 0.78 + perp);
  float h2 = sampleDepth(uv + proj * 0.78 - perp);
  float h3 = sampleDepth(uv + proj * 1.10);
  float h4 = sampleDepth(uv + proj * 1.42);
  occ += sampleMask(uv + proj * 0.42) * smoothstep(0.06, 0.28, h0 - baseH) * 0.24;
  occ += sampleMask(uv + proj * 0.78 + perp) * smoothstep(0.06, 0.28, h1 - baseH) * 0.19;
  occ += sampleMask(uv + proj * 0.78 - perp) * smoothstep(0.06, 0.28, h2 - baseH) * 0.19;
  occ += sampleMask(uv + proj * 1.10) * smoothstep(0.06, 0.28, h3 - baseH) * 0.24;
  occ += sampleMask(uv + proj * 1.42) * smoothstep(0.06, 0.28, h4 - baseH) * 0.14;
  return clamp(1.0 - occ * clamp(uShadowStr * 0.92, 0.0, 0.76), 0.30, 1.0);
}

// Smooth 16-step clamped penumbra relief shadow toward dynamic key light
float reliefShadow(vec2 uv, float baseH, vec3 lightDir, float depthAmp) {
  if (uShadowStr <= 0.001 || depthAmp <= 0.001) return 1.0;
  vec2 rayDir = lightDir.xy / max(lightDir.z, 0.50);
  float rayLen = length(rayDir);
  if (rayLen > 1.45) rayDir *= (1.45 / rayLen);
  vec2 stepUv = rayDir * min(depthAmp, 0.105) * 0.044;
  float occ = 0.0;
  float wSum = 0.0;
  for (int i = 1; i <= 16; i++) {
    float fi = float(i);
    float t = fi / 16.0;
    vec2 sUv = uv + stepUv * fi;
    float sH = sampleDepth(sUv);
    float rayH = baseH + max(lightDir.z, 0.42) * (t * 0.22);
    float diff = sH - rayH;
    float w = 1.0 - t * 0.70;
    occ += smoothstep(0.008, 0.20, diff) * w;
    wSum += w;
  }
  float softOcc = clamp((occ / max(wSum, 0.001)) * 1.55, 0.0, 1.0);
  return clamp(1.0 - softOcc * uShadowStr, 0.28, 1.0);
}

// Cook-Torrance GGX Microfacet Specular BRDF
float ggxSpecular(vec3 N, vec3 V, vec3 L, float roughness) {
  vec3 H = normalize(V + L);
  float NdotH = max(dot(N, H), 0.0);
  float NdotV = max(dot(N, V), 0.001);
  float NdotL = max(dot(N, L), 0.001);
  float a = roughness * roughness;
  float a2 = a * a;
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * denom * denom + 1e-5);
  float k = (roughness + 1.0) * (roughness + 1.0) * 0.125;
  float Gv = NdotV / (NdotV * (1.0 - k) + k);
  float Gl = NdotL / (NdotL * (1.0 - k) + k);
  return (D * Gv * Gl) / (4.0 * NdotV * NdotL + 0.001);
}

// Multi-layer Cosmos Starlight Glitter (aspect-corrected 4-point flares)
float cosmosSparkle(vec2 uv, vec2 tilt, float mask, float aspect) {
  float stars = 0.0;
  vec2 aspUv = vec2(uv.x * aspect, uv.y);
  vec2 aspTilt = vec2(tilt.x * aspect, tilt.y);
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    vec2 grid = (aspUv + aspTilt * (0.045 + fl * 0.035)) * (36.0 + fl * 28.0);
    vec2 id = floor(grid);
    vec2 f = fract(grid) - 0.5;
    float rnd = hash21(id + fl * 17.3);
    vec2 off = vec2(hash21(id * 1.7 + 3.1), hash21(id * 2.3 + 9.7)) - 0.5;
    vec2 p = f - off * 0.55;
    float d = length(p);
    float crossFlare = exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 6.0)
                     + exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 6.0);
    float core = smoothstep(0.15, 0.0, d);
    float twinkle = pow(0.5 + 0.5 * sin(rnd * 25.0 + tilt.x * 11.0 - tilt.y * 9.0 + uTime * 1.4), 5.0);
    stars += step(0.74, rnd) * (core + crossFlare * 0.62) * twinkle;
  }
  return stars * mix(1.0, 0.32, mask);
}

// Vintage Collector Cosmos Holo Bokeh Discs (classic circular foil orbs in background plane)
float cosmosOrbs(vec2 uv, vec2 tilt, float mask, float aspect) {
  vec2 aspUv = vec2(uv.x * aspect, uv.y);
  vec2 grid = (aspUv + vec2(tilt.x * aspect, tilt.y) * 0.062) * 14.5;
  vec2 id = floor(grid);
  vec2 f = fract(grid) - 0.5;
  float rnd = hash21(id + 41.7);
  vec2 off = (vec2(hash21(id * 2.1 + 1.3), hash21(id * 1.4 + 8.9)) - 0.5) * 0.40;
  float rad = 0.14 + 0.16 * hash21(id + 9.2);
  float d = length(f - off);
  float disc = smoothstep(rad, rad - 0.035, d);
  float catchAng = pow(0.5 + 0.5 * sin(rnd * 19.0 + tilt.x * 9.5 - tilt.y * 8.0), 3.2);
  return step(0.58, rnd) * disc * catchAng * (1.0 - mask * 0.80);
}

// Tactile Japanese SAR Topographic Silk Relief Grain (Moiré-free Nyquist-safe contour shimmer; fine grooves under 2.4x Loupe)
float sarMicroEtch(vec2 uv, float depth, vec2 nXY, float mask, float aspect, float inLens, vec2 tilt) {
  vec2 eUv = vec2(uv.x * aspect, uv.y);
  float tiltFade = 1.0 - 0.62 * clamp(length(tilt) * 0.48, 0.0, 1.0);
  float flow1 = eUv.x * 0.78 + eUv.y * 0.56 + 0.055 * sin(eUv.y * 8.5 + eUv.x * 5.0) + depth * 0.52 + dot(nXY, vec2(0.08, -0.07));
  float flow2 = eUv.x * 0.52 - eUv.y * 0.82 + 0.045 * cos(eUv.x * 7.5 - eUv.y * 6.0) - depth * 0.38;
  float silk = (0.5 + 0.5 * sin(flow1 * 116.0)) * 0.65 + (0.5 + 0.5 * sin(flow2 * 102.0)) * 0.35;
  float fineGroove = 0.5 + 0.5 * sin(flow1 * 260.0 + dot(nXY, vec2(4.0, -3.5)));
  float pattern = mix(silk * tiltFade, mix(silk, fineGroove, 0.65), inLens);
  float reliefWeight = mix(0.24, 1.0, smoothstep(0.08, 0.52, length(nXY)));
  return pattern * reliefWeight;
}

void main() {
  if (uDebugMode == 5) {
    vec3 col = texture2D(uTex, vUv).rgb;
    float gx = smoothstep(0.003, 0.0, abs(vUv.x - 0.5));
    float gy = smoothstep(0.003, 0.0, abs(vUv.y - 0.5));
    col = mix(col, vec3(0.45, 0.85, 1.0), max(gx, gy) * 0.85);
    gl_FragColor = vec4(col, 1.0);
    return;
  }

  float rev = clamp(uReveal, 0.0, 1.0);
  float quadAspect = uTexSize.x / max(uTexSize.y, 1.0);

  // Optional 2.38x Optical Jeweler's Loupe UV remapping (magnifies real texels + procedural micro-etch)
  vec2 baseUv = vUv;
  float pixScanGlow = 0.0;
  float pixActive = clamp(uPixelate, 0.0, 1.0);
  if (pixActive > 0.002 && uDebugMode == 0) {
    // Sweeping De-Pixelation Wave: top-to-bottom clarity wave turning coarse 16x24 voxels into full-res 3D relief!
    float scanLine = 1.0 - pixActive;
    float inMosaic = smoothstep(scanLine - 0.08, scanLine + 0.04, 1.0 - vUv.y);
    float localPix = pixActive * mix(0.25, 1.0, inMosaic);
    if (localPix > 0.01) {
      float cols = mix(118.0, 14.0, localPix * localPix);
      vec2 grid = vec2(cols, cols * 1.48);
      baseUv = clamp((floor(vUv * grid) + 0.5) / grid, vec2(0.004), vec2(0.996));
    }
    float distScan = abs((1.0 - vUv.y) - scanLine);
    float crossFlare = exp(-distScan * 44.0) * (0.45 + 0.55 * exp(-abs(vUv.x - 0.5) * 4.5));
    pixScanGlow = crossFlare * smoothstep(0.0, 0.12, pixActive) * (1.0 - smoothstep(0.88, 1.0, pixActive) * 0.4);
  }
  float lensOpen = clamp(uLoupe.z, 0.0, 1.0);
  float lensR = 0.205 * lensOpen;
  vec2 dLensVec = vec2((vUv.x - uLoupe.x) * quadAspect, vUv.y - uLoupe.y);
  float rLens = length(dLensVec);
  float inLens = 0.0;
  if (lensOpen > 0.005 && rLens < lensR) {
    inLens = 1.0;
    float rNorm = rLens / max(lensR, 0.001);
    float magInv = mix(0.41, 0.465, rNorm * rNorm);
    baseUv = clamp(uLoupe.xy + (vUv - uLoupe.xy) * magInv, vec2(0.006), vec2(0.994));
  }

  // Off-axis perspective view vector locked to physical 3D rotation
  vec2 centered = baseUv - 0.5;
  vec3 camPos = vec3(-uTilt.x * 1.05, uTilt.y * 1.05, 1.25);
  vec3 V = normalize(camPos - vec3(centered.x * 0.42 * quadAspect, centered.y * 0.42, 0.0));

  float hitDepth = 0.0;
  vec2 pomUv = parallaxOcclusion(baseUv, V, uDepth * rev, hitDepth);

  vec3 albedo = sampleAlbedo(pomUv);
  vec3 rawN   = sampleNormalRaw(pomUv);
  float mask  = sampleMask(pomUv);

  if (uDebugMode == 1) {
    vec3 dbgCol = sampleAlbedo(baseUv);
    if (lensOpen > 0.005) {
      float bRing = smoothstep(0.0045, 0.0012, abs(rLens - lensR));
      dbgCol = mix(dbgCol, vec3(0.75, 0.90, 1.0), bRing * 0.9);
    }
    gl_FragColor = vec4(dbgCol, 1.0);
    return;
  }
  if (uDebugMode == 2) {
    float d = sampleDepth(baseUv);
    vec3 heat = mix(vec3(0.05, 0.08, 0.22), vec3(0.18, 0.78, 0.98), smoothstep(0.0, 0.65, d));
    heat = mix(heat, vec3(1.0, 0.96, 0.82), smoothstep(0.65, 1.0, d));
    gl_FragColor = vec4(mix(vec3(d), heat, 0.35), 1.0);
    return;
  }
  if (uDebugMode == 3) { gl_FragColor = vec4(sampleNormalRaw(baseUv), 1.0); return; }
  if (uDebugMode == 4) { gl_FragColor = vec4(vec3(sampleMask(baseUv)), 1.0); return; }

  vec3 baseN = normalize(vec3((rawN.xy * 2.0 - 1.0) * uNormalScale, max(rawN.z * 2.0 - 1.0, 0.15)));

  float luma = dot(albedo, vec3(0.299, 0.587, 0.114));
  float maxC = max(albedo.r, max(albedo.g, albedo.b));
  float minC = min(albedo.r, min(albedo.g, albedo.b));
  float sat  = (maxC - minC) / (maxC + 0.001);

  // Detect porcelain anime skin BEFORE sculpting normals so faces stay luminous & soft
  float skinHue = step(albedo.g, albedo.r) * step(albedo.b, albedo.g)
                * (1.0 - smoothstep(0.14, 0.34, albedo.r - albedo.b))
                * smoothstep(0.38, 0.84, luma);
  float skinGuard  = clamp(skinHue * (1.0 - smoothstep(0.18, 0.38, length(baseN.xy))), 0.0, 1.0);
  float specSafety = 1.0 - skinGuard * 0.84;

  // Fuse authored normal with multi-scale depth-map slopes & crevice AO for crisp physical 3D relief
  float recess = 0.0;
  vec3 N = sculptReliefNormal(pomUv, hitDepth, baseN, mask * rev * (1.0 - skinGuard * 0.78) * 0.82, recess);

  // Sample the matte at the same parallax hit as the artwork. Only gate the
  // print layers; lighting, contact shadows and clear coat remain continuous.
  float subject = smoothstep(0.24, 0.76, mask);
  float coverage = uFoilRegion == 1 ? 1.0 - subject : (uFoilRegion == 2 ? subject : 1.0);
  float foil = uFoil * coverage;
  float etch = uEtch * coverage;

  // Evaluate SAR tactile etched ridges only when explicitly enabled (never perturbs base diffuse normal at rest)
  float microRidge = (etch > 0.001 || uFoilMode == 4)
    ? sarMicroEtch(pomUv, hitDepth, N.xy, mask, quadAspect, inLens, uTilt)
    : 0.0;

  // Raking directional spotlight (carves distinct lit ridges vs shaded opposite slopes)
  vec3 surfPos = vec3(centered.x * 2.0 * quadAspect, centered.y * 2.0, (hitDepth - 0.45) * 0.46);
  vec3 rakingLight = vec3(uLightPos.x * 1.28, uLightPos.y * 1.18 + 0.32, max(uLightPos.z * 0.82, 0.85));
  vec3 toLight = rakingLight - surfPos;
  float dist = length(toLight);
  vec3 L = toLight / max(dist, 0.001);

  float atten = 1.0 / (1.0 + 0.18 * dist * dist);
  float spotBeam = smoothstep(2.65, 0.15, dist) * 0.65 + 0.35;

  float NdotL = max(dot(N, L), 0.0);
  float wrapDiff = clamp((dot(N, L) + 0.24) / 1.24, 0.0, 1.0);
  float shadow = reliefShadow(pomUv, hitDepth, L, uDepth * rev);
  float bgCast = mix(floatingDropShadow(pomUv, L, V, uDepth * rev, hitDepth), 1.0, smoothstep(0.25, 0.78, mask));
  shadow = mix(shadow, 1.0, skinGuard * 0.38);

  float slopeMag  = length(N.xy);
  float bevelMask = smoothstep(0.13, 0.66, slopeMag);
  float inkGuard  = smoothstep(0.05, 0.24, luma);                   // Black-ink overprint stays jet-black
  float hiGuard   = 1.0 - smoothstep(0.79, 0.97, luma) * 0.80;      // Protects bright whites/yellows from clipping

  vec3 rimDir   = normalize(vec3(-uLightPos.x, -uLightPos.y * 0.6, 0.65));
  float rimAlign = clamp(dot(N, rimDir) * 0.5 + 0.5, 0.0, 1.0);
  float fresnel  = pow(1.0 - max(dot(N, V), 0.0), 3.2);

  if (uDebugMode == 6) {
    float clayMetal = clamp(mask * (0.35 + 0.65 * bevelMask) * uMetallic, 0.0, 1.0);
    float claySpecB = ggxSpecular(N, V, L, mix(0.42, 0.16, clayMetal));
    float claySpecS = ggxSpecular(N, V, L, 0.09) * 0.42;
    vec3 clayBase = mix(vec3(0.40, 0.42, 0.47), vec3(0.75, 0.78, 0.84), mask);
    vec3 clay = clayBase * (0.24 + wrapDiff * shadow * uLightPower * atten * 0.96)
              + vec3(1.0, 0.96, 0.90) * (claySpecB * 0.5 + claySpecS * 0.4) * NdotL * shadow * atten
              + uRimColor * fresnel * (0.3 + 0.7 * rimAlign) * (0.35 + 0.65 * mask) * 0.38;
    clay = clay / (clay + vec3(0.68));
    vec3 clayOut = pow(clay, vec3(0.95));
    if (lensOpen > 0.005) {
      float bRing = smoothstep(0.0045, 0.0012, abs(rLens - lensR));
      clayOut = mix(clayOut, vec3(0.85, 0.92, 1.0), bRing * 0.9);
    }
    gl_FragColor = vec4(clayOut, 1.0);
    return;
  }

  vec3 H = normalize(V + L);
  float ndh = max(dot(N, H), 0.0);
  float diag = dot(pomUv, vec2(0.72, 0.69));
  float normalWarp = dot(N.xy, vec2(0.72, -0.58));
  float phase = diag * 1.55 + normalWarp * 0.80 + uTilt.x * 1.48 - uTilt.y * 1.18;

  // Angle-awakened factor: calm, crystal-clear artwork at 0° rest; ignites smoothly on tilt or light move
  float tiltMag = length(uTilt);
  float lightShift = length(uLightPos.xy - vec2(0.45, 0.55));
  float motionShift = tiltMag + lightShift * 0.52;
  float angleWake = smoothstep(0.02, 0.52, motionShift);

  vec3 shadedColor = vec3(0.0);

  if (uRenderStyle == 1) {
    // Fine-Art Matte Portrait Mode: satin 3D relief & depth separation, ultra-gentle highlights
    float relDot = dot(N, L);
    float sculptDiff = smoothstep(-0.28, 0.84, relDot);
    float shadeFloor = mix(0.78, 0.66, clamp(uLightPower * 0.58, 0.0, 1.0));
    float sculptShade = mix(shadeFloor, 1.03, mix(0.46 + 0.54 * sculptDiff, sculptDiff, mask));

    float reliefCast = mix(1.0, shadow, mix(0.34, 0.72, mask));
    vec3 shadowTint = mix(vec3(0.93, 0.95, 0.99), vec3(1.0), reliefCast);
    float depthPop = mix(0.87, 1.03, smoothstep(0.08, 0.82, hitDepth));
    float bgRecede = mix(0.91, 1.0, smoothstep(0.15, 0.85, mask));

    shadedColor = albedo * sculptShade * reliefCast * shadowTint * mix(1.0, depthPop * bgRecede, 0.68);

    float ridgeOnly = smoothstep(0.34, 0.78, slopeMag);
    float metalCatch = clamp(mask * ridgeOnly * uMetallic, 0.0, 1.0);
    float softSpec = ggxSpecular(N, V, L, 0.28) * metalCatch * NdotL * 0.20 * uLightPower * shadow;
    shadedColor += mix(vec3(1.0), uLightColor, 0.5) * min(softSpec, 0.16) * hiGuard * specSafety
                 + uRimColor * fresnel * ridgeOnly * mask * (0.35 + 0.65 * rimAlign) * 0.16 * hiGuard * specSafety;

    if (etch > 0.001) {
      float etchSweep = exp(-pow((diag - 0.50 + uTilt.x * 0.42 - uTilt.y * 0.30), 2.0) * 28.0);
      float etchGlint = microRidge * (etchSweep * 0.55 + pow(ndh, 10.0) * 0.45) * (1.0 - mask * 0.68);
      shadedColor += mix(vec3(1.0, 0.97, 0.90), holoSpectrum(phase), 0.32) * etchGlint * etch * angleWake * 0.14 * inkGuard * hiGuard;
    }

    if (foil > 0.001 && uFoilMode < 5 && uFoilMode != 3) {
      vec3 subtleFoil = vec3(0.0);
      float bgZone = 1.0 - mask * 0.86;
      float beam = exp(-pow((diag - 0.50 + uTilt.x * 0.40 - uTilt.y * 0.28), 2.0) * 32.0);
      if (uFoilMode == 0) {
        vec3 rainbow = mix(vec3(1.0), holoSpectrum(phase), 0.65);
        subtleFoil = rainbow * (beam * bgZone * 0.22 + pow(ndh, 14.0) * metalCatch * 0.30);
      } else if (uFoilMode == 1) {
        float stars = cosmosSparkle(pomUv, uTilt, mask * 0.85, quadAspect);
        float orbs  = cosmosOrbs(pomUv, uTilt, mask, quadAspect);
        vec3 opal   = mix(vec3(1.0, 0.99, 0.95), holoSpectrum(phase * 0.8 + 0.15), 0.42);
        subtleFoil = opal * (stars * 0.38 + orbs * 0.18 + beam * bgZone * 0.10);
      } else if (uFoilMode == 2) {
        vec3 gold = mix(vec3(1.0, 0.84, 0.44), vec3(1.0, 0.96, 0.82), pow(ndh, 6.0));
        subtleFoil = gold * (beam * bgZone * 0.18 + pow(ndh, 12.0) * metalCatch * 0.34);
      } else if (uFoilMode == 4) {
        vec3 pearl = mix(vec3(1.0, 0.95, 0.86), holoSpectrum(phase + microRidge * 0.25), 0.48);
        subtleFoil = pearl * microRidge * (beam * 0.65 + pow(ndh, 8.0) * 0.45) * (bgZone + ridgeOnly * mask * 0.45) * 0.32;
      }
      shadedColor += subtleFoil * foil * (0.06 + 0.94 * angleWake) * inkGuard * hiGuard * specSafety;
    }
  } else {
    // Collector TCG Mode (default): high-relief chiaroscuro, moving floating cast shadows, crevice AO, bevel-gated GGX
    float relDot = dot(N, L);
    float diffCurve = smoothstep(-0.34, 0.86, relDot);
    float shadowMix = mix(1.0, shadow, mix(0.84, 0.82, mask)) * bgCast;
    float baseFloor = mix(clamp(uAmbient + 0.14, 0.44, 0.68), 0.72, skinGuard);
    float lightGain = clamp(0.94 + 0.19 * uLightPower * atten * spotBeam, 0.94, 1.16);
    float sculpt = mix(baseFloor, lightGain, mix(0.46 + 0.54 * diffCurve, diffCurve, mask));

    // Directional slope relief turn + crevice AO pocket + crown lift (real carved physical depth!)
    float slopeTurn = clamp((dot(N, L) - L.z) * 0.46, -0.26, 0.22) * mask * (1.0 - skinGuard * 0.72);
    float pocketAo = 1.0 - max(recess, 0.0) * 0.34 * uShadowStr * mask * (1.0 - skinGuard * 0.75);
    float crownPop = 1.0 + max(-recess, 0.0) * 0.16 * hiGuard * mask * (1.0 - skinGuard * 0.75);

    // Strong shadowbox figure-ground depth recession (background recedes deeply, protruding hero/wand pops forward)
    float depthSep = mix(0.79, 1.06, smoothstep(0.06, 0.84, hitDepth));
    float bgCalm   = mix(0.86, 1.0, smoothstep(0.12, 0.85, mask));
    vec3 shadowTint = mix(vec3(0.86, 0.89, 0.98), vec3(1.0), clamp(shadowMix * (0.35 + 0.65 * diffCurve), 0.0, 1.0));

    shadedColor = albedo * max(0.32, (sculpt + slopeTurn) * pocketAo * crownPop) * shadowMix * depthSep * bgCalm * shadowTint;

    // Bevel-gated, chroma-tinted GGX metallic specular (ZERO white fog on mask=0 sky/eclipse/moon!)
    float metalMask = clamp(mask * (0.14 + 0.86 * bevelMask) * (0.35 + 0.65 * smoothstep(0.14, 0.74, luma)) * uMetallic, 0.0, 1.0);
    float roughness = mix(0.34, 0.11, metalMask);
    float specBroad = ggxSpecular(N, V, L, roughness) * metalMask;
    float specSharp = ggxSpecular(N, V, L, 0.080) * metalMask * bevelMask * 0.66;
    vec3 metalTint  = mix(uLightColor, albedo * 1.32 + vec3(0.10), 0.60);
    vec3 specContrib = (specBroad * 0.42 + specSharp * 0.52) * metalTint * NdotL * shadow * atten * uLightPower;
    shadedColor += min(specContrib, vec3(0.48)) * inkGuard * hiGuard * specSafety;

    // Sculpted silhouette Fresnel + opposite-side kicker rim (separates raised forms sharply from recessed cavity)
    vec3 kickerDir = normalize(vec3(-L.x * 0.82 + 0.42, -0.58, 0.22));
    float kicker = pow(max(0.0, dot(N, kickerDir)), 3.0) * bevelMask * mask;
    vec3 rimContrib = uRimColor * (fresnel * (0.24 + 0.76 * bevelMask) * (0.28 + 0.72 * rimAlign) * 0.30 + kicker * 0.24)
                    * mask * min(uLightPower, 1.65) * hiGuard * specSafety;
    shadedColor += rimContrib;

    // Spot-UV Selective Gloss & Chromatic Crystal Dispersion on saturated gems, eyes, fire & lightning
    float spotUvMask = smoothstep(0.44, 0.80, sat) * smoothstep(0.30, 0.86, luma) * mask * (1.0 - skinGuard);
    if (spotUvMask > 0.01) {
      vec3 prismGlint = holoSpectrum(phase + 0.22);
      float crystalCatch = pow(ndh, 16.0) * (0.30 + 0.70 * angleWake);
      shadedColor += mix(vec3(1.0), prismGlint, 0.65) * crystalCatch * spotUvMask * 0.34 * hiGuard;
    }

    // Tactile SAR Micro-Etched Ridge Shimmer (subtle physical groove catch when tilted)
    if (etch > 0.001) {
      float etchBand1 = exp(-pow((diag - 0.50 + uTilt.x * 0.44 - uTilt.y * 0.32), 2.0) * 24.0);
      float etchBand2 = exp(-pow((diag - 0.16 + uTilt.x * 0.34 - uTilt.y * 0.24), 2.0) * 34.0) * 0.55;
      float etchZone  = (1.0 - mask * 0.62) + bevelMask * mask * 0.55;
      float ridgeCatch = microRidge * (etchBand1 + etchBand2 + pow(ndh, 11.0) * 0.45) * etchZone;
      vec3 etchTint = mix(vec3(1.0, 0.95, 0.84), holoSpectrum(phase + microRidge * 0.18), 0.38);
      shadedColor += etchTint * ridgeCatch * etch * (0.08 + 0.92 * angleWake) * 0.22 * inkGuard * hiGuard * specSafety;
    }

    // Collector Holographic Foil Finishes (angle-awakened, black-ink protected, background-first)
    if (foil > 0.001 && uFoilMode < 5 && uFoilMode != 3) {
      vec3 foilGlow = vec3(0.0);
      float bgFoilZone = 1.0 - mask * 0.80;
      float beam1 = exp(-pow((diag - 0.50 + uTilt.x * 0.42 - uTilt.y * 0.32), 2.0) * 28.0);
      float beam2 = exp(-pow((diag - 0.16 + uTilt.x * 0.32 - uTilt.y * 0.22), 2.0) * 40.0) * 0.55;

      if (uFoilMode == 0) {
        // Prism Diffraction: crisp spectral bands on recessed foil + razor bevels on hero armor
        vec3 rainbow = holoSpectrum(phase);
        rainbow = mix(vec3(dot(rainbow, vec3(0.333))), rainbow, 1.22);
        float bgRibbon = bgFoilZone * (beam1 + beam2) * 0.58;
        float heroBevelFoil = mask * bevelMask * (pow(ndh, 11.0) * 0.98 + fresnel * 0.40) * (0.35 + 0.65 * metalMask);
        vec3 tintMix = mix(vec3(1.0), albedo * 1.35 + vec3(0.20), 0.35);
        foilGlow = rainbow * (bgRibbon + heroBevelFoil * 0.74) * tintMix;
      } else if (uFoilMode == 1) {
        // Vintage Cosmos Holo: 2-plane 4-point starlight + classic WotC circular holo bokeh discs
        vec3 opal = holoSpectrum(phase * 0.85 + 0.16);
        float stars = cosmosSparkle(pomUv, uTilt, mask * 0.65, quadAspect);
        float orbs  = cosmosOrbs(pomUv, uTilt, mask, quadAspect);
        foilGlow = mix(vec3(1.0, 0.98, 0.92), opal, 0.48) * stars * 1.15
                 + mix(opal, vec3(0.75, 0.94, 1.0), 0.32) * orbs * 0.52
                 + opal * (beam1 * bgFoilZone * 0.26 + fresnel * mask * bevelMask * 0.32);
      } else if (uFoilMode == 2) {
        // 24K Gilded Etch: Nyquist-safe anisotropic brushed liquid gold on armor ridges & warm reliefs
        float fineBrushed = 0.92 + 0.08 * sin((pomUv.x * 112.0 - pomUv.y * 64.0) + N.x * 8.0);
        vec3 gold = mix(vec3(1.0, 0.78, 0.28), vec3(1.0, 0.96, 0.76), pow(ndh, 5.0));
        float goldZone = bgFoilZone * 0.42 + mask * (0.22 + 0.78 * bevelMask) * 0.88;
        foilGlow = gold * ((beam1 * 0.58 + pow(ndh, 10.0) * 0.95) * fineBrushed + fresnel * bevelMask * 0.32) * goldZone;
      } else if (uFoilMode == 4) {
        // SAR Textured Etch: Japanese full-art topographic silk relief with champagne-opal sheen
        vec3 sarRainbow = mix(vec3(1.0, 0.96, 0.88), holoSpectrum(phase + microRidge * 0.20), 0.54);
        float sarSweep  = beam1 * 0.85 + beam2 * 0.58 + pow(ndh, 9.0) * 0.50;
        float sarZone   = bgFoilZone * 0.72 + mask * (0.18 + 0.82 * bevelMask) * 0.75;
        foilGlow = sarRainbow * (0.18 + 0.82 * microRidge) * sarSweep * sarZone * 0.58;
      }

      shadedColor += foilGlow * foil * (0.06 + 0.94 * angleWake) * 0.62 * inkGuard * hiGuard * specSafety;
    }

    // Narrow diagonal UV-varnish clear-coat glint ONLY while tilting (zero stationary center fog!)
    float clearCoatBand = exp(-pow((diag - 0.50 + uTilt.x * 0.52 - uTilt.y * 0.38) * 9.5, 2.0));
    shadedColor += mix(vec3(1.0), holoSpectrum(uTilt.x + baseUv.y), foil * 0.24) * clearCoatBand * angleWake * 0.11 * hiGuard;

    // Ultra-thin directional diamond-cut chamfer glint strictly on the tilted light-facing border
    vec2 edgeVec = baseUv - 0.5;
    float edgeAlign = clamp(dot(normalize(edgeVec + vec2(1e-4)), vec2(-uTilt.x, uTilt.y) + L.xy * 0.25), 0.0, 1.0);
    float thinChamfer = smoothstep(0.0085, 0.0012, min(min(baseUv.x, 1.0 - baseUv.x), min(baseUv.y, 1.0 - baseUv.y)));
    shadedColor += mix(vec3(1.0, 0.92, 0.74), uRimColor, 0.42) * thinChamfer * edgeAlign * angleWake * 0.30 * rev;
  }

  if (uFoilMode >= 5 && uFoilMode <= 9 && foil > 0.001) {
    float wake = mix(0.24, 1.0, angleWake);
    float strength = foil * wake * hiGuard * specSafety * (uRenderStyle == 1 ? 0.62 : 1.0);
    shadedColor = printFinish(
      shadedColor, pomUv, quadAspect, N, V, L, ndh, fresnel,
      mask, bevelMask, hitDepth, shadow, bgCast, strength, inkGuard
    );
  } else if (uFoilMode == 10 && foil > 0.001) {
    // 10: Museum-Grade Konami 25th Quarter Century Secret Rare (QCSR):
    // Deep velvety darks preserved 100%; ONLY razor-thin 45° platinum-prism micro-crosshatch
    // & pinpoint diamond nodes flash along the tilted grazing specular band!
    vec2 qp = (pomUv - 0.5) * vec2(quadAspect, 1.0);
    float wake = mix(0.18, 1.0, angleWake);
    float g1 = 0.5 + 0.5 * cos((qp.x + qp.y) * 265.0 + dot(N.xy, vec2(2.6, 2.2)));
    float g2 = 0.5 + 0.5 * cos((qp.x - qp.y) * 265.0 + dot(N.xy, vec2(2.6, -2.2)));
    float thinLine = max(smoothstep(0.89, 0.992, g1), smoothstep(0.89, 0.992, g2));
    float diamondSpark = smoothstep(0.88, 0.995, g1 * g2);
    float qPhase = phase * 1.25 + (qp.x + qp.y) * 0.75;
    vec3 platTint = mix(vec3(0.96, 0.95, 0.92), holoSpectrum(qPhase), 0.38);
    float band1 = exp(-pow((diag - 0.50 + uTilt.x * 0.50 - uTilt.y * 0.36), 2.0) * 34.0);
    float band2 = exp(-pow((diag - 0.14 + uTilt.x * 0.40 - uTilt.y * 0.28), 2.0) * 44.0) * 0.45;
    float grazing = clamp(band1 + band2 + pow(ndh, 14.0) * 0.85, 0.0, 1.35);
    float qZone = mix(0.88, 0.22 + 0.78 * bevelMask, mask);
    vec3 qShine = platTint * (thinLine * (0.04 + 0.92 * grazing) + diamondSpark * (0.12 + 1.35 * grazing)) * qZone;
    shadedColor += qShine * foil * wake * 0.52 * inkGuard * hiGuard * specSafety;
  } else if (uFoilMode == 11) {
    // 11: Marvel Snap Ink Split — dramatic monochrome comic ink-wash with sculpted chrome relief & rim!
    float inkLuma = dot(shadedColor, vec3(0.299, 0.587, 0.114));
    float comic = smoothstep(0.06, 0.92, inkLuma);
    vec2 htCell = fract(pomUv * vec2(110.0 * quadAspect, 110.0)) - 0.5;
    float halftone = smoothstep(0.46, 0.18, length(htCell)) * (1.0 - comic) * 0.085;
    vec3 mono = vec3(clamp(comic * 1.08 - halftone, 0.0, 1.0)) * vec3(0.96, 0.98, 1.04);
    float silverGlint = pow(ndh, 12.0) * (0.28 + 0.72 * bevelMask) * mask * foil * mix(0.35, 1.0, angleWake);
    shadedColor = mono + vec3(0.92, 0.96, 1.0) * silverGlint * 0.52 + uRimColor * fresnel * mask * 0.24;
  } else if (uFoilMode == 12 && foil > 0.001) {
    // 12: Marvel Snap Gold Split — hammered 24K molten-gold recessed background vs vivid full-color 3D hero!
    vec2 gp = (pomUv - 0.5) * vec2(quadAspect, 1.0);
    float bgZone = (1.0 - smoothstep(0.24, 0.68, mask));
    float hammer = 0.86 + 0.14 * sin(gp.x * 68.0 + sin(gp.y * 42.0)) * cos(gp.y * 64.0);
    float goldSweep = exp(-pow((diag - 0.5 + uTilt.x * 0.46 - uTilt.y * 0.32), 2.0) * 14.0);
    float goldGrain = hash21(floor(gp * 190.0));
    float goldFlake = smoothstep(0.86, 0.99, goldGrain) * (0.35 + 0.65 * goldSweep);
    vec3 molten = mix(vec3(0.54, 0.36, 0.08), vec3(1.0, 0.84, 0.32), clamp(0.42 + goldSweep * 0.58 + hammer * 0.15, 0.0, 1.0));
    molten = mix(molten, vec3(1.0, 0.97, 0.82), goldFlake * 0.75 + pow(ndh, 8.0) * 0.35);
    molten *= mix(0.48, 1.0, bgCast);
    shadedColor = mix(shadedColor, molten * (0.78 + 0.28 * luma), bgZone * 0.88 * coverage);
    // Warm 24K golden rim lighting on the full-color foreground hero!
    shadedColor += vec3(1.0, 0.84, 0.38) * fresnel * mask * (0.32 + 0.68 * bevelMask) * 0.42 * hiGuard * coverage;
  }

  // Angle multiplexing. Both prints share the same depth hit, even in the
  // loupe. A centered luminance gradient picks up fine lines absent from Q2.
  if (uPrintMix > 0.0) {
    vec2 px = 2.4 / uTexSize;
    vec3 weights = vec3(0.299, 0.587, 0.114);
    vec2 grad = vec2(
      dot(sampleAlbedo(pomUv + vec2(px.x, 0.0)) - sampleAlbedo(pomUv - vec2(px.x, 0.0)), weights),
      dot(sampleAlbedo(pomUv + vec2(0.0, px.y)) - sampleAlbedo(pomUv - vec2(0.0, px.y)), weights)
    );
    float stroke = smoothstep(0.055, 0.42, length(grad));
    float value = clamp(dot(shadedColor, weights), 0.0, 1.0);
    float tooth = hash21(floor(pomUv * uTexSize * 0.35)) - 0.5;
    vec3 printColor;
    if (uLenticular == 1) {
      // Indigo wash, warm paper and a restrained trace of vermilion.
      float wash = smoothstep(0.03, 0.76, value + 0.09 * (1.0 - subject));
      wash = clamp(sqrt(wash) - stroke * 0.37 + tooth * 0.036, 0.0, 1.0);
      printColor = mix(vec3(0.035, 0.065, 0.11), vec3(0.97, 0.93, 0.82), wash);
      float red = smoothstep(0.20, 0.52, albedo.r - max(albedo.g, albedo.b));
      printColor = mix(printColor, vec3(0.78, 0.16, 0.065) * (0.5 + value), red * 0.84);
    } else {
      // Dark lacquer with engraved, light-responsive gold contours.
      float glint = pow(ndh, 9.0) * 0.72 + bevelMask * fresnel * 0.51;
      float leaf = clamp(stroke * (0.52 + glint) + value * value * 1.18
                       + glint * value + tooth * 0.028, 0.0, 1.0);
      vec3 metal = mix(vec3(0.72, 0.37, 0.09), vec3(1.24, 1.02, 0.60), smoothstep(0.08, 0.72, leaf));
      printColor = mix(vec3(0.018, 0.035, 0.066) + value * vec3(0.12, 0.15, 0.18), metal, leaf);
    }
    shadedColor = mix(shadedColor, printColor, uPrintMix);
  }

  // Commercial Full-Art TCG Typography & Hairline Metallic Bevel Overlay (strictly contained inside the card frame!)
  if (uHasOverlay > 0.5 && uDebugMode == 0) {
    vec4 ov = texture2D(uOverlayTex, baseUv);
    if (ov.a > 0.005) {
      // Keep the outer obsidian card margin, metallic frame, top nameplate & lower lore box 100% solid and unbroken
      // so 3D POM artwork, wings & flames stay strictly constrained inside the recessed shadowbox card window.
      float ovAlpha = ov.a;

      // Synchronized metallic foil glint across bright embossed typography, orbs & hairline gold borders!
      float ovLuma = dot(ov.rgb, vec3(0.299, 0.587, 0.114));
      float isMetalInk = smoothstep(0.42, 0.82, ovLuma);
      float ovSweep = exp(-pow((diag - 0.50 + uTilt.x * 0.52 - uTilt.y * 0.36), 2.0) * 24.0);
      vec3 ovSpecTint = mix(vec3(1.0, 0.97, 0.88), holoSpectrum(phase * 0.9), foil * 0.18);
      vec3 litOv = ov.rgb * (0.95 + 0.22 * ovSweep * isMetalInk)
                 + ovSpecTint * (ovSweep * 0.30 + pow(ndh, 14.0) * 0.24) * isMetalInk * (0.15 + 0.85 * angleWake);

      shadedColor = mix(shadedColor, litOv, clamp(ovAlpha, 0.0, 1.0));
    }
  } else if (uFrameBreak > 0.01 && uDebugMode == 0) {
    // Fallback procedural hairline metallic frame when no external TCG layout overlay is bound
    float edgeX = min(vUv.x, 1.0 - vUv.x);
    float edgeY = min(vUv.y, 1.0 - vUv.y);
    float frameDist = min(edgeX * quadAspect, edgeY);
    float outerBand = smoothstep(0.032, 0.028, frameDist) * smoothstep(0.016, 0.020, frameDist);
    float breakOut = smoothstep(0.44, 0.68, mask) * smoothstep(0.44, 0.66, hitDepth);
    float frameVisible = outerBand * (1.0 - breakOut * 0.95) * uFrameBreak;
    if (frameVisible > 0.005) {
      float fSpec = 0.62 + 0.45 * exp(-pow((diag - 0.5 + uTilt.x * 0.52 - uTilt.y * 0.36), 2.0) * 22.0);
      shadedColor = mix(shadedColor, uFrameTint * fSpec, frameVisible * 0.88);
    }
  }

  // Luminous De-Pixelation scanline gleam
  if (pixScanGlow > 0.005) {
    shadedColor += mix(vec3(0.42, 0.90, 1.0), vec3(0.95, 0.82, 1.0), 0.5) * pixScanGlow * 1.15;
  }

  // Saturation-preserving soft highlight shoulder above 0.84 (1:1 true darks & rich midtones, zero chalkiness)
  shadedColor = max(vec3(0.0), shadedColor);
  vec3 hiPeak = max(shadedColor - vec3(0.84), vec3(0.0));
  shadedColor = min(shadedColor, vec3(0.84)) + hiPeak / (1.0 + hiPeak * 2.4);

  // Flat 2D reference (for 2D->3D awakening wave & live 2D|3D split comparison)
  vec3 flat2D = sampleAlbedo(baseUv);
  float diagCoord = vUv.x * 0.55 + (1.0 - vUv.y) * 0.45;
  float waveEdge = smoothstep(uWavePos - 0.14, uWavePos + 0.02, diagCoord);
  float localReveal = (uWavePos > -0.35 && uWavePos < 1.45) ? (1.0 - waveEdge) * rev : rev;
  float scanGlow = (uWavePos > -0.35 && uWavePos < 1.45)
    ? exp(-pow((diagCoord - uWavePos) * 26.0, 2.0)) * rev
    : 0.0;

  vec3 finalColor = mix(flat2D, shadedColor, localReveal);
  finalColor += mix(vec3(0.45, 0.92, 1.0), vec3(1.0, 0.88, 0.55), 0.45) * scanGlow * 0.88;

  // Live 2D | 3D Split-Screen Compare Mode (uDebugMode == 7)
  if (uDebugMode == 7) {
    float splitSide = smoothstep(uSplitPos - 0.0018, uSplitPos + 0.0018, vUv.x);
    finalColor = mix(flat2D, shadedColor, splitSide);
    float lineGlow = exp(-abs(vUv.x - uSplitPos) * 260.0);
    float lineCore = smoothstep(0.0022, 0.0005, abs(vUv.x - uSplitPos));
    vec2 knobD = vec2((vUv.x - uSplitPos) * quadAspect, vUv.y - 0.5);
    float diamond = smoothstep(0.021, 0.017, abs(knobD.x) + abs(knobD.y));
    float diamondIn = smoothstep(0.011, 0.008, abs(knobD.x) + abs(knobD.y));
    finalColor += mix(vec3(0.45, 0.88, 1.0), vec3(1.0, 0.88, 0.58), 0.5) * lineGlow * 0.38;
    finalColor = mix(finalColor, vec3(1.0, 0.96, 0.86), clamp(max(lineCore, diamond - diamondIn * 0.78), 0.0, 1.0));
  }

  // Optical Jeweler's Loupe Bezel, Glass Reflection Arc & Exterior Drop Shadow
  if (lensOpen > 0.005) {
    if (rLens >= lensR) {
      float extShadow = smoothstep(lensR, lensR + 0.024, rLens);
      finalColor *= mix(0.68, 1.0, extShadow);
    } else {
      float glassArc = smoothstep(0.76, 0.98, rLens / max(lensR, 0.001))
                     * clamp(dot(normalize(dLensVec + vec2(1e-5)), vec2(-0.65, 0.76)), 0.0, 1.0);
      finalColor += vec3(0.86, 0.94, 1.0) * glassArc * 0.14;
    }
    float ringDist = abs(rLens - lensR);
    float outerBezel = smoothstep(0.0045, 0.0012, ringDist);
    float innerLine  = smoothstep(0.0022, 0.0004, abs(rLens - (lensR - 0.0055)));
    float bezelAng   = 0.5 + 0.5 * cos(atan(dLensVec.y, dLensVec.x) * 2.0 - 1.1 + uTilt.x * 2.0);
    vec3 bezelCol    = mix(vec3(0.48, 0.86, 1.0), vec3(1.0, 0.88, 0.56), bezelAng);
    finalColor = mix(finalColor, bezelCol, outerBezel * 0.92);
    finalColor += vec3(1.0, 0.97, 0.88) * innerLine * 0.32;
  }

  gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
}
`;

// 4 Built-In Collector Card Backs (Zero-Dependency Procedural SVG + Dynamic Holo Glare)
const CARD_BACKS = {
  gemini: `
<svg class="back-art" viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="gmBg" cx="50%" cy="47%" r="68%">
      <stop offset="0%" stop-color="#172b5e"/>
      <stop offset="46%" stop-color="#0b132b"/>
      <stop offset="100%" stop-color="#040712"/>
    </radialGradient>
    <radialGradient id="gmGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#60a5fa" stop-opacity="0.52"/>
      <stop offset="42%" stop-color="#9b72cb" stop-opacity="0.24"/>
      <stop offset="75%" stop-color="#d96570" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gmStar" x1="10%" y1="8%" x2="92%" y2="92%">
      <stop offset="0%" stop-color="#a8e6ff"/>
      <stop offset="22%" stop-color="#4796e3"/>
      <stop offset="52%" stop-color="#9177c7"/>
      <stop offset="78%" stop-color="#da6678"/>
      <stop offset="100%" stop-color="#ffd599"/>
    </linearGradient>
    <linearGradient id="gmFrame" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7cd4ff"/>
      <stop offset="35%" stop-color="#6d83f2"/>
      <stop offset="70%" stop-color="#c37ae0"/>
      <stop offset="100%" stop-color="#ffd696"/>
    </linearGradient>
    <linearGradient id="gmOrbit" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#5ec8ff" stop-opacity="0.1"/>
      <stop offset="50%" stop-color="#b794ff" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#ff9ea8" stop-opacity="0.15"/>
    </linearGradient>
    <pattern id="gmDots" width="20" height="20" patternUnits="userSpaceOnUse">
      <circle cx="10" cy="10" r="0.85" fill="rgba(148,197,255,0.16)"/>
      <path d="M0 10 H20 M10 0 V20" stroke="rgba(116,158,255,0.045)" stroke-width="0.6"/>
    </pattern>
  </defs>

  <rect width="400" height="600" fill="url(#gmBg)"/>
  <rect width="400" height="600" fill="url(#gmDots)"/>

  <g transform="translate(200, 290)" stroke="url(#gmFrame)" opacity="0.16" stroke-width="1">
    <line x1="0" y1="-210" x2="0" y2="210"/>
    <line x1="-165" y1="0" x2="165" y2="0"/>
    <line x1="-130" y1="-130" x2="130" y2="130"/>
    <line x1="130" y1="-130" x2="-130" y2="130"/>
  </g>

  <rect x="16" y="16" width="368" height="568" rx="18" fill="none" stroke="url(#gmFrame)" stroke-width="2.2" opacity="0.92"/>
  <rect x="26" y="26" width="348" height="548" rx="13" fill="none" stroke="url(#gmFrame)" stroke-width="0.9" opacity="0.48"/>

  <g fill="url(#gmFrame)" opacity="0.9">
    <path d="M44,34 C44.5,41 47,43.5 54,44 C47,44.5 44.5,47 44,54 C43.5,47 41,44.5 34,44 C41,43.5 43.5,41 44,34 Z"/>
    <path d="M356,34 C356.5,41 359,43.5 366,44 C359,44.5 356.5,47 356,54 C355.5,47 353,44.5 346,44 C353,43.5 355.5,41 356,34 Z"/>
    <path d="M44,546 C44.5,553 47,555.5 54,556 C47,556.5 44.5,559 44,566 C43.5,559 41,556.5 34,556 C41,555.5 43.5,553 44,546 Z"/>
    <path d="M356,546 C356.5,553 359,555.5 366,556 C359,556.5 356.5,559 356,566 C355.5,559 353,556.5 346,556 C353,555.5 355.5,553 356,546 Z"/>
  </g>

  <g transform="translate(200, 290)">
    <circle r="158" fill="url(#gmGlow)"/>
    <circle r="136" fill="none" stroke="url(#gmFrame)" stroke-width="1.0" opacity="0.34"/>
    <circle r="122" fill="none" stroke="url(#gmFrame)" stroke-width="1.7" opacity="0.72"/>
    <circle r="112" fill="none" stroke="#9acdff" stroke-width="0.8" stroke-dasharray="2 6" opacity="0.58"/>
    <ellipse rx="146" ry="54" transform="rotate(-28)" fill="none" stroke="url(#gmOrbit)" stroke-width="1.35"/>
    <ellipse rx="146" ry="54" transform="rotate(28)" fill="none" stroke="url(#gmOrbit)" stroke-width="1.1" opacity="0.75"/>

    <circle cx="-116" cy="-54" r="3.2" fill="#8ae2ff"/>
    <circle cx="118" cy="52" r="2.8" fill="#ffb899"/>
    <circle cx="0" cy="-122" r="3.5" fill="#e5f4ff"/>
    <circle cx="0" cy="122" r="3.5" fill="#ffd99e"/>

    <path d="M0,-106 C5,-36 36,-5 106,0 C36,5 5,36 0,106 C-5,36 -36,5 -106,0 C-36,-5 -5,-36 0,-106 Z"
          fill="rgba(116,166,255,0.14)" stroke="url(#gmFrame)" stroke-width="1.2" opacity="0.78"/>
    <path d="M0,-90 C3,-29 29,-3 90,0 C29,3 3,29 0,90 C-3,29 -29,3 -90,0 C-29,-3 -3,-29 0,-90 Z"
          fill="url(#gmStar)" stroke="rgba(255,255,255,0.72)" stroke-width="1.6"/>
    <path d="M0,-90 C3,-29 29,-3 90,0 L0,0 Z" fill="rgba(255,255,255,0.22)"/>
    <path d="M0,90 C-3,29 -29,3 -90,0 L0,0 Z" fill="rgba(8,14,38,0.24)"/>
    <path d="M0,-50 C2,-16 16,-2 50,0 C16,2 2,16 0,50 C-2,16 -16,2 -50,0 C-16,-2 -2,-16 0,-50 Z"
          fill="rgba(255,255,255,0.24)" stroke="rgba(255,255,255,0.55)" stroke-width="0.9"/>
    <circle r="7" fill="#ffffff" opacity="0.95"/>

    <g transform="translate(76, -74) scale(0.28)">
      <path d="M0,-90 C3,-29 29,-3 90,0 C29,3 3,29 0,90 C-3,29 -29,3 -90,0 C-29,-3 -3,-29 0,-90 Z"
            fill="#b8ecff" stroke="#ffffff" stroke-width="3"/>
    </g>
    <g transform="translate(-80, 72) scale(0.2)">
      <path d="M0,-90 C3,-29 29,-3 90,0 C29,3 3,29 0,90 C-3,29 -29,3 -90,0 C-29,-3 -3,-29 0,-90 Z"
            fill="#ffcaa8" stroke="#ffffff" stroke-width="3"/>
    </g>
  </g>

  <g text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">
    <text x="200" y="76" font-size="11.5" font-weight="800" letter-spacing="4.4" fill="#dcedff">GEMINI NANO BANANA 3</text>
    <text x="200" y="96" font-size="8.5" font-weight="600" letter-spacing="3.6" fill="#89b8ff" opacity="0.86">SINGLE-IMAGE 2×2 G-BUFFER</text>
    <text x="200" y="494" font-size="11" font-weight="700" letter-spacing="5.2" fill="#f7deb0">BANANA RELIGHT CARD</text>
    <text x="200" y="514" font-size="8.5" font-weight="600" letter-spacing="3.2" fill="#a8c2f0" opacity="0.78">POM 3D · GGX PBR · ZERO-DEP WEBGL</text>
  </g>
</svg>`,

  astrolabe: `
<svg class="back-art" viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="asBg" cx="50%" cy="46%" r="65%">
      <stop offset="0%" stop-color="#192440"/>
      <stop offset="55%" stop-color="#0b1122"/>
      <stop offset="100%" stop-color="#050710"/>
    </radialGradient>
    <linearGradient id="asGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff0c2"/>
      <stop offset="30%" stop-color="#e3b659"/>
      <stop offset="65%" stop-color="#a87928"/>
      <stop offset="100%" stop-color="#ffe7a3"/>
    </linearGradient>
    <linearGradient id="asPrism" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7cebff"/>
      <stop offset="50%" stop-color="#ffe39e"/>
      <stop offset="100%" stop-color="#c38bff"/>
    </linearGradient>
    <pattern id="asGuilloche" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M0 12 Q6 0 12 12 T24 12 M0 24 Q6 12 12 24 T24 24" fill="none" stroke="rgba(227,182,89,0.1)" stroke-width="0.9"/>
      <path d="M12 0 Q0 6 12 12 T12 24" fill="none" stroke="rgba(124,235,255,0.06)" stroke-width="0.7"/>
    </pattern>
  </defs>
  <rect width="400" height="600" fill="url(#asBg)"/>
  <rect width="400" height="600" fill="url(#asGuilloche)"/>
  <rect x="16" y="16" width="368" height="568" rx="18" fill="none" stroke="url(#asGold)" stroke-width="2.2" opacity="0.9"/>
  <rect x="26" y="26" width="348" height="548" rx="13" fill="none" stroke="url(#asGold)" stroke-width="0.9" stroke-dasharray="4 3" opacity="0.65"/>
  <g stroke="url(#asGold)" fill="none" stroke-width="1.5" opacity="0.88">
    <path d="M26 70 L26 36 Q26 26 36 26 L70 26 M34 56 L34 34 L56 34"/>
    <path d="M374 70 L374 36 Q374 26 364 26 L330 26 M366 56 L366 34 L344 34"/>
    <path d="M26 530 L26 564 Q26 574 36 574 L70 574 M34 544 L34 566 L56 566"/>
    <path d="M374 530 L374 564 Q374 574 364 574 L330 574 M366 544 L366 566 L344 566"/>
  </g>
  <g transform="translate(200, 290)">
    <circle r="134" fill="none" stroke="url(#asGold)" stroke-width="1.2" opacity="0.4"/>
    <circle r="122" fill="none" stroke="url(#asGold)" stroke-width="2.2" opacity="0.85"/>
    <circle r="108" fill="none" stroke="url(#asPrism)" stroke-width="0.9" stroke-dasharray="2 5" opacity="0.72"/>
    <circle r="86" fill="rgba(10,16,32,0.55)" stroke="url(#asGold)" stroke-width="1.6" opacity="0.9"/>
    <g stroke="url(#asGold)" stroke-width="1.1" opacity="0.55">
      <line x1="0" y1="-134" x2="0" y2="134"/>
      <line x1="-134" y1="0" x2="134" y2="0"/>
      <line x1="-94" y1="-94" x2="94" y2="94"/>
      <line x1="94" y1="-94" x2="-94" y2="94"/>
    </g>
    <polygon points="0,-102 18,-22 102,0 18,22 0,102 -18,22 -102,0 -18,-22" fill="rgba(227,182,89,0.14)" stroke="url(#asGold)" stroke-width="1.8"/>
    <polygon points="0,-68 48,0 0,68 -48,0" fill="rgba(124,235,255,0.10)" stroke="url(#asPrism)" stroke-width="1.6"/>
    <polygon points="0,-38 26,0 0,38 -26,0" fill="url(#asPrism)" opacity="0.88"/>
    <polygon points="0,-24 16,0 0,24 -16,0" fill="#091022"/>
    <circle r="6" fill="#fff4cf"/>
  </g>
  <g fill="#f7d78a" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">
    <text x="200" y="76" font-size="11" font-weight="700" letter-spacing="5.5" opacity="0.95">G-BUFFER RELIGHT</text>
    <text x="200" y="96" font-size="8.5" font-weight="600" letter-spacing="3.5" opacity="0.74">POM 3D · GGX PBR · HOLO FOIL</text>
    <text x="200" y="492" font-size="11.5" font-weight="700" letter-spacing="4.2" opacity="0.98">GEMINI NANO BANANA 3</text>
    <text x="200" y="514" font-size="8.5" font-weight="600" letter-spacing="3.2" opacity="0.76">COLLECTOR EDITION · ZERO-DEP WEBGL</text>
  </g>
</svg>`,

  cyber: `
<svg class="back-art" viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="cyBg" cx="50%" cy="48%" r="70%">
      <stop offset="0%" stop-color="#0d2938"/>
      <stop offset="52%" stop-color="#07111c"/>
      <stop offset="100%" stop-color="#03060c"/>
    </radialGradient>
    <linearGradient id="cyNeon" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#4ef2e8"/>
      <stop offset="50%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#c084fc"/>
    </linearGradient>
    <pattern id="cyHex" width="28" height="48.5" patternUnits="userSpaceOnUse">
      <path d="M14 0 L28 8.08 L28 24.25 L14 32.33 L0 24.25 L0 8.08 Z M14 32.33 L14 48.5" fill="none" stroke="rgba(78,242,232,0.085)" stroke-width="0.8"/>
    </pattern>
  </defs>
  <rect width="400" height="600" fill="url(#cyBg)"/>
  <rect width="400" height="600" fill="url(#cyHex)"/>

  <path d="M36 16 H364 L384 36 V564 L364 584 H36 L16 564 V36 Z" fill="none" stroke="url(#cyNeon)" stroke-width="2" opacity="0.88"/>
  <path d="M44 26 H356 L374 44 V556 L356 574 H44 L26 556 V44 Z" fill="none" stroke="rgba(78,242,232,0.35)" stroke-width="1"/>

  <g stroke="#4ef2e8" stroke-width="2" fill="none" opacity="0.9">
    <path d="M34 62 V38 L44 34 H68"/>
    <path d="M366 62 V38 L356 34 H332"/>
    <path d="M34 538 V562 L44 566 H68"/>
    <path d="M366 538 V562 L356 566 H332"/>
  </g>

  <g stroke="url(#cyNeon)" stroke-width="1.1" fill="none" opacity="0.45">
    <path d="M200 108 V162 M200 418 V474"/>
    <path d="M126 130 H156 L172 150 M274 130 H244 L228 150"/>
    <path d="M126 452 H156 L172 432 M274 452 H244 L228 432"/>
    <circle cx="126" cy="130" r="2.5" fill="#4ef2e8"/>
    <circle cx="274" cy="130" r="2.5" fill="#c084fc"/>
    <circle cx="126" cy="452" r="2.5" fill="#4ef2e8"/>
    <circle cx="274" cy="452" r="2.5" fill="#c084fc"/>
  </g>

  <g transform="translate(200, 290)">
    <polygon points="0,-124 107,-62 107,62 0,124 -107,62 -107,-62" fill="rgba(8,22,36,0.65)" stroke="url(#cyNeon)" stroke-width="1.8"/>
    <polygon points="0,-104 90,-52 90,52 0,104 -90,52 -90,-52" fill="none" stroke="rgba(78,242,232,0.4)" stroke-width="1" stroke-dasharray="5 4"/>

    <polygon points="0,-78 68,-39 0,0 -68,-39" fill="rgba(78,242,232,0.18)" stroke="#67f5ec" stroke-width="1.6"/>
    <polygon points="-68,-39 0,0 0,78 -68,39" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="1.6"/>
    <polygon points="68,-39 0,0 0,78 68,39" fill="rgba(192,132,252,0.18)" stroke="#c084fc" stroke-width="1.6"/>

    <polygon points="0,-36 31,-18 0,0 -31,-18" fill="rgba(255,255,255,0.42)"/>
    <polygon points="-31,-18 0,0 0,36 -31,18" fill="rgba(78,242,232,0.34)"/>
    <polygon points="31,-18 0,0 0,36 31,18" fill="rgba(192,132,252,0.38)"/>
    <circle r="4.5" fill="#ffffff"/>
  </g>

  <g text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">
    <text x="200" y="72" font-size="11" font-weight="700" letter-spacing="4" fill="#6ff7ef">G-BUFFER // PRISM MATRIX</text>
    <text x="200" y="92" font-size="8.5" letter-spacing="2.6" fill="#7ec8f8" opacity="0.8">POM-32+6 · GGX-BRDF · 2×2 ATLAS</text>
    <text x="200" y="502" font-size="11.5" font-weight="700" letter-spacing="3.5" fill="#e2f8ff">GEMINI NANO BANANA 3</text>
    <text x="200" y="522" font-size="8.5" letter-spacing="2.8" fill="#c79dff" opacity="0.85">WEBGL SHADER · ZERO DEPENDENCIES</text>
  </g>
</svg>`,

  sakura: `
<svg class="back-art" viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="skBg" cx="50%" cy="46%" r="68%">
      <stop offset="0%" stop-color="#4e1022"/>
      <stop offset="52%" stop-color="#220710"/>
      <stop offset="100%" stop-color="#0d0307"/>
    </radialGradient>
    <linearGradient id="skGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff3cc"/>
      <stop offset="35%" stop-color="#f0be63"/>
      <stop offset="70%" stop-color="#b87d2a"/>
      <stop offset="100%" stop-color="#ffe7a8"/>
    </linearGradient>
    <linearGradient id="skPetal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffe2ea"/>
      <stop offset="55%" stop-color="#ff9eb8"/>
      <stop offset="100%" stop-color="#e35b7c"/>
    </linearGradient>
    <pattern id="skWaves" width="40" height="20" patternUnits="userSpaceOnUse">
      <path d="M0 20 A20 20 0 0 1 40 20 M6 20 A14 14 0 0 1 34 20 M12 20 A8 8 0 0 1 28 20" fill="none" stroke="rgba(240,190,99,0.14)" stroke-width="0.9"/>
      <path d="M-20 10 A20 20 0 0 1 20 10 M20 10 A20 20 0 0 1 60 10" fill="none" stroke="rgba(240,190,99,0.10)" stroke-width="0.9"/>
    </pattern>
  </defs>
  <rect width="400" height="600" fill="url(#skBg)"/>
  <rect width="400" height="600" fill="url(#skWaves)"/>

  <rect x="16" y="16" width="368" height="568" rx="18" fill="none" stroke="url(#skGold)" stroke-width="2.4" opacity="0.92"/>
  <rect x="26" y="26" width="348" height="548" rx="13" fill="none" stroke="url(#skGold)" stroke-width="1" opacity="0.65"/>

  <g stroke="url(#skGold)" fill="none" stroke-width="1.6" opacity="0.9">
    <path d="M32 68 V36 Q32 32 36 32 H68 M40 54 V40 H54"/>
    <path d="M368 68 V36 Q368 32 364 32 H332 M360 54 V40 H346"/>
    <path d="M32 532 V564 Q32 568 36 568 H68 M40 546 V560 H54"/>
    <path d="M368 532 V564 Q368 568 364 568 H332 M360 546 V560 H346"/>
  </g>

  <g transform="translate(200, 290)">
    <circle r="130" fill="none" stroke="url(#skGold)" stroke-width="1.1" opacity="0.45"/>
    <circle r="118" fill="rgba(24,4,10,0.52)" stroke="url(#skGold)" stroke-width="2.2" opacity="0.92"/>
    <circle r="106" fill="none" stroke="url(#skGold)" stroke-width="0.9" stroke-dasharray="3 4" opacity="0.72"/>

    <g fill="url(#skPetal)" stroke="url(#skGold)" stroke-width="1.5" opacity="0.92">
      <path d="M0,-12 C-18,-28 -26,-62 -8,-84 L0,-72 L8,-84 C26,-62 18,-28 0,-12 Z"/>
      <path d="M0,-12 C-18,-28 -26,-62 -8,-84 L0,-72 L8,-84 C26,-62 18,-28 0,-12 Z" transform="rotate(72)"/>
      <path d="M0,-12 C-18,-28 -26,-62 -8,-84 L0,-72 L8,-84 C26,-62 18,-28 0,-12 Z" transform="rotate(144)"/>
      <path d="M0,-12 C-18,-28 -26,-62 -8,-84 L0,-72 L8,-84 C26,-62 18,-28 0,-12 Z" transform="rotate(216)"/>
      <path d="M0,-12 C-18,-28 -26,-62 -8,-84 L0,-72 L8,-84 C26,-62 18,-28 0,-12 Z" transform="rotate(288)"/>
    </g>

    <circle r="20" fill="#230710" stroke="url(#skGold)" stroke-width="2"/>
    <circle r="8" fill="url(#skGold)"/>
    <g fill="#ffe8b0">
      <circle cx="0" cy="-28" r="2.2"/><circle cx="27" cy="-9" r="2.2"/>
      <circle cx="16" cy="23" r="2.2"/><circle cx="-16" cy="23" r="2.2"/>
      <circle cx="-27" cy="-9" r="2.2"/>
    </g>
  </g>

  <g fill="url(#skPetal)" opacity="0.62">
    <ellipse cx="96" cy="148" rx="9" ry="4.5" transform="rotate(-32 96 148)"/>
    <ellipse cx="312" cy="176" rx="8" ry="4" transform="rotate(28 312 176)"/>
    <ellipse cx="88" cy="418" rx="8.5" ry="4" transform="rotate(42 88 418)"/>
    <ellipse cx="308" cy="436" rx="9" ry="4.5" transform="rotate(-24 308 436)"/>
  </g>

  <g fill="#fce2a6" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif">
    <text x="200" y="76" font-size="11" font-weight="700" letter-spacing="5.5" opacity="0.95">IMPERIAL FOIL EDITION</text>
    <text x="200" y="96" font-size="8.5" font-weight="600" letter-spacing="3.5" fill="#ffb8c8" opacity="0.82">SEIGAIHA GOLD · HOLO RELIGHT</text>
    <text x="200" y="494" font-size="11.5" font-weight="700" letter-spacing="4.2" opacity="0.98">GEMINI NANO BANANA 3</text>
    <text x="200" y="514" font-size="8.5" font-weight="600" letter-spacing="3.2" fill="#f2c48d" opacity="0.78">COLLECTOR SERIES · ZERO-DEP WEBGL</text>
  </g>
</svg>`,

  pixel: `
<svg class="back-art" viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="pxBg" cx="50%" cy="48%" r="72%">
      <stop offset="0%" stop-color="#1e3080"/>
      <stop offset="50%" stop-color="#0d1546"/>
      <stop offset="100%" stop-color="#05081a"/>
    </radialGradient>
    <linearGradient id="pxRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#58f0ff"/>
      <stop offset="50%" stop-color="#8b5cff"/>
      <stop offset="100%" stop-color="#e8ff64"/>
    </linearGradient>
    <pattern id="pxGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <rect width="24" height="24" fill="none" stroke="rgba(104,174,255,0.12)" stroke-width="0.7"/>
      <rect x="10" y="10" width="4" height="4" fill="rgba(140,120,255,0.12)"/>
    </pattern>
  </defs>
  <rect width="400" height="600" fill="url(#pxBg)"/>
  <rect width="400" height="600" fill="url(#pxGrid)"/>
  <rect x="16" y="16" width="368" height="568" rx="18" fill="none" stroke="url(#pxRim)" stroke-width="2.4" opacity="0.94"/>
  <rect x="28" y="28" width="344" height="544" rx="12" fill="none" stroke="rgba(96,216,255,0.42)" stroke-width="1"/>
  <g fill="#64e8ff" opacity="0.92">
    <rect x="34" y="34" width="12" height="12"/><rect x="50" y="34" width="6" height="6"/>
    <rect x="354" y="34" width="12" height="12"/><rect x="344" y="34" width="6" height="6"/>
    <rect x="34" y="554" width="12" height="12"/><rect x="50" y="560" width="6" height="6"/>
    <rect x="354" y="554" width="12" height="12"/><rect x="344" y="560" width="6" height="6"/>
  </g>
  <g transform="translate(200, 294)">
    <circle r="136" fill="none" stroke="url(#pxRim)" stroke-width="1.6" opacity="0.65"/>
    <circle r="112" fill="rgba(10,16,48,0.68)" stroke="#68dcff" stroke-width="1.2" stroke-dasharray="6 4" opacity="0.78"/>
    <polygon points="0,-82 72,-41 0,0 -72,-41" fill="rgba(88,240,255,0.28)" stroke="#7ef6ff" stroke-width="2"/>
    <polygon points="-72,-41 0,0 0,82 -72,41" fill="rgba(78,124,255,0.26)" stroke="#5898ff" stroke-width="2"/>
    <polygon points="72,-41 0,0 0,82 72,41" fill="rgba(164,92,255,0.34)" stroke="#b878ff" stroke-width="2"/>
    <polygon points="0,-38 34,-19 0,0 -34,-19" fill="#e8ff78" opacity="0.9"/>
    <polygon points="-34,-19 0,0 0,38 -34,19" fill="#5ceeff" opacity="0.75"/>
    <polygon points="34,-19 0,0 0,38 34,19" fill="#b478ff" opacity="0.82"/>
    <rect x="-106" y="-92" width="12" height="12" fill="#e8ff64"/>
    <rect x="96" y="78" width="14" height="14" fill="#58f0ff"/>
    <rect x="92" y="-84" width="10" height="10" fill="#c078ff"/>
    <rect x="-102" y="84" width="10" height="10" fill="#68dcff"/>
  </g>
  <g text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">
    <text x="200" y="76" font-size="12" font-weight="900" letter-spacing="4.6" fill="#92eeff">MIDNIGHT // PIXEL PACK</text>
    <text x="200" y="96" font-size="8.5" font-weight="700" letter-spacing="3.2" fill="#b894ff">VOXEL REBUILD · 3D HOLO CORE</text>
    <text x="200" y="500" font-size="11.5" font-weight="800" letter-spacing="4.2" fill="#eef6ff">BANANA RELIGHT 3D</text>
    <text x="200" y="520" font-size="8.5" font-weight="600" letter-spacing="3" fill="#82dcff" opacity="0.82">REAL-TIME G-BUFFER · ZERO-DEP</text>
  </g>
</svg>`,
};

const BACK_STYLE_KEYS = Object.keys(CARD_BACKS);
const FOIL_NAMES = ['prism', 'cosmos', 'gold', 'pbr', 'etch',
  'parallax', 'star', 'illustration', 'rainbow', 'glitter', 'qcsr', 'ink', 'gold_split'];
const FOIL_MAP = Object.fromEntries(FOIL_NAMES.map((name, index) => [name, index]));
const FOIL_REGIONS = ['full', 'background', 'subject'];
const PRINT_STYLES = ['off', 'ink', 'gilded'];
const DEBUG_MAP = { final: 0, albedo: 1, depth: 2, normal: 3, mask: 4, quad: 5, clay: 6, compare: 7 };
const DEBUG_NAMES = ['final', 'albedo', 'depth', 'normal', 'mask', 'quad', 'clay', 'compare'];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function parseHexColor(hex, fallback) {
  if (!hex || typeof hex !== 'string') return fallback;
  const h = hex.replace('#', '').trim();
  if (h.length !== 6) return fallback;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return fallback;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function rgbToHex(rgb) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

function boxBlurFloatFast(src, w, h, radius, passes = 2) {
  if (radius < 1) return new Float32Array(src);
  let cur = new Float32Array(src);
  const tmp = new Float32Array(w * h);
  const win = radius * 2 + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += cur[row + (k < 0 ? 0 : k >= w ? w - 1 : k)];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum / win;
        const addX = x + radius + 1 < w ? x + radius + 1 : w - 1;
        const remX = x - radius > 0 ? x - radius : 0;
        sum += cur[row + addX] - cur[row + remX];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += tmp[(k < 0 ? 0 : k >= h ? h - 1 : k) * w + x];
      for (let y = 0; y < h; y++) {
        cur[y * w + x] = sum / win;
        const addY = y + radius + 1 < h ? y + radius + 1 : h - 1;
        const remY = y - radius > 0 ? y - radius : 0;
        sum += tmp[addY * w + x] - tmp[remY * w + x];
      }
    }
  }
  return cur;
}

function dilateMaxFast(src, w, h, radius) {
  if (radius < 1) return new Float32Array(src);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let m = 0;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let k = x0; k <= x1; k++) {
        const v = src[row + k];
        if (v > m) m = v;
      }
      tmp[row + x] = m;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = y0; k <= y1; k++) {
        const v = tmp[k * w + x];
        if (v > m) m = v;
      }
      out[y * w + x] = m;
    }
  }
  return out;
}

function percentileNormField(arr, loP = 0.01, hiP = 0.99) {
  const sample = [];
  const stride = Math.max(1, Math.floor(arr.length / 24000));
  for (let i = 0; i < arr.length; i += stride) sample.push(arr[i]);
  sample.sort((a, b) => a - b);
  const lo = sample[Math.floor(sample.length * loP)] ?? 0;
  const hi = sample[Math.floor(sample.length * hiP)] ?? 1;
  const span = Math.max(0.06, hi - lo);
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = clamp01((arr[i] - lo) / span);
  return out;
}

function detectCanvasGridBounds(data, W, H) {
  const rowStd = (y, x0, x1) => {
    let mean = 0;
    const cnt = Math.max(1, x1 - x0);
    for (let x = x0; x < x1; x += 2) {
      const p = (y * W + x) * 4;
      mean += (data[p] + data[p + 1] + data[p + 2]) / 3;
    }
    const samples = Math.max(1, Math.ceil(cnt / 2));
    mean /= samples;
    let v = 0;
    for (let x = x0; x < x1; x += 2) {
      const p = (y * W + x) * 4;
      const d = (data[p] + data[p + 1] + data[p + 2]) / 3 - mean;
      v += d * d;
    }
    return Math.sqrt(v / samples);
  };
  const colStd = (x, y0, y1) => {
    let mean = 0;
    const cnt = Math.max(1, y1 - y0);
    for (let y = y0; y < y1; y += 2) {
      const p = (y * W + x) * 4;
      mean += (data[p] + data[p + 1] + data[p + 2]) / 3;
    }
    const samples = Math.max(1, Math.ceil(cnt / 2));
    mean /= samples;
    let v = 0;
    for (let y = y0; y < y1; y += 2) {
      const p = (y * W + x) * 4;
      const d = (data[p] + data[p + 1] + data[p + 2]) / 3 - mean;
      v += d * d;
    }
    return Math.sqrt(v / samples);
  };

  const maxOX = Math.floor(W * 0.02);
  const maxOY = Math.floor(H * 0.02);
  const flatThresh = 6.5;
  let left = 0;
  while (left < maxOX && colStd(left, 0, H) < flatThresh) left++;
  let right = W - 1;
  while (right > W - 1 - maxOX && colStd(right, 0, H) < flatThresh) right--;
  let top = 0;
  while (top < maxOY && rowStd(top, 0, W) < flatThresh) top++;
  let bottom = H - 1;
  while (bottom > H - 1 - maxOY && rowStd(bottom, 0, W) < flatThresh) bottom--;

  const midX = Math.round((left + right) / 2);
  const midY = Math.round((top + bottom) / 2);
  const sX = Math.max(2, Math.floor(W * 0.01));
  const sY = Math.max(2, Math.floor(H * 0.01));
  let gx0 = midX, gx1 = midX;
  for (let x = midX; x >= midX - sX; x--) { if (colStd(x, top, bottom) < flatThresh) gx0 = x; else break; }
  for (let x = midX; x <= midX + sX; x++) { if (colStd(x, top, bottom) < flatThresh) gx1 = x + 1; else break; }
  let gy0 = midY, gy1 = midY;
  for (let y = midY; y >= midY - sY; y--) { if (rowStd(y, left, right) < flatThresh) gy0 = y; else break; }
  for (let y = midY; y <= midY + sY; y++) { if (rowStd(y, left, right) < flatThresh) gy1 = y + 1; else break; }

  const tx = gx1 - gx0 <= Math.floor(W * 0.015) ? { x0: gx0, x1: gx1 } : { x0: midX, x1: midX };
  const ty = gy1 - gy0 <= Math.floor(H * 0.015) ? { y0: gy0, y1: gy1 } : { y0: midY, y1: midY };
  const qW = Math.max(16, Math.min(tx.x0 - left, right + 1 - tx.x1));
  const qH = Math.max(16, Math.min(ty.y0 - top, bottom + 1 - ty.y1));

  return {
    qW, qH,
    rects: {
      q1: { x: left, y: top, w: qW, h: qH },
      q2: { x: tx.x1, y: top, w: qW, h: qH },
      q3: { x: left, y: ty.y1, w: qW, h: qH },
      q4: { x: tx.x1, y: ty.y1, w: qW, h: qH },
    },
  };
}

function browserAntiTearProcess(img) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  srcCtx.drawImage(img, 0, 0, srcW, srcH);

  const fullData = srcCtx.getImageData(0, 0, srcW, srcH).data;
  const grid = detectCanvasGridBounds(fullData, srcW, srcH);

  const scale = grid.qW > 720 ? 720 / grid.qW : 1;
  const qW = Math.max(32, Math.round(grid.qW * scale));
  const qH = Math.max(32, Math.round(grid.qH * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = qW * 2;
  outCanvas.height = qH * 2;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const { q1, q2, q3, q4 } = grid.rects;
  ctx.drawImage(srcCanvas, q1.x, q1.y, q1.w, q1.h, 0, 0, qW, qH);
  ctx.drawImage(srcCanvas, q2.x, q2.y, q2.w, q2.h, qW, 0, qW, qH);
  ctx.drawImage(srcCanvas, q3.x, q3.y, q3.w, q3.h, 0, qH, qW, qH);
  ctx.drawImage(srcCanvas, q4.x, q4.y, q4.w, q4.h, qW, qH, qW, qH);
  // Immediately release temporary full-res Canvas2D backing store memory
  srcCanvas.width = 0;
  srcCanvas.height = 0;

  const dImg = ctx.getImageData(qW, 0, qW, qH);
  const nImg = ctx.getImageData(0, qH, qW, qH);
  const mImg = ctx.getImageData(qW, qH, qW, qH);
  const total = qW * qH;
  const rawDepth = new Float32Array(total);
  const rawMask = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    rawDepth[i] = (0.299 * dImg.data[p] + 0.587 * dImg.data[p + 1] + 0.114 * dImg.data[p + 2]) / 255;
    rawMask[i] = (0.299 * mImg.data[p] + 0.587 * mImg.data[p + 1] + 0.114 * mImg.data[p + 2]) / 255;
  }

  const normDepth = percentileNormField(rawDepth, 0.01, 0.99);
  const normMask = percentileNormField(rawMask, 0.02, 0.98);

  const grad = new Float32Array(total);
  for (let y = 1; y < qH - 1; y++) {
    for (let x = 1; x < qW - 1; x++) {
      const gx = normDepth[y * qW + x + 1] - normDepth[y * qW + x - 1];
      const gy = normDepth[(y + 1) * qW + x] - normDepth[(y - 1) * qW + x];
      grad[y * qW + x] = Math.hypot(gx, gy) * 2.0;
    }
  }

  const dilR = Math.max(2, Math.round(qW / 170));
  const dilated = dilateMaxFast(normDepth, qW, qH, dilR);
  const cushioned = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const cliffW = clamp01((grad[i] - 0.16) * 1.8) * 0.65;
    cushioned[i] = normDepth[i] * (1 - cliffW) + dilated[i] * cliffW;
  }

  const smoothR = Math.max(2, Math.round(qW / 160));
  const softBase = boxBlurFloatFast(cushioned, qW, qH, smoothR, 2);
  const wideBevel = boxBlurFloatFast(softBase, qW, qH, smoothR + 2, 2);
  const cliffMask = boxBlurFloatFast(
    Float32Array.from(grad, (g) => clamp01((g - 0.20) * 2.2)),
    qW, qH, Math.max(2, smoothR), 1
  );
  const softMask = boxBlurFloatFast(normMask, qW, qH, dilR, 2);

  const combined = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const bev = cliffMask[i] * 0.72;
    const hBev = softBase[i] * (1 - bev) + wideBevel[i] * bev;
    combined[i] = clamp01(hBev * 0.92 + softMask[i] * 0.12);
  }
  const finalDepth = percentileNormField(boxBlurFloatFast(combined, qW, qH, 1, 1), 0.005, 0.995);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const dv = Math.round(finalDepth[i] * 255);
    dImg.data[p] = dImg.data[p + 1] = dImg.data[p + 2] = dv;
    dImg.data[p + 3] = 255;

    let nx = (nImg.data[p] / 255) * 2 - 1;
    let ny = (nImg.data[p + 1] / 255) * 2 - 1;
    let nz = Math.max(0.20, (nImg.data[p + 2] / 255) * 2 - 1);
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    nImg.data[p] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
    nImg.data[p + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
    nImg.data[p + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
    nImg.data[p + 3] = 255;
  }

  ctx.putImageData(dImg, qW, 0);
  ctx.putImageData(nImg, 0, qH);
  return outCanvas;
}

export class RelightCardElement extends HTMLElement {
  static observedAttributes = [
    'src', 'back-src', 'back-style', 'render-style', 'depth', 'normal-scale', 'light-intensity',
    'light-color', 'rim-color', 'ambient', 'metallic', 'shadow', 'foil', 'foil-mode', 'etch',
    'foil-region', 'lenticular', 'frame-break', 'frame-tint', 'frame-style', 'pixelate', 'graded', 'grade-score', 'grade-label', 'grade-title',
    'tilt-max', 'spin-mode', 'reveal', 'debug-mode', 'loupe', 'auto-smooth', 'auto-float', 'gyro', 'interactive'
  ];

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          position: relative;
          width: 100%;
          aspect-ratio: var(--relight-aspect, 2 / 3);
          perspective: var(--relight-perspective, 1200px);
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
          cursor: grab;
          outline: none;
        }
        :host(.loupe-on) {
          cursor: crosshair;
        }
        :host(:focus-visible) .face-front,
        :host(:focus-visible) .face-back {
          box-shadow: 0 0 0 2px rgba(99, 216, 255, 0.85), 0 0 22px rgba(99, 216, 255, 0.35);
        }
        :host(.dragging) {
          cursor: grabbing;
        }
        .slab {
          position: relative;
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
          -webkit-transform-style: preserve-3d;
          will-change: transform;
        }
        /* 5-slice metallic gold-titanium core + GPU-composited dynamic floating drop shadow */
        .slab-shadow {
          position: absolute;
          inset: 2%;
          border-radius: var(--relight-radius, 20px);
          background: rgba(0, 0, 0, 0.72);
          filter: blur(26px);
          pointer-events: none;
          will-change: transform;
          transform: translate3d(0px, 24px, -22px) scale(0.96);
        }
        .edge-slice {
          position: absolute;
          inset: 0;
          border-radius: var(--relight-radius, 20px);
          background: linear-gradient(135deg, #252019 0%, #eab95c 24%, #4f422d 48%, #ffefc0 74%, #1a2030 100%);
          border: 1px solid rgba(255, 224, 150, 0.48);
          pointer-events: none;
        }
        .edge-s1 { transform: translateZ(-2.8px); }
        .edge-s2 { transform: translateZ(-1.4px); }
        .edge-s3 { transform: translateZ(0px); }
        .edge-s4 { transform: translateZ(1.4px); }
        .edge-s5 { transform: translateZ(2.8px); }

        .face {
          position: absolute;
          inset: 0;
          border-radius: var(--relight-radius, 20px);
          overflow: hidden;
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
          background: #080b14;
        }
        .face-front {
          transform: translateZ(3.8px);
          box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14) inset;
        }
        .face-back {
          transform: rotateY(180deg) translateZ(3.8px);
          box-shadow: 0 0 0 1px rgba(240, 200, 120, 0.30) inset;
        }
        canvas {
          display: block;
          width: 100%;
          height: 100%;
          border-radius: inherit;
        }
        .rim-sheen {
          pointer-events: none;
          position: absolute;
          inset: 0;
          border-radius: inherit;
          border: 1px solid rgba(255, 255, 255, 0.16);
          opacity: 0.24;
        }
        .face-front[data-render-style="fineart"] .rim-sheen {
          opacity: 0.12;
        }
        .back-art-slot {
          position: absolute;
          inset: 0;
        }
        .back-art, .back-custom-img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .back-custom-img[hidden] {
          display: none;
        }
        /* Oversized static gradient layers moved strictly via GPU transform/opacity (zero gradient repaint!) */
        .back-holo {
          position: absolute;
          width: 220%;
          height: 220%;
          left: -60%;
          top: -60%;
          pointer-events: none;
          mix-blend-mode: color-dodge;
          opacity: 0.72;
          will-change: transform, opacity;
          background:
            linear-gradient(
              125deg,
              transparent 18%,
              rgba(86, 178, 255, 0.28) 34%,
              rgba(164, 122, 255, 0.34) 48%,
              rgba(255, 148, 168, 0.26) 60%,
              rgba(255, 222, 134, 0.22) 72%,
              transparent 84%
            );
        }
        .face-back[data-back="astrolabe"] .back-holo {
          background: linear-gradient(125deg, transparent 20%, rgba(105, 232, 255, 0.22) 35%, rgba(255, 214, 118, 0.36) 50%, rgba(202, 132, 255, 0.24) 64%, transparent 80%);
        }
        .face-back[data-back="cyber"] .back-holo {
          background: linear-gradient(125deg, transparent 18%, rgba(78, 242, 232, 0.34) 35%, rgba(56, 189, 248, 0.32) 50%, rgba(192, 132, 252, 0.32) 65%, transparent 82%);
        }
        .face-back[data-back="sakura"] .back-holo {
          background: linear-gradient(125deg, transparent 20%, rgba(255, 166, 194, 0.28) 35%, rgba(255, 216, 128, 0.38) 50%, rgba(255, 118, 146, 0.24) 65%, transparent 82%);
        }
        .back-glare {
          position: absolute;
          width: 200%;
          height: 200%;
          left: -50%;
          top: -50%;
          pointer-events: none;
          mix-blend-mode: screen;
          will-change: transform;
          background: radial-gradient(
            circle at 50% 50%,
            rgba(240, 248, 255, 0.42) 0%,
            rgba(116, 192, 255, 0.16) 22%,
            transparent 48%
          );
        }
        .face-back[data-back="sakura"] .back-glare {
          background: radial-gradient(circle at 50% 50%, rgba(255, 236, 196, 0.42) 0%, rgba(255, 140, 174, 0.16) 22%, transparent 48%);
        }
        /* Museum-Grade 3D Optical Crystal Acrylic Graded Slab (TAG / BGS / PSA Collector Case!) */
        .acrylic-case {
          display: none;
          position: absolute;
          inset: -16px -12px -12px -12px;
          padding-top: 56px;
          border-radius: 20px;
          transform: translateZ(8px);
          transform-style: preserve-3d;
          pointer-events: none;
          border: 1.5px solid rgba(235, 244, 255, 0.52);
          background:
            linear-gradient(152deg, rgba(255, 255, 255, 0.14) 0%, rgba(196, 224, 255, 0.03) 28%, rgba(255, 255, 255, 0.005) 56%, rgba(255, 238, 196, 0.09) 100%);
          box-shadow:
            0 0 0 1px rgba(255, 255, 255, 0.24) inset,
            0 0 0 5px rgba(210, 228, 255, 0.08) inset,
            0 18px 44px rgba(0, 0, 0, 0.62);
        }
        .acrylic-case::after {
          content: "";
          position: absolute;
          inset: 54px 8px 8px 8px;
          border-radius: 13px;
          border: 1px solid rgba(255, 255, 255, 0.20);
          box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45);
          pointer-events: none;
        }
        .slab.is-graded .acrylic-case { display: block; }
        .slab.is-graded .face-front,
        .slab.is-graded .face-back,
        .slab.is-graded .edge-slice {
          top: 46px;
          bottom: 4px;
          left: 4px;
          right: 4px;
        }
        .acrylic-header {
          position: absolute;
          top: 7px;
          left: 8px;
          right: 8px;
          height: 38px;
          border-radius: 9px;
          padding: 0 10px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: linear-gradient(180deg, #131622 0%, #0a0c14 100%);
          border: 1px solid rgba(236, 198, 112, 0.62);
          box-shadow: inset 0 1px 0 rgba(255, 248, 220, 0.28), 0 4px 12px rgba(0, 0, 0, 0.56);
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        }
        .acrylic-meta {
          display: flex;
          flex-direction: column;
          line-height: 1.18;
          min-width: 0;
        }
        .acrylic-brand {
          font-size: 7px;
          font-weight: 800;
          letter-spacing: 1.8px;
          color: rgba(244, 212, 134, 0.85);
        }
        .acrylic-title {
          font-size: 9.5px;
          font-weight: 800;
          color: #f6f8ff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 152px;
        }
        .acrylic-score-box {
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 3px 8px;
          border-radius: 6px;
          background: linear-gradient(135deg, #fff5ce 0%, #e4b248 100%);
          color: #160f02;
          font-weight: 900;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65);
        }
        .acrylic-grade-lbl {
          font-size: 7px;
          letter-spacing: 0.5px;
        }
        .acrylic-grade-num {
          font-size: 13px;
          line-height: 1;
        }
        .acrylic-glass-sheen {
          position: absolute;
          inset: 0;
          border-radius: inherit;
          background:
            linear-gradient(124deg, transparent 18%, rgba(255, 255, 255, 0.16) 24%, rgba(255, 255, 255, 0.03) 30%, transparent 38%, transparent 74%, rgba(188, 226, 255, 0.10) 80%, transparent 88%);
          pointer-events: none;
        }
      </style>
      <div class="slab" part="slab">
        <div class="slab-shadow"></div>
        <div class="edge-slice edge-s1"></div>
        <div class="edge-slice edge-s2"></div>
        <div class="edge-slice edge-s3"></div>
        <div class="edge-slice edge-s4"></div>
        <div class="edge-slice edge-s5"></div>

        <div class="face face-front" part="front" data-render-style="dramatic">
          <canvas part="canvas"></canvas>
          <div class="rim-sheen"></div>
        </div>

        <div class="face face-back" part="back" data-back="gemini">
          <div class="back-art-slot">${CARD_BACKS.gemini}</div>
          <img class="back-custom-img" alt="Card Back" hidden />
          <div class="back-holo"></div>
          <div class="back-glare"></div>
          <div class="rim-sheen"></div>
        </div>

        <div class="acrylic-case" part="slab-case" aria-hidden="true">
          <div class="acrylic-header">
            <div class="acrylic-meta">
              <span class="acrylic-brand">BANANA 3D · AUTHENTIC</span>
              <span class="acrylic-title">GEM COLLECTOR</span>
            </div>
            <div class="acrylic-score-box">
              <span class="acrylic-grade-lbl">GEM MT</span>
              <span class="acrylic-grade-num">10</span>
            </div>
          </div>
          <div class="acrylic-glass-sheen"></div>
        </div>
      </div>
    `;

    this._slab = this.shadowRoot.querySelector('.slab');
    this._slabShadow = this.shadowRoot.querySelector('.slab-shadow');
    this._faceFront = this.shadowRoot.querySelector('.face-front');
    this._faceBack = this.shadowRoot.querySelector('.face-back');
    this._backHolo = this.shadowRoot.querySelector('.back-holo');
    this._backGlare = this.shadowRoot.querySelector('.back-glare');
    this._backArtSlot = this.shadowRoot.querySelector('.back-art-slot');
    this._backCustomImg = this.shadowRoot.querySelector('.back-custom-img');
    this._acrylicTitle = this.shadowRoot.querySelector('.acrylic-title');
    this._acrylicGradeLbl = this.shadowRoot.querySelector('.acrylic-grade-lbl');
    this._acrylicGradeNum = this.shadowRoot.querySelector('.acrylic-grade-num');
    this._canvas = this.shadowRoot.querySelector('canvas');

    this._state = {
      backStyle: 'gemini',
      renderStyle: 0,
      depth: 0.068,
      normalScale: 1.28,
      lightPower: 1.08,
      lightColor: [1.0, 0.96, 0.88],
      rimColor: [0.38, 0.86, 1.0],
      ambient: 0.42,
      metallic: 0.80,
      shadowStr: 0.58,
      foil: 0.72,
      foilMode: 0,
      foilRegion: 0,
      lenticular: 0,
      etch: 0.0,
      frameBreak: 0.0,
      frameTint: [0.96, 0.82, 0.46],
      frameStyle: 0,
      pixelate: 0.0,
      graded: false,
      gradeScore: '10',
      gradeLabel: 'GEM MT',
      gradeTitle: 'GEM COLLECTOR',
      tiltMax: 28,
      reveal: 1.0,
      targetReveal: 1.0,
      wavePos: 2.0,
      debugMode: 0,
      loupe: false,
      autoSmooth: false,
      spinMode: 'none',
      gyroEnabled: false,
      interactive: true,
    };
    this._pixelateAnim = null;
    this._hasOverlay = false;
    this._overlaySource = null;

    this._orbit = {
      baseYaw: 0,
      basePitch: 0,
      hoverYaw: 0,
      hoverPitch: 0,
      curYaw: 0,
      curPitch: 0,
      velYaw: 0,
      velPitch: 0,
    };
    this._drag = { active: false, pointerId: null, lastX: 0, lastY: 0, moved: false };
    this._light = { x: 0.45, y: 0.55, z: 1.25, tx: 0.45, ty: 0.55, manual: false };
    this._loupeState = { x: 0.5, y: 0.56, tx: 0.5, ty: 0.56, open: 0 };
    this._splitState = { pos: 0.5, target: 0.5 };
    this._altLoupe = false;
    this._pointerHover = false;
    this._texSize = [832, 1248];
    this._ready = false;
    this._dirty = true;
    this._inViewport = true;
    this._pageVisible = typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true;
    this._wasShowingBack = false;
    this._wasBackFacing = false;
    this._lastTiltX = 0;
    this._lastTiltY = 0;
    this._loadSeq = 0;
    this._lastSrcUrl = null;
    this._lastAutoSmooth = false;
    this._cachedRect = null;
    this._raf = 0;
    this._startTime = performance.now();
    this._lastTime = this._startTime;
    this._awakeningAnim = null;

    this._glResources = null;
    this._onPointerEnter = this._onPointerEnter.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._onDblClick = this._onDblClick.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onDeviceOrientation = this._onDeviceOrientation.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);
    this._onContextLost = this._onContextLost.bind(this);
    this._onContextRestored = this._onContextRestored.bind(this);
    this._tick = this._tick.bind(this);
  }

  connectedCallback() {
    if (!this.hasAttribute('tabindex')) this.setAttribute('tabindex', '0');
    this._syncAllAttributes();
    this._initWebGL();
    this._bindEvents();

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(this);

    if (typeof IntersectionObserver !== 'undefined') {
      this._intersectionObserver = new IntersectionObserver(
        (entries) => {
          const hit = entries.some((e) => e.isIntersecting);
          if (hit !== this._inViewport) {
            this._inViewport = hit;
            if (hit) {
              this._markDirty();
              this._ensureTicking();
            }
          }
        },
        { threshold: 0.01 }
      );
      this._intersectionObserver.observe(this);
    }

    this._resize();
    if (this.getAttribute('src')) {
      this.loadSheet(this.getAttribute('src')).catch(() => {});
    }
    this._markDirty();
    this._ensureTicking();
  }

  disconnectedCallback() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._intersectionObserver?.disconnect();
    this._intersectionObserver = null;
    this._unbindEvents();
    this._cleanupWebGL();
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;
    this._applyAttribute(name, newVal);
    if (name === 'src' && this._gl && newVal) {
      this.loadSheet(newVal).catch(() => {});
    }
  }

  _syncAllAttributes() {
    for (const attr of RelightCardElement.observedAttributes) {
      if (this.hasAttribute(attr)) this._applyAttribute(attr, this.getAttribute(attr));
    }
  }

  _markDirty() {
    this._dirty = true;
    this._ensureTicking();
  }

  _ensureTicking() {
    if (!this._raf && this.isConnected && this._pageVisible && this._inViewport) {
      this._lastTime = performance.now();
      this._raf = requestAnimationFrame(this._tick);
    }
  }

  _syncLoupeCursorClass() {
    const active = Boolean(this._state.loupe || this._altLoupe);
    this.classList.toggle('loupe-on', active);
  }

  _applyAttribute(name, val) {
    const s = this._state;
    const num = (fallback) => (val === null || val === '' || Number.isNaN(Number(val)) ? fallback : Number(val));
    switch (name) {
      case 'back-src':
        if (val) {
          this._backCustomImg.src = val;
          this._backCustomImg.hidden = false;
          this._backArtSlot.style.display = 'none';
        } else {
          this._backCustomImg.hidden = true;
          this._backArtSlot.style.display = '';
        }
        break;
      case 'back-style':
        this.setBackStyle(val || 'gemini');
        break;
      case 'render-style':
        s.renderStyle = (val === 'fineart' || val === '1') ? 1 : 0;
        this._faceFront.dataset.renderStyle = s.renderStyle === 1 ? 'fineart' : 'dramatic';
        break;
      case 'depth': s.depth = num(0.068); break;
      case 'normal-scale': s.normalScale = num(1.28); break;
      case 'light-intensity': s.lightPower = num(1.08); break;
      case 'light-color': s.lightColor = parseHexColor(val, [1.0, 0.96, 0.88]); break;
      case 'rim-color': s.rimColor = parseHexColor(val, [0.38, 0.86, 1.0]); break;
      case 'ambient': s.ambient = num(0.42); break;
      case 'metallic': s.metallic = num(0.80); break;
      case 'shadow': s.shadowStr = num(0.58); break;
      case 'foil': s.foil = num(0.72); break;
      case 'foil-region': s.foilRegion = Math.max(0, FOIL_REGIONS.indexOf(val)); break;
      case 'lenticular': s.lenticular = Math.max(0, PRINT_STYLES.indexOf(val)); break;
      case 'foil-mode':
        s.foilMode = typeof val === 'string' && val in FOIL_MAP ? FOIL_MAP[val] : num(0);
        break;
      case 'etch': s.etch = num(0.0); break;
      case 'frame-break': s.frameBreak = clamp01(num(0.0)); break;
      case 'frame-tint': s.frameTint = parseHexColor(val, [0.96, 0.82, 0.46]); break;
      case 'frame-style': s.frameStyle = val === 'pixel' ? 1 : val === 'rainbow' ? 2 : num(0); break;
      case 'pixelate': s.pixelate = clamp01(num(0.0)); break;
      case 'graded':
        s.graded = val !== null && val !== 'false';
        this._slab.classList.toggle('is-graded', s.graded);
        break;
      case 'grade-score':
        s.gradeScore = val || '10';
        if (this._acrylicGradeNum) this._acrylicGradeNum.textContent = s.gradeScore;
        break;
      case 'grade-label':
        s.gradeLabel = val || 'GEM MT';
        if (this._acrylicGradeLbl) this._acrylicGradeLbl.textContent = s.gradeLabel;
        break;
      case 'grade-title':
        s.gradeTitle = val || 'GEM COLLECTOR';
        if (this._acrylicTitle) this._acrylicTitle.textContent = s.gradeTitle;
        break;
      case 'tilt-max': s.tiltMax = num(28); break;
      case 'spin-mode': s.spinMode = val || 'none'; break;
      case 'reveal':
        s.reveal = s.targetReveal = Math.max(0, Math.min(1, num(1.0)));
        s.wavePos = 2.0;
        break;
      case 'debug-mode':
        s.debugMode = typeof val === 'string' && val in DEBUG_MAP ? DEBUG_MAP[val] : num(0);
        break;
      case 'loupe':
        s.loupe = val !== null && val !== 'false';
        this._syncLoupeCursorClass();
        break;
      case 'auto-smooth': s.autoSmooth = val !== null && val !== 'false'; break;
      case 'auto-float':
        if (val !== null && val !== 'false') s.spinMode = 'float';
        else if (s.spinMode === 'float') s.spinMode = 'none';
        break;
      case 'gyro': s.gyroEnabled = val !== null && val !== 'false'; break;
      case 'interactive': s.interactive = val !== 'false'; break;
    }
    this._markDirty();
  }

  // Public imperative API
  setParams(patch) {
    const s = this._state;
    if ('backStyle' in patch) this.setBackStyle(patch.backStyle);
    if ('renderStyle' in patch) {
      s.renderStyle = (patch.renderStyle === 'fineart' || patch.renderStyle === 1) ? 1 : 0;
      this._faceFront.dataset.renderStyle = s.renderStyle === 1 ? 'fineart' : 'dramatic';
    }
    if ('depth' in patch) s.depth = Number(patch.depth);
    if ('normalScale' in patch) s.normalScale = Number(patch.normalScale);
    if ('lightPower' in patch) s.lightPower = Number(patch.lightPower);
    if ('lightColor' in patch) s.lightColor = Array.isArray(patch.lightColor) ? patch.lightColor : parseHexColor(patch.lightColor, s.lightColor);
    if ('rimColor' in patch) s.rimColor = Array.isArray(patch.rimColor) ? patch.rimColor : parseHexColor(patch.rimColor, s.rimColor);
    if ('ambient' in patch) s.ambient = Number(patch.ambient);
    if ('metallic' in patch) s.metallic = Number(patch.metallic);
    if ('shadowStr' in patch) s.shadowStr = Number(patch.shadowStr);
    if ('foil' in patch) s.foil = Number(patch.foil);
    if ('foilRegion' in patch) this._applyAttribute('foil-region', patch.foilRegion);
    if ('lenticular' in patch) this._applyAttribute('lenticular', patch.lenticular);
    if ('foilMode' in patch) s.foilMode = typeof patch.foilMode === 'string' ? (FOIL_MAP[patch.foilMode] ?? 0) : Number(patch.foilMode);
    if ('etch' in patch) s.etch = Number(patch.etch);
    if ('frameBreak' in patch) s.frameBreak = clamp01(Number(patch.frameBreak));
    if ('frameTint' in patch) s.frameTint = Array.isArray(patch.frameTint) ? patch.frameTint : parseHexColor(patch.frameTint, s.frameTint);
    if ('frameStyle' in patch) s.frameStyle = patch.frameStyle === 'pixel' ? 1 : patch.frameStyle === 'rainbow' ? 2 : Number(patch.frameStyle || 0);
    if ('pixelate' in patch) s.pixelate = clamp01(Number(patch.pixelate));
    if ('graded' in patch) {
      s.graded = Boolean(patch.graded);
      this._slab.classList.toggle('is-graded', s.graded);
    }
    if ('gradeScore' in patch) {
      s.gradeScore = String(patch.gradeScore || '10');
      if (this._acrylicGradeNum) this._acrylicGradeNum.textContent = s.gradeScore;
    }
    if ('gradeLabel' in patch) {
      s.gradeLabel = String(patch.gradeLabel || 'GEM MT');
      if (this._acrylicGradeLbl) this._acrylicGradeLbl.textContent = s.gradeLabel;
    }
    if ('gradeTitle' in patch) {
      s.gradeTitle = String(patch.gradeTitle || 'GEM COLLECTOR');
      if (this._acrylicTitle) this._acrylicTitle.textContent = s.gradeTitle;
    }
    if ('tiltMax' in patch) s.tiltMax = Number(patch.tiltMax);
    if ('reveal' in patch) { s.reveal = s.targetReveal = Number(patch.reveal); s.wavePos = 2.0; }
    if ('debugMode' in patch) s.debugMode = typeof patch.debugMode === 'string' ? (DEBUG_MAP[patch.debugMode] ?? 0) : Number(patch.debugMode);
    if ('loupe' in patch) {
      s.loupe = Boolean(patch.loupe);
      this._syncLoupeCursorClass();
    }
    if ('loupePos' in patch && Array.isArray(patch.loupePos)) {
      this._loupeState.tx = clamp01(Number(patch.loupePos[0]));
      this._loupeState.ty = clamp01(Number(patch.loupePos[1]));
    }
    if ('splitPos' in patch) {
      this._splitState.target = Math.max(0.08, Math.min(0.92, Number(patch.splitPos)));
    }
    if ('spinMode' in patch) s.spinMode = patch.spinMode || 'none';
    if ('autoFloat' in patch) s.spinMode = patch.autoFloat ? 'float' : (s.spinMode === 'float' ? 'none' : s.spinMode);
    if ('autoSmooth' in patch) s.autoSmooth = Boolean(patch.autoSmooth);
    this._markDirty();
  }

  /** Return a clean snapshot of current component parameters and orientation state. */
  getState() {
    const s = this._state;
    return {
      backStyle: s.backStyle,
      renderStyle: s.renderStyle === 1 ? 'fineart' : 'dramatic',
      depth: s.depth,
      normalScale: s.normalScale,
      lightPower: s.lightPower,
      lightColor: rgbToHex(s.lightColor),
      rimColor: rgbToHex(s.rimColor),
      ambient: s.ambient,
      metallic: s.metallic,
      shadowStr: s.shadowStr,
      foil: s.foil,
      foilMode: FOIL_NAMES[s.foilMode] || 'prism',
      foilRegion: FOIL_REGIONS[s.foilRegion],
      lenticular: PRINT_STYLES[s.lenticular],
      etch: s.etch,
      tiltMax: s.tiltMax,
      spinMode: s.spinMode,
      reveal: s.reveal,
      debugMode: DEBUG_NAMES[s.debugMode] || 'final',
      loupe: s.loupe,
      autoSmooth: s.autoSmooth,
      gyroEnabled: s.gyroEnabled,
      interactive: s.interactive,
      showingBack: this.isShowingBack(),
    };
  }

  /** Toggle the 2.38x Optical Jeweler's Loupe on/off and return the new state. */
  toggleLoupe(force) {
    this._state.loupe = typeof force === 'boolean' ? force : !this._state.loupe;
    this._syncLoupeCursorClass();
    this._markDirty();
    return this._state.loupe;
  }

  /** Force a synchronous render and capture the WebGL canvas as a data URL (safe with preserveDrawingBuffer: false). */
  captureSnapshot(type = 'image/png', quality) {
    if (this._gl && this._ready) {
      const elapsed = (performance.now() - this._startTime) / 1000;
      this._render(elapsed, this._lastTiltX, this._lastTiltY);
    }
    return this._canvas.toDataURL(type, quality);
  }

  /** Matched lighting and pose for the three prints, independent of screen DPR. */
  capturePrintSheet(labels = ['Original', 'Ink', 'Gilded']) {
    const gl = this._gl;
    if (!this._ready || !gl || gl.isContextLost()) throw new Error('Card is not ready');
    const sheet = document.createElement('canvas');
    sheet.width = 1500;
    sheet.height = 840;
    const ctx = sheet.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, sheet.height);
    bg.addColorStop(0, '#1c202a');
    bg.addColorStop(1, '#090b11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.textAlign = 'center';
    ctx.font = '500 26px Georgia, "Songti SC", serif';
    const { width, height } = this._canvas;
    const pose = { ...this._state, reveal: 1, wavePos: 2, debugMode: 0, pixelate: 0 };
    // Reuse the current textures and shader. Copy each tile before WebGL
    // discards the buffer and restore the interactive view in the same task.
    try {
      this._canvas.width = 448;
      this._canvas.height = 672;
      gl.viewport(0, 0, 448, 672);
      for (let i = 0; i < PRINT_STYLES.length; i++) {
        pose.lenticular = i;
        this._render(0, 0.48, -0.12, pose, 0);
        const x = 42 + i * 484;
        ctx.beginPath();
        ctx.roundRect(x, 42, 448, 672, 25);
        ctx.save();
        ctx.clip();
        ctx.drawImage(this._canvas, x, 42);
        ctx.restore();
        ctx.strokeStyle = '#e5c99a66';
        ctx.stroke();
        ctx.fillStyle = '#eddaba';
        ctx.fillText(labels[i], x + 224, 783, 418);
      }
    } finally {
      this._canvas.width = width;
      this._canvas.height = height;
      gl.viewport(0, 0, width, height);
      this._render((performance.now() - this._startTime) / 1000, this._lastTiltX, this._lastTiltY);
    }
    return sheet.toDataURL('image/png');
  }

  /** Set absolute orbit angle in degrees (yaw: unlimited 360°, pitch: -58°..58°). */
  setOrbit(yawDeg, pitchDeg = 0) {
    this._orbit.baseYaw = yawDeg;
    this._orbit.basePitch = Math.max(-58, Math.min(58, pitchDeg));
    this._orbit.velYaw = 0;
    this._orbit.velPitch = 0;
    this._markDirty();
  }

  /** Switch between built-in collector card back presets: 'gemini' | 'astrolabe' | 'cyber' | 'sakura'. */
  setBackStyle(style) {
    const key = style && style in CARD_BACKS ? style : 'gemini';
    this._state.backStyle = key;
    this._faceBack.dataset.back = key;
    this._backArtSlot.innerHTML = CARD_BACKS[key];
    if (!this.getAttribute('back-src')) {
      this._backCustomImg.hidden = true;
      this._backArtSlot.style.display = '';
    }
    this._markDirty();
    return key;
  }

  /** Cycle to the next built-in collector card back style. */
  cycleBackStyle() {
    const idx = BACK_STYLE_KEYS.indexOf(this._state.backStyle);
    return this.setBackStyle(BACK_STYLE_KEYS[(idx + 1) % BACK_STYLE_KEYS.length]);
  }

  /** Flip smoothly to show the collector card back (180°). */
  showBack() {
    const mod = (((this._orbit.baseYaw % 360) + 540) % 360) - 180;
    if (Math.abs(mod) <= 90) {
      const baseTurn = Math.round(this._orbit.baseYaw / 360) * 360;
      this._orbit.baseYaw = baseTurn + 180;
      this._orbit.basePitch = 0;
      this._orbit.velYaw = 0;
      this._markDirty();
    }
  }

  /** Flip smoothly back to show the front face (0°). */
  showFront() {
    const baseTurn = Math.round(this._orbit.baseYaw / 360) * 360;
    this._orbit.baseYaw = baseTurn;
    this._orbit.basePitch = 0;
    this._orbit.velYaw = 0;
    this._markDirty();
  }

  /** Flip smoothly between front face (0°) and collector card back (180°). */
  flip() {
    const mod = (((this._orbit.baseYaw % 360) + 540) % 360) - 180;
    const isBack = Math.abs(mod) > 90;
    const baseTurn = Math.round(this._orbit.baseYaw / 360) * 360;
    this._orbit.baseYaw = isBack ? baseTurn : baseTurn + 180;
    this._orbit.basePitch = 0;
    this._orbit.velYaw = 0;
    this._markDirty();
    return !isBack;
  }

  /** Smoothly reset camera orientation back to front center (0°, 0°). */
  resetView() {
    const nearestFront = Math.round(this._orbit.baseYaw / 360) * 360;
    this._orbit.baseYaw = nearestFront;
    this._orbit.basePitch = 0;
    this._orbit.hoverYaw = 0;
    this._orbit.hoverPitch = 0;
    this._orbit.velYaw = 0;
    this._orbit.velPitch = 0;
    this._markDirty();
  }

  isShowingBack() {
    const mod = (((this._orbit.curYaw % 360) + 540) % 360) - 180;
    return Math.abs(mod) > 90;
  }

  setTilt(nx, ny, immediate = false) {
    const cx = Math.max(-1, Math.min(1, nx));
    const cy = Math.max(-1, Math.min(1, ny));
    this._orbit.hoverYaw = cx * this._state.tiltMax;
    this._orbit.hoverPitch = -cy * (this._state.tiltMax * 0.8);
    if (!this._light.manual) {
      this._light.tx = cx * 1.45;
      this._light.ty = -cy * 1.45;
    }
    // A shared timeline can pose multiple cards without per-instance easing drift.
    if (immediate) {
      this._orbit.curYaw = this._orbit.baseYaw + this._orbit.hoverYaw;
      this._orbit.curPitch = Math.max(-62, Math.min(62, this._orbit.basePitch + this._orbit.hoverPitch));
      this._light.x = this._light.tx;
      this._light.y = this._light.ty;
    }
    this._markDirty();
  }

  setLightPosition(x, y, z = 1.25, manual = true) {
    this._light.manual = manual;
    this._light.tx = x;
    this._light.ty = y;
    this._light.z = z;
    this._markDirty();
  }

  playAwakenReveal({ holdFlatMs = 1500, sweepMs = 1150, showcaseTilt = true } = {}) {
    this.resetView();
    this._state.spinMode = 'none';
    this._awakeningAnim = { start: performance.now(), holdFlatMs, sweepMs, showcaseTilt };
    this._state.reveal = 0;
    this._state.wavePos = -0.35;
    this._orbit.curYaw = this._orbit.baseYaw;
    this._orbit.curPitch = 0;
    this._markDirty();
  }

  stopAwakenReveal() {
    this._awakeningAnim = null;
    this._state.reveal = 1.0;
    this._state.wavePos = 2.0;
    this._markDirty();
  }

  /** Smoothly animate De-Pixelation Mosaic Sweep (1.0 -> 0.0) into razor-sharp 3D relief! */
  playDepixelateReveal({ durationMs = 760 } = {}) {
    this._pixelateAnim = { start: performance.now(), durationMs };
    this._state.pixelate = 1.0;
    this._markDirty();
  }

  /** Bind (or clear with null) a high-DPI 1024x1536 TCG typography & bezel overlay Canvas/Image */
  setOverlay(source = null) {
    this._overlaySource = source;
    const gl = this._gl;
    if (!gl || !this._overlayTex) {
      this._hasOverlay = Boolean(source);
      this._markDirty();
      return;
    }
    if (!source) {
      this._hasOverlay = false;
      this._markDirty();
      return;
    }
    gl.bindTexture(gl.TEXTURE_2D, this._overlayTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this._hasOverlay = true;
    this._markDirty();
  }

  async requestGyro() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res !== 'granted') return false;
    }
    this._state.gyroEnabled = true;
    this._markDirty();
    return true;
  }

  async loadSheet(srcOrSource, { autoSmooth } = {}) {
    const seq = ++this._loadSeq;
    const doSmooth = autoSmooth ?? this._state.autoSmooth;
    try {
      let source = srcOrSource;
      if (typeof srcOrSource === 'string') {
        this._lastSrcUrl = srcOrSource;
        this._lastAutoSmooth = doSmooth;
        source = await new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error(`Failed to load G-Buffer sheet: ${srcOrSource}`));
          img.src = srcOrSource;
        });
      }
      if (seq !== this._loadSeq) return false;
      const uploadSource = doSmooth ? browserAntiTearProcess(source) : source;
      if (seq !== this._loadSeq) {
        if (doSmooth && uploadSource instanceof HTMLCanvasElement) {
          uploadSource.width = 0;
          uploadSource.height = 0;
        }
        return false;
      }
      this._uploadTexture(uploadSource);
      // Free temporary 11+ MB Canvas2D RAM buffer immediately after uploading texture to WebGL VRAM
      if (doSmooth && uploadSource instanceof HTMLCanvasElement) {
        uploadSource.width = 0;
        uploadSource.height = 0;
      }
      this.dispatchEvent(new CustomEvent('load', { detail: { width: this._texSize[0], height: this._texSize[1] } }));
      return true;
    } catch (err) {
      if (seq === this._loadSeq) {
        this.dispatchEvent(new CustomEvent('error', { detail: { error: err } }));
      }
      throw err;
    }
  }

  _initWebGL() {
    const gl = this._canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      console.error('<relight-card> WebGL context unavailable');
      return;
    }
    this._gl = gl;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh) || 'Shader compile error';
        gl.deleteShader(sh);
        throw new Error(log);
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || 'Program link error';
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      throw new Error(log);
    }
    gl.useProgram(prog);
    this._prog = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uNames = [
      'uTex', 'uTexSize', 'uTilt', 'uLightPos', 'uLightColor', 'uRimColor',
      'uDepth', 'uNormalScale', 'uLightPower', 'uAmbient', 'uMetallic',
      'uShadowStr', 'uFoil', 'uFoilMode', 'uFoilRegion', 'uLenticular', 'uPrintMix',
      'uEtch', 'uReveal', 'uWavePos', 'uTime',
      'uDebugMode', 'uRenderStyle', 'uSplitPos', 'uLoupe',
      'uFrameBreak', 'uFrameTint', 'uFrameStyle', 'uPixelate',
      'uOverlayTex', 'uHasOverlay'
    ];
    this._u = {};
    for (const name of uNames) this._u[name] = gl.getUniformLocation(prog, name);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this._tex = tex;

    const overlayTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, overlayTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this._overlayTex = overlayTex;
    if (this._overlaySource) {
      this.setOverlay(this._overlaySource);
    }

    this._glResources = { vs, fs, prog, buf, tex, overlayTex };
  }

  _cleanupWebGL() {
    const gl = this._gl;
    const r = this._glResources;
    if (gl && r) {
      if (r.tex) gl.deleteTexture(r.tex);
      if (r.overlayTex) gl.deleteTexture(r.overlayTex);
      if (r.buf) gl.deleteBuffer(r.buf);
      if (r.prog) gl.deleteProgram(r.prog);
      if (r.vs) gl.deleteShader(r.vs);
      if (r.fs) gl.deleteShader(r.fs);
    }
    this._glResources = null;
    this._prog = null;
    this._tex = null;
    this._overlayTex = null;
    this._u = null;
    this._gl = null;
    this._ready = false;
  }

  _uploadTexture(source) {
    const gl = this._gl;
    if (!gl || !this._tex) return;
    const w = source.naturalWidth || source.width;
    const h = source.naturalHeight || source.height;
    this._texSize = [w, h];
    gl.bindTexture(gl.TEXTURE_2D, this._tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this._ready = true;
    this._markDirty();
    if (this._pageVisible && this._inViewport && !this._wasBackFacing) {
      const elapsed = (performance.now() - this._startTime) / 1000;
      this._render(elapsed, this._lastTiltX, this._lastTiltY);
      this._dirty = false;
    }
  }

  _resize() {
    const rect = this.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this._cachedRect = rect;
    // Cap DPR at 1.65: matches ~600x900 native quadrant texel density while saving 32% Retina fragment fill-rate
    const dpr = Math.min(window.devicePixelRatio || 1, 1.65);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (this._canvas.width !== w || this._canvas.height !== h) {
      this._canvas.width = w;
      this._canvas.height = h;
      this._gl?.viewport(0, 0, w, h);
      this._markDirty();
      if (this._gl && this._ready && this._pageVisible && this._inViewport) {
        const elapsed = (performance.now() - this._startTime) / 1000;
        this._render(elapsed, this._lastTiltX, this._lastTiltY);
      }
    }
  }

  _bindEvents() {
    this.addEventListener('pointerenter', this._onPointerEnter);
    this.addEventListener('pointerdown', this._onPointerDown);
    this.addEventListener('pointermove', this._onPointerMove);
    this.addEventListener('pointerup', this._onPointerUp);
    this.addEventListener('pointercancel', this._onPointerUp);
    this.addEventListener('pointerleave', this._onPointerLeave);
    this.addEventListener('dblclick', this._onDblClick);
    this.addEventListener('keydown', this._onKeyDown);
    this._canvas.addEventListener('webglcontextlost', this._onContextLost);
    this._canvas.addEventListener('webglcontextrestored', this._onContextRestored);
    window.addEventListener('deviceorientation', this._onDeviceOrientation);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _unbindEvents() {
    this.removeEventListener('pointerenter', this._onPointerEnter);
    this.removeEventListener('pointerdown', this._onPointerDown);
    this.removeEventListener('pointermove', this._onPointerMove);
    this.removeEventListener('pointerup', this._onPointerUp);
    this.removeEventListener('pointercancel', this._onPointerUp);
    this.removeEventListener('pointerleave', this._onPointerLeave);
    this.removeEventListener('dblclick', this._onDblClick);
    this.removeEventListener('keydown', this._onKeyDown);
    this._canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this._canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    window.removeEventListener('deviceorientation', this._onDeviceOrientation);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }

  _onPointerEnter() {
    this._cachedRect = this.getBoundingClientRect();
  }

  _onVisibilityChange() {
    this._pageVisible = document.visibilityState !== 'hidden';
    if (this._pageVisible) {
      this._markDirty();
      this._ensureTicking();
    }
  }

  _onContextLost(e) {
    e.preventDefault();
    this._ready = false;
  }

  _onContextRestored() {
    this._cleanupWebGL();
    this._initWebGL();
    this._resize();
    if (this._lastSrcUrl) {
      this.loadSheet(this._lastSrcUrl, { autoSmooth: this._lastAutoSmooth }).catch(() => {});
    }
    this._markDirty();
  }

  _onKeyDown(e) {
    if (!this._state.interactive) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.setOrbit(this._orbit.baseYaw - 15, this._orbit.basePitch);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.setOrbit(this._orbit.baseYaw + 15, this._orbit.basePitch);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.setOrbit(this._orbit.baseYaw, this._orbit.basePitch + 10);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.setOrbit(this._orbit.baseYaw, this._orbit.basePitch - 10);
    } else if (e.key === 'f' || e.key === 'F' || e.key === 'Enter') {
      e.preventDefault();
      this.flip();
    } else if (e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      this.toggleLoupe();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      this.resetView();
      this.dispatchEvent(new CustomEvent('viewreset'));
    }
  }

  _onPointerDown(e) {
    if (!this._state.interactive || e.button !== 0) return;
    const rect = this.getBoundingClientRect();
    this._cachedRect = rect;
    if (rect.width && rect.height) {
      const uvX = clamp01((e.clientX - rect.left) / rect.width);
      const uvY = clamp01(1 - (e.clientY - rect.top) / rect.height);
      this._loupeState.tx = uvX;
      this._loupeState.ty = uvY;
      if (this._state.debugMode === 7) {
        this._splitState.target = Math.max(0.08, Math.min(0.92, uvX));
      }
    }
    this._drag.active = true;
    this._drag.pointerId = e.pointerId;
    this._drag.lastX = e.clientX;
    this._drag.lastY = e.clientY;
    this._drag.moved = false;
    this._orbit.velYaw = 0;
    this._orbit.velPitch = 0;
    this.classList.add('dragging');
    try { this.setPointerCapture(e.pointerId); } catch {}
    this._markDirty();
  }

  _onPointerMove(e) {
    if (!this._state.interactive) return;

    const wantAltLoupe = Boolean(e.altKey) && !this._drag.active;
    if (wantAltLoupe !== this._altLoupe) {
      this._altLoupe = wantAltLoupe;
      this._syncLoupeCursorClass();
      this._markDirty();
    }

    const rect = this._cachedRect || (this._cachedRect = this.getBoundingClientRect());
    if (rect.width && rect.height) {
      const uvX = clamp01((e.clientX - rect.left) / rect.width);
      const uvY = clamp01(1 - (e.clientY - rect.top) / rect.height);
      this._loupeState.tx = uvX;
      this._loupeState.ty = uvY;
      if (this._state.debugMode === 7) {
        this._splitState.target = Math.max(0.08, Math.min(0.92, uvX));
        this._markDirty();
      }
    }

    if (this._drag.active) {
      // When dragging inside Split Compare or Loupe mode, slide the loupe/split smoothly without spinning 360° away
      if (this._state.debugMode === 7 || this._state.loupe) {
        if (rect.width && rect.height) {
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
          this.setTilt(nx, ny);
        }
        return;
      }

      const dx = e.clientX - this._drag.lastX;
      const dy = e.clientY - this._drag.lastY;
      this._drag.lastX = e.clientX;
      this._drag.lastY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) this._drag.moved = true;

      const dYaw = dx * 0.58;
      const dPitch = -dy * 0.42;
      this._orbit.baseYaw += dYaw;
      this._orbit.basePitch = Math.max(-58, Math.min(58, this._orbit.basePitch + dPitch));
      this._orbit.hoverYaw = 0;
      this._orbit.hoverPitch = 0;
      this._orbit.velYaw = dYaw * 16;
      this._orbit.velPitch = dPitch * 10;
      if (this._state.spinMode === 'turntable') this._state.spinMode = 'none';
      this._markDirty();
      return;
    }

    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    this._pointerHover = true;
    this.setTilt(nx, ny);
  }

  _onPointerUp(e) {
    if (!this._drag.active) return;
    this._drag.active = false;
    this.classList.remove('dragging');
    try { this.releasePointerCapture(e.pointerId); } catch {}
    this._markDirty();
  }

  _onPointerLeave() {
    this._pointerHover = false;
    if (this._altLoupe) {
      this._altLoupe = false;
      this._syncLoupeCursorClass();
    }
    if (!this._drag.active) {
      this._orbit.hoverYaw = 0;
      this._orbit.hoverPitch = 0;
      if (!this._light.manual) {
        this._light.tx = 0.45;
        this._light.ty = 0.55;
      }
      if (this._state.debugMode === 7) {
        this._splitState.target = 0.5;
      }
      this._markDirty();
    }
  }

  _onDblClick() {
    if (!this._state.interactive) return;
    this.resetView();
    this.dispatchEvent(new CustomEvent('viewreset'));
  }

  _onDeviceOrientation(e) {
    if (!this._state.gyroEnabled || e.gamma === null || e.beta === null) return;
    const nx = Math.max(-1, Math.min(1, e.gamma / 26));
    const ny = Math.max(-1, Math.min(1, (e.beta - 45) / 26));
    this.setTilt(nx, ny);
  }

  _tick(now) {
    this._raf = 0;
    if (!this.isConnected || !this._pageVisible || !this._inViewport) return;

    const dt = Math.max(0, Math.min(0.05, (now - this._lastTime) / 1000));
    this._lastTime = now;
    const elapsed = (now - this._startTime) / 1000;
    const s = this._state;
    const o = this._orbit;

    // Smooth De-Pixelation Mosaic Sweep (Pixel Pack rebuild handoff -> razor-sharp 3D card!)
    if (this._pixelateAnim) {
      const p = Math.min(1, (now - this._pixelateAnim.start) / Math.max(100, this._pixelateAnim.durationMs));
      const ease = 1 - Math.pow(1 - p, 2.6);
      s.pixelate = Math.max(0, 1.0 - ease);
      if (p >= 1) {
        s.pixelate = 0;
        this._pixelateAnim = null;
    this._hasOverlay = false;
    this._overlaySource = null;
      }
    }

    // Scripted 2D -> 3D Awakening Reveal
    if (this._awakeningAnim) {
      const a = this._awakeningAnim;
      const ms = now - a.start;
      if (ms < a.holdFlatMs) {
        s.reveal = 0.0;
        s.wavePos = -0.35;
        o.hoverYaw = 0;
        o.hoverPitch = 0;
      } else if (ms < a.holdFlatMs + a.sweepMs) {
        const p = (ms - a.holdFlatMs) / a.sweepMs;
        const ease = p * p * (3 - 2 * p);
        s.reveal = Math.min(1.0, ease * 1.35);
        s.wavePos = -0.25 + ease * 1.6;
        if (a.showcaseTilt) {
          o.hoverYaw = Math.sin(ease * Math.PI * 1.15) * 34;
          o.hoverPitch = Math.sin(ease * Math.PI * 0.75) * 14;
        }
      } else {
        s.reveal = 1.0;
        s.wavePos = 2.0;
        const post = (ms - a.holdFlatMs - a.sweepMs) / 1000;
        if (a.showcaseTilt && !this._pointerHover && !this._drag.active && post < 4.5) {
          o.hoverYaw = Math.sin(post * 1.6) * 32;
          o.hoverPitch = Math.cos(post * 1.1) * 14;
        } else if (post >= 4.5) {
          this._awakeningAnim = null;
        }
      }
    } else if (!this._drag.active) {
      if (Math.abs(o.velYaw) > 0.2 || Math.abs(o.velPitch) > 0.2) {
        o.baseYaw += o.velYaw * dt;
        o.basePitch = Math.max(-58, Math.min(58, o.basePitch + o.velPitch * dt));
        const decay = Math.exp(-5.2 * dt);
        o.velYaw *= decay;
        o.velPitch *= decay;
      }
      if (s.spinMode === 'turntable') {
        o.baseYaw += 46 * dt;
        o.hoverPitch = Math.sin(elapsed * 0.9) * 10;
      } else if ((s.spinMode === 'float' || s.debugMode === 7) && !this._pointerHover) {
        // Gentle automatic tilt sway in Float mode and hands-free Split Compare mode so 3D half stays alive
        const amp = s.debugMode === 7 && s.spinMode !== 'float' ? 0.42 : 0.95;
        o.hoverYaw = Math.sin(elapsed * 1.15) * (s.tiltMax * amp);
        o.hoverPitch = Math.cos(elapsed * 0.85) * (s.tiltMax * amp * 0.58);
      }
    }

    const targetYaw = o.baseYaw + o.hoverYaw;
    const targetPitch = Math.max(-62, Math.min(62, o.basePitch + o.hoverPitch));
    const smooth = 1 - Math.exp(-10.5 * dt);
    const fastSmooth = 1 - Math.exp(-16.0 * dt);
    const prevCurYaw = o.curYaw;
    const prevCurPitch = o.curPitch;
    o.curYaw += (targetYaw - o.curYaw) * smooth;
    o.curPitch += (targetPitch - o.curPitch) * smooth;

    const relYaw = (((o.curYaw % 360) + 540) % 360) - 180;
    const clampedYaw = Math.max(-72, Math.min(72, relYaw));
    const clampedPitch = Math.max(-58, Math.min(58, o.curPitch));
    const effReveal = s.debugMode === 1 || s.debugMode === 5 ? 0 : s.reveal;

    const shaderTiltX = Math.sin((clampedYaw * Math.PI) / 180) * 1.48;
    const shaderTiltY = -Math.sin((clampedPitch * Math.PI) / 180) * 1.38;
    this._lastTiltX = shaderTiltX;
    this._lastTiltY = shaderTiltY;

    if (!this._light.manual && (this._drag.active || s.spinMode !== 'none' || s.debugMode === 7 || Math.abs(o.baseYaw) > 1)) {
      this._light.tx = shaderTiltX * 1.25;
      this._light.ty = -shaderTiltY * 1.25;
    }
    const prevLx = this._light.x;
    const prevLy = this._light.y;
    this._light.x += (this._light.tx - this._light.x) * smooth;
    this._light.y += (this._light.ty - this._light.y) * smooth;

    // Smooth Optical Loupe position & open/close animation
    const loupeTargetOpen = (s.loupe || this._altLoupe) ? 1.0 : 0.0;
    const ls = this._loupeState;
    const prevLoupeOpen = ls.open;
    ls.open += (loupeTargetOpen - ls.open) * fastSmooth;
    if (ls.open < 0.002 && loupeTargetOpen === 0) ls.open = 0;
    ls.x += (ls.tx - ls.x) * fastSmooth;
    ls.y += (ls.ty - ls.y) * fastSmooth;
    const loupeAnimating =
      Math.abs(loupeTargetOpen - ls.open) > 0.004 ||
      Math.abs(ls.open - prevLoupeOpen) > 0.002 ||
      (ls.open > 0.005 && (Math.abs(ls.tx - ls.x) > 0.001 || Math.abs(ls.ty - ls.y) > 0.001));

    // Smooth 2D|3D Split Compare divider position
    const sp = this._splitState;
    const prevSplit = sp.pos;
    sp.pos += (sp.target - sp.pos) * fastSmooth;
    const splitAnimating = s.debugMode === 7 && (Math.abs(sp.target - sp.pos) > 0.001 || Math.abs(sp.pos - prevSplit) > 0.0005);

    const showingBackNow = this.isShowingBack();
    if (showingBackNow !== this._wasShowingBack) {
      this._wasShowingBack = showingBackNow;
      this.dispatchEvent(new CustomEvent('facechange', {
        detail: { side: showingBackNow ? 'back' : 'front', showingBack: showingBackNow },
      }));
    }

    const isBackFacing = Math.abs(relYaw) > 94 && effReveal > 0.5;
    const turnedToFront = this._wasBackFacing && !isBackFacing;
    this._wasBackFacing = isBackFacing;

    const motionActive =
      Boolean(this._awakeningAnim) ||
      Boolean(this._pixelateAnim) ||
      this._drag.active ||
      s.spinMode === 'turntable' ||
      s.spinMode === 'float' ||
      s.debugMode === 7 ||
      loupeAnimating ||
      splitAnimating ||
      Math.abs(o.velYaw) > 0.2 ||
      Math.abs(o.velPitch) > 0.2 ||
      Math.abs(targetYaw - o.curYaw) > 0.01 ||
      Math.abs(targetPitch - o.curPitch) > 0.01 ||
      Math.abs(o.curYaw - prevCurYaw) > 0.005 ||
      Math.abs(o.curPitch - prevCurPitch) > 0.005 ||
      Math.abs(this._light.tx - this._light.x) > 0.001 ||
      Math.abs(this._light.ty - this._light.y) > 0.001 ||
      Math.abs(this._light.x - prevLx) > 0.0005 ||
      Math.abs(this._light.y - prevLy) > 0.0005;

    const cosmosTwinkleActive =
      s.foil > 0.001 &&
      s.foilMode === 1 &&
      (s.debugMode === 0 || s.debugMode === 7) &&
      s.reveal > 0.01 &&
      !isBackFacing &&
      (motionActive || this._pointerHover);

    if (this._dirty || motionActive) {
      const rx = o.curPitch * effReveal;
      const ry = o.curYaw * effReveal;
      this._slab.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      const sx = (-Math.sin((o.curYaw * Math.PI) / 180) * 28 * effReveal).toFixed(1);
      const sy = (24 + Math.sin((o.curPitch * Math.PI) / 180) * 18 * effReveal).toFixed(1);
      this._slabShadow.style.transform = `translate3d(${sx}px, ${sy}px, -22px) scale(0.95)`;

      // Only update back-face glare/holo transforms when back face is actually near/in view (zero front-hover cost!)
      if (Math.abs(relYaw) > 86) {
        const backRelYaw = ((((o.curYaw - 180) % 360) + 540) % 360) - 180;
        const gx = Math.sin((backRelYaw * Math.PI) / 180) * 22;
        const gy = -Math.sin((clampedPitch * Math.PI) / 180) * 19;
        const hRot = (backRelYaw * 0.75 - clampedPitch * 0.5).toFixed(1);
        const bholo = Math.min(1, 0.35 + (Math.abs(Math.sin((backRelYaw * Math.PI) / 180)) + Math.abs(Math.sin((clampedPitch * Math.PI) / 180))) * 0.85) * Math.min(1.2, s.foil);
        this._backGlare.style.transform = `translate3d(${gx.toFixed(1)}%, ${gy.toFixed(1)}%, 0)`;
        this._backHolo.style.transform = `translate3d(${(gx * 0.65).toFixed(1)}%, ${(gy * 0.65).toFixed(1)}%, 0) rotate(${hRot}deg)`;
        this._backHolo.style.opacity = bholo.toFixed(2);
      }
    }

    if (!isBackFacing && (this._dirty || motionActive || cosmosTwinkleActive || turnedToFront)) {
      this._render(elapsed, shaderTiltX, shaderTiltY);
      this._dirty = false;
    } else if (isBackFacing && this._dirty) {
      this._dirty = false;
    }

    if (motionActive || cosmosTwinkleActive) {
      this._raf = requestAnimationFrame(this._tick);
    }
  }

  _render(elapsed, tiltX, tiltY, s = this._state, lens = this._loupeState.open) {
    const gl = this._gl;
    if (!gl || !this._ready || !this._prog) return;
    const u = this._u;
    const ls = this._loupeState;

    gl.useProgram(this._prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._tex);
    gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uTexSize, this._texSize[0], this._texSize[1]);
    gl.uniform2f(u.uTilt, tiltX, tiltY);
    gl.uniform3f(u.uLightPos, this._light.x, this._light.y, this._light.z);
    gl.uniform3fv(u.uLightColor, s.lightColor);
    gl.uniform3fv(u.uRimColor, s.rimColor);
    gl.uniform1f(u.uDepth, s.depth);
    gl.uniform1f(u.uNormalScale, s.normalScale);
    gl.uniform1f(u.uLightPower, s.lightPower);
    gl.uniform1f(u.uAmbient, s.ambient);
    gl.uniform1f(u.uMetallic, s.metallic);
    gl.uniform1f(u.uShadowStr, s.shadowStr);
    gl.uniform1f(u.uFoil, s.foil);
    gl.uniform1i(u.uFoilMode, s.foilMode);
    gl.uniform1i(u.uFoilRegion, s.foilRegion);
    gl.uniform1i(u.uLenticular, s.lenticular);
    // Keep head-on viewing stable. Even a low hover limit can reach print B.
    const span = 1.48 * Math.sin(Math.max(1, Math.min(28, s.tiltMax)) * Math.PI / 180);
    const t = s.lenticular ? clamp01((tiltX / span - 0.14) / 0.44) : 0;
    gl.uniform1f(u.uPrintMix, t * t * (3 - 2 * t));
    gl.uniform1f(u.uEtch, s.etch);
    gl.uniform1f(u.uReveal, s.reveal);
    gl.uniform1f(u.uWavePos, s.wavePos);
    gl.uniform1f(u.uTime, elapsed);
    gl.uniform1i(u.uDebugMode, s.debugMode);
    gl.uniform1i(u.uRenderStyle, s.renderStyle);
    gl.uniform1f(u.uSplitPos, this._splitState.pos);
    gl.uniform3f(u.uLoupe, ls.x, ls.y, lens);
    gl.uniform1f(u.uFrameBreak, s.frameBreak);
    gl.uniform3fv(u.uFrameTint, s.frameTint);
    gl.uniform1i(u.uFrameStyle, s.frameStyle);
    gl.uniform1f(u.uPixelate, s.pixelate);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._overlayTex);
    gl.uniform1i(u.uOverlayTex, 1);
    gl.uniform1f(u.uHasOverlay, this._hasOverlay ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('relight-card')) {
  customElements.define('relight-card', RelightCardElement);
}
