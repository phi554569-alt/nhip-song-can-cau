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
import {
  BOATS,
  CAMP_EXTRAS,
  CAMP_TENTS,
  HOOKS,
  LEADERS,
  MUTANT_VARIANTS,
  NIGHT_SQUID_SPECIES,
  PETS,
  SINKERS,
  STORY_CHAPTERS,
  TANK_DECORS,
  TANK_THEMES,
  TANK_THEME_BY_ID,
  TRAP_TYPES,
  WARDROBE,
  accrueAquariumIncome,
  ensureMiniAquarium,
  ensureStoryProgress,
  getTackleRigModifiers,
} from '../core/v3Systems.js?v=21';

const SQUID_BY_ID = Object.fromEntries(NIGHT_SQUID_SPECIES.map((s) => [s.id, s]));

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
    this.activeTab = 'market'; // 'market' | 'camp' | 'tackle' | 'story' | 'aquarium' | 'craft' | 'bosses' | 'quests' | 'skills'
    this.campFilter = 'all'; // 'all' | 'boats' | 'pets' | 'wardrobe' | 'camp'
    this.tackleFilter = 'all'; // 'all' | 'hook' | 'sinker' | 'leader' | 'trap'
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

    const ma = ensureMiniAquarium(save);
    const totalAqFish = Object.values(ma.tanks).reduce((s, arr) => s + (arr?.length || 0), 0);
    const storyDone = Object.values(ensureStoryProgress(save)).filter((s) => s.completed).length;

    const tabs = [
      { id: 'market',   label: `🧺 Rọng & Chợ (${(save.keepnet || []).length}/${KEEPNET_MAX})` },
      { id: 'camp',     label: '⛺ Trại, Thuyền & Pet' },
      { id: 'tackle',   label: '🪝 Giàn Câu & Lồng' },
      { id: 'story',    label: `📖 Lão Ngư (${storyDone}/${STORY_CHAPTERS.length})` },
      { id: 'aquarium', label: `🐠 Thủy Cung (${totalAqFish})` },
      { id: 'craft',    label: '🔥 Bếp & Chế tạo' },
      { id: 'bosses',   label: `👑 Thủy Quái (${bossDone}/${LAKE_BOSSES.length})` },
      { id: 'quests',   label: `📜 Nhiệm vụ${claimableQ > 0 ? ` (${claimableQ}🎁)` : ''}` },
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
          const paneMap = {
            market: this.el.hubPaneMarket,
            camp: this.el.hubPaneCamp,
            tackle: this.el.hubPaneTackle,
            story: this.el.hubPaneStory,
            aquarium: this.el.hubPaneAquarium,
            craft: this.el.hubPaneCraft,
            bosses: this.el.hubPaneBosses,
            quests: this.el.hubPaneQuests,
            skills: this.el.hubPaneSkills,
          };
          if (paneMap[t.id]) paneMap[t.id].scrollTop = 0;
        });
        this.el.hubTabs.appendChild(b);
      }
    }

    if (this.el.hubCoins) this.el.hubCoins.textContent = fmt(save.coins);

    this.el.hubPaneMarket?.classList.toggle('hidden', this.activeTab !== 'market');
    this.el.hubPaneCamp?.classList.toggle('hidden', this.activeTab !== 'camp');
    this.el.hubPaneTackle?.classList.toggle('hidden', this.activeTab !== 'tackle');
    this.el.hubPaneStory?.classList.toggle('hidden', this.activeTab !== 'story');
    this.el.hubPaneCraft?.classList.toggle('hidden', this.activeTab !== 'craft');
    this.el.hubPaneBosses?.classList.toggle('hidden', this.activeTab !== 'bosses');
    this.el.hubPaneQuests?.classList.toggle('hidden', this.activeTab !== 'quests');
    this.el.hubPaneAquarium?.classList.toggle('hidden', this.activeTab !== 'aquarium');
    this.el.hubPaneSkills?.classList.toggle('hidden', this.activeTab !== 'skills');

    if (this.activeTab !== 'aquarium') {
      this.stopAquariumLoop();
    }

    if (this.activeTab === 'market') this._renderMarket(save, timeHours, marketSeed);
    else if (this.activeTab === 'camp') this._renderCampFleet(save);
    else if (this.activeTab === 'tackle') this._renderTackleBuilder(save);
    else if (this.activeTab === 'story') this._renderStory(save);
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
    const ma = ensureMiniAquarium(save);
    const activeTankId = isFriend ? 'freshwater' : ma.activeTank || 'freshwater';
    const theme = TANK_THEME_BY_ID[activeTankId] || TANK_THEMES[0];
    this._aqTheme = theme;
    this._aqDecors = isFriend ? ['decor_kelp'] : ma.decors[activeTankId] || ['decor_kelp'];
    const fishList = isFriend ? this.viewingFriend.fish || [] : ma.tanks[activeTankId] || save.aquarium || [];
    const inc = isFriend ? { perMin: 0, stored: 0 } : accrueAquariumIncome(save);

    if (this.el.hubAqTitle) {
      this.el.hubAqTitle.textContent = isFriend
        ? `🐠 Bể cá trưng bày của ${this.viewingFriend.name} (${fishList.length}/${AQUARIUM_MAX})`
        : `${theme.icon} ${theme.name} (${fishList.length}/${theme.capacity})`;
    }
    if (this.el.hubAqIncomeBar) {
      this.el.hubAqIncomeBar.classList.toggle('hidden', isFriend);
      this.el.hubAqIncomeBar.textContent = `🎟 Thu nhập vé Thủy Cung Mini: +${fmt(inc.perMin)} xu/phút · Đang chờ nhận: ${fmt(inc.stored)} xu (từ tất cả các bể đã mở!)`;
    }
    if (this.el.btnHubAqFeed) {
      this.el.btnHubAqFeed.classList.toggle('hidden', isFriend);
      this.el.btnHubAqFeed.onclick = () => this.cb.onFeedAquarium?.(activeTankId);
    }
    if (this.el.btnHubAqClaim) {
      this.el.btnHubAqClaim.classList.toggle('hidden', isFriend);
      this.el.btnHubAqClaim.textContent = `🎟 Thu vé (+${fmt(inc.stored)} xu)`;
      this.el.btnHubAqClaim.disabled = inc.stored <= 0;
      this.el.btnHubAqClaim.onclick = () => this.cb.onClaimAquariumIncome?.();
    }
    if (this.el.hubAqTanks) {
      this.el.hubAqTanks.classList.toggle('hidden', isFriend);
      this.el.hubAqTanks.innerHTML = '';
      if (!isFriend) {
        for (const t of TANK_THEMES) {
          const unlocked = ma.unlockedTanks.includes(t.id);
          const cnt = (ma.tanks[t.id] || []).length;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `filter-pill ${activeTankId === t.id ? 'active' : ''}`;
          b.textContent = unlocked ? `${t.icon} ${t.name} (${cnt}/${t.capacity})` : `🔒 ${t.icon} ${t.name} (${fmt(t.price)} xu)`;
          b.addEventListener('click', () => {
            if (unlocked) this.cb.onSelectTank?.(t.id);
            else this.cb.onUnlockTank?.(t.id);
          });
          this.el.hubAqTanks.appendChild(b);
        }
      }
    }
    if (this.el.hubAqDecors) {
      this.el.hubAqDecors.classList.toggle('hidden', isFriend);
      this.el.hubAqDecors.innerHTML = '';
      if (!isFriend) {
        const ownedDecors = ma.decors[activeTankId] || [];
        for (const dec of TANK_DECORS) {
          const has = ownedDecors.includes(dec.id);
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `small-btn ${has ? '' : 'alt'}`;
          b.title = `${dec.desc} (+${dec.beauty}% thu nhập vé)`;
          b.textContent = has ? `✓ ${dec.icon} ${dec.name}` : `${dec.icon} ${dec.name} (${fmt(dec.price)} xu)`;
          b.disabled = has;
          if (!has) b.addEventListener('click', () => this.cb.onBuyTankDecor?.(activeTankId, dec.id));
          this.el.hubAqDecors.appendChild(b);
        }
      }
    }
    if (this.el.btnHubAqMine) {
      this.el.btnHubAqMine.classList.toggle('hidden', !isFriend);
      this.el.btnHubAqMine.onclick = () => {
        this.viewingFriend = null;
        this._renderAquarium(save, timeHours, marketSeed);
      };
    }

    // Build size-accurate swimmer entities for live HTML5 Canvas animation (regular species, Squids, Mutants & Named Bosses!)
    this._aqSwimmers = fishList
      .map((entry, idx) => {
        const fish = FISH_BY_ID[entry.fishId] || BOSS_BY_ID[entry.fishId] || SQUID_BY_ID[entry.fishId];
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

    // 1) Rich illuminated themed aquarium water depth gradient + LED Aurora strip if equipped!
    const theme = this._aqTheme || TANK_THEMES[0];
    const decors = this._aqDecors || ['decor_kelp'];
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, theme.bgTop || '#105e82');
    bg.addColorStop(0.55, theme.bgMid || '#0a3d5a');
    bg.addColorStop(1, theme.bgBot || '#051c2c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (decors.includes('decor_led')) {
      const ledG = ctx.createLinearGradient(0, 0, w, h * 0.45);
      const hueShift = (t * 45) % 360;
      ledG.addColorStop(0, `hsla(${hueShift}, 90%, 62%, 0.16)`);
      ledG.addColorStop(0.5, `hsla(${(hueShift + 110) % 360}, 90%, 62%, 0.14)`);
      ledG.addColorStop(1, `hsla(${(hueShift + 220) % 360}, 90%, 62%, 0.16)`);
      ctx.fillStyle = ledG;
      ctx.fillRect(0, 0, w, h * 0.65);
    }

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

    // Bubbling ceramic air stone + Purchased Mini Aquarium Decorations!
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.roundRect(w * 0.055, sandTop - 3, 24, 9, 4);
    ctx.fill();

    if (decors.includes('decor_coral')) {
      const coralCols = ['#f43f5e', '#c084fc', '#fb923c'];
      for (let i = 0; i < 3; i++) {
        const cx = w * (0.24 + i * 0.18);
        ctx.strokeStyle = coralCols[i];
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, sandTop + 2);
        ctx.lineTo(cx, sandTop - 28);
        ctx.moveTo(cx, sandTop - 14);
        ctx.lineTo(cx - 14, sandTop - 30);
        ctx.moveTo(cx, sandTop - 18);
        ctx.lineTo(cx + 14, sandTop - 34);
        ctx.stroke();
      }
    }
    if (decors.includes('decor_volcano')) {
      const vx = w * 0.84;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(vx - 30, sandTop + 4);
      ctx.lineTo(vx - 10, sandTop - 36);
      ctx.lineTo(vx + 10, sandTop - 36);
      ctx.lineTo(vx + 30, sandTop + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.beginPath();
      ctx.ellipse(vx, sandTop - 36, 9, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (decors.includes('decor_treasure')) {
      const tx = w * 0.48;
      ctx.fillStyle = '#92400e';
      ctx.fillRect(tx - 18, sandTop - 22, 36, 22);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(tx - 16, sandTop - 24, 32, 5);
    }
    if (decors.includes('decor_castle')) {
      const cx = w * 0.16;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(cx - 24, sandTop - 44, 48, 44);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - 28, sandTop - 58, 14, 58);
      ctx.fillRect(cx + 14, sandTop - 58, 14, 58);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 7, sandTop - 26, 14, 26);
    }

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
      drawFishArtwork(ctx, sw.fish, sw.artSize, { swimPhase: sw.phase, variant: sw.entry.variant || null });
      ctx.restore();

      // Compact pill label clearly showing fish name + mutant badge + true length & weight
      const mTag = sw.entry.variant && MUTANT_VARIANTS[sw.entry.variant] ? `${MUTANT_VARIANTS[sw.entry.variant].icon} ` : '';
      const growTag = (sw.entry.growthPct || 0) > 0.01 ? ` ↑` : '';
      const label = `${mTag}${sw.entry.name}${growTag} · ${sw.entry.sizeCm}cm (${sw.entry.weightKg}kg)`;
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

  /** Hub Tab 7: Boats & Kayaks, Companion Pets, 3D Wardrobe, and 3D Camp Upgrades! */
  _renderCampFleet(save) {
    // Sub-category filter chips for instant jumping (Tất cả / Thuyền / Thú cưng / Thời trang / Bãi trại)
    const campFilters = [
      { id: 'all', label: '✨ Tất cả' },
      { id: 'boats', label: `🚣 Thuyền (${BOATS.length})` },
      { id: 'pets', label: `🐕 Thú Cưng (${PETS.length})` },
      { id: 'wardrobe', label: '🧥 Thời Trang 3D' },
      { id: 'camp', label: `⛺ Lều & Bãi Trại (${CAMP_TENTS.length + CAMP_EXTRAS.length})` },
    ];
    if (this.el.hubCampFilters) {
      this.el.hubCampFilters.innerHTML = '';
      for (const f of campFilters) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `filter-pill ${this.campFilter === f.id ? 'active' : ''}`;
        b.textContent = f.label;
        b.addEventListener('click', () => {
          this.campFilter = f.id;
          this._renderCampFleet(save);
        });
        this.el.hubCampFilters.appendChild(b);
      }
    }
    this.el.hubPaneCamp?.querySelectorAll?.('[data-camp-sec]')?.forEach?.((sec) => {
      sec.classList.toggle('hidden', this.campFilter !== 'all' && sec.dataset.campSec !== this.campFilter);
    });

    // 1) Boats
    if (this.el.hubBoatsGrid) {
      const owned = save.ownedBoats || ['boat_none'];
      const active = save.activeBoat || 'boat_none';
      this.el.hubBoatsGrid.innerHTML = '';
      for (const b of BOATS) {
        const has = b.price === 0 || owned.includes(b.id);
        const eq = active === b.id;
        const card = document.createElement('div');
        card.className = `hub-skill-card ${eq ? 'is-active' : ''}`;
        card.innerHTML = `
          <div class="hub-skill-head">
            <span class="hub-skill-ico">${b.icon}</span>
            <div><strong>${b.name}</strong><small>${b.desc}</small></div>
          </div>
          <button type="button" class="small-btn ${eq ? 'alt' : ''}">
            ${eq ? '✓ Đang chọn' : has ? '⛵ Chọn thuyền này' : `🪙 Mua (${fmt(b.price)} xu)`}
          </button>
        `;
        card.querySelector('button').addEventListener('click', () => this.cb.onSelectOrBuyBoat?.(b.id));
        this.el.hubBoatsGrid.appendChild(card);
      }
    }

    // 2) Companion Pets + Feed Pet button
    if (this.el.hubPetsGrid) {
      const owned = save.ownedPets || ['pet_none'];
      const active = save.activePet || 'pet_none';
      this.el.hubPetsGrid.innerHTML = '';
      for (const p of PETS) {
        const has = p.price === 0 || owned.includes(p.id);
        const eq = active === p.id;
        const rawBond = save.petBonds?.[p.id];
        const bond = typeof rawBond === 'number' ? rawBond : rawBond?.level || 1;
        const card = document.createElement('div');
        card.className = `hub-skill-card ${eq ? 'is-active' : ''}`;
        card.innerHTML = `
          <div class="hub-skill-head">
            <span class="hub-skill-ico">${p.icon}</span>
            <div><strong>${p.name}${has && p.id !== 'pet_none' ? ` · Thân thiết Lv.${bond}` : ''}</strong><small>${p.desc}</small></div>
          </div>
          <div class="hub-card-actions">
            <button type="button" class="small-btn pet-main-btn ${eq ? 'alt' : ''}">
              ${eq ? '✓ Đang đồng hành' : has ? '🐾 Gọi đi cùng' : `🪙 Nhận nuôi (${fmt(p.price)} xu)`}
            </button>
            ${has && p.id !== 'pet_none' ? `<button type="button" class="small-btn alt pet-feed-btn">🐟 Cho ăn cá (+Lv)</button>` : ''}
          </div>
        `;
        card.querySelector('.pet-main-btn').addEventListener('click', () => this.cb.onSelectOrBuyPet?.(p.id));
        card.querySelector('.pet-feed-btn')?.addEventListener('click', () => this.cb.onFeedPet?.(p.id));
        this.el.hubPetsGrid.appendChild(card);
      }
    }

    // 3) 3D Angler Wardrobe (Hats, Jackets, Glasses, Backpacks)
    if (this.el.hubWardrobeGrid) {
      this.el.hubWardrobeGrid.innerHTML = '';
      const catNames = { hat: 'Mũ', jacket: 'Áo', glasses: 'Kính', backpack: 'Ba lô' };
      for (const [cat, items] of Object.entries(WARDROBE)) {
        const owned = save.ownedWardrobe?.[cat] || [items[0].id];
        const eq = save.wardrobe?.[cat] || items[0].id;
        for (const it of items) {
          const has = it.price === 0 || owned.includes(it.id);
          const isEq = eq === it.id;
          const card = document.createElement('div');
          card.className = `hub-skill-card ${isEq ? 'is-active' : ''}`;
          card.innerHTML = `
            <div class="hub-skill-head">
              <span class="hub-skill-ico">${it.icon}</span>
              <div><strong>[${catNames[cat]}] ${it.name}</strong><small>${it.bonus || 'Hiển thị trực tiếp trên nhân vật 3D'}</small></div>
            </div>
            <button type="button" class="small-btn ${isEq ? 'alt' : ''}">
              ${isEq ? '✓ Đang mặc' : has ? 'Mặc ngay' : `🪙 Mua (${fmt(it.price)} xu)`}
            </button>
          `;
          card.querySelector('button').addEventListener('click', () => this.cb.onSelectOrBuyWardrobe?.(cat, it.id));
          this.el.hubWardrobeGrid.appendChild(card);
        }
      }
    }

    // 4) 3D Camp Tents & Extras (Glamping, Pavilion, RGB Lights, BBQ, Lounger, Speaker)
    if (this.el.hubCampGrid) {
      this.el.hubCampGrid.innerHTML = '';
      const ownedT = save.camp?.ownedTents || ['tent_classic'];
      const actT = save.camp?.activeTent || 'tent_classic';
      for (const t of CAMP_TENTS) {
        const has = t.price === 0 || ownedT.includes(t.id);
        const eq = actT === t.id;
        const card = document.createElement('div');
        card.className = `hub-skill-card ${eq ? 'is-active' : ''}`;
        card.innerHTML = `
          <div class="hub-skill-head">
            <span class="hub-skill-ico">${t.icon}</span>
            <div><strong>${t.name}</strong><small>${t.desc}</small></div>
          </div>
          <button type="button" class="small-btn ${eq ? 'alt' : ''}">
            ${eq ? '✓ Đang dựng' : has ? 'Dựng lều này' : `🪙 Mua (${fmt(t.price)} xu)`}
          </button>
        `;
        card.querySelector('button').addEventListener('click', () => this.cb.onSelectOrBuyCampTent?.(t.id));
        this.el.hubCampGrid.appendChild(card);
      }
      const ownedE = save.camp?.ownedExtras || [];
      const actE = save.camp?.activeExtras || [];
      for (const ex of CAMP_EXTRAS) {
        const has = ownedE.includes(ex.id);
        const on = actE.includes(ex.id);
        const card = document.createElement('div');
        card.className = `hub-skill-card ${on ? 'is-active' : ''}`;
        card.innerHTML = `
          <div class="hub-skill-head">
            <span class="hub-skill-ico">${ex.icon}</span>
            <div><strong>${ex.name}</strong><small>${ex.desc}</small></div>
          </div>
          <button type="button" class="small-btn ${on ? 'alt' : ''}">
            ${has ? (on ? '✓ Đang đặt (Bấm để cất)' : 'Đặt ra bãi trại') : `🪙 Mua (${fmt(ex.price)} xu)`}
          </button>
        `;
        card.querySelector('button').addEventListener('click', () => this.cb.onToggleOrBuyCampExtra?.(ex.id));
        this.el.hubCampGrid.appendChild(card);
      }
    }
  }

  /** Hub Tab 8: Tackle Rig Builder (Hooks + Sinkers + Leaders) & Crab Traps! */
  _renderTackleBuilder(save) {
    const mods = getTackleRigModifiers(save);
    if (this.el.hubTackleSummary) {
      this.el.hubTackleSummary.textContent = `🪝 Giàn câu: ${mods.hook.icon} ${mods.hook.name} · ${mods.sinker.icon} ${mods.sinker.name} · ${mods.leader.icon} ${mods.leader.name} (Cắn ×${mods.biteSpeedMult.toFixed(2)} · Hiếm +${Math.round(mods.rareBonus * 100)}% · Giảm rỉa giả −${Math.round(mods.fakeBiteReduction * 100)}%)`;
    }
    const tackleFilters = [
      { id: 'all', label: '✨ Tất cả' },
      { id: 'hook', label: `🪝 Lưỡi Câu (${HOOKS.length})` },
      { id: 'sinker', label: `⚖️ Chì (${SINKERS.length})` },
      { id: 'leader', label: `💎 Dây Thẻo (${LEADERS.length})` },
      { id: 'trap', label: `🦀 Lồng Tôm Cua (${TRAP_TYPES.length})` },
    ];
    if (this.el.hubTackleFilters) {
      this.el.hubTackleFilters.innerHTML = '';
      for (const f of tackleFilters) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `filter-pill ${this.tackleFilter === f.id ? 'active' : ''}`;
        b.textContent = f.label;
        b.addEventListener('click', () => {
          this.tackleFilter = f.id;
          this._renderTackleBuilder(save);
        });
        this.el.hubTackleFilters.appendChild(b);
      }
    }
    this.el.hubPaneTackle?.querySelectorAll?.('[data-tackle-sec]')?.forEach?.((sec) => {
      sec.classList.toggle('hidden', this.tackleFilter !== 'all' && sec.dataset.tackleSec !== this.tackleFilter);
    });
    const renderCat = (el, cat, list) => {
      if (!el) return;
      const owned = save.ownedTackle?.[cat] || [list[0].id];
      const eq = save.tackleRig?.[cat] || list[0].id;
      el.innerHTML = '';
      for (const it of list) {
        const has = it.price === 0 || owned.includes(it.id);
        const isEq = eq === it.id;
        const card = document.createElement('div');
        card.className = `hub-skill-card ${isEq ? 'is-active' : ''}`;
        card.innerHTML = `
          <div class="hub-skill-head">
            <span class="hub-skill-ico">${it.icon}</span>
            <div><strong>${it.name}</strong><small>${it.desc}</small></div>
          </div>
          <button type="button" class="small-btn ${isEq ? 'alt' : ''}">
            ${isEq ? '✓ Đang lắp' : has ? 'Lắp vào giàn' : `🪙 Mua (${fmt(it.price)} xu)`}
          </button>
        `;
        card.querySelector('button').addEventListener('click', () => this.cb.onSelectOrBuyTackle?.(cat, it.id));
        el.appendChild(card);
      }
    };
    renderCat(this.el.hubHooksGrid, 'hook', HOOKS);
    renderCat(this.el.hubSinkersGrid, 'sinker', SINKERS);
    renderCat(this.el.hubLeadersGrid, 'leader', LEADERS);

    if (this.el.hubTrapsGrid) {
      const owned = save.traps?.ownedTypes || ['trap_bamboo'];
      const act = save.traps?.activeType || 'trap_bamboo';
      this.el.hubTrapsGrid.innerHTML = '';
      for (const tr of TRAP_TYPES) {
        const has = owned.includes(tr.id);
        const isEq = act === tr.id;
        const card = document.createElement('div');
        card.className = `hub-skill-card ${isEq ? 'is-active' : ''}`;
        card.innerHTML = `
          <div class="hub-skill-head">
            <span class="hub-skill-ico">${tr.icon}</span>
            <div><strong>${tr.name}</strong><small>${tr.desc}</small></div>
          </div>
          <button type="button" class="small-btn ${isEq ? 'alt' : ''}">
            ${isEq ? '✓ Đang dùng (Phím 7 thả lồng)' : has ? 'Chọn lồng này' : `🪙 Mua (${fmt(tr.price)} xu)`}
          </button>
        `;
        card.querySelector('button').addEventListener('click', () => this.cb.onSelectOrBuyTrap?.(tr.id));
        this.el.hubTrapsGrid.appendChild(card);
      }
    }
  }

  /** Hub Tab 9: 8-Lake Story Quests ("Lão Ngư 8 Miền")! */
  _renderStory(save) {
    const story = ensureStoryProgress(save);
    const doneCnt = Object.values(story).filter((s) => s.completed).length;
    if (this.el.hubStorySummary) {
      this.el.hubStorySummary.textContent = `📖 Hành Trình Lão Ngư 8 Miền: Đã hoàn tất ${doneCnt}/${STORY_CHAPTERS.length} chương · Hoàn thành các chặng để nhận Xu, XP & Mảnh Cổ Vật!`;
    }
    if (!this.el.hubStoryGrid) return;
    this.el.hubStoryGrid.innerHTML = '';
    for (const ch of STORY_CHAPTERS) {
      const st = story[ch.zoneId];
      const stage = ch.stages[st.stageIdx] || ch.stages[ch.stages.length - 1];
      const prog = st.completed ? stage.target : Math.min(stage.target, st.progress || 0);
      const pct = Math.round((prog / Math.max(1, stage.target)) * 100);
      const canClaim = !st.completed && prog >= stage.target;
      const zName = ZONES_BY_ID[ch.zoneId]?.name || ch.zoneId;
      const card = document.createElement('div');
      card.className = `hub-quest-card ${canClaim ? 'is-done' : ''} ${st.completed ? 'is-claimed' : ''}`;
      card.innerHTML = `
        <div class="hub-quest-head">
          <span class="hub-quest-ico">${ch.npcIcon}</span>
          <div class="hub-quest-meta">
            <strong>${ch.title} — ${ch.npcName} (${zName})</strong>
            <small>${ch.lore}</small>
            <small style="color:#7dd3fc;">Chặng ${Math.min(st.stageIdx + 1, ch.stages.length)}/${ch.stages.length}: ${st.completed ? '✓ Đã hoàn thành toàn bộ chương!' : stage.text}</small>
          </div>
          <span class="hub-quest-prog">${prog}/${stage.target}</span>
        </div>
        <div class="hub-quest-bar"><div class="hub-quest-fill" style="width:${pct}%"></div></div>
        <div class="hub-quest-foot">
          <span class="hub-quest-reward">🪙 +${fmt(stage.rewardCoins)} xu · ⭐ +${stage.rewardXp} XP${stage.bonusShard ? ' · 🧩 +1 Mảnh Cổ Vật' : ''}</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="small-btn alt story-go-btn">🗺️ Tới hồ</button>
            <button type="button" class="small-btn story-claim-btn ${canClaim ? '' : 'alt'}" ${canClaim ? '' : 'disabled'}>
              ${st.completed ? '✓ Hoàn tất' : canClaim ? '🎁 Nhận thưởng' : 'Đang làm'}
            </button>
          </div>
        </div>
      `;
      card.querySelector('.story-go-btn').addEventListener('click', () => this.cb.onTravelToZone?.(ch.zoneId));
      if (canClaim) {
        card.querySelector('.story-claim-btn').addEventListener('click', () => this.cb.onClaimStory?.(ch.zoneId));
      }
      this.el.hubStoryGrid.appendChild(card);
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
