-- Oshi Schedules table (events, concerts, TV appearances, etc.)
CREATE TABLE IF NOT EXISTS public.oshi_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_oshi_id UUID NOT NULL REFERENCES public.user_oshi(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('live', 'tv', 'release', 'broadcast', 'event', 'other')),
  event_date DATE NOT NULL,
  event_time TIME,
  location TEXT,
  url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.oshi_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "oshi_schedules_select_own" ON public.oshi_schedules;
DROP POLICY IF EXISTS "oshi_schedules_insert_own" ON public.oshi_schedules;
DROP POLICY IF EXISTS "oshi_schedules_update_own" ON public.oshi_schedules;
DROP POLICY IF EXISTS "oshi_schedules_delete_own" ON public.oshi_schedules;

CREATE POLICY "oshi_schedules_select_own" ON public.oshi_schedules FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "oshi_schedules_insert_own" ON public.oshi_schedules FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "oshi_schedules_update_own" ON public.oshi_schedules FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "oshi_schedules_delete_own" ON public.oshi_schedules FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_oshi_schedules_user_id ON public.oshi_schedules(user_id);
CREATE INDEX IF NOT EXISTS idx_oshi_schedules_user_oshi_id ON public.oshi_schedules(user_oshi_id);
CREATE INDEX IF NOT EXISTS idx_oshi_schedules_event_date ON public.oshi_schedules(event_date);
