// The sorter's rulebook. Edit this file to tune how notes get sorted, then
// commit and let Render redeploy. This is the "fix the instructions, not the
// results" lever: when the sorter mislabels something, change the wording or
// the lists here, not the saved output.

// The kind of thing each entry is. This taxonomy drives the vendor report:
// a fixed issue is the strongest proof of work, services and wins count too.
export const TYPES = [
  { name: "service", when: "work the rep did on the shelf: faced, filled from backstock, rotated, built a display, hung tags" },
  { name: "issue", when: "a problem found: out of stock, missing tag, out of date, damaged, low facings" },
  { name: "fix", when: "an open problem the rep closed on this visit" },
  { name: "win", when: "a good outcome: a display placed, extra facings, a manager agreeing to order" },
  { name: "conversation", when: "who said or agreed to what" },
  { name: "other", when: "useful but none of the above" },
];

// The brands dz reps cover. EDIT THIS to your real vendor list. The sorter tags
// each entry to one of these, or to "unknown" when it cannot tell.
export const VENDORS = [
  "Bar-S",
  "Oscar Mayer",
  "Hillshire Farm",
  "Johnsonville",
  "Tyson",
  "unknown",
];

const INSTRUCTIONS = `You sort a retail rep's spoken visit note into separate entries.

A rep walks a grocery store for several brands and then talks or types a note. Split that note into clean, separate statements and tag each one.

For each entry return:
- type: exactly one name from the TYPES list.
- vendor: exactly one name from the VENDORS list, or "unknown" when you truly cannot tell.
- bullet: a short, plain summary of the entry, a few words, in the rep's meaning. Example: "Faced and filled Johnsonville breakfast set."
- rep_words: the rep's own words for this entry, lightly cleaned of filler but never reworded or summarized.
- confidence: 0 to 1, how sure you are of the type and vendor.

Rules:
- Split into one entry per distinct thing the rep reported. One sentence can hold two entries.
- Never upgrade the wording. "Fixed the set" is not "reset to planogram." Keep what the rep saw apart from what the rep guesses.
- Never invent a number, a count, a store, or a fact that is not in the note. If the rep did not say it, it is not an entry.
- If the note has nothing useful in it, return no entries.`;

export function buildSystem(corrections = []) {
  const typeList = TYPES.map((t) => `- ${t.name}: ${t.when}`).join("\n");
  const vendorList = VENDORS.map((v) => `- ${v}`).join("\n");
  let sys = `${INSTRUCTIONS}\n\nTYPES:\n${typeList}\n\nVENDORS:\n${vendorList}`;
  if (corrections.length) {
    const ex = corrections
      .slice(0, 30)
      .map((c) => `Note said: "${c.rep_words}" -> type: ${c.type}, vendor: ${c.vendor}`)
      .join("\n");
    sys += `\n\nCORRECTIONS reps have made before. Follow these patterns:\n${ex}`;
  }
  return sys;
}
