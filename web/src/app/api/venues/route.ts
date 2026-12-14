import { NextRequest, NextResponse } from "next/server";
import { listMapVenues } from "@/db/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const groupIdRaw = sp.get("groupId");
    const parsedGroupId = groupIdRaw ? Number.parseInt(groupIdRaw, 10) : NaN;

    const data = await listMapVenues({
      org: sp.get("org") || undefined,
      territory: sp.get("territory") || undefined,
      groupId:
        Number.isFinite(parsedGroupId) && parsedGroupId > 0
          ? parsedGroupId
          : undefined,
      q: sp.get("q") || undefined,
    });

    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore lettura palestre";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
