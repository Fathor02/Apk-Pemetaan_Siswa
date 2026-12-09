# DOKUMENTASI API — EduCluster AI

Dokumen teknis ringkas untuk keperluan laporan proyek. Berisi spesifikasi
lengkap tiga grup endpoint yang dipakai integrasi eksternal dan fitur AI.

| Keterangan | Nilai |
| :--- | :--- |
| Base URL lokal | `http://localhost:3000` |
| Base URL produksi | `https://pemetaansiswa-ten.vercel.app` |
| Format | JSON (`Content-Type: application/json`) |
| Runtime | Node.js (engine K-Means/Silhouette berjalan di server) |
| Versi | API v1 (`/api/v1/*`) dan AI (`/api/ai/*`) |

Dokumentasi pendukung: [`docs/api-v1.md`](docs/api-v1.md),
[`docs/ai-rekomendasi.md`](docs/ai-rekomendasi.md),
[`docs/tahap-3-testing-performa.md`](docs/tahap-3-testing-performa.md).

---

## 1. Ringkasan endpoint

| Method | URL | Fungsi | Header wajib | Sukses |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/siswa` | Daftar siswa + nilai + klaster (pagination) | `x-api-key` | `200` |
| `POST` | `/api/v1/siswa` | Tambah/perbarui siswa (upsert `nis`) + re-klasterisasi | `x-api-key` | `201` |
| `PUT` | `/api/v1/siswa/{id}` | Ubah identitas dan/atau nilai siswa | `x-api-key` | `200` |
| `DELETE` | `/api/v1/siswa/{id}` | Hapus siswa beserta nilai & hasil klaster | `x-api-key` | `200` |
| `POST` | `/api/ai/rekomendasi` | Rekomendasi pembelajaran dari statistik agregat | tidak ada | `200` |

`{id}` adalah **UUID** dari tabel `siswa`, bukan NIS.

---

## 2. Format respons & error

Endpoint v1 memakai format:

```json
{ "status": "success", "...": "..." }
```

```json
{
  "status": "error",
  "message": "Validasi gagal. Periksa field yang ditandai.",
  "errors": [
    { "field": "nilai[0].nilai_sts", "message": "Harus berupa angka antara 0 sampai 100.", "received": 150 }
  ]
}
```

Semua respons menyertakan header `Cache-Control: no-store` dan
`X-Content-Type-Options: nosniff`. Error `500` tidak membocorkan stack trace.

> Endpoint AI memakai format `{ "status": "success", "source": ..., "data": ... }`.
> Keduanya sengaja berbeda dan tidak diseragamkan.

---

## 3. `GET /api/v1/siswa`

### Request

```http
GET /api/v1/siswa?page=1&limit=5 HTTP/1.1
Host: localhost:3000
x-api-key: <INTERNAL_API_KEY>
```

| Header | Wajib | Keterangan |
| :--- | :--- | :--- |
| `x-api-key` | Ya | Harus sama dengan `INTERNAL_API_KEY` di server. |

| Query | Default | Aturan |
| :--- | :--- | :--- |
| `page` | `1` | Bilangan bulat ≥ 1; selain itu `400`. |
| `limit` | `10` | Bilangan bulat ≥ 1; dibatasi maksimal `100`. |

### Respons `200`

```json
{
  "status": "success",
  "pagination": {
    "page": 1,
    "limit": 5,
    "total_data": 50,
    "total_pages": 10
  },
  "data": [
    {
      "id": "114bae4c-9f0f-4ef2-b496-89fa6729c040",
      "nis": "NIS-1001",
      "nama_lengkap": "Ahmad Fauzi Rahman",
      "kelas": "VII-A",
      "nilai": [
        {
          "kode_mapel": "IPS-01",
          "nama_mapel": "Ilmu Pengetahuan Sosial",
          "nilai_harian": 96,
          "nilai_sts": 91,
          "nilai_asas": 94,
          "nilai_akhir": 93.7,
          "semester": 1
        }
      ],
      "rata_rata": {
        "nilai_harian": 96,
        "nilai_sts": 91,
        "nilai_asas": 94,
        "nilai_akhir": 93.7
      },
      "klaster": "Tinggi",
      "silhouette": 0.512,
      "periode_analisis": "Semester 1 - 2026/2027"
    }
  ]
}
```

Catatan: `nilai_akhir` dihitung ulang di server dengan rumus
`0.3 × Harian + 0.3 × STS + 0.4 × ASAS`. `klaster`, `silhouette`, dan
`periode_analisis` bisa `null` bila siswa belum pernah dikelompokkan.

### Status code

| Status | Penyebab |
| :--- | :--- |
| `200` | Berhasil |
| `400` | `page`/`limit` bukan bilangan bulat positif |
| `401` | API key tidak ada / salah |
| `500` | Gangguan database |
| `503` | Supabase belum dikonfigurasi |

---

## 4. `POST /api/v1/siswa`

### Request

```http
POST /api/v1/siswa HTTP/1.1
x-api-key: <INTERNAL_API_KEY>
Content-Type: application/json
```

| Body | Tipe | Wajib | Aturan |
| :--- | :--- | :--- | :--- |
| `nis` | string | Ya | Unik; bila ada → upsert. |
| `nama_lengkap` | string | Ya | Tidak boleh kosong. |
| `kelas` | string | Ya | Tidak boleh kosong. |
| `nilai` | array | Ya | 1–50 item. |
| `nilai[].kode_mapel` | string | Ya | Unik dalam satu request. |
| `nilai[].nama_mapel` | string | Ya | Nama mata pelajaran. |
| `nilai[].nilai_harian` | number | Ya | `0`–`100` (string numerik diterima). |
| `nilai[].nilai_sts` | number | Ya | `0`–`100`. |
| `nilai[].nilai_asas` | number | Ya | `0`–`100`. |
| `nilai[].semester` | number | Tidak | Default `1`, bulat `1`–`14`. |

```bash
curl -X POST "http://localhost:3000/api/v1/siswa" \
  -H "x-api-key: <INTERNAL_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "nis": "NIS-9001",
    "nama_lengkap": "Siswa Contoh",
    "kelas": "IX-A",
    "nilai": [
      { "kode_mapel": "MTK-01", "nama_mapel": "Matematika",
        "nilai_harian": 88, "nilai_sts": 84, "nilai_asas": 90, "semester": 1 }
    ]
  }'
