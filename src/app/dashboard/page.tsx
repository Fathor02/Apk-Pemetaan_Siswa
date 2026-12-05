'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { getLatestClusteringAction } from '../actions/clustering';
import { checkAdminAction } from '../actions/auth';
import { loadSessionResult } from '@/lib/sessionResult';
import { ClusteringResult } from '@/types';
import {
  GraduationCap,
  FolderUp,
  BrainCircuit,
  FileSpreadsheet,
  BookOpen,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Layers,
  Award,
  FlaskConical,
  AlertTriangle,
  Database,
  ShieldCheck,
  Download,
  Calculator,
  Printer,
  Compass,
  Zap,
  Info,
} from 'lucide-react';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Import Data Mentah',
    desc: 'Unggah berkas nilai siswa berformat .CSV atau .XLSX dengan 9 kolom standar akademik.',
    icon: FolderUp,
    accent: 'from-indigo-500 to-blue-600',
    tint: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  },
  {
    step: '02',
    title: 'Kalkulasi & Agregasi',
    desc: 'Hitung Nilai Akhir otomatis (30% Harian + 30% UTS + 40% UAS) lalu agregasi per siswa.',
    icon: Calculator,
    accent: 'from-violet-500 to-purple-600',
    tint: 'bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-300 border-violet-200 dark:border-violet-800',
  },
  {
    step: '03',
    title: 'K-Means Multi-Restart',
    desc: 'Eksekusi server-side dengan n_init ≥ 5 untuk meminimalkan WCSS & mengurutkan klaster k = 3.',
    icon: BrainCircuit,
    accent: 'from-fuchsia-500 to-pink-600',
    tint: 'bg-fuchsia-50 dark:bg-fuchsia-950/50 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800',
  },
  {
    step: '04',
    title: 'Validasi & Laporan',
    desc: 'Ukur kualitas pemisahan via Silhouette Coefficient (-1 s/d +1), cetak PDF & ekspor Excel.',
    icon: FileSpreadsheet,
    accent: 'from-emerald-500 to-teal-600',
    tint: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
];

const FEATURE_CARDS = [
  {
    title: 'Analisis 3D & 1D Fleksibel',
    desc: 'Dukung komputasi jarak Euclidean pada ruang matriks 3 dimensi [Harian, UTS, UAS] maupun 1 dimensi [Nilai Akhir].',
    icon: Layers,
    color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
  },
  {
    title: 'Uji Nilai k Optimal (2–5)',
    desc: 'Evaluasi kurva Elbow (WCSS) dan Silhouette rata-rata untuk membandingkan kelayakan jumlah klaster secara objektif.',
    icon: FlaskConical,
    color: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60',
  },
  {
    title: 'Deteksi Siswa Ambigu',
    desc: 'Identifikasi otomatis siswa dengan skor Silhouette s(i) < 0.2 di perbatasan klaster untuk perhatian wali kelas.',
    icon: AlertTriangle,
    color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
  },
  {
    title: 'Arsitektur Dual-Mode',
    desc: 'Berjalan instan tanpa login (pass-through session) atau aktifkan Mode Admin untuk penyimpanan permanen ke PostgreSQL Supabase.',
    icon: Database,
    color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
  },
  {
    title: 'Komputasi Aman di Server',
    desc: 'Seluruh algoritma K-Means & Silhouette dilindungi batas server-only dan dieksekusi melalui Next.js Server Actions.',
    icon: ShieldCheck,
    color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
  },
  {
    title: 'Ekspor Excel & Cetak Formal',
    desc: 'Unduh laporan klasterisasi siap olah (.xlsx) atau cetak dokumen resmi lengkap dengan kop sekolah & kolom tanda tangan.',
    icon: Printer,
    color: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60',
  },
];

const REQUIRED_COLUMNS = [
  { name: 'nis', desc: 'Nomor Induk Siswa (unik)' },
  { name: 'nama_lengkap', desc: 'Nama lengkap siswa' },
  { name: 'kelas', desc: 'Rombongan belajar / kelas' },
  { name: 'kode_mapel', desc: 'Kode mata pelajaran' },
  { name: 'nama_mapel', desc: 'Nama mata pelajaran' },
  { name: 'nilai_harian', desc: 'Skor harian (0–100)' },
  { name: 'nilai_uts', desc: 'Skor UTS (0–100)' },
  { name: 'nilai_uas', desc: 'Skor UAS (0–100)' },
  { name: 'semester', desc: 'Angka semester (mis. 1)' },
];

