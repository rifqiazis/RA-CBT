import type { StudentSafeOfflinePackage, StudentUser } from '@/lib/types';
import {
  assertNoAnswerKeysInStudentPayload,
  computeStudentSafePayloadHash,
  sha256HexFromBytes,
} from './crypto';
import {
  getOfflineAssetRecord,
  getOfflinePackageRecord,
  makeStudentExamKey,
  putOfflineAssetRecord,
  putOfflinePackageRecord,
} from './indexedDb';

export interface OfflinePreparationProgress {
  phase: 'fetching_manifest' | 'downloading_assets' | 'verifying_integrity' | 'ready';
  completedSteps: number;
  totalSteps: number;
  message: string;
}

export type OfflinePreparationResult =
  | {
      ok: true;
      pkg: StudentSafeOfflinePackage;
      downloadedAssetsCount: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Downloads a signed student-safe examination package, downloads and SHA-256-verifies
 * every required question/option image, pre-warms the PWA Service Worker shell,
 * and marks the exam `Offline Ready` ONLY if 100% of assets pass verification.
 */
export async function prepareExamPackageForOffline(params: {
  examId: string;
  student: Pick<StudentUser, 'nisn' | 'name' | 'className' | 'schoolId'>;
  fetchImpl?: typeof fetch;
  onProgress?: (progress: OfflinePreparationProgress) => void;
}): Promise<OfflinePreparationResult> {
  const fetcher = params.fetchImpl ?? globalThis.fetch;

  params.onProgress?.({
    phase: 'fetching_manifest',
    completedSteps: 0,
    totalSteps: 2,
    message: 'Mengunduh manifes soal & otorisasi offline dari server...',
  });

  let pkg: StudentSafeOfflinePackage;
  try {
    const res = await fetcher(`/api/offline/package/${encodeURIComponent(params.examId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: params.student.nisn,
        studentName: params.student.name,
        studentClass: params.student.className,
        schoolId: params.student.schoolId,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.success || !json.data) {
      return {
        ok: false,
        error: json.message || 'Gagal menyiapkan paket ujian offline dari server.',
      };
    }
    pkg = json.data as StudentSafeOfflinePackage;
  } catch {
    return {
      ok: false,
      error:
        'Tidak dapat mengunduh paket ujian. Pastikan koneksi internet aktif saat persiapan offline.',
    };
  }

  // 1. Verify zero answer keys exist in downloaded package
  try {
    assertNoAnswerKeysInStudentPayload(pkg);
  } catch {
    return {
      ok: false,
      error: 'Paket soal ditolak karena gagal memenuhi standar keamanan payload kandidat.',
    };
  }

  // 2. Verify canonical SHA-256 checksum of downloaded questions
  const computedPayloadHash = await computeStudentSafePayloadHash({
    examId: pkg.examId,
    version: pkg.version,
    durationMinutes: pkg.durationMinutes,
    passingScore: pkg.passingScore,
    questions: pkg.questions,
  });

  if (
    computedPayloadHash !== pkg.payloadSha256 ||
    pkg.lease.packageSha256 !== pkg.payloadSha256
  ) {
    return {
      ok: false,
      error: 'Verifikasi integritas paket soal gagal (checksum SHA-256 tidak cocok).',
    };
  }

  // 3. Download and verify EVERY required image asset before allowing Offline Ready!
  const totalSteps = pkg.requiredAssets.length + 2;
  let completedAssets = 0;

  for (const requiredAsset of pkg.requiredAssets) {
    params.onProgress?.({
      phase: 'downloading_assets',
      completedSteps: 1 + completedAssets,
      totalSteps,
      message: `Mengunduh & memverifikasi gambar (${completedAssets + 1}/${pkg.requiredAssets.length})...`,
    });

    let assetBytes: Uint8Array;
    try {
      const assetRes = await fetcher(requiredAsset.downloadUrl);
      if (!assetRes.ok) {
        return {
          ok: false,
          error: `Gagal mengunduh gambar soal (${requiredAsset.assetId.slice(0, 8)}). Mode Offline Ready dibatalkan demi kelengkapan soal.`,
        };
      }
      const buf = await assetRes.arrayBuffer();
      assetBytes = new Uint8Array(buf);
    } catch {
      return {
        ok: false,
        error: `Unduhan gambar soal terputus (${requiredAsset.assetId.slice(0, 8)}). Pastikan seluruh gambar berhasil diunduh sebelum offline.`,
      };
    }

    if (assetBytes.byteLength === 0) {
      return {
        ok: false,
        error: `Berkas gambar soal kosong (${requiredAsset.assetId.slice(0, 8)}).`,
      };
    }

    const actualAssetHash = await sha256HexFromBytes(assetBytes);
    if (actualAssetHash !== requiredAsset.sha256Checksum) {
      return {
        ok: false,
        error: `Integritas gambar soal tidak valid (SHA-256 mismatch pada ${requiredAsset.assetId.slice(0, 8)}).`,
      };
    }

    await putOfflineAssetRecord({
      assetId: requiredAsset.assetId,
      examId: pkg.examId,
      mimeType: requiredAsset.mimeType,
      byteSize: assetBytes.byteLength,
      sha256Checksum: actualAssetHash,
      bytes: assetBytes,
      savedAt: new Date().toISOString(),
    });

    completedAssets += 1;
  }

  params.onProgress?.({
    phase: 'verifying_integrity',
    completedSteps: totalSteps - 1,
    totalSteps,
    message: 'Memverifikasi ketersediaan lokal seluruh gambar di IndexedDB...',
  });

  // 4. Final read-back verification from IndexedDB to confirm every asset is locally readable
  for (const requiredAsset of pkg.requiredAssets) {
    const storedAsset = await getOfflineAssetRecord(requiredAsset.assetId);
    if (
      !storedAsset ||
      storedAsset.bytes.byteLength === 0 ||
      storedAsset.sha256Checksum !== requiredAsset.sha256Checksum
    ) {
      return {
        ok: false,
        error: 'Verifikasi penyimpanan lokal gambar gagal. Paket belum siap offline.',
      };
    }
  }

  // 5. Commit verified package as Offline Ready
  await putOfflinePackageRecord({
    cacheKey: makeStudentExamKey(params.student.nisn, pkg.examId),
    studentId: params.student.nisn,
    examId: pkg.examId,
    pkg,
    status: 'ready',
    verifiedAt: new Date().toISOString(),
  });

  // 6. Pre-warm Service Worker App-Shell for offline navigation to /exam/[id]
  if (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    navigator.serviceWorker.controller
  ) {
    navigator.serviceWorker.controller.postMessage({
      type: 'PREWARM_EXAM_SHELL',
      urls: ['/student', `/exam/${pkg.examId}`, '/offline'],
    });
  }

  params.onProgress?.({
    phase: 'ready',
    completedSteps: totalSteps,
    totalSteps,
    message: 'Paket soal & seluruh gambar siap dikerjakan tanpa internet (Offline Ready).',
  });

  return {
    ok: true,
    pkg,
    downloadedAssetsCount: completedAssets,
  };
}

/**
 * Verifies at exam start time that an offline-prepared package AND all its required
 * image assets remain intact in IndexedDB before launching in offline mode.
 */
export async function verifyLocalPackageReadyToStart(params: {
  studentId: string;
  examId: string;
  nowMs?: number;
}): Promise<
  | { ok: true; pkg: StudentSafeOfflinePackage }
  | { ok: false; code: 'NOT_PREPARED' | 'MISSING_ASSET' | 'LEASE_EXPIRED'; error: string }
> {
  const record = await getOfflinePackageRecord(params.studentId, params.examId);
  if (!record) {
    return {
      ok: false,
      code: 'NOT_PREPARED',
      error: 'Paket ujian belum diunduh untuk mode offline.',
    };
  }

  const now = params.nowMs ?? Date.now();
  const expiresMs = new Date(record.pkg.lease.expiresAt).getTime();
  if (Number.isNaN(expiresMs) || now > expiresMs) {
    return {
      ok: false,
      code: 'LEASE_EXPIRED',
      error:
        'Masa berlaku paket offline telah berakhir. Hubungkan ke internet untuk memperbarui otorisasi ujian.',
    };
  }

  for (const asset of record.pkg.requiredAssets) {
    const stored = await getOfflineAssetRecord(asset.assetId);
    if (!stored || stored.bytes.byteLength === 0 || stored.sha256Checksum !== asset.sha256Checksum) {
      return {
        ok: false,
        code: 'MISSING_ASSET',
        error:
          'Sebagian gambar soal tidak ditemukan di penyimpanan lokal. Unduh ulang paket soal saat terhubung ke internet.',
      };
    }
  }

  return { ok: true, pkg: record.pkg };
}
