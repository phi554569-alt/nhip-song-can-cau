/**
 * Master 2D World Renderer combining:
 * - Dynamic sky, horizon, & foreground shore
 * - Double-buffered refracted water + caustics + undulating fish shadows
 * - Unrefracted floating leaves/lily pads/sea foam
 * - Diegetic UI inside the game world:
 *   * Casting aim reticle + depth indicator + curved charge arc
 *   * Floating bobber with water-height coupling
 *   * Instant high-contrast `!` BITE alert right at the bobber with shockwave & reaction ring
 *   * Color-shifting taut fishing line (white -> amber -> danger red + high-tension vibration)
 *   * Dynamically bending multi-tier fishing rod Bezier spline
 *   * Minimal diegetic fight ring (stamina/surge cues integrated at the struggle point)
 */

import { GAME_STATES, WATER_CONFIG, getDepthBand } from '../config/constants.js?v=21';
import { ROD_SKIN_BY_ID } from '../core/expansionSystems.js?v=21';
import { RIG_BY_ID } from '../core/progression.js?v=21';
import { drawFishArtwork, drawUnderwaterFishShadow } from './fishRenderer.js?v=21';
import { drawRemotePeers } from './peerRenderer.js?v=21';
import { drawDetailedFishingRod } from './rodRenderer.js?v=21';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Computes line color transitioning smoothly from crisp white -> warm amber -> danger red.
 */
function tensionToLineColor(tension) {
  const t = clamp(tension, 0, 1);
  if (t < 0.52) {
    const k = t / 0.52;
    const r = Math.round(lerp(242, 255, k));
    const g = Math.round(lerp(250, 206, k));
    const b = Math.round(lerp(255, 86, k));
    return `rgb(${r}, ${g}, ${b})`;
  }
  const k = (t - 0.52) / 0.48;
  const r = 255;
  const g = Math.round(lerp(206, 44, k));
  const b = Math.round(lerp(86, 56, k));
  return `rgb(${r}, ${g}, ${b})`;
}

export class WorldRenderer {
  constructor(environmentRenderer, anglerRenderer, webgl3d = null) {
    this.env = environmentRenderer;
    this.angler = anglerRenderer;
    this.webgl3d = webgl3d;
    this.angBlend = 0;
    this.orbitBlend = 0;
    this.orbitYaw = 0;
    this.sideFacing = 1;
    this.layout = {
      width: 1280,
      height: 720,
      waterX: 0,
      waterY: 260,
      waterW: 1280,
      waterH: 396,
      shoreY: 656,
    };
  }

  updateLayout(cssWidth, cssHeight) {
    const horizonRatio = lerp(WATER_CONFIG.HORIZON_RATIO, 0.325, this.angBlend);
    const shoreRatio = lerp(WATER_CONFIG.SHORE_RATIO, 0.94, this.angBlend);
    const horizonY = Math.round(cssHeight * horizonRatio);
    const shoreY = Math.round(cssHeight * shoreRatio);
    this.layout = {
      width: cssWidth,
      height: cssHeight,
      waterX: 0,
      waterY: horizonY,
      waterW: cssWidth,
      waterH: Math.max(120, shoreY - horizonY),
      shoreY,
    };
    return this.layout;
  }

  _applyWaterRatios(horizonRatio, shoreRatio) {
    const L = this.layout;
    const horizonY = Math.round(L.height * horizonRatio);
    const shoreY = Math.round(L.height * shoreRatio);
    L.waterY = horizonY;
    L.shoreY = shoreY;
    L.waterH = Math.max(120, shoreY - horizonY);
  }

  waterToScreen(wx, wy) {
    const L = this.layout;
    const s = this.angBlend || 0;
    if (s <= 0.001) {
      return {
        x: L.waterX + wx * L.waterW,
        y: L.waterY + wy * L.waterH,
      };
    }
    // Smooth 90-degree rotation matching WebGL WATER_FS: pier on LEFT (wy=1), deep far water on RIGHT (wy=0)!
    const uX = wx * (1 - s) + (0.98 - wy * 0.74) * s;
    const uY = wy * (1 - s) + wx * s;
    const xA = L.waterX + uX * L.waterW;
    const yA = L.waterY + uY * L.waterH;

    // When the player freely orbits the 90° 3D camera, lock all 2D water entities to exact 3D projection!
    const ob = this.orbitBlend || 0;
    if (ob > 0.001 && this.webgl3d?.isAvailable() && typeof this.webgl3d.projectWaterToScreen === 'function') {
      const p3 = this.webgl3d.projectWaterToScreen(wx, wy);
      if (p3) {
        return {
          x: lerp(xA, p3.sx * L.width, ob),
          y: lerp(yA, p3.sy * L.height, ob),
        };
      }
    }
    return { x: xA, y: yA };
  }

  screenToWater(sx, sy) {
    const L = this.layout;
    const uX = (sx - L.waterX) / Math.max(1, L.waterW);
    const uY = (sy - L.waterY) / Math.max(1, L.waterH);
    const s = this.angBlend || 0;
    if (s <= 0.001) {
      return {
        wx: clamp(uX, 0.02, 0.98),
        wy: clamp(uY, 0.04, 0.96),
        inWater: sy >= L.waterY - 24 && sy <= L.shoreY + 30,
      };
    }
    // Exact closed-form inverse of waterToScreen (determinant = (1-s)^2 + 0.74*s^2 >= 0.425 > 0 everywhere!)
    const a = 1 - s;
    const rx = uX - 0.98 * s;
    const det = a * a + 0.74 * s * s;
    const wxA = clamp((a * rx + 0.74 * s * uY) / det, 0.02, 0.98);
    const wyA = clamp((-s * rx + a * uY) / det, 0.04, 0.96);
    const inWaterA = sy >= L.waterY - 24 && sy <= L.shoreY + 30 && (s < 0.5 || sx >= L.width * 0.21);

    const ob = this.orbitBlend || 0;
    if (ob > 0.001 && this.webgl3d?.isAvailable() && typeof this.webgl3d.unprojectScreenToWater === 'function') {
      const w3 = this.webgl3d.unprojectScreenToWater(sx / Math.max(1, L.width), sy / Math.max(1, L.height));
      if (w3) {
        if (ob >= 0.995) {
          return { wx: w3.wx, wy: w3.wy, inWater: w3.inWater };
        }
        return {
          wx: clamp(lerp(wxA, w3.wx, ob), 0.02, 0.98),
          wy: clamp(lerp(wyA, w3.wy, ob), 0.04, 0.96),
          inWater: ob > 0.5 ? w3.inWater : inWaterA,
        };
      }
    }
    return { wx: wxA, wy: wyA, inWater: inWaterA };
  }

  /**
   * Computes fishing rod butt, bend control point, and tip coordinates (3rd-person & 90° side view).
   * Mouse pointer directly swings (angleOffset) and lifts/lowers (pitchOffset) the rod!
   */
  _computeRodGeometry(physics, state, grip, angBlend = 0) {
    const L = this.layout;
    const buttX = grip.x;
    const buttY = grip.y;
    const rodLen3 = Math.min(L.height * 0.38, 270);

    const lean = physics.rod.angleOffset * 0.82;
    const pitch = physics.rod.pitchOffset || 0;
    const swing = physics.rod.castSwing;
    const bend = physics.rod.bend;
    const twitch = physics.rod.tipTwitch || 0;
    const hs = physics.hookset;
    const hsArc = hs?.active ? Math.sin(clamp(hs.elapsed / Math.max(0.05, hs.duration), 0, 1) * Math.PI) * (hs.power || 1) : 0;
    const fightThrob =
      state === GAME_STATES.REELING && physics.fight.active
        ? Math.sin(physics.fight.swimPhase || 0) * (physics.fight.headShake || 0)
        : 0;

    // Vibrate tip slightly when line tension approaches breaking threshold or fish strikes
    const jitter =
      physics.rod.vibration > 0.05
        ? Math.sin(performance.now() * 0.058) * physics.rod.vibration * 3.1
        : 0;

    // Classic 3rd-person rear geometry
    const baseTipX = buttX + Math.sin(lean) * rodLen3 * 0.92 + jitter;
    const baseTipY = buttY - rodLen3 * (0.94 + pitch * 0.28 - swing * 0.25 + hsArc * 0.22);

    let pullX = baseTipX;
    let pullY = baseTipY;
    const hasWaterTarget =
      (state === GAME_STATES.REELING ||
        state === GAME_STATES.BITE ||
        state === GAME_STATES.WAITING ||
        state === GAME_STATES.RETRIEVING) &&
      (physics.bobber.active || physics.fight.active);
    const target = hasWaterTarget
      ? physics.fight.active
        ? this.waterToScreen(physics.fight.wx, physics.fight.wy)
        : this.waterToScreen(physics.bobber.wx, physics.bobber.wy)
      : null;

    if (target) {
      const flexAmt = clamp(bend * 0.48, 0, 0.54);
      pullX = lerp(baseTipX, target.x, flexAmt * 0.52) + jitter + fightThrob * 4.5;
      pullY = lerp(baseTipY, target.y, flexAmt * 0.38) + bend * 46 + twitch * 18 + Math.abs(fightThrob) * 6;
    } else if (state === GAME_STATES.CHARGING) {
      pullX = baseTipX + 26 * physics.castPower;
      pullY = baseTipY + 34 * physics.castPower;
    }

    const ctrlX3 = lerp(buttX, pullX, 0.52) - bend * 14 * Math.sign(pullX - buttX || 1);
    const ctrlY3 = lerp(buttY, pullY, 0.56) - rodLen3 * (0.22 + bend * 0.14 + hsArc * 0.12);

    if (angBlend <= 0.001) {
      return { buttX, buttY, ctrlX: ctrlX3, ctrlY: ctrlY3, tipX: pullX, tipY: pullY };
    }

    // When orbited directly behind the pier (+36°..+144°), smoothly use forward-extending rear rod geometry!
    if (this.angler?.isRearOrbitPose?.()) {
      const kScale = lerp(1, 0.72, angBlend);
      return {
        buttX,
        buttY,
        ctrlX: buttX + (ctrlX3 - buttX) * kScale,
        ctrlY: buttY + (ctrlY3 - buttY) * kScale,
        tipX: buttX + (pullX - buttX) * kScale,
        tipY: buttY + (pullY - buttY) * kScale,
      };
    }

    // 90-degree side-profile rod geometry (Góc 2): sweeps dramatically out over the panoramic lake!
    // Automatically mirrors horizontal facing (+1 RIGHT / -1 LEFT) & adapts smoothly across full 360° camera orbit!
    const dir = this.sideFacing < 0 ? -1 : 1;
    const ob = this.orbitBlend || 0;
    const sideSpan = ob > 0.001 ? lerp(1, 0.34 + 0.66 * Math.abs(Math.cos(this.orbitYaw || 0)), ob) : 1;
    const rodLenS = Math.min(L.height * 0.38, 265) * 0.8;
    const biteYankY = state === GAME_STATES.BITE ? 22 + Math.sin((physics.bite?.timer || 0) * 26) * 9 : 0;
    let sideTipBaseX = buttX + dir * sideSpan * rodLenS * (0.86 + swing * 0.18 - hsArc * 0.44) + jitter;
    const sideTipBaseY = buttY - rodLenS * (0.52 + pitch * 0.34 - swing * 0.24 + hsArc * 0.54);
    if (ob > 0.01 && sideSpan < 0.88 && physics.aim) {
      const aimPt = this.waterToScreen(physics.aim.wx, physics.aim.wy);
      const aimSteer = clamp((aimPt.x - buttX) * 0.28, -rodLenS * 0.55, rodLenS * 0.55);
      sideTipBaseX += aimSteer * (1 - sideSpan);
    }
    let sideTipX = sideTipBaseX;
    let sideTipY = sideTipBaseY;

    if (target) {
      const flexAmt = clamp(bend * 0.56, 0, 0.64);
      sideTipX = lerp(sideTipBaseX, target.x, flexAmt * 0.36) + jitter + fightThrob * 6.5;
      sideTipY =
        lerp(sideTipBaseY, target.y, flexAmt * 0.58) +
        bend * 46 +
        twitch * (state === GAME_STATES.WAITING ? 22 : 34) +
        biteYankY +
        fightThrob * 9.5;
    } else if (state === GAME_STATES.CHARGING) {
      // Dramatic side-profile backswing cocking over the angler's back shoulder!
      sideTipX = buttX - dir * sideSpan * rodLenS * (0.14 + physics.castPower * 0.48);
      sideTipY = buttY - rodLenS * (0.86 - physics.castPower * 0.22);
    }

    const ctrlXS =
      lerp(buttX, sideTipX, 0.5) +
      dir * sideSpan * rodLenS * (state === GAME_STATES.CHARGING ? -0.1 : 0.08 + bend * 0.08 - hsArc * 0.14);
    const ctrlYS = lerp(buttY, sideTipY, 0.46) - rodLenS * (0.24 + bend * 0.26 + hsArc * 0.2);

    return {
      buttX,
      buttY,
      ctrlX: lerp(ctrlX3, ctrlXS, angBlend),
      ctrlY: lerp(ctrlY3, ctrlYS, angBlend),
      tipX: lerp(pullX, sideTipX, angBlend),
      tipY: lerp(pullY, sideTipY, angBlend),
    };
  }

