/**
 * Lake Fishing Spot Lottery ("Quay Số Chọn Ô Câu"):
 * - Each of the 8 maps has up to 20 numbered fishing spots (MAX_SPOTS_PER_MAP = 20).
 * - Each map has a FIXED total fish population (`totalFish`) that NEVER changes.
 * - Fish are randomly & unevenly distributed across the spots (hotspots, good spots,
 *   average spots, sparse spots) while strictly conserving sum(counts) === totalFish.
 * - Your drawn spot directly drives live underwater fish shadow count, bite speed,
 *   rarity luck bonus, and subtle 3D shoreline peg viewpoint offset!
 */

export const MAX_SPOTS_PER_MAP = 20;

export const LAKE_SPOT_CONFIG = Object.freeze({
  calm_lake:       { spotCount: 16, totalFish: 160 },
  stocked_pond:    { spotCount: 20, totalFish: 260 },
  river_bend:      { spotCount: 16, totalFish: 176 },
  mountain_stream: { spotCount: 14, totalFish: 140 },
  coastal_pier:    { spotCount: 20, totalFish: 220 },
  mangrove_swamp:  { spotCount: 18, totalFish: 200 },
  deep_ocean:      { spotCount: 16, totalFish: 180 },
  frozen_lake:     { spotCount: 16, totalFish: 168 },
});

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function getLakeSpotConfig(zoneId) {
  const cfg = LAKE_SPOT_CONFIG[zoneId] || { spotCount: 16, totalFish: 160 };
  return {
    spotCount: Math.min(MAX_SPOTS_PER_MAP, Math.max(1, cfg.spotCount)),
    totalFish: cfg.totalFish,
  };
}

/**
 * Randomly distributes an exact fixed `totalFish` across `spotCount` (<= 20) spots
 * so every spot has a genuinely different random fish count (with exciting hotspots & sparse spots),
 * while strictly guaranteeing sum(counts) === totalFish!
 */
export function distributeLakeFish(spotCount, totalFish) {
  const n = Math.min(MAX_SPOTS_PER_MAP, Math.max(1, spotCount));
  const minPerSpot = totalFish >= n * 2 ? 2 : 1;
  const remaining = Math.max(0, totalFish - n * minPerSpot);

  // Uneven exponential/Dirichlet-style weights for authentic lake fish clustering
  const weights = new Array(n);
  for (let i = 0; i < n; i++) {
    const u = Math.max(1e-5, Math.min(0.9999, Math.random()));
    weights[i] = Math.pow(-Math.log(1 - u), 1.32) + 0.12;
  }

  // Pick 1-2 lucky hotspot pegs ("ổ cá tụ") & 1-2 quiet pegs so distribution always feels vivid
  const hot1 = Math.floor(Math.random() * n);
  let hot2 = (hot1 + 1 + Math.floor(Math.random() * Math.max(1, n - 1))) % n;
  weights[hot1] *= 1.85 + Math.random() * 0.55;
  if (n >= 10) weights[hot2] *= 1.45 + Math.random() * 0.45;

  const quiet1 = (hot1 + Math.floor(n * 0.5)) % n;
  weights[quiet1] *= 0.28 + Math.random() * 0.2;

  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  const counts = new Array(n);
  let assigned = 0;
  for (let i = 0; i < n; i++) {
    const extra = Math.floor((weights[i] / weightSum) * remaining);
    counts[i] = minPerSpot + extra;
    assigned += counts[i];
  }

  // Distribute rounding remainder strictly so sum(counts) === totalFish
  let diff = totalFish - assigned;
  let guard = 0;
  while (diff > 0 && guard < 1000) {
    const idx = Math.floor(Math.random() * n);
    counts[idx] += 1;
    diff -= 1;
    guard++;
  }
  while (diff < 0 && guard < 1000) {
    const idx = Math.floor(Math.random() * n);
    if (counts[idx] > minPerSpot) {
      counts[idx] -= 1;
      diff += 1;
    }
    guard++;
  }

  return counts;
}

/**
 * Ensures `save.spots[zoneId]` exists, has valid length <= 20, and strictly sums to `totalFish`.
 */
