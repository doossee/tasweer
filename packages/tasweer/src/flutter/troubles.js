// Why an app does not come to its first page, in words that help: for the person, and for Claude, who is asked to put it right.
import path from 'node:path'
import { onShelf, SHELF } from './packages.js'
import { problemsIn } from './runner.js'

const LONG = 2000
const short = (text, most) => (text.length > most ? `${text.slice(0, most)}…` : text)

/** What is in the copy of the project beside its own code, see `shelfOf`. */
const BESIDE = `Код Flutter и пакетов, которые подключает приложение, лежит в папке ${SHELF}, в тех же версиях, что и в проекте: например, ${SHELF}/flutter/lib/src/material. Смотри в нём, что как называется и чего требует. Менять его нет смысла, в проект он не попадёт.`

/** @typedef {{ state: 'failed' | 'waits' | 'unbuilt', problem?: string | null, isLack?: boolean, files?: string[], said?: string[], hasPast?: boolean }} Start as the page of the app knows it, see mirror.js */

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
      BESIDE,
      'Сделай так, чтобы в браузере приложение обходилось без того, что здесь не работает, и доходило до первого экрана, а на телефоне всё осталось как было. Обычно для этого хватает проверки kIsWeb вокруг запуска одного сервиса.',
    ].filter(Boolean).join('\n\n'),
  }
}

/** So much of what is wrong Claude can read at once. */
const MUCH = 12_000
/** What the compiler stumbles over after all that is wrong in the code: its own places say nothing about that. */
const ITS_OWN = /^(Unhandled exception:|Unsupported operation: |#\d+ {2,})/m

/**
 * What Claude hears of an app that cannot be made with the code that is there.
 * @param {string} said all that the tool has said
 * @param {ReturnType<import('./packages.js').packagesOf>} packages
 * @returns {ReturnType<typeof stuck>}
 */
export function unbuilt(said, packages) {
  const errors = onShelf(said.slice(0, ITS_OWN.exec(said)?.index).trim(), packages)
  return {
    text: 'Приложение не собирается. Найди причины и исправь.',
    again: 'Приложение всё ещё не собирается.',
    details: [
      `Приложение открыто в Tasweer, он собирает его для браузера. Установлен Flutter${packages.version ? ` ${packages.version}` : ''}. Flutter пишет:\n${short(errors, MUCH)}`,
      'Чаще всего код написан для прежних версий Flutter или пакетов: что-то там теперь называется по-другому, требует других значений или убрано. Ошибок может быть больше, чем здесь: следующие Flutter видит, когда исправлены эти. Поэтому исправь то же самое и в других местах.',
      BESIDE,
      'Вид и работа приложения должны остаться прежними. Меняй только код приложения: версии пакетов и pubspec.yaml не трогай, собрать приложение ты не можешь, это сделает Tasweer после твоей правки.',
    ].join('\n\n'),
  }
}

/** A file that the settings of the app name, and that is not there. */
const namedIn = (said) => (/No file or variants found for asset: (.+?)\.?$/m.exec(said) ?? /unable to locate asset entry in pubspec\.yaml: "(.+?)"/.exec(said))?.[1] ?? null

/** What the tool has against the settings of the app, when it cannot read them. In the line before it says only that there is something. */
export const wrongIn = (said) => /^Error detected (?:in|while \w+) pubspec\.yaml:\s+(\S.*)$/m.exec(said)?.[1] ?? null

/**
 * What is to be done when an app that runs asks for a package or a file that is not there.
 * @param {string} said all that the tool has said
 * @param {(name: string) => boolean} has whether the project has a package
 * @param {string} pubspec the text of `pubspec.yaml`
 * @returns {string | null}
 */
export function lacks(said, has, pubspec) {
  const asset = namedIn(said)
  if (asset && !/This asset was included from package/.test(said)) return `В pubspec.yaml назван файл ${asset}, а в проекте его нет. Когда он появится, приложение соберётся само.`
  // The tool writes down only once how the plugins begin.
  if (/web_plugin_registrant\.dart:\d+:\d+: Error:/.test(said)) return 'Один из плагинов проекта теперь начинает работу по-другому. Откройте проект заново.'
  const [, name] = /: Error: Not found: 'package:([^/']+)\//.exec(said) ?? []
  if (!name || has(name)) return null
  const [why, how] = new RegExp(`^\\s+${name}\\s*:`, 'm').test(pubspec) ? [`Пакет ${name} не установлен.`, 'flutter pub get'] : [`Код берёт пакет ${name}, а в pubspec.yaml его нет.`, `flutter pub add ${name}`]
  return `${why} Выполните ${how} в папке проекта, и приложение соберётся само.`
}

