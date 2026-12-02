/**
 * Full-Screen Standalone 3D WebGL 1.0 Farm World Builder ("Nông Trại 3D VAC"):
 * - Static 3D Valley Scene (cached per building/season/automation signature):
 *   Farmhouse, Chicken Coop (Lv1-3), Duck Pond + Bridge, Pigsty (Lv1-3), Red Country Barn + Silo (Lv1-3),
 *   12 Raised Garden Beds, Flower Apiary & Processing Shed, Rolling Hills, Orchard Trees, Windmill Tower.
 * - Dynamic 3D Actors Builder (60 FPS lightweight):
 *   Player 3D Farmer (with Wardrobe), all 7 sculpted 3D Animal Species (Chicken, Duck, Pig, Cow, Sheep, Goat,
 *   Beehive + buzzing Bees) with Baby/Adult/Trophy scaling & Rare Mutant glow, 12 growing 3D Crops,
 *   rotating 3D Windmill Sails, patrolling 3D Herd Dog & golden selection ring!
 */

import { FARM_ANIMAL_BY_ID, FARM_CROP_BY_ID, FARM_PLOT_COORDS } from '../../config/farmData.js?v=21';
import { getUnlockedPlotCount } from '../../core/farmSystems.js?v=21';
import { MeshBuilder, hexRgb, mixRgb, mulberry32, shadeRgb } from './math3d.js?v=21';
import { appendAngler3D } from './models3d.js?v=21';

function rotPt(cx, cy, cz, lx, ly, lz, rotY) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];
}

function getSeasonPalette(season = 'spring') {
  if (season === 'winter') {
    return {
      grassMain: hexRgb('#d8e6f2'),
      grassAlt: hexRgb('#c5d8e8'),
      hillCol: hexRgb('#b8cde0'),
      treeLeaf: hexRgb('#4e7a6d'),
      treeLeaf2: hexRgb('#dceaf5'),
      dirt: hexRgb('#9a8976'),
      water: hexRgb('#3a88b5'),
    };
  }
  if (season === 'autumn') {
    return {
      grassMain: hexRgb('#8aa44b'),
      grassAlt: hexRgb('#9cb04e'),
      hillCol: hexRgb('#768c3e'),
      treeLeaf: hexRgb('#d97724'),
      treeLeaf2: hexRgb('#e6a230'),
      dirt: hexRgb('#a87e52'),
      water: hexRgb('#2b8fa8'),
    };
  }
  if (season === 'summer') {
    return {
      grassMain: hexRgb('#5aa448'),
      grassAlt: hexRgb('#4d943d'),
      hillCol: hexRgb('#3f8236'),
      treeLeaf: hexRgb('#2e7d32'),
      treeLeaf2: hexRgb('#43a047'),
      dirt: hexRgb('#b89262'),
      water: hexRgb('#1e9ec9'),
    };
  }
  // Spring default (lush fresh meadow + cherry/apple blossoms!)
  return {
    grassMain: hexRgb('#68b552'),
    grassAlt: hexRgb('#5ca647'),
    hillCol: hexRgb('#4c9441'),
    treeLeaf: hexRgb('#3d8c40'),
    treeLeaf2: hexRgb('#f9a8d4'),
    dirt: hexRgb('#b58e62'),
    water: hexRgb('#28a5c8'),
  };
}

function addFenceLine(mb, x0, z0, x1, z1, posts, woodCol, railCol) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const rotY = Math.atan2(dx, dz);
  for (let i = 0; i <= posts; i++) {
    const f = i / Math.max(1, posts);
    const px = x0 + dx * f;
    const pz = z0 + dz * f;
    mb.addBox(px, 0.45, pz, 0.16, 0.9, 0.16, woodCol);
  }
  const mx = (x0 + x1) * 0.5;
  const mz = (z0 + z1) * 0.5;
  mb.addBox(mx, 0.72, mz, 0.1, 0.11, len, railCol, rotY);
  mb.addBox(mx, 0.36, mz, 0.1, 0.11, len, railCol, rotY);
}

function addFenceRect(mb, minX, maxX, minZ, maxZ, gateSide, woodCol, railCol) {
  const gap = 2.0;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;

  // North (-Z)
  if (gateSide === 'north') {
    addFenceLine(mb, minX, minZ, midX - gap * 0.5, minZ, 2, woodCol, railCol);
    addFenceLine(mb, midX + gap * 0.5, minZ, maxX, minZ, 2, woodCol, railCol);
  } else {
    addFenceLine(mb, minX, minZ, maxX, minZ, 4, woodCol, railCol);
  }
  // South (+Z)
  if (gateSide === 'south') {
    addFenceLine(mb, minX, maxZ, midX - gap * 0.5, maxZ, 2, woodCol, railCol);
    addFenceLine(mb, midX + gap * 0.5, maxZ, maxX, maxZ, 2, woodCol, railCol);
  } else {
    addFenceLine(mb, minX, maxZ, maxX, maxZ, 4, woodCol, railCol);
  }
  // West (-X)
  if (gateSide === 'west') {
    addFenceLine(mb, minX, minZ, minX, midZ - gap * 0.5, 2, woodCol, railCol);
    addFenceLine(mb, minX, midZ + gap * 0.5, minX, maxZ, 2, woodCol, railCol);
  } else {
    addFenceLine(mb, minX, minZ, minX, maxZ, 4, woodCol, railCol);
  }
  // East (+X)
  if (gateSide === 'east') {
    addFenceLine(mb, maxX, minZ, maxX, midZ - gap * 0.5, 2, woodCol, railCol);
    addFenceLine(mb, maxX, midZ + gap * 0.5, maxX, maxZ, 2, woodCol, railCol);
  } else {
    addFenceLine(mb, maxX, minZ, maxX, maxZ, 4, woodCol, railCol);
  }
}

function addOrchardTree(mb, x, z, scale, trunkCol, leafCol, fruitCol = null) {
  mb.addCylinder(x, 0, z, 0.24 * scale, 0.16 * scale, 1.8 * scale, 6, trunkCol);
  mb.addCylinder(x, 1.55 * scale, z, 1.25 * scale, 0.85 * scale, 1.15 * scale, 7, leafCol);
  mb.addCylinder(x, 2.55 * scale, z, 0.95 * scale, 0.1 * scale, 1.1 * scale, 7, shadeRgb(leafCol, 1.08));
  if (fruitCol) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4;
      mb.addBox(x + Math.cos(a) * 0.92 * scale, 2.0 * scale, z + Math.sin(a) * 0.92 * scale, 0.22 * scale, 0.22 * scale, 0.22 * scale, fruitCol);
    }
  }
}

export function getFarmStaticSignature(farm, season = 'spring') {
  const b = farm?.buildings || {};
  const a = farm?.automations || {};
  return `${season}|h${b.house || 1}|c${b.coop || 1}|p${b.pigsty || 1}|b${b.barn || 1}|g${b.garden || 1}|a${b.apiary || 1}|w${a.windmill ? 1 : 0}|f${a.auto_feeder ? 1 : 0}`;
}

/**
 * Builds the entire static 3D VAC Farm World geometry (terrain, farmhouse, pens, duck pond,
 * barn + silo, garden frames, processing shed, windmill tower, orchard & rolling hills).
 */
