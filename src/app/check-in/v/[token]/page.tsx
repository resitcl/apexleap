import { QrCheckInPage } from '@/components/check-in/QrCheckInPage'

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <QrCheckInPage code={{ qrToken: (await params).token }} />
}
