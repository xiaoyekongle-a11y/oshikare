"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Empty, EmptyIcon, EmptyTitle, EmptyDescription } from "@/components/ui/empty"
import { ChevronLeft, ChevronRight, Calendar, Clock, MapPin } from "lucide-react"
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  isToday,
  addMonths,
  subMonths,
  parseISO,
  getDay
} from "date-fns"
import { ja } from "date-fns/locale"

interface Schedule {
  id: string
  title: string
  event_type: string
  event_date: string
  event_time: string | null
  location: string | null
  artist_name: string
  oshi_id: string
  color: string
}

interface CalendarViewProps {
  schedules: Schedule[]
}

export function CalendarView({ schedules }: CalendarViewProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)

  const days = useMemo(() => {
    const start = startOfMonth(currentMonth)
    const end = endOfMonth(currentMonth)
    const daysInMonth = eachDayOfInterval({ start, end })
    
    // Add padding days at the beginning (Sunday = 0)
    const startDayOfWeek = getDay(start)
    const paddingDays = Array(startDayOfWeek).fill(null)
    
    return [...paddingDays, ...daysInMonth]
  }, [currentMonth])

  const schedulesByDate = useMemo(() => {
    const map = new Map<string, Schedule[]>()
    schedules.forEach(schedule => {
      const dateKey = schedule.event_date
      if (!map.has(dateKey)) {
        map.set(dateKey, [])
      }
      map.get(dateKey)!.push(schedule)
    })
    return map
  }, [schedules])

  const selectedDateSchedules = useMemo(() => {
    if (!selectedDate) return []
    const dateKey = format(selectedDate, "yyyy-MM-dd")
    return schedulesByDate.get(dateKey) || []
  }, [selectedDate, schedulesByDate])

  const weekDays = ["日", "月", "火", "水", "木", "金", "土"]

  if (schedules.length === 0) {
    return (
      <Empty>
        <EmptyIcon>
          <Calendar className="h-10 w-10" />
        </EmptyIcon>
        <EmptyTitle>スケジュールがありません</EmptyTitle>
        <EmptyDescription>
          オシの詳細ページからスケジュールを追加しましょう
        </EmptyDescription>
      </Empty>
    )
  }

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      {/* Calendar Grid */}
      <Card>
        <CardContent className="p-4">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="text-lg font-semibold">
              {format(currentMonth, "yyyy年M月", { locale: ja })}
            </h2>
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {/* Week days header */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {weekDays.map((day, i) => (
              <div 
                key={day} 
                className={`text-center text-sm font-medium py-2 ${
                  i === 0 ? "text-red-400" : i === 6 ? "text-blue-400" : "text-muted-foreground"
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1">
            {days.map((day, index) => {
              if (!day) {
                return <div key={`empty-${index}`} className="aspect-square" />
              }

              const dateKey = format(day, "yyyy-MM-dd")
              const daySchedules = schedulesByDate.get(dateKey) || []
              const hasSchedules = daySchedules.length > 0
              const isSelected = selectedDate && isSameDay(day, selectedDate)
              const dayOfWeek = getDay(day)

              return (
                <button
                  key={dateKey}
                  onClick={() => setSelectedDate(day)}
                  className={`
                    aspect-square p-1 rounded-lg transition-colors relative
                    ${!isSameMonth(day, currentMonth) ? "text-muted-foreground/50" : ""}
                    ${isToday(day) ? "bg-primary/20" : ""}
                    ${isSelected ? "bg-primary text-primary-foreground" : "hover:bg-muted"}
                    ${dayOfWeek === 0 && !isSelected ? "text-red-400" : ""}
                    ${dayOfWeek === 6 && !isSelected ? "text-blue-400" : ""}
                  `}
                >
                  <span className="text-sm">{format(day, "d")}</span>
                  {hasSchedules && (
                    <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-0.5">
                      {daySchedules.slice(0, 3).map((s, i) => (
                        <div 
                          key={i}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                      ))}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Selected Date Details */}
      <div className="space-y-4">
        <h3 className="font-medium">
          {selectedDate 
            ? format(selectedDate, "M月d日(E)", { locale: ja }) + "の予定"
            : "日付を選択"
          }
        </h3>
        
        {selectedDate && selectedDateSchedules.length === 0 && (
          <p className="text-sm text-muted-foreground">この日の予定はありません</p>
        )}

        {selectedDateSchedules.map(schedule => (
          <Link key={schedule.id} href={`/dashboard/oshi/${schedule.oshi_id}`}>
            <Card 
              className="hover:shadow-md transition-shadow cursor-pointer"
              style={{ borderLeftWidth: 4, borderLeftColor: schedule.color }}
            >
              <CardContent className="p-3">
                <Badge variant="secondary" className="mb-2 text-xs">
                  {schedule.artist_name}
                </Badge>
                <h4 className="font-medium text-sm">{schedule.title}</h4>
                <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-muted-foreground">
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
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
