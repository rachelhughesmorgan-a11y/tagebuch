"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./MoreMenu.module.css";
import Icon from "./Icon";

export type MenuAction = {
  label: string;
  /** Asked before running; the action only runs after "Ja, löschen". */
  ask: string;
  run: () => Promise<void>;
};

/** A ⋯ button with a small menu. Destructive actions ask once before running. */
export default function MoreMenu({
  actions,
  label = "Mehr",
  text,
}: {
  actions: MenuAction[];
  label?: string;
  /** A visible word on the button (with a trash icon) that goes straight to the question; for a single delete action. */
  text?: string;
}) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<MenuAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | false>(false);
  const ref = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    setAsking(null);
    setFailed(false);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = async (a: MenuAction) => {
    setBusy(true);
    setFailed(false);
    try {
      await a.run();
      close();
    } catch (e) {
      // "Refused" errors carry their own German explanation.
      setFailed(e instanceof Error && e.name === "Refused" ? e.message : "Das hat nicht geklappt. Noch mal?");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.wrap} ref={ref}>
      <button
        className={styles.trigger}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else {
            setOpen(true);
            if (text && actions.length === 1) setAsking(actions[0]);
          }
        }}
        data-labelled={text ? "true" : undefined}
      >
        {text ? (
          <>
            <Icon name="trash" size={14} /> {text}
          </>
        ) : (
          <Icon name="more" />
        )}
      </button>
      {open && (
        <div className={styles.menu} role="menu" onClick={(e) => e.stopPropagation()}>
          {!asking &&
            actions.map((a) => (
              <button key={a.label} role="menuitem" className={styles.item} onClick={() => setAsking(a)}>
                <Icon name="trash" size={15} /> {a.label}
              </button>
            ))}
          {asking && (
            <div className={styles.ask}>
              <p>{failed || asking.ask}</p>
              <div>
                <button className="btn" onClick={close} disabled={busy}>
                  Abbrechen
                </button>
                <button className="btn danger" onClick={() => run(asking)} disabled={busy}>
                  {busy ? "Löscht…" : "Ja, löschen"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
