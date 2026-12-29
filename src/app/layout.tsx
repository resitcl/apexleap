export const dynamic = "force-dynamic"

import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkLook, clerkTexts } from "@/lib/clerk-ui";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { RegisterServiceWorker } from "@/components/pwa/RegisterServiceWorker";
import { SplashRemover } from "@/components/pwa/SplashRemover";
import { ClientErrorReporter } from "@/components/pwa/ClientErrorReporter";
import "./globals.css";

/**
 * Inter servida desde el repo, no desde Google Fonts: con `next/font/google` el build de Vercel
 * descarga la fuente en cada deploy y, cuando Google responde con su formato `/l/font?kit=…`,
 * Turbopack no la resuelve y el deploy de producción falla (pasó el 2026-12-07).
 *
 * Es el mismo archivo que entregaba Google: Inter v21 variable, subset latin, pesos 400–900
 * (licencia OFL en `./fonts/OFL.txt`). Los pesos bajo 400 siguen cayendo en 400, como antes.
 */
const inter = localFont({
  src: "./fonts/inter-latin-var.woff2",
  variable: "--font-inter",
  weight: "400 900",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "ApexLeap", template: "%s | ApexLeap" },
  description: "Alumnos, clases, cobros y asistencia de tu club deportivo en un solo lugar.",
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
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111113" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider afterSignOutUrl="/" localization={clerkTexts} appearance={clerkLook}>
      {/* `--font-inter` va en <html>: Tailwind define `--font-sans: var(--font-inter), …` en :root, y
          si la variable vive más abajo (en <body>) llega vacía a :root y toda la app cae en la
          fuente del sistema. Así estuvo hasta 2026-12: Inter se descargaba pero nunca se veía. */}
      <html lang="es" className={inter.variable} suppressHydrationWarning>
        <body className="font-sans antialiased">

          {/* PWA splash loader — inline so it renders before any JS/CSS bundle */}
          <div
            id="__splash"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#ffffff',
              transition: 'opacity .3s ease',
            }}
          >
            <style dangerouslySetInnerHTML={{ __html: `
              @media(prefers-color-scheme:dark){#__splash{background:#111113!important}}
              @keyframes __sp{0%,100%{opacity:.6;transform:scale(1)}50%{opacity:1;transform:scale(1.05)}}
              #__splash svg{animation:__sp 1.8s ease-in-out infinite}
            `}} />
            <svg width="64" height="64" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="512" height="512" rx="96" fill="#34d399"/>
              <path fill="white" d="M156 352V160h56l80 120V160h64v192h-56l-80-120v120H156z"/>
            </svg>
          </div>

          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            {children}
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
