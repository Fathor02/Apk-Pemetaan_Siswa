import 'server-only';

import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { API_RESPONSE_HEADERS } from './apiResponse';

/**
 * Autentikasi API v1
 * ------------------
 * Setiap request wajib menyertakan header `x-api-key` yang nilainya sama
 * dengan `process.env.INTERNAL_API_KEY`.
 *
 * Perbandingan memakai timingSafeEqual agar tidak rentan timing attack.
 * Jika env belum diatur, akses ditolak (fail-closed) dengan status 500
 * supaya kesalahan konfigurasi tidak diam-diam membuka endpoint.
 */

export const API_KEY_HEADER = 'x-api-key';

function safeCompare(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function requireApiKey(request: NextRequest): NextResponse | null {
  const expected = process.env.INTERNAL_API_KEY;

  if (!expected) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Konfigurasi server tidak lengkap: INTERNAL_API_KEY belum diatur.',
      },
      { status: 500, headers: API_RESPONSE_HEADERS }
    );
  }

  const received = (request.headers.get(API_KEY_HEADER) || '').trim();
  if (!received || !safeCompare(received, expected)) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Unauthorized: API Key tidak valid atau tidak ditemukan',
      },
      { status: 401, headers: API_RESPONSE_HEADERS }
    );
  }

  return null;
}
