import { todayKey } from "./date";

function shift(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return todayKey(new Date(y, m - 1, d + days));
}

/**
 * Days in a row with an entry, counting back from today. If today has no
 * entry yet the streak still counts from yesterday (it isn't broken until
 * the day is over).
 */
export function currentStreak(dates: Set<string>, today = todayKey()): number {
  let day = dates.has(today) ? today : shift(today, -1);
  let n = 0;
  while (dates.has(day)) {
    n++;
    day = shift(day, -1);
  }
  return n;
}

export function longestStreak(dates: Set<string>): number {
  let best = 0;
  for (const d of dates) {
    if (dates.has(shift(d, -1))) continue; // not the start of a run
    let n = 0;
    let day = d;
    while (dates.has(day)) {
      n++;
      day = shift(day, 1);
    }
    best = Math.max(best, n);
  }
  return best;
}

export { shift as shiftDay };
