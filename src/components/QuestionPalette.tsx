'use client';

import React from 'react';
import { CheckCircle2, HelpCircle, Circle, LayoutGrid } from 'lucide-react';
import { Question, StudentAnswer } from '../lib/types';

interface QuestionPaletteProps {
  questions: Question[];
  currentIndex: number;
  answers: Record<string, StudentAnswer>;
  onSelectIndex: (index: number) => void;
  isOpen: boolean;
  onClose?: () => void;
}

export const QuestionPalette: React.FC<QuestionPaletteProps> = ({
  questions,
  currentIndex,
  answers,
  onSelectIndex,
  isOpen,
  onClose,
}) => {
  const answeredCount = questions.filter(
    (q) => answers[q.id]?.selectedOptionId && !answers[q.id]?.isDoubt
  ).length;

  const doubtCount = questions.filter(
    (q) => answers[q.id]?.selectedOptionId && answers[q.id]?.isDoubt
  ).length;

  const unansweredCount = questions.length - answeredCount - doubtCount;

  if (!isOpen) return null;

  return (
    <div className="bg-white/95 backdrop-blur-md rounded-3xl p-5 border border-slate-200/80 shadow-xl flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-brand-50 text-brand-600 rounded-xl">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-800 text-sm">Daftar Nomor Soal</h4>
            <p className="text-xs text-slate-500">Klik nomor untuk melompat ke soal</p>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
        <div className="flex items-center gap-1.5 text-slate-700">
          <span className="w-3.5 h-3.5 rounded-md bg-emerald-500 shadow-sm shrink-0" />
          <span className="truncate">Dijawab ({answeredCount})</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-700">
          <span className="w-3.5 h-3.5 rounded-md bg-amber-400 shadow-sm shrink-0" />
          <span className="truncate">Ragu ({doubtCount})</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-700">
          <span className="w-3.5 h-3.5 rounded-md bg-slate-200 border border-slate-300 shrink-0" />
          <span className="truncate">Kosong ({unansweredCount})</span>
        </div>
      </div>

      {/* Number Grid */}
      <div className="grid grid-cols-5 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-[320px] overflow-y-auto pr-1">
        {questions.map((q, idx) => {
          const answer = answers[q.id];
          const hasAnswer = Boolean(answer?.selectedOptionId);
          const isDoubt = Boolean(answer?.isDoubt);
          const isCurrent = currentIndex === idx;

          let btnClass = 'bg-white border-2 border-slate-200 text-slate-700 hover:border-brand-400';

          if (hasAnswer && isDoubt) {
            btnClass = 'bg-amber-400 text-amber-950 font-bold border-amber-500 shadow-sm';
          } else if (hasAnswer) {
            btnClass = 'bg-emerald-500 text-white font-bold border-emerald-600 shadow-sm shadow-emerald-500/20';
          }

          if (isCurrent) {
            btnClass += ' ring-4 ring-brand-400/40 border-brand-600 scale-105 transition-transform';
          }

          return (
            <button
              key={q.id}
              onClick={() => {
                onSelectIndex(idx);
                if (onClose && window.innerWidth < 768) {
                  onClose();
                }
              }}
              className={`h-11 rounded-2xl flex flex-col items-center justify-center text-sm font-semibold transition-all relative ${btnClass}`}
            >
              <span>{idx + 1}</span>
              {hasAnswer && (
                <span className="text-[10px] uppercase opacity-90 leading-none -mt-0.5">
                  {answer.selectedOptionId}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
