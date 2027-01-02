import { QrCheckInPage } from '@/components/check-in/QrCheckInPage'

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <QrCheckInPage code={{ qrToken: token }} path={`/check-in/v/${token}`} />
}
