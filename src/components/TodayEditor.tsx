"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./TodayEditor.module.css";
import PartsView from "./PartsView";
import PhraseLoader from "./PhraseLoader";
import { useSession } from "./AuthGate";
import Icon from "./Icon";
import DeleteEntry from "./DeleteEntry";
import ShareEntry from "./ShareEntry";
import { germanDayMonth, germanWeekday, greeting, todayKey } from "@/lib/date";
import { announceEntriesChanged } from "@/lib/events";
import { UMLAUT_BUTTONS, wordCount } from "@/lib/text";
import { backupText, readBackup } from "@/lib/localStore";
import {
  addPhoto,
  blankEntry,
  deleteCorrections,
  deletePhoto,
  getEntry,
  getLevel,
  saveEntry,
  setLevel as saveLevel,
  setPhotoCaption,
  type Entry as Draft,
  type Photo,
} from "@/lib/db";
import { supabase } from "@/lib/supabase";
import { downscaleImage } from "@/lib/image";
import { attachUmlautShortcuts, insertAt } from "@/lib/umlautInput";
import { challengeById, getChosen, ideasFor, setChosen, type Challenge } from "@/lib/grammar";
import { PROMPTS, getNoteFocus, promptsFor, setNoteFocus, readLiveText, setLiveText, takeNewPart, takePrefetched, takeStarter } from "@/lib/prompts";
import { listNotes, onWallChanged, type WallNote } from "@/lib/wall";
import { LEVELS, correctedParts, cutPart, removePart, type CorrectedPart, type CorrectionRecord, type Level } from "@/lib/correction";

const MAX_PHOTOS = 4;
const MIN_WORDS = 3;
/** Room kept free under the text for the floating toolbar, in px. */
const TOOLBAR_SPACE = 120;

type SaveState = "idle" | "saving" | "saved" | "error";
type Mode = "write" | "review";
type IdeaKind = "thema" | "grammatik" | "wand";

const ERRORS: Record<string, string> = {
  missing_key: "Corrections aren’t set up yet: add your Gemini API key (see NOTES.md), then restart the site.",
  bad_key: "Google didn’t accept the Gemini API key. See NOTES.md to set it again.",
  ai_failed: "Gemini didn’t answer properly. Please try again in a moment.",
  daily_limit: "Für heute sind deine 5 Korrekturen aufgebraucht. Morgen geht’s weiter, schreiben kannst du trotzdem. (You’ve used your 5 corrections for today.)",
  too_long: "This entry is too long to check in one go.",
  not_logged_in: "You’ve been logged out. Please reload the page and log in again.",
  store_failed: "The correction worked but couldn’t be saved. Please try again.",
  not_saved: "Your entry couldn’t be saved yet, so it can’t be checked. Check your internet connection.",
  network: "Couldn’t reach the server. Is the site still running?",
};

/** The corrected parts of the entry and where the not-yet-corrected rest starts. */
function partsOf(d: Draft) {
  return correctedParts(
    d.text,
    d.corrections.filter((c) => c.version === "original"),
  );
}

