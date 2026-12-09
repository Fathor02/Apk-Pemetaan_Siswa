import 'server-only';

import { euclideanDistance } from './kmeans';

export interface SilhouetteSample {
  a: number; // Jarak rata-rata intra-klaster
  b: number; // Jarak rata-rata terdekat inter-klaster
  s: number; // Silhouette coefficient sample [-1, 1]
}

export interface SilhouetteOutput {
  samples: SilhouetteSample[];
  average: number;
  interpretation: {
    status: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Buruk';
    description: string;
    color: string;
  };
}

export function computeSilhouette(points: number[][], labels: number[]): SilhouetteOutput {
  const n = points.length;

  // Defensive guard: k=3 butuh minimal 3 titik. Kembalikan nilai nol yang
  // valid daripada membiarkan pembagian dengan 0 / akses indeks di luar rentang.
  if (n < 3) {
    return {
      samples: points.map(() => ({ a: 0, b: 0, s: 0 })),
      average: 0,
      interpretation: {
        status: 'Buruk',
        description: 'Data kurang dari 3 titik, koefisien tidak dapat dievaluasi (minimal k=3).',
        color: '#ef4444',
      },
    };
  }

  if (labels.length !== n) {
    throw new Error(
      `Jumlah label (${labels.length}) tidak sama dengan jumlah titik (${n}).`
    );
  }

  // Kelompokkan indeks per klaster
  const clusterMembers: Record<number, number[]> = {};
  for (let i = 0; i < n; i++) {
    const l = labels[i];
    if (!clusterMembers[l]) clusterMembers[l] = [];
    clusterMembers[l].push(i);
  }

  const clusterKeys = Object.keys(clusterMembers).map(Number);
  const samples: SilhouetteSample[] = [];

  for (let i = 0; i < n; i++) {
    const myCluster = labels[i];
    const sameClusterMembers = clusterMembers[myCluster];

    // 1. Hitung a(i): rata-rata jarak ke anggota klaster yang sama
    let a = 0;
    if (sameClusterMembers.length > 1) {
      let sumSame = 0;
      for (const otherIdx of sameClusterMembers) {
        if (otherIdx !== i) {
          sumSame += euclideanDistance(points[i], points[otherIdx]);
        }
      }
      a = sumSame / (sameClusterMembers.length - 1);
    } else {
      a = 0;
    }

    // 2. Hitung b(i): rata-rata jarak ke klaster tetangga terdekat
    let b = Infinity;
    for (const otherCls of clusterKeys) {
      if (otherCls === myCluster) continue;
      const otherMembers = clusterMembers[otherCls];
      if (!otherMembers || otherMembers.length === 0) continue;

      let sumOther = 0;
      for (const otherIdx of otherMembers) {
        sumOther += euclideanDistance(points[i], points[otherIdx]);
      }
      const avgDist = sumOther / otherMembers.length;
      if (avgDist < b) {
        b = avgDist;
      }
    }

    if (b === Infinity) {
      b = 0;
    }

    // 3. Hitung s(i)
    // Bila max(a, b) === 0 (misal semua nilai siswa identik), pembagian akan
    // menghasilkan NaN. Karena s(i) didefinisikan 0 pada kasus tersebut,
    // biarkan nilai awal 0 dan lewati pembagian secara eksplisit.
    let s = 0;
    const maxAB = Math.max(a, b);
    if (maxAB > 0) {
      s = (b - a) / maxAB;
      if (!Number.isFinite(s)) s = 0;
      s = Math.max(-1, Math.min(1, s)); // koefisien Silhouette harus di [-1, 1]
    }

    samples.push({ a, b, s });
  }

  const totalS = samples.reduce((acc, curr) => acc + curr.s, 0);
  const averageRaw = totalS / n;
  const average = Number.isFinite(averageRaw)
    ? Math.max(-1, Math.min(1, averageRaw))
    : 0;

  // Interpretasi Standar (Kaufman & Rousseeuw)
  let status: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Buruk' = 'Baik';
  let description = '';
  let color = '#10b981';

  if (average > 0.5) {
    status = 'Sangat Baik';
    description = 'Struktur klaster sangat kuat dan pemisahan kelompok sangat jelas antar kelompok nilai.';
    color = '#10b981'; // green
  } else if (average > 0.35) {
    status = 'Baik';
    description = 'Struktur klaster terbentuk baik dan memiliki pemisahan yang wajar antar kategori.';
    color = '#3b82f6'; // blue
  } else if (average > 0.2) {
    status = 'Cukup';
    description = 'Struktur klaster cukup, terdapat sedikit tumpang tindih pada perbatasan nilai.';
    color = '#f59e0b'; // amber
  } else {
    status = 'Buruk';
    description = 'Struktur klaster lemah / tumpang tindih tinggi. Pemisahan kelompok kurang optimal.';
    color = '#ef4444'; // red
  }

  return {
    samples,
    average,
    interpretation: { status, description, color },
  };
}
