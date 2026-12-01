import { NextResponse } from "next/server";
import { sorterReady, sortNote } from "../../../lib/sorter";
import { ensureEntriesSchema, listCorrections } from "../../../lib/db";
import { TYPES, VENDORS } from "../../../lib/sorterConfig";

export const dynamic = "force-dynamic";

// The rep flow calls this right after they finish talking. It sorts the raw
// note into bullets so the rep can confirm or fix them. It is NOT admin-gated:
// every rep hits it on every visit. It saves nothing. If the sorter key is not
// set, it returns ready:false and the phone just saves the raw note instead.
export async function POST(req) {
  if (!sorterReady()) {
    return NextResponse.json({ ok: true, ready: false, entries: [] });
  }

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

  // Load recent corrections so the sorter learns from what reps have fixed.
  // If the table is not there yet or the read fails, carry on with none.
  let corrections = [];
  try {
    await ensureEntriesSchema();
    corrections = await listCorrections(30);
  } catch {
    corrections = [];
  }

  try {
    const entries = await sortNote(note_text, { corrections });
    return NextResponse.json({
      ok: true,
      ready: true,
      entries,
      types: TYPES.map((t) => t.name),
      vendors: VENDORS,
    });
  } catch (err) {
    // Sorter failed. Let the phone fall back to saving the raw note.
    return NextResponse.json({ ok: true, ready: false, entries: [] });
  }
}
