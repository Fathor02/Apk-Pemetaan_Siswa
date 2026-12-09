import { ApiFieldError } from './apiResponse';

/**
 * Validasi input API v1 (tanpa library tambahan).
 * Semua angka divalidasi ke rentang 0-100 sesuai CHECK constraint pada
 * tabel `nilai_akademik`, lalu dibulatkan 2 desimal.
 */

export interface ValidatedNilaiItem {
  kode_mapel: string;
  nama_mapel: string;
  nilai_harian: number;
  nilai_sts: number;
  nilai_asas: number;
  semester: number;
}

export interface ValidatedSiswaCreate {
  nis: string;
  nama_lengkap: string;
  kelas: string;
  nilai: ValidatedNilaiItem[];
}

export interface ValidatedSiswaUpdate {
  nama_lengkap?: string;
  kelas?: string;
  nilai?: ValidatedNilaiItem[];
}

const MAX_NILAI_ITEMS = 50;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Terima number atau string numerik ("90", "90,5"). Selain itu dianggap null. */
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

function validateRequiredString(
  value: unknown,
  field: string,
  errors: ApiFieldError[]
): string | null {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push({
      field,
      message: `Field '${field}' wajib diisi dengan teks.`,
      received: value,
    });
    return null;
  }
  return value.trim();
}

function validateScore(
  value: unknown,
  field: string,
  errors: ApiFieldError[]
): number | null {
  const num = toNumber(value);
  if (num === null || num < 0 || num > 100) {
    errors.push({
      field,
      message: 'Harus berupa angka antara 0 sampai 100.',
      received: value,
    });
    return null;
  }
  return round2(num);
}

function validateSemester(
  value: unknown,
  index: number,
  errors: ApiFieldError[]
): number {
  if (value === undefined || value === null || value === '') return 1;
  const num = toNumber(value);
  if (num === null || !Number.isInteger(num) || num < 1 || num > 14) {
    errors.push({
      field: `nilai[${index}].semester`,
      message: 'Semester harus bilangan bulat antara 1 sampai 14.',
      received: value,
    });
    return 1;
  }
  return num;
}

/** Validasi array `nilai` (satu item = satu mata pelajaran). */
export function validateNilaiList(
  value: unknown,
  errors: ApiFieldError[]
): ValidatedNilaiItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push({
      field: 'nilai',
      message: "Field 'nilai' wajib berupa array berisi minimal satu mata pelajaran.",
      received: value,
    });
    return [];
  }

  if (value.length > MAX_NILAI_ITEMS) {
    errors.push({
      field: 'nilai',
      message: `Maksimal ${MAX_NILAI_ITEMS} mata pelajaran per request.`,
      received: value.length,
    });
    return [];
  }

  const items: ValidatedNilaiItem[] = [];
  const seenKode = new Set<string>();

  value.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push({
        field: `nilai[${index}]`,
        message: 'Setiap item nilai harus berupa objek.',
        received: raw,
      });
      return;
    }

    const row = raw as Record<string, unknown>;
    const kode_mapel = validateRequiredString(
      row.kode_mapel,
      `nilai[${index}].kode_mapel`,
      errors
    );
    const nama_mapel = validateRequiredString(
      row.nama_mapel,
      `nilai[${index}].nama_mapel`,
      errors
    );
    const nilai_harian = validateScore(
      row.nilai_harian,
      `nilai[${index}].nilai_harian`,
      errors
    );
    const nilai_sts = validateScore(row.nilai_sts, `nilai[${index}].nilai_sts`, errors);
    const nilai_asas = validateScore(
      row.nilai_asas,
      `nilai[${index}].nilai_asas`,
      errors
    );
    const semester = validateSemester(row.semester, index, errors);

    if (kode_mapel) {
      if (seenKode.has(kode_mapel)) {
        errors.push({
          field: `nilai[${index}].kode_mapel`,
          message: `Kode mapel '${kode_mapel}' duplikat dalam satu request.`,
          received: kode_mapel,
        });
      }
      seenKode.add(kode_mapel);
    }

    if (
      kode_mapel &&
      nama_mapel &&
      nilai_harian !== null &&
      nilai_sts !== null &&
      nilai_asas !== null
    ) {
      items.push({
        kode_mapel,
        nama_mapel,
        nilai_harian,
        nilai_sts,
        nilai_asas,
        semester,
      });
    }
  });

  return items;
}

