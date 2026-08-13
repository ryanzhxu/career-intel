// STUB — no business logic. Later tasks implement scheduled search-run refresh.
// No Zod schema here by design: this endpoint is triggered by a scheduler with
// the CRON_SECRET header, not a JSON body — see .env.example.
import { NextResponse } from 'next/server';

export async function POST(_request: Request) {
  return NextResponse.json({ error: 'not implemented' }, { status: 501 });
}
