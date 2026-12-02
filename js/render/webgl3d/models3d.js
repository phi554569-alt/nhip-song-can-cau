/**
 * High-Graphics Procedural 3D Models Builder for WebGL 1.0:
 * - True 3D Sculpted Angler (wardrobe hats, jackets, sunglasses, backpacks, seated/standing/reeling animation)
 * - 3D Boats & Kayak Fleet (Wooden Rowboat, Sport Kayak, Speed Motorboat with LED bow light & prop wake)
 * - 3D Companion Pets (Tabby Cat, Shiba Inu, River Otter with wagging tails & rare-fish alert bounce!)
 * - 3D Upgraded Camps (Classic Bell Tent, Glamping Spire Dome, Royal Pagoda Pavilion + RGB lights, BBQ, Lounger, Speaker)
 * - 3D Floating Crab Trap Buoys & Raid Boss Abyssal Vortex Rings
 */

import { MeshBuilder, hexRgb, shadeRgb } from './math3d.js?v=21';
import { BOAT_BY_ID, WARDROBE } from '../../core/v3Systems.js?v=21';
import { getZoneDeckY } from './zoneScenes3d.js?v=21';

function findWardrobe(cat, id) {
  const list = WARDROBE[cat] || [];
  return list.find((i) => i.id === id) || list[0];
}

function rotPt(cx, cy, cz, lx, ly, lz, rotY) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];
}

/**
 * Appends a True 3D Sculpted Angler facing direction `rotY` (0 = facing -Z toward open lake!).
 * Supports full wardrobe customization (hats, jackets, glasses, backpacks) + live lean/reeling/walking animation!
 */
