import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plainDisputes } from '../../tasweer/src/disputes.js'
import { settle } from '../../tasweer/src/settle.js'
import { PAGE, pageWith, shop } from '../../tasweer/test/flutter.js'
import './alias.js'
import { inline } from './page.js'

const { canWrap, copyAll, moveAll, nthIn, nthOf, outermost, wrapAll } = await import('../src/lib/blocks.ts')
const { copyAround, isAbout, saidBy } = await import('../src/lib/copies.ts')
const { optionsOf, storyOf, titleOf } = await import('../src/lib/disputes.ts')
const { WELL, comingOf, conditionNow, isHolder, isPiece, mean, plainTrouble, readyName, smallName } = await import('../src/lib/flutter.ts')
const { rowOf } = await import('../src/lib/icons.ts')
const { hasOwnLook, inHand, isDeaf, isStaged, onlyInAll, quickOf, slotOf, usualOf } = await import('../src/lib/kinds.ts')
const { dropAt, layerRows } = await import('../src/lib/layers.ts')
const { listOf, propertiesOf, shownNow, stepBy, stepFor, stepsOf, themeFor } = await import('../src/lib/properties.ts')
const { colorWords, propName, typeWords, valueName } = await import('../src/lib/names.ts')
const { preview } = await import('../src/lib/preview.ts')
const { decidesOn, withRoom } = await import('../src/lib/sides.ts')
const { findDrops, homeIn, isBox, linesIn, lookOf, meant, nextTo, pulledBy, readTree, step, wholeOf } = await import('../src/lib/tree.ts')
const { choicesOf } = await import('../src/lib/variants.ts')
const { linesOf, nameOf } = await import('../src/lib/words.ts')

const [HOME, BADGE, BUTTON] = ['lib/pages/home_page.dart', 'lib/widgets/app_badge.dart', 'lib/widgets/app_button.dart']
const { project, at } = await shop()
const model = { ...(await project.model()), platform: 'flutter' }
const widget = (...asked) => model.elements[at(...asked)]

test('widgets go by the words of a person, and those of the project by their names', () => {
  const named = (...asked) => nameOf(model, widget(...asked))
  assert.deepEqual([[HOME, 'Scaffold'], [HOME, 'AppBar'], [HOME, 'ListView'], [HOME, 'Row'], [HOME, 'SizedBox'], [HOME, 'ProductCard'], [BUTTON, 'FilledButton'], [BADGE, 'Container']].map((asked) => named(...asked)), ['Страница', 'Шапка', 'Список', 'Ряд', 'Промежуток', 'ProductCard', 'Кнопка', 'Текст'])
  assert.equal(nameOf(model, { ...widget(HOME, 'ListView'), tag: 'ListView.builder' }), 'Список')
  assert.equal(nameOf(model, { ...widget(HOME, 'Row'), tag: 'Hopscotch' }), 'Hopscotch')
  assert.deepEqual(['headlineSmall', 'labelLarge', 'AppText.price'].map(typeWords), ['Заголовок страницы, мелкий', 'Подпись, крупная', 'price'])
  assert.deepEqual(['onSurfaceVariant', 'AppColors.brand', 'Colors.red.shade100', 'primary/50'].map(colorWords), ['Приглушённый текст', 'Фирменный', 'Красный 100', 'Главный 50%'])
})

test('of a widget only that is shown which it can be told', () => {
  assert.deepEqual(quickOf(widget(HOME, 'Text', 1)), ['fontSize', 'weight', 'color', 'align'])
  assert.deepEqual(quickOf(widget(HOME, 'Row')), ['direction', 'gap', 'items'])
  // A badge is its words and the ground behind them, as a button is.
  assert.deepEqual(quickOf(widget(BADGE, 'Container')), ['bg', 'color', 'fontSize', 'radius'])
  // Its padding is not the same on all sides.
  const box = { ...widget(HOME, 'Row'), className: { target: 'a', classes: 'px-8 py-2 bg-primary', can: ['bg', 'radius', 'p', 'px', 'py'] } }
  assert.deepEqual(quickOf(box), ['bg', 'px', 'py', 'radius'])
  assert.deepEqual(quickOf(widget(BUTTON, 'Icon')), ['size', 'color'])
  // A ground and corners are not in the code of the row, and come into it with the first of them.
  assert.deepEqual(usualOf(widget(HOME, 'Row')), ['direction', 'items', 'justify', 'gap', 'bg', 'radius'])
  const [text, icon, card] = [widget(HOME, 'Text', 1), widget(BUTTON, 'Icon'), widget(HOME, 'ProductCard')].map((el) => el.className)
  assert.deepEqual(onlyInAll([text, icon], false, false), ['color', 'opacity'])
  // Copies of a component have room around them and a size, as any block has. What they are painted with is a thing of the component.
  assert.deepEqual(['stretch', 'm', 'w', 'opacity', 'p', 'bg'].filter((property) => onlyInAll([card, card], true, true).includes(property)), ['stretch', 'm', 'w', 'opacity'])
  assert.deepEqual([isDeaf(model, widget('lib/main.dart', 'MaterialApp')), isDeaf(model, widget(HOME, 'Text'))], [true, false])
  assert.ok(!isStaged(model, model.insertable[0].key), 'there is no page with its variants')
})

/** A page with one widget, the way the editor knows it. */
async function paged(widget) {
  const lab = await shop({ [PAGE]: pageWith(widget) })
  const model = { ...(await lab.project.model()), platform: 'flutter' }
  return { model, of: (...asked) => model.elements[lab.at(PAGE, ...asked)] }
}

test('a block that the code builds of several widgets is one for the editor, and is called by what it is as a whole', async () => {
  const cases = [
    [`Card(child: Padding(padding: const EdgeInsets.all(8), child: Column(children: [Text('а')])))`, 'Column', 'Карточка'],
    [`Padding(padding: const EdgeInsets.all(8), child: Row(children: [Text('а')]))`, 'Row', 'Ряд'],
    [`SizedBox(width: 90, child: OutlinedButton(onPressed: () {}, child: Text('а')))`, 'OutlinedButton', 'Кнопка'],
    // What stands in the middle of a painted box is another block, and the box is the one that says where.
    [`Container(height: 44, color: Colors.white, child: Center(child: Icon(Icons.search)))`, 'Center', 'Блок'],
    [`Center(child: Icon(Icons.search))`, 'Icon', 'Иконка'],
  ]
  for (const [widget, tag, name] of cases) {
    const { model, of } = await paged(widget)
    assert.equal(nameOf(model, of(tag)), name, widget)
  }
})

