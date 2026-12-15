/* global process, console, navigator, localStorage, indexedDB, fetch, document, window */
/**
 * RA-CBT End-to-End Test: Offline PWA exam journey, interrupted sync recovery,
 * proctor role authorization, and mobile viewport overflow checks.
 *
 * Usage:
 *   1. npm run build && npx next start -p 3100
 *   2. E2E_BASE_URL=http://localhost:3100 SCREENSHOT_DIR=/abs/dir node tests/e2e-offline-and-mobile.mjs
 *
 * Uses playwright-core with the locally installed Google Chrome binary.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3100';
const SHOT_DIR = process.env.SCREENSHOT_DIR || path.resolve('e2e-screenshots');
const CHROME =
  process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const EXAM_ID = 'exam-smp-mat-01';
const EXAM_CODE = 'MAT-VIII-ASTS';
const EXAM_TOKEN = 'RAMAT8';

fs.mkdirSync(SHOT_DIR, { recursive: true });

const results = [];
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function step(name, fn) {
  try {
    const detail = await fn();
    record(name, true, typeof detail === 'string' ? detail : '');
  } catch (err) {
    record(name, false, err instanceof Error ? err.message.split('\n')[0] : String(err));
  }
}

async function loginStudent(page, nisn = '0081234006', pin = '1234') {
  await page.goto(`${BASE}/login?role=student`, { waitUntil: 'networkidle' });
  await page.fill('#student-nisn', nisn);
  await page.fill('#student-pin', pin);
  await page.click('form button[type="submit"]');
  await page.waitForURL('**/student', { timeout: 20000 });
}

async function loginStaff(page, role, username, password) {
  await page.goto(`${BASE}/login?role=${role}`, { waitUntil: 'networkidle' });
  await page.fill('#staff-identifier', username);
  await page.fill('#staff-password', password);
  await page.click('form button[type="submit"]');
}