export function buildFarmStaticMesh(farm, season = 'spring') {
  const mb = new MeshBuilder();
  const pal = getSeasonPalette(season);
  const rand = mulberry32(42077);
  const b = farm?.buildings || { coop: 1, pigsty: 1, barn: 1, garden: 1, apiary: 1 };
  const auto = farm?.automations || {};

  // -------------------------------------------------------------------------
  // 1) LUSH VALLEY FLOOR, CROSSROADS & DISTANT LAKE VISTA
  // -------------------------------------------------------------------------
  mb.addQuad([-68, -0.02, -68], [-68, -0.02, 68], [68, -0.02, 68], [68, -0.02, -68], pal.grassMain);

  // Textured meadow tiles inside central valley for rich color variation
  for (let gx = -26; gx <= 26; gx += 6.5) {
    for (let gz = -24; gz <= 22; gz += 6.5) {
      if ((Math.round(gx + gz) & 1) === 0) {
        mb.addQuad([gx - 3.1, 0.0, gz - 3.1], [gx - 3.1, 0.0, gz + 3.1], [gx + 3.1, 0.0, gz + 3.1], [gx + 3.1, 0.0, gz - 3.1], pal.grassAlt);
      }
    }
  }

  // Warm dirt farm lanes & cobblestone courtyard plaza
  mb.addBox(0, 0.015, -2.0, 5.2, 0.03, 30.0, pal.dirt); // North-South main avenue
  mb.addBox(0, 0.016, -1.2, 34.0, 0.03, 4.4, pal.dirt); // West-East lane between pens
  // Central cobblestone plaza where the farmer spawns
  const stoneCol = hexRgb('#9aa5b1');
  mb.addCylinder(0, 0.02, -1.0, 4.1, 4.0, 0.04, 12, shadeRgb(stoneCol, 0.95));
  mb.addCylinder(0, 0.04, -1.0, 3.1, 3.0, 0.03, 12, shadeRgb(stoneCol, 1.08));

  // Distant scenic lake ribbon behind southern hills (connects visually to the fishing lakes!)
  mb.addQuad([-68, -0.01, 28], [-68, -0.01, 68], [68, -0.01, 68], [68, -0.01, 28], pal.water, 0.06);

  // Rolling pastoral hills encircling the farm valley
  const hillSpecs = [
    [-34, -34, 18, 9.5], [-10, -40, 22, 12.0], [18, -38, 20, 10.5], [40, -28, 17, 8.8],
    [-40, -6, 16, 7.6], [42, -2, 18, 8.4], [-36, 18, 15, 6.2], [38, 20, 16, 6.5],
  ];
  for (const [hx, hz, hr, hh] of hillSpecs) {
    mb.addCylinder(hx, -0.2, hz, hr, hr * 0.25, hh, 8, pal.hillCol);
  }

  const woodDark = hexRgb('#6b4423');
  const woodMid = hexRgb('#9a6838');
  const woodLight = hexRgb('#cfa068');
  const roofRed = hexRgb('#b83b2c');
  const roofTerra = hexRgb('#c95836');
  const whiteTrim = hexRgb('#f1f5f9');
  const creamWall = hexRgb('#f5ead6');
  const windowGlow = hexRgb('#fde68a');

  // -------------------------------------------------------------------------
  // 2) PROGRESSIVE 4-TIER 3D MAIN FARMHOUSE (North Center: x = 0, z = -22)
  //    Lv 1: Rustic Timber Cottage
  //    Lv 2: Red-Tiled Country Farmhouse + Veranda + Flower Boxes + Chimney
  //    Lv 3: 2-Story Country Villa + Balcony + 3 Dormers + Courtyard Stone Fountain
  //    Lv 4: Grand Royal Farm Manor + Twin Wings + 4-Column Portico + Clock Spire + Fairy Lights + Marble Fountain
  // -------------------------------------------------------------------------
  const houseLv = b.house || 1;
  const stoneBase = hexRgb('#7b8794');
  const marbleCol = hexRgb('#e2e8f0');
  const slateRoof = hexRgb('#374151');
  const royalRoof = hexRgb('#881337');
  const goldTrim = hexRgb('#f59e0b');
  const roseCol = hexRgb('#f43f5e');
  const bushCol = pal.treeLeaf;

  if (houseLv === 1) {
    // Lv 1: Cozy Single-Story Rustic Timber Cottage
    mb.addBox(0, 0.2, -22, 6.8, 0.4, 5.2, stoneBase);
    mb.addBox(0, 1.75, -22, 6.2, 2.7, 4.5, woodMid);
    mb.addGableRoof(0, 3.1, -22, 7.0, 1.9, 5.3, woodDark);
    mb.addBox(0, 0.22, -19.2, 2.2, 0.24, 1.0, woodLight); // Simple wooden front step
    mb.addBox(0, 1.35, -19.72, 1.15, 1.95, 0.12, woodDark); // Door
    mb.addBox(-1.85, 1.85, -19.72, 1.0, 0.95, 0.12, windowGlow, 0, 0.6);
    mb.addBox(1.85, 1.85, -19.72, 1.0, 0.95, 0.12, windowGlow, 0, 0.6);
  } else if (houseLv === 2) {
    // Lv 2: Red-Tiled Country Farmhouse with Veranda, Flower Boxes & Brick Chimney
    mb.addBox(0, 0.25, -22, 9.2, 0.5, 6.8, stoneBase);
    mb.addBox(0, 2.3, -22, 8.6, 3.6, 5.8, creamWall);
    // Dark corner timber posts
    for (const cx of [-4.25, 4.25]) {
      for (const cz of [-24.85, -19.15]) mb.addBox(cx, 2.3, cz, 0.28, 3.65, 0.28, woodDark);
    }
    mb.addGableRoof(0, 4.1, -22, 9.6, 2.7, 6.8, roofTerra);
    // Full front veranda + white railing posts + porch roof
    mb.addBox(0, 0.36, -18.1, 7.0, 0.28, 2.4, woodMid);
    for (const px of [-3.1, -1.3, 1.3, 3.1]) {
      mb.addBox(px, 1.85, -17.1, 0.22, 2.9, 0.22, whiteTrim);
    }
    mb.addBox(-2.2, 1.05, -17.1, 1.9, 0.12, 0.12, whiteTrim);
    mb.addBox(2.2, 1.05, -17.1, 1.9, 0.12, 0.12, whiteTrim);
    mb.addBox(0, 3.3, -18.0, 7.4, 0.24, 2.6, roofTerra);
    // Door, warm glowing windows & blooming window flower boxes!
    mb.addBox(0, 1.6, -19.06, 1.4, 2.35, 0.14, woodDark);
    for (const wx of [-2.45, 2.45]) {
      mb.addBox(wx, 2.32, -19.06, 1.4, 1.15, 0.14, windowGlow, 0, 0.68);
      mb.addBox(wx, 1.62, -18.92, 1.52, 0.24, 0.32, woodDark);
      mb.addEllipsoid(wx - 0.35, 1.82, -18.9, 0.24, 0.16, 0.18, roseCol, 0, 0.12);
      mb.addEllipsoid(wx + 0.35, 1.82, -18.9, 0.24, 0.16, 0.18, hexRgb('#facc15'), 0, 0.12);
    }
    mb.addBox(2.7, 5.5, -22.8, 1.0, 2.5, 1.0, hexRgb('#8f4638'));
    mb.addBox(2.7, 6.82, -22.8, 1.18, 0.18, 1.18, stoneBase);
  } else if (houseLv === 3) {
    // Lv 3: Stately 2-Story Country Villa with White Balcony, 3 Roof Dormers & Courtyard Wishing Fountain!
    mb.addBox(0, 0.28, -22, 10.6, 0.56, 7.4, stoneBase);
    mb.addBox(0, 1.9, -22, 9.8, 2.7, 6.4, hexRgb('#cbd5e1')); // Dressed stone ground story
    mb.addBox(0, 4.45, -22, 10.0, 2.4, 6.6, creamWall); // Crisp ivory upper story
    mb.addBox(0, 3.25, -22, 10.25, 0.22, 6.85, whiteTrim); // Story trim belt
    mb.addGableRoof(0, 5.65, -22, 11.0, 2.9, 7.6, slateRoof);
    // 3 charming roof dormers across upper slope!
    for (const dx of [-3.0, 0, 3.0]) {
      mb.addBox(dx, 6.6, -19.2, 1.35, 1.15, 1.2, creamWall);
      mb.addGableRoof(dx, 7.18, -19.2, 1.65, 0.65, 1.5, slateRoof);
      mb.addBox(dx, 6.58, -18.58, 0.85, 0.78, 0.1, windowGlow, 0, 0.78);
    }
    // 2nd-floor wrap-around white balustrade balcony + ground portico
    mb.addBox(0, 3.28, -17.9, 8.8, 0.24, 2.1, whiteTrim);
    mb.addBox(0, 4.12, -16.95, 8.8, 0.14, 0.14, whiteTrim);
    for (let bx = -4.2; bx <= 4.2; bx += 1.4) {
      mb.addBox(bx, 3.72, -16.95, 0.14, 0.78, 0.14, whiteTrim);
    }
    for (const cx of [-4.0, -1.6, 1.6, 4.0]) {
      mb.addCylinder(cx, 0.35, -17.0, 0.18, 0.16, 2.9, 8, whiteTrim);
    }
    mb.addBox(0, 0.36, -17.9, 8.8, 0.28, 2.2, stoneBase);
    // Grand double oak doors + 2 floors of glowing windows + twin ornamental cypresses
    mb.addBox(0, 1.68, -18.76, 1.9, 2.5, 0.16, woodDark);
    for (const wx of [-2.9, 2.9]) {
      mb.addBox(wx, 1.95, -18.76, 1.45, 1.25, 0.14, windowGlow, 0, 0.7);
      mb.addBox(wx, 4.55, -18.66, 1.45, 1.25, 0.14, windowGlow, 0, 0.75);
    }
    mb.addBox(0, 4.55, -18.66, 1.6, 1.55, 0.14, windowGlow, 0, 0.75);
    mb.addBox(3.4, 7.2, -23.0, 1.05, 2.8, 1.05, hexRgb('#8f4638'));
    for (const tx of [-5.8, 5.8]) {
      mb.addCylinder(tx, 0, -18.2, 0.35, 0.3, 0.55, 7, stoneBase);
      mb.addCylinder(tx, 0.5, -18.2, 0.65, 0.08, 3.1, 7, bushCol);
    }
    // Courtyard Stone Wishing Fountain at (0, 0, -5.8)!
    mb.addCylinder(0, 0.04, -5.8, 1.65, 1.55, 0.48, 12, stoneBase);
    mb.addCylinder(0, 0.45, -5.8, 1.38, 1.38, 0.08, 12, pal.water, 0.32);
    mb.addCylinder(0, 0.48, -5.8, 0.32, 0.24, 1.15, 8, marbleCol);
    mb.addCylinder(0, 1.58, -5.8, 0.75, 0.65, 0.18, 10, marbleCol);
  } else {
    // Lv 4: Grand Royal Farm Manor — Twin Wing Pavilions, 4-Column Portico, Clock Cupola Spire, Fairy Lights & 2-Tier Marble Fountain!
    mb.addBox(0, 0.34, -22, 18.6, 0.68, 8.6, marbleCol);
    // Central 2-story grand hall
    mb.addBox(0, 3.6, -22, 10.6, 6.0, 7.2, hexRgb('#faf4e8'));
    mb.addBox(0, 3.65, -22, 10.9, 0.26, 7.45, goldTrim, 0, 0.25);
    mb.addGableRoof(0, 6.6, -22, 11.4, 3.0, 8.0, royalRoof);
    // Twin stately side wing pavilions (West & East)!
    for (const sx of [-7.4, 7.4]) {
      mb.addBox(sx, 2.7, -21.4, 4.4, 4.4, 5.8, hexRgb('#f5efe0'));
      mb.addPyramidRoof(sx, 4.9, -21.4, 5.1, 2.4, 6.5, royalRoof);
      mb.addCylinder(sx, 7.25, -21.4, 0.14, 0.02, 0.75, 6, goldTrim, 0.65); // Golden wing finials!
      mb.addBox(sx, 2.1, -18.46, 1.6, 1.65, 0.14, windowGlow, 0, 0.8);
      mb.addBox(sx, 4.15, -18.46, 1.4, 1.2, 0.14, windowGlow, 0, 0.8);
    }
    // Central Clock & Bell Cupola Spire with gilded golden dome!
    mb.addBox(0, 9.5, -22, 2.6, 2.2, 2.6, whiteTrim);
    mb.addCylinder(0, 10.6, -22, 1.48, 0.12, 1.85, 8, goldTrim, 0.45);
    mb.addEllipsoid(0, 9.6, -20.66, 0.68, 0.68, 0.12, 5, 10, windowGlow, 0, 0.92); // Glowing clock dial!
    // Grand 4-column classical portico + gilded pediment crest
    mb.addBox(0, 0.42, -17.3, 8.2, 0.34, 2.8, marbleCol);
    for (const cx of [-3.3, -1.2, 1.2, 3.3]) {
      mb.addCylinder(cx, 0.56, -16.4, 0.28, 0.24, 5.6, 8, whiteTrim);
    }
    mb.addBox(0, 6.22, -17.2, 8.4, 0.36, 2.8, whiteTrim);
    mb.addGableRoof(0, 6.4, -17.2, 8.6, 1.65, 3.0, royalRoof);
    mb.addEllipsoid(0, 7.1, -15.65, 0.48, 0.48, 0.12, 4, 8, goldTrim, 0, 0.85); // Royal gold emblem!
    // Grand double arched entrance & two rows of illuminated windows
    mb.addBox(0, 2.0, -18.35, 2.3, 3.1, 0.18, hexRgb('#5c2d16'));
    mb.addBox(0, 5.0, -18.35, 2.2, 1.65, 0.16, windowGlow, 0, 0.82);
    for (const wx of [-3.4, 3.4]) {
      mb.addBox(wx, 2.2, -18.35, 1.5, 1.6, 0.15, windowGlow, 0, 0.8);
      mb.addBox(wx, 5.0, -18.35, 1.5, 1.4, 0.15, windowGlow, 0, 0.8);
    }
    // Festive warm fairy lights draping across manor facade + manicured rose hedges!
    for (let i = -8; i <= 8; i++) {
      const fx = i * 1.1;
      const sag = Math.abs(Math.sin(i * 0.7)) * 0.32;
      mb.addEllipsoid(fx, 4.95 - sag, -16.1, 0.11, 0.11, 0.11, i % 2 === 0 ? windowGlow : hexRgb('#fb923c'), 0, 0.95);
    }
    for (const hx of [-6.8, -4.6, 4.6, 6.8]) {
      mb.addBox(hx, 0.45, -16.2, 1.8, 0.75, 0.8, bushCol);
      mb.addEllipsoid(hx - 0.4, 0.88, -16.2, 0.22, 0.18, 0.22, roseCol, 0, 0.18);
      mb.addEllipsoid(hx + 0.4, 0.88, -16.2, 0.22, 0.18, 0.22, hexRgb('#fbbf24'), 0, 0.18);
    }
    // Royal 2-Tier Marble Courtyard Fountain at (0, 0, -5.8)!
    mb.addCylinder(0, 0.04, -5.8, 2.05, 1.95, 0.56, 14, marbleCol);
    mb.addCylinder(0, 0.52, -5.8, 1.75, 1.75, 0.08, 14, pal.water, 0.42);
    mb.addCylinder(0, 0.56, -5.8, 0.4, 0.3, 1.25, 10, marbleCol);
    mb.addCylinder(0, 1.75, -5.8, 1.05, 0.92, 0.22, 12, marbleCol);
    mb.addCylinder(0, 1.95, -5.8, 0.86, 0.86, 0.06, 12, pal.water, 0.45);
    mb.addCylinder(0, 1.98, -5.8, 0.22, 0.14, 0.85, 8, goldTrim, 0.4);
  }

  // -------------------------------------------------------------------------
  // 3) WEST-NORTH: CHICKEN COOP (Lv 1 -> Lv 3, x = -17.5..-7.5, z = -12.5..-3.5)
  // -------------------------------------------------------------------------
  const coopLv = b.coop || 1;
  addFenceRect(mb, -17.5, -7.5, -12.5, -3.5, 'east', woodDark, woodLight);
  // Raised wooden coop house at back-left of pen
  mb.addBox(-15.0, 0.45, -10.5, 4.2, 0.4, 3.2, woodDark);
  mb.addBox(-15.0, 1.5, -10.5, 3.9, 1.8, 2.9, coopLv >= 2 ? creamWall : woodLight);
  mb.addGableRoof(-15.0, 2.4, -10.5, 4.5, 1.35, 3.4, coopLv >= 2 ? roofRed : woodMid);
  // Chicken ramp & coop door
  mb.addBox(-13.0, 0.42, -9.2, 0.9, 0.12, 1.6, woodLight, -0.35);
  mb.addBox(-13.05, 1.15, -9.02, 0.72, 0.9, 0.1, hexRgb('#2d1c10'));
  if (coopLv >= 2) {
    // Wing extension & red nesting boxes
    mb.addBox(-11.8, 1.25, -11.0, 2.4, 1.3, 1.9, creamWall);
    mb.addGableRoof(-11.8, 1.9, -11.0, 2.8, 0.85, 2.3, roofRed);
  }
  if (coopLv >= 3) {
    // Cupola lantern tower on coop roof!
    mb.addBox(-15.0, 3.95, -10.5, 0.9, 0.7, 0.9, whiteTrim);
    mb.addPyramidRoof(-15.0, 4.3, -10.5, 1.1, 0.55, 1.1, roofRed);
    mb.addBox(-15.0, 3.95, -10.02, 0.42, 0.42, 0.08, windowGlow, 0, 0.8);
  }
  // Feeding trough
  mb.addBox(-9.8, 0.22, -5.6, 2.0, 0.36, 0.55, woodMid);
  mb.addBox(-9.8, 0.36, -5.6, 1.75, 0.14, 0.38, hexRgb('#eab308'));

  // -------------------------------------------------------------------------
  // 4) WEST-SOUTH: SPARKLING DUCK POND (x = -17.2..-7.8, z = 2.5..10.5)
  // -------------------------------------------------------------------------
  addFenceRect(mb, -17.6, -7.4, 2.2, 10.8, 'east', woodDark, woodLight);
  // Sandy shoreline & clear turquoise duck pond basin
  mb.addCylinder(-12.5, 0.01, 6.5, 4.4, 4.3, 0.03, 14, hexRgb('#c9b086'));
  mb.addCylinder(-12.5, 0.03, 6.5, 3.7, 3.7, 0.05, 14, pal.water, 0.12);
  // Floating lily pads + pink lotus blossoms
  const pads = [[-14.3, 5.2], [-10.9, 7.6], [-13.4, 8.2], [-11.3, 4.9]];
  for (const [px, pz] of pads) {
    mb.addCylinder(px, 0.09, pz, 0.42, 0.42, 0.04, 8, hexRgb('#2e8b57'));
    mb.addCylinder(px, 0.13, pz, 0.14, 0.04, 0.16, 6, hexRgb('#f472b6'), 0.2);
  }
  // Charming wooden duck dock bridge on east bank
  mb.addBox(-8.6, 0.24, 6.5, 2.2, 0.16, 1.6, woodMid);
  mb.addBox(-9.5, 0.18, 5.8, 0.16, 0.5, 0.16, woodDark);
  mb.addBox(-9.5, 0.18, 7.2, 0.16, 0.5, 0.16, woodDark);
  // Reed tufts around pond edge
  for (const [rx, rz] of [[-15.8, 4.3], [-15.9, 8.1], [-10.0, 3.6], [-9.9, 9.2]]) {
    mb.addCylinder(rx, 0, rz, 0.06, 0.02, 1.15, 5, hexRgb('#3f7a38'));
    mb.addCylinder(rx + 0.16, 0, rz + 0.1, 0.05, 0.02, 0.95, 5, hexRgb('#4c8f43'));
  }

  // -------------------------------------------------------------------------
  // 5) EAST-NORTH: PIGSTY & TRUFFLE MUD PIT (Lv 1 -> Lv 3, x = 7.5..17.5, z = -12.5..-3.5)
  // -------------------------------------------------------------------------
  const pigLv = b.pigsty || 1;
  addFenceRect(mb, 7.5, 17.5, -12.5, -3.5, 'west', woodDark, woodMid);
  // Mud wallow pit (grows wider at Lv2/Lv3!)
  mb.addCylinder(11.6, 0.02, -6.5, 1.9 + pigLv * 0.3, 1.85 + pigLv * 0.3, 0.04, 10, hexRgb('#6e4e37'));
  // Pig shelter lean-to shed
  mb.addBox(14.8, 1.1, -10.8, 4.2, 2.1, 2.6, woodMid);
  mb.addGableRoof(14.8, 2.15, -10.8, 4.8, 1.15, 3.2, pigLv >= 2 ? roofRed : hexRgb('#785233'));
  mb.addBox(14.8, 0.9, -9.46, 2.2, 1.5, 0.1, hexRgb('#2a1c12'));
  if (pigLv >= 2) {
    // Golden straw hay stack & water barrel
    mb.addCylinder(9.2, 0, -10.8, 0.95, 0.95, 1.1, 8, hexRgb('#e5b94c'));
    mb.addCylinder(16.4, 0, -5.2, 0.42, 0.46, 0.85, 8, woodDark);
  }
  if (pigLv >= 3) {
    // Deluxe truffle sorting awning + warm farm lamp
    mb.addBox(10.8, 2.2, -11.4, 3.0, 0.18, 2.0, roofRed);
    mb.addBox(9.6, 1.1, -10.6, 0.16, 2.2, 0.16, woodDark);
    mb.addBox(12.0, 1.1, -10.6, 0.16, 2.2, 0.16, woodDark);
    mb.addBox(10.8, 1.95, -10.6, 0.3, 0.3, 0.3, windowGlow, 0, 0.85);
  }

  // -------------------------------------------------------------------------
  // 6) EAST-SOUTH: ICONIC RED COUNTRY BARN & PASTURE (Lv 1 -> Lv 3, x = 6.5..19.0, z = 1.5..13.5)
  // -------------------------------------------------------------------------
  const barnLv = b.barn || 1;
  addFenceRect(mb, 6.5, 19.2, 1.5, 13.8, 'west', whiteTrim, whiteTrim);
  // Red Barn sitting prominently at east-back of pasture
  const barnW = barnLv >= 2 ? 6.4 : 5.2;
  const barnH = barnLv >= 2 ? 3.8 : 3.1;
  mb.addBox(16.2, barnH * 0.5, 4.6, barnW, barnH, 4.6, roofRed);
  mb.addGableRoof(16.2, barnH, 4.6, barnW + 0.8, 2.2, 5.4, hexRgb('#3f3f46'));
  // Crisp white cross-braced barn doors facing west (-X) toward courtyard!
  mb.addBox(16.2 - barnW * 0.5 - 0.05, 1.25, 4.6, 0.14, 2.4, 2.3, whiteTrim);
  mb.addBox(16.2 - barnW * 0.5 - 0.1, 1.25, 4.6, 0.1, 2.1, 1.9, shadeRgb(roofRed, 0.92));
  mb.addBox(16.2 - barnW * 0.5 - 0.13, 1.25, 4.6, 0.08, 0.16, 2.0, whiteTrim);
  mb.addBox(16.2 - barnW * 0.5 - 0.13, 2.85, 4.6, 0.12, 0.72, 0.72, windowGlow, 0, 0.55);
  // Golden hay bales in pasture
  mb.addCylinder(9.2, 0, 11.6, 0.85, 0.85, 0.95, 8, hexRgb('#e3b84b'));
  mb.addCylinder(11.1, 0, 11.8, 0.78, 0.78, 0.88, 8, hexRgb('#d9aa3c'));
  if (barnLv >= 3) {
    // Tall silver-domed 3D Grain Silo beside the Barn!
    mb.addCylinder(17.4, 0, 9.2, 1.55, 1.55, 6.2, 12, hexRgb('#cbd5e1'));
    mb.addCylinder(17.4, 6.2, 9.2, 1.62, 0.25, 1.5, 12, hexRgb('#94a3b8'));
    mb.addBox(15.85, 3.0, 9.2, 0.3, 5.6, 0.45, hexRgb('#64748b'));
  }

  // -------------------------------------------------------------------------
  // 7) PROGRESSIVE 4-TIER 3D GARDEN TERRACE (Center-South: 4 -> 8 -> 12 -> 16 plots!)
  //    Lv 1: 4 rustic wood beds + water barrel
  //    Lv 2: 8 stone-cedar beds + white picket fence + floral rose arbor + 3D Stone Wishing Well
  //    Lv 3: 12 beds + timber vine pergolas + lanterns + 3 automated 3D Water Sprinklers
  //    Lv 4: 16 beds inside Grand Glass Botanical Conservatory Pavilion + golden fairy lights & urns!
  // -------------------------------------------------------------------------
  const gardenLv = b.garden || 1;
  const unlockedPlots = getUnlockedPlotCount(farm);
  const bedBorderCol = gardenLv >= 4 ? marbleCol : gardenLv >= 2 ? stoneBase : woodMid;
  const bedTrimCol = gardenLv >= 4 ? goldTrim : woodMid;

  for (let i = 0; i < FARM_PLOT_COORDS.length; i++) {
    const p = FARM_PLOT_COORDS[i];
    const isUnlocked = i < unlockedPlots;
    if (isUnlocked) {
      mb.addBox(p.x, 0.14, p.z - 0.98, 2.2, 0.28, 0.15, bedBorderCol);
      mb.addBox(p.x, 0.14, p.z + 0.98, 2.2, 0.28, 0.15, bedBorderCol);
      mb.addBox(p.x - 1.03, 0.14, p.z, 0.15, 0.28, 2.0, bedBorderCol);
      mb.addBox(p.x + 1.03, 0.14, p.z, 0.15, 0.28, 2.0, bedBorderCol);
      if (gardenLv >= 2) {
        // Decorative corner planter caps
        for (const [cx, cz] of [[-1.03, -0.98], [1.03, -0.98], [-1.03, 0.98], [1.03, 0.98]]) {
          mb.addBox(p.x + cx, 0.3, p.z + cz, 0.2, 0.08, 0.2, bedTrimCol);
        }
      }
    } else {
      mb.addBox(p.x, 0.04, p.z, 1.9, 0.04, 1.7, shadeRgb(pal.grassAlt, 0.92));
      mb.addBox(p.x, 0.35, p.z, 0.12, 0.7, 0.12, woodDark);
    }
  }

  if (gardenLv === 1) {
    // Lv 1: Simple rustic water barrel
    mb.addCylinder(-6.2, 0, 4.2, 0.45, 0.48, 0.82, 8, woodDark);
    mb.addCylinder(-6.2, 0.78, 4.2, 0.38, 0.38, 0.06, 8, pal.water, 0.1);
  } else {
    // Lv 2+: White garden picket border, stepping-stone aisle, Floral Rose Arbor & 3D Stone Wishing Well!
    const maxZ = gardenLv >= 4 ? 12.6 : gardenLv >= 3 ? 9.9 : 7.2;
    addFenceRect(mb, -5.7, 5.7, 1.85, maxZ, 'north', whiteTrim, whiteTrim);
    // Stepping-stone pathway down central garden aisle
    for (let sz = 2.4; sz <= maxZ - 0.6; sz += 1.35) {
      mb.addCylinder(0, 0.03, sz, 0.48, 0.46, 0.05, 8, stoneBase);
    }
    // Floral rose-covered garden entrance arbor at (0, 0, 1.85)
    mb.addBox(-1.25, 1.45, 1.85, 0.18, 2.9, 0.18, whiteTrim);
    mb.addBox(1.25, 1.45, 1.85, 0.18, 2.9, 0.18, whiteTrim);
    mb.addBox(0, 2.9, 1.85, 2.85, 0.2, 0.32, whiteTrim);
    for (let rx = -1.1; rx <= 1.1; rx += 0.55) {
      mb.addEllipsoid(rx, 3.08, 1.85, 0.3, 0.2, 0.24, bushCol);
      mb.addEllipsoid(rx + 0.12, 3.16, 1.98, 0.12, 0.12, 0.12, roseCol, 0, 0.2);
    }
    // Classic 3D Stone Wishing Well with pitched cedar roof on west garden edge!
    mb.addCylinder(-6.6, 0, 5.0, 0.78, 0.75, 0.92, 10, stoneBase);
    mb.addCylinder(-6.6, 0.82, 5.0, 0.62, 0.62, 0.06, 10, pal.water, 0.22);
    mb.addBox(-7.15, 1.55, 5.0, 0.14, 1.5, 0.14, woodDark);
    mb.addBox(-6.05, 1.55, 5.0, 0.14, 1.5, 0.14, woodDark);
    mb.addGableRoof(-6.6, 2.3, 5.0, 1.75, 0.72, 1.5, roofTerra);
  }

  if (gardenLv === 3) {
    // Lv 3: Twin Ornamental Timber Vine Pergolas + Hanging Garden Lanterns + 3 Sprinkler Posts!
    for (const pz of [4.45, 7.15, 9.85]) {
      mb.addBox(-5.6, 1.5, pz, 0.18, 3.0, 0.18, woodMid);
      mb.addBox(5.6, 1.5, pz, 0.18, 3.0, 0.18, woodMid);
      mb.addBox(0, 2.95, pz, 11.4, 0.18, 0.24, woodMid);
      mb.addBox(-2.8, 2.65, pz, 0.28, 0.32, 0.28, windowGlow, 0, 0.85);
      mb.addBox(2.8, 2.65, pz, 0.28, 0.32, 0.28, windowGlow, 0, 0.85);
    }
    for (const sx of [-2.8, 0, 2.8]) {
      mb.addCylinder(sx, 0.04, 5.8, 0.12, 0.09, 0.65, 6, hexRgb('#94a3b8'));
    }
  }

  if (gardenLv >= 4) {
    // Lv 4: Grand Botanical Glass Conservatory Pavilion arching over ALL 16 plots!
    const glassCol = hexRgb('#bae6fd');
    const ribZs = [2.0, 4.6, 7.2, 9.8, 12.4];
    for (const rz of ribZs) {
      // Stately white ironwork side columns + curved conservatory roof rafters
      mb.addBox(-5.65, 1.8, rz, 0.2, 3.6, 0.2, whiteTrim);
      mb.addBox(5.65, 1.8, rz, 0.2, 3.6, 0.2, whiteTrim);
      mb.addLimb([-5.65, 3.55, rz], [0, 5.45, rz], 0.11, 0.11, 6, whiteTrim);
      mb.addLimb([5.65, 3.55, rz], [0, 5.45, rz], 0.11, 0.11, 6, whiteTrim);
    }
    // Longitudinal ridge beam + sunlit crystalline sky-blue glass skylight ribbons!
    mb.addBox(0, 5.45, 7.2, 0.24, 0.24, 10.6, whiteTrim);
    mb.addBox(-5.65, 3.55, 7.2, 0.2, 0.2, 10.6, whiteTrim);
    mb.addBox(5.65, 3.55, 7.2, 0.2, 0.2, 10.6, whiteTrim);
    // Crisp glass skylight panels along the ridge (open sunlit sides so all 16 crops shine clearly!)
    mb.addQuad([-2.4, 4.65, 2.0], [-2.4, 4.65, 12.4], [0, 5.45, 12.4], [0, 5.45, 2.0], glassCol, 0.42);
    mb.addQuad([0, 5.45, 2.0], [0, 5.45, 12.4], [2.4, 4.65, 12.4], [2.4, 4.65, 2.0], glassCol, 0.42);
    // Golden ridge crest finial + glowing fairy bulbs along conservatory eaves + 4 classical rose urns!
    mb.addCylinder(0, 5.55, 2.0, 0.14, 0.02, 0.72, 6, goldTrim, 0.75);
    mb.addCylinder(0, 5.55, 12.4, 0.14, 0.02, 0.72, 6, goldTrim, 0.75);
    for (let z = 2.6; z <= 11.8; z += 1.55) {
      mb.addEllipsoid(-5.5, 3.35, z, 0.11, 0.11, 0.11, windowGlow, 0, 0.95);
      mb.addEllipsoid(5.5, 3.35, z, 0.11, 0.11, 0.11, windowGlow, 0, 0.95);
    }
    for (const [ux, uz] of [[-5.6, 1.8], [5.6, 1.8], [-5.6, 12.6], [5.6, 12.6]]) {
      mb.addCylinder(ux, 0.04, uz, 0.36, 0.46, 0.68, 8, marbleCol);
      mb.addEllipsoid(ux, 0.88, uz, 0.42, 0.28, 0.42, bushCol);
      mb.addEllipsoid(ux, 1.05, uz, 0.24, 0.18, 0.24, roseCol, 0, 0.25);
    }
    // 4 Golden Sprinkler posts inside the conservatory
    for (const [sx, sz] of [[-2.8, 4.45], [2.8, 4.45], [-2.8, 9.85], [2.8, 9.85]]) {
      mb.addCylinder(sx, 0.04, sz, 0.13, 0.09, 0.7, 6, goldTrim, 0.25);
    }
  }

  // -------------------------------------------------------------------------
  // 8) CENTER-NORTH COURTYARD: APIARY & VAC PROCESSING SHED
  // -------------------------------------------------------------------------
  const apiaryLv = b.apiary || 1;
  // Wooden Processing Table (Cheese Press + Vermicompost Bin)
  mb.addBox(-4.6, 0.55, -10.8, 1.9, 0.16, 1.0, woodMid);
  mb.addBox(-5.3, 0.28, -10.8, 0.15, 0.55, 0.85, woodDark);
  mb.addBox(-3.9, 0.28, -10.8, 0.15, 0.55, 0.85, woodDark);
  mb.addCylinder(-4.9, 0.65, -10.8, 0.28, 0.28, 0.28, 8, hexRgb('#facc15')); // Cheese wheel!
  mb.addBox(-4.1, 0.78, -10.8, 0.45, 0.32, 0.45, hexRgb('#78350f')); // Vermicompost box!
  // Warm courtyard lantern posts (glow beautifully at night!)
  for (const [lx, lz] of [[-5.6, -2.6], [5.6, -2.6], [-5.6, 1.6], [5.6, 1.6]]) {
    mb.addCylinder(lx, 0, lz, 0.09, 0.07, 2.7, 6, woodDark);
    mb.addBox(lx, 2.75, lz, 0.34, 0.38, 0.34, windowGlow, 0, 0.9);
    mb.addPyramidRoof(lx, 2.94, lz, 0.52, 0.24, 0.52, woodDark);
  }
  if (apiaryLv >= 2) {
    // Colorful wildflower beds near beehives
    const flowerCols = [hexRgb('#f43f5e'), hexRgb('#facc15'), hexRgb('#a855f7'), hexRgb('#fb923c')];
    for (let i = 0; i < 8; i++) {
      const fx = -4.8 + i * 1.35;
      mb.addBox(fx, 0.18, -14.8, 0.35, 0.22, 0.35, hexRgb('#22c55e'));
      mb.addBox(fx, 0.34, -14.8, 0.22, 0.16, 0.22, flowerCols[i % flowerCols.length], 0, 0.15);
    }
  }

  // -------------------------------------------------------------------------
  // 9) AUTOMATION BUILDINGS: AUTO-FEEDER SILO & 3D WINDMILL TOWER
  // -------------------------------------------------------------------------
  if (auto.auto_feeder) {
    mb.addCylinder(4.8, 0, -10.8, 0.62, 0.45, 2.1, 8, hexRgb('#eab308'));
    mb.addPyramidRoof(4.8, 2.1, -10.8, 1.25, 0.55, 1.25, roofRed);
  }
  if (auto.windmill) {
    // Iconic tapered Windmill Tower on NW ridge (x = -19, z = -22)! Blades rotate dynamically!
    mb.addCylinder(-19, 0, -22, 2.4, 1.45, 7.2, 8, creamWall);
    mb.addCylinder(-19, 0, -22, 2.55, 2.42, 1.4, 8, hexRgb('#7b8794'));
    mb.addCylinder(-19, 7.2, -22, 1.62, 0.15, 2.0, 8, roofRed);
    mb.addBox(-19, 1.15, -19.6, 1.1, 2.1, 0.25, woodDark);
    mb.addBox(-19, 4.4, -20.05, 0.78, 0.9, 0.2, windowGlow, 0, 0.65);
  }

  // -------------------------------------------------------------------------
  // 10) SCENIC ORCHARD TREES AROUND PERIMETER
  // -------------------------------------------------------------------------
  const treeSpots = [
    [-24, -18], [-25, -4], [-24, 9], [-21, 18], [-11, 19],
    [24, -17], [25, -4], [25, 10], [22, 18], [11, 19],
    [-10, -26], [11, -26], [20, -25],
  ];
  for (let i = 0; i < treeSpots.length; i++) {
    const [tx, tz] = treeSpots[i];
    const sc = 0.85 + rand() * 0.48;
    const leaf = i % 3 === 0 ? pal.treeLeaf2 : pal.treeLeaf;
    const fruit = season === 'autumn' || season === 'summer' ? hexRgb('#ef4444') : null;
    addOrchardTree(mb, tx, tz, sc, woodDark, leaf, fruit);
  }

  return mb.toFloat32Array();
}

