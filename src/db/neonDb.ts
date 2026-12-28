/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

// Configure Neon serverless WebSockets for Node runtime
neonConfig.webSocketConstructor = ws;

const connectionString = process.env.DATABASE_URL;
const unpooledConnectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

export const pool = connectionString ? new Pool({ connectionString }) : null;
export const unpooledPool = unpooledConnectionString ? new Pool({ connectionString: unpooledConnectionString }) : null;

export async function checkNeonHealth(): Promise<{ connected: boolean; version?: string; error?: string }> {
  if (!pool) {
    return { connected: false, error: 'DATABASE_URL is not configured (Running in Resilient Demo Mode).' };
  }
  try {
    const client = await pool.connect();
    const res = await client.query('SELECT version();');
    client.release();
    return { connected: true, version: res.rows[0]?.version };
  } catch (err) {
    return { connected: false, error: err instanceof Error ? err.message : 'Unknown database connection error' };
  }
}

const PORTABLE_SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid TEXT UNIQUE,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'listener' CHECK (role IN ('admin', 'listener')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS genres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#A2D9F7',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  normalized_name TEXT UNIQUE NOT NULL,
  origin_scope TEXT NOT NULL DEFAULT 'Internacional' CHECK (origin_scope IN ('Nacional', 'Internacional')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  playback_authorized BOOLEAN NOT NULL DEFAULT FALSE,
  license_type TEXT NOT NULL DEFAULT 'private-personal',
  license_reference TEXT,
  owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shelves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sector_code TEXT UNIQUE NOT NULL,
  genre_id UUID REFERENCES genres(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES collections(id) ON DELETE SET NULL,
  position_x DOUBLE PRECISION NOT NULL DEFAULT 0,
  position_z DOUBLE PRECISION NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  genre_id UUID REFERENCES genres(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES collections(id) ON DELETE SET NULL,
  shelf_id UUID REFERENCES shelves(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  release_year INTEGER CHECK (release_year >= 1900 AND release_year <= 2100),
  decade TEXT,
  cover_url TEXT,
  catalog_code TEXT,
  is_rare BOOLEAN NOT NULL DEFAULT FALSE,
  is_new_release BOOLEAN NOT NULL DEFAULT FALSE,
  liner_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drive_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_email TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'google_drive' CHECK (provider IN ('google_drive', 'cloudflare_r2', 'supabase_storage', 'local_demo')),
  external_folder_id TEXT NOT NULL,
  folder_name TEXT NOT NULL,
  folder_url TEXT,
  collection_id UUID REFERENCES collections(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_folder_id)
);

CREATE TABLE IF NOT EXISTS sync_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_source_id UUID NOT NULL REFERENCES drive_sources(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'paused', 'completed', 'failed')),
  page_token TEXT,
  total_scanned INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_queue_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_job_id UUID NOT NULL REFERENCES sync_jobs(id) ON DELETE CASCADE,
  drive_source_id UUID NOT NULL REFERENCES drive_sources(id) ON DELETE CASCADE,
  folder_id TEXT NOT NULL,
  folder_path TEXT NOT NULL,
  page_token TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  items_processed INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  album_id UUID REFERENCES albums(id) ON DELETE SET NULL,
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  genre_id UUID REFERENCES genres(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES collections(id) ON DELETE SET NULL,
  drive_source_id UUID REFERENCES drive_sources(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'google_drive' CHECK (provider IN ('google_drive', 'cloudflare_r2', 'supabase_storage', 'local_demo')),
  external_file_id TEXT NOT NULL,
  source_folder_path TEXT,
  title TEXT NOT NULL,
  track_number INTEGER DEFAULT 1,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  audio_format TEXT NOT NULL,
  file_size_bytes BIGINT,
  content_hash TEXT,
  release_year INTEGER,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_file_id)
);

CREATE TABLE IF NOT EXISTS track_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id UUID UNIQUE NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  rights_holder TEXT NOT NULL,
  license_scope TEXT NOT NULL DEFAULT 'private_only' CHECK (license_scope IN ('private_only', 'authorized_stream', 'creative_commons', 'original_work')),
  documentation_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tracks_title_trgm ON tracks USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_artists_name_trgm ON artists USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_albums_title_trgm ON albums USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_tracks_external_file ON tracks(provider, external_file_id);
`;
