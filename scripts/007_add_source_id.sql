-- 007: oshi_schedules にデータソース管理カラムを追加
-- Spotify等から自動取得したスケジュールの重複チェック用

-- source: データソース識別 ('spotify', 'manual' 等)
ALTER TABLE public.oshi_schedules ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'manual';

-- source_id: 外部サービスのID (Spotify Album ID 等)
ALTER TABLE public.oshi_schedules ADD COLUMN IF NOT EXISTS source_id TEXT;

-- 同じオシに同じソースのイベントが重複登録されないようにユニークインデックス
CREATE UNIQUE INDEX IF NOT EXISTS idx_oshi_schedules_source_unique
  ON public.oshi_schedules(user_oshi_id, source, source_id)
  WHERE source_id IS NOT NULL;
