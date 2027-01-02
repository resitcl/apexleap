import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { auth } from "@clerk/nextjs/server"
import { Check } from "lucide-react"
import { ClubMark } from "@/components/shell/ClubMark"
import { Button } from "@/components/ui/button"
import { LEGAL } from "@/lib/legal"

export const metadata: Metadata = {
  title: { absolute: "ApexLeap: la administración de tu academia de jiu-jitsu" },
  description: "Graduaciones según asistencia, campeonatos, clases y cobros en un solo lugar, para academias de jiu-jitsu. Pruébalo gratis 14 días.",
}

const FEATURES = [
  { title: "Graduaciones", text: "Defines cuántas clases pide cada grado y cada cinturón. La app cuenta las asistencias y te muestra quién está listo." },
  { title: "Campeonatos", text: "Los próximos de Smoothcomp en tu país. Marcas a cuáles va la academia y ves qué alumnos compiten, con su cinturón y su peso." },
  { title: "Asistencia con QR", text: "Tus alumnos escanean el código de la sede al llegar. Solo vale si de verdad están ahí." },
  { title: "Alumnos", text: "Cada ficha reúne contacto, salud, documentos, asistencia y pagos. Se inscriben en línea y tú apruebas." },
  { title: "Clases", text: "Horarios por sede y por profesor. Quien hace la clase pasa la lista desde su celular." },
  { title: "Cobros", text: "Las cuotas se generan solas según cada plan. Te pagan por transferencia, Mercado Pago o Flow." },
  { title: "Atrasos", text: "Avisos por correo antes y después del vencimiento, si los activas. Al tercer día de atraso, el portal del alumno solo permite pagar." },
  { title: "Finanzas", text: "Ingresos, gastos y sueldos de profesores, con el balance de cada mes." },
  { title: "Comunicación", text: "Correos a toda la academia o a un grupo, y videos o documentos que solo ven tus alumnos." },
]

const PANEL_ALT = "Graduaciones: cada alumno con su cinturón, su próximo grado y las clases que lleva"

const PORTAL = [
  "Las clases que lleva y las que pide su próximo grado",
  "Los campeonatos que vienen y su historial de medallas",
  "Sus horarios, su asistencia y lo que debe",
  "El pago en línea, o el envío de su comprobante",
  "En el celular, con el nombre y el color de tu academia",
]

const STEPS = [
  { title: "Crea tu academia", text: "Te pedimos el nombre, la ciudad y el enlace que usarán tus alumnos." },
  { title: "Suma a tus alumnos", text: "Agrégalos tú o envíales el enlace para que se inscriban." },
  { title: "Define planes y graduaciones", text: "Cuánto se paga y cuántas clases pide cada cinturón. Desde ahí las cuotas y el avance se calculan solos." },
]

const INCLUDED = ["Hasta 200 alumnos", "Todas las funciones", "El portal de tus alumnos", "Las cuentas de tu equipo", "Soporte y actualizaciones"]

