// What a site says of itself outside of its own pages: the name and the icon in a tab of the browser, and the words and the
// picture that a link to it has in a message. All of that stands in the head of its index.html.
import { domainToUnicode } from 'node:url'
import MagicString from 'magic-string'
import { typeOf } from './assets.js'
import { EditError } from './errors.js'

export const HEAD = 'index.html'
const NO_PLACE = 'В index.html нет места, где сайт рассказывает о себе. Попросите об этом Claude в чате.'

const REST = `(?:[^>"']|"[^"]*"|'[^']*')*`
/** What may stand in a head. The text of a script may look like tags, and a title holds nothing but text. */
const PIECE = new RegExp(`<!--[^]*?(?:-->|$)|<(script|style|noscript|template)\\b${REST}>[^]*?</\\1\\s*>|<title\\b${REST}>([^]*?)</title\\s*>|<(/?[a-z][\\w:-]*)(${REST})>`, 'gi')
const ATTRIBUTE = /([^\s"'>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g
/** With any other tag the head is over. */
const IN_HEAD = /^(html|head|base|link|meta)$/i

const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', bdquo: '„', mdash: '—', ndash: '–', hellip: '…', middot: '·', bull: '•', copy: '©', reg: '®', trade: '™', rarr: '→', larr: '←' }
const sign = (code) => (code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '')
const plain = (text) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, ten, sixteen, name) => (ten ? sign(Number(ten)) : sixteen ? sign(parseInt(sixteen, 16)) : (SIGNS[name] ?? all))).replace(/\s+/g, ' ').trim()
/** Only what would be read as something else is written in another way. */
const coded = (text) => text.replace(/&(?=#?\w+;)/g, '&amp;').replace(/</g, '&lt;')
const quoted = (text, quote = '"') => quote + coded(text).replaceAll(quote, quote === '"' ? '&quot;' : '&#39;') + quote
/** The build puts its own words in here: `%VITE_NAME%`, `<%= title %>`. */
const isWorkedOut = (text) => /%[A-Z_]\w*%|<%|\{\{/.test(text)

/**
 * @typedef {{ name: string, start: number, end: number, open: number, attrs: Map<string, { value: string, start: number, end: number, from: number }> }} Tag `open` is where its name ends
 */

/** @returns {{ tags: Tag[], title: { start: number, end: number, from: number, to: number, text: string } | null }} what a head is made of */
function partsOf(html) {
  const tags = []
  let title = null
  for (const { 0: all, 2: text, 3: name, 4: rest, index: start } of html.matchAll(PIECE)) {
    const end = start + all.length
    if (text !== undefined) {
      const to = end - all.match(/<\/title\s*>$/i)[0].length
      title ??= { start, end, from: to - text.length, to, text }
    }
    if (!name) continue
    if (!IN_HEAD.test(name)) break
    const open = start + 1 + name.length
    const attrs = new Map()
    for (const { 0: whole, 1: key, 2: value = '', index } of rest.matchAll(ATTRIBUTE)) {
      const to = open + index + whole.length
      if (!attrs.has(key.toLowerCase())) attrs.set(key.toLowerCase(), { value: plain(value.replace(/^(["'])([^]*)\1$/, '$2')), start: open + index, end: to, from: to - value.length })
    }
    tags.push({ name: name.toLowerCase(), start, end, open, attrs })
  }
  return { tags, title }
}

const valueOf = (tag, name) => tag?.attrs.get(name)?.value ?? ''
/** `description` of `<meta name="description">` and `og:image` of `<meta property="og:image">`. Some write one instead of the other. */
const keyOf = (tag) => (tag.name === 'meta' ? (valueOf(tag, 'property') || valueOf(tag, 'name')).toLowerCase() : '')
const isLink = (tag, rel) => tag.name === 'link' && valueOf(tag, 'rel').toLowerCase().split(' ').includes(rel)
const metasOf = (tags, keys) => tags.filter((tag) => keys.includes(keyOf(tag)))
const PICTURES = ['og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src']
/** They tell what the picture is like, so with another one they are not true any more. */
const ABOUT = ['og:image:width', 'og:image:height', 'og:image:type', 'og:image:alt', 'twitter:image:alt']
/** The words of a link, the ones that count first. */
const WORDS = { title: ['og:title', 'twitter:title'], description: ['og:description', 'twitter:description'] }
const SITE = ['og:url', 'twitter:url']
const isFar = (address) => /^https?:\/\//i.test(address)

/** Which of several icons a tab shows: a drawing, or else the one that fits the most screens. */
const iconIn = (tags) => {
  const all = tags.filter((tag) => isLink(tag, 'icon') && valueOf(tag, 'href'))
  const size = (tag) => (/\.svg\b|^data:image\/svg/i.test(valueOf(tag, 'href')) ? Infinity : parseInt(valueOf(tag, 'sizes')) || 0)
  return all.sort((a, b) => size(b) - size(a))[0] ?? null
}

/**
 * What the head says. A link has words of its own only when they are other ones, and null stands for what is not there.
 * @returns {{ title: string, description: string, lang: string, link: { title: string | null, description: string | null }, icon: string | null, image: string | null, site: string | null, phone: boolean, fixed: string[] }}
 *   `site` is the address of the site, if it is told, `phone` whether there is an icon for phones, and `fixed` are those that the build works out
 */
export function readHead(html) {
  const { tags, title } = partsOf(html)
  const lang = valueOf(tags.find((tag) => tag.name === 'html'), 'lang')
  const said = { title: plain(title?.text ?? ''), description: valueOf(metasOf(tags, ['description'])[0], 'content') }
  const own = (what) => {
    const text = valueOf(metasOf(tags, WORDS[what])[0], 'content')
    return text && text !== said[what] ? text : null
  }
  const link = { title: own('title'), description: own('description') }
  const image = valueOf(metasOf(tags, PICTURES).find((tag) => valueOf(tag, 'content')), 'content') || null
  const icon = valueOf(iconIn(tags), 'href') || null
  const site = valueOf(metasOf(tags, SITE)[0], 'content') || valueOf(tags.find((tag) => isLink(tag, 'canonical')), 'href')
  const all = { title: title?.text ?? '', description: said.description, icon, image }
  return { ...said, lang, link, icon, image, site: isFar(site) ? site : null, phone: tags.some((tag) => isLink(tag, 'apple-touch-icon')), fixed: Object.keys(all).filter((name) => isWorkedOut(all[name] ?? '')) }
}

/** The same page without what is told of above. Whatever is another there now, the page has to be loaded with it. */
export function restOf(html) {
  const { tags, title } = partsOf(html)
  const names = ['description', 'twitter:card', ...SITE, ...PICTURES, ...ABOUT, ...WORDS.title, ...WORDS.description]
  const lang = tags.find((tag) => tag.name === 'html')?.attrs.get('lang')
  const gone = [...tags.filter((tag) => names.includes(keyOf(tag)) || ['icon', 'apple-touch-icon', 'canonical'].some((rel) => isLink(tag, rel))), title, lang].filter(Boolean)
  let at = 0
  const rest = gone.sort((a, b) => a.start - b.start).map(({ start, end }) => [html.slice(at, start), (at = end)][0])
  return [...rest, html.slice(at)].join('').replace(/\s+/g, ' ')
}

/** Changes a head, and leaves the way it is written as it was. */
class Writer {
  constructor(html) {
    this.html = html
    this.s = new MagicString(html)
    Object.assign(this, partsOf(html))
  }

  /** What a line begins with, when nothing but this tag begins it. */
  lineOf({ start }) {
    return this.html.slice(0, start).match(/(?:^|\r?\n)[ \t]*$/)?.[0] ?? null
  }

  attribute(tag, name, value) {
    const { from, end } = tag.attrs.get(name) ?? {}
    if (!end) this.s.appendLeft(tag.open, ` ${name}=${quoted(value)}`)
    else if (from < end) this.s.overwrite(from, end, quoted(value, this.html[from] === "'" ? "'" : '"'))
    else this.s.appendLeft(end, `=${quoted(value)}`)
  }

  without(tag, name) {
    const { start, end } = tag.attrs.get(name) ?? {}
    if (end) this.s.remove(start - this.html.slice(0, start).match(/\s*$/)[0].length, end)
  }

  remove(tag) {
    const line = this.lineOf(tag)
    const isAlone = line !== null && /^[ \t]*(\r?\n|$)/.test(this.html.slice(tag.end))
    this.s.remove(tag.start - (isAlone ? line.length : 0), tag.end)
  }

  /** Puts tags after one that is there, each on a line of its own if that one has it. */
  add(after, ...lines) {
    const like = this.tags.find((tag) => tag.name === 'meta' || tag.name === 'link')
    const end = !like || this.html.slice(like.end - 2, like.end) === '/>' ? ' />' : '>'
    const near = after ?? this.tags.find((tag) => tag.name === 'head')
    if (!near) throw new EditError(NO_PLACE)
    const line = this.lineOf(near)
    // The first one in a head stands deeper than the head itself.
    const gap = line === null ? '' : near.name === 'head' ? `${line || '\n'}  ` : line || '\n'
    this.s.appendRight(near.end, lines.map((one) => gap + one.replace(/ \/>$/, end)).join(''))
  }

  get lastMeta() {
    return this.tags.findLast((tag) => tag.name === 'meta' && (tag.attrs.has('charset') || keyOf(tag) === 'viewport')) ?? this.tags.findLast((tag) => tag.name === 'meta')
  }
}

const meta = (name, content) => `<meta ${name.startsWith('og:') ? 'property' : 'name'}="${name}" content=${quoted(content)} />`

const change = {
  /** What browsers and those who read the page aloud take its words for. */
  lang(w, value) {
    const tag = w.tags.find((tag) => tag.name === 'html')
    if (!tag) throw new EditError(NO_PLACE)
    w.attribute(tag, 'lang', value)
  },
  title(w, value) {
    const was = plain(w.title?.text ?? '')
    if (!w.title) w.add(w.lastMeta, `<title>${coded(value)}</title>`)
    else if (w.title.from < w.title.to) w.s.overwrite(w.title.from, w.title.to, coded(value))
    else w.s.appendLeft(w.title.to, coded(value))
    for (const tag of metasOf(w.tags, WORDS.title)) if (was && valueOf(tag, 'content') === was) w.attribute(tag, 'content', value)
  },
  description(w, value) {
    const [tag] = metasOf(w.tags, ['description'])
    const was = valueOf(tag, 'content')
    if (!value && tag) w.remove(tag)
    else if (tag) w.attribute(tag, 'content', value)
    else if (value) w.add(w.title ?? w.lastMeta, meta('description', value))
    for (const twin of metasOf(w.tags, WORDS.description)) if (was && valueOf(twin, 'content') === was) (value ? w.attribute(twin, 'content', value) : w.remove(twin))
  },
  linkTitle: (w, value) => words(w, 'title', value),
  linkDescription: (w, value) => words(w, 'description', value),
  /** A tab has one icon from now on, whatever was there for other screens and themes. `touch` is the one of a phone, where there is such. */
  icon(w, value, { touch }) {
    const type = typeOf(value) ?? ''
    const [first, ...others] = w.tags.filter((tag) => isLink(tag, 'icon'))
    if (first) {
      w.attribute(first, 'href', value)
      if (first.attrs.has('type')) type ? w.attribute(first, 'type', type) : w.without(first, 'type')
      for (const name of ['sizes', 'media']) w.without(first, name)
    } else w.add(w.lastMeta, `<link rel="icon"${type && ` type="${type}"`} href=${quoted(value)} />`)
    for (const tag of others) w.remove(tag)
    const [phone, ...more] = touch ? w.tags.filter((tag) => isLink(tag, 'apple-touch-icon')) : []
    if (!phone) return
    w.attribute(phone, 'href', touch)
    for (const name of ['sizes', 'type']) w.without(phone, name)
    for (const tag of more) w.remove(tag)
  },
  /** A message finds the picture only by its whole address, so the address of the site goes before it. */
  image(w, value, { site = '', was, wasSite }) {
    const all = metasOf(w.tags, PICTURES)
    if (value) for (const tag of all) w.attribute(tag, 'content', site + value)
    else for (const tag of [...all, ...metasOf(w.tags, ['twitter:card'])]) w.remove(tag)
    if (value !== was) for (const tag of metasOf(w.tags, ABOUT)) w.remove(tag)
    if (value && !all.length) w.add(w.tags.findLast((tag) => /^(description|og:|twitter:)/.test(keyOf(tag))) ?? w.title ?? w.lastMeta, meta('og:image', site + value), ...(metasOf(w.tags, ['twitter:card']).length ? [] : [meta('twitter:card', 'summary_large_image')]))
    // Other places may say where the site is too.
    if (!wasSite || !site) return
    for (const [tag, name] of [...metasOf(w.tags, SITE).map((tag) => [tag, 'content']), ...w.tags.filter((tag) => isLink(tag, 'canonical')).map((tag) => [tag, 'href'])]) {
      const address = valueOf(tag, name)
      if (address === wasSite || address.startsWith(`${wasSite}/`)) w.attribute(tag, name, site + address.slice(wasSite.length))
    }
  },
}

/** Words that only a link has. Without them it goes by those of the site again. */
function words(w, what, value) {
  const [first, ...others] = metasOf(w.tags, WORDS[what])
  const was = valueOf(first, 'content')
  if (!first) return value ? w.add(w.title ?? w.lastMeta, meta(WORDS[what][0], value)) : undefined
  for (const tag of [first, ...others.filter((tag) => valueOf(tag, 'content') === was)]) value ? w.attribute(tag, 'content', value) : w.remove(tag)
}

/** @param {{ name: string, value: string, touch?: string, site?: string, was?: string, wasSite?: string }} edit `site` goes before the address of a picture, and `wasSite` is what went there before */
export function setHead(html, { name, value, ...more }) {
  const w = new Writer(html)
  change[name](w, value, more)
  return w.s.toString()
}

/** Where the site is, by the whole address of one of its files: `https://a.uz/shop/og.jpg` is og.jpg of https://a.uz/shop. */
export const siteOf = (address, route) => (isFar(address) && address.endsWith(route) ? address.slice(0, -route.length) : null)

/** The addresses that a file may have on the site, when only its whole address is known: the site itself may stand in a folder. */
export function routesOf(address) {
  if (!isFar(address) || !URL.canParse(address)) return []
  const parts = new URL(address).pathname.split('/').slice(1)
  return parts.map((_, i) => `/${parts.slice(i).join('/')}`)
}

/** Free places for sites give each of them a folder. */
const SHARED = /\.(github|gitlab)\.io$/
/**
 * The address of a site out of what a person has typed or pasted, which may be the address of one of its pages. Null for what is no address.
 * @param {string} base the folder that the build is made for
 */
export function plainSite(text, base = '/') {
  const whole = isFar(text.trim()) ? text.trim() : `https://${text.trim()}`
  if (!URL.canParse(whole)) return null
  const { origin, hostname, pathname } = new URL(whole)
  if (!hostname.includes('.')) return null
  const folder = base !== '/' ? base : SHARED.test(hostname) ? (pathname.match(/^\/[^/]+/)?.[0] ?? '') : ''
  return origin + folder.replace(/\/+$/, '')
}
/** `https://кофе.рф`, the way people write it. */
export const spokenSite = (site) => (URL.canParse(site) ? site.replace(new URL(site).hostname, (host) => domainToUnicode(host) || host) : site)
