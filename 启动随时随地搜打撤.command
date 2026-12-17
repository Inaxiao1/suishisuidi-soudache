#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
if ! command -v node >/dev/null 2>&1 && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh" --no-use
  nvm use 24
fi
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)'; then
  echo "请先安装 Node.js 24，再打开游戏。"
  exit 1
fi
if [[ -f tools/build.mjs ]]; then
  if [[ ! -d node_modules ]]; then npm ci; fi
  npm run build
  cd output/online
fi
exec node app.mjs --open
