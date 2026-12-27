import type {
  Album,
  DriveAccessError,
  DriveCollectionConfig,
  DriveDuplicateGroup,
  DriveSyncProgress,
  Track,
  VideoClip,
} from '../types/music';
import { generatePopArtCoverDataUrl } from '../utils/popArtCover';
import { clearDriveAccessToken, getDriveAccessToken } from './googleAuth';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

const AUDIO_EXTENSIONS = new Set(['mp3', 'm4a', 'aac', 'wav', 'ogg', 'flac', 'opus', 'webm']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv']);

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  md5Checksum?: string;
  modifiedTime?: string;
  createdTime?: string;
  parents?: string[];
  thumbnailLink?: string;
  videoMediaMetadata?: {
    width?: number;
    height?: number;
    durationMillis?: string;
  };
  capabilities?: {
    canDownload?: boolean;
  };
}

interface RawDriveListResponse {
  nextPageToken?: string;
  files?: RawDriveFile[];
  error?: {
    code?: number;
    message?: string;
  };
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Sessão do Google Drive expirada. Conecte novamente sua conta Google.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

// Extract Google Drive folder ID from standard folder URLs or raw folder ID
export function extractDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderMatch) return folderMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idParamMatch) return idParamMatch[1];

  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function classifyMedia(file: RawDriveFile): 'audio' | 'video' | 'folder' | 'other' {
  if (file.mimeType === FOLDER_MIME) return 'folder';
  const ext = getFileExtension(file.name);
  if (file.mimeType.startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (file.mimeType.startsWith('audio/') || AUDIO_EXTENSIONS.has(ext)) return 'audio';
  return 'other';
}

function extractYearFromText(text: string): number | null {
  const match = text.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
  if (!match) return null;
  const yr = parseInt(match[1], 10);
  return yr >= 1950 && yr <= 2030 ? yr : null;
}

function computeDecade(year: number | null, fallbackGenre: string): string {
  if (year) return `${Math.floor(year / 10) * 10}s`;
  if (fallbackGenre.toLowerCase().includes('flashback')) return 'Flashback';
  return 'Sem década';
}

function parseMediaFilename(
  fileName: string,
  folderTrail: string[],
  collection: DriveCollectionConfig
): {
  title: string;
  artist: string;
  albumTitle: string;
  trackNumber: number;
  year: number | null;
  decade: string;
  genre: string;
} {
  const base = fileName.replace(/\.[^/.]+$/, '').trim();
  const trackNumMatch = base.match(/^(\d{1,3})[\s._-]+(.+)$/);
  const trackNumber = trackNumMatch ? parseInt(trackNumMatch[1], 10) : 1;
  const cleanBase = (trackNumMatch ? trackNumMatch[2] : base).replace(/_/g, ' ').trim();

  // Inspect folder trail: e.g. ["Acervo principal", "Artist", "Album (1985)"]
  const subFolders = folderTrail.slice(1); // skip collection root label
  let artist = '';
  let albumTitle = '';
  let title = cleanBase || base;

  if (cleanBase.includes(' - ')) {
    const parts = cleanBase.split(' - ').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      artist = parts[0];
      title = parts.slice(1).join(' - ');
    }
  }

  if (subFolders.length >= 2) {
    if (!artist) artist = subFolders[subFolders.length - 2];
    albumTitle = subFolders[subFolders.length - 1];
  } else if (subFolders.length === 1) {
    albumTitle = subFolders[0];
    if (!artist) artist = subFolders[0];
  } else {
    albumTitle = collection.name;
  }

  if (!artist) artist = collection.name;
  if (!albumTitle) albumTitle = collection.name;

  const year =
    extractYearFromText(albumTitle) ||
    extractYearFromText(fileName) ||
    extractYearFromText(folderTrail.join(' '));
  const decade = computeDecade(year, collection.defaultGenre);

  return {
    title,
    artist,
    albumTitle,
    trackNumber,
    year,
    decade,
    genre: collection.defaultGenre,
  };
}

