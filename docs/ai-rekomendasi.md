# Rekomendasi Pembelajaran AI (Gemini)

Fitur TAHAP 2: analisis kondisi kelas dan strategi pembelajaran per klaster
yang dihasilkan oleh Google Gemini, dengan pengaman privasi, ketahanan
(timeout/retry/fallback), dan persetujuan guru (human-in-the-loop).

- **Endpoint**: `POST /api/ai/rekomendasi`
- **Komponen UI**: `src/components/AiRecommendationCard.tsx` (Dashboard)
- **Runtime**: Node.js (`maxDuration = 30`)
- **Dokumentasi terkait**: [`api-v1.md`](api-v1.md), `AGENTS.md`

---

## 1. Alur

```
Dashboard (client)
   │  statistik agregat saja (tanpa NIS/nama)
   ▼
POST /api/ai/rekomendasi
   │  validasi + guard privasi + rate limit
   ▼
Gemini API  ──(timeout/retry)──►  gagal?
   │                                │
   │ sukses                         ▼
   ▼                        fallback rule-based
{ source: "gemini" }        { source: "fallback" }
```

Hasil **tidak pernah** disimpan otomatis ke database; guru harus meninjau dan
menyetujui sebelum menyalin/mencetak.

---

## 2. Privasi

| Aturan | Implementasi |
| :--- | :--- |
| Hanya statistik agregat | Payload wajib berisi 6 angka: `total_siswa`, `jumlah_tinggi`, `jumlah_sedang`, `jumlah_rendah`, `rata_rata_nilai`, `skor_silhouette`. |
| Tolak identitas siswa | Kunci `nis`, `nama`, `nama_lengkap`, `nama_siswa`, `students`, `records`, `data_siswa`, dll. → **400**. |
| Tolak struktur kompleks | Nilai berupa array/objek → **400** (mencegah penyelundupan daftar siswa). |
| Prompt bebas identitas | Prompt hanya berisi angka + persentase yang dihitung server. |

---

## 3. Kontrak endpoint

### Request

```json
{
  "total_siswa": 50,
  "jumlah_tinggi": 21,
  "jumlah_sedang": 14,
  "jumlah_rendah": 15,
  "rata_rata_nilai": 82.35,
  "skor_silhouette": 0.487
}
```

### Respons `200`

```json
{
  "status": "success",
  "source": "gemini",
  "model": "gemini-3.5-flash-lite",
  "meta": { "attempts": 1, "latency_ms": 1420, "fallback_reason": null },
  "data": {
    "ringkasan_umum": "...",
    "rekomendasi_tinggi": "...",
    "rekomendasi_sedang": "...",
    "rekomendasi_rendah": "...",
    "catatan_validasi": "..."
  }
}
```

Saat fallback: `source: "fallback"`, `model` tetap diisi (atau `null` bila kunci
belum diatur), dan `meta.fallback_reason` berisi salah satu:

`missing_api_key`, `timeout`, `http_error`, `invalid_json`, `empty_response`,
`network_error`, `retries_exhausted`.

### Kode status

| Status | Kondisi |
| :--- | :--- |
| `200` | Berhasil (Gemini maupun fallback) |
| `400` | Statistik tidak lengkap/tidak valid, jumlah klaster tidak konsisten, atau ada data pribadi |
| `413` | Body melebihi 1 MB |
| `415` | `Content-Type` bukan `application/json` |
| `429` | Melebihi 10 permintaan/menit per IP (`Retry-After` disertakan) |

---

## 4. Prompt terstruktur

**System instruction**

> Anda adalah Konsultan Evaluasi Akademik Sekolah Menengah. Anda hanya menerima
> data statistik agregat hasil klasterisasi nilai siswa menggunakan K-Means (k=3).
> Anda tidak pernah menerima identitas siswa dan tidak boleh menyebut nama atau NIS.
> Jawab HANYA dengan objek JSON murni tanpa markdown, tanpa code fence.

**User prompt** memuat: konteks (total, jumlah & persentase tiap klaster,
rata-rata Nilai Akhir, skor Silhouette + interpretasi), tugas (5 bagian),
serta batasan format (tepat 5 kunci string, 60–100 kata per field, Bahasa
Indonesia formal, tanpa nama/NIS, tanpa markdown).

**Generation config**: `temperature 0.4`, `maxOutputTokens 1024`,
`responseMimeType: application/json`.

---

## 5. Ketahanan

| Mekanisme | Detail |
| :--- | :--- |
| Timeout | `AbortController` **8000 ms per percobaan**, timer selalu dibersihkan. |
| Retry | Maksimal **2 kali** (total 3 percobaan), jeda 300 ms lalu 600 ms. |
| Pemicu retry | Timeout, error jaringan, HTTP non-2xx, respons kosong, JSON tidak valid, atau field tidak lengkap. |
| Sanitasi output | Code fence/teks pembungkus dibuang, objek JSON diambil, lalu 5 field divalidasi string tidak kosong (3–4000 karakter). |
| Fallback | Kunci kosong atau semua percobaan gagal → rekomendasi rule-based, tetap `200`. |
| Jaring pengaman | `try-catch` terluar juga mengembalikan fallback. |

Batas waktu total: 3 × 8 detik + jeda ≈ 25 detik, di bawah `maxDuration = 30`.

---

## 6. Pembatas laju

