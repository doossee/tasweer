import assert from 'node:assert/strict'
import { test } from 'node:test'
import { carry } from '../src/carry.js'
import { plainDisputes } from '../src/disputes.js'
import { fold, output, play } from '../src/draft.js'
import { isAlike, outline, unitsOf } from '../src/outline.js'
import { isSound, settle } from '../src/settle.js'
import { pageWith, shop } from './flutter.js'

const FILE = 'lib/page.dart'
const lab = await shop()
const read = (code) => lab.project.parse(FILE, code)

const PAGE = `import 'package:flutter/material.dart';

import 'widgets/app_button.dart';

class Page extends StatefulWidget {
  const Page({super.key, this.isNew = false});
  final bool isNew;

  @override
  State<Page> createState() => _PageState();
}

class _PageState extends State<Page> {
  int count = 0;

  @override
  void initState() {
    super.initState();
    track('open');
  }

  @override
  Widget build(BuildContext context) {
    if (count < 0) return const SizedBox();
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        spacing: 8,
        children: [
          Text('Платежи', style: Theme.of(context).textTheme.titleLarge),
          const Text('Сегодня'),
          Container(
            padding: const EdgeInsets.all(12),
            color: AppColors.brand,
            child: const Text('Скидки'),
          ),
          Row(
            children: [
              const Text('Первая'),
              const Text('Вторая'),
            ],
          ),
          if (widget.isNew) _row('Новое'),
          AppButton(label: 'Закрыть', onPressed: () => track('close')),
        ],
      ),
    );
  }

  Widget _row(String name) => Text(name);
}
`
const TODAY = "          const Text('Сегодня'),\n"
const BOX = PAGE.match(/ {10}Container\([^]*?\n {10}\),\n/)[0]
const ROW = PAGE.match(/ {10}Row\([^]*?\n {10}\),\n/)[0]
const HELPER = '\n  Widget _row(String name) => Text(name);\n'
const NEW = "          if (widget.isNew) _row('Новое'),\n"
const BUTTON = "import 'widgets/app_button.dart';\n"
const BADGE = "import 'widgets/app_badge.dart';\n"

const changed = (code, pieces) => pieces.reduce((text, [from, to]) => (assert.ok(text.includes(from), from), text.replace(from, () => to)), code)
/** The version before both sides, that of the person and that of the others. */
const versions = (mine, theirs, page = PAGE) => ({ base: page, mine: changed(page, mine), theirs: changed(page, theirs) })
/** What each side has made of the page, put together. It has to be code, whatever is chosen. */
function joined(texts, side) {
  read(texts.base)
  const done = settle(FILE, texts, () => side)
  assert.ok(outline(FILE, done.text), done.text)
  return { ...done, kinds: done.disputes.map((d) => d.kind) }
}
const isSame = (text, wanted) => assert.equal(text, wanted)

test('сделанное в разных местах соединяется само, по виджетам и по тому, что им сказано', () => {
  const { text, kinds } = joined(versions(
    [["'Платежи'", "'Выплаты'"], ['EdgeInsets.all(12)', 'EdgeInsets.all(20)'], [BUTTON, BADGE + BUTTON], [TODAY, `${TODAY}          const AppBadge('Мой'),\n`]],
    [['titleLarge', 'titleMedium'], ["track('open')", "track('page')"], [ROW, `          const Card(child: Text('Их')),\n${ROW}`], [BUTTON, `${BUTTON}import 'widgets/product_card.dart';\n`]],
  ))
  assert.deepEqual(kinds, [])
  isSame(text, changed(PAGE, [
    [BUTTON, `${BADGE}${BUTTON}import 'widgets/product_card.dart';\n`], ["track('open')", "track('page')"],
    ["Text('Платежи', style: Theme.of(context).textTheme.titleLarge)", "Text('Выплаты', style: Theme.of(context).textTheme.titleMedium)"],
    [TODAY, `${TODAY}          const AppBadge('Мой'),\n`], ['EdgeInsets.all(12)', 'EdgeInsets.all(20)'], [ROW, `          const Card(child: Text('Их')),\n${ROW}`],
  ]))
})

