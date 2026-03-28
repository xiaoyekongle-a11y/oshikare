// MusicBrainz API utilities
// 未来のリリース予定 + 直近のリリースを取得するために使用

const MB_BASE_URL = 'https://musicbrainz.org/ws/2'
const MB_USER_AGENT = 'Oshikare/1.0.0 (oshikare-app)'

// Rate limiting: MusicBrainz は 1秒に1リクエストまで
let lastRequestTime = 0

async function rateLimitedFetch(url: string): Promise<Response> {
  const now = Date.now()
  const timeSinceLastRequest = now - lastRequestTime
  if (timeSinceLastRequest < 1100) {
    await new Promise(resolve => setTimeout(resolve, 1100 - timeSinceLastRequest))
  }
  lastRequestTime = Date.now()

  return fetch(url, {
    headers: {
      'User-Agent': MB_USER_AGENT,
      Accept: 'application/json',
    },
    cache: 'no-store',
  })
}

export interface MusicBrainzRelease {
  id: string
  title: string
  date: string // YYYY-MM-DD or YYYY-MM or YYYY
  status: string // 'Official', 'Promotion', etc.
  'release-group': {
    id: string
    title: string
    'primary-type': string // 'Album', 'Single', 'EP', etc.
  }
  country?: string
}

interface MusicBrainzBrowseResponse {
  releases: MusicBrainzRelease[]
  'release-count': number
  'release-offset': number
}

export interface MusicBrainzEvent {
  id: string
  name: string
  'life-span': {
    begin: string // YYYY-MM-DD
    end?: string
  }
  time?: string
  type?: string // 'Concert', 'Festival', etc.
}

interface MusicBrainzEventBrowseResponse {
  events: MusicBrainzEvent[]
  'event-count': number
  'event-offset': number
}

interface MusicBrainzArtistSearchResponse {
  artists: {
    id: string
    name: string
    'ext:score': number
    aliases?: { name: string; locale: string }[]
  }[]
}

/**
 * ローカルタイムゾーンで YYYY-MM-DD 文字列を生成（UTC依存しない）
 */
