// Browser-side reads and writes for entries and photos. Every query runs as
// the logged-in user; row-level security (supabase/schema.sql) does the rest.

import { supabase } from "./supabase";
import { correctedParts, rowToRecord, type CorrectionRecord, type CorrectionRow, type Level, LEVELS } from "./correction";
import { wordCount, type MoodValue } from "./text";

const BUCKET = "photos";
const URL_TTL = 60 * 60 * 6; // signed photo links last 6 hours

export type Photo = { id: string; storagePath: string; caption: string; url: string };

export type Entry = {
  id: string | null; // null until first saved
  date: string; // YYYY-MM-DD
  text: string;
  /** Your own title for the day ("" = none, lists then show the first words). */
  title: string;
  mood: MoodValue | null;
  moodNote: string;
  photos: Photo[];
  corrections: CorrectionRecord[]; // oldest first
  savedAt: number | null; // set by "Im Tagebuch speichern"
  createdAt: number;
  updatedAt: number;
};

type PhotoRow = { id: string; storage_path: string; caption: string; position: number };
type EntryRow = {
  id: string;
  date: string;
  text: string;
  title?: string | null;
  mood: number | null;
  mood_note: string;
  saved_at: string | null;
  created_at: string;
  updated_at: string;
  photos?: PhotoRow[];
  corrections?: CorrectionRow[];
};

// Titles also live on this laptop, so they work before the database has a
// "title" column (see the SQL at the end of supabase/schema.sql).
const TITLE_KEY = "tagebuch:title:";
function localTitle(date: string): string {
  try {
    return localStorage.getItem(TITLE_KEY + date) ?? "";
  } catch {
    return "";
  }
}
function keepLocalTitle(date: string, title: string) {
  try {
    if (title) localStorage.setItem(TITLE_KEY + date, title);
    else localStorage.removeItem(TITLE_KEY + date);
  } catch {
    // ignore
  }
}
let titleColumn = true;
const missingTitleColumn = (e: { message?: string } | null) => !!e?.message && /title/.test(e.message) && /column/.test(e.message);

export function blankEntry(date: string): Entry {
  const now = Date.now();
  return { id: null, date, text: "", title: "", mood: null, moodNote: "", photos: [], corrections: [], savedAt: null, createdAt: now, updatedAt: now };
}

async function signPhotos(rows: PhotoRow[]): Promise<Photo[]> {
  if (!rows.length) return [];
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const { data } = await supabase()
    .storage.from(BUCKET)
    .createSignedUrls(sorted.map((r) => r.storage_path), URL_TTL);
  return sorted.map((r, i) => ({ id: r.id, storagePath: r.storage_path, caption: r.caption, url: data?.[i]?.signedUrl ?? "" }));
}

async function rowToEntry(r: EntryRow): Promise<Entry> {
  return {
    id: r.id,
    date: r.date,
    text: r.text,
    title: r.title ?? localTitle(r.date),
    mood: (r.mood as MoodValue | null) ?? null,
    moodNote: r.mood_note,
    photos: await signPhotos(r.photos ?? []),
    corrections: (r.corrections ?? []).map(rowToRecord).sort((a, b) => a.createdAt - b.createdAt),
    savedAt: r.saved_at ? Date.parse(r.saved_at) : null,
    createdAt: Date.parse(r.created_at),
    updatedAt: Date.parse(r.updated_at),
  };
}

export async function getEntry(date: string): Promise<Entry | null> {
  const { data, error } = await supabase()
    .from("entries")
    .select("*, photos(*), corrections(*)")
    .eq("date", date)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToEntry(data as EntryRow) : null;
}

/** Create or update the entry's own fields. Returns its id. */
export async function saveEntry(userId: string, e: Entry): Promise<string> {
  keepLocalTitle(e.date, e.title);
  const row = {
    user_id: userId,
    date: e.date,
    text: e.text,
    word_count: wordCount(e.text),
    mood: e.mood,
    mood_note: e.moodNote,
    saved_at: e.savedAt ? new Date(e.savedAt).toISOString() : null,
    updated_at: new Date(e.updatedAt).toISOString(),
  };
  const upsert = (r: object) =>
    supabase().from("entries").upsert(r, { onConflict: "user_id,date" }).select("id").single();
  let { data, error } = await upsert(titleColumn ? { ...row, title: e.title } : row);
  if (error && titleColumn && missingTitleColumn(error)) {
    console.warn("No title column yet; title kept on this laptop only.");
    titleColumn = false;
    ({ data, error } = await upsert(row));
  }
  if (error) throw error;
  return data!.id as string;
}

