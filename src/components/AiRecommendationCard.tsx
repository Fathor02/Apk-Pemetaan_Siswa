'use client';

import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AiRekomendasiResponse,
  AiStatistikPayload,
  ClusteringResult,
} from '@/types';
import {
  Sparkles,
  Loader2,
  FileText,
  TrendingUp,
  Users,
  HeartHandshake,
  ShieldAlert,
  ShieldCheck,
  Copy,
  Printer,
  AlertTriangle,
  Bot,
} from 'lucide-react';

interface AiRecommendationCardProps {
  result: ClusteringResult | null;
}

function buildStatistik(result: ClusteringResult): AiStatistikPayload {
  // Hitung langsung dari daftar siswa agar total selalu konsisten
  // dengan jumlah anggota tiap klaster (ditolak server bila tidak cocok).
  const countByLabel = (label: 'Tinggi' | 'Sedang' | 'Rendah') =>
    result.students.filter((student) => student.clusterLabel === label).length;

  const average =
    result.students.length > 0
      ? result.students.reduce((sum, student) => sum + student.nilai_akhir, 0) /
        result.students.length
      : 0;

  return {
    total_siswa: result.students.length,
    jumlah_tinggi: countByLabel('Tinggi'),
    jumlah_sedang: countByLabel('Sedang'),
    jumlah_rendah: countByLabel('Rendah'),
    rata_rata_nilai: Math.round(average * 100) / 100,
    skor_silhouette: result.silhouetteAvg,
  };
}

/** Penjelasan fallback yang spesifik, sesuai alasan dari server. */
function fallbackDescription(
  reason: AiRekomendasiResponse['meta']['fallback_reason']
): string {
  const suffix =
    'Rekomendasi disusun dari aturan statis dan tetap perlu ditinjau guru.';

  switch (reason) {
    case 'missing_api_key':
      return `Kunci Gemini belum diatur di server. ${suffix}`;
    case 'http_error':
      return `Model Gemini tidak tersedia atau menolak permintaan (periksa GEMINI_MODEL). ${suffix}`;
    case 'timeout':
      return `Permintaan ke Gemini melebihi batas waktu 8 detik. ${suffix}`;
    case 'network_error':
    case 'retries_exhausted':
      return `Gangguan koneksi ke layanan AI setelah beberapa percobaan. ${suffix}`;
    case 'invalid_json':
    case 'empty_response':
      return `Respons AI tidak dapat dibaca sebagai JSON yang valid. ${suffix}`;
    default:
      return `Layanan AI tidak tersedia saat ini. ${suffix}`;
  }
}

function buildCopyText(
  response: AiRekomendasiResponse,
  result: ClusteringResult,
  approvedAt: string | null
): string {
  const sumber =
    response.source === 'gemini' ? 'Gemini AI' : 'Mode Fallback Otomatis';

  return [
    'REKOMENDASI PEMBELAJARAN — EduCluster AI',
    `Periode analisis : ${result.periodeAnalisis}`,
    `Total siswa     : ${result.totalStudents}`,
    `Sumber analisis : ${sumber}`,
    `Status tinjauan : ${
      approvedAt ? `Disetujui guru pada ${approvedAt}` : 'Belum disetujui guru'
    }`,
    '',
    '1. RINGKASAN UMUM',
    response.data.ringkasan_umum,
    '',
    '2. REKOMENDASI KLASTER TINGGI',
    response.data.rekomendasi_tinggi,
    '',
    '3. REKOMENDASI KLASTER SEDANG',
    response.data.rekomendasi_sedang,
    '',
    '4. REKOMENDASI KLASTER RENDAH',
    response.data.rekomendasi_rendah,
    '',
    '5. CATATAN VALIDASI',
    response.data.catatan_validasi,
    '',
    'Catatan: rekomendasi ini dihasilkan otomatis dan wajib ditinjau guru sebelum digunakan.',
  ].join('\n');
}

