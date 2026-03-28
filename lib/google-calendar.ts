// Google Calendar API ユーティリティ
// OAuth 2.0 トークン管理 + カレンダーイベントの作成・更新・削除

import { createClient } from '@supabase/supabase-js'

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID!
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET!
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI! // 例: https://your-app.com/api/auth/google/callback

const CALENDAR_API = 'https://www.googleapis.com/calendar/v3'
const TOKEN_API = 'https://oauth2.googleapis.com/token'

// ── 型定義 ──────────────────────────────────────────────

export interface GoogleTokens {
  access_token: string
  refresh_token: string
  expires_at: number // Unix ms
}

export interface CalendarEvent {
  summary: string        // タイトル
  description?: string
  start: string          // YYYY-MM-DD（終日）or ISO 8601（時刻あり）
  end?: string           // 省略時は start と同日
  location?: string
  source?: {
    title: string
    url: string
  }
  extendedProperties?: {
    private: Record<string, string>
  }
}

// ── OAuth URL 生成 ──────────────────────────────────────

export function getGoogleOAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/calendar.events',
    access_type: 'offline',
    prompt: 'consent', // refresh_token を毎回取得
    state,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`
}

// ── 認可コード → トークン交換 ──────────────────────────

export async function exchangeCodeForTokens(code: string): Promise<GoogleTokens> {
  const res = await fetch(TOKEN_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: GOOGLE_REDIRECT_URI,
      grant_type: 'authorization_code',
    }),
  })
  if (!res.ok) throw new Error(`Token exchange failed: ${await res.text()}`)

  const data = await res.json()
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000,
  }
}

// ── アクセストークン更新（期限切れ時） ─────────────────

export async function refreshAccessToken(refreshToken: string): Promise<GoogleTokens> {
  const res = await fetch(TOKEN_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      grant_type: 'refresh_token',
    }),
  })
  if (!res.ok) throw new Error(`Token refresh failed: ${await res.text()}`)

  const data = await res.json()
  return {
    access_token: data.access_token,
    refresh_token: refreshToken, // refresh_token は変わらない
    expires_at: Date.now() + data.expires_in * 1000,
  }
}

// ── Supabase からトークンを取得・自動更新 ───────────────

export async function getValidTokens(userId: string): Promise<GoogleTokens | null> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY! // サーバーサイド専用
  )

  const { data, error } = await supabase
    .from('google_calendar_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('user_id', userId)
    .single()

  if (error || !data) return null

  const tokens: GoogleTokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at,
  }

  // 5分前に期限切れなら自動更新
  if (tokens.expires_at < Date.now() + 5 * 60 * 1000) {
    const refreshed = await refreshAccessToken(tokens.refresh_token)
    await supabase
      .from('google_calendar_tokens')
      .update({
        access_token: refreshed.access_token,
        expires_at: refreshed.expires_at,
      })
      .eq('user_id', userId)
    return refreshed
  }

  return tokens
}

// ── カレンダーイベントの作成 ────────────────────────────

export async function createCalendarEvent(
  accessToken: string,
  event: CalendarEvent,
  calendarId = 'primary'
): Promise<string> {
  const isAllDay = /^\d{4}-\d{2}-\d{2}$/.test(event.start)
  const endDate = event.end ?? (isAllDay ? nextDay(event.start) : event.start)

  const body = {
    summary: event.summary,
    description: event.description,
    location: event.location,
    source: event.source,
    extendedProperties: event.extendedProperties,
    ...(isAllDay
      ? { start: { date: event.start }, end: { date: endDate } }
      : { start: { dateTime: event.start }, end: { dateTime: endDate } }),
  }

  const res = await fetch(`${CALENDAR_API}/calendars/${calendarId}/events`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Create event failed: ${await res.text()}`)

  const data = await res.json()
  return data.id as string
}

// ── extendedProperties.private でイベント検索 ──────────

export async function findEventByPrivateProperty(
  accessToken: string,
  key: string,
  value: string,
  calendarId = 'primary'
): Promise<string | null> {
  const params = new URLSearchParams({
    privateExtendedProperty: `${key}=${value}`,
    maxResults: '1',
  })
  const res = await fetch(
    `${CALENDAR_API}/calendars/${calendarId}/events?${params}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  if (!res.ok) return null

  const data = await res.json()
  return data.items?.[0]?.id ?? null
}

// ── イベント削除 ────────────────────────────────────────

export async function deleteCalendarEvent(
  accessToken: string,
  eventId: string,
  calendarId = 'primary'
): Promise<void> {
  await fetch(`${CALENDAR_API}/calendars/${calendarId}/events/${eventId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
}

// ── ユーティリティ ──────────────────────────────────────

function nextDay(dateStr: string): string {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}
