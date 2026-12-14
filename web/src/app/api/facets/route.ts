import { NextRequest, NextResponse } from "next/server";
import { getFilterFacets } from "@/db/queries";

export const dynamic = "force-dynamic";

function parseCsvList(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseIdList(raw: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((id) => Number.isFinite(id) && id > 0);
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const scope = sp.get("scope") === "groups" ? "groups" : "matches";

    const data = await getFilterFacets({
      scope,
      status: sp.get("status") || undefined,
      period: sp.get("period") || undefined,
      dateFrom: sp.get("dateFrom") || undefined,
      dateTo: sp.get("dateTo") || undefined,
      orgs: parseCsvList(sp.get("orgs")),
      gender: sp.get("gender") || undefined,
      categories: parseCsvList(sp.get("categories")),
      regions: parseCsvList(sp.get("regions")),
      territories: parseCsvList(sp.get("territories")),
      cities: parseCsvList(sp.get("cities")),
      teamIds: parseIdList(sp.get("teamIds")),
      q: sp.get("q") || undefined,
    });

    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore calcolo filtri";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
