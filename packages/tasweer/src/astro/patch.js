// Runs in a page of Astro as a module of its own, so it may import nothing. For every change Astro makes the whole page anew, and by itself
// it would load it again: then a menu that was open and a form that was half filled in are gone. Here the page takes over only what has
// become different. The new text of the page is compared with the one that it was made of, and not with the page as it is now: so all that
// scripts and people have done to it stays.

const [ELEMENT, TEXT, COMMENT, DOCUMENT, FRAGMENT] = [1, 3, 8, 9, 11]
const ID = 'data-tsv'
const [ISLAND, SLOT, PASSED] = ['astro-island', 'astro-slot', 'data-astro-template']
/** What stands in these is one text, and no blocks of the page. */
const WHOLE = /^(script|style|title|textarea|template|noscript)$/
/** What tells an element without an id from others of its kind. */
const NAMES = ['id', 'data-vite-dev-id', 'component-url', 'src', 'name', 'property', 'rel']
/** Some components come later than their page. In the place of each stands a script that asks for it, and before that, behind a comment, what is shown until then. */
const [ASKER, LATER] = ['script[data-island-id]', '[if astro]>server-island-start<![endif]']
/** So long the rest of a page waits for them. */
const SOON = 150

const isElement = (node) => node?.nodeType === ELEMENT
const isWords = (node) => node.nodeType === TEXT
/** Something that only holds others: a whole page, or what is in a template. */
const isHolder = (node) => node.nodeType === DOCUMENT || node.nodeType === FRAGMENT
const isWhole = (node) => isElement(node) && WHOLE.test(node.localName)
const childrenOf = (node) => (isWhole(node) ? [] : [...node.childNodes])
const textOf = (node) => (/^(template|noscript)$/.test(node.localName) ? node.innerHTML : node.textContent)
/** A component has left a comment with its id and its name before what it has drawn, and another one behind that. */
const [MARK, END] = [/^tsv:(\S+)(?: (\S+))?/, '/tsv']
const idIn = (node) => {
  const id = node?.nodeType === COMMENT ? node.data.match(MARK)?.[1] : undefined
  return id && decodeURIComponent(id)
}
/** The place in the code that a node is from. */
const placeOf = (node) => idIn(node) ?? (isElement(node) ? (node.getAttribute(ID) ?? (node.localName === ISLAND ? idIn(node.previousSibling) : undefined)) : undefined)

/** The name that a node keeps when it moves or changes. Null for one that has none. `called` tells how a place is called now. */
function nameOf(node, called) {
  const [kind, place] = [isElement(node) ? node.localName : node.nodeType, placeOf(node)]
  if (place !== undefined) return `${kind} ${called?.get(place) ?? place}`
  const name = isElement(node) && NAMES.find((one) => node.hasAttribute(one))
  return name ? `${kind} ${name}=${node.getAttribute(name)}` : null
}

/** Gives each node a number that is the same for all that look the same. Ids do not count: they are others as soon as lines of the code have moved. Nor does what Astro notes for itself on an island. */
function looks() {
  const [numbers, known] = [new Map(), new Map()]
  const isLook = ({ localName }, { name }) => name !== ID && !(localName === ISLAND && /^(uid|prefix|server-render-time)$/.test(name))
  const said = (node) => {
    if (isHolder(node)) return childrenOf(node).map(look).join()
    if (!isElement(node)) return `${node.nodeType} ${node.nodeType === COMMENT ? node.data.replace(/^tsv:\S+/, 'tsv') : (node.data ?? node.nodeName)}`
    const attributes = [...node.attributes].filter((one) => isLook(node, one)).map(({ name, value }) => `${name}=${JSON.stringify(value)}`)
    return `<${[node.localName, ...attributes.sort()].join(' ')}>${isWhole(node) ? textOf(node) : childrenOf(node).map(look).join()}`
  }
  const look = (node) => {
    if (!known.has(node)) {
      const text = said(node)
      if (!numbers.has(text)) numbers.set(text, numbers.size)
      known.set(node, numbers.get(text))
    }
    return known.get(node)
  }
  return look
}

