// What is left of an app when it starts again in the same page. The page is made up as far as the script looks at it, and each code in it has an
// address, for the script tells by that who does something.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const HOME = 'http://localhost:5273'
const APP = `${HOME}/packages/shop/pages/home.dart.lib.js`
const code = fs.readFileSync(new URL('../src/flutter/app/starts.js', import.meta.url), 'utf8')

/** Opens the page and gives it, with what a test needs to see of it. */
function open() {
  const waiting = []
  class Media extends EventTarget {
    isOn = false
    play() { this.isOn = true }
    pause() { this.isOn = false; this.dispatchEvent(new Event('pause')) }
  }
  class Wire extends EventTarget {
    isOpen = true
    close() { this.isOpen = false; this.dispatchEvent(new Event('close')) }
  }
  class Asking extends EventTarget {
    isOver = false
    send() {}
    abort() { this.isOver = true; this.dispatchEvent(new Event('loadend')) }
  }
  class Canvas extends EventTarget {
    getContext(kind) { return (this.context ??= { kind, isLost: false, getExtension: () => ({ loseContext: () => { this.context.isLost = true; this.dispatchEvent(new Event('webglcontextlost')) } }) }) }
  }
  const element = (localName) => ({ localName, remove() { page.document.body.children.splice(page.document.body.children.indexOf(this), 1) } })
  const libraries = () => ({ 'dart:js_util': { _callDartFunctionFast1: (run, told) => run(told), other: () => 'other' }, 'dart:_runtime': { dcall: (run, told) => run(...told) } })
  const page = Object.assign(new EventTarget(), {
    HTMLMediaElement: Media, WebSocket: Wire, XMLHttpRequest: Asking, HTMLCanvasElement: class extends Canvas {}, OffscreenCanvas: class extends Canvas {}, asked: [], AbortController, AbortSignal, URL, Map, performance: { now: () => performance.now() },
    fetch: async (what, how) => page.asked.push({ what, signal: how?.signal }), requestIdleCallback: (run) => waiting.push(run), navigator: {}, screen: {},
    document: Object.assign(new EventTarget(), { currentScript: { src: `${HOME}/__tasweer/flutter/starts.js` }, body: { children: [] } }),
    dartDevEmbedder: { hotRestartGeneration: 0, all: libraries(), importLibrary: (name) => page.dartDevEmbedder.all[name] ?? assert.fail(name) },
  })
  page.window = page
  vm.createContext(page)
  const by = (address, text) => vm.runInContext(text, page, { filename: address })
  by(`${HOME}/__tasweer/flutter/starts.js`, code)
  return Object.assign(page, {
    by, element,
    /** The app comes up: the first time, or once more. */
    comes(isAgain = true) {
      if (isAgain) {
        page.tasweerStarts.look()
        Object.assign(page.dartDevEmbedder, { hotRestartGeneration: page.dartDevEmbedder.hotRestartGeneration + 1, all: libraries() })
      }
      page.tasweerStarts.leave()
    },
    rests: () => { while (waiting.length) waiting.shift()({ timeRemaining: () => 50 }) },
  })
}
/** Such as Dart gives to the browser. */
const dart = (run) => Object.assign(run, { [Symbol('_functionToJS')]: true })

test('прежний запуск приложения больше ничего не слышит', () => {
  const page = open()
  page.comes(false)
  const heard = []
  const answers = (who) => {
    const [util, core] = [page.dartDevEmbedder.importLibrary('dart:js_util'), page.dartDevEmbedder.importLibrary('dart:_runtime')]
    return [(told) => util._callDartFunctionFast1((one) => heard.push(`${who} ${one}`), told), (told) => core.dcall((one) => heard.push(`${who} ${one}`), [told]), () => util.other()]
  }
  const [first, old, plain] = answers('первый')
  first('ответ')
  old('кадр')
  assert.deepEqual(heard.splice(0), ['первый ответ', 'первый кадр'])

  // From the moment that the new code is there, and not only once the app has come up with it.
  page.tasweerStarts.look()
  first('ещё здесь')
  Object.assign(page.dartDevEmbedder, { hotRestartGeneration: 1, all: open().dartDevEmbedder.all })
  first('поздний ответ')
  old('поздний кадр')
  page.tasweerStarts.leave()
  first('совсем поздний ответ')
  assert.deepEqual([heard.splice(0), plain()], [['первый ещё здесь'], 'other'])

  const [second] = answers('второй')
  second('ответ')
  // One that is asked to start again before it has come up hears nothing later either.
  page.tasweerStarts.look()
  Object.assign(page.dartDevEmbedder, { hotRestartGeneration: 2, all: open().dartDevEmbedder.all })
  const [third] = answers('третий')
  page.tasweerStarts.look()
  Object.assign(page.dartDevEmbedder, { hotRestartGeneration: 3, all: open().dartDevEmbedder.all })
  for (const one of [second, third]) one('поздний ответ')
  assert.deepEqual(heard, ['второй ответ'])
})

