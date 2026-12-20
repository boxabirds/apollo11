# usage: land.sh <clean tree> <message file>; commit, push, merge into the shared tree, install
set -e
T=$1;R=/Users/julian/expts/moonlander;cd $R
git reset -q
BASE=$(git rev-parse HEAD)
git --work-tree=$T add -A -- . ':!node_modules' 2>/dev/null || true
git diff --cached --stat | tail -1
git commit -q -F $2
git push -q origin main 2>&1 | grep -v moved || true
git diff --name-only --diff-filter=AM $BASE HEAD | while read -r f; do
  if [ ! -e "$f" ]; then mkdir -p "$(dirname "$f")"; cp "$T/$f" "$f"; continue; fi
  if git show $BASE:"$f" > /tmp/land-base 2>/dev/null; then
    if cmp -s "$f" /tmp/land-base; then cp "$T/$f" "$f"
    elif cmp -s "$f" "$T/$f"; then :
    elif git merge-file -p "$f" /tmp/land-base "$T/$f" > /tmp/land-out 2>/dev/null; then cp /tmp/land-out "$f"; echo "merged $f"
    else echo "CONFLICT $f"; fi
  else cmp -s "$f" "$T/$f" || echo "DIFFERS (new file) $f"; fi
done
rsync -a --exclude index.html --exclude '/*.js' $T/dist/ dist/ && rsync -a --include '/*.js' --exclude '*' $T/dist/ dist/ && cp $T/dist/index.html dist/index.html
curl -s http://127.0.0.1:4196/ | grep -o 'data-bundle="[^"]*"'
git log --oneline -1; git status -sb | head -1
