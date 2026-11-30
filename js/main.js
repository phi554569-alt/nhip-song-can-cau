/**
 * Main entry point wiring together:
 * - GameFSM (with independent `paused` flag)
 * - Persistent localStorage save/auto-save (schema v2)
 * - 8-minute day/night cycle & dynamic weather
 * - Fair Conditional Bucket RNG + Streak Protection + bait/nest diet affinity
 * - Angler needs (hunger / thirst / energy), landing nets, hourly zone tickets
 * - Procedural Web Audio API sound & zone ambient engine
 * - Double-buffered 2D wave simulation + refraction + caustics
 * - Physical fishing loop & Threshold Fight
 * - WorldRenderer + AnglerRenderer, InputManager, UIManager
 */

import { GAME_STATES, OVERLAY_STATES, RARITY_META } from './config/constants.js?v=21';
import { DEFAULT_EQUIP, ITEMS_BY_ID, SHOP_TABS, getPlayerGearStats, isOwned } from './config/gear.js?v=21';
import { ZONES, ZONES_BY_ID } from './config/zones.js?v=21';
import { AnglerStatus } from './core/angler.js?v=21';
import {
  ROD_SKIN_BY_ID,
  claimAchievement,
  craftBaitRecipe,
  createWorldEvent,
  eatFishFromAquarium,
  grillFishFromKeepnet,
  openTreasureReward,
  syncAchievements,
} from './core/expansionSystems.js?v=21';
import { GameFSM } from './core/fsm.js?v=21';
import {
  RIG_MODES,
  TITLES_BY_ID,
  addCatchToKeepnet,
  addFishToAquarium,
  advanceQuests,
  applyFightDurabilityWear,
  claimQuestReward,
  ensureDailyQuests,
  getActiveTitleLabel,
  getDurabilityPenalty,
  getMarketPrice,
  getSkillBonuses,
  moveKeepnetToAquarium,
  removeFishFromAquarium,
  repairGear,
  rerollDailyQuests,
  sellAllKeepnet,
  sellAquariumItem,
  sellKeepnetItem,
  syncUnlockedTitles,
  upgradeSkill,
} from './core/progression.js?v=21';
import { FairFishingRNG } from './core/rng.js?v=21';
import {
  TICKET_HOURS_PER_SEC,
  buyTicket,
  canFish,
  getFee,
  getRemainingHours,
  grantFreeTicket,
  tickSession,
  tryAutoRenew,
} from './core/session.js?v=21';
import {
  applyDrawnSpot,
  ensureLakeSpots,
  getSpotModifiers,
  onFishCaughtAtSpot,
  reshuffleLakeFish,
  rollRandomSpot,
} from './core/spotLottery.js?v=21';
import {
  clearSaveData,
  exportSaveCode,
  grantExperience,
  importSaveCode,
  loadSaveData,
  recordCatchInJournal,
  writeSaveData,
} from './core/storage.js?v=21';
import { TimeWeatherSystem } from './core/timeWeather.js?v=21';
import { SoundEngine } from './audio/soundEngine.js?v=21';
import { MultiplayerClient } from './net/multiplayerClient.js?v=21';
import { VoiceChatManager } from './net/voiceChat.js?v=21';
import { FishingPhysics } from './physics/fishingPhysics.js?v=21';
import { WaterSimulation } from './physics/waterSim.js?v=21';
import { AnglerRenderer } from './render/anglerRenderer.js?v=21';
import { EnvironmentRenderer } from './render/environment.js?v=21';
import { SonarRenderer } from './render/sonarRenderer.js?v=21';
import { WebGL3DEngine } from './render/webgl3d/webglEngine.js?v=21';
import { WorldRenderer } from './render/worldRenderer.js?v=21';
import { InputManager } from './ui/inputManager.js?v=21';
import { UIManager } from './ui/uiManager.js?v=21';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

