/**
 * Commercial Full-Art Card Frame & Typography Overlay Compositor (1024 x 1536)
 *
 * Outputs a high-DPI overlay canvas bound to `<relight-card>`'s `uOverlayTex` uniform:
 *  - Strictly constrains artwork, flames, wings & POM parallax INSIDE the metallic outer frame
 *    via solid matte-obsidian outer card margin (`fillOuterCardMargin`) & inner shadowbox bevel
 *  - Supports 2 clean frame presentations for the 5 Yu-Gi-Oh! base cards:
 *      1. `yugioh` (Over-Rush 25th Full-Art): Attribute Orb, Level Stars, 24K Champagne/Platinum bezel,
 *         solid-backed Obsidian Lore & ATK/DEF plaque with gold-stamped limited serial
 *      2. `pixel` (Cyber Voxel Full-Art): Sleek cyber-chrome bezel + floating top stats & bottom signature move
 */

const _layoutCache = new Map();

export const CARD_TCG_SPECS = {
  ygo_blue_eyes: {
    attr: 'LIGHT', attrZh: '光', attrCol: '#ffe688', attrCol2: '#98d8ff',
    level: 8, typeLine: '[ 龙族 / 通常 · 25TH OVER-RUSH ]',
    moveName: '毁灭的爆裂疾风弹',
    lore: '以高攻击力著称的传说之龙。任何对手都能粉碎，其破坏力不可估量。',
    atk: '3000', def: '2500', setCode: 'LOB-JP001',
    stage: 'LV.8', hp: '300', energyCol: '#72d8ff',
  },
  ygo_slifer: {
    attr: 'DIVINE', attrZh: '神', attrCol: '#ff6444', attrCol2: '#ffda66',
    level: 10, typeLine: '[ 幻神兽族 / 效果 · 25TH OVER-RUSH ]',
    moveName: '超电导波雷鸣炮',
    lore: '天空雷鸣响彻之时，赤红神龙降临苍穹，攻守随手牌数无限攀升。',
    atk: 'X000', def: 'X000', setCode: 'GBI-JP001',
    stage: 'GOD', hp: '400', energyCol: '#ff5c42',
  },
  ygo_dark_magician: {
    attr: 'DARK', attrZh: '暗', attrCol: '#c678ff', attrCol2: '#7a52d8',
    level: 7, typeLine: '[ 魔法师族 / 通常 · 25TH OVER-RUSH ]',
    moveName: '黑魔导爆裂破',
    lore: '作为魔法师，攻击力与守备力皆为最高级别的千年王牌魔导师。',
    atk: '2500', def: '2100', setCode: 'LOB-JP005',
    stage: 'LV.7', hp: '250', energyCol: '#b874ff',
  },
  ygo_dark_magician_girl: {
    attr: 'DARK', attrZh: '暗', attrCol: '#e498ff', attrCol2: '#8a62d8',
    level: 6, typeLine: '[ 魔法师族 / 效果 · 25TH OVER-RUSH ]',
    moveName: '黑爆裂破魔导',
    lore: '墓地中每存在一位黑魔导，星光魔力便令此卡攻击力提升 300 点。',
    atk: '2000', def: '1700', setCode: 'MFC-JP000',
    stage: 'LV.6', hp: '200', energyCol: '#e28eff',
  },
  ygo_red_eyes: {
    attr: 'DARK', attrZh: '暗', attrCol: '#ff4a38', attrCol2: '#ffaa44',
    level: 7, typeLine: '[ 龙族 / 通常 · 25TH OVER-RUSH ]',
    moveName: '黑炎弹',
    lore: '拥有真红双瞳的黑龙。漆黑之炎将眼前的一切化为灰烬，蕴藏无限可能。',
    atk: '2400', def: '2000', setCode: 'LOB-JP070',
    stage: 'LV.7', hp: '240', energyCol: '#ff5c38',
  },
};

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fillOuterCardMargin(ctx, w, h, inset = 24, radius = 36, fillStyle = '#070910') {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.moveTo(inset + radius, inset);
  ctx.arcTo(w - inset, inset, w - inset, h - inset, radius);
  ctx.arcTo(w - inset, h - inset, inset, h - inset, radius);
  ctx.arcTo(inset, h - inset, inset, inset, radius);
  ctx.arcTo(inset, inset, w - inset, inset, radius);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill('evenodd');
  ctx.restore();
}

