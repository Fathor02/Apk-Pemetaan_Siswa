import { NextRequest, NextResponse } from 'next/server';

/**
 * Helper respons API v1
 * ---------------------
 * Menjaga format balasan tetap seragam:
 *   sukses : { "status": "success", ... }
 *   gagal  : { "status": "error", "message": "...", "errors"?: [...] }
 */

export const API_RESPONSE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

/** Detail kesalahan per field (dipakai pada respons 422). */
export interface ApiFieldError {
  field: string;
  message: string;
  received?: unknown;
}

export function jsonError(
  status: number,
  message: string,
  errors?: ApiFieldError[]
): NextResponse {
  return NextResponse.json(
    {
      status: 'error',
      message,
      ...(errors && errors.length > 0 ? { errors } : {}),
    },
    { status, headers: API_RESPONSE_HEADERS }
  );
}

export function jsonSuccess(
  body: Record<string, unknown>,
  status: number = 200
): NextResponse {
  return NextResponse.json(body, { status, headers: API_RESPONSE_HEADERS });
}

export const MAX_API_BODY_BYTES = 1024 * 1024; // 1 MB

/**
 * Baca body JSON dengan pemeriksaan Content-Type, ukuran, dan bentuk objek.
 * Mengembalikan `error` (sudah berupa NextResponse siap kirim) bila gagal.
 */
export async function readJsonBody(
  request: NextRequest,
  maxBytes: number = MAX_API_BODY_BYTES
): Promise<{ body?: Record<string, unknown>; error?: NextResponse }> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return {
      error: jsonError(415, 'Content-Type harus application/json.'),
    };
  }

  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > maxBytes) {
    return {
      error: jsonError(413, `Ukuran request melebihi batas ${maxBytes} byte.`),
    };
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return { error: jsonError(400, 'Gagal membaca body request.') };
  }

  if (rawBody.length > maxBytes) {
    return {
      error: jsonError(413, `Ukuran request melebihi batas ${maxBytes} byte.`),
    };
  }
  if (rawBody.trim() === '') {
    return { error: jsonError(400, 'Body JSON tidak boleh kosong.') };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { error: jsonError(400, 'Body bukan JSON yang valid.') };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: jsonError(400, 'Body JSON harus berupa objek.') };
  }

  return { body: parsed as Record<string, unknown> };
}
