import { NextRequest, NextResponse } from 'next/server';

/**
 * Server-Side Proxy Route for Google Apps Script / Cloud Database Sync
 * Bypasses browser CORS restrictions and automatically follows HTTP 302 redirects.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { webhookUrl, action, payload } = body;

    const targetUrl = webhookUrl || process.env.NEXT_PUBLIC_CLOUD_DB_URL;

    if (!targetUrl) {
      return NextResponse.json(
        {
          success: false,
          error: 'URL Google Apps Script Web App belum diisi.',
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
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        success: true,
        data: parsedData,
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
        'Semua data paket soal dan siswa berhasil disimpan permanen ke Google Cloud Database!',
      details: resultJson,
    });
  } catch (error: any) {
    console.error('Cloud Sync Proxy Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Gagal berkomunikasi dengan server Google Apps Script.',
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const urlParam = req.nextUrl.searchParams.get('url') || process.env.NEXT_PUBLIC_CLOUD_DB_URL;
    if (!urlParam) {
      return NextResponse.json(
        { success: false, error: 'URL parameter is missing' },
        { status: 400 }
      );
    }

    const gasResponse = await fetch(urlParam, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      redirect: 'follow',
      cache: 'no-store',
    });

    const text = await gasResponse.text();
    const data = JSON.parse(text);
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
