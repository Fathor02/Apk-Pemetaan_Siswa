# Dokumentasi API v1 — EduCluster AI

API v1 dipakai untuk **manajemen data siswa** (CRUD) beserta **hasil pemetaan klaster**.
Berbeda dengan `POST /api/clustering` (stateless, hanya menghitung), API v1
membaca dan menulis ke Supabase, lalu otomatis menjalankan ulang K-Means +
Silhouette setiap kali data berubah.

- **Base URL lokal**: `http://localhost:3000`
- **Base URL produksi**: `https://pemetaansiswa-ten.vercel.app`
- **Runtime**: Node.js (engine klasterisasi memakai `server-only`)
- **Format**: JSON, `Content-Type: application/json`

---

## 1. Autentikasi

Semua endpoint `/api/v1/*` wajib menyertakan header:

```
x-api-key: <INTERNAL_API_KEY>
```

Nilai kunci diambil dari environment variable `INTERNAL_API_KEY`
(lihat `.env.local` / `.env.example`). Kunci tidak boleh ditulis di kode klien
atau repositori publik.

| Kondisi | Status | Body |
| :--- | :--- | :--- |
| Header tidak dikirim | `401` | `{ "status": "error", "message": "Unauthorized: API Key tidak valid atau tidak ditemukan" }` |
| Header salah | `401` | sama seperti di atas |
| `INTERNAL_API_KEY` belum diatur di server | `500` | `{ "status": "error", "message": "Konfigurasi server tidak lengkap: INTERNAL_API_KEY belum diatur." }` |

Perbandingan kunci memakai `crypto.timingSafeEqual` sehingga tidak rentan
terhadap serangan berbasis waktu (timing attack).

Contoh:

```bash
curl -H "x-api-key: pemetaan-siswa-secret-2026" \
     "http://localhost:3000/api/v1/siswa?page=1&limit=5"
```

---

## 2. Daftar Endpoint

| Method | Path | Fungsi | Sukses |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/siswa` | Daftar siswa + nilai + klaster (pagination) | `200` |
| `POST` | `/api/v1/siswa` | Tambah/perbarui siswa (upsert `nis`) + re-klasterisasi | `201` |
| `PUT` | `/api/v1/siswa/{id}` | Ubah identitas dan/atau nilai siswa | `200` |
| `DELETE` | `/api/v1/siswa/{id}` | Hapus siswa + nilai + hasil klaster (cascade) | `200` |

`{id}` adalah **UUID** dari tabel `siswa` (bukan NIS).

---

## 3. `GET /api/v1/siswa`

### Query parameter

| Parameter | Default | Aturan |
| :--- | :--- | :--- |
| `page` | `1` | Bilangan bulat ≥ 1. Selain itu → `400`. |
| `limit` | `10` | Bilangan bulat ≥ 1, otomatis dibatasi maksimal `100`. |

### Contoh request

```bash
curl -H "x-api-key: pemetaan-siswa-secret-2026" \
     "http://localhost:3000/api/v1/siswa?page=1&limit=5"
```

### Contoh respons `200`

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
          "nama_mapel": "Ilmu pengetahuan sosial",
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

Catatan:

- `nilai_akhir` **selalu dihitung ulang di server** dengan rumus
  `0.3 × Nilai Harian + 0.3 × STS + 0.4 × ASAS`, bukan membaca angka tersimpan.
- `rata_rata` adalah rata-rata seluruh mata pelajaran milik siswa.
- `klaster`, `silhouette`, dan `periode_analisis` diambil dari baris
  `hasil_clustering` **terbaru** milik siswa tersebut. Bisa `null` jika siswa
  belum pernah masuk proses klasterisasi.
- Data diurutkan berdasarkan `nis` agar hasil pagination deterministik.

### Error

| Status | Penyebab |
| :--- | :--- |
| `400` | `page`/`limit` bukan bilangan bulat positif, atau parameter kosong |
| `401` | API key tidak ada / salah |
| `500` | Gangguan database |
| `503` | Supabase belum dikonfigurasi |

Contoh `400`:

```json
{
  "status": "error",
  "message": "Parameter pagination tidak valid.",
  "errors": [
    {
      "field": "page",
      "message": "Parameter page harus bilangan bulat minimal 1.",
      "received": "abc"
    }
  ]
}
```

---

## 4. `POST /api/v1/siswa`

### Body

| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :--- | :--- |
| `nis` | string | Ya | Unik. Bila sudah ada → data diperbarui (upsert). |
| `nama_lengkap` | string | Ya | Tidak boleh kosong. |
| `kelas` | string | Ya | Tidak boleh kosong. |
| `nilai` | array | Ya | Minimal 1 item, maksimal 50 item. |
| `nilai[].kode_mapel` | string | Ya | Unik dalam satu request (tidak boleh duplikat). |
| `nilai[].nama_mapel` | string | Ya | Nama mata pelajaran. |
| `nilai[].nilai_harian` | number | Ya | `0`–`100`. String numerik juga diterima. |
| `nilai[].nilai_sts` | number | Ya | `0`–`100`. |
| `nilai[].nilai_asas` | number | Ya | `0`–`100`. |
| `nilai[].semester` | number | Tidak | Default `1`, bilangan bulat `1`–`14`. |

### Contoh request

```bash
curl -X POST "http://localhost:3000/api/v1/siswa" \
  -H "x-api-key: pemetaan-siswa-secret-2026" \
  -H "Content-Type: application/json" \
  -d '{
    "nis": "NIS-9001",
    "nama_lengkap": "Siswa Contoh",
    "kelas": "IX-A",
    "nilai": [
      {
        "kode_mapel": "MTK-01",
        "nama_mapel": "Matematika",
        "nilai_harian": 88,
        "nilai_sts": 84,
        "nilai_asas": 90,
        "semester": 1
      }
    ]
  }'
