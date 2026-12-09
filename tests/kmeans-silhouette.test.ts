import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RawNilaiRecord } from '../src/types';
import { calculateNilaiAkhir } from '../src/lib/parser';
import { processClustering, processClusteringSafe } from '../src/lib/clusterEngine';
import {
  computeNilaiAkhirCentroid,
  rankClustersByNilaiAkhir,
  runKMeansStable,
} from '../src/lib/kmeans';
import { computeSilhouette } from '../src/lib/silhouette';

function makeRecord(
  nis: string,
  nilai_harian: number,
  nilai_sts: number,
  nilai_asas: number
): RawNilaiRecord {
  return {
    nis,
    nama_lengkap: `Siswa ${nis}`,
    kelas: 'X-1',
    kode_mapel: 'MTK',
    nama_mapel: 'Matematika',
    nilai_harian,
    nilai_sts,
    nilai_asas,
    semester: 1,
    nilai_akhir: calculateNilaiAkhir(nilai_harian, nilai_sts, nilai_asas),
  };
}

/** Tiga kelompok nilai yang terpisah jelas (3 siswa per kelompok). */
const NILAI_GROUP: Array<[number, number, number]> = [
  [95, 95, 95], [92, 94, 93], [90, 92, 91],
  [75, 75, 75], [72, 74, 73], [78, 76, 77],
  [55, 55, 55], [52, 54, 53], [58, 56, 57],
];

const RECORDS = NILAI_GROUP.map(([harian, sts, asas], index) =>
  makeRecord(`NIS-${index + 1}`, harian, sts, asas)
);

const CATEGORY_RANK = { Tinggi: 3, Sedang: 2, Rendah: 1 } as const;

beforeEach(() => {
  // K-Means++ memakai Math.random. Nilai tetap membuat pengujian deterministik.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('K-Means + Silhouette (k=3)', () => {
  it('memberi urutan label klaster Tinggi, Sedang, Rendah', () => {
    const result = processClustering(RECORDS, { mode: '3D' });
    expect(result.clusters.map((cluster) => cluster.label)).toEqual([
      'Tinggi',
      'Sedang',
      'Rendah',
    ]);
  });

  it('menjaga urutan tersebut konsisten antar dua kali proses', () => {
    const first = processClustering(RECORDS, { mode: '3D' });
    const second = processClustering(RECORDS, { mode: '3D' });

    expect(second.clusters.map((c) => c.label)).toEqual(
      first.clusters.map((c) => c.label)
    );
    expect(
      second.students.map((s) => [s.nis, s.clusterLabel])
    ).toEqual(first.students.map((s) => [s.nis, s.clusterLabel]));
  });

  it('mengurutkan nilai akhir centroid secara menurun', () => {
    const result = processClustering(RECORDS, { mode: '3D' });
    const scores = result.clusters.map((cluster) =>
      computeNilaiAkhirCentroid(cluster.centroid)
    );

    expect(scores[0]).toBeGreaterThanOrEqual(scores[1]);
    expect(scores[1]).toBeGreaterThanOrEqual(scores[2]);
  });

  it('mengurutkan siswa: Tinggi dulu, lalu Sedang, lalu Rendah', () => {
    const result = processClustering(RECORDS, { mode: '3D' });
    const ranks = result.students.map((student) => CATEGORY_RANK[student.clusterLabel]);

    expect(ranks.every((rank, index) => index === 0 || ranks[index - 1] >= rank)).toBe(true);
  });

  it('menghasilkan skor Silhouette yang finite dan berada di [-1, 1]', () => {
    const result = processClustering(RECORDS, { mode: '3D' });

    expect(Number.isFinite(result.silhouetteAvg)).toBe(true);
    expect(result.silhouetteAvg).toBeGreaterThanOrEqual(-1);
    expect(result.silhouetteAvg).toBeLessThanOrEqual(1);
    result.students.forEach((student) => {
      expect(Number.isFinite(student.s)).toBe(true);
      expect(student.s).toBeGreaterThanOrEqual(-1);
      expect(student.s).toBeLessThanOrEqual(1);
    });
  });

  it('memetakan centroid tertinggi ke Tinggi (rank deterministik)', () => {
    const ranked = rankClustersByNilaiAkhir([
      [60, 60, 60],
      [90, 90, 90],
      [75, 75, 75],
    ]);

    expect(ranked.clusterToCategory).toEqual({
      0: 'Rendah',
      1: 'Tinggi',
      2: 'Sedang',
    });
  });
});

describe('Edge case: seluruh nilai identik', () => {
  const IDENTICAL = Array.from({ length: 6 }, (_, index) =>
    makeRecord(`NIS-SAME-${index + 1}`, 80, 80, 80)
  );

  it('mengembalikan skor 0, bukan NaN', () => {
    const result = processClustering(IDENTICAL, { mode: '3D' });

    expect(Number.isFinite(result.silhouetteAvg)).toBe(true);
    expect(result.silhouetteAvg).toBe(0);
    result.students.forEach((student) => {
      expect(Number.isFinite(student.s)).toBe(true);
      expect(student.s).toBe(0);
    });
  });

  it('computeSilhouette aman untuk titik identik dengan label berbeda', () => {
    const points = IDENTICAL.map((record) => [record.nilai_harian, record.nilai_sts, record.nilai_asas]);
    const output = computeSilhouette(points, [0, 1, 2, 0, 1, 2]);

    expect(output.average).toBe(0);
    expect(output.samples.every((sample) => sample.s === 0)).toBe(true);
    expect(output.samples.every((sample) => Number.isFinite(sample.s))).toBe(true);
  });
});

describe('Edge case: jumlah siswa kurang dari 3', () => {
  const TWO_RECORDS = RECORDS.slice(0, 2);

  it('processClusteringSafe mengembalikan null tanpa error', () => {
    expect(processClusteringSafe(TWO_RECORDS)).toBeNull();
    expect(processClusteringSafe([])).toBeNull();
  });

  it('processClustering tetap memberi error deskriptif', () => {
    expect(() => processClustering(TWO_RECORDS)).toThrow(/Minimal butuh 3 siswa/);
  });

  it('computeSilhouette mengembalikan nol untuk 2 titik', () => {
    const output = computeSilhouette([[80, 80, 80], [90, 90, 90]], [0, 1]);

    expect(output.average).toBe(0);
    expect(output.samples.every((sample) => sample.s === 0)).toBe(true);
  });

  it('runKMeansStable menolak input kosong / kurang dari k dengan jelas', () => {
    expect(() => runKMeansStable([], 3)).toThrow(/Data titik kosong/);
    expect(() => runKMeansStable([[80, 80, 80]], 3)).toThrow(
      /Data tidak mencukupi untuk k=3/
    );
  });

  it('runKMeansStable menolak nilai bukan angka', () => {
    expect(() =>
      runKMeansStable([[80, 80, 80], [Number.NaN, 80, 80], [70, 70, 70]], 3)
    ).toThrow(/bukan angka valid/);
  });
});
