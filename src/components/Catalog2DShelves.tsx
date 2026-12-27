import React, { useMemo, useRef, useState } from 'react';
import Fuse from 'fuse.js';
import {
  Disc3,
  Heart,
  Lock,
  Play,
  Radio,
  Search,
  Settings,
  Shuffle,
  Sparkles,
  Tv,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { importLocalAudioFiles } from '../providers/storageProviders';
import { getAllTracks, useStaloStore } from '../store/useStaloStore';
import type { Album } from '../types/music';

type ShelfFilter =
  | 'all'
  | 'monthly'
  | 'main-drive'
  | 'flashback'
  | 'sertanejo'
  | 'releases'
  | 'rare'
  | 'favorites'
  | 'most-played'
  | 'recent'
  | 'Nacional'
  | 'Internacional';

export const Catalog2DShelves: React.FC = () => {
  const albums = useStaloStore((s) => s.albums);
  const driveCollections = useStaloStore((s) => s.driveCollections);
  const favoriteAlbumIds = useStaloStore((s) => s.favoriteAlbumIds);
  const playCounts = useStaloStore((s) => s.playCounts);
  const recentSearches = useStaloStore((s) => s.recentSearches);
  const webglUnavailable = useStaloStore((s) => s.webglUnavailable);

  const openInspector = useStaloStore((s) => s.openInspector);
  const playAlbum = useStaloStore((s) => s.playAlbum);
  const toggleFavoriteAlbum = useStaloStore((s) => s.toggleFavoriteAlbum);
  const startGenreRadio = useStaloStore((s) => s.startGenreRadio);
  const startDecadeRadio = useStaloStore((s) => s.startDecadeRadio);
  const playSurpriseRecord = useStaloStore((s) => s.playSurpriseRecord);
  const addRecentSearch = useStaloStore((s) => s.addRecentSearch);
  const clearRecentSearches = useStaloStore((s) => s.clearRecentSearches);
  const addImportedAlbum = useStaloStore((s) => s.addImportedAlbum);
  const setActiveView = useStaloStore((s) => s.setActiveView);

  const [query, setQuery] = useState('');
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>('all');
  const [genreFilter, setGenreFilter] = useState<string>('Todos');
  const [decadeFilter, setDecadeFilter] = useState<string>('Todas');
  const [isImporting, setIsImporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const genres = useMemo(
    () => ['Todos', ...Array.from(new Set(albums.map((a) => a.genre)))],
    [albums]
  );

  const decades = useMemo(
    () => ['Todas', ...Array.from(new Set(albums.map((a) => a.decade))).sort()],
    [albums]
  );

  const fuse = useMemo(
    () =>
      new Fuse(albums, {
        keys: ['title', 'artist', 'genre', 'collectionTag', 'tracks.title'],
        threshold: 0.36,
      }),
    [albums]
  );

  const monthlyUpdateAlbums = useMemo(
    () => albums.filter((a) => a.isMonthlyUpdate || a.shelfCategory === 'Atualizações Mensais'),
    [albums]
  );

  const monthlyCollection = useMemo(
    () => driveCollections.find((c) => c.id === 'drv-col-monthly'),
    [driveCollections]
  );

  const filteredAlbums = useMemo(() => {
    let list: Album[] = query.trim()
      ? fuse.search(query.trim()).map((res) => res.item)
      : [...albums];

    if (shelfFilter === 'monthly') {
      list = list.filter((a) => a.isMonthlyUpdate || a.shelfCategory === 'Atualizações Mensais');
    } else if (shelfFilter === 'main-drive') {
      list = list.filter((a) => a.shelfCategory === 'Acervo Principal');
    } else if (shelfFilter === 'flashback') {
      list = list.filter((a) => a.shelfCategory === 'Flashback' || a.genre.toLowerCase().includes('flashback'));
    } else if (shelfFilter === 'sertanejo') {
      list = list.filter(
        (a) => a.shelfCategory === 'Sertanejo Universitário' || a.genre.toLowerCase().includes('sertanejo')
      );
    } else if (shelfFilter === 'releases') list = list.filter((a) => a.isNewRelease);
    else if (shelfFilter === 'rare') list = list.filter((a) => a.isRare);
    else if (shelfFilter === 'favorites') list = list.filter((a) => favoriteAlbumIds.includes(a.id));
    else if (shelfFilter === 'Nacional' || shelfFilter === 'Internacional') {
      list = list.filter((a) => a.originScope === shelfFilter);
    } else if (shelfFilter === 'most-played') {
      list = [...list].sort((a, b) => {
        const aPlays = a.tracks.reduce((sum, t) => sum + (playCounts[t.id] || 0), 0);
        const bPlays = b.tracks.reduce((sum, t) => sum + (playCounts[t.id] || 0), 0);
        return bPlays - aPlays;
      });
    } else if (shelfFilter === 'recent') {
      list = [...list].sort((a, b) => {
        const aDate = a.tracks[0]?.addedAt || '';
        const bDate = b.tracks[0]?.addedAt || '';
        return bDate.localeCompare(aDate);
      });
    }

    if (genreFilter !== 'Todos') list = list.filter((a) => a.genre === genreFilter);
    if (decadeFilter !== 'Todas') list = list.filter((a) => a.decade === decadeFilter);

    return list;
  }, [albums, fuse, query, shelfFilter, genreFilter, decadeFilter, favoriteAlbumIds, playCounts]);

  const totalTracks = useMemo(() => getAllTracks(albums).length, [albums]);

  const handleLocalUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsImporting(true);
    try {
      const result = await importLocalAudioFiles(files);
      if (result.rejected.length > 0) {
        result.rejected.forEach((r) => toast.error(`${r.fileName}: ${r.reason}`));
      }
      if (result.createdAlbum) {
        addImportedAlbum(result.createdAlbum);
        toast.success(
          `${result.importedTracks.length} faixa(s) importada(s) no disco "${result.createdAlbum.title}"!`
        );
        openInspector(result.createdAlbum.id);
      }
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 py-6 pb-28 space-y-6">
      {/* Editorial Pop Art Storefront Header Banner */}
      <section className="relative overflow-hidden bg-[#A2D9F7] dark:bg-[#19202D] p-6 sm:p-8 pop-border pop-shadow halftone-dots">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-block bg-[#FFE34D] text-[#111111] px-2.5 py-0.5 text-xs font-extrabold pop-border mb-3 sticker-float">
              MUSIC IS ART!
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111111] dark:text-white leading-[1.05]">
              Estantes de Vinil STALO RECORDS
            </h1>
            <p className="mt-2.5 text-sm sm:text-base font-medium text-[#111111]/80 dark:text-zinc-300">
              {albums.length} álbuns · {totalTracks} faixas reais prontas para girar na vitrola sem precisar de WebGL.
              {webglUnavailable ? ' (Modo 2D ativado automaticamente para este dispositivo.)' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*"
              multiple
              className="hidden"
              onChange={(e) => void handleLocalUpload(e.target.files)}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-extrabold bg-[#FF408F] text-white pop-border pop-shadow-sm pop-press whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              {isImporting ? 'Importando...' : 'Importar Áudio Local'}
            </button>

            <button
              onClick={async () => {
                const picked = await playSurpriseRecord();
                if (picked) toast.success(`Disco Surpresa: "${picked.title}" no prato!`);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-extrabold bg-[#FFE34D] text-[#111111] pop-border pop-shadow-sm pop-press whitespace-nowrap"
            >
              <Shuffle className="h-4 w-4" />
              Disco Surpresa
            </button>

            {!webglUnavailable && (
              <button
                onClick={() => setActiveView('store3d')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-extrabold bg-white dark:bg-[#111111] text-[#111111] dark:text-white pop-border pop-shadow-sm pop-press whitespace-nowrap"
              >
                <Disc3 className="h-4 w-4 text-[#FF408F]" />
                Voltar à Loja 3D
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Dedicated Novidades — Atualizações Mensais & Exclusive Drive Shelves Strip */}
      <section className="bg-white dark:bg-[#18181C] p-5 pop-border pop-shadow space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 bg-[#FFE34D] text-[#111111] px-2.5 py-0.5 text-[11px] font-black uppercase pop-border">
              <Sparkles className="h-3.5 w-3.5" />
              NOVIDADES — ATUALIZAÇÕES MENSAIS
            </div>
            <h2 className="mt-1 font-display text-xl font-extrabold text-[#111111] dark:text-white">
              Coleções Exclusivas Google Drive
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('stalo-mtv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[#FF408F] text-white pop-border pop-press whitespace-nowrap"
            >
              <Tv className="h-3.5 w-3.5" />
              STALO MTV (Videoclipes)
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[#A2D9F7] text-[#111111] pop-border pop-press whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5" />
              Gerenciar Drive
            </button>
          </div>
        </div>

        {monthlyUpdateAlbums.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {monthlyUpdateAlbums.slice(0, 4).map((album) => (
              <div
                key={album.id}
                onClick={() => openInspector(album.id)}
                className="flex cursor-pointer items-center gap-3 border-2 border-[#111111] bg-[#F6FAFD] dark:bg-[#22222A] p-2.5 hover:-translate-y-0.5 transition-transform"
              >
                <img
                  src={album.coverUrl}
                  alt={album.title}
                  className="h-14 w-14 shrink-0 border-2 border-[#111111] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-extrabold text-[#111111] dark:text-white">
                    {album.title}
                  </p>
                  <p className="truncate text-xs font-bold text-[#FF408F]">{album.artist}</p>
                  <p className="font-mono text-[10px] text-[#4A5568] dark:text-zinc-400">
                    {album.tracks.length} faixa(s) • {album.year ?? '—'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#111111] bg-[#F6FAFD] dark:bg-[#121318] px-4 py-3 text-xs font-semibold text-[#111111] dark:text-zinc-200">
            <span className="inline-flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#FF408F] shrink-0" />
              {monthlyCollection?.lastSyncedAt && !monthlyCollection.playbackAuthorized
                ? 'Coleção "Atualizações mensais" sincronizada, mas mantida privada até autorização de reprodução no Admin.'
                : 'Nenhuma atualização mensal sincronizada e autorizada ainda. Conecte o Google Drive no Painel Admin para publicar novidades reais.'}
            </span>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="px-3 py-1 bg-[#FFE34D] text-[#111111] font-extrabold border-2 border-[#111111] whitespace-nowrap"
            >
              Configurar no Admin
            </button>
          </div>
        )}
      </section>

      {/* Instant Typo-Tolerant Search + Radio & Shelf Filters */}
      <section className="bg-white dark:bg-[#18181C] p-4 sm:p-5 pop-border pop-shadow space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4A5568] dark:text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) addRecentSearch(query);
              }}
              placeholder="Buscar artista, álbum, gênero ou faixa (tolerante a erros)..."
              className="w-full pl-10 pr-9 py-2.5 text-sm font-medium bg-[#F6FAFD] dark:bg-[#111216] text-[#111111] dark:text-white pop-border focus:outline-none focus:ring-2 focus:ring-[#FF408F]"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5568] hover:text-[#FF408F]"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto">
            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              aria-label="Filtrar por gênero"
              className="px-3 py-2.5 text-xs font-bold bg-[#F6FAFD] dark:bg-[#111216] text-[#111111] dark:text-white pop-border"
            >
              {genres.map((g) => (
                <option key={g} value={g}>
                  Gênero: {g}
                </option>
              ))}
            </select>

            <select
              value={decadeFilter}
              onChange={(e) => setDecadeFilter(e.target.value)}
              aria-label="Filtrar por década"
              className="px-3 py-2.5 text-xs font-bold bg-[#F6FAFD] dark:bg-[#111216] text-[#111111] dark:text-white pop-border"
            >
              {decades.map((d) => (
                <option key={d} value={d}>
                  Década: {d}
                </option>
              ))}
            </select>

            {genreFilter !== 'Todos' && (
              <button
                onClick={() => {
                  void startGenreRadio(genreFilter);
                  toast.success(`Rádio ${genreFilter} iniciada!`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-extrabold bg-[#FF408F] text-white pop-border whitespace-nowrap shrink-0"
              >
                <Radio className="h-3.5 w-3.5" />
                Rádio {genreFilter}
              </button>
            )}

            {decadeFilter !== 'Todas' && (
              <button
                onClick={() => {
                  void startDecadeRadio(decadeFilter);
                  toast.success(`Rádio ${decadeFilter} iniciada!`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-extrabold bg-[#A2D9F7] text-[#111111] pop-border whitespace-nowrap shrink-0"
              >
                <Radio className="h-3.5 w-3.5" />
                Rádio {decadeFilter}
              </button>
            )}
          </div>
        </div>

        {/* Interactive Shelf Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: 'Todas Estantes' },
                { id: 'monthly', label: 'Atualizações Mensais' },
                { id: 'main-drive', label: 'Acervo Principal' },
                { id: 'flashback', label: 'Flashback' },
                { id: 'sertanejo', label: 'Sertanejo Universitário' },
                { id: 'releases', label: 'Lançamentos' },
                { id: 'rare', label: 'Raros' },
                { id: 'Nacional', label: 'Nacional' },
                { id: 'Internacional', label: 'Internacional' },
                { id: 'favorites', label: 'Favoritos' },
                { id: 'most-played', label: 'Mais Ouvidos' },
                { id: 'recent', label: 'Recentes' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setShelfFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-extrabold border-2 transition-colors whitespace-nowrap shrink-0 ${
                  shelfFilter === tab.id
                    ? 'bg-[#111111] text-[#FFE34D] border-[#111111] dark:bg-[#FF408F] dark:text-white dark:border-white'
                    : 'bg-[#F6FAFD] dark:bg-[#222228] text-[#111111] dark:text-zinc-200 border-[#111111]/20 dark:border-white/15 hover:border-[#111111]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {recentSearches.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-[#4A5568] dark:text-zinc-400">
              <span className="font-semibold whitespace-nowrap">Pesquisas:</span>
              {recentSearches.slice(0, 4).map((term) => (
                <button
                  key={term}
                  onClick={() => setQuery(term)}
                  className="font-bold text-[#111111] dark:text-[#A2D9F7] hover:underline whitespace-nowrap"
                >
                  {term}
                </button>
              ))}
              <button
                onClick={clearRecentSearches}
                className="text-[11px] hover:text-[#FF408F] ml-1"
                title="Limpar histórico de buscas"
              >
                Limpar
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Vinyl Record Crates Grid */}
      {filteredAlbums.length === 0 ? (
        <div className="bg-white dark:bg-[#18181C] p-12 text-center pop-border pop-shadow">
          <Disc3 className="h-10 w-10 mx-auto text-[#FF408F]" />
          <h2 className="mt-3 font-display text-xl font-extrabold text-[#111111] dark:text-white">
            Nenhum vinil encontrado nesta estante
          </h2>
          <p className="mt-1 text-sm text-[#4A5568] dark:text-zinc-400">
            {shelfFilter === 'flashback' ||
            shelfFilter === 'sertanejo' ||
            shelfFilter === 'monthly' ||
            shelfFilter === 'main-drive'
              ? 'Esta estante exclusiva exibe arquivos reais sincronizados e autorizados da coleção correspondente no Google Drive.'
              : 'Limpe os filtros ou importe arquivos MP3, WAV, FLAC ou OGG do seu computador.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {(shelfFilter === 'flashback' ||
              shelfFilter === 'sertanejo' ||
              shelfFilter === 'monthly' ||
              shelfFilter === 'main-drive') && (
              <button
                onClick={() => setActiveView('admin')}
                className="px-4 py-2 text-xs font-extrabold bg-[#FF408F] text-white pop-border pop-press"
              >
                Sincronizar / Autorizar no Painel Admin
              </button>
            )}
            <button
              onClick={() => {
                setQuery('');
                setShelfFilter('all');
                setGenreFilter('Todos');
                setDecadeFilter('Todas');
              }}
              className="px-4 py-2 text-xs font-extrabold bg-[#A2D9F7] text-[#111111] pop-border pop-press"
            >
              Mostrar Todo o Acervo
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredAlbums.map((album) => {
            const isFav = favoriteAlbumIds.includes(album.id);
            return (
              <article
                key={album.id}
                className="group bg-white dark:bg-[#18181C] pop-border pop-shadow flex flex-col overflow-hidden transition-transform duration-200 hover:-translate-y-1"
              >
                {/* Album Cover Artwork (Focal Hero) with Peek-Out Vinyl on Hover */}
                <div
                  onClick={() => openInspector(album.id)}
                  className="relative aspect-square w-full cursor-pointer overflow-hidden bg-[#111111] border-b-2 border-[#111111] dark:border-white/20"
                >
                  <img
                    src={album.coverUrl}
                    alt={`Capa do álbum ${album.title}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />

                  {/* Quick Hover Play CTA */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void playAlbum(album.id, 0);
                      toast.success(`Girando "${album.title}" na vitrola!`);
                    }}
                    aria-label={`Tocar ${album.title}`}
                    className="absolute bottom-3 right-3 h-11 w-11 flex items-center justify-center bg-[#FF408F] text-white pop-border pop-shadow-sm pop-press"
                  >
                    <Play className="h-5 w-5 fill-current translate-x-0.5" />
                  </button>

                  {album.isRare && (
                    <span className="absolute top-3 left-3 bg-[#FFE34D] text-[#111111] px-2 py-0.5 text-[10px] font-extrabold pop-border">
                      RARO
                    </span>
                  )}
                </div>

                {/* Clean Editorial Card Body (Zero Pill Sandwich) */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => openInspector(album.id)}
                        className="text-left font-display text-lg font-extrabold text-[#111111] dark:text-white leading-snug hover:text-[#FF408F] transition-colors line-clamp-1"
                      >
                        {album.title}
                      </button>
                      <button
                        onClick={() => toggleFavoriteAlbum(album.id)}
                        aria-label="Favoritar álbum"
                        className="p-1 text-[#111111] dark:text-zinc-300 hover:text-[#FF408F] shrink-0"
                      >
                        <Heart
                          className="h-4 w-4"
                          fill={isFav ? '#FF408F' : 'none'}
                          stroke={isFav ? '#FF408F' : 'currentColor'}
                        />
                      </button>
                    </div>
                    <p className="text-sm font-semibold text-[#FF408F] truncate">{album.artist}</p>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#4A5568] dark:text-zinc-400 truncate">
                      <span>{album.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{album.year ?? '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{album.originScope}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => openInspector(album.id)}
                    className="w-full py-2 text-xs font-extrabold bg-[#F6FAFD] dark:bg-[#23232A] text-[#111111] dark:text-white pop-border hover:bg-[#A2D9F7] hover:text-[#111111] transition-colors whitespace-nowrap"
                  >
                    Retirar da Estante ({album.tracks.length} faixas)
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