export async function addPhoto(userId: string, entryId: string, blob: Blob, position: number): Promise<Photo> {
  const id = crypto.randomUUID();
  const storagePath = `${userId}/${entryId}/${id}.jpg`;
  const sb = supabase();
  const up = await sb.storage.from(BUCKET).upload(storagePath, blob, { contentType: "image/jpeg" });
  if (up.error) throw up.error;
  const ins = await sb.from("photos").insert({ id, entry_id: entryId, user_id: userId, storage_path: storagePath, position });
  if (ins.error) {
    await sb.storage.from(BUCKET).remove([storagePath]);
    throw ins.error;
  }
  const [photo] = await signPhotos([{ id, storage_path: storagePath, caption: "", position }]);
  return photo;
}

export async function setPhotoCaption(id: string, caption: string) {
  const { error } = await supabase().from("photos").update({ caption }).eq("id", id);
  if (error) throw error;
}

export async function deletePhoto(p: Photo) {
  const sb = supabase();
  const { error } = await sb.from("photos").delete().eq("id", p.id);
  if (error) throw error;
  await sb.storage.from(BUCKET).remove([p.storagePath]);
}

export type EntrySummary = {
  id: string;
  date: string;
  text: string;
  title: string;
  wordCount: number;
  mood: MoodValue | null;
  thumbUrl: string | null;
  mistakeCount: number | null;
  cefr: string | null;
};

/** Entries filed into the Tagebuch, newest first. */
export async function listSavedEntries(): Promise<EntrySummary[]> {
  const sb = supabase();
  const { data, error } = await sb
    .from("entries")
    .select(
      "*, photos(storage_path, position), corrections(version, estimated_cefr, mistake_count, created_at, checked_text)",
    )
    .not("saved_at", "is", null)
    .order("date", { ascending: false });
  if (error) throw error;

  type Row = {
    id: string;
    date: string;
    text: string;
    title?: string | null;
    word_count: number;
    mood: number | null;
    photos: { storage_path: string; position: number }[];
    corrections: { version: string; estimated_cefr: string | null; mistake_count: number; created_at: string; checked_text: string }[];
  };
  const rows = (data ?? []) as Row[];

  const firstPhotos = rows.map((r) => [...r.photos].sort((a, b) => a.position - b.position)[0]?.storage_path ?? null);
  const paths = firstPhotos.filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(paths, URL_TTL);
    signed?.forEach((s, i) => s.signedUrl && urls.set(paths[i], s.signedUrl));
  }

  return rows.map((r, i) => {
    const { parts } = correctedParts(
      r.text,
      r.corrections
        .filter((c) => c.version === "original")
        .map((c) => ({ ...c, checkedText: c.checked_text, createdAt: Date.parse(c.created_at) })),
    );
    return {
      id: r.id,
      date: r.date,
      text: r.text,
      title: r.title || localTitle(r.date),
      wordCount: r.word_count,
      mood: (r.mood as MoodValue | null) ?? null,
      thumbUrl: firstPhotos[i] ? (urls.get(firstPhotos[i]!) ?? null) : null,
      mistakeCount: parts.length ? parts.reduce((n, p) => n + p.record.mistake_count, 0) : null,
      cefr: parts.at(-1)?.record.estimated_cefr ?? null,
    };
  });
}

const LEVEL_KEY = "tagebuch:level";

/** Your goal level. Kept on this laptop too, so it sticks even if the database refuses it. */
export async function getLevel(userId: string): Promise<Level> {
  const local = typeof localStorage !== "undefined" ? (localStorage.getItem(`${LEVEL_KEY}:${userId}`) as Level | null) : null;
  if (local && LEVELS.includes(local)) return local;
  const { data } = await supabase().from("profiles").select("german_level").eq("id", userId).maybeSingle();
  const l = data?.german_level as Level | undefined;
  return l && LEVELS.includes(l) ? l : "B1";
}

