import { Exam, StudentSubmission, StudentUser, TeacherUser } from './types';
import { INITIAL_EXAMS, INITIAL_STUDENTS, INITIAL_TEACHERS, INITIAL_SUBMISSIONS } from './store';

const CLOUD_SYNC_URL = process.env.NEXT_PUBLIC_CLOUD_DB_URL || '';

export interface CloudDatabasePayload {
  exams: Exam[];
  activeExamId: string;
  students: StudentUser[];
  teachers: TeacherUser[];
  submissions: StudentSubmission[];
  version?: string;
  lastUpdated: string;
}

/**
 * Fetch latest database state from Cloud (via Server-Side Proxy to prevent CORS errors)
 * Works across ALL student and teacher devices automatically.
 */
export async function fetchFromCloudDatabase(): Promise<CloudDatabasePayload | null> {
  const targetUrl = typeof window !== 'undefined'
    ? localStorage.getItem('cbt_cloud_db_url') || CLOUD_SYNC_URL
    : CLOUD_SYNC_URL;

  try {
    // 1. Primary: Use Next.js Server-Side Proxy Route (Always query server)
    const proxyRes = await fetch('/api/sync/cloud', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: targetUrl || undefined,
        action: 'fetch',
      }),
      cache: 'no-store',
    });

    if (proxyRes.ok) {
      const proxyResult = await proxyRes.json();
      if (proxyResult.success && proxyResult.data && proxyResult.data.exams) {
        const data: CloudDatabasePayload = proxyResult.data;
        if (typeof window !== 'undefined') {
          localStorage.setItem('cbt_all_exam_packages', JSON.stringify(data.exams));
          if (data.students) localStorage.setItem('cbt_master_students', JSON.stringify(data.students));
          if (data.teachers) localStorage.setItem('cbt_master_teachers', JSON.stringify(data.teachers));
          if (data.submissions) localStorage.setItem('cbt_all_submissions', JSON.stringify(data.submissions));
          if (data.activeExamId) {
            const active = data.exams.find((e: Exam) => e.id === data.activeExamId) || data.exams[0];
            localStorage.setItem('cbt_active_exam', JSON.stringify(active));
          }
          if (proxyResult.configuredUrl) {
            localStorage.setItem('cbt_cloud_db_url', proxyResult.configuredUrl);
          }
        }
        return data;
      }
    }
  } catch (err) {
    console.warn('Cloud DB proxy fetch error, attempting direct fallback...', err);
  }

  // 2. Secondary Direct Fallback (if targetUrl is available locally)
  if (targetUrl) {
    try {
      const directRes = await fetch(targetUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        cache: 'no-store',
      });
      if (directRes.ok) {
        const data: CloudDatabasePayload = await directRes.json();
        if (data && data.exams) {
          if (typeof window !== 'undefined') {
            localStorage.setItem('cbt_all_exam_packages', JSON.stringify(data.exams));
            if (data.students) localStorage.setItem('cbt_master_students', JSON.stringify(data.students));
            if (data.teachers) localStorage.setItem('cbt_master_teachers', JSON.stringify(data.teachers));
            if (data.submissions) localStorage.setItem('cbt_all_submissions', JSON.stringify(data.submissions));
          }
          return data;
        }
      }
    } catch (directErr) {
      console.warn('Cloud DB direct fetch fallback failed:', directErr);
    }
  }

  return null;
}

/**
 * Record a single student submission directly to Cloud Database in real-time
 */
export async function recordStudentSubmissionToCloud(
  submission: StudentSubmission
): Promise<{ success: boolean; message: string }> {
  const targetUrl =
    (typeof window !== 'undefined' ? localStorage.getItem('cbt_cloud_db_url') : '') ||
    CLOUD_SYNC_URL;

  try {
    const proxyRes = await fetch('/api/sync/cloud', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: targetUrl || undefined,
        action: 'append_submission',
        submission,
      }),
    });

    if (proxyRes.ok) {
      const result = await proxyRes.json();
      return {
        success: true,
        message: result.message || 'Hasil ujian berhasil disimpan ke database cloud!',
      };
    }
  } catch (err: any) {
    console.warn('Failed to stream submission to cloud proxy:', err);
  }

  return {
    success: false,
    message: 'Hasil ujian tersimpan di perangkat lokal.',
  };
}

/**
 * Push current database state to Cloud (via Server-Side Proxy to prevent CORS errors)
 */
export async function pushToCloudDatabase(
  customUrl?: string
): Promise<{ success: boolean; message: string }> {
  const targetUrl =
    customUrl ||
    (typeof window !== 'undefined' ? localStorage.getItem('cbt_cloud_db_url') : '') ||
    CLOUD_SYNC_URL;

  try {
    let exams: Exam[] = INITIAL_EXAMS;
    let students: StudentUser[] = INITIAL_STUDENTS;
    let teachers: TeacherUser[] = INITIAL_TEACHERS;
    let submissions: StudentSubmission[] = INITIAL_SUBMISSIONS;
    let activeExamId = INITIAL_EXAMS[0].id;

    if (typeof window !== 'undefined') {
      const rawExams = localStorage.getItem('cbt_all_exam_packages');
      if (rawExams) exams = JSON.parse(rawExams);

      const rawStudents = localStorage.getItem('cbt_master_students');
      if (rawStudents) students = JSON.parse(rawStudents);

      const rawTeachers = localStorage.getItem('cbt_master_teachers');
      if (rawTeachers) teachers = JSON.parse(rawTeachers);

      const rawSubs = localStorage.getItem('cbt_all_submissions');
      if (rawSubs) submissions = JSON.parse(rawSubs);

      const rawActive = localStorage.getItem('cbt_active_exam');
      if (rawActive) activeExamId = JSON.parse(rawActive).id;
    }

    const payload: CloudDatabasePayload = {
      exams,
      activeExamId,
      students,
      teachers,
      submissions,
      version: '2.0-scalable',
      lastUpdated: new Date().toISOString(),
    };

    // 1. Primary: Use Next.js Server-Side Proxy Route (Immune to CORS and 302 issues)
    const proxyRes = await fetch('/api/sync/cloud', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: targetUrl || undefined,
        action: 'push',
        payload,
      }),
    });

    const proxyResult = await proxyRes.json().catch(() => null);

    if (proxyRes.ok && proxyResult?.success) {
      if (typeof window !== 'undefined' && proxyResult.configuredUrl) {
        localStorage.setItem('cbt_cloud_db_url', proxyResult.configuredUrl);
      }
      return {
        success: true,
        message: proxyResult.message || 'Semua data paket soal, guru, siswa, dan nilai berhasil disimpan ke Google Cloud Database!',
      };
    } else if (proxyResult?.error) {
      throw new Error(proxyResult.error);
    }

    // 2. Direct Fallback if targetUrl provided and proxy returned non-200
    if (targetUrl) {
      const directRes = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });

      if (!directRes.ok) {
        throw new Error(`HTTP ${directRes.status}: ${directRes.statusText}`);
      }

      return {
        success: true,
        message: 'Semua paket soal, data guru, siswa, dan nilai berhasil disimpan permanen ke Google Cloud Database!',
      };
    }

    throw new Error('URL Cloud Database belum dikonfigurasi.');
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal menyimpan ke Cloud: ${err.message}`,
    };
  }
}
