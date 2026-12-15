// Writing ideas. Each question comes with opening words that answer it, so
// you can start with those and just keep going.
export type Prompt = { q: string; start: string; en: string };

export const PROMPTS: Prompt[] = [
  { q: "Was hat dich heute überrascht?", start: "Heute hat mich überrascht, dass", en: "What surprised you today?" },
  { q: "Was war der schönste Moment des Tages?", start: "Der schönste Moment heute war, als", en: "What was the best moment of the day?" },
  { q: "Mit wem hast du heute gesprochen, und worüber?", start: "Heute habe ich mit", en: "Who did you talk to today, and about what?" },
  { q: "Worüber hast du dich heute geärgert?", start: "Geärgert habe ich mich heute über", en: "What annoyed you today?" },
  { q: "Was hast du heute gelernt, über dich oder die Welt?", start: "Heute habe ich gelernt, dass", en: "What did you learn today, about yourself or the world?" },
  { q: "Was beschäftigt dich gerade?", start: "Gerade beschäftigt mich", en: "What's on your mind right now?" },
  { q: "Worauf freust du dich, und warum?", start: "Ich freue mich auf", en: "What are you looking forward to, and why?" },
  { q: "Was würdest du an heute ändern, wenn du könntest?", start: "Wenn ich könnte, würde ich", en: "What would you change about today, if you could?" },
  { q: "Beschreib einen Ort, an dem du heute warst.", start: "Heute war ich", en: "Describe a place you were at today." },
  { q: "Was hast du heute gegessen, und mit wem?", start: "Zum Essen gab es heute", en: "What did you eat today, and with whom?" },
  { q: "Wenn heute ein Film wäre, wie hieße er?", start: "Wenn heute ein Film wäre, hieße er", en: "If today were a film, what would it be called?" },
  { q: "Was möchtest du morgen anders machen?", start: "Morgen möchte ich", en: "What do you want to do differently tomorrow?" },
];

/** A different set of questions each day, the same all day. */
export function promptsFor(date: Date, count = 3): Prompt[] {
  const n = Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
  return Array.from({ length: count }, (_, i) => PROMPTS[(n * count + i) % PROMPTS.length]);
}

/** Short openings for the empty page: one click and you're writing. */
export const STARTERS = ["Heute habe ich", "Mich hat überrascht, dass", "Gerade beschäftigt mich"];

// ── Handing a choice from the home page to the writing page ──
const STARTER_KEY = "tagebuch:starter";
const NOTE_KEY = "tagebuch:note";

/** The writing page puts this at the start of an empty entry. */
export function setStarter(words: string) {
  try {
    sessionStorage.setItem(STARTER_KEY, words);
  } catch {
    // ignore
  }
}

export function takeStarter(): string | null {
  try {
    const v = sessionStorage.getItem(STARTER_KEY);
    sessionStorage.removeItem(STARTER_KEY);
    return v;
  } catch {
    return null;
  }
}

/** "Noch etwas schreiben": open the writing page on a new part, with the corrected parts folded beneath. */
const NEW_PART_KEY = "tagebuch:new-part";

export function setNewPart() {
  try {
    sessionStorage.setItem(NEW_PART_KEY, "1");
  } catch {
    // ignore
  }
}

export function takeNewPart(): boolean {
  try {
    const v = sessionStorage.getItem(NEW_PART_KEY);
    sessionStorage.removeItem(NEW_PART_KEY);
    return v === "1";
  } catch {
    return false;
  }
}

/** A note from the Ideenwand you want to write about today (shown above the text). */
export function setNoteFocus(text: string | null) {
  try {
    if (text) sessionStorage.setItem(NOTE_KEY, text);
    else sessionStorage.removeItem(NOTE_KEY);
  } catch {
    // ignore
  }
}

export function getNoteFocus(): string | null {
  try {
    return sessionStorage.getItem(NOTE_KEY);
  } catch {
    return null;
  }
}

/**
 * The home page already loaded today's entry; the writing page picks it up from here
 * so it can show its first frame at once instead of waiting for the server.
 */
import type { Entry } from "./db";

let prefetched: { date: string; entry: Entry | null; at: number } | null = null;

export function setPrefetched(date: string, entry: Entry | null) {
  prefetched = { date, entry, at: Date.now() };
}

export function takePrefetched(date: string): { entry: Entry | null } | undefined {
  const p = prefetched;
  prefetched = null;
  return p && p.date === date && Date.now() - p.at < 30_000 ? { entry: p.entry } : undefined;
}

/** What is in the home page's box right now, so letters typed while the writing page opens are not lost. */
let liveText: (() => string) | null = null;

export function setLiveText(read: (() => string) | null) {
  liveText = read;
}

export function readLiveText(): string {
  return liveText?.() ?? "";
}
