/**
 * Fair Conditional Bucket RNG with Streak Protection (Pity System).
 * Combines:
 *  - Base species bucket weights
 *  - Zone & time-of-day filtering (dawn/day/dusk/night)
 *  - Cast depth weighting (farther/deeper casts favor bigger & rarer deep species)
 *  - Weather bonus (cloudy/overcast/rain boosts rare odds)
 *  - Bait rarity bias (higher bait reduces junk and lifts Rare/Epic/Legendary)
 *  - Streak Protection (escalates non-common & rare odds after common/fail streaks)
 */

import { RARITY, RARITY_META } from '../config/constants.js?v=21';
import { getFishForZone } from '../config/fishData.js?v=21';
import { getFishDiet } from '../config/fishDataExtra.js?v=21';
import { checkBossSummon, rollTreasureCatch } from './expansionSystems.js?v=21';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export class FairFishingRNG {
  /**
   * Computes adjusted weights for every eligible species in the current conditions.
   */
  static computeCandidates({ zoneId, depthNorm, timePeriod, weatherMeta, baitTier, floatTier = null, streaks, nest, lureActive = false, skillLuckBoost = 0, worldEvent = null, inHotspot = false }) {
    const zoneFish = getFishForZone(zoneId);
    // Strict time-of-day filter first
    let activePool = zoneFish.filter((f) => f.activeTimes.includes(timePeriod));
    if (activePool.length === 0) {
      activePool = zoneFish;
    }

    const commonStreak = streaks?.commonStreak || 0;
    const failStreak = streaks?.failStreak || 0;
    const rareDryStreak = streaks?.rareDryStreak || 0;

    const isDark = timePeriod === 'night' || timePeriod === 'dusk';
    const floatNightMult = isDark && floatTier?.nightRarityBoost ? floatTier.nightRarityBoost : 1.0;
    const baitNightMult = isDark && baitTier?.nightRarityBoost ? baitTier.nightRarityBoost : 1.0;
    const eventRarityMult =
      worldEvent && worldEvent.zoneId === zoneId && Date.now() < worldEvent.endsAt
        ? inHotspot
          ? worldEvent.rarityMult || 1.6
          : 1 + ((worldEvent.rarityMult || 1.6) - 1) * 0.45
        : 1.0;

    const rarityBias = clamp((baitTier?.rarityBias || 0) + (nest?.rarityBonus || 0) + (skillLuckBoost || 0), 0, 1.55);
    const weatherBoost = (weatherMeta?.rarityBoost || 1.0) * floatNightMult * baitNightMult * eventRarityMult;

    const weighted = activePool.map((fish) => {
      let w = fish.weight;
      const tierIdx = RARITY_META[fish.rarity].tierIndex; // 0=Common .. 4=Legendary

      // 1. Depth affinity multiplier
      const [dMin, dMax] = fish.depthRange;
      if (depthNorm >= dMin && depthNorm <= dMax) {
        const center = (dMin + dMax) * 0.5;
        const closeness = 1 - Math.abs(depthNorm - center) / Math.max(0.25, (dMax - dMin) * 0.7);
        w *= 1.15 + clamp(closeness, 0, 1) * 0.45;
      } else {
        const dist = depthNorm < dMin ? dMin - depthNorm : depthNorm - dMax;
        // Steep falloff outside preferred depth layer so casting deep genuinely matters
        w *= Math.max(0.04, Math.exp(-dist * 7.5));
      }

      // Deep-water bonus for large/rare species
      if (depthNorm >= 0.62 && tierIdx >= 2) {
        w *= 1 + (depthNorm - 0.62) * (0.65 + tierIdx * 0.35);
      }

      // 2. Weather rarity boost (overcast & rain excite uncommon/rare predators)
      if (tierIdx >= 1 && weatherBoost > 1) {
        w *= 1 + (weatherBoost - 1) * (0.7 + tierIdx * 0.35);
      }

      // 3. Bait rarity bias & junk suppression
      if (fish.isJunk) {
        w *= Math.max(0.18, 1 - rarityBias * 0.85);
      } else if (tierIdx >= 1 && rarityBias > 0) {
        const tierMult = [1.0, 1.35, 1.9, 2.55, 3.2][tierIdx];
        w *= 1 + rarityBias * (tierMult - 1);
      }

      // 3b. Diet affinity of the equipped bait, groundbait nest, and active Lure retrieve!
      if (!fish.isJunk) {
        const diet = getFishDiet(fish);
        w *= clamp(baitTier?.dietAffinity?.[diet] ?? 1, 0.12, 3);
        w *= clamp(nest?.dietAffinity?.[diet] ?? 1, 0.3, 3);
        if (lureActive) {
          if (diet === 'predator') w *= 1.8;
          else if (diet === 'herbivore' || diet === 'plankton') w *= 0.65;
        }
      }

      // 4. Streak Protection (Anti-dry-streak & failure compassion)
      if (commonStreak >= 3) {
        const excess = commonStreak - 2;
        if (tierIdx === 0) {
          // Gently push down common/junk weight; virtually guarantee Uncommon+ at 6+ streak
          w *= commonStreak >= 6 ? 0.06 : Math.max(0.2, 1 - excess * 0.22);
        } else {
          w *= 1 + excess * (0.28 + tierIdx * 0.14);
        }
      }

      if (failStreak >= 2 && tierIdx >= 1 && tierIdx <= 3) {
        w *= 1 + Math.min(failStreak, 5) * 0.18;
      }

      if (rareDryStreak >= 6 && tierIdx >= 2) {
        const dryExcess = rareDryStreak - 5;
        w *= 1 + dryExcess * (0.22 + (tierIdx - 1) * 0.12);
      }

      return { fish, weight: Math.max(0.01, w) };
    });

    const totalWeight = weighted.reduce((acc, item) => acc + item.weight, 0);
    return { candidates: weighted, totalWeight };
  }

  /**
   * Draws a species and generates its concrete specimen dimensions, reward, and streak bonus flag.
   */
  static rollCatch(params) {
    const activeEvent =
      params.worldEvent && params.worldEvent.zoneId === params.zoneId && Date.now() < params.worldEvent.endsAt
        ? params.worldEvent
        : null;

    // 1. Named Lake Boss summoning roll (when time + weather + bait / Boss Lure align!)
    if (!params.skipSpecial) {
      const bossCatch = checkBossSummon({
        zoneId: params.zoneId,
        depthNorm: params.depthNorm,
        timePeriod: params.timePeriod,
        weatherId: params.weatherId || params.weatherMeta?.id || 'clear',
        baitId: params.baitTier?.id || 'bait_bread',
        inHotspot: Boolean(params.inHotspot),
        hasEvent: Boolean(activeEvent),
      });
      if (bossCatch) return bossCatch;

      // 2. Sunken Treasure Chest / Ancient Message Bottle roll!
      const treasure = rollTreasureCatch({
        depthNorm: params.depthNorm,
        rigMode: params.rigMode || 'mid',
        treasureMult: activeEvent ? (params.inHotspot ? activeEvent.treasureMult || 1.5 : 1.2) : 1.0,
        luckBoost: params.skillLuckBoost || 0,
      });
      if (treasure) return treasure;
    }

    const { candidates, totalWeight } = FairFishingRNG.computeCandidates(params);
    let r = Math.random() * totalWeight;
    let chosen = candidates[candidates.length - 1].fish;

    for (const entry of candidates) {
      r -= entry.weight;
      if (r <= 0) {
        chosen = entry.fish;
        break;
      }
    }

    // Generate specimen size & weight with slight positive skew toward deeper water
    const depthSkew = clamp((params.depthNorm - 0.35) * 0.28 + (params.inHotspot ? 0.1 : 0), -0.08, 0.26);
    // Bell-shaped random centered around 0.45 + depthSkew
    const u = clamp((Math.random() + Math.random()) * 0.5 + depthSkew, 0.02, 0.995);

    const [minCm, maxCm] = chosen.sizeRange;
    const [minKg, maxKg] = chosen.weightRange;
    const sizeCm = Math.round((minCm + (maxCm - minCm) * u) * 10) / 10;
    // Weight scales slightly super-linearly with length
    const weightKg = Math.round((minKg + (maxKg - minKg) * Math.pow(u, 1.32)) * 100) / 100;

    // Trophy size factor + World Event coin bonus
    const isTrophy = !chosen.isJunk && u >= 0.86;
    const eventCoinMult = activeEvent ? (params.inHotspot ? activeEvent.coinMult || 1.25 : 1 + ((activeEvent.coinMult || 1.25) - 1) * 0.5) : 1.0;
    const sizeMultiplier = (0.82 + u * 0.46 + (isTrophy ? 0.18 : 0)) * eventCoinMult;
    const valueCoins = Math.max(1, Math.round(chosen.baseValue * sizeMultiplier));
    const valueXp = Math.max(1, Math.round(chosen.baseXp * (0.88 + u * 0.32)));

    const streakProtected =
      RARITY_META[chosen.rarity].tierIndex >= 1 &&
      ((params.streaks?.commonStreak || 0) >= 3 || (params.streaks?.rareDryStreak || 0) >= 6);

    return {
      fish: chosen,
      sizeCm,
      weightKg,
      sizePercentile: u,
      isTrophy,
      valueCoins,
      valueXp,
      streakProtected,
    };
  }

  /**
   * Updates streak counters after a catch or failed attempt.
   */
  static updateStreaksAfterCatch(streaks, fish) {
    streaks.failStreak = 0;
    const tierIdx = RARITY_META[fish.rarity].tierIndex;

    if (tierIdx === 0 || fish.isJunk) {
      streaks.commonStreak += 1;
      streaks.rareDryStreak += 1;
    } else if (tierIdx === 1) {
      streaks.commonStreak = 0;
      streaks.rareDryStreak += 1;
    } else {
      // Rare / Epic / Legendary caught!
      streaks.commonStreak = 0;
      streaks.rareDryStreak = 0;
    }
  }

  static updateStreaksAfterFail(streaks) {
    streaks.failStreak += 1;
  }

  /**
   * Picks a decorative ambient fish shadow species appropriate for current zone & time.
   */
  static pickAmbientSpecies(zoneId, timePeriod, depthNorm) {
    const zoneFish = getFishForZone(zoneId).filter((f) => !f.isJunk);
    let pool = zoneFish.filter((f) => f.activeTimes.includes(timePeriod));
    if (pool.length === 0) pool = zoneFish;

    // Filter softly by depth band
    const depthFiltered = pool.filter(
      (f) => depthNorm >= f.depthRange[0] - 0.18 && depthNorm <= f.depthRange[1] + 0.18
    );
    const finalPool = depthFiltered.length > 0 ? depthFiltered : pool;
    const total = finalPool.reduce((s, f) => s + Math.sqrt(f.weight) + 1.5, 0);
    let r = Math.random() * total;
    for (const f of finalPool) {
      r -= Math.sqrt(f.weight) + 1.5;
      if (r <= 0) return f;
    }
    return finalPool[0];
  }
}
