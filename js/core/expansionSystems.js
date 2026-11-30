/**
 * Expansion Systems Module:
 * - 8 Named Lake Bosses ("Thủy Quái Huyền Thoại theo từng hồ") + summoning logic
 * - Sunken Treasure Chests & Message Bottles ("Rương Kho Báu & Chai Thư Đáy Hồ") + 5 Relic Shards -> Ancient Rod
 * - Synchronized World Events ("Sự kiện Đàn Cá Di Cư & Giờ Vàng") + glowing surface hotspot
 * - Campfire Cooking & Bait Crafting ("Bếp lửa bờ hồ & Chế tạo mồi")
 * - 12 Long-term Achievements ("Bảng Thành Tựu") & 6 Glowing Rod Skins ("Skin cần phát sáng")
 */

import { RARITY, RARITY_META } from '../config/constants.js?v=21';
import { FISH_DATA } from '../config/fishData.js?v=21';
import { ITEMS_BY_ID } from '../config/gear.js?v=21';
import { ZONES, ZONES_BY_ID } from '../config/zones.js?v=21';

export const RELIC_SHARDS_NEEDED = 5;

// ============================================================================
// 1. 8 NAMED LAKE BOSSES (1 Legendary Named Thủy Quái per lake!)
// ============================================================================
export const LAKE_BOSSES = Object.freeze([
  {
    id: 'boss_calm_lake',
    zoneId: 'calm_lake',
    name: 'Cụ Chép Rồng Hồ Tĩnh',
    englishName: 'Elder Dragon Carp',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'carp',
    colors: { primary: '#f59e0b', secondary: '#b45309', belly: '#fef3c7', fin: '#fbbf24', accent: '#fde047', pattern: 'biolum' },
    sizeRange: [135, 195],
    weightRange: [28, 62],
    baseValue: 680,
    baseXp: 460,
    zones: ['calm_lake'],
    depthRange: [0.55, 1.0],
    activeTimes: ['dawn', 'night'],
    preferredWeathers: ['clear', 'cloudy', 'rain'],
    preferredBaits: ['bait_fermented', 'bait_boss_lure', 'bait_golden', 'bait_dough'],
    summonHint: 'Hồ Tĩnh · Bình minh hoặc Ban đêm · Câu tầng sâu bằng Mồi Ủ / Mồi Vua / Mồi Hoàng Kim',
    description: 'Cụ chép cổ thụ trăm năm vảy ánh kim rực rỡ, tương truyền hóa rồng mỗi độ sương sớm.',
    fightProfile: { strength: 1.55, stamina: 105, agility: 1.12, surgeFreq: 0.56, surgePower: 1.5, surgeDuration: 1.25, hookWindow: 1.25, runStyle: 'deep_pull' },
  },
  {
    id: 'boss_stocked_pond',
    zoneId: 'stocked_pond',
    name: 'Hoàng Kim Trắm Đen Sen Vàng',
    englishName: 'Golden Emperor Black Carp',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'carp',
    colors: { primary: '#1f2937', secondary: '#111827', belly: '#fde68a', fin: '#f59e0b', accent: '#fcd34d', pattern: 'scales' },
    sizeRange: [140, 205],
    weightRange: [34, 72],
    baseValue: 760,
    baseXp: 510,
    zones: ['stocked_pond'],
    depthRange: [0.5, 1.0],
    activeTimes: ['dusk', 'night'],
    preferredWeathers: ['overcast', 'rain', 'clear'],
    preferredBaits: ['bait_fermented', 'bait_boss_lure', 'bait_golden', 'bait_worm'],
    summonHint: 'Hồ Sen Vàng · Hoàng hôn hoặc Ban đêm · Mồi Ủ / Mồi Vua / Mồi Hoàng Kim',
    description: '“Vua hồ” khổng lồ từng làm gãy vô số cần câu dịch vụ tại Sen Vàng.',
    fightProfile: { strength: 1.62, stamina: 112, agility: 1.08, surgeFreq: 0.54, surgePower: 1.58, surgeDuration: 1.3, hookWindow: 1.22, runStyle: 'deep_pull' },
  },
  {
    id: 'boss_river_bend',
    zoneId: 'river_bend',
    name: 'Thủy Thần Cá Lăng Đuôi Đỏ',
    englishName: 'Crimson-Tail River Deity',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'slender',
    colors: { primary: '#334155', secondary: '#1e293b', belly: '#e2e8f0', fin: '#ef4444', accent: '#f97316', pattern: 'mottled' },
    sizeRange: [155, 225],
    weightRange: [38, 84],
    baseValue: 840,
    baseXp: 560,
    zones: ['river_bend'],
    depthRange: [0.45, 1.0],
    activeTimes: ['dusk', 'night'],
    preferredWeathers: ['cloudy', 'overcast', 'rain'],
    preferredBaits: ['bait_live_fish', 'bait_boss_lure', 'bait_minnow', 'bait_squid'],
    summonHint: 'Khúc Sông · Hoàng hôn/Đêm · Nhiều mây hoặc Mưa · Cá Mồi Sống / Mồi Vua',
    description: 'Bá chủ tầng đáy khúc sông xiết với chiếc đuôi đỏ rực như ngọn đuốc.',
    fightProfile: { strength: 1.72, stamina: 118, agility: 1.2, surgeFreq: 0.6, surgePower: 1.65, surgeDuration: 1.32, hookWindow: 1.2, runStyle: 'sweeping' },
  },
  {
    id: 'boss_mountain_stream',
    zoneId: 'mountain_stream',
    name: 'Bạch Long Cá Hồi Cổ Đại',
    englishName: 'Albino Ancient Trout',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'slender',
    colors: { primary: '#f8fafc', secondary: '#cbd5e1', belly: '#ffffff', fin: '#38bdf8', accent: '#7dd3fc', pattern: 'biolum' },
    sizeRange: [110, 165],
    weightRange: [18, 42],
    baseValue: 880,
    baseXp: 590,
    zones: ['mountain_stream'],
    depthRange: [0.3, 0.95],
    activeTimes: ['dawn', 'day'],
    preferredWeathers: ['clear', 'cloudy', 'rain'],
    preferredBaits: ['bait_boss_lure', 'lure_spinner', 'lure_glow', 'bait_live_fish'],
    summonHint: 'Suối Đầu Nguồn · Bình minh hoặc Ban ngày · Mồi Vua / Mồi Giả / Cá Mồi Sống',
    description: 'Con cá hồi bạch tạng lấp lánh như tuyết tan, nhảy vọt ngược thác nước dữ.',
    fightProfile: { strength: 1.58, stamina: 108, agility: 1.48, surgeFreq: 0.68, surgePower: 1.55, surgeDuration: 1.15, hookWindow: 1.18, runStyle: 'zigzag' },
  },
  {
    id: 'boss_coastal_pier',
    zoneId: 'coastal_pier',
    name: 'Hải Vương Cá Mú Khổng Lồ',
    englishName: 'Colossal Reef Grouper',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'perch',
    colors: { primary: '#0f766e', secondary: '#134e4a', belly: '#ccfbf1', fin: '#f59e0b', accent: '#5eead4', pattern: 'mottled' },
    sizeRange: [180, 260],
    weightRange: [65, 145],
    baseValue: 1050,
    baseXp: 680,
    zones: ['coastal_pier'],
    depthRange: [0.55, 1.0],
    activeTimes: ['dusk', 'night', 'dawn'],
    preferredWeathers: ['overcast', 'rain', 'cloudy'],
    preferredBaits: ['bait_live_fish', 'bait_squid', 'bait_boss_lure', 'bait_golden'],
    summonHint: 'Cầu Cảng · Bình minh/Hoàng hôn/Đêm · Mực / Cá Mồi Sống / Mồi Vua',
    description: 'Thủy quái rạn đá gần chân hải đăng, mỗi cú giật có thể kéo cả cầu gỗ rung chuyển.',
    fightProfile: { strength: 1.88, stamina: 130, agility: 1.15, surgeFreq: 0.58, surgePower: 1.78, surgeDuration: 1.38, hookWindow: 1.18, runStyle: 'deep_pull' },
  },
  {
    id: 'boss_mangrove_swamp',
    zoneId: 'mangrove_swamp',
    name: 'Chúa Tể Cá Sấu Hỏa Tiễn',
    englishName: 'Apex Alligator Gar',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'slender',
    colors: { primary: '#3f6212', secondary: '#1a2e05', belly: '#ecfccb', fin: '#a3e635', accent: '#facc15', pattern: 'mottled' },
    sizeRange: [210, 295],
    weightRange: [58, 128],
    baseValue: 1120,
    baseXp: 720,
    zones: ['mangrove_swamp'],
    depthRange: [0.35, 0.95],
    activeTimes: ['dusk', 'night'],
    preferredWeathers: ['cloudy', 'overcast', 'rain'],
    preferredBaits: ['bait_live_fish', 'bait_boss_lure', 'bait_minnow', 'bait_squid'],
    summonHint: 'Đầm Ngập Mặn · Hoàng hôn hoặc Ban đêm · Cá Mồi Sống / Mồi Vua',
    description: 'Hóa thạch sống bọc giáp thép ẩn dưới rễ đước cổ thụ, hàm răng sắc như lưỡi kiếm.',
    fightProfile: { strength: 1.92, stamina: 132, agility: 1.3, surgeFreq: 0.65, surgePower: 1.85, surgeDuration: 1.32, hookWindow: 1.16, runStyle: 'zigzag' },
  },
  {
    id: 'boss_deep_ocean',
    zoneId: 'deep_ocean',
    name: 'Lôi Long Cá Kiếm Đại Dương',
    englishName: 'Thunderbolt Emperor Marlin',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'billfish',
    colors: { primary: '#1d4ed8', secondary: '#0f172a', belly: '#dbeafe', fin: '#38bdf8', accent: '#fde047', pattern: 'biolum' },
    sizeRange: [310, 440],
    weightRange: [150, 340],
    baseValue: 1480,
    baseXp: 920,
    zones: ['deep_ocean'],
    depthRange: [0.55, 1.0],
    activeTimes: ['dawn', 'day', 'dusk', 'night'],
    preferredWeathers: ['rain', 'overcast', 'cloudy'],
    preferredBaits: ['bait_boss_lure', 'bait_golden', 'bait_live_fish', 'bait_squid'],
    summonHint: 'Đại Dương Sâu · Mưa hoặc Nhiều mây · Mồi Vua / Mồi Hoàng Kim / Cá Mồi Sống',
    description: 'Cơn lốc xanh dương rẽ sóng giữa bão giông, phóng vọt lên không trung như tia sét.',
    fightProfile: { strength: 2.15, stamina: 148, agility: 1.52, surgeFreq: 0.72, surgePower: 2.05, surgeDuration: 1.4, hookWindow: 1.15, runStyle: 'sweeping' },
  },
  {
    id: 'boss_frozen_lake',
    zoneId: 'frozen_lake',
    name: 'Bạch Kình Băng Cổ Đại',
    englishName: 'Glacial Leviathan',
    rarity: RARITY.LEGENDARY,
    isBoss: true,
    silhouette: 'sturgeon',
    colors: { primary: '#67e8f9', secondary: '#0e7490', belly: '#ecfeff', fin: '#a78bfa', accent: '#f0abfc', pattern: 'biolum' },
    sizeRange: [290, 420],
    weightRange: [140, 320],
    baseValue: 1650,
    baseXp: 1050,
    zones: ['frozen_lake'],
    depthRange: [0.6, 1.0],
    activeTimes: ['night', 'dawn'],
    preferredWeathers: ['clear', 'cloudy', 'overcast', 'rain'],
    preferredBaits: ['bait_boss_lure', 'bait_golden', 'bait_squid', 'bait_live_fish'],
    summonHint: 'Hồ Băng Phương Bắc · Ban đêm hoặc Bình minh · Tầng sâu · Mồi Vua / Mồi Hoàng Kim',
    description: 'Sinh vật băng giá huyền bí phát sáng dưới dải cực quang phương Bắc.',
    fightProfile: { strength: 2.22, stamina: 155, agility: 1.28, surgeFreq: 0.66, surgePower: 2.1, surgeDuration: 1.42, hookWindow: 1.15, runStyle: 'deep_pull' },
  },
]);

