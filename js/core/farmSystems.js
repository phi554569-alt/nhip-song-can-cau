/**
 * Nhịp Sóng Cần Câu — Core 3D VAC Farm Simulation, Economy & Orders Engine:
 * - Self-contained pure JS logic (runs seamlessly both inside the 3D Farm World & in the background while fishing!)
 * - Offline catch-up simulation (up to 2 hours)
 * - 3D live animal wandering kinematics constrained to each species' pen / duck pond / pasture
 * - Crop growth, weather auto-watering, multi-cut regrowth, Windmill +30% boost, Beehive strawberry synergy
 * - Breeding with Rare Mutant variants (Phoenix Chicken, Strawberry Cow, Fortune Pig, Golden Sheep, etc.)
 * - VAC cross-loop: Fish -> Fish-Meal Feed, Farm -> VIP Vermicompost Bait, Fermented Nest & VIP Meals
 * - Dynamic Seasonal Farm Market & 3 Delivery Orders
 */

import {
  FARM_ALL_ITEMS_BY_ID,
  FARM_ANIMALS,
  FARM_ANIMAL_BY_ID,
  FARM_AUTOMATION_BY_ID,
  FARM_BUILDINGS,
  FARM_BUILDING_BY_ID,
  FARM_CROPS,
  FARM_CROP_BY_ID,
  FARM_PEN_BOUNDS,
  FARM_PLOT_COORDS,
  FARM_PRODUCTS,
  FARM_PRODUCT_BY_ID,
  FARM_RECIPE_BY_ID,
} from '../config/farmData.js?v=21';
import { FISH_BY_ID } from '../config/fishData.js?v=21';
import { grantExperience } from './storage.js?v=21';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

let _uidSeq = 1;
function makeUid(prefix = 'fa') {
  _uidSeq = (_uidSeq + 1) % 999999;
  return `${prefix}_${Date.now().toString(36)}_${_uidSeq.toString(36)}`;
}

function randomPointInPen(penId) {
  const b = FARM_PEN_BOUNDS[penId] || FARM_PEN_BOUNDS.coop;
  const pad = 1.1;
  return {
    x: b.minX + pad + Math.random() * Math.max(0.5, b.maxX - b.minX - pad * 2),
    z: b.minZ + pad + Math.random() * Math.max(0.5, b.maxZ - b.minZ - pad * 2),
  };
}

export function createFarmAnimalInstance(speciesId, { stage = 0, mutant = false, name = null } = {}) {
  const spec = FARM_ANIMAL_BY_ID[speciesId];
  if (!spec) return null;
  const pt = randomPointInPen(spec.pen);
  return {
    uid: makeUid('ani'),
    speciesId: spec.id,
    name: name || (mutant ? spec.mutantName : spec.name),
    stage, // 0 = Baby, 1 = Adult, 2 = Trophy
    growthSec: stage >= 2 ? spec.growSec * 2 : stage === 1 ? spec.growSec : 0,
    hunger: spec.noHunger ? 100 : 88,
    affection: stage >= 1 ? 25 : 10, // 0..100
    mutant: Boolean(mutant),
    fishFeedBoostSec: 0,
    produceTimer: stage >= 1 ? spec.produceSec * 0.45 : 0,
    readyProduct: null, // { itemId, qty, goldStar }
    lastPetAt: 0,
    // 3D live wandering state
    x: pt.x,
    z: pt.z,
    targetX: pt.x,
    targetZ: pt.z,
    rotY: Math.random() * Math.PI * 2,
    walkPhase: Math.random() * Math.PI * 2,
    moveState: 'idle', // 'idle' | 'walk' | 'eat'
    stateTimer: 1.5 + Math.random() * 3.5,
  };
}

function generateDeliveryOrders(seed = Date.now()) {
  const pool = [
    {
      title: 'Đơn Bữa Sáng Quán Ven Hồ',
      icon: '🍳',
      reqs: { prod_egg: 3, crop_wheat: 3 },
      rewardCoins: 680,
      rewardXp: 75,
    },
    {
      title: 'Xưởng Bánh Ngọt Thành Phố',
      icon: '🍰',
      reqs: { prod_milk: 2, prod_egg: 2, crop_strawberry: 2 },
      rewardCoins: 1180,
      rewardXp: 115,
    },
    {
      title: 'Nhà Hàng Nấm Truffle 5 Sao',
      icon: '🍄',
      reqs: { prod_truffle: 2, prod_butter: 1 },
      rewardCoins: 1850,
      rewardXp: 160,
    },
    {
      title: 'Đơn Tiệc Nướng Nông Trại',
      icon: '🧀',
      reqs: { prod_cheese: 1, crop_corn: 3, crop_carrot: 2 },
      rewardCoins: 1280,
      rewardXp: 120,
    },
    {
      title: 'Xưởng Dệt Len Mùa Đông',
      icon: '🧶',
      reqs: { prod_wool: 2, prod_goat_milk: 2 },
      rewardCoins: 1520,
      rewardXp: 140,
    },
    {
      title: 'Đơn Trà Mật Ong & Dâu Tây',
      icon: '🍯',
      reqs: { prod_honey: 2, crop_strawberry: 3 },
      rewardCoins: 1360,
      rewardXp: 130,
    },
    {
      title: 'Đơn Trứng Vịt & Cỏ Tươi',
      icon: '🦆',
      reqs: { prod_duck_egg: 3, crop_grass: 4 },
      rewardCoins: 920,
      rewardXp: 95,
    },
    {
      title: 'Combo Sữa Dâu & Phô Mai VIP',
      icon: '🍓',
      reqs: { prod_strawberry_milk: 1, prod_cheese: 1 },
      rewardCoins: 1920,
      rewardXp: 175,
    },
  ];
  const chosen = [];
  const used = new Set();
  let h = Math.abs(Math.floor(seed)) || 1337;
  for (let i = 0; i < 3; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    let idx = h % pool.length;
    while (used.has(idx)) idx = (idx + 1) % pool.length;
    used.add(idx);
    const tpl = pool[idx];
    chosen.push({
      id: `ord_${i}_${h.toString(36)}`,
      title: tpl.title,
      icon: tpl.icon,
      reqs: { ...tpl.reqs },
      rewardCoins: tpl.rewardCoins,
      rewardXp: tpl.rewardXp,
      completed: false,
    });
  }
  return chosen;
}

