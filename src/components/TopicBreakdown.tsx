'use client';

import React from 'react';
import { CheckCircle, AlertCircle, Award, BookOpen } from 'lucide-react';
import { TopicScore } from '../lib/types';

interface TopicBreakdownProps {
  topicScores: Record<string, TopicScore>;
}

export const TopicBreakdown: React.FC<TopicBreakdownProps> = ({ topicScores }) => {
  const topics = Object.values(topicScores || {});

  if (topics.length === 0) {
    return (
      <div className="p-6 bg-slate-50 rounded-3xl text-center text-slate-500 text-sm">
        Belum ada rincian materi tersedia.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {topics.map((t) => {
        const isMastered = t.percentage >= 75;

        return (
          <div
            key={t.topic}
            className="p-4 bg-slate-50/80 hover:bg-slate-50 rounded-2xl border border-slate-200/70 transition"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <div
                  className={`p-1.5 rounded-lg ${
                    isMastered
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {isMastered ? (
                    <CheckCircle className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                </div>
                <span className="font-semibold text-slate-800 text-sm">{t.topic}</span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                    isMastered
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {isMastered ? 'Sudah Menguasai' : 'Perlu Latihan Lagi'}
                </span>
                <span className="text-sm font-extrabold text-slate-900 w-12 text-right">
                  {t.percentage}%
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  isMastered
                    ? 'bg-gradient-to-r from-emerald-400 to-emerald-500'
                    : 'bg-gradient-to-r from-amber-400 to-amber-500'
                }`}
                style={{ width: `${Math.max(5, t.percentage)}%` }}
              />
            </div>

            <div className="flex justify-between items-center text-[11px] text-slate-500 mt-1.5">
              <span>Capaian Bobot: {t.correct} / {t.total} poin</span>
              <span>Target Penguasaan: 75%</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