// ============================================================================
// 7 LIFELIKE ANATOMICALLY SCULPTED 3D ANIMAL SPECIES BUILDERS
// ============================================================================
function makeAnimalRig(mb, ox, oy, oz, rotY, sc) {
  const pt = (lx, ly, lz) => rotPt(ox, oy, oz, lx * sc, ly * sc, lz * sc, rotY);
  const ell = (lx, ly, lz, rx, ry, rz, col, opts = {}) => {
    const p = pt(lx, ly, lz);
    mb.addEllipsoid(
      p[0], p[1], p[2],
      rx * sc, ry * sc, rz * sc,
      opts.lat ?? 5, opts.lon ?? 8,
      col, rotY + (opts.ry ?? 0), opts.em ?? 0, opts.rxAng ?? 0, opts.belly ?? null
    );
  };
  const limb = (p0, p1, r0, r1, col, opts = {}) => {
    mb.addLimb(
      pt(p0[0], p0[1], p0[2]),
      pt(p1[0], p1[1], p1[2]),
      r0 * sc, r1 * sc,
      opts.segs ?? 6, col, opts.em ?? 0, opts.cap ?? true
    );
  };
  const eye = (lx, ly, lz, r = 0.036) => {
    ell(lx, ly, lz, r, r, r, hexRgb('#0b111b'), { lat: 3, lon: 6 });
    // Tiny glassy catchlight gleam so every animal looks soulful & alive!
    ell(lx + Math.sign(lx) * r * 0.28, ly + r * 0.32, lz + r * 0.62, r * 0.36, r * 0.36, r * 0.36, hexRgb('#ffffff'), { lat: 2, lon: 4, em: 0.85 });
  };
  const shadow = (rx, rz, col = [0.1, 0.22, 0.1]) => {
    mb.addContactShadow(ox, 0.035, oz, rx * sc, rz * sc, rotY, 10, col);
  };
  return { pt, ell, limb, eye, shadow };
}

