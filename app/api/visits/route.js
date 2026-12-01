import { NextResponse } from "next/server";
import {
  ensureVisitSchema,
  saveVisit,
  ensureEntriesSchema,
  saveEntries,
  saveCorrections,
} from "../../../lib/db";

export const dynamic = "force-dynamic";

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad request" }, { status: 400 });
  }

  const note_text = (body?.note_text || "").trim();
  if (!note_text) {
    return NextResponse.json({ ok: false, error: "note is empty" }, { status: 400 });
  }

  try {
    await ensureVisitSchema();
    const saved = await saveVisit({
      client_id: body.client_id,
      rep_name: body.rep_name,
      store_number: body.store_number,
      note_text,
      source: body.source,
      captured_at: body.captured_at,
    });

    // If the rep confirmed sorted bullets, save them and log any fixes they
    // made. The raw note is always saved above no matter what; entries are the
    // confirmed extra. A failure here must not lose the visit, so it is caught
    // and reported without failing the whole save.
    const entries = Array.isArray(body.entries) ? body.entries : null;
    const corrections = Array.isArray(body.corrections) ? body.corrections : null;
    let entriesSaved = false;
    if ((entries && entries.length) || (corrections && corrections.length)) {
      try {
        await ensureEntriesSchema();
        if (entries && entries.length) await saveEntries(body.client_id, entries);
        if (corrections && corrections.length) await saveCorrections(body.client_id, corrections);
        entriesSaved = true;
      } catch {
        entriesSaved = false;
      }
    }

    return NextResponse.json({ ok: true, id: String(saved.id), entriesSaved });
  } catch (err) {
    // No database yet, or it is unreachable. The phone keeps the capture in its
    // outbox and tries again later.
    return NextResponse.json({ ok: false, error: "not saved" }, { status: 503 });
  }
}
