'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarClock,
  Lock,
  PauseCircle,
  PlayCircle,
  Power,
  RotateCcw,
} from 'lucide-react';
import type { ProctorExamSession, TeacherUser } from '@/lib/types';
import { ProctorWorkspaceLayout } from '@/components/proctor/ProctorWorkspaceLayout';
import {
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  FilterDropdown,
  LoadingState,
  PageHeader,
  SearchInput,
  StatusBadge,
  ToastNotification,
} from '@/components/ui';

function ProctorSessionsInner({ actor }: { actor: TeacherUser }) {
  const [sessions, setSessions] = useState<ProctorExamSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [closingSession, setClosingSession] = useState<ProctorExamSession | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/proctor/sessions', {
        headers: {
          'x-cbt-actor-id': actor.id,
          'x-cbt-actor-username': actor.username,
          'x-cbt-actor-role': actor.role,
        },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || 'Gagal memuat daftar sesi ujian.');
      } else {
        setSessions(json.data.sessions);
      }
    } catch {
      setErrorMsg('Gagal menghubungi server sesi pengawas.');
    } finally {
      setLoading(false);
    }
  }, [actor]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const triggerSessionAction = async (
    sessionId: string,
    actionType: 'open' | 'start' | 'pause' | 'resume' | 'close'
  ) => {
    setBusyId(sessionId);
    try {
      const res = await fetch('/api/proctor/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cbt-actor-id': actor.id,
          'x-cbt-actor-username': actor.username,
          'x-cbt-actor-role': actor.role,
        },
        body: JSON.stringify({ sessionId, actionType }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || 'Gagal memperbarui status sesi.');
      } else {
        setToastMsg(`Status sesi berhasil diperbarui (${actionType.toUpperCase()}) & dicatat ke audit log.`);
        await loadSessions();
        setTimeout(() => setToastMsg(null), 3500);
      }
    } finally {
      setBusyId(null);
      setClosingSession(null);
    }
  };

  if (loading) {
    return <LoadingState label="Memuat jadwal dan sesi ujian..." rows={4} />;
  }

  if (errorMsg) {
    return (
      <ErrorState
        title="Gagal Memuat Sesi Ujian"
        message={errorMsg}
        onRetry={loadSessions}
      />
    );
  }

  const filtered = sessions.filter((s) => {
    const matchQuery =
      s.examTitle.toLowerCase().includes(query.toLowerCase()) ||
      s.packageCode.toLowerCase().includes(query.toLowerCase()) ||
      s.roomName.toLowerCase().includes(query.toLowerCase());
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchQuery && matchStatus;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Session Management"
        title="Manajemen Sesi Ujian"
        description="Buka ruang ujian, mulai waktu pelaksanaan, jeda saat terjadi gangguan teknis, atau tutup sesi secara teraudit."
      />

      <ToastNotification message={toastMsg} onDismiss={() => setToastMsg(null)} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Cari nama ujian, kode paket, atau ruang CBT..."
          className="sm:max-w-md"
        />
        <FilterDropdown
          label="Filter status sesi"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Semua Status Sesi' },
            { value: 'scheduled', label: 'Scheduled' },
            { value: 'open', label: 'Open' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'paused', label: 'Paused' },
            { value: 'closed', label: 'Closed' },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Tidak ada sesi ujian yang cocok"
          description="Ubah kata kunci pencarian atau filter status untuk melihat sesi lainnya."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((sess) => {
            const isBusy = busyId === sess.id;
            return (
              <article
                key={sess.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-[11px] font-bold text-white">
                        {sess.packageCode}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        {sess.roomName}
                      </span>
                    </div>
                    <StatusBadge status={sess.status} dot />
                  </div>

                  <h2 className="mt-3 text-base font-black text-slate-950">
                    {sess.examTitle}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {sess.subject} · {sess.grade} · Durasi {sess.durationMinutes} menit
                  </p>

                  <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-slate-400">
                        Kelas Sasaran
                      </dt>
                      <dd className="mt-0.5 font-extrabold text-slate-800">
                        {sess.assignedClasses.join(', ')}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-slate-400">
                        Peserta
                      </dt>
                      <dd className="mt-0.5 font-extrabold text-slate-800">
                        {sess.participants.length} Siswa
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase text-slate-400">
                        Token Ruang
                      </dt>
                      <dd className="mt-0.5 font-mono font-black text-sky-700">
                        {sess.token}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap gap-1.5">
                    {sess.status === 'scheduled' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerSessionAction(sess.id, 'open')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-sky-700 disabled:opacity-50"
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>Buka Sesi</span>
                      </button>
                    )}

                    {sess.status === 'open' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerSessionAction(sess.id, 'start')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>Mulai Ujian</span>
                      </button>
                    )}

                    {sess.status === 'in_progress' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerSessionAction(sess.id, 'pause')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        <span>Jeda Sesi</span>
                      </button>
                    )}

                    {sess.status === 'paused' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerSessionAction(sess.id, 'resume')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Lanjutkan Sesi</span>
                      </button>
                    )}

                    {sess.status !== 'closed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setClosingSession(sess)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>Tutup Sesi</span>
                      </button>
                    )}
                  </div>

                  <Link
                    href={`/proctor/sessions/${sess.id}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                  >
                    <span>Pantau Peserta</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(closingSession)}
        onClose={() => setClosingSession(null)}
        onConfirm={() => {
          if (closingSession) {
            triggerSessionAction(closingSession.id, 'close');
          }
        }}
        tone="danger"
        title="Tutup Sesi Ujian Ini?"
        description={`Menutup sesi "${closingSession?.examTitle ?? ''}" akan mengunci penerimaan peserta baru di ruang ${closingSession?.roomName ?? ''}. Peserta offline yang sudah selesai tetap dapat menyinkronkan jawaban yang sah. Tindakan ini dicatat pada audit_logs.`}
        confirmLabel="Ya, Tutup Sesi"
        cancelLabel="Batal"
        busy={Boolean(busyId)}
      />
    </div>
  );
}

export default function ProctorSessionsPage() {
  return (
    <ProctorWorkspaceLayout
      activePath="/proctor/sessions"
      breadcrumbs={[
        { label: 'Proctor', href: '/proctor' },
        { label: 'Exam Sessions' },
      ]}
    >
      {(actor) => <ProctorSessionsInner actor={actor} />}
    </ProctorWorkspaceLayout>
  );
}
