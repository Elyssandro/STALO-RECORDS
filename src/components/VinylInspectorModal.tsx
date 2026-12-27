import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Disc3,
  Heart,
  ListPlus,
  Play,
  Plus,
  RotateCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { findAlbumById, useStaloStore } from '../store/useStaloStore';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const VinylInspectorModal: React.FC = () => {
  const albums = useStaloStore((s) => s.albums);
  const inspectedAlbumId = useStaloStore((s) => s.inspectedAlbumId);
  const flipped = useStaloStore((s) => s.inspectorFlipped);
  const vinylOut = useStaloStore((s) => s.inspectorVinylOut);
  const currentTrackId = useStaloStore((s) => s.currentTrackId);
  const playbackStatus = useStaloStore((s) => s.playbackStatus);
  const favoriteTrackIds = useStaloStore((s) => s.favoriteTrackIds);
  const favoriteAlbumIds = useStaloStore((s) => s.favoriteAlbumIds);
  const playlists = useStaloStore((s) => s.playlists);

  const closeInspector = useStaloStore((s) => s.closeInspector);
  const setFlipped = useStaloStore((s) => s.setInspectorFlipped);
  const setVinylOut = useStaloStore((s) => s.setInspectorVinylOut);
  const playAlbum = useStaloStore((s) => s.playAlbum);
  const playTrack = useStaloStore((s) => s.playTrack);
  const addToQueue = useStaloStore((s) => s.addToQueue);
  const toggleFavoriteTrack = useStaloStore((s) => s.toggleFavoriteTrack);
  const toggleFavoriteAlbum = useStaloStore((s) => s.toggleFavoriteAlbum);
  const addTrackToPlaylist = useStaloStore((s) => s.addTrackToPlaylist);
  const setActiveView = useStaloStore((s) => s.setActiveView);

  const [playlistPickerTrackId, setPlaylistPickerTrackId] = useState<string | null>(null);

  const album = findAlbumById(albums, inspectedAlbumId);

  const handlePlaceOnTurntable = async (trackIndex = 0) => {
    if (!album) return;
    setVinylOut(true);
    await playAlbum(album.id, trackIndex);
    toast.success(`Disco "${album.title}" colocado na vitrola!`);
    closeInspector();
    setActiveView('turntable');
  };

  return (
    <AnimatePresence>
      {album && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/75 p-4 overflow-y-auto"
          onClick={closeInspector}
          role="dialog"
          aria-modal="true"
          aria-label={`Inspecionar disco ${album.title}`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl bg-[#F6FAFD] dark:bg-[#141418] pop-border pop-shadow overflow-hidden my-auto"
          >
            {/* Header Strip */}
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#A2D9F7] dark:bg-[#1E222E] border-b-2 border-[#111111] dark:border-white/20">
              <div className="min-w-0">
                <div className="text-xs font-mono-tabular font-bold text-[#111111]/75 dark:text-[#A2D9F7]">
                  {album.catalogCode} · {album.shelfCategory} · {album.year ?? '—'}
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#111111] dark:text-white truncate">
                  {album.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    toggleFavoriteAlbum(album.id);
                    toast.success(
                      favoriteAlbumIds.includes(album.id)
                        ? 'Removido dos álbuns favoritos.'
                        : 'Álbum salvo em Favoritos!'
                    );
                  }}
                  className={`p-2 pop-border pop-press ${
                    favoriteAlbumIds.includes(album.id)
                      ? 'bg-[#FF408F] text-white'
                      : 'bg-white dark:bg-[#18181C] text-[#111111] dark:text-white'
                  }`}
                  title="Favoritar álbum"
                >
                  <Heart className="h-4 w-4" fill={favoriteAlbumIds.includes(album.id) ? 'currentColor' : 'none'} />
                </button>
                <button
                  onClick={closeInspector}
                  className="p-2 bg-white dark:bg-[#18181C] text-[#111111] dark:text-white pop-border pop-press"
                  aria-label="Fechar inspetor de vinil"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body Grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6 items-start">
              {/* Left: Tactile 3D Flip Sleeve + Pull-Out Vinyl Disc (6 cols) */}
              <div className="md:col-span-6 flex flex-col items-center">
                <div className="relative w-full max-w-[300px] sm:max-w-[320px] aspect-square flex items-center justify-center">
                  {/* Sliding Vinyl Disc Behind Sleeve */}
                  <motion.div
                    animate={{
                      x: vinylOut ? 78 : 10,
                      rotate: vinylOut ? 140 : 0,
                    }}
                    transition={{ type: 'spring', stiffness: 140, damping: 18 }}
                    className="absolute right-0 top-1/2 -translate-y-1/2 h-[88%] w-[88%] rounded-full bg-[#111111] border-[3px] border-[#111111] shadow-lg flex items-center justify-center pointer-events-none"
                    style={{
                      backgroundImage:
                        'repeating-radial-gradient(circle at center, #111111 0px, #111111 4px, #242428 5px, #111111 6px)',
                    }}
                  >
                    <div className="h-[38%] w-[38%] rounded-full overflow-hidden border-[3px] border-[#FFE34D] bg-[#FF408F] flex items-center justify-center relative">
                      <img
                        src={album.coverUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-90"
                      />
                      <div className="absolute h-3 w-3 rounded-full bg-[#111111] border border-white" />
                    </div>
                  </motion.div>

                  {/* Flippable Album Sleeve */}
                  <div className="perspective-1200 relative z-10 h-full w-full">
                    <div
                      onClick={() => setFlipped(!flipped)}
                      className={`preserve-3d relative h-full w-full cursor-pointer transition-transform duration-500 ${
                        flipped ? 'rotate-y-180' : ''
                      }`}
                    >
                      {/* Front Cover */}
                      <div className="backface-hidden absolute inset-0 bg-white pop-border pop-shadow overflow-hidden">
                        <img
                          src={album.coverUrl}
                          alt={`Capa de ${album.title}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        {album.isRare && (
                          <div className="absolute top-3 left-3 bg-[#FFE34D] text-[#111111] px-2.5 py-1 text-[11px] font-extrabold pop-border">
                            EDIÇÃO RARA
                          </div>
                        )}
                      </div>

                      {/* Back Cover (Contracapa) */}
                      <div className="backface-hidden rotate-y-180 absolute inset-0 bg-[#111111] text-white pop-border pop-shadow p-5 flex flex-col justify-between halftone-pink">
                        <div>
                          <div className="text-[11px] font-mono-tabular font-bold text-[#A2D9F7]">
                            CONTRACAPA · {album.catalogCode}
                          </div>
                          <h3 className="font-display text-lg font-extrabold mt-1 text-[#FFE34D]">
                            {album.title}
                          </h3>
                          <p className="text-xs font-semibold text-white/85">{album.artist}</p>
                          <p className="mt-3 text-xs leading-relaxed text-white/80">
                            {album.linerNotes}
                          </p>
                        </div>

                        <div className="border-t border-white/20 pt-3">
                          <div className="text-[11px] font-mono-tabular text-[#A2D9F7]">
                            {album.genre} · {album.originScope} · {album.decade}
                          </div>
                          <p className="mt-1 text-[10px] text-white/60 leading-snug">
                            {album.licenseNote}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tactile Ritual Buttons */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 w-full">
                  <button
                    onClick={() => setFlipped(!flipped)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-white dark:bg-[#18181C] text-[#111111] dark:text-white pop-border pop-shadow-sm pop-press whitespace-nowrap"
                  >
                    <RotateCw className="h-3.5 w-3.5 text-[#FF408F]" />
                    {flipped ? 'Ver Capa Frontal' : 'Girar Contracapa'}
                  </button>

                  <button
                    onClick={() => setVinylOut(!vinylOut)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold pop-border pop-shadow-sm pop-press whitespace-nowrap ${
                      vinylOut
                        ? 'bg-[#FFE34D] text-[#111111]'
                        : 'bg-[#A2D9F7] text-[#111111]'
                    }`}
                  >
                    <Disc3 className="h-3.5 w-3.5" />
                    {vinylOut ? 'Guardar Vinil na Capa' : 'Retirar Vinil da Capa'}
                  </button>
                </div>

                <button
                  onClick={() => void handlePlaceOnTurntable(0)}
                  className="mt-3 w-full max-w-[320px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-extrabold bg-[#FF408F] text-white pop-border pop-shadow pop-press whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Levar Disco para a Vitrola 3D
                </button>
              </div>

              {/* Right: Artist Meta & Tracklist (6 cols) */}
              <div className="md:col-span-6 flex flex-col">
                <div className="pb-3 border-b-2 border-[#111111]/15 dark:border-white/15">
                  <p className="text-base font-extrabold text-[#FF408F]">{album.artist}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#4A5568] dark:text-zinc-300">
                    <span>{album.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span>{album.originScope}</span>
                    <span aria-hidden="true">·</span>
                    <span>{album.tracks.length} faixas</span>
                    <span aria-hidden="true">·</span>
                    <span>{album.collectionTag}</span>
                  </div>
                </div>

                <div className="mt-4 space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {album.tracks.map((track, idx) => {
                    const isPlayingThis =
                      currentTrackId === track.id && playbackStatus === 'playing';
                    const isFav = favoriteTrackIds.includes(track.id);
                    return (
                      <div
                        key={track.id}
                        className={`p-3 pop-border transition-colors ${
                          currentTrackId === track.id
                            ? 'bg-[#A2D9F7] text-[#111111]'
                            : 'bg-white dark:bg-[#1E1E24] text-[#111111] dark:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            onClick={() => {
                              setVinylOut(true);
                              void playTrack(
                                track.id,
                                album.tracks.map((t) => t.id),
                                null
                              );
                            }}
                            className="flex items-center gap-3 flex-1 min-w-0 text-left group"
                          >
                            <span className="h-7 w-7 shrink-0 flex items-center justify-center bg-[#111111] text-[#FFE34D] text-xs font-mono-tabular font-bold group-hover:bg-[#FF408F] group-hover:text-white transition-colors">
                              {isPlayingThis ? '▶' : String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold truncate">{track.title}</div>
                              <div className="text-[11px] opacity-75 truncate">
                                {track.format} {track.bitrateKbps ? `· ${track.bitrateKbps} kbps` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-xs font-mono-tabular font-bold mr-1">
                              {formatDuration(track.duration)}
                            </span>
                            <button
                              onClick={() => {
                                toggleFavoriteTrack(track.id);
                                toast.success(isFav ? 'Removida dos favoritos' : 'Adicionada aos favoritos!');
                              }}
                              className="p-1.5 hover:text-[#FF408F]"
                              title="Favoritar faixa"
                            >
                              <Heart className="h-3.5 w-3.5" fill={isFav ? '#FF408F' : 'none'} />
                            </button>
                            <button
                              onClick={() => {
                                addToQueue(track.id);
                                toast.success(`"${track.title}" adicionada à fila!`);
                              }}
                              className="p-1.5 hover:text-[#FF408F]"
                              title="Adicionar à fila"
                            >
                              <ListPlus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                setPlaylistPickerTrackId(
                                  playlistPickerTrackId === track.id ? null : track.id
                                )
                              }
                              className="p-1.5 hover:text-[#FF408F]"
                              title="Salvar em playlist"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {playlistPickerTrackId === track.id && (
                          <div className="mt-2 pt-2 border-t border-[#111111]/15 flex flex-wrap gap-1.5">
                            {playlists.length === 0 ? (
                              <span className="text-[11px]">Crie uma playlist na aba Coleção.</span>
                            ) : (
                              playlists.map((pl) => (
                                <button
                                  key={pl.id}
                                  onClick={() => {
                                    addTrackToPlaylist(pl.id, track.id);
                                    toast.success(`Adicionada à playlist "${pl.name}"`);
                                    setPlaylistPickerTrackId(null);
                                  }}
                                  className="px-2 py-1 text-[11px] font-bold bg-[#FFE34D] text-[#111111] border border-[#111111] hover:bg-[#FF408F] hover:text-white"
                                >
                                  + {pl.name}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
