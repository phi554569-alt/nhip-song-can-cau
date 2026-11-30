/**
 * Realistic 2D Fishing Physics Engine:
 * - Aiming & charging cast trajectory (with rod castRange + water depth calculation)
 * - Parabolic bobber flight & splash landing
 * - WAITING: natural bobber idle bobbing + wave coupling + river/tide current + player drift
 * - Ambient underwater fish shadows + approaching stalker fish with nibbles
 * - BITE: violent submerge, hookset reaction window
 * - REELING (Threshold Fight): 2D fish inertia, quadratic water drag, line tension,
 *   draining stamina, unpredictable surges, rod steering, and overload snap mechanics.
 */

import { BITE_RATE_MULT, FISHING_DIFFICULTY, GAME_STATES, RARITY_META, REALISM_TIME_BITE_MULT } from '../config/constants.js?v=21';
import { isInEventHotspot } from '../core/expansionSystems.js?v=21';
import { RIG_BY_ID } from '../core/progression.js?v=21';
import { FairFishingRNG } from '../core/rng.js?v=21';
import {
  BOAT_BY_ID,
  MUTANT_VARIANTS,
  NIGHT_SQUID_SPECIES,
  SEASON_BY_ID,
  computeBoatOffshoreMetrics,
  rollFishMutation,
} from '../core/v3Systems.js?v=21';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class FishingPhysics {
  constructor() {
    // Normalized aim & bobber state inside the water rectangle (wx: 0..1, wy: 0..1)
    // wy = 0 is distant horizon (deepest water, depth = 1.0)
    // wy = 1 is near shore (shallowest water, depth = 0.0)
    this.aim = { wx: 0.5, wy: 0.46 };

    // Cast charging
    this.castPower = 0;
    this.castPowerDir = 1;
    this.castTarget = { wx: 0.5, wy: 0.46 };

    // Bobber state
    this.bobber = {
      active: false,
      wx: 0.5,
      wy: 0.92,
      z: 0, // Altitude above water surface during FLYING
      vx: 0,
      vy: 0,
      bobPhase: 0,
      dipOffset: 0,
      tilt: 0, // Lateral tilt angle (rad) during bait tug / bite plunge
      tugDirX: 0,
      tugDirY: 0,
      submergeDepth: 0, // 0 surface .. 1 deeply dragged underwater
      tremor: 0,
      submerged: false,
      depthNorm: 0.5,
      driftRippleTimer: 0,
    };

    // Flight interpolation
    this.flight = {
      startWx: 0.54,
      startWy: 1.04,
      targetWx: 0.5,
      targetWy: 0.5,
      elapsed: 0,
      duration: 0.9,
      arcHeight: 0.35,
    };

    // Waiting / approaching fish state
    this.wait = {
      timer: 0,
      targetWait: 4.5,
      stage: 'idle', // 'idle' -> 'approaching' -> 'nibbling'
      nibblesLeft: 0,
      nibblesTotal: 0,
      nibbleCooldown: 0,
      fakeBiteTimer: 0, // Active tremor/ring window after a fake nibble (clicking spooks fish!)
      rolledCatch: null,
      stalkerShadow: null,
      twitchBonus: 0,
    };

    // Bite state
    this.bite = {
      timer: 0,
      windowDuration: 1.5,
      rippleTimer: 0,
      plungeDirX: 1,
      plungeDirY: -0.3,
      plungeOffset: 0,
      impactFlash: 0,
    };

    // Dedicated Hookset ("Giật phao") explosive strike-snap animation state
    this.hookset = {
      active: false,
      elapsed: 0,
      duration: 0.48,
      wx: 0.5,
      wy: 0.5,
      power: 1.0,
      dir: 1,
      isSpook: false,
      tipTrail: [],
    };

    // Subtle bounded spring camera trauma for Góc 1 & Góc 2 bite/hookset/surge punch
    this.cameraKick = {
      trauma: 0,
      phase: 0,
    };

    // Reeling (Threshold Fight) state
    this.fight = {
      active: false,
      catchResult: null,
      wx: 0.5,
      wy: 0.5,
      vx: 0,
      vy: 0,
      angle: -Math.PI * 0.5,
      swimPhase: 0,
      stamina: 1.0, // 1.0 -> 0.0
      maxStamina: 40,
      tension: 0.22, // 0..1.25 (breaking threshold = 1.0)
      overloadTimer: 0,
      overloadGrace: 0.7,
      isSurging: false,
      surgeTimer: 0,
      surgeCooldown: 2.2,
      surgeAngle: -Math.PI * 0.5,
      runTimer: 0,
      runAngle: -Math.PI * 0.5,
      splashTimer: 0,
      fightElapsed: 0,
      spoolOutTimer: 0,
      isReeling: false,
      rodSteer: 0, // -1 left .. +1 right
      peakTension: 0.3,
      wakeTrail: [], // Persistent whitewater V-wake ribbon behind running fish
      wakeTimer: 0,
      headShake: 0, // Rhythmic head-shake pulse transmitted up line to rod tip
      breach: {
        active: false,
        elapsed: 0,
        duration: 0.78,
        height: 0.2,
        dir: 1,
        cooldown: 2.6,
      },
      rhythm: {
        active: false,
        cooldown: 2.0,
        progress: 0,
        duration: 1.25,
        zoneStart: 0.64,
        zoneEnd: 0.88,
        perfectStart: 0.72,
        perfectEnd: 0.8,
        combo: 0,
        lastResult: null,
        resultTimer: 0,
      },
    };

    // Movable angler position on the dock / shoreline (controlled by Arrow keys / WASD)
    // wx: 0.16..0.84 along shore width; depth: 0.0 (at water edge) .. 1.0 (stepped back on dock)
    this.anglerPos = {
      wx: 0.54,
      depth: 0.35,
      vx: 0,
      vy: 0,
      walkPhase: 0,
      facing: 1,
      moving: false,
    };

    // v3.0 Free 3D Boat / Kayak / Motorboat Navigation & Heavy-Fish Drag Physics!
    this.boat = {
      active: false,
      boatId: 'boat_none',
      x: 0,
      z: -3.6,
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      anchored: true,
      wakeTimer: 0,
    };

    // Companion Pet live reaction cue (alert bubble + dive bounce)
    this.petCue = { text: '', timer: 0, alertLevel: 0 };

    // Diegetic rod visuals (smoothed, adjusted by mouse pointer)
    this.rod = {
      bend: 0,          // 0..1.2
      targetBend: 0,
      angleOffset: 0,   // Lateral swing driven by mouse X & fish direction
      pitchOffset: 0,   // Vertical lift/lower driven by mouse Y
      castSwing: 0,     // -1 backswing .. +1 forward flick
      tipTwitch: 0,     // Elastic tip whip/nibble flex pulse
      vibration: 0,
    };

    // Active landing net scoop animation & state (key F / scoop button)
    this.netAction = {
      active: false,
      elapsed: 0,
      duration: 0.44,
      cooldown: 0,
      targetWx: 0.54,
      targetWy: 0.8,
      caughtPending: false,
      calmScoop: false,
      netSize: 0,
      netId: 'net_none',
    };

    // Ambient underwater fish shadows swimming in the water
    this.shadows = [];
    // Surface splash particles, expanding rings & diegetic floating callouts
    this.particles = [];
    this.rings = [];
    this.callouts = [];
    // Groundbait nests (Ổ nhử) currently in the water
    this.nests = [];

    // Secondary Rod Stand ("Giá gác cần" — fish with 2 rods simultaneously, key N!)
    this.standRod = {
      active: false,
      state: 'IDLE', // 'WAITING' | 'BITE'
      shoreWx: 0.38,
      wx: 0.38,
      wy: 0.48,
      depthNorm: 0.5,
      bobPhase: 0,
      waitTimer: 0,
      targetWait: 8,
      biteTimer: 0,
      biteDuration: 11,
      bellCooldown: 0,
      rolledCatch: null,
      rigMode: 'mid',
    };

    // Shoreline campfire glow timer when cooking / crafting at the lake
    this.campfireTimer = 0;
  }

  getDepthAt(wy, rigMode = 'mid') {
    const base = clamp(1 - (wy - 0.05) / 0.88, 0.02, 1.0);
    const rig = RIG_BY_ID[rigMode];
    if (!rig) return base;
    return clamp(base + rig.depthOffset, 0.02, 1.0);
  }

  /**
   * Populates the water with ambient undulating fish shadows appropriate for the zone & drawn spot!
   */
  populateAmbientShadows(zone, timePeriod, desiredCount = null) {
    this.nests = [];
    this.shadows = [];
    const count = desiredCount !== null ? desiredCount : zone.id === 'deep_ocean' ? 8 : 10;
    for (let i = 0; i < count; i++) {
      this.shadows.push(this._spawnShadow(zone.id, timePeriod, true));
    }
  }

  _spawnShadow(zoneId, timePeriod, anywhere = false) {
    const wy = 0.1 + Math.random() * 0.76;
    const depthNorm = this.getDepthAt(wy);
    const species = FairFishingRNG.pickAmbientSpecies(zoneId, timePeriod, depthNorm);
    const goingRight = Math.random() > 0.5;
    const wx = anywhere ? 0.06 + Math.random() * 0.88 : goingRight ? -0.08 : 1.08;
    const speed = 0.028 + Math.random() * 0.036;
    const avgCm = (species.sizeRange[0] + species.sizeRange[1]) * 0.5;
    // Scale shadow smoothly from small minnows to huge ocean beasts
    const sizeScale = clamp(0.45 + Math.log10(Math.max(10, avgCm)) * 0.55, 0.55, 2.2);

    return {
      id: Math.random().toString(36).slice(2),
      species,
      silhouette: species.silhouette,
      wx,
      wy,
      vx: (goingRight ? 1 : -1) * speed,
      vy: (Math.random() - 0.5) * 0.008,
      angle: goingRight ? 0 : Math.PI,
      baseSpeed: speed,
      sizeScale,
      swimPhase: Math.random() * Math.PI * 2,
      turnTimer: 1.5 + Math.random() * 4.5,
      depthAlpha: clamp(0.28 + (1 - depthNorm) * 0.34, 0.24, 0.62),
      isStalker: false,
      scared: false,
    };
  }

  /**
   * Moves the angler smoothly along the dock / shoreline using Arrow keys (or WASD).
   */
  moveAngler(dt, moveX, moveY, speedMult = 1) {
    const p = this.anglerPos;
    const len = Math.hypot(moveX, moveY);
    const nx = len > 0 ? moveX / len : 0;
    const ny = len > 0 ? moveY / len : 0;

    const maxSpeedX = 0.28 * speedMult;
    const maxSpeedY = 0.85 * speedMult;
    const accel = Math.min(1, dt * 11);

    p.vx = lerp(p.vx, nx * maxSpeedX, accel);
    p.vy = lerp(p.vy, ny * maxSpeedY, accel);

    if (Math.abs(p.vx) < 0.002 && nx === 0) p.vx = 0;
    if (Math.abs(p.vy) < 0.005 && ny === 0) p.vy = 0;

    p.wx = clamp(p.wx + p.vx * dt, 0.16, 0.84);
    p.depth = clamp(p.depth + p.vy * dt, 0.0, 1.0);

    const speedNorm = Math.hypot(p.vx / Math.max(0.01, maxSpeedX), p.vy / Math.max(0.01, maxSpeedY));
    p.moving = speedNorm > 0.08;
    if (p.moving) {
      p.walkPhase += dt * (7.2 + speedNorm * 3.8);
      if (Math.abs(nx) > 0.1) p.facing = nx > 0 ? 1 : -1;
    }
  }

  setAim(wx, wy, gearStats) {
    const maxRange = gearStats.rod.castRange; // 0.66 .. 1.0
    const minWy = clamp(0.92 - maxRange * 0.84, 0.08, 0.75);
    this.aim.wx = clamp(wx, 0.08, 0.92);
    this.aim.wy = clamp(wy, minWy, 0.86);
  }

  beginCharge(gearStats) {
    this.castPower = 0.12;
    this.castPowerDir = 1;
    this.updateChargeTarget(gearStats);
  }

  updateCharge(dt, gearStats) {
    // Smooth fill & bounce so players can hit sweet-spot distance comfortably
    const speed = 0.92;
    this.castPower += this.castPowerDir * speed * dt;
    if (this.castPower >= 1.0) {
      this.castPower = 1.0;
      this.castPowerDir = -1;
    } else if (this.castPower <= 0.15) {
      this.castPower = 0.15;
      this.castPowerDir = 1;
    }
    this.rod.castSwing = lerp(this.rod.castSwing, -0.55 - this.castPower * 0.45, Math.min(1, dt * 10));
    this.rod.targetBend = this.castPower * 0.32;
    this.updateChargeTarget(gearStats);
  }

  updateChargeTarget(gearStats) {
    const anchorWx = this.anglerPos.wx;
    const anchorWy = 0.94;
    const maxDist = gearStats.rod.castRange * 0.86;
    // Direction from angler toward aim point
    const dx = this.aim.wx - anchorWx;
    const dy = Math.min(-0.12, this.aim.wy - anchorWy);
    const rawLen = Math.hypot(dx, dy) || 0.2;
    const desiredLen = Math.min(rawLen, maxDist);
    // Actual cast scales with charge power (minimum 22% of max cast so tap-casts still reach water)
    const reach = lerp(0.18, Math.max(0.28, desiredLen), this.castPower);
    const dirX = dx / rawLen;
    const dirY = dy / rawLen;

    this.castTarget.wx = clamp(anchorWx + dirX * reach, 0.08, 0.92);
    this.castTarget.wy = clamp(anchorWy + dirY * reach, 0.08, 0.86);
  }

  launchCast(gearStats) {
    this.updateChargeTarget(gearStats);
    const startWx = this.anglerPos.wx;
    const dist = Math.hypot(this.castTarget.wx - startWx, this.castTarget.wy - 0.96);
    this.flight.startWx = startWx;
    this.flight.startWy = 0.98;
    this.flight.targetWx = this.castTarget.wx;
    this.flight.targetWy = this.castTarget.wy;
    this.flight.elapsed = 0;
    this.flight.duration = clamp(0.55 + dist * 0.72, 0.58, 1.15);
    this.flight.arcHeight = 0.18 + dist * 0.32;

    this.bobber.active = true;
    this.bobber.wx = this.flight.startWx;
    this.bobber.wy = this.flight.startWy;
    this.bobber.z = 0.08;
    this.bobber.submerged = false;
    this.bobber.dipOffset = 0;

    this.rod.castSwing = 0.85;
    this.rod.targetBend = 0.25;
  }

  updateFlying(dt, waterSim, events) {
    this.flight.elapsed += dt;
    const t = clamp(this.flight.elapsed / this.flight.duration, 0, 1);
    // Smooth slight horizontal ease-out
    const ease = 1 - Math.pow(1 - t, 1.4);
    this.bobber.wx = lerp(this.flight.startWx, this.flight.targetWx, ease);
    this.bobber.wy = lerp(this.flight.startWy, this.flight.targetWy, ease);
    this.bobber.z = Math.sin(t * Math.PI) * this.flight.arcHeight;
    this.rod.castSwing = lerp(this.rod.castSwing, 0.08, Math.min(1, dt * 6));
    this.rod.targetBend = 0.05;

    if (t >= 1) {
      this.bobber.z = 0;
      this.bobber.depthNorm = this.getDepthAt(this.bobber.wy);
      this.bobber.bobPhase = 0;
      this.bobber.dipOffset = 8;

      // Splash impulse in 2D wave sim + droplets
      const power = clamp(this.castPower, 0.35, 1.0);
      waterSim.disturb(this.bobber.wx, this.bobber.wy, 4.6, 1.35 + power * 0.85);
      this.spawnSplashParticles(this.bobber.wx, this.bobber.wy, 10 + Math.round(power * 8), 0.9);
      this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(225, 248, 255, 0.7)', 46);
      events.onSplash?.(0.55 + power * 0.45);
      return true; // Landed!
    }
    return false;
  }

  enterWaiting(zone, gearStats, weatherMeta, spotMods = null, rigMode = 'mid', worldEvent = null, timePeriod = 'day') {
    this.bobber.submerged = false;
    this.bobber.depthNorm = this.getDepthAt(this.bobber.wy, rigMode);
    this.wait.rigMode = rigMode;

    // A groundbait nest under the bobber speeds up bites
    const nest = this.findNestAt(this.bobber.wx, this.bobber.wy);
    this.wait.nest = nest;

    const inHotspot = isInEventHotspot(worldEvent, zone.id, this.bobber.wx, this.bobber.wy);
    const eventBiteMult = inHotspot ? worldEvent.biteMult || 1.5 : worldEvent && worldEvent.zoneId === zone.id && Date.now() < worldEvent.endsAt ? 1.2 : 1.0;
    const isDark = timePeriod === 'night' || timePeriod === 'dusk';
    const floatBiteMult = isDark && gearStats.float?.nightBiteMult ? gearStats.float.nightBiteMult : 1.0;
    const timeBiteMult = REALISM_TIME_BITE_MULT[timePeriod] || 1.0;

    const speedFactor =
      (gearStats.bait.biteSpeed || 1.0) *
      (gearStats.line.stealth || 1.0) *
      (weatherMeta?.biteSpeedMult || 1.0) *
      (zone.biteMult || 1.0) *
      (spotMods?.biteMult || 1.0) *
      (nest ? nest.biteBoost : 1.0) *
      eventBiteMult *
      floatBiteMult *
      timeBiteMult;
    const baseSec = (3.4 + Math.random() * 4.4) / (speedFactor * BITE_RATE_MULT);

    this.wait.timer = 0;
    this.wait.targetWait = clamp(baseSec, 2.0 / BITE_RATE_MULT, 14.5 / BITE_RATE_MULT);
    this.wait.stage = 'idle';
    this.wait.nibblesLeft = 1;
    this.wait.nibblesTotal = 1;
    this.wait.nibblesTaken = 0;
    this.wait.maxNibbles = gearStats.bait?.maxNibbles ?? (gearStats.bait?.kind === 'reusable' ? Infinity : 5);
    this.wait.baitLost = false;
    this.wait.nibbleCooldown = 0;
    this.wait.fakeBiteTimer = 0;
    this.wait.rolledCatch = null;
    this.wait.stalkerShadow = null;
    this.wait.twitchBonus = 0;
    this.bobber.tremor = 0;
    this.bobber.tilt = 0;
    this.bobber.tugDirX = 0;
    this.bobber.tugDirY = 0;
    this.bobber.submergeDepth = 0;
    this.rod.tipTwitch = 0;
    this.rod.targetBend = 0.06;
  }

  /**
   * Computes how many sneaky fake nibbles a rolled fish performs before truly biting:
   * rarer & more agile species test the bait more cautiously to challenge focus!
   */
  computeFakeBiteCount(fish) {
    if (!fish || fish.isJunk) return 0;
    const tier = RARITY_META[fish.rarity]?.tierIndex ?? 0;
    const agility = fish.fightProfile?.agility ?? 1.0;
    const waryBonus = agility >= 1.2 ? 1 : 0;
    const ranges = [
      [1, 2], // Common: 1-2 sneaky tests
      [1, 3], // Uncommon: 1-3
      [2, 4], // Rare: 2-4
      [3, 5], // Epic: 3-5
      [4, 6], // Legendary: 4-6
    ];
    const [minN, maxN] = ranges[clamp(tier, 0, 4)];
    const rolled = minN + Math.floor(Math.random() * (maxN - minN + 1));
    return clamp(rolled + (waryBonus && Math.random() < 0.55 ? 1 : 0), 1, 6);
  }

  /** Returns true when a fish is cautiously testing/fake-nibbling the bait (not truly hooked yet). */
  isFakeBiting() {
    return this.wait.stage === 'nibbling';
  }

  /**
   * Premature hookset during a Fake Bite spooks the cautious fish away!
   */
  spookWaitingFish(waterSim) {
    const stalker = this.wait.stalkerShadow;
    const bx = this.bobber.wx;
    const by = this.bobber.wy;
    if (stalker) {
      const away = Math.atan2(stalker.wy - by, stalker.wx - bx) + (Math.random() - 0.5) * 0.7;
      stalker.angle = away;
      stalker.baseSpeed = 0.28;
      stalker.vx = Math.cos(away) * 0.28;
      stalker.vy = Math.sin(away) * 0.16;
      stalker.isStalker = false;
      stalker.scared = true;
      this.wait.stalkerShadow = null;
    }
    this.wait.stage = 'idle';
    this.wait.fakeBiteTimer = 0;
    this.wait.rolledCatch = null;
    this.bobber.tremor = 0;
    this.bobber.tilt = -0.55;
    this.bobber.dipOffset = -9;
    this.rod.castSwing = -0.82;
    this.rod.tipTwitch = 0.45;
    this.rod.targetBend = 0.34;
    this.hookset.active = true;
    this.hookset.elapsed = 0;
    this.hookset.duration = 0.34;
    this.hookset.wx = bx;
    this.hookset.wy = by;
    this.hookset.power = 0.65;
    this.hookset.isSpook = true;
    this.hookset.tipTrail = [];
    this.cameraKick.trauma = Math.max(this.cameraKick.trauma, 0.28);

    waterSim?.disturb(bx, by, 4.6, 1.45);
    this.spawnSplashParticles(bx, by, 15, 1.0);
    this.spawnRing(bx, by, 'rgba(255, 165, 110, 0.82)', 48);
    this.spawnCallout(bx, by, '💨 Giật sớm! Cá hoảng bỏ đi', '#ffb480', 1.45);
  }

  /** Drives the 3D Boat/Kayak/Motorboat freely across the lake when unanchored, with wave inertia & V-wake! */
  moveBoat(dt, dx, dy, { boatId = 'boat_wooden', hatCaptain = false, waterSim = null } = {}) {
    const b = this.boat;
    b.boatId = boatId;
    if (!b.active) return;
    const meta = BOAT_BY_ID[boatId] || BOAT_BY_ID.boat_wooden;
    const topSpeed = (meta.speed || 6.5) * (hatCaptain ? 1.1 : 1.0);
    if (b.anchored) {
      b.vx *= Math.max(0, 1 - dt * 5);
      b.vz *= Math.max(0, 1 - dt * 5);
      b.speed = Math.hypot(b.vx, b.vz);
      return;
    }
    const len = Math.hypot(dx, dy);
    if (len > 0.01) {
      const nx = dx / len;
      const nz = dy / len; // Up arrow (dy = -1) moves out onto deep lake (-Z)!
      b.vx = lerp(b.vx, nx * topSpeed, Math.min(1, dt * 4.2));
      b.vz = lerp(b.vz, nz * topSpeed, Math.min(1, dt * 4.2));
      const targetHead = Math.atan2(nx, -nz);
      b.heading = this._lerpAngle(b.heading, targetHead, Math.min(1, dt * 5.2));
    } else {
      b.vx *= Math.max(0, 1 - dt * 2.6);
      b.vz *= Math.max(0, 1 - dt * 2.6);
    }
    b.x = clamp(b.x + b.vx * dt, -18.5, 18.5);
    b.z = clamp(b.z + b.vz * dt, -19.5, -0.4);
    b.speed = Math.hypot(b.vx, b.vz);

    if (b.speed > 0.65 && waterSim) {
      b.wakeTimer -= dt;
      if (b.wakeTimer <= 0) {
        b.wakeTimer = 0.14;
        const wx = clamp(b.x / 26.0 + 0.5, 0.06, 0.94);
        const wy = clamp(1.0 - (1.8 - b.z) / 26.0, 0.08, 0.92);
        waterSim.disturb(wx, wy, 3.8, 0.85);
      }
    }
  }

  /** Heavy hooked fish physically tugs the boat across the waves during intense runs! */
  applyFishBoatDrag(dt) {
    const b = this.boat;
    if (!b.active || !this.fight.active) return;
    const w = this.fight.catchResult?.weightKg || 1;
    if (w < 4) return;
    const meta = BOAT_BY_ID[b.boatId] || BOAT_BY_ID.boat_wooden;
    const anchorHold = b.anchored ? 0.22 : 1.0;
    const pull = clamp((w / 22) * (0.45 + this.fight.tension * 0.95) * (this.fight.isSurging ? 1.7 : 1.0), 0, 2.8) * anchorHold / (meta.stability || 1);
    const ang = Number.isFinite(this.fight.angle) ? this.fight.angle : -Math.PI * 0.5;
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    b.x = clamp(b.x + dirX * pull * dt, -18.5, 18.5);
    b.z = clamp(b.z + dirZ * pull * dt, -19.5, -0.4);
  }

  /**
   * Updates WAITING phase: idle bobbing, river/tide drift, gentle player line twitching,
   * and fish approach / species-aware fake-bite sequence culminating in BITE.
   */
  updateWaiting(
    dt,
    {
      zone,
      gearStats,
      timePeriod,
      weatherMeta,
      streaks,
      isDrifting,
      waterSim,
      events,
      spotMods = null,
      rigMode = 'mid',
      skillBonuses = null,
      worldEvent = null,
      seasonId = 'spring',
      cosmicEvent = 'none',
      tackleRig = null,
      squidLampOn = false,
      pet = null,
    }
  ) {
    const rig = RIG_BY_ID[rigMode] || RIG_BY_ID.mid;
    const flt = gearStats.float || { waveDamp: 1, currentDamp: 1 };
    this.bobber.depthNorm = this.getDepthAt(this.bobber.wy, rigMode);
    this.bobber.bobPhase += dt * 3.1;
    this.bobber.dipOffset = lerp(this.bobber.dipOffset, 0, Math.min(1, dt * 6));
    this.bobber.tilt = lerp(this.bobber.tilt || 0, 0, Math.min(1, dt * 5.2));
    this.bobber.tugDirX = lerp(this.bobber.tugDirX || 0, 0, Math.min(1, dt * 5.5));
    this.bobber.tugDirY = lerp(this.bobber.tugDirY || 0, 0, Math.min(1, dt * 5.5));
    this.bobber.submergeDepth = lerp(this.bobber.submergeDepth || 0, 0, Math.min(1, dt * 7));
    this.bobber.tremor = Math.max(0, (this.bobber.tremor || 0) - dt * 2.1);
    if (this.wait.fakeBiteTimer > 0) {
      this.wait.fakeBiteTimer = Math.max(0, this.wait.fakeBiteTimer - dt);
    }

    // Sample live water surface elevation (damped smoothly by heavy Storm Floats!)
    const waveH = waterSim.sampleHeight(this.bobber.wx, this.bobber.wy);
    this.bobber.waveOffset = waveH * 7.5 * (flt.waveDamp ?? 1.0);

    // Keep dropped bobber anchored in place across all maps (no lateral current drift!)
    // Active retrieve/twitch motion only applies in Lure rig mode ("Rê Lure") while holding pointer/Space.
    const activeLureRetrieve = Boolean(isDrifting && rig.isLure);
    if (activeLureRetrieve) {
      const toShoreX = this.anglerPos.wx - this.bobber.wx;
      const toShoreY = 0.94 - this.bobber.wy;
      const len = Math.hypot(toShoreX, toShoreY) || 1;
      const driftSpeed = 0.075 * 1.45 * (gearStats.reel.retrieveSpeed || 1);
      this.bobber.wx += (toShoreX / len) * driftSpeed * dt;
      this.bobber.wy += (toShoreY / len) * driftSpeed * dt;
      // Subtle zigzag darting lure motion that triggers aggressive predator strikes!
      this.bobber.wx = clamp(this.bobber.wx + Math.sin(this.bobber.bobPhase * 3.6) * 0.032 * dt, 0.06, 0.94);
      this.bobber.depthNorm = this.getDepthAt(this.bobber.wy, rigMode);
      this.rod.targetBend = 0.22;

      // Emits attracting ripples while darting lure
      this.bobber.driftRippleTimer -= dt;
      if (this.bobber.driftRippleTimer <= 0) {
        this.bobber.driftRippleTimer = 0.15;
        waterSim.disturb(this.bobber.wx, this.bobber.wy, 3.2, 0.62);
        this.wait.twitchBonus = Math.min(3.2, this.wait.twitchBonus + 0.62);
      }

      // If retrieved all the way back to shore, transition to quick retrieve
      if (this.bobber.wy >= 0.9) {
        return { action: 'retrieve' };
      }
    } else {
      this.rod.targetBend = 0.06;
      // Subtle periodic micro-ripple from stationary bobbing float
      this.bobber.driftRippleTimer -= dt;
      if (this.bobber.driftRippleTimer <= 0) {
        this.bobber.driftRippleTimer = 0.95;
        waterSim.disturb(this.bobber.wx, this.bobber.wy, 1.9, 0.14);
      }
    }

    // Progress toward fish approach -> nibbles -> BITE (active Lure + Tackle Rig + Season + Squid Lamp boosts!)
    const seasonMeta = SEASON_BY_ID[seasonId] || { biteMult: 1, rareMult: 1 };
    const rigSpeed = (tackleRig?.biteSpeedMult || 1) * (timePeriod === 'night' ? 1 + (tackleRig?.nightBonus || 0) : 1);
    const activeRate = (1 + (activeLureRetrieve ? 0.9 : 0) + this.wait.twitchBonus * 0.2) * (seasonMeta.biteMult || 1) * rigSpeed;
    this.wait.timer += dt * activeRate;

    if (this.wait.stage === 'idle' && this.wait.timer >= this.wait.targetWait) {
      const inHotspot = isInEventHotspot(worldEvent, zone.id, this.bobber.wx, this.bobber.wy);
      const boatMetrics = computeBoatOffshoreMetrics(this.boat);
      const totalRarityMult =
        (weatherMeta?.rarityBoost || 1) *
        (zone.rarityBoost || 1) *
        (spotMods?.rarityMult || 1) *
        (seasonMeta.rareMult || 1) *
        boatMetrics.rareMult *
        (1 + (tackleRig?.rareBonus || 0) + (timePeriod === 'night' ? (tackleRig?.nightBonus || 0) * 0.5 : 0));

      let rolled;
      // Night Squid Spotlight attracts luminous Squid & Blue-Ringed Octopus straight into the light cone!
      if (squidLampOn && (timePeriod === 'night' || timePeriod === 'dusk') && Math.random() < 0.26) {
        const sp = NIGHT_SQUID_SPECIES[Math.random() < 0.68 ? 0 : 1];
        const sizeP = 0.2 + Math.random() * 0.78;
        const sizeCm = Math.round(sp.sizeRange[0] + (sp.sizeRange[1] - sp.sizeRange[0]) * sizeP);
        const weightKg = Number((sp.weightRange[0] + (sp.weightRange[1] - sp.weightRange[0]) * sizeP).toFixed(2));
        rolled = {
          fish: sp,
          sizeCm,
          weightKg,
          sizePercentile: sizeP,
          isTrophy: sizeP > 0.85,
          valueCoins: Math.round(sp.baseValue * (0.8 + sizeP * 0.7)),
          valueXp: Math.round(sp.baseXp * (0.85 + sizeP * 0.5)),
        };
      } else {
        // Roll the actual fish / Named Boss / Sunken Treasure using Fair Conditional Bucket RNG
        rolled = FairFishingRNG.rollCatch({
          zoneId: zone.id,
          depthNorm: clamp(this.bobber.depthNorm + boatMetrics.offshoreDepth * 0.22, 0.05, 1.0),
          timePeriod,
          weatherId: weatherMeta?.id || 'clear',
          weatherMeta: {
            ...weatherMeta,
            rarityBoost: totalRarityMult,
          },
          baitTier: gearStats.bait,
          floatTier: gearStats.float,
          streaks,
          nest: this.findNestAt(this.bobber.wx, this.bobber.wy),
          lureActive: rig.isLure && (isDrifting || this.wait.twitchBonus >= 0.6),
          skillLuckBoost: (skillBonuses?.luckBoost || 0) + (pet?.id === 'pet_otter' ? 0.18 : 0),
          rigMode,
          worldEvent,
          inHotspot,
        });
      }

      // Roll Rare Mutant Variant (Albino / Golden / Blood Moon!) — massive value & XP multiplier!
      const variant = rollFishMutation({
        cosmicEvent,
        seasonId,
        rarity: rolled.fish?.rarity,
        isBoss: Boolean(rolled.isBoss),
        isJunk: Boolean(rolled.fish?.isJunk),
        isTreasure: Boolean(rolled.isTreasure),
      });
      if (variant && MUTANT_VARIANTS[variant]) {
        const mv = MUTANT_VARIANTS[variant];
        rolled.variant = variant;
        rolled.valueCoins = Math.round((rolled.valueCoins || 20) * mv.valueMult);
        rolled.valueXp = Math.round((rolled.valueXp || 15) * mv.xpMult);
      }

      this.wait.rolledCatch = rolled;
      const rawFakeCount = this.computeFakeBiteCount(rolled.fish);
      const fakeReduce = tackleRig?.fakeBiteReduction || 0;
      const fakeCount = fakeReduce > 0 && rawFakeCount > 0 ? Math.max(0, Math.round(rawFakeCount * (1 - fakeReduce))) : rawFakeCount;
      this.wait.nibblesLeft = fakeCount;
      this.wait.nibblesTotal = fakeCount;
      this.wait.stage = 'approaching';

      // Companion Pet alerts the player early when a Rare/Epic/Legendary/Boss/Mutant fish approaches!
      const isSpecial =
        Boolean(rolled.isBoss || rolled.variant) ||
        ['rare', 'epic', 'legendary'].includes(String(rolled.fish?.rarity || '').toLowerCase());
      if (pet && pet.id !== 'pet_none' && isSpecial) {
        const alertMsg = rolled.variant
          ? `${pet.icon} CÁ ĐỘT BIẾN ${MUTANT_VARIANTS[rolled.variant].name.toUpperCase()}!`
          : rolled.isBoss
          ? `${pet.icon} CẢNH BÁO THỦY QUÁI!`
          : `${pet.icon} Cá hiếm đang tới!`;
        this.petCue = { text: alertMsg, timer: 3.4, alertLevel: 1.0 };
        events.onPetAlert?.(pet, rolled);
      }

      // Create or hijack an underwater fish shadow matching this exact fish!
      const shadow = this._spawnStalkerShadow(rolled);
      this.shadows.push(shadow);
      this.wait.stalkerShadow = shadow;
    } else if (this.wait.stage === 'approaching') {
      const stalker = this.wait.stalkerShadow;
      if (stalker) {
        const dx = this.bobber.wx - stalker.wx;
        const dy = this.bobber.wy - stalker.wy;
        const dist = Math.hypot(dx, dy);
        const desiredAngle = Math.atan2(dy, dx);
        stalker.angle = this._lerpAngle(stalker.angle, desiredAngle, Math.min(1, dt * 4.2));
        const approachSpeed = clamp(0.055 + dist * 0.35, 0.045, 0.14);
        stalker.vx = Math.cos(stalker.angle) * approachSpeed;
        stalker.vy = Math.sin(stalker.angle) * approachSpeed;
        stalker.wx += stalker.vx * dt;
        stalker.wy += stalker.vy * dt;
        stalker.swimPhase += dt * (6 + approachSpeed * 32);

        if (dist < 0.036) {
          this.wait.stage = 'nibbling';
          this.wait.nibbleCooldown = 0.28;
        }
      }
    } else if (this.wait.stage === 'nibbling') {
      const stalker = this.wait.stalkerShadow;
      if (stalker) {
        // Visibly dart in to peck/pull the bait, then back off slightly between nibbles!
        const angleToBobber = Math.atan2(this.bobber.wy - stalker.wy, this.bobber.wx - stalker.wx);
        stalker.angle = this._lerpAngle(stalker.angle, angleToBobber, Math.min(1, dt * 6.5));
        const peckDist = this.bobber.tremor > 0.25 ? 0.008 : 0.032;
        stalker.wx = lerp(stalker.wx, this.bobber.wx - Math.cos(stalker.angle) * peckDist, Math.min(1, dt * 5.5));
        stalker.wy = lerp(stalker.wy, this.bobber.wy - Math.sin(stalker.angle) * peckDist, Math.min(1, dt * 5.5));
        stalker.swimPhase += dt * (this.bobber.tremor > 0.25 ? 18 : 9);
      }

      this.wait.nibbleCooldown -= dt;
      if (this.wait.nibbleCooldown <= 0) {
        if (this.wait.nibblesLeft > 0) {
          this.wait.nibblesLeft -= 1;
          this.wait.nibblesTaken = (this.wait.nibblesTaken || 0) + 1;
          const maxNib = Number.isFinite(this.wait.maxNibbles)
            ? this.wait.maxNibbles
            : gearStats.bait?.maxNibbles ?? (gearStats.bait?.kind === 'reusable' ? Infinity : 5);
          const tier = RARITY_META[this.wait.rolledCatch?.fish?.rarity]?.tierIndex ?? 0;

          // Real-life Bait Stripping: too many nibbles strip soft/consumable bait right off the hook!
          if (Number.isFinite(maxNib) && this.wait.nibblesTaken >= maxNib) {
            if (stalker) {
              const away = Math.atan2(stalker.wy - this.bobber.wy, stalker.wx - this.bobber.wx) + (Math.random() - 0.5) * 0.6;
              stalker.angle = away;
              stalker.baseSpeed = 0.22;
              stalker.vx = Math.cos(away) * 0.22;
              stalker.vy = Math.sin(away) * 0.14;
              stalker.isStalker = false;
              stalker.scared = true;
              this.wait.stalkerShadow = null;
            }
            this.wait.stage = 'idle';
            this.wait.fakeBiteTimer = 0;
            this.wait.rolledCatch = null;
            this.wait.baitLost = true;
            this.bobber.tremor = 0;
            this.bobber.dipOffset = -5; // Bare hook pops buoyantly upward!
            waterSim.disturb(this.bobber.wx, this.bobber.wy, 3.6, 1.05);
            this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(251, 191, 36, 0.85)', 42);
            this.spawnCallout(this.bobber.wx, this.bobber.wy, '🪱 Cá rỉa sạch mồi!', '#fbbf24', 1.65);
            events.onBaitLost?.(gearStats.bait, this.wait.nibblesTaken);
            return { action: 'bait_lost', bait: gearStats.bait, nibblesTaken: this.wait.nibblesTaken };
          }

          // Tricky irregular fake-bite cadence (0.52s .. 1.85s) so you must stay sharp!
          this.wait.nibbleCooldown = 0.52 + Math.random() * (0.85 + tier * 0.12);
          this.wait.fakeBiteTimer = 0.88;
          // Lifelike bait tug: bobber tilts sharply, dips & sends elastic micro-twitch up to rod tip!
          const tugSign = stalker ? Math.sign(stalker.wx - this.bobber.wx) || (Math.random() > 0.5 ? 1 : -1) : Math.random() > 0.5 ? 1 : -1;
          this.bobber.dipOffset = 6.2 + Math.random() * 2.8;
          this.bobber.tilt = tugSign * (0.42 + Math.random() * 0.26);
          this.bobber.tugDirX = tugSign * (0.7 + Math.random() * 0.35);
          this.bobber.tugDirY = 0.25 + Math.random() * 0.35;
          this.bobber.tremor = 1.0;
          this.rod.tipTwitch = Math.max(this.rod.tipTwitch || 0, 0.28 + Math.random() * 0.16);
          waterSim.disturb(this.bobber.wx, this.bobber.wy, 3.2, 0.72);
          this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(215, 245, 255, 0.65)', 28);
          this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(255, 232, 165, 0.45)', 16);
          this.spawnSplashParticles(this.bobber.wx, this.bobber.wy, 4, 0.48);
          events.onNibble?.(this.wait.rolledCatch?.fish);
        } else {
          // Real-life sneaky nibbler: ~20% chance on finite bait a nibbler leaves after stealing bites (keeping wear on bait!)
          const maxNib = this.wait.maxNibbles ?? Infinity;
          const isSpecial = Boolean(this.wait.rolledCatch?.isBoss || this.wait.rolledCatch?.isTreasure || this.wait.rolledCatch?.fish?.isJunk);
          if (
            !isSpecial &&
            Number.isFinite(maxNib) &&
            this.wait.nibblesTaken > 0 &&
            this.wait.nibblesTaken < maxNib &&
            Math.random() < 0.2
          ) {
            if (stalker) {
              stalker.isStalker = false;
              stalker.scared = true;
              this.wait.stalkerShadow = null;
            }
            this.wait.stage = 'idle';
            this.wait.rolledCatch = null;
            this.wait.fakeBiteTimer = 0;
            this.wait.timer = this.wait.targetWait * 0.45; // Next fish arrives sooner around disturbed bait!
            this.bobber.tremor = 0;
            this.spawnCallout(this.bobber.wx, this.bobber.wy, `~ Cá rỉa xong bỏ đi (mồi ${this.wait.nibblesTaken}/${maxNib})`, '#fde68a', 1.35);
            return { action: 'none' };
          }
          // REAL STRIKE! Transition to BITE!
          this.wait.fakeBiteTimer = 0;
          this.bobber.tremor = 0;
          return { action: 'bite', catchResult: this.wait.rolledCatch };
        }
      }
    }

    return { action: 'none' };
  }

  _spawnStalkerShadow(rolled) {
    const fish = rolled.fish;
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.16 + Math.random() * 0.12;
    const wx = clamp(this.bobber.wx + Math.cos(angle) * dist, 0.04, 0.96);
    const wy = clamp(this.bobber.wy + Math.sin(angle) * dist, 0.06, 0.88);
    const sizeScale = fish.isJunk
      ? 0.55
      : clamp(0.55 + Math.log10(Math.max(12, rolled.sizeCm)) * 0.65, 0.65, 2.35);

    return {
      id: 'stalker_' + Math.random().toString(36).slice(2),
      species: fish,
      silhouette: fish.silhouette,
      wx,
      wy,
      vx: 0,
      vy: 0,
      angle: Math.atan2(this.bobber.wy - wy, this.bobber.wx - wx),
      baseSpeed: 0.07,
      sizeScale,
      swimPhase: 0,
      turnTimer: 99,
      depthAlpha: 0.56,
      isStalker: true,
      scared: false,
    };
  }

  enterBite(catchResult, gearStats, streaks, waterSim, skillBonuses = null) {
    const fp = catchResult.fish.fightProfile;
    const D = FISHING_DIFFICULTY;
    const failMercy = (streaks?.failStreak || 0) >= 3 ? 0.12 : 0;
    const skillHook = (skillBonuses?.hookWindowBonus || 0) * 0.75;
    const floatHook = (gearStats.float?.hookBonus || 0) * 0.8;
    const rodHook = (gearStats.rod.hookBonus || 0) * 0.75;
    this.bite.windowDuration = clamp(
      fp.hookWindow * D.hookWindowMult + rodHook + floatHook + failMercy + skillHook,
      D.hookWindowMin,
      D.hookWindowMax
    );
    this.bite.timer = 0;
    this.bite.rippleTimer = 0;
    const strikeAng = Math.random() * Math.PI * 2;
    this.bite.plungeDirX = Math.cos(strikeAng) || 1;
    this.bite.plungeDirY = Math.sin(strikeAng) * 0.5 - 0.2;
    this.bite.plungeOffset = 0;
    this.bite.impactFlash = 1.0;

    this.bobber.submerged = true;
    this.bobber.submergeDepth = 1.0;
    this.bobber.dipOffset = 18;
    this.bobber.tilt = Math.sign(this.bite.plungeDirX || 1) * 0.95;
    this.rod.targetBend = 0.62;
    this.rod.tipTwitch = 0.58;
    this.rod.vibration = 0.65;
    this.cameraKick.trauma = Math.max(this.cameraKick.trauma, 0.52);

    // Dramatic bite splash crown & expanding shockwave rings
    waterSim.disturb(this.bobber.wx, this.bobber.wy, 6.6, 2.9);
    this.spawnSplashParticles(this.bobber.wx, this.bobber.wy, 24, 1.38);
    this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(255, 224, 118, 0.95)', 78);
    this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(255, 255, 255, 0.9)', 54);
    this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(125, 232, 255, 0.78)', 36);
  }

  updateBite(dt, waterSim) {
    this.bite.timer += dt;
    this.bite.impactFlash = Math.max(0, (this.bite.impactFlash || 0) - dt * 3.4);
    this.bite.plungeOffset = Math.min(1, this.bite.timer * 2.4);
    // Rhythmic downward strike yanks on the rod tip while fish thrashes underwater!
    this.rod.targetBend = 0.56 + Math.sin(this.bite.timer * 26) * 0.14;
    this.rod.vibration = 0.55 + Math.abs(Math.sin(this.bite.timer * 22)) * 0.25;

    this.bite.rippleTimer -= dt;
    if (this.bite.rippleTimer <= 0) {
      this.bite.rippleTimer = 0.16;
      waterSim.disturb(this.bobber.wx, this.bobber.wy, 4.8, 1.65);
      this.spawnSplashParticles(this.bobber.wx, this.bobber.wy, 7, 0.85);
      this.spawnRing(this.bobber.wx, this.bobber.wy, 'rgba(235, 250, 255, 0.72)', 46);
    }

    // Keep stalker violently thrashing & lunging beneath plunging bobber
    if (this.wait.stalkerShadow) {
      this.wait.stalkerShadow.wx = this.bobber.wx + this.bite.plungeDirX * 0.014 * this.bite.plungeOffset + Math.sin(this.bite.timer * 34) * 0.012;
      this.wait.stalkerShadow.wy = this.bobber.wy + this.bite.plungeDirY * 0.01 * this.bite.plungeOffset + Math.cos(this.bite.timer * 29) * 0.009;
      this.wait.stalkerShadow.angle += Math.sin(this.bite.timer * 24) * dt * 8;
      this.wait.stalkerShadow.swimPhase += dt * 30;
    }

    if (this.bite.timer >= this.bite.windowDuration) {
      // Missed the hookset window!
      if (this.wait.stalkerShadow) {
        this.wait.stalkerShadow.isStalker = false;
        this.wait.stalkerShadow.scared = true;
        this.wait.stalkerShadow = null;
      }
      this.bobber.submerged = false;
      this.bobber.submergeDepth = 0;
      this.rod.vibration = 0;
      return { expired: true };
    }
    return { expired: false, progress: this.bite.timer / this.bite.windowDuration };
  }

  /**
   * Transitions from BITE into the physical REELING Threshold Fight.
   */
  enterReeling(catchResult, gearStats, waterSim) {
    // Remove stalker shadow since fight fish entity now renders directly
    if (this.wait.stalkerShadow) {
      this.shadows = this.shadows.filter((s) => s !== this.wait.stalkerShadow);
      this.wait.stalkerShadow = null;
    }

    const fish = catchResult.fish;
    const fp = fish.fightProfile;
    // Slight weight scaling so trophy fish put up a noticeably tougher fight
    const sizeFactor = 0.88 + catchResult.sizePercentile * 0.28;

    this.fight.active = true;
    this.fight.catchResult = catchResult;
    this.fight.wx = this.bobber.wx;
    this.fight.wy = clamp(this.bobber.wy, 0.12, 0.76);
    this.fight.vx = (Math.random() > 0.5 ? 1 : -1) * 0.06;
    this.fight.vy = -0.05;
    this.fight.angle = Math.atan2(this.fight.vy, this.fight.vx);
    this.fight.swimPhase = 0;

    const D = FISHING_DIFFICULTY;
    this.fight.maxStamina = fp.stamina * sizeFactor * D.staminaMult;
    this.fight.stamina = 1.0;
    this.fight.tension = 0.34;
    this.fight.overloadTimer = 0;
    this.fight.overloadGrace = gearStats.line.overloadGrace * D.overloadGraceMult;
    this.fight.isSurging = false;
    this.fight.surgeTimer = 0;
    this.fight.surgeCooldown = fp.surgeFreq > 0 ? 0.72 + Math.random() * 0.88 : 999;
    this.fight.surgeAngle = -Math.PI * 0.5;
    this.fight.runTimer = 0.9;
    this.fight.runAngle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.4;
    this.fight.splashTimer = 0;
    this.fight.fightElapsed = 0;
    this.fight.spoolOutTimer = 0;
    this.fight.slackTimer = 0;
    this.fight.shorePanicDone = false;
    this.fight.isReeling = false;
    this.fight.rodSteer = 0;
    this.fight.peakTension = 0.34;
    this.fight.wakeTrail = [{ wx: this.fight.wx, wy: this.fight.wy, vx: this.fight.vx, vy: this.fight.vy, age: 0, maxAge: 0.85, surging: true }];
    this.fight.wakeTimer = 0;
    this.fight.headShake = 1.0;
    this.fight.breach = {
      active: false,
      elapsed: 0,
      duration: 0.82,
      height: 0.22,
      dir: Math.random() > 0.5 ? 1 : -1,
      cooldown: 0.4,
    };

    // Reset Rhythm Input state with species-calibrated first cadence
    const r = this.fight.rhythm;
    r.active = false;
    r.cooldown = fish.isJunk ? 999 : 1.7 + Math.random() * 0.9;
    r.progress = 0;
    r.combo = 0;
    r.lastResult = null;
    r.resultTimer = 0;

    // Trigger explosive Hookset ("Giật phao") rod-whip & splash geyser!
    this.hookset.active = true;
    this.hookset.elapsed = 0;
    this.hookset.duration = 0.48;
    this.hookset.wx = this.fight.wx;
    this.hookset.wy = this.fight.wy;
    this.hookset.power = clamp(0.8 + fp.strength * 0.34, 0.85, 1.38);
    this.hookset.dir = Math.sign(this.fight.vx) || 1;
    this.hookset.isSpook = false;
    this.hookset.tipTrail = [];

    this.rod.castSwing = -1.18;
    this.rod.targetBend = 0.96;
    this.rod.tipTwitch = 0.72;
    this.rod.vibration = 0.88;
    this.cameraKick.trauma = Math.max(this.cameraKick.trauma, 0.72);

    this.bobber.submerged = true;
    waterSim.disturb(this.fight.wx, this.fight.wy, 7.2, 3.1);
    this.spawnSplashParticles(this.fight.wx, this.fight.wy, 28, 1.48);
    this.spawnRing(this.fight.wx, this.fight.wy, 'rgba(255, 224, 102, 0.95)', 82);
    this.spawnRing(this.fight.wx, this.fight.wy, 'rgba(125, 238, 255, 0.88)', 58);
    this.spawnRing(this.fight.wx, this.fight.wy, 'rgba(255, 255, 255, 0.92)', 38);
    if (!fish.isJunk) {
      this.spawnCallout(this.fight.wx, this.fight.wy, '⚡ GIẬT DÍNH!', '#ffe066', 0.95);
    }
  }

  /**
   * Computes species-specific Rhythm Input target zone width, center & closing speed.
   * Common species = forgiving wide zone; Rare/Epic/Legendary & agile zigzag fish = tighter, quicker beats!
   */
  getSpeciesRhythmProfile(fish, skillBonuses = null) {
    const tier = RARITY_META[fish?.rarity]?.tierIndex ?? 0;
    const fp = fish?.fightProfile || { agility: 1.0, runStyle: 'steady' };
    const agility = fp.agility || 1.0;

    const skillZone = (skillBonuses?.rhythmZoneBonus || 0) * 0.8;
    const zoneWidth = clamp(0.2 - tier * 0.028 - (agility - 1.0) * 0.025 + skillZone, 0.07, 0.25);
    const duration = clamp(1.1 - tier * 0.095 - (agility - 1.0) * 0.085, 0.62, 1.18);

    let baseCenter = 0.75;
    let jitter = 0.04;
    if (fp.runStyle === 'zigzag') {
      baseCenter = 0.67;
      jitter = 0.06;
    } else if (fp.runStyle === 'deep_pull') {
      baseCenter = 0.80;
      jitter = 0.05;
    } else if (fp.runStyle === 'sweeping') {
      baseCenter = 0.72;
      jitter = 0.07;
    }
    const center = clamp(baseCenter + (Math.random() - 0.5) * 2 * jitter, 0.56, 0.86);
    const zoneStart = clamp(center - zoneWidth * 0.5, 0.38, 0.86);
    const zoneEnd = clamp(center + zoneWidth * 0.5, zoneStart + 0.10, 0.96);
    const perfectHalf = Math.max(0.025, (zoneEnd - zoneStart) * 0.19);
    const mid = (zoneStart + zoneEnd) * 0.5;
    return {
      duration,
      zoneWidth: zoneEnd - zoneStart,
      zoneStart,
      zoneEnd,
      perfectStart: mid - perfectHalf,
      perfectEnd: mid + perfectHalf,
    };
  }

  _spawnRhythmPrompt(fish, skillBonuses = null) {
    const r = this.fight.rhythm;
    const prof = this.getSpeciesRhythmProfile(fish, skillBonuses);
    r.active = true;
    r.progress = 0;
    r.duration = prof.duration;
    r.zoneStart = prof.zoneStart;
    r.zoneEnd = prof.zoneEnd;
    r.perfectStart = prof.perfectStart;
    r.perfectEnd = prof.perfectEnd;
    r.lastResult = null;
    r.resultTimer = 0;
  }

  /**
   * Evaluates a player Rhythm Input press during REELING:
   * - PERFECT / GOOD inside the species target band triggers a power burst pull, drains stamina & relieves tension!
   * - MISS outside the target band gives a mild tension hiccup & resets combo.
   */
  triggerRhythmBeat(gearStats, waterSim, skillBonuses = null) {
    const f = this.fight;
    const r = f.rhythm;
    if (!f.active || !r.active) return { status: 'inactive' };

    const p = r.progress;
    const isPerfect = p >= r.perfectStart && p <= r.perfectEnd;
    const isGood = !isPerfect && p >= r.zoneStart && p <= r.zoneEnd;

    r.active = false;
    r.cooldown = 2.4 + Math.random() * 1.4;

    const shoreX = clamp(this.anglerPos.wx + f.rodSteer * 0.14, 0.08, 0.92);
    const shoreY = 0.96;
    const dx = shoreX - f.wx;
    const dy = shoreY - f.wy;
    const dist = Math.hypot(dx, dy) || 0.01;
    const dirX = dx / dist;
    const dirY = dy / dist;

    if (isPerfect || isGood) {
      r.combo += 1;
      r.lastResult = isPerfect ? 'perfect' : 'good';
      r.resultTimer = 0.85;

      const powerMult = skillBonuses?.rhythmPowerMult || 1.0;
      const reelMult = clamp(gearStats?.reel?.reelPower || 1.0, 0.85, 1.5);
      const comboBonus = Math.min(r.combo - 1, 3) * 0.011;
      const pullGain = ((isPerfect ? 0.052 : 0.032) * (0.85 + reelMult * 0.2) + comboBonus) * powerMult;
      const velBurst = (isPerfect ? 0.22 : 0.13) * powerMult;

      f.wx = clamp(f.wx + dirX * pullGain * 0.75, 0.05, 0.95);
      f.wy = clamp(f.wy + dirY * pullGain, 0.03, 0.86);
      f.vx += dirX * velBurst;
      f.vy += dirY * velBurst;
      f.stamina = Math.max(0, f.stamina - (isPerfect ? 0.13 : 0.075) * powerMult);
      f.tension = Math.max(0.16, f.tension - (isPerfect ? 0.12 : 0.065));
      this.rod.castSwing = -0.35;

      waterSim?.disturb(f.wx, f.wy, isPerfect ? 5.5 : 4.3, isPerfect ? 2.1 : 1.45);
      this.spawnSplashParticles(f.wx, f.wy, isPerfect ? 18 : 11, isPerfect ? 1.2 : 0.9);
      this.spawnRing(
        f.wx,
        f.wy,
        isPerfect ? 'rgba(255, 218, 92, 0.95)' : 'rgba(94, 242, 208, 0.9)',
        isPerfect ? 64 : 48
      );
      const comboTag = r.combo >= 2 ? ` ×${r.combo}` : '';
      this.spawnCallout(
        f.wx,
        f.wy,
        isPerfect ? `⚡ BỨT TỐC HOÀN HẢO!${comboTag}` : `✨ ĐÚNG NHỊP!${comboTag}`,
        isPerfect ? '#ffe066' : '#5eead4',
        1.15
      );
      return { status: r.lastResult, combo: r.combo };
    }

    r.combo = 0;
    r.lastResult = 'miss';
    r.resultTimer = 0.65;
    // Hardcore Rhythm miss: sharp tension spike & fish darts back outward!
    f.tension = Math.min(1.02, f.tension + 0.16);
    f.vy -= 0.11;
    this.spawnCallout(f.wx, f.wy, '✗ Lệch nhịp! Cá vùng mạnh', '#ff7b89', 0.95);
    return { status: 'miss', combo: 0 };
  }

  /**
   * Computes whether the currently hooked fish is close enough to scoop with the landing net (F).
   */
  getNetScoopInfo(gearStats) {
    const net = gearStats?.net || { netSize: 0, capacityKg: 5, id: 'net_none' };
    const netSize = net.netSize || 0;
    const reachWy = clamp(0.8 - netSize * 0.16, 0.62, 0.8);
    const reachX = 0.34 + netSize * 0.14;
    if (!this.fight.active) {
      return { inRange: false, reachWy, reachX, needWalkDir: 0, hasNet: netSize > 0, netSize };
    }
    const dx = this.fight.wx - this.anglerPos.wx;
    const nearShore = this.fight.wy >= reachWy;
    const nearX = Math.abs(dx) <= reachX;
    return {
      inRange: nearShore && nearX,
      nearShore,
      nearX,
      reachWy,
      reachX,
      dx,
      needWalkDir: nearShore && !nearX ? Math.sign(dx) : 0,
      hasNet: netSize > 0,
      netSize,
    };
  }

  /**
   * Actively swings the landing net out into the water (F key / on-screen button).
   * - During REELING in range: scoops the fish cleanly out of the water!
   * - During REELING out of range: swings toward fish & splashes without losing the fish.
   * - During IDLE/WAITING: lets the player test/swing their equipped net into the water!
   */
  triggerNetScoop(gearStats, waterSim, state) {
    const na = this.netAction;
    if (na.active || na.cooldown > 0) return { status: 'cooldown' };

    const net = gearStats?.net || { netSize: 0, id: 'net_none' };
    const info = this.getNetScoopInfo(gearStats);

    if (state !== GAME_STATES.REELING) {
      if (!info.hasNet) return { status: 'no_net_idle' };
      na.active = true;
      na.elapsed = 0;
      na.duration = 0.42;
      na.cooldown = 0.55;
      na.caughtPending = false;
      na.calmScoop = false;
      na.netSize = info.netSize;
      na.netId = net.id;
      na.targetWx = clamp(this.anglerPos.wx + clamp((this.aim.wx - this.anglerPos.wx) * 0.45, -0.18, 0.18), 0.12, 0.88);
      na.targetWy = clamp(0.82 - info.netSize * 0.1, 0.68, 0.84);
      waterSim?.disturb(na.targetWx, na.targetWy, 4.0, 1.15);
      this.spawnSplashParticles(na.targetWx, na.targetWy, 9, 0.8);
      this.spawnRing(na.targetWx, na.targetWy, 'rgba(130, 245, 225, 0.72)', 44);
      return { status: 'practice' };
    }

    const f = this.fight;
    na.active = true;
    na.elapsed = 0;
    na.duration = 0.44;
    na.cooldown = 0.52;
    na.netSize = info.netSize;
    na.netId = net.id;

    if (info.inRange) {
      na.targetWx = f.wx;
      na.targetWy = f.wy;
      na.caughtPending = true;
      na.calmScoop = !f.isSurging || f.stamina < 0.35;
      waterSim?.disturb(f.wx, f.wy, 5.2, 1.8);
      this.spawnSplashParticles(f.wx, f.wy, 16, 1.15);
      this.spawnRing(f.wx, f.wy, 'rgba(94, 242, 208, 0.92)', 58);
      return { status: 'scooping', calmScoop: na.calmScoop };
    }

    // Swung while fish is still slightly too far out
    const dirX = clamp(f.wx - this.anglerPos.wx, -info.reachX * 0.8, info.reachX * 0.8);
    na.targetWx = clamp(this.anglerPos.wx + dirX, 0.1, 0.9);
    na.targetWy = clamp(Math.max(f.wy, info.reachWy), 0.64, 0.86);
    na.caughtPending = false;
    na.calmScoop = false;
    waterSim?.disturb(na.targetWx, na.targetWy, 3.8, 1.0);
    this.spawnSplashParticles(na.targetWx, na.targetWy, 8, 0.75);
    this.spawnRing(na.targetWx, na.targetWy, 'rgba(255, 215, 130, 0.65)', 38);
    return { status: 'too_far', needWalkDir: info.needWalkDir, wyTooFar: f.wy < info.reachWy };
  }

  /**
   * Simulates the physical Threshold Fight (inertia + water drag + line tension + stamina + surges).
   */
  updateReeling(dt, { gearStats, zone, weatherMeta = null, isReeling, steerInput, waterSim, events, skillBonuses = null }) {
    const f = this.fight;
    const na = this.netAction;

    // If player actively scooped the fish in range, complete landing at scoop apex!
    if (na.active && na.caughtPending) {
      na.elapsed += dt;
      f.vx *= Math.max(0, 1 - dt * 10);
      f.vy *= Math.max(0, 1 - dt * 10);
      na.targetWx = f.wx;
      na.targetWy = f.wy;
      if (na.elapsed >= na.duration * 0.56) {
        const calmScoop = na.calmScoop;
        na.caughtPending = false;
        f.active = false;
        this.bobber.active = false;
        this.rod.targetBend = 0.08;
        this.rod.vibration = 0;
        waterSim.disturb(f.wx, f.wy, 5.8, 2.1);
        this.spawnSplashParticles(f.wx, f.wy, 22, 1.35);
        return { outcome: 'caught', catchResult: f.catchResult, scooped: true, calmScoop };
      }
      return { outcome: 'fighting' };
    }

    const fish = f.catchResult.fish;
    const fp = fish.fightProfile;
    const sizeFactor = 0.88 + f.catchResult.sizePercentile * 0.28;

    f.fightElapsed += dt;
    f.isReeling = isReeling;
    f.rodSteer = lerp(f.rodSteer, clamp(steerInput || 0, -1, 1), Math.min(1, dt * 8));

    // Anchor point (angler's live position on shore + mouse rod steering)
    const shoreX = clamp(this.anglerPos.wx + f.rodSteer * 0.14, 0.08, 0.92);
    const shoreY = 0.96;
    const toShoreX = shoreX - f.wx;
    const toShoreY = shoreY - f.wy;
    const distToShore = Math.hypot(toShoreX, toShoreY) || 0.01;
    const dirShoreX = toShoreX / distToShore;
    const dirShoreY = toShoreY / distToShore;

    // 1. Surge state machine (fiercer, more frequent & longer thrashing bursts!)
    const D = FISHING_DIFFICULTY;
    if (fp.surgeFreq > 0 && !fish.isJunk) {
      if (f.isSurging) {
        f.surgeTimer -= dt;
        // Surging consumes fish stamina gradually so surviving multiple surges truly tests skill
        f.stamina = Math.max(0, f.stamina - (dt * 6.2) / f.maxStamina);
        if (f.surgeTimer <= 0 || f.stamina <= 0.04) {
          f.isSurging = false;
          const fatigueDelay = 1 + (1 - f.stamina) * 1.15;
          f.surgeCooldown = ((1.95 / Math.max(0.18, fp.surgeFreq * D.surgeFreqMult)) * (0.62 + Math.random() * 0.62)) * fatigueDelay;
        }
      } else {
        f.surgeCooldown -= dt;
        // Real-life Shoreline Panic Surge ("hồi mã thương"): seeing the shore/net triggers a fierce last-gasp run!
        const shorePanic = !f.shorePanicDone && f.wy >= 0.72 && f.stamina > 0.14 && fp.strength >= 0.55;
        if ((f.surgeCooldown <= 0 && f.stamina > 0.09) || shorePanic) {
          if (shorePanic) {
            f.shorePanicDone = true;
            this.spawnCallout(f.wx, f.wy, '⚠️ CÁ HOẢNG SÁT BỜ!', '#fb923c', 1.1);
          }
          f.isSurging = true;
          f.surgeTimer = fp.surgeDuration * D.surgeDurationMult * (0.72 + f.stamina * 0.48) * (0.85 + Math.random() * 0.3);
          // Pick an escape heading (away or dramatic lateral dart if already near deep edge)
          const awayAngle = Math.atan2(-dirShoreY, -dirShoreX);
          if (f.wy < 0.18) {
            // Sweeping lateral run near deep horizon
            f.surgeAngle = f.wx < 0.5 ? 0.18 + Math.random() * 0.25 : Math.PI - 0.18 - Math.random() * 0.25;
          } else {
            const spread = fp.runStyle === 'deep_pull' ? 0.65 : fp.runStyle === 'sweeping' ? 1.55 : 1.2;
            f.surgeAngle = awayAngle + (Math.random() - 0.5) * spread * 2;
          }

          // Dramatic audio-visual cue when surge erupts!
          waterSim.disturb(f.wx, f.wy, 5.8, 2.3);
          this.spawnSplashParticles(f.wx, f.wy, 14, 1.15);
          this.spawnRing(f.wx, f.wy, 'rgba(255, 118, 92, 0.85)', 54);
          events.onSurgeStart?.();

          // Dramatic Fish Breach Leap ("Cá nhảy khỏi mặt nước") during surges!
          const tier = RARITY_META[fish.rarity]?.tierIndex ?? 0;
          const breachChance = tier >= 3 ? 0.85 : tier >= 2 ? 0.72 : tier >= 1 || f.catchResult.weightKg >= 0.9 ? 0.58 : 0.35;
          if (
            f.breach &&
            !f.breach.active &&
            f.breach.cooldown <= 0 &&
            Math.random() < breachChance
          ) {
            f.breach.active = true;
            f.breach.elapsed = 0;
            f.breach.duration = 0.78 + Math.min(0.24, tier * 0.05);
            f.breach.height = 0.19 + Math.min(0.11, tier * 0.025);
            f.breach.dir = f.vx >= 0 ? 1 : -1;
            f.breach.cooldown = 2.8;
            this.spawnSplashParticles(f.wx, f.wy, 22, 1.38);
            this.spawnCallout(f.wx, f.wy, '🌊 CÁ NHẢY!', '#99f6e4', 0.95);
            events.onBreachLaunch?.();
          }
        }
      }
    }

    // 1b. Update active Fish Breach arc & splash-down impact!
    if (f.breach) {
      if (f.breach.cooldown > 0) f.breach.cooldown = Math.max(0, f.breach.cooldown - dt);
      if (f.breach.active) {
        f.breach.elapsed += dt;
        if (Math.random() < 0.6) {
          this.spawnSplashParticles(f.wx, f.wy, 2, 0.65);
        }
        if (f.breach.elapsed >= f.breach.duration) {
          f.breach.active = false;
          waterSim.disturb(f.wx, f.wy, 6.4, 2.6);
          this.spawnSplashParticles(f.wx, f.wy, 24, 1.45);
          this.spawnRing(f.wx, f.wy, 'rgba(235, 250, 255, 0.92)', 72);
          this.spawnRing(f.wx, f.wy, 'rgba(130, 232, 255, 0.75)', 48);
          events.onBreachSplash?.();
        }
      }
    }

    // 2. Normal swimming intent vector
    f.runTimer -= dt;
    if (f.runTimer <= 0) {
      f.runTimer = (0.55 + Math.random() * 0.95) / Math.max(0.4, fp.agility);
      const awayAngle = Math.atan2(-dirShoreY, -dirShoreX);
      let lateral = (Math.random() - 0.5) * 2.2;
      if (fp.runStyle === 'zigzag') lateral = (Math.random() > 0.5 ? 1 : -1) * (0.95 + Math.random() * 0.5);
      if (fp.runStyle === 'deep_pull') lateral *= 0.45;
      f.runAngle = awayAngle + lateral;
    }

    // Keep fish sweeping gracefully inside horizontal & deep horizon boundaries
    if (f.wx < 0.12) f.runAngle = lerp(f.runAngle, 0.2, 0.65);
    if (f.wx > 0.88) f.runAngle = lerp(f.runAngle, Math.PI - 0.2, 0.65);
    if (f.wy < 0.14) {
      const sideAngle = f.wx < 0.5 ? 0.25 : Math.PI - 0.25;
      f.runAngle = this._lerpAngle(f.runAngle, sideAngle, 0.5);
    }

    // 3. Force computation: fish thrust + player reel pull + quadratic water drag
    const mass = clamp(0.75 + Math.log10(Math.max(1, f.catchResult.weightKg + 1)) * 1.05, 0.75, 2.8);
    const staminaScale = 0.22 + 0.78 * Math.pow(f.stamina, 0.8);
    const activeHeading = f.isSurging ? f.surgeAngle : f.runAngle;

    const baseFishThrust = fp.strength * sizeFactor * 0.22 * D.fishThrustMult * staminaScale;
    const surgeExtra = f.isSurging ? fp.surgePower * sizeFactor * 0.3 * D.surgePowerMult * (0.5 + f.stamina * 0.5) : 0;
    const totalFishThrust = fish.isJunk ? 0 : baseFishThrust + surgeExtra;

    let fx = Math.cos(activeHeading) * totalFishThrust;
    let fy = Math.sin(activeHeading) * totalFishThrust;

    // Real-life river/stream current & storm/ocean wave chop effect on fighting fish!
    const currentForce = (zone.currentFlow / 1000) * 0.72;
    const effectiveChop = (zone.waveChoppiness || 0) + (weatherMeta?.waveBoost || 0);
    const chopLoad = 1 + effectiveChop * 0.18;
    fx += currentForce;

    // Player reeling pull force along line toward shore (releasing lets strong fish strip line!)
    const spoolBrake = f.wy < 0.1 ? (0.1 - f.wy) * 1.4 * gearStats.rod.control : 0;
    const reelPull = isReeling
      ? 0.42 * D.reelPullMult * gearStats.reel.reelPower * (f.isSurging ? 0.28 : 1.0)
      : 0.045 * gearStats.rod.control + spoolBrake;

    fx += dirShoreX * reelPull;
    fy += dirShoreY * reelPull;

    // Quadratic hydrodynamic water drag opposing fish velocity
    const speed = Math.hypot(f.vx, f.vy);
    const dragCoeff = 3.2 + (fish.isJunk ? 2.5 : 0);
    const dragMag = dragCoeff * speed * (0.45 + speed * 4.8);
    if (speed > 0.0001) {
      fx -= (f.vx / speed) * dragMag;
      fy -= (f.vy / speed) * dragMag;
    }

    // Integrate 2D inertia
    f.vx += (fx / mass) * dt;
    f.vy += (fy / mass) * dt;

    // Clamp extreme velocities for numerical stability
    const maxV = 0.42;
    const newSpeed = Math.hypot(f.vx, f.vy);
    if (newSpeed > maxV) {
      f.vx = (f.vx / newSpeed) * maxV;
      f.vy = (f.vy / newSpeed) * maxV;
    }

    f.wx = clamp(f.wx + f.vx * dt, 0.05, 0.95);
    f.wy = clamp(f.wy + f.vy * dt, 0.03, 0.92);

    // Visual swim orientation follows fish heading (slightly resisting pull when dragged backward)
    const fishFacing = f.isSurging || newSpeed > 0.04 ? Math.atan2(f.vy, f.vx) : activeHeading;
    f.angle = this._lerpAngle(f.angle, fishFacing, Math.min(1, dt * 6));
    f.swimPhase += dt * (8 + (f.isSurging ? 20 : newSpeed * 42));

    // Sync bobber / splash point to fish position
    this.bobber.wx = f.wx;
    this.bobber.wy = f.wy;

    // 4. Stamina drain (rewards counter-steering & keeping firm mid-high tension!)
    const tensionWork = f.tension > 0.35 && f.tension < 0.95 ? 1.65 : 0.65;
    const steerBonus = Math.sign(f.rodSteer) === -Math.sign(f.vx) && Math.abs(f.rodSteer) > 0.2 ? 1.38 : 1.0;
    const passiveDrain = (2.1 + (isReeling ? 3.5 : 0.75) * tensionWork * steerBonus) / f.maxStamina;
    f.stamina = Math.max(0, f.stamina - passiveDrain * dt);

    // 5. Line Tension physics (hardcore Threshold Fight — blind holding snaps!)
    const lineCapacity = gearStats.line.strength * (0.62 + gearStats.rod.control * 0.38);
    // Relative velocity away from shore + water chop/current adds authentic physical strain
    const awaySpeed = Math.max(0, -(f.vx * dirShoreX + f.vy * dirShoreY));
    const fishPullLoad = ((totalFishThrust * 2.25 + awaySpeed * 2.2) * chopLoad) / lineCapacity;

    if (isReeling) {
      // Real-life "Bow to the Fish": pulling hard while fish leaps mid-air multiplies headshake shock!
      const breachMult = f.breach?.active ? D.breachReelPenalty : 1.0;
      const reelGainRate = (0.26 + fishPullLoad * 1.32) * D.tensionGainMult * breachMult * (f.isSurging ? 2.3 : 1.0);
      // Only slight relief against tiny fish well below gear capacity
      const calmRelief = !f.isSurging && !f.breach?.active && fp.strength <= lineCapacity * 0.45 ? 0.78 : 1.0;
      f.tension += reelGainRate * calmRelief * dt;
    } else {
      // Releasing drops tension deliberately; surging fish still keeps strong line strain
      const targetRestTension = f.isSurging ? clamp(fishPullLoad * 0.68, 0.3, 0.8) : 0.12;
      const coolSpeed = (0.72 * D.tensionCoolMult * gearStats.reel.coolRate) / (f.isSurging ? 1.42 : 1.0);
      if (f.tension > targetRestTension) {
        f.tension = Math.max(targetRestTension, f.tension - coolSpeed * dt);
      } else {
        f.tension = lerp(f.tension, targetRestTension, Math.min(1, dt * 3));
      }
    }

    f.tension = clamp(f.tension, 0.04, 1.3);
    f.peakTension = Math.max(f.peakTension || 0, f.tension);

    // 6. Overload grace timer & snap detection (tighter real-life margin!)
    if (f.tension >= 0.95) {
      f.overloadTimer += dt * (1 + (f.tension - 0.95) * 4.0);
      if (f.overloadTimer >= f.overloadGrace) {
        f.active = false;
        this.bobber.active = false;
        this.rod.targetBend = 0;
        this.spawnSplashParticles(f.wx, f.wy, 12, 0.9);
        return { outcome: 'snapped', catchResult: f.catchResult };
      }
    } else {
      f.overloadTimer = Math.max(0, f.overloadTimer - dt * 0.5);
    }

    // 6b. Real-life Slack-Line Spit-Hook ("Dây chùng cá lắc đầu tuột lưỡi"):
    // If player leaves the line completely slack while fish isn't exhausted, it shakes the hook free!
    if (!fish.isJunk && !isReeling && !f.isSurging && f.tension < 0.17 && f.stamina > 0.14) {
      f.slackTimer = (f.slackTimer || 0) + dt;
      if (f.slackTimer >= D.slackEscapeSeconds) {
        f.active = false;
        this.bobber.active = false;
        this.rod.targetBend = 0;
        this.spawnSplashParticles(f.wx, f.wy, 10, 0.85);
        return { outcome: 'escaped', reason: 'slack', catchResult: f.catchResult };
      }
    } else {
      f.slackTimer = Math.max(0, (f.slackTimer || 0) - dt * 2.4);
    }

    // 7. Continuous ripples, V-wake trail & directional rooster-tail spray during battle!
    f.wakeTimer = (f.wakeTimer || 0) - dt;
    if (f.wakeTimer <= 0) {
      f.wakeTimer = f.isSurging ? 0.032 : 0.052;
      if (!Array.isArray(f.wakeTrail)) f.wakeTrail = [];
      f.wakeTrail.push({
        wx: f.wx,
        wy: f.wy,
        vx: f.vx,
        vy: f.vy,
        age: 0,
        maxAge: f.isSurging ? 0.95 : 0.72,
        surging: f.isSurging,
      });
      if (f.wakeTrail.length > 20) f.wakeTrail.shift();
    }

    f.splashTimer -= dt;
    const rippleInterval = f.isSurging ? 0.065 : newSpeed > 0.09 ? 0.11 : 0.16;
    if (f.splashTimer <= 0) {
      f.splashTimer = rippleInterval;
      waterSim.disturb(f.wx, f.wy, f.isSurging ? 5.2 : 3.4, f.isSurging ? 1.95 : 0.84);
      if (f.isSurging || newSpeed > 0.075 || (isReeling && Math.random() < 0.5)) {
        // Directional rooster-tail water spray kicked opposite the running fish!
        this.spawnDirectionalSpray(
          f.wx,
          f.wy,
          -f.vx,
          -f.vy,
          f.isSurging ? 9 : 4,
          f.isSurging ? 1.12 : 0.68
        );
      }
      if (f.isSurging) {
        this.spawnRing(f.wx, f.wy, 'rgba(255, 164, 118, 0.62)', 48);
      }
    }

    // Rhythmic head-shake pulse synced to fish tail beats & surges (drives Góc 1 & Góc 2 rod throb!)
    const targetShake = f.isSurging ? 1.0 : clamp(newSpeed * 4.5 + f.tension * 0.45, 0.15, 0.85);
    f.headShake = lerp(f.headShake || 0, targetShake, Math.min(1, dt * 8));
    if (f.isSurging && f.tension > 0.72) {
      this.cameraKick.trauma = Math.max(this.cameraKick.trauma, clamp((f.tension - 0.65) * 0.65, 0, 0.34));
    }

    // 7b. Periodic Species-Specific Rhythm Input ("Nhịp kéo") during calm/steady battle windows
    const r = f.rhythm;
    if (r.resultTimer > 0) r.resultTimer = Math.max(0, r.resultTimer - dt);
    if (!fish.isJunk) {
      if (r.active) {
        if (f.isSurging || f.wy >= 0.83) {
          // Cancel gracefully if fish suddenly surges or reaches landing shore
          r.active = false;
          r.cooldown = 1.6;
        } else {
          r.progress += dt / Math.max(0.5, r.duration);
          if (r.progress >= 1.0) {
            r.active = false;
            r.combo = 0;
            r.cooldown = 2.3 + Math.random() * 1.4;
          }
        }
      } else if (!f.isSurging && f.wy < 0.78 && f.tension < 0.9) {
        r.cooldown -= dt;
        if (r.cooldown <= 0) {
          this._spawnRhythmPrompt(fish, skillBonuses);
          events.onRhythmSpawn?.();
        }
      }
    }

    // 8. Diegetic rod flex & vibration driven straight by live tension + mouse steering!
    this.rod.targetBend = clamp(0.18 + f.tension * 0.95, 0.15, 1.18);
    this.rod.angleOffset = lerp(
      this.rod.angleOffset,
      clamp((f.wx - this.anglerPos.wx) * 1.1 + f.rodSteer * 0.55, -0.88, 0.88),
      Math.min(1, dt * 8)
    );
    this.rod.pitchOffset = lerp(
      this.rod.pitchOffset,
      clamp((0.5 - this.aim.wy) * 0.65, -0.32, 0.42),
      Math.min(1, dt * 8)
    );
    this.rod.vibration = f.tension > 0.75 ? (f.tension - 0.75) * 4 : f.isSurging ? 0.6 : 0;

    // 9. Check landing success!
    if (f.wy >= 0.865) {
      f.active = false;
      this.bobber.active = false;
      this.rod.targetBend = 0.08;
      this.rod.vibration = 0;
      waterSim.disturb(f.wx, 0.88, 5.5, 2.0);
      this.spawnSplashParticles(f.wx, 0.88, 22, 1.3);
      return { outcome: 'caught', catchResult: f.catchResult };
    }

    // Spool-out escape when a strong fish strips line past the deep horizon boundary!
    if (f.wy <= 0.06 && (!isReeling || f.isSurging)) {
      f.spoolOutTimer += dt;
      if (f.spoolOutTimer >= D.spoolEscapeSeconds) {
        f.active = false;
        this.bobber.active = false;
        this.rod.targetBend = 0;
        return { outcome: 'escaped', reason: 'spool', catchResult: f.catchResult };
      }
    } else {
      f.spoolOutTimer = Math.max(0, f.spoolOutTimer - dt * 1.1);
    }

    return { outcome: 'fighting' };
  }

  enterRetrieving() {
    this.bobber.submerged = false;
    this.fight.active = false;
    if (this.wait.stalkerShadow) {
      this.wait.stalkerShadow.isStalker = false;
      this.wait.stalkerShadow.scared = true;
      this.wait.stalkerShadow = null;
    }
    this.rod.targetBend = 0.14;
    this.rod.vibration = 0;
  }

  updateRetrieving(dt, gearStats, waterSim) {
    if (!this.bobber.active) return true;
    const dx = this.anglerPos.wx - this.bobber.wx;
    const dy = 0.96 - this.bobber.wy;
    const dist = Math.hypot(dx, dy);
    const speed = 0.72 * (gearStats.reel.retrieveSpeed || 1);

    if (dist <= speed * dt + 0.03) {
      this.bobber.active = false;
      this.rod.targetBend = 0;
      return true;
    }

    this.bobber.wx += (dx / dist) * speed * dt;
    this.bobber.wy += (dy / dist) * speed * dt;
    this.bobber.z = 0;

    this.bobber.driftRippleTimer -= dt;
    if (this.bobber.driftRippleTimer <= 0) {
      this.bobber.driftRippleTimer = 0.08;
      waterSim.disturb(this.bobber.wx, this.bobber.wy, 2.2, 0.48);
    }
    return false;
  }

  resetToIdle() {
    this.bobber.active = false;
    this.bobber.submerged = false;
    this.bobber.submergeDepth = 0;
    this.bobber.tilt = 0;
    this.bobber.tremor = 0;
    this.fight.active = false;
    this.fight.wakeTrail = [];
    this.fight.headShake = 0;
    this.fight.rhythm.active = false;
    this.hookset.active = false;
    this.hookset.tipTrail = [];
    this.cameraKick.trauma = 0;
    this.wait.stage = 'idle';
    this.wait.fakeBiteTimer = 0;
    this.rod.targetBend = 0;
    this.rod.vibration = 0;
    this.rod.tipTwitch = 0;
    this.rod.castSwing = 0;
    this.netAction.caughtPending = false;
    if (this.wait.stalkerShadow) {
      this.wait.stalkerShadow.isStalker = false;
      this.wait.stalkerShadow = null;
    }
  }

  /**
   * Updates ambient shadows, rod spring smoothing, and splash particles across all gameplay states.
   */
  updateAmbientAndEffects(dt, zone, timePeriod, state, desiredShadows = null) {
    // Advance campfire visual glow timer
    if (this.campfireTimer > 0) this.campfireTimer = Math.max(0, this.campfireTimer - dt);

    // Advance landing net animation & cooldown
    const na = this.netAction;
    if (na.cooldown > 0) na.cooldown = Math.max(0, na.cooldown - dt);
    if (na.active && !na.caughtPending) {
      na.elapsed += dt;
      if (na.elapsed >= na.duration) {
        na.active = false;
        na.elapsed = 0;
      }
    }

    // Smooth rod bend, swing, hookset whip decay, camera trauma & mouse-driven lateral/pitch rod tracking
    this.rod.bend = lerp(this.rod.bend, this.rod.targetBend, Math.min(1, dt * 11));
    this.rod.tipTwitch = Math.max(0, (this.rod.tipTwitch || 0) - dt * 2.6);
    if (this.hookset?.active) {
      this.hookset.elapsed += dt;
      if (this.hookset.elapsed >= this.hookset.duration) {
        this.hookset.active = false;
      }
    }
    if (this.cameraKick) {
      this.cameraKick.phase += dt * 42;
      this.cameraKick.trauma = Math.max(0, this.cameraKick.trauma - dt * 1.9);
    }
    // Age & prune running fish whitewater wake trail
    if (Array.isArray(this.fight.wakeTrail) && this.fight.wakeTrail.length) {
      for (let i = this.fight.wakeTrail.length - 1; i >= 0; i--) {
        this.fight.wakeTrail[i].age += dt;
        if (this.fight.wakeTrail[i].age >= this.fight.wakeTrail[i].maxAge) {
          this.fight.wakeTrail.splice(i, 1);
        }
      }
    }
    if (state !== GAME_STATES.REELING) {
      const targetAngle = clamp((this.aim.wx - this.anglerPos.wx) * 1.25, -0.82, 0.82);
      const targetPitch = clamp((0.52 - this.aim.wy) * 0.75, -0.35, 0.45);
      this.rod.angleOffset = lerp(this.rod.angleOffset, targetAngle, Math.min(1, dt * 10));
      this.rod.pitchOffset = lerp(this.rod.pitchOffset, targetPitch, Math.min(1, dt * 10));
    } else {
      // Smoothly recover castSwing recoil after hookset snap / rhythm pull!
      this.rod.castSwing = lerp(this.rod.castSwing, 0, Math.min(1, dt * 5.8));
    }
    if (state === GAME_STATES.IDLE || state === GAME_STATES.WAITING) {
      this.rod.castSwing = lerp(this.rod.castSwing, 0, Math.min(1, dt * 6));
      if (state === GAME_STATES.IDLE) this.rod.vibration = 0;
    }

    // Groundbait nests slowly dissolve
    for (let i = this.nests.length - 1; i >= 0; i--) {
      this.nests[i].remaining -= dt;
      this.nests[i].phase += dt;
      if (this.nests[i].remaining <= 0) this.nests.splice(i, 1);
    }

    // Ambient underwater fish shadows (density scales directly with drawn spot's fish count!)
    const desiredCount = desiredShadows !== null ? desiredShadows : zone.id === 'deep_ocean' ? 8 : 10;
    for (let i = this.shadows.length - 1; i >= 0; i--) {
      const s = this.shadows[i];
      if (s.isStalker) continue;

      // Ambient fish are curious about both groundbait nests AND active bobber in WAITING!
      if (!s.scared) {
        const nest = this.nests.length ? this._nearestNest(s.wx, s.wy, 0.42) : null;
        if (nest) {
          const d = Math.hypot(s.wx - nest.wx, (s.wy - nest.wy) * 0.9);
          const toward = Math.atan2(nest.wy - s.wy, nest.wx - s.wx);
          const desired = d > nest.radius * 0.55 ? toward : toward + Math.PI * 0.5;
          s.angle = this._lerpAngle(s.angle, desired, Math.min(1, dt * 1.6));
          s.turnTimer = Math.max(s.turnTimer, 0.8);
        } else if (state === GAME_STATES.WAITING && this.bobber.active) {
          const dBob = Math.hypot(s.wx - this.bobber.wx, (s.wy - this.bobber.wy) * 0.9);
          if (dBob < 0.28 && dBob > 0.065) {
            const towardBob = Math.atan2(this.bobber.wy - s.wy, this.bobber.wx - s.wx);
            s.angle = this._lerpAngle(s.angle, towardBob, Math.min(1, dt * 0.85));
          }
        }
      }

      s.turnTimer -= dt;
      if (s.scared) {
        s.baseSpeed = Math.min(0.24, s.baseSpeed + dt * 0.3);
      } else if (s.turnTimer <= 0) {
        s.turnTimer = 2.0 + Math.random() * 4.5;
        const turnDelta = (Math.random() - 0.5) * 1.1;
        s.angle += turnDelta;
        // Gently steer back if drifting too close to top or bottom
        if (s.wy < 0.14) s.angle = lerp(s.angle, Math.PI * 0.25, 0.5);
        if (s.wy > 0.84) s.angle = lerp(s.angle, -Math.PI * 0.25, 0.5);
      }

      s.vx = lerp(s.vx, Math.cos(s.angle) * s.baseSpeed, Math.min(1, dt * 2.5));
      s.vy = lerp(s.vy, Math.sin(s.angle) * s.baseSpeed * 0.45, Math.min(1, dt * 2.5));
      s.wx += s.vx * dt;
      s.wy = clamp(s.wy + s.vy * dt, 0.06, 0.9);
      s.swimPhase += dt * (4.5 + Math.hypot(s.vx, s.vy) * 42);

      // Despawn shadows that swim off screen
      if (s.wx < -0.14 || s.wx > 1.14) {
        this.shadows.splice(i, 1);
      }
    }

    while (this.shadows.length < desiredCount) {
      this.shadows.push(this._spawnShadow(zone.id, timePeriod, false));
    }

    // Update splash droplets
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }

    // Update expanding surface rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
      }
    }

    // Update floating diegetic callouts (rhythm burst, fake-bite spook, etc.)
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.callouts.splice(i, 1);
      }
    }
  }

  spawnCallout(wx, wy, text, color = '#ffe066', maxLife = 1.2) {
    this.callouts.push({
      wx,
      wy,
      text,
      color,
      life: 0,
      maxLife,
    });
    if (this.callouts.length > 6) this.callouts.shift();
  }

  spawnSplashParticles(wx, wy, count = 10, scale = 1.0) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.12 - Math.random() * Math.PI * 0.76;
      const spd = (55 + Math.random() * 115) * scale;
      this.particles.push({
        wx,
        wy,
        x: (Math.random() - 0.5) * 8,
        y: 0,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        gravity: 340,
        radius: (1.6 + Math.random() * 2.6) * scale,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.34,
        color: Math.random() > 0.28 ? 'rgba(235, 250, 255, 0.9)' : 'rgba(170, 228, 250, 0.78)',
      });
    }
  }

  /** Spawns directional rooster-tail water spray droplets kicking away from a fast-running fish! */
  spawnDirectionalSpray(wx, wy, dirX, dirY, count = 6, scale = 1.0) {
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 0.9;
      const vx = (nx * (70 + Math.random() * 95) + spread * 48) * scale;
      const vy = -(58 + Math.random() * 110) * scale;
      this.particles.push({
        wx,
        wy,
        x: (Math.random() - 0.5) * 6,
        y: 0,
        vx,
        vy,
        gravity: 330,
        radius: (1.5 + Math.random() * 2.4) * scale,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.28,
        color: Math.random() > 0.3 ? 'rgba(240, 252, 255, 0.92)' : 'rgba(155, 226, 250, 0.8)',
      });
    }
  }

  spawnRing(wx, wy, color = 'rgba(225, 248, 255, 0.75)', maxRadius = 42) {
    this.rings.push({
      wx,
      wy,
      color,
      maxRadius,
      life: 0,
      maxLife: 0.65,
    });
  }

  /**
   * Secondary Rod Stand ("Giá gác cần" — key N): casts a 2nd independent rod on a shore stand!
   */
  deployStandRod(wx, wy, zone, gearStats, weatherMeta, spotMods = null, rigMode = 'mid', waterSim = null, worldEvent = null) {
    const sr = this.standRod;
    sr.active = true;
    sr.state = 'WAITING';
    sr.shoreWx = clamp(this.anglerPos.wx + (this.anglerPos.wx > 0.5 ? -0.14 : 0.14), 0.14, 0.86);
    sr.wx = clamp(wx, 0.08, 0.92);
    sr.wy = clamp(wy, 0.14, 0.84);
    sr.rigMode = rigMode;
    sr.depthNorm = this.getDepthAt(sr.wy, rigMode);
    sr.bobPhase = Math.random() * 6;
    sr.waitTimer = 0;
    sr.biteTimer = 0;
    sr.bellCooldown = 0;
    sr.rolledCatch = null;

    const nest = this.findNestAt(sr.wx, sr.wy);
    const inHotspot = isInEventHotspot(worldEvent, zone.id, sr.wx, sr.wy);
    const speed =
      (gearStats.bait.biteSpeed || 1) *
      (weatherMeta?.biteSpeedMult || 1) *
      (zone.biteMult || 1) *
      (spotMods?.biteMult || 1) *
      (nest ? nest.biteBoost : 1) *
      (inHotspot ? worldEvent.biteMult || 1.5 : 1);
    sr.targetWait = clamp(
      (5.5 + Math.random() * 6.5) / (speed * BITE_RATE_MULT),
      3.6 / BITE_RATE_MULT,
      19.0 / BITE_RATE_MULT
    );

    waterSim?.disturb(sr.wx, sr.wy, 4.2, 1.35);
    this.spawnSplashParticles(sr.wx, sr.wy, 10, 0.85);
    this.spawnRing(sr.wx, sr.wy, 'rgba(253, 224, 71, 0.8)', 44);
    this.spawnCallout(sr.wx, sr.wy, '🔔 Đã cắm Cần 2!', '#fde047', 1.1);
  }

  retrieveStandRod() {
    this.standRod.active = false;
    this.standRod.state = 'IDLE';
    this.standRod.rolledCatch = null;
  }

  updateStandRod(dt, { zone, gearStats, timePeriod, weatherMeta, streaks, waterSim, spotMods = null, skillBonuses = null, worldEvent = null, onBell = null, onTimeout = null }) {
    const sr = this.standRod;
    if (!sr.active) return;
    sr.bobPhase += dt * 3.0;
    // Keep 2nd stand-rod bobber anchored cleanly where cast (no lateral current drift!)

    if (sr.state === 'WAITING') {
      sr.waitTimer += dt;
      if (sr.waitTimer >= sr.targetWait) {
        const inHotspot = isInEventHotspot(worldEvent, zone.id, sr.wx, sr.wy);
        sr.rolledCatch = FairFishingRNG.rollCatch({
          zoneId: zone.id,
          depthNorm: sr.depthNorm,
          timePeriod,
          weatherId: weatherMeta?.id || 'clear',
          weatherMeta: {
            ...weatherMeta,
            rarityBoost: (weatherMeta?.rarityBoost || 1) * (zone.rarityBoost || 1) * (spotMods?.rarityMult || 1),
          },
          baitTier: gearStats.bait,
          floatTier: gearStats.float,
          streaks,
          nest: this.findNestAt(sr.wx, sr.wy),
          skillLuckBoost: skillBonuses?.luckBoost || 0,
          rigMode: sr.rigMode,
          worldEvent,
          inHotspot,
        });
        sr.state = 'BITE';
        sr.biteTimer = 0;
        sr.biteDuration = 12.0;
        sr.bellCooldown = 0;
        waterSim?.disturb(sr.wx, sr.wy, 5.5, 2.2);
        this.spawnSplashParticles(sr.wx, sr.wy, 16, 1.15);
        this.spawnRing(sr.wx, sr.wy, 'rgba(253, 224, 71, 0.95)', 64);
        onBell?.(sr.rolledCatch);
      }
    } else if (sr.state === 'BITE') {
      sr.biteTimer += dt;
      sr.bellCooldown -= dt;
      if (sr.bellCooldown <= 0) {
        sr.bellCooldown = 1.65;
        waterSim?.disturb(sr.wx, sr.wy, 3.8, 1.3);
        this.spawnRing(sr.wx, sr.wy, 'rgba(255, 200, 74, 0.82)', 48);
        if (sr.biteTimer > 0.5) onBell?.(sr.rolledCatch);
      }
      if (sr.biteTimer >= sr.biteDuration) {
        sr.active = false;
        sr.state = 'IDLE';
        sr.rolledCatch = null;
        onTimeout?.();
      }
    }
  }

  /** Hooks the biting fish from the 2nd Stand Rod straight into the active REELING fight! */
  hookStandRod(gearStats, waterSim) {
    const sr = this.standRod;
    if (!sr.active || sr.state !== 'BITE' || !sr.rolledCatch) return null;
    const catchResult = { ...sr.rolledCatch, fromStandRod: true };
    this.bobber.active = true;
    this.bobber.wx = sr.wx;
    this.bobber.wy = sr.wy;
    sr.active = false;
    sr.state = 'IDLE';
    sr.rolledCatch = null;
    this.enterReeling(catchResult, gearStats, waterSim);
    this.spawnCallout(this.fight.wx, this.fight.wy, '🔔 ĐÓNG CẦN 2 THÀNH CÔNG!', '#fde047', 1.25);
    return catchResult;
  }

  /** Applies an instant Co-op Assist pull & tension relief when a friend rushes to help! */
  applyCoopAssistBoost(waterSim, helperName = 'Đồng đội') {
    const f = this.fight;
    if (!f.active) return false;
    f.tension = Math.max(0.12, f.tension - 0.35);
    f.stamina = Math.max(0.02, f.stamina - 0.25);
    f.wy = clamp(f.wy + 0.1, 0.05, 0.85);
    f.isSurging = false;
    waterSim?.disturb(f.wx, f.wy, 5.8, 2.2);
    this.spawnSplashParticles(f.wx, f.wy, 20, 1.3);
    this.spawnRing(f.wx, f.wy, 'rgba(253, 224, 71, 0.95)', 68);
    this.spawnCallout(f.wx, f.wy, `🤝 ${helperName} phụ kéo!`, '#fde047', 1.4);
    return true;
  }

  /**
   * Throws a groundbait nest (Ổ nhử) onto the water at normalized coords.
   */
  placeNest(wx, wy, item) {
    const nest = {
      id: item.id,
      wx,
      wy,
      radius: item.radius,
      duration: item.duration,
      remaining: item.duration,
      biteBoost: item.biteBoost,
      rarityBonus: item.rarityBonus || 0,
      dietAffinity: item.dietAffinity,
      color: item.color || '#e6d49a',
      phase: Math.random() * 6,
    };
    this.nests.push(nest);
    if (this.nests.length > 2) this.nests.shift();
    this.spawnRing(wx, wy, 'rgba(255, 236, 170, 0.8)', 52);
    this.spawnSplashParticles(wx, wy, 12, 0.8);
    return nest;
  }

  /** Metric where a circle on screen of radius r*width maps to an ellipse in water coords. */
  _nestDistance(wx, wy, nest) {
    return Math.hypot(wx - nest.wx, (wy - nest.wy) * 0.9);
  }

  findNestAt(wx, wy) {
    let best = null;
    for (const n of this.nests) {
      if (n.remaining <= 0) continue;
      if (this._nestDistance(wx, wy, n) <= n.radius && (!best || n.biteBoost > best.biteBoost)) best = n;
    }
    return best;
  }

  _nearestNest(wx, wy, range) {
    let best = null;
    let bestD = range;
    for (const n of this.nests) {
      const d = this._nestDistance(wx, wy, n);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return a + diff * t;
  }
}
