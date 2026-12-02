/**
 * UI Manager: minimalist HUD (+ angler needs panel), Menu, Catch/Fail card,
 * 7-tab Shop (equipment, bait, nests, food), Fish-dex Journal, Zone Map with hourly tickets,
 * Pause screen and Toasts.
 */

import {
  GAME_STATES,
  RARITY_META,
  RARITY_ORDER,
  TIME_PERIOD_META,
  XP_CURVE,
  getDepthBand,
} from '../config/constants.js?v=21';
import { FISH_DATA, getFishForZone } from '../config/fishData.js?v=21';
import { DIET_META, ITEMS_BY_ID, SHOP_TABS, isOwned } from '../config/gear.js?v=21';
import { ZONES, ZONES_BY_ID } from '../config/zones.js?v=21';
import {
  RIG_BY_ID,
  getDurabilityPenalty,
  getMarketPrice,
} from '../core/progression.js?v=21';
import {
  TICKET_PACKS,
  formatHours,
  formatRealTimeRemaining,
  getFee,
  getRemainingHours,
  ticketPrice,
} from '../core/session.js?v=21';
import { getLakeSpotConfig, getSpotModifiers } from '../core/spotLottery.js?v=21';
import { getFarmReadySummary } from '../core/farmSystems.js?v=21';
import { getWeatherEnergyMeta } from '../core/angler.js?v=21';
import { renderFishPortrait } from '../render/fishRenderer.js?v=21';
import { renderRodCardPreview } from '../render/rodRenderer.js?v=21';
import { renderZonePreview } from '../render/zonePreview.js?v=21';
import { HubView } from './hubView.js?v=21';
import { InventoryView } from './inventoryView.js?v=21';
import { MultiplayerView } from './multiplayerView.js?v=21';
import { SpotLotteryView } from './spotLotteryView.js?v=21';
import { COSMIC_EVENTS, MUTANT_VARIANTS, RADIO_STATIONS, SEASON_BY_ID } from '../core/v3Systems.js?v=21';

function formatNum(n) {
  return Math.round(n).toLocaleString('vi-VN');
}

export class UIManager {
  constructor(actions) {
    this.actions = actions;
    this.webgl3d = actions.webgl3d || null;
    this.journalFilterZone = 'all';
    this.journalFilterRarity = 'all';
    this.shopTab = 'rod';
    this.selectedMapZoneId = null;
    this.resetConfirmArmed = false;
    this.blockReason = null;
    this.lastState = GAME_STATES.MENU;
    this.cameraMode = 'third';
    this.ytPlaying = false;

    this._cacheElements();
    this.inventory = new InventoryView(this.el, {
      onEquip: (catId, itemId) => this.actions.onShopEquip?.(catId, itemId),
      onUnequip: (catId) => this.actions.onUnequipItem?.(catId),
      onConsumeFood: (itemId) => this.actions.onUseFood?.(itemId, false),
      onRepairGear: () => this.actions.onRepairGear?.(),
      onInvalidDrop: (msg) => this.showToast(msg, 'warn', 2600),
      onOpenShop: (catId) => {
        if (catId && catId !== 'all') this.shopTab = catId;
        this.actions.onOpenOverlay?.(GAME_STATES.SHOP);
      },
    });
    this.hub = new HubView(this.el, {
      onSellAllKeepnet: () => this.actions.onSellAllKeepnet?.(),
      onSellKeepnetOne: (uid) => this.actions.onSellKeepnetOne?.(uid),
      onMoveToAquarium: (uid) => this.actions.onMoveToAquarium?.(uid),
      onSellAquariumFish: (uid) => this.actions.onSellAquariumFish?.(uid),
      onEatAquariumFish: (uid) => this.actions.onEatAquariumFish?.(uid),
      onRemoveAquariumFish: (uid) => this.actions.onRemoveAquariumFish?.(uid),
      onGrillFish: (uid) => this.actions.onGrillFish?.(uid),
      onCraftBait: (recipeId) => this.actions.onCraftBait?.(recipeId),
      onTravelToZone: (zoneId) => this.actions.onTravelToZone?.(zoneId),
      onClaimQuest: (id) => this.actions.onClaimQuest?.(id),
      onRerollQuests: () => this.actions.onRerollQuests?.(),
      onUpgradeSkill: (id) => this.actions.onUpgradeSkill?.(id),
      onEquipTitle: (id) => this.actions.onEquipTitle?.(id),
      onClaimAchievement: (id) => this.actions.onClaimAchievement?.(id),
      onEquipRodSkin: (id) => this.actions.onEquipRodSkin?.(id),
      onFeedAquarium: (tid) => this.actions.onFeedAquarium?.(tid),
      onClaimAquariumIncome: () => this.actions.onClaimAquariumIncome?.(),
      onSelectTank: (tid) => this.actions.onSelectTank?.(tid),
      onUnlockTank: (tid) => this.actions.onUnlockTank?.(tid),
      onBuyTankDecor: (tid, did) => this.actions.onBuyTankDecor?.(tid, did),
      onSelectOrBuyBoat: (id) => this.actions.onSelectOrBuyBoat?.(id),
      onSelectOrBuyPet: (id) => this.actions.onSelectOrBuyPet?.(id),
      onFeedPet: (id) => this.actions.onFeedPet?.(id),
      onSelectOrBuyWardrobe: (cat, id) => this.actions.onSelectOrBuyWardrobe?.(cat, id),
      onSelectOrBuyCampTent: (id) => this.actions.onSelectOrBuyCampTent?.(id),
      onToggleOrBuyCampExtra: (id) => this.actions.onToggleOrBuyCampExtra?.(id),
      onSelectOrBuyTackle: (cat, id) => this.actions.onSelectOrBuyTackle?.(cat, id),
      onSelectOrBuyTrap: (id) => this.actions.onSelectOrBuyTrap?.(id),
      onClaimStory: (zid) => this.actions.onClaimStory?.(zid),
    });
    this.spotLottery = new SpotLotteryView(this.el, {
      onTickSound: (p) => this.actions.onLotteryTick?.(p),
      onCommitSpot: (zoneId, spotNum, silent) => this.actions.onCommitSpot?.(zoneId, spotNum, silent),
    });
    this.multiplayer = new MultiplayerView(this.el, {
      onSendChat: (text) => this.actions.onSendChat?.(text),
      onChangeName: (name) => this.actions.onChangeName?.(name),
      onSwitchRoom: (code) => this.actions.onSwitchRoom?.(code),
      onCopyInvite: () => this.actions.onCopyInvite?.(),
      onReconnect: (url) => this.actions.onReconnectMP?.(url),
      onToggleMic: () => this.actions.onToggleMic?.(),
      onToggleDeafen: () => this.actions.onToggleDeafen?.(),
      onToggleMutePeer: (id, name) => this.actions.onToggleMutePeer?.(id, name),
      onStartTournament: (cfg) => this.actions.onStartTournament?.(cfg),
      onTriggerWorldEvent: () => this.actions.onTriggerWorldEvent?.(),
      onPostTrade: (key, coins) => this.actions.onPostTrade?.(key, coins),
      onCancelTrade: (tradeId) => this.actions.onCancelTrade?.(tradeId),
      onAcceptTrade: (listing) => this.actions.onAcceptTrade?.(listing),
      onRequestSwap: (id, name, spot) => this.actions.onRequestSwap?.(id, name, spot),
      onSendGift: (id, name) => this.actions.onSendGift?.(id, name),
      onViewAquarium: (id, name) => this.actions.onViewAquarium?.(id, name),
      onViewOwnAquarium: () => this.actions.onViewOwnAquarium?.(),
      onStartRaid: () => this.actions.onStartRaid?.(),
      onStartBingo: () => this.actions.onStartBingo?.(),
    });
    this._bindUIEvents();
    this._initHudLayoutObserver();
  }

  _initHudLayoutObserver() {
    if (typeof ResizeObserver !== 'undefined') {
      this._hudResizeObs = new ResizeObserver(() => this.syncHudLayout());
      if (this.el.hudTop) this._hudResizeObs.observe(this.el.hudTop);
      if (this.el.hudBottom) this._hudResizeObs.observe(this.el.hudBottom);
    }
  }

  /**
   * Dynamically measures BOTH #hud-top and #hud-bottom so:
   * - #hud-left-rail (Angler Status + Sonar + Underwater Cam) and #hud-center-banners NEVER overlap #hud-top
   * - #hud-chat-box, #hud-left-rail and #mobile-dpad NEVER overlap or cover any button in #hud-bottom
   *   at ANY viewport width (desktop, laptop, tablet, or mobile)!
   */
  syncHudLayout() {
    const root = this.el.gameRoot || document.documentElement;
    const hudTop = this.el.hudTop;
    if (typeof root?.style?.setProperty !== 'function' || !hudTop || hudTop.classList.contains('hidden')) return;
    if (typeof hudTop.getBoundingClientRect !== 'function') return;
    const topRect = hudTop.getBoundingClientRect();
    if (!topRect || topRect.height <= 0) return;
    const leftGroup = hudTop.querySelector?.('.hud-left');
    const leftRect = leftGroup?.getBoundingClientRect?.();
    const leftBottom = leftRect && leftRect.height > 0 ? leftRect.bottom : topRect.bottom;
    root.style.setProperty('--hud-left-top', `${Math.ceil(leftBottom + 8)}px`);
    root.style.setProperty('--hud-center-top', `${Math.ceil(topRect.bottom + 8)}px`);

    // Measure live #hud-bottom footprint & dynamically clear Chat, Left Rail & Mobile D-Pad!
    const hudBot = this.el.hudBottom;
    if (hudBot && !hudBot.classList.contains('hidden') && typeof hudBot.getBoundingClientRect === 'function') {
      const botRect = hudBot.getBoundingClientRect();
      if (botRect && botRect.height > 0) {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 720;
        const clearAboveBot = Math.max(88, Math.ceil(vh - botRect.top + 8));

        // Right side: if #hud-bottom doesn't collide horizontally with #hud-chat-box, tuck chat nicely at bottom: 14px!
        const chatEl = this.el.hudChatBox;
        const chatW = chatEl && !chatEl.classList.contains('hidden')
          ? Math.max(chatEl.getBoundingClientRect?.().width || 0, chatEl.classList.contains('collapsed') ? 160 : Math.min(286, vw - 24))
          : Math.min(286, vw - 24);
        const chatLeft = vw - 14 - chatW;
        const chatClearsHoriz = botRect.right + 12 < chatLeft;
        root.style.setProperty('--hud-chat-bottom', `${chatClearsHoriz ? 14 : clearAboveBot}px`);

        // Left side: keep Left Rail & Mobile D-Pad clear of #hud-bottom horizontally or vertically!
        const leftRailRight = (vw <= 760 ? 176 : 216) + 12;
        const leftClearsHoriz = botRect.left - 12 > leftRailRight;
        root.style.setProperty('--hud-left-bottom', `${leftClearsHoriz ? 14 : clearAboveBot}px`);
        const dpadRight = 132 + 12;
        const dpadClearsHoriz = botRect.left - 12 > dpadRight;
        root.style.setProperty('--hud-dpad-bottom', `${dpadClearsHoriz ? 16 : clearAboveBot + 4}px`);
      }
    }
  }