```

### Respons `201`

```json
{
  "status": "success",
  "message": "Data siswa berhasil disimpan.",
  "data": {
    "id": "8f1c27ab-9d10-4a11-bc3e-64a2b9e6f001",
    "nis": "NIS-9001",
    "nama_lengkap": "Siswa Contoh",
    "kelas": "IX-A",
    "nilai": [
      { "kode_mapel": "MTK-01", "nama_mapel": "Matematika",
        "nilai_harian": 88, "nilai_sts": 84, "nilai_asas": 90,
        "nilai_akhir": 87.6, "semester": 1 }
    ],
    "rata_rata": { "nilai_harian": 88, "nilai_sts": 84, "nilai_asas": 90, "nilai_akhir": 87.6 },
    "klaster": "Tinggi",
    "silhouette": 0.512,
    "periode_analisis": "Semester 1 - 2026/2027"
  },
  "clustering": {
    "executed": true,
    "total_students": 50,
    "k": 3,
    "silhouette_avg": 0.487,
    "periode_analisis": "Semester 1 - 2026/2027",
    "clusters": [
      { "label": "Tinggi", "count": 21, "percentage": 42 },
      { "label": "Sedang", "count": 14, "percentage": 28 },
      { "label": "Rendah", "count": 15, "percentage": 30 }
    ]
  }
}
```

Bila jumlah siswa unik < 3, `clustering.executed = false` dan cache hasil
dibersihkan (tidak melempar error).

### Status code

| Status | Penyebab |
| :--- | :--- |
| `201` | Berhasil disimpan |
| `401` | API key tidak ada / salah |
| `413` | Body > 1 MB |
| `415` | `Content-Type` bukan `application/json` |
| `422` | Field wajib kosong, nilai di luar `0`–`100`, `nilai` bukan array, atau `kode_mapel` duplikat |
| `500` | Gangguan database |
| `503` | Supabase belum dikonfigurasi |

---

## 5. `/api/v1/siswa/{id}`

### `PUT /api/v1/siswa/{id}`

Header: `x-api-key`, `Content-Type: application/json`.

| Body | Tipe | Keterangan |
| :--- | :--- | :--- |
| `nama_lengkap` | string | Opsional; tidak boleh kosong. |
| `kelas` | string | Opsional; tidak boleh kosong. |
| `nilai` | array | Opsional; **menggantikan seluruh** nilai lama. |

Minimal satu field harus dikirim. `nis` **tidak dapat diubah** lewat PUT
(mengirim `nis` → `422`).

```bash
curl -X PUT "http://localhost:3000/api/v1/siswa/8f1c27ab-9d10-4a11-bc3e-64a2b9e6f001" \
  -H "x-api-key: <INTERNAL_API_KEY>" \
  -H "Content-Type: application/json" \
  -d '{ "kelas": "IX-B", "nilai": [
        { "kode_mapel": "MTK-01", "nama_mapel": "Matematika",
          "nilai_harian": 70, "nilai_sts": 75, "nilai_asas": 80, "semester": 1 }
      ] }'
