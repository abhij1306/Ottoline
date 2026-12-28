#!/bin/sh
# Copies this folder to a Sprite and restarts its two services. Needs SPRITES_TOKEN, or a proxy that adds it.
# Usage: scripts/deploy.sh SPRITE
set -eu
API="https://api.sprites.dev/v1/sprites/$1"; V='Sprites-Api-Version: 2026-12-01'; J='Content-Type: application/json'; T=$(mktemp)
call() { if [ -n "${SPRITES_TOKEN:-}" ]; then curl -fsS -H "Authorization: Bearer $SPRITES_TOKEN" -H "$V" "$@"; else curl -fsS -H "$V" "$@"; fi; }
tar czf "$T" --exclude=data --exclude=.git --exclude=node_modules -C "$(dirname "$0")/.." .
call -X PUT "$API/fs/write?path=/tmp/ottoline.tgz" -H 'Content-Type: application/octet-stream' --data-binary @"$T" > /dev/null; rm -f "$T"
# It is installed beside the running copy and swapped in at the end, so that visitors notice only a short restart.
call -X POST "$API/exec" -H "$J" -d '{"argv":["/bin/sh","-lc","mkdir -p /home/sprite/ottoline && rm -rf /home/sprite/ottoline.next && mkdir /home/sprite/ottoline.next && cd /home/sprite/ottoline.next && tar xzf /tmp/ottoline.tgz && npm ci --omit=dev --silent && cd /home/sprite/ottoline && find . -mindepth 1 -maxdepth 1 ! -name data -exec rm -rf {} + && find ../ottoline.next -mindepth 1 -maxdepth 1 -exec mv {} . \\; && rmdir ../ottoline.next && chown -R sprite /home/sprite/ottoline && echo installed"],"timeout_ms":180000}' | tail -c 400; echo
# Settings of this one Sprite, such as BOX_FOLDER, can be kept in data/env.
# One process answers on both ports, so the owner's service holds it and the visitors' service only names the other port.
call -X PUT "$API/services/http" -H "$J" -d '{"endpoint":{"port":8080,"protocol":"http"},"restart":"always","process":{"argv":["/bin/sh","-lc","set -a; [ ! -f data/env ] || . ./data/env; exec node server.js"],"cwd":"/home/sprite/ottoline"}}' > /dev/null
call -X PUT "$API/services/studio" -H "$J" -d '{"endpoint":{"port":3000,"protocol":"http"}}' > /dev/null
call -X POST "$API/services/http/restart" -H "$J" -d '{}' > /dev/null; echo restarted
