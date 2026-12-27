import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { staloAudioEngine } from '../audio/audioEngine';
import { DEMO_ALBUMS } from '../data/demoCatalog';
import {
  clearDriveAccessToken,
  getDriveAccessToken,
  initGoogleDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  type GoogleDriveUserProfile,
} from '../services/googleAuth';
import {
  clearDriveMediaCache,
  detectDuplicatesAcrossCollections,
  DriveAuthExpiredError,
  extractDriveFolderId,
  syncDriveCollection,
} from '../services/googleDriveService';
import type {
  Album,
  AppView,
  DriveAccessError,
  DriveCollectionAvailability,
  DriveCollectionConfig,
  DriveCollectionMediaKind,
  DriveDuplicateGroup,
  DriveSyncProgress,
  EqBands,
  GraphicsQuality,
  ListeningRoomMode,
  OriginScope,
  PlaybackHistoryEntry,
  PlaybackStatus,
  Playlist,
  RepeatMode,
  ShelfCategory,
  StoreSectorId,
  Track,
  TurntableColor,
  UserPreferences,
  VideoClip,
} from '../types/music';

export const INITIAL_DRIVE_COLLECTIONS: DriveCollectionConfig[] = [
  {
    id: 'drv-col-main',
    name: 'Acervo principal',
    folderUrl: 'https://drive.google.com/drive/folders/1htduKAvqSeyBs-mldsdqOBZ6QKrEykf8',
    folderId: '1htduKAvqSeyBs-mldsdqOBZ6QKrEykf8',
    mediaKind: 'audio',
    targetShelf: 'Acervo Principal',
    defaultGenre: 'Acervo Principal',
    originScope: 'Internacional',
    accentColor: '#A2D9F7',
    isPublic: false,
    playbackAuthorized: false,
    licenseNote: 'Catálogo privado por padrão. Autorize a reprodução somente conforme licenças aplicáveis.',
    autoSyncEnabled: false,
    autoSyncIntervalMinutes: 30,
    availability: 'not-synced',
    lastSyncedAt: null,
    lastSyncSummary: null,
    lastError: null,
  },
  {
    id: 'drv-col-monthly',
    name: 'Atualizações mensais',
    folderUrl: 'https://drive.google.com/drive/folders/1UFdfafiFTi-I7b3n69g7fj_jebw5xdX6',
    folderId: '1UFdfafiFTi-I7b3n69g7fj_jebw5xdX6',
    mediaKind: 'audio',
    targetShelf: 'Atualizações Mensais',
    defaultGenre: 'Atualizações Mensais',
    originScope: 'Nacional',
    accentColor: '#FFE34D',
    isPublic: false,
    playbackAuthorized: false,
    licenseNote: 'Lançamentos e pacotes mensais privados até autorização expressa no painel administrativo.',
    autoSyncEnabled: false,
    autoSyncIntervalMinutes: 60,
    availability: 'not-synced',
    lastSyncedAt: null,
    lastSyncSummary: null,
    lastError: null,
  },
  {
    id: 'drv-col-videos',
    name: 'Videoclipes',
    folderUrl: 'https://drive.google.com/drive/folders/1sfomQH7IyUc1kmv8pIlEIxaW8KWY22OL',
    folderId: '1sfomQH7IyUc1kmv8pIlEIxaW8KWY22OL',
    mediaKind: 'video',
    targetShelf: 'STALO MTV',
    defaultGenre: 'Videoclipes',
    originScope: 'Internacional',
    accentColor: '#FF408F',
    isPublic: false,
    playbackAuthorized: false,
    licenseNote: 'Acervo audiovisual STALO MTV mantido privado por padrão até autorização de exibição.',
    autoSyncEnabled: false,
    autoSyncIntervalMinutes: 60,
    availability: 'not-synced',
    lastSyncedAt: null,
    lastSyncSummary: null,
    lastError: null,
  },
  {
    id: 'drv-col-sertanejo',
    name: 'Sertanejo universitário',
    folderUrl: 'https://drive.google.com/drive/folders/1BP_GIXLX68Dj985rsmnkYJ63znMrYQYE',
    folderId: '1BP_GIXLX68Dj985rsmnkYJ63znMrYQYE',
    mediaKind: 'audio',
    targetShelf: 'Sertanejo Universitário',
    defaultGenre: 'Sertanejo Universitário',
    originScope: 'Nacional',
    accentColor: '#FF408F',
    isPublic: false,
    playbackAuthorized: false,
    licenseNote: 'Estante exclusiva Sertanejo Universitário — privada por padrão até liberação autorizada.',
    autoSyncEnabled: false,
    autoSyncIntervalMinutes: 60,
    availability: 'not-synced',
    lastSyncedAt: null,
    lastSyncSummary: null,
    lastError: null,
  },
  {
    id: 'drv-col-flashback',
    name: 'Flashback',
    folderUrl: 'https://drive.google.com/drive/folders/1yFGy-8vFzeJ9_yItBpi0JH6ZB_frkzLT',
    folderId: '1yFGy-8vFzeJ9_yItBpi0JH6ZB_frkzLT',
    mediaKind: 'audio',
    targetShelf: 'Flashback',
    defaultGenre: 'Flashback',
    originScope: 'Internacional',
    accentColor: '#A2D9F7',
    isPublic: false,
    playbackAuthorized: false,
    licenseNote: 'Estante exclusiva Flashback — privada por padrão até liberação autorizada.',
    autoSyncEnabled: false,
    autoSyncIntervalMinutes: 60,
    availability: 'not-synced',
    lastSyncedAt: null,
    lastSyncSummary: null,
    lastError: null,
  },
];

