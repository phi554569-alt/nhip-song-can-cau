/**
 * Procedural 2D Canvas fish renderer:
 * 1. Underwater undulating fish shadows (drawn into the underwater buffer so waves refract them).
 * 2. Detailed colorful fish & surprise-item illustrations for the Catch Card & Fish-dex Journal.
 */

function drawShadowShape(ctx, silhouette, len, wag, alpha, tint = 'rgb(4, 18, 28)', glowColor = null) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 6;
  }
  ctx.fillStyle = tint;

  if (silhouette === 'ray') {
    const w = len * 0.95;
    ctx.beginPath();
    ctx.moveTo(len * 0.45, 0);
    ctx.quadraticCurveTo(len * 0.1, -w * 0.62, -len * 0.25, -w * 0.18 + wag * 0.3);
    ctx.lineTo(-len * 0.82, wag * 1.1);
    ctx.lineTo(-len * 0.25, w * 0.18 + wag * 0.3);
    ctx.quadraticCurveTo(len * 0.1, w * 0.62, len * 0.45, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (silhouette === 'eel') {
    ctx.strokeStyle = tint;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2.2, len * 0.14);
    ctx.beginPath();
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const sx = len * 0.55 - f * len * 1.35;
      const sy = Math.sin(f * 4.2 + wag * 0.45) * len * 0.16 * f;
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

  // Standard undulating fish body + pectoral fins + forked tail
  const widthFactor =
    silhouette === 'slender' || silhouette === 'billfish'
      ? 0.2
      : silhouette === 'carp' || silhouette === 'perch' || silhouette === 'angler'
      ? 0.33
      : silhouette === 'tuna' || silhouette === 'mahi'
      ? 0.29
      : 0.25;

  const halfW = len * widthFactor;
  const tailX = -len * 0.58;
  const tailWag = wag * len * 0.24;
  const midWag = wag * len * 0.08;

  // Body
  ctx.beginPath();
  if (silhouette === 'billfish') {
    ctx.moveTo(len * 0.85, 0); // Sword bill
    ctx.lineTo(len * 0.42, -halfW * 0.45);
  } else {
    ctx.moveTo(len * 0.5, 0);
  }
  ctx.quadraticCurveTo(len * 0.15, -halfW, -len * 0.18, -halfW * 0.48 + midWag);
  ctx.lineTo(tailX, tailWag);
  ctx.lineTo(-len * 0.18, halfW * 0.48 + midWag);
  ctx.quadraticCurveTo(len * 0.15, halfW, silhouette === 'billfish' ? len * 0.42 : len * 0.5, 0);
  ctx.closePath();
  ctx.fill();

  // Tail fin
  ctx.beginPath();
  ctx.moveTo(tailX + len * 0.05, tailWag);
  ctx.lineTo(tailX - len * 0.26, tailWag - halfW * 0.92);
  ctx.lineTo(tailX - len * 0.14, tailWag);
  ctx.lineTo(tailX - len * 0.26, tailWag + halfW * 0.92);
  ctx.closePath();
  ctx.fill();

  // Pectoral fins (bigger on flying fish)
  const finSpan = silhouette === 'flying' ? halfW * 2.2 : halfW * 1.15;
  ctx.beginPath();
  ctx.moveTo(len * 0.12, -halfW * 0.6);
  ctx.quadraticCurveTo(-len * 0.04, -halfW * 0.6 - finSpan, -len * 0.18, -halfW * 0.55);
  ctx.moveTo(len * 0.12, halfW * 0.6);
  ctx.quadraticCurveTo(-len * 0.04, halfW * 0.6 + finSpan, -len * 0.18, halfW * 0.55);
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

/**
 * Draws the detailed colorful artwork of a fish centered at (0, 0) on any 2D context.
 * Shared by Catch Card, Journal, Breaching Fish Leap, and Personal Aquarium!
 */
export function drawFishArtwork(ctx, fish, size, animatePhase = 0) {
  const c = fish.colors;
  if (fish.isBoss) {
    ctx.save();
    ctx.shadowColor = 'rgba(253, 224, 71, 0.72)';
    ctx.shadowBlur = 14;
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
  } else if (fish.silhouette === 'ray') {
    _drawRay(ctx, size, c, fish);
  } else if (fish.silhouette === 'eel') {
    _drawOarfish(ctx, size, c, animatePhase);
  } else {
    _drawStandardFish(ctx, size, c, fish, animatePhase);
  }
  if (fish.isBoss) {
    ctx.restore();
  }
}

/**
 * Renders a detailed colorful portrait of a fish (or mystery silhouette) onto a 2D canvas.
 * Used in Catch Modal and Journal cards.
 */
export function renderFishPortrait(canvas, fish, { undiscovered = false, animatePhase = 0 } = {}) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.52);

  if (undiscovered) {
    ctx.filter = 'brightness(0.08) contrast(1.2)';
    ctx.globalAlpha = 0.55;
  }

  const s = Math.min(w, h) * 0.42;
  drawFishArtwork(ctx, fish, s, animatePhase);

  ctx.restore();
}

