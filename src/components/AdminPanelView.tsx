import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CopyCheck,
  ExternalLink,
  FolderPlus,
  FolderSync,
  Globe,
  HardDrive,
  Lock,
  LogOut,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Tv,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { INITIAL_DRIVE_COLLECTIONS, useStaloStore } from '../store/useStaloStore';
import type {
  DriveCollectionAvailability,
  DriveCollectionMediaKind,
  OriginScope,
  ShelfCategory,
} from '../types/music';
import { GoogleSignInButton } from './GoogleSignInButton';

const DEFAULT_COLLECTION_IDS = new Set(INITIAL_DRIVE_COLLECTIONS.map((c) => c.id));

const SHELF_OPTIONS: ShelfCategory[] = [
  'Acervo Principal',
  'Atualizações Mensais',
  'Flashback',
  'Sertanejo Universitário',
  'STALO MTV',
  'Lançamentos',
  'Pop Art & Synth',
  'Groove Brasileiro',
  'Rock & Indie',
  'Raros & Edições Limitadas',
];

function availabilityBadge(status: DriveCollectionAvailability): { label: string; classes: string } {
  switch (status) {
    case 'available':
      return { label: 'Disponível', classes: 'bg-[#A2D9F7] text-[#111111]' };
    case 'syncing':
      return { label: 'Sincronizando...', classes: 'bg-[#FFE34D] text-[#111111]' };
    case 'partial-error':
      return { label: 'Parcial com avisos', classes: 'bg-[#FFE34D] text-[#111111]' };
    case 'access-error':
      return { label: 'Erro de acesso', classes: 'bg-[#FF408F] text-white' };
    case 'empty':
      return { label: 'Pasta vazia', classes: 'bg-white text-[#111111]' };
    default:
      return { label: 'Não sincronizada', classes: 'bg-white text-[#111111]' };
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Nunca sincronizada';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AdminPanelView: React.FC = () => {
  const {
    driveUser,
    isDriveConnected,
    isCheckingDriveAuth,
    driveAuthError,
    driveCollections,
    driveAlbums,
    driveVideos,
    driveErrors,
    driveDuplicates,
    driveSyncProgress,
    connectGoogleDrive,
    disconnectGoogleDrive,
    addDriveCollection,
    removeDriveCollection,
    updateDriveCollection,
    syncSingleDriveCollection,
    syncAllDriveCollections,
    cancelDriveSync,
    clearDriveErrors,
    setActiveView,
  } = useStaloStore();

  const [activeTab, setActiveTab] = useState<'collections' | 'add' | 'duplicates' | 'errors'>('collections');

  // New folder registration form
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newMediaKind, setNewMediaKind] = useState<DriveCollectionMediaKind>('audio');
  const [newShelf, setNewShelf] = useState<ShelfCategory>('Acervo Principal');
  const [newGenre, setNewGenre] = useState('');
  const [newOriginScope, setNewOriginScope] = useState<OriginScope>('Nacional');
  const [newAccent, setNewAccent] = useState('#A2D9F7');
  const [newLicenseNote, setNewLicenseNote] = useState('');

  const totalDriveTracks = useMemo(
    () => driveAlbums.reduce((acc, a) => acc + a.tracks.length, 0),
    [driveAlbums]
  );

  const handleAddCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addDriveCollection({
      name: newName,
      folderUrlOrId: newUrl,
      mediaKind: newMediaKind,
      targetShelf: newMediaKind === 'video' ? 'STALO MTV' : newShelf,
      defaultGenre: newGenre || newName,
      originScope: newOriginScope,
      accentColor: newAccent,
      licenseNote: newLicenseNote,
    });

    if (!res.ok) {
      toast.error(res.error || 'Verifique os dados informados.');
      return;
    }

    toast.success(`Coleção "${res.collection?.name}" cadastrada (privada por padrão).`);
    setNewName('');
    setNewUrl('');
    setNewGenre('');
    setNewLicenseNote('');
    setActiveTab('collections');
  };

  return (
    <div className="min-h-full pb-28">
      {/* Pop Art Header */}
      <section className="relative overflow-hidden border-b-4 border-[#111111] bg-[#A2D9F7] dark:bg-[#111924]">
        <div className="halftone-blue pointer-events-none absolute inset-0 opacity-25" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FFE34D] px-3 py-1 text-xs font-black uppercase tracking-wider text-[#111111] shadow-[3px_3px_0_#111111]">
              <ShieldCheck className="h-3.5 w-3.5" />
              PAINEL ADMINISTRATIVO • GOOGLE DRIVE API V3
            </div>
            <h1 className="font-display text-3xl font-black tracking-tight text-[#111111] dark:text-white sm:text-4xl">
              GESTÃO DE COLEÇÕES E AUTORIZAÇÕES
            </h1>
            <p className="mt-1 max-w-2xl text-sm font-semibold text-[#111111]/80 dark:text-white/80">
              Conecte sua conta Google autorizada, sincronize as 5 coleções oficiais ou novas pastas, detecte duplicidades e controle a liberação de cada estante.
            </p>
          </div>

          {/* Real Google Auth Control */}
          <div className="flex flex-wrap items-center gap-3">
            {isDriveConnected && driveUser ? (
              <div className="flex flex-wrap items-center gap-3 border-3 border-[#111111] bg-white px-3.5 py-2 shadow-[4px_4px_0_#111111] dark:bg-[#1c1c22] dark:text-white">
                {driveUser.photoURL ? (
                  <img
                    src={driveUser.photoURL}
                    alt={driveUser.displayName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full border-2 border-[#111111]"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#111111] bg-[#FF408F] text-xs font-black text-white">
                    {driveUser.displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-black">{driveUser.displayName}</p>
                  <p className="truncate font-mono text-[11px] opacity-70">{driveUser.email}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await disconnectGoogleDrive();
                    toast.info('Sessão Google Drive encerrada com segurança.');
                  }}
                  className="inline-flex items-center gap-1.5 border-2 border-[#111111] bg-[#FF408F] px-2.5 py-1.5 text-[11px] font-black uppercase text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                disabled={isCheckingDriveAuth}
                onClick={async () => {
                  const ok = await connectGoogleDrive();
                  if (ok) toast.success('Conectado ao Google Drive API v3 com sucesso!');
                }}
              />
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Honest Auth Error Banner */}
        {driveAuthError && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-4 border-[#111111] bg-[#FF408F] p-4 text-white shadow-[5px_5px_0_#111111]">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#FFE34D]" />
              <p className="text-sm font-bold">{driveAuthError}</p>
            </div>
            <GoogleSignInButton
              label="Reconectar Google"
              onClick={async () => {
                const ok = await connectGoogleDrive();
                if (ok) toast.success('Sessão Google Drive renovada!');
              }}
            />
          </div>
        )}

        {/* Privacy-by-Default Governance Notice */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-3 border-[#111111] bg-[#FFE34D] px-4 py-3 text-[#111111] shadow-[4px_4px_0_#111111]">
          <div className="flex items-center gap-2.5 text-xs font-extrabold sm:text-sm">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Catálogo privado por padrão: nenhuma coleção sincronizada do Google Drive é reproduzida ou exibida nas estantes até você ativar{' '}
              <span className="underline">Autorizar Reprodução</span>.
            </span>
          </div>
          {isDriveConnected && (
            <button
              type="button"
              disabled={driveSyncProgress.active}
              onClick={() => void syncAllDriveCollections()}
              className="inline-flex items-center gap-2 border-2 border-[#111111] bg-white px-3.5 py-1.5 text-xs font-black uppercase text-[#111111] shadow-[2px_2px_0_#111111] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            >
              <FolderSync className={`h-4 w-4 ${driveSyncProgress.active ? 'animate-spin' : ''}`} />
              Sincronizar Todas ({driveCollections.length})
            </button>
          )}
        </div>

        {/* Live Sync Progress Bar */}
        {driveSyncProgress.active && (
          <div className="mb-6 border-4 border-[#111111] bg-white p-4 shadow-[6px_6px_0_#111111] dark:border-white/25 dark:bg-[#19191d]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <RefreshCw className="h-5 w-5 animate-spin text-[#FF408F]" />
                <div>
                  <p className="font-display text-sm font-black uppercase text-[#111111] dark:text-white">
                    Sincronizando: {driveSyncProgress.collectionName}
                  </p>
                  <p className="font-mono text-xs text-[#111111]/70 dark:text-white/70">
                    {driveSyncProgress.currentPath}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex gap-3 font-mono text-xs font-bold text-[#111111] dark:text-white">
                  <span>Pastas: {driveSyncProgress.foldersScanned}</span>
                  <span>Áudios: {driveSyncProgress.audioFound}</span>
                  <span>Vídeos: {driveSyncProgress.videoFound}</span>
                </div>
                <button
                  type="button"
                  onClick={cancelDriveSync}
                  className="inline-flex items-center gap-1.5 border-2 border-[#111111] bg-[#FF408F] px-3 py-1.5 text-xs font-black uppercase text-white"
                >
                  <PauseCircle className="h-4 w-4" />
                  Pausar
                </button>
              </div>
            </div>
            <div className="mt-3 h-3 w-full overflow-hidden border-2 border-[#111111] bg-[#eef7fc] dark:bg-[#232329]">
              <div className="h-full w-2/3 animate-pulse bg-[#FF408F]" />
            </div>
          </div>
        )}

        {/* Honest KPI Strip (Real Numbers Only) */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Coleções Drive', value: driveCollections.length, bg: 'bg-[#A2D9F7]' },
            { label: 'Álbuns Drive', value: driveAlbums.length, bg: 'bg-white' },
            { label: 'Faixas Áudio', value: totalDriveTracks, bg: 'bg-white' },
            { label: 'STALO MTV', value: driveVideos.length, bg: 'bg-[#FF408F] text-white' },
            { label: 'Duplicidades', value: driveDuplicates.length, bg: 'bg-[#FFE34D]' },
            { label: 'Erros Acesso', value: driveErrors.length, bg: driveErrors.length > 0 ? 'bg-[#FF408F] text-white' : 'bg-white' },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`border-3 border-[#111111] p-3.5 shadow-[4px_4px_0_#111111] ${stat.bg} ${
                stat.bg.includes('text-white') ? '' : 'text-[#111111]'
              }`}
            >
              <p className="text-[11px] font-extrabold uppercase tracking-wider opacity-80">
                {stat.label}
              </p>
              <p className="mt-1 font-display text-2xl font-black">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2 border-b-4 border-[#111111] pb-3 dark:border-white/25">
          {[
            { id: 'collections' as const, label: `Coleções (${driveCollections.length})`, icon: HardDrive },
            { id: 'add' as const, label: 'Cadastrar Nova Pasta', icon: FolderPlus },
            { id: 'duplicates' as const, label: `Duplicidades (${driveDuplicates.length})`, icon: CopyCheck },
            { id: 'errors' as const, label: `Erros & Acesso (${driveErrors.length})`, icon: AlertTriangle },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border-2 border-[#111111] px-4 py-2 text-xs font-black uppercase tracking-wider transition-transform ${
                  active
                    ? 'bg-[#FF408F] text-white shadow-[3px_3px_0_#111111]'
                    : 'bg-white text-[#111111] hover:-translate-y-0.5 dark:border-white/25 dark:bg-[#1f1f25] dark:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Independent Collection Management */}
        {activeTab === 'collections' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {driveCollections.map((col) => {
              const badge = availabilityBadge(col.availability);
              const isCustom = !DEFAULT_COLLECTION_IDS.has(col.id);
              const isThisSyncing =
                driveSyncProgress.active && driveSyncProgress.collectionId === col.id;

              return (
                <div
                  key={col.id}
                  className="flex flex-col justify-between border-4 border-[#111111] bg-white p-5 shadow-[6px_6px_0_#111111] dark:border-white/25 dark:bg-[#19191d]"
                >
                  <div>
                    {/* Top Row */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-block h-3.5 w-3.5 border-2 border-[#111111]"
                            style={{ backgroundColor: col.accentColor }}
                          />
                          <h2 className="font-display text-xl font-black text-[#111111] dark:text-white">
                            {col.name}
                          </h2>
                          <span
                            className={`border-2 border-[#111111] px-2 py-0.5 text-[10px] font-black uppercase ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-bold text-[#111111]/70 dark:text-white/70">
                          Estante: <span className="text-[#FF408F]">{col.targetShelf}</span> • Tipo:{' '}
                          {col.mediaKind === 'video' ? 'Videoclipes (STALO MTV)' : col.mediaKind === 'mixed' ? 'Áudio + Vídeo' : 'Áudio'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <a
                          href={col.folderUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir pasta no Google Drive"
                          className="inline-flex items-center gap-1 border-2 border-[#111111] bg-[#f4f8fc] px-2 py-1 text-[11px] font-bold text-[#111111] hover:bg-[#A2D9F7]"
                        >
                          Drive <ExternalLink className="h-3 w-3" />
                        </a>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => {
                              removeDriveCollection(col.id);
                              toast.info(`Coleção "${col.name}" removida.`);
                            }}
                            title="Remover coleção personalizada"
                            className="border-2 border-[#111111] bg-white p-1.5 text-[#FF408F] hover:bg-[#FF408F] hover:text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Folder ID & Last Sync Info */}
                    <div className="mt-3 border-2 border-[#111111] bg-[#f7fbff] p-3 font-mono text-[11px] text-[#111111] dark:border-white/20 dark:bg-[#111116] dark:text-white/85">
                      <p className="truncate">
                        <strong>Folder ID:</strong> {col.folderId}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#FF408F]" />
                        Última sincronização: {formatDateTime(col.lastSyncedAt)}
                      </p>
                      {col.lastSyncSummary && (
                        <p className="mt-1 text-[11px] font-bold">
                          Pastas: {col.lastSyncSummary.foldersScanned} • Áudio:{' '}
                          {col.lastSyncSummary.audioCount} • Vídeo: {col.lastSyncSummary.videoCount} •
                          Ignorados: {col.lastSyncSummary.skippedCount} • Erros:{' '}
                          {col.lastSyncSummary.errorCount}
                        </p>
                      )}
                      {col.lastError && (
                        <p className="mt-1.5 font-sans text-xs font-bold text-[#FF408F]">
                          Erro: {col.lastError}
                        </p>
                      )}
                    </div>

                    {/* Privacy & Authorization Toggles */}
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !col.playbackAuthorized;
                          updateDriveCollection(col.id, { playbackAuthorized: next });
                          toast.success(
                            next
                              ? `Reprodução autorizada para "${col.name}".`
                              : `Reprodução bloqueada para "${col.name}".`
                          );
                        }}
                        className={`flex items-center justify-between border-2 border-[#111111] px-3 py-2 text-xs font-black uppercase ${
                          col.playbackAuthorized
                            ? 'bg-[#A2D9F7] text-[#111111]'
                            : 'bg-white text-[#111111] dark:bg-[#232329] dark:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {col.playbackAuthorized ? (
                            <PlayCircle className="h-4 w-4" />
                          ) : (
                            <Lock className="h-4 w-4" />
                          )}
                          Reprodução
                        </span>
                        <span>{col.playbackAuthorized ? 'Autorizada' : 'Bloqueada'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = !col.isPublic;
                          updateDriveCollection(col.id, { isPublic: next });
                          toast.info(
                            next
                              ? `"${col.name}" marcada como pública (sujeita às licenças).`
                              : `"${col.name}" mantida como privada.`
                          );
                        }}
                        className={`flex items-center justify-between border-2 border-[#111111] px-3 py-2 text-xs font-black uppercase ${
                          col.isPublic
                            ? 'bg-[#FFE34D] text-[#111111]'
                            : 'bg-white text-[#111111] dark:bg-[#232329] dark:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {col.isPublic ? <Globe className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                          Visibilidade
                        </span>
                        <span>{col.isPublic ? 'Pública' : 'Privada'}</span>
                      </button>
                    </div>

                    {/* Auto-Sync Row */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-2 border-[#111111]/20 px-3 py-2 text-xs dark:border-white/15">
                      <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-[#111111] dark:text-white">
                        <input
                          type="checkbox"
                          checked={col.autoSyncEnabled}
                          onChange={(e) =>
                            updateDriveCollection(col.id, { autoSyncEnabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#FF408F]"
                        />
                        Auto-Sync periódico
                      </label>
                      <select
                        value={col.autoSyncIntervalMinutes}
                        onChange={(e) =>
                          updateDriveCollection(col.id, {
                            autoSyncIntervalMinutes: Number(e.target.value),
                          })
                        }
                        aria-label={`Intervalo de auto-sync de ${col.name}`}
                        className="border-2 border-[#111111] bg-white px-2 py-1 text-xs font-bold text-[#111111] dark:bg-[#232329] dark:text-white"
                      >
                        <option value={15}>A cada 15 min</option>
                        <option value={30}>A cada 30 min</option>
                        <option value={60}>A cada 60 min</option>
                        <option value={180}>A cada 3 horas</option>
                      </select>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#111111]/15 pt-3 dark:border-white/15">
                    <button
                      type="button"
                      disabled={!isDriveConnected || driveSyncProgress.active}
                      onClick={async () => {
                        const res = await syncSingleDriveCollection(col.id);
                        if (res.ok) toast.success(`Coleção "${col.name}" sincronizada!`);
                        else if (res.error) toast.error(res.error);
                      }}
                      className="inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FF408F] px-4 py-2 text-xs font-black uppercase text-white shadow-[3px_3px_0_#111111] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isThisSyncing ? 'animate-spin' : ''}`} />
                      {isThisSyncing ? 'Sincronizando...' : 'Sincronizar Agora'}
                    </button>

                    {col.mediaKind === 'video' ? (
                      <button
                        type="button"
                        onClick={() => setActiveView('stalo-mtv')}
                        className="inline-flex items-center gap-1.5 border-2 border-[#111111] bg-[#FFE34D] px-3 py-2 text-xs font-black uppercase text-[#111111]"
                      >
                        <Tv className="h-3.5 w-3.5" />
                        Abrir STALO MTV
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveView('catalog2d')}
                        className="inline-flex items-center gap-1.5 border-2 border-[#111111] bg-[#A2D9F7] px-3 py-2 text-xs font-black uppercase text-[#111111]"
                      >
                        Ver na Estante
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: Register New Google Drive Folder */}
        {activeTab === 'add' && (
          <form
            onSubmit={handleAddCollection}
            className="mx-auto max-w-2xl border-4 border-[#111111] bg-white p-6 shadow-[8px_8px_0_#111111] dark:border-white/25 dark:bg-[#19191d]"
          >
            <h2 className="font-display text-2xl font-black uppercase text-[#111111] dark:text-white">
              Cadastrar Nova Pasta do Google Drive
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#111111]/70 dark:text-white/70">
              Novas pastas são cadastradas como privadas e com reprodução bloqueada por padrão até sua aprovação.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-black uppercase text-[#111111] dark:text-white">
                  Nome da Coleção *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: MPB Clássica, Eletrônica 90s, Shows ao Vivo"
                  className="w-full border-2 border-[#111111] bg-[#f8fbff] px-3 py-2 text-sm font-semibold text-[#111111] dark:border-white/25 dark:bg-[#111116] dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-black uppercase text-[#111111] dark:text-white">
                  Link ou ID da Pasta do Google Drive *
                </label>
                <input
                  type="text"
                  required
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full border-2 border-[#111111] bg-[#f8fbff] px-3 py-2 font-mono text-xs text-[#111111] dark:border-white/25 dark:bg-[#111116] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-black uppercase text-[#111111] dark:text-white">
                  Tipo de Mídia
                </label>
                <select
                  value={newMediaKind}
                  onChange={(e) => setNewMediaKind(e.target.value as DriveCollectionMediaKind)}
                  className="w-full border-2 border-[#111111] bg-white px-3 py-2 text-xs font-bold text-[#111111] dark:border-white/25 dark:bg-[#111116] dark:text-white"
                >
                  <option value="audio">Áudio (Estantes de Vinil)</option>
                  <option value="video">Videoclipes (STALO MTV)</option>
                  <option value="mixed">Misto (Áudio + Vídeo)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-black uppercase text-[#111111] dark:text-white">
                  Estante de Destino
                </label>
                <select
                  value={newMediaKind === 'video' ? 'STALO MTV' : newShelf}
                  disabled={newMediaKind === 'video'}
                  onChange={(e) => setNewShelf(e.target.value as ShelfCategory)}
                  className="w-full border-2 border-[#111111] bg-white px-3 py-2 text-xs font-bold text-[#111111] disabled:opacity-60 dark:border-white/25 dark:bg-[#111116] dark:text-white"
                >
                  {SHELF_OPTIONS.map((sh) => (
                    <option key={sh} value={sh}>
                      {sh}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-black uppercase text-[#111111] dark:text-white">
                  Gênero Padrão
                </label>
                <input
                  type="text"
                  value={newGenre}
                  onChange={(e) => setNewGenre(e.target.value)}
                  placeholder="Ex.: Flashback, Rock, MPB"
                  className="w-full border-2 border-[#111111] bg-[#f8fbff] px-3 py-2 text-xs font-semibold text-[#111111] dark:border-white/25 dark:bg-[#111116] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-black uppercase text-[#111111] dark:text-white">
                  Origem & Cor Pop Art
                </label>
                <div className="flex gap-2">
                  <select
                    value={newOriginScope}
                    onChange={(e) => setNewOriginScope(e.target.value as OriginScope)}
                    className="flex-1 border-2 border-[#111111] bg-white px-2 py-2 text-xs font-bold text-[#111111] dark:border-white/25 dark:bg-[#111116] dark:text-white"
                  >
                    <option value="Nacional">Nacional</option>
                    <option value="Internacional">Internacional</option>
                  </select>
                  {(['#A2D9F7', '#FF408F', '#FFE34D'] as const).map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewAccent(color)}
                      aria-label={`Cor ${color}`}
                      className={`h-9 w-9 border-2 border-[#111111] ${
                        newAccent === color ? 'ring-2 ring-[#111111] ring-offset-2' : ''
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-black uppercase text-[#111111] dark:text-white">
                  Nota de Licença / Direitos (Opcional)
                </label>
                <input
                  type="text"
                  value={newLicenseNote}
                  onChange={(e) => setNewLicenseNote(e.target.value)}
                  placeholder="Ex.: Acervo particular licenciado para audição privada."
                  className="w-full border-2 border-[#111111] bg-[#f8fbff] px-3 py-2 text-xs font-semibold text-[#111111] dark:border-white/25 dark:bg-[#111116] dark:text-white"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 border-2 border-[#111111] bg-[#FF408F] px-6 py-3 text-xs font-black uppercase text-white shadow-[4px_4px_0_#111111] transition-transform hover:-translate-y-0.5"
              >
                <FolderPlus className="h-4 w-4" />
                Cadastrar Pasta no STALO RECORDS
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: Real Cross-Collection Duplicate Detector */}
        {activeTab === 'duplicates' && (
          <div className="border-4 border-[#111111] bg-white p-5 shadow-[6px_6px_0_#111111] dark:border-white/25 dark:bg-[#19191d]">
            <h2 className="font-display text-xl font-black uppercase text-[#111111] dark:text-white">
              Arquivos Duplicados entre Coleções ({driveDuplicates.length})
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#111111]/70 dark:text-white/70">
              Identificação automática por checksum MD5 real do Google Drive ou correspondência de título + tamanho.
            </p>

            {driveDuplicates.length === 0 ? (
              <div className="mt-6 flex items-center gap-3 border-2 border-[#111111] bg-[#f4faff] p-4 text-sm font-bold text-[#111111] dark:border-white/20 dark:bg-[#111116] dark:text-white">
                <CheckCircle2 className="h-5 w-5 text-[#FF408F]" />
                Nenhuma duplicidade detectada nos arquivos sincronizados até o momento.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {driveDuplicates.map((dup) => (
                  <div
                    key={dup.key}
                    className="border-2 border-[#111111] bg-[#fffdf0] p-4 dark:border-white/20 dark:bg-[#222229]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-sm font-black text-[#111111] dark:text-white">
                        {dup.fileName}
                      </p>
                      <div className="flex gap-2 font-mono text-[11px] font-bold">
                        <span className="border border-[#111111] bg-[#FFE34D] px-2 py-0.5 text-[#111111]">
                          {dup.matchType === 'md5' ? 'MD5 IDÊNTICO' : 'NOME + TAMANHO'}
                        </span>
                        <span className="border border-[#111111] bg-white px-2 py-0.5 text-[#111111]">
                          {formatBytes(dup.fileSizeBytes)}
                        </span>
                      </div>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-[#111111]/85 dark:text-white/80">
                      {dup.occurrences.map((occ) => (
                        <li key={`${occ.collectionId}-${occ.fileId}`} className="font-mono">
                          • <strong>{occ.collectionName}</strong> — {occ.sourceFolder} ({occ.mediaType})
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Honest Access & Sync Error Logs */}
        {activeTab === 'errors' && (
          <div className="border-4 border-[#111111] bg-white p-5 shadow-[6px_6px_0_#111111] dark:border-white/25 dark:bg-[#19191d]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-black uppercase text-[#111111] dark:text-white">
                  Erros de Acesso e Disponibilidade ({driveErrors.length})
                </h2>
                <p className="mt-1 text-xs font-semibold text-[#111111]/70 dark:text-white/70">
                  Registro transparente de falhas reais da API Google Drive (401, 403, 404 ou restrição de download).
                </p>
              </div>
              {driveErrors.length > 0 && (
                <button
                  type="button"
                  onClick={clearDriveErrors}
                  className="inline-flex items-center gap-1.5 border-2 border-[#111111] bg-white px-3 py-1.5 text-xs font-black uppercase text-[#111111]"
                >
                  <XCircle className="h-4 w-4" /> Limpar Log
                </button>
              )}
            </div>

            {driveErrors.length === 0 ? (
              <div className="mt-6 flex items-center gap-3 border-2 border-[#111111] bg-[#f4faff] p-4 text-sm font-bold text-[#111111] dark:border-white/20 dark:bg-[#111116] dark:text-white">
                <CheckCircle2 className="h-5 w-5 text-[#FF408F]" />
                Nenhum erro de acesso registrado.
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {driveErrors.map((err) => (
                  <div
                    key={err.id}
                    className="border-2 border-[#111111] bg-[#fff1f6] p-3.5 text-xs text-[#111111] dark:border-[#FF408F]/60 dark:bg-[#2a151f] dark:text-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black uppercase">
                        {err.collectionName} {err.itemName ? `— ${err.itemName}` : ''}
                      </span>
                      <span className="font-mono text-[11px] font-bold">
                        {err.httpStatus ? `HTTP ${err.httpStatus} • ` : ''}
                        {formatDateTime(err.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold">{err.message}</p>
                    <p className="mt-0.5 font-mono text-[10px] opacity-70">
                      ID: {err.folderOrFileId}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
