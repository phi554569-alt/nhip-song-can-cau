/**
 * Interactive RPG Inventory & Character Loadout View:
 * - Left pane: Live portrait of the angler character (with active outfit, rod, net & needs)
 *   surrounded by 6 Equipment Drop Slots (Cần, Máy, Dây, Vợt, Mồi, Ổ nhử) + total stat summary.
 * - Right pane: Filterable grid of ALL currently owned / in-stock items.
 * - Full Drag-and-Drop (HTML5 Desktop Drag & Drop + Touch Pointer Ghost Drag for mobile):
 *   * Drag any owned equipment/bait/nest onto its matching character slot (or onto the character!) to equip.
 *   * Drag any food/drink onto the character portrait to eat/drink immediately.
 *   * Drag an equipped slot back into the bag to revert to basic starter gear.
 *   * Also supports quick one-click "Trang bị" / "Dùng" buttons for convenience.
 */

import { DEFAULT_EQUIP, ITEMS_BY_ID, SHOP_TABS, VAC_MEAL_ITEMS, getPlayerGearStats, isOwned } from '../config/gear.js?v=21';
import { ensureDurability, getRepairCost } from '../core/progression.js?v=21';
import { drawDetailedFishingRod } from '../render/rodRenderer.js?v=21';

export const EQUIP_SLOTS = [
  { id: 'rod', label: 'Cần câu', icon: '🎣', side: 'left' },
  { id: 'reel', label: 'Máy câu', icon: '⚙️', side: 'left' },
  { id: 'line', label: 'Dây câu', icon: '🧵', side: 'left' },
  { id: 'float', label: 'Phao câu', icon: '💡', side: 'left' },
  { id: 'net', label: 'Vợt câu', icon: '🥅', side: 'right' },
  { id: 'bait', label: 'Mồi câu', icon: '🪱', side: 'right' },
  { id: 'nest', label: 'Ổ nhử', icon: '🌾', side: 'right' },
];

const CAT_LABELS = Object.fromEntries(SHOP_TABS.map((t) => [t.id, t.label]));
const CAT_ICONS = Object.fromEntries(SHOP_TABS.map((t) => [t.id, t.icon]));

const PORTRAIT_OUTFITS = {
  default: { shirt: '#3f84c4', vest: '#c9a14a', pants: '#46506a', hat: 'straw', hatColor: '#e8cf8a', band: '#d9534f' },
  cold: { shirt: '#2f6fb2', vest: '#e8f3ff', pants: '#2c3a50', hat: 'beanie', hatColor: '#d94f4f', band: '#ffffff' },
  rain: { shirt: '#f2c230', vest: '#d9a91c', pants: '#31405a', hat: 'cap', hatColor: '#f2c230', band: '#31405a' },
  forest: { shirt: '#4f8a4c', vest: '#8a7a4a', pants: '#4a4a3a', hat: 'bucket', hatColor: '#8a7a52', band: '#4a3a22' },
  swamp: { shirt: '#8a6a3a', vest: '#5a6a3a', pants: '#3f4a3a', hat: 'bucket', hatColor: '#b3a56a', band: '#5a4a2a' },
};

function pickPortraitOutfit(zoneId) {
  if (zoneId === 'frozen_lake') return PORTRAIT_OUTFITS.cold;
  if (zoneId === 'deep_ocean') return PORTRAIT_OUTFITS.rain;
  if (zoneId === 'mountain_stream') return PORTRAIT_OUTFITS.forest;
  if (zoneId === 'mangrove_swamp') return PORTRAIT_OUTFITS.swamp;
  return PORTRAIT_OUTFITS.default;
}

/**
 * Returns every item currently owned or in stock for the player, across all 7 categories.
 */
