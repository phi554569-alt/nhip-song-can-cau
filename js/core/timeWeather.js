/**
 * Day/night cycle (thời gian thật / 2: 1 full 24h in-game day = 12 real hours = 43200 seconds;
 * 1 in-game hour = 30 real minutes, 1 in-game minute = 30 real seconds)
 * and smooth dynamic weather transitions affecting bite speed, rarity, and optics.
 */

import {
  DAY_CYCLE_SECONDS,
  TIME_PERIODS,
  TIME_PERIOD_META,
  WEATHER_META,
  WEATHER_TYPES,
} from '../config/constants.js?v=21';
import { COSMIC_EVENTS, SEASONS, SEASON_BY_ID } from './v3Systems.js?v=21';

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function rgbStr(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export class TimeWeatherSystem {
  constructor(worldSave) {
    this.hours = typeof worldSave.timeHours === 'number' ? worldSave.timeHours % 24 : 7.75;
    this.weather = WEATHER_META[worldSave.weather] ? worldSave.weather : WEATHER_TYPES.CLEAR;
    this.weatherTimer = typeof worldSave.weatherTimer === 'number' ? worldSave.weatherTimer : 95;
    this.season = SEASON_BY_ID[worldSave.season] ? worldSave.season : 'spring';
    this.seasonTimer = typeof worldSave.seasonTimer === 'number' ? worldSave.seasonTimer : 480;
    this.cosmicEvent = COSMIC_EVENTS[worldSave.cosmicEvent] ? worldSave.cosmicEvent : 'none';
    this.cosmicTimer = typeof worldSave.cosmicTimer === 'number' ? worldSave.cosmicTimer : 0;

    const meta = WEATHER_META[this.weather];
    this.cloudCover = meta.cloudCover;
    this.rainIntensity = meta.rainIntensity;
    this.causticMult = meta.causticMult;
  }

  getSeasonMeta() {
    return SEASON_BY_ID[this.season] || SEASONS[0];
  }

  getCosmicMeta() {
    return COSMIC_EVENTS[this.cosmicEvent] || COSMIC_EVENTS.none;
  }

  setSeason(seasonId, worldSave) {
    if (!SEASON_BY_ID[seasonId]) return null;
    this.season = seasonId;
    this.seasonTimer = 600;
    if (worldSave) {
      worldSave.season = this.season;
      worldSave.seasonTimer = this.seasonTimer;
    }
    return SEASON_BY_ID[seasonId];
  }

  triggerCosmicEvent(eventId, durationSec = 180, worldSave = null) {
    if (!COSMIC_EVENTS[eventId]) return null;
    this.cosmicEvent = eventId;
    this.cosmicTimer = eventId === 'none' ? 0 : durationSec;
    if (eventId !== 'none') {
      // Shift to atmospheric twilight/night so Blood Moon & Aurora shine dramatically!
      this.hours = eventId === 'blood_moon' ? 22.4 : 23.1;
      this.weather = WEATHER_TYPES.CLEAR;
      this.cloudCover = 0.16;
      this.rainIntensity = 0;
    }
    if (worldSave) {
      worldSave.timeHours = this.hours;
      worldSave.weather = this.weather;
      worldSave.cosmicEvent = this.cosmicEvent;
      worldSave.cosmicTimer = this.cosmicTimer;
    }
    return COSMIC_EVENTS[eventId];
  }

  update(dt, worldSave, isOnlineRoom = false) {
    // 24 in-game hours per 43200 real seconds = 1 in-game hour per 1800 real seconds (30 real minutes)
    const hoursPerSec = 24 / DAY_CYCLE_SECONDS;
    this.hours = (this.hours + dt * hoursPerSec) % 24;

    // 4-Season cycle (~8 real minutes per season)
    this.seasonTimer -= dt;
    if (this.seasonTimer <= 0) {
      const idx = SEASONS.findIndex((s) => s.id === this.season);
      this.season = SEASONS[(idx + 1) % SEASONS.length].id;
      this.seasonTimer = 480;
    }

    // Rare Cosmic Event countdown (Blood Moon / Aurora Surge)
    if (this.cosmicEvent !== 'none') {
      this.cosmicTimer -= dt;
      if (this.cosmicTimer <= 0) {
        this.cosmicEvent = 'none';
        this.cosmicTimer = 0;
      }
    } else if (this.getPeriod() === TIME_PERIODS.NIGHT && Math.random() < dt * 0.0012) {
      this.cosmicEvent = Math.random() < 0.5 ? 'blood_moon' : 'aurora_surge';
      this.cosmicTimer = 180;
    }

    if (!isOnlineRoom) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this._pickNextWeather();
        // Hold each weather pattern 3-6 real minutes (6-12 in-game minutes)
        this.weatherTimer = 180 + Math.random() * 180;
      }
    }

    const target = WEATHER_META[this.weather] || WEATHER_META.clear;
    const blend = Math.min(1, dt * 0.45);
    this.cloudCover = lerp(this.cloudCover, target.cloudCover, blend);
    this.rainIntensity = lerp(this.rainIntensity, target.rainIntensity, blend);
    this.causticMult = lerp(this.causticMult, target.causticMult, blend);

    if (worldSave) {
      worldSave.timeHours = this.hours;
      worldSave.weather = this.weather;
      worldSave.weatherTimer = this.weatherTimer;
      worldSave.season = this.season;
      worldSave.seasonTimer = this.seasonTimer;
      worldSave.cosmicEvent = this.cosmicEvent;
      worldSave.cosmicTimer = this.cosmicTimer;
    }
  }

  /** Applies an immediate atmosphere preset (Dawn Mist, Clear Day, Heavy Storm, Night, Blood Moon, Aurora). */
  applyPreset(presetId, worldSave) {
    if (presetId === 'blood_moon') {
      const ev = this.triggerCosmicEvent('blood_moon', 210, worldSave);
      return { timeHours: this.hours, weather: this.weather, cosmicEvent: this.cosmicEvent, label: `🩸 ${ev.name} — Cá Đột Biến ×6.5!` };
    }
    if (presetId === 'aurora_surge') {
      const ev = this.triggerCosmicEvent('aurora_surge', 210, worldSave);
      return { timeHours: this.hours, weather: this.weather, cosmicEvent: this.cosmicEvent, label: `🌌 ${ev.name} — Cá Bạch Tạng & Hoàng Kim bùng nổ!` };
    }
    const presets = {
      dawn:  { timeHours: 6.15,  weather: WEATHER_TYPES.CLOUDY, label: '🌅 Bình minh (Sương sớm · Mây nhẹ)' },
      day:   { timeHours: 10.5,  weather: WEATHER_TYPES.CLEAR,  label: '☀️ Ban ngày nắng gắt (Cắn −28%)' },
      storm: { timeHours: 15.25, weather: WEATHER_TYPES.STORM,  label: '⛈️ Giông bão sấm chớp (Hiếm ×1.85)' },
      night: { timeHours: 22.25, weather: WEATHER_TYPES.RAIN,   label: '🌙 Đêm mưa phùn (Cắn +55% · Đèn pin)' },
    };
    const p = presets[presetId];
    if (!p) return null;
    this.cosmicEvent = 'none';
    this.cosmicTimer = 0;
    this.hours = p.timeHours;
    this.weather = p.weather;
    this.weatherTimer = 240;
    const target = WEATHER_META[this.weather] || WEATHER_META.clear;
    this.cloudCover = target.cloudCover;
    this.rainIntensity = target.rainIntensity;
    this.causticMult = target.causticMult;
    if (worldSave) {
      worldSave.timeHours = this.hours;
      worldSave.weather = this.weather;
      worldSave.weatherTimer = this.weatherTimer;
      worldSave.cosmicEvent = 'none';
      worldSave.cosmicTimer = 0;
    }
    return p;
  }

  _pickNextWeather() {
    // Soft Markov transitions so weather evolves naturally across Clear -> Cloudy -> Overcast -> Rain -> Storm
    const transitionMap = {
      clear: [
        [WEATHER_TYPES.CLEAR, 42],
        [WEATHER_TYPES.CLOUDY, 40],
        [WEATHER_TYPES.OVERCAST, 14],
        [WEATHER_TYPES.RAIN, 4],
      ],
      cloudy: [
        [WEATHER_TYPES.CLEAR, 28],
        [WEATHER_TYPES.CLOUDY, 32],
        [WEATHER_TYPES.OVERCAST, 26],
        [WEATHER_TYPES.RAIN, 12],
        [WEATHER_TYPES.STORM, 2],
      ],
      overcast: [
        [WEATHER_TYPES.CLEAR, 12],
        [WEATHER_TYPES.CLOUDY, 28],
        [WEATHER_TYPES.OVERCAST, 24],
        [WEATHER_TYPES.RAIN, 28],
        [WEATHER_TYPES.STORM, 8],
      ],
      rain: [
        [WEATHER_TYPES.CLEAR, 6],
        [WEATHER_TYPES.CLOUDY, 24],
        [WEATHER_TYPES.OVERCAST, 36],
        [WEATHER_TYPES.RAIN, 20],
        [WEATHER_TYPES.STORM, 14],
      ],
      storm: [
        [WEATHER_TYPES.CLOUDY, 16],
        [WEATHER_TYPES.OVERCAST, 38],
        [WEATHER_TYPES.RAIN, 36],
        [WEATHER_TYPES.STORM, 10],
      ],
    };

    const options = transitionMap[this.weather] || transitionMap.clear;
    const total = options.reduce((sum, [, w]) => sum + w, 0);
    let r = Math.random() * total;
    for (const [type, weight] of options) {
      r -= weight;
      if (r <= 0) {
        this.weather = type;
        return;
      }
    }
  }

  getPeriod() {
    const h = this.hours;
    if (h >= 5.0 && h < 7.5) return TIME_PERIODS.DAWN;
    if (h >= 7.5 && h < 17.5) return TIME_PERIODS.DAY;
    if (h >= 17.5 && h < 19.5) return TIME_PERIODS.DUSK;
    return TIME_PERIODS.NIGHT;
  }

  getPeriodMeta() {
    return TIME_PERIOD_META[this.getPeriod()];
  }

  getWeatherMeta() {
    return WEATHER_META[this.weather];
  }

  getFormattedClock() {
    const totalMins = Math.floor(this.hours * 60);
    const hh = Math.floor(totalMins / 60) % 24;
    const mm = totalMins % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  /**
   * Returns 0 at deepest night, 1 at bright midday.
   */
  getDaylightFactor() {
    const h = this.hours;
    if (h >= 8.0 && h <= 16.5) return 1.0;
    if (h >= 20.5 || h <= 4.2) return 0.08;
    if (h > 4.2 && h < 8.0) {
      const t = (h - 4.2) / 3.8;
      return 0.08 + 0.92 * (t * t * (3 - 2 * t));
    }
    const t = (h - 16.5) / 4.0;
    return 1.0 - 0.92 * (t * t * (3 - 2 * t));
  }

  /**
   * Smoothly interpolated sky gradient & water lighting tint for the active zone.
   */
  getAtmosphere(zone) {
    const sky = zone.skyAccent;
    const nightTop = hexToRgb(sky.nightTop);
    const nightHor = hexToRgb(sky.nightHorizon);
    const dawnTop = hexToRgb(sky.dawnTop);
    const dawnHor = hexToRgb(sky.dawnHorizon);
    const dayTop = hexToRgb(sky.dayTop);
    const dayHor = hexToRgb(sky.dayHorizon);
    const duskTop = hexToRgb(sky.duskTop);
    const duskHor = hexToRgb(sky.duskHorizon);

    const h = this.hours;
    let topRgb;
    let horRgb;

    if (h >= 4.5 && h < 6.3) {
      const t = (h - 4.5) / 1.8;
      topRgb = lerpRgb(nightTop, dawnTop, t);
      horRgb = lerpRgb(nightHor, dawnHor, t);
    } else if (h >= 6.3 && h < 8.4) {
      const t = (h - 6.3) / 2.1;
      topRgb = lerpRgb(dawnTop, dayTop, t);
      horRgb = lerpRgb(dawnHor, dayHor, t);
    } else if (h >= 8.4 && h < 16.6) {
      topRgb = dayTop;
      horRgb = dayHor;
    } else if (h >= 16.6 && h < 18.6) {
      const t = (h - 16.6) / 2.0;
      topRgb = lerpRgb(dayTop, duskTop, t);
      horRgb = lerpRgb(dayHor, duskHor, t);
    } else if (h >= 18.6 && h < 20.5) {
      const t = (h - 18.6) / 1.9;
      topRgb = lerpRgb(duskTop, nightTop, t);
      horRgb = lerpRgb(duskHor, nightHor, t);
    } else {
      topRgb = nightTop;
      horRgb = nightHor;
    }

    // Desaturate slightly during overcast / rain
    const grayAmt = Math.max(0, (this.cloudCover - 0.35) * 0.52);
    if (grayAmt > 0) {
      const topLum = topRgb[0] * 0.3 + topRgb[1] * 0.59 + topRgb[2] * 0.11;
      const horLum = horRgb[0] * 0.3 + horRgb[1] * 0.59 + horRgb[2] * 0.11;
      topRgb = lerpRgb(topRgb, [topLum * 0.85, topLum * 0.9, topLum * 0.96], grayAmt);
      horRgb = lerpRgb(horRgb, [horLum * 0.86, horLum * 0.9, horLum * 0.95], grayAmt);
    }

    // Subtle 4-Season atmospheric color grading + dramatic Cosmic Event (Blood Moon / Aurora Surge) sky!
    const seasonMeta = this.getSeasonMeta();
    const daylight = this.getDaylightFactor();
    if (seasonMeta && daylight > 0.25) {
      const sAmt = this.season === 'autumn' ? 0.14 : this.season === 'winter' ? 0.18 : 0.08;
      horRgb = lerpRgb(horRgb, seasonMeta.tintRgb, sAmt * daylight);
    }
    const isBloodMoon = this.cosmicEvent === 'blood_moon';
    const isAurora = this.cosmicEvent === 'aurora_surge';
    if (isBloodMoon) {
      topRgb = lerpRgb(topRgb, [56, 10, 22], 0.72);
      horRgb = lerpRgb(horRgb, [158, 28, 42], 0.78);
    } else if (isAurora) {
      topRgb = lerpRgb(topRgb, [10, 32, 64], 0.65);
      horRgb = lerpRgb(horRgb, [24, 152, 138], 0.56);
    }

    const starAlpha = Math.max(0, (0.36 - daylight) / 0.28) * (1 - this.cloudCover * 0.78);

    // Sun position across 05:30 -> 19:00
    const sunProgress = (h - 5.5) / 13.5;
    const sunVisible = sunProgress >= -0.06 && sunProgress <= 1.06;

    // Moon position across 19:00 -> 05:30
    const moonHours = h >= 19.0 ? h - 19.0 : h + 5.0;
    const moonProgress = moonHours / 10.5;
    const moonVisible = h >= 18.7 || h <= 5.8 || isBloodMoon || isAurora;

    const wMeta = WEATHER_META[this.weather] || WEATHER_META.clear;
    return {
      hours: h,
      weatherId: this.weather,
      season: this.season,
      seasonMeta,
      cosmicEvent: this.cosmicEvent,
      cosmicMeta: this.getCosmicMeta(),
      waveBoost: wMeta.waveBoost || 0,
      skyTop: rgbStr(topRgb),
      skyHorizon: rgbStr(horRgb),
      skyTopRgb: topRgb,
      skyHorizonRgb: horRgb,
      daylight,
      starAlpha,
      sunProgress,
      sunVisible,
      moonProgress,
      moonVisible,
      cloudCover: this.cloudCover,
      rainIntensity: this.rainIntensity,
      causticStrength: Math.max(0.14, daylight * this.causticMult),
      period: this.getPeriod(),
    };
  }
}
