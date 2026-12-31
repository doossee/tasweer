import assert from 'node:assert/strict'
import { test } from 'node:test'
import { carry, rewritten } from '../src/carry.js'
import { fold, foldText, output } from '../src/draft.js'
import { listsIn, placeIn, thingOf } from '../src/lists.js'
import { parseModule } from '../src/parse.js'
import { findSaid as placesIn } from '../src/prose.js'
import { classesOf } from '../src/render.js'

const FILE = 'src/Page.tsx'
const read = (code) => parseModule(FILE, code)

const PAGE = `export function Page() {
  return (
    <main className="p-4">
      <h1 className="text-xl font-semibold">Платежи</h1>
      <p>Сегодня</p>
      <Card title="Заказы" tone="calm" />
      <ul>
        <li>Первая</li>
        <li>Вторая</li>
      </ul>
    </main>
  )
}
`
const changed = (code, pieces) => pieces.reduce((text, [from, to]) => (assert.ok(text.includes(from), from), text.replace(from, () => to)), code)

/** Edits over the page by the tags of their blocks, the way the editor would have made them. */
function drafts(list, code = PAGE) {
  const mod = read(code)
  return list.map(({ tag, n = 0, ...edit }, i) => {
    const { id, texts } = [...mod.elements.values()].filter((el) => el.tag === tag)[n]
    const own = { uid: `e${i}`, file: FILE, rev: 'old', ...edit }
    if (edit.type === 'class') return { ...own, target: id, was: classesOf(mod, { ...edit, target: id }) }
    if (edit.type === 'insert') return { ...own, place: { [edit.place]: id }, needs: [], name: 'Блок' }
    return { ...own, id, ...(edit.type === 'text' && { index: 0, was: texts[0].value }) }
  })
}
/** Takes edits over to the page as the others have left it. */
function carried(list, theirs, pick = () => undefined, { page = PAGE, ...more } = {}) {
  const edits = drafts(list, page)
  const after = changed(page, theirs)
  const done = carry(edits, { file: FILE, before: page, after, ...more }, { isModule: true, rev: 'new', parse: read, pick })
  const next = edits.map((e) => done.next.get(e))
  const { draft, failed } = fold(read(after), next.filter(Boolean))
  assert.equal(failed.size, 0)
  return { ...done, edits, next, types: next.map((e) => e && e.type), after, text: output(read(after), draft), kinds: done.disputes.map((d) => d.kind) }
}

test('правка находит свой блок, куда бы он ни ушёл', () => {
  const list = '      <ul>\n        <li>Первая</li>\n        <li>Вторая</li>\n      </ul>\n'
  const { types, next, text, kinds } = carried(
    [
      { type: 'text', tag: 'h1', value: 'Выплаты' }, { type: 'class', tag: 'h1', changes: { '/fontSize': 'text-3xl' } },
      { type: 'text', tag: 'li', n: 1, value: 'Последняя' }, { type: 'prop', tag: 'Card', name: 'tone', value: 'loud' }, { type: 'insert', tag: 'li', place: 'before', code: '<li>Новая</li>' },
    ],
    [['<h1 className="text-xl font-semibold">Платежи</h1>', '<header>\n        <h1 className="text-xl font-semibold">Платежи</h1>\n      </header>'], [list, ''], ['      <p>Сегодня</p>\n', `${list}      <p>Вчера</p>\n`], ['title="Заказы"', 'title="Покупки"']],
  )
  assert.deepEqual([kinds, types], [[], ['text', 'class', 'text', 'prop', 'insert']])
  assert.ok(next.every((e) => e.rev === 'new'))
  assert.match(text, /<header>\s+<h1 className="text-3xl font-semibold">Выплаты<\/h1>\s+<\/header>\s+<ul>\s+<li>Новая<\/li>\s+<li>Первая<\/li>\s+<li>Последняя<\/li>\s+<\/ul>\s+<p>Вчера<\/p>\s+<Card title="Покупки" tone="loud" \/>/)
})