export function appendAngler3D(
  mb,
  {
    x = 0,
    y = 0.94,
    z = 4.9,
    rotY = 0,
    seated = true,
    lean = 0,
    walkPhase = 0,
    moving = false,
    hooksetArc = 0,
    wardrobe = {},
    zoneId = 'calm_lake',
    rainIntensity = 0,
  }
) {
  const hatItem = findWardrobe('hat', wardrobe?.hat);
  const jacketItem = findWardrobe('jacket', wardrobe?.jacket);
  const glassesItem = findWardrobe('glasses', wardrobe?.glasses);
  const packItem = findWardrobe('backpack', wardrobe?.backpack);

  // Zone-adaptive default outfit colors when wearing default jacket
  let shirtHex = jacketItem.shirt;
  let vestHex = jacketItem.vest;
  let pantsHex = jacketItem.pants;
  if (jacketItem.id === 'jacket_default') {
    if (zoneId === 'frozen_lake') { shirtHex = '#2f6fb2'; vestHex = '#e8f3ff'; pantsHex = '#2c3a50'; }
    else if (zoneId === 'deep_ocean' || rainIntensity > 0.4) { shirtHex = '#f2c230'; vestHex = '#d9a91c'; pantsHex = '#31405a'; }
    else if (zoneId === 'mountain_stream') { shirtHex = '#4f8a4c'; vestHex = '#8a7a4a'; pantsHex = '#4a4a3a'; }
    else if (zoneId === 'mangrove_swamp') { shirtHex = '#8a6a3a'; vestHex = '#5a6a3a'; pantsHex = '#3f4a3a'; }
  }

  const shirt = hexRgb(shirtHex);
  const vest = hexRgb(vestHex);
  const pants = hexRgb(pantsHex);
  const skin = hexRgb('#eab98f');
  const hair = hexRgb('#36261d');
  const boot = hexRgb('#2b241f');
  const em = jacketItem.emissive || 0;

  const box = (lx, ly, lz, sx, sy, sz, col, extraRot = 0, emissive = 0) => {
    const p = rotPt(x, y, z, lx, ly, lz, rotY);
    mb.addBox(p[0], p[1], p[2], sx, sy, sz, col, rotY + extraRot, emissive);
  };
  const cyl = (lx, ly, lz, rb, rt, h, seg, col, emissive = 0) => {
    const p = rotPt(x, y, z, lx, ly, lz, rotY);
    mb.addCylinder(p[0], p[1], p[2], rb, rt, h, seg, col, emissive);
  };

  const sitDrop = seated ? 0.24 : 0;
  const stride = moving && !seated ? Math.sin(walkPhase) * 0.16 : 0;
  const leanZ = Math.max(-0.24, Math.min(0.22, -lean * 0.14 + hooksetArc * 0.16));

  // 1) Legs & Boots (seated forward knees vs standing stride)
  if (seated) {
    // Thighs extending forward (-Z) on stool + lower calves down to boots
    box(-0.15, 0.54, -0.14, 0.19, 0.17, 0.44, pants);
    box(0.15, 0.54, -0.14, 0.19, 0.17, 0.44, pants);
    box(-0.15, 0.28, -0.32, 0.16, 0.42, 0.17, shadeRgb(pants, 0.92));
    box(0.15, 0.28, -0.32, 0.16, 0.42, 0.17, shadeRgb(pants, 0.92));
    box(-0.15, 0.08, -0.38, 0.18, 0.14, 0.28, boot);
    box(0.15, 0.08, -0.38, 0.18, 0.14, 0.28, boot);
  } else {
    box(-0.14, 0.42, stride, 0.18, 0.72, 0.2, pants);
    box(0.14, 0.42, -stride, 0.18, 0.72, 0.2, pants);
    box(-0.14, 0.08, stride - 0.05, 0.19, 0.14, 0.28, boot);
    box(0.14, 0.08, -stride - 0.05, 0.19, 0.14, 0.28, boot);
  }

  // 2) Sculpted Torso, Fishing Vest, Belt, Collar & Optional Backpack
  const torsoY = 1.06 - sitDrop;
  box(0, torsoY, leanZ * 0.5, 0.54, 0.64, 0.3, shirt, 0, em * 0.35);
  box(0, torsoY - 0.02, leanZ * 0.5, 0.57, 0.52, 0.33, vest, 0, em);
  box(0, torsoY - 0.28, leanZ * 0.4, 0.58, 0.08, 0.34, hexRgb('#261e1a'));
  // Vest chest pockets + brass zipper glint
  box(-0.15, torsoY + 0.04, -0.175 + leanZ * 0.5, 0.14, 0.15, 0.04, shadeRgb(vest, 0.84));
  box(0.15, torsoY + 0.04, -0.175 + leanZ * 0.5, 0.14, 0.15, 0.04, shadeRgb(vest, 0.84));
  box(0, torsoY + 0.02, -0.17 + leanZ * 0.5, 0.03, 0.46, 0.03, hexRgb('#e2c87a'), 0, 0.14);

  if (packItem && packItem.color) {
    const pc = hexRgb(packItem.color);
    box(0, torsoY + 0.02, 0.24 + leanZ * 0.6, 0.42, 0.48, 0.2, pc);
    box(0, torsoY - 0.08, 0.34 + leanZ * 0.6, 0.32, 0.2, 0.07, shadeRgb(pc, 0.82));
    box(0, torsoY + 0.14, 0.34 + leanZ * 0.6, 0.34, 0.06, 0.06, hexRgb('#e8cf8a'));
  }

  // 3) Arms reaching forward toward the fishing rod grip (-Z)
  const armLift = hooksetArc * 0.26;
  const shoulderY = torsoY + 0.22;
  // Upper arms + forearms extending forward-inward to rod grip
  box(0.32, shoulderY - 0.12 + armLift * 0.5, -0.14 + leanZ * 0.6, 0.15, 0.32, 0.16, shirt);
  box(0.24, shoulderY - 0.2 + armLift, -0.34 + leanZ * 0.5, 0.14, 0.14, 0.34, shadeRgb(shirt, 0.94));
  box(0.2, shoulderY - 0.2 + armLift, -0.52 + leanZ * 0.5, 0.12, 0.12, 0.12, skin); // Right grip hand!

  box(-0.32, shoulderY - 0.14 + armLift * 0.35, -0.12 + leanZ * 0.6, 0.15, 0.32, 0.16, shirt);
  box(-0.18, shoulderY - 0.22 + armLift * 0.7, -0.34 + leanZ * 0.5, 0.13, 0.13, 0.36, shadeRgb(shirt, 0.9));
  box(-0.04, shoulderY - 0.22 + armLift * 0.7, -0.5 + leanZ * 0.5, 0.11, 0.11, 0.11, skin); // Left reel hand!

  // 4) Neck, Sculpted Head, Hair, Eyes, Sunglasses & Custom 3D Hat!
  const headY = torsoY + 0.52;
  const headZ = leanZ * 0.85;
  cyl(0, torsoY + 0.31, headZ, 0.09, 0.09, 0.13, 6, skin);
  box(0, headY, headZ, 0.34, 0.36, 0.34, skin);
  // Nose & crisp dark eyes facing lake (-Z)
  box(0, headY - 0.02, headZ - 0.18, 0.06, 0.08, 0.05, shadeRgb(skin, 0.95));
  box(-0.08, headY + 0.03, headZ - 0.175, 0.045, 0.045, 0.03, hexRgb('#1e293b'));
  box(0.08, headY + 0.03, headZ - 0.175, 0.045, 0.045, 0.03, hexRgb('#1e293b'));
  // Back & side hair cap
  box(0, headY + 0.05, headZ + 0.06, 0.36, 0.3, 0.26, hair);

  if (glassesItem && glassesItem.color) {
    const gc = hexRgb(glassesItem.color);
    const gem = glassesItem.id === 'glasses_gold' ? 0.35 : 0.14;
    box(-0.09, headY + 0.03, headZ - 0.19, 0.13, 0.085, 0.04, gc, 0, gem);
    box(0.09, headY + 0.03, headZ - 0.19, 0.13, 0.085, 0.04, gc, 0, gem);
    box(0, headY + 0.045, headZ - 0.19, 0.06, 0.025, 0.03, hexRgb('#cbd5e1'));
  }

  // Custom 3D Hat (Straw / Captain / Cowboy / Golden Crown / Default zone hat)
  let hStyle = hatItem.style;
  let hCol = hexRgb(hatItem.color);
  let hBand = hexRgb(hatItem.band);
  if (hStyle === 'default') {
    if (zoneId === 'frozen_lake') { hStyle = 'beanie'; hCol = hexRgb('#d94f4f'); hBand = hexRgb('#ffffff'); }
    else if (zoneId === 'deep_ocean' || rainIntensity > 0.4) { hStyle = 'cap'; hCol = hexRgb('#f2c230'); hBand = hexRgb('#31405a'); }
    else { hStyle = 'straw'; }
  }

  const hatBaseY = headY + 0.14;
  if (hStyle === 'crown') {
    cyl(0, hatBaseY, headZ, 0.21, 0.24, 0.18, 6, hCol, 0.45);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      cyl(Math.cos(a) * 0.18, hatBaseY + 0.16, headZ + Math.sin(a) * 0.18, 0.05, 0.01, 0.14, 4, hCol, 0.55);
    }
    box(0, hatBaseY + 0.09, headZ - 0.22, 0.07, 0.07, 0.05, hBand, 0, 0.65);
  } else if (hStyle === 'captain') {
    cyl(0, hatBaseY + 0.02, headZ, 0.21, 0.25, 0.16, 8, hCol);
    cyl(0, hatBaseY, headZ, 0.21, 0.21, 0.05, 8, hBand);
    box(0, hatBaseY + 0.01, headZ - 0.24, 0.32, 0.04, 0.18, hexRgb('#111827'));
    box(0, hatBaseY + 0.11, headZ - 0.23, 0.09, 0.07, 0.04, hexRgb('#fbbf24'), 0, 0.35);
  } else if (hStyle === 'cowboy') {
    cyl(0, hatBaseY, headZ, 0.42, 0.39, 0.04, 8, hCol);
    cyl(0, hatBaseY + 0.03, headZ, 0.22, 0.17, 0.22, 8, shadeRgb(hCol, 0.94));
    cyl(0, hatBaseY + 0.04, headZ, 0.225, 0.225, 0.05, 8, hBand);
  } else if (hStyle === 'cap') {
    cyl(0, hatBaseY, headZ, 0.21, 0.16, 0.15, 8, hCol);
    box(0, hatBaseY + 0.01, headZ - 0.24, 0.3, 0.04, 0.18, hBand);
  } else if (hStyle === 'beanie') {
    cyl(0, hatBaseY, headZ, 0.22, 0.14, 0.2, 8, hCol);
    cyl(0, hatBaseY, headZ, 0.23, 0.23, 0.06, 8, hBand);
    cyl(0, hatBaseY + 0.2, headZ, 0.07, 0.04, 0.08, 6, hBand);
  } else {
    // Classic wide sunlit conical straw hat
    cyl(0, hatBaseY, headZ, 0.44, 0.18, 0.08, 10, hCol);
    cyl(0, hatBaseY + 0.06, headZ, 0.2, 0.08, 0.17, 8, shadeRgb(hCol, 1.04));
    cyl(0, hatBaseY + 0.07, headZ, 0.21, 0.21, 0.045, 8, hBand);
  }

  // Return exact 3D world position of the right hand gripping the fishing rod butt!
  return rotPt(x, y, z, 0.2, shoulderY - 0.2 + armLift, -0.52 + leanZ * 0.5, rotY);
}