test('what the code has nothing of yet is offered all the same, where a widget around the block can say it', async () => {
  const { model, of } = await paged(`Column(children: [Text('а'), Container(height: 96, color: Colors.white, child: Text('б')), Icon(Icons.home), Image.asset('a.png'), Row(children: [Text('в')])])`)
  const [text, banner, icon, picture, row] = [['Text'], ['Text', 1], ['Icon'], ['Image.asset'], ['Row']].map((asked) => of(...asked))
  const offered = (el, ...names) => names.filter((name) => onlyInAll([el.className], false, false).includes(name))
  const all = ['p', 'm', 'bg', 'radius', 'w', 'opacity']
  assert.deepEqual([text, banner, icon, picture].map((el) => offered(el, ...all)), [['p', 'bg', 'radius', 'w', 'opacity'], all, ['m', 'opacity'], ['m', 'radius', 'w', 'opacity']])
  // The ground and the corners are looked for first. A place for what is in it has only a block that may be larger than that.
  assert.deepEqual([text, banner, row].map((el) => usualOf(el).filter((name) => ['bg', 'radius', 'innerAt'].includes(name))), [['bg', 'radius'], ['bg', 'radius', 'innerAt'], ['bg', 'radius']])
  assert.deepEqual(quickOf(banner), ['bg', 'color', 'fontSize', 'radius'])
  assert.deepEqual(slotOf(model, icon, undefined).makes, ['m', 'opacity'])
})

test('a hand pulls a block also by what its code says nothing of yet', async () => {
  const { model, of } = await paged(`Column(children: [OutlinedButton(onPressed: () {}, child: Text('а')), Row(children: [Text('б')]), Container(height: 1 > 2 ? 40 : 60, color: Colors.white, child: Text('в'))])`)
  const pulled = (el) => ['w', 'h', 'minH', 'p', 'radius'].filter((name) => inHand(model, el.className, false, { tasweer: [el.id] }).includes(name))
  // A button is as high as it is told. What a row holds may be more than that.
  assert.deepEqual([pulled(of('OutlinedButton')), pulled(of('Row'))], [['w', 'h', 'p', 'radius'], ['w', 'h', 'minH', 'p', 'radius']])
  // How high this one is the code decides.
  assert.deepEqual(pulled(of('Text', 2)), ['w', 'minH', 'p', 'radius'])
  assert.deepEqual(inHand(model, { ...of('Row').className, own: { gap: ['gap'] } }, false, undefined).includes('gap'), false)
})

test('the hint of a button is called that in its panel and in the list of changes', async () => {
  const { model, of } = await paged(`Tooltip(message: 'Поделиться', child: IconButton(onPressed: () {}, icon: Icon(Icons.share)))`)
  const button = of('IconButton')
  assert.deepEqual(button.settings.map(({ as, name }) => propName(as ?? name)), ['Вариант', 'Подсказка'])
  assert.equal(linesOf(model, { type: 'prop', id: button.id, name: 'message', value: 'Отправить' })[0].text, 'Подсказка: «Отправить»')
})

test('a widget that Flutter has ready comes in kinds, and is called by its name in the list of changes', () => {
  assert.deepEqual(model.ready.map(readyName), ['Кнопка', 'Кнопка с иконкой', 'Поле', 'Карточка', 'Строка списка', 'Аккордеон', 'Галочка', 'Метка', 'Аватар', 'Линия'])
  const button = widget(BUTTON, 'FilledButton')
  const [kind, ...more] = choicesOf(button, null)
  assert.deepEqual([kind.name, kind.now, kind.values.map(valueName), more], ['variant', 'solid', ['Сплошной', 'Мягкий', 'С тенью', 'Контурный'], []])
  assert.deepEqual(kind.edit('outline'), { type: 'prop', id: button.id, name: 'variant', value: 'outline' })
  assert.deepEqual(choicesOf(widget(HOME, 'Row'), null), [])
  const said = (edit) => linesOf(model, edit).map(({ text }) => text)
  assert.deepEqual(['FilledButton', 'TextField', 'row'].map((block) => said({ type: 'insert', block, place: { after: button.id } })), [['Вставка: кнопка'], ['Вставка: поле'], ['Вставка: ряд']])
  assert.deepEqual(['labelText', 'hintText', 'helperText', 'centerTitle'].map(propName), ['Подпись', 'Подсказка в поле', 'Пояснение под полем', 'Заголовок по центру'])
})

test('a copy that is told its look is changed right where it stands', () => {
  const told = (...can) => ({ id: 'a', tag: 'PayButton', component: 'pay', className: { target: 'a', classes: '', parts: [], can } })
  assert.deepEqual([hasOwnLook(model, told('bg', 'radius')), hasOwnLook(model, told('stretch')), hasOwnLook(model, widget(HOME, 'AppButton')), hasOwnLook({ ...model, platform: 'react' }, told('bg'))], [true, false, false, false])
  // Of a button that counts most which is seen first.
  assert.deepEqual(quickOf(told('fontSize', 'weight', 'bg', 'color', 'w', 'h', 'p', 'radius')), ['bg', 'color', 'fontSize', 'radius'])
})

