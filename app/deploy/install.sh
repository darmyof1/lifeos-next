#!/usr/bin/env bash
# install.sh : puts the test service in ~/lifeos-next-service (its own copy of the code, its own store and invented state) and starts it with systemd for this user.
# Run again to update the code; the data is kept. It touches nothing of the five agents.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; DIR="$HOME/lifeos-next-service"; UNITS="$HOME/.config/systemd/user"
mkdir -p "$DIR/code" "$UNITS"; chmod 700 "$DIR"
for part in app bus; do rm -rf "$DIR/code/$part"; mkdir -p "$DIR/code/$part"; (cd "$REPO/$part" && tar cf - --exclude=node_modules --exclude=tests .) | (cd "$DIR/code/$part" && tar xf -); (cd "$DIR/code/$part" && npm ci --omit=dev --silent); done
rm -rf "$DIR/code/build"; mkdir -p "$DIR/code/build"; (cd "$REPO/build" && tar cf - --exclude=tests .) | (cd "$DIR/code/build" && tar xf -)   # the CIO (handover 71); no packages
git -C "$REPO" rev-parse HEAD > "$DIR/code/VERSION"
if [ ! -d "$DIR/data/workspaces" ]; then   # invented data only: the synthetic seed of the scratch copy
  python3 "$REPO/practice/mk.py" >/dev/null
  mkdir -p "$DIR/data/bus"
  for a in coo cos cho cfo clo; do mkdir -p "$DIR/data/workspaces/$a"; cp -r "$HOME/scratch59/seed/$a" "$DIR/data/workspaces/$a/state"; done
  cp "$HOME/scratch59/home/loop1/bus/reactions.json" "$DIR/data/bus/reactions.json"
fi
node "$DIR/code/app/seed-topics.mjs" "$DIR/data/workspaces" --missing   # new topic definitions; what stands there stays
cp "$REPO/app/deploy/stop.sh" "$REPO/app/deploy/remove.sh" "$DIR/"
sed "s#@NODE@#$(command -v node)#" "$REPO/app/deploy/lifeos-next.service" > "$UNITS/lifeos-next.service"
cp "$REPO/app/deploy/lifeos-next-watch.service" "$REPO/app/deploy/lifeos-next-watch.timer" "$UNITS/"
systemctl --user daemon-reload
systemctl --user enable --quiet lifeos-next.service lifeos-next-watch.timer
systemctl --user restart lifeos-next.service
systemctl --user restart lifeos-next-watch.timer
echo installed
