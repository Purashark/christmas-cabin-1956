import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import { getSurpriseConfig } from '../config/surpriseConfig';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export type PianoPlayMode = 'magic' | 'guided' | 'free';

interface PianoKeyDef {
  midi: number;
  note: string;
  solfege: string;
  keyLabel: string;
  code: string;
  isBlack: boolean;
  /** White-key slot index (integer for white keys, half-step offset for black keys) */
  slot: number;
}

interface SongNote {
  midi: number;
  beats: number;
  /** Optional 1956 left-hand bass note played automatically in Magic mode & Demo */
  bass?: number;
  /** Optional warm 1956 salon chord voicing played automatically in Magic mode & Demo */
  chord?: number[];
  /** Marks a strong bar downbeat that triggers whole-room party sparkle accents */
  accent?: boolean;
}

interface PianoSong {
  id: string;
  title: string;
  subtitle: string;
  tempoMs: number;
  notes: SongNote[];
}

export interface PianoNoteEventInfo {
  midi: number;
  normalizedX: number;
  isAccent: boolean;
  isMagic: boolean;
  combo: number;
}

export interface PianoMiniGameCallbacks {
  onNotePlayed?: (midi: number, normalizedX: number, info?: PianoNoteEventInfo) => void;
  onSongCompleted?: (songTitle: string, accuracy: number, mode: PianoPlayMode) => void;
  onOpenChange?: (open: boolean) => void;
  onToggleViewMode?: (partyWide: boolean) => void;
  onOpenWallet?: () => void;
}

const WHITE_KEY_COUNT = 12;

const PIANO_KEYS: PianoKeyDef[] = [
  // C4 - B4
  { midi: 60, note: 'C4', solfege: '1', keyLabel: 'A', code: 'KeyA', isBlack: false, slot: 0 },
  { midi: 61, note: 'C#4', solfege: '#1', keyLabel: 'W', code: 'KeyW', isBlack: true, slot: 0.68 },
  { midi: 62, note: 'D4', solfege: '2', keyLabel: 'S', code: 'KeyS', isBlack: false, slot: 1 },
  { midi: 63, note: 'D#4', solfege: '#2', keyLabel: 'E', code: 'KeyE', isBlack: true, slot: 1.72 },
  { midi: 64, note: 'E4', solfege: '3', keyLabel: 'D', code: 'KeyD', isBlack: false, slot: 2 },
  { midi: 65, note: 'F4', solfege: '4', keyLabel: 'F', code: 'KeyF', isBlack: false, slot: 3 },
  { midi: 66, note: 'F#4', solfege: '#4', keyLabel: 'T', code: 'KeyT', isBlack: true, slot: 3.66 },
  { midi: 67, note: 'G4', solfege: '5', keyLabel: 'G', code: 'KeyG', isBlack: false, slot: 4 },
  { midi: 68, note: 'G#4', solfege: '#5', keyLabel: 'Y', code: 'KeyY', isBlack: true, slot: 4.7 },
  { midi: 69, note: 'A4', solfege: '6', keyLabel: 'H', code: 'KeyH', isBlack: false, slot: 5 },
  { midi: 70, note: 'A#4', solfege: '#6', keyLabel: 'U', code: 'KeyU', isBlack: true, slot: 5.74 },
  { midi: 71, note: 'B4', solfege: '7', keyLabel: 'J', code: 'KeyJ', isBlack: false, slot: 6 },
  // C5 - G5
  { midi: 72, note: 'C5', solfege: '1̇', keyLabel: 'K', code: 'KeyK', isBlack: false, slot: 7 },
  { midi: 73, note: 'C#5', solfege: '#1̇', keyLabel: 'O', code: 'KeyO', isBlack: true, slot: 7.68 },
  { midi: 74, note: 'D5', solfege: '2̇', keyLabel: 'L', code: 'KeyL', isBlack: false, slot: 8 },
  { midi: 75, note: 'D#5', solfege: '#2̇', keyLabel: 'P', code: 'KeyP', isBlack: true, slot: 8.72 },
  { midi: 76, note: 'E5', solfege: '3̇', keyLabel: ';', code: 'Semicolon', isBlack: false, slot: 9 },
  { midi: 77, note: 'F5', solfege: '4̇', keyLabel: "'", code: 'Quote', isBlack: false, slot: 10 },
  { midi: 78, note: 'F#5', solfege: '#4̇', keyLabel: '[', code: 'BracketLeft', isBlack: true, slot: 10.66 },
  { midi: 79, note: 'G5', solfege: '5̇', keyLabel: ']', code: 'BracketRight', isBlack: false, slot: 11 },
];

const KEY_BY_MIDI = new Map<number, PianoKeyDef>(PIANO_KEYS.map((k) => [k.midi, k]));
const KEY_BY_CODE = new Map<string, PianoKeyDef>(PIANO_KEYS.map((k) => [k.code, k]));

// Warm 1956 salon jazz voicings in C major
const C_MAJ7 = [52, 55, 59];
const C_MAJ = [52, 55, 60];
const F_MAJ7 = [53, 57, 60];
const G7 = [53, 55, 59];
const D_MIN7 = [53, 57, 60];
const A_MIN7 = [52, 55, 60];
const D7 = [54, 57, 60];

