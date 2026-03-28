// Google OAuth コールバック
// GET /api/auth/google/callback?code=...&state=...
// トークンをSupabaseに保存後、ダッシュボードへリダイレクト

import { exchangeCodeForTokens } from '@/lib/google-calendar'
import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const error = searchParams.get('error')

  // ユーザーが拒否した場合
  if (error) {
    return NextResponse.redirect(new URL('/settings?google=denied', req.url))
  }

  if (!code || !state) {
    return NextResponse.redirect(new URL('/settings?google=error', req.url))
  }

  // state からユーザーIDを復元
  let userId: string
  try {
    const decoded = JSON.parse(Buffer.from(state, 'base64url').toString())
    userId = decoded.userId
  } catch {
    return NextResponse.redirect(new URL('/settings?google=error', req.url))
  }

  // 現在のセッションユーザーと一致するか確認
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.id !== userId) {
    return NextResponse.redirect(new URL('/settings?google=error', req.url))
  }

  try {
    const tokens = await exchangeCodeForTokens(code)

    // Service Role でトークンを保存（RLSをバイパス）
    const serviceClient = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    await serviceClient.from('google_calendar_tokens').upsert({
      user_id: userId,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: tokens.expires_at,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' })

    return NextResponse.redirect(new URL('/settings?google=connected', req.url))
  } catch (err) {
    console.error('[Google OAuth] Token exchange error:', err)
    return NextResponse.redirect(new URL('/settings?google=error', req.url))
  }
}
