import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  Disc3,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';
import { staloAudioEngine } from '../audio/audioEngine';
import { findAlbumById, findTrackById, useStaloStore } from '../store/useStaloStore';
import type { EqBands, TurntableColor } from '../types/music';
import {
  attachStudioEnvironment,
  detectWebGLSupport,
  scheduleAfterSoftwareDraw,
} from './threeUtils';
import { buildTurntable3D, TURNTABLE_COLOR_MAP } from './turntableBuilder';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const EQ_LABELS: Array<{ key: keyof EqBands; label: string }> = [
  { key: 'band60', label: '60Hz' },
  { key: 'band230', label: '230Hz' },
  { key: 'band910', label: '910Hz' },
  { key: 'band3600', label: '3.6k' },
  { key: 'band12000', label: '12k' },
];

export const Turntable3DView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const albums = useStaloStore((s) => s.albums);
  const currentTrackId = useStaloStore((s) => s.currentTrackId);
  const queue = useStaloStore((s) => s.queue);
  const queueIndex = useStaloStore((s) => s.queueIndex);
  const playbackStatus = useStaloStore((s) => s.playbackStatus);
  const currentTime = useStaloStore((s) => s.currentTime);
  const duration = useStaloStore((s) => s.duration);
  const playbackError = useStaloStore((s) => s.playbackError);
  const shuffle = useStaloStore((s) => s.shuffle);
  const repeatMode = useStaloStore((s) => s.repeatMode);
  const preferences = useStaloStore((s) => s.preferences);

  const togglePlayPause = useStaloStore((s) => s.togglePlayPause);
  const nextTrack = useStaloStore((s) => s.nextTrack);
  const prevTrack = useStaloStore((s) => s.prevTrack);
  const seekTo = useStaloStore((s) => s.seekTo);
  const seekBy = useStaloStore((s) => s.seekBy);
  const toggleShuffle = useStaloStore((s) => s.toggleShuffle);
  const cycleRepeat = useStaloStore((s) => s.cycleRepeat);
  const playTrack = useStaloStore((s) => s.playTrack);
  const removeFromQueue = useStaloStore((s) => s.removeFromQueue);
  const setTurntableColor = useStaloStore((s) => s.setTurntableColor);
  const setVolume = useStaloStore((s) => s.setVolume);
  const setStereoBalance = useStaloStore((s) => s.setStereoBalance);
  const setVinylEffect = useStaloStore((s) => s.setVinylEffect);
  const setCrossfade = useStaloStore((s) => s.setCrossfade);
  const setEqBand = useStaloStore((s) => s.setEqBand);
  const resetEq = useStaloStore((s) => s.resetEq);

  const [activeTab, setActiveTab] = useState<'controls' | 'eq' | 'queue'>('controls');
  const [webglFallback, setWebglFallback] = useState(false);
  const [pitchRate, setPitchRate] = useState<number>(() => staloAudioEngine.getPlaybackRate());
  const [dustCoverOpen, setDustCoverOpen] = useState(true);

  const currentTrack = findTrackById(albums, currentTrackId);
  const currentAlbum = currentTrack ? findAlbumById(albums, currentTrack.albumId) : undefined;

  const stateRef = useRef({
    turntableColor: preferences.turntableColor,
    playbackStatus,
    coverUrl: currentAlbum?.coverUrl || currentTrack?.coverUrl || null,
    title: currentTrack?.title || 'STALO RECORDS',
    artist: currentTrack?.artist || 'MUSIC IS ART!',
    pitchRate,
    dustCoverOpen,
    togglePlayPause,
    nextTrack,
    prevTrack,
  });

  stateRef.current = {
    turntableColor: preferences.turntableColor,
    playbackStatus,
    coverUrl: currentAlbum?.coverUrl || currentTrack?.coverUrl || null,
    title: currentTrack?.title || 'STALO RECORDS',
    artist: currentTrack?.artist || 'MUSIC IS ART!',
    pitchRate,
    dustCoverOpen,
    togglePlayPause,
    nextTrack,
    prevTrack,
  };

  // Mount interactive 3D Turntable viewport
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const support = detectWebGLSupport();
    if (!support.available) {
      setWebglFallback(true);
      return;
    }

    const { isSoftwareGl } = support;
    const isDark = preferences.theme === 'dark';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x111218 : 0xedf7fe);

    const camera = new THREE.PerspectiveCamera(
      40,
      mount.clientWidth / Math.max(1, mount.clientHeight),
      0.1,
      30
    );
    camera.position.set(0.35, 2.35, 2.75);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const envTex = attachStudioEnvironment(renderer, scene);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xa2d9f7, 0xff408f, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(3.2, 5.2, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff408f, 0.9);
    rimLight.position.set(-3.5, 2.5, -3.2);
    scene.add(rimLight);

    // Pedestal Surface + Soft Contact Shadow Grounding
    const pedestalGeo = new THREE.CylinderGeometry(2.4, 2.55, 0.2, 48);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1b1c24 : 0xffffff,
      roughness: 0.45,
      metalness: 0.08,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.1;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    // Composite 3D Turntable
    const CLICK_LAYER = 1;
    const turntableRig = buildTurntable3D(stateRef.current.turntableColor, maxAniso, CLICK_LAYER);
    turntableRig.setCoverTexture(
      stateRef.current.coverUrl,
      stateRef.current.title,
      stateRef.current.artist
    );
    scene.add(turntableRig.root);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 0.25, 0);
    controls.minDistance = 1.65;
    controls.maxDistance = 5.2;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.update();

    // Raycast physical buttons on 3D turntable plinth
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(CLICK_LAYER);
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(turntableRig.interactiveMeshes, false);
      if (hits.length === 0) return;

      const action = hits[0].object.userData.action as string;
      if (action === 'toggle-play') void stateRef.current.togglePlayPause();
      else if (action === 'next-track') void stateRef.current.nextTrack();
      else if (action === 'prev-track') void stateRef.current.prevTrack();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObs = new ResizeObserver(() => {
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(mount);

    let lastColor = stateRef.current.turntableColor;
    let lastCover = stateRef.current.coverUrl;
    let lastTitle = stateRef.current.title;

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      controls.update();

      if (stateRef.current.turntableColor !== lastColor) {
        lastColor = stateRef.current.turntableColor;
        turntableRig.setColor(lastColor);
      }

      if (stateRef.current.coverUrl !== lastCover || stateRef.current.title !== lastTitle) {
        lastCover = stateRef.current.coverUrl;
        lastTitle = stateRef.current.title;
        turntableRig.setCoverTexture(
          stateRef.current.coverUrl,
          stateRef.current.title,
          stateRef.current.artist
        );
      }

      const spectrum = staloAudioEngine.getSpectrumFrame();
      const snap = staloAudioEngine.getSnapshot();
      const ratio = snap.duration > 0 ? snap.currentTime / snap.duration : 0;
      turntableRig.update(delta, stateRef.current.playbackStatus, ratio, spectrum.bass, {
        pitchRate: stateRef.current.pitchRate,
        dustCoverOpen: stateRef.current.dustCoverOpen,
      });

      // Draw real-time Pop Art frequency bars on the 2D HUD spectrum canvas
      const specCanvas = spectrumCanvasRef.current;
      if (specCanvas) {
        const sctx = specCanvas.getContext('2d');
        if (sctx) {
          const cw = specCanvas.width;
          const ch = specCanvas.height;
          sctx.clearRect(0, 0, cw, ch);
          const bars = 28;
          const barW = Math.floor((cw - (bars - 1) * 3) / bars);
          for (let i = 0; i < bars; i++) {
            const binIdx = Math.min(spectrum.bins.length - 1, Math.floor(i * 2.2));
            const norm = spectrum.bins[binIdx] / 255;
            const h = Math.max(4, Math.round(norm * (ch - 6)));
            const x = i * (barW + 3);
            sctx.fillStyle = i % 3 === 0 ? '#FF408F' : i % 3 === 1 ? '#A2D9F7' : '#FFE34D';
            sctx.fillRect(x, ch - h, barW, h);
            sctx.strokeStyle = '#111111';
            sctx.lineWidth = 1.5;
            sctx.strokeRect(x, ch - h, barW, h);
          }
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        scheduleAfterSoftwareDraw(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      turntableRig.dispose();
      pedestalGeo.dispose();
      pedestalMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [preferences.theme]);

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void containerRef.current.requestFullscreen().catch(() => {
        toast.info('Tela cheia indisponível neste navegador.');
      });
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className="mx-auto max-w-[1380px] px-4 sm:px-6 py-6 pb-28 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
    >
      {/* Left: Interactive 3D Turntable Stage (7 cols) */}
      <div className="lg:col-span-7 flex flex-col bg-white dark:bg-[#18181C] pop-border pop-shadow overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b-2 border-[#111111] dark:border-white/20 bg-[#A2D9F7] dark:bg-[#1E222E]">
          <div>
            <h1 className="font-display text-xl font-extrabold text-[#111111] dark:text-white leading-tight">
              Vitrola Virtual 3D
            </h1>
            <p className="text-xs font-medium text-[#111111]/75 dark:text-zinc-300">
              Gire a câmera com o mouse · Clique nos botões físicos sobre o deck
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setDustCoverOpen((o) => !o)}
              className="px-3 py-1.5 text-xs font-bold bg-[#FFE34D] text-[#111111] pop-border pop-press whitespace-nowrap"
              title="Abrir ou fechar tampa acrílica da vitrola 3D"
            >
              {dustCoverOpen ? 'Fechar Tampa' : 'Abrir Tampa'}
            </button>
            <button
              onClick={handleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-white dark:bg-[#111111] text-[#111111] dark:text-white pop-border pop-press whitespace-nowrap"
              title="Alternar tela cheia"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Tela Cheia
            </button>
          </div>
        </div>

        {/* 3D Canvas or 2D Spinning Vinyl Fallback */}
        <div className="relative h-[340px] sm:h-[420px] lg:flex-1 min-h-[340px] w-full bg-[#EDF7FE] dark:bg-[#111218]">
          {webglFallback ? (
            <div className="h-full w-full flex flex-col items-center justify-center p-6 halftone-dots">
              <div
                className={`relative h-56 w-56 rounded-full bg-[#111111] border-4 border-[#111111] pop-shadow flex items-center justify-center ${
                  playbackStatus === 'playing' ? 'vinyl-spinning' : ''
                }`}
              >
                <div className="h-24 w-24 rounded-full overflow-hidden border-4 border-[#FFE34D]">
                  {currentAlbum?.coverUrl && (
                    <img
                      src={currentAlbum.coverUrl}
                      alt={currentAlbum.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
              </div>
              <p className="mt-4 text-xs font-bold text-[#111111] dark:text-white">
                Modo 2D da Vitrola ativo (WebGL indisponível)
              </p>
            </div>
          ) : (
            <div ref={canvasMountRef} className="h-full w-full" />
          )}

          {/* Playback Status Stamp */}
          <div className="pointer-events-none absolute top-3 left-3 bg-white dark:bg-[#18181C] px-3 py-1 text-xs font-bold pop-border">
            {playbackStatus === 'playing'
              ? 'PLAY! · 33⅓ RPM'
              : playbackStatus === 'loading'
                ? 'Carregando faixa...'
                : playbackStatus === 'paused'
                  ? 'Pausado'
                  : playbackStatus === 'error'
                    ? 'Erro de reprodução'
                    : 'Aguardando disco'}
          </div>
        </div>

        {/* Color Swatches + Real-Time Frequency Visualizer Strip */}
        <div className="p-4 border-t-2 border-[#111111] dark:border-white/20 flex flex-wrap items-center justify-between gap-4 bg-[#F6FAFD] dark:bg-[#141418]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#111111] dark:text-zinc-200 mr-1 whitespace-nowrap">
              Cor da Vitrola:
            </span>
            {(Object.keys(TURNTABLE_COLOR_MAP) as TurntableColor[]).map((colorKey) => {
              const spec = TURNTABLE_COLOR_MAP[colorKey];
              const active = preferences.turntableColor === colorKey;
              return (
                <button
                  key={colorKey}
                  onClick={() => setTurntableColor(colorKey)}
                  title={spec.label}
                  aria-label={`Cor ${spec.label}`}
                  style={{ backgroundColor: spec.hex }}
                  className={`h-7 w-7 rounded-full border-2 border-[#111111] dark:border-white transition-transform ${
                    active ? 'scale-115 ring-2 ring-[#FF408F] ring-offset-2 dark:ring-offset-[#141418]' : 'hover:scale-105'
                  }`}
                />
              );
            })}
          </div>

          <canvas
            ref={spectrumCanvasRef}
            width={240}
            height={42}
            className="h-[42px] w-[220px] sm:w-[240px]"
            aria-label="Visualizador de frequências em tempo real"
          />
        </div>
      </div>

      {/* Right: Deck Controls, Equalizer, Vinyl FX & Queue (5 cols) */}
      <div className="lg:col-span-5 flex flex-col bg-white dark:bg-[#18181C] pop-border pop-shadow">
        {/* Track Header */}
        <div className="p-5 border-b-2 border-[#111111] dark:border-white/20 flex items-center gap-4">
          <div className="h-20 w-20 shrink-0 pop-border overflow-hidden bg-[#A2D9F7]">
            {currentTrack?.coverUrl ? (
              <img
                src={currentTrack.coverUrl}
                alt={currentTrack.albumTitle}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center">
                <Disc3 className="h-9 w-9 text-[#111111]" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-extrabold text-[#111111] dark:text-white truncate">
              {currentTrack ? currentTrack.title : 'Nenhum disco no prato'}
            </h2>
            <p className="text-sm font-semibold text-[#FF408F] truncate">
              {currentTrack ? currentTrack.artist : 'Escolha um álbum nas estantes'}
            </p>
            <div className="mt-1 text-xs text-[#4A5568] dark:text-zinc-400 truncate">
              {currentTrack
                ? `${currentTrack.albumTitle} · ${currentTrack.genre} · ${currentTrack.format}`
                : 'Áudio real Web Audio pronto'}
            </div>
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="grid grid-cols-3 border-b-2 border-[#111111] dark:border-white/20 bg-[#F6FAFD] dark:bg-[#121216]">
          {[
            { id: 'controls', label: 'Controles', icon: Disc3 },
            { id: 'eq', label: 'Equalizador', icon: SlidersHorizontal },
            { id: 'queue', label: `Fila (${queue.length})`, icon: ListMusic },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center justify-center gap-1.5 py-3 text-xs font-extrabold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FFE34D] text-[#111111]'
                    : 'text-[#111111] dark:text-zinc-300 hover:bg-[#A2D9F7]/40'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Panels */}
        <div className="flex-1 p-5 overflow-y-auto">
          {playbackError && (
            <div className="mb-4 p-3 bg-[#FF408F]/15 border-2 border-[#FF408F] text-xs font-semibold text-[#111111] dark:text-white">
              {playbackError}
            </div>
          )}

          {activeTab === 'controls' && (
            <div className="space-y-5">
              {/* Seekbar */}
              <div>
                <div className="flex justify-between text-xs font-mono-tabular font-bold text-[#111111] dark:text-zinc-200 mb-1.5">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={0.5}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  aria-label="Barra de progresso da faixa"
                  className="w-full accent-[#FF408F] cursor-pointer h-2.5"
                />
                <div className="mt-1 h-1.5 w-full bg-[#111111]/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#FF408F]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Transport Buttons */}
              <div className="flex items-center justify-center gap-2.5">
                <button
                  onClick={toggleShuffle}
                  title="Reprodução aleatória"
                  className={`p-2.5 pop-border pop-press ${
                    shuffle
                      ? 'bg-[#A2D9F7] text-[#111111]'
                      : 'bg-white dark:bg-[#24242A] text-[#111111] dark:text-white'
                  }`}
                >
                  <Shuffle className="h-4 w-4" />
                </button>
                <button
                  onClick={() => void prevTrack()}
                  title="Faixa anterior"
                  className="p-2.5 bg-white dark:bg-[#24242A] text-[#111111] dark:text-white pop-border pop-press"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  onClick={() => seekBy(-10)}
                  title="Retroceder 10s"
                  className="px-2.5 py-2 text-xs font-mono-tabular font-bold bg-white dark:bg-[#24242A] text-[#111111] dark:text-white pop-border pop-press whitespace-nowrap"
                >
                  -10s
                </button>
                <button
                  onClick={() => void togglePlayPause()}
                  title={playbackStatus === 'playing' ? 'Pausar' : 'Reproduzir'}
                  className="p-4 bg-[#FF408F] text-white pop-border pop-shadow-sm pop-press"
                >
                  {playbackStatus === 'playing' ? (
                    <Pause className="h-6 w-6" />
                  ) : (
                    <Play className="h-6 w-6 translate-x-0.5" />
                  )}
                </button>
                <button
                  onClick={() => seekBy(10)}
                  title="Avançar 10s"
                  className="px-2.5 py-2 text-xs font-mono-tabular font-bold bg-white dark:bg-[#24242A] text-[#111111] dark:text-white pop-border pop-press whitespace-nowrap"
                >
                  +10s
                </button>
                <button
                  onClick={() => void nextTrack()}
                  title="Próxima faixa"
                  className="p-2.5 bg-white dark:bg-[#24242A] text-[#111111] dark:text-white pop-border pop-press"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
                <button
                  onClick={cycleRepeat}
                  title={`Repetição: ${repeatMode}`}
                  className={`p-2.5 pop-border pop-press ${
                    repeatMode !== 'off'
                      ? 'bg-[#FFE34D] text-[#111111]'
                      : 'bg-white dark:bg-[#24242A] text-[#111111] dark:text-white'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="h-4 w-4" />
                  ) : (
                    <Repeat className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Volume & Stereo Balance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-3 bg-[#F6FAFD] dark:bg-[#202026] pop-border">
                  <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#FF408F]" />
                      Volume
                    </span>
                    <span className="font-mono-tabular">{Math.round(preferences.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={preferences.volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="w-full accent-[#FF408F]"
                  />
                </div>

                <div className="p-3 bg-[#F6FAFD] dark:bg-[#202026] pop-border">
                  <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                    <span>Balanço Estéreo</span>
                    <span className="font-mono-tabular">
                      {preferences.stereoBalance === 0
                        ? 'Centro'
                        : preferences.stereoBalance < 0
                          ? `E ${Math.round(Math.abs(preferences.stereoBalance) * 100)}%`
                          : `D ${Math.round(preferences.stereoBalance * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={preferences.stereoBalance}
                    onChange={(e) => setStereoBalance(Number(e.target.value))}
                    className="w-full accent-[#A2D9F7]"
                  />
                </div>
              </div>

              {/* Pitch Fader Control (-8% to +8% synced to 3D slider & real audio rate) */}
              <div className="p-3 bg-[#F6FAFD] dark:bg-[#202026] pop-border">
                <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                  <span>Pitch / Velocidade (33⅓ RPM)</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular">
                      {pitchRate === 1
                        ? '0.0%'
                        : `${pitchRate > 1 ? '+' : ''}${((pitchRate - 1) * 100).toFixed(1)}%`}
                    </span>
                    {pitchRate !== 1 && (
                      <button
                        onClick={() => {
                          setPitchRate(1);
                          staloAudioEngine.setPlaybackRate(1);
                        }}
                        className="text-[11px] font-extrabold text-[#FF408F] hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min={0.92}
                  max={1.08}
                  step={0.005}
                  value={pitchRate}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setPitchRate(next);
                    staloAudioEngine.setPlaybackRate(next);
                  }}
                  className="w-full accent-[#FFE34D]"
                />
              </div>

              {/* Analog Vinyl FX & Crossfade Toggles */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setVinylEffect(!preferences.vinylEffect)}
                  className={`px-3 py-2.5 text-xs font-extrabold pop-border pop-press text-left ${
                    preferences.vinylEffect
                      ? 'bg-[#A2D9F7] text-[#111111]'
                      : 'bg-white dark:bg-[#24242A] text-[#111111] dark:text-zinc-200'
                  }`}
                >
                  Efeito Vinil: {preferences.vinylEffect ? 'Ativo' : 'Desligado'}
                </button>
                <button
                  onClick={() => setCrossfade(!preferences.crossfadeEnabled)}
                  className={`px-3 py-2.5 text-xs font-extrabold pop-border pop-press text-left ${
                    preferences.crossfadeEnabled
                      ? 'bg-[#FFE34D] text-[#111111]'
                      : 'bg-white dark:bg-[#24242A] text-[#111111] dark:text-zinc-200'
                  }`}
                >
                  Crossfade: {preferences.crossfadeEnabled ? 'Ativo' : 'Desligado'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'eq' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#4A5568] dark:text-zinc-300">
                  Equalizador Web Audio real (5 bandas)
                </p>
                <button
                  onClick={resetEq}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#FF408F] hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Zerar
                </button>
              </div>
              <div className="space-y-3">
                {EQ_LABELS.map((b) => {
                  const val = preferences.eq[b.key];
                  return (
                    <div key={b.key} className="flex items-center gap-3">
                      <span className="w-12 text-xs font-mono-tabular font-bold text-[#111111] dark:text-white">
                        {b.label}
                      </span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={val}
                        onChange={(e) => setEqBand(b.key, Number(e.target.value))}
                        className="flex-1 accent-[#FF408F]"
                      />
                      <span className="w-14 text-right text-xs font-mono-tabular font-bold text-[#4A5568] dark:text-zinc-300">
                        {val > 0 ? `+${val}` : val} dB
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'queue' && (
            <div className="space-y-2">
              {queue.length === 0 ? (
                <p className="text-sm text-[#4A5568] dark:text-zinc-400 py-8 text-center">
                  Sua fila está vazia. Selecione um disco nas estantes para começar.
                </p>
              ) : (
                queue.map((trackId, idx) => {
                  const t = findTrackById(albums, trackId);
                  if (!t) return null;
                  const isCurrent = idx === queueIndex;
                  return (
                    <div
                      key={`${trackId}-${idx}`}
                      className={`flex items-center justify-between gap-2 px-3 py-2 pop-border ${
                        isCurrent
                          ? 'bg-[#A2D9F7] text-[#111111]'
                          : 'bg-[#F6FAFD] dark:bg-[#202026] text-[#111111] dark:text-white'
                      }`}
                    >
                      <button
                        onClick={() => void playTrack(t.id, queue)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="text-xs font-extrabold truncate">
                          {idx + 1}. {t.title}
                        </div>
                        <div className="text-[11px] opacity-75 truncate">{t.artist}</div>
                      </button>
                      <span className="text-[11px] font-mono-tabular shrink-0">
                        {formatTime(t.duration)}
                      </span>
                      <button
                        onClick={() => removeFromQueue(idx)}
                        className="p-1 hover:text-[#FF408F]"
                        title="Remover da fila"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