const push = (map, key, one) => (map.has(key) ? map.get(key).push(one) : map.set(key, [one]))
function* all(node) {
  yield node
  for (const one of childrenOf(node)) yield* all(one)
}

/** The places in the code that a page is made of, for each file in their order, with what stands there. */
function placesIn(root, look) {
  const [files, seen] = [new Map(), new Set()]
  const drawnAt = (mark) => {
    const looked = []
    for (let [node, open] = [mark.nextSibling, 1]; node; node = node.nextSibling) {
      if (idIn(node) !== undefined) open++
      if (node.nodeType === COMMENT && node.data === END && !--open) break
      looked.push(look(node))
    }
    return looked.join()
  }
  for (const node of all(root)) {
    const place = isElement(node) && node.localName === ISLAND ? undefined : placeOf(node)
    const [, file, line, column] = place?.match(/^(.+):(\d+):(\d+)$/) ?? []
    if (!file || seen.has(place)) continue
    seen.add(place)
    const own = () => [...node.attributes].flatMap(({ name, value }) => (name === ID ? [] : `${name}=${value}`)).join() + childrenOf(node).map((one) => (isWords(one) ? one.data : '')).join('')
    const said = isElement(node) ? { kind: node.localName, own: own(), whole: look(node) } : { kind: node.data.match(MARK)[2], own: '', whole: drawnAt(node) }
    push(files, file, { place, at: [Number(line), Number(column)], ...said })
  }
  for (const row of files.values()) row.sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1])
  return files
}

/** So many pairs of places are looked at for one file. */
const MOST = 4_000_000
/**
 * A place is called by its line and column, and it gets those of its neighbour as soon as a line comes before both. So first the places of each file are laid
 * side by side, those together that say the most of the same.
 * @returns {Map<string, string>} how the places of the first page are called in the second one
 */
function callsOf(from, to, look) {
  const called = new Map()
  const [had, has] = [placesIn(from, look), placesIn(to, look)]
  for (const [file, before] of had) {
    let [olds, news] = [before, has.get(file) ?? []]
    const likeness = (was, now) => (was.kind !== now.kind ? 0 : (was.whole === now.whole ? 4 : was.own === now.own ? 2 : 1) + (was.place === now.place ? 0.5 : 0))
    const isIt = (was, now) => was.kind === now.kind && was.whole === now.whole
    const meet = (was, now) => void called.set(was.place, now.place)
    while (olds.length && news.length && isIt(olds[0], news[0])) meet(olds[0], news[0]), ([olds, news] = [olds.slice(1), news.slice(1)])
    while (olds.length && news.length && isIt(olds.at(-1), news.at(-1))) meet(olds.at(-1), news.at(-1)), ([olds, news] = [olds.slice(0, -1), news.slice(0, -1)])
    if (olds.length * news.length > MOST) continue
    const rows = Array.from({ length: olds.length + 1 }, () => new Float32Array(news.length + 1))
    for (let i = olds.length - 1; i >= 0; i--)
      for (let j = news.length - 1; j >= 0; j--) {
        const alike = likeness(olds[i], news[j])
        rows[i][j] = Math.max(rows[i + 1][j], rows[i][j + 1], alike && rows[i + 1][j + 1] + alike)
      }
    for (let i = 0, j = 0; i < olds.length; ) {
      const alike = j < news.length ? likeness(olds[i], news[j]) : 0
      if (alike && rows[i][j] === rows[i + 1][j + 1] + alike) meet(olds[i++], news[j++])
      // Nothing in the new page is this place.
      else if (j >= news.length || rows[i + 1][j] >= rows[i][j + 1]) called.set(olds[i].place, `${olds[i++].place} gone`)
      else j++
    }
  }
  return called
}

