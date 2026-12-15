// Shared by the server (Gemini call) and the browser (marked-up view).

export const CATEGORIES = [
  "word_order",
  "verb_conjugation",
  "tense",
  "case",
  "gender_article",
  "adjective_ending",
  "preposition",
  "spelling",
  "capitalisation",
  "vocabulary",
  "punctuation",
  "style",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, { de: string; en: string }> = {
  word_order: { de: "Satzstellung", en: "word order" },
  verb_conjugation: { de: "Konjugation", en: "verb form" },
  tense: { de: "Zeitform", en: "tense" },
  case: { de: "Kasus", en: "case" },
  gender_article: { de: "Artikel", en: "der/die/das" },
  adjective_ending: { de: "Adjektivendung", en: "adjective ending" },
  preposition: { de: "Präposition", en: "preposition" },
  spelling: { de: "Rechtschreibung", en: "spelling" },
  capitalisation: { de: "Großschreibung", en: "capitals" },
  vocabulary: { de: "Wortschatz", en: "word choice" },
  punctuation: { de: "Zeichensetzung", en: "punctuation" },
  style: { de: "Stil", en: "more natural" },
};

export type Level = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export type Mistake = {
  original: string;
  correction: string;
  start: number; // character offsets into the checked text, -1 if not found
  end: number;
  category: Category;
  severity: "minor" | "major";
  explanation: string;
};

export type Highlight = { text: string; note: string; start: number; end: number };

export type CorrectionResult = {
  corrected_text: string;
  summary: {
    well_done: string;
    focus_on: string[];
    estimated_cefr: string;
    /** How close the text is to the goal level (older corrections don't have it). */
    goal_note?: string;
    /** Things done well, shown as green marks (older corrections don't have them). */
    highlights?: Highlight[];
  };
  mistakes: Mistake[];
};

/** One check of one version of the entry. Stored in full so stats can be recomputed. */
export type CorrectionRecord = {
  id?: string;
  version: "original" | "rewrite";
  checkedText: string;
  level: Level;
  model: string;
  result: CorrectionResult;
  createdAt: number;
};

/**
 * Work out where each mistake sits in the text. Trust the model's offsets only
 * if they really point at `original`; otherwise find the text ourselves,
 * searching forward so repeated phrases map to the right occurrence.
 */
export function locateMistakes(text: string, mistakes: Mistake[]): Mistake[] {
  let cursor = 0;
  return mistakes.map((m) => {
    const len = m.original.length;
    let start = -1;
    if (len > 0) {
      if (text.slice(m.start, m.end) === m.original) {
        start = m.start;
      } else {
        start = text.indexOf(m.original, cursor);
        if (start === -1) start = text.indexOf(m.original);
      }
    }
    if (start === -1) return { ...m, start: -1, end: -1 };
    cursor = start + len;
    return { ...m, start, end: start + len };
  });
}

/**
 * Split text into plain runs and mistake runs, for underlining. Where two
 * marks overlap, real mistakes win over style tips (which still appear in the
 * list of all corrections).
 */
export function segment(text: string, mistakes: Mistake[]) {
  const chosen: { m: Mistake; index: number }[] = [];
  const candidates = mistakes
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.start >= 0)
    .sort((a, b) => Number(a.m.category === "style") - Number(b.m.category === "style") || a.m.start - b.m.start);
  for (const c of candidates) {
    if (!chosen.some(({ m }) => c.m.start < m.end && c.m.end > m.start)) chosen.push(c);
  }
  const found = chosen.sort((a, b) => a.m.start - b.m.start);
  const parts: { text: string; mistakeIndex: number | null }[] = [];
  let pos = 0;
  for (const { m, index } of found) {
    if (m.start > pos) parts.push({ text: text.slice(pos, m.start), mistakeIndex: null });
    parts.push({ text: text.slice(m.start, m.end), mistakeIndex: index });
    pos = m.end;
  }
  if (pos < text.length) parts.push({ text: text.slice(pos), mistakeIndex: null });
  return parts;
}

/** Mistakes per 100 words, ignoring style suggestions. */
export function errorRate(result: CorrectionResult, words: number): number {
  const real = result.mistakes.filter((m) => m.category !== "style").length;
  return words ? (real / words) * 100 : 0;
}

