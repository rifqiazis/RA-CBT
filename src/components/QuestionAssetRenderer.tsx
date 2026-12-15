'use client';

import React, { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import type { QuestionAsset, QuestionAssetPlacement } from '@/lib/types';
import { Modal } from '@/components/ui/Modal';

export interface QuestionAssetRendererProps {
  assets?: QuestionAsset[];
  legacyImageUrl?: string;
  placementFilter?: QuestionAssetPlacement | QuestionAssetPlacement[];
  optionId?: string;
  /** Map of assetId -> local Object URL created from IndexedDB offline blobs */
  offlineBlobUrls?: Record<string, string>;
}

export function QuestionAssetRenderer({
  assets = [],
  legacyImageUrl,
  placementFilter,
  optionId,
  offlineBlobUrls,
}: QuestionAssetRendererProps) {
  const [zoomedAsset, setZoomedAsset] = useState<{
    src: string;
    alt: string;
    caption?: string | null;
  } | null>(null);

  const allowedPlacements = Array.isArray(placementFilter)
    ? placementFilter
    : placementFilter
      ? [placementFilter]
      : null;

  const matchingAssets = [...assets]
    .filter((a) => {
      if (optionId !== undefined) {
        return a.placement === 'option' && a.optionId === optionId;
      }
      if (allowedPlacements) {
        return allowedPlacements.includes(a.placement);
      }
      return a.placement !== 'option';
    })
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const showLegacyFallback =
    optionId === undefined &&
    assets.length === 0 &&
    Boolean(legacyImageUrl) &&
    (!allowedPlacements || allowedPlacements.includes('below_prompt'));

  if (matchingAssets.length === 0 && !showLegacyFallback) {
    return null;
  }

  return (
    <>
      <div className="space-y-3">
        {matchingAssets.map((asset) => {
          const resolvedSrc = offlineBlobUrls?.[asset.id] || asset.url || '';
          if (!resolvedSrc) return null;

          return (
            <figure
              key={asset.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80 p-2.5"
            >
              <div className="relative flex justify-center">
                <img
                  src={resolvedSrc}
                  alt={asset.altText || 'Ilustrasi soal'}
                  loading="eager"
                  className="max-h-72 w-auto max-w-full rounded-xl object-contain"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomedAsset({
                      src: resolvedSrc,
                      alt: asset.altText || 'Ilustrasi soal',
                      caption: asset.caption,
                    });
                  }}
                  aria-label={`Perbesar gambar: ${asset.altText || 'Ilustrasi soal'}`}
                  className="absolute bottom-2 right-2 inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur transition hover:bg-slate-950"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  <span>Perbesar</span>
                </button>
              </div>
              {asset.caption ? (
                <figcaption className="mt-2 text-center text-xs text-slate-600">
                  {asset.caption}
                </figcaption>
              ) : null}
            </figure>
          );
        })}

        {showLegacyFallback && legacyImageUrl ? (
          <figure className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80 p-2.5">
            <div className="flex justify-center">
              <img
                src={legacyImageUrl}
                alt="Ilustrasi pertanyaan"
                className="max-h-72 w-auto max-w-full rounded-xl object-contain"
              />
            </div>
          </figure>
        ) : null}
      </div>

      <Modal
        open={Boolean(zoomedAsset)}
        onClose={() => setZoomedAsset(null)}
        title="Pratinjau Penuh Ilustrasi Soal"
        description={zoomedAsset?.caption || zoomedAsset?.alt}
        maxWidthClass="max-w-3xl"
      >
        {zoomedAsset && (
          <div className="flex flex-col items-center gap-3">
            <img
              src={zoomedAsset.src}
              alt={zoomedAsset.alt}
              className="max-h-[70svh] w-auto max-w-full rounded-xl object-contain"
            />
            {zoomedAsset.caption ? (
              <p className="text-center text-xs text-slate-600">{zoomedAsset.caption}</p>
            ) : null}
          </div>
        )}
      </Modal>
    </>
  );
}
