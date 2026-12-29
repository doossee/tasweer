import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as compiler from 'svelte/compiler'
import { keepModule, keepState, pageKeep } from '../src/keep.js'
import { parseModule } from '../src/parse.js'
import { preview } from '../src/draft.js'
import { readWith } from '../src/sveltefile.js'

readWith(compiler)

/** What a component with this script tells of itself: `{ name: may it be written }`, and which names are told from outside. */
function told(script, page = '<p>1</p>') {
  const mod = parseModule('src/lib/Page.svelte', `<script>\n${script}\n</script>\n\n${page}\n`)
  const { code } = preview(mod, null, (s) => keepState(s, mod))
  for (const generate of ['client', 'server']) compiler.compile(code, { filename: 'Page.svelte', generate, dev: true })
  const [, held] = code.match(/;tsvKeep\("src\/lib\/Page\.svelte", '\w{12}', \{ (.*) \}\);/) ?? []
  return held?.split(/, (?=\w+: \[)/).map((one) => one.match(/^(\w+): \[\(\) => \1, (null|\(tsvNext\) => \(\1 = tsvNext\)), (true|false)\]$/).slice(1).map((said) => (said.startsWith('(') ? 'write' : said))) ?? null
}

test('компонент рассказывает о том, что в нём может измениться', () => {
  assert.deepEqual(told(`let { open = $bindable(false), title, size = 3 } = $props()
  let count = $state(0)
  const list = $state([1, { a: 'b' }])
  let raw = $state.raw(null)
  let from = $state(title)
  let half = $derived(count * 2)
  let plain = 5
  let made = $state(() => 1)`), [['open', 'write', 'true'], ['count', 'write', 'false'], ['list', 'null', 'false'], ['raw', 'write', 'false'], ['from', 'write', 'true'], ['made', 'write', 'true']])
  assert.equal(told('let { title } = $props()\n  let plain = 5\n  let half = $derived(plain)'), null)
})

test('в старом виде Svelte меняться может любая переменная', () => {
  assert.deepEqual(told(`export let title = ''
  let isShown = false
  let node
  const fixed = 1
  $: half = title.length`), [['title', 'write', 'true'], ['isShown', 'write', 'false'], ['node', 'write', 'false']])
})

test('метка скрипта меняется вместе со скриптом и не зависит от разметки', () => {
  const mark = (code) => {
    const mod = parseModule('a.svelte', code)
    return preview(mod, null, (s) => keepState(s, mod)).code.match(/'(\w{12})'/)[1]
  }
  const page = (script, markup) => `<script>\n${script}\n</script>\n\n${markup}\n`
  const first = mark(page('let on = $state(false)', '<p>1</p>'))
  assert.equal(mark(page('let on = $state(false)', '<h1 class="a">2</h1>')), first)
  assert.notEqual(mark(page('let on = $state(true)', '<p>1</p>')), first)
})

/** A page that has nothing but what the keeper asks of it. */
function pageOf(t) {
  const listeners = {}
  const gone = []
  const fake = { scrollX: 0, scrollY: 0, placed: [], moving: [], scrolledTo: null }
  const globals = {
    document: { getAnimations: () => fake.moving, querySelectorAll: () => fake.placed },
    scrollTo: (to) => (fake.scrolledTo = to),
    Node: class {},
  }
  for (const [name, value] of Object.entries(globals)) {
    const had = Object.getOwnPropertyDescriptor(globalThis, name)
    globalThis[name] = value
    t.after(() => (had ? Object.defineProperty(globalThis, name, had) : delete globalThis[name]))
  }
  for (const name of ['scrollX', 'scrollY']) {
    Object.defineProperty(globalThis, name, { configurable: true, get: () => fake[name] })
    t.after(() => delete globalThis[name])
  }
  const keep = pageKeep({ onDestroy: (fn) => gone.push(fn), flushSync: () => {} }, { on: (name, fn) => (listeners[name] = fn) })
  /** One copy of a component, that has these values to begin with. */
  const born = (script, first, more = {}) => {
    const now = { ...first }
    keep('a.svelte', script, Object.fromEntries(Object.keys(first).map((name) => [name, [() => now[name], more.fixed?.includes(name) ? null : (next) => (now[name] = next), more.told?.includes(name) ?? false]])))
    return { now, die: gone.pop() }
  }
  return { fake, born, begin: () => listeners['vite:beforeUpdate'](), end: () => listeners['vite:afterUpdate']() }
}

test('новый экземпляр получает то, что было в старом', (t) => {
  const { born, begin, end } = pageOf(t)
  const [one, two] = [born('s1', { open: false, list: [1] }, { fixed: ['list'] }), born('s1', { open: false, list: [1] }, { fixed: ['list'] })]
  one.now.open = true
  one.now.list.push(2)
  begin()
  one.die()
  const [next] = [born('s1', { open: false, list: [1] }, { fixed: ['list'] })]
  const list = next.now.list
  two.die()
  const other = born('s1', { open: false, list: [1] }, { fixed: ['list'] })
  end()
  assert.deepEqual([next.now, other.now], [{ open: true, list: [1, 2] }, { open: false, list: [1] }])
  assert.equal(next.now.list, list, 'постоянный список остаётся тем же списком')
})

test('с другим скриптом и без правки ничего не переносится', (t) => {
  const { born, begin, end } = pageOf(t)
  const one = born('s1', { open: false })
  one.now.open = true
  begin()
  one.die()
  assert.equal(born('s2', { open: false }).now.open, false)
  end()
  const two = born('s1', { open: false })
  two.now.open = true
  // It has gone by itself, as when a page of the site is left.
  const [three] = [born('s1', { open: false })]
  assert.equal(three.now.open, false)
})

test('если снаружи теперь говорят другое, верным остаётся новое', (t) => {
  const { born, begin, end } = pageOf(t)
  const one = born('s1', { title: 'Чай', open: false }, { told: ['title'] })
  one.now.open = true
  begin()
  one.die()
  assert.deepEqual(born('s1', { title: 'Кофе', open: false }, { told: ['title'] }).now, { title: 'Кофе', open: true })
  end()
})

test('прокрутка, введённые слова и конец движения', (t) => {
  const { fake, begin, end } = pageOf(t)
  const dom = (id, more) => ({ getAttribute: () => id, localName: 'input', type: 'text', scrollTop: 0, scrollLeft: 0, value: '', defaultValue: '', ...more })
  fake.placed = [dom('a', { value: 'Мила' }), dom('b', { localName: 'ul', type: undefined, scrollTop: 40 }), dom('c', { type: 'checkbox', checked: true, defaultChecked: false }), dom('d', { localName: 'details', type: undefined, open: true }), dom('e', { type: 'password', value: '1', defaultValue: '1' })]
  fake.scrollY = 300
  const old = { finish: () => assert.fail('это движение шло и раньше') }
  fake.moving = [old]
  begin()
  fake.placed = [dom('a'), dom('b', { localName: 'ul', type: undefined }), dom('c', { type: 'checkbox', checked: false, defaultChecked: false }), dom('d', { localName: 'details', type: undefined, open: false }), dom('e')]
  fake.scrollY = 0
  const ended = []
  const moving = (name, endTime) => ({ effect: { getComputedTiming: () => ({ endTime }) }, finish: () => ended.push(name) })
  fake.moving = [old, moving('window', 200), moving('loader', Infinity)]
  end()
  assert.deepEqual(fake.placed.map(({ value, scrollTop, checked, open }) => [value, scrollTop, checked, open]), [['Мила', 0, undefined, undefined], ['', 40, undefined, undefined], ['', 0, true, undefined], ['', 0, undefined, true], ['', 0, undefined, undefined]])
  assert.deepEqual([fake.scrolledTo, ended], [{ left: 0, top: 300, behavior: 'instant' }, ['window']])
})

test('модуль для страницы ничего не берёт из файла', () => {
  assert.match(keepModule, /^import \{ flushSync, onDestroy \} from 'svelte'\nexport const keep = \(function pageKeep\(/)
  assert.doesNotThrow(() => compiler.compileModule(keepModule, { filename: 'keep.svelte.js' }))
})
