import { NextResponse } from 'next/server'
import { searchITunesArtists } from '@/lib/itunes'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('q')

    if (!query) {
      return NextResponse.json({ artists: [] })
    }

    const artists = await searchITunesArtists(query)
    return NextResponse.json({ artists })
  } catch (error) {
    console.error('iTunes search error:', error)
    return NextResponse.json(
      { error: 'Failed to search artists' },
      { status: 500 }
    )
  }
}
