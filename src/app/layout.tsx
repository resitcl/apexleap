export const dynamic = "force-dynamic"

import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkLook, clerkTexts } from "@/lib/clerk-ui";
import { ThemeProvider } from "next-themes";
import { LateData } from "@/components/motion/LateData";
import { TapOrigin } from "@/components/motion/TapOrigin";
import { Toaster } from "@/components/ui/sonner";
import { RegisterServiceWorker } from "@/components/pwa/RegisterServiceWorker";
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
    { media: "(prefers-color-scheme: light)", color: "#f1f4f3" },
    { media: "(prefers-color-scheme: dark)", color: "#070c0b" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // La fuente va en <html>: Tailwind define `--font-sans: var(--font-instrument), …` en :root, y
    // si la variable vive más abajo (en <body>) llega vacía a :root y toda la app cae en la
    // fuente del sistema. Así estuvo hasta 2026-12: se descargaba pero nunca se veía.
    <html lang="es" className={instrument.variable} suppressHydrationWarning>
      <body className="font-sans antialiased">
        {/* Las dos direcciones van aquí y no solo en las variables de entorno: si falta la de crear cuenta, Clerk
            junta ambos formularios en uno, con otros textos. */}
        <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" afterSignOutUrl="/" localization={clerkTexts} appearance={clerkLook}>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            {children}
            <TapOrigin />
            <LateData />
            <Toaster />
            <RegisterServiceWorker />
            <ClientErrorReporter />
          </ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
