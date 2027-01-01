// Runs in the page of a Flutter app that is open in Tasweer. Flutter paints on one canvas, and this keeps an element over it for each
// widget of the project: in the same place, with the same words and look, and out of sight. The editor works with those as with any other page.
(() => {
  /** The name of its package. */
  const { app: OWN } = document.currentScript.dataset
  const APART = 'http://www.w3.org/2000/svg'
  const root = document.createElement('div')
  root.id = 'tasweer-mirror'
  // They are about one box, and not about what is in it.
  for (const name of ['--taken', '--lent']) CSS.registerProperty({ name, syntax: '*', inherits: false })
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`
    #tasweer-mirror { position: fixed; inset: 0; opacity: 0; pointer-events: none; overflow: hidden; z-index: 2147483000 }
    html:has(#tasweer-quiet) #tasweer-mirror { pointer-events: auto }
    :where(#tasweer-mirror *) { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0 solid transparent; min-width: 0; min-height: 0; scrollbar-width: none; font-family: Roboto, sans-serif; text-indent: 0 }
    :where(#tasweer-mirror .tasweer-end) { width: 1px; height: 1px }
    #tasweer-mirror :popover-open { position: fixed; right: auto; bottom: auto; width: max-content; height: auto; overflow: visible; background: none; color: transparent }
    #tasweer-mirror :popover-open * { position: static; color: transparent }
    #tasweer-mirror :popover-open :not([class^=tw]) { font-family: inherit }
    #tasweer-mirror :popover-open [class^=tw] { visibility: hidden; white-space: inherit; text-indent: 0; clip-path: none }
    #tasweer-mirror :popover-open div[class^=tw] { display: inline-block }
    #tasweer-mirror :popover-open [contenteditable] { visibility: visible }
    #tasweer-mirror :popover-open ::selection { color: transparent; background: rgb(64 132 255 / 0.35) }
    #tasweer-mirror :popover-open [data-code] { background: rgb(128 128 128 / 0.3) !important }
  `)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  // All elements here are put in their places by hand, so how a widget stands is told apart. What is in it has a place of its own.
  CSS.registerProperty({ name: '--tasweer-place', syntax: '*', inherits: false })

  /** An app asks the browser whether the computer is dark. As long as the panel with all of its colours is open, that answers instead, and shows one theme or the other. */
  const DARK = '(prefers-color-scheme: dark)'
  const { matchMedia } = window
  const system = matchMedia(DARK)
  const scheme = matchMedia(DARK)
  /** @type {boolean | null} */
  let isDark = null
  Object.defineProperty(scheme, 'matches', { get: () => isDark ?? system.matches })
  scheme.addEventListener('change', (e) => e.isTrusted && isDark !== null && e.stopImmediatePropagation())
  window.matchMedia = (query) => (query === DARK ? scheme : matchMedia.call(window, query))

  /** The numbers of the code, and where its widgets were then. */
  const versions = new Map()
  /** What widgets of the project do with the look that a copy of them is told, by their files: which of the widgets in them wear that. */
  let wears = {}
  const MANY = 200
  /** The elements by the keys of what they stand for. */
  const known = new Map()
  const oneOf = (dom) => [...known.values()].find((one) => one.dom === dom)
  let last = ['[]', 0]
  /** When the page has got that code. */
  let since = 0
  let app = null
  /** The app has started again, and what it tells next is about another one. */
  let isOther = false
  /** The page has been told to scroll by the app, so the app is not told in return. */
  const quiet = new WeakSet()

  /** `12 pages/home.dart:4:7 Text` → what the project knows of the widget that is made there. `text` are the words that it has, if it has any, and `win` is the window that it is in. */
  const widgetAt = (made, text, win) => {
    const [, version, file, place, name] = made.match(/^(\d+) (.+?\.dart):(\d+:\d+) (\S+)/) ?? []
    const at = (from) => {
      // What has not changed for that long is still at the place where it was.
      const found = (versions.get(from) ?? versions.values().next().value)?.[file]?.get(place)
      // Something that was kept from an older code may point at another widget by now.
      return found && found.tag.split('.')[0] === name.replace(/<.*/, '') ? { ...found, file, from } : null
    }
    const found = at(Number(version))
    if (win) {
      const first = at(win.from)
      // What runs in the window itself is new when the code is, and all else in it was made by the code that has opened it.
      if (first?.home > 0) Number(version) === win.from && win.homes.add(`${file} ${first.home}`)
      else if (first && !win.homes.has(`${file} ${-first.home}`)) return first
    }
    if (text === null || (found && (!found.said || partsOf(text, found.said)))) return found
    for (const from of [...versions.keys()].reverse()) {
      const older = from < Number(version) ? at(from) : null
      if (older?.said && partsOf(text, older.said)) return older
    }
    return found
  }
  /**
   * What is open over the page: a window, a menu, a message. `from` is the code that has opened it, `homes` are the functions of that code that make parts of
   * it by themselves, and `opener` is what was pressed for it.
   */
  const windows = new Map()
  const windowOf = (key) => {
    if (!windows.has(key)) windows.set(key, { from: last[1], homes: new Set(), opener: Date.now() - (pressed?.at ?? 0) < LATE ? pressed : null })
    return windows.get(key)
  }
  /** What has been pressed last, for a window to be opened by it once more. */
  let pressed = null
  addEventListener('pointerup', ({ clientX, clientY }) => {
    const [dom] = [...known.values()].filter((one) => one.widgets?.length && isIn(one.dom.getBoundingClientRect(), clientX, clientY)).map(({ dom }) => dom).reverse()
    if (!dom) return void (pressed = null)
    const { x, y, width, height } = dom.getBoundingClientRect()
    pressed = { at: Date.now(), what: dom.dataset.tsv, nth: alike(dom.dataset.tsv).indexOf(dom), across: (clientX - x) / width, down: (clientY - y) / height }
  }, true)
  const isIn = ({ left, top, right, bottom }, x, y) => x >= left && x < right && y >= top && y < bottom
  const alike = (what) => [...known.values()].map(({ dom }) => dom).filter((dom) => dom.dataset.tsv === what)
  /** Whether a widget in a window was made by the code that has opened that, and there is another code by now. The app does not ask the old one again. */
  const isOld = ({ from, home }, over) => from === over.from && !(home > 0) && from !== last[1]
  /** A window that shows less than the code has by now, or something else. It has to be opened anew. */
  const behind = () => [...known.values()].find(({ over, kept, widgets }) => over && (kept?.isShort || widgets.some((widget) => {
    if (!isOld(widget, over)) return false
    const now = nowOf(widget)
    return !now || now.inside !== widget.inside
  })))?.over ?? null
  async function reopen() {
    const old = behind()
    const [key] = [...windows].find(([, win]) => win === old) ?? []
    if (!key) return
    app?.close(key)
    for (const from = Date.now(); windows.has(key); ) {
      if (Date.now() - from > LATE) return
      await new Promise((done) => setTimeout(done, 30))
    }
    const { what, nth, across, down } = old.opener ?? {}
    const box = what && alike(what)[nth]?.getBoundingClientRect()
    if (!box) return
    const at = { clientX: box.x + box.width * across, clientY: box.y + box.height * down }
    press('pointerdown', { ...at, buttons: 1 })
    press('pointerup', at)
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
    const one = { key, kind, dom, rule: sheet.cssRules[index], css: '', words: null, version: 0, end: null, spaces: [], lends: [], given: new Map(), lent: [] }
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

  const escape = (words) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  /** Words that the code writes out and those that it puts in are apart, as they are on any other page. */
  const partsOf = (text, said) => {
    const escaped = said.map((words) => (words === null ? '([\\s\\S]*?)' : `(${escape(words)})`))
    return text.match(new RegExp(`^${escaped.join('')}$`))?.slice(1) ?? null
  }
  /** Words that the app may have from an older code, each with those that stand there now, or null when nobody knows that. */
  let gone = new Map()
  /** Phrases among them that the code puts something into, `Привет, @name`. */
  let filled = []
  const SIGN = '[\\p{L}\\p{N}]'
  /** "Мёд" stands apart in "Мёд с гор", and in "Медовый" it does not. */
  const alone = (words) => new RegExp(`(?<!${SIGN}(?=${SIGN}))${escape(words)}(?!(?<=${SIGN})${SIGN})`, 'u')
  /** What a phrase looks like, a whole text or a part of one. */
  const looksOf = (pieces) => {
    const inside = pieces.map((piece, i) => (i % 2 ? '([\\s\\S]+?)' : escape(piece))).join('')
    return { whole: new RegExp(`^${inside}$`), part: new RegExp(inside), length: pieces.filter((_, i) => i % 2 === 0).join('').length }
  }
  /** @param {string[]} was its pieces @param {string[] | null} is those of the new one @param {string[][]} others those of all that the code says besides, and that looks like it */
  const fill = (was, is, others) => ({ is, others: others.map(looksOf), slots: was.filter((_, i) => i % 2), old: looksOf(was), now: is && looksOf(is) })
  /** `{}` and `%s` go one after another, and all others have their names. */
  const isNext = (slot) => /^(\{\}|%[^$]*)$/.test(slot)
  /** The same for a phrase of which only the code knows how it looks here: "Привет, Анна". What stands there now is null when it cannot be put together out of that. */
  const goneFilled = (text) => {
    for (const { is, others, slots, old, now } of filled) {
      // The new one may have all the words of the old one, and some more.
      if (!old.part.test(text) || others.some(({ whole }) => whole.test(text)) || (now?.length > old.length && now.part.test(text))) continue
      const values = is && text.match(old.whole)?.slice(1)
      if (!values) return [text, null]
      const next = values.filter((_, i) => isNext(slots[i]))
      const said = is.map((piece, i) => (i % 2 === 0 ? piece : isNext(piece) ? next.shift() : values[slots.indexOf(piece)]))
      return [text, said.includes(undefined) ? null : said.join('')]
    }
    return null
  }
  /** What of a text has gone from the code. A short word is one only when it is all of the text. */
  const goneFrom = (text) => {
    if (gone.has(text)) return [text, gone.get(text)]
    // Words that have only been added to are in the new ones as well.
    const isNew = ([was, is]) => Boolean(is?.includes(was) && text.includes(is))
    return [...gone].find((words) => words[0].length > 3 && text.includes(words[0]) && !isNew(words) && alone(words[0]).test(text)) ?? goneFilled(text)
  }
  /** A list of data that the app keeps has the words of the code that made it. The same words as they are now, or null when they are the same. */
  const renamed = (text) => {
    const [was, is = null] = goneFrom(text) ?? []
    return is === null ? null : text.replace(alone(was), () => is)
  }
  /** A menu that is open was made once, and the app does not go through its code again. What it would say by now, or null when it says that already. */
  const saidNow = (text, widget) => {
    const now = widget?.said && widget.from < last[1] ? nowOf(widget) : null
    if (!now?.said || String(now.said) === String(widget.said)) return null
    const values = partsOf(text, widget.said)?.filter((_, i) => widget.said[i] === null)
    const isSame = values?.length === now.said.filter((words) => words === null).length
    return isSame ? now.said.map((words) => words ?? values.shift()).join('') : null
  }
  /**
   * `words` are those that the app shows for a paragraph instead of its `own`. Those that a person has `saved` stay until the code has them,
   * and longer when the app goes on with what it had: then only a new start brings them.
   */
  const read = (one, text, widget) => {
    one.own = text
    const now = saidNow(text, widget) ?? renamed(text)
    const { saved } = one
    if (saved) {
      const isNewer = last[1] > saved.version
      if (isNewer) saved.since ??= last[1]
      if (text !== saved.own || (isNewer && (now !== null || last[1] > saved.since))) one.saved = null
    }
    const words = one.saved?.words ?? now
    if (words !== one.words) app?.say(one.key, (one.words = words))
    write(one, words ?? text, (words === null ? widget : nowOf(widget ?? {}))?.said)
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
  /** A piece of a text may begin in the middle of one line and go on in the next. Beside it in those are the words of others. */
  const inLines = ({ x, y, lines }) => {
    if (lines.length < 2) return ['white-space:pre']
    const right = lines.flatMap(([left, top, width, height]) => [[left + width, top], [left + width, top + height]])
    const left = [...lines].reverse().flatMap(([left, top, , height]) => [[left, top + height], [left, top]])
    return [`text-indent:${n(lines[0][0] - x)}`, `clip-path:polygon(${[...right, ...left].map(([left, top]) => `${n(left - x)} ${n(top - y)}`)})`]
  }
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
      ...(box.scroll ? ['overflow:auto'] : []), ...(box.lines ? inLines(box) : []), box.css, ...(one.kept ? [one.kept.css] : []),
    ].join(';')
  }
  /** Pictures that have got others in their files, and how many times. By the address alone the browser would go on with the one that it has. */
  const renewed = new Map()
  const fresh = (address) => {
    if (!address.startsWith('/assets/')) return tasweerPhone.home(address)
    const times = renewed.size && renewed.get(decodeURIComponent(address))
    return times ? `${address}?v=${times}` : address
  }
  const freshIn = (css) => (css.includes('url(') ? css.replace(/url\("([^"]+)"\)/g, (_, address) => `url("${fresh(address)}")`) : css)
  /** An empty box between others. One that has come from a package, `16.verticalSpace`, has no widget of the project, and the app knows it by itself. */
  const isRoom = ({ widgets, css }) => (widgets.length ? Boolean(widgets.at(-1).gap) : css.includes('--tasweer-room'))
  const isFill = ({ widgets }) => Boolean(widgets.at(-1)?.row)
  /** So little may two sizes differ and still be one. */
  const HAIR = 0.5
  /**
   * What keeps the widgets of a row apart may be widgets as well: the code puts one between all of them, or there are empty boxes in it. The first is no element here, but only the gap of that row.
   * The others are elements too, for a hand to find each of them, and they are the gap of their row where they are all as large.
   * @returns what is left without the first, each row with the `spaces` in it: what stands between two of its blocks each time
   */
  function spaced(boxes) {
    const held = Map.groupBy(boxes, ({ parent }) => parent)
    for (const row of boxes) {
      const kids = held.get(row.key) ?? []
      const isFilled = kids.some(isFill)
      if (!isFilled && !row.widgets.some(({ apart }) => apart)) continue
      const ends = []
      const strips = []
      let last = null
      let open = []
      for (const box of kids) {
        box.isRoom = isRoom(box)
        if (isFilled ? isFill(box) : box.isRoom) open.push(box)
        else {
          if (last) strips.push({ last, box, open })
          else ends.push(...open)
          ;[last, open] = [box, []]
        }
      }
      ends.push(...open)
      const [first] = strips
      row.isAcross = row.css.includes('flex-direction:') ? row.css.includes('flex-direction:row') : Boolean(first && first.box.y < first.last.y + first.last.height - 1 && first.last.y < first.box.y + first.box.height - 1)
      // Those that the code puts between all things are as large everywhere.
      const all = strips.flatMap(({ open }) => (isFilled ? open.map((box) => [box]) : open.length ? [open] : []))
      const sizes = all.map((open) => open.reduce((sum, { width, height }) => sum + (row.isAcross ? width : height), 0))
      if (sizes.length && Math.max(...sizes) - Math.min(...sizes) < HAIR) row.gap = sizes[0]
      // What a loop has behind the last of its blocks is one of those that stand between them.
      const what = ({ widgets }) => widgets.map(({ id }) => id).join(' ')
      const between = new Set(all.flat().map(what))
      row.spaces = [...all, ...ends.flatMap((box) => (what(box) && between.has(what(box)) ? [[box]] : []))].map((open) => open.map(({ key }) => key))
    }
    return boxes.filter((box) => !isFill(box))
  }
  /** What each property of a look is in a style, the way that the app tells it and the way that the editor tries it on. */
  const BORDER = 'border(-(top|right|bottom|left))?(-(width|color|style))?'
  const STYLE = Object.fromEntries(Object.entries({
    bg: 'background-color', bgAt: 'background-position', color: 'color', radius: 'border-(\\w+-\\w+-)?radius', borderWidth: BORDER, borderColor: BORDER, shadow: 'box-shadow', opacity: 'opacity',
    p: 'padding(-\\w+)?|--taken', m: 'margin(-\\w+)?', w: 'width', h: 'height', size: 'width|height', minW: 'min-width', maxW: 'max-width', minH: 'min-height', maxH: 'max-height',
    typo: 'font-(family|size|weight|style)|line-height|letter-spacing', fontSize: 'font-size|line-height', weight: 'font-weight', leading: 'line-height', tracking: 'letter-spacing', italic: 'font-style', line: 'text-decoration-line', align: 'text-align',
    gap: '(row|column)-gap', justify: 'justify-content', items: 'align-items', fit: 'object-fit', spot: 'object-position',
  }).map(([property, names]) => [property, new RegExp(`^(${names})$`)]))
  /** `color:red;background-image:url("a;b")` → each name with all that is said of it */
  const saidIn = (css) => (css.match(/(?:[^;"]|"(?:[^"\\]|\\.)*")+/g) ?? []).map((one) => [one.slice(0, one.indexOf(':')), one])
  /**
   * A copy of a widget of the project is told its look in one, and what wears that may stand in it: a button is a box, a button in that, and words. So the copy
   * says of itself what those look like, and hands on to them what is tried on, see `wear`. A widget that shares the box and only holds them all has no such look:
   * `--lent` tells the last one that has, `bg/0`.
   */
  function lend(boxes) {
    const depths = new Map()
    for (const box of boxes) depths.set(box.key, (box.depth = (depths.get(box.parent) ?? 0) + 1))
    // The inner ones go first: one that wears something may be a copy itself.
    for (let at = boxes.length - 1; at >= 0; at--) {
      const box = boxes[at]
      const lends = new Map()
      const last = new Map()
      const root = box.widgets.at(-1)?.id
      const inside = (id) => {
        const found = []
        for (let i = at + 1, skip = Infinity; boxes[i]?.depth > box.depth; i++) {
          if (boxes[i].depth > skip) continue
          const ids = boxes[i].widgets.map((widget) => widget.id)
          // Another copy of the same widget has its own look.
          skip = ids.includes(root) ? boxes[i].depth : Infinity
          if (skip === Infinity && ids.includes(id)) found.push(boxes[i])
        }
        return found
      }
      for (const [n, { of }] of [...box.widgets.entries()].reverse()) {
        for (const [id, properties] of Object.entries((of && wears[of.slice(4, of.indexOf(' '))]?.[of]) ?? {})) {
          const wearers = box.widgets.some((widget) => widget.id === id) ? [] : inside(id)
          if (wearers.length) for (const property of properties) lends.set(property, [...new Set([...(lends.get(property) ?? []), ...wearers])]), last.has(property) || last.set(property, n)
        }
      }
      const own = new Set(saidIn(box.css).map(([name]) => name))
      box.lends = [...lends].flatMap(([property, [first, ...others]]) => {
        const test = STYLE[property]
        if (!test) return []
        let isLent = false
        for (const [name, said] of saidIn(first.css)) {
          if (!test.test(name) || own.has(name)) continue
          own.add(name)
          box.css += `;${said}`
          isLent = true
        }
        if (!isLent) last.delete(property)
        return [{ test, keys: [first, ...others].flatMap((one) => one.lends.find((lent) => lent.test === test)?.keys ?? [one.key]) }]
      })
      if (last.size && box.widgets.length > 1) box.css += `;--lent:${[...last].map(([property, n]) => `${property}/${n}`).join(' ')}`
    }
    return boxes
  }
  /** A list that does not scroll says nothing of being a row. */
  const asRow = ({ isAcross, css }, gap) => `${css.includes('display:') ? css : `${css};display:flex;flex-direction:${isAcross ? 'row' : 'column'}`}${gap === undefined ? '' : `;${isAcross ? 'column' : 'row'}-gap:${n(gap)}`}`
  /** How far the blocks of a row are apart as the app has drawn them. The editor may have another gap on it already, and the app shows that with its next picture. */
  function drawnGaps(one, { css, spaces, isAcross, gap }) {
    const said = [...css.matchAll(/(?:^|;)((?:row|column)-gap):([^;]+)/g)].map(([, name, size]) => [name, triedOn(one, name, null) ?? size])
    const gaps = spaces ? (gap === undefined ? [] : [[isAcross ? 'column-gap' : 'row-gap', gap]]) : said
    return gaps.map(([name, size]) => `;--tasweer-${name}:${typeof size === 'number' ? n(size) : size}`).join('')
  }
  let moves = 0
  function show(json, version, isNew = version !== last[1]) {
    if (version !== last[1]) since = Date.now()
    last = [json, version]
    const boxes = JSON.parse(json).map(([key, parent, kind, [x, y, width, height], made, css, text, scroll, margin, fixed, over, glyph, picture, lines]) => ({ key, parent, kind, x, y, width, height, made, css: freshIn(css), text, scroll, margin, fixed, over, glyph, picture: picture && fresh(picture), lines }))
    for (const key of [...windows.keys()]) if (!boxes.some(({ over }) => over === key)) windows.delete(key)
    for (const box of boxes) {
      box.over = box.over ? windowOf(box.over) : null
      box.widgets = box.made.map((made) => widgetAt(made, box.text, box.over)).filter(Boolean)
    }
    let hasMoved = false
    const seen = new Set()
    const places = new Map([[0, { x: 0, y: 0, left: 0, top: 0, dom: root }]])
    const after = new Map()
    const others = []
    for (const box of lend(spaced(boxes))) {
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
      // Something else may wear what is tried on by now.
      if (one.worn && String(one.lends.map(({ keys }) => keys)) !== String(box.lends.map(({ keys }) => keys))) others.push(one)
      Object.assign(one, { over: box.over, widgets: box.widgets, spaces: box.spaces ?? [], isAcross: box.isAcross, lends: box.lends, isPiece: Boolean(box.lines) })
      if (typed?.whole === one) {
        typed.box = box
        lay()
      }
      if (typed?.one === one) one.own = box.text
      if (typed && (typed.one === one || typed.whole === one)) continue
      // The code is another one, and nothing is tried on over it yet.
      if (isNew || !one.worn) one.still = { width: box.width, height: box.height, gap: box.gap }
      if (box.spaces) box.css = asRow(box, one.still.gap)
      const own = `${box.css};${box.margin}`
      if (one.over) keep(one, own, isNew)
      const css = standing(one, box, holder) + drawnGaps(one, box)
      if (one.css !== css) {
        hasMoved = true
        one.rule.style.cssText = css
        one.css = css
      }
      // How a thing looks is told apart from where it is: the editor waits for the first.
      const look = `${own};${one.kept?.css};${box.glyph};${box.picture}`
      if (one.look !== look) {
        if (one.look !== undefined) dom.setAttribute('class', `tw${box.key} v${++one.version}`)
        if (box.glyph) dom.dataset.glyph = box.glyph
        else delete dom.dataset.glyph
        if (box.picture && box.kind === 'img') dom.getAttribute('src') === box.picture || dom.setAttribute('src', box.picture)
        else dom.removeAttribute('src')
        one.look = look
      }
      dom.toggleAttribute('data-tasweer-gap', Boolean(box.isRoom))
      dom.tasweer = one.widgets.map(({ id }) => id)
      const said = dom.tasweer.join(' ')
      if (dom.getAttribute('data-tsv') !== said) said ? dom.setAttribute('data-tsv', said) : dom.removeAttribute('data-tsv')
      if (box.text !== null) read(one, box.text, one.widgets.at(-1))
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
    if (scrolls.length) scrollBack()
    const old = behind()
    if (wrong.old !== old) flag('old', old)
    if (!isNew) return others.forEach((one) => wear(one, true))
    clearTimeout(said)
    clearTimeout(looking)
    looking = setTimeout(look, SOON)
    // What is tried on goes over the new code too, until the editor takes it off.
    for (const one of known.values()) {
      if (one.worn || one.kept) wear(one, true)
      if (one.drawn) draw(one, true)
    }
  }

  // --- What the app has kept from an older code ---------------------------------------------------------------------------------------

  const sums = new WeakMap()
  /** Whether the code that has made a widget is still there. */
  const isMade = ({ file, sum }) => {
    const places = versions.get(last[1])?.[file]
    if (!places || !sum) return true
    if (!sums.has(places)) sums.set(places, new Set([...places.values()].map((one) => one.sum)))
    return sums.get(places).has(sum)
  }
  /**
   * A window that is open was made by the code that has opened it, and the app does not ask for that code again. So a look that has come into the code
   * stays on it as it was tried on, until the window is closed or the code says something else.
   */
  function keep(one, own, isNew) {
    const now = one.widgets.map(nowOf)
    const code = now.map((at) => [at?.own, at?.words, at?.said?.length]).join(';')
    // The app has taken the code in by itself: only what stands in the handler that opens the window is out of its reach.
    if (!one.looks || (isNew && one.last !== own)) Object.assign(one, { looks: new Map([[code, null]]), kept: null, now })
    one.last = own
    if (!isNew) return
    if (!one.looks.has(code)) {
      const tried = triedNow(one)
      const css = [one.kept?.css, ...tried.map(([name, value]) => `${name}:${value}`)].filter(Boolean).join(';')
      const isShort = !tried.length && one.widgets.some((widget, i) => isOld(widget, one.over) && !isSeen(one.now[i], now[i]))
      one.looks.set(code, tried.length ? { ...one.kept, css, worn: { ...one.kept?.worn, ...wornBy(tried) } } : isShort ? { ...one.kept, isShort } : one.kept)
    }
    Object.assign(one, { now, kept: one.looks.get(code) })
  }
  /** Whether other words in the place of the old ones are all that has changed. */
  const isSeen = (was, is) => !was || !is || (was.own === is.own && valuesOf(was) === valuesOf(is) && (was.words ?? []).every((words, i) => words === is.words[i] || gone.get(words) === is.words[i]))
  const valuesOf = ({ said = [] }) => said.filter((words) => words === null).length
  let looking = 0
  const SOON = 600
  const asked = new Set()
  /** Looks whether the page shows something that no code makes any more, once all that moves has come to its place. Then the app has to start again. */
  function look() {
    if (wrong.code) return
    // A person who is writing goes first.
    if (typed) return void (looking = setTimeout(look, SOON))
    const found = [...known.values()].map((one) => {
      // A window that is open would only close. It shows the new code the next time that it is opened.
      if (one.over) return null
      if (one.saved?.since) return `${one.saved.since} ${one.saved.words}`
      const [was, is] = (one.own !== undefined && goneFrom(one.own)) || []
      if (is === null) return was
      return one.widgets.find((widget) => widget.from < last[1] && !isMade(widget))?.sum
    }).filter((what) => what && !asked.has(what))
    if (!found.length) return
    for (const what of found) asked.add(what)
    again(last[1])
  }
  /** Asks for the app to begin anew with that code. Without an answer it stays as it is, and the code has what was wanted. */
  const again = (version) => fetch(`/__tasweer/flutter/again?version=${version}`, { method: 'POST' }).catch(() => {})
  /** How many times it has begun anew, and the code that it was asked to because of a fault. */
  let starts = 0
  let retried = 0
  let faulty = null
  /** Whether another start is on its way. The page is taken away from the app then, and it fails at that. */
  let isLeaving = false
  /**
   * Something of the page fails while it is drawn. What the app has kept from its older code may not fit the new one: the third page is open, and by now there are only two. So an app that breaks
   * with an edit begins anew first, and what fails then as well is the fault of the edit.
   * @param {string | null} text
   */
  function fault(text) {
    if (isLeaving) return
    const [version, had] = [last[1], starts]
    faulty = text
    if (!text || wrong.app || retried === version || Date.now() - since > LATE) return flag('app', text)
    retried = version
    // Without a new beginning since that code there is none, for it has begun with it.
    again(version).then(() => starts === had && last[1] === version && faulty === text && flag('app', text))
  }
  /** What was there before lies over the page while the app starts again. */
  let cover = null
  let covered = 0
  const drawnIn = (root) => [...root.querySelectorAll('*')].flatMap((e) => (e.localName === 'canvas' ? [e] : e.shadowRoot ? drawnIn(e.shadowRoot) : []))
  /** A picture of what the app has painted in a part of its page. */
  function photoOf({ x, y, width, height }) {
    const sharp = devicePixelRatio
    const photo = Object.assign(document.createElement('canvas'), { width: Math.round(width * sharp), height: Math.round(height * sharp) })
    photo.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px`
    if (!photo.width || !photo.height) return photo
    const page = photo.getContext('2d')
    for (const canvas of drawnIn(document)) {
      const at = canvas.getBoundingClientRect()
      if (at.width && at.height && canvas.width && canvas.height) page.drawImage(canvas, (at.x - x) * sharp, (at.y - y) * sharp, at.width * sharp, at.height * sharp)
    }
    return photo
  }
  function hide() {
    isLeaving = true
    clearTimeout(covered)
    if (!cover) {
      cover = document.createElement('div')
      cover.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147482999'
      cover.append(photoOf({ x: 0, y: 0, width: innerWidth, height: innerHeight }))
      document.body.append(cover)
    }
    covered = setTimeout(bare, 2 * LATE)
  }
  function bare() {
    isLeaving = false
    clearTimeout(covered)
    cover = cover && void cover.remove()
  }
  /** Where the page was scrolled to before the app has started again. */
  let scrolls = []
  function leaveAll() {
    isOther = false
    typed = null
    // The new one tells only of what fails in itself.
    flag('app')
    clearTimeout(covered)
    // The first picture of an app has its lists still empty.
    covered = setTimeout(bare, SOON)
    scrolls = [...known.values()].filter((one) => one.end && (one.dom.scrollLeft || one.dom.scrollTop)).map(({ dom }) => ({ what: dom.dataset.tsv, left: dom.scrollLeft, top: dom.scrollTop, until: Date.now() + LATE }))
    for (const one of [...known.values()]) drop(one)
  }
  /** What is far down may take its time to come. */
  function scrollBack() {
    scrolls = scrolls.filter(({ what, left, top, until }) => {
      const one = [...known.values()].find((one) => one.end && one.dom.dataset.tsv === what)
      if (one && (one.dom.scrollLeft || one.dom.scrollTop)) return false
      if (one) app?.scroll(one.key, left, top)
      return Date.now() < until
    })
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
  /** The editor writes a look that is not in the code yet straight on an element. */
  const triedNow = ({ dom }) => {
    const style = getComputedStyle(dom)
    return [...dom.style].filter((name) => !name.startsWith('transition')).map((name) => [name, style.getPropertyValue(name)])
  }
  const wornBy = (tried) => Object.fromEntries(tried.map(([name, value]) => [name, valueOf(value)]))
  /** The app shows it on the canvas. */
  function wear(one, isAgain = false) {
    const all = { ...one.kept?.worn, ...wornBy(triedNow(one)) }
    const worn = Object.keys(all).length ? JSON.stringify(all) : null
    if (one.worn === worn && !isAgain) return
    one.worn = worn
    const shares = new Map([one, ...one.lent].map((to) => [to, null]))
    for (const [name, value] of Object.entries(all)) {
      const wearers = (one.lends.find(({ test }) => test.test(name))?.keys ?? []).flatMap((key) => known.get(key) ?? [])
      for (const to of wearers.length ? wearers : [one]) shares.set(to, { ...shares.get(to), [name]: value })
    }
    one.lent = [...shares.keys()].filter((to) => to !== one && shares.get(to))
    for (const [to, share] of shares) {
      if (share) to.given.set(one, share)
      else to.given.delete(one)
      put(to)
    }
  }
  /** What is tried on at one place, there itself and at the copies around that. */
  function put(one) {
    const { 'row-gap': down, 'column-gap': across, ...own } = Object.assign({}, ...one.given.values())
    const gap = one.isAcross ? across : down
    // There the gap may be widgets of their own.
    const all = one.spaces.length ? own : { ...own, ...(down !== undefined && { 'row-gap': down }), ...(across !== undefined && { 'column-gap': across }) }
    app?.wear(one.key, Object.keys(all).length ? JSON.stringify(all) : null)
    for (const keys of one.spaces) {
      keys.forEach((key, i) => {
        const share = gap === undefined ? null : { [one.isAcross ? 'width' : 'height']: i ? 0 : gap }
        const to = known.get(key)
        if (!to) return app?.wear(key, share && JSON.stringify(share))
        // One that is an element may have something of its own tried on.
        if (share) to.given.set(one, share)
        else if (!to.given.delete(one)) return
        put(to)
      })
    }
  }
  /** Another icon in the place of one the editor puts into that, and marks it: see `tryIcon` in the editor. */
  function draw(one, isAgain = false) {
    const glyph = one.dom.hasAttribute('data-tasweer-tried') ? (one.dom.querySelector(':scope > [data-tasweer-drawn]')?.dataset.glyph ?? null) : null
    if ((one.drawn ?? null) === glyph && !isAgain) return
    one.drawn = glyph
    app?.draw(one.key, glyph)
  }
  new MutationObserver((records) => {
    for (const dom of new Set(records.map(({ target }) => target))) {
      const one = dom.className !== 'tasweer-end' && oneOf(dom)
      if (!one || one === typed?.one) continue
      if (one.kind === 'svg') draw(one)
      wear(one)
    }
  }).observe(root, { subtree: true, attributes: true, attributeFilter: ['style', 'data-tasweer-tried'] })

  // --- Words while they are written -------------------------------------------------------------------------------------------------

  /** The `one` that is written in, and the `whole` paragraph that it is, or is a piece of: that lies over the canvas, and all that is seen of it is where the next letter goes. */
  let typed = null
  /** Until the code has the words, or for as long. */
  let said = 0
  const LATE = 4000
  const lay = () => {
    const { whole, box, least, most, color } = typed
    whole.rule.style.cssText = `${box.css};left:${n(box.x)};top:${n(box.y)};min-width:${n(least)};max-width:${most === null ? 'none' : n(most)};caret-color:${color}`
  }
  /** What is being written, in the letters that the code is going to put it into. */
  const writtenIn = (dom) => {
    const words = [...dom.childNodes].filter((node) => !oneOf(node)).map((node) => node.textContent).join('')
    const large = (letter) => letter.toUpperCase()
    switch (dom.querySelector(':scope > [data-letters]')?.dataset.letters) {
      case 'uppercase': return words.toUpperCase()
      case 'lowercase': return words.toLowerCase()
      case 'capitalize': return words.replace(/(?<=^|[\s-])\p{L}/gu, large)
      case 'first': return words.replace(/^\p{L}/u, large)
      default: return words
    }
  }
  const tell = () => app?.say(typed.one.key, (typed.words = writtenIn(typed.one.dom)))
  /** @returns {(isSaved: boolean) => void} what ends it. Words that are saved stay until they come from the code */
  const lift = (dom) => {
    const one = oneOf(dom)
    if (!one) return () => {}
    let whole = one
    while (whole.isPiece) whole = oneOf(whole.dom.parentNode)
    const [least, most] = JSON.parse(app.room(one.key))
    const box = JSON.parse(last[0]).map(([key, , , [x, y], , css]) => ({ key, x, y, css })).find(({ key }) => key === whole.key)
    clearTimeout(said)
    typed = { one, whole, box, least, most, color: getComputedStyle(dom).color }
    whole.dom.popover = 'manual'
    lay()
    whole.dom.showPopover()
    dom.addEventListener('input', tell)
    return (isSaved) => {
      const words = typed?.one === one ? typed.words : null
      dom.removeEventListener('input', tell)
      whole.dom.hidePopover()
      whole.dom.removeAttribute('popover')
      one.css = whole.css = ''
      typed = null
      // The app may have nothing new to draw, and then it does not tell of its places again.
      show(...last)
      if (!isSaved || !words) return app.say(one.key, one.words)
      Object.assign(one, { words, saved: { words, own: one.own, version: last[1] } })
      write(one, words)
      said = setTimeout(() => {
        one.saved = null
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
  /** A press in the app gives it the keyboard, and it may take it a moment later. */
  const AWHILE = 1000
  let touched = -Infinity
  listen.call(window, 'pointerdown', () => (touched = Date.now()), true)
  /** Somebody writes in a field of the editor. An app that starts anew with an edit would take the keyboard from there. */
  const isElsewhere = () => parent !== window && !document.hasFocus() && Date.now() - touched > AWHILE && Boolean(parent.document.activeElement?.matches('input, textarea, [contenteditable]'))
  // Nor does it take the keyboard back meanwhile.
  const { focus } = HTMLElement.prototype
  HTMLElement.prototype.focus = function (...how) {
    if (typed ? root.contains(this) : !isElsewhere()) focus.apply(this, how)
  }

  /** All letters that the page has by now. */
  const lettered = new Set()
  /** The letters of the app, for the same words in the page to be as wide as they are on the canvas. An app that runs already gets those that have come since. */
  async function bring(isLate = false) {
    const found = await fetch('assets/FontManifest.json').then((res) => (res.ok ? res.json() : [])).catch(() => [])
    await Promise.all(found.map(async ({ family, fonts }) => {
      const keyOf = ({ asset }) => `${family} ${asset}`
      const fresh = fonts.filter((font) => !lettered.has(keyOf(font)))
      const addressOf = ({ asset }) => String(new URL(`assets/${asset}`, document.baseURI))
      for (const font of fresh) {
        lettered.add(keyOf(font))
        document.fonts.add(new FontFace(family, `url("${addressOf(font)}")`, { weight: String(font.weight ?? 400), style: font.style ?? 'normal' }))
      }
      if (!isLate || !fresh.length) return
      const files = await Promise.all(fresh.map((font) => fetch(addressOf(font)).then((res) => (res.ok ? res.arrayBuffer() : null)).catch(() => null)))
      app?.letters(family, files.filter(Boolean))
    }))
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
  // Those of google_fonts come from elsewhere. The app has asked for them already.
  const brought = new Set()
  new PerformanceObserver((list) => {
    for (const { name } of list.getEntries()) {
      if (brought.has(name)) continue
      brought.add(name)
      if (/\/s\/a\/[^?]+\.(ttf|otf)$|\/google_fonts\/[^?]+\.(ttf|otf)$/i.test(name)) {
        fetch(name).then((res) => res.arrayBuffer()).then((bytes) => {
          const { family, ...how } = lettersIn(bytes) ?? {}
          if (family) document.fonts.add(new FontFace(family, bytes, how))
        }).catch(() => {}) // Without them words are only a little wider or narrower while they are written.
      }
    }
  }).observe({ type: 'resource', buffered: true })
  addEventListener('load', () => bring())

  // --- What the server and the app tell ----------------------------------------------------------------------------------------------

  /** Why the page does not show the code as it is, or shows something broken. */
  const wrong = { code: null, app: null, old: null }
  const flag = (what, text) => {
    wrong[what] = text ?? null
    if (!root.isConnected) document.body?.append(root)
    // The editor looks again when a class has changed.
    root.className = wrong.code || wrong.app || wrong.old || start?.state === 'waits' ? `wrong${Date.now()}` : ''
  }

  /** So long the first page of an app may take once its code runs. After that the app rather waits for something that does not come. */
  const LONG = 20_000
  /** An error before the first page does not have to be the end: many an app goes on without what has failed. */
  const STILL = 3000
  const MANY_LINES = 20
  /** How the start of the app goes, until there is something of it to see. `files` are those of the project that have led to the `problem`, and `said` is what the app has written down so far. */
  let start = null
  let still = 0
  const begin = (isThere) => {
    clearTimeout(still)
    start = { state: 'comes', problem: null, files: [], said: [] }
    if (isThere) still = setTimeout(stop, LONG, 'waits')
    flag('app')
  }
  const stop = (state) => {
    start = { ...start, state, hasPast: tasweerPhone.hasPast }
    bare()
    // What is left of an earlier start is not there any more.
    show('[]', last[1])
    flag('app', start.problem)
  }
  /** `packages/shop/pages/home.dart 12:7`, or with the lines of the script that was made of it. */
  const filesIn = (stack) => {
    const read = window.$dartStackTraceUtility?.mapper?.(stack) ?? stack
    return [...new Set([...read.matchAll(/\bpackages?[:/]([^/\s]+)\/(\S+?\.dart)(?: (\d+))?/g)].flatMap(([, name, file, line]) => (name === OWN && !file.startsWith('tasweer_bridge/') ? [`lib/${file}${line ? `:${line}` : ''}`] : [])))]
  }
  /** Something has gone wrong before the first page of the app, and with `isEnd` nothing comes after that. What the app stumbles over later it tells by itself. */
  const failed = (text, stack = '', isEnd = false) => {
    if (!start || (start.problem && !isEnd)) return
    Object.assign(start, { problem: text.split('\n\nDart stack trace')[0].trim() || 'неизвестная ошибка', files: filesIn(stack) })
    clearTimeout(still)
    still = setTimeout(stop, isEnd ? 0 : STILL, 'failed')
  }
  addEventListener('error', ({ error, message }) => failed(String(error?.message ?? message), error?.stack))
  addEventListener('unhandledrejection', ({ reason }) => failed(String(reason?.message ?? reason), reason?.stack))
  begin(false)

  /** The page hears of every code that is going to run a moment before it does. */
  const learn = ({ version, files, wears: worn, gone: words = [] }) => {
    // It may be told more of the code that runs already, and then nothing is left to wait for.
    if (!versions.has(version)) bare()
    gone = new Map(words)
    filled = words.flatMap(([, , was, is, others]) => (was ? [fill(was, is, others)] : []))
    const told = Object.fromEntries(Object.entries(files).map(([file, places]) => [file, new Map(places.map((place) => [place.at, place]))]))
    versions.set(version, { ...[...versions.values()].at(-1), ...told })
    wears = { ...wears, ...worn }
    for (const old of [...versions.keys()].slice(0, -MANY)) versions.delete(old)
    show(...last)
  }
  /** By this number the editor knows the page. It lets an app that is on its way come up before it sends it newer code. */
  const number = Math.random().toString(36).slice(2)
  const here = () => fetch(`/__tasweer/flutter/there?page=${number}`, { method: 'POST' }).catch(() => {})
  /** The newest code that is known to run. A page that has lost the tool, after a long sleep of the computer for instance, hears nothing of it and has to begin anew. */
  let newest = 0
  let late = 0
  const follow = () => {
    clearTimeout(late)
    // One that is only beginning takes its time.
    if (document.hidden || last[1] >= newest || start) return
    late = setTimeout(() => {
      if (last[1] < newest) app ? location.reload() : follow()
    }, LATE)
  }
  document.addEventListener('visibilitychange', follow)

  const NEWS = {
    places: learn,
    problem({ text, isError }) {
      bare()
      wrong.isError = isError
      flag('code', text)
    },
    reload: () => location.reload(),
    /** There is no app, for none could be made with the code that is there, or that `isTried` once more right now. Of a `isLack` only the person can be rid. */
    unbuilt({ problem, isLack, isTried }) {
      clearTimeout(still)
      start = { state: isTried ? 'builds' : 'unbuilt', problem, isLack, files: [], said: [] }
      wrong.code = null
      flag('app', isTried ? null : problem)
      // Beside the editor nobody else would say it.
      if (parent === window && document.body.dataset.tasweer === 'unbuilt') document.body.textContent = isTried ? 'Приложение собирается, это может занять минуту.' : `Приложение не собирается. ${problem}`
    },
    pictures({ names }) {
      for (const name of names) renewed.set(`/assets/${name}`, (renewed.get(`/assets/${name}`) ?? 0) + 1)
      app?.forget()
      show(...last)
    },
    letters: () => bring(true),
    starts() {
      starts++
      tasweerStarts.look()
      hide()
    },
    ran({ version }) {
      newest = version
      if (tasweerStarts.isFull) return location.reload()
      // An app that has never come to its first page has nothing to draw anew.
      if (start && start.state !== 'comes') again(newest)
      follow()
    },
  }
  /**
   * The line that the news come by. It is no stream of events: such a stream takes one of the six lines that a browser has to a server for as long as it is open,
   * and an app that gets new code needs some of them for that.
   */
  let line = null
  const connect = () => {
    const mine = (line = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/__tasweer/flutter/news?page=${number}`))
    mine.addEventListener('message', ({ data }) => {
      const [name, told] = JSON.parse(data)
      NEWS[name](told)
    })
    // One that was lost is made anew, and the app was there all the time.
    mine.addEventListener('open', () => app && here())
    mine.addEventListener('close', () => setTimeout(() => line === mine && connect(), 1000))
  }
  connect()
  addEventListener('pagehide', () => {
    line.close()
    line = null
  })
  addEventListener('pageshow', () => line ?? connect())

  /** A share of the screen is counted in these: how many pixels one per cent of a side is. */
  const measure = () => {
    for (const [name, size] of [['vw', innerWidth], ['vh', innerHeight]]) document.documentElement.style.setProperty(`--tasweer-unit-${name}`, String(size / 100))
  }
  measure()
  addEventListener('resize', measure)

  window.tasweerMirror = {
    show(json, version) {
      if (start) {
        clearTimeout(still)
        start = null
        flag('app')
      }
      if (!isOther) return show(json, version)
      leaveAll()
      show(json, version, true)
    },
    theme(json) {
      for (const [name, value] of Object.entries(JSON.parse(json))) document.documentElement.style.setProperty(name, value)
    },
    /** @param {boolean | null} next null leaves it to the computer */
    dark(next) {
      const was = scheme.matches
      isDark = next
      if (scheme.matches !== was) scheme.dispatchEvent(new MediaQueryListEvent('change', { media: DARK, matches: scheme.matches }))
      app?.turn()
    },
    get isDark() {
      return isDark
    },
    /** All colours that the app has painted its page with, and the fonts of its words. */
    get seen() {
      return JSON.parse(app?.seen() ?? '{ "grounds": [], "inks": [], "lines": [], "fonts": [] }')
    },
    fault,
    /** An app calls its pages what it likes, and not all of that is an address of this one: `//cart` would be the page of another server. */
    address(path) {
      const own = path.replace(/^\/+/, '/')
      if (URL.canParse(own, document.baseURI) && new URL(own, document.baseURI).origin === location.origin) history.replaceState(history.state, '', own)
    },
    set app(next) {
      tasweerStarts.leave()
      isLeaving = false
      isOther = Boolean(app)
      app = next
      begin(true)
      here()
    },
    failed,
    said(line) {
      if (start) start.said = [...start.said, line].slice(-MANY_LINES)
    },
    go: (path) => app?.go(path),
    photo: (dom) => photoOf(dom.getBoundingClientRect()),
    lift,
    leave,
    get problem() {
      return wrong.code ?? wrong.app
    },
    get unbuilt() {
      return wrong.code === null ? null : wrong.isError ? 'error' : 'lack'
    },
    /** An app that starts again has its last picture over it for so long. */
    get start() {
      return start?.state === 'comes' && isOther ? null : start
    },
    /** Whether a window over the page was opened before the last edit of it, and whether it is known how to open it again. */
    get behind() {
      return wrong.old && (wrong.old.opener ? 'opens' : 'closes')
    },
    reopen,
  }
})()