const PIANO_SONGS: PianoSong[] = [
  {
    id: 'jingle_bells',
    title: '铃儿响叮当',
    subtitle: 'Jingle Bells · 1956 爵士雪橇',
    tempoMs: 310,
    notes: [
      { midi: 64, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 64, beats: 1.0 },
      { midi: 64, beats: 1.8, bass: 55, chord: C_MAJ },
      { midi: 64, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 64, beats: 1.0 },
      { midi: 64, beats: 1.8, bass: 55, chord: C_MAJ },
      { midi: 64, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 67, beats: 1.0 },
      { midi: 60, beats: 1.3, bass: 45, chord: A_MIN7 },
      { midi: 62, beats: 0.7 },
      { midi: 64, beats: 2.2, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 65, beats: 1.0, bass: 41, chord: F_MAJ7, accent: true },
      { midi: 65, beats: 1.0 },
      { midi: 65, beats: 1.3, bass: 48, chord: F_MAJ7 },
      { midi: 65, beats: 0.7 },
      { midi: 65, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 64, beats: 1.0 },
      { midi: 64, beats: 1.0, bass: 45, chord: A_MIN7 },
      { midi: 64, beats: 1.0 },
      { midi: 62, beats: 1.0, bass: 50, chord: D7, accent: true },
      { midi: 62, beats: 1.0 },
      { midi: 64, beats: 1.0, bass: 50, chord: D_MIN7 },
      { midi: 62, beats: 1.5, bass: 43, chord: G7 },
      { midi: 67, beats: 2.0, bass: 43, chord: G7, accent: true },
      // Second joyful refrain phrase resolving home to C5!
      { midi: 64, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 64, beats: 1.0 },
      { midi: 64, beats: 1.8, bass: 55, chord: C_MAJ },
      { midi: 64, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 67, beats: 1.0 },
      { midi: 60, beats: 1.2, bass: 45, chord: A_MIN7 },
      { midi: 62, beats: 0.8 },
      { midi: 64, beats: 1.8, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 65, beats: 1.0, bass: 41, chord: F_MAJ7 },
      { midi: 65, beats: 1.0 },
      { midi: 64, beats: 1.0, bass: 48, chord: C_MAJ },
      { midi: 64, beats: 1.0 },
      { midi: 67, beats: 1.0, bass: 43, chord: G7, accent: true },
      { midi: 67, beats: 1.0 },
      { midi: 65, beats: 1.0, bass: 43, chord: G7 },
      { midi: 62, beats: 1.0 },
      { midi: 60, beats: 2.4, bass: 48, chord: [52, 55, 60, 64], accent: true },
    ],
  },
  {
    id: 'silent_night',
    title: '平安夜',
    subtitle: 'Silent Night · 1956 炉火华尔兹',
    tempoMs: 460,
    notes: [
      { midi: 67, beats: 1.5, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 69, beats: 0.6 },
      { midi: 67, beats: 1.0, chord: C_MAJ },
      { midi: 64, beats: 2.0, bass: 48, chord: C_MAJ7 },
      { midi: 67, beats: 1.5, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 69, beats: 0.6 },
      { midi: 67, beats: 1.0, chord: C_MAJ },
      { midi: 64, beats: 2.0, bass: 48, chord: C_MAJ7 },
      { midi: 74, beats: 1.5, bass: 43, chord: G7, accent: true },
      { midi: 74, beats: 0.9 },
      { midi: 71, beats: 2.0, bass: 43, chord: G7 },
      { midi: 72, beats: 1.5, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 72, beats: 0.9 },
      { midi: 67, beats: 2.0, bass: 48, chord: C_MAJ },
      { midi: 69, beats: 1.2, bass: 41, chord: F_MAJ7, accent: true },
      { midi: 69, beats: 0.9 },
      { midi: 72, beats: 1.3, chord: F_MAJ7 },
      { midi: 71, beats: 0.7 },
      { midi: 69, beats: 1.0, bass: 41, chord: D_MIN7 },
      { midi: 67, beats: 1.4, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 69, beats: 0.7 },
      { midi: 67, beats: 1.0, chord: G7 },
      { midi: 64, beats: 2.2, bass: 48, chord: [52, 55, 59, 64], accent: true },
    ],
  },
  {
    id: 'we_wish',
    title: '祝你圣诞快乐',
    subtitle: 'We Wish You a Merry Christmas',
    tempoMs: 345,
    notes: [
      { midi: 67, beats: 1.0, bass: 43, chord: G7 },
      { midi: 72, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 72, beats: 0.6 },
      { midi: 74, beats: 0.6 },
      { midi: 72, beats: 0.6 },
      { midi: 71, beats: 0.6 },
      { midi: 69, beats: 1.0, bass: 41, chord: F_MAJ7, accent: true },
      { midi: 69, beats: 1.0 },
      { midi: 69, beats: 1.0, chord: D_MIN7 },
      { midi: 74, beats: 1.0, bass: 50, chord: D7, accent: true },
      { midi: 74, beats: 0.6 },
      { midi: 76, beats: 0.6 },
      { midi: 74, beats: 0.6 },
      { midi: 72, beats: 0.6 },
      { midi: 71, beats: 1.0, bass: 43, chord: G7, accent: true },
      { midi: 67, beats: 1.0 },
      { midi: 67, beats: 1.0, chord: G7 },
      { midi: 76, beats: 1.0, bass: 48, chord: C_MAJ7, accent: true },
      { midi: 76, beats: 0.6 },
      { midi: 77, beats: 0.6 },
      { midi: 76, beats: 0.6 },
      { midi: 74, beats: 0.6 },
      { midi: 72, beats: 1.0, bass: 45, chord: A_MIN7, accent: true },
      { midi: 69, beats: 1.0, bass: 41, chord: F_MAJ7 },
      { midi: 67, beats: 0.8 },
      { midi: 69, beats: 1.0, bass: 50, chord: D_MIN7 },
      { midi: 74, beats: 1.0, bass: 43, chord: G7, accent: true },
      { midi: 71, beats: 1.0, chord: G7 },
      { midi: 72, beats: 2.2, bass: 48, chord: [52, 55, 60, 64], accent: true },
    ],
  },
  {
    id: 'o_christmas_tree',
    title: '圣诞树',
    subtitle: 'O Tannenbaum · 暖冬复古小夜曲',
    tempoMs: 390,
    notes: [
      { midi: 60, beats: 1.0, bass: 48, chord: C_MAJ },
      { midi: 65, beats: 1.2, bass: 41, chord: F_MAJ7, accent: true },
      { midi: 65, beats: 0.6 },
      { midi: 65, beats: 1.2 },
      { midi: 67, beats: 1.0, bass: 48, chord: C_MAJ7 },
      { midi: 69, beats: 1.2, bass: 45, chord: A_MIN7, accent: true },
      { midi: 69, beats: 0.6 },
      { midi: 69, beats: 1.6, chord: F_MAJ7 },
      { midi: 69, beats: 0.8 },
      { midi: 67, beats: 0.8, bass: 48, chord: C_MAJ },
      { midi: 69, beats: 0.8 },
      { midi: 70, beats: 1.2, bass: 46, chord: [53, 58, 62], accent: true },
      { midi: 64, beats: 1.2, bass: 48, chord: [52, 55, 58] },
      { midi: 67, beats: 1.2, bass: 48, chord: C_MAJ7 },
      { midi: 65, beats: 2.0, bass: 41, chord: F_MAJ7, accent: true },
      { midi: 72, beats: 0.9, bass: 48, chord: C_MAJ7 },
      { midi: 72, beats: 0.9 },
      { midi: 69, beats: 1.2, bass: 41, chord: F_MAJ7, accent: true },
      { midi: 74, beats: 1.6, bass: 50, chord: D_MIN7 },
      { midi: 72, beats: 0.9 },
      { midi: 72, beats: 0.9, bass: 48, chord: C_MAJ },
      { midi: 70, beats: 1.1, bass: 46, chord: [53, 58, 62], accent: true },
      { midi: 70, beats: 1.5 },
      { midi: 70, beats: 0.9 },
      { midi: 70, beats: 0.9 },
      { midi: 67, beats: 1.2, bass: 48, chord: [52, 55, 58], accent: true },
      { midi: 72, beats: 1.6 },
      { midi: 70, beats: 0.9 },
      { midi: 69, beats: 1.1, bass: 41, chord: F_MAJ7 },
      { midi: 67, beats: 1.1, bass: 48, chord: C_MAJ7 },
      { midi: 65, beats: 2.4, bass: 41, chord: [53, 57, 60, 65], accent: true },
    ],
  },
];