```

Respons `200`:

```json
{
  "status": "success",
  "message": "Data siswa berhasil diperbarui.",
  "data": {
    "id": "8f1c27ab-9d10-4a11-bc3e-64a2b9e6f001",
    "nis": "NIS-9001",
    "nama_lengkap": "Siswa Contoh",
    "kelas": "IX-B",
    "nilai": [
      { "kode_mapel": "MTK-01", "nama_mapel": "Matematika",
        "nilai_harian": 70, "nilai_sts": 75, "nilai_asas": 80,
        "nilai_akhir": 75.2, "semester": 1 }
    ],
    "rata_rata": { "nilai_harian": 70, "nilai_sts": 75, "nilai_asas": 80, "nilai_akhir": 75.2 },
    "klaster": "Sedang",
    "silhouette": 0.431,
    "periode_analisis": "Semester 1 - 2026/2027"
  },
  "clustering": { "executed": true, "total_students": 50, "k": 3, "silhouette_avg": 0.481 }
}
```

| Status | Penyebab |
| :--- | :--- |
| `200` | Berhasil diperbarui |
| `400` | `id` bukan UUID |
| `401` | API key tidak ada / salah |
| `404` | `id` tidak ditemukan |
| `413` | Body > 1 MB |
| `415` | `Content-Type` bukan `application/json` |
| `422` | Validasi gagal / tidak ada field yang dikirim / `nis` dikirim |
| `500` | Gangguan database |
| `503` | Supabase belum dikonfigurasi |

### `DELETE /api/v1/siswa/{id}`

Header: `x-api-key` (tanpa body).

```bash
curl -X DELETE "http://localhost:3000/api/v1/siswa/8f1c27ab-9d10-4a11-bc3e-64a2b9e6f001" \
  -H "x-api-key: <INTERNAL_API_KEY>"
```

Respons `200`:

```json
{
  "status": "success",
  "message": "Data siswa berhasil dihapus.",
  "data": { "id": "8f1c27ab-9d10-4a11-bc3e-64a2b9e6f001" },
  "clustering": {
    "executed": true,
    "total_students": 49,
    "k": 3,
    "silhouette_avg": 0.49,
    "periode_analisis": "Semester 1 - 2026/2027",
    "clusters": [
      { "label": "Tinggi", "count": 20, "percentage": 41 },
      { "label": "Sedang", "count": 14, "percentage": 29 },
      { "label": "Rendah", "count": 15, "percentage": 30 }
    ]
  }
}
```

Baris `nilai_akademik` dan `hasil_clustering` ikut terhapus (`ON DELETE CASCADE`).

| Status | Penyebab |
| :--- | :--- |
| `200` | Berhasil dihapus |
| `400` | `id` bukan UUID |
| `401` | API key tidak ada / salah |
| `404` | `id` tidak ditemukan |
| `500` | Gangguan database |
| `503` | Supabase belum dikonfigurasi |

---

## 6. `POST /api/ai/rekomendasi`

Endpoint publik (dipanggil browser Dashboard), **tanpa `x-api-key`**.
Hanya menerima enam angka agregat hasil klasterisasi.

### Request

```http
POST /api/ai/rekomendasi HTTP/1.1
Content-Type: application/json
```

| Body | Tipe | Aturan |
| :--- | :--- | :--- |
| `total_siswa` | number | Bulat, ≥ 3. |
| `jumlah_tinggi` | number | Bulat, ≥ 0. |
| `jumlah_sedang` | number | Bulat, ≥ 0. |
| `jumlah_rendah` | number | Bulat, ≥ 0. |
| `rata_rata_nilai` | number | `0`–`100`. |
| `skor_silhouette` | number | `-1`–`1`. |

Jumlah `tinggi + sedang + rendah` harus sama dengan `total_siswa`.

```bash
curl -X POST "http://localhost:3000/api/ai/rekomendasi" \
  -H "Content-Type: application/json" \
  -d '{
    "total_siswa": 50,
    "jumlah_tinggi": 21,
    "jumlah_sedang": 14,
    "jumlah_rendah": 15,
    "rata_rata_nilai": 82.35,
    "skor_silhouette": 0.487
  }'
