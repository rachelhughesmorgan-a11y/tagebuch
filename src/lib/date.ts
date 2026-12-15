/** Local calendar date as YYYY-MM-DD (one entry per day is keyed by this). */
export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** e.g. "Mittwoch, 2. Dezember 2026" */
export function germanLongDate(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** e.g. "18:42" */
export function germanTime(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Parse a YYYY-MM-DD key as a local date. */
export function dateFromKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** e.g. "Dezember 2026" */
export function germanMonth(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" }).format(date);
}

/** e.g. "Mi" */
export function germanWeekdayShort(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", { weekday: "short" }).format(date).replace(".", "");
}

/** e.g. "3. Dezember" */
export function germanDayMonth(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long" }).format(date);
}

/** e.g. "Donnerstag" */
export function germanWeekday(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", { weekday: "long" }).format(date);
}

/** Guten Morgen / Tag / Abend, by the laptop's clock. */
export function greeting(date: Date): string {
  const h = date.getHours();
  return h < 11 ? "Guten Morgen" : h < 18 ? "Guten Tag" : "Guten Abend";
}
