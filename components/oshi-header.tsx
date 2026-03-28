"use client"

import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
import { ArrowLeft, Bell, BellOff, Trash2, ExternalLink, RefreshCw, Disc3, Music } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

interface Oshi {
  id: string
  user_id: string
  apple_music_artist_id: string
  artist_name: string
  artist_image_url: string | null
  color: string
  notify_enabled: boolean
}

interface OshiHeaderProps {
  oshi: Oshi
}

export function OshiHeader({ oshi }: OshiHeaderProps) {
  const router = useRouter()
  const supabase = createClient()
  const [notifyEnabled, setNotifyEnabled] = useState(oshi.notify_enabled)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)

  const toggleNotify = async () => {
    const newValue = !notifyEnabled
    setNotifyEnabled(newValue)
    
    await supabase
      .from("user_oshi")
      .update({ notify_enabled: newValue })
      .eq("id", oshi.id)
  }

  const handleDelete = async () => {
    setIsDeleting(true)
    await supabase
      .from("user_oshi")
      .delete()
      .eq("id", oshi.id)
    
    router.push("/dashboard")
  }

  const handleSyncReleases = async () => {
    setIsSyncing(true)
    try {
      const res = await fetch("/api/oshi/fetch-releases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oshi_id: oshi.id }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "同期に失敗しました")
      }

      const details = data.details
      const parts = []
      if (details) {
        if (details.apple_music > 0) parts.push(`Apple Music: ${details.apple_music}件取得 (新規: ${details.apple_music_new || 0}件)`)
        if (details.musicbrainz_upcoming > 0) parts.push(`MB(未来): ${details.musicbrainz_upcoming}件取得 (新規: ${details.musicbrainz_upcoming_new || 0}件)`)
        if (details.musicbrainz_recent > 0) parts.push(`MB(最近): ${details.musicbrainz_recent}件取得 (新規: ${details.musicbrainz_recent_new || 0}件)`)

        if (details.apple_music === 0 && details.musicbrainz_upcoming === 0 && details.musicbrainz_recent === 0) {
          toast.success("同期が完了しました", {
            description: "新しいリリースはありませんでした",
          })
        }
      }
      const detailText = parts.join(' / ') || `${data.fetched}件のリリースを確認`

      if (data.added > 0) {
        toast.success(`🎵 ${data.added}件の新しいリリースを登録しました`, {
          description: detailText,
        })
        router.refresh()
      } else if (parts.length > 0) {
        toast.info("同期が完了しました", {
          description: detailText,
        })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "リリース情報の同期に失敗しました")
    } finally {
      setIsSyncing(false)
    }
  }

  return (
    <div className="relative">
      {/* Background gradient */}
      <div 
        className="absolute inset-0 h-32 rounded-xl opacity-30"
        style={{ 
          background: `linear-gradient(135deg, ${oshi.color} 0%, transparent 100%)` 
        }}
      />
      
      <div className="relative flex flex-col sm:flex-row gap-4 p-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon" className="absolute top-4 left-4 sm:static">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>

        <div className="flex items-center gap-4 mt-8 sm:mt-0">
          <div 
            className="relative h-24 w-24 sm:h-32 sm:w-32 rounded-xl overflow-hidden border-4 shadow-lg shrink-0"
            style={{ borderColor: oshi.color }}
          >
            {oshi.artist_image_url ? (
              <Image
                src={oshi.artist_image_url}
                alt={oshi.artist_name}
                fill
                className="object-cover"
                priority
              />
            ) : (
              <div 
                className="flex items-center justify-center h-full text-4xl font-bold text-white"
                style={{ backgroundColor: oshi.color }}
              >
                {oshi.artist_name.charAt(0)}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold truncate">{oshi.artist_name}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <Badge 
                variant="outline" 
                className="cursor-pointer hover:bg-secondary"
                onClick={toggleNotify}
              >
                {notifyEnabled ? (
                  <>
                    <Bell className="h-3 w-3 mr-1" />
                    通知ON
                  </>
                ) : (
                  <>
                    <BellOff className="h-3 w-3 mr-1" />
                    通知OFF
                  </>
                )}
              </Badge>
              <a 
                href={`https://music.apple.com/jp/artist/${oshi.apple_music_artist_id}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-muted-foreground hover:text-primary hover:underline flex items-center gap-1"
              >
                <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/80">
                  <Music className="h-3 w-3 mr-1" />
                  Apple Music
                </Badge>
              </a>
            </div>

            {/* リリース同期ボタン */}
            <div className="mt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncReleases}
                disabled={isSyncing}
                className="gap-2"
              >
                {isSyncing ? (
                  <>
                    <Disc3 className="h-4 w-4 animate-spin" />
                    同期中...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    リリース情報を同期
                  </>
                )}
              </Button>
            </div>
          </div>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>オシを削除しますか?</AlertDialogTitle>
                <AlertDialogDescription>
                  {oshi.artist_name}をマイオシから削除します。この操作は元に戻せません。スケジュールもすべて削除されます。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>キャンセル</AlertDialogCancel>
                <AlertDialogAction 
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {isDeleting ? "削除中..." : "削除する"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  )
}