  _cacheElements() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      gameRoot: $('game-root'),
      bg3dCanvas: $('bg-3d-canvas'),
      gameCanvas: $('game-canvas'),
      hudTop: $('hud-top'),
      hudBottom: $('hud-bottom'),
      hudCenterBanners: $('hud-center-banners'),
      hudTimePill: $('hud-time-pill'),
      hudZoneName: $('hud-zone-name'),
      btnHudSpot: $('btn-hud-spot'),
      hudSpotText: $('hud-spot-text'),
      hudWeatherIcon: $('hud-weather-icon'),
      hudClock: $('hud-clock'),
      hudWeatherLabel: $('hud-weather-label'),
      hudSyncDot: $('hud-sync-dot'),
      hudLevel: $('hud-level'),
      hudXpFill: $('hud-xp-fill'),
      hudCoins: $('hud-coins'),
      hudMenuWrap: $('hud-menu-wrap'),
      btnHudMenu: $('btn-hud-menu'),
      hudMenuDropdown: $('hud-menu-dropdown'),
      btnHudMenuClose: $('btn-hud-menu-close'),
      hudMenuCenterTitle: $('hud-menu-center-title'),
      hudMenuCenterSub: $('hud-menu-center-sub'),
      btnHub: $('btn-hub'),
      btnMenuSpot: $('btn-menu-spot'),
      btnMultiplayer: $('btn-multiplayer'),
      mpStatusDot: $('mp-status-dot'),
      mpHudLabel: $('mp-hud-label'),
      btnVoiceMic: $('btn-voice-mic'),
      voiceMicIcon: $('voice-mic-icon'),
      voiceMicLabel: $('voice-mic-label'),
      btnVoiceDeafen: $('btn-voice-deafen'),
      voiceDeafenIcon: $('voice-deafen-icon'),
      voiceDeafenLabel: $('voice-deafen-label'),
      btnCamera: $('btn-camera'),
      cameraLabel: $('camera-label'),
      btnSonar: $('btn-sonar'),
      sonarPanel: $('sonar-panel'),
      sonarCanvas: $('sonar-canvas'),
      btnSonarClose: $('btn-sonar-close'),
      sonarStatus: $('sonar-status'),
      underwaterCamPanel: $('underwater-cam-panel'),
      underwaterCamCanvas: $('underwater-cam-canvas'),
      underwaterCamStatus: $('underwater-cam-status'),
      btnUcamClose: $('btn-ucam-close'),
      btnUcam: $('btn-ucam'),
      btnPhoto: $('btn-photo'),
      btnBoat: $('btn-boat'),
      btnAnchor: $('btn-anchor'),
      btnTrap: $('btn-trap'),
      btnSquidLamp: $('btn-squid-lamp'),
      btnRadio: $('btn-radio'),
      btnFarm: $('btn-farm'),
      radioPanel: $('radio-panel'),
      btnRadioStop: $('btn-radio-stop'),
      btnRadioMinimize: $('btn-radio-minimize'),
      btnRadioClose: $('btn-radio-close'),
      ytMiniNow: $('yt-mini-now'),
      btnRadioExpandMini: $('btn-radio-expand-mini'),
      btnRadioStopMini: $('btn-radio-stop-mini'),
      radioOfflineStations: $('radio-offline-stations'),
      ytSearchForm: $('yt-search-form'),
      ytSearchInput: $('yt-search-input'),
      btnYtSearch: $('btn-yt-search'),
      ytNowTitle: $('yt-now-title'),
      ytPlayerWrap: $('yt-player-wrap'),
      ytIframe: $('yt-iframe'),
      ytSearchResults: $('yt-search-results'),
      ytPlaylist: $('yt-playlist'),
      photoOverlay: $('photo-mode-overlay'),
      photoVignetteEl: $('photo-vignette'),
      photoFlash: $('photo-flash'),
      photoFilterBar: $('photo-filter-bar'),
      photoZoomSlider: $('photo-zoom-slider'),
      photoVignetteToggle: $('photo-vignette-toggle'),
      photoWatermarkToggle: $('photo-watermark-toggle'),
      btnPhotoCapture: $('btn-photo-capture'),
      btnPhotoResetAngle: $('btn-photo-reset-angle'),
      btnPhotoClose: $('btn-photo-close'),
      btnHeadlamp: $('btn-headlamp'),
      muteIcon: $('mute-icon'),
      contextHint: $('context-hint'),
      btnCoopHelp: $('btn-coop-help'),
      btnRhythm: $('btn-rhythm'),
      btnOrbitReset: $('btn-orbit-reset'),
      btnRetrieve: $('btn-retrieve'),
      toastContainer: $('toast-container'),

      anglerPanel: $('angler-panel'),
      anglerMood: $('angler-mood'),
      barHungerFill: $('bar-hunger-fill'),
      barHungerVal: $('bar-hunger-val'),
      barThirstFill: $('bar-thirst-fill'),
      barThirstVal: $('bar-thirst-val'),
      barEnergyFill: $('bar-energy-fill'),
      barEnergyVal: $('bar-energy-val'),
      btnSession: $('btn-session'),
      sessionText: $('session-text'),
      btnBaitPill: $('btn-bait-pill'),
      baitText: $('bait-text'),
      btnRigMode: $('btn-rig-mode'),
      rigModeText: $('rig-mode-text'),
      btnDurabilityPill: $('btn-durability-pill'),
      durabilityText: $('durability-text'),
      hudEventBar: $('hud-event-bar'),
      hudEventText: $('hud-event-text'),
      hudTournamentBar: $('hud-tournament-bar'),
      hudTournText: $('hud-tourn-text'),
      hudCoopBar: $('hud-coop-bar'),
      hudCoopText: $('hud-coop-text'),
      btnCoopAssist: $('btn-coop-assist'),
      btnCoopDismiss: $('btn-coop-dismiss'),
      hudSwapBar: $('hud-swap-bar'),
      hudSwapText: $('hud-swap-text'),
      btnSwapAccept: $('btn-swap-accept'),
      btnSwapDecline: $('btn-swap-decline'),
      mobileDpad: $('mobile-dpad'),
      dpadUp: $('dpad-up'),
      dpadDown: $('dpad-down'),
      dpadLeft: $('dpad-left'),
      dpadRight: $('dpad-right'),
      btnScoop: $('btn-scoop'),
      btnStandRod: $('btn-stand-rod'),
      btnNest: $('btn-nest'),
      btnCampfireQuick: $('btn-campfire-quick'),
      btnEat: $('btn-eat'),
      btnDrink: $('btn-drink'),

      hudChatBox: $('hud-chat-box'),
      hudChatTitle: $('hud-chat-title'),
      btnHudChatOpenMp: $('btn-hud-chat-open-mp'),
      btnHudChatToggle: $('btn-hud-chat-toggle'),
      hudChatBody: $('hud-chat-body'),
      hudChatFeed: $('hud-chat-feed'),
      hudChatEmojis: $('hud-chat-emojis'),
      hudChatForm: $('hud-chat-form'),
      hudChatInput: $('hud-chat-input'),
      btnHudChatSend: $('btn-hud-chat-send'),

      screenMenu: $('screen-menu'),
      menuProgress: $('menu-progress-strip'),
      menuLevel: $('menu-level'),
      menuCoins: $('menu-coins'),
      menuDex: $('menu-dex'),
      btnPlay: $('btn-play'),

      modalCatch: $('modal-catch'),
      catchBadges: $('catch-header-badges'),
      catchCanvas: $('catch-fish-canvas'),
      catchTitle: $('catch-title'),
      catchSubtitle: $('catch-subtitle'),
      catchMetrics: $('catch-metrics'),
      catchDesc: $('catch-desc'),
      catchRewards: $('catch-rewards'),
      catchChoiceRow: $('catch-choice-row'),
      btnCatchSell: $('btn-catch-sell'),
      btnCatchKeep: $('btn-catch-keep'),
      btnCatchAquarium: $('btn-catch-aquarium'),
      btnCatchRelease: $('btn-catch-release'),
      btnCatchContinue: $('btn-catch-continue'),

      modalShop: $('modal-shop'),
      shopCoins: $('shop-coins'),
      shopTabs: $('shop-tabs'),
      shopGrid: $('shop-grid'),

      modalInventory: $('modal-inventory'),
      invSlotsLeft: $('inv-slots-left'),
      invSlotsRight: $('inv-slots-right'),
      invAnglerDrop: $('inv-angler-drop'),
      invAnglerCanvas: $('inv-angler-canvas'),
      invLoadoutStats: $('inv-loadout-stats'),
      invFilters: $('inv-filters'),
      invItemsGrid: $('inv-items-grid'),

      modalSpotDraw: $('modal-spot-draw'),
      spotModalTitle: $('spot-modal-title'),
      spotModalSub: $('spot-modal-sub'),
      spotDrum: $('spot-drum'),
      spotDrumNum: $('spot-drum-num'),
      spotDrumSub: $('spot-drum-sub'),
      btnSpotSpin: $('btn-spot-spin'),
      btnSpotReshuffle: $('btn-spot-reshuffle'),
      btnSpotGo: $('btn-spot-go'),
      spotResultCard: $('spot-result-card'),
      spotBoardGrid: $('spot-board-grid'),

      modalMultiplayer: $('modal-multiplayer'),
      mpConnBadge: $('mp-conn-badge'),
      mpTabs: $('mp-tabs'),
      mpPaneChat: $('mp-pane-chat'),
      mpPaneRank: $('mp-pane-rank'),
      mpPaneTourn: $('mp-pane-tourn'),
      mpPaneRaid: $('mp-pane-raid'),
      mpPaneTrade: $('mp-pane-trade'),
      mpPaneRoom: $('mp-pane-room'),
      mpRaidStatus: $('mp-raid-status'),
      btnMpStartRaid: $('btn-mp-start-raid'),
      mpBingoStatus: $('mp-bingo-status'),
      mpBingoGrid: $('mp-bingo-grid'),
      btnMpStartBingo: $('btn-mp-start-bingo'),
      mpEventBox: $('mp-event-box'),
      mpEventInfo: $('mp-event-info'),
      btnMpTriggerEvent: $('btn-mp-trigger-event'),
      mpTradeItemSelect: $('mp-trade-item-select'),
      mpTradePriceInput: $('mp-trade-price-input'),
      btnMpPostTrade: $('btn-mp-post-trade'),
      mpTradeList: $('mp-trade-list'),
      mpTournStatus: $('mp-tourn-status'),
      mpTournSetup: $('mp-tourn-setup'),
      mpTournMode: $('mp-tourn-mode'),
      mpTournDuration: $('mp-tourn-duration'),
      btnMpStartTourn: $('btn-mp-start-tourn'),
      mpTournStandings: $('mp-tourn-standings'),
      mpChatList: $('mp-chat-list'),
      mpQuickCheers: $('mp-quick-cheers'),
      mpChatForm: $('mp-chat-form'),
      mpChatInput: $('mp-chat-input'),
      btnMpChatSend: $('btn-mp-chat-send'),
      mpRankList: $('mp-rank-list'),
      mpNameInput: $('mp-name-input'),
      btnMpSaveName: $('btn-mp-save-name'),
      mpRoomInput: $('mp-room-input'),
      btnMpJoinRoom: $('btn-mp-join-room'),
      btnMpPublicRoom: $('btn-mp-public-room'),
      btnMpRandomRoom: $('btn-mp-random-room'),
      mpInviteUrl: $('mp-invite-url'),
      btnMpCopyInvite: $('btn-mp-copy-invite'),
      mpServerInput: $('mp-server-input'),
      btnMpReconnect: $('btn-mp-reconnect'),
      btnMpMicToggle: $('btn-mp-mic-toggle'),
      btnMpDeafenToggle: $('btn-mp-deafen-toggle'),
      mpWorldSyncInfo: $('mp-world-sync-info'),
      mpVoiceRoster: $('mp-voice-roster'),
      mpZoneRoster: $('mp-zone-roster'),

      modalHub: $('modal-hub'),
      hubCoins: $('hub-coins'),
      hubTabs: $('hub-tabs'),
      hubPaneMarket: $('hub-pane-market'),
      hubPaneCraft: $('hub-pane-craft'),
      hubPaneBosses: $('hub-pane-bosses'),
      hubPaneQuests: $('hub-pane-quests'),
      hubPaneAquarium: $('hub-pane-aquarium'),
      hubPaneSkills: $('hub-pane-skills'),
      hubPaneCamp: $('hub-pane-camp'),
      hubPaneTackle: $('hub-pane-tackle'),
      hubPaneStory: $('hub-pane-story'),
      hubBoatsGrid: $('hub-boats-grid'),
      hubPetsGrid: $('hub-pets-grid'),
      hubWardrobeGrid: $('hub-wardrobe-grid'),
      hubCampGrid: $('hub-camp-grid'),
      hubCampFilters: $('hub-camp-filters'),
      hubTackleSummary: $('hub-tackle-summary'),
      hubTackleFilters: $('hub-tackle-filters'),
      hubHooksGrid: $('hub-hooks-grid'),
      hubSinkersGrid: $('hub-sinkers-grid'),
      hubLeadersGrid: $('hub-leaders-grid'),
      hubTrapsGrid: $('hub-traps-grid'),
      hubStorySummary: $('hub-story-summary'),
      hubStoryGrid: $('hub-story-grid'),
      hubAqTanks: $('hub-aq-tanks'),
      hubAqIncomeBar: $('hub-aq-income-bar'),
      hubAqDecors: $('hub-aq-decors'),
      btnHubAqFeed: $('btn-hub-aq-feed'),
      btnHubAqClaim: $('btn-hub-aq-claim'),
      hubRelicBar: $('hub-relic-bar'),
      hubGrillList: $('hub-grill-list'),
      hubCraftGrid: $('hub-craft-grid'),
      hubBossGrid: $('hub-boss-grid'),
      hubMarketTrends: $('hub-market-trends'),
      btnHubSellAll: $('btn-hub-sell-all'),
      hubKeepnetGrid: $('hub-keepnet-grid'),
      btnHubRerollQuests: $('btn-hub-reroll-quests'),
      hubQuestsList: $('hub-quests-list'),
      hubAqTitle: $('hub-aq-title'),
      btnHubAqMine: $('btn-hub-aq-mine'),
      hubAqCanvas: $('hub-aq-canvas'),
      hubAqList: $('hub-aq-list'),
      hubSkillPoints: $('hub-skill-points'),
      hubSkillsGrid: $('hub-skills-grid'),
      hubAchGrid: $('hub-ach-grid'),
      hubSkinsGrid: $('hub-skins-grid'),
      hubTitlesGrid: $('hub-titles-grid'),

