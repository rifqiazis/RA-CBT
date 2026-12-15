'use client';

import React from 'react';
import { Search, X } from 'lucide-react';

export interface SearchInputProps {
  value?: string;
  defaultValue?: string;
  name?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function SearchInput({
  value,
  defaultValue,
  name,
  onChange,
  placeholder = 'Cari data...',
  ariaLabel = 'Pencarian',
  className = '',
}: SearchInputProps) {
  const isControlled = value !== undefined && onChange !== undefined;

  return (
    <div
      className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm transition focus-within:border-slate-900 ${className}`}
    >
      <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
      <input
        type="search"
        name={name}
        aria-label={ariaLabel}
        value={isControlled ? value : undefined}
        defaultValue={!isControlled ? defaultValue : undefined}
        onChange={isControlled ? (e) => onChange(e.target.value) : undefined}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-900 outline-none placeholder:text-slate-400 sm:text-sm"
      />
      {isControlled && value.length > 0 ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Bersihkan pencarian"
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}
