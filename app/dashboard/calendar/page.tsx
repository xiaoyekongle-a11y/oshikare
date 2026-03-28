import { createClient } from "@/lib/supabase/server"
import { CalendarView } from "@/components/calendar-view"

export default async function CalendarPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  // Fetch all oshi with their schedules
  const { data: oshiList } = await supabase
    .from("user_oshi")
    .select(`
      id,
      artist_name,
      color,
      oshi_schedules (
        id,
        title,
        event_type,
        event_date,
        event_time,
        location
      )
    `)
    .eq("user_id", user!.id)
    .order("created_at", { ascending: false })

  // Flatten schedules with oshi info
  const allSchedules = (oshiList || []).flatMap(oshi => 
    (oshi.oshi_schedules || []).map(schedule => ({
      ...schedule,
      artist_name: oshi.artist_name,
      oshi_id: oshi.id,
      color: oshi.color,
    }))
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">カレンダー</h1>
        <p className="text-muted-foreground">すべてのオシの予定を確認</p>
      </div>

      <CalendarView schedules={allSchedules} />
    </div>
  )
}
