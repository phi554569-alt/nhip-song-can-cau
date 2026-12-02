/**
 * Persistent game progress manager backed by localStorage.
 * Save schema v2 (adds angler needs, owned/equipped items, bait/nest/food stock, hourly tickets).
 * v1 saves (tiered gear) are migrated automatically.
 */

import { STORAGE_KEY, WEATHER_TYPES, XP_CURVE } from '../config/constants.js?v=21';
import { DEFAULT_EQUIP } from '../config/gear.js?v=21';
import { ALL_ZONE_IDS, ZONES } from '../config/zones.js?v=21';

const DYNAMIC_MAPS = ['journal', 'baitStock', 'nestStock', 'foodStock', 'tickets', 'spots', 'bossKills', 'achievements', 'story', 'petBonds'];

function createStarterTickets() {
  const t = {};
  for (const z of ZONES) {
    if (z.hourlyFee > 0) t[z.id] = 1; // 1 complimentary test hour on every paid zone
  }
  return t;
}

export function createDefaultSave() {
  return {
    version: 2,
    coins: 100000,
    xp: 0,
    level: 1,
    currentZone: 'calm_lake',
    unlockedZones: [...ALL_ZONE_IDS],
    equip: { ...DEFAULT_EQUIP },
    owned: { rod: [], reel: [], line: [], float: [], net: [], tool: [], bait: [] },
    baitStock: { bait_worm: 5 },
    nestStock: { nest_grain: 2 },
    foodStock: { food_bread: 1, drink_water: 1 },
    tickets: createStarterTickets(), // zoneId -> fishing hours remaining
    spots: {}, // zoneId -> { spotCount, totalFish, activeSpot, counts, drawsCount }
    keepnet: [], // Caught live fish kept for Fish Market or Aquarium (max 12)
    aquarium: [], // Trophy fish displayed in Personal Aquarium (max 8)
    durability: { rod: 100, line: 100 }, // Equipment durability %
    rigMode: 'mid', // 'surface' | 'mid' | 'bottom' | 'lure'
    relicShards: 0, // 0..5 shards from Sunken Treasures -> unlocks Ancient Relic Rod!
    bossKills: {}, // bossId -> { count, bestWeightKg, firstCaughtAt }
    achievements: {}, // achId -> { unlockedAt, claimed }
    unlockedRodSkins: ['default'],
    activeRodSkin: 'default',
    skillPoints: 1, // 1 starter skill point + 1 per level up
    skills: { reflex: 0, rhythm: 0, endurance: 0, fortune: 0 },
    unlockedTitles: ['novice'],
    activeTitle: 'novice',
    quests: null, // Generated on boot by ensureDailyQuests()
    // v3.0 Ultra persistent progression: Boats, Pets, 3D Wardrobe, Camp, Crab Traps, Tackle Rig, Mini Aquarium, 8-Lake Story
    ownedBoats: ['boat_none'],
    activeBoat: 'boat_none',
    ownedPets: ['pet_none'],
    activePet: 'pet_none',
    petBonds: {}, // petId -> { level, xp }
    ownedWardrobe: {
      hat: ['hat_default'],
      jacket: ['jacket_default'],
      glasses: ['glasses_none'],
      backpack: ['pack_none'],
    },
    wardrobe: {
      hat: 'hat_default',
      jacket: 'jacket_default',
      glasses: 'glasses_none',
      backpack: 'pack_none',
    },
    camp: {
      ownedTents: ['tent_classic'],
      activeTent: 'tent_classic',
      ownedExtras: [],
      activeExtras: [],
    },
    traps: {
      ownedTypes: ['trap_bamboo'],
      activeType: 'trap_bamboo',
      slots: [], // [{ id, typeId, zoneId, x, z, placedAt, fillSec, readyCatch }]
    },
    ownedTackle: {
      hook: ['hook_standard'],
      sinker: ['sinker_mid'],
      leader: ['leader_nylon'],
    },
    tackleRig: {
      hook: 'hook_standard',
      sinker: 'sinker_mid',
      leader: 'leader_nylon',
    },
    miniAquarium: {
      activeTank: 'freshwater',
      unlockedTanks: ['freshwater'],
      tanks: { freshwater: [], coral_reef: [], arctic_ice: [] },
      decors: { freshwater: ['decor_kelp'], coral_reef: [], arctic_ice: [] },
      lastIncomeAt: Date.now(),
      storedIncome: 0,
      lastFedAt: 0,
    },
    story: {}, // zoneId -> { stageIdx, progress, completed }
    farm: null, // Initialized lazily by ensureFarmState() (3D VAC Farm: animals, 12 plots, buildings, automations, orders)
    session: { lowWarnedByZone: {}, introAllMapsGranted: true, gift10kGranted: true, starter100kGranted: true },
    angler: { hunger: 90, thirst: 90, energy: 95 },
    journal: {
      // fishId: { count, bestSizeCm, bestWeightKg, firstCaughtAt }
    },
    stats: {
      totalCatches: 0,
      totalSnaps: 0,
      totalMissed: 0,
      totalLanded: 0,
      totalLandingLost: 0,
      totalReleased: 0,
      rhythmPerfects: 0,
      rhythmStreak: 0,
      bestRhythmStreak: 0,
      nightCatches: 0,
      rainSpecies: [],
      treasuresFound: 0,
      craftedCount: 0,
      standCatches: 0,
      coopAssists: 0,
      tradesDone: 0,
      tournamentsWon: 0,
      totalCoinsEarned: 0,
      totalFeesPaid: 0,
      totalFishingHours: 0,
      biggestWeightKg: 0,
      biggestFishId: null,
      mutantsCaught: 0,
      trapsHauled: 0,
      raidWins: 0,
      bingoWins: 0,
      photosTaken: 0,
    },
    streaks: {
      commonStreak: 0,
      failStreak: 0,
      rareDryStreak: 0,
    },
    world: {
      timeHours: 7.75,
      weather: WEATHER_TYPES.CLEAR,
      weatherTimer: 95,
      season: 'spring',
      seasonTimer: 480,
      cosmicEvent: 'none',
      cosmicTimer: 0,
    },
    settings: {
      muted: false,
      volume: 0.72,
      autoRenew: true,
      cameraMode: 'third', // 'third' (Góc nhìn 3) | 'first' (Góc nhìn 1) | 'angled' (Góc nghiêng từ xa)
      headlamp: true, // Auto night headlamp beam in 1st-person POV
      touchDpad: false, // Optional on-screen D-pad (auto-shown on touch devices)
      sonarOpen: false, // Fish Finder Sonar panel (key Z)
      underwaterCam: false, // Underwater Bite Cam PiP (key 4)
      squidLamp: false, // Night Squid Spotlight (key 8)
      radioStation: 'off', // 'off' | 'lofi' | 'acoustic' | 'nature' (key 9)
      youtubePlaylist: [], // [{ videoId, listId, title, author, duration }]
      playerName: `Cần Thủ ${Math.floor(100 + Math.random() * 900)}`,
    },
    lastSavedAt: Date.now(),
  };
}

