export type DifficultyLevel = 'Mudah' | 'Sedang' | 'Sulit';

export type DiscriminationQuality =
  | 'Sangat Baik'
  | 'Baik'
  | 'Cukup'
  | 'Jelek / Perlu Revisi';

export type ExamStatus = 'aktif' | 'draft' | 'selesai';

export type QuestionAssetPlacement =
  | 'above_prompt'
  | 'below_prompt'
  | 'inline_prompt'
  | 'option';

export type SupportedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface QuestionAsset {
  id: string;
  schoolId: string;
  questionId: string;
  optionId?: string | null;
  storageBucket: 'question-assets';
  storagePath: string;
  fileName?: string;
  mimeType: SupportedImageMimeType;
  byteSize: number;
  width?: number | null;
  height?: number | null;
  sha256Checksum: string;
  altText: string;
  caption?: string | null;
  placement: QuestionAssetPlacement;
  displayOrder: number;
  /** Signed URL, API delivery URL, or transient local Object/Data URL for rendering */
  url?: string;
  createdAt: string;
}

export interface QuestionOption {
  id: string; // 'A', 'B', 'C', 'D', 'E'
  text: string; // Supports KaTeX ($x^2$) and rich text
  assetIds?: string[];
}

export interface Question {
  id: string;
  number: number;
  topic: string;
  difficulty: DifficultyLevel;
  weight: number;
  prompt: string;
  /** Backward-compatible single image URL / path */
  imageUrl?: string;
  /** Multi-image structured attachments stored in question_assets / question-assets bucket */
  assets?: QuestionAsset[];
  options: QuestionOption[];
  correctOptionId: string;
  explanation: string;
}

/**
 * Student-safe Question projection that strips `correctOptionId` and `explanation`
 * so student devices and offline IndexedDB packages never receive answer keys.
 */
export interface StudentSafeQuestion {
  id: string;
  number: number;
  topic: string;
  difficulty: DifficultyLevel;
  weight: number;
  prompt: string;
  imageUrl?: string;
  assets: QuestionAsset[];
  options: QuestionOption[];
}

export interface ExamSettings {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  strictLockdown: boolean;
  maxViolationCount: number;
  releaseReport: boolean;
  showDiscussion: boolean;
  maxAttempts?: number;
  allowOfflineMode?: boolean;
}

export interface Exam {
  id: string;
  schoolId?: string;
  packageCode: string;
  title: string;
  subject: string;
  grade: string;
  token?: string;
  status: ExamStatus;
  durationMinutes: number;
  passingScore: number;
  scheduledStartsAt?: string;
  scheduledEndsAt?: string;
  targetClasses?: string[];
  settings: ExamSettings;
  createdAt: string;
  updatedAt: string;
  questions: Question[];
}

export interface StudentUser {
  id: string;
  schoolId?: string;
  schoolCode?: string;
  schoolName?: string;
  nisn: string;
  name: string;
  className: string;
  pin: string;
  isActive: boolean;
  role?: 'murid';
  createdAt: string;
}

export type StaffRole = 'admin' | 'guru' | 'proktor' | 'school_admin';

export interface TeacherUser {
  id: string;
  schoolId?: string;
  schoolCode?: string;
  schoolName?: string;
  nip: string;
  name: string;
  username: string;
  email?: string;
  password?: string;
  subject?: string;
  role: StaffRole;
  isActive?: boolean;
  createdAt?: string;
}

export interface AuthSession {
  user: (StudentUser & { role: 'murid' }) | TeacherUser;
  token: string;
  expiresAt: string;
}

export interface StudentAnswer {
  questionId: string;
  selectedOptionId: string | null;
  isDoubt: boolean;
  answeredAt: string;
}

export interface ViolationLog {
  timestamp: string;
  type: 'tab_switch' | 'fullscreen_exit' | 'context_menu' | 'copy_paste' | 'clock_anomaly';
  message: string;
}

export interface TopicScore {
  topic: string;
  correct: number;
  total: number;
  percentage: number;
  mastered: boolean;
}

export interface StudentSubmission {
  id: string;
  schoolId?: string;
  examId: string;
  sessionId?: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  attemptNumber?: number;
  idempotencyKey?: string;
  submissionSource?: 'online' | 'offline_synced';
  clockDriftSeconds?: number;
  suspiciousFlags?: string[];
  startedAt: string;
  submittedAt: string;
  syncedAt?: string;
  durationSpentSeconds: number;
  answers: Record<string, StudentAnswer>;
  totalScore: number;
  maxPossibleScore: number;
  scorePercentage: number;
  isPassed: boolean;
  violationCount: number;
  violationLogs: ViolationLog[];
  topicScores: Record<string, TopicScore>;
  shuffledQuestionOrder?: string[];
  shuffledOptionOrders?: Record<string, string[]>;
}

export interface StudentHistoryRecord {
  examId: string;
  examTitle: string;
  date: string;
  scorePercentage: number;
  passingScore: number;
}

export interface DistractorStat {
  optionId: string;
  text: string;
  count: number;
  percentage: number;
  isCorrect: boolean;
  chosenByUpperGroup: number;
  chosenByLowerGroup: number;
}