async function listFolderPage(
  folderId: string,
  token: string,
  pageToken: string | undefined,
  signal?: AbortSignal
): Promise<RawDriveListResponse> {
  const query = `'${folderId}' in parents and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    fields:
      'nextPageToken,files(id,name,mimeType,size,md5Checksum,modifiedTime,createdTime,parents,thumbnailLink,videoMediaMetadata,capabilities(canDownload))',
    orderBy: 'folder,name',
  });
  if (pageToken) params.set('pageToken', pageToken);

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });

  if (res.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthExpiredError();
  }

  const data = (await res.json()) as RawDriveListResponse;
  if (!res.ok) {
    const msg = data.error?.message || `Erro HTTP ${res.status} ao listar pasta do Google Drive.`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return data;
}

export interface SyncCollectionResult {
  albums: Album[];
  videos: VideoClip[];
  errors: DriveAccessError[];
  summary: {
    foldersScanned: number;
    audioCount: number;
    videoCount: number;
    skippedCount: number;
    errorCount: number;
  };
}

/**
 * Recursively syncs a real Google Drive folder collection via Drive API v3.
 * Never fabricates tracks, counts, or metadata — returns exact API results & real errors.
 */
export async function syncDriveCollection(
  collection: DriveCollectionConfig,
  onProgress?: (progress: DriveSyncProgress) => void,
  signal?: AbortSignal
): Promise<SyncCollectionResult> {
  const token = getDriveAccessToken();
  if (!token) {
    throw new DriveAuthExpiredError('Conecte sua conta Google no Painel Administrativo para sincronizar.');
  }

  const queue: Array<{ folderId: string; trail: string[] }> = [
    { folderId: collection.folderId, trail: [collection.name] },
  ];
  const visitedFolders = new Set<string>([collection.folderId]);

  const albumMap = new Map<string, Album>();
  const videos: VideoClip[] = [];
  const errors: DriveAccessError[] = [];

  let foldersScanned = 0;
  let filesProcessed = 0;
  let audioCount = 0;
  let videoCount = 0;
  let skippedCount = 0;

  const MAX_FOLDERS = 120; // Guardrail against runaway huge shared trees per batch

  while (queue.length > 0 && foldersScanned < MAX_FOLDERS) {
    if (signal?.aborted) break;
    const current = queue.shift()!;
    foldersScanned++;

    onProgress?.({
      active: true,
      collectionId: collection.id,
      collectionName: collection.name,
      phase: 'listing',
      foldersScanned,
      filesProcessed,
      audioFound: audioCount,
      videoFound: videoCount,
      currentPath: current.trail.join(' / '),
    });

    let pageToken: string | undefined;
    do {
      if (signal?.aborted) break;
      let page: RawDriveListResponse;
      try {
        page = await listFolderPage(current.folderId, token, pageToken, signal);
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) throw err;
        if (signal?.aborted) break;
        const status = (err as { status?: number })?.status;
        errors.push({
          id: `err-${Date.now()}-${current.folderId}`,
          collectionId: collection.id,
          collectionName: collection.name,
          folderOrFileId: current.folderId,
          itemName: current.trail[current.trail.length - 1],
          httpStatus: status,
          message: err instanceof Error ? err.message : 'Erro ao acessar pasta no Google Drive.',
          timestamp: new Date().toISOString(),
        });
        break;
      }

      const items = page.files || [];
      for (const file of items) {
        filesProcessed++;
        const kind = classifyMedia(file);

        if (kind === 'folder') {
          if (!visitedFolders.has(file.id) && visitedFolders.size < MAX_FOLDERS) {
            visitedFolders.add(file.id);
            queue.push({ folderId: file.id, trail: [...current.trail, file.name] });
          }
          continue;
        }

        if (file.capabilities && file.capabilities.canDownload === false) {
          errors.push({
            id: `err-dl-${file.id}`,
            collectionId: collection.id,
            collectionName: collection.name,
            folderOrFileId: file.id,
            itemName: file.name,
            httpStatus: 403,
            message: 'Arquivo com restrição de download pelo proprietário no Google Drive.',
            timestamp: new Date().toISOString(),
          });
          skippedCount++;
          continue;
        }

        const parsed = parseMediaFilename(file.name, current.trail, collection);
        const ext = getFileExtension(file.name).toUpperCase() || file.mimeType.split('/')[1]?.toUpperCase() || 'MEDIA';
        const fileSizeBytes = file.size ? Number(file.size) : undefined;
        const sourceFolder = current.trail.join(' / ');

        const shouldTakeVideo =
          kind === 'video' && (collection.mediaKind === 'video' || collection.mediaKind === 'mixed');
        const shouldTakeAudio =
          kind === 'audio' && (collection.mediaKind === 'audio' || collection.mediaKind === 'mixed');

        if (shouldTakeVideo) {
          const durationMs = file.videoMediaMetadata?.durationMillis
            ? Number(file.videoMediaMetadata.durationMillis)
            : null;
          videos.push({
            id: `drv-vid-${collection.id}-${file.id}`,
            driveFileId: file.id,
            driveCollectionId: collection.id,
            title: parsed.title,
            artist: parsed.artist,
            genre: collection.defaultGenre,
            year: parsed.year,
            decade: parsed.decade,
            durationSeconds: durationMs ? Math.round(durationMs / 1000) : null,
            width: file.videoMediaMetadata?.width,
            height: file.videoMediaMetadata?.height,
            mimeType: file.mimeType,
            format: ext,
            fileSizeBytes,
            md5Checksum: file.md5Checksum,
            thumbnailUrl: file.thumbnailLink,
            sourceFolder,
            modifiedTime: file.modifiedTime,
            addedAt: file.createdTime || new Date().toISOString(),
          });
          videoCount++;
        } else if (shouldTakeAudio) {
          const albumKey = `${collection.id}::${parsed.albumTitle.toLowerCase()}::${parsed.artist.toLowerCase()}`;
          let album = albumMap.get(albumKey);

          if (!album) {
            const coverUrl = generatePopArtCoverDataUrl(parsed.albumTitle, parsed.artist);
            album = {
              id: `drv-alb-${collection.id}-${albumMap.size + 1}-${file.id.slice(0, 6)}`,
              title: parsed.albumTitle,
              artist: parsed.artist,
              genre: parsed.genre,
              year: parsed.year,
              decade: parsed.decade,
              originScope: collection.originScope,
              shelfCategory: collection.targetShelf,
              collectionTag: collection.name,
              coverUrl,
              accentColor: collection.accentColor,
              spineColor: collection.accentColor,
              isNewRelease: collection.targetShelf === 'Atualizações Mensais',
              isMonthlyUpdate: collection.targetShelf === 'Atualizações Mensais',
              driveCollectionId: collection.id,
              catalogCode: `DRV-${collection.id.slice(0, 4).toUpperCase()}-${String(albumMap.size + 1).padStart(2, '0')}`,
              licenseNote: collection.licenseNote,
              linerNotes: `Coleção sincronizada do Google Drive (${sourceFolder}). Acesso sujeito às autorizações do administrador.`,
              tracks: [],
            };
            albumMap.set(albumKey, album);
          }

          const track: Track = {
            id: `drv-trk-${collection.id}-${file.id}`,
            albumId: album.id,
            title: parsed.title,
            artist: parsed.artist,
            albumTitle: album.title,
            genre: parsed.genre,
            year: parsed.year,
            decade: parsed.decade,
            duration: 0, // Real duration read when media metadata loads
            trackNumber: parsed.trackNumber || album.tracks.length + 1,
            discNumber: 1,
            format: ext,
            mimeType: file.mimeType,
            fileSizeBytes,
            md5Checksum: file.md5Checksum,
            coverUrl: album.coverUrl,
            origin: 'google-drive',
            originScope: collection.originScope,
            sourceFolder,
            driveFileId: file.id,
            driveCollectionId: collection.id,
            modifiedTime: file.modifiedTime,
            playCount: 0,
            addedAt: file.createdTime || new Date().toISOString(),
          };
          album.tracks.push(track);
          audioCount++;
        } else {
          skippedCount++;
        }
      }

      pageToken = page.nextPageToken;
      onProgress?.({
        active: true,
        collectionId: collection.id,
        collectionName: collection.name,
        phase: 'cataloging',
        foldersScanned,
        filesProcessed,
        audioFound: audioCount,
        videoFound: videoCount,
        currentPath: current.trail.join(' / '),
      });
    } while (pageToken);
  }

  // Sort tracks cleanly inside every discovered album
  const albums = Array.from(albumMap.values()).map((alb) => ({
    ...alb,
    tracks: [...alb.tracks].sort((a, b) => a.trackNumber - b.trackNumber || a.title.localeCompare(b.title)),
  }));

  return {
    albums,
    videos,
    errors,
    summary: {
      foldersScanned,
      audioCount,
      videoCount,
      skippedCount,
      errorCount: errors.length,
    },
  };
}

/**
 * Detects real duplicate files across Google Drive collections using MD5 checksum
 * or normalized (title + size) fallback.
 */
export function detectDuplicatesAcrossCollections(
  driveAlbums: Album[],
  driveVideos: VideoClip[],
  collections: DriveCollectionConfig[]
): DriveDuplicateGroup[] {
  const colNameById = new Map(collections.map((c) => [c.id, c.name]));
  const buckets = new Map<string, DriveDuplicateGroup>();

  const addItem = (item: {
    fileId: string;
    title: string;
    md5?: string;
    size?: number;
    collectionId: string;
    sourceFolder: string;
    mediaType: 'audio' | 'video';
  }) => {
    const matchType: 'md5' | 'name-size' = item.md5 ? 'md5' : 'name-size';
    const key = item.md5
      ? `md5:${item.md5}`
      : `ns:${item.title.toLowerCase().trim()}::${item.size || 0}`;

    let group = buckets.get(key);
    if (!group) {
      group = {
        key,
        matchType,
        fileName: item.title,
        fileSizeBytes: item.size,
        occurrences: [],
      };
      buckets.set(key, group);
    }

    if (!group.occurrences.some((o) => o.fileId === item.fileId && o.collectionId === item.collectionId)) {
      group.occurrences.push({
        fileId: item.fileId,
        title: item.title,
        collectionId: item.collectionId,
        collectionName: colNameById.get(item.collectionId) || item.collectionId,
        sourceFolder: item.sourceFolder,
        mediaType: item.mediaType,
      });
    }
  };

  for (const album of driveAlbums) {
    for (const t of album.tracks) {
      if (t.origin !== 'google-drive' || !t.driveFileId || !t.driveCollectionId) continue;
      addItem({
        fileId: t.driveFileId,
        title: t.title,
        md5: t.md5Checksum,
        size: t.fileSizeBytes,
        collectionId: t.driveCollectionId,
        sourceFolder: t.sourceFolder || album.title,
        mediaType: 'audio',
      });
    }
  }

  for (const v of driveVideos) {
    addItem({
      fileId: v.driveFileId,
      title: v.title,
      md5: v.md5Checksum,
      size: v.fileSizeBytes,
      collectionId: v.driveCollectionId,
      sourceFolder: v.sourceFolder,
      mediaType: 'video',
    });
  }

  return Array.from(buckets.values()).filter((g) => g.occurrences.length > 1);
}

// Authorized in-memory media stream cache (cleared on sign-out, bounded to avoid RAM bloat)
const mediaBlobCache = new Map<string, string>();
const MAX_MEDIA_CACHE = 8;

export function clearDriveMediaCache() {
  for (const url of mediaBlobCache.values()) {
    URL.revokeObjectURL(url);
  }
  mediaBlobCache.clear();
}

/**
 * Fetches authorized audio or video bytes from Google Drive API v3 (files.get?alt=media)
 * using the in-memory OAuth Bearer token and returns an ObjectURL playable by HTMLAudioElement / HTMLVideoElement.
 */
export async function fetchAuthorizedDriveMediaUrl(
  driveFileId: string,
  mimeType?: string,
  signal?: AbortSignal
): Promise<string> {
  const cached = mediaBlobCache.get(driveFileId);
  if (cached) return cached;

  const token = getDriveAccessToken();
  if (!token) {
    throw new DriveAuthExpiredError(
      'Conecte sua conta Google no Painel Administrativo para reproduzir arquivos do Google Drive.'
    );
  }

  const res = await fetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(driveFileId)}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    }
  );

  if (res.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthExpiredError();
  }

  if (res.status === 403) {
    throw new Error(
      'Acesso negado (403) pelo Google Drive: verifique as permissões ou restrições de download deste arquivo.'
    );
  }

  if (!res.ok) {
    throw new Error(`Erro HTTP ${res.status} ao carregar mídia autorizada do Google Drive.`);
  }

  const rawBlob = await res.blob();
  const typedBlob =
    mimeType && rawBlob.type !== mimeType ? new Blob([rawBlob], { type: mimeType }) : rawBlob;
  const objectUrl = URL.createObjectURL(typedBlob);

  // Evict oldest cached media URL to keep memory lean
  if (mediaBlobCache.size >= MAX_MEDIA_CACHE) {
    const oldestKey = mediaBlobCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = mediaBlobCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      mediaBlobCache.delete(oldestKey);
    }
  }

  mediaBlobCache.set(driveFileId, objectUrl);
  return objectUrl;
}
