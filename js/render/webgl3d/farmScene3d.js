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
  return `${season}|c${b.coop || 1}|p${b.pigsty || 1}|b${b.barn || 1}|g${b.garden || 1}|a${b.apiary || 1}|w${a.windmill ? 1 : 0}|f${a.auto_feeder ? 1 : 0}`;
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
  // 2) FARMHOUSE (North Center: x = 0, z = -22)
  // -------------------------------------------------------------------------
  mb.addBox(0, 0.25, -22, 9.2, 0.5, 6.8, hexRgb('#7b8794')); // Stone foundation
  mb.addBox(0, 2.3, -22, 8.4, 3.6, 5.8, creamWall); // Timber farmhouse walls
  mb.addGableRoof(0, 4.1, -22, 9.4, 2.7, 6.8, roofTerra);
  // Porch deck + support posts + steps
  mb.addBox(0, 0.35, -18.2, 6.2, 0.25, 2.2, woodMid);
  mb.addBox(-2.6, 1.85, -17.3, 0.22, 2.9, 0.22, whiteTrim);
  mb.addBox(2.6, 1.85, -17.3, 0.22, 2.9, 0.22, whiteTrim);
  mb.addBox(0, 3.3, -18.1, 6.5, 0.22, 2.4, roofTerra);
  // Front wooden door & warm glowing windows
  mb.addBox(0, 1.6, -19.05, 1.35, 2.35, 0.14, woodDark);
  mb.addBox(-2.35, 2.3, -19.05, 1.35, 1.15, 0.14, windowGlow, 0, 0.65);
  mb.addBox(2.35, 2.3, -19.05, 1.35, 1.15, 0.14, windowGlow, 0, 0.65);
  // Brick chimney
  mb.addBox(2.6, 5.4, -22.8, 0.95, 2.4, 0.95, hexRgb('#8f4638'));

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
  // 7) CENTER-SOUTH: 12 RAISED 3D GARDEN BEDS (Lv 1 = 4, Lv 2 = 8, Lv 3 = 12)
  // -------------------------------------------------------------------------
  const unlockedPlots = getUnlockedPlotCount(farm);
  for (let i = 0; i < FARM_PLOT_COORDS.length; i++) {
    const p = FARM_PLOT_COORDS[i];
    const isUnlocked = i < unlockedPlots;
    if (isUnlocked) {
      // Wooden raised garden frame
      mb.addBox(p.x, 0.13, p.z - 0.98, 2.2, 0.26, 0.14, woodMid);
      mb.addBox(p.x, 0.13, p.z + 0.98, 2.2, 0.26, 0.14, woodMid);
      mb.addBox(p.x - 1.03, 0.13, p.z, 0.14, 0.26, 2.0, woodMid);
      mb.addBox(p.x + 1.03, 0.13, p.z, 0.14, 0.26, 2.0, woodMid);
    } else {
      // Locked meadow plot marker stake
      mb.addBox(p.x, 0.04, p.z, 1.9, 0.04, 1.7, shadeRgb(pal.grassAlt, 0.92));
      mb.addBox(p.x, 0.35, p.z, 0.12, 0.7, 0.12, woodDark);
    }
  }
  // Garden watering well / barrel
  mb.addCylinder(-6.2, 0, 4.2, 0.45, 0.48, 0.82, 8, woodDark);
  mb.addCylinder(-6.2, 0.78, 4.2, 0.38, 0.38, 0.06, 8, pal.water, 0.1);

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
// 7 SCULPTED 3D ANIMAL SPECIES BUILDERS
// ============================================================================
function appendChicken3D(mb, a, spec, time) {
  const sc = a.stage >= 2 ? 1.24 : a.stage === 1 ? 1.0 : 0.66;
  const bodyCol = hexRgb(a.mutant ? spec.mutantHex : spec.bodyHex);
  const accCol = hexRgb(a.mutant ? spec.mutantAccent : spec.accentHex);
  const em = a.mutant ? 0.35 : 0;
  const peck = a.moveState === 'eat' ? Math.abs(Math.sin(a.walkPhase * 2.2)) * 0.22 : 0;
  const hop = a.moveState === 'walk' ? Math.abs(Math.sin(a.walkPhase)) * 0.08 : 0;

  const box = (lx, ly, lz, sx, sy, sz, col, r = 0, e = em) => {
    const p = rotPt(a.x, hop, a.z, lx * sc, ly * sc, lz * sc, a.rotY);
    mb.addBox(p[0], p[1], p[2], sx * sc, sy * sc, sz * sc, col, a.rotY + r, e);
  };
  // Legs
  box(-0.11, 0.14, 0, 0.06, 0.28, 0.06, hexRgb('#f59e0b'));
  box(0.11, 0.14, 0, 0.06, 0.28, 0.06, hexRgb('#f59e0b'));
  // Plump body & side wings
  box(0, 0.42, 0, 0.46, 0.38, 0.56, bodyCol);
  box(-0.26, 0.44, -0.02, 0.08, 0.24, 0.38, shadeRgb(bodyCol, 0.92));
  box(0.26, 0.44, -0.02, 0.08, 0.24, 0.38, shadeRgb(bodyCol, 0.92));
  // Tail feathers
  box(0, 0.62, -0.32, 0.18, 0.28, 0.18, a.mutant ? accCol : shadeRgb(bodyCol, 0.88));
  // Head, red comb, wattle & yellow beak (facing +Z local!)
  box(0, 0.72 - peck, 0.28, 0.24, 0.24, 0.24, bodyCol);
  box(0, 0.88 - peck, 0.28, 0.07, 0.14, 0.22, accCol, 0, a.mutant ? 0.55 : 0); // Red comb!
  box(0, 0.7 - peck, 0.44, 0.1, 0.09, 0.16, hexRgb('#f59e0b')); // Yellow beak!
  box(-0.125, 0.75 - peck, 0.34, 0.03, 0.05, 0.05, hexRgb('#111827'), 0, 0);
  box(0.125, 0.75 - peck, 0.34, 0.03, 0.05, 0.05, hexRgb('#111827'), 0, 0);
}

