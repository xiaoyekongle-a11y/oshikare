"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Field, FieldGroup, FieldLabel, FieldDescription } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { ArrowLeft, Bell, BellOff, User, Save } from "lucide-react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { usePushNotifications } from "@/hooks/use-push-notifications"
import { toast } from "sonner"

export default function SettingsPage() {
  const router = useRouter()
  const supabase = createClient()
  const { 
    permission, 
    isSubscribed, 
    isSupported, 
    isLoading: isPushLoading,
    subscribe, 
    unsubscribe 
  } = usePushNotifications()

  const [profile, setProfile] = useState({ display_name: "" })
  const [isProfileLoading, setIsProfileLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push("/auth/login")
        return
      }

      const { data } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .single()

      if (data) {
        setProfile({ display_name: data.display_name || "" })
      }
      setIsProfileLoading(false)
    }

    loadProfile()
  }, [supabase, router])

  const handleSaveProfile = async () => {
    setIsSaving(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error("Not authenticated")

      const { error } = await supabase
        .from("profiles")
        .update({ 
          display_name: profile.display_name,
          updated_at: new Date().toISOString()
        })
        .eq("id", user.id)

      if (error) throw error
      toast.success("プロフィールを更新しました")
    } catch (error) {
      console.error("Error saving profile:", error)
      toast.error("プロフィールの更新に失敗しました")
    } finally {
      setIsSaving(false)
    }
  }

  const handleNotificationToggle = async () => {
    if (isSubscribed) {
      const result = await unsubscribe()
      if (result.success) {
        toast.success("通知をオフにしました")
      } else {
        toast.error("通知の解除に失敗しました")
      }
    } else {
      const result = await subscribe()
      if (result.success) {
        toast.success("通知を有効にしました")
      } else if (result.error === "Permission denied") {
        toast.error("通知の許可が拒否されました。ブラウザの設定から許可してください。")
      } else {
        toast.error("通知の有効化に失敗しました")
      }
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center gap-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">設定</h1>
          <p className="text-muted-foreground">アカウントと通知の設定</p>
        </div>
      </div>

      {/* Profile Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            プロフィール
          </CardTitle>
          <CardDescription>表示名やアバターを設定します</CardDescription>
        </CardHeader>
        <CardContent>
          {isProfileLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : (
            <FieldGroup>
              <Field>
                <FieldLabel>表示名</FieldLabel>
                <Input
                  value={profile.display_name}
                  onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
                  placeholder="表示名を入力"
                />
              </Field>
              <Button onClick={handleSaveProfile} disabled={isSaving} className="gap-2">
                {isSaving ? <Spinner /> : <Save className="h-4 w-4" />}
                保存
              </Button>
            </FieldGroup>
          )}
        </CardContent>
      </Card>

      {/* Notification Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            通知設定
          </CardTitle>
          <CardDescription>プッシュ通知でイベントのリマインダーを受け取れます</CardDescription>
        </CardHeader>
        <CardContent>
          {!isSupported ? (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-muted">
              <BellOff className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="font-medium">プッシュ通知は利用できません</p>
                <p className="text-sm text-muted-foreground">
                  お使いのブラウザはプッシュ通知に対応していません
                </p>
              </div>
            </div>
          ) : (
            <FieldGroup>
              <Field className="flex items-center justify-between">
                <div>
                  <FieldLabel>プッシュ通知</FieldLabel>
                  <FieldDescription>
                    {permission === "denied" 
                      ? "ブラウザの設定で通知がブロックされています"
                      : "スケジュールのリマインダーを受け取る"
                    }
                  </FieldDescription>
                </div>
                <Switch
                  checked={isSubscribed}
                  onCheckedChange={handleNotificationToggle}
                  disabled={isPushLoading || permission === "denied"}
                />
              </Field>
              {permission === "denied" && (
                <p className="text-sm text-muted-foreground">
                  通知を有効にするには、ブラウザの設定からこのサイトの通知を許可してください。
                </p>
              )}
            </FieldGroup>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
