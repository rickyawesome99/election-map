// The ways the 2026 forecast documents were written as text. The tables rebuild each document's values;
// its text form (named in tables.json) rebuilds the file byte for byte, which is what the hash checks.
type Doc = unknown;

export const TEXT_FORMS: Record<string, (doc: Doc) => string> = {
  /** One line. */
  compact: (doc) => JSON.stringify(doc),
  /** One entry of the top-level object per line. */
  lines: (doc) =>
    "{\n" + Object.entries(doc as Record<string, Doc>).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}\n",
  indent1: (doc) => JSON.stringify(doc, null, 1),
  indent2: (doc) => JSON.stringify(doc, null, 2),
  "indent2+newline": (doc) => JSON.stringify(doc, null, 2) + "\n",
};
