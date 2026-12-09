import { NextRequest, NextResponse } from 'next/server';
import {
  API_RESPONSE_HEADERS,
  jsonError,
  jsonSuccess,
  readJsonBody,
} from '@/lib/apiResponse';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import {
  buildFallbackRekomendasi,
  generateRekomendasi,
  validateStatistik,
} from '@/lib/aiRekomendasi';

// Gemini dipanggil lewat fetch Node; engine tidak dipakai di sini.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// 3 percobaan x 8 detik + jeda retry < 30 detik.
export const maxDuration = 30;

/**
 * POST /api/ai/rekomendasi
 * Menerima statistik agregat, mengembalikan rekomendasi pembelajaran.
 * Tidak pernah menerima/meneruskan data pribadi siswa.
 */
export async function POST(request: NextRequest) {
  const { body, error } = await readJsonBody(request);
  if (error) return error;

  const { data: stats, errors } = validateStatistik(body as Record<string, unknown>);
  if (!stats) {
    return jsonError(
      400,
      'Statistik agregat tidak lengkap atau tidak valid.',
      errors
    );
  }

  // Rate limit diterapkan setelah validasi: hanya payload valid yang
  // berpotensi memanggil Gemini (menghemat kuota).
  const clientIp = getClientIp(request);
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        status: 'error',
        message: `Terlalu banyak permintaan. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        retry_after_seconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          ...API_RESPONSE_HEADERS,
          'Retry-After': String(rate.retryAfterSeconds),
        },
      }
    );
  }

  try {
    const result = await generateRekomendasi(stats);
    return jsonSuccess({ ...result });
  } catch (err) {
    // Jaring pengaman terakhir: aplikasi tidak boleh gagal total.
    console.error(
      '[api/ai/rekomendasi] error tak terduga:',
      err instanceof Error ? err.message : err
    );

    return jsonSuccess({
      status: 'success',
      source: 'fallback',
      model: null,
      meta: {
        attempts: 0,
        latency_ms: 0,
        fallback_reason: 'retries_exhausted',
      },
      data: buildFallbackRekomendasi(stats, 'retries_exhausted'),
    });
  }
}
