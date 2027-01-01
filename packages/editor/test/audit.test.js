import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const SITE = 'http://localhost:5173/'
const look = ({ look }) => ({ objectFit: 'fill', backgroundImage: 'none', ...look })
globalThis.location = { origin: SITE.slice(0, -1), href: SITE }
globalThis.window = { getComputedStyle: look }
const { audit } = await import('../src/lib/audit.ts')
const { bentTo, seenUrl, unbentIn } = await import('../src/lib/photos.ts')

const ownerDocument = { baseURI: SITE, defaultView: { getComputedStyle: look } }
const FAR = 'https://example.com'
const FILES = { [`${FAR}/cup?w=1200`]: [1200, 900, 0], [`${FAR}/sent.jpg`]: [1200, 900, 0], '/hero.jpg': [4000, 3000, 4 << 20], '/steam.gif': [900, 700, 5 << 20], '/logo.svg': [40, 40, 300], '/anna.jpg': [400, 400, 7000], '/orders.png': [2880, 1800, 900000] }
const img = (src, width, height, { alt = 'Слова', css, set } = {}) => ({
  localName: 'img', textContent: '', ownerDocument, look: css, width, height, complete: true, naturalWidth: 1,
  getAttribute: (name) => (name === 'src' ? src : null), hasAttribute: (name) => name === 'srcset' && Boolean(set), matches: () => alt !== null,
  getBoundingClientRect: () => ({ width, height }), querySelectorAll: () => [],
})
const page = (blocks, theme = {}) => {
  const [elements, byDom, byId] = [{}, new Map(), new Map()]
  for (const [id, doms] of Object.entries(blocks)) {
    elements[id] = { id, tag: 'img', owner: null, props: {} }
    byId.set(id, doms.map((dom) => ({ id, parent: null, children: [], doms: [dom] })))
    byId.get(id).forEach((node) => byDom.set(node.doms[0], node))
  }
  const all = [...byId.values()].flat()
  return [{ elements, components: {}, edits: [], theme }, { doc: { body: { querySelectorAll: () => all.flatMap(({ doms }) => doms) } }, tree: { roots: all, all, byDom, byId } }]
}

/** Looks until all the pictures have come. */
async function flawsOf(blocks, theme) {
  let [again, asked] = [() => {}, []]
  globalThis.fetch = async (url, { body }) => {
    const { all } = JSON.parse(body)
    // What a server sends the code does not name.
    if (/named/.test(url)) return Response.json({ named: all.map(({ src }) => !/sent/.test(src)) })
    asked = all
    return Response.json({ weights: asked.map((src) => (FILES[src] ? { bytes: FILES[src][2], heavy: FILES[src][2] > 1 << 20 && !/gif/.test(src), ...(/gif/.test(src) && { moves: true }) } : { bytes: null, heavy: false })) })
  }
  globalThis.Image = class {
    set src(src) {
      const [width, height] = FILES[src] ?? []
      setTimeout(() => (width ? (Object.assign(this, { naturalWidth: width, naturalHeight: height }), this.onload()) : this.onerror()))
    }
  }
  const [model, at] = page(blocks, theme)
  for (;;) {
    const settled = new Promise((resolve) => (again = resolve))
    const found = await audit(model, at, () => again())
    if (!found.waits) return { ...found, asked }
    await settled
  }
}

test('each picture of a page is told of for what is wrong with it, and one that is fine is not', async () => {
  const [anna, twin, orders] = [img('/anna.jpg', 1200, 1200, { alt: null }), img('/anna.jpg', 1200, 1200, { alt: null }), img('/orders.png', 352, 160)]
  const { flaws, total, asked } = await flawsOf({
    hero: [img('/hero.jpg', 1000, 750)], steam: [img('/steam.gif', 450, 350)], logo: [img('/logo.svg', 200, 40)], anna: [anna, twin], orders: [orders],
    gone: [img('/gone.jpg', 300, 200)], far: [img(`${FAR}/far.jpg`, 300, 200)], cup: [img(`${FAR}/cup?w=1200`, 600, 450)], sent: [img(`${FAR}/sent.jpg`, 600, 450)], many: [img('/anna.jpg', 1200, 300, { set: true })],
  })
  const told = Object.fromEntries(Object.entries(flaws).map(([flaw, all]) => [flaw, all.map((one) => [one.src, one.doms.length])]))
  assert.deepEqual(told, {
    closed: [['/gone.jpg', 1], [`${FAR}/far.jpg`, 1]],
    heavy: [['/steam.gif', 1], ['/hero.jpg', 1]],
    blurred: [['/anna.jpg', 2]],
    bent: [['/orders.png', 1]],
    far: [[`${FAR}/cup?w=1200`, 1]],
    silent: [['/anna.jpg', 2]],
  })
  assert.equal(total, 11)
  assert.deepEqual(asked, ['/hero.jpg', '/steam.gif', '/logo.svg', '/anna.jpg', '/orders.png', '/gone.jpg'], 'files of others are not in the project')
  assert.deepEqual(flaws.heavy.map(({ light, moves }) => [light, moves]), [[false, true], [true, undefined]])
  assert.deepEqual([flaws.blurred[0].shown, flaws.bent[0].shown], [{ width: 1200, height: 1200 }, { width: 352, height: 160 }])
})

