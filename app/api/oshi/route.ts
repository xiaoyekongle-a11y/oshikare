import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { apple_music_artist_id, artist_name, artist_image_url } = body

  if (!apple_music_artist_id || !artist_name) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  // 重複チェック
  const { data: existing } = await supabase
    .from('user_oshi')
    .select('id')
    .eq('user_id', user.id)
    .eq('apple_music_artist_id', apple_music_artist_id)
    .single()

  if (existing) {
    return NextResponse.json({ error: 'Already added' }, { status: 409 })
  }

  const { data: oshi, error } = await supabase
    .from('user_oshi')
    .insert({
      user_id: user.id,
      apple_music_artist_id,
      artist_name,
      artist_image_url: artist_image_url ?? null,
    })
    .select()
    .single()

  if (error) {
    console.error('Insert error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ oshi })
}