class FishingGame {
  constructor() {
    this.bg3dCanvas = document.getElementById('bg-3d-canvas');
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.save = loadSaveData();
    this.angler = new AnglerStatus(this.save);
    this.timeWeather = new TimeWeatherSystem(this.save.world);
    this.fsm = new GameFSM(GAME_STATES.MENU);
    this.sound = new SoundEngine(this.save.settings.muted, this.save.settings.volume);
    this.waterSim = new WaterSimulation();
    this.physics = new FishingPhysics();
    this.env = new EnvironmentRenderer();
    this.sonar = new SonarRenderer();
    this.anglerRenderer = new AnglerRenderer();
    this.webgl3d = new WebGL3DEngine(this.bg3dCanvas);
    this.renderer = new WorldRenderer(this.env, this.anglerRenderer, this.webgl3d);

    this._validateEquip();
    this.gear = this._computeGear();

    this.pointerInWater = false;
    this.hudRefreshAccum = 0;
    this.autoSaveAccum = 0;
    this.lastFrameTime = performance.now();
    this.activeBiteCatch = null;
    this.pendingCatchDecision = null;
    this.lastGateToastAt = 0;
    this.lastCoopHelpSentAt = 0;
    this.localWorldEvent = createWorldEvent(this.save.currentZone, 600);
    ensureDailyQuests(this.save);
    syncUnlockedTitles(this.save);
    syncAchievements(this.save);

    this.ui = new UIManager({
      webgl3d: this.webgl3d,
      onStartGame: () => this.startGame(),
      onOpenOverlay: (overlayState) => this.toggleOverlay(overlayState),
      onCloseOverlay: () => this.closeOverlay(),
      onToggleCamera: () => this.toggleCamera(),
      onToggleMute: () => this.toggleMute(),
      onTogglePause: () => this.togglePause(),
      onBackToMenu: () => this.backToMenu(),
      onVolumeChange: (v) => this.setVolume(v),
      onRetrieveRequest: () => this.requestRetrieve(),
      onRhythmBeat: () => this.handleRhythmInput(),
      onDismissCatch: () => this.dismissCatchModal(),
      onCatchDecision: (choice) => this.resolveCatchDecision(choice),
      onShopBuy: (catId, itemId) => this.shopBuy(catId, itemId),
      onShopEquip: (catId, itemId) => this.shopEquip(catId, itemId),
      onUnequipItem: (catId) => this.unequipSlot(catId),
      onRepairGear: () => this.repairEquippedGear(),
      onUseFood: (itemId, buyFirst) => this.useFood(itemId, buyFirst),
      onCycleRig: () => this.cycleRigMode(),
      onVirtualMove: (dx, dy) => this.input.setVirtualMove(dx, dy),
      onSellAllKeepnet: () => this.sellAllKeepnetFish(),
      onSellKeepnetOne: (uid) => this.sellOneKeepnetFish(uid),
      onMoveToAquarium: (uid) => this.moveKeepnetFishToAquarium(uid),
      onSellAquariumFish: (uid) => this.sellAquariumSpecimen(uid),
      onEatAquariumFish: (uid) => this.eatAquariumSpecimen(uid),
      onRemoveAquariumFish: (uid) => this.removeAquariumSpecimen(uid),
      onGrillFish: (uid) => this.grillKeepnetFish(uid),
      onCraftBait: (recipeId) => this.craftSpecialBait(recipeId),
      onTravelToZone: (zoneId) => this.selectZone(zoneId),
      onClaimQuest: (id) => this.claimDailyQuest(id),
      onRerollQuests: () => this.rerollContracts(),
      onUpgradeSkill: (id) => this.upgradeAnglerSkill(id),
      onEquipTitle: (id) => this.equipAnglerTitle(id),
      onClaimAchievement: (id) => this.claimPlayerAchievement(id),
      onEquipRodSkin: (id) => this.equipRodSkin(id),
      onStartTournament: (cfg) => this.startRoomTournament(cfg),
      onTriggerWorldEvent: () => this.triggerWorldEvent(),
      onJumpToEventLake: () => this.jumpToEventLake(),
      onRequestCoopHelp: () => this.requestCoopHelp(),
      onAssistCoopFriend: () => this.assistCoopFriend(),
      onDismissCoopAlert: () => this.dismissCoopAlert(),
      onPostTrade: (itemKey, askCoins) => this.postRoomTrade(itemKey, askCoins),
      onCancelTrade: (tradeId) => this.cancelRoomTrade(tradeId),
      onAcceptTrade: (listing) => this.acceptRoomTrade(listing),
      onToggleSonar: () => this.toggleSonar(),
      onStandRodAction: () => this.handleStandRodAction(),
      onOpenCampfire: () => this.openCampfireTab(),
      onRequestSwap: (id, name, spot) => this.requestSpotSwap(id, name, spot),
      onRespondSwap: (accept) => this.respondSpotSwap(accept),
      onSendGift: (id, name) => this.sendRoomGift(id, name),
      onViewAquarium: (id, name) => this.viewFriendAquarium(id, name),
      onViewOwnAquarium: () => this.openOwnAquarium(),
      onToggleHeadlamp: (flag) => this.setHeadlamp(flag),
      onToggleHeadlampClick: () => this.setHeadlamp(!(this.save.settings.headlamp !== false), true),
      onToggleDpad: (flag) => this.setTouchDpad(flag),
      onApplyEnvPreset: (presetId) => this.applyEnvironmentPreset(presetId),
      onExportSave: () => this.exportBackupSave(),
      onImportSave: (code) => this.importBackupSave(code),
      onCloudPush: (code) => this.pushCloudSave(code),
      onCloudPull: (code) => this.pullCloudSave(code),
      onPreviewZone: () => {
        this.sound.unlock();
        this.sound.playClick();
      },
      onSelectZone: (zoneId) => this.selectZone(zoneId),
      onUnlockZone: (zoneId) => this.unlockZone(zoneId),
      onBuyTicket: (zoneId, packIdx) => this.buyZoneTicket(zoneId, packIdx),
      onBuyAndSelectZone: (zoneId) => this.buyTicketAndMove(zoneId),
      onToggleAutoRenew: (flag) => this.setAutoRenew(flag),
      onSpinSpot: () => this.spinSpotLottery(),
      onReshuffleSpots: () => this.reshuffleActiveLakeFish(),
      onLotteryTick: (p) => this.sound.playLotteryTick(p),
      onCommitSpot: (zoneId, spotNum, silent) => this.commitDrawnSpot(zoneId, spotNum, silent),
      onSendChat: (text) => this.sendRoomChat(text),
      onChangeName: (name) => this.changePlayerName(name),
      onSwitchRoom: (code) => this.switchMultiplayerRoom(code),
      onCopyInvite: () => this.copyInviteLink(),
      onReconnectMP: (url) => this.reconnectMultiplayer(url),
      onToggleMic: () => this.toggleVoiceMic(),
      onToggleDeafen: () => this.toggleVoiceDeafen(),
      onToggleMutePeer: (peerId, peerName) => this.toggleMuteVoicePeer(peerId, peerName),
      onScoopNet: () => this.scoopNet(),
      onPlaceNest: () => this.placeNest(),
      onEat: () => this.quickConsume('food'),
      onDrink: () => this.quickConsume('drink'),
      onOrbitReset: () => this.resetCameraOrbit(true),
      onResetSave: () => this.resetAllProgress(),
    });

    this.input = new InputManager(this.canvas, {
      onPointerMove: (x, y) => this.handlePointerMove(x, y),
      onActionPress: (info) => this.handleActionPress(info),
      onActionRelease: () => this.handleActionRelease(),
      onRetrieveRequest: () => this.requestRetrieve(),
      onSecondaryAction: () => this.handleSecondaryAction(),
      canOrbitCamera: () => this.canOrbitCamera(),
      onOrbitDrag: (dx, dy) => this.handleOrbitDrag(dx, dy),
      onOrbitZoom: (deltaY) => this.handleOrbitZoom(deltaY),
      onOrbitReset: () => this.resetCameraOrbit(true),
      onPauseOrEscape: () => this.handlePauseOrEscape(),
      onToggleOverlay: (name) => this.toggleOverlay(GAME_STATES[name]),
      onFocusChat: () => this.focusLiveChat(),
      onToggleMic: () => this.toggleVoiceMic(),
      onToggleDeafen: () => this.toggleVoiceDeafen(),
      onToggleCamera: () => this.toggleCamera(),
      onSetCamera: (mode) => this.setCameraMode(mode),
      onToggleMute: () => this.toggleMute(),
      onScoopNet: () => this.scoopNet(),
      onPlaceNest: () => this.placeNest(),
      onEat: () => this.quickConsume('food'),
      onDrink: () => this.quickConsume('drink'),
      onCycleRig: () => this.cycleRigMode(),
      onToggleHeadlamp: () => this.setHeadlamp(!(this.save.settings.headlamp !== false)),
      onToggleSonar: () => this.toggleSonar(),
      onStandRodAction: () => this.handleStandRodAction(),
      onOpenCampfire: () => this.openCampfireTab(),
    });

    this.voice = new VoiceChatManager({
      onSendVoiceStatus: (st) => this.mp?.sendVoiceStatus(st),
      onSendRtcSignal: (to, signal) => this.mp?.sendRtcSignal(to, signal),
      onVoiceStateChange: (st) => {
        this.ui.updateVoiceHUD(st);
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onNotice: (msg, variant) => this.ui.showToast(msg, variant || 'normal', 3200),
    });

    this.mp = new MultiplayerClient({
      onStatusChange: (st) => {
        this.ui.updateMultiplayerBadge(st);
        this.ui.renderHudChat(this.mp);
        if (!st.connected) {
          this.voice.setSession({ online: false, myId: null, roomCode: null, members: [] });
        }
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onWelcome: (msg) => {
        this._syncAuthoritativeLake(msg.lake, msg.spot, true);
        this.voice.setSession({
          online: true,
          myId: msg.playerId,
          roomCode: msg.roomCode,
          members: msg.summary?.members || [],
        });
        this.ui.renderHudChat(this.mp);
      },
      onLakeState: (lake) => this._syncAuthoritativeLake(lake, null, false),
      onSpotAssigned: (zoneId, spot) => {
        const st = ensureLakeSpots(this.save, zoneId);
        st.activeSpot = spot;
        this.ui.updateHUD(this.save, this.timeWeather);
      },
      onSpotSpinResult: (zoneId, spot, lake) => {
        this._syncAuthoritativeLake(lake, null, false);
        this.ui.spotLottery.startSpinAnimation(this.save, zoneId, spot);
      },
      onRoomSummary: (summary) => {
        this.voice.syncRoomMembers(summary?.members || []);
        this.ui.renderHudChat(this.mp);
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onVoicePeerStatus: (peerId, st) => {
        this.voice.handlePeerVoiceStatus(peerId, st);
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onVoicePeerLeft: (peerId) => {
        this.voice.removePeer(peerId);
      },
      onRtcSignal: (from, signal) => {
        this.voice.handleSignal(from, signal);
      },
      onWorldSync: (world) => {
        if (!world) return;
        if (Number.isFinite(world.timeHours)) this.timeWeather.hours = world.timeHours % 24;
        if (world.weather) {
          this.timeWeather.weather = world.weather;
          if (world.weather === 'rain') this.env.triggerLightningSoon(1.4);
        }
        this.ui.updateHUD(this.save, this.timeWeather);
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onTournamentUpdate: (tourn) => {
        this.ui.updateTournamentBanner(tourn, this.fsm.is(GAME_STATES.MENU) || this.fsm.isOverlayOpen());
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onTournamentReward: (rew) => {
        this.save.coins += Number(rew.coins) || 0;
        this.save.stats.totalCoinsEarned = (this.save.stats.totalCoinsEarned || 0) + (Number(rew.coins) || 0);
        if (rew.rank === 1) {
          this.save.stats.tournamentsWon = (this.save.stats.tournamentsWon || 0) + 1;
          this._checkTitleUnlocks();
        }
        this.sound.playLevelUp();
        this._persistSave();
        this.ui.updateHUD(this.save, this.timeWeather);
        this.ui.showToast(`🏆 Giải đấu kết thúc! Bạn đạt Hạng #${rew.rank} (+${rew.coins} xu)!`, 'gold', 5000);
      },
      onSwapOffer: (offer) => {
        this.sound.playChatPop(false);
        this.ui.showSwapOffer(offer);
      },
      onGiftReceived: (gift) => {
        if (gift.catId === 'food') this.save.foodStock[gift.itemId] = (this.save.foodStock[gift.itemId] || 0) + 1;
        else if (gift.catId === 'nest') this.save.nestStock[gift.itemId] = (this.save.nestStock[gift.itemId] || 0) + 1;
        else this.save.baitStock[gift.itemId] = (this.save.baitStock[gift.itemId] || 0) + 1;
        this.sound.playPurchase();
        this._persistSave();
        this._pushStatusHUD();
        this.ui.showToast(`🎁 ${gift.fromName} vừa tặng bạn 1 × ${gift.itemName}!`, 'gold', 3800);
      },
      onAquariumData: (data) => {
        this.ui.hub.openTab('aquarium', { name: data.name, fish: data.fish || [] });
        if (!this.fsm.is(GAME_STATES.HUB)) this.fsm.transition(GAME_STATES.HUB);
        else this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
      },
      onEventSync: (ev) => {
        if (!ev) return;
        this.localWorldEvent = ev;
        this.ui.updateEventBanner(ev, this.fsm.is(GAME_STATES.MENU) || this.fsm.isOverlayOpen(), Boolean(this.mp?.tournament));
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onCoopHelpAlert: (alert) => {
        this.sound.playBossAlert();
        this.ui.showCoopAlert(alert);
      },
      onCoopAssistBoost: (msg) => {
        this.physics.applyCoopAssistBoost(this.waterSim, msg.helperName);
        this.sound.playTreasureFanfare();
        this.ui.showToast(`🤝 ${msg.helperName} vừa chạy tới phụ kéo! (-35% căng dây, -25% sức cá)`, 'gold', 3400);
      },
      onCoopAssistReward: (rew) => {
        this.save.coins += Number(rew.coins) || 0;
        this.save.stats.totalCoinsEarned = (this.save.stats.totalCoinsEarned || 0) + (Number(rew.coins) || 0);
        this.save.stats.coopAssists = (this.save.stats.coopAssists || 0) + 1;
        grantExperience(this.save, Number(rew.xp) || 50);
        this._checkAchievements();
        this.sound.playLevelUp();
        this._persistSave();
        this.ui.updateHUD(this.save, this.timeWeather);
        this.ui.showToast(`🤝 Thưởng hợp sức cùng ${rew.anglerName} (${rew.fishName}): +${rew.coins} xu, +${rew.xp} XP!`, 'gold', 4200);
      },
      onTradesUpdate: () => {
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onTradeCancelled: ({ listing }) => {
        this._restoreListingToSave(listing);
        this._persistSave();
        this._pushStatusHUD();
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
        this.ui.showToast(`↩ Đã thu hồi tin bán ${listing?.itemName || ''}.`, 'normal', 2200);
      },
      onTradeCompleted: ({ role, buyerName, sellerName, listing }) => {
        if (!listing) return;
        if (role === 'seller') {
          this.save.coins += listing.askCoins;
          this.save.stats.totalCoinsEarned = (this.save.stats.totalCoinsEarned || 0) + listing.askCoins;
          this.save.stats.tradesDone = (this.save.stats.tradesDone || 0) + 1;
          this.sound.playPurchase();
          this.ui.showToast(`🏪 ${buyerName} đã mua ${listing.itemName} của bạn (+${listing.askCoins} xu)!`, 'gold', 3400);
        } else if (role === 'buyer') {
          this.save.coins = Math.max(0, this.save.coins - listing.askCoins);
          this._restoreListingToSave(listing);
          this.save.stats.tradesDone = (this.save.stats.tradesDone || 0) + 1;
          this.sound.playPurchase();
          this.ui.showToast(`🤝 Đã mua ${listing.qty} × ${listing.itemName} từ ${sellerName} (−${listing.askCoins} xu)!`, 'gold', 3400);
        }
        this._checkAchievements();
        this._persistSave();
        this.ui.updateHUD(this.save, this.timeWeather);
        this._pushStatusHUD();
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
      },
      onChatMessage: (m) => {
        this.ui.renderHudChat(this.mp);
        if (!m.system) {
          const isMe = m.playerId === this.mp.playerId;
          this.sound.playChatPop(isMe);
          if (isMe) {
            this.anglerRenderer.showSpeechBubble(m.text);
          }
        }
        if (this.fsm.is(GAME_STATES.MULTIPLAYER)) {
          this.ui.renderMultiplayer(this.mp, this.save, this.voice);
        } else if (!this.fsm.is(GAME_STATES.MENU)) {
          this.ui.markMultiplayerUnread();
          if (m.highlight) {
            this.ui.showToast(m.text, 'gold', 3800);
          }
        }
      },
      onDisconnected: () => {
        this.voice.setSession({ online: false, myId: null, roomCode: null, members: [] });
        this.ui.showToast('⚪ Mất kết nối phòng online — tạm chuyển chế độ ngoại tuyến.', 'warn', 2800);
      },
    });

    this._bindFSMHooks();
    this._applyActiveZone(false);
    this._handleResize();

    // Auto-connect to Node.js WebSocket server when available (silently offline otherwise)
    const initSpot = ensureLakeSpots(this.save, this.save.currentZone).activeSpot;
    this.mp.connect({
      name: this.save.settings.playerName || 'Cần Thủ',
      title: getActiveTitleLabel(this.save),
      aquarium: this.save.aquarium || [],
      zoneId: this.save.currentZone,
      preferredSpot: initSpot,
      catches: this.save.stats.totalCatches || 0,
      bestWeightKg: this.save.stats.biggestWeightKg || 0,
      bestFishName: '',
    });

    window.addEventListener('resize', () => this._handleResize());
    window.addEventListener('beforeunload', () => this._persistSave());

    if (this.save.session?.gift10kJustGranted) {
      delete this.save.session.gift10kJustGranted;
      this._persistSave();
      setTimeout(() => this.ui.showToast('🎁 Đã cộng +10.000 xu vào tài khoản của bạn!', 'gold', 4200), 400);
    }
    this.ui.syncState(this.fsm.state, this.fsm.paused, this.save, this.timeWeather, this.mp, this.voice);
    this.ui.updateVoiceHUD(this.voice.getState());
    this._pushStatusHUD();
    requestAnimationFrame((t) => this._loop(t));
  }

  getActiveZone() {
    return ZONES_BY_ID[this.save.currentZone] || ZONES[0];
  }

  getSpotMods() {
    return getSpotModifiers(this.save, this.save.currentZone);
  }

  getGearStats() {
    return this.gear;
  }

  /** Equipped items + zone bonuses + fatigue & durability modifiers. */
  _computeGear() {
    const base = getPlayerGearStats(this.save, this.save.currentZone);
    const m = this.angler.getModifiers();
    const dur = getDurabilityPenalty(this.save);
    return {
      ...base,
      rod: {
        ...base.rod,
        castRange: Math.min(1, base.rod.castRange * m.castMult),
        control: base.rod.control * (0.6 + 0.4 * m.perf) * dur.rodMult,
      },
      reel: {
        ...base.reel,
        reelPower: base.reel.reelPower * m.perf,
        coolRate: base.reel.coolRate * (0.7 + 0.3 * m.perf),
      },
      line: {
        ...base.line,
        strength: base.line.strength * dur.lineMult,
      },
      mods: m,
      durability: dur,
    };
  }

  /** Ensures equipped items are owned / in stock; falls back to free defaults. */
  _validateEquip() {
    const eq = this.save.equip;
    if (!this.save.owned.float) this.save.owned.float = [];
    if (!this.save.owned.tool) this.save.owned.tool = [];
    for (const cat of ['rod', 'reel', 'line', 'float', 'net', 'bait']) {
      const item = ITEMS_BY_ID[eq[cat]];
      let ok = Boolean(item);
      if (ok) {
        if (cat === 'bait' && item.kind === 'consumable') ok = (this.save.baitStock[item.id] || 0) > 0;
        else ok = isOwned(this.save, cat, item);
      }
      if (!ok) eq[cat] = DEFAULT_EQUIP[cat];
    }
    if (!ITEMS_BY_ID[eq.nest]) eq.nest = DEFAULT_EQUIP.nest;
  }

  getActiveWorldEvent() {
    if (this.mp?.isOnline() && this.mp.worldEvent && Date.now() < this.mp.worldEvent.endsAt) {
      return this.mp.worldEvent;
    }
    if (!this.localWorldEvent || Date.now() >= this.localWorldEvent.endsAt) {
      this.localWorldEvent = createWorldEvent(null, 480);
    }
    return this.localWorldEvent;
  }

  _bindFSMHooks() {
    this.fsm.subscribe(() => {
      if (this.fsm.is(GAME_STATES.MULTIPLAYER) && !this.mp.isOnline() && !this.mp.connecting) {
        this.mp.retryNow();
      }
      this.ui.syncState(this.fsm.state, this.fsm.paused, this.save, this.timeWeather, this.mp, this.voice);
      this.ui.updateVoiceHUD(this.voice.getState());
      this._pushStatusHUD();
    });

    this.fsm.onEnter(GAME_STATES.IDLE, ({ payload } = {}) => {
      if (payload?.fromOverlay) return;
      this.physics.resetToIdle();
      this.activeBiteCatch = null;
    });

    this.fsm.onEnter(GAME_STATES.WAITING, ({ payload } = {}) => {
      if (payload?.fromOverlay) return;
      this.physics.enterWaiting(
        this.getActiveZone(),
        this.getGearStats(),
        this.timeWeather.getWeatherMeta(),
        this.getSpotMods(),
        this.save.rigMode || 'mid',
        this.getActiveWorldEvent(),
        this.timeWeather.getPeriod()
      );
    });

    this.fsm.onEnter(GAME_STATES.RETRIEVING, ({ payload } = {}) => {
      if (payload?.fromOverlay) return;
      this.physics.enterRetrieving();
    });
  }

  _applyActiveZone(playToast = false) {
    const zone = this.getActiveZone();
    ensureLakeSpots(this.save, zone.id);
    const spotMods = this.getSpotMods();
    this.waterSim.setZone(zone);
    this.env.setZone(zone);
    this.sound.setZoneAmbient(zone.ambientType);
    this.physics.populateAmbientShadows(zone, this.timeWeather.getPeriod(), spotMods.shadowCount);
    this.gear = this._computeGear();
    if (this.mp?.isOnline()) {
      this.mp.sendChangeZone(zone.id, spotMods.activeSpot);
    }
    if (playToast) {
      this.ui.showToast(
        `Đã đến ${zone.name} · Ô #${spotMods.activeSpot}/${spotMods.spotCount} (${spotMods.tier.icon} ${spotMods.fishCount} cá)`,
        'normal',
        3200
      );
    }
  }

  _syncAuthoritativeLake(lake, assignedSpot = null, isWelcome = false) {
    if (!lake || !lake.zoneId) return;
    const st = ensureLakeSpots(this.save, lake.zoneId);
    if (Array.isArray(lake.counts) && lake.counts.length === st.spotCount) {
      st.counts = [...lake.counts];
      st.totalFish = lake.totalFish;
    }
    if (Number.isInteger(assignedSpot)) {
      st.activeSpot = assignedSpot;
    }
    if (lake.zoneId === this.save.currentZone && isWelcome) {
      const mods = this.getSpotMods();
      this.physics.populateAmbientShadows(this.getActiveZone(), this.timeWeather.getPeriod(), mods.shadowCount);
      this.ui.showToast(
        `🟢 Đã vào phòng ${this.mp.roomCode} · Ngồi Ô #${mods.activeSpot}/${mods.spotCount} (${mods.tier.icon} ${mods.fishCount} cá)`,
        'gold',
        3000
      );
    }
    if (this.fsm.is(GAME_STATES.SPOT_DRAW)) {
      this.ui.renderSpotLottery(this.save, this.mp);
    }
    if (this.fsm.is(GAME_STATES.MULTIPLAYER)) {
      this.ui.renderMultiplayer(this.mp, this.save, this.voice);
    }
    this.ui.updateHUD(this.save, this.timeWeather);
  }

  // =========================================================================
  // Multiplayer Room, Chat & Nickname Actions
  // =========================================================================
  focusLiveChat() {
    if (this.fsm.is(GAME_STATES.MENU) || this.fsm.paused || this.fsm.isOverlayOpen() || this.fsm.is(GAME_STATES.CATCH)) {
      return false;
    }
    return this.ui.focusHudChat();
  }

  sendRoomChat(text) {
    const clean = String(text || '').trim().slice(0, 160);
    if (!clean) return;
    if (!this.mp.isOnline()) {
      // Still show local speech bubble so player gets visual feedback + helpful online tip
      this.anglerRenderer.showSpeechBubble(clean);
      this.sound.playChatPop(true);
      this.ui.showToast('⚪ Chưa kết nối server — hãy chạy node server.mjs & mở http://localhost:3000 để chat với người khác.', 'warn', 3200);
      return;
    }
    this.mp.sendChat(clean);
  }

  changePlayerName(name) {
    const clean = name.trim().slice(0, 22);
    if (!clean) return;
    this.save.settings.playerName = clean;
    this._persistSave();
    this.mp.sendRename(clean);
    this.sound.playClick();
    this.ui.showToast(`✓ Đã đổi tên cần thủ thành "${clean}"`, 'gold', 2200);
    if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
  }

  switchMultiplayerRoom(code) {
    const clean = String(code || 'PUBLIC')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 14) || 'PUBLIC';
    this.sound.playClick();
    this.mp.switchRoom(clean, this.save.currentZone, this.getSpotMods().activeSpot);
    this.ui.showToast(`🌐 Đang chuyển sang phòng ${clean}...`, 'normal', 2200);
    if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
  }

  reconnectMultiplayer(customUrl) {
    this.sound.playClick();
    this.mp.retryNow(customUrl);
    this.ui.showToast('🔄 Đang thử kết nối máy chủ Multiplayer...', 'normal', 2000);
    if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
  }

  toggleVoiceMic() {
    this.sound.unlock();
    this.sound.playClick();
    this.voice.toggleMic();
  }

  toggleVoiceDeafen() {
    this.sound.unlock();
    this.sound.playClick();
    this.voice.toggleDeafen();
  }

  toggleMuteVoicePeer(peerId, peerName = '') {
    this.sound.playClick();
    const muted = this.voice.toggleMutePeer(peerId);
    this.ui.showToast(
      muted ? `🔇 Đã tắt tiếng Mic của ${peerName || 'người chơi'}` : `🔊 Đã bật lại tiếng của ${peerName || 'người chơi'}`,
      'normal',
      2200
    );
  }

  copyInviteLink() {
    const url = this.mp.getInviteUrl();
    if (!url) return;
    this.sound.playClick();
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => this.ui.showToast(`📋 Đã chép link mời phòng ${this.mp.roomCode}!`, 'gold', 2600))
        .catch(() => this.ui.showToast(`🔗 Link mời: ${url}`, 'normal', 4000));
    } else {
      this.ui.showToast(`🔗 Link mời: ${url}`, 'normal', 4000);
    }
  }

  // =========================================================================
  // Lake Spot Lottery ("Quay số chọn ô câu" — up to 20 spots, fixed lake fish)
  // =========================================================================
  spinSpotLottery() {
    const zoneId = this.save.currentZone;
    if (this.ui.spotLottery.isSpinning()) return;
    this.sound.unlock();
    if (this.mp.isOnline()) {
      // Authoritative server picks a strictly unoccupied peg 1..N!
      this.mp.sendSpotSpin();
      return;
    }
    const targetSpot = rollRandomSpot(this.save, zoneId, true);
    this.ui.spotLottery.startSpinAnimation(this.save, zoneId, targetSpot);
  }

  commitDrawnSpot(zoneId, spotNum, silent = false) {
    const mods = applyDrawnSpot(this.save, zoneId, spotNum);
    const zone = this.getActiveZone();
    // Refresh live underwater fish shadows immediately to reflect the new peg's density!
    if (zone.id === zoneId) {
      this.physics.populateAmbientShadows(zone, this.timeWeather.getPeriod(), mods.shadowCount);
    }
    this._persistSave();
    if (this.fsm.is(GAME_STATES.SPOT_DRAW)) {
      this.ui.renderSpotLottery(this.save, this.mp);
    }
    this.ui.updateHUD(this.save, this.timeWeather);
    if (!silent) {
      this.sound.playLotteryWin(mods.tier.id);
      this.ui.showToast(
        `🎰 Trúng Ô #${mods.activeSpot}/${mods.spotCount} — ${mods.tier.icon} ${mods.tier.label} (${mods.fishCount}/${mods.totalFish} con cá)!`,
        mods.tier.id === 'hot' || mods.tier.id === 'good' ? 'gold' : 'normal',
        3200
      );
    }
  }

  reshuffleActiveLakeFish() {
    if (this.ui.spotLottery.isSpinning()) return;
    const zone = this.getActiveZone();
    this.sound.unlock();
    this.sound.playSplash(0.5);
    if (this.mp.isOnline()) {
      this.mp.sendSpotReshuffle();
      return;
    }
    const mods = reshuffleLakeFish(this.save, zone.id);
    this.physics.populateAmbientShadows(zone, this.timeWeather.getPeriod(), mods.shadowCount);
    this._persistSave();
    if (this.fsm.is(GAME_STATES.SPOT_DRAW)) {
      this.ui.renderSpotLottery(this.save, this.mp);
    }
    this.ui.updateHUD(this.save, this.timeWeather);
    this.ui.showToast(
      `🌊 Đã xáo ngẫu nhiên đàn cá (tổng hồ giữ nguyên ${mods.totalFish} con)! Ô #${mods.activeSpot} hiện có ${mods.fishCount} con.`,
      'normal',
      3000
    );
  }

  _handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const layout = this.renderer.updateLayout(cssW, cssH);
    this.anglerRenderer.setLayout(layout);
    this.waterSim.resize(layout.waterW, layout.waterH);
    this.webgl3d.resize(cssW, cssH, dpr);
    this.ui?.syncHudLayout?.();
  }

  _persistSave() {
    writeSaveData(this.save);
  }

  _pushStatusHUD() {
    const gate = this.canStartFishing();
    const zone = this.getActiveZone();
    const atmosphere = this.timeWeather.getAtmosphere(zone);
    this.ui.updateStatusHUD({
      save: this.save,
      zone,
      gear: this.gear,
      mods: this.gear.mods,
      blockReason: gate.ok ? null : gate.reason,
      weatherId: this.timeWeather.weather,
      daylight: atmosphere.daylight,
    });
  }

  _refreshOpenShop() {
    if (this.fsm.is(GAME_STATES.SHOP)) this.ui.renderShop(this.save);
    if (this.fsm.is(GAME_STATES.INVENTORY)) this.ui.renderInventory(this.save);
    this.ui.updateHUD(this.save, this.timeWeather);
    this._pushStatusHUD();
  }

  // =========================================================================
  // Fishing gate: ticket + angler condition
  // =========================================================================
  canStartFishing() {
    const zone = this.getActiveZone();
    if (!canFish(this.save, zone)) {
      const fee = getFee(zone);
      if (this.save.settings.autoRenew && this.save.coins >= fee) {
        // Will auto-renew 1 hour cleanly when the player casts
        const block = this.angler.getBlockReason();
        if (block) return { ok: false, reason: block };
        return { ok: true, willAutoRenew: true };
      }
      if (this.save.coins < fee) {
        return {
          ok: false,
          reason: `⏱ Hết giờ câu & không đủ xu (${fee} xu/g)! Mở Bản đồ (M) để về Hồ Tĩnh miễn phí.`,
        };
      }
      return {
        ok: false,
        reason: `⏱ Hết giờ câu tại ${zone.name}! Mở Bản đồ (M) để mua vé (${fee} xu/giờ).`,
      };
    }
    const block = this.angler.getBlockReason();
    if (block) return { ok: false, reason: block };
    return { ok: true };
  }

  _gateToast(message) {
    const now = performance.now();
    if (now - this.lastGateToastAt < 1800) return;
    this.lastGateToastAt = now;
    this.ui.showToast(message, 'warn', 3200);
  }

  // =========================================================================
  // UI & Flow Actions
  // =========================================================================
  startGame() {
    this.sound.unlock();
    this.sound.playClick();
    this.fsm.setPaused(false);
    this.fsm.transition(GAME_STATES.IDLE);
  }

  backToMenu() {
    this.sound.playClick();
    this.fsm.setPaused(false);
    this.physics.resetToIdle();
    this.fsm.transition(GAME_STATES.MENU);
    this._persistSave();
  }

  toggleOverlay(overlayState) {
    if (this.fsm.is(GAME_STATES.MENU)) return;
    this.sound.unlock();
    this.sound.playClick();
    if (this.fsm.paused) this.fsm.setPaused(false);

    if (this.fsm.is(overlayState)) {
      this.fsm.closeOverlay();
    } else if (!this.fsm.is(GAME_STATES.CATCH)) {
      this.input.clearHeldInputs();
      this.fsm.transition(overlayState);
    }
  }

  closeOverlay() {
    this.sound.playClick();
    this.fsm.closeOverlay();
  }

  togglePause() {
    if (this.fsm.is(GAME_STATES.MENU)) return;
    this.sound.unlock();
    this.sound.playClick();
    this.input.clearHeldInputs();
    this.fsm.togglePause();
  }

  handlePauseOrEscape() {
    if (this.fsm.is(GAME_STATES.MENU)) return;
    if (this.ui.isHudMenuOpen()) {
      this.sound.playClick();
      this.ui.closeHudMenu();
      return;
    }
    if (this.ui.isZoneDetailOpen()) {
      this.sound.playClick();
      this.ui.closeZoneDetail();
      return;
    }
    if (this.fsm.isOverlayOpen()) {
      this.closeOverlay();
    } else if (this.fsm.is(GAME_STATES.CATCH)) {
      this.dismissCatchModal();
    } else {
      this.togglePause();
    }
  }

  getCameraMode() {
    const m = this.save.settings.cameraMode;
    return m === 'first' ? 'first' : m === 'angled' ? 'angled' : 'third';
  }

  setCameraMode(mode) {
    if (this.fsm.is(GAME_STATES.MENU)) return;
    const next = mode === 'first' ? 'first' : mode === 'angled' ? 'angled' : 'third';
    if (this.save.settings.cameraMode === next) {
      if (next === 'angled' && this.webgl3d.isOrbited()) {
        this.resetCameraOrbit(true);
      }
      return;
    }
    this.save.settings.cameraMode = next;
    this.sound.unlock();
    this.sound.playClick();
    this.ui.updateHUD(this.save, this.timeWeather);
    this.ui.updateContextHint(this.fsm.state, false);
    this._persistSave();
    const toastMsg =
      next === 'first'
        ? '👁 Góc nhìn 1 (Nhập vai) — Mũi tên di chuyển · Chuột chỉnh cần'
        : next === 'angled'
        ? '🎥 Góc nhìn 90° — Kéo chuột phải / chuột giữa (hoặc Alt+kéo) để xoay 360° · Lăn chuột thu phóng'
        : '👁 Góc nhìn 3 (Sau lưng) — Mũi tên di chuyển · Chuột chỉnh cần';
    this.ui.showToast(toastMsg, 'normal', 2800);
  }

  canOrbitCamera() {
    return (
      this.getCameraMode() === 'angled' &&
      !this.fsm.isSimulationPaused() &&
      !this.fsm.is(GAME_STATES.MENU) &&
      !this.fsm.is(GAME_STATES.CATCH)
    );
  }

  handleOrbitDrag(dx, dy) {
    if (!this.canOrbitCamera()) return;
    this.webgl3d.orbitBy(dx * 0.0068, dy * 0.0046);
    this.ui.updateOrbitIndicator();
  }

  handleOrbitZoom(deltaY) {
    if (!this.canOrbitCamera()) return;
    const step = Math.sign(deltaY) * Math.min(0.14, Math.max(0.05, Math.abs(deltaY) * 0.001));
    this.webgl3d.zoomBy(step);
    this.ui.updateOrbitIndicator();
  }

  resetCameraOrbit(showToast = false) {
    if (!this.webgl3d.isOrbited()) return;
    this.webgl3d.resetOrbit();
    this.sound.unlock();
    this.sound.playClick();
    this.ui.updateOrbitIndicator();
    if (showToast) {
      this.ui.showToast('🧭 Đã đặt lại Góc nhìn 90° về mặc định!', 'normal', 2000);
    }
  }

  toggleCamera() {
    const order = ['third', 'first', 'angled'];
    const cur = this.getCameraMode();
    const next = order[(order.indexOf(cur) + 1) % order.length];
    this.setCameraMode(next);
  }

  toggleMute() {
    this.sound.unlock();
    this.save.settings.muted = !this.save.settings.muted;
    this.sound.setMuted(this.save.settings.muted);
    this.ui.updateHUD(this.save, this.timeWeather);
    this._persistSave();
  }

  setVolume(val) {
    this.save.settings.volume = val;
    if (val > 0 && this.save.settings.muted) {
      this.save.settings.muted = false;
      this.sound.setMuted(false);
    }
    this.sound.setVolume(val);
    this.ui.updateHUD(this.save, this.timeWeather);
    this._persistSave();
  }

  setAutoRenew(flag) {
    this.save.settings.autoRenew = Boolean(flag);
    this._persistSave();
    this._pushStatusHUD();
  }

  requestRetrieve() {
    if (this.fsm.isSimulationPaused()) return;
    if (this.fsm.is(GAME_STATES.WAITING)) {
      this.sound.playClick();
      this.fsm.transition(GAME_STATES.RETRIEVING);
    }
  }

  dismissCatchModal() {
    if (!this.fsm.is(GAME_STATES.CATCH)) return;
    if (this.pendingCatchDecision) {
      // Pressing Space/Esc on a live fish catch defaults smoothly to Selling immediately!
      this.resolveCatchDecision('sell');
      return;
    }
    this.sound.playClick();
    this.input.clearHeldInputs();
    this.fsm.transition(GAME_STATES.RETRIEVING);
  }

  /**
   * Resolves player's choice on the Catch Card: Sell immediately, Store in Keepnet,
   * Display in Personal Aquarium, or Catch & Release (+35% bonus XP & replenish lake spot!).
   */
  resolveCatchDecision(choice) {
    if (!this.fsm.is(GAME_STATES.CATCH)) return;
    const pending = this.pendingCatchDecision;
    if (!pending) {
      this.dismissCatchModal();
      return;
    }
    const { catchResult } = pending;
    const marketSeed = this.mp?.world?.marketSeed || 1;
    const timeHours = this.timeWeather.hours;

    if (choice === 'keep') {
      const res = addCatchToKeepnet(this.save, catchResult);
      if (!res.ok) {
        this.ui.showToast(res.reason, 'warn', 3000);
        return;
      }
      this.sound.playClick();
      this.ui.showToast(`🧺 Đã cho ${catchResult.fish.name} vào Rọng cá (${this.save.keepnet.length}/12)!`, 'gold', 2600);
    } else if (choice === 'aquarium') {
      const res = addFishToAquarium(this.save, catchResult);
      if (!res.ok) {
        this.ui.showToast(res.reason, 'warn', 3000);
        return;
      }
      this.sound.playLevelUp();
      this.mp?.sendAquariumSync(this.save.aquarium);
      this.ui.showToast(`🐠 Đã đưa ${catchResult.fish.name} vào Bể cá trưng bày!`, 'gold', 2800);
    } else if (choice === 'release') {
      const bonusXp = Math.max(5, Math.round(catchResult.valueXp * 0.35));
      const lv = grantExperience(this.save, bonusXp);
      this.save.stats.totalReleased = (this.save.stats.totalReleased || 0) + 1;
      if (this.mp?.isOnline()) {
        this.mp.sendReleaseFish(catchResult.fish.name);
      }
      this._advanceAndNotifyQuests('release');
      this._checkTitleUnlocks();
      this.sound.playSplash(0.65);
      if (lv.leveledUp) setTimeout(() => this.sound.playLevelUp(), 360);
      this.ui.showToast(`🌊 Đã thả ${catchResult.fish.name} về hồ (+${bonusXp} XP thưởng sinh thái)!`, 'gold', 2800);
    } else {
      // Sell immediately at live Fish Market rate!
      const quote = getMarketPrice(catchResult, this.save, timeHours, marketSeed);
      this.save.coins += quote.price;
      this.save.stats.totalCoinsEarned = (this.save.stats.totalCoinsEarned || 0) + quote.price;
      this._checkTitleUnlocks();
      this.sound.playPurchase();
      const trend = quote.pct > 0 ? ` (Chợ tăng +${quote.pct}%)` : '';
      this.ui.showToast(`🪙 Đã bán ${catchResult.fish.name} nhận +${quote.price} xu${trend}!`, 'gold', 2400);
    }

    this.pendingCatchDecision = null;
    this._persistSave();
    this.ui.updateHUD(this.save, this.timeWeather);
    this.input.clearHeldInputs();
    this.fsm.transition(GAME_STATES.RETRIEVING);
  }

  // =========================================================================
  // Rig Depth / Lure, Durability Repair, Hub (Market/Quests/Aquarium/Skills),
  // Room Tournaments, Spot Swaps, Gifts, Headlamp, D-Pad & Save Backup/Sync
  // =========================================================================
  cycleRigMode() {
    if (this.fsm.is(GAME_STATES.MENU)) return;
    const idx = RIG_MODES.findIndex((r) => r.id === (this.save.rigMode || 'mid'));
    const next = RIG_MODES[(idx + 1) % RIG_MODES.length];
    this.save.rigMode = next.id;
    this.sound.unlock();
    this.sound.playClick();
    this._persistSave();
    this._pushStatusHUD();
    this.ui.showToast(`${next.short} — ${next.desc}`, 'normal', 2600);
  }

  repairEquippedGear() {
    const res = repairGear(this.save);
    if (!res.ok) {
      this.ui.showToast(res.reason, 'warn', 2400);
      return;
    }
    this.sound.playPurchase();
    this.gear = this._computeGear();
    this._persistSave();
    this._refreshOpenShop();
    this.ui.showToast(`🔧 Đã bảo dưỡng cần & thay dây mới 100% (−${res.cost} xu)!`, 'gold', 2600);
  }

  sellOneKeepnetFish(uid) {
    const res = sellKeepnetItem(this.save, uid, this.timeWeather.hours, this.mp?.world?.marketSeed || 1);
    if (!res.ok) return;
    this.sound.playPurchase();
    this._advanceAndNotifyQuests('market_sell');
    this._checkTitleUnlocks();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
    this.ui.updateHUD(this.save, this.timeWeather);
    this.ui.showToast(`🪙 Đã bán ${res.entry.name} nhận +${res.coins} xu!`, 'gold', 2200);
  }

  sellAllKeepnetFish() {
    const res = sellAllKeepnet(this.save, this.timeWeather.hours, this.mp?.world?.marketSeed || 1);
    if (res.count <= 0) return;
    this.sound.playPurchase();
    this._advanceAndNotifyQuests('market_sell');
    this._checkTitleUnlocks();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
    this.ui.updateHUD(this.save, this.timeWeather);
    this.ui.showToast(`🪙 Đã bán ${res.count} con cá trong rọng (+${res.coins} xu)!`, 'gold', 2800);
  }

  moveKeepnetFishToAquarium(uid) {
    const res = moveKeepnetToAquarium(this.save, uid);
    if (!res.ok) {
      this.ui.showToast(res.reason, 'warn', 2600);
      return;
    }
    this.sound.playLevelUp();
    this.mp?.sendAquariumSync(this.save.aquarium);
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
    this.ui.showToast(`🐠 Đã chuyển ${res.entry.name} vào Bể cá trưng bày!`, 'gold', 2400);
  }

  sellAquariumSpecimen(uid) {
    const res = sellAquariumItem(this.save, uid, this.timeWeather.hours, this.mp?.world?.marketSeed || 1);
    if (!res.ok) return;
    this.sound.playPurchase();
    this._advanceAndNotifyQuests('market_sell');
    this._checkTitleUnlocks();
    this._checkAchievements();
    this.mp?.sendAquariumSync(this.save.aquarium);
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
    this.ui.updateHUD(this.save, this.timeWeather);
    this.ui.showToast(`🪙 Đã bán ${res.entry.name} từ Bể cá nhận +${res.coins} xu!`, 'gold', 2400);
  }

  eatAquariumSpecimen(uid) {
    const res = eatFishFromAquarium(this.save, uid);
    if (!res.ok) {
      this.ui.showToast(res.reason, 'warn', 2600);
      return;
    }
    this.physics.campfireTimer = 6.0;
    this.sound.playCampfireSizzle();
    this.gear = this._computeGear();
    this._checkAchievements();
    this.mp?.sendAquariumSync(this.save.aquarium);
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
    this._pushStatusHUD();
    this.ui.showToast(`🔥 Đã nướng ăn ${res.entry.name} từ Bể cá! (🍙+${res.hungerGain} · ⚡+${res.energyGain})`, 'gold', 3000);
  }

  removeAquariumSpecimen(uid) {
    if (!removeFishFromAquarium(this.save, uid)) return;
    this.sound.playClick();
    this.mp?.sendAquariumSync(this.save.aquarium);
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
    this.ui.showToast('🌊 Đã thả cá ra khỏi Bể trưng bày.', 'normal', 2000);
  }

  claimDailyQuest(questId) {
    const res = claimQuestReward(this.save, questId);
    if (!res.ok) return;
    const lv = grantExperience(this.save, res.quest.rewardXp);
    this.sound.playLevelUp();
    this._checkTitleUnlocks();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
    this.ui.updateHUD(this.save, this.timeWeather);
    this._pushStatusHUD();
    this.ui.showToast(
      `🎁 Hoàn thành "${res.quest.title}": +${res.quest.rewardCoins} xu, +${res.quest.rewardXp} XP!${lv.leveledUp ? ` 🎉 Lên Cấp ${lv.newLevel}!` : ''}`,
      'gold',
      3400
    );
  }

  rerollContracts() {
    const res = rerollDailyQuests(this.save);
    if (!res.ok) {
      this.ui.showToast(res.reason, 'warn', 2600);
      return;
    }
    this.sound.playClick();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
    this.ui.showToast('📜 Đã nhận 3 hợp đồng câu cá mới!', 'gold', 2400);
  }

  upgradeAnglerSkill(branchId) {
    const res = upgradeSkill(this.save, branchId);
    if (!res.ok) {
      this.ui.showToast(res.reason, 'warn', 2400);
      return;
    }
    this.sound.playPurchase();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
    this.ui.showToast(`⭐ Đã nâng kỹ năng lên Cấp ${res.level}!`, 'gold', 2400);
  }

  equipAnglerTitle(titleId) {
    if (!this.save.unlockedTitles?.includes(titleId) || !TITLES_BY_ID[titleId]) return;
    this.save.activeTitle = titleId;
    this.sound.playClick();
    this.mp?.sendSetTitle(getActiveTitleLabel(this.save));
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
    this.ui.showToast(`🏅 Đã đeo danh hiệu: ${TITLES_BY_ID[titleId].label}`, 'gold', 2400);
  }

  _advanceAndNotifyQuests(eventType, payload = {}) {
    const doneList = advanceQuests(this.save, eventType, payload);
    for (const q of doneList) {
      this.ui.showToast(`📜 Xong nhiệm vụ "${q.title}"! Mở Trung tâm (H) để nhận thưởng!`, 'gold', 3400);
    }
  }

  _checkTitleUnlocks() {
    const newly = syncUnlockedTitles(this.save);
    for (const t of newly) {
      this.ui.showToast(`🏅 Mở khóa Danh hiệu mới: ${t.label}!`, 'gold', 3600);
    }
  }

  _checkAchievements() {
    const newly = syncAchievements(this.save);
    for (const ach of newly) {
      this.sound.playLevelUp();
      this.ui.showToast(`🏅 Đạt Thành tựu "${ach.title}"! Mở Trung tâm (H) để nhận +${ach.rewardCoins} xu!`, 'gold', 4200);
    }
  }

  toggleSonar() {
    if (this.fsm.is(GAME_STATES.MENU)) return;
    this.save.settings.sonarOpen = !this.save.settings.sonarOpen;
    this.sound.unlock();
    if (this.save.settings.sonarOpen) this.sound.playSonarPing();
    else this.sound.playClick();
    this._persistSave();
    this.ui.syncState(this.fsm.state, this.fsm.paused, this.save, this.timeWeather, this.mp, this.voice);
  }

  handleStandRodAction() {
    if (this.fsm.is(GAME_STATES.MENU) || this.fsm.paused || this.fsm.isOverlayOpen() || this.fsm.is(GAME_STATES.CATCH)) return;
    this.sound.unlock();
    if (!this.gear.hasRodStand) {
      this.ui.showToast('🔔 Cần mua "Giá Gác Cần Đôi" (1,200 xu) trong Cửa hàng (B › 🔔 Đồ nghề) để câu 2 cần cùng lúc!', 'warn', 3400);
      this.ui.shopTab = 'tool';
      this.toggleOverlay(GAME_STATES.SHOP);
      return;
    }
    const sr = this.physics.standRod;
    if (sr.active && sr.state === 'BITE') {
      if (this.fsm.is(GAME_STATES.REELING)) {
        this.ui.showToast('⚠️ Hãy kéo xong con cá hiện tại trước khi giật Cần 2!', 'warn', 2200);
        return;
      }
      this.sound.playHookset();
      const hooked = this.physics.hookStandRod(this.getGearStats(), this.waterSim);
      if (hooked) {
        this.activeBiteCatch = hooked;
        if (hooked.isBoss) this.sound.playBossAlert();
        this.fsm.transition(GAME_STATES.REELING);
      }
      return;
    }
    if (sr.active) {
      this.physics.retrieveStandRod();
      this.sound.playClick();
      this.ui.showToast('🔔 Đã thu Cần phụ trên Giá gác cần.', 'normal', 1800);
      return;
    }
    const gate = this.canStartFishing();
    if (!gate.ok) {
      this._gateToast(gate.reason);
      return;
    }
    this.sound.playCast(0.65);
    this._consumeBaitOnCast();
    this.physics.deployStandRod(
      this.physics.aim.wx,
      this.physics.aim.wy,
      this.getActiveZone(),
      this.getGearStats(),
      this.timeWeather.getWeatherMeta(),
      this.getSpotMods(),
      this.save.rigMode || 'mid',
      this.waterSim,
      this.getActiveWorldEvent()
    );
  }

  openCampfireTab() {
    if (this.fsm.is(GAME_STATES.MENU)) return;
    this.sound.unlock();
    this.sound.playClick();
    this.ui.hub.openTab('craft');
    if (this.fsm.paused) this.fsm.setPaused(false);
    if (!this.fsm.is(GAME_STATES.HUB)) this.fsm.transition(GAME_STATES.HUB);
    else this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
  }

  grillKeepnetFish(uid) {
    const res = grillFishFromKeepnet(this.save, uid);
    if (!res.ok) {
      this.ui.showToast(res.reason, 'warn', 2600);
      return;
    }
    this.physics.campfireTimer = 6.0;
    this.sound.playCampfireSizzle();
    this.gear = this._computeGear();
    this._checkAchievements();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
    this._pushStatusHUD();
    this.ui.showToast(`🔥 Đã nướng ${res.entry.name} bên bếp lửa! (🍙+${res.hungerGain} · ⚡+${res.energyGain})`, 'gold', 3000);
  }

  craftSpecialBait(recipeId) {
    const res = craftBaitRecipe(this.save, recipeId);
    if (!res.ok) {
      this.ui.showToast(res.reason, 'warn', 2800);
      return;
    }
    this.physics.campfireTimer = 5.0;
    const outId = res.recipe.outputId || res.recipe.outputBaitId;
    if (res.recipe.outputKind === 'nest') {
      this.save.equip.nest = outId;
    } else {
      this.save.equip.bait = outId;
    }
    this.sound.playCampfireSizzle();
    this.gear = this._computeGear();
    this._checkAchievements();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
    this._pushStatusHUD();
    this.ui.showToast(`🧪 Pha chế & trang bị ngay: ${res.recipe.name}!`, 'gold', 3000);
  }

  claimPlayerAchievement(achId) {
    const res = claimAchievement(this.save, achId);
    if (!res.ok) return;
    this.sound.playTreasureFanfare();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
    this.ui.updateHUD(this.save, this.timeWeather);
    this.ui.showToast(
      `🏅 Nhận thưởng "${res.achievement.title}": +${res.achievement.rewardCoins} xu${res.skin ? ` & ✨ Mở khóa ${res.skin.name}!` : '!'}`,
      'gold',
      3800
    );
  }

  equipRodSkin(skinId) {
    if (!this.save.unlockedRodSkins?.includes(skinId) || !ROD_SKIN_BY_ID[skinId]) return;
    this.save.activeRodSkin = skinId;
    this.sound.playClick();
    this._persistSave();
    this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1, this.mp?.bossFirstKills || {});
    this.ui.showToast(`✨ Đã trang bị Skin cần: ${ROD_SKIN_BY_ID[skinId].name}!`, 'gold', 2600);
  }

  triggerWorldEvent() {
    this.sound.unlock();
    this.sound.playTreasureFanfare();
    if (this.mp?.isOnline()) {
      this.mp.sendEventTrigger(this.save.currentZone);
    } else {
      this.localWorldEvent = createWorldEvent(this.save.currentZone, 480);
      this.ui.updateEventBanner(this.localWorldEvent, false, false);
      this.ui.showToast(`${this.localWorldEvent.icon} Đã kích hoạt: ${this.localWorldEvent.title}!`, 'gold', 3400);
      if (this.fsm.is(GAME_STATES.MULTIPLAYER)) this.ui.renderMultiplayer(this.mp, this.save, this.voice);
    }
  }

  jumpToEventLake() {
    const ev = this.getActiveWorldEvent();
    if (!ev) return;
    if (ev.zoneId !== this.save.currentZone) {
      this.selectZone(ev.zoneId);
    } else {
      this.ui.showToast(`${ev.icon} Bạn đang ở ngay hồ Sự kiện! Quăng phao vào vòng sáng vàng trên mặt nước!`, 'gold', 3000);
    }
  }

  requestCoopHelp() {
    if (!this.mp?.isOnline() || !this.fsm.is(GAME_STATES.REELING) || !this.physics.fight.active) return;
    const now = performance.now();
    if (now - this.lastCoopHelpSentAt < 6000) return;
    this.lastCoopHelpSentAt = now;
    const cr = this.physics.fight.catchResult;
    this.sound.playBossAlert();
    this.mp.sendCoopHelpRequest({
      fishName: cr?.fish?.name || 'Cá khổng lồ',
      weightKg: cr?.weightKg || 5,
      isBoss: Boolean(cr?.isBoss),
    });
    this.ui.showToast('🆘 Đã phát tín hiệu kêu gọi đồng đội cùng hồ chạy tới phụ kéo!', 'gold', 3000);
  }

  assistCoopFriend() {
    const alert = this.mp?.pendingCoopAlert;
    this.ui.showCoopAlert(null);
    if (!alert || !this.mp?.isOnline()) return;
    this.sound.playNetScoop(true);
    this.mp.sendCoopAssist(alert.fromId);
    this.ui.showToast(`🤝 Đã chạy tới phụ kéo cá cho ${alert.fromName}! Chờ cá lên bờ để nhận thưởng chung!`, 'gold', 3200);
  }

  dismissCoopAlert() {
    if (this.mp) this.mp.pendingCoopAlert = null;
    this.ui.showCoopAlert(null);
  }

  postRoomTrade(itemKey, askCoins) {
    if (!this.mp?.isOnline()) return;
    const [cat, id] = String(itemKey || '').split(':');
    if (!cat || !id) return;
    let payload = null;
    if (cat === 'fish') {
      const idx = (this.save.keepnet || []).findIndex((f) => f.uid === id);
      if (idx < 0) return;
      const [fishEntry] = this.save.keepnet.splice(idx, 1);
      payload = { itemKind: 'fish', itemId: fishEntry.fishId, itemName: `${fishEntry.name} (${fishEntry.weightKg}kg)`, qty: 1, askCoins, fishEntry };
    } else {
      const map = cat === 'bait' ? this.save.baitStock : cat === 'nest' ? this.save.nestStock : this.save.foodStock;
      if (!map || (map[id] || 0) <= 0 || !ITEMS_BY_ID[id]) return;
      map[id] -= 1;
      if (map[id] <= 0) delete map[id];
      payload = { itemKind: cat, itemId: id, itemName: ITEMS_BY_ID[id].name, qty: 1, askCoins };
    }
    this.sound.playClick();
    this._persistSave();
    this._pushStatusHUD();
    this.mp.sendTradePost(payload);
    this.ui.renderMultiplayer(this.mp, this.save, this.voice);
    this.ui.showToast(`📤 Đã đăng bán ${payload.itemName} giá ${askCoins} xu lên Chợ phòng!`, 'gold', 2600);
  }

  cancelRoomTrade(tradeId) {
    if (!this.mp?.isOnline()) return;
    this.sound.playClick();
    this.mp.sendTradeCancel(tradeId);
  }

  acceptRoomTrade(listing) {
    if (!this.mp?.isOnline() || !listing) return;
    if (this.save.coins < listing.askCoins) {
      this.ui.showToast('Không đủ xu để mua món này!', 'warn', 2200);
      return;
    }
    this.sound.playClick();
    this.mp.sendTradeAccept(listing.id);
  }

  _restoreListingToSave(listing) {
    if (!listing) return;
    if (listing.itemKind === 'fish' && listing.fishEntry) {
      if (!Array.isArray(this.save.keepnet)) this.save.keepnet = [];
      this.save.keepnet.push(listing.fishEntry);
    } else if (listing.itemKind === 'nest') {
      this.save.nestStock[listing.itemId] = (this.save.nestStock[listing.itemId] || 0) + (listing.qty || 1);
    } else if (listing.itemKind === 'food') {
      this.save.foodStock[listing.itemId] = (this.save.foodStock[listing.itemId] || 0) + (listing.qty || 1);
    } else if (listing.itemId) {
      this.save.baitStock[listing.itemId] = (this.save.baitStock[listing.itemId] || 0) + (listing.qty || 1);
    }
  }

  startRoomTournament({ mode, durationMin }) {
    if (!this.mp.isOnline()) {
      this.ui.showToast('⚪ Cần kết nối máy chủ Multiplayer để mở Giải đấu!', 'warn', 2600);
      return;
    }
    this.sound.playClick();
    this.mp.sendTournamentStart({ mode, durationMin });
  }

  requestSpotSwap(targetId, targetName, targetSpot) {
    if (!this.mp.isOnline()) return;
    this.sound.playClick();
    this.mp.sendSwapRequest(targetId);
    this.ui.showToast(`🔄 Đã gửi lời mời đổi Ô #${targetSpot} tới ${targetName}...`, 'normal', 2600);
  }

  respondSpotSwap(accept) {
    const offer = this.mp.pendingSwapOffer;
    this.mp.pendingSwapOffer = null;
    this.ui.showSwapOffer(null);
    this.sound.playClick();
    if (accept && offer) {
      this.mp.sendSwapAccept(offer.fromId);
      this.ui.showToast(`🔄 Đã đồng ý đổi ô câu với ${offer.fromName}!`, 'gold', 2600);
    }
  }

  sendRoomGift(targetId, targetName) {
    if (!this.mp.isOnline()) return;
    // Pick 1 spare item from bait / nest / food stock to gift!
    let gift = null;
    for (const [catId, stock] of [
      ['bait', this.save.baitStock],
      ['nest', this.save.nestStock],
      ['food', this.save.foodStock],
    ]) {
      const id = Object.keys(stock || {}).find((k) => stock[k] > 0 && ITEMS_BY_ID[k]);
      if (id) {
        stock[id] -= 1;
        if (stock[id] <= 0) delete stock[id];
        gift = { catId, itemId: id, itemName: ITEMS_BY_ID[id].name };
        break;
      }
    }
    if (!gift) {
      this.ui.showToast('🎁 Bạn không còn mồi / ổ thính / đồ ăn dư để tặng! Mua thêm ở Cửa hàng (B).', 'warn', 2800);
      return;
    }
    this.sound.playPurchase();
    this.mp.sendGift({ to: targetId, ...gift });
    this._persistSave();
    this._pushStatusHUD();
    this.ui.showToast(`🎁 Đã tặng 1 × ${gift.itemName} cho ${targetName}!`, 'gold', 2600);
  }

  viewFriendAquarium(targetId, targetName) {
    if (!this.mp.isOnline()) return;
    this.sound.playClick();
    this.mp.sendRequestAquarium(targetId);
    this.ui.showToast(`🐠 Đang mở Bể cá trưng bày của ${targetName}...`, 'normal', 2000);
  }

  openOwnAquarium() {
    this.sound.playClick();
    this.ui.hub.openTab('aquarium', null);
    if (!this.fsm.is(GAME_STATES.HUB)) this.fsm.transition(GAME_STATES.HUB);
    else this.ui.renderHub(this.save, this.timeWeather, this.mp?.world?.marketSeed || 1);
  }

  applyEnvironmentPreset(presetId) {
    const p = this.timeWeather.applyPreset(presetId, this.save.world);
    if (!p) return;
    this.sound.unlock();
    this.sound.playClick();
    if (presetId === 'storm') {
      this.env.triggerLightningSoon(1.1);
    } else if (presetId === 'night') {
      this.save.settings.headlamp = true;
      this.save.settings.cameraMode = 'first';
    }
    if (this.mp?.isOnline()) {
      this.mp.sendWorldSet({ timeHours: p.timeHours, weather: p.weather, label: p.label });
    }
    this._persistSave();
    this.ui.updateHUD(this.save, this.timeWeather);
    if (this.fsm.paused) this.fsm.setPaused(false);
    this.ui.showToast(
      presetId === 'night'
        ? `${p.label} — Đã bật Góc 1 & Đèn pin đội đầu (K)!`
        : `${p.label}${this.mp?.isOnline() ? ' (đã đồng bộ cả phòng!)' : ''}`,
      'gold',
      3000
    );
  }

  setHeadlamp(flag, autoSwitchToFirstPerson = false) {
    this.save.settings.headlamp = Boolean(flag);
    if (autoSwitchToFirstPerson && this.save.settings.headlamp && this.save.settings.cameraMode !== 'first') {
      this.save.settings.cameraMode = 'first';
    }
    this.sound.playClick();
    this._persistSave();
    this.ui.updateHUD(this.save, this.timeWeather);
    this.ui.showToast(
      this.save.settings.headlamp
        ? '🔦 Đã bật Đèn pin đội đầu (Góc nhìn 1 — chiếu theo hướng ngắm)!'
        : '🔦 Đã tắt Đèn pin đội đầu',
      'normal',
      2400
    );
  }

  setTouchDpad(flag) {
    this.save.settings.touchDpad = Boolean(flag);
    this.sound.playClick();
    this._persistSave();
    this.ui.syncState(this.fsm.state, this.fsm.paused, this.save, this.timeWeather, this.mp, this.voice);
  }

  exportBackupSave() {
    const code = exportSaveCode(this.save);
    if (this.ui.el.saveCodeInput) this.ui.el.saveCodeInput.value = code;
    this.sound.playClick();
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(code)
        .then(() => this.ui.showToast('📋 Đã xuất & sao chép mã sao lưu vào bộ nhớ tạm!', 'gold', 3000))
        .catch(() => this.ui.showToast('📋 Đã xuất mã sao lưu vào ô nhập liệu!', 'gold', 3000));
    } else {
      this.ui.showToast('📋 Đã xuất mã sao lưu vào ô nhập liệu!', 'gold', 3000);
    }
  }

  importBackupSave(code) {
    const res = importSaveCode(code);
    if (!res.ok) {
      this.ui.showToast(`⚠️ ${res.reason}`, 'warn', 3200);
      return;
    }
    this._applyLoadedSave(res.save, '📥 Đã khôi phục toàn bộ tiến trình từ mã sao lưu!');
  }

  async pushCloudSave(rawCode) {
    const key = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (key.length < 3) {
      this.ui.showToast('⚠️ Nhập mã tài khoản ít nhất 3 ký tự (VD: CANTHU88)!', 'warn', 2800);
      return;
    }
    try {
      const origin = this._getApiBaseUrl();
      const resp = await fetch(`${origin}/api/save/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.save),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) throw new Error(data.reason || 'Lỗi máy chủ');
      this.sound.playPurchase();
      this.ui.showToast(`☁️ Đã lưu tiến trình lên Server với mã "${key}"!`, 'gold', 3200);
    } catch (err) {
      this.ui.showToast(`⚠️ Không thể lưu lên Server (${err.message || 'hãy chạy node server.mjs'}).`, 'warn', 3400);
    }
  }

  async pullCloudSave(rawCode) {
    const key = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (key.length < 3) {
      this.ui.showToast('⚠️ Nhập mã tài khoản Server cần tải!', 'warn', 2800);
      return;
    }
    try {
      const origin = this._getApiBaseUrl();
      const resp = await fetch(`${origin}/api/save/${encodeURIComponent(key)}`);
      const data = await resp.json();
      if (!resp.ok || !data.ok || !data.save) throw new Error(data.reason || 'Không tìm thấy bản lưu');
      const res = importSaveCode(JSON.stringify(data.save));
      if (!res.ok) throw new Error(res.reason);
      this._applyLoadedSave(res.save, `☁️ Đã tải thành công tiến trình mã "${key}" từ Server!`);
    } catch (err) {
      this.ui.showToast(`⚠️ Không thể tải từ Server (${err.message || 'chưa có dữ liệu'}).`, 'warn', 3400);
    }
  }

  _getApiBaseUrl() {
    if (typeof window !== 'undefined' && (window.location?.protocol === 'http:' || window.location?.protocol === 'https:')) {
      return window.location.origin;
    }
    return 'http://localhost:3000';
  }

  _applyLoadedSave(nextSave, toastMsg) {
    this.save = nextSave;
    this.angler = new AnglerStatus(this.save);
    this.timeWeather = new TimeWeatherSystem(this.save.world);
    this.sound.setMuted(this.save.settings.muted);
    this.sound.setVolume(this.save.settings.volume);
    ensureDailyQuests(this.save);
    syncUnlockedTitles(this.save);
    this._validateEquip();
    this.gear = this._computeGear();
    this._applyActiveZone(false);
    this.sound.playLevelUp();
    this.ui.syncState(this.fsm.state, this.fsm.paused, this.save, this.timeWeather, this.mp, this.voice);
    this._pushStatusHUD();
    this.ui.showToast(toastMsg, 'gold', 3400);
  }

  // =========================================================================
  // Shop: equipment, bait, nests, food
  // =========================================================================
  shopBuy(catId, itemId) {
    const tab = SHOP_TABS.find((t) => t.id === catId);
    const item = ITEMS_BY_ID[itemId];
    if (!tab || !item) return;
    const s = this.save;
    if (s.coins < item.cost) {
      this.ui.showToast('Không đủ xu!', 'warn');
      return;
    }

    if (tab.mode === 'tool') {
      if (isOwned(s, catId, item)) return;
      s.coins -= item.cost;
      if (!s.owned.tool) s.owned.tool = [];
      s.owned.tool.push(item.id);
      this.ui.showToast(`🔔 Đã mua & kích hoạt ${item.name}!`, 'gold', 3000);
    } else if (tab.mode === 'equip' || (tab.mode === 'bait' && item.kind === 'reusable')) {
      if (isOwned(s, catId, item)) return;
      s.coins -= item.cost;
      if (!s.owned[catId]) s.owned[catId] = [];
      s.owned[catId].push(item.id);
      s.equip[catId] = item.id;
      this.ui.showToast(`Đã mua & trang bị ${item.name}!`, 'gold');
    } else if (tab.mode === 'bait') {
      s.coins -= item.cost;
      s.baitStock[item.id] = (s.baitStock[item.id] || 0) + item.packSize;
      const cur = ITEMS_BY_ID[s.equip.bait];
      if (!cur || cur.kind === 'free') s.equip.bait = item.id;
      this.ui.showToast(`Đã mua ${item.packSize} × ${item.name}`, 'gold');
    } else if (tab.mode === 'nest') {
      s.coins -= item.cost;
      const hadAny = Object.values(s.nestStock).some((n) => n > 0);
      s.nestStock[item.id] = (s.nestStock[item.id] || 0) + item.packSize;
      if (!hadAny || (s.nestStock[s.equip.nest] || 0) <= 0) s.equip.nest = item.id;
      this.ui.showToast(`Đã mua ${item.packSize} × ${item.name}`, 'gold');
    } else if (tab.mode === 'food') {
      s.coins -= item.cost;
      s.foodStock[item.id] = (s.foodStock[item.id] || 0) + 1;
      this.ui.showToast(`Đã mua ${item.name}`, 'normal', 1600);
    }

    this.sound.playPurchase();
    this._validateEquip();
    this.gear = this._computeGear();
    this._persistSave();
    this._refreshOpenShop();
  }

  shopEquip(catId, itemId) {
    const tab = SHOP_TABS.find((t) => t.id === catId);
    const item = ITEMS_BY_ID[itemId];
    if (!tab || !item) return;
    const s = this.save;
    let allowed = false;
    if (tab.mode === 'equip' || (tab.mode === 'bait' && item.kind !== 'consumable')) allowed = isOwned(s, catId, item);
    else if (tab.mode === 'bait') allowed = (s.baitStock[item.id] || 0) > 0;
    else if (tab.mode === 'nest') allowed = (s.nestStock[item.id] || 0) > 0;
    if (!allowed) return;

    s.equip[catId] = item.id;
    this.sound.playClick();
    this.gear = this._computeGear();
    this._persistSave();
    this.ui.showToast(`✓ Đã trang bị ${item.name}`, 'gold', 1700);
    this._refreshOpenShop();
  }

  /** Resets an equipment slot back to its basic starter item (e.g. when dragged out of slot). */
  unequipSlot(catId) {
    const defId = DEFAULT_EQUIP[catId];
    if (!defId || this.save.equip[catId] === defId) return;
    this.save.equip[catId] = defId;
    const defItem = ITEMS_BY_ID[defId];
    this.sound.playClick();
    this.gear = this._computeGear();
    this._persistSave();
    this.ui.showToast(`↩ Đã tháo về mặc định: ${defItem?.name || catId}`, 'normal', 1800);
    this._refreshOpenShop();
  }

  _consumeFood(item) {
    const s = this.save;
    const left = (s.foodStock[item.id] || 0) - 1;
    if (left <= 0) delete s.foodStock[item.id];
    else s.foodStock[item.id] = left;

    const gained = this.angler.consume(item);
    if (item.kind === 'drink') this.sound.playDrink();
    else this.sound.playEat();

    const parts = [];
    if (gained.hunger) parts.push(`🍙+${gained.hunger}`);
    if (gained.thirst) parts.push(`💧+${gained.thirst}`);
    if (gained.energy) parts.push(`⚡+${gained.energy}`);
    this.ui.showToast(`${item.icon} ${item.name}  ${parts.join('  ')}`, 'gold', 2200);

    this.gear = this._computeGear();
    this._persistSave();
    this._refreshOpenShop();
  }

  useFood(itemId, buyFirst) {
    const item = ITEMS_BY_ID[itemId];
    if (!item) return;
    const s = this.save;
    if (buyFirst && (s.foodStock[itemId] || 0) <= 0) {
      if (s.coins < item.cost) {
        this.ui.showToast('Không đủ xu!', 'warn');
        return;
      }
      s.coins -= item.cost;
      s.foodStock[itemId] = (s.foodStock[itemId] || 0) + 1;
    }
    if ((s.foodStock[itemId] || 0) <= 0) return;
    this._consumeFood(item);
  }

  /** E = eat / Q = drink: picks the stocked item that fills the most without wasting much. */
  quickConsume(kind) {
    if (this.fsm.is(GAME_STATES.MENU) || this.fsm.paused || this.fsm.isOverlayOpen()) return;
    const d = this.save.angler;
    const need = { hunger: 100 - d.hunger, thirst: 100 - d.thirst, energy: 100 - d.energy };
    const primary = kind === 'food' ? need.hunger : need.thirst;
    if (primary < 5 && need.energy < 25) {
      this.ui.showToast(kind === 'food' ? '🍙 Bạn đang no rồi.' : '💧 Bạn chưa khát.', 'normal', 1600);
      return;
    }

    let best = null;
    let bestScore = 3;
    for (const [id, qty] of Object.entries(this.save.foodStock)) {
      const it = ITEMS_BY_ID[id];
      if (qty <= 0 || !it || it.kind !== kind) continue;
      const useful =
        Math.min(it.hunger || 0, need.hunger) + Math.min(it.thirst || 0, need.thirst) + 0.7 * Math.min(it.energy || 0, need.energy);
      const waste =
        Math.max(0, (it.hunger || 0) - need.hunger) + Math.max(0, (it.thirst || 0) - need.thirst) + Math.max(0, (it.energy || 0) - need.energy);
      const score = useful - 0.25 * waste;
      if (score > bestScore) {
        bestScore = score;
        best = it;
      }
    }

    if (!best) {
      const stocked = Object.entries(this.save.foodStock).some(([id, q]) => q > 0 && ITEMS_BY_ID[id]?.kind === kind);
      this.ui.showToast(
        stocked ? 'Món đang có chưa phù hợp lúc này.' : `Hết ${kind === 'food' ? 'đồ ăn' : 'nước uống'} — mở Cửa hàng (B › Ăn uống) để mua!`,
        'warn',
        3000
      );
      if (!stocked) {
        this.ui.shopTab = 'food';
        this.toggleOverlay(GAME_STATES.SHOP);
      }
      return;
    }
    this._consumeFood(best);
  }

  // =========================================================================
  // Active Landing Net Scoop (F key / HUD Scoop button)
  // =========================================================================
  scoopNet() {
    if (this.fsm.is(GAME_STATES.MENU) || this.fsm.paused || this.fsm.isOverlayOpen() || this.fsm.is(GAME_STATES.CATCH)) {
      return;
    }
    this.sound.unlock();
    const gearStats = this.getGearStats();
    const res = this.physics.triggerNetScoop(gearStats, this.waterSim, this.fsm.state);

    if (res.status === 'cooldown') return;
    if (res.status === 'no_net_idle') {
      this._gateToast('🥅 Chưa có vợt! Mở Cửa hàng (B › Vợt) để mua vợt câu, hoặc kéo cá sát bờ rồi bấm F nhấc tay.');
      return;
    }
    if (res.status === 'practice') {
      this.sound.playNetScoop(false);
      this._gateToast(`🥅 Vung thử ${gearStats.net.name} (tải ${gearStats.net.capacityKg} kg)! Kéo cá sát bờ rồi nhấn F để xúc.`);
      return;
    }
    if (res.status === 'scooping') {
      this.sound.playNetScoop(true);
      return;
    }
    if (res.status === 'too_far') {
      this.sound.playNetScoop(false);
      if (res.needWalkDir) {
        this._gateToast(
          res.needWalkDir < 0
            ? '🥅 Cá lệch bên trái — bấm ← di chuyển lại gần rồi nhấn F!'
            : '🥅 Cá lệch bên phải — bấm → di chuyển lại gần rồi nhấn F!'
        );
      } else {
        this._gateToast('🥅 Cá còn hơi xa — kéo thêm vào sát bờ rồi nhấn F để xúc!');
      }
    }
  }

  // =========================================================================
  // Groundbait nests (Ổ nhử) & bait consumption
  // =========================================================================
  placeNest() {
    if (this.fsm.is(GAME_STATES.MENU) || this.fsm.paused || this.fsm.isOverlayOpen()) return;
    if (!this.fsm.is(GAME_STATES.IDLE)) {
      this._gateToast('🌾 Chỉ thả được ổ nhử khi đang đứng chờ quăng cần (trước khi quăng).');
      return;
    }
    const s = this.save;
    let id = s.equip.nest;
    if ((s.nestStock[id] || 0) <= 0) id = Object.keys(s.nestStock).find((k) => s.nestStock[k] > 0);
    if (!id) {
      this._gateToast('🌾 Hết ổ nhử! Mua thêm trong Cửa hàng (B › Ổ nhử).');
      return;
    }
    const item = ITEMS_BY_ID[id];
    const left = s.nestStock[id] - 1;
    if (left <= 0) delete s.nestStock[id];
    else s.nestStock[id] = left;

    this.sound.unlock();
    this.physics.placeNest(this.physics.aim.wx, this.physics.aim.wy, item);
    this.waterSim.disturb(this.physics.aim.wx, this.physics.aim.wy, 4.8, 1.55);
    this.sound.playSplash(0.6);
    this._advanceAndNotifyQuests('nest');
    this.ui.showToast(`${item.icon} Đã thả ${item.name} (giữ ${item.duration}s)`, 'gold', 2000);
    this._persistSave();
    this._pushStatusHUD();
  }

  _consumeBaitOnCast() {
    const s = this.save;
    const bait = ITEMS_BY_ID[s.equip.bait];
    if (!bait || bait.kind !== 'consumable') return;
    const left = (s.baitStock[bait.id] || 0) - 1;
    if (left <= 0) {
      delete s.baitStock[bait.id];
      s.equip.bait = DEFAULT_EQUIP.bait;
      this.ui.showToast(`Hết ${bait.name}! Chuyển sang ${ITEMS_BY_ID[DEFAULT_EQUIP.bait].name}.`, 'warn', 3200);
    } else {
      s.baitStock[bait.id] = left;
    }
    this.gear = this._computeGear();
    this._pushStatusHUD();
  }

  // =========================================================================
  // Zones & hourly tickets
  // =========================================================================
  _moveToZone(zoneId, toast = true) {
    this.save.currentZone = zoneId;
    this.activeBiteCatch = null;
    this.physics.resetToIdle();
    this._applyActiveZone(toast);
    this._persistSave();
    this.fsm.returnStateFromOverlay = GAME_STATES.IDLE;
    if (this.fsm.isOverlayOpen()) {
      this.fsm.transition(GAME_STATES.IDLE);
    } else {
      this.ui.updateHUD(this.save, this.timeWeather);
      this._pushStatusHUD();
    }
  }

  selectZone(zoneId) {
    if (!this.save.unlockedZones.includes(zoneId)) return;
    const zone = ZONES_BY_ID[zoneId];
    if (!zone) return;
    this.sound.playClick();
    this._moveToZone(zoneId);
    if (getFee(zone) > 0 && getRemainingHours(this.save, zone) <= 0) {
      this.ui.showToast(`🎟 Đã tới ${zone.name}! Hãy mua vé (${getFee(zone)} xu/giờ) ở Bản đồ (M) để thả câu.`, 'warn', 3600);
    }
  }

  unlockZone(zoneId) {
    const zone = ZONES_BY_ID[zoneId];
    if (!zone || this.save.unlockedZones.includes(zoneId)) return;

    const missing = [];
    if (this.save.level < zone.unlockLevel) {
      missing.push(`Cấp ${zone.unlockLevel} (hiện Cấp ${this.save.level})`);
    }
    if (this.save.coins < zone.unlockCost) {
      missing.push(`${zone.unlockCost.toLocaleString('vi-VN')} xu (thiếu ${(zone.unlockCost - this.save.coins).toLocaleString('vi-VN')} xu)`);
    }
    if (missing.length > 0) {
      this.sound.playClick();
      this.ui.showToast(`🔒 ${zone.name} cần ${missing.join(' & ')}. Hãy câu cá để kiếm thêm!`, 'warn', 3600);
      return;
    }

    this.save.coins -= zone.unlockCost;
    this.save.unlockedZones.push(zoneId);
    const fee = getFee(zone);
    if (fee > 0) {
      grantFreeTicket(this.save, zone, 1);
    }
    this.sound.playLevelUp();
    this._persistSave();
    this.ui.showToast(
      fee > 0
        ? `🗺️ Đã mở khóa ${zone.name} & tặng 1 giờ vé đầu tiên!`
        : `🗺️ Đã mở khóa ${zone.name}!`,
      'gold',
      3400
    );
    this.ui.renderMap(this.save);
    this.ui.updateHUD(this.save, this.timeWeather);
    this._pushStatusHUD();
  }

  buyZoneTicket(zoneId, packIdx) {
    const zone = ZONES_BY_ID[zoneId];
    if (!zone || !this.save.unlockedZones.includes(zoneId)) return false;
    const res = buyTicket(this.save, zone, packIdx);
    if (!res.ok) {
      this.ui.showToast('Không đủ xu mua vé!', 'warn');
      return false;
    }
    this.sound.playPurchase();
    this.ui.showToast(`🎟 Đã mua vé ${res.pack.label} tại ${zone.name} (−${res.price} xu)`, 'gold', 2800);
    this._persistSave();
    if (this.fsm.is(GAME_STATES.MAP)) this.ui.renderMap(this.save);
    this.ui.updateHUD(this.save, this.timeWeather);
    this._pushStatusHUD();
    return true;
  }

  buyTicketAndMove(zoneId) {
    if (this.buyZoneTicket(zoneId, 0)) {
      this._moveToZone(zoneId, false);
    }
  }

  resetAllProgress() {
    this.save = clearSaveData();
    this.angler = new AnglerStatus(this.save);
    this.timeWeather = new TimeWeatherSystem(this.save.world);
    this.sound.setMuted(this.save.settings.muted);
    this.sound.setVolume(this.save.settings.volume);
    this.fsm.setPaused(false);
    this.physics.resetToIdle();
    this._validateEquip();
    this._applyActiveZone(false);
    this.fsm.transition(GAME_STATES.MENU, { force: true });
    this.ui.showToast('Đã đặt lại toàn bộ tiến trình lưu.', 'warn');
  }

  // =========================================================================
  // Direct Gameplay Input Handlers
  // =========================================================================
  handlePointerMove(x, y) {
    const w = this.renderer.screenToWater(x, y);
    this.pointerInWater = w.inWater;
    if (this.fsm.isSimulationPaused()) return;

    // Mouse pointer ALWAYS controls fishing rod angle/elevation & aim (without moving the character!)
    this.physics.setAim(w.wx, w.wy, this.getGearStats());
  }

  handleActionPress(info) {
    this.sound.unlock();

    if (this.fsm.is(GAME_STATES.CATCH)) {
      if (info.keyboard) this.dismissCatchModal();
      return;
    }

    if (this.fsm.isSimulationPaused()) return;

    if (this.fsm.is(GAME_STATES.IDLE)) {
      const gate = this.canStartFishing();
      if (!gate.ok) {
        this._gateToast(gate.reason);
        return;
      }
      if (gate.willAutoRenew) {
        const renewed = tryAutoRenew(this.save, this.getActiveZone());
        if (!renewed.renewed) {
          this._gateToast('⏱ Không đủ xu để tự động gia hạn vé! Mở Bản đồ (M).');
          return;
        }
        this.sound.playPurchase();
        this.ui.showToast(`⏱ Tự động gia hạn 1 giờ câu (−${renewed.cost} xu)`, 'gold', 2600);
        this._persistSave();
        this.ui.updateHUD(this.save, this.timeWeather);
        this._pushStatusHUD();
      }
      if (typeof info.x === 'number') {
        const w = this.renderer.screenToWater(info.x, info.y);
        this.physics.setAim(w.wx, w.wy, this.getGearStats());
      }
      this.physics.beginCharge(this.getGearStats());
      this.fsm.transition(GAME_STATES.CHARGING);
    } else if (this.fsm.is(GAME_STATES.WAITING)) {
      // Falling for a Fake Bite ("cắn câu giả") before the real ! BITE spooks the fish away!
      if (this.physics.isFakeBiting()) {
        this.physics.spookWaitingFish(this.waterSim);
        this.sound.playSpook();
        this.save.stats.totalMissed += 1;
        this.ui.showToast('⚠️ Cá mới rỉa mồi giả! Đợi phao chìm hẳn & hiện dấu ! rồi mới giật.', 'warn', 3000);
        this.fsm.transition(GAME_STATES.RETRIEVING);
        return;
      }
    } else if (this.fsm.is(GAME_STATES.BITE)) {
      this.sound.playHookset();
      if (this.activeBiteCatch?.isBoss) this.sound.playBossAlert();
      this.physics.enterReeling(this.activeBiteCatch, this.getGearStats(), this.waterSim);
      this.fsm.transition(GAME_STATES.REELING);
    } else if (this.fsm.is(GAME_STATES.REELING)) {
      // Trigger Rhythm Input beat seamlessly via Space, 2nd finger tap, or deliberate click when ring approaches!
      const r = this.physics.fight.rhythm;
      const dedicatedBeat = Boolean(info.keyboard || !info.isFirstPointer);
      if (r?.active && (dedicatedBeat || r.progress >= 0.22)) {
        this.handleRhythmInput();
      }
    }
  }

  handleSecondaryAction() {
    if (this.fsm.isSimulationPaused()) return;
    if (this.fsm.is(GAME_STATES.REELING) && this.physics.fight.rhythm?.active) {
      this.handleRhythmInput();
      return;
    }
    this.requestRetrieve();
  }

  handleRhythmInput() {
    if (this.fsm.isSimulationPaused() || !this.fsm.is(GAME_STATES.REELING)) return;
    const res = this.physics.triggerRhythmBeat(this.getGearStats(), this.waterSim, getSkillBonuses(this.save));
    if (res.status === 'perfect' || res.status === 'good') {
      this.sound.playRhythmHit(res.status, res.combo);
      if (res.status === 'perfect') {
        this.save.stats.rhythmPerfects = (this.save.stats.rhythmPerfects || 0) + 1;
        this.save.stats.rhythmStreak = (this.save.stats.rhythmStreak || 0) + 1;
        this.save.stats.bestRhythmStreak = Math.max(this.save.stats.bestRhythmStreak || 0, this.save.stats.rhythmStreak);
        this._advanceAndNotifyQuests('rhythm_perfect');
        this._checkTitleUnlocks();
        this._checkAchievements();
      } else {
        this.save.stats.rhythmStreak = 0;
      }
    } else if (res.status === 'miss') {
      this.save.stats.rhythmStreak = 0;
      this.sound.playRhythmMiss();
    }
  }

  handleActionRelease() {
    if (this.fsm.isSimulationPaused()) return;
    if (this.fsm.is(GAME_STATES.CHARGING)) {
      this.sound.playCast(this.physics.castPower);
      this.physics.launchCast(this.getGearStats());
      this._consumeBaitOnCast();
      this.fsm.transition(GAME_STATES.FLYING);
    }
  }

  // =========================================================================
  // Main 60 FPS Simulation & Render Loop
  // =========================================================================
  _loop(now) {
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);

    this._update(dt);
    this._render();

    requestAnimationFrame((t) => this._loop(t));
  }

  _update(dt) {
    const zone = this.getActiveZone();
    const paused = this.fsm.isSimulationPaused();
    const inMenu = this.fsm.is(GAME_STATES.MENU);
    const simActive = !this.fsm.paused && !OVERLAY_STATES.has(this.fsm.state);
    const actionHeld = this.input.isPrimaryActionHeld();

    this.gear = this._computeGear();

    if (simActive && !inMenu) {
      this.timeWeather.update(dt, this.save.world, this.mp.isOnline());
    }

    const atmosphere = this.timeWeather.getAtmosphere(zone);
    this.sound.updateAmbient(dt, {
      rainIntensity: atmosphere.rainIntensity,
      daylight: atmosphere.daylight,
      paused: this.fsm.paused,
    });

    this.mp.stepPeers(dt);
    if (this.mp.isOnline() && !inMenu) {
      const f = this.physics.fight;
      const b = this.physics.bobber;
      this.mp.sendPlayerState({
        wx: this.physics.anglerPos.wx,
        depth: this.physics.anglerPos.depth,
        state: this.fsm.state,
        rodAngle: this.physics.rod.angleOffset,
        rodBend: this.physics.rod.bend,
        rodColor: this.gear.rod?.rodColor || '#c9a66b',
        bobberActive: Boolean(b.active || f.active),
        bobberWx: f.active ? f.wx : b.wx,
        bobberWy: f.active ? f.wy : b.wy,
        tension: f.active ? f.tension : 0,
        isSurging: f.active && f.isSurging,
        netActive: Boolean(this.physics.netAction?.active),
      });
    }

    if (simActive) {
      // Arrow keys (and WASD) move the angler character along the shore/dock
      if (!inMenu && !this.fsm.is(GAME_STATES.CATCH)) {
        const mv = this.input.getMoveVector();
        const moveMult = this.fsm.is(GAME_STATES.REELING) ? 0.65 : 1.0;
        this.physics.moveAngler(dt, mv.dx, mv.dy, moveMult);
      } else {
        this.physics.moveAngler(dt, 0, 0, 1.0);
      }

      this.env.update(dt, zone, atmosphere, () => this.sound.playThunder());
      this.waterSim.update(dt, atmosphere);
      const focusWx =
        this.fsm.is(GAME_STATES.REELING) && this.physics.fight.active
          ? this.physics.fight.wx
          : (this.fsm.is(GAME_STATES.WAITING) || this.fsm.is(GAME_STATES.BITE)) && this.physics.bobber.active
          ? this.physics.bobber.wx
          : this.physics.aim.wx;
      const spotMods = this.getSpotMods();
      this.webgl3d.updateCamera(dt, {
        aimWx: focusWx,
        anglerWx: this.physics.anglerPos.wx,
        anglerDepth: this.physics.anglerPos.depth,
        spotOffsetX: spotMods.scenicOffsetX,
        walkPhase: this.physics.anglerPos.walkPhase,
        moving: this.physics.anglerPos.moving,
        cameraMode: inMenu ? 'third' : this.getCameraMode(),
        isSurging: this.fsm.is(GAME_STATES.REELING) && this.physics.fight.isSurging,
        tension: this.fsm.is(GAME_STATES.REELING) ? this.physics.fight.tension : 0,
        paused: false,
      });
      this.physics.updateAmbientAndEffects(dt, zone, this.timeWeather.getPeriod(), this.fsm.state, spotMods.shadowCount);
      if (this.physics.standRod?.active && !inMenu && !this.fsm.is(GAME_STATES.CATCH)) {
        this.physics.updateStandRod(dt, {
          zone,
          gearStats: this.gear,
          timePeriod: this.timeWeather.getPeriod(),
          weatherMeta: this.timeWeather.getWeatherMeta(),
          streaks: this.save.streaks,
          waterSim: this.waterSim,
          spotMods,
          skillBonuses: getSkillBonuses(this.save),
          worldEvent: this.getActiveWorldEvent(),
          onBell: () => {
            this.sound.playRodBell();
            if (this.physics.standRod.biteTimer < 0.2) {
              this.ui.showToast('🔔 RENG RENG! Cần 2 trên giá gác có cá cắn! Nhấn N ngay!', 'gold', 3200);
            }
          },
          onTimeout: () => this.ui.showToast('🔔 Cần 2 bị cá rỉa mất mồi do không kịp giật!', 'warn', 2600),
        });
      }
      if (!inMenu && !OVERLAY_STATES.has(this.fsm.state) && this.save.settings.sonarOpen) {
        this.sonar.render(this.ui.el.sonarCanvas, this.ui.el.sonarStatus, {
          dt,
          zone,
          physics: this.physics,
          worldEvent: this.getActiveWorldEvent(),
          hasProSonar: this.gear.hasSonarPro,
          timePeriod: this.timeWeather.getPeriod(),
        });
      }
      this.anglerRenderer.update(dt, {
        state: this.fsm.state,
        physics: this.physics,
        status: this.angler,
        zone,
        atmosphere,
        save: this.save,
        gear: this.gear,
      });
    }

    const inCatch = this.fsm.is(GAME_STATES.CATCH);
    if (simActive && !inMenu && !inCatch) {
      // Angler needs (slowed by Skill Tree Endurance branch!)
      const inFight = this.fsm.is(GAME_STATES.REELING);
      const sk = getSkillBonuses(this.save);
      const events = this.angler.update(dt, {
        reeling: inFight && actionHeld,
        surging: inFight && this.physics.fight.isSurging,
        charging: this.fsm.is(GAME_STATES.CHARGING),
        waiting: this.fsm.is(GAME_STATES.WAITING),
        inShade: (this.anglerRenderer?.sitBlend ?? 0) > 0.5,
        daylight: atmosphere.daylight,
        weatherId: this.timeWeather.weather,
        zoneId: zone.id,
        needDrainMult: sk.needDrainMult,
      });
      for (const e of events) this.ui.showToast(e.msg, e.variant, 3600);

      // Hourly ticket clock (1 fishing hour = 1800 real seconds = 30 real minutes, paused during Catch/Menu/Overlays/Pause)
      const dtHours = dt * TICKET_HOURS_PER_SEC;
      this.save.stats.totalFishingHours += dtHours;
      for (const ev of tickSession(this.save, zone, dtHours)) {
        if (ev.type === 'renewed') {
          this.sound.playPurchase();
          this.ui.showToast(`⏱ Tự động gia hạn +1 giờ câu (−${ev.cost} xu)`, 'gold', 2600);
          this._persistSave();
        } else if (ev.type === 'low') {
          this.ui.showToast('⏱ Sắp hết giờ câu! Mở Bản đồ (M) để mua thêm vé.', 'warn', 3600);
        } else if (ev.type === 'expired') {
          this.ui.showToast('⏱ Hết giờ câu! Mở Bản đồ (M) để gia hạn hoặc về khu miễn phí.', 'warn', 4200);
          this._persistSave();
        }
      }
    }

    if (paused) {
      this.sound.updateReelAudio(dt, { active: false, paused: true });
      return;
    }

    this.fsm.tick(dt);
    const gearStats = this.getGearStats();

    switch (this.fsm.state) {
      case GAME_STATES.CHARGING: {
        this.physics.updateCharge(dt, gearStats);
        break;
      }

      case GAME_STATES.FLYING: {
        const landed = this.physics.updateFlying(dt, this.waterSim, {
          onSplash: (intensity) => this.sound.playSplash(intensity),
        });
        if (landed) {
          this.input.clearHeldInputs();
          this.fsm.transition(GAME_STATES.WAITING);
        }
        break;
      }

      case GAME_STATES.WAITING: {
        const sk = getSkillBonuses(this.save);
        const res = this.physics.updateWaiting(dt, {
          zone,
          gearStats,
          timePeriod: this.timeWeather.getPeriod(),
          weatherMeta: this.timeWeather.getWeatherMeta(),
          streaks: this.save.streaks,
          isDrifting: actionHeld,
          waterSim: this.waterSim,
          spotMods: this.getSpotMods(),
          rigMode: this.save.rigMode || 'mid',
          skillBonuses: sk,
          worldEvent: this.getActiveWorldEvent(),
          events: {
            onNibble: () => this.sound.playNibble(),
          },
        });
        if (res.action === 'retrieve') {
          this.fsm.transition(GAME_STATES.RETRIEVING);
        } else if (res.action === 'bait_lost') {
          this.sound.playMiss();
          const bName = res.bait?.name || 'mồi câu';
          const bIcon = res.bait?.icon || '🪱';
          const tip =
            (res.bait?.maxNibbles || 5) <= 4
              ? ' Hãy thử mồi dai hơn (Giun, Mực hoặc Mồi giả) để tránh bị rỉa hết!'
              : '';
          this.ui.showToast(`${bIcon} Cá đã rỉa sạch ${bName} sau ${res.nibblesTaken} lần rỉa! Thu cần lắp mồi mới.${tip}`, 'warn', 4200);
          this.fsm.transition(GAME_STATES.RETRIEVING);
        } else if (res.action === 'bite') {
          this.activeBiteCatch = res.catchResult;
          this.physics.enterBite(res.catchResult, gearStats, this.save.streaks, this.waterSim, sk);
          this.sound.playBite();
          this.fsm.transition(GAME_STATES.BITE);
        }
        break;
      }

      case GAME_STATES.BITE: {
        const status = this.physics.updateBite(dt, this.waterSim);
        if (status.expired) {
          this.sound.playMiss();
          this.save.stats.totalMissed += 1;
          FairFishingRNG.updateStreaksAfterFail(this.save.streaks);
          this._persistSave();
          this.ui.showToast('Hụt mất rồi! Cá đã nhả mồi.', 'warn');
          this.fsm.transition(GAME_STATES.RETRIEVING);
        }
        break;
      }

      case GAME_STATES.REELING: {
        const catchW = this.physics.fight.catchResult;
        this.physics.fight.overNet =
          Boolean(catchW) && !catchW.fish.isJunk && catchW.weightKg > (gearStats.net?.capacityKg || 0);

        const outcomeObj = this.physics.updateReeling(dt, {
          gearStats,
          zone,
          weatherMeta: this.timeWeather.getWeatherMeta(),
          isReeling: actionHeld,
          steerInput: this.input.getSteerAxis(this.physics.anglerPos.wx),
          waterSim: this.waterSim,
          skillBonuses: getSkillBonuses(this.save),
          events: {
            onSurgeStart: () => this.sound.playSplash(0.85),
            onBreachLaunch: () => this.sound.playSplash(0.95),
            onBreachSplash: () => this.sound.playBreachSplash(),
          },
        });

        const scoopInfo = this.physics.getNetScoopInfo(gearStats);
        this.ui.updateContextHint(
          GAME_STATES.REELING,
          this.physics.fight.isSurging,
          this.physics.fight.tension,
          scoopInfo,
          Boolean(this.physics.fight.rhythm?.active)
        );

        if (outcomeObj.outcome === 'caught') {
          this._handleLanding(outcomeObj.catchResult, {
            scooped: Boolean(outcomeObj.scooped),
            calmScoop: Boolean(outcomeObj.calmScoop),
          });
        } else if (outcomeObj.outcome === 'snapped' || outcomeObj.outcome === 'escaped') {
          this._handleFightFailure(outcomeObj.outcome, outcomeObj.catchResult, { reason: outcomeObj.reason });
        }
        break;
      }

      case GAME_STATES.RETRIEVING: {
        const done = this.physics.updateRetrieving(dt, gearStats, this.waterSim);
        if (done) {
          this.fsm.transition(GAME_STATES.IDLE);
        }
        break;
      }

      default:
        break;
    }

    this.sound.updateReelAudio(dt, {
      active: this.fsm.is(GAME_STATES.REELING) && this.physics.fight.active,
      isReeling: actionHeld,
      tension: this.physics.fight.tension,
      isSurging: this.physics.fight.isSurging,
      paused: false,
    });

    // Throttled HUD refresh (4x/sec) & periodic auto-save (every 12s)
    this.hudRefreshAccum += dt;
    if (this.hudRefreshAccum >= 0.25) {
      this.hudRefreshAccum = 0;
      const overlayNow = inMenu || OVERLAY_STATES.has(this.fsm.state);
      this.ui.updateHUD(this.save, this.timeWeather);
      this.ui.updateTournamentBanner(this.mp?.tournament, overlayNow);
      this.ui.updateEventBanner(this.getActiveWorldEvent(), overlayNow, Boolean(this.mp?.tournament));
      this.ui.updateStandRodButton(this.physics.standRod, this.gear.hasRodStand);
      const showCoopBtn =
        this.mp?.isOnline() &&
        this.fsm.is(GAME_STATES.REELING) &&
        this.physics.fight.active &&
        (this.physics.fight.catchResult?.isBoss ||
          (this.physics.fight.catchResult?.weightKg || 0) >= 3.5 ||
          this.physics.fight.tension >= 0.72);
      this.ui.updateCoopHelpButton(showCoopBtn);
      if (this.fsm.is(GAME_STATES.MULTIPLAYER) && this.mp?.tournament) {
        this.ui.multiplayer.refreshTournamentTick(this.mp);
      }
      this._pushStatusHUD();
    }

    this.autoSaveAccum += dt;
    if (this.autoSaveAccum >= 12) {
      this.autoSaveAccum = 0;
      this._persistSave();
    }
  }

  /** Chance that a heavy fish slips off while being lifted out of the water. */
  _landingLossChance(weightKg, capacityKg, { scooped = false, calmScoop = false } = {}) {
    if (weightKg <= capacityKg) return 0;
    let p = clamp(0.22 + (weightKg / capacityKg - 1) * 0.45, 0.22, 0.92);
    // Active well-timed net scoop (when fish is calm/tired) noticeably lowers slip risk!
    if (scooped && calmScoop) p *= 0.62;
    if ((this.save.streaks.failStreak || 0) >= 3) p *= 0.78;
    return p;
  }

  _handleLanding(catchResult, scoopMeta = {}) {
    const fish = catchResult.fish;
    const net = this.gear.net;
    if (!fish.isJunk) {
      const loss = this._landingLossChance(catchResult.weightKg, net.capacityKg, scoopMeta);
      if (loss > 0 && Math.random() < loss) {
        this.save.stats.totalLandingLost += 1;
        this._handleFightFailure('lost_landing', catchResult, { capacityKg: net.capacityKg, netName: net.name });
        return;
      }
      if (scoopMeta.scooped) {
        const msg =
          net.netSize > 0
            ? `🥅 ${net.name} xúc gọn cá ${catchResult.weightKg} kg!`
            : `✋ Nhấc gọn cá ${catchResult.weightKg} kg lên bờ!`;
        this.ui.showToast(msg, 'gold', 2200);
      } else if (net.netSize > 0 && catchResult.weightKg > 5) {
        this.ui.showToast(`🥅 ${net.name} xúc gọn cá ${catchResult.weightKg} kg!`, 'normal', 2000);
      }
    }
    this._handleCatchSuccess(catchResult);
  }

  _handleCatchSuccess(catchResult) {
    const fish = catchResult.fish;
    const rarity = RARITY_META[fish.rarity];

    // Apply gentle durability wear to rod & line after each fight
    applyFightDurabilityWear(this.save, {
      weightKg: catchResult.weightKg,
      rarity: fish.rarity,
      peakTension: this.physics.fight.peakTension || 0.5,
      snapped: false,
    });

    // Special branch: Sunken Treasure Chest / Ancient Message Bottle!
    if (catchResult.isTreasure) {
      const opened = openTreasureReward(this.save, fish.id);
      const levelMeta = grantExperience(this.save, catchResult.valueXp);
      this.pendingCatchDecision = null;
      this._checkTitleUnlocks();
      this._checkAchievements();
      this._persistSave();
      this.sound.playTreasureFanfare();
      if (opened.unlockedRelicRod) {
        this.ui.showToast('✨ CHÚC MỪNG! Đủ 5/5 Mảnh Cổ Vật — Đã mở khóa Cần Thủy Thần Cổ Đại!', 'gold', 5200);
      }
      this.input.clearHeldInputs();
      this.ui.showCatchModal({
        outcome: 'caught',
        catchResult,
        levelMeta,
        save: this.save,
        extra: { treasureRewards: opened.rewards },
      });
      this.fsm.transition(GAME_STATES.CATCH);
      return;
    }

    const levelMeta = grantExperience(this.save, catchResult.valueXp);
    const journalMeta = catchResult.isBoss ? { isNewSpecies: !this.save.bossKills?.[fish.id], isNewRecord: true } : recordCatchInJournal(this.save, catchResult);
    this.save.stats.totalLanded += 1;
    if (catchResult.fromStandRod) {
      this.save.stats.standCatches = (this.save.stats.standCatches || 0) + 1;
    }
    if (!fish.isJunk) {
      if (this.timeWeather.getPeriod() === 'night') {
        this.save.stats.nightCatches = (this.save.stats.nightCatches || 0) + 1;
      }
      if (this.timeWeather.weather === 'rain') {
        if (!Array.isArray(this.save.stats.rainSpecies)) this.save.stats.rainSpecies = [];
        if (!this.save.stats.rainSpecies.includes(fish.id)) this.save.stats.rainSpecies.push(fish.id);
      }
      if (catchResult.isBoss) {
        if (!this.save.bossKills || typeof this.save.bossKills !== 'object') this.save.bossKills = {};
        const prev = this.save.bossKills[fish.id];
        this.save.bossKills[fish.id] = {
          count: (prev?.count || 0) + 1,
          bestWeightKg: Math.max(prev?.bestWeightKg || 0, catchResult.weightKg),
          firstCaughtAt: prev?.firstCaughtAt || Date.now(),
        };
      }
    }

    if (fish.isJunk) {
      // Junk items pay out immediately; real fish let the player choose Sell / Keepnet / Aquarium / Release!
      this.save.coins += catchResult.valueCoins;
      this.pendingCatchDecision = null;
    } else {
      // Subtract auto-counted valueCoins from recordCatchInJournal until player sells (avoid double counting)
      if (!catchResult.isBoss) {
        this.save.stats.totalCoinsEarned = Math.max(0, (this.save.stats.totalCoinsEarned || 0) - catchResult.valueCoins);
      }
      this.pendingCatchDecision = { catchResult, journalMeta, levelMeta };
      this._advanceAndNotifyQuests('catch', {
        isJunk: false,
        weightKg: catchResult.weightKg,
        rarity: fish.rarity,
        period: this.timeWeather.getPeriod(),
      });
    }
    this._checkTitleUnlocks();
    this._checkAchievements();

    if (this.mp.isOnline()) {
      this.mp.sendCatch({
        fishId: fish.id,
        fishName: fish.name,
        weightKg: catchResult.weightKg,
        rarityLabel: catchResult.isBoss ? 'Thủy Quái' : rarity.label,
        isJunk: Boolean(fish.isJunk),
        isBoss: Boolean(catchResult.isBoss),
      });
    } else {
      onFishCaughtAtSpot(this.save, this.save.currentZone);
    }
    FairFishingRNG.updateStreaksAfterCatch(this.save.streaks, fish);
    this._persistSave();

    if (catchResult.isBoss) this.sound.playTreasureFanfare();
    else this.sound.playCatch(rarity.fanfareLevel, Boolean(fish.isJunk));
    if (levelMeta.leveledUp) {
      setTimeout(() => this.sound.playLevelUp(), 420);
      this._notifyNewZoneAvailable();
    }

    this.input.clearHeldInputs();
    this.ui.showCatchModal({
      outcome: 'caught',
      catchResult,
      journalMeta,
      levelMeta,
      save: this.save,
      timeHours: this.timeWeather.hours,
      marketSeed: this.mp?.world?.marketSeed || 1,
    });
    this.fsm.transition(GAME_STATES.CATCH);
  }

  _handleFightFailure(outcome, catchResult, extra) {
    applyFightDurabilityWear(this.save, {
      weightKg: catchResult?.weightKg || 1,
      rarity: catchResult?.fish?.rarity || 'Common',
      peakTension: this.physics.fight.peakTension || 0.9,
      snapped: outcome === 'snapped',
    });
    this.pendingCatchDecision = null;
    if (outcome === 'snapped') {
      this.save.stats.totalSnaps += 1;
      this.sound.playLineSnap();
    } else {
      this.save.stats.totalMissed += 1;
      this.sound.playMiss();
    }
    FairFishingRNG.updateStreaksAfterFail(this.save.streaks);
    this._persistSave();

    this.input.clearHeldInputs();
    this.ui.showCatchModal({ outcome, catchResult, extra });
    this.fsm.transition(GAME_STATES.CATCH);
  }

  _notifyNewZoneAvailable() {
    for (const z of ZONES) {
      if (!this.save.unlockedZones.includes(z.id) && this.save.level === z.unlockLevel) {
        this.ui.showToast(`🗺️ Đã đủ cấp mở khóa khu vực mới: ${z.name}!`, 'gold', 4200);
      }
    }
  }

  _render() {
    const zone = this.getActiveZone();
    const atmosphere = this.timeWeather.getAtmosphere(zone);
    this.renderer.render(this.ctx, {
      state: this.fsm.state,
      zone,
      atmosphere,
      waterSim: this.waterSim,
      physics: this.physics,
      gearStats: this.getGearStats(),
      pointerInWater: this.pointerInWater,
      cameraMode: this.fsm.is(GAME_STATES.MENU) ? 'third' : this.getCameraMode(),
      peers: this.mp?.peers,
      mySpot: this.getSpotMods().activeSpot,
      rigMode: this.save.rigMode || 'mid',
      headlampOn: this.save.settings.headlamp !== false,
      worldEvent: this.getActiveWorldEvent(),
      activeRodSkin: this.save.activeRodSkin || 'default',
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__fishingGame = new FishingGame();
});
