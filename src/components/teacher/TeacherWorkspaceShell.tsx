'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  FileEdit,
  GraduationCap,
  Layers,
  LayoutDashboard,
  MonitorCheck,
  Users,
} from 'lucide-react';
import { getAuthSession, logout } from '@/lib/auth';
import type { Exam, TeacherUser } from '@/lib/types';
import {
  DashboardLayout,
  type BreadcrumbItem,
  type WorkspaceNavItem,
} from '@/components/ui';

export async function syncExamToRuntimeServer(exam: Exam): Promise<void> {
  const session = getAuthSession();
  const teacher =
    session && session.user.role !== 'murid' ? (session.user as TeacherUser) : null;
  try {
    await fetch('/api/exams', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(teacher
          ? {
              'x-cbt-actor-id': teacher.id,
              'x-cbt-actor-username': teacher.username,
              'x-cbt-actor-role': teacher.role,
            }
          : {}),
      },
      body: JSON.stringify(exam),
    });
  } catch {
    // Offline or network transient; local state remains preserved
  }
}

export function getTeacherWorkspaceNav(role?: string): WorkspaceNavItem[] {
  const base: WorkspaceNavItem[] = [
    { href: '/teacher', label: 'Dashboard & Hasil', icon: LayoutDashboard, exact: true },
    { href: '/teacher/packages', label: 'Paket & Jadwal Ujian', icon: Layers },
    { href: '/teacher/editor', label: 'Editor Bank Soal', icon: FileEdit },
    { href: '/teacher/students', label: 'Data Siswa', icon: Users },
    { href: '/teacher/teachers', label: 'Staf & Pengawas', icon: GraduationCap },
  ];

  if (role === 'school_admin' || role === 'admin') {
    base.push({ href: '/school', label: 'Admin Sekolah', icon: Building2 });
    base.push({ href: '/proctor', label: 'Konsol Proktor', icon: MonitorCheck });
  }

  return base;
}

export function TeacherWorkspaceShell({
  activePath,
  workspaceTitle,
  breadcrumbs,
  children,
}: {
  activePath: string;
  workspaceTitle: string;
  breadcrumbs?: BreadcrumbItem[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [teacher, setTeacher] = useState<TeacherUser | null>(null);

  useEffect(() => {
    const session = getAuthSession();
    if (session && session.user.role !== 'murid') {
      setTeacher(session.user as TeacherUser);
    }
  }, []);

  return (
    <DashboardLayout
      workspaceLabel="Teacher Workspace"
      workspaceTitle={workspaceTitle}
      schoolOrOrgName={teacher?.schoolName || 'SMP Negeri 1 Nusantara'}
      activePath={activePath}
      navItems={getTeacherWorkspaceNav(teacher?.role)}
      breadcrumbs={breadcrumbs}
      userDisplayName={teacher?.name || 'Pengajar RA-CBT'}
      userSubtext={
        teacher
          ? `${teacher.role.replace('_', ' ').toUpperCase()} · ${teacher.subject || 'Umum'}`
          : 'Guru Mata Pelajaran'
      }
      onLogout={() => {
        logout();
        router.push('/');
      }}
    >
      {children}
    </DashboardLayout>
  );
}
