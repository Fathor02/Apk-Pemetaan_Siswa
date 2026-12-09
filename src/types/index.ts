export interface RawNilaiRecord {
  nis: string;
  nama_lengkap: string;
  kelas: string;
  kode_mapel: string;
  nama_mapel: string;
  nilai_harian: number;
  nilai_sts: number;
  nilai_asas: number;
  semester: number;
  nilai_akhir: number;
}

export interface SiswaAggregated {
  nis: string;
  nama_lengkap: string;
  kelas: string;
  nilai_harian_avg: number;
  nilai_sts_avg: number;
  nilai_asas_avg: number;
  nilai_akhir_avg: number;
  mapel_count: number;
  records: RawNilaiRecord[];
}

export type ClusterCategory = 'Tinggi' | 'Sedang' | 'Rendah';

export interface ClusterInfo {
  index: number;
  label: ClusterCategory;
  color: string;
  centroid: number[];
  count: number;
  percentage: number;
}

export interface StudentClustered {
  id?: string;
  nis: string;
  nama_lengkap: string;
  kelas: string;
  features: number[];
  nilai_harian: number;
  nilai_sts: number;
  nilai_asas: number;
  nilai_akhir: number;
  clusterIndex: number;
  clusterLabel: ClusterCategory;
  jarak_ke_centroid: number;
  a: number;
  b: number;
  s: number;
}

export interface ClusteringResult {
  mode: '3D' | '1D'; // 3D: [Harian, STS, ASAS] | 1D: [Nilai Akhir]
  k: number;
  iterations: number;
  converged: boolean;
  silhouetteAvg: number;
  silhouetteInterpretation: {
    status: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Buruk';
    description: string;
    color: string;
  };
  clusters: ClusterInfo[];
  students: StudentClustered[];
  totalStudents: number;
  calculatedAt: string;
  periodeAnalisis: string;
}

export interface SupabaseConfigStatus {
  isConfigured: boolean;
  url?: string;
}

/* ------------------------------------------------------------------ */
/* Rekomendasi Pembelajaran AI (Gemini)                                */
/* ------------------------------------------------------------------ */

/** Statistik agregat — satu-satunya data yang boleh dikirim ke AI. */
export interface AiStatistikPayload {
  total_siswa: number;
  jumlah_tinggi: number;
  jumlah_sedang: number;
  jumlah_rendah: number;
  rata_rata_nilai: number;
  skor_silhouette: number;
}

export interface AiRekomendasiData {
  ringkasan_umum: string;
  rekomendasi_tinggi: string;
  rekomendasi_sedang: string;
  rekomendasi_rendah: string;
  catatan_validasi: string;
}

export type AiRekomendasiSource = 'gemini' | 'fallback';

export type AiFallbackReason =
  | 'missing_api_key'
  | 'timeout'
  | 'http_error'
  | 'invalid_json'
  | 'empty_response'
  | 'retries_exhausted'
  | 'network_error';

export interface AiRekomendasiMeta {
  attempts: number;
  latency_ms: number;
  fallback_reason: AiFallbackReason | null;
}

export interface AiRekomendasiResponse {
  status: 'success';
  source: AiRekomendasiSource;
  model: string | null;
  meta: AiRekomendasiMeta;
  data: AiRekomendasiData;
}
