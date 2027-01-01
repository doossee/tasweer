import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { dialects } from '../src/dialect.js'
import { fold, output, play, preview } from '../src/draft.js'
import { outline } from '../src/outline.js'
import { parseModule } from '../src/parse.js'
import { open } from './site.js'

const PAGE = `<script setup lang="ts">
import { ref } from 'vue'
import Card from './Card.vue'
const { size = 'sm' } = defineProps<{ title: string; size?: 'sm' | 'lg' }>()
const rows = ref([1])
const on = ref(false)
</script>

<template>
  <main class="p-4">
    <!-- Start -->
    <h1 class="text-xl" :class="{ 'font-bold': on, italic: !on }">Hi &amp; bye</h1>
    <Card v-if="on" title="A">One</Card>
    <p v-else>Page {{ size }}</p>
    <li v-for="(row, i) in rows" :key="i" :class="i ? 'px-1' : 'px-2'">{{ row }}</li>
    <my-box @click="on = !on; go()"><template #head="{ item }"><b>{{ item }}</b></template></my-box>
    <button
      type="button"
    >Go "now"</button>
  </main>
</template>

<style scoped>
main { color: red; }
</style>
`
const only = (mod, tag) => [...mod.elements.values()].find((e) => e.tag === tag)
/** The file after edits, and what a look at the code tells about it. `id` and the place are named by tags. */
function edited(code, ...edits) {
  const mod = parseModule('src/Page.vue', code)
  const id = (tag) => tag && only(mod, tag).id
  let { draft } = fold(mod, [])
  edits.forEach(({ place, ...edit }, i) => {
    const at = place && Object.fromEntries(Object.entries(place).map(([k, v]) => [k, id(v)]))
    draft = play(draft, { uid: `u${i}`, ...edit, ...(edit.id && { id: id(edit.id) }), ...(edit.target && { target: id(edit.target) }), ...(at && { place: at }) })
  })
  return output(mod, draft)
}
const change = (from, to, ...edits) => assert.equal(edited(PAGE, ...edits), PAGE.replace(from, () => to))

test('файл Vue читается так же, как файл React', () => {
  const mod = parseModule('src/Page.vue', PAGE)
  assert.deepEqual([...mod.elements.values()].map((e) => e.tag), ['main', 'h1', 'Card', 'p', 'li', 'MyBox', 'template', 'b', 'button'])
  const [page] = mod.components.values()
  assert.deepEqual([page.name, page.props.map((p) => [p.name, p.kind, p.optional, p.fallback])], ['Page', [['title', 'text', false, null], ['size', 'choice', true, 'sm']]])
  const li = only(mod, 'li')
  assert.deepEqual([li.loop, li.moves, only(mod, 'p').moves, only(mod, 'h1').texts], [true, false, true, [{ index: 0, value: 'Hi & bye' }]])
  // Every place is that of the file itself.
  for (const { node, tag } of mod.elements.values()) assert.match(PAGE.slice(node.start, node.end), new RegExp(`^<${tag === 'MyBox' ? 'my-box' : tag}[\\s>]`))
  assert.equal(edited(PAGE), PAGE)
})

test('текст пишется так, чтобы Vue не принял его за код', () => {
  change('Hi &amp; bye', "&lt;b> {{ '{{' }}x}} &amp; \"q\"", { type: 'text', id: 'h1', index: 0, value: '<b> {{x}} & "q"' })
})

test('вид меняется в class, а выбранный кодом в :class', () => {
  change('"text-xl"', '"text-3xl"', { type: 'class', target: 'h1', changes: { '/fontSize': 'text-3xl' } })
  change(`'px-1' : 'px-2'`, `'px-1' : 'px-3'`, { type: 'class', target: 'li', picked: [1], changes: { '/px': 'px-3' } })
})

test('свойства получают имена и значения по правилам Vue', () => {
  change('<Card v-if', '<Card is-open v-if', { type: 'prop', id: 'Card', name: 'isOpen', value: true })
  change('<Card v-if', '<Card :count="3" v-if', { type: 'prop', id: 'Card', name: 'count', value: 3 })
  change('title="A"', 'title="B"', { type: 'prop', id: 'Card', name: 'title', value: 'B' })
})

test('когда уходит одна из веток, условие остаётся верным', () => {
  const gone = edited(PAGE, { type: 'remove', id: 'Card' })
  assert.match(gone, /<p v-if="!\(on\)">Page/)
  // Its import has nothing to do any more.
  assert.doesNotMatch(gone, /Card/)
  change('    <p v-else>Page {{ size }}</p>\n', '', { type: 'remove', id: 'p' })
})

