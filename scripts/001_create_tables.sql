-- OshiCare Database Schema
-- Tables for user profiles, oshi (favorite artists), schedules, and push subscriptions

-- Profiles table (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles_delete_own" ON public.profiles FOR DELETE USING (auth.uid() = id);

-- User's Oshi (favorite artists) table
CREATE TABLE IF NOT EXISTS public.user_oshi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  spotify_artist_id TEXT NOT NULL,
  artist_name TEXT NOT NULL,
  artist_image_url TEXT,
  genres TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, spotify_artist_id)
);

ALTER TABLE public.user_oshi ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_oshi_select_own" ON public.user_oshi FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "user_oshi_insert_own" ON public.user_oshi FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_oshi_update_own" ON public.user_oshi FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "user_oshi_delete_own" ON public.user_oshi FOR DELETE USING (auth.uid() = user_id);

-- Oshi Schedules table (events, concerts, TV appearances, etc.)
CREATE TABLE IF NOT EXISTS public.oshi_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_oshi_id UUID NOT NULL REFERENCES public.user_oshi(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('live', 'tv', 'release', 'other')),
  start_datetime TIMESTAMPTZ NOT NULL,
  end_datetime TIMESTAMPTZ,
  location TEXT,
  url TEXT,
  remind_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.oshi_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "oshi_schedules_select_own" ON public.oshi_schedules FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "oshi_schedules_insert_own" ON public.oshi_schedules FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "oshi_schedules_update_own" ON public.oshi_schedules FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "oshi_schedules_delete_own" ON public.oshi_schedules FOR DELETE USING (auth.uid() = user_id);

-- Push Subscriptions table (for PWA notifications)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, endpoint)
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "push_subscriptions_select_own" ON public.push_subscriptions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "push_subscriptions_insert_own" ON public.push_subscriptions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "push_subscriptions_delete_own" ON public.push_subscriptions FOR DELETE USING (auth.uid() = user_id);

-- Indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_user_oshi_user_id ON public.user_oshi(user_id);
CREATE INDEX IF NOT EXISTS idx_oshi_schedules_user_id ON public.oshi_schedules(user_id);
CREATE INDEX IF NOT EXISTS idx_oshi_schedules_user_oshi_id ON public.oshi_schedules(user_oshi_id);
CREATE INDEX IF NOT EXISTS idx_oshi_schedules_start_datetime ON public.oshi_schedules(start_datetime);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
