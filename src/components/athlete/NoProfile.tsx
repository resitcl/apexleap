import { PageHeader } from '@/components/shell/PageHeader'
import { EmptyState, Page } from '@/components/ui/page-kit'

/** La cuenta con que se entró no calza con ninguna ficha del club: el portal las une por el correo. */
export function NoProfile() {
  return (
    <Page>
      <PageHeader />
      <EmptyState
        title="Tu perfil aún no está vinculado"
        description="Pide a la administración que ponga en tu ficha el mismo correo con que entras aquí."
      />
    </Page>
  )
}