test('правка одного вида блока остаётся при этом виде', () => {
  const link = '      <a className={`px-3 ${on ? "bg-primary font-bold" : "bg-card"}`}>Сегодня</a>\n'
  const page = PAGE.replace('      <p>Сегодня</p>\n', () => link)
  const list = [{ type: 'class', tag: 'a', picked: [1], changes: { '/bg': 'bg-muted' } }]
  const lower = [[link, ''], ['      </ul>\n', `      </ul>\n${link.replace('font-bold', 'font-medium')}`]]
  const done = carried(list, lower, undefined, { page })
  assert.deepEqual([done.kinds, done.types, done.next[0].picked, done.next[0].was], [[], ['class'], [1], 'px-3 bg-card'])
  assert.match(done.text, /<\/ul>\s+<a className=\{`px-3 \$\{on \? "bg-primary font-medium" : "bg-muted"\}`\}>/)
  // One more way has come before it, and the edit is still about the same words.
  const more = carried(list, [['${on ?', '${off ? "bg-off" : on ?']], undefined, { page })
  assert.deepEqual([more.types, more.next[0].picked], [['class'], [2]])
  assert.match(more.text, /off \? "bg-off" : on \? "bg-primary font-bold" : "bg-muted"/)
  const open = carried(list, [['bg-card', 'bg-new']], undefined, { page })
  assert.deepEqual([open.kinds, open.types], [['class'], [undefined]])
  const mine = carried(list, [['bg-card', 'bg-new']], () => 'mine', { page })
  assert.deepEqual([mine.types, mine.next[0].was], [['class'], 'px-3 bg-new'])
  assert.match(mine.text, /: "bg-muted"\}`/)
})

test('спорная правка ждёт ответа, а остальные идут дальше', () => {
  const list = [{ type: 'text', tag: 'h1', value: 'Выплаты' }, { type: 'text', tag: 'p', value: 'Вчера' }]
  const theirs = [['Платежи', 'Приходы']]
  const open = carried(list, theirs)
  assert.deepEqual([open.kinds, open.types], [['text'], [undefined, 'text']])
  assert.match(open.text, /Приходы[^]*Вчера/)
  const [{ key }] = open.disputes
  const mine = carried(list, theirs, (asked) => (asked === key ? 'mine' : undefined))
  assert.deepEqual([mine.types, mine.next[0].was, mine.refused.size], [['text', 'text'], 'Приходы', 0])
  assert.match(mine.text, /Выплаты[^]*Вчера/)
  const their = carried(list, theirs, () => 'theirs')
  assert.deepEqual([their.types, [...their.refused], their.text], [[null, 'text'], [their.edits[0]], open.text])
})

test('много правок подряд: каждая остаётся собой, а спорная посреди них ждёт', () => {
  const rows = Array.from({ length: 12 }, (_, i) => `        <li\n          className="p-${i + 1}"\n        >\n          Строка ${i}\n        </li>\n`)
  const code = PAGE.replace('        <li>Первая</li>\n        <li>Вторая</li>\n', rows.join(''))
  const edits = drafts(rows.map((_, n) => (n % 3 ? { type: 'text', tag: 'li', n, value: `Моё ${n}` } : { type: 'class', tag: 'li', n, changes: { '/p': `p-${n + 20}` } })), code)
  // One of them says something else there, another one has got the same class already, and all have gone further down.
  const after = changed(code, [['Строка 4\n', 'Чужое\n'], ['className="p-7"', 'className="p-26"'], ['      <p>Сегодня</p>\n', '      <p>Сегодня</p>\n      <p>Вчера</p>\n']])
  const look = (pick, more) => carry(edits, { file: FILE, before: code, after }, { isModule: true, rev: 'new', parse: read, pick, ...more })
  const open = look(() => undefined)
  assert.deepEqual(open.disputes.map((d) => d.kind), ['text'])
  const types = ({ next }) => edits.map((e) => next.get(e)?.type)
  const wanted = edits.map((e) => e.type)
  assert.deepEqual([types(open), [...open.moot], open.rest], [wanted.with(4, undefined), [edits[6]], undefined])
  const mine = look(() => 'mine')
  assert.deepEqual([types(mine), [...mine.moot], mine.refused.size], [wanted, [edits[6]], 0])
  const { draft, failed } = fold(read(after), edits.map((e) => mine.next.get(e)))
  assert.deepEqual([failed.size, output(read(after), draft)], [0, mine.text])
  assert.match(mine.text, /p-20[^]*Моё 1\n[^]*Моё 4\n[^]*p-26[^]*Моё 11\n/)
  // A look tells the same, and says nothing about the edits.
  for (const done of [open, mine]) assert.deepEqual((({ text, disputes, next }) => [text, disputes.length, next.size])(look(() => (done === mine ? 'mine' : undefined), { isLook: true })), [done.text, 1, 0])
})

test('у правки стилей остаётся то, о чём не спорили', () => {
  const list = [{ type: 'class', tag: 'h1', changes: { '/fontSize': 'text-3xl', '/weight': 'font-bold' } }]
  const theirs = [['text-xl', 'text-2xl']]
  const { next, text, refused } = carried(list, theirs, () => 'theirs')
  assert.deepEqual([next.map((e) => [e.type, e.changes]), refused.size], [[['class', { '/weight': 'font-bold' }]], 0])
  assert.match(text, /className="text-2xl font-bold"/)
  assert.match(carried(list, theirs, () => 'mine').text, /className="text-3xl font-bold"/)
  // Both have given the first styles to a block.
  const first = carried([{ type: 'class', tag: 'p', changes: { '/fontSize': 'text-xl' } }], [['<p>', '<p className="mt-2">']])
  assert.deepEqual([first.kinds, first.types, first.text.match(/<p className="([^"]*)"/)[1]], [[], ['class'], 'mt-2 text-xl'])
})

test('что другие сделали так же, то больше ничего не меняет', () => {
  const { types, moot, refused, edits, text, after } = carried([{ type: 'text', tag: 'h1', value: 'Выплаты' }, { type: 'remove', tag: 'p', name: 'Текст «Сегодня»' }], [['Платежи', 'Выплаты'], ['      <p>Сегодня</p>\n', '']])
  assert.deepEqual([types, [...moot], refused.size, text], [['text', null], edits, 0, after])
})

test('слова ищут свой текст, если рядом появился ещё один', () => {
  const { next, text } = carried([{ type: 'text', tag: 'p', value: 'Вчера' }], [['<p>Сегодня</p>', '<p>Итоги: <b>всё</b> Сегодня</p>']])
  assert.deepEqual([next[0].type, next[0].index], ['text', 2])
  assert.match(text, /<p>Итоги: <b>всё<\/b> Вчера<\/p>/)
})

test('правка блока, которого у других нет, спорит о нём целиком', () => {
  const list = [{ type: 'text', tag: 'li', value: 'Моя' }, { type: 'text', tag: 'h1', value: 'Выплаты' }]
  const theirs = [['      <ul>\n        <li>Первая</li>\n        <li>Вторая</li>\n      </ul>\n', '']]
  const open = carried(list, theirs)
  assert.deepEqual([open.disputes.map((d) => [d.kind, d.by, d.base.tag]), open.types], [[['gone', 'theirs', 'ul']], [undefined, 'text']])
  // Its place is gone too, so the edit is one of the code now, and remembers what it has been.
  const mine = carried(list, theirs, () => 'mine')
  assert.deepEqual([mine.types, mine.next[0].like.type, mine.rest], [['patch', 'text'], 'text', undefined])
  assert.match(mine.text, /<Card [^>]*\/>\s+<ul>\s+<li>Моя<\/li>\s+<li>Вторая<\/li>\s+<\/ul>/)
  assert.deepEqual(carried(list, theirs, () => 'theirs').types, [null, 'text'])
})

test('то, что уже отправлено и вернулось, правками не становится', () => {
  const [sent, later] = drafts([{ type: 'text', tag: 'h1', value: 'Выплаты' }, { type: 'text', tag: 'p', value: 'Вчера' }])
  const after = changed(PAGE, [['Платежи', 'Выплаты'], ['Первая', 'Новая']])
  const done = carry([later], { file: FILE, before: PAGE, after, under: [sent] }, { isModule: true, rev: 'new', parse: read, pick: () => undefined })
  assert.deepEqual([done.disputes.length, done.next.get(later).value, done.text], [0, 'Вчера', changed(after, [['Сегодня', 'Вчера']])])
})

const TABLE = `export function Table() {
  const columns = [
    { key: 'name', header: 'Имя' },
    { key: 'mail', header: 'Почта' },
    { key: 'status', header: 'Статус' },
  ]
  return <Grid columns={columns} />
}
`
/** Edits of the first list of a file, taken over to the version of the others. */
function relisted(file, before, acts, theirs, pick = () => undefined) {
  const isModule = file === FILE
  const [rev, now] = isModule ? ['old', 'new'] : ['', '']
  const parse = (code) => parseModule(file, code)
  const play = (code, edits) => (isModule ? output(parse(code), fold(parse(code), edits).draft) : foldText(file, code, edits).code)
  const edits = acts.reduce((made, edit, i) => {
    const code = play(before, made)
    const [{ path, things }] = listsIn(file, code).lists
    return [...made, { type: 'list', uid: `e${i}`, file, rev, path, was: thingOf(code, things[edit.index].node), name: 'Колонка', ...edit }]
  }, [])
  const after = changed(before, theirs)
  const done = carry(edits, { file, before, after }, { isModule, rev: now, parse, pick })
  const next = edits.map((e) => done.next.get(e))
  return { kinds: done.disputes.map((d) => d.kind), acts: next.map((e) => e && [e.type, e.act, e.index, e.to]), keys: play(after, next.filter(Boolean)).match(/(?<=(key|to): ')[^']+/g).join(' '), text: play(after, next.filter(Boolean)), after, done, next }
}

test('колонка находит своё место в списке, который стал длиннее', () => {
  const first = [['= [\n', "= [\n    { key: 'id', header: '№' },\n"], ["'Имя'", "'ФИО'"]]
  const moved = relisted(FILE, TABLE, [{ act: 'move', index: 0, to: 2 }], first)
  assert.deepEqual([moved.kinds, moved.acts, moved.keys, moved.next[0].was], [[], [['list', 'move', 1, 3]], 'id mail status name', "{ key: 'name', header: 'ФИО' }"])
  const gone = relisted(FILE, TABLE, [{ act: 'remove', index: 1 }, { act: 'move', index: 1, to: 0 }], first)
  assert.deepEqual([gone.kinds, gone.acts, gone.keys], [[], [['list', 'remove', 2, undefined], ['list', 'move', 2, 1]], 'id status name'])
  // The list has gone to another place of the file.
  const [, list] = TABLE.match(/ {2}const columns = (\[[^]*?\n {2}\])\n/)
  const away = relisted(FILE, TABLE, [{ act: 'move', index: 2, to: 0 }], [[`  const columns = ${list}\n`, ''], ['export function', `const COLUMNS = ${list}\n\nexport function`], ['{columns}', '{COLUMNS}']])
  assert.deepEqual([away.kinds, away.acts, away.keys], [[], [['list', 'move', 2, 0]], 'status name mail'])
})

test('список в файле без разметки, и строка, которую изменили другие', () => {
  const nav = "export const NAV = [\n  { to: '/a', label: 'Парк' },\n  // деньги\n  { to: '/b', label: 'Счета' },\n]\n"
  const longer = [['= [\n', "= [\n  { to: '/', label: 'Главная' },\n"]]
  assert.deepEqual(relisted('src/nav.ts', nav, [{ act: 'move', index: 1, to: 0 }], longer).keys, '/ /b /a')
  const open = relisted('src/nav.ts', nav, [{ act: 'remove', index: 1 }], [['Счета', 'Финансы']])
  assert.deepEqual([open.kinds, open.acts, open.keys], [['gone'], [undefined], '/a /b'])
  const mine = relisted('src/nav.ts', nav, [{ act: 'remove', index: 1 }], [['Счета', 'Финансы']], () => 'mine')
  assert.deepEqual([mine.acts, mine.keys], [[['list', 'remove', 1, undefined]], '/a'])
})

test('пункт меню уходит в другую группу и там, где групп стало больше', () => {
  const nav = `export const NAV = [
  { title: 'Парк', items: [{ to: '/cars' }, { to: '/gates' }] },
  { title: 'Деньги', items: [{ to: '/bills' }] },
]
`
  const [park, money] = listsIn('src/nav.ts', nav).lists.filter((l) => l.path !== 'NAV')
  const acts = [{ act: 'move', path: park.path, index: 1, was: thingOf(nav, park.things[1].node), into: placeIn('src/nav.ts', nav, money.path, 0), to: 0 }]
  const longer = [['= [\n', "= [\n  { title: 'Главная', items: [{ to: '/' }] },\n"], ["{ to: '/bills' }", "{ to: '/bills' }, { to: '/debts' }"]]
  const moved = relisted('src/nav.ts', nav, acts, longer)
  assert.deepEqual([moved.kinds, moved.acts[0].slice(0, 2), moved.keys], [[], ['list', 'move'], '/ /cars /gates /bills /debts'])
  assert.match(moved.text, /'Деньги', items: \[\{ to: '\/gates' \}, \{ to: '\/bills' \}, \{ to: '\/debts' \}\]/)
  // The group that it goes to is there no more: only the person knows what is to become of it.
  const gone = relisted('src/nav.ts', nav, acts, [["  { title: 'Деньги', items: [{ to: '/bills' }] },\n", '']])
  assert.deepEqual([gone.kinds, gone.acts, gone.keys], [['code'], [undefined], '/cars /gates'])
})

test('ширина колонки остаётся правкой колонки, куда бы её ни поставили', () => {
  const wide = [{ act: 'set', index: 1, key: 'width', value: 120 }]
  const moved = relisted(FILE, TABLE, wide, [['= [\n', "= [\n    { key: 'id', header: '№' },\n"]])
  assert.deepEqual([moved.kinds, moved.acts[0].slice(0, 2)], [[], ['list', 'set']])
  assert.match(moved.text, /key: 'mail', header: '[^']+', width: 120 \}/)
  // The others have made the same column as wide, and then there is nothing left to do.
  const same = relisted(FILE, TABLE, wide, [[/key: 'mail', header: '[^']+'/.exec(TABLE)[0], `${/key: 'mail', header: '[^']+'/.exec(TABLE)[0]}, width: 120`]])
  assert.deepEqual([same.kinds, same.text], [[], same.after])
})

