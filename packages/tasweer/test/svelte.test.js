import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as compiler from 'svelte/compiler'
import { dialects } from '../src/dialect.js'
import { fold, output, play, preview } from '../src/draft.js'
import { findLiterals, writeLiteral } from '../src/literals.js'
import { outline } from '../src/outline.js'
import { parseModule } from '../src/parse.js'
import { apply } from '../src/render.js'
import { nameOfSvelte, readWith } from '../src/sveltefile.js'

readWith(compiler)

const PAGE = `<script lang="ts">
	import Card from './Card.svelte';
	import { page } from '$app/state';

	let { title, size = 'sm', class: className, children }: { title: string; size?: 'sm' | 'lg'; class?: string; children?: Snippet } = $props();
	let on = $state(false);
	const rows = [{ id: 1, name: 'Tea' }];
</script>

<svelte:head>
	<title>{title} | Shop</title>
</svelte:head>

<main class="p-4">
	<!-- Start -->
	<h1 class="text-xl" class:font-bold={on} class:italic={!on}>Hi &amp; bye</h1>
	{#if on}
		<Card title="A">One</Card>
	{:else if size === 'lg'}
		<p>Page {size}</p>
	{:else}
		Nothing <b>here</b>
	{/if}
	{#each rows as { id, name }, i (id)}
		<li class="flex {i ? 'px-1' : 'px-2'}">{name}</li>
	{/each}
	<section>
		{#each rows as row}
			{@const label = row.name.toUpperCase()}
			<em>{label}</em>
			<i>second</i>
		{/each}
	</section>
	<button
		type="button"
		onclick={() => (on = !on)}
	>Go "now"</button>
	<div class={className}>{@render children?.()}</div>
</main>

<style>
	main { color: red; }
</style>
`
const only = (mod, tag) => [...mod.elements.values()].find((e) => e.tag === tag)
/** The file after edits, and what a look at the code tells about it. `id` and the place are named by tags. */
function edited(code, ...edits) {
  const mod = parseModule('src/lib/Page.svelte', code)
  const id = (tag) => tag && only(mod, tag).id
  let { draft } = fold(mod, [])
  edits.forEach(({ place, ...edit }, i) => {
    const at = place && Object.fromEntries(Object.entries(place).map(([k, v]) => [k, id(v)]))
    draft = play(draft, { uid: `u${i}`, ...edit, ...(edit.id && { id: id(edit.id) }), ...(edit.target && { target: id(edit.target) }), ...(at && { place: at }) })
  })
  const next = output(mod, draft)
  compiler.compile(next, { filename: 'Page.svelte' })
  return next
}
const change = (from, to, ...edits) => assert.equal(edited(PAGE, ...edits), PAGE.replace(from, () => to))

test('файл Svelte читается так же, как файл React', () => {
  const mod = parseModule('src/lib/Page.svelte', PAGE)
  assert.deepEqual([...mod.elements.values()].map((e) => e.tag), ['svelte:head', 'title', 'main', 'h1', 'Card', 'p', 'b', 'li', 'section', 'em', 'i', 'button', 'div'])
  const [page] = mod.components.values()
  assert.deepEqual([page.name, page.props.map((p) => [p.name, p.kind, p.optional, p.fallback])], ['Page', [['title', 'text', false, null], ['size', 'choice', true, 'sm']]])
  assert.deepEqual([page.takesClass, page.takesChildren, page.needs], [true, true, ['title']])
  const [li, em] = ['li', 'em'].map((tag) => only(mod, tag))
  assert.deepEqual([li.loop, li.moves, em.loop, em.moves, only(mod, 'p').moves, only(mod, 'h1').texts], [true, false, true, true, true, [{ index: 0, value: 'Hi & bye' }]])
  assert.deepEqual(['svelte:head', 'title', 'main'].map((tag) => only(mod, tag).marked), [false, false, true])
  // Every place is that of the file itself.
  for (const { node, tag } of mod.elements.values()) assert.match(PAGE.slice(node.start, node.end), new RegExp(`^<${tag}[\\s>]`))
  assert.equal(edited(PAGE), PAGE)
})

test('компонент называется по файлу, а страница SvelteKit по своему адресу', () => {
  const names = { 'src/lib/user-card.svelte': 'UserCard', 'src/routes/+page.svelte': 'Page', 'src/routes/(shop)/cart/[id]/+page.svelte': 'CartIdPage', 'src/routes/about/+layout@.svelte': 'AboutLayout', 'src/lib/tabs/index.svelte': 'Tabs' }
  for (const [file, name] of Object.entries(names)) assert.equal(nameOfSvelte(file), name)
})

