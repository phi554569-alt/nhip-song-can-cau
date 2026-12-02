/**
 * Lifelike Procedural 2D Canvas Fish Renderer:
 * 1. Underwater undulating fish shadows (drawn into the half-res underwater buffer so waves refract them).
 * 2. Natural-history quality illustrations across 23 distinct biological archetypes for all 110 species
 *    + 8 Named Lake Bosses (translucent rayed fins, anatomical body contours, 5-stop countershading,
 *    overlapping scales/scutes, lateral line, operculum or 5 shark gill slits, jaws/teeth/barbels,
 *    and multi-ring glassy eyes). Shared by Catch Modal, Fish-dex Journal, Breaching Leap, & Aquarium!
 */

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Lightens or darkens a hex color by delta (-1..+1) cleanly for realistic biological shading. */
function shadeHex(hex, delta) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return hex || '#8899aa';
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return hex;
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (delta >= 0) {
    r = Math.round(r + (255 - r) * delta);
    g = Math.round(g + (255 - g) * delta);
    b = Math.round(b + (255 - b) * delta);
  } else {
    const f = 1 + delta;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  return `rgb(${clamp(r, 0, 255)}, ${clamp(g, 0, 255)}, ${clamp(b, 0, 255)})`;
}

function hexToRgba(hex, alpha) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return `rgba(140, 180, 210, ${alpha})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return `rgba(140, 180, 210, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Resolves exact real-life biological anatomy for every species & boss without changing data schemas.
 */
export function resolveFishAnatomy(fish) {
  const id = fish?.id || '';
  const sil = fish?.silhouette || 'carp';
  const pat = fish?.colors?.pattern || 'scales';

  if (sil === 'puffer') {
    return { archetype: 'puffer', lenRatio: 1.28, heightRatio: 0.96, tailStyle: 'rounded', gillSlits: 0, hasTeeth: false, barbels: null, scaleStyle: 'none', eyeTint: '#fde047', spinyDorsal: false, adipose: false, finlets: false };
  }
  if (sil === 'seahorse') {
    return { archetype: 'seahorse', lenRatio: 1.15, heightRatio: 1.18, tailStyle: 'curled', gillSlits: 0, hasTeeth: false, barbels: null, scaleStyle: 'scutes', eyeTint: '#fbbf24', spinyDorsal: false, adipose: false, finlets: false };
  }
  if (sil === 'sunfish') {
    return { archetype: 'sunfish', lenRatio: 1.24, heightRatio: 1.16, tailStyle: 'clavus', gillSlits: 0, hasTeeth: false, barbels: null, scaleStyle: 'none', eyeTint: '#cbd5e1', spinyDorsal: false, adipose: false, finlets: false };
  }
  if (sil === 'lionfish') {
    return { archetype: 'lionfish', lenRatio: 1.56, heightRatio: 0.88, tailStyle: 'fan', gillSlits: 0, hasTeeth: false, barbels: null, scaleStyle: 'fine', eyeTint: '#fca5a5', spinyDorsal: true, adipose: false, finlets: false };
  }
  if (sil === 'hammerhead') {
    return { archetype: 'hammerhead', lenRatio: 1.94, heightRatio: 0.52, tailStyle: 'heterocercal', gillSlits: 5, hasTeeth: true, barbels: null, scaleStyle: 'none', eyeTint: '#cbd5e1', spinyDorsal: false, adipose: false, finlets: false };
  }
  if (sil === 'flatfish') {
    return { archetype: 'flatfish', lenRatio: 1.62, heightRatio: 0.86, tailStyle: 'square', gillSlits: 0, hasTeeth: false, barbels: null, scaleStyle: 'fine', eyeTint: '#d6c69c', spinyDorsal: false, adipose: false, finlets: false };
  }
  if (id === 'bull_shark' || id === 'greenland_shark' || id === 'whale_shark') {
    return {
      archetype: 'shark',
      lenRatio: id === 'whale_shark' ? 1.96 : 1.88,
      heightRatio: id === 'greenland_shark' || id === 'whale_shark' ? 0.56 : 0.52,
      tailStyle: 'heterocercal',
      gillSlits: 5,
      hasTeeth: id !== 'whale_shark',
      barbels: null,
      scaleStyle: 'none',
      eyeTint: id === 'greenland_shark' ? '#a6c4c9' : id === 'whale_shark' ? '#93c5fd' : '#2b2f36',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'boss_mangrove_swamp' || id === 'alligator_gar_pond') {
    return {
      archetype: 'gar',
      lenRatio: 2.02,
      heightRatio: 0.42,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: true,
      barbels: null,
      scaleStyle: 'diamond',
      eyeTint: id === 'alligator_gar_pond' ? '#7dd3fc' : '#f5d04c',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'river_pike' || id === 'ice_pike') {
    return {
      archetype: 'pike',
      lenRatio: 1.96,
      heightRatio: 0.42,
      tailStyle: 'forked',
      gillSlits: 0,
      hasTeeth: true,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: id === 'ice_pike' ? '#bae6fd' : '#f0c446',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'barracuda' || id === 'wahoo') {
    return {
      archetype: 'barracuda',
      lenRatio: 2.0,
      heightRatio: 0.36,
      tailStyle: 'forked',
      gillSlits: 0,
      hasTeeth: true,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#e2e8f0',
      spinyDorsal: false,
      adipose: false,
      finlets: id === 'wahoo',
    };
  }
  if (id === 'snakehead') {
    return {
      archetype: 'snakehead',
      lenRatio: 1.82,
      heightRatio: 0.48,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: true,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#e89838',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'emperor_arowana' || id === 'lotus_arapaima') {
    return {
      archetype: 'arowana',
      lenRatio: id === 'lotus_arapaima' ? 2.0 : 1.92,
      heightRatio: id === 'lotus_arapaima' ? 0.48 : 0.52,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: false,
      barbels: id === 'emperor_arowana' ? 'arowana' : null,
      scaleStyle: 'large',
      eyeTint: '#facc15',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'ancient_coelacanth') {
    return {
      archetype: 'coelacanth',
      lenRatio: 1.78,
      heightRatio: 0.64,
      tailStyle: 'trilobed',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'coelacanth',
      eyeTint: '#67e8f9',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'sturgeon') {
    return {
      archetype: 'sturgeon',
      lenRatio: 1.94,
      heightRatio: 0.46,
      tailStyle: 'heterocercal',
      gillSlits: 0,
      hasTeeth: false,
      barbels: 'sturgeon',
      scaleStyle: 'scutes',
      eyeTint: '#e5cf8e',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'billfish') {
    return {
      archetype: 'billfish',
      isSwordfish: id === 'swordfish',
      lenRatio: 1.96,
      heightRatio: 0.48,
      tailStyle: 'lunate',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'none',
      eyeTint: '#93c5fd',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'giant_trevally') {
    return {
      archetype: 'trevally',
      lenRatio: 1.62,
      heightRatio: 0.78,
      tailStyle: 'lunate',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#f5d061',
      spinyDorsal: true,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'tuna') {
    return {
      archetype: 'tuna',
      isMackerel: id === 'sea_mackerel',
      lenRatio: id === 'sea_mackerel' ? 1.82 : 1.72,
      heightRatio: id === 'sea_mackerel' ? 0.46 : 0.64,
      tailStyle: 'lunate',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'none',
      eyeTint: '#e2e8f0',
      spinyDorsal: false,
      adipose: false,
      finlets: true,
    };
  }
  if (sil === 'mahi') {
    return {
      archetype: 'mahi',
      lenRatio: 1.82,
      heightRatio: 0.62,
      tailStyle: 'forked',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#fde047',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'flying') {
    return {
      archetype: 'flying',
      lenRatio: 1.76,
      heightRatio: 0.42,
      tailStyle: 'flying',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#e0f2fe',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'angler') {
    return {
      archetype: 'angler',
      lenRatio: 1.42,
      heightRatio: 0.92,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: true,
      barbels: null,
      scaleStyle: 'none',
      eyeTint: '#6effe8',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'mudskipper') {
    return {
      archetype: 'mudskipper',
      lenRatio: 1.66,
      heightRatio: 0.48,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'none',
      eyeTint: '#facc15',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'stone_loach') {
    return {
      archetype: 'loach',
      lenRatio: 1.84,
      heightRatio: 0.4,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: false,
      barbels: 'carp',
      scaleStyle: 'none',
      eyeTint: '#d4b878',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'giant_grouper' || id === 'boss_coastal_pier') {
    return {
      archetype: 'grouper',
      lenRatio: 1.64,
      heightRatio: 0.78,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#f5b841',
      spinyDorsal: true,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'mud_goby') {
    return {
      archetype: 'goby',
      lenRatio: 1.7,
      heightRatio: 0.56,
      tailStyle: 'rounded',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#e2b85c',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (id === 'burbot' || id === 'polar_cod') {
    return {
      archetype: 'burbot',
      lenRatio: id === 'polar_cod' ? 1.76 : 1.88,
      heightRatio: id === 'polar_cod' ? 0.5 : 0.46,
      tailStyle: id === 'polar_cod' ? 'forked' : 'rounded',
      gillSlits: 0,
      hasTeeth: false,
      barbels: 'chin',
      scaleStyle: 'none',
      eyeTint: '#d8cf7e',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'catfish' || id === 'boss_river_bend') {
    return {
      archetype: 'catfish',
      isForkedCat: id === 'pangasius' || id === 'redtail_catfish' || id === 'mekong_catfish' || id === 'mekong_giant_catfish' || id === 'boss_river_bend',
      lenRatio: 1.78,
      heightRatio: id === 'pangasius' || id === 'mekong_catfish' ? 0.54 : 0.56,
      tailStyle: id === 'night_catfish' ? 'rounded' : 'forked',
      gillSlits: 0,
      hasTeeth: false,
      barbels: 'catfish',
      scaleStyle: 'none',
      eyeTint: '#d1d5db',
      spinyDorsal: false,
      adipose: true,
      finlets: false,
    };
  }
  if (sil === 'trout' || id === 'boss_mountain_stream') {
    return {
      archetype: 'trout',
      lenRatio: 1.76,
      heightRatio: 0.54,
      tailStyle: 'square',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: id === 'whitefish' ? 'large' : 'fine',
      eyeTint: '#f5d469',
      spinyDorsal: false,
      adipose: true,
      finlets: false,
    };
  }
  if (sil === 'disc') {
    return {
      archetype: 'disc',
      lenRatio: 1.36,
      heightRatio: 0.94,
      tailStyle: id === 'blue_tang' || id === 'red_pacu' ? 'forked' : 'rounded',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'fine',
      eyeTint: '#fde047',
      spinyDorsal: true,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'perch') {
    const isSnapper = id === 'red_snapper' || id === 'mangrove_jack';
    const isBarra = id === 'barramundi' || id === 'sea_bass';
    return {
      archetype: 'perch',
      isSnapper,
      isBarra,
      lenRatio: isBarra ? 1.72 : 1.56,
      heightRatio: isSnapper ? 0.78 : isBarra ? 0.64 : 0.74,
      tailStyle: isBarra ? 'rounded' : 'forked',
      gillSlits: 0,
      hasTeeth: false,
      barbels: null,
      scaleStyle: 'large',
      eyeTint: id === 'barramundi' || id === 'red_snapper' ? '#f87171' : '#f4cf58',
      spinyDorsal: true,
      adipose: false,
      finlets: false,
    };
  }
  if (sil === 'carp') {
    const isBighead = id === 'bighead_carp';
    const isSleekCarp = id === 'grass_carp' || id === 'black_carp' || id === 'silver_carp' || id === 'boss_stocked_pond';
    const isKoi = pat === 'koi' || id === 'boss_calm_lake';
    const hasCarpBarbels =
      isKoi || id === 'golden_carp' || id === 'black_carp' || id === 'anh_vu' || id === 'giant_barb' || id === 'stream_mahseer' || id === 'boss_stocked_pond';
    return {
      archetype: isBighead ? 'bighead' : 'carp',
      isKoi,
      lenRatio: isSleekCarp ? 1.72 : 1.58,
      heightRatio: isSleekCarp ? 0.62 : id === 'river_bream' ? 0.82 : 0.74,
      tailStyle: 'forked',
      gillSlits: 0,
      hasTeeth: false,
      barbels: hasCarpBarbels ? 'carp' : null,
      scaleStyle: isKoi ? 'fine' : 'large',
      eyeTint: isKoi ? '#fde68a' : '#e6c873',
      spinyDorsal: false,
      adipose: false,
      finlets: false,
    };
  }
  return {
    archetype: 'slender',
    lenRatio: 1.8,
    heightRatio: 0.44,
    tailStyle: 'forked',
    gillSlits: 0,
    hasTeeth: false,
    barbels: null,
    scaleStyle: 'fine',
    eyeTint: '#e2e8f0',
    spinyDorsal: false,
    adipose: false,
    finlets: false,
  };
}

function drawShadowShape(ctx, silhouette, len, wag, alpha, tint = 'rgb(4, 18, 28)', glowColor = null) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 6;
  }
  ctx.fillStyle = tint;

  if (silhouette === 'ray') {
    const w = len * 0.96;
    ctx.beginPath();
    ctx.moveTo(len * 0.46, 0);
    ctx.quadraticCurveTo(len * 0.14, -w * 0.66, -len * 0.24, -w * 0.18 + wag * 0.3);
    ctx.lineTo(-len * 0.88, wag * 1.15);
    ctx.lineTo(-len * 0.24, w * 0.18 + wag * 0.3);
    ctx.quadraticCurveTo(len * 0.14, w * 0.66, len * 0.46, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (silhouette === 'eel') {
    ctx.strokeStyle = tint;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2.2, len * 0.13);
    ctx.beginPath();
    const segs = 8;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const sx = len * 0.56 - f * len * 1.38;
      const sy = Math.sin(f * 4.4 + wag * 0.45) * len * 0.16 * f;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (silhouette === 'boot' || silhouette === 'can' || silhouette === 'bottle' || silhouette === 'chest' || silhouette === 'treasure_bottle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.42, len * 0.26, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (silhouette === 'puffer' || silhouette === 'sunfish') {
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.48, len * (silhouette === 'sunfish' ? 0.46 : 0.38), 0, 0, Math.PI * 2);
    ctx.fill();
    if (silhouette === 'sunfish') {
      ctx.beginPath();
      ctx.moveTo(-len * 0.1, -len * 0.34);
      ctx.lineTo(-len * 0.24, -len * 0.85);
      ctx.lineTo(-len * 0.36, -len * 0.34);
      ctx.moveTo(-len * 0.1, len * 0.34);
      ctx.lineTo(-len * 0.24, len * 0.85);
      ctx.lineTo(-len * 0.36, len * 0.34);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (silhouette === 'hammerhead') {
    ctx.beginPath();
    ctx.roundRect(len * 0.36, -len * 0.46, len * 0.16, len * 0.92, len * 0.06);
    ctx.fill();
  }

  const widthFactor =
    silhouette === 'slender' || silhouette === 'billfish' || silhouette === 'seahorse'
      ? 0.19
      : silhouette === 'carp' || silhouette === 'perch' || silhouette === 'angler' || silhouette === 'disc' || silhouette === 'flatfish' || silhouette === 'lionfish'
      ? 0.34
      : silhouette === 'tuna' || silhouette === 'mahi' || silhouette === 'hammerhead'
      ? 0.28
      : 0.24;

  const halfW = len * widthFactor;
  const tailX = -len * 0.58;
  const tailWag = wag * len * 0.24;
  const midWag = wag * len * 0.08;

  ctx.beginPath();
  if (silhouette === 'billfish') {
    ctx.moveTo(len * 0.88, 0);
    ctx.lineTo(len * 0.42, -halfW * 0.44);
  } else {
    ctx.moveTo(len * 0.52, 0);
  }
  ctx.quadraticCurveTo(len * 0.15, -halfW, -len * 0.18, -halfW * 0.46 + midWag);
  ctx.lineTo(tailX, tailWag);
  ctx.lineTo(-len * 0.18, halfW * 0.46 + midWag);
  ctx.quadraticCurveTo(len * 0.15, halfW, silhouette === 'billfish' ? len * 0.42 : len * 0.52, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(tailX + len * 0.05, tailWag);
  ctx.lineTo(tailX - len * 0.27, tailWag - halfW * 0.94);
  ctx.lineTo(tailX - len * 0.14, tailWag);
  ctx.lineTo(tailX - len * 0.27, tailWag + halfW * 0.94);
  ctx.closePath();
  ctx.fill();

  const finSpan = silhouette === 'flying' ? halfW * 2.3 : halfW * 1.15;
  ctx.beginPath();
  ctx.moveTo(len * 0.14, -halfW * 0.58);
  ctx.quadraticCurveTo(-len * 0.04, -halfW * 0.58 - finSpan, -len * 0.18, -halfW * 0.52);
  ctx.moveTo(len * 0.14, halfW * 0.58);
  ctx.quadraticCurveTo(-len * 0.04, halfW * 0.58 + finSpan, -len * 0.18, halfW * 0.52);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws an ambient or hooked fish shadow onto the half-res underwater canvas.
 */
export function drawUnderwaterFishShadow(ctx, x, y, angle, sizeScale, swimPhase, silhouette, alpha, isHooked = false, isBiolum = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const len = Math.max(8, 12.5 * sizeScale);
  const wag = Math.sin(swimPhase);
  const tint = isHooked ? 'rgb(6, 20, 32)' : 'rgb(5, 22, 32)';
  const glow = isBiolum ? 'rgba(110, 255, 232, 0.7)' : isHooked ? 'rgba(180, 235, 255, 0.25)' : null;

  drawShadowShape(ctx, silhouette, len, wag, alpha, tint, glow);
  ctx.restore();
}

function _applyVariantPalette(baseColors, variant) {
  if (!variant || !baseColors) return baseColors;
  if (variant === 'albino') {
    return {
      ...baseColors,
      primary: '#f1f5f9',
      secondary: '#cbd5e1',
      belly: '#ffffff',
      fin: '#fecdd3',
      accent: '#fb7185',
      pattern: 'biolum',
    };
  }
  if (variant === 'golden') {
    return {
      ...baseColors,
      primary: '#f59e0b',
      secondary: '#b45309',
      belly: '#fef9c3',
      fin: '#fde047',
      accent: '#ffffff',
      pattern: 'biolum',
    };
  }
  if (variant === 'bloodmoon') {
    return {
      ...baseColors,
      primary: '#2d0c1c',
      secondary: '#14050d',
      belly: '#fda4af',
      fin: '#f43f5e',
      accent: '#ff1f5a',
      pattern: 'biolum',
    };
  }
  return baseColors;
}

function _drawSquid(ctx, s, c, animatePhase = 0) {
  const wiggle = Math.sin(animatePhase * 1.4) * s * 0.08;
  ctx.save();
  // Translucent bioluminescent mantle (torpedo cone pointing right)
  const g = ctx.createLinearGradient(-s * 0.2, -s * 0.35, s * 0.85, s * 0.35);
  g.addColorStop(0, c.primary);
  g.addColorStop(0.65, c.belly);
  g.addColorStop(1, c.secondary);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(s * 0.92, 0);
  ctx.quadraticCurveTo(s * 0.35, -s * 0.44, -s * 0.16, -s * 0.24);
  ctx.lineTo(-s * 0.16, s * 0.24);
  ctx.quadraticCurveTo(s * 0.35, s * 0.44, s * 0.92, 0);
  ctx.closePath();
  ctx.fill();

  // Diamond side fins near tail tip
  ctx.fillStyle = c.fin;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(s * 0.94, 0);
  ctx.lineTo(s * 0.56, -s * 0.48);
  ctx.lineTo(s * 0.42, -s * 0.18);
  ctx.lineTo(s * 0.42, s * 0.18);
  ctx.lineTo(s * 0.56, s * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Undulating trailing tentacles (6 arms streaming left)
  ctx.strokeStyle = c.fin;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const ty = i * s * 0.095;
    const wave = Math.sin(animatePhase * 1.6 + i * 0.9) * s * 0.14;
    ctx.lineWidth = Math.max(1.5, s * (Math.abs(i) === 2 ? 0.06 : 0.085));
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, ty * 0.7);
    ctx.quadraticCurveTo(-s * 0.52, ty + wave, -s * 0.92, ty * 1.15 - wave * 0.7 + wiggle);
    ctx.stroke();
  }

  // Glowing bioluminescent spots along mantle
  ctx.fillStyle = c.accent;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(s * (0.08 + i * 0.14), ((i % 2 === 0 ? -1 : 1) * s * 0.12), Math.max(1.2, s * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }

  // Large glassy cephalopod eye
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-s * 0.06, -s * 0.04, s * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(-s * 0.04, -s * 0.06, s * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-s * 0.02, -s * 0.08, s * 0.025, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// 6 SPECIALIZED LIFELIKE NATURAL-HISTORY ARCHETYPES (v3.1)
// ============================================================================
function _drawGlassyEyeSimple(ctx, ex, ey, r, irisCol = '#fde047') {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 18, 28, 0.55)';
  ctx.beginPath();
  ctx.arc(ex, ey, r * 1.15, 0, Math.PI * 2);
  ctx.fill();
  const ig = ctx.createRadialGradient(ex - r * 0.2, ey - r * 0.25, r * 0.1, ex, ey, r);
  ig.addColorStop(0, shadeHex(irisCol, 0.35));
  ig.addColorStop(0.7, irisCol);
  ig.addColorStop(1, shadeHex(irisCol, -0.45));
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(ex, ey, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#070b14';
  ctx.beginPath();
  ctx.arc(ex + r * 0.08, ey, r * 0.54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex - r * 0.28, ey - r * 0.3, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _drawPuffer(ctx, s, c, fish, phase = 0) {
  const wag = Math.sin(phase * 1.6) * s * 0.08;
  ctx.save();

  // Fluttering translucent tail fan & small dorsal/anal fins
  ctx.fillStyle = hexToRgba(c.fin, 0.78);
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, 0);
  ctx.quadraticCurveTo(-s * 0.84, -s * 0.32 + wag, -s * 0.96, -s * 0.18 + wag);
  ctx.quadraticCurveTo(-s * 0.88, wag * 0.5, -s * 0.96, s * 0.22 + wag);
  ctx.quadraticCurveTo(-s * 0.82, s * 0.32 + wag, -s * 0.52, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(-s * 0.28, -s * 0.58, s * 0.18, s * 0.14, -0.4, 0, Math.PI * 2);
  ctx.ellipse(-s * 0.26, s * 0.56, s * 0.15, s * 0.11, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Tiny exterior defensive spines around inflated globe!
  ctx.strokeStyle = shadeHex(c.secondary, -0.2);
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const rx = Math.cos(a) * s * 0.68;
    const ry = Math.sin(a) * s * 0.56;
    ctx.beginPath();
    ctx.moveTo(rx * 0.94, ry * 0.94);
    ctx.lineTo(rx * 1.11, ry * 1.11);
    ctx.stroke();
  }

  // Round countershaded puffer globe
  const bodyG = ctx.createLinearGradient(0, -s * 0.62, 0, s * 0.6);
  bodyG.addColorStop(0, c.secondary);
  bodyG.addColorStop(0.38, c.primary);
  bodyG.addColorStop(0.68, c.belly);
  bodyG.addColorStop(1, shadeHex(c.belly, -0.08));
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.68, s * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shadeHex(c.secondary, -0.35);
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.stroke();

  // Spotted dorsal markings
  ctx.fillStyle = hexToRgba(c.accent, 0.72);
  const spots = [[-0.3, -0.28, 0.08], [-0.08, -0.34, 0.09], [0.14, -0.28, 0.075], [-0.2, -0.1, 0.07], [0.02, -0.14, 0.085], [0.24, -0.12, 0.06], [-0.36, -0.06, 0.065]];
  for (const [sx, sy, sr] of spots) {
    ctx.beginPath();
    ctx.ellipse(s * sx, s * sy, s * sr, s * sr * 0.76, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fluttering side pectoral fan
  ctx.fillStyle = hexToRgba(c.fin, 0.75);
  ctx.beginPath();
  ctx.ellipse(s * 0.04, s * 0.14, s * 0.2, s * 0.14, 0.35 + Math.sin(phase * 3) * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Cute pouting beak mouth & big glossy eyes!
  ctx.strokeStyle = shadeHex(c.secondary, -0.45);
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  ctx.arc(s * 0.64, s * 0.06, s * 0.09, Math.PI * 0.7, Math.PI * 1.35);
  ctx.stroke();

  _drawGlassyEyeSimple(ctx, s * 0.34, -s * 0.16, s * 0.15, '#fef08a');
  ctx.restore();
}

function _drawSeahorse(ctx, s, c, fish, phase = 0) {
  const sway = Math.sin(phase * 1.4) * s * 0.06;
  const isLeafy = fish?.id === 'leafy_seadragon';
  ctx.save();

  // Fluttering translucent dorsal fin on back
  ctx.fillStyle = hexToRgba(c.fin, 0.78);
  ctx.beginPath();
  ctx.moveTo(-s * 0.24, -s * 0.12);
  ctx.quadraticCurveTo(-s * 0.54 + sway, -s * 0.04, -s * 0.46 + sway, s * 0.18);
  ctx.lineTo(-s * 0.18, s * 0.16);
  ctx.closePath();
  ctx.fill();

  // Leafy kelp-like appendages for Leafy Seadragon!
  if (isLeafy) {
    ctx.fillStyle = hexToRgba(c.fin, 0.88);
    for (const [lx, ly, ang, len] of [[-0.22, -0.45, -2.2, 0.42], [-0.34, -0.1, -2.7, 0.46], [-0.28, 0.24, 2.5, 0.42], [0.22, -0.25, -0.7, 0.34], [0.16, 0.3, 0.9, 0.38]]) {
      ctx.save();
      ctx.translate(s * lx, s * ly);
      ctx.rotate(ang + Math.sin(phase * 1.8 + lx * 5) * 0.16);
      ctx.beginPath();
      ctx.ellipse(s * len * 0.5, 0, s * len * 0.5, s * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Graceful upright S-curve seahorse body & curled prehensile tail
  const g = ctx.createLinearGradient(-s * 0.3, -s * 0.75, s * 0.4, s * 0.75);
  g.addColorStop(0, c.primary);
  g.addColorStop(0.55, c.belly);
  g.addColorStop(1, c.secondary);
  ctx.fillStyle = g;
  ctx.strokeStyle = shadeHex(c.secondary, -0.3);
  ctx.lineWidth = Math.max(1.2, s * 0.032);

  ctx.beginPath();
  // Coronet crown -> snout -> chest -> belly -> curled tail -> back
  ctx.moveTo(s * 0.02, -s * 0.78);
  ctx.lineTo(s * 0.12, -s * 0.66);
  ctx.quadraticCurveTo(s * 0.22, -s * 0.56, s * 0.54, -s * 0.5); // Tubular snout top
  ctx.lineTo(s * 0.54, -s * 0.4); // Snout tip
  ctx.quadraticCurveTo(s * 0.24, -s * 0.4, s * 0.16, -s * 0.3);
  ctx.quadraticCurveTo(s * 0.36, -s * 0.02, s * 0.12, s * 0.3); // Rounded belly
  ctx.quadraticCurveTo(-s * 0.02, s * 0.52, s * 0.16, s * 0.68);
  ctx.quadraticCurveTo(s * 0.32, s * 0.76, s * 0.26, s * 0.58); // Curled tail tip!
  ctx.quadraticCurveTo(s * 0.14, s * 0.64, s * 0.08, s * 0.55);
  ctx.quadraticCurveTo(-s * 0.14, s * 0.42, -s * 0.24, s * 0.04); // Arched back
  ctx.quadraticCurveTo(-s * 0.3, -s * 0.36, -s * 0.08, -s * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bony armor rings across belly/torso
  ctx.strokeStyle = hexToRgba(c.accent, 0.55);
  ctx.lineWidth = Math.max(1, s * 0.026);
  for (let i = -3; i <= 4; i++) {
    const ry = i * s * 0.12;
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, ry);
    ctx.quadraticCurveTo(0, ry + s * 0.04, s * 0.18, ry);
    ctx.stroke();
  }

  _drawGlassyEyeSimple(ctx, s * 0.1, -s * 0.53, s * 0.1, '#fef08a');
  ctx.restore();
}

function _drawSunfish(ctx, s, c, fish, phase = 0) {
  const finSway = Math.sin(phase * 1.1) * s * 0.07;
  ctx.save();

  // Towering dorsal & anal paddle fins (Mola mola signature!)
  const finG = ctx.createLinearGradient(0, -s * 1.05, 0, s * 1.05);
  finG.addColorStop(0, shadeHex(c.secondary, -0.15));
  finG.addColorStop(0.5, c.fin);
  finG.addColorStop(1, shadeHex(c.secondary, -0.15));
  ctx.fillStyle = finG;
  ctx.strokeStyle = shadeHex(c.secondary, -0.35);
  ctx.lineWidth = Math.max(1, s * 0.028);

  // Tall dorsal fin
  ctx.beginPath();
  ctx.moveTo(-s * 0.04, -s * 0.44);
  ctx.quadraticCurveTo(-s * 0.16 + finSway, -s * 1.08, -s * 0.36 + finSway, -s * 1.04);
  ctx.quadraticCurveTo(-s * 0.44, -s * 0.7, -s * 0.34, -s * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tall anal fin
  ctx.beginPath();
  ctx.moveTo(-s * 0.04, s * 0.44);
  ctx.quadraticCurveTo(-s * 0.16 - finSway, s * 1.08, -s * 0.36 - finSway, s * 1.04);
  ctx.quadraticCurveTo(-s * 0.44, s * 0.7, -s * 0.34, s * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Broad compressed disc body + scalloped clavus rudder rear edge
  const bg = ctx.createLinearGradient(0, -s * 0.56, 0, s * 0.56);
  bg.addColorStop(0, c.secondary);
  bg.addColorStop(0.45, c.primary);
  bg.addColorStop(1, c.belly);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(s * 0.64, -s * 0.06);
  ctx.quadraticCurveTo(s * 0.48, -s * 0.58, -s * 0.22, -s * 0.52);
  ctx.quadraticCurveTo(-s * 0.62, -s * 0.34, -s * 0.56, -s * 0.14);
  ctx.quadraticCurveTo(-s * 0.64, 0, -s * 0.56, s * 0.14);
  ctx.quadraticCurveTo(-s * 0.62, s * 0.34, -s * 0.22, s * 0.52);
  ctx.quadraticCurveTo(s * 0.48, s * 0.58, s * 0.64, s * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Mottled silvery sheen patches
  ctx.fillStyle = hexToRgba(c.accent, 0.34);
  for (const [px, py, pr] of [[-0.2, -0.18, 0.14], [0.06, -0.22, 0.12], [-0.14, 0.14, 0.16], [0.16, 0.18, 0.13]]) {
    ctx.beginPath();
    ctx.ellipse(s * px, s * py, s * pr, s * pr * 0.65, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rounded little pectoral flipper
  ctx.fillStyle = hexToRgba(c.fin, 0.85);
  ctx.beginPath();
  ctx.ellipse(s * 0.1, s * 0.06, s * 0.12, s * 0.18, -0.35, 0, Math.PI * 2);
  ctx.fill();

  _drawGlassyEyeSimple(ctx, s * 0.36, -s * 0.14, s * 0.11, '#e2e8f0');
  ctx.restore();
}

function _drawLionfish(ctx, s, c, fish, phase = 0) {
  const wave = Math.sin(phase * 1.5) * s * 0.09;
  const isBetta = fish?.id === 'betta_wild';
  ctx.save();

  // Flowing translucent fan caudal tail
  ctx.fillStyle = hexToRgba(c.fin, 0.82);
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, 0);
  ctx.quadraticCurveTo(-s * 0.88, -s * 0.56 + wave, -s * 1.06, -s * 0.26 + wave);
  ctx.quadraticCurveTo(-s * 1.14, wave * 0.6, -s * 1.06, s * 0.32 + wave);
  ctx.quadraticCurveTo(-s * 0.86, s * 0.58 + wave, -s * 0.46, 0);
  ctx.closePath();
  ctx.fill();

  // Dramatic sweeping dorsal feather spines (Red Lionfish / Betta veil!)
  const spineCount = isBetta ? 7 : 10;
  for (let i = 0; i < spineCount; i++) {
    const f = i / Math.max(1, spineCount - 1);
    const bx = s * (0.36 - f * 0.82);
    const by = -s * 0.26;
    const tipX = bx - s * (0.28 + Math.sin(f * Math.PI) * 0.24) + wave * 0.5;
    const tipY = -s * (0.64 + Math.sin(f * Math.PI) * 0.36);
    ctx.strokeStyle = i % 2 === 0 ? c.fin : c.accent;
    ctx.lineWidth = Math.max(1.8, s * (isBetta ? 0.12 : 0.06));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - s * 0.1, tipY * 0.72, tipX, tipY);
    ctx.stroke();
  }

  // Sweeping anal/pectoral veil fan
  for (let i = 0; i < 6; i++) {
    const f = i / 5;
    const bx = s * (0.24 - f * 0.58);
    ctx.strokeStyle = i % 2 === 0 ? hexToRgba(c.fin, 0.88) : hexToRgba(c.accent, 0.85);
    ctx.lineWidth = Math.max(1.8, s * (isBetta ? 0.13 : 0.065));
    ctx.beginPath();
    ctx.moveTo(bx, s * 0.22);
    ctx.quadraticCurveTo(bx - s * 0.12, s * 0.66, bx - s * 0.36 + wave * 0.4, s * 0.82);
    ctx.stroke();
  }

  // Sleek tapered body with vivid vertical zebra bands
  const bg = ctx.createLinearGradient(0, -s * 0.34, 0, s * 0.34);
  bg.addColorStop(0, c.secondary);
  bg.addColorStop(0.5, c.primary);
  bg.addColorStop(1, c.belly);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(s * 0.72, 0);
  ctx.quadraticCurveTo(s * 0.3, -s * 0.38, -s * 0.52, -s * 0.12);
  ctx.lineTo(-s * 0.52, s * 0.12);
  ctx.quadraticCurveTo(s * 0.3, s * 0.38, s * 0.72, 0);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = hexToRgba(c.accent, 0.72);
  for (let i = 0; i < 7; i++) {
    const sx = s * (0.5 - i * 0.16);
    ctx.fillRect(sx, -s * 0.45, s * 0.055, s * 0.9);
  }
  ctx.restore();

  _drawGlassyEyeSimple(ctx, s * 0.42, -s * 0.08, s * 0.11, isBetta ? '#38bdf8' : '#fca5a5');
  ctx.restore();
}

function _drawHammerhead(ctx, s, c, fish, phase = 0) {
  const wag = Math.sin(phase * 1.4) * s * 0.12;
  ctx.save();

  // Tall sickle dorsal fin + sweeping heterocercal shark tail
  ctx.fillStyle = c.secondary;
  ctx.beginPath();
  ctx.moveTo(s * 0.16, -s * 0.24);
  ctx.quadraticCurveTo(-s * 0.04, -s * 0.88, -s * 0.24, -s * 0.84);
  ctx.quadraticCurveTo(-s * 0.16, -s * 0.46, -s * 0.24, -s * 0.22);
  ctx.closePath();
  ctx.fill();

  // Heterocercal shark tail (long upper lobe)
  ctx.beginPath();
  ctx.moveTo(-s * 0.68, wag * 0.4);
  ctx.quadraticCurveTo(-s * 0.98, -s * 0.64 + wag, -s * 1.18, -s * 0.58 + wag);
  ctx.quadraticCurveTo(-s * 0.98, -s * 0.16 + wag * 0.6, -s * 0.88, wag * 0.4);
  ctx.quadraticCurveTo(-s * 1.0, s * 0.26 + wag * 0.8, -s * 1.04, s * 0.34 + wag);
  ctx.quadraticCurveTo(-s * 0.86, s * 0.24 + wag * 0.5, -s * 0.68, wag * 0.4);
  ctx.closePath();
  ctx.fill();

  // Swept pectoral shark wing
  ctx.fillStyle = shadeHex(c.primary, -0.1);
  ctx.beginPath();
  ctx.moveTo(s * 0.26, s * 0.18);
  ctx.quadraticCurveTo(s * 0.02, s * 0.66, -s * 0.22, s * 0.58);
  ctx.quadraticCurveTo(-s * 0.06, s * 0.3, s * 0.04, s * 0.22);
  ctx.closePath();
  ctx.fill();

  // Sleek shark body
  const bg = ctx.createLinearGradient(0, -s * 0.32, 0, s * 0.3);
  bg.addColorStop(0, c.secondary);
  bg.addColorStop(0.55, c.primary);
  bg.addColorStop(0.75, c.belly);
  bg.addColorStop(1, '#ffffff');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(s * 0.72, -s * 0.04);
  ctx.quadraticCurveTo(s * 0.22, -s * 0.34, -s * 0.72, -s * 0.08 + wag * 0.3);
  ctx.lineTo(-s * 0.72, s * 0.08 + wag * 0.3);
  ctx.quadraticCurveTo(s * 0.22, s * 0.32, s * 0.72, s * 0.06);
  ctx.closePath();
  ctx.fill();

  // 5 Shark gill slits!
  ctx.strokeStyle = shadeHex(c.secondary, -0.4);
  ctx.lineWidth = Math.max(1, s * 0.024);
  for (let i = 0; i < 5; i++) {
    const gx = s * (0.36 - i * 0.055);
    ctx.beginPath();
    ctx.moveTo(gx, -s * 0.08);
    ctx.lineTo(gx - s * 0.02, s * 0.1);
    ctx.stroke();
  }

  // Iconic Hammerhead Cephalofoil T-bar (angled slightly in 3/4 view so BOTH hammer lobes show clearly!)
  ctx.fillStyle = c.primary;
  ctx.strokeStyle = shadeHex(c.secondary, -0.35);
  ctx.lineWidth = Math.max(1.2, s * 0.03);
  ctx.beginPath();
  ctx.roundRect(s * 0.58, -s * 0.44, s * 0.26, s * 0.88, s * 0.11);
  ctx.fill();
  ctx.stroke();

  // Eyes perched at the outer tips of the hammer!
  _drawGlassyEyeSimple(ctx, s * 0.72, -s * 0.36, s * 0.085, '#e2e8f0');
  _drawGlassyEyeSimple(ctx, s * 0.72, s * 0.36, s * 0.085, '#e2e8f0');
  ctx.restore();
}

function _drawFlatfish(ctx, s, c, fish, phase = 0) {
  const wag = Math.sin(phase * 1.3) * s * 0.08;
  ctx.save();

  // Continuous frilled dorsal & anal fin skirt around diamond halibut silhouette
  ctx.fillStyle = hexToRgba(c.fin, 0.82);
  ctx.beginPath();
  ctx.moveTo(s * 0.66, 0);
  ctx.quadraticCurveTo(s * 0.14, -s * 0.74, -s * 0.58, -s * 0.22);
  ctx.lineTo(-s * 0.62, s * 0.22);
  ctx.quadraticCurveTo(s * 0.14, s * 0.74, s * 0.66, 0);
  ctx.closePath();
  ctx.fill();

  // Broad square-edged halibut tail
  ctx.fillStyle = c.secondary;
  ctx.beginPath();
  ctx.moveTo(-s * 0.54, 0);
  ctx.lineTo(-s * 0.94, -s * 0.32 + wag);
  ctx.quadraticCurveTo(-s * 0.86, wag * 0.5, -s * 0.94, s * 0.32 + wag);
  ctx.closePath();
  ctx.fill();

  // Broad diamond body with seabed camouflage mottling
  const bg = ctx.createRadialGradient(s * 0.1, -s * 0.1, s * 0.1, 0, 0, s * 0.78);
  bg.addColorStop(0, c.primary);
  bg.addColorStop(0.75, c.secondary);
  bg.addColorStop(1, shadeHex(c.secondary, -0.22));
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(s * 0.76, 0);
  ctx.quadraticCurveTo(s * 0.16, -s * 0.58, -s * 0.58, -s * 0.14);
  ctx.lineTo(-s * 0.58, s * 0.14);
  ctx.quadraticCurveTo(s * 0.16, s * 0.58, s * 0.76, 0);
  ctx.closePath();
  ctx.fill();

  // Seabed camouflage speckles
  ctx.fillStyle = hexToRgba(c.accent, 0.45);
  for (const [mx, my, mr] of [[-0.24, -0.18, 0.09], [0.04, -0.26, 0.11], [0.18, 0.12, 0.1], [-0.14, 0.2, 0.08], [-0.34, 0.02, 0.07], [0.3, -0.06, 0.07]]) {
    ctx.beginPath();
    ctx.ellipse(s * mx, s * my, s * mr, s * mr * 0.65, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Paired asymmetric dorsal eyes (hallmark of real flatfish / halibut!)
  _drawGlassyEyeSimple(ctx, s * 0.48, -s * 0.13, s * 0.085, '#fde68a');
  _drawGlassyEyeSimple(ctx, s * 0.44, s * 0.04, s * 0.08, '#fde68a');
  ctx.restore();
}

/**
 * Draws the detailed lifelike artwork of a fish centered at (0, 0) on any 2D context.
 * Shared by Catch Card, Journal, Breaching Fish Leap, Underwater Cam, and Personal Aquarium!
 */
export function drawFishArtwork(ctx, fish, size, phaseOrOpts = 0) {
  const animatePhase = typeof phaseOrOpts === 'object' && phaseOrOpts !== null ? phaseOrOpts.swimPhase || 0 : phaseOrOpts || 0;
  const variant = typeof phaseOrOpts === 'object' && phaseOrOpts !== null ? phaseOrOpts.variant || null : fish?.variant || null;
  const c = _applyVariantPalette(fish.colors, variant);
  const drawFishObj = variant ? { ...fish, colors: c } : fish;

  const hasAura = Boolean(fish.isBoss || variant);
  if (hasAura) {
    ctx.save();
    ctx.shadowColor =
      variant === 'golden'
        ? 'rgba(251, 191, 36, 0.85)'
        : variant === 'bloodmoon'
        ? 'rgba(244, 63, 94, 0.85)'
        : variant === 'albino'
        ? 'rgba(226, 244, 255, 0.8)'
        : 'rgba(253, 224, 71, 0.55)';
    ctx.shadowBlur = Math.max(7, size * 0.28);
  }
  if (fish.silhouette === 'boot') {
    _drawBoot(ctx, size, c);
  } else if (fish.silhouette === 'can') {
    _drawCan(ctx, size, c);
  } else if (fish.silhouette === 'bottle') {
    _drawBottle(ctx, size, c);
  } else if (fish.silhouette === 'chest') {
    _drawTreasureChest(ctx, size, c);
  } else if (fish.silhouette === 'treasure_bottle') {
    _drawTreasureBottle(ctx, size, c);
  } else if (fish.silhouette === 'squid') {
    _drawSquid(ctx, size, c, animatePhase);
  } else if (fish.silhouette === 'puffer') {
    _drawPuffer(ctx, size, c, drawFishObj, animatePhase);
  } else if (fish.silhouette === 'seahorse') {
    _drawSeahorse(ctx, size, c, drawFishObj, animatePhase);
  } else if (fish.silhouette === 'sunfish') {
    _drawSunfish(ctx, size, c, drawFishObj, animatePhase);
  } else if (fish.silhouette === 'lionfish') {
    _drawLionfish(ctx, size, c, drawFishObj, animatePhase);
  } else if (fish.silhouette === 'hammerhead') {
    _drawHammerhead(ctx, size, c, drawFishObj, animatePhase);
  } else if (fish.silhouette === 'flatfish') {
    _drawFlatfish(ctx, size, c, drawFishObj, animatePhase);
  } else if (fish.silhouette === 'ray') {
    _drawRay(ctx, size, c, drawFishObj, animatePhase);
  } else if (fish.silhouette === 'eel') {
    _drawOarfish(ctx, size, c, drawFishObj, animatePhase);
  } else {
    _drawRealisticFish(ctx, size, c, drawFishObj, animatePhase);
  }
  if (variant) {
    // Shimmering mutant star sparkles!
    ctx.fillStyle = variant === 'bloodmoon' ? '#fda4af' : variant === 'albino' ? '#ffffff' : '#fef08a';
    for (let i = 0; i < 4; i++) {
      const a = animatePhase * 0.8 + i * 1.57;
      const sx = Math.cos(a) * size * 0.65;
      const sy = Math.sin(a * 1.3) * size * 0.34;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.2, size * 0.042), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (hasAura) {
    ctx.restore();
  }
}

/**
 * Renders a detailed lifelike portrait of a fish (or mystery silhouette) onto a 2D canvas.
 * Used in Catch Modal and Journal cards.
 */
export function renderFishPortrait(canvas, fish, { undiscovered = false, animatePhase = 0, variant = null } = {}) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.53);

  if (undiscovered) {
    ctx.filter = 'brightness(0.08) contrast(1.2)';
    ctx.globalAlpha = 0.55;
  }

  // Fit even ultra-long billfish/gar/eel portraits cleanly inside portrait frame
  const maxByW = w * 0.34;
  const maxByH = h * 0.44;
  const s = Math.min(maxByW, maxByH);
  drawFishArtwork(ctx, fish, s, { swimPhase: animatePhase, variant: undiscovered ? null : variant || fish?.variant || null });

  ctx.restore();
}

// ============================================================================
// REALISTIC FIN MEMBRANE + RADIAL FIN RAYS HELPER
// ============================================================================
function _paintFinWithRays(ctx, tracePath, gradStart, gradEnd, baseColor, tipColor, rays = [], opts = {}) {
  ctx.save();
  tracePath();
  const grad = ctx.createLinearGradient(gradStart[0], gradStart[1], gradEnd[0], gradEnd[1]);
  grad.addColorStop(0, baseColor);
  grad.addColorStop(0.75, tipColor);
  grad.addColorStop(1, opts.edgeFade || tipColor);
  ctx.fillStyle = grad;
  ctx.fill();

  if (rays.length > 0 && !opts.skipRays) {
    ctx.save();
    ctx.clip();
    ctx.lineCap = 'round';
    const rayW = opts.rayWidth || 1.0;
    for (let i = 0; i < rays.length; i++) {
      const [x0, y0, x1, y1] = rays[i];
      ctx.strokeStyle = opts.rayDark || 'rgba(0, 0, 0, 0.24)';
      ctx.lineWidth = rayW;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.strokeStyle = opts.rayLight || 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = Math.max(0.5, rayW * 0.55);
      ctx.beginPath();
      ctx.moveTo(x0 + 0.5, y0 - 0.5);
      ctx.lineTo(x1 + 0.5, y1 - 0.5);
      ctx.stroke();
    }
    if (opts.whiteEdge) {
      const [ex0, ey0, ex1, ey1] = opts.whiteEdge;
      ctx.strokeStyle = 'rgba(248, 252, 255, 0.88)';
      ctx.lineWidth = Math.max(1.2, rayW * 1.4);
      ctx.beginPath();
      ctx.moveTo(ex0, ey0);
      ctx.lineTo(ex1, ey1);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.strokeStyle = opts.outline || 'rgba(10, 18, 26, 0.34)';
  ctx.lineWidth = opts.outlineWidth || 0.9;
  tracePath();
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// BIOLOGICAL BODY CONTOUR BUILDER
// ============================================================================
function _traceBodyContour(ctx, arch, len, h, wag) {
  const a = arch.archetype;
  ctx.beginPath();

  if (a === 'billfish') {
    const billTip = arch.isSwordfish ? len * 0.98 : len * 0.88;
    ctx.moveTo(billTip, -h * 0.06);
    ctx.lineTo(len * 0.44, -h * 0.2);
    ctx.bezierCurveTo(len * 0.24, -h * 0.62, -len * 0.14, -h * 0.54, -len * 0.48, -h * 0.1 + wag);
    ctx.lineTo(-len * 0.48, h * 0.1 + wag);
    ctx.bezierCurveTo(-len * 0.12, h * 0.46, len * 0.22, h * 0.54, len * 0.44, h * 0.12);
    ctx.lineTo(len * 0.56, h * 0.04); // Lower jaw
    ctx.lineTo(len * 0.46, h * 0.01);
    ctx.lineTo(billTip, -h * 0.01);
  } else if (a === 'shark') {
    ctx.moveTo(len * 0.58, -h * 0.04); // Blunt conical snout
    ctx.bezierCurveTo(len * 0.34, -h * 0.54, -len * 0.06, -h * 0.58, -len * 0.48, -h * 0.11 + wag);
    ctx.lineTo(-len * 0.48, h * 0.11 + wag);
    ctx.bezierCurveTo(-len * 0.08, h * 0.48, len * 0.2, h * 0.46, len * 0.36, h * 0.24);
    // Recessed underslung shark jaw
    ctx.quadraticCurveTo(len * 0.43, h * 0.14, len * 0.49, h * 0.12);
    ctx.quadraticCurveTo(len * 0.56, h * 0.07, len * 0.58, -h * 0.04);
  } else if (a === 'gar') {
    ctx.moveTo(len * 0.72, -h * 0.04); // Crocodile snout
    ctx.lineTo(len * 0.38, -h * 0.22);
    ctx.bezierCurveTo(len * 0.14, -h * 0.5, -len * 0.22, -h * 0.48, -len * 0.48, -h * 0.2 + wag);
    ctx.lineTo(-len * 0.48, h * 0.2 + wag);
    ctx.bezierCurveTo(-len * 0.2, h * 0.48, len * 0.16, h * 0.48, len * 0.39, h * 0.22);
    ctx.lineTo(len * 0.7, h * 0.05);
    ctx.lineTo(len * 0.72, -h * 0.04);
  } else if (a === 'pike' || a === 'barracuda') {
    const snoutX = len * 0.62;
    ctx.moveTo(snoutX, -h * 0.03);
    ctx.lineTo(len * 0.38, -h * 0.28);
    ctx.bezierCurveTo(len * 0.12, -h * 0.54, -len * 0.2, -h * 0.5, -len * 0.48, -h * 0.14 + wag);
    ctx.lineTo(-len * 0.48, h * 0.14 + wag);
    ctx.bezierCurveTo(-len * 0.18, h * 0.48, len * 0.14, h * 0.5, len * 0.4, h * 0.26);
    ctx.lineTo(snoutX + (a === 'barracuda' ? len * 0.03 : 0), h * 0.08);
    ctx.lineTo(snoutX, -h * 0.03);
  } else if (a === 'arowana') {
    // Straight flat dorsal line, upturned drawbridge lower jaw, graceful curved belly
    ctx.moveTo(len * 0.55, -h * 0.18);
    ctx.bezierCurveTo(len * 0.22, -h * 0.34, -len * 0.18, -h * 0.32, -len * 0.48, -h * 0.15 + wag);
    ctx.lineTo(-len * 0.48, h * 0.17 + wag);
    ctx.bezierCurveTo(-len * 0.14, h * 0.54, len * 0.26, h * 0.58, len * 0.48, h * 0.14);
    ctx.quadraticCurveTo(len * 0.58, -h * 0.02, len * 0.55, -h * 0.18);
  } else if (a === 'mahi') {
    // Steep near-vertical blunt forehead
    ctx.moveTo(len * 0.5, -h * 0.04);
    ctx.bezierCurveTo(len * 0.52, -h * 0.54, len * 0.34, -h * 0.62, len * 0.06, -h * 0.52);
    ctx.bezierCurveTo(-len * 0.22, -h * 0.4, -len * 0.38, -h * 0.2, -len * 0.5, -h * 0.08 + wag);
    ctx.lineTo(-len * 0.5, h * 0.08 + wag);
    ctx.bezierCurveTo(-len * 0.22, h * 0.34, len * 0.16, h * 0.52, len * 0.44, h * 0.28);
    ctx.quadraticCurveTo(len * 0.51, h * 0.14, len * 0.5, -h * 0.04);
  } else if (a === 'sturgeon') {
    // Pointed shovel snout + flat bottom + arched armored back
    ctx.moveTo(len * 0.64, h * 0.04);
    ctx.quadraticCurveTo(len * 0.42, -h * 0.24, len * 0.16, -h * 0.48);
    ctx.bezierCurveTo(-len * 0.06, -h * 0.56, -len * 0.3, -h * 0.32, -len * 0.5, -h * 0.12 + wag);
    ctx.lineTo(-len * 0.5, h * 0.14 + wag);
    ctx.bezierCurveTo(-len * 0.16, h * 0.32, len * 0.22, h * 0.34, len * 0.46, h * 0.2);
    ctx.lineTo(len * 0.64, h * 0.04);
  } else if (a === 'angler') {
    // Globular body with massive upturned jaw
    ctx.moveTo(len * 0.52, -h * 0.12);
    ctx.bezierCurveTo(len * 0.28, -h * 0.64, -len * 0.18, -h * 0.56, -len * 0.48, -h * 0.15 + wag);
    ctx.lineTo(-len * 0.48, h * 0.15 + wag);
    ctx.bezierCurveTo(-len * 0.16, h * 0.58, len * 0.36, h * 0.66, len * 0.56, h * 0.12);
    ctx.quadraticCurveTo(len * 0.58, -h * 0.04, len * 0.52, -h * 0.12);
  } else if (a === 'catfish') {
    // Depressed flat head tapering cleanly to muscular tail
    ctx.moveTo(len * 0.54, h * 0.08);
    ctx.quadraticCurveTo(len * 0.4, -h * 0.28, len * 0.12, -h * 0.5);
    ctx.bezierCurveTo(-len * 0.1, -h * 0.54, -len * 0.32, -h * 0.3, -len * 0.5, -h * 0.12 + wag);
    ctx.lineTo(-len * 0.5, h * 0.12 + wag);
    ctx.bezierCurveTo(-len * 0.22, h * 0.42, len * 0.18, h * 0.52, len * 0.44, h * 0.3);
    ctx.quadraticCurveTo(len * 0.55, h * 0.2, len * 0.54, h * 0.08);
  } else if (a === 'mudskipper') {
    ctx.moveTo(len * 0.54, h * 0.14);
    ctx.quadraticCurveTo(len * 0.5, -h * 0.32, len * 0.26, -h * 0.42);
    ctx.bezierCurveTo(0, -h * 0.44, -len * 0.26, -h * 0.32, -len * 0.48, -h * 0.15 + wag);
    ctx.lineTo(-len * 0.48, h * 0.16 + wag);
    ctx.bezierCurveTo(-len * 0.14, h * 0.38, len * 0.28, h * 0.46, len * 0.5, h * 0.3);
    ctx.quadraticCurveTo(len * 0.56, h * 0.24, len * 0.54, h * 0.14);
  } else if (a === 'bighead') {
    // Broad sloped heavy head + plump carp belly
    ctx.moveTo(len * 0.54, -h * 0.06);
    ctx.bezierCurveTo(len * 0.34, -h * 0.56, -len * 0.02, -h * 0.62, -len * 0.48, -h * 0.13 + wag);
    ctx.lineTo(-len * 0.48, h * 0.13 + wag);
    ctx.bezierCurveTo(-len * 0.08, h * 0.58, len * 0.32, h * 0.64, len * 0.52, h * 0.16);
    ctx.quadraticCurveTo(len * 0.58, h * 0.04, len * 0.54, -h * 0.06);
  } else if (a === 'trevally') {
    // Steep metallic convex forehead + deep compressed body + slender peduncle
    ctx.moveTo(len * 0.52, h * 0.04);
    ctx.bezierCurveTo(len * 0.44, -h * 0.58, len * 0.04, -h * 0.66, -len * 0.48, -h * 0.09 + wag);
    ctx.lineTo(-len * 0.48, h * 0.09 + wag);
    ctx.bezierCurveTo(-len * 0.04, h * 0.58, len * 0.34, h * 0.56, len * 0.52, h * 0.04);
  } else if (a === 'tuna') {
    // Sleek hydrodynamic bullet torpedo + narrow tail peduncle
    ctx.moveTo(len * 0.56, 0);
    ctx.bezierCurveTo(len * 0.3, -h * 0.6, -len * 0.1, -h * 0.58, -len * 0.48, -h * 0.08 + wag);
    ctx.lineTo(-len * 0.48, h * 0.08 + wag);
    ctx.bezierCurveTo(-len * 0.1, h * 0.58, len * 0.3, h * 0.6, len * 0.56, 0);
  } else if (a === 'grouper') {
    // Heavy stout reef predator with thick peduncle
    ctx.moveTo(len * 0.54, h * 0.02);
    ctx.bezierCurveTo(len * 0.34, -h * 0.58, -len * 0.1, -h * 0.62, -len * 0.46, -h * 0.22 + wag);
    ctx.lineTo(-len * 0.46, h * 0.22 + wag);
    ctx.bezierCurveTo(-len * 0.08, h * 0.6, len * 0.34, h * 0.58, len * 0.54, h * 0.02);
  } else if (a === 'coelacanth') {
    ctx.moveTo(len * 0.52, h * 0.04);
    ctx.bezierCurveTo(len * 0.28, -h * 0.58, -len * 0.12, -h * 0.58, -len * 0.46, -h * 0.2 + wag);
    ctx.lineTo(-len * 0.46, h * 0.2 + wag);
    ctx.bezierCurveTo(-len * 0.12, h * 0.58, len * 0.3, h * 0.56, len * 0.52, h * 0.04);
  } else if (a === 'carp') {
    // High arched dorsal back, downward-angled snout, plump belly
    ctx.moveTo(len * 0.54, h * 0.06);
    ctx.bezierCurveTo(len * 0.32, -h * 0.58, -len * 0.06, -h * 0.64, -len * 0.48, -h * 0.14 + wag);
    ctx.lineTo(-len * 0.48, h * 0.14 + wag);
    ctx.bezierCurveTo(-len * 0.08, h * 0.58, len * 0.3, h * 0.56, len * 0.54, h * 0.06);
  } else if (a === 'disc') {
    // Deep compressed discoid / diamond body (Discus, Angelfish, Blue Tang, Giant Gourami, Pacu)
    ctx.moveTo(len * 0.56, h * 0.02);
    ctx.bezierCurveTo(len * 0.36, -h * 0.68, -len * 0.2, -h * 0.66, -len * 0.48, -h * 0.14 + wag);
    ctx.lineTo(-len * 0.48, h * 0.14 + wag);
    ctx.bezierCurveTo(-len * 0.2, h * 0.66, len * 0.36, h * 0.68, len * 0.56, h * 0.02);
  } else if (a === 'perch') {
    // Classic spiny-finned perch / snapper / barramundi silhouette
    const browDip = arch.isBarra ? -h * 0.26 : -h * 0.42;
    ctx.moveTo(len * 0.55, h * 0.03);
    ctx.quadraticCurveTo(len * 0.38, browDip, len * 0.14, -h * 0.58);
    ctx.bezierCurveTo(-len * 0.08, -h * 0.62, -len * 0.3, -h * 0.36, -len * 0.48, -h * 0.15 + wag);
    ctx.lineTo(-len * 0.48, h * 0.15 + wag);
    ctx.bezierCurveTo(-len * 0.1, h * 0.56, len * 0.28, h * 0.58, len * 0.55, h * 0.03);
  } else {
    // Streamlined salmonid / trout / slender / goby / burbot / flying / loach
    ctx.moveTo(len * 0.55, 0);
    ctx.bezierCurveTo(len * 0.26, -h * 0.58, -len * 0.14, -h * 0.54, -len * 0.48, -h * 0.14 + wag);
    ctx.lineTo(-len * 0.48, h * 0.14 + wag);
    ctx.bezierCurveTo(-len * 0.14, h * 0.54, len * 0.26, h * 0.58, len * 0.55, 0);
  }
  ctx.closePath();
}

// ============================================================================
// MAIN REALISTIC FISH RENDERER (16 ARCHETYPES)
// ============================================================================
function _drawRealisticFish(ctx, s, c, fish, phase) {
  const arch = resolveFishAnatomy(fish);
  const a = arch.archetype;
  const len = s * arch.lenRatio;
  const h = s * arch.heightRatio;
  const wag = Math.sin(phase) * s * 0.042;
  const lowDetail = s < 15;

  const finBase = hexToRgba(shadeHex(c.fin, -0.14), 0.9);
  const finTip = hexToRgba(shadeHex(c.fin, 0.22), 0.72);
  const finEdge = hexToRgba(shadeHex(c.accent || c.fin, 0.25), 0.55);
  const isCharOrBrook = fish.id === 'brook_trout' || fish.id === 'arctic_char';
  const rayW = clamp(s * 0.022, 0.55, 1.35);

  // --------------------------------------------------------------------------
  // 1) CAUDAL (TAIL) FIN — tailored per biological tail type!
  // --------------------------------------------------------------------------
  const tailRootX = -len * 0.44;
  if (arch.tailStyle === 'heterocercal') {
    // Shark & Sturgeon asymmetric swept upper caudal lobe
    const tRays = [];
    for (let i = 0; i <= 7; i++) {
      const f = i / 7;
      tRays.push([tailRootX, wag, tailRootX - len * (0.38 - f * 0.12), wag + (-h * 1.02 + f * h * 1.56)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(tailRootX + len * 0.03, -h * 0.1 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.2, -h * 0.58 + wag, tailRootX - len * 0.42, -h * 1.05 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.28, -h * 0.24 + wag, tailRootX - len * 0.16, wag + h * 0.04);
        ctx.quadraticCurveTo(tailRootX - len * 0.24, h * 0.36 + wag, tailRootX - len * 0.28, h * 0.62 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.1, h * 0.34 + wag, tailRootX + len * 0.03, h * 0.1 + wag);
        ctx.closePath();
      },
      [tailRootX, wag],
      [tailRootX - len * 0.4, wag - h * 0.8],
      finBase,
      finTip,
      tRays,
      { skipRays: lowDetail, rayWidth: rayW, edgeFade: finEdge }
    );
  } else if (arch.tailStyle === 'lunate') {
    // Tuna, Mackerel, Trevally, Swordfish, Marlin crescent sickle tail
    const tRays = [];
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      tRays.push([tailRootX, wag, tailRootX - len * (0.22 + Math.abs(f) * 0.14), wag + f * h * 0.92]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(tailRootX + len * 0.02, -h * 0.08 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.16, -h * 0.65 + wag, tailRootX - len * 0.34, -h * 0.95 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.18, wag, tailRootX - len * 0.34, h * 0.95 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.16, h * 0.65 + wag, tailRootX + len * 0.02, h * 0.08 + wag);
        ctx.closePath();
      },
      [tailRootX, wag],
      [tailRootX - len * 0.34, wag],
      finBase,
      finTip,
      tRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else if (arch.tailStyle === 'trilobed') {
    // Coelacanth unmistakable 3-lobed diphycercal tail
    const tRays = [];
    for (let i = -4; i <= 4; i++) {
      tRays.push([tailRootX, wag, tailRootX - len * 0.3, wag + (i / 4) * h * 0.62]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(tailRootX + len * 0.05, -h * 0.18 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.18, -h * 0.72 + wag, tailRootX - len * 0.32, -h * 0.24 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.44, wag, tailRootX - len * 0.32, h * 0.24 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.18, h * 0.72 + wag, tailRootX + len * 0.05, h * 0.18 + wag);
        ctx.closePath();
      },
      [tailRootX, wag],
      [tailRootX - len * 0.4, wag],
      finBase,
      finTip,
      tRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else if (arch.tailStyle === 'rounded') {
    // Grouper, Snakehead, Gar, Arowana, Angler, Goby, Burbot, Mudskipper rounded paddle tail
    const tRays = [];
    for (let i = -3; i <= 3; i++) {
      tRays.push([tailRootX, wag, tailRootX - len * 0.28, wag + (i / 3) * h * 0.56]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(tailRootX + len * 0.04, -h * 0.18 + wag);
        ctx.bezierCurveTo(
          tailRootX - len * 0.18,
          -h * 0.68 + wag,
          tailRootX - len * 0.36,
          -h * 0.45 + wag,
          tailRootX - len * 0.34,
          wag
        );
        ctx.bezierCurveTo(
          tailRootX - len * 0.36,
          h * 0.45 + wag,
          tailRootX - len * 0.18,
          h * 0.68 + wag,
          tailRootX + len * 0.04,
          h * 0.18 + wag
        );
        ctx.closePath();
      },
      [tailRootX, wag],
      [tailRootX - len * 0.34, wag],
      finBase,
      finTip,
      tRays,
      { skipRays: lowDetail, rayWidth: rayW, edgeFade: finEdge }
    );
  } else if (arch.tailStyle === 'flying') {
    // Flying fish asymmetric tail (longer lower lobe to skim waves)
    const tRays = [];
    for (let i = -3; i <= 4; i++) {
      tRays.push([tailRootX, wag, tailRootX - len * (0.24 + (i > 0 ? 0.1 : 0)), wag + (i / 4) * h * 0.92]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(tailRootX + len * 0.02, -h * 0.11 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.18, -h * 0.58 + wag, tailRootX - len * 0.3, -h * 0.68 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.18, wag, tailRootX - len * 0.4, h * 0.98 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.18, h * 0.62 + wag, tailRootX + len * 0.02, h * 0.11 + wag);
        ctx.closePath();
      },
      [tailRootX, wag],
      [tailRootX - len * 0.36, wag + h * 0.4],
      finBase,
      finTip,
      tRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else if (arch.tailStyle === 'square') {
    // Trout / Salmon square-to-lightly-notched tail
    const tRays = [];
    for (let i = -4; i <= 4; i++) {
      tRays.push([tailRootX, wag, tailRootX - len * 0.29, wag + (i / 4) * h * 0.68]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(tailRootX + len * 0.03, -h * 0.14 + wag);
        ctx.lineTo(tailRootX - len * 0.31, -h * 0.72 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.24, wag, tailRootX - len * 0.31, h * 0.72 + wag);
        ctx.lineTo(tailRootX + len * 0.03, h * 0.14 + wag);
        ctx.closePath();
      },
      [tailRootX, wag],
      [tailRootX - len * 0.31, wag],
      finBase,
      finTip,
      tRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else {
    // Classic deeply forked tail (Carp, Koi, Perch, Snapper, Pike, Barracuda, Mahi, Catfish, Dace)
    const tRays = [];
    for (let i = -4; i <= 4; i++) {
      const f = i / 4;
      tRays.push([tailRootX, wag, tailRootX - len * (0.2 + Math.abs(f) * 0.15), wag + f * h * 0.72]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(tailRootX + len * 0.03, -h * 0.12 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.2, -h * 0.68 + wag, tailRootX - len * 0.37, -h * 0.72 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.2, wag, tailRootX - len * 0.37, h * 0.72 + wag);
        ctx.quadraticCurveTo(tailRootX - len * 0.2, h * 0.68 + wag, tailRootX + len * 0.03, h * 0.12 + wag);
        ctx.closePath();
      },
      [tailRootX, wag],
      [tailRootX - len * 0.36, wag],
      finBase,
      finTip,
      tRays,
      { skipRays: lowDetail, rayWidth: rayW, edgeFade: finEdge }
    );
  }

  // --------------------------------------------------------------------------
  // 2) DORSAL, ADIPOSE, FINLETS, ANAL & PELVIC FINS
  // --------------------------------------------------------------------------
  if (a === 'shark') {
    // Iconic tall swept 1st dorsal + small 2nd dorsal
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.12, -h * 0.44);
        ctx.quadraticCurveTo(len * 0.0, -h * 1.16, -len * 0.11, -h * 1.12);
        ctx.quadraticCurveTo(-len * 0.06, -h * 0.68, -len * 0.14, -h * 0.4);
        ctx.closePath();
      },
      [0, -h * 0.42],
      [-len * 0.06, -h * 1.12],
      hexToRgba(c.secondary, 0.96),
      hexToRgba(c.primary, 0.92),
      [],
      { skipRays: true }
    );
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-len * 0.22, -h * 0.3);
        ctx.lineTo(-len * 0.31, -h * 0.56);
        ctx.lineTo(-len * 0.34, -h * 0.2);
        ctx.closePath();
      },
      [-len * 0.25, -h * 0.25],
      [-len * 0.31, -h * 0.55],
      hexToRgba(c.secondary, 0.95),
      hexToRgba(c.primary, 0.9),
      [],
      { skipRays: true }
    );
  } else if (a === 'billfish') {
    const dRays = [];
    if (arch.isSwordfish) {
      for (let i = 0; i < 6; i++) {
        const f = i / 5;
        dRays.push([len * (0.24 - f * 0.2), -h * 0.42, len * (0.14 - f * 0.24), -h * (1.28 - f * 0.58)]);
      }
      _paintFinWithRays(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(len * 0.24, -h * 0.42);
          ctx.quadraticCurveTo(len * 0.18, -h * 1.35, len * 0.02, -h * 1.18);
          ctx.quadraticCurveTo(len * 0.06, -h * 0.68, -len * 0.02, -h * 0.44);
          ctx.closePath();
        },
        [len * 0.12, -h * 0.44],
        [len * 0.08, -h * 1.28],
        finBase,
        finTip,
        dRays,
        { skipRays: lowDetail, rayWidth: rayW }
      );
    } else {
      // Marlin sweeping high dorsal sail tapering down the back
      for (let i = 0; i < 10; i++) {
        const f = i / 9;
        dRays.push([len * (0.26 - f * 0.58), -h * 0.4, len * (0.2 - f * 0.62), -h * (1.36 - f * 0.88)]);
      }
      _paintFinWithRays(
        ctx,
        () => {
          ctx.beginPath();
          ctx.moveTo(len * 0.26, -h * 0.4);
          ctx.bezierCurveTo(len * 0.2, -h * 1.48, len * 0.02, -h * 1.36, -len * 0.08, -h * 0.82);
          ctx.quadraticCurveTo(-len * 0.24, -h * 0.62, -len * 0.36, -h * 0.26);
          ctx.closePath();
        },
        [0, -h * 0.35],
        [len * 0.1, -h * 1.36],
        hexToRgba(c.secondary, 0.94),
        hexToRgba(c.fin, 0.86),
        dRays,
        { skipRays: lowDetail, rayWidth: rayW, edgeFade: hexToRgba(c.accent, 0.78) }
      );
    }
  } else if (a === 'mahi') {
    // Full-length radiant crest fin from right behind forehead to tail
    const dRays = [];
    for (let i = 0; i < 12; i++) {
      const f = i / 11;
      dRays.push([len * (0.38 - f * 0.8), -h * (0.48 - f * 0.32), len * (0.34 - f * 0.82), -h * (0.98 - f * 0.52)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.4, -h * 0.48);
        ctx.bezierCurveTo(len * 0.16, -h * 1.05, -len * 0.22, -h * 0.84, -len * 0.44, -h * 0.16);
        ctx.closePath();
      },
      [0, -h * 0.4],
      [0, -h * 0.98],
      hexToRgba(c.secondary, 0.92),
      hexToRgba(c.fin, 0.84),
      dRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else if (a === 'gar' || a === 'pike' || a === 'arowana') {
    // Rear-set dorsal fin (signature of Gar, Pike, Arowana!)
    const dRays = [];
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      dRays.push([len * (-0.12 - f * 0.26), -h * 0.32, len * (-0.18 - f * 0.26), -h * (0.86 - f * 0.28)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-len * 0.1, -h * 0.34);
        ctx.quadraticCurveTo(-len * 0.22, -h * 0.96, -len * 0.42, -h * 0.28);
        ctx.closePath();
      },
      [-len * 0.2, -h * 0.32],
      [-len * 0.26, -h * 0.88],
      finBase,
      finTip,
      dRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else if (a === 'snakehead' || a === 'burbot') {
    // Very long continuous dorsal fin along entire back
    const dRays = [];
    for (let i = 0; i < 12; i++) {
      const f = i / 11;
      dRays.push([len * (0.18 - f * 0.6), -h * 0.4, len * (0.12 - f * 0.62), -h * (0.82 - f * 0.25)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.18, -h * 0.42);
        ctx.bezierCurveTo(-len * 0.04, -h * 0.88, -len * 0.34, -h * 0.78, -len * 0.44, -h * 0.18);
        ctx.closePath();
      },
      [-len * 0.1, -h * 0.4],
      [-len * 0.1, -h * 0.84],
      finBase,
      finTip,
      dRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else if (a === 'disc') {
    // Sweeping continuous high ribbon dorsal fin (Discus, Emperor Angelfish, Blue Tang, Gourami)
    const dRays = [];
    for (let i = 0; i < 10; i++) {
      const f = i / 9;
      dRays.push([len * (0.28 - f * 0.68), -h * (0.48 - f * 0.24), len * (0.18 - f * 0.72), -h * (0.98 - f * 0.34)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.3, -h * 0.44);
        ctx.bezierCurveTo(len * 0.08, -h * 1.06, -len * 0.28, -h * 1.04, -len * 0.48, -h * 0.22);
        ctx.lineTo(-len * 0.42, -h * 0.18);
        ctx.closePath();
      },
      [0, -h * 0.48],
      [-len * 0.22, -h * 1.02],
      finBase,
      finTip,
      dRays,
      { skipRays: lowDetail, rayWidth: rayW, edgeFade: finEdge }
    );
  } else if (arch.spinyDorsal) {
    // Two-part Spiny Anterior + Soft Posterior Dorsal Fin (Perch, Tilapia, Snapper, Grouper, Bass, Barramundi, Trevally)
    const spRays = [];
    const spines = lowDetail ? 4 : 7;
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.22, -h * 0.48);
        for (let i = 0; i < spines; i++) {
          const f = i / (spines - 1);
          const xTop = len * (0.18 - f * 0.28);
          const yTop = -h * (0.76 + Math.sin(f * Math.PI * 0.88) * 0.22);
          ctx.lineTo(xTop, yTop);
          spRays.push([len * (0.2 - f * 0.26), -h * 0.48, xTop, yTop]);
          if (i < spines - 1) {
            ctx.lineTo(xTop - len * 0.022, yTop + h * 0.1);
          }
        }
        ctx.lineTo(-len * 0.12, -h * 0.46);
        ctx.closePath();
      },
      [len * 0.06, -h * 0.48],
      [len * 0.04, -h * 0.96],
      finBase,
      finTip,
      spRays,
      { skipRays: lowDetail, rayWidth: rayW * 1.15 }
    );
    // Soft rounded posterior dorsal lobe
    const softRays = [];
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      softRays.push([len * (-0.11 - f * 0.22), -h * 0.42, len * (-0.16 - f * 0.23), -h * (0.84 - f * 0.26)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-len * 0.11, -h * 0.46);
        ctx.quadraticCurveTo(-len * 0.24, -h * 0.96, -len * 0.36, -h * 0.26);
        ctx.closePath();
      },
      [-len * 0.22, -h * 0.42],
      [-len * 0.24, -h * 0.9],
      finBase,
      finTip,
      softRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
  } else if (a === 'tuna') {
    // 1st triangular dorsal + bright sweeping 2nd sickle dorsal + dorsal/ventral FINLETS!
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.2, -h * 0.46);
        ctx.quadraticCurveTo(len * 0.12, -h * 0.98, -len * 0.06, -h * 0.46);
        ctx.closePath();
      },
      [len * 0.08, -h * 0.46],
      [len * 0.08, -h * 0.94],
      hexToRgba(c.secondary, 0.9),
      finTip,
      [],
      { skipRays: true }
    );
    const sickleH = arch.isMackerel ? 0.72 : 1.14;
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-len * 0.06, -h * 0.44);
        ctx.quadraticCurveTo(-len * 0.16, -h * sickleH, -len * 0.24, -h * (sickleH * 0.88));
        ctx.quadraticCurveTo(-len * 0.16, -h * 0.58, -len * 0.19, -h * 0.34);
        ctx.closePath();
      },
      [-len * 0.12, -h * 0.42],
      [-len * 0.2, -h * sickleH],
      hexToRgba(c.fin, 0.96),
      hexToRgba(c.accent, 0.92),
      [],
      { skipRays: true }
    );
    // Iconic Tuna/Mackerel dorsal & ventral finlets!
    ctx.fillStyle = c.fin;
    for (let i = 0; i < 6; i++) {
      const fx = -len * (0.21 + i * 0.042);
      const fy = h * (0.31 - i * 0.038);
      const fh = h * 0.11;
      ctx.beginPath();
      ctx.moveTo(fx + len * 0.014, -fy);
      ctx.lineTo(fx - len * 0.012, -fy - fh);
      ctx.lineTo(fx - len * 0.018, -fy + h * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx + len * 0.014, fy);
      ctx.lineTo(fx - len * 0.012, fy + fh);
      ctx.lineTo(fx - len * 0.018, fy - h * 0.02);
      ctx.closePath();
      ctx.fill();
    }
  } else if (a === 'coelacanth') {
    // 1st fan dorsal + fleshy lobed 2nd dorsal
    const dRays = [];
    for (let i = 0; i < 5; i++) dRays.push([len * (0.14 - i * 0.04), -h * 0.46, len * (0.1 - i * 0.06), -h * 0.98]);
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.16, -h * 0.46);
        ctx.quadraticCurveTo(len * 0.02, -h * 1.06, -len * 0.1, -h * 0.46);
        ctx.closePath();
      },
      [len * 0.04, -h * 0.46],
      [len * 0.02, -h * 1.0],
      finBase,
      finTip,
      dRays,
      { skipRays: lowDetail, rayWidth: rayW }
    );
    // Fleshy lobed 2nd dorsal
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-len * 0.14, -h * 0.42);
        ctx.quadraticCurveTo(-len * 0.28, -h * 0.9, -len * 0.36, -h * 0.52);
        ctx.quadraticCurveTo(-len * 0.28, -h * 0.38, -len * 0.22, -h * 0.34);
        ctx.closePath();
      },
      [-len * 0.18, -h * 0.4],
      [-len * 0.32, -h * 0.8],
      hexToRgba(c.primary, 0.95),
      finTip,
      [],
      { skipRays: true }
    );
  } else if (a === 'mudskipper' || a === 'goby' || a === 'barracuda') {
    // Twin separate dorsal fins
    const d1 = [];
    for (let i = 0; i < 5; i++) d1.push([len * (0.18 - i * 0.05), -h * 0.38, len * (0.15 - i * 0.06), -h * 0.98]);
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.2, -h * 0.38);
        ctx.quadraticCurveTo(len * 0.08, -h * 1.12, -len * 0.06, -h * 0.38);
        ctx.closePath();
      },
      [len * 0.08, -h * 0.4],
      [len * 0.08, -h * 1.04],
      finBase,
      finTip,
      d1,
      { skipRays: lowDetail, rayWidth: rayW }
    );
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-len * 0.1, -h * 0.36);
        ctx.quadraticCurveTo(-len * 0.24, -h * 0.86, -len * 0.38, -h * 0.24);
        ctx.closePath();
      },
      [-len * 0.2, -h * 0.36],
      [-len * 0.24, -h * 0.82],
      finBase,
      finTip,
      [],
      { skipRays: true }
    );
  } else {
    // Carp, Koi, Trout, Catfish, Sturgeon, Slender, Flying, Angler, Loach dorsal fin
    const xStart = a === 'sturgeon' ? -len * 0.12 : a === 'carp' || a === 'bighead' ? len * 0.18 : len * 0.14;
    const xEnd = a === 'carp' || a === 'bighead' ? -len * 0.3 : -len * 0.26;
    const peakY = a === 'catfish' ? -h * 1.02 : -h * 0.96;
    const dRays = [];
    const nR = lowDetail ? 4 : 8;
    for (let i = 0; i < nR; i++) {
      const f = i / (nR - 1);
      const bx = xStart + (xEnd - xStart) * f;
      dRays.push([bx, -h * 0.44, bx - len * 0.05, peakY * (1 - f * 0.35)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(xStart, -h * 0.44);
        ctx.quadraticCurveTo((xStart + xEnd) * 0.5 + len * 0.05, peakY, xEnd, -h * 0.34);
        ctx.closePath();
      },
      [(xStart + xEnd) * 0.5, -h * 0.42],
      [(xStart + xEnd) * 0.5, peakY],
      finBase,
      finTip,
      dRays,
      { skipRays: lowDetail, rayWidth: rayW, edgeFade: finEdge }
    );
  }

  // Signature fleshy Adipose fin (Trout, Salmon, Char, Whitefish, Catfish!)
  if (arch.adipose) {
    ctx.save();
    ctx.fillStyle = shadeHex(c.secondary, 0.08);
    ctx.beginPath();
    ctx.moveTo(-len * 0.24, -h * 0.28);
    ctx.quadraticCurveTo(-len * 0.32, -h * 0.54, -len * 0.37, -h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Anal fin (ventral posterior)
  const analStart = a === 'disc' ? len * 0.14 : a === 'catfish' || a === 'snakehead' || a === 'burbot' || a === 'arowana' ? len * 0.02 : -len * 0.08;
  const analEnd = a === 'disc' ? -len * 0.44 : -len * 0.38;
  const analPeak = a === 'disc' ? h * 0.96 : a === 'tuna' && !arch.isMackerel ? h * 1.06 : h * 0.78;
  const analRays = [];
  if (!lowDetail) {
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      const ax = analStart + (analEnd - analStart) * f;
      analRays.push([ax, h * 0.34, ax - len * 0.04, analPeak * (1 - f * 0.32)]);
    }
  }
  _paintFinWithRays(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(analStart, h * 0.38);
      ctx.quadraticCurveTo((analStart + analEnd) * 0.5, analPeak, analEnd, h * 0.2);
      ctx.closePath();
    },
    [(analStart + analEnd) * 0.5, h * 0.34],
    [(analStart + analEnd) * 0.5, analPeak],
    finBase,
    finTip,
    analRays,
    {
      skipRays: lowDetail,
      rayWidth: rayW,
      whiteEdge: isCharOrBrook ? [analStart, h * 0.38, (analStart + analEnd) * 0.5, analPeak * 0.85] : null,
    }
  );

  // Pelvic ventral fin (paired underside fin; extra glider wing on Flying fish!)
  const pelX = a === 'perch' || a === 'grouper' || a === 'trevally' ? len * 0.16 : len * 0.04;
  const pelSpan = a === 'flying' ? h * 1.1 : h * 0.76;
  _paintFinWithRays(
    ctx,
    () => {
      ctx.beginPath();
      ctx.moveTo(pelX, h * 0.42);
      ctx.quadraticCurveTo(pelX - len * 0.08, pelSpan, pelX - len * 0.19, h * 0.36);
      ctx.closePath();
    },
    [pelX, h * 0.4],
    [pelX - len * 0.1, pelSpan],
    finBase,
    finTip,
    [],
    {
      skipRays: true,
      whiteEdge: isCharOrBrook ? [pelX, h * 0.42, pelX - len * 0.08, pelSpan * 0.86] : null,
    }
  );

  // --------------------------------------------------------------------------
  // 3) MAIN BODY + 5-STOP BIOLOGICAL COUNTERSHADING
  // --------------------------------------------------------------------------
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.62, 0, h * 0.62);
  bodyGrad.addColorStop(0.0, shadeHex(c.secondary, -0.28));
  bodyGrad.addColorStop(0.24, c.secondary);
  bodyGrad.addColorStop(0.54, c.primary);
  bodyGrad.addColorStop(0.8, shadeHex(c.belly, -0.06));
  bodyGrad.addColorStop(1.0, shadeHex(c.belly, 0.14));

  _traceBodyContour(ctx, arch, len, h, wag);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // --------------------------------------------------------------------------
  // 4) CLIPPED BIOLOGICAL TEXTURES (SCALES, PATTERNS, LATERAL LINE, WET SHEEN)
  // --------------------------------------------------------------------------
  ctx.save();
  _traceBodyContour(ctx, arch, len, h, wag);
  ctx.clip();

  // 4a. Overlapping fish scales / bony scutes / diamond armor!
  if (!lowDetail && arch.scaleStyle !== 'none') {
    if (arch.scaleStyle === 'scutes') {
      // Sturgeon raised diamond bony scutes along dorsal & lateral ridges
      for (let i = -3; i <= 3; i++) {
        const sx = i * len * 0.12;
        const r = Math.max(2.2, s * 0.065);
        // Dorsal ridge scute
        ctx.fillStyle = shadeHex(c.accent, 0.15);
        ctx.strokeStyle = 'rgba(15, 25, 35, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(sx + r * 1.1, -h * 0.34);
        ctx.lineTo(sx, -h * 0.44);
        ctx.lineTo(sx - r * 1.1, -h * 0.32);
        ctx.lineTo(sx, -h * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Mid-lateral scute row
        ctx.beginPath();
        ctx.moveTo(sx + r, -h * 0.02);
        ctx.lineTo(sx, -h * 0.11);
        ctx.lineTo(sx - r, -h * 0.02);
        ctx.lineTo(sx, h * 0.07);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (arch.scaleStyle === 'coelacanth') {
      // Coelacanth cobalt armor plates with iconic pale white-blue speckles
      const stepX = len * 0.085;
      const stepY = h * 0.16;
      for (let row = -2; row <= 2; row++) {
        const offset = (row & 1) * stepX * 0.5;
        for (let x = -len * 0.4; x <= len * 0.18; x += stepX) {
          const sx = x + offset;
          const sy = row * stepY;
          ctx.strokeStyle = 'rgba(180, 235, 255, 0.26)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(sx, sy, s * 0.075, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
          if (((Math.round(x * 7) + row * 3) & 3) === 0) {
            ctx.fillStyle = 'rgba(220, 248, 255, 0.65)';
            ctx.beginPath();
            ctx.ellipse(sx + s * 0.02, sy, s * 0.032, s * 0.02, 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else if (arch.scaleStyle === 'diamond') {
      // Alligator gar ganoid diamond armor grid
      ctx.strokeStyle = 'rgba(15, 28, 10, 0.38)';
      ctx.lineWidth = 0.85;
      const step = len * 0.065;
      for (let x = -len * 0.44; x <= len * 0.22; x += step) {
        ctx.beginPath();
        ctx.moveTo(x - h * 0.45, -h * 0.5);
        ctx.lineTo(x + h * 0.45, h * 0.5);
        ctx.moveTo(x + h * 0.45, -h * 0.5);
        ctx.lineTo(x - h * 0.45, h * 0.5);
        ctx.stroke();
      }
    } else {
      // Overlapping biological crescent scales (larger & more metallic on carp/arowana/perch)
      const isLarge = arch.scaleStyle === 'large';
      const stepX = len * (isLarge ? 0.078 : 0.062);
      const stepY = h * (isLarge ? 0.165 : 0.15);
      const rad = s * (isLarge ? 0.075 : 0.052);
      const goldRim = fish.id === 'emperor_arowana' || fish.id === 'golden_carp' || fish.id === 'boss_calm_lake';
      ctx.lineWidth = Math.max(0.65, s * 0.016);
      for (let row = -3; row <= 3; row++) {
        const y = row * stepY;
        const off = (row & 1) * stepX * 0.5;
        for (let x = -len * 0.42; x <= len * 0.2; x += stepX) {
          const sx = x + off;
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
          ctx.beginPath();
          ctx.arc(sx, y, rad, -Math.PI * 0.42, Math.PI * 0.42);
          ctx.stroke();
          ctx.strokeStyle = goldRim ? 'rgba(255, 232, 130, 0.38)' : 'rgba(255, 255, 255, 0.2)';
          ctx.beginPath();
          ctx.arc(sx - 0.8, y - 0.5, rad * 0.88, -Math.PI * 0.38, Math.PI * 0.38);
          ctx.stroke();
        }
      }
    }
  }

  // 4b. Species-authentic markings & natural pigmentation
  if (fish.id === 'clownfish') {
    // Iconic 3 bright white clownfish bands outlined in crisp ink black
    for (const bx of [0.24, -0.02, -0.3]) {
      const bw = bx === -0.02 ? len * 0.11 : len * 0.08;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bx * len - bw * 0.62, -h * 0.62, bw * 1.24, h * 1.24);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(bx * len - bw * 0.46, -h * 0.62, bw * 0.92, h * 1.24);
    }
  } else if (fish.id === 'whale_shark') {
    // Whale shark iconic pale star-like constellation spots & checkerboard flank lines
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.25)';
    ctx.lineWidth = Math.max(0.8, s * 0.02);
    for (let i = -3; i <= 2; i++) {
      const lx = i * len * 0.11;
      ctx.beginPath();
      ctx.moveTo(lx, -h * 0.5);
      ctx.lineTo(lx, h * 0.1);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240, 249, 255, 0.84)';
    for (let r = 0; r < 3; r++) {
      for (let i = -4; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * len * 0.095 + (r & 1) * len * 0.04, -h * (0.34 - r * 0.16), Math.max(1.0, s * 0.028), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (fish.id === 'sea_mackerel') {
    // Authentic wavy mackerel dorsal tiger vermiculations (upper back only!)
    ctx.strokeStyle = shadeHex(c.secondary, -0.35);
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = Math.max(1.2, s * 0.042);
    for (let i = -4; i <= 3; i++) {
      const px = i * len * 0.085;
      ctx.beginPath();
      ctx.moveTo(px + 2, -h * 0.55);
      ctx.bezierCurveTo(px - 4, -h * 0.32, px + 5, -h * 0.18, px - 2, -h * 0.03);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (fish.id === 'brook_trout') {
    // Pale olive worm-like dorsal vermiculations + red spots with blue halos!
    ctx.strokeStyle = 'rgba(205, 230, 175, 0.45)';
    ctx.lineWidth = Math.max(1.0, s * 0.032);
    for (let i = -3; i <= 2; i++) {
      const px = i * len * 0.11;
      ctx.beginPath();
      ctx.moveTo(px - 3, -h * 0.46);
      ctx.quadraticCurveTo(px + 4, -h * 0.3, px - 2, -h * 0.2);
      ctx.stroke();
    }
    const redSpots = [[-0.24, 0.04], [-0.12, -0.04], [0.0, 0.06], [0.12, -0.02], [-0.05, 0.14], [0.08, 0.12]];
    for (const [fx, fy] of redSpots) {
      ctx.fillStyle = 'rgba(130, 210, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(fx * len, fy * h, Math.max(1.5, s * 0.048), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(fx * len, fy * h, Math.max(1.0, s * 0.028), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fish.id === 'arctic_char') {
    // Fiery burnt-orange belly glow + pale dorsal pearl spots
    const charBelly = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    charBelly.addColorStop(0, 'rgba(234, 88, 12, 0)');
    charBelly.addColorStop(0.65, 'rgba(234, 88, 12, 0.72)');
    charBelly.addColorStop(1, 'rgba(251, 146, 60, 0.85)');
    ctx.fillStyle = charBelly;
    ctx.fillRect(-len * 0.5, 0, len, h * 0.6);
    ctx.fillStyle = 'rgba(255, 224, 194, 0.75)';
    for (let i = -4; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(i * len * 0.095, -h * (0.1 + ((i * 7) & 3) * 0.055), Math.max(1.0, s * 0.028), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fish.id === 'golden_trout') {
    // Crimson lateral stripe + classic oval parr bars
    const blush = ctx.createLinearGradient(-len * 0.42, 0, len * 0.34, 0);
    blush.addColorStop(0, 'rgba(239, 68, 68, 0)');
    blush.addColorStop(0.5, 'rgba(239, 68, 68, 0.58)');
    blush.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = blush;
    ctx.fillRect(-len * 0.45, -h * 0.09, len * 0.82, h * 0.2);
    ctx.fillStyle = 'rgba(92, 52, 16, 0.42)';
    for (let i = -3; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * len * 0.115, -h * 0.04, len * 0.036, h * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fish.id === 'rainbow_trout') {
    // Iridescent rose-pink lateral rainbow band + fine crisp black speckles across upper back
    const stripe = ctx.createLinearGradient(-len * 0.42, 0, len * 0.36, 0);
    stripe.addColorStop(0, 'rgba(244, 114, 152, 0)');
    stripe.addColorStop(0.5, 'rgba(244, 114, 152, 0.68)');
    stripe.addColorStop(1, 'rgba(244, 114, 152, 0)');
    ctx.fillStyle = stripe;
    ctx.fillRect(-len * 0.45, -h * 0.1, len * 0.84, h * 0.2);
    ctx.fillStyle = 'rgba(18, 28, 28, 0.72)';
    for (let i = 0; i < (lowDetail ? 10 : 22); i++) {
      const fx = -0.42 + ((i * 0.173) % 0.72);
      const fy = -0.38 + ((i * 0.119) % 0.36);
      ctx.beginPath();
      ctx.arc(fx * len, fy * h, Math.max(0.8, s * 0.02), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (c.pattern === 'stripes') {
    const barColor =
      fish.id === 'blue_marlin' || fish.id === 'boss_deep_ocean'
        ? hexToRgba(c.accent, 0.62)
        : hexToRgba(shadeHex(c.secondary, -0.35), 0.52);
    ctx.strokeStyle = barColor;
    ctx.lineWidth = Math.max(1.5, s * 0.058);
    ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      const px = i * len * 0.105;
      ctx.beginPath();
      ctx.moveTo(px + 2, -h * 0.56);
      ctx.quadraticCurveTo(px - 3, -h * 0.06, px + 1, h * 0.22);
      ctx.stroke();
    }
  } else if (c.pattern === 'koi') {
    // Organic multi-layered Japanese Koi Kohaku / Sanke / Ogon patches
    ctx.fillStyle = c.secondary;
    ctx.beginPath();
    ctx.ellipse(len * 0.18, -h * 0.16, len * 0.16, h * 0.28, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-len * 0.08, -h * 0.24, len * 0.18, h * 0.22, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.ellipse(-len * 0.2, -h * 0.04, len * 0.13, h * 0.2, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(len * 0.34, -h * 0.1, len * 0.08, h * 0.12, -0.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.pattern === 'mottled') {
    // Organic layered camo blotches (Snakehead, Grouper, Goby, Burbot, Loach, Greenland Shark)
    const blobs = [
      [0.16, -0.2, 0.12, 0.18], [-0.02, -0.14, 0.14, 0.22], [-0.18, -0.2, 0.12, 0.17],
      [-0.31, -0.06, 0.11, 0.16], [0.06, 0.08, 0.1, 0.14], [-0.13, 0.08, 0.11, 0.15],
      [0.24, -0.04, 0.09, 0.12],
    ];
    for (let i = 0; i < blobs.length; i++) {
      const [fx, fy, rx, ry] = blobs[i];
      ctx.fillStyle = i % 2 === 0 ? hexToRgba(shadeHex(c.secondary, -0.25), 0.48) : hexToRgba(c.accent, 0.4);
      ctx.beginPath();
      ctx.ellipse(fx * len, fy * h, rx * len, ry * h, (i % 3 - 1) * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (c.pattern === 'spots') {
    ctx.fillStyle = hexToRgba(c.accent, 0.72);
    const count = lowDetail ? 8 : 16;
    for (let i = 0; i < count; i++) {
      const fx = -0.36 + ((i * 0.19) % 0.64);
      const fy = -0.32 + ((i * 0.14) % 0.44);
      const fr = 0.024 + (i % 3) * 0.01;
      ctx.beginPath();
      ctx.ellipse(fx * len, fy * h, fr * s * 1.2, fr * s * 0.85, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (c.pattern === 'biolum') {
    // Deep-sea photophore dots & subtle glowing veins
    ctx.fillStyle = hexToRgba(c.accent, 0.75);
    for (let i = -3; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * len * 0.11, h * (0.04 + (i % 2) * 0.08), Math.max(1.1, s * 0.026), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Yellowfin Tuna golden metallic lateral flank band
  if (fish.id === 'yellowfin_tuna') {
    const yBand = ctx.createLinearGradient(-len * 0.4, 0, len * 0.32, 0);
    yBand.addColorStop(0, 'rgba(250, 204, 21, 0)');
    yBand.addColorStop(0.5, 'rgba(250, 204, 21, 0.65)');
    yBand.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = yBand;
    ctx.fillRect(-len * 0.42, -h * 0.14, len * 0.76, h * 0.18);
  }

  // 4c. Anatomical Lateral Line ("đường bên") running smoothly from gill to tail peduncle
  if (!lowDetail && a !== 'angler' && a !== 'shark') {
    ctx.strokeStyle = a === 'trevally' ? 'rgba(235, 248, 255, 0.55)' : 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = Math.max(0.75, s * 0.018);
    ctx.beginPath();
    ctx.moveTo(len * 0.22, -h * 0.1);
    ctx.quadraticCurveTo(0, a === 'trevally' ? -h * 0.22 : -h * 0.12, -len * 0.44, wag * 0.6);
    ctx.stroke();
  }

  // 4d. Glossy curved 3D cylindrical wet sheen + subtle ventral shadow
  const wetSheen = ctx.createLinearGradient(0, -h * 0.56, 0, h * 0.12);
  wetSheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.05)');
  wetSheen.addColorStop(0.28, 'rgba(255, 255, 255, 0.32)');
  wetSheen.addColorStop(0.65, 'rgba(255, 255, 255, 0.04)');
  wetSheen.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = wetSheen;
  ctx.fillRect(-len * 0.55, -h * 0.6, len * 1.4, h * 0.72);

  const bottomShade = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.62);
  bottomShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  bottomShade.addColorStop(1, 'rgba(5, 14, 24, 0.24)');
  ctx.fillStyle = bottomShade;
  ctx.fillRect(-len * 0.55, h * 0.18, len * 1.4, h * 0.48);

  ctx.restore();

  // Crisp subtle biological body outline so light/silver fish pop cleanly on bright water too
  _traceBodyContour(ctx, arch, len, h, wag);
  ctx.strokeStyle = 'rgba(8, 18, 28, 0.34)';
  ctx.lineWidth = clamp(s * 0.022, 0.7, 1.4);
  ctx.stroke();

  // Iconic lateral saw teeth along Ancient Sawfish rostrum!
  if (fish.id === 'sawfish_ancient') {
    ctx.save();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = clamp(s * 0.028, 0.9, 1.8);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const tx = len * (0.5 + i * 0.062);
      ctx.beginPath();
      ctx.moveTo(tx, -h * 0.08);
      ctx.lineTo(tx + len * 0.015, -h * 0.22);
      ctx.moveTo(tx, h * 0.02);
      ctx.lineTo(tx + len * 0.015, h * 0.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 5) HEAD ANATOMY: GILLS / 5 SHARK GILL SLITS, JAW / TEETH, BARBELS, EYE
  // --------------------------------------------------------------------------
  if (arch.gillSlits > 0) {
    // 5 crisp dark curved shark gill slits!
    ctx.strokeStyle = 'rgba(10, 16, 22, 0.68)';
    ctx.lineWidth = clamp(s * 0.028, 0.85, 1.8);
    ctx.lineCap = 'round';
    for (let i = 0; i < arch.gillSlits; i++) {
      const gx = len * (0.28 - i * 0.03);
      ctx.beginPath();
      ctx.moveTo(gx, -h * 0.13);
      ctx.quadraticCurveTo(gx - len * 0.014, h * 0.02, gx, h * 0.17);
      ctx.stroke();
    }
  } else {
    // Layered bony operculum (nắp mang) + subtle cheek sheen + pre-operculum crease
    const gillX = a === 'bighead' ? len * 0.14 : a === 'billfish' ? len * 0.22 : len * 0.24;
    ctx.strokeStyle = 'rgba(6, 14, 22, 0.42)';
    ctx.lineWidth = clamp(s * 0.032, 0.9, 2.0);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(gillX + len * 0.05, h * 0.02, h * 0.3, Math.PI * 0.66, Math.PI * 1.3);
    ctx.stroke();

    if (!lowDetail) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = clamp(s * 0.018, 0.6, 1.1);
      ctx.beginPath();
      ctx.arc(gillX + len * 0.065, h * 0.02, h * 0.28, Math.PI * 0.72, Math.PI * 1.24);
      ctx.stroke();
    }

    // Authentic dark operculum ear-spot on Tilapia & Climbing Perch
    if (fish.id === 'tilapia' || fish.id === 'climbing_perch') {
      ctx.fillStyle = 'rgba(18, 28, 16, 0.68)';
      ctx.beginPath();
      ctx.ellipse(gillX - len * 0.02, -h * 0.02, s * 0.055, s * 0.042, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Mouth / Jaw cleft & Predator Teeth
  ctx.save();
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.65)';
  ctx.lineWidth = clamp(s * 0.028, 0.85, 1.9);
  ctx.lineCap = 'round';
  if (a === 'shark') {
    ctx.beginPath();
    ctx.moveTo(len * 0.48, h * 0.12);
    ctx.quadraticCurveTo(len * 0.38, h * 0.18, len * 0.31, h * 0.14);
    ctx.stroke();
    if (!lowDetail) {
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < 4; i++) {
        const tx = len * (0.45 - i * 0.032);
        const ty = h * 0.135;
        ctx.beginPath();
        ctx.moveTo(tx - s * 0.022, ty);
        ctx.lineTo(tx, ty + s * 0.052);
        ctx.lineTo(tx + s * 0.022, ty);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (a === 'gar' || a === 'pike' || a === 'barracuda') {
    const mTip = a === 'gar' ? len * 0.7 : len * 0.61;
    const mBack = a === 'gar' ? len * 0.38 : len * 0.36;
    ctx.beginPath();
    ctx.moveTo(mTip, h * 0.02);
    ctx.lineTo(mBack, h * 0.12);
    ctx.stroke();
    if (!lowDetail && arch.hasTeeth) {
      ctx.fillStyle = '#f8fafc';
      const nTeeth = a === 'gar' ? 6 : 5;
      for (let i = 0; i < nTeeth; i++) {
        const f = i / nTeeth;
        const tx = mTip - (mTip - mBack) * (0.14 + f * 0.72);
        const ty = h * (0.03 + f * 0.08);
        ctx.beginPath();
        ctx.moveTo(tx - s * 0.015, ty);
        ctx.lineTo(tx, ty + s * 0.045);
        ctx.lineTo(tx + s * 0.015, ty);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (a === 'angler') {
    // Huge cavernous fang-filled abyssal mouth!
    ctx.beginPath();
    ctx.moveTo(len * 0.54, -h * 0.05);
    ctx.quadraticCurveTo(len * 0.36, h * 0.24, len * 0.2, h * 0.16);
    ctx.stroke();
    ctx.fillStyle = '#f0fdfa';
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      const tx = len * (0.5 - f * 0.24);
      const ty = h * (0.0 + f * 0.16);
      ctx.beginPath();
      ctx.moveTo(tx - s * 0.025, ty + s * 0.04);
      ctx.lineTo(tx + s * 0.01, ty - s * 0.085);
      ctx.lineTo(tx + s * 0.028, ty + s * 0.03);
      ctx.closePath();
      ctx.fill();
    }
  } else if (a !== 'billfish') {
    const mx = len * 0.53;
    const my = a === 'carp' || a === 'catfish' || a === 'sturgeon' ? h * 0.11 : a === 'arowana' ? -h * 0.12 : h * 0.05;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(mx - len * 0.06, my + h * 0.06, mx - len * 0.12, my + h * 0.03);
    ctx.stroke();
  }
  ctx.restore();

  // Sensory Barbels / Whiskers (Catfish, Carp/Koi, Sturgeon, Arowana, Burbot)
  if (arch.barbels) {
    ctx.save();
    ctx.strokeStyle = shadeHex(c.accent || c.primary, -0.12);
    ctx.lineCap = 'round';
    if (arch.barbels === 'catfish') {
      // Long dramatic maxillary whiskers + 2 shorter chin barbels
      ctx.lineWidth = clamp(s * 0.03, 0.9, 2.0);
      ctx.beginPath();
      ctx.moveTo(len * 0.46, h * 0.08);
      ctx.bezierCurveTo(len * 0.64, h * 0.12, len * 0.62, h * 0.42, len * 0.36, h * 0.58);
      ctx.moveTo(len * 0.48, h * 0.14);
      ctx.quadraticCurveTo(len * 0.68, h * 0.24, len * 0.54, h * 0.46);
      ctx.stroke();
      ctx.lineWidth = clamp(s * 0.022, 0.7, 1.4);
      ctx.beginPath();
      ctx.moveTo(len * 0.43, h * 0.2);
      ctx.quadraticCurveTo(len * 0.48, h * 0.38, len * 0.34, h * 0.44);
      ctx.stroke();
    } else if (arch.barbels === 'carp') {
      ctx.lineWidth = clamp(s * 0.024, 0.75, 1.5);
      ctx.beginPath();
      ctx.moveTo(len * 0.48, h * 0.12);
      ctx.quadraticCurveTo(len * 0.55, h * 0.24, len * 0.46, h * 0.3);
      ctx.moveTo(len * 0.5, h * 0.08);
      ctx.quadraticCurveTo(len * 0.58, h * 0.16, len * 0.53, h * 0.23);
      ctx.stroke();
    } else if (arch.barbels === 'sturgeon') {
      ctx.lineWidth = clamp(s * 0.022, 0.7, 1.4);
      for (let i = 0; i < 3; i++) {
        const bx = len * (0.48 - i * 0.04);
        ctx.beginPath();
        ctx.moveTo(bx, h * 0.16);
        ctx.quadraticCurveTo(bx - len * 0.02, h * 0.32, bx - len * 0.05, h * 0.38);
        ctx.stroke();
      }
    } else if (arch.barbels === 'arowana') {
      ctx.lineWidth = clamp(s * 0.028, 0.85, 1.7);
      ctx.beginPath();
      ctx.moveTo(len * 0.54, -h * 0.14);
      ctx.quadraticCurveTo(len * 0.66, -h * 0.26, len * 0.68, -h * 0.16);
      ctx.stroke();
    } else if (arch.barbels === 'chin') {
      ctx.lineWidth = clamp(s * 0.028, 0.85, 1.7);
      ctx.beginPath();
      ctx.moveTo(len * 0.46, h * 0.22);
      ctx.quadraticCurveTo(len * 0.49, h * 0.36, len * 0.43, h * 0.42);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Bioluminescent Anglerfish Illicium & Glowing Esca Lantern
  if (a === 'angler') {
    ctx.save();
    ctx.strokeStyle = shadeHex(c.accent, -0.2);
    ctx.lineWidth = clamp(s * 0.032, 1.1, 2.2);
    ctx.beginPath();
    ctx.moveTo(len * 0.3, -h * 0.44);
    ctx.bezierCurveTo(len * 0.58, -h * 0.82, len * 0.74, -h * 0.52, len * 0.68, -h * 0.2);
    ctx.stroke();
    const glow = ctx.createRadialGradient(len * 0.68, -h * 0.2, s * 0.02, len * 0.68, -h * 0.2, s * 0.24);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.35, hexToRgba(c.accent, 0.92));
    glow.addColorStop(1, 'rgba(110, 255, 232, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(len * 0.68, -h * 0.2, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 6) PECTORAL SIDE FIN (drawn OVER body with translucent rays & biological shape!)
  // --------------------------------------------------------------------------
  const pecX = a === 'bighead' ? len * 0.1 : a === 'billfish' ? len * 0.2 : len * 0.19;
  const pecY = a === 'shark' ? h * 0.24 : h * 0.14;
  if (a === 'flying') {
    // Huge shimmering gossamer wing-pectoral fin with branching radial wing veins!
    const wRays = [];
    for (let i = 0; i < (lowDetail ? 4 : 8); i++) {
      const f = i / ((lowDetail ? 4 : 8) - 1);
      wRays.push([pecX, pecY, len * (0.04 - f * 0.5), h * (0.98 - f * 0.46)]);
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(pecX, pecY - h * 0.08);
        ctx.bezierCurveTo(len * 0.08, h * 1.15, -len * 0.26, h * 1.1, -len * 0.48, h * 0.46);
        ctx.quadraticCurveTo(-len * 0.14, h * 0.28, pecX - len * 0.08, pecY - h * 0.02);
        ctx.closePath();
      },
      [pecX, pecY],
      [-len * 0.34, h * 0.92],
      hexToRgba(c.fin, 0.82),
      hexToRgba(c.accent, 0.55),
      wRays,
      { skipRays: lowDetail, rayWidth: rayW * 0.85 }
    );
  } else if (a === 'shark') {
    // Broad swept muscular shark pectoral wing
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(len * 0.18, h * 0.24);
        ctx.quadraticCurveTo(len * 0.02, h * 0.96, -len * 0.16, h * 0.86);
        ctx.quadraticCurveTo(-len * 0.04, h * 0.46, len * 0.02, h * 0.22);
        ctx.closePath();
      },
      [len * 0.1, h * 0.24],
      [-len * 0.1, h * 0.88],
      hexToRgba(c.secondary, 0.96),
      hexToRgba(c.primary, 0.9),
      [],
      { skipRays: true }
    );
  } else if (a === 'coelacanth') {
    // Fleshy muscular limb-stalk pectoral fin
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(pecX, pecY);
        ctx.quadraticCurveTo(pecX - len * 0.14, h * 0.66, pecX - len * 0.26, h * 0.46);
        ctx.quadraticCurveTo(pecX - len * 0.14, h * 0.22, pecX - len * 0.04, pecY - h * 0.04);
        ctx.closePath();
      },
      [pecX, pecY],
      [pecX - len * 0.24, h * 0.52],
      hexToRgba(c.primary, 0.95),
      finTip,
      [],
      { skipRays: true }
    );
  } else {
    const pLen = a === 'trevally' || a === 'billfish' || a === 'arowana' ? len * 0.34 : len * 0.22;
    const pDrop = a === 'mudskipper' ? h * 0.62 : a === 'trevally' || a === 'arowana' ? h * 0.52 : h * 0.44;
    const pRays = [];
    if (!lowDetail) {
      for (let i = 0; i < 4; i++) {
        const f = i / 3;
        pRays.push([pecX, pecY, pecX - pLen * (0.75 + f * 0.25), pecY + pDrop * (0.35 + f * 0.55)]);
      }
    }
    _paintFinWithRays(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(pecX, pecY);
        ctx.quadraticCurveTo(pecX - pLen * 0.45, pecY + pDrop, pecX - pLen, pecY + pDrop * 0.42);
        ctx.quadraticCurveTo(pecX - pLen * 0.45, pecY + pDrop * 0.12, pecX - len * 0.04, pecY - h * 0.04);
        ctx.closePath();
      },
      [pecX, pecY],
      [pecX - pLen, pecY + pDrop * 0.7],
      finBase,
      finTip,
      pRays,
      { skipRays: lowDetail, rayWidth: rayW * 0.85, edgeFade: finEdge }
    );
  }

  // --------------------------------------------------------------------------
  // 7) REALISTIC MULTI-RING GLASSY FISH EYE (perched periscope eyes on Mudskipper!)
  // --------------------------------------------------------------------------
  const eyeX =
    a === 'bighead'
      ? len * 0.34
      : a === 'billfish'
      ? len * 0.34
      : a === 'gar'
      ? len * 0.34
      : a === 'mudskipper'
      ? len * 0.4
      : len * 0.37;
  const eyeY =
    a === 'bighead'
      ? h * 0.04
      : a === 'mudskipper'
      ? -h * 0.42
      : a === 'catfish'
      ? -h * 0.14
      : a === 'arowana'
      ? -h * 0.16
      : -h * 0.11;
  const eyeR = clamp(s * (a === 'angler' ? 0.068 : a === 'mudskipper' ? 0.115 : 0.092), 1.9, 9.5);

  // Recessed eye socket / Mudskipper elevated turret
  if (a === 'mudskipper') {
    ctx.fillStyle = c.secondary;
    ctx.beginPath();
    ctx.arc(eyeX - eyeR * 0.65, eyeY + eyeR * 0.12, eyeR * 1.1, 0, Math.PI * 2);
    ctx.arc(eyeX, eyeY, eyeR * 1.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(8, 14, 22, 0.35)';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR * 1.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Metallic shaded iris ring
  const irisGrad = ctx.createRadialGradient(
    eyeX - eyeR * 0.25,
    eyeY - eyeR * 0.25,
    eyeR * 0.15,
    eyeX,
    eyeY,
    eyeR
  );
  irisGrad.addColorStop(0, '#ffffff');
  irisGrad.addColorStop(0.45, arch.eyeTint || '#f2d26b');
  irisGrad.addColorStop(1, shadeHex(arch.eyeTint || '#b89235', -0.45));
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();

  // Deep glossy black pupil
  ctx.fillStyle = '#090d14';
  ctx.beginPath();
  ctx.arc(eyeX + eyeR * 0.12, eyeY, eyeR * 0.56, 0, Math.PI * 2);
  ctx.fill();

  // Dual wet specular catchlights
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.beginPath();
  ctx.arc(eyeX - eyeR * 0.18, eyeY - eyeR * 0.28, Math.max(0.7, eyeR * 0.24), 0, Math.PI * 2);
  ctx.fill();
  if (!lowDetail) {
    ctx.fillStyle = 'rgba(210, 240, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(eyeX + eyeR * 0.24, eyeY + eyeR * 0.26, Math.max(0.5, eyeR * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle nostril pit in front of eye
  if (!lowDetail && a !== 'billfish') {
    ctx.fillStyle = 'rgba(8, 16, 24, 0.45)';
    ctx.beginPath();
    ctx.arc(eyeX + eyeR * 1.55, eyeY + eyeR * 0.18, Math.max(0.7, eyeR * 0.18), 0, Math.PI * 2);
    ctx.fill();
  }
}

// ============================================================================
// REALISTIC RAY / MANTA RENDERER (Moonlight Manta & Swamp Stingray)
// ============================================================================
function _drawRay(ctx, s, c, fish, phase = 0) {
  const flap = Math.sin(phase) * s * 0.08;
  const isManta = fish?.id === 'moonlight_ray';

  // Long slender whip tail with venomous barb spine!
  ctx.save();
  ctx.strokeStyle = shadeHex(c.secondary, -0.2);
  ctx.lineWidth = clamp(s * 0.085, 1.4, 5.0);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.36, 0);
  ctx.quadraticCurveTo(-s * 0.85, flap * 1.3, -s * 1.42, -flap * 0.8);
  ctx.stroke();
  // Tail barb spine
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = clamp(s * 0.032, 0.9, 2.0);
  ctx.beginPath();
  ctx.moveTo(-s * 0.64, flap * 0.4);
  ctx.lineTo(-s * 0.8, flap * 0.4 - s * 0.09);
  ctx.stroke();
  ctx.restore();

  // Pelvic rear wing lobes
  ctx.fillStyle = shadeHex(c.secondary, -0.1);
  ctx.beginPath();
  ctx.ellipse(-s * 0.36, -s * 0.18, s * 0.18, s * 0.12, -0.4, 0, Math.PI * 2);
  ctx.ellipse(-s * 0.36, s * 0.18, s * 0.18, s * 0.12, 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Main kite/diamond pectoral wing disc
  const grad = ctx.createRadialGradient(s * 0.12, -s * 0.06, s * 0.08, 0, 0, s * 1.15);
  grad.addColorStop(0, shadeHex(c.primary, 0.14));
  grad.addColorStop(0.55, c.primary);
  grad.addColorStop(0.88, c.secondary);
  grad.addColorStop(1, c.fin);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(s * 0.94, 0);
  ctx.bezierCurveTo(s * 0.56, -s * 0.36, s * 0.24, -s * 0.98 + flap, -s * 0.06, -s * 0.82 + flap);
  ctx.quadraticCurveTo(-s * 0.24, -s * 0.46, -s * 0.44, -s * 0.14);
  ctx.lineTo(-s * 0.48, 0);
  ctx.lineTo(-s * 0.44, s * 0.14);
  ctx.quadraticCurveTo(-s * 0.24, s * 0.46, -s * 0.06, s * 0.82 - flap);
  ctx.bezierCurveTo(s * 0.24, s * 0.98 - flap, s * 0.56, s * 0.36, s * 0.94, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 14, 24, 0.4)';
  ctx.lineWidth = clamp(s * 0.025, 0.8, 1.5);
  ctx.stroke();

  // Raised central spine ridge
  ctx.strokeStyle = hexToRgba(shadeHex(c.secondary, -0.3), 0.55);
  ctx.lineWidth = clamp(s * 0.055, 1.2, 3.2);
  ctx.beginPath();
  ctx.moveTo(s * 0.6, 0);
  ctx.lineTo(-s * 0.44, 0);
  ctx.stroke();

  // Natural spots / Moonlight bioluminescent constellations
  ctx.save();
  if (isManta) {
    ctx.shadowColor = c.accent;
    ctx.shadowBlur = Math.max(4, s * 0.18);
  }
  ctx.fillStyle = hexToRgba(c.accent, isManta ? 0.88 : 0.55);
  const dots = [
    [0.28, -0.24, 0.048], [0.1, -0.46, 0.044], [-0.08, -0.28, 0.038], [0.02, -0.62, 0.03],
    [0.28, 0.24, 0.048], [0.1, 0.46, 0.044], [-0.08, 0.28, 0.038], [0.02, 0.62, 0.03],
    [0.14, -0.14, 0.034], [0.14, 0.14, 0.034],
  ];
  for (const [dx, dy, r] of dots) {
    ctx.beginPath();
    ctx.arc(dx * s, dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Raised eyes + spiracle breathing slits behind eyes
  for (const sy of [-1, 1]) {
    ctx.fillStyle = shadeHex(c.secondary, -0.2);
    ctx.beginPath();
    ctx.arc(s * 0.56, sy * s * 0.15, s * 0.068, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isManta ? '#cffafe' : '#e6d39c';
    ctx.beginPath();
    ctx.arc(s * 0.57, sy * s * 0.15, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090d14';
    ctx.beginPath();
    ctx.arc(s * 0.58, sy * s * 0.15, s * 0.024, 0, Math.PI * 2);
    ctx.fill();
    // Spiracle crescent
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.beginPath();
    ctx.ellipse(s * 0.45, sy * s * 0.14, s * 0.038, s * 0.022, sy * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ============================================================================
// REALISTIC OARFISH / DRAGON EEL RENDERER (Sculpted Tapering Ribbon + Dorsal Crest Rays)
// ============================================================================
function _drawOarfish(ctx, s, c, fish, phase) {
  const segs = 22;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const x = s * 0.88 - f * s * 1.82;
    const amp = s * (0.08 + f * 0.22);
    const y = Math.sin(f * 5.4 - phase) * amp;
    const halfThick = s * (0.17 * (1 - f * 0.72) + 0.02);
    pts.push({ x, y, halfThick, f });
  }

  // 1) Continuous translucent undulating crimson/azure dorsal crest with vertical fin rays!
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= segs; i++) {
    const p = pts[i];
    const crestH = s * (0.22 * (1 - p.f * 0.55) + 0.04);
    const cy = p.y - p.halfThick - crestH;
    if (i === 0) ctx.moveTo(p.x, cy);
    else ctx.lineTo(p.x, cy);
  }
  for (let i = segs; i >= 0; i--) {
    ctx.lineTo(pts[i].x, pts[i].y - pts[i].halfThick * 0.5);
  }
  ctx.closePath();
  const crestGrad = ctx.createLinearGradient(0, -s * 0.48, 0, s * 0.1);
  crestGrad.addColorStop(0, hexToRgba(c.accent || c.fin, 0.92));
  crestGrad.addColorStop(1, hexToRgba(c.fin, 0.65));
  ctx.fillStyle = crestGrad;
  ctx.fill();

  if (s >= 15) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = clamp(s * 0.018, 0.6, 1.1);
    for (let i = 1; i < segs; i += 2) {
      const p = pts[i];
      const crestH = s * (0.22 * (1 - p.f * 0.55) + 0.04);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.halfThick * 0.6);
      ctx.lineTo(p.x - s * 0.03, p.y - p.halfThick - crestH);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 2) Sculpted metallic silver tapering ribbon body polygon
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= segs; i++) {
    const p = pts[i];
    if (i === 0) ctx.moveTo(p.x + s * 0.08, p.y);
    else ctx.lineTo(p.x, p.y - p.halfThick);
  }
  for (let i = segs; i >= 0; i--) {
    const p = pts[i];
    ctx.lineTo(p.x, p.y + p.halfThick);
  }
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.3, 0, s * 0.3);
  bodyGrad.addColorStop(0, c.secondary);
  bodyGrad.addColorStop(0.45, c.primary);
  bodyGrad.addColorStop(0.85, c.belly);
  bodyGrad.addColorStop(1, c.secondary);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Iridescent oblique tiger markings on silver ribbon
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = hexToRgba(c.secondary, 0.42);
  ctx.lineWidth = clamp(s * 0.032, 0.9, 2.0);
  for (let i = 2; i < segs - 1; i += 2) {
    const p = pts[i];
    ctx.beginPath();
    ctx.moveTo(p.x + s * 0.03, p.y - p.halfThick);
    ctx.lineTo(p.x - s * 0.04, p.y + p.halfThick * 0.6);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(10, 20, 32, 0.34)';
  ctx.lineWidth = clamp(s * 0.02, 0.7, 1.3);
  ctx.stroke();
  ctx.restore();

  // 3) Royal multi-plumed forehead crown + ventral oar-pelvic streamers + glassy eye
  const hPt = pts[0];
  ctx.save();
  ctx.strokeStyle = c.fin;
  ctx.lineCap = 'round';
  ctx.lineWidth = clamp(s * 0.036, 1.0, 2.4);
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.moveTo(hPt.x - k * s * 0.04, hPt.y - hPt.halfThick * 0.7);
    ctx.quadraticCurveTo(
      hPt.x + s * (0.14 - k * 0.08),
      hPt.y - s * (0.58 - k * 0.08),
      hPt.x - s * (0.16 + k * 0.08),
      hPt.y - s * (0.62 - k * 0.08)
    );
    ctx.stroke();
  }
  // Signature long red "oar" pelvic filament under throat
  ctx.lineWidth = clamp(s * 0.026, 0.85, 1.8);
  ctx.beginPath();
  ctx.moveTo(hPt.x - s * 0.06, hPt.y + hPt.halfThick * 0.7);
  ctx.quadraticCurveTo(hPt.x - s * 0.18, hPt.y + s * 0.42, hPt.x - s * 0.34, hPt.y + s * 0.48);
  ctx.stroke();
  ctx.fillStyle = c.accent || c.fin;
  ctx.beginPath();
  ctx.ellipse(hPt.x - s * 0.35, hPt.y + s * 0.48, s * 0.055, s * 0.028, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Glassy eye on sculpted head
  const ex = hPt.x - s * 0.02;
  const ey = hPt.y - s * 0.02;
  const er = clamp(s * 0.078, 1.8, 7.5);
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#090d14';
  ctx.beginPath();
  ctx.arc(ex + er * 0.14, ey, er * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex - er * 0.15, ey - er * 0.24, Math.max(0.6, er * 0.24), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// SURPRISE ITEMS & SUNKEN TREASURES (Unchanged crisp props)
// ============================================================================
function _drawBoot(ctx, s, c) {
  ctx.fillStyle = c.primary;
  ctx.strokeStyle = c.secondary;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.35, -s * 0.62);
  ctx.lineTo(s * 0.16, -s * 0.62);
  ctx.lineTo(s * 0.14, s * 0.05);
  ctx.quadraticCurveTo(s * 0.75, s * 0.12, s * 0.74, s * 0.54);
  ctx.lineTo(-s * 0.42, s * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = c.fin;
  ctx.fillRect(-s * 0.44, s * 0.44, s * 1.2, s * 0.14);
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(s * 0.04, -s * 0.38 + i * s * 0.16);
    ctx.lineTo(s * 0.22, -s * 0.34 + i * s * 0.16);
    ctx.stroke();
  }
}

function _drawCan(ctx, s, c) {
  ctx.save();
  ctx.rotate(-0.25);
  const grad = ctx.createLinearGradient(-s * 0.45, 0, s * 0.45, 0);
  grad.addColorStop(0, c.secondary);
  grad.addColorStop(0.5, c.belly);
  grad.addColorStop(1, c.primary);
  ctx.fillStyle = grad;
  ctx.fillRect(-s * 0.38, -s * 0.48, s * 0.76, s * 0.96);
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.48, s * 0.38, s * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.secondary;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.48, s * 0.38, s * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _drawBottle(ctx, s, c) {
  ctx.save();
  ctx.rotate(-0.35);
  ctx.fillStyle = c.primary;
  ctx.strokeStyle = c.belly;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-s * 0.32, -s * 0.18, s * 0.64, s * 0.76, s * 0.16);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-s * 0.12, -s * 0.56, s * 0.24, s * 0.4);
  ctx.fillStyle = c.fin;
  ctx.fillRect(-s * 0.1, -s * 0.68, s * 0.2, s * 0.16);
  ctx.fillStyle = c.accent;
  ctx.fillRect(-s * 0.1, s * 0.02, s * 0.2, s * 0.42);
  ctx.restore();
}

function _drawTreasureChest(ctx, s, c) {
  ctx.save();
  const glow = ctx.createRadialGradient(0, -s * 0.05, s * 0.1, 0, 0, s * 0.95);
  glow.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
  glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = c.primary;
  ctx.strokeStyle = c.secondary;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-s * 0.62, -s * 0.12, s * 1.24, s * 0.68, s * 0.1);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = c.secondary;
  ctx.beginPath();
  ctx.moveTo(-s * 0.64, -s * 0.1);
  ctx.quadraticCurveTo(0, -s * 0.66, s * 0.64, -s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = c.fin;
  ctx.fillRect(-s * 0.46, -s * 0.34, s * 0.14, s * 0.88);
  ctx.fillRect(s * 0.32, -s * 0.34, s * 0.14, s * 0.88);
  ctx.fillStyle = c.belly;
  ctx.beginPath();
  ctx.roundRect(-s * 0.14, -s * 0.2, s * 0.28, s * 0.32, s * 0.06);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.arc(0, -s * 0.06, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _drawTreasureBottle(ctx, s, c) {
  ctx.save();
  const glow = ctx.createRadialGradient(0, 0, s * 0.08, 0, 0, s * 0.9);
  glow.addColorStop(0, 'rgba(125, 211, 252, 0.55)');
  glow.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.9, 0, Math.PI * 2);
  ctx.fill();
  _drawBottle(ctx, s, c);
  ctx.restore();
}
