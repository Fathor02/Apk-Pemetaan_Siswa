import 'server-only';

import {
  AiFallbackReason,
  AiRekomendasiData,
  AiRekomendasiResponse,
  AiStatistikPayload,
} from '@/types';
import { ApiFieldError } from './apiResponse';
import { generateJsonWithRetry, getGeminiApiKey, getGeminiModel } from './geminiClient';

/**
 * Rekomendasi pembelajaran berbasis AI.
 * -------------------------------------
 * Aturan utama:
 * 1. Hanya statistik agregat yang diterima — tidak ada identitas siswa.
 * 2. Output AI wajib JSON murni dengan 5 field string tidak kosong.
 * 3. Bila AI tidak tersedia/gagal, gunakan rekomendasi rule-based
 *    (`source: "fallback"`) agar aplikasi tetap berjalan.
 */

export const REKOMENDASI_FIELDS = [
  'ringkasan_umum',
  'rekomendasi_tinggi',
  'rekomendasi_sedang',
  'rekomendasi_rendah',
  'catatan_validasi',
] as const;

/** Kunci yang dilarang karena berpotensi memuat data pribadi siswa. */
const FORBIDDEN_KEYS = new Set([
  'nis',
  'nama',
  'nama_lengkap',
  'nama_siswa',
  'students',
  'siswa_list',
  'data_siswa',
  'daftar_siswa',
  'records',
  'nilai_siswa',
]);

const REQUIRED_NUMERIC_FIELDS: Array<keyof AiStatistikPayload> = [
  'total_siswa',
  'jumlah_tinggi',
  'jumlah_sedang',
  'jumlah_rendah',
  'rata_rata_nilai',
  'skor_silhouette',
];

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim().replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

/** Interpretasi Silhouette memakai ambang yang sama dengan `src/lib/silhouette.ts`. */
export function interpretSilhouette(score: number): string {
  if (score > 0.5) return 'Sangat Baik';
  if (score > 0.35) return 'Baik';
  if (score > 0.2) return 'Cukup';
  return 'Buruk';
}

/**
 * Validasi payload: kelengkapan, tipe angka, rentang nilai, konsistensi jumlah,
 * dan penolakan data pribadi.
 */