export const BOSS_BY_ID = Object.fromEntries(LAKE_BOSSES.map((b) => [b.id, b]));
export const BOSS_BY_ZONE = Object.fromEntries(LAKE_BOSSES.map((b) => [b.zoneId, b]));

/**
 * Evaluates whether the current cast summons the zone's Named Legendary Boss!
 */
export function checkBossSummon({ zoneId, depthNorm = 0.5, timePeriod = 'day', weatherId = 'clear', baitId = 'bait_bread', inHotspot = false, hasEvent = false }) {
  const boss = BOSS_BY_ZONE[zoneId];
  if (!boss) return null;

  const timeOk = boss.activeTimes.includes(timePeriod);
  const weatherOk = boss.preferredWeathers.includes(weatherId);
  const baitOk = boss.preferredBaits.includes(baitId);
  const isBossLure = baitId === 'bait_boss_lure';
  const depthOk = depthNorm >= boss.depthRange[0] - 0.1;

  if (!depthOk) return null;
  if (!isBossLure && !(timeOk && baitOk)) return null;

  let chance = isBossLure ? 0.24 : 0.09;
  if (timeOk) chance += 0.06;
  if (weatherOk) chance += 0.05;
  if (inHotspot) chance += 0.12;
  else if (hasEvent) chance += 0.04;

  if (Math.random() < Math.min(0.48, chance)) {
    const u = 0.35 + Math.random() * 0.64;
    const sizeCm = Math.round((boss.sizeRange[0] + (boss.sizeRange[1] - boss.sizeRange[0]) * u) * 10) / 10;
    const weightKg = Math.round((boss.weightRange[0] + (boss.weightRange[1] - boss.weightRange[0]) * Math.pow(u, 1.25)) * 100) / 100;
    return {
      fish: boss,
      sizeCm,
      weightKg,
      sizePercentile: u,
      isTrophy: true,
      isBoss: true,
      valueCoins: Math.round(boss.baseValue * (0.95 + u * 0.4)),
      valueXp: Math.round(boss.baseXp * (0.95 + u * 0.35)),
      streakProtected: false,
    };
  }
  return null;
}