function appendChicken3D(mb, a, spec, time) {
  const isChick = a.stage === 0;
  const sc = a.stage >= 2 ? 1.24 : a.stage === 1 ? 1.0 : 0.64;
  const em = a.mutant ? 0.34 : 0;
  const peck = a.moveState === 'eat' ? Math.abs(Math.sin(a.walkPhase * 2.4)) * 0.26 : 0;
  const bob = a.moveState === 'walk' ? Math.abs(Math.sin(a.walkPhase)) * 0.06 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.08 : 0;
  const wingFlap = a.moveState === 'walk' ? Math.sin(a.walkPhase * 2) * 0.05 : Math.sin(time * 2 + a.x) * 0.015;

  // Authentic Vietnamese Heritage Chicken (Gà Ta) plumage vs Fluffy Yellow Chick vs Fire Phoenix!
  const backCol = a.mutant ? hexRgb('#ea580c') : isChick ? hexRgb('#facc15') : hexRgb('#c77b38');
  const bellyCol = a.mutant ? hexRgb('#fde047') : isChick ? hexRgb('#fef08a') : hexRgb('#f3e7d3');
  const wingCol = a.mutant ? hexRgb('#f97316') : isChick ? hexRgb('#eab308') : hexRgb('#9e4e20');
  const tailCol = a.mutant ? hexRgb('#fbbf24') : isChick ? hexRgb('#eab308') : hexRgb('#1f3832');
  const combCol = a.mutant ? hexRgb('#fef08a') : hexRgb('#dc2626');
  const beakCol = hexRgb('#f59e0b');
  const legCol = hexRgb('#d99b26');

  const rig = makeAnimalRig(mb, a.x, bob, a.z, a.rotY, sc);
  rig.shadow(0.32, 0.38);

  // Slender scaly shanks + drumstick thighs + 3-toed spread feet!
  for (const sx of [-1, 1]) {
    const zf = sx * stride;
    rig.ell(sx * 0.11, 0.28, -0.02 + zf * 0.4, 0.08, 0.11, 0.09, bellyCol, { lat: 3, lon: 6 });
    rig.limb([sx * 0.11, 0.22, -0.02 + zf * 0.4], [sx * 0.11, 0.03, 0.02 + zf], 0.028, 0.022, legCol, { segs: 5 });
    // 3 spread toes gripping ground
    rig.limb([sx * 0.11, 0.03, 0.02 + zf], [sx * 0.11, 0.02, 0.14 + zf], 0.018, 0.01, legCol, { segs: 4 });
    rig.limb([sx * 0.11, 0.03, 0.02 + zf], [sx * 0.17, 0.02, 0.11 + zf], 0.016, 0.01, legCol, { segs: 4 });
    rig.limb([sx * 0.11, 0.03, 0.02 + zf], [sx * 0.05, 0.02, 0.11 + zf], 0.016, 0.01, legCol, { segs: 4 });
  }

  // Plump teardrop chicken torso + rounded feathered chest
  rig.ell(0, 0.44, -0.02, 0.24, 0.22, 0.34, backCol, { lat: 5, lon: 9, em, rxAng: -0.18, belly: bellyCol });
  rig.ell(0, 0.46, 0.18, 0.19, 0.19, 0.18, bellyCol, { lat: 4, lon: 8, em: em * 0.5 });

  // Layered folded curved side wings
  rig.ell(-0.22 - wingFlap * 0.4, 0.46 + wingFlap, -0.04, 0.075, 0.15, 0.25, wingCol, { lat: 4, lon: 7, em, rxAng: -0.15 });
  rig.ell(0.22 + wingFlap * 0.4, 0.46 + wingFlap, -0.04, 0.075, 0.15, 0.25, wingCol, { lat: 4, lon: 7, em, rxAng: -0.15 });

  // Arched fanned tail sickle plumes (3 curving tapered feathers!)
  if (!isChick) {
    rig.limb([0, 0.48, -0.26], [0, 0.78, -0.46], 0.075, 0.015, tailCol, { segs: 5, em: a.mutant ? 0.55 : 0 });
    rig.limb([-0.06, 0.47, -0.25], [-0.12, 0.72, -0.45], 0.06, 0.012, shadeRgb(tailCol, 1.15), { segs: 5, em: a.mutant ? 0.45 : 0 });
    rig.limb([0.06, 0.47, -0.25], [0.12, 0.72, -0.45], 0.06, 0.012, shadeRgb(tailCol, 1.15), { segs: 5, em: a.mutant ? 0.45 : 0 });
  } else {
    rig.ell(0, 0.52, -0.28, 0.09, 0.09, 0.11, backCol, { lat: 3, lon: 6 });
  }

  // Graceful S-curved feathered neck + sculpted oval head
  const headY = 0.78 - peck;
  const headZ = 0.28 + peck * 0.45;
  rig.limb([0, 0.52, 0.18], [0, headY - 0.08, headZ - 0.03], 0.11, 0.085, backCol, { segs: 6, em });
  rig.ell(0, headY, headZ, 0.115, 0.12, 0.135, backCol, { lat: 5, lon: 8, em, belly: bellyCol });

  // 3-lobed serrated crimson comb + dual dangling wattles under chin!
  if (!isChick) {
    rig.ell(0, headY + 0.13, headZ + 0.02, 0.028, 0.065, 0.045, combCol, { lat: 3, lon: 6, em: a.mutant ? 0.7 : 0.08 });
    rig.ell(0, headY + 0.14, headZ - 0.04, 0.028, 0.075, 0.048, combCol, { lat: 3, lon: 6, em: a.mutant ? 0.7 : 0.08 });
    rig.ell(0, headY + 0.11, headZ - 0.1, 0.024, 0.055, 0.04, combCol, { lat: 3, lon: 6, em: a.mutant ? 0.7 : 0.08 });
    rig.ell(-0.038, headY - 0.08, headZ + 0.09, 0.024, 0.048, 0.028, combCol, { lat: 3, lon: 5 });
    rig.ell(0.038, headY - 0.08, headZ + 0.09, 0.024, 0.048, 0.028, combCol, { lat: 3, lon: 5 });
  }

  // Sharp tapered keratin beak (upper & lower mandible) + glassy eyes
  rig.limb([0, headY - 0.01, headZ + 0.11], [0, headY - 0.04, headZ + 0.25], 0.048, 0.008, beakCol, { segs: 5 });
  rig.limb([0, headY - 0.04, headZ + 0.1], [0, headY - 0.055, headZ + 0.21], 0.034, 0.008, shadeRgb(beakCol, 0.85), { segs: 5 });
  rig.eye(-0.095, headY + 0.025, headZ + 0.065, 0.028);
  rig.eye(0.095, headY + 0.025, headZ + 0.065, 0.028);
}