export function collectOwnedItems(save) {
  const result = [];
  for (const tab of SHOP_TABS) {
    for (const item of tab.items) {
      let owned = false;
      let qty = null; // null = permanent/unlimited
      if (tab.mode === 'equip' || tab.mode === 'tool') {
        owned = isOwned(save, tab.id, item);
      } else if (tab.mode === 'bait') {
        if (item.kind === 'free') {
          owned = true;
          qty = Infinity;
        } else if (item.kind === 'reusable') {
          owned = isOwned(save, tab.id, item);
        } else {
          const count = save.baitStock?.[item.id] || 0;
          owned = count > 0;
          qty = count;
        }
      } else if (tab.mode === 'nest') {
        const count = save.nestStock?.[item.id] || 0;
        owned = count > 0;
        qty = count;
      } else if (tab.mode === 'food') {
        const count = save.foodStock?.[item.id] || 0;
        owned = count > 0;
        qty = count;
      }

      if (!owned) continue;
      const equipped =
        tab.mode !== 'food' &&
        (tab.mode === 'tool' ||
          (save.equip?.[tab.id] === item.id &&
            (tab.mode !== 'nest' || (save.nestStock?.[item.id] || 0) > 0)));

      result.push({
        catId: tab.id,
        catLabel: tab.label,
        icon: item.icon || tab.icon,
        item,
        qty,
        equipped,
      });
    }
  }
  for (const meal of VAC_MEAL_ITEMS) {
    const count = save.foodStock?.[meal.id] || 0;
    if (count > 0) {
      result.push({
        catId: 'food',
        catLabel: 'Bếp VAC',
        icon: meal.icon || '🍳',
        item: meal,
        qty: count,
        equipped: false,
      });
    }
  }
  return result;
}