  /**
   * Computes bold 1st-person fishing rod (Góc 1) extending forward over the water from bottom-right grip.
   * Features visceral nibble tip-twitch, sudden BITE downward slam, explosive HOOKSET upward whip & pulsing fight bend!
   */
  _computeFirstPersonRodGeometry(physics, state, grip) {
    const L = this.layout;
    const buttX = grip.x;
    const buttY = grip.y;
    const rodLen = Math.min(L.height * 0.56, 405);

    const lean = physics.rod.angleOffset * 0.95;
    const pitch = physics.rod.pitchOffset || 0;
    const swing = physics.rod.castSwing;
    const bend = physics.rod.bend;
    const twitch = physics.rod.tipTwitch || 0;
    const hs = physics.hookset;
    const hsArc = hs?.active ? Math.sin(clamp(hs.elapsed / Math.max(0.05, hs.duration), 0, 1) * Math.PI) * (hs.power || 1) : 0;
    const fightThrob =
      state === GAME_STATES.REELING && physics.fight.active
        ? Math.sin(physics.fight.swimPhase || 0) * (physics.fight.headShake || 0)
        : 0;
    const biteYankY = state === GAME_STATES.BITE ? 32 + Math.sin((physics.bite?.timer || 0) * 28) * 12 : 0;
    const jitter =
      physics.rod.vibration > 0.05
        ? Math.sin(performance.now() * 0.06) * physics.rod.vibration * 4.8
        : 0;

    // Aim rod forward-center out of bottom-right hand, whipping UP & BACK dramatically on Hookset!
    const baseTipX = L.width * 0.5 + lean * L.width * 0.34 + jitter + hsArc * rodLen * 0.14;
    const baseTipY = buttY - rodLen * (0.86 + pitch * 0.32 - swing * 0.24 + hsArc * 0.34);

    let pullX = baseTipX;
    let pullY = baseTipY;
    if (
      (state === GAME_STATES.REELING ||
        state === GAME_STATES.BITE ||
        state === GAME_STATES.WAITING ||
        state === GAME_STATES.RETRIEVING) &&
      (physics.bobber.active || physics.fight.active)
    ) {
      const target = physics.fight.active
        ? this.waterToScreen(physics.fight.wx, physics.fight.wy)
        : this.waterToScreen(physics.bobber.wx, physics.bobber.wy);
      const flexAmt = clamp(bend * 0.58, 0, 0.66);
      pullX = lerp(baseTipX, target.x, flexAmt * 0.58) + jitter + fightThrob * 9.5;
      pullY =
        lerp(baseTipY, target.y, flexAmt * 0.44) +
        bend * 72 +
        twitch * (state === GAME_STATES.WAITING ? 26 : 44) +
        biteYankY +
        fightThrob * 12.5;
    } else if (state === GAME_STATES.CHARGING) {
      pullX = baseTipX + 46 * physics.castPower;
      pullY = baseTipY + 56 * physics.castPower;
    }

    const ctrlX = lerp(buttX, pullX, 0.5) - bend * 22 * Math.sign(pullX - buttX || 1) + hsArc * 20;
    const ctrlY = lerp(buttY, pullY, 0.52) - rodLen * (0.2 + bend * 0.22 + hsArc * 0.18);

    return { buttX, buttY, ctrlX, ctrlY, tipX: pullX, tipY: pullY };
  }

