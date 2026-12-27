import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Disc3,
  Film,
  Maximize2,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { staloAudioEngine } from '../audio/audioEngine';
import { findAlbumById, findTrackById, useStaloStore } from '../store/useStaloStore';
import type { ListeningRoomMode } from '../types/music';

const ROOM_THEMES: Record<
  ListeningRoomMode,
  {
    label: string;
    bg: string;
    accentA: string;
    accentB: string;
    accentC: string;
    text: string;
  }
> = {
  relax: {
    label: 'Relaxamento',
    bg: 'bg-[#0F1824]',
    accentA: '#A2D9F7',
    accentB: '#FF408F',
    accentC: '#FFE34D',
    text: 'text-white',
  },
  party: {
    label: 'Festa',
    bg: 'bg-[#170917]',
    accentA: '#FF408F',
    accentB: '#FFE34D',
    accentC: '#A2D9F7',
    text: 'text-white',
  },
  cinema: {
    label: 'Cinema',
    bg: 'bg-[#0B0B0D]',
    accentA: '#FFFFFF',
    accentB: '#A2D9F7',
    accentC: '#FF408F',
    text: 'text-white',
  },
};

export const ListeningRoomView: React.FC = () => {
  const roomRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const albums = useStaloStore((s) => s.albums);
  const currentTrackId = useStaloStore((s) => s.currentTrackId);
  const playbackStatus = useStaloStore((s) => s.playbackStatus);
  const preferences = useStaloStore((s) => s.preferences);

  const togglePlayPause = useStaloStore((s) => s.togglePlayPause);
  const nextTrack = useStaloStore((s) => s.nextTrack);
  const prevTrack = useStaloStore((s) => s.prevTrack);
  const setListeningRoomMode = useStaloStore((s) => s.setListeningRoomMode);
  const setBatterySaver = useStaloStore((s) => s.setBatterySaver);
  const setActiveView = useStaloStore((s) => s.setActiveView);

  const [energy, setEnergy] = useState({ bass: 0, mid: 0, treble: 0 });

  const currentTrack = findTrackById(albums, currentTrackId);
  const currentAlbum = currentTrack ? findAlbumById(albums, currentTrack.albumId) : undefined;
  const theme = ROOM_THEMES[preferences.listeningRoomMode];

  // Real-time FFT Visualizer Canvas driven strictly by Web Audio AnalyserNode
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastEnergyUpdate = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const frame = staloAudioEngine.getSpectrumFrame();
      const now = performance.now();
      if (now - lastEnergyUpdate > 65) {
        lastEnergyUpdate = now;
        setEnergy({ bass: frame.bass, mid: frame.mid, treble: frame.treble });
      }

      if (preferences.batterySaver) {
        // Minimal static bar in battery-saver mode
        ctx.fillStyle = theme.accentA;
        ctx.fillRect(0, h - 8, w, 4);
        return;
      }

      const barCount = 48;
      const gap = 5;
      const barW = Math.max(4, Math.floor((w - gap * (barCount - 1)) / barCount));

      for (let i = 0; i < barCount; i++) {
        const binIndex = Math.min(frame.bins.length - 1, Math.floor(i * 1.9));
        const val = frame.bins[binIndex] / 255;
        const barH = Math.max(6, Math.round(val * (h - 14)));
        const x = i * (barW + gap);
        const y = h - barH;

        ctx.fillStyle =
          i % 3 === 0 ? theme.accentA : i % 3 === 1 ? theme.accentB : theme.accentC;
        ctx.fillRect(x, y, barW, barH);

        // Crisp Pop Art top cap
        ctx.fillStyle = '#111111';
        ctx.fillRect(x, y, barW, 3);
      }

      rafId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [preferences.listeningRoomMode, preferences.batterySaver, theme]);

  const handleFullscreen = () => {
    if (!roomRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void roomRef.current.requestFullscreen().catch(() => {
        toast.info('Tela cheia indisponível neste navegador.');
      });
    }
  };

  const auraScale = preferences.batterySaver ? 1 : 1 + energy.bass * 0.16;

  return (
    <div
      ref={roomRef}
      className={`relative min-h-[calc(100dvh-64px-76px)] w-full overflow-hidden ${theme.bg} ${theme.text} px-4 sm:px-8 py-8 pb-32 transition-colors duration-300`}
    >
      {/* Music-Reactive Ambient Light Halo (disabled in battery saver) */}
      {!preferences.batterySaver && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            style={{
              transform: `scale(${auraScale})`,
              backgroundColor: theme.accentA,
              opacity: 0.14 + energy.bass * 0.2,
            }}
            className="absolute -top-24 -left-24 h-96 w-96 rounded-full blur-3xl transition-transform duration-75"
          />
          <div
            style={{
              transform: `scale(${1 + energy.mid * 0.2})`,
              backgroundColor: theme.accentB,
              opacity: 0.14 + energy.mid * 0.22,
            }}
            className="absolute -bottom-24 -right-24 h-[420px] w-[420px] rounded-full blur-3xl transition-transform duration-75"
          />
        </div>
      )}

      <div className="relative z-10 mx-auto max-w-5xl flex flex-col items-center">
        {/* Top Controls Row */}
        <div className="w-full flex flex-wrap items-center justify-between gap-3 mb-8">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              STALO LISTENING ROOM
            </h1>
            <p className="text-xs sm:text-sm text-white/70">
              Iluminação e espectro sincronizados às frequências reais do áudio
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'relax', label: 'Relaxamento', icon: Moon },
                { id: 'party', label: 'Festa', icon: Sparkles },
                { id: 'cinema', label: 'Cinema', icon: Film },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              const active = preferences.listeningRoomMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setListeningRoomMode(m.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold border-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#FFE34D] text-[#111111] border-[#111111]'
                      : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}

            <button
              onClick={() => setBatterySaver(!preferences.batterySaver)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold border-2 whitespace-nowrap ${
                preferences.batterySaver
                  ? 'bg-[#A2D9F7] text-[#111111] border-[#111111]'
                  : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
              }`}
              title="Desligar efeitos visuais para economizar bateria"
            >
              <BatteryCharging className="h-3.5 w-3.5" />
              {preferences.batterySaver ? 'Efeitos Off' : 'Bateria'}
            </button>

            <button
              onClick={handleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold bg-white/10 text-white border-2 border-white/25 hover:bg-white/20 whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Tela Cheia
            </button>
          </div>
        </div>

        {/* Centerpiece: Monumental Album Sleeve + Live Spinning Vinyl */}
        <div className="relative flex flex-col md:flex-row items-center justify-center gap-8 sm:gap-12 my-4 w-full">
          <div className="relative flex items-center justify-center">
            {/* Vinyl peeking and spinning strictly when playbackStatus === 'playing' */}
            <div
              className={`hidden sm:flex absolute -right-24 h-64 w-64 rounded-full bg-[#111111] border-[4px] border-white/20 items-center justify-center shadow-2xl ${
                playbackStatus === 'playing' && !preferences.batterySaver ? 'vinyl-spinning' : ''
              }`}
              style={{
                backgroundImage:
                  'repeating-radial-gradient(circle at center, #111111 0px, #111111 4px, #25252C 5px, #111111 6px)',
              }}
            >
              <div className="h-24 w-24 rounded-full overflow-hidden border-[3px] border-[#FFE34D]">
                {currentAlbum?.coverUrl && (
                  <img
                    src={currentAlbum.coverUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            </div>

            {/* Album Cover Monument */}
            <div
              style={{
                transform: preferences.batterySaver ? 'none' : `scale(${1 + energy.bass * 0.04})`,
              }}
              className="relative z-10 h-64 w-64 sm:h-72 sm:w-72 border-[3px] border-white pop-shadow-pink bg-[#18181C] overflow-hidden transition-transform duration-75"
            >
              {currentTrack?.coverUrl ? (
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.albumTitle}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-[#A2D9F7] text-[#111111]">
                  <Disc3 className="h-14 w-14 mb-2" />
                  <span className="font-display font-extrabold text-lg">STALO RECORDS</span>
                  <span className="text-xs font-bold">Escolha um vinil para ouvir</span>
                </div>
              )}
            </div>
          </div>

          {/* Now Playing Info + Direct Room Controls */}
          <div className="sm:pl-16 text-center md:text-left max-w-md space-y-4">
            <div className="inline-block bg-[#FF408F] text-white px-2.5 py-0.5 text-xs font-extrabold border-2 border-white">
              {playbackStatus === 'playing' ? 'GROOVE! EM REPRODUÇÃO' : 'PRONTO PARA OUVIR'}
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold leading-tight text-white">
              {currentTrack ? currentTrack.title : 'Selecione um disco'}
            </h2>
            <p className="text-lg font-bold text-[#A2D9F7]">
              {currentTrack ? currentTrack.artist : 'STALO RECORDS — MUSIC IS ART!'}
            </p>
            {currentTrack && (
              <div className="text-xs font-mono-tabular text-white/70">
                {currentTrack.albumTitle} · {currentTrack.genre} · {currentTrack.year ?? '—'}
              </div>
            )}

            <div className="flex items-center justify-center md:justify-start gap-3 pt-2">
              <button
                onClick={() => void prevTrack()}
                className="p-3 bg-white/10 text-white border-2 border-white/30 hover:bg-white hover:text-[#111111] transition-colors"
                aria-label="Faixa anterior"
              >
                <SkipBack className="h-5 w-5" />
              </button>
              <button
                onClick={() => void togglePlayPause()}
                className="px-6 py-3 bg-[#FFE34D] text-[#111111] font-extrabold border-2 border-[#111111] pop-shadow-sm pop-press inline-flex items-center gap-2"
              >
                {playbackStatus === 'playing' ? (
                  <>
                    <Pause className="h-5 w-5" /> Pausar
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" /> Tocar
                  </>
                )}
              </button>
              <button
                onClick={() => void nextTrack()}
                className="p-3 bg-white/10 text-white border-2 border-white/30 hover:bg-white hover:text-[#111111] transition-colors"
                aria-label="Próxima faixa"
              >
                <SkipForward className="h-5 w-5" />
              </button>
              <button
                onClick={() => setActiveView('turntable')}
                className="px-3.5 py-3 text-xs font-bold bg-white/10 text-white border-2 border-white/30 hover:bg-[#A2D9F7] hover:text-[#111111] whitespace-nowrap"
              >
                Ver Vitrola 3D
              </button>
            </div>
          </div>
        </div>

        {/* Full-Width Real-Time FFT Frequency Visualizer */}
        <div className="mt-10 w-full bg-black/40 border-2 border-white/25 p-4">
          <div className="flex items-center justify-between text-[11px] font-mono-tabular text-white/70 mb-2">
            <span>ESPECTRO FFT REAL (WEB AUDIO)</span>
            <span>
              GRAVES {Math.round(energy.bass * 100)}% · MÉDIOS {Math.round(energy.mid * 100)}% · AGUDOS{' '}
              {Math.round(energy.treble * 100)}%
            </span>
          </div>
          <canvas
            ref={canvasRef}
            width={920}
            height={130}
            className="w-full h-[110px] sm:h-[130px]"
            aria-label="Visualizador espectral de frequências em tempo real"
          />
        </div>
      </div>
    </div>
  );
};
