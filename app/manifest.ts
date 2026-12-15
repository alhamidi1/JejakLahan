import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'JejakLahan — Smallholder EUDR Traceability',
    short_name: 'JejakLahan',
    description:
      'Satellite EUDR plot screening, collection-point yield verification, and QR lot passports for smallholder coffee and cocoa.',
    start_url: '/login',
    display: 'standalone',
    background_color: '#160D09',
    theme_color: '#160D09',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/images/hero-coffee-cocoa.jpg',
        sizes: '512x512',
        type: 'image/jpeg',
        purpose: 'any',
      },
    ],
  };
}