export function createDefaultFarmState() {
  const starterPlots = FARM_PLOT_COORDS.map((c, idx) => ({
    idx,
    x: c.x,
    z: c.z,
    cropId: idx < 2 ? 'crop_wheat' : idx === 2 ? 'crop_grass' : null,
    growthSec: idx === 0 ? 32 : idx === 1 ? 18 : idx === 2 ? 12 : 0, // Plot 0 ready to harvest immediately!
    watered: idx < 3,
    cutsLeft: idx === 2 ? 3 : idx < 2 ? 1 : 0,
  }));

  const starterChicken = createFarmAnimalInstance('chicken', { stage: 1 });
  starterChicken.readyProduct = { itemId: 'prod_egg', qty: 1, goldStar: false }; // Ready to collect on first visit!
  const starterPig = createFarmAnimalInstance('pig', { stage: 1 });
  const starterCow = createFarmAnimalInstance('cow', { stage: 1 });

  return {
    buildings: { house: 1, coop: 1, pigsty: 1, barn: 1, garden: 1, apiary: 1 },
    automations: { auto_feeder: false, herd_dog: false, windmill: false },
    animals: [starterChicken, starterPig, starterCow],
    plots: starterPlots,
    seeds: {
      crop_wheat: 6,
      crop_grass: 4,
      crop_corn: 3,
      crop_carrot: 2,
      crop_strawberry: 1,
    },
    inventory: {
      crop_wheat: 5,
      crop_grass: 4,
      crop_corn: 3,
      farm_fish_feed: 2,
    },
    goldInventory: {}, // itemId -> count of ★ Gold Star (2.5x value!) products
    orders: generateDeliveryOrders(20261202),
    stats: {
      totalHarvested: 0,
      totalCollected: 0,
      totalOrdersDone: 0,
      totalCrafted: 0,
      mutantsBred: 0,
      farmCoinsEarned: 0,
    },
    lastTickAt: Date.now(),
  };
}

export function ensureFarmState(save) {
  if (!save) return null;
  if (!save.farm || typeof save.farm !== 'object') {
    save.farm = createDefaultFarmState();
    return save.farm;
  }
  const f = save.farm;
  if (!f.buildings) f.buildings = { house: 1, coop: 1, pigsty: 1, barn: 1, garden: 1, apiary: 1 };
  for (const b of FARM_BUILDINGS) {
    if (!Number.isFinite(f.buildings[b.id]) || f.buildings[b.id] < 1) f.buildings[b.id] = 1;
  }
  if (!f.automations) f.automations = { auto_feeder: false, herd_dog: false, windmill: false };
  if (!Array.isArray(f.animals)) f.animals = [];
  if (!Array.isArray(f.plots) || f.plots.length !== FARM_PLOT_COORDS.length) {
    const existing = Array.isArray(f.plots) ? f.plots : [];
    f.plots = FARM_PLOT_COORDS.map((c, idx) => ({
      idx,
      x: c.x,
      z: c.z,
      cropId: existing[idx]?.cropId || null,
      growthSec: existing[idx]?.growthSec || 0,
      watered: Boolean(existing[idx]?.watered),
      cutsLeft: existing[idx]?.cutsLeft || 0,
    }));
  } else {
    // Keep plot coordinates synced cleanly when layout upgrades
    for (let i = 0; i < FARM_PLOT_COORDS.length; i++) {
      f.plots[i].x = FARM_PLOT_COORDS[i].x;
      f.plots[i].z = FARM_PLOT_COORDS[i].z;
    }
  }
  if (!f.seeds || typeof f.seeds !== 'object') f.seeds = {};
  if (!f.inventory || typeof f.inventory !== 'object') f.inventory = {};
  if (!f.goldInventory || typeof f.goldInventory !== 'object') f.goldInventory = {};
  if (!Array.isArray(f.orders) || f.orders.length === 0) f.orders = generateDeliveryOrders(Date.now());
  if (!f.stats) {
    f.stats = { totalHarvested: 0, totalCollected: 0, totalOrdersDone: 0, totalCrafted: 0, mutantsBred: 0, farmCoinsEarned: 0 };
  }
  if (!Number.isFinite(f.lastTickAt)) f.lastTickAt = Date.now();
  return f;
}

export function getHouseBonuses(farm) {
  const lv = clamp(farm?.buildings?.house || 1, 1, 4);
  const spec = FARM_BUILDING_BY_ID.house;
  return {
    level: lv,
    tierName: spec?.tierNames?.[lv - 1] || 'Nhà Gỗ Mộc',
    sellBonus: [0, 0.12, 0.25, 0.4][lv - 1],
    affectionMult: [1.0, 1.1, 1.2, 1.35][lv - 1],
    goldBonus: [0, 0, 0.1, 0.2][lv - 1],
    mutantBonus: lv >= 4 ? 0.1 : 0,
  };
}