test('блок узнают, куда бы его ни поставили и во что бы ни завернули', () => {
  const boxed = "          Padding(\n            padding: const EdgeInsets.all(4),\n            child: const Text('Сегодня'),\n          ),\n"
  for (const [mine, theirs, wanted] of [
    [[[TODAY, ''], [ROW, ROW + TODAY]], [["'Сегодня'", "'Вчера'"]], [[TODAY, ''], [ROW, ROW + TODAY.replace('Сегодня', 'Вчера')]]],
    [[[TODAY, boxed]], [["'Сегодня'", "'Вчера'"]], [[TODAY, boxed.replace('Сегодня', 'Вчера')]]],
    // A new block around another one stays where that one is.
    [[[TODAY, boxed]], [[TODAY, `          const Text('Их'),\n${TODAY}`]], [[TODAY, `          const Text('Их'),\n${boxed}`]]],
    [[[BOX, "          const Text('Скидки'),\n"]], [["'Скидки'", "'Акции'"]], [[BOX, "          const Text('Акции'),\n"]]],
    [[['          Row(\n', '          Column(\n']], [["'Вторая'", "'Последняя'"], ['          Row(\n', '          Row(\n            spacing: 4,\n']], [['          Row(\n', '          Column(\n            spacing: 4,\n'], ["'Вторая'", "'Последняя'"]]],
    [[['if (widget.isNew)', 'if (widget.isNew && count > 0)']], [["'Новое'", "'Свежее'"]], [[NEW, NEW.replace('isNew', 'isNew && count > 0').replace('Новое', 'Свежее')]]],
  ]) {
    const { text, kinds } = joined(versions(mine, theirs))
    assert.deepEqual(kinds, [], text)
    isSame(text, changed(PAGE, wanted))
  }
})

test('о том, что поменяли оба, спрашивают, и ответ решает', () => {
  for (const [kind, mine, theirs] of [
    ['text', [["'Платежи'", "'Выплаты'"]], [["'Платежи'", "'Приходы'"]]],
    ['value', [["'Закрыть'", "'Готово'"]], [["'Закрыть'", "'Уйти'"]]],
    ['value', [["track('close')", "track('mine')"]], [["track('close')", "track('theirs')"]]],
    ['class', [['EdgeInsets.all(12)', 'EdgeInsets.all(20)']], [['EdgeInsets.all(12)', 'EdgeInsets.all(24)']]],
    ['tag', [['          Row(\n', '          Column(\n']], [['          Row(\n', '          Wrap(\n']]],
    // A part of a call says nothing by itself.
    ['code', [["track('open')", "track('mine')"]], [["track('open')", "track('theirs')"]]],
    ['code', [['return const SizedBox()', "return const Text('Мало')"]], [['return const SizedBox()', 'return const Divider()']]],
    ['code', [['if (widget.isNew)', 'if (count > 0)']], [['if (widget.isNew)', 'if (count > 3)']]],
    ['gone', [[ROW, '']], [["'Вторая'", "'Последняя'"]]],
    ['gone', [["'Вторая'", "'Последняя'"]], [[ROW, '']]],
    ['gone', [[NEW, ''], [HELPER, '']], [["'Новое'", "'Свежее'"]]],
    ['added', [[TODAY, `${TODAY}          const Text('Моё'),\n`]], [[TODAY, `${TODAY}          const Text('Их'),\n`]]],
    ['order', [[TODAY, ''], [ROW, ROW + TODAY]], [[TODAY, ''], ["          Text('Платежи'", `${TODAY}          Text('Платежи'`]]],
    // Each side has put it elsewhere, and it may not be there twice.
    ['code', [[TODAY, ''], ["            children: [\n              const Text('Первая')", `            children: [\n    ${TODAY}              const Text('Первая')`]], [[TODAY, "          Container(\n            padding: const EdgeInsets.all(12),\n            child: const Text('Сегодня'),\n          ),\n"]]],
  ]) {
    const texts = versions(mine, theirs)
    const open = joined(texts)
    assert.deepEqual([open.kinds, open.disputes[0].side], [[kind], null], open.text)
    if (kind !== 'added') isSame(open.text, texts.theirs)
    for (const side of ['mine', 'theirs']) isSame(joined(texts, side).text, texts[side])
  }
  const { text } = joined(versions([[TODAY, `${TODAY}          const Text('Моё'),\n`]], [[TODAY, `${TODAY}          const Text('Их'),\n`]]))
  isSame(text, changed(PAGE, [[TODAY, `${TODAY}          const Text('Моё'),\n          const Text('Их'),\n`]]))
})

test('два разных виджета на месте одного: что в них, соединяется при любом выборе', () => {
  const texts = versions([['          Row(\n', '          Column(\n'], ["'Первая'", "'Моя'"]], [['          Row(\n', '          Wrap(\n            spacing: 4,\n'], ["'Вторая'", "'Их'"]])
  assert.deepEqual(joined(texts).kinds, ['tag'])
  const both = changed(PAGE, [["'Первая'", "'Моя'"], ["'Вторая'", "'Их'"]])
  isSame(joined(texts, 'mine').text, both.replace('          Row(\n', '          Column(\n'))
  isSame(joined(texts, 'theirs').text, both.replace('          Row(\n', '          Wrap(\n            spacing: 4,\n'))
})

test('новый блок не появляется дважды, когда о том, в чём он стоит, спрашивают целиком', () => {
  const box = (child) => [[BOX, `          Container(\n            child: ${child},\n          ),\n`]]
  const page = changed(PAGE, box("Column(children: [const Text('Скидки'), Row(children: [const Text('Раз'), const Text('Два')])])"))
  const held = (code) => code.replace("Column(children: [const Text('Скидки'), Row(children: [const Text('Раз'), const Text('Два')])])", () => '▢')
  const texts = {
    base: page,
    mine: held(page).replace('▢', "Stack(children: [Center(child: const Text('Скидки')), Row(children: [const Text('Раз'), const Text('Два')])])"),
    theirs: held(page).replace('▢', "Column(children: [const Text('Раз'), const Text('Их'), Row(children: [const Text('Два')])])"),
  }
  for (const side of ['mine', 'theirs']) {
    const { text, kinds } = joined(texts, side)
    assert.deepEqual(kinds, ['code'])
    isSame(text, texts[side])
  }
})