test('цвет графика ложится поверх того цвета, который поставили другие', () => {
  const page = `import { Bar } from 'recharts'\n\nconst TINT = '#3b82f6'\n\nexport const Page = () => <main>\n  <Bar dataKey="a" fill={TINT} />\n  <Bar dataKey="b" fill="#8b5cf6" />\n</main>\n`
  const bars = [...read(page).elements.values()].filter((el) => el.tag === 'Bar')
  const edit = { type: 'paint', uid: 'a', file: FILE, rev: 'old', id: bars[1].id, way: ['fill'], was: '"#8b5cf6"', name: 'Цвет', text: '#10b981' }
  const taken = (own, theirs, side) => {
    const done = carry([own], { file: FILE, before: page, after: changed(page, theirs) }, { isModule: true, rev: 'new', parse: read, pick: () => side })
    return [done.disputes.map((d) => d.kind), done.next.get(own)?.was, done.text]
  }
  const longer = [['<main>\n', '<main>\n  <h1>Деньги</h1>\n']]
  assert.deepEqual(taken(edit, longer), [[], '"#8b5cf6"', changed(page, [...longer, ['"#8b5cf6"', '"#10b981"']])])
  const other = [['"#8b5cf6"', '"#ff0000"']]
  assert.deepEqual(taken(edit, other, 'theirs')[2], changed(page, other))
  assert.deepEqual(taken(edit, other, 'mine').slice(1), ['"#ff0000"', changed(page, [['"#8b5cf6"', '"#10b981"']])])
})

