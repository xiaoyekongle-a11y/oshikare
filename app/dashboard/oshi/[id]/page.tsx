import { createClient } from "@/lib/supabase/server"
import { notFound } from "next/navigation"
import { OshiHeader } from "@/components/oshi-header"
import { ScheduleList } from "@/components/schedule-list"
import { AddScheduleDialog } from "@/components/add-schedule-dialog"

interface OshiDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function OshiDetailPage({ params }: OshiDetailPageProps) {
  const { id } = await params
  const supabase = await createClient()

  // 認証ユーザーを取得
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    notFound()
  }

  // user_idフィルタを追加してRLSと整合性を確保
  const { data: oshi, error: oshiError } = await supabase
    .from("user_oshi")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (oshiError) {
    console.error("Error fetching oshi:", oshiError)
  }

  if (!oshi) {
    notFound()
  }

  const { data: schedules, error: schedulesError } = await supabase
    .from("oshi_schedules")
    .select("*")
    .eq("user_oshi_id", id)
    .eq("user_id", user.id)
    .order("event_date", { ascending: true })

  if (schedulesError) {
    console.error("Error fetching schedules:", schedulesError)
  }

  return (
    <div className="space-y-6">
      <OshiHeader oshi={oshi} />
      
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">スケジュール</h2>
        <AddScheduleDialog oshiId={oshi.id} />
      </div>

      <ScheduleList schedules={schedules || []} oshiColor={oshi.color} />
    </div>
  )
}
