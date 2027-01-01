// Части запуска Expo по отдельности: новости для страниц, классы Tailwind, то, что страница делает до приложения, и слова об ошибке.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import MagicString from 'magic-string'
import { mistakeIn } from '../src/child.js'
import { withContent, withSource } from '../src/expo/classes.js'
import { fillDocument } from '../src/expo/document.js'
import { HAS, named, tellAll } from '../src/expo/news.js'
import { pageScript, waitScript } from '../src/expo/page.js'
import { pagesIn } from '../src/expo/pages.js'
import { parseModule } from '../src/parse.js'
import { srcOf } from '../src/platforms/expo.js'
import { temp } from './site.js'

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms))

test('страницы приложения стоят по адресам, которые дают им папки', () => {
  const home = 'src/app'
  const files = ['index.tsx', '_layout.tsx', '(tabs)/_layout.tsx', '(tabs)/teas.tsx', '(tabs)/index.tsx', 'tea/[id].tsx', 'tea/[id].web.tsx', 'news/[...rest].tsx', '+not-found.tsx', '+html.tsx', 'hello+api.ts', 'phone.ios.tsx', 'about.js'].map((file) => `${home}/${file}`)
  const pages = pagesIn([...files, 'src/other.tsx'], home)
  assert.deepEqual(pages.map(({ path }) => path).toSorted(), ['/', '/about', '/news/:rest+', '/tea/:id', '/teas'])
  const pageAt = (at) => pages.find(({ path }) => path === at)
  assert.deepEqual(pageAt('/teas'), { path: '/teas', own: ['src/app/(tabs)/teas.tsx'], around: ['src/app/(tabs)/_layout.tsx', 'src/app/_layout.tsx'] })
  // Для браузера есть своя.
  assert.deepEqual(pageAt('/tea/:id').own, ['src/app/tea/[id].web.tsx'])
})

test('обёртка страниц, написанная до Expo 58, всё равно ставит на страницу вид и код приложения', () => {
  const root = temp('document')
  const router = path.join(root, 'node_modules/expo-router/package.json')
  fs.mkdirSync(path.dirname(router), { recursive: true })
  const shown = (version, code, file = 'app/+html.tsx') => {
    fs.writeFileSync(router, JSON.stringify({ name: 'expo-router', version }))
    const s = new MagicString(code)
    fillDocument(s, parseModule(file, code), root)
    return s.toString()
  }
  const html = (head, body, first = '') => `${first}import { ScrollViewStyleReset } from 'expo-router/html'

export default function Root({ children }) {
  return (
    <html lang="en">
      <head>
        <ScrollViewStyleReset />
      ${head}</head>
      <body>{children}${body}</body>
    </html>
  )
}
`
  const old = html('', '')
  assert.equal(shown('58.1.2', old), html('{useTasweerDocument().headNodes}', '{useTasweerDocument().bodyNodes}', "import { useServerDocumentContext as useTasweerDocument } from 'expo-router/html'; "))
  // Раньше их ставил сам Expo, а новая обёртка ставит их сама.
  assert.equal(shown('57.0.9', old), old)
  const own = html('{useServerDocumentContext().headNodes}', '{useServerDocumentContext().bodyNodes}', "import { useServerDocumentContext } from 'expo-router/html'\n")
  assert.equal(shown('58.1.2', own), own)
  // Других файлов это не касается.
  assert.equal(shown('58.1.2', old, 'app/index.tsx'), old)
})

test('код приложения может лежать и в "src", и прямо в проекте', () => {
  const withFiles = (...files) => { const root = temp('src'); for (const file of files) { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), '') } return srcOf(root) }
  assert.deepEqual([withFiles('App.tsx'), withFiles('app/index.tsx'), withFiles('src/app/index.tsx'), withFiles('src/App.tsx'), withFiles('src/app/index.tsx', 'components/card.tsx')], ['.', '.', 'src', 'src', '.'])
})