const ICONS = `import { Cart, Home } from 'lucide-react'

export const NAV = [
  { to: '/a', label: 'Парк', icon: Home },
  { to: '/b', label: 'Счета', icon: Home },
  { to: '/c', label: 'Склад', icon: Cart },
  { to: '/d', label: 'Люди', icon: Cart },
]

export const TITLE = 'Меню'
`

test('иконка остаётся правкой иконки, что бы ни стояло там у других', () => {
  const swap = { type: 'icon', source: 'lucide-react', was: 'Home' }
  const page = `import { Home } from 'lucide-react'\n\nexport const Page = () => <a href="/">\n  <Home className="size-4" />\n  Парк\n</a>\n`
  const mod = read(page)
  const edit = { ...swap, uid: 'a', file: FILE, rev: 'old', id: [...mod.elements.values()].find((e) => e.tag === 'Home').id, name: 'House' }
  const taken = (theirs, side) => {
    const done = carry([edit], { file: FILE, before: page, after: changed(page, theirs) }, { isModule: true, rev: 'new', parse: read, pick: () => side })
    const { type, was, from, name } = done.next.get(edit) ?? {}
    return [done.disputes.map((d) => d.kind), type && [type, was, from, name], done.text.match(/<(\w+) className/)[1], done.text.split('\n')[0]]
  }
  const other = [['{ Home }', '{ Star }'], ['<Home', '<Star']]
  assert.deepEqual(taken(other), [['tag'], undefined, 'Star', "import { Star } from 'lucide-react'"])
  assert.deepEqual(taken(other, 'mine'), [['tag'], ['icon', 'Star', undefined, 'House'], 'House', "import { House } from 'lucide-react'"])
  // One of another set.
  assert.deepEqual(taken([["{ Home } from 'lucide-react'", "{ FaStar } from 'react-icons/fa'"], ['<Home', '<FaStar']], 'mine'), [['tag'], ['icon', 'FaStar', 'react-icons/fa', 'House'], 'House', "import { House } from 'lucide-react'"])

  // In the data two things have the same one, and their places are others now.
  const file = 'src/nav.ts'
  const own = { ...swap, uid: 'b', file, rev: '', way: 'NAV/1/icon', name: 'Wallet' }
  const listed = (theirs, side) => {
    const done = carry([own], { file, before: ICONS, after: changed(ICONS, theirs) }, { isModule: false, rev: '', parse: (code) => parseModule(file, code), pick: () => side })
    const { type, way, was } = done.next.get(own) ?? {}
    return [done.disputes.map((d) => d.kind), [type, way, was], done.text.match(/icon: \w+/g).map((one) => one.slice(6)).join(' ')]
  }
  assert.deepEqual(listed([['= [\n', "= [\n  { to: '/', label: 'Главная', icon: Home },\n"]]), [[], ['icon', 'NAV/2/icon', 'Home'], 'Home Home Wallet Cart Cart'])
  assert.deepEqual(listed([["'Счета', icon: Home", "'Счета', icon: Cart"]], 'mine'), [['value'], ['icon', 'NAV/1/icon', 'Cart'], 'Home Wallet Cart Cart'])
})