// ============================================================================
// 2. SUNKEN TREASURE CHESTS & MESSAGE BOTTLES ("Rương Kho Báu & Chai Thư")
// ============================================================================
export const TREASURE_ENTITIES = Object.freeze({
  treasure_chest: {
    id: 'treasure_chest',
    name: 'Rương Kho Báu Đáy Hồ',
    englishName: 'Sunken Treasure Chest',
    rarity: RARITY.EPIC,
    isTreasure: true,
    isJunk: false,
    silhouette: 'chest',
    colors: { primary: '#b45309', secondary: '#78350f', belly: '#fde047', fin: '#f59e0b', accent: '#fef08a', pattern: 'biolum' },
    sizeRange: [42, 62],
    weightRange: [6.5, 14.0],
    baseValue: 260,
    baseXp: 110,
    zones: ZONES.map((z) => z.id),
    depthRange: [0.5, 1.0],
    activeTimes: ['dawn', 'day', 'dusk', 'night'],
    description: 'Chiếc rương gỗ cổ đóng đinh đồng phủ rêu, ẩn chứa vàng bạc, mồi quý và mảnh cổ vật!',
    fightProfile: { strength: 0.78, stamina: 48, agility: 0.25, surgeFreq: 0.08, surgePower: 0.4, surgeDuration: 0.4, hookWindow: 1.8, runStyle: 'deadweight' },
  },
  message_bottle: {
    id: 'message_bottle',
    name: 'Chai Thư Cổ Đáy Hồ',
    englishName: 'Ancient Message Bottle',
    rarity: RARITY.RARE,
    isTreasure: true,
    isJunk: false,
    silhouette: 'treasure_bottle',
    colors: { primary: '#38bdf8', secondary: '#0284c7', belly: '#fef9c3', fin: '#fde047', accent: '#e0f2fe', pattern: 'biolum' },
    sizeRange: [24, 34],
    weightRange: [0.8, 1.8],
    baseValue: 130,
    baseXp: 75,
    zones: ZONES.map((z) => z.id),
    depthRange: [0.2, 1.0],
    activeTimes: ['dawn', 'day', 'dusk', 'night'],
    description: 'Chai thủy tinh niêm sáp chứa bản đồ kho báu, vé giờ câu miễn phí và mảnh cổ vật hiếm!',
    fightProfile: { strength: 0.42, stamina: 28, agility: 0.2, surgeFreq: 0.0, surgePower: 0.0, surgeDuration: 0.2, hookWindow: 1.9, runStyle: 'deadweight' },
  },
});

export function rollTreasureCatch({ depthNorm = 0.5, rigMode = 'mid', treasureMult = 1.0, luckBoost = 0 }) {
  let chance = 0.045 * treasureMult;
  if (depthNorm >= 0.62) chance += 0.032;
  if (rigMode === 'bottom') chance += 0.035;
  chance += Math.min(0.03, luckBoost * 0.12);
  if (Math.random() >= Math.min(0.22, chance)) return null;

  const isChest = depthNorm >= 0.45 && Math.random() < 0.58;
  const entity = isChest ? TREASURE_ENTITIES.treasure_chest : TREASURE_ENTITIES.message_bottle;
  const u = 0.3 + Math.random() * 0.65;
  const sizeCm = Math.round((entity.sizeRange[0] + (entity.sizeRange[1] - entity.sizeRange[0]) * u) * 10) / 10;
  const weightKg = Math.round((entity.weightRange[0] + (entity.weightRange[1] - entity.weightRange[0]) * u) * 100) / 100;
  return {
    fish: entity,
    sizeCm,
    weightKg,
    sizePercentile: u,
    isTrophy: isChest,
    isTreasure: true,
    valueCoins: entity.baseValue,
    valueXp: entity.baseXp,
    streakProtected: false,
  };
}

