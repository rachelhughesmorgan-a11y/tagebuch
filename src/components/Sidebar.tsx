"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Sidebar.module.css";
import Icon from "./Icon";
import { useSession } from "./AuthGate";
import { supabase } from "@/lib/supabase";
import { listSavedEntries, type EntrySummary } from "@/lib/db";
import { onEntriesChanged } from "@/lib/events";
import { listFriends, onFriendsChanged } from "@/lib/friends";
import { listNotes, onWallChanged, type WallNote } from "@/lib/wall";
import { setNewPart } from "@/lib/prompts";
import { currentStreak, shiftDay } from "@/lib/streak";
import { dateFromKey, germanWeekdayShort, todayKey } from "@/lib/date";
import { dayTitle } from "@/lib/text";

type Data = { entries: EntrySummary[]; today: string; notes: WallNote[] | null } | null;

/** The left-hand navigation: start, write, progress, Kalender, Ideenwand, streak and account. */
export default function Sidebar() {
  const [data, setData] = useState<Data>(null);
  const [requests, setRequests] = useState(0);

  useEffect(() => {
    const load = () =>
      listFriends()
        .then((f) => setRequests(f.filter((x) => x.status === "pending" && x.incoming).length))
        .catch(() => setRequests(0));
    load();
    return onFriendsChanged(load);
  }, []);

  useEffect(() => {
    const load = () =>
      listSavedEntries()
        .then((all) => setData((d) => ({ entries: all.filter((e) => e.text.trim()), today: todayKey(), notes: d?.notes ?? null })))
        .catch(() => setData((d) => d ?? { entries: [], today: todayKey(), notes: null }));
    const loadNotes = () =>
      listNotes()
        .then((n) => setData((d) => (d ? { ...d, notes: n } : d)))
        .catch(() => {});
    load().then(loadNotes);
    const offEntries = onEntriesChanged(load);
    const offWall = onWallChanged(loadNotes);
    return () => {
      offEntries();
      offWall();
    };
  }, []);

  return (
    <Suspense fallback={<Body data={data} path={null} requests={requests} />}>
      <ActiveBody data={data} requests={requests} />
    </Suspense>
  );
}

function ActiveBody({ data, requests }: { data: Data; requests: number }) {
  return <Body data={data} path={usePathname()} requests={requests} />;
}

function Body({ data, path, requests }: { data: Data; path: string | null; requests: number }) {
  const written = new Set(data?.entries.map((e) => e.date) ?? []);
  const todayStr = data?.today ?? todayKey();
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(todayStr, i - 6));
  const todayEntry = data?.entries.find((e) => e.date === todayStr);
  const corrected = todayEntry?.mistakeCount != null;
  const streak = data ? currentStreak(new Set(data.entries.map((e) => e.date))) : 0;

  return (
    <aside className={styles.side} aria-label="Navigation">
      <Link href="/" className={styles.brand} aria-label="Startseite">
        <b>Tagebuch</b>
      </Link>

      <Link
        href="/schreiben"
        className={styles.write}
        onClick={() => {
          // Already corrected today: "Mehr schreiben" opens a clear new page, the corrected parts folded away.
          if (corrected) setNewPart();
        }}
      >
        <Icon name="pen" /> {todayEntry ? "Mehr schreiben" : "Heute schreiben"}
      </Link>

      <div className={styles.label}>Überblick</div>
      <nav className={styles.nav}>
        <Link href="/" aria-current={path === "/" ? "page" : undefined}>
          <Icon name="home" /> Start
        </Link>
        <Link href="/tagebuch" aria-current={path === "/tagebuch" ? "page" : undefined}>
          <Icon name="calendar" /> Kalender
        </Link>
      </nav>

      {data && data.entries.length > 0 && (
        <ul className={styles.list} aria-label="Neueste Einträge">
          {data.entries.slice(0, 3).map((e) => {
            const isToday = e.date === todayStr;
            const d = dateFromKey(e.date);
            return (
              <li key={e.id}>
                <Link
                  href={`/tagebuch/${e.date}`}
                  className={styles.entry}
                  aria-current={path === `/tagebuch/${e.date}` ? "page" : undefined}
                  data-today={isToday}
                >
                  <span className={styles.day}>{isToday ? "Heute" : `${germanWeekdayShort(d)} ${d.getDate()}`}</span>
                  <span className={styles.title}>{dayTitle(e)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <nav className={styles.nav}>
        <Link href="/fortschritt" aria-current={path === "/fortschritt" ? "page" : undefined}>
          <Icon name="chart" /> Fortschritt
        </Link>
        <Link href="/ideenwand" aria-current={path === "/ideenwand" ? "page" : undefined}>
          <Icon name="note" /> Ideenwand
          {data?.notes?.length ? <span className={styles.count}>{data.notes.length}</span> : null}
        </Link>
        <Link href="/freunde" aria-current={path?.startsWith("/freunde") ? "page" : undefined}>
          <Icon name="users" /> Freunde
          {requests ? <span className={styles.count}>{requests}</span> : null}
        </Link>
      </nav>

      <div className={styles.foot}>
        <div className={styles.streak}>
          <span>
            <b>
              {streak} {streak === 1 ? "Tag" : "Tage"}
            </b>{" "}
            in Folge
          </span>
          <div className={styles.week} aria-label="Die letzten 7 Tage">
            {week.map((d) => (
              <span key={d} data-on={written.has(d)} data-today={d === todayStr} title={d}>
                {germanWeekdayShort(dateFromKey(d)).charAt(0)}
              </span>
            ))}
          </div>
        </div>
        <Account />
      </div>
    </aside>
  );
}

function Account() {
  const email = useSession().user.email ?? "";
  return (
    <div className={styles.account}>
      <span className={styles.avatar}>{(email[0] ?? "?").toUpperCase()}</span>
      <span className={styles.email} title={email}>
        {email}
      </span>
      <button className={styles.logout} onClick={() => supabase().auth.signOut()} aria-label="Abmelden" title="Abmelden">
        <Icon name="logout" />
      </button>
    </div>
  );
}