test('что записано иначе, но значит то же, не спорит', () => {
  const quiet = [["const Text('Сегодня')", 'Text("Сегодня",)'], ['padding: const EdgeInsets.all(12),\n            color: AppColors.brand,', 'color: AppColors.brand,\n            padding: new EdgeInsets.all(12),'], [`import 'package:flutter/material.dart';\n\n${BUTTON}`, `${BUTTON}import 'package:flutter/material.dart';\n`]]
  const { base, mine, theirs } = versions(quiet, [["'Сегодня'", "'Вчера'"], ['EdgeInsets.all(12)', 'EdgeInsets.all(20)']])
  assert.ok(isAlike(FILE, base, mine))
  const { text, kinds } = joined({ base, mine, theirs })
  assert.deepEqual(kinds, [])
  isSame(text, theirs)
})

test('файл заново отформатировали: так он и остаётся, и спрашивать об этом нечего', () => {
  const formatted = [
    ["Text('Платежи', style: Theme.of(context).textTheme.titleLarge)", "Text(\n            'Платежи',\n            style: Theme.of(context).textTheme.titleLarge,\n          )"],
    [ROW, "          const Row(\n            children: [Text('Первая'), Text('Вторая')],\n          ),\n"],
    ["AppButton(label: 'Закрыть', onPressed: () => track('close'))", "AppButton(\n            label: 'Закрыть',\n            onPressed: () => track('close'),\n          )"],
  ]
  const { text, kinds } = joined(versions([["'Платежи'", "'Выплаты'"], ["'Вторая'", "'Последняя'"], ["'Закрыть'", "'Готово'"]], formatted))
  assert.deepEqual(kinds, [])
  isSame(text, changed(PAGE, [...formatted, ["'Платежи'", "'Выплаты'"], ["'Вторая'", "'Последняя'"], ["'Закрыть'", "'Готово'"]]))
  // A `const` around what cannot be in one goes to the parts that can.
  const own = joined(versions([["const Text('Вторая')", "Text('Вторая', style: Theme.of(context).textTheme.titleLarge)"]], formatted))
  isSame(own.text, changed(PAGE, [...formatted, ["const Row(\n            children: [Text('Первая'), Text('Вторая')]", "Row(\n            children: [const Text('Первая'), Text('Вторая', style: Theme.of(context).textTheme.titleLarge)]"]]))
})

test('вид соединяется по свойствам, каким бы кодом его ни записали', () => {
  const at = (texts, side) => joined(texts, side).text.match(/padding: ((?:const )?EdgeInsets\.(?!all\(16\)).*),\n/)[1]
  // One has changed the sides, and the other one the colour, a rounding and the size of the words.
  const free = joined(versions(
    [['EdgeInsets.all(12)', 'EdgeInsets.symmetric(vertical: 12, horizontal: 24)'], ["Text('Платежи', style: Theme.of(context).textTheme.titleLarge)", "Text('Платежи', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontSize: 30))"]],
    [['color: AppColors.brand,', 'decoration: BoxDecoration(color: AppColors.brand, borderRadius: BorderRadius.circular(8)),'], ["Text('Платежи', style: Theme.of(context).textTheme.titleLarge)", "Text('Платежи', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700))"]],
  ))
  assert.deepEqual(free.kinds, [])
  assert.match(free.text, /titleLarge\?\.copyWith\(fontWeight: FontWeight\.w700, fontSize: 30\)/)
  assert.match(free.text, /padding: const EdgeInsets\.symmetric\((horizontal: 24, vertical: 12|vertical: 12, horizontal: 24)\),\n\s+decoration: BoxDecoration\(color: AppColors\.brand, borderRadius: BorderRadius\.circular\(8\)\)/)
  // Whoever has set all sides has an opinion about each of them.
  const box = versions([['EdgeInsets.all(12)', 'EdgeInsets.all(20)']], [['EdgeInsets.all(12)', 'EdgeInsets.fromLTRB(12, 12, 12, 40)']])
  const [{ kind, changes }] = joined(box).disputes
  assert.deepEqual([kind, changes.mine, changes.theirs], ['class', { '/p': 'p-20', '/px': null, '/pt': null, '/pb': null }, { '/p': null, '/px': 'px-12', '/pt': 'pt-12', '/pb': 'pb-40' }])
  assert.deepEqual([at(box, 'mine'), at(box, 'theirs')], ['const EdgeInsets.all(20)', 'const EdgeInsets.fromLTRB(12, 12, 12, 40)'])
})