export function getGardenBonuses(farm) {
  const lv = clamp(farm?.buildings?.garden || 1, 1, 4);
  const spec = FARM_BUILDING_BY_ID.garden;
  return {
    level: lv,
    tierName: spec?.tierNames?.[lv - 1] || 'Luống Đất Mộc',
    plotCount: spec?.capacities?.[lv - 1] || 4,
    growMult: [1.0, 1.12, 1.25, 1.45][lv - 1],
    autoWater: lv >= 3,
    goldBonus: lv >= 4 ? 0.2 : lv >= 3 ? 0.08 : 0,
    winterImmune: lv >= 4,
  };
}

export function getUnlockedPlotCount(farm) {
  return getGardenBonuses(farm).plotCount;
}

export function getBuildingCapacity(farm, buildingId) {
  const b = FARM_BUILDING_BY_ID[buildingId];
  if (!b) return 4;
  const lv = clamp(farm?.buildings?.[buildingId] || 1, 1, b.maxLevel);
  return b.capacities[lv - 1];
}

export function getBuildingOccupancy(farm, buildingId) {
  if (!farm?.animals) return 0;
  let n = 0;
  for (const a of farm.animals) {
    const spec = FARM_ANIMAL_BY_ID[a.speciesId];
    if (spec?.building === buildingId) n++;
  }
  return n;
}

export function getFarmMarketPrice(itemId, season = 'spring', goldStar = false, farm = null) {
  const item = FARM_ALL_ITEMS_BY_ID[itemId];
  if (!item) return 20;
  const base = item.basePrice || item.sellPrice || 25;
  const seasonMult = item.bestSeason === season ? 1.3 : 1.0;
  const houseMult = 1 + (farm ? getHouseBonuses(farm).sellBonus : 0);
  return Math.round(base * seasonMult * houseMult * (goldStar ? 2.5 : 1.0));
}

export function getFarmTotalStock(farm, itemId) {
  return (farm?.inventory?.[itemId] || 0) + (farm?.goldInventory?.[itemId] || 0);
}

function consumeFarmItem(farm, itemId, qty) {
  let left = qty;
  const norm = farm.inventory[itemId] || 0;
  const takeNorm = Math.min(norm, left);
  if (takeNorm > 0) {
    farm.inventory[itemId] = norm - takeNorm;
    left -= takeNorm;
  }
  if (left > 0) {
    const gold = farm.goldInventory[itemId] || 0;
    const takeGold = Math.min(gold, left);
    if (takeGold > 0) {
      farm.goldInventory[itemId] = gold - takeGold;
      left -= takeGold;
    }
  }
  return left <= 0;
}

function addFarmStock(farm, itemId, qty, goldStar = false) {
  if (qty <= 0) return;
  if (goldStar) {
    farm.goldInventory[itemId] = (farm.goldInventory[itemId] || 0) + qty;
  } else {
    farm.inventory[itemId] = (farm.inventory[itemId] || 0) + qty;
  }
}

export function getFarmReadySummary(farm) {
  if (!farm) return { readyAnimals: 0, readyCrops: 0, hungryAnimals: 0, totalReady: 0 };
  let readyAnimals = 0;
  let hungryAnimals = 0;
  for (const a of farm.animals) {
    if (a.readyProduct) readyAnimals++;
    const spec = FARM_ANIMAL_BY_ID[a.speciesId];
    if (!spec?.noHunger && a.hunger < 40) hungryAnimals++;
  }
  let readyCrops = 0;
  const unlocked = getUnlockedPlotCount(farm);
  for (let i = 0; i < unlocked; i++) {
    const p = farm.plots[i];
    const c = p?.cropId ? FARM_CROP_BY_ID[p.cropId] : null;
    if (c && p.growthSec >= c.growSec) readyCrops++;
  }
  return { readyAnimals, readyCrops, hungryAnimals, totalReady: readyAnimals + readyCrops };
}

/**
 * Steps the entire VAC Farm simulation forward by `dt` seconds (live OR offline catch-up).
 * Also updates live 3D animal wandering coordinates inside their pens when `animate3D` is true.
 */
