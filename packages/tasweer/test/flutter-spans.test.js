// A text may be made of several pieces: `Text.rich(TextSpan(text: 'Нет аккаунта? ', children: [TextSpan(text: 'Войти', style: …)]))`. Each of them is picked and changed by itself.
import assert from 'node:assert/strict'
import test from 'node:test'
import { marksIn, placesOf } from '../src/flutter/shadow.js'
import { unmarked } from '../src/ids.js'
import { copy, dress, edited, move, PAGE, pageWith, remove, shop, shownBy, wrap } from './flutter.js'

const SPAN = 'TextSpan'
const insert = (block, place) => (at) => ({ type: 'insert', block, place: place(at) })
const text = (tag, nth, value, index = 0) => (at) => ({ type: 'text', id: at(tag, nth), index, value })

/** What the editor knows of each element of such a page: its tag, the one that holds it, the one that is taken with it, and its words. */
async function told(widget, more) {
  const lab = await shop({ [PAGE]: pageWith(widget, more) })
  const { elements } = await lab.project.model()
  const all = Object.values(elements).filter((el) => el.file === PAGE)
  const name = (id) => (id ? `${elements[id].tag} ${all.filter((el) => el.tag === elements[id].tag).findIndex((el) => el.id === id)}` : null)
  return all.map((el) => ({ ...el, parent: name(el.parent), grip: name(el.grip), words: el.texts.map(({ value }) => value).join('|'), look: el.className?.classes ?? '' }))
}

test('каждый кусок текста виден сам по себе, а самый внешний и есть весь текст', async () => {
  const all = await told(`Column(children: [
    Text.rich(TextSpan(text: 'Нет аккаунта? ', style: TextStyle(fontSize: 14), children: [TextSpan(text: 'Войти', style: TextStyle(color: Colors.red)), TextSpan(children: [TextSpan(text: 'или')])]), style: TextStyle(fontSize: 20, height: 2)),
    RichText(text: const TextSpan(style: TextStyle(fontSize: 12), children: [TextSpan(text: 'Раз'), TextSpan(text: 'Два')])),
    FilledButton(onPressed: () {}, child: Text.rich(TextSpan(text: 'Купить ', children: [TextSpan(text: 'сейчас')]))),
  ])`)
  assert.deepEqual(all.map(({ tag, parent, grip, core, takes, words, look }) => [tag, parent, grip, Boolean(core), Boolean(takes), words, look]), [
    ['Column', null, null, false, true, '', 'flex flex-col'],
    // What the piece says counts, and the rest comes from the text around it.
    ['Text.rich', 'Column 0', null, false, false, 'Нет аккаунта?', 'leading-2 text-14'],
    [SPAN, 'Text.rich 0', 'Text.rich 0', false, false, 'Войти', 'text-Colors.red'],
    [SPAN, 'Text.rich 0', 'Text.rich 0', false, false, '', ''],
    [SPAN, 'TextSpan 1', 'Text.rich 0', false, false, 'или', ''],
    ['RichText', 'Column 0', null, false, false, '', 'text-12'],
    [SPAN, 'RichText 0', 'RichText 0', false, false, 'Раз', ''],
    [SPAN, 'RichText 0', 'RichText 0', false, false, 'Два', ''],
    ['FilledButton', 'Column 0', null, false, false, '', ''],
    ['Text.rich', 'FilledButton 0', 'FilledButton 0', true, false, 'Купить', ''],
    // It is the button that is taken by any of its words, and a piece goes without it all the same.
    [SPAN, 'Text.rich 1', 'FilledButton 0', false, false, 'сейчас', ''],
  ])
  assert.deepEqual(all.filter(({ tag }) => tag === SPAN).map(({ moves }) => moves), all.filter(({ tag }) => tag === SPAN).map(() => true))
})

