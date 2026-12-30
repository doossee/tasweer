// What a page of Astro does with a change, without a browser and without Astro.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { CustomEvent, DOMParser } from 'linkedom'
import { pageLater, pageMade } from '../src/astro/made.js'
import { bind, change, isWanting } from '../src/astro/patch.js'

const parsed = (body, head = '') => new DOMParser().parseFromString(`<!DOCTYPE html><html><head><title>Чай</title>${head}</head><body>${body}</body></html>`, 'text/html')
// What a browser has and this one has not.
globalThis.CustomEvent = CustomEvent
Object.getPrototypeOf(parsed('').body.style).constructor.prototype.getPropertyPriority ??= () => ''

const at = (line, column = 3) => `data-tsv="src/pages/index.astro:${line}:${column}"`
/** What a component has drawn stands between two comments. */
const drawn = (line, name, inside) => `<!--tsv:${encodeURIComponent(`src/pages/index.astro:${line}:3`)} ${name}-->${inside}<!--/tsv-->`
const island = (line, name, props = '{}', inside = `<b data-tsv="src/${name}.tsx:1:1">${name}</b>`) =>
  drawn(line, name, `<astro-island uid="u${line}" component-url="/src/${name}.tsx" component-export="${name}" client="load" props='${props}'>${inside}</astro-island>`)

/** What is on a page, whatever order the attributes have come in. */
const lookOf = (node) =>
  [...node.childNodes].map((one) => {
    if (one.nodeType !== 1) return one.nodeType === 8 ? `<!--${one.data}-->` : one.data
    const attributes = [...one.attributes].map(({ name, value }) => ` ${name}="${value}"`)
    return `<${one.localName}${attributes.sort().join('')}>${lookOf(one)}</${one.localName}>`
  }).join('')
const wanted = (text) => lookOf(parsed(text).body)

/**
 * Makes the page of one text into the page of another one.
 * @param {(page: Document) => void} [meddle] what scripts and people have done to the page in between
 * @returns {{ page: Document, is: string, kept: (number | null)[], told: Element[] }} `kept` tells for each block which one it has been, counted from 0
 */
function renewed(before, after, meddle = () => {}) {
  const [from, page, to] = [before, before, after].map((text) => parsed(text))
  const live = bind(from, page)
  const blocks = () => [...page.querySelectorAll('[data-tsv], astro-island')]
  const were = new Map(blocks().map((one, i) => [one, i]))
  meddle(page)
  const told = []
  change(from, to, live, { told })
  return { page, is: lookOf(page.body), kept: blocks().map((one) => were.get(one) ?? null), told }
}

test('страница становится такой, как новая, а блоки на ней остаются теми же', () => {
  const card = (line, words, more = '') => `<p ${at(line)}${more}>${words}</p>`
  for (const [before, after, kept] of [
    // Other words, another look, another attribute.
    [card(3, 'Чай') + card(4, 'Кофе'), card(3, 'Чай') + card(4, 'Какао', ' class="a" title="b"'), [0, 1]],
    // A new block, and everything after it stands a line lower.
    [card(3, 'Чай') + card(4, 'Кофе') + card(5, 'Сок'), card(3, 'Чай') + card(4, 'Вода') + card(5, 'Кофе') + card(6, 'Сок'), [0, null, 1, 2]],
    [card(3, 'Чай') + card(4, 'Кофе') + card(5, 'Сок'), card(3, 'Чай') + card(4, 'Сок'), [0, 2]],
    // The same block for each row of a list.
    [[1, 2, 3].map((n) => card(3, n)).join(''), [0, 1, 2, 3].map((n) => card(3, n)).join(''), [null, 0, 1, 2]],
    // A block goes into another one.
    [`<div ${at(3)}></div>${card(4, 'Чай')}`, `<div ${at(3)}>${card(4, 'Чай')}</div>`, [0, 1]],
    [drawn(3, 'Card', card(9, 'Чай')) + card(4, 'Кофе'), card(3, 'Кофе') + drawn(4, 'Card', card(9, 'Чай')), [1, 0]],
    // Another element in the same place.
    [`<h2 ${at(3)}>Чай</h2>`, `<h3 ${at(3)}>Чай</h3>`, [null]],
  ]) {
    const done = renewed(before, after)
    assert.deepEqual([done.is, done.kept], [wanted(after), kept])
  }
})