      modalJournal: $('modal-journal'),
      journalSummary: $('journal-summary'),
      journalZoneFilters: $('journal-zone-filters'),
      journalRarityFilters: $('journal-rarity-filters'),
      journalGrid: $('journal-grid'),

      modalMap: $('modal-map'),
      mapCoins: $('map-coins'),
      mapActiveSummary: $('map-active-summary'),
      mapGrid: $('map-grid'),
      autoRenew: $('auto-renew'),

      modalZoneDetail: $('modal-zone-detail'),
      zoneDetailCanvas: $('zone-detail-canvas'),
      zoneDetailBadges: $('zone-detail-badges'),
      zoneDetailTitle: $('zone-detail-title'),
      zoneDetailEn: $('zone-detail-en'),
      zoneDetailDesc: $('zone-detail-desc'),
      zoneDetailStats: $('zone-detail-stats'),
      zoneDetailDexCount: $('zone-detail-dex-count'),
      zoneDetailFish: $('zone-detail-fish'),
      zoneDetailTicketBox: $('zone-detail-ticket-box'),
      zoneDetailCoins: $('zone-detail-coins'),
      zoneDetailTicketStatus: $('zone-detail-ticket-status'),
      zoneDetailPacks: $('zone-detail-packs'),
      zoneDetailActions: $('zone-detail-actions'),
      btnZoneDetailClose: $('btn-zone-detail-close'),

