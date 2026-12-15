// Friends: invites, who can read which entry, and the feed of what friends shared.
// Everything goes through database functions (supabase/friends.sql), so a friend
// only ever gets text and corrections of entries that were shared with them.

import { supabase } from "./supabase";
import { rowToRecord, type CorrectionRecord, type CorrectionRow } from "./correction";

export type Friend = {
  id: string; // the friendship
  otherId: string; // the other person
  name: string;
  status: "pending" | "accepted";
  incoming: boolean; // a request addressed to me
  days: string[]; // days they wrote in the last 14 (dates only)
};

export type SharedEntry = {
  entryId: string;
  ownerId: string;
  ownerName: string;
  date: string;
  title: string;
  text: string;
  updatedAt: number;
  corrections: CorrectionRecord[];
  photos: { id: string; url: string; caption: string }[];
};

export type InviteResult = "sent" | "accepted" | "already" | "emailed" | "self";

const CHANGED = "tagebuch:friends-changed";
export const announceFriendsChanged = () => window.dispatchEvent(new Event(CHANGED));
export function onFriendsChanged(fn: () => void): () => void {
  window.addEventListener(CHANGED, fn);
  return () => window.removeEventListener(CHANGED, fn);
}

export async function listFriends(): Promise<Friend[]> {
  const { data, error } = await supabase().rpc("friend_list");
  if (error) throw error;
  return ((data ?? []) as { id: string; other_id: string; name: string; status: Friend["status"]; incoming: boolean; days: string[] | null }[]).map(
    (r) => ({ id: r.id, otherId: r.other_id, name: r.name, status: r.status, incoming: r.incoming, days: r.days ?? [] }),
  );
}

/**
 * Invite by email. Someone who already has a Tagebuch gets a request in the app; someone
 * new gets a login email, and the request is waiting for them once they've signed in.
 */
export async function inviteFriend(email: string): Promise<InviteResult | "email_failed"> {
  const { data, error } = await supabase().rpc("invite_friend", { p_email: email });
  if (error) throw error;
  announceFriendsChanged();
  // New people and existing ones both get an email, so nobody has to guess that a request is waiting.
  if (data === "emailed" || data === "sent") {
    const { error: mailError } = await supabase().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (mailError) return "email_failed";
  }
  return data as InviteResult;
}

export type EmailInvite = { id: string; email: string };

export async function listEmailInvites(): Promise<EmailInvite[]> {
  const { data, error } = await supabase().rpc("email_invites_list");
  if (error) throw error;
  return (data ?? []) as EmailInvite[];
}

export async function cancelEmailInvite(id: string) {
  const { error } = await supabase().rpc("cancel_email_invite", { p_id: id });
  if (error) throw error;
  announceFriendsChanged();
}

export async function respondToInvite(id: string, accept: boolean) {
  const { error } = await supabase().rpc("respond_friend", { p_id: id, p_accept: accept });
  if (error) throw error;
  announceFriendsChanged();
}

export async function removeFriend(id: string) {
  const { error } = await supabase().rpc("remove_friend", { p_id: id });
  if (error) throw error;
  announceFriendsChanged();
}

export async function listFeed(): Promise<SharedEntry[]> {
  const { data, error } = await supabase().rpc("feed_entries");
  if (error) throw error;
  type Row = {
    entry_id: string;
    owner_id: string;
    owner_name: string;
    date: string;
    title: string;
    text: string;
    updated_at: string;
    corrections: CorrectionRow[] | null;
    photos: { id: string; storage_path: string; caption: string }[] | null;
  };
  const rows = (data ?? []) as Row[];
  // One call signs every photo link (friends may read these files, see friends-4.sql).
  const paths = rows.flatMap((r) => (r.photos ?? []).map((p) => p.storage_path));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase().storage.from("photos").createSignedUrls(paths, 60 * 60 * 6);
    signed?.forEach((u) => u.path && u.signedUrl && urls.set(u.path, u.signedUrl));
  }
  return rows.map((r) => ({
    entryId: r.entry_id,
    ownerId: r.owner_id,
    ownerName: r.owner_name,
    date: r.date,
    title: r.title,
    text: r.text,
    updatedAt: Date.parse(r.updated_at),
    corrections: (r.corrections ?? []).map(rowToRecord).sort((a, b) => a.createdAt - b.createdAt),
    photos: (r.photos ?? []).map((p) => ({ id: p.id, url: urls.get(p.storage_path) ?? "", caption: p.caption })).filter((p) => p.url),
  }));
}

/** Entries are visible to accepted friends unless hidden. */
export async function isEntryHidden(entryId: string): Promise<boolean> {
  const { data } = await supabase().from("entries").select("hidden_from_friends").eq("id", entryId).maybeSingle();
  return data?.hidden_from_friends === true;
}

export async function setEntryHidden(entryId: string, hidden: boolean) {
  const { error } = await supabase().from("entries").update({ hidden_from_friends: hidden }).eq("id", entryId);
  if (error) throw error;
}

/** Your name as friends see it (defaults to the start of your email). */
export async function saveDisplayName(userId: string, name: string) {
  const { error } = await supabase().from("profiles").update({ display_name: name.trim() || null }).eq("id", userId);
  if (error) throw error;
}

export async function getDisplayName(userId: string): Promise<string> {
  const { data } = await supabase().from("profiles").select("display_name").eq("id", userId).maybeSingle();
  return (data?.display_name as string | null) ?? "";
}

// ── Anstupsen: a friend who hasn't written yet gets a nudge on their Start page ──
export type NudgeResult = "sent" | "already" | "wrote" | "not_friends";
export type Nudge = { id: string; fromName: string; message: string };

export const NUDGE_MESSAGES = ["Schreib los, nur ein Satz!", "Na, schon geschrieben?", "Ich hab heute schon, du auch?", "Heute nur 5 Minuten, ok?"];

/** Records the nudge and, if the server can send email, emails it with your name. */
export async function sendNudge(friendUserId: string, message: string): Promise<{ result: NudgeResult; emailed: boolean }> {
  const { data } = await supabase().auth.getSession();
  const res = await fetch("/api/nudge", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify({ friendId: friendUserId, message }),
  });
  const body = (await res.json().catch(() => ({}))) as { result?: NudgeResult; emailed?: boolean };
  if (!res.ok || !body.result) throw new Error("nudge failed");
  return { result: body.result, emailed: !!body.emailed };
}

export async function listNudges(): Promise<Nudge[]> {
  const { data, error } = await supabase().rpc("my_nudges");
  if (error) throw error;
  return ((data ?? []) as { id: string; from_name: string; message: string }[]).map((r) => ({
    id: r.id,
    fromName: r.from_name,
    message: r.message,
  }));
}

export async function dismissNudge(id: string) {
  const { error } = await supabase().rpc("dismiss_nudge", { p_id: id });
  if (error) throw error;
}