test('живые компоненты остаются на месте, когда выше них появляется новый блок', () => {
  const all = ['Vue', 'Svelte', 'React', 'Solid']
  const before = all.map((name, i) => island(10 + i, name) + `<p ${at(10 + i, 40)}>О ${name}</p>`).join('')
  const after = `<img ${at(10)}>` + all.map((name, i) => island(11 + i, name) + `<p ${at(11 + i, 40)}>${name === 'React' ? 'Про' : 'О'} ${name}</p>`).join('')
  const { is, kept, told } = renewed(before, after)
  assert.equal(is, wanted(after))
  assert.deepEqual(kept, [null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  assert.deepEqual(told, [])
})

test('живой компонент получает новые свойства сам, а вместо другого компонента встаёт новый', () => {
  const [before, after] = [island(3, 'Counter', '{"start":[0,1]}'), island(3, 'Counter', '{"start":[0,2]}')]
  // What the component has made of itself since then is its own.
  const { page, kept, told } = renewed(before, after, (page) => (page.querySelector('b').textContent = 'нажато 5'))
  const [own] = page.querySelectorAll('astro-island')
  assert.deepEqual([kept, told.length, told[0] === own], [[0, 1], 1, true])
  assert.deepEqual([own.getAttribute('props'), own.hasAttribute('ssr'), own.textContent], ['{"start":[0,2]}', true, 'нажато 5'])

  let isGone = false
  const other = renewed(before, island(3, 'Basket'), (page) => page.querySelector('astro-island').addEventListener('astro:unmount', () => (isGone = true)))
  assert.deepEqual([other.kept[0], other.is === wanted(island(3, 'Basket')), isGone], [null, true, true])
})

test('то, что сделали со страницей скрипты и люди, остаётся', () => {
  const { page, is } = renewed(
    `<div ${at(3)} class="menu wide" style="color: red">Меню</div><ul ${at(4)}><li ${at(5)}>Чай</li></ul><p ${at(6)}>Конец</p>`,
    `<div ${at(3)} class="menu tall" style="color: blue">Меню</div><ul ${at(4)}><li ${at(5)}>Чай</li><li ${at(6)}>Кофе</li></ul><p ${at(7)}>Совсем конец</p>`,
    (page) => {
      const menu = page.querySelector('div')
      menu.classList.add('open')
      menu.style.setProperty('height', '10px')
      const more = page.createElement('li')
      more.textContent = 'от скрипта'
      page.querySelector('ul').append(more)
      page.querySelector('p').remove()
    }
  )
  const menu = page.querySelector('div')
  assert.deepEqual([...menu.classList].sort(), ['menu', 'open', 'tall'])
  assert.deepEqual([menu.style.getPropertyValue('color'), menu.style.getPropertyValue('height')], ['blue', '10px'])
  assert.deepEqual([...page.querySelectorAll('li')].map((one) => one.textContent), ['Чай', 'Кофе', 'от скрипта'])
  // A script has taken it away.
  assert.equal(is.includes('онец'), false)
})

test('из любой страницы выходит любая другая', () => {
  let seed = 7
  const chance = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  const upTo = (n) => Math.floor(chance() * n)
  const one = (all) => all[upTo(all.length)]
  let line = 0
  const block = (depth) => {
    const kind = chance()
    if (kind < 0.3 || depth > 3) return { words: one(['Чай', 'Кофе', 'Сок', ' ']) }
    return { name: kind < 0.45 ? 'Card' : null, tag: one(['div', 'p', 'i']), line: ++line, look: one(['a', 'b', 'a b']), inside: row(depth + 1) }
  }
  const row = (depth) => Array.from({ length: upTo(4) }, () => block(depth))
  const textOf = (all) =>
    all.map(({ words, name, tag, line, look, inside }) => words ?? (name ? drawn(line, name, textOf(inside)) : `<${tag} ${at(line)} class="${look}">${textOf(inside)}</${tag}>`)).join('')
  const every = (all) => all.flatMap((it, i) => [{ it, all, i }, ...every(it.inside ?? [])])
  const alter = (all) => {
    const [found, what] = [every(all), chance()]
    if (!found.length) return void all.push(block(1))
    const { it, all: beside, i } = one(found)
    if (what < 0.25) beside.splice(i, 1)
    else if (what < 0.5) beside.splice(i, 0, block(2))
    else if (what < 0.65) beside.reverse()
    else if (what < 0.8) every(all).forEach(({ it }) => it.line && it.line++)
    else it.words ? (it.words = 'Вода') : (it.look = 'c')
  }
  for (let i = 0; i < 300; i++) {
    line = 0
    const all = row(0)
    const before = textOf(all)
    for (let n = 0; n <= upTo(3); n++) alter(all)
    const after = textOf(all)
    assert.equal(renewed(before, after).is, wanted(after), `${before}\n${after}`)
  }
})

test('скрипты, которых на странице ещё не было, заставляют открыть её заново', () => {
  const script = '<script type="module" src="/src/components/Tabs.astro?astro&type=script&index=0&lang.ts"></script>'
  const tabs = (tag = 'div') => `<${tag} data-tsv="src/components/Tabs.astro:3:1"></${tag}>`
  const asks = (body, { ran = [], pairs = new Map(), alive = [] } = {}) => {
    const to = parsed(body)
    return isWanting(to, pairs.size ? pairs : new Map([...to.querySelectorAll('script')].map((one) => [one, one])), new Set(ran), (name) => alive.includes(name))
  }
  const ran = ['/src/components/Tabs.astro?astro&type=script&index=0&lang.ts']
  assert.equal(asks('<p>Чай</p>'), false)
  assert.equal(asks('<script type="application/json">{}</script>'), false)
  assert.equal(asks(script), true)
  // It has run already, but it has not seen these tabs. An element with a mind of its own needs nobody.
  assert.equal(asks(script, { ran }), false)
  assert.equal(asks(script + tabs(), { ran }), true)
  assert.equal(asks(script + tabs('own-tabs'), { ran, alive: ['own-tabs'] }), false)
})

const until = async (isDone) => {
  for (let i = 0; i < 300 && !isDone(); i++) await new Promise((done) => setTimeout(done, 10))
}
/** Runs what stands in the page as text. */
const runIn = (names, text) => new Function(...Object.keys(names), text)(...Object.values(names))

const LATER = '<!--[if astro]>server-island-start<![endif]-->'
/** The way of Astro to put a part of a page that has come into its place. Gives what a page hears of it. */
function put(page, id, html) {
  const script = page.querySelector(`script[data-island-id="${id}"]`)
  const heard = []
  const take = (node) => {
    heard.push({ target: node.parentNode, addedNodes: [], removedNodes: [node], nextSibling: node.nextSibling })
    node.remove()
  }
  while (script.previousSibling && script.previousSibling.nodeType !== 8) take(script.previousSibling)
  if (script.previousSibling) take(script.previousSibling)
  const nodes = [...parsed(html).body.childNodes].map((one) => page.importNode(one, true))
  heard.push({ target: script.parentNode, addedNodes: nodes, removedNodes: [], nextSibling: script })
  script.before(...nodes)
  take(script)
  return heard
}
/** A page as a browser has it, with what stands in its head already at work. */
function opened(body, url = 'http://localhost:4321/tea') {
  const document = parsed(body)
  const heard = []
  class MutationObserver {
    observe() {}
    disconnect() {}
    takeRecords() {
      return heard.splice(0)
    }
  }
  const window = {}
  const location = { href: url, reload: () => (location.isAnew = true) }
  Object.defineProperties(document, { currentScript: { value: { remove() {} } }, implementation: { value: { createHTMLDocument: () => parsed('') } } })
  const names = { window, document, location, MutationObserver }
  runIn(names, `(${pageLater})()`)
  return {
    ...names,
    made: (number) => runIn(names, `(${pageMade})(${number})`),
    arrive(id, html) {
      heard.push(...put(document, id, html))
      window.tasweerLater.look()
    },
  }
}

test('то, что показано до прихода блока, уходит целиком, даже когда в нём есть компонент', () => {
  const waiting = `<h1>Чай</h1>${LATER}${drawn(4, 'Skeleton', '<p>Ждём</p><p>Ещё немного</p>')}<script data-island-id="1">1</script><p>Конец</p>`
  const { document, window, arrive } = opened(waiting)
  arrive(1, drawn(4, 'Slow', '<p>Для вас</p>'))
  assert.equal(lookOf(document.body), wanted(`<h1>Чай</h1>${drawn(4, 'Slow', '<p>Для вас</p>')}<p>Конец</p>`))
  // How it has come is remembered, whatever scripts do to it then.
  const { nodes, copies } = window.tasweerLater.came.get('1')
  document.querySelector('p').textContent = 'нажато'
  assert.deepEqual([nodes.length, copies[1].textContent], [3, 'Для вас'])
})

const PATCH = fs.readFileSync(new URL('../src/astro/patch.js', import.meta.url), 'utf8').replace(/^export /gm, '')
const PLACES = { news: 'news', here: 'here', texts: '/__tasweer/text/', told: 'x-state', ping: '/__tasweer/ping' }
/** A browser makes a page of any text. */
class Parser {
  parseFromString(text) {
    return text.startsWith('<!DOCTYPE') ? new DOMParser().parseFromString(text, 'text/html') : parsed(text)
  }
}
/** The page with the script that takes changes over. `answers` are texts by their addresses, and `tell` says that the server has something new. */
function alive(t, page, answers, asked = []) {
  t.mock.method(globalThis, 'fetch', async (address) => {
    asked.push(address)
    const text = answers[address]
    return new Response(text ?? '', { status: text === undefined ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
  })
  const heard = {}
  const { window, document, location } = page
  const names = { window, document, location, DOMParser: Parser, CustomEvent, addEventListener() {}, customElements: { get: () => undefined }, hot: { on: (name, hear) => (heard[name] = hear), send() {} } }
  runIn(names, `${PATCH}\nstart(hot, ${JSON.stringify(PLACES)})`)
  return { tell: () => heard.news(), asked }
}
const whole = (body) => `<!DOCTYPE html><html><head><title>Чай</title></head><body>${body}</body></html>`

test('блок, который приходит позже страницы, получает правку на месте', async (t) => {
  const script = '<script data-island-id="1">replaceServerIsland("1", await fetch("/_server-islands/Slow?p=1"))</script>'
  const text = (words) => `<h1 ${at(3)}>${words}</h1>${LATER}${drawn(4, 'Skeleton', '<p>Ждём</p>')}${script}`
  const slow = (words) => drawn(4, 'Slow', `<p data-tsv="src/Slow.astro:1:1">${words}</p>`)
  const page = opened(text('Чай'))
  page.made(1)
  page.arrive(1, slow('Для вас'))
  const [title, words] = ['h1', 'p'].map((tag) => page.document.querySelector(tag))
  const { tell } = alive(t, page, { '/__tasweer/text/?1': whole(text('Чай')), '/__tasweer/text/tea': whole(text('Кофе')), '/_server-islands/Slow?p=1': slow('Только для вас') })
  tell()
  await until(() => words.textContent === 'Только для вас')
  assert.equal(lookOf(page.document.body), wanted(`<h1 ${at(3)}>Кофе</h1>${slow('Только для вас')}`))
  assert.deepEqual([title.isConnected, words.isConnected, page.location.isAnew], [true, true, undefined])
})

test('пока блок в пути, на его месте стоит прежний, а остальное уже новое', async (t) => {
  const script = '<script data-island-id="1">replaceServerIsland("1", await fetch("/_server-islands/Slow?p=1"))</script>'
  const text = (words) => `<h1 ${at(3)}>${words}</h1>${LATER}<p>Ждём</p>${script}`
  const page = opened(text('Чай'))
  page.made(1)
  page.arrive(1, '<p>Для вас</p>')
  const { tell } = alive(t, page, { '/__tasweer/text/?1': whole(text('Чай')), '/__tasweer/text/tea': whole(text('Кофе')) })
  const quick = globalThis.fetch
  let come
  t.mock.method(globalThis, 'fetch', (address) => (address.startsWith('/_server') ? new Promise((done) => (come = () => done(new Response('<p>Новое</p>', { headers: { 'content-type': 'text/html' } })))) : quick(address)))
  const words = () => page.document.body.textContent
  tell()
  await until(() => words() === 'КофеДля вас')
  assert.equal(words(), 'КофеДля вас')
  come()
  await until(() => words() === 'КофеНовое')
  assert.equal(words(), 'КофеНовое')
})

test('страница без ответа открывается заново, чтобы сайт сам сказал, что не так', async (t) => {
  const page = opened(`<h1 ${at(3)}>Чай</h1>`)
  page.made(1)
  const { tell, asked } = alive(t, page, { '/__tasweer/text/?1': whole(`<h1 ${at(3)}>Чай</h1>`) })
  tell()
  await until(() => page.location.isAnew)
  assert.deepEqual([page.location.isAnew, asked.at(-1)], [true, '/__tasweer/ping'])
})
