import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as ofAngular from '@angular/compiler'
import * as ofSvelte from 'svelte/compiler'
import { readWith as readAngularWith } from '../src/angularfile.js'
import { plainDisputes } from '../src/disputes.js'
import { outline, unitsOf } from '../src/outline.js'
import { keyIn, settle } from '../src/settle.js'
import { readWith as readSvelteWith } from '../src/sveltefile.js'

readAngularWith(ofAngular)
readSvelteWith(ofSvelte)

/** Joins two versions. `told` are the questions: what each is about, and what each version has there. */
function joined(base, mine, theirs, pick = () => undefined, file = 'a.tsx') {
  const texts = { base, mine, theirs }
  const { text, disputes } = settle(file, texts, pick)
  const codeOf = (d, side) => (typeof d[side] === 'string' ? d[side] : [d[side] ?? []].flat().map((u) => texts[side].slice(u.start, u.end)).join('\n'))
  return { text, disputes, told: disputes.map((d) => [d.kind, codeOf(d, 'mine'), codeOf(d, 'theirs')]) }
}
/** Versions of a text with other pieces in it. */
const versions = (base, mine, theirs) => [base, ...[mine, theirs].map((pieces) => pieces.reduce((text, [from, to]) => (assert.ok(text.includes(from), from), text.replace(from, () => to)), base))]
const always = (side) => () => side

const PAGE = `import { Card } from './Card'

export function Page({ isNew }) {
  const { t } = useWords()
  useEffect(() => track('open'), [])
  if (!t) return null
  return (
    <main className="p-4">
      <h1 className="text-xl font-semibold">Платежи</h1>
      <p>Сегодня</p>
      <Card title="Заказы" tone="calm" />
      <section>
        <h2>Скидки</h2>
        <ul>
          <li>Первая</li>
          <li>Вторая</li>
        </ul>
      </section>
      <footer>
        {isNew && <b>Новое</b>}
        <button onClick={() => track('close')}>Закрыть</button>
      </footer>
    </main>
  )
}
`

test('сделанное в разных местах соединяется само', () => {
  const { text, told } = joined(
    ...versions(
      PAGE,
      [['Платежи', 'Выплаты'], ['<p>Сегодня</p>', '<p>Сегодня</p>\n      <p>Моё новое</p>'], ['tone="calm"', 'tone="calm" size="lg"'], ["import { Card } from './Card'", "import { Card } from './Card'\nimport { Chip } from './Chip'"], ['<li>Вторая</li>', '<li>Вторая <Chip /></li>']],
      // They have put the title into a block, and moved the list into the footer.
      [['<h1 className="text-xl font-semibold">Платежи</h1>', '<header>\n        <h1 className="text-2xl font-semibold">Платежи</h1>\n      </header>'], ['title="Заказы"', 'title="Покупки"'], ['        <ul>\n          <li>Первая</li>\n          <li>Вторая</li>\n        </ul>\n', ''], ['      <footer>\n', '      <footer>\n        <ul>\n          <li>Первая</li>\n          <li>Вторая</li>\n        </ul>\n'], ["import { Card } from './Card'", "import { Card } from './Card'\nimport { Row } from './Row'"], ['<b>Новое</b>', '<Row />']],
    ),
  )
  assert.deepEqual(told, [])
  assert.equal(
    text,
    `import { Card } from './Card'
import { Chip } from './Chip'
import { Row } from './Row'

export function Page({ isNew }) {
  const { t } = useWords()
  useEffect(() => track('open'), [])
  if (!t) return null
  return (
    <main className="p-4">
      <header>
        <h1 className="text-2xl font-semibold">Выплаты</h1>
      </header>
      <p>Сегодня</p>
      <p>Моё новое</p>
      <Card title="Покупки" tone="calm" size="lg" />
      <section>
        <h2>Скидки</h2>
      </section>
      <footer>
        <ul>
          <li>Первая</li>
          <li>Вторая <Chip /></li>
        </ul>
        {isNew && <Row />}
        <button onClick={() => track('close')}>Закрыть</button>
      </footer>
    </main>
  )
}
`,
  )
})

test('о том, что поменяли оба, спрашивают, и ответ решает', () => {
  for (const [mine, theirs, kind] of [
    [['Платежи', 'Выплаты'], ['Платежи', 'Приходы'], 'text'],
    [['tone="calm"', 'tone="loud"'], ['tone="calm"', 'tone="bright"'], 'value'],
    [['text-xl', 'text-3xl'], ['text-xl', 'text-2xl'], 'class'],
    [['<h1 className="text-xl font-semibold">Платежи</h1>', '<h2 className="text-xl font-semibold">Платежи</h2>'], ['<h1 className="text-xl font-semibold">Платежи</h1>', '<h3 className="text-xl font-semibold">Платежи</h3>'], 'tag'],
    [['if (!t) return null', 'if (!t) return <i />'], ['if (!t) return null', 'if (!t) throw t'], 'code'],
    [["track('open')", "track('mine')"], ["track('open')", "track('theirs')"], 'code'],
    [["track('close')", "track('mine')"], ["track('close')", "track('theirs')"], 'value'],
  ]) {
    const three = versions(PAGE, [mine], [theirs])
    const open = joined(...three)
    assert.deepEqual([open.disputes.map((d) => [d.kind, d.side]), open.text], [[[kind, null]], three[2]], kind)
    const [{ key }] = open.disputes
    for (const [side, whole] of [['mine', three[1]], ['theirs', three[2]]]) {
      const done = joined(...three, (asked) => (asked === key ? side : undefined))
      assert.deepEqual([done.text, done.disputes.map((d) => [d.key, d.side])], [whole, [[key, side]]], `${kind}: ${side}`)
    }
  }
})

