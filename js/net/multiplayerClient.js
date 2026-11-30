/**
 * Zero-Dependency Browser WebSocket Multiplayer Client:
 * - Connects automatically to ws(s)://<host>/ws when served via `node server.mjs`
 *   (or falls back cleanly to single-player offline mode if opened statically).
 * - Reads ?room=CODE from URL so friends clicking an invite link join the exact room!
 * - Synchronizes shared lake fish distribution, non-overlapping 1..20 spot reservations,
 *   real-time peer angler positions/rods/bobbers, live room chat & leaderboard.
 */

export class MultiplayerClient {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.ws = null;
    this.connected = false;
    this.connecting = false;
    this.playerId = null;
    this.color = '#38bdf8';
    this.roomCode = this._readInitialRoom();
    this.name = 'Cần Thủ';
    this.zoneId = 'calm_lake';
    this.preferredSpot = null;

    this.peers = new Map(); // playerId -> peer state + catchBannerTimer
    this.lake = null;       // authoritative lake state { zoneId, spotCount, totalFish, counts, occupants }
    this.summary = { roomCode: this.roomCode, onlineCount: 0, byZone: {}, leaderboard: [] };
    this.chatLog = [];

    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.lastSentStateAt = 0;
    this.enabled = true;
    this.customServerUrl = this._readInitialServerUrl();
    this.activeUrl = '';
    this.lastErrorUrl = '';
    this._candidateUrls = [];
    this._candidateIdx = 0;
  }

  _readInitialServerUrl() {
    try {
      const params = new URLSearchParams(window.location?.search || '');
      const s = params.get('server');
      if (s) return s.trim();
    } catch (_) {}
    return '';
  }

  /**
   * Builds prioritized WebSocket endpoint candidates so the client connects seamlessly
   * whether opened via http://localhost:3000, a LAN IP, HTTPS Render/Railway,
   * OR an old browser tab on port 8000 / 5500 / file:// while `node server.mjs` runs on :3000!
   */
  _buildCandidateUrls() {
    const urls = [];
    const add = (u) => {
      if (u && !urls.includes(u)) urls.push(u);
    };

    if (this.customServerUrl) {
      let u = this.customServerUrl.trim();
      if (u.startsWith('http://')) u = 'ws://' + u.slice(7);
      else if (u.startsWith('https://')) u = 'wss://' + u.slice(8);
      else if (!u.startsWith('ws://') && !u.startsWith('wss://')) u = 'ws://' + u;
      if (!u.endsWith('/ws')) u = u.replace(/\/+$/, '') + '/ws';
      add(u);
    }

    const loc = window.location;
    const proto = loc?.protocol || '';
    const host = loc?.host || '';
    const hostname = loc?.hostname || '';

    if (proto === 'http:' || proto === 'https:') {
      const wsProto = proto === 'https:' ? 'wss:' : 'ws:';
      add(`${wsProto}//${host}/ws`);

      // If user opened game via another dev server (e.g. :8000, :5500) while running `node server.mjs` on :3000!
      if (proto === 'http:' && host && !host.endsWith(':3000')) {
        if (hostname === 'localhost' || hostname === '127.0.0.1' || /^192\.168\.|^10\.|^172\./.test(hostname)) {
          add(`ws://${hostname}:3000/ws`);
        }
        add('ws://localhost:3000/ws');
        add('ws://127.0.0.1:3000/ws');
      }
    } else {
      // Opened directly as file:///... — still connect directly to local `node server.mjs` on :3000!
      add('ws://localhost:3000/ws');
      add('ws://127.0.0.1:3000/ws');
    }

    return urls;
  }

  _readInitialRoom() {
    try {
      const params = new URLSearchParams(window.location?.search || '');
      const r = params.get('room');
      if (r) {
        const clean = r.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 14);
        if (clean) return clean;
      }
    } catch (_) {}
    return 'PUBLIC';
  }

  isOnline() {
    return this.connected && this.ws && this.ws.readyState === 1;
  }

  getInviteUrl() {
    try {
      const loc = window.location;
      const base = `${loc.origin}${loc.pathname}`;
      return this.roomCode && this.roomCode !== 'PUBLIC' ? `${base}?room=${encodeURIComponent(this.roomCode)}` : base;
    } catch (_) {
      return '';
    }
  }

  connect({ name, title = '', aquarium = [], roomCode, zoneId, preferredSpot, serverUrl, catches = 0, bestWeightKg = 0, bestFishName = '' } = {}) {
    if (typeof WebSocket === 'undefined') return;

    this.name = name || this.name;
    if (roomCode) this.roomCode = roomCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 14) || 'PUBLIC';
    if (zoneId) this.zoneId = zoneId;
    if (preferredSpot !== undefined) this.preferredSpot = preferredSpot || null;
    if (serverUrl !== undefined) this.customServerUrl = String(serverUrl || '').trim();
    this._statsSnapshot = {
      title: title || this._statsSnapshot?.title || '',
      aquarium: Array.isArray(aquarium) ? aquarium.slice(0, 8) : this._statsSnapshot?.aquarium || [],
      catches,
      bestWeightKg,
      bestFishName,
    };

    this._candidateUrls = this._buildCandidateUrls();
    this._candidateIdx = 0;
    if (this._candidateUrls.length === 0) return;

    this._openCandidate(0);
  }

  retryNow(customServerUrl) {
    if (customServerUrl !== undefined) {
      this.customServerUrl = String(customServerUrl || '').trim();
    }
    this.reconnectAttempts = 0;
    this.connect({
      name: this.name,
      roomCode: this.roomCode,
      zoneId: this.zoneId,
      preferredSpot: this.preferredSpot,
      serverUrl: this.customServerUrl,
      ...(this._statsSnapshot || {}),
    });
  }

  _openCandidate(idx) {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try { old.close(); } catch (_) {}
    }

    const url = this._candidateUrls[idx];
    if (!url) return;
    this._candidateIdx = idx;
    this.activeUrl = url;
    this.connecting = true;
    this.cb.onStatusChange?.({ connected: false, connecting: true, onlineCount: 0, roomCode: this.roomCode });

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        if (this.ws !== ws) return;
        this.connected = true;
        this.connecting = false;
        this.reconnectAttempts = 0;
        this.lastErrorUrl = '';
        this._send({
          type: 'hello',
          name: this.name,
          roomCode: this.roomCode,
          zoneId: this.zoneId,
          preferredSpot: this.preferredSpot,
          ...(this._statsSnapshot || {}),
        });
      });

      ws.addEventListener('message', (ev) => {
        if (this.ws !== ws) return;
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }
        this._handleMessage(msg);
      });

      ws.addEventListener('close', () => {
        if (this.ws !== ws) return;
        const wasConnected = this.connected;
        this.connected = false;
        this.connecting = false;
        this.peers.clear();
        this.lake = null;

        // If this candidate never opened and we have a fallback candidate (e.g. :3000), try it immediately!
        if (!wasConnected && this._candidateIdx + 1 < this._candidateUrls.length) {
          this.lastErrorUrl = url;
          this._openCandidate(this._candidateIdx + 1);
          return;
        }

        this.lastErrorUrl = url;
        this.cb.onStatusChange?.({ connected: false, connecting: false, onlineCount: 0, roomCode: this.roomCode });
        if (wasConnected) {
          this.cb.onDisconnected?.();
        }
        this._scheduleReconnect();
      });

      ws.addEventListener('error', () => {
        // Error is followed by close; next fallback candidate or reconnect handles cleanly
      });
    } catch (_) {
      this.connecting = false;
      this.connected = false;
      if (idx + 1 < this._candidateUrls.length) {
        this._openCandidate(idx + 1);
      }
    }
  }

  _scheduleReconnect() {
    if (!this.enabled || this.reconnectAttempts >= 6) return;
    this.reconnectAttempts += 1;
    const delay = Math.min(12000, 1800 * Math.pow(1.6, this.reconnectAttempts - 1));
    this.reconnectTimer = setTimeout(() => {
      if (!this.connected && !this.connecting) {
        this.connect({
          name: this.name,
          roomCode: this.roomCode,
          zoneId: this.zoneId,
          preferredSpot: this.preferredSpot,
          ...(this._statsSnapshot || {}),
        });
      }
    }, delay);
  }

  _send(obj) {
    if (!this.isOnline()) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  _syncPeersList(peersArr = []) {
    const nextIds = new Set();
    for (const p of peersArr) {
      if (!p || p.id === this.playerId) continue;
      nextIds.add(p.id);
      const prev = this.peers.get(p.id);
      this.peers.set(p.id, {
        ...(prev || {}),
        ...p,
        smoothWx: prev ? prev.smoothWx : p.wx,
        smoothBobberWx: prev ? prev.smoothBobberWx : p.bobberWx,
        smoothBobberWy: prev ? prev.smoothBobberWy : p.bobberWy,
        smoothRodBend: prev ? prev.smoothRodBend : p.rodBend,
      });
    }
    for (const id of this.peers.keys()) {
      if (!nextIds.has(id)) this.peers.delete(id);
    }
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'welcome': {
        this.playerId = msg.playerId;
        this.name = msg.name;
        this.color = msg.color;
        this.roomCode = msg.roomCode;
        this.lake = msg.lake;
        this.world = msg.world || null;
        this.worldEvent = msg.worldEvent || null;
        this.bossFirstKills = msg.bossFirstKills || {};
        this.trades = Array.isArray(msg.trades) ? msg.trades : [];
        this.tournament = msg.tournament || null;
        this.summary = msg.summary || this.summary;
        this.chatLog = Array.isArray(msg.chatHistory) ? msg.chatHistory : [];
        this._syncPeersList(msg.peers);
        this.cb.onStatusChange?.({
          connected: true,
          connecting: false,
          onlineCount: this.summary.onlineCount || 1,
          roomCode: this.roomCode,
        });
        if (msg.world) this.cb.onWorldSync?.(msg.world);
        if (this.worldEvent) this.cb.onEventSync?.(this.worldEvent);
        this.cb.onTradesUpdate?.(this.trades);
        this.cb.onTournamentUpdate?.(this.tournament);
        this.cb.onWelcome?.(msg);
        break;
      }

      case 'lake_state': {
        this.lake = msg.lake;
        this._syncPeersList(msg.peers);
        this.cb.onLakeState?.(msg.lake);
        break;
      }

      case 'spot_assigned': {
        this.cb.onSpotAssigned?.(msg.zoneId, msg.spot);
        break;
      }

      case 'spot_spin_result': {
        this.lake = msg.lake;
        this.cb.onSpotSpinResult?.(msg.zoneId, msg.spot, msg.lake);
        break;
      }

      case 'peer_state': {
        const p = msg.peer;
        if (!p || p.id === this.playerId) return;
        const prev = this.peers.get(p.id);
        this.peers.set(p.id, {
          ...(prev || {}),
          ...p,
          smoothWx: prev ? prev.smoothWx : p.wx,
          smoothBobberWx: prev ? prev.smoothBobberWx : p.bobberWx,
          smoothBobberWy: prev ? prev.smoothBobberWy : p.bobberWy,
          smoothRodBend: prev ? prev.smoothRodBend : p.rodBend,
        });
        break;
      }

      case 'peer_catch': {
        const peer = this.peers.get(msg.playerId);
        if (peer) {
          peer.catchBanner = `🏆 ${msg.fishName} (${msg.weightKg}kg)`;
          peer.catchBannerUntil = performance.now() + 4200;
        }
        break;
      }

      case 'room_summary': {
        this.summary = msg.summary || this.summary;
        if (this.summary.bossFirstKills) this.bossFirstKills = this.summary.bossFirstKills;
        if (this.summary.worldEvent) this.worldEvent = this.summary.worldEvent;
        if (Array.isArray(this.summary.trades)) this.trades = this.summary.trades;
        this.cb.onStatusChange?.({
          connected: true,
          connecting: false,
          onlineCount: this.summary.onlineCount || 1,
          roomCode: this.roomCode,
        });
        this.cb.onRoomSummary?.(this.summary);
        break;
      }

      case 'chat_msg': {
        if (!msg.msg) return;
        this.chatLog.push(msg.msg);
        if (this.chatLog.length > 40) this.chatLog.shift();
        // Attach live speech bubble directly onto the speaking peer angler in the same lake!
        if (!msg.msg.system && msg.msg.playerId) {
          const speaker = this.peers.get(msg.msg.playerId);
          if (speaker) {
            speaker.chatBubble = msg.msg.text;
            speaker.chatBubbleUntil = performance.now() + 5800;
          }
        }
        this.cb.onChatMessage?.(msg.msg);
        break;
      }

      case 'voice_peer_status': {
        const peer = this.peers.get(msg.playerId);
        if (peer) {
          peer.micOn = Boolean(msg.micOn);
          peer.speaking = Boolean(msg.speaking);
        }
        if (Array.isArray(this.summary?.members)) {
          const m = this.summary.members.find((x) => x.id === msg.playerId);
          if (m) {
            m.micOn = Boolean(msg.micOn);
            m.speaking = Boolean(msg.speaking);
          }
        }
        this.cb.onVoicePeerStatus?.(msg.playerId, { micOn: Boolean(msg.micOn), speaking: Boolean(msg.speaking) });
        break;
      }

      case 'voice_peer_left': {
        this.cb.onVoicePeerLeft?.(msg.playerId);
        break;
      }

      case 'rtc_signal': {
        this.cb.onRtcSignal?.(msg.from, msg.signal);
        break;
      }

      case 'world_sync': {
        this.world = msg.world || null;
        if (this.world) this.cb.onWorldSync?.(this.world);
        break;
      }

      case 'tournament_update': {
        this.tournament = msg.tournament || null;
        this.cb.onTournamentUpdate?.(this.tournament);
        break;
      }

      case 'tournament_reward': {
        this.cb.onTournamentReward?.(msg);
        break;
      }

      case 'swap_offer': {
        this.pendingSwapOffer = { ...msg, receivedAt: Date.now() };
        this.cb.onSwapOffer?.(this.pendingSwapOffer);
        break;
      }

      case 'gift_received': {
        this.cb.onGiftReceived?.(msg);
        break;
      }

      case 'aquarium_data': {
        this.cb.onAquariumData?.(msg);
        break;
      }

      case 'event_sync': {
        this.worldEvent = msg.worldEvent || null;
        this.cb.onEventSync?.(this.worldEvent);
        break;
      }

      case 'coop_help_alert': {
        this.pendingCoopAlert = { ...msg, receivedAt: Date.now() };
        this.cb.onCoopHelpAlert?.(this.pendingCoopAlert);
        break;
      }

      case 'coop_assist_boost': {
        this.cb.onCoopAssistBoost?.(msg);
        break;
      }

      case 'coop_assist_reward': {
        this.cb.onCoopAssistReward?.(msg);
        break;
      }

      case 'trades_update': {
        this.trades = Array.isArray(msg.trades) ? msg.trades : [];
        this.cb.onTradesUpdate?.(this.trades);
        break;
      }

      case 'trade_completed': {
        this.cb.onTradeCompleted?.(msg);
        break;
      }

      case 'trade_cancelled': {
        this.cb.onTradeCancelled?.(msg);
        break;
      }

      case 'raid_sync': {
        this.raidBoss = msg.raidBoss || null;
        this.cb.onRaidSync?.(this.raidBoss);
        break;
      }

      case 'raid_victory': {
        this.raidBoss = msg.raidBoss || null;
        this.cb.onRaidVictory?.(msg);
        break;
      }

      case 'bingo_sync': {
        this.bingo = msg.bingo || null;
        this.cb.onBingoSync?.(this.bingo);
        break;
      }

      default:
        break;
    }
  }

  /** Smoothly interpolates peer visual coordinates each frame. */
  stepPeers(dt) {
    const k = Math.min(1, dt * 10);
    for (const p of this.peers.values()) {
      p.smoothWx += (p.wx - p.smoothWx) * k;
      p.smoothBobberWx += (p.bobberWx - p.smoothBobberWx) * k;
      p.smoothBobberWy += (p.bobberWy - p.smoothBobberWy) * k;
      p.smoothRodBend += (p.rodBend - p.smoothRodBend) * k;
    }
  }

  /** Sends local angler state throttled to ~10 Hz so bandwidth stays tiny. */
  sendPlayerState(stateObj) {
    if (!this.isOnline()) return;
    const now = performance.now();
    if (now - this.lastSentStateAt < 95) return;
    this.lastSentStateAt = now;
    this._send({ type: 'state', ...stateObj });
  }

  sendChangeZone(zoneId, preferredSpot = null) {
    this.zoneId = zoneId;
    this.preferredSpot = preferredSpot;
    this.peers.clear();
    return this._send({ type: 'change_zone', zoneId, preferredSpot });
  }

  sendSpotSpin() {
    return this._send({ type: 'spot_spin' });
  }

  sendSpotReshuffle() {
    return this._send({ type: 'spot_reshuffle' });
  }

  sendCatch({ fishId = '', fishName, weightKg, rarityLabel, isJunk, isBoss = false }) {
    return this._send({ type: 'catch', fishId, fishName, weightKg, rarityLabel, isJunk, isBoss });
  }

  sendChat(text) {
    return this._send({ type: 'chat', text });
  }

  sendRename(name) {
    this.name = name;
    return this._send({ type: 'rename', name });
  }

  sendVoiceStatus({ micOn, speaking }) {
    return this._send({ type: 'voice_status', micOn: Boolean(micOn), speaking: Boolean(speaking) });
  }

  sendRtcSignal(to, signal) {
    return this._send({ type: 'rtc_signal', to, signal });
  }

  sendReleaseFish(fishName) {
    return this._send({ type: 'release_fish', fishName });
  }

  sendTournamentStart({ mode = 'heaviest', durationMin = 10 } = {}) {
    return this._send({ type: 'tournament_start', mode, durationMin });
  }

  sendSwapRequest(to) {
    return this._send({ type: 'swap_request', to });
  }

  sendSwapAccept(fromId) {
    this.pendingSwapOffer = null;
    return this._send({ type: 'swap_accept', fromId });
  }

  sendGift({ to, itemId, itemName, catId }) {
    return this._send({ type: 'send_gift', to, itemId, itemName, catId });
  }

  sendAquariumSync(fish) {
    const list = (fish || []).slice(0, 8);
    if (this._statsSnapshot) this._statsSnapshot.aquarium = list;
    return this._send({ type: 'aquarium_sync', fish: list });
  }

  sendRequestAquarium(targetId) {
    return this._send({ type: 'request_aquarium', targetId });
  }

  sendSetTitle(title) {
    if (this._statsSnapshot) this._statsSnapshot.title = title || '';
    return this._send({ type: 'set_title', title });
  }

  sendWorldSet({ timeHours, weather, label = '' }) {
    return this._send({ type: 'world_set', timeHours, weather, label });
  }

  sendEventTrigger(zoneId = '') {
    return this._send({ type: 'event_trigger', zoneId });
  }

  sendCoopHelpRequest({ fishName, weightKg, isBoss = false }) {
    return this._send({ type: 'coop_help_request', fishName, weightKg, isBoss });
  }

  sendCoopAssist(targetId) {
    this.pendingCoopAlert = null;
    return this._send({ type: 'coop_assist', targetId });
  }

  sendTradePost({ itemKind, itemId = '', itemName, qty = 1, askCoins = 20, fishEntry = null }) {
    return this._send({ type: 'trade_post', itemKind, itemId, itemName, qty, askCoins, fishEntry });
  }

  sendTradeCancel(tradeId) {
    return this._send({ type: 'trade_cancel', tradeId });
  }

  sendTradeAccept(tradeId) {
    return this._send({ type: 'trade_accept', tradeId });
  }

  sendRaidStart(raid) {
    return this._send({ type: 'raid_start', raid });
  }

  sendRaidDamage(damage) {
    return this._send({ type: 'raid_damage', damage });
  }

  sendBingoStart(bingo) {
    return this._send({ type: 'bingo_start', bingo });
  }

  sendBingoUpdate(bingo) {
    return this._send({ type: 'bingo_sync_update', bingo });
  }

  switchRoom(newRoomCode, zoneId, preferredSpot) {
    this.roomCode = newRoomCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 14) || 'PUBLIC';
    this.zoneId = zoneId;
    this.preferredSpot = preferredSpot;
    try {
      const url = new URL(window.location.href);
      if (this.roomCode === 'PUBLIC') url.searchParams.delete('room');
      else url.searchParams.set('room', this.roomCode);
      window.history?.replaceState?.({}, '', url.toString());
    } catch (_) {}

    if (this.isOnline()) {
      this._send({
        type: 'hello',
        name: this.name,
        roomCode: this.roomCode,
        zoneId: this.zoneId,
        preferredSpot: this.preferredSpot,
        ...(this._statsSnapshot || {}),
      });
    } else {
      this.reconnectAttempts = 0;
      this.connect({
        name: this.name,
        roomCode: this.roomCode,
        zoneId: this.zoneId,
        preferredSpot: this.preferredSpot,
        ...(this._statsSnapshot || {}),
      });
    }
  }
}