export class PianoMiniGame {
  private audio: ChristmasAudioEngine;
  private callbacks: PianoMiniGameCallbacks;

  private rootEl: HTMLDivElement;
  private ribbonEl!: HTMLDivElement;
  private progressFillEl!: HTMLDivElement;
  private statsEl!: HTMLDivElement;
  private keyboardEl!: HTMLDivElement;
  private resultBannerEl!: HTMLDivElement;
  private rewardChipEl!: HTMLButtonElement;
  private eqBarsEl!: HTMLDivElement;
  private demoBtnEl!: HTMLButtonElement;
  private viewBtnEl!: HTMLButtonElement;
  private modeMagicBtnEl!: HTMLButtonElement;
  private modeGuidedBtnEl!: HTMLButtonElement;
  private modeFreeBtnEl!: HTMLButtonElement;
  private songBtnEls = new Map<string, HTMLButtonElement>();
  private keyBtnEls = new Map<number, HTMLButtonElement>();

  private openState = false;
  private mode: PianoPlayMode = 'magic';
  private partyWideView = true;
  private songIndex = 0;
  private stepIndex = 0;
  private combo = 0;
  private maxCombo = 0;
  private hitCount = 0;
  private missCount = 0;
  private songFinished = false;
  private demoPlaying = false;
  private pointerDown = false;
  private lastSlideMidi: number | null = null;
  private freeHistory: string[] = [];
  private lastMagicTriggerMs = 0;
  private activeFlashTimers = new Map<number, number>();
  private wrongFlashTimers = new Map<number, number>();
  private eqTimer: number | null = null;
  private rewardChipTimer: number | null = null;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPointerUp: () => void;

  constructor(audio: ChristmasAudioEngine, callbacks: PianoMiniGameCallbacks = {}) {
    this.audio = audio;
    this.callbacks = callbacks;

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'piano-studio-overlay';
    this.rootEl.setAttribute('aria-hidden', 'true');
    this.rootEl.innerHTML = this.buildTemplate();
    document.body.appendChild(this.rootEl);

    this.bindDom();

    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundPointerUp = () => {
      this.pointerDown = false;
      this.lastSlideMidi = null;
    };

    window.addEventListener('keydown', this.boundKeyDown, true);
    window.addEventListener('keyup', this.boundKeyUp, true);
    window.addEventListener('pointerup', this.boundPointerUp);

    this.renderKeyboard();
    this.resetProgress();
  }