function drawRecessedInnerBevel(ctx, w, h, inset = 24, radius = 36) {
  ctx.save();
  roundRectPath(ctx, inset, inset, w - inset * 2, h - inset * 2, radius);
  ctx.clip();
  roundRectPath(ctx, inset, inset, w - inset * 2, h - inset * 2, radius);
  ctx.strokeStyle = 'rgba(5, 7, 13, 0.88)';
  ctx.lineWidth = 20;
  ctx.stroke();
  roundRectPath(ctx, inset + 4, inset + 4, w - (inset + 4) * 2, h - (inset + 4) * 2, Math.max(8, radius - 4));
  ctx.strokeStyle = 'rgba(5, 7, 13, 0.44)';
  ctx.lineWidth = 26;
  ctx.stroke();
  ctx.restore();
}

function drawFiveStar(ctx, cx, cy, rOut, rIn, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? rOut : rIn;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function wrapText(ctx, text, maxW) {
  const chars = Array.from(text || '');
  const lines = [];
  let cur = '';
  for (const ch of chars) {
    if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
      lines.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function getCardLayoutCanvas(cardData, rarityId = 'SP', { isPixel = false, serial = null } = {}) {
  const key = `${cardData.id}_${rarityId}_${isPixel ? 'px' : 'ygo'}_${serial || 0}`;
  if (_layoutCache.has(key)) return _layoutCache.get(key);

  const w = 1024;
  const h = 1536;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const spec = CARD_TCG_SPECS[cardData.id] || CARD_TCG_SPECS.ygo_blue_eyes;

  if (isPixel) {
    renderCyberVoxelLayout(ctx, w, h, cardData, spec, rarityId, serial);
  } else {
    renderYugiohOverRushLayout(ctx, w, h, cardData, spec, rarityId, serial);
  }

  _layoutCache.set(key, c);
  return c;
}

/* ==================== TEMPLATE 1: YU-GI-OH! OVER-RUSH 25TH FULL-ART ==================== */
function renderYugiohOverRushLayout(ctx, w, h, card, s, rarityId, serial = null) {
  const isGoldTier = rarityId === 'SSR' || rarityId === 'UR' || rarityId === 'SP';

  const borderGrad = ctx.createLinearGradient(0, 0, w, h);
  if (rarityId === 'SP') {
    borderGrad.addColorStop(0, '#fff8de');
    borderGrad.addColorStop(0.28, '#e8bf5c');
    borderGrad.addColorStop(0.54, '#f6f2e8');
    borderGrad.addColorStop(0.78, '#dfb34a');
    borderGrad.addColorStop(1, '#fff6d4');
  } else if (isGoldTier) {
    borderGrad.addColorStop(0, '#fff4c8');
    borderGrad.addColorStop(0.45, '#dfa83e');
    borderGrad.addColorStop(0.75, '#9d6c1c');
    borderGrad.addColorStop(1, '#ffebb0');
  } else {
    borderGrad.addColorStop(0, '#eef2f9');
    borderGrad.addColorStop(0.5, '#9aa6bc');
    borderGrad.addColorStop(1, '#e2e8f4');
  }

  const outerInset = 24;
  const outerRad = 36;
  const innerInset = 34;
  const innerRad = 26;

  fillOuterCardMargin(ctx, w, h, outerInset, outerRad, '#070910');
  drawRecessedInnerBevel(ctx, w, h, outerInset, outerRad);

  // Top Nameplate Bar
  const barX = 38;
  const barY = 40;
  const barW = w - 76;
  const barH = 90;

  ctx.save();
  roundRectPath(ctx, outerInset, outerInset, w - outerInset * 2, h - outerInset * 2, outerRad);
  ctx.clip();

  const topFade = ctx.createLinearGradient(0, outerInset, 0, barY + barH + 56);
  topFade.addColorStop(0, 'rgba(7, 9, 16, 0.94)');
  topFade.addColorStop(0.58, 'rgba(7, 9, 16, 0.52)');
  topFade.addColorStop(1, 'rgba(7, 9, 16, 0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(outerInset, outerInset, w - outerInset * 2, barY + barH + 56 - outerInset);

  roundRectPath(ctx, barX, barY, barW, barH, 16);
  const nameBg = ctx.createLinearGradient(barX, barY, barX + barW, barY + barH);
  nameBg.addColorStop(0, 'rgba(7, 9, 16, 0.90)');
  nameBg.addColorStop(0.65, 'rgba(11, 14, 24, 0.80)');
  nameBg.addColorStop(1, 'rgba(7, 9, 16, 0.92)');
  ctx.fillStyle = nameBg;
  ctx.fill();
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = isGoldTier ? '#fff6d8' : '#f4f8ff';
  ctx.font = '800 44px "Songti SC", "STSong", "PingFang SC", Georgia, serif';
  ctx.fillText(card.name, barX + 26, barY + 36);

  ctx.shadowBlur = 0;
  ctx.fillStyle = isGoldTier ? 'rgba(244, 212, 134, 0.84)' : 'rgba(198, 210, 232, 0.80)';
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(card.enName || '', barX + 28, barY + 70);

  const orbX = barX + barW - 46;
  const orbY = barY + barH * 0.5;
  const orbR = 30;
  const orbG = ctx.createRadialGradient(orbX - 9, orbY - 9, 4, orbX, orbY, orbR);
  orbG.addColorStop(0, '#ffffff');
  orbG.addColorStop(0.35, s.attrCol);
  orbG.addColorStop(0.85, s.attrCol2);
  orbG.addColorStop(1, '#101426');
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fillStyle = orbG;
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0c0a10';
  ctx.font = '900 28px "PingFang SC", "Songti SC", sans-serif';
  ctx.fillText(s.attrZh, orbX, orbY + 2);
  ctx.restore();

  // Level Stars
  const starCount = Math.max(1, Math.min(12, s.level || 8));
  const starStep = 40;
  const startX = barX + barW - 22;
  const starY = barY + barH + 26;
  ctx.save();
  for (let i = 0; i < starCount; i++) {
    const sx = startX - i * starStep;
    const sg = ctx.createRadialGradient(sx - 3, starY - 3, 2, sx, starY, 16);
    sg.addColorStop(0, '#ff9858');
    sg.addColorStop(0.65, '#c62820');
    sg.addColorStop(1, '#4c0a0a');
    ctx.beginPath();
    ctx.arc(sx, starY, 15.5, 0, Math.PI * 2);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 148, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    drawFiveStar(ctx, sx, starY, 12.2, 5.2, '#fff09c');
  }
  ctx.restore();

  // Solid-Backed Lower Lore & ATK/DEF Plaque
  const boxX = 38;
  const boxH = 294;
  const boxY = h - boxH - 40;
  const boxW = w - 76;

  ctx.save();
  roundRectPath(ctx, outerInset, outerInset, w - outerInset * 2, h - outerInset * 2, outerRad);
  ctx.clip();

  const scrim = ctx.createLinearGradient(0, boxY - 84, 0, boxY + 20);
  scrim.addColorStop(0, 'rgba(7, 9, 16, 0)');
  scrim.addColorStop(0.55, 'rgba(7, 9, 16, 0.78)');
  scrim.addColorStop(1, '#070910');
  ctx.fillStyle = scrim;
  ctx.fillRect(outerInset, boxY - 84, w - outerInset * 2, 108);

  ctx.fillStyle = '#070910';
  ctx.fillRect(outerInset, boxY + 14, w - outerInset * 2, h - outerInset - (boxY + 14));

  roundRectPath(ctx, boxX, boxY, boxW, boxH, 16);
  const boxBg = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);
  boxBg.addColorStop(0, 'rgba(11, 14, 24, 0.94)');
  boxBg.addColorStop(1, 'rgba(7, 9, 16, 0.98)');
  ctx.fillStyle = boxBg;
  ctx.fill();
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = isGoldTier ? 'rgba(255, 232, 168, 0.52)' : 'rgba(200, 214, 236, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(boxX + 18, boxY + 18); ctx.lineTo(boxX + 42, boxY + 18);
  ctx.moveTo(boxX + boxW - 42, boxY + 18); ctx.lineTo(boxX + boxW - 18, boxY + 18);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = isGoldTier ? '#f6d27a' : '#c0cde4';
  ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(s.typeLine, boxX + 28, boxY + 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "PingFang SC", "Songti SC", sans-serif';
  ctx.fillText(`✦ ${s.moveName}`, boxX + 28, boxY + 90);

  ctx.fillStyle = 'rgba(228, 235, 250, 0.88)';
  ctx.font = '500 23px "PingFang SC", "Noto Sans SC", sans-serif';
  wrapText(ctx, s.lore, boxW - 56).slice(0, 2).forEach((ln, i) => {
    ctx.fillText(ln, boxX + 28, boxY + 132 + i * 34);
  });

  const divY = boxY + boxH - 68;
  ctx.strokeStyle = isGoldTier ? 'rgba(246, 210, 122, 0.45)' : 'rgba(180, 198, 224, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(boxX + 26, divY);
  ctx.lineTo(boxX + boxW - 26, divY);
  ctx.stroke();

  const serialSuffix = serial ? `  ·  No.${String(serial).padStart(3, '0')}/099` : '';
  ctx.fillStyle = serial ? '#ffe694' : 'rgba(210, 220, 238, 0.74)';
  ctx.font = '700 19px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${s.setCode} · ${rarityId}${serialSuffix}`, boxX + 28, divY + 42);

  ctx.textAlign = 'right';
  ctx.fillStyle = isGoldTier ? '#fff2c2' : '#eef4ff';
  ctx.font = '900 30px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`ATK / ${s.atk}   DEF / ${s.def}`, boxX + boxW - 28, divY + 44);
  ctx.restore();

  // Continuous Metallic Outer Bezel + Inner Hairline Frame drawn LAST
  ctx.save();
  roundRectPath(ctx, outerInset, outerInset, w - outerInset * 2, h - outerInset * 2, outerRad);
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 4.6;
  ctx.stroke();

  roundRectPath(ctx, innerInset, innerInset, w - innerInset * 2, h - innerInset * 2, innerRad);
  ctx.strokeStyle = isGoldTier ? 'rgba(255, 232, 164, 0.44)' : 'rgba(212, 224, 244, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/* ==================== TEMPLATE 2: CYBER VOXEL FULL-ART ==================== */
function renderCyberVoxelLayout(ctx, w, h, card, s, rarityId, serial = null) {
  const outerInset = 24;
  const outerRad = 36;
  const rimGrad = ctx.createLinearGradient(0, 0, w, h);
  rimGrad.addColorStop(0, '#a8efff');
  rimGrad.addColorStop(0.35, '#8c6eff');
  rimGrad.addColorStop(0.68, '#d4e8ff');
  rimGrad.addColorStop(1, '#7cf2ff');

  fillOuterCardMargin(ctx, w, h, outerInset, outerRad, '#070910');
  drawRecessedInnerBevel(ctx, w, h, outerInset, outerRad);

  ctx.save();
  roundRectPath(ctx, outerInset, outerInset, w - outerInset * 2, h - outerInset * 2, outerRad);
  ctx.clip();

  const topScrim = ctx.createLinearGradient(0, outerInset, 0, 185);
  topScrim.addColorStop(0, 'rgba(6, 8, 18, 0.90)');
  topScrim.addColorStop(0.62, 'rgba(6, 8, 18, 0.40)');
  topScrim.addColorStop(1, 'rgba(6, 8, 18, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(outerInset, outerInset, w - outerInset * 2, 165);

  // Top Stage Pill + Card Name + ATK Power
  roundRectPath(ctx, 48, 52, 108, 34, 99);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#eef6ff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 17px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(s.stage, 102, 70);

  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px "PingFang SC", -apple-system, sans-serif';
  ctx.fillText(card.name, 170, 71);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#a8efff';
  ctx.font = '900 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`ATK ${s.atk}`, w - 52, 71);
  ctx.shadowBlur = 0;

  // Lower Sealed Floating Signature Block
  const zoneY = h - 340;
  const botScrim = ctx.createLinearGradient(0, zoneY - 80, 0, h - outerInset);
  botScrim.addColorStop(0, 'rgba(6, 8, 18, 0)');
  botScrim.addColorStop(0.32, 'rgba(6, 8, 18, 0.72)');
  botScrim.addColorStop(0.75, 'rgba(5, 7, 16, 0.94)');
  botScrim.addColorStop(1, '#060812');
  ctx.fillStyle = botScrim;
  ctx.fillRect(outerInset, zoneY - 80, w - outerInset * 2, h - outerInset - (zoneY - 80));

  const padX = 52;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8ce8ff';
  ctx.font = '800 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${card.enName} · VOXEL 3D`, padX, zoneY + 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "PingFang SC", -apple-system, sans-serif';
  ctx.fillText(`✦ ${s.moveName}`, padX, zoneY + 96);

  ctx.fillStyle = 'rgba(228, 236, 252, 0.88)';
  ctx.font = '500 23px "PingFang SC", "Noto Sans SC", sans-serif';
  wrapText(ctx, s.lore, w - padX * 2).slice(0, 2).forEach((ln, i) => {
    ctx.fillText(ln, padX, zoneY + 144 + i * 34);
  });

  const footY = h - 58;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(padX, footY - 28);
  ctx.lineTo(w - padX, footY - 28);
  ctx.stroke();

  const serialSuffix = serial ? `  ·  No.${String(serial).padStart(3, '0')}/099` : '';
  ctx.fillStyle = serial ? '#ffe694' : 'rgba(210, 224, 248, 0.78)';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${s.setCode} · ${rarityId}${serialSuffix}`, padX, footY);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(182, 200, 230, 0.68)';
  ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`DEF ${s.def} · 3D G-BUFFER`, w - padX, footY);
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, outerInset, outerInset, w - outerInset * 2, h - outerInset * 2, outerRad);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 4.6;
  ctx.stroke();
  ctx.restore();
}
