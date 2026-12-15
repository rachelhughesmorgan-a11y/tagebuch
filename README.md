# Tagebuch

A German diary for learners. You write a short entry each day, an AI teacher corrects it, and you watch your mistakes shrink over time. You can also share entries with friends and nudge each other to keep writing.

Live at https://tagebuch-phi.vercel.app

## What it does

- **Heute / Schreiben:** a daily writing page with autosave, a German date, umlaut shortcuts (`a"` → ä, `o"` → ö, `u"` → ü, `s"` → ß), up to 4 photos with captions, mood and word count.
- **Korrigieren:** Gemini checks the entry against your goal level (A1–C2). You get a short teacher's summary, colour-coded underlines, a correction panel with English explanations, and the corrected text. Long entries can be corrected in parts.
- **Tagebuch:** a timeline of saved entries by month, with photos, mood, and word and mistake counts.
- **Fortschritt:** streak, mistakes per 100 words, writing days and your most common mistake types, drawn in plain SVG.
- **Ideenwand and prompts:** post-it notes for things you want to practise or talk about, about 28 grammar challenges and 30 idioms to learn.
- **Freunde:** invite friends by email, see their entries and corrections in a feed, and nudge (*Anstupsen*) anyone who hasn't written today. Nothing is public, and each entry has a switch to hide it from friends.

## Tech

- Next.js 16 (App Router), React 19, TypeScript, CSS Modules
- [Supabase](https://supabase.com) for login (email magic link), database, photo storage and row-level security
- [Google Gemini](https://aistudio.google.com) for corrections (all AI code is in `src/lib/gemini.ts`)
- nodemailer for nudge emails

## Run it locally

Requires Node 20+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### Environment variables

Create `.env.local` (it is git-ignored). `scripts/set-gemini-key.sh` and `scripts/set-supabase-keys.sh` fill in the first three for you.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini key for corrections (server only) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (never use the secret/service-role key) |
| `GEMINI_MODEL` | Optional. Overrides the default model |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | SMTP settings for nudge emails |
| `UNLIMITED_EMAILS` | Optional. Comma-separated emails exempt from the daily correction limit |

### Database

In your Supabase project, open **SQL Editor** and run `supabase/schema.sql`. Then run the friends files in order: `friends.sql`, `friends-2.sql`, `friends-4.sql` (replaces `friends-3.sql`), `friends-5.sql`, `friends-6.sql`.

Corrections are limited to 5 per person per day (Berlin time).

## Deploy

The app runs on Vercel. Set the same environment variables in the Vercel project, add the live URL under Supabase → Authentication → URL Configuration, then:

```bash
npx vercel deploy --prod --yes
```

## More notes

- [NOTES.md](NOTES.md): design decisions and setup details