async function answerFirstOptionOnCurrentQuestion(page) {
  const radio = page.locator('[role="radiogroup"] [role="radio"]').first();
  await radio.click();
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

try {
  // -------------------------------------------------------------------------
  // A. Full offline student journey with interrupted sync recovery
  // -------------------------------------------------------------------------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

  await step('A1. Landing page renders redesigned role portal', async () => {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(SHOT_DIR, 'landing_desktop.png'), fullPage: true });
  });

  await step('A2. Student login (NISN + PIN) reaches /student', async () => {
    await loginStudent(page);
  });

  await step('A3. Service Worker registers and controls the student shell', async () => {
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload({ waitUntil: 'networkidle' });
    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    assert.equal(controlled, true, 'service worker should control page after reload');
  });

  await step('A4. Warm exam route chunks online (no submission)', async () => {
    // Visit the exam shell once online so JS chunks land in the SW static cache.
    await page.evaluate(
      ({ examId }) => {
        const raw = localStorage.getItem('cbt_auth_session');
        const sess = raw ? JSON.parse(raw) : null;
        const u = sess?.user ?? {};
        localStorage.setItem(
          'cbt_student_session',
          JSON.stringify({
            studentName: u.name,
            studentId: u.nisn,
            studentClass: u.className,
            schoolId: u.schoolId,
            examId,
          })
        );
      },
      { examId: EXAM_ID }
    );
    await page.goto(`${BASE}/exam/${EXAM_ID}`, { waitUntil: 'networkidle' });
    await page.locator('[role="radiogroup"]').waitFor({ timeout: 20000 });
    // Clear the online draft so the offline attempt starts clean
    await page.evaluate((examId) => {
      localStorage.removeItem(`cbt_answers_${examId}`);
      localStorage.removeItem(`cbt_elapsed_${examId}`);
    }, EXAM_ID);
    await page.goto(`${BASE}/student`, { waitUntil: 'networkidle' });
  });

  await step('A5. "Unduh Paket Offline" produces Offline Ready badge', async () => {
    const card = page.locator('div.cursor-pointer', { hasText: EXAM_CODE }).first();
    await card.getByRole('button', { name: /Unduh Paket Offline|Perbarui Paket Offline/ }).click();
    await card.getByText('Offline Ready').waitFor({ timeout: 30000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'student_offline_ready.png'), fullPage: true });
    return 'badge visible';
  });

  await step('A6. Student payload in IndexedDB contains no answer keys', async () => {
    const leaked = await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('ra_cbt_offline_v1');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('packages', 'readonly');
            const all = tx.objectStore('packages').getAll();
            all.onsuccess = () => {
              const text = JSON.stringify(all.result);
              resolve({
                count: all.result.length,
                hasKey: text.includes('correctOptionId') || text.includes('explanation'),
              });
            };
          };
        })
    );
    assert.ok(leaked.count >= 1, 'package stored');
    assert.equal(leaked.hasKey, false, 'no correctOptionId/explanation in IndexedDB');
  });

  await step('A7. Exam starts with network fully OFFLINE via token form', async () => {
    await ctx.setOffline(true);
    await page.fill('#exam-room-token', EXAM_TOKEN);
    await page.click('form button[type="submit"]');
    await page.waitForURL(`**/exam/${EXAM_ID}**`, { timeout: 20000 });
    await page.locator('[role="radiogroup"]').waitFor({ timeout: 20000 });
    const online = await page.evaluate(() => navigator.onLine);
    assert.equal(online, false);
  });

  let chosenFirstText = '';
  await step('A8. Answers selected offline persist after reload while offline', async () => {
    await answerFirstOptionOnCurrentQuestion(page);
    chosenFirstText = (await page.locator('[role="radio"][aria-checked="true"]').first().innerText()).trim();
    await page.getByRole('button', { name: /Selanjutnya/ }).click();
    await answerFirstOptionOnCurrentQuestion(page);
    await page.getByRole('button', { name: /Ragu-ragu/ }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOT_DIR, 'exam_offline_desktop.png'), fullPage: true });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[role="radiogroup"]').waitFor({ timeout: 20000 });
    // After reload, attempt resumes on question 2 with doubt flag; go back to Q1
    const doubtPressed = await page
      .getByRole('button', { name: /Ragu-ragu/ })
      .getAttribute('aria-pressed');
    assert.equal(doubtPressed, 'true', 'doubt flag on Q2 persisted');
    await page.getByRole('button', { name: /Sebelumnya/ }).click();
    const checkedText = (
      await page.locator('[role="radio"][aria-checked="true"]').first().innerText()
    ).trim();
    assert.equal(checkedText, chosenFirstText, 'Q1 answer persisted after offline reload');
  });

  await step('A9. Offline submission shows "Lembar Jawaban Tersimpan Lokal" + Pending Sync', async () => {
    await page.getByRole('button', { name: /Selesai & Kumpulkan Ujian/ }).click();
    await page.getByRole('button', { name: /Simpan & Selesai Offline/ }).click();
    await page.getByText('Lembar Jawaban Tersimpan Lokal!').waitFor({ timeout: 15000 });
    await page.getByText('Pending Sync').first().waitFor();
    await page.screenshot({ path: path.join(SHOT_DIR, 'exam_submitted_pending_sync.png'), fullPage: true });
  });

  await step('A10. Interrupted sync (server unreachable) keeps attempt queued locally', async () => {
    await ctx.setOffline(false);
    await ctx.route('**/api/offline/sync', (route) => route.abort('connectionreset'));
    await page.getByRole('button', { name: /Sinkronkan & Lihat Nilai Sekarang/ }).click();
    await page.waitForTimeout(1500);
    const queue = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open('ra_cbt_offline_v1');
          req.onsuccess = () => {
            const all = req.result.transaction('sync_queue').objectStore('sync_queue').getAll();
            all.onsuccess = () => resolve(all.result.map((q) => ({ status: q.status, retry: q.retryCount })));
          };
        })
    );
    assert.ok(queue.length >= 1);
    assert.equal(queue[0].status, 'pending_sync', 'still pending after interrupted sync');
    assert.ok(queue[0].retry >= 1, 'retry counter incremented');
    await ctx.unroute('**/api/offline/sync');
    return `retryCount=${queue[0].retry}`;
  });

  await step('A11. Reconnection sync is graded on server and opens Rapor Pintar', async () => {
    await page.getByRole('button', { name: /Sinkronkan & Lihat Nilai Sekarang/ }).click();
    await page.waitForURL('**/report/**', { timeout: 20000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(SHOT_DIR, 'report_after_sync.png'), fullPage: true });
    const queue = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open('ra_cbt_offline_v1');
          req.onsuccess = () => {
            const all = req.result.transaction('sync_queue').objectStore('sync_queue').getAll();
            all.onsuccess = () => resolve(all.result.map((q) => q.status));
          };
        })
    );
    assert.deepEqual(queue, ['synced']);
    return page.url().replace(BASE, '');
  });

  await step('A12. Duplicate sync replay against live server returns duplicate:true', async () => {
    const replay = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open('ra_cbt_offline_v1');
          req.onsuccess = () => {
            const all = req.result.transaction('sync_queue').objectStore('sync_queue').getAll();
            all.onsuccess = async () => {
              const item = all.result[0];
              const res = await fetch('/api/offline/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  attemptId: 'replay-attempt',
                  idempotencyKey: item.idempotencyKey,
                  lease: item.lease,
                  answers: item.answers,
                  startedAt: item.startedAt,
                  submittedAt: item.submittedAt,
                  monotonicDurationSeconds: item.monotonicDurationSeconds,
                  violationCount: 0,
                  violationLogs: [],
                }),
              });
              const json = await res.json();
              resolve({ status: res.status, duplicate: json.duplicate ?? json.data?.duplicate });
            };
          };
        })
    );
    assert.equal(replay.status, 200);
    assert.equal(replay.duplicate, true);
  });

  await step('A13. GET /api/exams student payload has no answer keys', async () => {
    const res = await page.request.get(`${BASE}/api/exams?id=${EXAM_ID}`);
    const text = await res.text();
    assert.equal(res.status(), 200);
    assert.equal(text.includes('correctOptionId'), false);
    assert.equal(text.includes('"explanation"'), false);
  });

  await step('A14. Student is blocked from /proctor console', async () => {
    await page.goto(`${BASE}/proctor`, { waitUntil: 'networkidle' });
    await page.getByRole('alert').getByText(/tidak diizinkan/i).waitFor({ timeout: 10000 });
    const api = await page.request.get(`${BASE}/api/proctor/sessions`, {
      headers: { 'x-cbt-actor-role': 'murid', 'x-cbt-actor-id': 'stu-06' },
    });
    assert.equal(api.status(), 403);
  });

  if (pageErrors.length) {
    record('A15. No uncaught page errors during journey', false, pageErrors.slice(0, 3).join(' | '));
  } else {
    record('A15. No uncaught page errors during journey', true);
  }
  await ctx.close();

  // -------------------------------------------------------------------------
  // B. Proctor + teacher authorization and redesigned staff screenshots
  // -------------------------------------------------------------------------
  const staffCtx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const staff = await staffCtx.newPage();

  await step('B1. Teacher (guru) is blocked from /proctor', async () => {
    try {
      await loginStaff(staff, 'teacher', 'guru', 'password123');
      await staff.waitForURL('**/teacher', { timeout: 20000 });
      await staff.waitForLoadState('networkidle');
      await staff.screenshot({ path: path.join(SHOT_DIR, 'teacher_dashboard.png'), fullPage: true });
      await staff.goto(`${BASE}/teacher/editor`, { waitUntil: 'networkidle' });
      await staff.screenshot({ path: path.join(SHOT_DIR, 'teacher_editor.png'), fullPage: true });
      await staff.goto(`${BASE}/proctor`, { waitUntil: 'networkidle' });
      await staff.locator('main').getByText(/tidak memiliki hak akses|tanpa penugasan Proktor/i).waitFor({ timeout: 10000 });
      const api = await staff.request.get(`${BASE}/api/proctor/sessions`, {
        headers: { 'x-cbt-actor-role': 'guru', 'x-cbt-actor-id': 'tch-01', 'x-cbt-actor-username': 'guru' },
      });
      assert.equal(api.status(), 403);
    } finally {
      await staff.evaluate(() => localStorage.clear());
    }
  });

  await step('B2. Proctor accesses /proctor and session detail without answer keys', async () => {
    try {
      await loginStaff(staff, 'proctor', 'proktor', 'password123');
      await staff.waitForURL('**/proctor', { timeout: 20000 });
      await staff.getByText('Pusat Kendali Pengawas Ruang Ujian').waitFor({ timeout: 15000 });
      await staff.screenshot({ path: path.join(SHOT_DIR, 'proctor_overview.png'), fullPage: true });
      await staff.goto(`${BASE}/proctor/sessions/sess-smpn1-mat-01`, { waitUntil: 'networkidle' });
      await staff.waitForTimeout(1000);
      await staff.screenshot({ path: path.join(SHOT_DIR, 'proctor_session_detail.png'), fullPage: true });
      const api = await staff.request.get(`${BASE}/api/proctor/sessions`, {
        headers: { 'x-cbt-actor-role': 'proktor', 'x-cbt-actor-id': 'prc-01', 'x-cbt-actor-username': 'proktor' },
      });
      assert.equal(api.status(), 200);
      const body = await api.text();
      assert.equal(body.includes('correctOptionId'), false);
    } finally {
      await staff.evaluate(() => localStorage.clear());
    }
  });

  await step('B3. School admin dashboard + platform login render', async () => {
    try {
      await loginStaff(staff, 'school_admin', 'admin', 'admin123');
      await staff.waitForURL('**/school', { timeout: 20000 });
      await staff.waitForLoadState('networkidle');
      await staff.screenshot({ path: path.join(SHOT_DIR, 'school_admin.png'), fullPage: true });
      await staff.goto(`${BASE}/platform/login`, { waitUntil: 'networkidle' });
      await staff.screenshot({ path: path.join(SHOT_DIR, 'platform_login.png'), fullPage: true });
    } finally {
      await staff.evaluate(() => localStorage.clear());
    }
  });
  await staffCtx.close();

  // -------------------------------------------------------------------------
  // C. Mobile viewport overflow checks at 320 / 375 / 390 px
  // -------------------------------------------------------------------------
  const widths = [320, 375, 390];
  for (const width of widths) {
    const mctx = await browser.newContext({
      viewport: { width, height: 760 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const m = await mctx.newPage();

    const checkOverflow = async (label, url, setup) => {
      await step(`C. ${width}px no horizontal overflow: ${label}`, async () => {
        if (setup) await setup();
        await m.goto(`${BASE}${url}`, { waitUntil: 'networkidle' });
        await m.waitForTimeout(500);
        const dims = await m.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
        }));
        if (width === 375) {
          await m.screenshot({
            path: path.join(SHOT_DIR, `mobile375_${label.replace(/[^a-z0-9]+/gi, '_')}.png`),
            fullPage: false,
          });
        }
        assert.ok(dims.sw <= dims.iw, `scrollWidth ${dims.sw} > innerWidth ${dims.iw}`);
        return `${dims.sw}/${dims.iw}`;
      });
    };

    await checkOverflow('landing', '/');
    await checkOverflow('platform_login', '/platform/login');
    await step(`C. ${width}px login as student`, async () => {
      await loginStudent(m);
    });
    await checkOverflow('student', '/student');
    await checkOverflow('exam', `/exam/${EXAM_ID}`, async () => {
      await m.evaluate(() => {
        const raw = localStorage.getItem('cbt_auth_session');
        const u = raw ? JSON.parse(raw).user : {};
        localStorage.setItem(
          'cbt_student_session',
          JSON.stringify({ studentName: u.name, studentId: u.nisn, studentClass: u.className })
        );
      });
    });
    await step(`C. ${width}px exam touch targets >= 44px`, async () => {
      const heights = await m.$$eval(
        'nav[aria-label="Navigasi pengerjaan soal"] button, [role="radio"]',
        (els) => els.map((e) => Math.round(e.getBoundingClientRect().height))
      );
      assert.ok(heights.length > 0);
      assert.ok(heights.every((h) => h >= 44), `heights: ${heights.join(',')}`);
      return `min=${Math.min(...heights)}px`;
    });
    await step(`C. ${width}px switch to staff session`, async () => {
      await m.evaluate(() => localStorage.clear());
      await loginStaff(m, 'school_admin', 'admin', 'admin123');
      await m.waitForURL('**/school', { timeout: 20000 });
    });
    await checkOverflow('school', '/school');
    await checkOverflow('proctor', '/proctor');
    await checkOverflow('teacher_editor', '/teacher/editor');
    await mctx.close();
  }
} finally {
  await browser.close();
}

const passed = results.filter((r) => r.ok).length;
const failed = results.length - passed;
console.log(`\nE2E summary: ${passed} passed, ${failed} failed, ${results.length} total`);
fs.writeFileSync(path.join(SHOT_DIR, 'e2e-results.json'), JSON.stringify(results, null, 2));
process.exit(failed > 0 ? 1 : 0);
