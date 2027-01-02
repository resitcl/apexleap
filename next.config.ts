import type { NextConfig } from "next";
import path from "path";

/**
 * Secciones del panel que antes existían duplicadas en la raíz (`/payments`, `/plans/new`, …) y sin
 * control de rol. Esas páginas se eliminaron; estos redirects mantienen vivos los marcadores viejos
 * mandándolos a su equivalente bajo `/dashboard`, que sí tiene guard.
 */
const LEGACY_ROOT_SECTIONS = [
  "calendar",
  "documents",
  "finances",
  "inventory",
  "payments",
  "plans",
  "rules",
  "settings",
  "subscriptions",
  "venues",
];

/**
 * Sub-rutas públicas de tenant (`/[slug]/signin`, `/[slug]/signup`, `/[slug]/manifest`). Se excluyen
 * del redirect para que un club cuyo slug coincida con una sección siga pudiendo iniciar sesión.
 */
const TENANT_SUBPATHS = "(?!(?:signin|signup|manifest)(?:/|$))";

/**
 * Rutas propias de la app que no son slugs de club. Sin esta exclusión, el redirect de
 * `/:slug/athlete` capturaría `/dashboard/athlete`, el portal del alumno.
 */
const NON_TENANT_ROOTS =
  "(?!(?:dashboard|api|club|super-admin|check-in|sign-in|sign-up|onboarding|post-auth|oauth|_next)/)";

const nextConfig: NextConfig = {
  // Los `source` van anclados al inicio y al final del path: `/payments` no captura
  // `/dashboard/payments`, `/api/payments/...` ni slugs como `/payments-club`.
  async redirects() {
    return [
      // Los correos de pagos y membresía enlazaban a `/[slug]/athlete`, que nunca existió. Va primero
      // para que un club cuyo slug coincida con una sección (`/payments/athlete`) también funcione.
      // El destino es el mismo que arma `athletePaymentsEntryPath` en `src/lib/tenant-entry.ts`.
      {
        source: `/:slug(${NON_TENANT_ROOTS}[^/]+)/athlete`,
        destination: "/:slug/signin?next=payments",
        permanent: false,
      },
      ...LEGACY_ROOT_SECTIONS.flatMap((section) => [
        {
          source: `/${section}`,
          destination: `/dashboard/${section}`,
          permanent: false,
        },
        {
          source: `/${section}/:path(${TENANT_SUBPATHS}.+)`,
          destination: `/dashboard/${section}/:path`,
          permanent: false,
        },
      ]),
    ];
  },
  // Comprobantes por Server Action (multipart): el default de Next es 1 MB y devuelve error no-RSC → toast genérico en el cliente.
  // 4 MB encaja con el tope ~4.5 MB de Vercel para el body de la función.
  experimental: {
    // Volver a una pantalla vista hace menos de 30 segundos no la pide de nuevo. Guardar algo borra lo recordado, así que
    // lo propio se ve al tiro; lo que hizo otra persona puede tardar eso en aparecer.
    staleTimes: { dynamic: 30 },
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
  reactCompiler: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: '**.supabase.in' },
      { protocol: 'https', hostname: '**.amazonaws.com' },
    ],
  },
};

export default nextConfig;
