// Phrases change on the running page, one by one. To Vite a translation file is a reason to load the page
// anew, and then a window that was open and a form that was half filled in are gone.
import { changesOf, mayHold } from './locales.js'

export const PAGE = 'virtual:tasweer-page'
const NEWS = 'tasweer:phrases'
const LOST = 'tasweer:phrases-lost'
/** A page that a server has made says by this that it hears of changes from now on, and which was the last one before it. */
const HERE = 'tasweer:here'

/** Libraries that keep the words of a page, in the order they are asked. */
const LIBRARIES = ['react-i18next', 'i18next'].map((name) => new RegExp(`/(deps/${name}|node_modules/${name}/dist/es\\w*/(index|${name}))\\.m?js(\\?|$)`))

export class Phrases {
  /** Translation files as the page has them. */
  taken = new Map()
  /** News that the page has not answered with "I cannot". */
  sent = new Map()
  count = 0

  /** @param {{ project(): import('./project.js').Project, modules(): Iterable<{ id: string | null, url: string }>, send(event: string, data: object): void }} host */
  constructor(host) {
    this.host = host
  }

  take(file, code) {
    if (code !== null && mayHold(file)) this.taken.set(file, code)
  }

  /** Tells the page what is said differently in these files. @returns {Set<string>} those that need nothing more */
  tell(files) {
    const { modules, send } = this.host
    const project = this.host.project()
    const done = new Set()
    const known = files.filter((f) => this.taken.has(f))
    if (!known.length) return done
    const loaded = [...modules()]
    const urls = LIBRARIES.flatMap((name) => loaded.find((m) => name.test(m.id ?? ''))?.url ?? [])
    if (!urls.length) return done
    const read = (file) => project.shownText(file)
    const all = project.phrases(read)
    const changes = []
    for (const file of known) {
      const code = read(file)
      const found = code === null ? null : changesOf(file, this.taken.get(file), code, all)
      if (!found) continue
      this.taken.set(file, code)
      done.add(file)
      changes.push(...found)
    }
    if (changes.length) {
      this.sent.set(++this.count, [...done])
      this.sent.delete(this.count - 20)
      send(NEWS, { id: this.count, urls, changes })
    }
    return done
  }

  /** The files of news that a page could make nothing of. Each page may say so, and once is enough. */
  lost(id) {
    const files = this.sent.get(id) ?? []
    this.sent.delete(id)
    return files
  }
}

/** Runs in the page, so it may use nothing from this file. */
function pagePhrases(hot, base, load, news, lost) {
  const at = (tree, way) => way.reduce((o, name) => (o && typeof o === 'object' ? o[name] : undefined), tree)
  const plain = (language) => language.replace('_', '-').toLowerCase()

  /** Where the words of the page keep a phrase. Null when that is not clear. */
  const placesOf = (data, { locale, key, path, from, to }) => {
    const own = Object.keys(data).filter((l) => plain(l) === plain(locale))
    const languages = own.length ? own : Object.keys(data).filter((l) => plain(l).split('-')[0] === plain(locale).split('-')[0])
    const spaces = languages.flatMap((l) => Object.entries(data[l]))
    // This language is not on the page yet: it will come with the new words.
    if (!spaces.length) return Object.keys(data).length ? [] : null
    const boxes = (way) =>
      spaces.flatMap(([space, tree]) => [way, ...(way[0] === space ? [way.slice(1)] : [])].flatMap((own) => {
        const box = own.length ? at(tree, own.slice(0, -1)) : null
        return box && typeof box === 'object' ? [{ box, name: own.at(-1) }] : []
      }))
    const said = boxes(key).filter(({ box, name }) => box[name] === from)
    if (said.length) return said
    if (from === undefined) return null
    // The code may put other names before the phrases of a file than the file itself tells.
    const found = []
    const look = (tree, depth) => {
      const box = at(tree, path.slice(0, -1))
      if (box && typeof box === 'object' && box[path.at(-1)] === from) found.push({ box, name: path.at(-1) })
      if (depth < 6) for (const inner of Object.values(tree)) if (inner && typeof inner === 'object') look(inner, depth + 1)
    }
    for (const [, tree] of spaces) look(tree, 0)
    return found.length === 1 ? found : null
  }

  const count = (words) => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let n = 0
    while (walker.nextNode()) if (walker.currentNode.nodeValue.trim() === words) n++
    return n
  }

  hot.on(news, async ({ id, urls, changes }) => {
    const give = () => hot.send(lost, { id })
    try {
      // With its host, or Vite would add to the address, and that would be another copy of the library.
      const modules = await Promise.all(urls.map((url) => load(new URL(base + url.slice(1), location.href).href)))
      const i18n = modules.map((m) => (m.getI18n ?? m.default?.getI18n)?.() ?? (m.default?.store ? m.default : null)).find((i) => i?.store?.data && i.emit)
      if (!i18n) return give()
      const places = changes.map((c) => placesOf(i18n.store.data, c))
      if (places.includes(null)) return give()
      const watched = changes.flatMap(({ from }) => (from?.trim() ? [{ from: from.trim(), before: count(from.trim()) }] : [])).filter((w) => w.before)
      changes.forEach(({ to }, i) => {
        for (const { box, name } of places[i]) to === undefined ? delete box[name] : (box[name] = to)
      })
      i18n.emit('languageChanged', i18n.language)
      // Words that were taken once, when the code was read, stay as they were.
      for (let wait = 60; watched.length && wait < 1000; wait *= 3) {
        await new Promise((done) => setTimeout(done, wait))
        if (watched.every(({ from, before }) => count(from) < before)) return
      }
      if (watched.length) give()
    } catch {
      give()
    }
  })
}

