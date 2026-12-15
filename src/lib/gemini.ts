import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Challenge } from "./grammar";
import { CATEGORIES, locateMistakes, type CorrectionResult, type Highlight, type Level, type Mistake } from "./correction";

// The only file that talks to the AI. To switch providers, replace this file.
// Server only: imported solely by app/api/correct/route.ts, so the key never
// reaches the browser.

export const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const LEVEL_GUIDANCE: Record<Level, string> = {
  A1: "The writer is aiming for A1 (beginner). Be very gentle: mark only clear errors that matter for being understood or basic grammar (verb position, verb endings, articles). Skip 'style' notes. Keep explanations very short and simple.",
  A2: "The writer is aiming for A2. Be gentle: mark clear errors, but don't flag every small stylistic thing. Keep explanations very simple.",
  B1: "The writer is aiming for B1. Mark all real errors. Add a few 'style' notes where a phrase is clearly unidiomatic.",
  B2: "The writer is aiming for B2. Be thorough: mark all errors, including subtle ones (adjective endings, prepositions, register), and point out unidiomatic phrasing as 'style'.",
  C1: "The writer is aiming for C1 (advanced). Mark every error, however small (endings, cases, prepositions, commas, capitalisation). Also flag anything a native speaker wouldn't say, wrong register, awkward collocations or English-sounding phrasing as 'style', with a more natural alternative. Explanations can be precise and use grammar terms.",
  C2: "The writer is aiming for C2 (near-native). Be exacting: mark every error and every phrase a native speaker would phrase differently, including register, collocation, word choice, rhythm and idiomatic expressions ('style'). Hold them to the standard of an educated native writer.",
};

const SYSTEM = `You are a kind, precise German teacher correcting a learner's diary entry. The learner's native language is English.

Rules:
- The level given below is the writer's GOAL, not a grade. Correct to that standard so they move towards it.
- Correct real errors only. Don't rewrite their style just to make it fancier.
- Suggestions that are correct-but-unnatural go in category "style" with severity "minor".
- "original" must be copied EXACTLY, character for character, from the learner's text: the smallest span that contains the error (usually 1–5 words). Never paraphrase it.
- "correction" is what that exact span should become.
- List mistakes in the order they appear in the text. Don't overlap spans.
- "start"/"end" are 0-based character offsets of "original" in the text (end exclusive). Do your best; they will be checked.
- "explanation": one short, friendly sentence in English. No grammar jargon unless it really helps.
- Categories, precisely: missing or wrong umlauts/ß and typos are "spelling"; noun or sentence-start capitals are "capitalisation"; colloquial or regional forms that are fine in speech (e.g. "am Schlafen", "nen") are "style", not errors; wrong word or false friend is "vocabulary"; wrong case after a verb/preposition is "case" (or "preposition" if the preposition itself is wrong); verb position is "word_order".
- "corrected_text": the full entry in natural, correct German, keeping their meaning, voice and paragraph breaks. Never add content they didn't write.
- "summary.well_done": ONE short sentence of genuine, specific praise, in English.
- "summary.focus_on": the 1–3 most important things to work on, as very short English phrases (2–5 words each, e.g. "Verb second after 'deshalb'").
- "summary.highlights": 1–3 things the writer did WELL, each an exact quote from their text ("text", copied character for character, 1–6 words, not overlapping any mistake) with a short English "note" on why it's good (e.g. a nice idiom, a correctly used subjunctive).
- "summary.estimated_cefr": a GENEROUS rough level for this text (A1–C2). Judge like a supportive teacher: rate the range of vocabulary and structures the writer handles, not the number of slips. A casual diary entry with a few mistakes but varied sentences, subordinate clauses and idiomatic phrases is B2 or higher. If torn between two levels, choose the higher one.
- "summary.goal_note": one short, encouraging English sentence on how close this text is to the writer's goal level and the one thing that would get it there (e.g. "A solid B2+, close to C1: more precise verbs would get you there.").
- If the text has no errors, return an empty "mistakes" array.`;