test('из всего, что написал Expo перед концом, остаются слова о последней ошибке', () => {
  const said = ['Starting Metro', '\x1b[31mError: Первая\x1b[39m', '    at a (b.js:1:2)', 'TypeError: Метро не знает такой настройки', 'Посмотрите metro.config.js', '    at Object.<anonymous> (/x/metro.config.js:3:7)', '    at Module._compile', '', 'Node.js v22']
  assert.equal(mistakeIn(said), 'Метро не знает такой настройки\nПосмотрите metro.config.js')
  assert.equal(mistakeIn(['Error: Без места в коде', 'и на две строки']), 'Без места в коде\nи на две строки')
  assert.equal(mistakeIn(['Logs', 'for your project']), '')
})

test('Tailwind видит и файл с классами черновиков, в какой бы версии он ни был', () => {
  class Scanner { constructor(how) { this.how = how } }
  const oxide = withSource({ Scanner, other: 1 }, '/app/.tasweer/styles/classes.txt')
  const own = { base: '/app', pattern: '**/*', negated: false }
  const scanner = new oxide.Scanner({ sources: [own] })
  assert.ok(scanner instanceof Scanner)
  assert.deepEqual(scanner.how.sources, [own, { base: '/app/.tasweer/styles', pattern: 'classes.txt', negated: false }])
  assert.deepEqual(new oxide.Scanner({}).how.sources.length, 1)
  assert.equal(oxide.other, 1)

  const settings = (content) => withContent({ loadConfig: (file) => ({ file, content, theme: {} }) }, '/classes.txt').loadConfig('tailwind.config.js')
  assert.deepEqual(settings(['./App.tsx']), { file: 'tailwind.config.js', content: { files: ['./App.tsx', '/classes.txt'] }, theme: {} })
  assert.deepEqual(settings({ relative: true, files: ['./App.tsx'] }).content, { relative: true, files: ['./App.tsx', '/classes.txt'] })
  assert.equal(settings(undefined).content, undefined)
})

test('в каждом процессе Expo файл с классами подставляется сам, а без него всё как было', () => {
  const root = temp('hook')
  const put = (name, text) => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), text) }
  put('node_modules/@tailwindcss/oxide/index.js', 'exports.Scanner = class { constructor({ sources = [] }) { this.sources = sources } }')
  put('node_modules/tailwindcss/lib/lib/load-config.js', "exports.loadConfig = () => ({ content: ['./App.tsx'] })")
  put('ask.js', "const { Scanner } = require('@tailwindcss/oxide')\nconst { loadConfig } = require('tailwindcss/lib/lib/load-config')\nconsole.log(JSON.stringify([new Scanner({}).sources.map(({ pattern }) => pattern), loadConfig().content, require('@tailwindcss/oxide') === require('@tailwindcss/oxide')]))")
  const ask = (settings) => JSON.parse(execFileSync(process.execPath, ['--require', fileURLToPath(new URL('../src/expo/hook.cjs', import.meta.url)), 'ask.js'], { cwd: root, env: { ...process.env, ...(settings && { TASWEER_SITE: JSON.stringify(settings) }) } }))
  assert.deepEqual(ask({ classFile: '/x/classes.txt' }), [['classes.txt'], { files: ['./App.tsx', '/x/classes.txt'] }, true])
  assert.deepEqual(ask({}), [[], ['./App.tsx'], true])
  assert.deepEqual(ask(null), [[], ['./App.tsx'], true])
})

