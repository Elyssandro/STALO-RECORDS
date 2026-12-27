-- =============================================================================
-- STALO RECORDS — MUSIC IS ART!
-- Initial PostgreSQL / Supabase Migration (All 17 Production Tables + RLS)
-- Catalog is PRIVATE by default until explicitly authorized for public playback.
-- Audio binaries are NEVER stored in database tables (external providers only).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'listener' CHECK (role IN ('admin', 'listener')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. GENRES
CREATE TABLE IF NOT EXISTS public.genres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#A2D9F7',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. ARTISTS
CREATE TABLE IF NOT EXISTS public.artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  normalized_name TEXT UNIQUE NOT NULL,
  origin_scope TEXT NOT NULL DEFAULT 'Internacional' CHECK (origin_scope IN ('Nacional', 'Internacional')),
  musicbrainz_id TEXT,
  biography TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. COLLECTIONS (Private by default with explicit licensing fields)
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  playback_authorized BOOLEAN NOT NULL DEFAULT FALSE,
  license_type TEXT NOT NULL DEFAULT 'private-personal',
  license_reference TEXT,
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. SHELVES (3D & 2D Store Organization)
CREATE TABLE IF NOT EXISTS public.shelves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sector_code TEXT UNIQUE NOT NULL,
  genre_id UUID REFERENCES public.genres(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES public.collections(id) ON DELETE SET NULL,
  position_x DOUBLE PRECISION NOT NULL DEFAULT 0,
  position_z DOUBLE PRECISION NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ALBUMS
CREATE TABLE IF NOT EXISTS public.albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES public.artists(id) ON DELETE CASCADE,
  genre_id UUID REFERENCES public.genres(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES public.collections(id) ON DELETE SET NULL,
  shelf_id UUID REFERENCES public.shelves(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  release_year INTEGER CHECK (release_year >= 1900 AND release_year <= 2100),
  decade TEXT,
  cover_url TEXT,
  procedural_seed INTEGER,
  catalog_code TEXT,
  is_rare BOOLEAN NOT NULL DEFAULT FALSE,
  is_new_release BOOLEAN NOT NULL DEFAULT FALSE,
  liner_notes TEXT,
  musicbrainz_release_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (artist_id, title)
);

-- 7. DRIVE SOURCES (Google Drive Folders / Storage Providers)
CREATE TABLE IF NOT EXISTS public.drive_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'google_drive' CHECK (provider IN ('google_drive', 'cloudflare_r2', 'supabase_storage', 'local_demo')),
  external_folder_id TEXT NOT NULL,
  folder_name TEXT NOT NULL,
  folder_url TEXT,
  collection_id UUID REFERENCES public.collections(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_folder_id)
);

-- 8. SYNC JOBS (Batch & Resumable Catalog Sync)
CREATE TABLE IF NOT EXISTS public.sync_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_source_id UUID NOT NULL REFERENCES public.drive_sources(id) ON DELETE CASCADE,
  triggered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'paused', 'completed', 'failed')),
  page_token TEXT,
  total_scanned INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  removed_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. TRACKS (Metadata & External Pointer Only — Idempotent by provider + external_file_id)
CREATE TABLE IF NOT EXISTS public.tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  album_id UUID REFERENCES public.albums(id) ON DELETE SET NULL,
  artist_id UUID NOT NULL REFERENCES public.artists(id) ON DELETE CASCADE,
  genre_id UUID REFERENCES public.genres(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES public.collections(id) ON DELETE SET NULL,
  drive_source_id UUID REFERENCES public.drive_sources(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'google_drive' CHECK (provider IN ('google_drive', 'cloudflare_r2', 'supabase_storage', 'local_demo')),
  external_file_id TEXT NOT NULL,
  source_folder_path TEXT,
  title TEXT NOT NULL,
  track_number INTEGER DEFAULT 1,
  disc_number INTEGER DEFAULT 1,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  bitrate_kbps INTEGER,
  audio_format TEXT NOT NULL,
  mime_type TEXT,
  file_size_bytes BIGINT,
  content_hash TEXT,
  release_year INTEGER,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  last_modified_remote TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_file_id)
);

-- 10. TRACK LICENSES (Explicit Streaming Authorization Ledger)
CREATE TABLE IF NOT EXISTS public.track_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id UUID UNIQUE NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  rights_holder TEXT NOT NULL,
  license_scope TEXT NOT NULL DEFAULT 'private_only' CHECK (license_scope IN ('private_only', 'authorized_stream', 'creative_commons', 'original_work')),
  documentation_note TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. PLAYLISTS
