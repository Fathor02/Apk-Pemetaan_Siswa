#!/usr/bin/env node
/**
 * Uji otomatis API v1 EduCluster.
 *
 * Jalankan server lebih dulu (`npm run dev`), lalu:
 *   npm run verify:api
 *   npm run verify:api -- https://pemetaansiswa-ten.vercel.app
 *
 * API key dibaca dari .env.local (INTERNAL_API_KEY) atau environment variable.
 * Skrip ini membuat data uji berawalan `TEST-API-V1-` lalu menghapusnya lagi
 * di akhir (cleanup), sehingga tidak mengotori database.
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
      const key = match[1];
      if (process.env[key] !== undefined) continue;
      process.env[key] = match[2].trim().replace(/^['"]|['"]$/g, '');
    }
  } catch {
    // .env.local opsional (mis. saat menguji URL produksi).
  }
}

loadEnvLocal();

const BASE_URL = (
  process.argv[2] ||
  process.env.API_BASE_URL ||
  'http://localhost:3000'
).replace(/\/+$/, '');

const API_KEY = process.env.INTERNAL_API_KEY || '';
const TEST_NIS = 'TEST-API-V1-001';

let passed = 0;
let failed = 0;
const failures = [];
const createdIds = new Set();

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

function round2(value) {
  return Math.round(value * 100) / 100;
}

function expectedNilaiAkhir(harian, sts, asas) {
  return round2(0.3 * harian + 0.3 * sts + 0.4 * asas);
}

async function request(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  const finalHeaders = { ...headers };
  if (auth && API_KEY) finalHeaders['x-api-key'] = API_KEY;
  if (body !== undefined && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: finalHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  return { status: response.status, body: parsed };
}

async function scanSiswa(predicate) {
  const matches = [];
  let page = 1;

  for (;;) {
    const { status, body } = await request(`/api/v1/siswa?page=${page}&limit=100`);
    if (status !== 200 || !body?.data) return matches;

    for (const row of body.data) {
      if (predicate(row)) matches.push(row);
    }

    if (page >= (body.pagination?.total_pages || 0)) return matches;
    page++;
  }
}

async function findSiswaByNis(nis) {
  const matches = await scanSiswa((row) => row.nis === nis);
  return { found: matches[0] ?? null, occurrences: matches.length };
}

async function cleanup() {
  for (const id of createdIds) {
    try {
      await request(`/api/v1/siswa/${id}`, { method: 'DELETE' });
    } catch {
      // abaikan kegagalan cleanup
    }
  }
}

function requireServer() {
  if (!API_KEY) {
    console.error(
      'INTERNAL_API_KEY tidak ditemukan. Isi .env.local atau set environment variable.'
    );
    process.exit(1);
  }
}

async function main() {
  requireServer();
  console.log(`\nUji API v1 EduCluster \u2192 ${BASE_URL}\n`);

  // ---------- Autentikasi ----------
  console.log('Autentikasi API Key');
  {
    const res = await request('/api/v1/siswa?page=1&limit=1', { auth: false });
    check('Tanpa x-api-key \u2192 401', res.status === 401, `status=${res.status}`);
    check(
      'Pesan 401 sesuai kontrak',
      res.body?.message === 'Unauthorized: API Key tidak valid atau tidak ditemukan',
      String(res.body?.message)
    );
  }
  {
    const res = await request('/api/v1/siswa?page=1&limit=1', {
      auth: false,
      headers: { 'x-api-key': 'kunci-palsu' },
    });
    check('x-api-key salah \u2192 401', res.status === 401, `status=${res.status}`);
  }

  // ---------- GET / pagination ----------
  console.log('\nGET /api/v1/siswa (pagination)');
  let totalData = 0;
  {
    const res = await request('/api/v1/siswa?page=1&limit=5');
    check('page=1&limit=5 \u2192 200', res.status === 200, `status=${res.status}`);
    check('status body = success', res.body?.status === 'success');
    check('data berupa array', Array.isArray(res.body?.data));
    check(
      'jumlah baris \u2264 limit',
      Array.isArray(res.body?.data) && res.body.data.length <= 5,
      `len=${res.body?.data?.length}`
    );
    check('pagination.page = 1', res.body?.pagination?.page === 1);
    check('pagination.limit = 5', res.body?.pagination?.limit === 5);
    check(
      'pagination.total_pages konsisten',
      res.body?.pagination?.total_pages ===
        Math.ceil((res.body?.pagination?.total_data || 0) / 5),
      `total_data=${res.body?.pagination?.total_data}, total_pages=${res.body?.pagination?.total_pages}`
    );

    totalData = res.body?.pagination?.total_data || 0;

    const first = res.body?.data?.[0];
    check('setiap siswa memiliki array nilai', Array.isArray(first?.nilai));
    check(
      'rata_rata memuat 4 komponen',
      first?.rata_rata !== undefined &&
        ['nilai_harian', 'nilai_sts', 'nilai_asas', 'nilai_akhir'].every(
          (key) => typeof first.rata_rata[key] === 'number'
        )
    );
  }
  {
    const res = await request('/api/v1/siswa?page=1&limit=999');
    check(
      'limit=999 dibatasi menjadi 100 \u2192 200',
      res.status === 200 && res.body?.pagination?.limit === 100,
      `status=${res.status}, limit=${res.body?.pagination?.limit}`
    );
  }
  {
    const res = await request('/api/v1/siswa?page=abc');
    check('page=abc \u2192 400', res.status === 400, `status=${res.status}`);
    check(
      'detail error menyebut field page',
      Array.isArray(res.body?.errors) &&
        res.body.errors.some((e) => e.field === 'page')
    );
  }

  // ---------- POST ----------
  console.log('\nPOST /api/v1/siswa');
  const createPayload = {
    nis: TEST_NIS,
    nama_lengkap: 'Siswa Uji API',
    kelas: 'IX-Z',
    nilai: [
      {
        kode_mapel: 'TST-01',
        nama_mapel: 'Matematika Uji',
        nilai_harian: 88,
        nilai_sts: 84,
        nilai_asas: 90,
        semester: 1,
      },
      {
        kode_mapel: 'TST-02',
        nama_mapel: 'IPA Uji',
        nilai_harian: 80,
        nilai_sts: 82,
        nilai_asas: 86,
        semester: 1,
      },
    ],
  };

  let createdId = null;
  {
    const res = await request('/api/v1/siswa', { method: 'POST', body: createPayload });
    check('data valid \u2192 201', res.status === 201, `status=${res.status}`);
    check('status body = success', res.body?.status === 'success');
    check('nis tersimpan sesuai', res.body?.data?.nis === TEST_NIS);
    check(
      'semua nilai per mapel tersimpan',
      res.body?.data?.nilai?.length === 2,
      `len=${res.body?.data?.nilai?.length}`
    );

    const first = res.body?.data?.nilai?.find((n) => n.kode_mapel === 'TST-01');
    check(
      'nilai_akhir dihitung server (0.3/0.3/0.4)',
      first !== undefined &&
        Math.abs(first.nilai_akhir - expectedNilaiAkhir(88, 84, 90)) < 0.01,
      `dapat=${first?.nilai_akhir}, harap=${expectedNilaiAkhir(88, 84, 90)}`
    );
    check(
      'respons menyertakan ringkasan clustering',
      res.body?.clustering !== undefined &&
        typeof res.body.clustering.executed === 'boolean'
    );

    createdId = res.body?.data?.id ?? null;
    if (createdId) createdIds.add(createdId);
  }

  {
    const invalid = structuredClone(createPayload);
    invalid.nilai[0].nilai_sts = 150;
    const res = await request('/api/v1/siswa', { method: 'POST', body: invalid });
    check('nilai 150 \u2192 422', res.status === 422, `status=${res.status}`);
    check(
      'detail error per field (nilai[0].nilai_sts)',
      Array.isArray(res.body?.errors) &&
        res.body.errors.some((e) => e.field === 'nilai[0].nilai_sts'),
      JSON.stringify(res.body?.errors?.map((e) => e.field))
    );
  }

  {
    const invalid = structuredClone(createPayload);
    delete invalid.nama_lengkap;
    const res = await request('/api/v1/siswa', { method: 'POST', body: invalid });
    check('tanpa nama_lengkap \u2192 422', res.status === 422, `status=${res.status}`);
    check(
      'detail error menyebut nama_lengkap',
      Array.isArray(res.body?.errors) &&
        res.body.errors.some((e) => e.field === 'nama_lengkap')
    );
  }

  {
    const updated = structuredClone(createPayload);
    updated.nilai[0].nilai_asas = 95;
    const res = await request('/api/v1/siswa', { method: 'POST', body: updated });
    check('POST nis yang sama (upsert) \u2192 201', res.status === 201, `status=${res.status}`);

    const { found, occurrences } = await findSiswaByNis(TEST_NIS);
    check('nis tidak terduplikasi', found !== null && occurrences === 1, `jumlah=${occurrences}`);
    const mapel = found?.nilai?.find((n) => n.kode_mapel === 'TST-01');
    check(
      'nilai hasil upsert ikut berubah',
      mapel !== undefined && Math.abs(mapel.nilai_asas - 95) < 0.01,
      `nilai_asas=${mapel?.nilai_asas}`
    );
  }

  // ---------- PUT ----------
  console.log('\nPUT /api/v1/siswa/[id]');
  {
    const res = await request(
      '/api/v1/siswa/00000000-0000-4000-8000-000000000000',
      { method: 'PUT', body: { kelas: 'IX-Y' } }
    );
    check('id tidak ditemukan \u2192 404', res.status === 404, `status=${res.status}`);
  }

  if (createdId) {
    const res = await request(`/api/v1/siswa/${createdId}`, {
      method: 'PUT',
      body: {
        kelas: 'IX-Y',
        nilai: [
          {
            kode_mapel: 'TST-01',
            nama_mapel: 'Matematika Uji',
            nilai_harian: 70,
            nilai_sts: 75,
            nilai_asas: 80,
            semester: 1,
          },
        ],
      },
    });
    check('data valid \u2192 200', res.status === 200, `status=${res.status}`);
    check('kelas berubah', res.body?.data?.kelas === 'IX-Y');
    const mapel = res.body?.data?.nilai?.[0];
    check(
      'nilai_akhir dihitung ulang',
      mapel !== undefined && Math.abs(mapel.nilai_akhir - expectedNilaiAkhir(70, 75, 80)) < 0.01,
      `dapat=${mapel?.nilai_akhir}, harap=${expectedNilaiAkhir(70, 75, 80)}`
    );
    check(
      'nilai per mapel lama diganti (hanya 1 item)',
      res.body?.data?.nilai?.length === 1,
      `len=${res.body?.data?.nilai?.length}`
    );
  }

  if (createdId) {
    const res = await request(`/api/v1/siswa/${createdId}`, {
      method: 'PUT',
      body: {
        nilai: [
          {
            kode_mapel: 'TST-01',
            nama_mapel: 'Matematika Uji',
            nilai_harian: -5,
            nilai_sts: 75,
            nilai_asas: 80,
          },
        ],
      },
    });
    check('nilai negatif \u2192 422', res.status === 422, `status=${res.status}`);
    check(
      'detail error menyebut nilai[0].nilai_harian',
      Array.isArray(res.body?.errors) &&
        res.body.errors.some((e) => e.field === 'nilai[0].nilai_harian')
    );
  }

  // ---------- DELETE ----------
  console.log('\nDELETE /api/v1/siswa/[id]');
  {
    const res = await request(
      '/api/v1/siswa/00000000-0000-4000-8000-000000000000',
      { method: 'DELETE' }
    );
    check('id tidak ditemukan \u2192 404', res.status === 404, `status=${res.status}`);
  }

  if (createdId) {
    const res = await request(`/api/v1/siswa/${createdId}`, { method: 'DELETE' });
    check('hapus data uji \u2192 200', res.status === 200, `status=${res.status}`);
    createdIds.delete(createdId);

    const { found } = await findSiswaByNis(TEST_NIS);
    check('data benar-benar hilang setelah DELETE', found === null);

    const after = await request('/api/v1/siswa?page=1&limit=1');
    check(
      'total_data kembali seperti semula',
      (after.body?.pagination?.total_data || 0) === totalData,
      `sebelum=${totalData}, sesudah=${after.body?.pagination?.total_data}`
    );
  }

  // ---------- Hasil ----------
  console.log(`\n${'='.repeat(58)}`);
  console.log(`Hasil: ${passed} lulus, ${failed} gagal (total ${passed + failed})`);
  if (failed > 0) {
    console.log('\nYang gagal:');
    failures.forEach((item) => console.log(`  - ${item}`));
  }
  console.log('='.repeat(58));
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
  .finally(async () => {
    await cleanup();
    if (failed > 0) process.exitCode = 1;
  });
