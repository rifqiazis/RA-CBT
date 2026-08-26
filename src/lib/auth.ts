import { AuthSession, StudentUser, TeacherUser } from './types';
import { INITIAL_STUDENTS, INITIAL_TEACHERS } from './store';

const AUTH_STORAGE_KEY = 'cbt_auth_session';
const STUDENTS_STORAGE_KEY = 'cbt_master_students';

export function getStoredStudents(): StudentUser[] {
  if (typeof window === 'undefined') return INITIAL_STUDENTS;
  const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {}
  }
  return INITIAL_STUDENTS;
}

export function saveStoredStudents(students: StudentUser[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(students));
}

/**
 * Student Login using NISN & PIN
 */
export function loginStudent(nisn: string, pin: string): { success: boolean; message: string; session?: AuthSession } {
  const students = getStoredStudents();
  const student = students.find(
    (s) => s.nisn.trim().toLowerCase() === nisn.trim().toLowerCase()
  );

  if (!student) {
    return {
      success: false,
      message: 'NISN tidak terdaftar di sistem. Silakan hubungi proktor/guru Anda.',
    };
  }

  if (!student.isActive) {
    return {
      success: false,
      message: 'Akun siswa Anda sedang dinonaktifkan. Hubungi guru kelas.',
    };
  }

  // Check PIN (default: 1234 or matched)
  if (student.pin && student.pin !== pin.trim()) {
    return {
      success: false,
      message: 'PIN / Password salah. Silakan coba lagi (Default: 1234).',
    };
  }

  const session: AuthSession = {
    user: {
      ...student,
      role: 'murid',
    },
    token: `token_stu_${Date.now()}`,
    expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
  };

  if (typeof window !== 'undefined') {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    // Also set legacy student session for CBT room compatibility
    localStorage.setItem(
      'cbt_student_session',
      JSON.stringify({
        studentName: student.name,
        studentId: student.nisn,
        studentClass: student.className,
      })
    );
  }

  return {
    success: true,
    message: `Selamat datang, ${student.name}!`,
    session,
  };
}

/**
 * Teacher Login using NIP / Username & Password
 */
export function loginTeacher(
  usernameOrNip: string,
  password: string
): { success: boolean; message: string; session?: AuthSession } {
  const query = usernameOrNip.trim().toLowerCase();
  const teacher = INITIAL_TEACHERS.find(
    (t) => t.username.toLowerCase() === query || t.nip.toLowerCase() === query
  );

  // Check valid teacher
  if (!teacher && query !== 'admin' && query !== 'guru') {
    return {
      success: false,
      message: 'Username / NIP tidak terdaftar sebagai pengajar.',
    };
  }

  // Password validation (default standard: admin123 or guru123)
  if (password !== 'admin123' && password !== 'guru123' && password !== '123456') {
    return {
      success: false,
      message: 'Kata sandi pengajar salah. (Default: admin123).',
    };
  }

  const activeTeacher: TeacherUser = teacher || {
    id: 'tch-custom',
    nip: '198801012015011001',
    name: 'Pengajar RA-CBT',
    username: query,
    role: 'guru',
  };

  const session: AuthSession = {
    user: activeTeacher,
    token: `token_tch_${Date.now()}`,
    expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
  };

  if (typeof window !== 'undefined') {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }

  return {
    success: true,
    message: `Selamat datang, ${activeTeacher.name}!`,
    session,
  };
}

/**
 * Get current authenticated session
 */
export function getAuthSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const session: AuthSession = JSON.parse(raw);
    if (new Date(session.expiresAt) < new Date()) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return session;
  } catch (e) {
    return null;
  }
}

/**
 * Logout current user
 */
export function logout(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem('cbt_student_session');
}