function appendDuck3D(mb, a, spec, time) {
  const isDuckling = a.stage === 0;
  const sc = a.stage >= 2 ? 1.24 : a.stage === 1 ? 1.0 : 0.64;
  const em = a.mutant ? 0.28 : 0;
  const bob = Math.sin(time * 2.8 + a.x) * 0.04 + 0.08;
  const isSwan = a.mutant;

  // Authentic Mallard / Runner Duck coloration vs Fluffy Yellow Duckling vs Pure White Swan!
  const hullCol = isSwan ? hexRgb('#f8fafc') : isDuckling ? hexRgb('#facc15') : hexRgb('#bfc5cb');
  const bellyCol = isSwan ? hexRgb('#e0f2fe') : isDuckling ? hexRgb('#fef08a') : hexRgb('#e6e8eb');
  const breastCol = isSwan ? hexRgb('#ffffff') : isDuckling ? hexRgb('#fde047') : hexRgb('#7d3e26');
  const headCol = isSwan ? hexRgb('#ffffff') : isDuckling ? hexRgb('#eab308') : hexRgb('#146c43');
  const wingCol = isSwan ? hexRgb('#f1f5f9') : isDuckling ? hexRgb('#d97706') : hexRgb('#6e5c4c');
  const speculumCol = isSwan ? hexRgb('#38bdf8') : hexRgb('#2563eb');
  const billCol = isSwan ? hexRgb('#fb923c') : hexRgb('#f59e0b');

  // Animated concentric white water-ripple ring gently expanding on the Duck Pond surface!
  const ripPulse = 0.56 + ((time * 0.45 + Math.abs(a.x) * 0.3) % 1) * 0.48;
  mb.addContactShadow(a.x, 0.095, a.z, ripPulse * sc, ripPulse * 1.15 * sc, a.rotY, 12, [0.55, 0.86, 0.96]);

  const rig = makeAnimalRig(mb, a.x, bob, a.z, a.rotY, sc);

  // Smooth boat-shaped waterfowl hull + rich chestnut chest + upturned drake tail
  rig.ell(0, 0.24, 0, 0.27, 0.19, 0.42, hullCol, { lat: 5, lon: 9, em, belly: bellyCol });
  rig.ell(0, 0.27, 0.24, 0.22, 0.18, 0.2, breastCol, { lat: 4, lon: 8, em: em * 0.4 });
  rig.limb([0, 0.28, -0.34], [0, 0.44, -0.54], 0.11, 0.022, isSwan ? hullCol : hexRgb('#1e293b'), { segs: 5, em });

  // Folded arched waterfowl wings + iridescent royal-blue Mallard speculum wing patch!
  const wingLift = isSwan ? 0.11 : 0;
  rig.ell(-0.24, 0.3 + wingLift, -0.04, 0.075, 0.13 + wingLift * 0.5, 0.3, wingCol, { lat: 4, lon: 7, em });
  rig.ell(0.24, 0.3 + wingLift, -0.04, 0.075, 0.13 + wingLift * 0.5, 0.3, wingCol, { lat: 4, lon: 7, em });
  if (!isDuckling) {
    rig.ell(-0.28, 0.29 + wingLift, -0.08, 0.025, 0.055, 0.12, speculumCol, { lat: 3, lon: 5, em: 0.25 });
    rig.ell(0.28, 0.29 + wingLift, -0.08, 0.025, 0.055, 0.12, speculumCol, { lat: 3, lon: 5, em: 0.25 });
  }

  // Graceful S-curved neck (tall & regal for Swan Mutant!) + crisp Mallard white neck collar!
  const neckTopY = isSwan ? 0.88 : isDuckling ? 0.52 : 0.66;
  const neckMidZ = isSwan ? 0.24 : 0.29;
  const headZ = isSwan ? 0.36 : 0.34;
  rig.limb([0, 0.32, 0.26], [0, (0.32 + neckTopY) * 0.5, neckMidZ], 0.11, 0.085, isSwan ? hullCol : breastCol, { segs: 6, em });
  if (!isDuckling && !isSwan) {
    // Iconic crisp white collar ring around Mallard drake neck!
    rig.ell(0, (0.32 + neckTopY) * 0.5 + 0.02, neckMidZ + 0.01, 0.095, 0.036, 0.095, hexRgb('#f8fafc'), { lat: 3, lon: 7 });
  }
  rig.limb([0, (0.32 + neckTopY) * 0.5, neckMidZ], [0, neckTopY, headZ], 0.082, 0.075, headCol, { segs: 6, em });

  // Sculpted smooth duck head + broad flattened spatulate duck bill + dark bill tip
  rig.ell(0, neckTopY + 0.04, headZ + 0.02, 0.125, 0.115, 0.155, headCol, { lat: 5, lon: 8, em });
  rig.ell(0, neckTopY + 0.01, headZ + 0.22, 0.095, 0.036, 0.145, billCol, { lat: 4, lon: 7 });
  rig.ell(0, neckTopY + 0.01, headZ + 0.34, 0.038, 0.022, 0.032, hexRgb('#1e293b'), { lat: 3, lon: 5 });
  rig.eye(-0.105, neckTopY + 0.065, headZ + 0.08, 0.028);
  rig.eye(0.105, neckTopY + 0.065, headZ + 0.08, 0.028);
}

function appendPig3D(mb, a, spec) {
  const sc = a.stage >= 2 ? 1.24 : a.stage === 1 ? 1.0 : 0.62;
  const em = a.mutant ? 0.32 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.11 : 0;
  const snuffle = a.moveState === 'eat' ? Math.abs(Math.sin(a.walkPhase * 2.2)) * 0.18 : 0;

  // Authentic rosy-peach farm pig hide vs shimmering Golden Fortune Pig!
  const backCol = a.mutant ? hexRgb('#f59e0b') : hexRgb('#f2a6b6');
  const bellyCol = a.mutant ? hexRgb('#fef08a') : hexRgb('#fde2e8');
  const snoutCol = a.mutant ? hexRgb('#fbbf24') : hexRgb('#e8839a');
  const hoofCol = hexRgb('#3f3532');

  const rig = makeAnimalRig(mb, a.x, 0, a.z, a.rotY, sc);
  rig.shadow(0.48, 0.68, [0.16, 0.14, 0.11]);

  // 4 articulated tapered pig legs (chubby upper ham/shoulder -> slender shin -> dark cloven hooves!)
  const legSpecs = [
    [-0.22, 0.34, stride], [0.22, 0.34, -stride],
    [-0.24, -0.34, -stride], [0.24, -0.34, stride],
  ];
  for (const [lx, lz, st] of legSpecs) {
    const hipY = 0.44;
    const knee = [lx, 0.24, lz + st * 0.55];
    const ankle = [lx, 0.07, lz + st];
    rig.limb([lx, hipY, lz], knee, 0.115, 0.072, backCol, { segs: 6, em });
    rig.limb(knee, ankle, 0.07, 0.056, shadeRgb(backCol, 0.94), { segs: 6, em });
    rig.limb(ankle, [lx, 0.0, lz + st + 0.02], 0.06, 0.066, hoofCol, { segs: 6 });
  }

  // Smooth plump barrel torso + rounded shoulder hump + curved ham hindquarters
  rig.ell(0, 0.58, 0.0, 0.4, 0.35, 0.58, backCol, { lat: 6, lon: 10, em, belly: bellyCol });
  rig.ell(0, 0.59, -0.34, 0.36, 0.32, 0.3, backCol, { lat: 5, lon: 8, em, belly: bellyCol });
  rig.ell(0, 0.61, 0.34, 0.33, 0.3, 0.28, backCol, { lat: 5, lon: 8, em, belly: bellyCol });

  // Thick muscular neck, rounded pig cheeks/jowls & projecting flat cylindrical snout with 2 dark nostrils!
  const hy = 0.62 - snuffle;
  const hz = 0.68;
  rig.ell(0, hy, hz, 0.27, 0.25, 0.29, backCol, { lat: 5, lon: 9, em, belly: bellyCol });
  rig.ell(0, hy - 0.05, hz + 0.1, 0.24, 0.16, 0.18, bellyCol, { lat: 4, lon: 7, em: em * 0.5 }); // Cute chubby jowls!
  // Snout bridge + flat pink snout disc + 2 nostrils
  rig.limb([0, hy - 0.03, hz + 0.18], [0, hy - 0.05, hz + 0.38], 0.145, 0.12, snoutCol, { segs: 8, em });
  rig.ell(-0.045, hy - 0.045, hz + 0.385, 0.024, 0.032, 0.018, hexRgb('#5c2534'), { lat: 3, lon: 5 });
  rig.ell(0.045, hy - 0.045, hz + 0.385, 0.024, 0.032, 0.018, hexRgb('#5c2534'), { lat: 3, lon: 5 });

  // Large drooping triangular pig ears flopping gently forward over the eyes!
  const earFlop = Math.sin(a.walkPhase * 1.5) * 0.025;
  rig.ell(-0.22, hy + 0.2 + earFlop, hz + 0.05, 0.095, 0.045, 0.16, snoutCol, { lat: 4, lon: 6, ry: -0.45, rxAng: 0.52, em });
  rig.ell(0.22, hy + 0.2 - earFlop, hz + 0.05, 0.095, 0.045, 0.16, snoutCol, { lat: 4, lon: 6, ry: 0.45, rxAng: 0.52, em });

  // Soulful dark pig eyes
  rig.eye(-0.18, hy + 0.075, hz + 0.17, 0.034);
  rig.eye(0.18, hy + 0.075, hz + 0.17, 0.034);

  // Genuine 3-segment helical spiral curly tail!
  rig.limb([0, 0.66, -0.58], [0.07, 0.72, -0.66], 0.036, 0.028, snoutCol, { segs: 5, em });
  rig.limb([0.07, 0.72, -0.66], [-0.04, 0.77, -0.7], 0.028, 0.022, snoutCol, { segs: 5, em });
  rig.limb([-0.04, 0.77, -0.7], [0.03, 0.72, -0.74], 0.022, 0.014, snoutCol, { segs: 5, em });
}

