import { Exam, StudentSubmission, StudentUser, ExamPsychometricSummary } from './types';
import { INITIAL_EXAMS, INITIAL_STUDENTS, INITIAL_SUBMISSIONS } from './store';

const CLOUD_SYNC_URL = process.env.NEXT_PUBLIC_CLOUD_DB_URL || '';

export interface CloudDatabasePayload {
  exams: Exam[];
  activeExamId: string;
  students: StudentUser[];
  submissions: StudentSubmission[];
  lastUpdated: string;
}

/**
 * Fetch latest database state from Cloud (Google Sheets / REST Webhook)
 */
export async function fetchFromCloudDatabase(): Promise<CloudDatabasePayload | null> {
  const url = typeof window !== 'undefined'
    ? localStorage.getItem('cbt_cloud_db_url') || CLOUD_SYNC_URL
    : CLOUD_SYNC_URL;

  if (!url) return null;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      cache: 'no-store',
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.exams && Array.isArray(data.exams)) {
      // Synchronize to local browser cache
      if (typeof window !== 'undefined') {
        localStorage.setItem('cbt_all_exam_packages', JSON.stringify(data.exams));
        if (data.students) localStorage.setItem('cbt_master_students', JSON.stringify(data.students));
        if (data.submissions) localStorage.setItem('cbt_all_submissions', JSON.stringify(data.submissions));
        if (data.activeExamId) {
          const active = data.exams.find((e: Exam) => e.id === data.activeExamId) || data.exams[0];
          localStorage.setItem('cbt_active_exam', JSON.stringify(active));
        }
      }
      return data;
    }
  } catch (err) {
    console.warn('Cloud DB fetch error:', err);
  }
  return null;
}

/**
 * Push current database state to Cloud (Google Sheets / REST Webhook)
 */
export async function pushToCloudDatabase(
  customUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url =
    customUrl ||
    (typeof window !== 'undefined' ? localStorage.getItem('cbt_cloud_db_url') : '') ||
    CLOUD_SYNC_URL;

  if (!url) {
    return {
      success: false,
      message: 'URL Cloud Database belum dikonfigurasi. Silakan masukkan Google Apps Script Web App URL di menu Sinkronisasi Cloud.',
    };
  }

  try {
    let exams: Exam[] = INITIAL_EXAMS;
    let students: StudentUser[] = INITIAL_STUDENTS;
    let submissions: StudentSubmission[] = INITIAL_SUBMISSIONS;
    let activeExamId = INITIAL_EXAMS[0].id;

    if (typeof window !== 'undefined') {
      const rawExams = localStorage.getItem('cbt_all_exam_packages');
      if (rawExams) exams = JSON.parse(rawExams);

      const rawStudents = localStorage.getItem('cbt_master_students');
      if (rawStudents) students = JSON.parse(rawStudents);

      const rawSubs = localStorage.getItem('cbt_all_submissions');
      if (rawSubs) submissions = JSON.parse(rawSubs);

      const rawActive = localStorage.getItem('cbt_active_exam');
      if (rawActive) activeExamId = JSON.parse(rawActive).id;
    }

    const payload: CloudDatabasePayload = {
      exams,
      activeExamId,
      students,
      submissions,
      lastUpdated: new Date().toISOString(),
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    const data = await res.json().catch(() => ({}));
    return {
      success: true,
      message: data.message || 'Semua paket soal, data siswa, dan nilai berhasil disimpan ke Cloud Database secara permanen!',
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal menyimpan ke Cloud: ${err.message}`,
    };
  }
}
