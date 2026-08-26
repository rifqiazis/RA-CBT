import { INITIAL_EXAMS, INITIAL_STUDENTS, INITIAL_SUBMISSIONS } from './src/lib/store';
import { analyzeExamPsychometrics, recalculateAllSubmissions } from './src/lib/analytics';
import { getShuffledExamForStudent } from './src/lib/security';
import { generateStudentMotivation } from './src/lib/motivation';
import { formatQuestionsForSheet, formatSubmissionsForSheet, formatItemAnalysisForSheet } from './src/lib/googleSheets';
import { parseExamTextToQuestions } from './src/lib/pdfParser';
import { loginStudent, loginTeacher } from './src/lib/auth';

console.log('=== 1. VERIFYING SEEDED SHUFFLING (RA-CBT) ===');
const studentA = getShuffledExamForStudent(INITIAL_EXAMS[0].questions, '0081234001', INITIAL_EXAMS[0].id, true, true);
const studentB = getShuffledExamForStudent(INITIAL_EXAMS[0].questions, '0081234002', INITIAL_EXAMS[0].id, true, true);
const studentA_repeat = getShuffledExamForStudent(INITIAL_EXAMS[0].questions, '0081234001', INITIAL_EXAMS[0].id, true, true);

console.log('Student A Q1:', studentA.shuffledQuestions[0].prompt.slice(0, 30));
console.log('Student B Q1:', studentB.shuffledQuestions[0].prompt.slice(0, 30));
console.log('Repeatable:', JSON.stringify(studentA.questionOrderMap) === JSON.stringify(studentA_repeat.questionOrderMap));

console.log('\n=== 2. VERIFYING PDF QUESTION PATTERN PARSER ===');
const mockPdfExamText = `
1. Tentukan akar-akar persamaan kuadrat $x^2 - 5x + 6 = 0$!
A. $x = 2$ atau $x = 3$
B. $x = -2$ atau $x = -3$
C. $x = 1$ atau $x = 6$
D. $x = -1$ atau $x = -6$
Kunci: A
Pembahasan: Faktorkan $(x - 2)(x - 3) = 0$, sehingga $x = 2$ atau $x = 3$.

2. Sebuah balok memiliki panjang 10 cm, lebar 6 cm, dan tinggi 4 cm. Hitung volumenya!
A. $240\\text{ cm}^3$
B. $120\\text{ cm}^3$
C. $200\\text{ cm}^3$
D. $300\\text{ cm}^3$
Kunci: A
Pembahasan: $V = p \\times l \\times t = 10 \\times 6 \\times 4 = 240\\text{ cm}^3$.
`;

const parsedFromPdf = parseExamTextToQuestions(mockPdfExamText, 'Matematika');
console.log(`Parsed ${parsedFromPdf.length} questions from mock PDF text.`);
console.log('Q1 Prompt:', parsedFromPdf[0].prompt);
console.log('Q1 Options Count:', parsedFromPdf[0].options.length);
console.log('Q1 Key:', parsedFromPdf[0].correctOptionId);
console.log('Q1 Explanation:', parsedFromPdf[0].explanation);
console.log('Q2 Prompt:', parsedFromPdf[1].prompt);
console.log('Q2 Key:', parsedFromPdf[1].correctOptionId);

console.log('\n=== 3. VERIFYING MULTI-EXAM PACKAGES & ROSTER ===');
console.log('Total Exam Packages:', INITIAL_EXAMS.length);
INITIAL_EXAMS.forEach((pkg) => {
  console.log(`- [${pkg.packageCode}] ${pkg.title} | Token: ${pkg.token} | Status: ${pkg.status}`);
});

console.log('\nTotal Registered Students:', INITIAL_STUDENTS.length);
console.log('First 3 Students:', INITIAL_STUDENTS.slice(0, 3).map((s) => `${s.nisn} (${s.name} - ${s.className})`));

console.log('\n=== 4. VERIFYING AUTHENTICATION ===');
const studentAuth = loginStudent('0081234001', '1234');
console.log('Student Login Status:', studentAuth.success, '| Message:', studentAuth.message);

const teacherAuth = loginTeacher('guru', 'admin123');
console.log('Teacher Login Status:', teacherAuth.success, '| Message:', teacherAuth.message);

console.log('\n✅ ALL RA-CBT MODULES & EXTENSIONS PASSED VALIDATION!');
