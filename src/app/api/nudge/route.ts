import nodemailer from "nodemailer";
import { supabaseAsUser, supabaseConfigured } from "@/lib/supabase";

/**
 * Nudge a friend: records the nudge (shown on their Start page) and, when email sending is set up,
 * emails it with the sender's name and message. Needs SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and
 * MAIL_FROM (a sender address verified at the email provider) in the server environment.
 */
export async function POST(request: Request) {
  if (!supabaseConfigured) return Response.json({ error: "not_configured" }, { status: 503 });
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "not_logged_in" }, { status: 401 });
  const sb = supabaseAsUser(token);
  const { data: auth, error: authError } = await sb.auth.getUser(token);
  if (authError || !auth.user) return Response.json({ error: "not_logged_in" }, { status: 401 });

  let body: { friendId?: unknown; message?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  if (typeof body.friendId !== "string") return Response.json({ error: "bad_request" }, { status: 400 });
  const message = typeof body.message === "string" ? body.message : "";

  const { data: result, error } = await sb.rpc("send_nudge", { p_friend: body.friendId, p_message: message });
  if (error) return Response.json({ error: "failed" }, { status: 500 });
  if (result !== "sent") return Response.json({ result, emailed: false });

  // The nudge is saved. Now the email, if it's set up; a failure here never undoes the nudge.
  let emailed = false;
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
  if (SMTP_HOST && SMTP_USER && SMTP_PASS && MAIL_FROM) {
    try {
      const { data } = await sb.rpc("nudge_email", { p_friend: body.friendId });
      const target = (data as { to_email: string; from_name: string }[] | null)?.[0];
      if (target) {
        const text = (message.trim() || "Schreib los, nur ein Satz!").slice(0, 140);
        const site = process.env.SITE_URL || request.headers.get("origin") || "https://tagebuch-phi.vercel.app";
        const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
        const mail = nodemailer.createTransport({
          host: SMTP_HOST,
          port: Number(SMTP_PORT ?? 587),
          secure: Number(SMTP_PORT) === 465,
          auth: { user: SMTP_USER, pass: SMTP_PASS },
        });
        await mail.sendMail({
          from: `"${target.from_name.replace(/"/g, "")} (via Tagebuch)" <${MAIL_FROM}>`,
          to: target.to_email,
          subject: `${target.from_name} hat dich angestupst`,
          text: `${target.from_name}: ${text}\n\nJetzt schreiben: ${site}`,
          html: `<div style="font-family:Georgia,serif;max-width:480px;margin:auto;padding:24px;background:#FFE27A;border-radius:12px;color:#141414">
<p style="font:600 13px Arial,sans-serif;margin:0 0 12px">${esc(target.from_name)} hat dich angestupst</p>
<p style="font-size:26px;line-height:1.25;margin:0 0 22px">${esc(text)}</p>
<a href="${esc(site)}" style="display:inline-block;background:#141414;color:#fff;text-decoration:none;font:600 14px Arial,sans-serif;padding:12px 22px;border-radius:999px">Jetzt schreiben</a></div>`,
        });
        emailed = true;
      }
    } catch (err) {
      console.error("Nudge email failed:", err);
    }
  }
  return Response.json({ result: "sent", emailed });
}