/** So much of Metro as tells pages of changes: a bundle has a name that changes with it, and what has changed is handed out once. */
function metro() {
  const files = new Map([['a', 1], ['b', 1]])
  const changed = new Set()
  const graph = { dependencies: files }
  let count = 0
  const revisions = new Map([['graph', { id: 'r0', graphId: 'graph', graph }]])
  class Bundles {
    async getRevisionByGraphId(id) { return revisions.get(id) }
    async updateGraph(from) {
      const delta = { added: new Map(), modified: new Map([...changed].map((file) => [file, files.get(file)])), deleted: new Set() }
      changed.clear()
      const is = revisions.get(from.graphId)
      if (delta.modified.size) revisions.set(from.graphId, { ...is, id: `r${++count}` })
      await wait(1)
      return { revision: revisions.get(from.graphId), delta }
    }
  }
  class Server {
    _clientGroups = new Map()
    constructor(bundler) { this._bundler = bundler }
    async _registerEntryPoint(client, address) {
      const now = revisions.get('graph')
      // A page names the bundle that it has, and Metro knows no other than the last one.
      const group = this._clientGroups.get(now.id) ?? { clients: new Set(), revisionId: now.id, address }
      group.clients.add(client)
      client.revisionIds = [now.id]
      this._clientGroups.set(now.id, group)
      await this._handleFileChange(group, { isInitialUpdate: true })
    }
    async _handleFileChange(group) {
      const from = revisions.get('graph')
      const { revision, delta } = await this._bundler.updateGraph({ ...from, id: group.revisionId })
      this._clientGroups.delete(group.revisionId)
      this._clientGroups.set((group.revisionId = revision.id), group)
      const names = [...delta.added.keys(), ...delta.modified.keys()]
      if (names.length) for (const client of group.clients) client.heard.push(names.toSorted().join(''))
    }
    async onClientDisconnect(client) { for (const { clients } of this._clientGroups.values()) clients.delete(client) }
  }
  tellAll(Server, Bundles)
  const bundler = new Bundles()
  const server = new Server(bundler)
  return {
    server,
    change: (...names) => names.forEach((name) => changed.add(name)),
    /** Somebody loads the bundle, as a page does that opens. */
    load: async () => (await bundler.updateGraph(revisions.get('graph'))).revision.id,
    tell: () => Promise.all([...server._clientGroups.values()].map((group) => server._handleFileChange(group, { isInitialUpdate: false }))),
    async join(name) { const client = { heard: [] }; await server._registerEntryPoint(client, `http://localhost/index.bundle${name === undefined ? '' : HAS + name}`); return client },
  }
}

test('страница слышит обо всём, что изменилось с её загрузки, даже если новости забрал кто-то другой', async () => {
  const { server, change, load, tell, join } = metro()
  const first = await load()
  const one = await join(first)
  assert.deepEqual(one.heard, [])
  change('a')
  await tell()
  assert.deepEqual(one.heard, ['a'])
  // Другая страница открылась раньше, чем Metro рассказал о правке.
  change('b')
  const second = await load()
  await tell()
  assert.deepEqual(one.heard, ['a', 'b'])
  const two = await join(second)
  assert.deepEqual(two.heard, [])
  // Эта загрузилась давно, а на связь вышла только сейчас.
  const late = await join(first)
  assert.deepEqual(late.heard, ['ab'])
  await server.onClientDisconnect(one)
  change('a')
  await tell()
  // Они одна группа, и те, у кого это уже было, услышали об этом ещё раз. Страница от этого не меняется.
  assert.deepEqual([one.heard, two.heard, late.heard], [['a', 'b', 'ab'], ['ab', 'a'], ['ab', 'a']])
})

test('страница узнаёт имя того, что загрузила, из ответа', () => {
  assert.deepEqual(named({ 'x-metro-delta-id': 'r7', etag: '1' }), { 'x-metro-delta-id': 'r7', etag: '1', 'server-timing': 'tasweer;desc="r7"' })
  const plain = { etag: '1' }
  assert.equal(named(plain), plain)
})

