/**
 * Genshin Celestia Wish & Tactile Foil Web Audio Synthesizer:
 *  - Metallic foil peel & crystalline wish-charge shimmer modulated by tear velocity
 *  - Ascending Genshin-inspired celestial meteor whoosh & shimmer on pack pop
 *  - Airy staggered flutter as 5 face-down Genshin card backs fly out into formation
 *  - Tiered 180° card-flip reveal chimes:
 *      R  -> crisp azure celesta triad
 *      SR -> luminous Electro-violet crystal arpeggio
 *      SSR / UR -> blazing 5-star golden bell impact + major-9th harp flourish ("出金!")
 *      SP -> celestial rainbow fanfare chord
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuf = null;
    this._lastTearAt = 0;
    this._lastHoverAt = 0;
  }

  _ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this._buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 1.4);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
  }

  _tone(freq, offset, dur, { type = 'sine', gain = 0.06, endFreq = null, attack = 0.015 } = {}) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime + offset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(attack, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  _noise(offset, dur, { freq = 3000, sweepTo = null, q = 2.4, gain = 0.08 } = {}) {
    const ctx = this._ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime + offset;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(120, sweepTo), now + dur);
    filter.Q.setValueAtTime(q, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now, Math.random() * 0.5, dur + 0.03);
  }

  playClick() {
    this._tone(640, 0, 0.06, { type: 'triangle', gain: 0.038, endFreq: 920 });
  }

  playCardHover() {
    const now = performance.now();
    if (now - this._lastHoverAt < 65) return;
    this._lastHoverAt = now;
    this._tone(820, 0, 0.048, { type: 'sine', gain: 0.022, endFreq: 1120 });
  }

  playPackSpawn() {
    this._noise(0, 0.14, { freq: 1600, sweepTo: 3600, q: 1.5, gain: 0.042 });
    this._tone(293.66, 0.02, 0.24, { type: 'sine', gain: 0.045, endFreq: 220 });
    this._tone(587.33, 0.05, 0.28, { type: 'triangle', gain: 0.032 });
    this._tone(880.0, 0.10, 0.32, { type: 'sine', gain: 0.024 });
  }

  playTearStep(progress, velocity = 0.8) {
    const now = performance.now();
    if (now - this._lastTearAt < 30) return;
    this._lastTearAt = now;
    const spd = Math.min(2.2, Math.max(0.4, velocity));
    const f = 2500 + progress * 3800 + Math.random() * 650;
    this._noise(0, 0.048, { freq: f, sweepTo: f * 1.32, q: 3.5, gain: Math.min(0.105, 0.044 * spd) });
    // Subtle charging Primogem crystal resonance rising in pitch with progress
    this._tone(520 + progress * 980, 0, 0.055, { type: 'sine', gain: 0.014 + progress * 0.016 });
  }

  playTearSnapBack() {
    this._noise(0, 0.08, { freq: 1500, sweepTo: 720, q: 2.0, gain: 0.035 });
    this._tone(310, 0, 0.09, { type: 'sine', gain: 0.028, endFreq: 185 });
  }

  /** Tear complete -> Wish meteor eruption + face-down card backs levitating upward! */
  playWishErupt(maxRank = 3, isGodPack = false) {
    // Crisp final foil rip + warm celestial sub bloom
    this._noise(0, 0.22, { freq: 3400, sweepTo: 8200, q: 1.8, gain: 0.115 });
    this._tone(165, 0, 0.38, { type: 'sine', gain: 0.11, endFreq: 62 });

    // Airy ascending levitation shimmer as the 5 card backs float UP out of the pouch
    this._noise(0.08, 0.42, { freq: 900, sweepTo: 4200, q: 1.4, gain: 0.048 });

    const is5Star = isGodPack || maxRank >= 3;
    const sweepNotes = isGodPack || maxRank >= 5
      ? [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 2093.0]
      : is5Star
        ? [440.0, 554.37, 659.25, 880.0, 1108.73, 1318.51, 1760.0]
        : [392.0, 493.88, 587.33, 783.99, 987.77];

    sweepNotes.forEach((f, i) => {
      this._tone(f, 0.04 + i * 0.058, 0.68, { type: 'triangle', gain: is5Star ? 0.048 : 0.036 });
      this._tone(f * 2, 0.06 + i * 0.058, 0.42, { type: 'sine', gain: is5Star ? 0.024 : 0.016 });
    });
  }

  /** Staggered silky wind-whoosh + harp shimmer as the 5 face-down backs fly outward into formation */
  playCardsFlyOut() {
    const harp = [587.33, 659.25, 783.99, 880.0, 1046.5];
    for (let i = 0; i < 5; i++) {
      const t = i * 0.052;
      this._noise(t, 0.11, { freq: 1400 + i * 260, sweepTo: 3600 + i * 220, q: 1.6, gain: 0.038 });
      this._tone(harp[i], t + 0.03, 0.34, { type: 'sine', gain: 0.022 });
    }
  }

  /** Individual 180° card-flip reveal sound scaled by rarity tier! */
  playCardFlip(rarityId = 'SR', isNew = false) {
    // Crisp 3D card turn swoosh
    this._noise(0, 0.11, { freq: 1900, sweepTo: 5200, q: 1.8, gain: 0.052 });

    if (rarityId === 'SP') {
      // Celestial Rainbow Secret Rare fanfare!
      this._tone(130.81, 0.04, 0.58, { type: 'sine', gain: 0.11, endFreq: 82 });
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 2093.0, 2637.02];
      chord.forEach((f, i) => {
        this._tone(f, 0.05 + i * 0.042, 0.92, { type: 'triangle', gain: 0.055 });
        this._tone(f * 2, 0.07 + i * 0.042, 0.62, { type: 'sine', gain: 0.026 });
      });
      return;
    }

    if (rarityId === 'SSR' || rarityId === 'UR') {
      // Iconic 5-Star Golden Wish Impact ("出金!")
      this._tone(146.83, 0.03, 0.48, { type: 'sine', gain: 0.10, endFreq: 78 });
      const goldChord = rarityId === 'UR'
        ? [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0, 2349.32]
        : [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      goldChord.forEach((f, i) => {
        this._tone(f, 0.045 + i * 0.046, 0.82, { type: 'triangle', gain: 0.052 });
        this._tone(f * 2, 0.065 + i * 0.046, 0.52, { type: 'sine', gain: 0.024 });
      });
      return;
    }

    if (rarityId === 'SR') {
      // 4-Star Violet Crystal Chime
      const violet = [587.33, 739.99, 880.0, 1174.66];
      violet.forEach((f, i) => {
        this._tone(f, 0.04 + i * 0.042, 0.48, { type: 'triangle', gain: 0.04 });
        this._tone(f * 2, 0.05 + i * 0.042, 0.28, { type: 'sine', gain: 0.016 });
      });
      return;
    }

    // 3-Star Azure Celesta
    const blue = isNew ? [523.25, 659.25, 783.99] : [523.25, 659.25];
    blue.forEach((f, i) => {
      this._tone(f, 0.035 + i * 0.04, 0.34, { type: 'sine', gain: 0.036 });
    });
  }

  playFlip() {
    this._noise(0, 0.08, { freq: 2400, sweepTo: 4800, q: 2.0, gain: 0.045 });
    this._tone(480, 0, 0.08, { type: 'triangle', gain: 0.036, endFreq: 720 });
  }

  playCardReveal(rarityId) {
    this.playCardFlip(rarityId, true);
  }

  /** Yu-Gi-Oh! 3D Fractal Lightning crackle & sub-bass thunderdrop */
  playLightningStrikes(count = 3) {
    for (let i = 0; i < count; i++) {
      const t = i * 0.11;
      this._noise(t, 0.14, { freq: 5200, sweepTo: 980, q: 1.4, gain: 0.11 });
      this._tone(135 + i * 24, t, 0.28, { type: 'sawtooth', gain: 0.055, endFreq: 48 });
      this._tone(1480 + i * 260, t + 0.01, 0.09, { type: 'triangle', gain: 0.035, endFreq: 640 });
    }
  }

  /** Pixel Pack 3D Voxel Shatter + digital chime reconstruction sweep */
  playVoxelRebuild() {
    this._noise(0, 0.18, { freq: 4200, sweepTo: 1800, q: 2.2, gain: 0.085 });
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51, 1760];
    notes.forEach((f, i) => {
      this._tone(f, 0.18 + i * 0.085, 0.22, { type: 'square', gain: 0.022, attack: 0.008 });
      this._tone(f * 1.5, 0.22 + i * 0.085, 0.28, { type: 'sine', gain: 0.024 });
    });
  }

  /** Master Duel Fake-out Upgrade: tense shiver -> glass/seal shatter -> triumphant chord! */
  playFakeoutCharge() {
    for (let i = 0; i < 6; i++) {
      this._tone(240 + i * 65, i * 0.055, 0.08, { type: 'sawtooth', gain: 0.032 });
    }
    this._noise(0, 0.32, { freq: 1400, sweepTo: 4800, q: 2.8, gain: 0.048 });
  }

  playFakeoutBreak(rarityId = 'SP') {
    this._noise(0, 0.24, { freq: 6200, sweepTo: 1600, q: 1.4, gain: 0.12 });
    this._tone(110, 0, 0.45, { type: 'sine', gain: 0.12, endFreq: 52 });
    this.playCardFlip(rarityId, true);
  }

  /** Tactile stack card swipe / corner peek tick */
  playStackSwipe() {
    this._noise(0, 0.095, { freq: 2200, sweepTo: 5400, q: 1.9, gain: 0.055 });
    this._tone(520, 0, 0.09, { type: 'triangle', gain: 0.032, endFreq: 780 });
  }

  /** Acrylic Slab Grading laser scan & Gem Mint 10 lock-in click */
  playGradeScan() {
    this._tone(880, 0, 0.22, { type: 'sine', gain: 0.036, endFreq: 1760 });
    this._tone(1174.66, 0.22, 0.24, { type: 'sine', gain: 0.038, endFreq: 2349.32 });
    this._tone(1567.98, 0.46, 0.48, { type: 'triangle', gain: 0.052 });
    this._tone(2093.0, 0.52, 0.65, { type: 'sine', gain: 0.045 });
  }

  /** Crisp coin clink as each 3D coin lands inside balance capsule! */
  playCoinTick(step = 0) {
    const f = 1480 + (step % 8) * 95;
    this._tone(f, 0, 0.075, { type: 'sine', gain: 0.024, endFreq: f * 1.18, attack: 0.004 });
  }

  /** Archetype 3 (Slash): Katana unsheathe steel ring -> vacuum breath -> razor slash cut! */
  playSlashCut() {
    this._tone(1680, 0, 0.16, { type: 'sine', gain: 0.036, endFreq: 2860 });
    this._noise(0.14, 0.14, { freq: 6400, sweepTo: 1200, q: 1.6, gain: 0.13 });
    this._tone(128, 0.15, 0.36, { type: 'sawtooth', gain: 0.08, endFreq: 42 });
    this._tone(1980, 0.16, 0.42, { type: 'triangle', gain: 0.04, endFreq: 1320 });
  }

  /** Archetype 4 (Seal Shatter): Crackling fissure -> bright crystalline glass shatter + warm bass */
  playCrystalShatter() {
    for (let i = 0; i < 4; i++) {
      this._tone(1220 + i * 340, i * 0.045, 0.07, { type: 'triangle', gain: 0.028, endFreq: 980 + i * 280 });
    }
    this._noise(0.19, 0.28, { freq: 7200, sweepTo: 2200, q: 1.2, gain: 0.11 });
    this._tone(104, 0.20, 0.48, { type: 'sine', gain: 0.11, endFreq: 46 });
    [1318.5, 1760, 2349.3, 3135.9].forEach((f, idx) => {
      this._tone(f, 0.21 + idx * 0.035, 0.44, { type: 'sine', gain: 0.026 });
    });
  }

  /** Archetype 5 (Vortex Star Gate): Reverse suction sweep -> silence dip -> starlight implosion pop */
  playVortexImplode() {
    this._noise(0, 0.34, { freq: 420, sweepTo: 3200, q: 3.2, gain: 0.065 });
    this._tone(160, 0, 0.34, { type: 'sine', gain: 0.055, endFreq: 680 });
    this._tone(96, 0.42, 0.56, { type: 'sine', gain: 0.12, endFreq: 42 });
    [523.25, 783.99, 1046.5, 1567.98, 2093.0].forEach((f, idx) => {
      this._tone(f, 0.43 + idx * 0.038, 0.65, { type: 'triangle', gain: 0.036 });
    });
  }
}

export const sound = new SoundEngine();
