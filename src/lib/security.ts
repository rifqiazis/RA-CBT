import { Question, QuestionOption } from './types';

/**
 * Simple deterministic seeded pseudo-random number generator (Mulberry32)
 */
function createSeededRandom(seedString: string) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedString.length; i++) {
    h = Math.imul(h ^ seedString.charCodeAt(i), 16777619);
  }
  let s = h >>> 0;

  return function next(): number {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fisher-Yates shuffle with seeded random generator
 */
export function shuffleArraySeeded<T>(array: T[], seed: string): T[] {
  const result = [...array];
  const rng = createSeededRandom(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Shuffles exam questions and their options based on student ID
 */
export function getShuffledExamForStudent<
  T extends { id: string; number: number; options: QuestionOption[] } = Question,
>(
  questions: T[],
  studentId: string,
  examId: string,
  shuffleQuestions: boolean,
  shuffleOptions: boolean
): {
  shuffledQuestions: T[];
  questionOrderMap: string[];
  optionOrderMaps: Record<string, string[]>;
} {
  const seedBase = `${examId}-${studentId}`;

  let orderedQuestions = [...questions];
  if (shuffleQuestions) {
    orderedQuestions = shuffleArraySeeded(questions, `${seedBase}-questions`);
  }

  const questionOrderMap = orderedQuestions.map((q) => q.id);
  const optionOrderMaps: Record<string, string[]> = {};

  const processedQuestions = orderedQuestions.map((q, idx) => {
    let options: QuestionOption[] = [...q.options];
    if (shuffleOptions) {
      options = shuffleArraySeeded(q.options, `${seedBase}-opt-${q.id}`);
    }
    optionOrderMaps[q.id] = options.map((o) => o.id);

    return {
      ...q,
      number: idx + 1, // Display number in order presented to this student
      options,
    };
  });

  return {
    shuffledQuestions: processedQuestions,
    questionOrderMap,
    optionOrderMaps,
  };
}

/**
 * Request Fullscreen cross-browser helper
 */
export async function enterFullscreen(element: HTMLElement = document.documentElement): Promise<boolean> {
  try {
    if (element.requestFullscreen) {
      await element.requestFullscreen();
      return true;
    } else if ((element as any).webkitRequestFullscreen) {
      await (element as any).webkitRequestFullscreen();
      return true;
    } else if ((element as any).msRequestFullscreen) {
      await (element as any).msRequestFullscreen();
      return true;
    }
  } catch (err) {
    console.warn('Fullscreen request rejected or not permitted:', err);
  }
  return false;
}

/**
 * Exit Fullscreen helper
 */
export async function exitFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch (err) {
    console.warn('Exit fullscreen error:', err);
  }
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    webkitFullscreenEnabled?: boolean;
  };
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
  };
  return Boolean(
    (document.fullscreenEnabled && typeof el.requestFullscreen === 'function') ||
      (doc.webkitFullscreenEnabled && typeof el.webkitRequestFullscreen === 'function')
  );
}

/**
 * Checks if current document is in fullscreen mode
 */
export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement
  );
}