/** Opens a landed Treasure Chest / Message Bottle and applies rewards directly to save! */
export function openTreasureReward(save, treasureId = 'treasure_chest') {
  const isChest = treasureId === 'treasure_chest';
  const coins = isChest ? 180 + Math.floor(Math.random() * 280) : 95 + Math.floor(Math.random() * 125);
  save.coins += coins;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + coins;
  save.stats.treasuresFound = (save.stats.treasuresFound || 0) + 1;

  const rewards = [`🪙 +${coins} xu`];

  // Rare bait bonus
  const baitPool = isChest ? ['bait_golden', 'bait_boss_lure', 'bait_squid'] : ['bait_shrimp', 'bait_minnow', 'bait_golden'];
  const baitId = baitPool[Math.floor(Math.random() * baitPool.length)];
  const qty = baitId === 'bait_boss_lure' ? 1 : isChest ? 2 : 3;
  save.baitStock[baitId] = (save.baitStock[baitId] || 0) + qty;
  rewards.push(`${ITEMS_BY_ID[baitId]?.icon || '🪱'} +${qty} ${ITEMS_BY_ID[baitId]?.name || baitId}`);

  // Complimentary 1h paid zone ticket (60% chance on bottles, 45% on chests)
  if (Math.random() < (isChest ? 0.45 : 0.6)) {
    const paidZones = ZONES.filter((z) => z.hourlyFee > 0);
    const z = paidZones[Math.floor(Math.random() * paidZones.length)];
    if (z) {
      save.tickets[z.id] = (save.tickets[z.id] || 0) + 1;
      rewards.push(`🎟 +1 giờ vé ${z.name}`);
    }
  }

  // Relic Shard toward Ancient Relic Rod (5/5 unlocks exclusive rod_ancient_relic!)
  let unlockedRelicRod = false;
  if (!save.owned.rod.includes('rod_ancient_relic')) {
    save.relicShards = Math.min(RELIC_SHARDS_NEEDED, (save.relicShards || 0) + 1);
    rewards.push(`🧩 +1 Mảnh Cổ Vật (${save.relicShards}/${RELIC_SHARDS_NEEDED})`);
    if (save.relicShards >= RELIC_SHARDS_NEEDED) {
      save.owned.rod.push('rod_ancient_relic');
      unlockedRelicRod = true;
      rewards.push('✨ MỞ KHÓA CẦN THỦY THẦN CỔ ĐẠI!');
    }
  }

  return { coins, rewards, unlockedRelicRod };
}

// ============================================================================
// 3. SYNCHRONIZED WORLD EVENTS ("Sự kiện Đàn Cá Di Cư & Giờ Vàng")
// ============================================================================
export const WORLD_EVENTS = Object.freeze([
  { id: 'ev_calm_carp',   zoneId: 'calm_lake',       icon: '🔥', title: 'Đàn Cá Chép Khổng Lồ tụ đàn',  desc: 'Hồ Tĩnh: +60% tốc độ cắn & ×1.8 cá hiếm tại vòng sáng vàng!',       biteMult: 1.6,  rarityMult: 1.8,  coinMult: 1.2,  treasureMult: 1.4 },
  { id: 'ev_sen_golden',  zoneId: 'stocked_pond',    icon: '✨', title: 'Giờ Vàng Sen Vàng',            desc: 'Hồ Sen Vàng: +50% giá trị xu & +55% tốc độ cắn!',                    biteMult: 1.55, rarityMult: 1.5,  coinMult: 1.5,  treasureMult: 1.3 },
  { id: 'ev_river_run',   zoneId: 'river_bend',      icon: '🌊', title: 'Mùa Cá Ngược Dòng',            desc: 'Khúc Sông: +70% cá săn mồi cỡ lớn & tăng cơ hội gặp Thủy Quái!',    biteMult: 1.45, rarityMult: 1.85, coinMult: 1.25, treasureMult: 1.5 },
  { id: 'ev_stream_rush', zoneId: 'mountain_stream', icon: '💧', title: 'Đàn Cá Hồi Vượt Thác',         desc: 'Suối Đầu Nguồn: +60% tốc độ cắn & ×1.7 cá quý hiếm!',               biteMult: 1.6,  rarityMult: 1.7,  coinMult: 1.3,  treasureMult: 1.3 },
  { id: 'ev_pier_tide',   zoneId: 'coastal_pier',    icon: '⚓', title: 'Đàn Cá Biển Tấp Cầu Cảng',     desc: 'Cầu Cảng: ×1.8 cá hiếm & ×2 tỷ lệ kéo trúng Rương Kho Báu!',        biteMult: 1.45, rarityMult: 1.8,  coinMult: 1.25, treasureMult: 2.0 },
  { id: 'ev_swamp_mist',  zoneId: 'mangrove_swamp',  icon: '🌿', title: 'Thủy Triều Đầm Mặn',           desc: 'Đầm Ngập Mặn: ×1.85 cá săn mồi & kho báu đáy đầm!',                  biteMult: 1.5,  rarityMult: 1.85, coinMult: 1.3,  treasureMult: 1.8 },
  { id: 'ev_ocean_storm', zoneId: 'deep_ocean',      icon: '⚡', title: 'Bão Từ Đại Dương',             desc: 'Đại Dương Sâu: ×2.0 tỷ lệ Sử thi & Huyền thoại!',                    biteMult: 1.4,  rarityMult: 2.0,  coinMult: 1.35, treasureMult: 1.7 },
  { id: 'ev_ice_aurora',  zoneId: 'frozen_lake',     icon: '🌌', title: 'Cực Quang Hồ Băng',            desc: 'Hồ Băng: ×2.1 tỷ lệ Huyền thoại & đánh thức Bạch Kình!',             biteMult: 1.45, rarityMult: 2.1,  coinMult: 1.4,  treasureMult: 1.6 },
]);

export const WORLD_EVENT_BY_ID = Object.fromEntries(WORLD_EVENTS.map((e) => [e.id, e]));

export function createWorldEvent(preferredZoneId = null, durationSec = 480) {
  const pool = preferredZoneId ? WORLD_EVENTS.filter((e) => e.zoneId === preferredZoneId) : WORLD_EVENTS;
  const tpl = pool.length ? pool[Math.floor(Math.random() * pool.length)] : WORLD_EVENTS[0];
  const now = Date.now();
  return {
    ...tpl,
    zoneName: ZONES_BY_ID[tpl.zoneId]?.name || tpl.zoneId,
    startedAt: now,
    endsAt: now + durationSec * 1000,
    hotspot: {
      wx: Number((0.26 + Math.random() * 0.48).toFixed(3)),
      wy: Number((0.22 + Math.random() * 0.38).toFixed(3)),
      radius: 0.14,
    },
  };
}

