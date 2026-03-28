// LiveFans スクレイパー
// livefans.jp からアーティストの今後のライブ情報を取得する（認証不要）
// 実際のHTML構造に基づいて実装

const LF_BASE_URL = 'https://www.livefans.jp'
const LF_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

// Rate limiting: 連続リクエストを避ける（1.5秒間隔）
let lastRequestTime = 0

async function rateLimitedFetch(url: string): Promise<Response> {
  const now = Date.now()
  const elapsed = now - lastRequestTime
  if (elapsed < 1500) {
    await new Promise((resolve) => setTimeout(resolve, 1500 - elapsed))
  }
  lastRequestTime = Date.now()

  return fetch(url, {
    headers: {
      'User-Agent': LF_USER_AGENT,
      'Accept-Language': 'ja,en;q=0.9',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    cache: 'no-store',
  })
}

export interface LiveFansEvent {
  title: string
  date: string       // YYYY-MM-DD
  time?: string      // HH:MM（任意）
  venue: string
  prefecture: string
  url: string
  livefans_event_id: string
}

/**
 * /artists/future/{id} ページのHTMLをパースしてイベント情報を取得する
 *
 * HTML構造（実測）:
 *   ### [タイトル](https://www.livefans.jp/events/1891887)
 *   2026/04/04 (土) 12:30
 *   ＠会場名 (都道府県)
 */
function parseFutureEventsHtml(html: string): LiveFansEvent[] {
  const events: LiveFansEvent[] = []
  const seen = new Set<string>()

  // イベントIDの一覧を取得
  const eventIdMatches = [...html.matchAll(/href="(\/events\/(\d+))"/g)]

  for (const m of eventIdMatches) {
    const eventPath = m[1]
    const eventId = m[2]
    if (seen.has(eventId)) continue
    seen.add(eventId)

    // イベントIDの周辺テキストから日付・会場を抽出
    const idx = html.indexOf(m[0])
    const chunk = html.slice(Math.max(0, idx - 100), idx + 600)

    // 日付: YYYY/MM/DD
    const dateMatch = chunk.match(/(\d{4})\/(\d{2})\/(\d{2})/)
    if (!dateMatch) continue
    const date = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`

    // 時刻: HH:MM（曜日の後）
    const timeMatch = chunk.match(/\([日月火水木金土]\)\s+(\d{2}:\d{2})/)

    // 会場: ＠会場名 (都道府県)
    const venueMatch = chunk.match(/＠([^(\n]+?)\s*\(([^)]+)\)/)

    // タイトル: リンクのテキスト
    const titleMatch = chunk.match(/href="\/events\/\d+"[^>]*>\s*([\s\S]*?)\s*<\/a/)
    const title = titleMatch
      ? titleMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
      : `ライブ (${date})`

    events.push({
      title,
      date,
      time: timeMatch?.[1],
      venue: venueMatch?.[1].trim() || '',
      prefecture: venueMatch?.[2].trim() || '',
      url: `${LF_BASE_URL}${eventPath}`,
      livefans_event_id: eventId,
    })
  }

  // 日付昇順でソート
  events.sort((a, b) => a.date.localeCompare(b.date))
  console.log(`[LiveFans] Parsed ${events.length} upcoming events`)
  return events
}

/**
 * LiveFansのアーティストIDから今後のライブ情報を取得する
 *
 * livefans_artist_id の調べ方:
 *   https://www.livefans.jp でアーティストを検索し、
 *   アーティストページのURL末尾の数字が livefans_artist_id
 *   例: https://www.livefans.jp/artists/143428 → "143428"
 */
export async function getLiveFansUpcomingEvents(livefansArtistId: string): Promise<LiveFansEvent[]> {
  const url = `${LF_BASE_URL}/artists/future/${livefansArtistId}`
  console.log(`[LiveFans] Fetching: ${url}`)

  try {
    const res = await rateLimitedFetch(url)
    if (!res.ok) {
      console.error(`[LiveFans] Fetch failed: ${res.status}`)
      return []
    }

    const html = await res.text()
    const events = parseFutureEventsHtml(html)

    // 件数が少ない場合は /search/artist/{id}?year=after も追加で取得
    if (events.length < 5) {
      const searchUrl = `${LF_BASE_URL}/search/artist/${livefansArtistId}?year=after`
      console.log(`[LiveFans] Fetching additional: ${searchUrl}`)
      const res2 = await rateLimitedFetch(searchUrl)
      if (res2.ok) {
        const html2 = await res2.text()
        const moreEvents = parseFutureEventsHtml(html2)
        const seenIds = new Set(events.map((e) => e.livefans_event_id))
        for (const e of moreEvents) {
          if (!seenIds.has(e.livefans_event_id)) {
            events.push(e)
            seenIds.add(e.livefans_event_id)
          }
        }
        events.sort((a, b) => a.date.localeCompare(b.date))
      }
    }

    return events
  } catch (err) {
    console.error('[LiveFans] Error:', err)
    return []
  }
}
