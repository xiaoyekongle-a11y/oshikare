-- 006: Sync schema between SQL definitions and application code
-- user_oshi テーブルに color, notify_enabled カラムを追加
ALTER TABLE public.user_oshi ADD COLUMN IF NOT EXISTS color TEXT DEFAULT '#FF6B9D';
ALTER TABLE public.user_oshi ADD COLUMN IF NOT EXISTS notify_enabled BOOLEAN DEFAULT true;

-- oshi_schedules テーブルに event_date, event_time カラムを追加（コードが使用するカラム名に合わせる）
ALTER TABLE public.oshi_schedules ADD COLUMN IF NOT EXISTS event_date DATE;
ALTER TABLE public.oshi_schedules ADD COLUMN IF NOT EXISTS event_time TIME;

-- 既存の start_datetime データがあれば event_date/event_time へコピー
UPDATE public.oshi_schedules
SET event_date = start_datetime::date,
    event_time = start_datetime::time
WHERE event_date IS NULL AND start_datetime IS NOT NULL;

-- event_type の CHECK 制約を更新（broadcast, event を追加）
ALTER TABLE public.oshi_schedules DROP CONSTRAINT IF EXISTS oshi_schedules_event_type_check;
ALTER TABLE public.oshi_schedules ADD CONSTRAINT oshi_schedules_event_type_check
  CHECK (event_type IN ('live', 'tv', 'release', 'broadcast', 'event', 'other'));
