"use client"

import { useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Heart, AlertTriangle, ArrowLeft, Mail, Loader2, CheckCircle } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

import { Suspense } from "react"

function AuthErrorContent() {
  const searchParams = useSearchParams()
  const errorCode = searchParams.get("error_code")
  const errorDescription = searchParams.get("error_description")
  
  const [email, setEmail] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isResent, setIsResent] = useState(false)
  const [resendError, setResendError] = useState<string | null>(null)

  const isExpiredLink = errorCode === "otp_expired"

  const handleResendEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setResendError(null)

    try {
      const supabase = createClient()
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      })

      if (error) {
        setResendError(error.message)
        return
      }

      setIsResent(true)
    } catch {
      setResendError("再送信に失敗しました。もう一度お試しください。")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="w-full max-w-md bg-card/80 backdrop-blur text-center">
      <CardHeader>
        <div className="mx-auto w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <AlertTriangle className="h-8 w-8 text-destructive" />
        </div>
        <CardTitle className="text-2xl">認証エラー</CardTitle>
        <CardDescription>
          {errorDescription 
            ? decodeURIComponent(errorDescription.replace(/\+/g, " "))
            : "認証処理中にエラーが発生しました"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isExpiredLink && !isResent && (
          <>
            <p className="text-muted-foreground text-sm">
              確認メールの有効期限が切れています。
              下のフォームからメールを再送信できます。
            </p>
            <form onSubmit={handleResendEmail} className="space-y-4 text-left">
              {resendError && (
                <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
                  {resendError}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">登録したメールアドレス</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={isLoading || !email}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    送信中...
                  </>
                ) : (
                  <>
                    <Mail className="mr-2 h-4 w-4" />
                    確認メールを再送信
                  </>
                )}
              </Button>
            </form>
          </>
        )}

        {isResent && (
          <div className="p-4 rounded-lg bg-primary/10 border border-primary/20">
            <CheckCircle className="h-8 w-8 text-primary mx-auto mb-2" />
            <p className="text-sm text-primary font-medium">
              確認メールを再送信しました
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              メールを確認して、新しいリンクをクリックしてください。
            </p>
          </div>
        )}

        {!isExpiredLink && (
          <p className="text-muted-foreground">
            リンクの有効期限が切れているか、既に使用されている可能性があります。
            もう一度お試しください。
          </p>
        )}
      </CardContent>
      <CardFooter className="flex flex-col gap-4">
        <Link href="/auth/login" className="w-full">
          <Button variant="outline" className="w-full">
            <ArrowLeft className="mr-2 h-4 w-4" />
            ログインページへ戻る
          </Button>
        </Link>
      </CardFooter>
    </Card>
  )
}

export default function AuthErrorPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-destructive/10 via-background to-background">
      <Link href="/" className="flex items-center gap-2 mb-8">
        <Heart className="h-8 w-8 text-primary" fill="currentColor" />
        <span className="text-2xl font-bold">オシカレ</span>
      </Link>

      <Suspense fallback={
        <Card className="w-full max-w-md bg-card/80 backdrop-blur text-center h-[400px] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </Card>
      }>
        <AuthErrorContent />
      </Suspense>
    </div>
  )
}

