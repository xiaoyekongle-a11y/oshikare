"use client"

import { ArtistSearch } from "@/components/artist-search"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

export default function AddOshiPage() {
  const router = useRouter()
  const [addedIds, setAddedIds] = useState<string[]>([])

  const fetchReleases = async (oshiId: string, artistName: string) => {
    try {
      const res = await fetch("/api/oshi/fetch-releases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oshi_id: oshiId }),
      })

      const data = await res.json()

      if (res.ok && data.added > 0) {
        toast.success(`🎵 ${artistName}のリリース${data.added}件を自動登録しました`, {
          description: "カレンダーで確認できます",
        })
      }
    } catch {
      // リリース取得のエラーは静かに処理（追加自体は成功している）
      console.error("Auto-fetch releases failed")
    }
  }

  const handleSelect = async (artist: {
    artistId: number
    artistName: string
  }) => {
    console.log('[debug] handleSelect:', JSON.stringify(artist))
    try {
      const res = await fetch("/api/oshi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apple_music_artist_id: artist.artistId.toString(),
          artist_name: artist.artistName,
          artist_image_url: null,
        }),
      })

      if (res.status === 409) {
        toast.error("このアーティストは既に追加されています")
        return
      }

      if (!res.ok) {
        throw new Error("Failed to add oshi")
      }

      const responseData = await res.json()
      setAddedIds((prev) => [...prev, artist.artistId.toString()])
      toast.success(`${artist.artistName}を追加しました！`, {
        description: "リリース情報を自動取得中...",
      })
      router.refresh()

      // バックグラウンドでリリース情報を自動取得
      if (responseData.oshi?.id) {
        fetchReleases(responseData.oshi.id, artist.artistName)
      }
    } catch {
      toast.error("オシの追加に失敗しました")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">オシを追加</h1>
          <p className="text-muted-foreground">Apple Musicでアーティストを検索（リリース情報も自動取得）</p>
        </div>
      </div>

      <ArtistSearch onSelect={handleSelect} selectedIds={addedIds} />
    </div>
  )
}

