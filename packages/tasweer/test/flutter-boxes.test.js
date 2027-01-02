// An app tells of a box for each widget of the project, and the page has one element for each block: src/flutter/app/boxes.js runs in the page, and needs nothing of it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { placesOf, wearsOf } from '../src/flutter/shadow.js'
import { PAGE, pageWith, shop } from './flutter.js'

const page = {}
new Function('window', readFileSync(new URL('../src/flutter/app/boxes.js', import.meta.url), 'utf8'))(page)
const { madeAt, spaced, lend, fold } = page.tasweerBoxes

const sidesIn = (said) => said?.match(/-?[\d.]+/g).map(Number) ?? null
/**
 * What the page makes of the boxes of a widget. They are told in rows, and what is deeper stands in the row above it: `Padding Column | its look | its words`. Of two widgets with one name the second is `Text#1`.
 * @param {string} widget
 * @param {string} told with the look of a box comes how large it is (`is`), what it keeps everything else away by (`margin`), and whether something around it says how large it is (`fixed`)
 */
async function boxesOf(widget, told, { files = {}, ...more } = {}) {
  const lab = await shop({ [PAGE]: pageWith(widget, more), ...files })
  const mods = [PAGE, ...Object.keys(files)].map((file) => lab.project.live(lab.project.read(file)))
  const all = mods.map(placesOf)
  const places = all.flat()
  const names = new Map()
  for (const { id, tag } of places) {
    const nth = [...names.values()].filter((name) => name.split('#')[0] === tag).length
    names.set(id, nth ? `${tag}#${nth}` : tag)
  }
  const placeOf = (name) => places.find(({ id }) => names.get(id) === name) ?? assert.fail(`There is no ${name}`)
  const open = []
  const boxes = told.split('\n').filter((row) => row.trim()).map((row, i) => {
    const depth = row.search(/\S/)
    while (open.length && open.at(-1).depth >= depth) open.pop()
    const [of, look = '', text = null] = row.split('|').map((part) => part.trim())
    const said = Object.fromEntries(look.split(';').filter(Boolean).map((one) => one.split(/:(.*)/)))
    const { is = '0 0 100 20', margin, fixed = 0, ...css } = said
    const [x, y, width, height] = sidesIn(is)
    const box = { key: i + 1, parent: open.at(-1)?.key ?? 0, x, y, width, height, css: Object.entries(css).map((one) => one.join(':')).join(';'), text, margin: sidesIn(margin), fixed: Number(fixed), glyph: null, picture: null, widgets: of.split(' ').filter(Boolean).map(placeOf) }
    open.push({ depth, key: box.key })
    return box
  })
  const wears = Object.fromEntries(mods.map((mod, i) => [mod.file.replace('lib/', ''), wearsOf(mod, all[i])]))
  const made = fold(lend(spaced(boxes), wears))
  return { made, names }
}
/** The elements of the page, in rows like those, each with the blocks that it is: `-` for one that is none, as the words in a block that has more than them. */
async function pageOf(...told) {
  const { made, names } = await boxesOf(...told)
  const known = new Map(made.map((box) => [box.key, box]))
  /** The element that a box is, or the one that it is in. */
  const at = (key) => { const box = known.get(key); return box?.into === undefined ? box : at(box.into) }
  const deep = (box) => { const around = at(box.parent); return around ? deep(around) + 1 : 0 }
  return [...known.values()].filter(({ into }) => into === undefined).map((box) => {
    const look = [box.css, box.margin?.some(Boolean) && `margin:${box.margin.join(' ')}`, box.fixed && `fixed:${box.fixed}`].filter(Boolean).join(';')
    return `${'  '.repeat(deep(box))}${[box.ids.map((id) => names.get(id)).join(' ') || '-', look, ...(box.text === null ? [] : [box.text])].join(' | ')}`
  }).join('\n')
}
const rows = (text) => text.split('\n').filter((row) => row.trim()).map((row, _, [first]) => row.slice(first.search(/\S/))).join('\n')
const shows = async (widget, told, has, more) => assert.equal(await pageOf(widget, told, more), rows(has))
/** Which widget wears what is tried on at the element of a block: `margin` is there `padding` of one around it. With a `+` the code has nothing for it yet, and a box right around that widget is going to. */
async function triedOn(block, looks, ...told) {
  const { made, names } = await boxesOf(...told)
  const tagOf = (key) => made.find((box) => box.key === key).widgets.map(({ id }) => names.get(id)).join(' ')
  const { key, lends } = made.find(({ ids }) => ids.some((id) => names.get(id) === block))
  return looks.map((look) => {
    const { keys, as, isNew } = lends.find(({ test }) => test.test(look)) ?? { keys: [key] }
    return `${keys.map(tagOf).join(', ')}: ${isNew ? '+' : ''}${as ? look.replace(...as) : look}`
  })
}

