import pg from "pg";

const { Pool } = pg;

let pool = null;

export function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    const url = process.env.DATABASE_URL;
    const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
    pool = new Pool({
      connectionString: url,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function checkDb() {
  const p = getPool();
  if (!p) return { ok: false, message: "No database configured yet" };
  try {
    await p.query("select 1");
    return { ok: true, message: "Database connected" };
  } catch (err) {
    return { ok: false, message: "Database not reachable" };
  }
}

let schemaReady = null;

// Creates the visit_notes table once per process. client_id is unique so a
// retried upload never creates a duplicate row.
export function ensureVisitSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const p = getPool();
      if (!p) throw new Error("no database configured");
      await p.query(`
        CREATE TABLE IF NOT EXISTS visit_notes (
          id BIGSERIAL PRIMARY KEY,
          client_id TEXT UNIQUE,
          rep_name TEXT,
          store_number TEXT,
          note_text TEXT NOT NULL,
          source TEXT,
          captured_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

export async function saveVisit({ client_id, rep_name, store_number, note_text, source, captured_at }) {
  const p = getPool();
  if (!p) throw new Error("no database configured");
  const res = await p.query(
    `
    INSERT INTO visit_notes (client_id, rep_name, store_number, note_text, source, captured_at)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (client_id) DO UPDATE
      SET rep_name = EXCLUDED.rep_name,
          store_number = EXCLUDED.store_number,
          note_text = EXCLUDED.note_text,
          source = EXCLUDED.source,
          captured_at = EXCLUDED.captured_at
    RETURNING id
    `,
    [client_id || null, rep_name || null, store_number || null, note_text, source || null, captured_at || null]
  );
  return res.rows[0];
}

export async function listVisits(limit = 200) {
  const p = getPool();
  if (!p) throw new Error("no database configured");
  const res = await p.query(
    `
    SELECT id, rep_name, store_number, note_text, source, captured_at, created_at
    FROM visit_notes
    ORDER BY created_at DESC
    LIMIT $1
    `,
    [limit]
  );
  return res.rows;
}

export async function countVisits() {
  const p = getPool();
  if (!p) throw new Error("no database configured");
  const res = await p.query("SELECT count(*)::int AS n FROM visit_notes");
  return res.rows[0].n;
}

let entriesSchemaReady = null;

// Two tables created once per process.
// visit_entries: the sorter's output after the rep confirms it, one row per
//   bullet. visit_client_id ties each entry back to its visit_notes row.
// sorter_corrections: every time a rep changes a type or vendor on the recap
//   screen, we log the rep's words and the before/after. This is the raw
//   material for tuning the sorter, and it feeds back in as examples. We never
//   edit the stored entry to "fix" it; we learn from the correction instead.
export function ensureEntriesSchema() {
  if (!entriesSchemaReady) {
    entriesSchemaReady = (async () => {
      const p = getPool();
      if (!p) throw new Error("no database configured");
      await p.query(`
        CREATE TABLE IF NOT EXISTS visit_entries (
          id BIGSERIAL PRIMARY KEY,
          visit_client_id TEXT,
          entry_type TEXT,
          vendor TEXT,
          bullet TEXT,
          rep_words TEXT,
          confidence REAL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS sorter_corrections (
          id BIGSERIAL PRIMARY KEY,
          visit_client_id TEXT,
          rep_words TEXT,
          from_type TEXT,
          to_type TEXT,
          from_vendor TEXT,
          to_vendor TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
    })().catch((err) => {
      entriesSchemaReady = null;
      throw err;
    });
  }
  return entriesSchemaReady;
}

// Replaces any prior entries for this visit, then inserts the confirmed set.
// Re-confirming a visit (a retried save) lands the same rows, not duplicates.
export async function saveEntries(visitClientId, entries) {
  const p = getPool();
  if (!p) throw new Error("no database configured");
  if (!visitClientId) return;
  await p.query("DELETE FROM visit_entries WHERE visit_client_id = $1", [visitClientId]);
  for (const e of entries || []) {
    await p.query(
      `
      INSERT INTO visit_entries (visit_client_id, entry_type, vendor, bullet, rep_words, confidence)
      VALUES ($1, $2, $3, $4, $5, $6)
      `,
      [
        visitClientId,
        String(e.type || "other"),
        String(e.vendor || "unknown"),
        String(e.bullet || ""),
        String(e.rep_words || ""),
        typeof e.confidence === "number" ? e.confidence : null,
      ]
    );
  }
}

export async function saveCorrections(visitClientId, corrections) {
  const p = getPool();
  if (!p) throw new Error("no database configured");
  for (const c of corrections || []) {
    await p.query(
      `
      INSERT INTO sorter_corrections (visit_client_id, rep_words, from_type, to_type, from_vendor, to_vendor)
      VALUES ($1, $2, $3, $4, $5, $6)
      `,
      [
        visitClientId || null,
        String(c.rep_words || ""),
        c.from_type ? String(c.from_type) : null,
        c.to_type ? String(c.to_type) : null,
        c.from_vendor ? String(c.from_vendor) : null,
        c.to_vendor ? String(c.to_vendor) : null,
      ]
    );
  }
}

// The most recent corrections, shaped as few-shot examples for the sorter:
// "the rep said X, the right answer is type T, vendor V."
export async function listCorrections(limit = 30) {
  const p = getPool();
  if (!p) throw new Error("no database configured");
  const res = await p.query(
    `
    SELECT rep_words, to_type, to_vendor
    FROM sorter_corrections
    WHERE rep_words <> '' AND to_type IS NOT NULL
    ORDER BY created_at DESC
    LIMIT $1
    `,
    [limit]
  );
  return res.rows.map((r) => ({ rep_words: r.rep_words, type: r.to_type, vendor: r.to_vendor }));
}