function appendDuck3D(mb, a, spec, time) {
  const sc = a.stage >= 2 ? 1.24 : a.stage === 1 ? 1.0 : 0.68;
  const bodyCol = hexRgb(a.mutant ? spec.mutantHex : spec.bodyHex);
  const headCol = hexRgb(a.mutant ? spec.mutantAccent : spec.accentHex);
  const em = a.mutant ? 0.3 : 0;
  const bob = Math.sin(time * 2.8 + a.x) * 0.05 + 0.08;

  const box = (lx, ly, lz, sx, sy, sz, col, e = em) => {
    const p = rotPt(a.x, bob, a.z, lx * sc, ly * sc, lz * sc, a.rotY);
    mb.addBox(p[0], p[1], p[2], sx * sc, sy * sc, sz * sc, col, a.rotY, e);
  };
  box(0, 0.28, 0, 0.52, 0.34, 0.74, bodyCol);
  box(0, 0.42, -0.38, 0.2, 0.16, 0.18, shadeRgb(bodyCol, 0.9));
  // Neck & Emerald/Swan Head
  const neckH = a.mutant ? 0.42 : 0.26;
  box(0, 0.48 + neckH * 0.35, 0.3, 0.18, neckH, 0.18, headCol);
  box(0, 0.54 + neckH * 0.72, 0.34, 0.26, 0.24, 0.26, headCol);
  // Broad orange duck bill
  box(0, 0.48 + neckH * 0.68, 0.55, 0.2, 0.08, 0.24, hexRgb('#f97316'), 0);
  box(-0.135, 0.56 + neckH * 0.72, 0.39, 0.03, 0.05, 0.05, hexRgb('#0f172a'), 0);
  box(0.135, 0.56 + neckH * 0.72, 0.39, 0.03, 0.05, 0.05, hexRgb('#0f172a'), 0);
}

