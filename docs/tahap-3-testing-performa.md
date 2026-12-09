# TAHAP 3 — Unit Testing, Defensive Guard & Optimasi Performa

Dokumen ini merangkum tiga pekerjaan: perbaikan edge-case algoritma (SOAL 1c),
unit test otomatis dengan Vitest (SOAL 1d), dan optimasi database +
pengukuran performa (SOAL 2).

---

## 1. Defensive guard algoritma (SOAL 1c)

| Berkas | Perbaikan |
| :--- | :--- |
| `src/lib/silhouette.ts` | Guard `n < 3` mengembalikan `samples` nol, `average = 0`, interpretasi `"Buruk"` (pesan: minimal k=3). Tidak ada lagi pembagian dengan nol saat jumlah siswa kurang. |
| `src/lib/silhouette.ts` | `max(a(i), b(i)) === 0` (semua nilai identik) → `s(i) = 0` **secara eksplisit**. Ditambah `Number.isFinite` dan clamp `[-1, 1]` pada `s(i)` maupun `average`, sehingga `NaN` tidak mungkin masuk ke hasil. |
| `src/lib/silhouette.ts` | Pengecekan jumlah label vs jumlah titik: error deskriptif bila tidak sama. |
| `src/lib/kmeans.ts` | `validateInput()` di awal `runKMeans`/`runKMeansStable`: data kosong, `k < 1`, `k > jumlah titik`, dimensi tidak konsisten, atau nilai bukan angka finite → error jelas, bukan error `out-of-bounds`. |
| `src/lib/kmeans.ts` | `pickDistinctCentroids` dan `updateCentroids` aman untuk data kosong; `computeWCSS` mengabaikan centroid tidak valid/`NaN` dan selalu mengembalikan angka finite. |
| `src/lib/clusterEngine.ts` | `processClusteringSafe(records, options)` → `ClusteringResult \| null`. Mengembalikan `null` bila siswa unik < 3. `processClustering` tetap melempar error deskriptif agar pipeline utama tidak diam-diam menyimpan hasil kosong. |

Perilaku produksi tidak berubah untuk data normal (≥ 3 siswa): verifikasi silang
dengan `ml-kmeans` tetap **24/24 identik**.

---

## 2. Unit test dengan Vitest (SOAL 1d)

### Instalasi & konfigurasi

```bash
npm install -D vitest@^3.2.7   # kompatibel dengan @types/node ^20 yang sudah ada
```

Script: `"test": "vitest run"` di `package.json`.

`vitest.config.ts` penting karena modul engine memakai `import 'server-only'`:

```ts
resolve: { conditions: ['react-server'] },
ssr: { resolve: { conditions: ['react-server'] } },
```

Kondisi pada **resolver SSR** wajib ditambahkan — Vitest menjalankan modul
sebagai SSR/Node, sehingga hanya `resolve.conditions` yang tidak cukup
(paket `server-only` tetap melempar error "Client Component module").

### File uji

| File | Cakupan |
| :--- | :--- |
| `tests/nilai-dan-validasi.test.ts` | Bobot Nilai Akhir 30% Harian + 30% STS + 40% ASAS; pembulatan 2 desimal; `85`, `0`, `100` diterima; `-10`, `105` ditolak per field (Harian/STS/ASAS) lewat `validateAndMapRow`; validasi API v1 `validateNilaiList`; regresi alias `uts`/`uas`. |
| `tests/kmeans-silhouette.test.ts` | Urutan label `Tinggi → Sedang → Rendah` konsisten dua kali proses; centroid & siswa terurut; `silhouetteAvg` dan setiap `s` finite dalam `[-1, 1]`; `rankClustersByNilaiAkhir` deterministik; semua nilai identik → `0` bukan `NaN`; `< 3` siswa → `processClusteringSafe()` nol dan `processClustering` error jelas; input kosong/kurang dari k/`NaN` ditolak. |

`Math.random` di-mock dengan nilai tetap di `beforeEach` agar K-Means++
deterministik (tidak ada test flaky).

### Cara jalankan

```bash
npm test
```

Hasil (9 Desember 2026):

```
✓ tests/nilai-dan-validasi.test.ts  (23 tests) 15 ms
✓ tests/kmeans-silhouette.test.ts   (13 tests) 18 ms

Test Files  2 passed (2)
Tests       36 passed (36)
```

---

## 3. Optimasi database (SOAL 2)

File: `supabase/optimization_indexes.sql`

Cara terapkan: **Supabase Dashboard → SQL Editor → New query → tempel → Run**.
Seluruh perintah memakai `CREATE INDEX IF NOT EXISTS`, aman diulang.

Nama tabel di file ini menggunakan prefix `public.` sehingga tidak bergantung
pada `search_path` sesi. File juga diawali query pra-cek:

```sql
SELECT to_regclass('public.siswa'), to_regclass('public.nilai_akademik'),
       to_regclass('public.hasil_clustering');
```

Ketiga hasil harus berisi nama tabel, bukan `NULL`.

