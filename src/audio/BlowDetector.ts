/**
 * BlowDetector — Real-time microphone airflow + zero-barrier manual hold-to-blow detector
 * for the 1956 Christmas Eve Mantel Candle Wish Ritual (S9).
 *
 * Design principles:
 * - Privacy-first: NEVER requests microphone permission unless the user explicitly invokes `startMic()`.
 * - Clean hardware release: immediately stops all MediaStreamTracks & closes internal AudioContext on `stopMic()` / `dispose()`.
 * - Noise-resilient airflow signature: tracks adaptive ambient noise floor, isolates broadband breath
 *   energy (90–760 Hz low-mid rumble + 850–3200 Hz air hiss + zero-crossing density), so a gentle
 *   puff toward the laptop/phone mic bends the 3D candle flame naturally without accidental triggers.
 * - Zero-barrier fallback: holding Space or pressing the on-screen Blow button drives an organic,
 *   subtly trembling breath curve with identical 3D flame-bend & extinguish satisfaction.
 */

export type BlowMicStatus = 'idle' | 'requesting' | 'listening' | 'denied' | 'unsupported';

export interface BlowSample {
  /** Instantaneous wind strength [0..1] for bending 3D flames in real time */
  strength: number;
  /** Accumulated extinguish charge [0..1] (reaches 1.0 -> candles blow out!) */
  progress: number;
  /** Active input source contributing this frame */
  source: 'mic' | 'manual' | 'none';
  /** True on the single frame when progress crosses 1.0 */
  extinguishedNow: boolean;
}

export class BlowDetector {
  private micStatus: BlowMicStatus = 'idle';
  private onStatusChange?: (status: BlowMicStatus, message?: string) => void;

  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private timeBuf: Uint8Array<ArrayBuffer> | null = null;

  private manualBlowing = false;
  private manualElapsed = 0;
  private smoothStrength = 0;
  private progress = 0;
  private noiseFloor = 0.032;
  private peakHold = 0;
  private extinguishedLatch = false;
  private clock = 0;
  private micRequestSeq = 0;

  constructor(onStatusChange?: (status: BlowMicStatus, message?: string) => void) {
    this.onStatusChange = onStatusChange;
  }

  getMicStatus(): BlowMicStatus {
    return this.micStatus;
  }

  isMicListening(): boolean {
    return this.micStatus === 'listening';
  }

  isManualBlowing(): boolean {
    return this.manualBlowing;
  }

  private setStatus(status: BlowMicStatus, message?: string): void {
    if (this.micStatus === status && !message) return;
    this.micStatus = status;
    this.onStatusChange?.(status, message);
  }

  async startMic(): Promise<boolean> {
    if (this.micStatus === 'listening' || this.micStatus === 'requesting') {
      return this.micStatus === 'listening';
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      this.setStatus('unsupported', '当前浏览器不支持麦克风检测，可直接长按空格或按钮吹气');
      return false;
    }

    this.setStatus('requesting');
    const reqId = ++this.micRequestSeq;
    try {
      let stream: MediaStream;
      try {
        // Disable noise suppression & echo cancellation so steady breath airflow is preserved cleanly
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
          video: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }

      // If caller cancelled while permission prompt was open
      if (reqId !== this.micRequestSeq) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      const Ctor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.42;
      src.connect(analyser);

      this.stream = stream;
      this.audioCtx = ctx;
      this.sourceNode = src;
      this.analyser = analyser;
      this.freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.timeBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.noiseFloor = 0.036;
      this.peakHold = 0;

      this.setStatus('listening');
      return true;
    } catch {
      this.stopMic(false);
      this.setStatus('denied', '未开启麦克风权限，已就绪长按空格或按钮吹气许愿');
      return false;
    }
  }