export function tickFarm(save, dt, { weather = 'clear', season = 'spring', cosmicEvent = 'none', animate3D = false } = {}) {
  const farm = ensureFarmState(save);
  if (!farm) return { autoCollected: 0, autoFed: 0 };

  // Catch up offline / background elapsed time safely (capped to 2h per jump)
  const now = Date.now();
  let stepSec = Math.max(0, dt || 0);
  if (now - farm.lastTickAt > 4000 && stepSec < 1) {
    stepSec += Math.min(7200, (now - farm.lastTickAt) / 1000);
  }
  farm.lastTickAt = now;
  if (stepSec <= 0) return { autoCollected: 0, autoFed: 0 };

  const isRain = weather === 'rain' || weather === 'storm';
  const windmillMult = farm.automations.windmill ? 1.3 : 1.0;
  const houseBonus = getHouseBonuses(farm);
  const gardenBonus = getGardenBonuses(farm);
  const seasonCropMult =
    season === 'spring'
      ? 1.15
      : season === 'summer'
      ? 1.1
      : season === 'winter'
      ? gardenBonus.winterImmune ? 1.08 : 0.88
      : 1.0;
  const unlockedPlots = gardenBonus.plotCount;

  // Count blooming strawberries for Apiary synergy!
  let strawberryBoost = 1.0;
  for (let i = 0; i < unlockedPlots; i++) {
    const p = farm.plots[i];
    if (!p) continue;
    if (p.cropId) {
      if (isRain || gardenBonus.autoWater) p.watered = true;
      const crop = FARM_CROP_BY_ID[p.cropId];
      if (crop) {
        if (p.cropId === 'crop_strawberry' && p.growthSec >= crop.growSec * 0.45) {
          strawberryBoost = 1.5;
        }
        const rate = (p.watered ? 1.0 : 0.35) * windmillMult * gardenBonus.growMult * seasonCropMult * (crop.bestSeason === season ? 1.18 : 1.0);
        p.growthSec = Math.min(crop.growSec, p.growthSec + stepSec * rate);
      }
    }
  }

  let autoCollected = 0;
  let autoFed = 0;
  const apiaryMult = 1 + ((farm.buildings.apiary || 1) - 1) * 0.15;

  for (let idx = 0; idx < farm.animals.length; idx++) {
    const a = farm.animals[idx];
    const spec = FARM_ANIMAL_BY_ID[a.speciesId];
    if (!spec) continue;

    // 1) Hunger decay & optional Auto-Feeder
    if (!spec.noHunger) {
      a.hunger = clamp(a.hunger - stepSec * 0.16, 0, 100);
      if (farm.automations.auto_feeder && a.hunger < 35) {
        const feedRes = _tryAutoFeedAnimal(farm, a, spec);
        if (feedRes) autoFed++;
      }
    } else {
      a.hunger = 100;
    }

    if (a.fishFeedBoostSec > 0) {
      a.fishFeedBoostSec = Math.max(0, a.fishFeedBoostSec - stepSec);
    }

    // 2) Growth stage progression (Baby -> Adult -> Trophy)
    const fedFactor = spec.noHunger ? 1.0 : a.hunger > 25 ? 1.0 : 0.25;
    const feedBoost = a.fishFeedBoostSec > 0 ? 1.5 : 1.0;
    const growDelta = stepSec * fedFactor * feedBoost * windmillMult;
    a.growthSec = Math.min(spec.growSec * 2.2, a.growthSec + growDelta);
    if (a.stage === 0 && a.growthSec >= spec.growSec) {
      a.stage = 1;
    } else if (a.stage === 1 && a.growthSec >= spec.growSec * 2.0 && a.affection >= 55) {
      a.stage = 2;
    }

    // 3) Periodic Production (Eggs, Milk, Truffles, Wool, Honey!)
    if (a.stage >= 1 && !a.readyProduct && (spec.noHunger || a.hunger >= 12)) {
      const moodMult = 1 + (a.affection / 100) * 0.35;
      const stageMult = a.stage >= 2 ? 1.25 : 1.0;
      const mutantMult = a.mutant ? 1.35 : 1.0;
      const beeMult = spec.id === 'bee' ? strawberryBoost * apiaryMult : 1.0;
      a.produceTimer += stepSec * moodMult * stageMult * mutantMult * windmillMult * beeMult;
      if (a.produceTimer >= spec.produceSec) {
        a.produceTimer = 0;
        const goldChance = clamp(
          0.08 + (a.affection / 100) * 0.34 + (a.stage >= 2 ? 0.22 : 0) + (a.fishFeedBoostSec > 0 ? 0.3 : 0) + (a.mutant ? 0.45 : 0) + (cosmicEvent !== 'none' ? 0.2 : 0) + houseBonus.goldBonus,
          0,
          0.95
        );
        const qty = spec.productQty * (a.mutant ? 2 : 1) + (a.stage >= 2 && Math.random() < 0.35 ? 1 : 0);
        a.readyProduct = {
          itemId: spec.productId,
          qty,
          goldStar: Math.random() < goldChance,
        };
      }
    }

    // 4) Herd Dog Automation: automatically collects ready products & manure!
    if (farm.automations.herd_dog && a.readyProduct) {
      const rp = a.readyProduct;
      addFarmStock(farm, rp.itemId, rp.qty, rp.goldStar);
      if (spec.manureChance > 0 && Math.random() < spec.manureChance) {
        addFarmStock(farm, 'prod_manure', 1, false);
      }
      a.readyProduct = null;
      farm.stats.totalCollected += rp.qty;
      autoCollected += rp.qty;
    }

    // 5) Live 3D wandering kinematics inside species pen (smooth, natural movement!)
    if (animate3D) {
      const bounds = FARM_PEN_BOUNDS[spec.pen] || FARM_PEN_BOUNDS.coop;
      if (spec.id === 'bee') {
        // Beehives sit neatly in a row inside the apiary; bees orbit dynamically in farmScene3d!
        const hiveSlots = [-3.6, -1.2, 1.2, 3.6];
        const beeIdx = farm.animals.filter((x, j) => j < idx && x.speciesId === 'bee').length;
        a.x = hiveSlots[beeIdx % hiveSlots.length];
        a.z = -13.1;
        a.rotY = 0;
        a.walkPhase += dt * 4.5;
      } else {
        a.stateTimer -= dt;
        if (a.moveState === 'walk') {
          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const dist = Math.hypot(dx, dz);
          const speed = spec.id === 'chicken' || spec.id === 'duck' ? 1.55 : spec.id === 'cow' ? 0.95 : 1.22;
          if (dist < 0.25 || a.stateTimer <= 0) {
            a.moveState = Math.random() < 0.45 ? 'eat' : 'idle';
            a.stateTimer = 1.6 + Math.random() * 3.2;
          } else {
            const step = Math.min(dist, speed * dt);
            a.x = clamp(a.x + (dx / dist) * step, bounds.minX + 0.8, bounds.maxX - 0.8);
            a.z = clamp(a.z + (dz / dist) * step, bounds.minZ + 0.8, bounds.maxZ - 0.8);
            const desiredRot = Math.atan2(dx, dz);
            let diff = desiredRot - a.rotY;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            a.rotY += diff * Math.min(1, dt * 6);
            a.walkPhase += dt * speed * 4.2;
          }
        } else {
          a.walkPhase += dt * (a.moveState === 'eat' ? 3.2 : 1.1);
          if (a.stateTimer <= 0) {
            const next = randomPointInPen(spec.pen);
            a.targetX = next.x;
            a.targetZ = next.z;
            a.moveState = 'walk';
            a.stateTimer = 2.8 + Math.random() * 4.5;
          }
        }
      }
    }
  }

  return { autoCollected, autoFed };
}