/** A page of the app with what runs there before the app itself. `answers` are those that it gets one after another when it asks, and `told` is what Expo has put into the page about a mistake. */
function page({ at = 0, isMade = true, script = pageScript('/', at, isMade), resources = [], top = null, answers = [], told = null, isOlder = false, place = null } = {}) {
  const [done, lines, asked, faults, heard, notes] = [[], [], [], [], new Map(), []]
  class Line extends EventTarget {
    sent = []
    constructor(url) { super(); this.url = String(url); lines.push(this) }
    send(words) { this.sent.push(JSON.parse(words)) }
    say(data) { const event = new MessageEvent('message', { data: JSON.stringify(data) }); this.onmessage?.(event); this.dispatchEvent(event) }
  }
  const root = { ...(top && { '__reactContainer$x': { stateNode: { current: top } } }) }
  /** Before Expo 55 the text of it stands in a text. */
  const withWords = (words) => {
    const said = JSON.stringify({ logs: [{ message: { content: words } }] })
    const parts = { root: place, '_expo-static-error': words && { textContent: isOlder ? JSON.stringify(said) : said } }
    return { getElementById: (id) => parts[id] ?? null, body: { textContent: '' } }
  }
  /** As much of an element as a note needs: its parts are there as soon as somebody asks for them. */
  const element = () => {
    const parts = {}
    return { style: {}, parts, attachShadow: () => ({ querySelector: (name) => (parts[name] ??= { textContent: '' }) }) }
  }
  const around = {
    WebSocket: Line, URL, MessageEvent, Event, EventTarget, Promise, Proxy, Reflect, WeakMap, Map, Object, JSON, setTimeout, clearTimeout,
    addEventListener: (name, run) => heard.set(name, run), dispatchEvent: ({ type }) => type === 'tasweer-fault' && faults.push([around.tasweerFault, around.tasweerStale]),
    fetch: async (address, how) => { asked.push([address, how?.headers?.accept].filter(Boolean).join(' ')); const [status, text, type = 'application/json'] = answers.shift(); return { ok: status === 200, text: async () => text, headers: new Headers({ 'content-type': type }) } },
    DOMParser: class { parseFromString(text) { return withWords(text) } },
    location: { href: 'http://localhost:8081/teas', protocol: 'http:', reload: () => done.push('заново') },
    performance: { getEntriesByType: () => resources }, sessionStorage: { getItem: () => null, removeItem() {} },
    document: { ...withWords(told), adoptedStyleSheets: [], querySelectorAll: () => [root], createElement: element, body: { textContent: '', append: (note) => notes.push(note) } }, CSSStyleSheet: class { replaceSync(text) { this.text = text } },
    __EXPO_ROUTER_HYDRATE__: true,
  }
  around.window = around
  vm.runInNewContext(script, vm.createContext(around))
  const hot = () => { const line = new around.WebSocket('ws://localhost:8081/hot'); const heard = []; line.addEventListener('message', ({ data }) => heard.push(JSON.parse(data))); return { line, heard } }
  return { around, done, hot, own: () => lines.find(({ url }) => url.endsWith('/__tasweer/line')), root, asked, faults, notes, emit: (name, event = {}) => heard.get(name)(event) }
}

test('стили на странице известны по своему месту в коде', () => {
  const { around } = page()
  const look = around.__tasweerLook
  const [card, title, own] = [{ padding: 8 }, { fontSize: 18 }, { color: 'red' }]
  const sheet = { card, title }
  assert.equal(look('App.tsx#styles', sheet, true), sheet)
  assert.equal(look('App.tsx:3:5/style/0', own, false), own)
  assert.equal(look('App.tsx#gone', null, true), null)
  assert.deepEqual([look.of(card), look.of(title), look.of(own), look.of({ padding: 8 })], ['App.tsx#styles.card', 'App.tsx#styles.title', 'App.tsx:3:5/style/0', undefined])
  assert.equal(look.by('App.tsx#styles.card'), card)
  assert.match(around.document.adoptedStyleSheets[0].text, /__expo_fast_refresh/)
})

test('страница говорит Metro, что у неё загружено, а пакет, который уже есть, второй раз не запускает', () => {
  const bundle = 'http://localhost:8081/index.bundle?platform=web'
  const { around, hot } = page({ resources: [{ name: `${bundle}&x=1`, serverTiming: [{ name: 'tasweer', description: 'r3' }] }, { name: 'http://localhost:8081/other.js' }] })
  const { line, heard } = hot()
  line.send(JSON.stringify({ type: 'register-entrypoints', entryPoints: [bundle, 'http://localhost:8081/new.bundle'] }))
  line.send(JSON.stringify({ type: 'log', data: [] }))
  assert.deepEqual(line.sent, [{ type: 'register-entrypoints', entryPoints: [`${bundle}${HAS}r3`, `http://localhost:8081/new.bundle${HAS}`] }, { type: 'log', data: [] }])

  around.__r = { getModules: () => new Map([[1, {}], [2, { hasError: true }]]) }
  const added = (id, name) => ({ module: [id, ''], sourceURL: `http://localhost:8081/${name}` })
  line.say({ type: 'update', body: { added: [added(1, 'node_modules/a/index.js'), added(2, 'node_modules/b/index.js'), added(3, 'node_modules/c/index.js'), added(1, 'App.tsx')], modified: [], deleted: [] } })
  assert.deepEqual(heard.at(-1).body.added.map(({ sourceURL }) => sourceURL.replace('http://localhost:8081/', '')), ['node_modules/b/index.js', 'node_modules/c/index.js', 'App.tsx'])
})

