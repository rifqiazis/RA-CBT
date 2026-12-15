import type {
  Exam,
  Question,
  StudentSubmission,
  ItemAnalysis,
  DistractorStat,
  ExamPsychometricSummary,
  DifficultyLevel,
  DiscriminationQuality,
  TopicScore,
} from './types';

/**
 * Calculates Difficulty Index (Tingkat Kesukaran - P)
 * P = Number of correct answers / Total number of submissions
 */
export function calculateDifficultyIndex(correctCount: number, totalCount: number): number {
  if (totalCount === 0) return 0;
  return Number((correctCount / totalCount).toFixed(2));
}

export function classifyDifficulty(p: number): DifficultyLevel {
  if (p >= 0.70) return 'Mudah';
  if (p >= 0.30) return 'Sedang';
  return 'Sulit';
}

/**
 * Calculates Discrimination Index (Daya Pembeda - D)
 * D = (Upper Group Correct - Lower Group Correct) / Group Size
 */
export function calculateDiscriminationIndex(
  upperCorrect: number,
  lowerCorrect: number,
  groupSize: number
): number {
  if (groupSize === 0) return 0;
  const d = (upperCorrect - lowerCorrect) / groupSize;
  return Number(d.toFixed(2));
}

export function classifyDiscrimination(d: number): DiscriminationQuality {
  if (d >= 0.40) return 'Sangat Baik';
  if (d >= 0.30) return 'Baik';
  if (d >= 0.20) return 'Cukup';
  return 'Jelek / Perlu Revisi';
}

/**
 * Comprehensive Item Analysis Engine (Analisis Butir Soal Psikometrik)
 */