test('что поменяли одинаково, о том не спрашивают', () => {
  const [, both] = versions(PAGE, [['Платежи', 'Выплаты'], ['text-xl', 'text-2xl'], ["track('open')", "track('page')"], ['<li>Первая</li>', '<li>Первая</li>\n          <li>Новая</li>']], [])
  // Other blanks and quotes say the same.
  const theirs = both.replace("track('page')", 'track("page")').replace('<Card title="Заказы" tone="calm" />', '<Card\n        title="Заказы"\n        tone="calm"\n      />')
  assert.deepEqual(joined(PAGE, both, theirs), { text: theirs, disputes: [], told: [] })
})

test('стили спорят только об одном и том же', () => {
  const style = (cls) => `export const Row = () => <p${cls === null ? '' : ` className="${cls}"`}>Да</p>\n`
  const row = (...classes) => joined(...classes.map(style))
  const clsOf = ({ text }) => text.match(/className="([^"]*)"/)?.[1]
  const free = row('p-4 text-sm', 'p-4 text-sm font-bold', 'p-4 text-sm mt-2')
  assert.deepEqual([clsOf(free), free.told], ['p-4 text-sm mt-2 font-bold', []])
  assert.equal(clsOf(row('p-4', 'p-6', 'p-4 px-2')), 'p-6 px-2')
  // Whoever has set all sides has an opinion about each of them.
  const box = ['p-4', 'p-6', 'p-8 px-2'].map(style)
  assert.deepEqual(joined(...box).disputes.map((d) => [d.kind, d.changes]), [['class', { base: { '/p': 'p-4', '/px': null }, mine: { '/p': 'p-6', '/px': null }, theirs: { '/p': 'p-8', '/px': 'px-2' } }]])
  assert.deepEqual([clsOf(joined(...box)), clsOf(joined(...box, always('mine')))], ['p-8 px-2', 'p-6'])
  // One of two properties is argued about, and the other one stays with whoever has set it.
  const two = ['text-sm', 'text-xl font-bold', 'text-lg flex'].map(style)
  assert.deepEqual([clsOf(joined(...two, always('theirs'))), clsOf(joined(...two, always('mine')))], ['text-lg flex font-bold', 'text-xl flex font-bold'])
  // Neither of them has found any styles there.
  const first = row(null, 'text-xl', 'p-4')
  assert.deepEqual([clsOf(first), first.told], ['p-4 text-xl', []])
  assert.deepEqual(row(null, 'text-xl', 'text-lg p-4').disputes.map((d) => d.changes), [{ base: { '/fontSize': null }, mine: { '/fontSize': 'text-xl' }, theirs: { '/fontSize': 'text-lg' } }])
})

test('убранное одним и изменённое другим не пропадает молча', () => {
  const section = PAGE.match(/ {6}<section>[^]*<\/section>\n/)[0]
  for (const [mine, theirs, by] of [[[section, ''], ['Вторая', 'Последняя'], 'mine'], [['Вторая', 'Последняя'], [section, ''], 'theirs']]) {
    const three = versions(PAGE, [mine], [theirs])
    const open = joined(...three)
    assert.deepEqual(open.disputes.map((d) => [d.kind, d.by, d.base.tag]), [['gone', by, 'section']])
    assert.equal(joined(...three, always('mine')).text, three[1])
    assert.equal(joined(...three, always('theirs')).text, three[2])
  }
  // Nobody has touched it, so it goes, and what nobody uses goes with it.
  const [, mine, theirs] = versions(PAGE, [['      <Card title="Заказы" tone="calm" />\n', ''], ["import { Card } from './Card'\n\n", '']], [['Сегодня', 'Вчера']])
  const { text, told } = joined(PAGE, mine, theirs)
  assert.deepEqual([told, /Card/.test(text), /Вчера/.test(text)], [[], false, true])
})