function mergeDeep(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  const out = { ...base };
  for (const key of Object.keys(base)) {
    if (saved[key] === undefined) continue;
    if (
      base[key] &&
      typeof base[key] === 'object' &&
      !Array.isArray(base[key]) &&
      saved[key] &&
      typeof saved[key] === 'object' &&
      !Array.isArray(saved[key])
    ) {
      out[key] = mergeDeep(base[key], saved[key]);
    } else {
      out[key] = saved[key];
    }
  }
  return out;
}

const V1_RODS = ['rod_bamboo', 'rod_fiberglass', 'rod_carbon', 'rod_titan'];
const V1_REELS = ['reel_basic', 'reel_bearing', 'reel_highspeed', 'reel_electric'];
const V1_LINES = ['line_nylon', 'line_fluoro', 'line_braid', 'line_crystal'];

/** Converts a v1 save (gear tiers 1..4) into the v2 inventory model. */
export function migrateSave(parsed) {
  if (!parsed || (parsed.version && parsed.version >= 2)) return parsed;
  const g = parsed.gear || {};
  const tier = (n) => Math.max(1, Math.min(4, n || 1));
  const upTo = (list, n) => list.slice(1, tier(n)); // tier 1 is free (always owned)
  parsed.equip = {
    ...DEFAULT_EQUIP,
    rod: V1_RODS[tier(g.rod) - 1],
    reel: V1_REELS[tier(g.reel) - 1],
    line: V1_LINES[tier(g.line) - 1],
  };
  parsed.owned = {
    rod: upTo(V1_RODS, g.rod),
    reel: upTo(V1_REELS, g.reel),
    line: upTo(V1_LINES, g.line),
    net: [],
    bait: [],
  };
  const baitTier = tier(g.bait);
  parsed.baitStock = { bait_worm: 10 + baitTier * 2 };
  if (baitTier >= 2) parsed.baitStock.bait_shrimp = 8;
  if (baitTier >= 3) parsed.baitStock.bait_squid = 6;
  if (baitTier >= 4) parsed.baitStock.bait_golden = 3;

  // Give complimentary ticket hours for paid zones already unlocked in v1 so players aren't locked out
  parsed.tickets = parsed.tickets && typeof parsed.tickets === 'object' ? { ...parsed.tickets } : {};
  const paidV1 = ['coastal_pier', 'deep_ocean'];
  if (Array.isArray(parsed.unlockedZones)) {
    for (const zid of paidV1) {
      if (parsed.unlockedZones.includes(zid) && !(parsed.tickets[zid] > 0)) {
        parsed.tickets[zid] = 2;
      }
    }
  }

  parsed.version = 2;
  delete parsed.gear;
  return parsed;
}

