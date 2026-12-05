import type { Metadata } from 'next';
import './globals.css';
import { Navigation } from '@/components/Navigation';
import { ThemeProvider } from '@/components/ThemeToggle';
import { Toaster } from 'sonner';

export const metadata: Metadata = {
  title: 'EduCluster AI | Pemetaan Hasil Belajar Siswa (K-Means & Silhouette)',
  description:
    'Aplikasi Web Pemetaan Otomatis Hasil Belajar Siswa Menggunakan Algoritma K-Means Clustering & Pengujian Validitas Silhouette Coefficient',
};

const themeInitScript = `
(function() {
  try {
    var t = localStorage.getItem('educluster-theme');
    if (t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row relative selection:bg-indigo-500 selection:text-white">
        {/* Ambient Mesh Backdrop */}
        <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden no-print" aria-hidden="true">
          <div className="absolute -top-32 -left-24 w-96 h-96 rounded-full bg-indigo-200/45 dark:bg-indigo-900/25 blur-3xl" />
          <div className="absolute top-1/3 -right-24 w-[28rem] h-[28rem] rounded-full bg-violet-200/40 dark:bg-violet-900/20 blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 w-96 h-96 rounded-full bg-emerald-100/50 dark:bg-emerald-950/25 blur-3xl" />
        </div>

        {/* Theme Provider */}
        <ThemeProvider>
          {/* Navigation Sidebar / Header */}
          <Navigation />

          {/* Main Content Area */}
          <div className="flex-1 lg:pl-64 flex flex-col min-h-screen w-full">
            {children}
          </div>

          {/* Global Toast Notifications */}
          <Toaster richColors position="top-right" closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
