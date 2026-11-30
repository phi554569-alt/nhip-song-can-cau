/**
 * Nhịp Sóng Cần Câu v3.0 Ultra — Core Systems & Catalog:
 * 1. Boats & Kayak Fleet (Boat / Kayak Mode, Anchor, Offshore Bonus, Heavy Fish Boat Drag)
 * 2. Companion Pets (Cat / Shiba Inu / River Otter — Bond Lv, Rare Alert, Auto-Forage)
 * 3. 3D Angler Wardrobe (Hats, Jackets, Glasses, Backpacks) & Camp Upgrades (Glamping, Pavilion, LED, BBQ, Lounger, Speaker)
 * 4. Crab Traps & Night Squid Spotlight (Crustacean traps + glowing nocturnal squid/octopus catches)
 * 5. 4 Seasons (Spring/Summer/Autumn/Winter) + Rare Cosmic Events (Blood Moon, Aurora Surge) + Mutant Variants (Albino/Golden/Bloodmoon)
 * 6. Tackle Rig Builder (Hooks + Sinkers + Leaders)
 * 7. Mini Aquarium Empire (3 Themed Tanks, Decorations, Feed-to-Grow, Passive Visitor Income)
 * 8. 8-Lake Story Quests ("Lão Ngư 8 Miền" — 8 Chapters × 3 Stages)
 * 9. Raid Bosses (Kraken / Megalodon / Abyssal Dragon) & 3×3 Fish Bingo
 * 10. Photo Mode Filters & Procedural Radio Stations
 */

import { RARITY } from '../config/constants.js?v=21';
import { FISH_BY_ID, FISH_DATA, getFishForZone } from '../config/fishData.js?v=21';
import { ZONES, ZONES_BY_ID } from '../config/zones.js?v=21';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ============================================================================
// 1. BOATS & KAYAK FLEET
// ============================================================================
export const BOATS = Object.freeze([
  {
    id: 'boat_none',
    name: 'Đứng Bờ / Cầu Gỗ',
    icon: '🪵',
    price: 0,
    speed: 0,
    castBonus: 0,
    stability: 1.0,
    rareBonus: 0,
    hullColor: '#7c5534',
    accentColor: '#d6a45c',
    desc: 'Câu truyền thống từ cầu gỗ hoặc bờ đá.',
  },
  {
    id: 'boat_wooden',
    name: 'Thuyền Gỗ Mộc',
    icon: '🚣',
    price: 1200,
    speed: 6.2,
    castBonus: 0.12,
    stability: 0.92,
    rareBonus: 0.12,
    hullColor: '#8b5a34',
    accentColor: '#e2c288',
    desc: 'Chèo nhẹ nhàng ra giữa hồ, mở rộng tầm câu +12%, +12% cá hiếm nước sâu.',
  },
  {
    id: 'boat_kayak',
    name: 'Kayak Thể Thao',
    icon: '🛶',
    price: 2800,
    speed: 9.4,
    castBonus: 0.22,
    stability: 0.85,
    rareBonus: 0.22,
    hullColor: '#f97316',
    accentColor: '#38bdf8',
    desc: 'Lướt sóng siêu nhanh, dễ tiếp cận đảo nhỏ & rạn đá; tầm câu +22%, +22% cá hiếm.',
  },
  {
    id: 'boat_motor',
    name: 'Xuồng Máy Cao Tốc',
    icon: '🚤',
    price: 6500,
    speed: 13.5,
    castBonus: 0.35,
    stability: 1.25,
    rareBonus: 0.35,
    hullColor: '#f1f5f9',
    accentColor: '#0284c7',
    hasSpotlight: true,
    desc: 'Động cơ mạnh, đèn pha mũi tàu & neo điện tử cực đầm sóng; tầm câu +35%, +35% cá hiếm!',
  },
]);
export const BOAT_BY_ID = Object.freeze(Object.fromEntries(BOATS.map((b) => [b.id, b])));

// ============================================================================
// 2. COMPANION PETS
// ============================================================================
export const PETS = Object.freeze([
  {
    id: 'pet_none',
    name: 'Không mang thú cưng',
    icon: '—',
    price: 0,
    rareAlertBonus: 0,
    tensionCalm: 0,
    forageSec: 0,
    forageType: null,
    coatHex: '#94a3b8',
    desc: 'Câu cá một mình yên tĩnh.',
  },
  {
    id: 'pet_cat',
    name: 'Mèo Mướp Vàng',
    icon: '🐱',
    price: 1500,
    rareAlertBonus: 0.25,
    tensionCalm: 0.04,
    forageSec: 52,
    forageType: 'fish',
    coatHex: '#e59a42',
    desc: 'Vẫy đuôi báo cá hiếm (+25%), thỉnh thoảng tự vồ cá con tặng chủ mỗi ~52 giây!',
  },
  {
    id: 'pet_shiba',
    name: 'Chó Shiba Inu',
    icon: '🐕',
    price: 2600,
    rareAlertBonus: 0.4,
    tensionCalm: 0.12,
    forageSec: 60,
    forageType: 'coins',
    coatHex: '#d98a3c',
    desc: 'Sủa cảnh báo Boss/Cá hiếm (+40%), giảm căng dây −12% khi cá vùng, nhặt xu ven bờ!',
  },
  {
    id: 'pet_otter',
    name: 'Rái Cá Sông',
    icon: '🦦',
    price: 4800,
    rareAlertBonus: 0.52,
    tensionCalm: 0.08,
    forageSec: 65,
    forageType: 'treasure',
    coatHex: '#6e4e37',
    desc: 'Thợ lặn siêu hạng: +18% xác suất hiếm, tự lặn vớt xu quý, mồi VIP & mảnh cổ vật!',
  },
]);
export const PET_BY_ID = Object.freeze(Object.fromEntries(PETS.map((p) => [p.id, p])));

