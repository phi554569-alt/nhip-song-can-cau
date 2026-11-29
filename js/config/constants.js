/**
 * Core game constants: FSM states, rarities, time periods, weather, and physics tuning.
 */

export const GAME_STATES = Object.freeze({
  MENU: 'MENU',
  IDLE: 'IDLE',
  CHARGING: 'CHARGING',
  FLYING: 'FLYING',
  WAITING: 'WAITING',
  BITE: 'BITE',
  REELING: 'REELING',
  CATCH: 'CATCH',
  RETRIEVING: 'RETRIEVING',
  SHOP: 'SHOP',
  INVENTORY: 'INVENTORY',
  SPOT_DRAW: 'SPOT_DRAW',
  MULTIPLAYER: 'MULTIPLAYER',
  HUB: 'HUB',
  JOURNAL: 'JOURNAL',
  MAP: 'MAP',
});

export const GAMEPLAY_STATES = new Set([
  GAME_STATES.IDLE,
  GAME_STATES.CHARGING,
  GAME_STATES.FLYING,
  GAME_STATES.WAITING,
  GAME_STATES.BITE,
  GAME_STATES.REELING,
  GAME_STATES.CATCH,
  GAME_STATES.RETRIEVING,
]);

export const OVERLAY_STATES = new Set([
  GAME_STATES.SHOP,
  GAME_STATES.INVENTORY,
  GAME_STATES.SPOT_DRAW,
  GAME_STATES.MULTIPLAYER,
  GAME_STATES.HUB,
  GAME_STATES.JOURNAL,
  GAME_STATES.MAP,
]);

export const RARITY = Object.freeze({
  COMMON: 'Common',
  UNCOMMON: 'Uncommon',
  RARE: 'Rare',
  EPIC: 'Epic',
  LEGENDARY: 'Legendary',
});

export const RARITY_ORDER = [
  RARITY.COMMON,
  RARITY.UNCOMMON,
  RARITY.RARE,
  RARITY.EPIC,
  RARITY.LEGENDARY,
];

export const RARITY_META = Object.freeze({
  [RARITY.COMMON]: {
    id: RARITY.COMMON,
    label: 'Phổ biến',
    color: '#9fb6cc',
    glow: 'rgba(159, 182, 204, 0.35)',
    bg: 'rgba(159, 182, 204, 0.16)',
    tierIndex: 0,
    fanfareLevel: 1,
  },
  [RARITY.UNCOMMON]: {
    id: RARITY.UNCOMMON,
    label: 'Ít gặp',
    color: '#3ce0a5',
    glow: 'rgba(60, 224, 165, 0.4)',
    bg: 'rgba(60, 224, 165, 0.16)',
    tierIndex: 1,
    fanfareLevel: 2,
  },
  [RARITY.RARE]: {
    id: RARITY.RARE,
    label: 'Hiếm',
    color: '#4eb2ff',
    glow: 'rgba(78, 178, 255, 0.48)',
    bg: 'rgba(78, 178, 255, 0.18)',
    tierIndex: 2,
    fanfareLevel: 3,
  },
  [RARITY.EPIC]: {
    id: RARITY.EPIC,
    label: 'Sử thi',
    color: '#c47dff',
    glow: 'rgba(196, 125, 255, 0.55)',
    bg: 'rgba(196, 125, 255, 0.2)',
    tierIndex: 3,
    fanfareLevel: 4,
  },
  [RARITY.LEGENDARY]: {
    id: RARITY.LEGENDARY,
    label: 'Huyền thoại',
    color: '#ffc13b',
    glow: 'rgba(255, 193, 59, 0.65)',
    bg: 'rgba(255, 193, 59, 0.22)',
    tierIndex: 4,
    fanfareLevel: 5,
  },
});

export const TIME_PERIODS = Object.freeze({
  DAWN: 'dawn',
  DAY: 'day',
  DUSK: 'dusk',
  NIGHT: 'night',
});

export const TIME_PERIOD_META = Object.freeze({
  dawn: { id: 'dawn', label: 'Bình minh', icon: '🌅', startHour: 5.0, endHour: 7.5 },
  day: { id: 'day', label: 'Ban ngày', icon: '☀️', startHour: 7.5, endHour: 17.5 },
  dusk: { id: 'dusk', label: 'Hoàng hôn', icon: '🌇', startHour: 17.5, endHour: 19.5 },
  night: { id: 'night', label: 'Ban đêm', icon: '🌙', startHour: 19.5, endHour: 29.0 }, // wraps 5.0
});

// 1 full in-game day (24h) = 12 real-world hours (thời gian thật / 2: 1h game = 30m real, 1m game = 30s real)
export const DAY_CYCLE_SECONDS = 43200;

// Global bite frequency multiplier (0.20 paired with realistic per-map biteMult = authentic patient angling!)
export const BITE_RATE_MULT = 0.2;

// Real-life feeding time-of-day activity (dawn & dusk peak feeding; midday bright sun is slow!)
export const REALISM_TIME_BITE_MULT = Object.freeze({
  dawn: 1.18,
  day: 0.82,
  dusk: 1.15,
  night: 0.92,
});

