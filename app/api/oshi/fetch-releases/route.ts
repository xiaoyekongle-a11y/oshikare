import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getITunesArtistAlbums } from '@/lib/itunes'
import { getUpcomingAndRecentReleases, type MusicBrainzRelease } from '@/lib/musicbrainz'

/**
 * ローカルタイムゾーンで YYYY-MM-DD 文字列を生成
 */
function getLocalDateString(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * POST /api/oshi/fetch-releases
 * Spotify + MusicBrainzからアーティストの最新リリース情報を取得し、スケジュールに自動登録
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()

  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { oshi_id } = body

    if (!oshi_id) {
      return NextResponse.json(
        { error: 'Missing oshi_id' },
        { status: 400 }
      )
    }

    // オシ情報を取得
    const { data: oshi, error: oshiError } = await supabase
      .from('user_oshi')
      .select('*')
      .eq('id', oshi_id)
      .eq('user_id', user.id)
      .single()

    if (oshiError || !oshi) {
      console.error('Oshi not found:', oshiError)
      return NextResponse.json(
        { error: 'Oshi not found' },
        { status: 404 }
      )
    }

    // ====== 0. 既存データの自動補完 (Apple Music IDがない場合) ======
    let appleMusicId = oshi.apple_music_artist_id
    if (!appleMusicId) {
      console.log(`[sync] Missing apple_music_artist_id for "${oshi.artist_name}". Auto-searching...`)
      const { searchITunesArtists } = await import('@/lib/itunes')
      const searchResults = await searchITunesArtists(oshi.artist_name, 1)
      if (searchResults && searchResults.length > 0) {
        appleMusicId = searchResults[0].artistId.toString()
        await supabase
          .from('user_oshi')
          .update({ apple_music_artist_id: appleMusicId })
          .eq('id', oshi.id)
        console.log(`[sync] Automatically linked Apple Music ID ${appleMusicId} to "${oshi.artist_name}"`)
      }
    }

    console.log(`[sync] Starting sync for "${oshi.artist_name}" (Apple Music ID: ${appleMusicId || 'None'})`)

    // "全データを取得して保存" するため日付制限（過去何日等のフィルタ）を完全に撤廃しました

    // ===== 1. Apple Music (iTunes) からアルバム・シングルを取得 =====
    let itunesAlbums: Awaited<ReturnType<typeof getITunesArtistAlbums>> = []
    try {
      if (appleMusicId) {
        itunesAlbums = await getITunesArtistAlbums(Number(appleMusicId), 200)
        console.log(`[sync] Apple Music: Fetched ${itunesAlbums.length} albums/singles`)
      } else {
        console.log(`[sync] Apple Music: Skipped because ID is still missing`)
      }
    } catch (itunesErr) {
      console.error('[sync] Apple Music API error:', itunesErr)
      // エラーが起きてもMusicBrainzで続行
    }

    // ===== 2. MusicBrainzから全リリースを取得 =====
    let mbUpcoming: MusicBrainzRelease[] = []
    let mbRecent: MusicBrainzRelease[] = []
    try {
      const { upcoming, recent } = await getUpcomingAndRecentReleases(oshi.artist_name, 36500) // ほぼすべての過去データ（100年）を対象
      mbUpcoming = upcoming
      mbRecent = recent
      console.log(`[sync] MusicBrainz: Fetched ${mbUpcoming.length + mbRecent.length} items`)
    } catch (mbErr) {
      console.error('[sync] MusicBrainz API error:', mbErr)
      // MusicBrainzが失敗してもSpotifyの結果で続行
    }

    // ===== 3. 既存のスケジュールを取得（重複チェック用） =====
    const { data: existingSchedules } = await supabase
      .from('oshi_schedules')
      .select('url, source_id, title')
      .eq('user_oshi_id', oshi_id)
      .eq('user_id', user.id)

    const existingUrls = new Set(
      (existingSchedules || []).map(s => s.url).filter(Boolean)
    )
    const existingSourceIds = new Set(
      (existingSchedules || []).map(s => s.source_id).filter(Boolean)
    )
    // タイトルベースでも重複チェック（MusicBrainz用）
    const existingTitles = new Set(
      (existingSchedules || []).map(s => s.title?.replace(/^[💿🎵🎶📀]\s*/, '')).filter(Boolean)
    )

    console.log(`[sync] Existing schedules: ${existingSchedules?.length || 0} (urls: ${existingUrls.size}, source_ids: ${existingSourceIds.size}, titles: ${existingTitles.size})`)

    // source/source_id カラムが存在するかチェック
    let hasSourceColumns = true
    try {
      const { error: testError } = await supabase
        .from('oshi_schedules')
        .select('source, source_id')
        .limit(0)
      
      if (testError) {
        hasSourceColumns = false
      }
    } catch {
      hasSourceColumns = false
    }

    // リリース日をパースするヘルパー
    const parseReleaseDate = (dateStr: string, precision: string): string => {
      if (precision === 'day') return dateStr
      if (precision === 'month') return `${dateStr}-01`
      return `${dateStr}-01-01`
    }

    let addedCount = 0
    let skippedDuplicate = 0
    let skippedOld = 0

    // ===== 4. Apple Music (iTunes) のリリースを登録（日付フィルタ付き） =====
    const newItunesAlbums = itunesAlbums.filter(album => {
      const albumId = album.collectionId.toString()
      const url = album.collectionViewUrl
      
      // 重複チェック
      if (existingSourceIds.has(albumId) || existingUrls.has(url)) {
        skippedDuplicate++
        return false
      }

      // 日付制限（過去14日、90日等）を撤廃し、全ての新規データをそのままインサート対象とする
      return true
    })

    console.log(`[sync] Apple Music: ${newItunesAlbums.length} new albums to register (skipped: ${skippedDuplicate} duplicates, ${skippedOld} old)`)

    for (const album of newItunesAlbums) {
      const releaseDateOnly = album.releaseDate.substring(0, 10)
      const startDatetime = `${releaseDateOnly}T00:00:00+09:00`
      const schedule: Record<string, unknown> = {
        user_oshi_id: oshi_id,
        user_id: user.id,
        title: `💿 ${album.collectionName}`,
        description: `${album.trackCount}曲収録 — ${album.artistName}`,
        event_type: 'release',
        event_date: releaseDateOnly,
        start_datetime: startDatetime,
        url: album.collectionViewUrl,
      }

      if (hasSourceColumns) {
        schedule.source = 'apple_music'
        schedule.source_id = album.collectionId.toString()
      }

      const { error: insertError } = await supabase
        .from('oshi_schedules')
        .insert(schedule)

      if (!insertError) {
        addedCount++
        console.log(`[sync] ✅ Registered (Apple Music): "${album.collectionName}" (${releaseDateOnly})`)
      } else {
        console.warn(`[sync] ⚠️ Insert failed (Apple Music): "${album.collectionName}" - ${insertError.message}`)
      }
    }

    // ===== 5. MusicBrainzのリリース（未来 + 直近）を登録 =====
    const allMbReleases = [...mbUpcoming, ...mbRecent]
    
    // MusicBrainz内での重複排除
    const seenMbIds = new Set<string>()
    const uniqueMbReleases = allMbReleases.filter(release => {
      const rgId = release['release-group']?.id
      if (!rgId || seenMbIds.has(rgId)) return false
      seenMbIds.add(rgId)
      return true
    })

    console.log(`[sync] MusicBrainz: ${uniqueMbReleases.length} unique releases to check`)

    for (const release of uniqueMbReleases) {
      const releaseName = release.title
      const rgId = release['release-group']?.id

      // source_idでの重複チェック
      if (existingSourceIds.has(rgId)) {
        console.log(`[sync] ⏭️ Skipped (MB, source_id duplicate): "${releaseName}"`)
        continue
      }

      // タイトルでの重複チェック
      if (existingTitles.has(releaseName)) {
        console.log(`[sync] ⏭️ Skipped (MB, title duplicate): "${releaseName}"`)
        continue
      }

      // Apple MusicのリリースIDでも既に登録されていないかチェック
      const itunesDuplicate = itunesAlbums.find(
        a => a.collectionName.toLowerCase() === releaseName.toLowerCase()
      )
      if (itunesDuplicate && (existingSourceIds.has(itunesDuplicate.collectionId.toString()) || existingUrls.has(itunesDuplicate.collectionViewUrl))) {
        console.log(`[sync] ⏭️ Skipped (MB, Apple Music duplicate): "${releaseName}"`)
        continue
      }

      // 今回のApple Music同期で新規登録されたものとの重複もチェック
      const justAddedByItunes = newItunesAlbums.find(
        a => a.collectionName.toLowerCase() === releaseName.toLowerCase()
      )
      if (justAddedByItunes) {
        console.log(`[sync] ⏭️ Skipped (MB, just added via Apple Music): "${releaseName}"`)
        continue
      }

      const primaryType = release['release-group']?.['primary-type'] || ''
      const emoji = primaryType === 'Album' ? '💿' : primaryType === 'EP' ? '📀' : '🎵'

      // 日付を正規化
      let eventDate = release.date
      if (!eventDate) {
        console.log(`[sync] ⏭️ Skipped (MB, no release date): "${releaseName}"`)
        continue // 日付がないものはデータベースでエラーになるためスキップ
      }
      if (/^\d{4}-\d{2}$/.test(eventDate)) eventDate = `${eventDate}-01`
      else if (/^\d{4}$/.test(eventDate)) eventDate = `${eventDate}-01-01`

      const schedule: Record<string, unknown> = {
        user_oshi_id: oshi_id,
        user_id: user.id,
        title: `${emoji} ${releaseName}`,
        description: `${primaryType || 'Release'} — MusicBrainzより`,
        event_type: 'release',
        event_date: eventDate,
        start_datetime: `${eventDate}T00:00:00+09:00`,
      }

      if (hasSourceColumns) {
        schedule.source = 'musicbrainz'
        schedule.source_id = rgId
      }

      const { error: insertError } = await supabase
        .from('oshi_schedules')
        .insert(schedule)

      if (!insertError) {
        addedCount++
        console.log(`[sync] ✅ Registered (MusicBrainz): "${releaseName}" (${eventDate})`)
      } else {
        console.warn(`[sync] ⚠️ Insert failed (MusicBrainz): "${releaseName}" - ${insertError.message}`)
      }
    }

    const totalFetched = itunesAlbums.length + mbUpcoming.length + mbRecent.length
    console.log(`[sync] Complete: fetched=${totalFetched}, added=${addedCount}`)

    return NextResponse.json({
      message: addedCount > 0
        ? `${addedCount}件のリリースを登録しました`
        : '新しいリリースはありません',
      fetched: totalFetched,
      added: addedCount,
      details: {
        apple_music: itunesAlbums.length,
        apple_music_new: newItunesAlbums.length,
        apple_music_skipped_duplicate: skippedDuplicate,
        musicbrainz_upcoming: mbUpcoming.length,
        musicbrainz_recent: mbRecent.length,
      },
    })
  } catch (error) {
    console.error('[sync] Error fetching releases:', error)
    return NextResponse.json(
      { error: 'リリース情報の取得に失敗しました' },
      { status: 500 }
    )
  }
}

