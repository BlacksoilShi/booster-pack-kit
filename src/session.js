/**
 * Lightweight 5-Card Booster Pack Session Roller (Pure Opening Flow — Zero Gacha Vault/Binder Bloat)
 */

import { BASE_CARDS, CARD_MAP, PACK_PRESETS, RARITIES } from '../data/packPresets.js';

function rollRarity(table) {
  let x = Math.random();
  for (const [id, prob] of table) {
    x -= prob;
    if (x <= 0) return id;
  }
  return table[table.length - 1][0];
}

/**
 * Roll a fresh 5-card booster session using the 5 Yu-Gi-Oh! base cards,
 * sorted ascending by rarity so Card #5 is always the climax hit!
 */
export function createPackSession(presetId = 'duel') {
  const preset = PACK_PRESETS[presetId] || PACK_PRESETS.duel;
  const shuffled = [...BASE_CARDS].sort(() => Math.random() - 0.5);
  const isGodPack = Math.random() < 0.06;

  const pulls = shuffled.map((card, slotIdx) => {
    let rarityId;
    if (isGodPack) {
      rarityId = slotIdx === 4 ? 'SP' : (Math.random() < 0.5 ? 'UR' : 'SSR');
    } else if (slotIdx === 4) {
      // Finale slot #5: high excitement guarantee (SSR / UR / SP)
      rarityId = rollRarity([
        ['SP', 0.28],
        ['UR', 0.34],
        ['SSR', 0.38],
      ]);
    } else {
      rarityId = rollRarity([
        ['SP', 0.04],
        ['UR', 0.10],
        ['SSR', 0.22],
        ['SR', 0.30],
        ['R', 0.34],
      ]);
    }

    const rarity = RARITIES[rarityId];
    const foilCraft =
      rarityId === 'SP' && presetId === 'duel'
        ? 'qcsr'
        : rarity.foils[Math.floor(Math.random() * rarity.foils.length)];
    const serial = rarityId === 'SP' ? 1 + Math.floor(Math.random() * 99) : null;

    return {
      slotIndex: slotIdx,
      cardId: card.id,
      card,
      rarityId,
      rarity,
      foilCraft,
      serial,
    };
  });

  pulls.sort((a, b) => a.rarity.rank - b.rarity.rank);
  const maxRank = pulls[pulls.length - 1].rarity.rank;
  const maxRarity = pulls[pulls.length - 1].rarityId;

  return {
    presetId: preset.id,
    preset,
    pulls,
    isGodPack,
    maxRank,
    maxRarity,
  };
}

/**
 * Deterministic escalating 5-card Showcase Session (R -> SR -> SSR -> UR -> SP)
 * used by the One-Click Demo Director (`D` key) so every pack archetype & finale
 * transition can be previewed and compared consistently.
 */
export function createShowcaseSession(presetId = 'duel') {
  const preset = PACK_PRESETS[presetId] || PACK_PRESETS.duel;
  const order = ['ygo_red_eyes', 'ygo_dark_magician_girl', 'ygo_dark_magician', 'ygo_slifer', 'ygo_blue_eyes'];
  const rarities = ['R', 'SR', 'SSR', 'UR', 'SP'];
  const foils = presetId === 'voxel'
    ? ['pbr', 'prism', 'gold', 'glitter', 'qcsr']
    : ['pbr', 'star', 'gold', 'gold_split', 'qcsr'];

  const pulls = order.map((id, i) => {
    const card = CARD_MAP[id] || BASE_CARDS[i];
    const rarityId = rarities[i];
    return {
      slotIndex: i,
      cardId: card.id,
      card,
      rarityId,
      rarity: RARITIES[rarityId],
      foilCraft: foils[i],
      serial: rarityId === 'SP' ? 1 : null,
    };
  });

  return {
    presetId: preset.id,
    preset,
    pulls,
    isGodPack: false,
    maxRank: 5,
    maxRarity: 'SP',
  };
}
