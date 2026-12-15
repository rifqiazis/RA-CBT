'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  lightDismiss?: boolean;
}

/**
 * Accessible top-layer modal built on native `<dialog>` + `showModal()`,
 * providing native focus containment, Escape key handling, and pointer-bounds
 * light-dismiss fallback across browsers.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-lg',
  lightDismiss = true,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const isOutsideRect = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        if (open) {
          onClose();
        }
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = lightDismiss && isOutsideRect(e);
      }}
      onPointerUp={(e) => {
        if (lightDismiss && pressedOutsideRef.current && isOutsideRect(e)) {
          dialogRef.current?.close();
        }
        pressedOutsideRef.current = false;
      }}
      className={`m-auto w-[calc(100%-1.5rem)] ${maxWidthClass} rounded-3xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl open:block`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h1 id={titleId} className="text-base font-black tracking-tight text-slate-950">
            {title}
          </h1>
          {description ? (
            <p id={descId} className="mt-0.5 text-xs text-slate-500">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Tutup dialog"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="max-h-[80svh] overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
        {children}
      </div>
    </dialog>
  );
}
