// Google OAuth 開始エンドポイント
// GET /api/auth/google → Googleの認証画面へリダイレクト

import { getGoogleOAuthUrl } from '@/lib/google-calendar'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: '未ログインです' }, { status: 401 })
  }

  // state にユーザーIDを埋め込み（CSRF対策兼ユーザー識別）
  const state = Buffer.from(JSON.stringify({ userId: user.id })).toString('base64url')
  const url = getGoogleOAuthUrl(state)

  return NextResponse.redirect(url)
}