test('steps are plain numbers and names of the project, without what only a site has', () => {
  const { theme } = model
  const utils = (property) => stepsOf(property, theme).map((step) => step.util)
  assert.deepEqual(utils('p').slice(0, 7), ['p-0', 'p-1', 'p-2', 'p-4', 'p-6', 'p-AppSpacing.sm', 'p-10'])
  assert.deepEqual(utils('w').filter((util) => /auto|fit|screen|\//.test(util)), [])
  assert.deepEqual(stepsOf('stretch', theme).map((step) => step.name), ['Всё свободное место', 'Не больше свободного места'])
  assert.deepEqual([stepBy('stretch', 'flex-3', theme).name, stepBy('leading', 'leading-1.35', theme).name, stepBy('gap', 'gap-7', theme).px], ['Свободное место, долей: 3', '135%', 7])
  assert.ok(propertiesOf(theme).includes('typo'))
  assert.ok(!propertiesOf({ ...theme, typo: undefined }).includes('typo'))
})

test('a size is shown in what the app counts it in, and the next one is counted in the same', () => {
  const units = { across: 'w', along: 'h', text: 'sp', radius: 'r' }
  const themeAt = (property, now = null) => themeFor(model.theme, property, now, { units, classes: 'flex flex-row' })
  const { name, code, css } = stepBy('px', 'px-7.w', themeAt('px', 'px-7.w'))
  assert.deepEqual([name, code, css], ['7', '7.w', 'calc(7px * var(--tasweer-unit-w, 1))'])
  // A size that has a name says itself what it is.
  assert.deepEqual(stepsOf('px', themeAt('px')).slice(0, 7).map((step) => step.util), ['px-0', 'px-1.w', 'px-2.w', 'px-4.w', 'px-6.w', 'px-AppSpacing.sm', 'px-10.w'])
  assert.deepEqual([['fontSize', '19'], ['gap', '7'], ['radius', '13'], ['w', '333']].map(([property, typed]) => stepFor(property, typed, themeAt(property)).util), ['text-19.sp', 'gap-7.w', 'rounded-13.r', 'w-333.w'])
  // What is counted in pixels goes on with them.
  assert.equal(stepFor('py', '7', themeAt('py', 'py-8')).util, 'py-7')
  // The page says how many pixels one of them is.
  const style = { paddingLeft: '34px', getPropertyValue: (name) => (name === '--tasweer-unit-w' ? '3.4' : '') }
  assert.deepEqual([shownNow('pl', style, themeAt('pl')), shownNow('pl', style, model.theme)], ['10', '34'])
  assert.equal(themeFor({ ...model.theme, plain: false }, 'px', null, { units, classes: '' }).unit, undefined)
})

test('a share of the screen is shown and typed as per cent', () => {
  const at = (property, now, units = {}) => themeFor(model.theme, property, now, { units, classes: 'flex flex-col' })
  const { name, of, css } = stepBy('w', 'w-33.3.vw', at('w', 'w-33.3.vw'))
  assert.deepEqual([name, of, css], ['33.3%', 'ширины экрана', 'calc(33.3px * var(--tasweer-unit-vw, 1))'])
  // A size that is one already goes on with shares. Among pixels there are only those that blocks have.
  const offered = (property, now) => stepsOf(property, at(property, now)).filter((step) => step.of).map((step) => step.name).join(' ')
  assert.deepEqual([offered('w'), offered('pl'), offered('pl', 'pl-5.vw')], ['25% 33.3% 50% 66.7% 75%', '', '1% 2% 3% 4% 5% 6% 8% 10% 12% 15% 20% 25% 30% 40% 50%'])
  const typed = (property, now, text, units) => {
    const own = at(property, now, units)
    return stepFor(property, text, own, now && stepBy(property, now, own)).util
  }
  assert.deepEqual([typed('w', null, '50%'), typed('w', null, '45,5 %'), typed('h', null, '40%'), typed('left', null, '-10%'), typed('gap', null, '2%')], ['w-50.vw', 'w-45.5.vw', 'h-40.vh', '-left-10.vw', 'gap-2.vh'])
  // The whole of it is as wide as there is room.
  assert.deepEqual([typed('w', null, '100%'), typed('w', 'w-50.vw', '100%')], ['w-full', 'w-100.vw'])
  assert.deepEqual([typed('w', 'w-50.vw', '60'), typed('w', 'w-50.vw', '120px'), typed('w', 'w-50.vw', '120 px', { across: 'w' })], ['w-60.vw', 'w-[120px]', 'w-120.w'])
  assert.deepEqual([typed('gap', 'gap-[2.vh,8]', '3%, 8'), typed('gap', 'gap-2.vh', '2%, 12px'), typed('gap', 'gap-2.vh', '2,5%')], ['gap-[3.vh,8]', 'gap-[2.vh,12px]', 'gap-2.5.vh'])
})

test('an icon is as large as it is drawn, whatever box it stands in', () => {
  const style = (icon) => ({ width: '48px', getPropertyValue: (name) => (name === '--tasweer-icon' ? icon : '') })
  assert.deepEqual([shownNow('size', style('24px'), model.theme), shownNow('size', style(''), model.theme), shownNow('w', style('24px'), model.theme)], ['24', '48', '48'])
})

/** A page of Flutter as the editor finds it: one canvas, and an element out of sight for each widget. */
function page(...inside) {
  const looks = new Map()
  const defaultView = { innerWidth: 400, innerHeight: 800, tasweerMirror: {}, getComputedStyle: (dom) => looks.get(dom) }
  const doc = { defaultView, querySelector: () => null, querySelectorAll: () => [], documentElement: { clientWidth: 400, clientHeight: 800 } }
  const build = ([ids, place, ...kids]) => {
    const top = looks.size * 50
    const dom = { ownerDocument: doc, tasweer: ids, matches: () => false, getBoundingClientRect: () => ({ left: 0, right: 400, width: 400, top, bottom: top + 40, height: 40 }) }
    looks.set(dom, { position: 'absolute', color: 'red', clipPath: 'none', getPropertyValue: (name) => (name === '--tasweer-place' ? place : '') })
    dom.children = kids.map(build)
    for (const kid of dom.children) kid.parentElement = dom
    return dom
  }
  const root = { children: inside.map(build) }
  doc.getElementById = (id) => (id === 'tasweer-mirror' ? root : null)
  return { doc, root }
}

test('what stands for the widgets is read as the tree of any page', () => {
  const [scaffold, bar, list, title, row, card] = [at(HOME, 'Scaffold'), at(HOME, 'AppBar'), at(HOME, 'ListView'), at(HOME, 'Text', 1), at(HOME, 'Row'), at(HOME, 'ProductCard')]
  const [box, column] = [at('lib/widgets/product_card.dart', 'Container'), at('lib/widgets/product_card.dart', 'Column')]
  // One element can be several widgets, and one between them can be of nobody in the project.
  const { doc, root } = page([[scaffold], '', [[bar], ''], [undefined, '', [[list], '', [[title], ''], [[row], '', [[card, box], '', [[column], '']]]]]])
  const tree = readTree(doc)
  assert.deepEqual(tree.all.map((node) => [node.id, node.parent?.id ?? null]), [[scaffold, null], [bar, scaffold], [list, scaffold], [title, list], [row, list], [card, row], [box, card], [column, box]])
  const dom = root.children[0].children[1].children[0].children[1].children[0]
  assert.equal(tree.byDom.get(dom).id, box)
  assert.equal(tree.byId.get(card)[0].doms[0], dom)
  // A page is pressed, and a new block goes into the list on it, not beside its header.
  assert.equal(homeIn(model, tree, tree.roots[0], null).id, list)
  assert.deepEqual([list, title, row].map((id) => isBox(model, tree.byId.get(id)[0])), [true, false, true])
})

test('while a component is shown by itself, the tree has its samples and not the page under them', () => {
  const [title, button, other] = [at(HOME, 'Text', 1), at(HOME, 'AppButton'), at(HOME, 'AppButton', 1)]
  const inside = at('lib/widgets/app_button.dart', 'FilledButton')
  const { doc, root } = page([[title], ''], ['', '', [[button, inside], ''], [[other, inside], '']])
  const samples = root.children[1]
  assert.deepEqual(readTree(doc).roots.map(({ id }) => id), [title, button, other])
  doc.querySelector = (words) => (words === '[data-samples]' ? samples : null)
  const tree = readTree(doc)
  assert.deepEqual(tree.all.map((node) => [node.id, node.parent?.id ?? null]), [[button, null], [inside, button], [other, null], [inside, other]])
  assert.equal(tree.byId.get(inside).length, 2)
})

test('a block that comes to a cell of a table is shown a line in that cell, and one of its row another place in the row', async () => {
  const lab = await shop({ [PAGE]: pageWith(`Table(children: [TableRow(children: [Text('а'), Text('б')])])`) })
  const model = { ...(await lab.project.model()), platform: 'flutter' }
  const [table, first, second] = [lab.at(PAGE, 'Table'), lab.at(PAGE, 'Text'), lab.at(PAGE, 'Text', 1)]
  const { doc, root } = page([[table], '', [[first], ''], [[second], '']])
  const [box] = root.children
  const put = (dom, left, right, bottom) => (dom.getBoundingClientRect = () => ({ left, right, top: 0, bottom, width: right - left, height: bottom }))
  put(box, 0, 400, 40)
  box.children.forEach((dom, i) => put(dom, 200 * i, 200 * i + 200, 40))
  const tree = readTree(doc)
  const at = (carried) => {
    const [{ place, line }] = findDrops(model, tree, null, carried && tree.byId.get(carried)[0], tree.byId.get(first)[0], 180, 30)
    return [place, line.right - line.left < 5 ? 'beside' : 'under']
  }
  assert.deepEqual(at(null), [{ after: first }, 'under'])
  assert.deepEqual(at(second), [{ after: first }, 'beside'])
})

test('something small goes into the row, the field or the bar that it is held over, and anything else between them', async () => {
  const lab = await shop({ [PAGE]: pageWith(`Scaffold(appBar: AppBar(title: Text('а')), body: ListView(children: [ListTile(title: Text('б')), TextField(), Row(children: [Icon(Icons.home), IconButton(onPressed: null, icon: Icon(Icons.home))]), Card(child: Text('в'))]))`) })
  const model = { ...(await lab.project.model()), platform: 'flutter' }
  const [scaffold, bar, title, list, tile, field, row, icon, button, card] = [['Scaffold'], ['AppBar'], ['Text'], ['ListView'], ['ListTile'], ['TextField'], ['Row'], ['Icon'], ['IconButton'], ['Card']].map(([tag]) => lab.at(PAGE, tag))
  const { doc, root } = page([[scaffold], '', [[bar], '', [[title], '']], [[list], '', [[tile], ''], [[field], ''], [[row], '', [[icon], ''], [[button], '']], [[card], '']]])
  const tree = readTree(doc)
  const put = (id, left, top, right, bottom) => Object.assign(tree.byId.get(id)[0].doms[0], { getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) })
  put(scaffold, 0, 0, 400, 800)
  put(bar, 0, 0, 400, 56)
  put(title, 16, 16, 80, 40)
  put(list, 0, 56, 400, 800)
  put(tile, 0, 56, 400, 112)
  put(field, 0, 112, 400, 168)
  put(row, 0, 168, 400, 216)
  put(icon, 0, 180, 24, 204)
  put(button, 24, 168, 72, 216)
  put(card, 0, 216, 400, 316)
  const [placeOf, nodeOf] = [(node, over, x, y, fresh) => findDrops(model, tree, null, node && nodeOf(node), nodeOf(over), x, y, fresh)[0].place, (id) => tree.byId.get(id)[0]]
  const found = { icon: { name: 'home', source: 'package:flutter/material.dart#Icons' } }
  // In the middle of a row it goes in, and at its edge between the rows.
  for (const [node, fresh] of [[null, found], [icon, null], [button, null], [null, { block: 'Checkbox' }]]) {
    assert.deepEqual(placeOf(node, tile, 200, 84, fresh), { into: tile, first: true })
    assert.deepEqual(placeOf(node, field, 200, 140, fresh), { into: field, first: true })
    assert.deepEqual(placeOf(node, tile, 200, 108, fresh), { after: tile })
    assert.deepEqual(placeOf(node, title, 40, 28, fresh), { into: bar, first: true })
  }
  // A card is too tall for the bar, and a new block that is not small goes beside a row.
  assert.deepEqual(placeOf(card, title, 40, 28), { before: tile })
  assert.deepEqual(placeOf(card, tile, 200, 70), { before: tile })
  assert.deepEqual(placeOf(null, tile, 200, 90, { block: 'Card' }), { after: tile })
  assert.deepEqual(placeOf(null, bar, 300, 28, { block: 'text' }), { into: bar })
  // The page itself still means its list, and not the bar over it.
  assert.equal(homeIn(model, tree, nodeOf(scaffold), null).id, list)
  // Through the menu it goes into what is chosen, and the words of a bar stand for it.
  const goal = (id, what) => rowOf(model, nodeOf(id), what)
  assert.deepEqual([goal(tile), goal(tile, 'Checkbox'), goal(tile, 'Card'), goal(bar, 'IconButton'), goal(field), goal(card), goal(title, 'IconButton'), goal(title, 'Card'), goal(tile, null)], [tile, tile, null, bar, field, null, bar, null, null])
  assert.deepEqual([{ tag: 'IconButton.filled' }, { tag: 'FaIcon' }, { block: 'Switch' }, found, { componentKey: 'a#B' }, { tag: 'Text', icon: 'x' }].map(smallName), ['IconButton', 'icon', 'Switch', 'icon', null, 'Text'])
})

test('blocks step over the room between them, and are neighbours with nothing but room between', async () => {
  const lab = await shop({ [PAGE]: pageWith(`Column(children: [Text('а'), SizedBox(height: 8), Text('б'), SizedBox(height: 16), Card(), Divider(), Icon(Icons.home), if (kIsWeb) Text('в'), SizedBox(height: 90)])`) })
  const model = { ...(await lab.project.model()), platform: 'flutter' }
  const [a, small, b, large, card, line, icon, maybe, foot] = [['Text'], ['SizedBox'], ['Text', 1], ['SizedBox', 1], ['Card'], ['Divider'], ['Icon'], ['Text', 2], ['SizedBox', 2]].map(([tag, nth]) => lab.at(PAGE, tag, nth))
  const next = (ids, isBack) => nextTo(model, ids.map((id) => model.elements[id]), isBack)?.id
  // A line that stands there only once is something to get over.
  assert.deepEqual([next([a], false), next([b], true), next([b], false), next([card], false), next([line], false), next([a, b], false), next([maybe], false), next([a], true)], [b, a, card, line, icon, card, undefined, undefined])
  // Room itself goes by one thing at a time.
  assert.deepEqual([next([small], false), next([large], true), next([foot], true)], [b, b, maybe])

  const whole = (id) => id
  const picked = (...ids) => outermost(model, ids, whole)
  const said = (edits) => edits.map(({ name, ...edit }) => edit)
  assert.deepEqual(said(copyAll(model, picked(a, b))), [{ type: 'duplicate', id: a, last: b }])
  assert.deepEqual(said(wrapAll(model, picked(b, card), 'row')), [{ type: 'wrap', id: b, last: card, direction: 'row' }])
  assert.deepEqual(said(moveAll(model, picked(a, b), { after: card })), [{ type: 'move', id: a, last: b, place: { after: card } }])
  // There is another one between these.
  assert.deepEqual(said(copyAll(model, picked(a, card))), [{ type: 'duplicate', id: a }, { type: 'duplicate', id: card }])
  assert.deepEqual(said(moveAll(model, picked(a, card), { after: icon })), [{ type: 'move', id: a, place: { after: icon } }, { type: 'move', id: card, place: { after: a } }])

  const { doc, root } = page([[lab.at(PAGE, 'Column')], '', ...[a, small, b, large, card, line, icon, maybe, foot].map((id) => [[id], ''])])
  const [column] = root.children
  const put = (dom, top, bottom) => (dom.getBoundingClientRect = () => ({ left: 0, right: 400, top, bottom, width: 400, height: bottom - top }))
  const tops = [0, 40, 48, 88, 104, 204, 220, 244, 264, 354]
  put(column, 0, 354)
  column.children.forEach((dom, i) => put(dom, tops[i], tops[i + 1]))
  const tree = readTree(doc)
  const place = (carried, y) => findDrops(model, tree, null, carried && tree.byId.get(carried)[0], tree.byId.get(lab.at(PAGE, 'Column'))[0], 200, y)[0].place
  assert.deepEqual([place(null, 43), place(null, 47), place(null, 300), place(icon, 90), place(icon, 101)], [{ after: a }, { before: b }, { after: maybe }, { after: b }, { before: card }])
  // Room goes beside room as well.
  assert.deepEqual(place(small, 90), { before: large })
  // In the list of layers it is seen where a block stands already. The gaps of the row are not there, and the keyboard goes over them. A line is seen, and so is room that stands behind all others.
  const rows = layerRows(model, tree, null, new Map(), new Set())
  assert.deepEqual(rows.slice(1).map(({ nodes }) => nodes[0].id), [a, b, card, line, icon, maybe, foot])
  column.children.forEach((dom) => (dom.getClientRects = () => [dom.getBoundingClientRect()]))
  const walk = (id, way) => step(model, tree, tree.byId.get(id)[0], null, way)?.id
  assert.deepEqual([walk(a, 'next'), walk(b, 'previous'), walk(card, 'next'), walk(small, 'next'), walk(maybe, 'next')], [b, a, line, b, foot])
  const drop = (dragged, over, part) => dropAt(model, tree, null, rows, rows.findIndex(({ nodes }) => nodes[0].id === over), part, dragged, false)?.place ?? null
  assert.deepEqual([drop(a, b, 0.1), drop(a, b, 0.9), drop(b, a, 0.9), drop(small, b, 0.1), drop(small, b, 0.9)], [null, { after: b }, null, null, { after: b }])
})

test('the part that was picked in a block is picked in its copy, though not each number there is a block', () => {
  const ids = ['lib/a.dart:5:3', 'lib/a.dart:6:5', 'lib/a.dart:+u:0', 'lib/a.dart:+u:2', 'lib/a.dart:+u:5', 'lib/a.dart:+v:0']
  const model = { elements: Object.fromEntries(ids.map((id) => [id, { id }])) }
  assert.equal(nthIn(model, { id: ids[0], picked: ids[1] }), 1)
  assert.deepEqual([0, 1, 2, 3].map((n) => nthOf(model, ids[2], n)), [ids[2], ids[3], ids[4], ids[2]])
})

test('a button and a row of a list go as a whole when they are taken by their words', async () => {
  const lab = await shop({ [PAGE]: pageWith(`Column(children: [ListTile(title: Text('а'), subtitle: Text('б')), FilledButton(onPressed: () {}, child: Text('в')), Card(child: Text('г')), for (final name in ['д']) ListTile(title: Text('д'), subtitle: Text('е'))])`) })
  const model = { ...(await lab.project.model()), platform: 'flutter' }
  const [column, row, button, card, repeated] = [['Column'], ['ListTile'], ['FilledButton'], ['Card'], ['ListTile', 1]].map(([tag, nth]) => lab.at(PAGE, tag, nth))
  const [title, second, words, plain, name, more] = [0, 1, 2, 3, 4, 5].map((nth) => lab.at(PAGE, 'Text', nth))
  const { doc } = page([[column], '', [[row], '', [[title], ''], [[second], '']], [[button], '', [[words], '']], [[card], '', [[plain], '']], [[repeated], '', [[name], ''], [[more], '']]])
  const tree = readTree(doc)
  const whole = (id) => wholeOf(model, tree, id, null)
  assert.deepEqual([title, second, words, plain, name, row].map(whole), [row, second, button, plain, repeated, row])
  // On the page any words of a row will do, and they are what is pulled only where they stand for nothing else.
  assert.deepEqual([title, second, words, plain, name, more, card].map((id) => pulledBy(model, tree.byId.get(id)[0]).id), [row, row, button, plain, repeated, repeated, card])
  // It is the button that is copied, by its own name, and the row that something new stands under.
  const [block] = outermost(model, [words], whole)
  assert.deepEqual([block.id, block.picked, copyAll(model, [block])], [button, words, [{ type: 'duplicate', id: button, name: 'Кнопка' }]])
  assert.deepEqual(outermost(model, [words, button, title], whole).map(({ id }) => id), [row, button])
  // A press is about the button first, and about its words once it is selected, or they are. The words of a row are one thing of several in it.
  const [at, pressed] = [(id) => tree.byId.get(id)?.[0] ?? null, (id, selected) => meant(model, tree, at(id), null, at(selected)).id]
  assert.deepEqual([pressed(words), pressed(words, card), pressed(words, button), pressed(words, words), pressed(button), pressed(title), pressed(plain)], [button, button, words, words, button, title, plain])
})

test('a press on the words of a button is about the button, also where they stand in a row beside an icon', async () => {
  const lab = await shop({ [PAGE]: pageWith(`Column(children: [FilledButton(onPressed: () {}, child: Row(children: [Icon(Icons.home), Text('а')])), ListTile(title: Text('б'), trailing: Row(children: [Text('в')]))])`) })
  const model = { ...(await lab.project.model()), platform: 'flutter' }
  const [column, button, icon, row] = ['Column', 'FilledButton', 'Icon', 'ListTile'].map((tag) => lab.at(PAGE, tag))
  const [inner, beside] = [0, 1].map((nth) => lab.at(PAGE, 'Row', nth))
  const [words, title, more] = [0, 1, 2].map((nth) => lab.at(PAGE, 'Text', nth))
  const { doc } = page([[column], '', [[button], '', [[inner], '', [[icon], ''], [[words], '']]], [[row], '', [[title], ''], [[beside], '', [[more], '']]]])
  const tree = readTree(doc)
  const [at, pressed] = [(id) => tree.byId.get(id)?.[0] ?? null, (id, selected) => meant(model, tree, at(id), null, at(selected)).id]
  assert.deepEqual([pressed(words), pressed(words, title), pressed(words, button), pressed(words, icon), pressed(title), pressed(more)], [button, button, words, words, title, more])
  // An icon beside the words is chosen by itself.
  assert.equal(pressed(icon), icon)
})

test('a piece of a text is chosen at once, and goes among the pieces of any text by the lines that they stand on', async () => {
  const lab = await shop({ [PAGE]: pageWith(`Column(children: [Text.rich(TextSpan(text: 'а', children: [TextSpan(text: 'б'), TextSpan(text: 'в')])), RichText(text: TextSpan(children: [TextSpan(text: 'г')])), FilledButton(onPressed: () {}, child: Text.rich(TextSpan(children: [TextSpan(text: 'д')]))), Card(), RichText(text: TextSpan(children: steps()))])`, { before: `    List<TextSpan> steps() => [TextSpan(text: 'е')];\n` }) })
  const model = { ...(await lab.project.model()), platform: 'flutter' }
  const [column, text, rich, button, label, card, given] = [['Column'], ['Text.rich'], ['RichText'], ['FilledButton'], ['Text.rich', 1], ['Card'], ['RichText', 1]].map(([tag, nth]) => lab.at(PAGE, tag, nth))
  const [step, long, last, far, inner] = [0, 1, 2, 3, 4].map((nth) => lab.at(PAGE, 'TextSpan', nth))
  const { doc } = page([[column], '', [[text], '', [[long], ''], [[last], '']], [[rich], '', [[far], '']], [[button], '', [[label], '', [[inner], '']]], [[card], ''], [[given], '', [[step], '']]])
  const tree = readTree(doc)
  const at = (id) => tree.byId.get(id)?.[0] ?? null
  const put = (id, left, top, right, bottom) => Object.assign(at(id).doms[0], { getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) })
  put(column, 0, 0, 400, 400)
  put(text, 0, 0, 300, 40)
  // It begins behind the first word and ends in the next line, where the last piece goes on.
  put(long, 0, 0, 300, 40)
  Object.assign(doc.defaultView.getComputedStyle(at(long).doms[0]), { clipPath: 'polygon(300px 0px, 300px 20px, 80px 20px, 80px 40px, 0px 40px, 0px 20px, 100px 20px, 100px 0px)' })
  put(last, 80, 20, 200, 40)
  put(rich, 0, 60, 300, 80)
  put(far, 0, 60, 60, 80)
  put(button, 0, 100, 400, 140)
  put(label, 100, 110, 300, 130)
  put(inner, 100, 110, 200, 130)
  put(card, 0, 160, 400, 300)
  put(given, 0, 320, 300, 340)
  put(step, 0, 320, 60, 340)
  assert.deepEqual(linesIn(at(long).doms[0]), [{ left: 100, top: 0, right: 300, bottom: 20 }, { left: 0, top: 20, right: 80, bottom: 40 }])
  assert.deepEqual(linesIn(at(last).doms[0]), [{ left: 80, top: 20, right: 200, bottom: 40 }])

  const drop = (carried, over, x, y, fresh) => findDrops(model, tree, null, at(carried), at(over), x, y, fresh)[0]
  const [first, second] = [drop(last, long, 110, 10), drop(far, long, 70, 30)]
  assert.deepEqual([first.place, first.line.right, first.line.bottom], [{ before: long }, 98, 20])
  assert.deepEqual([second.place, second.line.left, second.line.top], [{ after: long }, 82, 20])
  // The end of the line is not nearer to what stands in the next one.
  assert.deepEqual(drop(far, text, 290, 18).place, { after: long })
  assert.deepEqual([drop(long, far, 10, 70).place, drop(long, far, 50, 70).place, drop(far, inner, 110, 120).place], [{ before: far }, { after: far }, { before: inner }])
  // A function may give the pieces of a text, and then they are in no widget of the code.
  assert.deepEqual([model.elements[step].parent, drop(far, step, 10, 330).place, drop(far, given, 200, 330).place], [null, { before: step }, { after: step }])
  // Where there is no text it stays in its own, and what was copied goes like the piece itself.
  assert.deepEqual([drop(far, card, 200, 200).place, drop(null, far, 10, 70, { kinds: ['TextSpan'] }).place], [null, { before: far }])
  assert.deepEqual([drop(card, long, 110, 10).place, drop(null, far, 10, 62, { block: 'text' }).place], [{ before: text }, { before: rich }])

  const pressed = (id, selected) => meant(model, tree, at(id), null, at(selected)).id
  assert.deepEqual([pressed(long), pressed(far, rich), pressed(inner), pressed(inner, button)], [long, far, button, inner])
  assert.deepEqual([[long], [long, last], [text], [text, rich]].map((ids) => canWrap(model, ids.map((id) => model.elements[id]))), [false, false, true, true])
  assert.deepEqual([model.elements[long], { tag: 'TextSpan', component: 'lib/own.dart#TextSpan' }, { kinds: ['TextSpan'] }, { kinds: ['TextSpan', 'Text'] }, { block: 'text' }, model.elements[text]].map((what) => isPiece(model, what)), [true, false, true, false, false, false])
  assert.ok(!isPiece({ platform: 'react' }, model.elements[long]), 'a site may have a component by that name')
})

