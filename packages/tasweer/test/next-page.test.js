import assert from 'node:assert/strict'
import { test } from 'node:test'
import vm from 'node:vm'
import { notePage } from '../src/apart.js'
import { pageScript } from '../src/next/page.js'

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms))

/** A page of a site with what stands before its own code, and both of its lines. */
function page({ appDir = true, parent } = {}) {
  const done = []
  const lines = []
  class Line extends EventTarget {
    static OPEN = 1
    readyState = 0
    sent = []
    constructor(url) {
      super()
      this.url = String(url)
      lines.push(this)
    }
    send(words) {
      this.sent.push(JSON.parse(words))
    }
    open() {
      this.readyState = 1
      this.onopen?.()
      this.dispatchEvent(new Event('open'))
    }
    say(data) {
      const event = new MessageEvent('message', { data: typeof data === 'string' ? data : JSON.stringify(data) })
      this.onmessage?.(event)
      this.dispatchEvent(event)
    }
  }
  const events = new EventTarget()
  const around = {
    addEventListener: events.addEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events),
    WebSocket: Line, URL, Event, MessageEvent, Promise, setTimeout, clearInterval, setInterval, console: { error: (...said) => done.push(['лог', ...said]) },
    performance: { timeOrigin: 10_000, now: () => 0 }, location: { href: 'http://localhost:3000/teas', protocol: 'http:', reload: () => done.push('загрузить заново') },
    document: { readyState: 'loading', body: { childElementCount: 1 }, getElementById: () => null }, sessionStorage: { getItem: () => null, removeItem() {} },
    PerformanceObserver: class { constructor(run) { around.seen = run } observe() {} },
    next: { appDir, router: { refresh: () => done.push('обновить') } },
  }
  around.window = around
  around.parent = parent ?? around
  vm.runInNewContext(pageScript('/shop/'), vm.createContext(around))
  return { around, done, lines, ours: () => lines.filter(({ url }) => url === 'ws://localhost:3000/shop/__tasweer/line'), stand: (root) => around.__REACT_DEVTOOLS_GLOBAL_HOOK__.onCommitFiberRoot(1, root ?? { containerInfo: around.document }) }
}
/** The line of Next and all that the page hears on it. */
const listen = ({ around }) => {
  const line = new around.WebSocket('ws://localhost:3000/_next/webpack-hmr')
  const heard = []
  line.addEventListener('message', ({ data }) => heard.push(data))
  return { line, heard }
}

test('страница узнаёт о том, что изменилось, пока она открывалась', async () => {
  const open = async (hash, options) => {
    const at = page(options)
    const [own] = at.ours()
    own.open()
    assert.deepEqual(own.sent, [{ event: 'here', data: { since: 10_000 } }])
    const { line, heard } = listen(at)
    const sync = { type: 'sync', hash, errors: [] }
    line.say(sync)
    await wait()
    // Until React has taken over the page it would not notice, and what Next lays over the page is not the page.
    at.stand({ containerInfo: {} })
    await wait()
    assert.deepEqual([heard.length, own.sent.length], [1, 1])
    at.stand(options?.appDir === false ? { containerInfo: { id: '__next' } } : undefined)
    await wait()
    assert.deepEqual(own.sent[1], { event: 'listening', data: { since: 10_000 } })
    assert.deepEqual(heard.slice(1).map((one) => JSON.parse(one)), hash ? [{ ...sync, type: 'built' }] : [], 'с webpack Next сам берёт код новее, если услышит, что тот готов')
    line.say(sync)
    await wait()
    assert.equal(own.sent.length, 2, 'это нужно один раз')
    return async (since) => {
      at.done.length = 0
      own.say({ event: 'moved', data: { at: 10_000 + since } })
      await wait()
      return at.done
    }
  }
  const [webpack, turbopack, pages] = [await open('a1'), await open(''), await open('a1', { appDir: false })]
  // What the server makes may be older than the change for a moment.
  for (const late of [webpack, turbopack]) assert.deepEqual([await late(-5000).then((all) => [...all]), await late(-500).then((all) => [...all])], [[], ['обновить']])
  assert.deepEqual(await webpack(300), ['обновить'])
  assert.deepEqual(await turbopack(300), ['загрузить заново'])
  assert.deepEqual([[...(await pages(-500))], [...(await pages(300))]], [[], ['загрузить заново']])
})

test('страница делает, что говорит редактор, но не под руками у того, кто на ней печатает', async () => {
  const at = page()
  const [own] = at.ours()
  own.open()
  const { line, heard } = listen(at)
  let finish
  at.around.tasweerTyping = at.around.tasweerTyped = new Promise((done) => (finish = done))
  own.say({ event: 'again' })
  line.say('первое')
  line.say('второе')
  await wait()
  assert.deepEqual([heard, at.done], [[], []])
  finish()
  at.around.tasweerTyped = undefined
  await wait()
  assert.deepEqual([heard, at.done], [['первое', 'второе'], ['обновить']])
  own.say({ event: 'reload' })
  own.say({ event: 'other' })
  await wait()
  assert.deepEqual(at.done, ['обновить', 'загрузить заново'])

  // The server has started anew.
  own.onclose()
  await wait(1050)
  const [, next] = at.ours()
  next.open()
  assert.equal(at.done.length, 3)
})

test('часть страницы, которая сломалась, видна редактору, пока её не соберут заново', async () => {
  const at = page()
  const told = []
  at.around.addEventListener('tasweer-fault', () => told.push(at.around.tasweerFault))
  at.around.console.error('%o\n\n%s', new Error('нет чая'), 'The above error occurred in the <Teas> component.')
  at.around.console.error('что-то ещё')
  assert.deepEqual([told, at.done.length], [['нет чая'], 2], 'и в журнале всё на месте')
  at.around.seen({ getEntries: () => [{ name: 'http://localhost:3000/teas?_rsc=1' }] })
  await wait(200)
  assert.deepEqual(told, ['нет чая', undefined])
})

test('страница вместо страницы говорит словами, а не кодом', () => {
  assert.match(notePage('Нет <чая>', 'a & b'), /<b>Нет &lt;чая&gt;<\/b><p>a &amp; b<\/p>/)
})
