/**
 * Handcrafted 3D Low-Poly / Painterly Worlds for ALL 8 Fishing Zones.
 * Each zone returns:
 *   - staticMesh:   Float32Array of all static 3D mountains, cabins, bridges, trees, foreground docks
 *   - dynamicDraw(time, daylight): returns small dynamic Float32Array (waterfall foam, sailboats,
 *                                  lighthouse beam, trawler, drifting ice floes, aurora curtains)
 * Coordinate frame:
 *   y = 0 is the water plane; -Z is out across the water toward horizon; +Z is behind angler/shore.
 *   Camera stands near (0, 5.4, 12.2) looking toward (0, -0.2, -32) so horizon aligns with 36% screen Y.
 */

import { MeshBuilder, hexRgb, mixRgb, mulberry32, shadeRgb } from './math3d.js?v=21';

/** Reusable stylized 3D soaring bird (white heron, seagull, mountain eagle, swamp egret, albatross). */
function addBird3D(mb, x, y, z, scale, flapPhase, heading, col = [0.96, 0.98, 1.0]) {
  const flap = Math.sin(flapPhase) * 0.55 * scale;
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const pt = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const nose = pt(0, 0, -0.75 * scale);
  const tail = pt(0, 0.04 * scale, 0.75 * scale);
  const midL = pt(-0.35 * scale, 0.08 * scale, 0);
  const midR = pt(0.35 * scale, 0.08 * scale, 0);
  const tipL = pt(-1.65 * scale, flap, 0.18 * scale);
  const tipR = pt(1.65 * scale, flap, 0.18 * scale);
  const wingShade = shadeRgb(col, 0.9);
  mb.addTri(nose, midL, tipL, col, 0.08);
  mb.addTri(tail, tipL, midL, wingShade, 0.06);
  mb.addTri(nose, tipR, midR, col, 0.08);
  mb.addTri(tail, midR, tipR, wingShade, 0.06);
}

/** Decorative shoreline wooden post lantern glowing warmly at dusk/night! */
function addPostLantern(mb, x, baseY, z, height = 2.6, postHex = '#4e331e', glowHex = '#ffd873') {
  mb.addCylinder(x, baseY, z, 0.14, 0.11, height, 6, hexRgb(postHex));
  mb.addBox(x, baseY + height + 0.28, z, 0.36, 0.44, 0.36, hexRgb(glowHex), 0, 0.95);
  mb.addPyramidRoof(x, baseY + height + 0.5, z, 0.58, 0.24, 0.58, hexRgb('#2a2a32'));
}

/** Shoreline cattail / reed clump for lush natural lakeside banks! */
function addReedClump(mb, x, z, rand, count = 5) {
  const stalk = hexRgb('#3b6e3c');
  const tip = hexRgb('#694528');
  for (let i = 0; i < count; i++) {
    const rx = x + (rand() - 0.5) * 1.8;
    const rz = z + (rand() - 0.5) * 1.4;
    const h = 1.1 + rand() * 0.85;
    mb.addCylinder(rx, -0.2, rz, 0.06, 0.04, h, 4, shadeRgb(stalk, 0.85 + rand() * 0.3));
    if (i % 2 === 0) {
      mb.addCylinder(rx, h * 0.65, rz, 0.09, 0.09, 0.32, 5, tip);
    }
  }
}

function buildWoodenDockForeground(mb, tintHex = '#6e4a30', postHex = '#4f3320', wide = false) {
  const deckCol = hexRgb(tintHex);
  const plankAlt = shadeRgb(deckCol, 0.9);
  const postCol = hexRgb(postHex);
  const dockW = wide ? 22 : 16;
  const zNear = 13.8;
  const zEdge = 2.15;

  // Deck support beams & pilings dipping into water (extended rearward for distant angled camera!)
  for (const px of [-dockW * 0.42, -dockW * 0.16, dockW * 0.16, dockW * 0.42]) {
    mb.addCylinder(px, -2.0, zEdge + 0.3, 0.32, 0.3, 3.05, 7, postCol);
    mb.addCylinder(px, -2.0, zEdge + 3.2, 0.3, 0.28, 2.8, 6, postCol);
    mb.addCylinder(px, -2.0, zEdge + 6.8, 0.3, 0.28, 2.8, 6, postCol);
    mb.addCylinder(px, -2.0, zEdge + 10.6, 0.3, 0.28, 2.8, 6, postCol);
  }
  // Corner tall mooring bollards visible at left/right edges
  mb.addCylinder(-5.3, -1.6, zEdge + 0.35, 0.32, 0.3, 3.55, 8, postCol);
  mb.addCylinder(-5.3, 1.95, zEdge + 0.35, 0.36, 0.3, 0.18, 8, shadeRgb(deckCol, 1.15));
  mb.addCylinder(5.3, -1.6, zEdge + 0.35, 0.32, 0.3, 3.55, 8, postCol);
  mb.addCylinder(5.3, 1.95, zEdge + 0.35, 0.36, 0.3, 0.18, 8, shadeRgb(deckCol, 1.15));

  // Perspective horizontal planks across dock
  const planks = 14;
  const stepZ = (zNear - zEdge) / planks;
  for (let i = 0; i < planks; i++) {
    const cz = zEdge + (i + 0.5) * stepZ;
    mb.addBox(0, 0.82, cz, dockW, 0.24, stepZ - 0.08, i % 2 === 0 ? deckCol : plankAlt);
  }
  // Side curb rails
  mb.addBox(-dockW * 0.48, 1.02, (zNear + zEdge) * 0.5, 0.36, 0.22, zNear - zEdge, shadeRgb(deckCol, 1.1));
  mb.addBox(dockW * 0.48, 1.02, (zNear + zEdge) * 0.5, 0.36, 0.22, zNear - zEdge, shadeRgb(deckCol, 1.1));
}

function buildStoneBankForeground(mb, rand, cold = false) {
  const base = cold ? hexRgb('#6c7880') : hexRgb('#586652');
  const rock = cold ? hexRgb('#87949e') : hexRgb('#767368');
  mb.addBox(0, 0.22, 8.8, 40, 1.4, 13.4, base);
  for (let i = -12; i <= 12; i++) {
    const x = i * 1.15 + (rand() - 0.5) * 0.42;
    const z = 2.0 + rand() * 1.1;
    const rx = 0.72 + rand() * 0.6;
    const ry = 0.42 + rand() * 0.32;
    mb.addRockBlob(x, 0.56 + rand() * 0.22, z, rx, ry, 0.75 + rand() * 0.48, shadeRgb(rock, 0.82 + rand() * 0.32), rand, 0.28);
  }
}

function buildBoatSternForeground(mb) {
  const white = hexRgb('#dce6f0');
  const navy = hexRgb('#1f3b63');
  const teak = hexRgb('#91663c');
  const orange = hexRgb('#f05a38');
  const glass = hexRgb('#162a42');

  // Teak deck floor + sleek offshore hull & wheelhouse rear silhouette visible in angled view!
  mb.addBox(0, 0.65, 6.2, 12.6, 0.28, 7.8, teak);
  mb.addBox(0, 0.38, 11.4, 12.0, 1.1, 3.6, navy);
  mb.addBox(0, 1.45, 11.5, 9.2, 1.7, 3.2, white);
  mb.addBox(0, 1.68, 9.88, 7.2, 0.85, 0.16, glass, 0, 0.12);
  mb.addBox(0, 2.38, 11.4, 9.8, 0.22, 3.8, shadeRgb(white, 0.94));
  // Curved gunwale transom wall
  mb.addBox(0, 1.12, 2.38, 11.4, 0.68, 0.48, white);
  mb.addBox(0, 0.55, 2.24, 11.6, 0.62, 0.36, navy);
  mb.addBox(-5.6, 1.28, 5.8, 0.52, 0.86, 7.4, white, 0.06);
  mb.addBox(5.6, 1.28, 5.8, 0.52, 0.86, 7.4, white, -0.06);
  // Stainless steel stern safety rail
  const rail = hexRgb('#c5d4e2');
  mb.addCylinder(-4.3, 1.4, 2.38, 0.075, 0.075, 0.72, 6, rail);
  mb.addCylinder(4.3, 1.4, 2.38, 0.075, 0.075, 0.72, 6, rail);
  mb.addBox(-3.45, 2.08, 2.38, 2.3, 0.09, 0.09, rail);
  mb.addBox(3.45, 2.08, 2.38, 2.3, 0.09, 0.09, rail);
  // Orange & white life ring mounted on right rail
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = i % 2 === 0 ? orange : white;
    mb.addBox(4.15 + Math.cos(a) * 0.38, 1.58 + Math.sin(a) * 0.38, 2.66, 0.22, 0.22, 0.16, col, 0);
  }
}

function buildIceShelfForeground(mb, rand) {
  const snow = hexRgb('#eaf6ff');
  const ice = hexRgb('#9ecae6');
  mb.addBox(0, 0.3, 8.8, 40, 1.2, 13.4, ice);
  mb.addBox(0, 0.94, 8.9, 40, 0.28, 13.2, snow);
  for (let i = -11; i <= 11; i++) {
    const x = i * 1.35 + (rand() - 0.5) * 0.38;
    const z = 1.95 + rand() * 0.75;
    mb.addRockBlob(x, 0.65, z, 1.05 + rand() * 0.55, 0.34 + rand() * 0.18, 0.85 + rand() * 0.4, i % 2 === 0 ? snow : ice, rand, 0.25);
  }
}