export default function AiRecommendationCard({ result }: AiRecommendationCardProps) {
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AiRekomendasiResponse | null>(null);
  const [approved, setApproved] = useState(false);
  const [approvedAt, setApprovedAt] = useState<string | null>(null);

  const statistik = useMemo(
    () => (result ? buildStatistik(result) : null),
    [result]
  );

  const canAnalyze = Boolean(result) && (result?.students.length ?? 0) >= 3;

  const handleGenerate = async () => {
    if (!statistik || !result) return;

    setLoading(true);
    try {
      const res = await fetch('/api/ai/rekomendasi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(statistik),
      });

      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload || payload.status !== 'success') {
        const message =
          payload?.message ||
          (res.status === 429
            ? 'Terlalu banyak permintaan. Coba lagi beberapa saat lagi.'
            : 'Gagal membuat rekomendasi AI.');
        toast.error('Rekomendasi AI gagal dibuat', { description: message });
        return;
      }

      const data = payload as AiRekomendasiResponse;
      setResponse(data);
      setApproved(false);
      setApprovedAt(null);

      if (data.source === 'gemini') {
        toast.success('Rekomendasi berhasil dibuat oleh Gemini AI');
      } else {
        toast.info('Mode Fallback Otomatis', {
          description: fallbackDescription(data.meta.fallback_reason),
        });
      }
    } catch {
      toast.error('Tidak dapat menghubungi server', {
        description: 'Periksa koneksi Anda lalu coba lagi.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = (checked: boolean) => {
    setApproved(checked);
    setApprovedAt(
      checked
        ? new Date().toLocaleString('id-ID', {
            dateStyle: 'long',
            timeStyle: 'short',
          })
        : null
    );
  };

  const handleCopy = async () => {
    if (!response || !result || !approved) return;

    try {
      await navigator.clipboard.writeText(
        buildCopyText(response, result, approvedAt)
      );
      toast.success('Rekomendasi disalin ke clipboard');
    } catch {
      toast.error('Gagal menyalin', {
        description: 'Browser menolak akses clipboard. Salin manual dari kartu ini.',
      });
    }
  };

  const handlePrint = () => {
    if (!approved) return;
    window.print();
  };

  return (
    <section
      id="ai-rekomendasi-cetak"
      className="bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-3xl p-6 md:p-7 shadow-xl shadow-slate-900/5 space-y-5"
    >
      {/* Header cetak (hanya tampil saat print) */}
      <div className="hidden print:block border-b border-slate-300 pb-2 mb-3">
        <div className="text-base font-bold">Rekomendasi Pembelajaran Siswa</div>
        <div className="text-xs">
          EduCluster AI &bull; Periode: {result?.periodeAnalisis ?? '-'} &bull;
          Sumber: {response?.source === 'gemini' ? 'Gemini AI' : 'Mode Fallback Otomatis'}
        </div>
        <div className="text-xs">
          Status tinjauan:{' '}
          {approved ? `Disetujui guru pada ${approvedAt}` : 'Belum disetujui guru'}
        </div>
      </div>

      {/* Judul + tombol */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/20">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Rekomendasi Pembelajaran AI
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                <Bot className="w-3 h-3" />
                Gemini
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Analisis memakai statistik agregat saja: jumlah siswa per klaster,
              rata-rata Nilai Akhir, dan skor Silhouette. Nama dan NIS siswa
              tidak pernah dikirim ke layanan AI.
            </p>
          </div>
        </div>

        <div className="shrink-0 md:text-right">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={!canAnalyze || loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md shadow-indigo-500/20"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {loading
                ? 'Menganalisis…'
                : response
                  ? 'Buat Ulang Analisis'
                  : 'Buat Analisis & Rekomendasi AI'}
            </span>
          </button>
          {!canAnalyze && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 max-w-[220px] md:ml-auto">
              Olah data minimal 3 siswa terlebih dahulu agar rekomendasi dapat
              dibuat.
            </p>
          )}
        </div>
      </div>

      {/* Kondisi awal */}
      {!response && !loading && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-5 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Belum ada rekomendasi. Klik{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              Buat Analisis &amp; Rekomendasi AI
            </strong>{' '}
            untuk mendapatkan ringkasan kondisi kelas dan strategi pembelajaran
            per klaster.
          </p>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="space-y-2.5" aria-live="polite">
          <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
          <div className="h-3 w-full rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
          <div className="h-3 w-11/12 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
          <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
        </div>
      )}

      {/* Hasil */}
      {response && !loading && (
        <>
          <div className="flex flex-wrap items-center gap-2 no-print">
            {response.source === 'gemini' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <Sparkles className="w-3 h-3" />
                Dihasilkan oleh Gemini AI
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <ShieldAlert className="w-3 h-3" />
                Mode Fallback Otomatis
              </span>
            )}

            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {response.meta.attempts > 0
                ? `${response.meta.attempts} percobaan · ${response.meta.latency_ms} ms`
                : 'tanpa panggilan AI'}
              {response.model ? ` · ${response.model}` : ''}
            </span>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                <FileText className="w-3.5 h-3.5" />
                Ringkasan Umum
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-2">
                {response.data.ringkasan_umum}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Klaster Tinggi
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-2">
                  {response.data.rekomendasi_tinggi}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  <Users className="w-3.5 h-3.5" />
                  Klaster Sedang
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-2">
                  {response.data.rekomendasi_sedang}
                </p>
              </div>

              <div className="rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                  <HeartHandshake className="w-3.5 h-3.5" />
                  Klaster Rendah
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-2">
                  {response.data.rekomendasi_rendah}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                <AlertTriangle className="w-3.5 h-3.5" />
                Catatan Validasi
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-2">
                {response.data.catatan_validasi}
              </p>
            </div>
          </div>

          {/* Human-in-the-Loop */}
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              approved
                ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30'
            }`}
            id="ai-rekomendasi-persetujuan"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {approved ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                )}
                <span
                  className={`text-xs font-bold ${
                    approved
                      ? 'text-emerald-800 dark:text-emerald-200'
                      : 'text-amber-800 dark:text-amber-200'
                  }`}
                >
                  {approved ? 'Disetujui Guru' : 'Perlu Tinjauan Guru'}
                </span>
                {approved && approvedAt && (
                  <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                    · {approvedAt}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!approved}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={!approved}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={approved}
                onChange={(event) => handleApprove(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                Saya sudah meninjau rekomendasi ini dan menyetujuinya untuk
                digunakan. Tombol salin dan cetak aktif setelah disetujui.
              </span>
            </label>

            {!approved && (
              <p className="text-[11px] text-amber-800/90 dark:text-amber-300/85">
                Rekomendasi AI bersifat saran, bukan keputusan final. Sesuaikan
                dengan kondisi kelas sebelum dipakai dalam laporan resmi.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