test('блок из нескольких виджетов — один элемент со всем, что они говорят о виде', async () => {
  await shows(`Container(padding: EdgeInsets.all(4), color: Colors.red, child: Text('Новинка'))`, `
    Container | background-color:red;padding:4px 4px 4px 4px
      Text | color:white;font-size:12px | Новинка
  `, `
    Text | background-color:red;padding:4px 4px 4px 4px;color:white;font-size:12px
      - | color:white;font-size:12px | Новинка
  `)
  // What is in such a block stands right in its element.
  await shows(`Container(color: Colors.red, child: Row(children: [Text('Чай'), Icon(Icons.add)]))`, `
    Container | background-color:red
      Row | display:flex;flex-direction:row
        Text | color:white | Чай
        Icon | color:white
  `, `
    Row | background-color:red;display:flex;flex-direction:row
      Text | color:white | Чай
      Icon | color:white
  `)
})

test('место вокруг блока в его элемент не входит', async () => {
  await shows(`Center(child: Padding(padding: EdgeInsets.all(24), child: Column(children: [Text('Пусто')])))`, `
    Center | is:0 0 390 800;offset-anchor:50% 50%
      Padding | is:100 300 190 200;padding:24px 24px 24px 24px
        Column | is:124 324 142 152;display:flex;flex-direction:column
          Text | font-size:12px | Пусто
  `, `
    Column | padding:24px 24px 24px 24px;display:flex;flex-direction:column;offset-position:50% 50%
      Text | font-size:12px | Пусто
  `)
  // The room around something painted is a margin of it.
  await shows(`Padding(padding: EdgeInsets.only(top: 8), child: Container(color: Colors.red, child: Text('Чай')))`, `
    Padding | padding:8px 0px 0px 0px
      Container | background-color:red
        Text | font-size:12px | Чай
  `, `
    Text | background-color:red;font-size:12px;margin:8 0 0 0
      - | font-size:12px | Чай
  `)
  // A block that shares a row stands in that with all that is around it.
  await shows(`Row(children: [Expanded(child: Center(child: Text('Чай')))])`, `
    Row | display:flex;flex-direction:row
      Center | flex:1 1 0%;offset-anchor:50% 50%
        Text | font-size:12px | Чай
  `, `
    Row | display:flex;flex-direction:row
      Text | flex:1 1 0%;font-size:12px;offset-position:50% 50% | Чай
  `)
})

test('элемент страницы знает рамки всех виджетов, из которых он собран, снаружи внутрь', async () => {
  const { made, names } = await boxesOf(`Center(child: Padding(padding: EdgeInsets.all(8), child: Container(color: Colors.red, child: Row(children: [Text('Чай')]))))`, `
    Center | is:0 0 390 800;offset-anchor:50% 50%
      Padding | is:100 300 190 200;padding:8px 8px 8px 8px
        Container | is:108 308 174 184;background-color:red
          Row | is:108 308 174 184;display:flex;flex-direction:row
            Text | font-size:12px | Чай
  `)
  const joined = ({ joined }) => joined.map(({ widgets }) => widgets.map(({ id }) => names.get(id)).join(' '))
  const blockOf = (name) => made.find((box) => box.into === undefined && box.whole.some(({ id }) => names.get(id) === name))
  assert.deepEqual(joined(blockOf('Row')), ['Center', 'Padding', 'Container', 'Row'])
  assert.deepEqual(joined(blockOf('Text')), ['Text'])
})

