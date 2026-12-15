// The Ideenwand: short notes about what you want to practise or talk about.
// Saved in your account (table wall_notes, see supabase/schema.sql). If that
// table doesn't exist yet, notes are kept on this laptop instead, so the
// wall works either way.

import { supabase } from "./supabase";

export type NoteKind = "ueben" | "erzaehlen";
export type WallNote = { id: string; kind: NoteKind; text: string; createdAt: number };

const LOCAL_KEY = "tagebuch:wall";
const EVENT = "tagebuch:wall-changed";

export function announceWallChanged() {
  window.dispatchEvent(new Event(EVENT));
}
export function onWallChanged(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

function readLocal(): WallNote[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]") as WallNote[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function writeLocal(notes: WallNote[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(notes));
  } catch {
    // ignore
  }
}

type Row = { id: string; kind: string; text: string; created_at: string };

/** Newest first. */
export async function listNotes(): Promise<WallNote[]> {
  const local = readLocal();
  const { data, error } = await supabase().from("wall_notes").select("id, kind, text, created_at").order("created_at", { ascending: false });
  const remote: WallNote[] = error
    ? []
    : ((data ?? []) as Row[]).map((r) => ({
        id: r.id,
        kind: r.kind === "erzaehlen" ? "erzaehlen" : "ueben",
        text: r.text,
        createdAt: Date.parse(r.created_at),
      }));
  return [...remote, ...local].sort((a, b) => b.createdAt - a.createdAt);
}

export async function addNote(userId: string, kind: NoteKind, text: string): Promise<void> {
  const clean = text.trim().slice(0, 140);
  if (!clean) return;
  const { error } = await supabase().from("wall_notes").insert({ user_id: userId, kind, text: clean });
  if (error) {
    writeLocal([{ id: `local-${Date.now()}`, kind, text: clean, createdAt: Date.now() }, ...readLocal()]);
  }
  announceWallChanged();
}

export async function deleteNote(id: string): Promise<void> {
  if (id.startsWith("local-")) {
    writeLocal(readLocal().filter((n) => n.id !== id));
  } else {
    const { error } = await supabase().from("wall_notes").delete().eq("id", id);
    if (error) throw error;
  }
  announceWallChanged();
}

const STARTERS: { kind: NoteKind; text: string }[] = [
  { kind: "ueben", text: "Konjunktiv II: Wenn ich mehr Zeit hätte …" },
  { kind: "ueben", text: "Dativ nach mit, bei, von, zu" },
  { kind: "ueben", text: "Nebensätze mit weil und obwohl" },
  { kind: "ueben", text: "Trennbare Verben im Perfekt" },
  { kind: "erzaehlen", text: "Das Beste an meinem Wochenende" },
  { kind: "erzaehlen", text: "Ein Ort, an den ich gern zurückkehren würde" },
  { kind: "erzaehlen", text: "Was mich diese Woche überrascht hat" },
  { kind: "erzaehlen", text: "Mein Lieblingsessen und wer es kocht" },
];

/** Hangs a few example notes on an empty wall, once per account on this device. */
export async function seedStarterNotes(userId: string): Promise<boolean> {
  const flag = `tagebuch:wall-seeded:${userId}`;
  try {
    if (localStorage.getItem(flag)) return false;
    localStorage.setItem(flag, "1"); // set first so a double effect run can't seed twice
  } catch {
    return false;
  }
  if ((await listNotes()).length > 0) return false;
  const now = Date.now();
  const local: WallNote[] = [];
  for (const [i, n] of STARTERS.entries()) {
    const { error } = await supabase().from("wall_notes").insert({ user_id: userId, kind: n.kind, text: n.text });
    if (error) local.push({ id: `local-${now}-${i}`, kind: n.kind, text: n.text, createdAt: now - i });
  }
  if (local.length) writeLocal([...local, ...readLocal()]);
  return true;
}
