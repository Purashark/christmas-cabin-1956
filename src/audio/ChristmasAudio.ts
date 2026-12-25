interface MelodyNote {
  midi: number; // 0 = rest
  beats: number;
}

const MELODIES: Array<{ name: string; tempo: number; notes: MelodyNote[] }> = [
  {
    name: 'Silent Night (1956 Music Box)',
    tempo: 92,
    notes: [
      { midi: 67, beats: 1.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1.0 },
      { midi: 64, beats: 3.0 },
      { midi: 67, beats: 1.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1.0 },
      { midi: 64, beats: 3.0 },
      { midi: 74, beats: 2.0 },
      { midi: 74, beats: 1.0 },
      { midi: 71, beats: 3.0 },
      { midi: 72, beats: 2.0 },
      { midi: 72, beats: 1.0 },
      { midi: 67, beats: 3.0 },
      { midi: 69, beats: 2.0 },
      { midi: 69, beats: 1.0 },
      { midi: 72, beats: 1.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 1.0 },
      { midi: 67, beats: 1.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1.0 },
      { midi: 64, beats: 3.0 },
    ],
  },
  {
    name: 'We Wish You a Merry Christmas',
    tempo: 128,
    notes: [
      { midi: 62, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 67, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 0.5 },
      { midi: 66, beats: 0.5 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 69, beats: 1 },
      { midi: 69, beats: 0.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 0.5 },
      { midi: 66, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 71, beats: 1 },
      { midi: 71, beats: 0.5 },
      { midi: 72, beats: 0.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 69, beats: 1 },
      { midi: 66, beats: 1 },
      { midi: 67, beats: 2 },
    ],
  },
  {
    name: 'Jingle Bells (Vintage Celesta)',
    tempo: 136,
    notes: [
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 2 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 2 },
      { midi: 64, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 60, beats: 1.5 },
      { midi: 62, beats: 0.5 },
      { midi: 64, beats: 4 },
      { midi: 65, beats: 1 },
      { midi: 65, beats: 1 },
      { midi: 65, beats: 1.5 },
      { midi: 65, beats: 0.5 },
      { midi: 65, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 2 },
      { midi: 67, beats: 2 },
    ],
  },
];

export type RadioChannelId = 'musicbox' | 'jazz' | 'hearth';

export interface RadioChannelInfo {
  id: RadioChannelId;
  freq: string;
  label: string;
}

export type VinylTrackId = 'white_christmas' | 'merry_little' | 'winter_wonderland';

export interface VinylTrackInfo {
  id: VinylTrackId;
  title: string;
  subtitle: string;
  bpm: number;
  chords: number[][];
  lead: number[];
}

export const VINYL_TRACKS: VinylTrackInfo[] = [
  {
    id: 'white_christmas',
    title: 'White Christmas',
    subtitle: '1956 暖声电钢与低音提琴 · 33⅓ LP',
    bpm: 72,
    chords: [
      [48, 55, 60, 64, 67], // Cmaj7
      [50, 57, 60, 65, 69], // Dm7
      [43, 53, 59, 62, 67], // G7
      [48, 55, 59, 64, 67], // Cmaj7
      [45, 52, 57, 60, 64], // Am7
      [41, 48, 53, 57, 60], // Fmaj7
      [50, 56, 60, 65, 68], // Fm6/D
      [43, 53, 57, 59, 62], // G13
    ],
    lead: [64, 65, 64, 63, 64, 65, 66, 67],
  },
  {
    id: 'merry_little',
    title: 'Have Yourself a Merry Little Christmas',
    subtitle: '1956 平安夜沙龙华尔兹 · 33⅓ LP',
    bpm: 84,
    chords: [
      [48, 55, 60, 64],     // C
      [45, 52, 57, 60],     // Am7
      [50, 57, 60, 65],     // Dm7
      [43, 53, 59, 62],     // G7
      [52, 59, 62, 67],     // Em7
      [45, 55, 58, 61],     // A7
      [50, 57, 60, 64],     // Dm9
      [43, 53, 57, 62],     // G9
    ],
    lead: [60, 64, 67, 72, 71, 69, 67, 64],
  },
  {
    id: 'winter_wonderland',
    title: 'Winter Wonderland',
    subtitle: '1956 炉畔轻摇摆爵士 · 33⅓ LP',
    bpm: 108,
    chords: [
      [48, 55, 60, 64, 69], // C6
      [48, 55, 59, 64, 67], // Cmaj7
      [43, 53, 59, 62, 65], // G7
      [43, 53, 57, 59, 64], // G13
      [41, 48, 53, 57, 62], // F6
      [41, 48, 53, 56, 60], // Fm6
      [48, 55, 60, 64, 67], // C
      [43, 53, 59, 62, 67], // G7
    ],
    lead: [67, 67, 67, 64, 67, 69, 67, 64],
  },
];

const RADIO_CHANNELS: RadioChannelInfo[] = [
  { id: 'jazz', freq: '98.5 FM', label: '1956 暖冬圣诞爵士' },
  { id: 'musicbox', freq: '101.2 FM', label: '经典圣诞八音盒' },
  { id: 'hearth', freq: '88.7 FM', label: '纯冬夜壁炉与雪风' },
];

