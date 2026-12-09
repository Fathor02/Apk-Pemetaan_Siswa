#!/usr/bin/env node
/**
 * Uji otomatis endpoint rekomendasi AI: POST /api/ai/rekomendasi
 *
 * Jalankan server lebih dulu (`npm run dev`), lalu:
 *   npm run verify:ai
 *   npm run verify:ai -- https://pemetaansiswa-ten.vercel.app
 *
 * Catatan:
 * - Tanpa GEMINI_API_KEY, endpoint mengembalikan source "fallback".
 * - Setiap kali dijalankan memakai IP uji acak (header x-forwarded-for) agar
 *   pembatas laju tidak terbawa dari pengujian sebelumnya.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
    // opsional
  }
}

loadEnvLocal();

const BASE_URL = (
  process.argv[2] ||
  process.env.API_BASE_URL ||
  'http://localhost:3000'
).replace(/\/+$/, '');

const ENDPOINT = `${BASE_URL}/api/ai/rekomendasi`;
const RUN_ID = Date.now() % 200;
const FUNCTIONAL_IP = `203.0.113.${RUN_ID + 1}`;
const RATE_LIMIT_IP = `198.51.100.${RUN_ID + 1}`;

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  \u2713 ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` \u2014 ${detail}` : ''}`);
    console.log(`  \u2717 ${name}${detail ? ` \u2014 ${detail}` : ''}`);
  }
}

const VALID_PAYLOAD = {
  total_siswa: 50,
  jumlah_tinggi: 21,
  jumlah_sedang: 14,
  jumlah_rendah: 15,
  rata_rata_nilai: 82.35,
  skor_silhouette: 0.487,
};

const FIELDS = [
  'ringkasan_umum',
  'rekomendasi_tinggi',
  'rekomendasi_sedang',
  'rekomendasi_rendah',
  'catatan_validasi',
];

async function post(body, { ip = FUNCTIONAL_IP, headers = {} } = {}) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  return {
    status: response.status,
    body: parsed,
    retryAfter: response.headers.get('retry-after'),
  };
}

function checkFiveStrings(data) {
  return FIELDS.every(
    (field) =>
      typeof data?.[field] === 'string' && data[field].trim().length >= 3
  );
}

async function main() {
  console.log(`\nUji Rekomendasi AI \u2192 ${ENDPOINT}`);
  console.log(
    `Mode  : ${process.env.GEMINI_API_KEY ? 'GEMINI_API_KEY terisi (uji live AI)' : 'tanpa kunci (uji fallback)'}\n`
  );

  // 1. Payload valid
  console.log('Payload valid');
  let validResult = null;
  {
    const res = await post(VALID_PAYLOAD);
    if (res.status === 404) {
      console.error(
        'Endpoint tidak ditemukan (404). Pastikan server sudah memuat /api/ai/rekomendasi.'
      );
      process.exitCode = 1;
      return;
    }

    validResult = res;
    check('statistik lengkap \u2192 200', res.status === 200, `status=${res.status}`);
    check('status body = success', res.body?.status === 'success');
    check(
      'source bernilai gemini atau fallback',
      res.body?.source === 'gemini' || res.body?.source === 'fallback',
      String(res.body?.source)
    );
    check('kelima field terisi string tidak kosong', checkFiveStrings(res.body?.data));
    check(
      'meta memuat attempts & latency_ms',
      typeof res.body?.meta?.attempts === 'number' &&
        typeof res.body?.meta?.latency_ms === 'number'
    );

    if (process.env.GEMINI_API_KEY) {
      console.log(
        `     info: source=${res.body?.source}, fallback_reason=${res.body?.meta?.fallback_reason ?? '-'}`
      );
    }
  }

  // 2. Field tidak lengkap
  console.log('\nValidasi input');
  {
    const payload = { ...VALID_PAYLOAD };
    delete payload.skor_silhouette;
    const res = await post(payload);
    check('field kurang \u2192 400', res.status === 400, `status=${res.status}`);
    check(
      'detail error menyebut skor_silhouette',
      Array.isArray(res.body?.errors) &&
        res.body.errors.some((e) => e.field === 'skor_silhouette')
    );
  }

  {
    const payload = { ...VALID_PAYLOAD, jumlah_rendah: 10 };
    const res = await post(payload);
    check('jumlah klaster tidak konsisten \u2192 400', res.status === 400, `status=${res.status}`);
    check(
      'pesan menyebut ketidakcocokan total',
      /tidak sama dengan total_siswa/i.test(
        JSON.stringify(res.body?.errors ?? res.body?.message ?? '')
      )
    );
  }

  {
    const payload = { ...VALID_PAYLOAD, total_siswa: 2, jumlah_tinggi: 1, jumlah_sedang: 1, jumlah_rendah: 0 };
    const res = await post(payload);
    check('total_siswa = 2 \u2192 400', res.status === 400, `status=${res.status}`);
  }

  {
    const payload = { ...VALID_PAYLOAD, rata_rata_nilai: 150 };
    const res = await post(payload);
    check('rata_rata_nilai = 150 \u2192 400', res.status === 400, `status=${res.status}`);
  }

  // 3. Guard privasi
  console.log('\nGuard privasi');
  {
    const res = await post({ ...VALID_PAYLOAD, nis: 'NIS-1001', nama_lengkap: 'Ahmad' });
    check('payload berisi nis/nama_lengkap \u2192 400', res.status === 400, `status=${res.status}`);
    check(
      'pesan menegaskan data pribadi dilarang',
      /data pribadi|statistik agregat/i.test(String(res.body?.message))
    );
  }

  {
    const res = await post({
      ...VALID_PAYLOAD,
      students: [{ nis: 'NIS-1001', nama_lengkap: 'Ahmad' }],
    });
    check('payload berisi array siswa \u2192 400', res.status === 400, `status=${res.status}`);
  }

  // 4. Content-Type salah
  console.log('\nFormat request');
  {
    const res = await post('{}', { headers: { 'Content-Type': 'text/plain' } });
    check('Content-Type text/plain \u2192 415', res.status === 415, `status=${res.status}`);
  }

  // 5. Rate limit (10 permintaan/menit per IP)
  console.log('\nPembatas laju (10 permintaan/menit)');
  {
    let success = 0;
    let limited = 0;
    let firstLimitedBody = null;

    // Kirim paralel: dengan GEMINI_API_KEY terisi, satu request bisa memakan
    // beberapa detik. Jika dijalankan berurutan, 12 request melampaui jendela
    // 60 detik dan bucket rate limit sudah reset sebelum tes selesai.
    const responses = await Promise.all(
      Array.from({ length: 12 }, () =>
        post(VALID_PAYLOAD, { ip: RATE_LIMIT_IP })
      )
    );
    for (const res of responses) {
      if (res.status === 200) success++;
      if (res.status === 429) {
        limited++;
        if (!firstLimitedBody) firstLimitedBody = res;
      }
    }

    check('permintaan berlebih dibatasi \u2192 429', limited >= 1, `429=${limited}`);
    check('tepat 10 permintaan diloloskan', success === 10, `200=${success}`);
    check(
      'respons 429 menyertakan retry_after_seconds',
      typeof firstLimitedBody?.body?.retry_after_seconds === 'number'
    );
    check(
      'header Retry-After tersedia',
      Boolean(firstLimitedBody?.retryAfter)
    );
  }

  // Ringkasan
  console.log(`\n${'='.repeat(58)}`);
  console.log(`Hasil: ${passed} lulus, ${failed} gagal (total ${passed + failed})`);
  if (failed > 0) {
    console.log('\nYang gagal:');
    failures.forEach((item) => console.log(`  - ${item}`));
  }
  console.log('='.repeat(58));

  if (validResult?.body?.source === 'fallback' && !process.env.GEMINI_API_KEY) {
    console.log(
      '\nCatatan: GEMINI_API_KEY kosong, sehingga yang diuji adalah mode fallback.'
    );
    console.log(
      'Isi GEMINI_API_KEY di .env.local lalu restart server untuk menguji pemanggilan Gemini.'
    );
  }
}

main()
  .catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    if (/fetch failed|ECONNREFUSED|ENOTFOUND/i.test(message)) {
      console.error(`\nTidak dapat menghubungi ${BASE_URL}. Jalankan \`npm run dev\` dahulu.`);
    } else {
      console.error(`\nError tak terduga: ${message}`);
    }
    process.exitCode = 1;
  })
  .finally(() => {
    if (failed > 0) process.exitCode = 1;
  });
