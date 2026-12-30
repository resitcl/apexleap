import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    // Identidad de la app instalada: es la que ya tenían quienes la instalaron antes de cambiar `start_url`.
    id: '/',
    name: 'ApexLeap',
    short_name: 'ApexLeap',
    description: 'Alumnos, graduaciones, clases, asistencia y cobros de tu academia de jiu-jitsu, en un solo lugar.',
    // Instalada se abre en el panel (o en el ingreso), no en la portada pública.
    start_url: '/post-auth',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#ffffff',
    theme_color: '#08724f',
    lang: 'es',
    dir: 'ltr',
    categories: ['sports', 'business', 'productivity'],
    icons: [
      { src: '/icons/pwa-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icons/pwa-icon-maskable.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  }
}
