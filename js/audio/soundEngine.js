/**
 * Procedural Web Audio API sound engine.
 * Synthesizes all sound effects and per-zone dynamic ambient soundscapes at runtime
 * with zero external audio assets.
 */

export class SoundEngine {
  constructor(initialMuted = false, initialVolume = 0.72) {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.noiseBuffer = null;

    this.muted = initialMuted;
    this.volume = initialVolume;
    this.initialized = false;

    // Continuous ambient nodes
    this.currentZoneType = 'lake';
    this.ambientNodes = null;
    this.rainGain = null;
    this.chirpTimer = 3.5;

    // Continuous dynamic reel & line tension nodes
    this.reelOsc = null;
    this.reelOsc2 = null;
    this.reelGain = null;
    this.reelFilter = null;
    this.clickTimer = 0;

    // v3.0 Procedural Lakeside Chill Radio ('off' | 'lofi' | 'acoustic' | 'nature')
    this.radioStation = 'off';
    this.radioTimer = 0;
    this.radioStep = 0;
    this.radioGain = null;
  }

  unlock() {
    if (!this.initialized) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.92;
      this.sfxGain.connect(this.masterGain);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.34;
      this.ambientGain.connect(this.masterGain);

      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = 0.24;
      this.radioGain.connect(this.masterGain);

      this.noiseBuffer = this._createNoiseBuffer(3.0);
      this._setupReelTensionSynth();
      this._startZoneAmbient(this.currentZoneType);
      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  _createNoiseBuffer(durationSec) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Gentle pink-ish noise for natural water & wind textures
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  _setupReelTensionSynth() {
    const ctx = this.ctx;
    this.reelOsc = ctx.createOscillator();
    this.reelOsc.type = 'sawtooth';
    this.reelOsc.frequency.value = 180;

    this.reelOsc2 = ctx.createOscillator();
    this.reelOsc2.type = 'triangle';
    this.reelOsc2.frequency.value = 362;

    this.reelFilter = ctx.createBiquadFilter();
    this.reelFilter.type = 'bandpass';
    this.reelFilter.frequency.value = 620;
    this.reelFilter.Q.value = 3.2;

    this.reelGain = ctx.createGain();
    this.reelGain.gain.value = 0.0;

    this.reelOsc.connect(this.reelFilter);
    this.reelOsc2.connect(this.reelFilter);
    this.reelFilter.connect(this.reelGain);
    this.reelGain.connect(this.sfxGain);

    this.reelOsc.start();
    this.reelOsc2.start();
  }

  setZoneAmbient(zoneType) {
    this.currentZoneType = zoneType || 'lake';
    if (!this.initialized) return;
    this._startZoneAmbient(this.currentZoneType);
  }

  _startZoneAmbient(zoneType) {
    // New zone types reuse the closest base soundscape
    zoneType = { pond: 'lake', stream: 'river', swamp: 'lake', ice: 'ocean' }[zoneType] || zoneType;
    if (!this.ctx) return;

    // Cleanly stop previous ambient layer
    if (this.ambientNodes) {
      const old = this.ambientNodes;
      try {
        old.layerGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.18);
        setTimeout(() => {
          try { old.src.stop(); } catch (_) {}
          try { old.lfo?.stop(); } catch (_) {}
          try { old.rainSrc?.stop(); } catch (_) {}
        }, 450);
      } catch (_) {}
    }

    const ctx = this.ctx;
    const layerGain = ctx.createGain();
    layerGain.gain.setValueAtTime(0.001, ctx.currentTime);
    layerGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.35);
    layerGain.connect(this.ambientGain);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    const bedGain = ctx.createGain();

    let lfo = null;
    let lfoGain = null;