test('a widget floats only when the app says so', () => {
  const { root } = page([['a'], ''], [['b'], 'absolute'])
  assert.deepEqual(root.children.map((dom) => [lookOf(dom).position, lookOf(dom).color]), [['static', 'red'], ['absolute', 'red']])
})

/** One element of such a page with more of a look, and with what the app says of it. */
function stand(ids, look, said = {}) {
  const [dom] = page([ids, '']).root.children
  Object.assign(dom.ownerDocument.defaultView.getComputedStyle(dom), look, { getPropertyValue: (name) => said[name] ?? '' })
  return Object.assign(dom, { getAttribute: () => null })
}

test('a copy wears the look of what is in it, and the box around that has none of it', () => {
  // The copy of a button and the box that it begins with are one element, and the button in that is what is painted.
  const dom = stand(['copy', 'box'], { backgroundColor: 'rgb(255, 0, 0)', borderTopLeftRadius: '12px', paddingLeft: '24px' }, { '--lent': 'bg/0 radius/0' })
  const seen = (id) => {
    mean([id])
    const { backgroundColor, borderTopLeftRadius, paddingLeft } = lookOf(dom)
    return [backgroundColor, borderTopLeftRadius, paddingLeft]
  }
  assert.deepEqual([seen('copy'), seen('box')], [['rgb(255, 0, 0)', '12px', '24px'], ['rgba(0, 0, 0, 0)', '0px', '24px']])
  assert.deepEqual([isHolder(dom, 'copy'), isHolder(dom, 'box'), isHolder(stand(['copy', 'box'], {}), 'box')], [false, true, false])
  // The room around a copy is not what the eye sees of it.
  assert.equal(isHolder(stand(['copy', 'box'], {}, { '--lent': 'm/0' }), 'box'), false)
  mean([])
})

