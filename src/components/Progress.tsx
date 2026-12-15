"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./Progress.module.css";
import EmptyPlace from "./EmptyPlace";
import Icon from "./Icon";
import ErrorGraph from "./ErrorGraph";
import { getLevel, getProgressData, setLevel as saveLevel, type ProgressData } from "@/lib/db";
import { useSession } from "./AuthGate";
import { CATEGORY_LABELS, LEVELS, type Category, type Level } from "@/lib/correction";
import { currentStreak, longestStreak, shiftDay } from "@/lib/streak";
import { dateFromKey, todayKey } from "@/lib/date";
import { onEntriesChanged } from "@/lib/events";

const fmt = (n: number, digits = 1) => n.toFixed(digits).replace(".", ",");
const shortDate = (key: string) =>
  new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" }).format(dateFromKey(key));

export default function Progress() {
  const [data, setData] = useState<ProgressData | null>(null);
  const [failed, setFailed] = useState(false);
  const [target, setTarget] = useState<Level | null>(null);
  const [levelOpen, setLevelOpen] = useState(false);
  const levelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!levelOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !levelRef.current?.contains(e.target as Node)) setLevelOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [levelOpen]);
  const userId = useSession().user.id;

  useEffect(() => {
    getLevel(userId).then(setTarget).catch(() => {});
  }, [userId]);

  useEffect(() => {
    const load = () => getProgressData().then(setData).catch(() => setFailed(true));
    load();
    return onEntriesChanged(load);
  }, []);

  if (failed) {
    return <EmptyPlace title="Fortschritt" line="Konnte nicht geladen werden." hint="Couldn’t load your progress. Check your internet connection and reload." />;
  }
  if (!data) return <div style={{ minHeight: "60vh" }} aria-busy="true" />;
  if (data.entries.length === 0) {
    return (
      <EmptyPlace
        title="Fortschritt"
        line="Schreib ein paar Tage, dann siehst du hier, wie dein Deutsch wächst."
        hint="Streaks, mistakes per 100 words and your most common mistakes will show up here."
      />
    );
  }

  const today = todayKey();
  const dates = new Set(data.entries.map((e) => e.date));
  const streak = currentStreak(dates, today);
  const longest = longestStreak(dates);
  const words = data.entries.reduce((s, e) => s + e.wordCount, 0);
  const photos = data.entries.reduce((s, e) => s + e.photoCount, 0);

  // Mistakes per 100 words for each corrected day.
  const rates = data.checks
    .filter((c) => c.words > 0)
    .map((c) => ({ date: c.date, rate: (c.mistakes.length / c.words) * 100 }));
  const avg = (xs: { rate: number }[]) => xs.reduce((s, x) => s + x.rate, 0) / xs.length;
  const recent = rates.slice(-5);
  const early = rates.slice(0, Math.min(5, Math.max(1, rates.length - 5)));
  const nowRate = recent.length ? avg(recent) : null;
  const change = rates.length >= 4 && nowRate !== null ? (nowRate - avg(early)) / avg(early) : null;
  const level = [...data.checks].reverse().find((c) => c.cefr)?.cefr ?? null;

  // Most common mistakes over the last 30 days.
  const since = shiftDay(today, -30);
  const counts = new Map<string, { n: number; example: { original: string; correction: string } }>();
  for (const c of data.checks) {
    if (c.date < since) continue;
    for (const m of c.mistakes) {
      const cur = counts.get(m.category);
      counts.set(m.category, { n: (cur?.n ?? 0) + 1, example: m });
    }
  }
  const common = [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5);
  const top = common[0]?.[1].n ?? 1;

  return (
    <>
      <div className="topline">
        <Icon name="chart" size={14} /> Tagebuch / Fortschritt
      </div>
      <div className={`page wide ${styles.sheet}`}>
        <div className="heading">
          <p className="kicker">
            Seit {shortDate(data.entries[0].date)} · {data.entries.length}{" "}
            {data.entries.length === 1 ? "Eintrag" : "Einträge"}
          </p>
          <h1 className="display">Fortschritt</h1>
        </div>

        <div className={styles.tiles}>
          <div className="card">
            <small>Serie</small>
            <b className={styles.accent}>
              {streak} {streak === 1 ? "Tag" : "Tage"}
            </b>
            <span>Längste: {longest} {longest === 1 ? "Tag" : "Tage"}</span>
          </div>
          <div className="card">
            <small>Ziel</small>
            <b className={styles.levelWrap} ref={levelRef}>
              <button
                type="button"
                className={styles.levelPick}
                aria-haspopup="listbox"
                aria-expanded={levelOpen}
                aria-label="Zielniveau ändern"
                onClick={() => setLevelOpen((o) => !o)}
              >
                {target ?? "–"}
              </button>
              {levelOpen && (
                <ul className={styles.levelMenu} role="listbox" aria-label="Zielniveau">
                  {LEVELS.map((l) => (
                    <li key={l} role="option" aria-selected={l === target}>
                      <button
                        type="button"
                        onClick={() => {
                          setTarget(l);
                          setLevelOpen(false);
                          void saveLevel(userId, l);
                        }}
                      >
                        {l}
                        {l === target && <Icon name="check" size={13} stroke={2.4} />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </b>
            <span>
              Korrekturen halten dich an dieses Niveau
              {level && <em className={styles.faint}> · zuletzt ≈ {level}</em>}
            </span>
          </div>
          <div className="card">
            <small>Fehler pro 100 Wörter</small>
            <b>{nowRate === null ? "–" : fmt(nowRate)}</b>
            <span>
              {change === null ? (
                "letzte 5 Korrekturen"
              ) : change <= 0 ? (
                <>
                  <em className={styles.good}>↓ {Math.round(-change * 100)} %</em> seit dem Anfang
                </>
              ) : (
                <>
                  <em className={styles.bad}>↑ {Math.round(change * 100)} %</em> seit dem Anfang
                </>
              )}
            </span>
          </div>
          <div className="card">
            <small>Wörter geschrieben</small>
            <b>{words.toLocaleString("de-DE")}</b>
            <span>
              ø {Math.round(words / data.entries.length)} pro Eintrag
              {photos > 0 && ` · ${photos} Fotos`}
            </span>
          </div>
        </div>

        <div className={styles.row}>
          <section className="card">
            <h2>Weniger Fehler</h2>
            <p className={styles.sub}>Fehler pro 100 Wörter, für jeden korrigierten Eintrag</p>
            <ErrorGraph points={rates.slice(-12).map((r) => ({ label: shortDate(r.date), value: r.rate }))} wide />
          </section>
          <section className="card">
            <h2>Schreibtage</h2>
            <p className={styles.sub}>Letzte 5 Wochen</p>
            <Days dates={dates} today={today} />
          </section>
        </div>

        <section className="card">
          <h2>Deine häufigsten Fehler</h2>
          <p className={styles.sub}>Letzte 30 Tage</p>
          {common.length === 0 ? (
            <p className={styles.sub} style={{ padding: "1rem 0 0" }}>
              Noch keine Korrekturen in den letzten 30 Tagen.
            </p>
          ) : (
            <ol className={styles.common}>
              {common.map(([cat, { n, example }]) => {
                const label = CATEGORY_LABELS[cat as Category] ?? { de: cat, en: "" };
                return (
                  <li key={cat}>
                    <div className={styles.commonText}>
                      <b>{label.de}</b> <span>· {label.en}</span>
                      <div className={styles.example} lang="de">
                        z. B. <s>{example.original}</s> → {example.correction}
                      </div>
                    </div>
                    <div className={styles.meter} aria-hidden>
                      <i style={{ width: `${(n / top) * 100}%` }} />
                    </div>
                    <b className={styles.n}>{n}×</b>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

function Days({ dates, today }: { dates: Set<string>; today: string }) {
  // Five full weeks, Monday first, ending with the current week.
  const t = dateFromKey(today);
  const mondayOffset = (t.getDay() + 6) % 7;
  const start = shiftDay(today, -mondayOffset - 28);
  const cells = Array.from({ length: 35 }, (_, i) => shiftDay(start, i));
  const written = cells.filter((d) => d <= today && dates.has(d)).length;
  const past = cells.filter((d) => d <= today).length;
  return (
    <>
      <div className={styles.days}>
        {["M", "D", "M", "D", "F", "S", "S"].map((d, i) => (
          <span key={i} className={styles.dayHead}>
            {d}
          </span>
        ))}
        {cells.map((d) => (
          <span
            key={d}
            className={styles.day}
            data-on={dates.has(d)}
            data-future={d > today}
            data-today={d === today}
            title={shortDate(d)}
          />
        ))}
      </div>
      <p className={styles.sub} style={{ marginTop: "0.75rem" }}>
        {written} von {past} Tagen
      </p>
    </>
  );
}
