import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { staloAudioEngine } from '../audio/audioEngine';
import { DEMO_ALBUMS } from '../data/demoCatalog';
import type {
  Album,
  AppView,
  EqBands,
  GraphicsQuality,
  ListeningRoomMode,
  PlaybackHistoryEntry,
  PlaybackStatus,
  Playlist,
  RepeatMode,
  StoreSectorId,
  Track,
  TurntableColor,
  UserPreferences,
} from '../types/music';

interface StaloState {
  // Navigation & View
  activeView: AppView;
  activeSector: StoreSectorId;
  webglUnavailable: boolean;
  cameraPreset: 'first-person' | 'overview';

  // Catalog (Demo + session local imports)
  albums: Album[];
  inspectedAlbumId: string | null;
  inspectorFlipped: boolean;
  inspectorVinylOut: boolean;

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

      albums: DEMO_ALBUMS,
      inspectedAlbumId: null,
      inspectorFlipped: false,
      inspectorVinylOut: false,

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
      recentSearches: ['Synthwave', 'Bossa', 'Raros'],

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

      playTrack: async (trackId, customQueue, radioLabel = null) => {
        const state = get();
        const track = findTrackById(state.albums, trackId);
        if (!track) return;

        const nextQueue = customQueue && customQueue.length > 0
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
        set((s) => ({
          albums: [album, ...s.albums],
        })),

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
      name: 'stalo-records-state-v1',
      partialize: (state) => ({
        favoriteTrackIds: state.favoriteTrackIds,
        favoriteAlbumIds: state.favoriteAlbumIds,
        playlists: state.playlists,
        history: state.history,
        playCounts: state.playCounts,
        recentSearches: state.recentSearches,
        preferences: state.preferences,
      }),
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