CREATE TABLE IF NOT EXISTS public.playlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  accent_color TEXT NOT NULL DEFAULT '#FF408F',
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. PLAYLIST TRACKS
CREATE TABLE IF NOT EXISTS public.playlist_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id UUID NOT NULL REFERENCES public.playlists(id) ON DELETE CASCADE,
  track_id UUID NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (playlist_id, track_id)
);

-- 13. FAVORITES
CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  track_id UUID REFERENCES public.tracks(id) ON DELETE CASCADE,
  album_id UUID REFERENCES public.albums(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((track_id IS NOT NULL) <> (album_id IS NOT NULL))
);

-- 14. PLAYBACK HISTORY
CREATE TABLE IF NOT EXISTS public.playback_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  track_id UUID NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  played_seconds INTEGER NOT NULL DEFAULT 0,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. USER PREFERENCES
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
  turntable_color TEXT NOT NULL DEFAULT 'baby-blue',
  graphics_quality TEXT NOT NULL DEFAULT 'balanced' CHECK (graphics_quality IN ('economic', 'balanced', 'high', 'ultra')),
  listening_room_mode TEXT NOT NULL DEFAULT 'relax',
  vinyl_effect BOOLEAN NOT NULL DEFAULT TRUE,
  crossfade_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  battery_saver BOOLEAN NOT NULL DEFAULT FALSE,
  eq_json JSONB NOT NULL DEFAULT '{"band60":0,"band230":0,"band910":0,"band3600":0,"band12000":0}'::JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. LISTENING STATISTICS
CREATE TABLE IF NOT EXISTS public.listening_statistics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  track_id UUID NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  play_count INTEGER NOT NULL DEFAULT 0,
  total_listen_seconds BIGINT NOT NULL DEFAULT 0,
  last_played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, track_id)
);

-- 17. AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- PERFORMANCE & SEARCH INDEXES
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_tracks_title_trgm ON public.tracks USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_artists_name_trgm ON public.artists USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_albums_title_trgm ON public.albums USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_tracks_album_id ON public.tracks(album_id);
CREATE INDEX IF NOT EXISTS idx_tracks_collection_id ON public.tracks(collection_id);
CREATE INDEX IF NOT EXISTS idx_tracks_content_hash ON public.tracks(content_hash);
CREATE INDEX IF NOT EXISTS idx_playback_history_user_date ON public.playback_history(user_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_listening_stats_user_plays ON public.listening_statistics(user_id, play_count DESC);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) — Private Catalog By Default
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playlist_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playback_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listening_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.track_licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE POLICY "Profiles: self read" ON public.profiles FOR SELECT USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "Profiles: self update" ON public.profiles FOR UPDATE USING (id = auth.uid());

CREATE POLICY "Collections: authorized public or owner/admin" ON public.collections
  FOR SELECT USING ((is_public = TRUE AND playback_authorized = TRUE) OR owner_id = auth.uid() OR public.is_admin());
CREATE POLICY "Collections: admin manage" ON public.collections
  FOR ALL USING (public.is_admin());

CREATE POLICY "Tracks: authorized public collection or admin" ON public.tracks
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.collections c
      WHERE c.id = tracks.collection_id AND c.is_public = TRUE AND c.playback_authorized = TRUE
    )
  );
CREATE POLICY "Tracks: admin manage" ON public.tracks FOR ALL USING (public.is_admin());

CREATE POLICY "Drive sources: admin only" ON public.drive_sources FOR ALL USING (public.is_admin());
CREATE POLICY "Sync jobs: admin only" ON public.sync_jobs FOR ALL USING (public.is_admin());
CREATE POLICY "Audit logs: admin read" ON public.audit_logs FOR SELECT USING (public.is_admin());

CREATE POLICY "Playlists: owner or public read" ON public.playlists
  FOR SELECT USING (user_id = auth.uid() OR is_public = TRUE);
CREATE POLICY "Playlists: owner write" ON public.playlists
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "Favorites: owner all" ON public.favorites FOR ALL USING (user_id = auth.uid());
CREATE POLICY "History: owner all" ON public.playback_history FOR ALL USING (user_id = auth.uid());
CREATE POLICY "Preferences: owner all" ON public.user_preferences FOR ALL USING (user_id = auth.uid());
CREATE POLICY "Statistics: owner all" ON public.listening_statistics FOR ALL USING (user_id = auth.uid());
