import { NextRequest, NextResponse } from "next/server"

import { mapOutreachContact } from "@/lib/admin/queries"
import { requireAdmin } from "@/lib/auth/require-admin"
import { getListingPresence } from "@/lib/outreach/listing-presence"
import { createAdminClient } from "@/lib/supabase/admin"

/** Whether a CRM company has live listings on the site. Read only. */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin()
  } catch (error) {
    return NextResponse.json(
      { data: null, error: error instanceof Error ? error.message : "Unauthorized" },
      { status: 403 }
    )
  }

  const contactId = request.nextUrl.searchParams.get("contactId")
  if (!contactId) {
    return NextResponse.json({ data: null, error: "contactId is required" }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data } = await supabase.from("outreach_contacts").select("*").eq("id", contactId).maybeSingle()
  if (!data) {
    return NextResponse.json({ data: null, error: "Contact not found" }, { status: 404 })
  }

  try {
    const presence = await getListingPresence(mapOutreachContact(data as Record<string, unknown>))
    return NextResponse.json({ data: presence, error: null })
  } catch (error) {
    console.error("[api/outreach/listing-status]", error)
    return NextResponse.json(
      { data: null, error: error instanceof Error ? error.message : "Listing check failed" },
      { status: 500 }
    )
  }
}
