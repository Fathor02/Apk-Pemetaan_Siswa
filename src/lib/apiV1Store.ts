import 'server-only';

import { ClusterCategory, RawNilaiRecord } from '@/types';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase';
import { calculateNilaiAkhir } from './parser';
import { processClustering } from './clusterEngine';
import { cacheClusteringResult } from './db';
import { ValidatedNilaiItem, ValidatedSiswaCreate, ValidatedSiswaUpdate } from './apiValidation';

/**
 * Lapisan data API v1 (CRUD siswa + re-klasterisasi).
 * Sengaja dipisah dari `db.ts` agar variabel cache internal `memoryRecords`
 * yang dipakai halaman Admin tidak ikut tertimpa.
 */

export interface SiswaNilaiDto {
  kode_mapel: string;
  nama_mapel: string;
  nilai_harian: number;
  nilai_sts: number;
  nilai_asas: number;
  nilai_akhir: number;
  semester: number;
}

export interface SiswaRataRataDto {
  nilai_harian: number;
  nilai_sts: number;
  nilai_asas: number;
  nilai_akhir: number;
}

export interface SiswaDto {
  id: string;
  nis: string;
  nama_lengkap: string;
  kelas: string;
  nilai: SiswaNilaiDto[];
  rata_rata: SiswaRataRataDto;
  klaster: ClusterCategory | null;
  silhouette: number | null;
  periode_analisis: string | null;
}

export interface ClusteringRunSummary {
  executed: boolean;
  total_students: number;
  k?: number;
  silhouette_avg?: number;
  periode_analisis?: string;
  clusters?: Array<{ label: ClusterCategory; count: number; percentage: number }>;
  note?: string;
}

/** Kolom yang diambil untuk satu/daftar siswa beserta nilai dan hasil klaster. */
const SISWA_SELECT = `
  id,
  nis,
  nama_lengkap,
  kelas,
  nilai_akademik (
    nilai_harian,
    nilai_sts,
    nilai_asas,
    semester,
    mata_pelajaran ( kode_mapel, nama_mapel )
  ),
  hasil_clustering (
    klaster,
    periode_analisis,
    jarak_ke_centroid,
    nilai_silhouette,
    created_at
  )
`;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** Ambil satu relasi yang bisa datang sebagai objek atau array. */
function firstOf<T>(value: T | T[] | null | undefined): T | null {
  return asArray(value)[0] ?? null;
}

function db() {
  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('DB_NOT_CONFIGURED');
  }
  return supabase;
}

function mapSiswaRow(row: any): SiswaDto {
  const nilai = asArray<any>(row.nilai_akademik)
    .map((n) => {
      const mapel = firstOf<any>(n.mata_pelajaran);
      return {
        kode_mapel: mapel?.kode_mapel ?? 'N/A',
        nama_mapel: mapel?.nama_mapel ?? 'N/A',
        nilai_harian: Number(n.nilai_harian) || 0,
        nilai_sts: Number(n.nilai_sts) || 0,
        nilai_asas: Number(n.nilai_asas) || 0,
        nilai_akhir: calculateNilaiAkhir(
          Number(n.nilai_harian) || 0,
          Number(n.nilai_sts) || 0,
          Number(n.nilai_asas) || 0
        ),
        semester: Number(n.semester) || 1,
      };
    })
    .sort((a, b) => a.kode_mapel.localeCompare(b.kode_mapel));

  const divisor = nilai.length || 1;
  const totals = nilai.reduce(
    (acc, n) => {
      acc.harian += n.nilai_harian;
      acc.sts += n.nilai_sts;
      acc.asas += n.nilai_asas;
      acc.akhir += n.nilai_akhir;
      return acc;
    },
    { harian: 0, sts: 0, asas: 0, akhir: 0 }
  );

  const hasil = asArray<any>(row.hasil_clustering)
    .slice()
    .sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  const latest = hasil[0] ?? null;

  return {
    id: row.id,
    nis: row.nis,
    nama_lengkap: row.nama_lengkap,
    kelas: row.kelas,
    nilai,
    rata_rata: {
      nilai_harian: round2(totals.harian / divisor),
      nilai_sts: round2(totals.sts / divisor),
      nilai_asas: round2(totals.asas / divisor),
      nilai_akhir: round2(totals.akhir / divisor),
    },
    klaster: (latest?.klaster as ClusterCategory) ?? null,
    silhouette: latest?.nilai_silhouette ?? null,
    periode_analisis: latest?.periode_analisis ?? null,
  };
}

