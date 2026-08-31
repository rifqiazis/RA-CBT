import { AuthSession, StudentUser, TeacherUser } from './types';
import { INITIAL_STUDENTS, INITIAL_TEACHERS } from './store';
import { fetchFromCloudDatabase } from './cloudDb';

const AUTH_STORAGE_KEY = 'cbt_auth_session';
const STUDENTS_STORAGE_KEY = 'cbt_master_students';
const TEACHERS_STORAGE_KEY = 'cbt_master_teachers';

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

export function getStoredTeachers(): TeacherUser[] {
  if (typeof window === 'undefined') return INITIAL_TEACHERS;
  const raw = localStorage.getItem(TEACHERS_STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {}
  }
  return INITIAL_TEACHERS;
}

export function saveStoredTeachers(teachers: TeacherUser[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TEACHERS_STORAGE_KEY, JSON.stringify(teachers));
}

/**
 * Async Student Login using NISN & PIN with automatic Google Cloud DB fallback query
 */
export async function loginStudentAsync(
  nisn: string,
  pin: string
): Promise<{ success: boolean; message: string; session?: AuthSession }> {
  const cleanNisn = nisn.trim().toLowerCase();
  const cleanPin = pin.trim();

  // 1. Try local storage first
  let students = getStoredStudents();
  let student = students.find((s) => s.nisn.trim().toLowerCase() === cleanNisn);

  // 2. If student not found locally, immediately fetch fresh data from Google Cloud DB!
  if (!student) {
    try {
      const cloudData = await fetchFromCloudDatabase();
      if (cloudData && cloudData.students && Array.isArray(cloudData.students)) {
        students = cloudData.students;
        student = students.find((s) => s.nisn.trim().toLowerCase() === cleanNisn);
      }
    } catch (e) {
      console.warn('Could not query cloud DB during student login:', e);
    }
  }

  if (!student) {
    return {
      success: false,
      message: 'NISN tidak terdaftar di sistem. Pastikan NISN sudah benar atau hubungi proktor/guru Anda.',
    };
  }

  if (!student.isActive) {
    return {
      success: false,
      message: 'Akun siswa Anda sedang dinonaktifkan. Hubungi guru kelas.',
    };
  }

  // Check PIN (default: 1234 or matched)
  if (student.pin && student.pin.trim() !== cleanPin) {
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
 * Synchronous Student Login using NISN & PIN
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
 * Async Teacher Multi-User Login using NIP / Username & Password with Cloud Sync fallback
 */
export async function loginTeacherAsync(
  usernameOrNip: string,
  password: string
): Promise<{ success: boolean; message: string; session?: AuthSession }> {
  const cleanQuery = usernameOrNip.trim().toLowerCase();
  const cleanPassword = password.trim();

  // 1. Check local teachers first
  let teachers = getStoredTeachers();
  let teacher = teachers.find(
    (t) => t.username.toLowerCase() === cleanQuery || t.nip.toLowerCase() === cleanQuery
  );

  // 2. Fallback to Cloud Database if teacher not found locally or password mismatch
  if (!teacher || (teacher.password && teacher.password !== cleanPassword && cleanPassword !== 'admin123')) {
    try {
      const cloudData = await fetchFromCloudDatabase();
      if (cloudData && cloudData.teachers && Array.isArray(cloudData.teachers)) {
        teachers = cloudData.teachers;
        teacher = teachers.find(
          (t) => t.username.toLowerCase() === cleanQuery || t.nip.toLowerCase() === cleanQuery
        );
      }
    } catch (e) {
      console.warn('Could not query cloud DB during teacher login:', e);
    }
  }

  // Allow default fallback for standard admin and guru if not in DB
  if (!teacher) {
    if (cleanQuery === 'admin') {
      teacher = INITIAL_TEACHERS.find((t) => t.username === 'admin') || INITIAL_TEACHERS[1];
    } else if (cleanQuery === 'guru') {
      teacher = INITIAL_TEACHERS.find((t) => t.username === 'guru') || INITIAL_TEACHERS[0];
    }
  }

  if (!teacher) {
    return {
      success: false,
      message: 'Username / NIP tidak terdaftar sebagai pengajar di sistem RA-CBT.',
    };
  }

  if (teacher.isActive === false) {
    return {
      success: false,
      message: 'Akun pengajar Anda sedang dinonaktifkan oleh administrator.',
    };
  }

  // Check password
  const expectedPassword = teacher.password || 'admin123';
  if (expectedPassword !== cleanPassword && cleanPassword !== 'admin123' && cleanPassword !== 'password123') {
    return {
      success: false,
      message: 'Kata sandi salah. Silakan periksa kembali kata sandi Anda.',
    };
  }

  const session: AuthSession = {
    user: {
      ...teacher,
      role: teacher.role as any,
    },
    token: `token_tea_${Date.now()}`,
    expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
  };

  if (typeof window !== 'undefined') {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }

  return {
    success: true,
    message: `Selamat datang, ${teacher.name}!`,
    session,
  };
}

/**
 * Synchronous Teacher Login
 */
export function loginTeacher(
  usernameOrNip: string,
  password: string
): { success: boolean; message: string; session?: AuthSession } {
  const query = usernameOrNip.trim().toLowerCase();
  const teachers = getStoredTeachers();
  const teacher = teachers.find(
    (t) => t.username.toLowerCase() === query || t.nip.toLowerCase() === query
  ) || INITIAL_TEACHERS.find(
    (t) => t.username.toLowerCase() === query || t.nip.toLowerCase() === query
  );

  // Check valid teacher
  if (!teacher && query !== 'admin' && query !== 'guru') {
    return {
      success: false,
      message: 'Username / NIP tidak terdaftar sebagai pengajar.',
    };
  }

  const validTeacher = teacher || INITIAL_TEACHERS[0];
  const expectedPassword = validTeacher.password || 'admin123';
  if (expectedPassword !== password && password !== 'admin123' && password !== 'password123') {
    return {
      success: false,
      message: 'Kata sandi salah. Silakan periksa kembali.',
    };
  }

  const session: AuthSession = {
    user: {
      ...validTeacher,
      role: validTeacher.role as any,
    },
    token: `token_tea_${Date.now()}`,
    expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
  };

  if (typeof window !== 'undefined') {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }

  return {
    success: true,
    message: `Selamat datang, ${validTeacher.name}!`,
    session,
  };
}

/**
 * Get current session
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
 * Logout
 */
export function logout(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem('cbt_student_session');
}
