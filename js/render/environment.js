/**
 * Atmospheric environment & scenic renderer for all 8 distinct fishing zones:
 * - Interpolated dawn/day/dusk/night sky, sun/moon, twinkling stars, clouds
 * - Iconic zone-specific landmarks matching each map's name:
 *   1. calm_lake       (Hồ Tĩnh): misty pine peaks, evergreen treeline, wooden lakeside dock, lotus pads
 *   2. stocked_pond    (Hồ Câu Dịch Vụ Sen Vàng): lakeside cabin, lanterns, price board, jetties, golden lotus
 *   3. river_bend      (Khúc Sông): autumn hills, arched stone bridge, swaying weeping willows, stone bank
 *   4. mountain_stream (Suối Đầu Nguồn): snow peaks, animated cascading waterfall + mist, alpine pines
 *   5. coastal_pier    (Cầu Cảng Ven Biển): striped lighthouse + beam, sailboats, seagulls, timber pier & buoy
 *   6. mangrove_swamp  (Đầm Ngập Mặn): dense mangrove canopy + prop roots, stilt hut, wooden sampan boat
 *   7. deep_ocean      (Đại Dương Sâu): vast sea horizon, distant trawler, dramatic swells, ship stern + life ring
 *   8. frozen_lake     (Hồ Băng Phương Bắc): snowy arctic mountains, frosted pines, aurora borealis, ice floes & snow
 */

export class EnvironmentRenderer {
  constructor() {
    this.time = 0;
    this.stars = Array.from({ length: 65 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.85,
      r: 0.7 + Math.random() * 1.5,
      twinkle: Math.random() * Math.PI * 2,
    }));

    this.clouds = Array.from({ length: 9 }, (_, i) => ({
      x: i / 9 + Math.random() * 0.08,
      y: 0.12 + Math.random() * 0.44,
      scale: 0.7 + Math.random() * 1.0,
      speed: 0.005 + Math.random() * 0.009,
    }));