test('версия файла, которую не прочитать, правок не роняет', () => {
  const file = 'src/nav.ts'
  const { path, things } = listsIn(file, ICONS).lists[0]
  const edits = [
    { type: 'icon', source: 'lucide-react', uid: 'a', file, rev: '', way: 'NAV/0/icon', was: 'Home', name: 'House' },
    { type: 'list', uid: 'b', file, rev: '', path, index: 1, act: 'remove', was: thingOf(ICONS, things[1].node), name: 'Пункт' },
  ]
  const after = `${ICONS}\n<<<<<<< дальше кто-то ещё пишет\n`
  const { next, disputes, text } = carry(edits, { file, before: ICONS, after }, { isModule: false, rev: '', parse: (code) => parseModule(file, code), pick: () => undefined })
  assert.deepEqual([disputes, text.match(/icon: \w+/g).join(), text.endsWith('пишет\n')], [[], 'icon: House,icon: Cart,icon: Cart', true])
  assert.equal(foldText(file, after, edits.map((e) => next.get(e))).code, text)
  // The same on the disk: the edits wait until the code can be read.
  const { code, failed } = foldText(file, after, edits)
  assert.deepEqual([code, failed.size], [after, 2])
})

test('правка, которую записали заново дважды, остаётся тем, чем была', () => {
  const again = (edit) => rewritten(rewritten({ uid: 'e', file: 'a.css', ...edit }, 'a.css', 'a\n', 'b\n'), 'a.css', 'c\nd\n', 'c\ne\n')
  assert.deepEqual([again({ type: 'text', value: 'Чай' }).like.value, again({ type: 'patch', joint: true }).joint, again({ type: 'patch', id: 'x' }).id], ['Чай', true, 'x'])
})

