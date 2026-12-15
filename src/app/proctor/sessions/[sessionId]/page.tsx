'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  CloudOff,
  Eye,
  Lock,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Wifi,
} from 'lucide-react';
import type {
  ParticipantAttendanceStatus,
  ProctorExamSession,
  ProctorParticipantRecord,
  TeacherUser,
} from '@/lib/types';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/client';
import { ProctorWorkspaceLayout } from '@/components/proctor/ProctorWorkspaceLayout';
import {
  ConfirmationDialog,
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorState,
  FilterDropdown,
  LoadingState,
  Modal,
  PageHeader,
  SearchInput,
  StatusBadge,
  ToastNotification,
} from '@/components/ui';

const STALE_THRESHOLD_MS = 90_000;

function formatTimeShort(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatRemaining(seconds: number | null): string {
  if (seconds == null) return 'Tidak diketahui (Offline)';
  if (seconds <= 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function isStaleHeartbeat(lastHeartbeatAt: string | null): boolean {
  if (!lastHeartbeatAt) return true;
  const ts = new Date(lastHeartbeatAt).getTime();
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > STALE_THRESHOLD_MS;
}

function ProctorSessionDetailInner({
  actor,
  sessionId,
}: {
  actor: TeacherUser;
  sessionId: string;
}) {
  const [session, setSession] = useState<ProctorExamSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [selectedParticipant, setSelectedParticipant] =
    useState<ProctorParticipantRecord | null>(null);
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [escalationOpen, setEscalationOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSession = useCallback(async () => {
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
        setErrorMsg(json.message || 'Gagal memuat detail sesi ujian.');
        return;
      }
      const found = (json.data.sessions as ProctorExamSession[]).find(
        (s) => s.id === sessionId
      );
      if (!found) {
        setErrorMsg(
          'Sesi ujian tidak ditemukan atau berada pada sekolah lain (diblokir oleh isolasi multi-tenant).'
        );
        return;
      }
      setSession(found);
      if (selectedParticipant) {
        const refreshed = found.participants.find(
          (p) => p.id === selectedParticipant.id
        );
        if (refreshed) setSelectedParticipant(refreshed);
      }
    } catch {
      setErrorMsg('Koneksi ke layanan pemantauan sesi terputus.');
    } finally {
      setLoading(false);
    }
  }, [actor, sessionId, selectedParticipant]);

  useEffect(() => {
    loadSession();
    const interval = setInterval(loadSession, 12_000);
    return () => clearInterval(interval);
  }, [loadSession]);

  // Connect to Supabase Realtime channel when configured & online
  useEffect(() => {
    const env = tryGetSupabasePublicEnv();
    if (!env.ok || typeof navigator === 'undefined' || !navigator.onLine) {
      setRealtimeConnected(false);
      return;
    }

    try {
      const supabase = createClient();
      const channel = supabase
        .channel(`proctor-session-${sessionId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'exam_session_participants',
            filter: `exam_session_id=eq.${sessionId}`,
          },
          () => {
            loadSession();
          }
        )
        .subscribe((status) => {
          setRealtimeConnected(status === 'SUBSCRIBED');
        });

      return () => {
        supabase.removeChannel(channel);
      };
    } catch {
      setRealtimeConnected(false);
    }
  }, [sessionId, loadSession]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleLifecycle = async (
    actionType: 'open' | 'start' | 'pause' | 'resume' | 'close'
  ) => {
    setBusy(true);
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
      if (res.ok && json.success) {
        showToast(`Status sesi diubah ke ${actionType.toUpperCase()} (tercatat di audit_logs).`);
        await loadSession();
      } else {
        setErrorMsg(json.message || 'Tindakan gagal diproses.');
      }
    } finally {
      setBusy(false);
      setCloseConfirmOpen(false);
    }
  };

  const handleUpdateParticipant = async (
    participantId: string,
    payload: {
      attendance?: ParticipantAttendanceStatus;
      authorizeRejoin?: boolean;
      proctorNote?: string;
    }
  ) => {
    setBusy(true);
    try {
      const res = await fetch('/api/proctor/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cbt-actor-id': actor.id,
          'x-cbt-actor-username': actor.username,
          'x-cbt-actor-role': actor.role,
        },
        body: JSON.stringify({
          actionType: 'update_participant',
          sessionId,
          participantId,
          ...payload,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(
          payload.authorizeRejoin
            ? 'Izin masuk ulang (Rejoin) diberikan & tercatat pada audit_logs.'
            : 'Status kehadiran peserta diperbarui.'
        );
        await loadSession();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendSessionMessage = async (
    kind: 'instruction' | 'incident_escalation'
  ) => {
    if (!messageText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/proctor/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-cbt-actor-id': actor.id,
          'x-cbt-actor-username': actor.username,
          'x-cbt-actor-role': actor.role,
        },
        body: JSON.stringify({
          actionType: 'post_message',
          sessionId,
          kind,
          severity: kind === 'incident_escalation' ? 'critical' : 'info',
          message: messageText,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setMessageText('');
        setAnnouncementOpen(false);
        setEscalationOpen(false);
        showToast(
          kind === 'incident_escalation'
            ? 'Insiden teknis berhasil dieskalasi ke Admin Sekolah & tercatat pada audit_logs.'
            : 'Instruksi ruang ujian berhasil dikirim.'
        );
        await loadSession();
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <LoadingState label="Memuat data peserta ruang ujian..." rows={6} />;
  }

  if (errorMsg || !session) {
    return (
      <ErrorState
        title="Sesi Tidak Dapat Diakses"
        message={errorMsg || 'Sesi tidak ditemukan.'}
        retryHref="/proctor/sessions"
      />
    );
  }

  const filteredParticipants = session.participants.filter((p) => {
    const matchSearch =
      p.studentName.toLowerCase().includes(query.toLowerCase()) ||
      p.studentId.toLowerCase().includes(query.toLowerCase()) ||
      p.className.toLowerCase().includes(query.toLowerCase());
    const matchStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const columns: Array<DataTableColumn<ProctorParticipantRecord>> = [
    {
      key: 'student',
      header: 'Peserta & Kelas',
      hideOnMobileCard: true,
      render: (p) => (
        <div>
          <p className="font-extrabold text-slate-900">{p.studentName}</p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
            NISN: {p.studentId} · {p.className}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status Ujian',
      render: (p) => (
        <div className="flex flex-col items-end gap-1 md:items-start">
          <StatusBadge status={p.status} dot />
          {p.rejoinAuthorized && (
            <span className="text-[10px] font-bold text-sky-700">
              ✓ Rejoin Diizinkan
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'attendance',
      header: 'Kehadiran',
      render: (p) => <StatusBadge status={p.attendance} />,
    },
    {
      key: 'timing',
      header: 'Mulai / Sisa Waktu',
      render: (p) => (
        <div className="text-[11px]">
          <p className="font-semibold text-slate-800">
            Mulai: {formatTimeShort(p.startedAt)}
          </p>
          <p className="text-slate-500">
            Sisa: {p.submittedAt ? 'Selesai' : formatRemaining(p.remainingSeconds)}
          </p>
        </div>
      ),
    },
    {
      key: 'violations',
      header: 'Pelanggaran',
      align: 'center',
      render: (p) =>
        p.violationCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-700">
            <AlertTriangle className="h-3 w-3" />
            {p.violationCount}x
          </span>
        ) : (
          <span className="text-[11px] font-semibold text-emerald-700">0</span>
        ),
    },
    {
      key: 'heartbeat',
      header: 'Aktivitas & Sinkronisasi Terakhir',
      render: (p) => {
        const stale =
          (p.status === 'offline' || p.status === 'pending_sync' || p.status === 'in_progress') &&
          isStaleHeartbeat(p.lastHeartbeatAt);
        return (
          <div className="text-[11px]">
            <p className="font-medium text-slate-700">
              Heartbeat: {formatTimeShort(p.lastHeartbeatAt)}
              {stale && (
                <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                  Data Stale
                </span>
              )}
            </p>
            <p className="text-slate-400">
              Sync: {formatTimeShort(p.lastSyncAt)}
            </p>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Tindakan',
      align: 'right',
      render: (p) => (
        <button
          type="button"
          onClick={() => setSelectedParticipant(p)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-50"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Kelola</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/proctor/sessions"
          className="mb-3 inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Daftar Sesi</span>
        </Link>

        <PageHeader
          eyebrow={`${session.packageCode} · ${session.roomName}`}
          title={session.examTitle}
          description={`Kelas ${session.assignedClasses.join(', ')} · Durasi ${session.durationMinutes} menit · Token Ruang: ${session.token}`}
          badges={<StatusBadge status={session.status} dot />}
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setMessageText('');
                  setAnnouncementOpen(true);
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <Megaphone className="h-3.5 w-3.5 text-sky-600" />
                <span>Instruksi</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMessageText('');
                  setEscalationOpen(true);
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
              >
                <AlertOctagon className="h-3.5 w-3.5" />
                <span>Eskalasi Insiden</span>
              </button>

              {session.status === 'scheduled' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleLifecycle('open')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-sky-700"
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>Buka Sesi</span>
                </button>
              )}

              {session.status === 'open' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleLifecycle('start')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>Mulai</span>
                </button>
              )}

              {session.status === 'in_progress' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleLifecycle('pause')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  <span>Jeda</span>
                </button>
              )}

              {session.status === 'paused' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleLifecycle('resume')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Lanjutkan</span>
                </button>
              )}

              {session.status !== 'closed' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCloseConfirmOpen(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Tutup Sesi</span>
                </button>
              )}
            </>
          }
        />
      </div>

      <ToastNotification message={toastMsg} onDismiss={() => setToastMsg(null)} />

      {/* Honest Offline Telemetry Notice */}
      <div className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <CloudOff className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Transparansi Telemetri Offline:</strong> Perangkat siswa yang mengerjakan tanpa
            internet menampilkan <em>heartbeat terakhir yang diketahui</em> dan bertanda{' '}
            <strong>Data Stale</strong> hingga perangkat kembali online &amp; menyinkronkan jawaban.
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700">
            <Wifi className="h-3 w-3 text-emerald-600" />
            {realtimeConnected ? 'Supabase Realtime' : 'Live Polling (12s)'}
          </span>
          <button
            type="button"
            onClick={loadSession}
            aria-label="Segarkan tabel peserta"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Cari nama peserta, NISN, atau kelas..."
          className="sm:max-w-md"
        />
        <FilterDropdown
          label="Filter status pengerjaan"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Semua Status Peserta' },
            { value: 'not_started', label: 'Not Started' },
            { value: 'ready', label: 'Offline Ready' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'offline', label: 'Offline' },
            { value: 'pending_sync', label: 'Pending Sync' },
            { value: 'submitted', label: 'Submitted' },
            { value: 'synced', label: 'Synced' },
            { value: 'suspicious_activity', label: 'Suspicious Activity' },
          ]}
        />
      </div>

      {/* Participant Monitoring Table / Mobile Cards */}
      <DataTable
        caption={`Pemantauan peserta sesi ${session.examTitle}`}
        columns={columns}
        rows={filteredParticipants}
        rowKey={(p) => p.id}
        mobileCardTitle={(p) => (
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-slate-900">{p.studentName}</p>
              <p className="font-mono text-[11px] text-slate-500">
                {p.studentId} · {p.className}
              </p>
            </div>
            <StatusBadge status={p.status} dot />
          </div>
        )}
        emptyState={
          <EmptyState
            title="Tidak ada peserta yang cocok"
            description="Ubah filter status atau kata kunci pencarian peserta."
          />
        }
      />

      {/* Announcements & Escalations Log */}
      {session.announcements.length > 0 && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">
            Riwayat Instruksi &amp; Eskalasi Sesi ({session.announcements.length})
          </h2>
          <div className="mt-3 space-y-2">
            {session.announcements.map((ann) => (
              <div
                key={ann.id}
                className={`rounded-xl border p-3 text-xs ${
                  ann.kind === 'incident_escalation'
                    ? 'border-rose-200 bg-rose-50 text-rose-950'
                    : 'border-slate-100 bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold uppercase tracking-wider text-[10px]">
                    {ann.kind === 'incident_escalation'
                      ? '🚨 Eskalasi Insiden ke Admin Sekolah'
                      : '📢 Instruksi Ruang Ujian'}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {ann.authorName} · {formatTimeShort(ann.createdAt)}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed">{ann.message}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Participant Inspector Modal */}
      <Modal
        open={Boolean(selectedParticipant)}
        onClose={() => setSelectedParticipant(null)}
        title={selectedParticipant?.studentName ?? 'Detail Peserta'}
        description={
          selectedParticipant
            ? `NISN ${selectedParticipant.studentId} · Kelas ${selectedParticipant.className}`
            : undefined
        }
      >
        {selectedParticipant && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedParticipant.status} dot />
              <StatusBadge status={selectedParticipant.attendance} />
              {selectedParticipant.rejoinAuthorized && (
                <StatusBadge label="Rejoin Diizinkan" tone="info" />
              )}
            </div>

            {/* Attendance Recorder */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="font-extrabold text-slate-900">1. Pencatatan Kehadiran Peserta</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { val: 'present', label: 'Hadir' },
                    { val: 'absent', label: 'Absen' },
                    { val: 'excused', label: 'Izin' },
                    { val: 'disqualified', label: 'Diskualifikasi' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.val}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleUpdateParticipant(selectedParticipant.id, {
                        attendance: item.val,
                      })
                    }
                    className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      selectedParticipant.attendance === item.val
                        ? 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Synchronization Diagnostics */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="font-extrabold text-slate-900">2. Status Koneksi &amp; Sinkronisasi</p>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <dt className="text-slate-400">Heartbeat Terakhir</dt>
                  <dd className="font-bold text-slate-800">
                    {formatTimeShort(selectedParticipant.lastHeartbeatAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Sinkronisasi Berhasil Terakhir</dt>
                  <dd className="font-bold text-slate-800">
                    {formatTimeShort(selectedParticipant.lastSyncAt)}
                  </dd>
                </div>
              </dl>
              {selectedParticipant.syncError && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                  <strong>Catatan Kegagalan Sinkronisasi:</strong> {selectedParticipant.syncError}
                </div>
              )}
            </div>

            {/* Violation Logs */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="font-extrabold text-slate-900">
                3. Log Pelanggaran Integritas ({selectedParticipant.violationCount})
              </p>
              {selectedParticipant.violationLogs.length === 0 ? (
                <p className="mt-2 text-[11px] text-slate-500">
                  Tidak ada rincian pelanggaran tercatat.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {selectedParticipant.violationLogs.map((v, idx) => (
                    <li
                      key={`${v.timestamp}-${idx}`}
                      className="rounded-lg border border-rose-100 bg-rose-50/70 px-3 py-2 text-[11px] text-rose-900"
                    >
                      <span className="font-mono font-bold">[{v.type}]</span> {v.message} (
                      {formatTimeShort(v.timestamp)})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Permitted Rejoin Authorization */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="font-extrabold text-sky-950">4. Otorisasi Masuk Ulang (Rejoin)</p>
                <p className="mt-0.5 text-[11px] text-sky-800">
                  Izinkan siswa melanjutkan sesi jika browser tertutup atau perangkat restart.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || selectedParticipant.rejoinAuthorized}
                onClick={() =>
                  handleUpdateParticipant(selectedParticipant.id, {
                    authorizeRejoin: true,
                  })
                }
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:bg-emerald-600 disabled:opacity-90"
              >
                {selectedParticipant.rejoinAuthorized ? (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Rejoin Telah Aktif</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    <span>Izinkan Rejoin</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Send Instruction Modal */}
      <Modal
        open={announcementOpen}
        onClose={() => setAnnouncementOpen(false)}
        title="Kirim Instruksi / Pengumuman Sesi"
        description="Pesan akan ditampilkan kepada peserta sesi ujian yang terhubung dan tercatat di log sesi."
      >
        <div className="space-y-4">
          <textarea
            rows={4}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Contoh: Waktu pengerjaan tersisa 15 menit. Pastikan menekan tombol Kumpulkan sebelum keluar ruangan."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAnnouncementOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busy || !messageText.trim()}
              onClick={() => handleSendSessionMessage('instruction')}
              className="min-h-[40px] rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Kirim Instruksi
            </button>
          </div>
        </div>
      </Modal>

      {/* Escalate Technical Incident Modal */}
      <Modal
        open={escalationOpen}
        onClose={() => setEscalationOpen(false)}
        title="Eskalasi Insiden Teknis ke Admin Sekolah"
        description="Laporan insiden berprioritas kritis akan diteruskan ke Administrator Sekolah dan dicatat permanen pada audit_logs."
      >
        <div className="space-y-4">
          <textarea
            rows={4}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Jelaskan kendala teknis ruang ujian (misal: pemadaman listrik Lab 1 pada pukul 09:40, 14 siswa dialihkan ke mode offline PWA)..."
            className="w-full rounded-xl border border-rose-200 bg-rose-50/40 p-3 text-xs font-medium text-slate-900 outline-none focus:border-rose-600 focus:bg-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEscalationOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busy || !messageText.trim()}
              onClick={() => handleSendSessionMessage('incident_escalation')}
              className="min-h-[40px] rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              Kirim Eskalasi Insiden
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmationDialog
        open={closeConfirmOpen}
        onClose={() => setCloseConfirmOpen(false)}
        onConfirm={() => handleLifecycle('close')}
        tone="danger"
        title="Tutup Sesi Ruang Ujian?"
        description="Sesi akan dikunci untuk peserta baru dan dicatat pada audit_logs."
        confirmLabel="Ya, Tutup Sesi"
        busy={busy}
      />
    </div>
  );
}

export default function ProctorSessionDetailPage() {
  const params = useParams();
  const sessionId = String(params?.sessionId ?? '');

  return (
    <ProctorWorkspaceLayout
      activePath="/proctor/sessions"
      breadcrumbs={[
        { label: 'Proctor', href: '/proctor' },
        { label: 'Exam Sessions', href: '/proctor/sessions' },
        { label: sessionId },
      ]}
    >
      {(actor) => <ProctorSessionDetailInner actor={actor} sessionId={sessionId} />}
    </ProctorWorkspaceLayout>
  );
}
