/**
 * Extended Gameplay & Progression Systems:
 * 1. Keepnet (Rọng giữ cá) + Dynamic Fish Market (Chợ cá biến động giá) + Catch & Release
 * 2. Gear Durability (Độ bền Cần/Dây) & Quick Maintenance/Repair
 * 3. Depth Rig & Lure Mode (Nổi / Lửng / Đáy / Lure Rê)
 * 4. Daily Quests / Fishing Bounties (Nhiệm vụ ngày)
 * 5. Personal Aquarium Showcase (Bể cá trưng bày, tối đa 8 con)
 * 6. Angler Skill Tree (4 nhánh kỹ năng) & Unlockable Titles (Danh hiệu)
 */

import { RARITY_META } from '../config/constants.js?v=21';
import { FISH_BY_ID } from '../config/fishData.js?v=21';
import { getFishDiet } from '../config/fishDataExtra.js?v=21';
import { BOSS_BY_ID } from './expansionSystems.js?v=21';
import { NIGHT_SQUID_SPECIES, TANK_THEME_BY_ID, ensureMiniAquarium } from './v3Systems.js?v=21';

const SQUID_BY_ID = Object.fromEntries(NIGHT_SQUID_SPECIES.map((s) => [s.id, s]));
const lookupSpecies = (id) => FISH_BY_ID[id] || BOSS_BY_ID[id] || SQUID_BY_ID[id];

export const KEEPNET_MAX = 12;
export const AQUARIUM_MAX = 8;

export const RIG_MODES = Object.freeze([
  { id: 'surface', label: 'Phao nổi', short: '🎈 Nổi', icon: '🎈', depthOffset: -0.26, isLure: false, desc: 'Thả lưỡi nông sát mặt nước — chuyên cá tầng mặt.' },
  { id: 'mid',     label: 'Phao lửng', short: '⚓ Lửng', icon: '⚓', depthOffset: 0.0,   isLure: false, desc: 'Độ sâu cân bằng theo đúng tầm quăng.' },
  { id: 'bottom',  label: 'Câu đáy',   short: '🪨 Đáy',  icon: '🪨', depthOffset: 0.28,  isLure: false, desc: 'Thả chì chạm đáy hồ — dễ gặp cá đáy & cá khủng.' },
  { id: 'lure',    label: 'Rê Lure',   short: '🪝 Lure', icon: '🪝', depthOffset: 0.04,  isLure: true,  desc: 'Giữ chuột rê mồi liên tục — +80% hút cá săn mồi!' },
]);

export const RIG_BY_ID = Object.fromEntries(RIG_MODES.map((r) => [r.id, r]));

export const SKILL_BRANCHES = Object.freeze([
  {
    id: 'reflex',
    icon: '⚡',
    name: 'Phản xạ đóng cá',
    maxLevel: 5,
    desc: '+0.12s cửa sổ đóng cá & +4% độ rộng vùng Nhịp kéo mỗi cấp',
  },
  {
    id: 'rhythm',
    icon: '🎯',
    name: 'Bậc thầy Nhịp kéo',
    maxLevel: 5,
    desc: '+14% lực kéo bứt tốc & rút thể lực cá khi bấm trúng Nhịp kéo mỗi cấp',
  },
  {
    id: 'endurance',
    icon: '💪',
    name: 'Sức bền Cần thủ',
    maxLevel: 5,
    desc: 'Giảm 12% hao đói/khát/thể lực & giảm 10% hao mòn dây mỗi cấp',
  },
  {
    id: 'fortune',
    icon: '🍀',
    name: 'May mắn & Thương lái',
    maxLevel: 5,
    desc: '+6% giá bán cá & +5% tỷ lệ cá hiếm mỗi cấp',
  },
]);

