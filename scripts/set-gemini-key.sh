#!/bin/zsh
# Saves your Gemini API key into .env.local (git-ignored, server-only).
cd "${0:A:h}/.." || exit 1
print
print "Paste your Gemini API key and press Enter."
print "(Nothing will appear as you paste. That's normal.)"
read -rs "key?> "
print
key="${key//[[:space:]]/}"
if [[ -z "$key" ]]; then
  print "No key entered. Nothing was changed."
  exit 1
fi
print "GEMINI_API_KEY=$key" > .env.local
chmod 600 .env.local
print "✓ Key saved. A running site picks it up by itself."