  render(
    ctx,
    {
      state,
      zone,
      atmosphere,
      waterSim,
      physics,
      gearStats,
      pointerInWater,
      cameraMode = 'third',
      peers = null,
      mySpot = 1,
      rigMode = 'mid',
      headlampOn = true,
      worldEvent = null,
      activeRodSkin = 'default',
      v3Scene = null,
      raidBoss = null,
      squidLampOn = false,
    }
  ) {
    const L = this.layout;
    ctx.clearRect(0, 0, L.width, L.height);

    const drawUnderwater = (uCtx, simW, simH) => {
      // Groundbait nests (Ổ nhử): murky bait clouds drawn underwater so ripples refract them
      for (const n of physics.nests) {
        const fade = clamp(n.remaining / Math.max(1, n.duration * 0.3), 0, 1);
        const cx = n.wx * simW;
        const cy = n.wy * simH;
        const rx = n.radius * simW;
        uCtx.save();
        uCtx.translate(cx, cy);
        uCtx.scale(1, 0.35);
        const cloud = uCtx.createRadialGradient(0, 0, 0, 0, 0, rx);
        cloud.addColorStop(0, `rgba(230, 215, 170, ${(0.55 * fade).toFixed(3)})`);
        cloud.addColorStop(0.6, `rgba(210, 195, 150, ${(0.25 * fade).toFixed(3)})`);
        cloud.addColorStop(1, 'rgba(200, 190, 150, 0)');
        uCtx.fillStyle = cloud;
        uCtx.beginPath();
        uCtx.arc(0, 0, rx, 0, Math.PI * 2);
        uCtx.fill();
        uCtx.fillStyle = n.color;
        uCtx.globalAlpha = 0.55 * fade;
        for (let i = 0; i < 16; i++) {
          const a = i * 2.399 + n.phase * 0.15;
          const d = rx * (0.15 + ((i * 37) % 80) / 100);
          uCtx.beginPath();
          uCtx.arc(Math.cos(a) * d, Math.sin(a) * d, 2.4, 0, Math.PI * 2);
          uCtx.fill();
        }
        uCtx.restore();
      }

      // Draw ambient fish shadows inside underwater canvas so surface waves refract them!
      for (const s of physics.shadows) {
        const sx = s.wx * simW;
        const sy = s.wy * simH;
        const isBiolum = s.species?.colors?.pattern === 'biolum';
        drawUnderwaterFishShadow(
          uCtx,
          sx,
          sy,
          s.angle,
          s.sizeScale * (0.65 + s.wy * 0.45),
          s.swimPhase,
          s.silhouette,
          s.depthAlpha,
          s.isStalker,
          isBiolum
        );
      }

      // Draw actively hooked fish shadow struggling beneath the waves
      if (physics.fight.active && physics.fight.catchResult) {
        const f = physics.fight;
        const fish = f.catchResult.fish;
        const scale = fish.isJunk
          ? 0.6
          : clamp(0.62 + Math.log10(Math.max(12, f.catchResult.sizeCm)) * 0.68, 0.72, 2.45);
        drawUnderwaterFishShadow(
          uCtx,
          f.wx * simW,
          f.wy * simH,
          f.angle,
          scale * (0.72 + f.wy * 0.42),
          f.swimPhase,
          fish.silhouette,
          0.72,
          true,
          fish.colors?.pattern === 'biolum'
        );
      }
    };

    const use3d = Boolean(this.webgl3d && this.webgl3d.isAvailable());
    const camMetrics = use3d && typeof this.webgl3d.getCameraMetrics === 'function'
      ? this.webgl3d.getCameraMetrics()
      : null;
    if (camMetrics) {
      this.angBlend = camMetrics.angBlend || 0;
      this.orbitBlend = camMetrics.orbitBlend || 0;
      this.orbitYaw = camMetrics.orbitYaw || 0;
      this.sideFacing = camMetrics.sideFacing < 0 ? -1 : 1;
      this._applyWaterRatios(camMetrics.horizonRatio, camMetrics.shoreRatio);
    } else {
      const targetAng = cameraMode === 'angled' ? 1 : 0;
      this.angBlend += (targetAng - this.angBlend) * 0.16;
      this.orbitBlend = 0;
      this.orbitYaw = 0;
      this.sideFacing = 1;
      this._applyWaterRatios(
        lerp(WATER_CONFIG.HORIZON_RATIO, 0.325, this.angBlend),
        lerp(WATER_CONFIG.SHORE_RATIO, 0.94, this.angBlend)
      );
    }
    const angBlend = this.angBlend;

    if (use3d) {
      // Pure WebGL 3D Scenery + Planar Water Reflection + GPU Refracted Water + 3D Foreground Shore + 3D Actors (Boat/Angler/Pet/Camp/Traps)
      waterSim.prepareUnderwaterCanvas(atmosphere, drawUnderwater);
      this.webgl3d.render({ zone, atmosphere, waterSim, v3Scene });
      // Keep 2D water horizon synchronized on the exact same frame when pitching the 3D orbit camera!
      if (this.orbitBlend > 0.001) {
        this._applyWaterRatios(this.webgl3d.activeHorizonRatio, this.webgl3d.activeShoreRatio);
      }
      // Crisp unrefracted floating lily pads, leaves & sea foam on top of 3D water (skipping 3D buoy/ice)
      this.env.drawFloatingSurface(ctx, L.waterX, L.waterY, L.waterW, L.waterH, waterSim, atmosphere, true);
    } else {
      // Automatic 2D Canvas fallback when WebGL is unavailable
      const celestialX = this.env.drawSkyAndHorizon(ctx, L.width, L.waterY, zone, atmosphere);
      waterSim.render(ctx, L.waterX, L.waterY, L.waterW, L.waterH, atmosphere, drawUnderwater);
      this.env.drawWaterReflection(ctx, L.waterX, L.waterY, L.waterW, L.waterH, celestialX, atmosphere);
      this.env.drawFloatingSurface(ctx, L.waterX, L.waterY, L.waterW, L.waterH, waterSim, atmosphere, false);
    }

    // Project 3D wooden dock / shore anchor so angler stays glued to the 3D pier & 3D tent across 360° orbit!
    const project3D = use3d && typeof this.webgl3d.projectWorld === 'function'
      ? (x, y, z) => this.webgl3d.projectWorld(x, y, z)
      : null;
    if (angBlend > 0.002) {
      const aWorldX = camMetrics ? camMetrics.anglerWorldX : ((physics.anglerPos?.wx ?? 0.54) - 0.54) * 7.6;
      const aDepth = camMetrics ? camMetrics.anglerDepth : (physics.anglerPos?.depth ?? 0.35);
      const aWorldZ = 4.9 + (aDepth - 0.35) * 2.4;
      const deckY = use3d && typeof this.webgl3d.getZoneDeckY === 'function' ? this.webgl3d.getZoneDeckY(zone.id) : 0.94;
      const pTent = project3D ? project3D(0, deckY, 5.2) : null;
      const pAng = project3D ? project3D(aWorldX, deckY, aWorldZ) : null;
      const baseS = clamp(L.height / 720, 0.7, 1.3);
      const ob = this.orbitBlend;
      const angInFront = Boolean(pAng && pAng.cw > 1.2);
      const tentInFront = Boolean(pTent && pTent.cw > 1.2);
      const distScale = angInFront && ob > 0.001 ? clamp(22.78 / Math.max(7.5, pAng.cw), 0.42, 1.48) : 1;
      const skip2DTent = use3d && angBlend >= 0.48;
      this.angler.setViewState({
        angBlend,
        tentPos: tentInFront ? { x: pTent.sx * L.width, y: pTent.sy * L.height + 6 * baseS } : null,
        anglerPos: angInFront ? { x: pAng.sx * L.width, y: pAng.sy * L.height + 6 * baseS } : null,
        scaleMult: 0.68 * lerp(1, distScale, ob),
        sideFacing: this.sideFacing,
        orbitYaw: this.orbitYaw,
        orbitBlend: ob,
        skip2DTent,
        tentVisible: !skip2DTent && !(ob > 0.25 && !tentInFront),
        visible: !(ob > 0.25 && !angInFront),
      });
    } else {
      this.angler.setViewState(null);
    }

    // 4b. Glowing Golden World Event Hotspot right on the water surface!
    if (worldEvent && worldEvent.zoneId === zone.id && worldEvent.hotspot && Date.now() < worldEvent.endsAt) {
      this._drawEventHotspot(ctx, worldEvent);
    }

    // 4c. Night Squid Spotlight turquoise cone + glowing swimming squids!
    if (squidLampOn && atmosphere.daylight < 0.65) {
      this._drawNightSquidSpotlight(ctx, physics, atmosphere);
    }

    // 4d. Colossal Swirling Raid Boss Whirlpool Vortex & Shared HP Bar!
    if (raidBoss && !raidBoss.defeated && raidBoss.zoneId === zone.id && Date.now() < raidBoss.endsAt) {
      this._drawRaidBossVortex(ctx, raidBoss);
    }

    // 4e. Floating Crab Trap Ready Badges & Companion Pet Alert Emotes!
    if (Array.isArray(v3Scene?.traps) && v3Scene.traps.length > 0) {
      this._drawTrapBadges(ctx, v3Scene.traps, project3D);
    }
    if (physics.petCue?.timer > 0 && physics.petCue.text) {
      this._drawPetCueBubble(ctx, physics, v3Scene, project3D);
    }

    this._drawNestMarkers(ctx, physics);

    const isFirstPerson = cameraMode === 'first';
    const use3DAngler = Boolean(use3d && this.webgl3d.using3DAngler && !isFirstPerson);
    const hand3D = use3DAngler && typeof this.webgl3d.getAnglerHandScreen === 'function' ? this.webgl3d.getAnglerHandScreen() : null;
    const activeGrip = hand3D ? { x: hand3D.sx * L.width, y: hand3D.sy * L.height } : this.angler.getGrip();
    const trauma = physics.cameraKick?.trauma || 0;
    const applyKick = (isFirstPerson || angBlend > 0.35) && trauma > 0.015;
    if (applyKick) {
      const amp = trauma * trauma * (isFirstPerson ? 6.5 : 4.2);
      const ph = physics.cameraKick.phase || 0;
      ctx.save();
      ctx.translate(Math.sin(ph * 1.13) * amp, Math.cos(ph * 1.47) * amp * 0.85);
    }

    // Compute rod tip early so casting preview & fishing line connect seamlessly
    const rodGeom = isFirstPerson
      ? this._computeFirstPersonRodGeometry(
          physics,
          state,
          this.angler.getFirstPersonGrip(physics.rod.angleOffset, physics.rod.pitchOffset)
        )
      : this._computeRodGeometry(physics, state, activeGrip, angBlend);

    // Track crisp rod-tip motion-blur whip trail during explosive Hookset!
    if (physics.hookset?.active) {
      physics.hookset.tipTrail.push({ x: rodGeom.tipX, y: rodGeom.tipY });
      if (physics.hookset.tipTrail.length > 7) physics.hookset.tipTrail.shift();
    } else if (physics.hookset?.tipTrail?.length) {
      physics.hookset.tipTrail.length = 0;
    }

    // 5. Aiming reticle & diegetic charge arc in IDLE / CHARGING
    if (state === GAME_STATES.IDLE || state === GAME_STATES.CHARGING) {
      this._drawAimAndCharge(ctx, physics, state, rodGeom, zone, gearStats, pointerInWater, rigMode);
    }

    // 6. Expanding surface rings
    this._drawRings(ctx, physics);

    // 6b. Secondary Rod Stand ("Giá gác cần" — 2nd rod on shore + bobber + ringing bell!)
    if (physics.standRod?.active) {
      this._drawStandRod(ctx, physics, gearStats, atmosphere, isFirstPerson, angBlend, project3D);
    }

    // 7. Bobber (FLYING / WAITING / BITE / RETRIEVING) — enhanced with bait-tug tilt & bite plunge vortex!
    const bobberScreen = this._getBobberScreenPos(physics, state, rodGeom, isFirstPerson, angBlend);
    if (bobberScreen && state !== GAME_STATES.REELING) {
      this._drawBobber(ctx, bobberScreen, physics, state, gearStats.float, atmosphere, isFirstPerson, angBlend);
    }

    // 8. Diegetic Reeling world indicators (V-wake trail, slicing spray, visible flashing fish, hookset geyser, Breach, Rhythm)
    if (state === GAME_STATES.REELING && physics.fight.active) {
      this._drawFishRunEffects(ctx, physics, rodGeom, isFirstPerson, angBlend);
      this._drawFightDiegeticCues(ctx, physics);
      if (physics.fight.catchResult?.isBoss) {
        this._drawBossBanner(ctx, physics);
      }
      if (physics.fight.breach?.active) {
        this._drawBreachingFish(ctx, physics);
      }
      if (physics.fight.rhythm?.active) {
        this._drawRhythmPrompt(ctx, physics);
      }
      const scoopInfo = physics.getNetScoopInfo(gearStats);
      if (scoopInfo.inRange || scoopInfo.needWalkDir !== 0) {
        this._drawScoopPrompt(ctx, physics, scoopInfo, gearStats.net);
      }
      this._drawNetWarning(ctx, physics);
    }

    // 9. Splash water droplets
    this._drawParticles(ctx, physics);

    // 10. Foreground shore (2D fallback only — WebGL 3D renders full 3D perspective dock/bank/boat/ice!)
    if (!use3d && !isFirstPerson) {
      this.env.drawForegroundShore(ctx, L.width, L.height, L.shoreY, zone, atmosphere, angBlend);
    }

    // 10a. Other real online players fishing along the shoreline & water!
    if (peers && peers.size > 0) {
      drawRemotePeers(ctx, {
        peers,
        mySpot,
        layout: L,
        waterToScreen: (wx, wy) => this.waterToScreen(wx, wy),
        atmosphere,
        cameraMode,
        angBlend,
        orbitBlend: this.orbitBlend,
        sideFacing: this.sideFacing,
        projectWorld: project3D,
      });
    }

    // 10b. Simple Fishing Tent back interior + seated Angler character body (skipped when True 3D WebGL Angler is rendered!)
    if (!isFirstPerson && !use3DAngler) {
      this.angler.drawTentBack(ctx);
      this.angler.drawBody(ctx);
    }

    // 10c. Shoreline Campfire warm glow when grilling fish / crafting bait
    if (physics.campfireTimer > 0 && !isFirstPerson) {
      this._drawCampfireGlow(ctx, physics, angBlend, project3D);
    }

    // 11. Fishing line (nibble shiver, taut strike flash, hookset spray droplets & tension vibration!)
    if (
      state === GAME_STATES.FLYING ||
      state === GAME_STATES.WAITING ||
      state === GAME_STATES.BITE ||
      state === GAME_STATES.REELING ||
      state === GAME_STATES.RETRIEVING
    ) {
      this._drawFishingLine(ctx, rodGeom, bobberScreen, physics, state, isFirstPerson, angBlend);
    }

    // 12. Dynamically bending multi-layered fishing rod (+ hookset whip arc + reverse-spinning drag!)
    this._drawFishingRod(ctx, rodGeom, gearStats.rod, gearStats.reel, physics, state, isFirstPerson, activeRodSkin);

    // 12b. Arms & hands holding the rod + Front simple tent roof overhang & bubbles!
    if (isFirstPerson) {
      this.angler.drawFirstPersonArms(ctx, rodGeom);
    } else if (use3DAngler) {
      this.angler.drawOverlays(ctx);
    } else {
      this.angler.drawArms(ctx, rodGeom);
      this.angler.drawTentFront(ctx);
      this.angler.drawOverlays(ctx);
    }

    // 12c. Active landing net sweeping into water (key F / scoop button)
    if (physics.netAction?.active) {
      this.angler.drawLandingNetAction(
        ctx,
        physics.netAction,
        gearStats.net,
        (wx, wy) => this.waterToScreen(wx, wy),
        cameraMode
      );
    }

    // 13. Prominent diegetic `!` alert on top of everything during BITE
    if (state === GAME_STATES.BITE && bobberScreen) {
      this._drawBiteExclamation(ctx, bobberScreen, physics);
    }

    // 13b. Floating diegetic callouts (rhythm perfect burst, fake-bite spook warning, hookset!)
    if (physics.callouts?.length) {
      this._drawCallouts(ctx, physics);
    }

    // 14. Atmospheric foreground rain, snow, morning mist, lightning & fireflies
    this.env.drawWeatherOverlay(ctx, L.width, L.height, zone, atmosphere);

    // 14b. Subtle 1st-person tent canopy overhang framing top edges when seated inside shelter
    if (isFirstPerson) {
      this.angler.drawFirstPersonTentCanopy(ctx);
    }

    // 15. Night Headlamp Beam in 1st-Person POV (strong at dusk/night, subtle beam glint in daytime when toggled ON)
    if (isFirstPerson && headlampOn) {
      this._drawNightHeadlamp(ctx, physics, atmosphere);
    }

    if (applyKick) {
      ctx.restore();
    }
  }