export function loadSaveData() {
  const fallback = createDefaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const rawParsed = JSON.parse(raw);
    const wasV2 = (rawParsed?.version || 1) >= 2;
    const parsed = migrateSave(rawParsed);
    const merged = mergeDeep(fallback, parsed);
    for (const key of DYNAMIC_MAPS) {
      if (parsed[key] && typeof parsed[key] === 'object') merged[key] = { ...parsed[key] };
    }
    if (parsed.farm && typeof parsed.farm === 'object') {
      merged.farm = parsed.farm;
    }
    // Sanitize tickets map (no NaN or negative values)
    const cleanTickets = {};
    for (const [zid, hrs] of Object.entries(merged.tickets || {})) {
      const n = Number(hrs);
      if (Number.isFinite(n) && n > 0) cleanTickets[zid] = n;
    }
    merged.tickets = cleanTickets;
    if (!merged.session || typeof merged.session !== 'object') merged.session = {};
    if (!merged.session.lowWarnedByZone || typeof merged.session.lowWarnedByZone !== 'object') {
      merged.session.lowWarnedByZone = {};
    }
    // Unlock all 8 maps so every map can be explored & tested immediately
    merged.unlockedZones = [...ALL_ZONE_IDS];
    // Grant a one-time complimentary 1h intro ticket on every paid zone for existing saves too
    if (!parsed.session?.introAllMapsGranted) {
      merged.session.introAllMapsGranted = true;
      for (const z of ZONES) {
        if (z.hourlyFee > 0 && !(merged.tickets[z.id] > 0)) {
          merged.tickets[z.id] = 1;
        }
      }
      if (merged.coins < 150) merged.coins = 150;
    }
    // One-time +10,000 xu player gift for existing v2 saves (preserves v1 migration coin test)
    if (wasV2 && !rawParsed.session?.gift10kGranted) {
      merged.coins = (merged.coins || 0) + 10000;
      merged.stats.totalCoinsEarned = (merged.stats.totalCoinsEarned || 0) + 10000;
      merged.session.gift10kGranted = true;
      merged.session.gift10kJustGranted = true;
    }
    // One-time upgrade ensuring existing v2 saves start with at least 100,000 xu
    if (wasV2 && !rawParsed.session?.starter100kGranted) {
      if ((merged.coins || 0) < 100000) {
        const diff = 100000 - (merged.coins || 0);
        merged.coins = 100000;
        merged.stats.totalCoinsEarned = (merged.stats.totalCoinsEarned || 0) + diff;
        merged.session.starter100kJustGranted = true;
      }
      merged.session.starter100kGranted = true;
    }
    if (!merged.unlockedZones.includes(merged.currentZone)) {
      merged.currentZone = 'calm_lake';
    }
    // Retroactive skill points if upgrading an older higher-level save
    const spent = Object.values(merged.skills || {}).reduce((a, b) => a + (Number(b) || 0), 0);
    const minTotal = Math.max(1, merged.level || 1);
    if ((merged.skillPoints || 0) + spent < minTotal) {
      merged.skillPoints = minTotal - spent;
    }
    return merged;
  } catch (err) {
    console.warn('[Storage] Failed to load save, using defaults:', err);
    return fallback;
  }
}

