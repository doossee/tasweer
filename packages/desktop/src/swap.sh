#!/bin/sh
# Puts the new version in the place of the old one. Runs on its own, because an app cannot
# replace itself while it is open. Until the new version has shown its window, the old one is kept.
# swap.sh <pid of the app> <the app> <the new app> <working folder> <new version> [open's --env arguments]
pid=$1 app=$2 new=$3 dir=$4 version=$5
shift 5
# Beside the app, so that on any disk it is a mere renaming, which cannot stop halfway.
old="$(dirname "$app")/.Tasweer-previous.app"
log() { echo "$(date '+%F %T') $1" >> "$dir/log.txt"; }

n=0
while kill -0 "$pid" 2>/dev/null; do
  n=$((n + 1))
  if [ $n -gt 150 ]; then log "the app did not quit"; exit 1; fi
  sleep 0.2
done

rm -rf "$old" "$dir/started"
if ! mv "$app" "$old"; then
  log "the old version cannot be moved"
  echo "$version" > "$dir/failed"
  open "$@" "$app"
  exit 1
fi
if ! mv "$new" "$app"; then
  log "the new version cannot be put in place"
else
  open "$@" "$app"
  n=0
  while [ ! -f "$dir/started" ] && [ $n -lt "${TASWEER_WAIT:-450}" ]; do
    n=$((n + 1))
    sleep 0.2
  done
  if [ -f "$dir/started" ]; then
    rm -rf "$old"
    log "updated to $version"
    exit 0
  fi
  log "$version did not start"
  pkill -9 -f "$app/Contents/" 2>/dev/null
fi

echo "$version" > "$dir/failed"
rm -rf "$app"
mv "$old" "$app"
open "$@" "$app"
exit 1
