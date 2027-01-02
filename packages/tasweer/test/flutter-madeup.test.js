// What a component of an app is made with where nobody tells it anything: for its samples, and for a fresh one on a page.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { refusedIn, sampledOf } from '../src/flutter/sampled.js'
import { shop } from './flutter.js'

const TEA = 'lib/data/tea.dart'
const CARDS = 'lib/widgets/tea_card.dart'
const MATERIAL = `import 'package:flutter/material.dart';\n`
const WORDS = `Text('a')`
/** A widget with the settings that it has to be told, `String title`, and with what it is. */
const widget = (name, told, shown = WORDS, letters = '') => {
  const all = told.map((one) => /^(.*) (\w+)$/.exec(one))
  return `class ${name}${letters} extends StatelessWidget {
  const ${name}({super.key${all.map(([, , is]) => `, required this.${is}`).join('')}});
${all.map(([, type, is]) => `  final ${type} ${is};\n`).join('')}
  @override
  Widget build(BuildContext context) => ${shown};
}
`
}
const TEAS = `class Tea {
  const Tea({required this.name, required this.price, this.photoUrl, this.isNew = false, this.notes = const [], this.discountPrice, this.deletedAt});
  factory Tea.fromJson(Map<String, dynamic> json) => Tea(name: json['name'], price: json['price']);
  final String name;
  final double price;
  final String? photoUrl;
  final bool isNew;
  final List<Note> notes;
  final double? discountPrice;
  final DateTime? deletedAt;
}

class Note {
  const Note(this.text, {required this.author});
  final String text;
  final String author;
}
`
/** The project with these widgets in a file of it. */
async function withCards(cards, files = {}) {
  const lab = await shop({ [CARDS]: `${MATERIAL}import '../data/tea.dart';\n\n${cards}`, [TEA]: TEAS, ...files })
  const model = await lab.project.model()
  const component = (name, file = CARDS) => lab.project.cache.get(file).components.get(name)
  return {
    ...lab, model,
    /** The code of a fresh one. */
    fresh: (name, file) => lab.project.sample(component(name, file).thing),
    sampled: (name, cells = [{ id: 'a' }], more = {}, refused) => sampledOf(lab.project, { key: `${CARDS}#${name}`, cells, ...more }, refused),
  }
}
/** The tries for each look, without the prefixes of the libraries. */
const triesIn = ({ text }) => {
  const names = [...text.matchAll(/^import '[^']+' as (\w+);$/gm)].map(([, name]) => name)
  const bare = names.reduce((code, name) => code.replaceAll(`${name}.`, ''), text)
  return Object.fromEntries([...bare.matchAll(/^ {2}'(.*?)': \[\n([\s\S]*?)^ {2}\],$/gm)].map(([, id, tries]) => [id, tries.split('\n').filter(Boolean).map((line) => line.trim().replace(/^\(context\) => /, '').replace(/,$/, ''))]))
}

test('новый блок говорит своими настройками, что это такое', async () => {
  const { fresh } = await withCards([
    widget('Plain', ['String title', 'String price', 'int count', 'double rating', 'DateTime createdAt', 'DateTime deadline', 'bool isOpen', 'bool canEdit', 'Color color', 'Color backgroundColor', 'IconData icon', 'Widget child', 'List<Widget> actions', 'VoidCallback onTap']),
    widget('People', ['String userName', 'String email', 'String phoneNumber', 'String id', 'List<String> cities']),
    widget('Asking', ['bool Function(Tea tea) isChosen', 'String Function(Tea tea) titleOf', 'Future<void> Function() onRefresh', 'Future<bool> Function(String text) onSave', 'Widget Function(BuildContext context, int index) itemBuilder']),
    widget('Choosing', ['T value', 'List<T> all', 'String Function(T value) title'], WORDS, '<T>'),
  ].join('\n'))
  assert.equal(fresh('Plain').code, `Plain(title: 'Заголовок', price: '1 200 ₽', count: 5, rating: 4.5, createdAt: DateTime.now().subtract(const Duration(days: 1)), deadline: DateTime.now().add(const Duration(days: 1)), isOpen: false, canEdit: true, color: Theme.of(context).colorScheme.primary, backgroundColor: Theme.of(context).colorScheme.secondaryContainer, icon: Icons.star, child: Text('Текст'), actions: [Text('Текст')], onTap: () {})`)
  assert.equal(fresh('People').code, `People(userName: 'Анна', email: 'mail@example.com', phoneNumber: '+7 900 000-00-00', id: '1', cities: ['Москва', 'Казань', 'Сочи'])`)
  assert.equal(fresh('Asking').code, `Asking(isChosen: (_) => false, titleOf: (_) => 'Заголовок', onRefresh: () async {}, onSave: (_) async => false, itemBuilder: (context, __) => Text('Текст'))`)
  // A letter stands for the same everywhere.
  assert.equal(fresh('Choosing').code, `Choosing(value: 'Вариант 1', all: ['Вариант 1', 'Вариант 2', 'Вариант 3'], title: (_) => 'Заголовок')`)
  assert.deepEqual([fresh('Plain').isMadeUp, fresh('People').isMadeUp, fresh('Choosing').isMadeUp], [true, true, true])
})

test('данные приложения собираются по его классам, без того, что есть не у всех', async () => {
  const { fresh, model } = await withCards([widget('TeaCard', ['Tea tea']), widget('TeaList', ['List<Tea> teas'])].join('\n'), {
    'lib/pages/tea_page.dart': `${MATERIAL}import '../data/tea.dart';\nimport '../widgets/tea_card.dart';\n\nclass TeaPage extends StatelessWidget {\n  const TeaPage({super.key, required this.tea});\n  final Tea tea;\n\n  @override\n  Widget build(BuildContext context) => Scaffold(body: Column(children: [TeaCard(tea: tea), TeaCard(tea: tea)]));\n}\n`,
  })
  // What only some have, `deletedAt` and a discount, says something that nobody wants to see first.
  assert.deepEqual(fresh('TeaCard'), {
    code: `TeaCard(tea: Tea(name: 'Название', price: 1200, photoUrl: 'https://picsum.photos/400/300'))`,
    needs: [{ component: 'Tea', importPath: 'package:shop/data/tea.dart', file: TEA }], isMadeUp: true,
  })
  assert.match(fresh('TeaList').code, /^TeaList\(teas: \[Tea\(name: 'Название', price: 1200, .*Tea\(.*Tea\(name: 'Название', price: 3600, [^[\]]*\]\)$/)
  assert.deepEqual(model.insertable.find(({ name }) => name === 'TeaCard'), { key: `${CARDS}#TeaCard`, name: 'TeaCard', system: true, uses: 2, isMadeUp: true })
  assert.equal(model.insertable.find(({ name }) => name === 'ProductCard').isMadeUp, undefined)
})

test('у проекта есть свои примеры данных, и берутся они', async () => {
  const cards = [widget('TeaCard', ['Tea tea']), widget('TeaList', ['List<Tea> teas']), widget('SongRow', ['Map<String, dynamic> song'], `Row(children: [Text(song['title']), Text(song['artist'])])`), widget('SongList', ['List songs'], `Column(children: [for (final song in songs) Text(song['title'])])`)].join('\n')
  const kept = { 'lib/data/all.dart': `import 'tea.dart';\n\nconst teas = [Tea(name: 'Улун', price: 490), Tea(name: 'Пуэр', price: 720)];\n\nconst settings = {'title': 'Настройки'};\nfinal List<Map<String, dynamic>> songs = [{'title': 'Утро', 'artist': 'Анна', 'year': 1999}, {'title': 'Вечер', 'artist': 'Пётр', 'year': 2001}];\n` }
  const { fresh } = await withCards(cards, kept)
  assert.deepEqual(fresh('TeaCard'), { code: 'TeaCard(tea: teas[0])', needs: [{ component: 'teas', importPath: 'package:shop/data/all.dart', file: 'lib/data/all.dart' }], isMadeUp: false })
  assert.equal(fresh('TeaList').code, 'TeaList(teas: [teas[0], teas[1], teas[0]])')
  assert.equal(fresh('SongRow').code, 'SongRow(song: songs[0])')
  assert.equal(fresh('SongList').code, 'SongList(songs: [songs[0], songs[1], songs[0]])')
  // Without them a map has what the code asks it for, each as the code takes it.
  const own = await withCards([
    widget('SongRow', ['Map<String, dynamic> song'], `Row(children: [Text(song['title']), Text(song['artist'] ?? ''), if (song['isLive'] == true) Text('!'), Text('\${song['plays'] ?? 0}'), Text(song['album']['name'])])`),
    widget('Unknown', ['List things'], `Column(children: [for (final thing in things) Text(thing.title)])`),
  ].join('\n'))
  assert.equal(own.fresh('SongRow').code, `SongRow(song: {'title': 'Заголовок', 'artist': 'Текст', 'isLive': false, 'plays': 3, 'album': {'name': 'Название'}})`)
  // Nobody knows what these are, only that words would not do.
  assert.equal(own.fresh('Unknown').code, 'Unknown(things: [])')
})

test('слова, с которыми код сравнивает, и картинки проекта тоже из него', async () => {
  const { fresh } = await withCards([
    widget('OrderRow', ['String status', 'String kind', 'String imageUrl', 'String photo'], `Column(children: [if (status == 'paid') Text('ok'), switch (kind) { 'gift' => Text('g'), _ => Text('-') }, Image.network(imageUrl), Image.asset(photo)])`),
  ].join('\n'), {
    'pubspec.yaml': `name: shop\nenvironment:\n  sdk: ^3.8.0\ndependencies:\n  flutter:\n    sdk: flutter\nflutter:\n  uses-material-design: true\n  assets:\n    - assets/\n`,
    'assets/cup.png': Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
    'lib/pages/promo_page.dart': `${MATERIAL}\nclass PromoPage extends StatelessWidget {\n  const PromoPage({super.key});\n\n  @override\n  Widget build(BuildContext context) => Scaffold(body: Image.network('https://shop.test/tea.jpg'));\n}\n`,
  })
  assert.equal(fresh('OrderRow').code, `OrderRow(status: 'paid', kind: 'gift', imageUrl: 'https://shop.test/tea.jpg', photo: 'assets/cup.png')`)
})

test('чего не придумать и что не показать само по себе, в меню не стоит', async () => {
  const used = (name, told = '') => `${name}(${told}), ${name}(${told})`
  const { model, fresh } = await withCards([
    widget('Busy', ['ShopService service']), widget('Calm', ['int count']), `class Loading extends StatefulWidget {\n  const Loading({super.key, required this.count});\n  final int count;\n  @override\n  State<Loading> createState() => _LoadingState();\n}\n\nclass _LoadingState extends State<Loading> {\n  @override\n  void initState() {\n    super.initState();\n    load(widget.count);\n  }\n\n  Future<void> load(int count) async => await ShopService().ask(count);\n  @override\n  Widget build(BuildContext context) => ${WORDS};\n}\n`,
    widget('TeaDialog', ['int count']),
    `class ShopService {\n  ShopService();\n  Future<void> ask(int count) async {}\n}\n`,
  ].join('\n'), {
    'lib/pages/all_page.dart': `${MATERIAL}import '../widgets/tea_card.dart';\n\nclass AllPage extends StatelessWidget {\n  const AllPage({super.key});\n\n  @override\n  Widget build(BuildContext context) => Scaffold(body: Column(children: [${used('Busy', 'service: ShopService()')}, ${used('Calm', 'count: 1')}, ${used('Loading', 'count: 1')}, ${used('TeaDialog', 'count: 1')}]));\n}\n`,
  })
  assert.equal(fresh('Busy'), null)
  // It would begin to ask a server for what nobody has.
  assert.deepEqual(model.insertable.map(({ name }) => name).filter((name) => /Busy|Calm|Loading|Dialog/.test(name)), ['Calm'])
  const still = Object.fromEntries(Object.values(model.components).map((c) => [c.name, c.still]))
  assert.deepEqual([still.Busy, still.Calm, still.Loading, still.TeaDialog], [true, true, undefined, true])
})

test('вставленный компонент с данными встаёт в код вместе с тем, откуда они', async () => {
  const { project, at, code } = await withCards(widget('TeaCard', ['Tea tea']), {
    'lib/data/all.dart': `import 'tea.dart';\n\nconst teas = [Tea(name: 'Улун', price: 490)];\n`,
    'lib/pages/tea_page.dart': `${MATERIAL}import '../data/all.dart';\nimport '../widgets/tea_card.dart';\n\nclass TeaPage extends StatelessWidget {\n  const TeaPage({super.key});\n\n  @override\n  Widget build(BuildContext context) => Scaffold(body: Column(children: [TeaCard(tea: teas[0]), TeaCard(tea: teas[0])]));\n}\n`,
  })
  const CART = 'lib/pages/cart_page.dart'
  const { select } = await project.stage({ type: 'insert', componentKey: `${CARDS}#TeaCard`, place: { after: at(CART, 'Divider') } })
  assert.match(code(CART), /import '\.\.\/data\/all\.dart';\nimport '\.\.\/widgets\/app_button\.dart';\nimport '\.\.\/widgets\/tea_card\.dart';\n/)
  assert.match(code(CART), /const Divider\(\),\n {12}TeaCard\(tea: teas\[0\]\),\n/)
  assert.equal(project.find(select).element.tag, 'TeaCard')
  // In the file of the data nothing has to come from elsewhere.
  project.load({ edits: [], sources: {} })
  const own = await withCards(`const teas = [Tea(name: 'Улун', price: 490)];\n\n${widget('TeaCard', ['Tea tea'])}\n${widget('Other', [], `Column(children: [TeaCard(tea: teas[0]), TeaCard(tea: teas[0])])`)}`)
  await own.project.stage({ type: 'insert', componentKey: `${CARDS}#TeaCard`, place: { after: own.at(CARDS, 'TeaCard') } })
  assert.equal(own.code(CARDS).split('\n').filter((line) => line.startsWith('import')).length, 2)
  assert.match(own.code(CARDS), /TeaCard\(tea: teas\[0\]\), TeaCard\(tea: teas\[0\]\), TeaCard\(tea: teas\[0\]\)/)
})

test('образец получает то, что код говорит сам, и придуманное вместо того, чего без приложения не узнать', async () => {
  const { sampled, at } = await withCards(widget('TeaCard', ['Tea tea', 'String title', 'VoidCallback? onTap'], `FilledButton(onPressed: onTap, child: Text(title))`), {
    'lib/pages/tea_page.dart': `${MATERIAL}import '../data/tea.dart';\nimport '../widgets/tea_card.dart';\n\nclass TeaPage extends StatelessWidget {\n  const TeaPage({super.key, required this.tea});\n  final Tea tea;\n\n  @override\n  Widget build(BuildContext context) => Scaffold(body: TeaCard(tea: tea, title: 'Чай дня', onTap: () => Navigator.pop(context)));\n}\n`,
  })
  const made = sampled('TeaCard', [{ id: 'обычное' }, { id: 'disabled', props: { onTap: null } }, { id: 'такое же', props: {} }])
  const [like, full, least] = triesIn(made)['обычное']
  // The page is told its tea by somebody else, and what a press does is nothing for a sample.
  assert.match(like, /^TeaCard\(tea: Tea\(name: 'Название', price: 1200, photoUrl: 'data:image\/png;base64,[^']+', notes: \[Note\('Здесь будет текст', author: 'Анна'\), .*\]\), title: 'Чай дня', onTap: \(\) \{\}\)$/)
  assert.match(full, /title: 'Заголовок'/)
  assert.equal(least, `TeaCard(tea: Tea(name: 'Название', price: 1200), title: 'Заголовок', onTap: () {})`)
  assert.match(triesIn(made).disabled[0], /title: 'Чай дня', onTap: null\)$/)
  assert.deepEqual([made.lacks, made.same], [[], ['такое же']])
  // Each of them is known by the place of the code that it is like.
  assert.deepEqual([...new Set(made.places.map(({ id, tag }) => `${id} ${tag}`))], [`${at('lib/pages/tea_page.dart', 'TeaCard')} TeaCard`])
  const lines = made.text.split('\n')
  for (const place of made.places) {
    const [line, column] = place.at.split(':').map(Number)
    assert.match(lines[line - 1].slice(column - 1), /^TeaCard\(/)
  }
})

test('варианты образца: выбор, переключатель и другой конструктор', async () => {
  const { sampled } = await withCards(`enum Tone { calm, loud }

class Sign extends StatelessWidget {
  const Sign({super.key, required this.text, this.tone = Tone.calm, this.isBig = false});
  const Sign.small(this.text, {super.key}) : tone = Tone.calm, isBig = false;
  final String text;
  final Tone tone;
  final bool isBig;

  @override
  Widget build(BuildContext context) => Text(text);
}
`)
  const all = triesIn(sampled('Sign', [{ id: 'a', props: { tone: 'calm', isBig: false } }, { id: 'loud', props: { tone: 'loud' } }, { id: 'big', props: { isBig: true } }, { id: 'small', way: 'small' }, { id: 'other', props: { tone: 'nothing of that' } }]))
  assert.deepEqual(Object.values(all).map(([first]) => first), [`Sign(text: 'Метка', tone: Tone.calm, isBig: false)`, `Sign(text: 'Метка', tone: Tone.loud)`, `Sign(text: 'Метка', isBig: true)`, `Sign.small('Метка')`, `Sign(text: 'Метка')`].map((code) => code.replaceAll('Метка', 'Здесь будет текст')))
})

test('«Недоступно» не стоит рядом с тем, что и так ничего не делает', async () => {
  const ask = `class Ask extends StatelessWidget {
  const Ask({super.key, this.onTap});
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => FilledButton(onPressed: onTap, child: ${WORDS});
}
`
  const page = (told) => ({ 'lib/pages/ask_page.dart': `${MATERIAL}import '../widgets/tea_card.dart';\n\nclass AskPage extends StatelessWidget {\n  const AskPage({super.key});\n\n  @override\n  Widget build(BuildContext context) => Ask(${told});\n}\n` })
  const looksWith = async (files) => {
    const made = (await withCards(ask, files)).sampled('Ask', [{ id: 'a' }, { id: 'off', props: { onTap: null } }])
    return [...Object.values(triesIn(made)).map(([first]) => first), made.same.join()]
  }
  assert.deepEqual(await looksWith(page('')), ['Ask()', 'Ask()', 'off'])
  assert.deepEqual(await looksWith(page('onTap: () {}')), ['Ask(onTap: () {})', 'Ask(onTap: null)', ''])
  assert.deepEqual(await looksWith({}), ['Ask(onTap: () {})', 'Ask(onTap: null)', ''])
})

test('чего нельзя собрать, в образцах больше нет, а остальное остаётся', async () => {
  const { sampled } = await withCards(widget('TeaCard', ['Tea tea']))
  const first = sampled('TeaCard', [{ id: 'a' }, { id: 'b', props: {} }])
  const at = first.lines[0]
  const said = (file, line) => `lib/${file}:${line}:12: Error: The argument type 'String' can't be assigned to the parameter type 'int'.\n`
  assert.equal(refusedIn(first, said('pages/home_page.dart', 3)), null)
  const refused = refusedIn(first, said('tasweer_bridge/sampled.dart', at.from))
  assert.deepEqual(refused, [at.code])
  const next = sampled('TeaCard', [{ id: 'a' }, { id: 'b', props: {} }], {}, new Set(refused))
  assert.ok(!next.text.includes(at.code))
  assert.deepEqual(triesIn(next), { a: [`TeaCard(tea: Tea(name: 'Название', price: 1200))`], b: [`TeaCard(tea: Tea(name: 'Название', price: 1200))`] })
  // A library that the app cannot have goes by its address.
  const line = first.text.split('\n').findIndex((one) => one.startsWith(`import 'package:shop/data/tea.dart'`)) + 1
  assert.deepEqual(refusedIn(first, said('tasweer_bridge/sampled.dart', line)), ['package:shop/data/tea.dart'])
  // Nothing of the project is there by a private name, and nobody can make what only is the beginning of others.
  assert.equal(sampled('Nobody'), null)
})
