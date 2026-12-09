import { NextRequest } from 'next/server';
import { requireApiKey } from '@/lib/apiAuth';
import { jsonError, jsonSuccess, readJsonBody } from '@/lib/apiResponse';
import { parsePagination, validateCreateSiswa } from '@/lib/apiValidation';
import {
  fetchSiswaPage,
  recomputeClustering,
  upsertSiswaWithNilai,
} from '@/lib/apiV1Store';
import { isSupabaseConfigured } from '@/lib/supabase';

// Engine (clusterEngine -> kmeans -> silhouette) memakai import 'server-only',
// sehingga route ini wajib berjalan di runtime Node.js.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DB_NOT_CONFIGURED_MESSAGE =
  'Database belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY terlebih dahulu.';

/**
 * GET /api/v1/siswa?page=1&limit=10
 * Daftar siswa beserta nilai per mapel dan hasil klaster terakhir (pagination).
 */
export async function GET(request: NextRequest) {
  const authError = requireApiKey(request);
  if (authError) return authError;

  if (!isSupabaseConfigured) {
    return jsonError(503, DB_NOT_CONFIGURED_MESSAGE);
  }

  const { page, limit, errors } = parsePagination(new URL(request.url).searchParams);
  if (errors.length > 0) {
    return jsonError(400, 'Parameter pagination tidak valid.', errors);
  }

  try {
    const { rows, total } = await fetchSiswaPage(page, limit);

    return jsonSuccess({
      status: 'success',
      pagination: {
        page,
        limit,
        total_data: total,
        total_pages: total > 0 ? Math.ceil(total / limit) : 0,
      },
      data: rows,
    });
  } catch (err) {
    console.error(
      '[api/v1/siswa] GET error:',
      err instanceof Error ? err.message : err
    );
    return jsonError(500, 'Internal Server Error');
  }
}

/**
 * POST /api/v1/siswa
 * Tambah (atau perbarui bila `nis` sudah ada) data siswa beserta nilainya,
 * hitung Nilai Akhir di server, lalu jalankan ulang K-Means + Silhouette.
 */
export async function POST(request: NextRequest) {
  const authError = requireApiKey(request);
  if (authError) return authError;

  if (!isSupabaseConfigured) {
    return jsonError(503, DB_NOT_CONFIGURED_MESSAGE);
  }

  const { body, error } = await readJsonBody(request);
  if (error) return error;

  const { data, errors } = validateCreateSiswa(body as Record<string, unknown>);
  if (!data) {
    return jsonError(422, 'Validasi gagal. Periksa field yang ditandai.', errors);
  }

  try {
    const siswa = await upsertSiswaWithNilai(data);
    const clustering = await recomputeClustering();

    return jsonSuccess(
      {
        status: 'success',
        message: 'Data siswa berhasil disimpan.',
        data: siswa,
        clustering,
      },
      201
    );
  } catch (err) {
    console.error(
      '[api/v1/siswa] POST error:',
      err instanceof Error ? err.message : err
    );
    return jsonError(500, 'Internal Server Error');
  }
}
