import { NextRequest, NextResponse } from "next/server";
import { listGroups } from "@/db/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const groups = await listGroups({
      org: sp.get("org") || undefined,
      gender: sp.get("gender") || undefined,
      territory: sp.get("territory") || undefined,
      q: sp.get("q") || undefined,
    });
    return NextResponse.json({ groups, total: groups.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore lettura gironi";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
