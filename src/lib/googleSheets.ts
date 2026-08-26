import { Exam, Question, StudentSubmission, ExamPsychometricSummary, GoogleSheetsSyncConfig } from './types';

/**
 * Format questions for Google Sheets Tab: 'Daftar Soal'
 */
export function formatQuestionsForSheet(exam: Exam): (string | number)[][] {
  const headers = [
    'No',
    'ID Soal',
    'Topik',
    'Tingkat Kesukaran',
    'Bobot',
    'Teks Soal (KaTeX/Markdown)',
    'URL Gambar',
    'Opsi A',
    'Opsi B',
    'Opsi C',
    'Opsi D',
    'Kunci Jawaban',
    'Pembahasan',
  ];

  const rows = exam.questions.map((q) => {
    const optMap: Record<string, string> = {};
    q.options.forEach((opt) => {
      optMap[opt.id] = opt.text;
    });

    return [
      q.number,
      q.id,
      q.topic,
      q.difficulty,
      q.weight,
      q.prompt,
      q.imageUrl || '',
      optMap['A'] || '',
      optMap['B'] || '',
      optMap['C'] || '',
      optMap['D'] || '',
      q.correctOptionId,
      q.explanation,
    ];
  });

  return [headers, ...rows];
}

/**
 * Format submissions for Google Sheets Tab: 'Hasil Ujian'
 */
export function formatSubmissionsForSheet(
  submissions: StudentSubmission[],
  exam: Exam
): (string | number)[][] {
  const headers = [
    'Timestamp Submit',
    'ID Siswa',
    'Nama Siswa',
    'Kelas',
    'Skor Diperoleh',
    'Skor Maksimal',
    'Persentase (%)',
    'Status Kelulusan (KKM: ' + exam.passingScore + ')',
    'Durasi Pengerjaan (Detik)',
    'Jumlah Pelanggaran (Tab/Layar)',
    'Topik Yang Dikuasai (>=75%)',
    'Topik Perlu Latihan (<75%)',
    'Rincian Jawaban',
  ];

  const rows = submissions.map((sub) => {
    const mastered = Object.values(sub.topicScores || {})
      .filter((t) => t.percentage >= 75)
      .map((t) => `${t.topic} (${t.percentage}%)`)
      .join(', ');

    const needsWork = Object.values(sub.topicScores || {})
      .filter((t) => t.percentage < 75)
      .map((t) => `${t.topic} (${t.percentage}%)`)
      .join(', ');

    const answerDetails = Object.entries(sub.answers)
      .map(([qId, ans]) => `${qId}:${ans.selectedOptionId || '-'}${ans.isDoubt ? '(R)' : ''}`)
      .join('; ');

    return [
      sub.submittedAt,
      sub.studentId,
      sub.studentName,
      sub.studentClass,
      sub.totalScore,
      sub.maxPossibleScore,
      sub.scorePercentage,
      sub.isPassed ? 'LULUS' : 'REMEDIAL',
      sub.durationSpentSeconds,
      sub.violationCount,
      mastered || 'Belum ada',
      needsWork || 'Semua tuntas',
      answerDetails,
    ];
  });

  return [headers, ...rows];
}

/**
 * Format psychometric item evaluation for Google Sheets Tab: 'Analisis Butir Soal'
 */
export function formatItemAnalysisForSheet(
  summary: ExamPsychometricSummary
): (string | number)[][] {
  const headers = [
    'No Soal',
    'ID Soal',
    'Topik Kompetensi',
    'Tingkat Kesukaran (P)',
    'Kategori Kesukaran',
    'Daya Pembeda (D)',
    'Kategori Daya Pembeda',
    '% Pemilih A',
    '% Pemilih B',
    '% Pemilih C',
    '% Pemilih D',
    'Catatan Evaluasi Pengecoh & Peringatan',
  ];

  const rows = summary.items.map((item) => {
    const optPcts: Record<string, string> = {};
    item.distractorStats.forEach((d) => {
      optPcts[d.optionId] = `${d.percentage}%${d.isCorrect ? ' [KUNCI]' : ''}`;
    });

    const notes = item.distractorAlerts.length > 0
      ? item.distractorAlerts.join(' | ')
      : 'Berfungsi dengan sangat baik (semua distraktor aktif & berdaya beda positif)';

    return [
      item.questionNumber,
      item.questionId,
      item.topic,
      item.difficultyIndex,
      item.difficultyLabel,
      item.discriminationIndex,
      item.discriminationLabel,
      optPcts['A'] || '0%',
      optPcts['B'] || '0%',
      optPcts['C'] || '0%',
      optPcts['D'] || '0%',
      notes,
    ];
  });

  return [headers, ...rows];
}

