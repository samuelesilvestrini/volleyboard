import { NextResponse } from "next/server";
import { getHealthStats } from "@/db/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const stats = await getHealthStats();
  return NextResponse.json({
    status: "ok",
    app: "volleyboard",
    dialect: stats.dialect,
    dbReady: stats.dbReady,
    counts: stats.counts,
    timestamp: new Date().toISOString(),
  });
}
