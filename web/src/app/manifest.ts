import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Rail Seat Helper', short_name: 'Rail Seat', start_url: '/app', display: 'standalone', background_color: '#f2f4ec', theme_color: '#0b4a37',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  };
}
