export type AudioOrigin = 'demo-synth' | 'local-upload' | 'google-drive' | 'supabase-storage' | 'cloudflare-r2';

export type OriginScope = 'Nacional' | 'Internacional';

export type ShelfCategory =
  | 'Lançamentos'
  | 'Pop Art & Synth'
  | 'Groove Brasileiro'
  | 'Rock & Indie'
  | 'Raros & Edições Limitadas'
  | 'Importados Locais';

export type TurntableColor =
  | 'baby-blue'
  | 'pop-pink'
  | 'electric-yellow'
  | 'white'
  | 'vinyl-black';

export type GraphicsQuality = 'economic' | 'balanced' | 'high' | 'ultra';

export type ListeningRoomMode = 'relax' | 'party' | 'cinema';

export type AppView = 'store3d' | 'catalog2d' | 'turntable' | 'listening-room' | 'collection';

export type StoreSectorId =
  | 'entrance'
  | 'releases'
  | 'genres'
  | 'rare'
  | 'favorites'
  | 'counter'
  | 'listening';

export type RepeatMode = 'off' | 'all' | 'one';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export interface SynthRecipe {
  bpm: number;
  durationSec: number;
  rootMidi: number;
  scale: number[];
  chords: number[][];
  style: 'funk-pop' | 'bossa-electro' | 'synthwave' | 'indie-rock' | 'nu-disco' | 'lofi-jazz';
  seed: number;
}

export interface Track {
  id: string;
  albumId: string;
  title: string;
  artist: string;
  albumTitle: string;
  genre: string;
  year: number;
  decade: string;
  duration: number; // seconds
  trackNumber: number;
  discNumber: number;
  format: string;
  bitrateKbps?: number;
  fileSizeBytes?: number;
  coverUrl: string;
  origin: AudioOrigin;
  originScope: OriginScope;
  sourceFolder?: string;
  audioUrl?: string; // Blob URL for local upload or streamed URL
  synthRecipe?: SynthRecipe;
  playCount: number;
  addedAt: string;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  genre: string;
  year: number;
  decade: string;
  originScope: OriginScope;
  shelfCategory: ShelfCategory;
  collectionTag: string;
  coverUrl: string;
  accentColor: string;
  spineColor: string;
  isRare?: boolean;
  isNewRelease?: boolean;
  linerNotes: string;
  catalogCode: string;
  licenseNote: string;
  tracks: Track[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  accentColor: string;
  createdAt: string;
}

export interface PlaybackHistoryEntry {
  id: string;
  trackId: string;
  albumId: string;
  playedAt: string;
}

export interface EqBands {
  band60: number;   // -12 to +12 dB
  band230: number;
  band910: number;
  band3600: number;
  band12000: number;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  turntableColor: TurntableColor;
  graphicsQuality: GraphicsQuality;
  listeningRoomMode: ListeningRoomMode;
  batterySaver: boolean;
  vinylEffect: boolean;
  crossfadeEnabled: boolean;
  volume: number; // 0 to 1
  stereoBalance: number; // -1 to 1
  eq: EqBands;
  reducedEffects: boolean;
}

export interface AudioSpectrumFrame {
  bins: Uint8Array;
  bass: number;   // 0..1
  mid: number;    // 0..1
  treble: number; // 0..1
  rms: number;    // 0..1
}

export interface StorageProviderCapabilities {
  id: AudioOrigin;
  label: string;
  status: 'active' | 'ready-for-phase-2';
  supportsRangeStreaming: boolean;
  supportsFolderSync: boolean;
  description: string;
}