// Master Fishing Difficulty Tuning (Real-Life Angling Realism: sharp hooksets, slack-line spit-hook,
// shoreline panic surges, mid-air breach headshake penalty, fiercer currents & tight rhythm!)
export const FISHING_DIFFICULTY = Object.freeze({
  hookWindowMult: 0.56,
  hookWindowMin: 0.58,
  hookWindowMax: 1.65,
  staminaMult: 1.68,
  fishThrustMult: 1.48,
  surgePowerMult: 1.58,
  surgeFreqMult: 1.46,
  surgeDurationMult: 1.24,
  reelPullMult: 0.82,
  tensionGainMult: 1.16,
  tensionCoolMult: 0.72,
  overloadGraceMult: 0.62,
  spoolEscapeSeconds: 2.5,
  slackEscapeSeconds: 2.6,
  breachReelPenalty: 1.48,
});

export const WEATHER_TYPES = Object.freeze({
  CLEAR: 'clear',
  CLOUDY: 'cloudy',
  OVERCAST: 'overcast',
  RAIN: 'rain',
  STORM: 'storm',
});

export const WEATHER_META = Object.freeze({
  clear: {
    id: 'clear',
    label: 'Nắng gắt',
    icon: '☀️',
    biteSpeedMult: 0.72,
    rarityBoost: 0.95,
    biteTag: 'Cắn −28% · Hao lực ×1.75',
    shortTag: '−28%',
    energyDrainMult: 1.75,
    energyRegenMult: 0.35,
    thirstMult: 1.45,
    sunFatigue: 0.24,
    cloudCover: 0.18,
    rainIntensity: 0,
    waveBoost: 0.0,
    causticMult: 1.15,
    weight: 30,
  },
  cloudy: {
    id: 'cloudy',
    label: 'Mây nhẹ',
    icon: '⛅',
    biteSpeedMult: 1.0,
    rarityBoost: 1.08,
    biteTag: 'Cắn chuẩn',
    energyDrainMult: 1.0,
    energyRegenMult: 1.0,
    thirstMult: 1.0,
    sunFatigue: 0,
    cloudCover: 0.52,
    rainIntensity: 0,
    waveBoost: 0.08,
    causticMult: 0.82,
    weight: 28,
  },
  overcast: {
    id: 'overcast',
    label: 'Âm u',
    icon: '☁️',
    biteSpeedMult: 1.32,
    rarityBoost: 1.24,
    biteTag: 'Cắn +32% · Mát mẻ',
    shortTag: '+32%',
    energyDrainMult: 0.78,
    energyRegenMult: 1.22,
    thirstMult: 0.85,
    sunFatigue: 0,
    cloudCover: 0.86,
    rainIntensity: 0.08,
    waveBoost: 0.16,
    causticMult: 0.46,
    weight: 20,
  },
  rain: {
    id: 'rain',
    label: 'Mưa phùn',
    icon: '🌧️',
    biteSpeedMult: 1.55,
    rarityBoost: 1.42,
    biteTag: 'Cắn +55% · Mát mẻ',
    shortTag: '+55%',
    energyDrainMult: 0.86,
    energyRegenMult: 1.08,
    thirstMult: 0.75,
    sunFatigue: 0,
    cloudCover: 0.95,
    rainIntensity: 0.72,
    waveBoost: 0.26,
    causticMult: 0.3,
    weight: 15,
  },
  storm: {
    id: 'storm',
    label: 'Giông bão',
    icon: '⛈️',
    biteSpeedMult: 0.58,
    rarityBoost: 1.85,
    biteTag: 'Thưa −42% · Hiếm ×1.85',
    shortTag: '×1.85',
    energyDrainMult: 1.18,
    energyRegenMult: 0.88,
    thirstMult: 0.9,
    sunFatigue: 0,
    cloudCover: 1.0,
    rainIntensity: 1.0,
    waveBoost: 0.48,
    causticMult: 0.16,
    weight: 7,
  },
});

export const DEPTH_BANDS = Object.freeze([
  { id: 'shallow', label: 'Nước nông', min: 0.0, max: 0.35, color: '#6ee7d2' },
  { id: 'mid', label: 'Tầng trung', min: 0.35, max: 0.7, color: '#4cb5f5' },
  { id: 'deep', label: 'Nước sâu', min: 0.7, max: 1.01, color: '#8f9bff' },
]);

export function getDepthBand(depthNorm) {
  for (const band of DEPTH_BANDS) {
    if (depthNorm >= band.min && depthNorm < band.max) return band;
  }
  return DEPTH_BANDS[2];
}

export const WATER_CONFIG = Object.freeze({
  HORIZON_RATIO: 0.36, // Water starts at 36% of viewport height
  SHORE_RATIO: 0.91,   // Shore/dock edge near bottom of viewport
  DAMPING: 0.985,      // Exact wave damping factor per requirement
  MAX_SIM_WIDTH: 280,  // Capped half-resolution sim for smooth 60 FPS everywhere
  MIN_SIM_WIDTH: 160,
  REFRACT_STRENGTH: 11.5,
  SPECULAR_STRENGTH: 42.0,
});

export const XP_CURVE = {
  xpForLevel(level) {
    return Math.round(135 * Math.pow(level, 1.58));
  },
};

export const STORAGE_KEY = 'cau_ca_2d_save_v1';
