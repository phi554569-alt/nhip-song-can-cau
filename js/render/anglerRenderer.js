/**
 * Draws the angler character standing on the dock (seen from behind, 3/4 view):
 * legs, torso, head + hat (outfit changes with zone & weather), side props
 * (fish bucket, landing net, cooler box), swaying/bending animation while casting and reeling,
 * sweat drops and thought bubbles (🍙 💧 💤) when hungry / thirsty / tired.
 * The right hand defines the rod grip; the left hand cranks the reel.
 */

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const SKIN = '#e8b98f';

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k);
  const g = Math.round(((n >> 8) & 255) * k);
  const b = Math.round((n & 255) * k);
  return `rgb(${r}, ${g}, ${b})`;
}

function quad(x0, y0, cx, cy, x1, y1, t) {
  const inv = 1 - t;
  return { x: inv * inv * x0 + 2 * inv * t * cx + t * t * x1, y: inv * inv * y0 + 2 * inv * t * cy + t * t * y1 };
}

const OUTFITS = {
  default: { shirt: '#3f84c4', vest: '#c9a14a', pants: '#46506a', hat: 'straw', hatColor: '#e8cf8a', band: '#d9534f' },
  cold: { shirt: '#2f6fb2', vest: '#e8f3ff', pants: '#2c3a50', hat: 'beanie', hatColor: '#d94f4f', band: '#ffffff' },
  rain: { shirt: '#f2c230', vest: '#d9a91c', pants: '#31405a', hat: 'cap', hatColor: '#f2c230', band: '#31405a' },
  forest: { shirt: '#4f8a4c', vest: '#8a7a4a', pants: '#4a4a3a', hat: 'bucket', hatColor: '#8a7a52', band: '#4a3a22' },
  swamp: { shirt: '#8a6a3a', vest: '#5a6a3a', pants: '#3f4a3a', hat: 'bucket', hatColor: '#b3a56a', band: '#5a4a2a' },
};

function pickOutfit(zone, atmosphere) {
  if (zone.id === 'frozen_lake') return OUTFITS.cold;
  if (zone.id === 'deep_ocean' || (atmosphere?.rainIntensity || 0) > 0.4) return OUTFITS.rain;
  if (zone.id === 'mountain_stream') return OUTFITS.forest;
  if (zone.id === 'mangrove_swamp') return OUTFITS.swamp;
  return OUTFITS.default;
}

const ISSUE_EMOJI = { hunger: '🍙', thirst: '💧', energy: '💤' };

export class AnglerRenderer {
  constructor() {
    this.layout = null;
    this.s = 1;
    this.t = 0;
    this.lean = 0;
    this.droop = 0;
    this.sitBlend = 1; // 1 = seated comfortably on folding stool inside the simple tent; 0 = standing/walking
    this.viewState = {
      angBlend: 0,
      tentPos: null,
      anglerPos: null,
      scaleMult: 1,
      sideFacing: 1,
      orbitYaw: 0,
      orbitBlend: 0,
      skip2DTent: false,
      tentVisible: true,
      visible: true,
    };
    this.speechBubble = { text: '', until: 0 };
    this.info = {
      state: 'MENU',
      tension: 0,
      level: 'ok',
      issues: [],
      outfit: OUTFITS.default,
      zoneId: 'calm_lake',
      rainIntensity: 0,
      dl: 1,
      netSize: 0,
      foodCount: 0,
      catches: 0,
      castSwing: 0,
      wx: 0.54,
      depth: 0.35,
      walkPhase: 0,
      moving: false,
      facing: 1,
      netActive: false,
    };
  }

  setLayout(layout) {
    this.layout = layout;
    this.s = clamp(layout.height / 720, 0.7, 1.3);
  }

  /** Syncs smooth 3D-projected dock anchor, distance scale & 360° orbit facing when viewing from Góc 90°. */
  setViewState(viewState = null) {
    if (!viewState) {
      this.viewState = {
        angBlend: 0,
        tentPos: null,
        anglerPos: null,
        scaleMult: 1,
        sideFacing: 1,
        orbitYaw: 0,
        orbitBlend: 0,
        skip2DTent: false,
        tentVisible: true,
        visible: true,
      };
      return;
    }
    this.viewState = {
      angBlend: clamp(viewState.angBlend || 0, 0, 1),
      tentPos: viewState.tentPos || null,
      anglerPos: viewState.anglerPos || null,
      scaleMult: viewState.scaleMult ?? 1,
      sideFacing: viewState.sideFacing < 0 ? -1 : 1,
      orbitYaw: viewState.orbitYaw || 0,
      orbitBlend: clamp(viewState.orbitBlend || 0, 0, 1),
      skip2DTent: Boolean(viewState.skip2DTent),
      tentVisible: viewState.tentVisible !== false,
      visible: viewState.visible !== false,
    };
  }

  /** True when the player orbited the 90° camera behind the pier (+36°..+144°), viewing the angler's back! */
  isRearOrbitPose() {
    return Boolean(
      (this.viewState?.angBlend || 0) >= 0.48 &&
      (this.viewState?.orbitBlend || 0) > 0.25 &&
      Math.sin(this.viewState?.orbitYaw || 0) > 0.58
    );
  }

  /** Returns normalized screen X (0..1) of the angler for responsive mouse rod steering across camera views. */
  getScreenAnchorXNorm() {
    if (!this.layout || this.layout.width <= 0) return this.info.wx ?? 0.54;
    return clamp(this._base().ax / this.layout.width, 0.08, 0.92);
  }

  /** Displays a live comic speech bubble right above the local angler's head! */
  showSpeechBubble(text, durationMs = 5600) {
    const clean = String(text || '').trim();
    if (!clean) return;
    this.speechBubble = { text: clean, until: performance.now() + durationMs };
  }

  update(dt, { state, physics, status, zone, atmosphere, save, gear }) {
    this.t += dt;
    const mods = status.getModifiers();
    const f = physics.fight;
    const hs = physics.hookset;
    const hsActive = Boolean(hs?.active);
    const hsProg = hsActive ? clamp(hs.elapsed / Math.max(0.05, hs.duration), 0, 1) : 0;
    const hsArc = hsActive ? Math.sin(hsProg * Math.PI) : 0;
    const nibbleTremor = state === 'WAITING' ? (physics.bobber?.tremor || 0) : 0;

    let target = 0;
    switch (state) {
      case 'CHARGING': target = -0.9 - physics.castPower * 0.3; break;
      case 'FLYING': target = 1.0; break;
      case 'WAITING': target = 0.1 + nibbleTremor * 0.24; break;
      case 'BITE': target = 0.42 + Math.sin((physics.bite?.timer || 0) * 24) * 0.16; break;
      case 'REELING': {
        const pump = f.isReeling ? Math.sin(this.t * 8.5) * 0.16 : 0;
        const surgeBrace = f.isSurging ? -0.34 : 0;
        target = -0.52 - f.tension * 0.68 + surgeBrace + pump - hsArc * 1.15 * (hs?.power || 1);
        break;
      }
      case 'RETRIEVING': target = -0.2 - hsArc * 0.65; break;
      default: target = 0;
    }
    const leanRate = state === 'FLYING' || state === 'BITE' || hsActive ? 18 : 8.5;
    this.lean += (target - this.lean) * Math.min(1, dt * leanRate);
    const droopTarget = mods.level === 'exhausted' ? 1.6 : mods.level === 'tired' ? 1 : 0;
    this.droop += (droopTarget - this.droop) * Math.min(1, dt * 3);

    const wx = physics.anglerPos?.wx ?? 0.54;
    const moving = Boolean(physics.anglerPos?.moving);
    const inTent = Math.abs(wx - 0.54) <= 0.105;
    const sitTarget = !moving && inTent ? 1 : 0;
    this.sitBlend += (sitTarget - this.sitBlend) * Math.min(1, dt * 8.5);

    const foodCount = Object.values(save.foodStock || {}).reduce((a, b) => a + b, 0);
    this.info = {
      state,
      tension: state === 'REELING' ? f.tension : 0,
      isReeling: state === 'REELING' && f.isReeling,
      isSurging: state === 'REELING' && Boolean(f.isSurging),
      headShake: state === 'REELING' ? (f.headShake || 0) : 0,
      swimPhase: f.swimPhase || 0,
      hooksetArc: hsArc,
      hooksetPower: hs?.power || 1,
      nibbleTremor,
      level: mods.level,
      issues: mods.issues,
      outfit: pickOutfit(zone, atmosphere),
      zoneId: zone?.id || 'calm_lake',
      rainIntensity: atmosphere?.rainIntensity || 0,
      dl: atmosphere.daylight,
      netSize: gear.net?.netSize || 0,
      foodCount,
      catches: save.stats.totalCatches,
      castSwing: physics.rod.castSwing,
      wx,
      depth: physics.anglerPos?.depth ?? 0.35,
      walkPhase: physics.anglerPos?.walkPhase ?? 0,
      moving,
      facing: physics.anglerPos?.facing ?? 1,
      netActive: Boolean(physics.netAction?.active),
    };
  }

  _tentAnchor() {
    const L = this.layout;
    const baseS = this.s;
    const tx3 = L.width * 0.54 - 22 * baseS;
    const ty3 = L.height - 6 * baseS;
    const ab = this.viewState?.angBlend || 0;
    if (ab <= 0.001) {
      return { tx: tx3, ty: ty3, s: baseS, angBlend: 0 };
    }
    const target = this.viewState.tentPos || { x: L.width * 0.175, y: L.height * 0.64 };
    const sAng = baseS * (this.viewState.scaleMult ?? 0.68);
    return {
      tx: tx3 + (target.x - tx3) * ab,
      ty: ty3 + (target.y - ty3) * ab,
      s: baseS + (sAng - baseS) * ab,
      angBlend: ab,
    };
  }

  _tentPalette() {
    const { zoneId, rainIntensity } = this.info;
    if (zoneId === 'frozen_lake') {
      return {
        canvasTop: '#f5ead6',
        canvasMid: '#dfd0b4',
        canvasShade: '#b89f7c',
        accent: '#b84a39',
        accentDark: '#7d2f23',
        innerTop: '#4c3228',
        innerDeep: '#241612',
        curtain: '#c85a43',
        curtainDark: '#8b3727',
        trim: '#f4d38c',
        woodLight: '#cfa06b',
        woodDark: '#7e522b',
        brass: '#f3c969',
        mat: '#3b4a59',
        rugA: '#b84a39',
        rugB: '#e8d8b8',
        chair: '#8c3b2f',
      };
    }
    if (zoneId === 'deep_ocean' || rainIntensity > 0.35) {
      return {
        canvasTop: '#eef3f5',
        canvasMid: '#cfdce2',
        canvasShade: '#98aeb8',
        accent: '#2c6e8a',
        accentDark: '#1b475c',
        innerTop: '#243c4c',
        innerDeep: '#11202b',
        curtain: '#367b96',
        curtainDark: '#215064',
        trim: '#f3cf7a',
        woodLight: '#c89b66',
        woodDark: '#754e29',
        brass: '#f4cd6d',
        mat: '#2b3b49',
        rugA: '#2c6e8a',
        rugB: '#dbe7ec',
        chair: '#2a5870',
      };
    }
    return {
      canvasTop: '#f6eedc',
      canvasMid: '#e2d4b5',
      canvasShade: '#baa885',
      accent: '#4a7352',
      accentDark: '#2e4e35',
      innerTop: '#3a4636',
      innerDeep: '#1a2319',
      curtain: '#56805d',
      curtainDark: '#35543b',
      trim: '#d6a45c',
      woodLight: '#d1a168',
      woodDark: '#7a5028',
      brass: '#f5cf6e',
      mat: '#39474e',
      rugA: '#c96f4b',
      rugB: '#ebdec2',
      chair: '#4d6f52',
    };
  }