/** Halaman data siswa (join nilai + hasil klaster) memakai `.range()`. */
export async function fetchSiswaPage(
  page: number,
  limit: number
): Promise<{ rows: SiswaDto[]; total: number }> {
  const supabase = db();
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, error, count } = await supabase
    .from('siswa')
    .select(SISWA_SELECT, { count: 'exact' })
    .order('nis', { ascending: true })
    .range(from, to);

  if (error) {
    throw new Error(`Gagal membaca daftar siswa: ${error.message}`);
  }

  return { rows: (data || []).map(mapSiswaRow), total: count ?? 0 };
}

export async function fetchSiswaById(id: string): Promise<SiswaDto | null> {
  const supabase = db();
  const { data, error } = await supabase
    .from('siswa')
    .select(SISWA_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal membaca data siswa: ${error.message}`);
  }

  return data ? mapSiswaRow(data) : null;
}

async function upsertMapel(items: ValidatedNilaiItem[]): Promise<Map<string, string>> {
  const supabase = db();
  const unique = new Map<string, { kode_mapel: string; nama_mapel: string }>();
  for (const item of items) {
    unique.set(item.kode_mapel, {
      kode_mapel: item.kode_mapel,
      nama_mapel: item.nama_mapel,
    });
  }

  const { data, error } = await supabase
    .from('mata_pelajaran')
    .upsert(Array.from(unique.values()), { onConflict: 'kode_mapel' })
    .select('id, kode_mapel');

  if (error) {
    throw new Error(`Gagal menyimpan mata pelajaran: ${error.message}`);
  }

  const map = new Map<string, string>();
  (data || []).forEach((row: any) => map.set(row.kode_mapel, row.id));
  return map;
}

/** Ganti seluruh nilai milik satu siswa (delete-then-insert, idempoten). */
async function replaceNilaiSiswa(
  siswaId: string,
  items: ValidatedNilaiItem[]
): Promise<void> {
  const supabase = db();
  const mapelMap = await upsertMapel(items);

  const rows = items.map((item) => ({
    siswa_id: siswaId,
    mapel_id: mapelMap.get(item.kode_mapel),
    nilai_harian: item.nilai_harian,
    nilai_sts: item.nilai_sts,
    nilai_asas: item.nilai_asas,
    nilai_akhir: calculateNilaiAkhir(item.nilai_harian, item.nilai_sts, item.nilai_asas),
    semester: item.semester,
  }));

  const { error: deleteError } = await supabase
    .from('nilai_akademik')
    .delete()
    .eq('siswa_id', siswaId);

  if (deleteError) {
    throw new Error(`Gagal membersihkan nilai lama: ${deleteError.message}`);
  }

  const { error: insertError } = await supabase.from('nilai_akademik').insert(rows);
  if (insertError) {
    throw new Error(`Gagal menyimpan nilai akademik: ${insertError.message}`);
  }
}

/** Buat atau perbarui siswa berdasarkan `nis` (upsert), lalu ganti nilainya. */
export async function upsertSiswaWithNilai(input: ValidatedSiswaCreate): Promise<SiswaDto> {
  const supabase = db();

  const { data: siswaRow, error } = await supabase
    .from('siswa')
    .upsert(
      {
        nis: input.nis,
        nama_lengkap: input.nama_lengkap,
        kelas: input.kelas,
      },
      { onConflict: 'nis' }
    )
    .select('id, nis, nama_lengkap, kelas')
    .single();

  if (error || !siswaRow) {
    throw new Error(`Gagal menyimpan data siswa: ${error?.message || 'tidak ada respons dari database'}`);
  }

  await replaceNilaiSiswa(siswaRow.id, input.nilai);

  const dto = await fetchSiswaById(siswaRow.id);
  if (!dto) {
    throw new Error('Data siswa tidak dapat dibaca setelah disimpan.');
  }
  return dto;
}

/** Perbarui siswa berdasarkan UUID. Mengembalikan null bila tidak ditemukan. */
export async function updateSiswaById(
  id: string,
  patch: ValidatedSiswaUpdate
): Promise<SiswaDto | null> {
  const supabase = db();

  const { data: existing, error: findError } = await supabase
    .from('siswa')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (findError) {
    throw new Error(`Gagal memeriksa data siswa: ${findError.message}`);
  }
  if (!existing) return null;

  const updates: Record<string, string> = {};
  if (patch.nama_lengkap !== undefined) updates.nama_lengkap = patch.nama_lengkap;
  if (patch.kelas !== undefined) updates.kelas = patch.kelas;

  if (Object.keys(updates).length > 0) {
    const { error: updateError } = await supabase
      .from('siswa')
      .update(updates)
      .eq('id', id);
    if (updateError) {
      throw new Error(`Gagal memperbarui data siswa: ${updateError.message}`);
    }
  }

  if (patch.nilai !== undefined) {
    await replaceNilaiSiswa(id, patch.nilai);
  }

  return fetchSiswaById(id);
}

/** Hapus siswa (nilai & hasil klaster ikut terhapus via ON DELETE CASCADE). */
export async function deleteSiswaById(id: string): Promise<boolean> {
  const supabase = db();

  const { data: existing, error: findError } = await supabase
    .from('siswa')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (findError) {
    throw new Error(`Gagal memeriksa data siswa: ${findError.message}`);
  }
  if (!existing) return false;

  const { error } = await supabase.from('siswa').delete().eq('id', id);
  if (error) {
    throw new Error(`Gagal menghapus data siswa: ${error.message}`);
  }
  return true;
}

/** Seluruh record nilai (join siswa + mapel) untuk kebutuhan re-klasterisasi. */
async function fetchAllRecords(): Promise<{
  records: RawNilaiRecord[];
  siswaIdMap: Map<string, string>;
}> {
  const supabase = db();
  const { data, error } = await supabase
    .from('nilai_akademik')
    .select(
      'siswa_id, semester, nilai_harian, nilai_sts, nilai_asas, siswa(nis, nama_lengkap, kelas), mata_pelajaran(kode_mapel, nama_mapel)'
    );

  if (error) {
    throw new Error(`Gagal membaca data nilai untuk klasterisasi: ${error.message}`);
  }

  const records: RawNilaiRecord[] = [];
  const siswaIdMap = new Map<string, string>();

  (data as any[] | null)?.forEach((row) => {
    const siswa = firstOf<any>(row.siswa);
    const mapel = firstOf<any>(row.mata_pelajaran);
    if (!siswa || !mapel) return;

    const harian = Number(row.nilai_harian) || 0;
    const sts = Number(row.nilai_sts) || 0;
    const asas = Number(row.nilai_asas) || 0;

    siswaIdMap.set(siswa.nis, row.siswa_id);
    records.push({
      nis: siswa.nis,
      nama_lengkap: siswa.nama_lengkap,
      kelas: siswa.kelas,
      kode_mapel: mapel.kode_mapel,
      nama_mapel: mapel.nama_mapel,
      nilai_harian: harian,
      nilai_sts: sts,
      nilai_asas: asas,
      semester: Number(row.semester) || 1,
      nilai_akhir: calculateNilaiAkhir(harian, sts, asas),
    });
  });

  return { records, siswaIdMap };
}

/** Periode analisis terakhir yang tersimpan (agar dashboard tidak terpecah). */
async function getLatestPeriode(): Promise<string | null> {
  const supabase = db();
  const { data, error } = await supabase
    .from('hasil_clustering')
    .select('periode_analisis')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return null;
  return data?.periode_analisis ?? null;
}

/**
 * Jalankan ulang K-Means + Silhouette untuk SELURUH data yang ada,
 * lalu simpan ke `hasil_clustering` (delete-then-insert per periode).
 * Dilewati bila jumlah siswa unik < 3 (k=3 tidak mungkin).
 */
export async function recomputeClustering(): Promise<ClusteringRunSummary> {
  const supabase = db();
  const { records, siswaIdMap } = await fetchAllRecords();
  const uniqueNis = new Set(records.map((r) => r.nis));

  if (uniqueNis.size < 3) {
    // Tidak ada hasil valid → bersihkan cache lama agar tidak menampilkan label basi.
    const { error } = await supabase
      .from('hasil_clustering')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) {
      console.error('[api/v1] gagal membersihkan hasil_clustering:', error.message);
    }

    return {
      executed: false,
      total_students: uniqueNis.size,
      note: 'Klasterisasi dilewati: minimal butuh 3 siswa unik untuk k=3.',
    };
  }

  const periode = await getLatestPeriode();
  const result = processClustering(records, {
    mode: '3D',
    ...(periode ? { periode } : {}),
  });

  await cacheClusteringResult(result, siswaIdMap);

  return {
    executed: true,
    total_students: result.totalStudents,
    k: result.k,
    silhouette_avg: result.silhouetteAvg,
    periode_analisis: result.periodeAnalisis,
    clusters: result.clusters.map((c) => ({
      label: c.label,
      count: c.count,
      percentage: c.percentage,
    })),
  };
}