function appendCow3D(mb, a, spec, time) {
  const sc = a.stage >= 2 ? 1.2 : a.stage === 1 ? 1.0 : 0.6;
  const em = a.mutant ? 0.2 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.14 : 0;
  const graze = a.moveState === 'eat' ? 0.42 : 0;
  const headDropZ = a.moveState === 'eat' ? 0.18 : 0;

  // Authentic Dairy Holstein white + rich charcoal patches vs Strawberry Milk Cow Mutant!
  const hideCol = a.mutant ? hexRgb('#fff1f2') : hexRgb('#f4f2ec');
  const bellyCol = a.mutant ? hexRgb('#ffe4e6') : hexRgb('#e3dfd5');
  const patchCol = a.mutant ? hexRgb('#f43f5e') : hexRgb('#1e242b');
  const muzzleCol = a.mutant ? hexRgb('#fda4af') : hexRgb('#e8b4b8');
  const hornCol = hexRgb('#f3e5bd');
  const hoofCol = hexRgb('#262423');

  const rig = makeAnimalRig(mb, a.x, 0, a.z, a.rotY, sc);
  rig.shadow(0.62, 0.96);

  // 4 slender articulated bovine legs (muscular thigh/shoulder -> knee -> slender cannon bone -> dark cloven hooves!)
  const legs = [
    [-0.3, 0.52, stride, true], [0.3, 0.52, -stride, true],
    [-0.32, -0.52, -stride, false], [0.32, -0.52, stride, false],
  ];
  for (const [lx, lz, st, isFront] of legs) {
    const hip = [lx, 0.84, lz];
    const knee = [lx, 0.44, lz + st * 0.5 + (isFront ? 0.02 : -0.04)];
    const fetlock = [lx, 0.09, lz + st];
    const upperCol = !isFront && lx < 0 ? patchCol : hideCol;
    rig.limb(hip, knee, 0.135, 0.082, upperCol, { segs: 6, em });
    rig.limb(knee, fetlock, 0.076, 0.056, hideCol, { segs: 6, em });
    rig.limb(fetlock, [lx, 0.0, lz + st + 0.02], 0.064, 0.074, hoofCol, { segs: 6 });
  }

  // Deep muscular bovine ribcage + broad brisket chest + sculpted rump + hanging throat dewlap!
  rig.ell(0, 1.08, 0.0, 0.47, 0.44, 0.78, hideCol, { lat: 6, lon: 10, em, belly: bellyCol });
  rig.ell(0, 1.12, 0.48, 0.4, 0.39, 0.36, hideCol, { lat: 5, lon: 8, em, belly: bellyCol });
  rig.ell(0, 1.12, -0.52, 0.43, 0.38, 0.36, hideCol, { lat: 5, lon: 8, em, belly: bellyCol });

  // Organic contoured Holstein saddle & flank patches hugging the rounded barrel!
  rig.ell(-0.34, 1.18, 0.14, 0.18, 0.28, 0.34, patchCol, { lat: 4, lon: 7, em });
  rig.ell(0.35, 1.12, -0.22, 0.17, 0.27, 0.36, patchCol, { lat: 4, lon: 7, em });
  rig.ell(0.02, 1.38, -0.08, 0.34, 0.16, 0.36, patchCol, { lat: 4, lon: 7, em });
  rig.ell(-0.22, 1.16, -0.58, 0.24, 0.24, 0.22, patchCol, { lat: 4, lon: 6, em });

  // Plump soft pink dairy udder + 4 distinct teats underneath hindquarters!
  if (a.stage >= 1) {
    rig.ell(0, 0.7, -0.34, 0.23, 0.16, 0.24, muzzleCol, { lat: 4, lon: 7 });
    for (const [tx, tz] of [[-0.09, -0.26], [0.09, -0.26], [-0.08, -0.41], [0.08, -0.41]]) {
      rig.limb([tx, 0.58, tz], [tx, 0.49, tz], 0.026, 0.018, shadeRgb(muzzleCol, 0.9), { segs: 4 });
    }
  }

  // Muscular curved neck + throat dewlap + tapered bovine head & broad moist pink muzzle!
  const hy = 1.24 - graze;
  const hz = 1.02 + headDropZ;
  rig.limb([0, 1.14, 0.56], [0, hy - 0.02, hz - 0.12], 0.28, 0.2, hideCol, { segs: 7, em });
  rig.ell(0, 0.94 - graze * 0.4, 0.76, 0.11, 0.16, 0.22, bellyCol, { lat: 3, lon: 6 }); // Throat dewlap!
  rig.ell(0, hy, hz, 0.24, 0.25, 0.3, hideCol, { lat: 5, lon: 8, em });
  rig.ell(-0.14, hy + 0.05, hz + 0.04, 0.12, 0.14, 0.16, patchCol, { lat: 4, lon: 6, em }); // Facial patch!
  // Broad wet pink muzzle + 2 dark nostrils
  rig.ell(0, hy - 0.1, hz + 0.28, 0.2, 0.14, 0.16, muzzleCol, { lat: 5, lon: 8 });
  rig.ell(-0.08, hy - 0.08, hz + 0.42, 0.032, 0.026, 0.02, hexRgb('#3b2229'), { lat: 3, lon: 5 });
  rig.ell(0.08, hy - 0.08, hz + 0.42, 0.032, 0.026, 0.02, hexRgb('#3b2229'), { lat: 3, lon: 5 });

  // Outward-sweeping ears + gracefully upward-curving 2-segment ivory horns!
  for (const sx of [-1, 1]) {
    rig.ell(sx * 0.31, hy + 0.08, hz - 0.04, 0.14, 0.055, 0.08, sx < 0 ? patchCol : hideCol, { lat: 4, lon: 6, ry: sx * 0.22 });
    if (a.stage >= 1) {
      const hBase = [sx * 0.16, hy + 0.2, hz - 0.04];
      const hMid = [sx * 0.32, hy + 0.3, hz - 0.02];
      const hTip = [sx * 0.28, hy + 0.46, hz + 0.08];
      rig.limb(hBase, hMid, 0.05, 0.036, hornCol, { segs: 5 });
      rig.limb(hMid, hTip, 0.036, 0.012, shadeRgb(hornCol, 0.88), { segs: 5 });
    }
  }
  rig.eye(-0.2, hy + 0.04, hz + 0.15, 0.042);
  rig.eye(0.2, hy + 0.04, hz + 0.15, 0.042);

  // Hanging rope tail + swishing dark fluffy brush tuft!
  const swish = Math.sin(time * 3.4 + a.x) * 0.18;
  const tailMid = [swish * 0.45, 0.86, -0.86];
  const tailTip = [swish, 0.52, -0.9];
  rig.limb([0, 1.18, -0.78], tailMid, 0.042, 0.03, hideCol, { segs: 5 });
  rig.limb(tailMid, tailTip, 0.03, 0.022, hideCol, { segs: 5 });
  rig.ell(tailTip[0], tailTip[1] - 0.06, tailTip[2], 0.065, 0.12, 0.065, patchCol, { lat: 4, lon: 6 });
}

function appendSheep3D(mb, a, spec) {
  const sc = a.stage >= 2 ? 1.22 : a.stage === 1 ? 1.0 : 0.62;
  const em = a.mutant ? 0.3 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.1 : 0;
  const fullWool = Boolean(a.readyProduct || a.stage >= 1);
  const wMul = a.readyProduct ? 1.2 : fullWool ? 1.02 : 0.76;

  // Creamy natural lanolin fleece vs Golden Fleece Mutant!
  const woolCol = a.mutant ? hexRgb('#fef08a') : hexRgb('#f5f0e4');
  const woolShade = a.mutant ? hexRgb('#eab308') : hexRgb('#dfd6c2');
  const faceCol = a.mutant ? hexRgb('#92400e') : hexRgb('#3b322c');
  const hoofCol = hexRgb('#1f1a17');

  const rig = makeAnimalRig(mb, a.x, 0, a.z, a.rotY, sc);
  rig.shadow(0.46 * wMul, 0.64 * wMul);

  // 4 slender dark ovine legs with delicate hooves
  for (const [lx, lz, st] of [[-0.2, 0.3, stride], [0.2, 0.3, -stride], [-0.2, -0.3, -stride], [0.2, -0.3, stride]]) {
    rig.limb([lx, 0.56, lz], [lx, 0.28, lz + st * 0.5], 0.072, 0.052, faceCol, { segs: 6 });
    rig.limb([lx, 0.28, lz + st * 0.5], [lx, 0.05, lz + st], 0.05, 0.042, faceCol, { segs: 6 });
    rig.limb([lx, 0.05, lz + st], [lx, 0.0, lz + st + 0.015], 0.046, 0.052, hoofCol, { segs: 5 });
  }

  // Organic multi-puff Merino wool fleece cloud (10 overlapping smooth wool puffs!)
  rig.ell(0, 0.76, 0.0, 0.4 * wMul, 0.35 * wMul, 0.54 * wMul, woolCol, { lat: 5, lon: 9, em, belly: woolShade });
  const puffs = [
    [0, 0.96, 0.18, 0.28, 0.22, 0.28], [0, 0.95, -0.18, 0.29, 0.23, 0.3],
    [-0.26, 0.82, 0.16, 0.22, 0.23, 0.26], [0.26, 0.82, 0.16, 0.22, 0.23, 0.26],
    [-0.26, 0.8, -0.18, 0.22, 0.23, 0.26], [0.26, 0.8, -0.18, 0.22, 0.23, 0.26],
    [0, 0.76, 0.42, 0.28, 0.26, 0.22], [0, 0.74, -0.44, 0.26, 0.24, 0.22],
  ];
  for (const [px, py, pz, rx, ry, rz] of puffs) {
    rig.ell(px * wMul, py, pz * wMul, rx * wMul, ry * wMul, rz * wMul, woolCol, { lat: 4, lon: 7, em, belly: woolShade });
  }
  // Cute stubby wool tail
  rig.ell(0, 0.74, -0.58 * wMul, 0.1, 0.14, 0.1, woolCol, { lat: 3, lon: 6, em });

  // Tapered smooth warm charcoal sheep face + fluffy wool crown cap + drooping ears!
  const hy = 0.88;
  const hz = 0.64;
  rig.ell(0, hy, hz, 0.18, 0.18, 0.25, faceCol, { lat: 5, lon: 8 });
  rig.ell(0, hy - 0.05, hz + 0.18, 0.115, 0.1, 0.13, shadeRgb(faceCol, 1.15), { lat: 4, lon: 7 });
  rig.ell(0, hy + 0.17, hz - 0.04, 0.19, 0.12, 0.18, woolCol, { lat: 4, lon: 7, em }); // Fluffy wool forehead cap!
  rig.ell(-0.22, hy + 0.04, hz - 0.04, 0.12, 0.048, 0.075, faceCol, { lat: 3, lon: 6, ry: -0.3, rxAng: 0.25 });
  rig.ell(0.22, hy + 0.04, hz - 0.04, 0.12, 0.048, 0.075, faceCol, { lat: 3, lon: 6, ry: 0.3, rxAng: 0.25 });
  rig.eye(-0.14, hy + 0.04, hz + 0.1, 0.033);
  rig.eye(0.14, hy + 0.04, hz + 0.1, 0.033);
}

