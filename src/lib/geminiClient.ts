import 'server-only';

import { AiFallbackReason } from '@/types';

/**
 * Klien tipis Google Gemini (GenerateContent) tanpa SDK tambahan.
 * --------------------------------------------------------------
 * - Timeout per percobaan: 8000 ms (AbortController).
 * - Retry: maksimal 2 kali (total 3 percobaan).
 * - Retry dipicu oleh: timeout, error jaringan, HTTP non-2xx,
 *   respons kosong, atau JSON yang gagal di-parse/di-validasi.
 */

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
// gemini-2.5-flash sudah tidak tersedia untuk pengguna baru (HTTP 404).
// Model default yang kompatibel dengan format request ini dan masih punya free tier.
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export const GEMINI_TIMEOUT_MS = 8000;
export const GEMINI_MAX_ATTEMPTS = 3; // 1 percobaan awal + 2 retry
const RETRY_DELAYS_MS = [300, 600];

export interface GeminiJsonOutcome<T> {
  data: T | null;
  attempts: number;
  latencyMs: number;
  /** Alasan kegagalan terakhir; `null` bila berhasil. */
  reason: AiFallbackReason | null;
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : null;
}

export function getGeminiModel(): string {
  const model = process.env.GEMINI_MODEL?.trim();
  return model || DEFAULT_MODEL;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Buang markdown code fence atau teks pembungkus lain secara defensif. */
export function parseJsonLoose(text: string): Record<string, unknown> | null {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }

  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

interface SingleCallResult {
  text: string | null;
  reason: AiFallbackReason | null;
}

async function callGeminiOnce(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<SingleCallResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        cache: 'no-store',
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!response.ok) {
      // Body error tidak pernah diteruskan ke klien; cukup dicatat di server.
      const errorText = await response.text().catch(() => '');
      console.error(
        `[gemini] HTTP ${response.status}: ${errorText.slice(0, 300)}`
      );
      return { text: null, reason: 'http_error' };
    }

    const payload = (await response.json()) as any;
    const parts = payload?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts)
      ? parts
          .map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
          .join('')
          .trim()
      : '';

    if (!text) {
      return { text: null, reason: 'empty_response' };
    }

    return { text, reason: null };
  } catch (error) {
    if (controller.signal.aborted) {
      return { text: null, reason: 'timeout' };
    }
    console.error(
      '[gemini] kesalahan jaringan:',
      error instanceof Error ? error.message : error
    );
    return { text: null, reason: 'network_error' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Panggil Gemini lalu validasi JSON hasilnya, dengan retry.
 * `validate` mengembalikan data bertipe T bila valid, atau null bila tidak.
 */
export async function generateJsonWithRetry<T>(
  systemPrompt: string,
  userPrompt: string,
  validate: (raw: Record<string, unknown>) => T | null
): Promise<GeminiJsonOutcome<T>> {
  const apiKey = getGeminiApiKey();
  const model = getGeminiModel();
  const startedAt = Date.now();

  if (!apiKey) {
    return {
      data: null,
      attempts: 0,
      latencyMs: 0,
      reason: 'missing_api_key',
    };
  }

  let lastReason: AiFallbackReason = 'retries_exhausted';

  for (let attempt = 1; attempt <= GEMINI_MAX_ATTEMPTS; attempt++) {
    const call = await callGeminiOnce(apiKey, model, systemPrompt, userPrompt);

    if (call.text) {
      const raw = parseJsonLoose(call.text);
      if (raw) {
        const validated = validate(raw);
        if (validated) {
          return {
            data: validated,
            attempts: attempt,
            latencyMs: Date.now() - startedAt,
            reason: null,
          };
        }
        lastReason = 'invalid_json';
      } else {
        lastReason = 'invalid_json';
      }
    } else {
      lastReason = call.reason ?? 'http_error';
    }

    const isLastAttempt = attempt === GEMINI_MAX_ATTEMPTS;
    if (!isLastAttempt) {
      await sleep(RETRY_DELAYS_MS[attempt - 1] ?? 600);
    }
  }

  return {
    data: null,
    attempts: GEMINI_MAX_ATTEMPTS,
    latencyMs: Date.now() - startedAt,
    reason: lastReason,
  };
}