test('страница, которую написал сервер, загружается заново, если правка пришла раньше, чем её принял React', async () => {
  const fresh = page({ at: 2, top: { memoizedState: { isDehydrated: true } } })
  const line = fresh.own()
  line.onopen()
  assert.deepEqual(line.sent, [{ event: 'changes' }])
  // Эти правки в ней уже есть.
  line.say({ event: 'changes', data: 2 })
  await wait(350)
  assert.deepEqual(fresh.done, [])
  line.say({ event: 'changes', data: 3 })
  line.say({ event: 'changes', data: 4 })
  await wait(350)
  assert.deepEqual(fresh.done, ['заново'])

  // Принятая React узнаёт о правках сама.
  const taken = page({ at: 0, top: { memoizedState: null, child: null } })
  taken.own().say({ event: 'changes', data: 1 })
  await wait(350)
  assert.deepEqual(taken.done, [])
  taken.own().say({ event: 'reload' })
  await wait()
  assert.deepEqual(taken.done, ['заново'])
})

test('приложение, которое ошибка убрала со страницы, возвращается после исправления', async () => {
  /** What Metro says of a change: that it begins, what there is of it, and that it is over. */
  const change = ({ line }, body = {}, between = () => {}) => {
    line.say({ type: 'update-start', body: {} })
    line.say({ type: 'update', body: { added: [], modified: [], deleted: [], ...body } })
    between()
    line.say({ type: 'update-done' })
  }
  const empty = { memoizedState: null, child: null }
  const gone = page({ top: empty })
  const hot = gone.hot()
  // Так Metro отвечает каждой странице, которая вышла на связь. Приложение, которое падает сразу, загружалось бы по кругу.
  change(hot, { isInitialUpdate: true })
  await wait(250)
  assert.deepEqual(gone.done, [])
  change(hot, { modified: [{ module: [7, '/* "added":[] */'] }] })
  await wait(250)
  assert.deepEqual(gone.done, ['заново'])
  // React вернул его сам.
  const back = page({ top: empty })
  change(back.hot(), { modified: [{ module: [7, ''] }] }, () => (back.root['__reactContainer$x'].stateNode.current = { child: {} }))
  await wait(250)
  assert.deepEqual(back.done, [])
})

test('страница об ошибке ждёт приложение и уступает ему место', async () => {
  const { own, done } = page({ script: waitScript('/') })
  own().onopen()
  own().say({ event: 'changes', data: 5 })
  assert.deepEqual(done, [])
  own().onopen()
  assert.deepEqual(done, ['заново'])
})

const BUNDLE = 'http://localhost:8081/index.ts.bundle?platform=web&dev=true'
const wrong = (message) => [500, JSON.stringify({ type: 'TransformError', message })]
const FRAME = '  8 |   </View>\n>  9 |   );\n    |    ^'

