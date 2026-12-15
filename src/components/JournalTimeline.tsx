"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./Journal.module.css";
import EmptyPlace from "./EmptyPlace";
import Icon from "./Icon";
import { dateFromKey, germanMonth, germanWeekdayShort, todayKey } from "@/lib/date";
import { listSavedEntries, type EntrySummary } from "@/lib/db";
import { onEntriesChanged } from "@/lib/events";
import { dayTitle } from "@/lib/text";

const WEEKDAYS = ["MO", "DI", "MI", "DO", "FR", "SA", "SO"];

/** "Alle Einträge": a month calendar (or a list) of everything in the Tagebuch. */
export default function JournalTimeline() {
  const [entries, setEntries] = useState<EntrySummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(() => {
    const load = () =>
      listSavedEntries()
        .then((all) => setEntries(all.filter((e) => e.text.trim())))
        .catch(() => setFailed(true));
    load();
    return onEntriesChanged(load);
  }, []);

  if (failed) {
    return (
      <EmptyPlace title="Tagebuch" line="Das Tagebuch konnte nicht geladen werden." hint="Couldn’t load your journal. Check your internet connection and reload." />
    );
  }
  if (entries === null) return <div style={{ minHeight: "60vh" }} aria-busy="true" />;
  if (entries.length === 0) {
    return (
      <EmptyPlace
        title="Alle Einträge"
        line="Noch keine Einträge. Schreib heute deinen ersten!"
        hint="Press “Im Tagebuch speichern” on today’s page and your entry will appear here."
      />
    );
  }

  const photos = entries.filter((e) => e.thumbUrl).length;
  const byDate = new Map(entries.map((e) => [e.date, e]));
  const today = todayKey();

  return (
    <>
      <div className="topline">
        <Icon name="calendar" size={14} /> Tagebuch / Kalender
      </div>
      <div className={`page wide ${styles.sheet}`}>
        <div className={styles.head}>
          <div className="heading">
            <p className="kicker">
              {entries.length} {entries.length === 1 ? "Eintrag" : "Einträge"}
              {photos > 0 && ` · ${photos} mit Fotos`}
            </p>
            <h1 className="display">
              {view === "calendar" ? germanMonth(month).replace(/ \d{4}$/, "") : "Alle Einträge"}
            </h1>
          </div>
          <div className={styles.headActions}>
            <div className="seg" role="group" aria-label="Ansicht">
              <button aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>
                Kalender
              </button>
              <button aria-pressed={view === "list"} onClick={() => setView("list")}>
                Liste
              </button>
            </div>
            {view === "calendar" && (
              <>
                <button
                  className={`btn ${styles.iconBtn}`}
                  aria-label="Vorheriger Monat"
                  onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                >
                  <Icon name="left" />
                </button>
                <button
                  className={`btn ${styles.iconBtn}`}
                  aria-label="Nächster Monat"
                  onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                >
                  <Icon name="right" />
                </button>
              </>
            )}
          </div>
        </div>

        {view === "calendar" ? (
          <Calendar month={month} byDate={byDate} today={today} />
        ) : (
          <List entries={entries} today={today} />
        )}
      </div>
    </>
  );
}

function Calendar({ month, byDate, today }: { month: Date; byDate: Map<string, EntrySummary>; today: string }) {
  const y = month.getFullYear();
  const m = month.getMonth();
  const offset = (month.getDay() + 6) % 7; // Monday first
  const days = new Date(y, m + 1, 0).getDate();
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < offset; i++) cells.push(<div key={`b${i}`} />);
  for (let d = 1; d <= days; d++) {
    const key = todayKey(new Date(y, m, d));
    const e = byDate.get(key);
    const isToday = key === today;
    if (!e) {
      cells.push(
        <div key={key} className={styles.cellEmpty} data-today={isToday}>
          {d}
        </div>,
      );
      continue;
    }
    cells.push(
      <Link
        key={key}
        href={isToday ? "/schreiben" : `/tagebuch/${key}`}
        className={styles.cell}
        data-photo={!!e.thumbUrl}
        data-today={isToday}
        style={e.thumbUrl ? { backgroundImage: `linear-gradient(180deg, rgba(30,27,25,0.35), rgba(30,27,25,0) 45%, rgba(30,27,25,0.55)), url("${e.thumbUrl}")` } : { background: `var(--wash-${(d % 3) + 1})` }}
      >
        <span className={styles.cellDay}>
          {d}
        </span>
        <span className={styles.cellText} lang="de">
          {dayTitle(e, 4)}
        </span>
      </Link>,
    );
  }
  return (
    <div className={styles.calendar}>
      {WEEKDAYS.map((w) => (
        <div key={w} className={styles.weekday}>
          {w}
        </div>
      ))}
      {cells}
    </div>
  );
}

function List({ entries, today }: { entries: EntrySummary[]; today: string }) {
  const months: { label: string; items: EntrySummary[] }[] = [];
  for (const e of entries) {
    const label = germanMonth(dateFromKey(e.date));
    if (months.at(-1)?.label !== label) months.push({ label, items: [] });
    months.at(-1)!.items.push(e);
  }
  return (
    <div className={styles.listWrap}>
      {months.map((m) => (
        <section key={m.label}>
          <h2 className={styles.monthLabel}>{m.label}</h2>
          <ol className={styles.list}>
            {m.items.map((e) => {
              const date = dateFromKey(e.date);
                        return (
                <li key={e.date}>
                  <Link href={e.date === today ? "/schreiben" : `/tagebuch/${e.date}`} className={styles.row}>
                    <div className={styles.dateBlock}>
                      <span>{germanWeekdayShort(date).toUpperCase()}</span>
                      <b>{date.getDate()}</b>
                    </div>
                    <div className={styles.body}>
                      <p className={styles.meta}>
                        {e.date === today && <span className={styles.todayTag}>Heute</span>}
                        <span>{e.wordCount} Wörter</span>
                        {e.mistakeCount !== null && <span>{e.mistakeCount} Fehler</span>}
                      </p>
                      {e.title && (
                        <h3 className={styles.rowTitle} lang="de">
                          {e.title}
                        </h3>
                      )}
                      <p className={styles.preview} lang="de">
                        {e.text}
                      </p>
                    </div>
                    {e.thumbUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
                      <img className={styles.thumb} src={e.thumbUrl} alt="" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