export function analyzeExamPsychometrics(
  exam: Exam,
  submissions: StudentSubmission[]
): ExamPsychometricSummary {
  const totalSubmissions = submissions.length;

  if (totalSubmissions === 0) {
    const defaultItems: ItemAnalysis[] = exam.questions.map((q) => ({
      questionId: q.id,
      questionNumber: q.number,
      prompt: q.prompt,
      topic: q.topic,
      difficultyLevel: q.difficulty,
      difficultyIndex: 0,
      difficultyLabel: 'Sedang',
      discriminationIndex: 0,
      discriminationLabel: 'Cukup',
      distractorStats: q.options.map((opt) => ({
        optionId: opt.id,
        text: opt.text,
        count: 0,
        percentage: 0,
        isCorrect: opt.id === q.correctOptionId,
        chosenByUpperGroup: 0,
        chosenByLowerGroup: 0,
      })),
      distractorAlerts: ['Belum ada data pengerjaan siswa untuk dianalisis.'],
      upperGroupCorrect: 0,
      lowerGroupCorrect: 0,
      groupSize: 0,
      totalAnswers: 0,
    }));

    return {
      examId: exam.id,
      totalSubmissions: 0,
      averageScore: 0,
      highestScore: 0,
      lowestScore: 0,
      passPercentage: 0,
      items: defaultItems,
      difficultyDistribution: { mudah: 0, sedang: 0, sulit: 0 },
      discriminationDistribution: { sangatBaik: 0, baik: 0, cukup: 0, jelek: 0 },
      alertsCount: 0,
    };
  }

  // Sort submissions by score descending to determine Upper Group & Lower Group
  const sortedSubmissions = [...submissions].sort(
    (a, b) => b.scorePercentage - a.scorePercentage
  );

  // Use standard 27% (or 33% if N < 10) for classical upper/lower division
  const ratio = totalSubmissions >= 10 ? 0.27 : 0.33;
  const groupSize = Math.max(1, Math.round(totalSubmissions * ratio));

  const upperGroup = sortedSubmissions.slice(0, groupSize);
  const lowerGroup = sortedSubmissions.slice(totalSubmissions - groupSize);

  let totalScoreSum = 0;
  let passedCount = 0;
  let highestScore = 0;
  let lowestScore = 100;
  let totalAlerts = 0;

  sortedSubmissions.forEach((sub) => {
    totalScoreSum += sub.scorePercentage;
    if (sub.scorePercentage >= exam.passingScore) passedCount++;
    if (sub.scorePercentage > highestScore) highestScore = sub.scorePercentage;
    if (sub.scorePercentage < lowestScore) lowestScore = sub.scorePercentage;
  });

  const diffDist = { mudah: 0, sedang: 0, sulit: 0 };
  const discDist = { sangatBaik: 0, baik: 0, cukup: 0, jelek: 0 };

  const items: ItemAnalysis[] = exam.questions.map((question) => {
    let correctCount = 0;
    const optionCounts: Record<string, number> = {};
    const upperOptionCounts: Record<string, number> = {};
    const lowerOptionCounts: Record<string, number> = {};

    question.options.forEach((opt) => {
      optionCounts[opt.id] = 0;
      upperOptionCounts[opt.id] = 0;
      lowerOptionCounts[opt.id] = 0;
    });

    let upperCorrect = 0;
    let lowerCorrect = 0;

    // Tally all submissions
    submissions.forEach((sub) => {
      const ans = sub.answers[question.id];
      if (ans && ans.selectedOptionId) {
        optionCounts[ans.selectedOptionId] =
          (optionCounts[ans.selectedOptionId] || 0) + 1;
        if (ans.selectedOptionId === question.correctOptionId) {
          correctCount++;
        }
      }
    });

    // Tally upper group
    upperGroup.forEach((sub) => {
      const ans = sub.answers[question.id];
      if (ans && ans.selectedOptionId) {
        upperOptionCounts[ans.selectedOptionId] =
          (upperOptionCounts[ans.selectedOptionId] || 0) + 1;
        if (ans.selectedOptionId === question.correctOptionId) {
          upperCorrect++;
        }
      }
    });

    // Tally lower group
    lowerGroup.forEach((sub) => {
      const ans = sub.answers[question.id];
      if (ans && ans.selectedOptionId) {
        lowerOptionCounts[ans.selectedOptionId] =
          (lowerOptionCounts[ans.selectedOptionId] || 0) + 1;
        if (ans.selectedOptionId === question.correctOptionId) {
          lowerCorrect++;
        }
      }
    });

    const p = calculateDifficultyIndex(correctCount, totalSubmissions);
    const difficultyLabel = classifyDifficulty(p);

    const d = calculateDiscriminationIndex(upperCorrect, lowerCorrect, groupSize);
    const discriminationLabel = classifyDiscrimination(d);

    // Update summary distributions
    if (difficultyLabel === 'Mudah') diffDist.mudah++;
    else if (difficultyLabel === 'Sedang') diffDist.sedang++;
    else diffDist.sulit++;

    if (discriminationLabel === 'Sangat Baik') discDist.sangatBaik++;
    else if (discriminationLabel === 'Baik') discDist.baik++;
    else if (discriminationLabel === 'Cukup') discDist.cukup++;
    else discDist.jelek++;

    // Distractor stats & automated warnings
    const distractorAlerts: string[] = [];

    const distractorStats: DistractorStat[] = question.options.map((opt) => {
      const count = optionCounts[opt.id] || 0;
      const percentage = Number(((count / totalSubmissions) * 100).toFixed(1));
      const isCorrect = opt.id === question.correctOptionId;
      const chosenUpper = upperOptionCounts[opt.id] || 0;
      const chosenLower = lowerOptionCounts[opt.id] || 0;

      if (!isCorrect) {
        // Warning 1: 0% chosen distractor
        if (count === 0 && totalSubmissions >= 3) {
          distractorAlerts.push(
            `Opsi ${opt.id} tidak berfungsi (0% murid memilih — mungkin terlalu jelas salah).`
          );
        }

        // Warning 2: Upper group picked distractor more than lower group (misleading/ambiguous)
        if (chosenUpper > chosenLower && chosenUpper >= 2) {
          distractorAlerts.push(
            `Pengecoh ${opt.id} berpotensi mengecoh murid pintar (${chosenUpper} murid kelompok atas memilihnya vs ${chosenLower} kelompok bawah).`
          );
        }
      }

      return {
        optionId: opt.id,
        text: opt.text,
        count,
        percentage,
        isCorrect,
        chosenByUpperGroup: chosenUpper,
        chosenByLowerGroup: chosenLower,
      };
    });

    // Warning for negative discrimination (poor question / wrong key)
    if (d < 0) {
      distractorAlerts.unshift(
        `⚠️ Daya Pembeda Negatif (${d}): Lebih banyak murid kelompok bawah menjawab benar daripada kelompok atas. Periksa kembali kunci jawaban!`
      );
    }

    totalAlerts += distractorAlerts.length;

    return {
      questionId: question.id,
      questionNumber: question.number,
      prompt: question.prompt,
      topic: question.topic,
      difficultyLevel: question.difficulty,
      difficultyIndex: p,
      difficultyLabel,
      discriminationIndex: d,
      discriminationLabel,
      distractorStats,
      distractorAlerts,
      upperGroupCorrect: upperCorrect,
      lowerGroupCorrect: lowerCorrect,
      groupSize,
      totalAnswers: totalSubmissions,
    };
  });

  return {
    examId: exam.id,
    totalSubmissions,
    averageScore: Number((totalScoreSum / totalSubmissions).toFixed(1)),
    highestScore: Number(highestScore.toFixed(1)),
    lowestScore: Number(lowestScore.toFixed(1)),
    passPercentage: Number(((passedCount / totalSubmissions) * 100).toFixed(1)),
    items,
    difficultyDistribution: diffDist,
    discriminationDistribution: discDist,
    alertsCount: totalAlerts,
  };
}