test('у кнопки, которой размер задаёт другой виджет, одна рамка', async () => {
  await shows(`SizedBox(width: double.infinity, child: FilledButton(onPressed: () {}, child: Text('В корзину')))`, `
    SizedBox | min-width:358px;max-width:358px;fixed:2
      FilledButton | background-color:green;padding:0px 24px 0px 24px;fixed:3
        Text | font-size:14px | В корзину
  `, `
    FilledButton | background-color:green;padding:0px 24px 0px 24px;min-width:358px;max-width:358px;fixed:2
      Text | font-size:14px | В корзину
  `)
})

const badge = (root, { takes = '' } = {}) => ({ imports: "import 'badge.dart';", files: { 'lib/badge.dart': `import 'package:flutter/material.dart';

class Badge extends StatelessWidget {
  const Badge({super.key${takes && ', this.color'}});
${takes}
  @override
  Widget build(BuildContext context) => ${root};
}
` } })
const COLOR = { takes: '  final Color? color;\n' }

test('отступ вокруг копии компонента — её собственный, а не того, что в ней', async () => {
  await shows(`Padding(padding: EdgeInsets.all(8), child: Badge())`, `
    Padding | padding:8px 8px 8px 8px
      Badge Container | background-color:red
        Text | font-size:12px | Новинка
  `, `
    Badge Text | background-color:red;font-size:12px;--lent:m/0;margin:8 8 8 8
      - | font-size:12px | Новинка
  `, badge(`Container(color: Colors.red, child: Text('Новинка'))`))
  // The component has room around it as well.
  await shows(`Padding(padding: EdgeInsets.all(8), child: Badge())`, `
    Padding | padding:8px 8px 8px 8px
      Badge Container | background-color:red;margin:2 2 2 2
        Text | font-size:12px | Новинка
  `, `
    Badge Text | background-color:red;font-size:12px;margin:10 10 10 10
      - | font-size:12px | Новинка
  `, badge(`Container(margin: EdgeInsets.all(2), color: Colors.red, child: Text('Новинка'))`))
})

test('вид, который копии говорят снаружи, есть у неё и у того, что его носит', async () => {
  // Both are one element here, and so the colour is there for either of them.
  await shows(`Badge(color: Colors.red)`, `
    Badge Padding | padding:8px 8px 8px 8px
      Container | background-color:red
        Text | font-size:12px | Новинка
  `, `
    Badge Text | background-color:red;font-size:12px;margin:8 8 8 8
      - | font-size:12px | Новинка
  `, badge(`Padding(padding: EdgeInsets.all(8), child: Container(color: color, child: Text('Новинка')))`, COLOR))
  // And here one of them only holds what wears it.
  await shows(`Badge(color: Colors.red)`, `
    Badge SingleChildScrollView | overflow:auto
      Container | background-color:red
        Text | font-size:12px | Новинка
  `, `
    Badge SingleChildScrollView | overflow:auto;background-color:red;--lent:bg/0
      Text | background-color:red;font-size:12px
        - | font-size:12px | Новинка
  `, badge(`SingleChildScrollView(child: Container(color: color, child: Text('Новинка')))`, COLOR))
})

test('у ряда внутри блока своего элемента нет, а промежутки его остаются', async () => {
  const widget = `Container(color: Colors.red, child: Column(children: [Text('Чай'), SizedBox(height: 8), Text('Кофе')]))`
  const told = `
    Container | is:0 0 100 60;background-color:red
      Column | is:0 0 100 60;display:flex;flex-direction:column
        Text | is:0 0 60 20;color:white | Чай
        SizedBox | is:0 20 0 8
        Text#1 | is:0 28 60 20;color:white | Кофе
  `
  await shows(widget, told, `
    Column | background-color:red;display:flex;flex-direction:column
      Text | color:white | Чай
      SizedBox | 
      Text#1 | color:white | Кофе
  `)
  const { made, names } = await boxesOf(widget, told)
  const { drawn } = made.find(({ ids }) => ids.some((id) => names.get(id) === 'Column'))
  assert.deepEqual([drawn.key, drawn.gap, drawn.spaces], [2, 8, [[4]]])
})

test('без виджета, который виден целиком, от блока остаётся то, что есть', async () => {
  // The app has not drawn the container: something around it shows another one just now.
  await shows(`Column(children: [Container(color: Colors.red, child: Row(children: [Text('Чай')]))])`, `
    Column | display:flex;flex-direction:column
      Row | display:flex;flex-direction:row
        Text | color:white | Чай
  `, `
    Column | display:flex;flex-direction:column
      Text | color:white | Чай
  `)
})

