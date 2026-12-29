import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'RailPilot', short_name: 'RailPilot', description: 'Railway journey and booking assistant. Your Journey. Your Control.', start_url: '/app', display: 'standalone', background_color: '#f5f6f9', theme_color: '#0f1531',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  };
}