/** Row shape of the `corrections` table. */
export type CorrectionRow = {
  id: string;
  entry_id: string;
  version: "original" | "rewrite";
  checked_text: string;
  level: string;
  model: string;
  corrected_text: string;
  summary_json: CorrectionResult["summary"];
  mistakes_json: Mistake[];
  estimated_cefr: string | null;
  mistake_count: number;
  created_at: string;
};

export function rowToRecord(r: CorrectionRow): CorrectionRecord {
  return {
    id: r.id,
    version: r.version,
    checkedText: r.checked_text,
    level: (LEVELS as string[]).includes(r.level) ? (r.level as Level) : "B1",
    model: r.model,
    createdAt: Date.parse(r.created_at),
    result: { corrected_text: r.corrected_text, summary: r.summary_json, mistakes: r.mistakes_json },
  };
}

/** Columns to insert for a new correction (the database fills id, user and time). */
export function recordToInsert(entryId: string, rec: Omit<CorrectionRecord, "id" | "createdAt">) {
  return {
    entry_id: entryId,
    version: rec.version,
    checked_text: rec.checkedText,
    level: rec.level,
    model: rec.model,
    corrected_text: rec.result.corrected_text,
    summary_json: rec.result.summary,
    mistakes_json: rec.result.mistakes,
    estimated_cefr: rec.result.summary.estimated_cefr || null,
    mistake_count: rec.result.mistakes.filter((m) => m.category !== "style").length,
  };
}

/** A stretch of the entry and the correction that covers it. */
export type CorrectedPart<T> = { record: T; start: number; end: number };

function skipSpace(text: string, pos: number): number {
  while (pos < text.length && /\s/.test(text[pos])) pos++;
  return pos;
}

/**
 * Split an entry into the parts already corrected (in reading order, from the
 * top) and the position where the not-yet-corrected rest starts.
 *
 * Writing more after a correction adds a new part at the end; only that part
 * is sent to Gemini. A part stays corrected as long as its text is unchanged;
 * where the same text was checked more than once, the newest check wins.
 */
export function correctedParts<T extends { checkedText: string; createdAt: number }>(
  text: string,
  records: T[],
): { parts: CorrectedPart<T>[]; restFrom: number } {
  const newestFirst = [...records].sort((a, b) => b.createdAt - a.createdAt);
  const parts: CorrectedPart<T>[] = [];
  let pos = skipSpace(text, 0);
  while (pos < text.length) {
    const hit = newestFirst.find((r) => {
      const t = r.checkedText;
      const end = pos + t.length;
      return t.length > 0 && text.startsWith(t, pos) && (end === text.length || /\s/.test(text[end]));
    });
    if (!hit) break;
    parts.push({ record: hit, start: pos, end: pos + hit.checkedText.length });
    pos = skipSpace(text, pos + hit.checkedText.length);
  }
  return { parts, restFrom: pos };
}

/** The text with one part cut out, keeping a single blank line between what's left. */
export function removePart(text: string, start: number, end: number): string {
  const before = text.slice(0, start).trimEnd();
  const after = text.slice(end).trimStart();
  return before && after ? `${before}\n\n${after}` : before || after;
}

/**
 * Cut one corrected part out of an entry. Refuses (throws) if doing so would
 * leave any other part without its correction, so nothing else is lost.
 */
export function cutPart<T extends { checkedText: string; createdAt: number; version: string }>(
  text: string,
  records: T[],
  part: CorrectedPart<T>,
): { text: string; keep: T[]; gone: T[] } {
  const originals = (rs: T[]) => rs.filter((r) => r.version === "original");
  const before = correctedParts(text, originals(records)).parts;
  const next = removePart(text, part.start, part.end);
  const gone = records.filter((r) => r.checkedText === part.record.checkedText);
  const keep = records.filter((r) => !gone.includes(r));
  const after = correctedParts(next, originals(keep)).parts;
  const expected = before.filter((p) => p.record.checkedText !== part.record.checkedText).map((p) => p.record);
  const same = after.length === expected.length && after.every((p, i) => p.record === expected[i]);
  if (!same) {
    const err = new Error("Nicht gelöscht: sonst wären auch andere Korrekturen verloren gegangen.");
    err.name = "Refused";
    throw err;
  }
  return { text: next, keep, gone };
}