export function validateStatistik(body: Record<string, unknown>): {
  data: AiStatistikPayload | null;
  errors: ApiFieldError[];
} {
  const errors: ApiFieldError[] = [];

  // 1. Guard privasi: tolak kunci identitas dan nilai non-primitif.
  const forbidden = Object.keys(body).filter((key) =>
    FORBIDDEN_KEYS.has(key.toLowerCase())
  );
  if (forbidden.length > 0) {
    errors.push({
      field: forbidden[0],
      message:
        'Hanya statistik agregat yang diizinkan. Data pribadi siswa (nis/nama_lengkap) tidak boleh dikirim ke API AI.',
      received: forbidden[0],
    });
    return { data: null, errors };
  }

  for (const [key, value] of Object.entries(body)) {
    if (value !== null && typeof value === 'object') {
      errors.push({
        field: key,
        message: 'Nilai harus berupa angka atau teks sederhana, bukan objek/array.',
        received: Array.isArray(value) ? 'array' : 'object',
      });
    }
  }
  if (errors.length > 0) {
    return { data: null, errors };
  }

  // 2. Kelengkapan & tipe angka.
  const parsed = {} as AiStatistikPayload;
  for (const field of REQUIRED_NUMERIC_FIELDS) {
    const raw = body[field];
    const num = toNumber(raw);
    if (num === null) {
      errors.push({
        field,
        message: `Field '${field}' wajib diisi dengan angka.`,
        received: raw,
      });
      continue;
    }
    parsed[field] = num;
  }

  if (errors.length > 0) {
    return { data: null, errors };
  }

  // 3. Aturan bisnis.
  const integerFields: Array<keyof AiStatistikPayload> = [
    'total_siswa',
    'jumlah_tinggi',
    'jumlah_sedang',
    'jumlah_rendah',
  ];

  for (const field of integerFields) {
    if (!Number.isInteger(parsed[field])) {
      errors.push({
        field,
        message: `Field '${field}' harus bilangan bulat.`,
        received: parsed[field],
      });
    } else if (parsed[field] < 0) {
      errors.push({
        field,
        message: `Field '${field}' tidak boleh negatif.`,
        received: parsed[field],
      });
    }
  }

  if (parsed.total_siswa < 3) {
    errors.push({
      field: 'total_siswa',
      message: 'Klasterisasi k=3 membutuhkan minimal 3 siswa.',
      received: parsed.total_siswa,
    });
  }

  if (parsed.rata_rata_nilai < 0 || parsed.rata_rata_nilai > 100) {
    errors.push({
      field: 'rata_rata_nilai',
      message: 'Rata-rata nilai harus berada pada rentang 0 sampai 100.',
      received: parsed.rata_rata_nilai,
    });
  }

  if (parsed.skor_silhouette < -1 || parsed.skor_silhouette > 1) {
    errors.push({
      field: 'skor_silhouette',
      message: 'Skor Silhouette harus berada pada rentang -1 sampai 1.',
      received: parsed.skor_silhouette,
    });
  }

  if (errors.length === 0) {
    const sum = parsed.jumlah_tinggi + parsed.jumlah_sedang + parsed.jumlah_rendah;
    if (sum !== parsed.total_siswa) {
      errors.push({
        field: 'total_siswa',
        message: `Jumlah anggota klaster (${sum}) tidak sama dengan total_siswa (${parsed.total_siswa}).`,
        received: parsed.total_siswa,
      });
    }
  }

  if (errors.length > 0) {
    return { data: null, errors };
  }

  return {
    data: {
      total_siswa: parsed.total_siswa,
      jumlah_tinggi: parsed.jumlah_tinggi,
      jumlah_sedang: parsed.jumlah_sedang,
      jumlah_rendah: parsed.jumlah_rendah,
      rata_rata_nilai: round2(parsed.rata_rata_nilai),
      skor_silhouette: Math.round(parsed.skor_silhouette * 1000) / 1000,
    },
    errors: [],
  };
}

export const SYSTEM_PROMPT =
  'Anda adalah Konsultan Evaluasi Akademik Sekolah Menengah. ' +
  'Anda hanya menerima data statistik agregat hasil klasterisasi nilai siswa menggunakan K-Means (k=3). ' +
  'Anda tidak pernah menerima identitas siswa dan tidak boleh menyebut nama atau NIS. ' +
  'Jawab HANYA dengan objek JSON murni tanpa markdown, tanpa code fence, dan tanpa kalimat pembuka/penutup.';