test('the look that a copy says itself is told apart from that of the component', () => {
  const [KNOB, CARD] = ['lib/knob.dart#Knob', 'lib/card.dart#Card']
  const inside = (id, className = { target: id, classes: '' }) => ({ id, tag: 'Container', owner: KNOB, component: null, className })
  const copy = (id, component, props = {}, dynamic = []) => ({ id, tag: component.split('#')[1], owner: null, component, props, dynamic })
  const box = inside('box', { target: 'box', classes: 'rounded-xl', asks: { radius: ['radius'], bg: ['color', 'tone'], pl: ['pad'], long: ['lines'] }, busy: ['pl'] })
  const elements = Object.fromEntries([box, inside('words'), copy('round', KNOB, { radius: 10, pad: 4 }), copy('red', KNOB, {}, ['tone']), copy('plain', KNOB), copy('card', CARD, { radius: 2 })].map((el) => [el.id, el]))
  const { root } = page([['page'], '', [['round', 'box'], '', [['words'], '']], [['red'], '', [['box'], '']], [['card', 'plain', 'box'], '']])
  const [round, red, plain] = root.children[0].children
  const around = (id, dom) => copyAround({ ...model, elements }, elements[id], dom)?.id ?? null
  // A copy and the first widget in it are one element of the page, or the copy is further out.
  assert.deepEqual([around('box', round), around('words', round.children[0]), around('box', red.children[0]), around('box', plain)], ['round', 'round', 'red', 'plain'])
  assert.deepEqual([around('box', undefined), around('box', root.children[0]), around('round', round)], [null, null, null])
  // What every copy has to say is nobody's own: there is nothing else that it could be.
  const own = (id, dom) => slotOf({ ...model, elements }, elements[id], dom).own
  assert.deepEqual([own('box', round), own('box', red.children[0]), own('box', plain), own('words', round.children[0])], [{ radius: ['radius'] }, { bg: ['tone'] }, undefined, undefined])
  assert.deepEqual(saidBy(null, box), {})
})

