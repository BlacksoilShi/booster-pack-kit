/**
 * Booster Pack Opening Presets & 5-Card Yu-Gi-Oh! Base Card Set
 *
 * Self-contained data registry focused purely on the Booster Pack Opening System:
 *  - 5 Yu-Gi-Oh! 2x2 G-Buffer base cards (Blue-Eyes, Slifer, Dark Magician, DMG, Red-Eyes)
 *  - 2 Switchable Pack Appearance & 3D Rip VFX Presets (`duel` Lightning & `voxel` Voxel Rebuild)
 *  - 3 Rotating 5-Channel PBR Pack Cover Editions per Preset
 *  - 5 Collector Rarity Tiers & 13 Real-Time WebGL Foil Crafts
 */

export const FOIL_CRAFTS = [
  { id: 'pbr', name: '纯物理浮雕', en: 'Pure Sculpt PBR', desc: '纯粹法线浮雕与定向金属高光' },
  { id: 'illustration', name: '插画柔光', en: 'Illustration Satin', desc: '深层暖金背光与丝绒轮廓微闪' },
  { id: 'star', name: '星芒镭射', en: 'Starlight Holo', desc: '双层深空视差星芒与激光条纹' },
  { id: 'cosmos', name: '星尘圆斑', en: 'Cosmos Orbs', desc: '复古星尘散景圆斑双平面折射' },
  { id: 'parallax', name: '视差全息', en: 'Dual-Depth Parallax', desc: '背腔冷色折射与前景暖金浮雕反差' },
  { id: 'prism', name: '幻彩全息', en: 'Prism Diffraction', desc: '全光谱斜向棱镜分光与锐利棱边' },
  { id: 'gold', name: '鎏金浮雕', en: 'Gilded 24K Gold', desc: '拉丝 24K 烫金高光与浮雕金脊' },
  { id: 'etch', name: 'SAR 微蚀刻', en: 'SAR Micro-Etch', desc: '日版 SAR 指纹等高线微雕肌理' },
  { id: 'glitter', name: '微雕碎闪', en: 'Topographic Glitter', desc: '等高线微雕沟槽与钻石微粒碎闪' },
  { id: 'rainbow', name: '彩虹秘稀', en: 'Secret Rainbow', desc: '珠光金属薄膜虹彩弯曲贴合 3D 法线' },
  { id: 'qcsr', name: '25th 彩钻', en: 'Quarter Century', desc: '游戏王 25 周年斜交菱格彩钻全息' },
  { id: 'gold_split', name: '24K 熔金底', en: 'Molten Gold Split', desc: '锤纹 24K 纯金深景配原色立体浮雕角色' },
  { id: 'ink', name: '漫画水墨', en: 'Comic Ink Split', desc: '高反差黑白网点水墨配冷银浮雕轮廓' },
];

export const FOIL_CRAFT_MAP = Object.fromEntries(FOIL_CRAFTS.map((c) => [c.id, c]));

export const RARITIES = {
  R: {
    id: 'R',
    rank: 1,
    label: 'R',
    name: '银字浮雕',
    en: 'RELIEF RARE',
    color: '#c2cedf',
    glow: 'rgba(188, 204, 230, 0.45)',
    price: 3.5,
    foils: ['pbr', 'illustration'],
    shader: { depthMul: 0.92, normalMul: 0.95, foil: 0.42, metallic: 0.72, etch: 0.0, lightPower: 1.04 },
  },
  SR: {
    id: 'SR',
    rank: 2,
    label: 'SR',
    name: '星芒面闪',
    en: 'STARLIGHT HOLO',
    color: '#b894ea',
    glow: 'rgba(184, 148, 234, 0.52)',
    price: 8.5,
    foils: ['star', 'cosmos'],
    shader: { depthMul: 1.0, normalMul: 1.0, foil: 0.78, metallic: 0.80, etch: 0.0, lightPower: 1.08 },
  },
  SSR: {
    id: 'SSR',
    rank: 3,
    label: 'SSR',
    name: '24K 鎏金',
    en: 'GILDED PARALLAX',
    color: '#f2ca64',
    glow: 'rgba(244, 198, 78, 0.68)',
    price: 18.0,
    foils: ['gold', 'parallax', 'prism'],
    shader: { depthMul: 1.08, normalMul: 1.05, foil: 0.92, metallic: 0.88, etch: 0.24, lightPower: 1.12 },
  },
  UR: {
    id: 'UR',
    rank: 4,
    label: 'UR',
    name: '熔金微雕',
    en: 'MOLTEN MICRO-ETCH',
    color: '#f4a468',
    glow: 'rgba(244, 158, 92, 0.76)',
    price: 24.5,
    foils: ['gold_split', 'glitter', 'etch'],
    shader: { depthMul: 1.14, normalMul: 1.10, foil: 1.0, metallic: 0.94, etch: 0.56, lightPower: 1.15 },
  },
  SP: {
    id: 'SP',
    rank: 5,
    label: 'SP',
    name: '25th 彩钻',
    en: 'QUARTER CENTURY SECRET',
    color: '#fff2b2',
    glow: 'rgba(255, 224, 132, 0.88)',
    price: 48.0,
    foils: ['qcsr', 'gold_split', 'rainbow'],
    shader: { depthMul: 1.18, normalMul: 1.14, foil: 1.12, metallic: 0.98, etch: 0.46, lightPower: 1.18 },
  },
};

