"use client";

import { useState } from "react";
import styles from "./Login.module.css";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    const { error } = await supabase().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      setError(error.message);
      setState("error");
    } else {
      setState("sent");
    }
  };

  return (
    <main className={styles.wrap}>
      <div className={styles.left}>
        <span className={styles.mark}>Tagebuch</span>
        <h1 className={styles.headline}>
          Dein Tagebuch
          <br />
          auf{" "}
          <i>
            Deutsch
            <svg aria-hidden viewBox="0 0 300 20" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
              <path d="M4 12C60 5 120 15 180 8S270 11 296 5" />
            </svg>
          </i>
          .
        </h1>

        <div className={styles.form}>
          {state === "sent" ? (
            <div className={styles.sent} role="status">
              <p className={styles.sentTitle}>Schau in dein Postfach</p>
              <p>
                We sent a login link to <b>{email.trim()}</b>. Open it <b>in this browser</b> to log in.
              </p>
              <button className={styles.link} onClick={() => setState("idle")}>
                Andere E-Mail
              </button>
            </div>
          ) : (
            <form onSubmit={send} className={styles.fields}>
              <label className={styles.label} htmlFor="email">
                E-Mail
              </label>
              <input
                id="email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={styles.input}
                placeholder="du@beispiel.de"
              />
              <button className={styles.button} disabled={state === "sending" || !email.trim()}>
                {state === "sending" ? "Sende…" : "Login-Link senden →"}
              </button>
              <p className={styles.hint}>No password: we email you a link to log in.</p>
              {state === "error" && <p className={styles.error}>{error}</p>}
            </form>
          )}
        </div>
      </div>

      <div className={styles.sample} aria-hidden>
        <p className={styles.kicker}>Sonntag · 31 Wörter</p>
        <h2>Ein ruhiger Sonntag</h2>
        <p className={styles.text} lang="de">
          Gestern <mark className={styles.m1}>ich habe</mark> Kuchen gebacken, und heute <mark className={styles.m2}>schmeckt er richtig gut</mark>.
        </p>
        <div className={styles.fix}>
          <s>ich habe</s> → <b>habe ich</b>
          <br />
          The verb comes second in a main clause, even after “Gestern”.
        </div>
      </div>
    </main>
  );
}
