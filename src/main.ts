import './ui/styles.css';
import './ui/liquidGlass.css';
import { uiMotion } from './ui/UiMotionEngine';
import type { PerfStats, QualityLevel, SpaceId } from './types';
import { QUALITY_PRESETS, detectRecommendedQuality, isMobileDevice } from './core/QualityPresets';
import { SceneEngine } from './core/SceneEngine';
import { AssetLoader, type AssetLoadBatch, type AssetStatusReport } from './core/AssetLoader';
import { PostProcessingPipeline } from './core/PostProcessing';
import { SpaceManager, type SpaceTransitionOptions } from './core/SpaceManager';
import { ProceduralTextureLibrary } from './materials/ProceduralTextures';
import { PhotoStore } from './storage/PhotoStore';
import { ChristmasAudioEngine } from './audio/ChristmasAudio';
import { HandGestureController } from './gesture/HandGestureController';
import { ExteriorSpace } from './scene/exterior/ExteriorSpace';
import { InteriorSpace } from './scene/interior/InteriorSpace';
import { CameraPhotoSpace } from './spaces/CameraPhotoSpace';
import { SnowGlobeTreeSpace } from './spaces/SnowGlobeTreeSpace';
import { SceneInteractor } from './interaction/SceneInteractor';
import { HudController } from './ui/HudController';
import { PianoMiniGame } from './ui/PianoMiniGame';
import { CandleWishOverlay } from './ui/CandleWishOverlay';
import { PostcardStudio } from './ui/PostcardStudio';
import { PolaroidCameraStudio } from './ui/PolaroidCameraStudio';
import { ChristmasEveRitual } from './ui/ChristmasEveRitual';
import { AtmosphereStudio } from './ui/AtmosphereStudio';
import { TrainControlStudio } from './ui/TrainControlStudio';
import {
  SurpriseStateStore,
  type BlindBoxTier,
  type SurpriseStateSnapshot,
} from './core/SurpriseStateStore';
import { VoucherWalletModal } from './ui/VoucherWalletModal';
import { BoyfriendSecretStudio } from './ui/BoyfriendSecretStudio';
import { FinaleDirector } from './ui/FinaleDirector';
import {
  DEFAULT_INTERIOR_ATMOSPHERE,
  type InteriorAtmosphereConfig,
} from './scene/interior/InteriorAtmosphere';
import type { TrainControlState } from './scene/interior/buildInteriorToys';

const DEFAULT_TRAIN_STATE: TrainControlState = {
  throttle: 0,
  speed: 0,
  headlightOn: true,
  smokeStyle: 'classic',
  cameraView: 'chase',
  laps: 0,
};