function briefStatText(catId, i) {
  switch (catId) {
    case 'rod':
      return `${i.rodClass ? i.rodClass + ' · ' : ''}Tầm ${Math.round(i.castRange * 100)}% · Kiểm soát ×${i.control.toFixed(2)}`;
    case 'reel':
      return `Kéo ×${i.reelPower.toFixed(2)} · Hạ căng ×${i.coolRate.toFixed(2)}`;
    case 'line':
      return `Tải ×${i.strength.toFixed(2)} · Kín ×${i.stealth.toFixed(2)}`;
    case 'float':
      return `${i.glowColor ? '💡 LED đêm' : i.nibbleSense ? '🪶 Nhạy rỉa giả' : 'Cơ bản'} · Đóng +${(i.hookBonus || 0).toFixed(2)}s`;
    case 'tool':
      return i.tag || 'Đồ nghề đang kích hoạt';
    case 'net':
      return `Nâng tối đa ${i.capacityKg} kg`;
    case 'bait': {
      const nib = Number.isFinite(i.maxNibbles) ? `Rỉa ${i.maxNibbles} lần` : 'Bền vĩnh viễn';
      return `Cắn ×${i.biteSpeed.toFixed(2)} · Hiếm +${Math.round(i.rarityBias * 100)}% · ${nib}`;
    }
    case 'nest':
      return `Rộng ${Math.round(i.radius * 100)}% · Giữ ${i.duration}s · ×${i.biteBoost.toFixed(2)}`;
    case 'food':
      return [
        i.hunger ? `🍙+${i.hunger}` : '',
        i.thirst ? `💧+${i.thirst}` : '',
        i.energy ? `⚡+${i.energy}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    default:
      return '';
  }
}

/**
 * Draws a crisp front-3/4 RPG portrait of the angler wearing current outfit, rod & landing net!
 */
export function renderAnglerLoadoutPortrait(canvas, save, gear) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const o = pickPortraitOutfit(save.currentZone);
  const cx = w * 0.5;
  const footY = h * 0.87;

  // Soft studio spotlight halo behind angler
  const bg = ctx.createRadialGradient(cx, h * 0.45, 12, cx, h * 0.48, w * 0.54);
  bg.addColorStop(0, 'rgba(66, 224, 190, 0.22)');
  bg.addColorStop(0.65, 'rgba(26, 78, 118, 0.14)');
  bg.addColorStop(1, 'rgba(8, 22, 36, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Wooden dock pedestal disc
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, footY + 6, 56, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6e4a30';
  ctx.strokeStyle = 'rgba(255, 220, 170, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, footY + 2, 52, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Equipped Landing Net resting on the left of the character!
  const net = gear.net;
  if (net && net.netSize > 0) {
    const hoopR = 12 + net.netSize * 14;
    const nx0 = cx - 34;
    const nx1 = cx - 54;
    const ny1 = footY - 82 - net.netSize * 36;
    ctx.strokeStyle = net.id === 'net_crane' ? '#cbd5e1' : '#9c7344';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(nx0, footY);
    ctx.lineTo(nx1, ny1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(195, 240, 255, 0.24)';
    ctx.strokeStyle = net.id === 'net_crane' ? '#facc15' : '#e2e8f0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(nx1 - 2, ny1 - hoopR * 0.72, hoopR * 0.75, hoopR, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Legs & boots
  ctx.fillStyle = o.pants;
  ctx.beginPath();
  ctx.roundRect(cx - 19, footY - 56, 15, 50, 5);
  ctx.roundRect(cx + 4, footY - 56, 15, 50, 5);
  ctx.fill();
  ctx.fillStyle = '#2a221d';
  ctx.beginPath();
  ctx.ellipse(cx - 12, footY - 2, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 12, footY - 2, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shirt + Fishing Vest torso
  const shoulderY = footY - 114;
  ctx.fillStyle = o.shirt;
  ctx.beginPath();
  ctx.roundRect(cx - 24, shoulderY, 48, 62, 12);
  ctx.fill();

  // Open fishing vest panels + pockets
  ctx.fillStyle = o.vest;
  ctx.beginPath();
  ctx.roundRect(cx - 23, shoulderY + 2, 19, 55, 6);
  ctx.roundRect(cx + 4, shoulderY + 2, 19, 55, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(cx - 19, shoulderY + 28, 12, 11);
  ctx.fillRect(cx + 7, shoulderY + 28, 12, 11);
  // Belt
  ctx.fillStyle = '#2d241c';
  ctx.fillRect(cx - 24, footY - 58, 48, 6);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(cx - 5, footY - 58, 10, 6);

  // Left arm resting on hip
  ctx.strokeStyle = o.shirt;
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 22, shoulderY + 12);
  ctx.quadraticCurveTo(cx - 35, shoulderY + 34, cx - 22, shoulderY + 52);
  ctx.stroke();
  ctx.fillStyle = '#e8b98f';
  ctx.beginPath();
  ctx.arc(cx - 21, shoulderY + 53, 6.2, 0, Math.PI * 2);
  ctx.fill();

  // Right arm holding the actual equipped Fishing Rod!
  const gripX = cx + 32;
  const gripY = shoulderY + 38;
  ctx.strokeStyle = o.shirt;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(cx + 22, shoulderY + 12);
  ctx.quadraticCurveTo(cx + 35, shoulderY + 22, gripX, gripY);
  ctx.stroke();

  // Equipped Fishing Rod diagonal across right side (rendered with full detailed rod & reel artwork!)
  const rod = gear.rod;
  const rodButtX = gripX - 8;
  const rodButtY = gripY + 26;
  const rodTipX = cx + 68;
  const rodTipY = 20;
  drawDetailedFishingRod(
    ctx,
    { buttX: rodButtX, buttY: rodButtY, ctrlX: cx + 50, ctrlY: shoulderY - 26, tipX: rodTipX, tipY: rodTipY },
    {
      rodTier: rod,
      reelTier: gear.reel,
      spinAngle: 0.45,
      scale: 0.68,
      firstPerson: false,
      activeRodSkin: save.activeRodSkin || 'default',
      showReel: true,
      guideSide: 1,
    }
  );
  // Hanging line & bobber from tip!
  ctx.strokeStyle = 'rgba(235, 250, 255, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(rodTipX, rodTipY);
  ctx.lineTo(rodTipX + 2, rodTipY + 46);
  ctx.stroke();
  ctx.fillStyle = gear.float?.topColor || '#ef4444';
  ctx.beginPath();
  ctx.arc(rodTipX + 2, rodTipY + 48, 4.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = gear.float?.bottomColor || '#f8fafc';
  ctx.beginPath();
  ctx.arc(rodTipX + 2, rodTipY + 48, 4.5, 0, Math.PI);
  ctx.fill();

  // Right hand over rod grip
  ctx.fillStyle = '#e8b98f';
  ctx.beginPath();
  ctx.arc(gripX, gripY, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Neck & cheerful face
  const headY = shoulderY - 19;
  ctx.fillStyle = '#e8b98f';
  ctx.fillRect(cx - 6, shoulderY - 8, 12, 10);
  ctx.beginPath();
  ctx.arc(cx, headY, 17, 0, Math.PI * 2);
  ctx.fill();
  // Eyes & smile
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx - 5.5, headY - 1, 2.2, 0, Math.PI * 2);
  ctx.arc(cx + 5.5, headY - 1, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7c4a32';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, headY + 3, 5.5, 0.2, Math.PI - 0.2);
  ctx.stroke();

  // Hat matching zone outfit
  if (o.hat === 'straw') {
    ctx.fillStyle = o.hatColor;
    ctx.beginPath();
    ctx.ellipse(cx, headY - 11, 31, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, headY - 13, 17, 14, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = o.band;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - 17, headY - 13);
    ctx.lineTo(cx + 17, headY - 13);
    ctx.stroke();
  } else if (o.hat === 'beanie') {
    ctx.fillStyle = o.hatColor;
    ctx.beginPath();
    ctx.ellipse(cx, headY - 10, 17, 16, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = o.band;
    ctx.fillRect(cx - 17, headY - 13, 34, 5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, headY - 28, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = o.hatColor;
    ctx.beginPath();
    ctx.ellipse(cx, headY - 10, 24, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, headY - 11, 16, 13, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = o.band;
    ctx.fillRect(cx - 16, headY - 14, 32, 3.5);
  }
}

export class InventoryView {
  constructor(elements, callbacks) {
    this.el = elements;
    this.cb = callbacks;
    this.filterCat = 'all';
    this.dragging = null; // { catId, itemId, source: 'bag' | 'slot', label, icon }
    this.ghostEl = null;
    this._boundTouchDrop = false;

    this._bindContainerDrops();
  }

  _bindContainerDrops() {
    // Character drop zone (accepts Food to eat/drink OR any Gear/Bait/Nest to auto-equip!)
    const charDrop = this.el.invAnglerDrop;
    if (charDrop) {
      charDrop.addEventListener('dragover', (e) => {
        if (!this.dragging) return;
        e.preventDefault();
        charDrop.classList.add('drop-hover');
      });
      charDrop.addEventListener('dragleave', () => {
        charDrop.classList.remove('drop-hover');
      });
      charDrop.addEventListener('drop', (e) => {
        e.preventDefault();
        charDrop.classList.remove('drop-hover');
        const payload = this._readDragPayload(e);
        if (payload) this._handleDropOnCharacter(payload);
        this._clearDragVisuals();
      });
    }

    // Inventory grid drop zone (drag an equipped slot back into the bag to unequip/reset to starter!)
    const bagGrid = this.el.invItemsGrid;
    if (bagGrid) {
      bagGrid.addEventListener('dragover', (e) => {
        if (this.dragging?.source === 'slot') {
          e.preventDefault();
          bagGrid.classList.add('drop-hover');
        }
      });
      bagGrid.addEventListener('dragleave', () => {
        bagGrid.classList.remove('drop-hover');
      });
      bagGrid.addEventListener('drop', (e) => {
        e.preventDefault();
        bagGrid.classList.remove('drop-hover');
        const payload = this._readDragPayload(e);
        if (payload?.source === 'slot') {
          this.cb.onUnequip?.(payload.catId);
        }
        this._clearDragVisuals();
      });
    }
  }

  _readDragPayload(e) {
    if (this.dragging) return this.dragging;
    try {
      const raw = e.dataTransfer?.getData('application/json') || e.dataTransfer?.getData('text/plain');
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return null;
  }

  _applyDragVisuals(payload) {
    const slots = [
      ...(this.el.invSlotsLeft?.children || []),
      ...(this.el.invSlotsRight?.children || []),
    ];
    for (const slot of slots) {
      const slotCat = slot.dataset.slotCat;
      if (payload.source === 'bag' && slotCat === payload.catId) {
        slot.classList.add('drop-valid');
        slot.classList.remove('drop-invalid');
      } else {
        slot.classList.remove('drop-valid');
        slot.classList.add('drop-invalid');
      }
    }
    if (this.el.invAnglerDrop) {
      this.el.invAnglerDrop.classList.toggle('drop-valid', payload.source === 'bag');
      this.el.invAnglerDrop.dataset.dropHint =
        payload.catId === 'food'
          ? '🍱 Thả vào đây để ăn / uống!'
          : `✨ Thả vào đây để trang bị ${CAT_LABELS[payload.catId] || ''}!`;
    }
    if (this.el.invItemsGrid) {
      this.el.invItemsGrid.classList.toggle('drop-valid', payload.source === 'slot');
    }
  }

  _clearDragVisuals() {
    this.dragging = null;
    const slots = [
      ...(this.el.invSlotsLeft?.children || []),
      ...(this.el.invSlotsRight?.children || []),
    ];
    for (const slot of slots) {
      slot.classList.remove('drop-valid', 'drop-invalid', 'drop-hover');
    }
    this.el.invAnglerDrop?.classList.remove('drop-valid', 'drop-hover');
    this.el.invItemsGrid?.classList.remove('drop-valid', 'drop-hover');
    if (this.ghostEl) {
      this.ghostEl.remove();
      this.ghostEl = null;
    }
  }

  _handleDropOnSlot(slotCat, payload) {
    if (!payload || payload.source !== 'bag') return;
    if (payload.catId !== slotCat) {
      const srcLabel = CAT_LABELS[payload.catId] || payload.catId;
      const dstLabel = CAT_LABELS[slotCat] || slotCat;
      this.cb.onInvalidDrop?.(`⚠️ ${payload.label} là ${srcLabel} — hãy kéo vào ô ${dstLabel}!`);
      return;
    }
    this.cb.onEquip?.(payload.catId, payload.itemId);
  }

  _handleDropOnCharacter(payload) {
    if (!payload || payload.source !== 'bag') return;
    if (payload.catId === 'food') {
      this.cb.onConsumeFood?.(payload.itemId);
    } else {
      this.cb.onEquip?.(payload.catId, payload.itemId);
    }
  }

  /**
   * Touch/Pen fallback drag-and-drop with floating ghost element so mobile users can also drag items!
   */
  _attachTouchDrag(card, payload) {
    card.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return; // Mouse uses crisp native HTML5 DnD
      if (e.target.closest('button')) return;

      const startX = e.clientX;
      const startY = e.clientY;
      let started = false;

      const onMove = (me) => {
        if (!started && Math.hypot(me.clientX - startX, me.clientY - startY) < 10) return;
        if (!started) {
          started = true;
          this.dragging = payload;
          this._applyDragVisuals(payload);
          const ghost = document.createElement('div');
          ghost.className = 'inv-drag-ghost';
          ghost.textContent = `${payload.icon} ${payload.label}`;
          document.body.appendChild(ghost);
          this.ghostEl = ghost;
        }
        if (this.ghostEl) {
          this.ghostEl.style.left = `${me.clientX}px`;
          this.ghostEl.style.top = `${me.clientY}px`;
        }
        me.preventDefault();
      };

      const onUp = (ue) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (!started) return;

        if (this.ghostEl) this.ghostEl.style.display = 'none';
        const hit = typeof document.elementFromPoint === 'function'
          ? document.elementFromPoint(ue.clientX, ue.clientY)
          : null;
        const slotEl = hit?.closest?.('[data-slot-cat]');
        const charEl = hit?.closest?.('#inv-angler-drop');
        const bagEl = hit?.closest?.('#inv-items-grid');

        if (slotEl) this._handleDropOnSlot(slotEl.dataset.slotCat, payload);
        else if (charEl) this._handleDropOnCharacter(payload);
        else if (bagEl && payload.source === 'slot') this.cb.onUnequip?.(payload.catId);

        this._clearDragVisuals();
      };

      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  /**
   * Programmatic drop helper (also useful for testing and keyboard/accessibility flows).
   */
  simulateDrop(catId, itemId, targetSlotCat) {
    const item = ITEMS_BY_ID[itemId];
    if (!item) return false;
    const payload = { catId, itemId, source: 'bag', label: item.name, icon: item.icon || CAT_ICONS[catId] || '🎒' };
    if (targetSlotCat === 'character') {
      this._handleDropOnCharacter(payload);
      return true;
    }
    this._handleDropOnSlot(targetSlotCat, payload);
    return catId === targetSlotCat;
  }

  render(save) {
    const gear = getPlayerGearStats(save, save.currentZone);
    const owned = collectOwnedItems(save);

    // 1. Live angler character portrait with currently equipped rod, net & outfit
    renderAnglerLoadoutPortrait(this.el.invAnglerCanvas, save, gear);

    // 2. Render 6 equipment slots around character (3 left, 3 right)
    this.el.invSlotsLeft.innerHTML = '';
    this.el.invSlotsRight.innerHTML = '';

    for (const slotMeta of EQUIP_SLOTS) {
      const equippedId = save.equip?.[slotMeta.id];
      const item = ITEMS_BY_ID[equippedId] || gear[slotMeta.id];
      const isNest = slotMeta.id === 'nest';
      const isConsBait = slotMeta.id === 'bait' && item?.kind === 'consumable';
      const stockQty = isNest
        ? save.nestStock?.[equippedId] || 0
        : isConsBait
        ? save.baitStock?.[equippedId] || 0
        : null;
      const isEmptyNest = isNest && stockQty <= 0;

      const slotEl = document.createElement('div');
      slotEl.className = `equip-slot ${isEmptyNest ? 'slot-empty' : ''}`;
      slotEl.dataset.slotCat = slotMeta.id;

      const canDragOut = !isEmptyNest && equippedId !== DEFAULT_EQUIP[slotMeta.id];
      slotEl.draggable = canDragOut;

      const qtyText = isEmptyNest
        ? 'Trống'
        : isNest || isConsBait
        ? `×${stockQty}`
        : item?.kind === 'free'
        ? '∞'
        : 'Đang dùng';

      slotEl.innerHTML = `
        <div class="equip-slot-head">
          <span class="equip-slot-cat">${slotMeta.icon} ${slotMeta.label}</span>
          <span class="equip-slot-qty">${qtyText}</span>
        </div>
        <div class="equip-slot-main">
          <span class="equip-slot-icon">${isEmptyNest ? '➕' : item?.icon || slotMeta.icon}</span>
          <div class="equip-slot-info">
            <div class="equip-slot-name">${isEmptyNest ? 'Chưa có ổ nhử' : item?.name || '—'}</div>
            <div class="equip-slot-stat">${isEmptyNest ? 'Kéo ổ nhử vào đây' : briefStatText(slotMeta.id, item)}</div>
          </div>
        </div>
      `;

      // Drag OUT of equipped slot back into bag to reset to default starter item
      if (canDragOut) {
        const slotPayload = {
          catId: slotMeta.id,
          itemId: equippedId,
          source: 'slot',
          label: item.name,
          icon: item.icon || slotMeta.icon,
        };
        slotEl.addEventListener('dragstart', (e) => {
          this.dragging = slotPayload;
          e.dataTransfer?.setData('application/json', JSON.stringify(slotPayload));
          slotEl.classList.add('is-dragging');
          this._applyDragVisuals(slotPayload);
        });
        slotEl.addEventListener('dragend', () => {
          slotEl.classList.remove('is-dragging');
          this._clearDragVisuals();
        });
        this._attachTouchDrag(slotEl, slotPayload);
      }

      // Drop INTO this slot
      slotEl.addEventListener('dragover', (e) => {
        if (!this.dragging || this.dragging.source !== 'bag') return;
        e.preventDefault();
        slotEl.classList.add('drop-hover');
      });
      slotEl.addEventListener('dragleave', () => {
        slotEl.classList.remove('drop-hover');
      });
      slotEl.addEventListener('drop', (e) => {
        e.preventDefault();
        slotEl.classList.remove('drop-hover');
        const payload = this._readDragPayload(e);
        if (payload) this._handleDropOnSlot(slotMeta.id, payload);
        this._clearDragVisuals();
      });

      if (slotMeta.side === 'left') this.el.invSlotsLeft.appendChild(slotEl);
      else this.el.invSlotsRight.appendChild(slotEl);
    }

    // 3. Compact Loadout Totals + Durability + Quick Repair + Angler Needs summary
    if (this.el.invLoadoutStats) {
      const a = save.angler;
      const dur = ensureDurability(save);
      const repairCost = getRepairCost(save);
      const rodLow = dur.rod < 30;
      const lineLow = dur.line < 30;
      this.el.invLoadoutStats.innerHTML = `
        <span class="inv-stat-chip">🎯 Tầm <strong>${Math.round(gear.rod.castRange * 100)}%</strong></span>
        <span class="inv-stat-chip">🧵 Tải <strong>×${gear.line.strength.toFixed(2)}</strong></span>
        <span class="inv-stat-chip">🥅 Vợt <strong>${gear.net.capacityKg}kg</strong></span>
        <span class="inv-stat-chip ${rodLow ? 'is-warn' : ''}">🎣 Bền cần <strong>${Math.round(dur.rod)}%</strong></span>
        <span class="inv-stat-chip ${lineLow ? 'is-warn' : ''}">🧵 Bền dây <strong>${Math.round(dur.line)}%</strong></span>
        <span class="inv-stat-chip">🍙 ${Math.round(a.hunger)} · 💧 ${Math.round(a.thirst)} · ⚡ ${Math.round(a.energy)}</span>
        ${
          repairCost > 0
            ? `<button type="button" id="btn-inv-repair" class="small-btn inv-repair-btn">🔧 Bảo dưỡng / Thay dây (−${repairCost} xu)</button>`
            : '<span class="inv-stat-chip">✨ Trang bị 100%</span>'
        }
      `;
      const repBtn = this.el.invLoadoutStats.querySelector('#btn-inv-repair');
      if (repBtn) {
        repBtn.addEventListener('click', () => this.cb.onRepairGear?.());
      }
    }

    // 4. Category filter pills for owned inventory
    this.el.invFilters.innerHTML = '';
    const counts = { all: owned.length };
    for (const entry of owned) counts[entry.catId] = (counts[entry.catId] || 0) + 1;

    const filterList = [
      { id: 'all', label: `Tất cả (${counts.all})` },
      ...SHOP_TABS.map((t) => ({ id: t.id, label: `${t.icon} ${t.label} (${counts[t.id] || 0})` })),
    ];
    for (const f of filterList) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill ${this.filterCat === f.id ? 'active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.filterCat = f.id;
        this.render(save);
      });
      this.el.invFilters.appendChild(btn);
    }

    // 5. Render draggable owned inventory item cards
    const visible = this.filterCat === 'all' ? owned : owned.filter((o) => o.catId === this.filterCat);
    this.el.invItemsGrid.innerHTML = '';

    if (visible.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inv-empty-state';
      empty.innerHTML = `
        <p>Chưa có vật phẩm nào trong mục này.</p>
        <button type="button" class="secondary-btn">🛒 Mở Cửa hàng để mua thêm</button>
      `;
      empty.querySelector('button').addEventListener('click', () => this.cb.onOpenShop?.(this.filterCat));
      this.el.invItemsGrid.appendChild(empty);
      return;
    }

    for (const entry of visible) {
      const { catId, catLabel, icon, item, qty, equipped } = entry;
      const card = document.createElement('div');
      card.className = `inv-item-card ${equipped ? 'is-equipped' : ''}`;
      card.draggable = true;
      card.dataset.catId = catId;
      card.dataset.itemId = item.id;

      const badgeText = equipped
        ? '✓ Đang dùng'
        : qty === Infinity
        ? '∞'
        : qty !== null
        ? `×${qty}`
        : catLabel;

      card.innerHTML = `
        <div class="inv-card-top">
          <span class="inv-card-icon">${icon}</span>
          <div class="inv-card-titles">
            <div class="inv-card-name">${item.name}</div>
            <div class="inv-card-cat">${catLabel}</div>
          </div>
          <span class="inv-card-badge ${equipped ? 'eq' : ''}">${badgeText}</span>
        </div>
        <div class="inv-card-stat">${briefStatText(catId, item)}</div>
        <div class="inv-card-foot">
          <span class="inv-drag-hint">⠿ ${catId === 'food' ? 'Kéo thả vào nhân vật' : `Kéo vào ô ${catLabel}`}</span>
          ${
            catId === 'food'
              ? '<button type="button" class="small-btn inv-quick-btn">Dùng</button>'
              : equipped
              ? ''
              : '<button type="button" class="small-btn alt inv-quick-btn">Trang bị</button>'
          }
        </div>
      `;

      const payload = { catId, itemId: item.id, source: 'bag', label: item.name, icon };

      card.addEventListener('dragstart', (e) => {
        this.dragging = payload;
        e.dataTransfer?.setData('application/json', JSON.stringify(payload));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        card.classList.add('is-dragging');
        this._applyDragVisuals(payload);
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('is-dragging');
        this._clearDragVisuals();
      });

      this._attachTouchDrag(card, payload);

      // Quick fallback click / double-click
      const quickBtn = card.querySelector('.inv-quick-btn');
      if (quickBtn) {
        quickBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (catId === 'food') this.cb.onConsumeFood?.(item.id);
          else this.cb.onEquip?.(catId, item.id);
        });
      }
      card.addEventListener('dblclick', () => {
        if (catId === 'food') this.cb.onConsumeFood?.(item.id);
        else if (!equipped) this.cb.onEquip?.(catId, item.id);
      });

      this.el.invItemsGrid.appendChild(card);
    }
  }
}
