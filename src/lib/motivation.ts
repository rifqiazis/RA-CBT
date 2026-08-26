import { TopicScore } from './types';

export interface MotivationalFeedback {
  title: string;
  badge: string;
  badgeColor: string;
  message: string;
  strengths: string[];
  growthAreas: string[];
  actionPlan: string;
}

export function generateStudentMotivation(
  studentName: string,
  scorePercentage: number,
  passingScore: number,
  topicScores: Record<string, TopicScore>,
  violationCount: number
): MotivationalFeedback {
  const isPassed = scorePercentage >= passingScore;
  const topics = Object.values(topicScores);

  const masteredTopics = topics.filter((t) => t.percentage >= 75).map((t) => t.topic);
  const reviewTopics = topics.filter((t) => t.percentage < 75).map((t) => t.topic);

  let title = '';
  let badge = '';
  let badgeColor = '';
  let message = '';
  let actionPlan = '';

  if (scorePercentage >= 90) {
    title = `Luar Biasa, ${studentName}! 🌟`;
    badge = 'Pencapaian Sangat Tinggi';
    badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
    message = `Kerja kerasmu membuahkan hasil yang membanggakan! Kamu telah menunjukkan penguasaan materi yang sangat mendalam dan ketelitian tingkat tinggi. Pertahankan semangat belajar yang luar biasa ini!`;
    actionPlan = reviewTopics.length > 0
      ? `Untuk menyempurnakan prestasimu, kamu bisa memperdalam sedikit lagi topik ${reviewTopics.join(', ')} dan mencoba soal-soal tantangan (HOTS).`
      : `Kamu siap melanjutkan ke materi tingkat lanjutan atau membantu teman-temanmu melalui tutor sebaya!`;
  } else if (scorePercentage >= passingScore) {
    title = `Hebat & Membanggakan, ${studentName}! 🚀`;
    badge = 'Lulus dengan Baik';
    badgeColor = 'bg-blue-100 text-blue-800 border-blue-300';
    message = `Selamat, kamu telah berhasil melampaui Kriteria Ketuntasan Minimal (${passingScore}) dengan baik! Pemahaman konsep dasarmu sudah kokoh di berbagai materi penting.`;
    actionPlan = reviewTopics.length > 0
      ? `Yuk tingkatkan lagi latihan mandiri pada materi ${reviewTopics.join(', ')} agar nilaimu semakin mendekati sempurna pada ujian berikutnya!`
      : `Pertahankan ritme belajarmu saat ini, kamu berada di jalur yang sangat tepat!`;
  } else if (scorePercentage >= 50) {
    title = `Semangat Terus, ${studentName}! 💪`;
    badge = 'Perlu Sedikit Latihan Lagi';
    badgeColor = 'bg-amber-100 text-amber-800 border-amber-300';
    message = `Jangan berkecil hati ya! Setiap ujian adalah proses belajar untuk mengenali apa yang sudah kamu pahami dan apa yang masih perlu diperkuat. Kamu punya potensi besar!`;
    actionPlan = reviewTopics.length > 0
      ? `Fokuskan waktu belajar berikutnya untuk mengulang materi ${reviewTopics.join(', ')}. Jangan ragu untuk bertanya pada bapak/ibu guru atau berdiskusi dengan teman!`
      : `Coba kerjakan ulang soal-soal latihan dan perhatikan pembahasan setiap nomor ya.`;
  } else {
    title = `Awal dari Perjalanan Baru, ${studentName}! 🌱`;
    badge = 'Pondasi Belajar';
    badgeColor = 'bg-rose-100 text-rose-800 border-rose-300';
    message = `Ingat bahwa kegagalan hanyalah batu loncatan menuju keberhasilan. Yang terpenting adalah kemauan untuk tidak menyerah dan terus berusaha lebih baik setiap hari.`;
    actionPlan = `Yuk jadwalkan sesi review bersama guru untuk membedah konsep-konsep kunci, terutama di materi ${topics.map(t => t.topic).join(', ')}. Kamu pasti bisa bangkit!`;
  }

  // Integrity praise
  if (violationCount === 0) {
    message += ` Terima kasih juga telah mengerjakan ujian ini dengan penuh kejujuran dan integritas tinggi! 🎖️`;
  }

  return {
    title,
    badge,
    badgeColor,
    message,
    strengths: masteredTopics.length > 0 ? masteredTopics : ['Semangat belajar dan tekad menyelesaikan ujian'],
    growthAreas: reviewTopics.length > 0 ? reviewTopics : ['Mempertahankan konsistensi capaian tertinggi'],
    actionPlan,
  };
}
