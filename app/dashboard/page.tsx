import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { OshiGrid } from "@/components/oshi-grid"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import Link from "next/link"

export default async function DashboardPage() {
  const supabase = await createClient()

  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    redirect("/auth/login")
  }

  const { data: oshiList, error } = await supabase
    .from("user_oshi")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })

  if (error) {
    console.error("Error fetching oshi list:", error)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">マイオシ</h1>
          <p className="text-muted-foreground">推しのリリース・ライブ情報をチェック</p>
        </div>
        <Link href="/dashboard/add">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            オシを追加
          </Button>
        </Link>
      </div>

      <OshiGrid oshiList={oshiList || []} />
    </div>
  )
}