// Gemini's strict schema mode made every check take 20–60 s (it thinks far
// longer). Plain JSON mode with the shape described here takes about 5 s, and
// sanitize() below checks every field anyway.
const SHAPE = `Reply with ONLY a JSON object of exactly this shape:
{
  "corrected_text": string,
  "summary": { "well_done": string, "focus_on": string[] (1-3 items), "estimated_cefr": "A1"|"A2"|"B1"|"B2"|"C1"|"C2", "goal_note": string, "highlights": [{ "text": string, "note": string }] },
  "mistakes": [
    { "original": string, "correction": string, "start": number, "end": number,
      "category": ${CATEGORIES.map((c) => `"${c}"`).join("|")},
      "severity": "minor"|"major", "explanation": string }
  ]
}`;

/** Only ever a bonus: praise the grammar goal if it was used, never penalise if not. */
function challengeGuidance(c: Challenge): string {
  return `The writer set themselves a grammar goal for today: "${c.title}" (${c.hint} Example: ${c.example}).
- If, and only if, they used it correctly in their text, make ONE of the "summary.highlights" an exact quote of a good use, and start its "note" with "Grammar goal:" and say briefly what they did right.
- If they didn't use it, or used it wrongly, do NOT mention the goal anywhere. Never treat missing it as a mistake, never lower the praise, and don't add it to "focus_on". Correct errors as you normally would.`;
}

export async function correctEntry(text: string, level: Level, challenge?: Challenge | null): Promise<CorrectionResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new MissingKeyError();

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Here is today's diary entry:\n\n<entry>\n${text}\n</entry>`,
    config: {
      systemInstruction: `${SYSTEM}\n\n${LEVEL_GUIDANCE[level]}${challenge ? `\n\n${challengeGuidance(challenge)}` : ""}\n\n${SHAPE}`,
      responseMimeType: "application/json",
      temperature: 0.2,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const json = (response.text ?? "").replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "");
  const raw = JSON.parse(json) as CorrectionResult;
  return sanitize(text, raw);
}

/** Never trust the model blindly: drop anything malformed and fix offsets. */
function sanitize(text: string, raw: CorrectionResult): CorrectionResult {
  const mistakes: Mistake[] = (Array.isArray(raw.mistakes) ? raw.mistakes : [])
    .filter((m) => m && typeof m.original === "string" && m.original.length > 0 && typeof m.correction === "string")
    .filter((m) => m.original !== m.correction)
    .map((m) => ({
      original: m.original,
      correction: m.correction,
      start: Number.isInteger(m.start) ? m.start : -1,
      end: Number.isInteger(m.end) ? m.end : -1,
      category: (CATEGORIES as readonly string[]).includes(m.category) ? m.category : "vocabulary",
      severity: m.severity === "major" ? "major" : "minor",
      explanation: String(m.explanation ?? ""),
    }));

  return {
    corrected_text: String(raw.corrected_text ?? text),
    summary: {
      well_done: String(raw.summary?.well_done ?? ""),
      focus_on: Array.isArray(raw.summary?.focus_on) ? raw.summary.focus_on.slice(0, 3).map(String) : [],
      estimated_cefr: String(raw.summary?.estimated_cefr ?? ""),
      goal_note: String(raw.summary?.goal_note ?? ""),
      highlights: locateHighlights(text, raw.summary?.highlights, mistakes),
    },
    // Mistakes we can't find in the text are dropped rather than invented.
    mistakes: locateMistakes(text, mistakes).filter((m) => m.start >= 0),
  };
}

export class MissingKeyError extends Error {
  constructor() {
    super("GEMINI_API_KEY is not set");
  }
}

/** Find each praised quote in the text; drop ones we can't find or that overlap a mistake. */
function locateHighlights(text: string, raw: unknown, mistakes: Mistake[]): Highlight[] {
  if (!Array.isArray(raw)) return [];
  const located = locateMistakes(text, mistakes);
  const out: Highlight[] = [];
  for (const h of raw.slice(0, 3) as { text?: unknown; note?: unknown }[]) {
    if (typeof h?.text !== "string" || !h.text.trim()) continue;
    const start = text.indexOf(h.text);
    if (start < 0) continue;
    const end = start + h.text.length;
    if (located.some((m) => m.start >= 0 && m.start < end && m.end > start)) continue;
    if (out.some((o) => o.start < end && o.end > start)) continue;
    out.push({ text: h.text, note: String(h.note ?? ""), start, end });
  }
  return out;
}
