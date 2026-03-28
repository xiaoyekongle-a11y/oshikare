-- User's Oshi (favorite artists) table
CREATE TABLE IF NOT EXISTS public.user_oshi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  spotify_artist_id TEXT NOT NULL,
  artist_name TEXT NOT NULL,
  artist_image_url TEXT,
  color TEXT DEFAULT '#FF6B9D',
  notify_enabled BOOLEAN DEFAULT true,
  genres TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, spotify_artist_id)
);

ALTER TABLE public.user_oshi ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_oshi_select_own" ON public.user_oshi;
DROP POLICY IF EXISTS "user_oshi_insert_own" ON public.user_oshi;
DROP POLICY IF EXISTS "user_oshi_update_own" ON public.user_oshi;
DROP POLICY IF EXISTS "user_oshi_delete_own" ON public.user_oshi;

CREATE POLICY "user_oshi_select_own" ON public.user_oshi FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "user_oshi_insert_own" ON public.user_oshi FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_oshi_update_own" ON public.user_oshi FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "user_oshi_delete_own" ON public.user_oshi FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_user_oshi_user_id ON public.user_oshi(user_id);