  private buildTemplate(): string {
    const songTabs = PIANO_SONGS.map(
      (s, idx) =>
        `<button class="piano-song-pill ${idx === 0 ? 'active' : ''}" data-song-id="${s.id}" type="button">${s.title}</button>`
    ).join('');

    return `
      <div class="piano-stack">
        <button id="piano-reward-chip" class="piano-reward-chip lg-surface" type="button" aria-hidden="true">
          <span class="piano-reward-icon" aria-hidden="true">${UI_ICONS.gift}</span>
          <span class="piano-reward-text"></span>
          <span class="piano-reward-cta">拉拉炮</span>
        </button>

        <div class="piano-studio-card lg-surface" role="dialog" aria-label="1956 沙龙钢琴">
          <div class="piano-studio-header">
            <div class="piano-studio-brand">
              <span class="piano-brand-icon" aria-hidden="true">${UI_ICONS.piano}</span>
              <span class="piano-brand-year">1956</span>
              <span class="piano-brand-dot" aria-hidden="true"></span>
              <strong class="piano-brand-name">沙龙钢琴</strong>
              <div id="piano-eq-bars" class="piano-eq-bars" aria-hidden="true">
                <i></i><i></i><i></i><i></i>
              </div>
            </div>

            <div class="piano-mode-group" role="tablist" data-lg-group="piano-mode" data-lg-pill="gold">
              <button id="piano-mode-magic" class="piano-mode-btn active" type="button" title="敲键盘任意键或点任意琴键，自动奏响主旋律与 1956 爵士和弦">魔法成曲</button>
              <button id="piano-mode-guided" class="piano-mode-btn" type="button" title="跟随香槟金微光提示键逐音演奏">跟弹</button>
              <button id="piano-mode-free" class="piano-mode-btn" type="button" title="20 键自由即兴演奏">自由</button>
            </div>

            <div class="piano-studio-controls">
              <button id="piano-view-btn" class="piano-ghost-btn" type="button" title="切换全景派对视野 / 琴凳特写">
                ${UI_ICONS.eyeOn}<span>特写</span>
              </button>
              <button id="piano-demo-btn" class="piano-ghost-btn" type="button" data-lg-sound="none" title="聆听 1956 自动示范">
                ${UI_ICONS.play}<span>示范</span>
              </button>
              <span class="piano-ctrl-sep" aria-hidden="true"></span>
              <button id="piano-close-btn" class="piano-close-btn" type="button" title="收起钢琴 (Esc)" aria-label="收起钢琴">${UI_ICONS.close}</button>
            </div>
          </div>

          <div class="piano-score-row">
            <div class="piano-song-tabs" data-lg-group="piano-song" data-lg-pill="glass">${songTabs}</div>
            <div class="piano-live-right">
              <div id="piano-note-ribbon" class="piano-note-ribbon"></div>
              <div id="piano-stats" class="piano-stats"></div>
            </div>
          </div>

          <div id="piano-result-banner" class="piano-result-banner"></div>

          <div class="piano-progress-track" aria-hidden="true">
            <div id="piano-progress-fill" class="piano-progress-fill"></div>
          </div>

          <div id="piano-keyboard" class="piano-keyboard" aria-label="复古象牙钢琴键盘"></div>
        </div>
      </div>
    `;
  }