function appendPig3D(mb, a, spec) {
  const sc = a.stage >= 2 ? 1.25 : a.stage === 1 ? 1.0 : 0.64;
  const bodyCol = hexRgb(a.mutant ? spec.mutantHex : spec.bodyHex);
  const snoutCol = hexRgb(a.mutant ? spec.mutantAccent : spec.accentHex);
  const em = a.mutant ? 0.35 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.1 : 0;
  const snuffle = a.moveState === 'eat' ? Math.abs(Math.sin(a.walkPhase * 2)) * 0.14 : 0;

  const box = (lx, ly, lz, sx, sy, sz, col, e = em) => {
    const p = rotPt(a.x, 0, a.z, lx * sc, ly * sc, lz * sc, a.rotY);
    mb.addBox(p[0], p[1], p[2], sx * sc, sy * sc, sz * sc, col, a.rotY, e);
  };
  // 4 chunky trotters
  box(-0.24, 0.2, 0.32 + stride, 0.18, 0.4, 0.18, shadeRgb(bodyCol, 0.88));
  box(0.24, 0.2, 0.32 - stride, 0.18, 0.4, 0.18, shadeRgb(bodyCol, 0.88));
  box(-0.24, 0.2, -0.32 - stride, 0.18, 0.4, 0.18, shadeRgb(bodyCol, 0.88));
  box(0.24, 0.2, -0.32 + stride, 0.18, 0.4, 0.18, shadeRgb(bodyCol, 0.88));
  // Plump round pig body
  box(0, 0.62, 0, 0.76, 0.62, 1.08, bodyCol);
  // Head, floppy ears, flat snout & curly tail!
  box(0, 0.72 - snuffle, 0.66, 0.52, 0.48, 0.48, bodyCol);
  box(0, 0.64 - snuffle, 0.94, 0.3, 0.22, 0.16, snoutCol);
  box(-0.26, 0.94 - snuffle, 0.62, 0.16, 0.18, 0.14, shadeRgb(snoutCol, 0.92));
  box(0.26, 0.94 - snuffle, 0.62, 0.16, 0.18, 0.14, shadeRgb(snoutCol, 0.92));
  box(-0.16, 0.78 - snuffle, 0.9, 0.06, 0.06, 0.04, hexRgb('#111827'), 0);
  box(0.16, 0.78 - snuffle, 0.9, 0.06, 0.06, 0.04, hexRgb('#111827'), 0);
  box(0, 0.76, -0.58, 0.12, 0.14, 0.12, snoutCol);
}

function appendCow3D(mb, a, spec, time) {
  const sc = a.stage >= 2 ? 1.22 : a.stage === 1 ? 1.0 : 0.62;
  const bodyCol = hexRgb(a.mutant ? spec.mutantHex : spec.bodyHex);
  const spotCol = hexRgb(a.mutant ? spec.mutantAccent : spec.accentHex);
  const em = a.mutant ? 0.22 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.14 : 0;
  const graze = a.moveState === 'eat' ? 0.32 : 0;

  const box = (lx, ly, lz, sx, sy, sz, col, e = em) => {
    const p = rotPt(a.x, 0, a.z, lx * sc, ly * sc, lz * sc, a.rotY);
    mb.addBox(p[0], p[1], p[2], sx * sc, sy * sc, sz * sc, col, a.rotY, e);
  };
  // 4 sturdy legs
  box(-0.34, 0.38, 0.52 + stride, 0.22, 0.76, 0.22, bodyCol);
  box(0.34, 0.38, 0.52 - stride, 0.22, 0.76, 0.22, bodyCol);
  box(-0.34, 0.38, -0.52 - stride, 0.22, 0.76, 0.22, bodyCol);
  box(0.34, 0.38, -0.52 + stride, 0.22, 0.76, 0.22, bodyCol);
  // Broad Holstein torso + iconic patches + pink udder
  box(0, 1.08, 0, 0.96, 0.82, 1.56, bodyCol);
  box(-0.49, 1.15, 0.18, 0.04, 0.44, 0.58, spotCol);
  box(0.49, 1.05, -0.24, 0.04, 0.46, 0.62, spotCol);
  box(0, 1.5, -0.1, 0.56, 0.04, 0.64, spotCol);
  box(0, 0.64, -0.24, 0.46, 0.2, 0.42, hexRgb('#f9a8d4'), 0);
  // Head, pink muzzle, curved horns & swinging tail
  box(0, 1.24 - graze, 0.96, 0.56, 0.54, 0.58, bodyCol);
  box(0, 1.08 - graze, 1.28, 0.46, 0.28, 0.22, hexRgb('#f9a8d4'), 0);
  box(-0.24, 1.56 - graze, 0.9, 0.1, 0.24, 0.1, hexRgb('#fef3c7'), 0);
  box(0.24, 1.56 - graze, 0.9, 0.1, 0.24, 0.1, hexRgb('#fef3c7'), 0);
  box(-0.29, 1.3 - graze, 1.12, 0.04, 0.08, 0.08, hexRgb('#0f172a'), 0);
  box(0.29, 1.3 - graze, 1.12, 0.04, 0.08, 0.08, hexRgb('#0f172a'), 0);
  const tailWag = Math.sin(time * 3.6 + a.x) * 0.14;
  box(tailWag, 0.92, -0.84, 0.09, 0.58, 0.09, spotCol);
}

