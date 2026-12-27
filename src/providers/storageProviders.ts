import { z } from 'zod';
import { checkBrowserAudioFormatSupport } from '../audio/audioEngine';
import type { Album, StorageProviderCapabilities, Track } from '../types/music';
import { generatePopArtCoverDataUrl } from '../utils/popArtCover';

/**
 * Storage provider architecture prepared for Phase 2 expansion without mocking unconfigured APIs.
 */
export const STORAGE_PROVIDERS: StorageProviderCapabilities[] = [
  {
    id: 'demo-synth',
    label: 'STALO Demo Studio (PCM Web Audio)',
    status: 'active',
    supportsRangeStreaming: true,
    supportsFolderSync: false,
    description: 'Catálogo original sintetizado em WAV estéreo real diretamente no navegador.',
  },
  {
    id: 'local-upload',
    label: 'Upload Local de Áudio',
    status: 'active',
    supportsRangeStreaming: true,
    supportsFolderSync: false,
    description: 'Importação direta de MP3, WAV, M4A, AAC, OGG e FLAC do seu dispositivo.',
  },
  {
    id: 'google-drive',
    label: 'Google Drive API v3 (OAuth 2.0)',
    status: 'active',
    supportsRangeStreaming: true,
    supportsFolderSync: true,
    description: 'Sincronização autenticada de múltiplas coleções via files.list e reprodução autorizada (files.get?alt=media).',
  },
  {
    id: 'supabase-storage',
    label: 'Supabase Storage',
    status: 'ready-for-phase-2',
    supportsRangeStreaming: true,
    supportsFolderSync: false,
    description: 'Armazenamento privado de objetos com URLs assinadas para coleções autorizadas.',
  },
  {
    id: 'cloudflare-r2',
    label: 'Cloudflare R2',
    status: 'ready-for-phase-2',
    supportsRangeStreaming: true,
    supportsFolderSync: false,
    description: 'Distribuição escalável de alto volume sem taxas de saída para grandes catálogos.',
  },
];

export const LocalUploadMetadataSchema = z.object({
  title: z.string().min(1).max(120),
  artist: z.string().min(1).max(120),
  albumTitle: z.string().min(1).max(120),
  genre: z.string().min(1).max(60),
  year: z.number().int().min(1920).max(2035),
});

function parseFilenameMetadata(filename: string): {
  title: string;
  artist: string;
  trackNumber: number;
} {
  const withoutExt = filename.replace(/\.[^/.]+$/, '').trim();
  const trackNumMatch = withoutExt.match(/^(\d{1,2})[\s._-]+(.+)$/);
  const trackNumber = trackNumMatch ? parseInt(trackNumMatch[1], 10) : 1;
  const cleaned = (trackNumMatch ? trackNumMatch[2] : withoutExt).replace(/_/g, ' ').trim();

  if (cleaned.includes(' - ')) {
    const [artistPart, ...titleParts] = cleaned.split(' - ');
    return {
      artist: artistPart.trim() || 'Artista Local',
      title: titleParts.join(' - ').trim() || cleaned,
      trackNumber,
    };
  }

  return {
    artist: 'Acervo Local',
    title: cleaned || 'Faixa Sem Título',
    trackNumber,
  };
}

function probeAudioDuration(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    const cleanup = () => {
      audio.src = '';
      audio.remove();
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(180);
    }, 3000);

    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : 180;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(180);
    };
    audio.src = objectUrl;
  });
}

export interface LocalImportResult {
  importedTracks: Track[];
  createdAlbum: Album | null;
  rejected: Array<{ fileName: string; reason: string }>;
}

/**
 * Parses real user-selected audio files, checks codec compatibility, reads real duration,
 * and groups loose tracks into a playable Pop Art vinyl compilation album.
 */
export async function importLocalAudioFiles(
  files: FileList | File[],
  options?: { albumTitle?: string; genre?: string; year?: number }
): Promise<LocalImportResult> {
  const fileArray = Array.from(files);
  const rejected: Array<{ fileName: string; reason: string }> = [];
  const validFiles: Array<{ file: File; format: string }> = [];

  for (const file of fileArray) {
    const check = checkBrowserAudioFormatSupport(file);
    if (!check.supported) {
      rejected.push({ fileName: file.name, reason: check.reason || 'Formato não suportado.' });
    } else {
      validFiles.push({ file, format: check.format });
    }
  }

  if (validFiles.length === 0) {
    return { importedTracks: [], createdAlbum: null, rejected };
  }

  const nowIso = new Date().toISOString();
  const albumId = `alb-local-${Date.now()}`;
  const firstParsed = parseFilenameMetadata(validFiles[0].file.name);
  const year = options?.year || new Date().getFullYear();
  const decade = `${Math.floor(year / 10) * 10}s`;
  const genre = options?.genre?.trim() || 'Acervo Local';
  const albumTitle =
    options?.albumTitle?.trim() ||
    (validFiles.length === 1 ? firstParsed.title : `Coletânea Local (${validFiles.length} faixas)`);
  const albumArtist = validFiles.length === 1 ? firstParsed.artist : 'Vários Artistas (Local)';

  const validated = LocalUploadMetadataSchema.parse({
    title: firstParsed.title,
    artist: albumArtist,
    albumTitle,
    genre,
    year,
  });

  const coverUrl = generatePopArtCoverDataUrl(validated.albumTitle, validated.artist);
  const importedTracks: Track[] = [];

  for (let i = 0; i < validFiles.length; i++) {
    const { file, format } = validFiles[i];
    const parsed = parseFilenameMetadata(file.name);
    const objectUrl = URL.createObjectURL(file);
    const duration = await probeAudioDuration(objectUrl);

    importedTracks.push({
      id: `trk-local-${Date.now()}-${i}`,
      albumId,
      title: parsed.title,
      artist: parsed.artist,
      albumTitle: validated.albumTitle,
      genre: validated.genre,
      year: validated.year,
      decade,
      duration,
      trackNumber: parsed.trackNumber || i + 1,
      discNumber: 1,
      format,
      fileSizeBytes: file.size,
      bitrateKbps: duration > 0 ? Math.round((file.size * 8) / duration / 1000) : undefined,
      coverUrl,
      origin: 'local-upload',
      originScope: 'Nacional',
      sourceFolder: 'Dispositivo Local',
      audioUrl: objectUrl,
      playCount: 0,
      addedAt: nowIso,
    });
  }

  const createdAlbum: Album = {
    id: albumId,
    title: validated.albumTitle,
    artist: validated.artist,
    genre: validated.genre,
    year: validated.year,
    decade,
    originScope: 'Nacional',
    shelfCategory: 'Importados Locais',
    collectionTag: 'Meu Acervo Local',
    coverUrl,
    accentColor: '#A2D9F7',
    spineColor: '#FF408F',
    isNewRelease: true,
    catalogCode: `LOCAL-${String(Date.now()).slice(-3)}`,
    licenseNote: 'Arquivo local carregado pelo usuário — reprodução estritamente privada neste navegador.',
    linerNotes: `Disco compilado automaticamente a partir de ${importedTracks.length} arquivo(s) de áudio local validados pelo motor Web Audio.`,
    tracks: importedTracks,
  };

  return { importedTracks, createdAlbum, rejected };
}