export function isInEventHotspot(ev, zoneId, wx, wy) {
  if (!ev || ev.zoneId !== zoneId || !ev.hotspot || Date.now() >= ev.endsAt) return false;
  const d = Math.hypot(wx - ev.hotspot.wx, (wy - ev.hotspot.wy) * 0.9);
  return d <= ev.hotspot.radius;
}

// ============================================================================
// 4. CAMPFIRE COOKING & BAIT MIXING RECIPES ("Bếp lửa bờ hồ & Pha chế mồi câu")
// ============================================================================
export const CRAFT_RECIPES = Object.freeze([
  {
    id: 'craft_coconut_dough',
    icon: '🥥',
    category: 'Mồi Chép/Trắm',
    name: '5 × Bột Dừa Trộn Cơm',
    outputKind: 'bait',
    outputId: 'bait_coconut_dough',
    outputBaitId: 'bait_coconut_dough',
    outputQty: 5,
    needFishCount: 0,
    maxFishKg: 999,
    needNest: false,
    ingredients: [
      { kind: 'food', id: 'food_bread', qty: 1 },
      { kind: 'food', id: 'drink_coconut', qty: 1 },
    ],
    statText: '⚡ Cắn ×1.38 · 💎 Hiếm +42% · 🌿 Cá ăn thực vật ×2.35',
    desc: 'Công thức rẻ & thơm béo cho tân thủ: trộn Bánh Mì + Nước Dừa thành bột dẻo cực nhạy Cá Chép, Trắm, Koi!',
  },
  {
    id: 'craft_fruit_sweet',
    icon: '🍓',
    category: 'Mồi Thơm Ngọt',
    name: '5 × Mồi Trái Cây Lên Men',
    outputKind: 'bait',
    outputId: 'bait_fruit_sweet',
    outputBaitId: 'bait_fruit_sweet',
    outputQty: 5,
    needFishCount: 0,
    maxFishKg: 999,
    needNest: false,
    ingredients: [
      { kind: 'food', id: 'food_fruit', qty: 1 },
      { kind: 'food', id: 'food_rice', qty: 1 },
    ],
    statText: '⚡ Cắn ×1.44 · 💎 Hiếm +50% · 🌿 Thực vật ×2.5 · 🐠 Ăn tạp ×1.85',
    desc: 'Ủ Trái Cây Tươi với Cơm Hộp tạo mùi chua ngọt tự nhiên, dụ đàn cá hồ & cá chép cỡ lớn cực tốt!',
  },
  {
    id: 'craft_spicy_worm',
    icon: '🌶️',
    category: 'Mồi Cá Đáy',
    name: '4 × Giun Ủ Mì Cay',
    outputKind: 'bait',
    outputId: 'bait_spicy_worm',
    outputBaitId: 'bait_spicy_worm',
    outputQty: 4,
    needFishCount: 0,
    maxFishKg: 999,
    needNest: false,
    ingredients: [
      { kind: 'bait', id: 'bait_worm', qty: 2 },
      { kind: 'food', id: 'food_noodle', qty: 1 },
    ],
    statText: '⚡ Cắn ×1.48 · 💎 Hiếm +56% · 🐟 Cá tầng đáy ×2.55',
    desc: 'Trộn Giun Đất với gia vị Mì Ly Nóng — mùi nồng lan xa sát đáy hồ, chuyên săn Cá Trê, Cá Lăng, Cá Tầm!',
  },
  {
    id: 'craft_garlic_shrimp',
    icon: '🧄',
    category: 'Mồi Câu Đêm',
    name: '4 × Tép Ủ Hương Đêm',
    outputKind: 'bait',
    outputId: 'bait_garlic_shrimp',
    outputBaitId: 'bait_garlic_shrimp',
    outputQty: 4,
    needFishCount: 0,
    maxFishKg: 999,
    needNest: false,
    ingredients: [
      { kind: 'bait', id: 'bait_shrimp', qty: 2 },
      { kind: 'food', id: 'drink_coffee', qty: 1 },
    ],
    statText: '⚡ Cắn ×1.56 · 💎 Hiếm +68% · 🌙 Đêm/Hoàng hôn ×1.30',
    desc: 'Ướp Tép Tươi với Cà Phê Sữa Đá — hương đậm đà đánh thức cá săn đêm ở Suối, Sông & Cầu Cảng!',
  },
  {
    id: 'craft_energy_elixir',
    icon: '⚡',
    category: 'Mồi Siêu Tốc',
    name: '3 × Mồi Tẩm Tăng Lực Siêu Tốc',
    outputKind: 'bait',
    outputId: 'bait_energy_elixir',
    outputBaitId: 'bait_energy_elixir',
    outputQty: 3,
    needFishCount: 0,
    maxFishKg: 999,
    needNest: true,
    ingredients: [
      { kind: 'food', id: 'drink_energy', qty: 1 },
      { kind: 'food', id: 'food_bar', qty: 1 },
    ],
    statText: '⚡ Cắn ×1.95 (Nhanh nhất!) · 💎 Hiếm +78% · Mọi loài ×1.5',
    desc: 'Pha Nước Tăng Lực + Thanh Năng Lượng + 1 Ổ thính → rút ngắn tối đa thời gian chờ cắn câu cho mọi loài!',
  },
  {
    id: 'craft_homemade_nest',
    icon: '🍲',
    category: 'Ổ Thính Tự Pha',
    name: '3 × Ổ Thính Tổng Hợp Tự Pha',
    outputKind: 'nest',
    outputId: 'nest_homemade_mix',
    outputBaitId: 'nest_homemade_mix',
    outputQty: 3,
    needFishCount: 1,
    maxFishKg: 5.0,
    needNest: false,
    ingredients: [
      { kind: 'food', id: 'food_rice', qty: 1 },
      { kind: 'food', id: 'food_bread', qty: 1 },
    ],
    statText: '🌊 Bán kính 19% · ⏱ 110s · ⚡ Cắn ×1.82 · 💎 Hiếm +36%',
    desc: 'Giã nhuyễn cá nhỏ (≤ 5kg) trộn Cơm Hộp + Bánh Mì thành 3 gói Ổ Thính siêu tiết kiệm thay cho thính đắt tiền!',
  },
  {
    id: 'craft_live_fish',
    icon: '🐟',
    category: 'Mồi Săn Mồi',
    name: '3 × Cá Mồi Sống',
    outputKind: 'bait',
    outputId: 'bait_live_fish',
    outputBaitId: 'bait_live_fish',
    outputQty: 3,
    needFishCount: 1,
    maxFishKg: 4.0,
    needNest: false,
    ingredients: [],
    statText: '⚡ Cắn ×1.50 · 💎 Hiếm +65% · 🦈 Săn mồi ×2.6',
    desc: 'Dùng 1 con cá nhỏ trong Rọng (≤ 4kg) móc làm mồi sống — ×2.6 sức hút cá săn mồi cỡ lớn!',
  },
  {
    id: 'craft_fermented',
    icon: '🥣',
    category: 'Mồi Ủ Tầng Đáy',
    name: '3 × Mồi Ủ Đậm Đặc',
    outputKind: 'bait',
    outputId: 'bait_fermented',
    outputBaitId: 'bait_fermented',
    outputQty: 3,
    needFishCount: 1,
    maxFishKg: 999,
    needNest: true,
    ingredients: [],
    statText: '⚡ Cắn ×1.55 · 💎 Hiếm +58% · 🐟 Đáy & 🌿 Thực vật ×2.2',
    desc: 'Ủ 1 con cá bất kỳ + 1 gói Ổ thính → mồi siêu thơm kéo cá Chép & Cá tầng đáy cực nhanh!',
  },
  {
    id: 'craft_blood_chum',
    icon: '🩸',
    category: 'Mồi Đại Dương',
    name: '4 × Mồi Máu Biển Đậm Đặc',
    outputKind: 'bait',
    outputId: 'bait_blood_chum',
    outputBaitId: 'bait_blood_chum',
    outputQty: 4,
    needFishCount: 1,
    maxFishKg: 999,
    needNest: false,
    ingredients: [{ kind: 'bait', id: 'bait_squid', qty: 2 }],
    statText: '⚡ Cắn ×1.66 · 💎 Hiếm +86% · 🦈 Cá săn mồi ×2.9',
    desc: 'Băm nhuyễn 2 Mực Cắt Khúc cùng 1 con cá tươi — kích thích điên cuồng Cá Mập, Cá Kiếm & Cá Ngừ đại dương!',
  },
  {
    id: 'craft_boss_lure',
    icon: '💎',
    category: 'Triệu Hồi Boss',
    name: '1 × Mồi Vua Thủy Quái',
    outputKind: 'bait',
    outputId: 'bait_boss_lure',
    outputBaitId: 'bait_boss_lure',
    outputQty: 1,
    needFishCount: 2,
    maxFishKg: 999,
    needNest: false,
    ingredients: [],
    statText: '⚡ Cắn ×1.75 · 💎 Hiếm +105% · 👑 Triệu hồi Boss ×3.0',
    desc: 'Tinh chế từ 2 con cá trong Rọng — mùi hương huyền thoại đánh thức 8 Thủy Quái ở 8 hồ!',
  },
]);

