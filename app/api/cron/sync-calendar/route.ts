// 定期同期 Cronジョブ
// GET /api/cron/sync-calendar
// Vercel Cron または外部Cronサービスから呼び出す
// Authorization: Bearer {CRON_SECRET} で保護

import { getValidTokens, createCalendarEvent, findEventByPrivateProperty } from '@/lib/google-calendar'
import { getLiveFansUpcomingEvents } from '@/lib/livefans'
import { getITunesArtistAlbums, searchITunesArtists } from '@/lib/itunes'
import { getUpcomingAndRecentReleases } from '@/lib/musicbrainz'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  // Cron Secret による認証
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: '認証失敗' }, { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // Google連携済みユーザーの推し一覧を取得
  const { data: tokenRows } = await supabase
    .from('google_calendar_tokens')
    .select('user_id')

  if (!tokenRows || tokenRows.length === 0) {
    return NextResponse.json({ message: '対象ユーザーなし' })
  }

  const userIds = tokenRows.map((r) => r.user_id)

  const { data: oshiList } = await supabase
    .from('user_oshi')
    .select('id, user_id, artist_name, itunes_artist_id, livefans_artist_id')
    .in('user_id', userIds)

  if (!oshiList || oshiList.length === 0) {
    return NextResponse.json({ message: '推しなし' })
  }

  const summary = { processed: 0, lives: 0, releases: 0, errors: 0 }

  for (const oshi of oshiList) {
    const tokens = await getValidTokens(oshi.user_id)
    if (!tokens) continue

    // ── ライブ情報 ──────────────────────────────────────
    if (oshi.livefans_artist_id) {
      try {
        const lives = await getLiveFansUpcomingEvents(oshi.livefans_artist_id)
        for (const live of lives) {
          try {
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
            summary.lives++
          } catch { summary.errors++ }
        }
      } catch { summary.errors++ }
    }

    // ── iTunes 直近リリース ─────────────────────────────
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

        for (const album of albums.filter((a) => new Date(a.releaseDate) >= twoWeeksAgo)) {
          try {
            const existing = await findEventByPrivateProperty(
              tokens.access_token,
              'itunes_collection_id',
              String(album.collectionId)
            )
            if (existing) continue

            const typeLabel = album.collectionType === 'Single' ? '🎵 新曲' : '💿 新アルバム'
            await createCalendarEvent(tokens.access_token, {
              summary: `${typeLabel} ${album.collectionName} / ${oshi.artist_name}`,
              description: `${oshi.artist_name} の新リリース\n\n🔗 ${album.collectionViewUrl}`,
              start: album.releaseDate.slice(0, 10),
              source: { title: 'Apple Music', url: album.collectionViewUrl },
              extendedProperties: {
                private: {
                  app: 'oshikare',
                  itunes_collection_id: String(album.collectionId),
                  oshi_id: oshi.id,
                },
              },
            })
            summary.releases++
          } catch { summary.errors++ }
        }
      }
    } catch { summary.errors++ }

    // ── MusicBrainz 未来のリリース予定 ─────────────────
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

          const typeLabel = release['release-group']?.['primary-type'] === 'Single' ? '🎵 新曲予定' : '💿 アルバム予定'
          await createCalendarEvent(tokens.access_token, {
            summary: `${typeLabel} ${release.title} / ${oshi.artist_name}`,
            description: `${oshi.artist_name} のリリース予定`,
            start: release.date.slice(0, 10),
            extendedProperties: {
              private: {
                app: 'oshikare',
                musicbrainz_release_id: release.id,
                oshi_id: oshi.id,
              },
            },
          })
          summary.releases++
        } catch { summary.errors++ }
      }
    } catch { summary.errors++ }

    summary.processed++
  }

  console.log('[Cron] sync-calendar complete:', summary)
  return NextResponse.json({ success: true, summary })
}