// ============================================================================
// 3. 3D WARDROBE & CAMP UPGRADES
// ============================================================================
export const WARDROBE = Object.freeze({
  hat: [
    { id: 'hat_default', name: 'Mũ Theo Hồ', icon: '👒', price: 0, style: 'default', color: '#e8cf8a', band: '#d9534f', bonus: '' },
    { id: 'hat_straw_pro', name: 'Nón Lá Vàng', icon: '🌾', price: 420, style: 'straw', color: '#f3d474', band: '#b45309', bonus: 'Giảm hao lực nắng −15%' },
    { id: 'hat_captain', name: 'Mũ Thuyền Trưởng', icon: '⚓', price: 1100, style: 'captain', color: '#f8fafc', band: '#1e3a8a', bonus: '+10% tốc độ chèo thuyền' },
    { id: 'hat_cowboy', name: 'Mũ Cao Bồi Da', icon: '🤠', price: 1450, style: 'cowboy', color: '#8b5a2b', band: '#f59e0b', bonus: '+8% lực giật phao' },
    { id: 'hat_crown', name: 'Vương Miện Ngư Vương', icon: '👑', price: 4200, style: 'crown', color: '#fbbf24', band: '#ef4444', bonus: '+12% giá bán cá & phát sáng vàng!' },
  ],
  jacket: [
    { id: 'jacket_default', name: 'Áo Câu Cổ Điển', icon: '🦺', price: 0, shirt: '#3f84c4', vest: '#c9a14a', pants: '#46506a' },
    { id: 'jacket_crimson', name: 'Áo Khoác Đỏ Rực', icon: '🧥', price: 680, shirt: '#dc2626', vest: '#1e293b', pants: '#334155' },
    { id: 'jacket_arctic', name: 'Áo Phao Bắc Cực', icon: '❄️', price: 1200, shirt: '#e0f2fe', vest: '#0284c7', pants: '#1e3a5f' },
    { id: 'jacket_golden', name: 'Áo Hoàng Kim VIP', icon: '✨', price: 2900, shirt: '#f59e0b', vest: '#78350f', pants: '#1f2937' },
    { id: 'jacket_neon', name: 'Áo Cyber Phát Sáng', icon: '💠', price: 3600, shirt: '#0f172a', vest: '#06b6d4', pants: '#0f172a', emissive: 0.45 },
  ],
  glasses: [
    { id: 'glasses_none', name: 'Không Đeo Kính', icon: '—', price: 0, color: null, shadowBonus: 0 },
    { id: 'glasses_aviator', name: 'Kính Phi Công', icon: '🕶️', price: 540, color: '#1e293b', shadowBonus: 0.12 },
    { id: 'glasses_polar', name: 'Kính Phân Cực Xanh', icon: '🥽', price: 1350, color: '#0ea5e9', shadowBonus: 0.35 },
    { id: 'glasses_gold', name: 'Kính Hoàng Kim VIP', icon: '🌟', price: 2400, color: '#fbbf24', shadowBonus: 0.45 },
  ],
  backpack: [
    { id: 'pack_none', name: 'Không Ba Lô', icon: '—', price: 0, color: null },
    { id: 'pack_canvas', name: 'Ba Lô Dã Ngoại', icon: '🎒', price: 480, color: '#5c7a52' },
    { id: 'pack_tackle', name: 'Ba Lô Cần Thủ Pro', icon: '🧰', price: 1250, color: '#1d4ed8' },
    { id: 'pack_royal', name: 'Ba Lô Hoàng Gia', icon: '💼', price: 2600, color: '#b45309' },
  ],
});

export const CAMP_TENTS = Object.freeze([
  { id: 'tent_classic', name: 'Lều Bạt Cổ Điển', icon: '⛺', price: 0, energyRegenMult: 1.0, desc: 'Lều vòm dã ngoại ấm cúng mặc định.' },
  { id: 'tent_glamping', name: 'Lều Glamping Chóp Cao', icon: '🎪', price: 2400, energyRegenMult: 1.35, desc: 'Lều chóp tròn sang trọng viền vàng + đèn ấm, hồi thể lực +35%!' },
  { id: 'tent_pavilion', name: 'Lầu Gỗ Bờ Hồ Hoàng Gia', icon: '🏯', price: 5600, energyRegenMult: 1.75, desc: 'Mái ngói cong gỗ quý kèm đèn lồng đỏ rực rỡ, hồi thể lực +75%!' },
]);
export const CAMP_TENT_BY_ID = Object.freeze(Object.fromEntries(CAMP_TENTS.map((t) => [t.id, t])));

export const CAMP_EXTRAS = Object.freeze([
  { id: 'camp_lights', name: 'Đèn Dây Đổi Màu RGB', icon: '✨', price: 850, desc: 'Chuỗi bóng đèn lung linh dọc mái lều, phản chiếu tuyệt đẹp xuống hồ đêm.' },
  { id: 'camp_bbq', name: 'Lò Nướng BBQ Inox', icon: '🍖', price: 1450, desc: 'Bếp nướng than hồng đặt cạnh lều · tăng +20% độ no khi nướng cá!' },
  { id: 'camp_lounger', name: 'Ghế Dài & Dù Bãi Biển', icon: '🏖️', price: 1650, desc: 'Ghế nghỉ dưỡng có dù che nắng · giảm hao lực trời nắng gắt −25%!' },
  { id: 'camp_speaker', name: 'Loa Chill Bluetooth', icon: '🔊', price: 1100, desc: 'Loa phát nhạc đặt trên cầu gỗ kèm vòng sáng nhịp sóng theo Radio!' },
]);
export const CAMP_EXTRA_BY_ID = Object.freeze(Object.fromEntries(CAMP_EXTRAS.map((e) => [e.id, e])));

// ============================================================================
// 4. CRAB TRAPS & NIGHT SQUID SPOTLIGHT
// ============================================================================
export const TRAP_TYPES = Object.freeze([
  { id: 'trap_bamboo', name: 'Lồng Tre Đan', icon: '🧺', price: 450, fillSec: 75, rareMult: 1.0, desc: 'Thả chân cầu gỗ 75s bắt tôm sông & cua đồng.' },
  { id: 'trap_steel', name: 'Lồng Thép Lưới Dày', icon: '🕸️', price: 1450, fillSec: 60, rareMult: 1.65, desc: 'Bắt nhanh 60s · dễ trúng Ghẹ Xanh & Tôm Càng Xanh.' },
  { id: 'trap_king', name: 'Lồng Hoàng Đế Titan', icon: '🦀', price: 3600, fillSec: 48, rareMult: 2.6, desc: '48s đầy lồng · chuyên săn Tôm Hùm & Cua Hoàng Đế VIP!' },
]);
export const TRAP_TYPE_BY_ID = Object.freeze(Object.fromEntries(TRAP_TYPES.map((t) => [t.id, t])));