/**
 * Appends a True 3D Boat / Sport Kayak / Speed Motorboat bobbing realistically on the 3D lake!
 */
export function appendBoat3D(mb, { boatId = 'boat_wooden', x = 0, z = -4, heading = 0, time = 0, speed = 0, anchored = true }) {
  const meta = BOAT_BY_ID[boatId] || BOAT_BY_ID.boat_wooden;
  const hull = hexRgb(meta.hullColor || '#8b5a34');
  const accent = hexRgb(meta.accentColor || '#e2c288');
  const darkWood = hexRgb('#4c301b');
  const bobY = Math.sin(time * 2.4 + x * 0.4) * 0.06;
  const baseY = 0.08 + bobY;

  const box = (lx, ly, lz, sx, sy, sz, col, extraRot = 0, em = 0) => {
    const p = rotPt(x, baseY, z, lx, ly, lz, heading);
    mb.addBox(p[0], p[1], p[2], sx, sy, sz, col, heading + extraRot, em);
  };
  const cyl = (lx, ly, lz, rb, rt, h, seg, col, em = 0) => {
    const p = rotPt(x, baseY, z, lx, ly, lz, heading);
    mb.addCylinder(p[0], p[1], p[2], rb, rt, h, seg, col, em);
  };

  if (boatId === 'boat_kayak') {
    // Sleek Sport Kayak (pointed bow/stern, racing stripe, cockpit rim & animated paddle!)
    box(0, 0.22, 0, 1.25, 0.42, 3.6, hull);
    box(0, 0.26, -2.15, 0.82, 0.36, 1.1, hull);
    box(0, 0.3, -2.85, 0.38, 0.26, 0.65, accent);
    box(0, 0.26, 2.15, 0.82, 0.36, 1.1, hull);
    box(0, 0.3, 2.85, 0.38, 0.26, 0.65, accent);
    // Side racing accent stripes & dark cockpit recess
    box(-0.63, 0.32, 0, 0.06, 0.14, 3.4, accent);
    box(0.63, 0.32, 0, 0.06, 0.14, 3.4, accent);
    box(0, 0.44, 0.1, 0.86, 0.06, 1.55, hexRgb('#1e293b'));
    // Double-blade kayak paddle resting across bow (rows when moving!)
    const rowAng = speed > 0.2 ? Math.sin(time * 7.5) * 0.35 : 0;
    box(0, 0.54, -0.75, 2.85, 0.06, 0.06, hexRgb('#e2e8f0'), rowAng);
    box(-1.45, 0.54, -0.75, 0.45, 0.04, 0.24, accent, rowAng);
    box(1.45, 0.54, -0.75, 0.45, 0.04, 0.24, accent, rowAng);
  } else if (boatId === 'boat_motor') {
    // Glossy High-Speed Fiberglass Motorboat (V-hull, windshield console, outboard engine, LED bow spotlight!)
    box(0, 0.3, 0, 2.35, 0.66, 4.4, hull);
    box(0, 0.12, 0, 2.25, 0.24, 4.3, accent);
    box(0, 0.34, -2.55, 1.75, 0.58, 1.1, hull);
    box(0, 0.38, -3.25, 0.96, 0.48, 0.72, accent);
    // Teak inner floor & raised gunwales
    box(0, 0.58, 0.1, 1.95, 0.08, 3.6, hexRgb('#a87948'));
    box(-1.12, 0.74, 0.1, 0.18, 0.34, 4.1, shadeRgb(hull, 0.96));
    box(1.12, 0.74, 0.1, 0.18, 0.34, 4.1, shadeRgb(hull, 0.96));
    box(0, 0.74, 2.15, 2.32, 0.34, 0.2, shadeRgb(hull, 0.94));
    // Tinted aerodynamic windshield console at front
    box(0, 0.94, -1.25, 1.82, 0.42, 0.58, hexRgb('#0f172a'));
    box(0, 1.24, -1.18, 1.76, 0.36, 0.12, hexRgb('#38bdf8'), 0, 0.32);
    // Rear Outboard Motor + churning foam
    box(0, 0.74, 2.48, 0.48, 0.74, 0.52, hexRgb('#1e293b'));
    box(0, 0.95, 2.48, 0.5, 0.18, 0.54, accent);
    // Glowing LED Bow Spotlight & Navigation Lights (green starboard / red port!)
    box(0, 0.76, -3.4, 0.34, 0.2, 0.24, hexRgb('#fef08a'), 0, 0.95);
    box(-0.98, 0.92, -1.9, 0.1, 0.1, 0.14, hexRgb('#ef4444'), 0, 0.85);
    box(0.98, 0.92, -1.9, 0.1, 0.1, 0.14, hexRgb('#22c55e'), 0, 0.85);
  } else {
    // Classic Handcrafted Wooden Rowboat (plank ribs, 2 timber benches, curved bow & twin oars)
    box(0, 0.24, 0, 1.92, 0.54, 3.85, hull);
    box(0, 0.28, -2.25, 1.32, 0.48, 0.95, shadeRgb(hull, 0.95));
    box(0, 0.32, -2.85, 0.65, 0.4, 0.55, accent);
    box(0, 0.48, 0, 1.62, 0.08, 3.4, darkWood);
    // Gunwale rails + cross benches
    box(-0.9, 0.62, 0, 0.14, 0.24, 3.7, shadeRgb(hull, 1.08));
    box(0.9, 0.62, 0, 0.14, 0.24, 3.7, shadeRgb(hull, 1.08));
    box(0, 0.58, 0.35, 1.68, 0.09, 0.42, accent);
    box(0, 0.58, -1.05, 1.48, 0.09, 0.38, accent);
    box(0, 0.62, 1.88, 1.88, 0.24, 0.16, shadeRgb(hull, 0.92));
    // Wooden oars resting along sides (animated stroke while rowing!)
    const row = speed > 0.2 ? Math.sin(time * 6.4) * 0.28 : 0;
    box(-1.22, 0.62, 0.1, 0.12, 0.07, 2.3, accent, 0.16 + row);
    box(1.22, 0.62, 0.1, 0.12, 0.07, 2.3, accent, -0.16 - row);
  }

  // Visible Anchor Rope & Iron Buoy Marker when anchored!
  if (anchored) {
    cyl(0.65, -0.45, -1.65, 0.03, 0.03, 1.15, 5, hexRgb('#cbd5e1'));
    box(0.65, 0.65, -1.65, 0.22, 0.16, 0.22, hexRgb('#f59e0b'), 0, 0.35);
  }
  return baseY + 0.56;
}