```

### Respons `200` (mode Gemini)

```json
{
  "status": "success",
  "source": "gemini",
  "model": "gemini-3.5-flash-lite",
  "meta": { "attempts": 1, "latency_ms": 1420, "fallback_reason": null },
  "data": {
    "ringkasan_umum": "Dari 50 siswa ...",
    "rekomendasi_tinggi": "Klaster Tinggi ...",
    "rekomendasi_sedang": "Klaster Sedang ...",
    "rekomendasi_rendah": "Klaster Rendah ...",
    "catatan_validasi": "Analisis hanya memakai statistik agregat ..."
  }
}
```

### Respons `200` (mode fallback)

`source: "fallback"` dan `meta.fallback_reason` berisi salah satu:
`missing_api_key`, `timeout`, `http_error`, `invalid_json`, `empty_response`,
`network_error`, `retries_exhausted`. `model` boleh `null` bila kunci belum diatur.
Endpoint tetap `200` walau Gemini gagal.

### Status code

| Status | Penyebab |
| :--- | :--- |
| `200` | Berhasil (Gemini maupun fallback) |
| `400` | Statistik tidak lengkap/tidak valid, jumlah klaster tidak konsisten, atau payload memuat data pribadi |
| `413` | Body > 1 MB |
| `415` | `Content-Type` bukan `application/json` |
| `429` | Melebihi 10 permintaan valid/menit per IP (header `Retry-After` disertakan) |

Contoh `400` (guard privasi):

```json
{
  "status": "error",
  "message": "Statistik agregat tidak lengkap atau tidak valid.",
  "errors": [
    { "field": "nis", "message": "Hanya statistik agregat yang diizinkan...", "received": "nis" }
  ]
}
```

---

## 7. Mekanisme keamanan

### 7.1 API Key (endpoint v1)
- Setiap request `/api/v1/*` wajib memakai header `x-api-key: <INTERNAL_API_KEY>`.
- Perbandingan memakai `crypto.timingSafeEqual` (tahan timing attack).
- **Fail-closed**: bila `INTERNAL_API_KEY` belum diatur, server membalas `500`
  daripada membuka endpoint.
- Kunci hanya ada di `.env.local` (ter-ignore git) dan environment Vercel;
  `.env.example` hanya berisi placeholder.

### 7.2 Server-side proxy untuk Gemini
- Browser **tidak pernah** memanggil Google Gemini langsung.
- Kunci `GEMINI_API_KEY` bersifat server-only (tanpa prefix `NEXT_PUBLIC_`) dan
  dipakai di `src/lib/geminiClient.ts`.
- Alur: Dashboard → `/api/ai/rekomendasi` → Gemini → respons ke Dashboard.
- Klien hanya mengirim statistik agregat; kunci tidak bisa terbaca dari bundle
  JavaScript publik.
- Ketahanan: timeout 8 detik per percobaan, retry maksimal 2×, lalu fallback
  rule-based agar aplikasi tetap berfungsi.

### 7.3 Anonimisasi data siswa
- Payload AI hanya enam angka agregat; nama, NIS, dan daftar siswa tidak dikirim.
- Kunci seperti `nis`, `nama_lengkap`, `students`, `records` ditolak `400`.
- Struktur array/objek dalam payload juga ditolak (mencegah penyelundupan data).
- Prompt system secara eksplisit melarang penyebutan identitas siswa.
- **Human-in-the-loop**: tombol Salin/Cetak pada kartu rekomendasi hanya aktif
  setelah guru mencentang persetujuan; hasil baru mereset persetujuan.

### 7.4 Pengujian
- `npm test` — 36 unit test (nilai/validasi + K-Means/Silhouette edge-case).
- `npm run verify:api` — 39 pemeriksaan API v1 (butuh server aktif).
- `npm run verify:ai` — 19 pemeriksaan endpoint AI.
- `npm run verify:kmeans` — 24/24 kesesuaian dengan `ml-kmeans`.
- `npm run benchmark -- 30 10` — pengukuran waktu respons paralel.

---

## 8. Berkas terkait

| Berkas | Peran |
| :--- | :--- |
| `.github/workflows/ci.yml` | Otomatisasi build & test pada push/PR ke `main` |
| `src/app/api/v1/siswa/route.ts` | Handler `GET` + `POST` |
| `src/app/api/v1/siswa/[id]/route.ts` | Handler `PUT` + `DELETE` |
| `src/app/api/ai/rekomendasi/route.ts` | Handler rekomendasi AI + rate limit |
| `src/lib/apiAuth.ts` | Validasi `x-api-key` |
| `src/lib/apiValidation.ts` | Validasi body & pagination |
| `src/lib/aiRekomendasi.ts` | Validasi statistik, prompt, fallback |
| `src/lib/geminiClient.ts` | Proxy Gemini, timeout, retry |
| `src/lib/rateLimit.ts` | Pembatas laju 10 permintaan/menit |