/** Code that is made by a program out of other code. Many keep it out of git, and a project that has just been fetched has none. */
const MADE = /\.(g|freezed|gr|config|gen|mapper|chopper|reflectable|mocks)\.dart$/
/** Files with keys and addresses, which git is not to have either. */
const SECRET = /(^|\/)\.env|secret|credential|firebase_options|api_?keys?\b/i

/** `a`, `a и b`, `a, b и c`. Of many only the first ones. */
function listed(names, most = 4) {
  const shown = names.length > most ? [...names.slice(0, most - 1), `ещё ${names.length - most + 1}`] : names
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} и ${shown.at(-1)}` : shown[0]
}

/** Code from before Dart 3 cannot compare a choice with another one before the app runs, and since Flutter 3.50 every row does. */
const OF_OLD = /requires receiver constant/

/**
 * Why an app cannot be made, where the tool of Flutter is of little help to the one who has only opened it.
 * @param {string} said all that the tool has said
 * @param {{ root: string, packages: ReturnType<import('./packages.js').packagesOf> }} project
 * @returns {{ text: string, code?: string } | null} with the `code` the window offers to do what the text says. Null when the first error says it best
 */
export function unmade(said, { root, packages }) {
  const asset = namedIn(said)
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

  const own = packages.homeOf(path.join(root, 'lib', 'main.dart'))
  /** The package with the error, as far as it is another one than the app. What stands in its place here has its name too. */
  const nameOf = (one) => {
    const name = /\.dart_tool[\\/]tasweer[\\/](\w+)/.exec(one)?.[1] ?? packages.homeOf(path.resolve(root, decodeURI(one)))
    return name === own ? null : name
  }
  const problems = problemsIn(said).map((one) => ({ ...one, name: nameOf(one.file) }))
  const only = problems.find(({ name, message }) => name && /^Dart library '[\w:]+' is not available/.test(message))
  if (only) return { text: `пакет ${only.name} работает только на телефоне, а Tasweer показывает приложение в браузере, и с этим пакетом оно там не собирается.` }
  const flutter = `Flutter${packages.version ? ` ${packages.version}` : ''}`
  // Those of Flutter and those beside the project have no number, and a newer one is not to be had.
  const numberOf = (name) => {
    const dir = packages.dirs.get(name)?.root ?? ''
    return /[\\/]hosted[\\/]/.test(dir) ? path.basename(dir).slice(name.length + 1) : ''
  }
  const theirs = problems.filter(({ name }) => numberOf(name))
  // What the code of the app has against it may only come of them.
  if (theirs.length) {
    const names = [...new Set(theirs.map(({ name }) => `${name} ${numberOf(name)}`))]
    return { text: `приложение не собирается из-за ${names.length > 1 ? 'пакетов' : 'пакета'} ${listed(names)}. Чаще всего так бывает, когда пакеты старее, чем установленный ${flutter}: выполните flutter pub upgrade --major-versions в папке проекта и запустите снова. Версии в pubspec.yaml поменяются, а код под них потом поможет поправить Claude. Если не поможет, ${names.length > 1 ? 'эти пакеты работают' : 'этот пакет работает'} только на телефоне. Первая ошибка: ${theirs[0].message}`, code: 'upgrade' }
  }
  const old = problems.find(({ name, message }) => !name && OF_OLD.test(message))
  const language = old && packages.languageOf(path.resolve(root, old.file))
  if (Number.parseInt(language, 10) < 3) {
    return { text: `код проекта написан для Dart ${language}, и ${flutter} его уже не собирает (${old.file}, строка ${old.line}). В pubspec.yaml поменяйте sdk на ">=3.0.0 <4.0.0", выполните flutter pub get в папке проекта и запустите снова.` }
  }
  return null
}
