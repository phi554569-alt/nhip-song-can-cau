/**
 * Live 2D Canvas Fish Finder / Ultrasonic Sonar Renderer ("Máy dò cá siêu âm" — key Z):
 * - Scans underwater depth cross-section (Shallow / Mid / Deep) with live sweep beam
 * - Plots real-time fish echoes from physics.shadows, Golden Event Hotspots & Boss pings
 * - Recommends the best Depth Rig (`Nổi / Lửng / Đáy`) directly on the radar!
 */

import { RARITY_META } from '../config/constants.js?v=21';
import { BOSS_BY_ZONE } from '../core/expansionSystems.js?v=21';

export class SonarRenderer {
  constructor() {
    this.sweepPhase = 0;
  }

  render(canvas, statusEl, { dt = 0.016, zone, physics, worldEvent = null, hasProSonar = false, timePeriod = 'day' }) {
    if (!canvas || !zone || !physics) return;
    this.sweepPhase = (this.sweepPhase + dt * (hasProSonar ? 1.45 : 1.0)) % 1;

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    // 1) Deep marine sonar CRT backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#041a24');
    bg.addColorStop(0.55, '#03121a');
    bg.addColorStop(1, '#020b11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2) Horizontal depth band gridlines (Nông / Lửng / Đáy)
    const bandY1 = Math.round(h * 0.34);
    const bandY2 = Math.round(h * 0.67);
    ctx.strokeStyle = 'rgba(56, 224, 186, 0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    for (const y of [bandY1, bandY2]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Depth scale labels
    const maxM = zone.maxDepthMeters || 8;
    ctx.font = '700 8.5px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(130, 232, 212, 0.68)';
    ctx.textAlign = 'left';
    ctx.fillText(`0m Nông`, 4, 11);
    ctx.fillText(`${(maxM * 0.35).toFixed(1)}m Lửng`, 4, bandY1 + 10);
    ctx.fillText(`${(maxM * 0.7).toFixed(1)}m Đáy`, 4, bandY2 + 10);

    // 3) Undulating lakebed seafloor contour
    ctx.fillStyle = 'rgba(18, 72, 62, 0.42)';
    ctx.strokeStyle = 'rgba(66, 224, 190, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const f = x / w;
      const bedY = h - 10 - Math.sin(f * 5.2 + 1.1) * 5 - Math.cos(f * 11.4) * 2.5;
      ctx.lineTo(x, bedY);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4) Golden World Event Hotspot column if active in this lake
    if (worldEvent && worldEvent.zoneId === zone.id && worldEvent.hotspot && Date.now() < worldEvent.endsAt) {
      const hx = worldEvent.hotspot.wx * w;
      const hw = Math.max(22, worldEvent.hotspot.radius * w * 1.4);
      const hg = ctx.createLinearGradient(hx - hw * 0.5, 0, hx + hw * 0.5, 0);
      hg.addColorStop(0, 'rgba(253, 224, 71, 0)');
      hg.addColorStop(0.5, 'rgba(253, 224, 71, 0.22)');
      hg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = hg;
      ctx.fillRect(hx - hw * 0.5, 0, hw, h - 10);
    }

    // 5) Aim / Bobber vertical crosshair line on sonar
    const probeWx = physics.bobber.active ? physics.bobber.wx : physics.aim.wx;
    const probeDepth = physics.bobber.active ? physics.bobber.depthNorm : physics.getDepthAt(physics.aim.wy);
    const px = probeWx * w;
    const py = 8 + probeDepth * (h - 22);
    ctx.strokeStyle = 'rgba(255, 224, 118, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h - 8);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // 6) Live fish echo arches from physics.shadows!
    const bandCounts = { shallow: 0, mid: 0, deep: 0 };
    let bigDetected = false;
    const sweepX = this.sweepPhase * w;

    for (const s of physics.shadows || []) {
      const depth = physics.getDepthAt(s.wy);
      if (depth < 0.35) bandCounts.shallow++;
      else if (depth < 0.7) bandCounts.mid++;
      else bandCounts.deep++;

      const tier = RARITY_META[s.species?.rarity]?.tierIndex ?? 0;
      const isBig = tier >= 2 || s.sizeScale >= 1.25;
      if (isBig) bigDetected = true;

      const sx = s.wx * w;
      const sy = 10 + depth * (h - 26);
      // Echo brightness peaks right after sweep passes
      const dist = ((sweepX - sx) % w + w) % w;
      const fade = Math.max(0.32, 1 - dist / (w * 0.92));

      const archW = isBig ? 8.5 : 5.5;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.strokeStyle =
        tier >= 3
          ? '#fb7185'
          : isBig
          ? '#fde047'
          : hasProSonar && tier === 1
          ? '#38bdf8'
          : '#34d399';
      ctx.lineWidth = isBig ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.arc(sx, sy + 2, archW, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    }

    // 7) Boss resonance echo when zone's Named Boss is active in this time window!
    const boss = BOSS_BY_ZONE[zone.id];
    const bossActiveNow = Boolean(boss && boss.activeTimes.includes(timePeriod));
    if (bossActiveNow && (hasProSonar || Math.sin(performance.now() * 0.004) > 0.1)) {
      const bx = w * 0.5 + Math.sin(performance.now() * 0.0005) * w * 0.24;
      const by = h - 22;
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
      ctx.strokeStyle = `rgba(255, 92, 118, ${(0.55 + pulse * 0.45).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(bx, by, 7 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👑', bx, by + 3);
    }

    // 8) Sweeping acoustic sonar beam
    const beam = ctx.createLinearGradient(sweepX - 24, 0, sweepX, 0);
    beam.addColorStop(0, 'rgba(66, 224, 190, 0)');
    beam.addColorStop(1, 'rgba(66, 224, 190, 0.34)');
    ctx.fillStyle = beam;
    ctx.fillRect(sweepX - 24, 0, 24, h);
    ctx.strokeStyle = 'rgba(130, 255, 228, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sweepX, 0);
    ctx.lineTo(sweepX, h);
    ctx.stroke();

    // 9) Live tactical depth recommendation text
    if (statusEl) {
      const bestBand =
        bandCounts.deep >= bandCounts.mid && bandCounts.deep >= bandCounts.shallow
          ? '🪨 Đáy'
          : bandCounts.mid >= bandCounts.shallow
          ? '⚓ Lửng'
          : '🎈 Nông';
      if (bossActiveNow) {
        statusEl.textContent = `👑 Sóng Boss ở tầng sâu! · Đông nhất: ${bestBand}`;
        statusEl.classList.add('is-boss');
      } else if (bigDetected) {
        statusEl.textContent = `⚡ Phát hiện bóng cá lớn! · Đông nhất: ${bestBand}`;
        statusEl.classList.remove('is-boss');
      } else {
        statusEl.textContent = `🎯 Đàn cá tụ nhiều ở ${bestBand} · Đổi tầng phím X`;
        statusEl.classList.remove('is-boss');
      }
    }
  }
}
