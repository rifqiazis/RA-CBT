'use client';

import React from 'react';
import { SlidersHorizontal } from 'lucide-react';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterDropdownProps {
  id?: string;
  name?: string;
  label: string;
  value?: string;
  defaultValue?: string;
  options: FilterOption[];
  onChange?: (value: string) => void;
  className?: string;
}

export function FilterDropdown({
  id,
  name,
  label,
  value,
  defaultValue,
  options,
  onChange,
  className = '',
}: FilterDropdownProps) {
  const isControlled = value !== undefined && onChange !== undefined;

  return (
    <div
      className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm ${className}`}
    >
      <SlidersHorizontal
        aria-hidden="true"
        className="h-3.5 w-3.5 shrink-0 text-slate-500"
      />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        name={name}
        aria-label={label}
        value={isControlled ? value : undefined}
        defaultValue={!isControlled ? defaultValue : undefined}
        onChange={isControlled ? (e) => onChange(e.target.value) : undefined}
        className="bg-transparent text-xs font-bold text-slate-700 outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
