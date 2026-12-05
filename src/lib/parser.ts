import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { RawNilaiRecord, SiswaAggregated } from '@/types';

export function calculateNilaiAkhir(harian: number, sts: number, asas: number): number {
  const result = (0.3 * harian) + (0.3 * sts) + (0.4 * asas);
  return Math.round(result * 100) / 100;
}

function normalizeHeaderKey(key: string): string {
  return key.toLowerCase().trim().replace(/[\s\-_]+/g, '_');
}

export function validateAndMapRow(row: Record<string, any>, rowIndex: number): RawNilaiRecord {
  const normalized: Record<string, any> = {};
  for (const [key, value] of Object.entries(row)) {
    normalized[normalizeHeaderKey(key)] = value;
  }

  const nis = String(normalized.nis || '').trim();
  const nama_lengkap = String(normalized.nama_lengkap || normalized.nama || '').trim();
  const kelas = String(normalized.kelas || '').trim();
  const kode_mapel = String(normalized.kode_mapel || normalized.kodemapel || '').trim();
  const nama_mapel = String(normalized.nama_mapel || normalized.mapel || '').trim();

  const harianRaw = normalized.nilai_harian ?? normalized.harian;
  // STS  = Sumatif Tengah Semester (sebelumnya UTS)
  // ASAS = Asesmen Sumatif Akhir Semester (sebelumnya UAS)
  // Nama lama tetap diterima sebagai alias agar berkas CSV/XLSX lama masih bisa diunggah.
  const stsRaw = normalized.nilai_sts ?? normalized.nilai_uts ?? normalized.sts ?? normalized.uts;
  const asasRaw = normalized.nilai_asas ?? normalized.nilai_uas ?? normalized.asas ?? normalized.uas;
  const semesterRaw = normalized.semester ?? 1;

  if (!nis) {
    throw new Error(`Baris ke-${rowIndex + 1}: Kolom 'nis' tidak boleh kosong.`);
  }
  if (!nama_lengkap) {
    throw new Error(`Baris ke-${rowIndex + 1}: Kolom 'nama_lengkap' tidak boleh kosong (NIS: ${nis}).`);
  }
  if (!kelas) {
    throw new Error(`Baris ke-${rowIndex + 1}: Kolom 'kelas' tidak boleh kosong (Siswa: ${nama_lengkap}).`);
  }
  if (!kode_mapel) {
    throw new Error(`Baris ke-${rowIndex + 1}: Kolom 'kode_mapel' tidak boleh kosong.`);
  }
  if (!nama_mapel) {
    throw new Error(`Baris ke-${rowIndex + 1}: Kolom 'nama_mapel' tidak boleh kosong.`);
  }

  const nilai_harian = parseFloat(String(harianRaw).replace(',', '.'));
  const nilai_sts = parseFloat(String(stsRaw).replace(',', '.'));
  const nilai_asas = parseFloat(String(asasRaw).replace(',', '.'));
  const semester = parseInt(String(semesterRaw), 10) || 1;

  if (isNaN(nilai_harian) || nilai_harian < 0 || nilai_harian > 100) {
    throw new Error(`Baris ke-${rowIndex + 1}: Nilai Harian (${harianRaw}) harus berada di antara 0 - 100.`);
  }
  if (isNaN(nilai_sts) || nilai_sts < 0 || nilai_sts > 100) {
    throw new Error(`Baris ke-${rowIndex + 1}: Nilai STS (${stsRaw}) harus berada di antara 0 - 100.`);
  }
  if (isNaN(nilai_asas) || nilai_asas < 0 || nilai_asas > 100) {
    throw new Error(`Baris ke-${rowIndex + 1}: Nilai ASAS (${asasRaw}) harus berada di antara 0 - 100.`);
  }

  const nilai_akhir = calculateNilaiAkhir(nilai_harian, nilai_sts, nilai_asas);

  return {
    nis,
    nama_lengkap,
    kelas,
    kode_mapel,
    nama_mapel,
    nilai_harian,
    nilai_sts,
    nilai_asas,
    semester,
    nilai_akhir,
  };
}

export function parseCSVString(csvContent: string): RawNilaiRecord[] {
  const result = Papa.parse<Record<string, any>>(csvContent, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
  });

  if (result.errors && result.errors.length > 0) {
    const firstErr = result.errors[0];
    throw new Error(`Format CSV tidak valid: ${firstErr.message} (Baris ${firstErr.row ?? '?'})`);
  }

  if (!result.data || result.data.length === 0) {
    throw new Error('Berkas CSV tidak berisi data.');
  }

  return result.data.map((row, idx) => validateAndMapRow(row, idx));
}

export function parseExcelBuffer(buffer: ArrayBuffer): RawNilaiRecord[] {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Berkas Excel tidak memiliki sheet yang dapat dibaca.');
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rawData: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, {
    defval: '',
    raw: false,
  });

  if (!rawData || rawData.length === 0) {
    throw new Error('Sheet Excel pertama tidak memiliki baris data.');
  }

  return rawData.map((row, idx) => validateAndMapRow(row, idx));
}

export function aggregateBySiswa(records: RawNilaiRecord[]): SiswaAggregated[] {
  const grouped: Record<string, RawNilaiRecord[]> = {};

  for (const r of records) {
    if (!grouped[r.nis]) {
      grouped[r.nis] = [];
    }
    grouped[r.nis].push(r);
  }

  return Object.values(grouped).map(group => {
    const first = group[0];
    const n = group.length;
    const sumHarian = group.reduce((acc, c) => acc + c.nilai_harian, 0);
    const sumSTS = group.reduce((acc, c) => acc + c.nilai_sts, 0);
    const sumASAS = group.reduce((acc, c) => acc + c.nilai_asas, 0);
    const sumAkhir = group.reduce((acc, c) => acc + c.nilai_akhir, 0);

    return {
      nis: first.nis,
      nama_lengkap: first.nama_lengkap,
      kelas: first.kelas,
      nilai_harian_avg: Math.round((sumHarian / n) * 100) / 100,
      nilai_sts_avg: Math.round((sumSTS / n) * 100) / 100,
      nilai_asas_avg: Math.round((sumASAS / n) * 100) / 100,
      nilai_akhir_avg: Math.round((sumAkhir / n) * 100) / 100,
      mapel_count: n,
      records: group,
    };
  });
}
