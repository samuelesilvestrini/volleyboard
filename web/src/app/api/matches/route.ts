import { NextRequest, NextResponse } from "next/server";
import { listMatches } from "@/db/queries";

export const dynamic = "force-dynamic";

function parseIdList(raw: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((id) => Number.isFinite(id) && id > 0);
}

function parseCsvList(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const limitRaw = sp.get("limit");
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 100;

    const data = await listMatches({
      org: sp.get("org") || undefined,
      orgs: parseCsvList(sp.get("orgs")),
      category: sp.get("category") || undefined,
      categories: parseCsvList(sp.get("categories")),
      gender: sp.get("gender") || undefined,
      region: sp.get("region") || undefined,
      regions: parseCsvList(sp.get("regions")),
      territory: sp.get("territory") || undefined,
      territories: parseCsvList(sp.get("territories")),
      city: sp.get("city") || undefined,
      cities: parseCsvList(sp.get("cities")),
      status: sp.get("status") || undefined,
      period: sp.get("period") || undefined,
      dateFrom: sp.get("dateFrom") || undefined,
      dateTo: sp.get("dateTo") || undefined,
      groupIds: parseIdList(sp.get("groupIds")),
      teamIds: parseIdList(sp.get("teamIds")),
      q: sp.get("q") || undefined,
      limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 250) : 100,
    });

    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore lettura partite";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
