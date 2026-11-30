/**
 * Angler Hub View ("Trung tâm Cần thủ" — 4 Tabs):
 * 1. 🧺 Rọng & Chợ cá (Keepnet + Dynamic fluctuating Fish Market prices + Sell / Move to Aquarium)
 * 2. 📜 Nhiệm vụ ngày (3 rotating Daily Contracts with progress bars & reward claiming)
 * 3. 🐠 Bể cá trưng bày (Interactive animated HTML5 Canvas Aquarium — view YOUR tank OR any friend's tank!)
 * 4. ⭐ Kỹ năng & Danh hiệu (4-branch Skill Tree upgrade + Unlockable Equippable Titles)
 */

import { RARITY_META } from '../config/constants.js?v=21';
import { FISH_BY_ID } from '../config/fishData.js?v=21';
import { ITEMS_BY_ID } from '../config/gear.js?v=21';
import { ZONES_BY_ID } from '../config/zones.js?v=21';
import {
  ACHIEVEMENTS,
  BOSS_BY_ID,
  CRAFT_RECIPES,
  LAKE_BOSSES,
  RELIC_SHARDS_NEEDED,
  ROD_SKINS,
  checkCraftRecipe,
  getFishMealStats,
  hasClaimableAchievements,
  syncAchievements,
} from '../core/expansionSystems.js?v=21';
import {
  AQUARIUM_MAX,
  KEEPNET_MAX,
  SKILL_BRANCHES,
  TITLES,
  ensureDailyQuests,
  getMarketPrice,
  getMarketSnapshot,
  syncUnlockedTitles,
} from '../core/progression.js?v=21';
import { drawFishArtwork } from '../render/fishRenderer.js?v=21';

function fmt(n) {
  return Math.round(n).toLocaleString('vi-VN');
}

/**
 * Computes realistic, clearly distinguishable Aquarium artwork scale from a fish's
 * physical length (cm) & weight (kg): spans ~5.5x linear size (~30x visual area)
 * from tiny 10cm stream loaches/smelts up to colossal 440cm sharks/marlins/bosses!
 */
export function computeAquariumFishScale(entry) {
  const cm = Math.max(8, Math.min(460, Number(entry?.sizeCm) || 25));
  const kg = Math.max(0.03, Number(entry?.weightKg) || 0.4);
  const sizeT = Math.pow((cm - 8) / (460 - 8), 0.56);
  const bulkT = Math.min(1, Math.log10(kg + 1) / 2.65);
  const artSize = Number((10.5 + sizeT * 50 + bulkT * 6.5).toFixed(2));
  return { artSize, sizeT, bulkT, cm, kg };
}