function _tryAutoFeedAnimal(farm, animal, spec) {
  const order = [...spec.preferredFeeds, ...spec.acceptedFeeds];
  for (const fid of order) {
    if (getFarmTotalStock(farm, fid) > 0) {
      consumeFarmItem(farm, fid, 1);
      const isPref = spec.preferredFeeds.includes(fid);
      animal.hunger = clamp(animal.hunger + (isPref ? 55 : 38), 0, 100);
      animal.affection = clamp(animal.affection + (isPref ? 6 : 3), 0, 100);
      if (fid === 'farm_fish_feed') animal.fishFeedBoostSec = Math.max(animal.fishFeedBoostSec || 0, 120);
      return fid;
    }
  }
  return null;
}

// ============================================================================
// ANIMAL ACTIONS
// ============================================================================
export function buyFarmAnimal(save, speciesId, { cosmicEvent = 'none' } = {}) {
  const farm = ensureFarmState(save);
  const spec = FARM_ANIMAL_BY_ID[speciesId];
  if (!spec) return { ok: false, reason: 'Loài vật nuôi không hợp lệ.' };

  const cap = getBuildingCapacity(farm, spec.building);
  const occ = getBuildingOccupancy(farm, spec.building);
  if (occ >= cap) {
    const bName = FARM_BUILDING_BY_ID[spec.building]?.name || 'Chuồng';
    return { ok: false, reason: `${bName} đã đầy (${occ}/${cap})! Hãy nâng cấp chuồng trong mục 🏗️ Nâng Cấp.` };
  }
  if ((save.coins || 0) < spec.buyCost) {
    return { ok: false, reason: `Cần ${spec.buyCost.toLocaleString('vi-VN')} xu để mua ${spec.name}.` };
  }
  save.coins -= spec.buyCost;
  const mutantChance = clamp((cosmicEvent !== 'none' ? 0.25 : 0.08) + getHouseBonuses(farm).mutantBonus, 0.08, 0.6);
  const isMutant = Math.random() < mutantChance;
  const animal = createFarmAnimalInstance(speciesId, { stage: 0, mutant: isMutant });
  farm.animals.push(animal);
  if (isMutant) farm.stats.mutantsBred += 1;
  return { ok: true, animal, isMutant, spec };
}

export function feedFarmAnimal(save, animalUid, feedItemId = null) {
  const farm = ensureFarmState(save);
  const animal = farm.animals.find((a) => a.uid === animalUid);
  if (!animal) return { ok: false, reason: 'Không tìm thấy vật nuôi.' };
  const spec = FARM_ANIMAL_BY_ID[animal.speciesId];
  if (!spec) return { ok: false, reason: 'Dữ liệu lỗi.' };
  if (spec.noHunger) return { ok: false, reason: `${spec.name} tự hút mật hoa, không cần cho ăn!` };

  let chosenFeed = feedItemId;
  if (!chosenFeed) {
    const candidates = [...spec.preferredFeeds, ...spec.acceptedFeeds];
    chosenFeed = candidates.find((id) => getFarmTotalStock(farm, id) > 0) || null;
  }
  if (!chosenFeed || !spec.acceptedFeeds.includes(chosenFeed)) {
    return { ok: false, reason: `Kho hết thức ăn phù hợp (${spec.preferredFeeds.map((id) => FARM_ALL_ITEMS_BY_ID[id]?.name).join(' / ')})! Hãy trồng cây hoặc xay Cám Đạm Cá.` };
  }
  if (getFarmTotalStock(farm, chosenFeed) <= 0) {
    return { ok: false, reason: `Hết ${FARM_ALL_ITEMS_BY_ID[chosenFeed]?.name || chosenFeed} trong kho!` };
  }
  consumeFarmItem(farm, chosenFeed, 1);
  const isPref = spec.preferredFeeds.includes(chosenFeed);
  animal.hunger = clamp(animal.hunger + (isPref ? 60 : 40), 0, 100);
  animal.affection = clamp(animal.affection + (isPref ? 12 : 6), 0, 100);
  animal.moveState = 'eat';
  animal.stateTimer = 2.6;
  if (chosenFeed === 'farm_fish_feed') {
    animal.fishFeedBoostSec = Math.max(animal.fishFeedBoostSec || 0, 150);
  }
  return { ok: true, animal, feedId: chosenFeed, isPref };
}

export function feedAllFarmAnimals(save) {
  const farm = ensureFarmState(save);
  let fed = 0;
  for (const a of farm.animals) {
    const spec = FARM_ANIMAL_BY_ID[a.speciesId];
    if (!spec || spec.noHunger || a.hunger >= 82) continue;
    const res = feedFarmAnimal(save, a.uid);
    if (res.ok) fed++;
  }
  return { ok: fed > 0, fed };
}

export function petFarmAnimal(save, animalUid) {
  const farm = ensureFarmState(save);
  const animal = farm.animals.find((a) => a.uid === animalUid);
  if (!animal) return { ok: false, reason: 'Không tìm thấy vật nuôi.' };
  const now = Date.now();
  if (now - (animal.lastPetAt || 0) < 12000) {
    return { ok: false, reason: 'Bé vừa được vuốt ve xong, rất vui vẻ rồi ❤️!' };
  }
  animal.lastPetAt = now;
  const affGain = Math.round(14 * getHouseBonuses(farm).affectionMult);
  animal.affection = clamp(animal.affection + affGain, 0, 100);
  grantExperience(save, 6);
  return { ok: true, animal, affGain };
}