export const TITLES = Object.freeze([
  { id: 'novice',     label: '🎣 Tân Thủ Bờ Hồ',       cond: () => true, desc: 'Danh hiệu khởi đầu của mọi cần thủ.' },
  { id: 'rhythm_ace', label: '⚡ Sát Thủ Nhịp Kéo',    cond: (s) => (s.stats?.rhythmPerfects || 0) >= 3, desc: 'Đạt ít nhất 3 lần Nhịp kéo hoàn hảo.' },
  { id: 'guardian',   label: '🌊 Người Bảo Vệ Hồ',     cond: (s) => (s.stats?.totalReleased || 0) >= 3, desc: 'Thả ít nhất 3 con cá về lại tự nhiên.' },
  { id: 'hunter',     label: '🐉 Thợ Săn Huyền Thoại', cond: (s) => Object.keys(s.journal || {}).some((id) => FISH_BY_ID[id]?.rarity === 'Legendary'), desc: 'Câu được ít nhất 1 loài cá Huyền thoại.' },
  { id: 'scholar',    label: '📖 Nhà Sinh Học Hồ Câu', cond: (s) => Object.keys(s.journal || {}).length >= 15, desc: 'Khám phá từ 15 loài cá trở lên trong Sổ tay.' },
  { id: 'tycoon',     label: '👑 Đại Gia Chợ Cá',      cond: (s) => (s.stats?.totalCoinsEarned || 0) >= 2000, desc: 'Tích lũy tổng thu nhập từ 2.000 xu.' },
  { id: 'champion',   label: '🏆 Vô Địch Giải Đấu',    cond: (s) => (s.stats?.tournamentsWon || 0) >= 1, desc: 'Giành hạng Nhất một Giải đấu câu cá trong phòng.' },
]);

export const TITLES_BY_ID = Object.fromEntries(TITLES.map((t) => [t.id, t]));

/** Returns aggregated numeric bonuses from the player's Skill Tree. */
export function getSkillBonuses(save) {
  const sk = save?.skills || {};
  const reflex = Math.max(0, Math.min(5, sk.reflex || 0));
  const rhythm = Math.max(0, Math.min(5, sk.rhythm || 0));
  const endurance = Math.max(0, Math.min(5, sk.endurance || 0));
  const fortune = Math.max(0, Math.min(5, sk.fortune || 0));
  return {
    hookWindowBonus: reflex * 0.12,
    rhythmZoneBonus: reflex * 0.035,
    rhythmPowerMult: 1 + rhythm * 0.14,
    needDrainMult: Math.max(0.4, 1 - endurance * 0.12),
    wearMult: Math.max(0.45, 1 - endurance * 0.1),
    coinMult: 1 + fortune * 0.06,
    luckBoost: fortune * 0.05,
  };
}

export function upgradeSkill(save, branchId) {
  const branch = SKILL_BRANCHES.find((b) => b.id === branchId);
  if (!branch) return { ok: false, reason: 'Kỹ năng không hợp lệ.' };
  if (!save.skills || typeof save.skills !== 'object') save.skills = {};
  const cur = save.skills[branchId] || 0;
  const pts = save.skillPoints || 0;
  if (cur >= branch.maxLevel) return { ok: false, reason: 'Đã đạt cấp tối đa!' };
  if (pts <= 0) return { ok: false, reason: 'Chưa có điểm kỹ năng (lên cấp để nhận điểm)!' };
  save.skills[branchId] = cur + 1;
  save.skillPoints = pts - 1;
  return { ok: true, level: cur + 1 };
}

/** Checks & unlocks any newly earned Titles. Returns array of newly unlocked title objects. */
export function syncUnlockedTitles(save) {
  if (!Array.isArray(save.unlockedTitles)) save.unlockedTitles = ['novice'];
  const newly = [];
  for (const t of TITLES) {
    if (!save.unlockedTitles.includes(t.id) && t.cond(save)) {
      save.unlockedTitles.push(t.id);
      newly.push(t);
    }
  }
  if (!save.activeTitle || !TITLES_BY_ID[save.activeTitle]) save.activeTitle = 'novice';
  return newly;
}

export function getActiveTitleLabel(save) {
  return TITLES_BY_ID[save?.activeTitle]?.label || '';
}