function makeCard(folder, id, name, enName, subtitle, chant, opts = {}) {
  return {
    id,
    name,
    enName,
    subtitle,
    chant,
    gbufferSrc: `/assets/cards/${folder}/gbuffer_2x2.png`,
    thumbSrc: `/assets/cards/${folder}/albedo.png`,
    maskSrc: `/assets/cards/${folder}/mask.png`,
    normalSrc: `/assets/cards/${folder}/normal.png`,
    backSrc: '/assets/cards/backs/back_yugioh.png',
    renderStyle: opts.renderStyle || 'dramatic',
    accent: opts.accent || '#f2ca64',
    fxPalette: opts.fxPalette || ['#ffe48a', '#f5f0e2', '#d8a63c'],
    baseCfg: {
      depth: opts.depth ?? 0.088,
      normalScale: opts.normalScale ?? 1.38,
      ambient: opts.ambient ?? 0.42,
      shadowStr: opts.shadowStr ?? 0.64,
      lightColor: opts.lightColor || '#fff9ee',
      rimColor: opts.rimColor || opts.accent || '#f2ca64',
    },
  };
}

/** 5 Yu-Gi-Oh! Base Cards (2x2 G-Buffer: Albedo + Depth + Normal + Subject Mask) */
export const BASE_CARDS = [
  makeCard(
    'ygo_red_eyes',
    'ygo_red_eyes',
    '真红眼黑龙',
    'RED-EYES BLACK DRAGON',
    '暗属性 · 龙族 · LV.7',
    '黑炎弹！拥有真红双瞳的黑龙，蕴藏着无限的可能性！',
    {
      accent: '#ff5238',
      rimColor: '#ff5c3e',
      lightColor: '#fff2ea',
      fxPalette: ['#ff5238', '#ffaa44', '#ffe29c'],
      depth: 0.088,
    }
  ),
  makeCard(
    'ygo_dark_magician_girl',
    'ygo_dark_magician_girl',
    '黑魔导女孩',
    'DARK MAGICIAN GIRL',
    '暗属性 · 魔法师族 · LV.6',
    '黑爆裂破魔导！星光魔杖挥舞，奇迹与魔法一同闪耀！',
    {
      accent: '#d89eff',
      rimColor: '#e2a8ff',
      lightColor: '#fff6fa',
      renderStyle: 'fineart',
      fxPalette: ['#e2a8ff', '#ffe284', '#f4eef8'],
      depth: 0.084,
    }
  ),
  makeCard(
    'ygo_dark_magician',
    'ygo_dark_magician',
    '黑魔导',
    'DARK MAGICIAN',
    '暗属性 · 魔法师族 · LV.7',
    '黑魔导爆裂破！作为魔法师攻击力与守备力皆为最高级别的王牌！',
    {
      accent: '#c074ff',
      rimColor: '#c074ff',
      lightColor: '#f8f2ff',
      fxPalette: ['#c478ff', '#ffe284', '#e8d8ff'],
      depth: 0.088,
    }
  ),
  makeCard(
    'ygo_slifer',
    'ygo_slifer',
    '奥西里斯的天空龙',
    'SLIFER THE SKY DRAGON',
    '神属性 · 幻神兽族 · LV.10',
    '天空雷鸣响彻之时，赤红神龙降临苍穹——超电导波雷鸣炮！',
    {
      accent: '#ff4834',
      rimColor: '#ff5238',
      lightColor: '#fff4e6',
      fxPalette: ['#ff4a36', '#ffd858', '#fff4cc'],
      depth: 0.090,
    }
  ),
  makeCard(
    'ygo_blue_eyes',
    'ygo_blue_eyes',
    '青眼白龙',
    'BLUE-EYES WHITE DRAGON',
    '光属性 · 龙族 · LV.8',
    '毁灭的爆裂疾风弹！以高攻击力著称的传说之龙，任何对手都能粉碎！',
    {
      accent: '#f4d070',
      rimColor: '#e8effa',
      lightColor: '#f6faff',
      fxPalette: ['#fff4c8', '#ecc158', '#e6effa'],
      depth: 0.090,
    }
  ),
];

