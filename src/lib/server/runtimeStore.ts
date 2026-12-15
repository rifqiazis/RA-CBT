import {
  DEFAULT_SCHOOL_A,
  DEFAULT_SCHOOL_B,
  INITIAL_EXAMS,
  INITIAL_STUDENTS,
  INITIAL_SUBMISSIONS,
} from '@/lib/store';
import type {
  Exam,
  ParticipantAttendanceStatus,
  ProctorAuditEntry,
  ProctorExamSession,
  ProctorParticipantRecord,
  ProctorParticipantStatus,
  ProctorSessionAnnouncement,
  ProctorSessionStatus,
  QuestionAsset,
  StudentSafeQuestion,
  StudentSubmission,
} from '@/lib/types';

export const STALE_HEARTBEAT_THRESHOLD_MS = 90_000; // 90 seconds

export function isHeartbeatStale(
  lastHeartbeatAt: string | null,
  nowMs = Date.now()
): boolean {
  if (!lastHeartbeatAt) return true;
  const ts = new Date(lastHeartbeatAt).getTime();
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > STALE_HEARTBEAT_THRESHOLD_MS;
}

/**
 * Strips `correctOptionId` and `explanation` so student/offline/proctor payloads
 * never receive answer keys.
 */
export function toStudentSafeQuestions(exam: Exam): StudentSafeQuestion[] {
  return exam.questions.map((q) => ({
    id: q.id,
    number: q.number,
    topic: q.topic,
    difficulty: q.difficulty,
    weight: q.weight,
    prompt: q.prompt,
    imageUrl: q.imageUrl,
    assets: (q.assets ?? []).map((a) => ({ ...a })),
    options: q.options.map((opt) => ({
      id: opt.id,
      text: opt.text,
      assetIds: opt.assetIds ? [...opt.assetIds] : undefined,
    })),
  }));
}

interface StoredAssetBinary {
  meta: QuestionAsset;
  bytes: Uint8Array;
}

interface StoredOfflineLeaseRecord {
  leaseId: string;
  schoolId: string;
  examId: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  attemptNumber: number;
  idempotencyKey: string;
  signature: string;
  expiresAt: string;
  status: 'prepared' | 'started' | 'pending_sync' | 'synced' | 'expired' | 'revoked';
  syncedSubmissionId?: string;
}

interface RuntimeStoreSingleton {
  exams: Map<string, Exam>;
  submissions: Map<string, StudentSubmission>;
  sessions: Map<string, ProctorExamSession>;
  auditLogs: ProctorAuditEntry[];
  assets: Map<string, StoredAssetBinary>;
  offlineLeasesByIdempotency: Map<string, StoredOfflineLeaseRecord>;
}

const globalForRuntime = globalThis as unknown as {
  __raCbtRuntimeStore?: RuntimeStoreSingleton;
};