  _getBobberScreenPos(physics, state, rodGeom = null, isFirstPerson = false, angBlend = 0) {
    if (state === GAME_STATES.REELING && physics.fight.active) {
      return this.waterToScreen(physics.fight.wx, physics.fight.wy);
    }
    if (!physics.bobber.active) return null;
    const base = this.waterToScreen(physics.bobber.wx, physics.bobber.wy);
    let bx = base.x;
    let bySurf = base.y;
    // In distant angled view, smoothly launch the cast flight right out of the angled rod tip!
    if (state === GAME_STATES.FLYING && rodGeom && this.angBlend > 0.01) {
      const t = clamp(physics.flight.elapsed / Math.max(0.05, physics.flight.duration), 0, 1);
      const ease = 1 - Math.pow(1 - t, 1.4);
      const target = this.waterToScreen(physics.flight.targetWx, physics.flight.targetWy);
      const angX = lerp(rodGeom.tipX, target.x, ease);
      const angY = lerp(rodGeom.tipY, target.y, ease);
      bx = lerp(base.x, angX, this.angBlend);
      bySurf = lerp(base.y, angY, this.angBlend);
    }
    const viewBoost = isFirstPerson || angBlend > 0.35 ? 1.3 : 1.0;
    const zPx = physics.bobber.z * this.layout.waterH * 0.9;
    const idleBob =
      state === GAME_STATES.WAITING
        ? Math.sin(physics.bobber.bobPhase) * 2.4 + (physics.bobber.waveOffset || 0)
        : 0;
    const dip = (physics.bobber.dipOffset || 0) * (state === GAME_STATES.WAITING ? viewBoost : 1);
    const tremor = physics.bobber.tremor || 0;
    const tugShiftX =
      state === GAME_STATES.WAITING && tremor > 0.02
        ? (physics.bobber.tugDirX || 0) * tremor * 5.2 * viewBoost + Math.sin(performance.now() * 0.068) * tremor * 3.8
        : 0;
    // During BITE, fish visibly drags the plunging bobber sideways & underwater!
    let biteDragX = 0;
    let biteDragY = 0;
    if (state === GAME_STATES.BITE && physics.bite) {
      const pOff = physics.bite.plungeOffset || 0;
      biteDragX = (physics.bite.plungeDirX || 1) * pOff * 18 * viewBoost + Math.sin(physics.bite.timer * 34) * 3.6;
      biteDragY = (physics.bite.plungeDirY || 0) * pOff * 7 * viewBoost + Math.cos(physics.bite.timer * 30) * 2.4;
    }
    return {
      x: bx + tugShiftX + biteDragX,
      y: bySurf - zPx + idleBob + dip + biteDragY,
      surfaceY: bySurf + biteDragY,
      altitude: zPx,
    };
  }

  _drawAimAndCharge(ctx, physics, state, rodGeom, zone, gearStats, pointerInWater, rigMode = 'mid') {
    const targetWx = state === GAME_STATES.CHARGING ? physics.castTarget.wx : physics.aim.wx;
    const targetWy = state === GAME_STATES.CHARGING ? physics.castTarget.wy : physics.aim.wy;
    const pos = this.waterToScreen(targetWx, targetWy);
    const depthNorm = physics.getDepthAt(targetWy, rigMode);
    const band = getDepthBand(depthNorm);
    const rig = RIG_BY_ID[rigMode] || RIG_BY_ID.mid;
    const meters = Math.max(0.6, depthNorm * zone.maxDepthMeters).toFixed(1);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);

    ctx.save();

