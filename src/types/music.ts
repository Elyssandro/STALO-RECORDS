export type AudioOrigin = 'demo-synth' | 'local-upload' | 'google-drive' | 'supabase-storage' | 'cloudflare-r2';

export type OriginScope = 'Nacional' | 'Internacional';

export type ShelfCategory =
  | 'Lançamentos'
  | 'Atualizações Mensais'
  | 'Acervo Principal'
  | 'Sertanejo Universitário'
  | 'Flashback'
  | 'Pop Art & Synth'
  | 'Groove Brasileiro'
  | 'Rock & Indie'
  | 'Raros & Edições Limitadas'
  | 'Importados Locais'
  | 'STALO MTV';

export type TurntableColor =
  | 'baby-blue'
  | 'pop-pink'
  | 'electric-yellow'
  | 'white'
  | 'vinyl-black';

export type GraphicsQuality = 'economic' | 'balanced' | 'high' | 'ultra';

export type ListeningRoomMode = 'relax' | 'party' | 'cinema';

export type AppView =
  | 'store3d'
  | 'catalog2d'
  | 'turntable'
  | 'listening-room'
  | 'stalo-mtv'
  | 'collection'
  | 'admin';

export type StoreSectorId =
  | 'entrance'
  | 'releases'
  | 'monthly'
  | 'genres'
  | 'flashback'
  | 'sertanejo'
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
  year: number | null;
  decade: string;
  duration: number; // seconds
  trackNumber: number;
  discNumber: number;
  format: string;
  mimeType?: string;
  bitrateKbps?: number;
  fileSizeBytes?: number;
  md5Checksum?: string;
  coverUrl: string;
  origin: AudioOrigin;
  originScope: OriginScope;
  sourceFolder?: string;
  driveFileId?: string;
  driveCollectionId?: string;
  modifiedTime?: string;
  audioUrl?: string; // Blob URL for local upload or cached stream
  synthRecipe?: SynthRecipe;
  playCount: number;
  addedAt: string;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  genre: string;
  year: number | null;
  decade: string;
  originScope: OriginScope;
  shelfCategory: ShelfCategory;
  collectionTag: string;
  coverUrl: string;
  accentColor: string;
  spineColor: string;
  isRare?: boolean;
  isNewRelease?: boolean;
  isMonthlyUpdate?: boolean;
  driveCollectionId?: string;
  linerNotes: string;
  catalogCode: string;
  licenseNote: string;
  tracks: Track[];
}

export interface VideoClip {
  id: string;
  driveFileId: string;
  driveCollectionId: string;
  title: string;
  artist: string;
  genre: string;
  year: number | null;
  decade: string;
  durationSeconds: number | null;
  width?: number;
  height?: number;
  mimeType: string;
  format: string;
  fileSizeBytes?: number;
  md5Checksum?: string;
  thumbnailUrl?: string;
  sourceFolder: string;
  modifiedTime?: string;
  addedAt: string;
}

export type DriveCollectionMediaKind = 'audio' | 'video' | 'mixed';

export type DriveCollectionAvailability =
  | 'not-synced'
  | 'syncing'
  | 'available'
  | 'partial-error'
  | 'access-error'
  | 'empty';

export interface DriveAccessError {
  id: string;
  collectionId: string;
  collectionName: string;
  folderOrFileId: string;
  itemName?: string;
  httpStatus?: number;
  message: string;
  timestamp: string;
}

export interface DriveCollectionConfig {
  id: string;
  name: string;
  folderUrl: string;
  folderId: string;
  mediaKind: DriveCollectionMediaKind;
  targetShelf: ShelfCategory;
  defaultGenre: string;
  originScope: OriginScope;
  accentColor: string;
  // Privacy & licensing controls (strictly private by default)
  isPublic: boolean;
  playbackAuthorized: boolean;
  licenseNote: string;
  // Sync management
  autoSyncEnabled: boolean;
  autoSyncIntervalMinutes: number;
  availability: DriveCollectionAvailability;
  lastSyncedAt: string | null;
  lastSyncSummary: {
    foldersScanned: number;
    audioCount: number;
    videoCount: number;
    skippedCount: number;
    errorCount: number;
  } | null;
  lastError: string | null;
}

export interface DriveSyncProgress {
  active: boolean;
  collectionId: string | null;
  collectionName: string | null;
  phase: 'listing' | 'cataloging' | 'done' | 'paused' | 'error';
  foldersScanned: number;
  filesProcessed: number;
  audioFound: number;
  videoFound: number;
  currentPath: string;
}

export interface DriveDuplicateGroup {
  key: string;
  matchType: 'md5' | 'name-size';
  fileName: string;
  fileSizeBytes?: number;
  occurrences: Array<{
    fileId: string;
    title: string;
    collectionId: string;
    collectionName: string;
    sourceFolder: string;
    mediaType: 'audio' | 'video';
  }>;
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