export function buildUserPrompt(stats: AiStatistikPayload): string {
  const tinggiPct = percent(stats.jumlah_tinggi, stats.total_siswa);
  const sedangPct = percent(stats.jumlah_sedang, stats.total_siswa);
  const rendahPct = percent(stats.jumlah_rendah, stats.total_siswa);
  const interp = interpretSilhouette(stats.skor_silhouette);

  return [
    'KONTEKS',
    'Data statistik agregat hasil pemetaan nilai siswa menggunakan K-Means (k=3). Tidak ada data pribadi pada input ini.',
    `- Total siswa: ${stats.total_siswa}`,
    `- Klaster Tinggi: ${stats.jumlah_tinggi} siswa (${tinggiPct}%)`,
    `- Klaster Sedang: ${stats.jumlah_sedang} siswa (${sedangPct}%)`,
    `- Klaster Rendah: ${stats.jumlah_rendah} siswa (${rendahPct}%)`,
    `- Rata-rata Nilai Akhir: ${stats.rata_rata_nilai}`,
    `- Skor Silhouette: ${stats.skor_silhouette} (${interp})`,
    '',
    'TUGAS',
    'Susun analisis dan rekomendasi pembelajaran yang konkret untuk guru kelas:',
    '1. "ringkasan_umum": ringkasan kondisi kelas berdasarkan sebaran klaster, rata-rata nilai, dan kualitas pemisahan klaster.',
    '2. "rekomendasi_tinggi": strategi pengayaan/penguatan untuk klaster Tinggi.',
    '3. "rekomendasi_sedang": strategi pemantapan untuk klaster Sedang agar naik ke Tinggi.',
    '4. "rekomendasi_rendah": strategi remedial/pendampingan untuk klaster Rendah.',
    '5. "catatan_validasi": keterbatasan analisis dan hal yang wajib ditinjau guru sebelum dipakai.',
    '',
    'FORMAT & BATASAN',
    '- Balas hanya JSON valid dengan tepat 5 kunci berikut, semuanya bertipe string:',
    '{ "ringkasan_umum": string, "rekomendasi_tinggi": string, "rekomendasi_sedang": string, "rekomendasi_rendah": string, "catatan_validasi": string }',
    '- Gunakan Bahasa Indonesia formal dan mudah dipahami guru.',
    '- Setiap field 60-100 kata, berupa paragraf utuh (bukan daftar bernomor).',
    '- Sebutkan angka statistik yang relevan agar rekomendasi terasa spesifik.',
    '- Jangan menyebut nama siswa, NIS, atau data pribadi apa pun.',
    '- Jangan menambahkan markdown, komentar, atau kunci lain di luar struktur di atas.',
  ].join('\n');
}

/** Ambil hanya 5 field wajib; null bila ada yang bukan string / kosong. */
export function validateRekomendasiData(
  raw: Record<string, unknown>
): AiRekomendasiData | null {
  const data = {} as AiRekomendasiData;

  for (const field of REKOMENDASI_FIELDS) {
    const value = raw[field];
    if (typeof value !== 'string') return null;

    const trimmed = value.trim();
    if (trimmed.length < 3 || trimmed.length > 4000) return null;
    data[field] = trimmed;
  }

  return data;
}

function fallbackReasonText(reason: AiFallbackReason | null): string {
  switch (reason) {
    case 'missing_api_key':
      return 'kunci API Gemini belum diatur di server';
    case 'timeout':
      return 'permintaan ke layanan AI melebihi batas waktu 8 detik';
    case 'http_error':
      return 'layanan AI menolak atau gagal memproses permintaan';
    case 'invalid_json':
      return 'respons AI tidak dapat dibaca sebagai JSON yang valid';
    case 'network_error':
      return 'terjadi gangguan jaringan saat menghubungi layanan AI';
    default:
      return 'batas percobaan ke layanan AI telah habis';
  }
}

