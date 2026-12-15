"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { importLocalDrafts } from "@/lib/importLocal";
import Login from "./Login";
import EmptyPlace from "./EmptyPlace";

const SessionContext = createContext<Session | null>(null);

/** The logged-in session. Only use inside <AuthGate>. */
export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession outside AuthGate");
  return s;
}

/** Shows the login screen until someone is logged in, then the app. */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!supabaseConfigured) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Move entries written before accounts existed into the account, once.
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setImporting(true);
    importLocalDrafts(userId)
      .catch((e) => console.error("Import of local entries failed:", e))
      .finally(() => !cancelled && setImporting(false));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!supabaseConfigured) {
    return (
      <main>
        <EmptyPlace
          title="Fast fertig"
          line="Supabase ist noch nicht eingerichtet."
          hint="Add your Supabase URL and publishable key (see NOTES.md), then reload."
          back={false}
        />
      </main>
    );
  }
  if (session === undefined || importing) return <div style={{ minHeight: "100vh" }} aria-busy="true" />;
  if (!session) return <Login />;
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