export function collectFarmAnimal(save, animalUid) {
  const farm = ensureFarmState(save);
  const animal = farm.animals.find((a) => a.uid === animalUid);
  if (!animal || !animal.readyProduct) return { ok: false, reason: 'Chưa có nông sản sẵn sàng thu hoạch.' };
  const spec = FARM_ANIMAL_BY_ID[animal.speciesId];
  const rp = animal.readyProduct;
  addFarmStock(farm, rp.itemId, rp.qty, rp.goldStar);
  let gotManure = false;
  if (spec?.manureChance > 0 && Math.random() < spec.manureChance) {
    addFarmStock(farm, 'prod_manure', 1, false);
    gotManure = true;
  }
  animal.readyProduct = null;
  animal.affection = clamp(animal.affection + 5, 0, 100);
  farm.stats.totalCollected += rp.qty;
  grantExperience(save, rp.goldStar ? 18 : 10);
  return { ok: true, itemId: rp.itemId, qty: rp.qty, goldStar: rp.goldStar, gotManure, animal };
}

export function collectAllFarmProducts(save) {
  const farm = ensureFarmState(save);
  const items = [];
  let totalQty = 0;
  for (const a of farm.animals) {
    if (a.readyProduct) {
      const r = collectFarmAnimal(save, a.uid);
      if (r.ok) {
        items.push(r);
        totalQty += r.qty;
      }
    }
  }
  const cropRes = harvestAllCrops(save);
  return { ok: totalQty > 0 || cropRes.harvested > 0, animalItems: items, totalAnimalQty: totalQty, harvestedCrops: cropRes.harvested };
}

export function breedFarmAnimal(save, animalUid, { cosmicEvent = 'none' } = {}) {
  const farm = ensureFarmState(save);
  const parent = farm.animals.find((a) => a.uid === animalUid);
  if (!parent) return { ok: false, reason: 'Không tìm thấy vật nuôi.' };
  const spec = FARM_ANIMAL_BY_ID[parent.speciesId];
  if (parent.stage < 1) return { ok: false, reason: 'Vật nuôi cần Trưởng thành mới có thể nhân giống!' };
  if (parent.affection < 50) return { ok: false, reason: 'Cần đạt Tình cảm ≥ 50 ❤️ để nhân giống!' };
  const cap = getBuildingCapacity(farm, spec.building);
  if (getBuildingOccupancy(farm, spec.building) >= cap) {
    return { ok: false, reason: 'Chuồng đã đầy, hãy nâng cấp chuồng trước khi nhân giống!' };
  }
  const breedCost = Math.round(spec.buyCost * 0.45);
  if ((save.coins || 0) < breedCost) {
    return { ok: false, reason: `Cần ${breedCost.toLocaleString('vi-VN')} xu phí chăm sóc nhân giống.` };
  }
  save.coins -= breedCost;
  parent.affection = Math.max(20, parent.affection - 30);
  const mutantChance = clamp(0.16 + (parent.mutant ? 0.35 : 0) + (parent.stage >= 2 ? 0.14 : 0) + (cosmicEvent !== 'none' ? 0.25 : 0) + getHouseBonuses(farm).mutantBonus, 0.16, 0.85);
  const isMutant = Math.random() < mutantChance;
  const baby = createFarmAnimalInstance(spec.id, { stage: 0, mutant: isMutant });
  farm.animals.push(baby);
  if (isMutant) farm.stats.mutantsBred += 1;
  grantExperience(save, isMutant ? 55 : 25);
  return { ok: true, baby, isMutant, cost: breedCost, spec };
}

export function sellFarmAnimal(save, animalUid) {
  const farm = ensureFarmState(save);
  const idx = farm.animals.findIndex((a) => a.uid === animalUid);
  if (idx === -1) return { ok: false, reason: 'Không tìm thấy vật nuôi.' };
  const animal = farm.animals[idx];
  const spec = FARM_ANIMAL_BY_ID[animal.speciesId];
  const base = animal.stage >= 2 ? spec.sellTrophy : animal.stage >= 1 ? spec.sellAdult : Math.round(spec.buyCost * 0.55);
  const payout = Math.round(base * (animal.mutant ? 2.4 : 1.0) * (1 + (animal.affection / 100) * 0.25));
  farm.animals.splice(idx, 1);
  save.coins = (save.coins || 0) + payout;
  farm.stats.farmCoinsEarned += payout;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + payout;
  return { ok: true, payout, animal, spec };
}

// ============================================================================
// CROP ACTIONS (12 3D PLOTS)
// ============================================================================
export function buyCropSeed(save, cropId, qty = 5) {
  const farm = ensureFarmState(save);
  const crop = FARM_CROP_BY_ID[cropId];
  if (!crop) return { ok: false, reason: 'Hạt giống không hợp lệ.' };
  const cost = crop.seedCost * qty;
  if ((save.coins || 0) < cost) return { ok: false, reason: `Cần ${cost.toLocaleString('vi-VN')} xu để mua ${qty} hạt ${crop.name}.` };
  save.coins -= cost;
  farm.seeds[cropId] = (farm.seeds[cropId] || 0) + qty;
  return { ok: true, crop, qty, cost };
}

