import React from 'react';
import {
  Disc3,
  Heart,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { findTrackById, useStaloStore } from '../store/useStaloStore';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const GlobalMiniPlayer: React.FC = () => {
  const albums = useStaloStore((s) => s.albums);
  const currentTrackId = useStaloStore((s) => s.currentTrackId);
  const playbackStatus = useStaloStore((s) => s.playbackStatus);
  const currentTime = useStaloStore((s) => s.currentTime);
  const duration = useStaloStore((s) => s.duration);
  const activeRadioLabel = useStaloStore((s) => s.activeRadioLabel);
  const favoriteTrackIds = useStaloStore((s) => s.favoriteTrackIds);
  const volume = useStaloStore((s) => s.preferences.volume);

  const togglePlayPause = useStaloStore((s) => s.togglePlayPause);
  const nextTrack = useStaloStore((s) => s.nextTrack);
  const prevTrack = useStaloStore((s) => s.prevTrack);
  const seekTo = useStaloStore((s) => s.seekTo);
  const setVolume = useStaloStore((s) => s.setVolume);
  const toggleFavoriteTrack = useStaloStore((s) => s.toggleFavoriteTrack);
  const setActiveView = useStaloStore((s) => s.setActiveView);

  const currentTrack = findTrackById(albums, currentTrackId);
  const isPlaying = playbackStatus === 'playing';
  const isFav = currentTrack ? favoriteTrackIds.includes(currentTrack.id) : false;
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <aside
      aria-label="Player global persistente STALO RECORDS"
      className="fixed bottom-0 inset-x-0 z-40 h-[76px] md:h-[84px] bg-white dark:bg-[#141418] border-t-[3px] border-[#111111] dark:border-white/25"
    >
      {/* Interactive Thin Top Progress Scrubber */}
      <div
        onClick={(e) => {
          if (!duration) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          seekTo(ratio * duration);
        }}
        className="h-2 w-full bg-[#A2D9F7]/40 dark:bg-white/10 cursor-pointer relative group"
        title="Clique para avançar ou retroceder na faixa"
      >
        <div
          className="h-full bg-[#FF408F] transition-[width] duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mx-auto max-w-[1440px] h-[calc(100%-8px)] px-3 sm:px-6 flex items-center justify-between gap-3">
        {/* Track Info */}
        <div className="flex items-center gap-3 min-w-0 flex-1 max-w-xs sm:max-w-sm">
          <button
            onClick={() => setActiveView('turntable')}
            className={`h-11 w-11 sm:h-12 sm:w-12 shrink-0 rounded-full overflow-hidden border-2 border-[#111111] dark:border-white bg-[#111111] flex items-center justify-center ${
              isPlaying ? 'vinyl-spinning' : ''
            }`}
            title="Abrir Vitrola 3D"
          >
            {currentTrack?.coverUrl ? (
              <img
                src={currentTrack.coverUrl}
                alt={currentTrack.albumTitle}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <Disc3 className="h-6 w-6 text-[#A2D9F7]" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="text-xs sm:text-sm font-extrabold text-[#111111] dark:text-white truncate">
              {currentTrack ? currentTrack.title : 'Escolha um vinil na estante'}
            </div>
            <div className="text-[11px] font-semibold text-[#4A5568] dark:text-zinc-400 truncate">
              {currentTrack
                ? `${currentTrack.artist}${activeRadioLabel ? ` · ${activeRadioLabel}` : ''}`
                : 'STALO RECORDS · MUSIC IS ART!'}
            </div>
          </div>

          {currentTrack && (
            <button
              onClick={() => toggleFavoriteTrack(currentTrack.id)}
              className="hidden sm:inline-flex p-1.5 text-[#111111] dark:text-zinc-300 hover:text-[#FF408F]"
              aria-label="Favoritar faixa atual"
            >
              <Heart
                className="h-4 w-4"
                fill={isFav ? '#FF408F' : 'none'}
                stroke={isFav ? '#FF408F' : 'currentColor'}
              />
            </button>
          )}
        </div>

        {/* Center Transport Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => void prevTrack()}
            className="p-2 text-[#111111] dark:text-white hover:text-[#FF408F]"
            aria-label="Faixa anterior"
          >
            <SkipBack className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
          <button
            onClick={() => void togglePlayPause()}
            className="h-10 w-10 sm:h-11 sm:w-11 flex items-center justify-center bg-[#FF408F] text-white pop-border pop-shadow-sm pop-press"
            aria-label={isPlaying ? 'Pausar música' : 'Reproduzir música'}
          >
            {isPlaying ? (
              <Pause className="h-5 w-5" />
            ) : (
              <Play className="h-5 w-5 fill-current translate-x-0.5" />
            )}
          </button>
          <button
            onClick={() => void nextTrack()}
            className="p-2 text-[#111111] dark:text-white hover:text-[#FF408F]"
            aria-label="Próxima faixa"
          >
            <SkipForward className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>

          <span className="hidden md:inline-block ml-2 text-xs font-mono-tabular font-bold text-[#4A5568] dark:text-zinc-300 whitespace-nowrap">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        {/* Right Volume & Listening Room Shortcut */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 w-28">
            <Volume2 className="h-4 w-4 text-[#111111] dark:text-zinc-300 shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume global"
              className="w-full accent-[#FF408F] cursor-pointer"
            />
          </div>

          <button
            onClick={() => setActiveView('listening-room')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold bg-[#A2D9F7] text-[#111111] pop-border pop-press whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Sala Audição
          </button>
        </div>
      </div>
    </aside>
  );
};
