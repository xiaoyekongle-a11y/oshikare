"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Plus, Calendar, Music, Ticket, Radio, Tv, Gift } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

interface AddScheduleDialogProps {
  oshiId: string
}

const eventTypes = [
  { value: "live", label: "ライブ", icon: Ticket },
  { value: "release", label: "リリース", icon: Music },
  { value: "broadcast", label: "配信", icon: Radio },
  { value: "tv", label: "TV出演", icon: Tv },
  { value: "event", label: "イベント", icon: Gift },
  { value: "other", label: "その他", icon: Calendar },
]

export function AddScheduleDialog({ oshiId }: AddScheduleDialogProps) {
  const router = useRouter()
  const supabase = createClient()
  const [open, setOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    event_type: "live",
    event_date: "",
    event_time: "",
    location: "",
    url: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error("Not authenticated")

      const startDatetime = `${formData.event_date}T${formData.event_time || '00:00'}:00+09:00`

      const { error } = await supabase
        .from("oshi_schedules")
        .insert({
          user_oshi_id: oshiId,
          user_id: user.id,
          title: formData.title,
          description: formData.description || null,
          event_type: formData.event_type,
          event_date: formData.event_date,
          event_time: formData.event_time || null,
          start_datetime: startDatetime,
          location: formData.location || null,
          url: formData.url || null,
        })

      if (error) throw error

      setOpen(false)
      setFormData({
        title: "",
        description: "",
        event_type: "live",
        event_date: "",
        event_time: "",
        location: "",
        url: "",
      })
      router.refresh()
    } catch (error) {
      console.error("Error adding schedule:", error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-2">
          <Plus className="h-4 w-4" />
          スケジュールを追加
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>スケジュールを追加</DialogTitle>
            <DialogDescription>
              ライブやリリースなどの予定を登録しましょう
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="py-4">
            <Field>
              <FieldLabel>タイトル *</FieldLabel>
              <Input
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="例: 全国ツアー2024 東京公演"
                required
              />
            </Field>

            <Field>
              <FieldLabel>イベントタイプ</FieldLabel>
              <Select
                value={formData.event_type}
                onValueChange={(value) => setFormData({ ...formData, event_type: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {eventTypes.map((type) => {
                    const Icon = type.icon
                    return (
                      <SelectItem key={type.value} value={type.value}>
                        <span className="flex items-center gap-2">
                          <Icon className="h-4 w-4" />
                          {type.label}
                        </span>
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel>日付 *</FieldLabel>
                <Input
                  type="date"
                  value={formData.event_date}
                  onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
                  required
                />
              </Field>
              <Field>
                <FieldLabel>時間</FieldLabel>
                <Input
                  type="time"
                  value={formData.event_time}
                  onChange={(e) => setFormData({ ...formData, event_time: e.target.value })}
                />
              </Field>
            </div>

            <Field>
              <FieldLabel>場所</FieldLabel>
              <Input
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="例: 東京ドーム"
              />
            </Field>

            <Field>
              <FieldLabel>URL</FieldLabel>
              <Input
                type="url"
                value={formData.url}
                onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                placeholder="https://..."
              />
            </Field>

            <Field>
              <FieldLabel>メモ</FieldLabel>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="詳細やメモを入力..."
                rows={3}
              />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              キャンセル
            </Button>
            <Button type="submit" disabled={isLoading || !formData.title || !formData.event_date}>
              {isLoading ? <Spinner className="mr-2" /> : null}
              追加する
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