// ===========================================================================
// 1. HỒ TĨNH (Calm Lake)
// ===========================================================================
function buildCalmLake() {
  const mb = new MeshBuilder();
  const rand = mulberry32(101);
  const rock = hexRgb('#4e646e');
  const grass = hexRgb('#2f6d4a');
  const snow = hexRgb('#d8edf5');

  // Distant pine mountain amphitheater curving behind the lake
  mb.addTerrain({
    xMin: -95, xMax: 95, zMin: -98, zMax: -34, cols: 38, rows: 14,
    heightFn(x, z, fx, fz) {
      const distBack = 1 - fz; // 1 at back, 0 at shore
      const ridge =
        Math.sin(x * 0.08 + 0.5) * 7.5 +
        Math.cos(x * 0.17 - 1.1) * 4.2 +
        Math.sin(x * 0.035) * 5.0;
      const sideLift = Math.pow(Math.abs(fx - 0.5) * 2, 1.6) * 8.0;
      const h = (distBack * 17.5 + sideLift * 0.45 + ridge * distBack) - 1.5;
      return fz > 0.88 ? Math.max(-2.2, h * (1 - fz) * 8 - 0.6) : h;
    },
    colorFn(x, y) {
      if (y > 16) return mixRgb(rock, snow, Math.min(1, (y - 16) / 6));
      if (y > 7) return mixRgb(grass, rock, (y - 7) / 9);
      return shadeRgb(grass, 0.88 + Math.sin(x * 0.3) * 0.1);
    },
  });

  // Evergreen pine forests along far shore and coves
  const pineCol = hexRgb('#1f593b');
  for (let i = 0; i < 42; i++) {
    const x = -66 + (i / 41) * 132 + (rand() - 0.5) * 2.5;
    const z = -42 - rand() * 14 - Math.abs(x) * 0.1;
    mb.addPineTree(x, 0.2 + rand() * 1.4, z, 1.2 + rand() * 1.3, shadeRgb(pineCol, 0.85 + rand() * 0.3));
  }

  // Cozy lakeside wooden boathouse + stone chimney + small jetty & moored rowboat on far-left shore
  mb.addBox(-24, 1.4, -44, 5.4, 2.7, 4.0, hexRgb('#8c613d'), 0.25);
  mb.addGableRoof(-24, 2.75, -44, 6.5, 2.3, 4.7, hexRgb('#5c3828'), 0.25);
  mb.addBox(-25.8, 3.6, -45.2, 0.85, 2.2, 0.85, hexRgb('#6c6862'), 0.25); // Stone chimney
  mb.addBox(-22.6, 1.4, -41.9, 1.3, 1.05, 0.2, hexRgb('#ffe28a'), 0.25, 0.9);
  mb.addBox(-24.8, 1.4, -41.9, 1.1, 1.0, 0.2, hexRgb('#ffdc7d'), 0.25, 0.85);
  mb.addBox(-20.2, 0.32, -41.2, 3.8, 0.22, 1.9, hexRgb('#754e2f'), 0.25); // Mini jetty
  // Moored rustic wooden rowboat beside jetty
  mb.addBox(-17.6, 0.16, -39.4, 3.2, 0.42, 1.15, hexRgb('#9e4c36'), -0.4);
  mb.addBox(-17.6, 0.32, -39.4, 2.5, 0.16, 0.78, hexRgb('#5c341f'), -0.4);

  // Far-right scenic wooden observation pavilion + blooming pink/white lotus clusters
  mb.addCylinder(26, 0.1, -43, 0.2, 0.18, 2.8, 5, hexRgb('#5c3820'));
  mb.addCylinder(30, 0.1, -43, 0.2, 0.18, 2.8, 5, hexRgb('#5c3820'));
  mb.addPyramidRoof(28, 2.9, -43, 5.4, 2.0, 4.8, hexRgb('#7a4d2c'));
  addPostLantern(mb, 24.4, 0.0, -40.8, 2.2);

  for (const [lx, lz, isPink] of [[-12, -16, true], [-14.5, -21, false], [13.5, -17, true], [16.5, -23, false]]) {
    mb.addCylinder(lx, 0.04, lz, 1.15, 1.15, 0.08, 8, hexRgb('#2e7d47'));
    mb.addRockBlob(lx, 0.2, lz, 0.38, 0.24, 0.38, hexRgb(isPink ? '#f9a8c9' : '#fff5f8'), rand, 0.14, 0.18);
  }

  // Side shore banks, boulders & lush cattail reed beds
  // (right-hand bank keeps only low rocks/reeds near the 90° side camera so no tree ever blocks the view!)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = side * (16 + i * 3.8);
      const z = -6 - i * 5.2;
      mb.addRockBlob(x, 0.3, z, 3.6, 1.5, 3.2, shadeRgb(grass, 0.8), rand, 0.25);
      if (side < 0 || i >= 4) {
        mb.addPineTree(x + side * 1.4, 1.0, z - 0.8, 1.1 + rand() * 0.6, pineCol);
      } else {
        rand(); // keep deterministic RNG sequence
      }
      if (i < 3) addReedClump(mb, x - side * 2.2, z + 1.4, rand, 5);
    }
  }

  buildWoodenDockForeground(mb, '#785032', '#4c301c');
  // Warm dock post lanterns on both foreground corners
  addPostLantern(mb, -5.3, 1.85, 2.5, 0.42, '#4c301c', '#ffde82');
  addPostLantern(mb, 5.3, 1.85, 2.5, 0.42, '#4c301c', '#ffde82');

  // Dynamic soaring white lake herons + gentle rising boathouse chimney smoke!
  const dynRand = mulberry32(109);
  const dynamicDraw = (time) => {
    const dmb = new MeshBuilder();
    for (let b = 0; b < 3; b++) {
      const phase = time * 0.22 + b * 2.1;
      const bx = Math.sin(phase) * (24 + b * 7);
      const bz = -46 - b * 8 + Math.cos(phase) * 7;
      const by = 11.5 + b * 2.2 + Math.sin(time * 1.6 + b) * 0.8;
      const heading = Math.atan2(Math.cos(phase) * 24, -Math.sin(phase) * 7);
      addBird3D(dmb, bx, by, bz, 0.95 + b * 0.12, time * 5.2 + b * 1.9, heading, [0.97, 0.99, 1.0]);
    }
    // Soft rising woodsmoke puffs from the boathouse chimney
    for (let p = 0; p < 3; p++) {
      const u = (time * 0.28 + p / 3) % 1;
      const sy = 5.0 + u * 5.2;
      const sx = -25.8 + Math.sin(u * 4 + p) * 0.9 + u * 1.4;
      const sr = 0.45 + u * 0.65;
      dmb.addRockBlob(sx, sy, -45.2, sr, sr * 0.75, sr, [0.86, 0.9, 0.94], dynRand, 0.14, 0.08);
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 2. HỒ CÂU DỊCH VỤ SEN VÀNG (Golden Lotus Fishing Pond)
// ===========================================================================
function buildStockedPond() {
  const mb = new MeshBuilder();
  const rand = mulberry32(202);
  const lawn = hexRgb('#3f8248');
  const hill = hexRgb('#366858');

  // Soft manicured park hills wrapping around the pond
  mb.addTerrain({
    xMin: -82, xMax: 82, zMin: -84, zMax: -34, cols: 30, rows: 10,
    heightFn(x, z, fx, fz) {
      const back = 1 - fz;
      const swell = Math.sin(x * 0.09) * 3.8 + Math.cos(x * 0.05) * 2.5;
      return fz > 0.82 ? 0.55 - (fz - 0.82) * 8 : back * 9.5 + swell * back + 0.6;
    },
    colorFn(x, y) {
      return y > 4.5 ? mixRgb(lawn, hill, Math.min(1, (y - 4.5) / 5)) : lawn;
    },
  });

  // Pond stone embankment rim
  mb.addBox(0, 0.35, -36.5, 76, 1.1, 2.4, hexRgb('#918b7a'));

  // Main 3D Ticket Cabin & Pavilion on far-right shore
  const cx = 18, cz = -39;
  mb.addBox(cx, 2.3, cz, 9.5, 3.8, 6.2, hexRgb('#b87f4b'), -0.18);
  mb.addGableRoof(cx, 4.2, cz, 11.4, 3.0, 7.6, hexRgb('#a83c2f'), -0.18);
  // Glowing cabin windows & porch door
  mb.addBox(cx - 2.4, 2.3, cz + 3.05, 1.9, 1.4, 0.25, hexRgb('#ffe48f'), -0.18, 0.9);
  mb.addBox(cx + 2.4, 2.3, cz + 3.05, 1.9, 1.4, 0.25, hexRgb('#ffe48f'), -0.18, 0.9);
  mb.addBox(cx, 1.8, cz + 3.05, 1.6, 2.4, 0.25, hexRgb('#5c3318'), -0.18);
  // Golden wooden signboard beside cabin
  mb.addCylinder(cx - 8.2, 0, cz + 2.5, 0.22, 0.2, 4.2, 6, hexRgb('#5c361a'));
  mb.addBox(cx - 8.2, 3.6, cz + 2.5, 5.2, 2.0, 0.35, hexRgb('#f2cc68'), -0.1, 0.22);

  // Left-bank wooden fishing gazebo + small jetty pier
  const gx = -19, gz = -38.5;
  for (const [ox, oz] of [[-2.6, -2.2], [2.6, -2.2], [-2.6, 2.2], [2.6, 2.2]]) {
    mb.addCylinder(gx + ox, 0.2, gz + oz, 0.22, 0.2, 3.5, 6, hexRgb('#693f22'));
  }
  mb.addPyramidRoof(gx, 3.7, gz, 7.2, 2.5, 6.4, hexRgb('#c47d33'));
  mb.addBox(gx, 0.5, gz + 4.4, 3.4, 0.3, 4.2, hexRgb('#875b36')); // Mini jetty

  // Glowing string lanterns along fence posts around the pond!
  const lampCol = hexRgb('#ffd466');
  for (let i = -6; i <= 6; i++) {
    const lx = i * 5.2;
    const lz = -35.8;
    mb.addCylinder(lx, 0, lz, 0.14, 0.12, 2.6, 5, hexRgb('#52341c'));
    mb.addRockBlob(lx, 2.75, lz, 0.38, 0.42, 0.38, lampCol, rand, 0.08, 0.95);
  }

  // Parkland leafy trees
  const treeCol = hexRgb('#377d42');
  for (let i = 0; i < 18; i++) {
    const tx = -46 + (i / 17) * 92 + (rand() - 0.5) * 3;
    if (Math.abs(tx - cx) < 9 || Math.abs(tx - gx) < 6) continue;
    mb.addLeafyTree(tx, 0.6, -42 - rand() * 8, 1.3 + rand() * 0.7, shadeRgb(treeCol, 0.88 + rand() * 0.26), rand);
  }

  // Ornamental red-and-gold curved wooden arch bridge leading to central golden lotus islet!
  const redLacquer = hexRgb('#b8342a');
  const goldTrim = hexRgb('#f2c85b');
  mb.addRockBlob(0, -0.35, -30, 5.2, 1.05, 3.6, hexRgb('#3f8248'), rand, 0.16);
  for (let i = 0; i < 6; i++) {
    const f = (i + 0.5) / 6;
    const bx = -13 + f * 10.5;
    const arch = Math.sin(f * Math.PI) * 1.65;
    mb.addBox(bx, 0.6 + arch, -32.5, 2.0, 0.28, 2.1, hexRgb('#875632'));
    mb.addBox(bx, 1.25 + arch, -31.5, 2.0, 0.18, 0.16, redLacquer);
    mb.addBox(bx, 1.25 + arch, -33.5, 2.0, 0.18, 0.16, redLacquer);
    if (i % 2 === 0) {
      mb.addCylinder(bx, 0.6 + arch, -31.5, 0.1, 0.1, 0.9, 5, redLacquer);
      mb.addBox(bx, 1.55 + arch, -31.5, 0.22, 0.22, 0.22, goldTrim, 0, 0.45);
    }
  }
  // Blooming golden lotus clusters around central islet & pond margins
  for (const [lx, lz] of [[-12, -16], [-15, -22], [-4.5, -27], [4.5, -28], [13, -18], [16, -24]]) {
    mb.addCylinder(lx, 0.04, lz, 1.25, 1.25, 0.08, 8, hexRgb('#2e7d47'));
    mb.addRockBlob(lx, 0.22, lz, 0.44, 0.28, 0.44, hexRgb('#ffd659'), rand, 0.14, 0.32);
  }

  buildWoodenDockForeground(mb, '#8a5d38', '#54351c', true);
  addPostLantern(mb, -5.3, 1.85, 2.5, 0.42, '#54351c', '#ffd466');
  addPostLantern(mb, 5.3, 1.85, 2.5, 0.42, '#54351c', '#ffd466');

  // Dynamic decorative pond water fountain plume + softly swaying glowing festival lanterns!
  const dynRand = mulberry32(209);
  const dynamicDraw = (time) => {
    const dmb = new MeshBuilder();
    const sprayCol = [0.92, 0.98, 1.0];
    for (let i = 0; i < 6; i++) {
      const u = (time * 1.45 + i / 6) % 1;
      const a = (i / 6) * Math.PI * 2 + time * 0.8;
      const fy = 0.6 + Math.sin(u * Math.PI) * 2.8;
      const rad = 0.4 + u * 2.1;
      dmb.addRockBlob(Math.cos(a) * rad, fy, -30 + Math.sin(a) * rad * 0.6, 0.34, 0.42, 0.34, sprayCol, dynRand, 0.12, 0.35);
    }
    // Swaying warm red-gold lanterns hanging over the gazebo & pond entrance
    for (let l = -2; l <= 2; l++) {
      const sway = Math.sin(time * 2.2 + l) * 0.25;
      dmb.addRockBlob(-19 + l * 1.5 + sway, 3.05, -36.2, 0.3, 0.38, 0.3, hexRgb('#ff8844'), dynRand, 0.08, 0.92);
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 3. KHÚC SÔNG (River Bend)
// ===========================================================================
function buildRiverBend() {
  const mb = new MeshBuilder();
  const rand = mulberry32(303);
  const hillGreen = hexRgb('#4e6e48');
  const autumnOrange = hexRgb('#c76e30');
  const autumnGold = hexRgb('#d99e36');
  const willowGreen = hexRgb('#4a8042');

  // Rolling autumn valley hills
  mb.addTerrain({
    xMin: -90, xMax: 90, zMin: -96, zMax: -36, cols: 34, rows: 12,
    heightFn(x, z, fx, fz) {
      const back = 1 - fz;
      const riverCut = Math.exp(-Math.pow((x - 4) / 14, 2)) * 10;
      const h = back * 14.5 + Math.sin(x * 0.075) * 4.5 * back - riverCut * (1 - back * 0.5);
      return fz > 0.84 ? Math.max(-1.8, h * (1 - fz) * 5) : h;
    },
    colorFn(x, y) {
      return y > 6.5 ? mixRgb(hillGreen, autumnOrange, Math.min(1, (y - 6.5) / 8)) : hillGreen;
    },
  });

  // Iconic 3D Multi-Arch Stone Bridge spanning across the river bend!
  const stone = hexRgb('#878075');
  const stoneDark = shadeRgb(stone, 0.78);
  const bz = -44;
  // Bridge piers standing in water + vintage glowing stone bridge lamps!
  for (const px of [-16, -6, 4, 14, 24]) {
    mb.addBox(px, 1.2, bz, 2.2, 4.4, 3.6, stoneDark);
    addPostLantern(mb, px, 4.4, bz + 1.55, 1.45, '#3b3733', '#ffd878');
  }
  // Curved deck spanning across piers
  for (let i = 0; i < 8; i++) {
    const x = -14 + i * 5.0;
    const archLift = Math.sin(((i + 0.5) / 8) * Math.PI) * 1.4;
    mb.addBox(x, 3.4 + archLift, bz, 5.2, 0.9, 3.4, stone);
    // Stone parapet railings
    mb.addBox(x, 4.2 + archLift, bz + 1.5, 5.2, 0.65, 0.35, shadeRgb(stone, 1.08));
    mb.addBox(x, 4.2 + archLift, bz - 1.5, 5.2, 0.65, 0.35, shadeRgb(stone, 1.08));
  }

  // Rustic wooden waterwheel millhouse nestled on the left autumn riverbank!
  const mx = -24, mz = -34;
  mb.addBox(mx, 2.0, mz, 5.8, 3.6, 4.8, hexRgb('#875d39'), 0.28);
  mb.addGableRoof(mx, 3.8, mz, 6.8, 2.4, 5.6, hexRgb('#6b3324'), 0.28);
  mb.addBox(mx + 1.2, 2.2, mz + 2.35, 1.3, 1.1, 0.2, hexRgb('#ffe082'), 0.28, 0.9);

  // Lush weeping willows, crimson & golden autumn maples + riverside reed beds!
  const autumnCrimson = hexRgb('#b83e2b');
  for (let i = 0; i < 28; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (16 + rand() * 34);
    const z = -14 - rand() * 34;
    if (Math.abs(x - mx) < 6 && Math.abs(z - mz) < 6) continue;
    if (x > 8 && z > -26) continue; // keep the 90° side camera sight-line completely clear of trees
    const isWillow = i % 4 === 0;
    const col = isWillow ? willowGreen : i % 4 === 1 ? autumnOrange : i % 4 === 2 ? autumnGold : autumnCrimson;
    mb.addLeafyTree(x, 0.2, z, 1.3 + rand() * 0.95, col, rand, isWillow);
  }
  addReedClump(mb, -15, -18, rand, 6);
  addReedClump(mb, 16, -20, rand, 6);

  buildStoneBankForeground(mb, rand, false);

  // Dynamic turning wooden waterwheel paddles + gliding autumn birds!
  const dynamicDraw = (time) => {
    const dmb = new MeshBuilder();
    const wx = mx + 3.1;
    const wy = 1.45;
    const wz = mz + 0.6;
    const wood = hexRgb('#5c391e');
    const rim = hexRgb('#7a4e2b');
    for (let p = 0; p < 8; p++) {
      const a = time * 0.95 + (p / 8) * Math.PI * 2;
      const py = wy + Math.sin(a) * 1.85;
      const pz = wz + Math.cos(a) * 1.85;
      dmb.addBox(wx, py, pz, 0.85, 0.24, 0.68, p % 2 === 0 ? wood : rim);
    }
    for (let b = 0; b < 2; b++) {
      const ang = time * 0.25 + b * 3.1;
      addBird3D(dmb, Math.cos(ang) * 26, 12.5 + b * 2, -48 + Math.sin(ang) * 8, 0.9, time * 5.6 + b * 2, ang, [0.95, 0.92, 0.84]);
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 4. SUỐI ĐẦU NGUỒN (Mountain Stream + Animated 3D Waterfall)
// ===========================================================================
function buildMountainStream() {
  const mb = new MeshBuilder();
  const rand = mulberry32(404);
  const slate = hexRgb('#4c5c6b');
  const pine = hexRgb('#235442');
  const snow = hexRgb('#edf7ff');

  // Towering jagged snow-capped alpine peaks + rocky waterfall gorge
  mb.addTerrain({
    xMin: -95, xMax: 95, zMin: -98, zMax: -36, cols: 38, rows: 14,
    heightFn(x, z, fx, fz) {
      const back = 1 - fz;
      const spires =
        Math.abs(Math.sin(x * 0.095 + 0.4)) * 18 +
        Math.abs(Math.cos(x * 0.16 - 0.8)) * 9;
      const gorge = Math.exp(-Math.pow((x - 6) / 7.5, 2)) * 9;
      const h = back * (12 + spires) - gorge * (1 - back * 0.6);
      return fz > 0.85 ? Math.max(-1.6, h * (1 - fz) * 5) : h;
    },
    colorFn(x, y) {
      if (y > 16) return mixRgb(slate, snow, Math.min(1, (y - 16) / 6));
      if (y > 6) return mixRgb(pine, slate, (y - 6) / 10);
      return pine;
    },
  });

  // Dramatic rocky cliff framing the central-right waterfall
  const wx = 6, wz = -43;
  mb.addRockBlob(wx - 7.5, 5.2, wz, 5.4, 6.2, 4.2, slate, rand, 0.3);
  mb.addRockBlob(wx + 7.5, 5.6, wz, 5.8, 6.8, 4.4, shadeRgb(slate, 0.92), rand, 0.3);
  mb.addRockBlob(wx, 10.2, wz - 3.2, 8.2, 2.4, 3.8, shadeRgb(slate, 0.85), rand, 0.22);
  // Twin roaring waterfall sheets + scenic alpine wooden suspension bridge high over the gorge!
  mb.addBox(wx, 5.2, wz + 0.8, 5.2, 10.6, 0.6, hexRgb('#9ae4f5'), 0, 0.25);
  mb.addBox(wx - 4.4, 3.6, wz + 1.4, 2.2, 7.2, 0.5, hexRgb('#b0effa'), 0, 0.22); // Secondary side chute!
  // Alpine suspension bridge spanning across the upper waterfall canyon
  const plankCol = hexRgb('#7d5434');
  for (let i = 0; i < 9; i++) {
    const f = i / 8;
    const bx = wx - 8.2 + f * 16.4;
    const sag = -Math.sin(f * Math.PI) * 1.15;
    mb.addBox(bx, 11.4 + sag, wz + 1.8, 1.75, 0.22, 1.5, plankCol);
    if (i === 0 || i === 8) {
      mb.addCylinder(bx, 9.8, wz + 1.8, 0.24, 0.22, 3.4, 6, hexRgb('#4c321e'));
    }
  }

  // Alpine pines & protruding mossy stream boulders
  for (let i = 0; i < 38; i++) {
    const x = -56 + (i / 37) * 112 + (rand() - 0.5) * 2;
    if (Math.abs(x - wx) < 10) continue;
    mb.addPineTree(x, 0.3, -38 - rand() * 14, 1.3 + rand() * 1.15, pine, rand() > 0.5);
  }
  for (const [bx, bz, s] of [[-14, -22, 2.1], [18, -26, 2.5], [-20, -14, 1.8], [15, -15, 1.6]]) {
    mb.addRockBlob(bx, 0.25, bz, s * 1.3, s * 0.75, s, shadeRgb(slate, 1.1), rand, 0.28);
  }
  // Scenic far-left alpine cliff & pine ridge framing the 90-degree side camera!
  for (let i = 0; i < 12; i++) {
    const rz = -34 + i * 4.2;
    const rx = -54 - (i % 3) * 5.5;
    const h = 7.5 + (i % 4) * 3.6;
    mb.addRockBlob(rx, h * 0.35, rz, 6.2, h * 0.65, 5.4, i % 3 === 0 ? snow : slate, rand, 0.28);
    mb.addPineTree(rx + 6.5, 0.4, rz + 1.2, 1.35 + (i % 3) * 0.35, pine, i % 2 === 0);
  }

  buildStoneBankForeground(mb, rand, true);

  // Dynamic animated falling foam bands, misty plunge clouds & soaring mountain eagles!
  const dynRand = mulberry32(405);
  const dynamicDraw = (time) => {
    const dmb = new MeshBuilder();
    const foam = [0.92, 0.98, 1.0];
    for (let i = 0; i < 8; i++) {
      const f = ((time * 1.2 + i / 8) % 1);
      const fy = 10.2 - f * 10.0;
      const fx = i >= 6 ? wx - 4.4 : wx + ((i % 3) - 1) * 1.45;
      dmb.addBox(fx, fy, wz + (i >= 6 ? 1.8 : 1.25), 1.05, 1.75, 0.32, foam, 0, 0.45);
    }
    for (let m = -2; m <= 2; m++) {
      const pulse = 0.82 + 0.24 * Math.sin(time * 4.5 + m * 1.5);
      dmb.addRockBlob(wx + m * 1.65, 0.55 * pulse, wz + 2.2, 1.5 * pulse, 0.95 * pulse, 1.25 * pulse, foam, dynRand, 0.12, 0.4);
    }
    // 2 majestic alpine eagles circling high above the snowy peaks
    for (let e = 0; e < 2; e++) {
      const a = time * 0.28 + e * Math.PI;
      addBird3D(dmb, -8 + Math.cos(a) * 20, 17 + e * 2.5, -54 + Math.sin(a) * 10, 1.35, time * 3.8 + e * 2, a, [0.34, 0.26, 0.2]);
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 5. CẦU CẢNG VEN BIỂN (Coastal Pier + Lighthouse + Sailboats)
// ===========================================================================
function buildCoastalPier() {
  const mb = new MeshBuilder();
  const rand = mulberry32(505);
  const cliff = hexRgb('#696b68');
  const grass = hexRgb('#4b7a52');
  const white = hexRgb('#f0f4f8');
  const red = hexRgb('#d93b3b');

  // Sculpted coastal rocky headland peninsula on left
  mb.addTerrain({
    xMin: -72, xMax: -4, zMin: -74, zMax: -34, cols: 18, rows: 10,
    heightFn(x, z, fx, fz) {
      const pen = Math.max(0, 1 - fx * 1.15) * Math.sin(fz * Math.PI);
      return pen * 9.5 + Math.sin(x * 0.2) * 1.2 - 1.2;
    },
    colorFn(x, y) {
      return y > 4.5 ? grass : cliff;
    },
  });

  // Iconic 3D Striped Red-and-White Lighthouse on headland
  const lx = -22, lz = -46, ly = 5.2;
  mb.addCylinder(lx, ly, lz, 2.5, 2.2, 2.8, 10, white);
  mb.addCylinder(lx, ly + 2.8, lz, 2.2, 1.9, 2.8, 10, red);
  mb.addCylinder(lx, ly + 5.6, lz, 1.9, 1.6, 2.8, 10, white);
  mb.addCylinder(lx, ly + 8.4, lz, 1.6, 1.35, 2.4, 10, red);
  // Gallery balcony + glowing lantern room + conical dome
  mb.addCylinder(lx, ly + 10.8, lz, 2.0, 2.0, 0.45, 10, hexRgb('#2a3648'));
  mb.addCylinder(lx, ly + 11.25, lz, 1.25, 1.25, 1.75, 10, hexRgb('#fff1a8'), 0.95);
  mb.addCylinder(lx, ly + 13.0, lz, 1.55, 0.0, 1.8, 10, red, 0, false);
  // Keeper's cottage + colorful coastal fishing village houses glowing along the headland cliff!
  mb.addBox(lx - 4.8, ly + 1.4, lz - 1.0, 4.4, 2.6, 3.4, white, 0.15);
  mb.addGableRoof(lx - 4.8, ly + 2.7, lz - 1.0, 5.0, 1.8, 4.0, red, 0.15);
  mb.addBox(lx - 4.6, ly + 1.5, lz + 0.75, 1.2, 0.9, 0.18, hexRgb('#ffe694'), 0.15, 0.92);
  // Village cottages cascading down the harbor hill
  for (const [hx, hy, hz, wall, roof] of [
    [-33, 3.8, -48, '#f5d48e', '#2d5c8a'],
    [-39, 3.1, -50, '#e8eef5', '#c84b3b'],
    [-12, 2.6, -48, '#d9ebe8', '#b85334'],
  ]) {
    mb.addBox(hx, hy, hz, 4.0, 2.5, 3.2, hexRgb(wall), 0.1);
    mb.addGableRoof(hx, hy + 1.25, hz, 4.6, 1.7, 3.7, hexRgb(roof), 0.1);
    mb.addBox(hx, hy + 0.1, hz + 1.65, 1.1, 0.85, 0.18, hexRgb('#ffe082'), 0.1, 0.9);
  }
  // Distant natural stone sea-arch island on far-right bay horizon
  mb.addRockBlob(38, 2.4, -74, 5.5, 4.2, 4.5, cliff, rand, 0.3);
  mb.addRockBlob(46, 1.8, -72, 4.2, 3.4, 3.8, shadeRgb(cliff, 0.92), rand, 0.3);
  mb.addBox(42, 4.6, -73, 7.2, 1.6, 3.2, shadeRgb(cliff, 1.05));
  // Far-left rocky harbor headland & sea stacks framing the 90-degree side camera!
  for (let i = 0; i < 8; i++) {
    const cz = -34 + i * 5.4;
    const cx = -56 - (i % 3) * 5;
    mb.addRockBlob(cx, 2.2 + (i % 3) * 1.4, cz, 5.8, 3.6 + (i % 3) * 1.2, 4.8, i % 2 === 0 ? cliff : grass, rand, 0.3);
  }
  mb.addBox(-52, 4.6, -16, 4.0, 2.4, 3.2, hexRgb('#f5d48e'), 1.5);
  mb.addGableRoof(-52, 5.8, -16, 4.6, 1.6, 3.8, red, 1.5);
  mb.addBox(-50.2, 4.6, -16, 0.22, 0.9, 1.2, hexRgb('#ffe28a'), 0, 0.92);

  // Foreground weathered coastal pier + wooden crates + warm harbor pier lanterns!
  buildWoodenDockForeground(mb, '#6c625a', '#443c36', true);
  addPostLantern(mb, -5.3, 1.85, 2.5, 0.42, '#443c36', '#ffe492');
  addPostLantern(mb, 5.3, 1.85, 2.5, 0.42, '#443c36', '#ffe492');
  // Distant weathered pilings sticking out on right bay edge
  for (const [px, pz, h] of [[15, -14, 2.8], [18, -19, 2.4], [21, -24, 2.1]]) {
    mb.addCylinder(px, -1.5, pz, 0.42, 0.38, h + 1.5, 7, hexRgb('#4d443e'));
  }

  // Dynamic rotating lighthouse beam + gliding white sailboats + wheeling coastal seagulls + buoy!
  const dynamicDraw = (time, daylight) => {
    const dmb = new MeshBuilder();
    // 2 sailboats gliding gently on right horizon
    for (const b of [
      { x: 16 + Math.sin(time * 0.18) * 6, z: -52, s: 1.15 },
      { x: 34 - Math.cos(time * 0.14) * 5, z: -64, s: 0.95 },
    ]) {
      const bob = Math.sin(time * 1.8 + b.x) * 0.16;
      dmb.addBox(b.x, 0.25 + bob, b.z, 4.2 * b.s, 0.8 * b.s, 1.5 * b.s, hexRgb('#2b4162'), 0.12);
      dmb.addCylinder(b.x, 0.6 + bob, b.z, 0.1 * b.s, 0.08 * b.s, 6.2 * b.s, 5, hexRgb('#876c52'));
      // Main white triangular sail
      dmb.addTri(
        [b.x, 1.0 + bob, b.z],
        [b.x + 2.8 * b.s, 1.2 + bob, b.z + 0.3],
        [b.x, 6.6 * b.s + bob, b.z],
        [0.96, 0.98, 1.0],
        0.1
      );
      dmb.addTri(
        [b.x - 0.15, 1.1 + bob, b.z],
        [b.x, 5.4 * b.s + bob, b.z],
        [b.x - 2.2 * b.s, 1.3 + bob, b.z + 0.2],
        [0.92, 0.95, 0.99],
        0.1
      );
    }

    // 4 wheeling white seagulls gliding over the lighthouse bay!
    for (let g = 0; g < 4; g++) {
      const a = time * 0.36 + g * 1.55;
      const gx = -4 + Math.cos(a) * (20 + g * 4);
      const gz = -36 - g * 6 + Math.sin(a) * 10;
      const gy = 10.5 + g * 1.8 + Math.sin(time * 2.4 + g) * 0.6;
      addBird3D(dmb, gx, gy, gz, 0.88, time * 6.4 + g * 1.7, a + Math.PI * 0.5, [0.97, 0.99, 1.0]);
    }

    // Bobbing red harbor buoy on left mid-water
    const buoyY = Math.sin(time * 2.2) * 0.16;
    dmb.addCylinder(-12, -0.3 + buoyY, -18, 0.85, 0.35, 1.9, 8, red);
    dmb.addCylinder(-12, 0.7 + buoyY, -18, 0.62, 0.5, 0.45, 8, white);
    if (daylight < 0.6 && Math.sin(time * 3.5) > 0) {
      dmb.addBox(-12, 1.8 + buoyY, -18, 0.28, 0.28, 0.28, [1, 0.95, 0.6], 0, 1.0);
    }

    // Sweeping lighthouse light beam triangle (visible dusk/night)
    if (daylight < 0.7) {
      const ang = Math.sin(time * 0.7) * 0.55;
      const tipX = lx + Math.cos(ang) * 44;
      const tipZ = lz + Math.sin(ang) * 26;
      const topY = ly + 12.1;
      dmb.addTri([lx, topY, lz], [tipX, topY + 3.4, tipZ], [tipX, topY - 2.6, tipZ], [1.0, 0.94, 0.65], 0.92);
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 6. ĐẦM NGẬP MẶN (Mangrove Swamp)
// ===========================================================================
function buildMangroveSwamp() {
  const mb = new MeshBuilder();
  const rand = mulberry32(606);
  const canopy = hexRgb('#2a633b');
  const rootCol = hexRgb('#4f3a25');

  // Low dense swamp island rim
  mb.addTerrain({
    xMin: -85, xMax: 85, zMin: -86, zMax: -34, cols: 26, rows: 8,
    heightFn(x, z, fx, fz) {
      return fz > 0.78 ? -0.4 : 1.4 + Math.sin(x * 0.14) * 1.2 + (1 - fz) * 2.5;
    },
    colorFn() {
      return hexRgb('#2d4a30');
    },
  });

  // Arched mangrove clusters with radiating 3D stilt prop roots standing in brackish water!
  const addMangrove = (x, z, s) => {
    mb.addCylinder(x, 0.4, z, 0.34 * s, 0.22 * s, 2.8 * s, 5, rootCol);
    // 5 arched prop roots diving into water
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + rand() * 0.4;
      const rx = x + Math.cos(a) * 1.25 * s;
      const rz = z + Math.sin(a) * 1.25 * s;
      mb.addBox((x + rx) * 0.5, 0.85 * s, (z + rz) * 0.5, 0.22 * s, 2.3 * s, 0.22 * s, rootCol, a);
    }
    mb.addRockBlob(x, 3.6 * s, z, 2.6 * s, 1.8 * s, 2.4 * s, shadeRgb(canopy, 0.85 + rand() * 0.3), rand, 0.26);
  };

  for (let i = 0; i < 26; i++) {
    const x = -52 + (i / 25) * 104 + (rand() - 0.5) * 3;
    const z = -34 - rand() * 14;
    if (Math.abs(x + 17) < 6) continue; // Space for stilt hut
    addMangrove(x, z, 1.1 + rand() * 0.8);
  }
  // Framing side mangrove islets closer to shore
  addMangrove(-20, -18, 1.3);
  addMangrove(-24, -26, 1.5);
  addMangrove(21, -20, 1.4);
  addMangrove(25, -28, 1.6);

  // Rustic wooden stilt hut (Nhà sàn mái lá) + boardwalk jetty & warm porch lantern
  const hx = -17, hz = -36;
  for (const [ox, oz] of [[-2.4, -2], [2.4, -2], [-2.4, 2], [2.4, 2]]) {
    mb.addCylinder(hx + ox, -1.5, hz + oz, 0.2, 0.18, 3.4, 5, rootCol);
  }
  mb.addBox(hx, 2.1, hz, 6.2, 0.35, 5.2, hexRgb('#7a5735'));
  mb.addBox(hx, 3.4, hz - 0.2, 5.2, 2.4, 4.2, hexRgb('#87623a'));
  mb.addGableRoof(hx, 4.6, hz - 0.2, 6.8, 2.3, 5.4, hexRgb('#786c36'));
  mb.addBox(hx, 3.4, hz + 1.95, 1.5, 1.1, 0.2, hexRgb('#ffdc7d'), 0, 0.9);
  mb.addBox(hx + 4.4, 0.55, hz + 3.0, 4.2, 0.24, 1.8, hexRgb('#69482a'), -0.2); // Mini stilt boardwalk
  addPostLantern(mb, hx + 6.2, 0.4, hz + 3.5, 2.1, '#4f3a25', '#ffd870');

  // Blooming purple water-hyacinth & reed clusters framing the brackish channel
  addReedClump(mb, -15, -16, rand, 6);
  addReedClump(mb, 17, -18, rand, 6);
  for (const [wx, wz] of [[-12, -22], [11, -20], [16, -25]]) {
    mb.addCylinder(wx, 0.04, wz, 1.2, 1.2, 0.08, 7, hexRgb('#376e3a'));
    mb.addRockBlob(wx, 0.22, wz, 0.36, 0.24, 0.36, hexRgb('#b892f0'), rand, 0.15, 0.18);
  }

  buildWoodenDockForeground(mb, '#5e4933', '#3b2c1d');
  addPostLantern(mb, -5.3, 1.85, 2.5, 0.42, '#3b2c1d', '#ffd466');

  // Dynamic bobbing wooden sampan boat + gliding white swamp egrets!
  const dynamicDraw = (time) => {
    const dmb = new MeshBuilder();
    const bx = 13, bz = -28;
    const bob = Math.sin(time * 1.7) * 0.12;
    dmb.addBox(bx, 0.22 + bob, bz, 5.4, 0.56, 1.55, hexRgb('#694324'), -0.35);
    dmb.addBox(bx, 0.48 + bob, bz, 4.3, 0.2, 1.0, hexRgb('#472c16'), -0.35);
    dmb.addBox(bx - 1.8, 0.82 + bob, bz + 0.6, 0.3, 0.38, 0.3, hexRgb('#ffe082'), 0, 0.92); // Bow lantern!
    // 2 graceful white swamp egrets gliding low across the mangroves
    for (let e = 0; e < 2; e++) {
      const a = time * 0.24 + e * 2.8;
      addBird3D(dmb, Math.sin(a) * 24, 8.2 + e * 1.8, -32 - e * 10 + Math.cos(a) * 6, 1.0, time * 4.8 + e * 2, a, [0.98, 0.99, 1.0]);
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 7. ĐẠI DƯƠNG SÂU (Deep Ocean + Distant Trawler + Boat Stern)
// ===========================================================================
function buildDeepOcean() {
  const mb = new MeshBuilder();
  const rand = mulberry32(707);
  const basalt = hexRgb('#2a3c54');

  // Dramatic volcanic sea-arch island & distant basalt spires across the deep ocean horizon
  mb.addRockBlob(36, 2.8, -76, 9.2, 7.6, 6.8, basalt, rand, 0.34);
  mb.addRockBlob(46, 2.0, -72, 5.4, 5.2, 4.6, shadeRgb(basalt, 1.12), rand, 0.32);
  mb.addBox(41, 5.8, -74, 8.5, 1.8, 3.6, shadeRgb(basalt, 1.05)); // Natural volcanic sea arch!
  mb.addRockBlob(-42, 1.6, -86, 11.0, 5.4, 7.2, shadeRgb(basalt, 0.9), rand, 0.3);

  buildBoatSternForeground(mb);
  // Glowing warm cockpit navigation lamp on left boat rail
  addPostLantern(mb, -4.3, 1.85, 2.38, 0.35, '#9fb0c2', '#ffe082');

  // Dynamic deep-sea trawler + distant breaching humpback whale spout + soaring albatrosses!
  const dynRand = mulberry32(709);
  const dynamicDraw = (time) => {
    const dmb = new MeshBuilder();
    const sx = -20 + Math.sin(time * 0.15) * 6;
    const sz = -64;
    const bob = Math.sin(time * 1.4) * 0.28;
    dmb.addBox(sx, 0.6 + bob, sz, 9.2, 1.5, 2.8, hexRgb('#253b59'), 0.08);
    dmb.addBox(sx, 1.45 + bob, sz, 8.8, 0.35, 2.6, hexRgb('#c94b3c'), 0.08);
    dmb.addBox(sx - 1.2, 2.6 + bob, sz, 3.4, 2.2, 2.2, hexRgb('#dce6f0'), 0.08);
    dmb.addBox(sx - 1.2, 2.8 + bob, sz + 1.15, 2.2, 0.7, 0.15, hexRgb('#ffe68f'), 0.08, 0.95);
    dmb.addCylinder(sx + 2.2, 1.6 + bob, sz, 0.16, 0.12, 4.8, 5, hexRgb('#9eb2c7'));
    dmb.addBox(sx + 2.2, 6.5 + bob, sz, 0.42, 0.42, 0.42, [1.0, 0.42, 0.32], 0, 1.0); // Mast red beacon!

    // Periodic distant whale back arc & misty blowhole spout on right ocean horizon!
    const wCycle = (time * 0.12) % 1;
    if (wCycle < 0.42) {
      const arc = Math.sin((wCycle / 0.42) * Math.PI);
      const wx = 14 + wCycle * 10;
      const wz = -58;
      dmb.addRockBlob(wx, -0.4 + arc * 1.9, wz, 4.4, 1.5, 1.9, hexRgb('#1c2e45'), dynRand, 0.14);
      if (arc > 0.45) {
        const spH = (arc - 0.45) * 8.2;
        dmb.addCylinder(wx - 1.8, 1.0, wz, 0.22, 0.85, Math.max(0.5, spH), 6, [0.92, 0.98, 1.0], 0.35);
      }
    }

    // 3 wide-winged albatross seabirds gliding above the swells
    for (let a = 0; a < 3; a++) {
      const ph = time * 0.3 + a * 2.1;
      addBird3D(dmb, Math.cos(ph) * 28, 9.5 + a * 2.4, -44 - a * 9 + Math.sin(ph) * 8, 1.25, time * 4.1 + a * 2, ph + 1.5, [0.94, 0.97, 1.0]);
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 8. HỒ BĂNG PHƯƠNG BẮC (Frozen Lake + 3D Aurora + Icebergs)
// ===========================================================================
function buildFrozenLake() {
  const mb = new MeshBuilder();
  const rand = mulberry32(808);
  const iceBlue = hexRgb('#96c2de');
  const snow = hexRgb('#edf7ff');
  const pine = hexRgb('#1f524e');

  // Snow-blanketed arctic mountains wrapping around the glacial lake
  mb.addTerrain({
    xMin: -95, xMax: 95, zMin: -98, zMax: -36, cols: 36, rows: 14,
    heightFn(x, z, fx, fz) {
      const back = 1 - fz;
      const ridge =
        Math.abs(Math.sin(x * 0.085 - 0.6)) * 14 +
        Math.cos(x * 0.14) * 4.5 +
        Math.pow(Math.abs(fx - 0.5) * 2, 1.5) * 6;
      const h = back * (10 + ridge) - 0.8;
      return fz > 0.84 ? Math.max(-1.6, h * (1 - fz) * 5) : h;
    },
    colorFn(x, y) {
      return y > 5 ? mixRgb(iceBlue, snow, Math.min(1, (y - 5) / 8)) : iceBlue;
    },
  });

  // Snow-dusted arctic pines along shore
  for (let i = 0; i < 34; i++) {
    const x = -56 + (i / 33) * 112 + (rand() - 0.5) * 2;
    if (Math.abs(x - 20) < 6) continue;
    mb.addPineTree(x, 0.3, -40 - rand() * 12, 1.2 + rand() * 0.9, pine, true);
  }

  // Warm-lit Nordic timber lodges + stone chimney & cozy glowing shoreline camp beacon!
  const cx = 20, cz = -42;
  mb.addBox(cx, 1.6, cz, 6.2, 2.8, 4.4, hexRgb('#69452e'), -0.2);
  mb.addGableRoof(cx, 3.0, cz, 7.2, 2.2, 5.2, snow, -0.2);
  mb.addBox(cx + 2.0, 3.6, cz - 0.6, 0.8, 2.0, 0.8, hexRgb('#5c636e'), -0.2);
  mb.addBox(cx, 1.7, cz + 2.25, 1.8, 1.1, 0.2, hexRgb('#ffcf6b'), -0.2, 0.95);

  mb.addBox(-21, 1.4, -44, 4.8, 2.4, 3.8, hexRgb('#5c3c28'), 0.22);
  mb.addGableRoof(-21, 2.6, -44, 5.6, 1.9, 4.4, snow, 0.22);
  mb.addBox(-20.6, 1.5, -42.0, 1.4, 0.95, 0.2, hexRgb('#ffd470'), 0.22, 0.95);

  // Sculpted 3D glacial icebergs & glowing turquoise crystalline ice spires!
  const crystal = hexRgb('#7ee8fa');
  mb.addRockBlob(-24, 1.0, -28, 4.5, 2.4, 3.6, iceBlue, rand, 0.3);
  mb.addCylinder(-25.5, 1.5, -28.5, 1.05, 0.0, 4.2, 5, crystal, 0.28, false);
  mb.addRockBlob(26, 0.8, -24, 3.8, 1.9, 3.2, snow, rand, 0.28);
  mb.addCylinder(27.2, 1.2, -24.5, 0.9, 0.0, 3.6, 5, crystal, 0.28, false);
  // Far-left glacial bluffs & glowing ice spires framing the 90-degree side camera!
  for (let i = 0; i < 9; i++) {
    const iz = -32 + i * 5.0;
    const ix = -56 - (i % 3) * 5;
    mb.addRockBlob(ix, 2.4 + (i % 3) * 1.5, iz, 5.5, 3.5 + (i % 3) * 1.4, 4.6, i % 2 === 0 ? snow : iceBlue, rand, 0.28);
    if (i % 2 === 0) {
      mb.addCylinder(ix + 4.5, 1.2, iz + 0.5, 1.0, 0.0, 4.5 + (i % 3), 5, crystal, 0.32, false);
    }
  }

  buildIceShelfForeground(mb, rand);
  addPostLantern(mb, -5.2, 1.0, 2.4, 1.4, '#475569', '#ffd470');

  // Dynamic 3-ribbon shimmering 3D Aurora Borealis curtains + drifting ice floes + warm chimney smoke!
  const dynRand = mulberry32(809);
  const dynamicDraw = (time, daylight) => {
    const dmb = new MeshBuilder();

    // 3D drifting flat ice floes
    for (const fl of [
      { x: -11 + Math.sin(time * 0.22) * 2.2, z: -18, rx: 2.8, rz: 1.6 },
      { x: 12 - Math.cos(time * 0.19) * 2.4, z: -26, rx: 3.4, rz: 1.9 },
      { x: -3 + Math.sin(time * 0.16 + 1) * 1.8, z: -32, rx: 2.3, rz: 1.3 },
    ]) {
      const bob = Math.sin(time * 1.5 + fl.x) * 0.08;
      dmb.addCylinder(fl.x, -0.18 + bob, fl.z, fl.rx, fl.rx * 0.92, 0.32, 7, snow, 0.06);
    }

    // Gentle rising lodge chimney smoke
    for (let p = 0; p < 2; p++) {
      const u = (time * 0.26 + p * 0.5) % 1;
      dmb.addRockBlob(cx + 2.0 + u * 1.2, 5.2 + u * 4.5, cz - 0.6, 0.45 + u * 0.5, 0.4 + u * 0.4, 0.45 + u * 0.5, [0.9, 0.95, 1.0], dynRand, 0.12, 0.15);
    }

    // 3 Glowing 3D Aurora Borealis ribbons (emerald, electric cyan & arctic violet)!
    const auroraGlow = daylight < 0.6 ? 0.98 : 0.48;
    const bands = [
      [0.32, 0.98, 0.72],
      [0.34, 0.82, 1.0],
      [0.68, 0.48, 0.98],
    ];
    const segs = 18;
    for (let band = 0; band < 3; band++) {
      const col = bands[band];
      const baseZ = -74 - band * 11;
      const baseY = 18.5 + band * 4.4;
      const bandH = 6.8 - band * 1.1;
      for (let i = 0; i < segs; i++) {
        const f0 = i / segs;
        const f1 = (i + 1) / segs;
        const x0 = -74 + f0 * 148;
        const x1 = -74 + f1 * 148;
        const z0 = baseZ + Math.sin(f0 * 5.5 + time * 0.62 + band * 1.3) * 8.2;
        const z1 = baseZ + Math.sin(f1 * 5.5 + time * 0.62 + band * 1.3) * 8.2;
        const y0 = baseY + Math.cos(f0 * 4.2 + time * 0.48 + band * 1.1) * 2.8;
        const y1 = baseY + Math.cos(f1 * 4.2 + time * 0.48 + band * 1.1) * 2.8;
        dmb.addQuad([x0, y0, z0], [x1, y1, z1], [x1, y1 + bandH, z1], [x0, y0 + bandH, z0], col, auroraGlow);
      }
    }
    return dmb.toFloat32Array();
  };

  return { staticMesh: mb.toFloat32Array(), dynamicDraw };
}

// ===========================================================================
// 90° SIDE-VIEW VISTA — rich far-shore panorama seen from "Góc nghiêng 90°"
// (camera looks straight toward -X; panoramic shoreline, hills, villages, boats & wildlife)
// ===========================================================================
const VISTA_THEMES = {
  calm_lake:       { terrain: true, low: '#5e8a5a', mid: '#2f6d4a', high: '#56707a', snow: '#e2f1f7', amp: 30, snowLine: 23, tree: 'pine',  treeCol: '#1f593b', village: { wall: '#8c613d', roof: '#5c3828' }, smoke: true,  boat: '#9e4c36', seed: 1101 },
  stocked_pond:    { terrain: true, low: '#8fb35e', mid: '#5f9448', high: '#7c9d62', snow: '#b7d27a', amp: 17, snowLine: 99, tree: 'leafy', treeCol: '#4d9a4a', village: { wall: '#f1d9a6', roof: '#b0452f' }, smoke: true,  boat: '#d9b44a', seed: 1102, windmill: true },
  river_bend:      { terrain: true, low: '#7f8a4a', mid: '#5a7a40', high: '#c76e30', snow: '#d99e36', amp: 24, snowLine: 15, tree: 'leafy', treeCol: '#c76e30', village: { wall: '#d9c39a', roof: '#8a3b27' }, smoke: true,  boat: '#8a5a34', seed: 1103, torii: true },
  mountain_stream: { terrain: true, low: '#58795a', mid: '#3d5e48', high: '#69747c', snow: '#f1f8fc', amp: 46, snowLine: 25, tree: 'pine',  treeCol: '#1d4f39', village: { wall: '#7a5436', roof: '#e9eef2' }, smoke: true,  boat: '#2f6fb8', seed: 1104, pylons: true },
  coastal_pier:    { terrain: true, low: '#c9b98a', mid: '#6f8e58', high: '#7a7060', snow: '#d8d2c2', amp: 19, snowLine: 99, tree: 'leafy', treeCol: '#4e8c4a', village: { wall: '#f1e6cf', roof: '#2d5c8a' }, smoke: false, boat: '#2b4162', seed: 1105, lighthouse: true },
  mangrove_swamp:  { terrain: true, low: '#4a6a3c', mid: '#2f5e3a', high: '#274a33', snow: '#5d8c4a', amp: 11, snowLine: 99, tree: 'mangrove', treeCol: '#2f6b3d', village: { wall: '#7a5b3a', roof: '#a58a52' }, smoke: true,  boat: '#7a5a3a', seed: 1106, stilts: true },
  deep_ocean:      { terrain: false, boat: '#e8eef5', seed: 1107 },
  frozen_lake:     { terrain: true, low: '#dcebf2', mid: '#bcd8e8', high: '#93b4cc', snow: '#fbfdff', amp: 36, snowLine: 18, tree: 'pine', treeCol: '#2d6b66', village: { wall: '#6a4630', roof: '#f1f7fc' }, smoke: true,  boat: '#3a7da8', seed: 1108, igloos: true },
};

function vistaShoreX(z) {
  return -60 + Math.sin(z * 0.1) * 4.2 + Math.sin(z * 0.041 + 1.2) * 6.4;
}

function vistaHeight(th, x, z) {
  const dd = vistaShoreX(z) - x;
  if (dd < 0) return -3;
  const mod = 0.52 + 0.48 * Math.sin(z * 0.047 + 1.3) * Math.sin(x * 0.051 + 0.4);
  const ridge = Math.sin(z * 0.21 + x * 0.13) * 1.2 * Math.min(1, dd / 22);
  return 0.25 + th.amp * (1 - Math.exp(-dd / 24)) * Math.max(0.12, mod) + ridge;
}

function addVistaPalm(mb, x, y, z, s, rand) {
  const trunk = [0.5, 0.36, 0.22];
  mb.addCylinder(x, y, z, 0.22 * s, 0.14 * s, 3.4 * s, 5, trunk);
  const leaf = [0.18, 0.5, 0.26];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.3;
    mb.addBox(x + Math.cos(a) * 1.0 * s, y + 3.4 * s, z + Math.sin(a) * 1.0 * s, 2.2 * s, 0.14 * s, 0.5 * s, shadeRgb(leaf, 0.9 + rand() * 0.2), -a);
  }
}

function addVistaMangrove(mb, x, y, z, s, col, rand) {
  // Mangrove: arching stilt roots + dense crown
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    mb.addCylinder(x + Math.cos(a) * 1.1 * s, y - 0.2, z + Math.sin(a) * 1.1 * s, 0.1 * s, 0.07 * s, 1.9 * s, 4, [0.3, 0.22, 0.15]);
  }
  mb.addCylinder(x, y + 1.0 * s, z, 0.2 * s, 0.14 * s, 2.0 * s, 5, [0.32, 0.23, 0.16]);
  mb.addRockBlob(x, y + 3.2 * s, z, 2.0 * s, 1.5 * s, 1.9 * s, col, rand, 0.22);
}

function addVistaHouse(mb, x, y, z, wall, roof, rot = 0) {
  mb.addBox(x, y + 1.3, z, 4.4, 2.6, 3.4, hexRgb(wall), rot);
  mb.addGableRoof(x, y + 2.6, z, 5.2, 1.9, 4.2, hexRgb(roof), rot);
  mb.addBox(x + 2.25 * Math.cos(rot), y + 1.4, z - 2.25 * Math.sin(rot), 0.2, 0.95, 1.1, hexRgb('#ffe28a'), rot, 0.92);
  mb.addBox(x - 0.6, y + 4.1, z - 0.8, 0.7, 1.5, 0.7, hexRgb('#6c6862'), rot);
}

function buildSideVista(zoneId) {
  const th = VISTA_THEMES[zoneId];
  if (!th) return { mesh: new Float32Array(0), dynamicDraw: null };
  const mb = new MeshBuilder();
  const rand = mulberry32(th.seed);
  const cLow = th.terrain ? hexRgb(th.low) : null;
  const cMid = th.terrain ? hexRgb(th.mid) : null;
  const cHigh = th.terrain ? hexRgb(th.high) : null;
  const cSnow = th.terrain ? hexRgb(th.snow) : null;
  const hamlets = [];

  if (th.terrain) {
    mb.addTerrain({
      xMin: -175, xMax: -50, zMin: -110, zMax: 28, cols: 42, rows: 40,
      heightFn: (x, z) => vistaHeight(th, x, z),
      colorFn(x, y, z) {
        if (y > th.snowLine) return mixRgb(cHigh, cSnow, Math.min(1, (y - th.snowLine) / 6));
        if (y > th.amp * 0.42) return mixRgb(cMid, cHigh, Math.min(1, (y - th.amp * 0.42) / (th.amp * 0.3)));
        if (y < 1.4) return mixRgb(cLow, cMid, Math.max(0, y / 1.4) * 0.5);
        return shadeRgb(mixRgb(cLow, cMid, Math.min(1, y / 6)), 0.9 + 0.12 * Math.sin(x * 0.4 + z * 0.3));
      },
    });

    // Forests spreading from the shoreline up the hillsides
    const treeCount = th.tree === 'mangrove' ? 70 : 58;
    for (let i = 0; i < treeCount; i++) {
      const z = -92 + rand() * 116;
      const dd = 3 + Math.pow(rand(), 1.4) * 44;
      const x = vistaShoreX(z) - dd;
      const y = vistaHeight(th, x, z);
      if (y < 0.1 || y > th.snowLine + 2) continue;
      const sc = 1.3 + rand() * 1.5 + dd * 0.012;
      if (th.tree === 'pine') {
        mb.addPineTree(x, y, z, sc, shadeRgb(hexRgb(th.treeCol), 0.85 + rand() * 0.3), y > th.snowLine - 8 || zoneId === 'frozen_lake');
      } else if (th.tree === 'mangrove') {
        addVistaMangrove(mb, x, y, z, 1.1 + rand() * 0.7, shadeRgb(hexRgb(th.treeCol), 0.85 + rand() * 0.3), rand);
      } else {
        const col = zoneId === 'river_bend'
          ? [hexRgb('#c76e30'), hexRgb('#d99e36'), hexRgb('#b83e2b'), hexRgb('#4a8042')][i % 4]
          : shadeRgb(hexRgb(th.treeCol), 0.85 + rand() * 0.3);
        mb.addLeafyTree(x, y, z, sc * 0.8, col, rand, zoneId === 'stocked_pond' && i % 4 === 0);
      }
    }

    // Cozy lakeside village clusters with warm glowing windows + stone chimneys
    for (const hz of [-34, -6, 16]) {
      const hx = vistaShoreX(hz) - 9;
      const hy = vistaHeight(th, hx, hz);
      hamlets.push({ x: hx, y: hy, z: hz });
      addVistaHouse(mb, hx, hy, hz, th.village.wall, th.village.roof, 0.1 + rand() * 0.3);
      addVistaHouse(mb, hx - 7.5, vistaHeight(th, hx - 7.5, hz + 5.5), hz + 5.5, th.village.wall, th.village.roof, -0.2);
      addPostLantern(mb, hx + 4.2, hy, hz + 3.4, 2.1);
    }

    if (th.windmill) {
      const wx = vistaShoreX(-20) - 22, wz = -20, wy = vistaHeight(th, wx, wz);
      mb.addCylinder(wx, wy, wz, 2.0, 1.2, 7.5, 8, hexRgb('#f1e6cf'));
      mb.addPyramidRoof(wx, wy + 7.5, wz, 3.2, 2.0, 3.2, hexRgb('#8a3b27'));
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2 + 0.4;
        mb.addBox(wx + 2.2, wy + 6.3 + Math.sin(a) * 2.6, wz + Math.cos(a) * 2.6, 0.2, 0.5, 5.2, hexRgb('#e9e2d2'), a);
      }
    }
    if (th.torii) {
      const tx = vistaShoreX(-48) + 2, tz = -48;
      for (const dz of [-2.4, 2.4]) mb.addCylinder(tx, -0.4, tz + dz, 0.38, 0.34, 7.2, 6, hexRgb('#c13a2b'));
      mb.addBox(tx, 6.9, tz, 0.7, 0.7, 7.8, hexRgb('#c13a2b'));
      mb.addBox(tx, 5.5, tz, 0.5, 0.45, 6.2, hexRgb('#2a1a16'));
    }
    if (th.lighthouse) {
      const lx = vistaShoreX(-40) - 6, lz = -40, ly = vistaHeight(th, lx, lz);
      const red = hexRgb('#c2402e'), white = hexRgb('#f4f6f8');
      mb.addCylinder(lx, ly, lz, 2.1, 1.7, 5, 10, white);
      mb.addCylinder(lx, ly + 5, lz, 1.7, 1.45, 4, 10, red);
      mb.addCylinder(lx, ly + 9, lz, 1.45, 1.3, 3.4, 10, white);
      mb.addCylinder(lx, ly + 12.4, lz, 1.05, 1.05, 1.6, 10, hexRgb('#fff1a8'), 0.95);
      mb.addCylinder(lx, ly + 14, lz, 1.3, 0.0, 1.5, 10, red, 0, false);
    }
    if (th.pylons) {
      for (let i = 0; i < 4; i++) {
        const pz = -30 - i * 12;
        const px = vistaShoreX(pz) - 8 - i * 9;
        const py = vistaHeight(th, px, pz);
        mb.addCylinder(px, py, pz, 0.35, 0.3, 7.5, 5, hexRgb('#4a4e56'));
        mb.addBox(px, py + 7.4, pz, 0.5, 0.4, 2.4, hexRgb('#4a4e56'));
        mb.addBox(px, py + 6.2, pz + 3.4, 1.7, 1.1, 1.2, hexRgb('#e4572e'), 0, 0.2);
      }
    }
    if (th.stilts) {
      for (const [sx, sz] of [[-52, -14], [-55, 6], [-50, -30]]) {
        const hx = sx, hz = sz;
        for (const [dx, dz] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) mb.addCylinder(hx + dx, -1.4, hz + dz, 0.16, 0.14, 4.2, 5, hexRgb('#4a3626'));
        mb.addBox(hx, 3.0, hz, 4.4, 0.3, 3.6, hexRgb('#6e4f33'));
        mb.addBox(hx, 4.3, hz, 3.4, 2.4, 2.8, hexRgb(th.village.wall));
        mb.addPyramidRoof(hx, 5.5, hz, 4.4, 1.8, 3.8, hexRgb(th.village.roof));
        mb.addBox(hx + 1.75, 4.4, hz, 0.15, 0.9, 1.0, hexRgb('#ffd470'), 0, 0.92);
      }
    }
    if (th.igloos) {
      for (const [ix, iz] of [[-50, -22], [-54, -8], [-48, 8]]) {
        mb.addRockBlob(ix, 0.4, iz, 3.2, 2.5, 3.2, hexRgb('#eef7fc'), rand, 0.06);
        mb.addBox(ix + 3.0, 0.9, iz, 0.2, 1.1, 1.4, hexRgb('#ffcf6b'), 0, 0.9);
      }
      for (let i = 0; i < 7; i++) {
        const cz = -70 + i * 14, cx = vistaShoreX(cz) - 6;
        mb.addCylinder(cx, 0.4, cz, 0.9, 0.0, 5.0 + (i % 3), 5, hexRgb('#7ee8fa'), 0.32, false);
      }
    }
  } else {
    // Open-ocean: scattered volcanic islands, palms, a far lighthouse & sea stacks
    for (const [ix, iz, r] of [[-62, -16, 8], [-84, -44, 11], [-70, 14, 6.5], [-110, -74, 14], [-96, 2, 9]]) {
      mb.addRockBlob(ix, r * 0.2, iz, r * 1.5, r * 0.8, r * 1.2, hexRgb('#53535a'), rand, 0.3);
      mb.addRockBlob(ix + r * 0.2, r * 0.55, iz - r * 0.1, r * 0.95, r * 0.7, r * 0.8, hexRgb('#6d5f55'), rand, 0.3);
      mb.addRockBlob(ix - r * 0.1, r * 0.95, iz, r * 0.62, r * 0.44, r * 0.58, hexRgb('#3f7a4a'), rand, 0.22);
      for (let p = 0; p < 3; p++) addVistaPalm(mb, ix + (rand() - 0.5) * r, r * 1.1, iz + (rand() - 0.5) * r * 0.9, 0.8 + rand() * 0.5, rand);
    }
    const red = hexRgb('#c2402e'), white = hexRgb('#f4f6f8');
    const lx = -84, lz = -44, ly = 11.5;
    mb.addCylinder(lx, ly, lz, 1.8, 1.4, 4.5, 10, white);
    mb.addCylinder(lx, ly + 4.5, lz, 1.4, 1.2, 3.8, 10, red);
    mb.addCylinder(lx, ly + 8.3, lz, 1.2, 1.1, 1.6, 10, hexRgb('#fff1a8'), 0.95);
    mb.addCylinder(lx, ly + 9.9, lz, 1.4, 0.0, 1.4, 10, red, 0, false);
    for (const [sx, sz, h] of [[-48, -30, 6.5], [-52, 2, 5], [-44, -62, 8]]) {
      mb.addRockBlob(sx, h * 0.4, sz, 1.6, h * 0.5, 1.5, hexRgb('#4c4c52'), rand, 0.3);
    }
  }

  const dynamicDraw = (time, daylight) => {
    const dmb = new MeshBuilder();
    const dr = mulberry32(th.seed + 7);
    // Gentle chimney smoke over each hamlet
    if (th.smoke) {
      for (const h of hamlets) {
        for (let p = 0; p < 2; p++) {
          const u = (time * 0.22 + p * 0.5 + h.z * 0.01) % 1;
          dmb.addRockBlob(h.x - 0.6 + u * 2.4, h.y + 5.2 + u * 5.2, h.z - 0.8, 0.5 + u * 0.7, 0.42 + u * 0.5, 0.5 + u * 0.7, [0.88, 0.91, 0.95], dr, 0.12, 0.12);
        }
      }
    }
    // Slow fishing boat / sailboat cruising along the far shore with a glowing lantern at dusk & night!
    const bz = -26 + Math.sin(time * 0.07 + th.seed) * 30;
    const bx = -36 - Math.cos(time * 0.05 + th.seed) * 5;
    const bob = Math.sin(time * 1.7) * 0.14;
    const heading = Math.cos(time * 0.07 + th.seed) >= 0 ? 0 : Math.PI;
    dmb.addBox(bx, 0.26 + bob, bz, 1.5, 0.7, 4.6, hexRgb(th.boat || '#9e4c36'), 0);
    dmb.addBox(bx, 0.62 + bob, bz - 0.3, 1.0, 0.18, 3.2, [0.35, 0.24, 0.14], 0);
    dmb.addCylinder(bx, 0.7 + bob, bz + 0.4, 0.07, 0.06, 3.6, 5, [0.42, 0.3, 0.2]);
    dmb.addTri([bx, 1.1 + bob, bz + 0.4], [bx, 3.8 + bob, bz + 0.4], [bx + 0.15, 1.2 + bob, bz + 2.6 * (heading === 0 ? 1 : -1)], [0.96, 0.97, 0.99], 0.08);
    if (daylight < 0.62) dmb.addBox(bx, 1.5 + bob, bz - 1.5, 0.3, 0.3, 0.3, [1.0, 0.9, 0.55], 0, 1.0);
    // Flocks of birds gliding along the shoreline
    for (let b = 0; b < 4; b++) {
      const ph = time * 0.18 + b * 1.6;
      const gz = -30 + ((ph * 14) % 90) - 20;
      const gx = -38 - b * 5 + Math.sin(ph * 3) * 3;
      const gy = 9 + b * 1.6 + Math.sin(time * 2 + b) * 0.7;
      addBird3D(dmb, gx, gy, gz, 0.9, time * 6 + b * 1.7, Math.PI * 0.5, [0.96, 0.98, 1.0]);
    }
    return dmb.toFloat32Array();
  };

  return { mesh: mb.toFloat32Array(), dynamicDraw };
}

function concatF32(a, b) {
  if (!a || a.length === 0) return b;
  if (!b || b.length === 0) return a;
  const out = new Float32Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

const BUILDERS = {
  calm_lake: buildCalmLake,
  stocked_pond: buildStockedPond,
  river_bend: buildRiverBend,
  mountain_stream: buildMountainStream,
  coastal_pier: buildCoastalPier,
  mangrove_swamp: buildMangroveSwamp,
  deep_ocean: buildDeepOcean,
  frozen_lake: buildFrozenLake,
};

const SCENE_CACHE = new Map();

/** Exact 3D floor height of the foreground dock/bank/boat/ice at (x = 0, z = 5..7) for each zone. */
export function getZoneDeckY(zoneId) {
  if (zoneId === 'deep_ocean') return 0.79;
  if (zoneId === 'frozen_lake') return 1.08;
  if (zoneId === 'river_bend' || zoneId === 'mountain_stream') return 0.92;
  return 0.94;
}

/**
 * Handcrafted TRUE 3D Bell-Arch Lakeside Camping Tent resting on the 3D pier/shore.
 * Rendered in Góc 90° (including real-time water reflection!) so rotating 360° horizontally,
 * tilting pitch to bird's-eye, or zooming in/out keeps the tent 100% solid & perspective-accurate!
 */
function buildCampingTent3D(zoneId) {
  const mb = new MeshBuilder();
  const y0 = getZoneDeckY(zoneId);
  const cz = 6.1; // Centered slightly behind seated angler (z=4.9) so front awning overhangs cleanly!
  const halfW = 1.92;
  const halfD = 1.35; // z = 4.75 (open lakeside front) .. 7.45 (open arched rear)
  const zFront = cz - halfD;
  const zBack = cz + halfD;
  const eaveH = 1.88;
  const peakH = 2.86;
  const yEave = y0 + eaveH;
  const yPeak = y0 + peakH;

  // Zone-specific fabric & camp gear palette matching anglerRenderer._tentPalette()
  let pal;
  if (zoneId === 'frozen_lake') {
    pal = {
      canvasTop: hexRgb('#f5ead6'),
      canvasMid: hexRgb('#dfd0b4'),
      innerTop: hexRgb('#5a3d30'),
      accent: hexRgb('#b84a39'),
      curtain: hexRgb('#c85a43'),
      trim: hexRgb('#f4d38c'),
      woodLight: hexRgb('#cfa06b'),
      woodDark: hexRgb('#7e522b'),
      brass: hexRgb('#f3c969'),
      mat: hexRgb('#3b4a59'),
      rugA: hexRgb('#b84a39'),
      rugB: hexRgb('#e8d8b8'),
      chair: hexRgb('#8c3b2f'),
    };
  } else if (zoneId === 'deep_ocean') {
    pal = {
      canvasTop: hexRgb('#eef3f5'),
      canvasMid: hexRgb('#cfdce2'),
      innerTop: hexRgb('#2a4557'),
      accent: hexRgb('#2c6e8a'),
      curtain: hexRgb('#367b96'),
      trim: hexRgb('#f3cf7a'),
      woodLight: hexRgb('#c89b66'),
      woodDark: hexRgb('#754e29'),
      brass: hexRgb('#f4cd6d'),
      mat: hexRgb('#2b3b49'),
      rugA: hexRgb('#2c6e8a'),
      rugB: hexRgb('#dbe7ec'),
      chair: hexRgb('#2a5870'),
    };
  } else {
    pal = {
      canvasTop: hexRgb('#f6eedc'),
      canvasMid: hexRgb('#e2d4b5'),
      innerTop: hexRgb('#445240'),
      accent: hexRgb('#4a7352'),
      curtain: hexRgb('#56805d'),
      trim: hexRgb('#d6a45c'),
      woodLight: hexRgb('#d1a168'),
      woodDark: hexRgb('#7a5028'),
      brass: hexRgb('#f5cf6e'),
      mat: hexRgb('#39474e'),
      rugA: hexRgb('#c96f4b'),
      rugB: hexRgb('#ebdec2'),
      chair: hexRgb('#4d6f52'),
    };
  }

  // 1) Waterproof groundsheet mat + cozy striped woven camp rug flush on dock surface
  mb.addBox(0, y0 + 0.025, cz - 0.15, halfW * 2.18, 0.05, halfD * 2.38, pal.mat);
  mb.addBox(0, y0 + 0.055, cz - 0.18, halfW * 1.62, 0.03, halfD * 1.85, pal.rugB);
  mb.addBox(0, y0 + 0.072, cz - 0.72, halfW * 1.54, 0.015, 0.22, pal.rugA);
  mb.addBox(0, y0 + 0.072, cz + 0.36, halfW * 1.54, 0.015, 0.22, pal.rugA);

  // 2) 4 Warm wooden corner doorway poles + top horizontal ridge beam + brass ferrules & finials
  const poleCoords = [
    [-halfW, zFront],
    [halfW, zFront],
    [-halfW, zBack],
    [halfW, zBack],
  ];
  for (const [px, pz] of poleCoords) {
    mb.addCylinder(px, y0, pz, 0.072, 0.062, eaveH + 0.05, 6, pal.woodLight);
    mb.addCylinder(px, y0 + eaveH * 0.5, pz, 0.082, 0.082, 0.11, 6, pal.brass, 0.15);
    mb.addCylinder(px, yEave + 0.04, pz, 0.088, 0.02, 0.16, 6, pal.brass, 0.18);
  }
  // Central ridge pole + vertical gable posts at front & rear arch peaks
  mb.addBox(0, yPeak - 0.05, cz, 0.11, 0.11, halfD * 2.18, pal.woodDark);
  mb.addCylinder(0, yPeak + 0.02, zFront - 0.14, 0.095, 0.02, 0.22, 6, pal.brass, 0.22);
  mb.addCylinder(0, yPeak + 0.02, zBack + 0.14, 0.095, 0.02, 0.22, 6, pal.brass, 0.22);

  // 3) Sculpted Double-Sided Curved Bell-Arch Canvas Roof Canopy (6 smooth arch segments!)
  //    Outer sunlit cream + vibrant color-block lower eaves + golden trim piping; inner shaded vault ceiling!
  const roofOverX = halfW + 0.26;
  const zRoofF = zFront - 0.22;
  const zRoofB = zBack + 0.22;
  const segs = 8;
  const archPt = (u, z) => {
    // u in [-1, 1]: smooth graceful bell-arch curve from left eave -> ridge peak -> right eave
    const x = u * roofOverX;
    const h = peakH - (peakH - eaveH) * Math.pow(Math.abs(u), 1.55);
    return [x, y0 + h, z];
  };
  for (let i = 0; i < segs; i++) {
    const u0 = -1 + (i / segs) * 2;
    const u1 = -1 + ((i + 1) / segs) * 2;
    const uMid = Math.abs((u0 + u1) * 0.5);
    const outerCol =
      uMid > 0.72
        ? shadeRgb(pal.accent, 1.02)
        : uMid > 0.35
        ? shadeRgb(pal.canvasMid, 1.0)
        : shadeRgb(pal.canvasTop, 1.04);
    const innerCol = shadeRgb(pal.innerTop, 0.88 + (1 - uMid) * 0.2);

    const f0 = archPt(u0, zRoofF);
    const f1 = archPt(u1, zRoofF);
    const b0 = archPt(u0, zRoofB);
    const b1 = archPt(u1, zRoofB);

    // Outer top surface (outward normal pointing up & out)
    mb.addQuad(f0, b0, b1, f1, outerCol);
    // Inner ceiling underside (slightly offset down to prevent z-fighting & give warm shaded interior!)
    const f0i = [f0[0], f0[1] - 0.04, f0[2]];
    const f1i = [f1[0], f1[1] - 0.04, f1[2]];
    const b0i = [b0[0], b0[1] - 0.04, b0[2]];
    const b1i = [b1[0], b1[1] - 0.04, b1[2]];
    mb.addQuad(f0i, f1i, b1i, b0i, innerCol);

    // Front & rear upper gable arch trim valence (leaves doorway below yEave wide open!)
    const fg0 = [f0[0] * 0.96, yEave + 0.02, zFront];
    const fg1 = [f1[0] * 0.96, yEave + 0.02, zFront];
    const bg0 = [b0[0] * 0.96, yEave + 0.02, zBack];
    const bg1 = [b1[0] * 0.96, yEave + 0.02, zBack];
    if (f0[1] > yEave + 0.05 || f1[1] > yEave + 0.05) {
      mb.addQuad(fg0, fg1, f1, f0, shadeRgb(pal.accent, 0.92));
      mb.addQuad(fg0, f0, f1, fg1, innerCol);
      mb.addQuad(bg0, b0, b1, bg1, shadeRgb(pal.accent, 0.88));
      mb.addQuad(bg0, bg1, b1, b0, innerCol);
    }
  }

  // Gold-piped horizontal roof eave trim rails along left & right roof edges
  mb.addBox(-roofOverX, yEave - 0.02, cz, 0.09, 0.11, zRoofB - zRoofF, pal.trim, 0, 0.08);
  mb.addBox(roofOverX, yEave - 0.02, cz, 0.09, 0.11, zRoofB - zRoofF, pal.trim, 0, 0.08);

  // 4) Rear-half side windbreak canvas panels + warm glowing arched side windows + rolled doorway curtains!
  //    Front half (z = 4.75..6.2) & central rear archway remain OPEN so the angler is 100% visible from EVERY 360° angle!
  const wingDepth = 1.18;
  const wingCz = zBack - wingDepth * 0.5;
  for (const side of [-1, 1]) {
    const wx = side * (halfW - 0.03);
    // Side canvas wall panel on rear half
    mb.addBox(wx, y0 + eaveH * 0.5, wingCz, 0.08, eaveH, wingDepth, shadeRgb(pal.canvasMid, side < 0 ? 1.0 : 0.93));
    // Warm translucent arched side window inset (subtle cozy lantern glow at dusk/night)
    mb.addBox(wx + side * 0.03, y0 + 1.06, wingCz, 0.05, 0.62, 0.48, hexRgb('#f7d894'), 0, 0.34);
    mb.addBox(wx + side * 0.035, y0 + 1.06, wingCz, 0.055, 0.05, 0.52, pal.trim);
    mb.addBox(wx + side * 0.035, y0 + 1.06, wingCz, 0.055, 0.66, 0.05, pal.trim);

    // Rolled-up tie-back canvas curtains hugging front & rear corner poles
    for (const pz of [zFront + 0.06, zBack - 0.06]) {
      const cx = side * (halfW - 0.16);
      mb.addCylinder(cx, y0 + 0.06, pz, 0.14, 0.11, eaveH - 0.12, 6, pal.curtain);
      mb.addCylinder(cx, y0 + eaveH * 0.46, pz, 0.155, 0.155, 0.1, 6, pal.trim, 0.1);
    }

    // Rear lower corner skirt flanking the wide open rear viewing archway
    mb.addBox(side * (halfW - 0.44), y0 + eaveH * 0.5, zBack, 0.78, eaveH, 0.08, shadeRgb(pal.canvasMid, 0.9));
  }
  // Low cozy rear wainscot threshold along bottom of rear arch (keeps upper back open so behind-pier view sees angler clearly!)
  mb.addBox(0, y0 + 0.24, zBack, halfW * 1.45, 0.42, 0.08, shadeRgb(pal.accent, 0.88));

  // 5) Hanging Warm Glowing Brass Camp Lantern right beneath front awning peak!
  const lanZ = zFront + 0.14;
  const lanY = yPeak - 0.64;
  mb.addCylinder(0, lanY + 0.22, lanZ, 0.022, 0.022, 0.4, 5, pal.brass, 0.15);
  mb.addCylinder(0, lanY + 0.16, lanZ, 0.19, 0.04, 0.11, 7, pal.brass, 0.22);
  mb.addCylinder(0, lanY - 0.06, lanZ, 0.12, 0.13, 0.23, 7, hexRgb('#fff1a8'), 0.94);
  mb.addCylinder(0, lanY - 0.12, lanZ, 0.15, 0.13, 0.07, 7, pal.brass, 0.2);

  // 6) Cozy 3D Folding Camp Stool, Blue Fish Bucket & Cooler Box neatly arranged inside the tent!
  const stZ = 5.18;
  mb.addBox(0, y0 + 0.54, stZ, 0.72, 0.09, 0.62, pal.chair);
  mb.addBox(0, y0 + 0.94, stZ + 0.28, 0.7, 0.68, 0.09, shadeRgb(pal.chair, 0.92));
  mb.addBox(-0.34, y0 + 0.74, stZ, 0.07, 0.07, 0.58, pal.woodLight);
  mb.addBox(0.34, y0 + 0.74, stZ, 0.07, 0.07, 0.58, pal.woodLight);
  for (const sx of [-0.31, 0.31]) {
    mb.addCylinder(sx, y0 + 0.04, stZ - 0.24, 0.036, 0.036, 0.52, 5, pal.woodDark);
    mb.addCylinder(sx, y0 + 0.04, stZ + 0.24, 0.036, 0.036, 0.96, 5, pal.woodDark);
  }
  // Blue fish bucket on right side of tent doorway
  mb.addCylinder(1.24, y0 + 0.04, zFront + 0.48, 0.24, 0.3, 0.56, 8, hexRgb('#3d6fa8'));
  mb.addCylinder(1.24, y0 + 0.58, zFront + 0.48, 0.31, 0.31, 0.05, 8, hexRgb('#7db0e6'));
  // Camp cooler box on left-rear corner
  mb.addBox(-1.18, y0 + 0.3, zBack - 0.62, 0.74, 0.48, 0.48, hexRgb('#2f6fb8'));
  mb.addBox(-1.18, y0 + 0.58, zBack - 0.62, 0.78, 0.12, 0.52, hexRgb('#eef4f9'));

  // 7) 4 Corner Staked Guy-Ropes & Brass Ground Pegs anchoring tent to the pier!
  const ropeCol = hexRgb('#e8dec4');
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const eX = sx * roofOverX;
    const eZ = sz < 0 ? zRoofF : zRoofB;
    const gX = sx * (roofOverX + 0.65);
    const gZ = eZ + sz * 0.45;
    mb.addCylinder(gX, y0, gZ, 0.045, 0.025, 0.22, 5, pal.brass, 0.12);
    // Thin tensioned rope strip from roof eave to ground peg
    const pA = [eX, yEave - 0.04, eZ];
    const pB = [eX, yEave - 0.09, eZ];
    const pC = [gX, y0 + 0.16, gZ];
    const pD = [gX, y0 + 0.11, gZ];
    mb.addQuad(pA, pB, pD, pC, ropeCol);
    mb.addQuad(pA, pC, pD, pB, ropeCol);
  }

  return mb.toFloat32Array();
}

export function getZoneScene3D(zoneId) {
  if (!SCENE_CACHE.has(zoneId)) {
    const fn = BUILDERS[zoneId] || buildCalmLake;
    const base = fn();
    const vista = buildSideVista(zoneId);
    const tentMesh = buildCampingTent3D(zoneId);
    const baseDyn = base.dynamicDraw;
    const vistaDyn = vista.dynamicDraw;
    SCENE_CACHE.set(zoneId, {
      staticMesh: concatF32(base.staticMesh, vista.mesh),
      tentMesh,
      deckY: getZoneDeckY(zoneId),
      dynamicDraw: (time, daylight) => {
        const a = baseDyn ? baseDyn(time, daylight) : new Float32Array(0);
        const b = vistaDyn ? vistaDyn(time, daylight) : new Float32Array(0);
        return concatF32(a, b);
      },
    });
  }
  return SCENE_CACHE.get(zoneId);
}