function getLocalDateString(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * アーティスト名からMusicBrainz IDを検索
 * スコア閾値とエイリアスマッチングで精度を向上
 */
export async function searchMusicBrainzArtist(
  artistName: string
): Promise<string | null> {
  const query = encodeURIComponent(artistName)
  const url = `${MB_BASE_URL}/artist/?query=${query}&fmt=json&limit=10`

  try {
    const response = await rateLimitedFetch(url)
    if (!response.ok) {
      console.error(`MusicBrainz artist search failed: ${response.status}`)
      return null
    }

    const data: MusicBrainzArtistSearchResponse = await response.json()
    if (!data.artists || data.artists.length === 0) {
      console.log(`MusicBrainz: No artist results for "${artistName}"`)
      return null
    }

    const normalizedQuery = artistName.toLowerCase().trim()

    // 1. 名前が完全一致するアーティストを優先
    for (const artist of data.artists) {
      if (artist.name.toLowerCase().trim() === normalizedQuery) {
        console.log(`MusicBrainz: Exact name match: "${artist.name}" (score: ${artist['ext:score']})`)
        return artist.id
      }
    }

    // 2. エイリアス（別名）が完全一致するアーティストを探す
    for (const artist of data.artists) {
      if (artist.aliases) {
        for (const alias of artist.aliases) {
          if (alias.name.toLowerCase().trim() === normalizedQuery) {
            console.log(`MusicBrainz: Alias match: "${artist.name}" via alias "${alias.name}" (score: ${artist['ext:score']})`)
            return artist.id
          }
        }
      }
    }

    // 3. スコアが80以上の最初の結果を使用
    const topResult = data.artists[0]
    if (topResult['ext:score'] >= 80) {
      console.log(`MusicBrainz: High score match: "${topResult.name}" (score: ${topResult['ext:score']})`)
      return topResult.id
    }

    // 4. スコアが低い場合でも最初の結果を使うが警告ログ
    console.warn(`MusicBrainz: Low confidence match for "${artistName}": "${topResult.name}" (score: ${topResult['ext:score']})`)
    return topResult.id
  } catch (error) {
    console.error('MusicBrainz artist search error:', error)
    return null
  }
}

/**
 * MusicBrainzからアーティストの全リリースを取得（browseエンドポイント使用）
 */
async function getAllReleases(artistMbid: string): Promise<MusicBrainzRelease[]> {
  const allReleases: MusicBrainzRelease[] = []
  let offset = 0
  const limit = 100

  // 最大3回ページネーション（300件まで）
  for (let page = 0; page < 3; page++) {
    const url = `${MB_BASE_URL}/release?artist=${artistMbid}&fmt=json&limit=${limit}&offset=${offset}&inc=release-groups`

    try {
      const response = await rateLimitedFetch(url)
      if (!response.ok) {
        console.error(`MusicBrainz browse failed: ${response.status}`)
        break
      }

      const data: MusicBrainzBrowseResponse = await response.json()
      if (!data.releases || data.releases.length === 0) break

      allReleases.push(...data.releases)
      console.log(`MusicBrainz: Fetched page ${page + 1}, got ${data.releases.length} releases (total: ${allReleases.length}/${data['release-count']})`)

      // 全件取得済みなら終了
      if (allReleases.length >= (data['release-count'] || 0)) break
      offset += limit
    } catch (error) {
      console.error('MusicBrainz browse error:', error)
      break
    }
  }

  return allReleases
}

/**
 * MusicBrainzからアーティストの未来のリリース予定と直近N日のリリースを同時に取得
 * 日付比較はローカルタイムゾーン基準で行う（UTC依存を排除）
 */
export async function getUpcomingAndRecentReleases(
  artistName: string,
  daysBack: number = 14
): Promise<{ upcoming: MusicBrainzRelease[]; recent: MusicBrainzRelease[] }> {
  const mbid = await searchMusicBrainzArtist(artistName)
  if (!mbid) {
    console.log(`MusicBrainz: Artist not found: ${artistName}`)
    return { upcoming: [], recent: [] }
  }

  const allReleases = await getAllReleases(mbid)
  
  // ローカルタイムゾーン基準で日付文字列を生成（UTCずれを防止）
  const today = new Date()
  const todayStr = getLocalDateString(today)
  const pastDate = new Date(today)
  pastDate.setDate(pastDate.getDate() - daysBack)
  const pastDateStr = getLocalDateString(pastDate)

  console.log(`MusicBrainz: Date range - past: ${pastDateStr}, today: ${todayStr}`)
  console.log(`MusicBrainz: Total releases to filter: ${allReleases.length}`)

  const upcomingReleases: MusicBrainzRelease[] = []
  const recentReleases: MusicBrainzRelease[] = []
  
  const seenUpcoming = new Set<string>()
  const seenRecent = new Set<string>()
  let noDateCount = 0

  for (const release of allReleases) {
    if (!release.date) {
      noDateCount++
      continue
    }
    const dateStr = normalizeDate(release.date)
    const rgId = release['release-group']?.id

    // 未来のリリース
    if (dateStr > todayStr) {
      if (rgId && !seenUpcoming.has(rgId)) {
        seenUpcoming.add(rgId)
        upcomingReleases.push(release)
        console.log(`MusicBrainz: [UPCOMING] "${release.title}" (${dateStr})`)
      }
    } 
    // 直近のリリース
    else if (dateStr >= pastDateStr && dateStr <= todayStr) {
      if (rgId && !seenRecent.has(rgId)) {
        seenRecent.add(rgId)
        recentReleases.push(release)
        console.log(`MusicBrainz: [RECENT] "${release.title}" (${dateStr})`)
      }
    }
  }

  console.log(`MusicBrainz: Results - upcoming: ${upcomingReleases.length}, recent: ${recentReleases.length}, no-date: ${noDateCount}`)

  return { upcoming: upcomingReleases, recent: recentReleases }
}


/**
 * 不完全な日付文字列を YYYY-MM-DD に正規化
 */
function normalizeDate(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  if (/^\d{4}-\d{2}$/.test(dateStr)) return `${dateStr}-01`
  if (/^\d{4}$/.test(dateStr)) return `${dateStr}-01-01`
  return dateStr
}

/**
 * MusicBrainzからアーティストのイベント（ライブ・コンサート等）を取得
 */
export async function getArtistEvents(artistName: string): Promise<MusicBrainzEvent[]> {
  const mbid = await searchMusicBrainzArtist(artistName)
  if (!mbid) return []

  const allEvents: MusicBrainzEvent[] = []
  let offset = 0
  const limit = 100

  // 최대 3ページネーション
  for (let page = 0; page < 3; page++) {
    const url = `${MB_BASE_URL}/event?artist=${mbid}&fmt=json&limit=${limit}&offset=${offset}`
    try {
      const response = await rateLimitedFetch(url)
      if (!response.ok) {
        console.error(`MusicBrainz event browse failed: ${response.status}`)
        break
      }
      const data: MusicBrainzEventBrowseResponse = await response.json()
      if (!data.events || data.events.length === 0) break

      allEvents.push(...data.events)
      console.log(`MusicBrainz: Fetched page ${page + 1}, got ${data.events.length} events`)

      if (allEvents.length >= (data['event-count'] || 0)) break
      offset += limit
    } catch (error) {
      console.error('MusicBrainz event browse error:', error)
      break
    }
  }

  // 今後（または本日以降）のイベントのみをフィルタリングする場合：
  // const todayStr = getLocalDateString(new Date())
  // return allEvents.filter(e => e['life-span']?.begin >= todayStr)
  
  // 今回は一旦、イベント（過去未来含む）を返す。
  // 必要に応じて route 側で未来のものだけ拾う制御をする
  return allEvents
}
