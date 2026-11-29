/**
 * Interactive Animated Roulette & 20-Spot Lake Board ("Quay Số Chọn Ô Câu"):
 * - Shows fixed lake total fish & all numbered spots (up to 20) with their exact
 *   randomly distributed fish counts and density bars.
 * - Plays a decelerating roulette chase animation with tick sounds before locking
 *   onto your randomly drawn peg!
 * - Lets you re-spin for a new random peg OR reshuffle the fish schools while keeping
 *   the lake's total fish population strictly constant.
 */

import { ZONES_BY_ID } from '../config/zones.js?v=21';
import { getSpotModifiers, getSpotTier } from '../core/spotLottery.js?v=21';

export class SpotLotteryView {
  constructor(elements, callbacks) {
    this.el = elements;
    this.cb = callbacks;
    this.spinning = false;
    this.spinTimer = null;
    this.pendingTarget = null;
    this.pendingZoneId = null;
    this.lastSave = null;
  }

  isSpinning() {
    return this.spinning;
  }

  /**
   * Cancels any running spin animation cleanly (e.g. if modal closes mid-spin),
   * immediately committing the drawn peg so state is always consistent.
   */
  cancelOrFinishSpin() {
    if (!this.spinning) return;
    if (this.spinTimer) {
      clearTimeout(this.spinTimer);
      this.spinTimer = null;
    }
    const target = this.pendingTarget;
    const zoneId = this.pendingZoneId;
    this.spinning = false;
    this.pendingTarget = null;
    this.pendingZoneId = null;
    if (target && zoneId) {
      this.cb.onCommitSpot?.(zoneId, target, true);
    }
  }

  /**
   * Launches a juicy decelerating roulette spin across all spots before locking onto `targetSpot`.
   */
  startSpinAnimation(save, zoneId, targetSpot) {
    if (this.spinning) return;
    this.lastSave = save;
    const info = getSpotModifiers(save, zoneId);
    const n = info.spotCount;

    this.spinning = true;
    this.pendingTarget = targetSpot;
    this.pendingZoneId = zoneId;
    if (this.el.btnSpotSpin) this.el.btnSpotSpin.disabled = true;
    if (this.el.btnSpotReshuffle) this.el.btnSpotReshuffle.disabled = true;
    this.el.spotDrum?.classList.add('spinning');

    // Decelerating chase sequence: 18..24 ticks ending cleanly on targetSpot
    const totalSteps = 20;
    const startIdx = (targetSpot - 1 - (totalSteps % n) + n * 4) % n;
    let step = 0;

    const tick = () => {
      if (!this.spinning) return;
      const curSpot = ((startIdx + step) % n) + 1;
      const progress = step / totalSteps;
      this._highlightSpinningSpot(curSpot, info);
      this.cb.onTickSound?.(progress);

      step++;
      if (step <= totalSteps) {
        // Quadratic ease-out interval: 38ms -> 215ms
        const delay = Math.round(38 + progress * progress * 180);
        this.spinTimer = setTimeout(tick, delay);
      } else {
        this.spinTimer = null;
        this.spinning = false;
        this.pendingTarget = null;
        this.pendingZoneId = null;
        this.el.spotDrum?.classList.remove('spinning');
        if (this.el.btnSpotSpin) this.el.btnSpotSpin.disabled = false;
        if (this.el.btnSpotReshuffle) this.el.btnSpotReshuffle.disabled = false;
        this.cb.onCommitSpot?.(zoneId, targetSpot, false);
      }
    };

    tick();
  }

  _highlightSpinningSpot(spotNum, info) {
    if (this.el.spotDrumNum) this.el.spotDrumNum.textContent = `Ô #${spotNum}`;
    if (this.el.spotDrumSub) this.el.spotDrumSub.textContent = 'Đang quay số chọn vị trí ngẫu nhiên...';
    const tiles = this.el.spotBoardGrid?.children || [];
    for (const tile of tiles) {
      tile.classList.toggle('spin-focus', Number(tile.dataset.spotNum) === spotNum);
    }
  }