test('кусок бывает и в условии, и в цикле, и в функции, а чужой TextSpan остаётся виджетом', async () => {
  const before = `    final isNew = true;\n    final names = ['а'];\n    final more = <TextSpan>[];\n    more.add(TextSpan(text: 'Потом'));\n`
  const all = await told(`Column(children: [
    RichText(text: isNew ? TextSpan(text: 'Новое') : TextSpan(text: 'Старое')),
    RichText(text: TextSpan(children: [for (final name in names) TextSpan(text: name), if (isNew) TextSpan(text: 'Ещё')])),
    RichText(text: TextSpan(children: more)),
  ])`, { before })
  assert.deepEqual(all.filter(({ tag }) => tag === SPAN).map(({ words, parent, grip, moves, loop }) => [words, parent, grip, moves, loop]), [
    // Nobody knows where the code puts it.
    ['Потом', null, null, false, false],
    ['Новое', null, 'RichText 0', true, false],
    ['Старое', null, 'RichText 0', true, false],
    ['', 'RichText 1', 'RichText 1', false, true],
    ['Ещё', 'RichText 1', 'RichText 1', true, false],
  ])
  const own = `import 'package:flutter/material.dart';\n\nclass TextSpan extends StatelessWidget {\n  const TextSpan({super.key, required this.text});\n  final String text;\n\n  @override\n  Widget build(BuildContext context) => Text(text);\n}\n`
  const lab = await shop({ 'lib/own.dart': own, [PAGE]: pageWith(`Column(children: [TextSpan(text: 'а')])`, { imports: `import 'own.dart';` }).replace(`material.dart';`, `material.dart' hide TextSpan;`) })
  const one = (await lab.project.model()).elements[lab.at(PAGE, SPAN)]
  assert.deepEqual([one.component, one.props, one.grip], ['lib/own.dart#TextSpan', { text: 'а' }, undefined])
})

const RICH = `Column(children: [Text.rich(TextSpan(text: 'Нет аккаунта? ', children: [TextSpan(text: 'Войти', style: TextStyle(color: Colors.red)), const TextSpan(text: ' сейчас')]), style: TextStyle(fontSize: 14)), Text('Ниже')])`
/** What its pieces are after some edits, and what stands around them. */
const after = async (...makes) => (await shownBy(RICH, makes)).replace(/^Column\(children: \[Text\.rich\(TextSpan\((.*)\), style: (?:const )?(.*?)\), Text\('Ниже'\)\]\)$/, '$1 / $2')
const [ENTER, NOW] = [`TextSpan(text: 'Войти', style: TextStyle(color: Colors.red))`, `const TextSpan(text: ' сейчас')`]
const [HEAD, TAIL] = [`text: 'Нет аккаунта? ', children: [`, `] / TextStyle(fontSize: 14)`]

test('слова и вид меняются у своего куска', async () => {
  assert.equal(await after(text('Text.rich', 0, 'Уже с нами?')), `text: 'Уже с нами? ', children: [${ENTER}, ${NOW}${TAIL}`)
  assert.equal(await after(text(SPAN, 0, 'Вход')), `${HEAD}${ENTER.replace('Войти', 'Вход')}, ${NOW}${TAIL}`)
  assert.equal(await after(dress(SPAN, { '/weight': 'font-bold' })), `${HEAD}${ENTER.replace('red', 'red, fontWeight: FontWeight.bold')}, ${NOW}${TAIL}`)
  assert.equal(await after(dress(SPAN, { '/weight': 'font-bold' }, 1)), `${HEAD}${ENTER}, const TextSpan(text: ' сейчас', style: TextStyle(fontWeight: FontWeight.bold))${TAIL}`)
  assert.equal(await after(dress(SPAN, { '/color': null })), `${HEAD}TextSpan(text: 'Войти'), ${NOW}${TAIL}`)
  assert.equal(await after(dress('Text.rich', { '/fontSize': 'text-18' })), `${HEAD}${ENTER}, ${NOW}] / TextStyle(fontSize: 18)`)
})