function appendSheep3D(mb, a, spec) {
  const sc = a.stage >= 2 ? 1.22 : a.stage === 1 ? 1.0 : 0.65;
  const woolCol = hexRgb(a.mutant ? spec.mutantHex : spec.bodyHex);
  const faceCol = hexRgb(a.mutant ? spec.mutantAccent : spec.accentHex);
  const em = a.mutant ? 0.32 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.1 : 0;
  const fluffy = Boolean(a.readyProduct || a.stage >= 1);

  const box = (lx, ly, lz, sx, sy, sz, col, e = em) => {
    const p = rotPt(a.x, 0, a.z, lx * sc, ly * sc, lz * sc, a.rotY);
    mb.addBox(p[0], p[1], p[2], sx * sc, sy * sc, sz * sc, col, a.rotY, e);
  };
  box(-0.22, 0.26, 0.32 + stride, 0.14, 0.52, 0.14, faceCol, 0);
  box(0.22, 0.26, 0.32 - stride, 0.14, 0.52, 0.14, faceCol, 0);
  box(-0.22, 0.26, -0.32 - stride, 0.14, 0.52, 0.14, faceCol, 0);
  box(0.22, 0.26, -0.32 + stride, 0.14, 0.52, 0.14, faceCol, 0);
  // Fluffy multi-puff wool coat (extra thick when wool is ready to shear!)
  const wMul = a.readyProduct ? 1.18 : fluffy ? 1.0 : 0.78;
  box(0, 0.76, 0, 0.82 * wMul, 0.68 * wMul, 1.06 * wMul, woolCol);
  if (fluffy) {
    box(0, 0.94, 0.12, 0.66 * wMul, 0.45 * wMul, 0.76 * wMul, shadeRgb(woolCol, 1.04));
  }
  // Cute dark sheep head + wool crest
  box(0, 0.86, 0.66, 0.4, 0.38, 0.44, faceCol, 0);
  box(0, 1.06, 0.6, 0.36, 0.16, 0.32, woolCol);
  box(-0.24, 0.92, 0.62, 0.16, 0.1, 0.14, faceCol, 0);
  box(0.24, 0.92, 0.62, 0.16, 0.1, 0.14, faceCol, 0);
}