  stopMic(resetToIdle = true): void {
    this.micRequestSeq += 1;
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // ignore
      }
      this.analyser = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.stream = null;
    }
    if (this.audioCtx) {
      const ctx = this.audioCtx;
      this.audioCtx = null;
      void ctx.close().catch(() => {
        // ignore
      });
    }
    this.freqBuf = null;
    this.timeBuf = null;
    if (resetToIdle) {
      this.setStatus('idle');
    }
  }

  setManualBlowing(active: boolean): void {
    if (this.manualBlowing === active) return;
    this.manualBlowing = active;
    if (active) {
      this.manualElapsed = 0;
    }
  }

  resetCharge(): void {
    this.progress = 0;
    this.smoothStrength = 0;
    this.extinguishedLatch = false;
    this.manualBlowing = false;
    this.manualElapsed = 0;
    this.peakHold = 0;
  }

  private readMicBlowStrength(dt: number): number {
    if (this.micStatus !== 'listening' || !this.analyser || !this.freqBuf || !this.timeBuf || !this.audioCtx) {
      return 0;
    }

    this.analyser.getByteFrequencyData(this.freqBuf);
    this.analyser.getByteTimeDomainData(this.timeBuf);

    // 1. Time-domain RMS & zero-crossing rate
    let sumSq = 0;
    let zeroCrossings = 0;
    let prevSign = this.timeBuf[0] >= 128 ? 1 : -1;
    for (let i = 0; i < this.timeBuf.length; i++) {
      const v = (this.timeBuf[i] - 128) / 128;
      sumSq += v * v;
      const sign = v >= 0 ? 1 : -1;
      if (sign !== prevSign) {
        zeroCrossings++;
        prevSign = sign;
      }
    }
    const rms = Math.sqrt(sumSq / this.timeBuf.length);
    const zcr = zeroCrossings / this.timeBuf.length;

    // 2. Frequency band averages
    const binHz = this.audioCtx.sampleRate / this.analyser.fftSize;
    const avgBand = (loHz: number, hiHz: number): number => {
      const lo = Math.max(1, Math.floor(loHz / binHz));
      const hi = Math.min(this.freqBuf!.length - 1, Math.ceil(hiHz / binHz));
      if (hi <= lo) return 0;
      let acc = 0;
      for (let i = lo; i <= hi; i++) acc += this.freqBuf![i];
      return acc / ((hi - lo + 1) * 255);
    };

    const lowAir = avgBand(70, 560); // Breath pressure against mic capsule (strongest when blowing!)
    const midAir = avgBand(560, 1650); // Broadband rushing wind
    const highHiss = avgBand(1650, 4200); // Soft sibilant breath hiss
    const rawEnergy = lowAir * 0.56 + midAir * 0.28 + highHiss * 0.16;

    // Adaptive ambient noise floor: slowly tracks quiet room hum, ignores loud gusts
    if (rawEnergy < this.noiseFloor + 0.055) {
      this.noiseFloor += (rawEnergy - this.noiseFloor) * Math.min(1, dt * 1.4);
    } else {
      this.noiseFloor += (rawEnergy - this.noiseFloor) * Math.min(1, dt * 0.06);
    }
    this.noiseFloor = Math.max(0.015, Math.min(0.24, this.noiseFloor));

    const excess = Math.max(0, rawEnergy - this.noiseFloor * 1.32 - 0.024);

    // Broadband breath has meaningful low-mid pressure OR diffuse hiss; gentle speech still works lightly
    // while genuine puffing directly across the mic gives full responsive punch
    const breathBroadband = lowAir > 0.08 ? 1.0 : 0.72;
    const zcrBoost = zcr > 0.035 && zcr < 0.48 ? 1.08 : 0.92;
    const rmsBoost = Math.min(1.35, 0.55 + rms * 3.8);

    const instant = Math.max(0, Math.min(1, excess * 3.65 * breathBroadband * zcrBoost * rmsBoost));
    this.peakHold = Math.max(instant, this.peakHold - dt * 1.9);
    return Math.max(instant, this.peakHold * 0.65);
  }

  sample(dt: number, canExtinguish: boolean): BlowSample {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    this.clock += safeDt;

    let manualStrength = 0;
    if (this.manualBlowing) {
      this.manualElapsed += safeDt;
      // Ramp up naturally in ~0.26s with organic breath micro-tremor
      const ramp = Math.min(1, this.manualElapsed / 0.26);
      const tremor =
        0.92 + Math.sin(this.clock * 14.5) * 0.055 + Math.cos(this.clock * 23.1) * 0.03;
      manualStrength = Math.min(1, (0.34 + ramp * 0.66) * tremor);
    }

    const micStrength = this.readMicBlowStrength(safeDt);

    let targetStrength = 0;
    let source: 'mic' | 'manual' | 'none' = 'none';
    if (manualStrength >= micStrength && manualStrength > 0.02) {
      targetStrength = manualStrength;
      source = 'manual';
    } else if (micStrength > 0.04) {
      targetStrength = micStrength;
      source = 'mic';
    }

    const riseRate = targetStrength > this.smoothStrength ? 11.5 : 6.2;
    this.smoothStrength += (targetStrength - this.smoothStrength) * Math.min(1, safeDt * riseRate);
    if (this.smoothStrength < 0.004) this.smoothStrength = 0;

    let extinguishedNow = false;
    if (canExtinguish && !this.extinguishedLatch) {
      if (this.smoothStrength > 0.16) {
        // Gentle sustained puff (~1.25s full blow) or strong gust (~0.75s) blows out the flames cleanly
        const chargeRate = source === 'manual' ? 0.82 : 0.96;
        this.progress = Math.min(1, this.progress + Math.pow(this.smoothStrength, 1.05) * safeDt * chargeRate);
      } else {
        // Soft decay when user pauses between breaths
        this.progress = Math.max(0, this.progress - safeDt * 0.42);
      }

      if (this.progress >= 1) {
        this.extinguishedLatch = true;
        extinguishedNow = true;
      }
    } else if (!canExtinguish) {
      this.progress = Math.max(0, this.progress - safeDt * 1.4);
    }

    return {
      strength: this.smoothStrength,
      progress: this.progress,
      source,
      extinguishedNow,
    };
  }

  dispose(): void {
    this.stopMic(false);
    this.manualBlowing = false;
  }
}