export const CRUSTACEAN_CATCHES = Object.freeze([
  { id: 'crust_shrimp', name: 'Tôm Càng Xanh', icon: '🦐', rarity: RARITY.COMMON, coins: 65, hunger: 20, energy: 14, baitId: 'bait_shrimp', baitQty: 3, weightKg: 0.35, minTier: 0 },
  { id: 'crust_crab', name: 'Cua Biển Gạch Son', icon: '🦀', rarity: RARITY.UNCOMMON, coins: 145, hunger: 32, energy: 22, baitId: 'bait_shrimp', baitQty: 5, weightKg: 0.85, minTier: 0 },
  { id: 'crust_bluecrab', name: 'Ghẹ Xanh Đại Dương', icon: '🦀', rarity: RARITY.RARE, coins: 260, hunger: 42, energy: 30, baitId: 'bait_squid', baitQty: 4, weightKg: 1.25, minTier: 1 },
  { id: 'crust_lobster', name: 'Tôm Hùm Xanh Ngọc', icon: '🦞', rarity: RARITY.EPIC, coins: 480, hunger: 58, energy: 45, baitId: 'bait_live_fish', baitQty: 4, weightKg: 2.4, minTier: 1 },
  { id: 'crust_kingcrab', name: 'Cua Hoàng Đế Alaska', icon: '👑', rarity: RARITY.LEGENDARY, coins: 920, hunger: 75, energy: 65, baitId: 'bait_boss_lure', baitQty: 3, weightKg: 5.8, minTier: 2 },
]);

export const NIGHT_SQUID_SPECIES = Object.freeze([
  {
    id: 'night_squid_arrow',
    name: 'Mực Ống Phát Quang',
    englishName: 'Bioluminescent Arrow Squid',
    rarity: RARITY.RARE,
    silhouette: 'squid',
    colors: { primary: '#38bdf8', secondary: '#0369a1', belly: '#e0f2fe', fin: '#7dd3fc', accent: '#f472b6', pattern: 'biolum' },
    sizeRange: [28, 65],
    weightRange: [0.6, 2.8],
    baseValue: 190,
    baseXp: 135,
    zones: ['coastal_pier', 'deep_ocean', 'mangrove_swamp', 'frozen_lake', 'calm_lake'],
    depthRange: [0.1, 0.85],
    activeTimes: ['dusk', 'night'],
    preferredWeathers: ['clear', 'cloudy', 'overcast', 'rain'],
    preferredBaits: ['lure_glow', 'bait_shrimp', 'bait_squid', 'bait_minnow'],
    description: 'Mực ống trong suốt phát ánh xanh ngọc rực rỡ, bị hút mạnh bởi đèn pha rọi nước ban đêm.',
    fightProfile: { strength: 1.05, stamina: 72, agility: 1.38, surgeFreq: 0.52, surgePower: 1.28, surgeDuration: 0.95, hookWindow: 1.3, runStyle: 'zigzag' },
  },
  {
    id: 'night_octopus_ring',
    name: 'Bạch Tuộc Đốm Xanh Lam',
    englishName: 'Luminous Reef Octopus',
    rarity: RARITY.EPIC,
    silhouette: 'squid',
    colors: { primary: '#7c3aed', secondary: '#312e81', belly: '#ddd6fe', fin: '#22d3ee', accent: '#38bdf8', pattern: 'biolum' },
    sizeRange: [42, 115],
    weightRange: [1.8, 9.5],
    baseValue: 410,
    baseXp: 280,
    zones: ['coastal_pier', 'deep_ocean', 'mangrove_swamp', 'frozen_lake'],
    depthRange: [0.25, 1.0],
    activeTimes: ['night'],
    preferredWeathers: ['clear', 'cloudy', 'overcast', 'rain', 'storm'],
    preferredBaits: ['lure_glow', 'bait_squid', 'bait_live_fish', 'bait_golden'],
    description: 'Bạch tuộc săn đêm với những vòng đốm xanh điện quang rực sáng dưới ánh đèn rọi mực.',
    fightProfile: { strength: 1.38, stamina: 94, agility: 1.3, surgeFreq: 0.58, surgePower: 1.48, surgeDuration: 1.15, hookWindow: 1.22, runStyle: 'deep_pull' },
  },
]);

// ============================================================================
// 5. 4 SEASONS, RARE COSMIC EVENTS & MUTANT FISH VARIANTS
// ============================================================================
export const SEASONS = Object.freeze([
  { id: 'spring', name: 'Mùa Xuân', icon: '🌸', particle: 'sakura', biteMult: 1.12, rareMult: 1.08, tintRgb: [255, 226, 238], desc: 'Hoa anh đào rơi · Cá chép & cá đồng cắn +12%.' },
  { id: 'summer', name: 'Mùa Hạ', icon: '☀️', particle: 'sunmote', biteMult: 1.04, rareMult: 1.15, tintRgb: [255, 244, 210], desc: 'Nắng vàng rực rỡ · Cá săn mồi & biển sâu hoạt động mạnh (+15% hiếm).' },
  { id: 'autumn', name: 'Mùa Thu', icon: '🍂', particle: 'maple', biteMult: 1.18, rareMult: 1.12, tintRgb: [255, 224, 186], desc: 'Lá phong bay · Cá hồi ngược dòng & cá lớn săn mồi tích trữ (+18% cắn).' },
  { id: 'winter', name: 'Mùa Đông', icon: '❄️', particle: 'snow', biteMult: 0.96, rareMult: 1.28, tintRgb: [208, 234, 255], desc: 'Tuyết trắng phủ bờ · Cá nước lạnh & đột biến hiếm ×1.28!' },
]);
export const SEASON_BY_ID = Object.freeze(Object.fromEntries(SEASONS.map((s) => [s.id, s])));

export const COSMIC_EVENTS = Object.freeze({
  none: { id: 'none', name: 'Bình thường', icon: '✨', mutantMult: 1.0, rareMult: 1.0 },
  blood_moon: {
    id: 'blood_moon',
    name: 'Đêm Trăng Máu',
    icon: '🩸',
    mutantMult: 6.5,
    rareMult: 1.9,
    desc: 'Vầng trăng đỏ rực soi mặt hồ — Cá Đột Biến Trăng Máu & Hoàng Kim xuất hiện dày đặc!',
  },
  aurora_surge: {
    id: 'aurora_surge',
    name: 'Cực Quang Bùng Nổ',
    icon: '🌌',
    mutantMult: 6.0,
    rareMult: 1.85,
    desc: 'Dải cực quang ngọc lục bảo phủ kín bầu trời — Cá Bạch Tạng & Phát Quang tăng vọt!',
  },
});

export const MUTANT_VARIANTS = Object.freeze({
  albino: {
    id: 'albino',
    name: 'Bạch Tạng',
    badge: '🤍 BẠCH TẠNG',
    icon: '🤍',
    valueMult: 3.5,
    xpMult: 2.4,
    color: '#f8fafc',
    glow: 'rgba(226, 244, 255, 0.85)',
  },
  golden: {
    id: 'golden',
    name: 'Hoàng Kim',
    badge: '✨ HOÀNG KIM',
    icon: '✨',
    valueMult: 5.0,
    xpMult: 3.0,
    color: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.92)',
  },
  bloodmoon: {
    id: 'bloodmoon',
    name: 'Trăng Máu',
    badge: '🩸 TRĂNG MÁU',
    icon: '🩸',
    valueMult: 4.5,
    xpMult: 2.8,
    color: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.9)',
  },
});

