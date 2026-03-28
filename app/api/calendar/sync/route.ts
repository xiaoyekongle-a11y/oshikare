// カレンダー同期エンドポイント
// POST /api/calendar/sync
// body: { oshi_id: string } → 指定した推しのイベントをGoogleカレンダーに登録

import { getValidTokens, createCalendarEvent, findEventByPrivateProperty } from '@/lib/google-calendar'
import { getLiveFansUpcomingEvents } from '@/lib/livefans'
import { getITunesArtistAlbums, searchITunesArtists } from '@/lib/itunes'
import { getUpcomingAndRecentReleases } from '@/lib/musicbrainz'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: '未ログイン' }, { status: 401 })

  const { oshi_id } = await req.json()
  if (!oshi_id) return NextResponse.json({ error: 'oshi_id が必要です' }, { status: 400 })

  // 推し情報を取得
  const { data: oshi, error: oshiError } = await supabase
    .from('user_oshi')
    .select('id, artist_name, itunes_artist_id, livefans_artist_id')
    .eq('id', oshi_id)
    .eq('user_id', user.id)
    .single()

  if (oshiError || !oshi) {
    return NextResponse.json({ error: '推しが見つかりません' }, { status: 404 })
  }

  // Googleトークン確認
  const tokens = await getValidTokens(user.id)
  if (!tokens) {
    return NextResponse.json({ error: 'Google連携が必要です', code: 'GOOGLE_NOT_CONNECTED' }, { status: 403 })
  }

  const results = { lives: 0, releases: 0, errors: [] as string[] }

  // ── 1. ライブ情報（LiveFans） ──────────────────────────
  if (oshi.livefans_artist_id) {
    try {
      const lives = await getLiveFansUpcomingEvents(oshi.livefans_artist_id)
      for (const live of lives) {
        try {
          // 重複チェック（livefans_event_id で検索）
          const existing = await findEventByPrivateProperty(
            tokens.access_token,
            'livefans_event_id',
            live.livefans_event_id
          )
          if (existing) continue

          await createCalendarEvent(tokens.access_token, {
            summary: `🎤 ${live.title}`,
            description: `${oshi.artist_name} のライブ\n📍 ${live.venue}（${live.prefecture}）\n\n🔗 ${live.url}`,
            start: live.time ? `${live.date}T${live.time}:00+09:00` : live.date,
            location: `${live.venue}、${live.prefecture}`,
            source: { title: 'LiveFans', url: live.url },
            extendedProperties: {
              private: {
                app: 'oshikare',
                livefans_event_id: live.livefans_event_id,
                oshi_id: oshi.id,
              },
            },
          })
          results.lives++
        } catch (e) {
          results.errors.push(`ライブ登録失敗: ${live.title}`)
        }
      }
    } catch (e) {
      results.errors.push('LiveFans 取得失敗')
    }
  }

  // ── 2. リリース情報（iTunes + MusicBrainz） ────────────

  // iTunes: 直近2週間の既リリース
  try {
    let iTunesArtistId = oshi.itunes_artist_id
    if (!iTunesArtistId) {
      const artists = await searchITunesArtists(oshi.artist_name, 1)
      iTunesArtistId = artists[0]?.artistId ?? null
    }

    if (iTunesArtistId) {
      const albums = await getITunesArtistAlbums(iTunesArtistId)
      const twoWeeksAgo = new Date()
      twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14)

      const recentAlbums = albums.filter((a) => new Date(a.releaseDate) >= twoWeeksAgo)

      for (const album of recentAlbums) {
        try {
          const releaseId = String(album.collectionId)
          const existing = await findEventByPrivateProperty(
            tokens.access_token,
            'itunes_collection_id',
            releaseId
          )
          if (existing) continue

          const dateStr = album.releaseDate.slice(0, 10)
          const typeLabel = album.collectionType === 'Single' ? '🎵 新曲' : '💿 新アルバム'

          await createCalendarEvent(tokens.access_token, {
            summary: `${typeLabel} ${album.collectionName} / ${oshi.artist_name}`,
            description: `${oshi.artist_name} の新リリース\n🎸 ${album.collectionType}\n\n🔗 ${album.collectionViewUrl}`,
            start: dateStr,
            source: { title: 'Apple Music', url: album.collectionViewUrl },
            extendedProperties: {
              private: {
                app: 'oshikare',
                itunes_collection_id: releaseId,
                oshi_id: oshi.id,
              },
            },
          })
          results.releases++
        } catch (e) {
          results.errors.push(`リリース登録失敗: ${album.collectionName}`)
        }
      }
    }
  } catch (e) {
    results.errors.push('iTunes 取得失敗')
  }

  // MusicBrainz: 未来のリリース予定
  try {
    const { upcoming } = await getUpcomingAndRecentReleases(oshi.artist_name, 0)

    for (const release of upcoming) {
      try {
        const existing = await findEventByPrivateProperty(
          tokens.access_token,
          'musicbrainz_release_id',
          release.id
        )
        if (existing) continue

        const dateStr = release.date.slice(0, 10)
        const typeLabel = release['release-group']?.['primary-type'] === 'Single' ? '🎵 新曲予定' : '💿 アルバム予定'

        await createCalendarEvent(tokens.access_token, {
          summary: `${typeLabel} ${release.title} / ${oshi.artist_name}`,
          description: `${oshi.artist_name} のリリース予定\n🎸 ${release['release-group']?.['primary-type'] ?? ''}`,
          start: dateStr,
          extendedProperties: {
            private: {
              app: 'oshikare',
              musicbrainz_release_id: release.id,
              oshi_id: oshi.id,
            },
          },
        })
        results.releases++
      } catch (e) {
        results.errors.push(`予定リリース登録失敗: ${release.title}`)
      }
    }
  } catch (e) {
    results.errors.push('MusicBrainz 取得失敗')
  }

  return NextResponse.json({
    success: true,
    artist: oshi.artist_name,
    added: { lives: results.lives, releases: results.releases },
    errors: results.errors,
  })
}