declare global {
  interface Window {
    __XMAS_APP__?: {
      getStats: () => PerfStats;
      switchSpace: (id: SpaceId) => Promise<void>;
      triggerSanta: () => void;
      setMood: (m: 'blueHour' | 'midnight' | 'goldenDusk') => void;
      setExtPreset: (id: string) => void;
      setIntPreset: (id: string) => void;
      setGlobeMode: (m: 'tree' | 'galaxy' | 'text' | 'snowflake' | 'sphere') => void;
      setGlobeText: (text: string) => void;
      openPostcard: () => void;
      openPostcardStudio: () => void;
      openPolaroidStudio: () => void;
      resetRitual: () => void;
      openAtmosphereStudio: () => void;
      setAtmosphere: (partial: Partial<InteriorAtmosphereConfig>) => InteriorAtmosphereConfig;
      openTrainStudio: () => void;
      getTrainState: () => TrainControlState;
      openPhotoManager: () => void;
      openPianoStudio: () => void;
      openCandleWish: () => void;
      getPhotoCount: () => number;
      getAssetReport: () => AssetStatusReport;
      setQuality: (level: QualityLevel) => void;
      isAOActive: () => boolean;
      setWalkMode: (enabled: boolean) => boolean;
      toggleCandleMode: (force?: boolean) => boolean;
      toggleTrainRide: (force?: boolean) => boolean;
      triggerMiracle: () => void;
      setCustomInteriorCamera: (pos: [number, number, number], target: [number, number, number], fov?: number) => void;
      triggerInteriorEgg: (
        kind:
          | 'train'
          | 'cat'
          | 'nutcracker'
          | 'storybook'
          | 'cookie'
          | 'clock'
          | 'window'
          | 'candle'
          | 'candle_blow'
          | 'radio'
          | 'musicbox'
      ) => void;
      resetCookies: () => void;
      openVoucherWallet: (tab?: 'unbox' | 'wallet') => void;
      openSecretStudio: () => void;
      grantBlindBox: (source?: string, tier?: BlindBoxTier) => void;
      awardStarWish: (delta: number, source?: string) => void;
      getSurpriseState: () => SurpriseStateSnapshot;
      startSleighAirdrop: () => boolean;
      startFinale: () => void;
      stopFinale: () => void;
    };
  }
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
  const curtainEl = document.getElementById('transition-curtain') as HTMLElement;
  const hudRoot = document.getElementById('hud-root') as HTMLElement;
  const loadingScreen = document.getElementById('loading-screen') as HTMLElement;
  const loadingBar = document.getElementById('loading-bar-fill') as HTMLElement;
  const loadingStatus = document.getElementById('loading-status') as HTMLElement;

  const setProgress = (pct: number, text: string) => {
    loadingBar.style.width = `${pct}%`;
    loadingStatus.textContent = text;
  };

  setProgress(18, '初始化本地相册与电影渲染管线…');
  let qualityLevel: QualityLevel = detectRecommendedQuality();
  const qualityOrder: QualityLevel[] = ['cinematic', 'balanced', 'eco'];

  const photoStore = new PhotoStore();
  await photoStore.init();

  const engine = new SceneEngine(canvas, QUALITY_PRESETS[qualityLevel]);
  // Refine default quality using actual WebGL renderer GPU info (keeps ultrabook iGPUs smooth by default)
  const detectedGpuQuality = detectRecommendedQuality(engine.renderer.getContext());
  if (detectedGpuQuality !== qualityLevel) {
    qualityLevel = detectedGpuQuality;
    engine.applyQuality(QUALITY_PRESETS[qualityLevel]);
  }
  const assetLoader = new AssetLoader(engine.renderer);
  const textures = new ProceduralTextureLibrary();
  const audio = new ChristmasAudioEngine();
  let userManuallyMuted = false;
  uiMotion.init({
    onTap: () => audio.playUiTap(),
    onToggle: (on) => audio.playUiToggle(on),
    onSliderTick: (norm) => audio.playUiSliderTick(norm),
    onSparkle: () => audio.playUiSparkle(),
  });
  const gestures = new HandGestureController();
  const surpriseStore = new SurpriseStateStore();

  setProgress(30, '加载真实 CC0 PBR 贴图与冬夜/室内 1K HDRI 环境光…');
  // Preload real CC0 textures & 1K HDRIs in parallel (silently falls back if any file is absent!)
  const [, hdriStatus] = await Promise.all([
    assetLoader.preloadCorePBR(),
    engine.loadRealHDRIs(assetLoader),
  ]);

  setProgress(48, '雕琢 1950s 红砖圣诞老宅与冬夜街景…');

  let spaceManager!: SpaceManager;
  let hud!: HudController;
  let pianoStudio!: PianoMiniGame;
  let candleWishStudio!: CandleWishOverlay;
  let postcardStudio!: PostcardStudio;
  let polaroidStudio!: PolaroidCameraStudio;
  let eveRitual!: ChristmasEveRitual;
  let atmosphereStudio!: AtmosphereStudio;
  let trainStudio!: TrainControlStudio;
  let voucherWallet!: VoucherWalletModal;
  let secretStudio!: BoyfriendSecretStudio;
  let finaleDirector!: FinaleDirector;
  let latestElapsed = 0;

  let interiorInstance: InteriorSpace | null = null;
  let snowGlobeInstance: SnowGlobeTreeSpace | null = null;
  let interiorLoadBatch: AssetLoadBatch | null = null;
  let deferredWarmupTimer: number | null = null;
  let deferredSnowGlobeTimer: number | null = null;

  const qs = new URLSearchParams(window.location.search);
  const initialSpaceParam = qs.get('space');
  const initialPresetParam = qs.get('preset');
  const initialAuroraParam = qs.get('aurora');
  const startInInterior = initialSpaceParam === 'interior';

  let ensureSpaceReady!: (target: SpaceId) => void;

  const tryAutoEnableSound = (): boolean => {
    if (audio.isEnabled()) return true;
    if (userManuallyMuted) return false;
    audio.enable();
    const enabled = audio.isEnabled();
    if (enabled) {
      hud?.setSoundState(true);
    }
    return enabled;
  };

  const handleFirstGestureSoundUnlock = (e: PointerEvent) => {
    if (!hud || !loadingScreen.classList.contains('hidden')) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('#btn-sound')) return;
    if (!userManuallyMuted && !audio.isEnabled()) {
      if (tryAutoEnableSound()) {
        window.removeEventListener('pointerdown', handleFirstGestureSoundUnlock, true);
      }
    } else {
      window.removeEventListener('pointerdown', handleFirstGestureSoundUnlock, true);
    }
  };
  window.addEventListener('pointerdown', handleFirstGestureSoundUnlock, true);

  const switchSpaceSafe = (
    target: SpaceId,
    options?: SpaceTransitionOptions
  ): Promise<void> => {
    ensureSpaceReady(target);
    return spaceManager.switchTo(target, options);
  };

  const navigateSpace = async (target: SpaceId): Promise<void> => {
    const current = spaceManager.getActiveId();
    if (current === target || spaceManager.isTransitioning() || exterior.isDoorEntryActive()) return;

    // Ensure lazily initialized spaces are ready immediately on user request (0ms interaction delay)
    ensureSpaceReady(target);

    if (target !== 'interior') {
      pianoStudio?.close();
      candleWishStudio?.close();
      atmosphereStudio?.close();
      trainStudio?.close();
      polaroidStudio?.close();
    }

    // Automatically release webcam stream when returning from Layer 3 particle spaces
    if ((current === 'cameraSpace' || current === 'snowGlobeSpace') && (target === 'exterior' || target === 'interior')) {
      gestures.stop();
    }

    if (current === 'exterior' && target === 'interior') {
      tryAutoEnableSound();
      hud?.updateHoverTooltip({ meta: null, clientX: 0, clientY: 0 });
      const interior = ensureInterior();
      // Kick off non-blocking GPU shader precompile immediately while exterior door swing plays
      void interior.precompileSceneAsync();

      let doorwayStarted = false;
      const startDoorwayTransition = () => {
        if (doorwayStarted) return;
        doorwayStarted = true;
        void switchSpaceSafe('interior', {
          style: 'door-entry',
          fadeMs: 460,
          minHoldMs: 760,
          revealMs: 880,
          onCovered: () => {
            audio.playDoorThresholdWarmth();
          },
          beforeReveal: async () => {
            const tasks: Array<Promise<unknown>> = [];
            if (interiorLoadBatch) {
              const prog = interiorLoadBatch.getProgress();
              if (prog.total === 0 || prog.done < prog.total) {
                tasks.push(interiorLoadBatch.waitAll({ timeoutMs: 2200 }));
              }
            }
            tasks.push(
              Promise.race([
                interior.precompileSceneAsync(),
                new Promise<void>((resolve) => window.setTimeout(resolve, 1000)),
              ])
            );
            if (tasks.length > 0) {
              await Promise.allSettled(tasks);
            }
          },
          onRevealStart: () => {
            interior.playDoorStepInReveal();
          },
        });
      };

      exterior.playDoorEntryTransition(startDoorwayTransition, {
        midwayRatio: 0.68,
        onMidway: startDoorwayTransition,
      });
      return;
    }

    if (target === 'snowGlobeSpace') {
      const globe = ensureSnowGlobe();
      globe.armDeferredEntrance();
      await switchSpaceSafe('snowGlobeSpace', {
        warmFlash: false,
        fadeMs: 340,
        onRevealStart: () => {
          globe.releaseDeferredEntrance(0.22);
        },
      });
      return;
    }

    await switchSpaceSafe(target, {
      warmFlash: target === 'interior',
      fadeMs: 340,
    });
  };

  const exteriorLoadBatch = assetLoader.beginLoadBatch();
  const exterior = new ExteriorSpace(
    canvas,
    engine.exteriorEnvMap,
    textures,
    audio,
    QUALITY_PRESETS[qualityLevel],
    {
      onRequestEnterInterior: () => void navigateSpace('interior'),
      onOpenPostcard: () => hud.openPostcardModal(),
      onToast: (msg) => hud.showToast(msg),
      onWalkModeChange: (walking) => hud?.setWalkModeState(walking),
      onAirdropStateChange: (active) => hud?.setAirdropActiveState(active),
      onAirdropCatchFeedback: (kind) => {
        if (kind !== 'snowball') {
          window.setTimeout(() => hud?.pulseWishWalletBadge(), 540);
        }
      },
      onSnowfightStateChange: (active) => hud?.setSnowfightActiveState(active),
      onSnowfightTargetHit: (target, isFirstTime, discoveredCount, grandSlamJustReached) => {
        const targetNames: Record<string, string> = {
          car: '1956 复古轿车',
          lamp: '复古铸铁路灯',
          chimney: '毛石大烟囱',
          tree: '庭院大圣诞树',
          snowman: '庭院礼帽雪人',
        };
        if (isFirstTime) {
          const res = surpriseStore.awardStarWish(3, `打雪仗命中${targetNames[target] ?? target}`, {
            milestoneKey: `snowfight_target_${target}`,
            maxClaims: 1,
          });
          if (res.added > 0) {
            hud?.pulseWishWalletBadge();
          }
          if (res.bonusBox) {
            hud?.showToast(`命中「${targetNames[target]}」达成星愿里程碑！收获 1 支「${res.bonusBox.source}」！`);
          }
        }
        if (grandSlamJustReached) {
          const prevClaim = surpriseStore.getSnapshot().milestones['snowfight_grand_slam'] ?? 0;
          if (prevClaim < 1) {
            surpriseStore.awardStarWish(10, '雪夜打雪仗 · 5 大目标大满贯', {
              milestoneKey: 'snowfight_grand_slam',
              maxClaims: 1,
            });
            surpriseStore.grantBlindBox(
              '雪夜打雪仗 · 街区大赢家拉炮',
              `你一口气命中了全部 ${discoveredCount} 大 1956 街区互动目标，荣获圣诞夜雪仗冠军专属鎏金圣诞拉炮！`,
              'golden'
            );
            hud?.pulseWishWalletBadge();
            hud?.showToast('雪夜打雪仗 5/5 大满贯达成！已获赠「街区大赢家鎏金拉炮」，快点左上角拉响吧！');
          }
        }
      },
      onSnowfightSnowmanRevenge: () => {
        const res = surpriseStore.awardStarWish(6, '解锁隐藏喜剧彩蛋：雪人暴走糊屏反击', {
          milestoneKey: 'snowfight_snowman_revenge',
          maxClaims: 1,
        });
        if (res.added > 0) {
          hud?.pulseWishWalletBadge();
          hud?.showToast(
            res.bonusBox
              ? `哈哈被雪人贴脸反击啦！星愿 +${res.added}% 并触发「${res.bonusBox.source}」！快晃动鼠标擦融冰霜～`
              : `哈哈触发「雪人暴走贴脸反击」彩蛋！星愿 +${res.added}%，快晃动鼠标擦融屏幕冰霜吧～`
          );
        }
      },
      onAirdropFinished: (summary) => {
        if (summary.aborted) return;
        const snapBefore = surpriseStore.getSnapshot();
        const prevRounds = snapBefore.milestones['sleigh_airdrop_round'] ?? 0;

        let starWishAdded = 0;
        let milestoneBoxLabel: string | null = null;
        if (summary.giftsCaught > 0) {
          const delta = Math.min(
            22,
            6 + summary.giftsCaught + summary.goldenCaught * 3 + (summary.rank === 'S' ? 4 : 0)
          );
          const wishRes = surpriseStore.awardStarWish(delta, '星夜雪橇空投大作战', {
            milestoneKey: 'sleigh_airdrop_round',
            maxClaims: 3,
          });
          starWishAdded = wishRes.added;
          milestoneBoxLabel = wishRes.bonusBox ? wishRes.bonusBox.source : null;
        }

        let droppedBoxLabel: string | null = null;
        let droppedBoxTier: BlindBoxTier | null = null;
        if ((summary.giftsCaught >= 3 || summary.goldenCaught >= 1) && prevRounds < 3) {
          const isGoldenTier =
            summary.goldenCaught >= 2 || (summary.goldenCaught >= 1 && summary.maxCombo >= 4);
          droppedBoxTier = isGoldenTier ? 'golden' : 'standard';
          droppedBoxLabel = isGoldenTier ? '星夜雪橇 · 鎏金星愿拉炮' : '星夜雪橇 · 冬夜空投拉炮';
          surpriseStore.grantBlindBox(
            droppedBoxLabel,
            `你在星夜雪橇空投中一口气接住 ${summary.giftsCaught} 只空投礼盒（最高 Combo ×${summary.maxCombo}），这是圣诞老人额外封存的专属圣诞拉炮！`,
            droppedBoxTier
          );
        }

        const snapAfter = surpriseStore.getSnapshot();
        exterior.showAirdropReport(summary, {
          starWishAdded,
          starWishTotal: snapAfter.starWish,
          droppedBoxLabel,
          droppedBoxTier,
          milestoneBoxLabel,
          pendingBoxCount: snapAfter.pendingBoxes.length,
          capNote:
            prevRounds >= 3
              ? '前三轮雪橇空投专属圣诞拉炮都已拿满啦！推门进客厅解锁更多惊喜吧~'
              : summary.giftsCaught === 0
              ? '这一轮在专心欣赏圣诞老人雪橇呢~ 挥动鼠标扫过发光降落伞就能接住礼盒！'
              : undefined,
        });
      },
      onOpenVoucherWallet: () => {
        atmosphereStudio?.close();
        trainStudio?.close();
        secretStudio?.close();
        voucherWallet?.open('unbox');
      },
    },
    assetLoader
  );
  assetLoader.endLoadBatch(exteriorLoadBatch);
  exterior.setEnvironment(engine.exteriorEnvMap, hdriStatus.exteriorLoaded);

  const ensureInterior = (): InteriorSpace => {
    if (interiorInstance) return interiorInstance;
    const batch = assetLoader.beginLoadBatch();
    const created = new InteriorSpace(
      canvas,
      engine.interiorEnvMap,
      textures,
      photoStore,
      audio,
      {
        onReturnExterior: () => void navigateSpace('exterior'),
        onEnterCameraSpace: () => void navigateSpace('cameraSpace'),
        onEnterSnowGlobeSpace: () => void navigateSpace('snowGlobeSpace'),
        onOpenPhotoManager: () => hud.openPhotoModal(),
        onShowPhotoPreview: (photo, source) => hud.openPhotoSurpriseModal(photo, source),
        onShowSantaNote: () => hud.openSantaNoteModal(),
        onOpenPianoStudio: () => {
          candleWishStudio?.close();
          polaroidStudio?.close();
          atmosphereStudio?.close();
          trainStudio?.close();
          pianoStudio?.open();
        },
        onOpenCandleWish: () => {
          pianoStudio?.close();
          polaroidStudio?.close();
          atmosphereStudio?.close();
          trainStudio?.close();
          candleWishStudio?.open();
        },
        onCandleModeChange: (candle) => {
          hud?.setCandleModeState(candle);
          atmosphereStudio?.syncUI();
        },
        onTrainRideChange: (riding) => {
          hud?.setTrainRideState(riding);
          trainStudio?.syncUI();
        },
        onTrainStateChange: () => {
          trainStudio?.syncUI();
        },
        onCatPlayChange: (active) => {
          hud?.setCatPlayActiveState(active);
          if (active) {
            polaroidStudio?.close();
            candleWishStudio?.close();
            atmosphereStudio?.close();
            trainStudio?.close();
            pianoStudio?.close();
          }
        },
        onTreeDiyChange: (active) => {
          hud?.setTreeDiyActiveState(active);
          if (active) {
            polaroidStudio?.close();
            candleWishStudio?.close();
            atmosphereStudio?.close();
            trainStudio?.close();
            pianoStudio?.close();
          }
        },
        onStorybookInspectChange: (active) => {
          hud?.setStorybookInspectActiveState(active);
          if (active) {
            polaroidStudio?.close();
            candleWishStudio?.close();
            atmosphereStudio?.close();
            trainStudio?.close();
            pianoStudio?.close();
            eveRitual?.setExpanded(false);
          }
        },
        onTreeDiyPlaced: (kind, totalCount) => {
          const resFirst = surpriseStore.awardStarWish(4, '亲手装点圣诞树', {
            milestoneKey: 'tree_diy_first_ornament',
            maxClaims: 1,
          });
          let added = resFirst.added;
          let bonusBox = resFirst.bonusBox;
          if (kind === 'photoGlobe') {
            const r = surpriseStore.awardStarWish(4, '挂上专属合照水晶球', {
              milestoneKey: 'tree_diy_photo_globe',
              maxClaims: 1,
            });
            added += r.added;
            bonusBox = bonusBox ?? r.bonusBox;
          } else if (kind === 'wishPlaque') {
            const r = surpriseStore.awardStarWish(4, '挂上烫金心愿木牌', {
              milestoneKey: 'tree_diy_wish_plaque',
              maxClaims: 1,
            });
            added += r.added;
            bonusBox = bonusBox ?? r.bonusBox;
          }
          if (added > 0) {
            hud?.pulseWishWalletBadge();
          }
          if (bonusBox) {
            audio.playGiftPop();
            hud?.showToast(
              `✦ 已挂上第 ${totalCount} 件饰品！星愿达标收获 1 支「${bonusBox.source}」，快点左上角拉响！`
            );
          }
        },
        onTreeDiyLitUp: (_totalCount, isFirstLightUp) => {
          if (!isFirstLightUp) return;
          const prev = surpriseStore.getSnapshot().milestones['tree_diy_lit_up'] ?? 0;
          if (prev < 1) {
            surpriseStore.awardStarWish(10, '点亮 1956 专属圣诞树', {
              milestoneKey: 'tree_diy_lit_up',
              maxClaims: 1,
            });
            surpriseStore.grantBlindBox(
              '手作圣诞树 · 鎏金圣诞拉炮',
              '亲手装点枝头并点亮 1956 专属圣诞树星尘浪潮',
              'golden'
            );
            audio.playGiftPop();
            hud?.pulseWishWalletBadge();
            hud?.showToast(
              '✦ 专属圣诞树已点亮！收获 1 支「手作圣诞树 · 鎏金圣诞拉炮」，点顶部或左上角拉响！'
            );
          }
        },
        onCatChainReaction: (chain, unlockedCount, newlyCompletedAll) => {
          const chainTitles: Record<string, string> = {
            cookie: '姜饼偷吃 × 胡桃夹子抓贼',
            train: '蒸汽小火车 × 橘座炸毛海胆',
            hearth: '壁炉暖火 × 融化呼噜猫饼',
          };
          const title = chainTitles[chain] ?? chain;
          const res = surpriseStore.awardStarWish(5, `逗猫彩蛋：${title}`, {
            milestoneKey: `cat_chain_${chain}`,
            maxClaims: 1,
          });
          if (res.added > 0) {
            hud?.pulseWishWalletBadge();
          }
          if (newlyCompletedAll) {
            const prevGrand = surpriseStore.getSnapshot().milestones['cat_chain_grand_slam'] ?? 0;
            if (prevGrand < 1) {
              surpriseStore.awardStarWish(10, '橘座客厅三连爆笑大满贯', {
                milestoneKey: 'cat_chain_grand_slam',
                maxClaims: 1,
              });
              surpriseStore.grantBlindBox(
                '客厅小橘猫 · 逗猫大冒险拉炮',
                '三连爆笑彩蛋大满贯（姜饼抓贼 × 火车炸毛 × 炉火猫饼）',
                'golden'
              );
              audio.playGiftPop();
              hud?.pulseWishWalletBadge();
              hud?.showToast(
                '🎉 橘座三大爆笑连锁全解锁！获得 1 支「客厅小橘猫 · 鎏金拉炮」，快点顶部或左上角拉响！'
              );
            }
          } else if (res.bonusBox) {
            audio.playGiftPop();
            hud?.pulseWishWalletBadge();
            hud?.showToast(
              `🐾 解锁彩蛋「${title}」（${unlockedCount}/3）！同时星愿达标收获 1 支「${res.bonusBox.source}」！`
            );
          } else {
            hud?.showToast(`🐾 解锁爆笑彩蛋「${title}」（${unlockedCount}/3）！星愿 +5%`);
          }
        },
        onOpenVoucherWallet: () => {
          interiorInstance?.stopCatPlay(false);
          interiorInstance?.stopTreeDiy(false);
          interiorInstance?.stopStorybookInspect(true, false);
          voucherWallet?.open('unbox');
        },
        onEggProgressChange: (ids, unlocked) => {
          hud?.updateInteriorCompendium(ids, unlocked);
          eveRitual?.syncFromInteriorEggs(ids);
          if (ids.length > 0) {
            const latestId = ids[ids.length - 1];
            const res = surpriseStore.awardStarWish(6, '客厅圣诞彩蛋', {
              milestoneKey: `egg_${latestId}`,
              maxClaims: 1,
            });
            if (res.bonusBox) {
              audio.playGiftPop();
              hud?.showToast(`✦ 星愿充能达标！收获 1 支「${res.bonusBox.source}」，快点左上角圣诞拉炮拉响！`);
            }
          }
        },
        onToast: (msg) => hud.showToast(msg),
      },
      assetLoader
    );
    assetLoader.endLoadBatch(batch);
    interiorLoadBatch = batch;
    created.bindRenderer(engine.renderer);
    void batch.waitAll({ timeoutMs: 12000 }).then(() => {
      if (!isDisposed) {
        created.markAssetsSettled();
        // Gently precompile settled interior shaders on idle GPU thread while player still explores outdoors
        window.setTimeout(() => {
          if (!isDisposed && spaceManager?.getActiveId() !== 'interior') {
            void created.precompileSceneAsync();
          }
        }, 350);
      }
    });
    created.setEnvironment(engine.interiorEnvMap, hdriStatus.interiorLoaded);
    const { width: curW, height: curH } = engine.getSize();
    created.resize(curW, curH);
    created.applyQuality(QUALITY_PRESETS[qualityLevel]);
    interiorInstance = created;
    if (spaceManager) {
      spaceManager.register(created);
    }
    atmosphereStudio?.syncUI();
    trainStudio?.syncUI();
    return created;
  };

  const ensureSnowGlobe = (): SnowGlobeTreeSpace => {
    if (snowGlobeInstance) return snowGlobeInstance;
    const created = new SnowGlobeTreeSpace(
      canvas,
      engine.exteriorEnvMap,
      textures,
      photoStore,
      gestures,
      audio,
      QUALITY_PRESETS[qualityLevel],
      {
        onStateChange: (st) => hud?.updateSnowGlobeState(st.mode, st.auroraEnabled, st.customText, st.theme),
        onEntranceCinemaChange: (inCinema) => hud?.setSnowGlobeCinemaMode(inCinema),
        onToast: (msg) => hud?.showToast(msg),
      }
    );
    const { width: curW, height: curH } = engine.getSize();
    created.resize(curW, curH);
    snowGlobeInstance = created;
    if (spaceManager) {
      spaceManager.register(created);
    }
    return created;
  };

  ensureSpaceReady = (target: SpaceId): void => {
    if (target === 'interior') {
      ensureInterior();
    } else if (target === 'snowGlobeSpace') {
      ensureSnowGlobe();
    }
  };

  const cameraSpace = new CameraPhotoSpace(
    canvas,
    engine.interiorEnvMap,
    textures,
    photoStore,
    gestures,
    audio,
    {
      onStateChange: (st) => hud?.updateCameraSpaceState(st.scattered, st.formation),
      onToast: (msg) => hud?.showToast(msg),
    }
  );

  const { width, height } = engine.getSize();
  const post = new PostProcessingPipeline(
    engine.renderer,
    exterior.scene,
    exterior.camera,
    QUALITY_PRESETS[qualityLevel],
    width,
    height
  );

  spaceManager = new SpaceManager(post, curtainEl, (activeId) => {
    hud?.setActiveSpace(activeId);
    eveRitual?.setActiveSpace(activeId);
  });
  spaceManager.register(exterior);
  spaceManager.register(cameraSpace);

  if (startInInterior) {
    setProgress(52, '布置温馨圣诞客厅、壁炉与桌面水晶球…');
    ensureInterior();
  }

  pianoStudio = new PianoMiniGame(audio, {
    onNotePlayed: (_midi, normX, info) => {
      ensureInterior().pulsePianoNote(normX, Boolean(info?.isAccent), Boolean(info?.isMagic));
      eveRitual?.recordPianoNote();
    },
    onToggleViewMode: (partyWide) => {
      ensureInterior().focusPianoPartyView(partyWide);
    },
    onOpenChange: (open) => {
      hud?.setPianoActiveState(open);
      if (open) {
        interiorInstance?.stopCatPlay(false);
        interiorInstance?.stopTreeDiy(false);
        interiorInstance?.stopStorybookInspect(true, false);
        candleWishStudio?.close();
        polaroidStudio?.close();
        atmosphereStudio?.close();
        trainStudio?.close();
        postcardStudio?.close();
        voucherWallet?.close();
        secretStudio?.close();
      }
    },
    onOpenWallet: () => {
      pianoStudio.close();
      voucherWallet.open('unbox');
    },
    onSongCompleted: (title, accuracy, mode) => {
      ensureInterior().celebratePianoSong();
      eveRitual?.completeStep('piano');
      const res = surpriseStore.awardStarWish(12, '魔法钢琴派对演奏', {
        milestoneKey: `piano_${title}`,
        maxClaims: 1,
      });
      if (res.added > 0) {
        hud?.pulseWishWalletBadge();
      }

      const prevMagicBox = surpriseStore.getSnapshot().milestones['piano_magic_party_box'] ?? 0;
      if (mode === 'magic' && prevMagicBox < 1) {
        surpriseStore.awardStarWish(4, '魔法钢琴派对初奏惊喜', {
          milestoneKey: 'piano_magic_party_box',
          maxClaims: 1,
        });
        surpriseStore.grantBlindBox(
          '1956 魔法钢琴派对 · 鎏金拉炮',
          `闭眼一曲《${title}》点亮了整间圣诞客厅的彩灯与小火车`,
          'golden'
        );
        audio.playGiftPop();
        hud?.pulseWishWalletBadge();
        pianoStudio.showRewardChip('全屋派对狂欢 · 已收获「1956 魔法钢琴派对 · 鎏金拉炮」');
      } else if (res.bonusBox) {
        audio.playGiftPop();
        pianoStudio.showRewardChip(`星愿达标 · 已收获「${res.bonusBox.source}」`);
      }

      hud?.showToast(
        mode === 'magic'
          ? `《${title}》魔法派对完奏！全屋彩灯、小火车与摇摇马正为你欢庆鼓掌`
          : `《${title}》演奏完成（准确度 ${accuracy}%）！金色音符在复古钢琴角璀璨绽放`
      );
    },
  });

  candleWishStudio = new CandleWishOverlay(audio, {
    onWindChange: (strength) => {
      ensureInterior().setMantelCandleWind(strength);
    },
    areCandlesLit: () => (interiorInstance ? interiorInstance.areMantelCandlesLit() : true),
    onExtinguishCandles: () => {
      ensureInterior().extinguishAllMantelCandles();
    },
    onRelightCandles: () => {
      ensureInterior().relightAllMantelCandles();
    },
    onOpenChange: (open) => {
      hud?.setCandleWishActiveState(open);
      if (open) {
        interiorInstance?.stopCatPlay(false);
        interiorInstance?.stopTreeDiy(false);
        interiorInstance?.stopStorybookInspect(true, false);
        pianoStudio?.close();
        polaroidStudio?.close();
        atmosphereStudio?.close();
        trainStudio?.close();
        postcardStudio?.close();
        voucherWallet?.close();
        secretStudio?.close();
      }
    },
    onOpenWallet: () => {
      candleWishStudio.close();
      voucherWallet.open('unbox');
    },
    onStartFinale: () => {
      void finaleDirector.start();
    },
    onWishCompleted: (wishText, viaMic) => {
      // S9 -> S10 Finale hook: persist latest whispered candle wish for Finale epilogue
      try {
        window.sessionStorage.setItem('xmas1956_latest_candle_wish', wishText);
      } catch {
        // ignore storage quota errors
      }
      const prevBlow = surpriseStore.getSnapshot().milestones['candle_wish_first_blow'] ?? 0;
      const res = surpriseStore.awardStarWish(10, '平安夜吹烛许愿', {
        milestoneKey: 'candle_wish_first_blow',
        maxClaims: 1,
      });
      if (res.added > 0) {
        hud?.pulseWishWalletBadge();
      }
      if (prevBlow < 1) {
        surpriseStore.grantBlindBox(
          '平安夜烛光心愿 · 鎏金拉炮',
          viaMic ? '对着麦克风轻轻吹灭了壁炉烛火，心愿正随星尘升空' : '吹灭了 1956 平安夜壁炉烛火，心愿已寄往冬夜星河',
          'golden'
        );
        audio.playGiftPop();
        hud?.pulseWishWalletBadge();
        candleWishStudio.showRewardChip('烛光心愿已寄出 · 收获「平安夜烛光心愿 · 鎏金拉炮」');
      } else if (res.bonusBox) {
        audio.playGiftPop();
        candleWishStudio.showRewardChip(`星愿达标 · 已收获「${res.bonusBox.source}」`);
      }
    },
  });

  postcardStudio = new PostcardStudio(audio, {
    onCaptureFrame: () => {
      const active = spaceManager.getActive();
      post.render(active.scene, active.camera, latestElapsed);
      return canvas;
    },
    onSaveToAlbum: async (file) => {
      const added = await photoStore.addFiles([file]);
      if (added.length > 0) {
        audio.playSparkleChime();
        hud.showToast('已将 1956 复古明信片冲印珍藏至我的相册，并同步挂上客厅相框！');
      }
    },
    onPostcardActivity: () => {
      eveRitual?.completeStep('postcard');
    },
    onToast: (msg) => hud.showToast(msg),
  });

  polaroidStudio = new PolaroidCameraStudio(audio, {
    onCaptureFrame: () => {
      const active = spaceManager.getActive();
      post.render(active.scene, active.camera, latestElapsed);
      return canvas;
    },
    onSaveToAlbum: async (dataUrl, title, caption) => {
      await photoStore.addCapturedDataUrl(dataUrl, title, caption, 1);
    },
    onOpenChange: (open) => {
      hud?.setPolaroidActiveState(open);
      if (open) {
        hud?.updateHoverTooltip({ meta: null, clientX: 0, clientY: 0 });
        interiorInstance?.stopCatPlay(false);
        interiorInstance?.stopTreeDiy(false);
        interiorInstance?.stopStorybookInspect(true, false);
        atmosphereStudio?.close();
        trainStudio?.close();
        pianoStudio?.close();
        candleWishStudio?.close();
        postcardStudio?.close();
        voucherWallet?.close();
        secretStudio?.close();
      }
    },
    onDeveloped: () => {
      eveRitual?.completeStep('postcard');
      const res = surpriseStore.awardStarWish(6, '1956 拍立得甩动显影', {
        milestoneKey: 'polaroid_first_develop',
        maxClaims: 1,
      });
      if (res.added > 0) {
        hud?.pulseWishWalletBadge();
      }
      if (res.bonusBox) {
        audio.playGiftPop();
        polaroidStudio.showRewardChip(`星愿达标 · 已收获「${res.bonusBox.source}」`);
      }
    },
    onSavedToAlbum: () => {
      const prev = surpriseStore.getSnapshot().milestones['polaroid_first_album'] ?? 0;
      if (prev < 1) {
        surpriseStore.awardStarWish(6, '1956 拍立得存入小屋相册', {
          milestoneKey: 'polaroid_first_album',
          maxClaims: 1,
        });
        surpriseStore.grantBlindBox(
          '1956 复古拍立得 · 鎏金拉炮',
          '亲手取景、甩动显影并将冬夜留影同步至客厅相框与圣诞树水晶球',
          'golden'
        );
        audio.playGiftPop();
        hud?.pulseWishWalletBadge();
        polaroidStudio.showRewardChip('已收获「1956 复古拍立得 · 鎏金拉炮」');
      }
    },
    onOpenVoucherWallet: () => {
      atmosphereStudio?.close();
      trainStudio?.close();
      secretStudio?.close();
      voucherWallet?.open('unbox');
    },
    onToast: (msg) => hud.showToast(msg),
  });

  eveRitual = new ChristmasEveRitual(audio, {
    onFocusPreset: (presetId) => {
      ensureInterior().setPreset(presetId);
    },
    onOpenPostcardStudio: () => {
      postcardStudio.captureAndOpen();
    },
    onAllCompleted: (allDone, justFinished) => {
      postcardStudio.setRitualCompleted(allDone);
      if (justFinished) {
        window.setTimeout(() => ensureInterior().triggerChristmasEveMiracle(), 680);
      }
    },
    onReplayMiracle: () => ensureInterior().triggerChristmasEveMiracle(),
    onToast: (msg) => hud.showToast(msg),
    onExpandChange: (open) => {
      if (open) {
        atmosphereStudio?.close();
        trainStudio?.close();
      }
    },
  });
  postcardStudio.setRitualCompleted(eveRitual.isAllCompleted());

  hud = new HudController(hudRoot, qualityLevel, {
    onNavigateSpace: (id) => void navigateSpace(id),
    onSelectExteriorPreset: (id) => exterior.setPreset(id),
    onSelectInteriorPreset: (id) => ensureInterior().setPreset(id),
    onToggleCandleMode: () => ensureInterior().toggleCandleMode(),
    onToggleTrainRide: () => {
      const riding = ensureInterior().toggleTrainRide();
      if (riding) eveRitual?.completeStep('train');
      return riding;
    },
    onReplayMiracle: () => ensureInterior().triggerChristmasEveMiracle(),
    onResetCookies: () => ensureInterior().resetGingerbreadCookies(),
    onToggleCinemaDrift: () => {
      const next = !exterior.isCinemaDrift();
      exterior.setCinemaDrift(next);
      return next;
    },
    onToggleWalkMode: () => {
      const walking = exterior.setWalkMode(!exterior.isWalkMode());
      hud.showToast(
        walking
          ? '已进入雪街漫步模式：WASD/方向键移动 · 鼠标拖拽环顾 · Shift 快走 · Esc/F 退出'
          : '已恢复自由环绕视角（右键平移 · 滚轮近距观赏 · 双击任意处飞镜聚焦）'
      );
      return walking;
    },
    onSetMood: (m) => exterior.setMood(m),
    onSetSnowIntensity: (v) => exterior.setSnowIntensity(v),
    onSetC9Mode: (mode) => exterior.setC9Mode(mode),
    onToggleCarHeadlights: () => {
      const on = exterior.toggleCarHeadlights();
      audio.playCarHorn();
      return on;
    },
    onTriggerSanta: () => {
      exterior.startSleighAirdrop();
    },
    onStartSleighAirdrop: () => {
      exterior.startSleighAirdrop();
    },
    onToggleSnowballFight: () => exterior.toggleSnowballFight(),
    onToggleCatPlay: () => ensureInterior().toggleCatPlay(),
    onToggleTreeDiy: () => ensureInterior().toggleTreeDiy(),
    onTogglePolaroidStudio: () => polaroidStudio.toggle(),
    onTogglePianoStudio: () => pianoStudio.toggle(),
    onToggleCandleWish: () => {
      if (!candleWishStudio.isOpen()) {
        ensureInterior().focusMantelCandles();
      }
      return candleWishStudio.toggle();
    },
    onToggleSound: () => {
      const on = audio.toggle();
      userManuallyMuted = !on;
      hud.showToast(on ? `已开启 1950s 复古圣诞声景 · ${audio.getCurrentMelodyName()}` : '已静音');
      if (on && spaceManager.getActiveId() === 'interior') {
        eveRitual?.completeStep('radio');
      }
      return on;
    },
    onCycleQuality: () => {
      const idx = (qualityOrder.indexOf(qualityLevel) + 1) % qualityOrder.length;
      qualityLevel = qualityOrder[idx];
      const cfg = QUALITY_PRESETS[qualityLevel];
      engine.applyQuality(cfg);
      post.applyQuality(cfg);
      spaceManager.applyQuality(cfg);
      hud.showToast(`画质档位已切换为「${cfg.label}」`);
      return qualityLevel;
    },
    onUploadPhotos: async (files) => {
      const added = await photoStore.addFiles(files);
      if (added.length > 0) {
        audio.playSparkleChime();
        hud.showToast(`已保存 ${added.length} 张照片至本地 IndexedDB，并同步至全场景！`);
      }
    },
    onDeletePhoto: async (id) => {
      await photoStore.removePhoto(id);
      hud.showToast('已从本地相册移除照片');
    },
    onResetPhotos: async () => {
      if (!photoStore.hasUserPhotos()) {
        hud.showToast('相册已经是空的了');
        return;
      }
      await photoStore.resetToDefaults();
      hud.showToast('已清空全部本地照片');
    },
    onCameraScatter: (scatter) => cameraSpace.setScattered(scatter),
    onCameraCycleFormation: () => cameraSpace.cycleFormation(),
    onCameraToggleFocus: () => cameraSpace.toggleFocusNearest(),
    onGlobeSetMode: (m) => ensureSnowGlobe().setMode(m),
    onGlobeSetTheme: (theme) => ensureSnowGlobe().setTheme(theme),
    onGlobeReplayEntrance: () => {
      ensureSnowGlobe().replayEntrance();
      hud.showToast('重温「极夜创世点亮」电影开场');
    },
    onGlobeApplyText: (txt) => {
      ensureSnowGlobe().applyCustomText(txt);
      hud.showToast(`粒子正化作 3D 衬线星字：「${txt}」`);
    },
    onGlobeToggleAurora: () => {
      const on = ensureSnowGlobe().toggleAurora();
      hud.showToast(on ? '丝绸极光幕已轻柔点亮' : '已切换为静谧深空星夜');
      return on;
    },
    onGlobeToggleFocusPhoto: () => ensureSnowGlobe().toggleFocusNearestPhoto(),
    onToggleWebcamGesture: async () => {
      if (gestures.isRunning()) {
        gestures.stop();
        hud.showToast('已关闭摄像头手势识别');
      } else {
        hud.showToast('正在按需加载 MediaPipe 双手魔法识别并请求摄像头…');
        const ok = await gestures.start();
        if (ok) {
          hud.showToast('手势魔法就绪：张掌星河 / 握拳聚树 / 单指拨尘 / ✌️ 换主题 / 双手缩放');
        }
      }
    },
    onStopWebcamGesture: () => {
      gestures.stop();
      hud.showToast('已关闭摄像头手势识别');
    },
    onOpenPostcardStudio: () => {
      polaroidStudio?.close();
      pianoStudio?.close();
      candleWishStudio?.close();
      atmosphereStudio?.close();
      trainStudio?.close();
      postcardStudio.captureAndOpen();
    },
    onUiHiddenChange: (hidden) => {
      eveRitual?.setUiHidden(hidden);
      if (hidden) {
        interiorInstance?.stopCatPlay(false);
        interiorInstance?.stopTreeDiy(false);
        interiorInstance?.stopStorybookInspect(true, false);
        polaroidStudio?.close();
        pianoStudio?.close();
        candleWishStudio?.close();
        atmosphereStudio?.close();
        trainStudio?.close();
        voucherWallet?.close();
        secretStudio?.close();
      }
    },
    onToggleAtmosphereStudio: () => {
      interiorInstance?.stopCatPlay(false);
      interiorInstance?.stopTreeDiy(false);
      interiorInstance?.stopStorybookInspect(true, false);
      polaroidStudio?.close();
      pianoStudio?.close();
      candleWishStudio?.close();
      eveRitual?.setExpanded(false);
      trainStudio?.close();
      atmosphereStudio.toggle();
    },
    onToggleTrainStudio: () => {
      interiorInstance?.stopCatPlay(false);
      interiorInstance?.stopTreeDiy(false);
      interiorInstance?.stopStorybookInspect(true, false);
      polaroidStudio?.close();
      pianoStudio?.close();
      candleWishStudio?.close();
      eveRitual?.setExpanded(false);
      atmosphereStudio?.close();
      trainStudio.toggle();
    },
    onOpenVoucherWallet: () => {
      interiorInstance?.stopCatPlay(false);
      interiorInstance?.stopTreeDiy(false);
      interiorInstance?.stopStorybookInspect(true, false);
      polaroidStudio?.close();
      pianoStudio?.close();
      candleWishStudio?.close();
      atmosphereStudio?.close();
      trainStudio?.close();
      secretStudio?.close();
      voucherWallet.open();
    },
    onOpenSecretStudio: () => {
      interiorInstance?.stopCatPlay(false);
      interiorInstance?.stopTreeDiy(false);
      interiorInstance?.stopStorybookInspect(true, false);
      polaroidStudio?.close();
      pianoStudio?.close();
      candleWishStudio?.close();
      atmosphereStudio?.close();
      trainStudio?.close();
      voucherWallet?.close();
      secretStudio.toggle();
    },
    onStartFinale: () => {
      void finaleDirector.start();
    },
    isShortcutBlocked: () =>
      Boolean(
        postcardStudio?.isModalOpen() ||
          polaroidStudio?.isOpen() ||
          pianoStudio?.isOpen() ||
          candleWishStudio?.isOpen() ||
          voucherWallet?.isOpen() ||
          secretStudio?.isOpen() ||
          atmosphereStudio?.isOpen() ||
          trainStudio?.isOpen()
      ),
    onEscapeTopModals: () => {
      if (finaleDirector?.isActive()) {
        void finaleDirector.stop(true);
        return true;
      }
      if (secretStudio?.isOpen()) {
        secretStudio.close();
        return true;
      }
      if (voucherWallet?.isOpen()) {
        voucherWallet.close();
        return true;
      }
      if (polaroidStudio?.isOpen()) {
        polaroidStudio.close();
        return true;
      }
      if (candleWishStudio?.isOpen()) {
        candleWishStudio.close();
        return true;
      }
      if (pianoStudio?.isOpen()) {
        pianoStudio.close();
        return true;
      }
      if (spaceManager.getActiveId() === 'exterior' && exterior.closeAirdropOrReport()) {
        return true;
      }
      if (spaceManager.getActiveId() === 'exterior' && exterior.stopSnowballFight(true)) {
        return true;
      }
      if (spaceManager.getActiveId() === 'interior' && interiorInstance?.stopCatPlay(false)) {
        return true;
      }
      if (spaceManager.getActiveId() === 'interior' && interiorInstance?.stopTreeDiy(false)) {
        return true;
      }
      if (spaceManager.getActiveId() === 'interior' && interiorInstance?.stopStorybookInspect(false, true)) {
        return true;
      }
      return false;
    },
  });

  voucherWallet = new VoucherWalletModal(hudRoot, surpriseStore, audio, {
    onToast: (msg) => hud.showToast(msg),
    onTriggerFinalePreview: () => {
      void finaleDirector.start();
    },
  });

  secretStudio = new BoyfriendSecretStudio(hudRoot, surpriseStore, audio, {
    onToast: (msg) => hud.showToast(msg),
    onOpenWallet: (tab) => voucherWallet.open(tab),
    onPreviewFinale: () => {
      void finaleDirector.start({ preview: true });
    },
    onResetPlayProgress: () => {
      eveRitual.reset(true);
      exterior.resetPlayProgressForGifting();
      if (interiorInstance) {
        interiorInstance.resetPlayProgressForGifting();
      } else {
        hud.updateInteriorCompendium([], false);
      }
      polaroidStudio?.resetSession();
      candleWishStudio?.resetInput();
      voucherWallet?.resetUiState();
      try {
        window.localStorage.removeItem('xmas1956_tree_diy_ornaments_v1');
        window.localStorage.removeItem('xmas1956_tree_diy_lit_v1');
        window.localStorage.removeItem('xmas1956_atmosphere_v1');
        window.sessionStorage.removeItem('xmas1956_latest_candle_wish');
      } catch {
        // Ignore storage errors
      }
      hud.hideFinaleReadyInvite();
    },
  });

  finaleDirector = new FinaleDirector(surpriseStore, audio, {
    getActiveSpaceId: () => spaceManager.getActiveId(),
    switchToSpace: (id, options) => switchSpaceSafe(id, options),
    getPhotoCount: () => photoStore.getActivePhotos().length,
    ensureSoundForFinale: () => tryAutoEnableSound(),
    onPauseMedia: (paused) => interiorInstance?.setFinaleVideoPaused(paused),
    beginInteriorAct1: (dur) => ensureInterior().beginFinaleAct1(dur),
    beginInteriorAct2: (dur) => ensureInterior().beginFinaleAct2(dur),
    endInteriorFinale: (restoreCam) => interiorInstance?.endFinaleMode(restoreCam),
    beginSnowGlobeIntro: (dur) => ensureSnowGlobe().beginFinaleIntroTree(dur),
    showSnowGlobeWord: (txt, idx, total, dur) => ensureSnowGlobe().showFinaleTextWord(txt, idx, total, dur),
    beginSnowGlobeGalaxyPhotos: (dur) => ensureSnowGlobe().beginFinaleGalaxyPhotos(dur),
    focusSnowGlobePhoto: (slot) => ensureSnowGlobe().focusFinaleFeaturedPhoto(slot),
    clearSnowGlobePhotoFocus: () => snowGlobeInstance?.clearFinaleFocusedPhoto(),
    beginSnowGlobeLetterBackdrop: () => ensureSnowGlobe().beginFinaleLetterBackdrop(),
    endSnowGlobeFinale: () => snowGlobeInstance?.endFinaleMode(),
    onFinaleActiveChange: (active) => {
      if (active) {
        exterior.closeAirdropOrReport();
        exterior.stopSnowballFight(true);
        interiorInstance?.stopCatPlay(true);
        interiorInstance?.stopTreeDiy(true);
        interiorInstance?.stopStorybookInspect(true, false);
        polaroidStudio?.close();
        pianoStudio?.close();
        candleWishStudio?.close();
        atmosphereStudio?.close();
        trainStudio?.close();
        postcardStudio?.close();
        voucherWallet?.close();
        secretStudio?.close();
        hud?.closeNativeModals();
        hud?.updateHoverTooltip({ meta: null, clientX: 0, clientY: 0 });
      }
      hud.setFinaleLocked(active);
    },
    onOpenWallet: () => {
      voucherWallet.open('wallet');
    },
    onToast: (msg) => hud.showToast(msg),
  });

  let prevFinaleUnlocked = surpriseStore.getSnapshot().finaleUnlocked;
  const unsubSurpriseHud = surpriseStore.subscribe((snap) => {
    hud.updateSurpriseBadge(snap.starWish, snap.pendingBoxes.length, snap.finaleUnlocked);
    if (!prevFinaleUnlocked && snap.finaleUnlocked && !finaleDirector.isActive()) {
      hud.showFinaleReadyInvite(
        snap.starWish >= 100
          ? '星愿已满 100% · 1956 平安夜终极四幕专场已为你点亮'
          : '已触发终极契机 · 1956 平安夜四幕专场现可随时启幕'
      );
    }
    prevFinaleUnlocked = snap.finaleUnlocked;
  });

  atmosphereStudio = new AtmosphereStudio(hudRoot, {
    getConfig: () => (interiorInstance ? interiorInstance.getAtmosphere() : { ...DEFAULT_INTERIOR_ATMOSPHERE }),
    onChange: (partial) => ensureInterior().setAtmosphere(partial, true),
    onReset: () => ensureInterior().resetAtmosphere(),
    isCandleMode: () => (interiorInstance ? interiorInstance.isCandleMode() : false),
    onSetCandleMode: (candle) => {
      ensureInterior().toggleCandleMode(candle);
    },
    onOpenPostcard: () => postcardStudio.captureAndOpen(),
    onToast: (msg) => hud.showToast(msg),
    onPlayClick: () => audio.playSwitchClick(),
  });

  trainStudio = new TrainControlStudio(hudRoot, {
    getState: () => (interiorInstance ? interiorInstance.getTrainState() : { ...DEFAULT_TRAIN_STATE }),
    isRiding: () => (interiorInstance ? interiorInstance.isTrainRideActive() : false),
    onSetThrottle: (throttle) => {
      if (throttle !== 0) eveRitual?.completeStep('train');
      return ensureInterior().setTrainThrottle(throttle, false);
    },
    onSetHeadlight: (on) => ensureInterior().setTrainHeadlight(on),
    onSetSmokeStyle: (style) => ensureInterior().setTrainSmokeStyle(style),
    onSetCameraView: (view) => ensureInterior().setTrainCameraView(view),
    onSetRiding: (riding) => {
      const next = ensureInterior().toggleTrainRide(riding);
      if (next) eveRitual?.completeStep('train');
      return next;
    },
    onFocusTreeTrain: () => {
      ensureInterior().setPreset('treeTrain');
      hud.showToast('镜头已对准圣诞树与迷你蒸汽小火车铁轨');
    },
    onBlowWhistle: () => {
      ensureInterior().blowTrainWhistle();
      eveRitual?.completeStep('train');
    },
    onRingBell: () => {
      ensureInterior().ringTrainBell();
      eveRitual?.completeStep('train');
    },
    onReleaseSteam: () => {
      ensureInterior().releaseTrainSteam();
      eveRitual?.completeStep('train');
    },
    onEmergencyStop: () => ensureInterior().emergencyStopTrain(),
    onOpenChange: (open) => interiorInstance?.setTrainConsoleOpen(open),
    onOpenPostcard: () => postcardStudio.captureAndOpen(),
    onToast: (msg) => hud.showToast(msg),
  });

  gestures.attachPreviewCanvas(hud.getGesturePreviewCanvas());
  gestures.onStatusChange((status) => hud.updateWebcamStatus(status));

  photoStore.subscribe((active) => {
    hud.renderPhotoGallery(active, photoStore.getUserPhotos().length);
  });

  const interactor = new SceneInteractor(
    canvas,
    () => spaceManager.getActive(),
    (hover) => hud.updateHoverTooltip(hover),
    (hitPoint, spaceId) => {
      if (spaceId === 'exterior') {
        exterior.focusPoint(hitPoint);
      } else if (spaceId === 'interior') {
        interiorInstance?.focusPoint(hitPoint);
      }
    }
  );

  // Activate initial space (direct ?space=interior supported seamlessly)
  if (startInInterior) {
    spaceManager.setInitial('interior');
    if (initialPresetParam) {
      ensureInterior().setPreset(initialPresetParam, true);
    }
    if (initialAuroraParam === '1') {
      ensureInterior().triggerWindowEasterEgg();
      ensureInterior().triggerWindowEasterEgg();
    }
  } else {
    spaceManager.setInitial('exterior');
  }

  // Responsive viewport listener
  const handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    engine.resize(w, h);
    post.resize(w, h);
    spaceManager.resize(w, h);
  };
  window.addEventListener('resize', handleResize);

  // Perf metrics accumulator & background-pause clock
  let accumulatedElapsed = 0;
  let lastFrameStamp = performance.now();
  let frameCount = 0;
  let lastFpsStamp = performance.now();
  let latestStats: PerfStats = {
    fps: 60,
    drawCalls: 0,
    triangles: 0,
    activeSpace: startInInterior ? 'interior' : 'exterior',
    quality: qualityLevel,
    aoActive: true,
  };

  // Expose lightweight debug & self-check API
  window.__XMAS_APP__ = {
    getStats: () => ({ ...latestStats }),
    switchSpace: async (id) => {
      await switchSpaceSafe(id, { fadeMs: 120 });
    },
    triggerSanta: () => exterior.triggerSantaEasterEgg(),
    setMood: (m) => exterior.setMood(m),
    setExtPreset: (id) => exterior.setPreset(id),
    setIntPreset: (id) => ensureInterior().setPreset(id),
    setGlobeMode: (m) => ensureSnowGlobe().setMode(m),
    setGlobeText: (txt) => ensureSnowGlobe().applyCustomText(txt),
    openPostcard: () => hud.openPostcardModal(),
    openPostcardStudio: () => {
      polaroidStudio?.close();
      atmosphereStudio?.close();
      trainStudio?.close();
      postcardStudio.captureAndOpen();
    },
    openPolaroidStudio: () => {
      polaroidStudio.open();
    },
    resetRitual: () => eveRitual.reset(),
    openAtmosphereStudio: () => {
      pianoStudio?.close();
      trainStudio?.close();
      atmosphereStudio.open();
    },
    setAtmosphere: (partial) => {
      const next = ensureInterior().setAtmosphere(partial, true);
      atmosphereStudio?.syncUI();
      return next;
    },
    openTrainStudio: () => {
      pianoStudio?.close();
      atmosphereStudio?.close();
      trainStudio.open();
    },
    getTrainState: () => (interiorInstance ? interiorInstance.getTrainState() : { ...DEFAULT_TRAIN_STATE }),
    openPhotoManager: () => hud.openPhotoModal(),
    openPianoStudio: () => {
      candleWishStudio?.close();
      atmosphereStudio?.close();
      trainStudio?.close();
      pianoStudio.open();
    },
    openCandleWish: () => {
      pianoStudio?.close();
      polaroidStudio?.close();
      atmosphereStudio?.close();
      trainStudio?.close();
      ensureInterior().focusMantelCandles();
      candleWishStudio.open();
    },
    getPhotoCount: () => photoStore.getActivePhotos().length,
    getAssetReport: () => assetLoader.getStatusReport(),
    setQuality: (lvl) => {
      qualityLevel = lvl;
      const cfg = QUALITY_PRESETS[lvl];
      engine.applyQuality(cfg);
      post.applyQuality(cfg);
      spaceManager.applyQuality(cfg);
      hud.showToast(`画质档位已切换为「${cfg.label}」`);
    },
    isAOActive: () => post.isAOActive(),
    setWalkMode: (enabled) => exterior.setWalkMode(enabled),
    toggleCandleMode: (force) => ensureInterior().toggleCandleMode(force),
    toggleTrainRide: (force) => ensureInterior().toggleTrainRide(force),
    triggerMiracle: () => ensureInterior().triggerChristmasEveMiracle(),
    setCustomInteriorCamera: (pos, target, fov) => ensureInterior().setCustomCamera(pos, target, fov),
    triggerInteriorEgg: (kind) => ensureInterior().triggerEasterEgg(kind),
    resetCookies: () => ensureInterior().resetGingerbreadCookies(),
    openVoucherWallet: (tab) => voucherWallet.open(tab),
    openSecretStudio: () => secretStudio.open(),
    grantBlindBox: (source = '圣诞老人悄悄空投', tier = 'standard') => {
      surpriseStore.grantBlindBox(source, undefined, tier);
      audio.playGiftPop();
    },
    awardStarWish: (delta, source = '特别星愿') => {
      surpriseStore.awardStarWish(delta, source);
    },
    getSurpriseState: () => surpriseStore.getSnapshot(),
    startSleighAirdrop: () => exterior.startSleighAirdrop(),
    startFinale: () => {
      void finaleDirector.start();
    },
    stopFinale: () => {
      void finaleDirector.stop(true);
    },
  };

  // Main 60 FPS Render Loop (Strict active-space isolation + zero-GPU background pause)
  let rafId = 0;
  let isLoopRunning = false;
  let isDisposed = false;

  const renderStep = () => {
    if (!isLoopRunning || isDisposed) return;
    rafId = requestAnimationFrame(renderStep);

    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - lastFrameStamp) * 0.001));
    lastFrameStamp = now;
    accumulatedElapsed += dt;
    latestElapsed = accumulatedElapsed;

    interactor.setEnabled(
      !spaceManager.isTransitioning() &&
        !exterior.isDoorEntryActive() &&
        !polaroidStudio.isOpen() &&
        !pianoStudio.isOpen() &&
        !candleWishStudio.isOpen() &&
        !postcardStudio.isModalOpen() &&
        !voucherWallet.isOpen() &&
        !secretStudio.isOpen() &&
        !finaleDirector.isActive() &&
        !interiorInstance?.isCatPlayActive() &&
        !interiorInstance?.isTreeDiyActive() &&
        !interiorInstance?.isStorybookInspectActive()
    );
    if (engine.isContextLost()) return;
    spaceManager.update(dt, accumulatedElapsed);

    const active = spaceManager.getActive();
    post.render(active.scene, active.camera, accumulatedElapsed);
    // Silently time-slice prewarm hidden 3-stage storybook textures/VBOs/shaders (<2.2ms/frame)
    interiorInstance?.stepBackgroundGpuPrewarm();

    frameCount++;
    if (now - lastFpsStamp >= 500) {
      const fps = Math.round((frameCount * 1000) / (now - lastFpsStamp));
      const sceneStats = post.getLastSceneStats();
      latestStats = {
        fps,
        drawCalls: sceneStats.calls,
        triangles: sceneStats.triangles,
        activeSpace: active.id,
        quality: qualityLevel,
        aoActive: post.isAOActive(),
      };
      hud.updatePerfStats(latestStats);
      frameCount = 0;
      lastFpsStamp = now;
    }
  };

  const startRenderLoop = () => {
    if (isLoopRunning || isDisposed || document.hidden) return;
    isLoopRunning = true;
    lastFrameStamp = performance.now();
    lastFpsStamp = lastFrameStamp;
    frameCount = 0;
    rafId = requestAnimationFrame(renderStep);
  };

  const stopRenderLoop = () => {
    if (!isLoopRunning) return;
    isLoopRunning = false;
    cancelAnimationFrame(rafId);
    rafId = 0;
  };

  const handleVisibilityChange = () => {
    if (document.hidden) {
      stopRenderLoop();
      finaleDirector.setPaused(true);
      audio.setPageHidden(true);
    } else {
      finaleDirector.setPaused(false);
      audio.setPageHidden(false);
      if (!engine.isContextLost()) {
        startRenderLoop();
      }
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  engine.setContextHandlers(
    () => {
      stopRenderLoop();
      hud.showToast('显卡渲染上下文暂时休眠，正在自动恢复画面…');
    },
    () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      post.resize(w, h);
      spaceManager.resize(w, h);
      if (!document.hidden) {
        startRenderLoop();
      }
      hud.showToast('3D 画面已自动恢复');
    }
  );

  // Wait for initial space's real Blender .glb models to finish mounting before lifting the loading screen
  // (eliminates procedural fallback flash while keeping a safe 7s timeout guard)
  const initialBatch = startInInterior ? interiorLoadBatch : exteriorLoadBatch;
  const initialLabel = startInInterior ? '1956 圣诞客厅精模' : '1956 冬夜实景精模';
  if (initialBatch) {
    await initialBatch.waitAll({
      timeoutMs: 7000,
      onProgress: (done, total) => {
        const ratio = total > 0 ? done / total : 1;
        const pct = Math.min(96, 52 + Math.round(ratio * 44));
        setProgress(pct, `正在雕琢 ${initialLabel}（${done}/${Math.max(1, total)}）…`);
      },
    });
  }

  setProgress(98, '正在点亮冬夜街灯与着色器预热…');
  // Render 2 warm-up frames behind the curtain so shaders compile cleanly before first reveal
  if (document.hidden) {
    const active = spaceManager.getActive();
    spaceManager.update(0, 0);
    post.render(active.scene, active.camera, 0);
  } else {
    startRenderLoop();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
  }

  setProgress(100, '冬夜已亮灯，欢迎来到 1956 圣诞小屋');
  await new Promise<void>((resolve) => window.setTimeout(resolve, 120));
  loadingScreen.classList.add('hidden');

  if (!startInInterior) {
    hud.showToast('欢迎来到 1956 圣诞小屋！点击木门入室，或轻点庭院雪人的胡萝卜鼻子发现惊喜');
  }

  // Scheme A: Staggered background warm-up 2s after exterior reveal on desktop.
  // Skip background multi-space preloading on mobile browsers so Safari / WeChat never hit OOM tab reloads!
  const scheduleDeferredWarmup = () => {
    if (isDisposed || isMobileDevice()) return;
    if (!startInInterior) {
      deferredWarmupTimer = window.setTimeout(() => {
        deferredWarmupTimer = null;
        if (isDisposed) return;
        ensureInterior();
        deferredSnowGlobeTimer = window.setTimeout(() => {
          deferredSnowGlobeTimer = null;
          if (!isDisposed) ensureSnowGlobe();
        }, 1200);
      }, 2000);
    } else {
      deferredSnowGlobeTimer = window.setTimeout(() => {
        deferredSnowGlobeTimer = null;
        if (!isDisposed) ensureSnowGlobe();
      }, 1500);
    }
  };
  scheduleDeferredWarmup();

  window.addEventListener('beforeunload', () => {
    isDisposed = true;
    stopRenderLoop();
    if (deferredWarmupTimer !== null) window.clearTimeout(deferredWarmupTimer);
    if (deferredSnowGlobeTimer !== null) window.clearTimeout(deferredSnowGlobeTimer);
    window.removeEventListener('pointerdown', handleFirstGestureSoundUnlock, true);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('resize', handleResize);
    interactor.dispose();
    gestures.dispose();
    spaceManager.dispose();
    post.dispose();
    assetLoader.dispose();
    textures.dispose();
    photoStore.dispose();
    audio.dispose();
    postcardStudio.dispose();
    polaroidStudio.dispose();
    eveRitual.dispose();
    atmosphereStudio.dispose();
    trainStudio.dispose();
    unsubSurpriseHud();
    finaleDirector.dispose();
    voucherWallet.dispose();
    secretStudio.dispose();
    engine.dispose();
  });
}

void bootstrap();