/** Rolls a rare biological mutation (Albino / Golden / Bloodmoon) when a live fish is hooked! */
export function rollFishMutation({ cosmicEvent = 'none', seasonId = 'spring', rarity = 'common', isBoss = false, isJunk = false, isTreasure = false, rand = Math.random } = {}) {
  if (isJunk || isTreasure) return null;
  const ev = COSMIC_EVENTS[cosmicEvent] || COSMIC_EVENTS.none;
  const seasonBoost = seasonId === 'winter' ? 1.25 : 1.0;
  const rarityFactor = isBoss ? 1.45 : rarity === 'legendary' || rarity === 'epic' ? 1.35 : 1.0;
  const baseChance = 0.042 * ev.mutantMult * seasonBoost * rarityFactor; // ~4.2% normal, ~27% during Blood Moon / Aurora!
  if (rand() >= Math.min(0.48, baseChance)) return null;

  if (cosmicEvent === 'blood_moon') {
    const r = rand();
    return r < 0.58 ? 'bloodmoon' : r < 0.85 ? 'golden' : 'albino';
  }
  if (cosmicEvent === 'aurora_surge') {
    const r = rand();
    return r < 0.55 ? 'albino' : r < 0.88 ? 'golden' : 'bloodmoon';
  }
  const r = rand();
  return r < 0.48 ? 'albino' : r < 0.84 ? 'golden' : 'bloodmoon';
}

// ============================================================================
// 6. TACKLE RIG BUILDER (HOOKS + SINKERS + LEADERS)
// ============================================================================
export const HOOKS = Object.freeze([
  { id: 'hook_standard', name: 'Lưỡi Câu Chuẩn', icon: '🪝', price: 0, biteSpeedMult: 1.0, hookWindowBonus: 0, releaseXpMult: 1.0, rareBonus: 0, controlBonus: 0, desc: 'Lưỡi đơn cân bằng cho mọi loài cá.' },
  { id: 'hook_micro', name: 'Lưỡi Siêu Nhỏ Nhạy Cắn', icon: '📍', price: 520, biteSpeedMult: 1.28, hookWindowBonus: 0.14, releaseXpMult: 1.0, rareBonus: 0.04, controlBonus: -0.04, desc: 'Cắn siêu nhanh +28%, mở rộng nhịp giật +0.14s.' },
  { id: 'hook_treble', name: 'Lưỡi 3 Chấu Săn Cá Dữ', icon: '🔱', price: 1350, biteSpeedMult: 1.06, hookWindowBonus: 0.28, releaseXpMult: 0.9, rareBonus: 0.12, controlBonus: 0.16, desc: 'Bám cực chắc +16% lực giữ, khó tuột khi cá nhảy!' },
  { id: 'hook_barbless', name: 'Lưỡi Không Ngạnh Sinh Thái', icon: '🌿', price: 980, biteSpeedMult: 1.15, hookWindowBonus: 0.05, releaseXpMult: 1.5, rareBonus: 0.08, controlBonus: 0.04, desc: 'Thưởng +50% XP khi thả cá về hồ, cắn nhanh +15%.' },
  { id: 'hook_golden', name: 'Lưỡi Vàng Ngư Vương', icon: '👑', price: 3400, biteSpeedMult: 1.22, hookWindowBonus: 0.25, releaseXpMult: 1.25, rareBonus: 0.22, controlBonus: 0.18, desc: 'Tuyệt phẩm: +22% hiếm, +22% tốc độ cắn, +18% lực giữ!' },
]);
export const HOOK_BY_ID = Object.freeze(Object.fromEntries(HOOKS.map((h) => [h.id, h])));

export const SINKERS = Object.freeze([
  { id: 'sinker_mid', name: 'Chì Chuẩn 15g', icon: '⚖️', price: 0, castBonus: 0, nightBonus: 0, driftResist: 1.0, desc: 'Trọng lượng cân bằng mọi tầng nước.' },
  { id: 'sinker_light', name: 'Chì Nhẹ 5g Lơ Lửng', icon: '🪶', price: 460, castBonus: -0.02, nightBonus: 0.05, driftResist: 0.95, biteSpeedMult: 1.14, desc: 'Mồi rơi tự nhiên, cá nhát cắn nhanh hơn +14%.' },
  { id: 'sinker_heavy', name: 'Chì Nặng 45g Xuyên Sóng', icon: '🪨', price: 1180, castBonus: 0.14, nightBonus: 0, driftResist: 1.4, desc: 'Quăng xa hơn +14%, neo chắc dưới suối xiết & đại dương!' },
  { id: 'sinker_glow', name: 'Chì Dạ Quang Hút Cá Đêm', icon: '🟢', price: 2150, castBonus: 0.08, nightBonus: 0.28, driftResist: 1.2, desc: 'Phát sáng xanh dịu dưới đáy · tăng +28% tỉ lệ cắn & hiếm ban đêm!' },
]);
export const SINKER_BY_ID = Object.freeze(Object.fromEntries(SINKERS.map((s) => [s.id, s])));

export const LEADERS = Object.freeze([
  { id: 'leader_nylon', name: 'Thẻo Cước Thường', icon: '🧵', price: 0, fakeBiteReduction: 0, strengthBonus: 0, desc: 'Dây thẻo cơ bản.' },
  { id: 'leader_fluoro', name: 'Thẻo Fluorocarbon Tàng Hình', icon: '💎', price: 1380, fakeBiteReduction: 0.35, strengthBonus: 0.12, desc: 'Trong suốt trong nước · giảm rỉa giả −35%, tăng lực chịu tải +12%!' },
  { id: 'leader_steel', name: 'Thẻo Cáp Thép Chống Răng Sắc', icon: '⛓️', price: 2450, fakeBiteReduction: 0.12, strengthBonus: 0.32, desc: 'Chống cá mập/nhồng/cá sấu cắn đứt dây · lực chịu tải +32%!' },
]);
export const LEADER_BY_ID = Object.freeze(Object.fromEntries(LEADERS.map((l) => [l.id, l])));

export function getTackleRigModifiers(save) {
  const rig = save?.tackleRig || {};
  const hook = HOOK_BY_ID[rig.hook] || HOOKS[0];
  const sinker = SINKER_BY_ID[rig.sinker] || SINKERS[0];
  const leader = LEADER_BY_ID[rig.leader] || LEADERS[0];
  return {
    hook,
    sinker,
    leader,
    biteSpeedMult: (hook.biteSpeedMult || 1) * (sinker.biteSpeedMult || 1),
    hookWindowBonus: hook.hookWindowBonus || 0,
    releaseXpMult: hook.releaseXpMult || 1,
    rareBonus: hook.rareBonus || 0,
    controlBonus: hook.controlBonus || 0,
    castBonus: sinker.castBonus || 0,
    nightBonus: sinker.nightBonus || 0,
    fakeBiteReduction: leader.fakeBiteReduction || 0,
    strengthBonus: leader.strengthBonus || 0,
  };
}

