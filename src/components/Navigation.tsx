'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FolderUp,
  FileSpreadsheet,
  GraduationCap,
  BookOpen,
  Menu,
  X,
  BrainCircuit,
  Database,
  ChevronRight,
  ShieldCheck,
  LogIn,
  LogOut,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { checkAdminAction, logoutAdminAction } from '@/app/actions/auth';
import { toast } from 'sonner';

const NAV_ITEMS = [
  {
    name: 'Dashboard Informasi',
    href: '/dashboard',
    icon: LayoutDashboard,
    badge: 'Info Aplikasi',
    description: 'Ringkasan sistem, alur kerja & panduan',
  },
  {
    name: 'Kelola & Import Data',
    href: '/',
    icon: FolderUp,
    badge: 'CSV / Excel',
    description: 'Unggah berkas & jalankan pemrosesan',
  },
  {
    name: 'Hasil Analisis K-Means',
    href: '/analisis',
    icon: BrainCircuit,
    badge: 'Grafik & Klaster',
    description: 'Visualisasi klaster, centroid & Silhouette',
  },
  {
    name: 'Detail Hasil & Laporan',
    href: '/laporan',
    icon: FileSpreadsheet,
    badge: 'Tabel & Cetak',
    description: 'Daftar nilai, filter & ekspor laporan',
  },
  {
    name: 'Edukasi Algoritma',
    href: '/edukasi',
    icon: BookOpen,
    badge: 'Teori & Rumus',
    description: 'Pembuktian matematis & simulator',
  },
];

export function Navigation() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    checkAdminAction()
      .then((res) => setIsAdmin(res.isAdmin))
      .catch(() => setIsAdmin(false));
  }, [pathname]);

  const handleLogout = async () => {
    await logoutAdminAction();
    setIsAdmin(false);
    toast.info('Logout Admin berhasil.', {
      description: 'Kembali ke mode Pengguna (pass-through tanpa penyimpanan).',
    });
  };

  // Menu khusus Admin (UC-07) — hanya tampil saat sesi admin aktif
  const adminItems = isAdmin
    ? [
        {
          name: 'Kelola Data Siswa',
          href: '/admin/data',
          icon: Database,
          badge: 'Edit / Hapus',
          description: 'Siswa terkelola & hitung ulang klaster',
        },
      ]
    : [];

  return (
    <>
      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-50 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800 px-4 py-3 flex items-center justify-between shadow-xs no-print">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-slate-900 dark:text-white text-sm tracking-tight flex items-center gap-1.5">
              EduCluster AI
              <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.5 rounded-full font-semibold border border-indigo-200 dark:border-indigo-800">
                k=3
              </span>
            </span>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Pemetaan Belajar Siswa</p>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Buka Menu Navigasi"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs no-print"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Drawer Menu */}
      <div
        className={`lg:hidden fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl transform transition-transform duration-200 ease-in-out flex flex-col justify-between no-print ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 overflow-y-auto">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow">
                <GraduationCap className="w-4 h-4" />
              </div>
              <span className="font-bold text-slate-900 dark:text-white text-sm">EduCluster AI</span>
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-5 space-y-1">
            <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-3 mb-2">
              Menu Utama
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`} />
                  <span className="flex-1 truncate">{item.name}</span>
                </Link>
              );
            })}
            {adminItems.length > 0 && (
              <>
                <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider px-3 mt-4 mb-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  Menu Admin
                </div>
                {adminItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/20'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
                      <span className="flex-1">{item.name}</span>
                    </Link>
                  );
                })}
              </>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] text-slate-500 dark:text-slate-400">
          <p className="font-medium text-slate-700 dark:text-slate-200">K-Means &amp; Silhouette</p>
          <p className="text-[10px] text-slate-400 dark:text-slate-500">Userless Next.js System</p>
          <div className="mt-2">
            {isAdmin ? (
              <button
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                <LogOut className="w-3 h-3" />
                Mode Admin — Keluar
              </button>
            ) : (
              <Link
                href="/admin/login"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <LogIn className="w-3 h-3" />
                Login Admin
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-r border-slate-200/80 dark:border-slate-800 flex-col justify-between shadow-xs no-print">
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Logo & App Branding */}
          <div className="p-5 border-b border-slate-200/80 dark:border-slate-800">
            <Link href="/dashboard" className="flex items-center gap-3 group">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/25 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-slate-900 dark:text-white text-base tracking-tight">
                    EduCluster
                  </span>
                  <span className="text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                    AI
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Pemetaan Belajar Siswa</p>
              </div>
            </Link>
          </div>

          {/* Navigation Links */}
          <nav className="p-3.5 space-y-1 flex-1">
            <div className="flex items-center justify-between px-3 pt-1 pb-2">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Navigasi Aplikasi
              </span>
              <ThemeToggle />
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20 font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                      isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="truncate">{item.name}</div>
                    {!isActive && (
                      <div className="text-[10px] font-normal text-slate-400 dark:text-slate-500 truncate">
                        {item.badge}
                      </div>
                    )}
                  </div>
                  {isActive && <ChevronRight className="w-3.5 h-3.5 text-white/80 shrink-0" />}
                </Link>
              );
            })}
            {adminItems.length > 0 && (
              <>
                <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider px-3 mt-4 mb-1 pt-3 border-t border-slate-200 dark:border-slate-800">
                  Menu Admin
                </div>
                {adminItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20 font-bold'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                          isActive ? 'text-white' : 'text-emerald-500'
                        }`}
                      />
                      <div className="flex-1 truncate">
                        <div>{item.name}</div>
                      </div>
                      {isActive ? (
                        <ChevronRight className="w-3.5 h-3.5 text-white/70" />
                      ) : (
                        <span className="text-[10px] font-medium text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </>
            )}
          </nav>
        </div>

        {/* Admin Session Footer */}
        <div className="px-3.5 pb-2">
          {isAdmin ? (
            <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 truncate">
                    Mode Admin Aktif
                  </p>
                  <p className="text-[9px] text-emerald-600 dark:text-emerald-400 truncate">
                    Data tersimpan permanen
                  </p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                title="Keluar dari Mode Admin"
                className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/admin/login"
              className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors group"
            >
              <LogIn className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 group-hover:text-indigo-600 dark:group-hover:text-indigo-300" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Mode Pengguna
                </p>
                <p className="text-[9px] text-slate-400 dark:text-slate-500 truncate">
                  Pass-through · Login Admin
                </p>
              </div>
            </Link>
          )}
        </div>

        {/* Sidebar Footer Info */}
        <div className="p-3.5 m-3 mt-1 rounded-2xl bg-gradient-to-br from-slate-50 to-indigo-50/60 dark:from-slate-800/70 dark:to-indigo-950/40 border border-slate-200/80 dark:border-slate-700/60 space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Sistem Aktif (Userless)</span>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
            K-Means (k = 3) &amp; Silhouette Coefficient [-1 s/d +1].
          </p>
        </div>
      </aside>
    </>
  );
}