```

### Contoh respons `201`

```json
{
  "status": "success",
  "message": "Data siswa berhasil disimpan.",
  "data": {
    "id": "8f1c...",
    "nis": "NIS-9001",
    "nama_lengkap": "Siswa Contoh",
    "kelas": "IX-A",
    "nilai": [
      {
        "kode_mapel": "MTK-01",
        "nama_mapel": "Matematika",
        "nilai_harian": 88,
        "nilai_sts": 84,
        "nilai_asas": 90,
        "nilai_akhir": 87.6,
        "semester": 1
      }
    ],
    "rata_rata": {
      "nilai_harian": 88,
      "nilai_sts": 84,
      "nilai_asas": 90,
      "nilai_akhir": 87.6
    },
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

### Error validasi `422`

```json
{
  "status": "error",
  "message": "Validasi gagal. Periksa field yang ditandai.",
  "errors": [
    {
      "field": "nilai[0].nilai_sts",
      "message": "Harus berupa angka antara 0 sampai 100.",
      "received": 150
    }
  ]
}
```

| Status | Penyebab |
| :--- | :--- |
| `413` | Body melebihi 1 MB |
| `415` | `Content-Type` bukan `application/json` |
| `422` | Field wajib kosong / nilai di luar 0–100 / `nilai` bukan array / duplikat `kode_mapel` |

---

## 5. `PUT /api/v1/siswa/{id}`

Semua field bersifat opsional, tetapi **minimal satu** harus dikirim.

| Field | Tipe | Keterangan |
| :--- | :--- | :--- |
| `nama_lengkap` | string | Bila dikirim, tidak boleh kosong. |
| `kelas` | string | Bila dikirim, tidak boleh kosong. |
| `nilai` | array | Bila dikirim, **menggantikan seluruh** nilai siswa (delete-then-insert). |

`nis` **tidak dapat diubah** lewat PUT (dikirim → `422`). Untuk mengganti NIS,
hapus lalu buat ulang data.

```bash
curl -X PUT "http://localhost:3000/api/v1/siswa/8f1c..." \
  -H "x-api-key: pemetaan-siswa-secret-2026" \
  -H "Content-Type: application/json" \
  -d '{
    "kelas": "IX-B",
    "nilai": [
      { "kode_mapel": "MTK-01", "nama_mapel": "Matematika",
        "nilai_harian": 70, "nilai_sts": 75, "nilai_asas": 80, "semester": 1 }
    ]
  }'
```

| Status | Kondisi |
| :--- | :--- |
| `200` | Berhasil diperbarui |
| `400` | Format `id` bukan UUID |
| `404` | `id` tidak ditemukan |
| `422` | Validasi gagal / tidak ada field yang dikirim |

---

## 6. `DELETE /api/v1/siswa/{id}`

```bash
curl -X DELETE "http://localhost:3000/api/v1/siswa/8f1c..." \
  -H "x-api-key: pemetaan-siswa-secret-2026"
```

```json
{
  "status": "success",
  "message": "Data siswa berhasil dihapus.",
  "data": { "id": "8f1c..." },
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

Baris `nilai_akademik` dan `hasil_clustering` milik siswa ikut terhapus karena
skema memakai `ON DELETE CASCADE`.

| Status | Kondisi |
| :--- | :--- |
| `200` | Berhasil dihapus |
| `400` | Format `id` bukan UUID |
| `404` | `id` tidak ditemukan |

---

## 7. Perilaku Klasterisasi Otomatis

Setelah POST/PUT/DELETE, server:

1. Membaca **seluruh** `nilai_akademik` (join `siswa` + `mata_pelajaran`).
2. Bila jumlah siswa unik **< 3**, klasterisasi dilewati (`executed: false`) dan
   cache `hasil_clustering` dibersihkan agar tidak menampilkan label lama.
3. Bila **≥ 3**, menjalankan `processClustering()`:
   - `runKMeansStable` (k=3, K-Means++, `n_init = 5`, ambil WCSS terkecil) → hasil deterministik.
   - Pelabelan pasca-konvergensi: centroid dengan Nilai Akhir tertinggi = `Tinggi`,
     menengah = `Sedang`, terendah = `Rendah` (dijamin Tinggi ≥ Sedang ≥ Rendah).
   - Silhouette Coefficient dihitung ulang per siswa.
4. Menyimpan hasil ke `hasil_clustering` dengan pola **delete-then-insert** per
   `periode_analisis` (idempoten, tidak pernah ada baris ganda).
5. Memakai ulang **periode terakhir** yang sudah ada (mis. `Semester 1 - 2026/2027`)
   supaya dashboard tidak terpecah menjadi dua periode.

---

## 8. Pengujian Otomatis

Skrip: `scripts/test-api-v1.mjs` (39 pemeriksaan, 14 skenario).

```bash
npm run dev            # terminal 1
npm run verify:api     # terminal 2
# atau ke server lain:
npm run verify:api -- https://pemetaansiswa-ten.vercel.app
```

Hasil terakhir (9 Desember 2026, lokal):

```
Hasil: 39 lulus, 0 gagal (total 39)
```

| No | Skenario | Harapan | Hasil |
| :-- | :--- | :--- | :--- |
| 1 | GET tanpa `x-api-key` | `401` + pesan sesuai kontrak | ✅ |
| 2 | GET dengan key salah | `401` | ✅ |
| 3 | GET `page=1&limit=5` | `200`, `total_pages` konsisten | ✅ |
| 4 | GET `limit=999` | `200`, `limit` dibatasi 100 | ✅ |
| 5 | GET `page=abc` | `400` + detail field `page` | ✅ |
| 6 | POST data valid | `201`, `nilai_akhir` = 87.6 | ✅ |
| 7 | POST `nilai_sts = 150` | `422` + field `nilai[0].nilai_sts` | ✅ |
| 8 | POST tanpa `nama_lengkap` | `422` + field `nama_lengkap` | ✅ |
| 9 | POST `nis` yang sama | `201`, tidak ada duplikasi | ✅ |
| 10 | PUT id tidak ada | `404` | ✅ |
| 11 | PUT data valid | `200`, `nilai_akhir` dihitung ulang | ✅ |
| 12 | PUT nilai negatif | `422` + field `nilai[0].nilai_harian` | ✅ |
| 13 | DELETE id tidak ada | `404` | ✅ |
| 14 | DELETE data uji | `200`, data hilang, `total_data` kembali | ✅ |

Skrip membuat siswa uji `TEST-API-V1-001` lalu menghapusnya lagi di akhir,
sehingga database tidak terisi sampah.

---

## 9. Keamanan

- API key dibandingkan dengan `timingSafeEqual` (konstan waktu).
- Kunci hanya disimpan di `.env.local` (tidak ikut ter-commit) dan environment
  variable Vercel. File `.env.example`/`.env.local.example` hanya berisi placeholder.
- Semua respons memakai `Cache-Control: no-store` dan `X-Content-Type-Options: nosniff`.
- Body dibatasi 1 MB; `nilai` dibatasi 50 mata pelajaran per request.
- Pesan error `500` tidak pernah membocorkan stack trace atau detail query.
- Validasi ganda: aplikasi (0–100) **dan** constraint database (`CHECK ... BETWEEN 0 AND 100`).

> Catatan: nilai `INTERNAL_API_KEY` pada `.env.local` proyek ini
> (`pemetaan-siswa-secret-2026`) hanya untuk keperluan demo/tugas. Untuk
> produksi, ganti dengan string acak panjang dan daftarkan di dashboard Vercel.

---

## 10. Berkas Terkait

| Berkas | Peran |
| :--- | :--- |
| `src/app/api/v1/siswa/route.ts` | Handler `GET` + `POST` |
| `src/app/api/v1/siswa/[id]/route.ts` | Handler `PUT` + `DELETE` |
| `src/lib/apiAuth.ts` | Validasi header `x-api-key` |
| `src/lib/apiResponse.ts` | Format respons & pembacaan body JSON |
| `src/lib/apiValidation.ts` | Validasi field, rentang nilai, pagination |
| `src/lib/apiV1Store.ts` | Query Supabase, upsert, re-klasterisasi |
| `scripts/test-api-v1.mjs` | Skrip uji otomatis |
| `.env.example` | Daftar environment variable (placeholder) |