    if (zoneType === 'lake') {
      // Soft pine breeze & tranquil lapping
      filter.type = 'lowpass';
      filter.frequency.value = 360;
      bedGain.gain.value = 0.24;
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else if (zoneType === 'river') {
      // Continuous flowing stream & riffles
      filter.type = 'bandpass';
      filter.frequency.value = 680;
      filter.Q.value = 0.75;
      bedGain.gain.value = 0.42;
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.32;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else if (zoneType === 'coast') {
      // Rhythmic rolling coastal waves
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      bedGain.gain.value = 0.34;
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.16; // ~6s wave cycle
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 280;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else {
      // Deep ocean: broad low swell + wind
      filter.type = 'lowpass';
      filter.frequency.value = 410;
      bedGain.gain.value = 0.46;
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 210;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    }

    src.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(layerGain);
    src.start();

    // Dedicated rain patter layer modulated dynamically by weather
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.6;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(layerGain);
    rainSrc.start();

    this.rainGain = rainGain;
    this.ambientNodes = { src, lfo, rainSrc, layerGain };
  }

  updateAmbient(dt, { rainIntensity = 0, daylight = 1, paused = false }) {
    if (!this.initialized || !this.ctx) return;

    const targetAmbient = paused ? 0.09 : 0.34;
    this.ambientGain.gain.setTargetAtTime(targetAmbient, this.ctx.currentTime, 0.18);

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.42, this.ctx.currentTime, 0.3);
    }

    if (paused) return;

    // Occasional organic wildlife accents (birds / night frogs / coastal gulls)
    this.chirpTimer -= dt;
    if (this.chirpTimer <= 0) {
      this.chirpTimer = 5.5 + Math.random() * 9.5;
      if (['lake', 'river', 'pond', 'stream', 'swamp'].includes(this.currentZoneType)) {
        if (daylight > 0.35 && rainIntensity < 0.4) {
          this._playBirdChirp();
        } else if (daylight <= 0.35) {
          this._playNightFrog();
        }
      } else if (this.currentZoneType === 'coast' && daylight > 0.3) {
        this._playDistantGull();
      }
    }
  }