export default function TodayEditor({ onExit }: { onExit?: () => void } = {}) {
  const session = useSession();
  const userId = session.user.id;
  const [now, setNow] = useState<Date | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [mode, setMode] = useState<Mode>("write");
  const [showParts, setShowParts] = useState(false);
  // Read once: dev mode runs effects twice, and the hand-off from Start is only stored for one read.
  const handoff = useRef<{ newPart: boolean; starter: string | null } | null>(null);
  const prefetch = useRef<{ v: { entry: Draft | null } | undefined } | null>(null);
  const [checking, setChecking] = useState(false);
  const [editAll, setEditAll] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [level, setLevel] = useState<Level>("B1");
  const [filing, setFiling] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [justFiled, setJustFiled] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [ideaKind, setIdeaKind] = useState<IdeaKind>("thema");
  /** While writing, the ideas stay one click away (open on an empty page). */
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [noteFocus, setNoteFocusState] = useState<string | null>(null);
  const [wall, setWall] = useState<WallNote[]>([]);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = useRef(false);
  const pendingCaptions = useRef(new Map<string, string>());
  const saving = useRef<Promise<string | null> | null>(null);
  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;

  // Load today's entry (client only: the date depends on the laptop's clock).
  useEffect(() => {
    const d = new Date();
    setNow(d);
    const key = todayKey(d);
    getLevel(userId).then(setLevel).catch(() => {});
    const chosen = challengeById(getChosen(key));
    setChallenge(chosen);
    if (chosen) setIdeaKind("grammatik");
    setNoteFocusState(getNoteFocus());
    const loadWall = () => listNotes().then(setWall).catch(() => {});
    loadWall();
    const offWall = onWallChanged(loadWall);
    // The home page may have loaded today's entry already: then the first frame needs no waiting.
    prefetch.current ??= { v: takePrefetched(key) };
    const pre = prefetch.current.v;
    (pre ? Promise.resolve(pre.entry ? { ...pre.entry } : null) : getEntry(key))
      .then((existing) => {
        const entry = existing ?? blankEntry(key);
        // A newer keystroke backup means the last save didn't reach the server.
        const backup = readBackup(key);
        if (backup && backup.updatedAt > entry.updatedAt && backup.text !== entry.text) {
          entry.text = backup.text;
          entry.updatedAt = backup.updatedAt;
          dirty.current = true;
        }
        // Opening words picked on the home page go into an empty entry.
        handoff.current ??= { newPart: takeNewPart(), starter: takeStarter() };
        const { newPart, starter } = handoff.current;
        // (Dev mode runs this twice: the second time the first run's backup already has it.)
        if (starter && !entry.text.trimEnd().endsWith(starter)) {
          // Typed on the home page: an empty day starts with it, a day with text gets it as a new paragraph.
          entry.text = entry.text.trim() ? `${entry.text.trimEnd()}\n\n${starter}` : starter;
          entry.updatedAt = Date.now();
          dirty.current = true;
          backupText(key, entry.text, entry.updatedAt);
        }
        setDraft(entry);
        // Everything already corrected: open on the corrections.
        const { parts, restFrom } = partsOf(entry);
        if (parts.length && !entry.text.slice(restFrom).trim() && !newPart) setMode("review");
      })
      .catch(() => setLoadError(true));
    return offWall;
  }, [userId]);

  /** Save pending changes now. Resolves to the entry id (null if saving failed). */
  const flush = useCallback(async (): Promise<string | null> => {
    if (saving.current) await saving.current;
    const d = draftRef.current;
    if (!d) return null;
    if (!dirty.current && d.id) return d.id;
    dirty.current = false;
    setSaveState("saving");
    const run = (async () => {
      try {
        const id = await saveEntry(userId, d);
        if (!d.id) {
          draftRef.current = draftRef.current ? { ...draftRef.current, id } : draftRef.current;
          setDraft((cur) => (cur ? { ...cur, id } : cur));
        }
        const captions = [...pendingCaptions.current];
        pendingCaptions.current.clear();
        await Promise.all(captions.map(([pid, c]) => setPhotoCaption(pid, c)));
        setSaveState("saved");
        return id;
      } catch {
        dirty.current = true;
        setSaveState("error");
        return null;
      }
    })();
    saving.current = run;
    const id = await run;
    saving.current = null;
    return id;
  }, [userId]);

  useEffect(() => {
    if (!draft || !dirty.current) return;
    const t = setTimeout(flush, 800);
    return () => clearTimeout(t);
  }, [draft, flush]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush]);

  // Retry a failed save when the connection comes back.
  useEffect(() => {
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [flush]);

  const loaded = draft !== null;
  // Open with the cursor at the end of the text, so you can just carry on.
  useEffect(() => {
    const ta = textRef.current;
    if (ta && document.activeElement !== ta) ta.focus();
    if (ta) ta.setSelectionRange(ta.value.length, ta.value.length);
    // Letters typed on Start while this page was opening: add them behind what was handed over.
    const starter = handoff.current?.starter;
    const live = readLiveText();
    setLiveText(null);
    if (loaded && starter && live.length > starter.length && live.startsWith(starter) && draftRef.current) {
      setText(draftRef.current.text + live.slice(starter.length));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  useEffect(() => {
    const ta = textRef.current;
    return ta ? attachUmlautShortcuts(ta) : undefined;
  }, [loaded, mode]);

  // Grow the writing box with its content. Measuring means shrinking it to
  // "auto" for a moment, which makes the page shorter and the browser jump
  // the scroll position, so put the scroll back afterwards.
  useLayoutEffect(() => {
    const ta = textRef.current;
    if (!ta) return;
    const y = window.scrollY;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
    window.scrollTo(0, y);

    // Typing at the end: keep the last line above the floating toolbar.
    if (document.activeElement === ta && ta.selectionEnd === ta.value.length) {
      const hidden = ta.getBoundingClientRect().bottom - (window.innerHeight - TOOLBAR_SPACE);
      if (hidden > 0) window.scrollBy(0, hidden);
    }
  }, [draft?.text, mode]);

  const update = (patch: Partial<Draft>) => {
    dirty.current = true;
    setSaveState("idle");
    setDraft((d) => (d ? { ...d, ...patch, updatedAt: Date.now() } : d));
  };

  const setText = (text: string) => {
    if (!draft) return;
    backupText(draft.date, text, Date.now());
    update({ text });
  };

  /** Cut one corrected part (its text and its correction) out of today's entry. */
  const deletePart = async (part: CorrectedPart<CorrectionRecord>) => {
    const d = draftRef.current;
    if (!d) return;
    const { text, keep, gone } = cutPart(d.text, d.corrections, part);
    const next: Draft = { ...d, text, corrections: keep, updatedAt: Date.now() };
    backupText(d.date, text, next.updatedAt);
    draftRef.current = next;
    setDraft(next);
    dirty.current = true;
    if ((await flush()) === null) throw new Error("not saved");
    await deleteCorrections(gone.filter((c) => c.id).map((c) => c.id!));
    announceEntriesChanged();
    if (!partsOf(next).parts.length) setMode("write");
  };

  /** Cut one paragraph out of the not-yet-corrected text. */
  const deleteRest = async (start: number, end: number) => {
    const d = draftRef.current;
    if (!d) return;
    const text = removePart(d.text, start, end);
    const next: Draft = { ...d, text, updatedAt: Date.now() };
    backupText(d.date, text, next.updatedAt);
    draftRef.current = next;
    setDraft(next);
    dirty.current = true;
    if ((await flush()) === null) throw new Error("not saved");
    announceEntriesChanged();
  };

  const insertChar = (ch: string) => {
    const ta = textRef.current;
    if (ta) insertAt(ta, ta.selectionStart, ta.selectionEnd, ch);
  };

  const chooseChallenge = (c: Challenge | null) => {
    setChallenge(c);
    if (draftRef.current) setChosen(draftRef.current.date, c?.id ?? null);
  };

  const changeLevel = (l: Level) => {
    setLevel(l);
    void saveLevel(userId, l);
  };

  /** Correct the part written since the last correction (or everything, the first time). */
  const runCheck = async () => {
    setChecking(true);
    setCheckError(null);
    try {
      const entryId = await flush();
      if (!entryId) {
        setCheckError(ERRORS.not_saved);
        return;
      }
      const { data } = await supabase().auth.getSession();
      const res = await fetch("/api/correct", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ entryId, level, challenge: challenge?.id ?? null, from: draftRef.current ? partsOf(draftRef.current).restFrom : 0 }),
      });
      const body = (await res.json().catch(() => ({}))) as { record?: CorrectionRecord; error?: string };
      if (!res.ok || !body.record) {
        setCheckError(ERRORS[body.error ?? ""] ?? ERRORS.ai_failed);
        return;
      }
      const record = body.record;
      // A corrected entry files itself into the Tagebuch: no extra click needed.
      const now = Date.now();
      const filed = draftRef.current
        ? {
            ...draftRef.current,
            corrections: [...draftRef.current.corrections, record],
            savedAt: draftRef.current.savedAt ?? now,
            updatedAt: now,
          }
        : null;
      if (filed) {
        const firstTime = !draftRef.current?.savedAt;
        draftRef.current = filed;
        setDraft(filed);
        dirty.current = true;
        setMode("review");
        setEditAll(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
        if ((await flush()) !== null) {
          announceEntriesChanged();
          if (firstTime) {
            setJustFiled(true);
            setTimeout(() => setJustFiled(false), 4000);
          }
        }
      }
    } catch {
      setCheckError(ERRORS.network);
    } finally {
      setChecking(false);
    }
  };

  /** File today's entry into the Tagebuch, then show it there. */
  const saveToJournal = async () => {
    const d = draftRef.current;
    if (!d) return;
    const filed = { ...d, savedAt: Date.now(), updatedAt: Date.now() };
    setFiling(true);
    draftRef.current = filed;
    setDraft(filed);
    dirty.current = true;
    const id = await flush();
    setFiling(false);
    if (id) {
      setJustFiled(true);
      announceEntriesChanged();
      setTimeout(() => setJustFiled(false), 4000);
    }
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files || !draft) return;
    const room = MAX_PHOTOS - draft.photos.length - uploading;
    const picked = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (fileRef.current) fileRef.current.value = "";
    if (!picked.length) return;
    dirty.current = true;
    const entryId = await flush();
    if (!entryId) return;
    setUploading((n) => n + picked.length);
    for (const f of picked) {
      try {
        const position = (draftRef.current?.photos.length ?? 0);
        const photo = await addPhoto(userId, entryId, await downscaleImage(f), position);
        setDraft((d) => (d ? { ...d, photos: [...d.photos, photo] } : d));
        draftRef.current = draftRef.current ? { ...draftRef.current, photos: [...draftRef.current.photos, photo] } : null;
      } catch {
        setSaveState("error");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const removePhoto = async (p: Photo) => {
    try {
      await deletePhoto(p);
      setDraft((d) => (d ? { ...d, photos: d.photos.filter((x) => x.id !== p.id) } : d));
    } catch {
      setSaveState("error");
    }
  };

  const setCaption = (id: string, caption: string) => {
    pendingCaptions.current.set(id, caption);
    update({ photos: draft!.photos.map((p) => (p.id === id ? { ...p, caption } : p)) });
  };


  if (loadError) {
    return (
      <p className={styles.error} style={{ padding: "4rem 2rem", textAlign: "center" }}>
        Couldn’t load today’s entry. Check your internet connection and reload the page.
      </p>
    );
  }
  if (!now || !draft) {
    return <div className={styles.loading} aria-busy="true" />;
  }

  const afterDelete = () => {
    const fresh = blankEntry(draft.date);
    dirty.current = false;
    draftRef.current = fresh;
    pendingCaptions.current.clear();
    setDraft(fresh);
    setMode("write");
    setSaveState("idle");
    setCheckError(null);
  };

  const prompts = promptsFor(now);
  const grammarIdeas = ideasFor(now, level, null).filter((i) => i.challenge.id !== challenge?.id);
  const picked = prompts.find((p) => p.start === draft.text.trim()) ?? null;
  /** Put the opening words in and leave the cursor after them. */
  const start = (words: string) => {
    const text = `${words} `;
    setText(text);
    requestAnimationFrame(() => {
      const ta = textRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(text.length, text.length);
    });
  };

  const onlyStarter = draft.text.trim() === "" || PROMPTS.some((p) => p.start === draft.text.trim());
  /** Mid-writing, an idea's opening words go on a new line instead of replacing the text. */
  const addIdea = (words: string) => {
    const cur = locked ? draft.text.slice(restFrom) : draft.text;
    const next = cur.trim() ? `${cur.trimEnd()}\n\n${words} ` : `${words} `;
    onType(next);
    requestAnimationFrame(() => {
      const ta = textRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    });
  };

  const words = wordCount(draft.text);
  const empty = draft.text.trim() === "";

  // Corrected parts stay as they are; you write on underneath, and only the
  // new part is sent to Gemini next time.
  const { parts, restFrom } = partsOf(draft);
  const locked = parts.length > 0 && !editAll;
  const base = parts.length ? draft.text.slice(0, parts[parts.length - 1].end) : "";
  const editable = locked ? draft.text.slice(restFrom) : draft.text;
  const restWords = wordCount(draft.text.slice(restFrom));
  const partMistakes = parts.reduce(
    (n, p) => n + p.record.result.mistakes.filter((m) => m.category !== "style").length,
    0,
  );
  const onType = (v: string) => setText(locked ? (v.trim() ? `${base}\n\n${v}` : base) : v);

  const saveLabel = (
    <span className={styles.save} data-state={saveState}>
      {saveState === "saving" && "Speichert…"}
      {saveState === "saved" && (
        <>
          <Icon name="check" size={14} stroke={2.4} /> Gespeichert
        </>
      )}
      {saveState === "error" && "Nicht gespeichert"}
      {saveState === "idle" && empty && "Noch nichts geschrieben"}
    </span>
  );

  const topline = (
    <div className={styles.topbar}>
      {onExit ? (
        <button type="button" className={styles.back} onClick={onExit}>
          <Icon name="left" size={18} stroke={2.2} /> Start
        </button>
      ) : (
        <Link href="/" className={styles.back}>
          <Icon name="left" size={18} stroke={2.2} /> Start
        </Link>
      )}
      <span className={styles.topRight}>
        {saveLabel}
        {draft.id && <ShareEntry entryId={draft.id} />}
        {draft.id && <DeleteEntry id={draft.id} date={draft.date} onDeleted={afterDelete} />}
      </span>
    </div>
  );

  const kicker = [
    empty ? greeting(now) : null,
    germanWeekday(now),
    !empty ? `${words} ${words === 1 ? "Wort" : "Wörter"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const heading = (
    <div className="heading">
      <p className="kicker">{kicker}</p>
      <h1 className="display">{germanDayMonth(now)}</h1>
      <input
        className="dayTitle"
        value={draft.title}
        onChange={(e) => update({ title: e.target.value })}
        onBlur={() => draft.savedAt && void flush().then(announceEntriesChanged)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            textRef.current?.focus();
          }
        }}
        placeholder="Gib deinem Tag einen Titel …"
        aria-label="Titel"
        maxLength={80}
        lang="de"
      />
    </div>
  );

  const toast = justFiled && (
    <p className={styles.toast} role="status">
      <Icon name="check" size={16} stroke={2.4} /> Im Tagebuch gespeichert
    </p>
  );

  // ── Corrections ──────────────────────────────────────────────────
  if (mode === "review" && parts.length) {
    return (
      <>
        {topline}
        {checking && <PhraseLoader target={level} />}
        <article className="page wide paper">
          <div className={styles.reviewHead}>
            {heading}
            <div className={styles.reviewActions}>
              <button className="btn primary" onClick={() => { setShowParts(false); setMode("write"); }}>
                <Icon name="plus" /> Neuen Teil schreiben
              </button>
              {draft.savedAt ? (
                <span className={styles.filed}>
                  <Icon name="check" size={14} stroke={2.4} /> Im Tagebuch
                </span>
              ) : (
                <button className="btn" onClick={saveToJournal} disabled={filing}>
                  {filing ? "Speichert…" : "Im Tagebuch speichern"}
                </button>
              )}
            </div>
          </div>
          {toast}

          {checkError && <p className={styles.error}>{checkError}</p>}

          <PartsView
            text={draft.text}
            records={draft.corrections}
            onDeletePart={deletePart}
            onDeleteRest={deleteRest}
            restNote={
              <div className={styles.notice}>
                <span>
                  Neuer Teil, noch nicht korrigiert. <em>Only this new part will be checked.</em>
                </span>
                <button className="btn primary" onClick={runCheck} disabled={checking || restWords < MIN_WORDS}>
                  Korrigieren
                </button>
              </div>
            }
          />
        </article>
      </>
    );
  }

  // ── Writing ──────────────────────────────────────────────────────
  const room = draft.photos.length + uploading < MAX_PHOTOS;
  return (
    <>
      {topline}
      {checking && <PhraseLoader target={level} />}
      <article className="page paper">
        {heading}

        {!onlyStarter && !ideasOpen && (
          <div className={styles.prompts}>
            <button className={styles.chip} onClick={() => setIdeasOpen(true)} aria-expanded="false">
              Anstöße anzeigen
            </button>
          </div>
        )}
        {(onlyStarter || ideasOpen) && (
          <div className={styles.prompts}>
            <div className="seg" role="group" aria-label="Art der Idee">
              <button aria-pressed={ideaKind === "thema"} onClick={() => setIdeaKind("thema")}>
                Thema
              </button>
              <button aria-pressed={ideaKind === "grammatik"} onClick={() => setIdeaKind("grammatik")}>
                Grammatik
              </button>
              {wall.length > 0 && (
                <button aria-pressed={ideaKind === "wand"} onClick={() => setIdeaKind("wand")}>
                  Ideenwand
                </button>
              )}
            </div>
            {!onlyStarter && (
              <button className={styles.chip} onClick={() => setIdeasOpen(false)} aria-label="Anstöße ausblenden" title="Ausblenden">
                <Icon name="x" size={12} stroke={2.4} />
              </button>
            )}
            {ideaKind === "thema" &&
              prompts.map((p, i) => (
                <button
                  key={p.q}
                  className={styles.chip}
                  style={{ background: `var(--n-${["yellow", "pink", "blue"][i]}-l)` }}
                  aria-pressed={picked === p}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => (onlyStarter ? (picked === p ? setText("") : start(p.start)) : addIdea(p.start))}
                >
                  {p.q}
                </button>
              ))}
            {ideaKind === "wand" &&
              wall.slice(0, 3).map((n, i) => (
                <button
                  key={n.id}
                  className={styles.chip}
                  style={{ background: ["#fff0b3", "#d6e4fa", "#ffd6e0"][i] }}
                  aria-pressed={noteFocus === n.text}
                  onClick={() => {
                    const next = noteFocus === n.text ? null : n.text;
                    setNoteFocus(next);
                    setNoteFocusState(next);
                  }}
                >
                  {n.text}
                </button>
              ))}
            {ideaKind === "grammatik" &&
              grammarIdeas.map((idea, i) => (
                <button
                  key={idea.challenge.id}
                  className={styles.chip}
                  style={{ background: `var(--n-${["blue", "green"][i % 2]}-l)` }}
                  aria-pressed={challenge?.id === idea.challenge.id}
                  title={idea.challenge.hint}
                  onClick={() => chooseChallenge(challenge?.id === idea.challenge.id ? null : idea.challenge)}
                >
                  {idea.challenge.title}
                </button>
              ))}
          </div>
        )}

        {noteFocus && (
          <div className={styles.challenge} data-note>
            <div>
              <span className={styles.challengeTag}>Von deiner Ideenwand</span>
              <b lang="de">{noteFocus}</b>
            </div>
            <button
              onClick={() => {
                setNoteFocus(null);
                setNoteFocusState(null);
              }}
              aria-label="Notiz entfernen"
              title="Entfernen"
            >
              <Icon name="x" size={14} stroke={2.4} />
            </button>
          </div>
        )}

        {challenge && (
          <div className={styles.challenge}>
            <div>
              <span className={styles.challengeTag}>Heute üben</span>
              <b>{challenge.title}</b>
              <span className={styles.challengeHint}>{challenge.hint}</span>
              <em lang="de">{challenge.example}</em>
            </div>
            <button onClick={() => chooseChallenge(null)} aria-label="Grammatikziel entfernen" title="Entfernen">
              <Icon name="x" size={14} stroke={2.4} />
            </button>
          </div>
        )}

        {locked && (
          <div className={styles.newPart}>
            <span className={styles.newLabel}>
              <Icon name="pen" size={14} /> Teil {parts.length + 1} · neu
            </span>
            <span className={styles.newHint}>Wird für sich korrigiert. Die Teile darunter bleiben, wie sie sind.</span>
          </div>
        )}
        {editAll && parts.length > 0 && (
          <div className={styles.notice}>
            <span>
              Du bearbeitest den ganzen Text. <em>If you change corrected text, it gets checked again from that point on.</em>
            </span>
            <button className="btn" onClick={() => setEditAll(false)}>
              Fertig
            </button>
          </div>
        )}

        <textarea
          ref={textRef}
          className={styles.writing}
          value={editable}
          onChange={(e) => onType(e.target.value)}
          onMouseDown={(e) => {
            // Clicking into an empty page puts the opening words in.
            if (draft.text === "") {
              e.preventDefault();
              start(prompts[0].start);
            }
          }}
          onKeyDown={(e) => {
            // Tab on an empty page takes the suggested opening words.
            if (e.key === "Tab" && !e.shiftKey && draft.text === "") {
              e.preventDefault();
              start(prompts[0].start);
            }
          }}
          placeholder={locked ? "Was ist noch passiert? Schreib hier weiter …" : `${prompts[0].start} …`}
          aria-label="Today's entry, in German"
          lang="de"
          spellCheck={false}
          autoFocus
          rows={6}
        />

        {locked && (
          <div className={styles.done}>
            <div className={styles.doneBar}>
              <span>
                <Icon name="check" size={14} stroke={2.4} /> Schon korrigiert · {parts.length}{" "}
                {parts.length === 1 ? "Teil" : "Teile"} · {partMistakes} Fehler
              </span>
              <button onClick={() => setShowParts((v) => !v)} aria-expanded={showParts}>
                {showParts ? "Verbergen" : "Anzeigen"}
              </button>
              <button onClick={() => setMode("review")}>Korrektur ansehen</button>
              <button onClick={() => setEditAll(true)}>Alles bearbeiten</button>
            </div>
            {showParts && [...parts].reverse().map((p, i) => (
              <p key={p.start} lang="de">
                <b>Teil {parts.length - i}</b> {draft.text.slice(p.start, p.end)}
              </p>
            ))}
          </div>
        )}

        {(draft.photos.length > 0 || uploading > 0) && (
          <div className={styles.photos}>
            {draft.photos.map((p) => (
              <figure key={p.id} className={styles.print}>
                {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
                <img src={p.url} alt={p.caption || "Foto"} />
                <input
                  className={styles.caption}
                  value={p.caption}
                  onChange={(e) => setCaption(p.id, e.target.value)}
                  placeholder="Bildunterschrift…"
                  aria-label="Photo caption"
                  lang="de"
                />
                <button className={styles.removePhoto} onClick={() => removePhoto(p)} aria-label="Remove photo">
                  <Icon name="x" size={14} stroke={2.4} />
                </button>
              </figure>
            ))}
            {Array.from({ length: uploading }, (_, i) => (
              <div key={`up${i}`} className={styles.uploading} aria-busy="true">
                Lädt hoch…
              </div>
            ))}
            {room && uploading === 0 && (
              <button className={styles.addPhoto} onClick={() => fileRef.current?.click()}>
                <Icon name="plus" size={20} stroke={1.8} /> Foto
              </button>
            )}
          </div>
        )}


        {toast}
        {checkError && <p className={styles.error}>{checkError}</p>}

        <footer className={styles.bar}>
          <div className={styles.umlauts} role="group" aria-label="Insert special characters">
            {UMLAUT_BUTTONS.slice(0, 4).map((c) => (
              <button
                key={c}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertChar(c)}
                title={`${c} (or type ${c === "ß" ? "s" : { ä: "a", ö: "o", ü: "u" }[c]}")`}
              >
                {c}
              </button>
            ))}
          </div>
          <span className={styles.sep} />
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
          <button
            className={styles.ghost}
            onClick={() => fileRef.current?.click()}
            disabled={!room || uploading > 0}
            title={room ? "Add photos" : "Up to 4 photos"}
          >
            <Icon name="image" /> {uploading > 0 ? "Lädt…" : "Foto"}
          </button>
          <span className={styles.grow} />
          {draft.savedAt ? (
            <span className={styles.filedDark}>
              <Icon name="check" size={14} stroke={2.4} /> Im Tagebuch
            </span>
          ) : (
            <button className={styles.ghost} onClick={saveToJournal} disabled={filing || words === 0}>
              {filing ? "Speichert…" : "Im Tagebuch speichern"}
            </button>
          )}
          <label className={styles.levelPick} title="The level you’re aiming for. Corrections hold you to it.">
            <span>Ziel</span>
            <select value={level} onChange={(e) => changeLevel(e.target.value as Level)} aria-label="Ziel">
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          {parts.length > 0 && restWords < MIN_WORDS ? (
            <button className={styles.go} onClick={() => setMode("review")}>
              Korrektur ansehen
            </button>
          ) : (
            <button
              className={styles.go}
              onClick={runCheck}
              disabled={checking || restWords < MIN_WORDS}
              title={restWords < MIN_WORDS ? "Write a few words first" : parts.length ? "Check the new part" : "Check my German"}
            >
              {checking ? "Korrigiere…" : parts.length ? "Neuen Teil korrigieren" : "Korrigieren"}
            </button>
          )}
        </footer>
      </article>
    </>
  );
}
