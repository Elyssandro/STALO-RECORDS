import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Film,
  FolderSync,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';
import { staloAudioEngine } from '../audio/audioEngine';
import { DriveAuthExpiredError, fetchAuthorizedDriveMediaUrl } from '../services/googleDriveService';
import { useStaloStore } from '../store/useStaloStore';
import type { VideoClip } from '../types/music';
import { GoogleSignInButton } from './GoogleSignInButton';

function formatTime(sec: number | null | undefined): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const StaloMtvView: React.FC = () => {
  const {
    isDriveConnected,
    isCheckingDriveAuth,
    driveCollections,
    driveVideos,
    driveSyncProgress,
    connectGoogleDrive,
    syncSingleDriveCollection,
    handleDriveSessionExpired,
    setActiveView,
  } = useStaloStore();

  const videoCollections = useMemo(
    () => driveCollections.filter((c) => c.mediaKind === 'video' || c.mediaKind === 'mixed'),
    [driveCollections]
  );

  const authorizedVideoCollectionIds = useMemo(
    () => new Set(videoCollections.filter((c) => c.playbackAuthorized).map((c) => c.id)),
    [videoCollections]
  );

  const authorizedVideos = useMemo(
    () => driveVideos.filter((v) => authorizedVideoCollectionIds.has(v.driveCollectionId)),
    [driveVideos, authorizedVideoCollectionIds]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDecade, setSelectedDecade] = useState<string>('Todas');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [isLoadingStream, setIsLoadingStream] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const decades = useMemo(() => {
    const set = new Set(authorizedVideos.map((v) => v.decade).filter(Boolean));
    return ['Todas', ...Array.from(set).sort()];
  }, [authorizedVideos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return authorizedVideos.filter((v) => {
      if (selectedDecade !== 'Todas' && v.decade !== selectedDecade) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.artist.toLowerCase().includes(q) ||
        v.sourceFolder.toLowerCase().includes(q)
      );
    });
  }, [authorizedVideos, searchQuery, selectedDecade]);

  const activeVideo: VideoClip | null = useMemo(() => {
    if (activeVideoId) {
      const found = authorizedVideos.find((v) => v.id === activeVideoId);
      if (found) return found;
    }
    return filteredVideos[0] ?? null;
  }, [activeVideoId, authorizedVideos, filteredVideos]);

  // Listen to fullscreen state changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Load authorized video stream whenever activeVideo changes
  useEffect(() => {
    if (!activeVideo || !isDriveConnected) {
      setStreamUrl(null);
      setStreamError(null);
      setIsPlaying(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    setIsLoadingStream(true);
    setStreamError(null);
    setCurrentTime(0);
    setDuration(activeVideo.durationSeconds || 0);

    fetchAuthorizedDriveMediaUrl(activeVideo.driveFileId, activeVideo.mimeType, controller.signal)
      .then((url) => {
        if (cancelled) return;
        setStreamUrl(url);
        setIsLoadingStream(false);
      })
      .catch((err) => {
        if (cancelled || controller.signal.aborted) return;
        setIsLoadingStream(false);
        if (err instanceof DriveAuthExpiredError) {
          handleDriveSessionExpired();
        }
        setStreamError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar o videoclipe autorizado do Google Drive.'
        );
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeVideo?.id, isDriveConnected, handleDriveSessionExpired]);

  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [volume, muted, streamUrl]);

  const handleTogglePlay = async () => {
    const el = videoElRef.current;
    if (!el || !streamUrl) return;
    if (el.paused) {
      staloAudioEngine.pause();
      try {
        await el.play();
      } catch {
        toast.error('Clique novamente para autorizar a reprodução do vídeo.');
      }
    } else {
      el.pause();
    }
  };

  const handleStepClip = (delta: number) => {
    if (filteredVideos.length === 0 || !activeVideo) return;
    const idx = filteredVideos.findIndex((v) => v.id === activeVideo.id);
    const nextIdx = (idx + delta + filteredVideos.length) % filteredVideos.length;
    setActiveVideoId(filteredVideos[nextIdx].id);
  };

  const handleToggleFullscreen = async () => {
    const container = playerContainerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast.error('Seu navegador bloqueou o modo tela cheia.');
    }
  };

  const primaryVideoCollection = videoCollections[0];
  const hasSyncedPrivateVideos =
    driveVideos.length > 0 && authorizedVideos.length === 0;

  return (
    <div className="min-h-full pb-28">
      {/* Pop Art TV Studio Header */}
      <section className="relative overflow-hidden border-b-4 border-[#111111] bg-[#FF408F] dark:bg-[#1a1016]">
        <div className="halftone-pink pointer-events-none absolute inset-0 opacity-20" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FFE34D] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#111111] shadow-[3px_3px_0_#111111]">
              <Tv className="h-3.5 w-3.5" />
              CANAL AUDIOVISUAL OFICIAL
            </div>
            <h1 className="font-display text-3xl font-black tracking-tight text-white drop-shadow-[3px_3px_0_#111111] sm:text-5xl">
              STALO MTV
            </h1>
            <p className="mt-1 max-w-2xl text-sm font-semibold text-white/95 sm:text-base">
              Estação exclusiva de videoclipes autorizados do Google Drive com player integrado em tela cheia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isDriveConnected && primaryVideoCollection && (
              <button
                type="button"
                disabled={driveSyncProgress.active}
                onClick={async () => {
                  const res = await syncSingleDriveCollection(primaryVideoCollection.id);
                  if (res.ok) toast.success('Coleção de Videoclipes sincronizada!');
                  else if (res.error) toast.error(res.error);
                }}
                className="inline-flex items-center gap-2 border-2 border-[#111111] bg-[#A2D9F7] px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-[#111111] shadow-[3px_3px_0_#111111] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${driveSyncProgress.active ? 'animate-spin' : ''}`} />
                Sincronizar Videoclipes
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="inline-flex items-center gap-2 border-2 border-[#111111] bg-white px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-[#111111] shadow-[3px_3px_0_#111111] transition-transform hover:-translate-y-0.5"
            >
              <Settings className="h-4 w-4" />
              Gerenciar no Admin
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Gate 1: Not connected to Google Drive */}
        {!isDriveConnected ? (
          <div className="mx-auto max-w-2xl border-4 border-[#111111] bg-white p-6 shadow-[8px_8px_0_#111111] dark:bg-[#19191d] dark:border-white/25 sm:p-8">
            <div className="mb-4 inline-flex items-center gap-2 border-2 border-[#111111] bg-[#A2D9F7] px-3 py-1 text-xs font-black uppercase text-[#111111]">
              <Lock className="h-3.5 w-3.5" />
              CONEXÃO GOOGLE DRIVE NECESSÁRIA
            </div>
            <h2 className="font-display text-2xl font-black text-[#111111] dark:text-white">
              Conecte sua conta Google para transmitir os videoclipes reais
            </h2>
            <p className="mt-2 text-sm text-[#111111]/80 dark:text-white/75">
              O canal STALO MTV lê exclusivamente os arquivos da coleção cadastrada{' '}
              <strong>Videoclipes</strong> no Google Drive API v3, respeitando a privacidade e as autorizações definidas no Painel Administrativo.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <GoogleSignInButton
                disabled={isCheckingDriveAuth}
                onClick={async () => {
                  const ok = await connectGoogleDrive();
                  if (ok) toast.success('Conta Google conectada! Sincronize os Videoclipes no Admin ou aqui.');
                }}
              />
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="border-2 border-[#111111] bg-[#FFE34D] px-4 py-2.5 text-xs font-extrabold uppercase text-[#111111] shadow-[3px_3px_0_#111111]"
              >
                Abrir Painel Admin
              </button>
            </div>
          </div>
        ) : hasSyncedPrivateVideos ? (
          /* Gate 2: Synced real videos, but still private by default */
          <div className="mx-auto max-w-2xl border-4 border-[#111111] bg-white p-6 shadow-[8px_8px_0_#111111] dark:bg-[#19191d] dark:border-white/25 sm:p-8">
            <div className="mb-4 inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FFE34D] px-3 py-1 text-xs font-black uppercase text-[#111111]">
              <Lock className="h-3.5 w-3.5" />
              CATÁLOGO PRIVADO POR PADRÃO
            </div>
            <h2 className="font-display text-2xl font-black text-[#111111] dark:text-white">
              {driveVideos.length} videoclipe(s) encontrado(s) aguardando autorização
            </h2>
            <p className="mt-2 text-sm text-[#111111]/80 dark:text-white/75">
              Por segurança e conformidade de direitos, as coleções do Google Drive permanecem privadas e bloqueadas para reprodução até que você habilite{' '}
              <strong>Autorizar Reprodução</strong> no Painel Administrativo.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FF408F] px-5 py-3 text-sm font-black uppercase text-white shadow-[4px_4px_0_#111111] transition-transform hover:-translate-y-0.5"
              >
                <Settings className="h-4 w-4" />
                Autorizar Coleção de Videoclipes no Admin
              </button>
            </div>
          </div>
        ) : authorizedVideos.length === 0 ? (
          /* Gate 3: Connected, not synced or empty folder */
          <div className="mx-auto max-w-2xl border-4 border-[#111111] bg-white p-6 shadow-[8px_8px_0_#111111] dark:bg-[#19191d] dark:border-white/25 sm:p-8">
            <div className="mb-4 inline-flex items-center gap-2 border-2 border-[#111111] bg-[#A2D9F7] px-3 py-1 text-xs font-black uppercase text-[#111111]">
              <Film className="h-3.5 w-3.5" />
              NENHUM VIDEOCLIPE SINCRONIZADO AINDA
            </div>
            <h2 className="font-display text-2xl font-black text-[#111111] dark:text-white">
              Sincronize a pasta Videoclipes do Google Drive
            </h2>
            <p className="mt-2 text-sm text-[#111111]/80 dark:text-white/75">
              {primaryVideoCollection?.lastSyncedAt
                ? primaryVideoCollection.lastError
                  ? `Último erro de acesso: ${primaryVideoCollection.lastError}`
                  : 'A última sincronização não retornou arquivos de vídeo autorizados nesta pasta.'
                : 'Clique abaixo para ler a pasta Videoclipes cadastrada e depois libere a reprodução no Painel Administrativo.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {primaryVideoCollection && (
                <button
                  type="button"
                  disabled={driveSyncProgress.active}
                  onClick={async () => {
                    const res = await syncSingleDriveCollection(primaryVideoCollection.id);
                    if (res.ok) toast.success('Sincronização de Videoclipes concluída.');
                    else if (res.error) toast.error(res.error);
                  }}
                  className="inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FF408F] px-5 py-3 text-xs font-black uppercase text-white shadow-[4px_4px_0_#111111]"
                >
                  <FolderSync className="h-4 w-4" />
                  Sincronizar Videoclipes Agora
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="border-2 border-[#111111] bg-white px-4 py-3 text-xs font-black uppercase text-[#111111] shadow-[4px_4px_0_#111111]"
              >
                Ver Status no Admin
              </button>
            </div>
          </div>
        ) : (
          /* Real STALO MTV Player + Video Grid */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Video Stage */}
            <div className="lg:col-span-8">
              <div
                ref={playerContainerRef}
                className="overflow-hidden border-4 border-[#111111] bg-[#111111] shadow-[8px_8px_0_#111111] dark:border-white/30"
              >
                {/* Video viewport */}
                <div className="relative aspect-video w-full bg-black">
                  {streamUrl ? (
                    <video
                      ref={videoElRef}
                      src={streamUrl}
                      playsInline
                      className="h-full w-full object-contain"
                      onPlay={() => {
                        staloAudioEngine.pause();
                        setIsPlaying(true);
                      }}
                      onPause={() => setIsPlaying(false)}
                      onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                      onLoadedMetadata={(e) => {
                        if (Number.isFinite(e.currentTarget.duration)) {
                          setDuration(e.currentTarget.duration);
                        }
                      }}
                      onEnded={() => handleStepClip(1)}
                      onError={() =>
                        setStreamError('O navegador não conseguiu decodificar este formato de vídeo.')
                      }
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-white">
                      {isLoadingStream ? (
                        <>
                          <RefreshCw className="mb-3 h-10 w-10 animate-spin text-[#A2D9F7]" />
                          <p className="font-display text-lg font-extrabold">
                            Carregando videoclipe autorizado...
                          </p>
                        </>
                      ) : streamError ? (
                        <>
                          <AlertTriangle className="mb-3 h-10 w-10 text-[#FFE34D]" />
                          <p className="max-w-md text-sm font-semibold text-white/90">{streamError}</p>
                        </>
                      ) : (
                        <p className="text-sm text-white/70">Selecione um videoclipe na lista.</p>
                      )}
                    </div>
                  )}

                  {/* Pop Art corner stamp */}
                  <div className="pointer-events-none absolute left-3 top-3 border-2 border-[#111111] bg-[#FF408F] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-white shadow-[2px_2px_0_#111111]">
                    STALO MTV
                  </div>
                </div>

                {/* Integrated Video Controls */}
                <div className="border-t-4 border-[#111111] bg-[#16161a] p-4 text-white">
                  {/* Seek Bar */}
                  <div className="mb-3 flex items-center gap-3">
                    <span className="font-mono text-xs text-[#A2D9F7]">{formatTime(currentTime)}</span>
                    <input
                      type="range"
                      min={0}
                      max={duration || 1}
                      step={0.5}
                      value={Math.min(currentTime, duration || 1)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (videoElRef.current) videoElRef.current.currentTime = val;
                        setCurrentTime(val);
                      }}
                      aria-label="Linha do tempo do videoclipe"
                      className="h-2 flex-1 cursor-pointer accent-[#FF408F]"
                    />
                    <span className="font-mono text-xs text-white/70">{formatTime(duration)}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleStepClip(-1)}
                        aria-label="Videoclipe anterior"
                        className="border-2 border-white/25 bg-[#232329] p-2 hover:bg-[#A2D9F7] hover:text-[#111111]"
                      >
                        <SkipBack className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        disabled={!streamUrl || isLoadingStream}
                        aria-label={isPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
                        className="inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FF408F] px-4 py-2 text-xs font-black uppercase text-white shadow-[2px_2px_0_#FFE34D] disabled:opacity-50"
                      >
                        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        {isPlaying ? 'Pausar' : 'Play'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStepClip(1)}
                        aria-label="Próximo videoclipe"
                        className="border-2 border-white/25 bg-[#232329] p-2 hover:bg-[#A2D9F7] hover:text-[#111111]"
                      >
                        <SkipForward className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMuted((m) => !m)}
                          aria-label={muted ? 'Ativar som' : 'Silenciar'}
                          className="p-1.5 text-white/80 hover:text-[#A2D9F7]"
                        >
                          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={muted ? 0 : volume}
                          onChange={(e) => {
                            setMuted(false);
                            setVolume(Number(e.target.value));
                          }}
                          aria-label="Volume do vídeo"
                          className="w-20 cursor-pointer accent-[#A2D9F7]"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleToggleFullscreen}
                        className="inline-flex items-center gap-1.5 border-2 border-white/30 bg-[#FFE34D] px-3 py-1.5 text-xs font-black uppercase text-[#111111]"
                      >
                        {isFullscreen ? (
                          <>
                            <Minimize2 className="h-4 w-4" /> Sair
                          </>
                        ) : (
                          <>
                            <Maximize2 className="h-4 w-4" /> Tela Cheia
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Active Video Metadata Card */}
              {activeVideo && (
                <div className="mt-4 border-4 border-[#111111] bg-white p-4 shadow-[6px_6px_0_#111111] dark:border-white/25 dark:bg-[#19191d]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-black text-[#111111] dark:text-white">
                        {activeVideo.title}
                      </h2>
                      <p className="text-sm font-bold text-[#FF408F]">{activeVideo.artist}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-extrabold">
                      <span className="border-2 border-[#111111] bg-[#A2D9F7] px-2 py-0.5 text-[#111111]">
                        {activeVideo.format}
                      </span>
                      {activeVideo.width && activeVideo.height && (
                        <span className="border-2 border-[#111111] bg-[#FFE34D] px-2 py-0.5 text-[#111111]">
                          {activeVideo.width}×{activeVideo.height}
                        </span>
                      )}
                      <span className="border-2 border-[#111111] bg-white px-2 py-0.5 text-[#111111]">
                        {formatSize(activeVideo.fileSizeBytes)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 font-mono text-xs text-[#111111]/65 dark:text-white/60">
                    Pasta: {activeVideo.sourceFolder} • Década: {activeVideo.decade}
                  </p>
                </div>
              )}
            </div>

            {/* Video Catalog Sidebar */}
            <div className="lg:col-span-4">
              <div className="border-4 border-[#111111] bg-white p-4 shadow-[6px_6px_0_#111111] dark:border-white/25 dark:bg-[#19191d]">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-lg font-black uppercase text-[#111111] dark:text-white">
                    Videoclipes ({filteredVideos.length})
                  </h3>
                </div>

                {/* Search & Decade Filter */}
                <div className="mb-3 space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#111111]/50 dark:text-white/50" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filtrar artista ou clipe..."
                      className="w-full border-2 border-[#111111] bg-[#f8fbff] py-2 pl-9 pr-3 text-xs font-semibold text-[#111111] focus:outline-none dark:border-white/25 dark:bg-[#111114] dark:text-white"
                    />
                  </div>
                  {decades.length > 2 && (
                    <div className="flex flex-wrap gap-1.5">
                      {decades.map((dec) => (
                        <button
                          key={dec}
                          type="button"
                          onClick={() => setSelectedDecade(dec)}
                          className={`border-2 border-[#111111] px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                            selectedDecade === dec
                              ? 'bg-[#FF408F] text-white'
                              : 'bg-white text-[#111111] dark:bg-[#232329] dark:text-white'
                          }`}
                        >
                          {dec}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Real Clip List */}
                <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                  {filteredVideos.map((clip) => {
                    const selected = activeVideo?.id === clip.id;
                    return (
                      <button
                        key={clip.id}
                        type="button"
                        onClick={() => setActiveVideoId(clip.id)}
                        className={`flex w-full items-center gap-3 border-2 border-[#111111] p-2.5 text-left transition-transform hover:-translate-y-0.5 ${
                          selected
                            ? 'bg-[#A2D9F7] text-[#111111] shadow-[3px_3px_0_#111111]'
                            : 'bg-white text-[#111111] dark:border-white/20 dark:bg-[#232329] dark:text-white'
                        }`}
                      >
                        <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden border-2 border-[#111111] bg-[#111111]">
                          {clip.thumbnailUrl ? (
                            <img
                              src={clip.thumbnailUrl}
                              alt={clip.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Film className="h-5 w-5 text-[#FF408F]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-black">{clip.title}</p>
                          <p className="truncate text-[11px] font-semibold opacity-75">{clip.artist}</p>
                          <p className="font-mono text-[10px] opacity-65">
                            {clip.format} • {clip.durationSeconds ? formatTime(clip.durationSeconds) : '—'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