    // Subtle max cast range boundary when aiming/charging (rotates cleanly 90° in Side View!)
    if (state === GAME_STATES.CHARGING || pointerInWater) {
      const maxWy = clamp(0.92 - gearStats.rod.castRange * 0.84, 0.08, 0.75);
      const p0 = this.waterToScreen(0.06, maxWy);
      const p1 = this.waterToScreen(0.94, maxWy);
      ctx.strokeStyle = 'rgba(220, 245, 255, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Target ripple reticle on water
    const baseR = state === GAME_STATES.CHARGING ? 16 + physics.castPower * 10 : 14 + pulse * 3;
    ctx.strokeStyle = state === GAME_STATES.CHARGING ? 'rgba(255, 224, 128, 0.86)' : 'rgba(225, 248, 255, 0.52)';
    ctx.lineWidth = state === GAME_STATES.CHARGING ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, baseR, baseR * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = state === GAME_STATES.CHARGING ? 'rgba(255, 224, 128, 0.22)' : 'rgba(225, 248, 255, 0.12)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, baseR * 0.5, baseR * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();

    // Diegetic parabolic cast trajectory preview while CHARGING
    if (state === GAME_STATES.CHARGING) {
      ctx.strokeStyle = 'rgba(255, 232, 160, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      const midX = (rodGeom.tipX + pos.x) * 0.5;
      const midY = Math.min(rodGeom.tipY, pos.y) - 65 - physics.castPower * 80;
      ctx.beginPath();
      ctx.moveTo(rodGeom.tipX, rodGeom.tipY);
      ctx.quadraticCurveTo(midX, midY, pos.x, pos.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Sleek curved power meter right beside the target reticle
      const arcR = baseR + 12;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 28, 44, 0.55)';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y - 8, arcR, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      const pColor = physics.castPower > 0.84 ? '#ffd166' : '#5de6c8';
      ctx.strokeStyle = pColor;
      ctx.beginPath();
      ctx.arc(
        pos.x,
        pos.y - 8,
        arcR,
        Math.PI * 1.15,
        Math.PI * 1.15 + Math.PI * 0.7 * physics.castPower
      );
      ctx.stroke();
    }

    // Crisp minimal depth + rig tag under reticle
    if (pointerInWater || state === GAME_STATES.CHARGING) {
      const tagText = `${rig.short} · ${band.label} · ${meters}m`;
      ctx.font = '600 11.5px system-ui, "Segoe UI", sans-serif';
      const tw = ctx.measureText(tagText).width;
      const bx = pos.x - tw * 0.5 - 8;
      const by = pos.y + 13;
      ctx.fillStyle = 'rgba(8, 20, 34, 0.68)';
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + 16, 20, 10);
      ctx.fill();
      ctx.fillStyle = band.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, pos.x, by + 10.5);
    }

    ctx.restore();
  }

  _drawBobber(ctx, pos, physics, state, floatItem = null, atmosphere = null, isFirstPerson = false, angBlend = 0) {
    ctx.save();
    const flt = floatItem || { topColor: '#ef4444', bottomColor: '#f8fafc', glowColor: null, nibbleSense: false };
    const isEnhancedView = isFirstPerson || angBlend > 0.35;
    // Water surface shadow beneath bobber (especially visible during FLYING arc)
    if (state === GAME_STATES.FLYING) {
      const shadowScale = clamp(1 - pos.altitude / 220, 0.35, 1);
      ctx.fillStyle = 'rgba(0, 12, 24, 0.32)';
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.surfaceY, 7 * shadowScale, 3 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const r = clamp(5.5 + physics.bobber.wy * 3.2, 5.5, 9.2) * (isFirstPerson ? 1.14 : 1.0);
    const fakeTremor = state === GAME_STATES.WAITING ? (physics.bobber.tremor || 0) : 0;

    if (physics.bobber.submerged) {
      // Dramatic BITE plunge vortex: churning layered foam, glinting submerged float tip, bubbles & vertical splash crown!
      const t = performance.now() * 0.008;
      const flash = physics.bite?.impactFlash || 0;
      const sx = pos.x;
      const sy = pos.surfaceY;

      // Underwater glinting plunged float body dragged beneath surface
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.translate(sx + (physics.bite?.plungeDirX || 1) * 4, sy + 7);
      ctx.rotate(physics.bobber.tilt || 0.85);
      ctx.fillStyle = flt.topColor || '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Churning outer & inner whitewater vortex rings
      const swirl = 1 + Math.sin(t * 3.2) * 0.16;
      ctx.fillStyle = 'rgba(225, 250, 255, 0.62)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 2.4 * swirl, r * 1.05 * swirl, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 240, 185, 0.88)';
      ctx.lineWidth = isEnhancedView ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 3.1 * swirl, r * 1.32 * swirl, 0, t, t + Math.PI * 1.45);
      ctx.stroke();

      // Vertical splash crown plumes shooting upward out of the strike vortex!
      const plumeCount = isEnhancedView ? 6 : 4;
      ctx.strokeStyle = 'rgba(240, 252, 255, 0.86)';
      ctx.lineCap = 'round';
      for (let i = 0; i < plumeCount; i++) {
        const ang = -Math.PI * 0.88 + (i / (plumeCount - 1)) * Math.PI * 0.76;
        const hPlume = r * (2.2 + ((i * 7) % 3) * 0.75 + Math.sin(t * 4 + i) * 0.6);
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(ang) * r * 0.8, sy);
        ctx.quadraticCurveTo(sx + Math.cos(ang) * hPlume * 0.6, sy - hPlume * 0.72, sx + Math.cos(ang) * hPlume, sy - hPlume);
        ctx.stroke();
      }

      // Rising strike air bubbles + initial golden strike flash
      ctx.fillStyle = 'rgba(230, 252, 255, 0.82)';
      for (let i = 0; i < 5; i++) {
        const bx = sx + Math.sin(t * 2.4 + i * 1.9) * r * 1.7;
        const by = sy - ((t * 9 + i * 7) % (r * 2.4));
        ctx.beginPath();
        ctx.arc(bx, by, 1.5 + (i % 2) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      if (flash > 0.05) {
        const burstR = r * (3.2 + (1 - flash) * 4.5);
        const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, burstR);
        g.addColorStop(0, `rgba(255, 245, 190, ${(flash * 0.78).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255, 220, 120, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, burstR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // In 90° Side View (Góc 2) during WAITING: show translucent submerged leader, split-shot sinker & swaying bait below float!
    if (state === GAME_STATES.WAITING && angBlend > 0.35) {
      const swayX = (physics.bobber.tugDirX || 0) * fakeTremor * 14 + Math.sin(physics.bobber.bobPhase * 0.8) * 2.2;
      const leaderLen = r * 4.4;
      ctx.save();
      ctx.globalAlpha = clamp((angBlend - 0.3) * 0.82, 0, 0.58);
      ctx.strokeStyle = 'rgba(205, 244, 255, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y + r * 0.8);
      ctx.quadraticCurveTo(pos.x + swayX * 0.45, pos.y + leaderLen * 0.55, pos.x + swayX, pos.y + leaderLen);
      ctx.stroke();
      ctx.setLineDash([]);
      // Lead split-shot sinker & subtle bait morsel swaying under water
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(pos.x + swayX * 0.55, pos.y + leaderLen * 0.6, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fakeTremor > 0.15 ? '#fde047' : '#fca5a5';
      ctx.beginPath();
      ctx.ellipse(pos.x + swayX, pos.y + leaderLen, 3.6, 2.2, swayX * 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Luminous LED Night Float halo on the water surface!
    if (flt.glowColor) {
      const darkBoost = atmosphere ? clamp((0.9 - atmosphere.daylight) / 0.7, 0.38, 1.0) : 0.7;
      const haloR = r * (3.4 + darkBoost * 2.2);
      const glow = ctx.createRadialGradient(pos.x, pos.y - r * 0.7, 2, pos.x, pos.y, haloR);
      glow.addColorStop(0, flt.glowColor);
      glow.addColorStop(0.42, `${flt.glowColor}55`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.globalAlpha = 0.45 + darkBoost * 0.48;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y - r * 0.4, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle buoyancy ring on water around float (pulses sharply with directional ripple arcs during bait tug!)
    ctx.strokeStyle =
      fakeTremor > 0.08
        ? `rgba(255, 224, 148, ${(0.58 + fakeTremor * 0.38).toFixed(2)})`
        : 'rgba(230, 250, 255, 0.55)';
    ctx.lineWidth = fakeTremor > 0.08 ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + r * 0.35, r * (1.35 + fakeTremor * 0.65), r * (0.52 + fakeTremor * 0.25), 0, 0, Math.PI * 2);
    ctx.stroke();

    if (fakeTremor > 0.16 && isEnhancedView) {
      ctx.strokeStyle = `rgba(205, 246, 255, ${(fakeTremor * 0.68).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + r * 0.35, r * (2.2 + (1 - fakeTremor) * 1.4), r * (0.85 + (1 - fakeTremor) * 0.55), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotate bobber body + antenna cleanly by physical bait-tug tilt!
    const tiltRad = (physics.bobber.tilt || 0) * (isEnhancedView ? 1.25 : 0.9);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(tiltRad);

    // Lower bulb
    ctx.fillStyle = flt.bottomColor || '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI);
    ctx.closePath();
    ctx.fill();

    // Upper dome
    ctx.fillStyle = flt.topColor || '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Specular dot & antenna stem (glowing LED tip for luminous floats!)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.35, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = flt.glowColor || '#fff4c2';
    ctx.lineWidth = flt.glowColor ? 2.4 : 1.8;
    if (flt.glowColor) {
      ctx.shadowColor = flt.glowColor;
      ctx.shadowBlur = 10;
    }
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(0, -r * (flt.id === 'float_peacock' ? 2.6 : 2.1));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();

    // Sensitive Peacock / LED Float fake-bite warning tag so you never strike too early!
    if (flt.nibbleSense && fakeTremor > 0.18) {
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 4;
      ctx.fillText('~ rỉa giả', pos.x, pos.y - r * 2.8);
    }

    // Diegetic Bait Nibble Durability pip cue right under bobber when fish have started nibbling it!
    const nibTaken = physics.wait?.nibblesTaken || 0;
    const nibMax = physics.wait?.maxNibbles;
    if (state === GAME_STATES.WAITING && nibTaken > 0 && Number.isFinite(nibMax)) {
      const rem = Math.max(0, nibMax - nibTaken);
      const ratio = rem / Math.max(1, nibMax);
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ratio <= 0.34 ? '#fb7185' : ratio <= 0.6 ? '#fbbf24' : '#a7f3d0';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 4;
      ctx.fillText(`🪱 Mồi còn ${rem}/${nibMax}`, pos.x, pos.y + r * 2.5);
    }

    ctx.restore();
  }

  /**
   * High-impact diegetic `!` icon right at the submerged bobber during BITE.
   */
  _drawBiteExclamation(ctx, pos, physics) {
    const progress = clamp(physics.bite.timer / Math.max(0.1, physics.bite.windowDuration), 0, 1);
    const popScale = progress < 0.14 ? lerp(0.4, 1.22, progress / 0.14) : 1 + Math.sin(physics.bite.timer * 26) * 0.07;

    ctx.save();
    ctx.translate(pos.x, pos.surfaceY - 38);
    ctx.scale(popScale, popScale);

    // Expanding danger ring
    const haloR = 24 + (1 - progress) * 8;
    ctx.strokeStyle = 'rgba(255, 214, 92, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.stroke();

    // Countdown reaction arc around `!`
    ctx.strokeStyle = progress > 0.72 ? '#ff4d5a' : '#ffd166';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, haloR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * (1 - progress));
    ctx.stroke();

    // Glowing badge disc
    ctx.shadowColor = 'rgba(255, 196, 54, 0.9)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff3b47';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#fff5d6';
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Crisp `!` glyph
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1.5);

    ctx.restore();
  }

  /**
   * Diegetic fight visual indicators directly around the splashing fish (no bulky HUD bars!).
   */
  /** Floating ring + grain flecks marking each groundbait nest on the surface. */
  _drawNestMarkers(ctx, physics) {
    if (!physics.nests.length) return;
    const L = this.layout;
    ctx.save();
    for (const n of physics.nests) {
      const p = this.waterToScreen(n.wx, n.wy);
      const rx = n.radius * L.waterW;
      const ry = rx * 0.35;
      const fade = clamp(n.remaining / Math.max(1, n.duration * 0.3), 0, 1);
      ctx.strokeStyle = `rgba(255, 238, 180, ${(0.5 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -n.phase * 8;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = n.color;
      ctx.globalAlpha = 0.7 * fade;
      for (let i = 0; i < 10; i++) {
        const a = i * 2.399 + n.phase * 0.3;
        const d = 0.2 + ((i * 53) % 70) / 100;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * rx * d, p.y + Math.sin(a) * ry * d, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /** Warns when the hooked fish is heavier than the landing net can lift. */
  _drawNetWarning(ctx, physics) {
    const f = physics.fight;
    if (!f.overNet || f.wy < 0.45) return;
    const pos = this.waterToScreen(f.wx, f.wy);
    ctx.save();
    ctx.font = '800 11.5px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb35c';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.fillText('🥅 Vợt quá nhỏ — cá nặng có thể tuột! (Bấm F lúc cá lắng)', pos.x, pos.y + 46);
    ctx.restore();
  }

  /** Pulsing diegetic prompt right on the fish when ready to actively scoop with key F! */
  _drawScoopPrompt(ctx, physics, scoopInfo, netItem) {
    const f = physics.fight;
    if (physics.netAction?.active) return;
    const pos = this.waterToScreen(f.wx, f.wy);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.014);

    ctx.save();
    if (scoopInfo.inRange) {
      const r = 34 + pulse * 8;
      ctx.strokeStyle = `rgba(66, 240, 198, ${(0.68 + pulse * 0.3).toFixed(2)})`;
      ctx.lineWidth = 2.8;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, r, r * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const label = (netItem?.netSize || 0) > 0 ? '🥅 XÚC VỢT! [F]' : '✋ NHẤC CÁ! [F]';
      ctx.font = '900 12.5px system-ui, "Segoe UI", sans-serif';
      const tw = ctx.measureText(label).width;
      const by = pos.y - 54 - pulse * 3;
      ctx.fillStyle = 'rgba(8, 36, 40, 0.9)';
      ctx.strokeStyle = '#42f0c6';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(pos.x - tw * 0.5 - 10, by - 12, tw + 20, 24, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d4fff5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pos.x, by + 0.5);
    } else if (scoopInfo.needWalkDir !== 0) {
      const arrow = scoopInfo.needWalkDir < 0 ? '← Đi trái' : 'Đi phải →';
      const label = `${arrow} để vào tầm vợt [F]`;
      ctx.font = '800 11.5px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe082';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 5;
      ctx.fillText(label, pos.x, pos.y - 44);
    }
    ctx.restore();
  }

  /**
   * High-impact Fish Run & Hookset Effects tailored for Góc 1 (1st-Person) & Góc 2 (90° Side View):
   * - Foaming V-wake ribbon & diverging water chevrons behind the running fish
   * - Line-slicing rooster-tail spray fan opposite the fish's dash vector
   * - Semi-submerged flashing realistic fish artwork rolling & thrashing at the surface!
   * - Towering Hookset ("Giật phao") vertical water geyser & starburst impact!
   */
  _drawFishRunEffects(ctx, physics, rodGeom, isFirstPerson = false, angBlend = 0) {
    const f = physics.fight;
    if (!f?.active || !f.catchResult?.fish) return;
    const pos = this.waterToScreen(f.wx, f.wy);
    const speed = Math.hypot(f.vx || 0, f.vy || 0);
    const viewBoost = isFirstPerson || angBlend > 0.35 ? 1.28 : 0.92;
    const trail = f.wakeTrail || [];

    ctx.save();

    // 1) Foaming V-wake trail behind running fish
    if (trail.length >= 2) {
      const screenPts = trail.map((pt) => ({ ...this.waterToScreen(pt.wx, pt.wy), ...pt }));
      for (let i = 1; i < screenPts.length; i++) {
        const prev = screenPts[i - 1];
        const cur = screenPts[i];
        const life = clamp(1 - cur.age / Math.max(0.1, cur.maxAge), 0, 1);
        const wWake = (4 + (1 - life) * 18) * viewBoost * (cur.surging ? 1.35 : 1.0);
        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const segLen = Math.hypot(dx, dy) || 1;
        const nx = -dy / segLen;
        const ny = dx / segLen;

        // Soft foam core ribbon
        ctx.strokeStyle = cur.surging
          ? `rgba(255, 214, 185, ${(life * 0.42).toFixed(3)})`
          : `rgba(220, 248, 255, ${(life * 0.38).toFixed(3)})`;
        ctx.lineWidth = wWake;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(cur.x, cur.y);
        ctx.stroke();

        // Crisp diverging V-wake chevron edges!
        ctx.strokeStyle = `rgba(245, 253, 255, ${(life * 0.56).toFixed(3)})`;
        ctx.lineWidth = 1.6 * life;
        ctx.beginPath();
        ctx.moveTo(prev.x + nx * wWake * 0.42, prev.y + ny * wWake * 0.28);
        ctx.lineTo(cur.x + nx * wWake * 0.62, cur.y + ny * wWake * 0.36);
        ctx.moveTo(prev.x - nx * wWake * 0.42, prev.y - ny * wWake * 0.28);
        ctx.lineTo(cur.x - nx * wWake * 0.62, cur.y - ny * wWake * 0.36);
        ctx.stroke();
      }
    }

    // 2) Visible semi-submerged realistic flashing fish thrashing & rolling right at the surface!
    const fish = f.catchResult.fish;
    const showSurfaceFlash = !f.breach?.active && !fish.isJunk && (f.isSurging || speed > 0.042 || f.wy > 0.34);
    if (showSurfaceFlash) {
      const nextPos = this.waterToScreen(f.wx + (f.vx || 0.04) * 0.25, f.wy + (f.vy || 0) * 0.25);
      const sDx = nextPos.x - pos.x;
      const sDy = nextPos.y - pos.y;
      const faceDir = Math.abs(sDx) > 0.4 ? Math.sign(sDx) : (f.vx >= 0 ? 1 : -1);
      const runTilt = clamp(Math.atan2(sDy, Math.abs(sDx) + 6), -0.45, 0.45);
      const cmNorm = clamp((Math.max(12, f.catchResult.sizeCm) - 12) / 360, 0, 1);
      const fishSize = (15 + Math.pow(cmNorm, 0.56) * 34) * (0.72 + f.wy * 0.38) * (isFirstPerson ? 1.12 : 1.0);
      const rollFlash = 0.52 + 0.32 * Math.abs(Math.sin((f.swimPhase || 0) * 0.45));

      ctx.save();
      ctx.translate(pos.x, pos.y + 3);
      // Clip to upper waterline window so lower belly stays naturally submerged beneath shimmering foam!
      ctx.beginPath();
      ctx.rect(-fishSize * 2.2, -fishSize * 1.45, fishSize * 4.4, fishSize * 1.62);
      ctx.clip();

      ctx.globalAlpha = clamp((f.isSurging ? 0.86 : 0.66) * rollFlash, 0.38, 0.9);
      ctx.scale(faceDir, 1);
      ctx.rotate(runTilt * faceDir + Math.sin(f.swimPhase * 0.5) * 0.14);
      drawFishArtwork(ctx, fish, fishSize * 0.68, f.swimPhase || 0);
      ctx.restore();

      // Churning tail-slap whitewater spray right behind the flashing fish
      const tailX = pos.x - faceDir * fishSize * 0.9;
      ctx.fillStyle = 'rgba(235, 252, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(tailX, pos.y + 2, fishSize * 0.48, fishSize * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) Line-slicing rooster-tail water spray fan where taut line cuts the surface!
    if (speed > 0.05 || f.isSurging) {
      const nextP = this.waterToScreen(f.wx + (f.vx || 0.02) * 0.3, f.wy + (f.vy || 0) * 0.3);
      const runX = nextP.x - pos.x;
      const runY = nextP.y - pos.y;
      const rLen = Math.hypot(runX, runY) || 1;
      const backX = -runX / rLen;
      const backY = -runY / rLen;
      const fanCount = f.isSurging ? 6 : 4;
      const fanScale = (f.isSurging ? 26 : 15) * viewBoost;
      ctx.strokeStyle = f.isSurging ? 'rgba(255, 232, 200, 0.85)' : 'rgba(228, 250, 255, 0.72)';
      ctx.lineCap = 'round';
      for (let i = 0; i < fanCount; i++) {
        const spread = ((i / Math.max(1, fanCount - 1)) - 0.5) * 0.9;
        const lenF = fanScale * (0.65 + ((i * 5) % 3) * 0.22);
        const sx = pos.x + backX * lenF + spread * 14;
        const sy = pos.y - lenF * (0.55 + Math.abs(spread) * 0.35) + backY * lenF * 0.22;
        ctx.lineWidth = f.isSurging ? 2.1 : 1.4;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.quadraticCurveTo((pos.x + sx) * 0.5, sy - 4, sx, sy);
        ctx.stroke();
      }
    }

    // 4) Explosive Hookset ("Giật phao") towering V-shaped water geyser & golden strike crown!
    const hs = physics.hookset;
    if (hs?.active && !hs.isSpook) {
      const p = clamp(hs.elapsed / Math.max(0.05, hs.duration), 0, 1);
      const hp = this.waterToScreen(hs.wx, hs.wy);
      const rise = Math.sin(p * Math.PI);
      const fade = 1 - p;
      const geyserH = (42 + hs.power * 26) * rise * viewBoost;
      ctx.strokeStyle = `rgba(240, 253, 255, ${(fade * 0.92).toFixed(2)})`;
      ctx.lineCap = 'round';
      for (let i = -3; i <= 3; i++) {
        const spreadX = i * 9 * viewBoost * (0.5 + p * 0.8);
        const peakY = hp.y - geyserH * (1 - Math.abs(i) * 0.14);
        ctx.lineWidth = Math.max(1.2, (3.2 - Math.abs(i) * 0.45) * fade);
        ctx.beginPath();
        ctx.moveTo(hp.x + i * 2.5, hp.y + 2);
        ctx.quadraticCurveTo(hp.x + spreadX * 0.55, peakY - 6, hp.x + spreadX, peakY + p * 12);
        ctx.stroke();
      }
      // Golden impact starburst ring right at hookset splash
      ctx.strokeStyle = `rgba(255, 224, 102, ${(fade * 0.88).toFixed(2)})`;
      ctx.lineWidth = 2.6 * fade;
      ctx.beginPath();
      ctx.ellipse(hp.x, hp.y, (18 + p * 46) * viewBoost, (8 + p * 18) * viewBoost, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawFightDiegeticCues(ctx, physics) {
    const f = physics.fight;
    const pos = this.waterToScreen(f.wx, f.wy);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.018);

    ctx.save();

    // Churning whitewater wake right on the hooked fish
    const wakeR = f.isSurging ? 24 + pulse * 10 : 15 + pulse * 4;
    ctx.strokeStyle = f.isSurging
      ? `rgba(255, 120, 96, ${(0.6 + pulse * 0.35).toFixed(3)})`
      : 'rgba(225, 248, 255, 0.55)';
    ctx.lineWidth = f.isSurging ? 3 : 1.8;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, wakeR, wakeR * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Compact diegetic dual-arc ring right around the fish:
    // Left half = fish remaining stamina (cyan), Right half = live line tension (white -> red)
    const ringR = 30;
    ctx.lineCap = 'round';

    // Subtle dark backing arcs
    ctx.strokeStyle = 'rgba(8, 20, 34, 0.48)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, ringR, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, ringR, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();

    // Stamina arc (left side, drains bottom -> top)
    if (f.stamina > 0.01) {
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3.5;
      const startA = Math.PI * 1.35 - Math.PI * 0.7 * f.stamina;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, startA, Math.PI * 1.35);
      ctx.stroke();
    }

    // Tension arc (right side, fills bottom -> top, glows red near snap!)
    const tNorm = clamp(f.tension, 0, 1);
    ctx.strokeStyle = tensionToLineColor(tNorm);
    ctx.lineWidth = tNorm > 0.8 ? 4.8 : 3.5;
    if (tNorm > 0.8) {
      ctx.shadowColor = 'rgba(255, 48, 64, 0.85)';
      ctx.shadowBlur = 10;
    }
    const endA = Math.PI * 0.35 - Math.PI * 0.7 * tNorm;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, ringR, endA, Math.PI * 0.35);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Diegetic fight callouts: surge release, mid-air breach bow, or slack-line spit-hook warning!
    if (f.breach?.active && f.isReeling) {
      ctx.font = '800 11.5px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7dd3fc';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 6;
      ctx.fillText('🌊 CÁ NHẢY — HẠ TAY!', pos.x, pos.y - ringR - 10);
      ctx.shadowBlur = 0;
    } else if (f.isSurging) {
      ctx.font = '800 11.5px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff6b6b';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 6;
      ctx.fillText('NHẢ DÂY!', pos.x, pos.y - ringR - 10);
      ctx.shadowBlur = 0;
    } else if ((f.slackTimer || 0) > 0.75) {
      ctx.font = '800 11.5px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 6;
      ctx.fillText('⚠️ DÂY CHÙNG! KÉO NGAY', pos.x, pos.y - ringR - 10);
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  /**
   * Renders a full-color breaching fish leaping out of the water in a parabolic arc!
   */
  _drawBreachingFish(ctx, physics) {
    const f = physics.fight;
    const b = f.breach;
    if (!b?.active || !f.catchResult?.fish) return;
    const t = clamp(b.elapsed / Math.max(0.1, b.duration), 0, 1);
    const arc = Math.sin(t * Math.PI);
    const base = this.waterToScreen(f.wx, f.wy);
    const liftPx = arc * b.height * this.layout.waterH * 1.15;
    const swayX = (t - 0.5) * 44 * b.dir;
    const fish = f.catchResult.fish;
    const cmNorm = clamp((Math.max(10, f.catchResult.sizeCm) - 10) / 380, 0, 1);
    const size = (20 + Math.pow(cmNorm, 0.58) * 52) * (0.72 + f.wy * 0.35);

    ctx.save();
    // Water surface shadow beneath leaping fish
    ctx.fillStyle = `rgba(0, 12, 24, ${(0.34 * (1 - arc * 0.55)).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(base.x + swayX, base.y + 4, size * 0.72 * (1 - arc * 0.25), size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Leaping full-color fish body arcing & twisting mid-air!
    ctx.translate(base.x + swayX, base.y - liftPx);
    ctx.scale(b.dir, 1);
    const tilt = lerp(-0.68, 0.72, t);
    ctx.rotate(tilt);
    ctx.shadowColor = 'rgba(200, 244, 255, 0.55)';
    ctx.shadowBlur = 10;
    drawFishArtwork(ctx, fish, size * 0.62, t * Math.PI * 6);
    ctx.restore();
  }

  /**
   * Volumetric night headlamp spotlight cone in 1st-person POV following the aim!
   */
  _drawNightHeadlamp(ctx, physics, atmosphere) {
    const L = this.layout;
    // Full dramatic volumetric spotlight at dusk/night; subtle warm beam glint in daytime so pressing K gives instant visual feedback
    const nightStrength = clamp((0.72 - atmosphere.daylight) / 0.52, 0.24, 1);
    const tgt = this.waterToScreen(physics.aim.wx, physics.aim.wy);
    const sx = L.width * 0.5;
    const sy = L.height * 0.02;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Volumetric cone beam
    const cone = ctx.createLinearGradient(sx, sy, tgt.x, tgt.y);
    cone.addColorStop(0, `rgba(255, 244, 205, ${(0.18 * nightStrength).toFixed(3)})`);
    cone.addColorStop(0.55, `rgba(255, 238, 185, ${(0.12 * nightStrength).toFixed(3)})`);
    cone.addColorStop(1, 'rgba(255, 235, 175, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(sx - 30, sy);
    ctx.lineTo(sx + 30, sy);
    ctx.lineTo(tgt.x + 165, tgt.y + 62);
    ctx.lineTo(tgt.x - 165, tgt.y + 62);
    ctx.closePath();
    ctx.fill();

    // Warm illuminated pool on the water surface where you aim!
    const pool = ctx.createRadialGradient(tgt.x, tgt.y, 12, tgt.x, tgt.y, 185);
    pool.addColorStop(0, `rgba(255, 246, 210, ${(0.3 * nightStrength).toFixed(3)})`);
    pool.addColorStop(0.5, `rgba(210, 235, 255, ${(0.12 * nightStrength).toFixed(3)})`);
    pool.addColorStop(1, 'rgba(200, 230, 255, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(tgt.x, tgt.y, 185, 102, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Diegetic Species-Specific Rhythm Input ("Nhịp kéo") ring + bar right on the fighting fish:
   * - Shrinking pulse ring closes inward onto the species target band;
   * - Compact rhythm bar below clearly displays the exact species-specific sweet spot!
   */
  _drawRhythmPrompt(ctx, physics) {
    const f = physics.fight;
    const r = f.rhythm;
    if (!r || !r.active) return;

    const pos = this.waterToScreen(f.wx, f.wy);
    const cx = clamp(pos.x, 76, this.layout.width - 76);
    const cy = clamp(pos.y, this.layout.waterY + 46, this.layout.shoreY - 52);

    const inPerfect = r.progress >= r.perfectStart && r.progress <= r.perfectEnd;
    const inZone = r.progress >= r.zoneStart && r.progress <= r.zoneEnd;

    // Map progress 0..1 to shrinking radius: 74px -> 22px
    const rOuter = 74;
    const rInner = 22;
    const progToR = (p) => lerp(rOuter, rInner, clamp(p, 0, 1));
    const curR = progToR(r.progress);
    const zOuterR = progToR(r.zoneStart);
    const zInnerR = progToR(r.zoneEnd);
    const zMidR = (zOuterR + zInnerR) * 0.5;
    const zThickness = Math.max(4, zOuterR - zInnerR);

    ctx.save();

    // 1) Target sweet-spot ring band around the fish
    ctx.strokeStyle = inPerfect
      ? 'rgba(255, 224, 92, 0.48)'
      : inZone
      ? 'rgba(66, 240, 198, 0.42)'
      : 'rgba(66, 224, 190, 0.24)';
    ctx.lineWidth = zThickness;
    ctx.beginPath();
    ctx.arc(cx, cy, zMidR, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp outer/inner target ring borders
    ctx.strokeStyle = inZone ? '#ffe066' : 'rgba(110, 242, 214, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, zMidR, 0, Math.PI * 2);
    ctx.stroke();

    // 2) Shrinking timing pulse ring!
    ctx.strokeStyle = inPerfect ? '#ffe066' : inZone ? '#42f0c6' : '#ffffff';
    ctx.lineWidth = inZone ? 3.8 : 2.6;
    if (inZone) {
      ctx.shadowColor = inPerfect ? 'rgba(255, 224, 92, 0.95)' : 'rgba(66, 240, 198, 0.85)';
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, curR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 3) Compact high-contrast Rhythm Timing Bar directly above the fish
    const barW = 108;
    const barH = 9;
    const bx = cx - barW * 0.5;
    const by = cy - rOuter - 22;

    // Backing pill
    ctx.fillStyle = 'rgba(7, 19, 31, 0.84)';
    ctx.strokeStyle = inZone ? '#ffe066' : 'rgba(164, 214, 240, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx - 6, by - 16, barW + 12, barH + 22, 10);
    ctx.fill();
    ctx.stroke();

    // Label
    ctx.font = '800 10px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inPerfect ? '#ffe066' : inZone ? '#5eead4' : '#e2f4ff';
    ctx.fillText(inZone ? '⚡ BẤM NGAY! [Space / Chuột phải]' : '🎯 NHỊP KÉO [Space / Chuột phải]', cx, by - 7);

    // Track
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, barH, 4.5);
    ctx.fill();

    // Species-specific GOOD band
    const zx = bx + r.zoneStart * barW;
    const zw = Math.max(6, (r.zoneEnd - r.zoneStart) * barW);
    ctx.fillStyle = 'rgba(56, 224, 186, 0.72)';
    ctx.beginPath();
    ctx.roundRect(zx, by, zw, barH, 3);
    ctx.fill();

    // Species-specific PERFECT bullseye center
    const px = bx + r.perfectStart * barW;
    const pw = Math.max(4, (r.perfectEnd - r.perfectStart) * barW);
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.roundRect(px, by, pw, barH, 2);
    ctx.fill();

    // Moving cursor needle
    const needleX = bx + clamp(r.progress, 0, 1) * barW;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = inZone ? '#ffe066' : '#38bdf8';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(needleX - 2.2, by - 2.5, 4.4, barH + 5, 2);
    ctx.fill();

    ctx.restore();
  }

  _drawCallouts(ctx, physics) {
    ctx.save();
    for (const c of physics.callouts) {
      const t = clamp(c.life / Math.max(0.1, c.maxLife), 0, 1);
      const pos = this.waterToScreen(c.wx, c.wy);
      const alpha = t < 0.15 ? t / 0.15 : t > 0.7 ? (1 - t) / 0.3 : 1;
      const rise = t * 44;
      const scale = t < 0.14 ? lerp(0.7, 1.12, t / 0.14) : 1.0;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(clamp(pos.x, 90, this.layout.width - 90), pos.y - 34 - rise);
      ctx.scale(scale, scale);
      ctx.font = '900 13.5px system-ui, "Segoe UI", sans-serif';
      const tw = ctx.measureText(c.text).width;
      ctx.fillStyle = 'rgba(7, 19, 31, 0.84)';
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5 - 10, -13, tw + 20, 26, 13);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = c.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.text, 0, 0.5);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawFishingLine(ctx, rodGeom, bobberScreen, physics, state, isFirstPerson = false, angBlend = 0) {
    if (!bobberScreen) return;

    const hs = physics.hookset;
    const hsActive = Boolean(hs?.active);
    const hsFade = hsActive ? 1 - clamp(hs.elapsed / Math.max(0.05, hs.duration), 0, 1) : 0;
    const nibbleTremor = state === GAME_STATES.WAITING ? (physics.bobber?.tremor || 0) : 0;
    const tension = state === GAME_STATES.REELING ? physics.fight.tension : state === GAME_STATES.BITE ? 0.65 : 0.1;
    const isTaut = state === GAME_STATES.REELING || state === GAME_STATES.BITE || state === GAME_STATES.RETRIEVING || hsActive;

    const endX = bobberScreen.x;
    const endY = state === GAME_STATES.REELING ? bobberScreen.y : bobberScreen.y - 4;

    // Sag diminishes to zero as line tension rises (authentic catenary -> laser taut!)
    const slackSag = isTaut
      ? Math.max(0, (1 - clamp(tension * 1.65 + hsFade * 0.9, 0, 1)) * 20)
      : Math.max(10, 34 - nibbleTremor * 18);
    const midX = (rodGeom.tipX + endX) * 0.5;
    const midY = (rodGeom.tipY + endY) * 0.5 + slackSag;

    // High-tension vibration tremor, strike buzz, or nibble elastic shiver
    const vibX =
      tension > 0.65
        ? Math.sin(performance.now() * 0.095) * (tension - 0.65) * 11
        : state === GAME_STATES.BITE
        ? Math.sin(performance.now() * 0.09) * 3.8
        : nibbleTremor > 0.12
        ? Math.sin(performance.now() * 0.08) * nibbleTremor * 3.4
        : 0;

    const color = hsActive && !hs.isSpook
      ? '#fff7cc'
      : state === GAME_STATES.REELING
      ? tensionToLineColor(tension)
      : state === GAME_STATES.BITE
      ? '#fef08a'
      : 'rgba(242, 250, 255, 0.85)';

    ctx.save();
    if ((state === GAME_STATES.REELING && tension > 0.7) || state === GAME_STATES.BITE || hsActive) {
      ctx.shadowColor = hsActive || state === GAME_STATES.BITE ? 'rgba(255, 224, 110, 0.9)' : 'rgba(255, 48, 60, 0.9)';
      ctx.shadowBlur = hsActive ? 12 * hsFade : state === GAME_STATES.BITE ? 9 : 8 + (tension - 0.7) * 18;
    }

    ctx.strokeStyle = color;
    ctx.lineWidth =
      hsActive
        ? 2.2 + hsFade * 1.4
        : state === GAME_STATES.REELING
        ? 1.55 + tension * 1.45
        : state === GAME_STATES.BITE
        ? 1.9
        : 1.35;
    ctx.beginPath();
    ctx.moveTo(rodGeom.tipX, rodGeom.tipY);
    ctx.quadraticCurveTo(midX + vibX, midY, endX, endY);
    ctx.stroke();

    // Glistening water droplets ripping off the snapping fishing line during Hookset (especially vivid in Góc 1 & Góc 2!)
    if (hsActive && hsFade > 0.1 && (isFirstPerson || angBlend > 0.35)) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(230, 252, 255, ${(hsFade * 0.9).toFixed(2)})`;
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const p = this._quadBezier(rodGeom.tipX, rodGeom.tipY, midX + vibX, midY, endX, endY, t);
        const lift = (1 - hsFade) * (16 + (i % 3) * 10);
        const jitterX = Math.sin(i * 3.7 + hsFade * 9) * (6 + (1 - hsFade) * 10);
        ctx.beginPath();
        ctx.arc(p.x + jitterX, p.y - lift, 1.7 + (i % 2) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawFishingRod(ctx, g, rodTier, reelTier, physics, state, firstPerson = false, activeRodSkin = 'default') {
    // Sleek motion-blur whip trail behind snapping rod tip on Hookset ("Giật phao")!
    const trail = physics.hookset?.tipTrail;
    if (physics.hookset?.active && trail && trail.length >= 2) {
      const fade = 1 - clamp(physics.hookset.elapsed / Math.max(0.05, physics.hookset.duration), 0, 1);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const frac = i / (trail.length - 1);
        ctx.strokeStyle = physics.hookset.isSpook
          ? `rgba(255, 196, 130, ${(frac * fade * 0.45).toFixed(3)})`
          : `rgba(255, 240, 160, ${(frac * fade * 0.65).toFixed(3)})`;
        ctx.lineWidth = (firstPerson ? 5.5 : 3.8) * frac;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    const dragSpinning = state === GAME_STATES.REELING && Boolean(physics.fight.isSurging) && !physics.fight.isReeling;
    const spinAngle =
      state === GAME_STATES.REELING && physics.fight.isReeling
        ? performance.now() * 0.032
        : dragSpinning
        ? -performance.now() * 0.044 // Fish screaming line backward off the drag spool!
        : state === GAME_STATES.RETRIEVING
        ? performance.now() * 0.036
        : 0.4;
    const scale = firstPerson ? 1.55 : lerp(1.0, 0.78, this.angBlend || 0);
    drawDetailedFishingRod(ctx, g, {
      rodTier,
      reelTier,
      spinAngle,
      scale,
      firstPerson,
      activeRodSkin,
      showReel: true,
      guideSide: this.angBlend >= 0.48 ? -1 : 1,
      dragSpinning,
    });
  }

  _quadBezier(x0, y0, cx, cy, x1, y1, t) {
    const inv = 1 - t;
    return {
      x: inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
      y: inv * inv * y0 + 2 * inv * t * cy + t * t * y1,
    };
  }

  _drawRings(ctx, physics) {
    ctx.save();
    for (const r of physics.rings) {
      const p = r.life / r.maxLife;
      const pos = this.waterToScreen(r.wx, r.wy);
      const rad = lerp(6, r.maxRadius, 1 - Math.pow(1 - p, 2));
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = lerp(2.6, 0.8, p);
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rad, rad * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Glowing golden bubbling water zone marking an active World Event Hotspot! */
  _drawEventHotspot(ctx, ev) {
    const L = this.layout;
    const p = this.waterToScreen(ev.hotspot.wx, ev.hotspot.wy);
    const rx = ev.hotspot.radius * L.waterW;
    const ry = rx * 0.36;
    const t = performance.now() * 0.001;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);

    ctx.save();
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, rx);
    grad.addColorStop(0, `rgba(253, 224, 71, ${(0.28 + pulse * 0.14).toFixed(3)})`);
    grad.addColorStop(0.65, 'rgba(250, 204, 21, 0.12)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(254, 240, 138, ${(0.65 + pulse * 0.3).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 24;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * (0.94 + pulse * 0.06), ry * (0.94 + pulse * 0.06), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rising golden bubbles / sparkles inside hotspot
    for (let i = 0; i < 8; i++) {
      const a = i * 1.9 + t * 0.9;
      const dist = 0.25 + ((i * 29) % 65) / 100;
      const sx = p.x + Math.cos(a) * rx * dist;
      const sy = p.y + Math.sin(a) * ry * dist - ((t * 18 + i * 7) % 16);
      ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 5;
    ctx.fillText(`${ev.icon} ĐIỂM VÀNG SỰ KIỆN · QUĂNG VÀO ĐÂY!`, p.x, p.y - ry - 9);
    ctx.restore();
  }

  /** Renders the turquoise glowing Night Squid Spotlight beam + luminous swimming squids! */
  _drawNightSquidSpotlight(ctx, physics, atmosphere) {
    const L = this.layout;
    const t = performance.now() * 0.001;
    const center = this.waterToScreen(0.5, 0.72);
    const rx = Math.max(54, L.width * 0.1);
    const ry = rx * 0.42;
    const nightBoost = clamp(1 - atmosphere.daylight * 1.15, 0.25, 1);

    ctx.save();
    const grad = ctx.createRadialGradient(center.x, center.y, 6, center.x, center.y, rx * 1.45);
    grad.addColorStop(0, `rgba(56, 238, 255, ${(0.46 * nightBoost).toFixed(2)})`);
    grad.addColorStop(0.55, `rgba(14, 165, 233, ${(0.22 * nightBoost).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, rx * 1.45, ry * 1.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing tiny squid silhouettes darting inside the light pool!
    for (let i = 0; i < 4; i++) {
      const a = t * (0.9 + i * 0.22) + i * 1.6;
      const sx = center.x + Math.cos(a) * rx * 0.58;
      const sy = center.y + Math.sin(a * 1.2) * ry * 0.52;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(125, 245, 255, 0.78)' : 'rgba(244, 114, 182, 0.72)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6.5, 2.6, a + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText('💡 ĐÈN RỌI MỰC ĐÊM (ĐANG HÚT MỰC)', center.x, center.y - ry - 6);
    ctx.restore();
  }

  /** Renders the colossal swirling Raid Boss whirlpool vortex + live shared room HP bar! */
  _drawRaidBossVortex(ctx, raid) {
    const L = this.layout;
    const p = this.waterToScreen(raid.vortex.wx, raid.vortex.wy);
    const t = performance.now() * 0.0028;
    const rx = Math.max(58, raid.vortex.radius * L.waterW * 0.78);
    const ry = rx * 0.42;

    ctx.save();
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, rx * 1.25);
    g.addColorStop(0, 'rgba(244, 63, 94, 0.55)');
    g.addColorStop(0.55, 'rgba(168, 85, 247, 0.28)');
    g.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * 1.25, ry * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rotating spiral vortex rings
    ctx.lineWidth = 2.4;
    for (let ring = 0; ring < 3; ring++) {
      const rr = (0.45 + ring * 0.26) + Math.sin(t + ring) * 0.04;
      ctx.strokeStyle = ring === 0 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(244, 63, 94, 0.72)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx * rr, ry * rr, 0, t + ring * 2.1, t + ring * 2.1 + Math.PI * 1.35);
      ctx.stroke();
    }

    // Shared Boss HP Bar right above the whirlpool!
    const hpPct = clamp((raid.hp || 0) / Math.max(1, raid.maxHp || 1), 0, 1);
    const barW = 156;
    const bx = clamp(p.x - barW * 0.5, 16, L.width - barW - 16);
    const by = p.y - ry - 32;
    ctx.fillStyle = 'rgba(18, 6, 26, 0.88)';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx - 6, by - 16, barW + 12, 30, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${raid.icon} RAID: ${raid.name} (${Math.ceil(raid.hp)}/${raid.maxHp})`, bx + barW * 0.5, by - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(bx, by + 3, barW, 6);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(bx, by + 3, barW * hpPct, 6);
    ctx.restore();
  }

  /** Renders live floating badges above placed Crab Traps when full & ready to pull! */
  _drawTrapBadges(ctx, traps, project3D) {
    const L = this.layout;
    ctx.save();
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < traps.length; i++) {
      const tr = traps[i];
      const pt = project3D
        ? project3D(tr.worldX ?? -3.8 + i * 3.8, 0.6, tr.worldZ ?? 1.1)
        : null;
      const sx = pt ? pt.sx * L.width : L.width * (0.28 + i * 0.22);
      const sy = pt ? pt.sy * L.height - 14 : L.shoreY - 22;
      if (sx < 10 || sx > L.width - 10 || sy < 10 || sy > L.height - 10) continue;
      const ready = Boolean(tr.readyCatch);
      const rem = Math.max(0, Math.ceil(((tr.placedAt + tr.fillSec * 1000) - Date.now()) / 1000));
      const label = ready ? `🦀 Lồng #${i + 1} ĐẦY! [7]` : `🧺 Lồng #${i + 1} (${rem}s)`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = ready ? 'rgba(120, 53, 15, 0.92)' : 'rgba(10, 24, 38, 0.78)';
      ctx.strokeStyle = ready ? '#fde047' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(sx - tw * 0.5 - 8, sy - 11, tw + 16, 20, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ready ? '#fef08a' : '#cbd5e1';
      ctx.fillText(label, sx, sy + 3);
    }
    ctx.restore();
  }

  /** Renders floating comic alert bubble right above the Companion Pet! */
  _drawPetCueBubble(ctx, physics, v3Scene, project3D) {
    const L = this.layout;
    const boat = v3Scene?.boat?.active ? v3Scene.boat : null;
    const px = boat ? boat.x + 0.45 : 1.52;
    const pz = boat ? boat.z - 1.15 : 4.65;
    const pt = project3D ? project3D(px, 2.05, pz) : null;
    const sx = pt ? clamp(pt.sx * L.width, 90, L.width - 90) : L.width * 0.62;
    const sy = pt ? clamp(pt.sy * L.height, 84, L.height - 80) : L.shoreY - 68;
    const txt = physics.petCue.text;
    ctx.save();
    ctx.font = '800 11.5px system-ui, sans-serif';
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx - tw * 0.5 - 10, sy - 13, tw + 20, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#78350f';
    ctx.textAlign = 'center';
    ctx.fillText(txt, sx, sy + 3);
    ctx.restore();
  }

  /** Renders the 2nd rod resting on the shore Rod Stand + ringing brass bell + 2nd bobber! */
  _drawStandRod(ctx, physics, gearStats, atmosphere, isFirstPerson, angBlend = 0, project3D = null) {
    const sr = physics.standRod;
    const L = this.layout;
    const bob = this.waterToScreen(sr.wx, sr.wy);
    const isBite = sr.state === 'BITE';
    const t = performance.now() * 0.001;
    const shake = isBite ? Math.sin(t * 42) * 5.5 : Math.sin(sr.bobPhase) * 1.5;

    let baseX = L.width * sr.shoreWx;
    let baseY = L.shoreY + (isFirstPerson ? 24 : 18);
    if (!isFirstPerson && angBlend > 0.005) {
      const pStand = project3D ? project3D(-2.2, 0.94, 2.75) : null;
      const ax = pStand ? pStand.sx * L.width : L.width * 0.23;
      const ay = pStand ? pStand.sy * L.height + 4 : L.height * 0.60;
      baseX = lerp(baseX, ax, angBlend);
      baseY = lerp(baseY, ay, angBlend);
    }
    const rodLift = (isFirstPerson ? 95 : 122) * lerp(1, 0.62, angBlend);
    const sideReach = isFirstPerson ? 0 : 62 * angBlend * (this.sideFacing < 0 ? -1 : 1);
    const tipX = baseX + (bob.x - baseX) * 0.16 + sideReach + shake;
    const tipY = baseY - rodLift + (isBite ? 18 : 0);

    ctx.save();
    // Wooden/steel Y-fork Rod Stand on shore
    if (!isFirstPerson) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY + 14);
      ctx.lineTo(baseX, baseY - 26);
      ctx.moveTo(baseX - 9, baseY - 36);
      ctx.lineTo(baseX, baseY - 24);
      ctx.lineTo(baseX + 9, baseY - 36);
      ctx.stroke();
    }

    // 2nd Fishing Rod blank leaning out over water
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo((baseX + tipX) * 0.5, tipY - 12, tipX, tipY);
    ctx.stroke();

    // Brass bell clipped onto the 2nd rod tip (shakes & glows gold when fish bites!)
    ctx.fillStyle = isBite ? '#fde047' : '#cbd5e1';
    if (isBite) {
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.arc(tipX, tipY + 6, isBite ? 6.2 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // 2nd Fishing Line
    ctx.strokeStyle = isBite ? '#fde047' : 'rgba(230, 248, 255, 0.72)';
    ctx.lineWidth = isBite ? 1.8 : 1.15;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.quadraticCurveTo((tipX + bob.x) * 0.5, (tipY + bob.y) * 0.5 + (isBite ? 4 : 24), bob.x, bob.y);
    ctx.stroke();

    // 2nd Bobber
    const flt = gearStats?.float || { topColor: '#f59e0b', bottomColor: '#f8fafc', glowColor: null };
    const bobY = bob.y + (isBite ? 8 : Math.sin(sr.bobPhase) * 2.2);
    if (flt.glowColor) {
      ctx.fillStyle = `${flt.glowColor}55`;
      ctx.beginPath();
      ctx.arc(bob.x, bobY, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = flt.topColor || '#f59e0b';
    ctx.beginPath();
    ctx.arc(bob.x, bobY, 5.8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flt.bottomColor || '#f8fafc';
    ctx.beginPath();
    ctx.arc(bob.x, bobY, 5.8, 0, Math.PI);
    ctx.fill();

    // Urgent pulsing `🔔 CẦN 2 CẮN! [N]` badge!
    if (isBite) {
      const rem = Math.max(0, Math.ceil(sr.biteDuration - sr.biteTimer));
      const label = `🔔 RENG RENG! BẤM [N] GIẬT CẦN 2 (${rem}s)`;
      ctx.font = '900 12px system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      const by = bob.y - 34 + Math.sin(t * 14) * 3;
      const bx = clamp(bob.x, tw * 0.5 + 16, L.width - tw * 0.5 - 16);
      ctx.fillStyle = 'rgba(30, 18, 6, 0.92)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - tw * 0.5 - 10, by - 12, tw + 20, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx, by + 0.5);
    }
    ctx.restore();
  }

  /** Dramatic overhead diegetic banner while battling a Named Lake Boss! */
  _drawBossBanner(ctx, physics) {
    const f = physics.fight;
    const boss = f.catchResult?.fish;
    if (!boss) return;
    const L = this.layout;
    const cx = L.width * 0.5;
    const cy = Math.max(134, L.waterY - 22);
    const barW = Math.min(300, L.width * 0.55);

    ctx.save();
    ctx.fillStyle = 'rgba(24, 10, 14, 0.88)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - barW * 0.5 - 16, cy - 22, barW + 32, 42, 14);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 12.5px system-ui, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.fillText(`👑 THỦY QUÁI: ${boss.name.toUpperCase()} (~${f.catchResult.weightKg} kg)`, cx, cy - 7);

    // Boss Stamina bar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.roundRect(cx - barW * 0.5, cy + 4, barW, 8, 4);
    ctx.fill();
    const fillGrad = ctx.createLinearGradient(cx - barW * 0.5, 0, cx + barW * 0.5, 0);
    fillGrad.addColorStop(0, '#ef4444');
    fillGrad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(cx - barW * 0.5, cy + 4, barW * clamp(f.stamina, 0, 1), 8, 4);
    ctx.fill();
    ctx.restore();
  }

  /** Cozy shoreline campfire glow + flickering sparks after grilling fish at the lake. */
  _drawCampfireGlow(ctx, physics, angBlend = 0, project3D = null) {
    const L = this.layout;
    let fx = clamp(physics.anglerPos.wx + 0.12, 0.14, 0.86) * L.width;
    let fy = L.shoreY + 26;
    if (angBlend > 0.005) {
      const pFire = project3D ? project3D(2.4, 0.96, 6.4) : null;
      const afx = pFire ? pFire.sx * L.width : L.width * 0.12;
      const afy = pFire ? pFire.sy * L.height + 4 : L.height * 0.66;
      fx = lerp(fx, afx, angBlend);
      fy = lerp(fy, afy, angBlend);
    }
    const fade = clamp(physics.campfireTimer / 1.5, 0, 1);
    const t = performance.now() * 0.008;

    ctx.save();
    ctx.globalAlpha = fade;
    const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 46);
    g.addColorStop(0, 'rgba(255, 190, 72, 0.85)');
    g.addColorStop(0.5, 'rgba(249, 115, 22, 0.35)');
    g.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, 46, 0, Math.PI * 2);
    ctx.fill();

    // Little flickering flame tongues
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(fx - 10, fy + 6);
    ctx.quadraticCurveTo(fx - 3, fy - 14 - Math.sin(t) * 4, fx, fy - 18 - Math.cos(t * 1.4) * 4);
    ctx.quadraticCurveTo(fx + 5, fy - 12, fx + 10, fy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawParticles(ctx, physics) {
    ctx.save();
    for (const p of physics.particles) {
      const base = this.waterToScreen(p.wx, p.wy);
      const alpha = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(base.x + p.x, base.y + p.y, p.radius * (0.6 + alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
