"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./Share.module.css";
import Icon from "./Icon";
import { isEntryHidden, setEntryHidden } from "@/lib/friends";

/** Friends can read your entries by default. This hides (or shows again) a single entry. */
export default function ShareEntry({ entryId }: { entryId: string }) {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    isEntryHidden(entryId).then(setHidden).catch(() => {});
  }, [entryId]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = async () => {
    const next = !hidden;
    setHidden(next);
    setError(false);
    try {
      await setEntryHidden(entryId, next);
    } catch {
      setHidden(!next);
      setError(true);
    }
  };

  return (
    <div className={styles.wrap} ref={ref}>
      <button className="btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-on={!hidden}>
        <Icon name="users" /> {hidden ? "Nur für dich" : "Für Freunde sichtbar"}
      </button>
      {open && (
        <div className={styles.pop}>
          <h4>Freunde</h4>
          <label className={styles.row}>
            <input type="checkbox" checked={!hidden} onChange={toggle} />
            <span>
              <b>Meine Freunde können diesen Eintrag lesen</b>
            </span>
          </label>
          {error && <p className={styles.err}>Das hat nicht geklappt. Noch mal?</p>}
          <small>
            Das gilt für alle, mit denen du befreundet bist, und für den Eintrag <b>mit Korrekturen und Fotos</b>. Wer nicht
            befreundet ist, sieht nichts.
          </small>
        </div>
      )}
    </div>
  );
}