// ============================================================================
// 7. MINI AQUARIUM EMPIRE (3 THEMED TANKS, DECOR, FEED-TO-GROW, TICKET INCOME)
// ============================================================================
export const TANK_THEMES = Object.freeze([
  {
    id: 'freshwater',
    name: 'Bể Nước Ngọt Thủy Sinh',
    icon: '🌿',
    price: 0,
    capacity: 8,
    bgTop: '#0e4761',
    bgMid: '#092e44',
    bgBot: '#051a29',
    sandColor: '#8d7352',
    incomeMult: 1.0,
    desc: 'Hồ thủy sinh xanh mát ánh nắng — miễn phí.',
  },
  {
    id: 'coral_reef',
    name: 'Bể Rạn San Hô Nhiệt Đới',
    icon: '🪸',
    price: 2200,
    capacity: 8,
    bgTop: '#0d6e8a',
    bgMid: '#074864',
    bgBot: '#05273d',
    sandColor: '#d9c39e',
    incomeMult: 1.45,
    desc: 'Nước xanh ngọc rực rỡ san hô — tiền vé tham quan ×1.45!',
  },
  {
    id: 'arctic_ice',
    name: 'Bể Băng Giá Cực Quang',
    icon: '🧊',
    price: 3800,
    capacity: 8,
    bgTop: '#164e7a',
    bgMid: '#0d2e56',
    bgBot: '#071730',
    sandColor: '#b7d7ec',
    incomeMult: 1.85,
    desc: 'Ánh cực quang lấp lánh dưới vòm băng — tiền vé tham quan ×1.85!',
  },
]);
export const TANK_THEME_BY_ID = Object.freeze(Object.fromEntries(TANK_THEMES.map((t) => [t.id, t])));

export const TANK_DECORS = Object.freeze([
  { id: 'decor_kelp', name: 'Rừng Rong Thủy Sinh', icon: '🌱', price: 380, beauty: 12, desc: 'Tảo xanh đung đưa tự nhiên theo dòng nước.' },
  { id: 'decor_coral', name: 'San Hô Đỏ & Tím', icon: '🪸', price: 780, beauty: 22, desc: 'Rạn san hô rực rỡ sắc màu dưới đáy bể.' },
  { id: 'decor_volcano', name: 'Núi Lửa Sủi Bọt Oxy', icon: '🌋', price: 1150, beauty: 30, desc: 'Phun cột bọt khí oxy lấp lánh liên tục!' },
  { id: 'decor_treasure', name: 'Rương Vàng Đáy Bể', icon: '🧰', price: 1450, beauty: 36, desc: 'Rương kho báu mở nắp phát ánh vàng lung linh.' },
  { id: 'decor_led', name: 'Dải Đèn LED Cực Quang', icon: '💡', price: 1850, beauty: 45, desc: 'Tia sáng đổi màu rọi xuyên mặt nước cực đẹp!' },
  { id: 'decor_castle', name: 'Lâu Đài Thủy Cung', icon: '🏰', price: 2600, beauty: 62, desc: 'Điểm nhấn hoàng gia thu hút đông đảo khách tham quan!' },
]);
export const TANK_DECOR_BY_ID = Object.freeze(Object.fromEntries(TANK_DECORS.map((d) => [d.id, d])));

export function ensureMiniAquarium(save) {
  if (!save.miniAquarium || typeof save.miniAquarium !== 'object') {
    save.miniAquarium = {
      activeTank: 'freshwater',
      unlockedTanks: ['freshwater'],
      tanks: { freshwater: [], coral_reef: [], arctic_ice: [] },
      decors: { freshwater: ['decor_kelp'], coral_reef: [], arctic_ice: [] },
      lastIncomeAt: Date.now(),
      storedIncome: 0,
      lastFedAt: 0,
    };
  }
  const ma = save.miniAquarium;
  if (!Array.isArray(ma.unlockedTanks)) ma.unlockedTanks = ['freshwater'];
  if (!ma.tanks || typeof ma.tanks !== 'object') ma.tanks = {};
  if (!ma.decors || typeof ma.decors !== 'object') ma.decors = {};
  for (const t of TANK_THEMES) {
    if (!Array.isArray(ma.tanks[t.id])) ma.tanks[t.id] = [];
    if (!Array.isArray(ma.decors[t.id])) ma.decors[t.id] = t.id === 'freshwater' ? ['decor_kelp'] : [];
  }
  // Keep legacy save.aquarium seamlessly synced with the active freshwater tank (even if caller reassigns save.aquarium = [])!
  if (Array.isArray(save.aquarium)) {
    if (ma._aqRef && save.aquarium !== ma._aqRef) {
      ma.tanks.freshwater = save.aquarium;
    } else if (save.aquarium.length > 0 && ma.tanks.freshwater.length === 0) {
      ma.tanks.freshwater = save.aquarium;
    } else {
      save.aquarium = ma.tanks.freshwater;
    }
  } else {
    save.aquarium = ma.tanks.freshwater;
  }
  Object.defineProperty(ma, '_aqRef', { value: ma.tanks.freshwater, writable: true, configurable: true, enumerable: false });
  if (!Number.isFinite(ma.lastIncomeAt)) ma.lastIncomeAt = Date.now();
  if (!Number.isFinite(ma.storedIncome)) ma.storedIncome = 0;
  return ma;
}

export function computeAquariumIncomePerMin(save) {
  const ma = ensureMiniAquarium(save);
  const rarityPts = { common: 4, uncommon: 8, rare: 16, epic: 30, legendary: 58 };
  let totalPerMin = 0;
  for (const theme of TANK_THEMES) {
    if (!ma.unlockedTanks.includes(theme.id)) continue;
    const fishList = ma.tanks[theme.id] || [];
    if (fishList.length === 0) continue;
    const decors = ma.decors[theme.id] || [];
    const beautyBonus = 1 + decors.reduce((acc, id) => acc + (TANK_DECOR_BY_ID[id]?.beauty || 0), 0) / 100;
    let tankBase = 0;
    for (const f of fishList) {
      const mutMult = f.variant ? (MUTANT_VARIANTS[f.variant]?.valueMult || 1) * 0.45 : 1;
      const growthMult = 1 + (f.growthPct || 0) * 0.6;
      tankBase += (rarityPts[f.rarity] || 5) * mutMult * growthMult;
    }
    totalPerMin += tankBase * beautyBonus * theme.incomeMult;
  }
  return Math.round(totalPerMin);
}