function _getIngredientStock(save, kind, id) {
  if (kind === 'food') return save.foodStock?.[id] || 0;
  if (kind === 'bait') return save.baitStock?.[id] || 0;
  if (kind === 'nest') return save.nestStock?.[id] || 0;
  return 0;
}

function _consumeIngredient(save, kind, id, qty) {
  const map = kind === 'food' ? save.foodStock : kind === 'bait' ? save.baitStock : save.nestStock;
  if (!map) return;
  map[id] = (map[id] || 0) - qty;
  if (map[id] <= 0) delete map[id];
}

/**
 * Inspects a recipe against player's current keepnet/food/bait/nest stocks and returns
 * per-requirement status pills + overall `canCraft` boolean and missing reason.
 */
export function checkCraftRecipe(save, rec) {
  const reqs = [];
  const keepList = save.keepnet || [];
  const eligibleFish = keepList
    .map((f, idx) => ({ f, idx }))
    .filter(({ f }) => (f.weightKg || 0) <= (rec.maxFishKg ?? 999))
    .sort((a, b) => (a.f.weightKg || 0) - (b.f.weightKg || 0));

  if ((rec.needFishCount || 0) > 0) {
    const have = eligibleFish.length;
    const need = rec.needFishCount;
    const label = rec.maxFishKg < 100 ? `🐟 Cá rọng (≤${rec.maxFishKg}kg)` : '🐟 Cá trong rọng';
    reqs.push({ label, have, need, ok: have >= need });
  }

  for (const ing of rec.ingredients || []) {
    const item = ITEMS_BY_ID[ing.id];
    const have = _getIngredientStock(save, ing.kind, ing.id);
    const label = `${item?.icon || '📦'} ${item?.name || ing.id}`;
    reqs.push({ label, have, need: ing.qty, ok: have >= ing.qty, kind: ing.kind, id: ing.id });
  }

  if (rec.needNest) {
    const nestTotal = Object.values(save.nestStock || {}).reduce((a, b) => a + b, 0);
    reqs.push({ label: '🌾 Ổ thính bất kỳ', have: nestTotal, need: 1, ok: nestTotal >= 1 });
  }

  const missing = reqs.find((r) => !r.ok);
  return {
    canCraft: !missing,
    reqs,
    eligibleFish,
    missingReason: missing ? `Thiếu ${missing.label} (${missing.have}/${missing.need})!` : null,
  };
}

/** Computes hunger & energy restored when grilling/eating a fish of a given weight. */
export function getFishMealStats(weightKg) {
  const w = Math.max(0.2, Number(weightKg) || 0.5);
  return {
    hungerGain: Math.min(75, Math.round(32 + Math.log10(w + 1) * 38)),
    energyGain: Math.min(55, Math.round(22 + Math.log10(w + 1) * 28)),
  };
}

