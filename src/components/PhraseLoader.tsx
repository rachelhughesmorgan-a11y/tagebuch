"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./PhraseLoader.module.css";
import { phrasesFor } from "@/lib/phrases";
import type { Level } from "@/lib/correction";

const STEPS = ["Lese deinen Text", "Suche Fehler", "Schreibe Tipps für dich"];
const STEP_MS = 2200;

/**
 * Shown while Gemini corrects: a quick guess-the-idiom game, so the wait
 * teaches you something. Tap what you think the expression means.
 */
export default function PhraseLoader({ target }: { target: Level }) {
  const [phrases] = useState(() => phrasesFor(target));
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    const s = setInterval(() => setStep((n) => Math.min(n + 1, STEPS.length - 1)), STEP_MS);
    return () => clearInterval(s);
  }, []);

  const q = phrases[round % phrases.length];
  // The right meaning plus two others, in a random order each round.
  const options = useMemo(() => {
    const others = phrases.filter((p) => p.de !== q.de);
    const a = others[(round * 7 + 3) % others.length];
    const b = others[(round * 11 + 5) % others.length];
    const opts = [q.en, a.en, b.en === a.en ? others[(round + 1) % others.length].en : b.en];
    const r = Math.floor(Math.random() * 3);
    return [...opts.slice(r), ...opts.slice(0, r)];
  }, [phrases, q, round]);

  const answered = picked !== null;
  const right = picked === q.en;

  const choose = (o: string) => {
    if (answered) return;
    setPicked(o);
    if (o === q.en) {
      setScore((n) => n + 1);
      setStreak((n) => n + 1);
    } else setStreak(0);
  };
  const next = () => {
    setPicked(null);
    setRound((n) => n + 1);
  };

  return (
    <div className={styles.backdrop} role="status" aria-live="polite">
      <div className={styles.card}>
        <div className={styles.progress}>
          <div className={styles.progressTop}>
            <b>Korrigiere…</b>
            <span className={styles.stepNow}>{STEPS[step]}</span>
          </div>
          <div className={styles.bar} aria-hidden>
            <span style={{ width: `${((step + 1) / STEPS.length) * 92}%` }} />
          </div>
        </div>

        <div className={styles.game}>
          <div className={styles.gameHead}>
            <span>Was heißt das?</span>
            <span className={styles.score}>
              {streak >= 2 && <em className={styles.streak}>🔥 {streak} in Folge</em>}
              {score} richtig
            </span>
          </div>

          <p key={round} className={styles.de} lang="de">
            {q.de}
          </p>

          <div className={styles.options}>
            {options.map((o) => (
              <button
                key={o}
                className={styles.option}
                data-state={!answered ? "open" : o === q.en ? "right" : o === picked ? "wrong" : "off"}
                onClick={() => choose(o)}
                disabled={answered}
              >
                {o}
              </button>
            ))}
          </div>

          {answered && (
            <div className={styles.reveal} data-right={right}>
              <p className={styles.verdict}>{right ? pickCheer(round) : "Fast! So benutzt man es:"}</p>
              <p className={styles.example} lang="de">
                „{q.example}“
              </p>
              <button className={styles.next} onClick={next}>
                Nächste →
              </button>
            </div>
          )}
          {right && (
            <div className={styles.confetti} aria-hidden key={`c${round}`}>
              {Array.from({ length: 14 }, (_, i) => (
                <i key={i} style={{ "--i": i } as React.CSSProperties} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const CHEERS = ["Genau!", "Richtig, super!", "Volltreffer!", "Stark!", "Na klar!"];
function pickCheer(n: number) {
  return CHEERS[n % CHEERS.length];
}