test('слова правки находятся там, где они стоят, а не там, где у других такие же', () => {
  /** What an edit knows of its words when the others have come to the file, and what the file says then. */
  const words = (file, before, [index, was, value], theirs, pick) => {
    const own = placesIn(file, before, was)[index]
    const mine = before.slice(0, own.start) + before.slice(own.start, own.end).replace(was, value) + before.slice(own.end)
    const edit = { ...rewritten({ type: 'patch', uid: 'e', file, literal: { was, value } }, file, before, mine), rev: 'old' }
    assert.deepEqual([edit.literal.index, edit.literal.was], [index, was])
    const after = changed(before, theirs)
    const { next, text } = carry([edit], { file, before, after }, { isModule: /ts$/.test(file), rev: 'new', parse: (code) => parseModule(file, code), pick: () => pick })
    const { literal, like } = next.get(edit)
    return [literal ? [literal.was, literal.index, literal.at] : like.value, text.split('\n').filter((line) => line.includes(value)).map((line) => line.trim())]
  }
  const nav = "export const NAV = [\n  { label: 'Войти', to: '/a' },\n  { label: 'Счета', to: '/b' },\n  { label: 'Войти', to: '/c' },\n]\n"
  const top = "= [\n  { label: 'Вход', to: '/' },\n"
  assert.deepEqual(words('nav.ts', nav, [1, 'Войти', 'Вход'], [["to: '/c'", "to: '/d'"]]), [['Войти', 1, 0], ["{ label: 'Вход', to: '/d' },"]])
  assert.deepEqual(words('nav.ts', nav, [1, 'Войти', 'Вход'], [['= [\n', top]]), [['Войти', 1, 1], ["{ label: 'Вход', to: '/' },", "{ label: 'Вход', to: '/c' },"]])
  // The others have said something else there, and the person's words stay.
  assert.deepEqual(words('nav.ts', nav, [1, 'Войти', 'Вход'], [["'Войти', to: '/c'", "'Счета', to: '/c'"]], 'mine'), [['Счета', 1, 0], ["{ label: 'Вход', to: '/c' },"]])

  // They have taken the whole thing out, and it comes back with the person's words. Those of the next one are not what was there before.
  assert.deepEqual(words('nav.ts', nav, [0, 'Войти', 'Вход'], [["  { label: 'Войти', to: '/a' },\n  { label: 'Счета'", "  { label: 'Войти'"]], 'mine'), ['Вход', ["{ label: 'Вход', to: '/a' },"]])

  const help = '---\ntitle: Вход\n---\n# Вход\n\nНажмите **Войти**.\n\nПотом [Войти](/a) ещё раз.\n'
  assert.deepEqual(words('help.md', help, [1, 'Войти', 'Открыть'], [['# Вход\n', '# Вход\n\nВойти может каждый.\n']]), [['Войти', 2, 0], ['Потом [Открыть](/a) ещё раз.']])
  assert.deepEqual(words('help.md', help, [1, 'Войти', 'Открыть'], [['[Войти](/a)', '[Нажать **сюда**](/a)']], 'mine'), ['Открыть', ['Потом [Открыть](/a) ещё раз.']], 'слова коллеги разной толщины, и вместе их на странице нет')
  assert.deepEqual(words('help.md', help, [1, 'Войти', 'Открыть'], [['[Войти](/a)', '[Нажать](/a)']], 'mine'), [['Нажать', 0, 0], ['Потом [Открыть](/a) ещё раз.']])

  const plans = JSON.stringify([{ name: 'Один', cta: 'Выбрать' }, { name: 'Два', cta: 'Выбрать' }], null, 2)
  assert.deepEqual(words('plans.json', plans, [1, 'Выбрать', 'Взять'], [['[\n', '[\n  {\n    "name": "Ноль",\n    "cta": "Взять"\n  },\n']]), [['Выбрать', 1, 1], ['"cta": "Взять"', '"cta": "Взять"']])
})