/** Rekomendasi rule-based: tetap berjalan tanpa Gemini. */
export function buildFallbackRekomendasi(
  stats: AiStatistikPayload,
  reason: AiFallbackReason | null
): AiRekomendasiData {
  const tinggiPct = percent(stats.jumlah_tinggi, stats.total_siswa);
  const sedangPct = percent(stats.jumlah_sedang, stats.total_siswa);
  const rendahPct = percent(stats.jumlah_rendah, stats.total_siswa);
  const interp = interpretSilhouette(stats.skor_silhouette);

  let penekanan: string;
  if (tinggiPct >= 50) {
    penekanan =
      'Karena mayoritas siswa berada pada klaster Tinggi, fokus kelas dapat diarahkan pada pengayaan, kepemimpinan belajar, dan pemerataan agar siswa lain ikut terdorong.';
  } else if (rendahPct >= 30) {
    penekanan =
      'Karena proporsi klaster Rendah cukup besar, prioritas utama kelas adalah pendampingan terstruktur dan pemenuhan materi prasyarat sebelum mengejar target kurikulum berikutnya.';
  } else {
    penekanan =
      'Sebaran capaian siswa relatif berimbang, sehingga pembelajaran perlu dibedakan (diferensiasi) agar setiap kelompok mendapat tantangan yang sesuai.';
  }

  return {
    ringkasan_umum:
      `Dari ${stats.total_siswa} siswa yang dianalisis, ${stats.jumlah_tinggi} siswa (${tinggiPct}%) berada pada klaster Tinggi, ` +
      `${stats.jumlah_sedang} siswa (${sedangPct}%) pada klaster Sedang, dan ${stats.jumlah_rendah} siswa (${rendahPct}%) pada klaster Rendah. ` +
      `Rata-rata Nilai Akhir kelas adalah ${stats.rata_rata_nilai} dengan skor Silhouette ${stats.skor_silhouette} yang tergolong "${interp}". ` +
      penekanan,

    rekomendasi_tinggi:
      `Klaster Tinggi (${stats.jumlah_tinggi} siswa) sudah menguasai sebagian besar materi. Berikan tugas pengayaan berbasis proyek atau studi kasus, ` +
      'dorong mereka mengikuti kompetisi atau kegiatan ilmiah, dan libatkan sebagai tutor sebaya untuk memperkuat pemahaman melalui penjelasan ulang. ' +
      'Hindari menambah beban latihan rutin yang sama; arahkan pada soal bernalar tingkat tinggi dan umpan balik yang menantang.',

    rekomendasi_sedang:
      `Klaster Sedang (${stats.jumlah_sedang} siswa) berada pada posisi yang paling potensial untuk didorong naik. Lakukan pemantapan materi inti, ` +
      'berikan latihan soal terarah per indikator, dan sediakan umpan balik singkat setelah setiap latihan. ' +
      'Tetapkan target kenaikan bertahap, misalnya peningkatan penguasaan satu indikator per dua minggu, lalu pantau melalui kuis formatif singkat.',

    rekomendasi_rendah:
      `Klaster Rendah (${stats.jumlah_rendah} siswa) memerlukan pendampingan intensif. Identifikasi materi prasyarat yang belum dikuasai, ` +
      'selenggarakan remedial dalam kelompok kecil, dan gunakan pendekatan bertahap dari contoh terbimbing menuju latihan mandiri. ' +
      'Bangun komunikasi dengan orang tua/wali serta koordinasikan dengan guru mata pelajaran lain agar beban belajar tidak menumpuk.',

    catatan_validasi:
      `Rekomendasi ini dihasilkan otomatis dari aturan statis (mode fallback) karena ${fallbackReasonText(reason)}. ` +
      'Analisis hanya memakai statistik agregat dan tidak memuat identitas siswa. ' +
      `Skor Silhouette ${stats.skor_silhouette} (${interp}) menggambarkan kualitas pemisahan klaster, bukan mutu pembelajaran secara langsung. ` +
      'Guru tetap wajib meninjau, menyesuaikan dengan konteks kelas, dan memvalidasi sebelum rekomendasi dipakai dalam laporan resmi.',
  };
}

/** Titik masuk utama: Gemini bila tersedia, fallback bila gagal. */
export async function generateRekomendasi(
  stats: AiStatistikPayload
): Promise<AiRekomendasiResponse> {
  if (!getGeminiApiKey()) {
    return {
      status: 'success',
      source: 'fallback',
      model: null,
      meta: {
        attempts: 0,
        latency_ms: 0,
        fallback_reason: 'missing_api_key',
      },
      data: buildFallbackRekomendasi(stats, 'missing_api_key'),
    };
  }

  const outcome = await generateJsonWithRetry(
    SYSTEM_PROMPT,
    buildUserPrompt(stats),
    validateRekomendasiData
  );

  if (outcome.data) {
    return {
      status: 'success',
      source: 'gemini',
      model: getGeminiModel(),
      meta: {
        attempts: outcome.attempts,
        latency_ms: outcome.latencyMs,
        fallback_reason: null,
      },
      data: outcome.data,
    };
  }

  return {
    status: 'success',
    source: 'fallback',
    model: getGeminiModel(),
    meta: {
      attempts: outcome.attempts,
      latency_ms: outcome.latencyMs,
      fallback_reason: outcome.reason ?? 'retries_exhausted',
    },
    data: buildFallbackRekomendasi(stats, outcome.reason ?? 'retries_exhausted'),
  };
}