/**
 * What of a page is the same thing in the page that comes after it.
 * @param {(node: Element) => boolean} isClosed whether something else than Astro looks after what is in this element
 * @returns {{ pairs: Map<Node, Node>, gone: Node[] }} the nodes of the first page by those of the second one, and what of the first is in neither place any more
 */
export function compare(from, to, isClosed = () => false) {
  const look = looks()
  const called = callsOf(from, to, look)
  const nameWas = (node) => nameOf(node, called)
  const [pairs, used] = [new Map(), new Set()]
  const [left, fresh] = [[], []]
  const pair = (was, now) => void (pairs.set(now, was), used.add(was))
  const namesIn = (root, name) => new Set([...all(root)].flatMap((node) => (placeOf(node) === undefined ? [] : name(node))))
  const [before, after] = [namesIn(from, nameWas), namesIn(to, nameOf)]
  /** What the code calls by its own name may stand elsewhere now, or have come from there. */
  const mayBe = (was, now) => !after.has(nameWas(was)) && !before.has(nameOf(now))

  // What has been found in another place already is not here any more.
  const isHere = (was) => !used.has(was)
  const same = (was, now) => {
    pair(was, now)
    const others = childrenOf(was)
    childrenOf(now).forEach((one, i) => (isHere(others[i]) ? same(others[i], one) : fresh.push(one)))
  }
  const meet = (was, now) => {
    if (look(was) === look(now)) return same(was, now)
    pair(was, now)
    if (isClosed(was)) return
    let [olds, news] = [childrenOf(was).filter(isHere), childrenOf(now)]
    const isIt = (one, other) => look(one) === look(other) && nameWas(one) === nameOf(other)
    while (olds.length && news.length && isIt(olds[0], news[0])) same(olds.shift(), news.shift())
    while (olds.length && news.length && isIt(olds.at(-1), news.at(-1))) same(olds.pop(), news.pop())
    const found = []
    const seek = (keyOf, isAllowed = () => true) => {
      const [waiting, taken] = [new Map(), new Set()]
      for (const one of olds) if (keyOf(one, nameWas) !== null) push(waiting, keyOf(one, nameWas), one)
      news = news.filter((one) => {
        const row = waiting.get(keyOf(one, nameOf)) ?? []
        const at = row.findIndex((other) => isAllowed(other, one))
        if (at < 0) return true
        const [other] = row.splice(at, 1)
        taken.add(other)
        found.push([other, one])
        return false
      })
      olds = olds.filter((one) => !taken.has(one))
    }
    seek((node, name) => (name(node) === null ? null : `${look(node)} ${name(node)}`))
    seek(look, mayBe)
    seek((node, name) => name(node))
    // The rest by its kind, in its order.
    seek((node) => (isElement(node) ? node.localName : String(node.nodeType)), mayBe)
    left.push(...olds)
    fresh.push(...news)
    for (const [other, one] of found) meet(other, one)
  }
  meet(from, to)

  // What has left one place may stand in another now.
  const [alike, named] = [new Map(), new Map()]
  for (const node of left.flatMap((one) => [...all(one)])) {
    if (placeOf(node) === undefined) continue
    push(alike, `${look(node)} ${nameWas(node)}`, node)
    push(named, nameWas(node), node)
  }
  const free = (row) => {
    while (row?.length) if (isHere(row[0])) return row.shift()
      else row.shift()
    return null
  }
  const find = (now) => {
    const was = placeOf(now) === undefined ? null : (free(alike.get(`${look(now)} ${nameOf(now)}`)) ?? free(named.get(nameOf(now))))
    if (was) meet(was, now)
    else childrenOf(now).forEach(find)
  }
  while (fresh.length) find(fresh.shift())
  return { pairs, gone: left.filter(isHere) }
}