test('старый вид Svelte тоже понятен', () => {
  const code = `<script>
  /** @type {string} */
  export let title
  export let count = 3
  $: total = count * 2
</script>

<button class="a" on:click={() => count++} {title}>{total}</button>
<slot />
<slot name="footer" />
`
  const mod = parseModule('src/Old.svelte', code)
  const [old] = mod.components.values()
  assert.deepEqual([old.props.map((p) => [p.name, p.kind, p.optional, p.fallback]), old.takesChildren, old.takesClass], [[['title', 'text', false, null], ['count', 'number', true, 3]], true, false])
  assert.deepEqual(only(mod, 'button').dynamic, ['onClick', 'title'])
  assert.throws(() => apply(mod, { type: 'move', id: only(mod, 'button').id, place: { into: 'nowhere' } }))
})

test('известно, какому блоку компонент отдаёт всё, что ему сказано', () => {
  const mod = parseModule('src/Send.svelte', '<script>\n\tlet { label, ...rest } = $props();\n</script>\n\n{#if label}<Button size="lg" {...rest}>{label}</Button>{/if}\n')
  assert.equal([...mod.components.values()][0].hands, only(mod, 'Button').id)
})

test('текст пишется так, чтобы Svelte не принял его за код', () => {
  change('Hi &amp; bye', '&lt;b> &#123;x&#125; &amp; "q"', { type: 'text', id: 'h1', index: 0, value: '<b> {x} & "q"' })
  const [said] = findLiterals('src/lib/Page.svelte', PAGE, 'Nothing')
  assert.equal(writeLiteral(PAGE, said, 'No {thing}'), PAGE.replace('Nothing', 'No &#123;thing&#125;'))
  const code = '<script>\n  import Card from "./Card.svelte"\n</script>\n\n<Card title="Old words" note={\'Old words\'} />\n'
  const [title, note] = findLiterals('a.svelte', code, 'Old words')
  assert.equal(writeLiteral(code, title, 'New "words" {1}'), code.replace('"Old words"', '"New &quot;words&quot; &#123;1&#125;"'))
  assert.equal(writeLiteral(code, note, "It's {1}"), code.replace("'Old words'", "'It\\'s {1}'"))
})

test('стили на Sass и Less не мешают читать и менять разметку', () => {
  for (const [lang, styles] of [['scss', '$tone: red;\n  // заметка\n  p { @include soft; b { color: $tone } }'], ['sass', 'p\n  color: red'], ['less', '@tone: red;\n  p { .soft(); }']]) {
    const code = `<style lang="${lang}">\n  ${styles}\n</style>\n\n<main>\n  <p>Чай</p>\n</main>\n`
    const mod = parseModule('src/Tea.svelte', code)
    const p = [...mod.elements.values()].find((el) => el.tag === 'p')
    assert.equal(apply(mod, { type: 'class', target: p.id, changes: { '/p': 'p-4' } }), code.replace('<p>', '<p class="p-4">'))
  }
  assert.throws(() => parseModule('src/Tea.svelte', '<p>Чай</p>\n\n<style>\n  $tone: red;\n</style>\n'), /CSS/, 'без своего языка это ошибка в самом файле')
})

test('вид меняется в class, в условии внутри него и в class:имя', () => {
  change('"text-xl"', '"text-3xl"', { type: 'class', target: 'h1', changes: { '/fontSize': 'text-3xl' } })
  change('class:font-bold={on}', 'class:font-semibold={on}', { type: 'class', target: 'h1', picked: [0, 1], changes: { '/weight': 'font-semibold' } })
  change(`'px-1' : 'px-2'`, `'px-1' : 'px-3'`, { type: 'class', target: 'li', picked: [1], changes: { '/px': 'px-3' } })
  change('class={className}', "class={['mt-4', className]}", { type: 'class', target: 'div', changes: { '/mt': 'mt-4' } })
  change('<section>', '<section class="mt-4">', { type: 'class', target: 'section', changes: { '/mt': 'mt-4' } })
})

test('свойства получают имена и значения по правилам Svelte', () => {
  change('<Card title', '<Card isOpen title', { type: 'prop', id: 'Card', name: 'isOpen', value: true })
  change('<Card title', '<Card count={3} title', { type: 'prop', id: 'Card', name: 'count', value: 3 })
  change('title="A"', 'title="B &#123;1&#125;"', { type: 'prop', id: 'Card', name: 'title', value: 'B {1}' })
})

