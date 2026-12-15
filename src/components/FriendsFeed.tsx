"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import styles from "./Friends.module.css";
import Icon from "./Icon";
import { useSession } from "./AuthGate";
import {
  getDisplayName,
  inviteFriend,
  listFeed,
  listFriends,
  onFriendsChanged,
  removeFriend,
  respondToInvite,
  saveDisplayName,
  cancelEmailInvite,
  NUDGE_MESSAGES,
  sendNudge,
  listEmailInvites,
  type EmailInvite,
  type Friend,
  type InviteResult,
  type SharedEntry,
} from "@/lib/friends";
import { correctedParts } from "@/lib/correction";
import { dateFromKey, germanDayMonth, germanWeekday, todayKey } from "@/lib/date";
import { shiftDay } from "@/lib/streak";
import { entryTitle, wordCount } from "@/lib/text";

const INVITE_MESSAGES: Record<InviteResult | "email_failed", string> = {
  sent: "Einladung verschickt. Sie liegt unter „Freunde“ bereit, und es ging eine E-Mail zum Anmelden raus.",
  accepted: "Ihr seid jetzt befreundet.",
  already: "Ihr seid schon befreundet, oder die Einladung wartet noch.",
  emailed: "Die Person hat noch kein Tagebuch. Wir haben ihr eine E-Mail zum Anmelden geschickt. Danach liegt deine Einladung bei ihr bereit.",
  self: "Das ist deine eigene E-Mail.",
  email_failed: "Die Einladung ist gemerkt, aber die E-Mail konnte gerade nicht verschickt werden (zu viele E-Mails auf einmal?). Versuch es später noch einmal.",
};

