#!/bin/bash
# merge-into.sh <target tree> <source tree> <base commit>: bring the source tree's changes since the base into the target tree (3-way, per file).
A=$1; B=$2; BASE=$3
cd /Users/julian/expts/moonlander
(cd "$B" && find . -path ./node_modules -prune -o -path ./dist -prune -o -path ./.git -prune -o -path ./.local -prune -o -type f -print) | sed 's#^\./##' | while read f; do
  if git cat-file -e "$BASE:$f" 2>/dev/null; then
    git show "$BASE:$f" > /tmp/mi-base 2>/dev/null
    if cmp -s /tmp/mi-base "$B/$f"; then continue; fi
    if [ ! -e "$A/$f" ]; then echo "MISSING-IN-TARGET $f"; continue; fi
    if cmp -s /tmp/mi-base "$A/$f"; then cp "$B/$f" "$A/$f"; echo "copied $f"
    elif cmp -s "$A/$f" "$B/$f"; then :
    elif git merge-file "$A/$f" /tmp/mi-base "$B/$f" 2>/dev/null; then echo "merged $f"; else echo "CONFLICT $f"; fi
  else
    if [ -e "$A/$f" ]; then cmp -s "$A/$f" "$B/$f" || echo "BOTH-ADDED-DIFFER $f"; else mkdir -p "$(dirname "$A/$f")"; cp "$B/$f" "$A/$f"; echo "added $f"; fi
  fi
done
