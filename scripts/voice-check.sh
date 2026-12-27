cd "$(dirname "$0")/.."; ARCH=$1; W=$RUNNER_TEMP/v; mkdir -p "$W"; T=packages/desktop/whisper/$ARCH/whisper-cli
node -e "
process.env.TASWEER_WHISPER='$PWD/$T'; process.env.TASWEER_HOME='$W/h';
import('$PWD/packages/tasweer/src/speech.js').then(async (s) => { const t=Date.now(); await s.getSpeech(()=>{}); console.log('model', Date.now()-t) })"
M=$(ls "$W"/h/speech/*.bin)
p() { say -v Milena ${3:-} -o "$W/$1.aiff" "$2"; afconvert -f WAVE -d LEI16@16000 -c 1 "$W/$1.aiff" "$W/$1.wav"; }
p 1 "Замени эту кнопку на компонент Button из дизайн-системы, а карточки поставь в два столбца."
p 2 "Поставь Card в три колонки, а на телефоне в одну, и убери Badge рядом с заголовком."
p 3 "Сделай отступы как в соседнем блоке, цвет возьми из токена primary, а не чёрный."
p 4 "Замени эту кнопку на компонент Button из дизайн-системы, а карточки поставь в два столбца. Замени эту"
A="Правка сайта. Badge, Button, Card, Input, Label, outline, primary."
B="Замени кнопку на Button, карточку на Card, поле на Input. Вариант outline, цвет primary. Компоненты: Badge, Label."
run() { n=$1; f=$2; shift 2; s=$(date +%s); r=$("$T" -m "$M" -f "$W/$f.wav" -l ru -nt -np "$@" 2>/dev/null | tr '\n' ' '); echo "R $n $f $(( $(date +%s)-s ))s |$r"; }
for f in 1 2 3 4; do run none $f; run list $f --prompt "$A"; run talk $f --prompt "$B"; done
run talk-mc0 4 -mc 0 --prompt "$B"; run list-mc0 4 -mc 0 --prompt "$A"
