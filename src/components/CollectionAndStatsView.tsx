import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  Database,
  Disc3,
  Download,
  Heart,
  ListMusic,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { importLocalAudioFiles, STORAGE_PROVIDERS } from '../providers/storageProviders';
import {
  findAlbumById,
  findTrackById,
  getAllTracks,
  useStaloStore,
} from '../store/useStaloStore';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const CollectionAndStatsView: React.FC = () => {
  const albums = useStaloStore((s) => s.albums);
  const favoriteTrackIds = useStaloStore((s) => s.favoriteTrackIds);
  const playlists = useStaloStore((s) => s.playlists);
  const history = useStaloStore((s) => s.history);
  const playCounts = useStaloStore((s) => s.playCounts);

  const playTrack = useStaloStore((s) => s.playTrack);
  const openInspector = useStaloStore((s) => s.openInspector);
  const toggleFavoriteTrack = useStaloStore((s) => s.toggleFavoriteTrack);
  const createPlaylist = useStaloStore((s) => s.createPlaylist);
  const deletePlaylist = useStaloStore((s) => s.deletePlaylist);
  const removeTrackFromPlaylist = useStaloStore((s) => s.removeTrackFromPlaylist);
  const addImportedAlbum = useStaloStore((s) => s.addImportedAlbum);

  const [activeTab, setActiveTab] = useState<'favorites' | 'playlists' | 'history' | 'stats' | 'providers'>('favorites');
  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');
  const [customAlbumTitle, setCustomAlbumTitle] = useState('');
  const [customGenre, setCustomGenre] = useState('Acervo Local');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allTracks = useMemo(() => getAllTracks(albums), [albums]);

  const favoriteTracks = useMemo(
    () =>
      favoriteTrackIds
        .map((id) => findTrackById(albums, id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [albums, favoriteTrackIds]
  );

  const topTracks = useMemo(
    () =>
      [...allTracks]
        .map((t) => ({ track: t, plays: playCounts[t.id] || 0 }))
        .filter((x) => x.plays > 0)
        .sort((a, b) => b.plays - a.plays)
        .slice(0, 6),
    [allTracks, playCounts]
  );

  const topArtists = useMemo(() => {
    const counts = new Map<string, number>();
    for (const track of allTracks) {
      const p = playCounts[track.id] || 0;
      if (p > 0) counts.set(track.artist, (counts.get(track.artist) || 0) + p);
    }
    return Array.from(counts.entries())
      .map(([artist, plays]) => ({ artist, plays }))
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 5);
  }, [allTracks, playCounts]);

  const totalPlays = useMemo(
    () => Object.values(playCounts).reduce((acc, v) => acc + v, 0),
    [playCounts]
  );

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) {
      toast.error('Digite um nome para a playlist.');
      return;
    }
    const created = createPlaylist(newPlName, newPlDesc);
    toast.success(`Playlist "${created.name}" criada!`);
    setNewPlName('');
    setNewPlDesc('');
  };

  const handleExportCatalog = (format: 'json' | 'csv') => {
    const rows = allTracks.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.albumTitle,
      genre: t.genre,
      year: t.year,
      duration_sec: t.duration,
      format: t.format,
      origin: t.origin,
      plays: playCounts[t.id] || 0,
    }));

    let content: string;
    let mime: string;
    if (format === 'json') {
      content = JSON.stringify({ exportedAt: new Date().toISOString(), tracks: rows }, null, 2);
      mime = 'application/json';
    } else {
      const headers = Object.keys(rows[0] || {});
      const csvLines = [
        headers.join(','),
        ...rows.map((r) =>
          headers
            .map((h) => `"${String(r[h as keyof typeof r] ?? '').replace(/"/g, '""')}"`)
            .join(',')
        ),
      ];
      content = csvLines.join('\n');
      mime = 'text/csv;charset=utf-8';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stalo-records-catalog.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Catálogo exportado em ${format.toUpperCase()}!`);
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const res = await importLocalAudioFiles(files, {
      albumTitle: customAlbumTitle || undefined,
      genre: customGenre || undefined,
    });
    if (res.rejected.length > 0) {
      res.rejected.forEach((r) => toast.error(`${r.fileName}: ${r.reason}`));
    }
    if (res.createdAlbum) {
      addImportedAlbum(res.createdAlbum);
      toast.success(`Disco "${res.createdAlbum.title}" adicionado à estante!`);
      setCustomAlbumTitle('');
      openInspector(res.createdAlbum.id);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="mx-auto max-w-[1380px] px-4 sm:px-6 py-6 pb-28 space-y-6">
      {/* Header Banner */}
      <section className="bg-[#FF408F] text-white p-6 sm:p-7 pop-border pop-shadow halftone-dots flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
            Minha Coleção & Estúdio
          </h1>
          <p className="mt-1 text-sm text-white/90">
            {favoriteTracks.length} favoritos · {playlists.length} playlists · {totalPlays} reproduções registradas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleExportCatalog('json')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-white text-[#111111] pop-border pop-press whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar JSON
          </button>
          <button
            onClick={() => handleExportCatalog('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[#FFE34D] text-[#111111] pop-border pop-press whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'favorites', label: 'Favoritos', icon: Heart },
            { id: 'playlists', label: 'Playlists', icon: ListMusic },
            { id: 'history', label: 'Continuar Ouvindo', icon: Clock },
            { id: 'stats', label: 'Retrospectiva & Stats', icon: BarChart3 },
            { id: 'providers', label: 'Upload & Provedores', icon: Database },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold pop-border whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#A2D9F7] text-[#111111] pop-shadow-sm'
                  : 'bg-white dark:bg-[#18181C] text-[#111111] dark:text-zinc-200 hover:bg-[#FFE34D] hover:text-[#111111]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'favorites' && (
        <section className="bg-white dark:bg-[#18181C] p-5 pop-border pop-shadow space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold text-[#111111] dark:text-white">
              Faixas Favoritas
            </h2>
            {favoriteTracks.length > 0 && (
              <button
                onClick={() =>
                  void playTrack(
                    favoriteTracks[0].id,
                    favoriteTracks.map((t) => t.id),
                    'Meus Favoritos'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[#FF408F] text-white pop-border pop-press whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Tocar Favoritos
              </button>
            )}
          </div>

          {favoriteTracks.length === 0 ? (
            <p className="text-sm text-[#4A5568] dark:text-zinc-400 py-8 text-center">
              Nenhuma faixa favoritada ainda. Clique no coração em qualquer disco das estantes.
            </p>
          ) : (
            <div className="divide-y divide-[#111111]/10 dark:divide-white/10">
              {favoriteTracks.map((track) => (
                <div key={track.id} className="py-3 flex items-center justify-between gap-3">
                  <button
                    onClick={() =>
                      void playTrack(
                        track.id,
                        favoriteTracks.map((t) => t.id),
                        'Meus Favoritos'
                      )
                    }
                    className="flex items-center gap-3 flex-1 min-w-0 text-left group"
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.albumTitle}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 pop-border object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#111111] dark:text-white group-hover:text-[#FF408F] truncate">
                        {track.title}
                      </div>
                      <div className="text-xs text-[#4A5568] dark:text-zinc-400 truncate">
                        {track.artist} · {track.albumTitle} · {track.genre}
                      </div>
                    </div>
                  </button>
                  <span className="text-xs font-mono-tabular font-bold text-[#4A5568] dark:text-zinc-300">
                    {formatTime(track.duration)}
                  </span>
                  <button
                    onClick={() => toggleFavoriteTrack(track.id)}
                    className="p-2 text-[#FF408F]"
                    title="Remover dos favoritos"
                  >
                    <Heart className="h-4 w-4 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'playlists' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Create Playlist Form */}
          <form
            onSubmit={handleCreatePlaylist}
            className="lg:col-span-4 bg-white dark:bg-[#18181C] p-5 pop-border pop-shadow space-y-3 self-start"
          >
            <h2 className="font-display text-lg font-extrabold text-[#111111] dark:text-white">
              Nova Playlist
            </h2>
            <div>
              <label className="block text-xs font-bold mb-1">Nome</label>
              <input
                type="text"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                placeholder="Ex: Vinis de Domingo"
                className="w-full px-3 py-2 text-sm bg-[#F6FAFD] dark:bg-[#111216] pop-border"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Descrição</label>
              <textarea
                rows={2}
                value={newPlDesc}
                onChange={(e) => setNewPlDesc(e.target.value)}
                placeholder="Clima, gênero ou seleção..."
                className="w-full px-3 py-2 text-sm bg-[#F6FAFD] dark:bg-[#111216] pop-border"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-extrabold bg-[#FFE34D] text-[#111111] pop-border pop-shadow-sm pop-press"
            >
              <Plus className="h-4 w-4" />
              Criar Playlist
            </button>
          </form>

          {/* Playlists Grid */}
          <div className="lg:col-span-8 space-y-4">
            {playlists.map((pl) => {
              const tracks = pl.trackIds
                .map((id) => findTrackById(albums, id))
                .filter((t): t is NonNullable<typeof t> => Boolean(t));
              return (
                <div key={pl.id} className="bg-white dark:bg-[#18181C] pop-border pop-shadow overflow-hidden">
                  <div
                    style={{ backgroundColor: pl.accentColor }}
                    className="px-5 py-3 border-b-2 border-[#111111] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-extrabold text-[#111111] truncate">
                        {pl.name}
                      </h3>
                      <p className="text-xs font-semibold text-[#111111]/80 truncate">
                        {pl.description} · {tracks.length} faixa(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {tracks.length > 0 && (
                        <button
                          onClick={() =>
                            void playTrack(
                              tracks[0].id,
                              tracks.map((t) => t.id),
                              pl.name
                            )
                          }
                          className="px-3 py-1.5 text-xs font-extrabold bg-[#111111] text-white pop-press whitespace-nowrap"
                        >
                          Tocar
                        </button>
                      )}
                      <button
                        onClick={() => {
                          deletePlaylist(pl.id);
                          toast.info(`Playlist "${pl.name}" removida.`);
                        }}
                        className="p-1.5 bg-white text-[#111111] border-2 border-[#111111]"
                        title="Excluir playlist"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-4 space-y-2">
                    {tracks.length === 0 ? (
                      <p className="text-xs text-[#4A5568] dark:text-zinc-400">
                        Abra qualquer disco no Inspetor de Vinil e clique em "+" para adicionar faixas.
                      </p>
                    ) : (
                      tracks.map((t) => (
                        <div key={t.id} className="flex items-center justify-between gap-2 text-xs">
                          <button
                            onClick={() =>
                              void playTrack(
                                t.id,
                                tracks.map((x) => x.id),
                                pl.name
                              )
                            }
                            className="font-bold hover:text-[#FF408F] truncate text-left"
                          >
                            {t.title} — <span className="opacity-70">{t.artist}</span>
                          </button>
                          <button
                            onClick={() => removeTrackFromPlaylist(pl.id, t.id)}
                            className="text-[#4A5568] hover:text-[#FF408F]"
                            title="Remover faixa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <section className="bg-white dark:bg-[#18181C] p-5 pop-border pop-shadow">
          <h2 className="font-display text-xl font-extrabold text-[#111111] dark:text-white mb-4">
            Continuar Ouvindo & Histórico Recente
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-[#4A5568] dark:text-zinc-400 py-8 text-center">
              Nenhuma faixa reproduzida ainda nesta sessão. Coloque um vinil na vitrola!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {history.slice(0, 12).map((entry) => {
                const track = findTrackById(albums, entry.trackId);
                const album = findAlbumById(albums, entry.albumId);
                if (!track) return null;
                return (
                  <div
                    key={entry.id}
                    className="flex items-center gap-3 p-3 bg-[#F6FAFD] dark:bg-[#222228] pop-border"
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.albumTitle}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 pop-border object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <button
                        onClick={() => void playTrack(track.id)}
                        className="text-sm font-extrabold text-[#111111] dark:text-white hover:text-[#FF408F] truncate block w-full text-left"
                      >
                        {track.title}
                      </button>
                      <div className="text-xs text-[#4A5568] dark:text-zinc-400 truncate">
                        {track.artist}
                      </div>
                      {album && (
                        <button
                          onClick={() => openInspector(album.id)}
                          className="text-[11px] font-bold text-[#FF408F] hover:underline mt-0.5"
                        >
                          Ver disco
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'stats' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-[#18181C] p-5 pop-border pop-shadow space-y-4">
            <h2 className="font-display text-xl font-extrabold text-[#111111] dark:text-white">
              Ranking de Músicas Mais Ouvidas
            </h2>
            <div className="space-y-3">
              {topTracks.map((item, i) => {
                const maxPlays = topTracks[0]?.plays || 1;
                const widthPct = Math.max(12, Math.round((item.plays / maxPlays) * 100));
                return (
                  <div key={item.track.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="truncate">
                        {i + 1}. {item.track.title} — {item.track.artist}
                      </span>
                      <span className="font-mono-tabular shrink-0 ml-2">{item.plays} plays</span>
                    </div>
                    <div className="h-4 w-full bg-[#F6FAFD] dark:bg-[#24242A] border-2 border-[#111111]">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className={`h-full ${i % 2 === 0 ? 'bg-[#FF408F]' : 'bg-[#A2D9F7]'}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white dark:bg-[#18181C] p-5 pop-border pop-shadow space-y-4">
            <h2 className="font-display text-xl font-extrabold text-[#111111] dark:text-white">
              Retrospectiva — Artistas em Alta
            </h2>
            <div className="space-y-3">
              {topArtists.map((item, i) => (
                <div
                  key={item.artist}
                  className="flex items-center justify-between p-3 bg-[#F6FAFD] dark:bg-[#222228] pop-border"
                >
                  <div className="flex items-center gap-3">
                    <span className="h-7 w-7 flex items-center justify-center bg-[#FFE34D] text-[#111111] font-mono-tabular text-xs font-extrabold border-2 border-[#111111]">
                      #{i + 1}
                    </span>
                    <span className="text-sm font-extrabold">{item.artist}</span>
                  </div>
                  <span className="text-xs font-mono-tabular font-bold text-[#FF408F]">
                    {item.plays} execuções
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'providers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Real Local Audio Importer */}
          <section className="lg:col-span-5 bg-[#A2D9F7] dark:bg-[#19202D] p-5 pop-border pop-shadow space-y-4">
            <h2 className="font-display text-xl font-extrabold text-[#111111] dark:text-white">
              Importar Áudio Local para a Estante
            </h2>
            <p className="text-xs font-medium text-[#111111]/80 dark:text-zinc-300">
              Suporta MP3, WAV, M4A, AAC, OGG e FLAC compatíveis com seu navegador. Faixas sem capa recebem capa Pop Art procedural exclusiva.
            </p>
            <div className="space-y-2.5">
              <input
                type="text"
                value={customAlbumTitle}
                onChange={(e) => setCustomAlbumTitle(e.target.value)}
                placeholder="Nome do disco / coletânea (opcional)"
                className="w-full px-3 py-2 text-xs font-semibold bg-white dark:bg-[#111216] text-[#111111] dark:text-white pop-border"
              />
              <input
                type="text"
                value={customGenre}
                onChange={(e) => setCustomGenre(e.target.value)}
                placeholder="Gênero musical"
                className="w-full px-3 py-2 text-xs font-semibold bg-white dark:bg-[#111216] text-[#111111] dark:text-white pop-border"
              />
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*"
              multiple
              className="hidden"
              onChange={(e) => void handleUpload(e.target.files)}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 text-xs font-extrabold bg-[#FF408F] text-white pop-border pop-shadow-sm pop-press"
            >
              <Upload className="h-4 w-4" />
              Selecionar Arquivos de Áudio
            </button>
          </section>

          {/* Extensible Storage Providers Architecture (honest status, zero fake APIs) */}
          <section className="lg:col-span-7 bg-white dark:bg-[#18181C] p-5 pop-border pop-shadow space-y-3">
            <h2 className="font-display text-xl font-extrabold text-[#111111] dark:text-white">
              Arquitetura de Provedores de Armazenamento
            </h2>
            <p className="text-xs text-[#4A5568] dark:text-zinc-400">
              O STALO RECORDS utiliza uma camada modular de provedores. As migrations SQL de 17 tabelas para Supabase/PostgreSQL já estão incluídas no projeto; integrações externas de nuvem serão ativadas na Fase 2 mediante credenciais reais.
            </p>
            <div className="space-y-2.5 pt-1">
              {STORAGE_PROVIDERS.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 bg-[#F6FAFD] dark:bg-[#222228] pop-border flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-extrabold text-[#111111] dark:text-white flex items-center gap-2">
                      <Disc3 className="h-4 w-4 text-[#FF408F] shrink-0" />
                      {p.label}
                    </div>
                    <p className="mt-1 text-xs text-[#4A5568] dark:text-zinc-400">{p.description}</p>
                  </div>
                  <span
                    className={`px-2 py-1 text-[10px] font-extrabold border-2 border-[#111111] whitespace-nowrap shrink-0 ${
                      p.status === 'active'
                        ? 'bg-[#FFE34D] text-[#111111]'
                        : 'bg-white dark:bg-[#141418] text-[#4A5568] dark:text-zinc-300'
                    }`}
                  >
                    {p.status === 'active' ? 'Ativo' : 'Fase 2 (Pendente)'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
