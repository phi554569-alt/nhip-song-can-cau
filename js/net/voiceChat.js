/**
 * Zero-Dependency WebRTC Mesh Voice Chat Manager ("Nói chuyện bằng Mic trong phòng"):
 * - Uses the existing Node.js WebSocket server (`rtc_signal`) for SDP Offer/Answer & ICE exchange.
 * - Privacy-first: local microphone is OFF by default until the player clicks `🎙️ Mic` (or `U`).
 * - Full anti-disturbance controls:
 *   1) Toggle own mic ON/OFF instantaneously (`toggleMic`).
 *   2) Global Deafen ("Tắt loa / Tránh làm phiền", key `Y`) silences ALL incoming voices instantly.
 *   3) Per-player Mute (`toggleMutePeer(peerId)`) lets you silence any individual angler in the room!
 * - Real-time Voice Activity Detection (AnalyserNode) lights up speaking indicators on HUD & canvas.
 * - Clean polite-peer WebRTC glare resolution so any join / mic-toggle order connects reliably.
 */

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class VoiceChatManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.myId = null;
    this.roomCode = null;
    this.online = false;

    this.micOn = false;
    this.deafened = false;
    this.speaking = false;
    this.mutedPeers = new Set(); // playerId set muted locally by this user

    this.localStream = null;
    this.vadCtx = null;
    this.vadAnalyser = null;
    this.vadData = null;
    this.vadTimer = null;

    // peerId -> { pc, makingOffer, ignoreOffer, audioEl, remoteStream }
    this.connections = new Map();
    this.roomMembers = new Map(); // playerId -> { id, name, color, micOn, speaking }
  }

  isSupported() {
    return typeof RTCPeerConnection !== 'undefined';
  }

  hasMicAPI() {
    return Boolean(typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  isPeerMuted(peerId) {
    return this.mutedPeers.has(peerId);
  }

  getState() {
    return {
      micOn: this.micOn,
      deafened: this.deafened,
      speaking: this.speaking,
      online: this.online,
      mutedCount: this.mutedPeers.size,
      activeCalls: this.connections.size,
    };
  }

  /** Called when player joins/switches a multiplayer room. */
  setSession({ online, myId, roomCode, members = [] }) {
    const roomChanged = this.roomCode !== roomCode || this.myId !== myId || !online;
    if (roomChanged) {
      this._closeAllPeers();
      if (!online && this.micOn) {
        this.setMicEnabled(false, { silent: true });
      }
    }
    this.online = Boolean(online);
    this.myId = myId || null;
    this.roomCode = roomCode || null;
    this.syncRoomMembers(members);
    this._emitState();
  }

  /** Keeps peer mesh synchronized with everyone currently inside the same room. */
  syncRoomMembers(members = []) {
    const activeIds = new Set();
    for (const m of members) {
      if (!m || !m.id || m.id === this.myId) continue;
      activeIds.add(m.id);
      this.roomMembers.set(m.id, { ...m });
    }
    for (const id of [...this.roomMembers.keys()]) {
      if (!activeIds.has(id)) {
        this.roomMembers.delete(id);
        this.removePeer(id);
      }
    }

    if (!this.online || !this.myId || !this.isSupported()) return;

    // Connect mesh to any room peer whenever we have mic ON OR they have mic ON!
    for (const m of this.roomMembers.values()) {
      if (this.micOn || m.micOn) {
        this._ensurePeerConnection(m.id);
      }
    }
  }

  /** Toggles local microphone ON/OFF (requests mic permission on first enable). */
  async toggleMic() {
    return this.setMicEnabled(!this.micOn);
  }

  async setMicEnabled(enable, { silent = false } = {}) {
    const want = Boolean(enable);
    if (want && !this.online) {
      if (!silent) {
        this.cb.onNotice?.('⚪ Hãy kết nối phòng Multiplayer (node server.mjs) trước khi bật Mic!', 'warn');
      }
      return false;
    }

    if (!want) {
      this.micOn = false;
      this.speaking = false;
      for (const entry of this.connections.values()) {
        if (entry.audioSender) {
          entry.audioSender.replaceTrack?.(null)?.catch?.(() => {});
        }
      }
      if (this.localStream) {
        for (const tr of this.localStream.getAudioTracks()) {
          tr.enabled = false;
          try { tr.stop(); } catch (_) {}
        }
        this.localStream = null;
      }
      this._stopVAD();
      this.cb.onSendVoiceStatus?.({ micOn: false, speaking: false });
      this._emitState();
      if (!silent) this.cb.onNotice?.('🎙️ Đã tắt Mic của bạn.', 'normal');
      return true;
    }

    if (!this.isSupported()) {
      this.cb.onNotice?.('⚠️ Trình duyệt này không hỗ trợ WebRTC Voice Chat.', 'warn');
      return false;
    }

    if (!this.hasMicAPI()) {
      const origin = typeof window !== 'undefined' ? window.location?.origin || '' : '';
      this.cb.onNotice?.(
        `⚠️ Trình duyệt khóa Mic trên HTTP không bảo mật (${origin}). Hãy mở qua http://localhost:3000 hoặc HTTPS (Render/Railway) để bật Mic (bạn vẫn nghe được người khác)!`,
        'warn'
      );
      return false;
    }

    // Request microphone access if not yet captured
    if (!this.localStream) {
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch (err) {
        const msg =
          err?.name === 'NotAllowedError'
            ? '⚠️ Bạn đã từ chối quyền Micro — hãy cho phép quyền Micro trên thanh địa chỉ trình duyệt.'
            : err?.name === 'NotFoundError'
            ? '⚠️ Không tìm thấy thiết bị Micro trên máy này.'
            : `⚠️ Không thể mở Micro (${err?.message || err?.name || 'lỗi'}).`;
        this.cb.onNotice?.(msg, 'warn');
        return false;
      }
    }

    for (const tr of this.localStream.getAudioTracks()) tr.enabled = true;
    this.micOn = true;
    this._startVAD();

    // Attach our audio track to all existing & new room peer connections!
    for (const m of this.roomMembers.values()) {
      const entry = this._ensurePeerConnection(m.id);
      if (entry) this._attachLocalTrackToEntry(entry);
    }

    this.cb.onSendVoiceStatus?.({ micOn: true, speaking: this.speaking });
    this._emitState();
    if (!silent) {
      this.cb.onNotice?.('🎙️ Đã bật Mic — mọi người trong phòng có thể nghe bạn nói!', 'gold');
    }
    return true;
  }

  /** Global Deafen ("Tránh làm phiền"): silences ALL incoming remote angler voices immediately. */
  toggleDeafen() {
    this.deafened = !this.deafened;
    this._applyAudioMuteStates();
    this._emitState();
    this.cb.onNotice?.(
      this.deafened
        ? '🔇 Đã tắt loa phòng — sẽ không nghe tiếng Mic từ người khác (chế độ tránh làm phiền).'
        : '🔊 Đã bật lại loa phòng — bạn có thể nghe các cần thủ trò chuyện.',
      this.deafened ? 'normal' : 'gold'
    );
    return this.deafened;
  }

  /** Per-player Mute: silence or unmute one specific angler without affecting anyone else! */
  toggleMutePeer(peerId) {
    if (!peerId) return false;
    if (this.mutedPeers.has(peerId)) this.mutedPeers.delete(peerId);
    else this.mutedPeers.add(peerId);
    this._applyAudioMuteStates();
    this._emitState();
    return this.mutedPeers.has(peerId);
  }

  _applyAudioMuteStates() {
    for (const [peerId, entry] of this.connections.entries()) {
      if (entry.audioEl) {
        entry.audioEl.muted = this.deafened || this.mutedPeers.has(peerId);
      }
    }
  }

  /** Handles incoming WebRTC signaling packet (offer / answer / ice) relayed by server.mjs. */
  async handleSignal(fromPeerId, signal) {
    if (!this.online || !this.myId || !this.isSupported() || !fromPeerId || !signal) return;
    const entry = this._ensurePeerConnection(fromPeerId);
    if (!entry) return;
    const pc = entry.pc;
    const polite = String(this.myId) < String(fromPeerId);

    try {
      if (signal.sdp) {
        const desc = signal.sdp;
        const offerCollision = desc.type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
        entry.ignoreOffer = !polite && offerCollision;
        if (entry.ignoreOffer) return;

        await pc.setRemoteDescription(desc);
        if (desc.type === 'offer') {
          if (this.micOn && this.localStream) {
            this._attachLocalTrackToEntry(entry);
          }
          await pc.setLocalDescription();
          this.cb.onSendRtcSignal?.(fromPeerId, { sdp: pc.localDescription });
        }
      } else if (signal.candidate) {
        try {
          await pc.addIceCandidate(signal.candidate);
        } catch (err) {
          if (!entry.ignoreOffer) throw err;
        }
      }
    } catch (_) {
      // Recover cleanly on transient ICE / glare errors
    }
  }

  handlePeerVoiceStatus(peerId, { micOn, speaking }) {
    const m = this.roomMembers.get(peerId);
    if (m) {
      m.micOn = Boolean(micOn);
      m.speaking = Boolean(speaking);
    }
    if (micOn && this.online && this.isSupported()) {
      this._ensurePeerConnection(peerId);
    }
    this._emitState();
  }

  removePeer(peerId) {
    const entry = this.connections.get(peerId);
    if (!entry) return;
    this.connections.delete(peerId);
    try { entry.pc.close(); } catch (_) {}
    if (entry.audioEl) {
      try {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      } catch (_) {}
    }
  }

  _closeAllPeers() {
    for (const peerId of [...this.connections.keys()]) {
      this.removePeer(peerId);
    }
    this.roomMembers.clear();
  }

  _attachLocalTrackToEntry(entry) {
    if (!entry || !this.localStream) return;
    const audioTrack = this.localStream.getAudioTracks()[0];
    if (!audioTrack) return;
    if (entry.audioSender) {
      entry.audioSender.replaceTrack?.(audioTrack)?.catch?.(() => {});
    } else {
      entry.audioSender = entry.pc.addTrack(audioTrack, this.localStream);
    }
  }

  _ensurePeerConnection(peerId) {
    if (this.connections.has(peerId)) return this.connections.get(peerId);
    if (!this.isSupported()) return null;

    const pc = new RTCPeerConnection(ICE_CONFIG);
    const entry = {
      pc,
      makingOffer: false,
      ignoreOffer: false,
      audioSender: null,
      audioEl: null,
      remoteStream: null,
    };
    this.connections.set(peerId, entry);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.cb.onSendRtcSignal?.(peerId, { candidate: ev.candidate });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0] || (typeof MediaStream !== 'undefined' ? new MediaStream([ev.track]) : null);
      entry.remoteStream = stream;
      if (!entry.audioEl && typeof document !== 'undefined') {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.playsInline = true;
        audio.style.display = 'none';
        document.body?.appendChild?.(audio);
        entry.audioEl = audio;
      }
      if (entry.audioEl) {
        entry.audioEl.srcObject = stream;
        entry.audioEl.muted = this.deafened || this.mutedPeers.has(peerId);
        entry.audioEl.play?.().catch?.(() => {});
      }
    };

    pc.onnegotiationneeded = async () => {
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        this.cb.onSendRtcSignal?.(peerId, { sdp: pc.localDescription });
      } catch (_) {
      } finally {
        entry.makingOffer = false;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.removePeer(peerId);
      }
    };

    // If our mic is already ON, attach track right away so negotiation begins immediately
    if (this.micOn && this.localStream) {
      this._attachLocalTrackToEntry(entry);
    }

    return entry;
  }

  /** Lightweight AnalyserNode RMS voice-activity detector (updates speaking glow every 120ms). */
  _startVAD() {
    this._stopVAD();
    if (!this.localStream || typeof AudioContext === 'undefined') return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.vadCtx = new Ctx();
      const src = this.vadCtx.createMediaStreamSource(this.localStream);
      this.vadAnalyser = this.vadCtx.createAnalyser();
      this.vadAnalyser.fftSize = 256;
      this.vadData = new Uint8Array(this.vadAnalyser.frequencyBinCount);
      src.connect(this.vadAnalyser);

      let quietFrames = 0;
      this.vadTimer = setInterval(() => {
        if (!this.micOn || !this.vadAnalyser) return;
        this.vadAnalyser.getByteTimeDomainData(this.vadData);
        let sumSq = 0;
        for (let i = 0; i < this.vadData.length; i++) {
          const v = (this.vadData[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / this.vadData.length);
        const activeNow = rms > 0.028;
        if (activeNow) quietFrames = 0;
        else quietFrames++;

        const nextSpeaking = activeNow || (this.speaking && quietFrames < 4);
        if (nextSpeaking !== this.speaking) {
          this.speaking = nextSpeaking;
          this.cb.onSendVoiceStatus?.({ micOn: this.micOn, speaking: this.speaking });
          this._emitState();
        }
      }, 120);
    } catch (_) {}
  }

  _stopVAD() {
    if (this.vadTimer) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.vadCtx) {
      try { this.vadCtx.close(); } catch (_) {}
      this.vadCtx = null;
      this.vadAnalyser = null;
    }
  }

  _emitState() {
    this.cb.onVoiceStateChange?.(this.getState());
  }
}
