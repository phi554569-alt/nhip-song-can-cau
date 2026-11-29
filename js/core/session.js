/**
 * Hourly fishing tickets for paid zones.
 * Billing unit = 1 fishing hour = 1800 real seconds (30 real minutes = thời gian thật / 2),
 * synced 1:1 with the 12-real-hour (real/2) day/night cycle.
 * Tickets are stored per zone in `save.tickets[zoneId]` (hours remaining) and only tick down
 * during active gameplay inside that zone (paused in Menu, Overlays, Catch modal, and Pause).
 */

export const TICKET_REAL_SECONDS_PER_HOUR = 1800;
export const TICKET_HOURS_PER_SEC = 1 / TICKET_REAL_SECONDS_PER_HOUR;

// Backwards-compatible alias if imported elsewhere
export const GAME_HOURS_PER_SEC = TICKET_HOURS_PER_SEC;

export const TICKET_PACKS = [
  { hours: 1, discount: 1.0, label: '+1 giờ', discountTag: '' },
  { hours: 3, discount: 0.95, label: '+3 giờ', discountTag: '-5%' },
  { hours: 6, discount: 0.9, label: '+6 giờ', discountTag: '-10%' },
];

function ensureSessionStructures(save) {
  if (!save.tickets || typeof save.tickets !== 'object') save.tickets = {};
  if (!save.session || typeof save.session !== 'object') save.session = {};
  if (!save.session.lowWarnedByZone || typeof save.session.lowWarnedByZone !== 'object') {
    save.session.lowWarnedByZone = {};
  }
  if (!save.stats || typeof save.stats !== 'object') save.stats = {};
  if (!save.settings || typeof save.settings !== 'object') save.settings = { autoRenew: true };
}

export function getFee(zone) {
  return zone?.hourlyFee || 0;
}

export function ticketPrice(zone, pack) {
  return Math.max(1, Math.round(getFee(zone) * pack.hours * pack.discount));
}

export function getRemainingHours(save, zone) {
  if (!zone) return 0;
  const val = Number(save?.tickets?.[zone.id] || 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function canFish(save, zone) {
  return getFee(zone) === 0 || getRemainingHours(save, zone) > 0;
}

/**
 * Grants complimentary ticket hours (e.g. 1 free hour on first zone unlock or v1->v2 migration).
 */
export function grantFreeTicket(save, zone, hours = 1) {
  if (!zone || getFee(zone) === 0 || hours <= 0) return;
  ensureSessionStructures(save);
  save.tickets[zone.id] = getRemainingHours(save, zone) + hours;
  save.session.lowWarnedByZone[zone.id] = false;
}

export function buyTicket(save, zone, packIndex) {
  ensureSessionStructures(save);
  const pack = TICKET_PACKS[packIndex];
  if (!pack || !zone || getFee(zone) === 0) return { ok: false, price: 0 };
  const price = ticketPrice(zone, pack);
  if (save.coins < price) return { ok: false, price };

  save.coins -= price;
  save.tickets[zone.id] = getRemainingHours(save, zone) + pack.hours;
  save.stats.totalFeesPaid = (save.stats.totalFeesPaid || 0) + price;
  save.session.lowWarnedByZone[zone.id] = false;
  return { ok: true, price, pack };
}

/**
 * Attempts a 1-hour automatic renewal when `autoRenew` is on and the player has enough coins.
 * Used both when the ticket hits 0 during ticking and when attempting to cast with 0 time left.
 */
export function tryAutoRenew(save, zone) {
  ensureSessionStructures(save);
  const fee = getFee(zone);
  if (!fee || !save.settings.autoRenew) return { renewed: false, cost: fee };
  if (getRemainingHours(save, zone) > 0) return { renewed: false, cost: 0 };
  if (save.coins < fee) return { renewed: false, cost: fee };

  save.coins -= fee;
  save.stats.totalFeesPaid = (save.stats.totalFeesPaid || 0) + fee;
  save.tickets[zone.id] = 1;
  save.session.lowWarnedByZone[zone.id] = false;
  return { renewed: true, cost: fee };
}

/**
 * Advances the ticket clock of the current zone. Returns events:
 *  - { type: 'renewed', cost }  automatic 1-hour renewal
 *  - { type: 'low' }            <= 25% of an hour remaining (auto-renew off or low coins)
 *  - { type: 'expired' }        ticket ran out, casting is blocked until renewed
 */
export function tickSession(save, zone, dtTicketHours) {
  ensureSessionStructures(save);
  const fee = getFee(zone);
  if (!fee) return [];
  let remaining = getRemainingHours(save, zone);
  if (remaining <= 0) return [];

  remaining -= dtTicketHours;
  const events = [];

  if (remaining <= 0) {
    if (save.settings.autoRenew && save.coins >= fee) {
      save.coins -= fee;
      save.stats.totalFeesPaid = (save.stats.totalFeesPaid || 0) + fee;
      remaining = Math.max(0.01, remaining + 1);
      save.session.lowWarnedByZone[zone.id] = false;
      events.push({ type: 'renewed', cost: fee });
    } else {
      remaining = 0;
      save.session.lowWarnedByZone[zone.id] = false;
      events.push({ type: 'expired' });
    }
  } else if (remaining <= 0.25 && !save.session.lowWarnedByZone[zone.id]) {
    save.session.lowWarnedByZone[zone.id] = true;
    if (!(save.settings.autoRenew && save.coins >= fee)) {
      events.push({ type: 'low' });
    }
  }

  save.tickets[zone.id] = remaining;
  return events;
}

/**
 * Formats ticket hours cleanly so active time > 0 NEVER displays as "0p".
 */
export function formatHours(hours) {
  const safe = Number.isFinite(hours) && hours > 0 ? hours : 0;
  if (safe === 0) return '0p';
  const totalMin = Math.floor(safe * 60);
  if (totalMin === 0) {
    const secs = Math.max(1, Math.ceil(safe * TICKET_REAL_SECONDS_PER_HOUR));
    return `${secs}s`;
  }
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return hh > 0 ? `${hh}g ${String(mm).padStart(2, '0')}p` : `${mm}p`;
}

/**
 * Formats real-time remaining duration (MM:SS, or H:MM:SS when >= 1 real hour) for clear UX on paid zones.
 */
export function formatRealTimeRemaining(hours) {
  const totalSec = Math.max(0, Math.ceil((Number(hours) || 0) * TICKET_REAL_SECONDS_PER_HOUR));
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  if (hh > 0) {
    return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
