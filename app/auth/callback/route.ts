import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const next = searchParams.get('next') ?? '/dashboard'

  const supabase = await createClient()

  // token_hash 方式（メール確認リンク）
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash, type: type as 'email' | 'signup' | 'recovery' })
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`)
    }
    return NextResponse.redirect(
      `${origin}/auth/error?error=${encodeURIComponent('メール確認に失敗しました。リンクの有効期限が切れている可能性があります。')}`
    )
  }

  // PKCE コード方式（OAuth・メール確認）
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`)
    }
    return NextResponse.redirect(
      `${origin}/auth/error?error=${encodeURIComponent('認証コードの処理に失敗しました。再度お試しください。')}`
    )
  }

  return NextResponse.redirect(
    `${origin}/auth/error?error=${encodeURIComponent('認証情報が見つかりませんでした。')}`
  )
}
