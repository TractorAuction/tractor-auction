import { NextRequest, NextResponse } from "next/server"

import { requireAdmin } from "@/lib/auth/require-admin"
import { importGovAuctionsHistory } from "@/lib/ingestion/govauctions-history"

/**
 * Admin-only: backfill recent sales from the GovAuctions open GSA dataset.
 * POST ?dry=1 reports what would be imported and writes nothing.
 * Safe to run again monthly: lots already stored are skipped.
 */
export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function POST(request: NextRequest) {
  try {
    await requireAdmin()
  } catch (error) {
    return NextResponse.json({ data: null, error: (error as Error).message }, { status: 403 })
  }

  const dryRun = request.nextUrl.searchParams.get("dry") === "1"
  try {
    const data = await importGovAuctionsHistory({ dryRun })
    return NextResponse.json({ data, error: null })
  } catch (error) {
    console.error("[govauctions-history]", error)
    return NextResponse.json({ data: null, error: (error as Error).message }, { status: 500 })
  }
}