// Cozy 1956 Holiday Jazz Lounge chord progression (MIDI notes, warm Rhodes / vacuum-tube voicing)
const JAZZ_CHORDS: number[][] = [
  [48, 55, 59, 64, 67], // Cmaj7
  [45, 52, 55, 60, 64], // Am7
  [50, 57, 60, 64, 69], // Dm9
  [43, 53, 57, 59, 64], // G13
  [52, 59, 62, 67, 71], // Em7
  [45, 55, 58, 61, 64], // A7b9
  [50, 57, 60, 65, 69], // Dm7(9)
  [43, 53, 59, 62, 67], // G7(13)
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class ChristmasAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private hearthGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private enabled = false;
  private musicPlaying = true;
  private lastUiSliderTickAt = 0;
  private radioChannel: RadioChannelId = 'musicbox';
  private jazzChordIndex = 0;
  private melodyIndex = 0;
  private noteIndex = 0;
  private melodyTimer: number | null = null;
  private crackleTimer: number | null = null;
  private pianoDuckTimer: number | null = null;
  private pianoNoteTimers: number[] = [];
  private pianoBus: GainNode | null = null;
  private pianoSessionDucking = false;
  private candleBreathSource: AudioBufferSourceNode | null = null;
  private candleBreathFilter: BiquadFilterNode | null = null;
  private candleBreathGain: GainNode | null = null;
  private finaleTimers: number[] = [];
  private finaleBus: GainNode | null = null;
  private finaleDucking = false;
  private storybookDucking = false;
  private lastStorybookFlapMs = 0;
  private indoorBias = 0; // 0 = exterior, 1 = interior
  private pausedByVisibility = false;

  // 1956 Vinyl Phonograph state (mutually exclusive with Radio)
  private vinylPlaying = false;
  private vinylTrackIndex = -1;
  private vinylStepIndex = 0;
  private vinylTimer: number | null = null;
  private vinylCrackleTimer: number | null = null;
  private vinylBus: GainNode | null = null;
  private vinylHissGain: GainNode | null = null;
  private onVinylStateChange: ((playing: boolean, track: VinylTrackInfo | null) => void) | null = null;

  isEnabled(): boolean {
    return this.enabled;
  }

  getCurrentMelodyName(): string {
    return MELODIES[this.melodyIndex].name;
  }

  getRadioChannelInfo(): RadioChannelInfo {
    return RADIO_CHANNELS.find((c) => c.id === this.radioChannel) ?? RADIO_CHANNELS[1];
  }

  cycleRadioChannel(): RadioChannelInfo {
    const curIdx = RADIO_CHANNELS.findIndex((c) => c.id === this.radioChannel);
    const next = RADIO_CHANNELS[(curIdx + 1) % RADIO_CHANNELS.length];
    this.radioChannel = next.id;
    this.musicPlaying = next.id !== 'hearth';
    // Radio (music channels) and 1956 Vinyl Phonograph are mutually exclusive
    if (next.id !== 'hearth' && this.vinylPlaying) {
      this.stopVinyl(true);
    }
    if (!this.enabled) {
      this.enable();
    }
    this.playRadioStatic();
    this.updateMix();
    if (this.enabled) {
      this.startSchedulers();
    }
    return next;
  }

  setOnVinylStateChange(cb: ((playing: boolean, track: VinylTrackInfo | null) => void) | null): void {
    this.onVinylStateChange = cb;
  }

  isVinylPlaying(): boolean {
    return this.vinylPlaying;
  }

  getCurrentVinylTrack(): VinylTrackInfo | null {
    if (!this.vinylPlaying || this.vinylTrackIndex < 0) return null;
    return VINYL_TRACKS[this.vinylTrackIndex] ?? null;
  }

  /**
   * Cycles 1956 Vinyl Phonograph: Track 1 -> Track 2 -> Track 3 -> Stop.
   * Automatically pauses vacuum-tube radio when vinyl begins playing.
   */
  cycleVinylTrack(): { playing: boolean; track: VinylTrackInfo | null; pausedRadio: boolean } {
    if (!this.enabled) {
      this.enable();
    }
    if (!this.vinylPlaying) {
      this.vinylTrackIndex = 0;
      this.vinylPlaying = true;
    } else if (this.vinylTrackIndex < VINYL_TRACKS.length - 1) {
      this.vinylTrackIndex += 1;
    } else {
      this.stopVinyl(true);
      this.playVinylNeedleDrop(false);
      return { playing: false, track: null, pausedRadio: false };
    }

    const pausedRadio = this.musicPlaying && this.radioChannel !== 'hearth';
    if (pausedRadio) {
      this.musicPlaying = false;
    }

    const track = VINYL_TRACKS[this.vinylTrackIndex];
    this.vinylStepIndex = 0;
    this.ensureVinylBus();
    this.playVinylNeedleDrop(true);
    this.startVinylScheduler();
    this.onVinylStateChange?.(true, track);
    return { playing: true, track, pausedRadio };
  }

  stopVinyl(notify = true): void {
    const wasPlaying = this.vinylPlaying;
    this.vinylPlaying = false;
    this.vinylTrackIndex = -1;
    if (this.vinylTimer !== null) {
      window.clearTimeout(this.vinylTimer);
      this.vinylTimer = null;
    }
    if (this.vinylCrackleTimer !== null) {
      window.clearTimeout(this.vinylCrackleTimer);
      this.vinylCrackleTimer = null;
    }
    if (this.ctx && this.vinylHissGain) {
      const now = this.ctx.currentTime;
      this.vinylHissGain.gain.cancelScheduledValues(now);
      this.vinylHissGain.gain.setTargetAtTime(0.0001, now, 0.14);
    }
    if (notify && wasPlaying) {
      this.onVinylStateChange?.(false, null);
    }
  }

  toggle(): boolean {
    if (!this.enabled) {
      this.enable();
    } else {
      this.disable();
    }
    return this.enabled;
  }

  private resumeContextIfNeeded(): void {
    if (!this.ctx) return;
    const st = this.ctx.state as string;
    if (st === 'suspended' || st === 'interrupted') {
      void this.ctx.resume().catch(() => {
        // Browser may require fresh user gesture; will resume on next interaction
      });
    }
  }

  /** Pause/resume AudioContext cleanly when browser tab is backgrounded/foregrounded */
  setPageHidden(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) {
      if (this.enabled && this.ctx.state === 'running') {
        this.pausedByVisibility = true;
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.pausedByVisibility) {
      this.pausedByVisibility = false;
      if (this.enabled) {
        this.resumeContextIfNeeded();
      }
    }
  }

  enable(): void {
    if (this.enabled) {
      this.resumeContextIfNeeded();
      return;
    }
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildAmbientGraph();
    }
    this.pausedByVisibility = false;
    this.resumeContextIfNeeded();
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.cancelScheduledValues(now);
    this.masterGain?.gain.setTargetAtTime(0.62, now, 0.25);
    this.updateMix();
    this.startSchedulers();
  }

  disable(): void {
    if (!this.enabled) return;
    this.enabled = false;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.2);
    }
    this.stopSchedulers();
    this.stopVinyl(true);
  }

  setIndoorAmbience(indoor: boolean): void {
    this.indoorBias = indoor ? 1 : 0;
    this.updateMix();
  }

  nextMelody(): string {
    this.melodyIndex = (this.melodyIndex + 1) % MELODIES.length;
    this.noteIndex = 0;
    if (!this.enabled) {
      this.enable();
    }
    this.playSparkleChime();
    return this.getCurrentMelodyName();
  }

  private updateMix(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const windTarget = this.indoorBias > 0.5 ? 0.045 : 0.14;
    const hearthTarget = this.indoorBias > 0.5 ? 0.24 : 0.06;
    this.windGain?.gain.setTargetAtTime(windTarget, now, 0.45);
    this.hearthGain?.gain.setTargetAtTime(hearthTarget, now, 0.45);
  }

  private buildAmbientGraph(): void {
    const ctx = this.ctx!;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(ctx.destination);

    // 2s noise buffer for winter wind + warm hearth bed
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    // Soft winter wind
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 1.6;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.14;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 170;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.14;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // Warm fireplace low rumble
    const hearthSrc = ctx.createBufferSource();
    hearthSrc.buffer = noiseBuffer;
    hearthSrc.loop = true;
    const hearthFilter = ctx.createBiquadFilter();
    hearthFilter.type = 'lowpass';
    hearthFilter.frequency.value = 180;
    this.hearthGain = ctx.createGain();
    this.hearthGain.gain.value = 0.08;
    hearthSrc.connect(hearthFilter);
    hearthFilter.connect(this.hearthGain);
    this.hearthGain.connect(this.masterGain);
    hearthSrc.start();

    // Music-box bus with warm 1950s tape rolloff + gentle echo
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.24;
    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 2900;

    const delay = ctx.createDelay();
    delay.delayTime.value = 0.28;
    const delayFb = ctx.createGain();
    delayFb.gain.value = 0.26;
    delay.connect(delayFb);
    delayFb.connect(delay);

    this.musicGain.connect(warmFilter);
    warmFilter.connect(this.masterGain);
    warmFilter.connect(delay);
    delay.connect(this.masterGain);
  }

  private startSchedulers(): void {
    this.stopSchedulers();
    const stepMusic = () => {
      if (!this.enabled || !this.ctx) return;
      if (!this.musicPlaying || this.radioChannel === 'hearth') {
        this.melodyTimer = window.setTimeout(stepMusic, 700);
        return;
      }

      if (this.radioChannel === 'jazz') {
        const chord = JAZZ_CHORDS[this.jazzChordIndex];
        this.playWarmJazzChord(chord, 2.35);
        this.jazzChordIndex = (this.jazzChordIndex + 1) % JAZZ_CHORDS.length;
        this.melodyTimer = window.setTimeout(stepMusic, 2250);
        return;
      }

      const melody = MELODIES[this.melodyIndex];
      const note = melody.notes[this.noteIndex];
      const secPerBeat = 60 / melody.tempo;

      if (note.midi > 0) {
        this.playMusicBoxTone(midiToFreq(note.midi), note.beats * secPerBeat);
        // Gentle bass harmony on bar accents
        if (this.noteIndex % 4 === 0) {
          this.playMusicBoxTone(midiToFreq(note.midi - 12), note.beats * secPerBeat * 1.4, 0.35);
        }
      }

      this.noteIndex = (this.noteIndex + 1) % melody.notes.length;
      if (this.noteIndex === 0) {
        this.melodyIndex = (this.melodyIndex + 1) % MELODIES.length;
      }

      this.melodyTimer = window.setTimeout(stepMusic, Math.max(160, note.beats * secPerBeat * 1000));
    };
    this.melodyTimer = window.setTimeout(stepMusic, 350);

    // Random wood fire crackle pops
    const stepCrackle = () => {
      if (!this.enabled || !this.ctx) return;
      if (Math.random() < (this.indoorBias > 0.5 ? 0.72 : 0.32)) {
        this.playCracklePop(this.indoorBias > 0.5 ? 0.14 : 0.05);
      }
      this.crackleTimer = window.setTimeout(stepCrackle, 190 + Math.random() * 480);
    };
    this.crackleTimer = window.setTimeout(stepCrackle, 500);
  }

  private stopSchedulers(): void {
    if (this.melodyTimer !== null) {
      window.clearTimeout(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (this.crackleTimer !== null) {
      window.clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
  }

  private playMusicBoxTone(freq: number, dur: number, vel = 0.7): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = this.ctx.createGain();
    overGain.gain.value = 0.22;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16 * vel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + Math.min(2.2, dur + 0.6));

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.musicGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + Math.min(2.3, dur + 0.65));
    overtone.stop(now + Math.min(2.3, dur + 0.65));
  }

  private playWarmJazzChord(midis: number[], dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    midis.forEach((m, idx) => {
      const t = now + idx * 0.045; // soft brushed jazz piano arpeggio roll
      const freq = midiToFreq(m);
      const osc = this.ctx!.createOscillator();
      const sub = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(freq * 2, t);
      const subG = this.ctx!.createGain();
      subG.gain.value = 0.08;

      lp.type = 'lowpass';
      lp.frequency.value = 1350;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.075 : 0.055, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0004, t + dur);

      osc.connect(lp);
      sub.connect(subG);
      subG.connect(lp);
      lp.connect(g);
      g.connect(this.musicGain!);

      osc.start(t);
      sub.start(t);
      osc.stop(t + dur + 0.06);
      sub.stop(t + dur + 0.06);
    });
  }

  private playCracklePop(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(900 + Math.random() * 1900, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.025);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  private ensureSfxReady(): AudioContext | null {
    if (!this.enabled || !this.ctx || !this.masterGain) return null;
    this.resumeContextIfNeeded();
    return this.ctx;
  }

  playDoorbell(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const freqs = [659.25, 523.25];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.26);
      g.gain.setValueAtTime(0.0001, now + idx * 0.26);
      g.gain.linearRampToValueAtTime(0.24, now + idx * 0.26 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.26 + 0.9);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.26);
      osc.stop(now + idx * 0.26 + 0.95);
    });
  }

  playSantaSleighBells(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Sparkling jingle bell cascade
    const bellFreqs = [2093, 2637, 3136, 2349, 2794, 3520, 2637, 3136, 3951];
    bellFreqs.forEach((f, i) => {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(f * 1.503, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
      osc.connect(g);
      osc2.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + 0.48);
      osc2.stop(t + 0.48);
    });
  }

  playCarHorn(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Classic 1950s dual-tone warm horn (F4 + A4)
    const tones = [349.23, 440.0];
    for (const f of tones) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.1, now + 0.03);
      g.gain.setValueAtTime(0.1, now + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  playSparkleChime(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [1046.5, 1318.5, 1568.0, 2093.0].forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  playSwitchClick(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.035);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.04);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playFireplaceWhoosh(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      window.setTimeout(() => this.playCracklePop(0.16), i * 55);
    }
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.45);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.5);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  /** Warm doorway threshold foley: soft oak door hush + cozy hearth draft + delicate brass chime overtone. */
  playDoorThresholdWarmth(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Soft heavy oak door push warmth (low resonant swell)
    const woodOsc = ctx.createOscillator();
    const woodGain = ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(92, now);
    woodOsc.frequency.exponentialRampToValueAtTime(52, now + 0.42);
    woodGain.gain.setValueAtTime(0.0008, now);
    woodGain.gain.linearRampToValueAtTime(0.11, now + 0.09);
    woodGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.46);
    woodOsc.connect(woodGain);
    woodGain.connect(this.masterGain);
    woodOsc.start(now);
    woodOsc.stop(now + 0.48);

    // 2. Cozy indoor air draft carrying distant fireplace warmth
    const dur = 0.82;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.045 * white) / 1.045;
      data[i] = lastOut * 2.8;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(0.95, now);
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(680, now + 0.28);
    filter.frequency.exponentialRampToValueAtTime(280, now + dur);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0008, now);
    airGain.gain.linearRampToValueAtTime(0.075, now + 0.18);
    airGain.gain.exponentialRampToValueAtTime(0.0006, now + dur);

    noise.connect(filter);
    filter.connect(airGain);
    airGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + dur + 0.04);

    // 3. Two subtle hearth crackles welcoming you inside
    window.setTimeout(() => this.playCracklePop(0.075), 140);
    window.setTimeout(() => this.playCracklePop(0.06), 360);

    // 4. Delicate warm welcome harmonic shimmer (velvet brass-bell overtone)
    [659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const start = now + 0.12 + idx * 0.11;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.032 : 0.02, start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0004, start + 1.05);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 1.1);
    });
  }

  playCameraShutter(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [0, 0.075].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 1800 : 1200, now + offset);
      osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.04);
      g.gain.setValueAtTime(0.13, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0005, now + offset + 0.05);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.055);
    });
  }

  playGiftPop(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.12);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
    window.setTimeout(() => this.playSparkleChime(), 75);
  }

  playCocoaClink(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(1950, now + 0.18);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playShootingStar(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1960, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.55);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.6);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  /** Vintage 1950s miniature steam train dual-tone whistle + rhythmic chuff puff */
  playTrainWhistle(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Two classic steam whistle blasts ("Toot-Toot!") using warm fifth/third organ pipes
    const blasts: Array<[number, number]> = [
      [0.0, 0.24],
      [0.32, 0.42],
    ];
    for (const [startOff, dur] of blasts) {
      for (const freq of [587.33, 739.99, 880.0]) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * 0.985, now + startOff);
        osc.frequency.linearRampToValueAtTime(freq, now + startOff + 0.04);
        filter.type = 'bandpass';
        filter.frequency.value = freq * 1.15;
        filter.Q.value = 2.2;
        g.gain.setValueAtTime(0.0001, now + startOff);
        g.gain.linearRampToValueAtTime(0.085, now + startOff + 0.035);
        g.gain.setValueAtTime(0.08, now + startOff + dur - 0.06);
        g.gain.exponentialRampToValueAtTime(0.0004, now + startOff + dur);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        osc.start(now + startOff);
        osc.stop(now + startOff + dur + 0.03);
      }
    }
    // 4 rhythmic miniature track click-clacks
    for (let i = 0; i < 4; i++) {
      const t = now + 0.78 + i * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 320 : 250, t);
      osc.frequency.exponentialRampToValueAtTime(85, t + 0.035);
      g.gain.setValueAtTime(0.075, t);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.04);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.045);
    }
  }

  /** Vintage 1956 4-4-0 steam locomotive brass bell ("Clang-Clang!") */
  playTrainBell(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const strikes = [0.0, 0.31];
    const partials: Array<[number, number, number]> = [
      [1046.5, 0.085, 0.85], // C6 fundamental
      [2093.0, 0.042, 0.55], // octave
      [2520.0, 0.028, 0.42], // metallic bell overtone
      [3136.0, 0.018, 0.32], // shimmer harmonic
    ];
    for (const off of strikes) {
      for (const [freq, amp, dur] of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + off);
        g.gain.setValueAtTime(0.0001, now + off);
        g.gain.linearRampToValueAtTime(amp, now + off + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0003, now + off + dur);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + off);
        osc.stop(now + off + dur + 0.03);
      }
    }
  }

  /** High-pressure steam cylinder hiss release */
  playTrainSteamHiss(duration = 0.72): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const sampleRate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * (duration + 0.08)));
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + duration);
    filter.Q.value = 1.25;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0004, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.05);
  }

  /** Gentle rhythmic miniature steam chug-chug puff synchronized with locomotive speed */
  playTrainChug(speedRatio = 0.5): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.095;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540 + speedRatio * 480;
    filter.Q.value = 1.6;

    const g = ctx.createGain();
    const vol = 0.016 + Math.min(1, speedRatio) * 0.016;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0003, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Cozy low-frequency cat purr (26Hz amplitude-modulated warm rumble) */
  playCatPurr(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = 1.85;
    const carrier = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(64, now);
    sub.type = 'sine';
    sub.frequency.setValueAtTime(32, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24.5, now);
    lfoGain.gain.value = 0.065;

    filter.type = 'lowpass';
    filter.frequency.value = 210;

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.11, now + 0.28);
    amp.gain.setValueAtTime(0.10, now + dur - 0.45);
    amp.gain.exponentialRampToValueAtTime(0.0004, now + dur);

    lfo.connect(lfoGain);
    lfoGain.connect(amp.gain);
    carrier.connect(filter);
    sub.connect(filter);
    filter.connect(amp);
    amp.connect(this.masterGain);

    carrier.start(now);
    sub.start(now);
    lfo.start(now);
    carrier.stop(now + dur + 0.05);
    sub.stop(now + dur + 0.05);
    lfo.stop(now + dur + 0.05);
  }

  /** Crisp gingerbread cookie crunch bite + subtle warm milk sip */
  playCookieBite(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Short crisp filtered noise burst for cookie crunch
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.8) * (0.55 + 0.45 * Math.sin(i * 0.09));
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /**
   * Warm papercraft card-flap synth (adapted from xikhar/papercraft FLAP_PRESETS.warm):
   * Cotton-paper brush + fine paper-fibre grains + low-pass warmth (~1620 Hz) + gentle air thump.
   */
  private triggerWarmPaperFlap(size = 0.55, up = true, gainScale = 1.0): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const s = Math.max(0, Math.min(1, size));
    const dur = (0.115 + s * 0.095) * (up ? 1.0 : 0.92);
    const len = Math.max(128, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    const sr = ctx.sampleRate;
    const tauSlow = dur / 2.2;
    const tauFast = dur / 8.0;
    const stopIdx = Math.floor(len * (up ? 0.48 : 0.56));

    // Organic lumpy paper brush + micro fibre crackle + soft latch pat
    let smoothNoise = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = 0.58 * Math.exp(-t / tauSlow) + 0.42 * Math.exp(-t / tauFast);
      const attack = Math.min(1, t / (up ? 0.0032 : 0.0056));
      const lump = 0.65 + 0.35 * Math.sin(t * 95 + s * 4.2);
      const raw = Math.random() * 2 - 1;
      smoothNoise += 0.28 * (raw - smoothNoise);
      let sample = smoothNoise * env * attack * lump * 0.72;
      // Sparse cotton-paper fibre micro grains
      if (Math.random() < (up ? 0.016 : 0.01)) {
        sample += (Math.random() * 2 - 1) * env * 0.45;
      }
      // Subtle upright latch quiver or landing pat
      const dStop = Math.abs(i - stopIdx);
      if (dStop < 70) {
        sample += (Math.random() * 2 - 1) * (1 - dStop / 70) * (up ? 0.24 : 0.32) * env;
      }
      ch[i] = sample;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(up ? 390 : 310, now);
    hp.Q.value = 0.7;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(up ? 1320 - s * 280 : 1080 - s * 220, now);
    bp.frequency.linearRampToValueAtTime(up ? 1680 - s * 240 : 880, now + dur);
    bp.Q.value = 0.85;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1620, now);
    lp.Q.value = 0.65;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18 * (0.65 + 0.35 * s) * (up ? 1.0 : 0.85) * gainScale, now);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    // Subtle cardstock fold-crease low thump for larger layers
    if (s > 0.32) {
      const thumpOsc = ctx.createOscillator();
      const thumpG = ctx.createGain();
      thumpOsc.type = 'triangle';
      thumpOsc.frequency.setValueAtTime(up ? 235 - s * 45 : 185, now);
      thumpOsc.frequency.exponentialRampToValueAtTime(98, now + 0.048);
      thumpG.gain.setValueAtTime(0.042 * s * gainScale, now);
      thumpG.gain.exponentialRampToValueAtTime(0.0004, now + 0.055);
      thumpOsc.connect(thumpG);
      thumpG.connect(this.masterGain);
      thumpOsc.start(now);
      thumpOsc.stop(now + 0.06);
    }
  }

  /** Papercraft layered pop-up flap sound with >= 500ms spacing guard against overlap. */
  playStorybookPopFlap(size = 0.56, up = true): void {
    const nowMs = performance.now();
    if (nowMs - this.lastStorybookFlapMs < 500) return;
    this.lastStorybookFlapMs = nowMs;
    this.triggerWarmPaperFlap(size, up, 0.82);
  }

  /** Soft storybook page flip swoosh (warm papercraft stock) + gentle celesta fairy sparkle */
  playBookFlip(mode: 'next' | 'prev' | 'open' | 'close' = 'next'): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const isClose = mode === 'close';
    this.lastStorybookFlapMs = performance.now();
    this.triggerWarmPaperFlap(mode === 'open' || isClose ? 0.78 : 0.62, !isClose, 1.0);

    // Restrained celesta fairy notes matching flip direction
    const notes = isClose
      ? [1174.66, 987.77, 783.99]
      : mode === 'prev'
        ? [1318.51, 1174.66, 987.77, 1174.66]
        : [783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((f, idx) => {
      const t = now + 0.09 + idx * 0.068;
      const osc = ctx.createOscillator();
      const ng = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(isClose ? 0.055 : 0.072, t + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0004, t + 0.48);
      osc.connect(ng);
      ng.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  /** Gently ducks living-room BGM/vinyl by 25% during immersive storybook inspection without clashing with piano/finale. */
  setStorybookDucking(active: boolean): void {
    this.storybookDucking = active;
    if (!this.ctx || !this.enabled) return;
    if (this.pianoSessionDucking || this.finaleDucking) return;
    const now = this.ctx.currentTime;
    if (this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(active ? 0.18 : 0.24, now, active ? 0.24 : 0.42);
    }
    if (this.vinylBus) {
      this.vinylBus.gain.cancelScheduledValues(now);
      this.vinylBus.gain.setTargetAtTime(active ? 0.255 : 0.34, now, active ? 0.24 : 0.42);
    }
  }

  /** Stage 1: Warm brass chapel bell chime with rich vintage harmonics */
  playStorybookChurchBell(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const partials: Array<[number, number, number]> = [
      [523.25, 0.11, 1.9],
      [1046.5, 0.062, 1.35],
      [1567.98, 0.036, 0.95],
      [2093.0, 0.022, 0.62],
    ];
    for (const [freq, amp, dec] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0003, now + dec);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dec + 0.05);
    }
  }

  /** Stage 1: Soft 3-voice Silent Night carol hum chord */
  playStorybookChoirHum(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1150, now);
    lp.connect(this.masterGain);

    const voices = [
      [392.0, 440.0, 392.0], // G4 -> A4 -> G4
      [329.63, 349.23, 329.63], // E4 -> F4 -> E4
      [261.63, 293.66, 261.63], // C4 -> D4 -> C4
    ];
    voices.forEach((notes, vIdx) => {
      notes.forEach((f, step) => {
        const t = now + step * 0.34;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = vIdx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vIdx === 0 ? 0.045 : 0.035, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0004, t + 0.46);
        osc.connect(g);
        g.connect(lp);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    });
  }

  /** Stage 2: Crisp sparkling reindeer sleigh bells + rising magic shimmer */
  playStorybookSleighBells(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const hits = [0, 0.085, 0.17, 0.28, 0.38, 0.5];
    hits.forEach((off, idx) => {
      const t = now + off;
      [2793.83, 3520.0, 4186.01].forEach((f, k) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * (1 + (idx % 3) * 0.035), t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.032 / (k + 1), t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0003, t + 0.16);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    });
  }

  /** Stage 2: Cozy chimney puff + warm hearth snap */
  playStorybookChimneyPuff(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI) * Math.exp(-u * 2.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(210, now + 0.21);
    lp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    // Cute soft pop bubble
    const pop = ctx.createOscillator();
    const pg = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(260, now + 0.02);
    pop.frequency.exponentialRampToValueAtTime(480, now + 0.09);
    pg.gain.setValueAtTime(0.06, now + 0.02);
    pg.gain.exponentialRampToValueAtTime(0.0005, now + 0.11);
    pop.connect(pg);
    pg.connect(this.masterGain);
    pop.start(now + 0.02);
    pop.stop(now + 0.12);
  }

  /** Stage 2: Spinning brass weathervane whir + crystalline wind chime */
  playStorybookWeathervane(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [1318.51, 1567.98, 2093.0, 2637.02].forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.048, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.42);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Stage 3: Ascending music-box arpeggio synced with the tri-color tree light wave */
  playStorybookTreeChime(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 2093.0];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.072;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.068, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.65);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  /** Stage 3: Crisp ice-blade carve + bright icy glockenspiel twinkle */
  playStorybookSkateShimmer(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2800, now);
    hp.frequency.linearRampToValueAtTime(4200, now + 0.15);
    hp.Q.value = 2.6;
    const ng = ctx.createGain();
    ng.gain.value = 0.07;
    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);

    [1975.53, 2637.02, 3135.96].forEach((f, idx) => {
      const t = now + 0.04 + idx * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.32);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  /** Stage 3: Playful snowman hat pop + cheerful tiny jingle */
  playStorybookSnowmanPop(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.09);
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.13);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);

    [1174.66, 1567.98].forEach((f, idx) => {
      const t = now + 0.14 + idx * 0.09;
      const bell = ctx.createOscillator();
      const bg = ctx.createGain();
      bell.type = 'triangle';
      bell.frequency.setValueAtTime(f, t);
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.048, t + 0.008);
      bg.gain.exponentialRampToValueAtTime(0.0004, t + 0.28);
      bell.connect(bg);
      bg.connect(this.masterGain!);
      bell.start(t);
      bell.stop(t + 0.3);
    });
  }

  /** Stage 3: Cozy hot-cocoa steam hiss + warm ceramic mug clink */
  playStorybookCocoaSteam(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.32);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI) * 0.65;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.linearRampToValueAtTime(2200, now + 0.3);
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.value = 0.075;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    // Ceramic clink
    const clink = ctx.createOscillator();
    const cg = ctx.createGain();
    clink.type = 'sine';
    clink.frequency.setValueAtTime(1760, now + 0.05);
    cg.gain.setValueAtTime(0.0001, now + 0.05);
    cg.gain.linearRampToValueAtTime(0.052, now + 0.056);
    cg.gain.exponentialRampToValueAtTime(0.0004, now + 0.26);
    clink.connect(cg);
    cg.connect(this.masterGain);
    clink.start(now + 0.05);
    clink.stop(now + 0.28);
  }

  /** Stage 1: Playful puppy double yip + tiny brass collar bell + snow crunch */
  playStorybookPuppyYip(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Two cute muffled puppy yips
    [0.0, 0.19].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const base = idx === 0 ? 520 : 590;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.56, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 1.08, t + 0.125);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1180, t);
      bp.Q.value = 1.8;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.082, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.16);
    });
    // Tiny brass collar bell twinkle
    [2093.0, 2637.02].forEach((f, idx) => {
      const t = now + 0.08 + idx * 0.11;
      const bell = ctx.createOscillator();
      const bg = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(f, t);
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.032, t + 0.006);
      bg.gain.exponentialRampToValueAtTime(0.0004, t + 0.24);
      bell.connect(bg);
      bg.connect(this.masterGain!);
      bell.start(t);
      bell.stop(t + 0.26);
    });
  }

  /** Stage 2: Gentle wooden rowboat rock + icy lake droplet ripple */
  playStorybookBoatSplash(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Soft hollow wooden hull creak/rock
    const wood = ctx.createOscillator();
    const wg = ctx.createGain();
    wood.type = 'sine';
    wood.frequency.setValueAtTime(165, now);
    wood.frequency.exponentialRampToValueAtTime(225, now + 0.16);
    wood.frequency.exponentialRampToValueAtTime(148, now + 0.34);
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.linearRampToValueAtTime(0.055, now + 0.04);
    wg.gain.exponentialRampToValueAtTime(0.0004, now + 0.36);
    wood.connect(wg);
    wg.connect(this.masterGain);
    wood.start(now);
    wood.stop(now + 0.38);

    // Three crystalline ice-water ripples
    [880, 1174.66, 1567.98].forEach((f, idx) => {
      const t = now + 0.06 + idx * 0.11;
      const drop = ctx.createOscillator();
      const dg = ctx.createGain();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(f * 0.88, t);
      drop.frequency.exponentialRampToValueAtTime(f * 1.18, t + 0.09);
      dg.gain.setValueAtTime(0.0001, t);
      dg.gain.linearRampToValueAtTime(0.042, t + 0.01);
      dg.gain.exponentialRampToValueAtTime(0.0004, t + 0.28);
      drop.connect(dg);
      dg.connect(this.masterGain!);
      drop.start(t);
      drop.stop(t + 0.3);
    });
  }

  /** Stage 3: Festive miniature gift-sled jingle + bouncy parcel pop */
  playStorybookGiftSledJingle(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Soft bouncy box pop
    const pop = ctx.createOscillator();
    const pg = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(290, now);
    pop.frequency.exponentialRampToValueAtTime(610, now + 0.08);
    pg.gain.setValueAtTime(0.072, now);
    pg.gain.exponentialRampToValueAtTime(0.0004, now + 0.12);
    pop.connect(pg);
    pg.connect(this.masterGain);
    pop.start(now);
    pop.stop(now + 0.14);

    // Four crisp brass mini-sleigh bells cascading
    [1318.51, 1567.98, 1975.53, 2349.32].forEach((f, idx) => {
      const t = now + 0.04 + idx * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.32);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  /** Wooden nutcracker jaw clack x3 + snappy toy snare salute */
  playNutcrackerClack(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [0.0, 0.22, 0.44].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 2 ? 980 : 820, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.055);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.065);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.07);
    });
    // Cheerful brass salute fanfare pair
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const t = now + 0.56 + i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0004, t + (i === 2 ? 0.55 : 0.18));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  /** Christmas Eve Midnight Westminster Chime + rich resonant midnight bell tolls */
  playMidnightChime(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Classic 4-note Westminster quarter phrase + deep resonant midnight bell tolls!
    const phrase: Array<[number, number, number]> = [
      [659.25, 0.0, 0.75], // E5
      [523.25, 0.36, 0.75], // C5
      [587.33, 0.72, 0.75], // D5
      [392.00, 1.08, 1.15], // G4
      // 3 deep warm midnight bell tolls
      [261.63, 1.75, 1.6],
      [261.63, 2.55, 1.6],
      [261.63, 3.35, 2.2],
    ];
    for (const [f, off, dur] of phrase) {
      const t = now + off;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(f, t);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(f * 2.0, t);
      const g2 = ctx.createGain();
      g2.gain.value = 0.25;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(f < 300 ? 0.22 : 0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      osc1.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(this.masterGain);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + dur + 0.05);
      osc2.stop(t + dur + 0.05);
    }
  }

  /** Soft crystalline frost wipe swoosh on bay window */
  playFrostWipe(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.34);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env * 0.38;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(4200, now + 0.32);
    hp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.value = 0.16;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /** Vintage 1950s vacuum-tube radio dial static + tactile mechanical click */
  playRadioStatic(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Rotary dial click
    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(1450, now);
    click.frequency.exponentialRampToValueAtTime(240, now + 0.032);
    cg.gain.setValueAtTime(0.18, now);
    cg.gain.exponentialRampToValueAtTime(0.0005, now + 0.04);
    click.connect(cg);
    cg.connect(this.masterGain);
    click.start(now);
    click.stop(now + 0.045);

    // Warm FM tuning static swoosh
    const len = Math.floor(ctx.sampleRate * 0.36);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI) * (0.65 + 0.35 * Math.sin(i * 0.04));
      ch[i] = (Math.random() * 2 - 1) * env * 0.42;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now + 0.02);
    bp.frequency.exponentialRampToValueAtTime(2700, now + 0.22);
    bp.frequency.exponentialRampToValueAtTime(1150, now + 0.36);
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.value = 0.17;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now + 0.02);
  }

  /** Soft breath puff to extinguish a mantel candle */
  playCandleBlow(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.26);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(Math.sin((i / len) * Math.PI), 0.75);
      ch[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(680, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + 0.24);
    lp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.value = 0.22;
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /** Crisp match strike & tiny warm flame whoosh to relight candle */
  playCandleLight(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.4);
      ch[i] = (Math.random() * 2 - 1) * env * 0.55;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.value = 0.15;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    const osc = ctx.createOscillator();
    const fg = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.24);
    fg.gain.setValueAtTime(0.001, now + 0.05);
    fg.gain.linearRampToValueAtTime(0.11, now + 0.09);
    fg.gain.exponentialRampToValueAtTime(0.0005, now + 0.25);
    osc.connect(fg);
    fg.connect(this.masterGain);
    osc.start(now + 0.05);
    osc.stop(now + 0.27);
  }

  /** Stage-3 Cat collar golden Christmas jingle bell reward */
  playCatBellGift(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const freqs = [2349, 2794, 3136, 3520, 4186, 3136];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.42);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Grand 1956 Christmas Eve Miracle full-collection celesta & bell fanfare */
  playMiracleFanfare(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes: Array<[number, number, number]> = [
      [523.25, 0.0, 1.4],
      [659.25, 0.14, 1.4],
      [783.99, 0.28, 1.5],
      [1046.5, 0.42, 2.0],
      [987.77, 0.72, 1.2],
      [1046.5, 0.96, 1.6],
      [1318.5, 1.22, 2.2],
      [1567.98, 1.48, 2.6],
      [2093.0, 1.75, 2.8],
    ];
    for (const [f, off, dur] of notes) {
      const t = now + off;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      over.type = 'triangle';
      over.frequency.setValueAtTime(f * 2, t);
      const og = ctx.createGain();
      og.gain.value = 0.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
      osc.connect(g);
      over.connect(og);
      og.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      over.start(t);
      osc.stop(t + dur + 0.05);
      over.stop(t + dur + 0.05);
    }
    window.setTimeout(() => this.playSantaSleighBells(), 650);
  }

  /**
   * Plays a warm ~10.2s 1956 upright-piano rendition of Silent Night (3/4 waltz)
   * while gently ducking radio/music-box background music and restoring it afterwards.
   */
  playVintagePianoSilentNight(): void {
    if (!this.enabled) {
      this.enable();
    }
    if (!this.ctx || !this.masterGain) return;
    this.resumeContextIfNeeded();

    // Clear previous pending piano timers if re-triggered
    for (const id of this.pianoNoteTimers) {
      window.clearTimeout(id);
    }
    this.pianoNoteTimers = [];
    if (this.pianoDuckTimer !== null) {
      window.clearTimeout(this.pianoDuckTimer);
      this.pianoDuckTimer = null;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Gentle ducking on background radio/music-box bus
    if (this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(0.03, now, 0.18);
    }

    // Dedicated warm upright piano bus (lowpass + gentle room delay)
    const pianoBus = ctx.createGain();
    pianoBus.gain.value = 0.72;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2250;
    lp.Q.value = 0.65;

    const roomDelay = ctx.createDelay();
    roomDelay.delayTime.value = 0.14;
    const roomWet = ctx.createGain();
    roomWet.gain.value = 0.22;

    pianoBus.connect(lp);
    lp.connect(this.masterGain);
    lp.connect(roomDelay);
    roomDelay.connect(roomWet);
    roomWet.connect(this.masterGain);

    const triggerPianoNote = (midi: number, offsetSec: number, durSec: number, vel: number) => {
      const t = now + offsetSec;
      const freq = midiToFreq(midi);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      const g = ctx.createGain();
      const g2 = ctx.createGain();
      const g3 = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, t);
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3, t);

      g2.gain.value = 0.22;
      g3.gain.value = 0.06;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16 * vel, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.065 * vel, t + Math.min(0.28, durSec * 0.35));
      g.gain.exponentialRampToValueAtTime(0.0004, t + durSec);

      osc1.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      osc3.connect(g3);
      g3.connect(g);
      g.connect(pianoBus);

      osc1.start(t);
      osc2.start(t);
      osc3.start(t);
      osc1.stop(t + durSec + 0.06);
      osc2.stop(t + durSec + 0.06);
      osc3.stop(t + durSec + 0.06);
    };

    // Silent Night opening phrases in C major (~10.2s total at 0.56s/beat)
    const beat = 0.56;
    const events: Array<{ b: number; midi: number; len: number; vel: number }> = [
      // Bar 1-2: C chord + G-A-G-E
      { b: 0.0, midi: 48, len: 2.8, vel: 0.52 },
      { b: 0.5, midi: 55, len: 2.2, vel: 0.42 },
      { b: 1.0, midi: 60, len: 1.9, vel: 0.40 },
      { b: 0.0, midi: 67, len: 1.5, vel: 0.88 },
      { b: 1.5, midi: 69, len: 0.55, vel: 0.78 },
      { b: 2.0, midi: 67, len: 1.0, vel: 0.82 },
      { b: 3.0, midi: 52, len: 2.6, vel: 0.46 },
      { b: 3.0, midi: 64, len: 2.8, vel: 0.86 },

      // Bar 3-4: C chord + G-A-G-E
      { b: 6.0, midi: 48, len: 2.8, vel: 0.52 },
      { b: 6.5, midi: 55, len: 2.2, vel: 0.42 },
      { b: 7.0, midi: 60, len: 1.9, vel: 0.40 },
      { b: 6.0, midi: 67, len: 1.5, vel: 0.88 },
      { b: 7.5, midi: 69, len: 0.55, vel: 0.78 },
      { b: 8.0, midi: 67, len: 1.0, vel: 0.82 },
      { b: 9.0, midi: 52, len: 2.5, vel: 0.46 },
      { b: 9.0, midi: 64, len: 2.8, vel: 0.86 },

      // Bar 5-6: G7 chord + D5-D5-B4
      { b: 12.0, midi: 43, len: 2.9, vel: 0.52 },
      { b: 12.5, midi: 55, len: 2.2, vel: 0.40 },
      { b: 13.0, midi: 59, len: 2.0, vel: 0.38 },
      { b: 12.0, midi: 74, len: 1.9, vel: 0.90 },
      { b: 14.0, midi: 74, len: 1.0, vel: 0.84 },
      { b: 15.0, midi: 53, len: 2.4, vel: 0.42 },
      { b: 15.0, midi: 71, len: 2.8, vel: 0.86 },

      // Bar 7-8: C chord + C5-C5-G4 resolve
      { b: 18.0, midi: 48, len: 3.4, vel: 0.54 },
      { b: 18.5, midi: 55, len: 2.8, vel: 0.42 },
      { b: 19.0, midi: 60, len: 2.4, vel: 0.40 },
      { b: 18.0, midi: 72, len: 1.9, vel: 0.90 },
      { b: 20.0, midi: 72, len: 1.0, vel: 0.82 },
      { b: 21.0, midi: 64, len: 2.6, vel: 0.46 },
      { b: 21.0, midi: 67, len: 3.2, vel: 0.86 },
    ];

    for (const ev of events) {
      triggerPianoNote(ev.midi, ev.b * beat, Math.max(0.45, ev.len * beat * 1.15), ev.vel);
    }

    // Restore background music smoothly after ~10.8s (unless interactive piano studio is open)
    this.pianoDuckTimer = window.setTimeout(() => {
      this.pianoDuckTimer = null;
      if (this.ctx && this.musicGain && this.enabled && !this.pianoSessionDucking) {
        this.musicGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.45);
      }
    }, 10800);
  }

  /** Lazily creates and caches the warm 1956 upright-piano audio bus (LPF + room ambience). */
  private ensurePianoBus(): { ctx: AudioContext; bus: GainNode } | null {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return null;
    if (!this.pianoBus) {
      const bus = ctx.createGain();
      bus.gain.value = 0.78;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2480;
      lp.Q.value = 0.65;

      const roomDelay = ctx.createDelay();
      roomDelay.delayTime.value = 0.135;
      const roomWet = ctx.createGain();
      roomWet.gain.value = 0.21;

      bus.connect(lp);
      lp.connect(this.masterGain);
      lp.connect(roomDelay);
      roomDelay.connect(roomWet);
      roomWet.connect(this.masterGain);
      this.pianoBus = bus;
    }
    return { ctx, bus: this.pianoBus };
  }

  /** Smoothly ducks or restores background radio/music-box & vinyl while the interactive piano studio is open. */
  setPianoDucking(active: boolean): void {
    this.pianoSessionDucking = active;
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const restoreMusic = this.storybookDucking ? 0.18 : 0.24;
    const restoreVinyl = this.storybookDucking ? 0.255 : 0.34;
    if (this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(active ? 0.025 : restoreMusic, now, active ? 0.16 : 0.42);
    }
    if (this.vinylBus) {
      this.vinylBus.gain.cancelScheduledValues(now);
      this.vinylBus.gain.setTargetAtTime(active ? 0.03 : restoreVinyl, now, active ? 0.16 : 0.42);
    }
  }

  /** Plays a single warm 1956 vintage upright-piano note in real time with hammer warmth. */
  playVintagePianoNote(midi: number, velocity = 0.88, durationSec = 1.45): void {
    const ready = this.ensurePianoBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const t = ctx.currentTime;
    const freq = midiToFreq(midi);
    const vel = Math.max(0.15, Math.min(1.15, velocity));

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();
    const g3 = ctx.createGain();

    // Warm upright timbre: fundamental triangle + slightly detuned 2nd & 3rd harmonics
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0012, t);
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2.9985, t);

    g2.gain.value = 0.24;
    g3.gain.value = 0.07;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.19 * vel, t + 0.011);
    g.gain.exponentialRampToValueAtTime(0.072 * vel, t + Math.min(0.26, durationSec * 0.34));
    g.gain.exponentialRampToValueAtTime(0.0004, t + durationSec);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    osc3.connect(g3);
    g3.connect(g);
    g.connect(bus);

    osc1.start(t);
    osc2.start(t);
    osc3.start(t);
    osc1.stop(t + durationSec + 0.06);
    osc2.stop(t + durationSec + 0.06);
    osc3.stop(t + durationSec + 0.06);

    // Subtle felt hammer thump for authentic upright piano attack
    const hammer = ctx.createOscillator();
    const hg = ctx.createGain();
    hammer.type = 'sine';
    hammer.frequency.setValueAtTime(Math.min(280, freq * 0.45), t);
    hammer.frequency.exponentialRampToValueAtTime(55, t + 0.032);
    hg.gain.setValueAtTime(0.0001, t);
    hg.gain.linearRampToValueAtTime(0.028 * vel, t + 0.004);
    hg.gain.exponentialRampToValueAtTime(0.0003, t + 0.038);
    hammer.connect(hg);
    hg.connect(bus);
    hammer.start(t);
    hammer.stop(t + 0.045);
  }

  /** Plays a scheduled piano demo sequence and invokes callbacks per note for UI/3D sync. */
  playPianoDemoSequence(
    steps: Array<{ midi: number; delayMs: number; durationSec?: number; vel?: number }>,
    onStep?: (index: number, midi: number) => void,
    onDone?: () => void
  ): void {
    this.stopPianoDemo();
    let maxDelay = 0;
    steps.forEach((step, idx) => {
      maxDelay = Math.max(maxDelay, step.delayMs);
      const id = window.setTimeout(() => {
        this.playVintagePianoNote(step.midi, step.vel ?? 0.86, step.durationSec ?? 1.25);
        onStep?.(idx, step.midi);
      }, step.delayMs);
      this.pianoNoteTimers.push(id);
    });
    const doneId = window.setTimeout(() => {
      this.pianoNoteTimers = [];
      onDone?.();
    }, maxDelay + 750);
    this.pianoNoteTimers.push(doneId);
  }

  /** Stops any currently playing interactive piano demo sequence. */
  stopPianoDemo(): void {
    for (const id of this.pianoNoteTimers) {
      window.clearTimeout(id);
    }
    this.pianoNoteTimers = [];
  }

  /** Soft wooden rocking-horse floor thump & warm wood creak */
  playWoodRockCreak(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const thumps = [0.0, 0.38, 0.78];
    for (let i = 0; i < thumps.length; i++) {
      const t = now + thumps[i];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125 - i * 10, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11 / (1 + i * 0.35), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  /** Crisp glass jar clink with rattling peppermint candies */
  playCandyJarClink(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const clinks = [
      { t: 0.0, f: 2480, v: 0.075 },
      { t: 0.06, f: 3120, v: 0.06 },
      { t: 0.13, f: 2740, v: 0.055 },
      { t: 0.21, f: 3360, v: 0.042 },
    ];
    for (const c of clinks) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.f, now + c.t);
      osc.frequency.exponentialRampToValueAtTime(c.f * 0.94, now + c.t + 0.16);
      g.gain.setValueAtTime(0.0001, now + c.t);
      g.gain.linearRampToValueAtTime(c.v, now + c.t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0003, now + c.t + 0.22);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + c.t);
      osc.stop(now + c.t + 0.24);
    }
  }

  /** Delicate 1956 wind-up carousel music box arpeggio */
  playMusicBoxCarousel(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [1046.5, 1318.5, 1568.0, 2093.0, 1568.0, 1760.0, 1568.0];
    notes.forEach((freq, i) => {
      const t = now + i * 0.155;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      overtone.frequency.setValueAtTime(freq * 2.0, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.068, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 0.58);
      const ovGain = ctx.createGain();
      ovGain.gain.value = 0.22;
      osc.connect(g);
      overtone.connect(ovGain);
      ovGain.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      overtone.start(t);
      osc.stop(t + 0.62);
      overtone.stop(t + 0.62);
    });
  }

  /** Subtle vintage brass lantern toggle click */
  playLanternClick(on: boolean): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1420 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 1860 : 620, now + 0.045);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0003, now + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private ensureVinylBus(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.vinylBus) return;
    const bus = ctx.createGain();
    bus.gain.value = this.pianoSessionDucking ? 0.03 : 0.34;
    // Authentic 1956 gramophone horn midrange warmth (band-limited 180Hz - 3400Hz)
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 165;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    lp.Q.value = 0.85;
    bus.connect(hp);
    hp.connect(lp);
    lp.connect(this.masterGain);
    this.vinylBus = bus;

    // Gentle vinyl surface hiss bed
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200;
    bp.Q.value = 0.9;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.0001;
    src.connect(bp);
    bp.connect(hissGain);
    hissGain.connect(this.masterGain);
    src.start();
    this.vinylHissGain = hissGain;
  }

  private startVinylScheduler(): void {
    if (this.vinylTimer !== null) {
      window.clearTimeout(this.vinylTimer);
      this.vinylTimer = null;
    }
    if (this.vinylCrackleTimer !== null) {
      window.clearTimeout(this.vinylCrackleTimer);
      this.vinylCrackleTimer = null;
    }
    if (this.ctx && this.vinylHissGain) {
      const now = this.ctx.currentTime;
      this.vinylHissGain.gain.cancelScheduledValues(now);
      this.vinylHissGain.gain.setTargetAtTime(0.022, now, 0.25);
    }

    const stepVinyl = () => {
      if (!this.enabled || !this.vinylPlaying || !this.ctx || !this.vinylBus) return;
      const track = VINYL_TRACKS[this.vinylTrackIndex];
      if (!track) return;
      const barIdx = this.vinylStepIndex % track.chords.length;
      const chord = track.chords[barIdx];
      const leadMidi = track.lead[barIdx];
      const beatSec = 60 / track.bpm;
      const stepMs = Math.round(beatSec * 2 * 1000);
      this.playVinylBar(chord, leadMidi, beatSec * 2.15);
      this.vinylStepIndex += 1;
      this.vinylTimer = window.setTimeout(stepVinyl, stepMs);
    };
    this.vinylTimer = window.setTimeout(stepVinyl, 240);

    const stepVinylPop = () => {
      if (!this.enabled || !this.vinylPlaying || !this.ctx || !this.masterGain) return;
      this.playVinylMicroPop();
      this.vinylCrackleTimer = window.setTimeout(stepVinylPop, 160 + Math.random() * 520);
    };
    this.vinylCrackleTimer = window.setTimeout(stepVinylPop, 180);
  }

  private playVinylBar(chord: number[], leadMidi: number, duration: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.vinylBus) return;
    const now = ctx.currentTime;

    // 1) Warm upright bass root pluck
    const bassFreq = midiToFreq(chord[0] - 12);
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = 'triangle';
    bassOsc.frequency.setValueAtTime(bassFreq, now);
    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.22, now + 0.03);
    bassGain.gain.exponentialRampToValueAtTime(0.0008, now + duration * 0.92);
    bassOsc.connect(bassGain);
    bassGain.connect(this.vinylBus);
    bassOsc.start(now);
    bassOsc.stop(now + duration);

    // 2) Warm 1956 muted horn/organ chord pad with gentle wow/flutter pitch drift
    chord.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + idx * 0.028;
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const baseF = midiToFreq(midi);
      osc.frequency.setValueAtTime(baseF * (1 + (Math.random() - 0.5) * 0.003), t0);
      osc.frequency.linearRampToValueAtTime(baseF * 0.9985, t0 + duration);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.068, t0 + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0006, t0 + duration);
      osc.connect(g);
      g.connect(this.vinylBus!);
      osc.start(t0);
      osc.stop(t0 + duration + 0.04);
    });

    // 3) Vintage mellow vibraphone / bell lead phrase
    const leadOsc = ctx.createOscillator();
    const leadGain = ctx.createGain();
    const lt = now + 0.14;
    leadOsc.type = 'sine';
    leadOsc.frequency.setValueAtTime(midiToFreq(leadMidi), lt);
    leadGain.gain.setValueAtTime(0.0001, lt);
    leadGain.gain.linearRampToValueAtTime(0.11, lt + 0.035);
    leadGain.gain.exponentialRampToValueAtTime(0.0006, lt + duration * 0.86);
    leadOsc.connect(leadGain);
    leadGain.connect(this.vinylBus);
    leadOsc.start(lt);
    leadOsc.stop(lt + duration * 0.92);
  }

  private playVinylMicroPop(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.006);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800 + Math.random() * 2200;
    hp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.value = 0.028 + Math.random() * 0.032;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /** Tactile 1956 vinyl tonearm needle drop / lift sound */
  playVinylNeedleDrop(dropping: boolean): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (len * 0.35));
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(dropping ? 950 : 1400, now);
    bp.frequency.exponentialRampToValueAtTime(dropping ? 420 : 2100, now + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /** Crisp metallic brass pull-chain switch click for banker's lamp */
  playPullChainClick(on: boolean): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const freqs = on ? [2100, 3250] : [1750, 1180];
    freqs.forEach((f, i) => {
      const t = now + i * 0.032;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.035);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.045);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.05);
    });
  }

  /** Warm wooden cabinet hinge / drawer slide sound */
  playCabinetWoodSlide(isDrawer: boolean, opening: boolean): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = isDrawer ? 0.24 : 0.20;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(t * Math.PI);
      d[i] = (Math.random() * 2 - 1) * env * 0.6;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(opening ? (isDrawer ? 340 : 480) : (isDrawer ? 260 : 360), now);
    lp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /** Silky ribbon untie rustle + crisp velvet gift-box lid pop */
  playRibbonUntie(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1) Satin ribbon sliding sweep (high-passed filtered noise)
    const dur = 0.28;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(t * Math.PI) * (0.45 + 0.55 * t);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(5200, now + dur);
    bp.Q.value = 2.8;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.08, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // 2) Crisp box-lid wooden pop at t + 0.20s
    const popT = now + 0.2;
    const osc = ctx.createOscillator();
    const pg = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, popT);
    osc.frequency.exponentialRampToValueAtTime(680, popT + 0.085);
    pg.gain.setValueAtTime(0.001, popT);
    pg.gain.linearRampToValueAtTime(0.16, popT + 0.012);
    pg.gain.exponentialRampToValueAtTime(0.0005, popT + 0.14);
    osc.connect(pg);
    pg.connect(this.masterGain);
    osc.start(popT);
    osc.stop(popT + 0.16);
  }

  /** 1956 Christmas Cracker pull tension + crisp snap pop + confetti flutter + warm bell sparkle */
  playCrackerPop(tier: 'standard' | 'golden' | 'ssr' = 'standard'): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1) Crepe-paper twist pull tension (0.00s -> 0.14s)
    const pullDur = 0.14;
    const pullLen = Math.floor(ctx.sampleRate * pullDur);
    const pullBuf = ctx.createBuffer(1, pullLen, ctx.sampleRate);
    const pullCh = pullBuf.getChannelData(0);
    for (let i = 0; i < pullLen; i++) {
      const t = i / pullLen;
      const env = Math.pow(t, 1.35) * (1 - 0.12 * t);
      pullCh[i] = (Math.random() * 2 - 1) * env;
    }
    const pullSrc = ctx.createBufferSource();
    pullSrc.buffer = pullBuf;
    const pullBp = ctx.createBiquadFilter();
    pullBp.type = 'bandpass';
    pullBp.frequency.setValueAtTime(1900, now);
    pullBp.frequency.exponentialRampToValueAtTime(4200, now + pullDur);
    pullBp.Q.value = 2.4;
    const pullGain = ctx.createGain();
    pullGain.gain.setValueAtTime(0.06, now);
    pullGain.gain.linearRampToValueAtTime(0.11, now + pullDur * 0.85);
    pullGain.gain.exponentialRampToValueAtTime(0.001, now + pullDur);
    pullSrc.connect(pullBp);
    pullBp.connect(pullGain);
    pullGain.connect(this.masterGain);
    pullSrc.start(now);

    // 2) Crisp Christmas cracker "SNAP / POP!" impulse at t + 0.145s
    const popT = now + 0.145;
    const snapDur = 0.065;
    const snapLen = Math.floor(ctx.sampleRate * snapDur);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapCh = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      const t = i / snapLen;
      const env = Math.exp(-t * 14.5);
      snapCh[i] = (Math.random() * 2 - 1) * env;
    }
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = snapBuf;
    const snapHp = ctx.createBiquadFilter();
    snapHp.type = 'highpass';
    snapHp.frequency.setValueAtTime(880, popT);
    const snapPeak = ctx.createBiquadFilter();
    snapPeak.type = 'peaking';
    snapPeak.frequency.setValueAtTime(3100, popT);
    snapPeak.Q.value = 1.4;
    snapPeak.gain.setValueAtTime(6.5, popT);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(tier === 'ssr' ? 0.34 : 0.28, popT);
    snapGain.gain.exponentialRampToValueAtTime(0.0008, popT + snapDur);
    snapSrc.connect(snapHp);
    snapHp.connect(snapPeak);
    snapPeak.connect(snapGain);
    snapGain.connect(this.masterGain);
    snapSrc.start(popT);

    // 2b) Hollow cardboard tube air-column thump
    const tubeOsc = ctx.createOscillator();
    const tubeGain = ctx.createGain();
    tubeOsc.type = 'triangle';
    tubeOsc.frequency.setValueAtTime(295, popT);
    tubeOsc.frequency.exponentialRampToValueAtTime(86, popT + 0.075);
    tubeGain.gain.setValueAtTime(0.001, popT);
    tubeGain.gain.linearRampToValueAtTime(0.22, popT + 0.006);
    tubeGain.gain.exponentialRampToValueAtTime(0.0006, popT + 0.095);
    tubeOsc.connect(tubeGain);
    tubeGain.connect(this.masterGain);
    tubeOsc.start(popT);
    tubeOsc.stop(popT + 0.11);

    // 3) Confetti & foil stardust flutter rustle (popT + 0.025s -> +0.44s)
    const flutterT = popT + 0.025;
    const flutterDur = 0.42;
    const flutterLen = Math.floor(ctx.sampleRate * flutterDur);
    const flutterBuf = ctx.createBuffer(1, flutterLen, ctx.sampleRate);
    const flutterCh = flutterBuf.getChannelData(0);
    for (let i = 0; i < flutterLen; i++) {
      const t = i / flutterLen;
      const shimmer = 0.65 + 0.35 * Math.sin(t * Math.PI * 19);
      const env = Math.sin(Math.min(1, t * 5) * (Math.PI * 0.5)) * Math.exp(-t * 3.8) * shimmer;
      flutterCh[i] = (Math.random() * 2 - 1) * env;
    }
    const flutterSrc = ctx.createBufferSource();
    flutterSrc.buffer = flutterBuf;
    const flutterBp = ctx.createBiquadFilter();
    flutterBp.type = 'bandpass';
    flutterBp.frequency.setValueAtTime(4800, flutterT);
    flutterBp.frequency.exponentialRampToValueAtTime(6900, flutterT + flutterDur);
    flutterBp.Q.value = 1.8;
    const flutterGain = ctx.createGain();
    flutterGain.gain.setValueAtTime(0.075, flutterT);
    flutterGain.gain.exponentialRampToValueAtTime(0.0008, flutterT + flutterDur);
    flutterSrc.connect(flutterBp);
    flutterBp.connect(flutterGain);
    flutterGain.connect(this.masterGain);
    flutterSrc.start(flutterT);

    // 4) Delicate golden chime sparkle right after the snap
    const bellNotes =
      tier === 'ssr' ? [84, 88, 91, 96] : tier === 'golden' ? [84, 88, 91] : [84, 88];
    bellNotes.forEach((midi, idx) => {
      const bt = popT + 0.03 + idx * 0.048;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), bt);
      g.gain.setValueAtTime(0.0005, bt);
      g.gain.linearRampToValueAtTime(tier === 'ssr' ? 0.068 : 0.052, bt + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, bt + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(bt);
      osc.stop(bt + 0.36);
    });
  }

  /** Rarity-tiered blind-box reveal arpeggio (N / R / SR / SSR) */
  playVoucherReveal(rarity: 'N' | 'R' | 'SR' | 'SSR'): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const noteSets: Record<'N' | 'R' | 'SR' | 'SSR', number[]> = {
      N: [72, 76, 79],
      R: [72, 76, 79, 84],
      SR: [72, 76, 79, 83, 86, 91],
      SSR: [67, 72, 76, 79, 83, 86, 88, 91, 96],
    };
    const notes = noteSets[rarity];
    const step = rarity === 'SSR' ? 0.078 : rarity === 'SR' ? 0.072 : 0.085;
    const tail = rarity === 'SSR' ? 1.85 : rarity === 'SR' ? 1.25 : 0.78;

    notes.forEach((midi, idx) => {
      const t = now + idx * step;
      const freq = midiToFreq(midi);

      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const g = ctx.createGain();
      const hg = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, t);

      const peak = rarity === 'SSR' ? 0.115 : rarity === 'SR' ? 0.1 : 0.085;
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0005, t + tail);

      hg.gain.setValueAtTime(0.0004, t);
      hg.gain.linearRampToValueAtTime(peak * 0.28, t + 0.01);
      hg.gain.exponentialRampToValueAtTime(0.0004, t + tail * 0.45);

      osc.connect(g);
      harmonic.connect(hg);
      g.connect(this.masterGain!);
      hg.connect(this.masterGain!);

      osc.start(t);
      harmonic.start(t);
      osc.stop(t + tail + 0.05);
      harmonic.stop(t + tail * 0.5);
    });

    if (rarity === 'SSR') {
      // Warm velvet low pad resonance beneath the celesta sparkle
      const padNotes = [55, 60, 64, 67];
      padNotes.forEach((midi) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), now + 0.12);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(920, now + 0.12);
        g.gain.setValueAtTime(0.0005, now + 0.12);
        g.gain.linearRampToValueAtTime(0.042, now + 0.48);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 2.35);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + 0.12);
        osc.stop(now + 2.4);
      });
    }
  }

  /** Warm wooden wax-seal stamp thud for redeeming a boyfriend voucher */
  playWaxStamp(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.11);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0006, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(840, now + 0.015);
    click.frequency.exponentialRampToValueAtTime(240, now + 0.06);
    cg.gain.setValueAtTime(0.07, now + 0.015);
    cg.gain.exponentialRampToValueAtTime(0.0005, now + 0.075);
    click.connect(cg);
    cg.connect(this.masterGain);
    click.start(now + 0.015);
    click.stop(now + 0.08);
  }

  /** Soft silk parachute bloom whoosh + faint high wind-chime when Santa drops a gift */
  playParachutePop(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const dur = 0.16;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * (1 - t * 0.45);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + dur);
    bp.Q.value = 1.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.055, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Delicate sleigh chime ping
    const ping = ctx.createOscillator();
    const pg = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1568, now + 0.02);
    pg.gain.setValueAtTime(0.0004, now + 0.02);
    pg.gain.linearRampToValueAtTime(0.042, now + 0.035);
    pg.gain.exponentialRampToValueAtTime(0.0004, now + 0.28);
    ping.connect(pg);
    pg.connect(this.masterGain);
    ping.start(now + 0.02);
    ping.stop(now + 0.3);
  }

  /** Pitch-ascending pentatonic sleigh bell + celesta chime on catching an airdrop gift */
  playAirdropCatch(combo: number, isGolden: boolean): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const pentatonic = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
    const idx = Math.min(pentatonic.length - 1, Math.max(0, combo - 1));
    const baseMidi = pentatonic[idx];
    const notes = isGolden ? [baseMidi, baseMidi + 4, baseMidi + 7, baseMidi + 12] : [baseMidi, baseMidi + 12];

    notes.forEach((midi, i) => {
      const t = now + i * (isGolden ? 0.048 : 0.028);
      const freq = midiToFreq(midi);

      const osc = ctx.createOscillator();
      const bell = ctx.createOscillator();
      const g = ctx.createGain();
      const bg = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      bell.type = 'triangle';
      bell.frequency.setValueAtTime(freq * 2.756, t); // Metallic sleigh-bell overtone ratio

      const peak = isGolden ? 0.11 : i === 0 ? 0.1 : 0.045;
      const tail = isGolden ? 0.62 : 0.42;

      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0005, t + tail);

      bg.gain.setValueAtTime(0.0004, t);
      bg.gain.linearRampToValueAtTime(peak * 0.34, t + 0.006);
      bg.gain.exponentialRampToValueAtTime(0.0004, t + 0.16);

      osc.connect(g);
      bell.connect(bg);
      g.connect(this.masterGain!);
      bg.connect(this.masterGain!);

      osc.start(t);
      bell.start(t);
      osc.stop(t + tail + 0.03);
      bell.stop(t + 0.18);
    });
  }

  /** Playful powdery snow-puff & comic boing when tapping a cheeky snowman snowball */
  playSnowballPuff(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Powdery snow burst noise
    const dur = 0.24;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.8);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Comic downward slide tone
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(430, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.21);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** Warm festive sleigh-airdrop settlement fanfare */
  playAirdropFanfare(rank: 'S' | 'A' | 'B'): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const seq =
      rank === 'S'
        ? [72, 76, 79, 84, 88, 91]
        : rank === 'A'
        ? [72, 76, 79, 84]
        : [72, 76, 79];

    seq.forEach((midi, i) => {
      const t = now + i * 0.088;
      const osc = ctx.createOscillator();
      const tri = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      tri.type = 'triangle';
      const f = midiToFreq(midi);
      osc.frequency.setValueAtTime(f, t);
      tri.frequency.setValueAtTime(f * 2, t);
      const isLast = i === seq.length - 1;
      const tail = isLast ? 1.1 : 0.45;
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(isLast ? 0.11 : 0.082, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, t + tail);
      osc.connect(g);
      tri.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      tri.start(t);
      osc.stop(t + tail + 0.04);
      tri.stop(t + tail + 0.04);
    });
  }

  /** Crisp snowy crunch when packing & charging a snowball in hand */
  playSnowballPack(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = 0.14;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 6);
      ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * pulse;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.linearRampToValueAtTime(2400, now + dur);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
  }

  /** Brisk winter whoosh when releasing a charged snowball */
  playSnowballThrow(power: number): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const p = Math.max(0.2, Math.min(1, power));
    const dur = 0.19;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * Math.pow(1 - t, 0.7);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340 + p * 280, now);
    bp.frequency.exponentialRampToValueAtTime(1350 + p * 950, now + dur * 0.55);
    bp.frequency.exponentialRampToValueAtTime(420, now + dur);
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08 + p * 0.06, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
  }

  /** Material-specific snowball impact foley (snow, vintage sedan metal, iron lamp, stone chimney, pine tree) */
  playSnowballImpact(surface: 'snow' | 'metal' | 'iron' | 'stone' | 'pine'): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Soft powdery snow-splat layer shared by all impacts
    const dur = surface === 'pine' ? 0.34 : 0.22;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, surface === 'pine' ? 1.25 : 2.0);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = surface === 'pine' ? 'bandpass' : 'lowpass';
    flt.frequency.setValueAtTime(surface === 'pine' ? 1900 : 1200, now);
    flt.frequency.exponentialRampToValueAtTime(surface === 'pine' ? 880 : 320, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(surface === 'pine' ? 0.13 : 0.11, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(flt);
    flt.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    if (surface === 'metal') {
      // Hollow 1956 steel car fender thump
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(215, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.18);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (surface === 'iron') {
      // Crisp Victorian cast-iron lantern ring
      [680, 1465, 2280].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        const tail = i === 0 ? 0.52 : 0.34;
        g.gain.setValueAtTime(i === 0 ? 0.11 : 0.055 / i, now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + tail);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + tail + 0.03);
      });
    } else if (surface === 'stone') {
      // Solid fieldstone chimney thud
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.14);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (surface === 'pine') {
      // Delicate festive chime flutter from shaken tree ornaments
      [1318, 1760, 2093].forEach((freq, i) => {
        const t = now + 0.03 + i * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(0.045, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.36);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    } else {
      // Soft snowy thump
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.11);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  }

  /** Classic 1956 twin-tone vintage sedan alarm double-honk ("Beep-Beep!") */
  playCarAlarmBeep(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const bursts = [0.06, 0.32];
    for (const offset of bursts) {
      const t = now + offset;
      for (const freq of [392, 494]) {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1380, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.062, t + 0.015);
        g.gain.setValueAtTime(0.058, t + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.21);
      }
    }
  }

  /** Warm hearth backdraft whoosh + sparkling crackles when a snowball hits the stone chimney */
  playChimneySparkBurst(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const dur = 0.55;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * 0.9;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(980, now + 0.28);
    bp.frequency.exponentialRampToValueAtTime(340, now + dur);
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    noise.start(now);

    // 4 sparkling ember pops
    for (let i = 0; i < 4; i++) {
      const t = now + 0.07 + i * 0.085;
      const osc = ctx.createOscillator();
      const sg = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180 + i * 240, t);
      osc.frequency.exponentialRampToValueAtTime(1920 + i * 280, t + 0.09);
      sg.gain.setValueAtTime(0.042, t);
      sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
      osc.connect(sg);
      sg.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  /** Playful snowman protest sound (levels 1-2) and comic rage counter-launch cue (level 3) */
  playSnowmanGasp(level: 1 | 2 | 3): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (level < 3) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const base = level === 1 ? 340 : 410;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(base * 0.85, now + 0.24);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.28);
    } else {
      // Comic charge-up siren into giant snowball counter-throw!
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.56);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.04);
      g.gain.setValueAtTime(0.12, now + 0.36);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.6);
    }
  }

  /** Juicy comic screen-splat + crystalline frost shimmer when snowman hits your lens! */
  playSnowballScreenSplat(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Thick wet-snow splat thump
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(46, now + 0.24);
    sg.gain.setValueAtTime(0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.28);

    // Wide frost splash noise
    const dur = 0.42;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.45);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, now);
    lp.frequency.exponentialRampToValueAtTime(620, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.19, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Sparkling frost crystallization bells
    [1568, 2093, 2637].forEach((freq, i) => {
      const t = now + 0.04 + i * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.048, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.48);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  /** Soft crystalline wipe sound while rubbing away lens frost */
  playFrostRub(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = 0.09;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200, now);
    hp.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.032, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
  }

  /** Crisp 1956 brass click + subtle warm shimmer when pulsing the cat laser pointer or toggling toy */
  playLaserClick(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1680, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.045);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Soft paw-pad thump + delicate brass collar bell jingle as the orange cat leaps or pounces */
  playCatPounce(jingle = true): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Soft padded paw thump
    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(155, now);
    thump.frequency.exponentialRampToValueAtTime(62, now + 0.11);
    tg.gain.setValueAtTime(0.095, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.13);

    if (jingle) {
      [2793.8, 3520.0, 4186.0].forEach((freq, i) => {
        const t = now + 0.02 + i * 0.032;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq + (Math.random() - 0.5) * 45, t);
        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(0.024, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0004, t + 0.24);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    }
  }

  /** Cozy plush yarn-ball bounce on hardwood/Persian rug */
  playYarnBounce(intensity = 0.7): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.2, Math.min(1.0, intensity));

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210 + amp * 90, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.09);
    g.gain.setValueAtTime(0.08 * amp, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /** Comedic vintage tin pea-whistle blown by the Nutcracker Guardian catching the cookie-stealing cat! */
  playNutcrackerWhistle(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Two crisp blasts: short "tweet!" + sharp "tweeeet!" with pea-trill FM modulation
    const bursts: Array<{ start: number; dur: number; baseFreq: number }> = [
      { start: 0.0, dur: 0.16, baseFreq: 2560 },
      { start: 0.21, dur: 0.34, baseFreq: 2740 },
    ];
    for (const b of bursts) {
      const t0 = now + b.start;
      const carrier = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      const overtone = ctx.createOscillator();
      const overGain = ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(b.baseFreq, t0);
      carrier.frequency.linearRampToValueAtTime(b.baseFreq * 1.05, t0 + b.dur);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(34, t0);
      lfoGain.gain.setValueAtTime(135, t0);
      lfo.connect(lfoGain);
      lfoGain.connect(carrier.frequency);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(b.baseFreq * 1.5, t0);
      overGain.gain.setValueAtTime(0.18, t0);

      gain.gain.setValueAtTime(0.0008, t0);
      gain.gain.linearRampToValueAtTime(0.072, t0 + 0.022);
      gain.gain.setValueAtTime(0.068, t0 + b.dur - 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + b.dur);

      carrier.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);
      gain.connect(this.masterGain);

      carrier.start(t0);
      overtone.start(t0);
      lfo.start(t0);
      carrier.stop(t0 + b.dur + 0.02);
      overtone.stop(t0 + b.dur + 0.02);
      lfo.stop(t0 + b.dur + 0.02);
    }
  }

  /** Playful cartoon startled "Mrr-oww!" + tiny puff hiss when the steam train spooks the orange cat */
  playCatStartledMeow(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Expressive pitch-curved cat chirp/yowl
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const g2 = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.38);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1040, now);
    osc2.frequency.exponentialRampToValueAtTime(2200, now + 0.11);
    osc2.frequency.exponentialRampToValueAtTime(1480, now + 0.36);
    g2.gain.value = 0.26;

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, now);
    bp.frequency.linearRampToValueAtTime(1950, now + 0.14);
    bp.frequency.linearRampToValueAtTime(1150, now + 0.38);
    bp.Q.value = 2.6;

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(bp);
    osc2.connect(g2);
    g2.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.44);
    osc2.stop(now + 0.44);

    // Cute soft fur-poof air hiss
    const hissDur = 0.22;
    const len = Math.floor(ctx.sampleRate * hissDur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI);
    }
    const hiss = ctx.createBufferSource();
    hiss.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2800, now + 0.12);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.001, now + 0.12);
    hg.gain.linearRampToValueAtTime(0.048, now + 0.17);
    hg.gain.exponentialRampToValueAtTime(0.001, now + 0.12 + hissDur);
    hiss.connect(hp);
    hp.connect(hg);
    hg.connect(this.masterGain);
    hiss.start(now + 0.12);
  }

  /** Deep cozy fireside rumbling purr + warm chime when the cat melts into a hearth pancake */
  playCatDeepPurr(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = 1.65;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.linearRampToValueAtTime(46, now + dur);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(24, now);
    lfoGain.gain.setValueAtTime(0.052, now);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(210, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.095, now + 0.25);
    g.gain.setValueAtTime(0.09, now + dur - 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);

    // Gentle cozy two-note warm celesta sigh
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const t = now + 0.12 + i * 0.14;
      const bell = ctx.createOscillator();
      const bg = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, t);
      bg.gain.setValueAtTime(0.0005, t);
      bg.gain.linearRampToValueAtTime(0.022, t + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.0004, t + 0.52);
      bell.connect(bg);
      bg.connect(this.masterGain!);
      bell.start(t);
      bell.stop(t + 0.55);
    });
  }

  /** S7: Delicate glass clink or warm walnut tap when selecting / poking tree ornaments */
  playOrnamentTap(material: 'glass' | 'wood'): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (material === 'wood') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.075);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.12);
      return;
    }

    // Crisp crystal glass overtone pair
    const freqs = [1760, 2637.02];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * (0.985 + Math.random() * 0.03), now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.042 : 0.022, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0004, now + (i === 0 ? 0.28 : 0.18));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.30);
    });
  }

  /** S7: Tactile ornament hang foley tailored to each of the 5 ornament materials */
  playOrnamentHang(kind: string): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Soft pine needle rustle as hook settles onto bough
    const rustleDur = 0.09;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * rustleDur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.38;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.042, now);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    if (kind === 'wishPlaque') {
      // Warm walnut clack + soft gilded chime
      this.playOrnamentTap('wood');
      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(1046.5, now + 0.055);
      cg.gain.setValueAtTime(0.0005, now + 0.055);
      cg.gain.linearRampToValueAtTime(0.036, now + 0.072);
      cg.gain.exponentialRampToValueAtTime(0.0004, now + 0.42);
      chime.connect(cg);
      cg.connect(this.masterGain);
      chime.start(now + 0.055);
      chime.stop(now + 0.45);
      return;
    }

    if (kind === 'photoGlobe') {
      // Shimmering 3-note crystal harp triad for heirloom photo globe
      [1046.5, 1318.51, 1567.98].forEach((freq, i) => {
        const t = now + 0.03 + i * 0.065;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(0.048, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0004, t + 0.62);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.65);
      });
      return;
    }

    // Glass baubles & glazed candy cane: delicate double glass bell clink
    const baseFreq = kind === 'frostSilver' ? 2093.0 : kind === 'candyCane' ? 1480.0 : 1661.22;
    [1, 1.498].forEach((ratio, idx) => {
      const t = now + 0.025 + idx * 0.05;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * ratio, t);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.048 : 0.032, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.48);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  /** S7: Ascending golden harp arpeggio & celesta star crown fanfare for lighting up the DIY tree */
  playTreeLightUpFanfare(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Warm ascending Cmaj9 harp glissando sweeping up the pine boughs
    const arpNotes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 2093.0];
    arpNotes.forEach((freq, i) => {
      const t = now + i * 0.19;
      const osc = ctx.createOscillator();
      const tri = ctx.createOscillator();
      const g = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      tri.type = 'triangle';
      tri.frequency.setValueAtTime(freq * 2, t);

      const triGain = ctx.createGain();
      triGain.gain.setValueAtTime(0.18, t);

      g.gain.setValueAtTime(0.0006, t);
      g.gain.linearRampToValueAtTime(0.052, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.15);

      osc.connect(g);
      tri.connect(triGain);
      triGain.connect(g);
      g.connect(this.masterGain!);

      osc.start(t);
      tri.start(t);
      osc.stop(t + 1.2);
      tri.stop(t + 1.2);
    });

    // Treetop star shimmer chord at t = 1.95s
    const crownT = now + 1.88;
    [1046.5, 1318.51, 1567.98, 2093.0, 2637.02].forEach((freq, idx) => {
      const t = crownT + idx * 0.04;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.038, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 1.45);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 1.5);
    });
  }

  /** S8: Crisp brass aperture / film-dial mechanical detent click */
  playPolaroidLensClick(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2450, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.022);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.032);

    const nLen = Math.floor(ctx.sampleRate * 0.018);
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (nLen * 0.32));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = nBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now);
    bp.Q.setValueAtTime(2.6, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.055, now);
    ng.gain.exponentialRampToValueAtTime(0.0005, now + 0.02);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.022);
  }

  /** S8: Authentic 1956 rangefinder leaf-shutter snap + motorized roller film ejection whirr */
  playPolaroidShutterEject(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Dual-leaf precision shutter snap (0ms & 44ms)
    [0, 0.044].forEach((offset, idx) => {
      const t = now + offset;
      const snapLen = Math.floor(ctx.sampleRate * 0.036);
      const buf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < snapLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapLen * 0.24));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 2900 : 1950, t);
      bp.Q.setValueAtTime(1.5, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.16 : 0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.036);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t);
      src.stop(t + 0.04);

      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(idx === 0 ? 520 : 340, t);
      bodyOsc.frequency.exponentialRampToValueAtTime(115, t + 0.035);
      bodyGain.gain.setValueAtTime(idx === 0 ? 0.1 : 0.07, t);
      bodyGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.042);
      bodyOsc.connect(bodyGain);
      bodyGain.connect(this.masterGain!);
      bodyOsc.start(t);
      bodyOsc.stop(t + 0.045);
    });

    // 2. Vintage Polaroid electric roller whirr + thick card paper slide (0.12s -> 0.80s)
    const motorStart = now + 0.12;
    const motorDur = 0.68;

    const motorOsc = ctx.createOscillator();
    const motorHarm = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const motorFilter = ctx.createBiquadFilter();
    const motorGain = ctx.createGain();

    motorOsc.type = 'sawtooth';
    motorOsc.frequency.setValueAtTime(126, motorStart);
    motorOsc.frequency.linearRampToValueAtTime(152, motorStart + 0.08);
    motorOsc.frequency.setValueAtTime(148, motorStart + motorDur - 0.11);
    motorOsc.frequency.exponentialRampToValueAtTime(92, motorStart + motorDur);

    motorHarm.type = 'triangle';
    motorHarm.frequency.setValueAtTime(310, motorStart);
    motorHarm.frequency.linearRampToValueAtTime(372, motorStart + 0.08);
    motorHarm.frequency.exponentialRampToValueAtTime(220, motorStart + motorDur);

    // Subtle gear tooth ripple at 26Hz
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, motorStart);
    lfoGain.gain.setValueAtTime(14, motorStart);
    lfo.connect(lfoGain);
    lfoGain.connect(motorOsc.frequency);

    motorFilter.type = 'bandpass';
    motorFilter.frequency.setValueAtTime(560, motorStart);
    motorFilter.Q.setValueAtTime(1.6, motorStart);

    motorGain.gain.setValueAtTime(0.0008, motorStart);
    motorGain.gain.linearRampToValueAtTime(0.064, motorStart + 0.055);
    motorGain.gain.setValueAtTime(0.058, motorStart + motorDur - 0.08);
    motorGain.gain.exponentialRampToValueAtTime(0.0006, motorStart + motorDur);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.32, motorStart);

    motorOsc.connect(motorFilter);
    motorHarm.connect(harmGain);
    harmGain.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(this.masterGain);

    motorOsc.start(motorStart);
    motorHarm.start(motorStart);
    lfo.start(motorStart);
    motorOsc.stop(motorStart + motorDur + 0.02);
    motorHarm.stop(motorStart + motorDur + 0.02);
    lfo.stop(motorStart + motorDur + 0.02);

    // Paper sheet gliding out of velvet felt light-seal slot
    const slideLen = Math.floor(ctx.sampleRate * motorDur);
    const slideBuf = ctx.createBuffer(1, slideLen, ctx.sampleRate);
    const sData = slideBuf.getChannelData(0);
    for (let i = 0; i < slideLen; i++) {
      const p = i / slideLen;
      const env = Math.sin(Math.min(1, p / 0.12) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - p) / 0.14) * Math.PI * 0.5);
      sData[i] = (Math.random() * 2 - 1) * env;
    }
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = slideBuf;
    const slideBp = ctx.createBiquadFilter();
    slideBp.type = 'bandpass';
    slideBp.frequency.setValueAtTime(1550, motorStart);
    slideBp.frequency.linearRampToValueAtTime(2150, motorStart + motorDur);
    slideBp.Q.setValueAtTime(1.3, motorStart);
    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.036, motorStart);
    slideSrc.connect(slideBp);
    slideBp.connect(slideGain);
    slideGain.connect(this.masterGain);
    slideSrc.start(motorStart);
    slideSrc.stop(motorStart + motorDur + 0.02);

    // 3. Crisp end-of-ejection latch click at t = 0.80s
    const stopT = motorStart + motorDur - 0.01;
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'triangle';
    latchOsc.frequency.setValueAtTime(1420, stopT);
    latchOsc.frequency.exponentialRampToValueAtTime(320, stopT + 0.026);
    latchGain.gain.setValueAtTime(0.058, stopT);
    latchGain.gain.exponentialRampToValueAtTime(0.0005, stopT + 0.032);
    latchOsc.connect(latchGain);
    latchGain.connect(this.masterGain);
    latchOsc.start(stopT);
    latchOsc.stop(stopT + 0.036);
  }

  /** S8: Tactile thick Polaroid cardstock fluttering through air during shake-to-develop */
  playPolaroidShake(intensity = 0.65): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.22, Math.min(1, intensity));
    const dur = 0.095 + clamped * 0.045;

    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      // Asymmetric air-whip swell envelope
      const env = Math.pow(Math.sin(Math.PI * p), 1.35);
      const white = Math.random() * 2 - 1;
      last = last * 0.62 + white * 0.38;
      ch[i] = (last * 0.65 + white * 0.35) * env;
    }

    // Low paper flex "flup" body
    const lowSrc = ctx.createBufferSource();
    lowSrc.buffer = buf;
    const lowBp = ctx.createBiquadFilter();
    lowBp.type = 'bandpass';
    lowBp.frequency.setValueAtTime(320 + clamped * 190 + (Math.random() - 0.5) * 45, now);
    lowBp.Q.setValueAtTime(1.8, now);
    const lowGain = ctx.createGain();
    lowGain.gain.setValueAtTime(0.038 + clamped * 0.044, now);
    lowSrc.connect(lowBp);
    lowBp.connect(lowGain);
    lowGain.connect(this.masterGain);
    lowSrc.start(now);
    lowSrc.stop(now + dur + 0.01);

    // Crisp cardstock edge rustle
    const hiSrc = ctx.createBufferSource();
    hiSrc.buffer = buf;
    const hiBp = ctx.createBiquadFilter();
    hiBp.type = 'bandpass';
    hiBp.frequency.setValueAtTime(1650 + clamped * 950 + (Math.random() - 0.5) * 180, now);
    hiBp.Q.setValueAtTime(1.4, now);
    const hiGain = ctx.createGain();
    hiGain.gain.setValueAtTime(0.018 + clamped * 0.028, now);
    hiSrc.connect(hiBp);
    hiBp.connect(hiGain);
    hiGain.connect(this.masterGain);
    hiSrc.start(now);
    hiSrc.stop(now + dur + 0.01);
  }

  /** S8: Warm crystalline celesta chime when chemical development reaches 100% */
  playPolaroidDeveloped(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Gentle Fmaj9 shimmer
    const notes = [698.46, 880.0, 1046.5, 1318.51, 1567.98];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.068;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, t);
      og.gain.setValueAtTime(0.14, t);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.042, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 1.05);
      osc.connect(g);
      overtone.connect(og);
      og.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      overtone.start(t);
      osc.stop(t + 1.1);
      overtone.stop(t + 1.1);
    });
  }

  /** S8: Soft fountain-pen-on-cotton-paper scratch for cycling handwritten captions */
  playPolaroidPenTick(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const p = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * p) * (0.6 + 0.4 * Math.sin(p * 34));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2700, now);
    bp.Q.setValueAtTime(2.2, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.032, now);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  /** S9: Warm 1956 salon left-hand bass + rolled chord accompaniment for Magic One-Key Piano Mode */
  playVintagePianoAccompaniment(chordMidis: number[], bassMidi?: number, velocity = 0.42): void {
    const ready = this.ensurePianoBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;
    const v = Math.max(0.14, Math.min(0.75, velocity));

    const playSoftVoice = (midi: number, offsetSec: number, durSec: number, gainAmp: number) => {
      const t = now + offsetSec;
      const freq = midiToFreq(midi);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      const g2 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.001, t);
      g2.gain.value = 0.16;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainAmp, t + 0.018);
      g.gain.exponentialRampToValueAtTime(gainAmp * 0.42, t + Math.min(0.32, durSec * 0.35));
      g.gain.exponentialRampToValueAtTime(0.0004, t + durSec);

      osc1.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(bus);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + durSec + 0.05);
      osc2.stop(t + durSec + 0.05);
    };

    if (typeof bassMidi === 'number') {
      playSoftVoice(bassMidi, 0, 1.85, 0.115 * v);
    }
    chordMidis.forEach((m, idx) => {
      playSoftVoice(m, 0.014 + idx * 0.015, 1.55, 0.072 * v);
    });
  }

  /** S9: Delicate warm celesta shimmer accent synced to Piano Party strong beats */
  playPianoPartyChime(step: number): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const palette = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];
    const base = palette[Math.abs(step) % palette.length];
    [base, base * 1.5].forEach((freq, idx) => {
      const t = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.026 : 0.014, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 0.58);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.62);
    });
  }

  /** S9: Continuous gentle breath-airflow swoosh during manual hold-to-blow candle ritual */
  setCandleBlowBreath(intensity: number): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    if (clamped <= 0.01) {
      if (this.candleBreathGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.candleBreathGain.gain.cancelScheduledValues(now);
        this.candleBreathGain.gain.setTargetAtTime(0.0001, now, 0.06);
      }
      return;
    }
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;

    if (!this.candleBreathSource || !this.candleBreathFilter || !this.candleBreathGain) {
      const len = Math.floor(ctx.sampleRate * 2.0);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        // Pink-ish soft breath noise
        const white = Math.random() * 2 - 1;
        prev = prev * 0.72 + white * 0.28;
        ch[i] = prev * 0.75;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 1.05;

      const g = ctx.createGain();
      g.gain.value = 0.0001;

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start();

      this.candleBreathSource = src;
      this.candleBreathFilter = bp;
      this.candleBreathGain = g;
    }

    const now = ctx.currentTime;
    this.candleBreathFilter.frequency.setTargetAtTime(300 + clamped * 380, now, 0.05);
    this.candleBreathGain.gain.setTargetAtTime(0.02 + clamped * 0.125, now, 0.05);
  }

  /** S9: Magical candle-wish extinguish puff followed by an ascending 1956 Christmas Eve harp chord */
  playCandleWishExtinguish(): void {
    this.setCandleBlowBreath(0);
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Warm decisive "poof" airflow puff
    const puffLen = Math.floor(ctx.sampleRate * 0.34);
    const puffBuf = ctx.createBuffer(1, puffLen, ctx.sampleRate);
    const ch = puffBuf.getChannelData(0);
    for (let i = 0; i < puffLen; i++) {
      const p = i / puffLen;
      const env = Math.pow(Math.sin(p * Math.PI), 0.7) * (1 - p * 0.35);
      ch[i] = (Math.random() * 2 - 1) * env * 0.55;
    }
    const puffSrc = ctx.createBufferSource();
    puffSrc.buffer = puffBuf;
    const puffBp = ctx.createBiquadFilter();
    puffBp.type = 'bandpass';
    puffBp.frequency.setValueAtTime(760, now);
    puffBp.frequency.exponentialRampToValueAtTime(210, now + 0.31);
    puffBp.Q.value = 0.95;
    const puffGain = ctx.createGain();
    puffGain.gain.setValueAtTime(0.26, now);
    puffSrc.connect(puffBp);
    puffBp.connect(puffGain);
    puffGain.connect(this.masterGain);
    puffSrc.start(now);

    // 2. Ethereal ascending Cmaj9 wish chime (C5-E5-G5-B5-D6-G6) rising with the curling smoke
    const wishNotes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    wishNotes.forEach((freq, idx) => {
      const t = now + 0.16 + idx * 0.105;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      over.type = 'triangle';
      over.frequency.setValueAtTime(freq * 2.0, t);
      og.gain.value = 0.12;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.048 - idx * 0.003, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 1.65);

      osc.connect(g);
      over.connect(og);
      og.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      over.start(t);
      osc.stop(t + 1.72);
      over.stop(t + 1.72);
    });
  }

  // =========================================================================
  // S10: 1956 Christmas Eve Finale Cinematic Soundtrack & Wax-Seal Foley
  // =========================================================================

  private ensureFinaleBus(ctx: AudioContext): GainNode {
    if (this.finaleBus) return this.finaleBus;
    const bus = ctx.createGain();
    bus.gain.value = 0.88;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3400;
    lp.Q.value = 0.6;
    const delay = ctx.createDelay();
    delay.delayTime.value = 0.24;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;

    bus.connect(lp);
    lp.connect(this.masterGain!);
    lp.connect(delay);
    delay.connect(wet);
    wet.connect(this.masterGain!);

    this.finaleBus = bus;
    return bus;
  }

  private scheduleFinaleTimer(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      const idx = this.finaleTimers.indexOf(id);
      if (idx >= 0) this.finaleTimers.splice(idx, 1);
      fn();
    }, ms);
    this.finaleTimers.push(id);
  }

  /** Smoothly duck or restore ambient radio/music-box bed during the 4-act Finale */
  setFinaleMusicDuck(active: boolean): void {
    this.finaleDucking = active;
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    const target = active ? 0.018 : this.pianoSessionDucking ? 0.032 : 0.24;
    this.musicGain.gain.setTargetAtTime(target, now, active ? 0.45 : 0.65);
  }

  /** Stop all scheduled Finale musical phrases cleanly when skipping or exiting */
  stopFinaleAudio(): void {
    for (const id of this.finaleTimers) {
      window.clearTimeout(id);
    }
    this.finaleTimers = [];
    if (this.ctx && this.finaleBus) {
      const now = this.ctx.currentTime;
      this.finaleBus.gain.cancelScheduledValues(now);
      this.finaleBus.gain.setTargetAtTime(0.0001, now, 0.14);
      const oldBus = this.finaleBus;
      this.finaleBus = null;
      window.setTimeout(() => {
        try {
          oldBus.disconnect();
        } catch {
          // ignore
        }
      }, 450);
    }
  }

  /** S10 Act 1: Tender 1956 Silent-Night Music Box + Warm Vintage String Pad Overture (~10s) */
  playFinaleOverture(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    this.stopFinaleAudio();
    const bus = this.ensureFinaleBus(ctx);
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(0.001, now);
    bus.gain.linearRampToValueAtTime(0.9, now + 0.6);

    // Warm string pad chord progression: Cmaj9 -> Am9 -> Fmaj7 -> G6/9 -> Cmaj9
    const padChords: Array<{ at: number; dur: number; midis: number[] }> = [
      { at: 0.1, dur: 2.8, midis: [48, 55, 62, 64] },
      { at: 2.7, dur: 2.6, midis: [45, 52, 59, 60] },
      { at: 5.1, dur: 2.5, midis: [41, 48, 53, 57, 64] },
      { at: 7.4, dur: 2.8, midis: [43, 50, 55, 59, 64] },
    ];
    for (const ch of padChords) {
      const t0 = now + ch.at;
      for (const midi of ch.midis) {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);
        lp.type = 'lowpass';
        lp.frequency.value = 680;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.022, t0 + 0.72);
        g.gain.setValueAtTime(0.020, t0 + ch.dur - 0.75);
        g.gain.exponentialRampToValueAtTime(0.0002, t0 + ch.dur);
        osc.connect(lp);
        lp.connect(g);
        g.connect(bus);
        osc.start(t0);
        osc.stop(t0 + ch.dur + 0.08);
      }
    }

    // Delicate 1956 celesta / music-box Silent Night motif
    const melody: Array<{ at: number; midi: number; vel: number }> = [
      { at: 0.35, midi: 79, vel: 0.058 }, // G5
      { at: 1.05, midi: 81, vel: 0.048 }, // A5
      { at: 1.45, midi: 79, vel: 0.054 }, // G5
      { at: 2.05, midi: 76, vel: 0.060 }, // E5
      { at: 3.15, midi: 79, vel: 0.056 }, // G5
      { at: 3.85, midi: 81, vel: 0.048 }, // A5
      { at: 4.25, midi: 79, vel: 0.052 }, // G5
      { at: 4.85, midi: 76, vel: 0.058 }, // E5
      { at: 5.95, midi: 86, vel: 0.062 }, // D6
      { at: 6.75, midi: 86, vel: 0.050 }, // D6
      { at: 7.20, midi: 83, vel: 0.060 }, // B5
      { at: 8.20, midi: 84, vel: 0.064 }, // C6
      { at: 8.95, midi: 84, vel: 0.050 }, // C6
      { at: 9.45, midi: 79, vel: 0.058 }, // G5
    ];
    for (const n of melody) {
      const t = now + n.at;
      const freq = midiToFreq(n.midi);
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      over.type = 'sine';
      over.frequency.setValueAtTime(freq * 2.998, t);
      og.gain.value = 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(n.vel, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 1.85);
      osc.connect(g);
      over.connect(og);
      og.connect(g);
      g.connect(bus);
      osc.start(t);
      over.start(t);
      osc.stop(t + 1.9);
      over.stop(t + 1.9);
    }
  }

  /** S10 Act 2: Spatial stereo right-to-left sleigh jingle bells + magical stardust celesta cascade */
  playFinaleSleighPass(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const bus = this.ensureFinaleBus(ctx);
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(0.92, now, 0.25);

    // 1. Soft winter night air swell sweeping right -> left with the sleigh
    const windLen = Math.floor(ctx.sampleRate * 5.8);
    const windBuf = ctx.createBuffer(1, windLen, ctx.sampleRate);
    const wData = windBuf.getChannelData(0);
    let lpPrev = 0;
    for (let i = 0; i < windLen; i++) {
      const p = i / windLen;
      const env = Math.pow(Math.sin(p * Math.PI), 1.35);
      lpPrev = lpPrev * 0.85 + (Math.random() * 2 - 1) * 0.15;
      wData[i] = lpPrev * env * 0.35;
    }
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = windBuf;
    const windBp = ctx.createBiquadFilter();
    windBp.type = 'bandpass';
    windBp.frequency.setValueAtTime(340, now);
    windBp.frequency.linearRampToValueAtTime(720, now + 2.8);
    windBp.frequency.linearRampToValueAtTime(300, now + 5.7);
    windBp.Q.value = 0.9;
    const windG = ctx.createGain();
    windG.gain.value = 0.16;
    windSrc.connect(windBp);
    windBp.connect(windG);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(0.75, now);
      panner.pan.linearRampToValueAtTime(-0.75, now + 5.8);
      windG.connect(panner);
      panner.connect(bus);
    } else {
      windG.connect(bus);
    }
    windSrc.start(now);

    // 2. Rhythmic spatial sleigh bells panning smoothly from right window edge -> center -> left edge
    const steps = 22;
    const bellNotes = [2093.0, 2349.3, 2637.0, 3135.9, 2637.0, 3520.0];
    for (let i = 0; i < steps; i++) {
      const frac = i / (steps - 1);
      const t = now + 0.3 + frac * 5.4;
      const proximity = Math.sin(frac * Math.PI);
      const panVal = 0.78 - frac * 1.56;
      const freq = bellNotes[i % bellNotes.length];

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 1.502, t);

      const amp = 0.018 + proximity * 0.056;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 0.42);
      osc1.connect(g);
      osc2.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.setValueAtTime(panVal, t);
        g.connect(p);
        p.connect(bus);
      } else {
        g.connect(bus);
      }
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.46);
      osc2.stop(t + 0.46);
    }

    // 3. Stardust cascade shimmer right as Santa waves at center window (t = 2.4s)
    this.scheduleFinaleTimer(2400, () => {
      if (!this.ctx || !this.finaleBus) return;
      const tNow = this.ctx.currentTime;
      const cascade = [1046.5, 1318.51, 1567.98, 1975.53, 2349.32, 2637.02, 3135.96];
      cascade.forEach((f, idx) => {
        const tt = tNow + idx * 0.095;
        const o = this.ctx!.createOscillator();
        const gg = this.ctx!.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, tt);
        gg.gain.setValueAtTime(0.0001, tt);
        gg.gain.linearRampToValueAtTime(0.044, tt + 0.018);
        gg.gain.exponentialRampToValueAtTime(0.0003, tt + 1.35);
        o.connect(gg);
        gg.connect(this.finaleBus!);
        o.start(tt);
        o.stop(tt + 1.4);
      });
    });
  }

  /** S10 Act 3: Ethereal celestial harp & aurora swell for each stardust word / galaxy burst */
  playFinaleGalaxyChime(stepIndex = 0): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const bus = this.ensureFinaleBus(ctx);
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(0.92, now, 0.18);

    const voicings: number[][] = [
      [60, 67, 71, 74, 76, 83], // Cmaj9 (Tree intro)
      [65, 72, 76, 79, 81, 88], // Fmaj9 (Word 1)
      [67, 74, 79, 81, 83, 91], // G6/9  (Word 2)
      [60, 67, 72, 76, 79, 83, 86, 91], // Cmaj13 (Photo Galaxy bloom)
    ];
    const chord = voicings[stepIndex % voicings.length];

    // Warm low root resonance
    const rootOsc = ctx.createOscillator();
    const rootLp = ctx.createBiquadFilter();
    const rootG = ctx.createGain();
    rootOsc.type = 'triangle';
    rootOsc.frequency.setValueAtTime(midiToFreq(chord[0] - 12), now);
    rootLp.type = 'lowpass';
    rootLp.frequency.value = 420;
    rootG.gain.setValueAtTime(0.0001, now);
    rootG.gain.linearRampToValueAtTime(0.055, now + 0.35);
    rootG.gain.exponentialRampToValueAtTime(0.0003, now + 3.2);
    rootOsc.connect(rootLp);
    rootLp.connect(rootG);
    rootG.connect(bus);
    rootOsc.start(now);
    rootOsc.stop(now + 3.3);

    chord.forEach((midi, i) => {
      const t = now + i * 0.115;
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      over.type = 'triangle';
      over.frequency.setValueAtTime(freq * 2, t);
      og.gain.value = 0.14;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.048 - i * 0.0025, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 2.3);
      osc.connect(g);
      over.connect(og);
      og.connect(g);
      g.connect(bus);
      osc.start(t);
      over.start(t);
      osc.stop(t + 2.4);
      over.stop(t + 2.4);
    });
  }

  /** S10 Act 4: Crisp authentic beeswax seal crack + cotton-paper envelope unfold + heartfelt warm chord */
  playWaxSealBreak(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const bus = this.ensureFinaleBus(ctx);
    const now = ctx.currentTime;

    // 1. Two-stage crisp beeswax fracture transient (0ms & 48ms)
    [0, 0.048].forEach((offset, idx) => {
      const t = now + offset;
      const len = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.18));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 2150 : 3400, t);
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.34 : 0.24, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.044);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t);

      // Tiny brittle click body
      const pop = ctx.createOscillator();
      const pg = ctx.createGain();
      pop.type = 'triangle';
      pop.frequency.setValueAtTime(idx === 0 ? 920 : 1480, t);
      pop.frequency.exponentialRampToValueAtTime(220, t + 0.032);
      pg.gain.setValueAtTime(0.11, t);
      pg.gain.exponentialRampToValueAtTime(0.0004, t + 0.036);
      pop.connect(pg);
      pg.connect(this.masterGain!);
      pop.start(t);
      pop.stop(t + 0.04);
    });

    // 2. Heavy cotton stationery flap lifting rustle (110ms ~ 540ms)
    const pLen = Math.floor(ctx.sampleRate * 0.44);
    const pBuf = ctx.createBuffer(1, pLen, ctx.sampleRate);
    const pCh = pBuf.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < pLen; i++) {
      const p = i / pLen;
      const env = Math.sin(p * Math.PI) * (0.65 + 0.35 * Math.sin(p * 18));
      smooth = smooth * 0.62 + (Math.random() * 2 - 1) * 0.38;
      pCh[i] = smooth * env * 0.42;
    }
    const pSrc = ctx.createBufferSource();
    pSrc.buffer = pBuf;
    const pBp = ctx.createBiquadFilter();
    pBp.type = 'bandpass';
    pBp.frequency.setValueAtTime(640, now + 0.11);
    pBp.frequency.linearRampToValueAtTime(1280, now + 0.45);
    pBp.Q.value = 1.2;
    const pG = ctx.createGain();
    pG.gain.setValueAtTime(0.16, now + 0.11);
    pSrc.connect(pBp);
    pBp.connect(pG);
    pG.connect(this.masterGain);
    pSrc.start(now + 0.11);

    // 3. Tender vintage piano + music-box warm embrace chord (t = 0.28s)
    const notes = [60, 67, 71, 74, 76, 79];
    notes.forEach((midi, idx) => {
      const t = now + 0.28 + idx * 0.085;
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      const tri = ctx.createOscillator();
      const g = ctx.createGain();
      const tg = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      tri.type = 'triangle';
      tri.frequency.setValueAtTime(freq * 2, t);
      tg.gain.value = 0.11;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.056 - idx * 0.003, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 2.8);
      osc.connect(g);
      tri.connect(tg);
      tg.connect(g);
      g.connect(bus);
      osc.start(t);
      tri.start(t);
      osc.stop(t + 2.9);
      tri.stop(t + 2.9);
    });
  }

  /** S10 Act 4: Soft golden afterglow cadence when the SSR voucher or keepsake scroll is saved */
  playFinaleLetterChord(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const bus = this.ensureFinaleBus(ctx);
    const now = ctx.currentTime;
    [72, 76, 79, 83, 86].forEach((midi, idx) => {
      const t = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.042, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 1.85);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  // =========================================================================
  // Liquid Glass UI Haptic Micro-Sounds (4-tier ultra-subtle glass foley)
  // =========================================================================

  /** Tier 1: Soft air-glass tap for regular buttons, pills & tabs */
  playUiTap(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(690, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.032);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.024, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  /** Tier 2: Liquid spring toggle switch (upward pop on ON, velvet drop on OFF) */
  playUiToggle(on: boolean): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const g = ctx.createGain();
    const hg = ctx.createGain();

    osc.type = 'sine';
    harmonic.type = 'triangle';
    if (on) {
      osc.frequency.setValueAtTime(470, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.056);
      harmonic.frequency.setValueAtTime(940, now);
      harmonic.frequency.exponentialRampToValueAtTime(1420, now + 0.056);
    } else {
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.054);
      harmonic.frequency.setValueAtTime(1020, now);
      harmonic.frequency.exponentialRampToValueAtTime(620, now + 0.054);
    }

    hg.gain.value = 0.16;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(on ? 0.03 : 0.024, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);

    osc.connect(g);
    harmonic.connect(hg);
    hg.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.08);
    harmonic.stop(now + 0.08);
  }

  /** Tier 3: Ultra-delicate throttled detent tick for dragging liquid sliders */
  playUiSliderTick(norm: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastUiSliderTickAt < 42) return;
    this.lastUiSliderTickAt = nowMs;

    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, norm));
    const freq = 520 + clamped * 440;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.86, now + 0.018);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.014, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  /** Tier 4: Champagne-gold crystalline sparkle chime for hero & spark actions */
  playUiSparkle(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [1174.66, 1760.0]; // D6 -> A6 ethereal glass overtone

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.036;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.021 : 0.016, t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  /**
   * 粒子圣诞树 11.5s「极夜创世」五幕电影开场 · 第 1~3 幕精准卡点（0.00s - 7.45s）：
   * - 0.00s~1.95s：深空低涌、空灵风铃与高空奇点下坠呼啸；
   * - 1.95s（u=0.17）：破镜撞湖低频共鸣 + 清脆冰晶涟漪；
   * - 2.05s~5.95s（u=0.17..0.52）：拉长舒展的 20 音竖琴/钟琴螺旋盘升音阶 + 星尘风浪扫频；
   * - 5.98s~7.45s（u=0.52..0.65）：1.50s 极具电影张力的渐强蓄能泛音 Riser，7.48s 无缝交棒 playTreeStarCrowning()。
   */
  playTreeEntranceIgnition(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. 0.00s - 1.95s：深空低频呼吸铺垫 + 空灵高空风铃 + 奇点下坠呼啸
    const bedOsc = ctx.createOscillator();
    const bedGain = ctx.createGain();
    bedOsc.type = 'sine';
    bedOsc.frequency.setValueAtTime(64, now);
    bedOsc.frequency.exponentialRampToValueAtTime(94, now + 1.92);
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.linearRampToValueAtTime(0.048, now + 0.55);
    bedGain.gain.exponentialRampToValueAtTime(0.0004, now + 2.02);
    bedOsc.connect(bedGain);
    bedGain.connect(this.masterGain);
    bedOsc.start(now);
    bedOsc.stop(now + 2.06);

    // 极夜空灵风铃微鸣（3 声疏落点缀高空远山格局）
    [
      { t: 0.16, f: 1760.0, amp: 0.020 },
      { t: 0.72, f: 2093.0, amp: 0.022 },
      { t: 1.28, f: 2637.02, amp: 0.018 },
    ].forEach(({ t, f, amp }) => {
      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(f, now + t);
      cg.gain.setValueAtTime(0.0001, now + t);
      cg.gain.linearRampToValueAtTime(amp, now + t + 0.014);
      cg.gain.exponentialRampToValueAtTime(0.0003, now + t + 0.92);
      chime.connect(cg);
      cg.connect(this.masterGain!);
      chime.start(now + t);
      chime.stop(now + t + 0.96);
    });

    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = 'sine';
    dropOsc.frequency.setValueAtTime(2820, now + 0.04);
    dropOsc.frequency.exponentialRampToValueAtTime(265, now + 1.95);
    dropGain.gain.setValueAtTime(0.0001, now + 0.04);
    dropGain.gain.linearRampToValueAtTime(0.042, now + 0.45);
    dropGain.gain.linearRampToValueAtTime(0.074, now + 1.82);
    dropGain.gain.exponentialRampToValueAtTime(0.0004, now + 1.97);
    dropOsc.connect(dropGain);
    dropGain.connect(this.masterGain);
    dropOsc.start(now + 0.04);
    dropOsc.stop(now + 2.00);

    // 2. 1.95s（u=0.17）：奇点破镜撞击星湖的深邃温暖低频共鸣 + 清脆冰晶涟漪三泛音
    const impactT = now + 1.95;
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(126, impactT);
    subOsc.frequency.exponentialRampToValueAtTime(36, impactT + 1.02);
    subGain.gain.setValueAtTime(0.0001, impactT);
    subGain.gain.linearRampToValueAtTime(0.21, impactT + 0.032);
    subGain.gain.exponentialRampToValueAtTime(0.0005, impactT + 1.10);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(impactT);
    subOsc.stop(impactT + 1.14);

    [1318.51, 1975.53, 2637.02].forEach((freq, i) => {
      const bell = ctx.createOscillator();
      const bg = ctx.createGain();
      const bt = impactT + i * 0.036;
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, bt);
      bg.gain.setValueAtTime(0.0001, bt);
      bg.gain.linearRampToValueAtTime(0.044 - i * 0.011, bt + 0.014);
      bg.gain.exponentialRampToValueAtTime(0.0004, bt + 1.05);
      bell.connect(bg);
      bg.connect(this.masterGain!);
      bell.start(bt);
      bell.stop(bt + 1.10);
    });

    // 3. 2.05s - 7.44s：双龙织树星尘风浪扫频 → 第 3 幕倒吸聚能收束气浪（7.44s 留白 40ms 迎爆）
    const swirlStart = now + 2.05;
    const swirlDur = 5.40;
    const noiseLen = Math.floor(ctx.sampleRate * swirlDur);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      const u = i / noiseLen;
      const env = Math.sin(u * Math.PI) * (0.48 + 0.52 * u);
      ch[i] = (Math.random() * 2 - 1) * env * 0.34;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, swirlStart);
    bp.frequency.exponentialRampToValueAtTime(2350, now + 5.95);
    bp.frequency.exponentialRampToValueAtTime(3280, now + 7.42);
    bp.Q.setValueAtTime(2.1, swirlStart);
    bp.Q.linearRampToValueAtTime(4.8, now + 7.42);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, swirlStart);
    nGain.gain.linearRampToValueAtTime(0.095, now + 3.05);
    nGain.gain.linearRampToValueAtTime(0.135, now + 5.90);
    nGain.gain.linearRampToValueAtTime(0.068, now + 6.32);
    nGain.gain.linearRampToValueAtTime(0.155, now + 7.36);
    nGain.gain.exponentialRampToValueAtTime(0.0005, now + 7.45);
    noiseSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    noiseSrc.start(swirlStart);

    // 4. 2.05s - 5.95s：拉长舒展的 20 音梦幻大九五声竖琴/钟琴螺旋盘升音阶
    const climbNotes = [
      220.0, 261.63, 293.66, 329.63, 392.0,
      440.0, 493.88, 587.33, 659.25, 783.99,
      880.0, 987.77, 1046.5, 1174.66, 1318.51,
      1567.98, 1760.0, 1975.53, 2093.0, 2349.32,
    ];
    climbNotes.forEach((freq, idx) => {
      const frac = idx / (climbNotes.length - 1);
      const t = now + 2.05 + Math.pow(frac, 0.96) * 3.90;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      over.type = 'triangle';
      over.frequency.setValueAtTime(freq * 2.0, t);
      og.gain.value = 0.15;

      const peak = 0.030 + frac * 0.032;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.86);

      osc.connect(g);
      over.connect(og);
      og.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      over.start(t);
      osc.stop(t + 0.90);
      over.stop(t + 0.90);
    });

    // 5. 5.98s - 7.45s（u=0.52..0.65，1.50s 屏息蓄能 Riser）：底层温暖抬升 + 双声部水晶泛音 + 倒吸钟琴微珠
    const riserStart = now + 5.98;
    const riserEnd = now + 7.45;
    const riserDur = riserEnd - riserStart;

    // 5a. 底层低频能量涌升（C3 -> C4）
    const swellSub = ctx.createOscillator();
    const swellSubGain = ctx.createGain();
    swellSub.type = 'sine';
    swellSub.frequency.setValueAtTime(130.81, riserStart);
    swellSub.frequency.exponentialRampToValueAtTime(261.63, riserEnd);
    swellSubGain.gain.setValueAtTime(0.0001, riserStart);
    swellSubGain.gain.linearRampToValueAtTime(0.028, riserStart + 0.45);
    swellSubGain.gain.exponentialRampToValueAtTime(0.095, riserEnd - 0.04);
    swellSubGain.gain.exponentialRampToValueAtTime(0.0005, riserEnd + 0.01);
    swellSub.connect(swellSubGain);
    swellSubGain.connect(this.masterGain);
    swellSub.start(riserStart);
    swellSub.stop(riserEnd + 0.03);

    // 5b. 双声部电影级悬浮张力水晶泛音 Riser（G5->C6 & D6->G6）
    const riserPairs: Array<[number, number, number]> = [
      [783.99, 1046.5, 0.056],
      [1174.66, 1567.98, 0.044],
      [1567.98, 2093.0, 0.034],
    ];
    riserPairs.forEach(([fStart, fEnd, peakAmp], idx) => {
      const osc = ctx.createOscillator();
      const detuneOsc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      detuneOsc.type = 'sine';
      osc.frequency.setValueAtTime(fStart, riserStart);
      osc.frequency.exponentialRampToValueAtTime(fEnd, riserEnd - 0.02);
      detuneOsc.frequency.setValueAtTime(fStart * 1.004, riserStart);
      detuneOsc.frequency.exponentialRampToValueAtTime(fEnd * 1.004, riserEnd - 0.02);

      g.gain.setValueAtTime(0.0001, riserStart);
      g.gain.linearRampToValueAtTime(peakAmp * 0.25, riserStart + riserDur * 0.38);
      g.gain.exponentialRampToValueAtTime(peakAmp, riserEnd - 0.035);
      g.gain.exponentialRampToValueAtTime(0.0004, riserEnd + 0.01);

      osc.connect(g);
      detuneOsc.connect(g);
      g.connect(this.masterGain!);
      osc.start(riserStart);
      detuneOsc.start(riserStart);
      osc.stop(riserEnd + 0.03);
      detuneOsc.stop(riserEnd + 0.03);
    });

    // 5c. 4 声加速收拢的树顶倒吸水晶微珠（精准呼应双龙坍缩节奏）
    [
      { dt: 0.14, freq: 1567.98, amp: 0.022 },
      { dt: 0.54, freq: 1760.0, amp: 0.026 },
      { dt: 0.88, freq: 1975.53, amp: 0.031 },
      { dt: 1.16, freq: 2093.0, amp: 0.038 },
    ].forEach(({ dt, freq, amp }) => {
      const t = riserStart + dt;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, Math.min(riserEnd + 0.02, t + 0.44));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(Math.min(riserEnd + 0.04, t + 0.48));
    });
  }

  /**
   * 粒子圣诞树 11.5s 五幕史诗出场 · 第 4 幕（7.48s）顶星加冕全景交响和弦（约 3.85s 璀璨余韵）：
   * 辉煌温暖 Cmaj9 交响 Pad 盛放 + 极光水晶钟共鸣 + 钢片琴高音星辰礼花瀑布，悠然铺展至 11.5s 终幕。
   */
  playTreeStarCrowning(): void {
    const ctx = this.ensureSfxReady();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. 辉煌温暖的 Cmaj9 管弦星穹和弦
    const chord = [130.81, 261.63, 392.0, 493.88, 587.33, 659.25, 783.99];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3500, now);
    lp.frequency.exponentialRampToValueAtTime(1400, now + 3.8);
    lp.connect(this.masterGain);

    chord.forEach((freq, idx) => {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const g = ctx.createGain();
      oscA.type = idx < 2 ? 'sine' : 'triangle';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(freq, now);
      oscB.frequency.setValueAtTime(freq * 1.0035, now);

      const amp = idx === 0 ? 0.098 : idx < 3 ? 0.054 : 0.038;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.12 + idx * 0.025);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 3.85);

      oscA.connect(g);
      oscB.connect(g);
      g.connect(lp);
      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 3.92);
      oscB.stop(now + 3.92);
    });

    // 2. 圣星加冕瞬间清越水晶钟主鸣
    [1046.5, 1567.98, 2093.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.028);
      g.gain.setValueAtTime(0.0001, now + i * 0.028);
      g.gain.linearRampToValueAtTime(0.072 - i * 0.015, now + i * 0.028 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 1.85);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.028);
      osc.stop(now + 1.9);
    });

    // 3. 高空礼花星雨倾泻钢片琴碎钻音珠
    const rainNotes = [2637.02, 2349.32, 3135.96, 1975.53, 2793.83, 2093.0, 3520.0, 2637.02, 1567.98, 2349.32];
    rainNotes.forEach((freq, idx) => {
      const t = now + 0.16 + idx * 0.125 + (idx % 2) * 0.02;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.036 * (1 - idx * 0.055), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 0.52);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.56);
    });
  }

  dispose(): void {
    this.stopFinaleAudio();
    if (this.finaleDucking) {
      this.finaleDucking = false;
    }
    this.storybookDucking = false;
    this.stopSchedulers();
    this.stopVinyl(false);
    if (this.candleBreathSource) {
      try {
        this.candleBreathSource.stop();
        this.candleBreathSource.disconnect();
      } catch {
        // ignore
      }
      this.candleBreathSource = null;
    }
    this.candleBreathFilter = null;
    this.candleBreathGain = null;
    for (const id of this.pianoNoteTimers) {
      window.clearTimeout(id);
    }
    this.pianoNoteTimers = [];
    if (this.pianoDuckTimer !== null) {
      window.clearTimeout(this.pianoDuckTimer);
      this.pianoDuckTimer = null;
    }
    this.pianoBus = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