/** Which of these may keep their places when the rest is put between them: the longest row of places that go up. */
function staying(places) {
  const [ends, back] = [[], []]
  places.forEach((place, i) => {
    if (place < 0) return
    let at = ends.findIndex((end) => places[end] >= place)
    if (at < 0) at = ends.length
    back[i] = ends[at - 1]
    ends[at] = i
  })
  const stay = new Set()
  for (let i = ends.at(-1); i !== undefined; i = back[i]) stay.add(i)
  return stay
}

/** The slots of an island by their names. What the component shows of them stands in it, and the rest waits in templates. */
const slotsOf = (island) => new Map([...island.querySelectorAll(`${SLOT}, template[${PASSED}]`)].flatMap((one) => (one.parentElement.closest(ISLAND) === island ? [[one.getAttribute('name') || one.getAttribute(PASSED) || 'default', one]] : [])))

/**
 * Finds what on the page each piece of its text has become. Something may have been put between them by then, or taken away.
 * @param {(node: Node) => Node[]} now what stands in a node of the page
 */
export function bind(from, root, now = (node) => [...node.childNodes], live = new Map()) {
  live.set(from, root)
  let [olds, news] = [childrenOf(from), isWhole(from) ? [] : now(root)]
  const isIt = (one, other) => one.nodeType === other.nodeType && (isElement(one) ? one.localName === other.localName && one.getAttribute(ID) === other.getAttribute(ID) : one.nodeType !== COMMENT || one.data === other.data)
  const take = (one, other) => void bind(one, other, now, live)
  while (olds.length && news.length && isIt(olds[0], news[0])) take(olds.shift(), news.shift())
  while (olds.length && news.length && isIt(olds.at(-1), news.at(-1))) take(olds.pop(), news.pop())
  if (!olds.length || !news.length) return live
  // The longest row that both have in common.
  const rows = Array.from({ length: olds.length + 1 }, () => new Uint32Array(news.length + 1))
  for (let i = olds.length - 1; i >= 0; i--) for (let j = news.length - 1; j >= 0; j--) rows[i][j] = isIt(olds[i], news[j]) ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1])
  for (let i = 0, j = 0; i < olds.length && j < news.length; ) {
    if (isIt(olds[i], news[j]) && rows[i][j] === rows[i + 1][j + 1] + 1) take(olds[i++], news[j++])
    else if (rows[i + 1][j] >= rows[i][j + 1]) i++
    else j++
  }
  return live
}

/** Whether an island has come to life. Until then it is what the server has made of it. */
const isAwake = (node) => isElement(node) && node.localName === ISLAND && !node.hasAttribute('ssr')

/**
 * Makes a page into the one that comes after it.
 * @param {Node} from what it was made of
 * @param {Node} to what it is to be made of
 * @param {Map<Node, Node>} live what on the page each node of `from` is
 * @param {{ found?: ReturnType<typeof compare>, told?: Element[] }} [more] what they have in common, and a list for the islands that draw themselves anew after this
 * @returns {Map<Node, Node>} the same for `to`
 */
