import { NextRequest, NextResponse } from "next/server";
import { listTeamsDirectory } from "@/db/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const limitRaw = sp.get("limit");
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 60;

    const data = await listTeamsDirectory({
      q: sp.get("q") || undefined,
      org: sp.get("org") || undefined,
      territory: sp.get("territory") || undefined,
      limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 120) : 60,
    });

    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore lettura squadre";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