/** Grills a fish from the player's Keepnet over the lakeside campfire to restore hunger & energy! */
export function grillFishFromKeepnet(save, uid = null) {
  const list = save.keepnet || [];
  if (list.length === 0) {
    return { ok: false, reason: 'Rọng cá đang trống! Hãy câu cá và bấm "🧺 Cho vào rọng" để mang ra nướng.' };
  }
  let idx = uid ? list.findIndex((x) => x.uid === uid) : 0;
  if (idx < 0) idx = 0;
  const [entry] = list.splice(idx, 1);

  const { hungerGain, energyGain } = getFishMealStats(entry.weightKg);
  save.angler.hunger = Math.min(100, (save.angler.hunger || 0) + hungerGain);
  save.angler.energy = Math.min(100, (save.angler.energy || 0) + energyGain);
  save.stats.craftedCount = (save.stats.craftedCount || 0) + 1;
  return { ok: true, entry, hungerGain, energyGain };
}

/** Grills/eats a fish directly from the player's Personal Aquarium (any tank!) to restore hunger & energy! */
export function eatFishFromAquarium(save, uid = null, tankId = null) {
  let targetList = save.aquarium || [];
  let foundTank = 'freshwater';
  if (save.miniAquarium?.tanks) {
    const ids = tankId ? [tankId] : Object.keys(save.miniAquarium.tanks);
    for (const tid of ids) {
      const l = save.miniAquarium.tanks[tid] || [];
      if (uid ? l.some((x) => x.uid === uid) : l.length > 0) {
        targetList = l;
        foundTank = tid;
        break;
      }
    }
  }
  if (targetList.length === 0) {
    return { ok: false, reason: 'Bể cá đang trống! Hãy đưa cá vào bể để trưng bày, bán hoặc nướng ăn.' };
  }
  let idx = uid ? targetList.findIndex((x) => x.uid === uid) : 0;
  if (idx < 0) return { ok: false, reason: 'Không tìm thấy con cá này trong bể!' };
  const [entry] = targetList.splice(idx, 1);
  if (foundTank === 'freshwater') save.aquarium = targetList;

  const hasBbq = Boolean(save.camp?.activeExtras?.includes?.('camp_bbq'));
  const baseMeal = getFishMealStats(entry.weightKg);
  const hungerGain = Math.round(baseMeal.hungerGain * (hasBbq ? 1.2 : 1));
  const energyGain = Math.round(baseMeal.energyGain * (hasBbq ? 1.15 : 1));
  save.angler.hunger = Math.min(100, (save.angler.hunger || 0) + hungerGain);
  save.angler.energy = Math.min(100, (save.angler.energy || 0) + energyGain);
  save.stats.craftedCount = (save.stats.craftedCount || 0) + 1;
  return { ok: true, entry, hungerGain, energyGain, tankId: foundTank };
}

/** Crafts special mixed baits or homemade groundbait nests using food, base baits, nests & keepnet fish. */
export function craftBaitRecipe(save, recipeId) {
  const rec = CRAFT_RECIPES.find((r) => r.id === recipeId);
  if (!rec) return { ok: false, reason: 'Công thức không tồn tại.' };

  const status = checkCraftRecipe(save, rec);
  if (!status.canCraft) {
    return { ok: false, reason: status.missingReason || 'Chưa đủ nguyên liệu pha mồi!' };
  }

  // Consume fish from keepnet (smallest eligible first to protect trophy fish!)
  if ((rec.needFishCount || 0) > 0) {
    const list = save.keepnet || [];
    const toRemove = status.eligibleFish.slice(0, rec.needFishCount).map((x) => x.idx).sort((a, b) => b - a);
    for (const i of toRemove) list.splice(i, 1);
  }

  // Consume specific food / bait / nest ingredients
  for (const ing of rec.ingredients || []) {
    _consumeIngredient(save, ing.kind, ing.id, ing.qty);
  }

  // Consume 1 generic groundbait nest if required
  if (rec.needNest) {
    const usedNestId = Object.keys(save.nestStock || {}).find((k) => (save.nestStock[k] || 0) > 0);
    if (usedNestId) {
      save.nestStock[usedNestId] -= 1;
      if (save.nestStock[usedNestId] <= 0) delete save.nestStock[usedNestId];
    }
  }

  const outId = rec.outputId || rec.outputBaitId;
  if (rec.outputKind === 'nest') {
    if (!save.nestStock) save.nestStock = {};
    save.nestStock[outId] = (save.nestStock[outId] || 0) + rec.outputQty;
  } else {
    if (!save.baitStock) save.baitStock = {};
    save.baitStock[outId] = (save.baitStock[outId] || 0) + rec.outputQty;
  }
  save.stats.craftedCount = (save.stats.craftedCount || 0) + 1;
  return { ok: true, recipe: rec };
}

// ============================================================================
// 5. GLOWING ROD SKINS & 12 ACHIEVEMENTS ("Bảng Thành Tựu & Skin Cần Phát Sáng")
// ============================================================================
export const ROD_SKINS = Object.freeze([
  { id: 'default',        name: 'Nguyên bản theo cần', icon: '🎣', desc: 'Hiển thị màu sắc gốc của từng cây cần.', glow: null, rodColor: null, tipColor: null, animated: false },
  { id: 'gold_aura',      name: '✨ Hào Quang Ánh Kim', icon: '✨', desc: 'Thân cần tỏa ánh vàng kim rực rỡ.', glow: 'rgba(253, 224, 71, 0.85)', rodColor: '#eab308', tipColor: '#fef08a', animated: false },
  { id: 'dragon_flame',   name: '🔥 Lửa Rồng Rực Cháy', icon: '🔥', desc: 'Ánh lửa đỏ cam bùng cháy dọc thân cần.', glow: 'rgba(251, 113, 133, 0.9)', rodColor: '#dc2626', tipColor: '#fde047', animated: true },
  { id: 'electric_cyan',  name: '⚡ Lam Điện Sấm Sét',  icon: '⚡', desc: 'Luồng điện xanh ngọc nhấp nháy dọc lưỡi cần.', glow: 'rgba(56, 189, 248, 0.92)', rodColor: '#0284c7', tipColor: '#67e8f9', animated: true },
  { id: 'nebula_cosmic',  name: '🌌 Tinh Vân Huyền Ảo', icon: '🌌', desc: 'Sắc tím ngân hà dành cho Bá chủ 8 hồ.', glow: 'rgba(192, 132, 252, 0.95)', rodColor: '#7e22ce', tipColor: '#f0abfc', animated: true },
  { id: 'rainbow_mythic', name: '🌈 Cầu Vồng Thần Thoại', icon: '🌈', desc: 'Chuyển sắc cầu vồng liên tục — đỉnh cao sưu tầm!', glow: 'rainbow', rodColor: 'rainbow', tipColor: '#ffffff', animated: true },
]);

