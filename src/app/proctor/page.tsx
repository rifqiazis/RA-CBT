'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CloudOff,
  MonitorCheck,
  PlayCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import type {
  ProctorAuditEntry,
  ProctorExamSession,
  TeacherUser,
} from '@/lib/types';
import { ProctorWorkspaceLayout } from '@/components/proctor/ProctorWorkspaceLayout';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from '@/components/ui';

interface ProctorOverviewPayload {
  metrics: {
    totalScheduledExams: number;
    activeSessions: number;
    totalRegisteredParticipants: number;
    studentsTakingExam: number;
    studentsSubmitted: number;
    studentsPendingSync: number;
    studentsWithViolations: number;
  };
  sessions: ProctorExamSession[];
  auditLogs: ProctorAuditEntry[];
}

function ProctorOverviewInner({ actor }: { actor: TeacherUser }) {
  const [data, setData] = useState<ProctorOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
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
        setErrorMsg(json.message || 'Gagal memuat metrik pengawasan sesi.');
      } else {
        setData(json.data);
      }
    } catch {
      setErrorMsg('Koneksi ke server pengawasan terputus.');
    } finally {
      setLoading(false);
    }
  }, [actor]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  if (loading) {
    return <LoadingState label="Memuat metrik pengawasan sesi ujian..." rows={5} />;
  }

  if (errorMsg || !data) {
    return (
      <ErrorState
        title="Gagal Memuat Konsol Proktor"
        message={errorMsg || 'Data tidak tersedia.'}
        onRetry={fetchOverview}
      />
    );
  }

  const { metrics, sessions, auditLogs } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Proctor Overview"
        title="Pusat Kendali Pengawas Ruang Ujian"
        description="Pantau sesi ujian terjadwal, kehadiran kandidat, status sinkronisasi offline, dan catatan pelanggaran pada sekolah Anda."
        actions={
          <>
            <button
              type="button"
              onClick={fetchOverview}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Segarkan</span>
            </button>
            <Link
              href="/proctor/sessions"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <MonitorCheck className="h-4 w-4" />
              <span>Kelola Semua Sesi</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      {/* 7 Required Proctor Overview Metrics */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total scheduled examinations"
          value={metrics.totalScheduledExams}
          description="Sesi ujian terdaftar di sekolah ini"
          icon={CalendarClock}
          href="/proctor/sessions"
        />
        <StatCard
          label="Active examination sessions"
          value={metrics.activeSessions}
          description="Sesi berstatus Open / In Progress"
          icon={PlayCircle}
          tone="sky"
          href="/proctor/sessions"
        />
        <StatCard
          label="Total registered participants"
          value={metrics.totalRegisteredParticipants}
          description="Total peserta terdaftar di seluruh sesi"
          icon={Users}
        />
        <StatCard
          label="Students currently taking exams"
          value={metrics.studentsTakingExam}
          description="Peserta aktif mengerjakan soal"
          icon={MonitorCheck}
          tone="sky"
        />
        <StatCard
          label="Students who have submitted"
          value={metrics.studentsSubmitted}
          description="Jawaban telah terkumpul & terverifikasi"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Synchronization pending / offline"
          value={metrics.studentsPendingSync}
          description="Perangkat offline atau menunggu unggah"
          icon={CloudOff}
          tone="amber"
        />
        <StatCard
          label="Students with detected violations"
          value={metrics.studentsWithViolations}
          description="Memiliki catatan pindah tab / anomali"
          icon={AlertTriangle}
          tone="rose"
        />
        <StatCard
          label="Honest Offline Telemetry"
          value="Heartbeat"
          description="Perangkat tanpa internet menampilkan status terakhir yang diketahui, tanpa fabrikasi live."
          icon={Activity}
          tone="navy"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        {/* Active & Scheduled Sessions */}
        <article className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Daftar Sesi Ujian Sekolah
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik sesi untuk membuka pemantauan peserta secara rinci.
              </p>
            </div>
            <Link
              href="/proctor/sessions"
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900"
            >
              <span>Semua sesi</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {sessions.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Belum ada sesi ujian"
              description="Belum ada jadwal sesi ujian yang ditugaskan untuk sekolah Anda."
            />
          ) : (
            <div className="space-y-3">
              {sessions.map((sess) => {
                const inProgress = sess.participants.filter(
                  (p) => p.status === 'in_progress'
                ).length;
                const pendingSync = sess.participants.filter(
                  (p) => p.status === 'pending_sync' || p.status === 'offline'
                ).length;
                const violations = sess.participants.filter(
                  (p) => p.violationCount > 0
                ).length;

                return (
                  <Link
                    key={sess.id}
                    href={`/proctor/sessions/${sess.id}`}
                    className="block rounded-2xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-slate-300 hover:bg-white"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                            {sess.packageCode}
                          </span>
                          <span className="text-xs font-bold text-slate-500">
                            {sess.roomName}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">
                          {sess.examTitle}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Kelas: {sess.assignedClasses.join(', ')} · {sess.participants.length}{' '}
                          peserta · Token: <code className="font-mono font-bold text-slate-800">{sess.token}</code>
                        </p>
                      </div>
                      <StatusBadge status={sess.status} dot />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200/70 pt-3 text-[11px] font-bold">
                      <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-sky-800">
                        {inProgress} Mengerjakan
                      </span>
                      <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-900">
                        {pendingSync} Offline / Pending Sync
                      </span>
                      <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-800">
                        {violations} Pelanggaran
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </article>

        {/* Proctor Audit Trail */}
        <article className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Jejak Audit Tindakan Proktor
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Seluruh tindakan sensitif pengawas tercatat otomatis pada audit_logs.
              </p>
            </div>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>

          {auditLogs.length === 0 ? (
            <EmptyState
              title="Belum ada aktivitas audit"
              description="Tindakan pembukaan sesi, kehadiran, izin rejoin, dan eskalasi akan tampil di sini."
            />
          ) : (
            <div className="space-y-2.5">
              {auditLogs.slice(0, 7).map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      {log.action}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(log.createdAt).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    Oleh <strong className="text-slate-800">{log.actorName}</strong> · Target:{' '}
                    <code className="font-mono text-slate-700">{log.resourceId}</code>
                  </p>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}

export default function ProctorOverviewPage() {
  return (
    <ProctorWorkspaceLayout
      activePath="/proctor"
      breadcrumbs={[{ label: 'Proctor', href: '/proctor' }, { label: 'Overview' }]}
    >
      {(actor) => <ProctorOverviewInner actor={actor} />}
    </ProctorWorkspaceLayout>
  );
}