test('ветки оборачиваются вместе, а место для содержимого стоит на месте', () => {
  const wrapped = edited(PAGE, { type: 'wrap', id: 'p', classes: 'flex' })
  assert.match(wrapped, /<div class="flex">\n {6}<Card v-if="on" title="A">One<\/Card>\n {6}<p v-else>Page \{\{ size \}\}<\/p>\n {4}<\/div>/)
  for (const edit of [{ type: 'duplicate', id: 'template' }, { type: 'wrap', id: 'template', classes: 'flex' }, { type: 'move', id: 'template', place: { before: 'h1' } }]) assert.throws(() => edited(PAGE, edit), /место для содержимого/)
  assert.throws(() => edited(PAGE, { type: 'move', id: 'h1', place: { before: 'template' } }), /Рядом с местом/)
  assert.throws(() => edited('<template><Transition><p>Hi</p></Transition></template>', { type: 'duplicate', id: 'p' }), /только один блок/)
})

test('блок переезжает и копируется', () => {
  const moved = edited(PAGE, { type: 'move', id: 'button', place: { before: 'h1' } })
  assert.ok(moved.indexOf('<button') < moved.indexOf('<h1') && moved.indexOf('<!-- Start') < moved.indexOf('<h1'))
  assert.equal(edited(PAGE, { type: 'duplicate', id: 'button' }).match(/<button/g).length, 2)
})

test('новый блок приносит свой импорт, даже если скрипта ещё нет', () => {
  const badge = { type: 'insert', place: { into: 'main' }, code: '<Badge>x</Badge>', needs: [{ component: 'Badge', imported: 'default', importPath: '@/Badge.vue' }] }
  const made = edited(PAGE, badge)
  assert.match(made, /import Badge from '@\/Badge\.vue'/)
  assert.match(made, /<\/button>\n {4}<Badge>x<\/Badge>\n {2}<\/main>/)
  const bare = '<template>\n  <main>\n    <p>Hi</p>\n  </main>\n</template>\n'
  const grown = edited(bare, badge)
  assert.match(grown, /^<script setup>\nimport Badge from '@\/Badge\.vue'\n<\/script>\n\n<template>/)
  assert.equal(edited(bare, { type: 'text', id: 'p', index: 0, value: 'Bye' }), bare.replace('Hi', 'Bye'))
})

