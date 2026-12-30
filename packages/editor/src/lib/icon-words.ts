// Icons are called in English, and looked for in Russian too: by what they are, or by what they are about.
import { retyped } from "@/lib/search"

/** How Russian words begin, and the parts of the names that go with them, the closest first. */
const WORDS = `
дом главн: home house
стрел: arrow chevron caret
лев влев назад: left back previous
прав вправ вперед дальше след: right forward next
вверх верх: up top
вниз низ: down bottom
кошел: wallet
карт: card map
банк: bank balance
деньг денег денеж финанс: money dollar coin cash wallet payments
плат оплат: card wallet money dollar receipt payment
рубл доллар сум: dollar money coin ruble
валют обмен: exchange currency convert swap
монет: coin
чек квитанц счет: receipt bill invoice
калькул: calculator calculate
процент: percent percentage
скидк акци купон: discount percent coupon ticket sale offer
тариф цен прайс: tag price dollar money receipt offer sell
ценник ярлык метк бирк тег: tag label offer sell
билет талон: ticket
подар бонус: gift giftcard redeem
наград приз кубок: award cup trophy medal premium events
корон: crown
магазин: shop store storefront
покуп заказ: bag cart shopping basket
корзин: basket cart trash bin
товар продукт коробк посылк: box package product
склад архив: archive box warehouse
достав груз: truck delivery shipping
машин авто: car
парков стоян: parking car
автобус: bus
поезд метро: train subway tram
самолет полет: airplane plane flight
корабл лодк: ship boat
велосип: bicycle bike
мотоцик скутер: motorcycle scooter
топлив бензин заправ: gas fuel
заряд батаре аккумул: battery charging plug
дорог маршрут путь: route routing road
светофор: traffic
шлагбаум ворот: gate barrier
въезд: login enter gate car
выезд: logout exit gate car
колес руль: wheel steering driving
мест адрес локац точк располож: location pin map marker gps place
навиг компас: compass gps map navigation
мир глоб планет земл: global globe world earth public
язык перевод: language translate global
здан офис компан организац юрлиц: building office company briefcase business apartment
арендат: briefcase building user
портф бизнес: briefcase work business
человек люд пользов профил клиент сотруд аккаунт посетит: user users profile person people account
групп команд: people users group team
друз: people users
контакт: contact user call phone
доступ ключ: key lock
парол: password lock key
замок замк блокир: lock
разблок открыт: unlock open
щит безопас защит защищ охран шифр зашифр: shield security lock key
диск накопит: disk drive driver storage save
права роль роли: shield key lock
глаз просмотр показ видн: eye visibility view
скры: eye slash hide visibility off
поиск искат найти лупа: search magnif find
фильтр: filter funnel tune
сортир порядок: sort arrow
список перечень: list task menu
меню: menu more
сетк плитк раздел категор: grid category element
таблиц: table grid
колонк: column
строк: row
настро параметр шестер: setting settings gear cog slider candle
инструмент ремонт обслужив: tool wrench repair hammer setting handyman construction
добав плюс созда нов: add plus new
минус убав: minus
удал мусор: trash delete remove bin
закры крест отмен: close cancel cross x xmark clear
галоч готов успех провер подтв: tick check verify done success verified
предупр вниман опасн: warning danger alert exclamation
ошибк: danger warning error bug
запрет нельзя стоп: forbidden ban slash stop
информ справк подроб: info information
помощ вопрос поддерж: question help support headphone message
ссылк: link
скача загруз выгруз: download upload import export
импорт: import
экспорт: export
обнов повтор перезагр: refresh rotate repeat reload sync
истори: clock history timer
правк редакт измен карандаш напис: edit pen pencil
копир копия дубл: copy duplicate
вырез ножниц: scissor cut
вставк: paste clipboard
печат принтер: print printer
сохран дискет: save disk archive
закладк: bookmark archive
избран звезд рейтинг отзыв: star favorite
сердц нрав лайк: heart like favorite
палец: like dislike thumb finger
календар дат день месяц: calendar date event today
час врем: clock time timer watch schedule
таймер секундом: timer stopwatch
будильник: alarm clock
телефон звон трубк: call phone
мобильн смартфон: mobile phone smartphone
почт письм: mail sms envelope email
сообщ чат перепис комментар смс: message chat comment sms
уведом колокол оповещ: notification bell
отправ: send paperplane
получ входящ: receive inbox
подел: share
вложен скрепк прикреп: attach clip paperclip
файл документ бумаг договор: document file paper doc description article
папк: folder
заметк запис: note edit
задач дел: task list tick note
книг чтен: book
картинк фото изображ галере: image gallery picture photo
камер: camera video
видео фильм: video film play
музык песн: music audio
микрофон голос: microphone mic voice
звук громк динам: volume sound speaker
наушник: headphone
воспроизв плей пуст: play
пауз: pause
график диаграм статист аналит отчет показат: chart graph diagram stat trend activity presentation presention analytics insights monitoring
рост тренд: trend trending up chart
активн пульс: activity pulse
цел мишен: target focus bullseye crosshairs scope
ракет запуск старт: rocket
лампоч иде: lamp bulb light idea
молни энерг электр быстр: flash zap bolt energy electric
солнц светл: sun light sunny
лун ноч темн: moon night nightlight dark
облак погод: cloud weather
дожд: rain umbrella thunderstorm
снег мороз: snow snowflake snowing cold
вод капл: drop water
огон огн плам: fire flame
лист раст дерев природ: tree leaf plant nature
цвет палитр краск: color palette paint brush
кист: brush paint
пипет: dropper picker
размер развер увелич полноэкр: maximize expand zoom size
уменьш сверн: minimize collapse shrink
перетащ двиг перемещ: move drag grip arrow
еще многоточ: more dots ellipsis
код програм разраб: code program terminal command
сервер хостинг: server dns storage
баз данн: data database storage
компьют монитор экран: monitor computer screen desktop
ноутбук: laptop
клавиат: keyboard
мыш курсор указат: mouse cursor pointer
сканер штрихкод: scan barcode
сет вайфай интернет: wifi global network
вход войти: login signin enter
выход выйти: logout signout exit
выключ питан: power off
переключ: toggle switch
игр: game gamepad controller gamecontroller esports videogame
робот: robot bot android toy
маги волшеб умн: magic wand spark star
здоров медиц врач больниц: health hospital heart medical
еда ресторан обед кухн: food restaurant dining fastfood utensils coffee cup
кафе кофе чай: coffee cup cafe tea food restaurant
школ учеб образов: teacher school book education graduation
дет ребен смайл радост: happy smile emoji baby child
флаг: flag
круг: circle
квадрат: square
треуг: triangle
линия: line minus
слои слой: layer
решет: hash
пазл: puzzle component
аптек лекарств таблет: pharmacy pill medication medicine
собак кошк питом живот: pet pets paw dog cat animal
спорт мяч футбол: sport ball soccer football basketball fitness
фитнес трениров гантел: fitness dumbbell gym barbell
душ ванн туалет: shower bath toilet
кроват спал гостин отел: bed sleep hotel
диван кресл мебел: sofa couch chair armchair weekend
одежд рубаш футболк вешал: shirt clothes hanger checkroom
красот салон спа: spa beauty scissor cut face
телевиз: tv television monitor
такси: taxi car
паспорт удостовер: passport badge card
семь: family people
рук ладон: hand
рукопож сделк сделок партнер: handshake people
подписк: subscription card
кнопк: button
двер: door
окн: window
уборк чист: clean broom
`

