'use client';

import React from 'react';
import { LayoutGrid } from 'lucide-react';
import type { StudentAnswer } from '@/lib/types';

export interface QuestionPaletteProps {
  questions: Array<{ id: string }>;
  currentIndex: number;
  answers: Record<string, StudentAnswer>;
  onSelectIndex: (index: number) => void;
  isOpen: boolean;
  onClose?: () => void;
  compact?: boolean;
}

export const QuestionPalette: React.FC<QuestionPaletteProps> = ({
  questions,
  currentIndex,
  answers,
  onSelectIndex,
  isOpen,
  onClose,
  compact = false,
}) => {
  if (!isOpen) return null;

  const answeredCount = questions.filter(
    (q) => answers[q.id]?.selectedOptionId && !answers[q.id]?.isDoubt
  ).length;
  const doubtCount = questions.filter(
    (q) => Boolean(answers[q.id]?.isDoubt)
  ).length;
  const unansweredCount = Math.max(
    0,
    questions.length - answeredCount - doubtCount
  );

  return (
    <div
      className={
        compact
          ? 'flex flex-col gap-3.5'
          : 'flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5'
      }
    >
      {!compact && (
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <LayoutGrid aria-hidden="true" className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-extrabold text-slate-900">
              Navigasi Nomor Soal
            </h2>
            <p className="text-[11px] text-slate-500">
              Pilih nomor untuk berpindah cepat
            </p>
          </div>
        </div>
      )}

      {/* Status Legend */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-100 bg-slate-50 p-2 text-[11px] font-semibold">
        <div className="flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 shrink-0 rounded bg-emerald-600" />
          <span className="truncate">Dijawab ({answeredCount})</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 shrink-0 rounded bg-amber-400" />
          <span className="truncate">Ragu ({doubtCount})</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 shrink-0 rounded border border-slate-300 bg-white" />
          <span className="truncate">Kosong ({unansweredCount})</span>
        </div>
      </div>

      {/* Touch-friendly 44px minimum grid */}
      <div
        role="group"
        aria-label="Daftar nomor soal"
        className="grid max-h-[340px] grid-cols-5 gap-2 overflow-y-auto p-0.5 sm:grid-cols-6 lg:grid-cols-5"
      >
        {questions.map((q, idx) => {
          const answer = answers[q.id];
          const hasAnswer = Boolean(answer?.selectedOptionId);
          const isDoubt = Boolean(answer?.isDoubt);
          const isCurrent = currentIndex === idx;

          let toneClass =
            'border-slate-200 bg-white text-slate-700 hover:border-slate-400';
          if (isDoubt) {
            toneClass = 'border-amber-500 bg-amber-400 font-extrabold text-amber-950';
          } else if (hasAnswer) {
            toneClass = 'border-emerald-700 bg-emerald-600 font-extrabold text-white';
          }

          if (isCurrent) {
            toneClass += ' ring-2 ring-slate-950 ring-offset-2';
          }

          return (
            <button
              key={q.id}
              type="button"
              aria-label={`Soal nomor ${idx + 1}${
                isDoubt ? ', ditandai ragu-ragu' : hasAnswer ? `, dijawab ${answer?.selectedOptionId}` : ', belum dijawab'
              }`}
              aria-current={isCurrent ? 'step' : undefined}
              onClick={() => {
                onSelectIndex(idx);
                onClose?.();
              }}
              className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl border text-xs font-bold transition ${toneClass}`}
            >
              <span>{idx + 1}</span>
              {hasAnswer && (
                <span className="text-[9px] uppercase leading-none opacity-90">
                  {answer?.selectedOptionId}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
