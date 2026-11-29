/**
 * Renders a crisp miniature scenic painting of any fishing zone onto a 2D canvas
 * (used on Map cards and inside the Zone Detail Popup so every map visually matches its name).
 */

import { EnvironmentRenderer } from './environment.js?v=21';

const sharedEnv = new EnvironmentRenderer();

export function renderZonePreview(canvas, zone, webgl3d = null) {
  if (webgl3d && webgl3d.isAvailable() && webgl3d.renderZonePreviewToCanvas(canvas, zone)) {
    return;
  }
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const horizonY = Math.round(h * 0.56);
  const waterH = h - horizonY;

  ctx.clearRect(0, 0, w, h);

  // Pick each zone's most iconic time-of-day mood for the preview postcard
  const isArctic = zone.id === 'frozen_lake';
  const isWarmDusk = zone.id === 'stocked_pond' || zone.id === 'river_bend';

  const skyTop = isArctic
    ? zone.skyAccent.nightTop
    : isWarmDusk
    ? zone.skyAccent.dawnTop
    : zone.skyAccent.dayTop;
  const skyHor = isArctic
    ? zone.skyAccent.nightHorizon
    : isWarmDusk
    ? zone.skyAccent.dawnHorizon
    : zone.skyAccent.dayHorizon;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, skyTop);
  skyGrad.addColorStop(1, skyHor);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizonY + 1);

  // Stars for Arctic night preview
  if (isArctic) {
    ctx.fillStyle = 'rgba(235, 248, 255, 0.85)';
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.arc(((i * 73) % 97) * 0.01 * w, ((i * 41) % 70) * 0.01 * horizonY, 0.8 + (i % 2) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Soft sun glow on the horizon
    const sx = w * (isWarmDusk ? 0.34 : 0.72);
    const sy = horizonY * (isWarmDusk ? 0.56 : 0.36);
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, h * 0.34);
    sg.addColorStop(0, isWarmDusk ? 'rgba(255, 224, 152, 0.92)' : 'rgba(255, 250, 224, 0.88)');
    sg.addColorStop(1, 'rgba(255, 210, 140, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, horizonY);
  }

  // Signature horizon landmarks (pine mountains, cabin+sign, stone bridge+willows, waterfall, lighthouse, mangroves, trawler, aurora!)
  const previewAtmos = {
    daylight: isArctic ? 0.25 : isWarmDusk ? 0.72 : 0.96,
    cloudCover: 0.35,
    rainIntensity: 0,
  };
  sharedEnv.drawHorizonScenery(ctx, w, horizonY, zone, previewAtmos, 1.4);

  // Water body gradient using exact zone palette
  const pal = zone.waterPalette;
  const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  waterGrad.addColorStop(0, `rgb(${pal.deep.join(',')})`);
  waterGrad.addColorStop(0.52, `rgb(${pal.mid.join(',')})`);
  waterGrad.addColorStop(1, `rgb(${pal.shallow.join(',')})`);
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, horizonY, w, waterH);

  // Gentle water ripples & sunlight/aurora sheen lines
  ctx.strokeStyle = `rgba(${pal.causticColor.join(',')}, 0.28)`;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 8; i++) {
    const ry = horizonY + (i + 0.7) * (waterH / 8.5);
    const rx = ((i * 59 + 18) % 70) * 0.01 * w;
    const len = 18 + (i % 3) * 14;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + len, ry);
    ctx.stroke();
  }

  // Signature surface details per zone
  if (zone.propStyle === 'lily_leaves') {
    const golden = zone.id === 'stocked_pond';
    for (const [fx, fy, r] of [[0.18, 0.78, 9], [0.78, 0.82, 10], [0.85, 0.72, 7]]) {
      ctx.fillStyle = '#2d8048';
      ctx.beginPath();
      ctx.ellipse(fx * w, fy * h, r, r * 0.55, 0, 0.25, Math.PI * 2 - 0.25);
      ctx.fill();
      ctx.fillStyle = golden ? '#ffd659' : '#f7a3c1';
      ctx.beginPath();
      ctx.arc(fx * w, fy * h - 1, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (zone.propStyle === 'ice_floes') {
    ctx.fillStyle = 'rgba(235, 249, 255, 0.88)';
    for (const [fx, fy, r] of [[0.2, 0.76, 13], [0.68, 0.84, 16], [0.46, 0.7, 9]]) {
      ctx.beginPath();
      ctx.ellipse(fx * w, fy * h, r, r * 0.42, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (zone.propStyle === 'sea_foam') {
    // Red harbor buoy
    ctx.fillStyle = '#e05143';
    ctx.beginPath();
    ctx.moveTo(w * 0.16 - 4, h * 0.76);
    ctx.lineTo(w * 0.16, h * 0.65);
    ctx.lineTo(w * 0.16 + 4, h * 0.76);
    ctx.closePath();
    ctx.fill();
  } else if (zone.propStyle === 'autumn_leaves') {
    const leafColors = zone.id === 'mountain_stream' ? ['#dcf7ff', '#67a675'] : ['#e08238', '#ebb044'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = leafColors[i % 2];
      ctx.beginPath();
      ctx.ellipse((0.14 + i * 0.15) * w, (0.7 + (i % 2) * 0.13) * h, 4.5, 2.2, i * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle bottom dark vignette so overlaid labels read crisply
  const vig = ctx.createLinearGradient(0, h * 0.55, 0, h);
  vig.addColorStop(0, 'rgba(4, 12, 22, 0)');
  vig.addColorStop(1, 'rgba(4, 12, 22, 0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);
}