/**
 * Recalculate single submission with updated exam weights and answer keys
 */
export function recalculateSubmission(
  submission: StudentSubmission,
  exam: Exam
): StudentSubmission {
  let totalScore = 0;
  let maxPossibleScore = 0;
  const topicAggregator: Record<string, { correct: number; total: number }> = {};

  // Build question map
  const questionMap = new Map<string, Question>();
  exam.questions.forEach((q) => {
    questionMap.set(q.id, q);
    if (!topicAggregator[q.topic]) {
      topicAggregator[q.topic] = { correct: 0, total: 0 };
    }
    topicAggregator[q.topic].total += q.weight;
    maxPossibleScore += q.weight;
  });

  // Calculate score
  Object.values(submission.answers).forEach((ans) => {
    const question = questionMap.get(ans.questionId);
    if (question) {
      if (ans.selectedOptionId === question.correctOptionId) {
        totalScore += question.weight;
        if (topicAggregator[question.topic]) {
          topicAggregator[question.topic].correct += question.weight;
        }
      }
    }
  });

  const scorePercentage =
    maxPossibleScore > 0
      ? Number(((totalScore / maxPossibleScore) * 100).toFixed(1))
      : 0;

  const topicScores: Record<string, TopicScore> = {};
  Object.keys(topicAggregator).forEach((topic) => {
    const { correct, total } = topicAggregator[topic];
    const pct = total > 0 ? Number(((correct / total) * 100).toFixed(1)) : 0;
    topicScores[topic] = {
      topic,
      correct,
      total,
      percentage: pct,
      mastered: pct >= 75, // >= 75% indicates mastery
    };
  });

  return {
    ...submission,
    totalScore,
    maxPossibleScore,
    scorePercentage,
    isPassed: scorePercentage >= exam.passingScore,
    topicScores,
  };
}

/**
 * Recalculate all submissions for an exam
 */
export function recalculateAllSubmissions(
  submissions: StudentSubmission[],
  exam: Exam
): StudentSubmission[] {
  return submissions.map((sub) => recalculateSubmission(sub, exam));
}
