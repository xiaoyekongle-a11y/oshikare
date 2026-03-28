import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { Toaster } from '@/components/ui/sonner'
import { ServiceWorkerRegister } from '@/components/service-worker-register'
import './globals.css'

const _geist = Geist({ subsets: ["latin"] });
const _geistMono = Geist_Mono({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: 'オシカレ | 推しの日程管理カレンダー',
  description: '複数の推し情報を1画面で。もう、SNSの海で迷子にならない。推しのスケジュール、公式情報を一括管理。',
  generator: 'v0.app',
  manifest: '/manifest.json',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
  openGraph: {
    title: 'オシカレ | 推しの日程管理カレンダー',
    description: '複数の推し情報を1画面で。もう、SNSの海で迷子にならない。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'オシカレ | 推しの日程管理カレンダー',
    description: '複数の推し情報を1画面で。もう、SNSの海で迷子にならない。',
  },
}

export const viewport: Viewport = {
  themeColor: '#1a1625',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ja">
      <body className="font-sans antialiased">
        {children}
        <ServiceWorkerRegister />
        <Toaster />
        <Analytics />
      </body>
    </html>
  )
}
