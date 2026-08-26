import { Question, QuestionOption, DifficultyLevel } from './types';

/**
 * Extract text from a PDF File in browser using pdfjs-dist
 */
export async function extractTextFromPDFFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();

  try {
    // Dynamic import to support client-side bundling
    const pdfjsLib = await import('pdfjs-dist');

    // Configure worker
    if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version || '3.11.174'}/pdf.worker.min.js`;
    }

    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    let fullText = '';
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join(' ');
      fullText += pageText + '\n\n';
    }

    return fullText;
  } catch (err: any) {
    console.warn('pdfjs-dist direct extraction error, falling back to binary scan:', err);
    // Fallback: simple text extraction from printable ASCII in ArrayBuffer
    const bytes = new Uint8Array(arrayBuffer);
    let str = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if ((b >= 32 && b <= 126) || b === 10 || b === 13) {
        str += String.fromCharCode(b);
      }
    }
    return str;
  }
}

/**
 * Parses raw text extracted from PDF or copy-pasted exam paper into Question objects
 */
export function parseExamTextToQuestions(rawText: string, defaultTopic: string = 'Umum'): Question[] {
  if (!rawText || !rawText.trim()) return [];

  // Normalize line endings
  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split text by numbered questions: e.g. "1.", "1)", "Soal 1.", "No. 1", "[1]"
  const questionBlocks: string[] = [];
  const regexQuestionSplit = /(?:^|\n)(?:(?:Soal|No\.?|Nomor)?\s*(\d{1,3})[\.\)\:\-\]])\s+/i;

  const parts = text.split(regexQuestionSplit);
  if (parts.length > 1) {
    // parts alternates: [preamble, number1, body1, number2, body2, ...]
    for (let i = 1; i < parts.length; i += 2) {
      const qNum = parts[i];
      const qBody = parts[i + 1] || '';
      questionBlocks.push(`${qNum}. ${qBody}`);
    }
  } else {
    // Fallback: Split by double newlines
    const paragraphs = text.split(/\n\s*\n/);
    paragraphs.forEach((p, idx) => {
      if (p.trim()) questionBlocks.push(`${idx + 1}. ${p.trim()}`);
    });
  }

  const questions: Question[] = [];

  questionBlocks.forEach((block, index) => {
    const qNum = index + 1;
    const qId = `pdf_q_${Date.now()}_${qNum}`;

    // Extract options: A., B., C., D.
    const optRegex = /(?:^|\s|\n)([A-Ea-e])[\.\)\:\-]\s+([\s\S]*?)(?=(?:(?:[A-Ea-e][\.\)\:\-])|\n\s*Kunci|\n\s*Pembahasan|$))/g;

    const options: QuestionOption[] = [];
    let match: RegExpExecArray | null;

    let cleanPrompt = block;
    // Find where options begin
    const firstOptIndex = block.search(/(?:^|\s|\n)[A-Ea-e][\.\)\:\-]\s+/);
    if (firstOptIndex !== -1) {
      cleanPrompt = block.substring(0, firstOptIndex).trim();
      // Remove leading number from prompt
      cleanPrompt = cleanPrompt.replace(/^(?:(?:Soal|No\.?|Nomor)?\s*\d{1,3}[\.\)\:\-\]]\s*)/i, '').trim();

      const optionsSubstring = block.substring(firstOptIndex);
      while ((match = optRegex.exec(optionsSubstring)) !== null) {
        const letter = match[1].toUpperCase();
        const optText = match[2].trim().replace(/\n+/g, ' ');
        if (['A', 'B', 'C', 'D', 'E'].includes(letter)) {
          options.push({
            id: letter,
            text: optText,
          });
        }
      }
    } else {
      cleanPrompt = block.replace(/^(?:(?:Soal|No\.?|Nomor)?\s*\d{1,3}[\.\)\:\-\]]\s*)/i, '').trim();
    }

    // Ensure we have at least standard A, B, C, D options
    if (options.length === 0) {
      options.push(
        { id: 'A', text: 'Pilihan A' },
        { id: 'B', text: 'Pilihan B' },
        { id: 'C', text: 'Pilihan C' },
        { id: 'D', text: 'Pilihan D' }
      );
    }

    // Check for Answer Key: "Kunci: A" or "Jawaban: B"
    let correctOptionId = 'A';
    const keyMatch = block.match(/(?:Kunci(?: Jawaban)?|Jawaban)\s*[\:\=]?\s*([A-Ea-e])/i);
    if (keyMatch) {
      correctOptionId = keyMatch[1].toUpperCase();
    }

    // Check for Explanation: "Pembahasan: ..."
    let explanation = 'Pembahasan belum ditambahkan.';
    const expMatch = block.match(/(?:Pembahasan|Penjelasan)\s*[\:\=]?\s*([\s\S]*?)$/i);
    if (expMatch) {
      explanation = expMatch[1].trim();
    }

    // Guess difficulty based on keywords
    let difficulty: DifficultyLevel = 'Sedang';
    if (cleanPrompt.length < 50) difficulty = 'Mudah';
    if (cleanPrompt.includes('Hitung') || cleanPrompt.includes('Analisis') || cleanPrompt.includes('Tentukan')) {
      difficulty = cleanPrompt.length > 120 ? 'Sulit' : 'Sedang';
    }

    questions.push({
      id: qId,
      number: qNum,
      topic: defaultTopic,
      difficulty,
      weight: 10,
      prompt: cleanPrompt || `Pertanyaan nomor ${qNum}`,
      options,
      correctOptionId,
      explanation,
    });
  });

  return questions;
}
