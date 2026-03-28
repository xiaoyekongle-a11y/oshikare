// iTunes Search API utilities
// Apple MusicのバックエンドであるiTunes APIを利用します。（認証不要・商用利用フリー）

export interface ITunesArtist {
  wrapperType: string
  artistType: string
  artistName: string
  artistLinkUrl: string
  artistId: number
  primaryGenreName: string
}

export interface ITunesAlbum {
  wrapperType: string
  collectionType: string
  artistId: number
  collectionId: number
  artistName: string
  collectionName: string
  collectionViewUrl: string // アフィリエイト用リンクへの変換のベースになります
  artworkUrl100: string
  collectionPrice: number
  releaseDate: string
  trackCount: number
  copyright: string
  country: string
  currency: string
  primaryGenreName: string
}

interface ITunesSearchResponse<T> {
  resultCount: number
  results: T[]
}

/**
 * iTunes Search API でアーティストを検索する
 */
export async function searchITunesArtists(query: string, limit = 10): Promise<ITunesArtist[]> {
  if (!query) return []

  // urlSearchParamsを構築
  const params = new URLSearchParams({
    term: query,
    entity: 'musicArtist',
    country: 'jp',
    limit: limit.toString(),
    lang: 'ja_jp',
  })

  // 1分間に約20件程度の制限があるが認証ヘッダーなどは一切不要
  const response = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
    cache: 'no-store', // 最新の検索結果をフェッチ
  })

  if (!response.ok) {
    throw new Error(`Failed to search iTunes artists: ${response.status} ${await response.text()}`)
  }

  const data: ITunesSearchResponse<ITunesArtist> = await response.json()
  return data.results
}

/**
 * iTunes Search API で特定のアーティスト情報を取得する
 */
export async function getITunesArtist(artistId: number): Promise<ITunesArtist | null> {
  const params = new URLSearchParams({
    id: artistId.toString(),
    country: 'jp',
    lang: 'ja_jp',
  })

  const response = await fetch(`https://itunes.apple.com/lookup?${params.toString()}`, {
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`Failed to get iTunes artist: ${response.status} ${await response.text()}`)
  }

  const data: ITunesSearchResponse<ITunesArtist> = await response.json()
  return data.results.length > 0 ? data.results[0] : null
}

/**
 * iTunes Search API でアーティストのアルバム（リリース）情報を取得する
 * entity=album を指定すると、最初の要素がartist、以降の要素がalbumとして返却される。
 */
export async function getITunesArtistAlbums(
  artistId: number,
  limit = 200 // iTunesのlimit上限は200
): Promise<ITunesAlbum[]> {
  const params = new URLSearchParams({
    id: artistId.toString(),
    entity: 'album',
    country: 'jp',
    limit: limit.toString(),
    lang: 'ja_jp',
  })

  const response = await fetch(`https://itunes.apple.com/lookup?${params.toString()}`, {
    cache: 'no-store', // 新譜をキャッチするためにキャッシュ回避
  })

  if (!response.ok) {
    throw new Error(`Failed to get iTunes albums: ${response.status} ${await response.text()}`)
  }

  const data: ITunesSearchResponse<any> = await response.json()
  
  // wrapperType === 'collection' かつ Album / Single / EP のみ抽出（artist情報等を除外）
  const albums: ITunesAlbum[] = data.results.filter(
    (item) =>
      item.wrapperType === 'collection' &&
      ['Album', 'Single', 'EP'].includes(item.collectionType)
  )

  // リリース日の降順でソート（新しい順）
  albums.sort((a, b) => new Date(b.releaseDate).getTime() - new Date(a.releaseDate).getTime())

  return albums
}