export function plantCrop(save, plotIdx, cropId, { autoBuy = true } = {}) {
  const farm = ensureFarmState(save);
  const unlocked = getUnlockedPlotCount(farm);
  if (plotIdx < 0 || plotIdx >= unlocked) return { ok: false, reason: 'Ô đất này chưa mở khóa — hãy nâng cấp Vườn Trồng Trọt!' };
  const plot = farm.plots[plotIdx];
  if (!plot) return { ok: false, reason: 'Ô đất không tồn tại.' };
  if (plot.cropId) return { ok: false, reason: 'Ô đất này đang trồng cây rồi.' };
  const crop = FARM_CROP_BY_ID[cropId];
  if (!crop) return { ok: false, reason: 'Loại hạt giống không hợp lệ.' };

  if ((farm.seeds[cropId] || 0) <= 0) {
    if (autoBuy && (save.coins || 0) >= crop.seedCost) {
      save.coins -= crop.seedCost;
    } else {
      return { ok: false, reason: `Hết hạt giống ${crop.name} (cần ${crop.seedCost} xu).` };
    }
  } else {
    farm.seeds[cropId] -= 1;
  }

  plot.cropId = cropId;
  plot.growthSec = 0;
  plot.watered = true;
  plot.cutsLeft = crop.regrowCuts || 1;
  return { ok: true, plot, crop };
}

export function waterCrop(save, plotIdx) {
  const farm = ensureFarmState(save);
  const plot = farm.plots[plotIdx];
  if (!plot || !plot.cropId) return { ok: false, reason: 'Ô đất đang trống.' };
  if (plot.watered) return { ok: false, reason: 'Luống cây đã đủ ẩm rồi 💧.' };
  plot.watered = true;
  return { ok: true, plot };
}

export function harvestCrop(save, plotIdx) {
  const farm = ensureFarmState(save);
  const plot = farm.plots[plotIdx];
  if (!plot || !plot.cropId) return { ok: false, reason: 'Ô đất đang trống.' };
  const crop = FARM_CROP_BY_ID[plot.cropId];
  if (!crop || plot.growthSec < crop.growSec) return { ok: false, reason: 'Cây chưa chín!' };

  const windmillBonus = farm.automations.windmill && Math.random() < 0.35 ? 1 : 0;
  const gardenBonus = getGardenBonuses(farm);
  const houseBonus = getHouseBonuses(farm);
  const qty = crop.yieldQty + windmillBonus;
  const goldStar = Math.random() < clamp((farm.automations.windmill ? 0.22 : 0.12) + gardenBonus.goldBonus + houseBonus.goldBonus * 0.5, 0, 0.85);
  addFarmStock(farm, crop.id, qty, goldStar);
  farm.stats.totalHarvested += qty;
  grantExperience(save, 12);

  plot.cutsLeft = (plot.cutsLeft || 1) - 1;
  if (plot.cutsLeft > 0) {
    plot.growthSec = crop.growSec * 0.35; // Regrows quickly from 35%!
    plot.watered = gardenBonus.autoWater;
  } else {
    plot.cropId = null;
    plot.growthSec = 0;
    plot.watered = false;
    plot.cutsLeft = 0;
  }
  return { ok: true, crop, qty, goldStar, regrowing: plot.cutsLeft > 0 };
}

export function harvestAllCrops(save) {
  const farm = ensureFarmState(save);
  const unlocked = getUnlockedPlotCount(farm);
  let harvested = 0;
  for (let i = 0; i < unlocked; i++) {
    const p = farm.plots[i];
    const c = p?.cropId ? FARM_CROP_BY_ID[p.cropId] : null;
    if (c && p.growthSec >= c.growSec) {
      const r = harvestCrop(save, i);
      if (r.ok) harvested += r.qty;
    }
  }
  return { ok: harvested > 0, harvested };
}

// ============================================================================
// VAC CROSS-LOOP: FISH -> FEED, ARTISAN PROCESSING, VIP BAIT/NEST & MEALS
// ============================================================================
export function millFishIntoFeed(save, keepnetUid = null) {
  const farm = ensureFarmState(save);
  const net = save.keepnet || [];
  if (net.length === 0) return { ok: false, reason: 'Rọng cá đang trống! Hãy câu thêm cá để xay Cám Đạm Cá VAC.' };
  let idx = keepnetUid ? net.findIndex((f) => f.uid === keepnetUid) : net.findIndex((f) => !f.isBoss && f.rarity !== 'Legendary');
  if (idx === -1) idx = 0;
  const entry = net[idx];
  const fish = FISH_BY_ID[entry.fishId];
  net.splice(idx, 1);

  const yieldFeed = clamp(Math.round(2 + (entry.weightKg || 0.5) * 1.1), 2, 10);
  addFarmStock(farm, 'farm_fish_feed', yieldFeed, false);
  farm.stats.totalCrafted += 1;
  grantExperience(save, 14);
  return { ok: true, fishName: fish?.name || entry.fishName || 'Cá', yieldFeed };
}

export function canCraftFarmRecipe(save, recipeId) {
  const farm = ensureFarmState(save);
  const rec = FARM_RECIPE_BY_ID[recipeId];
  if (!rec) return { ok: false, missing: ['Công thức không tồn tại'] };
  const missing = [];
  for (const [itemId, need] of Object.entries(rec.inputs || {})) {
    const have = getFarmTotalStock(farm, itemId);
    if (have < need) {
      missing.push(`${FARM_ALL_ITEMS_BY_ID[itemId]?.name || itemId} (${have}/${need})`);
    }
  }
  if (rec.requiresKeepnetFish) {
    const fishCount = (save.keepnet || []).length;
    if (fishCount < rec.requiresKeepnetFish) {
      missing.push(`Cá trong Rọng (${fishCount}/${rec.requiresKeepnetFish})`);
    }
  }
  return { ok: missing.length === 0, missing, recipe: rec };
}