export function accrueAquariumIncome(save, now = Date.now()) {
  const ma = ensureMiniAquarium(save);
  const perMin = computeAquariumIncomePerMin(save);
  const elapsedMin = Math.max(0, Math.min(240, (now - ma.lastIncomeAt) / 60000));
  if (elapsedMin >= 0.08 && perMin > 0) {
    ma.storedIncome = Math.min(25000, Math.floor(ma.storedIncome + elapsedMin * perMin));
    ma.lastIncomeAt = now;
  } else if (perMin === 0) {
    ma.lastIncomeAt = now;
  }
  return { perMin, stored: Math.floor(ma.storedIncome) };
}

export function feedMiniAquarium(save, tankId) {
  const ma = ensureMiniAquarium(save);
  const tid = TANK_THEME_BY_ID[tankId] ? tankId : ma.activeTank;
  const fishList = ma.tanks[tid] || [];
  if (fishList.length === 0) return { ok: false, reason: 'Bể hiện chưa có cá để cho ăn!' };
  const cost = Math.max(25, fishList.length * 18);
  if (save.coins < cost) return { ok: false, reason: `Cần ${cost} xu mua thức ăn thủy cung!` };
  save.coins -= cost;
  let grown = 0;
  for (const f of fishList) {
    const cur = f.growthPct || 0;
    if (cur < 1.0) {
      const inc = Math.min(1.0 - cur, 0.14);
      f.growthPct = Number((cur + inc).toFixed(3));
      f.sizeCm = Math.round((f.sizeCm || 25) * (1 + inc * 0.32));
      f.weightKg = Number(((f.weightKg || 1) * (1 + inc * 0.55)).toFixed(2));
      f.valueCoins = Math.round((f.valueCoins || 40) * (1 + inc * 0.45));
      grown += 1;
    }
  }
  ma.lastFedAt = Date.now();
  return { ok: true, cost, grown, count: fishList.length };
}

// ============================================================================
// 8. STORY QUESTS: "LÃO NGƯ 8 MIỀN" (8 Chapters × 3 Stages)
// ============================================================================
export const STORY_CHAPTERS = Object.freeze([
  {
    zoneId: 'calm_lake',
    npcName: 'Ông Ba Bến Nước',
    npcIcon: '👴',
    title: 'Kỷ Vật Dưới Đáy Hồ Tĩnh',
    lore: '“Cháu ơi, 20 năm trước lão đánh rơi chiếc nhẫn bạc gia truyền ở Hồ Tĩnh — nghe đồn Cụ Chép Rồng đã nuốt mất…”',
    stages: [
      { id: 's1', text: 'Câu 3 con cá bất kỳ tại Hồ Tĩnh', kind: 'zone_catch', target: 3, rewardCoins: 280, rewardXp: 150 },
      { id: 's2', text: 'Câu được 1 loài cá Hiếm (hoặc Đột biến) tại Hồ Tĩnh', kind: 'zone_rare', target: 1, rewardCoins: 520, rewardXp: 260 },
      { id: 's3', text: 'Đánh bại Cụ Chép Rồng Hồ Tĩnh (hoặc câu cá nặng ≥ 5 kg)', kind: 'zone_boss_or_heavy', heavyKg: 5, target: 1, rewardCoins: 1100, rewardXp: 520, bonusShard: 1 },
    ],
  },
  {
    zoneId: 'stocked_pond',
    npcName: 'Chú Tư Chủ Hồ Sen',
    npcIcon: '🧑‍🌾',
    title: 'Bí Kíp Trắm Đen Sen Vàng',
    lore: '“Hồ Sen Vàng nổi tiếng với đàn Trắm Đen khổng lồ khôn ranh — muốn thắng giải phải biết thả ổ nhử đúng điệu!”',
    stages: [
      { id: 's1', text: 'Thả 1 ổ nhử (G) hoặc câu 3 con tại Hồ Sen Vàng', kind: 'zone_catch', target: 3, rewardCoins: 340, rewardXp: 180 },
      { id: 's2', text: 'Câu cá nặng từ 3 kg trở lên tại Hồ Sen Vàng', kind: 'zone_heavy', heavyKg: 3, target: 1, rewardCoins: 620, rewardXp: 300 },
      { id: 's3', text: 'Chinh phục Hoàng Kim Trắm Đen (hoặc cá ≥ 12 kg)', kind: 'zone_boss_or_heavy', heavyKg: 12, target: 1, rewardCoins: 1250, rewardXp: 600, bonusShard: 1 },
    ],
  },
  {
    zoneId: 'river_bend',
    npcName: 'Bác Bảy Đò Ngang',
    npcIcon: '🚣',
    title: 'Huyền Thoại Cá Lăng Đuôi Đỏ',
    lore: '“Đêm xuống ở Khúc Sông, con Cá Lăng Đuôi Đỏ khổng lồ hay kéo phao chìm nghỉm. Cháu đủ bản lĩnh không?”',
    stages: [
      { id: 's1', text: 'Câu 4 con cá tại Khúc Sông', kind: 'zone_catch', target: 4, rewardCoins: 380, rewardXp: 210 },
      { id: 's2', text: 'Câu 1 con cá Hiếm tại Khúc Sông', kind: 'zone_rare', target: 1, rewardCoins: 680, rewardXp: 340 },
      { id: 's3', text: 'Hạ Thủy Thần Cá Lăng (hoặc cá ≥ 15 kg)', kind: 'zone_boss_or_heavy', heavyKg: 15, target: 1, rewardCoins: 1400, rewardXp: 680 },
    ],
  },
  {
    zoneId: 'mountain_stream',
    npcName: 'Sơn Nhân Suối Đá',
    npcIcon: '🏔️',
    title: 'Bóng Trắng Ngược Thác',
    lore: '“Trên đỉnh thác sương mù có con Bạch Long Cá Hồi chỉ cắn mồi giả khi bình minh lên…”',
    stages: [
      { id: 's1', text: 'Câu 3 con cá tại Suối Đầu Nguồn', kind: 'zone_catch', target: 3, rewardCoins: 420, rewardXp: 240 },
      { id: 's2', text: 'Câu 1 loài cá Hiếm/Sử Thi tại Suối Đầu Nguồn', kind: 'zone_rare', target: 1, rewardCoins: 760, rewardXp: 390 },
      { id: 's3', text: 'Hạ Bạch Long Cá Hồi (hoặc cá ≥ 8 kg)', kind: 'zone_boss_or_heavy', heavyKg: 8, target: 1, rewardCoins: 1550, rewardXp: 760 },
    ],
  },
  {
    zoneId: 'coastal_pier',
    npcName: 'Lão Hải Đăng',
    npcIcon: '⚓',
    title: 'Ánh Đèn Dụ Mực & Hải Vương',
    lore: '“Cầu cảng đêm nay sóng lặng — bật đèn rọi mực xuống chân cầu mà xem cả đàn mực phát sáng kéo tới!”',
    stages: [
      { id: 's1', text: 'Câu 4 con cá/mực tại Cầu Cảng Biển', kind: 'zone_catch', target: 4, rewardCoins: 480, rewardXp: 280 },
      { id: 's2', text: 'Câu 1 loài Hiếm trở lên tại Cầu Cảng Biển', kind: 'zone_rare', target: 1, rewardCoins: 860, rewardXp: 440 },
      { id: 's3', text: 'Hạ Hải Vương Cá Mú (hoặc cá ≥ 25 kg)', kind: 'zone_boss_or_heavy', heavyKg: 25, target: 1, rewardCoins: 1800, rewardXp: 860, bonusShard: 1 },
    ],
  },
  {
    zoneId: 'mangrove_swamp',
    npcName: 'Ông Năm Rừng Đước',
    npcIcon: '🐊',
    title: 'Hóa Thạch Sống Dưới Rễ Đước',
    lore: '“Con Cá Sấu Hỏa Tiễn hàm răng thép kia đã cắn đứt 5 bộ dây của lão. Nhớ dùng thẻo thép nhé cháu!”',
    stages: [
      { id: 's1', text: 'Câu 4 con tại Đầm Ngập Mặn', kind: 'zone_catch', target: 4, rewardCoins: 540, rewardXp: 320 },
      { id: 's2', text: 'Câu 1 loài Hiếm/Sử Thi tại Đầm Ngập Mặn', kind: 'zone_rare', target: 1, rewardCoins: 940, rewardXp: 480 },
      { id: 's3', text: 'Hạ Chúa Tể Cá Sấu Hỏa Tiễn (hoặc cá ≥ 30 kg)', kind: 'zone_boss_or_heavy', heavyKg: 30, target: 1, rewardCoins: 2050, rewardXp: 960 },
    ],
  },
  {
    zoneId: 'deep_ocean',
    npcName: 'Thuyền Trưởng Long',
    npcIcon: '🧭',
    title: 'Phục Thù Lôi Long Đại Dương',
    lore: '“10 năm trước Lôi Long Cá Kiếm làm gãy chiếc cần quý nhất đời ta giữa cơn bão. Hôm nay đến lượt cháu!”',
    stages: [
      { id: 's1', text: 'Câu 4 loài biển khơi tại Đại Dương Sâu', kind: 'zone_catch', target: 4, rewardCoins: 680, rewardXp: 380 },
      { id: 's2', text: 'Câu 1 cá nặng ≥ 20 kg tại Đại Dương Sâu', kind: 'zone_heavy', heavyKg: 20, target: 1, rewardCoins: 1180, rewardXp: 580 },
      { id: 's3', text: 'Hạ Lôi Long Cá Kiếm (hoặc cá ≥ 70 kg)', kind: 'zone_boss_or_heavy', heavyKg: 70, target: 1, rewardCoins: 2600, rewardXp: 1200, bonusShard: 1 },
    ],
  },
  {
    zoneId: 'frozen_lake',
    npcName: 'Già Làng Cực Bắc',
    npcIcon: '🧊',
    title: 'Lời Thì Thầm Dưới Cực Quang',
    lore: '“Chỉ bậc kỳ tài vượt qua cả 7 miền trước mới đủ sức đánh thức Bạch Kình Băng dưới ánh cực quang…”',
    stages: [
      { id: 's1', text: 'Câu 4 con cá tại Hồ Băng Phương Bắc', kind: 'zone_catch', target: 4, rewardCoins: 760, rewardXp: 440 },
      { id: 's2', text: 'Câu 1 loài Hiếm trở lên tại Hồ Băng', kind: 'zone_rare', target: 1, rewardCoins: 1320, rewardXp: 680 },
      { id: 's3', text: 'Hạ Bạch Kình Băng Cổ Đại (hoặc cá ≥ 80 kg)', kind: 'zone_boss_or_heavy', heavyKg: 80, target: 1, rewardCoins: 3200, rewardXp: 1500, bonusShard: 1 },
    ],
  },
]);