test('a picture is out of shape only when that is seen', () => {
  const photo = { width: 1200, height: 800 }
  const isBent = (width, height, options, file = '/a.jpg') => bentTo(img(file, width, height, options), file, photo) !== null
  assert.deepEqual([isBent(600, 400), isBent(601, 400), isBent(24, 17), isBent(0, 0)], [false, false, false, false])
  assert.deepEqual([isBent(400, 400), isBent(600, 200)], [true, true])
  // One that fills its place, or keeps its shape in it, is as it should be, and a drawing always is.
  assert.deepEqual(['cover', 'contain'].map((objectFit) => isBent(400, 400, { css: { objectFit } })), [false, false])
  assert.equal(isBent(400, 400, {}, '/a.svg'), false)
})

/** What a page has of a picture of React Native: a box with it behind, and the same one over that, unseen. Each tag in between was told the sign of the one in the code. */
function boxed(id, src, told, { size = 'cover', width = 200, height = 60, inside } = {}) {
  const tag = { memoizedProps: { 'data-tsv': id, source: src, ...told }, return: inside ? { memoizedProps: { 'data-tsv': inside, source: src, alt: 'Не о ней' }, return: null } : null }
  const view = { memoizedProps: { 'data-tsv': id, children: [] }, return: tag }
  const box = { localName: 'div', textContent: '', ownerDocument, look: { backgroundImage: `url("${SITE.slice(0, -1)}${src}")`, backgroundSize: size }, offsetWidth: width, offsetHeight: height, '__reactFiber$1': { memoizedProps: {}, return: view } }
  Object.assign(box, { matches: () => false, closest: () => null, hasAttribute: () => false, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ width, height }) })
  box.nextElementSibling = { localName: 'img', src: SITE.slice(0, -1) + src, look: { opacity: '0' }, ownerDocument, previousElementSibling: box }
  return box
}

test('an app on React Native has no words for a picture when its code has none, whatever the page says', async () => {
  const hidden = Object.assign(boxed('hidden', '/anna.jpg', {}), { closest: () => ({}) })
  const { flaws } = await flawsOf({
    bare: [boxed('bare', '/anna.jpg', {})], inner: [boxed('inner', '/anna.jpg', { alt: null }, { inside: 'avatar' })],
    alt: [boxed('alt', '/anna.jpg', { alt: 'Анна' })], label: [boxed('label', '/anna.jpg', { accessibilityLabel: 'Анна' })], empty: [boxed('empty', '/anna.jpg', { alt: '' })],
    quiet: [boxed('quiet', '/anna.jpg', { accessible: false })], behind: [boxed('behind', '/anna.jpg', { children: ['Слова'] })], hidden: [hidden],
  }, { native: true })
  assert.deepEqual(flaws.silent.map(({ key }) => key), ['bare', 'inner'])
})

test('a picture that an app on React Native pulls to its frame is told to fill it', async () => {
  const pulled = { pulled: [boxed('pulled', '/anna.jpg', {}, { size: '100% 100%' })], filled: [boxed('filled', '/anna.jpg', {})], own: [boxed('own', '/anna.jpg', {}, { size: '100% 100%' })] }
  const { flaws } = await flawsOf(pulled, { native: true })
  assert.deepEqual(flaws.bent.map(({ key, shown }) => [key, shown]), [['pulled', { width: 200, height: 60 }], ['own', { width: 200, height: 60 }]])
  const [model, { tree }] = page(pulled)
  model.elements.pulled.props = { resizeMode: 'stretch' }
  const edits = ['pulled', 'own'].map((id) => unbentIn(model, tree, pulled[id][0]))
  assert.deepEqual(edits, [{ type: 'prop', id: 'pulled', name: 'resizeMode', value: 'cover' }, null], 'where the code says it in another way, Claude is asked')
})

test('a file that gets another picture is not mistaken for the one that has been seen', () => {
  const src = '/pies/apple.jpg'
  const seen = (...kept) => seenUrl({ edits: kept.map((kept) => ({ type: 'asset', kept, picture: { src } })) }, src)
  assert.equal(seen(), src)
  const [first, second] = [seen('a.jpg'), seen('a.jpg', 'b.jpg')]
  assert.match(`${first} ${second}`, /a\.jpg.* .*b\.jpg/)
  assert.equal(seen('a.jpg', 'b.jpg'), second)
  // The draft is gone: its picture is in the file now, or the one from before is there again.
  const after = seen()
  assert.notEqual(after, src)
  assert.equal(seen(), after)
  assert.notEqual((seen('a.jpg'), seen()), after)
  assert.equal(seenUrl({ edits: [] }, '/pies/cherry.jpg'), '/pies/cherry.jpg')
})
