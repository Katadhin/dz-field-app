"use client";

// The rep-facing confirm screen. After the rep talks, the sorter returns
// bullets grouped by vendor. The rep glances, fixes anything wrong with a tap,
// and saves. Everything here is controlled by CaptureApp: this component only
// draws and calls back. Keep it fast and thumb-sized.

const TYPE_LABELS = {
  service: "Service",
  issue: "Issue",
  fix: "Fix",
  win: "Win",
  conversation: "Talked",
  other: "Other",
};

function label(type) {
  return TYPE_LABELS[type] || type;
}

export default function Recap({
  entries,
  types,
  vendors,
  saving,
  onChangeType,
  onChangeVendor,
  onRemove,
  onConfirm,
  onSkip,
}) {
  // Group entries by vendor, in first-seen order, so the rep reads one brand at
  // a time the way a vendor report will.
  const order = [];
  const byVendor = {};
  for (const e of entries) {
    const v = e.vendor || "unknown";
    if (!byVendor[v]) {
      byVendor[v] = [];
      order.push(v);
    }
    byVendor[v].push(e);
  }

  return (
    <main className="content">
      <div className="recap-head">
        <h1 className="h1">Here is what I caught</h1>
        <p className="hint">
          Tap a tag to fix it, or remove a line that is wrong. Your exact words are kept either way.
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="card">
          <p className="hint">Nothing to sort in that note. You can still save it as-is.</p>
        </div>
      ) : (
        order.map((vendor) => (
          <div className="recap-group" key={vendor}>
            <div className="recap-vendor">{vendor === "unknown" ? "Not sure of vendor" : vendor}</div>
            {byVendor[vendor].map((e) => (
              <div className="recap-entry" key={e._id}>
                <div className="recap-entry-top">
                  <p className="recap-bullet">{e.bullet || e.rep_words}</p>
                  <button
                    className="recap-x"
                    onClick={() => onRemove(e._id)}
                    aria-label="Remove this line"
                    type="button"
                  >
                    ×
                  </button>
                </div>

                <div className="recap-types">
                  {types.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`recap-pill ${e.type === t ? "on" : ""}`}
                      onClick={() => onChangeType(e._id, t)}
                    >
                      {label(t)}
                    </button>
                  ))}
                </div>

                <select
                  className="recap-select"
                  value={e.vendor}
                  onChange={(ev) => onChangeVendor(e._id, ev.target.value)}
                >
                  {vendors.map((v) => (
                    <option key={v} value={v}>
                      {v === "unknown" ? "Not sure of vendor" : v}
                    </option>
                  ))}
                </select>

                {e.rep_words && e.rep_words !== e.bullet ? (
                  <p className="recap-words">“{e.rep_words}”</p>
                ) : null}
              </div>
            ))}
          </div>
        ))
      )}

      <button className="primary" onClick={onConfirm} disabled={saving}>
        {saving ? "Saving..." : "Looks right, save"}
      </button>
      <button className="ghost" onClick={onSkip} disabled={saving} type="button">
        Save without sorting
      </button>
    </main>
  );
}