/** A component whose copies may say some of its look themselves. */
const KNOB = `import 'package:flutter/material.dart';

class Knob extends StatelessWidget {
  const Knob({super.key, this.color, this.radius = 12, this.size = 14});
  final Color? color;
  final double radius;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(color: color ?? Colors.red, borderRadius: BorderRadius.circular(radius)),
      child: Text('Да', style: TextStyle(fontSize: size, color: Colors.white)),
    );
  }
}
`

test('об обычном значении настройки спрашивают один раз, а не ещё и у виджета, который по ней выглядит', () => {
  const [ROUND, PAD, INK] = ['radius = 12', 'EdgeInsets.all(8)', 'color ?? Colors.red']
  for (const [name, mine, theirs, count] of [
    ['значение и свой отступ', [[ROUND, 'radius = 28']], [[PAD, 'EdgeInsets.all(20)']], 0],
    ['разные значения', [[ROUND, 'radius = 28']], [['size = 14', 'size = 20'], [INK, 'color ?? Colors.white']], 0],
    ['одно и то же значение', [[ROUND, 'radius = 28']], [[ROUND, 'radius = 20']], 1],
    ['одно и то же, и ещё своё у каждого', [[ROUND, 'radius = 28'], [PAD, 'EdgeInsets.all(20)']], [[ROUND, 'radius = 20'], [INK, 'color ?? Colors.white']], 1],
  ]) {
    const texts = versions(mine, theirs, KNOB)
    for (const side of ['mine', 'theirs']) {
      const { text, disputes } = joined(texts, side)
      assert.equal(disputes.length, count, name)
      // Where they do not differ all of it is there, and of what they do the side that was chosen.
      const own = [...mine, ...theirs].filter(([from]) => mine.filter(([one]) => one === from).length + theirs.filter(([one]) => one === from).length === 1)
      for (const [, to] of [...own, ...(count ? [(side === 'mine' ? mine : theirs)[0]] : [])]) assert.ok(text.includes(to), `${name}: ${to}\n${text}`)
    }
  }
})