test('соединения, запросы и звук прежнего запуска закрываются, а чужие остаются', async () => {
  const page = open()
  page.comes(false)
  const opened = (address) => {
    page.by(address, `(() => {
      const [wire, asking, sound] = [new WebSocket('/news'), new XMLHttpRequest(), new HTMLMediaElement()]
      asking.send()
      sound.play()
      fetch('/picture')
      window.opened = { wire, asking, sound }
    })()`)
    return { ...page.opened, asked: page.asked.at(-1) }
  }
  const said = ({ wire, asking, sound, asked }) => [wire.isOpen, !asking.isOver, sound.isOn, !asked.signal?.aborted]
  const own = opened(APP)
  const tool = opened(`${HOME}/dwds/src/injected/client.js`)
  const other = opened('https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js')
  assert.deepEqual([own, tool, other].map(said), Array(3).fill([true, true, true, true]))

  page.comes()
  assert.deepEqual([own, tool, other].map(said), [[false, false, false, false], [true, true, true, true], [true, true, true, true]])

  // What the app gives up by itself it does not have to give up again, and a request may have an end of its own.
  const [next, control] = [opened(APP), new AbortController()]
  Object.assign(page, { control })
  page.by(APP, "fetch('/other', { signal: control.signal })")
  const { signal } = page.asked.at(-1)
  assert.equal(signal.aborted, false)
  control.abort()
  assert.deepEqual([signal.aborted, next.asked.signal.aborted], [true, false])
  let ends = 0
  next.wire.close()
  next.wire.addEventListener('close', () => ends++)
  page.comes()
  assert.deepEqual([said(next), ends], [[false, false, false, false], 0])
})

test('прежний запуск не держит ни экран, ни слушателей, ни имена, которые дал вещам браузера', () => {
  const page = open()
  page.comes(false)
  const drawing = (address) => (page.by(address, "window.canvas = new HTMLCanvasElement(); canvas.getContext('webgl2')"), page.canvas)
  const [engine, map] = [drawing(`${HOME}/canvaskit/canvaskit.js`), drawing('https://maps.googleapis.com/maps/api/js')]
  const heard = []
  engine.addEventListener('webglcontextlost', dart(() => heard.push('потеря')))
  page.document.addEventListener('click', dart(() => heard.push('прежний')))
  page.document.addEventListener('click', () => heard.push('чужой'))
  const gone = dart(() => heard.push('снятый'))
  page.document.addEventListener('click', gone)
  page.document.removeEventListener('click', gone)
  // A thing of the browser with names of Dart, and one of a library that has never heard of Dart.
  const [kept, was] = [Symbol('_own'), ['dartx.toString', 'sigMethod', '_children', '_children'].map((name) => Symbol(name))]
  page.Thing = class {}
  page.Foreign = class {}
  for (const name of was) page.Thing.prototype[name] = 'прежний'
  page.Foreign.prototype[kept] = 'чужое'
  page.document.body.children.push(page.element('flt-semantics-placeholder'), page.element('div'))

  page.tasweerStarts.look()
  page.dartDevEmbedder.hotRestartGeneration = 1
  const is = Symbol('sigMethod')
  page.Thing.prototype[is] = 'новый'
  page.tasweerStarts.leave()
  assert.deepEqual([engine.context.isLost, map.context.isLost, heard], [true, false, []])
  page.document.dispatchEvent(new Event('click'))
  assert.deepEqual(heard, ['чужой'])
  page.rests()
  assert.deepEqual(Object.getOwnPropertySymbols(page.Thing.prototype), [is])
  assert.deepEqual(Object.getOwnPropertySymbols(page.Foreign.prototype), [kept])
  assert.deepEqual(page.document.body.children.map(({ localName }) => localName), ['div'])

  // A page that is never at rest has the names until the next start.
  page.tasweerStarts.look()
  page.dartDevEmbedder.hotRestartGeneration = 2
  page.tasweerStarts.leave()
  assert.deepEqual(Object.getOwnPropertySymbols(page.Thing.prototype), [is])
  page.tasweerStarts.look()
  assert.deepEqual(Object.getOwnPropertySymbols(page.Thing.prototype), [])
})

test('страница, в которой прежние запуски заняли слишком много памяти, знает об этом', () => {
  const page = open()
  assert.equal(page.tasweerStarts.isFull, false)
  page.flutterCanvasKit = { HEAPU8: { length: 200 * 2 ** 20 } }
  assert.equal(page.tasweerStarts.isFull, false)
  page.flutterCanvasKit = { HEAPU8: { length: 1100 * 2 ** 20 } }
  assert.equal(page.tasweerStarts.isFull, true)
})