  _playBirdChirp() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = Math.random() > 0.45 ? 2 : 3;
    for (let i = 0; i < notes; i++) {
      const start = now + i * 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = 2400 + Math.random() * 900;
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.25), start + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, start + 0.1);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.032, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);

      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(start);
      osc.stop(start + 0.12);
    }
  }

  _playNightFrog() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.22);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  _playDistantGull() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.linearRampToValueAtTime(1780, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.44);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    osc.connect(gain);
    gain.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  /**
   * Whoosh sound when casting rod.
   */
  playCast(power = 0.7) {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.24 + power * 0.14;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1150 + power * 950, now + dur * 0.48);
    filter.frequency.exponentialRampToValueAtTime(260, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32 + power * 0.22, now + dur * 0.38);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.04);
  }

  /**
   * Water plop & splash when bobber hits water or fish breaches.
   */
  playSplash(intensity = 0.7) {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Resonant bubble plop
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    const startFreq = 320 + intensity * 140;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(520 + intensity * 180, now + 0.16);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.24 * Math.min(1.2, intensity + 0.25), now + 0.02);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);

    // Spray burst noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200 + intensity * 700, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.26);
    filter.Q.value = 1.0;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.025);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + intensity * 0.14);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.45);
  }

  /**
   * Swooshing plunge + water lift sound when swinging the landing net (F).
   */
  playNetScoop(hasFish = false) {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1) Air-to-water net swoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.36);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(hasFish ? 0.36 : 0.24, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.4);

    // 2) Crisp water scoop chime if fish caught inside net
    if (hasFish) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.24);
      og.gain.setValueAtTime(0.001, now + 0.08);
      og.gain.linearRampToValueAtTime(0.18, now + 0.12);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(og);
      og.connect(this.sfxGain);
      osc.start(now + 0.08);
      osc.stop(now + 0.32);
    }
  }

  /**
   * Crisp wooden roulette peg click during spot lottery spin.
   */
  playLotteryTick(progress = 0) {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const freq = 520 + (1 - progress) * 280;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /**
   * Celebratory lock-in chime when the spot lottery lands on your peg!
   */
  playLotteryWin(tierId = 'normal') {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes =
      tierId === 'hot'
        ? [523.25, 659.25, 783.99, 1046.5]
        : tierId === 'good'
        ? [440, 554.37, 659.25]
        : [392, 493.88];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /**
   * Gentle marimba bubble pop when a nearby angler speaks in live chat.
   */
  playChatPop(isSelf = false) {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isSelf ? 480 : 560, now);
    osc.frequency.exponentialRampToValueAtTime(isSelf ? 640 : 780, now + 0.065);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Subtle nibble blip when fish pokes the bait.
   */
  playNibble() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.075);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Sharp strike splash + crisp alert chime when transitioning to BITE.
   */
  playBite() {
    if (!this.unlock()) return;
    this.playSplash(0.95);
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const freqs = [880, 1318.5];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  /**
   * Crisp hookset whip when the player strikes in time.
   */
  playHookset() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.16);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1600;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /**
   * Updates continuous reel clicker & tension-driven drag whine during REELING.
   */
  updateReelAudio(dt, { active, isReeling, tension = 0, isSurging = false, paused = false }) {
    if (!this.initialized || !this.ctx || !this.reelGain) return;
    const now = this.ctx.currentTime;

    if (!active || paused) {
      this.reelGain.gain.setTargetAtTime(0.0, now, 0.05);
      return;
    }

    const clampedT = Math.max(0, Math.min(1.2, tension));
    // Line taut whine / drag pitch scales dramatically with tension
    const baseFreq = 165 + clampedT * 420 + (isSurging ? 130 : 0);
    const secondFreq = baseFreq * (isSurging ? 1.52 : 2.01);
    const filterFreq = 520 + clampedT * 1950 + (isSurging ? 550 : 0);

    this.reelOsc.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.reelOsc2.frequency.setTargetAtTime(secondFreq, now, 0.04);
    this.reelFilter.frequency.setTargetAtTime(filterFreq, now, 0.04);

    // Audible whenever reeling, surging, or under high tension
    let targetVol = 0.0;
    if (isSurging) {
      targetVol = 0.075 + clampedT * 0.095;
    } else if (isReeling) {
      targetVol = 0.032 + clampedT * 0.088;
    } else if (clampedT > 0.55) {
      targetVol = (clampedT - 0.55) * 0.09;
    }
    this.reelGain.gain.setTargetAtTime(targetVol, now, 0.05);

    // Mechanical reel clicks when reeling or when drag peels on surge
    if (isReeling || isSurging) {
      const rate = isSurging ? 22 + clampedT * 18 : 11 + clampedT * 10;
      this.clickTimer -= dt;
      if (this.clickTimer <= 0) {
        this.clickTimer = 1 / rate;
        this._playReelTick(clampedT, isSurging);
      }
    }
  }

  _playReelTick(tension, isSurging) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    const freq = (isSurging ? 1750 : 1200) + tension * 850 + (Math.random() - 0.5) * 90;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isSurging ? 0.055 : 0.038, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.022);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  /**
   * Sharp taut whip snap when fishing line breaks.
   */
  playLineSnap() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Metallic snap twang
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.24);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);

    // Sharp transient crack
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.35, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  /**
   * Rewarding catch fanfare scaled by rarity tier.
   */
  playCatch(fanfareLevel = 1, isJunk = false) {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (isJunk) {
      const notes = [330, 277.2];
      notes.forEach((f, i) => {
        const t = now + i * 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.15, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.24);
      });
      return;
    }

    const melodies = {
      1: [523.25, 659.25, 783.99],
      2: [523.25, 659.25, 783.99, 1046.5],
      3: [587.33, 739.99, 880.0, 1174.66],
      4: [523.25, 659.25, 783.99, 987.77, 1318.51],
      5: [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98],
    };
    const seq = melodies[fanfareLevel] || melodies[1];

    seq.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = fanfareLevel >= 4 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const dur = idx === seq.length - 1 ? 0.65 : 0.26;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.17, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    });
  }

  playMiss() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.24);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  /** Startled splash + descending tone when player strikes prematurely on a Fake Bite. */
  playSpook() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.22);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
    this.playSplash(0.58);
  }

  /** Energetic rising harmonic chime when hitting a Rhythm Input beat (PERFECT / GOOD). */
  playRhythmHit(tier = 'good', combo = 1) {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitchBoost = Math.pow(1.06, Math.min(combo - 1, 5));
    const notes = tier === 'perfect' ? [659.25, 987.77, 1318.51] : [587.33, 880.0];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = tier === 'perfect' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * pitchBoost, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(tier === 'perfect' ? 0.18 : 0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** Subtle muted thud when tapping outside the Rhythm Input target window. */
  playRhythmMiss() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.12);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playPurchase() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((f, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  playLevelUp() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Crunchy chewing bursts when the angler eats. */
  playEat() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.11;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800 + Math.random() * 900;
      f.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      src.connect(f);
      f.connect(g);
      g.connect(this.sfxGain);
      src.start(t, Math.random() * 1.5);
      src.stop(t + 0.1);
    }
  }

  /** Descending gulps when the angler drinks. */
  playDrink() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.16;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.12);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  /** Low filtered rolling thunder rumble during rainstorms. */
  playThunder() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 1.9);
  }

  /** Dramatic heavy splash when a giant fish breaches and crashes back into the lake. */
  playBreachSplash() {
    this.playSplash(1.15);
  }

  /** Crisp brass double-bell chime when the 2nd rod on the Rod Stand gets a bite! */
  playRodBell() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [0, 0.14, 0.28].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc2.type = 'triangle';
      const f = idx % 2 === 0 ? 2280 : 2540;
      osc.frequency.setValueAtTime(f, t);
      osc2.frequency.setValueAtTime(f * 1.5, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      osc2.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + 0.24);
      osc2.stop(t + 0.24);
    });
  }

  /** Clean submarine sonar ping when opening Fish Finder (Z) or detecting a Boss. */
  playSonarPing() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1420, now);
    osc.frequency.exponentialRampToValueAtTime(1380, now + 0.35);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  /** Warm campfire sizzle when grilling fish or crafting bait at the lake. */
  playCampfireSizzle() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.68);
  }

  /** Sparkling fanfare when landing a Sunken Treasure Chest or Named Lake Boss! */
  playTreasureFanfare() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Dramatic low brass horn cue when hooking a Named Legendary Lake Boss! */
  playBossAlert() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [146.83, 220.0, 293.66].forEach((f) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.72);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.8);
    });
  }

  playClick() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.035);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /** Crisp mechanical DSLR camera shutter sound for Photo Mode! */
  playCameraShutter() {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Crisp high-frequency mechanical curtain click
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    g.gain.setValueAtTime(0.18, now + 0.065);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  /** Adorable Companion Pet audio cue (Shiba bark / Cat meow / Otter chirp). */
  playPetCue(petId = 'pet_shiba') {
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    if (petId === 'pet_cat') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.34);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.38);
    } else if (petId === 'pet_otter') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(1420, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.18);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);
    } else {
      // Friendly double Shiba yap!
      [0, 0.14].forEach((off) => {
        const o2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        o2.type = 'sawtooth';
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 540;
        o2.frequency.setValueAtTime(420, now + off);
        o2.frequency.exponentialRampToValueAtTime(260, now + off + 0.09);
        g2.gain.setValueAtTime(0.001, now + off);
        g2.gain.linearRampToValueAtTime(0.11, now + off + 0.015);
        g2.gain.exponentialRampToValueAtTime(0.001, now + off + 0.11);
        o2.connect(f);
        f.connect(g2);
        g2.connect(this.sfxGain);
        o2.start(now + off);
        o2.stop(now + off + 0.12);
      });
    }
  }

  /** Sets the procedural Lakeside Chill Radio station ('off' | 'lofi' | 'acoustic' | 'nature'). */
  setRadioStation(stationId) {
    this.radioStation = ['lofi', 'acoustic', 'nature'].includes(stationId) ? stationId : 'off';
    this.radioTimer = 0.05;
    if (this.radioStation !== 'off') this.unlock();
  }

  /** Steps the zero-dependency procedural Web Audio Radio sequencer smoothly each frame! */
  updateRadio(dt, paused = false) {
    if (paused || this.muted || this.radioStation === 'off' || !this.initialized || !this.ctx || !this.radioGain) {
      return;
    }
    this.radioTimer -= dt;
    if (this.radioTimer > 0) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const step = this.radioStep++;

    if (this.radioStation === 'lofi') {
      // Warm Rhodes jazz-7th chord progression (Fmaj7 -> Em7 -> Dm7 -> Cmaj7) + soft lo-fi sub-kick/brush!
      this.radioTimer = 0.42; // ~71 BPM chill 8th-note grid
      const chords = [
        [174.61, 220.0, 261.63, 329.63],
        [164.81, 196.0, 246.94, 293.66],
        [146.83, 174.61, 220.0, 261.63],
        [130.81, 164.81, 196.0, 246.94],
      ];
      if (step % 8 === 0) {
        const chord = chords[Math.floor(step / 8) % chords.length];
        chord.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const filt = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq * (1 + (Math.random() - 0.5) * 0.004), now + i * 0.03);
          filt.type = 'lowpass';
          filt.frequency.value = 920;
          g.gain.setValueAtTime(0.001, now + i * 0.03);
          g.gain.linearRampToValueAtTime(0.075, now + i * 0.03 + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + 3.1);
          osc.connect(filt);
          filt.connect(g);
          g.connect(this.radioGain);
          osc.start(now + i * 0.03);
          osc.stop(now + 3.2);
        });
      }
      // Soft muffled lo-fi kick on beats 0 & 5, gentle brush hat on even off-beats
      if (step % 8 === 0 || step % 8 === 5) {
        const kOsc = ctx.createOscillator();
        const kG = ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(105, now);
        kOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        kG.gain.setValueAtTime(0.14, now);
        kG.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        kOsc.connect(kG);
        kG.connect(this.radioGain);
        kOsc.start(now);
        kOsc.stop(now + 0.18);
      } else if (step % 2 === 1 && this.noiseBuffer) {
        const hSrc = ctx.createBufferSource();
        hSrc.buffer = this.noiseBuffer;
        const hF = ctx.createBiquadFilter();
        hF.type = 'highpass';
        hF.frequency.value = 4200;
        const hG = ctx.createGain();
        hG.gain.setValueAtTime(0.025, now);
        hG.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        hSrc.connect(hF);
        hF.connect(hG);
        hG.connect(this.radioGain);
        hSrc.start(now);
        hSrc.stop(now + 0.06);
      }
    } else if (this.radioStation === 'acoustic') {
      // Peaceful Sunset Acoustic Guitar fingerpicked pentatonic arpeggio!
      this.radioTimer = 0.34;
      const arp = [261.63, 329.63, 392.0, 493.88, 523.25, 392.0, 329.63, 293.66, 220.0, 261.63, 329.63, 440.0, 392.0, 329.63, 261.63, 196.0];
      const freq = arp[step % arp.length];
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(1650, now);
      filt.frequency.exponentialRampToValueAtTime(420, now + 0.85);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.radioGain);
      osc.start(now);
      osc.stop(now + 1.1);
    } else if (this.radioStation === 'nature') {
      // Tranquil Zen Wind Chimes + warm lakeside resonance!
      this.radioTimer = 1.6 + Math.random() * 1.9;
      const chimeNotes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const freq = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      osc.connect(g);
      g.connect(this.radioGain);
      osc.start(now);
      osc.stop(now + 2.5);
    }
  }

  /**
   * Cozy procedural Web Audio sound cues for the 3D VAC Farm World
   * (harvest pop, happy animal pet chirp, watering splash, building hammer chord, coin chime).
   */
  playFarmSound(kind = 'click') {
    if (kind === 'click') {
      this.playClick();
      return;
    }
    if (kind === 'coin') {
      this.playCoin();
      return;
    }
    if (!this.unlock()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (kind === 'harvest') {
      [523.25, 659.25, 783.99].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        g.gain.setValueAtTime(0.001, now + i * 0.055);
        g.gain.linearRampToValueAtTime(0.11, now + i * 0.055 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.24);
      });
    } else if (kind === 'pet') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.19);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (kind === 'water') {
      this.playSplash(0.32);
    } else if (kind === 'build') {
      [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.07);
        g.gain.setValueAtTime(0.001, now + i * 0.07);
        g.gain.linearRampToValueAtTime(0.13, now + i * 0.07 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.35);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.38);
      });
    }
  }
}