test('импорты следуют за кодом: приходят с тем, кому они нужны, и уходят, когда не нужны никому', () => {
  const badge = (from, to) => [from, to].map((name) => `const ${name === from ? 'Text' : 'AppBadge'}('${from}')`)
  const importsOf = (texts) => {
    const { text, kinds } = joined(texts)
    assert.deepEqual(kinds, [])
    return text.match(/^import .*$/gm).slice(1)
  }
  const close = "          AppButton(label: 'Закрыть', onPressed: () => track('close')),\n"
  // Both have brought the same one.
  assert.deepEqual(importsOf(versions([[BUTTON, BADGE + BUTTON], badge('Сегодня')], [[BUTTON, BADGE + BUTTON], badge('Первая')])), [BADGE, BUTTON].map((line) => line.trim()))
  // One does not need it any more, and the other one does.
  assert.deepEqual(importsOf(versions([[BUTTON, ''], [close, '']], [[NEW, "          AppButton(label: 'Ещё', onPressed: () => track('more')),\n"]])), [BUTTON.trim()])
  assert.deepEqual(joined(versions([[`${BUTTON}\n`, ''], [close, '']], [["'Сегодня'", "'Вчера'"]])).text.match(/^import .*$/gm).length, 1)
  // Each goes on calling it in its own way.
  const own = joined(versions([[BUTTON, `${BADGE.replace(';', ' show AppBadge;')}${BUTTON}`], badge('Сегодня')], [[BUTTON, BUTTON.replace(';', ' as ui;')], ['          AppButton(', '          ui.AppButton(']]))
  assert.deepEqual([own.kinds, own.text.match(/^import .*$/gm).slice(1)], [[], ["import 'widgets/app_badge.dart' show AppBadge;", "import 'widgets/app_button.dart' as ui;"]])
  assert.match(own.text, /ui\.AppButton\(label/)
  // Files that the others have brought are not in the folder yet, and nobody can tell what is in them.
  assert.deepEqual(importsOf(versions([[BUTTON, BADGE + BUTTON], badge('Сегодня')], [[BUTTON, `import 'package:new/new.dart';\n${BUTTON}import 'widgets/new_card.dart';\n`], ["const Text('Первая')", "NewCard(title: 'Первая', look: newLook)"]])), ["import 'package:new/new.dart';", BADGE.trim(), BUTTON.trim(), "import 'widgets/new_card.dart';"])
})

test('const уходит оттуда, где вместе с чужим он стал бы ошибкой', () => {
  const card = "          const Card(child: Padding(padding: EdgeInsets.all(12), child: Text('Скидки'))),\n"
  const { text, kinds } = joined(versions([["const Text('Скидки')", "Text('Скидки', style: TextStyle(color: Theme.of(context).colorScheme.primary))"]], [[BOX, card]]))
  assert.deepEqual(kinds, [])
  isSame(text, changed(PAGE, [[BOX, "          Card(child: Padding(padding: const EdgeInsets.all(12), child: Text('Скидки', style: TextStyle(color: Theme.of(context).colorScheme.primary)))),\n"]]))
  // Line by line git would join these two without a word, and the app would not be built.
  const torn = versions([["              const Text('Первая'),\n", "              Text('Первая', style: Theme.of(context).textTheme.titleLarge),\n"]], [[ROW, ROW.replace('Row(', 'const Row(').replaceAll('const Text', 'Text')]])
  const lines = changed(torn.theirs, [["              Text('Первая'),\n", "              Text('Первая', style: Theme.of(context).textTheme.titleLarge),\n"]])
  assert.deepEqual([isSound(FILE, lines, torn), isSound(FILE, joined(torn).text, torn), isSound(FILE, torn.theirs, torn)], [false, true, true])
  assert.match(joined(torn).text, / {10}Row\(\n {12}children: \[\n {14}Text\('Первая', style: .*\),\n {14}const Text\('Вторая'\),\n/)
})

test('метод, который один убрал, остаётся, если другой его зовёт', () => {
  const { text, kinds } = joined(versions([[NEW, ''], [HELPER, '']], [["              const Text('Вторая'),\n", "              const Text('Вторая'),\n              _row('Третья'),\n"]]))
  assert.deepEqual(kinds, [])
  isSame(text, changed(PAGE, [[NEW, ''], ["              const Text('Вторая'),\n", "              const Text('Вторая'),\n              _row('Третья'),\n"]]))
})

const DATA = `enum Size {
  small('S'),
  large('L');

  const Size(this.label);
  final String label;

  double get width => switch (this) {
    Size.small => 100,
    Size.large => 200,
  };
}

final teas = [
  (id: 'black', name: 'Чай', price: 100),
  (id: 'green', name: 'Зелёный', price: 120),
];
const prices = {'tea': 100, 'coffee': 200};
`
test('перечисление, выбор по случаю, записи и словари: спорят о своей строке', () => {
  const { text, kinds } = joined(versions(
    [["large('L');", "large('L'),\n  huge('XL');"], ['    Size.large => 200,\n', '    Size.large => 200,\n    Size.huge => 300,\n'], ["name: 'Чай'", "name: 'Чай с мёдом'"], ["'tea': 100", "'tea': 110"]],
    [["small('S')", "small('XS')"], ['Size.small => 100', 'Size.small => 80'], ["name: 'Чай', price: 100", "name: 'Чай', price: 90"], ["'coffee': 200", "'coffee': 210"]],
    DATA,
  ))
  assert.deepEqual(kinds, [])
  isSame(text, changed(DATA, [["small('S'),\n  large('L');", "small('XS'),\n  large('L'),\n  huge('XL');"], ['Size.small => 100,\n    Size.large => 200,\n', 'Size.small => 80,\n    Size.large => 200,\n    Size.huge => 300,\n'], ["name: 'Чай', price: 100", "name: 'Чай с мёдом', price: 90"], ["'tea': 100, 'coffee': 200", "'tea': 110, 'coffee': 210"]]))
  const both = joined(versions([['Size.small => 100', 'Size.small => 90'], ["name: 'Чай'", "name: 'Чай с мёдом'"]], [['Size.small => 100', 'Size.small => 80'], ["name: 'Чай'", "name: 'Чёрный чай'"]], DATA))
  assert.deepEqual(both.disputes.map((d) => [d.kind, d.theirs.key]), [['code', 'Size.small'], ['value', 'name']])
})

test('с новым виджетом в проекте код читается заново', async () => {
  const own = await shop()
  const code = pageWith("NewCard(title: 'Раз')", { imports: "import 'new_card.dart';\n" })
  const tags = () => [...unitsOf(outline('lib/new.dart', code))].flatMap((u) => u.element?.tag ?? [])
  assert.deepEqual(tags(), [])
  own.put('lib/new_card.dart', pageWith('Text(title)').replace('class Page', 'class NewCard').replace('const Page({super.key});', 'const NewCard({super.key, required this.title});\n  final String title;'))
  own.project.learn()
  assert.deepEqual(tags(), ['NewCard'])
  read(PAGE)
})

test('файл, который другой не дописал, соединяется построчно', () => {
  const { base, mine, theirs } = versions([["'Платежи'", "'Выплаты'"]], [["'Сегодня'),", "'Сегодня'"]])
  const { text, disputes } = settle(FILE, { base, mine, theirs })
  assert.deepEqual([text, disputes], [changed(PAGE, [["'Платежи'", "'Выплаты'"], ["'Сегодня'),", "'Сегодня'"]]), []])
})

test('фразы приложения соединяются по своим именам', () => {
  const words = '{\n  "@@locale": "ru",\n  "title": "Чай",\n  "hello": "Привет",\n  "@hello": { "description": "" }\n}\n'
  const done = (mine, theirs) => settle('lib/l10n/app_ru.arb', { base: words, mine: changed(words, mine), theirs: changed(words, theirs) })
  assert.deepEqual(done([['"Чай"', '"Чай с гор"']], [['"Привет"', '"Здравствуйте"']]), { text: changed(words, [['"Чай"', '"Чай с гор"'], ['"Привет"', '"Здравствуйте"']]), disputes: [] })
  assert.deepEqual(done([['"Чай"', '"Чай с гор"']], [['"Чай"', '"Кофе"']]).disputes.map((d) => [d.kind, d.theirs.key]), [['value', 'title']])
})

/** Numbers by chance, the same ones each time. */
function dice(seed) {
  let a = seed
  return (n) => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % n
  }
}
const FULL = changed(PAGE, [["const Text('Скидки')", "Column(\n              children: [\n                const Text('Скидки'),\n                const Card(child: Text('Акции')),\n              ],\n            )"]])
/** One change by chance: other words, a key, a new text, a block that goes, one around another, one without the other around it, or a move. */
function touched(code, roll, word) {
  const all = [...unitsOf(outline(FILE, code))]
  const one = (list) => list[roll(list.length)]
  const blocks = all.filter((u) => u.kind === 'element' && u.row?.kind === 'items')
  const [block, other, text, any] = [one(blocks), one(blocks), one(all.filter((u) => u.isWords)), one(all.filter((u) => u.kind === 'element' && u.element))]
  const cut = (u, put) => code.slice(0, u.start) + put + code.slice(u.end)
  const list = block.row.units
  const i = list.indexOf(block)
  const without = () => (i < list.length - 1 ? code.slice(0, block.start) + code.slice(list[i + 1].start) : code.slice(0, i ? list[i - 1].end : block.row.start) + code.slice(block.end))
  switch (roll(8)) {
    case 0: case 1: return cut(text, `'${word}'`)
    case 2: return code.slice(0, any.rows[0].start) + `key: const ValueKey('${word}')${any.rows[0].units.length ? ', ' : ''}` + code.slice(any.rows[0].start)
    case 3: return code.slice(0, block.start) + `Text('${word}'), ` + code.slice(block.start)
    case 4: return without()
    case 5: return cut(any, `Center(key: const ValueKey('${word}'), child: ${code.slice(any.start, any.end)})`)
    case 6: {
      const child = any.rows[0].units.find((u) => u.key === 'child')?.rows[0]
      return child?.kind === 'slot' ? cut(any, code.slice(child.start, child.end)) : code
    }
  }
  if (other.end > block.start && block.end > other.start) return code
  const [next, own] = [without(), code.slice(block.start, block.end)]
  const at = other.start < block.start ? other.start : other.start - (code.length - next.length)
  return `${next.slice(0, at)}${own}, ${next.slice(at)}`
}

test('в случайных правках ничего не пропадает и не появляется дважды', () => {
  read(FULL)
  const wordsOf = (text) => text.match(/(?:mine|theirs)\d/g) ?? []
  for (let seed = 1; seed <= 60; seed++) {
    const roll = dice(seed)
    const side = (name) => [0, 1, 2].reduce((code, i) => ((next) => (outline(FILE, next) ? next : code))(touched(code, roll, `${name}${i}`)), FULL)
    const texts = { base: FULL, mine: side('mine'), theirs: side('theirs') }
    for (const pick of [undefined, 'mine', 'theirs']) {
      const { text, disputes } = settle(FILE, texts, () => pick)
      assert.ok(outline(FILE, text), `${seed}, ${pick}`)
      const told = disputes.flatMap((d) => ['mine', 'theirs'].flatMap((name) => [d[name] ?? []].flat().flatMap((u) => wordsOf(texts[name].slice(u.start, u.end)))))
      const left = wordsOf(text)
      assert.deepEqual([wordsOf(texts.mine + texts.theirs).filter((word) => !left.includes(word) && !told.includes(word)), left.filter((word, i) => left.indexOf(word) !== i), /\bnull\b/.test(text)], [[], [], false], `${seed}, ${pick}`)
    }
  }
})

/** Edits over the page by the names of their widgets, the way the editor makes them. */
function drafts(list) {
  const mod = read(PAGE)
  const at = (tag, n = 0) => [...mod.elements.values()].filter((el) => el.tag === tag)[n]
  return list.map(({ tag, n, ...edit }, i) => {
    const { id, texts, className } = at(tag, n)
    const own = { uid: `e${i}`, file: FILE, rev: 'old', ...edit }
    if (edit.type === 'class') return { ...own, target: id, was: className.classes }
    if (edit.place) return { ...own, ...(edit.type === 'insert' ? { needs: [], name: 'Блок' } : { id }), place: { [edit.place]: edit.by ? at(...edit.by).id : id } }
    return { ...own, id, ...(edit.type === 'text' && { index: 0, was: texts[0].value }) }
  })
}
/** Takes edits over to the page as the others have left it. */
function carried(list, theirs, pick = () => undefined) {
  const edits = drafts(list)
  const after = changed(PAGE, theirs)
  const done = carry(edits, { file: FILE, before: PAGE, after }, { isModule: true, rev: 'new', parse: read, pick })
  const next = edits.map((e) => done.next.get(e))
  const { draft, failed } = fold(read(after), next.filter(Boolean))
  assert.equal(failed.size, 0)
  return { ...done, types: next.map((e) => e && e.type), text: output(read(after), draft), kinds: done.disputes.map((d) => d.kind) }
}

test('правка находит свой виджет в новой версии файла', () => {
  const { types, kinds, text } = carried(
    [{ type: 'text', tag: 'Text', value: 'Выплаты' }, { type: 'class', tag: 'Container', changes: { '/p': 'p-20' } }, { type: 'insert', tag: 'Row', place: 'before', code: "const Text('Новая')" }, { type: 'move', tag: 'Text', n: 1, place: 'after', by: ['Row'] }],
    [['    return Padding(', "    final title = 'Чай';\n    return Padding("], ['titleLarge', 'titleMedium'], [BOX, BOX.replace('color: AppColors.brand,', 'width: 200,\n            color: AppColors.brand,')], [ROW, ''], [TODAY, ROW + TODAY]],
  )
  assert.deepEqual([kinds, types], [[], ['text', 'class', 'insert', 'move']])
  // The others have put the row first, and the person has put the text last: both stay where they have been put.
  isSame(text, changed(PAGE, [
    ['    return Padding(', "    final title = 'Чай';\n    return Padding("], ["Text('Платежи', style: Theme.of(context).textTheme.titleLarge)", "Text('Выплаты', style: Theme.of(context).textTheme.titleMedium)"],
    [ROW, `          const Text('Новая'),\n${TODAY}`], [TODAY, ROW], ['EdgeInsets.all(12),\n            color', 'EdgeInsets.all(20),\n            width: 200,\n            color'],
  ]))
})

test('спорная правка ждёт ответа и с любым остаётся собой, а остальные идут дальше', () => {
  const list = [{ type: 'text', tag: 'Text', value: 'Выплаты' }, { type: 'class', tag: 'Container', changes: { '/p': 'p-20' } }, { type: 'text', tag: 'Text', n: 1, value: 'Вчера' }]
  const theirs = [["'Платежи'", "'Приходы'"], ['EdgeInsets.all(12)', 'EdgeInsets.all(24)']]
  const open = carried(list, theirs)
  assert.deepEqual([open.kinds, open.types], [['text', 'class'], [undefined, undefined, 'text']])
  const mine = carried(list, theirs, () => 'mine')
  assert.deepEqual(mine.types, ['text', 'class', 'text'])
  isSame(mine.text, changed(PAGE, [["'Платежи'", "'Выплаты'"], ['EdgeInsets.all(12)', 'EdgeInsets.all(20)'], ["'Сегодня'", "'Вчера'"]]))
  const others = carried(list, theirs, () => 'theirs')
  assert.deepEqual([others.types, others.refused.size], [[null, null, 'text'], 2])
  // The block is not there any more. The person may have it back, and only with that the edit has a place.
  const gone = [[BOX, '']]
  assert.deepEqual([carried(list, gone).kinds, carried(list, gone, () => 'mine').types], [['gone'], ['text', 'patch', 'text']])
  assert.match(carried(list, gone, () => 'mine').text, /EdgeInsets\.all\(20\),\n\s+color: AppColors\.brand,\n\s+child: const Text\('Скидки'\)/)
})

test('случайные правки переходят на случайную новую версию и дают то, что выбрано', () => {
  const made = (roll, name) => {
    let { draft } = fold(read(FULL), [])
    const edits = []
    for (let i = 0; i < 3; i++) {
      const one = (list) => list[roll(list.length)]
      const all = [...draft.elements.values()]
      const [text, box, listed, goal] = [one(all.filter((e) => e.texts.length)), one(all.filter((e) => e.tag === 'Container')), one(all.filter((e) => e.list && e.whole)), one(all.filter((e) => e.list))]
      const base = { uid: `${name}${i}`, file: FILE, rev: 'old' }
      const edit = [
        () => ({ ...base, type: 'text', id: text.id, index: 0, value: `${name}${i}`, was: text.texts[0].value }),
        () => ({ ...base, type: 'class', target: box.id, was: box.className.classes, changes: one([{ '/p': `p-${20 + i}` }, { '/bg': 'bg-primary' }, { '/px': 'px-30' }]) }),
        () => ({ ...base, type: 'move', id: listed.id, place: { [one(['before', 'after'])]: goal.id }, name: 'x' }),
        () => ({ ...base, type: 'insert', place: { [one(['before', 'after'])]: goal.id }, code: `const Text('${name}${i}')`, needs: [], name: 'Текст' }),
        () => ({ ...base, type: 'remove', id: listed.id, name: 'x' }),
        () => ({ ...base, type: 'wrap', id: text.id, classes: one(['p-8', 'flex flex-col gap-8']), name: 'x' }),
      ][roll(6)]
      try {
        draft = play(draft, edit())
        edits.push(edit())
      } catch { /* There is nothing of that kind, or it has no place there. */ }
    }
    return { edits, code: output(read(FULL), draft) }
  }
  for (let seed = 1; seed <= 24; seed++) {
    const roll = dice(seed)
    const [mine, theirs] = [made(roll, 'mine'), made(roll, 'theirs')]
    if (!mine.edits.length || mine.code === theirs.code) continue
    for (const pick of ['mine', 'theirs']) {
      const done = carry(mine.edits, { file: FILE, before: FULL, after: theirs.code }, { isModule: true, rev: 'new', parse: read, pick: () => pick })
      const { draft, failed } = fold(read(theirs.code), mine.edits.map((e) => done.next.get(e)).filter(Boolean))
      assert.equal(failed.size, 0, `${seed}, ${pick}`)
      assert.ok(done.rest || isAlike(FILE, output(read(theirs.code), draft), done.text), `${seed}, ${pick}`)
    }
  }
})

test('редактору сказано, о чём спор, словами страницы', async (t) => {
  const own = await shop()
  const told = (mine, theirs, page) => {
    const texts = versions(mine, theirs, page)
    own.put(FILE, texts.theirs)
    own.project.learn()
    const live = own.project.live(own.project.read(FILE))
    const { disputes } = settle(FILE, texts)
    return plainDisputes(disputes.map((d) => ({ ...d, file: FILE, texts })), () => ({ live, words: null }), new Map(), () => false, own.project.speaker())
  }
  const tagOf = (id) => own.elements(FILE).find((el) => el.id === id)?.tag
  await t.test('слова, вид и то, что сказано виджету', () => {
    const [words] = told([["'Платежи'", "'Выплаты'"]], [["'Платежи'", "'Приходы'"]])
    assert.deepEqual([words.kind, tagOf(words.id), words.base.said, words.mine.said, words.theirs.said], ['text', 'Text', 'Платежи', 'Выплаты', 'Приходы'])
    const [look] = told([['EdgeInsets.all(12)', 'EdgeInsets.all(20)']], [['EdgeInsets.all(12)', 'EdgeInsets.all(24)']])
    // All of the widget would say too much.
    assert.deepEqual([look.kind, tagOf(look.id), look.changes.mine, look.mine.code, look.theirs.code], ['class', 'Container', { '/p': 'p-20' }, 'padding: const EdgeInsets.all(20)', 'padding: const EdgeInsets.all(24)'])
    const [label] = told([["'Закрыть'", "'Готово'"]], [["'Закрыть'", "'Уйти'"]])
    assert.deepEqual([label.kind, tagOf(label.id), label.way, label.mine.said, label.theirs.said], ['value', 'AppButton', ['label'], 'Готово', 'Уйти'])
  })
  await t.test('убранное, новое и другой виджет', () => {
    const [gone] = told([[ROW, '']], [["'Вторая'", "'Последняя'"]])
    assert.deepEqual([gone.by, gone.base.blocks], ['mine', [{ tag: 'Row', text: 'Первая', hasElements: true }]])
    // A method that makes a widget has no name for a person, but there are words in it.
    const [part] = told([[NEW, '']], [["'Новое'", "'Свежее'"]])
    assert.deepEqual([part.way, part.base.blocks], [[], [{ tag: '', text: 'Новое' }]].map((one, i) => (i ? one : undefined)))
    const [added] = told([[TODAY, `${TODAY}          const Text('Моё'),\n`]], [[TODAY, `${TODAY}          const SizedBox(height: 8),\n`]])
    assert.deepEqual([added.mine.blocks, added.theirs.blocks], [[{ tag: 'Text', text: 'Моё', hasElements: false }], [{ tag: 'SizedBox', text: '', hasElements: false }]])
    const [other] = told([['          Row(\n', '          Column(\n']], [['          Row(\n', '          Wrap(\n']])
    assert.deepEqual([other.kind, ...['base', 'mine', 'theirs'].map((side) => other[side].blocks[0].tag)], ['tag', 'Row', 'Column', 'Wrap'])
  })
  await t.test('вещь из списка данных зовут по её словам', () => {
    const [name] = told([["name: 'Чай'", "name: 'Чай с мёдом'"]], [["name: 'Чай'", "name: 'Чёрный чай'"]], DATA)
    assert.deepEqual([name.thing, name.way, name.mine.said, name.theirs.said], ['Чай', ['name'], 'Чай с мёдом', 'Чёрный чай'])
  })
  await t.test('вопрос остаётся тем же, что бы ни стало с остальным', () => {
    const theirs = [['EdgeInsets.all(12)', 'EdgeInsets.all(24)']]
    const [one] = told([['EdgeInsets.all(12)', 'EdgeInsets.all(20)']], theirs)
    const [two] = told([['EdgeInsets.all(12)', 'EdgeInsets.all(20)'], ["'Скидки'", "'Акции'"]], [...theirs, ['color: AppColors.brand', 'color: AppColors.line']])
    assert.equal(one.key, two.key)
  })
})
