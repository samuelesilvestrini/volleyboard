import { NextRequest, NextResponse } from "next/server";
import { globalSearch } from "@/db/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get("q") || "";
    const results = await globalSearch(q);
    return NextResponse.json(results);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore ricerca";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
