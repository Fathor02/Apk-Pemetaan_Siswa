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
-- ========================================================

-- 1. siswa(nis)
-- Catatan: kolom nis sudah memiliki constraint UNIQUE, sehingga PostgreSQL
-- otomatis membuat index unik. Index B-Tree di bawah tetap dibuat sesuai
-- instruksi (redundan, namun tidak merusak dan aman untuk demo).
CREATE INDEX IF NOT EXISTS idx_siswa_nis ON siswa(nis);

-- 2. nilai_akademik(siswa_id)
-- Dipakai saat mengagregasi nilai per siswa untuk K-Means.
-- Nama ini sudah dipakai di supabase_schema.sql -> tidak membuat index ganda.
CREATE INDEX IF NOT EXISTS idx_nilai_siswa_id ON nilai_akademik(siswa_id);

-- 3. hasil_clustering(siswa_id)
-- Dipakai saat mengambil hasil klaster per siswa.
-- Nama ini sudah dipakai di supabase_schema.sql -> tidak membuat index ganda.
CREATE INDEX IF NOT EXISTS idx_hasil_siswa_id ON hasil_clustering(siswa_id);

-- 4. hasil_clustering(klaster) -- INDEX BARU
-- Dipakai untuk filter / GROUP BY kategori Tinggi, Sedang, Rendah.
CREATE INDEX IF NOT EXISTS idx_hasil_klaster ON hasil_clustering(klaster);

-- Perbarui statistik planner agar optimizer segera memakai indeks baru.
ANALYZE siswa;
ANALYZE nilai_akademik;
ANALYZE hasil_clustering;
