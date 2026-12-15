"use client";

import { useState } from "react";
import styles from "./PartsView.module.css";
import CorrectionView from "./CorrectionView";
import Icon from "./Icon";
import MoreMenu from "./MoreMenu";
import {
  correctedParts,
  type CorrectedPart,
  type CorrectionRecord,
} from "@/lib/correction";
import { entryTitle } from "@/lib/text";
import { germanTime } from "@/lib/date";

/**
 * Every corrected part of an entry, newest first. The newest is open; older
 * parts fold into one line each and open on click.
 */
export default function PartsView({
  text,
  records,
  restNote,
  onDeletePart,
  onDeleteRest,
}: {
  text: string;
  records: CorrectionRecord[];
  /** Shown above text that hasn't been corrected yet. */
  restNote?: React.ReactNode;
  /** Remove one part (its text and its correction) from the entry. */
  onDeletePart?: (part: CorrectedPart<CorrectionRecord>) => Promise<void>;
  /** Remove one paragraph of the not-yet-corrected text (positions in `text`). */
  onDeleteRest?: (start: number, end: number) => Promise<void>;
}) {
  const { parts, restFrom } = correctedParts(
    text,
    records.filter((r) => r.version === "original"),
  );
  const rest = text.slice(restFrom).trim();
  // The uncorrected text, one block per paragraph, each with its own ⋯ menu.
  const paras: { text: string; start: number; end: number }[] = [];
  for (const m of text.slice(restFrom).matchAll(/\S[\s\S]*?(?=\n\s*\n\s*\S|\s*$)/g)) {
    paras.push({ text: m[0], start: restFrom + m.index!, end: restFrom + m.index! + m[0].length });
  }
  const many = parts.length > 1;
  const numbered = parts.map((p, i) => ({ ...p, n: i + 1 })).reverse();
  const newest = numbered[0]?.n ?? 0;
  // By default only the newest part is open; clicks override that per part.
  const [choice, setChoice] = useState<Map<number, boolean>>(new Map());
  const isOpen = (n: number) => choice.get(n) ?? n === newest;
  const toggle = (n: number) =>
    setChoice((cur) => new Map(cur).set(n, !isOpen(n)));

  return (
    <div className={styles.wrap}>
      {rest && (
        <div className={styles.rest}>
          {restNote}
          {paras.map((para) => (
            <div key={para.start} className={styles.restPara}>
              <p className={styles.restText} lang="de">
                {para.text}
              </p>
              {onDeleteRest && (
                <MoreMenu
                  label="Absatz löschen"
                  text="Absatz löschen"
                  actions={[
                    {
                      label: "Absatz löschen",
                      ask:
                        paras.length === 1 && !parts.length
                          ? "Diesen Absatz endgültig löschen? Es ist der einzige Text dieses Tages, er ist danach leer. Das lässt sich nicht rückgängig machen."
                          : "Diesen Absatz endgültig löschen? Das lässt sich nicht rückgängig machen. Alles andere bleibt.",
                      run: () => onDeleteRest(para.start, para.end),
                    },
                  ]}
                />
              )}
            </div>
          ))}
        </div>
      )}

      {numbered.map((p) => {
        const time = germanTime(new Date(p.record.createdAt));
        const fehler = p.record.result.mistakes.filter(
          (m) => m.category !== "style",
        ).length;
        const menu = onDeletePart && (
          <MoreMenu
            label={`Teil ${p.n} löschen`}
            text="Teil löschen"
            actions={[
              {
                label: `Teil ${p.n} löschen`,
                ask: `Teil ${p.n} mit seiner Korrektur endgültig löschen? Das lässt sich nicht rückgängig machen. Die anderen Teile bleiben.`,
                run: () => onDeletePart(p),
              },
            ]}
          />
        );
        // Always show the newest when it's the only one; fold the others.
        if (!many || isOpen(p.n)) {
          return (
            <div key={p.record.id ?? p.n} className={styles.part}>
              {many && (
                <div className={styles.row}>
                  <button
                    className={styles.fold}
                    onClick={() => toggle(p.n)}
                    aria-expanded="true"
                  >
                    <span className={styles.label}>
                      Teil {p.n} ·{" "}
                      {p.n === newest ? "neueste Korrektur" : "korrigiert"} um{" "}
                      {time}
                    </span>
                    <span className={styles.action}>
                      Zuklappen <Icon name="up" size={14} />
                    </span>
                  </button>
                  {menu}
                </div>
              )}
              <CorrectionView record={p.record} target={p.record.level} />
            </div>
          );
        }
        return (
          <div
            key={p.record.id ?? p.n}
            className={`${styles.row} ${styles.collapsedRow}`}
          >
            <button
              className={styles.collapsed}
              onClick={() => toggle(p.n)}
              aria-expanded="false"
            >
              <span className={styles.label}>Teil {p.n}</span>
              <span className={styles.preview} lang="de">
                {entryTitle(p.record.checkedText, 10)}
              </span>
              <span className={styles.meta}>
                {time} · {fehler} Fehler
              </span>
              <span className={styles.action}>
                Öffnen <Icon name="down" size={14} />
              </span>
            </button>
            {menu}
          </div>
        );
      })}
    </div>
  );
}
