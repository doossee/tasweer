import assert from 'node:assert/strict'
import { test } from 'node:test'
import { plainDisputes } from '../../tasweer/src/disputes.js'
import { settle } from '../../tasweer/src/settle.js'
import { shop } from '../../tasweer/test/flutter.js'
import './alias.js'

const { optionsOf, storyOf, titleOf } = await import('../src/lib/disputes.ts')
const { plainTrouble } = await import('../src/lib/flutter.ts')
const { isDeaf, isStaged, onlyInAll, quickOf, usualOf } = await import('../src/lib/kinds.ts')
const { propertiesOf, shownNow, stepBy, stepFor, stepsOf, themeFor } = await import('../src/lib/properties.ts')
const { colorWords, typeWords } = await import('../src/lib/names.ts')
const { homeIn, isBox, lookOf, readTree } = await import('../src/lib/tree.ts')
const { nameOf } = await import('../src/lib/words.ts')

const [HOME, BADGE, BUTTON] = ['lib/pages/home_page.dart', 'lib/widgets/app_badge.dart', 'lib/widgets/app_button.dart']
const { project, at } = await shop()
const model = { ...(await project.model()), platform: 'flutter' }
const widget = (...asked) => model.elements[at(...asked)]

test('widgets go by the words of a person, and those of the project by their names', () => {
  const named = (...asked) => nameOf(model, widget(...asked))
  assert.deepEqual([[HOME, 'Scaffold'], [HOME, 'AppBar'], [HOME, 'ListView'], [HOME, 'Row'], [HOME, 'SizedBox'], [HOME, 'ProductCard'], [BUTTON, 'FilledButton'], [BADGE, 'Container']].map((asked) => named(...asked)), ['Страница', 'Шапка', 'Список', 'Ряд', 'Промежуток', 'ProductCard', 'Кнопка', 'Блок'])
  assert.equal(nameOf(model, { ...widget(HOME, 'ListView'), tag: 'ListView.builder' }), 'Список')
  assert.equal(nameOf(model, { ...widget(HOME, 'Row'), tag: 'Hopscotch' }), 'Hopscotch')
  assert.deepEqual(['headlineSmall', 'labelLarge', 'AppText.price'].map(typeWords), ['Заголовок страницы, мелкий', 'Подпись, крупная', 'price'])
  assert.deepEqual(['onSurfaceVariant', 'AppColors.brand', 'Colors.red.shade100', 'primary/50'].map(colorWords), ['Приглушённый текст', 'Фирменный', 'red 100', 'Главный 50%'])
})

test('of a widget only that is shown which it can be told', () => {
  assert.deepEqual(quickOf(widget(HOME, 'Text', 1)), ['fontSize', 'weight', 'color', 'align'])
  assert.deepEqual(quickOf(widget(HOME, 'Row')), ['direction', 'gap', 'items'])
  // Its padding is not the same on all sides.
  assert.deepEqual(quickOf(widget(BADGE, 'Container')), ['bg', 'px', 'py', 'radius'])
  assert.deepEqual(quickOf(widget(BUTTON, 'Icon')), ['size', 'color'])
  assert.deepEqual(usualOf(widget(HOME, 'Row')), ['direction', 'items', 'justify', 'gap'])
  const [text, icon, card] = [widget(HOME, 'Text', 1), widget(BUTTON, 'Icon'), widget(HOME, 'ProductCard')].map((el) => el.className)
  assert.deepEqual(onlyInAll([text, icon], false, false), ['color'])
  assert.deepEqual(onlyInAll([card, card], true, true), ['stretch'])
  assert.deepEqual([isDeaf(model, widget('lib/main.dart', 'MaterialApp')), isDeaf(model, widget(HOME, 'Text'))], [true, false])
  assert.ok(!isStaged(model, model.insertable[0].key), 'there is no page with its variants')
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

test('an icon is as large as it is drawn, whatever box it stands in', () => {
  const style = (icon) => ({ width: '48px', getPropertyValue: (name) => (name === '--tasweer-icon' ? icon : '') })
  assert.deepEqual([shownNow('size', style('24px'), model.theme), shownNow('size', style(''), model.theme), shownNow('w', style('24px'), model.theme)], ['24', '48', '48'])
})

/** A page of Flutter as the editor finds it: one canvas, and an element out of sight for each widget. */
function page(...inside) {
  const looks = new Map()
  const defaultView = { innerWidth: 400, innerHeight: 800, tasweerMirror: {}, getComputedStyle: (dom) => looks.get(dom) }
  const doc = { defaultView, querySelectorAll: () => [], documentElement: { clientWidth: 400, clientHeight: 800 } }
  const build = ([ids, place, ...kids]) => {
    const top = looks.size * 50
    const dom = { ownerDocument: doc, tasweer: ids, matches: () => false, getBoundingClientRect: () => ({ left: 0, right: 400, width: 400, top, bottom: top + 40, height: 40 }) }
    looks.set(dom, { position: 'absolute', color: 'red', getPropertyValue: (name) => (name === '--tasweer-place' ? place : '') })
    dom.children = kids.map(build)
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

test('a widget floats only when the app says so', () => {
  const { root } = page([['a'], ''], [['b'], 'absolute'])
  assert.deepEqual(root.children.map((dom) => [lookOf(dom).position, lookOf(dom).color]), [['static', 'red'], ['absolute', 'red']])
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

test('what stops an app at its start is told in plain words, where they are known', () => {
  const told = [
    ['Unsupported operation: DefaultFirebaseOptions have not been configured for web - you can reconfigure this by running the FlutterFire CLI again.', 'Firebase в этом проекте настроен только для телефона.'],
    ["Assertion failed: file:///x.dart:207:11\noptions != null\n\"FirebaseOptions cannot be null when creating the default app.\"", 'Firebase в этом проекте настроен только для телефона.'],
    ['Unable to load asset: "assets/config.json".\nThe asset does not exist or has empty data.', 'В проекте нет файла assets/config.json, а приложению он нужен.'],
    ['Unsupported operation: Platform._version', 'Приложению нужно то, чего в браузере нет: Platform._version'],
    ['ClientException: Failed to fetch, uri=https://api.example.com/config?v=1', 'Приложение не дождалось ответа сервера https://api.example.com.'],
    ['Bad state: no key', null],
  ]
  for (const [problem, words] of told) assert.equal(plainTrouble(problem), words)
})