- **10 permintaan valid per menit per IP** (`src/lib/rateLimit.ts`).
- Diterapkan **setelah** validasi, sehingga payload rusak tidak menghabiskan kuota.
- Respons `429` menyertakan `Retry-After` dan `retry_after_seconds`.
- Sifatnya *best-effort per instance* (memori proses). Untuk jaminan global,
  gunakan penyimpanan bersama seperti Redis/Upstash.

---

## 7. UI & Human-in-the-Loop

`AiRecommendationCard`:

1. Tombol **Buat Analisis & Rekomendasi AI** (nonaktif bila data < 3 siswa).
2. Badge sumber: **Dihasilkan oleh Gemini AI** (hijau) atau **Mode Fallback Otomatis** (kuning). Toast fallback menyebut alasan spesifik dari `meta.fallback_reason` (kunci belum diatur, model tidak tersedia, timeout, gangguan jaringan, atau JSON tidak valid), bukan pesan generik.
3. Lima bagian hasil: Ringkasan Umum, Klaster Tinggi (emerald), Sedang (amber), Rendah (rose), Catatan Validasi.
4. Status **Perlu Tinjauan Guru** + checkbox persetujuan.
5. Tombol **Salin** dan **Cetak** hanya aktif setelah disetujui; status berubah
   menjadi **Disetujui Guru** beserta waktu persetujuan.
6. Membuat analisis baru mereset persetujuan (mencegah persetujuan "basi").
7. **Cetak** hanya mencetak kartu rekomendasi (section lain di Dashboard diberi
   `no-print`, kartu memiliki header khusus cetak berisi periode & status).

---

## 8. Environment

```env
# server-only, tanpa prefix NEXT_PUBLIC_
GEMINI_API_KEY=isi-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

- Kunci diperoleh dari <https://aistudio.google.com/apikey>.
- **Model**: default `gemini-3.5-flash-lite`. Model lama `gemini-2.5-flash`
  sudah tidak tersedia untuk pengguna baru dan membalas **HTTP 404** dari
  Gemini. Bila `GEMINI_MODEL` di-set ke model lama, endpoint akan fallback
  (`fallback_reason: "http_error"`, `attempts: 3`). Model pengganti sudah
  diuji kompatibel dengan `systemInstruction` dan
  `responseMimeType: application/json` yang dipakai aplikasi.
- Bila `GEMINI_API_KEY` kosong, aplikasi otomatis memakai fallback (tidak error).
- Daftarkan juga `GEMINI_API_KEY` di dashboard Vercel untuk mode produksi.

---

## 9. Pengujian

```bash
npm run dev        # terminal 1
npm run verify:ai  # terminal 2
# produksi:
npm run verify:ai -- https://pemetaansiswa-ten.vercel.app
```

### Hasil uji lokal (9 Desember 2026)

| No | Skenario | Harapan | Hasil |
| :-- | :--- | :--- | :--- |
| 1 | Statistik lengkap | `200`, 5 field terisi | ✅ |
| 2 | Field `skor_silhouette` dihapus | `400` + detail field | ✅ |
| 3 | Jumlah klaster ≠ total | `400` + pesan konsistensi | ✅ |
| 4 | `total_siswa = 2` | `400` | ✅ |
| 5 | `rata_rata_nilai = 150` | `400` | ✅ |
| 6 | Payload berisi `nis`/`nama_lengkap` | `400` guard privasi | ✅ |
| 7 | Payload berisi array `students` | `400` | ✅ |
| 8 | `Content-Type: text/plain` | `415` | ✅ |
| 9 | 12 permintaan beruntun | 10 lolos, sisanya `429` + `Retry-After` | ✅ |

Ringkasan: **19 pemeriksaan lulus, 0 gagal** (mode fallback, tanpa kunci).

### Hasil uji produksi (Vercel)

```
npm run verify:ai -- https://pemetaansiswa-ten.vercel.app
→ Hasil: 19 lulus, 0 gagal (total 19)
→ source=fallback, fallback_reason=missing_api_key
```

Produksi berjalan dalam mode fallback karena `GEMINI_API_KEY` belum didaftarkan
di environment Vercel. Setelah variabel tersebut diisi dan proyek di-redeploy,
endpoint otomatis memakai Gemini tanpa perubahan kode.

### Uji ketahanan (kunci palsu)

Server dijalankan dengan `GEMINI_API_KEY` yang tidak valid:

```
HTTP 200 | source=fallback | reason=http_error | attempts=3 | latency=1332 ms
```

Artinya ketiga percobaan dijalankan, gagal, lalu fallback dikembalikan —
aplikasi tetap berjalan tanpa error.

---

## 10. Berkas terkait

| Berkas | Peran |
| :--- | :--- |
| `src/app/api/ai/rekomendasi/route.ts` | Handler HTTP + rate limit |
| `src/lib/aiRekomendasi.ts` | Validasi, prompt, fallback, orkestrasi |
| `src/lib/geminiClient.ts` | Pemanggilan Gemini, timeout, retry, parsing |
| `src/lib/rateLimit.ts` | Pembatas laju in-memory |
| `src/components/AiRecommendationCard.tsx` | Kartu UI + human-in-the-loop |
| `src/app/dashboard/page.tsx` | Penempatan kartu & penanda `no-print` |
| `src/types/index.ts` | Tipe `AiStatistikPayload`, `AiRekomendasiResponse` |
| `scripts/test-ai-rekomendasi.mjs` | Skrip uji otomatis |