test('когда уходит одна из веток, условие остаётся верным', () => {
  assert.equal(edited(PAGE, { type: 'remove', id: 'Card' }), PAGE.replace('{#if on}\n\t\t<Card title="A">One</Card>\n\t{:else if size', '{#if size').replace("\timport Card from './Card.svelte';\n", ''))
  change("{:else if size === 'lg'}\n\t\t<p>Page {size}</p>\n\t", '', { type: 'remove', id: 'p' })
  const two = '{#if on}\n\t<i>1</i>\n{:else}\n\t<b>2</b>\n{/if}\n<p>3</p>\n'
  assert.equal(edited(two, { type: 'remove', id: 'i' }), '{#if !(on)}\n\t<b>2</b>\n{/if}\n<p>3</p>\n')
  assert.equal(edited(two, { type: 'remove', id: 'b' }), '{#if on}\n\t<i>1</i>\n{/if}\n<p>3</p>\n')
  assert.equal(edited('{#if on}\n\t<i>1</i>\n{/if}\n<p>3</p>\n', { type: 'remove', id: 'i' }), '<p>3</p>\n')
})

test('блоки без общего тега вокруг меняются местами друг с другом, а не с тем, что внутри первого', () => {
  for (const head of ['', '<script>\n  let a = 1\n</script>\n\n']) {
    const { elements } = parseModule('Page.svelte', `${head}<header><h1>A</h1><nav>B</nav></header>\n<main>C</main>\n`)
    const [header, h1, nav, main] = [...elements.values()]
    assert.deepEqual([header.list === main.list, h1.list === nav.list, header.list === h1.list], [true, true, false])
  }
})

test('блок Svelte переезжает, копируется и оборачивается', () => {
  change('\t\t\t<em>{label}</em>\n\t\t\t<i>second</i>', '\t\t\t<i>second</i>\n\t\t\t<em>{label}</em>', { type: 'move', id: 'em', place: { after: 'i' } })
  change('\t\t\t<i>second</i>\n', '\t\t\t<i>second</i>\n\t\t\t<i>second</i>\n', { type: 'duplicate', id: 'i' })
  change('\t<h1 class="text-xl" class:font-bold={on} class:italic={!on}>Hi &amp; bye</h1>', '\t<div class="flex gap-4">\n\t\t<h1 class="text-xl" class:font-bold={on} class:italic={!on}>Hi &amp; bye</h1>\n\t</div>', { type: 'wrap', id: 'h1', classes: 'flex gap-4' })
  assert.throws(() => edited(PAGE, { type: 'move', id: 'em', place: { after: 'h1' } }), /данные, которых здесь нет/)
})

test('новый блок приносит свой импорт в скрипт Svelte', () => {
  const block = { type: 'insert', code: '<Badge>\n  <b>New</b>\n</Badge>', needs: [{ component: 'Badge', imported: 'default', importPath: './Badge.svelte' }], place: { after: 'h1' } }
  assert.equal(edited(PAGE, block), PAGE.replace("\timport Card from './Card.svelte';", "\timport Badge from './Badge.svelte';\n\timport Card from './Card.svelte';").replace('Hi &amp; bye</h1>', 'Hi &amp; bye</h1>\n\t<Badge>\n\t  <b>New</b>\n\t</Badge>'))
  assert.equal(edited('<h1>Hi</h1>\n<p>1</p>\n', block), "<script>\n  import Badge from './Badge.svelte'\n</script>\n\n<h1>Hi</h1>\n<Badge>\n  <b>New</b>\n</Badge>\n<p>1</p>\n")
  assert.equal(edited('<script module>\n\texport const a = "1";\n</script>\n\n<h1>Hi</h1>\n<p>1</p>\n', { ...block, code: '<Badge />' }), '<script module>\n\texport const a = "1";\n</script>\n\n<script>\n\timport Badge from "./Badge.svelte";\n</script>\n\n<h1>Hi</h1>\n<Badge />\n<p>1</p>\n')
})

test('на странице метка компонента Svelte стоит вокруг него, а слова отделены от значений', () => {
  const mod = parseModule('src/lib/Page.svelte', PAGE)
  const { code } = preview(mod)
  assert.match(code, /<main data-tsv="src\/lib\/Page\.svelte:14:1"/)
  assert.ok(code.includes(`{@html '<!--tsv:src/lib/Page.svelte:18:3 Card-->'}<Card title="A">One</Card>{@html '<!--/tsv-->'}`))
  assert.ok(code.includes("Page {@html ''}{size}"))
  assert.ok(code.includes('<title>{title} | Shop</title>'))
  for (const generate of ['client', 'server']) compiler.compile(code, { filename: 'Page.svelte', generate, dev: true })
})