export interface ItemAnalysis {
  questionId: string;
  questionNumber: number;
  prompt: string;
  topic: string;
  difficultyLevel: DifficultyLevel;
  difficultyIndex: number;
  difficultyLabel: DifficultyLevel;
  discriminationIndex: number;
  discriminationLabel: DiscriminationQuality;
  distractorStats: DistractorStat[];
  distractorAlerts: string[];
  upperGroupCorrect: number;
  lowerGroupCorrect: number;
  groupSize: number;
  totalAnswers: number;
}

export interface ExamPsychometricSummary {
  examId: string;
  totalSubmissions: number;
  averageScore: number;
  highestScore: number;
  lowestScore: number;
  passPercentage: number;
  items: ItemAnalysis[];
  difficultyDistribution: {
    mudah: number;
    sedang: number;
    sulit: number;
  };
  discriminationDistribution: {
    sangatBaik: number;
    baik: number;
    cukup: number;
    jelek: number;
  };
  alertsCount: number;
}

export interface GoogleSheetsSyncConfig {
  spreadsheetId: string;
  sheetNameQuestions: string;
  sheetNameSubmissions: string;
  sheetNameAnalysis: string;
  apiKey?: string;
  webhookUrl?: string;
  lastSyncedAt?: string;
}

// ---------------------------------------------------------------------------
// Proctor Dashboard & Session Monitoring Domain Types
// ---------------------------------------------------------------------------

export type ProctorSessionStatus = 'scheduled' | 'open' | 'in_progress' | 'paused' | 'closed';

export type ProctorParticipantStatus =
  | 'not_started'
  | 'ready'
  | 'in_progress'
  | 'submitted'
  | 'offline'
  | 'pending_sync'
  | 'synced'
  | 'suspicious_activity';

export type ParticipantAttendanceStatus =
  | 'unknown'
  | 'present'
  | 'absent'
  | 'excused'
  | 'disqualified';

export interface ProctorSessionAnnouncement {
  id: string;
  sessionId: string;
  schoolId: string;
  authorName: string;
  kind: 'announcement' | 'instruction' | 'incident_escalation';
  severity: 'info' | 'warning' | 'critical';
  message: string;
  createdAt: string;
}

export interface ProctorParticipantRecord {
  id: string;
  sessionId: string;
  schoolId: string;
  studentId: string; // NISN or UUID
  studentName: string;
  className: string;
  status: ProctorParticipantStatus;
  attendance: ParticipantAttendanceStatus;
  startedAt: string | null;
  remainingSeconds: number | null;
  submittedAt: string | null;
  violationCount: number;
  violationLogs: ViolationLog[];
  lastActivityAt: string | null;
  lastHeartbeatAt: string | null;
  lastSyncAt: string | null;
  syncError: string | null;
  rejoinAuthorized: boolean;
  rejoinAuthorizedAt: string | null;
  proctorNote: string | null;
}

export interface ProctorExamSession {
  id: string;
  schoolId: string;
  schoolName: string;
  examId: string;
  examTitle: string;
  packageCode: string;
  subject: string;
  grade: string;
  durationMinutes: number;
  roomName: string;
  assignedClasses: string[];
  token: string;
  status: ProctorSessionStatus;
  scheduledStartAt: string;
  openedAt: string | null;
  pausedAt: string | null;
  closedAt: string | null;
  proctorName: string;
  participants: ProctorParticipantRecord[];
  announcements: ProctorSessionAnnouncement[];
}

export interface ProctorAuditEntry {
  id: string;
  schoolId: string;
  sessionId: string | null;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Offline Exam Mode (PWA + IndexedDB + Signed Lease) Domain Types
// ---------------------------------------------------------------------------

export type OfflineExamLifecycleState =
  | 'not_downloaded'
  | 'downloading'
  | 'ready'
  | 'in_progress'
  | 'pending_sync'
  | 'syncing'
  | 'synced'
  | 'sync_error';

export interface OfflineAuthorizationLease {
  leaseId: string;
  schoolId: string;
  examId: string;
  packageVersion: number;
  packageSha256: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  attemptNumber: number;
  maxAttempts: number;
  issuedAt: string;
  expiresAt: string;
  idempotencyKey: string;
  signature: string;
}

export interface StudentSafeOfflinePackage {
  packageId: string;
  schoolId: string;
  examId: string;
  packageCode: string;
  version: number;
  title: string;
  subject: string;
  grade: string;
  durationMinutes: number;
  passingScore: number;
  instructions: string[];
  settings: {
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    strictLockdown: boolean;
    maxViolationCount: number;
    maxAttempts: number;
  };
  questions: StudentSafeQuestion[];
  requiredAssets: Array<{
    assetId: string;
    questionId: string;
    optionId?: string | null;
    downloadUrl: string;
    mimeType: SupportedImageMimeType;
    byteSize: number;
    sha256Checksum: string;
    altText: string;
    caption?: string | null;
    placement: QuestionAssetPlacement;
  }>;
  payloadSha256: string;
  preparedAt: string;
  lease: OfflineAuthorizationLease;
}
