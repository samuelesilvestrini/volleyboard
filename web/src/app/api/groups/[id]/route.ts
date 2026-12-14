import { NextRequest, NextResponse } from "next/server";
import { getGroupDetail } from "@/db/queries";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const groupId = Number.parseInt(id, 10);
    if (!Number.isFinite(groupId) || groupId <= 0) {
      return NextResponse.json({ error: "ID girone non valido" }, { status: 400 });
    }

    const detail = await getGroupDetail(groupId);
    if (!detail) {
      return NextResponse.json({ error: "Girone non trovato" }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore lettura girone";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