test('на странице старого Svelte за пустым значением в конце тега что-то стоит, иначе он его не найдёт', () => {
  const code = '<p>Всего: {total}</p>\n<p>\n  Всего: {total}\n  <!-- note -->\n</p>\n<p>{total} штук</p>\n<p>Всего {total} штук</p>\n<p>{total}</p>\n'
  const shown = () => preview(parseModule('src/lib/Page.svelte', code)).code.replace(/ data-tsv="[^"]*"/g, '')
  const parted = "<p>Всего: {@html ''}{total}</p>\n<p>\n  Всего: {@html ''}{total}\n  <!-- note -->\n</p>\n<p>{total}{@html ''} штук</p>\n<p>Всего {@html ''}{total}{@html ''} штук</p>\n<p>{total}</p>\n"
  assert.equal(shown(), parted)
  readWith({ ...compiler, VERSION: '5.2.12' })
  try {
    assert.equal(shown(), parted.replace(/(Всего: \{@html ''\}\{total\})/g, "$1{@html ''}"))
  } finally {
    readWith(compiler)
  }
})

test('первый скрипт файла такой же, как в остальных: на TypeScript, если они на нём', () => {
  const block = { type: 'insert', code: '<Badge />', needs: [{ component: 'Badge', imported: 'default', importPath: './Badge.svelte' }], place: { after: 'h1' }, typed: true }
  const PLAIN = '<h1>Hi</h1>\n<p>1</p>\n'
  assert.equal(edited(PLAIN, block), `<script lang="ts">\n  import Badge from './Badge.svelte'\n</script>\n\n${PLAIN.replace('<p>', '<Badge />\n<p>')}`)
  // It goes with the picture that it came for.
  const mod = parseModule('src/lib/Page.svelte', PLAIN)
  const picture = { type: 'insert', code: '<img src={tea} alt="" />', needs: [{ component: 'tea', imported: 'default', importPath: './tea.png' }], place: { after: only(mod, 'h1').id }, typed: true, uid: 'u1' }
  const { draft } = fold(mod, [picture])
  assert.match(output(mod, draft), /^<script lang="ts">\n  import tea from '\.\/tea\.png'\n<\/script>\n\n/)
  assert.equal(output(mod, play(draft, { type: 'remove', id: [...draft.elements].find(([, e]) => e.tag === 'img')[0], uid: 'u2' })), PLAIN)
})

test('разметка из JSX становится разметкой Svelte', () => {
  const { markup } = dialects.svelte
  assert.equal(markup('<label className="a" htmlFor="b" tabIndex={0}>{"{x}"} {/* note */}<Icon strokeWidth={2} size="1" {...rest} /></label>'), '<label class="a" for="b" tabindex={0}>&#123;x&#125; <!-- note --><Icon strokeWidth={2} size="1" {...rest} /></label>')
  assert.equal(markup('<svg strokeWidth="2" viewBox="0 0 1 1"><path strokeLinecap="round" d="M0 0" /></svg>'), '<svg stroke-width="2" viewBox="0 0 1 1"><path stroke-linecap="round" d="M0 0" /></svg>')
  assert.equal(markup("<img style={{ objectFit: 'cover', width: 40 }} src={src} />"), '<img style="object-fit: cover; width: 40px" {src} />')
})

test('файл Svelte сравнивается по блокам', () => {
  const kinds = (unit) => [unit.tag ?? unit.kind, ...unit.rows.filter((row) => row.kind === 'children').flatMap((row) => row.units.map(kinds))]
  const root = outline('src/lib/Page.svelte', PAGE)
  assert.ok(root)
  assert.ok(JSON.stringify(kinds(root)))
})

test('рамка, в которую SvelteKit ставит страницы, остаётся на месте', () => {
  const held = (file, inside) => [...parseModule(file, `<Top />\n<div><main>${inside}</main></div>`).elements.values()].filter((e) => e.pages).map((e) => e.tag).join(' ')
  assert.equal(held('src/routes/+layout.svelte', '{@render children()}'), 'div main')
  assert.equal(held('src/routes/+layout.svelte', '<slot />'), 'div main slot')
  assert.equal(held('src/lib/Card.svelte', '{@render children()}'), '')
})