const ROWS = WORDS.trim().split("\n").map((row) => row.split(": ").map((side) => side.split(" ")))
const STEMS = ROWS.flatMap(([stems, parts]) => stems.map((stem): [stem: string, parts: string[]] => [stem, parts]))

const plain = (text: string) => text.toLowerCase().replaceAll("ё", "е")
const wordsIn = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

const isRussian = (word: string) => /[а-я]/.test(word)
/** What a word may be called among icons: "платежи" begins with "плат", and "пла" may go on as "платежи" while it is typed. */
function partsFor(word: string, typing = false): string[] {
  const [begun, fits] = [STEMS.filter(([stem]) => typing && word.length > 2 && stem.startsWith(word)), STEMS.filter(([stem]) => word.startsWith(stem) && word.length - stem.length < 8)]
  // "вход" is that word, and "входящие" only begins with it.
  begun.sort(([a], [b]) => a.length - b.length)
  const most = Math.max(...fits.map(([stem]) => stem.length))
  return [...new Set((begun.length ? begun : fits.filter(([stem]) => stem.length === most)).flatMap(([, parts]) => parts))]
}

const split = new Map<string, string[]>()
/** `ArrowCircleLeft2` is "arrow", "circle", "left" and "2", and so is `arrow_circle_left_2`. */
const partsOf = (name: string) => {
  if (!split.has(name)) split.set(name, name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2").toLowerCase().split(/[ _]+/))
  return split.get(name)!
}

/** So long is a part that nothing else is likely to begin with it: "car" is no "card". */
const SURE = 5
/** How well a part of a name fits what is typed, which may not be finished yet, or what a Russian word is called. */
const typedAs = (part: string, one: string) => (part === one ? 3 : part.startsWith(one) ? 2 : one.length > 2 && part.includes(one) ? 1 : 0)
const calledAs = (part: string, one: string) => (part === one || part === `${one}s` ? 3 : one.length >= SURE && part.startsWith(one) ? 2 : 0)

/** How well the names of an icon fit one word. What the word is called first counts more. */
function fit(names: string[], word: string): number {
  const [wanted, how] = isRussian(word) ? [partsFor(word, true), calledAs] : [[word], typedAs]
  return Math.max(0, ...names.flatMap((name) => partsOf(name).flatMap((part) => wanted.map((one, i) => how(part, one) * 20 - i))))
}

const inParts = (names: string[]) => partsOf(names[0]).length
/** Icons that fit all the words, the best first. Of equals the plainest one is the first: `Car` before `CarFront`. */
function rated(all: string[][], words: string[]): string[][] {
  const found = words.length ? all.map((names) => ({ names, how: Math.min(...words.map((word) => fit(names, word))) })).filter((f) => f.how > 0) : []
  return found.sort((a, b) => b.how - a.how || inParts(a.names) - inParts(b.names)).map((f) => f.names)
}

/** Finds icons by their names or by Russian words, in either layout of the keyboard. */
export function findIcons(all: string[][], typed: string): string[][] {
  const found = rated(all, wordsIn(typed))
  return found.length ? found : rated(all, wordsIn(retyped(typed)))
}

/** A shape around an icon says nothing about it, and neither does the way in which it is drawn. */
const SHAPES = /^(circle|square|rounded|round|sharp|outlined?|filled|icon|\d+|.{1,2})$/
/** What else an icon that is called so may be about: next to a lock there are keys and shields. */
const kinOf = (part: string) => [part, ...ROWS.flatMap(([, parts]) => (parts.includes(part) ? parts : []))]

/** Icons about the same as these words, and as the icon that is there: of everything that they may be called one, then a second one, and so on. */
export function iconsAbout(all: string[][], text: string, now: string | undefined, most: number): string[][] {
  const said = wordsIn(text).filter((word) => word.length > 2).flatMap((word) => (isRussian(word) ? partsFor(word) : [word]))
  const kin = now ? partsOf(now).filter((part) => !SHAPES.test(part)).flatMap(kinOf) : []
  const each = [...new Set([...said, ...kin])].map((part) =>
    all.filter((names) => names.some((name) => partsOf(name).some((one) => calledAs(one, part) === 3))).sort((a, b) => inParts(a) - inParts(b))
  )
  const rows = Array.from({ length: Math.max(0, ...each.map((list) => list.length)) }, (_, i) => each.flatMap((list) => list[i] ? [list[i]] : []))
  return [...new Set(rows.flat())].slice(0, most)
}
