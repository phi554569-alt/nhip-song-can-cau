/**
 * High-Craft Procedural Fishing Rod & Reel Renderer:
 * - Renders detailed multi-layered tapered rod blanks with 3D cylindrical specular highlights,
 *   ergonomic grips (rattan/cork/split-EVA/gilded), machined reel seats, ceramic-lined guide rings,
 *   style-specific wraps (bamboo nodes, carbon X-weave, carp lacquer, frost crystal, dragon scales,
 *   celestial starlight, ancient runes), tier-aware spinning/baitcaster/electric reels, and glowing skins!
 * - Shared across live gameplay (Góc 3, Góc 1, Góc 90°), Shop preview cards, and Inventory loadout portrait.
 */

import { ROD_SKIN_BY_ID } from '../core/expansionSystems.js?v=21';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function quadPoint(x0, y0, cx, cy, x1, y1, t) {
  const inv = 1 - t;
  return {
    x: inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
    y: inv * inv * y0 + 2 * inv * t * cy + t * t * y1,
  };
}

function quadTangent(x0, y0, cx, cy, x1, y1, t) {
  const dx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx);
  const dy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
  const len = Math.hypot(dx, dy) || 1;
  return { tx: dx / len, ty: dy / len };
}

function getReelPalette(reelId) {
  switch (reelId) {
    case 'reel_bearing':
      return { body: '#334155', rim: '#cbd5e1', spool: '#38bdf8', crank: '#e2e8f0', kind: 'spin' };
    case 'reel_highspeed':
      return { body: '#1f2937', rim: '#f87171', spool: '#ef4444', crank: '#fde047', kind: 'spin' };
    case 'reel_baitcaster':
      return { body: '#18181b', rim: '#f59e0b', spool: '#fbbf24', crank: '#fef08a', kind: 'baitcaster' };
    case 'reel_electric':
      return { body: '#0f172a', rim: '#38bdf8', spool: '#22d3ee', crank: '#fde047', kind: 'electric' };
    default:
      return { body: '#1e293b', rim: '#94a3b8', spool: '#cbd5e1', crank: '#ffd166', kind: 'spin' };
  }
}

/**
 * Draws a rich multi-layered fishing rod + reel along a quadratic Bezier spline.
 */
