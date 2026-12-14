import { NextRequest, NextResponse } from "next/server";
import { createFeedback } from "@/db/queries";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set(["DATA_ERROR", "BUG", "SUGGESTION", "OTHER"]);

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Richiesta non valida" },
        { status: 400 }
      );
    }

    // Campo honeypot anti-spam: i bot che lo compilano ricevono 200 silenzioso senza scrivere sul DB
    const honeypot = typeof body.website === "string" ? body.website.trim() : "";
    if (honeypot.length > 0) {
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    const rawCategory =
      typeof body.category === "string" ? body.category.trim().toUpperCase() : "SUGGESTION";
    const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "SUGGESTION";

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (message.length < 5) {
      return NextResponse.json(
        { error: "Inserisci un messaggio di almeno 5 caratteri." },
        { status: 400 }
      );
    }
    if (message.length > 2000) {
      return NextResponse.json(
        { error: "Il messaggio supera il limite massimo di 2000 caratteri." },
        { status: 400 }
      );
    }

    const pageUrl =
      typeof body.pageUrl === "string" && body.pageUrl.trim()
        ? body.pageUrl.trim().slice(0, 500)
        : null;
    const contact =
      typeof body.contact === "string" && body.contact.trim()
        ? body.contact.trim().slice(0, 200)
        : null;
    const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

    const created = await createFeedback({
      category,
      message,
      pageUrl,
      contact,
      userAgent,
    });

    return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Errore durante il salvataggio del feedback";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
