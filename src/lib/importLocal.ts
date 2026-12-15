// One-time move of entries written before accounts existed (kept in this
// browser's IndexedDB) into the logged-in account. Entries that already exist
// in the account for the same day are left alone. The local copies are not
// deleted, so nothing can be lost if the import fails halfway.

import { supabase } from "./supabase";
import { listDrafts, type Draft } from "./localStore";
import { addPhoto, blankEntry, getEntry, saveEntry, setPhotoCaption } from "./db";
import { storeCorrection } from "./storeCorrection";

const doneKey = (userId: string) => `tagebuch:imported:${userId}`;

export async function importLocalDrafts(userId: string): Promise<number> {
  if (localStorage.getItem(doneKey(userId))) return 0;
  let drafts: Draft[];
  try {
    drafts = await listDrafts();
  } catch {
    drafts = [];
  }

  let imported = 0;
  for (const d of drafts) {
    if (!d.text.trim() && !d.photos.length) continue;
    if (await getEntry(d.date)) continue;

    const entryId = await saveEntry(userId, {
      ...blankEntry(d.date),
      text: d.text,
      mood: d.mood,
      moodNote: d.moodNote,
      savedAt: d.savedAt ?? null,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    });
    for (const [i, p] of d.photos.entries()) {
      const photo = await addPhoto(userId, entryId, p.blob, i);
      if (p.caption) await setPhotoCaption(photo.id, p.caption);
    }
    for (const c of d.corrections ?? []) {
      await storeCorrection(supabase(), userId, entryId, d.date, c, c.createdAt);
    }
    imported++;
  }
  localStorage.setItem(doneKey(userId), new Date().toISOString());
  return imported;
}