| Index | Kolom | Tujuan |
| :--- | :--- | :--- |
| `idx_siswa_nis` | `siswa(nis)` | Pencarian siswa berdasarkan NIS. Kolom sudah UNIQUE, jadi index ini redundan namun tetap dibuat sesuai instruksi. |
| `idx_nilai_siswa_id` | `nilai_akademik(siswa_id)` | Agregasi nilai per siswa untuk K-Means. |
| `idx_hasil_siswa_id` | `hasil_clustering(siswa_id)` | Lookup hasil klaster per siswa. |
| `idx_hasil_klaster` | `hasil_clustering(klaster)` | **Baru** — filter/`GROUP BY` kategori Tinggi/Sedang/Rendah. |

Dua index `siswa_id` memakai **nama yang sudah ada** di `supabase_schema.sql`,
sehingga `IF NOT EXISTS` benar-benar idempoten (tidak membuat index ganda).
Di akhir skrip ada `ANALYZE` agar planner segera memakai index baru, lalu query
`pg_indexes` untuk memverifikasi keempat index terdaftar.

### Troubleshooting `42P01: relation "siswa" does not exist`

Error ini berarti tabel tidak terlihat di database yang sedang dipakai SQL
Editor — bukan kesalahan sintaks `CREATE INDEX`. Periksa berurutan:

```sql
-- 1. Database & schema aktif
SELECT current_database(), current_schema();

-- 2. Apakah tabel ada, dan di schema apa?
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_name IN ('siswa','mata_pelajaran','nilai_akademik','hasil_clustering')
ORDER BY 1, 2;
```

| Hasil | Penyebab | Solusi |
| :--- | :--- | :--- |
| Kosong | Project/branch Supabase salah, atau database pernah di-reset | Pindah ke project dengan URL yang ada di `.env.local` (`...supabase.co`), atau jalankan ulang `supabase_schema.sql` lalu `docs/migrasi-rename-sts-asas.sql`. |
| Ada, schema `public` | `search_path` sesi berubah, atau SQL Editor tersambung ke database lain dalam project yang sama | File index sudah memakai `public.`, jalankan ulang. Bandingkan `current_database()` dengan project yang dipakai aplikasi. |
| REST API (`/rest/v1/siswa`) sukses tetapi SQL Editor `42P01` | SQL Editor tidak memakai database/schema yang sama dengan PostgREST | Periksa pemilihan database/connection di Supabase, lalu jalankan ulang file ini. |
| Ada, schema lain | Tabel dibuat di schema kustom | Sesuaikan prefix `public.` di file SQL dengan schema tersebut. |

Setelah tabel tersedia, jalankan ulang `optimization_indexes.sql`; hasil
yang diharapkan adalah "Success. No rows returned" pada perintah index.

---

## 4. Skrip pengukuran performa

File: `scripts/benchmark.mjs`, script: `npm run benchmark`.

```bash
# Pastikan server aktif: npm run dev  (atau npm start)
npm run benchmark                              #default: 30 request, 10 paralel
npm run benchmark -- 100 20                    #100 request, 20 paralel
npm run benchmark -- 100 20 https://nama.vercel.app
```

Keterangan:

- Target: `GET /api/v1/siswa?page=1&limit=10`.
- `INTERNAL_API_KEY` dibaca otomatis dari `.env.local` / environment.
- Request dikirim dalam batch paralel; body tetap dikonsumsi agar timing
  mencakup pengiriman data.
- Metrik: rata-rata, minimum, maksimum, p50, p95, jumlah/persentase sukses,
  throughput, dan contoh error bila ada. Timeout 15 detik per permintaan.
- Exit code `1` bila tidak ada satu pun permintaan berhasil.
- Endpoint v1 tidak memiliki rate limit, sehingga parallel aman untuk uji beban.

Contoh hasil lokal (Next dev + Supabase, 30 request / 10 paralel):

```
Status respons:
  200            : 30

Waktu respons:
  Rata-rata     : 468.86 ms
  Minimum       : 256.78 ms
  Maksimum      : 750.55 ms
  p50 (median)  : 441.7 ms
  p95           : 657.04 ms

Hasil:
  Berhasil      : 30/30 (100%)
  Throughput    : 17.36 req/s
```

Untuk mengukur efek index, jalankan benchmark **sebelum** dan **sesudah**
`optimization_indexes.sql` diterapkan, pada kondisi server dan data yang sama.
Angka di atas berasal dari server development lokal — bukan patokan produksi.

---

## 5. Ringkasan verifikasi TAHAP 3

| Pemeriksaan | Hasil |
| :--- | :--- |
| `npm test` | ✅ 36/36 lulus |
| `npx tsc --noEmit` | ✅ exit 0 |
| `npm run build` | ✅ exit 0 |
| `npm run verify:kmeans` | ✅ 24/24 identik dengan `ml-kmeans` |
| `npm run verify:api` | ✅ 39/39 lulus |
| `npm run verify:ai` | ✅ 19/19 lulus |
| `npm run benchmark -- 30 10` | ✅ 30/30 sukses, rata-rata 468,86 ms |
