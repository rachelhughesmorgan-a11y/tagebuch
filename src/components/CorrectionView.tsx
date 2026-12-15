"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./CorrectionView.module.css";
import Icon from "./Icon";
import {
  CATEGORY_LABELS,
  errorRate,
  segment,
  type Category,
  type CorrectionRecord,
  type Level,
  type Mistake,
} from "@/lib/correction";
import { wordCount } from "@/lib/text";

type Tone = "grammar" | "words" | "writing" | "style" | "good";

// Colour families (each also has its own underline style, so colour isn't
// the only cue).
const TONE: Record<Category, Exclude<Tone, "good">> = {
  word_order: "grammar",
  verb_conjugation: "grammar",
  tense: "grammar",
  case: "grammar",
  gender_article: "grammar",
  adjective_ending: "grammar",
  preposition: "words",
  vocabulary: "words",
  spelling: "writing",
  capitalisation: "writing",
  punctuation: "writing",
  style: "style",
};

const LEGEND: { tone: Tone; label: string }[] = [
  { tone: "grammar", label: "Grammatik" },
  { tone: "words", label: "Wörter" },
  { tone: "writing", label: "Schreibung" },
  { tone: "style", label: "Stil" },
  { tone: "good", label: "Gut gemacht" },
];

type View = "original" | "marked" | "corrected";

/** One thing marked in the text: a mistake, or something done well. */
type Item = { tone: Tone; start: number; end: number; mistake?: Mistake; note?: string; text: string };