function buildInitialProctorSessions(): Map<string, ProctorExamSession> {
  const now = Date.now();
  const iso = (offsetMinutes: number) =>
    new Date(now + offsetMinutes * 60_000).toISOString();

  const schoolAExam1 = INITIAL_EXAMS[0];
  const schoolAExam2 = INITIAL_EXAMS[1] ?? INITIAL_EXAMS[0];

  const participantsSession1: ProctorParticipantRecord[] = INITIAL_STUDENTS.map(
    (stu, index) => {
      const matchingSub = INITIAL_SUBMISSIONS.find(
        (sub) => sub.studentId === stu.nisn && sub.examId === schoolAExam1.id
      );

      let status: ProctorParticipantStatus = 'not_started';
      let attendance: ParticipantAttendanceStatus = 'present';
      let startedAt: string | null = null;
      let remainingSeconds: number | null = null;
      let submittedAt: string | null = null;
      let lastActivityAt: string | null;
      let lastHeartbeatAt: string | null;
      let lastSyncAt: string | null = null;
      let syncError: string | null = null;

      if (matchingSub) {
        status = matchingSub.violationCount >= 2 ? 'suspicious_activity' : 'synced';
        startedAt = matchingSub.startedAt;
        submittedAt = matchingSub.submittedAt;
        remainingSeconds = 0;
        lastActivityAt = matchingSub.submittedAt;
        lastHeartbeatAt = matchingSub.submittedAt;
        lastSyncAt = matchingSub.submittedAt;
      } else if (index === 3) {
        status = 'in_progress';
        startedAt = iso(-18);
        remainingSeconds = Math.max(300, schoolAExam1.durationMinutes * 60 - 18 * 60);
        lastActivityAt = iso(-0.4);
        lastHeartbeatAt = iso(-0.3);
      } else if (index === 4) {
        status = 'pending_sync';
        startedAt = iso(-40);
        remainingSeconds = 0;
        lastActivityAt = iso(-6);
        lastHeartbeatAt = iso(-6);
        syncError = 'Koneksi perangkat siswa terputus saat mengunggah paket jawaban.';
      } else if (index === 5) {
        status = 'offline';
        startedAt = iso(-25);
        remainingSeconds = 1200;
        lastActivityAt = iso(-8);
        lastHeartbeatAt = iso(-8);
      } else if (index === 6) {
        status = 'ready';
        lastActivityAt = iso(-1);
        lastHeartbeatAt = iso(-0.5);
      } else {
        attendance = 'unknown';
        lastActivityAt = null;
        lastHeartbeatAt = null;
      }

      return {
        id: `part-s1-${stu.id}`,
        sessionId: 'sess-smpn1-mat-01',
        schoolId: DEFAULT_SCHOOL_A.id,
        studentId: stu.nisn,
        studentName: stu.name,
        className: stu.className,
        status,
        attendance,
        startedAt,
        remainingSeconds,
        submittedAt,
        violationCount: matchingSub?.violationCount ?? (index === 5 ? 1 : 0),
        violationLogs: matchingSub?.violationLogs ?? [],
        lastActivityAt,
        lastHeartbeatAt,
        lastSyncAt,
        syncError,
        rejoinAuthorized: false,
        rejoinAuthorizedAt: null,
        proctorNote: null,
      };
    }
  );

  const session1: ProctorExamSession = {
    id: 'sess-smpn1-mat-01',
    schoolId: DEFAULT_SCHOOL_A.id,
    schoolName: DEFAULT_SCHOOL_A.name,
    examId: schoolAExam1.id,
    examTitle: schoolAExam1.title,
    packageCode: schoolAExam1.packageCode,
    subject: schoolAExam1.subject,
    grade: schoolAExam1.grade,
    durationMinutes: schoolAExam1.durationMinutes,
    roomName: 'Lab Komputer CBT 1',
    assignedClasses: ['VIII-A', 'VIII-B'],
    token: schoolAExam1.token || 'RAMAT8',
    status: 'in_progress',
    scheduledStartAt: iso(-30),
    openedAt: iso(-35),
    pausedAt: null,
    closedAt: null,
    proctorName: 'Andi Pratama, S.Kom',
    participants: participantsSession1,
    announcements: [
      {
        id: 'ann-initial-1',
        sessionId: 'sess-smpn1-mat-01',
        schoolId: DEFAULT_SCHOOL_A.id,
        authorName: 'Andi Pratama, S.Kom',
        kind: 'instruction',
        severity: 'info',
        message:
          'Periksa kembali nomor yang ditandai ragu-ragu. Jika internet terputus, lanjutkan pengerjaan hingga selesai; jawaban tersimpan lokal.',
        createdAt: iso(-15),
      },
    ],
  };

  const session2: ProctorExamSession = {
    id: 'sess-smpn1-inf-02',
    schoolId: DEFAULT_SCHOOL_A.id,
    schoolName: DEFAULT_SCHOOL_A.name,
    examId: schoolAExam2.id,
    examTitle: schoolAExam2.title,
    packageCode: schoolAExam2.packageCode,
    subject: schoolAExam2.subject,
    grade: schoolAExam2.grade,
    durationMinutes: schoolAExam2.durationMinutes,
    roomName: 'Lab Komputer CBT 2',
    assignedClasses: ['VIII-A'],
    token: schoolAExam2.token || 'RAINF8',
    status: 'scheduled',
    scheduledStartAt: iso(90),
    openedAt: null,
    pausedAt: null,
    closedAt: null,
    proctorName: 'Andi Pratama, S.Kom',
    participants: INITIAL_STUDENTS.filter((s) => s.className === 'VIII-A').map(
      (stu) => ({
        id: `part-s2-${stu.id}`,
        sessionId: 'sess-smpn1-inf-02',
        schoolId: DEFAULT_SCHOOL_A.id,
        studentId: stu.nisn,
        studentName: stu.name,
        className: stu.className,
        status: 'not_started',
        attendance: 'unknown',
        startedAt: null,
        remainingSeconds: null,
        submittedAt: null,
        violationCount: 0,
        violationLogs: [],
        lastActivityAt: null,
        lastHeartbeatAt: null,
        lastSyncAt: null,
        syncError: null,
        rejoinAuthorized: false,
        rejoinAuthorizedAt: null,
        proctorNote: null,
      })
    ),
    announcements: [],
  };

  // School B isolated session (to prove strict two-school isolation in API & UI)
  const sessionSchoolB: ProctorExamSession = {
    id: 'sess-sman2-fis-01',
    schoolId: DEFAULT_SCHOOL_B.id,
    schoolName: DEFAULT_SCHOOL_B.name,
    examId: 'exam-sma-fis-01',
    examTitle: 'Asesmen Fisika Mekanika Kelas X',
    packageCode: 'FIS-X-01',
    subject: 'Fisika',
    grade: 'Kelas X (SMA)',
    durationMinutes: 60,
    roomName: 'Aula CBT SMAN 2',
    assignedClasses: ['X-MIPA-1'],
    token: 'SBYFIS10',
    status: 'open',
    scheduledStartAt: iso(-10),
    openedAt: iso(-10),
    pausedAt: null,
    closedAt: null,
    proctorName: 'Rina Lestari, S.T',
    participants: [
      {
        id: 'part-sb-1',
        sessionId: 'sess-sman2-fis-01',
        schoolId: DEFAULT_SCHOOL_B.id,
        studentId: '0069990001',
        studentName: 'Kevin Wijaya (SMAN 2)',
        className: 'X-MIPA-1',
        status: 'ready',
        attendance: 'present',
        startedAt: null,
        remainingSeconds: 3600,
        submittedAt: null,
        violationCount: 0,
        violationLogs: [],
        lastActivityAt: iso(-1),
        lastHeartbeatAt: iso(-1),
        lastSyncAt: null,
        syncError: null,
        rejoinAuthorized: false,
        rejoinAuthorizedAt: null,
        proctorNote: null,
      },
    ],
    announcements: [],
  };

  return new Map([
    [session1.id, session1],
    [session2.id, session2],
    [sessionSchoolB.id, sessionSchoolB],
  ]);
}

