import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { problemsIn } from '../src/flutter/runner.js'
import { Shadow } from '../src/flutter/shadow.js'
import { shop } from './flutter.js'

const PAGE = 'lib/pages/words_page.dart'
const [RU, UZ] = ['lib/l10n/app_ru.arb', 'lib/l10n/app_uz.arb']
const page = (lines) => `import 'package:flutter/material.dart';

class LocaleKeys {
  static const back = 'nav.back';
}

class WordsPage extends StatelessWidget {
  const WordsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final words = AppLocalizations.of(context)!;
    final hello = words.hello('Анна');
    return Column(children: [
${lines.map((line) => `      ${line},\n`).join('')}    ]);
  }
}
`
const files = {
  [PAGE]: page(['Text(words.title)', 'Text(hello)', 'Text(words.cart(3))', 'Text(words.title)']),
  [RU]: '{\n  "@@locale": "ru",\n  "title": "Базар",\n  "hello": "Привет, {name}!",\n  "cart": "{n, plural, one{{n} товар} few{{n} товара} other{{n} товаров}}"\n}\n',
  [UZ]: '{\n  "@@locale": "uz",\n  "title": "Bozor",\n  "hello": "Salom, {name}!"\n}\n',
  'l10n.yaml': 'arb-dir: lib/l10n\n',
  'lib/l10n/app_localizations.dart': '// old\n',
}

test('фразы перевода узнаются в коде, как бы он их ни спрашивал', async () => {
  const { elements } = await shop({ [PAGE]: page([
    'Text(words.title)', 'Text(hello)', 'Text(context.l10n.back)', 'Text(S.of(context).next)', 'Text(S.current.next)',
    "Text('nav.title'.tr())", "Text('hello'.tr)", "Text(tr('nav.close'))", "Text(context.tr('nav.close'))", "Text(translate('status.$state'))", "Text(getTranslated(context, 'nav.open'))", 'Text(LocaleKeys.back.tr())',
    'FilledButton(onPressed: () => say(words.pressed), child: Text(words.press))',
    'Text(product.title)', "Text('Просто слова')", "Text(prices['title'])",
  ]) })
  const keys = elements(PAGE).filter((e) => e.tag !== 'Column').map((e) => e.phrases.join())
  assert.deepEqual(keys, ['title', 'hello', 'back', 'next', 'next', 'nav.title', 'hello', 'nav.close', 'nav.close', 'status.*', 'nav.open', 'nav.back', '', 'press', '', '', ''])
})

test('слова, которые код сам пишет заглавными, находятся такими, какие они в коде', async () => {
  const WORDS = 'lib/words.dart'
  const said = (words) => `class Words {\n  static const save = '${words}';\n  static const drink = 'tea';\n}\n`
  const lab = await shop({ ...files, [WORDS]: said('Сохранить'), [PAGE]: page(["Text('Готово'.toUpperCase())", 'Text(Words.save.toUpperCase())', "Text('добрый день'.capitalize())", 'Text(words.title.toUpperCase())', "Text(['ДА'].first)", "Text('Да'.toUpperCase())"]).replace("material.dart';", "material.dart';\n\nimport '../words.dart';") })
  const { project, code } = lab
  const find = async (text, keys = [], files = [PAGE]) => {
    const { phrases, literals } = await project.findWords({ text, keys, files, page: ['Базар'] })
    return [...phrases.map((p) => `${p.key}: ${p.values.ru}`), ...literals.map(({ file, line, name, index, was }) => [file, line, name, index, was])]
  }
  assert.deepEqual(await find('ГОТОВО'), [[PAGE, 17, null, 0, 'Готово']])
  assert.deepEqual(await find('СОХРАНИТЬ'), [[WORDS, 2, 'save', 0, 'Сохранить']])
  assert.deepEqual(await find('Добрый День'), [[PAGE, 19, null, 0, 'добрый день']])
  assert.deepEqual(await find('БАЗАР', ['title']), ['title: Базар'])
  assert.deepEqual(await find('ПРИВЕТ, АННА!'), ['hello: Привет, {name}!'])
  // Words that are written so come first, and no code makes such letters of others.
  assert.deepEqual(await find('ДА'), [[PAGE, 21, null, 0, undefined]])
  assert.deepEqual(await find('ГотОво'), [])
  // Where nothing around turns letters, words of some data are not those of the code.
  assert.deepEqual([await find('TEA', [], [WORDS]), await find('TEA')], [[], [[WORDS, 3, 'drink', 0, 'tea']]])
  await project.stage({ type: 'literal', file: WORDS, index: 0, was: 'Сохранить', value: 'Отправить' })
  assert.equal(code(WORDS), said('Отправить'))
})

