#!/bin/bash
# run after adding/replacing any sprite sheet PNG — converts to webp beside it
cd "$(dirname "$0")/../public/reader/sprites" || exit 1
for f in *-sheet.png; do
  [ "$f" -nt "${f%.png}.webp" ] || [ ! -f "${f%.png}.webp" ] || continue
  cwebp -q 95 -alpha_q 100 -mt "$f" -o "${f%.png}.webp" 2>/dev/null && echo "optimized $f"
done
