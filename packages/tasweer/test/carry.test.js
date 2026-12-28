import assert from 'node:assert/strict'
import { test } from 'node:test'
import { carry } from '../src/carry.js'
import { fold, output } from '../src/draft.js'
import { parseModule } from '../src/parse.js'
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
    if (edit.type === 'class') return { ...own, target: id, was: classesOf(mod, id) }
    if (edit.type === 'insert') return { ...own, place: { [edit.place]: id }, needs: [], name: 'Блок' }
    return { ...own, id, ...(edit.type === 'text' && { index: 0, was: texts[0].value }) }
  })
}
/** Takes edits over to the page as the others have left it. */
function carried(list, theirs, pick = () => undefined, more = {}) {
  const edits = drafts(list)
  const after = changed(PAGE, theirs)
  const done = carry(edits, { file: FILE, before: PAGE, after, ...more }, { isModule: true, rev: 'new', parse: read, pick })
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
