'use client';

import React, { useState, useTransition } from 'react';
import { AlertCircle, ArrowRight, Loader2, Lock, Mail } from 'lucide-react';
import { loginPlatformAdminAction } from '@/app/platform/actions';

interface PlatformLoginFormProps {
  nextPath: string;
  disabled?: boolean;
}

export function PlatformLoginForm({ nextPath, disabled = false }: PlatformLoginFormProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || isPending) return;

    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      try {
        const result = await loginPlatformAdminAction(formData);
        if (result?.error) {
          setErrorMessage(result.error);
        }
      } catch {
        // Next.js redirect() throws internally during navigation; only surface real failures
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={nextPath} />

      <div>
        <label
          htmlFor="platform-email"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
        >
          Email Operator
        </label>
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 focus-within:border-slate-900 focus-within:bg-white">
          <Mail className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            id="platform-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={disabled || isPending}
            placeholder="operator@domain-anda.id"
            className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="platform-password"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
        >
          Kata Sandi
        </label>
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 focus-within:border-slate-900 focus-within:bg-white">
          <Lock className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            id="platform-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            disabled={disabled || isPending}
            placeholder="Masukkan kata sandi"
            className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
          />
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={disabled || isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Memverifikasi Akses Super Admin...</span>
          </>
        ) : (
          <>
            <span>Masuk ke Platform Console</span>
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </form>
  );
}
