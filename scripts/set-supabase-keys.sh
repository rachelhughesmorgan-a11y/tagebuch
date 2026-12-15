#!/bin/zsh
# Saves your Supabase project URL and publishable key into .env.local,
# keeping anything else in there (like the Gemini key).
cd "${0:A:h}/.." || exit 1
print
print "Supabase: Project Settings → API Keys (and Data API for the URL)."
print
read -r "url?Project URL (https://….supabase.co): "
read -r "key?Publishable key (sb_publishable_… or the anon key): "
url="${url//[[:space:]]/}"
key="${key//[[:space:]]/}"
if [[ "$url" != https://*.supabase.co* || -z "$key" ]]; then
  print "That doesn't look right: the URL should look like https://abcdefgh.supabase.co. Nothing was changed."
  exit 1
fi
url="${url%/}"
touch .env.local
grep -v -e '^NEXT_PUBLIC_SUPABASE_URL=' -e '^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=' .env.local > .env.local.tmp
print "NEXT_PUBLIC_SUPABASE_URL=$url" >> .env.local.tmp
print "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$key" >> .env.local.tmp
mv .env.local.tmp .env.local
chmod 600 .env.local
print "✓ Supabase keys saved. Reload the site in Chrome."
