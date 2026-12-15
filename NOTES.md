# Tagebuch — notes

## Status
- **Step 1 (done): Heute.** Today's writing page: German date, autosave, umlaut buttons and shortcuts, up to 4 photos with captions, mood and mood note, word count.
- **Step 2 (done, needs your key): Korrigieren.** Gemini checks the entry. The page shows:
  - a teacher's summary (praise, 1–3 things to focus on, estimated CEFR level, mistakes per 100 words)
  - your text with colour-coded underlines; click or hover one to see the fix and an English explanation
  - the corrected version beside it
  - a list of all corrections
- **Step 3 (done): Tagebuch.** An **Im Tagebuch speichern** button files today's entry into the journal and takes you straight there, with the entry highlighted. The journal is a Day One-style timeline grouped by month: date block, first lines, mood, word and mistake counts, and a photo thumbnail. Click an entry to see its text, photos and corrections.
- **Step 4 (built 3 Dec, needs your Supabase project): accounts.**
  - Log in with an email magic link (no password).
  - Entries, photos and corrections are saved to your account in Supabase, so they work in any browser you log into.
  - Every correction also stores its mistakes in a flat `mistakes` table, ready for the progress page.
  - `/api/correct` only works for logged-in users. It checks the text as saved in the database and saves the result itself.
  - Entries written in Chrome before accounts are copied into your account automatically on first login. The browser copies are kept, just in case.
- **Step 5 (done 6 Dec): deployed on Vercel.** See "Deploying" below.

## Set up your Gemini key (needed for corrections)
1. Go to **aistudio.google.com/apikey**, sign in with Google, and click **Create API key**.
2. In the `tagebuch` folder run `zsh scripts/set-gemini-key.sh`, paste the key and press Enter. Or put it in `.env.local` yourself as `GEMINI_API_KEY=your-key-here`. A running site picks up the change by itself.

New AI Studio keys start with `AQ.`. Some of them get rejected by Google with `401 ACCESS_TOKEN_TYPE_UNSUPPORTED`; that happened to the first key on 2 Dec. Creating a fresh key fixed it.

The key is only read by the server (`src/lib/gemini.ts`) and is never sent to the browser. `.env.local` is git-ignored. Optional: set `GEMINI_MODEL` to use a different model (default `gemini-3.8-flash`).

