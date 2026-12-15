"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import styles from "./Journal.module.css";
import PartsView from "./PartsView";
import EmptyPlace from "./EmptyPlace";
import Icon from "./Icon";
import { listFeed, type SharedEntry } from "@/lib/friends";
import { correctedParts } from "@/lib/correction";
import { dateFromKey, germanDayMonth, germanWeekday } from "@/lib/date";
import { wordCount } from "@/lib/text";

/** One entry a friend shared with you: read only, with its corrections. */
export default function FriendEntry() {
  const { id } = useParams<{ id: string }>();
  const [entry, setEntry] = useState<SharedEntry | null | undefined>(undefined);

  useEffect(() => {
    listFeed()
      .then((all) => setEntry(all.find((e) => e.entryId === id) ?? null))
      .catch(() => setEntry(null));
  }, [id]);

  if (entry === undefined) return <div style={{ minHeight: "60vh" }} aria-busy="true" />;
  if (!entry) {
    return <EmptyPlace title="Nicht gefunden" line="Diesen Eintrag kannst du nicht (mehr) sehen." hint="This entry isn’t shared with you (any more)." />;
  }

  const day = dateFromKey(entry.date);
  const words = wordCount(entry.text);
  const records = entry.corrections;
  const hasParts = correctedParts(entry.text, records.filter((c) => c.version === "original")).parts.length > 0;

  return (
    <>
      <div className="topline">
        <Link href="/freunde" className="crumb">
          <Icon name="users" size={14} /> Freunde
        </Link>
        <span className="right">Von einem Freund, nur lesen</span>
      </div>
      <article className={`page paper ${hasParts ? "wide" : ""}`}>
        <div className={styles.head}>
          <div className="heading">
            <p className="kicker">
              {entry.ownerName} · {germanWeekday(day)} · {words} {words === 1 ? "Wort" : "Wörter"}
            </p>
            <h1 className="display">{germanDayMonth(day)}</h1>
            {entry.title && (
              <h2 className="dayTitle" lang="de">
                {entry.title}
              </h2>
            )}
          </div>
        </div>
        <PartsView
          text={entry.text}
          records={records}
          restNote={hasParts ? <p className={styles.quiet}>Noch nicht korrigiert</p> : undefined}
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
