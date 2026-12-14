import { NextRequest, NextResponse } from "next/server";
import { getTeamDetail } from "@/db/queries";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const teamId = Number.parseInt(id, 10);
    if (!Number.isFinite(teamId) || teamId <= 0) {
      return NextResponse.json({ error: "ID squadra non valido" }, { status: 400 });
    }

    const detail = await getTeamDetail(teamId);
    if (!detail) {
      return NextResponse.json({ error: "Squadra non trovata" }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore lettura squadra";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
