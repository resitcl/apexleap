import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ClubMark } from '@/components/shell/ClubMark'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Política de privacidad',
  description: 'Qué datos guarda ApexLeap, para qué los usa, con quién los comparte y cómo pedir que se corrijan o se borren.',
}

/** Al cambiar el texto, cambian las dos: la ley pide mostrar la fecha y la versión. */
const VERSION = { number: '1', date: '2 de enero de 2027' }

const DATA: [string, string][] = [
  ['Tu cuenta', 'Nombre, correo y contraseña (cifrada: nadie la puede leer). Si entras con Google, recibimos tu nombre, tu correo y tu foto de perfil.'],
  ['Tu ficha de alumno', 'RUT o documento, teléfono, fecha de nacimiento, foto si la hay, contacto de emergencia y las notas de tu academia.'],
  ['Tu deporte', 'Cinturón y grados, peso, categoría, campeonatos y resultados.'],
  ['Tu salud', 'Si estás apto para entrenar y las lesiones que tu academia registre. También los certificados médicos o autorizaciones que se agreguen a tu ficha.'],
  ['Tu asistencia', 'El día, la hora y la clase. Al escanear el código QR, también la ubicación de tu celular en ese momento, para comprobar que estás en la sede. No seguimos tu ubicación en ningún otro momento.'],
  ['Tus pagos', 'Plan, montos, fechas, medio de pago y la imagen del comprobante si pagas por transferencia. No vemos ni guardamos los números de tu tarjeta.'],
  ['Lo que aceptas', 'Los reglamentos o acuerdos de tu academia que aceptes, con la fecha y la dirección de internet (IP) desde donde lo hiciste.'],
  ['Si trabajas en una academia', 'Nombre, correo, teléfono, especialidad y el sueldo que la academia registre.'],
  ['Si pides una clase de prueba', 'Nombre, correo y el mensaje que escribas.'],
  ['Datos técnicos', 'Cuando algo falla: la página, el mensaje de error y el tipo de celular o navegador.'],
]

const PROVIDERS: [string, string][] = [
  ['Vercel y Supabase', 'Donde funciona la app y se guardan los datos.'],
  ['Clerk', 'Las cuentas para entrar.'],
  ['Google', 'Solo si eliges entrar con Google.'],
  ['Resend', 'El envío de correos.'],
  ['Flow y Mercado Pago', 'El pago en línea. Reciben tu correo y el monto; los datos de tu tarjeta se los entregas directo a ellos.'],
  ['OpenAI', 'El asistente que usa el equipo de la academia. Para responder puede recibir nombres, estado de salud (apto o no), asistencia, avance y pagos.'],
  ['Anthropic (Claude)', 'Solo si quien administra tu academia conecta su cuenta de Claude para trabajar con los datos de la academia.'],
]