test('кусок стоит только среди других кусков, и рядом с ним текст становится куском', async () => {
  assert.equal(await after(move(SPAN, 1, (at) => ({ before: at(SPAN) }))), `${HEAD}${NOW}, ${ENTER}${TAIL}`)
  assert.equal(await after(copy(SPAN)), `${HEAD}${ENTER}, ${ENTER}, ${NOW}${TAIL}`)
  assert.equal(await after(remove(SPAN)), `${HEAD}${NOW}${TAIL}`)
  assert.equal(await after(insert('text', (at) => ({ after: at(SPAN, 1) }))), `${HEAD}${ENTER}, ${NOW}, const TextSpan(text: 'Текст')${TAIL}`)
  assert.equal(await after(insert('heading', (at) => ({ before: at(SPAN) }))), `${HEAD}const TextSpan(text: 'Текст'), ${ENTER}, ${NOW}${TAIL}`)
  // From one text into another.
  const two = `Column(children: [RichText(text: TextSpan(children: [TextSpan(text: 'Раз'), TextSpan(text: 'Два')])), Text.rich(TextSpan(children: [TextSpan(text: 'Три')]))])`
  assert.equal(await shownBy(two, move(SPAN, 0, (at) => ({ after: at(SPAN, 2) }))), `Column(children: [RichText(text: TextSpan(children: [TextSpan(text: 'Два')])), Text.rich(TextSpan(children: [TextSpan(text: 'Три'), TextSpan(text: 'Раз')]))])`)

  const PIECE = 'Это фрагмент текста, он может стоять только среди других фрагментов.'
  const ONLY = 'Здесь в коде может стоять только фрагмент текста (TextSpan).'
  const ALONE = 'Фрагмент текста обернуть нельзя. Выберите весь текст.'
  for (const [make, message] of [
    [move(SPAN, 1, (at) => ({ before: at('Text') })), PIECE], [move(SPAN, 1, (at) => ({ into: at('Column') })), PIECE],
    [move('Text', 0, (at) => ({ before: at(SPAN) })), ONLY], [insert('row', (at) => ({ after: at(SPAN) })), ONLY],
    [wrap(SPAN), ALONE], [(at) => ({ type: 'wrap', id: at(SPAN), last: at(SPAN, 1), direction: 'row', name: 'ряд' }), ALONE],
  ]) await assert.rejects(after(make), { message })
  assert.match(await shownBy(RICH, wrap('Text.rich', 0, 'column')), /^Column\(children: \[Column\(.*children: \[Text\.rich\(TextSpan\(.*\), Text\('Ниже'\)\]\)$/)
})

test('кусок, который стоит один, уходит вместе с текстом, а в условии на его месте ничего не видно', async () => {
  const other = `, Text('Ниже')])`
  assert.equal(await shownBy(`Column(children: [Text.rich(_label())${other}`, remove('Text.rich')), `Column(children: [Text('Ниже')])`)
  const choice = `RichText(text: isNew ? TextSpan(text: 'Новое') : TextSpan(text: 'Старое'))`
  const more = { before: '    final isNew = true;\n' }
  const shown = async (make) => (await edited(pageWith(choice, more), make)).code(PAGE).match(/return (.*);/)[1]
  assert.equal(await shown(remove(SPAN)), `RichText(text: isNew ? const TextSpan() : TextSpan(text: 'Старое'))`)
  assert.equal(await shown(text(SPAN, 1, 'Иначе')), `RichText(text: isNew ? TextSpan(text: 'Новое') : TextSpan(text: 'Иначе'))`)
  assert.equal(await shown(dress(SPAN, { '/color': 'text-Colors.blue' })), `RichText(text: isNew ? TextSpan(text: 'Новое', style: const TextStyle(color: Colors.blue)) : TextSpan(text: 'Старое'))`)
  for (const make of [copy(SPAN, 1), insert('text', (at) => ({ after: at(SPAN) }))]) await assert.rejects(shown(make), { message: 'Здесь есть место только для одного блока, рядом с ним ничего не поставить.' })
  const kept = { before: `    final more = <TextSpan>[];\n    more.add(TextSpan(text: 'а'));\n` }
  await assert.rejects(edited(pageWith(`RichText(text: TextSpan(children: more))`, kept), remove(SPAN)), { message: 'Этот фрагмент текста собирается в коде, отдельно его не взять.' })
})

test('вид всего текста пишется туда, где он записан', async () => {
  const both = (piece, whole) => `Text.rich(TextSpan(${piece}children: [TextSpan(text: 'а')])${whole})`
  const from = both('style: TextStyle(fontSize: 20, color: Colors.red), ', ', style: TextStyle(fontSize: 14, height: 2, fontWeight: FontWeight.w600)')
  const to = async (changes, of = from, tag = 'Text.rich') => (await shownBy(of, dress(tag, changes)))
  assert.equal(await to({ '/fontSize': 'text-30' }), from.replace('20', '30'))
  assert.equal(await to({ '/fontSize': 'text-30', '/weight': 'font-bold' }), from.replace('20', '30').replace('w600', 'bold'))
  // Without it in one place, the other would be seen.
  assert.equal(await to({ '/fontSize': null }), both('style: TextStyle(color: Colors.red), ', ', style: TextStyle(height: 2, fontWeight: FontWeight.w600)'))
  assert.equal(await to({ '/fontSize': null, '/color': null, '/weight': null, '/leading': null }), both('', ''))
  // Who shows only pieces has no style of its own.
  const rich = `RichText(text: TextSpan(style: Theme.of(context).textTheme.bodyMedium, children: [TextSpan(text: 'а')]))`
  assert.equal(await to({ '/color': 'text-Colors.blue' }, rich, 'RichText'), rich.replace('bodyMedium', 'bodyMedium?.copyWith(color: Colors.blue)'))
  assert.equal(await to({ '/align': 'text-center', '/long': 'truncate' }, rich, 'RichText'), rich.replace(/\)$/, ', textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis)'))
  assert.equal(await to({ '/color': 'text-Colors.blue' }, `RichText(text: TextSpan(text: 'а'))`, 'RichText'), `RichText(text: TextSpan(text: 'а', style: const TextStyle(color: Colors.blue)))`)
})

test('холст, который художник назвал context, ничего не знает о теме', async () => {
  const code = `import 'package:flutter/material.dart';\n\nclass Painter extends CustomPainter {\n  void _words(Canvas context, String words) {\n    final span = TextSpan(text: words, style: TextStyle(color: Colors.red));\n    TextPainter(text: span).paint(context, Offset.zero);\n  }\n}\n`
  await assert.rejects(edited(code, dress(SPAN, { '/color': 'text-primary' })), { message: 'Здесь код не знает темы приложения. Выберите цвет или стиль, который не из неё.' })
  assert.match((await edited(code, dress(SPAN, { '/color': 'text-Colors.blue' }))).code(PAGE), /TextStyle\(color: Colors\.blue\)/)
})

test('в копии, которая работает, каждый кусок говорит, где он в коде', async () => {
  const code = pageWith(`Column(children: [
      const Text.rich(TextSpan(text: 'а', children: [TextSpan(text: 'б'), TextSpan()])), Text('в'),
      Text.rich(TextSpan(semanticsIdentifier: 'mine', children: [TextSpan(semanticsIdentifier: 'own', text: 'г')])),
    ])`)
  const lab = await shop({ [PAGE]: code })
  const { project } = lab
  const at = () => project.shown(project.read(PAGE))
  const [line] = [code.split('\n').findIndex((l) => l.includes("text: 'б'")) + 1]
  // Those before it on the line have moved it on, and that is the place that it has for the one that reads the copy.
  const said = (column, place) => [line, column, `semanticsIdentifier: 'tasweer:trial.dart:${line}:${place}', `]
  const [first, second] = ["TextSpan(text: 'б'", 'TextSpan()'].map((words) => code.split('\n')[line - 1].indexOf(words) + 1)
  const marks = [said(first + 9, first), said(second + 9, second + `semanticsIdentifier: 'tasweer:trial.dart:${line}:${first}', `.length)]
  assert.deepEqual(marksIn(at()), marks)
  const places = placesOf(at())
  const moved = marks.reduce((sum, [, , words]) => sum + words.length, 0)
  const now = code.split('\n')[line - 1]
  assert.deepEqual(places.filter((one) => one.at.startsWith(`${line}:`)).map((one) => [one.tag, one.at, one.said]), [
    ['Text.rich', `${line}:${now.indexOf('Text.rich') + 1}`, ['а']],
    [SPAN, `${line}:${first}`, ['б']],
    [SPAN, marks[1][2].match(/\d+:\d+/)[0], undefined],
    ['Text', `${line}:${now.indexOf("Text('в')") + 1 + moved}`, ['в']],
  ])
  // An edit stays in the code of the project, and none of this does.
  await project.stage({ type: 'text', id: lab.at(PAGE, SPAN), index: 0, value: 'другое' }, 'слова')
  assert.equal(marksIn(at()).length, 2)
  assert.doesNotMatch(unmarked(lab.code(PAGE)), /tasweer:/)
})

test('место виджета для Flutter — последнее имя в вызове, а после const, new и с типами между именами первое', async () => {
  const own = `import 'package:flutter/material.dart';\n\nclass Box<T> extends StatelessWidget {\n  const Box({super.key});\n  const Box.big({super.key});\n\n  @override\n  Widget build(BuildContext context) => const SizedBox();\n}\n`
  const calls = [
    ['Text(§)', 'Text'], ['const Text(§)', 'Text'], ['Text.rich(TextSpan(text: §))', 'rich'], ['const Text.rich(TextSpan(text: §))', 'Text'], ['new Text.rich(TextSpan(text: §))', 'Text'],
    ['SizedBox.shrink()', 'shrink'], ['const SizedBox.shrink()', 'SizedBox'], ['own.Box()', 'Box'], ['const own.Box()', 'own'], ['own.Box.big()', 'big'], ['const own.Box.big()', 'own'],
    ['own.Box<int>()', 'Box'], ['own.Box<int>.big()', 'own'], ['const own.Box<int>.big()', 'own'],
  ]
  const lines = calls.map(([call], i) => call.replace('§', `'${i}'`))
  const lab = await shop({ 'lib/own.dart': own, [PAGE]: pageWith(`Column(children: [\n${lines.map((line) => `${line},`).join('\n')}\n])`, { imports: `import 'own.dart' as own;` }) })
  const code = lab.code(PAGE).split('\n')
  const places = placesOf(lab.project.shown(lab.project.read(PAGE)))
  assert.deepEqual(lines.map((line, i) => {
    const row = code.findIndex((one) => one.startsWith(line)) + 1
    const [, column] = places.find(({ at, tag }) => at.startsWith(`${row}:`) && tag !== SPAN)?.at.split(':') ?? []
    return [calls[i][0], line.slice(column - 1).match(/^\w+/)?.[0]]
  }), calls)
})
