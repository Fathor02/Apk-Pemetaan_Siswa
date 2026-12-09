#!/usr/bin/env node
/**
 * Benchmark ringan untuk endpoint GET /api/v1/siswa.
 * -------------------------------------------------
 * Mensimulasikan beban dengan mengirim sejumlah request secara paralel
 * (dalam batch), lalu melaporkan waktu respons dan tingkat keberhasilan.
 *
 * Jalankan server lebih dulu (`npm run dev` atau `npm start`), lalu:
 *   npm run benchmark
 *   npm run benchmark -- 100 20
 *   npm run benchmark -- 100 20 https://pemetaansiswa-ten.vercel.app
 *
 * Argumen: [jumlah request] [concurrency] [base URL]
 * Default : 30 request, 10 paralel, http://localhost:3000
 *
 * Kebutuhan: INTERNAL_API_KEY harus tersedia di .env.local / environment.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvLocal() {
  try {
    const content = readFileSync(join(projectRoot, '.env.local'), 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
      if (!match) continue;
      if (process.env[match[1]] !== undefined) continue;
      process.env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
    }
  } catch {
    // .env.local opsional
  }
}

loadEnvLocal();

const args = process.argv.slice(2);
const toPositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const TOTAL_REQUESTS = Math.min(toPositiveInt(args[0], 30), 1000);
const CONCURRENCY = Math.min(toPositiveInt(args[1], 10), TOTAL_REQUESTS);
const BASE_URL = (
  args[2] ||
  process.env.API_BASE_URL ||
  'http://localhost:3000'
).replace(/\/+$/, '');
const ENDPOINT = `${BASE_URL}/api/v1/siswa?page=1&limit=10`;
const API_KEY = process.env.INTERNAL_API_KEY?.trim();
const TIMEOUT_MS = 15_000;

if (!API_KEY) {
  console.error(
    '\nINTERNAL_API_KEY belum diatur. Isi di .env.local atau environment variable.\n'
  );
  process.exit(1);
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.ceil((fraction / 100) * sorted.length) - 1
  );
  return sorted[Math.max(0, index)];
}

function round(value) {
  return Math.round(value * 100) / 100;
}

async function sendRequest() {
  const startedAt = performance.now();
  try {
    const response = await fetch(ENDPOINT, {
      headers: {
        'x-api-key': API_KEY,
        'Cache-Control': 'no-cache',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Body tetap dikonsumsi agar waktu respons mencakup pengiriman data.
    const text = await response.text();
    return {
      latencyMs: performance.now() - startedAt,
      status: response.status,
      ok: response.ok,
      bytes: text.length,
      error: null,
    };
  } catch (error) {
    return {
      latencyMs: performance.now() - startedAt,
      status: 0,
      ok: false,
      bytes: 0,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main() {
  console.log(`\nBenchmark GET /api/v1/siswa`);
  console.log(`Target        : ${ENDPOINT}`);
  console.log(`Permintaan    : ${TOTAL_REQUESTS} (paralel per batch: ${CONCURRENCY})`);
  console.log(`Timeout       : ${TIMEOUT_MS} ms per permintaan\n`);

  const results = [];
  const wallStart = performance.now();

  for (let sent = 0; sent < TOTAL_REQUESTS; sent += CONCURRENCY) {
    const batchSize = Math.min(CONCURRENCY, TOTAL_REQUESTS - sent);
    const batch = Array.from({ length: batchSize }, () => sendRequest());
    results.push(...(await Promise.all(batch)));
  }

  const wallSeconds = (performance.now() - wallStart) / 1000;
  const sorted = results.map((r) => r.latencyMs).sort((a, b) => a - b);
  const successful = results.filter((r) => r.ok);
  const successRate = (successful.length / results.length) * 100;
  const average = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;

  const statusCounts = new Map();
  for (const result of results) {
    const key = result.status === 0 ? 'network_error' : String(result.status);
    statusCounts.set(key, (statusCounts.get(key) ?? 0) + 1);
  }

  console.log('Status respons:');
  for (const [status, count] of [...statusCounts.entries()].sort()) {
    console.log(`  ${status.padEnd(14)} : ${count}`);
  }

  console.log('\nWaktu respons:');
  console.log(`  Rata-rata     : ${round(average)} ms`);
  console.log(`  Minimum       : ${round(sorted[0])} ms`);
  console.log(`  Maksimum      : ${round(sorted[sorted.length - 1])} ms`);
  console.log(`  p50 (median)  : ${round(percentile(sorted, 50))} ms`);
  console.log(`  p95           : ${round(percentile(sorted, 95))} ms`);

  const okTimes = successful.map((r) => r.latencyMs).sort((a, b) => a - b);
  const okAverage = okTimes.length
    ? okTimes.reduce((sum, value) => sum + value, 0) / okTimes.length
    : 0;

  console.log('\nHasil:');
  console.log(`  Berhasil      : ${successful.length}/${results.length} (${round(successRate)}%)`);
  console.log(`  Rata-rata OK  : ${round(okAverage)} ms`);
  console.log(`  Total waktu   : ${round(wallSeconds)} s`);
  console.log(`  Throughput    : ${round(results.length / wallSeconds)} req/s`);

  const firstError = results.find((r) => r.error);
  if (firstError) {
    console.log(`\nContoh error   : ${firstError.error}`);
  }
  if (successRate < 100) {
    console.log(
      '\nCatatan: cek kredensial Supabase, INTERNAL_API_KEY, dan status server bila ada kegagalan.'
    );
  }

  if (successful.length === 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error('\nError tak terduga:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
