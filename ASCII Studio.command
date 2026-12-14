#!/bin/zsh -l
# Double-click to open ASCII Studio. Close this window to quit it.
cd "${0:A:h}"
NODE=$(command -v node || ls -t ~/.nvm/versions/node/*/bin/node /opt/homebrew/bin/node 2>/dev/null | head -1)
[ -z "$NODE" ] && echo "Node.js is needed: https://nodejs.org" && exit 1
(sleep 1; open -a "Google Chrome" "http://localhost:4420" 2>/dev/null || open "http://localhost:4420") &
exec "$NODE" server.mjs