const IDLE_SYNC_PROGRESS: DriveSyncProgress = {
  active: false,
  collectionId: null,
  collectionName: null,
  phase: 'done',
  foldersScanned: 0,
  filesProcessed: 0,
  audioFound: 0,
  videoFound: 0,
  currentPath: '',
};

let activeSyncAbortController: AbortController | null = null;
let authUnsubscribe: (() => void) | null = null;

function computeVisibleAlbums(
  baseAlbums: Album[],
  driveAlbums: Album[],
  driveCollections: DriveCollectionConfig[]
): Album[] {
  const authorizedIds = new Set(
    driveCollections.filter((c) => c.playbackAuthorized).map((c) => c.id)
  );
  const visibleDriveAlbums = driveAlbums.filter(
    (alb) => alb.driveCollectionId && authorizedIds.has(alb.driveCollectionId)
  );
  return [...visibleDriveAlbums, ...baseAlbums];
}

function mergeDefaultCollections(persisted: DriveCollectionConfig[] | undefined): DriveCollectionConfig[] {
  if (!persisted || persisted.length === 0) return INITIAL_DRIVE_COLLECTIONS;

  const byId = new Map(persisted.map((c) => [c.id, c]));
  const result: DriveCollectionConfig[] = [];

  // Ensure all 5 required collections always exist, preserving user edits to privacy/auto-sync
  for (const def of INITIAL_DRIVE_COLLECTIONS) {
    const existing = byId.get(def.id);
    if (existing) {
      result.push({
        ...def,
        ...existing,
        // Never rehydrate stale syncing status or fake counts before real session sync
        availability: existing.availability === 'syncing' ? 'not-synced' : existing.availability,
      });
      byId.delete(def.id);
    } else {
      result.push(def);
    }
  }

  // Append any custom user-registered folders
  for (const custom of byId.values()) {
    result.push({
      ...custom,
      availability: custom.availability === 'syncing' ? 'not-synced' : custom.availability,
    });
  }

  return result;
}

export interface AddDriveCollectionInput {
  name: string;
  folderUrlOrId: string;
  mediaKind: DriveCollectionMediaKind;
  targetShelf: ShelfCategory;
  defaultGenre: string;
  originScope: OriginScope;
  accentColor?: string;
  licenseNote?: string;
}

interface StaloState {
  // Navigation & View
  activeView: AppView;
  activeSector: StoreSectorId;
  webglUnavailable: boolean;
  cameraPreset: 'first-person' | 'overview';

  // Catalog (base Demo + local uploads + visible authorized Drive albums)
  baseAlbums: Album[];
  albums: Album[];
  inspectedAlbumId: string | null;
  inspectorFlipped: boolean;
  inspectorVinylOut: boolean;

  // Google Drive Auth & Multi-Collection Management
  driveUser: GoogleDriveUserProfile | null;
  isDriveConnected: boolean;
  isCheckingDriveAuth: boolean;
  driveAuthError: string | null;
  driveCollections: DriveCollectionConfig[];
  driveAlbums: Album[];
  driveVideos: VideoClip[];
  driveErrors: DriveAccessError[];
  driveDuplicates: DriveDuplicateGroup[];
  driveSyncProgress: DriveSyncProgress;

  // Player & Queue
  currentTrackId: string | null;
  queue: string[];
  queueIndex: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  playbackStatus: PlaybackStatus;
  currentTime: number;
  duration: number;
  playbackError: string | null;
  activeRadioLabel: string | null;

  // Library, Favorites, Playlists, History, Search
  favoriteTrackIds: string[];
  favoriteAlbumIds: string[];
  playlists: Playlist[];
  history: PlaybackHistoryEntry[];
  playCounts: Record<string, number>;
  recentSearches: string[];

  // Preferences
  preferences: UserPreferences;

  // Actions
  setActiveView: (view: AppView) => void;
  setActiveSector: (sector: StoreSectorId) => void;
  setWebglUnavailable: (flag: boolean) => void;
  setCameraPreset: (preset: 'first-person' | 'overview') => void;

  openInspector: (albumId: string) => void;
  closeInspector: () => void;
  setInspectorFlipped: (flipped: boolean) => void;
  setInspectorVinylOut: (out: boolean) => void;