test('на странице у компонента своё имя метки, а слова отделены от значений', () => {
  const { code } = preview(parseModule('src/Page.vue', PAGE))
  assert.match(code, /<Card data-tsv-[0-9a-f]{10}="src\/Page\.vue:13:5" v-if/)
  assert.match(code, /<h1 data-tsv="src\/Page\.vue:12:5"/)
  assert.match(code, /Page <!---->\{\{ size \}\}/)
  assert.doesNotMatch(code, /<template [^#]*data-tsv/)
})

test('компонент с настройками вместо setup тоже понятен', () => {
  const mod = parseModule('src/Counter.vue', `<script>
export default {
  name: 'Counter',
  props: { label: { type: String, default: 'Clicks' }, big: Boolean },
}
</script>

<template><button>{{ label }}</button></template>
`)
  const [counter] = mod.components.values()
  assert.deepEqual([counter.name, counter.props.map((p) => [p.name, p.fallback])], ['Counter', [['label', 'Clicks'], ['big', null]]])
})

test('разметка из JSX становится разметкой Vue', () => {
  assert.equal(dialects.vue.markup('<label className="a" onClick={() => go("x")}><Tabs asChild defaultValue="q" n={3}>{"a < b"} {x}</Tabs></label>'),
    `<label class="a" @click="() => go('x')"><Tabs as-child default-value="q" :n="3">a &lt; b {{ x }}</Tabs></label>`)
})

test('чужие изменения файла Vue сливаются по блокам', () => {
  assert.ok(outline('src/Page.vue', PAGE).size > 0)
})

/** As much of the plugin of Vue as matters here: a component hands to its template what that uses, and says that only the template is another one, as far as its file tells. */
const vue = {
  name: 'vue',
  config: ({ root }) => ({ resolve: { alias: { '@': path.join(root, 'src') } } }),
  transform(code, id) {
    if (!id.split('?')[0].endsWith('.vue')) return
    const [template] = code.match(/<template>[^]*<\/template>/)
    const names = [...code.matchAll(/import (\w+) from/g)].map(([, name]) => name).filter((name) => template.includes(`<${name}`))
    return { code: `${code.match(/^import .+$/gm)?.join('\n') ?? ''}\nconst __returned__ = { ${names.join(', ')} }\nObject.defineProperty(__returned__, '__isScriptSetup', {})\nexport const _rerender_only = __VUE_ONLY__\nexport default __returned__`, map: null }
  },
}
const SAYS = '{ "type": "module", "dependencies": { "vue": "^3" } }'
const CARD = '<template>\n  <div class="rounded-xl border p-4"><slot /></div>\n</template>\n'

test('введённое на странице остаётся, только если у компонента Vue сменился один шаблон', async (t) => {
  const page = `<script setup lang="ts">
import Card from './ui/Card.vue'
</script>

<template>
  <main class="p-4">
    <h1>Чай</h1>
  </main>
</template>
`
  const site = await open('', { files: { 'package.json': SAYS, 'src/Page.vue': page, 'src/ui/Card.vue': CARD, 'src/ui/Badge.vue': CARD }, plugins: [vue] })
  t.after(() => site.close())
  /** What the module says to a page that asks for it at this moment. */
  const said = async (at = Date.now() - 1000) => {
    const code = await (await fetch(`${site.url}/src/Page.vue`)).text()
    return [...code.matchAll(/_rerender_only = ([^;\n]+)/g)].map(([, value]) => (value === '__VUE_ONLY__' ? value : String(new Function(`return ${value.replace('import.meta.url', JSON.stringify(`${site.url}/src/Page.vue?t=${at}`))}`)())))
  }
  const { elements } = await site.call('model')
  const id = Object.values(elements).find((e) => e.tag === 'h1').id
  const add = (name) => site.call('edit', { edit: { type: 'insert', componentKey: `src/ui/${name}.vue#${name}`, place: { after: id } } })
  // The file is not touched yet, so its own plugin knows best.
  assert.deepEqual(await said(), ['__VUE_ONLY__'])
  await site.call('edit', { edit: { type: 'text', id, index: 0, value: 'Свежий чай' } })
  // The page may ask twice for one and the same change.
  assert.deepEqual([await said(), await said()], [['true'], ['true']])
  // When a file that the script imports has changed after that, the page asks for the same code again, and what the script has made of the old one has to go.
  assert.deepEqual(await said(Date.now() + 1000), ['false'])
  // The import has been there, but the script has not given it to the template so far.
  await add('Card')
  assert.deepEqual(await said(), ['false'])
  await site.call('edit', { edit: { type: 'text', id, index: 0, value: 'Чай' } })
  assert.deepEqual(await said(), ['true'])
  await add('Badge')
  assert.deepEqual(await said(), ['false'])
  await site.call('undo', {})
  assert.deepEqual(await said(), ['false'])
})

test('компонент Vue создаётся заново, когда сменилось то, что взял его скрипт: данные или статья', async (t) => {
  const page = `<script setup lang="ts">
import Card from './ui/Card.vue'
import hours from './hours.json'
import text from './help.md?raw'
</script>

<template>
  <main class="p-4">
    <h1>Чай</h1>
    <p>{{ hours.days }}, {{ text }}</p>
    <Card />
  </main>
</template>
`
  const files = { 'package.json': SAYS, 'src/Page.vue': page, 'src/ui/Card.vue': CARD, 'src/hours.json': '{ "days": "Будни" }\n', 'src/help.md': 'Заварите чай.\n' }
  const site = await open('', { files, plugins: [vue] })
  t.after(() => site.close())
  const ask = async (file) => (await fetch(`${site.url}/src/${file}`)).text()
  // The page has all of them, so Vite knows who takes what.
  const load = async () => {
    const code = await ask('Page.vue')
    await Promise.all([ask('hours.json?import'), ask('help.md?import&raw'), ask('ui/Card.vue')])
    return [...code.matchAll(/_rerender_only = ([^;\n]+)/g)].map(([, value]) => (value === '__VUE_ONLY__' ? value : String(value.startsWith('!'))))
  }
  const edit = (given) => site.call('edit', { edit: given })
  const words = (value) => edit({ type: 'text', id: site.id('h1'), index: 0, value })
  assert.deepEqual(await load(), ['__VUE_ONLY__'])
  await words('Кофе')
  assert.deepEqual(await load(), ['true'], 'сменился только шаблон')
  await new Promise((done) => setTimeout(done, 1100))
  // Its own file is as it was, and still nothing that the script has made of the data is right any more.
  for (const [file, was, value] of [['src/hours.json', 'Будни', 'Выходные'], ['src/help.md', 'Заварите чай.', 'Заварите кофе.']]) {
    await edit({ type: 'literal', file, index: 0, was, value })
    assert.deepEqual(await load(), ['false'], value)
  }
  await words('Какао')
  assert.deepEqual(await load(), ['false'], 'страница могла ещё не взять новые данные')
  await new Promise((done) => setTimeout(done, 1100))
  await words('Чай')
  assert.deepEqual(await load(), ['true'], 'данные прежние')
})

test('рисунок становится иконкой из набора, а когда он виден, решает по-прежнему шаблон', () => {
  const code = PAGE.replace('<p v-else>', '<svg v-else class="size-4" viewBox="0 0 24 24"><path d="M5 5h5" /></svg>\n    <p>')
  const next = edited(code, { type: 'icon', id: 'svg', was: null, name: 'Leaf', source: 'lucide-vue-next', props: { size: 16 } })
  assert.match(next, /<Leaf :size="16" v-else class="size-4" \/>/)
  assert.match(next, /import \{ Leaf \} from 'lucide-vue-next'/)
})
