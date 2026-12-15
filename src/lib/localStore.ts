// Browser storage. Since accounts arrived, entries live in Supabase; this file
// keeps (1) the per-keystroke text backup and (2) read access to entries saved
// in the browser before accounts, for the one-time import.
// Drafts (including photo blobs) live in IndexedDB. The text is also mirrored
// synchronously to localStorage on every keystroke, so closing the tab can't
// lose the last few words before the async IndexedDB write finishes.

import type { MoodValue } from "./text";
import type { CorrectionRecord } from "./correction";

export type DraftPhoto = { id: string; blob: Blob; caption: string };

export type Draft = {
  date: string; // YYYY-MM-DD
  text: string;
  mood: MoodValue | null;
  moodNote: string;
  photos: DraftPhoto[];
  /** Every check ever run on this entry, oldest first. */
  corrections?: CorrectionRecord[];
  /** The "homework" rewrite, written after reading the corrections. */
  rewrite?: string;
  /** Set when the entry was filed into the Tagebuch with the save button. */
  savedAt?: number;
  createdAt: number;
  updatedAt: number;
};

const DB_NAME = "tagebuch";
const STORE = "drafts";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "date" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function backupKey(date: string) {
  return `tagebuch:text:${date}`;
}

export function backupText(date: string, text: string, updatedAt: number) {
  try {
    localStorage.setItem(backupKey(date), JSON.stringify({ text, updatedAt }));
  } catch {
    // Storage full or disabled: IndexedDB is still the main copy.
  }
}

/** The latest per-keystroke text backup for a day, if any. */
export function readBackup(date: string): { text: string; updatedAt: number } | null {
  try {
    const raw = localStorage.getItem(backupKey(date));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function loadDraft(date: string): Promise<Draft | null> {
  const db = await openDb();
  const stored = await new Promise<Draft | undefined>((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(date);
    req.onsuccess = () => resolve(req.result as Draft | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();

  let backup: { text: string; updatedAt: number } | null = null;
  try {
    const raw = localStorage.getItem(backupKey(date));
    backup = raw ? JSON.parse(raw) : null;
  } catch {
    backup = null;
  }

  if (!stored && !backup) return null;
  const draft: Draft = stored ?? {
    date,
    text: "",
    mood: null,
    moodNote: "",
    photos: [],
    createdAt: backup!.updatedAt,
    updatedAt: backup!.updatedAt,
  };
  // The keystroke backup wins if it is newer than the last full save.
  if (backup && backup.updatedAt > draft.updatedAt) {
    draft.text = backup.text;
    draft.updatedAt = backup.updatedAt;
  }
  return draft;
}

export async function saveDraft(draft: Draft): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(draft);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** All drafts, newest date first. */
export async function listDrafts(): Promise<Draft[]> {
  const db = await openDb();
  const all = await new Promise<Draft[]>((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as Draft[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return all.sort((a, b) => b.date.localeCompare(a.date));
}

export function clearBackup(date: string) {
  try {
    localStorage.removeItem(backupKey(date));
  } catch {
    // ignore
  }
}
