import { NextRequest, NextResponse } from "next/server";
import { listNotifications } from "@/db/queries";

export const dynamic = "force-dynamic";

function parseIds(raw: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((p) => Number.parseInt(p.trim(), 10))
    .filter((id) => Number.isFinite(id) && id > 0);
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const limitRaw = sp.get("limit");
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 25;

    const events = await listNotifications({
      teamIds: parseIds(sp.get("teamIds")),
      groupIds: parseIds(sp.get("groupIds")),
      limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 100) : 25,
    });

    return NextResponse.json({ events, total: events.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore notifiche";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