// ============================================================================
// Dynamic Fish Market (prices shift smoothly by time slot + market seed)
// ============================================================================
const MARKET_BUCKETS = [
  { id: 'predator',  label: 'Cá săn mồi',  icon: '🦈' },
  { id: 'bottom',    label: 'Cá tầng đáy', icon: '🪨' },
  { id: 'omnivore',  label: 'Cá ăn tạp',   icon: '🐟' },
  { id: 'herbivore', label: 'Cá ăn thực vật', icon: '🌿' },
  { id: 'rare_plus', label: 'Hàng Hiếm+',  icon: '💎' },
];

function seededNoise(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Computes deterministic fluctuating market multipliers (0.82x .. 1.45x)
 * updating every 30 in-game minutes (15 real min) or synced by server marketSlot!
 */
export function getMarketSnapshot(timeHours = 8, marketSeed = 1) {
  const slot = Math.floor((Number(timeHours) || 0) * 2) + (Number(marketSeed) || 1) * 17;
  const multipliers = {};
  const trends = [];
  MARKET_BUCKETS.forEach((b, i) => {
    const u = seededNoise(slot * 31 + i * 13 + 7);
    // 0.85 .. 1.45, biased slightly positive so checking the market feels rewarding!
    const mult = Number((0.85 + u * 0.60).toFixed(2));
    multipliers[b.id] = mult;
    trends.push({
      ...b,
      mult,
      pct: Math.round((mult - 1) * 100),
      hot: mult >= 1.22,
      low: mult <= 0.94,
    });
  });
  return { slot, multipliers, trends };
}

export function getMarketPrice(catchEntry, save, timeHours = 8, marketSeed = 1) {
  const fish = catchEntry.fish || lookupSpecies(catchEntry.fishId);
  const baseCoins = Math.max(1, Number(catchEntry.valueCoins) || fish?.baseValue || 10);
  if (!fish || fish.isJunk) return { price: baseCoins, mult: 1.0, pct: 0 };

  const snap = getMarketSnapshot(timeHours, marketSeed);
  const diet = getFishDiet(fish);
  const tier = RARITY_META[fish.rarity]?.tierIndex ?? 0;
  let m = snap.multipliers[diet] ?? 1.0;
  if (tier >= 2) {
    m = (m + (snap.multipliers.rare_plus ?? 1.0)) * 0.5;
  }
  const skillCoinMult = getSkillBonuses(save).coinMult;
  const price = Math.max(1, Math.round(baseCoins * m * skillCoinMult));
  return { price, mult: Number(m.toFixed(2)), pct: Math.round((m - 1) * 100) };
}

// ============================================================================
// Keepnet & Personal Aquarium helpers
// ============================================================================
export function addCatchToKeepnet(save, catchResult) {
  if (!Array.isArray(save.keepnet)) save.keepnet = [];
  if (save.keepnet.length >= KEEPNET_MAX) return { ok: false, reason: `Rọng cá đã đầy (${KEEPNET_MAX}/${KEEPNET_MAX})! Hãy bán bớt hoặc chuyển vào Bể cá.` };
  const entry = {
    uid: `k_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    fishId: catchResult.fish.id,
    name: catchResult.fish.name,
    rarity: catchResult.fish.rarity,
    sizeCm: catchResult.sizeCm,
    weightKg: catchResult.weightKg,
    valueCoins: catchResult.valueCoins,
    isTrophy: Boolean(catchResult.isTrophy),
    variant: catchResult.variant || null,
    caughtAt: Date.now(),
  };
  save.keepnet.push(entry);
  return { ok: true, entry };
}

export function sellKeepnetItem(save, uid, timeHours = 8, marketSeed = 1) {
  if (!Array.isArray(save.keepnet)) return { ok: false, coins: 0 };
  const idx = save.keepnet.findIndex((e) => e.uid === uid);
  if (idx < 0) return { ok: false, coins: 0 };
  const [entry] = save.keepnet.splice(idx, 1);
  const quote = getMarketPrice(entry, save, timeHours, marketSeed);
  save.coins += quote.price;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + quote.price;
  return { ok: true, entry, coins: quote.price, pct: quote.pct };
}

export function sellAllKeepnet(save, timeHours = 8, marketSeed = 1) {
  if (!Array.isArray(save.keepnet) || save.keepnet.length === 0) return { count: 0, coins: 0 };
  let totalCoins = 0;
  const count = save.keepnet.length;
  for (const entry of save.keepnet) {
    totalCoins += getMarketPrice(entry, save, timeHours, marketSeed).price;
  }
  save.keepnet = [];
  save.coins += totalCoins;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + totalCoins;
  return { count, coins: totalCoins };
}

export function addFishToAquarium(save, spec, targetTankId = null) {
  const ma = ensureMiniAquarium(save);
  const tid = targetTankId && ma.unlockedTanks.includes(targetTankId) ? targetTankId : ma.activeTank || 'freshwater';
  const list = ma.tanks[tid] || (ma.tanks[tid] = []);
  const cap = TANK_THEME_BY_ID[tid]?.capacity || AQUARIUM_MAX;
  if (list.length >= cap) {
    return { ok: false, reason: `Bể cá đã đầy (${cap}/${cap})! Hãy bán, ăn, thả bớt hoặc đổi sang bể khác.` };
  }
  const fishId = spec.fishId || spec.fish?.id;
  const fish = lookupSpecies(fishId);
  if (!fish || fish.isJunk) return { ok: false, reason: 'Không thể trưng bày rác trong bể cá!' };
  const tankEntry = {
    uid: spec.uid || `aq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    fishId: fish.id,
    name: fish.name,
    rarity: fish.rarity,
    sizeCm: spec.sizeCm,
    weightKg: spec.weightKg,
    valueCoins: Math.max(1, Math.round(Number(spec.valueCoins) || fish.baseValue || 10)),
    isTrophy: Boolean(spec.isTrophy),
    variant: spec.variant || null,
    growthPct: Number(spec.growthPct || 0),
    addedAt: Date.now(),
  };
  list.push(tankEntry);
  if (tid === 'freshwater') save.aquarium = list;
  return { ok: true, entry: tankEntry, tankId: tid };
}

export function moveKeepnetToAquarium(save, uid, targetTankId = null) {
  if (!Array.isArray(save.keepnet)) return { ok: false, reason: 'Rọng trống.' };
  const idx = save.keepnet.findIndex((e) => e.uid === uid);
  if (idx < 0) return { ok: false, reason: 'Không tìm thấy cá trong rọng.' };
  const res = addFishToAquarium(save, save.keepnet[idx], targetTankId);
  if (!res.ok) return res;
  save.keepnet.splice(idx, 1);
  return res;
}

export function sellAquariumItem(save, uid, timeHours = 8, marketSeed = 1, tankId = null) {
  const ma = ensureMiniAquarium(save);
  const searchIds = tankId ? [tankId] : Object.keys(ma.tanks);
  for (const tid of searchIds) {
    const list = ma.tanks[tid] || [];
    const idx = list.findIndex((e) => e.uid === uid);
    if (idx >= 0) {
      const [entry] = list.splice(idx, 1);
      if (tid === 'freshwater') save.aquarium = list;
      const quote = getMarketPrice(entry, save, timeHours, marketSeed);
      save.coins += quote.price;
      save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + quote.price;
      return { ok: true, entry, coins: quote.price, pct: quote.pct, tankId: tid };
    }
  }
  return { ok: false, coins: 0 };
}

export function removeFishFromAquarium(save, uid, tankId = null) {
  const ma = ensureMiniAquarium(save);
  const searchIds = tankId ? [tankId] : Object.keys(ma.tanks);
  for (const tid of searchIds) {
    const list = ma.tanks[tid] || [];
    const idx = list.findIndex((e) => e.uid === uid);
    if (idx >= 0) {
      list.splice(idx, 1);
      if (tid === 'freshwater') save.aquarium = list;
      return true;
    }
  }
  return false;
}

// ============================================================================
// Gear Durability & Quick Maintenance
// ============================================================================
export function ensureDurability(save) {
  if (!save.durability || typeof save.durability !== 'object') {
    save.durability = { rod: 100, line: 100 };
  }
  if (!Number.isFinite(save.durability.rod)) save.durability.rod = 100;
  if (!Number.isFinite(save.durability.line)) save.durability.line = 100;
  return save.durability;
}

/** Applies gentle wear after a fish fight; tougher fights & high tension cause slightly more wear. */
export function applyFightDurabilityWear(save, { weightKg = 1, rarity = 'Common', peakTension = 0.5, snapped = false }) {
  const dur = ensureDurability(save);
  const wearMult = getSkillBonuses(save).wearMult;
  const tier = RARITY_META[rarity]?.tierIndex ?? 0;
  const heavyFactor = Math.min(2.4, 0.7 + Math.log10(Math.max(1, weightKg + 1)) * 0.9);
  const rodLoss = (0.7 + tier * 0.55 + (peakTension > 0.78 ? 0.9 : 0)) * heavyFactor * wearMult;
  const lineLoss = (1.1 + tier * 0.75 + (peakTension > 0.78 ? 1.5 : 0) + (snapped ? 5 : 0)) * heavyFactor * wearMult;
  dur.rod = Math.max(5, Number((dur.rod - rodLoss).toFixed(1)));
  dur.line = Math.max(5, Number((dur.line - lineLoss).toFixed(1)));
  return dur;
}

export function getDurabilityPenalty(save) {
  const dur = ensureDurability(save);
  const rodMult = dur.rod < 25 ? 0.84 + (dur.rod / 25) * 0.16 : 1.0;
  const lineMult = dur.line < 25 ? 0.78 + (dur.line / 25) * 0.22 : 1.0;
  return {
    rod: dur.rod,
    line: dur.line,
    rodMult,
    lineMult,
    needsRepair: dur.rod < 35 || dur.line < 35,
    critical: dur.rod < 25 || dur.line < 25,
  };
}

export function getRepairCost(save) {
  const dur = ensureDurability(save);
  const missing = Math.max(0, 100 - dur.rod) + Math.max(0, 100 - dur.line);
  if (missing < 2) return 0;
  return Math.max(4, Math.round(missing * 0.28));
}

export function repairGear(save) {
  const cost = getRepairCost(save);
  if (cost <= 0) return { ok: false, cost: 0, reason: 'Trang bị vẫn còn rất mới (100%)!' };
  if (save.coins < cost) return { ok: false, cost, reason: `Không đủ xu sửa chữa (cần ${cost} xu)!` };
  save.coins -= cost;
  save.durability = { rod: 100, line: 100 };
  return { ok: true, cost };
}

// ============================================================================
// Daily Quests / Fishing Contracts ("Nhiệm vụ ngày & Hợp đồng câu cá")
// ============================================================================
const QUEST_TEMPLATES = [
  { id: 'catch_any_3',    icon: '🎣', title: 'Khởi động bờ hồ',       desc: 'Câu thành công 3 con cá bất kỳ',              type: 'catch',          target: 3, rewardCoins: 55,  rewardXp: 45,  bonusBait: 'bait_shrimp', bonusQty: 3 },
  { id: 'catch_heavy_1',  icon: '⚖️', title: 'Săn hàng cỡ lớn',        desc: 'Câu 1 con cá nặng từ 2.0 kg trở lên',        type: 'catch_heavy',    target: 1, minKg: 2.0, rewardCoins: 95, rewardXp: 75, bonusBait: 'bait_squid', bonusQty: 2 },
  { id: 'catch_rare_1',   icon: '💎', title: 'Thợ săn cá quý',         desc: 'Câu 1 con cá hạng Ít gặp trở lên',           type: 'catch_uncommon', target: 1, rewardCoins: 80,  rewardXp: 65,  bonusBait: 'bait_minnow', bonusQty: 3 },
  { id: 'rhythm_perf_2',  icon: '⚡', title: 'Nhịp kéo điêu luyện',    desc: 'Bấm trúng 2 lần Nhịp kéo Hoàn hảo',          type: 'rhythm_perfect', target: 2, rewardCoins: 85,  rewardXp: 70,  bonusBait: 'bait_worm', bonusQty: 5 },
  { id: 'release_1',      icon: '🌊', title: 'Bảo tồn sinh thái',      desc: 'Thả 1 con cá về lại hồ sau khi câu',         type: 'release',        target: 1, rewardCoins: 65,  rewardXp: 85,  bonusBait: 'bait_shrimp', bonusQty: 3 },
  { id: 'nest_1',         icon: '🌾', title: 'Nghệ nhân thả thính',    desc: 'Thả 1 ổ thính xuống mặt nước',               type: 'nest',           target: 1, rewardCoins: 50,  rewardXp: 40,  bonusBait: 'bait_worm', bonusQty: 4 },
  { id: 'catch_night_1',  icon: '🌙', title: 'Cần thủ xuyên màn đêm',  desc: 'Câu 1 con cá vào Hoàng hôn hoặc Ban đêm',    type: 'catch_night',    target: 1, rewardCoins: 110, rewardXp: 90,  bonusBait: 'bait_golden', bonusQty: 1 },
  { id: 'market_sell_1',  icon: '🧺', title: 'Thương lái sành sỏi',    desc: 'Bán cá từ Rọng cá tại Chợ cá',               type: 'market_sell',    target: 1, rewardCoins: 70,  rewardXp: 55,  bonusBait: 'bait_shrimp', bonusQty: 3 },
];

export function generateDailyQuests(seedOffset = 0) {
  const dayKey = new Date().toISOString().slice(0, 10);
  const pool = [...QUEST_TEMPLATES];
  const picked = [];
  let s = dayKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 19, 17 + seedOffset * 97);
  while (picked.length < 3 && pool.length > 0) {
    s = (s * 16807) % 2147483647;
    const idx = s % pool.length;
    const tpl = pool.splice(idx, 1)[0];
    picked.push({ ...tpl, progress: 0, claimed: false });
  }
  return { dayKey, refreshCount: seedOffset, items: picked };
}

