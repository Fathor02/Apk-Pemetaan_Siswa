-- ========================================================
-- OPTIMASI INDEKS B-TREE UNTUK SUPABASE / POSTGRESQL
-- ========================================================
-- Cara pakai: Supabase Dashboard -> SQL Editor -> New query -> tempel -> Run.
-- Aman dijalankan berulang kali (CREATE INDEX IF NOT EXISTS).
--
-- Indeks mempercepat:
--   - pencarian siswa berdasarkan NIS,
--   - JOIN/agregasi nilai per siswa,
--   - lookup & pengelompokan hasil clustering.
--
-- CATATAN PENTING (error 42P01: relation "siswa" does not exist):
-- Semua tabel di sini sengaja ditulis dengan prefix `public.` agar tidak
-- bergantung pada `search_path` sesi SQL Editor. Jalankan pra-cek di bawah
-- lebih dulu. Bila hasilnya NULL, tabel belum ada di database yang sedang
-- dibuka (kemungkinan project/branch salah, connection SQL Editor berbeda,
-- atau database pernah di-reset). Bila REST `/rest/v1/siswa` sukses tetapi SQL
-- Editor tetap error, cek `current_database()` dan pemilihan connection.
-- Bila tabel memang belum ada, jalankan dulu `supabase_schema.sql`, lalu
-- `docs/migrasi-rename-sts-asas.sql`, baru file ini.
-- ========================================================

-- 0. PRA-CEK: ketiga nilai harus terisi, bukan NULL.
SELECT
  to_regclass('public.siswa') AS tabel_siswa,
  to_regclass('public.nilai_akademik') AS tabel_nilai,
  to_regclass('public.hasil_clustering') AS tabel_hasil;

-- 1. public.siswa(nis)
-- Catatan: kolom nis sudah memiliki constraint UNIQUE, sehingga PostgreSQL
-- otomatis membuat index unik. Index B-Tree di bawah tetap dibuat sesuai
-- instruksi (redundan, namun tidak merusak dan aman untuk demo).
CREATE INDEX IF NOT EXISTS idx_siswa_nis ON public.siswa(nis);

-- 2. public.nilai_akademik(siswa_id)
-- Dipakai saat mengagregasi nilai per siswa untuk K-Means.
-- Nama ini sudah dipakai di supabase_schema.sql -> tidak membuat index ganda.
CREATE INDEX IF NOT EXISTS idx_nilai_siswa_id ON public.nilai_akademik(siswa_id);

-- 3. public.hasil_clustering(siswa_id)
-- Dipakai saat mengambil hasil klaster per siswa.
-- Nama ini sudah dipakai di supabase_schema.sql -> tidak membuat index ganda.
CREATE INDEX IF NOT EXISTS idx_hasil_siswa_id ON public.hasil_clustering(siswa_id);

-- 4. public.hasil_clustering(klaster) -- INDEX BARU
-- Dipakai untuk filter / GROUP BY kategori Tinggi, Sedang, Rendah.
CREATE INDEX IF NOT EXISTS idx_hasil_klaster ON public.hasil_clustering(klaster);

-- Perbarui statistik planner agar optimizer segera memakai indeks baru.
ANALYZE public.siswa;
ANALYZE public.nilai_akademik;
ANALYZE public.hasil_clustering;

-- VERIFIKASI (opsional): pastikan keempat index sudah terdaftar.
SELECT tablename, indexname
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('siswa', 'nilai_akademik', 'hasil_clustering')
ORDER BY tablename, indexname;
