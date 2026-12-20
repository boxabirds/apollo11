# usage: qtest.sh <tree> <name>: run the full suite on quintus in its own directory
timeout 400 rsync -a --delete --exclude node_modules --exclude .git --exclude dist $1/ quintus:moonlander-$2/ && ssh -n -o BatchMode=yes quintus "cd ~/moonlander-$2; ln -sfn ~/moonlander-check/node_modules node_modules; nohup npm test > /tmp/$2-test.log 2>&1 &"
until [ "$(ssh -n -o BatchMode=yes -o ConnectTimeout=20 quintus "tail -12 /tmp/$2-test.log | grep -c 'duration_ms [0-9]'" 2>/dev/null || echo 0)" -gt 0 ]; do sleep 45; done
ssh -n -o BatchMode=yes quintus "grep '^✖' /tmp/$2-test.log | sort -u; tail -12 /tmp/$2-test.log | grep -E '^ℹ (pass|fail)'"
