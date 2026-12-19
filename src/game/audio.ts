/**
 * Procedural Web Audio synthesizer for aircraft ambience, biome animal & weather sounds,
 * and gameplay cues. Zero external audio assets.
 */
export class FlightAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  // Ambient weather noise layer (breeze / desert wind / rain / arctic howl)
  private weatherGain: GainNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private propLfo: OscillatorNode | null = null;
  private propLfoGain: GainNode | null = null;

  private muted = false;
  private started = false;
  private currentBiomeIndex = 0;
  private ambienceTimer = 0;
  private playingActive = false;
  private rainIntensity = 0; // 0..1 dynamic rain / cloudburst loudness

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.68, now, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.68;
      master.connect(ctx.destination);

      // Warm, silky, pleasant aircraft hum (pure sine + soft harmonic triangle — zero harsh buzz!)
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.65;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 110;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 165; // warm soft musical fifth harmonic!

      // Gentle smooth breeze pulse instead of harsh buzzing modulation
      const propLfo = ctx.createOscillator();
      const propLfoGain = ctx.createGain();
      propLfo.type = 'sine';
      propLfo.frequency.value = 5.5;
      propLfoGain.gain.value = 0.008;
      propLfo.connect(propLfoGain);
      propLfoGain.connect(engineGain.gain);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      osc1.start();
      osc2.start();
      propLfo.start();

      // Continuous white-noise buffer for wind/rain/arctic weather bed
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 420;
      wFilter.Q.value = 0.8;

      const wGain = ctx.createGain();
      wGain.gain.value = 0;

      noise.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(master);

      // Dedicated crisp rainfall hiss layer for dynamic weather & name-complete cloudburst
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 2100;
      rainFilter.Q.value = 0.65;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;

      noise.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);

      noise.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.engineOsc = osc1;
      this.engineSubOsc = osc2;
      this.engineFilter = filter;
      this.engineGain = engineGain;
      this.propLfo = propLfo;
      this.propLfoGain = propLfoGain;
      this.noiseSource = noise;
      this.weatherFilter = wFilter;
      this.weatherGain = wGain;
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;
      this.started = true;

      this.setBiome(this.currentBiomeIndex);
    } catch {
      // Ignore browser restrictions
    }
  }

  public setBiome(biomeIndex: number): void {
    this.currentBiomeIndex = biomeIndex;
    this.ambienceTimer = 0.8;
    if (!this.ctx || !this.weatherFilter || !this.weatherGain) return;
    const now = this.ctx.currentTime;

    // Tune continuous weather bed per biome
    if (biomeIndex === 0) {
      // Alpine breeze
      this.weatherFilter.type = 'bandpass';
      this.weatherFilter.frequency.setTargetAtTime(420, now, 0.4);
      this.weatherFilter.Q.setTargetAtTime(1.1, now, 0.4);
    } else if (biomeIndex === 1) {
      // Desert wind gusts
      this.weatherFilter.type = 'bandpass';
      this.weatherFilter.frequency.setTargetAtTime(280, now, 0.4);
      this.weatherFilter.Q.setTargetAtTime(2.4, now, 0.4);
    } else if (biomeIndex === 2) {
      // Calm night air
      this.weatherFilter.type = 'lowpass';
      this.weatherFilter.frequency.setTargetAtTime(220, now, 0.4);
      this.weatherFilter.Q.setTargetAtTime(0.7, now, 0.4);
    } else if (biomeIndex === 3) {
      // Rain hiss
      this.weatherFilter.type = 'highpass';
      this.weatherFilter.frequency.setTargetAtTime(950, now, 0.4);
      this.weatherFilter.Q.setTargetAtTime(0.5, now, 0.4);
    } else {
      // Polar arctic howl
      this.weatherFilter.type = 'bandpass';
      this.weatherFilter.frequency.setTargetAtTime(620, now, 0.4);
      this.weatherFilter.Q.setTargetAtTime(3.2, now, 0.4);
    }
  }

  public setRainIntensity(intensity: number): void {
    this.rainIntensity = Math.max(0, Math.min(1, intensity));
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const target = this.playingActive ? this.rainIntensity * 0.145 : this.rainIntensity * 0.04;
    this.rainGain.gain.setTargetAtTime(target, now, 0.25);
  }

  public setEngineState(active: boolean, throttleNorm: number): void {
    this.playingActive = active;
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(2.2, throttleNorm));
    // Silky warm volume & sweet soaring pitch curve (A2 -> E3 -> A3 shimmer when boosting)
    const targetGain = active ? 0.068 + Math.min(0.055, clamped * 0.028) : 0.0;
    const baseFreq = 104 + clamped * 48;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.14);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.14);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.14); // sweet perfect fifth
    this.engineFilter.frequency.setTargetAtTime(280 + clamped * 220, now, 0.14);
    if (this.propLfo && this.propLfoGain) {
      this.propLfo.frequency.setTargetAtTime(4.5 + clamped * 4.2, now, 0.16);
      this.propLfoGain.gain.setTargetAtTime(active ? 0.007 + clamped * 0.004 : 0, now, 0.16);
    }

    if (this.weatherGain) {
      const biomeWeatherLevels = [0.025, 0.045, 0.018, 0.068, 0.052];
      const level = active ? biomeWeatherLevels[this.currentBiomeIndex % 5] : 0;
      this.weatherGain.gain.setTargetAtTime(level, now, 0.25);
    }
    if (this.rainGain) {
      const rLevel = active ? this.rainIntensity * 0.145 : this.rainIntensity * 0.04;
      this.rainGain.gain.setTargetAtTime(rLevel, now, 0.25);
    }
  }

  /**
   * Sweet rising turbine chime triggered each time the player pumps 5 fingers fast for Turbo Speed.
   */
  public playTurboPumpChime(boostNorm: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const startF = 320 + boostNorm * 240;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.42, now + 0.13);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.085, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /**
   * Called from the game loop to trigger periodic animal & weather cues matching the active biome.
   */
  public tickAmbience(dt: number): void {
    if (!this.playingActive || !this.ctx || !this.masterGain || this.muted) return;
    this.ambienceTimer -= dt;
    if (this.ambienceTimer > 0) return;

    const b = this.currentBiomeIndex % 5;
    if (b === 0) {
      // Alpine mountain birds chirping
      this.playBirdChirp();
      this.ambienceTimer = 2.6 + Math.random() * 2.8;
    } else if (b === 1) {
      // Distant canyon hawk cry
      this.playHawkCry();
      this.ambienceTimer = 4.2 + Math.random() * 3.4;
    } else if (b === 2) {
      // Night owl hoot or cricket pulse
      if (Math.random() > 0.45) this.playCrickets();
      else this.playOwlHoot();
      this.ambienceTimer = 2.4 + Math.random() * 2.8;
    } else if (b === 3) {
      // Soft rolling thunder rumble
      this.playDistantThunder();
      this.ambienceTimer = 4.6 + Math.random() * 3.8;
    } else {
      // Arctic gull / glacial echo
      this.playArcticCall();
      this.ambienceTimer = 3.8 + Math.random() * 3.2;
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = Math.random() > 0.5 ? 2 : 3;
    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = 1850 + Math.random() * 650;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.38, t + 0.045);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.11);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.065, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  private playHawkCry(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 3.5;

    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.65);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  private playOwlHoot(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [0, 0.36].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 410 : 355, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 370 : 315, t + 0.24);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.085, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  private playCrickets(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3850 + (i % 2) * 180, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.028, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  private playDistantThunder(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const bufLen = Math.floor(this.ctx.sampleRate * 1.6);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 1.4);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.5);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.28, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  private playArcticCall(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.35);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.9);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  /**
   * Deep resonant Tiger roar synthesized with dual growling oscillators + breath noise.
   */
  public playTigerRoar(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(86, now + 0.35);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.78);

    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    vib.frequency.value = 34;
    vibGain.gain.value = 18;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.75);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.28, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.42);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    // Raspy breath snarl
    const bufLen = Math.floor(this.ctx.sampleRate * 0.75);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 1.15);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(700, now);
    nFilter.frequency.exponentialRampToValueAtTime(260, now + 0.72);
    nFilter.Q.value = 1.1;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.exponentialRampToValueAtTime(0.16, now + 0.08);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterGain);

    osc.start(now);
    vib.start(now);
    noise.start(now);
    osc.stop(now + 0.88);
    vib.stop(now + 0.88);
  }

  /**
   * Massive booming Lion double-roar with low chest rumble.
   */
  public playLionRoar(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.42].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const dur = idx === 0 ? 0.44 : 0.68;

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx === 0 ? 112 : 132, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + dur);

      const rumble = this.ctx.createOscillator();
      const rGain = this.ctx.createGain();
      rumble.frequency.value = 26;
      rGain.gain.value = 14;
      rumble.connect(rGain);
      rGain.connect(osc.frequency);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, t);
      filter.frequency.exponentialRampToValueAtTime(160, t + dur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.24 : 0.3, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      rumble.start(t);
      osc.stop(t + dur + 0.08);
      rumble.stop(t + dur + 0.08);
    });
  }

  /**
   * Bright brassy Elephant trumpet blast with authentic rising pitch sweep & vibrato.
   */
  public playElephantTrumpet(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';

    osc1.frequency.setValueAtTime(240, now);
    osc1.frequency.exponentialRampToValueAtTime(560, now + 0.16);
    osc1.frequency.exponentialRampToValueAtTime(465, now + 0.65);
    osc1.frequency.exponentialRampToValueAtTime(290, now + 0.92);

    osc2.frequency.setValueAtTime(242, now);
    osc2.frequency.exponentialRampToValueAtTime(564, now + 0.16);
    osc2.frequency.exponentialRampToValueAtTime(468, now + 0.65);
    osc2.frequency.exponentialRampToValueAtTime(292, now + 0.92);

    const vib = this.ctx.createOscillator();
    const vGain = this.ctx.createGain();
    vib.frequency.value = 19;
    vGain.gain.value = 18;
    vib.connect(vGain);
    vGain.connect(osc1.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1050, now);
    filter.frequency.exponentialRampToValueAtTime(760, now + 0.85);
    filter.Q.value = 2.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.11);
    gain.gain.exponentialRampToValueAtTime(0.15, now + 0.52);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.96);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    vib.start(now);
    osc1.stop(now + 1.0);
    osc2.stop(now + 1.0);
    vib.stop(now + 1.0);
  }

  /**
   * Dramatic lightning crack + deep rolling storm thunder.
   */
  public playLightningThunder(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Sharp electric crack
    const crackLen = Math.floor(this.ctx.sampleRate * 0.22);
    const crackBuf = this.ctx.createBuffer(1, crackLen, this.ctx.sampleRate);
    const cData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackLen; i++) {
      cData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / crackLen, 2.2);
    }
    const crackSrc = this.ctx.createBufferSource();
    crackSrc.buffer = crackBuf;
    const cFilter = this.ctx.createBiquadFilter();
    cFilter.type = 'highpass';
    cFilter.frequency.value = 620;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.32, now);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    crackSrc.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(this.masterGain);
    crackSrc.start(now);

    // Rolling thunder tail
    this.playDistantThunder();
  }

  public playRingPass(ringNumber: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const semitoneSteps = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 36];
    const step = semitoneSteps[(ringNumber - 1) % semitoneSteps.length] ?? 0;
    const base = 392 * Math.pow(2, step / 24);

    [1, 1.25, 1.5].forEach((mult, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(base * mult, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16 / (idx + 1), t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playCoinCollect(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(987.77, now);
    osc1.frequency.setValueAtTime(1318.51, now + 0.055);
    osc2.frequency.setValueAtTime(1975.53, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.13, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.26);
    osc2.stop(now + 0.26);
  }

  public playCameraSwitch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playPinchClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.045);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playThemeShift(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.1, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  public playLevelComplete(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playLetterCollect(stepIndex: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 523.25 * Math.pow(1.06, Math.min(14, stepIndex));
    const freqs = [base, base * 1.25, base * 1.5];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.45);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.55);

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.35);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.35);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.26, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
  }

  public playVictory(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.propLfo?.stop();
      this.noiseSource?.stop();
      if (this.ctx) {
        void this.ctx.close();
      }
    } catch {
      // Safe cleanup
    }
    this.ctx = null;
    this.started = false;
  }
}
