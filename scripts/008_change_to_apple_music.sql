-- Spotifyからの乗り換えのため、既存のspotify_artist_idを削除しapple_music_artist_idを追加
ALTER TABLE public.user_oshi 
  DROP COLUMN IF EXISTS spotify_artist_id CASCADE;

ALTER TABLE public.user_oshi 
  ADD COLUMN IF NOT EXISTS apple_music_artist_id TEXT;

-- 既存のUNIQUE制約の代わりに追加
ALTER TABLE public.user_oshi 
  ADD CONSTRAINT user_oshi_apple_music_unique UNIQUE(user_id, apple_music_artist_id);
