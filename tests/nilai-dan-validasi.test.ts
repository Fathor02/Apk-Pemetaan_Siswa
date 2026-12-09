import { describe, expect, it } from 'vitest';

import { calculateNilaiAkhir, validateAndMapRow } from '../src/lib/parser';
import { validateNilaiList } from '../src/lib/apiValidation';
import type { ApiFieldError } from '../src/lib/apiResponse';

/** Baris CSV representing satu mata pelajaran. */
function makeRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nis: 'NIS-TEST-001',
    nama_lengkap: 'Siswa Uji',
    kelas: 'X-1',
    kode_mapel: 'MTK',
    nama_mapel: 'Matematika',
    nilai_harian: 80,
    nilai_sts: 90,
    nilai_asas: 100,
    semester: 1,
    ...overrides,
  };
}

describe('calculateNilaiAkhir — bobot 30% Harian, 30% STS, 40% ASAS', () => {
  it('memberi bobot 30 pada Nilai Harian', () => {
    expect(calculateNilaiAkhir(100, 0, 0)).toBe(30);
  });

  it('memberi bobot 30 pada STS', () => {
    expect(calculateNilaiAkhir(0, 100, 0)).toBe(30);
  });

  it('memberi bobot 40 pada ASAS (bobot terbesar)', () => {
    expect(calculateNilaiAkhir(0, 0, 100)).toBe(40);
  });

  it('menghitung kombinasi nilai secara benar', () => {
    // 0.3*80 + 0.3*90 + 0.4*100 = 24 + 27 + 40 = 91
    expect(calculateNilaiAkhir(80, 90, 100)).toBe(91);
  });

  it('membulatkan hasil sampai 2 desimal', () => {
    // 0.3*33.33 + 0.3*33.33 + 0.4*33.34 = 33.334 -> 33.33
    expect(calculateNilaiAkhir(33.33, 33.33, 33.34)).toBe(33.33);
  });
});

describe('validateAndMapRow — rentang nilai 0 sampai 100', () => {
  const fields = ['nilai_harian', 'nilai_sts', 'nilai_asas'] as const;

  for (const field of fields) {
    describe(field, () => {
      it.each([85, 0, 100])('menerima nilai %i', (value) => {
        const row = validateAndMapRow(makeRow({ [field]: value }), 0);
        expect(row[field]).toBe(value);
      });

      it.each([-10, 105])('menolak nilai %i', (value) => {
        expect(() => validateAndMapRow(makeRow({ [field]: value }), 0)).toThrow(
          /harus berada di antara 0 - 100/
        );
      });
    });
  }

  it('menerima alias lama uts/uas hasil rename STS/ASAS', () => {
    const row = validateAndMapRow(
      makeRow({ nilai_sts: undefined, nilai_asas: undefined, uts: 70, uas: 80 }),
      0
    );
    expect(row.nilai_sts).toBe(70);
    expect(row.nilai_asas).toBe(80);
  });
});

describe('validateNilaiList — validasi API v1', () => {
  const baseItem = {
    kode_mapel: 'MTK',
    nama_mapel: 'Matematika',
    nilai_harian: 85,
    nilai_sts: 0,
    nilai_asas: 100,
  };

  it('menerima nilai normal dan batas 0/100 tanpa error', () => {
    const errors: ApiFieldError[] = [];
    const items = validateNilaiList([baseItem], errors);

    expect(errors).toHaveLength(0);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      nilai_harian: 85,
      nilai_sts: 0,
      nilai_asas: 100,
    });
  });

  it('menolak -10 dan 105 pada field yang berbeda', () => {
    const errors: ApiFieldError[] = [];
    validateNilaiList(
      [{ ...baseItem, nilai_harian: -10, nilai_sts: 105, nilai_asas: 50 }],
      errors
    );

    const fields = errors.map((error) => error.field);
    expect(fields).toContain('nilai[0].nilai_harian');
    expect(fields).toContain('nilai[0].nilai_sts');
    expect(fields).not.toContain('nilai[0].nilai_asas');
    expect(errors.every((error) => /0 sampai 100/.test(error.message))).toBe(true);
  });
});
