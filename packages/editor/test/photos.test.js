import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

// The window of the editor: nothing of a page that is not in its own window has any look here.
globalThis.window = { getComputedStyle: () => ({ backgroundImage: '' }) }
globalThis.location = { origin: 'http://localhost:5173' }
globalThis.NodeFilter = { SHOW_TEXT: 4 }
const { fileName, isImage, isOneOfMany, isShown, lookAt, onScreens, pictureIn, sourceOf, spotOf } = await import('../src/lib/photos.ts')
const { pictureFiles } = await import('../src/lib/api.ts')

test('a picture in a frame is found, also while its page is being loaded anew', () => {
  for (const defaultView of [{ getComputedStyle: () => ({ backgroundImage: 'none' }) }, null]) {
    const photo = { localName: 'img', textContent: '', ownerDocument: { defaultView } }
    const frame = { localName: 'span', textContent: '', ownerDocument: { defaultView }, querySelectorAll: () => [photo] }
    assert.equal(pictureIn({ doms: [frame] }), photo)
  }
})

test('an app on React Native draws a picture behind its box, and the other one over it is not there for the eyes', () => {
  const src = 'http://localhost:5173/assets/tea.png'
  const looks = new Map()
  const made = (localName, style, more) => { const dom = { localName, textContent: '', ownerDocument: { defaultView: { getComputedStyle: (one) => looks.get(one) } }, previousElementSibling: null, querySelector: () => null, querySelectorAll: () => [], ...more }; looks.set(dom, { backgroundImage: 'none', opacity: '1', ...style }); return dom }
  const drawn = made('div', { backgroundImage: `url("${src}")` })
  const [over, plain] = [made('img', { opacity: '0' }, { src, previousElementSibling: drawn }), made('img', {}, { src })]
  // One that only waits to be shown is a picture like any other.
  const waiting = made('img', { opacity: '0' }, { src, previousElementSibling: made('div') })
  assert.deepEqual([over, plain, waiting].map(isImage), [false, true, true])
  const box = made('div', {}, { querySelectorAll: () => [drawn, over] })
  assert.equal(pictureIn({ doms: [box] }), drawn)
  const model = { elements: { photo: { picture: true }, card: {} } }
  assert.deepEqual(['photo', 'card'].map((id) => isShown(model, { dom: drawn, ids: [id] })), [true, false], 'behind words it is their background')
})

test('a new picture in an app on React Native is told its size, and only a row has something to say of that', () => {
  const asked = (flexDirection, height) => {
    const box = { ownerDocument: { defaultView: { getComputedStyle: () => ({ display: 'flex', flexDirection, paddingLeft: '16px', paddingRight: '16px', alignItems: 'stretch' }) } }, clientWidth: 332, getBoundingClientRect: () => ({ height }) }
    return lookAt({ byId: new Map([['a', [{ doms: [{ parentElement: box }] }]]]) }, { after: 'a' }, [{ width: 800 }], true)
  }
  assert.deepEqual([asked('row', 48), asked('row', 0), asked('column', 400)], [{ room: 150, side: 48 }, { room: 150 }, undefined])
})

test('a drawing of the code is one thing, however many lines it has', () => {
  const ownerDocument = { defaultView: { getComputedStyle: () => ({ backgroundImage: 'none' }) } }
  const svg = { localName: 'svg', textContent: 'Чашка', ownerDocument }
  // Its name is for those who cannot see it, and is no word of the link around it.
  const link = (more = '') => ({ localName: 'a', textContent: `Чашка ${more}`, ownerDocument, querySelectorAll: () => [svg] })
  const isIt = (dom) => dom === svg
  for (const dom of [svg, link()]) assert.equal(pictureIn({ doms: [dom] }, isIt), svg)
  assert.equal(pictureIn({ doms: [link('кофе')] }, isIt), null)
  assert.equal(pictureIn({ doms: [svg] }), null)
})

