import type { SupabaseClient } from "@supabase/supabase-js";
import { recordToInsert, rowToRecord, type CorrectionRecord, type CorrectionRow } from "./correction";

/**
 * Save a correction (full AI answer) and its flattened mistakes for the
 * progress page. `sb` must act as the entry's owner.
 */
export async function storeCorrection(
  sb: SupabaseClient,
  userId: string,
  entryId: string,
  date: string,
  rec: Omit<CorrectionRecord, "id" | "createdAt">,
  createdAt?: number,
): Promise<CorrectionRecord> {
  const { data, error } = await sb
    .from("corrections")
    .insert({
      ...recordToInsert(entryId, rec),
      user_id: userId,
      ...(createdAt ? { created_at: new Date(createdAt).toISOString() } : {}),
    })
    .select("*")
    .single();
  if (error) throw error;
  const row = data as CorrectionRow;

  if (rec.result.mistakes.length) {
    const { error: mErr } = await sb.from("mistakes").insert(
      rec.result.mistakes.map((m) => ({
        correction_id: row.id,
        user_id: userId,
        date,
        category: m.category,
        severity: m.severity,
      })),
    );
    if (mErr) console.error("Could not store mistake stats:", mErr.message);
  }
  return rowToRecord(row);
}
