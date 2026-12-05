-- =====================================================================
-- Migrasi istilah: UTS -> STS, UAS -> ASAS
-- Proyek : EduCluster AI (K-Means & Silhouette)
-- Tujuan : Mengganti nama kolom pada tabel `nilai_akademik` TANPA
--          menghapus data. Isi, default, NOT NULL, dan CHECK 0-100
--          ikut berpindah otomatis.
--
-- Cara pakai:
--   1. Buka Supabase Dashboard -> SQL Editor -> New query.
--   2. Tempel seluruh isi berkas ini.
--   3. Klik Run. Hasil yang diharapkan: "Success. No rows returned".
--
-- Skrip ini idempotent: aman dijalankan ulang. Jika kolom baru sudah
-- ada, perintah rename untuk kolom tersebut akan dilewati.
-- =====================================================================

DO $$
BEGIN
  -- nilai_uts -> nilai_sts (Sumatif Tengah Semester)
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'nilai_akademik'
      AND column_name = 'nilai_uts'
  ) THEN
    ALTER TABLE public.nilai_akademik RENAME COLUMN nilai_uts TO nilai_sts;
    RAISE NOTICE 'Kolom nilai_uts berhasil diubah menjadi nilai_sts.';
  ELSE
    RAISE NOTICE 'Kolom nilai_uts tidak ditemukan (mungkin sudah dimigrasi). Dilewati.';
  END IF;

  -- nilai_uas -> nilai_asas (Asesmen Sumatif Akhir Semester)
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'nilai_akademik'
      AND column_name = 'nilai_uas'
  ) THEN
    ALTER TABLE public.nilai_akademik RENAME COLUMN nilai_uas TO nilai_asas;
    RAISE NOTICE 'Kolom nilai_uas berhasil diubah menjadi nilai_asas.';
  ELSE
    RAISE NOTICE 'Kolom nilai_uas tidak ditemukan (mungkin sudah dimigrasi). Dilewati.';
  END IF;
END $$;

-- Verifikasi (opsional): pastikan kolom baru sudah ada.
-- SELECT column_name, data_type, numeric_precision, numeric_scale
-- FROM information_schema.columns
-- WHERE table_schema = 'public' AND table_name = 'nilai_akademik'
-- ORDER BY ordinal_position;
