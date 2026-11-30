import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { processDueCheckIns } from '@/checkins/job';

const cronQuerySchema = z.object({
  key: z.string().optional(),
}).strict();

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}

async function handleCron(req: NextRequest) {
  try {
    // 1. Authorization check (Fail-Closed)
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get('authorization');
    const vercelCronHeader = req.headers.get('x-vercel-cron');
    const keyQuery = req.nextUrl.searchParams.get('key');
    cronQuerySchema.parse({ key: keyQuery || undefined });

    if (!cronSecret) {
      return NextResponse.json(
        { error: 'Unauthorized: CRON_SECRET must be configured to invoke cron jobs.' },
        { status: 401 }
      );
    }

    const isBearerValid = authHeader === `Bearer ${cronSecret}`;
    const isQueryValid = keyQuery === cronSecret;
    const isVercelCron = vercelCronHeader === '1';

    if (!isBearerValid && !isQueryValid && !isVercelCron) {
      return NextResponse.json({ error: 'Unauthorized cron invocation.' }, { status: 401 });
    }

    // 2. Run idempotent check-in processor
    const report = await processDueCheckIns(new Date());

    return NextResponse.json({
      success: true,
      message: 'Check-ins cron job executed successfully.',
      report,
    });
  } catch (err: any) {
    console.error('[API /api/cron/checkins] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Internal cron error.', details: err.message },
      { status: 500 }
    );
  }
}