test('откуда берётся имя, решает тот, кто это поменял', () => {
  const base = `import hero from './hero.png'\nimport logo from './logo.png'\n${PAGE.replace('<p>Сегодня</p>', '<img src={hero} alt={logo} />')}`
  const three = versions(base, [["'./hero.png'", "'./autumn.png'"]], [["'./Card'", "'./ui/Card'"], ['Платежи', 'Приходы']])
  const { text, told } = joined(...three)
  assert.deepEqual([told, text.match(/from '[^']+'/g).sort()], [[], ["from './autumn.png'", "from './logo.png'", "from './ui/Card'"]])
  // Two answers to one question: those who keep the branch know better.
  const both = joined(...versions(base, [["'./hero.png'", "'./autumn.png'"]], [["'./hero.png'", "'./winter.png'"], ['Платежи', 'Приходы']])).text
  assert.deepEqual([/winter/.test(both), /autumn/.test(both)], [true, false])
})

test('новое в одном месте остаётся от обоих, если не выбрать другое', () => {
  const three = versions(PAGE, [['<p>Сегодня</p>', '<p>Сегодня</p>\n      <p>Моё</p>']], [['<p>Сегодня</p>', '<p>Сегодня</p>\n      <p>Чужое</p>\n      <hr />']])
  const said = (pick) => joined(...three, pick).text.match(/Сегодня[^]*?<Card/)[0].match(/Моё|Чужое|hr/g)
  assert.deepEqual(joined(...three).told, [['added', '<p>Моё</p>', '<p>Чужое</p>\n<hr />']])
  assert.deepEqual([undefined, 'both', 'mine', 'theirs'].map((side) => said(always(side)).sort()), [['hr', 'Моё', 'Чужое'], ['hr', 'Моё', 'Чужое'], ['Моё'], ['hr', 'Чужое']])
  // The same new thing is there once.
  const [, both] = versions(PAGE, [['<p>Сегодня</p>', '<p>Сегодня</p>\n      <p>Моё</p>']], [])
  const more = both.replace('<p>Моё</p>', '<p>Моё</p>\n      <hr />')
  assert.deepEqual([joined(PAGE, both, more).text, joined(PAGE, both, more).told], [more, []])
})

test('что оба заменили разным, о том спрашивают, и у вопроса есть то, что было', () => {
  const versionsOf = (...bodies) => bodies.map(([body, ...icons]) => `${icons.length ? `import { ${icons.join(', ')} } from 'lucide-react'\n\n` : ''}export const Page = () => (\n  <main>\n    <h1>Заказы</h1>\n    ${body}\n    <p>Конец</p>\n  </main>\n)\n`)
  const run = (...bodies) => {
    const three = versionsOf(...bodies)
    const { disputes, told } = joined(...three)
    const said = (side) => joined(...three, always(side)).text.match(/<\/h1>\s+([^]*?)\s+<p>/)[1].replace(/\s+/g, ' ')
    return { told, base: disputes.map((d) => [d.base ?? []].flat().map((u) => three[0].slice(u.start, u.end)).join()), said: ['mine', 'theirs', 'both'].map(said) }
  }
  // An icon has only its name, and gives way to another one.
  assert.deepEqual(run(['<Star />', 'Star'], ['<Leaf />', 'Leaf'], ['<Sun />', 'Sun']), { told: [['tag', '<Leaf />', '<Sun />']], base: ['<Star />'], said: ['<Leaf />', '<Sun />', '<Sun />'] })
  assert.deepEqual(joined(...versionsOf(['<Star />', 'Star'], ['<Leaf />', 'Leaf'], ['<Star className="size-4" />', 'Star'])).text, versionsOf(['<Leaf className="size-4" />', 'Leaf'])[0])
  assert.deepEqual(run(['<Star />\n    <Moon />', 'Moon', 'Star'], ['<Leaf />\n    <Moon />', 'Leaf', 'Moon'], ['<Star />\n    <Sun />', 'Star', 'Sun']).told, [])
  // Of two other blocks both may stay, but nobody would think of that.
  assert.deepEqual(run(['<Chart data={rows} kind="bar" />'], ['<Table rows={rows} />'], ['<Graph points={dots} />']), {
    told: [['added', '<Table rows={rows} />', '<Graph points={dots} />']], base: ['<Chart data={rows} kind="bar" />'],
    said: ['<Table rows={rows} />', '<Graph points={dots} />', '<Table rows={rows} /> <Graph points={dots} />'],
  })
  // What the one component is told does not come to the other.
  const alike = run(['<Chart data={rows} title="Счёт" size="lg" />'], ['<Table data={rows} title="Счёт" size="lg" dense />'], ['<Graph data={rows} title="Счёт" size="lg" smooth />'])
  assert.deepEqual([alike.told.map(([kind]) => kind), alike.said.slice(0, 2)], [['tag'], ['<Table data={rows} title="Счёт" size="lg" dense />', '<Graph data={rows} title="Счёт" size="lg" smooth />']])
  // And what is new beside it is still nobody's loss.
  const beside = run(['<Chart kind="bar" />\n    <hr />'], ['<Table />\n    <hr />\n    <i>Моё</i>'], ['<Graph />\n    <hr />\n    <b>Их</b>'])
  assert.deepEqual([beside.base, beside.said[2]], [['<Chart kind="bar" />', ''], '<Table /> <Graph /> <hr /> <i>Моё</i> <b>Их</b>'])
})

test('одно имя с двух сторон: соединяется, что можно, об остальном спрашивают', () => {
  const add = (code) => `export const a = 1\n${code}`
  const both = (mine, theirs, pick) => joined(add(''), add(mine), add(theirs), pick)
  const twin = both('export const Foo = () => <p>Моё</p>\n', 'export const Foo = () => <p>Чужое</p>\n')
  assert.deepEqual(twin.told, [['code', 'export const Foo = () => <p>Моё</p>', 'export const Foo = () => <p>Чужое</p>']])
  assert.deepEqual(both('export const list = [1]\n', 'export const list = [2]\n').told.length, 1)
  const words = both("export const words = { one: 'Моё', two: 'Два' }\n", "export const words = { one: 'Чужое', three: 'Три' }\n", always('mine'))
  assert.deepEqual([words.told, words.text], [[['value', "one: 'Моё'", "one: 'Чужое'"]], add("export const words = { one: 'Моё', two: 'Два', three: 'Три' }\n")])
})

test('строка кода после соединения стоит один раз', () => {
  const body = (code) => `export function go() { ${code} }\n`
  const run = (...codes) => joined(...codes.map(body))
  assert.deepEqual(run('open(1)', 'open(2)', 'open(3)').told, [['code', 'open(2)', 'open(3)']])
  assert.deepEqual(run('if (a) b()', 'if (c) b()', 'if (d) b()').told.length, 1)
  // New lines of both stay, and two of them can stand in one.
  const { text, told } = run('open(1)', 'open(1); mine()', 'open(1); theirs()')
  assert.deepEqual([text, told], [body('open(1); mine(); theirs()'), []])
})

test('обёртка остаётся вокруг своего блока, куда бы ни ушёл сосед', () => {
  const footer = [['        {isNew && <b>Новое</b>}\n', '']]
  const [, mine, theirs] = versions(PAGE, [['{isNew && <b>Новое</b>}', '<div className="flex">\n          {isNew && <b>Новое</b>}\n        </div>']], [["        <button onClick={() => track('close')}>Закрыть</button>\n", ''], ['      <p>Сегодня</p>\n', "      <button onClick={() => track('close')}>Закрыть</button>\n      <p>Сегодня</p>\n"]])
  const { text, told } = joined(PAGE, mine, theirs)
  assert.deepEqual([told, text], [[], theirs.replace(footer[0][0], '        <div className="flex">\n          {isNew && <b>Новое</b>}\n        </div>\n')])
})

test('вопрос становится шире, когда вместе с непринятой версией пропало бы ещё что-то', () => {
  // They have moved the list into the footer and rebuilt that one. The person has changed a word of the list and rebuilt the footer too.
  const list = '        <ul>\n          <li>Первая</li>\n          <li>Вторая</li>\n        </ul>\n'
  const inner = "        {isNew && <b>Новое</b>}\n        <button onClick={() => track('close')}>Закрыть</button>\n"
  const three = versions(PAGE, [['Вторая', 'Моя'], [inner, `        <div>\n${inner}        </div>\n`]], [[list, ''], [inner, `${list}        <nav>\n${inner}        </nav>\n`]])
  const all = { mine: joined(...three, always('mine')), theirs: joined(...three, always('theirs')), none: joined(...three) }
  for (const [name, { text, told }] of Object.entries(all)) {
    assert.equal(text.match(/Первая/g)?.length, 1, name)
    assert.ok(text.includes('Моя') || told.some(([, mine]) => mine.includes('Моя')), name)
  }
})

test('в словаре и в стилях спорят о своём ключе и о своей строке', () => {
  const json = (...values) => `{\n${values.map((v, i) => `  "${'abc'[i]}": "${v}"`).join(',\n')}\n}\n`
  const words = joined(json('Один', 'Два'), json('Моё', 'Два', 'Три'), json('Чужое', 'Второе'), always('mine'), 'ru.json')
  assert.deepEqual([words.text, words.told], [json('Моё', 'Второе', 'Три'), [['value', '"a": "Моё"', '"a": "Чужое"']]])
  const css = (...values) => `@theme {\n  --primary: ${values[0]};\n  --muted: ${values[1]};\n\n  --radius: ${values[2]};\n}\n`
  const sheet = [css('red', 'gray', '1px'), css('blue', 'gray', '2px'), css('green', 'gray', '1px')]
  const { disputes, told, text } = joined(...sheet, undefined, 'index.css')
  assert.deepEqual([told, disputes[0].line, text], [[['lines', '  --primary: blue;\n', '  --primary: green;\n']], 2, css('green', 'gray', '2px')])
  assert.equal(joined(...sheet, always('mine'), 'index.css').text, css('blue', 'gray', '2px'))
})

test('что оба добавили в одно место, остаётся, если это о разном', () => {
  const css = (...lines) => `@theme {\n  --primary: red;\n${lines.map((line) => `  ${line}\n`).join('')}}\n`
  const run = (base, mine, theirs, file, pick) => {
    const { text, disputes } = joined(base, mine, theirs, pick, file)
    return [text, disputes.map((d) => d.kind)]
  }
  const colours = [css(), css('--mine: blue;'), css('--theirs: green;', '--other: gray;')]
  assert.deepEqual(run(...colours, 'index.css'), [css('--theirs: green;', '--other: gray;', '--mine: blue;'), ['added']])
  assert.deepEqual(run(...colours, 'index.css', always('mine')), [css('--mine: blue;'), ['added']])
  assert.deepEqual(run(css(), css('--new: blue;'), css('--new: green;'), 'index.css'), [css('--new: green;'), ['lines']], 'у одного цвета одно значение')
  // Rules have names, and what stands in them is their own matter.
  const rule = (name, colour) => `\n${name} {\n  color: ${colour};\n}\n`
  assert.deepEqual(run(css(), css() + rule('.a', 'red'), css() + rule('.b', 'blue'), 'index.css'), [css() + rule('.b', 'blue') + rule('.a', 'red'), ['added']])
  assert.deepEqual(run(css(), css() + rule('.a', 'red'), css() + rule('.a', 'blue'), 'index.css')[1], ['lines'])
  assert.deepEqual(run('a {\n}\n', 'a {\n  b {\n}\n', 'a {\n  c {\n}\n', 'index.css')[1], ['lines'], 'половину правила не складывают')
  assert.deepEqual(run('Начало.\n', 'Начало.\n\nМой абзац.\n', 'Начало.\n\nИх абзац.', 'help.md'), ['Начало.\n\nИх абзац.\n\nМой абзац.\n', ['added']])
})

test('в статье спорят о предложении, а не об абзаце', () => {
  const page = (...all) => `# Вход\n\n${all.join(' ')}\n\nКонец.\n`
  const [open, mail, press] = ['Откройте сайт.', 'Введите почту.', 'Нажмите **Войти**.']
  const run = (mine, theirs, side) => {
    const { text, told, disputes } = joined(page(open, mail, press), page(...mine), page(...theirs), side && always(side), 'help.md')
    return [text, told, disputes.map((d) => d.line)]
  }
  assert.deepEqual(run(['Откройте страницу.', mail, press], [open, mail, 'Нажмите **Вход**.', 'Готово.']), [page('Откройте страницу.', mail, 'Нажмите **Вход**.', 'Готово.'), [], []])
  // Next to each other is not the same.
  assert.deepEqual(run([open, 'Введите телефон.', press], ['Зайдите на сайт.', mail, 'Жмите **Войти**.'])[0], page('Зайдите на сайт.', 'Введите телефон.', 'Жмите **Войти**.'))
  const near = [[open, 'Введите телефон.', press], [open, 'Введите адрес почты.', press, 'Готово.']]
  assert.deepEqual(run(...near, 'mine'), [page(open, 'Введите телефон.', press, 'Готово.'), [['lines', 'Введите телефон.', 'Введите адрес почты.']], [3]])
  // They have left little of the paragraph: a sentence of the person would make no sense among theirs.
  const [mine, theirs] = [[open, 'Введите телефон.', press], ['Зайдите на сайт.', 'Введите адрес почты.', press]]
  assert.deepEqual(run(mine, theirs), [page(...theirs), [['lines', `${mine.join(' ')}\n`, `${theirs.join(' ')}\n`]], [3]])
  // Both have written a sentence in one place.
  assert.equal(run([open, 'Моё.', mail, press], [open, 'Чужое.', mail, press])[0], page(open, 'Чужое.', 'Моё.', mail, press))
  // One of them has taken the sentence out that the other has changed.
  assert.deepEqual(run([open, press], [open, 'Введите телефон.', press])[1], [['lines', `${open} ${press}\n`, `${open} Введите телефон. ${press}\n`]])
})

test('что не складывается в код, решают файлом целиком', () => {
  // The person uses a name that the others have changed into another one.
  const three = versions(PAGE, [['<p>Сегодня</p>', '<p>{t(\'today\')}</p>']], [['const { t } = useWords()', 'const { words } = useWords()'], ['if (!t) return null', 'if (!words) return null']])
  const { disputes, text } = joined(...three)
  assert.deepEqual([disputes.map((d) => [d.kind, d.side]), text], [[['file', null]], three[2]])
  assert.deepEqual(joined(...three, always('mine')).text, three[1])
  // Somebody is in the middle of typing: then lines are compared.
  const [base, mine, theirs] = versions(PAGE, [['Платежи', 'Выплаты']], [['<p>Сегодня</p>', '<p>Сегодня<']])
  const loose = joined(base, mine, theirs)
  assert.deepEqual([loose.told, loose.text], [[], theirs.replace('Платежи', 'Выплаты')])
})

test('вопрос узнают, каким бы ни было остальное, а в другом файле он другой', () => {
  const keyOf = (mine, theirs) => joined(...versions(PAGE, mine, theirs)).disputes.map((d) => d.key)
  const [key] = keyOf([['Платежи', 'Выплаты']], [['Платежи', 'Приходы']])
  // The person has written other words since, and has changed something else.
  assert.deepEqual(keyOf([['Платежи', 'Переводы'], ['Сегодня', 'Вчера']], [['Платежи', 'Приходы'], ['Скидки', 'Акции']]), [key])
  // Other words of the others are another question.
  assert.notDeepEqual(keyOf([['Платежи', 'Выплаты']], [['Платежи', 'Поступления']]), [key])
  assert.notEqual(keyIn('a.tsx', key), keyIn('b.tsx', key))
})

test('файл заново отформатировали: так он и остаётся, и спрашивать об этом нечего', () => {
  const list = '        <ul>\n          <li>Первая</li>\n          <li>Вторая</li>\n        </ul>\n'
  const formatted = [["from './Card'\n", 'from "./Card";\n'], ['<h1 className="text-xl font-semibold">Платежи</h1>', '<h1\n        className="text-xl font-semibold"\n      >\n        Платежи\n      </h1>'], [list, '        <ul>\n          <li>Первая</li> <li>Вторая</li>\n        </ul>\n'.replace('</li> <li>', '</li><li>')]]
  const own = [['Платежи', 'Выплаты'], ['<li>Вторая</li>', '<li title="да">Вторая</li>']]
  const { text, told } = joined(...versions(PAGE, own, formatted))
  assert.deepEqual(told, [])
  assert.equal(text, versions(PAGE, [...formatted, ...own], [])[1])
  // New things keep their order there, with what has been around them and what has not.
  const moved = joined(...versions(PAGE, [[list, '        <ul>\n          <b><li>Раз</li></b>\n          Вторая\n        </ul>\n']], formatted))
  assert.match(moved.text, /<ul>\s*<b><li>Раз<\/li><\/b>\s*Вторая\s*<\/ul>/)
})

/** The same numbers on every run. */
function dice(seed) {
  let a = seed
  return (n) => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % n
  }
}
/** One change somewhere in the code. Everything new has a word of its own. */
function changed(code, roll, word) {
  const all = [...unitsOf(outline('a.tsx', code))]
  const one = (list) => list[roll(list.length)]
  const blocks = all.filter((u) => u.kind === 'element' && u.row?.kind === 'children')
  const [block, other, text] = [one(blocks), one(blocks), one(all.filter((u) => u.kind === 'text'))]
  const cut = (u, put = '') => code.slice(0, u.start) + put + code.slice(u.end)
  const own = code.slice(block.start, block.end)
  switch (roll(8)) {
    case 0: case 1:
      return cut(text, word)
    case 2:
      return code.slice(0, block.rows[0].start) + ` data-${word}="1"` + code.slice(block.rows[0].start)
    case 3:
      return code.slice(0, block.start) + `<i>${word}</i>` + code.slice(block.start)
    case 4:
      return cut(block)
    case 5:
      return cut(block, `<div id="${word}">${own}</div>`)
    case 6:
      return cut(block, code.slice(block.rows[1].start, block.rows[1].end))
    case 7:
      if (other.end > block.start && block.end > other.start) return code
      return other.start < block.start ? code.slice(0, other.start) + own + code.slice(other.start, block.start) + code.slice(block.end) : code.slice(0, block.start) + code.slice(block.end, other.start) + own + code.slice(other.start)
  }
}

test('в случайных правках ничего не пропадает и не появляется дважды', () => {
  let asked = 0
  for (let seed = 1; seed <= 150; seed++) {
    const roll = dice(seed)
    const side = (name) => {
      let code = PAGE
      for (let i = 0; i < 4; i++) {
        const next = changed(code, roll, `${name}${i}`)
        if (outline('a.tsx', next)) code = next
      }
      return code
    }
    const texts = { mine: side('mine'), theirs: side('theirs') }
    const wordsOf = (text) => text.match(/(?:mine|theirs)\d/g) ?? []
    for (const pick of [undefined, 'mine', 'theirs']) {
      const { text, told, disputes } = joined(PAGE, texts.mine, texts.theirs, always(pick))
      const about = `${seed}, ${pick}`
      assert.ok(outline('a.tsx', text), about)
      if (disputes.some((d) => d.kind === 'file')) continue
      asked += told.length
      const known = new Set([...wordsOf(text), ...told.flatMap(([, mine, theirs]) => wordsOf(mine + theirs))])
      const left = [...wordsOf(texts.mine), ...wordsOf(texts.theirs)].filter((word) => !known.has(word))
      assert.deepEqual([left, wordsOf(text).filter((word, i, list) => list.indexOf(word) !== i)], [[], []], about)
    }
  }
  assert.ok(asked > 50)
})

test('порядок собирается из перестановок обеих сторон, а спорный спрашивают', () => {
  const list = (names) => `export const Page = () => (\n  <ul>\n${[...names].map((name) => `    <li>${name}</li>\n`).join('')}  </ul>\n)\n`
  const read = (text) => [...text.matchAll(/<li>(.*)<\/li>/g)].map((m) => m[1]).join('')
  const order = (mine, theirs, pick) => (({ text, told }) => [read(text), told.length])(joined(list('ABCDEF'), list(mine), list(theirs), pick))
  // One took the first to the end, and the other the last two to the beginning.
  assert.deepEqual(order('BCDEFA', 'EFABCD'), ['EFBCDA', 0])
  assert.deepEqual(order('BACDEF', 'ABCDFE'), ['BACDFE', 0])
  // New things stay by their neighbours, wherever those go.
  assert.deepEqual(order('BCDEFA', 'ABCXDFE'), ['BCXDFEA', 0])
  assert.deepEqual(order('FAYBCDE', 'BACDEF'), ['FBAYCDE', 0])
  // The same one went to different places.
  for (const [side, now] of [['mine', 'BCADEF'], ['theirs', 'BCDEFA'], [undefined, 'BCDEFA']]) assert.deepEqual(order('BCADEF', 'BCDEFA', always(side)), [now, 1])
  // Two wishes that do not add up: C before B before E, and E before C.
  for (const [side, now] of [['mine', 'ABECDF'], ['theirs', 'ACBEDF']]) assert.deepEqual(order('ABECDF', 'ACBEDF', always(side)), [now, 1])
  // What has only been put in another order is not lost with the block that the others have removed.
  const gone = joined(list('ABC'), list('CAB'), 'export const Page = () => null\n')
  assert.deepEqual(gone.told.length, 1)
})

test('в шаблонах условия и повторы соединяются целиком, со своими «иначе»', () => {
  const inClass = (template, quote = '`') => `import { Component } from '@angular/core';\n\n@Component({\n  selector: 'app-root',\n  template: ${quote}${template}${quote},\n})\nexport class App {}\n`
  const html = (yes, no, more = '') => `<h1>One</h1>${more}\n@if (on) {\n  <b>${yes}</b>\n  <i>two</i>\n} @else if (off) {\n  <u>${no}</u>\n} @else {\n  three\n}\n<p>Hi {{ name }}!</p>\n`
  const svelte = (yes, no, more = '') => `<h1>One</h1>${more}\n{#if on}\n  <b>${yes}</b>\n  <i>two</i>\n{:else}\n  <u>${no}</u>\n{/if}\nHi {name}, <em>all</em>!\n`
  const cases = [
    ['a.html', html],
    ['a.ts', (...said) => inClass(html(...said))],
    ['a.ts', (...said) => inClass(html(...said).replace(/\n\s*/g, ' '), "'")],
    ['A.svelte', svelte],
    ['A.astro', (yes, no, more = '') => `---\nconst on = true\n---\n<h1>One</h1>${more}{on ? <b>${yes}</b> : <u>${no}</u>} Hi {name}!\n`],
  ]
  for (const [file, of] of cases) {
    const all = joined(of('yes', 'no'), of('Yes', 'no', '<hr />'), of('yes', 'No'), undefined, file)
    assert.deepEqual([all.text, all.told], [of('Yes', 'No', '<hr />'), []], file)
  }
  const [base, mine, theirs] = [html('yes', 'no'), html('yes', 'no').replace('<b>yes</b>\n  <i>two</i>', '<i>two</i>\n  <b>Yes</b>'), html('yes', 'no').replace(' @else {\n  three\n}', '')]
  assert.equal(joined(base, mine, theirs, undefined, 'a.html').text, mine.replace(' @else {\n  three\n}', ''))
  // A new block of each side at the beginning, where nothing stands before a block to go along with it.
  assert.equal(joined('<p>A</p>\n', '<h1>B</h1>\n<p>A</p>\n', '<section>\n  <p>A</p>\n</section>\n', undefined, 'a.html').text, '<h1>B</h1>\n<section>\n  <p>A</p>\n</section>\n')
})

test('стили внутри компонента соединяются построчно, и вопрос есть только о строках, которые изменили оба', () => {
  const [a, b, c] = ['.a {\n  color: teal;\n}\n', '.b {\n  margin: 1px;\n}\n', '.c {\n  padding: 2px;\n}\n']
  const cases = [
    ['A.vue', (css, word = 'Чай') => `<script setup>\nconst tea = 1\n</script>\n\n<template>\n  <p>${word}</p>\n</template>\n\n<style scoped>\n${css}</style>\n`],
    ['A.vue', (css, word = 'Чай') => `<style>\n${css}</style>\n\n<template>\n  <p>${word}</p>\n</template>\n`],
    ['A.svelte', (css, word = 'Чай') => `<p>${word}</p>\n\n<style>\n${css}</style>\n`],
    ['A.astro', (css, word = 'Чай') => `---\nconst tea = 1\n---\n<html>\n  <head>\n    <style>\n${css}    </style>\n  </head>\n  <body><p>${word}</p></body>\n</html>\n`],
  ]
  for (const [file, of] of cases) {
    const join = (base, mine, theirs) => joined(base, mine, theirs, undefined, file)
    const next = join(of(a), of(a + c), of(a.replace('teal', 'brown'), 'Кофе'))
    assert.deepEqual([next.text, next.told], [of(a.replace('teal', 'brown') + c, 'Кофе'), []], file)
    const first = join(of(a + b), of(c + a + b), of(a + b.replace('1px', '3px')))
    assert.deepEqual([first.text, first.told], [of(c + a + b.replace('1px', '3px')), []], file)
    const less = join(of(a + b), of(a), of(a.replace('teal', 'brown') + b))
    assert.deepEqual([less.text, less.told], [of(a.replace('teal', 'brown')), []], file)
    const both = join(of(a), of(a + b), of(a + c))
    assert.deepEqual([both.text, both.told], [of(a + c + b), [['added', b, c]]], file)
    const mine = of(a + b.replace('1px', '9px'))
    const same = join(of(a + b), mine, of(a + b.replace('1px', '3px')))
    assert.deepEqual([same.text, same.told], [of(a + b.replace('1px', '3px')), [['lines', '  margin: 9px;\n', '  margin: 3px;\n']]], file)
    assert.equal(mine.split('\n')[same.disputes[0].line - 1], '  margin: 9px;', file)
    assert.equal(joined(of(a + b), mine, of(a + b.replace('1px', '3px')), always('mine'), file).text, mine, file)
  }

  const page = (word = 'Чай') => `<template>\n  <p>${word}</p>\n</template>\n`
  const styles = (css, more = '') => `\n<style${more}>\n${css}</style>\n`
  const join = (base, mine, theirs, file = 'A.vue') => {
    const { text, told } = joined(base, mine, theirs, undefined, file)
    return [text, told.map(([kind]) => kind)]
  }
  // Styles that one of them has begun or taken away, and those that both have begun.
  assert.deepEqual(join(page(), page() + styles(a), page('Кофе')), [page('Кофе') + styles(a), []])
  assert.deepEqual(join(page(), page('Кофе'), page() + styles(a)), [page('Кофе') + styles(a), []])
  assert.deepEqual(join(page() + styles(a), page(), page('Кофе') + styles(a)), [page('Кофе'), []])
  assert.deepEqual(join(page() + styles(a), page(), page() + styles(a.replace('teal', 'brown'))), [page() + styles(a.replace('teal', 'brown')), ['gone']])
  assert.deepEqual(join(page(), page() + styles(a), page() + styles(b)), [page() + styles(b + a), ['added']])
  assert.deepEqual(join('<p>A</p>\n', `<p>A</p>\n${styles(a)}`, `<p>A</p>\n${styles(b)}`, 'A.svelte'), [`<p>A</p>\n${styles(b + a)}`, ['added']])
  // Each of several styles stays by itself, also when another one has come before it.
  const scss = ' lang="scss"'
  assert.deepEqual(join(page() + styles(a, scss) + styles(b), page() + styles(a.replace('teal', 'red'), scss) + styles(b), page() + styles(a, scss) + styles(b.replace('1px', '3px'))), [page() + styles(a.replace('teal', 'red'), scss) + styles(b.replace('1px', '3px')), []])
  assert.deepEqual(join(page() + styles(b), page() + styles(a, scss) + styles(b), page() + styles(b.replace('1px', '3px'))), [page() + styles(a, scss) + styles(b.replace('1px', '3px')), []])
  // The margin of a line means something in Sass, and one side may have changed only the tag.
  const sass = (css) => page() + styles(css, ' lang="sass"')
  assert.deepEqual(join(sass('.a\n  top: 0\n.b\n  top: 0\n'), sass('.a\n  top: 1px\n.b\n  top: 0\n'), sass('.a\n  top: 0\n  .b\n    top: 0\n')), [sass('.a\n  top: 1px\n  .b\n    top: 0\n'), []])
  assert.deepEqual(join(page() + styles(a), page() + styles(a, scss), page() + styles(a + b)), [page() + styles(a + b, scss), []])
  // Whatever else is no code here: words in a block of their own, a template in another language, settings of the compiler.
  const words = (hi, bye) => `<i18n>\n{\n  "hi": "${hi}",\n  "tea": "Чай",\n  "bye": "${bye}"\n}\n</i18n>\n\n${page()}`
  assert.deepEqual(join(words('Привет', 'Пока'), words('Здравствуйте', 'Пока'), words('Привет', 'До встречи')), [words('Здравствуйте', 'До встречи'), []])
  const pug = (one, two) => `<template lang="pug">\np ${one}\np Чай\np ${two}\n</template>\n`
  assert.deepEqual(join(pug('A', 'B'), pug('C', 'B'), pug('A', 'D')), [pug('C', 'D'), []])
  assert.deepEqual(join('<svelte:options runes={true} />\n\n<p>A</p>\n', '<svelte:options runes={false} />\n\n<p>A</p>\n', '<svelte:options runes={true} />\n\n<p>B</p>\n', 'A.svelte'), ['<svelte:options runes={false} />\n\n<p>B</p>\n', []])
})

test('вопрос о строке стилей стоит среди остальных там, где она в файле', () => {
  const of = (word, color, end) => `<template>\n  <p>${word}</p>\n</template>\n\n<style>\n.a {\n  color: ${color};\n}\n</style>\n\n<docs>\n${end}\n</docs>\n`
  const texts = { base: of('Чай', 'teal', 'один'), mine: of('Кофе', 'red', 'два'), theirs: of('Какао', 'brown', 'три') }
  const disputes = settle('A.vue', texts).disputes.map((d) => ({ ...d, file: 'A.vue', texts }))
  const plain = plainDisputes(disputes.toReversed(), () => ({ live: null, words: null }), new Map(), () => false, () => null)
  assert.deepEqual(plain.map(({ kind, line, mine }) => [kind, line, mine.said ?? mine.code]), [['text', 2, 'Кофе'], ['lines', 7, 'color: red;'], ['lines', 12, 'два']])
})
