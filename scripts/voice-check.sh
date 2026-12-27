set -x
cd "$(dirname "$0")/.."; ROOT=$PWD; ARCH=$1
APP="$ROOT/packages/desktop/out/Tasweer-darwin-$ARCH/Tasweer.app"; W=$RUNNER_TEMP/v; mkdir -p "$W"
codesign -d -r- "$APP"; codesign --verify --deep --strict --verbose=2 "$APP"; codesign -d --verbose=4 "$APP" 2>&1 | grep CDHash
file "$APP/Contents/Resources/whisper-cli"; codesign -v "$APP/Contents/Resources/whisper-cli"; otool -L "$APP/Contents/Resources/whisper-cli" | grep -v /System | grep -v /usr/lib
say -v Milena -o "$W/s.aiff" "Замени эту кнопку на компонент Button из дизайн-системы, а карточки поставь в два столбца."
afconvert -f WAVE -d LEI16@48000 -c 1 "$W/s.aiff" "$W/s.wav"
DB="$HOME/Library/Application Support/com.apple.TCC/TCC.db"
allow() { # what the person allowed to a version that had this requirement
  echo "$1" | csreq -r- -b "$W/req"; HEX=$(xxd -p "$W/req" | tr -d '\n')
  sqlite3 "$DB" "delete from access where client='dev.tasweer.desktop'; insert into access(service,client,client_type,auth_value,auth_reason,auth_version,csreq,indirect_object_identifier,flags) values('kTCCServiceMicrophone','dev.tasweer.desktop',0,2,2,1,X'$HEX','UNUSED',0)" || echo NO-TCC
  killall tccd 2>/dev/null; sleep 1
}
try() {
  rm -rf "$W/u"; open -n -a "$APP" --env TASWEER_USER_DATA="$W/u" --env TASWEER_HOME="$W/h" "$ROOT/apps/demo" --args --remote-debugging-port=9333 --use-fake-device-for-media-stream --use-file-for-fake-audio-capture="$W/s.wav" --no-sandbox --disable-features=AudioServiceSandbox
  node scripts/voice-check.mjs "$2"; echo "== $1: exit $?"; pkill -x Tasweer; sleep 3
}
allow 'identifier "dev.tasweer.desktop"'; try "allowed to an earlier version" text
MODEL=$(ls "$W"/h/speech/*.bin); afconvert -f WAVE -d LEI16@16000 -c 1 "$W/s.aiff" "$W/s16.wav"
time "$APP/Contents/Resources/whisper-cli" -m "$MODEL" -f "$W/s16.wav" -l ru -nt 2>&1 | grep -v "^$" | tail -60