/**
 * Parse CSV rows into Question objects for mass upload
 */
export function parseCSVToQuestions(csvText: string): Question[] {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) return [];

  const questions: Question[] = [];

  // Remove potential BOM or header row
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Basic CSV splitting handling commas inside quotes
    const values = parseCSVLine(line);
    if (values.length < 9) continue;

    const number = parseInt(values[0], 10) || i;
    const id = values[1] || `q_${Date.now()}_${i}`;
    const topic = values[2] || 'Umum';
    const difficultyRaw = values[3]?.trim();
    const difficulty = (['Mudah', 'Sedang', 'Sulit'].includes(difficultyRaw)
      ? difficultyRaw
      : 'Sedang') as 'Mudah' | 'Sedang' | 'Sulit';
    const weight = parseFloat(values[4]) || 10;
    const prompt = values[5] || '';
    const imageUrl = values[6] || '';
    const optA = values[7] || '';
    const optB = values[8] || '';
    const optC = values[9] || '';
    const optD = values[10] || '';
    const correctOptionId = (values[11] || 'A').trim().toUpperCase();
    const explanation = values[12] || 'Pembahasan belum tersedia.';

    questions.push({
      id,
      number,
      topic,
      difficulty,
      weight,
      prompt,
      imageUrl: imageUrl.trim() || undefined,
      options: [
        { id: 'A', text: optA },
        { id: 'B', text: optB },
        { id: 'C', text: optC },
        { id: 'D', text: optD },
      ].filter((o) => Boolean(o.text)),
      correctOptionId,
      explanation,
    });
  }

  return questions;
}

function parseCSVLine(text: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' || char === "'") {
      inQuotes = !inQuotes;
    } else if ((char === ',' || char === '\t') && !inQuotes) {
      result.push(current.trim().replace(/^["']|["']$/g, ''));
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim().replace(/^["']|["']$/g, ''));
  return result;
}

/**
 * Sync to Google Sheets via Webhook or direct endpoint
 */
export async function syncExamToGoogleSheets(
  exam: Exam,
  submissions: StudentSubmission[],
  summary: ExamPsychometricSummary,
  webhookUrl?: string
): Promise<{ success: boolean; message: string; rowsSynced?: number }> {
  const payload = {
    action: 'SYNC_EXAM_DATA',
    examTitle: exam.title,
    timestamp: new Date().toISOString(),
    sheets: {
      daftarSoal: formatQuestionsForSheet(exam),
      hasilUjian: formatSubmissionsForSheet(submissions, exam),
      analisisButirSoal: formatItemAnalysisForSheet(summary),
    },
  };

  if (!webhookUrl) {
    // Simulator Mode (Zero config demonstration)
    return {
      success: true,
      message: `Berhasil disinkronkan ke Google Sheets Simulator (${exam.questions.length} soal, ${submissions.length} submission, ${summary.items.length} butir analisis).`,
      rowsSynced: exam.questions.length + submissions.length + summary.items.length,
    };
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Google Sheets HTTP Error ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      success: true,
      message: data.message || 'Sinkronisasi Google Sheets berhasil secara real-time.',
      rowsSynced: data.rowsSynced || (exam.questions.length + submissions.length),
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal menyinkronkan ke Google Sheets: ${err.message}`,
    };
  }
}