export const CARD_MAP = Object.fromEntries(BASE_CARDS.map((c) => [c.id, c]));

function heroAssets(cardId) {
  const c = CARD_MAP[cardId];
  return c ? { heroArtSrc: c.thumbSrc, heroMaskSrc: c.maskSrc, heroNormalSrc: c.normalSrc } : {};
}

/**
 * 5 Pluggable Booster Pack Appearance + 3D Rip VFX Presets (all opening the 5 Yu-Gi-Oh! base cards!)
 *  1. `duel`:   Metallic 24K Foil Pouch + 3D Fractal Lightning Strikes + Ace Monster Silhouette Flash
 *  2. `voxel`:  Midnight Holographic Pixel Pouch + 352-Cube 3D Voxel Shatter & Card Reconstruction
 *  3. `slash`:  Lacquer Vermilion Katana Seal Pouch + 3D Sweeping Blade Arc & Diagonal Fault-Line Rupture
 *  4. `seal`:   Antique Ribbon & Wax-Seal Collector Pouch + Cross Fracture & 72-Shard 3D Crystal Shatter
 *  5. `vortex`: Obsidian Mirror Star-Chart Pouch + 6-Tendril 3D Singularity Implosion & Starlight Burst
 */
export const PACK_PRESETS = {
  duel: {
    id: 'duel',
    name: '千年决斗 · 雷击召唤',
    shortName: '⚡ 雷击召唤',
    archetype: 'yugioh',
    stageTheme: 'yugioh',
    cardLayoutMode: 'yugioh',
    hint: '✦ 按住顶部封口向右撕开召唤雷击 · 拖拽包身可 360° 赏包 ✦',
    reopenLabel: '✦ 再拆一包 · 雷击召唤',
    editions: [
      {
        id: 'yugioh',
        style: 'yugioh',
        enTop: 'YU-GI-OH! · DUEL MONSTERS',
        cnTitle: '游 戏 王 · 青 眼 传 说',
        subTitle: 'LEGEND OF BLUE EYES · 25TH QCSR',
        c1: '#0e1836',
        c2: '#1f3670',
        c3: '#070a18',
        gold: '#f7d276',
        accent: '#e8c468',
        ...heroAssets('ygo_blue_eyes'),
      },
      {
        id: 'yugioh',
        style: 'yugioh',
        enTop: 'YU-GI-OH! · EGYPTIAN GOD',
        cnTitle: '游 戏 王 · 千 年 神 降',
        subTitle: 'SLIFER THE SKY DRAGON · 5 CARDS',
        c1: '#2e0b12',
        c2: '#5c1820',
        c3: '#140408',
        gold: '#ffda78',
        accent: '#ff4a38',
        ...heroAssets('ygo_slifer'),
      },
      {
        id: 'yugioh',
        style: 'yugioh',
        enTop: 'YU-GI-OH! · DARK MAGIC',
        cnTitle: '游 戏 王 · 暗 黑 魔 导',
        subTitle: 'DARK MAGICIAN ARCHIVE · 5 CARDS',
        c1: '#1d0e36',
        c2: '#391d6b',
        c3: '#0b0518',
        gold: '#f8d682',
        accent: '#c472ff',
        ...heroAssets('ygo_dark_magician'),
      },
    ],
  },
  voxel: {
    id: 'voxel',
    name: '暗夜体素 · 像素重组',
    shortName: '🧊 体素重组',
    archetype: 'pixel',
    stageTheme: 'celestia',
    cardLayoutMode: 'pixel',
    hint: '✦ 按住顶部封口向右撕开触发 352 块体素重组 · 拖拽包身可 360° 赏包 ✦',
    reopenLabel: '✦ 再拆一包 · 体素重组',
    editions: [
      {
        id: 'pixel',
        style: 'pixel',
        packWord1: 'MIDNIGHT',
        packWord2: 'DUEL',
        enTop: 'VOXEL EDITION // 01',
        cnTitle: '暗 夜 体 素 · 青 眼 觉 醒',
        subTitle: '352-CUBE VOXEL REBUILD · 5 CARDS',
        c1: '#0b1442',
        c2: '#1d2d7e',
        c3: '#05081a',
        gold: '#66f0ff',
        accent: '#9862ff',
        ...heroAssets('ygo_blue_eyes'),
      },
      {
        id: 'pixel',
        style: 'pixel',
        packWord1: 'CRIMSON',
        packWord2: 'VOXEL',
        enTop: 'VOXEL EDITION // 02',
        cnTitle: '暗 夜 体 素 · 天 空 神 龙',
        subTitle: '352-CUBE VOXEL REBUILD · 5 CARDS',
        c1: '#240b28',
        c2: '#541846',
        c3: '#090514',
        gold: '#ffd85c',
        accent: '#ff5e84',
        ...heroAssets('ygo_slifer'),
      },
      {
        id: 'pixel',
        style: 'pixel',
        packWord1: 'ARCANE',
        packWord2: 'MATRIX',
        enTop: 'VOXEL EDITION // 03',
        cnTitle: '暗 夜 体 素 · 暗 黑 魔 导',
        subTitle: '352-CUBE VOXEL REBUILD · 5 CARDS',
        c1: '#140c3a',
        c2: '#301c78',
        c3: '#060516',
        gold: '#84f4ff',
        accent: '#c46bff',
        ...heroAssets('ygo_dark_magician'),
      },
    ],
  },
  slash: {
    id: 'slash',
    name: '漆金拔刀 · 居合斩裂',
    shortName: '⚔️ 居合斩裂',
    archetype: 'slash',
    stageTheme: 'yugioh',
    cardLayoutMode: 'yugioh',
    hint: '✦ 按住顶部封口向右拔刀斩裂卡包 · 拖拽包身可 360° 赏包 ✦',
    reopenLabel: '✦ 再拆一包 · 居合斩裂',
    editions: [
      {
        id: 'slash',
        style: 'slash',
        sealKanji: '斩',
        enTop: 'IAIDO BLADE · VERMILION',
        cnTitle: '漆 金 拔 刀 · 红 莲 斩',
        subTitle: 'FAULT-LINE BLADE RUPTURE · 5 CARDS',
        c1: '#22090d',
        c2: '#4d141c',
        c3: '#0c0406',
        gold: '#f4c868',
        accent: '#ff4834',
        ...heroAssets('ygo_red_eyes'),
      },
      {
        id: 'slash',
        style: 'slash',
        sealKanji: '神',
        enTop: 'IAIDO BLADE · CRIMSON GOD',
        cnTitle: '漆 金 拔 刀 · 天 雷 斩',
        subTitle: 'FAULT-LINE BLADE RUPTURE · 5 CARDS',
        c1: '#2a0b0e',
        c2: '#641a1e',
        c3: '#100406',
        gold: '#ffe082',
        accent: '#ff6438',
        ...heroAssets('ygo_slifer'),
      },
      {
        id: 'slash',
        style: 'slash',
        sealKanji: '银',
        enTop: 'IAIDO BLADE · SILVER FANG',
        cnTitle: '漆 金 拔 刀 · 白 龙 斩',
        subTitle: 'FAULT-LINE BLADE RUPTURE · 5 CARDS',
        c1: '#0d1424',
        c2: '#1f3254',
        c3: '#06080f',
        gold: '#eef2fb',
        accent: '#b4d0f8',
        ...heroAssets('ygo_blue_eyes'),
      },
    ],
  },
  seal: {
    id: 'seal',
    name: '古董火漆 · 封印碎裂',
    shortName: '🔥 封印碎裂',
    archetype: 'seal',
    stageTheme: 'yugioh',
    cardLayoutMode: 'yugioh',
    hint: '✦ 按住顶部封口撕破火漆触发 72 面晶体碎裂 · 拖拽包身可 360° 赏包 ✦',
    reopenLabel: '✦ 再拆一包 · 封印碎裂',
    editions: [
      {
        id: 'seal',
        style: 'seal',
        waxText: 'SEAL',
        enTop: 'IMPERIAL ARCHIVE · WAX SEAL',
        cnTitle: '古 董 火 漆 · 皇 室 封 印',
        subTitle: '72-SHARD CRYSTAL SHATTER · 5 CARDS',
        c1: '#1d1610',
        c2: '#3b2c1d',
        c3: '#0b0806',
        gold: '#ecc064',
        accent: '#c82a2a',
        ...heroAssets('ygo_blue_eyes'),
      },
      {
        id: 'seal',
        style: 'seal',
        waxText: 'ARCANA',
        enTop: 'IMPERIAL ARCHIVE · AMETHYST',
        cnTitle: '古 董 火 漆 · 秘 仪 封 印',
        subTitle: '72-SHARD CRYSTAL SHATTER · 5 CARDS',
        c1: '#191024',
        c2: '#34204c',
        c3: '#090610',
        gold: '#f0cc78',
        accent: '#9844cc',
        ...heroAssets('ygo_dark_magician'),
      },
      {
        id: 'seal',
        style: 'seal',
        waxText: 'FLAME',
        enTop: 'IMPERIAL ARCHIVE · EMBER',
        cnTitle: '古 董 火 漆 · 炽 炎 封 印',
        subTitle: '72-SHARD CRYSTAL SHATTER · 5 CARDS',
        c1: '#20100d',
        c2: '#462018',
        c3: '#0c0605',
        gold: '#f4c668',
        accent: '#d84226',
        ...heroAssets('ygo_red_eyes'),
      },
    ],
  },
  vortex: {
    id: 'vortex',
    name: '黑曜镜面 · 维度星门',
    shortName: '🌌 维度星门',
    archetype: 'vortex',
    stageTheme: 'vortex',
    cardLayoutMode: 'yugioh',
    hint: '✦ 按住顶部封口撕开触发星门坍缩跃迁 · 拖拽包身可 360° 赏包 ✦',
    reopenLabel: '✦ 再拆一包 · 维度星门',
    editions: [
      {
        id: 'vortex',
        style: 'vortex',
        enTop: 'OBSIDIAN MIRROR · STAR GATE',
        cnTitle: '黑 曜 星 门 · 银 穹 裂 隙',
        subTitle: '6-TENDRIL SINGULARITY · 5 CARDS',
        c1: '#0a0d18',
        c2: '#1a243e',
        c3: '#04050a',
        gold: '#e8effa',
        accent: '#98c8ff',
        ...heroAssets('ygo_blue_eyes'),
      },
      {
        id: 'vortex',
        style: 'vortex',
        enTop: 'OBSIDIAN MIRROR · ECLIPSE',
        cnTitle: '黑 曜 星 门 · 蚀 月 奇 点',
        subTitle: '6-TENDRIL SINGULARITY · 5 CARDS',
        c1: '#120b1e',
        c2: '#281844',
        c3: '#05040b',
        gold: '#f0e6ff',
        accent: '#c088ff',
        ...heroAssets('ygo_dark_magician_girl'),
      },
      {
        id: 'vortex',
        style: 'vortex',
        enTop: 'OBSIDIAN MIRROR · SOLARIS',
        cnTitle: '黑 曜 星 门 · 辉 金 奇 点',
        subTitle: '6-TENDRIL SINGULARITY · 5 CARDS',
        c1: '#14110b',
        c2: '#302616',
        c3: '#070604',
        gold: '#ffecc0',
        accent: '#f0c45c',
        ...heroAssets('ygo_slifer'),
      },
    ],
  },
};

