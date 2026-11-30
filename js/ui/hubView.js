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

    // Build swimmer entities for live HTML5 Canvas animation (supports both regular species & Named Lake Bosses!)
    this._aqSwimmers = fishList
      .map((entry, idx) => {
        const fish = FISH_BY_ID[entry.fishId] || BOSS_BY_ID[entry.fishId];
        if (!fish) return null;
        const dir = idx % 2 === 0 ? 1 : -1;
        return {
          entry,
          fish,
          x: 0.14 + ((idx * 0.17) % 0.72),
          y: 0.24 + ((idx * 0.23) % 0.56),
          vx: dir * (0.045 + (idx % 3) * 0.018),
          vy: ((idx % 2) - 0.5) * 0.012,
          dir,
          phase: idx * 1.4,
          size: Math.max(20, Math.min(44, 18 + Math.log10(Math.max(12, entry.sizeCm || 25)) * 13)),
        };
      })
      .filter(Boolean);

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
    const w = canvas.width || 620;
    const h = canvas.height || 240;

    // 1) Illuminated aquarium water gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0d4f6e');
    bg.addColorStop(0.55, '#09344d');
    bg.addColorStop(1, '#072235');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2) Volumetric sunlit shafts from tank top lamp
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rx = w * (0.18 + i * 0.22) + Math.sin(t * 0.6 + i) * 14;
      const ray = ctx.createLinearGradient(rx, 0, rx + 26, h * 0.85);
      ray.addColorStop(0, 'rgba(155, 240, 255, 0.14)');
      ray.addColorStop(1, 'rgba(155, 240, 255, 0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(rx - 22, 0);
      ctx.lineTo(rx + 22, 0);
      ctx.lineTo(rx + 56, h * 0.88);
      ctx.lineTo(rx - 8, h * 0.88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3) Sand bed & swaying green aquarium plants
    ctx.fillStyle = '#3b4a48';
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = '#4e5f58';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.ellipse((i + 0.5) * (w / 16), h - 22 + (i % 3) * 3, 28, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(64, 185, 130, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const px = w * (0.08 + i * 0.14);
      for (let b = -1; b <= 1; b++) {
        const sway = Math.sin(t * 1.6 + i * 1.3 + b) * 10;
        const len = 42 + ((i + b + 3) % 3) * 18;
        ctx.beginPath();
        ctx.moveTo(px + b * 5, h - 20);
        ctx.quadraticCurveTo(px + b * 6 + sway * 0.5, h - 20 - len * 0.55, px + b * 4 + sway, h - 20 - len);
        ctx.stroke();
      }
    }

    // 4) Rising air stone bubbles
    ctx.strokeStyle = 'rgba(210, 248, 255, 0.55)';
    ctx.lineWidth = 1.1;
    for (const b of this._aqBubbles) {
      b.y -= b.spd * dt;
      if (b.y < 0.04) {
        b.y = 0.94;
        b.x = 0.08 + Math.random() * 0.84;
      }
      const bx = b.x * w + Math.sin(t * 2.5 + b.wobble) * 4;
      const by = b.y * h;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5) Live swimming trophy fish!
    for (const sw of this._aqSwimmers) {
      sw.phase += dt * 4.5;
      sw.x += sw.vx * dt;
      sw.y += sw.vy * dt + Math.sin(sw.phase * 0.5) * 0.0004;
      if (sw.x < 0.1) { sw.x = 0.1; sw.vx = Math.abs(sw.vx); sw.dir = 1; }
      if (sw.x > 0.9) { sw.x = 0.9; sw.vx = -Math.abs(sw.vx); sw.dir = -1; }
      if (sw.y < 0.16) { sw.y = 0.16; sw.vy = Math.abs(sw.vy); }
      if (sw.y > 0.76) { sw.y = 0.76; sw.vy = -Math.abs(sw.vy); }

      const fx = sw.x * w;
      const fy = sw.y * h;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(sw.dir, 1);
      drawFishArtwork(ctx, sw.fish, sw.size * 0.55, sw.phase);
      ctx.restore();

      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(235, 250, 255, 0.88)';
      ctx.textAlign = 'center';
      ctx.fillText(`${sw.entry.name} (${sw.entry.weightKg}kg)`, fx, fy - sw.size * 0.42 - 6);
    }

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
