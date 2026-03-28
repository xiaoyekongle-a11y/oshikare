import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { searchITunesArtists, getITunesArtistAlbums } from '@/lib/itunes'
import { getUpcomingAndRecentReleases, getArtistEvents, MusicBrainzEvent } from '@/lib/musicbrainz'

export const maxDuration = 300 // Vercel Pro等で許される最大実行時間(秒)。全ユーザーをなめるため長めにとる
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  // 1. Cron 認証 (Vercel の Authorization ヘッダーと CRON_SECRET を突き合わせる)
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    // 開発環境でテストしやすくするため、クエリパラメータでのテストも許可（本番では外すのが望ましい）
    const url = new URL(request.url)
    if (url.searchParams.get('test_secret') !== process.env.CRON_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  console.log('[cron-sync] Starting global scheduled sync...')

  // 2. Service Role キーで Supabase クライアントを作成 (全ユーザーのDBアクセス制限をバイパス)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  const supabase = createClient(supabaseUrl, supabaseKey)

  try {
    // 全ユーザーのオシを取得
    const { data: oshis, error: oshiError } = await supabase.from('user_oshi').select('*')
    if (oshiError) throw new Error(`[cron-sync] Failed to get oshis: ${oshiError.message}`)

    let totalAdded = 0
    let totalEventsAdded = 0
    let processedArtists = 0

    // 各オシについてデータ取得
    for (const oshi of oshis) {
      console.log(`[cron-sync] Processing: "${oshi.artist_name}"`)
      processedArtists++

      // 既存スケジュールを取得し、重複チェック用Setを作成
      const { data: existingSchedules } = await supabase.from('oshi_schedules').select('*').eq('user_oshi_id', oshi.id)
      const existingSourceIds = new Set((existingSchedules || []).map(s => String(s.source_id)).filter(Boolean))
      const existingTitles = new Set((existingSchedules || []).map(s => s.title?.replace(/^[💿🎵🎶📀🎪🎟️]\s*/, '')).filter(Boolean))

      // --- 1. Apple Music (Release) ---
      let appleMusicId = oshi.apple_music_artist_id
      if (!appleMusicId) {
        const searchRes = await searchITunesArtists(oshi.artist_name, 1)
        if (searchRes && searchRes.length > 0) {
          appleMusicId = searchRes[0].artistId.toString()
          await supabase.from('user_oshi').update({ apple_music_artist_id: appleMusicId }).eq('id', oshi.id)
        }
      }

      if (appleMusicId) {
        const albums = await getITunesArtistAlbums(Number(appleMusicId), 200)
        for (const album of albums) {
          const idStr = String(album.collectionId)
          if (existingSourceIds.has(idStr) || !album.releaseDate) continue
          
          const releaseDateOnly = album.releaseDate.substring(0, 10)
          const schedule = {
            user_oshi_id: oshi.id,
            user_id: oshi.user_id,
            title: `💿 ${album.collectionName || 'Unknown Title'}`,
            description: `${album.trackCount || 0}曲収録 — ${album.artistName}`,
            event_type: 'release',
            event_date: releaseDateOnly,
            start_datetime: `${releaseDateOnly}T00:00:00+09:00`,
            url: album.collectionViewUrl || '',
            source: 'apple_music',
            source_id: idStr
          }
          const { error } = await supabase.from('oshi_schedules').insert(schedule)
          if (!error) totalAdded++
        }
      }

      // --- 2. MusicBrainz (Release) ---
      // 未来のリリースや未取得の過去リリースを網羅
      const { upcoming, recent } = await getUpcomingAndRecentReleases(oshi.artist_name, 36500)
      for (const release of [...upcoming, ...recent]) {
        const title = release.title || 'Unknown'
        const rgId = String(release['release-group']?.id || '')
        if (!rgId || existingSourceIds.has(rgId) || existingTitles.has(title)) continue
        
        let d = release.date
        if (!d) continue
        if (/^\d{4}-\d{2}$/.test(d)) d = `${d}-01`
        else if (/^\d{4}$/.test(d)) d = `${d}-01-01`
        
        const schedule = {
          user_oshi_id: oshi.id,
          user_id: oshi.user_id,
          title: `🎵 ${title}`,
          description: `Release — MusicBrainzより`,
          event_type: 'release',
          event_date: d,
          start_datetime: `${d}T00:00:00+09:00`,
          source: 'musicbrainz',
          source_id: rgId
        }
        const { error } = await supabase.from('oshi_schedules').insert(schedule)
        if (!error) totalAdded++
      }

      // --- 3. MusicBrainz (Event / Live) ---
      const events: MusicBrainzEvent[] = await getArtistEvents(oshi.artist_name)
      for (const event of events) {
        const eventId = String(event.id || '')
        const title = event.name || 'Unknown Event'
        if (!eventId || existingSourceIds.has(eventId) || existingTitles.has(title)) continue

        let d = event['life-span']?.begin
        if (!d) continue // 日付がないイベントは弾く
        if (/^\d{4}-\d{2}$/.test(d)) d = `${d}-01`
        else if (/^\d{4}$/.test(d)) d = `${d}-01-01`

        const typeStr = event.type || 'Event'

        const schedule = {
          user_oshi_id: oshi.id,
          user_id: oshi.user_id,
          title: `🎪 ${title}`,
          description: `${typeStr} — MusicBrainzより`,
          // type は DBの制約に合わせて 'live' や 'event' 等に変更しても良いが、
          // 既存DBは 'live', 'release', 'tv', 'radio', 'other' などをサポートしている
          event_type: 'live',
          event_date: d,
          start_datetime: `${d}T${event.time || '00:00'}:00+09:00`, // 時間があれば時間も入れる
          source: 'musicbrainz',
          source_id: eventId
        }
        const { error } = await supabase.from('oshi_schedules').insert(schedule)
        if (!error) {
          totalEventsAdded++
          totalAdded++
        }
      }
    }

    console.log(`[cron-sync] Completed. Processed ${processedArtists} artists. Added ${totalAdded} total items (${totalEventsAdded} were live events).`)

    return NextResponse.json({
      success: true,
      message: 'Global sync completed',
      processedArtists,
      totalAdded,
      totalEventsAdded
    })

  } catch (err: any) {
    console.error('[cron-sync] Fatal error:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