export function ensureStoryProgress(save) {
  if (!save.story || typeof save.story !== 'object') save.story = {};
  for (const ch of STORY_CHAPTERS) {
    if (!save.story[ch.zoneId]) {
      save.story[ch.zoneId] = { stageIdx: 0, progress: 0, completed: false };
    }
  }
  return save.story;
}

export function advanceStoryOnCatch(save, zoneId, catchResult) {
  const story = ensureStoryProgress(save);
  const ch = STORY_CHAPTERS.find((c) => c.zoneId === zoneId);
  if (!ch) return null;
  const st = story[zoneId];
  if (st.completed) return null;
  const stage = ch.stages[st.stageIdx];
  if (!stage) {
    st.completed = true;
    return null;
  }
  const fish = catchResult?.fish;
  if (!fish || fish.isJunk || catchResult.isTreasure) return null;

  let hit = false;
  if (stage.kind === 'zone_catch') hit = true;
  else if (stage.kind === 'zone_rare') {
    hit = ['rare', 'epic', 'legendary'].includes(fish.rarity) || Boolean(catchResult.variant);
  } else if (stage.kind === 'zone_heavy') {
    hit = (catchResult.weightKg || 0) >= (stage.heavyKg || 3);
  } else if (stage.kind === 'zone_boss_or_heavy') {
    hit = Boolean(catchResult.isBoss) || (catchResult.weightKg || 0) >= (stage.heavyKg || 10);
  }

  if (!hit) return null;
  st.progress = Math.min(stage.target, (st.progress || 0) + 1);
  return { chapter: ch, stage, readyToClaim: st.progress >= stage.target };
}

export function claimStoryStageReward(save, zoneId) {
  const story = ensureStoryProgress(save);
  const ch = STORY_CHAPTERS.find((c) => c.zoneId === zoneId);
  if (!ch) return { ok: false };
  const st = story[zoneId];
  if (st.completed) return { ok: false };
  const stage = ch.stages[st.stageIdx];
  if (!stage || (st.progress || 0) < stage.target) return { ok: false };

  save.coins += stage.rewardCoins;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + stage.rewardCoins;
  if (stage.bonusShard) {
    save.relicShards = Math.min(5, (save.relicShards || 0) + stage.bonusShard);
  }
  st.stageIdx += 1;
  st.progress = 0;
  if (st.stageIdx >= ch.stages.length) {
    st.completed = true;
  }
  return { ok: true, chapter: ch, stage, chapterFinished: st.completed };
}

