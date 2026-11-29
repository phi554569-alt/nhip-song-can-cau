/**
 * Angler physical condition: hunger (Đói), thirst (Khát) and energy (Thể lực), 0..100.
 * - Hunger/thirst drain over real time (faster while working, sunny heat, cold zone).
 * - Sunny daytime weather ('clear' with daylight > 0.52) drains energy significantly faster than
 *   cloudy / overcast / rain / storm weather (both active effort & passive sun fatigue).
 * - Low values lower casting range and reeling strength; at 0 the angler cannot fish.
 */

import { WEATHER_META } from '../config/constants.js?v=21';

const clamp = (v, min = 0, max = 100) => (v < min ? min : v > max ? max : v);

/** Computes live weather impact on energy drain, recovery & thirst (hot sun drains fastest!). */
export function getWeatherEnergyMeta(weatherId = 'cloudy', daylight = 1) {
  const meta = WEATHER_META[weatherId] || WEATHER_META.cloudy;
  const isHotSun = weatherId === 'clear' && daylight > 0.52;
  if (weatherId === 'clear' && !isHotSun) {
    // Clear cool starry night — no scorching sun fatigue
    return {
      isHotSun: false,
      energyDrainMult: 0.92,
      energyRegenMult: 1.05,
      thirstMult: 0.95,
      sunFatigue: 0,
      badge: null,
    };
  }
  return {
    isHotSun,
    energyDrainMult: meta.energyDrainMult ?? 1.0,
    energyRegenMult: meta.energyRegenMult ?? 1.0,
    thirstMult: meta.thirstMult ?? 1.0,
    sunFatigue: isHotSun ? (meta.sunFatigue ?? 0.24) : 0,
    badge: isHotSun ? '☀️ Nắng gắt: hao lực nhanh' : null,
  };
}

const WARN_TEXT = {
  hunger: [
    null,
    '🍙 Bụng bắt đầu cồn cào — hãy ăn gì đó (phím E).',
    '⚠️ Sắp đói lả! Ăn ngay kẻo mất sức (phím E).',
  ],
  thirst: [
    null,
    '💧 Cổ họng khô rát — uống nước thôi (phím Q).',
    '⚠️ Khát cháy cổ! Uống nước ngay (phím Q).',
  ],
  energy: [
    null,
    '😮‍💨 Bạn bắt đầu mệt. Nghỉ tay, ăn uống hoặc dùng nước tăng lực.',
    '⚠️ Thể lực cạn kiệt! Cần nghỉ ngơi hoặc cà phê / nước tăng lực.',
  ],
};

export class AnglerStatus {
  constructor(save) {
    this.save = save;
    this.data = save.angler;
    this.warnLevel = { hunger: 0, thirst: 0, energy: 0 };
  }

  update(dt, ctx = {}) {
    const d = this.data;
    const working = ctx.reeling || ctx.charging;
    const wEnergy = getWeatherEnergyMeta(ctx.weatherId || 'cloudy', ctx.daylight ?? 1);

    const drainMult = ctx.needDrainMult ?? 1.0;
    let hungerRate = 0.115 * drainMult;
    let thirstRate = 0.16 * drainMult * wEnergy.thirstMult;
    if (ctx.zoneId === 'frozen_lake') hungerRate *= 1.3;
    if (working) {
      hungerRate *= 1.5;
      thirstRate *= 1.4;
    }
    d.hunger = clamp(d.hunger - hungerRate * dt);
    d.thirst = clamp(d.thirst - thirstRate * dt);

    // Sitting inside the lakeside tent shade slightly eases passive sun heat (still drains faster than other weather!)
    const shadeFactor = ctx.inShade ? 0.78 : 1.0;
    let dEnergy;
    if (ctx.reeling) {
      dEnergy = -(1.2 + (ctx.surging ? 1.2 : 0)) * drainMult * wEnergy.energyDrainMult;
    } else if (ctx.charging) {
      dEnergy = -0.45 * drainMult * wEnergy.energyDrainMult;
    } else if (wEnergy.isHotSun) {
      // Scorching sun steadily saps stamina even while waiting or standing outside!
      const waitHeat = ctx.waiting ? 0.14 : 0.0;
      dEnergy = -(wEnergy.sunFatigue + waitHeat) * drainMult * shadeFactor;
      if (d.hunger <= 25 || d.thirst <= 25) dEnergy -= 0.25 * drainMult;
    } else {
      dEnergy = d.hunger > 25 && d.thirst > 25 ? 1.2 * wEnergy.energyRegenMult : -0.2;
    }
    d.energy = clamp(d.energy + dEnergy * dt);

    return this._collectWarnings();
  }

  _collectWarnings() {
    const out = [];
    for (const key of ['hunger', 'thirst', 'energy']) {
      const v = this.data[key];
      const level = v < 12 ? 2 : v < 30 ? 1 : 0;
      const prev = this.warnLevel[key];
      if (level > prev) {
        out.push({ key, msg: WARN_TEXT[key][level], variant: 'warn' });
        this.warnLevel[key] = level;
      } else if (v >= 40 && prev !== 0) {
        this.warnLevel[key] = 0;
      } else if (level < prev && v >= 30) {
        this.warnLevel[key] = level;
      }
    }
    return out;
  }

  /** Performance multipliers applied to casting & reeling. */
  getModifiers() {
    const d = this.data;
    const f = (v, th) => (v >= th ? 1 : 0.55 + 0.45 * (v / th));
    const perf = Math.min(f(d.hunger, 25), f(d.thirst, 25), f(d.energy, 30));
    const exhausted = d.hunger <= 0.5 || d.thirst <= 0.5 || d.energy <= 0.5;
    return {
      perf,
      castMult: 0.8 + 0.2 * perf,
      level: exhausted ? 'exhausted' : perf < 0.75 ? 'tired' : 'ok',
      issues: [
        ...(d.hunger < 30 ? ['hunger'] : []),
        ...(d.thirst < 30 ? ['thirst'] : []),
        ...(d.energy < 30 ? ['energy'] : []),
      ],
    };
  }

  getBlockReason() {
    const d = this.data;
    if (d.hunger <= 0.5) return '🍙 Bạn đói lả không cầm nổi cần! Ăn gì đó (phím E hoặc Cửa hàng B).';
    if (d.thirst <= 0.5) return '💧 Bạn khát khô cổ! Uống nước (phím Q hoặc Cửa hàng B).';
    if (d.energy <= 0.5) return '⚡ Bạn kiệt sức! Ăn uống hoặc dùng nước tăng lực để hồi thể lực.';
    return null;
  }

  consume(item) {
    const d = this.data;
    const before = { hunger: d.hunger, thirst: d.thirst, energy: d.energy };
    d.hunger = clamp(d.hunger + (item.hunger || 0));
    d.thirst = clamp(d.thirst + (item.thirst || 0));
    d.energy = clamp(d.energy + (item.energy || 0));
    return {
      hunger: Math.round(d.hunger - before.hunger),
      thirst: Math.round(d.thirst - before.thirst),
      energy: Math.round(d.energy - before.energy),
    };
  }
}