  // Google Drive Actions
  initDriveAuthListener: () => void;
  connectGoogleDrive: () => Promise<boolean>;
  disconnectGoogleDrive: () => Promise<void>;
  handleDriveSessionExpired: () => void;
  addDriveCollection: (input: AddDriveCollectionInput) => { ok: boolean; error?: string; collection?: DriveCollectionConfig };
  removeDriveCollection: (collectionId: string) => void;
  updateDriveCollection: (collectionId: string, patch: Partial<DriveCollectionConfig>) => void;
  syncSingleDriveCollection: (collectionId: string) => Promise<{ ok: boolean; error?: string }>;
  syncAllDriveCollections: () => Promise<void>;
  cancelDriveSync: () => void;
  clearDriveErrors: () => void;

  playTrack: (trackId: string, customQueue?: string[], radioLabel?: string | null) => Promise<void>;
  playAlbum: (albumId: string, startTrackIndex?: number) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (seconds: number) => void;
  seekBy: (delta: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (trackId: string) => void;
  removeFromQueue: (index: number) => void;

  startGenreRadio: (genre: string) => Promise<void>;
  startDecadeRadio: (decade: string) => Promise<void>;
  playSurpriseRecord: () => Promise<Album | null>;

  toggleFavoriteTrack: (trackId: string) => void;
  toggleFavoriteAlbum: (albumId: string) => void;
  createPlaylist: (name: string, description: string) => Playlist;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, trackId: string) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;

  addImportedAlbum: (album: Album) => void;

  // Preferences mutators
  toggleTheme: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setTurntableColor: (color: TurntableColor) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setListeningRoomMode: (mode: ListeningRoomMode) => void;
  setBatterySaver: (enabled: boolean) => void;
  setVinylEffect: (enabled: boolean) => void;
  setCrossfade: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  setStereoBalance: (balance: number) => void;
  setEqBand: (band: keyof EqBands, gainDb: number) => void;
  resetEq: () => void;

  // Internal sync
  _syncAudioState: (payload: {
    status: PlaybackStatus;
    currentTime: number;
    duration: number;
    errorMessage: string | null;
  }) => void;
}

const DEFAULT_EQ: EqBands = {
  band60: 1.5,
  band230: 0,
  band910: 0,
  band3600: 1,
  band12000: 2,
};

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  turntableColor: 'baby-blue',
  graphicsQuality: 'balanced',
  listeningRoomMode: 'relax',
  batterySaver: false,
  vinylEffect: true,
  crossfadeEnabled: true,
  volume: 0.82,
  stereoBalance: 0,
  eq: DEFAULT_EQ,
  reducedEffects: false,
};

const INITIAL_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-pop-art-night',
    name: 'Noite Pop Art',
    description: 'Seleção de synthwave, funk pop e nu-disco para girar na vitrola.',
    trackIds: ['trk-ng-1', 'trk-vp-1', 'trk-na-1', 'trk-ng-2'],
    accentColor: '#FF408F',
    createdAt: '2026-01-12T18:00:00.000Z',
  },
  {
    id: 'pl-brasil-solar',
    name: 'Tarde Brasileira',
    description: 'Bossa eletrônica, MPB groove e acordes ensolarados.',
    trackIds: ['trk-ca-1', 'trk-be-1', 'trk-ca-2', 'trk-be-2'],
    accentColor: '#A2D9F7',
    createdAt: '2026-01-14T15:30:00.000Z',
  },
];

export function getAllTracks(albums: Album[]): Track[] {
  return albums.flatMap((a) => a.tracks);
}

export function findTrackById(albums: Album[], trackId: string | null): Track | undefined {
  if (!trackId) return undefined;
  for (const album of albums) {
    const found = album.tracks.find((t) => t.id === trackId);
    if (found) return found;
  }
  return undefined;
}

export function findAlbumById(albums: Album[], albumId: string | null): Album | undefined {
  if (!albumId) return undefined;
  return albums.find((a) => a.id === albumId);
}