export async function setLevel(userId: string, level: Level) {
  try {
    localStorage.setItem(`${LEVEL_KEY}:${userId}`, level);
  } catch {
    // ignore
  }
  // Upsert, in case the profile row was never created.
  const { error } = await supabase().from("profiles").upsert({ id: userId, german_level: level });
  // An older database only allows A1–B2 until the SQL at the end of
  // supabase/schema.sql is run. The laptop copy above still keeps your choice.
  if (error) console.warn("Level kept on this laptop only:", error.message);
}

/** What the most recent earlier correction said to practise next. */
export async function getLastFocus(beforeDate: string): Promise<{ date: string; focus: string } | null> {
  const { data, error } = await supabase()
    .from("corrections")
    .select("summary_json, created_at, entries!inner(date)")
    .eq("version", "original")
    .lt("entries.date", beforeDate)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error || !data?.length) return null;
  const row = data[0] as unknown as { summary_json: { focus_on?: string[] }; entries: { date: string } };
  const focus = row.summary_json?.focus_on?.[0];
  return focus ? { date: row.entries.date, focus } : null;
}

export type ProgressData = {
  entries: { date: string; wordCount: number; photoCount: number }[];
  checks: {
    date: string;
    words: number;
    cefr: string | null;
    mistakes: { category: string; original: string; correction: string }[];
    createdAt: number;
  }[];
};

/** Everything the Fortschritt page needs, in two queries. */
export async function getProgressData(): Promise<ProgressData> {
  const sb = supabase();
  const [e, c] = await Promise.all([
    sb.from("entries").select("date, word_count, text, photos(id)").not("saved_at", "is", null).order("date"),
    sb
      .from("corrections")
      .select("created_at, estimated_cefr, mistakes_json, checked_text, entries!inner(date, text)")
      .eq("version", "original")
      .order("created_at"),
  ]);
  if (e.error) throw e.error;
  if (c.error) throw c.error;
  type ERow = { date: string; word_count: number; text: string; photos: { id: string }[] };
  type CRow = {
    created_at: string;
    estimated_cefr: string | null;
    mistakes_json: { category: string; original: string; correction: string }[];
    checked_text: string;
    entries: { date: string; text: string };
  };
  // Per day, combine the corrected parts of the entry as it is now.
  const rowsByDay = new Map<string, CRow[]>();
  for (const r of (c.data ?? []) as unknown as CRow[]) {
    rowsByDay.set(r.entries.date, [...(rowsByDay.get(r.entries.date) ?? []), r]);
  }
  const days = [...rowsByDay.entries()].flatMap(([date, rows]) => {
    const { parts } = correctedParts(
      rows[0].entries.text,
      rows.map((r) => ({ ...r, checkedText: r.checked_text, createdAt: Date.parse(r.created_at) })),
    );
    if (!parts.length) return [];
    const recs = parts.map((p) => p.record);
    return [
      {
        date,
        words: recs.reduce((n, r) => n + wordCount(r.checked_text), 0),
        cefr: recs.at(-1)!.estimated_cefr,
        mistakes: recs.flatMap((r) => (r.mistakes_json ?? []).filter((m) => m.category !== "style")),
        createdAt: Math.max(...recs.map((r) => r.createdAt)),
      },
    ];
  });
  return {
    entries: ((e.data ?? []) as ERow[])
      .filter((r) => r.text.trim())
      .map((r) => ({ date: r.date, wordCount: r.word_count, photoCount: r.photos.length })),
    checks: days.sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** Delete an entry for good: its photos' files, then the entry (photos, corrections and mistakes go with it). */
export async function deleteEntry(id: string) {
  const sb = supabase();
  const { data: photos, error: pErr } = await sb.from("photos").select("storage_path").eq("entry_id", id);
  if (pErr) throw pErr;
  const paths = (photos ?? []).map((p) => p.storage_path as string);
  if (paths.length) {
    const { error: sErr } = await sb.storage.from(BUCKET).remove(paths);
    if (sErr) throw sErr;
  }
  const { error } = await sb.from("entries").delete().eq("id", id);
  if (error) throw error;
}

/** Delete corrections (their mistakes go with them). */
export async function deleteCorrections(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase().from("corrections").delete().in("id", ids);
  if (error) throw error;
}
