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

const isElement = (node) => node?.nodeType === ELEMENT
const isWords = (node) => node.nodeType === TEXT
/** Something that only holds others: a whole page, or what is in a template. */
const isHolder = (node) => node.nodeType === DOCUMENT || node.nodeType === FRAGMENT
const isWhole = (node) => isElement(node) && WHOLE.test(node.localName)
const childrenOf = (node) => (isWhole(node) ? [] : [...node.childNodes])
const textOf = (node) => (/^(template|noscript)$/.test(node.localName) ? node.innerHTML : node.textContent)
/** A component has left a comment with its id and its name before what it has drawn. */
const idIn = (node) => (node?.nodeType === COMMENT ? node.data.match(/^tsv:(\S+)/)?.[1] : undefined)
/** The place in the code that a node is from. */
const placeOf = (node) => idIn(node) ?? (isElement(node) ? (node.getAttribute(ID) ?? (node.localName === ISLAND ? idIn(node.previousSibling) : undefined)) : undefined)

/** The name that a node keeps when it moves or changes. Null for one that has none. */
function nameOf(node) {
  const [kind, place] = [isElement(node) ? node.localName : node.nodeType, placeOf(node)]
  if (place !== undefined) return `${kind} ${place}`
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

/**
 * What of a page is the same thing in the page that comes after it.
 * @param {(node: Element) => boolean} isClosed whether something else than Astro looks after what is in this element
 * @returns {{ pairs: Map<Node, Node>, gone: Node[] }} the nodes of the first page by those of the second one, and what of the first is in neither place any more
 */
export function compare(from, to, isClosed = () => false) {
  const look = looks()
  const [pairs, used] = [new Map(), new Set()]
  const [left, fresh] = [[], []]
  const pair = (was, now) => void (pairs.set(now, was), used.add(was))
  const placesIn = (root) => new Set([...all(root)].flatMap((node) => (placeOf(node) === undefined ? [] : nameOf(node))))
  const [before, after] = [placesIn(from), placesIn(to)]
  /** What the code calls by its own name may stand elsewhere now, or have come from there. */
  const mayBe = (was, now) => !after.has(nameOf(was)) && !before.has(nameOf(now))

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
    const isIt = (one, other) => look(one) === look(other) && nameOf(one) === nameOf(other)
    while (olds.length && news.length && isIt(olds[0], news[0])) same(olds.shift(), news.shift())
    while (olds.length && news.length && isIt(olds.at(-1), news.at(-1))) same(olds.pop(), news.pop())
    const found = []
    const seek = (keyOf, isAllowed = () => true) => {
      const [waiting, taken] = [new Map(), new Set()]
      for (const one of olds) if (keyOf(one) !== null) push(waiting, keyOf(one), one)
      news = news.filter((one) => {
        const row = waiting.get(keyOf(one)) ?? []
        const at = row.findIndex((other) => isAllowed(other, one))
        if (at < 0) return true
        const [other] = row.splice(at, 1)
        taken.add(other)
        found.push([other, one])
        return false
      })
      olds = olds.filter((one) => !taken.has(one))
    }
    seek((node) => (nameOf(node) === null ? null : `${look(node)} ${nameOf(node)}`))
    seek(look, mayBe)
    seek(nameOf)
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
    push(alike, `${look(node)} ${nameOf(node)}`, node)
    push(named, nameOf(node), node)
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
 * @param {{ on(event: string, heard: (data: any) => void): void }} hot
 * @param {{ news: string, texts: string, told: string }} names the event that the server tells by, the address for the texts of pages, and the header for the state that the page is shown in
 * @returns {() => void} has the page look for itself what is new
 */
export function start(hot, { news, texts, told }) {
  /** What the page was made of the last time. */
  let made = null
  const parsed = (text) => new DOMParser().parseFromString(text, 'text/html')
  const ran = new Set()
  const taken = (from, live, url) => {
    scriptsOf(from).forEach((one) => ran.add(runOf(one)))
    made = { from, live, url }
  }

  const ask = async (address) => {
    const state = window.tasweerState?.state
    const answer = await fetch(texts + address, { headers: { accept: 'text/html', ...(state && { [told]: state }) }, cache: 'no-store' })
    return answer.ok && /\bhtml\b/.test(answer.headers.get('content-type')) ? parsed(await answer.text()) : null
  }
  const first = async () => {
    const { number, all: children, url } = window.tasweerMade
    const from = await ask(`?${number}`)
    if (!from) throw new Error('The text of the page is not kept any more.')
    taken(from, bind(from, document, (node) => children.get(node) ?? []), url)
  }
  const wait = (time) => new Promise((done) => setTimeout(done, time))
  const once = async () => {
    if (!made) await first()
    const { from, live, url } = made
    // The page with components on their own goes to another address for each of them.
    const { pathname, search } = new URL(window.tasweerStage ? location.href : url)
    const next = () => ask(`${pathname.slice(1)}${search}`)
    let to = await next()
    // The server may not have all of a change yet, such as the articles of a collection. Then it tells of the rest in a moment.
    for (let tried = 0; !to && tried < 3; tried++) {
      await wait(500)
      if (isMore) return
      to = await next()
    }
    // Somebody has gone to another page meanwhile, and that one was made after the change.
    if (made.from !== from) return
    const found = to && compare(from, to, (node) => isAwake(live.get(node)))
    // Without an answer the person has to see what the site has to say.
    if (!to || isWanting(to, found.pairs, ran)) return location.reload()
    const told = []
    made = { from: to, live: change(from, to, live, { found, told }), url }
    document.querySelectorAll('vite-error-overlay').forEach((one) => one.remove())
    // An island takes its time, and puts there what its slots were when it has begun.
    if (told.length) await wait(100)
    if (window.tasweerStage) tasweerStage.drawn = (tasweerStage.drawn ?? 0) + 1
  }
  let going = null
  let isMore = false
  /** Whoever leaves the page has nothing to wait for any more. */
  let isLeft = false
  addEventListener('pagehide', () => (isLeft = true))
  addEventListener('pageshow', () => (isLeft = false))
  const update = () => {
    isMore = true
    going ??= (async () => {
      while (isMore) {
        isMore = false
        await once()
      }
    })().catch((error) => {
      if (isLeft) return
      console.warn('[tasweer]', error)
      location.reload()
    }).finally(() => (going = null))
  }
  hot.on(news, update)

  // A site may go from page to page by itself: then it takes what is on the next one out of its text.
  let next = null
  document.addEventListener('astro:before-swap', ({ newDocument }) => (next = newDocument.cloneNode(true)))
  document.addEventListener('astro:after-swap', () => {
    if (next) taken(next, bind(next, document), location.href)
    next = null
  })
  return update
}