  private bindDom(): void {
    this.ribbonEl = this.rootEl.querySelector('#piano-note-ribbon') as HTMLDivElement;
    this.progressFillEl = this.rootEl.querySelector('#piano-progress-fill') as HTMLDivElement;
    this.statsEl = this.rootEl.querySelector('#piano-stats') as HTMLDivElement;
    this.keyboardEl = this.rootEl.querySelector('#piano-keyboard') as HTMLDivElement;
    this.resultBannerEl = this.rootEl.querySelector('#piano-result-banner') as HTMLDivElement;
    this.rewardChipEl = this.rootEl.querySelector('#piano-reward-chip') as HTMLButtonElement;
    this.eqBarsEl = this.rootEl.querySelector('#piano-eq-bars') as HTMLDivElement;
    this.demoBtnEl = this.rootEl.querySelector('#piano-demo-btn') as HTMLButtonElement;
    this.viewBtnEl = this.rootEl.querySelector('#piano-view-btn') as HTMLButtonElement;
    this.modeMagicBtnEl = this.rootEl.querySelector('#piano-mode-magic') as HTMLButtonElement;
    this.modeGuidedBtnEl = this.rootEl.querySelector('#piano-mode-guided') as HTMLButtonElement;
    this.modeFreeBtnEl = this.rootEl.querySelector('#piano-mode-free') as HTMLButtonElement;

    this.rootEl.querySelector('#piano-close-btn')?.addEventListener('click', () => this.close());
    this.rewardChipEl.addEventListener('click', () => {
      this.hideRewardChip();
      this.callbacks.onOpenWallet?.();
    });

    this.modeMagicBtnEl.addEventListener('click', () => this.setMode('magic'));
    this.modeGuidedBtnEl.addEventListener('click', () => this.setMode('guided'));
    this.modeFreeBtnEl.addEventListener('click', () => this.setMode('free'));

    this.viewBtnEl.addEventListener('click', () => {
      this.partyWideView = !this.partyWideView;
      this.syncViewButton();
      this.callbacks.onToggleViewMode?.(this.partyWideView);
    });

    this.demoBtnEl.addEventListener('click', () => {
      if (this.demoPlaying) {
        this.stopDemo();
      } else {
        this.startDemo();
      }
    });

    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-song-id]').forEach((btn) => {
      const id = btn.dataset.songId!;
      this.songBtnEls.set(id, btn);
      btn.addEventListener('click', () => {
        const idx = PIANO_SONGS.findIndex((s) => s.id === id);
        if (idx >= 0) {
          this.stopDemo();
          this.songIndex = idx;
          if (this.mode === 'free') {
            this.mode = 'magic';
          }
          this.syncModeAndSongButtons();
          this.resetProgress();
        }
      });
    });

    this.resultBannerEl.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-piano-result-act]');
      if (!target) return;
      const act = target.dataset.pianoResultAct;
      if (act === 'replay') {
        this.resetProgress();
      } else if (act === 'next') {
        this.songIndex = (this.songIndex + 1) % PIANO_SONGS.length;
        this.syncModeAndSongButtons();
        this.resetProgress();
      } else if (act === 'wallet') {
        this.callbacks.onOpenWallet?.();
      } else if (act === 'free') {
        this.setMode('free');
      }
    });
  }

  private renderKeyboard(): void {
    this.keyboardEl.innerHTML = '';
    this.keyBtnEls.clear();

    const whiteWrap = document.createElement('div');
    whiteWrap.className = 'piano-white-layer';

    const blackWrap = document.createElement('div');
    blackWrap.className = 'piano-black-layer';

    for (const def of PIANO_KEYS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = def.isBlack ? 'piano-key black' : 'piano-key white';
      btn.dataset.midi = String(def.midi);
      btn.setAttribute('data-lg-no-press', '');
      btn.setAttribute('data-lg-no-fx', '');
      btn.setAttribute('data-lg-sound', 'none');
      btn.setAttribute('aria-label', `${def.note} (${def.keyLabel})`);

      if (def.isBlack) {
        const leftPct = (def.slot / WHITE_KEY_COUNT) * 100;
        btn.style.left = `${leftPct.toFixed(3)}%`;
        btn.innerHTML = `<span class="pk-kbd">${def.keyLabel}</span>`;
        blackWrap.appendChild(btn);
      } else {
        btn.innerHTML = `
          <span class="pk-guide-dot" aria-hidden="true"></span>
          <span class="pk-note">${def.note}</span>
          <span class="pk-kbd">${def.keyLabel}</span>
        `;
        whiteWrap.appendChild(btn);
      }

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.pointerDown = true;
        this.lastSlideMidi = def.midi;
        this.handleKeyAction(def.midi, true);
      });
      btn.addEventListener('pointerenter', () => {
        if (!this.pointerDown || this.lastSlideMidi === def.midi) return;
        this.lastSlideMidi = def.midi;
        this.handleKeyAction(def.midi, true);
      });

      this.keyBtnEls.set(def.midi, btn);
    }

    this.keyboardEl.appendChild(whiteWrap);
    this.keyboardEl.appendChild(blackWrap);
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(initialSongId?: string): void {
    if (initialSongId) {
      const idx = PIANO_SONGS.findIndex((s) => s.id === initialSongId);
      if (idx >= 0) {
        this.songIndex = idx;
      }
    }
    this.openState = true;
    this.partyWideView = true;
    this.rootEl.classList.add('open');
    this.rootEl.setAttribute('aria-hidden', 'false');
    this.audio.setPianoDucking(true);
    this.syncModeAndSongButtons();
    this.syncViewButton();
    if (this.mode !== 'free' && this.songFinished) {
      this.resetProgress();
    } else {
      this.renderRibbonAndGuides();
    }
    this.callbacks.onOpenChange?.(true);
    this.callbacks.onToggleViewMode?.(this.partyWideView);
    requestAnimationFrame(() => uiMotion.syncScope(this.rootEl, true));
  }

  close(): void {
    if (!this.openState) return;
    this.stopDemo();
    this.hideRewardChip();
    this.openState = false;
    this.pointerDown = false;
    this.lastSlideMidi = null;
    this.rootEl.classList.remove('open');
    this.rootEl.setAttribute('aria-hidden', 'true');
    this.audio.setPianoDucking(false);
    this.callbacks.onOpenChange?.(false);
  }

  toggle(): boolean {
    if (this.openState) {
      this.close();
      return false;
    }
    this.open();
    return true;
  }

  showRewardChip(text: string): void {
    const label = this.rewardChipEl.querySelector('.piano-reward-text');
    if (label) label.textContent = text;
    this.rewardChipEl.classList.add('visible');
    this.rewardChipEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => uiMotion.spawnSparkAtElement(this.rewardChipEl, 'gold', 8));
    if (this.rewardChipTimer !== null) {
      window.clearTimeout(this.rewardChipTimer);
    }
    this.rewardChipTimer = window.setTimeout(() => {
      this.hideRewardChip();
    }, 9500);
  }

  private hideRewardChip(): void {
    this.rewardChipEl.classList.remove('visible');
    this.rewardChipEl.setAttribute('aria-hidden', 'true');
    if (this.rewardChipTimer !== null) {
      window.clearTimeout(this.rewardChipTimer);
      this.rewardChipTimer = null;
    }
  }

  private setMode(mode: PianoPlayMode): void {
    if (this.mode === mode) return;
    this.stopDemo();
    this.mode = mode;
    this.syncModeAndSongButtons();
    if (mode !== 'free') {
      this.resetProgress();
    } else {
      this.resultBannerEl.classList.remove('visible');
      this.renderRibbonAndGuides();
    }
  }

  private syncViewButton(): void {
    this.viewBtnEl.classList.toggle('active', !this.partyWideView);
    this.viewBtnEl.innerHTML = this.partyWideView
      ? `${UI_ICONS.eyeOn}<span>特写</span>`
      : `${UI_ICONS.eyeOn}<span>全景</span>`;
  }

  private syncModeAndSongButtons(): void {
    this.modeMagicBtnEl.classList.toggle('active', this.mode === 'magic');
    this.modeGuidedBtnEl.classList.toggle('active', this.mode === 'guided');
    this.modeFreeBtnEl.classList.toggle('active', this.mode === 'free');
    this.rootEl.classList.toggle('magic-mode', this.mode === 'magic');

    const currentSong = PIANO_SONGS[this.songIndex];
    this.songBtnEls.forEach((btn, id) => {
      btn.classList.toggle('active', id === currentSong.id);
    });

    this.demoBtnEl.classList.toggle('active', this.demoPlaying);
    this.demoBtnEl.innerHTML = this.demoPlaying
      ? `${UI_ICONS.stop}<span>停止</span>`
      : `${UI_ICONS.play}<span>示范</span>`;
    if (this.openState) {
      uiMotion.syncScope(this.rootEl, false);
    }
  }

  private resetProgress(): void {
    this.stepIndex = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hitCount = 0;
    this.missCount = 0;
    this.songFinished = false;
    this.resultBannerEl.classList.remove('visible');
    this.resultBannerEl.innerHTML = '';
    this.renderRibbonAndGuides();
  }

  private startDemo(): void {
    const song = PIANO_SONGS[this.songIndex];
    this.demoPlaying = true;
    this.syncModeAndSongButtons();

    let accMs = 80;
    const seq = song.notes.map((n) => {
      const item = {
        midi: n.midi,
        delayMs: accMs,
        durationSec: Math.max(0.7, ((n.beats * song.tempoMs) / 1000) * 1.28),
        vel: n.accent ? 0.94 : 0.85,
      };
      accMs += Math.round(n.beats * song.tempoMs);
      return item;
    });

    this.audio.playPianoDemoSequence(
      seq,
      (idx, midi) => {
        const note = song.notes[idx];
        if (note && (note.chord || note.bass !== undefined)) {
          this.audio.playVintagePianoAccompaniment(note.chord ?? [], note.bass, 0.44);
        }
        this.flashKeyVisual(midi, 300);
        this.pulseEqualizer(Boolean(note?.accent));
        this.notifySceneNote(midi, Boolean(note?.accent), true);
        if (this.mode !== 'free') {
          this.stepIndex = Math.min(idx + 1, song.notes.length);
          this.renderRibbonAndGuides();
        }
      },
      () => {
        this.demoPlaying = false;
        this.syncModeAndSongButtons();
        if (this.mode !== 'free') {
          this.stepIndex = 0;
          this.renderRibbonAndGuides();
        }
      }
    );
  }

  private stopDemo(): void {
    if (!this.demoPlaying) return;
    this.demoPlaying = false;
    this.audio.stopPianoDemo();
    this.syncModeAndSongButtons();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.openState) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // In Magic One-Key Mode, ANY letter, number, space, Enter, or punctuation key plays the next note flawlessly!
    if (this.mode === 'magic') {
      const isPlayableKey =
        e.code === 'Space' ||
        e.code === 'Enter' ||
        KEY_BY_CODE.has(e.code) ||
        /^[a-zA-Z0-9,.;:'"\[\]\-\/]$/.test(e.key);
      if (isPlayableKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        this.triggerMagicNextNote();
        return;
      }
    }

    const def = KEY_BY_CODE.get(e.code);
    if (def) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      this.handleKeyAction(def.midi, true);
      return;
    }

    // Intercept common global shortcuts while piano studio is focused
    if (/^[a-zA-Z0-9 ]$/.test(e.key)) {
      e.stopImmediatePropagation();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (!this.openState) return;
    const def = KEY_BY_CODE.get(e.code);
    if (!def) return;
    const btn = this.keyBtnEls.get(def.midi);
    if (btn) {
      btn.classList.remove('held');
    }
  }

  private handleKeyAction(midi: number, fromUser: boolean): void {
    if (this.mode === 'magic') {
      this.triggerMagicNextNote();
      return;
    }
    this.pressDirectKey(midi, fromUser);
  }

  private triggerMagicNextNote(): void {
    const now = performance.now();
    // Prevent accidental double-bounce within 55ms so fast mashing stays musical
    if (now - this.lastMagicTriggerMs < 55) return;
    this.lastMagicTriggerMs = now;

    if (this.demoPlaying) {
      this.stopDemo();
    }

    if (this.songFinished) {
      this.resetProgress();
    }

    const song = PIANO_SONGS[this.songIndex];
    const note = song.notes[this.stepIndex];
    if (!note) return;

    const isAccent = Boolean(note.accent);
    const durSec = Math.max(1.05, Math.min(2.2, (note.beats * song.tempoMs) / 1000 * 1.45));
    const vel = isAccent ? 0.96 : 0.86;

    // 1. Melody voice + warm 1956 jazz left-hand accompaniment + festive celesta accent
    this.audio.playVintagePianoNote(note.midi, vel, durSec);
    if (note.chord || note.bass !== undefined) {
      this.audio.playVintagePianoAccompaniment(note.chord ?? [], note.bass, isAccent ? 0.52 : 0.38);
    }
    if (isAccent && this.stepIndex > 0) {
      this.audio.playPianoPartyChime(this.stepIndex);
    }

    // 2. Highlight actual sounded key + dance equalizer + drive whole living room party!
    this.flashKeyVisual(note.midi, 260);
    this.pulseEqualizer(isAccent);

    this.hitCount += 1;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.stepIndex += 1;

    this.notifySceneNote(note.midi, isAccent, true);

    if (this.stepIndex >= song.notes.length) {
      this.completeCurrentSong();
    } else {
      this.renderRibbonAndGuides();
    }
  }

  private pressDirectKey(midi: number, fromUser: boolean): void {
    const def = KEY_BY_MIDI.get(midi);
    if (!def) return;

    if (fromUser && this.demoPlaying) {
      this.stopDemo();
    }

    this.audio.playVintagePianoNote(midi, 0.9, 1.45);
    this.flashKeyVisual(midi, 230);
    this.pulseEqualizer(false);

    if (this.mode === 'free') {
      // Gentle auto-harmony root on every 4th free note so free improv also feels lush
      if (this.freeHistory.length % 4 === 0) {
        this.audio.playVintagePianoAccompaniment([midi - 12], midi - 24 >= 36 ? midi - 24 : undefined, 0.24);
      }
      this.freeHistory.push(`${def.note}(${def.solfege})`);
      if (this.freeHistory.length > 10) {
        this.freeHistory.shift();
      }
      this.notifySceneNote(midi, this.freeHistory.length % 4 === 1, false);
      this.renderRibbonAndGuides();
      return;
    }

    if (this.songFinished) {
      this.notifySceneNote(midi, false, false);
      return;
    }

    const song = PIANO_SONGS[this.songIndex];
    const target = song.notes[this.stepIndex];
    if (!target) return;

    if (midi === target.midi) {
      const isAccent = Boolean(target.accent);
      if (target.chord || target.bass !== undefined) {
        this.audio.playVintagePianoAccompaniment(target.chord ?? [], target.bass, 0.36);
      }
      this.hitCount += 1;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.stepIndex += 1;

      this.notifySceneNote(midi, isAccent, false);

      if (this.stepIndex >= song.notes.length) {
        this.completeCurrentSong();
      } else {
        this.renderRibbonAndGuides();
      }
    } else {
      this.missCount += 1;
      this.combo = 0;
      this.flashWrongKey(midi);
      this.notifySceneNote(midi, false, false);
      this.renderRibbonAndGuides();
    }
  }

  private completeCurrentSong(): void {
    const song = PIANO_SONGS[this.songIndex];
    this.songFinished = true;
    const totalAttempts = Math.max(1, this.hitCount + this.missCount);
    const accuracy = Math.round((this.hitCount / totalAttempts) * 100);
    const cfg = getSurpriseConfig();
    const petName = cfg.recipientPetName || cfg.recipientName || '你';

    const praise =
      this.mode === 'magic'
        ? `全场灯火与小火车都在为${petName}鼓掌`
        : accuracy >= 95
          ? '1956 平安夜沙龙金星演奏家'
          : accuracy >= 80
            ? '温暖动人的冬夜琴声'
            : '完成曲目 · 炉火旁掌声响起';

    // Warm Cmaj9 resolving concert finale arpeggio
    window.setTimeout(() => {
      if (!this.openState) return;
      this.audio.playVintagePianoAccompaniment([52, 55, 59], 48, 0.52);
      [60, 64, 67, 71, 74, 79].forEach((m, idx) => {
        window.setTimeout(() => {
          if (!this.openState) return;
          this.audio.playVintagePianoNote(m, 0.62 + idx * 0.04, 2.2);
          this.flashKeyVisual(m, 420);
        }, idx * 75);
      });
    }, 170);

    this.renderRibbonAndGuides();
    const escHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    this.resultBannerEl.innerHTML = `
      <div class="piano-result-left">
        <span class="piano-result-badge">ENCORE</span>
        <span class="piano-result-copy">《${escHtml(song.title)}》 · ${escHtml(praise)}</span>
      </div>
      <div class="piano-result-actions">
        <button class="piano-mini-btn" data-piano-result-act="replay" type="button">${UI_ICONS.reset}<span>重奏</span></button>
        <button class="piano-mini-btn primary" data-piano-result-act="next" type="button"><span>下一首</span>${UI_ICONS.chevronRight}</button>
      </div>
    `;
    this.resultBannerEl.classList.add('visible');
    requestAnimationFrame(() => {
      const badge = this.resultBannerEl.querySelector<HTMLElement>('.piano-result-badge');
      if (badge) uiMotion.spawnSparkAtElement(badge, 'gold', 12);
    });
    this.callbacks.onSongCompleted?.(song.title, accuracy, this.mode);
  }

  private pulseEqualizer(strong: boolean): void {
    const bars = Array.from(this.eqBarsEl.querySelectorAll<HTMLElement>('i'));
    bars.forEach((bar, i) => {
      const h = strong
        ? 55 + Math.round(Math.random() * 45)
        : 32 + Math.round(Math.random() * 48 + (i === 2 ? 12 : 0));
      bar.style.height = `${Math.min(100, h)}%`;
    });
    this.eqBarsEl.classList.add('active');
    if (this.eqTimer !== null) window.clearTimeout(this.eqTimer);
    this.eqTimer = window.setTimeout(() => {
      this.eqBarsEl.classList.remove('active');
      bars.forEach((bar) => {
        bar.style.height = '';
      });
      this.eqTimer = null;
    }, 340);
  }

  private flashKeyVisual(midi: number, durationMs: number): void {
    const btn = this.keyBtnEls.get(midi);
    if (!btn) return;
    btn.classList.add('pressed');
    const prev = this.activeFlashTimers.get(midi);
    if (prev !== undefined) window.clearTimeout(prev);
    const id = window.setTimeout(() => {
      btn.classList.remove('pressed');
      this.activeFlashTimers.delete(midi);
    }, durationMs);
    this.activeFlashTimers.set(midi, id);
  }

  private flashWrongKey(midi: number): void {
    const btn = this.keyBtnEls.get(midi);
    if (!btn) return;
    btn.classList.add('wrong');
    const prev = this.wrongFlashTimers.get(midi);
    if (prev !== undefined) window.clearTimeout(prev);
    const id = window.setTimeout(() => {
      btn.classList.remove('wrong');
      this.wrongFlashTimers.delete(midi);
    }, 260);
    this.wrongFlashTimers.set(midi, id);
  }

  private notifySceneNote(midi: number, isAccent: boolean, isMagic: boolean): void {
    const def = KEY_BY_MIDI.get(midi);
    const normX = def ? def.slot / (WHITE_KEY_COUNT - 1) : 0.5;
    this.callbacks.onNotePlayed?.(midi, normX, {
      midi,
      normalizedX: normX,
      isAccent,
      isMagic,
      combo: this.combo,
    });
  }

  private renderRibbonAndGuides(): void {
    this.keyBtnEls.forEach((btn) => {
      btn.classList.remove('guide-now', 'guide-next');
    });

    if (this.mode === 'free') {
      this.progressFillEl.style.width = '100%';
      this.statsEl.innerHTML = `<span class="piano-stat-muted">自由即兴</span>`;
      if (this.freeHistory.length === 0) {
        this.ribbonEl.innerHTML = `<span class="piano-free-empty">点按琴键或键盘 A–] / W–[ 演奏</span>`;
      } else {
        const recent = this.freeHistory.slice(-5);
        this.ribbonEl.innerHTML = recent
          .map(
            (label, idx) =>
              `<span class="piano-note-item ${idx === recent.length - 1 ? 'current' : 'done'}">${label.split('(')[0]}</span>`
          )
          .join('<span class="piano-note-sep">·</span>');
      }
      return;
    }

    const song = PIANO_SONGS[this.songIndex];
    const total = song.notes.length;
    const pct = Math.min(100, Math.round((this.stepIndex / Math.max(1, total)) * 100));
    this.progressFillEl.style.width = `${pct}%`;

    const progressHtml = `<span class="piano-stat-num">${Math.min(this.stepIndex, total)}<em>/</em>${total}</span>`;
    const comboHtml = this.combo >= 4 ? `<span class="piano-stat-combo">×${this.combo}</span>` : '';
    this.statsEl.innerHTML = `${comboHtml}${progressHtml}`;

    if (this.songFinished) {
      this.ribbonEl.innerHTML = `<span class="piano-note-hint">曲终余韵</span>`;
    } else if (this.mode === 'magic' && this.stepIndex === 0) {
      this.ribbonEl.innerHTML = `<span class="piano-note-hint">按任意键或点任意琴键开始</span>`;
    } else {
      const windowEnd = Math.min(total, this.stepIndex + 4);
      const items: string[] = [];
      for (let i = this.stepIndex; i < windowEnd; i++) {
        const n = song.notes[i];
        const def = KEY_BY_MIDI.get(n.midi);
        const isCurrent = i === this.stepIndex;
        const noteText = def ? def.note : String(n.midi);
        if (isCurrent) {
          const tag =
            this.mode === 'magic'
              ? n.accent
                ? '<em>和弦</em>'
                : ''
              : def
                ? `<em>${def.keyLabel}</em>`
                : '';
          items.push(`<span class="piano-note-item current">${noteText}${tag}</span>`);
        } else {
          items.push(`<span class="piano-note-item upcoming">${noteText}</span>`);
        }
      }
      this.ribbonEl.innerHTML = items.join('<span class="piano-note-sep">·</span>');
    }

    if (!this.songFinished && this.stepIndex < total) {
      const curMidi = song.notes[this.stepIndex].midi;
      this.keyBtnEls.get(curMidi)?.classList.add('guide-now');
      if (this.stepIndex + 1 < total) {
        const nextMidi = song.notes[this.stepIndex + 1].midi;
        if (nextMidi !== curMidi) {
          this.keyBtnEls.get(nextMidi)?.classList.add('guide-next');
        }
      }
    }
  }

  dispose(): void {
    this.stopDemo();
    this.hideRewardChip();
    this.audio.setPianoDucking(false);
    window.removeEventListener('keydown', this.boundKeyDown, true);
    window.removeEventListener('keyup', this.boundKeyUp, true);
    window.removeEventListener('pointerup', this.boundPointerUp);
    this.activeFlashTimers.forEach((id) => window.clearTimeout(id));
    this.wrongFlashTimers.forEach((id) => window.clearTimeout(id));
    this.activeFlashTimers.clear();
    this.wrongFlashTimers.clear();
    if (this.eqTimer !== null) {
      window.clearTimeout(this.eqTimer);
      this.eqTimer = null;
    }
    this.rootEl.remove();
  }
}