export const ROD_SKIN_BY_ID = Object.fromEntries(ROD_SKINS.map((s) => [s.id, s]));

export const ACHIEVEMENTS = Object.freeze([
  {
    id: 'first_catch', icon: '🎣', title: 'Khởi Đầu Cần Thủ', desc: 'Câu thành công con cá đầu tiên',
    target: 1, progress: (s) => s.stats?.totalLanded || 0, rewardCoins: 60, rewardSkin: null,
  },
  {
    id: 'rain_collector', icon: '🌧️', title: 'Vũ Khúc Dưới Mưa', desc: 'Câu đủ 10 loài cá khác nhau trong trời mưa',
    target: 10, progress: (s) => (s.stats?.rainSpecies || []).length, rewardCoins: 300, rewardSkin: null,
  },
  {
    id: 'rhythm_master_10', icon: '⚡', title: 'Nhạc Trưởng Nhịp Sóng', desc: 'Đạt chuỗi 10 lần Nhịp kéo Hoàn hảo liên tiếp',
    target: 10, progress: (s) => Math.max(s.stats?.bestRhythmStreak || 0, s.stats?.rhythmPerfects || 0), rewardCoins: 350, rewardSkin: 'gold_aura',
  },
  {
    id: 'night_owl', icon: '🌙', title: 'Sát Thủ Câu Đêm', desc: 'Câu thành công 15 con cá vào ban đêm',
    target: 15, progress: (s) => s.stats?.nightCatches || 0, rewardCoins: 250, rewardSkin: null,
  },
  {
    id: 'boss_slayer_1', icon: '👑', title: 'Kẻ Diệt Thủy Quái', desc: 'Khuất phục 1 Thủy Quái Huyền Thoại bất kỳ',
    target: 1, progress: (s) => Object.keys(s.bossKills || {}).length, rewardCoins: 420, rewardSkin: 'dragon_flame',
  },
  {
    id: 'boss_slayer_all', icon: '🐉', title: 'Bá Chủ Tám Hồ', desc: 'Khuất phục đủ cả 8 Thủy Quái ở 8 hồ câu',
    target: 8, progress: (s) => Object.keys(s.bossKills || {}).length, rewardCoins: 1500, rewardSkin: 'nebula_cosmic',
  },
  {
    id: 'treasure_hunter', icon: '🧰', title: 'Thợ Săn Kho Báu', desc: 'Vớt được 5 Rương Kho Báu hoặc Chai Thư Đáy Hồ',
    target: 5, progress: (s) => s.stats?.treasuresFound || 0, rewardCoins: 350, rewardSkin: null,
  },
  {
    id: 'chef_angler', icon: '🔥', title: 'Đầu Bếp Bờ Hồ', desc: 'Nướng cá hoặc chế tạo mồi 5 lần tại Bếp lửa',
    target: 5, progress: (s) => s.stats?.craftedCount || 0, rewardCoins: 200, rewardSkin: null,
  },
  {
    id: 'double_rod_pro', icon: '🔔', title: 'Song Cần Xuất Chúng', desc: 'Bắt thành công 5 con cá từ Cần phụ Giá gác cần',
    target: 5, progress: (s) => s.stats?.standCatches || 0, rewardCoins: 260, rewardSkin: null,
  },
  {
    id: 'coop_hero', icon: '🤝', title: 'Đồng Đội Đích Thực', desc: 'Hợp sức phụ kéo cá hoặc giao dịch Chợ phòng 3 lần',
    target: 3, progress: (s) => (s.stats?.coopAssists || 0) + (s.stats?.tradesDone || 0), rewardCoins: 300, rewardSkin: null,
  },
  {
    id: 'dex_half', icon: '📖', title: 'Nhà Sinh Vật Học', desc: 'Khám phá 30 loài cá trong Sổ tay Fish-dex',
    target: 30, progress: (s) => Object.keys(s.journal || {}).length, rewardCoins: 500, rewardSkin: 'electric_cyan',
  },
  {
    id: 'dex_master', icon: '🌈', title: 'Toàn Thư Đại Dương', desc: `Hoàn tất 100% Sổ tay (${FISH_DATA.length} loài cá)`,
    target: FISH_DATA.length, progress: (s) => Object.keys(s.journal || {}).length, rewardCoins: 2500, rewardSkin: 'rainbow_mythic',
  },
]);

export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

export function syncAchievements(save) {
  if (!save.achievements || typeof save.achievements !== 'object') save.achievements = {};
  if (!Array.isArray(save.unlockedRodSkins)) save.unlockedRodSkins = ['default'];
  const newlyUnlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (save.achievements[ach.id]?.unlockedAt) continue;
    if (ach.progress(save) >= ach.target) {
      save.achievements[ach.id] = { unlockedAt: Date.now(), claimed: false };
      newlyUnlocked.push(ach);
    }
  }
  return newlyUnlocked;
}

export function claimAchievement(save, achId) {
  const ach = ACHIEVEMENT_BY_ID[achId];
  if (!ach) return { ok: false };
  syncAchievements(save);
  const st = save.achievements?.[achId];
  if (!st?.unlockedAt || st.claimed) return { ok: false };
  st.claimed = true;
  save.coins += ach.rewardCoins;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + ach.rewardCoins;
  if (ach.rewardSkin && !save.unlockedRodSkins.includes(ach.rewardSkin)) {
    save.unlockedRodSkins.push(ach.rewardSkin);
  }
  return { ok: true, achievement: ach, skin: ach.rewardSkin ? ROD_SKIN_BY_ID[ach.rewardSkin] : null };
}

export function hasClaimableAchievements(save) {
  syncAchievements(save);
  return ACHIEVEMENTS.some((a) => save.achievements?.[a.id]?.unlockedAt && !save.achievements?.[a.id]?.claimed);
}