export function ensureDailyQuests(save) {
  const today = new Date().toISOString().slice(0, 10);
  if (!save.quests || !Array.isArray(save.quests.items) || save.quests.items.length === 0 || save.quests.dayKey !== today) {
    save.quests = generateDailyQuests(0);
  }
  return save.quests;
}

/** Updates matching daily quests on gameplay events. Returns newly completed quests! */
export function advanceQuests(save, eventType, payload = {}) {
  const qState = ensureDailyQuests(save);
  const completedNow = [];
  for (const q of qState.items) {
    if (q.claimed || q.progress >= q.target) continue;
    let inc = 0;
    if (eventType === 'catch' && !payload.isJunk) {
      if (q.type === 'catch') inc = 1;
      else if (q.type === 'catch_heavy' && (payload.weightKg || 0) >= (q.minKg || 2)) inc = 1;
      else if (q.type === 'catch_uncommon' && (RARITY_META[payload.rarity]?.tierIndex ?? 0) >= 1) inc = 1;
      else if (q.type === 'catch_night' && (payload.period === 'dusk' || payload.period === 'night')) inc = 1;
    } else if (eventType === q.type) {
      inc = 1;
    }
    if (inc > 0) {
      q.progress = Math.min(q.target, q.progress + inc);
      if (q.progress >= q.target) completedNow.push(q);
    }
  }
  return completedNow;
}

export function claimQuestReward(save, questId) {
  const qState = ensureDailyQuests(save);
  const q = qState.items.find((x) => x.id === questId);
  if (!q || q.claimed || q.progress < q.target) return { ok: false };
  q.claimed = true;
  save.coins += q.rewardCoins;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + q.rewardCoins;
  if (q.bonusBait && q.bonusQty) {
    save.baitStock[q.bonusBait] = (save.baitStock[q.bonusBait] || 0) + q.bonusQty;
  }
  return { ok: true, quest: q };
}

export function rerollDailyQuests(save) {
  const cur = ensureDailyQuests(save);
  const allClaimed = cur.items.every((q) => q.claimed);
  if (!allClaimed) return { ok: false, reason: 'Hãy hoàn thành & nhận hết 3 hợp đồng hiện tại trước khi nhận đợt mới!' };
  save.quests = generateDailyQuests((cur.refreshCount || 0) + 1);
  return { ok: true, quests: save.quests };
}

export function hasClaimableQuests(save) {
  const qState = ensureDailyQuests(save);
  return qState.items.some((q) => !q.claimed && q.progress >= q.target);
}
