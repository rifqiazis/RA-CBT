import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import {
  verifyRuntimeProctorActor,
  verifySupabaseProctorAccess,
  type VerifiedProctorActor,
} from '@/lib/proctor/auth';
import {
  computeProctorOverviewMetrics,
  getRuntimeStore,
  getTenantProctorSessions,
  postProctorSessionMessage,
  transitionProctorSessionStatus,
  updateParticipantByProctor,
} from '@/lib/server/runtimeStore';
import type { ParticipantAttendanceStatus } from '@/lib/types';

async function resolveProctorRequestActor(
  req: Request
): Promise<
  | { ok: true; actor: VerifiedProctorActor }
  | { ok: false; status: number; message: string }
> {
  // 1. Check Supabase SSR session first when configured
  const env = tryGetSupabasePublicEnv();
  if (env.ok) {
    try {
      const supabase = await createClient();
      const supaCheck = await verifySupabaseProctorAccess(supabase);
      if (supaCheck.status === 'authorized') {
        return { ok: true, actor: supaCheck.actor };
      }
      if (supaCheck.status === 'unauthorized') {
        return { ok: false, status: 403, message: supaCheck.reason };
      }
    } catch {
      // Fall back to runtime proctor headers/cookies when local development mode is active
    }
  }

  // 2. Check runtime role cookies & verified staff roster headers
  const cookieStore = await cookies();
  const cookieRole = cookieStore.get('cbt_role')?.value ?? null;
  const headerActorId = req.headers.get('x-cbt-actor-id');
  const headerUsername = req.headers.get('x-cbt-actor-username');
  const headerRole = req.headers.get('x-cbt-actor-role') || cookieRole;
  const requestedSchoolId = req.headers.get('x-cbt-school-id');

  const runtimeCheck = verifyRuntimeProctorActor({
    actorId: headerActorId,
    actorUsername: headerUsername,
    actorRole: headerRole,
    requestedSchoolId,
  });

  if (runtimeCheck.status === 'unauthenticated') {
    return {
      ok: false,
      status: 401,
      message: 'Sesi pengawas belum terautentikasi.',
    };
  }

  if (runtimeCheck.status !== 'authorized') {
    return {
      ok: false,
      status: 403,
      message:
        runtimeCheck.status === 'unauthorized'
          ? runtimeCheck.reason
          : runtimeCheck.message,
    };
  }

  return { ok: true, actor: runtimeCheck.actor };
}

export async function GET(req: Request) {
  const auth = await resolveProctorRequestActor(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  const { actor } = auth;
  const sessions = getTenantProctorSessions(actor.schoolId);
  const metrics = computeProctorOverviewMetrics(sessions);
  const auditLogs = getRuntimeStore()
    .auditLogs.filter((a) => a.schoolId === actor.schoolId)
    .slice(0, 25);

  // Notice: ZERO answer keys (`correctOptionId` / `explanation`) exist anywhere in this payload.
  return NextResponse.json({
    success: true,
    data: {
      actor,
      metrics,
      sessions,
      auditLogs,
    },
  });
}

export async function POST(req: Request) {
  const auth = await resolveProctorRequestActor(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, message: auth.message },
      { status: auth.status }
    );
  }

  const { actor } = auth;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const actionType = String(body.actionType ?? '');
    const sessionId = String(body.sessionId ?? '');

    if (
      actionType === 'open' ||
      actionType === 'start' ||
      actionType === 'pause' ||
      actionType === 'resume' ||
      actionType === 'close'
    ) {
      const result = transitionProctorSessionStatus({
        schoolId: actor.schoolId,
        sessionId,
        operation: actionType,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
      });

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.error },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        data: result.session,
      });
    }

    if (actionType === 'update_participant') {
      const participantId = String(body.participantId ?? '');
      const attendance = body.attendance as ParticipantAttendanceStatus | undefined;
      const authorizeRejoin = Boolean(body.authorizeRejoin);
      const proctorNote =
        typeof body.proctorNote === 'string' ? body.proctorNote : undefined;

      const result = updateParticipantByProctor({
        schoolId: actor.schoolId,
        sessionId,
        participantId,
        attendance,
        authorizeRejoin,
        proctorNote,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
      });

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.error },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        data: result.participant,
      });
    }

    if (actionType === 'post_message') {
      const kind =
        body.kind === 'incident_escalation'
          ? 'incident_escalation'
          : body.kind === 'instruction'
            ? 'instruction'
            : 'announcement';
      const severity =
        body.severity === 'critical'
          ? 'critical'
          : body.severity === 'warning'
            ? 'warning'
            : 'info';
      const message = String(body.message ?? '');

      const result = postProctorSessionMessage({
        schoolId: actor.schoolId,
        sessionId,
        kind,
        severity,
        message,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
      });

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.error },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        data: result.item,
      });
    }

    return NextResponse.json(
      { success: false, message: 'Tindakan proktor tidak dikenali.' },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { success: false, message: 'Format permintaan proktor tidak valid.' },
      { status: 400 }
    );
  }
}