/** When the page is loaded anew all the same, it stays where it was scrolled to. `leaving` is given what to do before that. */
export function pageScroll(leaving) {
  const KEY = `tasweer-scroll-${window.innerWidth}`
  const wayTo = (el) => {
    const way = []
    for (; el.parentElement; el = el.parentElement) way.unshift([...el.parentElement.children].indexOf(el))
    return way
  }
  leaving(() => {
    const places = [document.documentElement, ...document.body.querySelectorAll('*')].filter((el) => el.scrollTop > 0).map((el) => ({ way: wayTo(el), top: el.scrollTop }))
    sessionStorage.setItem(KEY, JSON.stringify({ href: location.href, places }))
  })
  const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  sessionStorage.removeItem(KEY)
  if (kept?.href !== location.href) return
  let left = kept.places
  const stop = () => (left = [])
  for (const type of ['wheel', 'pointerdown', 'keydown']) addEventListener(type, stop, { once: true, passive: true })
  const until = performance.now() + 5000
  const go = () => {
    left = left.filter(({ way, top }) => {
      const el = way.reduce((o, i) => o?.children[i], document.documentElement)
      if (!el || el.scrollHeight - el.clientHeight < top - 1) return true
      el.scrollTop = top
      return false
    })
    if (left.length && performance.now() < until) setTimeout(go, 50)
  }
  go()
}

/**
 * What a server has made is only a picture until the scripts of the page take it over. They do that with the code that made it: with a change
 * that has come in between they would find another page than their own. So then it starts anew, and it has nothing yet that could get lost.
 */
function pageServed(hot, isTaken, save) {
  hot.on('vite:beforeUpdate', async () => {
    if (window.tasweerTurn === undefined || isTaken()) return
    await window.tasweerTyping
    save()
    location.reload()
    await new Promise(() => {})
  })
}

/**
 * @param {object} [how]
 * @param {string | null} [how.taken] code that tells whether the scripts of a page have taken over what a server has made of it
 * @param {boolean} [how.isTold] whether the page itself asks if it is old already, as soon as it can do something about that
 */
export const pageModule = (base, { taken = null, isTold = false } = {}) => `
if (import.meta.hot) {
  (${pagePhrases})(import.meta.hot, ${JSON.stringify(base)}, (url) => import(/* @vite-ignore */ url), ${JSON.stringify(NEWS)}, ${JSON.stringify(LOST)});
  (${pageScroll})((save) => {
    import.meta.hot.on('vite:beforeFullReload', async () => (await window.tasweerTyping, save()));${taken ? `
    (${pageServed})(import.meta.hot, () => ${taken}, save)` : ''}
  });
  ${isTold ? '' : `if (window.tasweerTurn !== undefined) import.meta.hot.send(${JSON.stringify(HERE)}, { turn: window.tasweerTurn });`}
  // Nothing changes under the hands of somebody who types right on the page. The editor says when it is over.
  import.meta.hot.on('vite:beforeUpdate', () => window.tasweerTyped);
  import.meta.hot.accept()
}
`

export { HERE, LOST }
