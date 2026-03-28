import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Heart, Mail, ArrowRight } from "lucide-react"

export default function SignUpSuccessPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-background to-background">
      <Link href="/" className="flex items-center gap-2 mb-8">
        <Heart className="h-8 w-8 text-primary" fill="currentColor" />
        <span className="text-2xl font-bold">オシカレ</span>
      </Link>

      <Card className="w-full max-w-md bg-card/80 backdrop-blur text-center">
        <CardHeader>
          <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <Mail className="h-8 w-8 text-primary" />
          </div>
          <CardTitle className="text-2xl">メールを確認してください</CardTitle>
          <CardDescription>
            登録確認メールを送信しました
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            メールに記載されたリンクをクリックして、アカウントの登録を完了してください。
          </p>
          <p className="text-sm text-muted-foreground mt-4">
            メールが届かない場合は、迷惑メールフォルダをご確認ください。
          </p>
        </CardContent>
        <CardFooter className="flex flex-col gap-4">
          <Link href="/auth/login" className="w-full">
            <Button variant="outline" className="w-full">
              ログインページへ
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </CardFooter>
      </Card>
    </div>
  )
}
