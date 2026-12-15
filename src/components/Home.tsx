"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./Home.module.css";
import { useSession } from "./AuthGate";
import TodayEditor from "./TodayEditor";
import Icon from "./Icon";
import { getEntry, type Entry } from "@/lib/db";
import { onEntriesChanged } from "@/lib/events";
import { dismissNudge, listNudges, type Nudge } from "@/lib/friends";
import { germanDayMonth, germanWeekday, todayKey } from "@/lib/date";
import { promptsFor, setNewPart, setLiveText, setPrefetched, setStarter } from "@/lib/prompts";
import { dayTitle, wordCount } from "@/lib/text";

type Today = { text: string; title: string; words: number; corrected: boolean; mistakes: number };

/**
 * Start: an open book. The left page says hello and offers a few ideas.
 * The right page is always a blank page you can write on straight away; the first
 * letter closes the left page and carries you into the writing page.
 */
export default function Home() {
  const userId = useSession().user.id;
  const [now, setNow] = useState<Date | null>(null);
  const [today, setToday] = useState<Today | null>(null);
  const [shuffle, setShuffle] = useState(0);
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [draft, setDraft] = useState("");
  const [writing, setWriting] = useState<null | "open" | "closing">(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const spread = useRef<HTMLDivElement>(null);
  const entry = useRef<Entry | null>(null);
  const opening = useRef(false);
  const reload = useRef<() => void>(() => {});

  useEffect(() => {
    const d = new Date();
    setNow(d);
    const key = todayKey(d);
    let alive = true;
    const load = () =>
      getEntry(key)
        .then((e) => {
          if (!alive) return;
          entry.current = e;
          setToday({
            text: e?.text ?? "",
            title: e ? dayTitle(e) : "",
            mistakes: (e?.corrections ?? [])
              .filter((c) => c.version === "original")
              .reduce((n, c) => n + c.result.mistakes.filter((m) => m.category !== "style").length, 0),
            words: e ? wordCount(e.text) : 0,
            corrected: !!e?.corrections.some((c) => c.version === "original"),
          });
        })
        .catch(() => alive && setToday({ text: "", title: "", words: 0, corrected: false, mistakes: 0 }));
    reload.current = load;
    load();
    const off = onEntriesChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, [userId]);

  useEffect(() => {
    listNudges().then(setNudges).catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (today && !writing) area.current?.focus();
  }, [today, writing]);

  if (!now || !today) return <div style={{ minHeight: "60vh" }} aria-busy="true" />;

  const key = todayKey(now);
  const started = today.words > 0;
  const ideas = promptsFor(new Date(now.getTime() + shuffle * 86_400_000), 3);

  /**
   * The writing page fades in on top of this page (nothing loads, nothing is replaced), and
   * fades out again to reveal it. This page stays as it is underneath.
   */
  const open = (words: string) => {
    if (opening.current) return;
    opening.current = true;
    setStarter(words);
    if (today.corrected) setNewPart();
    setPrefetched(key, entry.current);
    spread.current?.setAttribute("data-opening", "true");
    setLiveText(() => area.current?.value ?? "");
    setWriting("open");
  };

  const leave = () => {
    setLiveText(null);
    reload.current();
    setWriting("closing");
    setTimeout(() => {
      opening.current = false;
      spread.current?.removeAttribute("data-opening");
      setDraft("");
      setWriting(null);
    }, 420);
  };

  const onType = (v: string) => {
    setDraft(v);
    if (!opening.current && v.trim()) open(v);
  };

  const pick = (start: string) => {
    setDraft(start + " ");
    open(start + " ");
  };

  const date = `${germanWeekday(now)}, ${germanDayMonth(now)}`;

  return (
    <>
    <div className={styles.wrap}>
      <div className={styles.spread} ref={spread} data-start-ready>
        <section className={styles.pgL}>
          {!started &&
            nudges.slice(0, 1).map((n) => (
              <div key={n.id} className={styles.nudge}>
                <span>
                  <b>{n.fromName}</b> hat dich angestupst
                  <small lang="de">{n.message}</small>
                </span>
                <button
                  aria-label="Schließen"
                  onClick={() => {
                    setNudges((cur) => cur.filter((x) => x.id !== n.id));
                    void dismissNudge(n.id).catch(() => {});
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          <p className={styles.eyebrow}>
            {date}
          </p>

          {!started ? (
            <>
              <h1 className={styles.q}>
                Was ist <Pen>heute</Pen> passiert?
              </h1>
              <p className={styles.sub}>Ein paar Sätze reichen. Fehler sind okay, dafür gibt es die Korrektur.</p>
            </>
          ) : (
            <>
              <h1 className={`${styles.q} ${styles.qSmall}`}>
                Schön, dass du <Pen>heute</Pen> geschrieben hast.
              </h1>
              <div className={styles.card}>
                <Link href="/schreiben" className={styles.read} aria-label="Eintrag öffnen">
                  <div className={styles.readHead}>
                    {today.title ? <h2>{today.title}</h2> : <span />}
                    <span className={styles.openIcon} aria-hidden>
                      <Icon name="open" size={18} />
                    </span>
                  </div>
                  <span className={styles.stats}>
                    {today.words} Wörter
                    {today.corrected ? ` · ${today.mistakes} ${today.mistakes === 1 ? "Korrektur" : "Korrekturen"}` : ""}
                  </span>
                  <span className={styles.preview} lang="de">
                    {today.text}
                  </span>
                </Link>
                {!today.corrected && (
                  <div className={styles.actions}>
                    <Link href="/schreiben" className={styles.cta}>
                      Korrigieren
                    </Link>
                  </div>
                )}
              </div>
            </>
          )}

          <div className={styles.slip}>
            <button className={styles.slipMain} onClick={() => pick(ideas[0].start)}>
              <span className={styles.label}>{started ? "Noch etwas erzählen?" : "Kein Einfall?"}</span>
              <span className={styles.de} lang="de">
                {ideas[0].q}
              </span>
              <span className={styles.en}>{ideas[0].en}</span>
            </button>
            <button className={styles.again} onClick={() => setShuffle((n) => n + 1)} aria-label="Andere Idee" title="Andere Idee">
              ↻
            </button>
          </div>
        </section>

        <section className={styles.pgR} onClick={() => area.current?.focus()}>
          <textarea
            ref={area}
            className={styles.write}
            lang="de"
            value={draft}
            onChange={(e) => onType(e.target.value)}
            placeholder={started ? "Und dann …" : "Schreib einfach los"}
            aria-label={started ? "Noch etwas schreiben" : "Heute schreiben"}
            spellCheck={false}
          />
          <div className={styles.meta}>
            <span>
              {wordCount(draft)} Wörter
            </span>
          </div>
        </section>
      </div>
    </div>
    {writing && (
      <div className={`${styles.overlay} ${writing === "closing" ? styles.out : ""}`}>
        <div className="main focus">
          <TodayEditor onExit={leave} />
        </div>
      </div>
    )}
    </>
  );
}

function Pen({ children }: { children: React.ReactNode }) {
  return (
    <u>
      {children}
      <svg aria-hidden viewBox="0 0 300 20" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <path d="M4 12C60 5 120 15 180 8S270 11 296 5" />
      </svg>
    </u>
  );
}