export function change(from, to, live, { found: { pairs, gone } = compare(from, to, (node) => isAwake(live.get(node))), told = [] } = {}) {
  const now = new Map()
  const page = live.get(from).ownerDocument ?? live.get(from)

  /** Puts a node behind one of these, or before one of the others. A script may have taken them elsewhere: those that are still in their box count first. */
  const put = (node, box, before, after) => {
    const [own, any] = [(one) => one.parentNode === box, (one) => one.parentNode]
    const behind = before.findLast(own) ?? (after.some(own) ? null : before.findLast(any))
    const next = behind ? behind.nextSibling : (after.find(own) ?? after.find(any) ?? null)
    const parent = (behind ?? next)?.parentNode ?? box
    if (next === node || node.contains(parent)) return
    // What moves like this goes on with what it does: a film plays on, and an island does not start anew.
    if (parent.moveBefore && node.isConnected && parent.isConnected) parent.moveBefore(node, next)
    else parent.insertBefore(node, next)
  }

  const attributes = (own, was, next) => {
    for (const name of new Set([...was.getAttributeNames(), ...next.getAttributeNames()])) {
      const [old, value] = [was.getAttribute(name), next.getAttribute(name)]
      if (old === value) continue
      if (name === 'class' && own.getAttribute(name) !== old) {
        const [had, has] = [old, value].map((words) => new Set(words?.split(/\s+/).filter(Boolean)))
        own.classList.remove(...[...had].filter((one) => !has.has(one)))
        own.classList.add(...[...has].filter((one) => !had.has(one)))
        if (!own.classList.length) value === null ? own.removeAttribute(name) : own.setAttribute(name, '')
      } else if (name === 'style' && own.style) {
        const [had, has] = [was.style, next.style]
        const said = (style, one) => `${style.getPropertyValue(one)} ${style.getPropertyPriority(one)}`
        for (const one of [...had]) if (!has.getPropertyValue(one)) own.style.removeProperty(one)
        for (const one of [...has]) if (said(had, one) !== said(has, one)) own.style.setProperty(one, has.getPropertyValue(one), has.getPropertyPriority(one))
        if (!own.style.length) own.removeAttribute(name)
      } else if (value === null) own.removeAttribute(name)
      // A name such as `@click` can be set only like this.
      else own.setAttributeNode(page.importNode(next.getAttributeNode(name), true))
    }
  }

  /**
   * What is in an island belongs to its component, but for its slots: those come from the page. It holds them as they were when it was told of
   * them, and shows them like that whenever it puts them there anew. So it is told of them again, as Astro does it when a page goes on to the next one.
   */
  const island = (own, was, next) => {
    const [had, has, shown] = [was, next, own].map(slotsOf)
    const isAnother = (name) => was.getAttribute(name) !== next.getAttribute(name)
    const isSame = had.size === has.size && [...has].every(([name, slot]) => had.get(name)?.innerHTML === slot.innerHTML)
    // An island that is in one of them would never wake up again.
    const hasOthers = [...has.values()].some((slot) => slot.innerHTML.includes(`<${ISLAND}`))
    const isTold = isAnother('props') || (!isSame && !hasOthers)
    if (['component-url', 'component-export', 'renderer-url', 'client', 'opts'].some(isAnother) || (hasOthers && (isTold || had.size !== has.size))) {
      const fresh = page.importNode(next, true)
      own.replaceWith(fresh)
      own.dispatchEvent(new CustomEvent('astro:unmount'))
      bind(next, fresh, undefined, now)
      return fresh
    }
    for (const name of ['uid', ID]) if (next.hasAttribute(name)) own.setAttribute(name, next.getAttribute(name))
    for (const [name, slot] of has) {
      const box = shown.get(name)
      if (had.has(name) && box?.localName === SLOT) {
        // The server may have shown nothing of it: what has been opened since then is in a template there.
        const [old, fresh] = [had.get(name), slot].map((one) => one.content ?? one)
        // It may have been put there once more since then.
        if (live.get(old) !== box || childrenOf(old).some((one) => live.has(one) && !box.contains(live.get(one)))) bind(old, box, undefined, live)
        for (const [node, dom] of change(old, fresh, live, { told })) now.set(node, dom)
      } else if (isTold) {
        const passed = page.createElement('template')
        passed.setAttribute(PASSED, name === 'default' ? '' : name)
        passed.innerHTML = slot.innerHTML
        own.append(passed)
      }
    }
    if (isTold) {
      told.push(own)
      own.setAttribute('ssr', '')
      own.setAttribute('props', next.getAttribute('props'))
    }
    return own
  }

  const renew = (own, was, next) => {
    now.set(next, own)
    if (isElement(next)) {
      if (isAwake(own)) return island(own, was, next)
      if (isElement(was)) attributes(own, was, next)
      if (isWhole(next)) {
        if (textOf(was) !== textOf(next)) next.localName === 'template' ? (own.innerHTML = textOf(next)) : (own.textContent = textOf(next))
        return own
      }
    } else if (!isHolder(next)) {
      if (was.data !== next.data) own.data = next.data
      return own
    }
    const [olds, news] = [childrenOf(was), childrenOf(next)]
    // Whoever has typed in here may have left other pieces of text than there were.
    if (news.length && [...olds, ...news, ...own.childNodes].every(isWords)) {
      if (was.textContent !== next.textContent && own.textContent !== next.textContent) own.childNodes.length === 1 ? (own.firstChild.data = next.textContent) : (own.textContent = next.textContent)
      if (own.childNodes.length === 1) now.set(news[0], own.firstChild)
      return own
    }
    fill(own, olds, news)
    return own
  }
  const make = (own, next) => {
    now.set(next, own)
    fill(own, [], childrenOf(next))
    return own
  }
  /** Lays out what stands in an element, from the outside to the inside: then nothing has to go into what it holds itself. */
  const fill = (box, olds, news) => {
    const places = new Map(olds.map((one, i) => [one, i]))
    const stay = staying(news.map((one) => places.get(pairs.get(one)) ?? -1))
    const later = news.map((one, i) => (stay.has(i) ? live.get(pairs.get(one)) : null))
    const laid = []
    news.forEach((one, i) => {
      const was = pairs.get(one)
      const own = was ? live.get(was) : page.importNode(one, isWhole(one))
      // A script has taken it away.
      if (!own) return
      const set = () => stay.has(i) || put(own, box, laid, later.slice(i + 1).filter(Boolean))
      // An element with a mind of its own looks into itself as soon as it is on the page.
      const isLate = !was && isElement(own) && own.localName.includes('-')
      if (!isLate) set()
      laid.push(was ? renew(own, was, one) : make(own, one))
      if (isLate) set()
    })
  }
  renew(live.get(from), from, to)

  for (const node of gone) {
    const own = live.get(node)
    own?.remove()
    // A component goes on with what it does until it hears of that.
    if (isElement(own)) for (const one of [own, ...own.querySelectorAll(ISLAND)]) if (one.localName === ISLAND) one.dispatchEvent(new CustomEvent('astro:unmount'))
  }
  return now
}

