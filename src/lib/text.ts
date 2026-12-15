export function wordCount(text: string): number {
  const words = text.trim().match(/[\p{L}\p{N}'’-]+/gu);
  return words ? words.length : 0;
}

/** Typing `"` straight after one of these letters turns it into the umlaut. */
export const UMLAUT_SHORTCUTS: Record<string, string> = {
  a: "ä",
  o: "ö",
  u: "ü",
  A: "Ä",
  O: "Ö",
  U: "Ü",
  s: "ß",
};

/** Reverse lookup, so pressing `"` again undoes a conversion (ö → o"). */
export const UMLAUT_REVERSE: Record<string, string> = Object.fromEntries(
  Object.entries(UMLAUT_SHORTCUTS).map(([k, v]) => [v, k]),
);

export const UMLAUT_BUTTONS = ["ä", "ö", "ü", "ß", "Ä", "Ö", "Ü"];

export type MoodValue = 1 | 2 | 3 | 4 | 5;

export const MOODS: { value: MoodValue; emoji: string; de: string; en: string; color: string }[] = [
  { value: 5, emoji: "😄", de: "Super", en: "great", color: "#c2673e" },
  { value: 4, emoji: "🙂", de: "Gut", en: "good", color: "#8fa08a" },
  { value: 3, emoji: "😐", de: "Geht so", en: "okay", color: "#d9b27c" },
  { value: 2, emoji: "😕", de: "Nicht so gut", en: "not great", color: "#a8a29a" },
  { value: 1, emoji: "😞", de: "Schlecht", en: "bad", color: "#7d6e8f" },
];

/** First few words of an entry, for lists. */
export function entryTitle(text: string, words = 5): string {
  const w = text.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "";
  const t = w.slice(0, words).join(" ").replace(/[.,;:!?]+$/, "");
  return w.length > words ? `${t}…` : t;
}

/** The title you gave the day, or else its first few words. */
export function dayTitle(e: { title?: string; text: string }, words = 5): string {
  return e.title?.trim() || entryTitle(e.text, words);
}

/** Notion colours used as day tags, a different one for each day. */
const TAG_COLOURS = ["yellow", "pink", "blue", "green", "purple", "orange", "red", "brown"] as const;

/** A day's tag colour: light background and matching text, like a Notion tag. */
export function tagFor(dateKey: string): { background: string; color: string } {
  const [y, m, d] = dateKey.split("-").map(Number);
  const c = TAG_COLOURS[(y * 372 + m * 31 + d) % TAG_COLOURS.length];
  return { background: `var(--n-${c}-l)`, color: `var(--n-${c})` };
}
