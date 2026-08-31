export type DifficultyLevel = 'Mudah' | 'Sedang' | 'Sulit';

export type DiscriminationQuality = 'Sangat Baik' | 'Baik' | 'Cukup' | 'Jelek / Perlu Revisi';

export type ExamStatus = 'aktif' | 'draft' | 'selesai';

export interface QuestionOption {
  id: string; // 'A', 'B', 'C', 'D', 'E'
  text: string; // Supports KaTeX ($x^2$) and rich text
}

export interface Question {
  id: string;
  number: number;
  topic: string; // e.g., 'Aljabar', 'Geometri', 'Aritmatika Sosial', 'Logika Informatika'
  difficulty: DifficultyLevel;
  weight: number; // Bobot skor (e.g. 10, 15, 20)
  prompt: string; // Supports KaTeX, Markdown, images
  imageUrl?: string;
  options: QuestionOption[];
  correctOptionId: string;
  explanation: string; // Step-by-step discussion
}

export interface ExamSettings {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  strictLockdown: boolean;
  maxViolationCount: number;
  releaseReport: boolean; // Toggle release smart report to students
  showDiscussion: boolean; // Toggle show answer key/explanations
  maxAttempts?: number; // Maksimal kesempatan mengerjakan paket soal (default: 2)
}

export interface Exam {
  id: string;
  packageCode: string; // e.g. 'MAT-VIII-01', 'INF-VIII-01'
  title: string;
  subject: string;
  grade: string;
  token?: string; // Token ujian (e.g. 'RACBT8')
  status: ExamStatus;
  durationMinutes: number;
  passingScore: number; // KKM
  settings: ExamSettings;
  createdAt: string;
  updatedAt: string;
  questions: Question[];
}

export interface StudentUser {
  id: string;
  nisn: string;
  name: string;
  className: string;
  pin: string; // Password / PIN 4-6 digit
  isActive: boolean;
  role?: 'murid';
  createdAt: string;
}

export interface TeacherUser {
  id: string;
  nip: string;
  name: string;
  username: string;
  password?: string;
  subject?: string;
  role: 'admin' | 'guru';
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
  isDoubt: boolean; // Ragu-ragu
  answeredAt: string;
}

export interface ViolationLog {
  timestamp: string;
  type: 'tab_switch' | 'fullscreen_exit' | 'context_menu' | 'copy_paste';
  message: string;
}

export interface TopicScore {
  topic: string;
  correct: number;
  total: number;
  percentage: number;
  mastered: boolean; // >= 75%
}

export interface StudentSubmission {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  startedAt: string;
  submittedAt: string;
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
  difficultyIndex: number; // P: 0.00 - 1.00
  difficultyLabel: DifficultyLevel;
  discriminationIndex: number; // D: -1.00 to 1.00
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