export function drawDetailedFishingRod(
  ctx,
  g,
  {
    rodTier,
    reelTier = null,
    spinAngle = 0.4,
    scale = 1.0,
    firstPerson = false,
    activeRodSkin = 'default',
    showReel = true,
    guideSide = 1,
    dragSpinning = false,
  }
) {
  if (!rodTier) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const skin = ROD_SKIN_BY_ID[activeRodSkin] || ROD_SKIN_BY_ID.default;
  const tSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const isRainbow = skin?.rodColor === 'rainbow';
  const style = rodTier.visualStyle || 'carbon_pro';
  const accent = rodTier.accentColor || '#ffd166';
  const builtInGlow = rodTier.glowColor || (style === 'frost_ice' ? 'rgba(186, 230, 253, 0.45)' : null);
  const skinGlow = isRainbow
    ? `hsl(${Math.round((tSec * 120) % 360)}, 95%, 65%)`
    : skin?.glow || builtInGlow;

  const sample = (t) => quadPoint(g.buttX, g.buttY, g.ctrlX, g.ctrlY, g.tipX, g.tipY, t);
  const tangent = (t) => quadTangent(g.buttX, g.buttY, g.ctrlX, g.ctrlY, g.tipX, g.tipY, t);
  const rodWidthAt = (t) => {
    const buttW = (style === 'trolling_steel' ? 12.2 : style === 'bamboo' ? 11.4 : 10.6) * scale;
    const tipW = (style === 'trolling_steel' ? 3.0 : 2.15) * (firstPerson ? 1.18 : scale > 0.7 ? 1.0 : scale);
    return lerp(buttW, tipW, Math.pow(t, 0.82));
  };

  // 1) Grounded soft drop shadow beneath rod
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.lineWidth = 10.5 * scale;
  ctx.beginPath();
  ctx.moveTo(g.buttX + 3.5 * scale, g.buttY + 4 * scale);
  ctx.quadraticCurveTo(g.ctrlX + 3.5 * scale, g.ctrlY + 4 * scale, g.tipX + 2.5 * scale, g.tipY + 3 * scale);
  ctx.stroke();

  // 2) Elemental / Unlockable Glowing Rod Skin Aura along the full blank!
  if (skinGlow) {
    ctx.save();
    ctx.shadowColor = skinGlow;
    ctx.shadowBlur = (skin?.animated || style === 'dragon_flame' || style === 'celestial_star' ? 15 + Math.sin(tSec * 5.5) * 4.5 : 13) * scale;
    ctx.strokeStyle = skinGlow;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 6.8 * scale;
    ctx.beginPath();
    ctx.moveTo(g.buttX, g.buttY);
    ctx.quadraticCurveTo(g.ctrlX, g.ctrlY, g.tipX, g.tipY);
    ctx.stroke();
    ctx.restore();
  }

  // 3) Dark crisp silhouette edge so rod stands out cleanly against bright sky or dark night water
  const segments = 22;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const p0 = sample(t0);
    const p1 = sample(t1);
    const w = rodWidthAt(t0);
    ctx.strokeStyle = 'rgba(8, 12, 20, 0.62)';
    ctx.lineWidth = w + 2.2 * scale;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }

  // 4) Main tapered blank + ergonomic grip + split-EVA cutout + specular 3D highlight!
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const p0 = sample(t0);
    const p1 = sample(t1);
    const w = rodWidthAt(t0);

    let col;
    let segW = w;
    if (t0 < 0.23) {
      // Split-EVA sport grip exposes sleek metallic core between rear grip & reel seat
      const isSplit =
        (style === 'lure_sport' || style === 'carbon_pro' || style === 'titan_ocean') &&
        t0 > 0.08 &&
        t0 < 0.14;
      col = isSplit ? (skin?.rodColor && !isRainbow ? skin.rodColor : rodTier.rodColor) : rodTier.gripColor;
      segW = isSplit ? w * 0.72 : w * 1.08;
    } else if (t0 > 0.83) {
      col = isRainbow
        ? `hsl(${Math.round((tSec * 150 + i * 16) % 360)}, 95%, 78%)`
        : skin?.tipColor || rodTier.tipColor;
    } else {
      col = isRainbow
        ? `hsl(${Math.round((tSec * 120 + i * 16) % 360)}, 88%, 56%)`
        : skin?.rodColor || rodTier.rodColor;
    }

    ctx.strokeStyle = col;
    ctx.lineWidth = segW;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();

    // Glossy 3D cylindrical specular filament running along upper blank edge
    if (t0 >= 0.22 && t0 < 0.94) {
      const { tx, ty } = tangent(t0);
      const nx = -ty * segW * 0.22;
      const ny = tx * segW * 0.22;
      ctx.strokeStyle =
        style === 'celestial_star' || style === 'frost_ice'
          ? 'rgba(255, 255, 255, 0.52)'
          : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = Math.max(0.9, segW * 0.24);
      ctx.beginPath();
      ctx.moveTo(p0.x + nx, p0.y + ny);
      ctx.lineTo(p1.x + nx, p1.y + ny);
      ctx.stroke();
    }
  }

  // 5) Butt Pommel Cap, Grip Wraps & Machined Metallic Reel Seat Collar
  const drawBand = (t, bandColor, thicknessMult = 1.18, bandLen = 2.6 * scale) => {
    const p = sample(t);
    const { tx, ty } = tangent(t);
    const nx = -ty;
    const ny = tx;
    const half = rodWidthAt(t) * 0.5 * thicknessMult;
    ctx.strokeStyle = bandColor;
    ctx.lineWidth = bandLen;
    ctx.beginPath();
    ctx.moveTo(p.x - nx * half, p.y - ny * half);
    ctx.lineTo(p.x + nx * half, p.y + ny * half);
    ctx.stroke();
  };

  // Butt end-cap pommel & reel seat locking rings
  drawBand(0.015, accent, 1.24, 3.4 * scale);
  drawBand(0.16, '#94a3b8', 1.22, 2.8 * scale);
  drawBand(0.225, accent, 1.26, 3.0 * scale);

  // Style-specific craftsmanship details along handle & blank!
  if (style === 'bamboo') {
    // Rattan grip wraps + authentic dark bamboo joint nodes
    drawBand(0.06, '#d9a441', 1.12, 1.8 * scale);
    drawBand(0.11, '#d9a441', 1.12, 1.8 * scale);
    for (const nt of [0.31, 0.47, 0.63, 0.78]) {
      drawBand(nt, '#4a3216', 1.28, 2.4 * scale);
      drawBand(nt + 0.01, '#f3d8a0', 1.14, 1.1 * scale);
    }
  } else if (style === 'carp_pole') {
    // Ornate traditional gold lacquer rings & silk ferrule bands
    for (const nt of [0.26, 0.28, 0.44, 0.64, 0.82]) {
      drawBand(nt, '#fbbf24', 1.22, 2.0 * scale);
    }
  } else if (style === 'carbon_pro' || style === 'lure_sport' || style === 'swamp_heavy') {
    // Precision metallic ferrules + diagonal woven crosshatch accents
    for (const nt of [0.27, 0.34, 0.41, 0.56, 0.72]) {
      drawBand(nt, nt === 0.41 || nt === 0.72 ? '#cbd5e1' : accent, 1.16, 1.7 * scale);
    }
  } else if (style === 'surf_gold' || style === 'titan_ocean') {
    // 3-piece long-cast champagne/sapphire metallic ferrules
    for (const nt of [0.28, 0.48, 0.50, 0.74, 0.83]) {
      drawBand(nt, accent, 1.24, 2.1 * scale);
    }
  } else if (style === 'trolling_steel') {
    // Heavy armored gold gimbal wraps
    for (const nt of [0.26, 0.36, 0.50, 0.66, 0.80]) {
      drawBand(nt, '#f59e0b', 1.32, 2.5 * scale);
    }
  } else if (style === 'frost_ice') {
    // Crystalline frost rings
    for (const nt of [0.30, 0.48, 0.66, 0.82]) {
      drawBand(nt, '#e0f2fe', 1.26, 2.2 * scale);
    }
  } else if (style === 'dragon_flame') {
    // Molten dragon-scale gold/orange bands + subtle glowing ember tip
    for (const nt of [0.26, 0.33, 0.40, 0.52, 0.66, 0.80]) {
      drawBand(nt, nt > 0.6 ? '#fde047' : '#f97316', 1.26, 2.2 * scale);
    }
  } else if (style === 'celestial_star' || style === 'ancient_relic') {
    // Arcane / astral glowing rings & subtle starlight sparkle dots
    for (const nt of [0.28, 0.44, 0.60, 0.76, 0.86]) {
      drawBand(nt, accent, 1.28, 2.0 * scale);
    }
    const pStar = sample(0.55 + Math.sin(tSec * 2.2) * 0.25);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pStar.x, pStar.y, 2.0 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6) Graduated Ceramic-Lined Guide Rings mounted along the underside of the rod!
  const guideTs = [0.32, 0.48, 0.63, 0.77, 0.90];
  for (let idx = 0; idx < guideTs.length; idx++) {
    const gt = guideTs[idx];
    const p = sample(gt);
    const { tx, ty } = tangent(gt);
    const nx = -ty * guideSide;
    const ny = tx * guideSide;
    const w = rodWidthAt(gt);
    const ringR = Math.max(1.8 * scale, (4.0 - idx * 0.5) * scale);
    const off = w * 0.5 + ringR * 0.85;
    const rx = p.x + nx * off;
    const ry = p.y + ny * off;

    // Metallic foot strut
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(1.1, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(p.x - tx * ringR * 0.8, p.y - ty * ringR * 0.8);
    ctx.lineTo(rx, ry);
    ctx.stroke();

    // Dark ceramic insert + silver outer frame
    ctx.strokeStyle = style === 'trolling_steel' || style === 'dragon_flame' ? '#fbbf24' : '#e2e8f0';
    ctx.fillStyle = 'rgba(12, 20, 32, 0.55)';
    ctx.lineWidth = Math.max(1.2, 1.6 * scale);
    ctx.beginPath();
    ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Tip-top guide eye (heavy golden roller guide for trolling rod, glowing bead for mythic rods)
  const tipR = (style === 'trolling_steel' ? 3.2 : 2.3) * scale;
  ctx.fillStyle = style === 'trolling_steel' || style === 'dragon_flame' ? '#fde047' : '#f8fafc';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.arc(g.tipX, g.tipY, tipR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 7) Tier-Aware Detailed Reel mounted cleanly on the reel seat!
  if (showReel) {
    const reelT = firstPerson ? 0.20 : 0.14;
    const reelAnchor = sample(reelT);
    const { tx, ty } = tangent(reelT);
    const rp = getReelPalette(reelTier?.id);
    const reelR = (firstPerson ? 13.5 : 8.6) * (scale > 1.2 ? 1.0 : scale);
    const crankR = (firstPerson ? 12.0 : 8.2) * (scale > 1.2 ? 1.0 : scale);

    // Position reel neatly under/beside handle matching first-person vs 3rd/side perspective
    const hubX = firstPerson ? reelAnchor.x - 15 : reelAnchor.x + (-ty * guideSide * 6 + 7) * (scale > 1.2 ? 1.0 : scale);
    const hubY = firstPerson ? reelAnchor.y + 8 : reelAnchor.y + (tx * guideSide * 5 + 4) * (scale > 1.2 ? 1.0 : scale);

    // Reel mounting stem connecting to rod seat
    ctx.strokeStyle = rp.rim;
    ctx.lineWidth = (firstPerson ? 3.6 : 2.4) * (scale > 1.2 ? 1.0 : scale);
    ctx.beginPath();
    ctx.moveTo(reelAnchor.x, reelAnchor.y);
    ctx.lineTo(hubX, hubY);
    ctx.stroke();

    // Reel body / frame
    ctx.fillStyle = rp.body;
    ctx.strokeStyle = rp.rim;
    ctx.lineWidth = firstPerson ? 2.4 : 1.7;
    ctx.beginPath();
    if (rp.kind === 'baitcaster' || rp.kind === 'electric') {
      ctx.roundRect(hubX - reelR * 1.05, hubY - reelR * 0.82, reelR * 2.1, reelR * 1.64, reelR * 0.48);
    } else {
      ctx.arc(hubX, hubY, reelR, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    // Inner metallic spool with wound fishing line sheen (+ hot amber drag glow when fish strips line!)
    if (dragSpinning) {
      ctx.save();
      ctx.shadowColor = 'rgba(251, 146, 60, 0.92)';
      ctx.shadowBlur = firstPerson ? 14 : 9;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = firstPerson ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.arc(hubX, hubY, reelR * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = rp.spool;
    ctx.beginPath();
    ctx.arc(hubX, hubY, reelR * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rp.body;
    ctx.beginPath();
    ctx.arc(hubX, hubY, reelR * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Glowing cyan LCD bar for Electric Hydraulic Reel!
    if (rp.kind === 'electric') {
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(hubX - reelR * 0.55, hubY - reelR * 0.62, reelR * 1.1, Math.max(2, reelR * 0.24));
    }

    // Animated crank arm + ergonomic T-knob
    const kx = hubX + Math.cos(spinAngle) * crankR;
    const ky = hubY + Math.sin(spinAngle) * crankR;
    ctx.strokeStyle = rp.crank;
    ctx.lineWidth = firstPerson ? 2.8 : 2.1;
    ctx.beginPath();
    ctx.moveTo(hubX, hubY);
    ctx.lineTo(kx, ky);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = rp.crank;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(kx, ky, firstPerson ? 3.4 : 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renders a crisp horizontal showcase preview of any rod item onto a Shop card canvas!
 */
export function renderRodCardPreview(canvas, rodItem) {
  if (!canvas || !rodItem) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle studio backdrop shimmer tinted by rod accent
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, 'rgba(8, 22, 36, 0.72)');
  bg.addColorStop(0.55, 'rgba(18, 38, 58, 0.58)');
  bg.addColorStop(1, 'rgba(8, 22, 36, 0.72)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const geom = {
    buttX: 16,
    buttY: h * 0.66,
    ctrlX: w * 0.52,
    ctrlY: h * 0.44,
    tipX: w - 16,
    tipY: h * 0.28,
  };
  drawDetailedFishingRod(ctx, geom, {
    rodTier: rodItem,
    reelTier: null,
    scale: 0.72,
    firstPerson: false,
    activeRodSkin: 'default',
    showReel: false,
    guideSide: -1,
  });
}
