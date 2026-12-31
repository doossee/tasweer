// What keeps the blocks of a row apart stands in the row itself in Flutter: an empty box, `SizedBox(height: 16)`, or a line.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { argOf } from '../src/dart/values.js'
import { edited, PAGE, pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const NAMES = `import 'package:flutter/material.dart';

const gapH8 = SizedBox(height: 8);
Widget verticalSpace(double height) => SizedBox(height: height);
class Gaps {
  static const v24 = SizedBox(height: 24);
  static Widget of(double size) => SizedBox(height: size);
}
class Room extends StatelessWidget {
  const Room(this.size, {super.key});
  final double size;
  @override
  Widget build(BuildContext context) => SizedBox(height: size);
}
class Rule extends StatelessWidget {
  const Rule({super.key});
  @override
  Widget build(BuildContext context) => Container(height: 1, color: Colors.red);
}
extension Spaces on num {
  SizedBox get tall => SizedBox(height: toDouble());
}
`
const lab = await shop({ 'lib/gaps.dart': NAMES })

/** A row in short: a word is a text, `К1` a card, `т1` a tile, a number an empty box of that height, — a line, and what has a bracket or a dot in it is code. */
const codeOf = (word) => {
  if (/[(.]|^gap/.test(word)) return word
  if (word === '—') return 'Divider()'
  if (/^\d+$/.test(word)) return `SizedBox(height: ${word})`
  return /^К/.test(word) ? `Card(child: Text('${word}'))` : /^т\d/.test(word) ? `ListTile(title: Text('${word}'))` : `Text('${word}')`
}
const wordOf = (code) => {
  const plain = code.replace(/\/\*tsv.*?\*\/|\bconst /g, '').replace(/\s+/g, ' ')
  return /^SizedBox\(height: (\d+)\)$/.exec(plain)?.[1] ?? (plain === 'Divider()' ? '—' : (/^(?:Text\(|Card\(child: Text\(|ListTile\(title: Text\()'([^']+)'\)*$/.exec(plain)?.[1] ?? plain))
}
const cut = (code, { start, end }) => code.slice(start, end)
/** What the row on the page has in it now: a word for each thing, and the block that this is. */
function things(tag) {
  const mod = lab.project.live(lab.project.read(PAGE))
  const all = [...mod.elements.values()]
  return argOf(all.find((el) => el.tag === tag).node, 'children').value.list.map((node) => ({ word: wordOf(cut(mod.code, node)), id: all.find((el) => el.whole === node)?.id }))
}
/** What a row is after some edits, each of which gets `at(word, nth)` for the place of a thing in it. */
async function row(list, edits, { tag = 'Column', ...more } = {}) {
  lab.put(PAGE, pageWith(`${tag}(children: [${list.split(' ').map((word) => codeOf(word.replaceAll('_', ' '))).join(', ')}])`, { imports: "import 'gaps.dart';", ...more }))
  lab.project.load({ edits: [], sources: {} })
  for (const edit of [edits].flat()) await lab.project.stage(edit((word, nth = 0) => things(tag).filter((thing) => thing.word === word)[nth].id), 'правка')
  return things(tag).map(({ word }) => word.replaceAll(' ', '_')).join(' ')
}
/** @param {string} list @param {[Function | Function[], string][]} cases the edits, and what the row is after them */
const all = async (list, cases, more) => {
  for (const [edits, is] of cases) assert.equal(await row(list, edits, more), is, `${list} → ${is}`)
}
const move = (word, side, to, nth) => (at) => ({ type: 'move', id: at(word), place: { [side]: at(to, nth) } })
const moveAll = (word, last, side, to, nth) => (at) => ({ ...move(word, side, to, nth)(at), last: at(last) })
const without = (word, nth) => (at) => ({ type: 'remove', id: at(word, nth) })
const copy = (word, last) => (at) => ({ type: 'duplicate', id: at(word), ...(last && { last: at(last) }) })
const fresh = (side, to, nth) => (at) => ({ type: 'insert', block: 'text', place: { [side]: at(to, nth) } })

test('блок уходит вместе с промежутком, который был только у него, и остальные стоят, как стояли', async () => {
  await all('а 8 б 16 в', [[without('а'), 'б 16 в'], [without('б'), 'а 16 в'], [without('в'), 'а 8 б'], [[without('а'), without('в')], 'б']])
  // Room at the ends of a row belongs to the row.
  await all('20 а 8 б 40', [[without('а'), '20 б 40'], [without('б'), '20 а 40'], [[without('а'), without('б')], '20 40']])
  await all('заголовок 24 К1 8 К2 8 К3 32 кнопка', [[without('К1'), 'заголовок 24 К2 8 К3 32 кнопка'], [without('К3'), 'заголовок 24 К1 8 К2 32 кнопка'], [without('заголовок'), 'К1 8 К2 8 К3 32 кнопка']])
  await all('т1 — т2 — т3', [[without('т1'), 'т2 — т3'], [without('т2'), 'т1 — т3'], [without('т3'), 'т1 — т2']])
  await all('а б — в', [[without('б'), 'а — в'], [without('в'), 'а б']])
})

test('блок на новом месте стоит от соседей так же далеко, как они друг от друга', async () => {
  await all('а 8 б 16 в', [
    [move('в', 'before', 'а'), 'в 16 а 8 б'], [move('а', 'after', 'в'), 'б 16 в 8 а'], [move('а', 'after', 'б'), 'б 8 а 16 в'], [move('б', 'before', 'а'), 'б 8 а 16 в'],
    [fresh('before', 'а'), 'Текст 8 а 8 б 16 в'], [fresh('after', 'а'), 'а 8 Текст 8 б 16 в'], [fresh('before', 'в'), 'а 8 б 16 Текст 16 в'], [fresh('after', 'в'), 'а 8 б 16 в 16 Текст'],
    [copy('б'), 'а 8 б 8 б 16 в'], [copy('в'), 'а 8 б 16 в 16 в'], [copy('а', 'б'), 'а 8 б 16 а 8 б 16 в'],
  ])
  await all('20 а 8 б 40', [[move('б', 'before', 'а'), '20 б 8 а 40'], [fresh('before', 'а'), '20 Текст 8 а 8 б 40'], [fresh('after', 'б'), '20 а 8 б 8 Текст 40']])
  // Cards stay as far from each other as they are, and so does the button from them.
  await all('заголовок 24 К1 8 К2 8 К3 32 кнопка', [[move('К3', 'before', 'К1'), 'заголовок 24 К3 8 К1 8 К2 32 кнопка'], [move('К1', 'after', 'К3'), 'заголовок 24 К2 8 К3 8 К1 32 кнопка'], [move('К3', 'after', 'заголовок'), 'заголовок 24 К3 8 К1 8 К2 32 кнопка'], [copy('К3'), 'заголовок 24 К1 8 К2 8 К3 8 К3 32 кнопка']])
  await all('а б', [[move('б', 'before', 'а'), 'б а'], [fresh('after', 'а'), 'а Текст б']])
})

test('соседние блоки переставляются вместе, и между ними всё остаётся как было', async () => {
  await all('а 8 б 16 в 24 г', [
    [moveAll('а', 'б', 'after', 'в'), 'в 16 а 8 б 24 г'], [moveAll('а', 'б', 'after', 'г'), 'в 24 г 16 а 8 б'], [moveAll('в', 'г', 'before', 'а'), 'в 24 г 16 а 8 б'], [moveAll('б', 'в', 'before', 'а'), 'б 16 в 8 а 24 г'],
    [[moveAll('а', 'б', 'after', 'в'), moveAll('а', 'б', 'after', 'г')], 'в 24 г 16 а 8 б'],
  ])
  assert.equal(lab.project.edits.length, 1)
  await all('т1 — т2 — т3', [[moveAll('т1', 'т2', 'after', 'т3'), 'т3 — т1 — т2']])
  await all('а б — в', [[moveAll('а', 'б', 'after', '—'), '— а б в'], [moveAll('а', 'б', 'after', 'в'), 'в — а б']])
  // They stand there already, or they are put to one of themselves.
  for (const [side, to] of [['before', 'в'], ['after', '8'], ['before', 'а'], ['after', 'б']]) assert.deepEqual([await row('а 8 б 16 в', moveAll('а', 'б', side, to)), lab.project.edits], ['а 8 б 16 в', []])
  lab.put(PAGE, pageWith(`Column(children: [Text('а'), SizedBox(height: 8), Text('б'), Row(children: [Text('в')])])`))
  lab.project.load({ edits: [], sources: {} })
  const at = (nth) => lab.at(PAGE, 'Text', nth)
  await assert.rejects(lab.project.stage({ type: 'move', id: at(0), last: at(1), place: { after: at(2) } }), /только в своём ряду/)
})

test('линия есть у каждой строки списка, а одна линия между двумя частями остаётся одна', async () => {
  await all('т1 — т2 — т3', [
    [move('т3', 'before', 'т1'), 'т3 — т1 — т2'], [move('т1', 'after', 'т3'), 'т2 — т3 — т1'], [move('т1', 'after', '—', 1), 'т2 — т1 — т3'],
    [copy('т1'), 'т1 — т1 — т2 — т3'], [fresh('after', 'т3'), 'т1 — т2 — т3 — Текст'],
  ])
  await all('т1 — т2 — т3 —', [[move('т1', 'after', '—', 2), 'т2 — т3 — т1 —'], [without('т3'), 'т1 — т2 —']])
  // On which side of the line it comes to stand is told by the side that it is put to.
  await all('а б — в', [[move('в', 'before', '—'), 'а б в —'], [move('б', 'after', '—'), 'а — б в'], [move('в', 'before', 'б'), 'а в — б'], [fresh('before', 'в'), 'а б — Текст в'], [fresh('after', 'б'), 'а б Текст — в']])
  await all('имя 8 — 8 К1', [[fresh('before', 'К1'), 'имя 8 — 8 Текст 8 К1'], [fresh('after', 'имя'), 'имя 8 Текст 8 — 8 К1'], [move('К1', 'before', '—'), 'имя 8 К1 8 —'], [without('—'), 'имя 8 К1'], [move('—', 'before', 'имя'), '— 8 имя 8 К1']])
  await all('20 а 8 б 8 — 40', [[fresh('after', '—'), '20 а 8 б 8 — 8 Текст 40'], [move('б', 'after', '—'), '20 а 8 — 8 б 40']])
})

test('сам промежуток переносится, копируется и убирается как есть', async () => {
  await all('а 8 б 16 в', [[move('8', 'after', 'б'), 'а б 8 16 в'], [without('8'), 'а б 16 в'], [copy('8'), 'а 8 8 б 16 в']])
  // What is put behind the room at the end is meant to stand there.
  await all('20 а 40', [[fresh('after', '40'), '20 а 40 Текст'], [fresh('before', '20'), 'Текст 20 а 40']])
  // It stands there already.
  for (const [side, to] of [['after', '8'], ['after', 'а'], ['before', '16']]) assert.deepEqual([await row('а 8 б 16 в', move('б', side, to)), lab.project.edits], ['а 8 б 16 в', []])
})

test('промежуток узнаётся по имени, у функции, у своего виджета и у числа', async () => {
  await all('а gapH8 б verticalSpace(16) в Gaps.v24 г Room(32) д 40.tall е Gaps.of(48) ж', [
    [without('б'), 'а verticalSpace(16) в Gaps.v24 г Room(32) д 40.tall е Gaps.of(48) ж'],
    [without('г'), 'а gapH8 б verticalSpace(16) в Room(32) д 40.tall е Gaps.of(48) ж'],
    [without('е'), 'а gapH8 б verticalSpace(16) в Gaps.v24 г Room(32) д Gaps.of(48) ж'],
    [move('а', 'after', 'б'), 'б gapH8 а verticalSpace(16) в Gaps.v24 г Room(32) д 40.tall е Gaps.of(48) ж'],
    [fresh('after', 'г'), 'а gapH8 б verticalSpace(16) в Gaps.v24 г Gaps.v24 Текст Room(32) д 40.tall е Gaps.of(48) ж'],
  ])
  await all('т1 Rule() т2 Rule() т3', [[without('т2'), 'т1 Rule() т3'], [move('т3', 'before', 'т1'), 'т3 Rule() т1 Rule() т2']])
  // These do more than that.
  await all('а SizedBox(height:_40,_child:_Text("б")) в', [[without('а'), 'SizedBox(height:_40,_child:_Text("б")) в']])
  await all('а Container(height:_40,_color:_Colors.red) в', [[without('в'), 'а Container(height:_40,_color:_Colors.red)']])
  // It keeps nothing apart in a row, whatever its height is.
  await all('а 8 б', [[without('б'), 'а 8']], { tag: 'Row' })
  // Each of these has a place of its own.
  await all('200 а 10 б', [[without('а'), '200 10 б'], [move('б', 'before', 'а'), '200 б а 10']], { tag: 'Stack' })
})

test('с блоком, которого может не быть, уходит промежуток, который есть только с ним', async () => {
  const before = '    final isOpen = DateTime.now().hour > 9;\n'
  const shown = async (list, make) => {
    const code = (await edited(`Column(children: [${list}])`, make, { before })).code(PAGE)
    return code.slice(code.indexOf('[') + 1, code.lastIndexOf('])')).replace(/\s+/g, ' ').trim()
  }
  const [remove, insert] = [(nth) => (at) => ({ type: 'remove', id: at('Text', nth) }), (nth) => (at) => ({ type: 'insert', block: 'text', place: { after: at('Text', nth) } })]
  const pair = `Text('а'), if (isOpen) const SizedBox(height: 4), if (isOpen) Text('б'), SizedBox(height: 16), Text('в')`
  assert.equal(await shown(pair, remove(1)), `Text('а'), SizedBox(height: 16), Text('в')`)
  assert.equal(await shown(pair, remove(2)), `Text('а'), if (isOpen) const SizedBox(height: 4), if (isOpen) Text('б')`)
  assert.equal(await shown(pair, insert(0)), `Text('а'), const SizedBox(height: 4), const Text('Текст'), if (isOpen) const SizedBox(height: 4), if (isOpen) Text('б'), SizedBox(height: 16), Text('в')`)
  // The room at the ends of an inner list keeps it apart from what is around it.
  const inner = `Text('а'), if (isOpen) ...[SizedBox(height: 12), Text('б')], Text('в')`
  assert.equal(await shown(inner, remove(1)), `Text('а'), if (isOpen) ...[], Text('в')`)
  assert.equal(await shown(inner, insert(1)), `Text('а'), if (isOpen) ...[SizedBox(height: 12), Text('б'), SizedBox(height: 12), const Text('Текст')], Text('в')`)
  assert.equal(await shown(`for (final word in ['а', 'б']) ...[Text(word), SizedBox(height: 8)]`, insert(0)), `for (final word in ['а', 'б']) ...[Text(word), SizedBox(height: 8), const Text('Текст'), SizedBox(height: 8)]`)
})

test('код после этого выглядит как написанный рукой', async () => {
  const TALL = `Column(
      children: [
        // The first one.
        const Text('а'),
        const SizedBox(height: 8), // small
        // The second one.
        Text(DateTime.now().toString()),
        const SizedBox(height: 16),
        const Text('в'), // the last
      ],
    )`
  const parts = { а: `        // The first one.\n        const Text('а'),\n`, 8: `        const SizedBox(height: 8), // small\n`, б: `        // The second one.\n        Text(DateTime.now().toString()),\n`, 16: `        const SizedBox(height: 16),\n`, в: `        const Text('в'), // the last\n`, new8: `        const SizedBox(height: 8),\n` }
  const made = async (make) => (await edited(TALL, make)).code(PAGE)
  const is = (...names) => pageWith(`Column(\n      children: [\n${names.map((name) => parts[name]).join('')}      ],\n    )`)
  assert.equal(await made(() => ({ type: 'move', id: 'lib/trial.dart:16:15', place: { before: 'lib/trial.dart:11:15' } })), is('в', 16, 'а', 8, 'б'))
  assert.equal(await made((at) => ({ type: 'move', id: at('Text', 0), place: { after: at('Text', 2) } })), is('б', 16, 'в', 8, 'а'))
  assert.equal(await made((at) => ({ type: 'remove', id: at('Text', 1) })), is('а', 16, 'в'))
  assert.equal(await made((at) => ({ type: 'duplicate', id: at('Text', 0) })), is('а', 'new8', 'а', 8, 'б', 16, 'в'))
})

test('каждый новый промежуток и блок с ним узнаются порознь, и перенос туда и обратно ничего не оставляет', async () => {
  assert.equal(await row('а 8 — 8 б', copy('б')), 'а 8 — 8 б 8 б')
  const { select } = await lab.project.stage({ type: 'insert', block: 'text', place: { after: things('Column').at(-1).id } }, 'новый')
  const now = things('Column')
  assert.equal(new Set(now.map(({ id }) => id)).size, now.length)
  assert.deepEqual([now.find(({ id }) => id === select).word, now.map(({ word }) => word).join(' ')], ['Текст', 'а 8 — 8 б 8 б 8 Текст'])
  // One is moved twice, and that is one edit. Put back, it is none.
  assert.equal(await row('а 8 б 16 в', [move('в', 'before', 'б'), move('в', 'before', 'а')]), 'в 16 а 8 б')
  assert.equal(lab.project.edits.length, 1)
  assert.equal(await row('а 8 б 16 в', [move('в', 'before', 'а'), move('в', 'after', 'б')]), 'а 8 б 16 в')
  assert.deepEqual(lab.project.edits, [])
})

test('у блоков, собранных вместе, промежуток между ними идёт туда же, куда и новый ряд', async () => {
  const wrapped = async (list, direction, more) => {
    const { tag = 'Column' } = more ?? {}
    await row(list, (at) => ({ type: 'wrap', id: at('а'), last: at('б'), direction, name: 'ряд' }), more)
    const code = lab.code(PAGE)
    return code.slice(code.indexOf(`${tag}(`), code.lastIndexOf(';\n  }\n}')).replace(/\s+/g, ' ').replace(/([([]) /g, '$1').replace(/,? ([)\]])/g, '$1')
  }
  const inside = (kind, words, room = '') => `${kind}(mainAxisSize: MainAxisSize.min, ${room}children: [${words}])`
  assert.equal(await wrapped('а 8 б 16 в', 'row'), `Column(children: [${inside('Row', `Text('а'), SizedBox(width: 8), Text('б')`)}, SizedBox(height: 16), Text('в')])`)
  assert.equal(await wrapped('а 8 б 16 в', 'column'), `Column(children: [${inside('Column', `Text('а'), SizedBox(height: 8), Text('б')`)}, SizedBox(height: 16), Text('в')])`)
  // Nothing kept them apart, or it cannot do it there.
  assert.equal(await wrapped('а б 16 в', 'row'), `Column(children: [${inside('Row', `Text('а'), Text('б')`, 'spacing: AppSpacing.md, ')}, SizedBox(height: 16), Text('в')])`)
  assert.equal(await wrapped('а gapH8 б 16 в', 'row'), `Column(children: [${inside('Row', `Text('а'), Text('б')`, 'spacing: AppSpacing.md, ')}, SizedBox(height: 16), Text('в')])`)
})