test('a look that is tried on in a component is not for the copies that have their own', () => {
  assert.deepEqual([['radius', 'borderTopLeftRadius'], ['radius', 'borderTopWidth'], ['borderWidth', 'borderTopWidth'], ['borderColor', 'borderLeftColor'], ['bg', 'backgroundColor'], ['bg', 'color']].map(([property, name]) => isAbout([property], name)), [true, false, true, true, true, false])
  const doms = [{ id: 'own' }, { id: 'other' }].map((one) => ({ ...one, style: inline({ backgroundColor: '', color: 'red' }) }))
  const looks = () => doms.map(({ style }) => [style.backgroundColor, style.color])
  const keeps = (dom, name) => dom.id === 'own' && isAbout(['bg'], name)
  preview(doms, { backgroundColor: 'blue', color: 'white' }, keeps)
  assert.deepEqual(looks(), [['', 'white'], ['blue', 'white']])
  // Where nothing of it is for an element, that is left alone.
  preview(doms, { backgroundColor: 'green' }, keeps)
  assert.deepEqual(looks(), [['', 'red'], ['green', 'red']])
  preview([], null)
  assert.deepEqual(looks(), [['', 'red'], ['', 'red']])
})

test('what a copy has of its own is said in a few words', () => {
  const words = (properties, can) => listOf(properties, { can, busy: [] })
  assert.equal(words(['bg', 'radius'], ['bg', 'radius', 'p']), 'фон, скругление')
  assert.equal(words(['pl', 'pr', 'mt'], ['p', 'm']), 'отступ внутри, отступ снаружи')
  assert.equal(words(['borderWidth', 'borderT', 'borderR', 'borderColor'], ['borderWidth']), 'рамка, цвет рамки')
  assert.deepEqual([words(['color', 'fontSize'], ['color', 'fontSize']), words(['color'], ['color', 'size'])], ['цвет текста, размер текста', 'цвет'])
})

