import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Modul engine diawali `import 'server-only'`. Kondisi `react-server`
  // membuat paket tersebut menjadi no-op, sama seperti flag
  // `--conditions=react-server` yang dipakai script verify:kmeans.
  resolve: {
    conditions: ['react-server'],
  },
  // Vitest menjalankan modul sebagai SSR (Node), sehingga kondisi pada
  // resolver SSR-lah yang dipakai saat `server-only` dieksternalisasi.
  ssr: {
    resolve: {
      conditions: ['react-server'],
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