// ============================================================================
// 9. SERVER / SOLO RAID BOSS & 3×3 FISH BINGO
// ============================================================================
export const RAID_BOSSES = Object.freeze([
  { id: 'raid_kraken', name: 'Kraken Hố Đen Đại Dương', icon: '🐙', maxHp: 600, rewardCoins: 1800, rewardXp: 900, color: '#a855f7' },
  { id: 'raid_megalodon', name: 'Megalodon Cổ Đại', icon: '🦈', maxHp: 750, rewardCoins: 2400, rewardXp: 1150, color: '#ef4444' },
  { id: 'raid_dragon', name: 'Thủy Long Vô Cực', icon: '🐉', maxHp: 900, rewardCoins: 3000, rewardXp: 1450, color: '#f59e0b' },
]);

export function createRaidBossEvent(zoneId = null, durationSec = 240) {
  const boss = RAID_BOSSES[Math.floor(Math.random() * RAID_BOSSES.length)];
  const z = zoneId && ZONES_BY_ID[zoneId] ? ZONES_BY_ID[zoneId] : ZONES[Math.floor(Math.random() * ZONES.length)];
  return {
    id: `raid_${Date.now()}`,
    bossId: boss.id,
    name: boss.name,
    icon: boss.icon,
    color: boss.color,
    zoneId: z.id,
    zoneName: z.name,
    hp: boss.maxHp,
    maxHp: boss.maxHp,
    rewardCoins: boss.rewardCoins,
    rewardXp: boss.rewardXp,
    vortex: { wx: 0.36 + Math.random() * 0.28, wy: 0.24 + Math.random() * 0.24, radius: 0.14 },
    contributors: {}, // playerName -> damage
    startedAt: Date.now(),
    endsAt: Date.now() + durationSec * 1000,
    defeated: false,
  };
}

export function createBingoGame(zoneId = 'calm_lake') {
  const zoneFish = getFishForZone(zoneId).filter((f) => !f.isJunk);
  const pool = [...zoneFish];
  // Pad with general species if zone has fewer than 9 distinct fish
  for (const f of FISH_DATA) {
    if (pool.length >= 12) break;
    if (!f.isJunk && !pool.some((p) => p.id === f.id)) pool.push(f);
  }
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const cells = pool.slice(0, 9).map((f, idx) => ({
    idx,
    fishId: f.id,
    name: f.name,
    rarity: f.rarity,
    marked: false,
  }));
  return {
    id: `bingo_${Date.now()}`,
    zoneId,
    zoneName: ZONES_BY_ID[zoneId]?.name || 'Hồ Câu',
    cells,
    startedAt: Date.now(),
    won: false,
    winnerName: null,
    rewardCoins: 1200,
    rewardXp: 650,
  };
}

const BINGO_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
  [0, 4, 8], [2, 4, 6],            // diags
];

export function markBingoCatch(bingo, fishId, playerName = 'Bạn') {
  if (!bingo || bingo.won || !fishId) return { matched: false, won: false };
  const cell = bingo.cells.find((c) => c.fishId === fishId && !c.marked);
  if (!cell) return { matched: false, won: false };
  cell.marked = true;
  cell.markedBy = playerName;
  const line = BINGO_LINES.find((tri) => tri.every((i) => bingo.cells[i]?.marked));
  if (line) {
    bingo.won = true;
    bingo.winLine = line;
    bingo.winnerName = playerName;
    return { matched: true, won: true, cell, winLine: line };
  }
  return { matched: true, won: false, cell };
}

// ============================================================================
// 10. PHOTO FILTERS & PROCEDURAL RADIO STATIONS
// ============================================================================
export const PHOTO_FILTERS = Object.freeze([
  { id: 'none', name: 'Chuẩn 4K', css: 'none' },
  { id: 'sunset', name: '🌅 Hoàng Hôn Phim', css: 'contrast(1.12) saturate(1.32) sepia(0.22) hue-rotate(-8deg)' },
  { id: 'mystic', name: '🌙 Đêm Huyền Ảo', css: 'contrast(1.18) saturate(1.24) hue-rotate(14deg) brightness(0.96)' },
  { id: 'vintage', name: '🎞️ Phim Cổ Điển', css: 'contrast(1.06) sepia(0.38) saturate(0.92) brightness(1.02)' },
  { id: 'vivid', name: '✨ Sống Động HDR', css: 'contrast(1.16) saturate(1.42) brightness(1.04)' },
  { id: 'noir', name: '🖤 Nghệ Thuật B&W', css: 'grayscale(1) contrast(1.28) brightness(1.02)' },
]);

export const RADIO_STATIONS = Object.freeze([
  { id: 'off', name: 'Tắt Radio', icon: '🔇' },
  { id: 'lofi', name: 'Lo-fi Chill Bờ Hồ', icon: '🎧' },
  { id: 'acoustic', name: 'Guitar Mộc Hoàng Hôn', icon: '🎸' },
  { id: 'nature', name: 'Thiên Nhiên & Chuông Gió', icon: '🌊' },
]);

export function rollTrapCatch(trapTypeId, rand = Math.random) {
  const trap = TRAP_TYPE_BY_ID[trapTypeId] || TRAP_TYPES[0];
  const tierIdx = TRAP_TYPES.findIndex((t) => t.id === trap.id);
  const eligible = CRUSTACEAN_CATCHES.filter((c) => c.minTier <= Math.max(0, tierIdx));
  const weights = eligible.map((c, idx) => {
    const baseW = [44, 30, 18, 9, 4][idx] || 6;
    return idx >= 2 ? baseW * trap.rareMult : baseW;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < eligible.length; i++) {
    r -= weights[i];
    if (r <= 0) return { ...eligible[i] };
  }
  return { ...eligible[0] };
}

export function computeBoatOffshoreMetrics(boatPos) {
  const active = Boolean(boatPos?.active);
  if (!active) return { active: false, offshoreDepth: 0, rareMult: 1, castBonus: 0 };
  // boatPos.z runs from +1.5 (near pier) out to -18.5 (deep mid-lake!)
  const offshoreDepth = clamp((-boatPos.z) / 18.0, 0, 1);
  const boat = BOAT_BY_ID[boatPos.boatId] || BOATS[1];
  return {
    active: true,
    offshoreDepth,
    rareMult: 1 + boat.rareBonus * (0.45 + 0.55 * offshoreDepth),
    castBonus: boat.castBonus,
  };
}
