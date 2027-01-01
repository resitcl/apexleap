export const dynamic = "force-dynamic"

import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkLook, clerkTexts } from "@/lib/clerk-ui";
import { ThemeProvider } from "next-themes";
import { TapOrigin } from "@/components/motion/TapOrigin";
import { Toaster } from "@/components/ui/sonner";
import { RegisterServiceWorker } from "@/components/pwa/RegisterServiceWorker";
import { SplashRemover } from "@/components/pwa/SplashRemover";
import { ClientErrorReporter } from "@/components/pwa/ClientErrorReporter";
import "./globals.css";

/**
 * Instrument Sans servida desde el repo, no desde Google Fonts: con `next/font/google` el build de Vercel
 * descarga la fuente en cada deploy y, cuando Google responde con su formato `/l/font?kit=…`,
 * Turbopack no la resuelve y el deploy de producción falla (pasó el 2026-12-07).
 *
 * Es el archivo variable original (licencia OFL en `./fonts/OFL.txt`): pesos 400 a 700 y ancho 75 a 100 %,
 * que es lo que usan las cifras grandes para entrar sin achicarse.
 */
const instrument = localFont({
  src: "./fonts/instrument-sans-var.woff2",
  variable: "--font-instrument",
  weight: "400 700",
  style: "normal",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
});

export const metadata: Metadata = {
  title: { default: "ApexLeap", template: "%s | ApexLeap" },
  description: "Alumnos, graduaciones, clases, asistencia y cobros de tu academia de jiu-jitsu, en un solo lugar.",
  applicationName: "ApexLeap",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ApexLeap",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9eef1" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1317" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Las dos direcciones van aquí y no solo en las variables de entorno: si falta la de crear cuenta, Clerk
    // junta ambos formularios en uno, con otros textos.
    <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" afterSignOutUrl="/" localization={clerkTexts} appearance={clerkLook}>
      {/* La fuente va en <html>: Tailwind define `--font-sans: var(--font-instrument), …` en :root, y
          si la variable vive más abajo (en <body>) llega vacía a :root y toda la app cae en la
          fuente del sistema. Así estuvo hasta 2026-12: se descargaba pero nunca se veía. */}
      <html lang="es" className={instrument.variable} suppressHydrationWarning>
        <body className="font-sans antialiased">

          {/* Pantalla de arranque de la app instalada, en línea para que salga antes que cualquier JS o CSS.
              En el navegador no va: la página ya llega dibujada y solo la taparía un instante. */}
          <div
            id="__splash"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#e9eef1',
              transition: 'opacity .3s ease',
            }}
          >
            <style dangerouslySetInnerHTML={{ __html: `
              @media(display-mode:browser){#__splash{display:none!important}}
              @media(prefers-color-scheme:dark){#__splash{background:#0a1317!important}}
              @keyframes __sp{0%,100%{opacity:.6;transform:scale(1)}50%{opacity:1;transform:scale(1.05)}}
              #__splash svg{animation:__sp 1.8s ease-in-out infinite}
            `}} />
            {/* La misma imagen de `public/icons/pwa-icon.svg`. */}
            <svg width="64" height="64" viewBox="0 0 512 512" aria-hidden="true">
              <rect width="512" height="512" rx="112" fill="#08724f"/>
              <path fill="#fff" d="M120 398 217 114H293L392 398H328L282 261Q274 234 266 203Q257 171 248 134H260Q251 171 243 203Q236 235 228 261L184 398ZM180 332V286H332V332Z"/>
            </svg>
          </div>

          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            {children}
            <TapOrigin />
            <Toaster />
            <RegisterServiceWorker />
            <SplashRemover />
            <ClientErrorReporter />
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