export function validateCreateSiswa(body: Record<string, unknown>): {
  data: ValidatedSiswaCreate | null;
  errors: ApiFieldError[];
} {
  const errors: ApiFieldError[] = [];
  const nis = validateRequiredString(body.nis, 'nis', errors);
  const nama_lengkap = validateRequiredString(body.nama_lengkap, 'nama_lengkap', errors);
  const kelas = validateRequiredString(body.kelas, 'kelas', errors);
  const nilai = validateNilaiList(body.nilai, errors);

  if (errors.length > 0 || !nis || !nama_lengkap || !kelas) {
    return { data: null, errors };
  }

  return { data: { nis, nama_lengkap, kelas, nilai }, errors: [] };
}

export function validateUpdateSiswa(body: Record<string, unknown>): {
  data: ValidatedSiswaUpdate | null;
  errors: ApiFieldError[];
} {
  const errors: ApiFieldError[] = [];
  const data: ValidatedSiswaUpdate = {};

  if (Object.prototype.hasOwnProperty.call(body, 'nis')) {
    errors.push({
      field: 'nis',
      message: "Field 'nis' tidak dapat diubah melalui PUT. Hapus lalu buat ulang data bila perlu.",
      received: body.nis,
    });
  }

  if (Object.prototype.hasOwnProperty.call(body, 'nama_lengkap')) {
    const nama = validateRequiredString(body.nama_lengkap, 'nama_lengkap', errors);
    if (nama) data.nama_lengkap = nama;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'kelas')) {
    const kelas = validateRequiredString(body.kelas, 'kelas', errors);
    if (kelas) data.kelas = kelas;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'nilai')) {
    const nilai = validateNilaiList(body.nilai, errors);
    if (nilai.length > 0) data.nilai = nilai;
  }

  const hasField =
    data.nama_lengkap !== undefined ||
    data.kelas !== undefined ||
    data.nilai !== undefined;

  if (errors.length === 0 && !hasField) {
    errors.push({
      field: 'body',
      message: "Tidak ada field yang diperbarui. Kirim minimal satu dari 'nama_lengkap', 'kelas', atau 'nilai'.",
    });
  }

  if (errors.length > 0) {
    return { data: null, errors };
  }

  return { data, errors: [] };
}

export interface PaginationInput {
  page: number;
  limit: number;
  errors: ApiFieldError[];
}

/** page default 1, limit default 10, limit dibatasi maksimal 100. */
export function parsePagination(searchParams: URLSearchParams): PaginationInput {
  const errors: ApiFieldError[] = [];
  let page = 1;
  let limit = 10;

  const rawPage = searchParams.get('page');
  if (rawPage !== null && rawPage.trim() !== '') {
    if (!/^\d+$/.test(rawPage.trim()) || Number(rawPage) < 1) {
      errors.push({
        field: 'page',
        message: 'Parameter page harus bilangan bulat minimal 1.',
        received: rawPage,
      });
    } else {
      page = Number(rawPage);
    }
  }

  const rawLimit = searchParams.get('limit');
  if (rawLimit !== null && rawLimit.trim() !== '') {
    if (!/^\d+$/.test(rawLimit.trim()) || Number(rawLimit) < 1) {
      errors.push({
        field: 'limit',
        message: 'Parameter limit harus bilangan bulat minimal 1.',
        received: rawLimit,
      });
    } else {
      limit = Math.min(Number(rawLimit), 100);
    }
  }

  return { page, limit, errors };
}
