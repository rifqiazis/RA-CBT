import { NextRequest, NextResponse } from 'next/server';
import { StudentSubmission, StudentUser, TeacherUser, Exam } from '@/lib/types';
import { INITIAL_EXAMS, INITIAL_STUDENTS, INITIAL_TEACHERS, INITIAL_SUBMISSIONS } from '@/lib/store';

// Server-side persisted active cloud database URL
let serverActiveCloudUrl: string = process.env.NEXT_PUBLIC_CLOUD_DB_URL || '';

/**
 * Server-Side Proxy Route for Google Apps Script / Cloud Database Sync
 * Bypasses browser CORS restrictions, auto-propagates database URL to all devices,
 * and automatically follows HTTP 302 redirects.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { webhookUrl, action, payload, submission } = body;

    if (webhookUrl && typeof webhookUrl === 'string' && webhookUrl.startsWith('http')) {
      serverActiveCloudUrl = webhookUrl.trim();
    }

    const targetUrl = serverActiveCloudUrl || process.env.NEXT_PUBLIC_CLOUD_DB_URL;

    if (!targetUrl) {
      return NextResponse.json(
        {
          success: false,
          error: 'URL Google Apps Script Web App belum dikonfigurasi.',
          configuredUrl: serverActiveCloudUrl,
        },
        { status: 400 }
      );
    }

    if (action === 'fetch') {
      // Server-side GET request to Google Apps Script
      const gasResponse = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
        redirect: 'follow',
        cache: 'no-store',
      });

      if (!gasResponse.ok) {
        return NextResponse.json(
          {
            success: false,
            error: `Google Apps Script returned HTTP ${gasResponse.status}`,
            configuredUrl: targetUrl,
          },
          { status: gasResponse.status }
        );
      }

      const text = await gasResponse.text();
      let parsedData;
      try {
        parsedData = JSON.parse(text);
      } catch (e) {
        return NextResponse.json(
          {
            success: false,
            error: 'Respons dari Google Apps Script bukan JSON yang valid. Pastikan Web App disetel akses ke "Anyone".',
            raw: text,
            configuredUrl: targetUrl,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        success: true,
        data: parsedData,
        configuredUrl: targetUrl,
      });
    }

    if (action === 'append_submission') {
      // 1. Fetch current cloud state
      let currentData: any = {
        exams: INITIAL_EXAMS,
        students: INITIAL_STUDENTS,
        teachers: INITIAL_TEACHERS,
        submissions: INITIAL_SUBMISSIONS,
        activeExamId: INITIAL_EXAMS[0].id,
      };

      try {
        const gasGetRes = await fetch(targetUrl, {
          method: 'GET',
          headers: { 'Accept': 'application/json' },
          redirect: 'follow',
          cache: 'no-store',
        });
        if (gasGetRes.ok) {
          const fetchedText = await gasGetRes.text();
          const parsed = JSON.parse(fetchedText);
          if (parsed && Array.isArray(parsed.exams)) {
            currentData = parsed;
          }
        }
      } catch (e) {}

      // 2. Append new submission
      const existingSubs: StudentSubmission[] = Array.isArray(currentData.submissions)
        ? currentData.submissions
        : [];
      const updatedSubs = [
        submission,
        ...existingSubs.filter((s: StudentSubmission) => s.id !== submission.id),
      ];

      const updatedPayload = {
        ...currentData,
        submissions: updatedSubs,
        lastUpdated: new Date().toISOString(),
      };

      // 3. Save back to Google Apps Script
      const gasPostRes = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(updatedPayload),
        redirect: 'follow',
      });

      const responseText = await gasPostRes.text();

      return NextResponse.json({
        success: true,
        message: 'Hasil ujian siswa berhasil direkam dan disimpan permanen ke Google Cloud Database!',
        submissionsCount: updatedSubs.length,
        configuredUrl: targetUrl,
      });
    }

    // Default action: 'push'
    const gasResponse = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: typeof payload === 'string' ? payload : JSON.stringify(payload),
      redirect: 'follow',
    });

    const responseText = await gasResponse.text();
    let resultJson;
    try {
      resultJson = JSON.parse(responseText);
    } catch (e) {
      resultJson = { message: responseText };
    }

    return NextResponse.json({
      success: true,
      message:
        resultJson.message ||
        'Semua data paket soal, guru, dan siswa berhasil disimpan permanen ke Google Cloud Database!',
      details: resultJson,
      configuredUrl: targetUrl,
    });
  } catch (error: any) {
    console.error('Cloud Sync Proxy Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Gagal berkomunikasi dengan server Google Apps Script.',
        configuredUrl: serverActiveCloudUrl,
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const targetUrl = serverActiveCloudUrl || process.env.NEXT_PUBLIC_CLOUD_DB_URL;
    if (!targetUrl) {
      return NextResponse.json(
        { success: false, error: 'Cloud Database URL is not configured' },
        { status: 400 }
      );
    }

    const gasResponse = await fetch(targetUrl, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      redirect: 'follow',
      cache: 'no-store',
    });

    const text = await gasResponse.text();
    const data = JSON.parse(text);
    return NextResponse.json({ success: true, data, configuredUrl: targetUrl });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