export function craftFarmRecipe(save, recipeId) {
  const check = canCraftFarmRecipe(save, recipeId);
  if (!check.ok) return { ok: false, reason: `Thiếu nguyên liệu: ${check.missing.join(', ')}` };
  const farm = ensureFarmState(save);
  const rec = check.recipe;

  for (const [itemId, need] of Object.entries(rec.inputs || {})) {
    consumeFarmItem(farm, itemId, need);
  }
  if (rec.requiresKeepnetFish) {
    for (let i = 0; i < rec.requiresKeepnetFish; i++) {
      let idx = save.keepnet.findIndex((f) => !f.isBoss && f.rarity !== 'Legendary');
      if (idx === -1) idx = 0;
      save.keepnet.splice(idx, 1);
    }
  }

  if (rec.outputKind === 'farm') {
    addFarmStock(farm, rec.outputId, rec.outputQty, false);
  } else if (rec.outputKind === 'bait') {
    save.baitStock[rec.outputId] = (save.baitStock[rec.outputId] || 0) + rec.outputQty;
  } else if (rec.outputKind === 'nest') {
    save.nestStock[rec.outputId] = (save.nestStock[rec.outputId] || 0) + rec.outputQty;
  } else if (rec.outputKind === 'food') {
    save.foodStock[rec.outputId] = (save.foodStock[rec.outputId] || 0) + rec.outputQty;
  }

  farm.stats.totalCrafted += 1;
  save.stats.craftedCount = (save.stats.craftedCount || 0) + 1;
  grantExperience(save, rec.xp || 20);
  return { ok: true, recipe: rec };
}

// ============================================================================
// MARKET, DELIVERY ORDERS, BUILDINGS & AUTOMATIONS
// ============================================================================
export function sellFarmItem(save, itemId, { goldStar = false, qty = null, season = 'spring' } = {}) {
  const farm = ensureFarmState(save);
  const bucket = goldStar ? farm.goldInventory : farm.inventory;
  const have = bucket[itemId] || 0;
  if (have <= 0) return { ok: false, reason: 'Không có hàng trong kho.' };
  const sellQty = qty ? Math.min(have, qty) : have;
  const unitPrice = getFarmMarketPrice(itemId, season, goldStar, farm);
  const total = unitPrice * sellQty;
  bucket[itemId] = have - sellQty;
  save.coins = (save.coins || 0) + total;
  farm.stats.farmCoinsEarned += total;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + total;
  return { ok: true, sold: sellQty, total, unitPrice };
}

export function sellAllFarmProducts(save, season = 'spring') {
  const farm = ensureFarmState(save);
  let totalCoins = 0;
  let totalItems = 0;
  for (const p of FARM_PRODUCTS) {
    if (p.id === 'farm_fish_feed' || p.id === 'prod_manure') continue; // Keep useful VAC inputs!
    for (const gold of [false, true]) {
      const r = sellFarmItem(save, p.id, { goldStar: gold, season });
      if (r.ok) {
        totalCoins += r.total;
        totalItems += r.sold;
      }
    }
  }
  return { ok: totalItems > 0, totalCoins, totalItems };
}

export function deliverFarmOrder(save, orderId) {
  const farm = ensureFarmState(save);
  const ord = farm.orders.find((o) => o.id === orderId);
  if (!ord || ord.completed) return { ok: false, reason: 'Đơn hàng không khả dụng.' };
  for (const [itemId, need] of Object.entries(ord.reqs)) {
    if (getFarmTotalStock(farm, itemId) < need) {
      return { ok: false, reason: `Thiếu ${FARM_ALL_ITEMS_BY_ID[itemId]?.name || itemId}!` };
    }
  }
  for (const [itemId, need] of Object.entries(ord.reqs)) {
    consumeFarmItem(farm, itemId, need);
  }
  ord.completed = true;
  save.coins = (save.coins || 0) + ord.rewardCoins;
  farm.stats.totalOrdersDone += 1;
  farm.stats.farmCoinsEarned += ord.rewardCoins;
  save.stats.totalCoinsEarned = (save.stats.totalCoinsEarned || 0) + ord.rewardCoins;
  grantExperience(save, ord.rewardXp);
  if (farm.orders.every((o) => o.completed)) {
    farm.orders = generateDeliveryOrders(Date.now() + farm.stats.totalOrdersDone * 97);
  }
  return { ok: true, order: ord };
}

export function rerollFarmOrders(save) {
  const farm = ensureFarmState(save);
  farm.orders = generateDeliveryOrders(Date.now() + Math.floor(Math.random() * 100000));
  return { ok: true, orders: farm.orders };
}

export function upgradeFarmBuilding(save, buildingId) {
  const farm = ensureFarmState(save);
  const b = FARM_BUILDING_BY_ID[buildingId];
  if (!b) return { ok: false, reason: 'Công trình không hợp lệ.' };
  const curLv = farm.buildings[buildingId] || 1;
  if (curLv >= b.maxLevel) return { ok: false, reason: `${b.name} đã đạt cấp tối đa!` };
  const cost = b.costs[curLv];
  if ((save.coins || 0) < cost) return { ok: false, reason: `Cần ${cost.toLocaleString('vi-VN')} xu để nâng cấp ${b.name} lên Cấp ${curLv + 1}.` };
  save.coins -= cost;
  farm.buildings[buildingId] = curLv + 1;
  grantExperience(save, 65 * curLv);
  return { ok: true, building: b, newLevel: curLv + 1, cost };
}

export function buyFarmAutomation(save, autoId) {
  const farm = ensureFarmState(save);
  const auto = FARM_AUTOMATION_BY_ID[autoId];
  if (!auto) return { ok: false, reason: 'Tiện ích không hợp lệ.' };
  if (farm.automations[autoId]) return { ok: false, reason: `Bạn đã sở hữu ${auto.name}!` };
  if ((save.coins || 0) < auto.cost) return { ok: false, reason: `Cần ${auto.cost.toLocaleString('vi-VN')} xu để mua ${auto.name}.` };
  save.coins -= auto.cost;
  farm.automations[autoId] = true;
  grantExperience(save, 95);
  return { ok: true, automation: auto };
}
