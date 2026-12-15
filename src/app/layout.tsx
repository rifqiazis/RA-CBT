import type { Metadata, Viewport } from 'next';
import '../styles/globals.css';
import { PwaRegistrar } from '@/components/PwaRegistrar';

export const metadata: Metadata = {
  title: 'RA-CBT School — School Assessment & Evaluation Platform',
  description:
    'Platform asesmen dan evaluasi sekolah multi-tenant SMP, SMA, dan SMK dengan mode ujian offline PWA, konsol proktor, evaluasi psikometrik butir soal, dan Rapor Pintar.',
  applicationName: 'RA-CBT School',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'RA-CBT School',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#020617',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased selection:bg-sky-100 selection:text-sky-950">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