export default function CorrectionView({
  record,
  target,
  label,
}: {
  record: CorrectionRecord;
  /** The level the writer is aiming for. */
  target: Level;
  /** Shown above the part when an entry has more than one, e.g. "Teil 2 · 14:05". */
  label?: string;
}) {
  const { result, checkedText } = record;
  const [view, setView] = useState<View>("marked");
  // Everything shows by default. Click a legend chip to hide or show a kind.
  const [hidden, setHidden] = useState<Set<Tone>>(new Set<Tone>());
  const [selected, setSelected] = useState<number | null>(null);
  const [pop, setPop] = useState<{ left: number; top: number } | null>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  // Mistakes first (they win where marks overlap), then the praised phrases.
  const highlights = result.summary.highlights ?? [];
  const items: Item[] = [
    ...result.mistakes.map((m) => ({ tone: TONE[m.category], start: m.start, end: m.end, mistake: m, text: m.original })),
    ...highlights.map((h) => ({ tone: "good" as const, start: h.start, end: h.end, note: h.note, text: h.text })),
  ];
  const parts = segment(
    checkedText,
    items.map((it) => ({ ...(it.mistake ?? { original: it.text, correction: "", explanation: "", severity: "minor" as const }), start: it.start, end: it.end, category: it.tone === "style" || it.tone === "good" ? ("style" as const) : ("case" as const) })),
  );
  const visible = (i: number) => !hidden.has(items[i].tone);
  const order = items
    .map((it, i) => ({ i, at: it.start >= 0 ? it.start : Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.i)
    .filter(visible);

  const counts = Object.fromEntries(LEGEND.map((l) => [l.tone, items.filter((it) => it.tone === l.tone).length])) as Record<Tone, number>;
  const real = result.mistakes.filter((m) => m.category !== "style").length;
  const rate = errorRate(result, wordCount(checkedText));
  const shown = selected !== null && visible(selected) ? selected : null;
  const pos = shown === null ? -1 : order.indexOf(shown);

  // Open the popover under a mark. Marks can wrap over lines, so measure the mark itself.
  const openAt = (idx: number, el: HTMLElement) => {
    const box = textRef.current?.getBoundingClientRect();
    if (!box) return;
    const r = el.getBoundingClientRect();
    const width = Math.min(352, box.width);
    setSelected(idx);
    setPop({ left: Math.max(0, Math.min(r.left - box.left, box.width - width)), top: r.bottom - box.top + 10 });
  };
  const step = (d: number) => {
    if (!order.length) return;
    const next = order[(Math.max(pos, 0) + d + order.length) % order.length];
    const el = textRef.current?.querySelector<HTMLElement>(`[data-idx="${next}"]`);
    if (el) openAt(next, el);
  };
  const close = () => {
    setSelected(null);
    setPop(null);
  };
  useEffect(() => {
    if (selected === null) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") close();
        return;
      }
      const t = e.target as HTMLElement;
      if (!t.closest("[data-pop]") && !t.closest("mark")) close();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", away);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", away);
    };
  }, [selected]);

  return (
    <div className={styles.wrap}>
      {label && <h2 className={styles.partLabel}>{label}</h2>}

      <section className={styles.summary} aria-label="Feedback">
        <div className={styles.summaryTop}>
          <span className={styles.tick}>
            <Icon name="check" size={13} stroke={2.6} />
          </span>
          <p className={styles.praise}>
            {result.summary.well_done || `${real} ${real === 1 ? "Korrektur" : "Korrekturen"}`}
          </p>
          <button
            className={styles.moreBtn}
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            {more ? "Weniger" : "Mehr"} <Icon name={more ? "up" : "down"} size={14} />
          </button>
        </div>
        {more && (
          <div className={styles.summaryMore}>
            {result.summary.focus_on.length > 0 && (
              <div className={styles.focus}>
                <span>Übe als Nächstes</span>
                {result.summary.focus_on.map((f) => (
                  <span key={f} className={styles.focusChip}>
                    {f}
                  </span>
                ))}
              </div>
            )}
            <p className={styles.stats}>
              {real} {real === 1 ? "Korrektur" : "Korrekturen"} · {rate.toFixed(1).replace(".", ",")} pro 100 Wörter · Ziel {target}
              {result.summary.estimated_cefr && ` · dieser Text ≈ ${result.summary.estimated_cefr}`}
            </p>
            {result.summary.goal_note && <p className={styles.goalNote}>{result.summary.goal_note}</p>}
          </div>
        )}
      </section>

      <div className={styles.controls}>
        <div className="seg" role="group" aria-label="Ansicht">
          <button aria-pressed={view === "original"} onClick={() => setView("original")}>
            Original
          </button>
          <button aria-pressed={view === "marked"} onClick={() => setView("marked")}>
            Markiert
          </button>
          <button aria-pressed={view === "corrected"} onClick={() => setView("corrected")}>
            Verbessert
          </button>
        </div>
        {view === "marked" && items.length > 0 && (
          <div className={styles.legend} role="group" aria-label="Filter">
            {LEGEND.filter((l) => counts[l.tone] > 0).map((l) => (
              <button
                key={l.tone}
                aria-pressed={!hidden.has(l.tone)}
                onClick={() => {
                  const next = new Set(hidden);
                  if (next.has(l.tone)) next.delete(l.tone);
                  else next.add(l.tone);
                  setHidden(next);
                  setSelected(null);
                  setPop(null);
                }}
                title={hidden.has(l.tone) ? `${l.label} zeigen` : `${l.label} ausblenden`}
              >
                <i data-tone={l.tone} /> {l.label} <b>{counts[l.tone]}</b>
              </button>
            ))}
          </div>
        )}
      </div>

      {view === "original" && (
        <p className={styles.text} lang="de">
          {checkedText}
        </p>
      )}

      {view === "corrected" && (
        <p className={styles.text} lang="de">
          {result.corrected_text}
        </p>
      )}

      {view === "marked" && (
        <div className={styles.textWrap} ref={textRef}>
          <p className={`${styles.text} ${styles.marked}`} lang="de">
            {parts.map((p, i) => {
              const idx = p.mistakeIndex;
              if (idx === null || !visible(idx)) return <span key={i}>{p.text}</span>;
              const it = items[idx];
              return (
                <mark
                  key={i}
                  className={styles.mark}
                  data-tone={it.tone}
                  data-idx={idx}
                  data-active={shown === idx}
                  tabIndex={0}
                  role="button"
                  aria-label={it.tone === "good" ? "Gut gemacht" : `Korrektur ${order.indexOf(idx) + 1}`}
                  onClick={(e) => openAt(idx, e.currentTarget)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openAt(idx, e.currentTarget);
                    }
                  }}
                >
                  {p.text}
                </mark>
              );
            })}
          </p>

          {items.length === 0 && <p className={styles.perfect}>Keine Fehler gefunden. Super!</p>}
          {items.length > 0 && shown === null && <p className={styles.hint}>Tipp auf ein markiertes Wort, um zu sehen, was daran besser geht.</p>}

          {shown !== null && pop && (
            <div className={styles.popover} data-pop style={{ left: pop.left, top: pop.top }} role="dialog" aria-label="Korrektur">
              <Detail key={`${record.id}-${shown}`} item={items[shown]} />
              <div className={styles.popFoot}>
                <span>
                  {pos + 1} von {order.length}
                </span>
                <span>
                  <button onClick={() => step(-1)} aria-label="Vorherige">
                    <Icon name="left" />
                  </button>
                  <button onClick={() => step(1)} aria-label="Nächste">
                    <Icon name="right" />
                  </button>
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Detail({ item }: { item: Item }) {

  if (item.tone === "good") {
    return (
      <div className={styles.detail} data-tone="good">
        <p className={styles.fix} lang="de">
          <b>„{item.text}“</b>
        </p>
        <p className={styles.why}>{item.note}</p>
        <p className={styles.cat}>Gut gemacht</p>
      </div>
    );
  }

  const m = item.mistake!;
  const answer = m.correction;

  return (
    <div className={styles.detail} data-tone={item.tone}>
      <p className={styles.fix} lang="de">
        {m.category === "style" ? <span className={styles.from}>{m.original}</span> : <s className={styles.from}>{m.original}</s>}
        <span className={styles.arrow}>→</span>
        <b>{answer || "(streichen)"}</b>
      </p>
      <p className={styles.why}>{m.explanation}</p>
      <p className={styles.cat}>
        {CATEGORY_LABELS[m.category].de}
        {m.severity === "major" && m.category !== "style" && <span className={styles.major}>wichtig</span>}
        {m.category === "style" && <span className={styles.tip}>Tipp</span>}
      </p>


    </div>
  );
}