export default async function LandingPage() {
  const { userId } = await auth()
  const start = userId ? { href: "/post-auth", label: "Ir a mi cuenta" } : { href: "/sign-up", label: "Probar gratis 14 días" }

  return (
    <div className="min-h-dvh bg-background text-base">
      <header className="glass sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-4 md:px-6">
          <Link href="/" className="flex items-center gap-2.5 rounded-md font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <ClubMark name="ApexLeap" logoUrl={null} />
            ApexLeap
          </Link>
          <nav aria-label="En esta página" className="flex gap-6 text-sm text-muted-foreground max-md:hidden">
            <a href="#incluye" className="hover:text-foreground">Qué incluye</a>
            <a href="#pasos" className="hover:text-foreground">Cómo empezar</a>
            <a href="#precio" className="hover:text-foreground">Precio</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {userId ? (
              <Button asChild><Link href={start.href}>{start.label}</Link></Button>
            ) : (
              <>
                <Button asChild variant="outline"><Link href="/sign-in">Iniciar sesión</Link></Button>
                <Button asChild className="max-sm:hidden"><Link href="/sign-up">Crear mi academia</Link></Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 md:px-6">
        <section className="pt-14 md:pt-20">
          <h1 className="max-w-3xl text-4xl font-semibold tracking-[-0.035em] text-balance md:text-6xl">
            La administración de tu academia de <span className="whitespace-nowrap">jiu-jitsu</span>, en un solo lugar
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
            Alumnos, graduaciones, asistencia, campeonatos y cobros, sin planillas sueltas ni pagos perdidos en el chat.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild size="lg"><Link href={start.href}>{start.label}</Link></Button>
            {!userId && <p className="text-muted-foreground">Sin tarjeta. Cancelas cuando quieras.</p>}
          </div>

          {/* En celular se muestra el panel como se ve en un celular: el de computador no se alcanzaría a leer. */}
          <div className="mt-16 overflow-hidden rounded-3xl shadow-float max-md:hidden">
            <Screenshot name="panel" width={2560} height={1600} alt={PANEL_ALT} className="w-full" sizes="(min-width: 1152px) 1104px, 100vw" />
          </div>
          <div className="mt-12 overflow-hidden rounded-3xl shadow-float md:hidden">
            <Screenshot name="panel-celular" width={780} height={1520} alt={PANEL_ALT} className="w-full" sizes="100vw" />
          </div>
        </section>

        <section id="incluye" className="scroll-mt-16 pt-20 md:pt-28">
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Qué incluye</h2>
          <dl className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ title, text }) => (
              <div key={title} className="border-t pt-4">
                <dt className="font-medium">{title}</dt>
                <dd className="mt-1 text-pretty text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-10 text-muted-foreground">¿Enseñas otra disciplina? También sirve para judo, MMA, muay thai y clubes de equipo.</p>
        </section>

        <section className="grid items-center gap-10 pt-20 md:grid-cols-2 md:gap-16 md:pt-28">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">Cada alumno ve cuánto le falta para su próximo cinturón</h2>
            <ul className="mt-6 space-y-3">
              {PORTAL.map((text) => <CheckItem key={text}>{text}</CheckItem>)}
            </ul>
          </div>
          <div className="flex justify-center overflow-hidden rounded-3xl bg-foreground/6 px-6 pt-10 md:px-10">
            <Screenshot name="portal" width={780} height={1520} alt="Progreso del alumno en el celular: su cinturón y las clases que le faltan para el próximo grado" className="w-72 rounded-t-3xl shadow-float" sizes="288px" />
          </div>
        </section>

        <section id="pasos" className="scroll-mt-16 pt-20 md:pt-28">
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Cómo empezar</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map(({ title, text }, i) => (
              <li key={title} className="border-t pt-4">
                <p className="font-medium">{i + 1}. {title}</p>
                <p className="mt-1 text-pretty text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="precio" className="scroll-mt-16 py-20 md:py-28">
          <div className="sheet grid gap-8 p-6 md:grid-cols-2 md:gap-16 md:p-10">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Un solo plan</h2>
              <p className="mt-6"><span className="text-4xl font-semibold tracking-tight">US$29</span> <span className="text-muted-foreground">al mes por academia</span></p>
              <p className="mt-2 text-muted-foreground">Los primeros 14 días son gratis y no pedimos tarjeta.</p>
              <Button asChild size="lg" className="mt-6"><Link href={start.href}>{start.label}</Link></Button>
            </div>
            <ul className="space-y-3">{INCLUDED.map((text) => <CheckItem key={text}>{text}</CheckItem>)}</ul>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-8 text-sm text-muted-foreground md:px-6">
          <p>© {new Date().getFullYear()} ApexLeap. Hecho en Chile.</p>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            <Link href="/privacidad" className="hover:text-foreground">Política de privacidad</Link>
            <a href={`mailto:${LEGAL.email}`} className="hover:text-foreground">{LEGAL.email}</a>
          </div>
        </div>
      </footer>
    </div>
  )
}

function CheckItem({ children }: { children: React.ReactNode }) {
  return <li className="flex gap-3"><Check aria-hidden className="mt-1 size-4 shrink-0 text-primary" />{children}</li>
}

/** Una pantalla de la app, clara u oscura según el tema. Carga diferida: así el navegador baja solo la que se ve. */
function Screenshot({ name, alt, className, ...props }: { name: string; alt: string; className: string; width: number; height: number; sizes: string }) {
  return (
    <>
      <Image src={`/landing/${name}.webp`} alt={alt} className={`${className} dark:hidden`} {...props} />
      <Image src={`/landing/${name}-oscuro.webp`} alt={alt} className={`${className} hidden dark:block`} {...props} />
    </>
  )
}