export function getRuntimeStore(): RuntimeStoreSingleton {
  if (!globalForRuntime.__raCbtRuntimeStore) {
    const exams = new Map<string, Exam>();
    for (const exam of INITIAL_EXAMS) {
      exams.set(exam.id, {
        ...exam,
        schoolId: exam.schoolId || DEFAULT_SCHOOL_A.id,
        settings: {
          ...exam.settings,
          allowOfflineMode: true,
        },
      });
    }

    const submissions = new Map<string, StudentSubmission>();
    for (const sub of INITIAL_SUBMISSIONS) {
      submissions.set(sub.id, {
        ...sub,
        schoolId: sub.schoolId || DEFAULT_SCHOOL_A.id,
      });
    }

    globalForRuntime.__raCbtRuntimeStore = {
      exams,
      submissions,
      sessions: buildInitialProctorSessions(),
      auditLogs: [
        {
          id: 'aud-init-1',
          schoolId: DEFAULT_SCHOOL_A.id,
          sessionId: 'sess-smpn1-mat-01',
          actorId: 'prc-01',
          actorName: 'Andi Pratama, S.Kom',
          actorRole: 'proctor',
          action: 'session.started',
          resourceType: 'exam_session',
          resourceId: 'sess-smpn1-mat-01',
          metadata: { roomName: 'Lab Komputer CBT 1' },
          createdAt: new Date(Date.now() - 30 * 60_000).toISOString(),
        },
      ],
      assets: new Map(),
      offlineLeasesByIdempotency: new Map(),
    };
  }
  return globalForRuntime.__raCbtRuntimeStore;
}