function snippet(text: string, n = 220) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n).trimEnd()} …` : t;
}

function whenLabel(date: string, today: string) {
  if (date === today) return "Heute";
  if (date === shiftDay(today, -1)) return "Gestern";
  const d = dateFromKey(date);
  return `${germanWeekday(d)}, ${germanDayMonth(d)}`;
}

export default function FriendsFeed() {
  const userId = useSession().user.id;
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [emailInvites, setEmailInvites] = useState<EmailInvite[]>([]);
  const [feed, setFeed] = useState<SharedEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [email, setEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [nameSaved, setNameSaved] = useState(false);
  const today = todayKey();
  const [nudging, setNudging] = useState<string | null>(null); // friend's user id with the panel open
  const [nudgeText, setNudgeText] = useState("");
  const [nudged, setNudged] = useState<Record<string, string>>({}); // user id → short status

  const nudge = async (otherId: string, text: string) => {
    try {
      const { result: r, emailed } = await sendNudge(otherId, text);
      setNudged((n) => ({ ...n, [otherId]: r === "sent" ? (emailed ? "Angestupst, per E-Mail" : "Angestupst") : r === "already" ? "Heute schon angestupst" : r === "wrote" ? "Hat schon geschrieben" : "Nicht möglich" }));
    } catch {
      setNudged((n) => ({ ...n, [otherId]: "Hat nicht geklappt" }));
    }
    setNudging(null);
    setNudgeText("");
  };

  const load = useCallback(() => {
    listEmailInvites().then(setEmailInvites).catch(() => {});
    Promise.all([listFriends(), listFeed()])
      .then(([f, e]) => {
        setFriends(f);
        setFeed(e);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    load();
    getDisplayName(userId).then(setName).catch(() => {});
    return onFriendsChanged(load);
  }, [load, userId]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || inviting) return;
    setInviting(true);
    setMsg(null);
    try {
      setMsg(INVITE_MESSAGES[await inviteFriend(email)]);
      setEmail("");
    } catch {
      setMsg("Das hat nicht geklappt. Noch mal?");
    } finally {
      setInviting(false);
    }
  };

  const incoming = (friends ?? []).filter((f) => f.status === "pending" && f.incoming);
  const outgoing = (friends ?? []).filter((f) => f.status === "pending" && !f.incoming);
  const accepted = (friends ?? []).filter((f) => f.status === "accepted");

  return (
    <article className={`page paper wide ${styles.page}`}>
      <div className={styles.cols}>
        <div className={styles.col}>
          <h1 className="display" style={{ fontSize: "2.75rem" }}>
            Freunde
          </h1>

          {failed && (
            <p className={styles.quiet}>
              Das hat nicht geklappt. Wurde das Freunde-SQL (supabase/friends.sql) schon in Supabase ausgeführt?
            </p>
          )}

          {incoming.map((f) => (
            <div key={f.id} className={styles.request}>
              <span>
                <b>{f.name}</b> möchte mit dir befreundet sein.
              </span>
              <span className={styles.reqActions}>
                <button className="btn" onClick={() => respondToInvite(f.id, false)}>
                  Ablehnen
                </button>
                <button className="btn primary" onClick={() => respondToInvite(f.id, true)}>
                  Annehmen
                </button>
              </span>
            </div>
          ))}

          <div className={styles.feed}>
            {feed === null && !failed && <p className={styles.quiet}>Lädt …</p>}
            {feed?.length === 0 && (
              <p className={styles.empty}>
                {accepted.length
                  ? "Noch nichts da. Sobald deine Freunde schreiben, erscheinen ihre Einträge hier, mit Korrekturen."
                  : "Hier erscheinen die Einträge deiner Freunde. Lade zuerst jemanden ein."}
              </p>
            )}
            {feed?.map((e) => {
              const { parts } = correctedParts(e.text, e.corrections.filter((c) => c.version === "original"));
              const mistakes = parts.reduce((n, p) => n + p.record.result.mistakes.filter((m) => m.category !== "style").length, 0);
              const words = wordCount(e.text);
              return (
                <Link key={e.entryId} href={`/freunde/${e.entryId}`} className={styles.post}>
                  <span className={styles.avatar}>{e.ownerName.charAt(0).toUpperCase()}</span>
                  <span className={styles.body}>
                    <span className={styles.meta}>
                      <b>{e.ownerName}</b> · Eintrag · {whenLabel(e.date, today)}
                    </span>
                    <span className={styles.title} lang="de">
                      {e.title || entryTitle(e.text, 7)}
                    </span>
                    <span className={styles.excerpt} lang="de">
                      {snippet(e.text)}
                    </span>
                    <span className={styles.foot}>
                      <span>{words} Wörter</span>
                      {parts.length > 0 && (
                        <span className={styles.chip}>
                          {mistakes} {mistakes === 1 ? "Korrektur" : "Korrekturen"} · mit Korrekturen lesen
                        </span>
                      )}
                    </span>
                  </span>
                  {e.photos[0] && (
                    // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
                    <img className={styles.thumb} src={e.photos[0].url} alt="" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        <aside className={styles.rail}>
          <h2 className={styles.railHead}>Deine Freunde</h2>
          {accepted.map((f) => {
            const wroteToday = f.days.includes(today);
            let streak = 0;
            for (let d = wroteToday ? today : shiftDay(today, -1); f.days.includes(d); d = shiftDay(d, -1)) streak++;
            return (
              <div key={f.id} className={styles.friendWrap}>
              <div className={styles.friend}>
                <span className={styles.avatar}>{f.name.charAt(0).toUpperCase()}</span>
                <span className={styles.fname}>
                  {f.name}
                  <small>
                    {wroteToday ? "Heute geschrieben" : streak ? `${streak} ${streak === 1 ? "Tag" : "Tage"} in Folge` : "Heute noch nicht"}
                  </small>
                </span>
                <button
                  className={styles.x}
                  aria-label={`${f.name} entfernen`}
                  title="Entfernen"
                  onClick={() => window.confirm(`${f.name} aus deinen Freunden entfernen? Geteilte Einträge sind dann für beide nicht mehr sichtbar.`) && removeFriend(f.id)}
                >
                  <Icon name="x" size={13} />
                </button>
              </div>
              {!wroteToday && (
                <div className={styles.nudgeRow}>
                  {nudged[f.otherId] ? (
                    <span className={styles.nudged}>{nudged[f.otherId]}</span>
                  ) : (
                    <button className={styles.nudgeBtn} onClick={() => setNudging(nudging === f.otherId ? null : f.otherId)} aria-expanded={nudging === f.otherId}>
                      Anstupsen
                    </button>
                  )}
                </div>
              )}
              {nudging === f.otherId && (
                <div className={styles.nudgePanel}>
                  <div className={styles.nudgeChips}>
                    {NUDGE_MESSAGES.map((m) => (
                      <button key={m} onClick={() => nudge(f.otherId, m)}>
                        {m}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      nudge(f.otherId, nudgeText);
                    }}
                  >
                    <input value={nudgeText} onChange={(e) => setNudgeText(e.target.value)} placeholder="Oder schreib selbst …" maxLength={140} />
                    <button className="btn primary" disabled={!nudgeText.trim()}>
                      Senden
                    </button>
                  </form>
                  <a
                    className={styles.wa}
                    href={`https://wa.me/?text=${encodeURIComponent(`${nudgeText.trim() || "Schreib los, nur ein Satz!"} ${typeof window !== "undefined" ? window.location.origin : ""}`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Lieber per WhatsApp schicken
                  </a>
                </div>
              )}
              </div>
            );
          })}
          {outgoing.map((f) => (
            <div key={f.id} className={styles.friend}>
              <span className={styles.avatar}>{f.name.charAt(0).toUpperCase()}</span>
              <span className={styles.fname}>
                {f.name}
                <small>Wartet auf Antwort</small>
              </span>
              <button className={styles.x} aria-label="Einladung zurückziehen" title="Zurückziehen" onClick={() => removeFriend(f.id)}>
                <Icon name="x" size={13} />
              </button>
            </div>
          ))}
          {emailInvites.map((i) => (
            <div key={i.id} className={styles.friend}>
              <span className={styles.avatar}>{i.email.charAt(0).toUpperCase()}</span>
              <span className={styles.fname}>
                {i.email}
                <small>E-Mail verschickt</small>
              </span>
              <button className={styles.x} aria-label="Einladung zurückziehen" title="Zurückziehen" onClick={() => cancelEmailInvite(i.id)}>
                <Icon name="x" size={13} />
              </button>
            </div>
          ))}
          {friends && !accepted.length && !outgoing.length && !emailInvites.length && <p className={styles.quiet}>Noch niemand.</p>}

          <form onSubmit={invite} className={styles.invite}>
            <label htmlFor="inv" className={styles.railHead}>
              Jemanden einladen
            </label>
            <input id="inv" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-Mail-Adresse" />
            <button className="btn primary" disabled={inviting || !email.trim()}>
              Einladen
            </button>
            {msg && <p className={styles.quiet}>{msg}</p>}
          </form>

          <form
            className={styles.invite}
            onSubmit={async (e) => {
              e.preventDefault();
              await saveDisplayName(userId, name).catch(() => {});
              setNameSaved(true);
              load();
            }}
          >
            <label htmlFor="nm" className={styles.railHead}>
              Dein Name für Freunde
            </label>
            <input
              id="nm"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameSaved(false);
              }}
              placeholder="z. B. Rachel"
            />
            <button className="btn">{nameSaved ? "Gespeichert" : "Speichern"}</button>
          </form>
        </aside>
      </div>
    </article>
  );
}