  _base() {
    const L = this.layout;
    const baseS = this.s;
    const wx = this.info.wx ?? 0.54;
    const depth = this.info.depth ?? 0.35;
    // Perspective scaling as angler steps forward (depth=0) vs back on dock (depth=1)
    const depthScale = 0.94 + depth * 0.12;
    const s3 = baseS * depthScale;
    const ax3 = L.width * wx - 22 * s3;
    const fy3 = L.height - 4 * baseS - (1 - depth) * 16 * baseS;
    const ab = this.viewState?.angBlend || 0;
    if (ab <= 0.001) {
      return { ax: ax3, fy: fy3, s: s3, baseS, angBlend: 0 };
    }
    const walkDepthOff = (0.35 - depth) * L.width * 0.06;
    const walkLatOff = (wx - 0.54) * L.height * 0.14;
    const fallbackAng = {
      x: L.width * 0.175 + walkDepthOff - walkLatOff * 0.35,
      y: L.height * 0.64 + walkLatOff,
    };
    const target = this.viewState.anglerPos || fallbackAng;
    const angScale = s3 * (this.viewState.scaleMult ?? 0.68);
    return {
      ax: ax3 + (target.x - ax3) * ab,
      fy: fy3 + (target.y - fy3) * ab,
      s: s3 + (angScale - s3) * ab,
      baseS,
      angBlend: ab,
    };
  }

  /** Position of the right hand holding the rod butt (3rd-person rear OR 90-degree side profile!). */
  getGrip() {
    const { ax, fy, s, angBlend } = this._base();
    const walkBob = this.info.moving ? Math.abs(Math.sin(this.info.walkPhase)) * 2.8 * s : 0;
    const sitDrop = this.sitBlend * 15 * s;
    const hsLift = (this.info.hooksetArc || 0) * 14 * s * (this.info.hooksetPower || 1);
    const biteYank = this.info.state === 'BITE' ? 4.5 * s : 0;
    const fightThrob =
      this.info.state === 'REELING'
        ? Math.sin(this.info.swimPhase || 0) * (this.info.headShake || 0) * 2.4 * s
        : 0;
    if (angBlend >= 0.48 && !this.isRearOrbitPose()) {
      // Side profile facing toward the lake (+1 RIGHT or -1 LEFT when orbited 180°)!
      const dir = this.viewState?.sideFacing < 0 ? -1 : 1;
      return {
        x: ax + dir * (24 * s + this.lean * 7.5 * s + biteYank - hsLift * 0.45),
        y: fy - 46 * s + sitDrop - walkBob - hsLift + biteYank * 0.5 + fightThrob,
      };
    }
    return { x: ax + 24 * s + this.lean * 5 * s, y: fy - 52 * s + sitDrop - walkBob - hsLift * 0.5 };
  }

  /** Position of the rod butt grip in 1st-person view (bottom-right foreground). */
  getFirstPersonGrip(rodAngle = 0, rodPitch = 0) {
    const L = this.layout;
    const s = this.s;
    const walkBob = this.info.moving ? Math.abs(Math.sin(this.info.walkPhase)) * 6.5 * s : 0;
    const walkSway = this.info.moving ? Math.sin(this.info.walkPhase) * 5.0 * s : 0;
    const leanPull = this.lean * 9 * s;
    const hsLift = (this.info.hooksetArc || 0) * 34 * s * (this.info.hooksetPower || 1);
    const biteDrop = this.info.state === 'BITE' ? 11 * s : 0;
    const fightPump =
      this.info.state === 'REELING'
        ? Math.sin(this.info.swimPhase || 0) * (this.info.headShake || 0) * 4.5 * s
        : 0;
    return {
      x: L.width * 0.67 + rodAngle * 68 * s + walkSway + hsLift * 0.35,
      y: L.height + 16 * s - rodPitch * 22 * s - walkBob - leanPull * 0.45 - hsLift + biteDrop + fightPump,
    };
  }

