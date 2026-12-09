import 'server-only';

import { NextRequest } from 'next/server';

/**
 * Pembatas laju sederhana (in-memory, best-effort).
 * ------------------------------------------------
 * Endpoint AI dipanggil dari browser dan meneruskan permintaan ke Gemini,
 * sehingga perlu pengaman agar kuota tidak habis karena spam.
 *
 * Catatan: pada serverless (Vercel) memori bersifat per-instance, jadi batas
 * ini bersifat upaya terbaik — bukan jaminan global. Untuk kebutuhan ketat,
 * gunakan penyimpanan bersama (mis. Redis/Upstash).
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_TRACKED_CLIENTS = 2000;

export const RATE_LIMIT_PER_MINUTE = 10;
export const RATE_LIMIT_WINDOW_MS = 60_000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  clientKey: string,
  limit: number = RATE_LIMIT_PER_MINUTE,
  windowMs: number = RATE_LIMIT_WINDOW_MS
): RateLimitResult {
  const now = Date.now();

  // Bersihkan entri kedaluwarsa bila peta mulai membesar.
  if (buckets.size > MAX_TRACKED_CLIENTS) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  const bucket = buckets.get(clientKey);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(clientKey, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: limit - 1,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    remaining: limit - bucket.count,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

/** IP klien: utamakan `x-real-ip` (diisi platform), lalu entri pertama `x-forwarded-for`. */
export function getClientIp(request: NextRequest): string {
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim() !== '') return realIp.trim();

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  return 'unknown';
}