test('one side may be the business of the code while the others are not', () => {
  const only = ['bg', 'py', 'pl', 'pt', 'pb']
  assert.deepEqual(['p', 'pl', 'pr', 'pt', 'm', 'ml', 'bg', 'radius'].map((property) => decidesOn(only, property)), [true, true, false, true, false, false, true, false])
  assert.deepEqual([null, undefined, ['p']].map((all) => decidesOn(all, 'pr')), [true, true, true])
})

test('a side that an icon in a field takes for itself is not offered', () => {
  const field = { id: 'a', tag: 'TextField', component: null, className: { target: 'a', classes: '', parts: [], can: ['p'] } }
  const taken = (said) => slotOf(model, field, stand(['a'], {}, said)).taken
  assert.deepEqual([taken({ '--taken': 'pl pr' }), taken({})], [['pl', 'pr'], undefined])
})

test('one side of a room that nobody has told goes to the code with the others', () => {
  const here = (classes, platform = 'flutter') => ({ platform, elements: { a: { className: { classes } } } })
  const look = { paddingTop: '20px', paddingRight: '12px', paddingBottom: '12.004px', paddingLeft: '12px', marginTop: '0px', marginRight: '0px', marginBottom: '0px', marginLeft: '8px' }
  const dom = Object.assign(stand(['a'], look), { style: inline() })
  const room = (classes, changes, platform) => withRoom(here(classes, platform), { type: 'class', target: 'a', changes }, () => dom).room
  const p = { t: 20, r: 12, b: 12, l: 12 }
  assert.deepEqual(room('', { '/pl': 'pl-32' }), { p })
  assert.deepEqual(room('bg-primary', { '/px': 'px-24', '/mt': 'mt-4' }), { p, m: { t: 0, r: 0, b: 0, l: 8 } })
  // What the code says is known, and what only goes away needs nothing. A site has its sides one by one.
  assert.deepEqual([room('py-4', { '/pl': 'pl-32' }), room('', { '/pl': null }), room('', { '/bg': 'bg-primary' }), room('', { '/pl': 'pl-32' }, 'react')], [undefined, undefined, undefined, undefined])
  // The room is that from before anything was tried on.
  const styles = dom.ownerDocument.defaultView.getComputedStyle(dom)
  Object.defineProperty(styles, 'paddingLeft', { get: () => dom.style.paddingLeft || '12px' })
  preview([dom], { paddingLeft: '32px' })
  assert.equal(lookOf(dom).paddingLeft, '32px')
  assert.deepEqual(room('', { '/pl': 'pl-32' }), { p })
  preview([], null)
})

test('with the first place for what is in a block the code is told how large the block is by what is around it', () => {
  const edit = (classes, changes, fixed = '0') => withRoom({ platform: 'flutter', elements: { a: { className: { classes } } } }, { type: 'class', target: 'a', changes }, () => stand(['a'], {}, { '--tasweer-fixed': fixed })).fixed
  assert.deepEqual(['0', '1', '2', '3'].map((fixed) => edit('h-96', { '/innerAt': 'place-center' }, fixed)), [{ x: false, y: false }, { x: true, y: false }, { x: false, y: true }, { x: true, y: true }])
  // It has one already, or loses it.
  assert.deepEqual([edit('h-96 place-left', { '/innerAt': 'place-center' }, '3'), edit('h-96', { '/innerAt': null }, '3')], [undefined, undefined])
})