    this.rainDrops = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 10 + Math.random() * 12,
      speed: 0.9 + Math.random() * 0.6,
    }));

    this.fireflies = Array.from({ length: 18 }, () => ({
      x: 0.05 + Math.random() * 0.9,
      y: 0.26 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      drift: 0.3 + Math.random() * 0.7,
    }));

    this.floatingProps = [];
    this.activeZoneId = null;
    this.lightningFlash = 0;
    this.lightningCooldown = 3.2;
    this.lightningX = 0.5;
  }

  triggerLightningSoon(delaySec = 1.1) {
    this.lightningCooldown = Math.min(this.lightningCooldown, delaySec);
  }

  setZone(zone) {
    if (this.activeZoneId === zone.id) return;
    this.activeZoneId = zone.id;
    this.floatingProps = [];

    if (zone.propStyle === 'lily_leaves') {
      const isGoldenPond = zone.id === 'stocked_pond';
      const pads = [
        { wx: 0.09, wy: 0.74, r: 22, kind: 'lily', flower: true, golden: isGoldenPond },
        { wx: 0.15, wy: 0.67, r: 17, kind: 'lily', flower: isGoldenPond, golden: isGoldenPond },
        { wx: 0.06, wy: 0.55, r: 14, kind: 'lily', flower: false, golden: isGoldenPond },
        { wx: 0.88, wy: 0.76, r: 24, kind: 'lily', flower: true, golden: isGoldenPond },
        { wx: 0.82, wy: 0.66, r: 16, kind: 'lily', flower: isGoldenPond, golden: isGoldenPond },
        { wx: 0.92, wy: 0.57, r: 15, kind: 'lily', flower: false, golden: isGoldenPond },
      ];
      for (const p of pads) {
        this.floatingProps.push({
          ...p,
          angle: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          speed: 0.001 + Math.random() * 0.002,
          color: '#2e7d47',
        });
      }
      for (let i = 0; i < 8; i++) {
        this.floatingProps.push({
          wx: Math.random(),
          wy: 0.22 + Math.random() * 0.65,
          r: 5.5 + Math.random() * 4.5,
          kind: 'leaf',
          angle: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          speed: 0.004 + Math.random() * 0.005,
          color: isGoldenPond ? '#f0c44d' : i % 3 === 0 ? '#d49a3a' : '#4a9e52',
        });
      }
    } else if (zone.propStyle === 'autumn_leaves') {
      const isStream = zone.id === 'mountain_stream';
      const colors = isStream
        ? ['#a8e4ef', '#d8f4fa', '#5f9e6d', '#e0a94f']
        : ['#d97b38', '#e6a83c', '#c7563a', '#5f9e4d'];
      for (let i = 0; i < 14; i++) {
        this.floatingProps.push({
          wx: Math.random(),
          wy: 0.14 + Math.random() * 0.74,
          r: isStream && i % 2 === 0 ? 7 + Math.random() * 7 : 5 + Math.random() * 5,
          kind: isStream && i % 2 === 0 ? 'foam' : 'leaf',
          angle: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          speed: (isStream ? 0.032 : 0.018) + Math.random() * 0.016,
          color: isStream && i % 2 === 0 ? 'rgba(232, 250, 255, 0.36)' : colors[i % colors.length],
        });
      }
    } else if (zone.propStyle === 'sea_foam') {
      this.floatingProps.push({
        wx: 0.13,
        wy: 0.36,
        r: 13,
        kind: 'buoy',
        angle: 0,
        phase: 0.4,
        speed: 0,
        color: '#e05143',
      });
      for (let i = 0; i < 12; i++) {
        this.floatingProps.push({
          wx: Math.random(),
          wy: 0.14 + Math.random() * 0.74,
          r: 7 + Math.random() * 9,
          kind: 'foam',
          angle: Math.random() * 0.3,
          phase: Math.random() * Math.PI * 2,
          speed: -0.011 - Math.random() * 0.009,
          color: 'rgba(232, 248, 255, 0.35)',
        });
      }
    } else if (zone.propStyle === 'mangrove_debris') {
      const colors = ['#4f7a3a', '#6a8a45', '#7a5a34', '#3f5f32'];
      for (let i = 0; i < 14; i++) {
        this.floatingProps.push({
          wx: Math.random(),
          wy: 0.14 + Math.random() * 0.74,
          r: 5 + Math.random() * 6,
          kind: i % 4 === 0 ? 'foam' : 'leaf',
          angle: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          speed: 0.006 + Math.random() * 0.008,
          color: i % 4 === 0 ? 'rgba(210, 225, 190, 0.3)' : colors[i % colors.length],
        });
      }
    } else if (zone.propStyle === 'ice_floes') {
      for (let i = 0; i < 12; i++) {
        this.floatingProps.push({
          wx: Math.random(),
          wy: 0.16 + Math.random() * 0.72,
          r: 12 + Math.random() * 16,
          kind: 'ice',
          angle: Math.random() * Math.PI,
          phase: Math.random() * Math.PI * 2,
          speed: 0.002 + Math.random() * 0.003,
          color: '#e4f4ff',
        });
      }
    } else {
      for (let i = 0; i < 14; i++) {
        this.floatingProps.push({
          wx: Math.random(),
          wy: 0.1 + Math.random() * 0.78,
          r: 8 + Math.random() * 10,
          kind: i % 4 === 0 ? 'kelp_leaf' : 'foam',
          angle: Math.random() * Math.PI,
          phase: Math.random() * Math.PI * 2,
          speed: 0.014 + Math.random() * 0.012,
          color: i % 4 === 0 ? '#3a6e59' : 'rgba(220, 244, 255, 0.28)',
        });
      }
    }
  }

  update(dt, zone, atmosphere, onThunder = null) {
    this.time += dt;
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.4);
    }
    if (atmosphere.rainIntensity > 0.5) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 5 + Math.random() * 8;
        this.lightningFlash = 0.95;
        this.lightningX = 0.18 + Math.random() * 0.64;
        onThunder?.();
      }
    } else {
      this.lightningCooldown = Math.min(this.lightningCooldown, 3.0);
    }

    for (const c of this.clouds) {
      c.x = (c.x + c.speed * dt * (1 + atmosphere.cloudCover * 0.5)) % 1.3;
    }

    for (const p of this.floatingProps) {
      p.phase += dt * 1.4;
      if (p.kind === 'lily' || p.kind === 'buoy') {
        p.angle += Math.sin(p.phase * 0.6) * 0.06 * dt;
      } else {
        p.wx += p.speed * dt;
        p.angle += dt * 0.22;
        if (p.wx > 1.06) p.wx = -0.06;
        if (p.wx < -0.06) p.wx = 1.06;
      }
    }

    if (atmosphere.rainIntensity > 0.04) {
      for (const r of this.rainDrops) {
        r.y += r.speed * dt;
        r.x -= r.speed * 0.16 * dt;
        if (r.y > 1.02) {
          r.y = -0.05;
          r.x = Math.random() * 1.15;
        }
      }
    }
  }

  drawSkyAndHorizon(ctx, width, horizonY, zone, atmosphere) {
    // 1. Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, atmosphere.skyTop);
    skyGrad.addColorStop(1, atmosphere.skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY + 2);

    // 2. Twinkling stars at night
    if (atmosphere.starAlpha > 0.02) {
      ctx.save();
      for (const s of this.stars) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.3 + s.twinkle);
        ctx.fillStyle = `rgba(235, 245, 255, ${(atmosphere.starAlpha * (0.35 + pulse * 0.65)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * horizonY, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Sun or Moon
    let celestialX = width * 0.5;
    if (atmosphere.sunVisible) {
      const p = atmosphere.sunProgress;
      const sx = width * (0.12 + p * 0.76);
      const sy = horizonY * (0.94 - Math.sin(Math.max(0, Math.min(1, p)) * Math.PI) * 0.74);
      celestialX = sx;

      const glowR = Math.min(width, horizonY) * 0.42;
      const sunGlow = ctx.createRadialGradient(sx, sy, 6, sx, sy, glowR);
      const warm = atmosphere.period === 'dawn' || atmosphere.period === 'dusk';
      sunGlow.addColorStop(0, warm ? 'rgba(255, 214, 145, 0.92)' : 'rgba(255, 249, 219, 0.9)');
      sunGlow.addColorStop(0.22, warm ? 'rgba(255, 165, 102, 0.42)' : 'rgba(255, 238, 180, 0.35)');
      sunGlow.addColorStop(1, 'rgba(255, 200, 140, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(sx - glowR, sy - glowR, glowR * 2, glowR * 2);

      ctx.fillStyle = warm ? '#ffe0a3' : '#fffbe6';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(10, horizonY * 0.085), 0, Math.PI * 2);
      ctx.fill();
    } else if (atmosphere.moonVisible) {
      const p = Math.max(0, Math.min(1, atmosphere.moonProgress));
      const mx = width * (0.14 + p * 0.72);
      const my = horizonY * (0.9 - Math.sin(p * Math.PI) * 0.66);
      celestialX = mx;

      const glowR = Math.min(width, horizonY) * 0.35;
      const moonGlow = ctx.createRadialGradient(mx, my, 4, mx, my, glowR);
      moonGlow.addColorStop(0, 'rgba(218, 238, 255, 0.75)');
      moonGlow.addColorStop(0.3, 'rgba(155, 198, 255, 0.22)');
      moonGlow.addColorStop(1, 'rgba(130, 180, 255, 0)');
      ctx.fillStyle = moonGlow;
      ctx.fillRect(mx - glowR, my - glowR, glowR * 2, glowR * 2);

      ctx.fillStyle = '#edf6ff';
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(8, horizonY * 0.068), 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Volumetric clouds
    this._drawClouds(ctx, width, horizonY, atmosphere);

    // 5. Zone-specific distant scenery along the horizon
    this.drawHorizonScenery(ctx, width, horizonY, zone, atmosphere, this.time);

    return celestialX;
  }

  _drawClouds(ctx, width, horizonY, atmosphere) {
    const visibleClouds = Math.max(2, Math.round(atmosphere.cloudCover * this.clouds.length));
    const dl = atmosphere.daylight;
    const baseR = Math.round(92 + dl * 155 - atmosphere.rainIntensity * 48);
    const baseG = Math.round(104 + dl * 146 - atmosphere.rainIntensity * 45);
    const baseB = Math.round(126 + dl * 126 - atmosphere.rainIntensity * 38);

    ctx.save();
    for (let i = 0; i < visibleClouds; i++) {
      const c = this.clouds[i];
      const cx = (c.x - 0.15) * width;
      const cy = c.y * horizonY;
      const rx = 54 * c.scale * (0.85 + atmosphere.cloudCover * 0.45);
      const ry = 18 * c.scale;

      ctx.fillStyle = `rgba(${baseR}, ${baseG}, ${baseB}, ${(0.24 + atmosphere.cloudCover * 0.36).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - rx * 0.45, cy + 4, rx * 0.62, ry * 0.8, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * 0.48, cy + 3, rx * 0.56, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draws signature landmarks for each of the 8 zones (reused by ZonePreview too!).
   */
  drawHorizonScenery(ctx, width, horizonY, zone, atmosphere, time = this.time) {
    const dl = atmosphere.daylight;
    const scale = Math.max(0.45, Math.min(1.25, horizonY / 240));
    const farColor = `rgb(${Math.round(18 + dl * 48)}, ${Math.round(32 + dl * 62)}, ${Math.round(52 + dl * 64)})`;
    const nearColor = `rgb(${Math.round(12 + dl * 28)}, ${Math.round(28 + dl * 48)}, ${Math.round(34 + dl * 40)})`;

    ctx.save();
    if (zone.horizonStyle === 'pine_mountains') {
      // 1. HỒ TĨNH: misty pine mountain range & mirrored evergreen treeline
      ctx.fillStyle = farColor;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      const peaks = [
        [0.0, 0.34], [0.14, 0.16], [0.27, 0.3], [0.44, 0.1],
        [0.62, 0.28], [0.78, 0.13], [0.92, 0.25], [1.0, 0.2],
      ];
      for (const [px, py] of peaks) {
        ctx.lineTo(px * width, horizonY - horizonY * (0.48 - py));
      }
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();

      // Gentle valley mist layer
      const mist = ctx.createLinearGradient(0, horizonY - 36 * scale, 0, horizonY);
      mist.addColorStop(0, 'rgba(215, 240, 248, 0)');
      mist.addColorStop(1, `rgba(215, 240, 248, ${(0.22 * dl).toFixed(2)})`);
      ctx.fillStyle = mist;
      ctx.fillRect(0, horizonY - 36 * scale, width, 36 * scale);

      // Dense evergreen pine forest
      ctx.fillStyle = nearColor;
      const steps = 46;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * width;
        const treeH = (16 + Math.sin(i * 1.7) * 7 + (i % 2 === 0 ? 14 : 4)) * scale;
        ctx.beginPath();
        ctx.moveTo(x - 9 * scale, horizonY + 1);
        ctx.lineTo(x, horizonY - treeH);
        ctx.lineTo(x + 9 * scale, horizonY + 1);
        ctx.closePath();
        ctx.fill();
      }
    } else if (zone.horizonStyle === 'pond_cabin') {
      // 2. HỒ CÂU DỊCH VỤ SEN VÀNG: cozy lakeside fishing pavilion, price sign, lanterns & jetties
      ctx.fillStyle = farColor;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.quadraticCurveTo(width * 0.28, horizonY - horizonY * 0.24, width * 0.56, horizonY - horizonY * 0.1);
      ctx.quadraticCurveTo(width * 0.82, horizonY - horizonY * 0.22, width, horizonY - horizonY * 0.08);
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();

      // Lush manicured trees & hedges
      ctx.fillStyle = `rgb(${Math.round(24 + dl * 38)}, ${Math.round(52 + dl * 62)}, ${Math.round(30 + dl * 32)})`;
      for (let i = 0; i < 16; i++) {
        const tx = (i / 15) * width;
        const tr = (15 + (i % 3) * 6) * scale;
        ctx.beginPath();
        ctx.arc(tx, horizonY - tr * 0.55, tr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillRect(0, horizonY - 7 * scale, width, 9 * scale);

      // Small wooden fishing hut / gazebo on left bank
      const gx = width * 0.2;
      const gy = horizonY - 4 * scale;
      ctx.fillStyle = `rgb(${Math.round(92 + dl * 55)}, ${Math.round(62 + dl * 40)}, ${Math.round(36 + dl * 24)})`;
      ctx.fillRect(gx - 22 * scale, gy - 20 * scale, 4 * scale, 20 * scale);
      ctx.fillRect(gx + 18 * scale, gy - 20 * scale, 4 * scale, 20 * scale);
      ctx.fillStyle = `rgb(${Math.round(140 + dl * 70)}, ${Math.round(96 + dl * 48)}, ${Math.round(36 + dl * 25)})`;
      ctx.beginPath();
      ctx.moveTo(gx - 30 * scale, gy - 18 * scale);
      ctx.lineTo(gx, gy - 36 * scale);
      ctx.lineTo(gx + 30 * scale, gy - 18 * scale);
      ctx.closePath();
      ctx.fill();

      // Main pond owner's cabin on right bank
      const cx = width * 0.78;
      const cy = horizonY - 5 * scale;
      ctx.fillStyle = `rgb(${Math.round(148 + dl * 88)}, ${Math.round(108 + dl * 66)}, ${Math.round(68 + dl * 38)})`;
      ctx.fillRect(cx - 38 * scale, cy - 32 * scale, 76 * scale, 32 * scale);
      // Warm terracotta roof
      ctx.fillStyle = `rgb(${Math.round(126 + dl * 68)}, ${Math.round(48 + dl * 28)}, ${Math.round(38 + dl * 22)})`;
      ctx.beginPath();
      ctx.moveTo(cx - 46 * scale, cy - 31 * scale);
      ctx.lineTo(cx, cy - 58 * scale);
      ctx.lineTo(cx + 46 * scale, cy - 31 * scale);
      ctx.closePath();
      ctx.fill();
      // Glowing windows & door
      ctx.fillStyle = dl < 0.6 ? '#ffe28a' : 'rgba(215, 240, 255, 0.85)';
      ctx.fillRect(cx - 26 * scale, cy - 23 * scale, 15 * scale, 12 * scale);
      ctx.fillRect(cx + 11 * scale, cy - 23 * scale, 15 * scale, 12 * scale);
      ctx.fillStyle = '#5c371c';
      ctx.fillRect(cx - 6 * scale, cy - 20 * scale, 12 * scale, 20 * scale);

      // Wooden hourly-fee signboard beside the cabin
      const sx = cx - 78 * scale;
      ctx.fillStyle = '#6b3e1b';
      ctx.fillRect(sx - 2 * scale, cy - 36 * scale, 4 * scale, 36 * scale);
      ctx.fillStyle = '#f5d782';
      ctx.strokeStyle = '#7a451a';
      ctx.lineWidth = 1.5;
      ctx.fillRect(sx - 34 * scale, cy - 48 * scale, 68 * scale, 22 * scale);
      ctx.strokeRect(sx - 34 * scale, cy - 48 * scale, 68 * scale, 22 * scale);
      ctx.fillStyle = '#4f2209';
      ctx.font = `bold ${Math.max(8, Math.round(9.5 * scale))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SEN VÀNG', sx, cy - 41 * scale);
      ctx.fillText(`${zone.hourlyFee} xu/giờ`, sx, cy - 31 * scale);

      // Warm string lanterns along the lakeside fence
      ctx.strokeStyle = 'rgba(40, 28, 18, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx + 24 * scale, gy - 16 * scale);
      ctx.quadraticCurveTo(width * 0.45, horizonY - 12 * scale, sx - 32 * scale, cy - 30 * scale);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const f = (i + 1) / 9;
        const lx = gx + 24 * scale + (sx - 32 * scale - (gx + 24 * scale)) * f;
        const ly = horizonY - (18 - Math.sin(f * Math.PI) * 5) * scale;
        ctx.fillStyle = dl < 0.65 ? '#ffd466' : '#f29f4b';
        ctx.beginPath();
        ctx.arc(lx, ly, 3 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (zone.horizonStyle === 'willow_hills') {
      // 3. KHÚC SÔNG: warm autumn hills, arched stone bridge & swaying weeping willows
      ctx.fillStyle = farColor;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.quadraticCurveTo(width * 0.24, horizonY - horizonY * 0.36, width * 0.52, horizonY - horizonY * 0.15);
      ctx.quadraticCurveTo(width * 0.82, horizonY - horizonY * 0.34, width, horizonY - horizonY * 0.12);
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();

      // Distant rustic stone arched bridge crossing the river bend
      const bx = width * 0.5;
      const bw = 135 * scale;
      const bh = 24 * scale;
      ctx.fillStyle = `rgb(${Math.round(88 + dl * 62)}, ${Math.round(82 + dl * 56)}, ${Math.round(74 + dl * 48)})`;
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.5, horizonY);
      ctx.lineTo(bx - bw * 0.5, horizonY - bh * 0.65);
      ctx.quadraticCurveTo(bx, horizonY - bh * 1.25, bx + bw * 0.5, horizonY - bh * 0.65);
      ctx.lineTo(bx + bw * 0.5, horizonY);
      // Carve stone arches
      ctx.lineTo(bx + bw * 0.24, horizonY);
      ctx.arc(bx + bw * 0.12, horizonY, bw * 0.12, 0, Math.PI, true);
      ctx.arc(bx - bw * 0.12, horizonY, bw * 0.12, 0, Math.PI, true);
      ctx.closePath();
      ctx.fill();

      // Opposite riverbank
      ctx.fillStyle = nearColor;
      ctx.fillRect(0, horizonY - 7 * scale, width * 0.38, 9 * scale);
      ctx.fillRect(width * 0.62, horizonY - 7 * scale, width * 0.38, 9 * scale);

      // Autumn trees & swaying weeping willows
      const trees = [
        { tx: 0.09, hue: 'willow' },
        { tx: 0.24, hue: 'autumn' },
        { tx: 0.76, hue: 'autumn' },
        { tx: 0.9, hue: 'willow' },
      ];
      for (const { tx, hue } of trees) {
        const x = tx * width;
        const trunkH = 38 * scale;
        ctx.fillStyle = `rgb(${Math.round(32 + dl * 38)}, ${Math.round(26 + dl * 30)}, ${Math.round(20 + dl * 20)})`;
        ctx.fillRect(x - 3 * scale, horizonY - trunkH, 6 * scale, trunkH);

        ctx.fillStyle =
          hue === 'autumn'
            ? `rgb(${Math.round(110 + dl * 112)}, ${Math.round(58 + dl * 62)}, ${Math.round(24 + dl * 22)})`
            : `rgb(${Math.round(32 + dl * 56)}, ${Math.round(56 + dl * 64)}, ${Math.round(28 + dl * 24)})`;
        ctx.beginPath();
        ctx.arc(x, horizonY - trunkH - 6 * scale, 26 * scale, 0, Math.PI * 2);
        ctx.fill();

        if (hue === 'willow') {
          ctx.strokeStyle = `rgba(${Math.round(56 + dl * 82)}, ${Math.round(82 + dl * 72)}, ${Math.round(38 + dl * 28)}, 0.78)`;
          ctx.lineWidth = 1.6 * scale;
          for (let b = -3; b <= 3; b++) {
            const sway = Math.sin(time * 1.6 + b + tx * 9) * 4.5 * scale;
            ctx.beginPath();
            ctx.moveTo(x + b * 6.5 * scale, horizonY - trunkH + 2 * scale);
            ctx.quadraticCurveTo(x + b * 7 * scale + sway, horizonY - 18 * scale, x + b * 6 * scale + sway * 1.4, horizonY - 3 * scale);
            ctx.stroke();
          }
        }
      }
    } else if (zone.horizonStyle === 'snow_peaks') {
      // 4. SUỐI ĐẦU NGUỒN: towering snow peaks + animated cascading waterfall + mist + alpine pines
      const peaks = [
        [0, 0.28], [0.13, 0.06], [0.27, 0.24], [0.43, 0.03],
        [0.6, 0.25], [0.76, 0.08], [0.9, 0.24], [1, 0.16],
      ];
      ctx.fillStyle = farColor;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (const [px, py] of peaks) ctx.lineTo(px * width, horizonY - horizonY * (0.54 - py));
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();

      // Snow caps
      ctx.fillStyle = `rgba(246, 252, 255, ${(0.45 + dl * 0.5).toFixed(2)})`;
      for (const [px, py] of peaks) {
        if (py > 0.14) continue;
        const topX = px * width;
        const topY = horizonY - horizonY * (0.54 - py);
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.lineTo(topX - 28 * scale, topY + 30 * scale);
        ctx.lineTo(topX - 9 * scale, topY + 23 * scale);
        ctx.lineTo(topX + 5 * scale, topY + 34 * scale);
        ctx.lineTo(topX + 28 * scale, topY + 26 * scale);
        ctx.closePath();
        ctx.fill();
      }

      // Rocky cliff face + animated cascading waterfall!
      const wfX = width * 0.56;
      const wfTop = horizonY - 62 * scale;
      ctx.fillStyle = `rgb(${Math.round(34 + dl * 42)}, ${Math.round(44 + dl * 48)}, ${Math.round(54 + dl * 52)})`;
      ctx.beginPath();
      ctx.moveTo(wfX - 48 * scale, horizonY);
      ctx.lineTo(wfX - 34 * scale, wfTop - 6 * scale);
      ctx.lineTo(wfX + 38 * scale, wfTop - 2 * scale);
      ctx.lineTo(wfX + 54 * scale, horizonY);
      ctx.closePath();
      ctx.fill();

      // Falling water ribbon
      const wfGrad = ctx.createLinearGradient(wfX, wfTop, wfX, horizonY);
      wfGrad.addColorStop(0, `rgba(218, 248, 255, ${(0.65 + dl * 0.3).toFixed(2)})`);
      wfGrad.addColorStop(1, `rgba(170, 234, 248, ${(0.55 + dl * 0.3).toFixed(2)})`);
      ctx.fillStyle = wfGrad;
      ctx.fillRect(wfX - 13 * scale, wfTop, 26 * scale, horizonY - wfTop);

      // Animated white foam streaks falling down the cascade
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2 * scale;
      for (let s = -2; s <= 2; s++) {
        const offset = ((time * 48 + s * 19) % Math.max(12, horizonY - wfTop));
        const sy = wfTop + offset;
        ctx.beginPath();
        ctx.moveTo(wfX + s * 4.5 * scale, sy);
        ctx.lineTo(wfX + s * 4.5 * scale, Math.min(horizonY, sy + 11 * scale));
        ctx.stroke();
      }
      // Misty splash cloud at waterfall base
      for (let m = -2; m <= 2; m++) {
        const pulse = 0.75 + 0.25 * Math.sin(time * 4 + m * 1.4);
        ctx.fillStyle = `rgba(235, 250, 255, ${(0.48 * pulse).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(wfX + m * 10 * scale, horizonY - 2 * scale, (9 + Math.abs(m) * 2) * scale * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      // Alpine pines framing left and right
      ctx.fillStyle = nearColor;
      for (let i = 0; i < 40; i++) {
        const tx = (i / 39) * width;
        if (Math.abs(tx - wfX) < 38 * scale) continue;
        const th = (16 + ((i * 7) % 5) * 4.5) * scale;
        ctx.beginPath();
        ctx.moveTo(tx - 6.5 * scale, horizonY + 1);
        ctx.lineTo(tx, horizonY - th);
        ctx.lineTo(tx + 6.5 * scale, horizonY + 1);
        ctx.closePath();
        ctx.fill();
      }
    } else if (zone.horizonStyle === 'lighthouse_bay') {
      // 5. CẦU CẢNG VEN BIỂN: rocky headland, iconic red-white lighthouse + beam, sailboats & seagulls
      ctx.fillStyle = farColor;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(0, horizonY - 22 * scale);
      ctx.quadraticCurveTo(width * 0.2, horizonY - 48 * scale, width * 0.4, horizonY);
      ctx.closePath();
      ctx.fill();

      // Striped coastal lighthouse
      const lx = width * 0.18;
      const ly = horizonY - 28 * scale;
      ctx.fillStyle = `rgb(${Math.round(145 + dl * 100)}, ${Math.round(150 + dl * 98)}, ${Math.round(158 + dl * 92)})`;
      ctx.beginPath();
      ctx.moveTo(lx - 8 * scale, ly);
      ctx.lineTo(lx - 4.5 * scale, ly - 44 * scale);
      ctx.lineTo(lx + 4.5 * scale, ly - 44 * scale);
      ctx.lineTo(lx + 8 * scale, ly);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = `rgb(${Math.round(148 + dl * 85)}, ${Math.round(38 + dl * 28)}, ${Math.round(42 + dl * 28)})`;
      ctx.fillRect(lx - 6.5 * scale, ly - 16 * scale, 13 * scale, 8 * scale);
      ctx.fillRect(lx - 5.5 * scale, ly - 32 * scale, 11 * scale, 8 * scale);
      ctx.fillRect(lx - 5.5 * scale, ly - 50 * scale, 11 * scale, 6 * scale);

      // Sweeping lighthouse beam
      const beamAlpha = dl < 0.72 ? (0.72 - dl) * 0.8 + 0.14 : 0.14;
      const sweep = Math.sin(time * 0.9);
      const beamGrad = ctx.createLinearGradient(lx, ly - 46 * scale, lx + sweep * 210 * scale, ly - 54 * scale);
      beamGrad.addColorStop(0, `rgba(255, 240, 170, ${beamAlpha.toFixed(3)})`);
      beamGrad.addColorStop(1, 'rgba(255, 240, 170, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 46 * scale);
      ctx.lineTo(lx + sweep * 220 * scale, ly - 68 * scale);
      ctx.lineTo(lx + sweep * 220 * scale, ly - 28 * scale);
      ctx.closePath();
      ctx.fill();

      // Distant white sailboats on the bay horizon
      const boats = [
        { x: width * 0.66 + Math.sin(time * 0.25) * 14 * scale, s: 1.0 * scale },
        { x: width * 0.84 - Math.cos(time * 0.2) * 10 * scale, s: 0.72 * scale },
      ];
      for (const b of boats) {
        ctx.fillStyle = `rgb(${Math.round(40 + dl * 55)}, ${Math.round(52 + dl * 62)}, ${Math.round(68 + dl * 65)})`;
        ctx.beginPath();
        ctx.moveTo(b.x - 14 * b.s, horizonY - 1);
        ctx.lineTo(b.x + 14 * b.s, horizonY - 1);
        ctx.lineTo(b.x + 10 * b.s, horizonY + 3 * b.s);
        ctx.lineTo(b.x - 10 * b.s, horizonY + 3 * b.s);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = `rgba(248, 252, 255, ${(0.5 + dl * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(b.x, horizonY - 2);
        ctx.lineTo(b.x, horizonY - 26 * b.s);
        ctx.lineTo(b.x + 12 * b.s, horizonY - 4 * b.s);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(b.x - 2 * b.s, horizonY - 3 * b.s);
        ctx.lineTo(b.x - 2 * b.s, horizonY - 20 * b.s);
        ctx.lineTo(b.x - 11 * b.s, horizonY - 4 * b.s);
        ctx.closePath();
        ctx.fill();
      }

      // Soaring coastal seagulls
      ctx.strokeStyle = `rgba(240, 248, 255, ${(0.35 + dl * 0.5).toFixed(2)})`;
      ctx.lineWidth = 1.4 * scale;
      for (let g = 0; g < 4; g++) {
        const gx = ((width * (0.45 + g * 0.13) + time * 12) % (width + 40)) - 20;
        const gy = horizonY * (0.34 + (g % 2) * 0.16) + Math.sin(time * 2 + g) * 5;
        const wing = Math.sin(time * 5 + g * 2) * 3.5 * scale;
        ctx.beginPath();
        ctx.moveTo(gx - 7 * scale, gy + wing);
        ctx.quadraticCurveTo(gx - 3 * scale, gy - 4 * scale, gx, gy);
        ctx.quadraticCurveTo(gx + 3 * scale, gy - 4 * scale, gx + 7 * scale, gy + wing);
        ctx.stroke();
      }
    } else if (zone.horizonStyle === 'mangrove_forest') {
      // 6. ĐẦM NGẬP MẶN: tangled prop-root mangrove wall + rustic stilt hut + wooden sampan
      ctx.fillStyle = `rgb(${Math.round(16 + dl * 28)}, ${Math.round(38 + dl * 48)}, ${Math.round(28 + dl * 26)})`;
      ctx.fillRect(0, horizonY - 18 * scale, width, 20 * scale);

      // Dense arched mangrove canopies
      for (let i = 0; i < 24; i++) {
        const mx = (i / 23) * width + Math.sin(i * 2.3) * 10 * scale;
        const mr = (18 + ((i * 7) % 5) * 4.5) * scale;
        ctx.fillStyle = `rgb(${Math.round(22 + dl * 32)}, ${Math.round(52 + dl * 56)}, ${Math.round(32 + dl * 28)})`;
        ctx.beginPath();
        ctx.arc(mx, horizonY - mr * 0.65, mr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tangled arched mangrove stilt roots stepping into the water
      ctx.strokeStyle = `rgba(${Math.round(48 + dl * 36)}, ${Math.round(38 + dl * 26)}, ${Math.round(22 + dl * 16)}, 0.88)`;
      ctx.lineWidth = 1.8 * scale;
      for (let i = 0; i < 32; i++) {
        const mx = (i / 31) * width;
        const dir = i % 2 === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(mx, horizonY - 20 * scale);
        ctx.quadraticCurveTo(mx + dir * 10 * scale, horizonY - 9 * scale, mx + dir * 14 * scale, horizonY + 1);
        ctx.stroke();
      }

      // Rustic stilt hut nestled among the mangroves
      const hx = width * 0.25;
      const hy = horizonY;
      ctx.strokeStyle = `rgb(${Math.round(62 + dl * 38)}, ${Math.round(46 + dl * 28)}, ${Math.round(28 + dl * 18)})`;
      ctx.lineWidth = 2.5 * scale;
      for (const ox of [-20, -6, 8, 22]) {
        ctx.beginPath();
        ctx.moveTo(hx + ox * scale, hy);
        ctx.lineTo(hx + ox * scale, hy - 14 * scale);
        ctx.stroke();
      }
      ctx.fillStyle = `rgb(${Math.round(92 + dl * 58)}, ${Math.round(68 + dl * 42)}, ${Math.round(38 + dl * 24)})`;
      ctx.fillRect(hx - 22 * scale, hy - 30 * scale, 46 * scale, 18 * scale);
      // Leaf-thatched roof
      ctx.fillStyle = `rgb(${Math.round(82 + dl * 62)}, ${Math.round(72 + dl * 48)}, ${Math.round(34 + dl * 24)})`;
      ctx.beginPath();
      ctx.moveTo(hx - 30 * scale, hy - 28 * scale);
      ctx.lineTo(hx + 1 * scale, hy - 46 * scale);
      ctx.lineTo(hx + 32 * scale, hy - 28 * scale);
      ctx.closePath();
      ctx.fill();
      if (dl < 0.65) {
        ctx.fillStyle = '#ffda78';
        ctx.fillRect(hx - 6 * scale, hy - 24 * scale, 10 * scale, 9 * scale);
      }

      // Moored wooden sampan boat near right mangroves
      const bx = width * 0.78;
      ctx.fillStyle = `rgb(${Math.round(72 + dl * 44)}, ${Math.round(48 + dl * 28)}, ${Math.round(28 + dl * 18)})`;
      ctx.beginPath();
      ctx.moveTo(bx - 24 * scale, hy - 3 * scale);
      ctx.quadraticCurveTo(bx, hy + 4 * scale, bx + 24 * scale, hy - 3 * scale);
      ctx.lineTo(bx + 18 * scale, hy + 1 * scale);
      ctx.lineTo(bx - 18 * scale, hy + 1 * scale);
      ctx.closePath();
      ctx.fill();
    } else if (zone.horizonStyle === 'snow_forest') {
      // 8. HỒ BĂNG PHƯƠNG BẮC: glowing aurora borealis + snowy arctic peaks + frosted pines
      // Shimmering aurora ribbons (vivid at dusk/night, subtle even in crisp arctic day!)
      const auroraAlpha = dl < 0.55 ? (0.55 - dl) * 1.35 + 0.28 : 0.22;
      ctx.save();
      ctx.shadowColor = 'rgba(105, 255, 195, 0.85)';
      ctx.shadowBlur = 16;
      for (let b = 0; b < 4; b++) {
        ctx.strokeStyle =
          b % 2 === 0
            ? `rgba(92, 255, 190, ${(auroraAlpha * 0.55).toFixed(2)})`
            : `rgba(154, 138, 255, ${(auroraAlpha * 0.45).toFixed(2)})`;
        ctx.lineWidth = (11 - b * 1.8) * scale;
        ctx.beginPath();
        for (let x = 0; x <= width; x += 20) {
          const y = horizonY * (0.2 + b * 0.085) + Math.sin(x * 0.014 + time * 0.6 + b) * 14 * scale;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Snowy arctic mountain ridge
      ctx.fillStyle = `rgb(${Math.round(112 + dl * 116)}, ${Math.round(136 + dl * 104)}, ${Math.round(168 + dl * 82)})`;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.quadraticCurveTo(width * 0.22, horizonY - horizonY * 0.34, width * 0.48, horizonY - horizonY * 0.14);
      ctx.quadraticCurveTo(width * 0.76, horizonY - horizonY * 0.32, width, horizonY - horizonY * 0.12);
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();

      // Snow-dusted arctic pines
      for (let i = 0; i < 36; i++) {
        const tx = (i / 35) * width + Math.sin(i * 1.9) * 5 * scale;
        const th = (20 + ((i * 11) % 6) * 5) * scale;
        ctx.fillStyle = `rgb(${Math.round(18 + dl * 26)}, ${Math.round(48 + dl * 52)}, ${Math.round(52 + dl * 44)})`;
        ctx.beginPath();
        ctx.moveTo(tx - 8 * scale, horizonY + 1);
        ctx.lineTo(tx, horizonY - th);
        ctx.lineTo(tx + 8 * scale, horizonY + 1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(245, 252, 255, 0.88)';
        ctx.beginPath();
        ctx.moveTo(tx - 4.5 * scale, horizonY - th * 0.58);
        ctx.lineTo(tx, horizonY - th);
        ctx.lineTo(tx + 4.5 * scale, horizonY - th * 0.58);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // 7. ĐẠI DƯƠNG SÂU: vast open ocean with distant volcanic sea stacks & trawler silhouette
      ctx.fillStyle = farColor;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(width * 0.66, horizonY);
      ctx.quadraticCurveTo(width * 0.74, horizonY - 26 * scale, width * 0.83, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(width * 0.81, horizonY);
      ctx.quadraticCurveTo(width * 0.86, horizonY - 15 * scale, width * 0.91, horizonY);
      ctx.closePath();
      ctx.fill();

      // Distant fishing trawler silhouette on the open horizon
      ctx.globalAlpha = 0.82;
      const sx = width * 0.24 + Math.sin(time * 0.2) * 10 * scale;
      ctx.fillStyle = `rgb(${Math.round(16 + dl * 32)}, ${Math.round(28 + dl * 42)}, ${Math.round(48 + dl * 48)})`;
      ctx.beginPath();
      ctx.moveTo(sx - 24 * scale, horizonY - 2 * scale);
      ctx.lineTo(sx + 26 * scale, horizonY - 2 * scale);
      ctx.lineTo(sx + 20 * scale, horizonY + 3 * scale);
      ctx.lineTo(sx - 18 * scale, horizonY + 3 * scale);
      ctx.closePath();
      ctx.fill();
      // Wheelhouse & mast
      ctx.fillRect(sx - 8 * scale, horizonY - 12 * scale, 16 * scale, 10 * scale);
      ctx.fillRect(sx + 4 * scale, horizonY - 24 * scale, 2 * scale, 14 * scale);
      if (dl < 0.6) {
        ctx.fillStyle = '#ffe38a';
        ctx.fillRect(sx - 4 * scale, horizonY - 9 * scale, 4 * scale, 3 * scale);
        ctx.fillRect(sx + 2 * scale, horizonY - 9 * scale, 4 * scale, 3 * scale);
      }
    }
    ctx.restore();
  }

  /**
   * Soft celestial reflection glint column on the water surface below the sun or moon.
   */
  drawWaterReflection(ctx, waterX, waterY, waterW, waterH, celestialX, atmosphere) {
    const isSun = atmosphere.sunVisible && atmosphere.daylight > 0.25;
    const isMoon = !isSun && atmosphere.moonVisible;
    if (!isSun && !isMoon) return;

    const strength = (1 - atmosphere.cloudCover * 0.78) * (isSun ? 0.36 : 0.28);
    if (strength <= 0.03) return;

    ctx.save();
    const color = isSun
      ? atmosphere.period === 'dawn' || atmosphere.period === 'dusk'
        ? [255, 192, 128]
        : [255, 248, 215]
      : [195, 224, 255];

    const bands = 14;
    for (let i = 0; i < bands; i++) {
      const f = i / bands;
      const y = waterY + 6 + f * waterH * 0.52;
      const spread = (14 + f * 72) * (0.8 + 0.2 * Math.sin(this.time * 2.2 + i * 1.5));
      const wobble = Math.sin(this.time * 2.7 + i * 1.9) * (4 + f * 10);
      const a = strength * (1 - f) * (0.45 + 0.55 * Math.sin(this.time * 3.1 + i));
      ctx.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${Math.max(0, a).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(celestialX + wobble, y, spread, 1.8 + f * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draws floating leaves, lily pads, buoys, ice floes & sea foam ON TOP of the refracted water
   * so they stay crisp and UNREFRACTED.
   */
  drawFloatingSurface(ctx, waterX, waterY, waterW, waterH, waterSim, atmosphere, skip3dProps = false) {
    const dl = atmosphere.daylight;
    const lightTint = 0.42 + dl * 0.58;

    ctx.save();
    for (const p of this.floatingProps) {
      if (skip3dProps && (p.kind === 'buoy' || p.kind === 'ice')) continue;
      const x = waterX + p.wx * waterW;
      const waveOffset = waterSim.sampleHeight(p.wx, p.wy) * 6;
      const y = waterY + p.wy * waterH + waveOffset;
      const depthScale = 0.58 + p.wy * 0.55;
      const r = p.r * depthScale;

      ctx.save();
      ctx.translate(x, y);

      if (p.kind === 'lily') {
        ctx.fillStyle = 'rgba(4, 18, 22, 0.28)';
        ctx.beginPath();
        ctx.ellipse(2, 3, r * 1.04, r * 0.64, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(p.angle);
        ctx.scale(1, 0.62);
        ctx.fillStyle = `rgb(${Math.round(42 * lightTint)}, ${Math.round(132 * lightTint)}, ${Math.round(74 * lightTint)})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, 0.22, Math.PI * 2 - 0.22);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = `rgba(${Math.round(92 * lightTint)}, ${Math.round(176 * lightTint)}, ${Math.round(110 * lightTint)}, 0.55)`;
        ctx.lineWidth = 1;
        for (let v = 0; v < 5; v++) {
          const a = 0.7 + v * 1.05;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
          ctx.stroke();
        }

        if (p.flower) {
          ctx.scale(1, 1.5);
          ctx.fillStyle = p.golden
            ? `rgb(${Math.round(255 * lightTint)}, ${Math.round(212 * lightTint)}, ${Math.round(88 * lightTint)})`
            : `rgb(${Math.round(248 * lightTint)}, ${Math.round(172 * lightTint)}, ${Math.round(196 * lightTint)})`;
          for (let pet = 0; pet < 6; pet++) {
            ctx.save();
            ctx.rotate((pet / 6) * Math.PI * 2);
            ctx.beginPath();
            ctx.ellipse(r * 0.24, 0, r * 0.24, r * 0.11, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.fillStyle = p.golden ? '#fff5cc' : '#ffd166';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.kind === 'leaf' || p.kind === 'kelp_leaf') {
        ctx.rotate(p.angle);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.ellipse(1.5, 2.5, r, r * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.88;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-r * 0.85, 0);
        ctx.lineTo(r * 0.85, 0);
        ctx.stroke();
      } else if (p.kind === 'buoy') {
        const tilt = Math.sin(p.phase * 1.2) * 0.16;
        ctx.rotate(tilt);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 5, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e05143';
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, 4);
        ctx.lineTo(-r * 0.32, -r * 0.85);
        ctx.lineTo(r * 0.32, -r * 0.85);
        ctx.lineTo(r * 0.55, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-r * 0.42, -r * 0.42, r * 0.84, r * 0.28);
        if (dl < 0.45 && Math.sin(this.time * 3.5) > 0) {
          ctx.fillStyle = '#ffec99';
          ctx.beginPath();
          ctx.arc(0, -r * 0.95, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.kind === 'ice') {
        ctx.rotate(p.angle * 0.15);
        ctx.fillStyle = 'rgba(8, 24, 40, 0.25)';
        ctx.beginPath();
        ctx.ellipse(2, 4, r * 1.3, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        const ig = ctx.createLinearGradient(-r, -r * 0.4, r, r * 0.4);
        ig.addColorStop(0, 'rgba(245, 252, 255, 0.95)');
        ig.addColorStop(1, 'rgba(170, 215, 240, 0.9)');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.moveTo(-r * 1.2, 0);
        ctx.lineTo(-r * 0.5, -r * 0.5);
        ctx.lineTo(r * 0.6, -r * 0.42);
        ctx.lineTo(r * 1.25, r * 0.05);
        ctx.lineTo(r * 0.5, r * 0.48);
        ctx.lineTo(-r * 0.7, r * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (p.kind === 'foam') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.4, r * 0.32, p.angle, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Draws foreground wooden dock / stone bank / coastal pier / boat stern / ice shelf.
   * Supports distant angled overlook perspective (`angBlend > 0`) in 2D Canvas fallback mode.
   */
  drawForegroundShore(ctx, width, height, shoreY, zone, atmosphere, angBlend = 0) {
    const dl = atmosphere.daylight;
    const shade = 0.42 + dl * 0.58;
    const dockH = height - shoreY;

    ctx.save();
    if (angBlend > 0.15) {
      // 90-degree side-elevation pier / bank / boat stern protruding from the LEFT edge over the lake!
      const deckColor =
        zone.shoreStyle === 'ice_shelf'
          ? `rgb(${Math.round(212 * shade)}, ${Math.round(234 * shade)}, ${Math.round(248 * shade)})`
          : zone.shoreStyle === 'stone_bank'
          ? `rgb(${Math.round(92 * shade)}, ${Math.round(104 * shade)}, ${Math.round(86 * shade)})`
          : zone.shoreStyle === 'boat_stern'
          ? `rgb(${Math.round(145 * shade)}, ${Math.round(102 * shade)}, ${Math.round(62 * shade)})`
          : `rgb(${Math.round(108 * shade)}, ${Math.round(74 * shade)}, ${Math.round(48 * shade)})`;
      const postColor =
        zone.shoreStyle === 'ice_shelf'
          ? `rgb(${Math.round(142 * shade)}, ${Math.round(186 * shade)}, ${Math.round(214 * shade)})`
          : `rgb(${Math.round(68 * shade)}, ${Math.round(44 * shade)}, ${Math.round(28 * shade)})`;
      const pierW = width * 0.255;
      const deckY = height * 0.625;
      const deckThick = Math.max(14, height * 0.028);
      ctx.globalAlpha = Math.min(1, angBlend * 1.15);

      // Vertical support pilings dipping straight down into the lake water!
      ctx.fillStyle = postColor;
      for (const frac of [0.22, 0.56, 0.88]) {
        const px = pierW * frac;
        ctx.fillRect(px - 6, deckY + deckThick - 2, 12, height * 0.12);
        // Subtle water surface ring around each piling
        ctx.strokeStyle = 'rgba(215, 245, 255, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(px, deckY + deckThick + height * 0.115, 16, 4.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Horizontal side-profile pier deck / bank ledge
      ctx.fillStyle = deckColor;
      ctx.fillRect(0, deckY, pierW, deckThick);
      ctx.fillStyle = `rgba(255, 240, 215, ${(0.22 * shade).toFixed(2)})`;
      ctx.fillRect(0, deckY, pierW, 3);
      // Side mooring bollard at pier tip
      ctx.fillStyle = postColor;
      ctx.fillRect(pierW - 14, deckY - 18, 10, 20);
      ctx.restore();
      return;
    }
    if (zone.shoreStyle === 'wooden_dock' || zone.shoreStyle === 'coastal_pier') {
      const baseR = zone.shoreStyle === 'coastal_pier' ? 88 : zone.id === 'mangrove_swamp' ? 86 : 108;
      const baseG = zone.shoreStyle === 'coastal_pier' ? 78 : zone.id === 'mangrove_swamp' ? 68 : 74;
      const baseB = zone.shoreStyle === 'coastal_pier' ? 72 : zone.id === 'mangrove_swamp' ? 46 : 48;

      const shadowGrad = ctx.createLinearGradient(0, shoreY - 14, 0, shoreY + 6);
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      shadowGrad.addColorStop(1, 'rgba(3, 12, 20, 0.45)');
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(0, shoreY - 14, width, 20);

      ctx.fillStyle = `rgb(${Math.round(baseR * shade)}, ${Math.round(baseG * shade)}, ${Math.round(baseB * shade)})`;
      ctx.fillRect(0, shoreY, width, dockH + 2);

      ctx.strokeStyle = 'rgba(18, 12, 8, 0.55)';
      ctx.lineWidth = 2;
      const plankW = Math.max(46, Math.round(width / 16));
      for (let x = 0; x < width; x += plankW) {
        ctx.beginPath();
        ctx.moveTo(x, shoreY);
        ctx.lineTo(x - 8, height);
        ctx.stroke();
      }

      ctx.fillStyle = `rgba(255, 232, 196, ${(0.18 * shade).toFixed(3)})`;
      ctx.fillRect(0, shoreY, width, 3);

      const postPositions = zone.shoreStyle === 'coastal_pier' ? [0.06, 0.94] : [0.08, 0.92];
      for (const px of postPositions) {
        const x = px * width;
        ctx.fillStyle = `rgb(${Math.round(72 * shade)}, ${Math.round(52 * shade)}, ${Math.round(38 * shade)})`;
        ctx.fillRect(x - 14, shoreY - 22, 28, dockH + 24);
        ctx.fillStyle = `rgb(${Math.round(115 * shade)}, ${Math.round(88 * shade)}, ${Math.round(64 * shade)})`;
        ctx.beginPath();
        ctx.ellipse(x, shoreY - 22, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (zone.shoreStyle === 'ice_shelf') {
      const igrad = ctx.createLinearGradient(0, shoreY, 0, height);
      igrad.addColorStop(0, `rgb(${Math.round(232 * shade)}, ${Math.round(244 * shade)}, ${Math.round(252 * shade)})`);
      igrad.addColorStop(1, `rgb(${Math.round(150 * shade)}, ${Math.round(184 * shade)}, ${Math.round(214 * shade)})`);
      ctx.fillStyle = igrad;
      ctx.beginPath();
      ctx.moveTo(0, shoreY + 6);
      for (let x = 0; x <= width; x += 70) {
        ctx.quadraticCurveTo(x + 35, shoreY - 8 + Math.sin(x * 0.03) * 5, x + 70, shoreY + 4);
      }
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(110, 160, 200, ${(0.5 * shade).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 9; i++) {
        const cx = (((i * 137) % 100) / 100) * width;
        ctx.beginPath();
        ctx.moveTo(cx, shoreY + 12);
        ctx.lineTo(cx + 16, shoreY + 26);
        ctx.lineTo(cx + 6, shoreY + 40);
        ctx.stroke();
      }
    } else if (zone.shoreStyle === 'stone_bank') {
      const grad = ctx.createLinearGradient(0, shoreY, 0, height);
      grad.addColorStop(0, `rgb(${Math.round(68 * shade)}, ${Math.round(78 * shade)}, ${Math.round(62 * shade)})`);
      grad.addColorStop(1, `rgb(${Math.round(42 * shade)}, ${Math.round(48 * shade)}, ${Math.round(40 * shade)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, shoreY + 6);
      for (let x = 0; x <= width; x += 60) {
        ctx.quadraticCurveTo(x + 30, shoreY - 6 + Math.sin(x * 0.04) * 5, x + 60, shoreY + 4);
      }
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();
    } else {
      // Deep Ocean fishing vessel stern rail + orange life ring
      const grad = ctx.createLinearGradient(0, shoreY, 0, height);
      grad.addColorStop(0, `rgb(${Math.round(182 * shade)}, ${Math.round(192 * shade)}, ${Math.round(204 * shade)})`);
      grad.addColorStop(0.25, `rgb(${Math.round(58 * shade)}, ${Math.round(74 * shade)}, ${Math.round(98 * shade)})`);
      grad.addColorStop(1, `rgb(${Math.round(28 * shade)}, ${Math.round(38 * shade)}, ${Math.round(54 * shade)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, shoreY - 6);
      ctx.quadraticCurveTo(width * 0.5, shoreY + 12, width, shoreY - 6);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Life ring mounted on right gunwale
      const rx = width * 0.88;
      const ry = shoreY + Math.min(22, dockH * 0.42);
      ctx.strokeStyle = `rgb(${Math.round(238 * shade)}, ${Math.round(92 * shade)}, ${Math.round(56 * shade)})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(rx, ry, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.88 * shade).toFixed(2)})`;
      ctx.lineWidth = 6;
      for (const a of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 13, a - 0.16, a + 0.16);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Renders atmospheric snow, rain streaks and night fireflies in foreground.
   */
  drawWeatherOverlay(ctx, width, height, zone, atmosphere) {
    // 0) Volumetric golden Sun God-Rays angling across the lake during bright clear/partly-cloudy sky!
    if (atmosphere.sunVisible && atmosphere.daylight > 0.32 && (atmosphere.rainIntensity || 0) < 0.2) {
      const rayStrength = Math.max(0, (1 - (atmosphere.cloudCover || 0) * 0.9) * (0.35 + atmosphere.daylight * 0.65));
      if (rayStrength > 0.14) {
        const p = Math.max(0, Math.min(1, atmosphere.sunProgress ?? 0.5));
        const sx = width * (0.14 + p * 0.72);
        const warm = atmosphere.period === 'dawn' || atmosphere.period === 'dusk';
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let r = 0; r < 4; r++) {
          const spread = (r - 1.5) * width * 0.14 + Math.sin(this.time * 0.35 + r) * 18;
          const beam = ctx.createLinearGradient(sx, 0, sx + spread * 1.4, height * 0.74);
          beam.addColorStop(0, warm ? `rgba(255, 206, 138, ${(0.085 * rayStrength).toFixed(3)})` : `rgba(255, 250, 224, ${(0.07 * rayStrength).toFixed(3)})`);
          beam.addColorStop(1, 'rgba(255, 240, 200, 0)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(sx + (r - 1.5) * 26, 0);
          ctx.lineTo(sx + (r - 1.5) * 26 + 52, 0);
          ctx.lineTo(sx + spread * 1.6 + 135, height * 0.74);
          ctx.lineTo(sx + spread * 1.6 - 45, height * 0.74);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Soft drifting morning mist ribbons at Dawn & early morning (04:45 -> 08:30)
    const h = typeof atmosphere.hours === 'number' ? atmosphere.hours : atmosphere.period === 'dawn' ? 6.2 : 12;
    let mistAlpha = 0;
    if (atmosphere.period === 'dawn' || (h >= 4.75 && h < 7.5)) {
      mistAlpha = 1.0;
    } else if (h >= 7.5 && h <= 8.5) {
      mistAlpha = Math.max(0, 1 - (h - 7.5) / 1.0) * 0.68;
    }
    if (
      mistAlpha > 0.04 &&
      (zone.id === 'calm_lake' ||
        zone.id === 'stocked_pond' ||
        zone.id === 'mountain_stream' ||
        zone.id === 'river_bend' ||
        zone.id === 'mangrove_swamp')
    ) {
      ctx.save();
      for (let i = 0; i < 5; i++) {
        const mx = ((this.time * (13 + i * 4.5) + i * width * 0.28) % (width + 420)) - 210;
        const my = height * (0.34 + i * 0.085);
        const rx = 210 + i * 38;
        const ry = 32 + i * 8;
        const mist = ctx.createRadialGradient(mx, my, 10, mx, my, rx);
        mist.addColorStop(0, `rgba(235, 248, 255, ${(0.22 * mistAlpha).toFixed(3)})`);
        mist.addColorStop(0.55, `rgba(220, 240, 252, ${(0.1 * mistAlpha).toFixed(3)})`);
        mist.addColorStop(1, 'rgba(235, 246, 255, 0)');
        ctx.fillStyle = mist;
        ctx.beginPath();
        ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (zone.id === 'frozen_lake' || atmosphere.season === 'winter') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      const count = zone.id === 'frozen_lake' ? 72 : 48;
      for (let i = 0; i < count; i++) {
        const sp = 0.5 + (i % 5) * 0.22;
        const fx = (((i * 97.3) % 1000) / 1000) * width + Math.sin(this.time * 0.6 + i) * 18;
        const fy = ((this.time * 28 * sp + i * 53) % (height + 20)) - 10;
        ctx.globalAlpha = 0.35 + (i % 4) * 0.15;
        ctx.beginPath();
        ctx.arc(((fx % width) + width) % width, fy, 1 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (atmosphere.season === 'spring') {
      // Fluttering pink sakura blossom petals drifting across the spring breeze!
      ctx.save();
      for (let i = 0; i < 28; i++) {
        const sp = 0.65 + (i % 4) * 0.2;
        const px = ((this.time * 32 * sp + i * 113.7) % (width + 80)) - 40;
        const py = ((this.time * 22 * sp + i * 67.3) % (height + 40)) - 20;
        const rot = this.time * 1.8 + i * 1.1;
        ctx.save();
        ctx.translate(px + Math.sin(this.time * 1.4 + i) * 16, py);
        ctx.rotate(rot);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 238, 0.82)' : 'rgba(251, 182, 206, 0.78)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.8, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (atmosphere.season === 'autumn') {
      // Spiralling golden & crimson maple leaves in the autumn breeze!
      ctx.save();
      const leafCols = ['rgba(245, 158, 11, 0.82)', 'rgba(234, 88, 12, 0.8)', 'rgba(220, 38, 38, 0.76)', 'rgba(250, 204, 21, 0.78)'];
      for (let i = 0; i < 26; i++) {
        const sp = 0.7 + (i % 4) * 0.22;
        const lx = ((this.time * 38 * sp + i * 129.1) % (width + 90)) - 45;
        const ly = ((this.time * 26 * sp + i * 71.9) % (height + 40)) - 20;
        ctx.save();
        ctx.translate(lx + Math.sin(this.time * 1.9 + i) * 20, ly);
        ctx.rotate(this.time * 2.1 + i);
        ctx.fillStyle = leafCols[i % leafCols.length];
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(4.2, 0);
        ctx.lineTo(0, 5.5);
        ctx.lineTo(-4.2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (atmosphere.season === 'summer' && atmosphere.daylight > 0.55) {
      // Shimmering warm golden summer sunmotes drifting lightly in the air
      ctx.save();
      for (let i = 0; i < 22; i++) {
        const sx = (((i * 157.3) % 1000) / 1000) * width + Math.sin(this.time * 0.7 + i) * 22;
        const sy = (((i * 89.7) % 1000) / 1000) * height * 0.65 + Math.cos(this.time * 0.9 + i) * 14;
        const pulse = 0.28 + 0.35 * Math.sin(this.time * 2.4 + i * 1.5);
        ctx.fillStyle = `rgba(255, 244, 178, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8 + (i % 2) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Rare Cosmic Event overlays: Blood Moon crimson atmospheric veil or Aurora Surge luminous shimmer!
    if (atmosphere.cosmicEvent === 'blood_moon') {
      ctx.save();
      const bm = ctx.createRadialGradient(width * 0.5, height * 0.25, width * 0.1, width * 0.5, height * 0.45, width * 0.75);
      bm.addColorStop(0, 'rgba(244, 63, 94, 0.12)');
      bm.addColorStop(1, 'rgba(88, 12, 28, 0.24)');
      ctx.fillStyle = bm;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else if (atmosphere.cosmicEvent === 'aurora_surge') {
      ctx.save();
      const au = ctx.createLinearGradient(0, 0, width, height * 0.45);
      au.addColorStop(0, 'rgba(16, 185, 129, 0.12)');
      au.addColorStop(0.5, 'rgba(56, 189, 248, 0.1)');
      au.addColorStop(1, 'rgba(168, 85, 247, 0.12)');
      ctx.fillStyle = au;
      ctx.fillRect(0, 0, width, height * 0.55);
      ctx.restore();
    }

    if (atmosphere.rainIntensity > 0.04) {
      const isStorm = atmosphere.weatherId === 'storm' || atmosphere.rainIntensity >= 0.92;
      ctx.save();
      if (isStorm) {
        // Brooding atmospheric storm darkening vignette!
        const sv = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.25, width * 0.5, height * 0.5, width * 0.78);
        sv.addColorStop(0, 'rgba(12, 22, 36, 0.04)');
        sv.addColorStop(1, 'rgba(8, 15, 28, 0.34)');
        ctx.fillStyle = sv;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.strokeStyle = `rgba(208, 232, 252, ${(atmosphere.rainIntensity * (isStorm ? 0.52 : 0.4)).toFixed(3)})`;
      ctx.lineWidth = isStorm ? 1.35 : 1.05;
      ctx.beginPath();
      const count = Math.round(this.rainDrops.length * atmosphere.rainIntensity);
      for (let i = 0; i < count; i++) {
        const d = this.rainDrops[i];
        const x = d.x * width;
        const y = d.y * height;
        const slant = isStorm ? 0.28 : 0.18;
        ctx.moveTo(x, y);
        ctx.lineTo(x - d.len * slant, y + d.len * (isStorm ? 1.25 : 1.0));
      }
      ctx.stroke();

      // Sparkling surface raindrop impact splash rings dancing on the lake water!
      const splashCount = Math.round(10 + atmosphere.rainIntensity * 18);
      ctx.lineWidth = 1.0;
      for (let i = 0; i < splashCount; i++) {
        const life = (this.time * 2.1 + i * 0.37) % 1;
        const rx = (((i * 193.7 + Math.floor(this.time * 2.1 + i * 0.37) * 71.3) % 1000) / 1000) * width;
        const ry = height * (0.40 + (((i * 97.1 + Math.floor(this.time * 2.1 + i * 0.37) * 43.9) % 1000) / 1000) * 0.46);
        const rad = 3 + life * (isStorm ? 13 : 9);
        ctx.strokeStyle = `rgba(220, 242, 255, ${((1 - life) * atmosphere.rainIntensity * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rad, rad * 0.38, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Distant jagged lightning bolt + atmospheric sky flash during heavy rain!
      if (this.lightningFlash > 0.02) {
        ctx.save();
        ctx.fillStyle = `rgba(225, 242, 255, ${(this.lightningFlash * 0.32).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);

        if (this.lightningFlash > 0.25) {
          const bx = (this.lightningX || 0.5) * width;
          const horizonY = height * 0.37;
          ctx.strokeStyle = `rgba(245, 252, 255, ${Math.min(1, this.lightningFlash * 1.15).toFixed(3)})`;
          ctx.shadowColor = 'rgba(155, 220, 255, 0.95)';
          ctx.shadowBlur = 16;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx - 16, horizonY * 0.28);
          ctx.lineTo(bx + 12, horizonY * 0.52);
          ctx.lineTo(bx - 10, horizonY * 0.78);
          ctx.lineTo(bx + 6, horizonY * 0.98);
          ctx.stroke();

          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(bx + 12, horizonY * 0.52);
          ctx.lineTo(bx + 34, horizonY * 0.72);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    if (
      (zone.id === 'calm_lake' || zone.id === 'river_bend' || zone.id === 'stocked_pond' || zone.id === 'mangrove_swamp') &&
      atmosphere.daylight < 0.45 &&
      atmosphere.rainIntensity < 0.35
    ) {
      const alphaScale = (0.45 - atmosphere.daylight) / 0.38;
      ctx.save();
      for (const f of this.fireflies) {
        const glow = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.time * 2.4 + f.phase), 2);
        const fx = (f.x + Math.sin(this.time * 0.5 * f.drift + f.phase) * 0.03) * width;
        const fy = (f.y + Math.cos(this.time * 0.7 * f.drift + f.phase) * 0.025) * height;
        const grad = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 9);
        grad.addColorStop(0, `rgba(235, 255, 140, ${(glow * alphaScale * 0.9).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(180, 240, 80, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fx, fy, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