export class HubView {
  constructor(elements, callbacks) {
    this.el = elements;
    this.cb = callbacks;
    this.activeTab = 'market'; // 'market' | 'quests' | 'aquarium' | 'skills'
    this.viewingFriend = null; // null = own aquarium; { name, fish: [...] } = friend's aquarium
    this._aqRaf = null;
    this._aqSwimmers = [];
    this._aqBubbles = Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 3.2,
      spd: 0.08 + Math.random() * 0.14,
      wobble: Math.random() * Math.PI * 2,
    }));
    this._aqLastTs = 0;
  }

  openTab(tabId, friendAquarium = null) {
    this.activeTab = tabId || 'market';
    this.viewingFriend = friendAquarium || null;
  }

  stopAquariumLoop() {
    if (this._aqRaf) {
      cancelAnimationFrame(this._aqRaf);
      this._aqRaf = null;
    }
  }

  render(save, timeWeather, marketSeed = 1, bossFirstKills = {}) {
    const timeHours = timeWeather?.hours ?? 8;
    const quests = ensureDailyQuests(save);
    syncUnlockedTitles(save);
    syncAchievements(save);

    const claimableQ = quests.items.filter((q) => !q.claimed && q.progress >= q.target).length;
    const claimableA = hasClaimableAchievements(save);
    const pts = save.skillPoints || 0;
    const bossDone = Object.keys(save.bossKills || {}).length;

    const tabs = [
      { id: 'market',   label: `🧺 Rọng & Chợ (${(save.keepnet || []).length}/${KEEPNET_MAX})` },
      { id: 'craft',    label: '🔥 Bếp & Chế tạo' },
      { id: 'bosses',   label: `👑 Thủy Quái (${bossDone}/${LAKE_BOSSES.length})` },
      { id: 'quests',   label: `📜 Nhiệm vụ${claimableQ > 0 ? ` (${claimableQ}🎁)` : ''}` },
      { id: 'aquarium', label: `🐠 Bể cá (${(save.aquarium || []).length}/${AQUARIUM_MAX})` },
      { id: 'skills',   label: `🏅 Kỹ năng & Thành tựu${pts > 0 || claimableA ? ' 🎁' : ''}` },
    ];

    if (this.el.hubTabs) {
      this.el.hubTabs.innerHTML = '';
      for (const t of tabs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `filter-pill ${this.activeTab === t.id ? 'active' : ''}`;
        b.textContent = t.label;
        b.addEventListener('click', () => {
          this.activeTab = t.id;
          if (t.id !== 'aquarium') this.viewingFriend = null;
          this.render(save, timeWeather, marketSeed, bossFirstKills);
        });
        this.el.hubTabs.appendChild(b);
      }
    }

    if (this.el.hubCoins) this.el.hubCoins.textContent = fmt(save.coins);

    this.el.hubPaneMarket?.classList.toggle('hidden', this.activeTab !== 'market');
    this.el.hubPaneCraft?.classList.toggle('hidden', this.activeTab !== 'craft');
    this.el.hubPaneBosses?.classList.toggle('hidden', this.activeTab !== 'bosses');
    this.el.hubPaneQuests?.classList.toggle('hidden', this.activeTab !== 'quests');
    this.el.hubPaneAquarium?.classList.toggle('hidden', this.activeTab !== 'aquarium');
    this.el.hubPaneSkills?.classList.toggle('hidden', this.activeTab !== 'skills');

    if (this.activeTab !== 'aquarium') {
      this.stopAquariumLoop();
    }

    if (this.activeTab === 'market') this._renderMarket(save, timeHours, marketSeed);
    else if (this.activeTab === 'craft') this._renderCraft(save);
    else if (this.activeTab === 'bosses') this._renderBosses(save, bossFirstKills);
    else if (this.activeTab === 'quests') this._renderQuests(save, quests);
    else if (this.activeTab === 'aquarium') this._renderAquarium(save, timeHours, marketSeed);
    else this._renderSkills(save);
  }

  _renderMarket(save, timeHours, marketSeed) {
    const snap = getMarketSnapshot(timeHours, marketSeed);
    if (this.el.hubMarketTrends) {
      this.el.hubMarketTrends.innerHTML = '';
      for (const tr of snap.trends) {
        const chip = document.createElement('span');
        chip.className = `market-trend-chip ${tr.hot ? 'is-hot' : tr.low ? 'is-low' : ''}`;
        const sign = tr.pct >= 0 ? `+${tr.pct}%` : `${tr.pct}%`;
        chip.textContent = `${tr.icon} ${tr.label}: ${tr.hot ? '📈 ' : tr.low ? '📉 ' : ''}${sign}`;
        this.el.hubMarketTrends.appendChild(chip);
      }
    }

    const list = save.keepnet || [];
    let totalQuote = 0;
    for (const item of list) totalQuote += getMarketPrice(item, save, timeHours, marketSeed).price;

    if (this.el.btnHubSellAll) {
      this.el.btnHubSellAll.disabled = list.length === 0;
      this.el.btnHubSellAll.textContent =
        list.length > 0
          ? `🪙 Bán toàn bộ rọng (${list.length} con · +${fmt(totalQuote)} xu)`
          : '🧺 Rọng cá đang trống';
      this.el.btnHubSellAll.onclick = () => this.cb.onSellAllKeepnet?.();
    }

    const grid = this.el.hubKeepnetGrid;
    if (!grid) return;
    grid.innerHTML = '';

    const aqList = save.aquarium || [];
    if (list.length === 0 && aqList.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = 'Rọng giữ cá đang trống. Khi câu được cá, hãy bấm "🧺 Cho vào rọng" để chờ giá Chợ cá lên cao hoặc đưa vào Bể cá!';
      grid.appendChild(empty);
      return;
    }

    if (list.length === 0) {
      const emptyKeep = document.createElement('div');
      emptyKeep.className = 'mp-empty hub-market-subhead';
      emptyKeep.textContent = 'Rọng giữ cá đang trống — bạn vẫn có thể bán hoặc nướng ăn cá đang trưng trong Bể cá bên dưới.';
      grid.appendChild(emptyKeep);
    }

    for (const entry of list) {
      const rar = RARITY_META[entry.rarity] || RARITY_META.Common;
      const quote = getMarketPrice(entry, save, timeHours, marketSeed);
      const card = document.createElement('div');
      card.className = 'hub-item-card';
      card.innerHTML = `
        <div class="hub-card-top">
          <strong style="color:${rar.color}">${entry.name}${entry.isTrophy ? ' ★' : ''}</strong>
          <span class="hub-price-tag ${quote.pct >= 15 ? 'is-hot' : ''}">🪙 ${fmt(quote.price)} xu (${quote.pct >= 0 ? '+' : ''}${quote.pct}%)</span>
        </div>
        <div class="hub-card-sub">${rar.label} · ${entry.sizeCm} cm · ${entry.weightKg} kg</div>
        <div class="hub-card-actions">
          <button type="button" class="small-btn hub-sell-one">🪙 Bán ngay</button>
          <button type="button" class="small-btn alt hub-to-tank">🐠 Vào Bể cá</button>
        </div>
      `;
      card.querySelector('.hub-sell-one').addEventListener('click', () => this.cb.onSellKeepnetOne?.(entry.uid));
      card.querySelector('.hub-to-tank').addEventListener('click', () => this.cb.onMoveToAquarium?.(entry.uid));
      grid.appendChild(card);
    }

    if (aqList.length > 0) {
      const subHead = document.createElement('div');
      subHead.className = 'hub-market-subhead';
      subHead.textContent = `🐠 Cá trong Bể cá (${aqList.length}/${AQUARIUM_MAX}) — Vẫn có thể bán theo giá chợ hoặc nướng ăn`;
      grid.appendChild(subHead);

      for (const entry of aqList) {
        const rar = RARITY_META[entry.rarity] || RARITY_META.Common;
        const quote = getMarketPrice(entry, save, timeHours, marketSeed);
        const meal = getFishMealStats(entry.weightKg);
        const card = document.createElement('div');
        card.className = 'hub-item-card hub-aq-market-card';
        card.innerHTML = `
          <div class="hub-card-top">
            <strong style="color:${rar.color}">🐠 ${entry.name}${entry.isTrophy ? ' ★' : ''}</strong>
            <span class="hub-price-tag ${quote.pct >= 15 ? 'is-hot' : ''}">🪙 ${fmt(quote.price)} xu (${quote.pct >= 0 ? '+' : ''}${quote.pct}%)</span>
          </div>
          <div class="hub-card-sub">${rar.label} · ${entry.sizeCm} cm · ${entry.weightKg} kg · 🍙+${meal.hungerGain} ⚡+${meal.energyGain}</div>
          <div class="hub-card-actions">
            <button type="button" class="small-btn hub-aq-sell">🪙 Bán ngay</button>
            <button type="button" class="small-btn alt hub-aq-eat">🔥 Nướng ăn</button>
          </div>
        `;
        card.querySelector('.hub-aq-sell').addEventListener('click', () => this.cb.onSellAquariumFish?.(entry.uid));
        card.querySelector('.hub-aq-eat').addEventListener('click', () => this.cb.onEatAquariumFish?.(entry.uid));
        grid.appendChild(card);
      }
    }
  }

  _renderQuests(save, qState) {
    const grid = this.el.hubQuestsList;
    if (!grid) return;
    grid.innerHTML = '';

    const allClaimed = qState.items.every((q) => q.claimed);
    if (this.el.btnHubRerollQuests) {
      this.el.btnHubRerollQuests.disabled = !allClaimed;
      this.el.btnHubRerollQuests.onclick = () => this.cb.onRerollQuests?.();
    }

    for (const q of qState.items) {
      const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
      const done = q.progress >= q.target;
      const card = document.createElement('div');
      card.className = `hub-quest-card ${done ? 'is-done' : ''} ${q.claimed ? 'is-claimed' : ''}`;
      card.innerHTML = `
        <div class="hub-quest-head">
          <span class="hub-quest-ico">${q.icon}</span>
          <div class="hub-quest-meta">
            <strong>${q.title}</strong>
            <small>${q.desc}</small>
          </div>
          <span class="hub-quest-prog">${q.progress}/${q.target}</span>
        </div>
        <div class="hub-quest-bar"><div class="hub-quest-fill" style="width:${pct}%"></div></div>
        <div class="hub-quest-foot">
          <span class="hub-quest-reward">🎁 +${q.rewardCoins} xu · +${q.rewardXp} XP${q.bonusQty ? ` · +${q.bonusQty} mồi` : ''}</span>
          <button type="button" class="small-btn ${done && !q.claimed ? '' : 'alt'}" ${done && !q.claimed ? '' : 'disabled'}>
            ${q.claimed ? '✓ Đã nhận' : done ? '🎁 Nhận thưởng' : 'Đang làm...'}
          </button>
        </div>
      `;
      if (done && !q.claimed) {
        card.querySelector('button').addEventListener('click', () => this.cb.onClaimQuest?.(q.id));
      }
      grid.appendChild(card);
    }
  }

  _renderAquarium(save, timeHours = 8, marketSeed = 1) {
    const isFriend = Boolean(this.viewingFriend);
    const fishList = isFriend ? this.viewingFriend.fish || [] : save.aquarium || [];

    if (this.el.hubAqTitle) {
      this.el.hubAqTitle.textContent = isFriend
        ? `🐠 Bể cá trưng bày của ${this.viewingFriend.name} (${fishList.length}/${AQUARIUM_MAX})`
        : `🐠 Bể cá trưng bày của bạn (${fishList.length}/${AQUARIUM_MAX})`;
    }
    if (this.el.btnHubAqMine) {
      this.el.btnHubAqMine.classList.toggle('hidden', !isFriend);
      this.el.btnHubAqMine.onclick = () => {
        this.viewingFriend = null;
        this._renderAquarium(save, timeHours, marketSeed);
      };
    }

    // Build size-accurate swimmer entities for live HTML5 Canvas animation (regular species & Named Lake Bosses!)
    this._aqSwimmers = fishList
      .map((entry, idx) => {
        const fish = FISH_BY_ID[entry.fishId] || BOSS_BY_ID[entry.fishId];
        if (!fish) return null;
        const { artSize, sizeT, cm } = computeAquariumFishScale(entry);
        const dir = idx % 2 === 0 ? 1 : -1;
        // Smaller fish dart nimbler with rapid tail flicks; huge monsters glide serenely!
        const speed = 0.068 - sizeT * 0.036 + ((idx % 3) - 1) * 0.006;
        const phaseRate = 7.4 - sizeT * 4.2;
        const minY = Math.min(0.42, 0.16 + sizeT * 0.14);
        const maxY = Math.max(0.58, 0.78 - sizeT * 0.11);
        const startY = minY + (((idx * 0.29 + 0.17) % 1) * (maxY - minY));
        return {
          entry,
          fish,
          x: 0.2 + ((idx * 0.19) % 0.6),
          y: startY,
          vx: dir * Math.max(0.022, speed),
          vy: ((idx % 2 === 0 ? 1 : -1) * (0.011 - sizeT * 0.005)),
          dir,
          phase: idx * 1.4,
          phaseRate,
          artSize,
          sizeT,
          cm,
        };
      })
      .filter(Boolean)
      // Depth-sort: larger majestic fish glide in mid/back tank so tiny nimble fish stay crisp in front!
      .sort((a, b) => b.artSize - a.artSize);

    // Render roster cards below canvas (player's own aquarium supports Selling, Grilling/Eating, or Releasing!)
    const roster = this.el.hubAqList;
    if (roster) {
      roster.innerHTML = '';
      roster.classList.toggle('is-own', !isFriend && fishList.length > 0);
      if (fishList.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'mp-empty';
        empty.textContent = isFriend
          ? 'Bạn ấy chưa trưng bày con cá nào trong bể.'
          : 'Bể cá đang trống! Câu được cá hiếm / kỷ lục rồi bấm "🐠 Đưa vào Bể cá" — bạn vẫn có thể bán hoặc nướng ăn bất cứ lúc nào.';
        roster.appendChild(empty);
      } else if (isFriend) {
        for (const entry of fishList) {
          const rar = RARITY_META[entry.rarity] || RARITY_META.Common;
          const chip = document.createElement('div');
          chip.className = 'hub-aq-chip';
          chip.innerHTML = `
            <span style="color:${rar.color};font-weight:700;">${entry.name}${entry.isTrophy ? ' ★' : ''}</span>
            <small>${entry.sizeCm}cm · ${entry.weightKg}kg</small>
          `;
          roster.appendChild(chip);
        }
      } else {
        for (const entry of fishList) {
          const rar = RARITY_META[entry.rarity] || RARITY_META.Common;
          const quote = getMarketPrice(entry, save, timeHours, marketSeed);
          const meal = getFishMealStats(entry.weightKg);
          const card = document.createElement('div');
          card.className = 'hub-item-card hub-aq-card';
          card.innerHTML = `
            <div class="hub-card-top">
              <strong style="color:${rar.color}">${entry.name}${entry.isTrophy ? ' ★' : ''}</strong>
              <span class="hub-price-tag ${quote.pct >= 15 ? 'is-hot' : ''}">🪙 ${fmt(quote.price)} xu (${quote.pct >= 0 ? '+' : ''}${quote.pct}%)</span>
            </div>
            <div class="hub-card-sub">${rar.label} · ${entry.sizeCm} cm · ${entry.weightKg} kg · 🍙+${meal.hungerGain} ⚡+${meal.energyGain}</div>
            <div class="hub-card-actions hub-aq-btn-row">
              <button type="button" class="small-btn hub-aq-sell">🪙 Bán</button>
              <button type="button" class="small-btn alt hub-aq-eat">🔥 Ăn ngay</button>
              <button type="button" class="small-btn alt hub-aq-del-btn" title="Thả khỏi bể">✕ Thả</button>
            </div>
          `;
          card.querySelector('.hub-aq-sell').addEventListener('click', () => this.cb.onSellAquariumFish?.(entry.uid));
          card.querySelector('.hub-aq-eat').addEventListener('click', () => this.cb.onEatAquariumFish?.(entry.uid));
          card.querySelector('.hub-aq-del-btn').addEventListener('click', () => this.cb.onRemoveAquariumFish?.(entry.uid));
          roster.appendChild(card);
        }
      }
    }

    // Kick off smooth live aquarium animation loop
    this.stopAquariumLoop();
    this._aqLastTs = performance.now();
    this._drawAquariumFrame(this._aqLastTs);
  }

  _drawAquariumFrame(now) {
    const canvas = this.el.hubAqCanvas;
    if (!canvas || this.activeTab !== 'aquarium') return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this._aqLastTs) / 1000));
    this._aqLastTs = now;
    const t = now * 0.001;

    const ctx = canvas.getContext('2d');
    const w = canvas.width || 740;
    const h = canvas.height || 310;

    // 1) Rich illuminated aquarium water depth gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#105e82');
    bg.addColorStop(0.45, '#0a3d5a');
    bg.addColorStop(0.84, '#07283e');
    bg.addColorStop(1, '#051c2c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 1b) Rippling top water meniscus under LED aquarium bar
    ctx.save();
    const surfGrad = ctx.createLinearGradient(0, 0, 0, 18);
    surfGrad.addColorStop(0, 'rgba(195, 248, 255, 0.36)');
    surfGrad.addColorStop(1, 'rgba(195, 248, 255, 0)');
    ctx.fillStyle = surfGrad;
    ctx.fillRect(0, 0, w, 18);
    ctx.strokeStyle = 'rgba(215, 250, 255, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 24) {
      const sy = 5 + Math.sin(x * 0.03 + t * 2.1) * 1.8;
      if (x === 0) ctx.moveTo(x, sy);
      else ctx.lineTo(x, sy);
    }
    ctx.stroke();
    ctx.restore();

    // 2) Volumetric sunlit shafts from tank top lamp
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rx = w * (0.16 + i * 0.22) + Math.sin(t * 0.55 + i) * 16;
      const ray = ctx.createLinearGradient(rx, 0, rx + 30, h * 0.88);
      ray.addColorStop(0, 'rgba(165, 244, 255, 0.14)');
      ray.addColorStop(1, 'rgba(165, 244, 255, 0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(rx - 26, 0);
      ctx.lineTo(rx + 26, 0);
      ctx.lineTo(rx + 68, h * 0.9);
      ctx.lineTo(rx - 10, h * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3) Natural sand bed, submerged driftwood, river stones & swaying aquatic plants
    const sandTop = h - 30;
    const sandGrad = ctx.createLinearGradient(0, sandTop, 0, h);
    sandGrad.addColorStop(0, '#5a6357');
    sandGrad.addColorStop(0.55, '#3f4944');
    sandGrad.addColorStop(1, '#2a3331');
    ctx.fillStyle = sandGrad;
    ctx.fillRect(0, sandTop, w, 30);

    // Subtle animated caustic bands shimmering on substrate
    ctx.save();
    ctx.fillStyle = 'rgba(175, 245, 255, 0.12)';
    for (let i = 0; i < 9; i++) {
      const cx = ((i * 92 + t * 14) % (w + 60)) - 30;
      ctx.beginPath();
      ctx.ellipse(cx, sandTop + 7 + (i % 2) * 5, 28, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Submerged driftwood branch on right-center bed
    ctx.save();
    ctx.strokeStyle = '#3d3026';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.58, sandTop + 6);
    ctx.quadraticCurveTo(w * 0.67, sandTop - 16, w * 0.77, sandTop - 8);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w * 0.66, sandTop - 11);
    ctx.quadraticCurveTo(w * 0.7, sandTop - 28, w * 0.75, sandTop - 34);
    ctx.stroke();
    ctx.restore();

    // Smooth river pebbles along substrate
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#556561' : i % 3 === 1 ? '#475553' : '#637168';
      ctx.beginPath();
      ctx.ellipse((i + 0.5) * (w / 18), sandTop + 4 + (i % 3) * 3.5, 22 + (i % 3) * 5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swaying Vallisneria aquatic grass clusters
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const px = w * (0.06 + i * 0.125);
      for (let b = -1; b <= 1; b++) {
        ctx.strokeStyle = b === 0 ? 'rgba(54, 178, 122, 0.72)' : 'rgba(38, 138, 96, 0.58)';
        ctx.lineWidth = b === 0 ? 3.4 : 2.6;
        const sway = Math.sin(t * 1.45 + i * 1.2 + b) * 11;
        const len = 46 + ((i + b + 3) % 3) * 22;
        ctx.beginPath();
        ctx.moveTo(px + b * 6, sandTop + 3);
        ctx.quadraticCurveTo(px + b * 7 + sway * 0.5, sandTop + 3 - len * 0.55, px + b * 5 + sway, sandTop + 3 - len);
        ctx.stroke();
      }
    }

    // Bubbling ceramic air stone on far left
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.roundRect(w * 0.055, sandTop - 3, 24, 9, 4);
    ctx.fill();

    // 4) Rising air stone & ambient micro-bubbles
    ctx.strokeStyle = 'rgba(210, 248, 255, 0.54)';
    ctx.lineWidth = 1.05;
    for (let idx = 0; idx < this._aqBubbles.length; idx++) {
      const b = this._aqBubbles[idx];
      b.y -= b.spd * dt;
      if (b.y < 0.04) {
        b.y = 0.91;
        // Half of bubbles stream gently from air stone, half drift across tank
        b.x = idx < 8 ? 0.065 + Math.random() * 0.025 : 0.12 + Math.random() * 0.8;
      }
      const bx = b.x * w + Math.sin(t * 2.5 + b.wobble) * 4;
      const by = b.y * h;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5) Live swimming trophy fish with TRUE relative size differences!
    for (const sw of this._aqSwimmers) {
      sw.phase += dt * (sw.phaseRate || 4.5);
      sw.x += sw.vx * dt;
      sw.y += sw.vy * dt + Math.sin(sw.phase * 0.45) * 0.00035;

      // Dynamic size-aware glass margins so giant 400cm fish never clip out of the tank!
      const halfLenNorm = Math.min(0.28, (sw.artSize * 1.42) / w);
      const padX = Math.max(0.06, halfLenNorm + 0.018);
      const padTop = Math.min(0.32, Math.max(0.13, (sw.artSize * 0.92 + 18) / h));
      const padBot = Math.max(0.56, 1 - Math.max(0.15, (sw.artSize * 0.8 + 34) / h));

      if (sw.x < padX) { sw.x = padX; sw.vx = Math.abs(sw.vx); sw.dir = 1; }
      if (sw.x > 1 - padX) { sw.x = 1 - padX; sw.vx = -Math.abs(sw.vx); sw.dir = -1; }
      if (sw.y < padTop) { sw.y = padTop; sw.vy = Math.abs(sw.vy); }
      if (sw.y > padBot) { sw.y = padBot; sw.vy = -Math.abs(sw.vy); }

      const fx = sw.x * w;
      const fy = sw.y * h;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(sw.dir, 1);
      drawFishArtwork(ctx, sw.fish, sw.artSize, sw.phase);
      ctx.restore();

      // Compact pill label clearly showing fish name + true length & weight
      const label = `${sw.entry.name} · ${sw.entry.sizeCm}cm (${sw.entry.weightKg}kg)`;
      ctx.save();
      ctx.font = '700 10px system-ui, sans-serif';
      const tw = ctx.measureText?.(label)?.width || label.length * 5.6;
      const ly = Math.max(16, fy - sw.artSize * 0.68 - 10);
      ctx.fillStyle = 'rgba(4, 18, 30, 0.56)';
      ctx.beginPath();
      ctx.roundRect(fx - tw * 0.5 - 5, ly - 10, tw + 10, 14, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 250, 255, 0.92)';
      ctx.textAlign = 'center';
      ctx.fillText(label, fx, ly);
      ctx.restore();
    }

    // 6) Subtle glass sheen & size scale legend when tank has fish
    ctx.save();
    const glass = ctx.createLinearGradient(0, 0, w * 0.35, h * 0.45);
    glass.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    glass.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, w, h);

    if (this._aqSwimmers.length >= 2) {
      const cms = this._aqSwimmers.map((s) => s.cm);
      const minCm = Math.round(Math.min(...cms));
      const maxCm = Math.round(Math.max(...cms));
      const tag = `📏 Tỷ lệ thật: ${minCm} cm ↔ ${maxCm} cm`;
      ctx.font = '700 10px system-ui, sans-serif';
      const bw = (ctx.measureText?.(tag)?.width || 140) + 14;
      ctx.fillStyle = 'rgba(4, 16, 28, 0.68)';
      ctx.beginPath();
      ctx.roundRect(w - bw - 10, h - 24, bw, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.textAlign = 'right';
      ctx.fillText(tag, w - 17, h - 12);
    }
    ctx.restore();

    if (typeof requestAnimationFrame === 'function') {
      this._aqRaf = requestAnimationFrame((ts) => this._drawAquariumFrame(ts));
    }
  }

  _renderSkills(save) {
    const pts = save.skillPoints || 0;
    if (this.el.hubSkillPoints) {
      this.el.hubSkillPoints.textContent = `⭐ Điểm kỹ năng hiện có: ${pts} (nhận +1 điểm mỗi khi lên cấp)`;
    }

    if (this.el.hubSkillsGrid) {
      this.el.hubSkillsGrid.innerHTML = '';
      for (const br of SKILL_BRANCHES) {
        const lv = save.skills?.[br.id] || 0;
        const maxed = lv >= br.maxLevel;
        const card = document.createElement('div');
        card.className = 'hub-skill-card';
        card.innerHTML = `
          <div class="hub-skill-head">
            <span class="hub-skill-ico">${br.icon}</span>
            <div>
              <strong>${br.name}</strong>
              <small>${br.desc}</small>
            </div>
            <span class="hub-skill-lv">Cấp ${lv}/${br.maxLevel}</span>
          </div>
          <div class="hub-skill-pips">${Array.from({ length: br.maxLevel }, (_, i) => `<span class="pip ${i < lv ? 'on' : ''}"></span>`).join('')}</div>
          <button type="button" class="small-btn ${!maxed && pts > 0 ? '' : 'alt'}" ${!maxed && pts > 0 ? '' : 'disabled'}>
            ${maxed ? '✓ Đã tối đa' : pts > 0 ? '⬆ Nâng cấp (−1 điểm)' : 'Cần thêm điểm'}
          </button>
        `;
        if (!maxed && pts > 0) {
          card.querySelector('button').addEventListener('click', () => this.cb.onUpgradeSkill?.(br.id));
        }
        this.el.hubSkillsGrid.appendChild(card);
      }
    }

    if (this.el.hubTitlesGrid) {
      const unlocked = save.unlockedTitles || ['novice'];
      this.el.hubTitlesGrid.innerHTML = '';
      for (const t of TITLES) {
        const has = unlocked.includes(t.id);
        const active = save.activeTitle === t.id;
        const card = document.createElement('div');
        card.className = `hub-title-card ${has ? 'is-unlocked' : 'is-locked'} ${active ? 'is-active' : ''}`;
        card.innerHTML = `
          <div>
            <strong>${t.label}</strong>
            <small>${t.desc}</small>
          </div>
          <button type="button" class="small-btn ${active ? '' : 'alt'}" ${has && !active ? '' : 'disabled'}>
            ${active ? '✓ Đang đeo' : has ? 'Đeo danh hiệu' : '🔒 Chưa mở'}
          </button>
        `;
        if (has && !active) {
          card.querySelector('button').addEventListener('click', () => this.cb.onEquipTitle?.(t.id));
        }
        this.el.hubTitlesGrid.appendChild(card);
      }
    }

    // 12 Long-term Achievements ("Bảng Thành Tựu")
    if (this.el.hubAchGrid) {
      this.el.hubAchGrid.innerHTML = '';
      for (const ach of ACHIEVEMENTS) {
        const cur = Math.min(ach.target, ach.progress(save));
        const st = save.achievements?.[ach.id];
        const unlocked = Boolean(st?.unlockedAt);
        const claimed = Boolean(st?.claimed);
        const pct = Math.min(100, Math.round((cur / Math.max(1, ach.target)) * 100));
        const skinLabel = ach.rewardSkin ? ` · ✨ Skin Cần` : '';
        const card = document.createElement('div');
        card.className = `hub-quest-card hub-ach-card ${unlocked && !claimed ? 'is-done' : ''} ${claimed ? 'is-claimed' : ''}`;
        card.innerHTML = `
          <div class="hub-quest-head">
            <span class="hub-quest-ico">${ach.icon}</span>
            <div class="hub-quest-meta">
              <strong>${ach.title}</strong>
              <small>${ach.desc}</small>
            </div>
            <span class="hub-quest-prog">${cur}/${ach.target}</span>
          </div>
          <div class="hub-quest-bar"><div class="hub-quest-fill" style="width:${pct}%"></div></div>
          <div class="hub-quest-foot">
            <span class="hub-quest-reward">🪙 +${fmt(ach.rewardCoins)} xu${skinLabel}</span>
            <button type="button" class="small-btn ${unlocked && !claimed ? '' : 'alt'}" ${unlocked && !claimed ? '' : 'disabled'}>
              ${claimed ? '✓ Đã nhận' : unlocked ? '🎁 Nhận thưởng' : 'Đang tiến hành'}
            </button>
          </div>
        `;
        if (unlocked && !claimed) {
          card.querySelector('button').addEventListener('click', () => this.cb.onClaimAchievement?.(ach.id));
        }
        this.el.hubAchGrid.appendChild(card);
      }
    }

    // 6 Glowing Rod Skins ("Skin Cần Câu Phát Sáng")
    if (this.el.hubSkinsGrid) {
      const unlockedSkins = save.unlockedRodSkins || ['default'];
      const activeSkin = save.activeRodSkin || 'default';
      this.el.hubSkinsGrid.innerHTML = '';
      for (const sk of ROD_SKINS) {
        const has = unlockedSkins.includes(sk.id);
        const active = activeSkin === sk.id;
        const card = document.createElement('div');
        card.className = `hub-title-card ${has ? 'is-unlocked' : 'is-locked'} ${active ? 'is-active' : ''}`;
        card.innerHTML = `
          <div>
            <strong>${sk.name}</strong>
            <small>${sk.desc}</small>
          </div>
          <button type="button" class="small-btn ${active ? '' : 'alt'}" ${has && !active ? '' : 'disabled'}>
            ${active ? '✓ Đang bật' : has ? 'Dùng Skin' : '🔒 Mở qua Thành tựu'}
          </button>
        `;
        if (has && !active) {
          card.querySelector('button').addEventListener('click', () => this.cb.onEquipRodSkin?.(sk.id));
        }
        this.el.hubSkinsGrid.appendChild(card);
      }
    }
  }

  _renderCraft(save) {
    if (this.el.hubRelicBar) {
      const ownedRelic = (save.owned?.rod || []).includes('rod_ancient_relic');
      const shards = save.relicShards || 0;
      this.el.hubRelicBar.textContent = ownedRelic
        ? '✨ ĐÃ MỞ KHÓA CẦN THỦY THẦN CỔ ĐẠI (vào Kho đồ I để trang bị) · Vớt Rương Kho Báu & Chai Thư ở tầng sâu!'
        : `🧩 Mảnh Cổ Vật từ Rương Kho Báu & Chai Thư Đáy Hồ: ${shards}/${RELIC_SHARDS_NEEDED} (đủ 5 mảnh tự mở Cần Thủy Thần Cổ Đại!)`;
    }

    // Left column: Campfire Fish Grilling (supports BOTH Keepnet & Aquarium fish!)
    const grillEl = this.el.hubGrillList;
    if (grillEl) {
      grillEl.innerHTML = '';
      const keepList = (save.keepnet || []).map((f) => ({ f, source: 'keepnet' }));
      const aqList = (save.aquarium || []).map((f) => ({ f, source: 'aquarium' }));
      const combined = [...keepList, ...aqList];
      if (combined.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'mp-empty';
        empty.textContent = 'Rọng cá & Bể cá đang trống! Câu cá rồi cho vào Rọng hoặc Bể cá để nướng miễn phí hồi Đói & Thể lực tại đây.';
        grillEl.appendChild(empty);
      } else {
        for (const { f, source } of combined.slice(0, 10)) {
          const { hungerGain: hGain, energyGain: eGain } = getFishMealStats(f.weightKg);
          const tag = source === 'aquarium' ? '🐠 Bể cá' : '🧺 Rọng';
          const card = document.createElement('div');
          card.className = 'hub-item-card';
          card.innerHTML = `
            <div class="hub-card-top">
              <strong>${source === 'aquarium' ? '🐠' : '🐟'} ${f.name} (${f.weightKg} kg)</strong>
              <span class="hub-price-tag is-hot">${tag} · 🍙+${hGain} · ⚡+${eGain}</span>
            </div>
            <button type="button" class="small-btn">🔥 Nướng ăn ngay (Miễn phí)</button>
          `;
          card.querySelector('button').addEventListener('click', () => {
            if (source === 'aquarium') this.cb.onEatAquariumFish?.(f.uid);
            else this.cb.onGrillFish?.(f.uid);
          });
          grillEl.appendChild(card);
        }
      }
    }

    // Right column: All 10 Bait & Groundbait Mixing Recipes with live ingredient pills!
    const craftEl = this.el.hubCraftGrid;
    if (craftEl) {
      craftEl.innerHTML = '';
      for (const rec of CRAFT_RECIPES) {
        const st = checkCraftRecipe(save, rec);
        const outId = rec.outputId || rec.outputBaitId;
        const stock =
          rec.outputKind === 'nest' ? save.nestStock?.[outId] || 0 : save.baitStock?.[outId] || 0;
        const ingHtml = st.reqs
          .map(
            (r) =>
              `<span class="ing-chip ${r.ok ? 'ok' : 'miss'}">${r.label} <strong>${r.have}/${r.need}</strong></span>`
          )
          .join('');
        const card = document.createElement('div');
        card.className = `hub-item-card craft-recipe-card ${st.canCraft ? 'can-craft' : ''}`;
        card.innerHTML = `
          <div class="hub-card-top">
            <strong>${rec.icon} ${rec.name}</strong>
            <span class="hub-price-tag">${rec.category ? `${rec.category} · ` : ''}Có: ×${stock}</span>
          </div>
          ${rec.statText ? `<div class="craft-stat-badge">${rec.statText}</div>` : ''}
          <div class="hub-card-sub">${rec.desc}</div>
          <div class="craft-ingredients">${ingHtml}</div>
          <button type="button" class="small-btn ${st.canCraft ? '' : 'alt'}" ${st.canCraft ? '' : 'disabled'}>
            ${st.canCraft ? '🧪 Pha mồi ngay' : st.missingReason || 'Chưa đủ nguyên liệu'}
          </button>
        `;
        if (st.canCraft) {
          card.querySelector('button').addEventListener('click', () => this.cb.onCraftBait?.(rec.id));
        }
        craftEl.appendChild(card);
      }
    }
  }

  _renderBosses(save, bossFirstKills = {}) {
    const grid = this.el.hubBossGrid;
    if (!grid) return;
    grid.innerHTML = '';
    for (const boss of LAKE_BOSSES) {
      const kill = save.bossKills?.[boss.id];
      const fk = bossFirstKills?.[boss.id];
      const zName = ZONES_BY_ID[boss.zoneId]?.name || boss.zoneId;
      const card = document.createElement('div');
      card.className = `hub-item-card hub-boss-card ${kill ? 'is-slain' : ''}`;
      card.innerHTML = `
        <div class="hub-card-top">
          <strong style="color:#fde047;">👑 ${boss.name}</strong>
          <span class="hub-price-tag ${kill ? 'is-hot' : ''}">${kill ? `✓ Đã hạ ×${kill.count} (${kill.bestWeightKg}kg)` : 'Chưa hạ'}</span>
        </div>
        <div class="hub-card-sub">📍 ${zName} · Cỡ ${boss.weightRange[0]}–${boss.weightRange[1]} kg · +${fmt(boss.baseValue)} xu</div>
        <div class="hub-card-sub" style="color:#bfe9f5;">🔎 ${boss.summonHint}</div>
        <div class="hub-boss-fk">${fk ? `🏆 Đầu tiên phòng: ${fk.name} (${fk.weightKg} kg)` : '🏆 Chưa ai trong phòng khuất phục!'}</div>
        <div class="hub-card-actions">
          <button type="button" class="small-btn alt">🧭 Đến ${zName}</button>
        </div>
      `;
      card.querySelector('button').addEventListener('click', () => this.cb.onTravelToZone?.(boss.zoneId));
      grid.appendChild(card);
    }
  }
}
