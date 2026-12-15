'use client';

import React, { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

export interface FileUploaderProps {
  accept: string;
  maxSizeBytes?: number;
  multiple?: boolean;
  label?: string;
  helperText?: string;
  disabled?: boolean;
  onFilesSelected: (files: File[]) => void;
  onValidationError?: (message: string) => void;
}

export function FileUploader({
  accept,
  maxSizeBytes = 5 * 1024 * 1024,
  multiple = false,
  label = 'Pilih atau seret berkas ke sini',
  helperText = 'JPG, JPEG, PNG, atau WebP · Maks. 5 MB',
  disabled = false,
  onFilesSelected,
  onValidationError,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    for (const file of files) {
      if (file.size > maxSizeBytes) {
        const mb = (maxSizeBytes / (1024 * 1024)).toFixed(1);
        onValidationError?.(
          `Ukuran berkas "${file.name}" melebihi batas maksimal ${mb} MB.`
        );
        return;
      }
    }

    onFilesSelected(multiple ? files : [files[0]]);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!disabled) handleFiles(e.dataTransfer.files);
      }}
      className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
        dragging
          ? 'border-sky-500 bg-sky-50/70'
          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
      } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => handleFiles(e.target.files)}
        className="sr-only"
      />
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-600 shadow-sm">
        <UploadCloud aria-hidden="true" className="h-5 w-5" />
      </div>
      <p className="mt-3 text-xs font-extrabold text-slate-800">{label}</p>
      <p className="mt-1 text-[11px] text-slate-500">{helperText}</p>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="mt-3 inline-flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed"
      >
        Pilih Berkas
      </button>
    </div>
  );
}