/** Encodes save data as a compact portable UTF-8 Base64 backup code (`NSCC1:...`). */
export function exportSaveCode(save) {
  const json = JSON.stringify(save);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'NSCC1:' + btoa(bin);
}

/** Parses and validates a backup code (either `NSCC1:...` Base64 or raw JSON). */
export function importSaveCode(codeStr) {
  const clean = String(codeStr || '').trim();
  if (!clean) return { ok: false, reason: 'Mã sao lưu trống.' };
  try {
    let jsonStr = clean;
    if (clean.startsWith('NSCC1:')) {
      const bin = atob(clean.slice(6));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      jsonStr = new TextDecoder().decode(bytes);
    }
    const parsed = migrateSave(JSON.parse(jsonStr));
    if (!parsed || typeof parsed !== 'object' || typeof parsed.coins !== 'number') {
      return { ok: false, reason: 'Định dạng mã sao lưu không hợp lệ.' };
    }
    const merged = mergeDeep(createDefaultSave(), parsed);
    for (const key of DYNAMIC_MAPS) {
      if (parsed[key] && typeof parsed[key] === 'object') merged[key] = { ...parsed[key] };
    }
    if (parsed.farm && typeof parsed.farm === 'object') {
      merged.farm = parsed.farm;
    }
    merged.unlockedZones = [...ALL_ZONE_IDS];
    writeSaveData(merged);
    return { ok: true, save: merged };
  } catch (_) {
    return { ok: false, reason: 'Không thể giải mã sao lưu (kiểm tra đã copy đầy đủ chưa).' };
  }
}

export function writeSaveData(data) {
  try {
    data.lastSavedAt = Date.now();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    console.warn('[Storage] Failed to persist save:', err);
    return false;
  }
}

export function clearSaveData() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('[Storage] Failed to clear save:', err);
  }
  return createDefaultSave();
}

/**
 * Adds XP to save data and returns level-up details.
 */
export function grantExperience(save, amount) {
  const startLevel = save.level;
  save.xp += Math.max(0, Math.round(amount));
  let needed = XP_CURVE.xpForLevel(save.level);
  while (save.xp >= needed) {
    save.xp -= needed;
    save.level += 1;
    save.skillPoints = (save.skillPoints || 0) + 1;
    needed = XP_CURVE.xpForLevel(save.level);
  }
  return {
    leveledUp: save.level > startLevel,
    newLevel: save.level,
    xpNeeded: needed,
  };
}

/**
 * Records a successful catch into the Fish-dex journal and player stats.
 */
export function recordCatchInJournal(save, catchResult) {
  const { fish, sizeCm, weightKg, valueCoins, variant } = catchResult;
  const existing = save.journal[fish.id];
  let isNewSpecies = false;
  let isNewRecord = false;

  if (!existing) {
    isNewSpecies = true;
    isNewRecord = true;
    save.journal[fish.id] = {
      count: 1,
      bestSizeCm: sizeCm,
      bestWeightKg: weightKg,
      firstCaughtAt: Date.now(),
      variants: variant ? [variant] : [],
    };
  } else {
    existing.count += 1;
    if (sizeCm > existing.bestSizeCm) {
      existing.bestSizeCm = sizeCm;
      isNewRecord = true;
    }
    if (weightKg > existing.bestWeightKg) {
      existing.bestWeightKg = weightKg;
    }
    if (variant) {
      if (!Array.isArray(existing.variants)) existing.variants = [];
      if (!existing.variants.includes(variant)) existing.variants.push(variant);
    }
  }

  save.stats.totalCatches += 1;
  if (variant) save.stats.mutantsCaught = (save.stats.mutantsCaught || 0) + 1;
  save.stats.totalCoinsEarned += valueCoins;
  if (!fish.isJunk && weightKg > save.stats.biggestWeightKg) {
    save.stats.biggestWeightKg = weightKg;
    save.stats.biggestFishId = fish.id;
  }

  return { isNewSpecies, isNewRecord };
}
