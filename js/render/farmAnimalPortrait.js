/**
 * Lifelike Natural-History 2D Canvas Portrait Renderer for all 7 VAC Farm Animal Species:
 * Chicken (Gà Ta / Gà Phượng Hoàng), Duck (Vịt Cỏ / Thiên Nga Ngọc), Pig (Lợn Hồng / Lợn Vàng),
 * Cow (Bò Sữa Holstein / Bò Sữa Dâu), Sheep (Cừu Trắng / Cừu Lông Vàng),
 * Goat (Dê Núi / Dê Tuyết), and Honeybee (Đàn Ong Mật / Ong Chúa Hoàng Kim).
 * Used in Farm Buy Cards and the live Selected Animal Context Card!
 */

function drawEye(ctx, x, y, r, iris = '#4a2e16') {
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#090d14';
  ctx.beginPath();
  ctx.arc(x + r * 0.08, y, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.28, Math.max(0.9, r * 0.3), 0, Math.PI * 2);
  ctx.fill();
}

function drawBackdrop(ctx, w, h, speciesId, mutant) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (mutant) {
    sky.addColorStop(0, '#3b1c4a');
    sky.addColorStop(0.6, '#7c2d12');
    sky.addColorStop(1, '#451a03');
  } else if (speciesId === 'duck') {
    sky.addColorStop(0, '#60a5fa');
    sky.addColorStop(0.55, '#bae6fd');
    sky.addColorStop(0.58, '#0284c7');
    sky.addColorStop(1, '#0c4a6e');
  } else {
    sky.addColorStop(0, '#60a5fa');
    sky.addColorStop(0.56, '#dbeafe');
    sky.addColorStop(0.58, '#4d9a3e');
    sky.addColorStop(1, '#265c24');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft golden sun glow
  const glow = ctx.createRadialGradient(w * 0.2, h * 0.18, 2, w * 0.2, h * 0.18, w * 0.48);
  glow.addColorStop(0, mutant ? 'rgba(253, 224, 71, 0.55)' : 'rgba(254, 249, 195, 0.52)');
  glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(10, 24, 14, 0.28)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.84, w * 0.34, h * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawChickenPortrait(ctx, s, stage, mutant) {
  const isChick = stage === 0;
  // Legs & 3-toed feet
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = Math.max(1.8, s * 0.065);
  ctx.lineCap = 'round';
  for (const lx of [-0.12, 0.1]) {
    ctx.beginPath();
    ctx.moveTo(s * lx, s * 0.22);
    ctx.lineTo(s * lx, s * 0.56);
    ctx.lineTo(s * (lx + 0.14), s * 0.59);
    ctx.moveTo(s * lx, s * 0.56);
    ctx.lineTo(s * (lx - 0.09), s * 0.59);
    ctx.stroke();
  }

  // Sweeping iridescent tail sickle plumes
  if (!isChick) {
    ctx.fillStyle = mutant ? '#facc15' : '#1b3830';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.26, -s * 0.02);
      ctx.quadraticCurveTo(-s * (0.68 - i * 0.06), -s * (0.58 - i * 0.12), -s * (0.78 - i * 0.05), -s * (0.14 - i * 0.08));
      ctx.quadraticCurveTo(-s * 0.5, -s * (0.28 - i * 0.08), -s * 0.22, s * 0.1);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Plump countershaded chicken body
  const bg = ctx.createLinearGradient(0, -s * 0.36, 0, s * 0.32);
  if (mutant) {
    bg.addColorStop(0, '#ea580c');
    bg.addColorStop(0.55, '#f97316');
    bg.addColorStop(1, '#fde047');
  } else if (isChick) {
    bg.addColorStop(0, '#eab308');
    bg.addColorStop(0.5, '#facc15');
    bg.addColorStop(1, '#fef9c3');
  } else {
    bg.addColorStop(0, '#a85722');
    bg.addColorStop(0.45, '#cf8442');
    bg.addColorStop(1, '#f5ead6');
  }
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(-s * 0.04, s * 0.04, s * 0.42, s * 0.31, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Layered wing coverts
  ctx.fillStyle = mutant ? '#fb923c' : isChick ? '#eab308' : '#8c4318';
  ctx.beginPath();
  ctx.ellipse(-s * 0.08, s * 0.05, s * 0.26, s * 0.16, 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Graceful neck + head
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(s * 0.34, -s * 0.32, s * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.18, -s * 0.12);
  ctx.quadraticCurveTo(s * 0.34, -s * 0.12, s * 0.42, -s * 0.26);
  ctx.lineTo(s * 0.2, -s * 0.34);
  ctx.quadraticCurveTo(s * 0.06, -s * 0.12, s * 0.05, s * 0.04);
  ctx.closePath();
  ctx.fill();

  // 3-lobed crimson comb + dangling wattle
  if (!isChick) {
    ctx.fillStyle = mutant ? '#fef08a' : '#dc2626';
    for (const [cx, cy, r] of [[0.26, -0.5, 0.075], [0.35, -0.54, 0.085], [0.43, -0.49, 0.07]]) {
      ctx.beginPath();
      ctx.arc(s * cx, s * cy, s * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(s * 0.44, -s * 0.16, s * 0.055, s * 0.09, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sharp golden keratin beak
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(s * 0.49, -s * 0.34);
  ctx.lineTo(s * 0.72, -s * 0.26);
  ctx.lineTo(s * 0.48, -s * 0.21);
  ctx.closePath();
  ctx.fill();

  drawEye(ctx, s * 0.4, -s * 0.34, s * 0.058, '#b45309');
}

function drawDuckPortrait(ctx, s, stage, mutant) {
  const isDuckling = stage === 0;
  // Water ripple lines
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  ctx.ellipse(0, s * 0.34, s * 0.62, s * 0.13, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Boat-shaped hull + Mallard chestnut chest
  const hullG = ctx.createLinearGradient(0, -s * 0.15, 0, s * 0.36);
  if (mutant) {
    hullG.addColorStop(0, '#ffffff');
    hullG.addColorStop(1, '#dbeafe');
  } else if (isDuckling) {
    hullG.addColorStop(0, '#facc15');
    hullG.addColorStop(1, '#fef08a');
  } else {
    hullG.addColorStop(0, '#9ca3af');
    hullG.addColorStop(0.6, '#d1d5db');
    hullG.addColorStop(1, '#f3f4f6');
  }
  ctx.fillStyle = hullG;
  ctx.beginPath();
  ctx.moveTo(-s * 0.62, s * 0.04);
  ctx.quadraticCurveTo(-s * 0.2, -s * 0.18, s * 0.42, s * 0.06);
  ctx.quadraticCurveTo(s * 0.44, s * 0.36, 0, s * 0.36);
  ctx.quadraticCurveTo(-s * 0.48, s * 0.36, -s * 0.62, s * 0.04);
  ctx.closePath();
  ctx.fill();

  if (!mutant && !isDuckling) {
    // Rich chestnut breast & royal-blue Mallard speculum wing patch!
    ctx.fillStyle = '#7c3e26';
    ctx.beginPath();
    ctx.ellipse(s * 0.26, s * 0.16, s * 0.2, s * 0.18, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b5a4b';
    ctx.beginPath();
    ctx.ellipse(-s * 0.1, s * 0.08, s * 0.34, s * 0.14, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(-s * 0.22, s * 0.04, s * 0.18, s * 0.07);
  }

  // Graceful S-curved neck & glossy emerald head (or regal Swan neck!)
  const neckCol = mutant ? '#ffffff' : isDuckling ? '#eab308' : '#146c43';
  ctx.strokeStyle = neckCol;
  ctx.lineWidth = s * (mutant ? 0.17 : 0.21);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.28, s * 0.08);
  ctx.bezierCurveTo(s * 0.42, -s * 0.14, s * 0.2, -s * 0.34, s * 0.34, -s * (mutant ? 0.52 : 0.38));
  ctx.stroke();

  if (!mutant && !isDuckling) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = s * 0.055;
    ctx.beginPath();
    ctx.moveTo(s * 0.2, -s * 0.08);
    ctx.lineTo(s * 0.4, -s * 0.04);
    ctx.stroke();
  }

  const hy = mutant ? -s * 0.52 : -s * 0.38;
  ctx.fillStyle = neckCol;
  ctx.beginPath();
  ctx.ellipse(s * 0.36, hy, s * 0.2, s * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Broad spatulate orange duck bill
  ctx.fillStyle = mutant ? '#fb923c' : '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(s * 0.62, hy + s * 0.04, s * 0.18, s * 0.065, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(s * 0.77, hy + s * 0.05, s * 0.028, 0, Math.PI * 2);
  ctx.fill();

  drawEye(ctx, s * 0.42, hy - s * 0.02, s * 0.055, '#1e293b');
}

function drawPigPortrait(ctx, s, stage, mutant) {
  const bg = ctx.createLinearGradient(0, -s * 0.35, 0, s * 0.4);
  if (mutant) {
    bg.addColorStop(0, '#d97706');
    bg.addColorStop(0.55, '#fbbf24');
    bg.addColorStop(1, '#fef08a');
  } else {
    bg.addColorStop(0, '#e890a4');
    bg.addColorStop(0.55, '#f6b8c6');
    bg.addColorStop(1, '#fde4ea');
  }
  const snoutCol = mutant ? '#f59e0b' : '#df7a92';

  // Curly helical tail
  ctx.strokeStyle = snoutCol;
  ctx.lineWidth = Math.max(2, s * 0.065);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.48, -s * 0.06);
  ctx.bezierCurveTo(-s * 0.72, -s * 0.24, -s * 0.68, s * 0.08, -s * 0.56, -s * 0.04);
  ctx.stroke();

  // 4 trotters + dark hooves
  ctx.fillStyle = bg;
  for (const lx of [-0.34, -0.14, 0.14, 0.32]) {
    ctx.beginPath();
    ctx.roundRect(s * (lx - 0.06), s * 0.18, s * 0.12, s * 0.36, s * 0.05);
    ctx.fill();
    ctx.fillStyle = '#3f3532';
    ctx.fillRect(s * (lx - 0.06), s * 0.48, s * 0.12, s * 0.08);
    ctx.fillStyle = bg;
  }

  // Plump rounded pig barrel torso
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(-s * 0.04, s * 0.02, s * 0.5, s * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rounded pig head & rosy jowls
  ctx.beginPath();
  ctx.ellipse(s * 0.4, -s * 0.06, s * 0.28, s * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Projecting flat snout disc with 2 dark nostrils
  ctx.fillStyle = snoutCol;
  ctx.beginPath();
  ctx.ellipse(s * 0.68, -s * 0.02, s * 0.12, s * 0.14, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5c2534';
  ctx.beginPath();
  ctx.ellipse(s * 0.67, -s * 0.03, s * 0.024, s * 0.038, 0, 0, Math.PI * 2);
  ctx.ellipse(s * 0.73, -s * 0.02, s * 0.022, s * 0.036, 0, 0, Math.PI * 2);
  ctx.fill();

  // Drooping triangular ear
  ctx.fillStyle = snoutCol;
  ctx.beginPath();
  ctx.moveTo(s * 0.3, -s * 0.28);
  ctx.quadraticCurveTo(s * 0.56, -s * 0.4, s * 0.54, -s * 0.16);
  ctx.quadraticCurveTo(s * 0.38, -s * 0.18, s * 0.3, -s * 0.28);
  ctx.closePath();
  ctx.fill();

  drawEye(ctx, s * 0.48, -s * 0.12, s * 0.056, '#3f2e21');
}

function drawCowPortrait(ctx, s, stage, mutant) {
  const hideCol = mutant ? '#fff1f2' : '#f4f2ec';
  const patchCol = mutant ? '#f43f5e' : '#1e242b';
  const muzzleCol = mutant ? '#fda4af' : '#e8b4b8';

  // Swishing tail + dark brush tuft
  ctx.strokeStyle = hideCol;
  ctx.lineWidth = Math.max(1.8, s * 0.055);
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, -s * 0.16);
  ctx.quadraticCurveTo(-s * 0.68, s * 0.04, -s * 0.6, s * 0.3);
  ctx.stroke();
  ctx.fillStyle = patchCol;
  ctx.beginPath();
  ctx.ellipse(-s * 0.6, s * 0.34, s * 0.06, s * 0.1, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // 4 slender legs + dark hooves
  for (const lx of [-0.4, -0.22, 0.16, 0.32]) {
    ctx.fillStyle = hideCol;
    ctx.beginPath();
    ctx.roundRect(s * (lx - 0.055), s * 0.12, s * 0.11, s * 0.44, s * 0.04);
    ctx.fill();
    ctx.fillStyle = '#262423';
    ctx.fillRect(s * (lx - 0.055), s * 0.5, s * 0.11, s * 0.08);
  }

  // Pink dairy udder
  if (stage >= 1) {
    ctx.fillStyle = muzzleCol;
    ctx.beginPath();
    ctx.ellipse(-s * 0.18, s * 0.26, s * 0.18, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Broad Holstein body + clipped organic black/strawberry patches!
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(-s * 0.06, -s * 0.04, s * 0.5, s * 0.31, 0, 0, Math.PI * 2);
  ctx.fillStyle = hideCol;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = patchCol;
  ctx.beginPath();
  ctx.ellipse(-s * 0.16, -s * 0.22, s * 0.24, s * 0.22, 0.3, 0, Math.PI * 2);
  ctx.ellipse(s * 0.22, -s * 0.02, s * 0.18, s * 0.2, -0.2, 0, Math.PI * 2);
  ctx.ellipse(-s * 0.44, s * 0.02, s * 0.18, s * 0.18, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Neck + sculpted bovine head + broad pink muzzle
  ctx.fillStyle = hideCol;
  ctx.beginPath();
  ctx.moveTo(s * 0.26, -s * 0.22);
  ctx.lineTo(s * 0.52, -s * 0.32);
  ctx.lineTo(s * 0.56, s * 0.02);
  ctx.lineTo(s * 0.24, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(s * 0.52, -s * 0.22, s * 0.21, s * 0.2, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Broad wet pink muzzle
  ctx.fillStyle = muzzleCol;
  ctx.beginPath();
  ctx.ellipse(s * 0.68, -s * 0.11, s * 0.14, s * 0.13, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b2229';
  ctx.beginPath();
  ctx.arc(s * 0.68, -s * 0.12, s * 0.025, 0, Math.PI * 2);
  ctx.arc(s * 0.75, -s * 0.1, s * 0.024, 0, Math.PI * 2);
  ctx.fill();

  // Upward-curving ivory horns & ear
  if (stage >= 1) {
    ctx.strokeStyle = '#f3e5bd';
    ctx.lineWidth = Math.max(2, s * 0.068);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s * 0.44, -s * 0.38);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.54, s * 0.48, -s * 0.6);
    ctx.moveTo(s * 0.54, -s * 0.38);
    ctx.quadraticCurveTo(s * 0.64, -s * 0.52, s * 0.6, -s * 0.58);
    ctx.stroke();
  }
  ctx.fillStyle = patchCol;
  ctx.beginPath();
  ctx.ellipse(s * 0.34, -s * 0.32, s * 0.12, s * 0.055, -0.35, 0, Math.PI * 2);
  ctx.fill();

  drawEye(ctx, s * 0.54, -s * 0.24, s * 0.056, '#3f2e21');
}

function drawSheepPortrait(ctx, s, stage, mutant) {
  const woolCol = mutant ? '#fef08a' : '#f5f0e4';
  const woolEdge = mutant ? '#eab308' : '#d6ccb8';
  const faceCol = mutant ? '#92400e' : '#3b322c';

  // Slender dark legs
  ctx.fillStyle = faceCol;
  for (const lx of [-0.34, -0.14, 0.14, 0.32]) {
    ctx.beginPath();
    ctx.roundRect(s * (lx - 0.048), s * 0.16, s * 0.096, s * 0.4, s * 0.04);
    ctx.fill();
  }

  // Fluffy multi-puff Merino wool fleece!
  ctx.fillStyle = woolEdge;
  const puffs = [[-0.36, 0.02, 0.22], [-0.14, -0.18, 0.25], [0.14, -0.16, 0.24], [0.28, 0.04, 0.22], [0.06, 0.14, 0.24], [-0.2, 0.14, 0.23]];
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(s * px, s * (py + 0.03), s * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = woolCol;
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(s * px, s * py, s * (r * 0.92), 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm charcoal sheep face + drooping ear + fluffy forehead wool tuft
  ctx.fillStyle = faceCol;
  ctx.beginPath();
  ctx.ellipse(s * 0.46, -s * 0.08, s * 0.22, s * 0.17, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(s * 0.32, -s * 0.14, s * 0.12, s * 0.055, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = woolCol;
  ctx.beginPath();
  ctx.arc(s * 0.42, -s * 0.24, s * 0.13, 0, Math.PI * 2);
  ctx.fill();

  drawEye(ctx, s * 0.5, -s * 0.12, s * 0.054, '#78350f');
}

function drawGoatPortrait(ctx, s, stage, mutant) {
  const coatCol = mutant ? '#e0f2fe' : '#dfd5c3';
  const markCol = mutant ? '#38bdf8' : '#4e4138';
  const hornCol = mutant ? '#bae6fd' : '#6e6258';

  // Agile legs with dark alpine stockings
  for (const lx of [-0.34, -0.16, 0.14, 0.3]) {
    ctx.fillStyle = coatCol;
    ctx.fillRect(s * (lx - 0.048), s * 0.1, s * 0.096, s * 0.22);
    ctx.fillStyle = markCol;
    ctx.fillRect(s * (lx - 0.044), s * 0.3, s * 0.088, s * 0.26);
  }

  // Lean torso + dark dorsal stripe + cheeky upturned tail
  ctx.fillStyle = coatCol;
  ctx.beginPath();
  ctx.ellipse(-s * 0.06, 0, s * 0.44, s * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = markCol;
  ctx.lineWidth = s * 0.075;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.44, -s * 0.1);
  ctx.lineTo(-s * 0.58, -s * 0.26);
  ctx.stroke();

  // Upright neck + wedge goat head + goatee beard
  ctx.fillStyle = coatCol;
  ctx.beginPath();
  ctx.moveTo(s * 0.18, -s * 0.04);
  ctx.lineTo(s * 0.38, -s * 0.42);
  ctx.lineTo(s * 0.52, -s * 0.34);
  ctx.lineTo(s * 0.34, s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(s * 0.48, -s * 0.34, s * 0.22, s * 0.14, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Signature pointed chin goatee
  ctx.fillStyle = markCol;
  ctx.beginPath();
  ctx.moveTo(s * 0.56, -s * 0.22);
  ctx.lineTo(s * 0.64, -s * 0.02);
  ctx.lineTo(s * 0.48, -s * 0.18);
  ctx.closePath();
  ctx.fill();

  // Long backward-arching ridged mountain horns!
  ctx.strokeStyle = hornCol;
  ctx.lineWidth = Math.max(2, s * 0.068);
  ctx.beginPath();
  ctx.moveTo(s * 0.42, -s * 0.46);
  ctx.quadraticCurveTo(s * 0.22, -s * 0.72, s * 0.04, -s * 0.56);
  ctx.moveTo(s * 0.48, -s * 0.44);
  ctx.quadraticCurveTo(s * 0.32, -s * 0.68, s * 0.14, -s * 0.54);
  ctx.stroke();

  drawEye(ctx, s * 0.5, -s * 0.37, s * 0.052, '#d97706');
}

function drawBeePortrait(ctx, s, stage, mutant) {
  // Wooden Langstroth beehive + dripping golden honey
  ctx.fillStyle = mutant ? '#fde047' : '#d97706';
  ctx.beginPath();
  ctx.roundRect(-s * 0.48, -s * 0.18, s * 0.62, s * 0.62, s * 0.06);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-s * 0.5, 0, s * 0.66, s * 0.06);
  ctx.fillRect(-s * 0.5, s * 0.22, s * 0.66, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(-s * 0.58, -s * 0.16);
  ctx.lineTo(-s * 0.17, -s * 0.48);
  ctx.lineTo(s * 0.24, -s * 0.16);
  ctx.closePath();
  ctx.fill();
  // Dripping golden honey bead
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(-s * 0.17, s * 0.34, s * 0.09, 0, Math.PI * 2);
  ctx.fill();

  // Close-up lifelike striped golden Honeybee flying beside hive!
  const bx = s * 0.36;
  const by = -s * 0.18;
  // Translucent fluttering wings
  ctx.fillStyle = 'rgba(224, 242, 254, 0.82)';
  ctx.beginPath();
  ctx.ellipse(bx - s * 0.06, by - s * 0.22, s * 0.22, s * 0.1, -0.4, 0, Math.PI * 2);
  ctx.ellipse(bx + s * 0.08, by - s * 0.2, s * 0.18, s * 0.09, 0.35, 0, Math.PI * 2);
  ctx.fill();
  // Striped oval bee body
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(bx, by, s * 0.26, s * 0.17, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = mutant ? '#fef08a' : '#f59e0b';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#18181b';
  ctx.fillRect(bx - s * 0.18, by - s * 0.25, s * 0.08, s * 0.5);
  ctx.fillRect(bx - s * 0.02, by - s * 0.25, s * 0.08, s * 0.5);
  ctx.fillRect(bx + s * 0.14, by - s * 0.25, s * 0.14, s * 0.5);
  ctx.restore();
  drawEye(ctx, bx + s * 0.18, by - s * 0.04, s * 0.045, '#090d14');
}

/**
 * Renders a crisp, lifelike 2D natural-history portrait of any farm animal onto a canvas element.
 */
export function renderFarmAnimalPortrait(canvas, speciesId, { stage = 1, mutant = false } = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  drawBackdrop(ctx, w, h, speciesId, mutant);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.54);
  if (mutant) {
    ctx.shadowColor = 'rgba(253, 224, 71, 0.8)';
    ctx.shadowBlur = 10;
  }
  const s = Math.min(w, h) * 0.56;
  if (speciesId === 'chicken') drawChickenPortrait(ctx, s, stage, mutant);
  else if (speciesId === 'duck') drawDuckPortrait(ctx, s, stage, mutant);
  else if (speciesId === 'pig') drawPigPortrait(ctx, s, stage, mutant);
  else if (speciesId === 'cow') drawCowPortrait(ctx, s, stage, mutant);
  else if (speciesId === 'sheep') drawSheepPortrait(ctx, s, stage, mutant);
  else if (speciesId === 'goat') drawGoatPortrait(ctx, s, stage, mutant);
  else if (speciesId === 'bee') drawBeePortrait(ctx, s, stage, mutant);
  ctx.restore();
}