function appendGoat3D(mb, a, spec) {
  const sc = a.stage >= 2 ? 1.22 : a.stage === 1 ? 1.0 : 0.64;
  const em = a.mutant ? 0.28 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.12 : 0;

  // Authentic Alpine Mountain Goat cream-sand + dark chocolate dorsal stripe & stockings vs Arctic Snow Goat!
  const coatCol = a.mutant ? hexRgb('#e0f2fe') : hexRgb('#dfd5c3');
  const bellyCol = a.mutant ? hexRgb('#f8fafc') : hexRgb('#f2ece1');
  const markCol = a.mutant ? hexRgb('#38bdf8') : hexRgb('#4e4138');
  const hornCol = a.mutant ? hexRgb('#bae6fd') : hexRgb('#6e6258');
  const hoofCol = hexRgb('#1f1a17');

  const rig = makeAnimalRig(mb, a.x, 0, a.z, a.rotY, sc);
  rig.shadow(0.38, 0.62);

  // 4 agile slender legs with dark alpine lower stockings & hooves
  for (const [lx, lz, st] of [[-0.19, 0.34, stride], [0.19, 0.34, -stride], [-0.2, -0.34, -stride], [0.2, -0.34, stride]]) {
    rig.limb([lx, 0.66, lz], [lx, 0.34, lz + st * 0.5], 0.085, 0.055, coatCol, { segs: 6, em });
    rig.limb([lx, 0.34, lz + st * 0.5], [lx, 0.06, lz + st], 0.052, 0.04, markCol, { segs: 6, em });
    rig.limb([lx, 0.06, lz + st], [lx, 0.0, lz + st + 0.015], 0.045, 0.05, hoofCol, { segs: 5 });
  }

  // Lean athletic torso + subtle dark spine stripe + cheeky upturned goat tail
  rig.ell(0, 0.78, 0.0, 0.3, 0.29, 0.54, coatCol, { lat: 5, lon: 9, em, belly: bellyCol });
  rig.ell(0, 1.03, 0.0, 0.09, 0.06, 0.42, markCol, { lat: 3, lon: 6, em });
  rig.limb([0, 0.88, -0.48], [0, 1.06, -0.62], 0.055, 0.028, markCol, { segs: 5, em });

  // Upright slender neck + alert wedge goat head + signature chin goatee beard!
  rig.limb([0, 0.84, 0.38], [0, 1.12, 0.58], 0.16, 0.125, coatCol, { segs: 6, em });
  rig.ell(0, 1.16, 0.66, 0.16, 0.16, 0.24, coatCol, { lat: 5, lon: 8, em, belly: bellyCol });
  rig.ell(0, 1.1, 0.84, 0.1, 0.095, 0.13, bellyCol, { lat: 4, lon: 7, em });
  rig.limb([0, 1.03, 0.82], [0, 0.84, 0.86], 0.06, 0.015, markCol, { segs: 5 }); // Signature goatee beard!

  // Horizontal alert ears + graceful 3-segment backward-arching ridged mountain horns!
  for (const sx of [-1, 1]) {
    rig.ell(sx * 0.22, 1.2, 0.58, 0.11, 0.042, 0.065, coatCol, { lat: 3, lon: 6, ry: sx * 0.25 });
    const h0 = [sx * 0.08, 1.28, 0.58];
    const h1 = [sx * 0.14, 1.46, 0.5];
    const h2 = [sx * 0.18, 1.56, 0.34];
    const h3 = [sx * 0.21, 1.54, 0.2];
    rig.limb(h0, h1, 0.044, 0.036, hornCol, { segs: 5 });
    rig.limb(h1, h2, 0.036, 0.025, shadeRgb(hornCol, 0.92), { segs: 5 });
    rig.limb(h2, h3, 0.025, 0.01, shadeRgb(hornCol, 0.85), { segs: 5 });
  }
  rig.eye(-0.135, 1.19, 0.74, 0.033);
  rig.eye(0.135, 1.19, 0.74, 0.033);
}

function appendBeehive3D(mb, a, spec, time) {
  const hiveCol = hexRgb(a.mutant ? spec.mutantHex : '#e6b13c');
  const woodCol = hexRgb('#784516');
  const roofCol = hexRgb('#5c3310');
  const ready = Boolean(a.readyProduct);
  mb.addContactShadow(a.x, 0.035, a.z, 0.65, 0.65, 0, 10, [0.1, 0.2, 0.1]);

  // Slatted cedar Langstroth beehive on legs with entrance landing board & pitched tin/wood roof
  mb.addBox(a.x - 0.34, 0.22, a.z, 0.1, 0.44, 0.68, woodCol);
  mb.addBox(a.x + 0.34, 0.22, a.z, 0.1, 0.44, 0.68, woodCol);
  mb.addBox(a.x, 0.44, a.z + 0.46, 0.72, 0.06, 0.2, woodCol); // Entrance landing board
  mb.addBox(a.x, 0.68, a.z, 0.88, 0.44, 0.88, hiveCol, 0, a.mutant ? 0.32 : 0);
  mb.addBox(a.x, 0.94, a.z, 0.92, 0.06, 0.92, woodCol); // Divider trim
  mb.addBox(a.x, 1.16, a.z, 0.84, 0.38, 0.84, shadeRgb(hiveCol, 0.94), 0, a.mutant ? 0.32 : 0);
  mb.addBox(a.x, 0.5, a.z + 0.45, 0.42, 0.08, 0.04, hexRgb('#1c1108')); // Dark hive entrance slot
  mb.addGableRoof(a.x, 1.35, a.z, 1.06, 0.34, 1.06, roofCol);

  // Glistening golden honeycomb drips at hive entrance when ready!
  if (ready) {
    mb.addEllipsoid(a.x, 0.52, a.z + 0.48, 0.14, 0.11, 0.06, 4, 7, hexRgb('#facc15'), 0, 0.85);
    mb.addEllipsoid(a.x + 0.12, 0.44, a.z + 0.47, 0.07, 0.09, 0.05, 3, 6, hexRgb('#fde047'), 0, 0.85);
  }

  // 5 lifelike sculpted 3D striped honeybees buzzing in lively figure-8 orbits!
  for (let i = 0; i < 5; i++) {
    const ang = time * (2.4 + i * 0.38) + i * 1.25 + a.x;
    const rad = 0.68 + (i % 2) * 0.28;
    const bx = a.x + Math.cos(ang) * rad;
    const by = 1.08 + Math.sin(ang * 2.1) * 0.32;
    const bz = a.z + Math.sin(ang) * rad;
    const dirY = -ang;
    const flutter = Math.sin(time * 42 + i * 2) * 0.06;

    // Striped yellow-amber abdomen + dark band + fuzzy thorax + 2 fluttering translucent wings!
    mb.addEllipsoid(bx, by, bz, 0.065, 0.06, 0.1, hexRgb('#f59e0b'), dirY, 0.42);
    mb.addEllipsoid(bx, by, bz, 0.068, 0.062, 0.036, hexRgb('#18181b'), dirY, 0.1);
    const wL = rotPt(bx, by + 0.065, bz, -0.09, flutter, 0, dirY);
    const wR = rotPt(bx, by + 0.065, bz, 0.09, flutter, 0, dirY);
    mb.addEllipsoid(wL[0], wL[1], wL[2], 0.085, 0.015, 0.048, hexRgb('#e0f2fe'), dirY, 0.55);
    mb.addEllipsoid(wR[0], wR[1], wR[2], 0.085, 0.015, 0.048, hexRgb('#e0f2fe'), dirY, 0.55);
  }
}

// ============================================================================
// DYNAMIC 3D CROP PLOT BUILDER (16 RAISED SOIL BEDS WITH SCULPTED LIFELIKE CROPS!)
// ============================================================================
function appendCropPlot3D(mb, plot, unlocked, time) {
  if (!unlocked) return;
  const soilCol = plot.watered ? hexRgb('#4a3120') : hexRgb('#876240');
  const furrowCol = plot.watered ? hexRgb('#3b2517') : hexRgb('#735234');
  mb.addBox(plot.x, 0.13, plot.z, 1.94, 0.2, 1.84, soilCol);
  // Subtle raised tilled soil furrows for realistic garden texture
  mb.addBox(plot.x, 0.24, plot.z - 0.44, 1.72, 0.06, 0.36, furrowCol);
  mb.addBox(plot.x, 0.24, plot.z + 0.44, 1.72, 0.06, 0.36, furrowCol);

  if (!plot.cropId) return;
  const crop = FARM_CROP_BY_ID[plot.cropId];
  if (!crop) return;

  const pct = Math.min(1, (plot.growthSec || 0) / Math.max(1, crop.growSec));
  const ripe = pct >= 1;
  const sway = Math.sin(time * 2.2 + plot.x * 1.1 + plot.z) * 0.06 * pct;
  const leafCol = hexRgb(crop.leafHex);
  const fruitCol = hexRgb(crop.colorHex);
  const em = ripe ? 0.34 : 0;

  // 4 sculpted organic plant clusters per raised bed!
  for (const [ox, oz] of [[-0.48, -0.44], [0.48, -0.44], [-0.48, 0.44], [0.48, 0.44]]) {
    const px = plot.x + ox;
    const pz = plot.z + oz;
    if (pct < 0.22) {
      // Tender twin green cotyledon sprout
      mb.addLimb([px, 0.24, pz], [px, 0.42, pz], 0.03, 0.02, 4, hexRgb('#4ade80'));
      mb.addEllipsoid(px - 0.08, 0.42, pz, 0.08, 0.03, 0.045, 3, 5, hexRgb('#4ade80'));
      mb.addEllipsoid(px + 0.08, 0.42, pz, 0.08, 0.03, 0.045, 3, 5, hexRgb('#4ade80'));
    } else if (crop.id === 'crop_wheat') {
      const h = 0.38 + pct * 0.78;
      const stalkCol = mixRgb(leafCol, fruitCol, pct * 0.85);
      // 3 gracefully arching golden wheat stalks + plump grain heads!
      for (const [dx, dz] of [[-0.1, -0.06], [0.1, 0.04], [0, 0.08]]) {
        const tx = px + dx + sway * 1.3;
        const tz = pz + dz;
        mb.addLimb([px + dx * 0.5, 0.24, pz + dz * 0.5], [tx, 0.24 + h, tz], 0.035, 0.02, 5, stalkCol, em * 0.4);
        if (pct >= 0.65) {
          mb.addEllipsoid(tx + sway * 0.5, 0.26 + h, tz, 0.07, 0.17, 0.07, 4, 6, fruitCol, 0.3, em, 0.25);
        }
      }
    } else if (crop.id === 'crop_corn') {
      const h = 0.48 + pct * 1.12;
      mb.addLimb([px, 0.24, pz], [px + sway, 0.24 + h, pz], 0.075, 0.045, 6, leafCol);
      // Sweeping corn side blades
      mb.addLimb([px + sway * 0.4, 0.24 + h * 0.45, pz], [px + sway * 0.4 - 0.32, 0.24 + h * 0.58, pz + 0.14], 0.05, 0.012, 4, leafCol);
      mb.addLimb([px + sway * 0.5, 0.24 + h * 0.62, pz], [px + sway * 0.5 + 0.32, 0.24 + h * 0.74, pz - 0.12], 0.05, 0.012, 4, leafCol);
      if (pct >= 0.62) {
        // Plump golden corn cob + silky golden tassel on top!
        mb.addEllipsoid(px + sway * 0.6 + 0.12, 0.24 + h * 0.56, pz + 0.06, 0.085, 0.2, 0.085, 4, 7, fruitCol, 0, em, -0.2);
        mb.addEllipsoid(px + sway, 0.32 + h, pz, 0.09, 0.14, 0.09, hexRgb('#fde047'), 0, em * 0.6);
      }
    } else if (crop.id === 'crop_grass') {
      const h = 0.34 + pct * 0.82;
      const gCol = mixRgb(leafCol, fruitCol, pct * 0.55);
      // Lush outward-fanning elephant grass blades!
      for (const [dx, dz] of [[-0.22, -0.18], [0.22, -0.16], [-0.2, 0.2], [0.2, 0.18], [0, 0]]) {
        mb.addLimb([px, 0.24, pz], [px + dx + sway, 0.24 + h * (dx === 0 ? 1.05 : 0.88), pz + dz], 0.065, 0.015, 4, gCol, em * 0.35);
      }
    } else if (crop.id === 'crop_carrot') {
      const h = 0.24 + pct * 0.44;
      // Plump orange carrot shoulder peeking out of soil + feathery arching fern stems!
      mb.addEllipsoid(px, 0.27, pz, 0.14 * pct + 0.04, 0.12 * pct + 0.04, 0.14 * pct + 0.04, fruitCol, 0, em);
      for (const [dx, dz] of [[-0.18, -0.12], [0.18, -0.1], [0, 0.18]]) {
        mb.addLimb([px, 0.3, pz], [px + dx + sway, 0.32 + h, pz + dz], 0.04, 0.014, 4, leafCol);
        mb.addEllipsoid(px + dx + sway, 0.32 + h, pz + dz, 0.09, 0.055, 0.09, shadeRgb(leafCol, 1.1), 0, 0);
      }
    } else if (crop.id === 'crop_strawberry') {
      const s = 0.2 + pct * 0.2;
      // Rounded multi-puff green berry bush studded with glossy crimson strawberries & white blossoms!
      mb.addEllipsoid(px, 0.3 + s * 0.7, pz, s * 1.15, s * 0.8, s * 1.15, leafCol, 0, 0, 0, shadeRgb(leafCol, 0.8));
      mb.addEllipsoid(px + 0.12, 0.34 + s * 0.85, pz - 0.08, s * 0.75, s * 0.65, s * 0.75, shadeRgb(leafCol, 1.12));
      if (pct >= 0.5) {
        mb.addEllipsoid(px + 0.22, 0.32 + s * 0.55, pz + 0.16, 0.09, 0.11, 0.09, fruitCol, 0, em);
        mb.addEllipsoid(px - 0.2, 0.32 + s * 0.5, pz + 0.14, 0.085, 0.1, 0.085, fruitCol, 0, em);
        mb.addEllipsoid(px, 0.38 + s * 0.95, pz - 0.16, 0.07, 0.07, 0.07, hexRgb('#ffffff'), 0, 0.25);
      }
    }
  }
}