function appendGoat3D(mb, a, spec) {
  const sc = a.stage >= 2 ? 1.22 : a.stage === 1 ? 1.0 : 0.65;
  const bodyCol = hexRgb(a.mutant ? spec.mutantHex : spec.bodyHex);
  const accCol = hexRgb(a.mutant ? spec.mutantAccent : spec.accentHex);
  const em = a.mutant ? 0.3 : 0;
  const stride = a.moveState === 'walk' ? Math.sin(a.walkPhase) * 0.12 : 0;

  const box = (lx, ly, lz, sx, sy, sz, col, e = em) => {
    const p = rotPt(a.x, 0, a.z, lx * sc, ly * sc, lz * sc, a.rotY);
    mb.addBox(p[0], p[1], p[2], sx * sc, sy * sc, sz * sc, col, a.rotY, e);
  };
  box(-0.2, 0.3, 0.34 + stride, 0.13, 0.6, 0.13, accCol, 0);
  box(0.2, 0.3, 0.34 - stride, 0.13, 0.6, 0.13, accCol, 0);
  box(-0.2, 0.3, -0.34 - stride, 0.13, 0.6, 0.13, accCol, 0);
  box(0.2, 0.3, -0.34 + stride, 0.13, 0.6, 0.13, accCol, 0);
  box(0, 0.78, 0, 0.58, 0.52, 1.04, bodyCol);
  // Head + swept mountain horns + cute chin beard
  box(0, 1.02, 0.62, 0.36, 0.36, 0.46, bodyCol);
  box(0, 0.78, 0.78, 0.12, 0.18, 0.1, accCol); // Beard tuft
  box(-0.14, 1.3, 0.54, 0.08, 0.32, 0.12, hexRgb('#cbd5e1'), 0);
  box(0.14, 1.3, 0.54, 0.08, 0.32, 0.12, hexRgb('#cbd5e1'), 0);
  box(0, 0.96, -0.54, 0.1, 0.2, 0.12, bodyCol);
}

function appendBeehive3D(mb, a, spec, time) {
  const hiveCol = hexRgb(a.mutant ? spec.mutantHex : '#eab308');
  const woodCol = hexRgb('#854d0e');
  const ready = Boolean(a.readyProduct);
  // Tiered wooden beehive box on stand
  mb.addBox(a.x - 0.32, 0.22, a.z, 0.1, 0.44, 0.68, woodCol);
  mb.addBox(a.x + 0.32, 0.22, a.z, 0.1, 0.44, 0.68, woodCol);
  mb.addBox(a.x, 0.68, a.z, 0.86, 0.52, 0.86, hiveCol, 0, a.mutant ? 0.35 : 0);
  mb.addBox(a.x, 1.15, a.z, 0.82, 0.42, 0.82, shadeRgb(hiveCol, 0.94), 0, a.mutant ? 0.35 : 0);
  mb.addGableRoof(a.x, 1.36, a.z, 1.04, 0.35, 1.04, woodCol);
  // Golden dripping honey beacon when ready!
  if (ready) {
    mb.addBox(a.x, 0.65, a.z + 0.45, 0.34, 0.24, 0.08, hexRgb('#facc15'), 0, 0.85);
  }
  // 4 animated orbiting golden 3D bees buzzing around the hive!
  for (let i = 0; i < 4; i++) {
    const ang = time * (2.6 + i * 0.45) + i * 1.57 + a.x;
    const bx = a.x + Math.cos(ang) * (0.72 + (i % 2) * 0.24);
    const by = 1.1 + Math.sin(ang * 2.0) * 0.35;
    const bz = a.z + Math.sin(ang) * 0.72;
    mb.addBox(bx, by, bz, 0.12, 0.1, 0.16, hexRgb('#facc15'), -ang, 0.45);
    mb.addBox(bx, by + 0.07, bz, 0.22, 0.03, 0.08, hexRgb('#e0f2fe'), -ang, 0.3);
  }
}

