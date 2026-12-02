/**
 * Full-Screen 3D VAC Farm Controller & Interactive HUD ("Nông Trại 3D VAC"):
 * - Seamless 3D walking (WASD / Arrow Keys / Click-to-Walk / Click-to-Interact)
 * - 360° free orbit camera (drag) + smooth scroll zoom around the 3D Farmer
 * - Projected 3D-to-2D clickable floating beacons above every animal & crop plot
 * - Context action card (Pet, Feed, Collect, Breed, Sell / Plant, Water, Harvest)
 * - Collapsible 5-tab VAC Management Drawer (Animals, Garden & Market, VAC Workshop, Orders, 3D Upgrades)
 */

import {
  FARM_ALL_ITEMS_BY_ID,
  FARM_ANIMALS,
  FARM_ANIMAL_BY_ID,
  FARM_AUTOMATIONS,
  FARM_BUILDINGS,
  FARM_CROPS,
  FARM_CROP_BY_ID,
  FARM_PEN_BOUNDS,
  FARM_PRODUCTS,
  FARM_RECIPES,
} from '../config/farmData.js?v=21';
import {
  breedFarmAnimal,
  buyCropSeed,
  buyFarmAnimal,
  buyFarmAutomation,
  canCraftFarmRecipe,
  collectAllFarmProducts,
  collectFarmAnimal,
  craftFarmRecipe,
  deliverFarmOrder,
  ensureFarmState,
  feedAllFarmAnimals,
  feedFarmAnimal,
  getBuildingCapacity,
  getBuildingOccupancy,
  getFarmMarketPrice,
  getFarmReadySummary,
  getFarmTotalStock,
  getGardenBonuses,
  getHouseBonuses,
  getUnlockedPlotCount,
  harvestAllCrops,
  harvestCrop,
  millFishIntoFeed,
  petFarmAnimal,
  plantCrop,
  rerollFarmOrders,
  sellAllFarmProducts,
  sellFarmAnimal,
  sellFarmItem,
  tickFarm,
  upgradeFarmBuilding,
  waterCrop,
} from '../core/farmSystems.js?v=21';
import { SEASON_BY_ID } from '../core/v3Systems.js?v=21';
import { renderFarmAnimalPortrait } from '../render/farmAnimalPortrait.js?v=21';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const fmt = (n) => Math.round(n || 0).toLocaleString('vi-VN');
const STAGE_LABELS = ['Con non', 'Trưởng thành', 'Quán quân ★'];

export class FarmController {
  constructor({ canvas, webgl3d, getSave, getAtmosphere, onExitFarm, onPersist, onToast, onPlaySound }) {
    this.canvas = canvas;
    this.webgl3d = webgl3d;
    this.getSave = getSave;
    this.getAtmosphere = getAtmosphere;
    this.onExitFarm = onExitFarm;
    this.onPersist = onPersist;
    this.onToast = onToast;
    this.onPlaySound = onPlaySound;

    this.active = false;
    this.drawerOpen = true;
    this.activeTab = 'animals'; // 'animals' | 'market' | 'vac' | 'orders' | 'upgrades'
    this.activeSeedId = 'crop_wheat';

    // 3D Farmer walking state
    this.player = { x: 0, z: -0.6, rotY: 0, walkPhase: 0, moving: false, targetX: null, targetZ: null };
    // 360° Free Orbit Camera state
    this.camera = { yaw: 0.14, targetYaw: 0.14, pitch: 0.56, targetPitch: 0.56, dist: 18.5, targetDist: 18.5 };
    this.keys = new Set();
    this.drag = { active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 };

    // Live interactive targets & floating feedback popups
    this.selectedTarget = null; // { kind: 'animal', uid } | { kind: 'plot', idx }
    this.hitZones = []; // Projected clickable screen regions rebuilt each frame
    this.floaters = []; // { x, y, z, text, color, life, maxLife }
    this._uiRefreshAccum = 0;

    this._bindDom();
    this._bindEvents();
  }

  _bindDom() {
    this.el = {
      root: document.getElementById('farm-hud'),
      coins: document.getElementById('farm-hud-coins'),
      meta: document.getElementById('farm-hud-meta'),
      readyBadge: document.getElementById('farm-hud-ready'),
      btnExit: document.getElementById('btn-farm-exit'),
      btnCollectAll: document.getElementById('btn-farm-collect-all'),
      btnFeedAll: document.getElementById('btn-farm-feed-all'),
      btnPlantAll: document.getElementById('btn-farm-plant-all'),
      btnToggleDrawer: document.getElementById('btn-farm-toggle-drawer'),
      drawer: document.getElementById('farm-drawer'),
      drawerTabs: document.getElementById('farm-drawer-tabs'),
      drawerBody: document.getElementById('farm-drawer-body'),
      contextCard: document.getElementById('farm-context-card'),
      minimapJump: document.getElementById('farm-quick-jumps'),
    };
  }