function appendGardenSprinklers3D(mb, gardenLv, time) {
  if (gardenLv < 3) return;
  const spots = gardenLv >= 4
    ? [[-2.8, 4.45], [2.8, 4.45], [-2.8, 9.85], [2.8, 9.85]]
    : [[-2.8, 5.8], [0, 5.8], [2.8, 5.8]];
  const dropCol = hexRgb('#7dd3fc');
  const armCol = gardenLv >= 4 ? hexRgb('#f59e0b') : hexRgb('#cbd5e1');
  for (let sIdx = 0; sIdx < spots.length; sIdx++) {
    const [sx, sz] = spots[sIdx];
    const spin = time * 3.4 + sIdx * 1.1;
    // Rotating metallic sprinkler head
    mb.addBox(sx, 0.76, sz, 0.5, 0.06, 0.06, armCol, spin);
    // Shimmering parabolic 3D water spray droplets!
    for (let arm = 0; arm < 2; arm++) {
      const a = spin + arm * Math.PI;
      for (let d = 1; d <= 3; d++) {
        const phase = ((time * 2.4 + d * 0.33 + sIdx * 0.2) % 1);
        const rad = 0.22 + phase * 1.35;
        const dy = 0.78 + Math.sin(phase * Math.PI) * 0.65 - phase * 0.35;
        mb.addEllipsoid(sx + Math.cos(a) * rad, Math.max(0.28, dy), sz + Math.sin(a) * rad, 0.065, 0.065, 0.065, dropCol, 0, 0.65);
      }
    }
  }
}

function appendCourtyardFountainJets3D(mb, houseLv, time) {
  if (houseLv < 3) return;
  const topY = houseLv >= 4 ? 2.85 : 1.78;
  const jetCol = hexRgb('#bae6fd');
  // Sparkling central rising crown + 6 arching water ribbons splashing into basin!
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + time * 0.35;
    for (let k = 0; k < 3; k++) {
      const f = ((time * 1.65 + k * 0.33 + i * 0.08) % 1);
      const r = 0.06 + f * (houseLv >= 4 ? 1.35 : 1.05);
      const y = topY + Math.sin(f * Math.PI) * (houseLv >= 4 ? 0.95 : 0.65) - f * (topY - 0.55);
      mb.addEllipsoid(Math.cos(a) * r, Math.max(0.55, y), -5.8 + Math.sin(a) * r, 0.085, 0.095, 0.085, jetCol, 0, 0.72);
    }
  }
}

function appendHerdDog3D(mb, time) {
  const ang = time * 0.42;
  const rx = Math.cos(ang) * 7.8;
  const rz = Math.sin(ang * 2) * 4.5 - 1.0;
  const dx = -Math.sin(ang) * 7.8;
  const dz = Math.cos(ang * 2) * 9.0;
  const rotY = Math.atan2(dx, dz);
  const hop = Math.abs(Math.sin(time * 7.5)) * 0.1;
  const stride = Math.sin(time * 10.5) * 0.15;
  const black = hexRgb('#1f2630');
  const white = hexRgb('#f5f7fa');
  const tan = hexRgb('#c97a2b');

  const rig = makeAnimalRig(mb, rx, hop, rz, rotY, 1.0);
  rig.shadow(0.32, 0.52);

  // Articulated running Border Collie legs with snowy white paws!
  for (const [lx, lz, st] of [[-0.14, 0.25, stride], [0.14, 0.25, -stride], [-0.14, -0.25, -stride], [0.14, -0.25, stride]]) {
    rig.limb([lx, 0.44, lz], [lx, 0.22, lz + st * 0.5], 0.062, 0.044, black, { segs: 5 });
    rig.limb([lx, 0.22, lz + st * 0.5], [lx, 0.02, lz + st], 0.044, 0.038, white, { segs: 5 });
  }
  // Sleek athletic canine torso + fluffy white collie chest ruff!
  rig.ell(0, 0.48, 0, 0.21, 0.19, 0.42, black, { lat: 5, lon: 8, belly: white });
  rig.ell(0, 0.5, 0.28, 0.2, 0.2, 0.18, white, { lat: 4, lon: 7 });
  // Head, tapered collie muzzle, wet black nose, semi-pricked ears & sweeping white-tipped tail!
  rig.ell(0, 0.68, 0.44, 0.15, 0.14, 0.18, black, { lat: 4, lon: 7 });
  rig.ell(0, 0.64, 0.59, 0.085, 0.072, 0.13, white, { lat: 4, lon: 6 });
  rig.ell(0, 0.66, 0.71, 0.036, 0.028, 0.026, hexRgb('#090d14'), { lat: 3, lon: 5 });
  rig.ell(-0.11, 0.81, 0.4, 0.045, 0.09, 0.06, black, { lat: 3, lon: 5, ry: -0.2 });
  rig.ell(0.11, 0.81, 0.4, 0.045, 0.09, 0.06, black, { lat: 3, lon: 5, ry: 0.2 });
  rig.ell(-0.08, 0.67, 0.52, 0.04, 0.035, 0.05, tan, { lat: 3, lon: 5 });
  rig.ell(0.08, 0.67, 0.52, 0.04, 0.035, 0.05, tan, { lat: 3, lon: 5 });
  rig.eye(-0.11, 0.71, 0.53, 0.026);
  rig.eye(0.11, 0.71, 0.53, 0.026);
  const wag = Math.sin(time * 12) * 0.12;
  rig.limb([0, 0.54, -0.38], [wag * 0.5, 0.62, -0.58], 0.052, 0.042, black, { segs: 5 });
  rig.limb([wag * 0.5, 0.62, -0.58], [wag, 0.7, -0.74], 0.042, 0.02, white, { segs: 5 });
}

function appendWindmillBlades3D(mb, time) {
  const cx = -19;
  const cy = 6.7;
  const cz = -20.2;
  const hubCol = hexRgb('#5c3a21');
  const sailCol = hexRgb('#fef3c7');
  mb.addBox(cx, cy, cz, 0.45, 0.45, 0.55, hubCol);
  const spin = time * 1.15;
  for (let i = 0; i < 4; i++) {
    const a = spin + (i * Math.PI) / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Construct rotated blade quad in XY plane right in front of tower
    const p0 = [cx + ca * 0.25 - sa * 0.2, cy + sa * 0.25 + ca * 0.2, cz + 0.16];
    const p1 = [cx + ca * 3.8 - sa * 0.48, cy + sa * 3.8 + ca * 0.48, cz + 0.16];
    const p2 = [cx + ca * 3.8 + sa * 0.22, cy + sa * 3.8 - ca * 0.22, cz + 0.16];
    const p3 = [cx + ca * 0.25 + sa * 0.1, cy + sa * 0.25 - ca * 0.1, cz + 0.16];
    mb.addQuad(p0, p1, p2, p3, sailCol);
    mb.addQuad(p3, p2, p1, p0, shadeRgb(sailCol, 0.9));
  }
}

/**
 * Builds all dynamic 3D actors inside the Farm World each frame:
 * Player Farmer, 7 Livestock Species, 12 Growing Crops, Herd Dog, Windmill Blades & Selection Ring!
 */
export function buildFarmDynamicMesh({ farm, player, wardrobe, time, selectedTarget = null, rainIntensity = 0 }) {
  const mb = new MeshBuilder();
  if (!farm) return mb.toFloat32Array();

  // 1) Player 3D Farmer (reuses exact owned wardrobe hats/jackets/glasses/backpacks!)
  if (player) {
    appendAngler3D(mb, {
      x: player.x || 0,
      y: 0.04,
      z: player.z || 0,
      rotY: (player.rotY || 0) + Math.PI, // appendAngler3D faces -Z at rotY=0; flip to align with +Z movement!
      seated: false,
      lean: 0,
      walkPhase: player.walkPhase || 0,
      moving: Boolean(player.moving),
      hooksetArc: 0,
      wardrobe: wardrobe || {},
      zoneId: 'calm_lake',
      rainIntensity,
    });
  }

  // 2) 12 Dynamic 3D Crop Plots
  const unlockedPlots = getUnlockedPlotCount(farm);
  for (let i = 0; i < (farm.plots || []).length; i++) {
    appendCropPlot3D(mb, farm.plots[i], i < unlockedPlots, time);
  }

  // 3) All 7 Livestock & Apiary Species in 3D!
  for (const a of farm.animals || []) {
    const spec = FARM_ANIMAL_BY_ID[a.speciesId];
    if (!spec) continue;
    if (a.speciesId === 'chicken') appendChicken3D(mb, a, spec, time);
    else if (a.speciesId === 'duck') appendDuck3D(mb, a, spec, time);
    else if (a.speciesId === 'pig') appendPig3D(mb, a, spec);
    else if (a.speciesId === 'cow') appendCow3D(mb, a, spec, time);
    else if (a.speciesId === 'sheep') appendSheep3D(mb, a, spec);
    else if (a.speciesId === 'goat') appendGoat3D(mb, a, spec);
    else if (a.speciesId === 'bee') appendBeehive3D(mb, a, spec, time);
  }

  // 4) Animated 3D Sprinklers (Garden Lv3+), Courtyard Fountain Jets (House Lv3+), Herd Dog & Windmill Sails!
  appendGardenSprinklers3D(mb, farm.buildings?.garden || 1, time);
  appendCourtyardFountainJets3D(mb, farm.buildings?.house || 1, time);
  if (farm.automations?.herd_dog) {
    appendHerdDog3D(mb, time);
  }
  if (farm.automations?.windmill) {
    appendWindmillBlades3D(mb, time);
  }

  // 5) Glowing Golden Selection Ring around selected 3D animal or crop plot
  if (selectedTarget && Number.isFinite(selectedTarget.x) && Number.isFinite(selectedTarget.z)) {
    const pulse = 1 + Math.sin(time * 5.2) * 0.08;
    const rad = (selectedTarget.kind === 'plot' ? 1.25 : 0.95) * pulse;
    const ringCol = hexRgb('#fde047');
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const rIn = rad * 0.86;
      mb.addQuad(
        [selectedTarget.x + Math.cos(a0) * rIn, 0.09, selectedTarget.z + Math.sin(a0) * rIn],
        [selectedTarget.x + Math.cos(a0) * rad, 0.09, selectedTarget.z + Math.sin(a0) * rad],
        [selectedTarget.x + Math.cos(a1) * rad, 0.09, selectedTarget.z + Math.sin(a1) * rad],
        [selectedTarget.x + Math.cos(a1) * rIn, 0.09, selectedTarget.z + Math.sin(a1) * rIn],
        ringCol,
        0.9
      );
    }
  }

  return mb.toFloat32Array();
}