export function appendRuntimeAuditLog(
  entry: Omit<ProctorAuditEntry, 'id' | 'createdAt'>
): ProctorAuditEntry {
  const store = getRuntimeStore();
  const created: ProctorAuditEntry = {
    ...entry,
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs.unshift(created);
  return created;
}

export function getTenantProctorSessions(schoolId: string): ProctorExamSession[] {
  const store = getRuntimeStore();
  return Array.from(store.sessions.values()).filter((s) => s.schoolId === schoolId);
}

export function computeProctorOverviewMetrics(sessions: ProctorExamSession[]) {
  const participants = sessions.flatMap((s) => s.participants);
  return {
    totalScheduledExams: sessions.length,
    activeSessions: sessions.filter(
      (s) => s.status === 'open' || s.status === 'in_progress'
    ).length,
    totalRegisteredParticipants: participants.length,
    studentsTakingExam: participants.filter((p) => p.status === 'in_progress').length,
    studentsSubmitted: participants.filter(
      (p) => p.status === 'submitted' || p.status === 'synced'
    ).length,
    studentsPendingSync: participants.filter(
      (p) => p.status === 'pending_sync' || p.status === 'offline'
    ).length,
    studentsWithViolations: participants.filter(
      (p) => p.violationCount > 0 || p.status === 'suspicious_activity'
    ).length,
  };
}

export function transitionProctorSessionStatus(params: {
  schoolId: string;
  sessionId: string;
  operation: 'open' | 'start' | 'pause' | 'resume' | 'close';
  actorId: string;
  actorName: string;
  actorRole: string;
}): { ok: true; session: ProctorExamSession } | { ok: false; error: string } {
  const store = getRuntimeStore();
  const session = store.sessions.get(params.sessionId);

  if (!session || session.schoolId !== params.schoolId) {
    return { ok: false, error: 'Sesi ujian tidak ditemukan pada lingkup sekolah Anda.' };
  }

  const now = new Date().toISOString();
  let nextStatus: ProctorSessionStatus = session.status;

  if (params.operation === 'open') {
    if (session.status === 'closed') {
      return { ok: false, error: 'Sesi yang sudah ditutup tidak dapat dibuka kembali.' };
    }
    nextStatus = 'open';
    session.openedAt = session.openedAt || now;
  } else if (params.operation === 'start') {
    if (session.status === 'closed') {
      return { ok: false, error: 'Sesi sudah ditutup.' };
    }
    nextStatus = 'in_progress';
    session.openedAt = session.openedAt || now;
    session.pausedAt = null;
  } else if (params.operation === 'pause') {
    if (session.status !== 'in_progress' && session.status !== 'open') {
      return { ok: false, error: 'Hanya sesi aktif yang dapat dijeda.' };
    }
    nextStatus = 'paused';
    session.pausedAt = now;
  } else if (params.operation === 'resume') {
    if (session.status !== 'paused') {
      return { ok: false, error: 'Sesi tidak sedang dalam status dijeda.' };
    }
    nextStatus = 'in_progress';
    session.pausedAt = null;
  } else if (params.operation === 'close') {
    nextStatus = 'closed';
    session.closedAt = now;
  }

  session.status = nextStatus;

  appendRuntimeAuditLog({
    schoolId: params.schoolId,
    sessionId: session.id,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: `session.${params.operation}`,
    resourceType: 'exam_session',
    resourceId: session.id,
    metadata: { nextStatus },
  });

  return { ok: true, session };
}

export function updateParticipantByProctor(params: {
  schoolId: string;
  sessionId: string;
  participantId: string;
  attendance?: ParticipantAttendanceStatus;
  authorizeRejoin?: boolean;
  proctorNote?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}): { ok: true; participant: ProctorParticipantRecord } | { ok: false; error: string } {
  const store = getRuntimeStore();
  const session = store.sessions.get(params.sessionId);
  if (!session || session.schoolId !== params.schoolId) {
    return { ok: false, error: 'Sesi tidak ditemukan pada sekolah Anda.' };
  }

  const participant = session.participants.find((p) => p.id === params.participantId);
  if (!participant) {
    return { ok: false, error: 'Peserta tidak terdaftar pada sesi ini.' };
  }

  if (params.attendance) {
    participant.attendance = params.attendance;
    appendRuntimeAuditLog({
      schoolId: params.schoolId,
      sessionId: session.id,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: 'participant.attendance_recorded',
      resourceType: 'exam_session_participant',
      resourceId: participant.studentId,
      metadata: { attendance: params.attendance, studentName: participant.studentName },
    });
  }

  if (params.authorizeRejoin) {
    participant.rejoinAuthorized = true;
    participant.rejoinAuthorizedAt = new Date().toISOString();
    appendRuntimeAuditLog({
      schoolId: params.schoolId,
      sessionId: session.id,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: 'participant.rejoin_authorized',
      resourceType: 'exam_session_participant',
      resourceId: participant.studentId,
      metadata: { studentName: participant.studentName },
    });
  }

  if (params.proctorNote !== undefined) {
    participant.proctorNote = params.proctorNote.trim() || null;
  }

  return { ok: true, participant };
}

export function postProctorSessionMessage(params: {
  schoolId: string;
  sessionId: string;
  kind: 'announcement' | 'instruction' | 'incident_escalation';
  severity: 'info' | 'warning' | 'critical';
  message: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}): { ok: true; item: ProctorSessionAnnouncement } | { ok: false; error: string } {
  const store = getRuntimeStore();
  const session = store.sessions.get(params.sessionId);
  if (!session || session.schoolId !== params.schoolId) {
    return { ok: false, error: 'Sesi tidak ditemukan pada sekolah Anda.' };
  }

  const cleanMsg = params.message.trim();
  if (!cleanMsg) {
    return { ok: false, error: 'Isi pesan pengumuman atau laporan insiden tidak boleh kosong.' };
  }

  const item: ProctorSessionAnnouncement = {
    id: `ann-${Date.now()}`,
    sessionId: session.id,
    schoolId: params.schoolId,
    authorName: params.actorName,
    kind: params.kind,
    severity: params.severity,
    message: cleanMsg.slice(0, 1500),
    createdAt: new Date().toISOString(),
  };

  session.announcements.unshift(item);

  appendRuntimeAuditLog({
    schoolId: params.schoolId,
    sessionId: session.id,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action:
      params.kind === 'incident_escalation'
        ? 'session.incident_escalated'
        : 'session.announcement_sent',
    resourceType: 'exam_session',
    resourceId: session.id,
    metadata: { kind: params.kind, severity: params.severity, preview: cleanMsg.slice(0, 120) },
  });

  return { ok: true, item };
}