/**
 * Appends a lifelike smooth-shaded 3D Companion Pet (Tabby Cat / Shiba Inu / River Otter) beside the angler or on the boat!
 */
export function appendPet3D(mb, { petId = 'pet_shiba', x = 1.4, y = 0.94, z = 4.65, rotY = -0.35, time = 0, alertLevel = 0 }) {
  if (!petId || petId === 'pet_none') return;
  const bounce = alertLevel > 0.2 ? Math.abs(Math.sin(time * 11)) * 0.22 * alertLevel : Math.sin(time * 2.8) * 0.015;
  const wag = Math.sin(time * (alertLevel > 0.2 ? 16 : 5.5)) * 0.16;
  const py = y + bounce;

  const pt = (lx, ly, lz) => rotPt(x, py, z, lx, ly, lz, rotY);
  const ell = (lx, ly, lz, rx, ry, rz, col, opts = {}) => {
    const p = pt(lx, ly, lz);
    mb.addEllipsoid(p[0], p[1], p[2], rx, ry, rz, opts.lat ?? 5, opts.lon ?? 8, col, rotY + (opts.ry ?? 0), opts.em ?? 0, opts.rxAng ?? 0, opts.belly ?? null);
  };
  const limb = (p0, p1, r0, r1, col, segs = 6, em = 0) => {
    mb.addLimb(pt(p0[0], p0[1], p0[2]), pt(p1[0], p1[1], p1[2]), r0, r1, segs, col, em);
  };
  const eye = (lx, ly, lz, r, irisCol = '#0b111b') => {
    ell(lx, ly, lz, r, r, r, hexRgb(irisCol), { lat: 3, lon: 6 });
    ell(lx + Math.sign(lx) * r * 0.2, ly + r * 0.3, lz - r * 0.65, r * 0.35, r * 0.35, r * 0.35, hexRgb('#ffffff'), { lat: 2, lon: 4, em: 0.85 });
  };

  if (petId === 'pet_cat') {
    const fur = hexRgb('#e8993e');
    const stripe = hexRgb('#a85314');
    const cream = hexRgb('#fef3c7');
    // Smooth seated feline haunches, arched back, white chest bib & tucked paws
    ell(0, 0.24, 0.04, 0.18, 0.24, 0.23, fur, { belly: cream });
    ell(0, 0.24, -0.11, 0.12, 0.17, 0.1, cream);
    limb([-0.08, 0.28, -0.14], [-0.09, 0.04, -0.2], 0.055, 0.045, cream, 5);
    limb([0.08, 0.28, -0.14], [0.09, 0.04, -0.2], 0.055, 0.045, cream, 5);
    ell(-0.09, 0.04, -0.23, 0.055, 0.036, 0.07, cream, { lat: 3, lon: 6 });
    ell(0.09, 0.04, -0.23, 0.055, 0.036, 0.07, cream, { lat: 3, lon: 6 });
    // Red collar + golden bell
    ell(0, 0.43, -0.06, 0.145, 0.035, 0.145, hexRgb('#dc2626'), { lat: 3, lon: 8 });
    ell(0, 0.4, -0.2, 0.042, 0.042, 0.042, hexRgb('#fde047'), { lat: 3, lon: 6, em: 0.55 });
    // Rounded feline head, tabby crown stripes, pink nose, pointed ears & curved tail!
    ell(0, 0.57, -0.09, 0.17, 0.15, 0.16, fur, { belly: cream });
    ell(0, 0.7, -0.07, 0.1, 0.035, 0.1, stripe, { lat: 3, lon: 6 });
    ell(0, 0.52, -0.22, 0.085, 0.055, 0.06, cream, { lat: 3, lon: 6 });
    ell(0, 0.535, -0.27, 0.028, 0.022, 0.022, hexRgb('#f472b6'), { lat: 3, lon: 5 });
    limb([-0.1, 0.67, -0.08], [-0.14, 0.81, -0.08], 0.062, 0.012, fur, 5);
    limb([0.1, 0.67, -0.08], [0.14, 0.81, -0.08], 0.062, 0.012, fur, 5);
    eye(-0.075, 0.59, -0.23, 0.034, '#15803d');
    eye(0.075, 0.59, -0.23, 0.034, '#15803d');
    // Graceful S-curved wagging tabby tail
    limb([0, 0.16, 0.22], [wag * 0.5, 0.36, 0.36], 0.048, 0.04, stripe, 5);
    limb([wag * 0.5, 0.36, 0.36], [wag, 0.56, 0.3], 0.04, 0.028, fur, 5);
  } else if (petId === 'pet_otter') {
    const coat = hexRgb('#6e4e37');
    const belly = hexRgb('#dcc3a7');
    // Sleek streamlined river otter body + silky cream chest + webbed paws
    ell(0, 0.3, 0.02, 0.18, 0.3, 0.2, coat, { belly });
    ell(0, 0.32, -0.1, 0.13, 0.22, 0.1, belly);
    ell(-0.14, 0.05, -0.14, 0.075, 0.04, 0.11, shadeRgb(coat, 0.82), { lat: 3, lon: 6 });
    ell(0.14, 0.05, -0.14, 0.075, 0.04, 0.11, shadeRgb(coat, 0.82), { lat: 3, lon: 6 });
    // Smooth otter head, rounded ears, plump whiskered muzzle & tapered swimming tail
    ell(0, 0.64, -0.05, 0.155, 0.13, 0.17, coat);
    ell(0, 0.59, -0.18, 0.1, 0.065, 0.08, belly, { lat: 4, lon: 6 });
    ell(0, 0.62, -0.24, 0.038, 0.028, 0.026, hexRgb('#1e293b'), { lat: 3, lon: 5 });
    ell(-0.13, 0.72, -0.02, 0.042, 0.042, 0.035, shadeRgb(coat, 0.88), { lat: 3, lon: 5 });
    ell(0.13, 0.72, -0.02, 0.042, 0.042, 0.035, shadeRgb(coat, 0.88), { lat: 3, lon: 5 });
    eye(-0.078, 0.66, -0.19, 0.028);
    eye(0.078, 0.66, -0.19, 0.028);
    limb([0, 0.14, 0.18], [wag, 0.12, 0.64], 0.11, 0.028, shadeRgb(coat, 0.88), 6);
  } else {
    // Lifelike Shiba Inu Dog (plush fox-red coat, creamy urajiro cheeks/chest, red bandana, curled fluffy tail!)
    const coat = hexRgb('#de8834');
    const cream = hexRgb('#fff7e6');
    const bandana = hexRgb('#dc2626');
    ell(0, 0.3, 0.04, 0.22, 0.26, 0.28, coat, { belly: cream });
    ell(0, 0.3, -0.14, 0.16, 0.2, 0.12, cream);
    limb([-0.12, 0.32, -0.16], [-0.12, 0.05, -0.22], 0.068, 0.052, cream, 6);
    limb([0.12, 0.32, -0.16], [0.12, 0.05, -0.22], 0.068, 0.052, cream, 6);
    ell(-0.12, 0.04, -0.25, 0.065, 0.04, 0.08, cream, { lat: 3, lon: 6 });
    ell(0.12, 0.04, -0.25, 0.065, 0.04, 0.08, cream, { lat: 3, lon: 6 });
    // Red neck bandana
    ell(0, 0.49, -0.09, 0.2, 0.065, 0.19, bandana, { lat: 4, lon: 8 });
    // Plump Shiba head, plush creamy cheeks, fox snout, wet black nose, pointed ears & curled sickle tail!
    ell(0, 0.67, -0.11, 0.21, 0.18, 0.2, coat, { belly: cream });
    ell(0, 0.61, -0.28, 0.11, 0.082, 0.12, cream, { lat: 4, lon: 7 });
    ell(0, 0.64, -0.39, 0.038, 0.03, 0.028, hexRgb('#111827'), { lat: 3, lon: 5 });
    limb([-0.12, 0.8, -0.09], [-0.17, 0.98, -0.11], 0.075, 0.015, coat, 5);
    limb([0.12, 0.8, -0.09], [0.17, 0.98, -0.11], 0.075, 0.015, coat, 5);
    eye(-0.095, 0.7, -0.28, 0.032);
    eye(0.095, 0.7, -0.28, 0.032);
    // Fluffy curled Shiba tail
    limb([0, 0.36, 0.28], [wag * 0.6, 0.56, 0.4], 0.085, 0.072, coat, 6);
    limb([wag * 0.6, 0.56, 0.4], [wag, 0.66, 0.26], 0.072, 0.048, cream, 6);
  }
}