  _bindEvents() {
    this.el.btnExit?.addEventListener('click', () => this.exit());
    this.el.btnToggleDrawer?.addEventListener('click', () => {
      this.drawerOpen = !this.drawerOpen;
      this.el.drawer?.classList.toggle('collapsed', !this.drawerOpen);
      this.onPlaySound?.('click');
    });

    this.el.btnCollectAll?.addEventListener('click', () => {
      const save = this.getSave();
      const res = collectAllFarmProducts(save);
      if (!res.ok) {
        this.onToast?.('🌾 Hiện chưa có trứng/sữa hay cây chín để thu hoạch.', 'info', 2200);
        return;
      }
      this.onPlaySound?.('harvest');
      const parts = [];
      if (res.totalAnimalQty > 0) parts.push(`${res.totalAnimalQty} nông sản chuồng`);
      if (res.harvestedCrops > 0) parts.push(`${res.harvestedCrops} cây trồng`);
      this.spawnFloater(this.player.x, 2.2, this.player.z, `🧺 +${parts.join(' · ')}`, '#fde047');
      this.onToast?.(`🧺 Đã thu gom toàn trại: ${parts.join(' & ')}!`, 'gold', 2800);
      this.onPersist?.();
      this.renderHud(true);
    });

    this.el.btnFeedAll?.addEventListener('click', () => {
      const save = this.getSave();
      const res = feedAllFarmAnimals(save);
      if (!res.ok) {
        this.onToast?.('🍽️ Tất cả vật nuôi đều đang no, hoặc kho hết thức ăn phù hợp!', 'info', 2500);
        return;
      }
      this.onPlaySound?.('pet');
      this.spawnFloater(this.player.x, 2.2, this.player.z, `🍽️ Đã cho ${res.fed} thú ăn!`, '#86efac');
      this.onToast?.(`🍽️ Đã cho ${res.fed} vật nuôi ăn no nê!`, 'good', 2400);
      this.onPersist?.();
      this.renderHud(true);
    });

    this.el.btnPlantAll?.addEventListener('click', () => {
      const save = this.getSave();
      const farm = ensureFarmState(save);
      const unlocked = getUnlockedPlotCount(farm);
      let planted = 0;
      for (let i = 0; i < unlocked; i++) {
        if (!farm.plots[i]?.cropId) {
          const r = plantCrop(save, i, this.activeSeedId, { autoBuy: true });
          if (r.ok) planted++;
        }
      }
      if (planted > 0) {
        const crop = FARM_CROP_BY_ID[this.activeSeedId];
        this.onPlaySound?.('water');
        this.spawnFloater(0, 1.5, 4.5, `🌱 Gieo ${planted} ô ${crop?.name || ''}`, '#4ade80');
        this.onToast?.(`🌱 Đã gieo ${planted} luống ${crop?.icon || ''} ${crop?.name || ''} & tưới ẩm!`, 'good', 2400);
        this.onPersist?.();
        this.renderHud(true);
      } else {
        this.onToast?.('🌱 Không còn luống trống hoặc không đủ xu mua hạt!', 'info', 2200);
      }
    });

    // Quick-walk buttons to each 3D farm zone!
    this.el.minimapJump?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-farm-jump]');
      if (!btn) return;
      const target = btn.getAttribute('data-farm-jump');
      const spots = {
        house:   { x: 0, z: -11.5, yaw: 0 },
        center:  { x: 0, z: -0.6 },
        coop:    { x: -7.0, z: -7.5 },
        pond:    { x: -7.0, z: 6.2 },
        pigsty:  { x: 7.0, z: -7.5 },
        pasture: { x: 6.8, z: 6.8 },
        garden:  { x: 0, z: 1.6, yaw: Math.PI },
        apiary:  { x: 0, z: -9.5 },
      };
      const p = spots[target];
      if (p) {
        this.player.targetX = p.x;
        this.player.targetZ = p.z;
        if (Number.isFinite(p.yaw)) this.camera.targetYaw = p.yaw;
        this.onPlaySound?.('click');
      }
    });

    // Keyboard controls while in 3D Farm Mode
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const code = e.code;
      if (code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' || code.startsWith('Arrow')) {
        this.keys.add(code);
        this.player.targetX = null;
        this.player.targetZ = null;
        e.preventDefault();
        return;
      }
      if (code === 'KeyE' || code === 'Space') {
        e.preventDefault();
        this.interactNearest();
        return;
      }
      if (code === 'Digit0' || code === 'Numpad0' || code === 'Escape') {
        e.preventDefault();
        this.exit();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (!this.active) return;
      this.keys.delete(e.code);
    });

    // 3D Orbit Drag, Scroll Zoom, and Click-to-Walk / Click-to-Interact on the canvas
    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.active) return;
        this.drag.active = true;
        this.drag.moved = false;
        this.drag.startX = e.clientX;
        this.drag.startY = e.clientY;
        this.drag.lastX = e.clientX;
        this.drag.lastY = e.clientY;
      });

      window.addEventListener('pointermove', (e) => {
        if (!this.active || !this.drag.active) return;
        const dx = e.clientX - this.drag.lastX;
        const dy = e.clientY - this.drag.lastY;
        this.drag.lastX = e.clientX;
        this.drag.lastY = e.clientY;
        if (Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY) > 6) {
          this.drag.moved = true;
        }
        if (this.drag.moved) {
          this.camera.targetYaw -= dx * 0.0085;
          this.camera.targetPitch = clamp(this.camera.targetPitch + dy * 0.006, 0.25, 1.06);
        }
      });

      window.addEventListener('pointerup', (e) => {
        if (!this.active || !this.drag.active) return;
        const wasClick = !this.drag.moved;
        this.drag.active = false;
        if (wasClick && e.button === 0) {
          this._handleCanvasClick(e.clientX, e.clientY);
        }
      });

      this.canvas.addEventListener(
        'wheel',
        (e) => {
          if (!this.active) return;
          e.preventDefault();
          this.camera.targetDist = clamp(this.camera.targetDist + Math.sign(e.deltaY) * 1.45, 9.5, 31.0);
        },
        { passive: false }
      );
    }
  }

  enter() {
    if (this.active) return;
    const save = this.getSave();
    ensureFarmState(save);
    this.active = true;
    this.keys.clear();
    this.drag.active = false;
    this.el.root?.classList.remove('hidden');
    this.el.drawer?.classList.toggle('collapsed', !this.drawerOpen);
    this.onPlaySound?.('click');
    this.renderHud(true);
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.keys.clear();
    this.drag.active = false;
    this.el.root?.classList.add('hidden');
    this.onExitFarm?.();
  }

  spawnFloater(x, y, z, text, color = '#fde047') {
    this.floaters.push({ x, y, z, text, color, life: 1.8, maxLife: 1.8 });
    if (this.floaters.length > 24) this.floaters.shift();
  }

  _handleCanvasClick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    // 1) Check clickable 3D floating badges / entities first
    let bestHit = null;
    let bestDist = 42;
    for (const hz of this.hitZones) {
      const d = Math.hypot(sx - hz.x, sy - hz.y);
      if (d < bestDist) {
        bestDist = d;
        bestHit = hz;
      }
    }
    if (bestHit) {
      this._selectAndSmartAct(bestHit);
      return;
    }

    // 2) Raycast onto y = 0 farm ground plane -> snap to nearest entity within 1.5m OR walk there!
    const normX = sx / Math.max(1, rect.width);
    const normY = sy / Math.max(1, rect.height);
    const pt = this.webgl3d?.raycastGround(normX, normY, 0);
    if (!pt) return;

    const farm = ensureFarmState(this.getSave());
    // Check animals near click point
    for (const a of farm.animals) {
      if (Math.hypot(a.x - pt.x, a.z - pt.z) < 1.45) {
        this._selectAndSmartAct({ kind: 'animal', uid: a.uid, wx: a.x, wz: a.z });
        return;
      }
    }
    // Check unlocked plots near click point
    const unlocked = getUnlockedPlotCount(farm);
    for (let i = 0; i < unlocked; i++) {
      const p = farm.plots[i];
      if (Math.hypot(p.x - pt.x, p.z - pt.z) < 1.35) {
        this._selectAndSmartAct({ kind: 'plot', idx: i, wx: p.x, wz: p.z });
        return;
      }
    }

    // Walk smoothly toward clicked spot inside the farm valley!
    this.player.targetX = clamp(pt.x, -21.5, 21.5);
    this.player.targetZ = clamp(pt.z, -17.0, 15.5);
    this.selectedTarget = null;
    this.renderContextCard();
  }

  _selectAndSmartAct(hit) {
    const save = this.getSave();
    const farm = ensureFarmState(save);
    if (hit.kind === 'animal') {
      this.selectedTarget = { kind: 'animal', uid: hit.uid };
      const a = farm.animals.find((x) => x.uid === hit.uid);
      if (a) {
        // Walk near the animal if far away
        const dist = Math.hypot(a.x - this.player.x, a.z - this.player.z);
        if (dist > 4.5) {
          this.player.targetX = clamp(a.x + (this.player.x - a.x) * (2.6 / dist), -21, 21);
          this.player.targetZ = clamp(a.z + (this.player.z - a.z) * (2.6 / dist), -16.5, 15);
        }
        // Smart 1-click action: collect if ready, else pet or feed!
        if (a.readyProduct) {
          this._doCollectAnimal(a.uid);
        } else if (!FARM_ANIMAL_BY_ID[a.speciesId]?.noHunger && a.hunger < 55) {
          this._doFeedAnimal(a.uid);
        } else {
          this._doPetAnimal(a.uid);
        }
      }
    } else if (hit.kind === 'plot') {
      this.selectedTarget = { kind: 'plot', idx: hit.idx };
      const p = farm.plots[hit.idx];
      if (p) {
        const dist = Math.hypot(p.x - this.player.x, p.z - this.player.z);
        if (dist > 3.8) {
          this.player.targetX = clamp(p.x, -21, 21);
          this.player.targetZ = clamp(p.z - 1.5, -16.5, 15);
        }
        const crop = p.cropId ? FARM_CROP_BY_ID[p.cropId] : null;
        if (!p.cropId) {
          const r = plantCrop(save, hit.idx, this.activeSeedId, { autoBuy: true });
          if (r.ok) {
            this.onPlaySound?.('water');
            this.spawnFloater(p.x, 1.0, p.z, `🌱 +${r.crop.name}`, '#4ade80');
            this.onPersist?.();
          } else {
            this.onToast?.(r.reason, 'warn', 2200);
          }
        } else if (crop && p.growthSec >= crop.growSec) {
          const r = harvestCrop(save, hit.idx);
          if (r.ok) {
            this.onPlaySound?.('harvest');
            this.spawnFloater(p.x, 1.3, p.z, `${r.crop.icon} +${r.qty}${r.goldStar ? ' ★' : ''}`, r.goldStar ? '#fde047' : '#86efac');
            this.onPersist?.();
          }
        } else if (!p.watered) {
          waterCrop(save, hit.idx);
          this.onPlaySound?.('water');
          this.spawnFloater(p.x, 1.0, p.z, '💧 Đã tưới!', '#38bdf8');
          this.onPersist?.();
        }
      }
    }
    this.renderHud(true);
  }

  interactNearest() {
    const farm = ensureFarmState(this.getSave());
    let best = null;
    let bestD = 3.8;
    for (const a of farm.animals) {
      const d = Math.hypot(a.x - this.player.x, a.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'animal', uid: a.uid, wx: a.x, wz: a.z };
      }
    }
    const unlocked = getUnlockedPlotCount(farm);
    for (let i = 0; i < unlocked; i++) {
      const p = farm.plots[i];
      const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'plot', idx: i, wx: p.x, wz: p.z };
      }
    }
    if (best) {
      this._selectAndSmartAct(best);
    } else {
      this.onToast?.('🚶 Hãy đi lại gần vật nuôi hoặc luống đất rồi nhấn E / Click!', 'info', 2000);
    }
  }

  _doCollectAnimal(uid) {
    const save = this.getSave();
    const res = collectFarmAnimal(save, uid);
    if (!res.ok) return;
    const item = FARM_ALL_ITEMS_BY_ID[res.itemId];
    this.onPlaySound?.('harvest');
    this.spawnFloater(
      res.animal.x,
      1.8,
      res.animal.z,
      `${item?.icon || '🧺'} +${res.qty}${res.goldStar ? ' ★' : ''}${res.gotManure ? ' +🪴' : ''}`,
      res.goldStar ? '#fde047' : '#ffffff'
    );
    this.onToast?.(`🧺 Thu được ${res.qty}× ${item?.icon || ''} ${item?.name || ''}${res.goldStar ? ' (SAO VÀNG ★ ×2.5!)' : ''}!`, res.goldStar ? 'gold' : 'good', 2400);
    this.onPersist?.();
  }

  _doFeedAnimal(uid, feedId = null) {
    const save = this.getSave();
    const res = feedFarmAnimal(save, uid, feedId);
    if (!res.ok) {
      this.onToast?.(res.reason, 'warn', 2600);
      return;
    }
    const fi = FARM_ALL_ITEMS_BY_ID[res.feedId];
    this.onPlaySound?.('pet');
    this.spawnFloater(res.animal.x, 1.8, res.animal.z, `🍽️ ${fi?.icon || ''} +No${res.isPref ? ' ❤️' : ''}`, '#86efac');
    this.onPersist?.();
  }

  _doPetAnimal(uid) {
    const save = this.getSave();
    const res = petFarmAnimal(save, uid);
    if (!res.ok) return;
    this.onPlaySound?.('pet');
    this.spawnFloater(res.animal.x, 1.9, res.animal.z, '❤️ +14 Tình cảm!', '#fda4af');
    this.onPersist?.();
  }

  update(dt, atmosphere) {
    const save = this.getSave();
    const farm = ensureFarmState(save);
    if (!this.active) return;

    // 1) Step 3D farm simulation & animal AI kinematics
    const tickRes = tickFarm(save, dt, {
      weather: atmosphere?.weather || 'clear',
      season: atmosphere?.season || 'spring',
      cosmicEvent: atmosphere?.cosmicEvent || 'none',
      animate3D: true,
    });
    if (tickRes.autoCollected > 0) {
      this.spawnFloater(0, 2.2, -1.5, `🐕 Chó chăn đàn gom +${tickRes.autoCollected}`, '#fde047');
    }

    // 2) Smooth 360° orbit camera inertia
    const camRate = Math.min(1, dt * 11);
    this.camera.yaw += (this.camera.targetYaw - this.camera.yaw) * camRate;
    this.camera.pitch += (this.camera.targetPitch - this.camera.pitch) * camRate;
    this.camera.dist += (this.camera.targetDist - this.camera.dist) * camRate;

    // 3) Camera-relative WASD / Arrow movement OR Click-to-Walk target
    let moveRight = 0;
    let moveFwd = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;

    const speed = 7.4;
    if (moveRight !== 0 || moveFwd !== 0) {
      const len = Math.hypot(moveRight, moveFwd);
      moveRight /= len;
      moveFwd /= len;
      // Forward vector from camera toward player is (-sin(yaw), -cos(yaw)); Right is (cos(yaw), -sin(yaw))
      const sinY = Math.sin(this.camera.yaw);
      const cosY = Math.cos(this.camera.yaw);
      const vx = (-sinY * moveFwd + cosY * moveRight) * speed;
      const vz = (-cosY * moveFwd - sinY * moveRight) * speed;
      this.player.x = clamp(this.player.x + vx * dt, -21.5, 21.5);
      this.player.z = clamp(this.player.z + vz * dt, -17.0, 15.5);
      this.player.rotY = Math.atan2(vx, vz);
      this.player.walkPhase += dt * 9.5;
      this.player.moving = true;
    } else if (this.player.targetX !== null && this.player.targetZ !== null) {
      const dx = this.player.targetX - this.player.x;
      const dz = this.player.targetZ - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.28) {
        this.player.targetX = null;
        this.player.targetZ = null;
        this.player.moving = false;
      } else {
        const step = Math.min(dist, speed * dt);
        this.player.x = clamp(this.player.x + (dx / dist) * step, -21.5, 21.5);
        this.player.z = clamp(this.player.z + (dz / dist) * step, -17.0, 15.5);
        this.player.rotY = Math.atan2(dx, dz);
        this.player.walkPhase += dt * 9.5;
        this.player.moving = true;
      }
    } else {
      this.player.moving = false;
    }

    // 4) Update floating world popups
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i];
      fl.life -= dt;
      fl.y += dt * 1.15;
      if (fl.life <= 0) this.floaters.splice(i, 1);
    }

    this._uiRefreshAccum += dt;
    if (this._uiRefreshAccum >= 0.45) {
      this._uiRefreshAccum = 0;
      this.renderHud(false);
    }
  }

  getSelectedCoords() {
    if (!this.selectedTarget) return null;
    const farm = ensureFarmState(this.getSave());
    if (this.selectedTarget.kind === 'animal') {
      const a = farm.animals.find((x) => x.uid === this.selectedTarget.uid);
      return a ? { kind: 'animal', x: a.x, z: a.z } : null;
    }
    if (this.selectedTarget.kind === 'plot') {
      const p = farm.plots[this.selectedTarget.idx];
      return p ? { kind: 'plot', x: p.x, z: p.z } : null;
    }
    return null;
  }

  render3DAndOverlay(ctx, cssW, cssH, atmosphere) {
    if (!this.active) return;
    const save = this.getSave();
    const farm = ensureFarmState(save);
    const selCoords = this.getSelectedCoords();

    // 1) Full-Screen 3D WebGL Farm Scene!
    this.webgl3d?.renderFarm({
      farm,
      atmosphere,
      player: this.player,
      camera: this.camera,
      wardrobe: save.wardrobe || {},
      selectedTarget: selCoords,
    });

    // 2) Crisp 2D Screen-Space Floating Beacons, Labels & Weather Particles on top!
    ctx.clearRect(0, 0, cssW, cssH);
    this.hitZones = [];
    const proj = (x, y, z) => {
      const p = this.webgl3d?.projectWorld(x, y, z);
      if (!p || p.sx < -0.05 || p.sx > 1.05 || p.sy < -0.05 || p.sy > 1.05) return null;
      return { x: p.sx * cssW, y: p.sy * cssH, cw: p.cw };
    };

    const nowSec = performance.now() * 0.001;

    // Pen zone labels (subtle floating signs)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const houseB = getHouseBonuses(farm);
    const gardenB = getGardenBonuses(farm);
    const houseSignY = houseB.level >= 4 ? 12.8 : houseB.level >= 3 ? 9.1 : houseB.level >= 2 ? 7.3 : 5.5;
    const signs = [
      { x: 0, y: houseSignY, z: -22.0, text: `${houseB.level >= 4 ? '🏰' : '🏡'} ${houseB.tierName} (Cấp ${houseB.level})` },
      { x: -12.5, y: 3.1, z: -10.5, text: '🏠 Chuồng Gà' },
      { x: -12.5, y: 1.5, z: 6.5, text: '🦆 Ao Vịt' },
      { x: 12.5, y: 2.8, z: -10.5, text: '🐷 Chuồng Lợn' },
      { x: 15.0, y: 5.1, z: 4.6, text: '🐄 Đồng Cỏ & Nhà Kho' },
      { x: 0, y: 2.3, z: -13.2, text: '🐝 Vườn Ong & Xưởng VAC' },
      { x: 0, y: gardenB.level >= 4 ? 5.9 : 2.6, z: 6.4, text: `🌱 ${gardenB.tierName} (${gardenB.plotCount} ô)` },
    ];
    for (const s of signs) {
      const sp = proj(s.x, s.y, s.z);
      if (!sp) continue;
      ctx.font = '600 11px system-ui, sans-serif';
      const tw = ctx.measureText(s.text).width + 14;
      ctx.fillStyle = 'rgba(10, 22, 34, 0.56)';
      ctx.beginPath();
      ctx.roundRect(sp.x - tw * 0.5, sp.y - 11, tw, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#e2f1ff';
      ctx.fillText(s.text, sp.x, sp.y + 0.5);
    }

    // 3D Crop Plot beacons
    const unlocked = getUnlockedPlotCount(farm);
    for (let i = 0; i < unlocked; i++) {
      const p = farm.plots[i];
      const crop = p.cropId ? FARM_CROP_BY_ID[p.cropId] : null;
      const ripe = crop && p.growthSec >= crop.growSec;
      const sp = proj(p.x, ripe ? 1.55 : 0.95, p.z);
      if (!sp) continue;
      this.hitZones.push({ kind: 'plot', idx: i, x: sp.x, y: sp.y, wx: p.x, wz: p.z });

      if (ripe) {
        const bob = Math.sin(nowSec * 5 + i) * 3;
        this._drawBubble(ctx, sp.x, sp.y + bob, `${crop.icon} Thu hoạch!`, '#facc15', '#1c1917');
      } else if (crop) {
        const pct = Math.round((p.growthSec / crop.growSec) * 100);
        this._drawBubble(ctx, sp.x, sp.y, `${crop.icon} ${pct}%${p.watered ? '' : ' 💧'}`, 'rgba(15, 23, 42, 0.72)', '#e2e8f0', true);
      } else if (Math.hypot(p.x - this.player.x, p.z - this.player.z) < 6.5) {
        this._drawBubble(ctx, sp.x, sp.y, '+ Gieo hạt', 'rgba(22, 101, 52, 0.78)', '#dcfce7', true);
      }
    }

    // 3D Animal floating beacons (Ready Egg/Milk/Truffle/Wool/Honey, Hungry warning, Mutant crown!)
    for (const a of farm.animals) {
      const spec = FARM_ANIMAL_BY_ID[a.speciesId];
      if (!spec) continue;
      const yOff = a.speciesId === 'cow' ? 2.15 : a.speciesId === 'bee' ? 2.0 : 1.55;
      const sp = proj(a.x, yOff, a.z);
      if (!sp) continue;
      this.hitZones.push({ kind: 'animal', uid: a.uid, x: sp.x, y: sp.y, wx: a.x, wz: a.z });

      const isSel = this.selectedTarget?.kind === 'animal' && this.selectedTarget.uid === a.uid;
      if (a.readyProduct) {
        const pi = FARM_ALL_ITEMS_BY_ID[a.readyProduct.itemId];
        const bob = Math.sin(nowSec * 5.2 + a.x) * 3.5;
        const lbl = `${pi?.icon || '🧺'}${a.readyProduct.goldStar ? ' ★' : ''}`;
        this._drawBubble(ctx, sp.x, sp.y + bob, lbl, a.readyProduct.goldStar ? '#f59e0b' : '#fef08a', '#1c1917');
      } else if (!spec.noHunger && a.hunger < 38) {
        this._drawBubble(ctx, sp.x, sp.y, '🍽️ Đói!', '#ef4444', '#ffffff', true);
      } else if (isSel || a.mutant) {
        const lbl = `${a.mutant ? '✨ ' : ''}${a.name} · ❤️${Math.round(a.affection)}`;
        this._drawBubble(ctx, sp.x, sp.y, lbl, isSel ? 'rgba(14, 116, 144, 0.88)' : 'rgba(146, 64, 14, 0.82)', '#fef9c3', true);
      }
    }

    // Rising world popups (+🥚, +❤️, +xu)
    for (const fl of this.floaters) {
      const sp = proj(fl.x, fl.y, fl.z);
      if (!sp) continue;
      const alpha = clamp(fl.life / fl.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(8, 15, 28, 0.72)';
      ctx.fillText(fl.text, sp.x + 1, sp.y + 1);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, sp.x, sp.y);
    }
    ctx.globalAlpha = 1;

    // Gentle rain streaks when raining in 3D Farm
    if ((atmosphere?.rainIntensity || 0) > 0.15) {
      ctx.strokeStyle = 'rgba(200, 230, 255, 0.28)';
      ctx.lineWidth = 1.2;
      const n = Math.round(45 * atmosphere.rainIntensity);
      for (let i = 0; i < n; i++) {
        const rx = ((i * 197 + nowSec * 420) % (cssW + 80)) - 40;
        const ry = ((i * 131 + nowSec * 980) % (cssH + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 18);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawBubble(ctx, x, y, text, bg, fg, compact = false) {
    ctx.font = compact ? '600 11px system-ui, sans-serif' : '700 12px system-ui, sans-serif';
    const w = ctx.measureText(text).width + (compact ? 12 : 16);
    const h = compact ? 20 : 24;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, h * 0.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.fillText(text, x, y + 0.5);
  }

  renderHud(rebuildDrawer = false) {
    if (!this.active) return;
    const save = this.getSave();
    const farm = ensureFarmState(save);
    const atmo = this.getAtmosphere?.() || { season: 'spring', periodLabel: 'Ban ngày' };
    const seasonInfo = SEASON_BY_ID[atmo.season] || { icon: '🌸', name: 'Xuân' };
    const summary = getFarmReadySummary(farm);

    if (this.el.coins) this.el.coins.textContent = `${fmt(save.coins)} xu`;
    if (this.el.meta) {
      const hb = getHouseBonuses(farm);
      const gb = getGardenBonuses(farm);
      this.el.meta.textContent = `${seasonInfo.icon} Mùa ${seasonInfo.name} · 🏡 ${hb.tierName} (Lv${hb.level}) · 🐾 ${farm.animals.length} thú · 🌱 ${gb.plotCount} ô`;
    }
    if (this.el.readyBadge) {
      this.el.readyBadge.textContent = summary.totalReady > 0 ? `🧺 ${summary.totalReady} sẵn sàng` : '✨ Trại đang lớn';
      this.el.readyBadge.classList.toggle('has-ready', summary.totalReady > 0);
    }

    this.renderContextCard();
    if (rebuildDrawer) {
      this._renderDrawer(save, farm, atmo.season || 'spring');
    }
  }

  renderContextCard() {
    const el = this.el.contextCard;
    if (!el) return;
    if (!this.selectedTarget) {
      el.classList.add('hidden');
      return;
    }
    const save = this.getSave();
    const farm = ensureFarmState(save);
    el.classList.remove('hidden');

    if (this.selectedTarget.kind === 'animal') {
      const a = farm.animals.find((x) => x.uid === this.selectedTarget.uid);
      if (!a) {
        el.classList.add('hidden');
        return;
      }
      const spec = FARM_ANIMAL_BY_ID[a.speciesId];
      const pi = FARM_ALL_ITEMS_BY_ID[spec.productId];
      const growPct = a.stage >= 2 ? 100 : Math.min(100, Math.round((a.growthSec / (spec.growSec * (a.stage === 1 ? 2 : 1))) * 100));
      const sellVal = Math.round((a.stage >= 2 ? spec.sellTrophy : a.stage >= 1 ? spec.sellAdult : spec.buyCost * 0.55) * (a.mutant ? 2.4 : 1));

      el.innerHTML = `
        <div class="fc-head-wrap">
          <canvas class="farm-animal-portrait fc-portrait" width="96" height="96"></canvas>
          <div class="fc-head-info">
            <div class="fc-head">
              <strong>${a.name}</strong>
              <span class="fc-tag">${STAGE_LABELS[a.stage] || ''}${a.mutant ? ' · ✨ Đột biến' : ''}</span>
            </div>
            <div class="fc-bars">
              <span>🍽️ No: <strong>${Math.round(a.hunger)}%</strong></span>
              <span>❤️ Tình cảm: <strong>${Math.round(a.affection)}/100</strong></span>
              <span>📈 Lớn: <strong>${growPct}%</strong></span>
            </div>
          </div>
        </div>
        ${a.fishFeedBoostSec > 0 ? `<div class="fc-boost">🐟 Đang hưởng buff Cám Đạm Cá (lớn ×1.5 & +30% ★)</div>` : ''}
        <div class="fc-actions">
          ${a.readyProduct ? `<button class="small-btn primary" data-fc-act="collect">🧺 Thu ${pi?.icon || ''}${a.readyProduct.goldStar ? ' ★' : ''}</button>` : ''}
          ${!spec.noHunger ? `<button class="small-btn" data-fc-act="feed">🍽️ Cho ăn</button>` : ''}
          <button class="small-btn alt" data-fc-act="pet">❤️ Vuốt ve</button>
          ${a.stage >= 1 ? `<button class="small-btn alt" data-fc-act="breed">🐣 Nhân giống</button>` : ''}
          <button class="small-btn danger" data-fc-act="sell">💰 Bán (${fmt(sellVal)} xu)</button>
        </div>
      `;
      renderFarmAnimalPortrait(el.querySelector('.fc-portrait'), a.speciesId, { stage: a.stage, mutant: a.mutant });
      el.querySelectorAll('[data-fc-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-fc-act');
          if (act === 'collect') this._doCollectAnimal(a.uid);
          else if (act === 'feed') this._doFeedAnimal(a.uid);
          else if (act === 'pet') this._doPetAnimal(a.uid);
          else if (act === 'breed') {
            const r = breedFarmAnimal(save, a.uid, { cosmicEvent: this.getAtmosphere?.()?.cosmicEvent || 'none' });
            if (r.ok) {
              this.onPlaySound?.('harvest');
              this.onToast?.(`🐣 Nhân giống thành công ${r.isMutant ? `✨ BIẾN THỂ HIẾM ${r.spec.mutantName}!` : r.spec.name}!`, r.isMutant ? 'gold' : 'good', 3400);
              this.onPersist?.();
            } else this.onToast?.(r.reason, 'warn', 2600);
          } else if (act === 'sell') {
            const r = sellFarmAnimal(save, a.uid);
            if (r.ok) {
              this.selectedTarget = null;
              this.onPlaySound?.('coin');
              this.onToast?.(`💰 Đã xuất chuồng ${r.animal.name} thu về +${fmt(r.payout)} xu!`, 'gold', 2800);
              this.onPersist?.();
            }
          }
          this.renderHud(true);
        });
      });
    } else if (this.selectedTarget.kind === 'plot') {
      const p = farm.plots[this.selectedTarget.idx];
      if (!p) return;
      const crop = p.cropId ? FARM_CROP_BY_ID[p.cropId] : null;
      const pct = crop ? Math.min(100, Math.round((p.growthSec / crop.growSec) * 100)) : 0;
      const ripe = crop && pct >= 100;
      el.innerHTML = `
        <div class="fc-head">
          <strong>${crop ? `${crop.icon} ${crop.name}` : '🟫 Ô Đất Trống'} (Ô #${p.idx + 1})</strong>
          <span class="fc-tag">${crop ? (ripe ? '✨ Chín rộ!' : `${pct}% · ${p.watered ? '💧 Đủ ẩm' : '☀️ Cần tưới'}`) : 'Sẵn sàng gieo'}</span>
        </div>
        <div class="fc-actions">
          ${!crop ? FARM_CROPS.map((c) => `<button class="small-btn" data-fc-plant="${c.id}">${c.icon} ${c.name.split(' ')[0]} (${farm.seeds[c.id] || 0})</button>`).join('') : ''}
          ${crop && !ripe && !p.watered ? `<button class="small-btn primary" data-fc-water="1">💧 Tưới nước</button>` : ''}
          ${ripe ? `<button class="small-btn primary" data-fc-harvest="1">🌾 Thu hoạch ngay!</button>` : ''}
        </div>
      `;
      el.querySelectorAll('[data-fc-plant]').forEach((b) => {
        b.addEventListener('click', () => {
          const cid = b.getAttribute('data-fc-plant');
          this.activeSeedId = cid;
          const r = plantCrop(save, p.idx, cid, { autoBuy: true });
          if (r.ok) {
            this.onPlaySound?.('water');
            this.spawnFloater(p.x, 1.0, p.z, `🌱 ${r.crop.icon}`, '#4ade80');
            this.onPersist?.();
          } else this.onToast?.(r.reason, 'warn', 2400);
          this.renderHud(true);
        });
      });
      el.querySelector('[data-fc-water]')?.addEventListener('click', () => {
        waterCrop(save, p.idx);
        this.onPlaySound?.('water');
        this.spawnFloater(p.x, 1.0, p.z, '💧 Đủ ẩm!', '#38bdf8');
        this.onPersist?.();
        this.renderHud(true);
      });
      el.querySelector('[data-fc-harvest]')?.addEventListener('click', () => {
        const r = harvestCrop(save, p.idx);
        if (r.ok) {
          this.onPlaySound?.('harvest');
          this.spawnFloater(p.x, 1.3, p.z, `${r.crop.icon} +${r.qty}${r.goldStar ? ' ★' : ''}`, '#fde047');
          this.onPersist?.();
        }
        this.renderHud(true);
      });
    }
  }

  _renderDrawer(save, farm, season) {
    const tabs = [
      { id: 'animals',  label: '🐄 Thú Nuôi' },
      { id: 'market',   label: '🌱 Vườn & Kho' },
      { id: 'vac',      label: '🏭 Xưởng VAC' },
      { id: 'orders',   label: '📦 Đơn Hàng' },
      { id: 'upgrades', label: '🏗️ Nâng Cấp' },
    ];
    if (this.el.drawerTabs) {
      this.el.drawerTabs.innerHTML = '';
      for (const t of tabs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `farm-tab-btn ${this.activeTab === t.id ? 'active' : ''}`;
        b.textContent = t.label;
        b.addEventListener('click', () => {
          this.activeTab = t.id;
          this.onPlaySound?.('click');
          this._renderDrawer(save, farm, season);
        });
        this.el.drawerTabs.appendChild(b);
      }
    }

    const body = this.el.drawerBody;
    if (!body) return;
    body.innerHTML = '';

    if (this.activeTab === 'animals') {
      this._renderTabAnimals(body, save, farm);
    } else if (this.activeTab === 'market') {
      this._renderTabMarket(body, save, farm, season);
    } else if (this.activeTab === 'vac') {
      this._renderTabVac(body, save, farm);
    } else if (this.activeTab === 'orders') {
      this._renderTabOrders(body, save, farm);
    } else {
      this._renderTabUpgrades(body, save, farm);
    }
  }

  _renderTabAnimals(body, save, farm) {
    body.innerHTML = `<div class="farm-sec-title">🛒 Mua 7 Loài Vật Nuôi 3D (có tỷ lệ nở Biến thể Đột biến!)</div>`;
    for (const sp of FARM_ANIMALS) {
      const occ = getBuildingOccupancy(farm, sp.building);
      const cap = getBuildingCapacity(farm, sp.building);
      const prod = FARM_ALL_ITEMS_BY_ID[sp.productId];
      const card = document.createElement('div');
      card.className = 'farm-item-card';
      card.innerHTML = `
        <div class="farm-card-media-row">
          <canvas class="farm-animal-portrait shop-portrait" width="96" height="96"></canvas>
          <div class="farm-card-media-body">
            <div class="farm-item-top">
              <strong>${sp.name}</strong>
              <span class="farm-pill">${occ}/${cap} chỗ</span>
            </div>
            <div class="farm-item-desc">${sp.desc}</div>
          </div>
        </div>
        <div class="farm-item-foot">
          <span class="farm-sub">Cho: ${prod?.icon || ''} ${prod?.name || ''} · Hiếm: ${sp.mutantName}</span>
          <button type="button" class="small-btn primary" ${occ >= cap || save.coins < sp.buyCost ? 'disabled' : ''}>Mua · ${fmt(sp.buyCost)} xu</button>
        </div>
      `;
      renderFarmAnimalPortrait(card.querySelector('.shop-portrait'), sp.id, { stage: 1, mutant: false });
      card.querySelector('button')?.addEventListener('click', () => {
        const res = buyFarmAnimal(save, sp.id, { cosmicEvent: this.getAtmosphere?.()?.cosmicEvent || 'none' });
        if (res.ok) {
          this.onPlaySound?.('harvest');
          this.spawnFloater(res.animal.x, 1.8, res.animal.z, res.isMutant ? `✨ ${sp.mutantName}!` : `+1 ${sp.name}`, res.isMutant ? '#fde047' : '#86efac');
          this.onToast?.(`🎉 Đã thả ${res.isMutant ? `BIẾN THỂ HIẾM ${sp.mutantIcon} ${sp.mutantName}` : `${sp.icon} ${sp.name}`} vào chuồng 3D!`, res.isMutant ? 'gold' : 'good', 3200);
          this.onPersist?.();
          this.renderHud(true);
        } else {
          this.onToast?.(res.reason, 'warn', 2600);
        }
      });
      body.appendChild(card);
    }

    // Current herd quick-list
    const hTitle = document.createElement('div');
    hTitle.className = 'farm-sec-title';
    hTitle.textContent = `🐾 Đàn Vật Nuôi Hiện Tại (${farm.animals.length} con — bấm để đi tới)`;
    body.appendChild(hTitle);
    for (const a of farm.animals) {
      const sp = FARM_ANIMAL_BY_ID[a.speciesId];
      if (!sp) continue;
      const row = document.createElement('div');
      row.className = 'farm-mini-row';
      row.innerHTML = `
        <span>${a.mutant ? sp.mutantIcon : sp.icon} <strong>${a.name}</strong> <small>(${STAGE_LABELS[a.stage]} · ❤️${Math.round(a.affection)})</small></span>
        <button type="button" class="small-btn alt">${a.readyProduct ? '🧺 Thu' : '👀 Xem'}</button>
      `;
      row.querySelector('button')?.addEventListener('click', () => {
        this._selectAndSmartAct({ kind: 'animal', uid: a.uid, wx: a.x, wz: a.z });
      });
      body.appendChild(row);
    }
  }

  _renderTabMarket(body, save, farm, season) {
    body.innerHTML = `<div class="farm-sec-title">🌱 Chọn Hạt Gieo Nhanh & Mua Hạt Giống (×5)</div>`;
    for (const c of FARM_CROPS) {
      const haveSeeds = farm.seeds[c.id] || 0;
      const isAct = this.activeSeedId === c.id;
      const card = document.createElement('div');
      card.className = `farm-item-card ${isAct ? 'is-selected' : ''}`;
      card.innerHTML = `
        <div class="farm-item-top">
          <strong>${c.icon} ${c.name}</strong>
          <span class="farm-pill">Hạt: ${haveSeeds} · ${c.growSec}s</span>
        </div>
        <div class="farm-item-desc">${c.desc}</div>
        <div class="farm-item-foot">
          <button type="button" class="small-btn ${isAct ? 'primary' : 'alt'}" data-pick="1">${isAct ? '✓ Đang chọn gieo' : 'Chọn gieo'}</button>
          <button type="button" class="small-btn" data-buy="1" ${save.coins < c.seedCost * 5 ? 'disabled' : ''}>+5 hạt (${fmt(c.seedCost * 5)} xu)</button>
        </div>
      `;
      card.querySelector('[data-pick]')?.addEventListener('click', () => {
        this.activeSeedId = c.id;
        this.onPlaySound?.('click');
        this._renderDrawer(save, farm, season);
      });
      card.querySelector('[data-buy]')?.addEventListener('click', () => {
        const r = buyCropSeed(save, c.id, 5);
        if (r.ok) {
          this.onPlaySound?.('coin');
          this.onPersist?.();
          this.renderHud(true);
        } else this.onToast?.(r.reason, 'warn', 2200);
      });
      body.appendChild(card);
    }

    // Inventory & Seasonal Market Selling
    const invHead = document.createElement('div');
    invHead.className = 'farm-sec-title farm-row-between';
    invHead.innerHTML = `<span>🏪 Kho & Chợ Nông Sản (Mùa Hot +30%)</span><button type="button" class="small-btn primary" id="btn-farm-sell-all">💰 Bán hết thành phẩm</button>`;
    body.appendChild(invHead);
    invHead.querySelector('#btn-farm-sell-all')?.addEventListener('click', () => {
      const r = sellAllFarmProducts(save, season);
      if (r.ok) {
        this.onPlaySound?.('coin');
        this.onToast?.(`💰 Đã bán ${r.totalItems} nông sản thu về +${fmt(r.totalCoins)} xu!`, 'gold', 3000);
        this.onPersist?.();
        this.renderHud(true);
      } else this.onToast?.('🏪 Chưa có nông sản thành phẩm trong kho để bán!', 'info', 2200);
    });

    const allCatalog = [...FARM_PRODUCTS, ...FARM_CROPS];
    let anyStock = false;
    for (const item of allCatalog) {
      for (const gold of [true, false]) {
        const qty = (gold ? farm.goldInventory[item.id] : farm.inventory[item.id]) || 0;
        if (qty <= 0) continue;
        anyStock = true;
        const unit = getFarmMarketPrice(item.id, season, gold, farm);
        const hot = item.bestSeason === season;
        const row = document.createElement('div');
        row.className = 'farm-mini-row';
        row.innerHTML = `
          <span>${item.icon} <strong>${item.name}${gold ? ' ★' : ''}</strong> ×${qty} ${hot ? '<em class="hot-tag">🔥+30%</em>' : ''}</span>
          <button type="button" class="small-btn alt">Bán (+${fmt(unit * qty)} xu)</button>
        `;
        row.querySelector('button')?.addEventListener('click', () => {
          const r = sellFarmItem(save, item.id, { goldStar: gold, season });
          if (r.ok) {
            this.onPlaySound?.('coin');
            this.onToast?.(`💰 Bán ${r.sold}× ${item.name}${gold ? ' ★' : ''} (+${fmt(r.total)} xu)!`, 'gold', 2200);
            this.onPersist?.();
            this.renderHud(true);
          }
        });
        body.appendChild(row);
      }
    }
    if (!anyStock) {
      const empty = document.createElement('div');
      empty.className = 'farm-empty';
      empty.textContent = 'Kho đang trống — hãy thu hoạch cây trồng & vật nuôi!';
      body.appendChild(empty);
    }
  }

  _renderTabVac(body, save, farm) {
    // 1) Ao -> Chuồng: Mill caught Keepnet fish into High-Protein Fish-Meal Feed!
    const netCount = (save.keepnet || []).length;
    const millCard = document.createElement('div');
    millCard.className = 'farm-item-card is-highlight';
    millCard.innerHTML = `
      <div class="farm-item-top">
        <strong>🐟➡️🌾 Xay Cá Rọng → Cám Đạm Cá VAC</strong>
        <span class="farm-pill">Rọng: ${netCount} cá</span>
      </div>
      <div class="farm-item-desc">Xay 1 con cá trong Rọng thành 2–10 túi Cám Đạm Cá (vật nuôi lớn ×1.5 & tăng +30% nông sản Sao Vàng ★!). Kho hiện có: <strong>${getFarmTotalStock(farm, 'farm_fish_feed')}</strong> túi.</div>
      <div class="farm-item-foot">
        <span class="farm-sub">Ưu tiên xay cá thường, giữ lại cá Huyền thoại/Boss</span>
        <button type="button" class="small-btn primary" ${netCount <= 0 ? 'disabled' : ''}>Xay 1 cá ngay</button>
      </div>
    `;
    millCard.querySelector('button')?.addEventListener('click', () => {
      const r = millFishIntoFeed(save);
      if (r.ok) {
        this.onPlaySound?.('harvest');
        this.onToast?.(`🐟 Đã xay ${r.fishName} thành +${r.yieldFeed} túi Cám Đạm Cá VAC!`, 'good', 2600);
        this.onPersist?.();
        this.renderHud(true);
      } else this.onToast?.(r.reason, 'warn', 2400);
    });
    body.appendChild(millCard);

    // 2) Artisan Processing, VIP Fishing Baits/Nests & VAC Cooked Meals
    const groups = [
      { id: 'vac_fishing', title: '🪱 Chuồng → Ao: Mồi Trùn Quế & Thính Câu Cá VIP' },
      { id: 'artisan',     title: '🧀 Xưởng Chế Biến Thủ Công (Lãi cao)' },
      { id: 'vac_meal',    title: '🍳 Bếp Nông Trại VAC: Món Ăn Buff Săn Boss' },
    ];
    for (const g of groups) {
      const gt = document.createElement('div');
      gt.className = 'farm-sec-title';
      gt.textContent = g.title;
      body.appendChild(gt);
      for (const rec of FARM_RECIPES.filter((r) => r.group === g.id)) {
        const chk = canCraftFarmRecipe(save, rec.id);
        const card = document.createElement('div');
        card.className = 'farm-item-card';
        card.innerHTML = `
          <div class="farm-item-top">
            <strong>${rec.icon} ${rec.name}</strong>
            <span class="farm-pill">×${rec.outputQty}</span>
          </div>
          <div class="farm-item-desc">${rec.desc}</div>
          <div class="farm-item-foot">
            <span class="farm-sub">${chk.ok ? '✅ Đủ nguyên liệu' : `Thiếu: ${chk.missing.join(', ')}`}</span>
            <button type="button" class="small-btn primary" ${chk.ok ? '' : 'disabled'}>Chế tạo</button>
          </div>
        `;
        card.querySelector('button')?.addEventListener('click', () => {
          const r = craftFarmRecipe(save, rec.id);
          if (r.ok) {
            this.onPlaySound?.('harvest');
            this.onToast?.(`✨ Đã chế tạo ${rec.outputQty}× ${rec.icon} ${rec.name}!`, 'gold', 2800);
            this.onPersist?.();
            this.renderHud(true);
          } else this.onToast?.(r.reason, 'warn', 2400);
        });
        body.appendChild(card);
      }
    }
  }

  _renderTabOrders(body, save, farm) {
    const head = document.createElement('div');
    head.className = 'farm-sec-title farm-row-between';
    head.innerHTML = `<span>📦 Đơn Hàng Giao Tận Nơi (Đã xong: ${farm.stats.totalOrdersDone || 0})</span><button type="button" class="small-btn alt" id="btn-farm-reroll">🔄 Đổi đơn</button>`;
    body.appendChild(head);
    head.querySelector('#btn-farm-reroll')?.addEventListener('click', () => {
      rerollFarmOrders(save);
      this.onPlaySound?.('click');
      this.onPersist?.();
      this.renderHud(true);
    });

    for (const ord of farm.orders || []) {
      let ready = !ord.completed;
      const reqChips = Object.entries(ord.reqs).map(([id, need]) => {
        const have = getFarmTotalStock(farm, id);
        if (have < need) ready = false;
        const item = FARM_ALL_ITEMS_BY_ID[id];
        return `<span class="farm-req ${have >= need ? 'ok' : ''}">${item?.icon || ''} ${item?.name || id} ${have}/${need}</span>`;
      });
      const card = document.createElement('div');
      card.className = `farm-item-card ${ord.completed ? 'is-done' : ''}`;
      card.innerHTML = `
        <div class="farm-item-top">
          <strong>${ord.icon} ${ord.title}</strong>
          <span class="farm-pill">+${fmt(ord.rewardCoins)} xu · +${ord.rewardXp} XP</span>
        </div>
        <div class="farm-req-list">${reqChips.join('')}</div>
        <div class="farm-item-foot">
          <span class="farm-sub">${ord.completed ? '✅ Đã giao xong' : ready ? '🚚 Sẵn sàng giao!' : 'Đang gom nông sản...'}</span>
          <button type="button" class="small-btn primary" ${ready ? '' : 'disabled'}>${ord.completed ? 'Đã nhận' : '🚚 Giao hàng'}</button>
        </div>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        const r = deliverFarmOrder(save, ord.id);
        if (r.ok) {
          this.onPlaySound?.('coin');
          this.onToast?.(`🚚 Hoàn thành "${ord.title}" · Nhận +${fmt(ord.rewardCoins)} xu & +${ord.rewardXp} XP!`, 'gold', 3400);
          this.onPersist?.();
          this.renderHud(true);
        } else this.onToast?.(r.reason, 'warn', 2400);
      });
      body.appendChild(card);
    }
  }

  _renderTabUpgrades(body, save, farm) {
    body.innerHTML = `<div class="farm-sec-title">🏗️ Nâng Cấp Nhà Chính, Vườn & Chuồng 3D (Biến hình kiến trúc thật!)</div>`;
    for (const b of FARM_BUILDINGS) {
      const lv = farm.buildings[b.id] || 1;
      const maxed = lv >= b.maxLevel;
      const cost = maxed ? 0 : b.costs[lv];
      const curTier = b.tierNames?.[lv - 1] || `Cấp ${lv}`;
      const nextTier = maxed ? null : b.tierNames?.[lv] || `Cấp ${lv + 1}`;
      const nextDesc = maxed ? (b.tierDescs?.[lv - 1] || b.desc) : (b.tierDescs?.[lv] || b.desc);
      const capNow = b.capacities[lv - 1];
      const capNext = maxed ? capNow : b.capacities[lv];
      const subText =
        b.id === 'house'
          ? `Hiện tại: ${curTier}${maxed ? ' (Tối đa)' : ` → ${nextTier}`}`
          : b.id === 'garden'
          ? `Luống cây: ${capNow} ô${maxed ? ' (Nhà kính 16 ô)' : ` → ${capNext} ô (${nextTier})`}`
          : `Sức chứa: ${capNow}${maxed ? ' (Tối đa)' : ` → ${capNext} (${nextTier})`}`;
      const card = document.createElement('div');
      card.className = `farm-item-card ${b.id === 'house' || b.id === 'garden' ? 'is-highlight' : ''}`;
      card.innerHTML = `
        <div class="farm-item-top">
          <strong>${b.icon} ${b.name}</strong>
          <span class="farm-pill">Cấp ${lv}/${b.maxLevel}</span>
        </div>
        <div class="farm-item-desc">${nextDesc}</div>
        <div class="farm-item-foot">
          <span class="farm-sub">${subText}</span>
          <button type="button" class="small-btn primary" ${maxed || save.coins < cost ? 'disabled' : ''}>${maxed ? '✓ Tối đa' : `Nâng cấp · ${fmt(cost)} xu`}</button>
        </div>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        const r = upgradeFarmBuilding(save, b.id);
        if (r.ok) {
          this.onPlaySound?.('build');
          const newTierName = b.tierNames?.[r.newLevel - 1] || `Cấp ${r.newLevel}`;
          if (b.id === 'house') {
            this.player.targetX = 0;
            this.player.targetZ = -11.5;
            this.camera.targetYaw = 0;
            this.camera.targetDist = 20;
            this.spawnFloater(0, 6.2, -19.5, `🏰 ${newTierName}!`, '#fde047');
          } else if (b.id === 'garden') {
            this.player.targetX = 0;
            this.player.targetZ = 1.6;
            this.camera.targetYaw = Math.PI;
            this.camera.targetDist = 20;
            this.spawnFloater(0, 2.8, 5.8, `🌱 ${newTierName}!`, '#86efac');
          }
          this.onToast?.(`🏗️ Đã xây xong ${newTierName} (${b.name} Cấp ${r.newLevel})! Hình ảnh 3D đã thay đổi!`, 'gold', 3800);
          this.onPersist?.();
          this.renderHud(true);
        } else this.onToast?.(r.reason, 'warn', 2400);
      });
      body.appendChild(card);
    }

    const aTitle = document.createElement('div');
    aTitle.className = 'farm-sec-title';
    aTitle.textContent = '🤖 Hệ Thống Tự Động Hóa (Chạy cả khi bạn đang câu cá!)';
    body.appendChild(aTitle);
    for (const auto of FARM_AUTOMATIONS) {
      const owned = Boolean(farm.automations[auto.id]);
      const card = document.createElement('div');
      card.className = `farm-item-card ${owned ? 'is-done' : ''}`;
      card.innerHTML = `
        <div class="farm-item-top">
          <strong>${auto.icon} ${auto.name}</strong>
          <span class="farm-pill">${owned ? '✅ Đang hoạt động' : `${fmt(auto.cost)} xu`}</span>
        </div>
        <div class="farm-item-desc">${auto.desc}</div>
        <div class="farm-item-foot">
          <span class="farm-sub">${owned ? 'Đã kích hoạt vĩnh viễn' : 'Hiệu lực toàn nông trại'}</span>
          <button type="button" class="small-btn primary" ${owned || save.coins < auto.cost ? 'disabled' : ''}>${owned ? 'Đã sở hữu' : 'Mua ngay'}</button>
        </div>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        const r = buyFarmAutomation(save, auto.id);
        if (r.ok) {
          this.onPlaySound?.('build');
          this.onToast?.(`🎉 Đã kích hoạt ${auto.icon} ${auto.name} trên Nông Trại 3D!`, 'gold', 3600);
          this.onPersist?.();
          this.renderHud(true);
        } else this.onToast?.(r.reason, 'warn', 2400);
      });
      body.appendChild(card);
    }
  }
}