export const useStaloStore = create<StaloState>()(
  persist(
    (set, get) => ({
      activeView: 'store3d',
      activeSector: 'entrance',
      webglUnavailable: false,
      cameraPreset: 'first-person',

      baseAlbums: DEMO_ALBUMS,
      albums: DEMO_ALBUMS,
      inspectedAlbumId: null,
      inspectorFlipped: false,
      inspectorVinylOut: false,

      driveUser: null,
      isDriveConnected: false,
      isCheckingDriveAuth: false,
      driveAuthError: null,
      driveCollections: INITIAL_DRIVE_COLLECTIONS,
      driveAlbums: [],
      driveVideos: [],
      driveErrors: [],
      driveDuplicates: [],
      driveSyncProgress: IDLE_SYNC_PROGRESS,

      currentTrackId: null,
      queue: [],
      queueIndex: -1,
      shuffle: false,
      repeatMode: 'all',
      playbackStatus: 'idle',
      currentTime: 0,
      duration: 0,
      playbackError: null,
      activeRadioLabel: null,

      favoriteTrackIds: ['trk-ng-1', 'trk-ca-1', 'trk-dr-1'],
      favoriteAlbumIds: ['alb-neon-groove', 'alb-disco-raro'],
      playlists: INITIAL_PLAYLISTS,
      history: [],
      playCounts: {
        'trk-ng-1': 5,
        'trk-ca-1': 4,
        'trk-dr-1': 3,
        'trk-na-1': 2,
      },
      recentSearches: ['Synthwave', 'Bossa', 'Flashback', 'Sertanejo'],

      preferences: DEFAULT_PREFERENCES,

      setActiveView: (view) => set({ activeView: view }),
      setActiveSector: (sector) => set({ activeSector: sector }),
      setWebglUnavailable: (flag) =>
        set((state) => ({
          webglUnavailable: flag,
          activeView: flag && state.activeView === 'store3d' ? 'catalog2d' : state.activeView,
        })),
      setCameraPreset: (preset) => set({ cameraPreset: preset }),

      openInspector: (albumId) =>
        set({
          inspectedAlbumId: albumId,
          inspectorFlipped: false,
          inspectorVinylOut: false,
        }),

      closeInspector: () =>
        set({
          inspectedAlbumId: null,
          inspectorFlipped: false,
          inspectorVinylOut: false,
        }),

      setInspectorFlipped: (flipped) => set({ inspectorFlipped: flipped }),
      setInspectorVinylOut: (out) => set({ inspectorVinylOut: out }),

      // --- Google Drive Auth & Multi-Collection Management ---
      initDriveAuthListener: () => {
        if (authUnsubscribe) return;
        set({ isCheckingDriveAuth: true });
        authUnsubscribe = initGoogleDriveAuth(
          (profile) => {
            set({
              driveUser: profile,
              isDriveConnected: true,
              isCheckingDriveAuth: false,
              driveAuthError: null,
            });
          },
          () => {
            set({
              driveUser: null,
              isDriveConnected: false,
              isCheckingDriveAuth: false,
            });
          }
        );
      },

      connectGoogleDrive: async () => {
        set({ driveAuthError: null, isCheckingDriveAuth: true });
        try {
          const { profile } = await signInWithGoogleDrive();
          set({
            driveUser: profile,
            isDriveConnected: true,
            isCheckingDriveAuth: false,
            driveAuthError: null,
          });
          return true;
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : 'Não foi possível concluir o login com o Google Drive.';
          set({
            isDriveConnected: false,
            isCheckingDriveAuth: false,
            driveAuthError: message,
          });
          return false;
        }
      },

      disconnectGoogleDrive: async () => {
        if (activeSyncAbortController) {
          activeSyncAbortController.abort();
          activeSyncAbortController = null;
        }
        clearDriveMediaCache();
        await signOutGoogleDrive();

        const currentTrack = findTrackById(get().albums, get().currentTrackId);
        if (currentTrack?.origin === 'google-drive') {
          staloAudioEngine.pause();
        }

        set({
          driveUser: null,
          isDriveConnected: false,
          driveAuthError: null,
          driveSyncProgress: IDLE_SYNC_PROGRESS,
        });
      },

      handleDriveSessionExpired: () => {
        clearDriveAccessToken();
        set({
          isDriveConnected: false,
          driveAuthError: 'Sessão do Google Drive expirada (401). Conecte novamente sua conta Google.',
        });
      },

      addDriveCollection: (input) => {
        const name = input.name.trim();
        if (!name) {
          return { ok: false, error: 'Informe um nome para a coleção.' };
        }
        const folderId = extractDriveFolderId(input.folderUrlOrId);
        if (!folderId) {
          return {
            ok: false,
            error: 'URL ou ID de pasta do Google Drive inválido. Cole o link completo /drive/folders/... ou o ID da pasta.',
          };
        }

        const existing = get().driveCollections.find((c) => c.folderId === folderId);
        if (existing) {
          return {
            ok: false,
            error: `Esta pasta já está cadastrada na coleção "${existing.name}".`,
          };
        }

        const normalizedUrl = input.folderUrlOrId.trim().startsWith('http')
          ? input.folderUrlOrId.trim()
          : `https://drive.google.com/drive/folders/${folderId}`;

        const newCol: DriveCollectionConfig = {
          id: `drv-col-custom-${Date.now()}`,
          name,
          folderUrl: normalizedUrl,
          folderId,
          mediaKind: input.mediaKind,
          targetShelf: input.targetShelf,
          defaultGenre: input.defaultGenre.trim() || name,
          originScope: input.originScope,
          accentColor: input.accentColor || '#A2D9F7',
          isPublic: false,
          playbackAuthorized: false,
          licenseNote:
            input.licenseNote?.trim() ||
            'Pasta cadastrada manualmente — privada por padrão até liberação autorizada.',
          autoSyncEnabled: false,
          autoSyncIntervalMinutes: 60,
          availability: 'not-synced',
          lastSyncedAt: null,
          lastSyncSummary: null,
          lastError: null,
        };

        set((s) => ({
          driveCollections: [...s.driveCollections, newCol],
        }));

        return { ok: true, collection: newCol };
      },

      removeDriveCollection: (collectionId) => {
        set((s) => {
          const nextCollections = s.driveCollections.filter((c) => c.id !== collectionId);
          const nextDriveAlbums = s.driveAlbums.filter((a) => a.driveCollectionId !== collectionId);
          const nextDriveVideos = s.driveVideos.filter((v) => v.driveCollectionId !== collectionId);
          const nextErrors = s.driveErrors.filter((e) => e.collectionId !== collectionId);
          const nextDuplicates = detectDuplicatesAcrossCollections(
            nextDriveAlbums,
            nextDriveVideos,
            nextCollections
          );
          return {
            driveCollections: nextCollections,
            driveAlbums: nextDriveAlbums,
            driveVideos: nextDriveVideos,
            driveErrors: nextErrors,
            driveDuplicates: nextDuplicates,
            albums: computeVisibleAlbums(s.baseAlbums, nextDriveAlbums, nextCollections),
          };
        });
      },

      updateDriveCollection: (collectionId, patch) => {
        set((s) => {
          const nextCollections = s.driveCollections.map((c) =>
            c.id === collectionId ? { ...c, ...patch } : c
          );

          // Propagate updated licenseNote / genre / shelf to already synced albums of this collection
          const updatedCol = nextCollections.find((c) => c.id === collectionId);
          const nextDriveAlbums = updatedCol
            ? s.driveAlbums.map((alb) =>
                alb.driveCollectionId === collectionId
                  ? {
                      ...alb,
                      shelfCategory: updatedCol.targetShelf,
                      licenseNote: updatedCol.licenseNote,
                      accentColor: updatedCol.accentColor,
                    }
                  : alb
              )
            : s.driveAlbums;

          // If playback was revoked while playing a track from this collection, pause immediately
          if (patch.playbackAuthorized === false) {
            const playingTrack = findTrackById(s.albums, s.currentTrackId);
            if (playingTrack?.driveCollectionId === collectionId) {
              staloAudioEngine.pause();
            }
          }

          return {
            driveCollections: nextCollections,
            driveAlbums: nextDriveAlbums,
            albums: computeVisibleAlbums(s.baseAlbums, nextDriveAlbums, nextCollections),
          };
        });
      },

      syncSingleDriveCollection: async (collectionId) => {
        const state = get();
        const collection = state.driveCollections.find((c) => c.id === collectionId);
        if (!collection) return { ok: false, error: 'Coleção não encontrada.' };

        if (!getDriveAccessToken()) {
          set({
            isDriveConnected: false,
            driveAuthError: 'Conecte sua conta Google antes de sincronizar coleções.',
          });
          return { ok: false, error: 'Conta Google não autenticada.' };
        }

        if (activeSyncAbortController) {
          activeSyncAbortController.abort();
        }
        const controller = new AbortController();
        activeSyncAbortController = controller;

        set((s) => ({
          driveCollections: s.driveCollections.map((c) =>
            c.id === collectionId ? { ...c, availability: 'syncing', lastError: null } : c
          ),
          driveSyncProgress: {
            active: true,
            collectionId: collection.id,
            collectionName: collection.name,
            phase: 'listing',
            foldersScanned: 0,
            filesProcessed: 0,
            audioFound: 0,
            videoFound: 0,
            currentPath: collection.name,
          },
        }));

        try {
          const result = await syncDriveCollection(
            collection,
            (progress) => {
              set({ driveSyncProgress: progress });
            },
            controller.signal
          );

          const wasAborted = controller.signal.aborted;
          const totalItems = result.summary.audioCount + result.summary.videoCount;
          const availability: DriveCollectionAvailability =
            result.errors.length > 0 && totalItems === 0
              ? 'access-error'
              : result.errors.length > 0
                ? 'partial-error'
                : totalItems === 0
                  ? 'empty'
                  : 'available';

          const lastError =
            result.errors.length > 0
              ? result.errors[0].message
              : null;

          set((s) => {
            const nextCollections = s.driveCollections.map((c) =>
              c.id === collectionId
                ? {
                    ...c,
                    availability,
                    lastSyncedAt: new Date().toISOString(),
                    lastSyncSummary: result.summary,
                    lastError,
                  }
                : c
            );

            const otherDriveAlbums = s.driveAlbums.filter((a) => a.driveCollectionId !== collectionId);
            const nextDriveAlbums = [...result.albums, ...otherDriveAlbums];

            const otherDriveVideos = s.driveVideos.filter((v) => v.driveCollectionId !== collectionId);
            const nextDriveVideos = [...result.videos, ...otherDriveVideos];

            const otherErrors = s.driveErrors.filter((e) => e.collectionId !== collectionId);
            const nextErrors = [...result.errors, ...otherErrors].slice(0, 150);

            const nextDuplicates = detectDuplicatesAcrossCollections(
              nextDriveAlbums,
              nextDriveVideos,
              nextCollections
            );

            return {
              driveCollections: nextCollections,
              driveAlbums: nextDriveAlbums,
              driveVideos: nextDriveVideos,
              driveErrors: nextErrors,
              driveDuplicates: nextDuplicates,
              albums: computeVisibleAlbums(s.baseAlbums, nextDriveAlbums, nextCollections),
              driveSyncProgress: {
                active: false,
                collectionId: collection.id,
                collectionName: collection.name,
                phase: wasAborted ? 'paused' : 'done',
                foldersScanned: result.summary.foldersScanned,
                filesProcessed:
                  result.summary.audioCount + result.summary.videoCount + result.summary.skippedCount,
                audioFound: result.summary.audioCount,
                videoFound: result.summary.videoCount,
                currentPath: wasAborted ? 'Sincronização pausada pelo administrador.' : 'Concluído.',
              },
            };
          });

          if (activeSyncAbortController === controller) {
            activeSyncAbortController = null;
          }

          return { ok: true };
        } catch (err) {
          if (activeSyncAbortController === controller) {
            activeSyncAbortController = null;
          }

          if (err instanceof DriveAuthExpiredError) {
            get().handleDriveSessionExpired();
          }

          const message =
            err instanceof Error ? err.message : 'Erro desconhecido ao sincronizar pasta do Google Drive.';

          const accessErr: DriveAccessError = {
            id: `err-sync-${Date.now()}-${collectionId}`,
            collectionId,
            collectionName: collection.name,
            folderOrFileId: collection.folderId,
            itemName: collection.name,
            httpStatus: err instanceof DriveAuthExpiredError ? 401 : undefined,
            message,
            timestamp: new Date().toISOString(),
          };

          set((s) => ({
            driveCollections: s.driveCollections.map((c) =>
              c.id === collectionId
                ? {
                    ...c,
                    availability: 'access-error',
                    lastError: message,
                  }
                : c
            ),
            driveErrors: [accessErr, ...s.driveErrors.filter((e) => e.collectionId !== collectionId)].slice(
              0,
              150
            ),
            driveSyncProgress: {
              ...IDLE_SYNC_PROGRESS,
              phase: 'error',
              collectionId,
              collectionName: collection.name,
              currentPath: message,
            },
          }));

          return { ok: false, error: message };
        }
      },

      syncAllDriveCollections: async () => {
        const cols = get().driveCollections;
        for (const col of cols) {
          if (!getDriveAccessToken()) break;
          await get().syncSingleDriveCollection(col.id);
          if (get().driveSyncProgress.phase === 'paused') break;
        }
      },

      cancelDriveSync: () => {
        if (activeSyncAbortController) {
          activeSyncAbortController.abort();
          activeSyncAbortController = null;
        }
        set((s) => ({
          driveSyncProgress: {
            ...s.driveSyncProgress,
            active: false,
            phase: 'paused',
            currentPath: 'Sincronização pausada pelo administrador.',
          },
        }));
      },

      clearDriveErrors: () => set({ driveErrors: [] }),

      playTrack: async (trackId, customQueue, radioLabel = null) => {
        const state = get();
        const track = findTrackById(state.albums, trackId);
        if (!track) return;

        // Enforce authorization guard for Google Drive tracks
        if (track.origin === 'google-drive' && track.driveCollectionId) {
          const col = state.driveCollections.find((c) => c.id === track.driveCollectionId);
          if (!col?.playbackAuthorized) {
            set({
              playbackError:
                'Reprodução bloqueada: autorize esta coleção no Painel Administrativo antes de tocar.',
            });
            return;
          }
        }

        const nextQueue =
          customQueue && customQueue.length > 0
            ? customQueue
            : state.queue.includes(trackId)
              ? state.queue
              : (findAlbumById(state.albums, track.albumId)?.tracks.map((t) => t.id) ?? [trackId]);

        const nextIndex = Math.max(0, nextQueue.indexOf(trackId));

        const historyEntry: PlaybackHistoryEntry = {
          id: `hist-${Date.now()}-${trackId}`,
          trackId: track.id,
          albumId: track.albumId,
          playedAt: new Date().toISOString(),
        };

        set({
          currentTrackId: track.id,
          queue: nextQueue,
          queueIndex: nextIndex,
          activeRadioLabel: radioLabel !== undefined ? radioLabel : state.activeRadioLabel,
          history: [historyEntry, ...state.history.filter((h) => h.trackId !== track.id)].slice(0, 40),
          playCounts: {
            ...state.playCounts,
            [track.id]: (state.playCounts[track.id] || 0) + 1,
          },
        });

        await staloAudioEngine.loadAndPlay(track, true);
      },

      playAlbum: async (albumId, startTrackIndex = 0) => {
        const album = findAlbumById(get().albums, albumId);
        if (!album || album.tracks.length === 0) return;
        const safeIdx = Math.max(0, Math.min(album.tracks.length - 1, startTrackIndex));
        const queueIds = album.tracks.map((t) => t.id);
        await get().playTrack(queueIds[safeIdx], queueIds, null);
      },

      togglePlayPause: async () => {
        const state = get();
        if (!state.currentTrackId) {
          const firstAlbum = state.albums[0];
          if (firstAlbum?.tracks[0]) {
            await state.playAlbum(firstAlbum.id, 0);
          }
          return;
        }
        await staloAudioEngine.togglePlay();
      },

      nextTrack: async () => {
        const state = get();
        if (state.queue.length === 0) return;

        if (state.repeatMode === 'one' && state.currentTrackId) {
          staloAudioEngine.seek(0);
          await staloAudioEngine.play();
          return;
        }

        let nextIdx: number;
        if (state.shuffle && state.queue.length > 1) {
          do {
            nextIdx = Math.floor(Math.random() * state.queue.length);
          } while (nextIdx === state.queueIndex);
        } else {
          nextIdx = state.queueIndex + 1;
          if (nextIdx >= state.queue.length) {
            if (state.repeatMode === 'all') {
              nextIdx = 0;
            } else {
              return;
            }
          }
        }

        await state.playTrack(state.queue[nextIdx], state.queue, state.activeRadioLabel);
      },

      prevTrack: async () => {
        const state = get();
        if (state.currentTime > 3) {
          staloAudioEngine.seek(0);
          return;
        }
        if (state.queue.length === 0) return;
        const prevIdx = state.queueIndex - 1 < 0 ? state.queue.length - 1 : state.queueIndex - 1;
        await state.playTrack(state.queue[prevIdx], state.queue, state.activeRadioLabel);
      },

      seekTo: (seconds) => staloAudioEngine.seek(seconds),
      seekBy: (delta) => staloAudioEngine.seekRelative(delta),

      toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

      cycleRepeat: () =>
        set((s) => ({
          repeatMode: s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off',
        })),

      addToQueue: (trackId) =>
        set((s) => ({
          queue: s.queue.includes(trackId) ? s.queue : [...s.queue, trackId],
        })),

      removeFromQueue: (index) =>
        set((s) => {
          if (index < 0 || index >= s.queue.length) return s;
          const nextQueue = s.queue.filter((_, i) => i !== index);
          const nextIdx =
            index < s.queueIndex ? s.queueIndex - 1 : Math.min(s.queueIndex, nextQueue.length - 1);
          return { queue: nextQueue, queueIndex: nextIdx };
        }),

      startGenreRadio: async (genre) => {
        const matching = getAllTracks(get().albums).filter(
          (t) => t.genre.toLowerCase() === genre.toLowerCase()
        );
        if (matching.length === 0) return;
        const shuffled = [...matching].sort(() => Math.random() - 0.5).map((t) => t.id);
        await get().playTrack(shuffled[0], shuffled, `Rádio ${genre}`);
      },

      startDecadeRadio: async (decade) => {
        const matching = getAllTracks(get().albums).filter((t) => t.decade === decade);
        if (matching.length === 0) return;
        const shuffled = [...matching].sort(() => Math.random() - 0.5).map((t) => t.id);
        await get().playTrack(shuffled[0], shuffled, `Rádio Década ${decade}`);
      },

      playSurpriseRecord: async () => {
        const albums = get().albums;
        if (albums.length === 0) return null;
        const pick = albums[Math.floor(Math.random() * albums.length)];
        await get().playAlbum(pick.id, 0);
        return pick;
      },

      toggleFavoriteTrack: (trackId) =>
        set((s) => ({
          favoriteTrackIds: s.favoriteTrackIds.includes(trackId)
            ? s.favoriteTrackIds.filter((id) => id !== trackId)
            : [...s.favoriteTrackIds, trackId],
        })),

      toggleFavoriteAlbum: (albumId) =>
        set((s) => ({
          favoriteAlbumIds: s.favoriteAlbumIds.includes(albumId)
            ? s.favoriteAlbumIds.filter((id) => id !== albumId)
            : [...s.favoriteAlbumIds, albumId],
        })),

      createPlaylist: (name, description) => {
        const accents = ['#FF408F', '#A2D9F7', '#FFE34D'];
        const playlist: Playlist = {
          id: `pl-${Date.now()}`,
          name: name.trim(),
          description: description.trim() || 'Playlist personalizada no STALO RECORDS.',
          trackIds: [],
          accentColor: accents[get().playlists.length % accents.length],
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ playlists: [playlist, ...s.playlists] }));
        return playlist;
      },

      deletePlaylist: (playlistId) =>
        set((s) => ({ playlists: s.playlists.filter((p) => p.id !== playlistId) })),

      addTrackToPlaylist: (playlistId, trackId) =>
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === playlistId && !p.trackIds.includes(trackId)
              ? { ...p, trackIds: [...p.trackIds, trackId] }
              : p
          ),
        })),

      removeTrackFromPlaylist: (playlistId, trackId) =>
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === playlistId ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) } : p
          ),
        })),

      addRecentSearch: (query) => {
        const q = query.trim();
        if (q.length < 2) return;
        set((s) => ({
          recentSearches: [q, ...s.recentSearches.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(
            0,
            8
          ),
        }));
      },

      clearRecentSearches: () => set({ recentSearches: [] }),

      addImportedAlbum: (album) =>
        set((s) => {
          const nextBase = [album, ...s.baseAlbums];
          return {
            baseAlbums: nextBase,
            albums: computeVisibleAlbums(nextBase, s.driveAlbums, s.driveCollections),
          };
        }),

      toggleTheme: () => {
        const next = get().preferences.theme === 'light' ? 'dark' : 'light';
        get().setTheme(next);
      },

      setTheme: (theme) => {
        set((s) => ({ preferences: { ...s.preferences, theme } }));
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', theme === 'dark');
        }
      },

      setTurntableColor: (turntableColor) =>
        set((s) => ({ preferences: { ...s.preferences, turntableColor } })),

      setGraphicsQuality: (graphicsQuality) =>
        set((s) => ({ preferences: { ...s.preferences, graphicsQuality } })),

      setListeningRoomMode: (listeningRoomMode) =>
        set((s) => ({ preferences: { ...s.preferences, listeningRoomMode } })),

      setBatterySaver: (batterySaver) =>
        set((s) => ({ preferences: { ...s.preferences, batterySaver } })),

      setVinylEffect: (vinylEffect) => {
        staloAudioEngine.setVinylEffect(vinylEffect);
        set((s) => ({ preferences: { ...s.preferences, vinylEffect } }));
      },

      setCrossfade: (crossfadeEnabled) => {
        staloAudioEngine.setCrossfade(crossfadeEnabled);
        set((s) => ({ preferences: { ...s.preferences, crossfadeEnabled } }));
      },

      setVolume: (volume) => {
        const clamped = Math.max(0, Math.min(1, volume));
        staloAudioEngine.setVolume(clamped);
        set((s) => ({ preferences: { ...s.preferences, volume: clamped } }));
      },

      setStereoBalance: (stereoBalance) => {
        const clamped = Math.max(-1, Math.min(1, stereoBalance));
        staloAudioEngine.setStereoBalance(clamped);
        set((s) => ({ preferences: { ...s.preferences, stereoBalance: clamped } }));
      },

      setEqBand: (band, gainDb) => {
        const nextEq = { ...get().preferences.eq, [band]: Math.max(-12, Math.min(12, gainDb)) };
        staloAudioEngine.setEq(nextEq);
        set((s) => ({ preferences: { ...s.preferences, eq: nextEq } }));
      },

      resetEq: () => {
        const flat: EqBands = { band60: 0, band230: 0, band910: 0, band3600: 0, band12000: 0 };
        staloAudioEngine.setEq(flat);
        set((s) => ({ preferences: { ...s.preferences, eq: flat } }));
      },

      _syncAudioState: ({ status, currentTime, duration, errorMessage }) =>
        set({
          playbackStatus: status,
          currentTime,
          duration,
          playbackError: errorMessage,
        }),
    }),
    {
      name: 'stalo-records-state-v2',
      partialize: (state) => ({
        favoriteTrackIds: state.favoriteTrackIds,
        favoriteAlbumIds: state.favoriteAlbumIds,
        playlists: state.playlists,
        history: state.history,
        playCounts: state.playCounts,
        recentSearches: state.recentSearches,
        preferences: state.preferences,
        // Persist collection registry & privacy toggles (strictly NEVER OAuth tokens or raw private files)
        driveCollections: state.driveCollections.map((c) => ({
          ...c,
          availability: c.availability === 'syncing' ? 'not-synced' : c.availability,
        })),
      }),
      merge: (persistedState, currentState) => {
        const p = (persistedState || {}) as Partial<StaloState>;
        const mergedCollections = mergeDefaultCollections(p.driveCollections);
        return {
          ...currentState,
          ...p,
          driveCollections: mergedCollections,
          baseAlbums: currentState.baseAlbums,
          albums: computeVisibleAlbums(currentState.baseAlbums, [], mergedCollections),
        };
      },
    }
  )
);

// Wire audio engine once at module load
staloAudioEngine.subscribe((snap) => {
  useStaloStore.getState()._syncAudioState(snap);
});

staloAudioEngine.setCallbacks(
  () => {
    void useStaloStore.getState().nextTrack();
  },
  (action) => {
    if (action === 'next') void useStaloStore.getState().nextTrack();
    else void useStaloStore.getState().prevTrack();
  },
  () => {
    useStaloStore.getState().handleDriveSessionExpired();
  }
);

// Apply initial persisted preferences to audio engine & DOM theme
export function hydrateStaloRuntime() {
  const { preferences } = useStaloStore.getState();
  document.documentElement.classList.toggle('dark', preferences.theme === 'dark');
  staloAudioEngine.setVolume(preferences.volume);
  staloAudioEngine.setStereoBalance(preferences.stereoBalance);
  staloAudioEngine.setEq(preferences.eq);
  staloAudioEngine.setVinylEffect(preferences.vinylEffect);
  staloAudioEngine.setCrossfade(preferences.crossfadeEnabled);
}
