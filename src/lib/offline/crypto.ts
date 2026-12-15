import type { StudentSafeQuestion } from '@/lib/types';

export async function sha256HexFromBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256HexFromString(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  return sha256HexFromBytes(encoded);
}

/**
 * Deterministic canonical SHA-256 digest of a student-safe exam payload.
 */
export async function computeStudentSafePayloadHash(params: {
  examId: string;
  version: number;
  durationMinutes: number;
  passingScore: number;
  questions: StudentSafeQuestion[];
}): Promise<string> {
  const canonical = JSON.stringify({
    examId: params.examId,
    version: params.version,
    durationMinutes: params.durationMinutes,
    passingScore: params.passingScore,
    questions: params.questions.map((q) => ({
      id: q.id,
      number: q.number,
      topic: q.topic,
      difficulty: q.difficulty,
      weight: q.weight,
      prompt: q.prompt,
      imageUrl: q.imageUrl ?? null,
      assetIds: (q.assets ?? []).map((a) => `${a.id}:${a.sha256Checksum}`),
      options: q.options.map((o) => ({
        id: o.id,
        text: o.text,
      })),
    })),
  });

  return sha256HexFromString(canonical);
}

/**
 * Security assertion verifying that no answer keys (`correctOptionId` / `correct_option_id`)
 * or unreleased explanations exist anywhere in a student examination payload.
 */
export function assertNoAnswerKeysInStudentPayload(payload: unknown): void {
  const serialized = JSON.stringify(payload);
  if (
    serialized.includes('"correctOptionId"') ||
    serialized.includes('"correct_option_id"') ||
    serialized.includes('"explanation"')
  ) {
    throw new Error(
      'SECURITY_VIOLATION: Student examination payload contains forbidden answer-key or explanation fields.'
    );
  }
}