      modalPause: $('modal-pause'),
      volumeSlider: $('volume-slider'),
      volumeValue: $('volume-value'),
      toggleHeadlamp: $('toggle-headlamp'),
      toggleDpad: $('toggle-dpad'),
      pauseEnvPresets: $('pause-env-presets'),
      saveCodeInput: $('save-code-input'),
      btnExportSave: $('btn-export-save'),
      btnImportSave: $('btn-import-save'),
      cloudCodeInput: $('cloud-code-input'),
      btnCloudPush: $('btn-cloud-push'),
      btnCloudPull: $('btn-cloud-pull'),
      pauseStats: $('pause-stats'),
      btnResetSave: $('btn-reset-save'),
    };
  }

  _bindUIEvents() {
    const a = this.actions;
    document.getElementById('btn-play').addEventListener('click', () => a.onStartGame());

    this.el.btnHudMenu?.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      this.toggleHudMenu();
    });
    this.el.btnHudMenuClose?.addEventListener('click', () => this.closeHudMenu());
    this.el.hudMenuDropdown?.querySelectorAll?.('.hud-menu-item')?.forEach?.((item) => {
      item.addEventListener('mouseenter', () => {
        if (this.el.hudMenuCenterTitle && item.dataset.wheelTitle) {
          this.el.hudMenuCenterTitle.textContent = item.dataset.wheelTitle;
        }
        if (this.el.hudMenuCenterSub && item.dataset.wheelSub) {
          this.el.hudMenuCenterSub.textContent = item.dataset.wheelSub;
        }
      });
      item.addEventListener('mouseleave', () => this._resetHudWheelCenter());
    });
    document.addEventListener?.('pointerdown', (e) => {
      if (!this.isHudMenuOpen()) return;
      if (this.el.hudMenuWrap && e?.target && this.el.hudMenuWrap.contains?.(e.target)) return;
      this.closeHudMenu();
    });

    const openFromMenu = (targetState) => {
      this.closeHudMenu();
      a.onOpenOverlay(targetState);
    };
    document.getElementById('btn-inventory').addEventListener('click', () => openFromMenu(GAME_STATES.INVENTORY));
    document.getElementById('btn-inv-to-shop').addEventListener('click', () => a.onOpenOverlay(GAME_STATES.SHOP));
    document.getElementById('btn-shop').addEventListener('click', () => openFromMenu(GAME_STATES.SHOP));
    this.el.btnHub?.addEventListener('click', () => openFromMenu(GAME_STATES.HUB));
    document.getElementById('btn-journal').addEventListener('click', () => openFromMenu(GAME_STATES.JOURNAL));
    document.getElementById('btn-map').addEventListener('click', () => openFromMenu(GAME_STATES.MAP));
    this.el.btnMenuSpot?.addEventListener('click', () => openFromMenu(GAME_STATES.SPOT_DRAW));
    this.el.btnMultiplayer?.addEventListener('click', () => openFromMenu(GAME_STATES.MULTIPLAYER));
    this.el.btnVoiceMic?.addEventListener('click', () => a.onToggleMic?.());
    this.el.btnVoiceDeafen?.addEventListener('click', () => a.onToggleDeafen?.());
    document.getElementById('btn-hud-zone').addEventListener('click', () => a.onOpenOverlay(GAME_STATES.MAP));
    this.el.btnHudSpot?.addEventListener('click', () => a.onOpenOverlay(GAME_STATES.SPOT_DRAW));
    this.el.btnSpotSpin?.addEventListener('click', () => a.onSpinSpot?.());
    this.el.btnSpotReshuffle?.addEventListener('click', () => a.onReshuffleSpots?.());
    this.el.btnSpotGo?.addEventListener('click', () => a.onCloseOverlay());
    this.el.btnSession.addEventListener('click', () => a.onOpenOverlay(GAME_STATES.MAP));
    this.el.btnBaitPill.addEventListener('click', () => {
      this.shopTab = 'bait';
      a.onOpenOverlay(GAME_STATES.SHOP);
    });
    this.el.btnRigMode?.addEventListener('click', () => a.onCycleRig?.());
    this.el.btnDurabilityPill?.addEventListener('click', () => a.onOpenOverlay(GAME_STATES.INVENTORY));
    this.el.hudEventBar?.addEventListener('click', () => a.onJumpToEventLake?.());
    this.el.hudTournamentBar?.addEventListener('click', () => {
      this.multiplayer.activeTab = 'tourn';
      a.onOpenOverlay(GAME_STATES.MULTIPLAYER);
    });
    this.el.btnCoopAssist?.addEventListener('click', () => a.onAssistCoopFriend?.());
    this.el.btnCoopDismiss?.addEventListener('click', () => a.onDismissCoopAlert?.());
    this.el.btnCoopHelp?.addEventListener('click', () => a.onRequestCoopHelp?.());
    this.el.btnOrbitReset?.addEventListener('click', () => a.onOrbitReset?.());
    this.el.btnSonar?.addEventListener('click', () => a.onToggleSonar?.());
    this.el.btnSonarClose?.addEventListener('click', () => a.onToggleSonar?.());
    this.el.btnUcam?.addEventListener('click', () => a.onToggleUnderwaterCam?.());
    this.el.btnUcamClose?.addEventListener('click', () => a.onToggleUnderwaterCam?.());
    this.el.btnPhoto?.addEventListener('click', () => a.onTogglePhotoMode?.());
    this.el.btnBoat?.addEventListener('click', () => a.onToggleBoat?.());
    this.el.btnAnchor?.addEventListener('click', () => a.onToggleAnchor?.());
    this.el.btnTrap?.addEventListener('click', () => a.onTrapAction?.());
    this.el.btnSquidLamp?.addEventListener('click', () => a.onToggleSquidLamp?.());
    this.el.btnRadio?.addEventListener('click', () => a.onCycleRadio?.());
    this.el.btnFarm?.addEventListener('click', () => a.onToggleFarm?.());
    document.querySelectorAll('[data-season-preset]').forEach((btn) => {
      btn.addEventListener('click', () => a.onApplySeasonPreset?.(btn.dataset.seasonPreset));
    });
    this.el.btnStandRod?.addEventListener('click', () => a.onStandRodAction?.());
    this.el.btnCampfireQuick?.addEventListener('click', () => a.onOpenCampfire?.());
    this.el.btnSwapAccept?.addEventListener('click', () => a.onRespondSwap?.(true));
    this.el.btnSwapDecline?.addEventListener('click', () => a.onRespondSwap?.(false));

    // Mobile Virtual D-Pad hold bindings
    const bindDpad = (btn, dx, dy) => {
      if (!btn) return;
      const start = (e) => {
        e?.preventDefault?.();
        btn.classList.add('active');
        a.onVirtualMove?.(dx, dy);
      };
      const stop = () => {
        btn.classList.remove('active');
        a.onVirtualMove?.(0, 0);
      };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('pointerleave', stop);
    };
    bindDpad(this.el.dpadUp, 0, -1);
    bindDpad(this.el.dpadDown, 0, 1);
    bindDpad(this.el.dpadLeft, -1, 0);
    bindDpad(this.el.dpadRight, 1, 0);

    // Catch card 4-way choice buttons
    this.el.btnCatchSell?.addEventListener('click', () => a.onCatchDecision?.('sell'));
    this.el.btnCatchKeep?.addEventListener('click', () => a.onCatchDecision?.('keep'));
    this.el.btnCatchAquarium?.addEventListener('click', () => a.onCatchDecision?.('aquarium'));
    this.el.btnCatchRelease?.addEventListener('click', () => a.onCatchDecision?.('release'));

    // Pause toggles + Atmosphere presets + Save Export/Import + Cloud Sync
    this.el.toggleHeadlamp?.addEventListener('change', (e) => a.onToggleHeadlamp?.(e.target.checked));
    this.el.toggleDpad?.addEventListener('change', (e) => a.onToggleDpad?.(e.target.checked));
    this.el.pauseEnvPresets?.querySelectorAll?.('[data-env-preset]')?.forEach?.((btn) => {
      btn.addEventListener('click', () => a.onApplyEnvPreset?.(btn.dataset.envPreset));
    });
    this.el.btnExportSave?.addEventListener('click', () => a.onExportSave?.());
    this.el.btnImportSave?.addEventListener('click', () => a.onImportSave?.(this.el.saveCodeInput?.value || ''));
    this.el.btnCloudPush?.addEventListener('click', () => a.onCloudPush?.(this.el.cloudCodeInput?.value || ''));
    this.el.btnCloudPull?.addEventListener('click', () => a.onCloudPull?.(this.el.cloudCodeInput?.value || ''));
    document.getElementById('btn-camera').addEventListener('click', () => a.onToggleCamera?.());
    this.el.btnHeadlamp?.addEventListener('click', () => a.onToggleHeadlampClick?.());
    document.getElementById('btn-mute').addEventListener('click', () => a.onToggleMute());
    document.getElementById('btn-pause').addEventListener('click', () => a.onTogglePause());
    document.getElementById('btn-pause-close').addEventListener('click', () => a.onTogglePause());
    document.getElementById('btn-resume').addEventListener('click', () => a.onTogglePause());
    document.getElementById('btn-back-menu').addEventListener('click', () => a.onBackToMenu());
    document.getElementById('btn-retrieve').addEventListener('click', () => a.onRetrieveRequest());
    this.el.btnRhythm?.addEventListener('click', () => a.onRhythmBeat?.());
    document.getElementById('btn-catch-continue').addEventListener('click', () => a.onDismissCatch());
    this.el.btnScoop?.addEventListener('click', () => a.onScoopNet?.());
    this.el.btnNest.addEventListener('click', () => a.onPlaceNest());
    this.el.btnEat.addEventListener('click', () => a.onEat());
    this.el.btnDrink.addEventListener('click', () => a.onDrink());

    // Live on-screen HUD chat box events
    this.el.btnHudChatOpenMp?.addEventListener('click', () => a.onOpenOverlay(GAME_STATES.MULTIPLAYER));
    this.el.btnHudChatToggle?.addEventListener('click', () => {
      const collapsed = this.el.hudChatBox?.classList.toggle('collapsed');
      if (this.el.btnHudChatToggle) this.el.btnHudChatToggle.textContent = collapsed ? '+' : '−';
      this.syncHudLayout();
    });
    this.el.hudChatForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = (this.el.hudChatInput?.value || '').trim();
      if (!text) {
        this.el.hudChatInput?.blur?.();
        return;
      }
      a.onSendChat?.(text);
      if (this.el.hudChatInput) {
        this.el.hudChatInput.value = '';
        this.el.hudChatInput.blur?.();
      }
    });
    this.el.hudChatEmojis?.querySelectorAll?.('[data-quick-chat]')?.forEach?.((btn) => {
      btn.addEventListener('click', () => a.onSendChat?.(btn.dataset.quickChat));
    });
    this.el.autoRenew.addEventListener('change', (e) => a.onToggleAutoRenew(e.target.checked));

    document.querySelectorAll('[data-close-overlay]').forEach((btn) => {
      btn.addEventListener('click', () => a.onCloseOverlay());
    });

    [
      this.el.modalShop,
      this.el.modalInventory,
      this.el.modalSpotDraw,
      this.el.modalMultiplayer,
      this.el.modalHub,
      this.el.modalJournal,
      this.el.modalMap,
    ].forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) a.onCloseOverlay();
      });
    });

    this.el.btnZoneDetailClose.addEventListener('click', () => this.closeZoneDetail());
    this.el.modalZoneDetail.addEventListener('click', (e) => {
      if (e.target === this.el.modalZoneDetail) this.closeZoneDetail();
    });

    this.el.volumeSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      this.el.volumeValue.textContent = `${val}%`;
      a.onVolumeChange(val / 100);
    });

    this.el.btnResetSave.addEventListener('click', () => {
      if (!this.resetConfirmArmed) {
        this.resetConfirmArmed = true;
        this.el.btnResetSave.textContent = 'Nhấn lần nữa để xác nhận xóa dữ liệu!';
        setTimeout(() => {
          this.resetConfirmArmed = false;
          this.el.btnResetSave.textContent = 'Đặt lại dữ liệu lưu';
        }, 4000);
      } else {
        this.resetConfirmArmed = false;
        this.el.btnResetSave.textContent = 'Đặt lại dữ liệu lưu';
        a.onResetSave();
      }
    });
  }

  syncState(state, paused, save, timeWeather, mp = null, voice = null) {
    this.lastState = state;
    const inMenu = state === GAME_STATES.MENU;
    const overlayActive =
      inMenu ||
      paused ||
      state === GAME_STATES.CATCH ||
      state === GAME_STATES.SHOP ||
      state === GAME_STATES.INVENTORY ||
      state === GAME_STATES.SPOT_DRAW ||
      state === GAME_STATES.MULTIPLAYER ||
      state === GAME_STATES.HUB ||
      state === GAME_STATES.JOURNAL ||
      state === GAME_STATES.MAP;

    this.el.screenMenu.classList.toggle('hidden', !inMenu);
    this.el.hudTop.classList.toggle('hidden', inMenu);
    this.el.hudCenterBanners?.classList.toggle('hidden', overlayActive);
    this.el.anglerPanel.classList.toggle('hidden', overlayActive);
    this.el.sonarPanel?.classList.toggle('hidden', overlayActive || !save?.settings?.sonarOpen);
    this.el.underwaterCamPanel?.classList.toggle('hidden', overlayActive || !save?.settings?.underwaterCam);
    this.el.hudBottom.classList.toggle('hidden', overlayActive);
    this.el.hudChatBox?.classList.toggle('hidden', overlayActive);
    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
    const showDpad = !overlayActive && Boolean(save?.settings?.touchDpad || isCoarse);
    this.el.mobileDpad?.classList.toggle('hidden', !showDpad);

    this.el.modalCatch.classList.toggle('hidden', state !== GAME_STATES.CATCH);
    this.el.modalShop.classList.toggle('hidden', state !== GAME_STATES.SHOP);
    this.el.modalInventory.classList.toggle('hidden', state !== GAME_STATES.INVENTORY);
    this.el.modalSpotDraw.classList.toggle('hidden', state !== GAME_STATES.SPOT_DRAW);
    this.el.modalMultiplayer.classList.toggle('hidden', state !== GAME_STATES.MULTIPLAYER);
    this.el.modalHub?.classList.toggle('hidden', state !== GAME_STATES.HUB);
    this.el.modalJournal.classList.toggle('hidden', state !== GAME_STATES.JOURNAL);
    this.el.modalMap.classList.toggle('hidden', state !== GAME_STATES.MAP);
    this.el.modalPause.classList.toggle('hidden', !paused || inMenu);

    if (overlayActive) {
      this.closeHudMenu();
    }
    if (state !== GAME_STATES.HUB) {
      this.hub.stopAquariumLoop();
    }
    if (state !== GAME_STATES.MAP) {
      this.closeZoneDetail();
    }
    if (state !== GAME_STATES.SPOT_DRAW) {
      this.spotLottery.cancelOrFinishSpin();
    }
    if (state === GAME_STATES.MULTIPLAYER) {
      this.el.btnMultiplayer?.classList.remove('has-unread');
      this.el.btnHudMenu?.classList.remove('has-unread');
    }

    if (inMenu) this._renderMenuSummary(save);
    if (state === GAME_STATES.SHOP) this.renderShop(save);
    else if (state === GAME_STATES.INVENTORY) this.renderInventory(save);
    else if (state === GAME_STATES.SPOT_DRAW) this.renderSpotLottery(save, mp);
    else if (state === GAME_STATES.MULTIPLAYER && mp) this.renderMultiplayer(mp, save, voice);
    else if (state === GAME_STATES.HUB) this.renderHub(save, timeWeather, mp?.world?.marketSeed || 1, mp?.bossFirstKills || {});
    else if (state === GAME_STATES.JOURNAL) this.renderJournal(save);
    else if (state === GAME_STATES.MAP) this.renderMap(save);
    if (paused && !inMenu) this.renderPauseStats(save);

    this.updateHUD(save, timeWeather);
    this.updateContextHint(state, false);
    if (!inMenu && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => this.syncHudLayout());
    }
  }

  _renderMenuSummary(save) {
    const discovered = Object.keys(save.journal).length;
    this.el.menuDex.textContent = `${discovered}/${FISH_DATA.length}`;
    if (save.stats.totalCatches > 0 || save.coins > 0 || save.level > 1) {
      this.el.menuProgress.classList.remove('hidden');
      this.el.menuLevel.textContent = save.level;
      this.el.menuCoins.textContent = formatNum(save.coins);
      this.el.btnPlay.textContent = 'Tiếp tục chuyến câu';
    } else {
      this.el.menuProgress.classList.add('hidden');
      this.el.btnPlay.textContent = 'Bắt đầu câu cá';
    }
  }

  updateHUD(save, timeWeather) {
    const zone = ZONES_BY_ID[save.currentZone] || ZONES[0];
    const weather = timeWeather.getWeatherMeta();
    const period = timeWeather.getPeriodMeta();
    const xpNeeded = XP_CURVE.xpForLevel(save.level);
    const pct = Math.min(100, Math.round((save.xp / xpNeeded) * 100));

    this.el.hudZoneName.textContent = zone.name;
    if (this.el.hudSpotText) {
      const spot = getSpotModifiers(save, zone.id);
      this.el.hudSpotText.textContent = `Ô #${spot.activeSpot}/${spot.spotCount} · ${spot.tier.icon} ${spot.fishCount}`;
    }
    this.el.hudWeatherIcon.textContent = weather.id === 'clear' ? period.icon : weather.icon;
    this.el.hudClock.textContent = timeWeather.getFormattedClock();
    const sMeta = SEASON_BY_ID[timeWeather.season] || null;
    const cMeta = timeWeather.cosmicEvent && timeWeather.cosmicEvent !== 'none' ? COSMIC_EVENTS[timeWeather.cosmicEvent] : null;
    const seasonTag = cMeta ? `${cMeta.icon} ${cMeta.name}` : sMeta ? `${sMeta.icon} ${sMeta.name}` : '';
    this.el.hudWeatherLabel.textContent = `${seasonTag ? `${seasonTag} · ` : ''}${weather.label}${weather.shortTag ? ` (${weather.shortTag})` : ''}`;
    if (this.el.hudTimePill) {
      this.el.hudTimePill.title = `${period.label} · ${weather.label}${weather.biteTag ? ` (${weather.biteTag})` : ''}`;
    }
    this.el.hudLevel.textContent = save.level;
    this.el.hudXpFill.style.width = `${pct}%`;
    this.el.hudCoins.textContent = formatNum(save.coins);
    const camMode = save.settings.cameraMode === 'first' ? 'first' : save.settings.cameraMode === 'angled' ? 'angled' : 'third';
    this.cameraMode = camMode;
    if (this.el.cameraLabel) {
      this.el.cameraLabel.textContent =
        camMode === 'first' ? 'Góc 1' : camMode === 'angled' ? 'Góc 90°' : 'Góc 3';
      this.el.btnCamera?.classList.toggle('active', camMode === 'first' || camMode === 'angled');
    }
    this.updateOrbitIndicator();
    if (this.el.btnHeadlamp) {
      this.el.btnHeadlamp.classList.toggle('active', save.settings.headlamp !== false);
    }
    if (this.el.btnSonar) {
      this.el.btnSonar.classList.toggle('active', Boolean(save.settings.sonarOpen));
    }
    this.el.muteIcon.textContent = save.settings.muted ? '🔇' : '🔊';

    const volPct = Math.round((save.settings.volume ?? 0.72) * 100);
    if (document.activeElement !== this.el.volumeSlider) {
      this.el.volumeSlider.value = volPct;
      this.el.volumeValue.textContent = `${volPct}%`;
    }
    if (this.el.toggleHeadlamp) this.el.toggleHeadlamp.checked = save.settings.headlamp !== false;
    if (this.el.toggleDpad) this.el.toggleDpad.checked = Boolean(save.settings.touchDpad);
    this.updateV3HUD(save);
    this.syncHudLayout();
  }

  setYouTubePlaying(flag) {
    this.ytPlaying = Boolean(flag);
  }

  updateV3HUD(save, boatState = null) {
    if (!save) return;
    if (this.el.btnUcam) {
      this.el.btnUcam.classList.toggle('active', Boolean(save.settings?.underwaterCam));
    }
    if (this.el.btnSquidLamp) {
      this.el.btnSquidLamp.classList.toggle('active', Boolean(save.settings?.squidLamp));
    }
    if (this.el.btnRadio) {
      if (this.ytPlaying) {
        this.el.btnRadio.classList.add('active');
        this.el.btnRadio.textContent = '▶️ YouTube (9)';
      } else {
        const st = RADIO_STATIONS.find((r) => r.id === (save.settings?.radioStation || 'off')) || RADIO_STATIONS[0];
        this.el.btnRadio.classList.toggle('active', st.id !== 'off');
        this.el.btnRadio.textContent = st.id === 'off' ? '📻 Radio (9)' : `${st.icon} ${st.name.split(' ')[0]} (9)`;
      }
    }
    if (this.el.btnTrap) {
      const slots = (save.traps?.slots || []).filter((s) => s.zoneId === save.currentZone);
      const readyCnt = slots.filter((s) => Boolean(s.readyCatch)).length;
      this.el.btnTrap.classList.toggle('ready', readyCnt > 0);
      this.el.btnTrap.classList.toggle('active', slots.length > 0 && readyCnt === 0);
      this.el.btnTrap.textContent = readyCnt > 0 ? `🦀 Kéo Lồng! (${readyCnt})` : `🦀 Lồng ${slots.length}/3 (7)`;
    }
    if (this.el.btnBoat && boatState !== null) {
      this.el.btnBoat.classList.toggle('active', Boolean(boatState.active));
      this.el.btnBoat.textContent = boatState.active ? '🪵 Cập bờ (6)' : '🚣 Thuyền (6)';
      if (this.el.btnAnchor) {
        const wasHidden = this.el.btnAnchor.classList.contains('hidden');
        this.el.btnAnchor.classList.toggle('hidden', !boatState.active);
        this.el.btnAnchor.classList.toggle('active', !boatState.anchored);
        this.el.btnAnchor.textContent = boatState.anchored ? '⚓ Đang neo' : '🚤 Tự lái';
        if (wasHidden !== this.el.btnAnchor.classList.contains('hidden')) {
          this.syncHudLayout();
        }
      }
    }
    if (this.el.btnFarm && save.farm) {
      const fSum = getFarmReadySummary(save.farm);
      this.el.btnFarm.classList.toggle('has-ready', fSum.totalReady > 0);
      this.el.btnFarm.textContent = fSum.totalReady > 0 ? `🌾 Trại (${fSum.totalReady})` : '🌾 Nông Trại (0)';
    }
  }

  setFarmModeHidden(hidden) {
    const ids = ['hud-top', 'hud-bottom', 'hud-left-rail', 'hud-chat-box', 'hud-center-banners', 'mobile-dpad'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (hidden) {
        el.dataset.preFarmHidden = el.classList.contains('hidden') ? '1' : '0';
        el.classList.add('hidden');
      } else if (el.dataset.preFarmHidden !== '1') {
        el.classList.remove('hidden');
        delete el.dataset.preFarmHidden;
      } else {
        delete el.dataset.preFarmHidden;
      }
    }
    if (!hidden) this.syncHudLayout();
  }

  /**
   * Angler needs, ticket timer, bait pill & quick action buttons.
   */
  updateStatusHUD({ save, zone, gear, mods, blockReason, weatherId = 'cloudy', daylight = 1 }) {
    const d = save.angler;
    const wEnergy = getWeatherEnergyMeta(weatherId, daylight);
    const setBar = (fill, val, v) => {
      fill.style.width = `${Math.round(v)}%`;
      val.textContent = Math.round(v);
      fill.classList.toggle('low', v < 30 && v >= 12);
      fill.classList.toggle('crit', v < 12);
    };
    setBar(this.el.barHungerFill, this.el.barHungerVal, d.hunger);
    setBar(this.el.barThirstFill, this.el.barThirstVal, d.thirst);
    setBar(this.el.barEnergyFill, this.el.barEnergyVal, d.energy);
    this.el.barEnergyFill?.classList.toggle('hot-sun', Boolean(wEnergy.isHotSun));

    const mood = this.el.anglerMood;
    mood.classList.toggle('tired', mods.level === 'tired');
    mood.classList.toggle('exhausted', mods.level === 'exhausted');
    mood.classList.toggle('hot-sun', Boolean(wEnergy.isHotSun && mods.level === 'ok'));
    mood.textContent =
      mods.level === 'exhausted'
        ? 'Kiệt sức!'
        : mods.level === 'tired'
        ? `Mệt · sức ${Math.round(mods.perf * 100)}%`
        : wEnergy.isHotSun
        ? '☀️ Nắng gắt · hao lực'
        : 'Khỏe khoắn';

    // Time ticket
    const fee = getFee(zone);
    const btn = this.el.btnSession;
    btn.classList.remove('warn', 'danger');
    if (!fee) {
      this.el.sessionText.textContent = `🎣 ${zone.name} · Miễn phí`;
    } else {
      const rem = getRemainingHours(save, zone);
      if (rem <= 0) {
        if (save.settings.autoRenew && save.coins >= fee) {
          this.el.sessionText.textContent = `⏱ Tự gia hạn +1g (${fee} xu) khi quăng`;
          btn.classList.add('warn');
        } else {
          this.el.sessionText.textContent = `⏱ Hết giờ! Mua vé (${fee} xu/g)`;
          btn.classList.add('danger');
        }
      } else {
        this.el.sessionText.textContent = `⏱ ${formatHours(rem)} (${formatRealTimeRemaining(rem)}) · ${fee} xu/g`;
        if (rem <= 0.25) btn.classList.add('warn');
      }
    }

    // Bait & nest counters
    const bait = gear.bait;
    let baitStock = '∞';
    if (bait.kind === 'consumable') baitStock = `×${save.baitStock[bait.id] || 0}`;
    this.el.baitText.textContent = `${bait.icon} ${bait.name} ${baitStock}`;
    if (this.el.rigModeText) {
      const rig = RIG_BY_ID[save.rigMode] || RIG_BY_ID.mid;
      this.el.rigModeText.textContent = `${rig.short} (X)`;
    }
    if (this.el.btnDurabilityPill && this.el.durabilityText) {
      const dur = getDurabilityPenalty(save);
      const minD = Math.round(Math.min(dur.rod, dur.line));
      this.el.btnDurabilityPill.classList.toggle('hidden', minD >= 55);
      this.el.btnDurabilityPill.classList.toggle('crit', dur.critical);
      this.el.durabilityText.textContent = dur.critical ? `⚠️ Bền ${minD}% — Sửa ngay!` : `🔧 Độ bền ${minD}%`;
    }

    const nestCount = Object.values(save.nestStock).reduce((a, b) => a + b, 0);
    if (this.el.btnScoop && !this.el.btnScoop.classList.contains('ready')) {
      const hasNet = (gear.net?.netSize || 0) > 0;
      this.el.btnScoop.textContent = hasNet ? `🥅 Vợt (F) · ${gear.net.capacityKg}kg` : '🥅 Vợt (F)';
      this.el.btnScoop.classList.toggle('disabled', !hasNet && this.lastState !== GAME_STATES.REELING);
    }
    this.el.btnNest.textContent = `🌾 Thả ổ (G) ×${nestCount}`;
    this.el.btnNest.classList.toggle('disabled', nestCount <= 0);
    const foodCount = (kind) =>
      Object.entries(save.foodStock).reduce((acc, [id, qty]) => acc + (ITEMS_BY_ID[id]?.kind === kind ? qty : 0), 0);
    this.el.btnEat.textContent = `🍞 Ăn (E) ×${foodCount('food')}`;
    this.el.btnDrink.textContent = `🥤 Uống (Q) ×${foodCount('drink')}`;
    this.el.btnEat.classList.toggle('disabled', foodCount('food') <= 0);
    this.el.btnDrink.classList.toggle('disabled', foodCount('drink') <= 0);

    if (this.blockReason !== blockReason) {
      this.blockReason = blockReason;
      if (this.lastState === GAME_STATES.IDLE) this.updateContextHint(GAME_STATES.IDLE, false);
    }
  }

  updateOrbitIndicator() {
    const btn = this.el.btnOrbitReset;
    if (!btn) return;
    const show = this.cameraMode === 'angled' && Boolean(this.webgl3d?.isOrbited?.());
    btn.classList.toggle('hidden', !show);
    if (show && typeof this.webgl3d.getOrbitState === 'function') {
      const st = this.webgl3d.getOrbitState();
      const sign = st.yawDeg > 0 ? '+' : '';
      const zoomTag = Math.abs(st.zoom - 1) > 0.04 ? ` · ${Math.round((1 / st.zoom) * 100)}%` : '';
      btn.textContent = `🧭 ${sign}${st.yawDeg}°${zoomTag} · ↺ Đặt lại góc`;
    }
  }

  updateContextHint(state, isSurging = false, tension = 0, scoopInfo = null, rhythmActive = false) {
    const hint = this.el.contextHint;
    const retrieveBtn = this.el.btnRetrieve;
    const rhythmBtn = this.el.btnRhythm;
    const scoopBtn = this.el.btnScoop;

    retrieveBtn.classList.toggle('hidden', state !== GAME_STATES.WAITING);
    rhythmBtn?.classList.toggle('hidden', !(state === GAME_STATES.REELING && rhythmActive));
    this.updateOrbitIndicator();
    hint.classList.remove('urgent');

    const scoopReady = state === GAME_STATES.REELING && Boolean(scoopInfo?.inRange);
    if (scoopBtn) {
      scoopBtn.classList.toggle('ready', scoopReady);
      if (scoopReady) {
        scoopBtn.classList.remove('disabled');
        scoopBtn.textContent = scoopInfo.hasNet ? '🥅 XÚC VỢT! (F)' : '✋ NHẤC CÁ! (F)';
      }
    }

    if (state === GAME_STATES.IDLE) {
      if (this.blockReason) {
        hint.textContent = this.blockReason;
        hint.classList.add('urgent');
      } else if (this.cameraMode === 'angled') {
        hint.textContent =
          'Kéo chuột phải / chuột giữa (hoặc Alt+kéo): xoay góc 90° · Lăn chuột: thu phóng · Chuột trái: quăng cần · Phím 2: đặt lại góc';
      } else {
        hint.textContent = 'Mũi tên: di chuyển · Chuột: chỉnh cần & giữ quăng · F: vung vợt · C (1/2/3): góc nhìn';
      }
    } else if (state === GAME_STATES.CHARGING) {
      hint.textContent = 'Thả tay để quăng phao vào điểm ngắm!';
    } else if (state === GAME_STATES.FLYING) {
      hint.textContent = 'Phao đang bay...';
    } else if (state === GAME_STATES.WAITING) {
      hint.textContent =
        this.cameraMode === 'angled'
          ? 'Đợi phao chìm hẳn & bật dấu ! mới bấm giật · Kéo chuột phải: xoay góc 90° · Nhấp chuột phải / R: thu cần'
          : 'Cẩn thận cá rỉa mồi giả! Đợi phao chìm hẳn & bật dấu ! mới bấm giật · R / Chuột phải: thu cần';
    } else if (state === GAME_STATES.BITE) {
      hint.textContent = '❗ CÁ CẮN THẬT! Nhấp / Chạm hoặc nhấn Space NGAY!';
      hint.classList.add('urgent');
    } else if (state === GAME_STATES.REELING) {
      if (isSurging || tension > 0.8) {
        hint.textContent = scoopReady
          ? '⚠️ Cá đang vùng mạnh — NHẢ TAY chờ lắng rồi nhấn F xúc vợt!'
          : '⚠️ Cá đang vùng mạnh / dây quá căng — NHẢ TAY ngay để tránh đứt dây!';
        hint.classList.add('urgent');
      } else if (rhythmActive) {
        hint.textContent = '⚡ NHỊP KÉO! Bấm Space hoặc Chuột phải đúng vùng sáng để kéo bứt tốc!';
      } else if (scoopReady) {
        hint.textContent = scoopInfo.hasNet
          ? '🥅 Cá đã sát bờ! Nhấn F (hoặc bấm nút XÚC VỢT) để vung vợt xúc gọn cá!'
          : '✋ Cá đã sát bờ! Nhấn F để nhấc cá lên (hoặc mua vợt ở Cửa hàng B › Vợt)!';
      } else if (scoopInfo?.needWalkDir) {
        hint.textContent =
          scoopInfo.needWalkDir < 0
            ? '🥅 Cá sát bờ bên trái — nhấn ← đi sang trái rồi bấm F xúc vợt!'
            : '🥅 Cá sát bờ bên phải — nhấn → đi sang phải rồi bấm F xúc vợt!';
      } else {
        hint.textContent = 'Giữ để thu dây · Bấm Space/Chuột phải đúng Nhịp kéo để bứt tốc · Nhả khi dây đỏ';
      }
    } else if (state === GAME_STATES.RETRIEVING) {
      hint.textContent = 'Đang thu dây về bờ...';
    }
  }

  showCatchModal(payload) {
    const { outcome, catchResult, journalMeta, levelMeta, extra, save, timeHours = 8, marketSeed = 1 } = payload;
    const fish = catchResult.fish;
    const rarity = RARITY_META[fish.rarity];

    this.el.catchBadges.innerHTML = '';
    this.el.catchMetrics.innerHTML = '';
    this.el.catchRewards.innerHTML = '';

    const showChoices = outcome === 'caught' && !fish.isJunk && !catchResult.isTreasure;
    this.el.catchChoiceRow?.classList.toggle('hidden', !showChoices);
    this.el.btnCatchContinue?.classList.toggle('hidden', showChoices);

    if (outcome === 'caught' && catchResult.isTreasure) {
      const tBadge = document.createElement('span');
      tBadge.className = 'badge-pill badge-record';
      tBadge.textContent = '🧰 KHO BÁU ĐÁY HỒ';
      this.el.catchBadges.appendChild(tBadge);

      if (catchResult.variant && MUTANT_VARIANTS[catchResult.variant]) {
        const mv = MUTANT_VARIANTS[catchResult.variant];
        const mb = document.createElement('span');
        mb.className = 'badge-pill badge-record';
        mb.textContent = `${mv.badge} ×${mv.valueMult}`;
        mb.style.borderColor = mv.color;
        this.el.catchBadges.appendChild(mb);
      }

      renderFishPortrait(this.el.catchCanvas, fish, { undiscovered: false, variant: catchResult.variant || null });
      const mvTitle = catchResult.variant && MUTANT_VARIANTS[catchResult.variant] ? `${MUTANT_VARIANTS[catchResult.variant].icon} ` : '';
      this.el.catchTitle.textContent = `${mvTitle}${fish.name}`;
      this.el.catchTitle.style.color = '#fde047';
      this.el.catchSubtitle.textContent = fish.englishName;
      this.el.catchMetrics.innerHTML = `
        <div class="metric-box"><span>Cân nặng</span><strong>${catchResult.weightKg} kg</strong></div>
        <div class="metric-box"><span>Mảnh Cổ Vật</span><strong>${save?.relicShards || 0}/5 🧩</strong></div>
      `;
      this.el.catchDesc.textContent = fish.description;
      const rewList = extra?.treasureRewards || [`🪙 +${catchResult.valueCoins} xu`];
      this.el.catchRewards.innerHTML = rewList.map((r) => `<span class="reward-chip coins">${r}</span>`).join('');
      return;
    }

    if (outcome === 'caught') {
      if (catchResult.isBoss) {
        const bBadge = document.createElement('span');
        bBadge.className = 'badge-pill badge-record';
        bBadge.textContent = '👑 THỦY QUÁI HUYỀN THOẠI';
        this.el.catchBadges.appendChild(bBadge);
      }
      const quote = save ? getMarketPrice(catchResult, save, timeHours, marketSeed) : { price: catchResult.valueCoins, pct: 0 };
      if (this.el.btnCatchSell) {
        const trendStr = quote.pct !== 0 ? ` (${quote.pct > 0 ? '+' : ''}${quote.pct}%)` : '';
        this.el.btnCatchSell.textContent = `🪙 Bán ngay (+${formatNum(quote.price)} xu${trendStr})`;
      }
      if (this.el.btnCatchRelease) {
        const bonusXp = Math.max(5, Math.round(catchResult.valueXp * 0.35));
        this.el.btnCatchRelease.textContent = `🌊 Thả về hồ (+${bonusXp} XP)`;
      }
      const rBadge = document.createElement('span');
      rBadge.className = 'badge-pill';
      rBadge.textContent = rarity.label.toUpperCase();
      rBadge.style.background = rarity.bg;
      rBadge.style.color = rarity.color;
      rBadge.style.border = `1px solid ${rarity.color}`;
      this.el.catchBadges.appendChild(rBadge);

      if (journalMeta?.isNewSpecies) {
        const b = document.createElement('span');
        b.className = 'badge-pill badge-new';
        b.textContent = '✨ LOÀI MỚI';
        this.el.catchBadges.appendChild(b);
      } else if (journalMeta?.isNewRecord) {
        const b = document.createElement('span');
        b.className = 'badge-pill badge-record';
        b.textContent = '🏆 PHÁ KỶ LỤC CÁ NHÂN';
        this.el.catchBadges.appendChild(b);
      }

      if (catchResult.isTrophy) {
        const b = document.createElement('span');
        b.className = 'badge-pill badge-record';
        b.textContent = '★ CỠ KHỦNG';
        this.el.catchBadges.appendChild(b);
      }

      if (catchResult.streakProtected) {
        const b = document.createElement('span');
        b.className = 'badge-pill';
        b.textContent = '🍀 BẢO HỘ CHUỖI';
        b.style.background = 'rgba(66, 224, 190, 0.16)';
        b.style.color = '#6ee7d2';
        b.style.border = '1px solid rgba(66, 224, 190, 0.55)';
        this.el.catchBadges.appendChild(b);
      }

      if (catchResult.variant && MUTANT_VARIANTS[catchResult.variant]) {
        const mv = MUTANT_VARIANTS[catchResult.variant];
        const mb = document.createElement('span');
        mb.className = 'badge-pill badge-record';
        mb.textContent = `${mv.badge} ×${mv.valueMult}`;
        mb.style.borderColor = mv.color;
        this.el.catchBadges.appendChild(mb);
      }

      renderFishPortrait(this.el.catchCanvas, fish, { undiscovered: false, variant: catchResult.variant || null });
      const mvTitle = catchResult.variant && MUTANT_VARIANTS[catchResult.variant] ? `${MUTANT_VARIANTS[catchResult.variant].icon} ` : '';
      this.el.catchTitle.textContent = `${mvTitle}${fish.name}`;
      this.el.catchTitle.style.color = rarity.color;
      this.el.catchSubtitle.textContent = `${fish.englishName} · ${fish.rarity}`;

      this.el.catchMetrics.innerHTML = `
        <div class="metric-box"><span>Chiều dài</span><strong>${catchResult.sizeCm} cm</strong></div>
        <div class="metric-box"><span>Cân nặng</span><strong>${catchResult.weightKg} kg</strong></div>
      `;
      this.el.catchDesc.textContent = fish.description;

      this.el.catchRewards.innerHTML = `
        <span class="reward-chip coins">🪙 Giá bán: +${formatNum(catchResult.valueCoins)} xu</span>
        <span class="reward-chip xp">✨ +${formatNum(catchResult.valueXp)} XP</span>
        ${levelMeta?.leveledUp ? `<span class="reward-chip lvl">🎉 LÊN CẤP ${levelMeta.newLevel}!</span>` : ''}
      `;
    } else if (outcome === 'lost_landing') {
      const failBadge = document.createElement('span');
      failBadge.className = 'badge-pill badge-fail';
      failBadge.textContent = '🥅 TUỘT KHỎI VỢT';
      this.el.catchBadges.appendChild(failBadge);

      renderFishPortrait(this.el.catchCanvas, fish, { undiscovered: true });
      this.el.catchTitle.textContent = 'Cá nặng quá, tuột mất!';
      this.el.catchTitle.style.color = '#ffb35c';
      this.el.catchSubtitle.textContent = `Bóng cá ước lượng: hạng ${rarity.label}`;
      this.el.catchMetrics.innerHTML = `
        <div class="metric-box"><span>Cá nặng khoảng</span><strong>~${catchResult.weightKg} kg</strong></div>
        <div class="metric-box"><span>${extra?.netName || 'Vợt'} nâng tối đa</span><strong>${extra?.capacityKg ?? '?'} kg</strong></div>
      `;
      this.el.catchDesc.textContent =
        'Con cá quá nặng so với dụng cụ nâng cá nên đã vùng khỏi lưỡi câu ngay sát bờ. Hãy mua vợt lớn hơn trong Cửa hàng (B › Vợt) để bắt những con cá khổng lồ!';
    } else {
      const isSlackEscape = outcome === 'escaped' && extra?.reason === 'slack';
      const failBadge = document.createElement('span');
      failBadge.className = 'badge-pill badge-fail';
      failBadge.textContent =
        outcome === 'snapped' ? '💥 ĐỨT DÂY CÂU' : isSlackEscape ? '🪝 SẨY LƯỠI (DÂY CHÙNG)' : '💨 CÁ ĐÃ THOÁT';
      this.el.catchBadges.appendChild(failBadge);

      renderFishPortrait(this.el.catchCanvas, fish, { undiscovered: true });
      this.el.catchTitle.textContent =
        outcome === 'snapped'
          ? 'Dây câu bị đứt!'
          : isSlackEscape
          ? 'Cá lắc đầu tuột lưỡi!'
          : 'Cá đã vượt tầm dây!';
      this.el.catchTitle.style.color = '#ff7d88';
      this.el.catchSubtitle.textContent = `Bóng cá ước lượng: hạng ${rarity.label}`;

      this.el.catchMetrics.innerHTML = `
        <div class="metric-box"><span>Ước lượng cỡ</span><strong>~${Math.round(catchResult.sizeCm)} cm</strong></div>
        <div class="metric-box"><span>Bảo hộ chuỗi</span><strong>Đã kích hoạt +may mắn</strong></div>
      `;
      this.el.catchDesc.textContent =
        outcome === 'snapped'
          ? 'Lực căng vượt quá ngưỡng chịu tải của dây! Hãy nhả chuột/ngón tay ngay khi dây chuyển đỏ, cá vùng mạnh hoặc nhảy khỏi mặt nước.'
          : isSlackEscape
          ? 'Bạn đã nhả dây quá lâu khiến dây chùng hoàn toàn — ngoài đời thực, cá sẽ lắc đầu nhả lưỡi câu ngay khi mất lực căng! Hãy thu dây giữ căng nhẹ khi cá hết vùng vẫy.'
          : 'Con cá bơi ra quá giới hạn ống dây. Giữ nhịp kéo đều và kết hợp Nhịp kéo (Space) để ép cá quay đầu!';
    }
  }

  renderInventory(save) {
    this.inventory.render(save);
  }

  renderHub(save, timeWeather, marketSeed = 1, bossFirstKills = {}) {
    this.hub.render(save, timeWeather, marketSeed, bossFirstKills);
  }

  updateEventBanner(worldEvent, overlayActive = false, hasTournament = false) {
    if (!this.el.hudEventBar || !this.el.hudEventText) return;
    if (!worldEvent || overlayActive || Date.now() >= worldEvent.endsAt) {
      this.el.hudEventBar.classList.add('hidden');
      return;
    }
    const rem = Math.max(0, Math.ceil((worldEvent.endsAt - Date.now()) / 1000));
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    this.el.hudEventText.textContent = `${worldEvent.icon} ${worldEvent.title} · 📍 ${worldEvent.zoneName} · ⏱ ${mm}:${ss}`;
    this.el.hudEventBar.classList.remove('hidden');
  }

  showCoopAlert(alert) {
    if (!this.el.hudCoopBar || !this.el.hudCoopText) return;
    if (!alert) {
      this.el.hudCoopBar.classList.add('hidden');
      return;
    }
    this.el.hudCoopText.textContent = `🆘 ${alert.fromName} (Ô #${alert.spot}) đang gồng ${alert.fishName} (~${alert.weightKg}kg)!`;
    this.el.hudCoopBar.classList.remove('hidden');
  }

  updateStandRodButton(standRod, hasRodStand) {
    const btn = this.el.btnStandRod;
    if (!btn) return;
    if (!hasRodStand) {
      btn.classList.remove('is-active', 'is-bite');
      btn.classList.add('disabled');
      btn.textContent = '🔔 Cần 2 (B)';
      return;
    }
    btn.classList.remove('disabled');
    const active = Boolean(standRod?.active);
    const biting = active && standRod.state === 'BITE';
    btn.classList.toggle('is-active', active && !biting);
    btn.classList.toggle('is-bite', biting);
    btn.textContent = biting ? '🔔 GIẬT CẦN 2! (N)' : active ? '🔔 Thu Cần 2 (N)' : '🔔 Cắm Cần 2 (N)';
  }

  updateCoopHelpButton(visible) {
    this.el.btnCoopHelp?.classList.toggle('hidden', !visible);
  }

  updateTournamentBanner(tournament, overlayActive = false) {
    if (!this.el.hudTournamentBar || !this.el.hudTournText) return;
    if (!tournament || overlayActive) {
      this.el.hudTournamentBar.classList.add('hidden');
      return;
    }
    const rem = Math.max(0, Math.ceil((tournament.endsAt - Date.now()) / 1000));
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    const leader = tournament.standings?.[0];
    this.el.hudTournText.textContent = leader
      ? `🏆 Giải ${tournament.modeLabel} · ⏱ ${mm}:${ss} · #1 ${leader.name} (${leader.score} ${tournament.unit})`
      : `🏆 Giải ${tournament.modeLabel} · ⏱ ${mm}:${ss}`;
    this.el.hudTournamentBar.classList.remove('hidden');
  }

  showSwapOffer(offer) {
    if (!this.el.hudSwapBar || !this.el.hudSwapText) return;
    if (!offer) {
      this.el.hudSwapBar.classList.add('hidden');
      return;
    }
    this.el.hudSwapText.textContent = `🔄 ${offer.fromName} (Ô #${offer.fromSpot}) mời đổi ô câu với bạn!`;
    this.el.hudSwapBar.classList.remove('hidden');
  }

  renderSpotLottery(save, mp = null) {
    this.spotLottery.render(save, mp);
  }

  renderMultiplayer(mp, save, voice = null) {
    this.multiplayer.render(mp, save, voice);
    this.renderHudChat(mp);
  }

  updateVoiceHUD({ micOn, deafened, speaking }) {
    if (this.el.btnVoiceMic) {
      this.el.btnVoiceMic.classList.toggle('is-on', Boolean(micOn));
      this.el.btnVoiceMic.classList.toggle('is-speaking', Boolean(micOn && speaking));
    }
    if (this.el.voiceMicIcon) {
      this.el.voiceMicIcon.textContent = micOn ? (speaking ? '🟢' : '🎙️') : '🎙️';
    }
    if (this.el.voiceMicLabel) {
      this.el.voiceMicLabel.textContent = micOn ? (speaking ? 'Đang nói' : 'Mic bật') : 'Mic tắt';
    }
    if (this.el.btnVoiceDeafen) {
      this.el.btnVoiceDeafen.classList.toggle('is-deafened', Boolean(deafened));
    }
    if (this.el.voiceDeafenIcon) {
      this.el.voiceDeafenIcon.textContent = deafened ? '🔇' : '🔊';
    }
    if (this.el.voiceDeafenLabel) {
      this.el.voiceDeafenLabel.textContent = deafened ? 'Tắt loa' : 'Loa';
    }
  }

  /** Renders the compact live on-screen chat box while fishing. */
  renderHudChat(mp) {
    const feed = this.el.hudChatFeed;
    if (!feed || !mp) return;
    const online = mp.isOnline();
    if (this.el.hudChatTitle) {
      this.el.hudChatTitle.textContent = online
        ? `💬 Phòng ${mp.roomCode} (${mp.summary?.onlineCount || 1} người)`
        : '💬 Chat (Offline)';
    }

    feed.innerHTML = '';
    const recent = (mp.chatLog || []).slice(-14);
    if (recent.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'hud-chat-line is-system';
      hint.textContent = online
        ? 'Nhấn Enter hoặc chọn biểu tượng bên dưới để trò chuyện cùng mọi người!'
        : 'Chạy "node server.mjs" và mở http://localhost:3000 để trò chuyện cùng cần thủ khác.';
      feed.appendChild(hint);
    } else {
      for (const m of recent) {
        const line = document.createElement('div');
        line.className = `hud-chat-line ${m.system ? 'is-system' : ''} ${m.highlight ? 'is-highlight' : ''}`;
        if (m.system) {
          line.textContent = m.text;
        } else {
          const author = document.createElement('strong');
          author.style.color = m.color || '#38bdf8';
          author.textContent = `${m.name}: `;
          const body = document.createElement('span');
          body.textContent = m.text;
          line.appendChild(author);
          line.appendChild(body);
        }
        feed.appendChild(line);
      }
      feed.scrollTop = feed.scrollHeight;
    }
  }

  focusHudChat() {
    if (!this.el.hudChatBox || this.el.hudChatBox.classList.contains('hidden')) return false;
    this.el.hudChatBox.classList.remove('collapsed');
    if (this.el.btnHudChatToggle) this.el.btnHudChatToggle.textContent = '−';
    this.el.hudChatInput?.focus?.();
    return true;
  }

  updateMultiplayerBadge({ connected, connecting, onlineCount }) {
    if (this.el.mpStatusDot) {
      this.el.mpStatusDot.textContent = connected ? '🟢' : connecting ? '🟡' : '⚪';
    }
    if (this.el.mpHudLabel) {
      this.el.mpHudLabel.textContent = connected ? `Online (${onlineCount || 1})` : 'Phòng';
    }
    if (this.el.hudSyncDot) {
      this.el.hudSyncDot.classList.toggle('hidden', !connected);
    }
  }

  isHudMenuOpen() {
    return Boolean(this.el.hudMenuDropdown && !this.el.hudMenuDropdown.classList.contains('hidden'));
  }

  _resetHudWheelCenter() {
    if (this.el.hudMenuCenterTitle) this.el.hudMenuCenterTitle.textContent = 'Danh mục';
    if (this.el.hudMenuCenterSub) this.el.hudMenuCenterSub.textContent = 'Chọn mục · ✕';
  }

  openHudMenu() {
    if (!this.el.hudMenuDropdown) return;
    this._resetHudWheelCenter();
    this.el.hudMenuDropdown.classList.remove('hidden');
    this.el.btnHudMenu?.classList.add('is-open');
    this.el.btnHudMenu?.setAttribute?.('aria-expanded', 'true');
  }

  closeHudMenu() {
    if (!this.el.hudMenuDropdown) return;
    this.el.hudMenuDropdown.classList.add('hidden');
    this.el.btnHudMenu?.classList.remove('is-open');
    this.el.btnHudMenu?.setAttribute?.('aria-expanded', 'false');
  }

  toggleHudMenu() {
    if (this.isHudMenuOpen()) this.closeHudMenu();
    else this.openHudMenu();
  }

  markMultiplayerUnread() {
    this.el.btnMultiplayer?.classList.add('has-unread');
    this.el.btnHudMenu?.classList.add('has-unread');
  }

  // =========================================================================
  // SHOP
  // =========================================================================
  renderShop(save) {
    this.el.shopCoins.textContent = formatNum(save.coins);

    this.el.shopTabs.innerHTML = '';
    for (const tab of SHOP_TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill ${this.shopTab === tab.id ? 'active' : ''}`;
      btn.textContent = `${tab.icon} ${tab.label}`;
      btn.addEventListener('click', () => {
        this.shopTab = tab.id;
        this.actions.onShopTab?.();
        this.renderShop(save);
      });
      this.el.shopTabs.appendChild(btn);
    }

    const tab = SHOP_TABS.find((t) => t.id === this.shopTab) || SHOP_TABS[0];
    this.el.shopGrid.innerHTML = '';
    for (const item of tab.items) {
      this.el.shopGrid.appendChild(this._buildItemCard(tab, item, save));
    }
  }

  _dietChips(aff) {
    const top = Object.entries(aff)
      .filter(([, v]) => v >= 1.25)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, v]) => `${DIET_META[k].icon} ${DIET_META[k].label} ×${v.toFixed(1)}`);
    return top.length ? top.join(' · ') : 'Hấp dẫn đều mọi loài';
  }

  _itemStats(tabId, i) {
    switch (tabId) {
      case 'rod':
        return `Tầm quăng <strong>${Math.round(i.castRange * 100)}%</strong> · Kiểm soát <strong>×${i.control.toFixed(2)}</strong> · Đóng cần <strong>+${i.hookBonus.toFixed(2)}s</strong>`;
      case 'reel':
        return `Lực kéo <strong>×${i.reelPower.toFixed(2)}</strong> · Hạ căng <strong>×${i.coolRate.toFixed(2)}</strong> · Thu dây <strong>×${i.retrieveSpeed.toFixed(2)}</strong>`;
      case 'line':
        return `Chịu tải <strong>×${i.strength.toFixed(2)}</strong> · Chống đứt <strong>+${i.overloadGrace.toFixed(2)}s</strong> · Tàng hình <strong>×${i.stealth.toFixed(2)}</strong>`;
      case 'float':
        return `${i.glowColor ? '💡 <strong>LED Dạ quang</strong>' : i.nibbleSense ? '🪶 <strong>Báo rỉa giả</strong>' : 'Cơ bản'} · Đóng cần <strong>+${(i.hookBonus || 0).toFixed(2)}s</strong> · Hiếm đêm <strong>×${(i.nightRarityBoost || 1).toFixed(2)}</strong>`;
      case 'tool':
        return `Tiện ích mở khóa vĩnh viễn: <strong>${i.tag}</strong>`;
      case 'net':
        return `Nâng tối đa <strong>${i.capacityKg} kg</strong> — cá nặng hơn sẽ có nguy cơ tuột`;
      case 'bait': {
        const nibText = Number.isFinite(i.maxNibbles)
          ? `Chịu rỉa <strong>${i.maxNibbles} lần</strong>`
          : '<strong>Không mất mồi</strong>';
        return `Cắn nhanh <strong>×${i.biteSpeed.toFixed(2)}</strong> · Hiếm <strong>+${Math.round(i.rarityBias * 100)}%</strong> · ${nibText}<br>${this._dietChips(i.dietAffinity)}`;
      }
      case 'nest':
        return `Bán kính <strong>${Math.round(i.radius * 100)}%</strong> · Giữ <strong>${i.duration}s</strong> · Cắn nhanh <strong>×${i.biteBoost.toFixed(2)}</strong> · Hiếm <strong>+${Math.round(i.rarityBonus * 100)}%</strong><br>${this._dietChips(i.dietAffinity)}`;
      case 'food':
        return [
          i.hunger ? `🍙 No <strong>+${i.hunger}</strong>` : '',
          i.thirst ? `💧 Khát <strong>+${i.thirst}</strong>` : '',
          i.energy ? `⚡ Thể lực <strong>+${i.energy}</strong>` : '',
        ]
          .filter(Boolean)
          .join(' · ');
      default:
        return '';
    }
  }

  _mkBtn(label, onClick, { alt = false, disabled = false } = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `small-btn ${alt ? 'alt' : ''}`;
    b.textContent = label;
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  _buildItemCard(tab, item, save) {
    const a = this.actions;
    const card = document.createElement('div');
    const equippedId = save.equip[tab.id];
    const isEquipped = tab.mode !== 'food' && equippedId === item.id;
    card.className = `item-card ${isEquipped ? 'equipped' : ''}`;

    const icon = item.icon || tab.icon;
    const zoneNote = item.zoneBonus
      ? `<br>🎯 Bonus riêng: ${Object.keys(item.zoneBonus)
          .map((z) => ZONES_BY_ID[z]?.name)
          .filter(Boolean)
          .join(', ')}`
      : '';

    const rodPreviewHtml = tab.id === 'rod' ? '<div class="rod-preview-box"><canvas class="rod-preview-canvas" width="240" height="44"></canvas></div>' : '';

    card.innerHTML = `
      <div class="item-top">
        <div class="item-title-wrap">
          <div class="item-icon">${icon}</div>
          <div class="item-name">${item.name}</div>
        </div>
        <span class="item-tag">${item.tag || ''}</span>
      </div>
      ${rodPreviewHtml}
      <p class="item-desc">${item.description}</p>
      <div class="item-stats">${this._itemStats(tab.id, item)}${zoneNote}</div>
      <div class="item-footer"></div>
    `;
    if (tab.id === 'rod') {
      const previewCanvas = card.querySelector('.rod-preview-canvas');
      if (previewCanvas) renderRodCardPreview(previewCanvas, item);
    }
    const footer = card.querySelector('.item-footer');
    const stockLine = (n) => {
      const s = document.createElement('div');
      s.className = 'item-stock';
      s.innerHTML = `Đang có: <strong>${n}</strong>`;
      return s;
    };
    const row = document.createElement('div');
    row.className = 'btn-row';

    if (tab.mode === 'tool') {
      const owned = isOwned(save, tab.id, item);
      if (owned) {
        footer.innerHTML = '<span class="equipped-pill">✓ Đã sở hữu & kích hoạt</span>';
      } else {
        row.appendChild(this._mkBtn(`🪙 ${formatNum(item.cost)}`, () => a.onShopBuy(tab.id, item.id), { disabled: save.coins < item.cost }));
        footer.appendChild(row);
      }
    } else if (tab.mode === 'equip' || (tab.mode === 'bait' && item.kind !== 'consumable')) {
      const owned = isOwned(save, tab.id, item);
      if (isEquipped) {
        footer.innerHTML = '<span class="equipped-pill">✓ Đang dùng</span>';
      } else if (owned) {
        row.appendChild(this._mkBtn('Trang bị', () => a.onShopEquip(tab.id, item.id)));
        footer.appendChild(row);
      } else if (item.secretUnlock) {
        footer.innerHTML = `<span class="item-stock">🧩 Cần <strong>${save.relicShards || 0}/5</strong> Mảnh Kho Báu</span>`;
      } else {
        row.appendChild(this._mkBtn(`🪙 ${formatNum(item.cost)}`, () => a.onShopBuy(tab.id, item.id), { disabled: save.coins < item.cost }));
        footer.appendChild(row);
      }
    } else if (tab.mode === 'bait' || tab.mode === 'nest') {
      const stockMap = tab.mode === 'bait' ? save.baitStock : save.nestStock;
      const qty = stockMap[item.id] || 0;
      footer.appendChild(stockLine(qty));
      if (item.craftOnly) {
        row.appendChild(this._mkBtn('🔥 Chế tại Bếp (H)', () => a.onOpenCampfire?.(), { alt: true }));
      } else {
        row.appendChild(
          this._mkBtn(`+${item.packSize} · 🪙 ${formatNum(item.cost)}`, () => a.onShopBuy(tab.id, item.id), {
            disabled: save.coins < item.cost,
          })
        );
      }
      if (isEquipped) {
        const pill = document.createElement('span');
        pill.className = 'equipped-pill';
        pill.textContent = '✓ Đang dùng';
        row.appendChild(pill);
      } else if (qty > 0) {
        row.appendChild(this._mkBtn('Chọn dùng', () => a.onShopEquip(tab.id, item.id), { alt: true }));
      }
      footer.appendChild(row);
    } else if (tab.mode === 'food') {
      const qty = save.foodStock[item.id] || 0;
      footer.appendChild(stockLine(qty));
      row.appendChild(this._mkBtn(`Mua 🪙 ${formatNum(item.cost)}`, () => a.onShopBuy(tab.id, item.id), { disabled: save.coins < item.cost, alt: true }));
      row.appendChild(this._mkBtn('Dùng', () => a.onUseFood(item.id, false), { disabled: qty <= 0, alt: true }));
      row.appendChild(this._mkBtn('Mua & dùng', () => a.onUseFood(item.id, true), { disabled: save.coins < item.cost && qty <= 0 }));
      footer.appendChild(row);
    }
    return card;
  }

  // =========================================================================
  // JOURNAL
  // =========================================================================
  renderJournal(save) {
    const discoveredCount = Object.keys(save.journal).length;
    this.el.journalSummary.textContent = `Đã sưu tầm ${discoveredCount} / ${FISH_DATA.length} loài · Tổng số lần câu thành công: ${formatNum(save.stats.totalCatches)}`;

    this.el.journalZoneFilters.innerHTML = '';
    const zoneFilters = [{ id: 'all', label: 'Tất cả khu vực' }, ...ZONES.map((z) => ({ id: z.id, label: z.name }))];
    for (const f of zoneFilters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill ${this.journalFilterZone === f.id ? 'active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.journalFilterZone = f.id;
        this.renderJournal(save);
      });
      this.el.journalZoneFilters.appendChild(btn);
    }

    this.el.journalRarityFilters.innerHTML = '';
    const rarityFilters = [{ id: 'all', label: 'Mọi độ hiếm' }, ...RARITY_ORDER.map((r) => ({ id: r, label: RARITY_META[r].label }))];
    for (const f of rarityFilters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill ${this.journalFilterRarity === f.id ? 'active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        this.journalFilterRarity = f.id;
        this.renderJournal(save);
      });
      this.el.journalRarityFilters.appendChild(btn);
    }

    this.el.journalGrid.innerHTML = '';
    const filtered = FISH_DATA.filter((fish) => {
      if (this.journalFilterZone !== 'all' && !fish.zones.includes(this.journalFilterZone)) return false;
      if (this.journalFilterRarity !== 'all' && fish.rarity !== this.journalFilterRarity) return false;
      return true;
    });

    for (const fish of filtered) {
      const entry = save.journal[fish.id];
      const discovered = Boolean(entry);
      const rarity = RARITY_META[fish.rarity];
      const minBand = getDepthBand(fish.depthRange[0]).label;
      const maxBand = getDepthBand(Math.max(0, fish.depthRange[1] - 0.02)).label;
      const depthStr = minBand === maxBand ? minBand : `${minBand} – ${maxBand}`;
      const timesStr =
        fish.activeTimes.length === 4
          ? 'Mọi khung giờ'
          : fish.activeTimes.map((t) => TIME_PERIOD_META[t].icon + ' ' + TIME_PERIOD_META[t].label).join(', ');
      const zoneNames = fish.zones.map((zid) => ZONES_BY_ID[zid]?.name).join(', ');

      const card = document.createElement('div');
      card.className = `dex-card ${discovered ? '' : 'locked'}`;

      const canvasWrap = document.createElement('div');
      canvasWrap.className = 'dex-canvas-wrap';
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 126;
      renderFishPortrait(c, fish, { undiscovered: !discovered });
      canvasWrap.appendChild(c);
      card.appendChild(canvasWrap);

      const info = document.createElement('div');
      info.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
          <div class="dex-name" style="color:${discovered ? rarity.color : '#8da5bc'}">${discovered ? fish.name : '??? (Chưa khám phá)'}</div>
          <span style="font-size:10.5px;font-weight:700;color:${rarity.color}">${rarity.label}</span>
        </div>
        <div class="dex-meta">
          <div>📍 ${zoneNames}</div>
          <div>🌊 ${depthStr}</div>
          <div>🕒 ${timesStr}</div>
        </div>
      `;
      card.appendChild(info);

      const rec = document.createElement('div');
      rec.className = 'dex-records';
      if (discovered) {
        rec.innerHTML = `<span>Đã câu: <strong>${entry.count}</strong></span><span>Kỷ lục: <strong>${entry.bestSizeCm}cm · ${entry.bestWeightKg}kg</strong></span>`;
      } else {
        rec.innerHTML = `<span>Chưa bắt gặp</span><span>—</span>`;
      }
      card.appendChild(rec);

      this.el.journalGrid.appendChild(card);
    }
  }

  // =========================================================================
  // MAP (4×2 visual zone tiles + dedicated Zone Detail Popup on click)
  // =========================================================================
  isZoneDetailOpen() {
    return Boolean(this.selectedMapZoneId && !this.el.modalZoneDetail.classList.contains('hidden'));
  }

  closeZoneDetail() {
    this.selectedMapZoneId = null;
    if (this.el.modalZoneDetail) {
      this.el.modalZoneDetail.classList.add('hidden');
    }
  }

  openZoneDetail(zoneId, save) {
    const zone = ZONES_BY_ID[zoneId];
    if (!zone) return;
    this.selectedMapZoneId = zoneId;
    this.el.modalZoneDetail.classList.remove('hidden');
    this.renderZoneDetail(zone, save);
  }

  renderMap(save) {
    this.el.mapCoins.textContent = formatNum(save.coins);
    this.el.autoRenew.checked = Boolean(save.settings.autoRenew);

    const activeZone = ZONES_BY_ID[save.currentZone] || ZONES[0];
    const activeFee = getFee(activeZone);
    const activeRem = getRemainingHours(save, activeZone);
    if (this.el.mapActiveSummary) {
      if (!activeFee) {
        this.el.mapActiveSummary.textContent = `📍 Đang ở: ${activeZone.name} · Miễn phí`;
      } else if (activeRem > 0) {
        this.el.mapActiveSummary.textContent = `📍 Đang ở: ${activeZone.name} · Còn ${formatHours(activeRem)} (${formatRealTimeRemaining(activeRem)})`;
      } else {
        this.el.mapActiveSummary.textContent = `📍 Đang ở: ${activeZone.name} · Hết vé (${activeFee} xu/giờ)`;
      }
    }

    this.el.mapGrid.innerHTML = '';

    for (const zone of ZONES) {
      const isCurrent = save.currentZone === zone.id;
      const fee = getFee(zone);
      const rem = getRemainingHours(save, zone);

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `zone-tile ${isCurrent ? 'active-zone' : ''}`;
      tile.dataset.zoneId = zone.id;

      const previewWrap = document.createElement('div');
      previewWrap.className = 'zone-tile-preview';
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 135;
      renderZonePreview(canvas, zone, this.webgl3d);
      previewWrap.appendChild(canvas);

      const corner = document.createElement('span');
      if (isCurrent) {
        corner.className = 'zone-tile-corner current';
        corner.textContent = '● ĐANG Ở ĐÂY';
      } else if (fee > 0) {
        corner.className = 'zone-tile-corner fee';
        corner.textContent = `💰 ${fee} xu/giờ`;
      } else {
        corner.className = 'zone-tile-corner free';
        corner.textContent = '✅ Miễn phí';
      }
      previewWrap.appendChild(corner);
      tile.appendChild(previewWrap);

      const body = document.createElement('div');
      body.className = 'zone-tile-body';

      const footLeft = fee > 0
        ? rem > 0
          ? `🎟 ${formatHours(rem)}`
          : '⏱ Chưa có vé'
        : `🌊 Sâu ${zone.maxDepthMeters}m`;

      body.innerHTML = `
        <div class="zone-tile-name">${zone.name}</div>
        <div class="zone-tile-sub">${zone.subtitle}</div>
        <div class="zone-tile-foot">
          <span class="zone-tile-ticket">${footLeft}</span>
          <span class="zone-tile-cta">${isCurrent ? 'Chi tiết →' : 'Chọn hồ →'}</span>
        </div>
      `;
      tile.appendChild(body);

      tile.addEventListener('click', () => {
        this.actions.onPreviewZone?.(zone.id);
        this.openZoneDetail(zone.id, save);
      });

      this.el.mapGrid.appendChild(tile);
    }

    // Keep open Detail Popup live-synced if coins or ticket hours just changed
    if (this.isZoneDetailOpen()) {
      const z = ZONES_BY_ID[this.selectedMapZoneId];
      if (z) this.renderZoneDetail(z, save);
    }
  }

  renderZoneDetail(zone, save) {
    const isCurrent = save.currentZone === zone.id;
    const fee = getFee(zone);
    const rem = getRemainingHours(save, zone);
    const zoneSpecies = getFishForZone(zone.id);
    const nonJunk = zoneSpecies.filter((f) => !f.isJunk);
    const discoveredInZone = zoneSpecies.filter((f) => Boolean(save.journal[f.id])).length;

    renderZonePreview(this.el.zoneDetailCanvas, zone, this.webgl3d);

    // Header badges
    this.el.zoneDetailBadges.innerHTML = `
      <span class="zone-status-badge ${isCurrent ? 'current' : 'open'}">${isCurrent ? '● ĐANG Ở HỒ NÀY' : '🔓 ĐÃ MỞ SẴN'}</span>
      <span class="zone-diff">${zone.difficultyLabel}</span>
    `;
    this.el.zoneDetailTitle.textContent = zone.name;
    this.el.zoneDetailEn.textContent = `${zone.englishName} · ${zone.subtitle}`;
    this.el.zoneDetailDesc.textContent = zone.description;

    // Stat pills
    const spotCfg = getLakeSpotConfig(zone.id);
    this.el.zoneDetailStats.innerHTML = `
      <span class="zone-tag">🎰 ${spotCfg.spotCount} ô câu · ${spotCfg.totalFish} con cá</span>
      <span class="zone-tag">🌊 Độ sâu tối đa ${zone.maxDepthMeters}m</span>
      ${zone.currentFlow !== 0 ? '<span class="zone-tag">〰️ Có dòng chảy</span>' : '<span class="zone-tag">🪷 Mặt nước tĩnh</span>'}
      ${fee > 0 ? `<span class="zone-tag fee">💰 Phí ${formatNum(fee)} xu / giờ</span>` : '<span class="zone-tag free">✅ Câu miễn phí</span>'}
      ${zone.biteMult > 1 ? `<span class="zone-tag">⚡ Cắn nhanh ×${zone.biteMult}</span>` : ''}
      ${zone.rarityBoost > 1 ? `<span class="zone-tag">💎 Cá hiếm ×${zone.rarityBoost}</span>` : ''}
    `;

    // Species chips in this lake
    this.el.zoneDetailDexCount.textContent = `Đã sưu tầm ${discoveredInZone}/${zoneSpecies.length} loài`;
    this.el.zoneDetailFish.innerHTML = '';
    const sortedFish = [...nonJunk].sort(
      (a, b) => RARITY_META[b.rarity].tierIndex - RARITY_META[a.rarity].tierIndex
    );
    for (const f of sortedFish) {
      const r = RARITY_META[f.rarity];
      const caught = Boolean(save.journal[f.id]);
      const chip = document.createElement('span');
      chip.className = 'zone-fish-chip';
      chip.style.color = r.color;
      chip.style.borderColor = r.glow;
      chip.textContent = `${caught ? '✓ ' : ''}${f.name} (${r.label})`;
      this.el.zoneDetailFish.appendChild(chip);
    }

    // Hourly ticket section (paid lakes only)
    if (fee > 0) {
      this.el.zoneDetailTicketBox.classList.remove('hidden');
      this.el.zoneDetailCoins.textContent = `🪙 ${formatNum(save.coins)} xu`;
      this.el.zoneDetailTicketStatus.className = `ticket-status ${rem > 0 ? 'has-time' : 'expired'}`;
      this.el.zoneDetailTicketStatus.innerHTML =
        rem > 0
          ? `<span>🎟 Thời gian vé còn lại</span><strong>${formatHours(rem)} (${formatRealTimeRemaining(rem)})</strong>`
          : `<span>⏱ Bạn chưa có vé tại hồ này</span><strong>${formatNum(fee)} xu / giờ</strong>`;

      this.el.zoneDetailPacks.innerHTML = '';
      TICKET_PACKS.forEach((pack, idx) => {
        const price = ticketPrice(zone, pack);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ticket-pack-btn';
        b.disabled = save.coins < price;
        b.innerHTML = `
          <span>${pack.label}${pack.discountTag ? ` <em class="pack-disc">${pack.discountTag}</em>` : ''}</span>
          <span class="pack-price">🪙 ${formatNum(price)}</span>
        `;
        b.addEventListener('click', () => this.actions.onBuyTicket(zone.id, idx));
        this.el.zoneDetailPacks.appendChild(b);
      });
    } else {
      this.el.zoneDetailTicketBox.classList.add('hidden');
    }

    // Sticky bottom action bar — ALWAYS visible!
    this.el.zoneDetailActions.innerHTML = '';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'secondary-btn';
    backBtn.textContent = '← Quay lại Bản đồ';
    backBtn.addEventListener('click', () => this.closeZoneDetail());
    this.el.zoneDetailActions.appendChild(backBtn);

    if (isCurrent) {
      const stayBtn = document.createElement('button');
      stayBtn.type = 'button';
      stayBtn.className = 'primary-btn';
      stayBtn.textContent = '🎣 Đang ở hồ này · Tiếp tục câu';
      stayBtn.addEventListener('click', () => {
        this.closeZoneDetail();
        this.actions.onCloseOverlay();
      });
      this.el.zoneDetailActions.appendChild(stayBtn);
    } else if (fee > 0 && rem <= 0 && save.coins >= fee) {
      const buyMoveBtn = document.createElement('button');
      buyMoveBtn.type = 'button';
      buyMoveBtn.className = 'primary-btn';
      buyMoveBtn.textContent = `🎟 Mua 1 giờ (${formatNum(fee)} xu) & Chuyển hồ`;
      buyMoveBtn.addEventListener('click', () => {
        this.closeZoneDetail();
        this.actions.onBuyAndSelectZone(zone.id);
      });
      this.el.zoneDetailActions.appendChild(buyMoveBtn);

      const visitBtn = document.createElement('button');
      visitBtn.type = 'button';
      visitBtn.className = 'secondary-btn';
      visitBtn.textContent = '🧭 Chuyển sang hồ này';
      visitBtn.addEventListener('click', () => {
        this.closeZoneDetail();
        this.actions.onSelectZone(zone.id);
      });
      this.el.zoneDetailActions.appendChild(visitBtn);
    } else {
      const moveBtn = document.createElement('button');
      moveBtn.type = 'button';
      moveBtn.className = 'primary-btn';
      moveBtn.textContent = '🧭 Chuyển sang hồ này';
      moveBtn.addEventListener('click', () => {
        this.closeZoneDetail();
        this.actions.onSelectZone(zone.id);
      });
      this.el.zoneDetailActions.appendChild(moveBtn);
    }
  }

  renderPauseStats(save) {
    this.el.pauseStats.innerHTML = `
      <div class="metric-box"><span>Cá đã câu</span><strong>${formatNum(save.stats.totalCatches)}</strong></div>
      <div class="metric-box"><span>Sổ tay</span><strong>${Object.keys(save.journal).length}/${FISH_DATA.length}</strong></div>
      <div class="metric-box"><span>Kỷ lục nặng</span><strong>${save.stats.biggestWeightKg ? save.stats.biggestWeightKg + ' kg' : '—'}</strong></div>
      <div class="metric-box"><span>Giờ câu (game)</span><strong>${formatHours(save.stats.totalFishingHours || 0)}</strong></div>
      <div class="metric-box"><span>Đã trả phí giờ</span><strong>${formatNum(save.stats.totalFeesPaid || 0)} xu</strong></div>
      <div class="metric-box"><span>Cá tuột vợt</span><strong>${formatNum(save.stats.totalLandingLost || 0)}</strong></div>
    `;
  }

  showToast(message, variant = 'normal', durationMs = 2800) {
    const toast = document.createElement('div');
    toast.className = `toast ${variant}`;
    toast.textContent = message;
    this.el.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-8px)';
      setTimeout(() => toast.remove(), 260);
    }, durationMs);
  }
}
