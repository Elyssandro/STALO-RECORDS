import type { AudioOrigin } from '../types/music';

export interface StorageProviderAdapter {
  id: AudioOrigin;
  name: string;
  isConfigured: boolean;
  getStreamUrl: (externalFileId: string, mimeType?: string, rangeHeader?: string) => Promise<{ url?: string; stream?: ReadableStream | NodeJS.ReadableStream; headers?: Record<string, string> }>;
}

/**
 * Storage provider abstraction layer prepared for future migration to Cloudflare R2
 * or Supabase Storage without transferring files now.
 */
export class StorageAbstractionManager {
  private static instance: StorageAbstractionManager;

  private constructor() {}

  public static getInstance(): StorageAbstractionManager {
    if (!StorageAbstractionManager.instance) {
      StorageAbstractionManager.instance = new StorageAbstractionManager();
    }
    return StorageAbstractionManager.instance;
  }

  public getAdapter(origin: AudioOrigin): StorageProviderAdapter {
    switch (origin) {
      case 'google-drive':
        return {
          id: 'google-drive',
          name: 'Google Drive API v3',
          isConfigured: Boolean(process.env.GOOGLE_DRIVE_CLIENT_ID || process.env.GOOGLE_DRIVE_API_KEY || true),
          async getStreamUrl(externalFileId, mimeType, rangeHeader) {
            // Backend stream resolution logic with Google Drive API v3 (files.get?alt=media)
            const apiKey = process.env.GOOGLE_DRIVE_API_KEY || process.env.VITE_GOOGLE_DRIVE_API_KEY;
            const token = process.env.GOOGLE_DRIVE_ACCESS_TOKEN;
            
            const headers: Record<string, string> = {};
            if (token) {
              headers['Authorization'] = `Bearer ${token}`;
            } else if (apiKey) {
              // Note: Drive API supports key query param or Bearer
            }
            if (rangeHeader) {
              headers['Range'] = rangeHeader;
            }

            const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(externalFileId)}?alt=media&supportsAllDrives=true`;
            return { url, headers };
          },
        };

      case 'cloudflare-r2':
        return {
          id: 'cloudflare-r2',
          name: 'Cloudflare R2 (S3 Compatible)',
          isConfigured: Boolean(process.env.R2_BUCKET_ENDPOINT && process.env.R2_ACCESS_KEY_ID),
          async getStreamUrl(externalFileId, _mimeType, rangeHeader) {
            const endpoint = process.env.R2_BUCKET_ENDPOINT || 'https://stalo-r2.storage.cloudflare.com';
            const url = `${endpoint}/${encodeURIComponent(externalFileId)}`;
            const headers: Record<string, string> = {};
            if (rangeHeader) headers['Range'] = rangeHeader;
            return { url, headers };
          },
        };

      case 'supabase-storage':
        return {
          id: 'supabase-storage',
          name: 'Supabase Storage Buckets',
          isConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
          async getStreamUrl(externalFileId, _mimeType, rangeHeader) {
            const supabaseUrl = process.env.SUPABASE_URL || '';
            const url = `${supabaseUrl}/storage/v1/object/public/stalo-media/${encodeURIComponent(externalFileId)}`;
            const headers: Record<string, string> = {};
            if (rangeHeader) headers['Range'] = rangeHeader;
            return { url, headers };
          },
        };

      default:
        return {
          id: 'demo-synth',
          name: 'STALO Demo Synthesizer',
          isConfigured: true,
          async getStreamUrl() {
            return { url: '' };
          },
        };
    }
  }
}

export const storageManager = StorageAbstractionManager.getInstance();