test('фразу меняют на одном языке, и она знает, где ещё стоит', async () => {
  const { project, at, code } = await shop(files)
  const ids = [at(PAGE, 'Text', 0)]
  const { locale, phrases } = await project.findPhrases({ keys: ['title'], texts: ['Базар'], files: [PAGE], page: ['Базар', 'Привет, Анна!'], ids })
  assert.deepEqual([locale, phrases.length, phrases[0].uses, phrases[0].values], ['ru', 1, 2, { ru: 'Базар', uz: 'Bozor' }])
  const edit = { type: 'locale', ...phrases[0].at.ru, locale: 'ru', value: 'Лавка', ids }
  const done = await project.stage(edit)
  assert.deepEqual([done.files, done.shared], [[RU], { uses: 2, was: 'Базар' }])
  assert.match(code(RU), /"title": "Лавка"/)
  assert.deepEqual(project.behind().map((p) => p.left.map((l) => [l.locale, l.value])), [[['uz', 'Bozor']]])
  // Only this one is meant, and the other stays as it was.
  await project.stage({ ...edit, alone: 'Базар' })
  assert.match(code(PAGE), /Text\(words\.title2\),\n.*\n.*\n {6}Text\(words\.title\),/)
  assert.deepEqual([JSON.parse(code(RU)), JSON.parse(code(UZ))].map((all) => [all.title, all.title2]), [['Базар', 'Лавка'], ['Bozor', 'Bozor']])
})

test('то, чего код не подставляет, во фразу не поставить', async () => {
  const { project, code } = await shop(files)
  const at = { type: 'locale', space: 'lib/l10n/app', locale: 'ru' }
  await assert.rejects(project.stage({ ...at, path: ['title'], value: 'Базар {city}' }), /Код не знает, что подставить вместо \{city\}/)
  await project.stage({ ...at, path: ['hello'], value: '{name}, привет' })
  await project.stage({ ...at, path: ['cart_few'], value: '{n} штуки' })
  assert.deepEqual([JSON.parse(code(RU)).hello, JSON.parse(code(RU)).cart], ['{name}, привет', '{n, plural, one{{n} товар} few{{n} штуки} other{{n} товаров}}'])
})

test('вместе с переводом меняется код, который Flutter из него делает', { skip: process.platform === 'win32' }, async () => {
  const { project } = await shop(files)
  const sdk = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-sdk-'))
  fs.mkdirSync(path.join(sdk, 'bin'))
  // It makes one file that the project has and one that it does not.
  fs.writeFileSync(path.join(sdk, 'bin', 'flutter'), '#!/bin/sh\nset -e\n[ -f pubspec.yaml ]\ngrep title lib/l10n/app_ru.arb lib/l10n/app_uz.arb > lib/l10n/app_localizations.dart\necho more > lib/l10n/app_localizations_ru.dart\n', { mode: 0o755 })
  project.lib.packages.sdk = sdk
  await project.stage({ type: 'locale', space: 'lib/l10n/app', path: ['title'], locale: 'uz', value: "Do'kon" })
  const out = await project.output()
  assert.deepEqual(out.map((o) => [o.file, o.before === files[o.file]]), [[UZ, true], ['lib/l10n/app_localizations.dart', true]])
  assert.match(out[1].after, /app_ru\.arb: {2}"title": "Базар",\n.*app_uz\.arb: {2}"title": "Do'kon"/)
  // Without the tool the words are written all the same.
  project.lib.packages.sdk = path.join(sdk, 'nowhere')
  assert.deepEqual((await project.output()).map((o) => o.file), [UZ])
})

test('фраза, которую Flutter не прочитал, узнаётся по его словам', () => {
  assert.deepEqual(problemsIn('[app_ru.arb:title] ICU Lexing Error: Unexpected character.\n    Скидка } 20\n           ^\nError: Found syntax errors.\n'), [{ file: 'app_ru.arb', line: null, message: 'Lexing Error: Unexpected character.', phrase: 'title' }])
})

test('перевод вне lib пробуют в копии, а в проекте он остаётся прежним', async () => {
  const names = ['l10n/words/app_ru.arb', 'l10n/words/app_uz.arb']
  const { root, onDisk } = await shop({ [names[0]]: '{"title":"Базар"}', [names[1]]: '{"title":"Bozor"}', 'l10n/note.txt': 'note' })
  const dir = path.join(root, '.tasweer', 'flutter')
  const make = () => {
    const shadow = new Shadow({ root, dir, sdk: '/nowhere', name: 'shop', entry: 'lib/main.dart', scripts: ['/mirror.js'] })
    shadow.make({ takesArgs: false })
    return shadow
  }
  const isLink = (file) => fs.lstatSync(path.join(dir, file)).isSymbolicLink()
  const shadow = make()
  assert.equal(isLink('l10n'), true)
  shadow.put(new Map([[names[0], '{"title":"Лавка"}']]))
  assert.deepEqual([names[0], names[1]].map((file) => [fs.readFileSync(path.join(dir, file), 'utf8'), isLink(file), onDisk(file)]), [['{"title":"Лавка"}', false, '{"title":"Базар"}'], ['{"title":"Bozor"}', true, '{"title":"Bozor"}']])
  shadow.put(new Map([[names[0], null]]))
  assert.deepEqual([fs.existsSync(path.join(dir, names[0])), onDisk(names[0])], [false, '{"title":"Базар"}'])
  // The next time everything is the project's own again.
  make()
  assert.deepEqual([isLink('l10n'), onDisk(names[0]), onDisk(names[1]), onDisk('l10n/note.txt')], [true, '{"title":"Базар"}', '{"title":"Bozor"}', 'note'])
})
