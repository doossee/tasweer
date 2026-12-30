// Phrases that an app keeps in its code, and not in files for them.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { tongueIn } from '../src/dart/locales.js'
import { pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const PAGE = 'lib/page.dart'
/** What each phrase says, by its key: `{ title: { en: 'Market', ru: 'Рынок' } }`. */
const said = ({ project }) => Object.fromEntries(project.phrases().phrases.map((p) => [p.key, Object.fromEntries(Object.entries(p.layers).map(([locale, list]) => [locale, list.at(-1).value]))]))
/** Other words for a phrase, in one of its languages. */
const say = async ({ project }, key, locale, value, more = {}) => {
  const { space, path } = project.phrases().phrases.find((p) => p.key === key).layers[locale].at(-1)
  return project.stage({ type: 'locale', space, path, locale, value, ids: [], ...more })
}

const FLOW = 'lib/flutter_flow/internationalization.dart'
const flow = `import 'package:flutter/material.dart';

class FFLocalizations {
  static FFLocalizations of(BuildContext context) => throw '';
  String getText(String key) => (kTranslationsMap[key] ?? {})['ru'] ?? '';
}

final kTranslationsMap = <Map<String, Map<String, String>>>[
  // HomePage
  {
    'qxk3p1zr': {
      'ru': 'Лавка',
      'en': 'Market',
    },
    'b7d2m0sa': {
      'ru': 'Свежее',
      'en': '',
    },
  },
  // ProductCard
  {
    'k8f4n6wy': {
      'ru': 'Ещё \\$5',
      'en': 'More \\$5',
    },
  },
].reduce((a, b) => a..addAll(b));
`
const asked = (key) => `Text(FFLocalizations.of(context).getText('${key}' /* Market */))`

test('фразы FlutterFlow: у каждой свои языки, и меняется тот, который назван', async () => {
  const lab = await shop({ [FLOW]: flow, [PAGE]: pageWith(`Column(children: [${asked('qxk3p1zr')}, ${asked('k8f4n6wy')}])`, { imports: `import 'flutter_flow/internationalization.dart';\n` }) })
  const { project, at, code } = lab
  assert.deepEqual(said(lab), { qxk3p1zr: { ru: 'Лавка', en: 'Market' }, b7d2m0sa: { ru: 'Свежее', en: '' }, k8f4n6wy: { ru: 'Ещё $5', en: 'More $5' } })
  const { phrases, literals, locale } = await project.findWords({ text: 'Market', keys: ['qxk3p1zr'], files: [PAGE], page: ['Market', 'More $5'] })
  assert.deepEqual([locale, literals, phrases.map((p) => [p.key, p.values])], ['en', [], [['qxk3p1zr', { ru: 'Лавка', en: 'Market' }]]])
  // Words without a key are found too, and a string of the code that is a phrase is not named twice.
  const loose = await project.findWords({ text: 'More $5', files: [PAGE], page: [] })
  assert.deepEqual([loose.phrases.map((p) => p.key), loose.literals], [['k8f4n6wy'], []])

  await project.stage({ type: 'locale', ...phrases[0].at.en, locale: 'en', value: "Farmer's $1", ids: [at(PAGE, 'Text')] })
  await say(lab, 'k8f4n6wy', 'ru', 'Подробнее')
  await say(lab, 'b7d2m0sa', 'en', 'Fresh')
  assert.equal(code(FLOW), flow.replace(`'Market'`, `'Farmer\\'s \\$1'`).replace(`'Ещё \\$5'`, `'Подробнее'`).replace(`'en': ''`, `'en': 'Fresh'`))
  assert.deepEqual([project.edits.length, said(lab).qxk3p1zr.en], [3, "Farmer's $1"])
  // The same words as at first are no edit.
  await say(lab, 'qxk3p1zr', 'en', 'Market')
  assert.equal(project.edits.length, 2)
  assert.deepEqual(project.behind().map((p) => [p.own.map((e) => e.value), p.left.map((l) => l.locale)]), [[['Fresh'], ['ru']], [['Подробнее'], ['en']]])
})

test('одно место получает свою фразу на всех языках', async () => {
  const lab = await shop({ [FLOW]: flow, [PAGE]: pageWith(`Column(children: [${asked('qxk3p1zr')}, ${asked('qxk3p1zr')}])`, { imports: `import 'flutter_flow/internationalization.dart';\n` }) })
  const { project, at, code } = lab
  const done = await say(lab, 'qxk3p1zr', 'ru', 'Рынок', { ids: [at(PAGE, 'Text', 1)] })
  assert.deepEqual(done.shared, { uses: 2, was: 'Лавка' })
  await say(lab, 'qxk3p1zr', 'ru', 'Рынок', { ids: [at(PAGE, 'Text', 1)], alone: 'Лавка' })
  assert.match(code(PAGE), /getText\('qxk3p1zr' .*getText\('qxk3p1zr2' /)
  assert.match(code(FLOW), /'qxk3p1zr': \{\n {6}'ru': 'Лавка',\n {6}'en': 'Market',\n {4}\},\n {4}'qxk3p1zr2': \{\n {6}'ru': 'Рынок',\n {6}'en': 'Market',\n {4}\},\n {4}'b7d2m0sa'/)
})

test('фразы GetX: язык стоит над фразами, а сами они где угодно', async () => {
  const lab = await shop({
    'lib/lang/translations.dart': `import 'package:get/get.dart';
import 'en_us.dart';
import 'ru.dart' as ru;

class Messages extends Translations {
  @override
  Map<String, Map<String, String>> get keys => {
        'en_US': enUS,
        'ru_RU': ru.Words.all,
        'uz_UZ': {...common, 'cart': "Savat"},
      };
}

const common = {'title': 'Bozor'};
`,
    'lib/lang/en_us.dart': `import '../keys.dart';

const Map<String, String> enUS = {
  Keys.title: 'Market', // the name of the shop
  'cart': 'Cart'
};
`,
    'lib/lang/ru.dart': `class Words {
  static const _title = 'title';
  static Map<String, String> get all => {_title: r'Рынок $1', 'cart': '''Корзина'''};
}
`,
    'lib/keys.dart': `class Keys {\n  static const title = 'title';\n}\n`,
    [PAGE]: pageWith(`Column(children: [Text(Keys.title.tr), Text('cart'.tr)])`, { imports: `import 'package:get/get.dart';\nimport 'keys.dart';\n` }),
  })
  const { project, at, code } = lab
  assert.deepEqual(said(lab), { title: { en_US: 'Market', ru_RU: 'Рынок $1', uz_UZ: 'Bozor' }, cart: { en_US: 'Cart', ru_RU: 'Корзина', uz_UZ: 'Savat' } })
  const { phrases } = await project.findWords({ text: 'Market', keys: ['title'], files: [PAGE], page: ['Market', 'Cart'] })
  assert.deepEqual(phrases.map((p) => p.key), ['title'])
  await say(lab, 'title', 'en_US', 'Bazaar')
  await say(lab, 'title', 'ru_RU', "Базар '1'")
  await say(lab, 'title', 'uz_UZ', "Do'kon")
  await say(lab, 'cart', 'uz_UZ', 'Savatcha')
  await say(lab, 'cart', 'ru_RU', 'Моя корзина')
  assert.match(code('lib/lang/en_us.dart'), /\n {2}Keys\.title: 'Bazaar', \/\/ the name of the shop\n/)
  assert.match(code('lib/lang/ru.dart'), /\{_title: 'Базар \\'1\\'', 'cart': '''Моя корзина'''\}/)
  assert.match(code('lib/lang/translations.dart'), /'uz_UZ': \{\.\.\.common, 'cart': "Savatcha"\}/)
  assert.match(code('lib/lang/translations.dart'), /common = \{'title': 'Do\\'kon'\}/)
  // A new phrase goes to each language after the old one, on one line where the others are.
  await say(lab, 'cart', 'en_US', 'Basket', { ids: [at(PAGE, 'Text', 1)], alone: 'Cart' })
  assert.match(code('lib/lang/en_us.dart'), /'cart': 'Cart',\n {2}'cart2': 'Basket'\n\};/)
  assert.match(code('lib/lang/ru.dart'), /'cart': '''Моя корзина''', 'cart2': 'Моя корзина'\}/)
  assert.match(code(PAGE), /Text\('cart2'\.tr\)/)
})

test('фразы, собранные из нескольких карт, находят друг друга, даже если языки поделены по-разному', async () => {
  const lab = await shop({
    'lib/words.dart': `const homeEn = {'title': 'Market', 'hello': 'Hello'};
const cartEn = {'cart.title': 'Cart', 'cart.pay': 'Pay'};
const allRu = {'title': 'Рынок', 'cart.title': 'Корзина', 'cart.pay': 'Оплатить'};
class Localization {
  static const Map<String, Map<String, String>> _values = {
    'en': {...homeEn, ...cartEn},
    'ru': {...allRu},
  };
}
`,
  })
  assert.deepEqual(said(lab), { title: { en: 'Market', ru: 'Рынок' }, hello: { en: 'Hello', ru: '' }, 'cart.title': { en: 'Cart', ru: 'Корзина' }, 'cart.pay': { en: 'Pay', ru: 'Оплатить' } })
  await say(lab, 'cart.pay', 'en', 'Pay now')
  await say(lab, 'hello', 'ru', 'Привет')
  assert.match(lab.code('lib/words.dart'), /'cart\.pay': 'Pay now'\};\nconst allRu = \{'title': 'Рынок', 'cart\.title': 'Корзина', 'cart\.pay': 'Оплатить', 'hello': 'Привет'\};/)
})

test('язык может быть только в названии: карты, класса или файла', async () => {
  const lab = await shop({
    'lib/app_locale.dart': `mixin AppLocale {
  static const String title = 'title';
  static const Map<String, dynamic> EN = {title: 'Market'};
  static const Map<String, dynamic> KM = {title: 'ផ្សារ'};
}
`,
    'lib/languages/language_en.dart': `import 'languages.dart';\nclass LanguageEn extends Languages {\n  @override\n  String get welcome => 'Welcome';\n  String hello(String name) => 'Hello, $name';\n}\n`,
    'lib/languages/language_uz.dart': `import 'languages.dart';\nclass LanguageUz extends Languages {\n  @override\n  String get welcome {\n    return 'Xush kelibsiz';\n  }\n}\n`,
    'lib/languages/languages.dart': `abstract class Languages {\n  String get welcome;\n}\n`,
    'lib/i18n/english.dart': `const Map<String, String> words = {'bye': 'Bye'};\n`,
    'lib/i18n/russian.dart': `const Map<String, String> words = {'bye': 'Пока'};\n`,
    // All of them in one file, and nothing there but classes.
    'lib/texts.dart': `abstract class Texts {\n  String get enter;\n}\nclass TextsRu extends Texts {\n  String get enter => 'Войти';\n}\nclass TextsUz extends Texts {\n  String get enter => 'Kirish';\n}\n`,
    [PAGE]: pageWith(`Text(Languages.of(context).welcome)`),
  })
  assert.deepEqual(said(lab), { title: { en: 'Market', km: 'ផ្សារ' }, welcome: { en: 'Welcome', uz: 'Xush kelibsiz' }, bye: { en: 'Bye', ru: 'Пока' }, enter: { ru: 'Войти', uz: 'Kirish' } })
  await say(lab, 'welcome', 'uz', 'Salom')
  assert.match(lab.code('lib/languages/language_uz.dart'), /return 'Salom';/)
  // A class for a language has no room for a new phrase that the others know nothing of.
  const done = await say(lab, 'welcome', 'en', 'Hi', { ids: [lab.at(PAGE, 'Text')], alone: 'Welcome' })
  assert.deepEqual([done.files, lab.code(PAGE).includes('welcome2')], [['lib/languages/language_en.dart'], false])
})

test('слова на нескольких языках прямо в данных', async () => {
  const lab = await shop({
    'lib/data.dart': `final goods = [
  {
    'id': 'honey',
    'name': {'ru': 'Мёд', 'uz': 'Asal'},
    'parts': [
      {'title': {'ru': 'Липа', 'uz': 'Jo\\'ka'}},
    ],
  },
  Good(name: {'ru': 'Хлеб'}, price: 5),
];
const languages = {'ru': 'Русский', 'uz': "O'zbek"};
const title = {'ru': 'Рынок', 'uz': 'Bozor'};
const units = {'id': 'шт', 'no': 'кг'};
`,
  })
  assert.deepEqual(said(lab), { name: { ru: 'Мёд', uz: 'Asal' }, 'parts.0.title': { ru: 'Липа', uz: "Jo'ka" }, title: { ru: 'Рынок', uz: 'Bozor' } })
  await say(lab, 'parts.0.title', 'ru', 'Липовый')
  await say(lab, 'title', 'uz', "Do'kon")
  assert.match(lab.code('lib/data.dart'), /'title': \{'ru': 'Липовый', 'uz': 'Jo\\'ka'\}[\s\S]*const title = \{'ru': 'Рынок', 'uz': 'Do\\'kon'\};/)
})

test('рядом с кодом, который Flutter делает из переводов, может лежать и свой', async () => {
  const made = (name) => `class ${name} extends AppLocalizations {\n  String get title => '${name.slice(-2)}';\n}\n`
  const lab = await shop({
    'l10n.yaml': 'arb-dir: lib/l10n\n', 'lib/l10n/app_ru.arb': '{"title": "Рынок"}', 'lib/l10n/app_localizations.dart': 'abstract class AppLocalizations {}\n',
    'lib/l10n/app_localizations_ru.dart': made('AppLocalizationsRu'), 'lib/l10n/app_localizations_uz.dart': made('AppLocalizationsUz'),
    'lib/l10n/errors.dart': `const errors = {'lost': {'ru': 'Нет связи', 'uz': "Aloqa yo'q"}};\n`,
  })
  assert.deepEqual(['app_localizations', 'app_localizations_ru', 'app_localizations_uz', 'errors'].map((name) => lab.project.isModule(`lib/l10n/${name}.dart`)), [false, false, false, true])
  assert.deepEqual(said(lab), { title: { ru: 'Рынок' }, lost: { ru: 'Нет связи', uz: "Aloqa yo'q" } })
})

test('код, который инструмент сделал из переводов, говорит то же самое сразу', { skip: process.platform === 'win32' }, async () => {
  const words = (title, enter) => JSON.stringify({ login: { title, enter } }, null, 2)
  const loader = 'lib/generated/codegen_loader.g.dart'
  const made = (ru) => `class CodegenLoader {
  static const Map<String,dynamic> _ru = {
  "login": {
    "title": "${ru}",
    "enter": "Войти"
  }
};
static const Map<String,dynamic> _uz = {
  "login": {
    "title": "Kirish",
    "enter": "Kirish"
  }
};
static const Map<String, Map<String,dynamic>> mapLocales = {"ru": _ru, "uz": _uz};
}
`
  // GetX makes one name of the whole way to a phrase.
  const flat = `class AppTranslation {\n  static Map<String, Map<String, String>> translations = {'ru' : Locales.ru, 'uz' : Locales.uz};\n}\nclass Locales {\n  static const ru = {'login_title': 'Вход', 'login_enter': 'Войти'};\n  static const uz = {'login_title': 'Kirish', 'login_enter': 'Kirish'};\n}\n`
  const lab = await shop({
    'assets/translations/ru.json': words('Вход', 'Войти'), 'assets/translations/uz.json': words('Kirish', 'Kirish'), [loader]: made('Вход'), 'lib/generated/locales.g.dart': flat, '.gitignore': '*.g.dart\n',
    [PAGE]: pageWith(`Column(children: [Text('login.title'.tr()), Text('login.title'.tr())])`),
  })
  const { project, at, code } = lab
  assert.deepEqual(said(lab), { 'login.title': { ru: 'Вход', uz: 'Kirish' }, 'login.enter': { ru: 'Войти', uz: 'Kirish' } })
  const done = await say(lab, 'login.title', 'ru', 'Привет')
  assert.deepEqual(done.files, ['assets/translations/ru.json', loader, 'lib/generated/locales.g.dart'])
  assert.deepEqual([code(loader), code('lib/generated/locales.g.dart').includes(`'login_title': 'Привет'`), project.edits.map((e) => Boolean(e.quiet))], [made('Привет'), true, [false, true, true]])
  assert.deepEqual(project.behind().map((p) => p.left.map((l) => l.locale)), [['uz']])
  // They go together, too.
  project.unstage(project.edits[0].uid)
  assert.equal(project.edits.length, 0)
  await say(lab, 'login.title', 'ru', 'Привет', { ids: [at(PAGE, 'Text')], alone: 'Вход' })
  assert.match(code(loader), /"title": "Вход",\n {4}"title2": "Привет",\n/)
  assert.match(code('lib/generated/locales.g.dart'), /'login_title': 'Вход', 'login_title2': 'Привет'/)

  await promisify(execFile)('git', ['init', '--quiet'], { cwd: lab.root })
  assert.deepEqual((await project.output()).filter((one) => one.isLocal).map((one) => one.file).sort(), [loader, 'lib/generated/locales.g.dart'])
  assert.deepEqual((await project.write()).sort(), ['assets/translations/ru.json', 'assets/translations/uz.json', PAGE])
  assert.match(lab.onDisk(loader), /"title2": "Привет"/)
})

test('правка фразы переживает чужую правку того же файла', async () => {
  const lab = await shop({ [FLOW]: flow, [PAGE]: pageWith(asked('qxk3p1zr'), { imports: `import 'flutter_flow/internationalization.dart';\n` }) })
  const { project, put, code, at } = lab
  await say(lab, 'qxk3p1zr', 'en', 'Bazaar', { ids: [at(PAGE, 'Text')] })
  put(FLOW, flow.replace(`'Свежее'`, `'Свежее каждый день'`).replace(`'ru': 'Лавка'`, `'ru': 'Лавочка'`))
  await project.model()
  project.follow(new Map([[FLOW, project.read(FLOW)]]))
  assert.deepEqual(project.edits.map((e) => [e.type, e.value]), [['locale', 'Bazaar']])
  assert.match(code(FLOW), /'ru': 'Лавочка',\n {6}'en': 'Bazaar'/)
  assert.match(code(FLOW), /Свежее каждый день/)
  assert.equal(project.stale().size, 0)
})

test('название языка узнаётся в имени из кода', () => {
  const told = (name) => {
    const found = tongueIn(name)
    return found && [found.locale, found.rest]
  }
  for (const [name, locale, rest] of [
    ['en', 'en', ''], ['enUS', 'en_US', ''], ['en_us', 'en_US', ''], ['EN', 'en', ''], ['ruRu', 'ru_RU', ''], ['LanguageRu', 'ru', 'Language'], ['strings_uz', 'uz', 'strings_'], ['en_us_translations', 'en_US', '_translations'],
    ['EnTranslations.words', 'en', 'Translations.words'], ['english', 'en', ''], ['AppStringsRussian', 'ru', 'AppStrings'], ['id', 'id', ''],
  ]) assert.deepEqual(told(name), [locale, rest], name)
  for (const name of ['isOpen', 'myWords', 'title', 'orders', 'noData', 'idToName']) assert.equal(told(name), null, name)
})
