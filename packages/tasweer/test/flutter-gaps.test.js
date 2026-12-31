// What keeps the blocks of a row apart stands in the row itself in Flutter: an empty box, `SizedBox(height: 16)`, or a line.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { argOf } from '../src/dart/values.js'
import { placesOf } from '../src/flutter/shadow.js'
import { edited, PAGE, pageWith, shop } from './flutter.js'

process.env.TASWEER_OFFLINE = '1'
const NAMES = `import 'package:flutter/material.dart';

const gapH8 = SizedBox(height: 8);
const gapH20 = SizedBox(height: 20);
const gapW20 = SizedBox(width: 20);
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

const elementOf = (tag) => [...lab.project.live(lab.project.read(PAGE)).elements.values()].find((el) => el.tag === tag)
/** How far the look of a row says that its blocks are apart. */
function gapOf(tag = 'Column') {
  const { classes, can, busy } = elementOf(tag).className
  return classes.match(/(?<=(?:^| )gap-)\S+/)?.[0] ?? (can.includes('gap') ? 'нет' : busy.includes('gap') ? 'решает код' : 'нельзя')
}
const gap = (size, tag = 'Column') => () => ({ type: 'class', target: elementOf(tag).id, changes: { '/gap': size === null ? null : `gap-${size}` } })
/** The children of a row in a component that knows `isOpen` and `cards`, after an edit of them. */
async function childrenOf(list, make, before = '    final isOpen = DateTime.now().hour > 9;\n    final cards = [Text(DateTime.now().toString())];\n') {
  const code = (await edited(`Column(children: [${list}])`, make, { before })).code(PAGE)
  return code.slice(code.indexOf('Column(children: [') + 18, code.lastIndexOf('])')).replace(/\s+/g, ' ').trim()
}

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
  // A spring is room itself, so nothing that a person sees goes along with it.
  await all('а — Spacer()', [[move('Spacer()', 'before', 'а'), 'Spacer() а —'], [without('Spacer()'), 'а —']])
  await all('а — б 8 Spacer() 8 в', [[move('Spacer()', 'before', 'б'), 'а — Spacer() б 8 8 в'], [without('Spacer()'), 'а — б 8 8 в']])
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

test('промежуток в виде колонки — это пустые блоки между её блоками', async () => {
  for (const [list, said, tag] of [
    ['а 8 б 8 в', '8'], ['а 8 б 16 в', '[8,16]'], ['а 8 б в', '[8,0]'], ['а 8 8 б', '16'],
    // The room at its ends keeps nothing apart.
    ['20 а 8 б 40', '8'], ['20 а б 40', '0'], ['20 а 40', 'нельзя'], ['а б', 'нет'],
    // Beside a line, and beside room that is as large as it can be, there is one only where the code has it.
    ['а — б 8 в', '8'], ['а 8 — 8 б 16 в', '[8,8,16]'], ['а 8 Spacer() б в', '[8,0]'],
    ['а gapH8 б Gaps.v24 в Room(32) г 40.tall д verticalSpace(16) е Gaps.of(48) ж', '[8,24,32,40,16,48]'],
    ['а SizedBox(height:_DateTime.now().hour*2.0) б 8 в', 'решает код'], ['а (DateTime.now().hour>9?gapH8:gapH20) б', 'решает код'],
    // What is as high as that keeps nothing apart that stands side by side.
    ['а 8 б', 'нет', 'Row'], ['а SizedBox(width:_8) б', '8', 'Row'],
    ['а б', 'нет', 'ListView'], ['а 8 б', '8', 'ListView'], ['а', 'нельзя', 'ListView'],
  ]) {
    await row(list, [], { tag })
    assert.equal(gapOf(tag), said, `${tag ?? 'Column'}: ${list}`)
  }
  // A row that says it itself needs no boxes.
  await row('а 8 б', [], { tag: 'Column' })
  lab.put(PAGE, pageWith(`Column(spacing: 4, children: [Text('а'), SizedBox(height: 8), Text('б')])`))
  assert.equal(gapOf(), '4')
})

test('другой промежуток меняет сами пустые блоки: у всех один или у каждого свой', async () => {
  await all('а 8 б 16 в', [
    [gap('12'), 'а 12 б 12 в'], [gap('[8,12]'), 'а 8 б 12 в'], [gap('[16,8]'), 'а 16 б 8 в'], [gap('AppSpacing.md'), 'а SizedBox(height:_AppSpacing.md) б SizedBox(height:_AppSpacing.md) в'],
    [gap(null), 'а б в'], [gap('0'), 'а б в'], [gap('[0,8]'), 'а б 8 в'], [[gap('12'), gap(null)], 'а б в'], [[gap(null), gap('12')], 'а 12 б 12 в'],
  ])
  // Where there is none yet it is put in, and of several one is enough.
  await all('20 а 8 б в 40', [[gap('12'), '20 а 12 б 12 в 40'], [gap('[8,4]'), '20 а 8 б 4 в 40'], [gap(null), '20 а б в 40']])
  await all('а 8 8 б 16 в', [[gap('12'), 'а 12 б 12 в'], [gap('[16,4]'), 'а 8 8 б 4 в']])
  await all('а 8 — 8 б в', [[gap('12'), 'а 12 — 12 б 12 в'], [gap(null), 'а — б в']])
  assert.equal(await row('а б', gap('12', 'ListView'), { tag: 'ListView' }), 'а 12 б')
  assert.equal(await row('а б', gap('12')), 'а б')
  assert.match(lab.code(PAGE), /Column\(spacing: 12, children:/)
  assert.equal(await row('а SizedBox(width:_8) б в', gap('12', 'Row'), { tag: 'Row' }), 'а SizedBox(width:_12) б SizedBox(width:_12) в')
  await assert.rejects(row('а 8 б 16 в', gap('[1,2,3]')), /Промежутков между блоками здесь 2, а размеров задано 3/)
  await assert.rejects(row('а SizedBox(height:_DateTime.now().hour*2.0) б', gap('12')), /собирается в коде/)
  // Of new boxes none is taken for what has been chosen.
  await row('а б в', gap('12', 'ListView'), { tag: 'ListView' })
  assert.deepEqual(things('ListView').filter(({ word }) => word === '12').map(({ id }) => id.match(/:(\d+)$/)[1]), ['2000', '2001'])
})

test('промежуток, у которого есть имя, меняется на соседний по имени, а новый делается как те, что уже есть', async () => {
  await all('а gapH8 б в', [[gap('20'), 'а gapH20 б gapH20 в'], [gap('24'), 'а 24 б 24 в'], [gap('8'), 'а gapH8 б gapH8 в'], [gap('[20,8]'), 'а gapH20 б gapH8 в']])
  await all('а verticalSpace(8) б в', [[gap('20'), 'а verticalSpace(20) б verticalSpace(20) в']])
  await all('а Room(8) б в', [[gap('20'), 'а Room(20) б Room(20) в']])
  await all('а 8.tall б в', [[gap('20'), 'а 20.tall б 20.tall в'], [gap('13.5'), 'а SizedBox(height:_13.5) б SizedBox(height:_13.5) в']])
  await all('а Gaps.of(8) б gapH8 в', [[gap('20'), 'а Gaps.of(20) б gapH20 в']])
})

test('у промежутка с именем бывает размер с именем рядом, и он тоже может расти с экраном', async () => {
  // Sizes and boxes lie in one class, and only a box may stand among blocks.
  const sizes = (unit) => `import 'package:flutter/material.dart';\nimport 'package:flutter_screenutil/flutter_screenutil.dart';\n\nclass Dimens {\n  static double eight = 8${unit};\n  static double twenty = 20${unit};\n  static const forty = 40.0;\n  static SizedBox box8 = SizedBox(height: eight);\n  static SizedBox box20 = SizedBox(height: Dimens.twenty);\n  static final space16 = 16.verticalSpace;\n}\n`
  const put = (list, unit, size) => edited(`Column(children: [${list}])`, size ? (at) => ({ type: 'class', target: at('Column'), changes: { '/gap': `gap-${size}` } }) : [], { files: { 'lib/dimens.dart': sizes(unit) }, imports: "import 'dimens.dart';" })
  const gapIn = async (list, unit) => {
    const { project, at } = await put(list, unit)
    return (await project.model()).elements[at(PAGE, 'Column')].className.classes.match(/ gap-(\S+)/)?.[1]
  }
  const two = (box) => `Text('а'), ${box}, Text('б')`
  for (const [list, unit, said] of [[two('Dimens.box8'), '', '8'], [two('Dimens.box20'), '', '20'], [two('Dimens.box8'), '.h', '8.h'], [two('Dimens.box20'), '.h', '20.h'], [two('Dimens.space16'), '', '16.h'], [`${two('Dimens.box8')}, Dimens.box20, Text('в')`, '.h', '[8.h,20.h]']]) assert.equal(await gapIn(list, unit), said, list)
  for (const [unit, size, box] of [['', '20', 'Dimens.box20'], ['', '40', 'const SizedBox(height: 40)'], ['.h', '20.h', 'Dimens.box20'], ['.h', '40.h', 'SizedBox(height: 40.h)']]) assert.ok((await put(two('Dimens.box8'), unit, size)).code(PAGE).includes(`[${two(box)}]`), `${size} → ${box}`)
})

test('промежуток возле блока, которого может не быть, остаётся верным и с ним, и без него', async () => {
  const set = (size) => (at) => ({ type: 'class', target: at('Column'), changes: { '/gap': size && `gap-${size}` } })
  const [А, Б, В] = ['а', 'б', 'в'].map((word) => `const Text('${word}')`)
  const box = (n) => `const SizedBox(height: ${n})`
  for (const [list, size, after] of [
    [`${А}, if (isOpen) ${Б}, ${box(8)}, ${В}`, '12', `${А}, if (isOpen) ...[${box(12)}, ${Б}], ${box(12)}, ${В}`],
    [`${А}, ${box(8)}, if (isOpen) ${Б}, ${В}`, '12', `${А}, ${box(12)}, if (isOpen) ...[${Б}, ${box(12)}], ${В}`],
    [`if (isOpen) ${Б}, ${А}, ${box(8)}, ${В}`, '12', `if (isOpen) ...[${Б}, ${box(12)}], ${А}, ${box(12)}, ${В}`],
    [`${А}, if (isOpen) ...[${box(8)}, ${Б}], ${В}`, '12', `${А}, if (isOpen) ...[${box(12)}, ${Б}], ${box(12)}, ${В}`],
    [`${А}, if (isOpen) ...[${box(8)}, ${Б}], ${В}`, null, `${А}, if (isOpen) ...[${Б}], ${В}`],
    [`${А}, if (isOpen) ${box(8)}, if (isOpen) ${Б}, ${box(8)}, ${В}`, null, `${А}, if (isOpen) ${Б}, ${В}`],
    [`${А}, if (isOpen) ...[${box(8)}], ${В}`, null, `${А}, ${В}`],
    // One of two is always there, so one box is enough for both.
    [`${А}, if (isOpen) ...[${Б}] else ...cards, ${box(8)}, ${В}`, '12', `${А}, ${box(12)}, if (isOpen) ...[${Б}] else ...cards, ${box(12)}, ${В}`],
    [`${А}, if (isOpen) ...[${Б}] else ...cards, ${box(8)}, ${В}`, '[0,4,8]', `${А}, if (isOpen) ...[${Б}] else ...[${box(4)}, ...cards], ${box(8)}, ${В}`],
    [`${А}, ...(isOpen ? cards : []), ${box(8)}, ${В}`, '12', `${А}, ...(isOpen ? [${box(12)}, ...cards] : []), ${box(12)}, ${В}`],
    [`${А}, ${box(8)}, for (final card in cards) ...[card, ${box(8)}], ${В}`, '12', `${А}, ${box(12)}, for (final card in cards) ...[card, ${box(12)}], ${В}`],
  ]) assert.equal(await childrenOf(list, set(size)), after, `${list} → ${size}`)
})

test('промежутки пишутся так, как написал бы человек', async () => {
  const set = (tag, size) => (at) => ({ type: 'class', target: at(tag), changes: { '/gap': size && `gap-${size}` } })
  const made = async (code, tag, size, more) => {
    const page = (await edited(code, set(tag, size), more)).code(PAGE)
    return page.slice(page.indexOf('return ') + 7, page.lastIndexOf(';\n  }\n}'))
  }
  const tall = (...lines) => `Column(\n      children: [\n${lines.map((line) => `        ${line}\n`).join('')}      ],\n    )`
  const before = '    final isOpen = DateTime.now().hour > 9;\n'
  assert.equal(
    await made(tall(`const Text('а'),`, 'const SizedBox(height: 8), // small', '// The second one.', `const Text('б'),`, 'if (isOpen)', '  const Text(', `    'в',`, '  ),', `const Text('г'),`), 'Column', '12', { before }),
    tall(`const Text('а'),`, 'const SizedBox(height: 12), // small', '// The second one.', `const Text('б'),`, 'const SizedBox(height: 12),', 'if (isOpen) ...[', '  const Text(', `    'в',`, '  ),', '  const SizedBox(height: 12),', '],', `const Text('г'),`),
  )
  // A list that is made once for the whole app stays so.
  assert.equal(await made(`ListView(children: const [Text('а'), Text('б')])`, 'ListView', '12'), `ListView(children: const [Text('а'), SizedBox(height: 12), Text('б')])`)
  assert.equal(await made(`const Column(children: [Text('а'), SizedBox(height: 8), Text('б')])`, 'Column', null), `const Column(children: [Text('а'), Text('б')])`)
  assert.equal(await made(`ListView(scrollDirection: Axis.horizontal, children: [Text('а'), Text('б')])`, 'ListView', '12'), `ListView(scrollDirection: Axis.horizontal, children: [Text('а'), const SizedBox(width: 12), Text('б')])`)
  // What is made once for all of the boxes is changed there.
  const shared = `Builder(builder: (context) {\n      const space = SizedBox(height: 8);\n      return Column(children: [const Text('а'), space, const Text('б'), space, const Text('в')]);\n    })`
  assert.equal(await made(shared, 'Column', '12'), shared.replace('8', '12'))
  assert.equal(await made(shared, 'Column', '[8,12]'), shared.replace(`'б'), space`, `'б'), const SizedBox(height: 12)`))
  // A list may put it between all of its things itself, and there has to be something.
  const separated = (n) => `ListView.separated(itemCount: 3, itemBuilder: (context, index) => Text('$index'), separatorBuilder: (context, index) => const SizedBox(height: ${n}))`
  assert.deepEqual([await made(separated(8), 'ListView.separated', '12'), await made(separated(8), 'ListView.separated', null)], [separated(12), separated(0)])
})

test('разные промежутки у ряда, который держит все одинаковыми, ставят на их место пустые блоки', async () => {
  const [А, Б, В] = ['а', 'б', 'в'].map((word) => `Text('${word}')`)
  const set = (tag, size) => (at) => ({ type: 'class', target: at(tag), changes: { '/gap': `gap-${size}` } })
  const made = async (code, tag, size) => {
    const page = (await edited(code, set(tag, size))).code(PAGE)
    return page.slice(page.indexOf('return ') + 7, page.lastIndexOf(';\n  }\n}'))
  }
  const box = (n, side = 'height') => `const SizedBox(${side}: ${n})`
  assert.equal(await made(`Column(children: [${А}, ${Б}, ${В}])`, 'Column', '[8,16]'), `Column(children: [${А}, ${box(8)}, ${Б}, ${box(16)}, ${В}])`)
  assert.equal(await made(`Column(spacing: 8, children: [${А}, ${Б}, ${В}])`, 'Column', '[8,16]'), `Column(children: [${А}, ${box(8)}, ${Б}, ${box(16)}, ${В}])`)
  assert.equal(await made(`Row(spacing: 8, children: [${А}, ${Б}, ${В}])`, 'Row', '[0,16]'), `Row(children: [${А}, ${Б}, ${box(16, 'width')}, ${В}])`)
  await assert.rejects(made(`Column(spacing: 8, children: [${А}, ${Б}])`, 'Column', '[8,16]'), /Промежуток между блоками здесь один, а размеров задано 2/)
})

test('после правки промежутка выбран тот же ряд, и он считается одним местом', async () => {
  const done = async (list, size) => {
    await row(list, [])
    const { select, shared } = await lab.project.stage({ type: 'class', target: lab.at(PAGE, 'Column'), changes: { '/gap': `gap-${size}` } }, 'промежуток')
    return [things('Column').map(({ word }) => word).join(' '), select, shared]
  }
  assert.deepEqual(await done('а 8 б 16 в', '[8,20]'), ['а 8 б 20 в', null, undefined])
  assert.deepEqual(await done('а gapH8 б gapH8 в', '13'), ['а 13 б 13 в', null, undefined], 'a name gives way to boxes')
  assert.deepEqual(await done('а б в', '[4,8]'), ['а 4 б 8 в', null, undefined])
})

test('страница знает, что держит блоки порознь, и чей это промежуток', async () => {
  /** What the page is told of the widgets in a row, and the boxes that the editor has for its gaps. */
  const told = async (list, tag = 'Column') => {
    await row(list, [], { tag })
    const mod = lab.project.live(lab.project.read(PAGE))
    const { elements } = await lab.project.model()
    const places = placesOf(mod)
    const nth = (id) => (id === null ? null : things(tag).findIndex((thing) => thing.id === id))
    const of = places.find((place) => place.tag === tag)
    return [Boolean(of.apart), places.filter((place) => place.gap).map(({ id }) => nth(id)), elements[of.id].className.boxes?.map(nth)]
  }
  // Where all of them are as large, nobody has to tell one from the others.
  assert.deepEqual(await told('а 8 б 8 в'), [true, [1, 3], undefined])
  assert.deepEqual(await told('а 8 б 16 в г'), [true, [1, 3], [1, 3, null]])
  assert.deepEqual(await told('20 а 8 — gapH8 б 16 в'), [true, [0, 2, 6], [2, null, 6]])
  assert.deepEqual(await told('а б'), [false, [], undefined])
  assert.deepEqual(await told('а 8 б 16 в', 'Wrap'), [false, [1, 3], undefined])
  lab.put(PAGE, pageWith(`Column(spacing: 4, children: [Text('а'), Container(height: 8), Container(height: 1, color: Colors.red), Text('б')])`))
  assert.deepEqual(placesOf(lab.project.live(lab.project.read(PAGE))).map(({ tag, gap, apart }) => [tag, gap, apart]), [['Column', undefined, undefined], ['Text', undefined, undefined], ['Container', true, undefined], ['Container', undefined, undefined], ['Text', undefined, undefined]])
  // One that a name stands for is told where it is made.
  assert.deepEqual(placesOf(lab.project.live(lab.project.read('lib/gaps.dart'))).filter(({ gap }) => gap).map(({ at }) => at.split(':')[0]), ['3', '4', '5', '6', '8', '9', '15', '23'])
})
