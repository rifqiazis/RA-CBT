'use client';

import React from 'react';
import { AlertTriangle, CheckCircle, HelpCircle, Users, BarChart3 } from 'lucide-react';
import { ItemAnalysis } from '../lib/types';
import { KaTeXRenderer } from './KaTeXRenderer';

interface DistractorChartProps {
  item: ItemAnalysis;
}

export const DistractorChart: React.FC<DistractorChartProps> = ({ item }) => {
  const getDifficultyColor = (label: string) => {
    switch (label) {
      case 'Mudah':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Sedang':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Sulit':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-300';
    }
  };

  const getDiscriminationColor = (label: string) => {
    switch (label) {
      case 'Sangat Baik':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'Baik':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'Cukup':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      default:
        return 'bg-rose-100 text-rose-800 border-rose-300';
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
      {/* Header Info */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-3 py-1 bg-slate-900 text-white text-xs font-bold rounded-xl">
              Nomor {item.questionNumber}
            </span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700">
              {item.topic}
            </span>
          </div>
          <div className="text-sm font-medium text-slate-800 mt-2 max-w-xl">
            <KaTeXRenderer content={item.prompt} />
          </div>
        </div>

        {/* Psychometric Badges */}
        <div className="flex flex-wrap gap-2">
          {/* Difficulty Index */}
          <div className="text-right">
            <div className="text-[11px] text-slate-500 font-medium">Tingkat Kesukaran (P)</div>
            <div className="flex items-center gap-1.5 justify-end mt-0.5">
              <span className="text-sm font-black text-slate-900">{item.difficultyIndex}</span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full border ${getDifficultyColor(
                  item.difficultyLabel
                )}`}
              >
                {item.difficultyLabel}
              </span>
            </div>
          </div>

          {/* Discrimination Index */}
          <div className="text-right pl-3 border-l border-slate-200">
            <div className="text-[11px] text-slate-500 font-medium">Daya Pembeda (D)</div>
            <div className="flex items-center gap-1.5 justify-end mt-0.5">
              <span className="text-sm font-black text-slate-900">{item.discriminationIndex}</span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full border ${getDiscriminationColor(
                  item.discriminationLabel
                )}`}
              >
                {item.discriminationLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Distractor Distribution Bars */}
      <div>
        <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <BarChart3 className="w-4 h-4 text-brand-600" />
          Distribusi Pemilihan Opsi Jawaban (Total {item.totalAnswers} Siswa)
        </h5>

        <div className="space-y-3">
          {item.distractorStats.map((stat) => {
            return (
              <div key={stat.optionId} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs ${
                        stat.isCorrect
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {stat.optionId}
                    </span>
                    <span className="text-slate-800 font-medium truncate max-w-sm">
                      <KaTeXRenderer content={stat.text} />
                    </span>
                    {stat.isCorrect && (
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded text-[10px]">
                        KUNCI BENAR
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 text-[11px]">
                      Atas: <b>{stat.chosenByUpperGroup}</b> | Bawah: <b>{stat.chosenByLowerGroup}</b>
                    </span>
                    <span className="font-extrabold text-slate-900 w-12 text-right">
                      {stat.percentage}%
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                  <div
                    className={`h-full rounded-full transition-all ${
                      stat.isCorrect
                        ? 'bg-emerald-500'
                        : stat.count === 0
                        ? 'bg-slate-300'
                        : 'bg-brand-500'
                    }`}
                    style={{ width: `${Math.max(2, stat.percentage)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Distractor Warnings */}
      {item.distractorAlerts.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          {item.distractorAlerts.map((alert, idx) => (
            <div
              key={idx}
              className="p-3 bg-amber-50 rounded-2xl border border-amber-200/80 text-xs text-amber-900 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{alert}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
