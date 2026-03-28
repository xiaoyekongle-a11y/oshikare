'use client'

import { useState, useEffect, useCallback } from 'react'
import { Search, Plus, Check, Loader2, Music } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import { useDebounce } from '@/hooks/use-debounce'

export interface ITunesArtist {
  artistId: number
  artistName: string
  artistLinkUrl: string
  primaryGenreName: string
}

interface ArtistSearchProps {
  onSelect: (artist: ITunesArtist) => void
  selectedIds?: string[]
  className?: string
}

export function ArtistSearch({ onSelect, selectedIds = [], className }: ArtistSearchProps) {
  const [query, setQuery] = useState('')
  const [artists, setArtists] = useState<ITunesArtist[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const debouncedQuery = useDebounce(query, 300)

  const searchArtists = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setArtists([])
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/itunes/search?q=${encodeURIComponent(searchQuery)}`)
      
      if (!response.ok) {
        throw new Error('検索に失敗しました')
      }

      const data = await response.json()
      setArtists(data.artists || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : '検索に失敗しました')
      setArtists([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    searchArtists(debouncedQuery)
  }, [debouncedQuery, searchArtists])

  // iTunes APIはフォロワー数を持たないため削除

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="アーティスト名を検索..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-destructive/10 p-4 text-center text-sm text-destructive">
          {error}
        </div>
      )}

      {!isLoading && !error && artists.length === 0 && query && (
        <div className="py-8 text-center text-muted-foreground">
          <Music className="mx-auto mb-2 h-8 w-8 opacity-50" />
          <p>アーティストが見つかりませんでした</p>
        </div>
      )}

      {!isLoading && artists.length > 0 && (
        <div className="flex flex-col gap-2">
          {artists.map((artist) => {
            const artistIdStr = artist.artistId.toString()
            const isSelected = selectedIds.includes(artistIdStr)

            return (
              <div
                key={artist.artistId}
                className={cn(
                  'flex items-center gap-3 rounded-lg border p-3 transition-colors',
                  isSelected
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-primary/50 hover:bg-accent/50'
                )}
              >
                <Avatar className="h-12 w-12">
                  <AvatarFallback className="bg-primary/10 text-primary">
                    {artist.artistName.slice(0, 2)}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-medium">{artist.artistName}</h3>
                  <p className="truncate text-sm text-muted-foreground">
                    {artist.primaryGenreName || 'アーティスト'}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant={isSelected ? 'secondary' : 'default'}
                  onClick={() => onSelect(artist)}
                  disabled={isSelected}
                  className="shrink-0"
                >
                  {isSelected ? (
                    <>
                      <Check className="mr-1 h-4 w-4" />
                      追加済み
                    </>
                  ) : (
                    <>
                      <Plus className="mr-1 h-4 w-4" />
                      追加
                    </>
                  )}
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