test('картинка, которую сайт подгоняет под размер страницы, называется как её файл', () => {
  const ownerDocument = { baseURI: 'http://localhost:5173/shop/', defaultView: { getComputedStyle: () => ({ backgroundImage: 'none' }) } }
  const image = (src, attrs = {}) => ({ localName: 'img', ownerDocument, getAttribute: (name) => (name === 'src' ? src : null), hasAttribute: (name) => name in attrs, parentElement: attrs.parent ?? null })
  const at = (src) => sourceOf(image(src))
  assert.equal(at('/_next/image?url=%2Fteas%2Fgreen%20tea.png&w=640&q=75'), '/teas/green tea.png')
  assert.equal(at('/shop/_next/image/?url=%2Fshop%2Ftea.png&w=640&q=75'), '/shop/tea.png')
  assert.equal(at('/_ipx/w_640&f_webp/teas/green.png'), '/teas/green.png')
  assert.equal(at('/shop/_ipx/w_640/https://cdn.tea.ru/green.png'), 'https://cdn.tea.ru/green.png')
  assert.equal(at('https://other.ru/_next/image?url=%2Ftea.png'), 'https://other.ru/_next/image?url=%2Ftea.png', 'на чужом сайте это его дело')
  assert.deepEqual(['tea.png?v=2', '/tea.png#top', 'http://localhost:5173/tea.png', 'blob:http://localhost:5173/1', ''].map(at), ['/shop/tea.png?v=2', '/tea.png', '/tea.png', null, null])
  // What is written out in the code is looked for there as it is.
  const written = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><title>Чай</title></svg>"
  assert.equal(at(written), written)

  // All sizes that the site makes itself come from one file.
  assert.equal(isOneOfMany(image('/_next/image?url=%2Ftea.png&w=640', { srcset: '' })), false)
  assert.equal(isOneOfMany(image('/tea-640.png', { srcset: '' })), true)
  assert.equal(isOneOfMany(image('data:image/gif;base64,R0lGODlhAQABAAAAACH5', { srcset: '' })), true, 'точка вместо картинки, пока та не пришла')
  assert.equal(isOneOfMany(image('/tea.png')), false)
  assert.equal(isOneOfMany(image('/tea.png', { parent: { localName: 'picture' } })), true)

  pictureFiles.set('/_next/static/media/tea.1f3b.png', 'src/assets/tea.png')
  assert.deepEqual([fileName('/_next/static/media/tea.1f3b.png'), fileName('/a/green%20tea.png?v=1')], ['tea.png', 'green tea.png'])
})

test('картинку статьи можно заменить и там, где вокруг неё нет ни одного блока проекта', () => {
  const texts = ['Греем чашку.', 'Заливаем.'].map((nodeValue) => ({ nodeValue, parentElement: { closest: () => null } }))
  const walker = () => {
    let left = { previousNode: [texts[0]], nextNode: [texts[1]] }
    return { previousNode: () => left.previousNode.shift() ?? null, nextNode: () => left.nextNode.shift() ?? null }
  }
  const ownerDocument = { baseURI: 'http://localhost:5173/', createTreeWalker: walker, defaultView: { getComputedStyle: () => ({ backgroundImage: 'url("/fon.png")' }) } }
  const dom = (localName, more) => ({ localName, ownerDocument, parentNode: null, parentElement: null, style: {}, hasAttribute: () => false, getAttribute: (name) => (name === 'src' ? '/cup.png' : null), ...more })
  const tree = { roots: [], all: [], byDom: new Map(), byId: new Map() }
  const cup = dom('img')
  const spot = spotOf(cup, tree)
  assert.deepEqual(spot, { dom: cup, src: '/cup.png', ids: [], beside: { before: ['Греем чашку.'], after: ['Заливаем.'] } })
  assert.deepEqual(onScreens(spot, [tree]), [cup])
  assert.equal(spotOf(dom('div'), tree), null, 'чей это фон, никто не скажет')
})