test('приложение, которое не собралось, говорит об этом на странице и возвращается само', async () => {
  const words = 'SyntaxError: /app/App.tsx: Unexpected token, expected "," (9:3)'
  const other = 'Unable to resolve module tea from /app/App.tsx: tea could not be found within the project'
  const { around, emit, own, asked, faults, notes, done } = page({ at: 2, answers: [wrong(`${words}\n\n\x1b[0m \x1b[90m 8 |\x1b[39m   </View>\n\x1b[31m\x1b[1m>\x1b[22m\x1b[39m\x1b[90m  9 |\x1b[39m   );\n \x1b[90m   |\x1b[39m    ^\x1b[0m`), wrong(other), wrong(other), [200, '']] })
  // Картинка или чужой скрипт тут ни при чём.
  emit('error', { target: { localName: 'img', src: 'http://localhost:8081/tea.png' } })
  emit('error', { target: { localName: 'script', src: 'https://maps.test/api.js' } })
  await wait()
  assert.deepEqual([asked, notes], [[], []])
  emit('error', { target: { localName: 'script', src: BUNDLE } })
  await wait()
  assert.deepEqual([asked, faults], [[BUNDLE], [[words, false]]])
  const [{ parts }] = notes
  assert.deepEqual([parts.p.textContent, parts.pre.textContent], [words, FRAME])
  around.__EXPO_ROUTER_HYDRATE__ = false

  // Исправлено одно, и видно другое.
  own().say({ event: 'moved' })
  await wait(350)
  assert.deepEqual([notes.length, parts.p.textContent, parts.pre.textContent, faults.at(-1), done], [1, other, '', [other, false], []])
  // Metro узнаёт о файле позже страницы.
  await wait(750)
  assert.deepEqual([asked.length, done], [3, []])
  // Так сервер отвечает, когда страница выходит на связь. Эта правка в ней уже есть.
  own().say({ event: 'changes', data: 2 })
  await wait(350)
  assert.equal(asked.length, 3)
  own().say({ event: 'changes', data: 3 })
  await wait(350)
  assert.deepEqual([asked.length, done], [4, ['заново']])
})

test('страница, на месте которой Expo показал ошибку, тоже возвращается сама', async () => {
  const words = 'SyntaxError: /app/index.tsx: Unexpected token (9:3)'
  const message = `${words}\n\n${FRAME}`
  const { emit, own, asked, faults, notes, done } = page({ isMade: false, told: message, answers: [[500, message, 'text/html'], [200, '']] })
  emit('DOMContentLoaded')
  assert.deepEqual(faults, [[words, false]])
  own().say({ event: 'moved' })
  await wait(350)
  assert.deepEqual([asked, done], [['http://localhost:8081/teas text/html'], []])
  await wait(750)
  // Своими словами Expo говорит сам.
  assert.deepEqual([notes, done], [[], ['заново']])
  // Ошибка стала другой, и страница должна о ней сказать.
  const next = page({ isMade: false, isOlder: true, told: message, answers: [[500, 'Другая ошибка', 'text/html']] })
  next.emit('DOMContentLoaded')
  assert.deepEqual(next.faults, [[words, false]])
  next.own().say({ event: 'moved' })
  await wait(350)
  assert.deepEqual(next.done, ['заново'])
  // Последние 54-е не могут прочесть то, что сами туда положили, и страница осталась бы белой.
  const places = [{ childElementCount: 0 }, { childElementCount: 1 }, { childElementCount: 0, shadowRoot: {} }].map((place) => page({ isMade: false, isOlder: true, told: message, place }))
  for (const { emit } of places) for (const name of ['DOMContentLoaded', 'load']) emit(name)
  await wait(350)
  assert.deepEqual(places.map(({ notes }) => notes.map(({ parts }) => [parts.p.textContent, parts.pre.textContent])), [[[words, FRAME]], [], []])
})

test('редактор узнаёт, что новый код не собрался, а на странице прежний', () => {
  const { hot, faults } = page()
  const { line } = hot()
  line.say({ type: 'error', body: { type: 'GraphNotFoundError', message: 'The graph was not found' } })
  line.say({ type: 'update', body: { added: [], modified: [], deleted: [] } })
  assert.deepEqual(faults, [], 'Metro запустился заново, и код тут ни при чём')
  line.say({ type: 'error', body: { type: 'TransformError', message: `SyntaxError: App.tsx (9:3)\n\n${FRAME}` } })
  line.say({ type: 'update-done', body: {} })
  assert.deepEqual(faults, [['SyntaxError: App.tsx (9:3)', true]])
  line.say({ type: 'update', body: { added: [], modified: [], deleted: [] } })
  assert.deepEqual(faults.at(-1), [undefined, false])
})

test('React помнит и те части страницы, которые сломались ещё до первой правки', () => {
  const { around } = page()
  const handlers = []
  const react = { setRefreshHandler: (handler) => handlers.push(handler) }
  const hook = around.__REACT_DEVTOOLS_GLOBAL_HOOK__
  assert.deepEqual([hook.inject(react), hook.inject({})], [0, 1])
  assert.deepEqual(handlers.map((handler) => handler('Card')), [undefined])
})
