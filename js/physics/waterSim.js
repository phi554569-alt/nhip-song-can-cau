/**
 * 2D Double-Buffered Water Surface Simulation with Optical Refraction & Caustics.
 * - Uses two Float32Array height buffers (`current` & `previous`) updated via the discrete
 *   2D wave equation with exact damping factor 0.985.
 * - Runs at half resolution (capped cleanly for silky 60 FPS across displays) and upscales
 *   onto the main canvas via `ctx.drawImage`.
 * - Renders the zone lakebed, animated sunlight/moonlight caustics, and undulating underwater
 *   fish shadows into an offscreen underwater buffer, then refracts them per-pixel using
 *   the water surface slope `(dx, dy)` + adds specular highlights and Fresnel tint.
 */

import { WATER_CONFIG } from '../config/constants.js?v=21';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class WaterSimulation {
  constructor() {
    this.width = 240;
    this.height = 140;
    this.damping = WATER_CONFIG.DAMPING; // 0.985

    this.current = new Float32Array(this.width * this.height);
    this.previous = new Float32Array(this.width * this.height);

    // Offscreen canvases at simulation resolution
    this.bedCanvas = document.createElement('canvas');
    this.bedCtx = this.bedCanvas.getContext('2d', { willReadFrequently: false });

    this.underwaterCanvas = document.createElement('canvas');
    this.underwaterCtx = this.underwaterCanvas.getContext('2d', { willReadFrequently: true });

    this.outputCanvas = document.createElement('canvas');
    this.outputCtx = this.outputCanvas.getContext('2d');
    this.outputImageData = null;

    this.activeZoneId = null;
    this.activeZone = null;
    this.accumulator = 0;
    this.simTime = 0;
    this.ambientDropTimer = 0;

    this.resize(480, 280);
  }

  resize(waterPixelWidth, waterPixelHeight) {
    const halfW = Math.round(waterPixelWidth * 0.5);
    const simW = clamp(halfW, WATER_CONFIG.MIN_SIM_WIDTH, WATER_CONFIG.MAX_SIM_WIDTH);
    const aspect = Math.max(0.25, waterPixelHeight / Math.max(1, waterPixelWidth));
    const simH = clamp(Math.round(simW * aspect), 90, 200);

    if (simW === this.width && simH === this.height && this.outputImageData) {
      return;
    }

    this.width = simW;
    this.height = simH;
    this.current = new Float32Array(simW * simH);
    this.previous = new Float32Array(simW * simH);

    this.bedCanvas.width = simW;
    this.bedCanvas.height = simH;
    this.underwaterCanvas.width = simW;
    this.underwaterCanvas.height = simH;
    this.outputCanvas.width = simW;
    this.outputCanvas.height = simH;
    this.outputImageData = this.outputCtx.createImageData(simW, simH);

    if (this.activeZone) {
      this._buildStaticLakebed(this.activeZone);
    }
  }

  setZone(zone) {
    this.activeZone = zone;
    this.activeZoneId = zone.id;
    this.current.fill(0);
    this.previous.fill(0);
    this._buildStaticLakebed(zone);
  }

  /**
   * Generates a rich per-zone underwater lakebed/riverbed/seabed texture once per zone/resize.
   */
  _buildStaticLakebed(zone) {
    const ctx = this.bedCtx;
    const w = this.width;
    const h = this.height;
    const pal = zone.waterPalette;

    // Top of water region (y=0) is distant DEEP water; bottom (y=h) is near SHALLOW shore
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, `rgb(${pal.deep[0]}, ${pal.deep[1]}, ${pal.deep[2]})`);
    grad.addColorStop(0.42, `rgb(${pal.mid[0]}, ${pal.mid[1]}, ${pal.mid[2]})`);
    grad.addColorStop(0.84, `rgb(${pal.shallow[0]}, ${pal.shallow[1]}, ${pal.shallow[2]})`);
    grad.addColorStop(
      1.0,
      `rgb(${Math.round((pal.shallow[0] + pal.bedTint[0]) * 0.52)}, ${Math.round(
        (pal.shallow[1] + pal.bedTint[1]) * 0.52
      )}, ${Math.round((pal.shallow[2] + pal.bedTint[2]) * 0.52)})`
    );
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Seeded pseudo-random so lakebed stays deterministic per zone
    let seed = zone.id.split('').reduce((s, c) => s + c.charCodeAt(0) * 31, 1337);
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Subtle sand/mud contour bands
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const y = h * (0.32 + rand() * 0.68);
      const alpha = 0.04 + (y / h) * 0.07;
      ctx.fillStyle = `rgba(${pal.bedTint[0]}, ${pal.bedTint[1]}, ${pal.bedTint[2]}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(
        rand() * w,
        y,
        18 + rand() * 55,
        3 + rand() * 9,
        (rand() - 0.5) * 0.2,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Underwater pebbles & rocks (more visible in shallow/mid zones, minimal in deep ocean)
    const rockCount = zone.id === 'deep_ocean' ? 10 : zone.id === 'river_bend' ? 75 : 52;
    for (let i = 0; i < rockCount; i++) {
      const rx = rand() * w;
      const depthBias = zone.id === 'deep_ocean' ? 0.55 : 0.28;
      const ry = h * (depthBias + rand() * (1 - depthBias));
      const vis = clamp((ry / h - 0.15) * 0.9, 0.05, 0.65);
      const r = (1.2 + rand() * 3.8) * (0.65 + (ry / h) * 0.65);
      const shade = 0.68 + rand() * 0.5;
      ctx.fillStyle = `rgba(${Math.round(pal.bedTint[0] * shade)}, ${Math.round(
        pal.bedTint[1] * shade
      )}, ${Math.round(pal.bedTint[2] * shade)}, ${(vis * 0.42).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(rx, ry, r * 1.35, r * 0.8, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle deep reef shadows or submerged logs
    const patchCount = zone.id === 'deep_ocean' ? 8 : 6;
    for (let i = 0; i < patchCount; i++) {
      ctx.fillStyle = `rgba(${Math.max(0, pal.deep[0] - 8)}, ${Math.max(
        0,
        pal.deep[1] - 10
      )}, ${Math.max(0, pal.deep[2] - 10)}, 0.24)`;
      ctx.beginPath();
      ctx.ellipse(
        rand() * w,
        h * (0.15 + rand() * 0.55),
        16 + rand() * 34,
        6 + rand() * 14,
        (rand() - 0.5) * 0.5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Injects a smooth radial height impulse into the wave buffer at normalized water coords (0..1).
   */
  disturb(normX, normY, radius = 3.2, strength = 1.0) {
    const cx = Math.round(normX * (this.width - 1));
    const cy = Math.round(normY * (this.height - 1));
    const r = Math.max(1, Math.ceil(radius));
    const rSq = radius * radius;
    const w = this.width;
    const h = this.height;
    const prev = this.previous;

    const minY = Math.max(2, cy - r);
    const maxY = Math.min(h - 3, cy + r);
    const minX = Math.max(2, cx - r);
    const maxX = Math.min(w - 3, cx + r);

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * w;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dSq = dx * dx + dy * dy;
        if (dSq < rSq) {
          const falloff = Math.cos((Math.sqrt(dSq) / radius) * (Math.PI * 0.5));
          prev[row + x] = clamp(prev[row + x] + strength * falloff * falloff, -3.5, 3.5);
        }
      }
    }
  }

  /**
   * Samples current wave height at normalized coordinates for natural bobber physics.
   */
  sampleHeight(normX, normY) {
    const x = clamp(Math.round(normX * (this.width - 1)), 1, this.width - 2);
    const y = clamp(Math.round(normY * (this.height - 1)), 1, this.height - 2);
    return this.current[y * this.width + x];
  }

  /**
   * Steps the discrete 2D double-buffered wave simulation at a fixed 60 Hz cadence.
   */
  update(dt, atmosphere) {
    this.simTime += dt;
    this.accumulator = Math.min(this.accumulator + dt, 0.05);

    // Raindrops and ambient ocean chop automatically seed subtle surface ripples
    const rain = atmosphere?.rainIntensity || 0;
    const chop = this.activeZone?.waveChoppiness || 0.2;

    if (rain > 0.05) {
      const dropProb = rain * 16 * dt;
      let count = Math.floor(dropProb);
      if (Math.random() < dropProb - count) count += 1;
      for (let i = 0; i < count; i++) {
        this.disturb(0.03 + Math.random() * 0.94, 0.05 + Math.random() * 0.9, 1.8, 0.22 + Math.random() * 0.22);
      }
    }

    this.ambientDropTimer -= dt;
    if (this.ambientDropTimer <= 0) {
      this.ambientDropTimer = (1.3 - chop * 0.7) * (0.6 + Math.random() * 0.9);
      this.disturb(
        0.06 + Math.random() * 0.88,
        0.08 + Math.random() * 0.84,
        2.2 + chop * 1.4,
        (0.08 + chop * 0.14) * (Math.random() > 0.5 ? 1 : -1)
      );
    }

    const stepDt = 1 / 60;
    let steps = 0;
    while (this.accumulator >= stepDt && steps < 2) {
      this._stepWaveEquation();
      this.accumulator -= stepDt;
      steps++;
    }
  }

  _stepWaveEquation() {
    const w = this.width;
    const h = this.height;
    const prev = this.previous;
    const curr = this.current;
    const damp = this.damping; // 0.985

    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      const rowUp = row - w;
      const rowDown = row + w;
      for (let x = 1; x < w - 1; x++) {
        const i = row + x;
        let val = ((prev[i - 1] + prev[i + 1] + prev[rowUp + x] + prev[rowDown + x]) * 0.5 - curr[i]) * damp;
        // Soft edge sponge so waves absorb cleanly at borders instead of harsh reflection
        if (x < 4 || x > w - 5 || y < 4 || y > h - 5) {
          val *= 0.9;
        }
        curr[i] = val;
      }
    }

    // Double-buffer swap
    this.previous = curr;
    this.current = prev;
  }

  /**
   * Renders only the offscreen underwater scene (lakebed + flora + fish shadows + caustics)
   * without CPU-side pixel refraction — used when WebGL 3D GPU Water Shader handles refraction!
   */
  prepareUnderwaterCanvas(atmosphere, drawUnderwaterCallback) {
    const w = this.width;
    const h = this.height;
    const uCtx = this.underwaterCtx;
    uCtx.drawImage(this.bedCanvas, 0, 0);
    this._drawUnderwaterFlora(uCtx, w, h);
    if (drawUnderwaterCallback) {
      drawUnderwaterCallback(uCtx, w, h);
    }
    this._drawCaustics(uCtx, w, h, atmosphere);
  }

  /**
   * Composites lakebed + caustics + underwater fish shadows, refracts them through
   * the live wave height field, and draws the scaled result onto the main canvas.
   */
  render(mainCtx, waterX, waterY, waterW, waterH, atmosphere, drawUnderwaterCallback) {
    const w = this.width;
    const h = this.height;
    const uCtx = this.underwaterCtx;

    // 1-4. Build offscreen underwater buffer (lakebed + flora + shadows + caustics)
    this.prepareUnderwaterCanvas(atmosphere, drawUnderwaterCallback);

    // 5. Pixel-level optical refraction & specular crest shading using surface gradient
    const srcPixels = uCtx.getImageData(0, 0, w, h).data;
    const outData = this.outputImageData.data;
    const heightMap = this.current;

    const refractStrength = WATER_CONFIG.REFRACT_STRENGTH;
    const specStrength = WATER_CONFIG.SPECULAR_STRENGTH * (0.45 + (atmosphere?.daylight || 0.6) * 0.85);
    const daylight = atmosphere?.daylight ?? 0.9;
    const skyHor = atmosphere?.skyHorizonRgb || [165, 218, 240];
    const fresnelTint = this.activeZone?.waterPalette?.fresnelTint || [152, 218, 224];
    const chop = this.activeZone?.waveChoppiness || 0.2;
    const flowSign = (this.activeZone?.currentFlow || 0) >= 0 ? 1 : -1;
    const t = this.simTime;

    // Darkening factor at night/dusk while preserving moonlight sheen
    const ambientLightR = 0.24 + daylight * 0.78;
    const ambientLightG = 0.28 + daylight * 0.74;
    const ambientLightB = 0.4 + daylight * 0.62;

    // Subtle specular tint (warm sun vs cool silver moonlight)
    const isNight = daylight < 0.32;
    const specR = isNight ? 185 : 255;
    const specG = isNight ? 215 : 250;
    const specB = isNight ? 255 : 235;

    for (let y = 0; y < h; y++) {
      const yNorm = y / h;
      const row = y * w;
      const yUp = y > 0 ? (y - 1) * w : row;
      const yDown = y < h - 1 ? (y + 1) * w : row;

      // Stronger Fresnel sky reflection closer to horizon (y=0)
      const fresnelBase = Math.pow(1 - yNorm, 2.2) * 0.42;
      const reflR = skyHor[0] * 0.72 + fresnelTint[0] * 0.28;
      const reflG = skyHor[1] * 0.72 + fresnelTint[1] * 0.28;
      const reflB = skyHor[2] * 0.72 + fresnelTint[2] * 0.28;

      // Precompute ambient micro-wave phase per scanline
      const wavePhaseY = y * 0.17 - t * (1.2 + chop * 1.4);

      for (let x = 0; x < w; x++) {
        const idx = row + x;
        const xLeft = x > 0 ? idx - 1 : idx;
        const xRight = x < w - 1 ? idx + 1 : idx;

        // Height-field gradient (surface normal slope)
        const ambientDx = Math.cos(x * 0.14 * flowSign + wavePhaseY) * (0.018 + chop * 0.032);
        const ambientDy = Math.sin(x * 0.09 - wavePhaseY * 1.15) * (0.018 + chop * 0.034);

        const dx = heightMap[xRight] - heightMap[xLeft] + ambientDx;
        const dy = heightMap[yDown + x] - heightMap[yUp + x] + ambientDy;

        // Refracted sample coordinate into underwater scene
        const sx = clamp((x + dx * refractStrength) | 0, 0, w - 1);
        const sy = clamp((y + dy * refractStrength) | 0, 0, h - 1);
        const srcIdx = (sy * w + sx) << 2;

        // Apply atmospheric lighting
        let r = srcPixels[srcIdx] * ambientLightR;
        let g = srcPixels[srcIdx + 1] * ambientLightG;
        let b = srcPixels[srcIdx + 2] * ambientLightB;

        // Fresnel sky blend near horizon & tilted facets
        const tiltBoost = clamp(Math.abs(dx) * 0.35 + Math.abs(dy) * 0.45, 0, 0.28);
        const fresnel = clamp(fresnelBase + tiltBoost * 0.45, 0, 0.62);
        r = r + (reflR - r) * fresnel;
        g = g + (reflG - g) * fresnel;
        b = b + (reflB - b) * fresnel;

        // Specular highlight & trough shadow from surface slope
        const slopeDot = dx * 0.55 + dy * 0.85;
        if (slopeDot > 0) {
          const spec = slopeDot * specStrength;
          const glint = slopeDot > 0.24 ? (slopeDot - 0.24) * 140 : 0;
          r += (spec * (specR / 255)) + glint;
          g += (spec * (specG / 255)) + glint;
          b += (spec * (specB / 255)) + glint;
        } else {
          const shadow = slopeDot * specStrength * 0.52;
          r += shadow;
          g += shadow * 0.95;
          b += shadow * 0.85;
        }

        const outIdx = idx << 2;
        outData[outIdx] = clamp(r | 0, 0, 255);
        outData[outIdx + 1] = clamp(g | 0, 0, 255);
        outData[outIdx + 2] = clamp(b | 0, 0, 255);
        outData[outIdx + 3] = 255;
      }
    }

    this.outputCtx.putImageData(this.outputImageData, 0, 0);

    // 6. Draw upscaled refracted water surface onto the full-res canvas
    mainCtx.save();
    mainCtx.imageSmoothingEnabled = true;
    mainCtx.imageSmoothingQuality = 'high';
    mainCtx.drawImage(this.outputCanvas, waterX, waterY, waterW, waterH);
    mainCtx.restore();
  }

  _drawUnderwaterFlora(ctx, w, h) {
    if (!this.activeZone || this.activeZone.id === 'deep_ocean') return;
    const t = this.simTime;
    const tufts = this.activeZone.id === 'calm_lake' ? 9 : 6;
    ctx.save();
    ctx.strokeStyle =
      this.activeZone.id === 'coastal_pier'
        ? 'rgba(22, 68, 58, 0.42)'
        : 'rgba(28, 76, 52, 0.44)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';

    for (let i = 0; i < tufts; i++) {
      const bx = ((i + 0.5) / tufts) * w + Math.sin(i * 4.7) * 14;
      const by = h * (0.72 + ((i * 37) % 24) * 0.01);
      for (let b = -1; b <= 1; b++) {
        const sway = Math.sin(t * 1.4 + i * 1.7 + b) * 4.2;
        const len = 8 + ((i + b + 3) % 3) * 4.5;
        ctx.beginPath();
        ctx.moveTo(bx + b * 2.5, by);
        ctx.quadraticCurveTo(bx + b * 3 + sway * 0.6, by - len * 0.55, bx + b * 2 + sway, by - len);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawCaustics(ctx, w, h, atmosphere) {
    const strength = atmosphere?.causticStrength ?? 0.7;
    if (strength <= 0.06 || !this.activeZone) return;

    const cc = this.activeZone.waterPalette.causticColor;
    const t = this.simTime;
    const flow = (this.activeZone.currentFlow || 0) * 0.06;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Layered sinusoidal caustic ribbons brightest in shallow/mid water
    const bandCount = 8;
    for (let i = 0; i < bandCount; i++) {
      const yFrac = 0.2 + (i / bandCount) * 0.76;
      const yBase = yFrac * h;
      // Stronger near shallow sunlit bottom, subtler in deep water
      const alpha = strength * (0.055 + yFrac * 0.13);
      ctx.strokeStyle = `rgba(${cc[0]}, ${cc[1]}, ${cc[2]}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2 + yFrac * 1.7;
      ctx.beginPath();

      const phase = i * 1.35 + t * 0.9;
      for (let x = 0; x <= w; x += 8) {
        const nx = (x + t * flow * 6) * 0.055;
        const wave =
          Math.sin(nx + phase) * 5.2 +
          Math.cos(nx * 1.7 - t * 1.25 + i) * 3.1;
        const py = yBase + wave * (0.55 + yFrac * 0.6);
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }

    // Shimmering caustic light cells
    const cellCount = 16;
    for (let i = 0; i < cellCount; i++) {
      const cx = ((i * 47.3 + t * (4.5 + flow * 5)) % (w + 24)) - 12;
      const yFrac = 0.34 + ((i * 29) % 62) * 0.01;
      const cy = yFrac * h + Math.sin(t * 1.4 + i) * 4;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 2.3);
      const radX = (5 + (i % 4) * 3.2) * (0.65 + yFrac * 0.55);
      const radY = radX * 0.42;
      ctx.fillStyle = `rgba(${cc[0]}, ${cc[1]}, ${cc[2]}, ${(strength * pulse * (0.04 + yFrac * 0.09)).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radX, radY, Math.sin(t * 0.5 + i) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
