import type { SupportedImageMimeType } from '@/lib/types';

export const DEFAULT_MAX_QUESTION_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_DIMENSION_PX = 8192;

export function getConfiguredMaxQuestionImageBytes(): number {
  const raw = process.env.NEXT_PUBLIC_MAX_QUESTION_IMAGE_BYTES;
  if (!raw) return DEFAULT_MAX_QUESTION_IMAGE_BYTES;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 10_240 || parsed > 20 * 1024 * 1024) {
    return DEFAULT_MAX_QUESTION_IMAGE_BYTES;
  }
  return parsed;
}

export interface ValidatedImageMetadata {
  mimeType: SupportedImageMimeType;
  extension: 'jpg' | 'png' | 'webp';
  byteSize: number;
  width: number;
  height: number;
  sha256Checksum: string;
}

export type ImageValidationResult =
  | { ok: true; meta: ValidatedImageMetadata }
  | { ok: false; error: string };

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  // PNG magic: 89 50 4E 47 0D 0A 1A 0A + IHDR chunk at offset 12..24
  if (
    bytes.length < 24 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0d ||
    bytes[5] !== 0x0a ||
    bytes[6] !== 0x1a ||
    bytes[7] !== 0x0a
  ) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  return { width, height };
}

function parseJpegDimensions(
  bytes: Uint8Array
): { width: number; height: number } | null {
  // JPEG SOI: FF D8 FF
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return null;
  }

  let offset = 2;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }

    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }

    if (offset + 4 >= bytes.length) break;
    const segmentLength = view.getUint16(offset + 2, false);
    if (segmentLength < 2 || offset + 2 + segmentLength > bytes.length) {
      break;
    }

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof && offset + 9 <= bytes.length) {
      const height = view.getUint16(offset + 5, false);
      const width = view.getUint16(offset + 7, false);
      return { width, height };
    }

    offset += 2 + segmentLength;
  }

  return null;
}

function parseWebpDimensions(
  bytes: Uint8Array
): { width: number; height: number } | null {
  // RIFF....WEBP
  if (
    bytes.length < 30 ||
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x49 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x46 ||
    bytes[8] !== 0x57 ||
    bytes[9] !== 0x45 ||
    bytes[10] !== 0x42 ||
    bytes[11] !== 0x50
  ) {
    return null;
  }

  const chunkHeader = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (chunkHeader === 'VP8X' && bytes.length >= 30) {
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    return { width, height };
  }

  if (chunkHeader === 'VP8 ' && bytes.length >= 30) {
    // Keyframe start code 9D 01 2A at bytes 23..25
    if (bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      const width = view.getUint16(26, true) & 0x3fff;
      const height = view.getUint16(28, true) & 0x3fff;
      return { width, height };
    }
  }

  if (chunkHeader === 'VP8L' && bytes.length >= 25 && bytes[20] === 0x2f) {
    const b0 = bytes[21];
    const b1 = bytes[22];
    const b2 = bytes[23];
    const b3 = bytes[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }

  return null;
}

/**
 * Validates image file size, declared MIME type, actual binary magic bytes,
 * pixel dimensions, and computes a SHA-256 integrity checksum.
 */
export async function validateQuestionImageBytes(params: {
  bytes: Uint8Array;
  declaredMimeType?: string | null;
  maxSizeBytes?: number;
}): Promise<ImageValidationResult> {
  const maxBytes = params.maxSizeBytes ?? getConfiguredMaxQuestionImageBytes();
  const { bytes } = params;

  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, error: 'Berkas gambar kosong.' };
  }

  if (bytes.byteLength > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Ukuran gambar melebihi batas maksimal ${maxMb} MB.`,
    };
  }

  let detectedMime: SupportedImageMimeType | null = null;
  let extension: 'jpg' | 'png' | 'webp' = 'png';
  let dimensions: { width: number; height: number } | null = null;

  const pngDims = parsePngDimensions(bytes);
  if (pngDims) {
    detectedMime = 'image/png';
    extension = 'png';
    dimensions = pngDims;
  } else {
    const jpegDims = parseJpegDimensions(bytes);
    if (jpegDims) {
      detectedMime = 'image/jpeg';
      extension = 'jpg';
      dimensions = jpegDims;
    } else {
      const webpDims = parseWebpDimensions(bytes);
      if (webpDims) {
        detectedMime = 'image/webp';
        extension = 'webp';
        dimensions = webpDims;
      }
    }
  }

  if (!detectedMime || !dimensions) {
    return {
      ok: false,
      error:
        'Konten berkas tidak valid. Hanya gambar asli berformat JPG/JPEG, PNG, atau WebP yang diizinkan.',
    };
  }

  const normalizedDeclared = params.declaredMimeType?.trim().toLowerCase();
  if (normalizedDeclared) {
    const normalizedExpected =
      normalizedDeclared === 'image/jpg' ? 'image/jpeg' : normalizedDeclared;
    if (normalizedExpected !== detectedMime) {
      return {
        ok: false,
        error: `Tipe MIME berkas (${normalizedDeclared}) tidak sesuai dengan isi biner sebenarnya (${detectedMime}).`,
      };
    }
  }

  if (
    dimensions.width < 1 ||
    dimensions.height < 1 ||
    dimensions.width > MAX_IMAGE_DIMENSION_PX ||
    dimensions.height > MAX_IMAGE_DIMENSION_PX
  ) {
    return {
      ok: false,
      error: `Dimensi gambar (${dimensions.width}x${dimensions.height}px) berada di luar batas wajar (1–${MAX_IMAGE_DIMENSION_PX}px).`,
    };
  }

  const sha256Checksum = await computeSha256Hex(bytes);

  return {
    ok: true,
    meta: {
      mimeType: detectedMime,
      extension,
      byteSize: bytes.byteLength,
      width: dimensions.width,
      height: dimensions.height,
      sha256Checksum,
    },
  };
}
