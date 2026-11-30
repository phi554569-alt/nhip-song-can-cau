/**
 * High-Graphics Underwater Bite Cam (Picture-in-Picture Viewport):
 * Live close-up underwater camera right around the submerged hook & bait!
 * Shows volumetric god-rays, swaying kelp, drifting silt, equipped Hook + Sinker + Leader,
 * and lifelike fish approaching, sniffing, nudging/nibbling, striking, and thrashing in real time!
 */

import { GAME_STATES, getDepthBand } from '../config/constants.js?v=21';
import { getFishForZone } from '../config/fishData.js?v=21';
import { drawFishArtwork } from './fishRenderer.js?v=21';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class UnderwaterCamRenderer {
  constructor() {
    this.t = 0;
    this.bubbles = Array.from({ length: 16 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.6,
      spd: 0.14 + Math.random() * 0.22,
    }));
    this.motes = Array.from({ length: 22 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.06,
    }));
    this.stalker = {
      x: 0.94,
      y: 0.54,
      dir: -1,
      phase: 0,
      species: null,
      variant: null,
    };
  }

  render(canvas, statusEl, { dt = 0.016, state, zone, atmosphere, physics, gearStats, tackleRig, squidLampOn = false }) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.t += dt;

    const w = canvas.width;
    const h = canvas.height;
    const dl = atmosphere?.daylight ?? 0.85;
    const pal = zone?.waterPalette || {};
    const topRgb = pal.shallow || pal.top || [26, 92, 128];
    const midRgb = pal.mid || [16, 62, 92];
    const deepRgb = pal.deep || [6, 28, 48];

    // 1) Rich multi-stop underwater depth gradient + night turquoise squid-lamp illumination!
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    const lightBoost = squidLampOn && dl < 0.65 ? 0.35 : 0;
    const lum = 0.34 + dl * 0.72 + lightBoost;
    const rgb = (arr, mult = 1) =>
      `rgb(${clamp(Math.round(arr[0] * mult), 4, 240)}, ${clamp(Math.round(arr[1] * mult), 12, 245)}, ${clamp(Math.round(arr[2] * mult), 20, 255)})`;
    bg.addColorStop(0, rgb(topRgb, lum * 1.12));
    bg.addColorStop(0.58, rgb(midRgb, lum * 0.92));
    bg.addColorStop(1, rgb(deepRgb, lum * 0.78));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2) Animated volumetric god-rays / squid spotlight shafts from rippled surface
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const rx = w * (0.12 + i * 0.2) + Math.sin(this.t * 0.8 + i * 1.4) * 14;
      const rw = 18 + (i % 2) * 14;
      const rayGrad = ctx.createLinearGradient(rx, 0, rx + 26, h * 0.88);
      const col = squidLampOn && dl < 0.65 ? '80, 245, 255' : '186, 238, 255';
      const alpha = (0.08 + dl * 0.14 + (squidLampOn ? 0.14 : 0)) * (0.75 + 0.25 * Math.sin(this.t * 1.6 + i));
      rayGrad.addColorStop(0, `rgba(${col}, ${alpha.toFixed(3)})`);
      rayGrad.addColorStop(1, `rgba(${col}, 0)`);
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rx - rw * 0.5, 0);
      ctx.lineTo(rx + rw * 0.5, 0);
      ctx.lineTo(rx + rw * 1.45 + 24, h);
      ctx.lineTo(rx - rw * 0.45 + 24, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3) Rippled underside of water surface + sandy/rocky seabed + swaying aquatic kelp
    ctx.strokeStyle = 'rgba(210, 248, 255, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const sy = 6 + Math.sin(x * 0.05 + this.t * 3.2) * 2.4;
      if (x === 0) ctx.moveTo(x, sy);
      else ctx.lineTo(x, sy);
    }
    ctx.stroke();

    // Seabed contour + swaying kelp fronds
    ctx.fillStyle = 'rgba(14, 30, 38, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h - 18);
    ctx.quadraticCurveTo(w * 0.35, h - 26, w * 0.65, h - 16);
    ctx.quadraticCurveTo(w * 0.88, h - 10, w, h - 22);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(52, 168, 128, 0.48)';
    ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const kx = 18 + k * (w * 0.18);
      const kh = 28 + (k % 3) * 14;
      const sway = Math.sin(this.t * 1.7 + k * 1.2) * 7;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(kx, h - 10);
      ctx.quadraticCurveTo(kx + sway, h - 10 - kh * 0.55, kx + sway * 1.35, h - 10 - kh);
      ctx.stroke();
    }

    // Drifting plankton motes & rising micro-bubbles
    ctx.fillStyle = 'rgba(215, 245, 255, 0.38)';
    for (const m of this.motes) {
      m.x = (m.x + m.vx * dt + 1) % 1;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const inWater =
      state === GAME_STATES.WAITING ||
      state === GAME_STATES.BITE ||
      state === GAME_STATES.REELING ||
      state === GAME_STATES.RETRIEVING;

    // 4) Draw Live Submerged Rig (Leader + Sinker + Hook + Bait!) when line is in the water
    const hookX = w * 0.44 + Math.sin(this.t * 2.1) * (state === GAME_STATES.WAITING ? 3.5 : 1.5);
    const dipPx = (physics?.bobber?.dipOffset || 0) * 1.8 + (state === GAME_STATES.BITE ? 16 : 0);
    const hookY = clamp(h * 0.52 + dipPx, 36, h - 26);

    if (inWater) {
      const leaderId = tackleRig?.leader?.id || 'leader_nylon';
      const sinkerId = tackleRig?.sinker?.id || 'sinker_mid';
      const hookId = tackleRig?.hook?.id || 'hook_standard';

      // Submerged leader line (Fluorocarbon is faint translucent blue; Steel is metallic silver!)
      ctx.strokeStyle =
        leaderId === 'leader_fluoro'
          ? 'rgba(186, 238, 255, 0.32)'
          : leaderId === 'leader_steel'
          ? 'rgba(203, 213, 225, 0.85)'
          : 'rgba(241, 245, 249, 0.62)';
      ctx.lineWidth = leaderId === 'leader_steel' ? 1.8 : 1.15;
      ctx.beginPath();
      ctx.moveTo(hookX + Math.sin(this.t * 1.5) * 4, 4);
      ctx.quadraticCurveTo(hookX - 5, hookY * 0.55, hookX, hookY);
      ctx.stroke();

      // Sinker weight above hook (glows neon green for sinker_glow!)
      const sy = hookY - 22;
      if (sinkerId === 'sinker_glow') {
        const sg = ctx.createRadialGradient(hookX, sy, 1, hookX, sy, 16);
        sg.addColorStop(0, 'rgba(74, 222, 128, 0.85)');
        sg.addColorStop(1, 'rgba(74, 222, 128, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(hookX, sy, 16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = sinkerId === 'sinker_glow' ? '#4ade80' : sinkerId === 'sinker_heavy' ? '#475569' : '#94a3b8';
      const sr = sinkerId === 'sinker_heavy' ? 5.5 : sinkerId === 'sinker_light' ? 3.2 : 4.2;
      ctx.beginPath();
      ctx.ellipse(hookX, sy, sr * 0.85, sr * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hook silhouette (Golden / Treble / Micro / Standard)
      ctx.strokeStyle = hookId === 'hook_golden' ? '#fbbf24' : '#e2e8f0';
      ctx.lineWidth = hookId === 'hook_micro' ? 1.5 : 2.1;
      ctx.beginPath();
      ctx.moveTo(hookX, hookY - 8);
      ctx.lineTo(hookX, hookY + 3);
      ctx.arc(hookX + 4, hookY + 3, 4.2, Math.PI, 0, true);
      if (hookId === 'hook_treble') {
        ctx.moveTo(hookX, hookY + 3);
        ctx.arc(hookX - 4, hookY + 3, 4.2, 0, Math.PI, false);
      }
      ctx.stroke();

      // Bait visual chunk on hook
      const baitColor = gearStats?.bait?.color || '#f59e0b';
      ctx.fillStyle = baitColor;
      ctx.beginPath();
      ctx.ellipse(hookX + 3, hookY + 5, 5.8, 3.8, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 5) Live Approaching / Nibbling / Biting / Fighting Fish Artwork!
    const wait = physics?.wait;
    const fight = physics?.fight;
    const bite = physics?.bite;
    let activeSpecies = null;
    let activeVariant = null;
    let statusText = '🌊 Chưa thả câu · Thả phao để soi đáy';

    if (state === GAME_STATES.REELING && fight?.active && fight.catchResult?.fish) {
      activeSpecies = fight.catchResult.fish;
      activeVariant = fight.catchResult.variant || null;
      const fx = hookX + Math.sin(this.t * 14) * (fight.isSurging ? 22 : 11);
      const fy = hookY + Math.cos(this.t * 11) * 9;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.sin(this.t * 14) * 0.24);
      if (Math.cos(this.t * 5) < 0) ctx.scale(-1, 1);
      drawFishArtwork(ctx, activeSpecies, 30, { swimPhase: this.t * 15, variant: activeVariant });
      ctx.restore();
      statusText = fight.isSurging ? `🔥 ${activeSpecies.name} ĐANG VÙNG MẠNH!` : `🎣 Đang giằng co: ${activeSpecies.name}`;
    } else if (state === GAME_STATES.BITE && bite?.catchResult?.fish) {
      activeSpecies = bite.catchResult.fish;
      activeVariant = bite.catchResult.variant || null;
      ctx.save();
      ctx.translate(hookX + 18, hookY + 4);
      ctx.scale(-1, 1);
      ctx.rotate(-0.18 + Math.sin(this.t * 28) * 0.14);
      drawFishArtwork(ctx, activeSpecies, 28, { swimPhase: this.t * 18, variant: activeVariant });
      ctx.restore();
      // Strike burst ring around hook!
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(hookX + 4, hookY + 4, 12 + (this.t * 36) % 16, 0, Math.PI * 2);
      ctx.stroke();
      statusText = `❗ CÁ ĐỚP MỒI THẬT! GIẬT NGAY!`;
    } else if (state === GAME_STATES.WAITING) {
      const rolled = wait?.rolledCatch;
      const zoneList = getFishForZone(zone?.id || 'calm_lake').filter((f) => !f.isJunk);
      activeSpecies = rolled?.fish || this.stalker.species || zoneList[0];
      activeVariant = rolled?.variant || null;
      this.stalker.species = activeSpecies;
      const isNibbling = wait?.stage === 'nibbling';
      const tremor = physics?.bobber?.tremor || 0;
      const targetX = isNibbling ? hookX + 26 + (1 - tremor) * 18 : hookX + 78 + Math.sin(this.t * 1.4) * 24;
      const targetY = isNibbling ? hookY + Math.sin(this.t * 6) * 5 : hookY + Math.cos(this.t * 1.1) * 18;
      this.stalker.x += (targetX / w - this.stalker.x) * Math.min(1, dt * 4.5);
      this.stalker.y += (targetY / h - this.stalker.y) * Math.min(1, dt * 4.5);

      if (activeSpecies) {
        ctx.save();
        ctx.translate(this.stalker.x * w, this.stalker.y * h);
        ctx.scale(-1, 1);
        drawFishArtwork(ctx, activeSpecies, 24, { swimPhase: this.t * (isNibbling ? 9 : 4.5), variant: activeVariant });
        ctx.restore();
      }
      const depthInfo = getDepthBand(physics?.bobber?.wy ?? 0.5);
      statusText = isNibbling
        ? `👀 Cá đang rỉa mồi thử (${depthInfo.label}) — chờ phao chìm!`
        : `📷 Đang soi mồi (${depthInfo.label}) · Bóng cá đang lại gần...`;
    } else {
      // Ambient fish cruising peacefully in camera view
      const zoneList = getFishForZone(zone?.id || 'calm_lake').filter((f) => !f.isJunk);
      if (zoneList.length > 0) {
        const sp = zoneList[Math.floor(this.t * 0.08) % zoneList.length];
        const ax = ((this.t * 28) % (w + 90)) - 45;
        const ay = h * 0.56 + Math.sin(this.t * 1.8) * 12;
        ctx.save();
        ctx.translate(ax, ay);
        drawFishArtwork(ctx, sp, 18, { swimPhase: this.t * 5 });
        ctx.restore();
      }
    }

    // 6) Rising glass-clear air bubbles
    ctx.strokeStyle = 'rgba(218, 248, 255, 0.52)';
    ctx.lineWidth = 1;
    for (const b of this.bubbles) {
      b.y -= b.spd * dt * (state === GAME_STATES.BITE || state === GAME_STATES.REELING ? 2.6 : 1);
      if (b.y < 0.04) {
        b.y = 0.96;
        b.x = inWater && Math.random() < 0.45 ? 0.38 + Math.random() * 0.16 : Math.random();
      }
      ctx.beginPath();
      ctx.arc(b.x * w, b.y * h, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle lens reticle corners & underwater vignette
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.lineWidth = 1.4;
    const m = 8;
    const len = 12;
    ctx.beginPath();
    ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
    ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
    ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
    ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
    ctx.stroke();

    if (statusEl) statusEl.textContent = statusText;
  }
}
