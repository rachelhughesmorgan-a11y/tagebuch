"use client";

import { useEffect, useState } from "react";
import { useSession } from "./AuthGate";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import styles from "./Journal.module.css";
import PartsView from "./PartsView";
import EmptyPlace from "./EmptyPlace";
import Icon from "./Icon";
import DeleteEntry from "./DeleteEntry";
import ShareEntry from "./ShareEntry";
import { dateFromKey, germanDayMonth, germanTime, germanWeekday, todayKey } from "@/lib/date";
import { deleteCorrections, deleteEntry, getEntry, listSavedEntries, saveEntry, type Entry } from "@/lib/db";
import { announceEntriesChanged } from "@/lib/events";
import { clearBackup } from "@/lib/localStore";
import { wordCount } from "@/lib/text";
import { correctedParts, cutPart, removePart, type CorrectedPart, type CorrectionRecord } from "@/lib/correction";

export default function EntryView() {
  const { date } = useParams<{ date: string }>();
  const [entry, setEntry] = useState<Entry | null | undefined>(undefined);
  const [dates, setDates] = useState<string[]>([]);
  const router = useRouter();
  const userId = useSession().user.id;

  useEffect(() => {
    setEntry(undefined);
    getEntry(date)
      .then(setEntry)
      .catch(() => setEntry(null));
  }, [date]);

  // Saved days, oldest first, for the previous / next arrows.
  useEffect(() => {
    listSavedEntries()
      .then((all) => setDates(all.filter((e) => e.text.trim()).map((e) => e.date).sort()))
      .catch(() => setDates([]));
  }, []);

  if (entry === undefined) return <div style={{ minHeight: "60vh" }} aria-busy="true" />;
  if (!entry || !entry.text.trim()) {
    return <EmptyPlace title="Kein Eintrag" line="Für diesen Tag gibt es keinen Eintrag." hint="There’s no entry for this day." />;
  }

  const day = dateFromKey(entry.date);
  const words = wordCount(entry.text);
  const check = [...entry.corrections].reverse().find((c) => c.version === "original") ?? null;
  const hasParts = correctedParts(entry.text, entry.corrections.filter((c) => c.version === "original")).parts.length > 0;
  const isToday = entry.date === todayKey();
  const kicker = `${germanWeekday(day)} · ${words} ${words === 1 ? "Wort" : "Wörter"}`;
  const prev = dates.filter((d) => d < entry.date).at(-1);
  const next = dates.find((d) => d > entry.date && d !== todayKey());
  const hrefFor = (d: string) => (d === todayKey() ? "/schreiben" : `/tagebuch/${d}`);

  const deletePart = async (part: CorrectedPart<CorrectionRecord>) => {
    const { text, keep, gone } = cutPart(entry.text, entry.corrections, part);
    const updated: Entry = { ...entry, text, corrections: keep, updatedAt: Date.now() };
    await saveEntry(userId, updated);
    await deleteCorrections(gone.filter((c) => c.id).map((c) => c.id!));
    setEntry(updated);
    announceEntriesChanged();
  };

  /** Cut one paragraph of the not-yet-corrected text; if nothing is left, the empty day goes too. */
  const deleteRest = async (start: number, end: number) => {
    const text = removePart(entry.text, start, end);
    if (!text.trim() && !entry.photos.length) {
      if (entry.id) await deleteEntry(entry.id);
      clearBackup(entry.date);
      announceEntriesChanged();
      router.push("/tagebuch");
      return;
    }
    const updated: Entry = { ...entry, text, updatedAt: Date.now() };
    await saveEntry(userId, updated);
    setEntry(updated);
    announceEntriesChanged();
  };

  return (
    <>
      <div className="topline">
        <Link href="/tagebuch" className="crumb">
          <Icon name="book" size={14} /> Alle Einträge
        </Link>
        {!hasParts && (
          <span className="right">
            {check
              ? `Korrigiert um ${germanTime(new Date(check.createdAt))}`
              : `Geschrieben um ${germanTime(new Date(entry.createdAt))}`}
          </span>
        )}
      </div>
      <article className={`page paper ${hasParts ? "wide" : ""}`}>
        <div className={styles.head}>
          <div className="heading">
            <p className="kicker">{kicker}</p>
            <div className="dayNav">
              <h1 className="display">{germanDayMonth(day)}</h1>
              {prev ? (
                <Link href={hrefFor(prev)} aria-label="Vorheriger Eintrag" title="Vorheriger Eintrag">
                  <Icon name="left" />
                </Link>
              ) : (
                <span aria-disabled="true">
                  <Icon name="left" />
                </span>
              )}
              {next ? (
                <Link href={hrefFor(next)} aria-label="Nächster Eintrag" title="Nächster Eintrag">
                  <Icon name="right" />
                </Link>
              ) : (
                <span aria-disabled="true">
                  <Icon name="right" />
                </span>
              )}
            </div>
            {entry.title && (
              <h2 className="dayTitle" lang="de">
                {entry.title}
              </h2>
            )}
          </div>
          <div className={styles.headActions}>
            {isToday && (
              <Link href="/schreiben" className="btn">
                <Icon name="pen" /> Bearbeiten
              </Link>
            )}
            {entry.id && <ShareEntry entryId={entry.id} />}
            {entry.id && <DeleteEntry id={entry.id} date={entry.date} onDeleted={() => router.push("/tagebuch")} />}
          </div>
        </div>

        <PartsView
          text={entry.text}
          records={entry.corrections}
          restNote={hasParts ? <p className={styles.quiet}>Noch nicht korrigiert</p> : undefined}
          onDeletePart={deletePart}
          onDeleteRest={deleteRest}
        />

        {entry.photos.length > 0 && (
          <div className={styles.photos}>
            {entry.photos.map((p) => (
              <figure key={p.id}>
                {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
                <img src={p.url} alt={p.caption || "Foto"} />
                {p.caption && <figcaption lang="de">{p.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}

      </article>
    </>
  );
}
