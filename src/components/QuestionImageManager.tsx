'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  QuestionAsset,
  QuestionAssetPlacement,
  QuestionOption,
  TeacherUser,
} from '@/lib/types';
import { FileUploader } from '@/components/ui/FileUploader';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';

export interface QuestionImageManagerProps {
  questionId: string;
  options: QuestionOption[];
  assets: QuestionAsset[];
  actor: TeacherUser | null;
  onChange: (nextAssets: QuestionAsset[]) => void;
}

const PLACEMENT_OPTIONS: Array<{ value: QuestionAssetPlacement; label: string }> = [
  { value: 'above_prompt', label: 'Di Atas Teks Soal' },
  { value: 'below_prompt', label: 'Di Bawah Teks Soal' },
  { value: 'inline_prompt', label: 'Sisipan Batang Soal' },
  { value: 'option', label: 'Lampiran Pilihan Jawaban (A/B/C/D)' },
];

export function QuestionImageManager({
  questionId,
  options,
  assets,
  actor,
  onChange,
}: QuestionImageManagerProps) {
  const [newPlacement, setNewPlacement] =
    useState<QuestionAssetPlacement>('below_prompt');
  const [newOptionId, setNewOptionId] = useState<string>(options[0]?.id ?? 'A');
  const [newAltText, setNewAltText] = useState('');
  const [newCaption, setNewCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [assetToDelete, setAssetToDelete] = useState<QuestionAsset | null>(null);

  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingAsset, setReplacingAsset] = useState<QuestionAsset | null>(null);

  const authHeaders = (): Record<string, string> =>
    actor
      ? {
          'x-cbt-actor-id': actor.id,
          'x-cbt-actor-username': actor.username,
          'x-cbt-actor-role': actor.role,
        }
      : {};

  const uploadSingleFile = async (
    file: File,
    overrides?: {
      placement: QuestionAssetPlacement;
      optionId: string | null;
      altText: string;
      caption: string | null;
      displayOrder: number;
      replaceId?: string;
    }
  ) => {
    setErrorMsg(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.set('file', file);
      formData.set('questionId', questionId);
      const placement = overrides?.placement ?? newPlacement;
      formData.set('placement', placement);
      if (placement === 'option') {
        formData.set('optionId', overrides?.optionId ?? newOptionId);
      }
      formData.set(
        'altText',
        (overrides?.altText ?? newAltText.trim()) ||
          `Ilustrasi ${file.name.replace(/\.[^.]+$/, '')}`
      );
      if (overrides?.caption ?? newCaption.trim()) {
        formData.set('caption', overrides?.caption ?? newCaption.trim());
      }
      formData.set(
        'displayOrder',
        String(overrides?.displayOrder ?? assets.length)
      );

      const res = await fetch('/api/questions/assets', {
        method: 'POST',
        headers: authHeaders(),
        body: formData,
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setErrorMsg(json.message || 'Gagal mengunggah gambar soal.');
        return;
      }

      const uploadedAsset = json.data as QuestionAsset;

      if (overrides?.replaceId) {
        // Delete previous asset on server and replace in position
        await fetch(`/api/questions/assets/${overrides.replaceId}`, {
          method: 'DELETE',
          headers: authHeaders(),
        }).catch(() => {});
        onChange(
          assets.map((a) => (a.id === overrides.replaceId ? uploadedAsset : a))
        );
      } else {
        onChange([...assets, uploadedAsset]);
        setNewAltText('');
        setNewCaption('');
      }
    } catch {
      setErrorMsg('Koneksi terputus saat mengunggah gambar.');
    } finally {
      setUploading(false);
      setReplacingAsset(null);
    }
  };

  const handleUpdateMeta = async (
    asset: QuestionAsset,
    patch: Partial<Pick<QuestionAsset, 'altText' | 'caption' | 'placement' | 'optionId'>>
  ) => {
    const nextPlacement = patch.placement ?? asset.placement;
    const nextOptionId =
      nextPlacement === 'option'
        ? patch.optionId ?? asset.optionId ?? options[0]?.id ?? 'A'
        : null;

    const updatedLocal: QuestionAsset = {
      ...asset,
      ...patch,
      placement: nextPlacement,
      optionId: nextOptionId,
    };

    onChange(assets.map((a) => (a.id === asset.id ? updatedLocal : a)));

    await fetch(`/api/questions/assets/${asset.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({
        altText: updatedLocal.altText,
        caption: updatedLocal.caption,
        placement: updatedLocal.placement,
        optionId: updatedLocal.optionId,
      }),
    }).catch(() => {});
  };

  const handleConfirmDelete = async () => {
    if (!assetToDelete) return;
    const targetId = assetToDelete.id;
    setAssetToDelete(null);

    await fetch(`/api/questions/assets/${targetId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    }).catch(() => {});

    onChange(assets.filter((a) => a.id !== targetId));
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-sky-700 shadow-sm">
            <ImageIcon aria-hidden="true" className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-xs font-extrabold text-slate-900">
              Lampiran Gambar Soal &amp; Opsi ({assets.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Tersimpan aman di bucket privat <code>question-assets</code> &amp; ikut diunduh untuk
              mode ujian offline.
            </p>
          </div>
        </div>
      </div>

      {/* Placement & Metadata Before Upload */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Posisi Gambar Baru
          </label>
          <select
            value={newPlacement}
            onChange={(e) =>
              setNewPlacement(e.target.value as QuestionAssetPlacement)
            }
            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900"
          >
            {PLACEMENT_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {newPlacement === 'option' ? (
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Target Opsi Jawaban
            </label>
            <select
              value={newOptionId}
              onChange={(e) => setNewOptionId(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-slate-900"
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  Opsi {opt.id}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Teks Alternatif (Alt Text Aksesibilitas)
            </label>
            <input
              type="text"
              value={newAltText}
              onChange={(e) => setNewAltText(e.target.value)}
              placeholder="Contoh: Grafik fungsi kuadrat memotong sumbu X"
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-slate-900"
            />
          </div>
        )}
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Keterangan Gambar / Caption (Opsional)
        </label>
        <input
          type="text"
          value={newCaption}
          onChange={(e) => setNewCaption(e.target.value)}
          placeholder="Contoh: Gambar 1.2 — Skema rangkaian listrik paralel"
          className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-slate-900"
        />
      </div>

      <FileUploader
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={uploading}
        label={
          uploading
            ? 'Memvalidasi dimensi, magic-bytes & mengunggah gambar...'
            : 'Unggah Gambar Soal (JPG, JPEG, PNG, WebP)'
        }
        helperText="Validasi otomatis tipe MIME, tanda tangan biner, dimensi piksel & checksum SHA-256 · Maks. 5 MB"
        onFilesSelected={async (files) => {
          for (const file of files) {
            await uploadSingleFile(file);
          }
        }}
        onValidationError={(msg) => setErrorMsg(msg)}
      />

      {uploading && (
        <div className="flex items-center gap-2 text-xs font-bold text-sky-700">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Memproses unggahan ke penyimpanan privat...</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Hidden input for replacing an existing image */}
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && replacingAsset) {
            uploadSingleFile(f, {
              placement: replacingAsset.placement,
              optionId: replacingAsset.optionId ?? null,
              altText: replacingAsset.altText,
              caption: replacingAsset.caption ?? null,
              displayOrder: replacingAsset.displayOrder,
              replaceId: replacingAsset.id,
            });
          }
          e.target.value = '';
        }}
      />

      {/* Attached Images List */}
      {assets.length > 0 && (
        <div className="space-y-3 pt-1">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
            >
              <div className="flex flex-col gap-3 sm:flex-row">
                {asset.url ? (
                  <img
                    src={asset.url}
                    alt={asset.altText || 'Pratinjau gambar'}
                    className="h-24 w-28 shrink-0 rounded-xl border border-slate-100 bg-slate-50 object-contain"
                  />
                ) : null}

                <div className="min-w-0 flex-1 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate font-extrabold text-slate-900">
                      {asset.fileName || asset.storagePath.split('/').pop()}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {asset.width && asset.height
                        ? `${asset.width}×${asset.height}px · `
                        : ''}
                      {(asset.byteSize / 1024).toFixed(1)} KB · SHA-256:{' '}
                      {asset.sha256Checksum.slice(0, 8)}…
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      aria-label="Posisi gambar"
                      value={asset.placement}
                      onChange={(e) =>
                        handleUpdateMeta(asset, {
                          placement: e.target.value as QuestionAssetPlacement,
                        })
                      }
                      className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {PLACEMENT_OPTIONS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>

                    {asset.placement === 'option' ? (
                      <select
                        aria-label="Pilih opsi jawaban"
                        value={asset.optionId ?? options[0]?.id ?? 'A'}
                        onChange={(e) =>
                          handleUpdateMeta(asset, { optionId: e.target.value })
                        }
                        className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800"
                      >
                        {options.map((o) => (
                          <option key={o.id} value={o.id}>
                            Opsi {o.id}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        aria-label="Alt text gambar"
                        value={asset.altText}
                        onChange={(e) =>
                          handleUpdateMeta(asset, { altText: e.target.value })
                        }
                        placeholder="Alt text..."
                        className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    )}
                  </div>

                  <input
                    type="text"
                    aria-label="Caption gambar"
                    value={asset.caption ?? ''}
                    onChange={(e) =>
                      handleUpdateMeta(asset, {
                        caption: e.target.value || null,
                      })
                    }
                    placeholder="Keterangan / caption gambar (opsional)..."
                    className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                  />

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingAsset(asset);
                        replaceInputRef.current?.click();
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Ganti Gambar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssetToDelete(asset)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(assetToDelete)}
        onClose={() => setAssetToDelete(null)}
        onConfirm={handleConfirmDelete}
        tone="danger"
        title="Hapus Lampiran Gambar?"
        description="Gambar ini akan dihapus dari butir soal dan bucket penyimpanan privat."
        confirmLabel="Ya, Hapus Gambar"
      />
    </div>
  );
}
