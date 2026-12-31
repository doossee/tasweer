import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nameOfAstro, parseAstro } from '../src/astrofile.js'
import { dialects } from '../src/dialect.js'
import { fold, output, play, preview } from '../src/draft.js'
import { findLiterals, writeLiteral } from '../src/literals.js'
import { outline } from '../src/outline.js'
import { parseModule } from '../src/parse.js'

const PAGE = `---
import Layout from '../layouts/Layout.astro';
import Card from '../components/Card.astro';
import { Counter } from '../components/Counter';

interface Props {
  title: string;
  size?: 'sm' | 'lg';
  class?: string;
}

const { title, size = 'sm', class: className } = Astro.props;
const rows = [{ id: 1, name: 'Tea' }];
const on = rows.length > 0;
---

<!doctype html>
<Layout title="A &amp; B">
  <h1 class="text-xl" class:list={['mt-2', { 'font-bold': on }]}>Hi &amp; bye</h1>
  {on ? (
    <p>Page {size}</p>
  ) : <b>Nothing</b>}
  <ul>
    {rows.map(({ id, name }) => (
      <li class={id > 1 ? 'px-1' : 'px-2'}>{name}</li>
    ))}
  </ul>
  <Card title="One" note='Said "so"'>
    Words <i>inside</i>
    <em slot="actions">Go</em>
  </Card>
  <!-- Start -->
  <section class={className}>
    <slot />
  </section>
  <Counter client:load start={2} className="gap-2">Tea</Counter>
</Layout>

<style>
  h1 { color: red; }
</style>

<script>
  const less = 1 < 2;
</script>
`
const only = (mod, tag) => [...mod.elements.values()].find((e) => e.tag === tag)
/** The file after edits. `id` and the place are named by tags. */
function edited(code, ...edits) {
  const mod = parseModule('src/pages/shop.astro', code)
  const id = (tag) => tag && only(mod, tag).id
  let { draft } = fold(mod, [])
  edits.forEach(({ place, ...edit }, i) => {
    const at = place && Object.fromEntries(Object.entries(place).map(([k, v]) => [k, id(v)]))
    draft = play(draft, { uid: `u${i}`, ...edit, ...(edit.id && { id: id(edit.id) }), ...(edit.target && { target: id(edit.target) }), ...(at && { place: at }) })
  })
  return output(mod, draft)
}
const change = (from, to, ...edits) => assert.equal(edited(PAGE, ...edits), PAGE.replace(from, () => to))

test('файл Astro читается так же, как файл React', () => {
  const mod = parseModule('src/pages/shop.astro', PAGE)
  assert.deepEqual([...mod.elements.values()].map((e) => e.tag), ['Layout', 'h1', 'p', 'b', 'ul', 'li', 'Card', 'i', 'em', 'section', 'slot', 'Counter'])
  const [page] = mod.components.values()
  assert.deepEqual([page.name, page.props.map((p) => [p.name, p.kind, p.optional, p.fallback])], ['ShopPage', [['title', 'text', false, null], ['size', 'choice', true, 'sm']]])
  assert.deepEqual([page.takesClass, page.takesChildren, page.needs], [true, true, ['title']])
  const [li, p] = ['li', 'p'].map((tag) => only(mod, tag))
  assert.deepEqual([li.loop, li.moves, p.moves, p.dynamicText, only(mod, 'h1').texts, only(mod, 'Card').props], [true, false, true, true, [{ index: 0, value: 'Hi & bye' }], { title: 'One', note: 'Said "so"' }])
  assert.equal(only(mod, 'slot').marked, false)
  // Every place is that of the file itself.
  for (const { node, tag } of mod.elements.values()) assert.match(PAGE.slice(node.start, node.end), new RegExp(`^<${tag}[\\s>]`))
  assert.equal(edited(PAGE), PAGE)
})