export function getPresetTheme(presetId, editionIdx = 0) {
  const preset = PACK_PRESETS[presetId] || PACK_PRESETS.duel;
  return preset.editions[editionIdx % preset.editions.length];
}

export function buildRelightParams(cardData, rarityId, foilCraftId, { frameBreak = true, isPixel = false } = {}) {
  const r = RARITIES[rarityId] || RARITIES.R;
  const b = cardData.baseCfg;
  const frameStyle = rarityId === 'SP' ? 2 : isPixel ? 1 : 0;
  return {
    renderStyle: cardData.renderStyle,
    depth: Number(Math.min(0.115, b.depth * r.shader.depthMul).toFixed(3)),
    normalScale: Number(Math.min(1.65, b.normalScale * r.shader.normalMul).toFixed(2)),
    lightPower: r.shader.lightPower,
    ambient: b.ambient,
    metallic: r.shader.metallic,
    shadowStr: b.shadowStr,
    foil: r.shader.foil,
    foilMode: foilCraftId,
    etch: r.shader.etch,
    lightColor: b.lightColor,
    rimColor: b.rimColor,
    frameBreak: frameBreak ? (rarityId === 'R' ? 0.72 : 1.0) : 0.0,
    frameTint: r.color,
    frameStyle,
    tiltMax: 28,
  };
}