export function ensureLakeSpots(save, zoneId) {
  if (!save.spots || typeof save.spots !== 'object') save.spots = {};
  const cfg = getLakeSpotConfig(zoneId);
  const existing = save.spots[zoneId];

  const validCounts =
    existing &&
    Array.isArray(existing.counts) &&
    existing.counts.length === cfg.spotCount &&
    existing.counts.every((v) => Number.isInteger(v) && v >= 0) &&
    existing.counts.reduce((a, b) => a + b, 0) === cfg.totalFish;

  if (!validCounts) {
    const counts = distributeLakeFish(cfg.spotCount, cfg.totalFish);
    save.spots[zoneId] = {
      spotCount: cfg.spotCount,
      totalFish: cfg.totalFish,
      activeSpot: 1 + Math.floor(Math.random() * cfg.spotCount),
      counts,
      drawsCount: existing?.drawsCount || 0,
    };
  } else {
    existing.spotCount = cfg.spotCount;
    existing.totalFish = cfg.totalFish;
    existing.activeSpot = clamp(Math.round(existing.activeSpot || 1), 1, cfg.spotCount);
  }
  return save.spots[zoneId];
}

export function getSpotTier(fishCount, avgPerSpot) {
  const ratio = fishCount / Math.max(1, avgPerSpot);
  if (ratio >= 1.45) {
    return { id: 'hot', icon: '🔥', label: 'Ổ cá lớn', color: '#ff9248', badgeClass: 'tier-hot' };
  }
  if (ratio >= 1.05) {
    return { id: 'good', icon: '🐟', label: 'Nhiều cá', color: '#42e0be', badgeClass: 'tier-good' };
  }
  if (ratio >= 0.72) {
    return { id: 'normal', icon: '〰️', label: 'Trung bình', color: '#9ed2e6', badgeClass: 'tier-normal' };
  }
  return { id: 'sparse', icon: '🪨', label: 'Thưa cá', color: '#94a3b8', badgeClass: 'tier-sparse' };
}

/**
 * Computes active spot stats & gameplay multipliers for the player's current peg.
 */
export function getSpotModifiers(save, zoneId) {
  const state = ensureLakeSpots(save, zoneId);
  const idx = clamp(state.activeSpot - 1, 0, state.spotCount - 1);
  const fishCount = state.counts[idx];
  const avgPerSpot = state.totalFish / state.spotCount;
  const ratio = fishCount / Math.max(1, avgPerSpot);
  const tier = getSpotTier(fishCount, avgPerSpot);

  const shadowCount = clamp(Math.round(4.5 + ratio * 5.5), 3, 18);
  const biteMult = clamp(0.62 + ratio * 0.44, 0.56, 1.78);
  const rarityMult = clamp(0.86 + ratio * 0.18, 0.85, 1.38);
  const normPos = state.spotCount > 1 ? idx / (state.spotCount - 1) - 0.5 : 0;
  const scenicOffsetX = normPos * 5.6; // Gentle 3D camera shift along the lake shoreline!

  return {
    activeSpot: state.activeSpot,
    spotCount: state.spotCount,
    fishCount,
    totalFish: state.totalFish,
    avgPerSpot,
    ratio,
    tier,
    shadowCount,
    biteMult,
    rarityMult,
    scenicOffsetX,
    counts: state.counts,
    drawsCount: state.drawsCount || 0,
  };
}

/**
 * Picks a uniformly random spot number (1..spotCount), avoiding repeating the current peg when possible.
 */
export function rollRandomSpot(save, zoneId, avoidCurrent = true) {
  const state = ensureLakeSpots(save, zoneId);
  if (state.spotCount <= 1) return 1;
  let picked = 1 + Math.floor(Math.random() * state.spotCount);
  if (avoidCurrent && picked === state.activeSpot) {
    picked = (picked % state.spotCount) + 1;
  }
  return picked;
}

export function applyDrawnSpot(save, zoneId, spotNumber) {
  const state = ensureLakeSpots(save, zoneId);
  state.activeSpot = clamp(Math.round(spotNumber), 1, state.spotCount);
  state.drawsCount = (state.drawsCount || 0) + 1;
  return getSpotModifiers(save, zoneId);
}

/**
 * Randomly redistributes the EXACT SAME fixed `totalFish` across the lake's spots!
 */
export function reshuffleLakeFish(save, zoneId) {
  const state = ensureLakeSpots(save, zoneId);
  state.counts = distributeLakeFish(state.spotCount, state.totalFish);
  return getSpotModifiers(save, zoneId);
}

/**
 * Called after catching a fish: keeps total fish in the lake STRICTLY CONSTANT by
 * migrating 1 fish from the active spot (if > 2) to a random other spot in the lake.
 */
export function onFishCaughtAtSpot(save, zoneId) {
  const state = ensureLakeSpots(save, zoneId);
  if (state.spotCount <= 1) return;
  const idx = clamp(state.activeSpot - 1, 0, state.spotCount - 1);
  if (state.counts[idx] <= 2) return;

  let dest = Math.floor(Math.random() * state.spotCount);
  if (dest === idx) dest = (dest + 1) % state.spotCount;
  state.counts[idx] -= 1;
  state.counts[dest] += 1;
}
