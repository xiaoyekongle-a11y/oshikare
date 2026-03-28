"use client"

import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Empty, EmptyIcon, EmptyTitle, EmptyDescription } from "@/components/ui/empty"
import { Calendar, Clock, MapPin, Link as LinkIcon, Trash2, Music, Ticket, Radio, Tv, Gift } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { format, parseISO, isToday, isTomorrow, isPast, isFuture } from "date-fns"
import { ja } from "date-fns/locale"

interface Schedule {
  id: string
  title: string
  description: string | null
  event_type: string
  event_date: string
  event_time: string | null
  location: string | null
  url: string | null
}

interface ScheduleListProps {
  schedules: Schedule[]
  oshiColor: string
}

const eventTypeConfig: Record<string, { label: string; icon: typeof Music }> = {
  live: { label: "ライブ", icon: Ticket },
  release: { label: "リリース", icon: Music },
  broadcast: { label: "配信", icon: Radio },
  tv: { label: "TV出演", icon: Tv },
  event: { label: "イベント", icon: Gift },
  other: { label: "その他", icon: Calendar },
}

export function ScheduleList({ schedules, oshiColor }: ScheduleListProps) {
  const router = useRouter()
  const supabase = createClient()

  const handleDelete = async (scheduleId: string) => {
    await supabase
      .from("oshi_schedules")
      .delete()
      .eq("id", scheduleId)
    
    router.refresh()
  }

  if (schedules.length === 0) {
    return (
      <Empty>
        <EmptyIcon>
          <Calendar className="h-10 w-10" />
        </EmptyIcon>
        <EmptyTitle>スケジュールがありません</EmptyTitle>
        <EmptyDescription>
          ライブやリリースなどのスケジュールを追加しましょう
        </EmptyDescription>
      </Empty>
    )
  }

  // Group schedules by date status
  const upcomingSchedules = schedules.filter(s => isFuture(parseISO(s.event_date)) || isToday(parseISO(s.event_date)))
  const pastSchedules = schedules.filter(s => isPast(parseISO(s.event_date)) && !isToday(parseISO(s.event_date)))

  const renderScheduleCard = (schedule: Schedule) => {
    const eventDate = parseISO(schedule.event_date)
    const config = eventTypeConfig[schedule.event_type] || eventTypeConfig.other
    const Icon = config.icon
    const isPastEvent = isPast(eventDate) && !isToday(eventDate)

    let dateLabel = format(eventDate, "M月d日(E)", { locale: ja })
    if (isToday(eventDate)) dateLabel = "今日"
    if (isTomorrow(eventDate)) dateLabel = "明日"

    return (
      <Card 
        key={schedule.id} 
        className={`group transition-all ${isPastEvent ? "opacity-60" : ""}`}
        style={{ borderLeftWidth: 4, borderLeftColor: oshiColor }}
      >
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="secondary" className="gap-1 text-xs">
                  <Icon className="h-3 w-3" />
                  {config.label}
                </Badge>
                {isToday(eventDate) && (
                  <Badge style={{ backgroundColor: oshiColor }} className="text-white">
                    今日
                  </Badge>
                )}
              </div>
              <h3 className="font-medium truncate">{schedule.title}</h3>
              {schedule.description && (
                <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                  {schedule.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {dateLabel}
                </span>
                {schedule.event_time && (
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {schedule.event_time.slice(0, 5)}
                  </span>
                )}
                {schedule.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {schedule.location}
                  </span>
                )}
                {schedule.url && (
                  <a 
                    href={schedule.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-primary hover:underline"
                  >
                    <LinkIcon className="h-3 w-3" />
                    詳細
                  </a>
                )}
              </div>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>スケジュールを削除しますか?</AlertDialogTitle>
                  <AlertDialogDescription>
                    「{schedule.title}」を削除します。この操作は元に戻せません。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>キャンセル</AlertDialogCancel>
                  <AlertDialogAction 
                    onClick={() => handleDelete(schedule.id)}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    削除する
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {upcomingSchedules.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">今後の予定</h3>
          <div className="space-y-3">
            {upcomingSchedules.map(renderScheduleCard)}
          </div>
        </div>
      )}
      
      {pastSchedules.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-muted-foreground">過去の予定</h3>
          <div className="space-y-3">
            {pastSchedules.map(renderScheduleCard)}
          </div>
        </div>
      )}
    </div>
  )
}
