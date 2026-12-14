import { NextRequest, NextResponse } from "next/server";
import { getGroupDetail, getMatchById, getTeamDetail } from "@/db/queries";
import { buildIcsFeed } from "@/lib/ics";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const { type, id } = await context.params;
    const cleanId = id.replace(/\.ics$/i, "");
    const numericId = Number.parseInt(cleanId, 10);

    if (!Number.isFinite(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "ID calendario non valido" }, { status: 400 });
    }

    let calendarName = "VolleyBoard";
    let filename = `volleyboard-${type}-${numericId}.ics`;
    let matches = [];

    if (type === "group") {
      const detail = await getGroupDetail(numericId);
      if (!detail) {
        return NextResponse.json({ error: "Girone non trovato" }, { status: 404 });
      }
      calendarName = `${detail.group.competitionName} - ${detail.group.name}`;
      filename = `volleyboard-girone-${numericId}.ics`;
      matches = detail.matches;
    } else if (type === "team") {
      const detail = await getTeamDetail(numericId);
      if (!detail) {
        return NextResponse.json({ error: "Squadra non trovata" }, { status: 404 });
      }
      calendarName = `${detail.team.name} (${detail.team.organizationCode})`;
      filename = `volleyboard-squadra-${numericId}.ics`;
      matches = detail.matches;
    } else if (type === "match") {
      const match = await getMatchById(numericId);
      if (!match) {
        return NextResponse.json({ error: "Partita non trovata" }, { status: 404 });
      }
      const awayName = match.awayTeam?.name ?? "Riposa";
      calendarName = `${match.homeTeam.name} vs ${awayName}`;
      filename = `volleyboard-partita-${numericId}.ics`;
      matches = [match];
    } else {
      return NextResponse.json(
        { error: "Tipo feed non supportato (usa group, team o match)" },
        { status: 400 }
      );
    }

    const icsBody = buildIcsFeed({ calendarName, matches });
    const isDownload =
      request.nextUrl.searchParams.get("download") === "1" || type === "match";

    return new NextResponse(icsBody, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Cache-Control": "public, max-age=900",
        "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${filename}"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Errore generazione calendario .ics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