  render(save, mp = null) {
    this.lastSave = save;
    const zone = ZONES_BY_ID[save.currentZone];
    const info = getSpotModifiers(save, save.currentZone);
    const maxFishInAnySpot = Math.max(1, ...info.counts);
    const sumFish = info.counts.reduce((a, b) => a + b, 0);
    const online = Boolean(mp?.isOnline() && mp.lake && mp.lake.zoneId === save.currentZone);
    const occupants = online ? mp.lake.occupants || {} : {};
    const myId = mp?.playerId || null;

    if (this.el.spotModalTitle) {
      this.el.spotModalTitle.textContent = `🎰 Quay Số Chọn Ô Câu — ${zone?.name || ''}`;
    }
    if (this.el.spotModalSub) {
      this.el.spotModalSub.textContent = online
        ? `🌐 Đang đồng bộ trực tuyến (${info.spotCount} ô, tối đa 20 ô) · Tổng cá chung toàn hồ cố định ${sumFish} con · Mỗi người 1 ô không trùng nhau`
        : `Bản đồ có ${info.spotCount} ô (tối đa 20 ô) · Tổng số cá trong hồ cố định ${sumFish} con, phân bố ngẫu nhiên khác nhau ở mỗi ô`;
    }

    // Center roulette drum showing current locked spot
    if (this.el.spotDrumNum) {
      this.el.spotDrumNum.textContent = `Ô #${info.activeSpot}`;
    }
    if (this.el.spotDrumSub) {
      this.el.spotDrumSub.textContent = `${info.tier.icon} ${info.tier.label} · ${info.fishCount} con cá tại ô này`;
      this.el.spotDrumSub.style.color = info.tier.color;
    }

    // Active spot effect breakdown card
    if (this.el.spotResultCard) {
      const rarityPct = Math.round((info.rarityMult - 1) * 100);
      const raritySign = rarityPct >= 0 ? `+${rarityPct}%` : `${rarityPct}%`;
      this.el.spotResultCard.innerHTML = `
        <div class="spot-res-top">
          <span class="spot-res-badge ${info.tier.badgeClass}">${info.tier.icon} ${info.tier.label}</span>
          <span class="spot-res-total">🐟 Tổng cá toàn hồ: <strong>${sumFish}</strong> con (không đổi)</span>
        </div>
        <div class="spot-res-metrics">
          <span>📍 Vị trí: <strong>Ô #${info.activeSpot}/${info.spotCount}</strong></span>
          <span>🐠 Cá tại ô: <strong>${info.fishCount} con</strong> (TB ${info.avgPerSpot.toFixed(1)})</span>
          <span>👀 Bóng cá hiện: <strong>${info.shadowCount}</strong></span>
          <span>⚡ Tốc độ cắn: <strong>×${info.biteMult.toFixed(2)}</strong></span>
          <span>💎 Cá hiếm: <strong>${raritySign}</strong></span>
        </div>
      `;
    }

    if (this.el.btnSpotGo) {
      this.el.btnSpotGo.textContent = `🎣 Vào câu tại Ô #${info.activeSpot}`;
    }

    // 1..N (up to 20) numbered peg board showing every spot's exact random fish count & online occupant!
    this.el.spotBoardGrid.innerHTML = '';
    for (let i = 0; i < info.spotCount; i++) {
      const num = i + 1;
      const count = info.counts[i];
      const tier = getSpotTier(count, info.avgPerSpot);
      const isCurrent = num === info.activeSpot;
      const occ = occupants[num] || occupants[String(num)] || null;
      const isOtherPlayer = Boolean(occ && occ.id !== myId);
      const pct = Math.max(8, Math.round((count / maxFishInAnySpot) * 100));

      const tile = document.createElement('div');
      tile.className = `spot-peg-tile ${tier.badgeClass} ${isCurrent ? 'active-peg' : ''} ${isOtherPlayer ? 'occupied-peg' : ''}`;
      tile.dataset.spotNum = String(num);
      tile.innerHTML = `
        <div class="spot-peg-top">
          <span class="spot-peg-num">Ô #${num}</span>
          <span class="spot-peg-icon" title="${tier.label}">${tier.icon}</span>
        </div>
        <div class="spot-peg-count"><strong>${count}</strong> <span>con</span></div>
        <div class="spot-peg-bar-track">
          <div class="spot-peg-bar-fill" style="width: ${pct}%; background: ${tier.color};"></div>
        </div>
        <div class="spot-peg-foot"></div>
      `;
      const foot = tile.querySelector('.spot-peg-foot');
      if (isCurrent) {
        foot.className = 'spot-peg-here';
        foot.textContent = '● BẠN ĐANG NGỒI';
      } else if (isOtherPlayer) {
        foot.className = 'spot-peg-other';
        foot.style.color = occ.color || '#7dd3fc';
        foot.textContent = `👤 ${occ.name}`;
      } else {
        foot.className = 'spot-peg-tier';
        foot.textContent = tier.label;
      }
      this.el.spotBoardGrid.appendChild(tile);
    }
  }
}