test('что примеряют на блок, то надевает тот из его виджетов, который за это отвечает', async () => {
  const widget = `Padding(padding: EdgeInsets.all(8), child: Opacity(opacity: 0.5, child: Container(padding: EdgeInsets.all(4), color: Colors.red, child: Row(children: [Text('Чай')]))))`
  const told = `
    Padding | padding:8px 8px 8px 8px
      Opacity | opacity:0.5
        Container | background-color:red;padding:4px 4px 4px 4px
          Row | display:flex;flex-direction:row;column-gap:8px
            Text | color:white | Чай
  `
  assert.deepEqual(await triedOn('Row', ['margin-top', 'padding-top', 'background-color', 'opacity', 'column-gap', 'justify-content'], widget, told), [
    'Padding: padding-top', 'Container: padding-top', 'Container: background-color', 'Opacity: opacity', 'Row: column-gap', 'Row: justify-content',
  ])
  // What is in the middle of a page moves with the widget that puts it there.
  assert.deepEqual(await triedOn('Text', ['offset-position', 'color'], `Center(child: Text('Чай'))`, `
    Center | offset-anchor:50% 50%
      Text | color:white | Чай
  `), ['Center: offset-anchor', 'Text: color'])
})

test('чего в коде ещё нет, то примеряет виджет, вокруг которого оно появится', async () => {
  const ROUND = 'border-top-left-radius'
  assert.deepEqual(await triedOn('Text', ['background-color', ROUND, 'padding-top', 'min-height', 'opacity', 'color', 'margin-top'], `Text('Чай')`, `
    Text | color:white | Чай
  `), ['Text: +background-color', `Text: +${ROUND}`, 'Text: +padding-top', 'Text: +min-height', 'Text: +opacity', 'Text: color', 'Text: margin-top'])
  // Each thing goes around another of the widgets of a block, and what one of them says already stays with that.
  assert.deepEqual(await triedOn('Text', ['padding-top', 'background-color', 'margin-top', 'opacity', 'offset-anchor'], `Padding(padding: EdgeInsets.all(8), child: Text('Чай'))`, `
    Padding | padding:8px 8px 8px 8px
      Text | color:white | Чай
  `), ['Padding: padding-top', 'Padding: +background-color', 'Padding: +margin-top', 'Text: +opacity', 'Text: +offset-anchor'])
  // A picture has its corners cut off, and not painted.
  assert.deepEqual(await triedOn('Image.asset', [ROUND, 'width', 'object-fit'], `Image.asset('tea.png')`, `
    Image.asset | object-fit:cover
  `), ['Image.asset: +clip-top-left-radius', 'Image.asset: width', 'Image.asset: object-fit'])
})

test('виджет, который на всё приложение один, — часть того блока, который есть в коде сейчас', () => {
  const at = (place) => ({ file: 'page.dart', place, name: 'Column' })
  const code = (...widgets) => ({ 'page.dart': new Map(widgets.map(([place, more]) => [place, { id: 'a', tag: 'Column', sum: 'x', ...more }])) })
  // The same constant was there two codes ago, by itself. Now there is a padding around it.
  const versions = new Map([[1, code(['3:5'])], [2, code(['9:9'])], [3, code(['3:5', { block: 'a', role: 'core' }], ['7:7', { sum: 'y' }])]])
  assert.deepEqual(madeAt(versions, at('3:5'), 1, 3), { id: 'a', tag: 'Column', sum: 'x', block: 'a', role: 'core', file: 'page.dart', from: 3 })
  // One that is there no more, or has another code, was kept by something, and is known from its own time.
  assert.equal(madeAt(versions, at('9:9'), 2, 3).from, 2)
  versions.set(4, code(['3:5', { sum: 'z' }]))
  assert.deepEqual([madeAt(versions, at('3:5'), 3, 4).from, madeAt(versions, at('3:5'), 4, 4).from], [3, 4])
  // The page may hear of a code later than it runs.
  assert.equal(madeAt(versions, at('3:5'), 3, 5).from, 3)
  assert.equal(madeAt(versions, { ...at('3:5'), name: 'Row' }, 3, 4), null)
})
