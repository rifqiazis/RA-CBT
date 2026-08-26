'use client';

import React from 'react';
import { TrendingUp, Award, Calendar } from 'lucide-react';
import { StudentHistoryRecord } from '../lib/types';

interface ProgressChartProps {
  history: StudentHistoryRecord[];
  currentScore: number;
}

export const ProgressChart: React.FC<ProgressChartProps> = ({ history, currentScore }) => {
  if (!history || history.length === 0) {
    return (
      <div className="p-6 bg-slate-50 rounded-3xl text-center text-slate-500 text-sm">
        Belum ada riwayat ujian sebelumnya.
      </div>
    );
  }

  // Calculate coordinates for SVG line chart
  const height = 180;
  const width = 500;
  const padding = 35;

  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;

  const points = history.map((item, idx) => {
    const x = padding + (idx / Math.max(1, history.length - 1)) * innerWidth;
    const y = padding + innerHeight - (item.scorePercentage / 100) * innerHeight;
    return { x, y, ...item };
  });

  const pathD = points.reduce((acc, pt, idx) => {
    return idx === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
  }, '');

  const areaD = `${pathD} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;

  // Calculate delta from previous
  const prevScore = history.length > 1 ? history[history.length - 2].scorePercentage : null;
  const delta = prevScore !== null ? currentScore - prevScore : null;

  return (
    <div className="bg-slate-50/90 rounded-3xl p-5 border border-slate-200/80">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-brand-100 text-brand-700 rounded-xl">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-800 text-sm">Grafik Perkembangan Nilai</h4>
            <p className="text-xs text-slate-500">Tren capaian belajar dari waktu ke waktu</p>
          </div>
        </div>

        {delta !== null && (
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border ${
              delta >= 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {delta >= 0 ? `+${delta}% Meningkat` : `${delta}% Menurun`}
          </span>
        )}
      </div>

      {/* SVG Chart */}
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
          <defs>
            <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0, 50, 75, 100].map((val) => {
            const y = padding + innerHeight - (val / 100) * innerHeight;
            const isKKM = val === 75;
            return (
              <g key={val}>
                <line
                  x1={padding}
                  y1={y}
                  x2={width - padding}
                  y2={y}
                  stroke={isKKM ? '#f59e0b' : '#e2e8f0'}
                  strokeWidth={isKKM ? 1.5 : 1}
                  strokeDasharray={isKKM ? '4 4' : undefined}
                />
                <text
                  x={padding - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  className={isKKM ? 'fill-amber-600 font-bold' : 'fill-slate-400 font-medium'}
                >
                  {val}%
                </text>
              </g>
            );
          })}

          {/* Area Fill */}
          <path d={areaD} fill="url(#chartGradient)" />

          {/* Line Path */}
          <path
            d={pathD}
            fill="none"
            stroke="#0284c7"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data Points */}
          {points.map((pt, idx) => {
            const isLast = idx === points.length - 1;
            return (
              <g key={idx} className="transition-all cursor-pointer">
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isLast ? 6.5 : 5}
                  fill={isLast ? '#0284c7' : '#ffffff'}
                  stroke="#0284c7"
                  strokeWidth={isLast ? 3 : 2.5}
                />
                {/* Score Pill Label */}
                <rect
                  x={pt.x - 16}
                  y={pt.y - 24}
                  width="32"
                  height="16"
                  rx="6"
                  fill="#0f172a"
                />
                <text
                  x={pt.x}
                  y={pt.y - 12}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="9"
                  fontWeight="bold"
                >
                  {pt.scorePercentage}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Exam labels list */}
      <div className="grid grid-cols-3 gap-2 mt-2 pt-3 border-t border-slate-200 text-center">
        {history.map((h, i) => (
          <div key={i} className="text-xs">
            <p className="font-semibold text-slate-800 truncate">{h.examTitle}</p>
            <p className="text-[11px] text-slate-400">{h.date}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
