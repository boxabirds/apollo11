#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node > /dev/null; then
  candidates=("$HOME"/.nvm/versions/node/v*/bin/node(NOn))
  if (( ${#candidates} )); then export PATH="${candidates[1]:h}:$PATH"; fi
fi
if ! command -v node > /dev/null; then
  echo 'This launcher requires a local copy of Node.js.'
  read -k 1
  exit 1
fi
if [[ ! -f dist/index.html ]]; then
  npm run build || exit 1
fi
if curl -fsS --max-time 1 http://127.0.0.1:4196/ | grep -q 'Apollo 11'; then
  open -a "Google Chrome" http://127.0.0.1:4196/ || open http://127.0.0.1:4196/
  exit 0
fi
node scripts/serve.mjs &
server=$!
trap 'kill $server 2>/dev/null' EXIT
sleep 0.6
open -a "Google Chrome" http://127.0.0.1:4196/ || open http://127.0.0.1:4196/
echo "Keep this Terminal window open while playing. No internet connection is needed."
wait $server