export default function DashboardInfoPage() {
  const [activeResult, setActiveResult] = useState<ClusteringResult | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isDbConnected, setIsDbConnected] = useState(false);

  useEffect(() => {
    const sessionData = loadSessionResult();
    if (sessionData) {
      setActiveResult(sessionData);
    }
    getLatestClusteringAction('latest')
      .then((res) => {
        setIsDbConnected(res.isDbConnected);
        if (!sessionData && res.success && res.data) {
          setActiveResult(res.data);
        }
      })
      .catch(() => {});

    checkAdminAction()
      .then((res) => setIsAdmin(res.isAdmin))
      .catch(() => setIsAdmin(false));
  }, []);

  const handleDownloadTemplate = () => {
    window.open('/api/clustering/sample', '_blank');
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      {/* Top Bar Header */}
      <div className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10 px-6 py-5">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                Dashboard Informasi
              </span>
              <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Pusat Informasi &amp; Panduan EduCluster AI
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Gambaran menyeluruh sistem pemetaan hasil belajar siswa berbasis K-Means Clustering &amp; Silhouette Coefficient.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 transition-all shadow-md shadow-indigo-500/20"
            >
              <FolderUp className="w-3.5 h-3.5" />
              <span>Import Data Nilai</span>
            </Link>
            <Link
              href="/analisis"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 transition-colors shadow-2xs"
            >
              <BrainCircuit className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Hasil Analisis K-Means</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* ======================================================== */}
        {/* 1. HERO OVERVIEW BANNER */}
        {/* ======================================================== */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-violet-950 text-white p-6 md:p-8 shadow-xl border border-indigo-800/40">
          {/* Decorative glow */}
          <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-indigo-500/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl" />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] font-semibold text-indigo-200">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Educational Data Mining Platform &middot; Userless &amp; Real-Time</span>
              </div>

              <h2 className="text-2xl md:text-3xl font-black tracking-tight leading-snug">
                Ubah Nilai Mentah Siswa Menjadi Pemetaan Prestasi yang Terukur &amp; Objektif
              </h2>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                <strong className="text-white">EduCluster AI</strong> membantu guru dan sekolah mengelompokkan capaian belajar siswa secara otomatis ke dalam kategori{' '}
                <span className="text-emerald-300 font-semibold">Tinggi</span>,{' '}
                <span className="text-amber-300 font-semibold">Sedang</span>, dan{' '}
                <span className="text-rose-300 font-semibold">Rendah</span> menggunakan algoritma{' '}
                <strong className="text-white">K-Means Clustering</strong> serta menguji kualitas pengelompokan melalui{' '}
                <strong className="text-white">Silhouette Coefficient</strong>.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white text-slate-900 hover:bg-indigo-50 transition-colors shadow-lg"
                >
                  <FolderUp className="w-4 h-4 text-indigo-600" />
                  <span>Mulai Unggah Berkas</span>
                </Link>
                <Link
                  href="/analisis"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-md transition-colors"
                >
                  <BrainCircuit className="w-4 h-4 text-indigo-300" />
                  <span>Buka Hasil K-Means</span>
                </Link>
                <Link
                  href="/edukasi"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-indigo-200 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Pelajari Rumus Matematika</span>
                </Link>
              </div>
            </div>

            {/* Right Column: Live System Specs Card */}
            <div className="lg:col-span-4 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                  Spesifikasi Mesin Analisis
                </span>
                <GraduationCap className="w-4 h-4 text-indigo-300" />
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Jumlah Klaster (k)</span>
                  <span className="font-mono font-bold text-white bg-white/10 px-2 py-0.5 rounded-md">k = 3 Kategori</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Stabilitas Inisialisasi</span>
                  <span className="font-mono font-bold text-emerald-300">K-Means++ (n_init &ge; 5)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Bobot Nilai Akhir</span>
                  <span className="font-mono font-bold text-indigo-200">30% H · 30% UTS · 40% UAS</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Mode Akses Saat Ini</span>
                  <span className={`font-bold px-2 py-0.5 rounded-md text-[11px] ${isAdmin ? 'bg-emerald-500/25 text-emerald-200' : 'bg-white/10 text-slate-200'}`}>
                    {isAdmin ? 'Admin (DB Aktif)' : 'Pengguna (Userless)'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Database PostgreSQL</span>
                  <span className={`font-bold text-[11px] ${isDbConnected ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {isDbConnected ? 'Supabase Terhubung' : 'In-Memory / Session'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ======================================================== */}
        {/* 2. ACTIVE ANALYSIS STATUS BANNER */}
        {/* ======================================================== */}
        {activeResult ? (
          <section className="bg-emerald-50/70 dark:bg-emerald-950/30 backdrop-blur-xl border border-emerald-200 dark:border-emerald-800/50 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    Hasil Analisis K-Means Tersedia!
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200">
                    {activeResult.periodeAnalisis}
                  </span>
                </div>
                <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                  Terdapat <strong>{activeResult.totalStudents} siswa</strong> terpetakan dengan rata-rata Silhouette{' '}
                  <strong className="font-mono">
                    {activeResult.silhouetteAvg >= 0 ? `+${activeResult.silhouetteAvg.toFixed(3)}` : activeResult.silhouetteAvg.toFixed(3)}
                  </strong>{' '}
                  ({activeResult.silhouetteInterpretation.status}).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Link
                href="/analisis"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-xs"
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>Lihat Hasil K-Means</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/laporan"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Buka Laporan</span>
              </Link>
            </div>
          </section>
        ) : (
          <section className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-indigo-200/70 dark:border-indigo-800/40 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  Belum Ada Dataset yang Dianalisis di Sesi Ini
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Unggah berkas nilai siswa (CSV/XLSX) di menu <strong>Kelola &amp; Import Data</strong>, atau jalankan data simulasi pada menu <strong>Hasil Analisis K-Means</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shadow-xs"
              >
                <FolderUp className="w-3.5 h-3.5" />
                <span>Import Data Sekarang</span>
              </Link>
            </div>
          </section>
        )}

        {/* ======================================================== */}
        {/* 3. ALUR KERJA APLIKASI (4-STEP PIPELINE) */}
        {/* ======================================================== */}
        <section className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-3xl p-6 shadow-xl shadow-slate-900/5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Alur Kerja Pemetaan Nilai Siswa
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Empat tahapan otomatis dari berkas mentah guru hingga laporan pemetaan kelas siap cetak.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="group relative rounded-2xl p-5 bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.tint}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-lg font-black text-slate-300 dark:text-slate-600 group-hover:text-indigo-400 transition-colors">
                      {item.step}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ======================================================== */}
        {/* 4. FITUR UNGGULAN & AKSES MODUL */}
        {/* ======================================================== */}
        <section className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Kapabilitas &amp; Fitur Utama Sistem
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dirancang khusus untuk kebutuhan evaluasi akademik guru dan validasi riset data mining.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURE_CARDS.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl p-5 shadow-xl shadow-slate-900/5 hover:-translate-y-0.5 transition-all space-y-3"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${f.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{f.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {f.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ======================================================== */}
        {/* 5. PANDUAN FORMAT BERKAS & KATEGORI KLASTER */}
        {/* ======================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Format Kolom Wajib CSV / XLSX */}
          <div className="lg:col-span-7 bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl p-6 shadow-xl shadow-slate-900/5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Standar Kolom Berkas Input (CSV / XLSX)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pastikan berkas nilai memiliki 9 kolom wajib berikut agar parser memvalidasi dengan tepat.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors shrink-0 self-start"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Template CSV</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {REQUIRED_COLUMNS.map((col) => (
                <div
                  key={col.name}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60"
                >
                  <code className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 font-mono">
                    {col.name}
                  </code>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{col.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Interpretasi Klaster & Silhouette */}
          <div className="lg:col-span-5 bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl p-6 shadow-xl shadow-slate-900/5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Pemetaan Kategori &amp; Tindak Lanjut
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Label klaster diurutkan deterministik berdasarkan centroid Nilai Akhir tertinggi hingga terendah.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/50 flex items-start gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">Klaster Tinggi</div>
                  <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                    Siap program pengayaan, akselerasi materi lanjutan &amp; pembinaan olimpiade.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 flex items-start gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 mt-1 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-amber-900 dark:text-amber-200">Klaster Sedang</div>
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    Pemantapan konsep esensial, latihan soal bertahap &amp; penguatan UTS/UAS.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/50 flex items-start gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 mt-1 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold text-rose-900 dark:text-rose-200">Klaster Rendah</div>
                  <p className="text-[11px] text-rose-800/80 dark:text-rose-300/80">
                    Prioritas program remedial terstruktur, asistensi intensif &amp; tutor sebaya.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* 6. PINTASAN NAVIGASI MODUL */}
        {/* ======================================================== */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'Kelola & Import Data',
              desc: 'Unggah CSV/XLSX & eksekusi klasterisasi',
              href: '/',
              icon: FolderUp,
            },
            {
              title: 'Hasil Analisis K-Means',
              desc: 'Grafik sebaran, centroid & uji k optimal',
              href: '/analisis',
              icon: BrainCircuit,
            },
            {
              title: 'Detail Hasil & Laporan',
              desc: 'Filter siswa, deteksi ambigu & ekspor',
              href: '/laporan',
              icon: FileSpreadsheet,
            },
            {
              title: 'Edukasi Algoritma',
              desc: 'Rumus matematika & simulator interaktif',
              href: '/edukasi',
              icon: BookOpen,
            },
          ].map((nav) => {
            const Icon = nav.icon;
            return (
              <Link
                key={nav.href}
                href={nav.href}
                className="group bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-2xl p-4 shadow-md shadow-slate-900/5 flex items-center gap-3 transition-all"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{nav.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{nav.desc}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            );
          })}
        </section>
      </main>

      <footer className="py-5 border-t border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl text-center text-xs text-slate-400 dark:text-slate-500">
        <p>EduCluster AI &bull; Pusat Informasi Aplikasi Pemetaan Belajar Siswa &bull; Next.js 15 App Router</p>
      </footer>
    </div>
  );
}