test('код среди разметки Astro понимают со строками, комментариями и знаком «меньше»', () => {
  const code = `---
const [a, b] = [1, 2]
---
{a < b && <p title="}">{\`<b>\${a}</b> }\`}</p>}
{/* <i>no</i> */}
{[a, b].map((n) => { const half = n / 2 /* } */; return <li>{half} {/[<}]/.test('<') ? '<u>' : "it's"}</li> })}
{a ? <><s>1</s><s>2</s></> : <q>3</q><q>4</q>}
<input value="a > b"><br><img src="/a.png" alt="A">
<Card title=\`a \${b}\` {a} {...{ b }} data-x=plain />
`
  const mod = parseModule('a.astro', code)
  assert.deepEqual([...mod.elements.values()].map((e) => e.tag), ['p', 'li', 's', 's', 'q', 'q', 'input', 'br', 'img', 'Card'])
  assert.deepEqual(only(mod, 'Card').dynamic, ['title', 'a', 'data-x'])
  assert.throws(() => parseAstro('<p>{a</p>', 'a.astro'), /Скобка \{ не закрыта/)
  assert.throws(() => parseAstro('---\nconst a =\n---\n<p />', 'a.astro'), SyntaxError)
})

test('страница Astro называется по своему адресу, а компонент по файлу', () => {
  const names = { 'src/components/ui/user-card.astro': 'UserCard', 'src/pages/index.astro': 'Page', 'src/pages/shop/[id].astro': 'ShopIdPage', 'src/pages/blog/index.astro': 'BlogPage', 'src/pages/404.astro': 'Page404Page', 'src/components/tabs/index.astro': 'Tabs' }
  for (const [file, name] of Object.entries(names)) assert.equal(nameOfAstro(file), name)
})

test('текст пишется так, чтобы Astro не принял его за код', () => {
  change('Hi &amp; bye', '&lt;b> &#123;x&#125; &amp; "q"', { type: 'text', id: 'h1', index: 0, value: '<b> {x} & "q"' })
  const [title, note] = ['One', 'Said "so"'].map((said) => findLiterals('src/pages/shop.astro', PAGE, said)[0])
  assert.equal(writeLiteral(PAGE, title, 'Two {1}'), PAGE.replace('"One"', '"Two {1}"'))
  // Components of Astro 7 get the letters between the quotes as they stand there, and those of older versions do not.
  assert.equal(writeLiteral(PAGE, title, 'A "b" &lt;'), PAGE.replace('"One"', '{"A \\"b\\" &lt;"}'))
  assert.equal(writeLiteral(PAGE, note, "It's"), PAGE.replace(`'Said "so"'`, `{"It's"}`))
  const [name] = findLiterals('src/pages/shop.astro', PAGE, 'Tea')
  assert.equal(writeLiteral(PAGE, name, "Mate's"), PAGE.replace("'Tea'", "'Mate\\'s'"))
})

test('вид меняется в class и в class:list, а рядом с кодом получает место в списке', () => {
  change('"text-xl"', '"text-3xl"', { type: 'class', target: 'h1', changes: { '/fontSize': 'text-3xl' } })
  change("'mt-2'", "'mt-4'", { type: 'class', target: 'h1', changes: { '/mt': 'mt-4' } })
  change("'font-bold'", "'font-semibold'", { type: 'class', target: 'h1', picked: [0], changes: { '/weight': 'font-semibold' } })
  change("'px-1' : 'px-2'", "'px-1' : 'px-3'", { type: 'class', target: 'li', picked: [1], changes: { '/px': 'px-3' } })
  change('class={className}', 'class:list={["mt-4", className]}', { type: 'class', target: 'section', changes: { '/mt': 'mt-4' } })
  change('<ul>', '<ul class="mt-4">', { type: 'class', target: 'ul', changes: { '/mt': 'mt-4' } })
  // Of React this one takes `className`, and only words of it.
  change('className="gap-2"', 'className="gap-4"', { type: 'class', target: 'Counter', changes: { '/gap': 'gap-4' } })
  const code = "---\nimport { Counter } from './Counter'\nimport Card from './Card.astro'\n---\n<Counter />\n<Card />\n<p class:list={['a', {}]}>1</p>\n"
  const changes = { '/mt': 'mt-4' }
  assert.equal(edited(code, { type: 'class', target: 'Counter', changes }), code.replace('<Counter', '<Counter className="mt-4"'))
  assert.equal(edited(code, { type: 'class', target: 'Card', changes }), code.replace('<Card />', '<Card class="mt-4" />'))
  assert.equal(edited(code, { type: 'class', target: 'Card', kind: 'jsx', changes }), code.replace('<Card />', '<Card className="mt-4" />'))
  assert.equal(edited(code, { type: 'class', target: 'p', changes }), code.replace("'a'", "'a mt-4'"))
})

test('свойства получают имена и значения по правилам Astro', () => {
  change('<Card title', '<Card isOpen title', { type: 'prop', id: 'Card', name: 'isOpen', value: true })
  change('<Card title', '<Card count={3} title', { type: 'prop', id: 'Card', name: 'count', value: 3 })
  change('title="One"', 'title="B {1} & C"', { type: 'prop', id: 'Card', name: 'title', value: 'B {1} & C' })
  change('<ul>', '<ul title="&quot;B&quot; &amp;amp;">', { type: 'prop', id: 'ul', name: 'title', value: '"B" &amp;' })
  const { attr, bound, markup } = dialects.astro
  assert.deepEqual([attr('htmlFor', 'a'), attr('strokeWidth', 2), attr('onClick', 'go()', 'jsx'), bound('src', 'src', true), bound('style', "{ marginTop: 4, '--gap': '2px' }")], ['for="a"', 'stroke-width={2}', 'onClick="go()"', '{src}', 'style="margin-top: 4px; --gap: 2px"'])
  assert.equal(markup('<Card className="a"><Gem className="b" />{"{x}"}</Card>', new Set(['Gem'])), '<Card class="a"><Gem className="b" />&#123;x&#125;</Card>')
})

test('условие и список в файле Astro остаются верными, когда блок уходит или встаёт рядом', () => {
  change('(\n    <p>Page {size}</p>\n  )', 'null', { type: 'remove', id: 'p' })
  change('<b>Nothing</b>', 'null', { type: 'remove', id: 'b' })
  change("  <ul>\n    {rows.map(({ id, name }) => (\n      <li class={id > 1 ? 'px-1' : 'px-2'}>{name}</li>\n    ))}\n  </ul>\n", '', { type: 'remove', id: 'ul' })
  assert.throws(() => edited(PAGE, { type: 'move', id: 'li', place: { before: 'ul' } }), /повторяется из списка/)
  change('  <!-- Start -->\n', '  <p>New</p>\n  <!-- Start -->\n', { type: 'insert', place: { before: 'section' }, code: '<p>New</p>', needs: [] })
})

test('блоки без общего тега вокруг меняются местами друг с другом, а не с тем, что внутри первого', () => {
  for (const head of ['', '---\nconst a = 1\n---\n\n']) {
    const { elements } = parseModule('src/pages/tea.astro', `${head}<header><h1>A</h1><nav>B</nav></header>\n<main>C</main>\n`)
    const [header, h1, nav, main] = [...elements.values()]
    assert.deepEqual([header.list === main.list, h1.list === nav.list, header.list === h1.list], [true, true, false])
  }
})

test('блок говорит сам, на каком месте компонента Astro он стоит', () => {
  change('    <em slot', '    <b slot="actions">New</b>\n    <em slot', { type: 'insert', place: { before: 'em' }, code: '<b>New</b>', needs: [] })
  change('    Words <i>inside</i>\n    <em slot="actions">Go</em>', '    Words <em>Go</em><i>inside</i>', { type: 'move', id: 'em', place: { before: 'i' } })
  change('    <em slot="actions">Go</em>', '    <div class="flex gap-2" slot="actions">\n      <em>Go</em>\n    </div>', { type: 'wrap', id: 'em', classes: 'flex gap-2' })
  change('    <em slot="actions">Go</em>', '    <em slot="actions">Go</em>\n    <em slot="actions">Go</em>', { type: 'duplicate', id: 'em' })
  change('    <em slot="actions">Go</em>\n  </Card>', '  </Card>\n  <em>Go</em>', { type: 'move', id: 'em', place: { after: 'Card' } })
})

test('импорт встаёт между чертами, а файл без них их получает и отдаёт', () => {
  const needs = [{ component: 'Gem', imported: 'Gem', importPath: '@lucide/astro' }]
  const gem = { type: 'insert', place: { before: 'ul' }, code: '<Gem />', needs }
  change('  <ul>', '  <Gem />\n  <ul>', { type: 'insert', place: { before: 'ul' }, code: '<Gem />', needs: [] })
  assert.equal(edited(PAGE, gem), PAGE.replace("Counter';\n", "Counter';\nimport { Gem } from '@lucide/astro';\n").replace('  <ul>', '  <Gem />\n  <ul>'))
  assert.equal(edited('---\nconst a = 1\n---\n<b>1</b>\n<ul>{a}</ul>\n', gem), "---\nimport { Gem } from '@lucide/astro'\n\nconst a = 1\n---\n<b>1</b>\n<Gem />\n<ul>{a}</ul>\n")
  const bare = '<ul>1</ul>\n<b>2</b>\n'
  assert.equal(edited(bare, gem), `---\nimport { Gem } from '@lucide/astro'\n---\n\n<Gem />\n${bare}`)
  // A picture that was brought and taken away again leaves nothing behind.
  const photo = { component: 'photo', imported: 'default', importPath: '../assets/photo.jpg' }
  const mod = parseModule('a.astro', bare)
  let { draft } = fold(mod, [])
  draft = play(draft, { ...gem, uid: 'a', place: { before: only(mod, 'ul').id }, code: '<img src={photo.src} alt="" />', needs: [photo] })
  assert.equal(output(mod, draft), `---\nimport photo from '../assets/photo.jpg'\n---\n\n<img src={photo.src} alt="" />\n${bare}`)
  draft = play(draft, { type: 'remove', uid: 'b', id: 'a.astro:+a:0' })
  assert.equal(output(mod, draft), bare)
})

test('страница Astro получает метки, а значения среди слов отделены', () => {
  const { code } = preview(parseModule('src/a.astro', PAGE))
  assert.match(code, /<Layout data-tsv="src\/a\.astro:18:1" title="A &amp; B">/)
  assert.match(code, /<p data-tsv="[^"]+">Page <!---->\{size\}<\/p>/)
  // A comment that stands right in a component would be left out.
  const own = preview(parseModule('a.astro', '---\nconst a = 1\n---\n<Card>One {a}</Card>\n<title>One {a}</title>\n<b>{a}</b>\n')).code
  assert.equal(own, `---\nconst a = 1\n---\n<Card data-tsv="a.astro:4:1">One <Fragment set:html={'<!---->'} />{a}</Card>\n<title data-tsv="a.astro:5:1">One {a}</title>\n<b data-tsv="a.astro:6:1">{a}</b>\n`)
  const { code: head } = preview(parseModule('a.astro', '<html><head><meta charset="utf-8"><title>A</title></head><body><slot name="a">B</slot></body></html>'))
  assert.equal(head, '<html data-tsv="a.astro:1:1"><head><meta charset="utf-8"><title>A</title></head><body data-tsv="a.astro:1:58"><slot name="a">B</slot></body></html>')
  // There is nothing but words in these, and the marks of a component would be some of them.
  const only = (code) => preview(parseModule('a.astro', `---\nimport Name from './Name.astro'\n---\n${code}`)).code.split('---\n')[2]
  assert.equal(only('<title><Name /></title>'), '<title data-tsv="a.astro:4:1"><Name /></title>')
  assert.equal(only('<textarea rows="2"><Name /></textarea><p><Name /></p>'), '<textarea data-tsv="a.astro:4:1" rows="2"><Name /></textarea><p data-tsv="a.astro:4:39"><Name data-tsv="a.astro:4:42" /></p>')
})

test('две версии файла Astro сравниваются по частям', () => {
  const units = (code) => outline('a.astro', code).rows.flatMap((row) => row.units).length
  assert.ok(outline('a.astro', PAGE))
  assert.equal(units('---\nconst a = 1\n---\n<p>1</p>\n<p>2</p>\n'), 3)
})
