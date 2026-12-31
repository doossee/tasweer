// Why an app does not come to its first page, in words that help: for the person, and for Claude, who is asked to put it right.

const LONG = 2000
const short = (text, most) => (text.length > most ? `${text.slice(0, most)}…` : text)

/** @typedef {{ state: 'failed' | 'waits', problem?: string | null, files?: string[], said?: string[], hasPast?: boolean }} Start as the page of the app knows it, see mirror.js */

/**
 * What Claude hears of an app that has ended before its first page, or that waits there for something that does not come.
 * @param {Start} start
 * @param {boolean} isOnlyThere whether the project is made for phones alone
 * @param {string[]} [without] packages whose part for browsers could not be built, and the app goes without it
 * @returns {{ text: string, again: string, details: string }} the words of the talk, those for the next time, and what the person does not have to read
 */
export function stuck({ state, problem, files = [], said = [], hasPast = false }, isOnlyThere, without = []) {
  const waits = state === 'waits' && !problem
  return {
    text: waits ? 'Первого экрана приложения всё нет: похоже, оно чего-то ждёт. Найди, чего, и исправь.' : 'Приложение останавливается до первого экрана. Найди причину и исправь.',
    again: waits ? 'Первого экрана всё ещё нет, приложение чего-то ждёт.' : 'Приложение всё ещё останавливается до первого экрана.',
    details: [
      `Приложение открыто в Tasweer, а там оно работает в браузере. ${isOnlyThere ? 'Собирали его только для телефона. ' : ''}kIsWeb в нём true, а Platform и defaultTargetPlatform отвечают как на телефоне. Файлы, папки и базы данных у него есть, они лежат в браузере и остаются до следующего запуска. Вместо плагинов телефона отвечает Tasweer: разрешения даны, а контактов, покупок и уведомлений нет. Плагины, которых он не знает, отвечают null или false.`,
      problem && `Ошибка: ${short(String(problem), LONG)}`,
      files.length > 0 && `Место в коде, от ближнего к дальнему: ${files.slice(0, 8).join(', ')}`,
      said.length > 0 && `Что приложение написало в консоль до этого:\n${short(said.join('\n'), LONG)}`,
      hasPast && 'Приложение здесь уже открывали, и в браузере лежит то, что оно тогда сохранило: базы, файлы, настройки. Если дело в них, так и скажи: человек очистит их одной кнопкой, и код менять не нужно.',
      without.length > 0 && `Эти пакеты для браузера не собираются, и здесь приложение идёт без них: ${without.join(', ')}. Чаще всего их версии не подходят к остальным.`,
      'Сделай так, чтобы в браузере приложение обходилось без того, что здесь не работает, и доходило до первого экрана, а на телефоне всё осталось как было. Обычно для этого хватает проверки kIsWeb вокруг запуска одного сервиса.',
    ].filter(Boolean).join('\n\n'),
  }
}

/** Code that is made by a program out of other code. Many keep it out of git, and a project that has just been fetched has none. */
const MADE = /\.(g|freezed|gr|config|gen|mapper|chopper|reflectable|mocks)\.dart$/
/** Files with keys and addresses, which git is not to have either. */
const SECRET = /(^|\/)\.env|secret|credential|firebase_options|api_?keys?\b/i

/**
 * Why an app cannot be made, where the tool of Flutter is of little help to the one who has only opened it.
 * @param {string} said all that the tool has said
 * @returns {{ text: string, code?: string } | null} with the `code` the window offers to do what the text says. Null when the first error says it best
 */
export function unmade(said) {
  const [, asset] = /No file or variants found for asset: (.+?)\.?$/m.exec(said) ?? /unable to locate asset entry in pubspec\.yaml: "(.+?)"/.exec(said) ?? []
  const [, lost] = /Error: Error when reading '(.+?)': No such file/.exec(said) ?? []
  const file = asset ?? lost
  if (file && MADE.test(file)) {
    return { text: `в проекте нет файла ${file}, его делает программа build_runner. Выполните dart run build_runner build в папке проекта и запустите снова.`, code: 'generate' }
  }
  if (file) {
    const where = asset ? 'Он назван в pubspec.yaml, и без него приложение не собирается.' : 'Его подключает код, и без него приложение не собирается.'
    return { text: `в проекте нет файла ${file}. ${where} ${SECRET.test(file) ? 'В таких файлах бывают ключи, поэтому в git их обычно не кладут: попросите' : 'Попросите'} его у разработчиков.` }
  }
  const [, lack] = /Couldn't resolve the package '(.+?)'/.exec(said) ?? []
  if (lack) return { text: `не установлен пакет ${lack}. Выполните flutter pub get в папке проекта и запустите снова.`, code: 'install' }
  // An older Flutter has written only a part of what the one that is there now asks for.
  if (/package_graph\.json/.test(said)) return { text: 'зависимости проекта установлены старой версией Flutter. Выполните flutter pub get в папке проекта и запустите снова.', code: 'install' }
  const [, only] = /([\w]+)-\d[^/\\\s]*[/\\]lib[/\\]\S*: Error: Dart library '[\w:]+' is not available/.exec(said) ?? []
  if (only) return { text: `пакет ${only} работает только на телефоне, а Tasweer показывает приложение в браузере, и с этим пакетом оно там не собирается.` }
  return null
}
