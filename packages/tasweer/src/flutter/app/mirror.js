// Runs in the page of a Flutter app that is open in Tasweer. Flutter paints on one canvas, and this keeps an element over it for each
// widget of the project: in the same place, with the same words and look, and out of sight. The editor works with those as with any other page.
(() => {
  const APART = 'http://www.w3.org/2000/svg'
  const root = document.createElement('div')
  root.id = 'tasweer-mirror'
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`
    #tasweer-mirror { position: fixed; inset: 0; opacity: 0; pointer-events: none; overflow: hidden; z-index: 2147483000 }
    html:has(#tasweer-quiet) #tasweer-mirror { pointer-events: auto }
    :where(#tasweer-mirror *) { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0 solid transparent; min-width: 0; min-height: 0; scrollbar-width: none; font-family: Roboto, sans-serif }
    :where(#tasweer-mirror .tasweer-end) { width: 1px; height: 1px }
    #tasweer-mirror :popover-open { position: fixed; right: auto; bottom: auto; width: max-content; height: auto; overflow: visible; background: none; color: transparent }
    #tasweer-mirror :popover-open * { position: static; font-family: inherit }
    #tasweer-mirror :popover-open ::selection { color: transparent; background: rgb(64 132 255 / 0.35) }
    #tasweer-mirror :popover-open [data-code] { background: rgb(128 128 128 / 0.3) !important }
  `)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  // All elements here are put in their places by hand, so how a widget stands is told apart. What is in it has a place of its own.
  CSS.registerProperty({ name: '--tasweer-place', syntax: '*', inherits: false })

  /** The numbers of the code, and where its widgets were then. */
  const versions = new Map()
  const MANY = 200
  /** The elements by the keys of what they stand for. */
  const known = new Map()
  const oneOf = (dom) => [...known.values()].find((one) => one.dom === dom)
  let last = ['[]', 0]
  let app = null
  /** The page has been told to scroll by the app, so the app is not told in return. */
  const quiet = new WeakSet()

  /** `12 pages/home.dart:4:7 Text` → what the project knows of the widget that is made there. */
  const widgetAt = (made) => {
    const [, version, file, place, name] = made.match(/^(\d+) (.+?\.dart):(\d+:\d+) (\S+)/) ?? []
    // What has not changed for that long is still at the place where it was.
    const found = (versions.get(Number(version)) ?? versions.values().next().value)?.[file]?.get(place)
    // Something that was kept from an older code may point at another widget by now.
    return found && found.tag.split('.')[0] === name.replace(/<.*/, '') ? { ...found, file, from: Number(version) } : null
  }
  const byId = new WeakMap()
  /** The same widget in the code that runs now. */
  const nowOf = ({ id, file }) => {
    const places = versions.get(last[1])?.[file]
    if (!places) return null
    if (!byId.has(places)) byId.set(places, new Map([...places.values()].map((one) => [one.id, one])))
    return byId.get(places).get(id) ?? null
  }

  const make = ({ key, kind }) => {
    const dom = kind === 'svg' ? document.createElementNS(APART, 'svg') : document.createElement(kind)
    const index = sheet.insertRule(`.tw${key} {}`, sheet.cssRules.length)
    const one = { key, kind, dom, rule: sheet.cssRules[index], css: '', words: null, version: 0, end: null }
    dom.classList.add(`tw${key}`)
    known.set(key, one)
    return one
  }
  const drop = (one) => {
    known.delete(one.key)
    const index = [...sheet.cssRules].indexOf(one.rule)
    if (index >= 0) sheet.deleteRule(index)
    one.dom.remove()
  }

  /** Words that the code writes out and those that it puts in are apart, as they are on any other page. */
  const partsOf = (text, said) => {
    const escaped = said.map((words) => (words === null ? '([\\s\\S]*?)' : `(${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`))
    return text.match(new RegExp(`^${escaped.join('')}$`))?.slice(1) ?? null
  }
  /** A menu that is open was made once, and the app does not go through its code again. What it would say by now, or null when it says that already. */
  const saidNow = (text, widget) => {
    const now = widget?.said && widget.from < last[1] ? nowOf(widget) : null
    if (!now?.said || String(now.said) === String(widget.said)) return null
    const values = partsOf(text, widget.said)?.filter((_, i) => widget.said[i] === null)
    const isSame = values?.length === now.said.filter((words) => words === null).length
    return isSame ? now.said.map((words) => words ?? values.shift()).join('') : null
  }
  /** `words` are those that the app shows for a paragraph instead of its `own`. Those that have been written by hand wait for the next code. */
  const read = (one, { text, made }, widget, isNew) => {
    const isSame = one.made === made.at(-1)
    one.made = made.at(-1)
    if (!one.isWaiting || isNew) {
      one.isWaiting = false
      if (one.words === null) one.own = text
      const words = isSame ? saidNow(one.own, widget) : null
      if (words !== one.words) app?.say(one.key, (one.words = words))
    }
    write(one, one.words ?? text, (one.words === null ? widget : nowOf(widget ?? {}))?.said)
  }
  const write = (one, text, said) => {
    const pieces = (said?.length > 1 && partsOf(text, said)?.filter(Boolean)) || (text ? [text] : [])
    const now = [...one.dom.childNodes].filter((n) => n.nodeType === 3)
    if (now.length === pieces.length && now.every((n, i) => n.nodeValue === pieces[i])) return
    for (const n of now) n.remove()
    one.dom.prepend(...pieces.map((words) => document.createTextNode(words)))
  }

  const n = (value) => `${Math.round(value * 100) / 100}px`
  const NONE = [0, 0, 0, 0]
  /** What is tried on there, or what there is. */
  const triedOn = (one, name, otherwise) => (one.worn ? (JSON.parse(one.worn)[name] ?? otherwise) : otherwise)
  /**
   * Where an element is and how large. While a size is tried on, the element keeps the one of the code under it: that is how the editor
   * knows whether the code has it already. What the app has really made of it may be less, and then it is only seen smaller.
   */
  function standing(one, box, holder) {
    const { x, y, width, height, margin, fixed } = box
    const [up, , , left] = margin ?? NONE
    const still = one.still ?? box
    const [w, h] = ['width', 'height'].map((name) => triedOn(one, name, null))
    const shrunk = [w && Math.abs(w - width) > 1 ? width / w : 1, h && Math.abs(h - height) > 1 ? height / h : 1]
    return [
      `left:${n(x - holder.x + holder.left - triedOn(one, 'margin-left', left))}`, `top:${n(y - holder.y + holder.top - triedOn(one, 'margin-top', up))}`,
      `width:${n(w === null ? width : still.width)}${fixed & 1 ? ' !important' : ''}`, `height:${n(h === null ? height : still.height)}${fixed & 2 ? ' !important' : ''}`,
      ...(margin ? [`margin:${margin.map(n).join(' ')}`] : []), ...(shrunk.some((by) => by !== 1) ? [`transform:scale(${shrunk})`, 'transform-origin:0 0'] : []),
      ...(box.scroll ? ['overflow:auto'] : []), box.css,
    ].join(';')
  }
  let moves = 0
  function show(json, version) {
    const isNew = version !== last[1]
    last = [json, version]
    const boxes = JSON.parse(json).map(([key, parent, kind, [x, y, width, height], made, css, text, scroll, margin, fixed]) => ({ key, parent, kind, x, y, width, height, made, css, text, scroll, margin, fixed }))
    let hasMoved = false
    const seen = new Set()
    const places = new Map([[0, { x: 0, y: 0, left: 0, top: 0, dom: root }]])
    const after = new Map()
    for (const box of boxes) {
      let one = known.get(box.key)
      if (one && one.kind !== box.kind) drop(one), (one = null)
      one ??= make(box)
      seen.add(box.key)
      const { dom } = one
      const holder = places.get(box.parent) ?? places.get(0)
      const [left, top] = box.scroll ? box.scroll : [0, 0]
      places.set(box.key, { x: box.x, y: box.y, left, top, dom })
      // The order of the page is the order in which things are painted.
      const before = after.get(holder.dom)
      const next = before ? before.nextSibling : [...holder.dom.childNodes].find((node) => node.nodeType === 1) ?? null
      if (dom.parentNode !== holder.dom || (before ? dom.previousSibling !== before : dom !== next)) holder.dom.insertBefore(dom, next)
      after.set(holder.dom, dom)
      if (typed?.one === one) {
        typed.box = box
        lay()
        continue
      }
      // The code is another one, and nothing is tried on over it yet.
      if (isNew || !one.worn) one.still = { width: box.width, height: box.height }
      const css = standing(one, box, holder)
      if (one.css !== css) {
        hasMoved = true
        // How a thing looks is told apart from where it is: the editor waits for the first.
        const look = `${box.css};${box.margin}`
        one.rule.style.cssText = css
        if (one.look !== undefined && one.look !== look) dom.setAttribute('class', `tw${box.key} v${++one.version}`)
        Object.assign(one, { css, look })
      }
      const widgets = box.made.map(widgetAt).filter(Boolean)
      dom.tasweer = widgets.map(({ id }) => id)
      const said = dom.tasweer.join(' ')
      if (dom.getAttribute('data-tsv') !== said) said ? dom.setAttribute('data-tsv', said) : dom.removeAttribute('data-tsv')
      if (box.text !== null) read(one, box, widgets.at(-1), isNew)
      if (box.scroll) {
        const [x, y, right, bottom] = box.scroll
        one.end ??= Object.assign(document.createElement('div'), { className: 'tasweer-end' })
        if (one.end.parentNode !== dom) dom.append(one.end)
        one.end.style.cssText = `left:${n(right + box.width - 1)};top:${n(bottom + box.height - 1)}`
        if (Math.abs(dom.scrollLeft - x) > 0.5 || Math.abs(dom.scrollTop - y) > 0.5) {
          quiet.add(dom)
          dom.scrollTo({ left: x, top: y, behavior: 'instant' })
        }
      } else if (one.end) one.end = void one.end.remove()
    }
    for (const one of [...known.values()]) if (!seen.has(one.key)) drop(one)
    if (!root.isConnected) document.body?.append(root)
    // Rules change without a sign, and the editor follows those of the style.
    if (hasMoved) root.style.setProperty('--moved', ++moves)
    if (!isNew) return
    clearTimeout(said)
    // What is tried on goes over the new code too, until the editor takes it off.
    for (const one of known.values()) if (one.worn) wear(one, true)
  }

  root.addEventListener('scroll', ({ target }) => {
    if (quiet.delete(target)) return
    const one = oneOf(target)
    if (one) app?.scroll(one.key, target.scrollLeft, target.scrollTop)
  }, true)

  // What presses something here means the app.
  const PRESS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']
  const press = (type, { clientX, clientY, pointerId = 1, pointerType = 'mouse', isPrimary = true, buttons = 0 }) =>
    document.querySelector('flutter-view')?.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX, clientY, pointerId, pointerType, isPrimary, buttons, button: type === 'pointermove' ? -1 : 0 }))
  for (const type of PRESS) root.addEventListener(type, (e) => {
    if (e.isTrusted) return
    e.stopImmediatePropagation()
    press(type, e)
  }, true)
  /** A menu closes when a person goes on beside it. One that hangs on a button hears of every press, and that is all it is told. */
  const leave = (dom, { x: clientX, y: clientY }) => {
    while (dom && dom !== root && !oneOf(dom)) dom = dom.parentElement
    if (app?.leave(oneOf(dom)?.key ?? 0) !== 'pressed') return
    press('pointerdown', { clientX, clientY, buttons: 1 })
    press('pointercancel', { clientX, clientY })
  }

  // --- Looks that are tried on ------------------------------------------------------------------------------------------------------

  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  /** What the app can read: a number of pixels, a word, or a colour in four numbers. */
  const valueOf = (value) => {
    if (/^-?[\d.]+(px)?$/.test(value)) return Number.parseFloat(value)
    if (!/^(rgb|color|ok|hsl|hwb|lab|lch|#)/.test(value) || !CSS.supports('color', value)) return value
    pen.clearRect(0, 0, 1, 1)
    pen.fillStyle = value
    pen.fillRect(0, 0, 1, 1)
    return [...pen.getImageData(0, 0, 1, 1).data]
  }
  /** The editor writes a look that is not in the code yet straight on an element, and the app shows it on the canvas. */
  function wear(one, isAgain = false) {
    const names = [...one.dom.style].filter((name) => !name.startsWith('transition'))
    const style = getComputedStyle(one.dom)
    const worn = names.length ? JSON.stringify(Object.fromEntries(names.map((name) => [name, valueOf(style.getPropertyValue(name))]))) : null
    if (one.worn === worn && !isAgain) return
    one.worn = worn
    app?.wear(one.key, worn)
  }
  new MutationObserver((records) => {
    for (const dom of new Set(records.map(({ target }) => target))) {
      const one = dom.className !== 'tasweer-end' && oneOf(dom)
      if (one && one !== typed?.one) wear(one)
    }
  }).observe(root, { subtree: true, attributes: true, attributeFilter: ['style'] })

  // --- Words while they are written -------------------------------------------------------------------------------------------------

  /** The paragraph that is written in: it lies over the canvas, and all that is seen of it is where the next letter goes. */
  let typed = null
  /** Until the code has the words, or for as long. */
  let said = 0
  const LATE = 4000
  const lay = () => {
    const { one, box, least, most, color } = typed
    one.rule.style.cssText = `${box.css};left:${n(box.x)};top:${n(box.y)};min-width:${n(least)};max-width:${most === null ? 'none' : n(most)};caret-color:${color}`
  }
  const tell = () => app?.say(typed.one.key, typed.one.dom.textContent)
  /** @returns {(isSaved: boolean) => void} what ends it. Words that are saved stay until they come from the code */
  const lift = (dom) => {
    const one = oneOf(dom)
    if (!one) return () => {}
    const [least, most] = JSON.parse(app.room(one.key))
    const box = JSON.parse(last[0]).map(([key, , , [x, y], , css]) => ({ key, x, y, css })).find(({ key }) => key === one.key)
    clearTimeout(said)
    typed = { one, box, least, most, color: getComputedStyle(dom).color }
    one.dom.popover = 'manual'
    lay()
    one.dom.showPopover()
    one.dom.addEventListener('input', tell)
    return (isSaved) => {
      one.dom.removeEventListener('input', tell)
      one.dom.hidePopover()
      one.dom.removeAttribute('popover')
      one.css = ''
      typed = null
      if (!isSaved) return app.say(one.key, one.words)
      Object.assign(one, { words: one.dom.textContent, isWaiting: true })
      said = setTimeout(() => {
        one.isWaiting = false
        show(...last)
      }, LATE)
    }
  }
  /** The app hears nothing of the keys that words are written with. Functions of the editor come from another window. */
  const KEYS = /^(key(down|up|press)|focus(in|out)?|blur)$/
  const { addEventListener: listen, removeEventListener: forget } = window
  const muted = new WeakMap()
  window.addEventListener = function (type, run, ...how) {
    if (!KEYS.test(type) || !(run instanceof Function)) return listen.call(this, type, run, ...how)
    if (!muted.has(run)) muted.set(run, function (e) {
      if (!typed) return run.call(this, e)
    })
    return listen.call(this, type, muted.get(run), ...how)
  }
  window.removeEventListener = function (type, run, ...how) {
    return forget.call(this, type, muted.get(run) ?? run, ...how)
  }
  // Nor does it take the keyboard back meanwhile.
  const { focus } = HTMLElement.prototype
  HTMLElement.prototype.focus = function (...how) {
    if (!typed || root.contains(this)) focus.apply(this, how)
  }

  /** The letters of the app, for the same words in the page to be as wide as they are on the canvas. */
  async function bring() {
    const found = await fetch('assets/FontManifest.json').then((res) => (res.ok ? res.json() : [])).catch(() => [])
    for (const { family, fonts } of found) for (const { asset, weight, style } of fonts) document.fonts.add(new FontFace(family, `url("${new URL(`assets/${asset}`, document.baseURI)}")`, { weight: String(weight ?? 400), style: style ?? 'normal' }))
  }
  /** What a file of letters says of itself: `Inter`, 600. Nothing else tells it of those that the package google_fonts brings. */
  function lettersIn(bytes) {
    const view = new DataView(bytes)
    const words = (at, length) => String.fromCharCode(...new Uint8Array(bytes, at, length))
    if (!/^(\0\x01\0\0|OTTO|true)$/.test(words(0, 4))) return null
    const tables = Object.fromEntries(Array.from({ length: view.getUint16(4) }, (_, i) => [words(12 + i * 16, 4), view.getUint32(20 + i * 16)]))
    const { name, 'OS/2': about, fvar } = tables
    if (!name || !about) return null
    const names = {}
    for (let i = 0; i < view.getUint16(name + 2); i++) {
      const [platform, , , id, length, at] = Array.from({ length: 6 }, (_, k) => view.getUint16(name + 6 + i * 12 + k * 2))
      if (platform === 3) names[id] ??= new TextDecoder('utf-16be').decode(new Uint8Array(bytes, name + view.getUint16(name + 4) + at, length))
    }
    // One file may have all weights.
    const axes = fvar ? Array.from({ length: view.getUint16(fvar + 8) }, (_, i) => fvar + view.getUint16(fvar + 4) + i * view.getUint16(fvar + 10)) : []
    const thick = axes.find((at) => words(at, 4) === 'wght')
    const weight = thick ? `${view.getInt32(thick + 4) >> 16} ${view.getInt32(thick + 12) >> 16}` : String(view.getUint16(about + 4))
    return { family: names[16] ?? names[1], weight, style: view.getUint16(about + 62) & 1 ? 'italic' : 'normal' }
  }
  // The usual ones come from elsewhere, and so do those of google_fonts. The app has asked for them already.
  const brought = new Set()
  new PerformanceObserver((list) => {
    for (const { name } of list.getEntries()) {
      if (brought.has(name)) continue
      brought.add(name)
      if (/\/roboto\/[^?]+\.(woff2|ttf)/i.test(name)) document.fonts.add(new FontFace('Roboto', `url("${name}")`))
      else if (/\/s\/a\/[^?]+\.(ttf|otf)$|\/google_fonts\/[^?]+\.(ttf|otf)$/i.test(name)) {
        fetch(name).then((res) => res.arrayBuffer()).then((bytes) => {
          const { family, ...how } = lettersIn(bytes) ?? {}
          if (family) document.fonts.add(new FontFace(family, bytes, how))
        }).catch(() => {}) // Without them words are only a little wider or narrower while they are written.
      }
    }
  }).observe({ type: 'resource', buffered: true })
  addEventListener('load', bring)

  // --- What the server and the app tell ----------------------------------------------------------------------------------------------

  /** Why the page does not show the code as it is, or shows something broken. */
  const wrong = { code: null, app: null }
  const flag = (what, text) => {
    wrong[what] = text ?? null
    // The editor looks again when a class has changed.
    root.className = wrong.code || wrong.app ? `wrong${Date.now()}` : ''
  }

  /** The page hears of every code that is going to run a moment before it does. */
  const learn = ({ version, files }) => {
    const told = Object.fromEntries(Object.entries(files).map(([file, places]) => [file, new Map(places.map(([line, column, id, tag, said]) => [`${line}:${column}`, { id, tag, said }]))]))
    versions.set(version, { ...[...versions.values()].at(-1), ...told })
    for (const old of [...versions.keys()].slice(0, -MANY)) versions.delete(old)
    show(...last)
  }
  const news = new EventSource('/__tasweer/flutter/news')
  news.addEventListener('places', (e) => learn(JSON.parse(e.data)))
  news.addEventListener('problem', (e) => flag('code', JSON.parse(e.data).text))
  news.addEventListener('reload', () => location.reload())
  /** The newest code that is known to run. A page that has lost the tool, after a long sleep of the computer for instance, hears nothing of it and has to begin anew. */
  let newest = 0
  let late = 0
  const follow = () => {
    clearTimeout(late)
    if (document.hidden || last[1] >= newest) return
    late = setTimeout(() => {
      if (last[1] < newest) app ? location.reload() : follow()
    }, LATE)
  }
  news.addEventListener('ran', (e) => {
    newest = JSON.parse(e.data).version
    follow()
  })
  document.addEventListener('visibilitychange', follow)
  addEventListener('pagehide', () => news.close())

  window.tasweerMirror = {
    show,
    theme(json) {
      for (const [name, value] of Object.entries(JSON.parse(json))) document.documentElement.style.setProperty(name, value)
    },
    fault: (text) => flag('app', text),
    address: (path) => history.replaceState(history.state, '', path),
    set app(next) {
      app = next
    },
    go: (path) => app?.go(path),
    lift,
    leave,
    get problem() {
      return wrong.code ?? wrong.app
    },
    get isUnbuilt() {
      return wrong.code !== null
    },
  }
})()