function _drawStandardFish(ctx, s, c, fish, phase) {
  const sil = fish.silhouette;
  const len = s * (sil === 'slender' || sil === 'billfish' ? 1.85 : sil === 'sturgeon' ? 1.75 : 1.52);
  const height =
    s *
    (sil === 'slender'
      ? 0.46
      : sil === 'billfish'
      ? 0.52
      : sil === 'angler'
      ? 0.88
      : sil === 'carp' || sil === 'perch'
      ? 0.78
      : sil === 'tuna' || sil === 'mahi'
      ? 0.68
      : 0.6);

  const wag = Math.sin(phase) * s * 0.04;

  // Tail fin
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, wag);
  ctx.quadraticCurveTo(-len * 0.68, -height * 0.72 + wag, -len * 0.84, -height * 0.66 + wag);
  ctx.quadraticCurveTo(-len * 0.65, wag, -len * 0.84, height * 0.66 + wag);
  ctx.quadraticCurveTo(-len * 0.68, height * 0.72 + wag, -len * 0.42, wag);
  ctx.closePath();
  ctx.fill();

  // Dorsal fin
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  if (sil === 'billfish') {
    // Tall sail-like marlin/swordfish dorsal
    ctx.moveTo(len * 0.25, -height * 0.48);
    ctx.quadraticCurveTo(len * 0.02, -height * 1.38, -len * 0.32, -height * 0.34);
  } else if (sil === 'mahi') {
    // Full-length crest dorsal
    ctx.moveTo(len * 0.36, -height * 0.45);
    ctx.quadraticCurveTo(0, -height * 0.96, -len * 0.45, -height * 0.25);
  } else {
    ctx.moveTo(len * 0.16, -height * 0.46);
    ctx.quadraticCurveTo(-len * 0.06, -height * 0.98, -len * 0.32, -height * 0.35);
  }
  ctx.closePath();
  ctx.fill();

  // Bottom pelvic/anal fins
  ctx.beginPath();
  ctx.moveTo(-len * 0.02, height * 0.44);
  ctx.quadraticCurveTo(-len * 0.2, height * 0.82, -len * 0.36, height * 0.32);
  ctx.closePath();
  ctx.fill();

  // Main body gradient
  const bodyGrad = ctx.createLinearGradient(0, -height * 0.58, 0, height * 0.58);
  bodyGrad.addColorStop(0.0, c.secondary);
  bodyGrad.addColorStop(0.45, c.primary);
  bodyGrad.addColorStop(1.0, c.belly);
  ctx.fillStyle = bodyGrad;

  ctx.beginPath();
  if (sil === 'billfish') {
    // Long pointed sword bill
    ctx.moveTo(len * 0.92, -height * 0.05);
    ctx.lineTo(len * 0.46, -height * 0.22);
    ctx.quadraticCurveTo(len * 0.06, -height * 0.62, -len * 0.48, -height * 0.12 + wag);
    ctx.lineTo(-len * 0.48, height * 0.12 + wag);
    ctx.quadraticCurveTo(len * 0.06, height * 0.58, len * 0.46, height * 0.14);
    ctx.lineTo(len * 0.92, -height * 0.01);
  } else if (sil === 'mahi') {
    // Steep forehead
    ctx.moveTo(len * 0.52, -height * 0.05);
    ctx.quadraticCurveTo(len * 0.46, -height * 0.6, len * 0.05, -height * 0.55);
    ctx.quadraticCurveTo(-len * 0.28, -height * 0.42, -len * 0.5, -height * 0.08 + wag);
    ctx.lineTo(-len * 0.5, height * 0.1 + wag);
    ctx.quadraticCurveTo(-len * 0.1, height * 0.52, len * 0.45, height * 0.32);
  } else {
    ctx.moveTo(len * 0.54, 0);
    ctx.quadraticCurveTo(len * 0.18, -height * 0.66, -len * 0.5, -height * 0.11 + wag);
    ctx.lineTo(-len * 0.5, height * 0.11 + wag);
    ctx.quadraticCurveTo(len * 0.18, height * 0.66, len * 0.54, 0);
  }
  ctx.closePath();
  ctx.fill();

  // Clip patterns to body
  ctx.save();
  ctx.clip();

  if (c.pattern === 'stripes') {
    ctx.strokeStyle = c.secondary;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = Math.max(2, s * 0.07);
    for (let i = -3; i <= 3; i++) {
      const px = i * len * 0.12;
      ctx.beginPath();
      ctx.moveTo(px + 3, -height * 0.6);
      ctx.quadraticCurveTo(px - 3, 0, px + 2, height * 0.25);
      ctx.stroke();
    }
  } else if (c.pattern === 'spots' || c.pattern === 'mottled') {
    ctx.fillStyle = c.accent;
    ctx.globalAlpha = c.pattern === 'mottled' ? 0.38 : 0.65;
    const spots = [
      [0.12, -0.18, 0.09], [-0.04, -0.1, 0.11], [-0.18, -0.14, 0.08],
      [0.04, 0.06, 0.07], [-0.28, -0.02, 0.07], [0.22, -0.06, 0.07],
    ];
    for (const [fx, fy, fr] of spots) {
      ctx.beginPath();
      ctx.ellipse(fx * len, fy * height, fr * s, fr * s * 0.72, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (sil === 'trout') {
      // Rainbow lateral sheen
      const stripe = ctx.createLinearGradient(-len * 0.4, 0, len * 0.38, 0);
      stripe.addColorStop(0, 'rgba(240, 117, 148, 0)');
      stripe.addColorStop(0.5, 'rgba(240, 117, 148, 0.62)');
      stripe.addColorStop(1, 'rgba(240, 117, 148, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = stripe;
      ctx.fillRect(-len * 0.45, -height * 0.09, len * 0.85, height * 0.18);
    }
  } else if (c.pattern === 'koi') {
    ctx.fillStyle = c.secondary;
    ctx.beginPath();
    ctx.ellipse(len * 0.12, -height * 0.16, len * 0.2, height * 0.28, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.ellipse(-len * 0.14, -height * 0.05, len * 0.14, height * 0.22, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.pattern === 'plates') {
    ctx.fillStyle = c.accent;
    ctx.globalAlpha = 0.55;
    for (let i = -3; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * len * 0.14, -height * 0.35);
      ctx.lineTo(i * len * 0.14 + 5, -height * 0.18);
      ctx.lineTo(i * len * 0.14 - 5, -height * 0.18);
      ctx.closePath();
      ctx.fill();
    }
  } else if (c.pattern === 'scales') {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    for (let x = -len * 0.28; x <= len * 0.22; x += len * 0.11) {
      for (let y = -height * 0.2; y <= height * 0.2; y += height * 0.2) {
        ctx.beginPath();
        ctx.arc(x, y, s * 0.09, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      }
    }
  }

  // Glossy dorsal sheen
  const sheen = ctx.createLinearGradient(0, -height * 0.55, 0, 0);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = sheen;
  ctx.fillRect(-len * 0.5, -height * 0.58, len, height * 0.5);

  ctx.restore();

  // Pectoral side fin
  ctx.fillStyle = c.fin;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  if (sil === 'flying') {
    // Wing-like translucent pectoral fin
    ctx.moveTo(len * 0.18, height * 0.04);
    ctx.quadraticCurveTo(-len * 0.1, height * 0.9, -len * 0.42, height * 0.42);
    ctx.quadraticCurveTo(-len * 0.12, height * 0.22, len * 0.02, height * 0.02);
  } else {
    ctx.moveTo(len * 0.15, height * 0.08);
    ctx.quadraticCurveTo(len * 0.02, height * 0.42, -len * 0.12, height * 0.25);
    ctx.quadraticCurveTo(-len * 0.02, height * 0.1, len * 0.06, height * 0.04);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Gill arc
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = Math.max(1.2, s * 0.03);
  ctx.beginPath();
  ctx.arc(len * 0.22, 0, height * 0.26, Math.PI * 0.68, Math.PI * 1.32);
  ctx.stroke();

  // Whiskers for catfish / koi
  if (c.pattern === 'whiskers') {
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = Math.max(1.2, s * 0.03);
    ctx.beginPath();
    ctx.moveTo(len * 0.44, height * 0.12);
    ctx.quadraticCurveTo(len * 0.58, height * 0.34, len * 0.4, height * 0.5);
    ctx.moveTo(len * 0.46, height * 0.04);
    ctx.quadraticCurveTo(len * 0.66, height * 0.15, len * 0.56, height * 0.36);
    ctx.stroke();
  }

  // Bioluminescent angler lure
  if (sil === 'angler') {
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(len * 0.26, -height * 0.44);
    ctx.quadraticCurveTo(len * 0.56, -height * 0.72, len * 0.66, -height * 0.22);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = c.accent;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#e8fffb';
    ctx.beginPath();
    ctx.arc(len * 0.66, -height * 0.22, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Eye
  const eyeX = sil === 'billfish' ? len * 0.34 : len * 0.34;
  const eyeY = -height * 0.1;
  const eyeR = Math.max(2.5, s * 0.095);
  ctx.fillStyle = '#f8fbff';
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(eyeX + eyeR * 0.2, eyeY, eyeR * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(eyeX + eyeR * 0.02, eyeY - eyeR * 0.24, eyeR * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

function _drawRay(ctx, s, c) {
  const grad = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 1.15);
  grad.addColorStop(0, c.primary);
  grad.addColorStop(0.75, c.secondary);
  grad.addColorStop(1, c.fin);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(s * 0.92, 0);
  ctx.quadraticCurveTo(s * 0.12, -s * 0.92, -s * 0.45, -s * 0.2);
  ctx.lineTo(-s * 1.15, 0);
  ctx.lineTo(-s * 0.45, s * 0.2);
  ctx.quadraticCurveTo(s * 0.12, s * 0.92, s * 0.92, 0);
  ctx.closePath();
  ctx.fill();

  // Glowing moonlight spots
  ctx.save();
  ctx.fillStyle = c.accent;
  ctx.shadowColor = c.accent;
  ctx.shadowBlur = 8;
  const dots = [
    [0.2, -0.25, 0.05], [0.05, -0.45, 0.045], [-0.12, -0.22, 0.04],
    [0.2, 0.25, 0.05], [0.05, 0.45, 0.045], [-0.12, 0.22, 0.04],
  ];
  for (const [dx, dy, r] of dots) {
    ctx.beginPath();
    ctx.arc(dx * s, dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Eyes
  ctx.fillStyle = '#e0f7ff';
  ctx.beginPath();
  ctx.arc(s * 0.56, -s * 0.14, s * 0.055, 0, Math.PI * 2);
  ctx.arc(s * 0.56, s * 0.14, s * 0.055, 0, Math.PI * 2);
  ctx.fill();
}

function _drawOarfish(ctx, s, c, phase) {
  ctx.lineCap = 'round';
  // Red royal dorsal crest
  ctx.strokeStyle = c.fin;
  ctx.lineWidth = s * 0.2;
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const f = i / 16;
    const x = s * 0.82 - f * s * 1.75;
    const y = Math.sin(f * 5.2 + phase) * s * 0.26 - s * 0.1;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Silver ribbon body
  ctx.strokeStyle = c.primary;
  ctx.lineWidth = s * 0.24;
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const f = i / 16;
    const x = s * 0.82 - f * s * 1.75;
    const y = Math.sin(f * 5.2 + phase) * s * 0.26;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Crown plume + eye
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(s * 0.78, -s * 0.06);
  ctx.quadraticCurveTo(s * 0.96, -s * 0.45, s * 0.65, -s * 0.52);
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(s * 0.78, 0, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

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

  // Sole
  ctx.fillStyle = c.fin;
  ctx.fillRect(-s * 0.44, s * 0.44, s * 1.2, s * 0.14);
  // Laces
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
  // Neck & cork
  ctx.fillRect(-s * 0.12, -s * 0.56, s * 0.24, s * 0.4);
  ctx.fillStyle = c.fin;
  ctx.fillRect(-s * 0.1, -s * 0.68, s * 0.2, s * 0.16);
  // Rolled letter inside
  ctx.fillStyle = c.accent;
  ctx.fillRect(-s * 0.1, s * 0.02, s * 0.2, s * 0.42);
  ctx.restore();
}

function _drawTreasureChest(ctx, s, c) {
  ctx.save();
  // Golden aura behind chest
  const glow = ctx.createRadialGradient(0, -s * 0.05, s * 0.1, 0, 0, s * 0.95);
  glow.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
  glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2);
  ctx.fill();

  // Lower wooden chest body
  ctx.fillStyle = c.primary;
  ctx.strokeStyle = c.secondary;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-s * 0.62, -s * 0.12, s * 1.24, s * 0.68, s * 0.1);
  ctx.fill();
  ctx.stroke();

  // Arched lid
  ctx.fillStyle = c.secondary;
  ctx.beginPath();
  ctx.moveTo(-s * 0.64, -s * 0.1);
  ctx.quadraticCurveTo(0, -s * 0.66, s * 0.64, -s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold iron straps & glowing lock clasp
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
