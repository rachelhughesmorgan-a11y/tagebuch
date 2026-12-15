"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./IdeaWall.module.css";
import Icon from "./Icon";
import { useSession } from "./AuthGate";
import { addNote, deleteNote, listNotes, onWallChanged, seedStarterNotes, type NoteKind, type WallNote } from "@/lib/wall";
import { setNoteFocus } from "@/lib/prompts";

const LABEL: Record<NoteKind, string> = { ueben: "Üben", erzaehlen: "Erzählen" };
const COLOURS: Record<NoteKind, string[]> = {
  ueben: ["#f6e5da", "#fbf3d6", "#f3f1ea"],
  erzaehlen: ["#e4ebe1", "#dceaf1", "#f3f1ea"],
};
const TILT = [-1.8, 1.4, -1, 2, 1.2, -1.6, 1.8, -1.2];

/** A wall of notes: things you want to practise or talk about. Click one to write about it. */
export default function IdeaWall() {
  const userId = useSession().user.id;
  const router = useRouter();
  const [notes, setNotes] = useState<WallNote[] | null>(null);
  const [kind, setKind] = useState<NoteKind>("ueben");
  const [filter, setFilter] = useState<NoteKind | "all">("all");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const load = () => listNotes().then(setNotes).catch(() => setNotes([]));
    seedStarterNotes(userId).then(load, load);
    return onWallChanged(load);
  }, [userId]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(false);
    try {
      await addNote(userId, kind, text);
      setText("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setNotes((cur) => cur?.filter((n) => n.id !== id) ?? cur);
    try {
      await deleteNote(id);
    } catch {
      setError(true);
    }
  };

  const writeAbout = (n: WallNote) => {
    setNoteFocus(n.text);
    router.push("/schreiben");
  };

  const all = notes ?? [];
  const shown = filter === "all" ? all : all.filter((n) => n.kind === filter);
  const count = (k: NoteKind) => all.filter((n) => n.kind === k).length;

  return (
    <div className={`page wide ${styles.page}`}>
      <header>
        <h1 className={styles.title}>Ideenwand</h1>
        <p className={styles.sub}>Sammle, was du üben oder erzählen möchtest. Klick einen Zettel an und schreib darüber.</p>
      </header>

      <form className={styles.add} onSubmit={add}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Was möchtest du üben oder erzählen?"
          aria-label="Neue Notiz"
          maxLength={140}
          lang="de"
        />
        <div className="seg" role="group" aria-label="Art">
          {(["ueben", "erzaehlen"] as const).map((k) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {LABEL[k]}
            </button>
          ))}
        </div>
        <button className={styles.hang} disabled={!text.trim() || busy}>
          <Icon name="plus" size={18} stroke={2.4} /> Aufhängen
        </button>
      </form>
      {error && <p className={styles.error}>Das hat nicht geklappt. Bitte versuche es noch einmal.</p>}

      <div className={styles.tabs} role="group" aria-label="Filter">
        <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
          Alle {all.length}
        </button>
        <button aria-pressed={filter === "ueben"} onClick={() => setFilter("ueben")}>
          Üben {count("ueben")}
        </button>
        <button aria-pressed={filter === "erzaehlen"} onClick={() => setFilter("erzaehlen")}>
          Erzählen {count("erzaehlen")}
        </button>
      </div>

      {notes === null ? (
        <div style={{ minHeight: "20rem" }} aria-busy="true" />
      ) : shown.length === 0 ? (
        <div className={styles.empty}>
          <b>Die Wand ist noch leer.</b>
          <span>
            Schreib oben auf, was du üben möchtest, zum Beispiel „Dativ nach mit“, oder wovon du erzählen willst, zum
            Beispiel „meine Reise nach Wien“.
          </span>
        </div>
      ) : (
        <div className={styles.wall}>
          {shown.map((n, i) => (
            <div
              key={n.id}
              className={styles.post}
              style={{ background: COLOURS[n.kind][i % 3], transform: `rotate(${TILT[i % TILT.length]}deg)` }}
            >
              <span className={styles.kind}>{LABEL[n.kind]}</span>
              <b lang="de">{n.text}</b>
              <button className={styles.use} onClick={() => writeAbout(n)}>
                <Icon name="pen" size={14} /> Damit schreiben
              </button>
              <button className={styles.remove} onClick={() => remove(n.id)} aria-label="Zettel entfernen" title="Entfernen">
                <Icon name="x" size={14} stroke={2.4} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
