-- =============================================================================
-- STALO RECORDS — SCALE 150K ITEMS MIGRATION (002)
-- Incremental non-destructive migration supporting persistent folder queues,
-- pageTokens for deep pagination, idempotent batches, and license verification.
-- =============================================================================

-- 1. PERSISTENT FOLDER QUEUE & PAGINATION CURSORS FOR DEEP DRIVE SYNC (>120 folders / 150k items)
CREATE TABLE IF NOT EXISTS public.sync_queue_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_job_id UUID NOT NULL REFERENCES public.sync_jobs(id) ON DELETE CASCADE,
  drive_source_id UUID NOT NULL REFERENCES public.drive_sources(id) ON DELETE CASCADE,
  folder_id TEXT NOT NULL,
  folder_path TEXT NOT NULL,
  page_token TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  items_processed INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. STORAGE PROVIDER ABSTRACTION CONFIGURATION (Prepared for Cloudflare R2 / Supabase Storage migration)
CREATE TABLE IF NOT EXISTS public.storage_providers_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_name TEXT UNIQUE NOT NULL CHECK (provider_name IN ('google_drive', 'cloudflare_r2', 'supabase_storage', 'local_demo')),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  endpoint_url TEXT,
  bucket_name TEXT,
  credentials_encrypted TEXT, -- Encrypted at rest via pgcrypto / backend vault
  config_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. ENHANCED INDEXES FOR HIGH-PERFORMANCE 150K ITEM PAGINATION & SERVER-SIDE SEARCH
CREATE INDEX IF NOT EXISTS idx_sync_queue_job_status ON public.sync_queue_items(sync_job_id, status);
CREATE INDEX IF NOT EXISTS idx_tracks_provider_file_id ON public.tracks(provider, external_file_id);
CREATE INDEX IF NOT EXISTS idx_tracks_collection_search ON public.tracks(collection_id, is_available);
CREATE INDEX IF NOT EXISTS idx_albums_release_year ON public.albums(release_year DESC);
CREATE INDEX IF NOT EXISTS idx_track_licenses_track_scope ON public.track_licenses(track_id, license_scope);

-- 4. SERVER-SIDE TRACK AUTHORIZATION CHECK FUNCTION
CREATE OR REPLACE FUNCTION public.validate_track_streaming_authorization(p_track_id UUID, p_user_id UUID DEFAULT NULL)
RETURNS BOOLEAN AS $$
DECLARE
  v_authorized BOOLEAN := FALSE;
  v_is_public BOOLEAN := FALSE;
  v_license_scope TEXT := 'private_only';
  v_user_role TEXT := 'listener';
BEGIN
  -- Check if user is admin
  IF p_user_id IS NOT NULL THEN
    SELECT role INTO v_user_role FROM public.profiles WHERE id = p_user_id;
    IF v_user_role = 'admin' THEN
      RETURN TRUE;
    END IF;
  END IF;

  -- Check collection public status & track license
  SELECT c.is_public AND c.playback_authorized, COALESCE(tl.license_scope, 'private_only')
  INTO v_is_public, v_license_scope
  FROM public.tracks t
  JOIN public.collections c ON c.id = t.collection_id
  LEFT JOIN public.track_licenses tl ON tl.track_id = t.id
  WHERE t.id = p_track_id AND t.is_available = TRUE;

  IF v_is_public AND (v_license_scope = 'authorized_stream' OR v_license_scope = 'creative_commons' OR v_license_scope = 'original_work') THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;
