'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { getLatestClusteringAction } from '../actions/clustering';
import { loadSessionResult } from '@/lib/sessionResult';
import { ClusteringResult } from '@/types';
import AiRecommendationCard from '@/components/AiRecommendationCard';
import {
  FolderUp,
  BrainCircuit,
  FileSpreadsheet,
  ArrowRight,
  Sparkles,
  Download,
  CheckCircle2,
  TrendingUp,
  Users,
  HeartHandshake,
  UploadCloud,
  BarChart3,
  Printer,
  HelpCircle,
} from 'lucide-react';

const SIMPLE_STEPS = [
  {
    step: '1',
    title: 'Upload File Nilai',
    desc: 'Masukkan daftar nilai siswa dari Excel (.xlsx) atau CSV. Belum punya formatnya? Unduh contoh file yang sudah kami siapkan.',
    icon: UploadCloud,
    color: 'from-indigo-500 to-blue-600',
    bgTint: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  },
  {
    step: '2',
    title: 'Olah Otomatis',
    desc: 'Sistem otomatis menghitung Nilai Akhir (30% Harian + 30% STS + 40% ASAS) lalu mengelompokkan siswa sesuai kemiripan nilainya.',
    icon: Sparkles,
    color: 'from-violet-500 to-purple-600',
    bgTint: 'bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-300 border-violet-200 dark:border-violet-800',
  },
  {
    step: '3',
    title: 'Lihat Grafik & Cetak',
    desc: 'Pantau peta kemampuan kelas lewat grafik yang jelas, temukan siswa yang butuh bimbingan, dan cetak laporan siap pakai.',
    icon: BarChart3,
    color: 'from-emerald-500 to-teal-600',
    bgTint: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
];

const CLUSTER_GUIDE = [
  {
    label: 'Kelompok Tinggi',
    badge: 'Prestasi Sangat Baik',
    desc: 'Siswa dengan nilai konsisten tinggi di Harian, STS, dan ASAS. Cocok untuk program pengayaan materi lanjutan atau pembinaan lomba.',
    icon: TrendingUp,
    cardClass: 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/50',
    dotClass: 'bg-emerald-500',
    titleClass: 'text-emerald-900 dark:text-emerald-200',
    badgeClass: 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    label: 'Kelompok Sedang',
    badge: 'Prestasi Cukup Baik',
    desc: 'Siswa dengan capaian nilai menengah. Disarankan mendapat latihan soal terarah dan pemantapan materi sebelum ujian berikutnya.',
    icon: Users,
    cardClass: 'bg-amber-50/70 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/50',
    dotClass: 'bg-amber-500',
    titleClass: 'text-amber-900 dark:text-amber-200',
    badgeClass: 'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200',
    iconClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    label: 'Kelompok Rendah',
    badge: 'Perlu Perhatian Khusus',
    desc: 'Siswa yang membutuhkan bimbingan tambahan, remedial terstruktur, serta pendampingan belajar dari guru atau teman sebaya.',
    icon: HeartHandshake,
    cardClass: 'bg-rose-50/70 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/50',
    dotClass: 'bg-rose-500',
    titleClass: 'text-rose-900 dark:text-rose-200',
    badgeClass: 'bg-rose-100 dark:bg-rose-900/70 text-rose-800 dark:text-rose-200',
    iconClass: 'text-rose-600 dark:text-rose-400',
  },
];

export default function DashboardInfoPage() {
  const [activeResult, setActiveResult] = useState<ClusteringResult | null>(null);

  useEffect(() => {
    const sessionData = loadSessionResult();
    if (sessionData) {
      setActiveResult(sessionData);
      return;
    }
    getLatestClusteringAction('latest')
      .then((res) => {
        if (res.success && res.data) {
          setActiveResult(res.data);
        }
      })
      .catch(() => {});
  }, []);

  const handleDownloadTemplate = () => {
    window.open('/api/clustering/sample', '_blank');
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      {/* Top Bar */}
      <div className="no-print bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10 px-6 py-5">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              Dashboard Informasi
            </span>
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
              Selamat Datang di EduCluster AI
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Bantu guru mengelompokkan nilai siswa secara otomatis agar pendampingan belajar lebih tepat sasaran.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 transition-all shadow-md shadow-indigo-500/20"
            >
              <FolderUp className="w-3.5 h-3.5" />
              <span>Upload Nilai Siswa</span>
            </Link>
            <Link
              href="/analisis"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 transition-colors shadow-2xs"
            >
              <BrainCircuit className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Lihat Hasil K-Means</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 space-y-7">
        {/* ======================================================== */}
        {/* 1. HERO BANNER (Ramah & Mudah Dipahami) */}
        {/* ======================================================== */}
        <section className="no-print relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 dark:from-slate-900 dark:via-indigo-950 dark:to-violet-950 text-white p-6 md:p-9 shadow-xl border border-white/20 dark:border-indigo-800/40">
          <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-white/15 dark:bg-indigo-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/4 w-64 h-64 rounded-full bg-emerald-400/20 blur-3xl" />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-md text-[11px] font-semibold text-indigo-50">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Aplikasi Pemetaan Hasil Belajar Siswa</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-snug">
                Petakan Kemampuan Siswa dengan Cepat, Rapi, dan Tanpa Ribet
              </h2>

              <p className="text-xs sm:text-sm text-indigo-100/95 leading-relaxed">
                Daripada memilah ratusan nilai mentah satu per satu, cukup unggah file nilai Excel atau CSV Anda.
                Aplikasi ini otomatis mengelompokkan siswa ke kategori{' '}
                <strong className="text-emerald-300">Tinggi</strong>,{' '}
                <strong className="text-amber-300">Sedang</strong>, dan{' '}
                <strong className="text-rose-300">Rendah</strong> sehingga guru bisa langsung melihat siapa yang siap pengayaan dan siapa yang perlu bimbingan.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-white text-indigo-700 hover:bg-indigo-50 transition-all shadow-lg"
                >
                  <FolderUp className="w-4 h-4" />
                  <span>Mulai Upload Nilai</span>
                </Link>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-md transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Contoh File CSV</span>
                </button>
              </div>
            </div>

            {/* Right: Simple Preview Card */}
            <div className="lg:col-span-5 bg-white/15 dark:bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-100 pb-2 border-b border-white/15">
                Apa yang Anda Dapatkan?
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Nilai Akhir Otomatis</strong> — dihitung dari gabungan nilai Harian, STS, dan ASAS.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">3 Kelompok Jelas</strong> — langsung memisahkan siswa Tinggi, Sedang, dan Rendah.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Grafik &amp; Laporan Siap Cetak</strong> — bisa diekspor ke Excel atau dicetak rapi untuk sekolah.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ======================================================== */}
        {/* 2. STATUS DATA SAAT INI */}
        {/* ======================================================== */}
        {activeResult ? (
          <section className="no-print bg-emerald-50/80 dark:bg-emerald-950/35 backdrop-blur-xl border border-emerald-200 dark:border-emerald-800/50 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                  Hasil Pengelompokan Sudah Siap Dilihat!
                </h3>
                <p className="text-xs text-emerald-800/90 dark:text-emerald-300/85 mt-0.5">
                  Saat ini ada <strong>{activeResult.totalStudents} siswa</strong> ({activeResult.periodeAnalisis}) yang sudah dikelompokkan.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              <Link
                href="/analisis"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-xs"
              >
                <BrainCircuit className="w-4 h-4" />
                <span>Buka Hasil K-Means</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/laporan"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / Ekspor Laporan</span>
              </Link>
            </div>
          </section>
        ) : (
          <section className="no-print bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-indigo-200/70 dark:border-indigo-800/40 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <HelpCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Belum Ada Data Nilai yang Diolah
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Silakan upload file nilai siswa Anda, atau coba langsung dengan data contoh di menu Hasil K-Means.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors shadow-xs"
              >
                <FolderUp className="w-3.5 h-3.5" />
                <span>Upload Nilai Sekarang</span>
              </Link>
            </div>
          </section>
        )}

        {/* ======================================================== */}
        {/* 3. REKOMENDASI PEMBELAJARAN AI */}
        {/* ======================================================== */}
        <AiRecommendationCard result={activeResult} />

        {/* ======================================================== */}
        {/* 4. CARA MENGGUNAKAN (3 LANGKAH MUDAH) */}
        {/* ======================================================== */}
        <section className="no-print bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-3xl p-6 md:p-7 shadow-xl shadow-slate-900/5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Cara Menggunakan dalam 3 Langkah Mudah
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tidak perlu keahlian teknis — cukup ikuti tiga langkah berikut.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {SIMPLE_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl p-5 bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className={`w-11 h-11 rounded-xl border flex items-center justify-center ${item.bgTint}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      Langkah {item.step}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ======================================================== */}
        {/* 5. ARTI KATEGORI KELOMPOK SISWA */}
        {/* ======================================================== */}
        <section className="no-print space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Arti 3 Kategori Kelompok Siswa
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Setiap siswa akan masuk ke salah satu kelompok berikut agar guru mudah menentukan tindak lanjut.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {CLUSTER_GUIDE.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={`rounded-2xl border p-5 backdrop-blur-xl shadow-md shadow-slate-900/5 space-y-3 ${item.cardClass}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${item.dotClass}`} />
                      <h3 className={`text-sm font-extrabold ${item.titleClass}`}>{item.label}</h3>
                    </div>
                    <Icon className={`w-5 h-5 ${item.iconClass}`} />
                  </div>

                  <span className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full ${item.badgeClass}`}>
                    {item.badge}
                  </span>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ======================================================== */}
        {/* 6. PINTASAN MENU UTAMA */}
        {/* ======================================================== */}
        <section className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            href="/"
            className="group bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-2xl p-4 shadow-md shadow-slate-900/5 flex items-center gap-3.5 transition-all"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <FolderUp className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 dark:text-white">Upload &amp; Olah Nilai</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Unggah Excel / CSV siswa</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </Link>

          <Link
            href="/analisis"
            className="group bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-2xl p-4 shadow-md shadow-slate-900/5 flex items-center gap-3.5 transition-all"
          >
            <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0 group-hover:bg-violet-600 group-hover:text-white transition-colors">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 dark:text-white">Hasil Analisis K-Means</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Lihat grafik &amp; sebaran kelas</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </Link>

          <Link
            href="/laporan"
            className="group bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-2xl p-4 shadow-md shadow-slate-900/5 flex items-center gap-3.5 transition-all"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 dark:text-white">Daftar Siswa &amp; Laporan</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Cari siswa, ekspor Excel / PDF</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
          </Link>
        </section>
      </main>

      <footer className="no-print py-5 border-t border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl text-center text-xs text-slate-400 dark:text-slate-500">
        <p>EduCluster AI &bull; Aplikasi Pemetaan Hasil Belajar Siswa</p>
      </footer>
    </div>
  );
}
