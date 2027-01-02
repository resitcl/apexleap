import { QrCheckInPage } from '@/components/check-in/QrCheckInPage'

/** El código que antes se imprimía desde Sedes: los que ya están pegados en la pared siguen sirviendo. */
export default async function Page({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params
  return <QrCheckInPage code={{ venueId }} path={`/check-in/venue/${venueId}`} />
}