const askersIn = (root) => [...root.querySelectorAll(ASKER)]
/** The component that a script asks for. */
const askedBy = (script) => script.textContent.match(/_server-islands\/([^/?"']+)/)?.[1]
/**
 * Puts what has come for one of these scripts into its place, as Astro does it. If that is nothing, then what is shown until then stays.
 * @param {Node[] | null} nodes
 */
function settle(script, nodes) {
  if (nodes) {
    window.tasweerLater.clear(script.parentNode, script)
    script.before(...nodes)
  }
  script.remove()
  return nodes
}

/** What of a page is run. Data are no scripts. */
const scriptsOf = (page) => [...page.querySelectorAll('script')].filter(({ type }) => /^(|module|text\/javascript|application\/javascript)$/i.test(type.trim()))
/** A script by its address, or by its text. */
const runOf = (script) => script.getAttribute('src') ?? script.textContent
/**
 * Whether a page needs scripts that it cannot have by itself. One runs only once, and looks for what it works with while it does: so whatever has
 * come later from the same file would lie there dead. An element with a mind of its own wakes up without that.
 * @param {Map<Node, Node>} pairs what of `to` is there already
 */
export function isWanting(to, pairs, ran, isAlive = (name) => Boolean(customElements.get(name))) {
  const scripts = scriptsOf(to)
  if (scripts.some((one) => !ran.has(runOf(one)) || (!pairs.has(one) && !one.hasAttribute('src')))) return true
  const files = scripts.flatMap((one) => one.getAttribute('src')?.match(/^([^?]+)\?(?:.*&)?type=script(?:&|$)/)?.[1] ?? []).map(decodeURI)
  const isFrom = (node) => files.some((file) => file.endsWith(`/${node.getAttribute(ID).replace(/(:[^:]*){2}$/, '').replace(/^(\.\.\/)+/, '')}`))
  const isOwn = (node) => node && (isAlive(node.localName) || isOwn(node.parentElement))
  return files.length > 0 && [...to.querySelectorAll(`[${ID}]`)].some((node) => !pairs.has(node) && isFrom(node) && !isOwn(node))
}

/**
 * Lets the page take over what has changed as soon as the server tells of it.
 * @param {{ on(event: string, heard: (data: any) => void): void, send(event: string, data: any): void }} hot
 * @param {{ news: string, here: string, texts: string, told: string, ping: string }} names the event that the server tells by, the one that a page tells by how old it is,
 *   the address for the texts of pages, the header for the state that the page is shown in, and an address that a server gives an answer at as soon as it runs
 * @returns {() => void} has the page look for itself what is new
 */
export function start(hot, { news, here, texts, told, ping }) {
  /** What the page was made of the last time, and what of that comes later than the rest. */
  let made = null
  const parsed = (text) => new DOMParser().parseFromString(text, 'text/html')
  const ran = new Set()
  const taken = (from, live, url) => (made = { from, live, url, late: askersIn(from).map((script) => ({ script, name: askedBy(script), nodes: null })) })

  /** Puts what has come for a script since then into its place as well, the way it was when it came. */
  const came = (script, live) => {
    const its = window.tasweerLater?.came.get(script.dataset.islandId)
    if (!its) return null
    const box = parsed('').body
    box.append(...its.copies)
    its.copies.forEach((copy, i) => bind(copy, its.nodes[i], (node) => its.all.get(node) ?? [], live))
    askersIn(box).forEach((one) => came(one, live))
    return settle(script, [...box.childNodes])
  }

  const Asking = (async () => {}).constructor
  /** Asks for what a script asks for, and in the same way. Null when that does not come. */
  const sent = async (script) => {
    // Then the page shows what it does until then.
    if (window.tasweerState?.state === 'loading') return null
    const page = parsed('')
    const begin = page.createComment(LATER)
    page.body.append(begin, page.importNode(script, true))
    let answer = null
    const run = new Asking('document', 'replaceServerIsland', script.textContent)
    await run(page, (_, its) => (answer = its)).catch(() => {})
    // Before Astro 5.8 each script does the rest by itself.
    const [own] = askersIn(page)
    if (own && answer?.status === 200 && /^text\/html\b/.test(answer.headers.get('content-type'))) settle(own, [...page.createRange().createContextualFragment(await answer.text()).childNodes])
    if (begin.parentNode) return null
    await Promise.all(askersIn(page).map(async (one) => settle(one, await sent(one))))
    return [...page.body.childNodes]
  }

  const ask = async (address) => {
    const state = window.tasweerState?.state
    const answer = await fetch(texts + address, { headers: { accept: 'text/html', ...(state && { [told]: state }) }, cache: 'no-store' })
    return answer.ok && /\bhtml\b/.test(answer.headers.get('content-type')) ? answer.text() : null
  }
  const first = async () => {
    const { number, all: children, url } = window.tasweerMade
    const text = await ask(`?${number}`)
    if (text === null) throw new Error('The text of the page is not kept any more.')
    const from = parsed(text)
    taken(from, bind(from, document, (node) => children.get(node) ?? []), url)
  }
  const wait = (time) => new Promise((done) => setTimeout(done, time))
  /** Loads the page anew. A server that is just starting anew answers nobody, and then there would be a page of the browser about that. */
  const reload = async () => {
    while (!(await fetch(ping, { cache: 'no-store' }).then(() => true, () => false))) await wait(300)
    location.reload()
  }
  /** Has what has come since then stand in what the page was made of too. */
  const catchUp = () => {
    window.tasweerLater?.look()
    for (const one of made.late) if (one.script) one.nodes ??= came(one.script, made.live)
  }
  /** @param {(Node[] | null)[]} given what has come for the scripts in this text that ask for something */
  const show = async (text, given) => {
    catchUp()
    const { from, live, url } = made
    const to = parsed(text)
    const late = askersIn(to).map((script, i) => {
      const hints = [...to.querySelectorAll('link[rel="preload"][as="fetch"]')]
      hints.filter((one) => script.textContent.includes(one.getAttribute('href'))).forEach((one) => one.remove())
      return { name: askedBy(script), nodes: settle(script, given[i]) }
    })
    scriptsOf(from).forEach((one) => ran.add(runOf(one)))
    const found = compare(from, to, (node) => isAwake(live.get(node)))
    if (isWanting(to, found.pairs, ran)) return reload()
    const told = []
    made = { from: to, live: change(from, to, live, { found, told }), url, late }
    window.tasweerLater?.skip()
    document.querySelectorAll('vite-error-overlay').forEach((one) => one.remove())
    // An island takes its time, and puts there what its slots were when it has begun.
    if (told.length) await wait(100)
    if (window.tasweerStage) tasweerStage.drawn = (tasweerStage.drawn ?? 0) + 1
  }
  const once = async () => {
    if (!made) await first()
    const { from, url } = made
    // The page with components on their own goes to another address for each of them.
    const { pathname, search } = new URL(window.tasweerStage ? location.href : url)
    const next = () => ask(`${pathname.slice(1)}${search}`)
    let text = await next()
    // The server may not have all of a change yet, such as the articles of a collection. Then it tells of the rest in a moment.
    for (let tried = 0; text === null && tried < 3; tried++) {
      await wait(500)
      if (isMore) return
      text = await next()
    }
    const askers = text === null ? [] : askersIn(parsed(text))
    const all = Promise.all(askers.map(sent))
    const isSoon = !askers.length || (await Promise.race([all.then(() => true), wait(SOON)]))
    // Somebody has gone to another page meanwhile, and that one was made after the change.
    if (made.from !== from) return
    // Without an answer the person has to see what the site has to say.
    if (text === null) return reload()
    if (!isSoon) {
      // While they are on their way, what has stood in their places goes on doing so.
      catchUp()
      const olds = made.late.filter(({ nodes }) => nodes)
      const again = (script) => {
        const at = olds.findIndex(({ name }) => name === askedBy(script))
        return at < 0 ? null : olds.splice(at, 1)[0].nodes.map((one) => one.cloneNode(true))
      }
      await show(text, askers.map(again))
      const { from: soon } = made
      await Promise.race([all, new Promise((done) => (called = done))])
      if (isMore || made.from !== soon) return
    }
    await show(text, await all)
  }
  let going = null
  let isMore = false
  /** Hears that there is more to do. */
  let called = () => {}
  /** Whoever leaves the page has nothing to wait for any more. */
  let isLeft = false
  addEventListener('pagehide', () => (isLeft = true))
  addEventListener('pageshow', () => (isLeft = false))
  const update = () => {
    isMore = true
    called()
    going ??= (async () => {
      while (isMore) {
        isMore = false
        await once()
      }
    })().catch((error) => {
      if (isLeft) return
      console.warn('[tasweer]', error)
      return reload()
    }).finally(() => (going = null))
  }
  hot.on(news, update)
  // Whatever has changed since the page was asked for, it may have come before the page could hear of it.
  if (window.tasweerTurn !== undefined) hot.send(here, { turn: window.tasweerTurn })

  // A site may go from page to page by itself: then it takes what is on the next one out of its text.
  let next = null
  document.addEventListener('astro:before-swap', ({ newDocument }) => (next = newDocument.cloneNode(true)))
  document.addEventListener('astro:after-swap', () => {
    if (next) taken(next, bind(next, document), location.href)
    next = null
  })
  return update
}
