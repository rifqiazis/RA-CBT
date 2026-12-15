import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'RA-CBT School — School Assessment & Evaluation Platform',
    short_name: 'RA-CBT School',
    description:
      'Platform asesmen dan evaluasi sekolah multi-tenant SMP, SMA, dan SMK dengan dukungan ujian offline PWA.',
    start_url: '/student',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f8fafc',
    theme_color: '#020617',
    icons: [
      {
        src: '/icons/icon-192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
