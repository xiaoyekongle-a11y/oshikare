"use client"

import Link from "next/link"
import Image from "next/image"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Bell, BellOff, Calendar } from "lucide-react"

interface Oshi {
  id: string
  user_id: string
  apple_music_artist_id: string
  artist_name: string
  artist_image_url: string | null
  color: string
  notify_enabled: boolean
  created_at: string
}

interface OshiGridProps {
  oshiList: Oshi[]
}

export function OshiGrid({ oshiList }: OshiGridProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
      {oshiList.map((oshi) => (
        <Link key={oshi.id} href={`/dashboard/oshi/${oshi.id}`}>
          <Card 
            className="group overflow-hidden transition-all hover:scale-[1.02] hover:shadow-lg cursor-pointer border-2"
            style={{ borderColor: oshi.color }}
          >
            <div className="relative aspect-square overflow-hidden bg-muted">
              {oshi.artist_image_url ? (
                <Image
                  src={oshi.artist_image_url}
                  alt={oshi.artist_name}
                  fill
                  className="object-cover transition-transform group-hover:scale-105"
                  sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
                />
              ) : (
                <div 
                  className="flex items-center justify-center h-full text-4xl font-bold"
                  style={{ backgroundColor: oshi.color, color: "white" }}
                >
                  {oshi.artist_name.charAt(0)}
                </div>
              )}
              <div className="absolute top-2 right-2">
                <Badge 
                  variant="secondary" 
                  className="backdrop-blur-sm bg-background/80"
                >
                  {oshi.notify_enabled ? (
                    <Bell className="h-3 w-3" />
                  ) : (
                    <BellOff className="h-3 w-3" />
                  )}
                </Badge>
              </div>
            </div>
            <CardContent className="p-3">
              <h3 className="font-medium text-sm truncate">{oshi.artist_name}</h3>
              <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                <Calendar className="h-3 w-3" />
                <span>スケジュールを見る</span>
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  )
}