## Decisions so far
- **Stack:** Next.js 16 (App Router) + TypeScript, plain CSS Modules. No Tailwind, no state library.
- **Look (changed 3 Dec): "Herbstlicht".** Warm cream background, terracotta accent (#C2673E), sage, a dark floating toolbar. One font, DM Sans. Chosen from three branded options (Wiese, Herbstlicht, Notizbuch) on the design canvas. Red/orange/purple underlines are used only for corrections.
- **Layout (3 Dec): split view.** A Notion-style sidebar on every page: "Heute schreiben", Alle Einträge, Fortschritt, then the saved entries by month, the streak and the account. The app always opens on today.
- **Corrections view (3 Dec, v2):** a switch between Original · Mit Korrekturen · Korrigiert. Mistakes are underlined and numbered in the text; ONE correction at a time shows in a panel beside it that stays in view while you scroll (hover a word to preview, click to pin, ‹ › or the number chips to move). No long list underneath any more.
- **Level guess is generous and secondary:** Gemini is told to rate the range of language, not the number of slips, and to pick the higher level when torn. It adds one encouraging line on how close the text is to your goal. Shown as a small chip: "Ziel C1 · ≈ B2".
- **Goal level is also saved on the laptop**, so it sticks even if the database refuses it (e.g. before the A1–C2 SQL is run).
- **Start page and Ideenwand (4 Dec, round 2).** The Day One restyle was tried and reverted: the look is again "Notion pur" (white, teal-blue #0C6E99, DM Sans, dark floating toolbar) and the sidebar again lists the days down the side. New pages:
  - `/` **Start**: today's card on top. Nothing written yet: a big blank "Was ist heute passiert?" with three opening phrases, the streak ("Schreib heute, und es werden vier") and one large "Heute schreiben" button. Already started: your draft's first lines with "Noch etwas schreiben" (blue; opens the writing page on a new part, corrected parts folded beneath) and "Korrektur ansehen" (white), then "Drei Ausdrücke für heute" with "Damit schreiben" / "Zur Ideenwand" per phrase. Beside it: a month calendar, "Ausdruck des Tages" (only before you've written) and three notes from the Ideenwand (earlier entries are in the sidebar).
  - `/schreiben` **writing**: full page, no sidebar, "← Start" at the top, a white floating toolbar. Opening phrases or a grammar goal picked on Start are carried over; a note picked from the Ideenwand shows above the text.
  - `/ideenwand` **Ideenwand**: post-its for things you want to practise ("Üben") or talk about ("Erzählen"). "Damit schreiben" opens the writing page with that note. Notes are saved in the `wall_notes` table (SQL at the end of `supabase/schema.sql`, run it once). Until then they are kept on this laptop only.
  - Sidebar: as before (Heute schreiben, the days by month, streak, account), plus Start and Ideenwand in the menu.
- **Grammar prompts (4 Dec):** `src/lib/grammar.ts` has ~28 challenges (trennbare Verben, obwohl, Konjunktiv II …) by level. Start offers one as a chip, the writing page has a Thema | Grammatik | Ideenwand switch. Picking one shows a small "Heute üben" note above the text (remembered per day on this laptop). The chosen challenge is sent with the check: if you used it well, Gemini adds a green "Grammar goal:" mark; if not, it says nothing and it's never counted as a mistake.
- **Feedback is smaller (4 Dec):** the green box is one line of praise with "Mehr" for focus points, stats and goal note. The filter legend only lists kinds that occur.
- **Feedback is smaller (4 Dec):** the green box is one line of praise with "Mehr" for focus points, stats and goal note. The filter legend only lists kinds that occur.
- **Start of the day:** three optional writing ideas.
- **Levels (3 Dec):** A1–C2, chosen as your **goal** ("Ziel") in the toolbar, not a grade. Gemini corrects to that standard. Its guess of each text's level is still stored but shown small ("dieser Text ≈ B2"). C1/C2 corrections are strict and also flag anything a native speaker wouldn't say. Needs the `profiles_german_level_check` SQL at the bottom of `supabase/schema.sql` run once.
- **Corrections in parts (3 Dec):** after a correction, the corrected text stays (read-only, with a green line) and you write on underneath. "Neuen Teil korrigieren" sends only the new text to Gemini. Each part keeps its own correction; the corrections page shows them as Teil 1, Teil 2… "Alles bearbeiten" unlocks everything (changed text is checked again from that point on).
- **While correcting:** a card shows the steps and two German expressions to learn (30 idioms in `src/lib/phrases.ts`, picked to suit your goal level; no extra AI call).
- **Deleting entries:** a "Löschen" button on today's page and on past entries; it asks first, then deletes the entry, its photos (files too) and its corrections for good.
- **Saving to the Tagebuch** keeps you on the page; the entry appears in the sidebar straight away.
- **Fortschritt** is drawn with plain SVG (no chart library): streak, latest level, mistakes per 100 words (last 5 checks vs the first ones), words, a line chart per corrected entry, writing days for the last 5 weeks, and the most common mistake types in the last 30 days.
- **AI: Google Gemini** (chosen 2 Dec). All AI code is in one file, `src/lib/gemini.ts`, so switching provider later only means replacing that file.
- **Speed (2 Dec):** checks take about 5 s. Gemini's strict schema mode took 18–66 s because it made the model think much longer, so the JSON shape is described in the instructions instead, with thinking set to LOW.
- **Corrections format:** Gemini returns JSON using the fixed category list from the spec. The server then checks every mistake:
  - it keeps the model's start/end offsets only if they really point at the quoted text, and otherwise finds the text itself
  - it drops any mistake it can't find in what you wrote
  - the full result is stored with the entry so stats can be recalculated later
- **Strictness by level:** A2 gentle, B1 normal, B2 thorough. Defaults to **B1**; change it with "Geprüft als" on the corrections page. It's remembered in the browser for now and moves to `users.german_level` later.
- **Underlines:** where a style tip overlaps a real mistake, the real mistake gets the underline. The tip still appears in the list.
- **Umlaut shortcuts:** `a"` → ä, `o"` → ö, `u"` → ü (and capitals), `s"` → ß. `ss` stays `ss`. Pressing `"` again straight after undoes it (ö → o"). They work in the rewrite box too.
- **Photos** are resized in the browser to ≤1600px JPEG.
- **Dark mode** follows the system setting.
- **One entry per day:** each entry is keyed by the local date.
- **Editing after correction:** allowed. The page shows the check is out of date and offers "Nochmal korrigieren". Every check is kept.
- **Corrections run only when you press the button**, never automatically.
- **No homework/rewrite step** (dropped 2 Dec at your request). The data model still allows a `rewrite` version if it's ever wanted.
- **Saving:** autosave keeps every keystroke safe. **Im Tagebuch speichern** is the deliberate "this entry is done" step, and only saved entries appear in the Tagebuch. After saving, changes to today's entry keep updating the saved one.

## Still to decide
- Your German level: A2, B1 or B2?

## Before deploying
- `/api/correct` now requires login. Note that anyone can **sign up** with the magic link. To keep it just you for now, turn off new sign-ups in Supabase (Authentication → Sign In / Providers → "Allow new users to sign up") **after** your own account exists.

## Set up Supabase (needed for login and saving)
1. Create a free project at **supabase.com** (name `tagebuch`, region e.g. Frankfurt). Keep the database password safe yourself.
2. **Create the tables:** in the project, open **SQL Editor → New query**, paste the whole of `supabase/schema.sql`, and press **Run**. It's safe to run again.
3. **Add the keys:** in the `tagebuch` folder run `zsh scripts/set-supabase-keys.sh` and paste:
   - the **Project URL** (Project Settings → Data API, looks like `https://abcdefgh.supabase.co`)
   - the **Publishable key** (Project Settings → API Keys, starts with `sb_publishable_`; the older "anon" key also works)

   Both are designed to be public: row-level security in `schema.sql` is what keeps entries private. Never use the **secret** / service-role key here.
4. **Login links:** under Authentication → URL Configuration, the Site URL should be `http://localhost:3000` for now (that's the default). Add the real web address there when we deploy.
5. Reload the site, enter your email, and open the link **in the same browser** (Chrome).

Free-tier note: Supabase's built-in email is rate-limited (a few login emails per hour). That's fine for one person; for sharing later, set up your own email provider (SMTP) in Supabase.

## You'll need to set up later
- **Vercel** account to deploy.

## Dependencies
- Added: `@google/genai` (Gemini), `@supabase/supabase-js` (auth, database, storage).
- Not used: `@supabase/ssr`. All data loads in the browser, and the one server route checks the login token directly, so cookie-based sessions aren't needed.
- Later (will ask first): `recharts` for progress charts.

## 3 Dec: design review pass
- One language rule: buttons, labels and headings are German only; explanations (why something is wrong, error messages, hints) are in English.
- Corrections: praise and "Übe als Nächstes" first, the error count small. Green double underlines mark things done well. Each kind of mistake has its own colour *and* line style (Grammatik solid blue, Wörter wavy amber, Schreibung dashed purple, Stil dotted grey). The legend shows counts and works as a filter. Tabs: Original · Markiert · Verbessert.
- Learning loop: in the side panel you can type the correction yourself ("Prüfen") and mark it "Verstanden" (remembered on this laptop).
- Header: one date, prev/next entry arrows, mood as a small chip, delete in a ⋯ menu.
- Delete one Teil: ⋯ on the Teil row cuts that part's text out of the entry and deletes its correction. Other parts stay.
- Writing a new Teil: the new part's box sits at the top ("Teil N · neu"); already-corrected parts are listed below it, newest first.
- Level: if the database still says "profiles_german_level_check", the SQL at the end of supabase/schema.sql hasn't been run. The goal level is kept on the laptop anyway, so C1/C2 stick; the database copy only matters for other devices.
- Not done yet: tappable focus drills, a trend vs last week in the summary.

## 3 Dec (later)
- Deleting a Teil is checked first: if cutting it would leave any other Teil without its correction, nothing is deleted and the menu says so.
- Mood ("Wie war dein Tag?") removed from the UI; old mood data stays in the database, unused.
- Day titles: your own title under the date. Needs the "title" column (SQL at the end of supabase/schema.sql); until then titles are kept on this laptop only.
- Feedback card: plain, no gradient or icon; praise first.
- Loading: a guess-the-meaning idiom quiz with score and streak.
- Less orange: orange only for the main action buttons and the logo; tabs, chips and charts are neutral or green.
- Removed the "type the correction yourself" practice. Later: practice built from your own recurring mistakes.

## 3 Dec: look is now "Notion pur"
- Chosen from the canvas (row F1). White pages, Notion's greys (ink #37352F, sidebar #F7F7F5, lines #E9E9E7), Notion blue #0C6E99 for the main action.
- Notion's regular / light pairs live in globals.css as --n-<colour> and --n-<colour>-l.
- Each day gets a tag colour (tagFor in src/lib/text.ts): sidebar date tiles, calendar days. Writing prompts and streak dots use the lights too.
- Corrections use Notion highlighter marks: light colour behind, underline style per kind (Grammatik blue solid, Wörter orange wavy, Schreibung purple dashed, Stil grey dotted, Gut gemacht green double). Feedback card is green light.

## Deploying (Vercel)
Live at **https://tagebuch-phi.vercel.app** (Vercel Hobby plan, deployed from this folder with the CLI).

- **Update the live site:** in this folder run `npx vercel deploy --prod`. The Vercel CLI isn't installed globally (no permission), so always use `npx vercel`. If it says you're logged out: `npx vercel login`.
- **Environment variables** (Production): `GEMINI_API_KEY` (sensitive), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Change one with `npx vercel env add NAME production`, then deploy again, because a change only applies to new deployments.
- **Supabase login redirect:** Authentication → URL Configuration needs Site URL `https://tagebuch-phi.vercel.app` and Redirect URL `https://tagebuch-phi.vercel.app/**` (keep the localhost one for local work). Without it the magic link goes back to localhost.
- `vercel link` added a `VERCEL_OIDC_TOKEN` line to `.env.local` and a `.vercel/` folder. Both are git-ignored and harmless.
- Starter notes on the Ideenwand are added once per account per browser (`seedStarterNotes` in `src/lib/wall.ts`).

## Latest update
See UPDATE-2026-12-06.md for the 6 Dec redesign, what is live, and what is open.