/**
 * Appends 3D Camp Upgrades (Glamping Spire Dome / Royal Pagoda Pavilion + RGB Fairy Lights, BBQ Grill, Lounger & Speaker!).
 * Built cleanly on top of (or replacing) the classic camp at (x = 0, y0 = deckY, z = 6.1)!
 */
export function appendCampExtras3D(mb, { zoneId = 'calm_lake', camp = {}, time = 0, radioActive = false }) {
  const y0 = getZoneDeckY(zoneId);
  const activeTent = camp?.activeTent || 'tent_classic';
  const extras = Array.isArray(camp?.activeExtras) ? camp.activeExtras : [];

  // Upgrade canopy roof accent for Glamping Spire & Royal Pagoda Pavilion!
  if (activeTent === 'tent_glamping') {
    // Tall luxury cream-gold Glamping spire finial + glowing skylight ring above classic dome
    mb.addCylinder(0, y0 + 2.7, 6.1, 1.55, 0.08, 1.45, 8, hexRgb('#fdf6e3'));
    mb.addCylinder(0, y0 + 2.68, 6.1, 1.62, 1.62, 0.12, 8, hexRgb('#f59e0b'), 0.38);
    mb.addCylinder(0, y0 + 4.1, 6.1, 0.12, 0.02, 0.36, 6, hexRgb('#fde047'), 0.65);
  } else if (activeTent === 'tent_pavilion') {
    // Royal curved terracotta pagoda roof tier + 4 glowing red silk lanterns at corners!
    mb.addPyramidRoof(0, y0 + 2.72, 6.1, 4.9, 1.35, 3.7, hexRgb('#991b1b'));
    mb.addBox(0, y0 + 4.05, 6.1, 1.6, 0.16, 0.22, hexRgb('#fbbf24'), 0, 0.35);
    for (const [lx, lz] of [[-2.2, 4.55], [2.2, 4.55], [-2.2, 7.65], [2.2, 7.65]]) {
      mb.addCylinder(lx, y0 + 2.15, lz, 0.17, 0.17, 0.36, 7, hexRgb('#ef4444'), 0.92);
      mb.addCylinder(lx, y0 + 2.51, lz, 0.14, 0.08, 0.08, 6, hexRgb('#fbbf24'), 0.4);
    }
  }

  // Extra 1: RGB Animated Fairy Lights strung along tent eaves!
  if (extras.includes('camp_lights')) {
    const colors = [hexRgb('#f43f5e'), hexRgb('#fbbf24'), hexRgb('#34d399'), hexRgb('#38bdf8'), hexRgb('#c084fc')];
    for (let i = 0; i < 10; i++) {
      const u = (i / 9) * 2 - 1;
      const col = colors[(i + Math.floor(time * 2.4)) % colors.length];
      mb.addBox(u * 2.12, y0 + 1.92 + Math.cos(u * 1.4) * 0.12, 4.55, 0.13, 0.13, 0.13, col, 0, 0.98);
      mb.addBox(u * 2.12, y0 + 1.92 + Math.cos(u * 1.4) * 0.12, 7.62, 0.13, 0.13, 0.13, col, 0, 0.98);
    }
  }

  // Extra 2: Stainless BBQ Grill with glowing charcoal embers & rising smoke puffs!
  if (extras.includes('camp_bbq')) {
    const bx = 3.15;
    const bz = 5.45;
    mb.addBox(bx, y0 + 0.56, bz, 0.95, 0.38, 0.58, hexRgb('#334155'));
    mb.addBox(bx, y0 + 0.77, bz, 0.84, 0.06, 0.48, hexRgb('#fb923c'), 0, 0.88); // Glowing embers!
    mb.addBox(bx, y0 + 1.02, bz + 0.24, 0.96, 0.46, 0.08, hexRgb('#94a3b8')); // Open stainless lid
    for (const [ox, oz] of [[-0.4, -0.22], [0.4, -0.22], [-0.4, 0.22], [0.4, 0.22]]) {
      mb.addCylinder(bx + ox, y0, bz + oz, 0.035, 0.035, 0.56, 5, hexRgb('#cbd5e1'));
    }
    // Animated soft smoke puffs drifting upward
    for (let s = 0; s < 3; s++) {
      const ph = (time * 0.75 + s * 0.33) % 1;
      const rad = 0.1 + ph * 0.18;
      mb.addBox(bx + Math.sin(time * 2 + s) * 0.16, y0 + 0.95 + ph * 1.35, bz, rad, rad, rad, hexRgb('#e2e8f0'), time + s, 0.08);
    }
  }

  // Extra 3: Sun Lounger Chair & Striped Resort Umbrella on left wing of dock!
  if (extras.includes('camp_lounger')) {
    const lx = -3.35;
    const lz = 5.75;
    mb.addBox(lx, y0 + 0.32, lz, 0.86, 0.12, 1.85, hexRgb('#0ea5e9'));
    mb.addBox(lx, y0 + 0.58, lz + 0.68, 0.84, 0.56, 0.12, hexRgb('#38bdf8'));
    mb.addCylinder(lx - 0.62, y0, lz + 0.3, 0.05, 0.05, 2.35, 6, hexRgb('#e2e8f0'));
    mb.addCylinder(lx - 0.62, y0 + 2.15, lz + 0.3, 1.32, 0.08, 0.52, 8, hexRgb('#f97316'));
    mb.addCylinder(lx - 0.62, y0 + 2.26, lz + 0.3, 0.95, 0.08, 0.4, 8, hexRgb('#fef3c7'));
  }

  // Extra 4: Glowing Bluetooth Chill Boombox Speaker pulsing to Radio music!
  if (extras.includes('camp_speaker')) {
    const sx = -2.25;
    const sz = 4.65;
    const pulse = radioActive ? 0.55 + Math.abs(Math.sin(time * 6.5)) * 0.45 : 0.18;
    mb.addBox(sx, y0 + 0.24, sz, 0.68, 0.36, 0.28, hexRgb('#1e293b'));
    mb.addCylinder(sx - 0.18, y0 + 0.12, sz - 0.15, 0.11, 0.11, 0.05, 8, hexRgb('#38bdf8'), pulse);
    mb.addCylinder(sx + 0.18, y0 + 0.12, sz - 0.15, 0.11, 0.11, 0.05, 8, hexRgb('#a855f7'), pulse);
  }
}

/**
 * Appends 3D Floating Crab Trap Marker Buoys bobbing near the pier edge!
 */
export function appendCrabTraps3D(mb, traps = [], time = 0) {
  if (!Array.isArray(traps) || traps.length === 0) return;
  for (let i = 0; i < traps.length; i++) {
    const tr = traps[i];
    const tx = tr.worldX ?? (-3.8 + i * 3.8);
    const tz = tr.worldZ ?? 1.1;
    const bob = Math.sin(time * 3.1 + i * 1.9) * 0.07;
    const ready = Boolean(tr.readyCatch);
    const buoyCol = ready ? hexRgb('#fbbf24') : hexRgb('#f97316');
    const em = ready ? 0.65 + Math.sin(time * 7) * 0.3 : 0.15;
    mb.addCylinder(tx, -0.35 + bob, tz, 0.04, 0.04, 0.55, 5, hexRgb('#cbd5e1'));
    mb.addCylinder(tx, 0.04 + bob, tz, 0.24, 0.16, 0.34, 8, buoyCol, em);
    mb.addCylinder(tx, 0.36 + bob, tz, 0.18, 0.18, 0.08, 8, hexRgb('#ffffff'), ready ? 0.45 : 0.08);
  }
}