const RIGHTS: [string, string][] = [
  ['Ver', 'qué datos tuyos tenemos.'],
  ['Corregir', 'lo que esté mal o incompleto.'],
  ['Borrar', 'tus datos cuando ya no haya razón para guardarlos.'],
  ['Oponerte', 'a un uso determinado.'],
  ['Llevarte', 'una copia en un archivo.'],
  ['Retirar tu permiso', 'cuando un uso dependa de él. Lo hecho antes sigue siendo válido.'],
]

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-background text-base">
      <header className="mx-auto flex h-16 max-w-2xl items-center px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2.5 rounded-md font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <ClubMark name="ApexLeap" logoUrl={null} />
          ApexLeap
        </Link>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-8 pb-20 md:px-6 md:pt-12">
        <h1 className="text-4xl font-semibold tracking-[-0.035em] text-balance">Política de privacidad</h1>
        <p className="mt-3 text-muted-foreground">Versión {VERSION.number}, {VERSION.date}</p>
        <p className="mt-6 text-lg text-pretty">
          ApexLeap es la app con que las academias llevan sus alumnos, clases, asistencia y pagos. Aquí te contamos qué datos tuyos
          guarda, para qué y qué puedes pedir. No los vendemos ni los usamos para publicidad.
        </p>

        <Section title="Quién responde por tus datos">
          <p>
            <b>Tu academia</b> decide qué datos de sus alumnos registra y para qué. Ella es la responsable de tu ficha, tu asistencia y
            tus pagos, y ApexLeap los guarda por encargo suyo.
          </p>
          <p>
            <b>ApexLeap</b> es responsable de tu cuenta para entrar y de que la app funcione. Detrás de ApexLeap
            está {LEGAL.owner}, RUT {LEGAL.taxId}, con domicilio en {LEGAL.address}.
          </p>
        </Section>

        <Section title="Qué datos guardamos">
          <Rows items={DATA} />
          <p>Los entregas tú al inscribirte y usar la app, o los registra tu academia. No los sacamos de otras fuentes.</p>
        </Section>

        <Section title="Para qué los usamos">
          <List>
            <li>Dejarte entrar y mostrarte tu academia.</li>
            <li>Llevar tu inscripción, tus clases, tu asistencia y tu avance de cinturón.</li>
            <li>Cobrar tus cuotas, recibir tus pagos y enviarte avisos.</li>
            <li>Cuidarte al entrenar: saber si tienes una lesión y a quién llamar en una emergencia.</li>
            <li>Encontrar y arreglar fallas.</li>
          </List>
          <p>
            Lo hacemos porque hace falta para cumplir tu inscripción, porque diste tu permiso (por ejemplo, para tus datos de salud y tu
            ubicación) o porque la ley lo pide. Las fallas las revisamos por nuestro interés legítimo en que la app funcione y sea segura.
          </p>
        </Section>

        <Section title="Si entras con Google">
          <p>
            Google nos entrega tu nombre, tu correo y tu foto de perfil. Los usamos solo para crear tu cuenta, reconocerte al entrar y
            mostrar tu nombre y tu foto en la app. No podemos ver tu correo, tus contactos ni tus archivos.
          </p>
          <p>
            No vendemos esos datos, no los usamos para publicidad ni para entrenar inteligencia artificial, y solo los ven tu academia y
            los proveedores que hacen funcionar la app. Puedes quitarle el acceso a ApexLeap desde tu cuenta de Google, o pedirnos que los
            borremos.
          </p>
        </Section>

        <Section title="Quién puede verlos">
          <p>
            Dentro de tu academia, los ve quien la administra. Los profesores ven tu ficha, tu salud y tu asistencia; tus pagos, solo si la
            academia los autoriza. Otros alumnos no ven tu ficha ni tus pagos. Quien opera ApexLeap puede verlos para dar soporte.
          </p>
          <p>
            Tu academia puede tener una página pública y elegir mostrar ahí a sus alumnos, con nombre, foto y cinturón. Si no quieres
            aparecer, pídeselo a tu academia o a nosotros.
          </p>
          <p>También usamos empresas que nos prestan un servicio y reciben solo lo que necesitan:</p>
          <Rows items={PROVIDERS} />
          <p>
            Varias guardan la información en Estados Unidos, incluida la base de datos de la app. Ese país no tiene una ley general de
            protección de datos como la chilena, así que nos apoyamos en las condiciones de privacidad que cada empresa se obliga a cumplir.
          </p>
          <p>Fuera de eso, solo entregamos datos si una autoridad lo exige conforme a la ley.</p>
        </Section>

        <Section title="Menores de edad">
          <p>
            Si tienes menos de 14 años, tu inscripción y tus datos los tiene que autorizar tu madre, tu padre o quien te cuida. Entre los 14
            y los 15, esa autorización hace falta para tus datos de salud. Si eres su madre, padre o cuidador, puedes pedir por ellos todo lo
            que aparece más abajo.
          </p>
        </Section>

        <Section title="Cuánto tiempo los guardamos">
          <p>
            Mientras estés en tu academia. Si te dan de baja, se borra tu cuenta para entrar, salvo que la uses para algo más, como otra
            academia o la ficha de un hijo. Tu ficha y tu historial quedan archivados por si vuelves, hasta que tú o tu academia pidan borrarlos. Los registros de pagos se
            conservan el tiempo que exijan las leyes tributarias.
          </p>
        </Section>

        <Section title="Qué puedes pedir">
          <List>
            {RIGHTS.map(([what, rest]) => <li key={what}><b>{what}</b> {rest}</li>)}
          </List>
          <p>
            Escríbenos a <Email /> desde el correo de tu cuenta, o habla con tu academia. Es gratis. Te confirmamos que lo recibimos y te
            respondemos en un máximo de 30 días corridos; si el caso es difícil, podemos tomarnos hasta 30 más y te avisamos.
          </p>
          <p>
            Mientras revisamos una corrección, un borrado o una oposición, también puedes pedir que dejemos de usar esos datos. Eso lo
            respondemos en 2 días hábiles.
          </p>
          <p>
            Si no te respondemos o no quedas conforme, desde el 15 de octubre de 2027 podrás reclamar ante la Agencia de Protección de Datos
            Personales.
          </p>
        </Section>

        <Section title="Lo que la app decide sola">
          <p>
            Si una cuota sigue sin pagarse después de los días de gracia de tu plan (normalmente tres), tu portal muestra solo la opción de
            pagar hasta que te pongas al día. Si crees que es un error, habla con tu academia para que una persona lo revise. Los cinturones
            no los decide la app: cuenta tus clases y tu profesor resuelve.
          </p>
        </Section>

        <Section title="Cómo los cuidamos">
          <p>
            La información viaja cifrada, cada academia ve solo a su gente y cada persona ve solo lo que le corresponde según su rol. Ningún
            sistema es infalible: si ocurre algo que ponga en riesgo tus datos, avisaremos a tu academia y a las personas afectadas.
          </p>
        </Section>

        <Section title="Lo que queda guardado en tu celular">
          <p>
            Usamos cookies solo para que la app funcione: mantener tu sesión, recordar tu academia y cómo dejaste el menú, y reconocerte al
            escanear el código QR sin volver a escribir tu RUT (esa dura un año). No usamos cookies de publicidad. La página pública de una
            academia puede usar Google Analytics para contar sus visitas, si la academia lo activa.
          </p>
        </Section>

        <Section title="Si esto cambia">
          <p>
            Publicaremos aquí la nueva versión con su fecha. Si el cambio es importante, te avisaremos por correo o en la app antes de que
            empiece a regir.
          </p>
          <p>¿Dudas? Escríbenos a <Email />.</p>
        </Section>
      </main>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12 space-y-4 text-pretty">
      <h2 className="text-2xl font-semibold tracking-tight text-balance">{title}</h2>
      {children}
    </section>
  )
}

function Rows({ items }: { items: [string, string][] }) {
  return (
    <dl className="divide-y border-y">
      {items.map(([name, text]) => (
        <div key={name} className="gap-6 py-3 sm:grid sm:grid-cols-[11rem_1fr]">
          <dt className="font-medium">{name}</dt>
          <dd className="text-muted-foreground max-sm:mt-0.5">{text}</dd>
        </div>
      ))}
    </dl>
  )
}

function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">{children}</ul>
}

function Email() {
  return <a href={`mailto:${LEGAL.email}`} className="font-medium text-primary-text underline underline-offset-4">{LEGAL.email}</a>
}