test('what two sides have made of a widget is asked about in the words of a person', async () => {
  const lab = await shop()
  const asked = async (mine, theirs) => {
    const base = lab.onDisk(HOME)
    const [m, t] = [mine, theirs].map((pieces) => pieces.reduce((code, [from, to]) => (assert.ok(code.includes(from), from), code.replace(from, () => to)), base))
    const texts = { base, mine: m, theirs: t }
    lab.project.parse(HOME, base)
    const { disputes } = settle(HOME, texts)
    // The page has the version of the others.
    lab.put(HOME, t)
    lab.project.learn()
    const live = lab.project.live(lab.project.read(HOME))
    const told = plainDisputes(disputes.map((d) => ({ ...d, file: HOME, texts })), () => ({ live, words: null }), new Map(), () => false, lab.project.speaker())
    const here = { ...(await lab.project.model()), platform: 'flutter' }
    lab.put(HOME, base)
    lab.project.learn()
    const choice = { about: 'edits', from: null, disputes: told }
    return told.map((d) => [titleOf(here, d).text, storyOf(choice, d), ...optionsOf(here, choice, d).map((o) => o.text)])
  }
  const ROW = lab.onDisk(HOME).match(/ {10}Row\([^]*?\n {10}\),\n/)[0]
  assert.deepEqual(await asked([['24', '32']], [['24', '16']]), [['Список: отступ внутри', null, '32', '16']])
  assert.deepEqual(await asked([["'Лавка'", "'Наша лавка'"]], [["'Лавка'", "'Лавка у дома'"]]), [['Текст', null, 'Наша лавка', 'Лавка у дома']])
  assert.deepEqual(await asked([["'В корзину'", "'Купить'"]], [["'В корзину'", "'Беру'"]]), [['AppButton: подпись', null, 'Купить', 'Беру']])
  assert.deepEqual(await asked([['height: 8', 'height: 12']], [['height: 8', 'height: 20']]), [['Промежуток: высота', null, '12', '20']])
  assert.deepEqual(await asked([[ROW, '']], [["'В корзину'", "'Беру'"]]), [['Ряд «В корзину»', 'Вы убрали этот блок, а в коде он изменился.', 'Убрать', 'Оставить']])
  assert.deepEqual(await asked([[ROW, ROW.replace('Row', 'Column')]], [[ROW, ROW.replace('Row', 'Wrap')]]), [['Вид блока «В корзину»', null, 'Колонка', 'Ряд с переносом']])
  assert.deepEqual(await asked([[ROW, `${ROW}          const SizedBox(height: 4),\n`]], [[ROW, `${ROW}          const Divider(),\n`]]), [['Новое в одном месте', 'Здесь новое и у вас, и в коде.', 'Оставить всё', 'Промежуток', 'Линия']])
  const press = await asked([['_count++', '_count += 2']], [['_count++', '_count += 3']])
  assert.deepEqual(press, [['AppButton: что делает нажатие', null, null, null]])
})

test('an app is on its way as long as its page comes or its code is being built, and its note changes only with what is new in it', () => {
  const as = (state) => comingOf({ start: state && { state } })
  assert.deepEqual(['comes', 'builds', 'failed', 'waits', 'unbuilt', null].map(as), ['comes', 'builds', null, null, null, null])
  assert.equal(comingOf(null), null)
  const start = { state: 'unbuilt', problem: 'Ошибок: 2.', isLack: false, files: [], said: [] }
  const was = conditionNow(WELL, { unbuilt: 'error', behind: null, start })
  assert.equal(was.start, start)
  assert.equal(conditionNow(was, { unbuilt: 'error', behind: null, start }), was)
  assert.equal(conditionNow(was, { unbuilt: 'lack', behind: null, start }).unbuilt, 'lack')
  assert.equal(conditionNow(was), WELL)
  assert.equal(conditionNow(WELL), WELL)
})
test('what stops an app or breaks its page is told in plain words, where they are known', () => {
  const told = [
    ['Unsupported operation: DefaultFirebaseOptions have not been configured for web - you can reconfigure this by running the FlutterFire CLI again.', 'Firebase в этом проекте настроен только для телефона.'],
    ["Assertion failed: file:///x.dart:207:11\noptions != null\n\"FirebaseOptions cannot be null when creating the default app.\"", 'Firebase в этом проекте настроен только для телефона.'],
    ['Unable to load asset: "assets/config.json".\nThe asset does not exist or has empty data.', 'В проекте нет файла assets/config.json, а приложению он нужен.'],
    ['Unsupported operation: Platform._version', 'Приложению нужно то, чего в браузере нет: Platform._version'],
    ['ClientException: Failed to fetch, uri=https://api.example.com/config?v=1', 'Приложение не дождалось ответа сервера https://api.example.com.'],
    ['Bad state: no key', null],
    ['RenderFlex children have non-zero flex but incoming width constraints are unbounded.', 'Ряду не задана ширина, а блоки в нём её делят.'],
    ['Vertical viewport was given unbounded height.', 'Списку не задана высота.'],
    ['Assertion failed: file:///x.dart:3002:9 layoutConstraints.maxWidth < double.infinity "An InputDecorator, which is typically created by a TextField, cannot have an unbounded width."', 'Полю ввода не задана ширина.'],
    ['RenderPointerListener object was given an infinite size during layout.', 'Блоку некуда растянуться.'],
    ['BoxConstraints forces an infinite height.', 'Блоку некуда растянуться в высоту.'],
    ['Trailing widget consumes the entire tile width (including ListTile.contentPadding).', 'Блок в конце строки занял её целиком.'],
    [`Assertion failed: file:///x.dart:1027:10 items == null || items.isEmpty "There should be exactly one item with [DropdownButton]'s value: price."`, 'В списке выбора нет выбранного пункта, или таких два.'],
    ["Controller's length property (3) does not match the number of children (4) present in TabBarView's children property.", 'Вкладок и страниц под ними не поровну.'],
    ['Assertion failed: file:///x.dart:144:15 0 <= selectedIndex && selectedIndex < destinations.length is not true', 'Открыт пункт меню, которого больше нет.'],
    ['Error: Could not find the correct Provider<CartModel> above this CartPage Widget', 'Блоку нужны данные CartModel, а здесь их нет.'],
    ['        BlocProvider.of() called with a context that does not contain a ProfileCubit.', 'Блоку нужны данные ProfileCubit, а здесь их нет.'],
    ['RangeError (length): Invalid value: Not in inclusive range 0..1: 2', 'Код берёт из списка то, чего в нём нет.'],
    ['Unexpected null value.', 'Коду не хватает значения, которое он ждал.'],
  ]
  for (const [problem, words] of told) assert.equal(plainTrouble(problem), words)
})
