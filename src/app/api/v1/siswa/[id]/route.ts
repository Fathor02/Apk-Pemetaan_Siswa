import { NextRequest } from 'next/server';
import { requireApiKey } from '@/lib/apiAuth';
import { jsonError, jsonSuccess, readJsonBody } from '@/lib/apiResponse';
import { validateUpdateSiswa } from '@/lib/apiValidation';
import {
  deleteSiswaById,
  recomputeClustering,
  updateSiswaById,
} from '@/lib/apiV1Store';
import { isSupabaseConfigured } from '@/lib/supabase';

// Route ini memakai engine klasterisasi (server-only) → runtime Node.js.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DB_NOT_CONFIGURED_MESSAGE =
  'Database belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY terlebih dahulu.';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * PUT /api/v1/siswa/[id]
 * Perbarui identitas siswa dan/atau nilai per mapel, hitung ulang Nilai Akhir,
 * lalu jalankan ulang K-Means + Silhouette.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const authError = requireApiKey(request);
  if (authError) return authError;

  if (!isSupabaseConfigured) {
    return jsonError(503, DB_NOT_CONFIGURED_MESSAGE);
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return jsonError(400, "Format 'id' tidak valid (harus UUID).");
  }

  const { body, error } = await readJsonBody(request);
  if (error) return error;

  const { data, errors } = validateUpdateSiswa(body as Record<string, unknown>);
  if (!data) {
    return jsonError(422, 'Validasi gagal. Periksa field yang ditandai.', errors);
  }

  try {
    const siswa = await updateSiswaById(id, data);
    if (!siswa) {
      return jsonError(404, 'Data siswa tidak ditemukan.');
    }

    const clustering = await recomputeClustering();

    return jsonSuccess({
      status: 'success',
      message: 'Data siswa berhasil diperbarui.',
      data: siswa,
      clustering,
    });
  } catch (err) {
    console.error(
      '[api/v1/siswa/:id] PUT error:',
      err instanceof Error ? err.message : err
    );
    return jsonError(500, 'Internal Server Error');
  }
}

/**
 * DELETE /api/v1/siswa/[id]
 * Hapus siswa beserta nilai dan hasil klasteristiknya (cascade),
 * lalu jalankan ulang klasterisasi bila sisa siswa masih >= 3.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const authError = requireApiKey(request);
  if (authError) return authError;

  if (!isSupabaseConfigured) {
    return jsonError(503, DB_NOT_CONFIGURED_MESSAGE);
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return jsonError(400, "Format 'id' tidak valid (harus UUID).");
  }

  try {
    const deleted = await deleteSiswaById(id);
    if (!deleted) {
      return jsonError(404, 'Data siswa tidak ditemukan.');
    }

    const clustering = await recomputeClustering();

    return jsonSuccess({
      status: 'success',
      message: 'Data siswa berhasil dihapus.',
      data: { id },
      clustering,
    });
  } catch (err) {
    console.error(
      '[api/v1/siswa/:id] DELETE error:',
      err instanceof Error ? err.message : err
    );
    return jsonError(500, 'Internal Server Error');
  }
}