  /**
   * Draws the cozy interior & back half of the handcrafted lakeside camping tent:
   * soft ground shadow, waterproof mat + woven striped rug, curved canvas interior vault
   * with side mesh windows, wooden ridge/poles, warm flickering brass lantern,
   * tidy lakeside gear props beside the tent, and a comfortable folding camp chair.
   */
  drawTentBack(ctx) {
    if (!this.layout || this.viewState?.visible === false || this.viewState?.skip2DTent || this.viewState?.tentVisible === false) {
      return;
    }
    const { tx, ty, s, angBlend } = this._tentAnchor();
    const { ax, fy, s: curS } = this._base();
    if (angBlend >= 0.48) {
      this._drawSideTentBack(ctx, tx, ty, s, ax, fy, curS);
      return;
    }
    const c = this.info;
    const pal = this._tentPalette();
    const k = 0.46 + 0.54 * c.dl;
    const sway = Math.sin(this.t * 1.9) * 1.2 * s;
    const nightWarm = clamp((0.86 - c.dl) / 0.58, 0.14, 1);

    const rearPeakY = ty - 160 * s;
    const archPeakY = ty - 130 * s;
    const eaveX = 104 * s;
    const eaveY = ty - 92 * s;
    const baseX = 96 * s;
    const innerEaveX = 76 * s;
    const innerEaveY = ty - 84 * s;

    ctx.save();

    // 1) Rich multi-layered ambient ground shadow beneath the campsite
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(tx, ty + 4 * s, 126 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(tx, ty + 2 * s, 96 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) Waterproof groundsheet + cozy woven striped camp rug
    ctx.fillStyle = shade(pal.mat, k);
    ctx.beginPath();
    ctx.moveTo(tx - 88 * s, ty + 3 * s);
    ctx.lineTo(tx + 88 * s, ty + 3 * s);
    ctx.lineTo(tx + 72 * s, ty - 16 * s);
    ctx.lineTo(tx - 72 * s, ty - 16 * s);
    ctx.closePath();
    ctx.fill();

    // Warm woven striped picnic rug on top of groundsheet
    ctx.fillStyle = shade(pal.rugB, k * 0.92);
    ctx.beginPath();
    ctx.moveTo(tx - 64 * s, ty + 1 * s);
    ctx.lineTo(tx + 64 * s, ty + 1 * s);
    ctx.lineTo(tx + 54 * s, ty - 12 * s);
    ctx.lineTo(tx - 54 * s, ty - 12 * s);
    ctx.closePath();
    ctx.fill();

    // Decorative woven accent stripes across the rug
    ctx.strokeStyle = shade(pal.rugA, k);
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(tx - 58 * s, ty - 2 * s);
    ctx.lineTo(tx + 58 * s, ty - 2 * s);
    ctx.moveTo(tx - 53 * s, ty - 7.5 * s);
    ctx.lineTo(tx + 53 * s, ty - 7.5 * s);
    ctx.stroke();

    // 3) Curved shaded interior vault (bell-arch ceiling + sloped canvas side wings)
    const vaultGrad = ctx.createRadialGradient(tx, archPeakY + 26 * s, 10 * s, tx, ty - 45 * s, 125 * s);
    vaultGrad.addColorStop(0, nightWarm > 0.35 ? shade('#7a5b34', 0.55 + nightWarm * 0.45) : shade(pal.innerTop, k * 1.15));
    vaultGrad.addColorStop(0.55, shade(pal.innerTop, k));
    vaultGrad.addColorStop(1, shade(pal.innerDeep, k));

    // Left interior sloped canvas wing
    ctx.fillStyle = vaultGrad;
    ctx.beginPath();
    ctx.moveTo(tx - baseX, ty + 1 * s);
    ctx.quadraticCurveTo(tx - eaveX - 2 * s, ty - 48 * s, tx - eaveX + sway * 0.4, eaveY);
    ctx.quadraticCurveTo(tx - 56 * s, rearPeakY + 18 * s, tx, rearPeakY + 6 * s);
    ctx.lineTo(tx, archPeakY);
    ctx.quadraticCurveTo(tx - 46 * s, archPeakY + 10 * s, tx - innerEaveX, innerEaveY);
    ctx.lineTo(tx - 72 * s, ty - 14 * s);
    ctx.closePath();
    ctx.fill();

    // Right interior sloped canvas wing
    ctx.beginPath();
    ctx.moveTo(tx + baseX, ty + 1 * s);
    ctx.quadraticCurveTo(tx + eaveX + 2 * s, ty - 48 * s, tx + eaveX + sway * 0.4, eaveY);
    ctx.quadraticCurveTo(tx + 56 * s, rearPeakY + 18 * s, tx, rearPeakY + 6 * s);
    ctx.lineTo(tx, archPeakY);
    ctx.quadraticCurveTo(tx + 46 * s, archPeakY + 10 * s, tx + innerEaveX, innerEaveY);
    ctx.lineTo(tx + 72 * s, ty - 14 * s);
    ctx.closePath();
    ctx.fill();

    // Breathable arched side mesh windows on inner left & right walls (letting soft sky/lake light filter in!)
    for (const side of [-1, 1]) {
      const wx0 = tx + side * 83 * s;
      const wy0 = ty - 44 * s;
      ctx.save();
      ctx.fillStyle = `rgba(185, 224, 240, ${(0.16 + 0.14 * c.dl).toFixed(2)})`;
      ctx.strokeStyle = shade(pal.trim, k * 0.8);
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.ellipse(wx0, wy0, 6.5 * s, 16 * s, side * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle crisscross mosquito-net lattice inside window
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.18 + 0.1 * c.dl).toFixed(2)})`;
      ctx.lineWidth = 0.7 * s;
      ctx.beginPath();
      ctx.moveTo(wx0 - 4 * s, wy0 - 10 * s);
      ctx.lineTo(wx0 + 4 * s, wy0 + 10 * s);
      ctx.moveTo(wx0 + 4 * s, wy0 - 10 * s);
      ctx.lineTo(wx0 - 4 * s, wy0 + 10 * s);
      ctx.stroke();
      ctx.restore();
    }

    // Inner far wooden arch frame (water-side tent doorway)
    ctx.strokeStyle = shade(pal.woodDark, k * 1.05);
    ctx.lineWidth = 3.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx - 72 * s, ty - 14 * s);
    ctx.lineTo(tx - innerEaveX, innerEaveY);
    ctx.quadraticCurveTo(tx - 42 * s, archPeakY + 8 * s, tx, archPeakY);
    ctx.quadraticCurveTo(tx + 42 * s, archPeakY + 8 * s, tx + innerEaveX, innerEaveY);
    ctx.lineTo(tx + 72 * s, ty - 14 * s);
    ctx.stroke();

    // Overhead wooden ridge pole linking rear peak to front arch
    ctx.strokeStyle = shade(pal.woodLight, k * 0.85);
    ctx.lineWidth = 3.2 * s;
    ctx.beginPath();
    ctx.moveTo(tx, rearPeakY + 6 * s);
    ctx.lineTo(tx, archPeakY);
    ctx.stroke();

    // 4) Handcrafted warm brass camp lantern hanging gracefully under the ridge!
    const flicker = 0.94 + Math.sin(this.t * 9.5) * 0.04 + Math.cos(this.t * 5.2) * 0.02;
    const lx = tx;
    const ly = archPeakY + 13 * s;
    const glowR = (54 + nightWarm * 44) * s * flicker;
    const glow = ctx.createRadialGradient(lx, ly + 2 * s, 2 * s, lx, ly + 22 * s, glowR);
    glow.addColorStop(0, `rgba(255, 238, 165, ${(0.58 * nightWarm).toFixed(3)})`);
    glow.addColorStop(0.38, `rgba(255, 192, 88, ${(0.28 * nightWarm).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(255, 168, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly + 22 * s, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Lantern cord + brass top hood + glass globe + bottom saucer
    ctx.strokeStyle = shade('#292524', k);
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(lx, archPeakY);
    ctx.lineTo(lx, ly - 5 * s);
    ctx.stroke();
    // Brass hood
    ctx.fillStyle = shade(pal.brass, Math.max(k, 0.72));
    ctx.beginPath();
    ctx.moveTo(lx - 7 * s, ly - 2.5 * s);
    ctx.quadraticCurveTo(lx, ly - 8.5 * s, lx + 7 * s, ly - 2.5 * s);
    ctx.closePath();
    ctx.fill();
    // Glowing warm lantern glass globe
    ctx.fillStyle = nightWarm > 0.25 ? '#fef08a' : shade('#f8fafc', k);
    ctx.beginPath();
    ctx.ellipse(lx, ly + 2 * s, 4.3 * s, 5.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Inner filament sparkle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx, ly + 1.5 * s, 1.7 * s, 0, Math.PI * 2);
    ctx.fill();
    // Bottom brass saucer
    ctx.fillStyle = shade(pal.brass, Math.max(k * 0.85, 0.55));
    ctx.fillRect(lx - 5 * s, ly + 6.5 * s, 10 * s, 2.2 * s);

    // 5) Tidy fishing gear props positioned cleanly beside the left tent entrance
    this._drawProps(ctx, tx - 62 * s, ty - 2 * s, s, k);

    ctx.restore();

    // 6) Comfortable folding camping chair drawn un-skewed right beneath the seated angler!
    const inTent = Math.abs((c.wx ?? 0.54) - 0.54) <= 0.105;
    const stX = inTent ? ax : tx;
    const stY = inTent ? fy : ty - 4 * s;
    const stS = inTent ? curS : s;
    this._drawFoldingStool(ctx, stX, stY, stS, pal.chair, pal.woodLight, k);
  }

  _drawFoldingStool(ctx, sx, sy, s, seatColor, woodColor, k) {
    const seatY = sy - 24 * s;
    ctx.save();
    // Soft chair ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1 * s, 23 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crossed wooden/metal camp-chair X-frame legs
    ctx.strokeStyle = shade(woodColor || '#c89e68', k);
    ctx.lineWidth = 3.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 18 * s, sy - 1 * s);
    ctx.lineTo(sx + 15 * s, seatY + 2 * s);
    ctx.moveTo(sx + 18 * s, sy - 1 * s);
    ctx.lineTo(sx - 15 * s, seatY + 2 * s);
    // Rear backrest upright posts
    ctx.moveTo(sx - 18 * s, seatY + 1 * s);
    ctx.lineTo(sx - 20 * s, seatY - 22 * s);
    ctx.moveTo(sx + 18 * s, seatY + 1 * s);
    ctx.lineTo(sx + 20 * s, seatY - 22 * s);
    ctx.stroke();

    // Lower cross-brace bar
    ctx.strokeStyle = shade('#94a3b8', k);
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 13 * s, sy - 9 * s);
    ctx.lineTo(sx + 13 * s, sy - 9 * s);
    ctx.stroke();

    // Cozy curved canvas backrest panel (frames behind angler's lower back!)
    ctx.fillStyle = shade(seatColor, k * 0.92);
    ctx.beginPath();
    ctx.roundRect(sx - 20 * s, seatY - 21 * s, 40 * s, 14 * s, 4 * s);
    ctx.fill();
    ctx.strokeStyle = shade('#e8d9b5', k * 0.7);
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();

    // Wooden armrests on left & right
    ctx.fillStyle = shade(woodColor || '#c89e68', k * 1.06);
    ctx.beginPath();
    ctx.roundRect(sx - 23 * s, seatY - 12 * s, 7 * s, 4 * s, 2 * s);
    ctx.roundRect(sx + 16 * s, seatY - 12 * s, 7 * s, 4 * s, 2 * s);
    ctx.fill();

    // Padded canvas chair seat
    ctx.fillStyle = shade(seatColor, k * 1.06);
    ctx.beginPath();
    ctx.roundRect(sx - 20 * s, seatY - 3 * s, 40 * s, 7.5 * s, 3.5 * s);
    ctx.fill();
    ctx.strokeStyle = shade('#1e293b', k * 0.8);
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws the gorgeous front-facing curved bell-arch canvas canopy, accent color-block eaves,
   * rolled-up tie-back side curtains, warm wooden poles with brass ferrules, twinkling camp
   * fairy lights / pennants, and staked guy-ropes (drawn AFTER angler body & arms).
   */
  drawTentFront(ctx) {
    if (!this.layout || this.viewState?.visible === false || this.viewState?.skip2DTent || this.viewState?.tentVisible === false) {
      return;
    }
    const { tx, ty, s, angBlend } = this._tentAnchor();
    if (angBlend >= 0.48) {
      this._drawSideTentFront(ctx, tx, ty, s);
      return;
    }
    const pal = this._tentPalette();
    const c = this.info;
    const k = 0.48 + 0.52 * c.dl;
    const sway = Math.sin(this.t * 1.9) * 1.2 * s;
    const nightWarm = clamp((0.86 - c.dl) / 0.58, 0.08, 1);

    const rearPeakY = ty - 160 * s;
    const archPeakY = ty - 130 * s;
    const eaveX = 104 * s;
    const eaveY = ty - 92 * s;
    const innerEaveX = 76 * s;
    const innerEaveY = ty - 84 * s;

    ctx.save();

    // 1) Left & right rolled-up tie-back canvas door curtains (signature cozy tent silhouette!)
    for (const side of [-1, 1]) {
      const topX = tx + side * (eaveX - 8 * s) + sway * 0.35;
      const topY = eaveY + 3 * s;
      const tieX = tx + side * 88 * s;
      const tieY = ty - 42 * s;
      const botX = tx + side * 95 * s;
      const botY = ty + 1 * s;

      // Rolled fabric bundle draping softly along the doorway pole
      const cGrad = ctx.createLinearGradient(topX - side * 12 * s, topY, topX + side * 12 * s, botY);
      cGrad.addColorStop(0, shade(pal.curtain, k * (side < 0 ? 1.08 : 0.94)));
      cGrad.addColorStop(1, shade(pal.curtainDark, k));
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(tieX - side * 14 * s, (topY + tieY) * 0.5, tieX - side * 4 * s, tieY);
      ctx.quadraticCurveTo(botX - side * 12 * s, (tieY + botY) * 0.55, botX - side * 6 * s, botY);
      ctx.lineTo(botX + side * 7 * s, botY);
      ctx.quadraticCurveTo(tieX + side * 11 * s, (tieY + botY) * 0.5, tieX + side * 6 * s, tieY);
      ctx.quadraticCurveTo(topX + side * 10 * s, (topY + tieY) * 0.5, topX + side * 8 * s, topY);
      ctx.closePath();
      ctx.fill();

      // Soft fabric fold crease highlight
      ctx.strokeStyle = `rgba(255, 250, 235, ${(0.22 * k).toFixed(2)})`;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(topX + side * 2 * s, topY + 6 * s);
      ctx.quadraticCurveTo(tieX - side * 2 * s, tieY, botX - side * 1 * s, botY - 4 * s);
      ctx.stroke();

      // Warm leather/brass tie-back strap cinching the rolled curtain!
      ctx.strokeStyle = shade(pal.trim, Math.max(k, 0.6));
      ctx.lineWidth = 3.2 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tieX - side * 6 * s, tieY);
      ctx.lineTo(tieX + side * 8 * s, tieY + 1.5 * s);
      ctx.stroke();
    }

    // 2) Warm wooden front doorway poles with shiny brass tips & ferrules
    for (const side of [-1, 1]) {
      const px = tx + side * 94 * s;
      const pTop = eaveY + 1 * s;
      const pBot = ty + 2 * s;
      const pGrad = ctx.createLinearGradient(px - 2.5 * s, 0, px + 2.5 * s, 0);
      pGrad.addColorStop(0, shade(pal.woodLight, k * 1.05));
      pGrad.addColorStop(1, shade(pal.woodDark, k));
      ctx.strokeStyle = pGrad;
      ctx.lineWidth = 4.2 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, pTop);
      ctx.lineTo(px, pBot);
      ctx.stroke();

      // Brass pole ferrule rings (mid joint + eave cap)
      ctx.fillStyle = shade(pal.brass, Math.max(k, 0.65));
      ctx.fillRect(px - 2.6 * s, (pTop + pBot) * 0.5, 5.2 * s, 3.2 * s);
      ctx.beginPath();
      ctx.arc(px, pTop - 1 * s, 3.0 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) Curved Bell-Arch Canvas Roof Canopy (Cream/Beige sun-lit upper slope + Forest/Navy color-block trim!)
    // Left half (sun-kissed)
    const leftGrad = ctx.createLinearGradient(tx, rearPeakY, tx - eaveX, eaveY);
    leftGrad.addColorStop(0, shade(pal.canvasTop, k * 1.04));
    leftGrad.addColorStop(0.68, shade(pal.canvasMid, k));
    leftGrad.addColorStop(1, shade(pal.accent, k * 1.05));
    ctx.fillStyle = leftGrad;
    ctx.beginPath();
    ctx.moveTo(tx, rearPeakY);
    ctx.quadraticCurveTo(tx - 54 * s, rearPeakY + 16 * s, tx - eaveX + sway * 0.45, eaveY);
    ctx.lineTo(tx - innerEaveX, innerEaveY);
    ctx.quadraticCurveTo(tx - 40 * s, archPeakY + 8 * s, tx, archPeakY);
    ctx.closePath();
    ctx.fill();

    // Right half (softly shaded for sculptural 3D roof volume)
    const rightGrad = ctx.createLinearGradient(tx, rearPeakY, tx + eaveX, eaveY);
    rightGrad.addColorStop(0, shade(pal.canvasMid, k * 0.98));
    rightGrad.addColorStop(0.68, shade(pal.canvasShade, k * 0.94));
    rightGrad.addColorStop(1, shade(pal.accentDark, k * 1.06));
    ctx.fillStyle = rightGrad;
    ctx.beginPath();
    ctx.moveTo(tx, rearPeakY);
    ctx.quadraticCurveTo(tx + 54 * s, rearPeakY + 16 * s, tx + eaveX + sway * 0.45, eaveY);
    ctx.lineTo(tx + innerEaveX, innerEaveY);
    ctx.quadraticCurveTo(tx + 40 * s, archPeakY + 8 * s, tx, archPeakY);
    ctx.closePath();
    ctx.fill();

    // Decorative fabric panel rib seams curving across the canopy
    ctx.strokeStyle = `rgba(30, 36, 30, ${(0.22 * k).toFixed(2)})`;
    ctx.lineWidth = 1.1 * s;
    for (const frac of [-0.62, -0.3, 0.3, 0.62]) {
      const rx0 = tx + frac * eaveX * 0.92;
      const ry0 = rearPeakY + Math.pow(Math.abs(frac), 1.45) * (eaveY - rearPeakY) + 3 * s;
      const rx1 = tx + frac * innerEaveX * 0.92;
      const ry1 = archPeakY + Math.pow(Math.abs(frac), 1.45) * (innerEaveY - archPeakY) + 2 * s;
      ctx.beginPath();
      ctx.moveTo(rx0, ry0);
      ctx.lineTo(rx1, ry1);
      ctx.stroke();
    }

    // Crisp gold-piped outer canvas arch trim & peak brass finial
    ctx.strokeStyle = shade(pal.trim, Math.max(k, 0.58));
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(tx - eaveX + sway * 0.45, eaveY);
    ctx.quadraticCurveTo(tx - 54 * s, rearPeakY + 16 * s, tx, rearPeakY);
    ctx.quadraticCurveTo(tx + 54 * s, rearPeakY + 16 * s, tx + eaveX + sway * 0.45, eaveY);
    ctx.stroke();

    // Inner archway soft shadow & cream hem piping
    ctx.strokeStyle = `rgba(255, 246, 224, ${(0.45 * k).toFixed(2)})`;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(tx - innerEaveX, innerEaveY);
    ctx.quadraticCurveTo(tx - 40 * s, archPeakY + 8 * s, tx, archPeakY);
    ctx.quadraticCurveTo(tx + 40 * s, archPeakY + 8 * s, tx + innerEaveX, innerEaveY);
    ctx.stroke();

    // Cute curved brass crown cap at the tent apex
    ctx.fillStyle = shade(pal.brass, Math.max(k, 0.68));
    ctx.beginPath();
    ctx.arc(tx, rearPeakY - 1 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(pal.woodDark, k);
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();

    // 4) Cozy draped mini fairy-light string / camp bunting gracefully strung under the arch!
    const stringLeftX = tx - 86 * s;
    const stringRightX = tx + 86 * s;
    const stringEdgeY = eaveY + 4 * s;
    const stringMidY = archPeakY + 2 * s;
    ctx.strokeStyle = `rgba(50, 42, 34, ${(0.55 * k).toFixed(2)})`;
    ctx.lineWidth = 1.0 * s;
    ctx.beginPath();
    ctx.moveTo(stringLeftX, stringEdgeY);
    ctx.quadraticCurveTo(tx - 42 * s, stringMidY + 10 * s, tx, archPeakY + 2 * s);
    ctx.quadraticCurveTo(tx + 42 * s, stringMidY + 10 * s, stringRightX, stringEdgeY);
    ctx.stroke();

    const bulbs = 7;
    const flagColors = [pal.accent, pal.trim, pal.rugA, pal.canvasTop];
    for (let i = 1; i <= bulbs; i++) {
      const u = i / (bulbs + 1);
      // Sample smooth arch curve from left eave -> center peak -> right eave
      let bx, by;
      if (u <= 0.5) {
        const p = quad(stringLeftX, stringEdgeY, tx - 42 * s, stringMidY + 10 * s, tx, archPeakY + 2 * s, u * 2);
        bx = p.x;
        by = p.y;
      } else {
        const p = quad(tx, archPeakY + 2 * s, tx + 42 * s, stringMidY + 10 * s, stringRightX, stringEdgeY, (u - 0.5) * 2);
        bx = p.x;
        by = p.y;
      }
      if (nightWarm > 0.35) {
        // Warm glowing fairy-light bulbs at sunset & night!
        const pulse = 0.85 + 0.15 * Math.sin(this.t * 3.4 + i * 1.1);
        const halo = ctx.createRadialGradient(bx, by + 2 * s, 0.5, bx, by + 2 * s, 10 * s * pulse);
        halo.addColorStop(0, `rgba(255, 240, 170, ${(0.88 * nightWarm).toFixed(2)})`);
        halo.addColorStop(0.5, `rgba(255, 198, 92, ${(0.35 * nightWarm).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(255, 180, 70, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(bx, by + 2 * s, 10 * s * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9db';
        ctx.beginPath();
        ctx.arc(bx, by + 2 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Cheerful tiny triangular camp bunting pennants in daytime!
        ctx.fillStyle = shade(flagColors[i % flagColors.length], k * 1.04);
        ctx.beginPath();
        ctx.moveTo(bx - 4 * s, by);
        ctx.lineTo(bx + 4 * s, by);
        ctx.lineTo(bx + sway * 0.25, by + 7.5 * s);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 5) Staked guy-ropes with mini brass tensioners & ground pegs
    ctx.strokeStyle = `rgba(244, 236, 214, ${(0.45 * k).toFixed(2)})`;
    ctx.lineWidth = 1.2 * s;
    for (const side of [-1, 1]) {
      const gx0 = tx + side * (eaveX - 2 * s) + sway * 0.4;
      const gx1 = tx + side * 124 * s;
      const gy1 = ty + 2 * s;
      ctx.beginPath();
      ctx.moveTo(gx0, eaveY + 1 * s);
      ctx.lineTo(gx1, gy1);
      ctx.stroke();
      // Little wooden/brass ground peg
      ctx.strokeStyle = shade(pal.brass, k);
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(gx1 + side * 2 * s, gy1 - 5 * s);
      ctx.lineTo(gx1 - side * 1 * s, gy1 + 2 * s);
      ctx.stroke();
      ctx.strokeStyle = `rgba(244, 236, 214, ${(0.45 * k).toFixed(2)})`;
      ctx.lineWidth = 1.2 * s;
    }

    ctx.restore();
  }

  /**
   * Cozy curved canvas valance & fairy-light edge in 1st-person POV when seated inside the tent
   * (rock-steady with camera; keeps >93% of the lake view crystal clear!).
   */
  drawFirstPersonTentCanopy(ctx) {
    if (!this.layout || this.sitBlend < 0.02) return;
    const L = this.layout;
    const s = this.s;
    const pal = this._tentPalette();
    const k = 0.44 + 0.56 * this.info.dl;
    const alpha = clamp(this.sitBlend, 0, 1);
    const nightWarm = clamp((0.84 - this.info.dl) / 0.55, 0.05, 1);

    const edgeDrop = 50 * s;
    const midDrop = 14 * s;
    const sway = Math.sin(this.t * 1.9) * 1.3 * s;

    ctx.save();
    ctx.globalAlpha = 0.9 * alpha;

    // Soft curved overhead inner canvas canopy arch
    const topGrad = ctx.createLinearGradient(0, 0, 0, edgeDrop);
    topGrad.addColorStop(0, shade(pal.innerDeep, k));
    topGrad.addColorStop(0.7, shade(pal.innerTop, k * 1.08));
    topGrad.addColorStop(1, shade(pal.accentDark, k * 1.1));
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(L.width, 0);
    ctx.lineTo(L.width, edgeDrop + sway);
    ctx.quadraticCurveTo(L.width * 0.72, midDrop + 6 * s, L.width * 0.5, midDrop);
    ctx.quadraticCurveTo(L.width * 0.28, midDrop + 6 * s, 0, edgeDrop + sway);
    ctx.closePath();
    ctx.fill();

    // Warm golden canvas hem piping along the curved valance
    ctx.strokeStyle = shade(pal.trim, Math.max(k, 0.58));
    ctx.lineWidth = 2.8 * s;
    ctx.beginPath();
    ctx.moveTo(0, edgeDrop + sway);
    ctx.quadraticCurveTo(L.width * 0.28, midDrop + 6 * s, L.width * 0.5, midDrop);
    ctx.quadraticCurveTo(L.width * 0.72, midDrop + 6 * s, L.width, edgeDrop + sway);
    ctx.stroke();

    // Rolled side curtain hints + warm wood corner poles hugging extreme far-left & far-right margins
    for (const side of [-1, 1]) {
      const px = side < 0 ? 14 * s : L.width - 14 * s;
      ctx.fillStyle = shade(pal.curtainDark, k * 1.05);
      ctx.beginPath();
      ctx.moveTo(side < 0 ? 0 : L.width, edgeDrop - 4 * s);
      ctx.quadraticCurveTo(px + side * -12 * s, L.height * 0.22, side < 0 ? 0 : L.width, L.height * 0.44);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = shade(pal.woodLight, k * 0.85);
      ctx.lineWidth = 5 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, edgeDrop - 6 * s);
      ctx.lineTo(side < 0 ? 4 * s : L.width - 4 * s, L.height * 0.4);
      ctx.stroke();
    }

    // Subtle twinkling fairy-lights along the top arch in 1st-person at dusk/night
    if (nightWarm > 0.28) {
      for (let i = 1; i <= 5; i++) {
        const u = i / 6;
        const bx = L.width * (0.14 + u * 0.72);
        const by = midDrop + Math.pow((u - 0.5) * 2, 2) * (edgeDrop - midDrop) * 0.52 + 4 * s;
        const halo = ctx.createRadialGradient(bx, by, 1, bx, by, 14 * s);
        halo.addColorStop(0, `rgba(255, 240, 170, ${(0.65 * nightWarm).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(255, 190, 80, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(bx, by, 14 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9db';
        ctx.beginPath();
        ctx.arc(bx, by, 2.4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  drawBody(ctx) {
    if (!this.layout || this.viewState?.visible === false) return;
    const { ax, fy, s, angBlend } = this._base();
    if (angBlend >= 0.48 && !this.isRearOrbitPose()) {
      this._drawSideBody(ctx, ax, fy, s);
      return;
    }
    const c = this.info;
    const o = c.outfit;
    const k = 0.5 + 0.5 * c.dl;
    const sit = clamp(this.sitBlend, 0, 1);
    const sitDrop = sit * 16 * s;
    const lean = this.lean * 7 * s;
    const walkBob = c.moving ? Math.abs(Math.sin(c.walkPhase)) * 3.2 * s : 0;
    const walkTilt = c.moving ? Math.sin(c.walkPhase) * 2.5 * s : 0;
    const stride = c.moving ? Math.sin(c.walkPhase) * 7.5 * s : 0;
    const liftL = c.moving ? Math.max(0, Math.sin(c.walkPhase)) * 5.5 * s : 0;
    const liftR = c.moving ? Math.max(0, -Math.sin(c.walkPhase)) * 5.5 * s : 0;
    const breath = Math.sin(this.t * (c.level === 'ok' ? 1.8 : 1.1)) * 1.2 * s - walkBob;
    const droop = this.droop * 3 * s;

    ctx.save();

    // Ground shadow under angler (only when standing outside tent; inside tent the stool casts shadow)
    if (sit < 0.5) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(ax, fy + 3 * s, 34 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Legs & shoes: smoothly seated bent knees on folding stool OR standing walking stride!
    if (sit >= 0.45) {
      // Seated hips/thighs resting comfortably on the folding stool + bent calves down to boots
      ctx.fillStyle = shade(o.pants, k * 0.92);
      ctx.beginPath();
      ctx.roundRect(ax - 17 * s, fy - 28 * s, 34 * s, 11 * s, 5 * s);
      ctx.fill();
      // Left & right slightly angled knees/calves
      ctx.fillStyle = shade(o.pants, k);
      ctx.beginPath();
      ctx.roundRect(ax - 18 * s, fy - 24 * s, 11 * s, 21 * s, 4 * s);
      ctx.roundRect(ax + 7 * s, fy - 24 * s, 11 * s, 21 * s, 4 * s);
      ctx.fill();
      // Boots planted firmly on groundsheet
      ctx.fillStyle = shade('#2b2622', k);
      ctx.beginPath();
      ctx.ellipse(ax - 13 * s, fy - 2 * s, 9.5 * s, 4.5 * s, -0.1, 0, Math.PI * 2);
      ctx.ellipse(ax + 13 * s, fy - 2 * s, 9.5 * s, 4.5 * s, 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = shade(o.pants, k);
      ctx.beginPath();
      ctx.roundRect(ax - 15 * s + stride * 0.45, fy - 42 * s - liftL * 0.5, 12 * s, 38 * s - liftL * 0.35, 4 * s);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(ax + 3 * s - stride * 0.45, fy - 42 * s - liftR * 0.5, 12 * s, 38 * s - liftR * 0.35, 4 * s);
      ctx.fill();
      ctx.fillStyle = shade('#2b2622', k);
      ctx.beginPath();
      ctx.ellipse(ax - 9 * s + stride * 0.5, fy - 3 * s - liftL, 9 * s, 4.5 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(ax + 9 * s - stride * 0.5, fy - 3 * s - liftR, 9 * s, 4.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Torso (lowered smoothly onto the stool when seated!)
    const hipY = fy - 38 * s + sitDrop;
    const topY = fy - 84 * s + sitDrop + breath;
    const sx = ax + lean * 0.6 + walkTilt;
    ctx.fillStyle = shade(o.shirt, k);
    ctx.beginPath();
    ctx.moveTo(ax - 17 * s, hipY);
    ctx.quadraticCurveTo(ax - 23 * s + lean * 0.3, (hipY + topY) * 0.5, sx - 19 * s, topY + 4 * s);
    ctx.quadraticCurveTo(sx, topY - 4 * s, sx + 19 * s, topY + 4 * s);
    ctx.quadraticCurveTo(ax + 23 * s + lean * 0.3, (hipY + topY) * 0.5, ax + 17 * s, hipY);
    ctx.closePath();
    ctx.fill();

    // Fishing-vest pockets + bag strap + belt
    ctx.fillStyle = shade(o.vest, k);
    ctx.globalAlpha = 0.85;
    ctx.fillRect(ax - 15 * s, hipY - 20 * s, 12 * s, 11 * s);
    ctx.fillRect(ax + 3 * s, hipY - 20 * s, 12 * s, 11 * s);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = shade('#3a2e22', k);
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 14 * s, topY + 6 * s);
    ctx.lineTo(ax + 14 * s, hipY - 4 * s);
    ctx.stroke();
    ctx.fillStyle = shade('#2a2420', k);
    ctx.fillRect(ax - 17 * s, hipY - 3 * s, 34 * s, 4 * s);

    // Neck & head (mostly hair seen from behind) & ears
    ctx.fillStyle = shade(SKIN, k);
    ctx.fillRect(sx - 4 * s, topY - 5 * s, 8 * s, 7 * s);
    const hx = sx + lean * 0.5;
    const hy = topY - 14 * s + droop;
    ctx.fillStyle = shade(SKIN, k);
    ctx.beginPath();
    ctx.arc(hx - 10.5 * s, hy + 2 * s, 2.4 * s, 0, Math.PI * 2);
    ctx.arc(hx + 10.5 * s, hy + 2 * s, 2.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade('#3a2a20', k);
    ctx.beginPath();
    ctx.ellipse(hx, hy + 1 * s, 10.6 * s, 10.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    this._drawHat(ctx, hx, hy, s, o, k);

    // Sweat drops when tired or straining
    if (c.level !== 'ok' || c.tension > 0.85) {
      for (let i = 0; i < 2; i++) {
        const phase = (this.t * 1.2 + i * 0.5) % 1;
        ctx.fillStyle = `rgba(170, 220, 255, ${(1 - phase).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(hx + (i ? 13 : -13) * s, hy - 4 * s + phase * 16 * s, 1.8 * s, 2.8 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /** Draws needs thought bubble & live chat speech bubble ABOVE the tent roof so they're always legible! */
  drawOverlays(ctx) {
    if (!this.layout || this.viewState?.visible === false) return;
    const { ax, fy, s } = this._base();
    const L = this.layout;
    const c = this.info;
    const sitDrop = clamp(this.sitBlend, 0, 1) * 16 * s;
    const lean = this.lean * 7 * s;
    const walkBob = c.moving ? Math.abs(Math.sin(c.walkPhase)) * 3.2 * s : 0;
    const walkTilt = c.moving ? Math.sin(c.walkPhase) * 2.5 * s : 0;
    const breath = Math.sin(this.t * (c.level === 'ok' ? 1.8 : 1.1)) * 1.2 * s - walkBob;
    const droop = this.droop * 3 * s;
    const topY = fy - 84 * s + sitDrop + breath;
    const sx = ax + lean * 0.6 + walkTilt;
    const hx = sx + lean * 0.5;
    const hy = topY - 14 * s + droop;

    ctx.save();

    // Thought bubble for needs
    if (c.issues.length) {
      const idx = Math.floor(this.t / 1.6) % c.issues.length;
      const bx = hx + 28 * s;
      const by = hy - 44 * s + Math.sin(this.t * 3) * 1.5 * s;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.beginPath();
      ctx.arc(bx, by, 13 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx - 11 * s, by + 14 * s, 3 * s, 0, Math.PI * 2);
      ctx.arc(bx - 16 * s, by + 20 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `${14 * s}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000';
      ctx.fillText(ISSUE_EMOJI[c.issues[idx]], bx, by + 1 * s);
    }

    // Live speech bubble above the tent peak when chatting!
    const now = performance.now();
    if (this.speechBubble.text && now < this.speechBubble.until) {
      const rem = (this.speechBubble.until - now) / 1000;
      const alpha = rem < 0.6 ? clamp(rem / 0.6, 0, 1) : 1;
      const raw = this.speechBubble.text.length > 56 ? this.speechBubble.text.slice(0, 55) + '…' : this.speechBubble.text;
      const lines = raw.length > 28 ? [raw.slice(0, 28).trim(), raw.slice(28).trim()] : [raw];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.max(11, Math.round(12 * s))}px system-ui, "Segoe UI", sans-serif`;
      const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const padX = 11 * s;
      const lineH = 15 * s;
      const bw = maxW + padX * 2;
      const bh = lines.length * lineH + 10 * s;
      const bx = clamp(hx, bw * 0.5 + 12, L.width - bw * 0.5 - 12);
      const by = hy - 54 * s - bh * 0.5;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - bw * 0.5, by - bh * 0.5, bw, bh, 11 * s);
      ctx.fill();
      ctx.stroke();

      // Pointer tail toward angler
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(bx - 5 * s, by + bh * 0.5 - 1);
      ctx.lineTo(bx + 5 * s, by + bh * 0.5 - 1);
      ctx.lineTo(bx, by + bh * 0.5 + 7 * s);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0c1f33';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        const ly = by - ((lines.length - 1) * lineH) * 0.5 + idx * lineH;
        ctx.fillText(line, bx, ly + 0.5);
      });
      ctx.restore();
    }

    ctx.restore();
  }

  _drawHat(ctx, hx, hy, s, o, k) {
    const hatColor = shade(o.hatColor, k);
    const bandColor = shade(o.band, k);
    ctx.save();
    if (o.hat === 'straw') {
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.ellipse(hx, hy - 6 * s, 25 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx, hy - 8 * s, 13 * s, 12 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(hx - 13 * s, hy - 8 * s);
      ctx.lineTo(hx + 13 * s, hy - 8 * s);
      ctx.stroke();
    } else if (o.hat === 'bucket') {
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.ellipse(hx, hy - 5 * s, 19 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx, hy - 6 * s, 12 * s, 11 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(hx - 12 * s, hy - 7 * s);
      ctx.lineTo(hx + 12 * s, hy - 7 * s);
      ctx.stroke();
    } else if (o.hat === 'cap') {
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.ellipse(hx, hy - 5 * s, 12 * s, 11 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = bandColor;
      ctx.fillRect(hx - 5 * s, hy - 6 * s, 10 * s, 3 * s);
    } else {
      // beanie with fold + pom-pom
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.ellipse(hx, hy - 4 * s, 12 * s, 13 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = bandColor;
      ctx.fillRect(hx - 12 * s, hy - 6 * s, 24 * s, 4 * s);
      ctx.fillStyle = shade('#ffffff', k);
      ctx.beginPath();
      ctx.arc(hx, hy - 18 * s, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawProps(ctx, ax, fy, s, k) {
    const c = this.info;

    // Fish bucket
    const bx = ax - 48 * s;
    ctx.fillStyle = shade('#3d6fa8', k);
    ctx.beginPath();
    ctx.moveTo(bx - 13 * s, fy - 24 * s);
    ctx.lineTo(bx + 13 * s, fy - 24 * s);
    ctx.lineTo(bx + 10 * s, fy - 2 * s);
    ctx.lineTo(bx - 10 * s, fy - 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade('#6fa0d6', k);
    ctx.beginPath();
    ctx.ellipse(bx, fy - 24 * s, 13 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade('#c8d4e0', k);
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.arc(bx, fy - 24 * s, 12 * s, Math.PI, 0);
    ctx.stroke();
    if (c.catches > 0) {
      const wob = Math.sin(this.t * 3) * 1.2 * s;
      ctx.fillStyle = shade('#f08a3c', k);
      ctx.beginPath();
      ctx.moveTo(bx - 4 * s, fy - 25 * s);
      ctx.lineTo(bx - 8 * s + wob, fy - 35 * s);
      ctx.lineTo(bx - 1 * s + wob, fy - 33 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = shade('#aebfcc', k);
      ctx.beginPath();
      ctx.moveTo(bx + 3 * s, fy - 25 * s);
      ctx.lineTo(bx + 8 * s - wob, fy - 36 * s);
      ctx.lineTo(bx + 11 * s - wob, fy - 32 * s);
      ctx.closePath();
      ctx.fill();
    }

    // Cooler box with food
    if (c.foodCount > 0) {
      const cx = ax - 90 * s;
      ctx.fillStyle = shade('#2f6fb8', k);
      ctx.fillRect(cx - 16 * s, fy - 20 * s, 32 * s, 18 * s);
      ctx.fillStyle = shade('#f1f5f9', k);
      ctx.fillRect(cx - 17 * s, fy - 24 * s, 34 * s, 6 * s);
      ctx.fillStyle = shade('#c8d4e0', k);
      ctx.fillRect(cx - 4 * s, fy - 27 * s, 8 * s, 3 * s);
    }

    // Landing net leaning on the left (hidden while angler is actively swinging it in hand!)
    if (c.netSize > 0 && !c.netActive) {
      const nx0 = ax - 70 * s;
      const hoopR = (7 + 12 * c.netSize) * s;
      const nx1 = ax - 86 * s;
      const ny1 = fy - (62 + 44 * c.netSize) * s;
      ctx.strokeStyle = shade('#8a6a3e', k);
      ctx.lineWidth = 3 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(nx0, fy - 2 * s);
      ctx.lineTo(nx1, ny1);
      ctx.stroke();
      ctx.fillStyle = 'rgba(210, 225, 235, 0.25)';
      ctx.strokeStyle = shade('#d8e2ea', k);
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.ellipse(nx1 - 2 * s, ny1 - hoopR * 0.75, hoopR * 0.8, hoopR, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 0.8 * s;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(nx1 - 2 * s + i * hoopR * 0.3, ny1 - hoopR * 1.6);
        ctx.lineTo(nx1 - 2 * s + i * hoopR * 0.3, ny1 + hoopR * 0.1);
        ctx.stroke();
      }
    }
  }

  /** Draws arms + hands over the rod (3rd-person rear OR 90-degree side profile!). */
  drawArms(ctx, rodGeom) {
    if (!this.layout || this.viewState?.visible === false) return;
    const { ax, fy, s, angBlend } = this._base();
    if (angBlend >= 0.48 && !this.isRearOrbitPose()) {
      this._drawSideArms(ctx, rodGeom, ax, fy, s);
      return;
    }
    const c = this.info;
    const o = c.outfit;
    const k = 0.5 + 0.5 * c.dl;
    const lean = this.lean * 7 * s;
    const walkBob = c.moving ? Math.abs(Math.sin(c.walkPhase)) * 3.2 * s : 0;
    const walkTilt = c.moving ? Math.sin(c.walkPhase) * 2.5 * s : 0;
    const breath = Math.sin(this.t * (c.level === 'ok' ? 1.8 : 1.1)) * 1.2 * s - walkBob;
    const sitDrop = clamp(this.sitBlend, 0, 1) * 16 * s;
    const topY = fy - 84 * s + sitDrop + breath;
    const sx = ax + lean * 0.6 + walkTilt;

    const shoulderR = { x: sx + 17 * s, y: topY + 8 * s };
    const shoulderL = { x: sx - 17 * s, y: topY + 8 * s };
    const grip = this.getGrip();

    // Left hand follows the reel handle (cranks while reeling / retrieving)
    const reel = quad(rodGeom.buttX, rodGeom.buttY, rodGeom.ctrlX, rodGeom.ctrlY, rodGeom.tipX, rodGeom.tipY, 0.12);
    const hub = { x: reel.x + 9, y: reel.y + 4 };
    let ang = 0.4;
    if (c.state === 'REELING' && c.isReeling) ang = performance.now() * 0.025;
    else if (c.state === 'RETRIEVING') ang = performance.now() * 0.032;
    const handL = { x: hub.x + Math.cos(ang) * 8, y: hub.y + Math.sin(ang) * 8 };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = shade(o.shirt, k);
    ctx.lineWidth = 9 * s;

    const arm = (from, to, bendX, bendY) => {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo((from.x + to.x) / 2 + bendX, (from.y + to.y) / 2 + bendY, to.x, to.y);
      ctx.stroke();
    };
    arm(shoulderR, grip, 10 * s, 12 * s);
    if (!c.netActive) {
      arm(shoulderL, handL, -8 * s, 14 * s);
    }

    ctx.fillStyle = shade(SKIN, k);
    ctx.beginPath();
    ctx.arc(grip.x, grip.y, 4.6 * s, 0, Math.PI * 2);
    if (!c.netActive) {
      ctx.arc(handL.x, handL.y, 4.4 * s, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }

  /**
   * Draws immersive 1st-person forearms & hands gripping the fishing rod and cranking the reel!
   */
  drawFirstPersonArms(ctx, rodGeom) {
    if (!this.layout) return;
    const L = this.layout;
    const s = this.s;
    const c = this.info;
    const o = c.outfit;
    const k = 0.55 + 0.45 * c.dl;

    // Right hand grips the cork handle near rod butt
    const gripPos = quad(rodGeom.buttX, rodGeom.buttY, rodGeom.ctrlX, rodGeom.ctrlY, rodGeom.tipX, rodGeom.tipY, 0.09);
    const armRBase = { x: L.width * 0.86, y: L.height + 56 * s };

    // Left hand turns the spinning reel crank mounted near t=0.21 (or backs off slightly when drag screams on surge!)
    const reelPos = quad(rodGeom.buttX, rodGeom.buttY, rodGeom.ctrlX, rodGeom.ctrlY, rodGeom.tipX, rodGeom.tipY, 0.21);
    const hub = { x: reelPos.x - 14, y: reelPos.y + 6 };
    let ang = 0.4;
    if (c.state === 'REELING' && c.isReeling) ang = performance.now() * 0.032;
    else if (c.state === 'RETRIEVING') ang = performance.now() * 0.036;
    else if (c.state === 'BITE') ang = 0.4 + Math.sin(performance.now() * 0.05) * 0.28;
    const dragBackoff = c.state === 'REELING' && c.isSurging && !c.isReeling ? 1 : 0;
    const handL = dragBackoff
      ? { x: hub.x - 24 * s, y: hub.y + 18 * s + Math.sin(performance.now() * 0.03) * 3 * s }
      : { x: hub.x + Math.cos(ang) * 11, y: hub.y + Math.sin(ang) * 11 };
    const armLBase = { x: L.width * 0.28, y: L.height + 64 * s };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawForearm = (base, hand, sleeveColor) => {
      // Soft ambient shadow
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.lineWidth = 30 * s;
      ctx.beginPath();
      ctx.moveTo(base.x + 4, base.y + 6);
      ctx.lineTo(hand.x + 4, hand.y + 6);
      ctx.stroke();

      // Shirt / raincoat sleeve
      const cuffX = base.x + (hand.x - base.x) * 0.72;
      const cuffY = base.y + (hand.y - base.y) * 0.72;
      ctx.strokeStyle = shade(sleeveColor, k);
      ctx.lineWidth = 28 * s;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(cuffX, cuffY);
      ctx.stroke();

      // Wrist + skin forearm into hand
      ctx.strokeStyle = shade(SKIN, k);
      ctx.lineWidth = 19 * s;
      ctx.beginPath();
      ctx.moveTo(cuffX, cuffY);
      ctx.lineTo(hand.x, hand.y);
      ctx.stroke();

      // Fingers / knuckles gripping rod or reel
      ctx.fillStyle = shade(SKIN, k * 1.04);
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 12.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shade('#a87a52', k);
      ctx.lineWidth = 1.8 * s;
      ctx.stroke();
    };

    // Left forearm (reel crank hand) hidden while left arm sweeps the landing net!
    if (!c.netActive) {
      drawForearm(armLBase, handL, o.shirt);
    }
    drawForearm(armRBase, gripPos, o.shirt);

    ctx.restore();
  }

  /**
   * Animates the active landing net sweeping out into the water and scooping up (Góc 1 & Góc 3)!
   */
  drawLandingNetAction(ctx, netAction, netItem, waterToScreen, cameraMode = 'third') {
    if (!this.layout || !netAction?.active) return;
    const L = this.layout;
    const c = this.info;
    const o = c.outfit;
    const k = 0.55 + 0.45 * c.dl;
    const p = clamp(netAction.elapsed / Math.max(0.05, netAction.duration), 0, 1);

    // Phase 1 (0..0.56): thrust out into water; Phase 2 (0.56..1): lift upward out of water
    const thrust = p < 0.56 ? Math.sin((p / 0.56) * Math.PI * 0.5) : 1 - ((p - 0.56) / 0.44) * 0.35;
    const lift = p >= 0.5 ? Math.sin(((p - 0.5) / 0.5) * Math.PI) : 0;

    const target = waterToScreen(netAction.targetWx, netAction.targetWy);
    const isFP = cameraMode === 'first';
    const baseScale = isFP ? this.s * 1.38 : this._base().s;
    const netSize = netAction.netSize || netItem?.netSize || 0;
    const isGaff = (netAction.netId || netItem?.id) === 'net_gaff';
    const isCrane = (netAction.netId || netItem?.id) === 'net_crane';

    // Origin shoulder/hand point
    let originX, originY, handleX, handleY;
    if (isFP) {
      originX = L.width * 0.16;
      originY = L.height + 52 * this.s;
      handleX = originX + (target.x - originX) * (0.28 + thrust * 0.18);
      handleY = originY + (target.y - originY) * (0.28 + thrust * 0.18) - lift * 28 * this.s;
    } else {
      const { ax, fy, s, angBlend } = this._base();
      const dir = this.viewState?.sideFacing < 0 ? -1 : 1;
      const sitDrop = clamp(this.sitBlend, 0, 1) * 16 * s;
      originX = angBlend >= 0.48 && !this.isRearOrbitPose() ? ax + 10 * s * dir : ax - 16 * s;
      originY = fy - 72 * s + sitDrop;
      handleX = originX + (target.x - originX) * (0.24 + thrust * 0.12);
      handleY = originY + (target.y - originY) * (0.24 + thrust * 0.12) - lift * 16 * s;
    }

    const hoopX = originX + (target.x - originX) * (0.35 + thrust * 0.65);
    const hoopY = originY + (target.y - originY) * (0.35 + thrust * 0.65) - lift * (isFP ? 56 : 32) * this.s;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (netSize > 0) {
      // Soft water shadow beneath hoop
      ctx.fillStyle = 'rgba(0, 14, 24, 0.28)';
      ctx.beginPath();
      ctx.ellipse(hoopX + 3, target.y + 4, (18 + netSize * 20) * baseScale, (7 + netSize * 7) * baseScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Net pole shaft extending from angler's hand to the hoop
      ctx.strokeStyle = isCrane ? '#cbd5e1' : isGaff ? '#94a3b8' : shade('#8a6238', k);
      ctx.lineWidth = (isCrane ? 6.5 : 4.2) * baseScale;
      ctx.beginPath();
      ctx.moveTo(handleX - (hoopX - handleX) * 0.18, handleY - (hoopY - handleY) * 0.18);
      ctx.lineTo(hoopX, hoopY);
      ctx.stroke();

      // Oval net hoop & woven translucent mesh bag
      const rx = (15 + netSize * 22) * baseScale;
      const ry = (8 + netSize * 11) * baseScale;
      const angle = Math.atan2(hoopY - handleY, hoopX - handleX);

      ctx.save();
      ctx.translate(hoopX, hoopY);
      ctx.rotate(angle * 0.25);

      // Deep hanging mesh sack
      ctx.fillStyle = 'rgba(210, 245, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(-rx, 0);
      ctx.quadraticCurveTo(0, ry * 2.3 + lift * 12, rx, 0);
      ctx.closePath();
      ctx.fill();

      // Woven cross-hatch mesh lines
      ctx.strokeStyle = 'rgba(235, 250, 255, 0.62)';
      ctx.lineWidth = 1.0 * baseScale;
      for (let i = -3; i <= 3; i++) {
        const mx = (i / 3.5) * rx;
        ctx.beginPath();
        ctx.moveTo(mx, -ry * 0.6);
        ctx.lineTo(mx * 0.72, ry * 1.45);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-rx * 0.78, ry * 0.55);
      ctx.quadraticCurveTo(0, ry * 1.2, rx * 0.78, ry * 0.55);
      ctx.stroke();

      // Outer hoop rim
      ctx.strokeStyle = isCrane ? '#facc15' : '#e2e8f0';
      ctx.lineWidth = (isCrane ? 4.0 : 2.8) * baseScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Silver gaff hook mounted beside rim for net_gaff
      if (isGaff) {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.6 * baseScale;
        ctx.beginPath();
        ctx.arc(rx * 0.85, -ry * 0.2, 7 * baseScale, -Math.PI * 0.4, Math.PI * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Bare-hand scoop grab animation when using net_none
      ctx.strokeStyle = 'rgba(220, 248, 255, 0.75)';
      ctx.lineWidth = 2.5 * baseScale;
      ctx.beginPath();
      ctx.ellipse(hoopX, hoopY, 16 * baseScale, 8 * baseScale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw angler's left arm gripping the net handle!
    if (isFP) {
      const cuffX = originX + (handleX - originX) * 0.68;
      const cuffY = originY + (handleY - originY) * 0.68;
      ctx.strokeStyle = shade(o.shirt, k);
      ctx.lineWidth = 28 * this.s;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(cuffX, cuffY);
      ctx.stroke();

      ctx.strokeStyle = shade(SKIN, k);
      ctx.lineWidth = 19 * this.s;
      ctx.beginPath();
      ctx.moveTo(cuffX, cuffY);
      ctx.lineTo(handleX, handleY);
      ctx.stroke();

      ctx.fillStyle = shade(SKIN, k * 1.04);
      ctx.beginPath();
      ctx.arc(handleX, handleY, 12.5 * this.s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const { s } = this._base();
      ctx.strokeStyle = shade(o.shirt, k);
      ctx.lineWidth = 9 * s;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(handleX, handleY);
      ctx.stroke();
      ctx.fillStyle = shade(SKIN, k);
      ctx.beginPath();
      ctx.arc(handleX, handleY, 4.8 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp scooping spray ring at water entry
    if (p > 0.25 && p < 0.85) {
      const spAlpha = Math.sin(((p - 0.25) / 0.6) * Math.PI) * 0.7;
      ctx.strokeStyle = `rgba(180, 250, 245, ${spAlpha.toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(target.x, target.y, (22 + p * 26) * this.s, (9 + p * 10) * this.s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  // ===========================================================================
  // 90-DEGREE SIDE-PROFILE VIEW ("Góc nghiêng 90° từ xa") — Facing RIGHT →
  // ===========================================================================

  _drawSideTentBack(ctx, tx, ty, s, ax, fy, curS) {
    const c = this.info;
    const pal = this._tentPalette();
    const k = 0.46 + 0.54 * c.dl;
    const sway = Math.sin(this.t * 1.9) * 1.1 * s;
    const nightWarm = clamp((0.86 - c.dl) / 0.58, 0.14, 1);

    const backX = tx - 68 * s;
    const frontX = tx + 42 * s;
    const peakBackY = ty - 118 * s;
    const peakFrontY = ty - 128 * s;
    const dir = this.viewState?.sideFacing < 0 ? -1 : 1;

    ctx.save();
    if (dir < 0) {
      ctx.translate(tx * 2, 0);
      ctx.scale(-1, 1);
    }
    // 1) Soft pier shadow + flat side-view waterproof mat & striped camp rug
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(tx - 8 * s, ty + 3 * s, 78 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(pal.mat, k);
    ctx.fillRect(backX - 4 * s, ty - 4 * s, 118 * s, 6 * s);
    ctx.fillStyle = shade(pal.rugB, k * 0.94);
    ctx.fillRect(tx - 46 * s, ty - 5 * s, 82 * s, 4 * s);
    ctx.fillStyle = shade(pal.rugA, k);
    ctx.fillRect(tx - 42 * s, ty - 4 * s, 74 * s, 1.8 * s);

    // 2) Shaded curved interior back-wall of the bell-arch tent seen from 90° side
    const innerGrad = ctx.createLinearGradient(backX, ty - 90 * s, frontX, ty);
    innerGrad.addColorStop(0, shade(pal.innerDeep, k));
    innerGrad.addColorStop(0.55, nightWarm > 0.35 ? shade('#6e512e', 0.55 + nightWarm * 0.45) : shade(pal.innerTop, k));
    innerGrad.addColorStop(1, shade(pal.innerTop, k * 0.9));
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.moveTo(backX, ty - 2 * s);
    ctx.quadraticCurveTo(backX - 4 * s, ty - 62 * s, tx - 26 * s, peakBackY);
    ctx.quadraticCurveTo(tx + 8 * s, peakFrontY - 4 * s, frontX, peakFrontY + 8 * s);
    ctx.lineTo(frontX - 6 * s, ty - 2 * s);
    ctx.closePath();
    ctx.fill();

    // Inner far wooden support pole
    ctx.strokeStyle = shade(pal.woodDark, k * 1.05);
    ctx.lineWidth = 3.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(frontX - 6 * s, peakFrontY + 12 * s);
    ctx.lineTo(frontX - 6 * s, ty - 2 * s);
    ctx.moveTo(tx - 26 * s, peakBackY + 4 * s);
    ctx.lineTo(frontX + 2 * s, peakFrontY + 6 * s);
    ctx.stroke();

    // 3) Warm hanging brass camp lantern beneath front awning overhang!
    const flicker = 0.94 + Math.sin(this.t * 9.5) * 0.04 + Math.cos(this.t * 5.2) * 0.02;
    const lx = frontX - 6 * s;
    const ly = peakFrontY + 26 * s;
    const glowR = (48 + nightWarm * 42) * s * flicker;
    const glow = ctx.createRadialGradient(lx, ly, 2 * s, lx, ly + 18 * s, glowR);
    glow.addColorStop(0, `rgba(255, 238, 165, ${(0.56 * nightWarm).toFixed(3)})`);
    glow.addColorStop(0.42, `rgba(255, 192, 88, ${(0.24 * nightWarm).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly + 12 * s, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = shade(pal.brass, Math.max(k, 0.7));
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(lx, peakFrontY + 10 * s);
    ctx.lineTo(lx, ly - 5 * s);
    ctx.stroke();
    ctx.fillStyle = shade(pal.brass, Math.max(k, 0.72));
    ctx.beginPath();
    ctx.moveTo(lx - 6 * s, ly - 2 * s);
    ctx.quadraticCurveTo(lx, ly - 7.5 * s, lx + 6 * s, ly - 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = nightWarm > 0.25 ? '#fef08a' : shade('#f8fafc', k);
    ctx.beginPath();
    ctx.ellipse(lx, ly + 2 * s, 3.8 * s, 4.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx, ly + 1.5 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();

    // 4) Side-view tackle props neatly stacked behind chair (cooler + bucket + leaning net)
    const propX = tx - 28 * s;
    if (c.foodCount > 0) {
      ctx.fillStyle = shade('#2f6fb8', k);
      ctx.fillRect(propX - 24 * s, ty - 20 * s, 26 * s, 17 * s);
      ctx.fillStyle = shade('#f1f5f9', k);
      ctx.fillRect(propX - 25 * s, ty - 24 * s, 28 * s, 5 * s);
    }
    // Blue fish bucket beside chair
    const bx = tx + 24 * s;
    ctx.fillStyle = shade('#3d6fa8', k);
    ctx.beginPath();
    ctx.moveTo(bx - 10 * s, ty - 21 * s);
    ctx.lineTo(bx + 10 * s, ty - 21 * s);
    ctx.lineTo(bx + 8 * s, ty - 2 * s);
    ctx.lineTo(bx - 8 * s, ty - 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade('#6fa0d6', k);
    ctx.beginPath();
    ctx.ellipse(bx, ty - 21 * s, 10 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    if (c.catches > 0) {
      const wob = Math.sin(this.t * 3) * 1.1 * s;
      ctx.fillStyle = shade('#f08a3c', k);
      ctx.beginPath();
      ctx.moveTo(bx, ty - 22 * s);
      ctx.lineTo(bx + 7 * s + wob, ty - 32 * s);
      ctx.lineTo(bx + 2 * s + wob, ty - 30 * s);
      ctx.closePath();
      ctx.fill();
    }
    // Leaning net behind chair if owned & not actively scooping
    if (c.netSize > 0 && !c.netActive) {
      const nx0 = tx - 14 * s;
      const nx1 = tx - 38 * s;
      const ny1 = ty - (58 + 34 * c.netSize) * s;
      const hoopR = (6 + 10 * c.netSize) * s;
      ctx.strokeStyle = shade('#8a6a3e', k);
      ctx.lineWidth = 2.8 * s;
      ctx.beginPath();
      ctx.moveTo(nx0, ty - 2 * s);
      ctx.lineTo(nx1, ny1);
      ctx.stroke();
      ctx.fillStyle = 'rgba(210, 225, 235, 0.26)';
      ctx.strokeStyle = shade('#d8e2ea', k);
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.ellipse(nx1 - 2 * s, ny1 - hoopR * 0.65, hoopR * 0.72, hoopR, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // 5) Side-profile folding camp chair right beneath seated angler!
    const inTent = Math.abs((c.wx ?? 0.54) - 0.54) <= 0.105;
    const stX = inTent ? ax : tx;
    const stY = inTent ? fy : ty - 2 * s;
    const stS = inTent ? curS : s;
    this._drawSideFoldingStool(ctx, stX, stY, stS, pal.chair, pal.woodLight, k);
  }

  _drawSideFoldingStool(ctx, sx, sy, s, seatColor, woodColor, k) {
    const seatY = sy - 24 * s;
    const dir = this.viewState?.sideFacing < 0 ? -1 : 1;
    ctx.save();
    if (dir < 0) {
      ctx.translate(sx * 2, 0);
      ctx.scale(-1, 1);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1 * s, 20 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crossed wooden X-legs seen from side + angled rear backrest frame leaning slightly back-left
    ctx.strokeStyle = shade(woodColor || '#c89e68', k);
    ctx.lineWidth = 3.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 15 * s, sy - 1 * s);
    ctx.lineTo(sx + 13 * s, seatY + 1 * s);
    ctx.moveTo(sx + 15 * s, sy - 1 * s);
    ctx.lineTo(sx - 12 * s, seatY + 1 * s);
    // Backrest support rail leaning gently back-left
    ctx.moveTo(sx - 12 * s, seatY + 1 * s);
    ctx.lineTo(sx - 19 * s, seatY - 26 * s);
    ctx.stroke();

    // Side canvas backrest cushion + horizontal seat cushion
    ctx.fillStyle = shade(seatColor, k * 0.94);
    ctx.beginPath();
    ctx.moveTo(sx - 15 * s, seatY - 2 * s);
    ctx.lineTo(sx - 22 * s, seatY - 24 * s);
    ctx.lineTo(sx - 15 * s, seatY - 25 * s);
    ctx.lineTo(sx - 9 * s, seatY - 2 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = shade(seatColor, k * 1.06);
    ctx.beginPath();
    ctx.roundRect(sx - 16 * s, seatY - 3 * s, 32 * s, 7 * s, 3 * s);
    ctx.fill();

    // Side wooden armrest
    ctx.fillStyle = shade(woodColor || '#c89e68', k * 1.08);
    ctx.beginPath();
    ctx.roundRect(sx - 14 * s, seatY - 14 * s, 26 * s, 4 * s, 2 * s);
    ctx.fill();
    ctx.restore();
  }

  _drawSideBody(ctx, ax, fy, s) {
    const c = this.info;
    const o = c.outfit;
    const k = 0.5 + 0.5 * c.dl;
    const sit = clamp(this.sitBlend, 0, 1);
    const sitDrop = sit * 16 * s;
    const lean = this.lean * 9 * s; // Negative lean tilts back-left while reeling/charging; positive tilts forward-right!
    const walkBob = c.moving ? Math.abs(Math.sin(c.walkPhase)) * 3.2 * s : 0;
    const stride = c.moving ? Math.sin(c.walkPhase) * 10 * s : 0;
    const breath = Math.sin(this.t * (c.level === 'ok' ? 1.8 : 1.1)) * 1.2 * s - walkBob;
    const droop = this.droop * 3 * s;
    const dir = this.viewState?.sideFacing < 0 ? -1 : 1;

    ctx.save();
    if (dir < 0) {
      ctx.translate(ax * 2, 0);
      ctx.scale(-1, 1);
    }
    if (sit < 0.5) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
      ctx.beginPath();
      ctx.ellipse(ax, fy + 2 * s, 22 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1) Side-profile legs & boots facing RIGHT →
    if (sit >= 0.45) {
      // Far leg slightly darker for crisp 3D depth
      ctx.fillStyle = shade(o.pants, k * 0.82);
      ctx.beginPath();
      ctx.roundRect(ax - 6 * s, fy - 27 * s, 26 * s, 10 * s, 4 * s);
      ctx.roundRect(ax + 12 * s, fy - 25 * s, 9 * s, 22 * s, 4 * s);
      ctx.fill();
      ctx.fillStyle = shade('#231f1b', k);
      ctx.beginPath();
      ctx.ellipse(ax + 20 * s, fy - 3 * s, 9.5 * s, 4.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Near leg in foreground
      ctx.fillStyle = shade(o.pants, k * 1.02);
      ctx.beginPath();
      ctx.roundRect(ax - 10 * s, fy - 26 * s, 26 * s, 10.5 * s, 4.5 * s);
      ctx.roundRect(ax + 7 * s, fy - 23 * s, 10 * s, 20 * s, 4 * s);
      ctx.fill();
      ctx.fillStyle = shade('#2f2924', k * 1.05);
      ctx.beginPath();
      ctx.ellipse(ax + 15 * s, fy - 2.5 * s, 10 * s, 4.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Standing / walking side-profile stride
      ctx.fillStyle = shade(o.pants, k * 0.84);
      ctx.beginPath();
      ctx.roundRect(ax - 5 * s - stride * 0.5, fy - 42 * s, 11 * s, 38 * s, 4 * s);
      ctx.fill();
      ctx.fillStyle = shade('#24201c', k);
      ctx.beginPath();
      ctx.ellipse(ax + 3 * s - stride * 0.6, fy - 3 * s, 9.5 * s, 4.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = shade(o.pants, k * 1.02);
      ctx.beginPath();
      ctx.roundRect(ax - 6 * s + stride * 0.5, fy - 42 * s, 11 * s, 38 * s, 4 * s);
      ctx.fill();
      ctx.fillStyle = shade('#312b25', k);
      ctx.beginPath();
      ctx.ellipse(ax + 3 * s + stride * 0.6, fy - 3 * s, 9.5 * s, 4.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2) Side-profile torso (shirt + vest side + pocket + belt) leaning smoothly with cast/fight!
    const hipX = ax - 2 * s;
    const hipY = fy - 36 * s + sitDrop;
    const topX = ax + lean * 0.75;
    const topY = fy - 82 * s + sitDrop + breath;

    ctx.fillStyle = shade(o.shirt, k);
    ctx.beginPath();
    ctx.moveTo(hipX - 11 * s, hipY);
    ctx.quadraticCurveTo(hipX - 13 * s + lean * 0.35, (hipY + topY) * 0.5, topX - 11 * s, topY + 5 * s);
    ctx.quadraticCurveTo(topX + 2 * s, topY - 3 * s, topX + 12 * s, topY + 6 * s);
    ctx.quadraticCurveTo(hipX + 14 * s + lean * 0.35, (hipY + topY) * 0.5, hipX + 11 * s, hipY);
    ctx.closePath();
    ctx.fill();

    // Fishing vest side panel & pocket
    ctx.fillStyle = shade(o.vest, k * 0.96);
    ctx.beginPath();
    ctx.roundRect(hipX - 9 * s + lean * 0.25, hipY - 32 * s, 19 * s, 28 * s, 4 * s);
    ctx.fill();
    ctx.fillStyle = shade(o.vest, k * 0.8);
    ctx.fillRect(hipX - 3 * s + lean * 0.2, hipY - 17 * s, 10 * s, 9 * s);
    ctx.fillStyle = shade('#2a2420', k);
    ctx.fillRect(hipX - 11 * s, hipY - 3 * s, 22 * s, 4 * s);

    // 3) Neck & Side-Profile Head facing RIGHT →
    ctx.fillStyle = shade(SKIN, k);
    ctx.fillRect(topX - 3 * s, topY - 5 * s, 7 * s, 7 * s);
    const hx = topX + 2 * s + lean * 0.35;
    const hy = topY - 13 * s + droop;

    // Face silhouette (warm skin) + small nose bump facing RIGHT
    ctx.fillStyle = shade(SKIN, k * 1.03);
    ctx.beginPath();
    ctx.ellipse(hx + 1 * s, hy + 1 * s, 9.8 * s, 10.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Nose profile pointing right
    ctx.beginPath();
    ctx.moveTo(hx + 9.5 * s, hy - 1 * s);
    ctx.lineTo(hx + 12.6 * s, hy + 2.2 * s);
    ctx.lineTo(hx + 9.4 * s, hy + 3.8 * s);
    ctx.closePath();
    ctx.fill();
    // Crisp eye dot looking forward-right over the lake!
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(hx + 6.8 * s, hy - 1.2 * s, 1.35 * s, 0, Math.PI * 2);
    ctx.fill();

    // Back hair cap + side ear
    ctx.fillStyle = shade('#3a2a20', k);
    ctx.beginPath();
    ctx.arc(hx - 1.2 * s, hy + 0.5 * s, 10.2 * s, Math.PI * 0.55, Math.PI * 1.68);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(SKIN, k * 0.96);
    ctx.beginPath();
    ctx.arc(hx - 1.5 * s, hy + 2 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();

    this._drawSideHat(ctx, hx, hy, s, o, k);

    // Sweat drops & dynamic strain marks when tired, hooking hard, or battling a surging fish!
    if (c.level !== 'ok' || c.tension > 0.72 || c.isSurging || (c.hooksetArc || 0) > 0.25) {
      for (let i = 0; i < 2; i++) {
        const phase = (this.t * 1.4 + i * 0.5) % 1;
        ctx.fillStyle = `rgba(170, 220, 255, ${(1 - phase).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(hx + (6 + i * 5) * s, hy - 5 * s + phase * 15 * s, 1.7 * s, 2.7 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if ((c.hooksetArc || 0) > 0.18) {
      // Crisp side-profile kinetic effort lines behind angler on explosive hookset!
      ctx.strokeStyle = `rgba(255, 232, 130, ${(c.hooksetArc * 0.85).toFixed(2)})`;
      ctx.lineWidth = 2.2 * s;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const ly = topY - (4 - i * 10) * s;
        ctx.beginPath();
        ctx.moveTo(topX - 18 * s, ly);
        ctx.lineTo(topX - (28 + i * 3) * s, ly - 4 * s);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawSideHat(ctx, hx, hy, s, o, k) {
    const hatColor = shade(o.hatColor, k);
    const bandColor = shade(o.band, k);
    ctx.save();
    if (o.hat === 'straw') {
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.ellipse(hx + 1 * s, hy - 6 * s, 22 * s, 5.2 * s, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx, hy - 8 * s, 11.5 * s, 11 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 2.8 * s;
      ctx.beginPath();
      ctx.moveTo(hx - 11.5 * s, hy - 8 * s);
      ctx.lineTo(hx + 11.5 * s, hy - 8 * s);
      ctx.stroke();
    } else if (o.hat === 'bucket') {
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.ellipse(hx + 1 * s, hy - 5 * s, 17 * s, 4.5 * s, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx, hy - 6 * s, 11 * s, 10 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = bandColor;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(hx - 11 * s, hy - 6 * s);
      ctx.lineTo(hx + 11 * s, hy - 6 * s);
      ctx.stroke();
    } else if (o.hat === 'cap') {
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.arc(hx, hy - 4 * s, 11 * s, Math.PI, 0);
      ctx.fill();
      // Cap visor pointing boldly RIGHT toward the lake!
      ctx.fillStyle = bandColor;
      ctx.beginPath();
      ctx.moveTo(hx + 7 * s, hy - 5.5 * s);
      ctx.quadraticCurveTo(hx + 18 * s, hy - 5 * s, hx + 20 * s, hy - 2 * s);
      ctx.lineTo(hx + 7 * s, hy - 2.5 * s);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = hatColor;
      ctx.beginPath();
      ctx.arc(hx, hy - 4 * s, 11.2 * s, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = bandColor;
      ctx.fillRect(hx - 11.2 * s, hy - 6 * s, 22.4 * s, 4 * s);
      ctx.beginPath();
      ctx.arc(hx - 1 * s, hy - 17 * s, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawSideArms(ctx, rodGeom, ax, fy, s) {
    const c = this.info;
    const o = c.outfit;
    const k = 0.5 + 0.5 * c.dl;
    const lean = this.lean * 9 * s;
    const walkBob = c.moving ? Math.abs(Math.sin(c.walkPhase)) * 3.2 * s : 0;
    const breath = Math.sin(this.t * (c.level === 'ok' ? 1.8 : 1.1)) * 1.2 * s - walkBob;
    const sitDrop = clamp(this.sitBlend, 0, 1) * 16 * s;
    const dir = this.viewState?.sideFacing < 0 ? -1 : 1;
    const shoulder = { x: ax + dir * (4 * s + lean * 0.72), y: fy - 73 * s + sitDrop + breath };
    const grip = this.getGrip();

    const reel = quad(rodGeom.buttX, rodGeom.buttY, rodGeom.ctrlX, rodGeom.ctrlY, rodGeom.tipX, rodGeom.tipY, 0.14);
    let ang = 0.4;
    if (c.state === 'REELING' && c.isReeling) ang = performance.now() * 0.032;
    else if (c.state === 'RETRIEVING') ang = performance.now() * 0.035;
    else if (c.state === 'BITE') ang = 0.4 + Math.sin(performance.now() * 0.05) * 0.3;
    const dragBackoff = c.state === 'REELING' && c.isSurging && !c.isReeling;
    const handCrank = dragBackoff
      ? { x: reel.x - 8 * s * dir, y: reel.y + 8 * s }
      : { x: reel.x + Math.cos(ang) * 6.5 * s, y: reel.y + 4 * s + Math.sin(ang) * 6.5 * s };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Far hand reaching to reel crank
    if (!c.netActive) {
      ctx.strokeStyle = shade(o.shirt, k * 0.86);
      ctx.lineWidth = 8.2 * s;
      ctx.beginPath();
      ctx.moveTo(shoulder.x + 2 * s * dir, shoulder.y);
      ctx.quadraticCurveTo((shoulder.x + handCrank.x) * 0.5 + 4 * s * dir, (shoulder.y + handCrank.y) * 0.5 + 12 * s, handCrank.x, handCrank.y);
      ctx.stroke();
      ctx.fillStyle = shade(SKIN, k * 0.92);
      ctx.beginPath();
      ctx.arc(handCrank.x, handCrank.y, 4.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Near foreground arm gripping rod butt
    ctx.strokeStyle = shade(o.shirt, k * 1.04);
    ctx.lineWidth = 9 * s;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.quadraticCurveTo((shoulder.x + grip.x) * 0.5 - 2 * s * dir, (shoulder.y + grip.y) * 0.5 + 13 * s, grip.x, grip.y);
    ctx.stroke();
    ctx.fillStyle = shade(SKIN, k * 1.04);
    ctx.beginPath();
    ctx.arc(grip.x, grip.y, 4.8 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawSideTentFront(ctx, tx, ty, s) {
    const pal = this._tentPalette();
    const c = this.info;
    const k = 0.48 + 0.52 * c.dl;
    const sway = Math.sin(this.t * 1.9) * 1.1 * s;
    const nightWarm = clamp((0.86 - c.dl) / 0.58, 0.08, 1);

    const backX = tx - 68 * s;
    const frontX = tx + 42 * s;
    const peakBackY = ty - 118 * s;
    const peakFrontY = ty - 128 * s;
    const eaveBackY = ty - 72 * s;
    const eaveFrontY = ty - 92 * s;
    const dir = this.viewState?.sideFacing < 0 ? -1 : 1;

    ctx.save();
    if (dir < 0) {
      ctx.translate(tx * 2, 0);
      ctx.scale(-1, 1);
    }
    // 1) Rear-left side canvas wall panel (leaves right front completely open so angler is 100% visible!)
    const wallGrad = ctx.createLinearGradient(backX, eaveBackY, tx - 14 * s, ty);
    wallGrad.addColorStop(0, shade(pal.canvasMid, k));
    wallGrad.addColorStop(1, shade(pal.canvasShade, k * 0.9));
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.moveTo(backX, ty - 2 * s);
    ctx.quadraticCurveTo(backX - 4 * s, ty - 42 * s, backX + 4 * s, eaveBackY);
    ctx.lineTo(tx - 24 * s, eaveBackY - 4 * s);
    ctx.quadraticCurveTo(tx - 28 * s, ty - 38 * s, tx - 30 * s, ty - 2 * s);
    ctx.closePath();
    ctx.fill();

    // Cute arched side mesh window on the back-left canvas wall!
    const wx0 = tx - 46 * s;
    const wy0 = ty - 42 * s;
    ctx.fillStyle = nightWarm > 0.35
      ? `rgba(255, 214, 128, ${(0.25 + nightWarm * 0.38).toFixed(2)})`
      : `rgba(185, 224, 240, ${(0.18 + 0.14 * c.dl).toFixed(2)})`;
    ctx.strokeStyle = shade(pal.trim, k * 0.85);
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.ellipse(wx0, wy0, 8.5 * s, 14 * s, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2) Sculpted curved side-profile Bell-Arch Roof Canopy sweeping forward over the angler!
    const roofGrad = ctx.createLinearGradient(tx - 20 * s, peakFrontY, tx + 10 * s, eaveFrontY);
    roofGrad.addColorStop(0, shade(pal.canvasTop, k * 1.05));
    roofGrad.addColorStop(0.68, shade(pal.canvasMid, k));
    roofGrad.addColorStop(1, shade(pal.accent, k * 1.04));
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(backX + 2 * s, eaveBackY + 2 * s);
    ctx.quadraticCurveTo(tx - 48 * s, peakBackY + 14 * s, tx - 26 * s, peakBackY);
    ctx.quadraticCurveTo(tx + 10 * s, peakFrontY - 6 * s, frontX + 6 * s, peakFrontY + 4 * s);
    ctx.quadraticCurveTo(frontX + 14 * s, eaveFrontY - 12 * s, frontX + 12 * s + sway * 0.4, eaveFrontY);
    ctx.quadraticCurveTo(tx - 4 * s, eaveFrontY + 4 * s, backX + 2 * s, eaveBackY + 2 * s);
    ctx.closePath();
    ctx.fill();

    // Gold-piped roof trim + subtle canvas panel seams
    ctx.strokeStyle = shade(pal.trim, Math.max(k, 0.58));
    ctx.lineWidth = 2.3 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(backX + 2 * s, eaveBackY + 2 * s);
    ctx.quadraticCurveTo(tx - 4 * s, eaveFrontY + 4 * s, frontX + 12 * s + sway * 0.4, eaveFrontY);
    ctx.stroke();

    // Brass finials on front & rear roof ridge peaks
    ctx.fillStyle = shade(pal.brass, Math.max(k, 0.68));
    ctx.beginPath();
    ctx.arc(tx - 26 * s, peakBackY - 1 * s, 3.4 * s, 0, Math.PI * 2);
    ctx.arc(frontX + 5 * s, peakFrontY + 3 * s, 3.8 * s, 0, Math.PI * 2);
    ctx.fill();

    // 3) Front vertical wooden awning pole with brass ferrules + rolled-up side curtain tie-back
    const px = frontX + 2 * s;
    ctx.strokeStyle = shade(pal.woodLight, k);
    ctx.lineWidth = 3.8 * s;
    ctx.beginPath();
    ctx.moveTo(px, eaveFrontY - 2 * s);
    ctx.lineTo(px, ty - 1 * s);
    ctx.stroke();
    ctx.fillStyle = shade(pal.brass, Math.max(k, 0.65));
    ctx.fillRect(px - 2.4 * s, (eaveFrontY + ty) * 0.5, 4.8 * s, 3 * s);

    // Tied rolled-up curtain bundle hugging the back-left upright edge
    ctx.fillStyle = shade(pal.curtain, k);
    ctx.beginPath();
    ctx.ellipse(tx - 25 * s, ty - 42 * s, 6.5 * s, 26 * s, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(pal.trim, Math.max(k, 0.62));
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.moveTo(tx - 31 * s, ty - 40 * s);
    ctx.lineTo(tx - 19 * s, ty - 40 * s);
    ctx.stroke();

    // 4) Draped mini fairy lights / bunting pennants along the horizontal side roof eave!
    const bulbs = 6;
    const flagColors = [pal.accent, pal.trim, pal.rugA, pal.canvasTop];
    for (let i = 1; i <= bulbs; i++) {
      const u = i / (bulbs + 1);
      const bx = backX + 8 * s + (frontX + 4 * s - (backX + 8 * s)) * u;
      const by = eaveBackY + (eaveFrontY - eaveBackY) * u + Math.sin(u * Math.PI) * 5 * s;
      if (nightWarm > 0.35) {
        const pulse = 0.85 + 0.15 * Math.sin(this.t * 3.4 + i * 1.1);
        const halo = ctx.createRadialGradient(bx, by + 2 * s, 0.5, bx, by + 2 * s, 9 * s * pulse);
        halo.addColorStop(0, `rgba(255, 240, 170, ${(0.88 * nightWarm).toFixed(2)})`);
        halo.addColorStop(1, 'rgba(255, 180, 70, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(bx, by + 2 * s, 9 * s * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9db';
        ctx.beginPath();
        ctx.arc(bx, by + 2 * s, 2.0 * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = shade(flagColors[i % flagColors.length], k * 1.04);
        ctx.beginPath();
        ctx.moveTo(bx - 3.6 * s, by);
        ctx.lineTo(bx + 3.6 * s, by);
        ctx.lineTo(bx + sway * 0.25, by + 6.8 * s);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 5) Rear-left staked guy-rope & brass ground peg
    ctx.strokeStyle = `rgba(244, 236, 214, ${(0.45 * k).toFixed(2)})`;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(backX + 4 * s, eaveBackY + 2 * s);
    ctx.lineTo(backX - 18 * s, ty + 1 * s);
    ctx.stroke();
    ctx.strokeStyle = shade(pal.brass, k);
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.moveTo(backX - 20 * s, ty - 4 * s);
    ctx.lineTo(backX - 17 * s, ty + 2 * s);
    ctx.stroke();

    ctx.restore();
  }
}
