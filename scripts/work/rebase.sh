# usage: rebase.sh <tree> <old base>: bring a clean tree from an old base onto HEAD
cd /Users/julian/expts/moonlander
for f in $(git diff --name-only $2 HEAD); do
 git show HEAD:$f > /tmp/rb-o 2>/dev/null || continue
 mkdir -p $(dirname $1/$f)
 if ! git show $2:$f > /tmp/rb-b 2>/dev/null; then cp /tmp/rb-o $1/$f; continue; fi
 if [ ! -e $1/$f ] || cmp -s /tmp/rb-b $1/$f; then cp /tmp/rb-o $1/$f
 elif git merge-file $1/$f /tmp/rb-b /tmp/rb-o 2>/dev/null; then echo merged $f; else echo CONFLICT $f; fi
done