// ============================================================================
// DYNAMIC 3D CROP PLOT BUILDER (12 RAISED SOIL BEDS)
// ============================================================================
function appendCropPlot3D(mb, plot, unlocked, time) {
  if (!unlocked) return;
  const soilCol = plot.watered ? hexRgb('#4e3422') : hexRgb('#876240');
  mb.addBox(plot.x, 0.12, plot.z, 1.92, 0.18, 1.82, soilCol);

  if (!plot.cropId) return;
  const crop = FARM_CROP_BY_ID[plot.cropId];
  if (!crop) return;

  const pct = Math.min(1, (plot.growthSec || 0) / Math.max(1, crop.growSec));
  const ripe = pct >= 1;
  const sway = Math.sin(time * 2.2 + plot.x * 1.1 + plot.z) * 0.05 * pct;
  const leafCol = hexRgb(crop.leafHex);
  const fruitCol = hexRgb(crop.colorHex);
  const em = ripe ? 0.38 : 0;

  // 4 lush plant clusters per raised bed!
  for (const [ox, oz] of [[-0.48, -0.44], [0.48, -0.44], [-0.48, 0.44], [0.48, 0.44]]) {
    const px = plot.x + ox;
    const pz = plot.z + oz;
    if (pct < 0.25) {
      // Fresh green sprout
      mb.addBox(px, 0.32, pz, 0.14, 0.22, 0.14, hexRgb('#4ade80'));
    } else if (crop.id === 'crop_wheat') {
      const h = 0.35 + pct * 0.72;
      mb.addBox(px + sway, 0.2 + h * 0.5, pz, 0.22, h, 0.22, mixRgb(leafCol, fruitCol, pct), 0, em * 0.6);
      if (pct >= 0.7) {
        mb.addBox(px + sway * 1.4, 0.25 + h, pz, 0.28, 0.26, 0.28, fruitCol, 0.4, em);
      }
    } else if (crop.id === 'crop_corn') {
      const h = 0.45 + pct * 1.05;
      mb.addCylinder(px + sway, 0.2, pz, 0.1, 0.08, h, 5, leafCol);
      mb.addBox(px + sway, 0.2 + h * 0.55, pz, 0.45, 0.1, 0.12, leafCol, 0.5);
      if (pct >= 0.65) {
        mb.addCylinder(px + sway + 0.14, 0.2 + h * 0.48, pz, 0.09, 0.06, 0.34, 6, fruitCol, em);
      }
    } else if (crop.id === 'crop_grass') {
      const h = 0.3 + pct * 0.78;
      mb.addBox(px + sway, 0.2 + h * 0.5, pz, 0.46, h, 0.44, mixRgb(leafCol, fruitCol, pct * 0.6), 0.35, em * 0.4);
    } else if (crop.id === 'crop_carrot') {
      const h = 0.24 + pct * 0.42;
      mb.addCylinder(px, 0.22, pz, 0.18 * pct + 0.06, 0.08, 0.22 * pct + 0.06, 6, fruitCol, em);
      mb.addBox(px + sway, 0.32 + h * 0.5, pz, 0.32, h, 0.32, leafCol, 0.6);
    } else if (crop.id === 'crop_strawberry') {
      const s = 0.28 + pct * 0.26;
      mb.addBox(px, 0.2 + s * 0.5, pz, s * 1.5, s, s * 1.5, leafCol);
      if (pct >= 0.55) {
        mb.addBox(px + 0.18, 0.28 + s * 0.6, pz + 0.14, 0.16, 0.16, 0.16, fruitCol, 0, em);
        mb.addBox(px - 0.16, 0.28 + s * 0.5, pz - 0.12, 0.15, 0.15, 0.15, fruitCol, 0, em);
      }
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
  const hop = Math.abs(Math.sin(time * 7.5)) * 0.12;
  const black = hexRgb('#1e293b');
  const white = hexRgb('#f8fafc');
  const tan = hexRgb('#d97706');

  const box = (lx, ly, lz, sx, sy, sz, col) => {
    const p = rotPt(rx, hop, rz, lx, ly, lz, rotY);
    mb.addBox(p[0], p[1], p[2], sx, sy, sz, col, rotY);
  };
  box(-0.14, 0.18, 0.24, 0.1, 0.36, 0.1, white);
  box(0.14, 0.18, 0.24, 0.1, 0.36, 0.1, white);
  box(-0.14, 0.18, -0.24, 0.1, 0.36, 0.1, white);
  box(0.14, 0.18, -0.24, 0.1, 0.36, 0.1, white);
  box(0, 0.48, 0, 0.38, 0.34, 0.72, black);
  box(0, 0.46, 0.28, 0.36, 0.28, 0.22, white); // White collie ruff!
  box(0, 0.68, 0.44, 0.28, 0.26, 0.32, black);
  box(0, 0.62, 0.62, 0.16, 0.12, 0.16, tan);
  box(Math.sin(time * 12) * 0.1, 0.62, -0.44, 0.09, 0.24, 0.1, white);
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

  // 4) 3D Herd Dog & Rotating Windmill Sails (when unlocked!)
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
