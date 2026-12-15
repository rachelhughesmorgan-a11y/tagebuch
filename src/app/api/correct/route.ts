import { correctEntry, MissingKeyError, MODEL } from "@/lib/gemini";
import { challengeById } from "@/lib/grammar";
import { LEVELS, type Level } from "@/lib/correction";
import { supabaseAsUser, supabaseConfigured } from "@/lib/supabase";
import { storeCorrection } from "@/lib/storeCorrection";

const MAX_CHARS = 6000;
/** Corrections per person per day (Berlin time). Emails in UNLIMITED_EMAILS (comma-separated, server env) are exempt. */
const DAILY_LIMIT = 5;

/** Midnight of today in Berlin, as a Date. */
function berlinMidnight(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return new Date(now.getTime() - ((n("hour") * 60 + n("minute")) * 60 + n("second")) * 1000);
}

/**
 * Check an entry with Gemini and store the result on it.
 * Only for logged-in users: the browser sends its Supabase access token, and
 * every database call below runs as that user (row-level security applies).
 */
export async function POST(request: Request) {
  if (!supabaseConfigured) return Response.json({ error: "not_configured" }, { status: 503 });

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "not_logged_in" }, { status: 401 });
  const sb = supabaseAsUser(token);
  const { data: auth, error: authError } = await sb.auth.getUser(token);
  if (authError || !auth.user) return Response.json({ error: "not_logged_in" }, { status: 401 });

  let body: { entryId?: unknown; level?: unknown; from?: unknown; challenge?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const level: Level = LEVELS.includes(body.level as Level) ? (body.level as Level) : "B1";
  if (typeof body.entryId !== "string") return Response.json({ error: "bad_request" }, { status: 400 });

  // Check the text as saved in the database, not whatever the request claims.
  const { data: entry } = await sb.from("entries").select("id, date, text").eq("id", body.entryId).maybeSingle();
  if (!entry) return Response.json({ error: "not_found" }, { status: 404 });
  // Only the part from `from` onwards is checked: earlier parts already have
  // their corrections ("Weiter schreiben" adds a new part at the end).
  const full = entry.text as string;
  const from = Number.isInteger(body.from) ? (body.from as number) : 0;
  if (from < 0 || from > full.length) return Response.json({ error: "bad_request" }, { status: 400 });
  const text = full.slice(from).trim();
  if (!text) return Response.json({ error: "empty" }, { status: 400 });
  if (text.length > MAX_CHARS) return Response.json({ error: "too_long" }, { status: 413 });

  const unlimited = (process.env.UNLIMITED_EMAILS ?? "")
    .toLowerCase()
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (!unlimited.includes((auth.user.email ?? "").toLowerCase())) {
    const { count } = await sb
      .from("corrections")
      .select("id", { count: "exact", head: true })
      .eq("version", "original")
      .gte("created_at", berlinMidnight().toISOString());
    if ((count ?? 0) >= DAILY_LIMIT) return Response.json({ error: "daily_limit" }, { status: 429 });
  }

  let result;
  try {
    result = await correctEntry(text, level, challengeById(typeof body.challenge === "string" ? body.challenge : null));
  } catch (err) {
    if (err instanceof MissingKeyError) return Response.json({ error: "missing_key" }, { status: 503 });
    const status = (err as { status?: number }).status;
    if (status === 401 || status === 403) {
      console.error("Gemini rejected the API key:", (err as Error).message);
      return Response.json({ error: "bad_key" }, { status: 503 });
    }
    console.error("Correction failed:", err);
    return Response.json({ error: "ai_failed" }, { status: 502 });
  }

  try {
    const record = await storeCorrection(sb, auth.user.id, entry.id, entry.date, {
      version: "original",
      checkedText: text,
      level,
      model: MODEL,
      result,
    });
    return Response.json({ record });
  } catch (err) {
    console.error("Could not store correction:", err);
    return Response.json({ error: "store_failed" }, { status: 500 });
  }
}
