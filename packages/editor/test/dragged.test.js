import assert from 'node:assert/strict'
import { test } from 'node:test'

const { awayIn } = await import('../src/lib/dragged.ts')

const AT = 'https://shop.test'

test('a picture of a page is told by its tag, and by what the page says of it', () => {
  assert.deepEqual(awayIn(`<meta charset="utf-8"><img id="a" data-src="no.jpg" src="${AT}/tea.jpg?w=200&amp;q=75" alt="Чай &quot;Ассам&quot; > 5 г">`, `${AT}/item/7`), { urls: [`${AT}/tea.jpg?w=200&q=75`], alt: 'Чай "Ассам" > 5 г' })
  assert.deepEqual(awayIn(`<a href="${AT}/item/7"><img alt src='${AT}/tea.jpg'></a>`, ''), { urls: [`${AT}/tea.jpg`], alt: '' })
  assert.deepEqual(awayIn('<img src="data:image/png;base64,AAAA" alt="Чай">', `${AT}/search`), { urls: ['data:image/png;base64,AAAA'], alt: 'Чай' })
  assert.equal(awayIn('<img alt="Чай">', ''), null)
})

test('of the files that a page has for its screens the one that is large enough goes first', () => {
  const urls = (srcset, src = `${AT}/photos/tea.jpg`) => awayIn(`<img src="${src}" srcset="${srcset}">`, '')?.urls
  const [small, large, huge] = [400, 2400, 5000].map((w) => `${AT}/photos/tea-${w}.jpg`)
  assert.deepEqual(urls(`${small} 400w, ${huge} 5000w, ${large} 2400w`), [large, `${AT}/photos/tea.jpg`])
  assert.deepEqual(urls(`${small} 1x, ${large} 2x, ${huge} 3x`)[0], large)
  assert.deepEqual(urls(`${small} 400w`)[0], small)
  // Commas are a part of some addresses.
  assert.deepEqual(urls(`${AT}/w_400,h_300/tea.jpg 400w,${AT}/w_2000,h_1500/tea.jpg 2000w`)[0], `${AT}/w_2000,h_1500/tea.jpg`)
  // A browser gives only one of the addresses whole. The others are read from there when that one is among them.
  assert.deepEqual(urls('tea.jpg 400w, tea-large.jpg 2000w'), [`${AT}/photos/tea-large.jpg`, `${AT}/photos/tea.jpg`])
  assert.deepEqual(urls('/_next/image?url=a.jpg&amp;w=640 1x, /_next/image?url=a.jpg&amp;w=1200 2x', `${AT}/_next/image?url=a.jpg&amp;w=1200`), [`${AT}/_next/image?url=a.jpg&w=1200`])
  assert.deepEqual(urls('../b/tea.jpg 2000w'), [`${AT}/photos/tea.jpg`])
  assert.deepEqual(urls(`${large} 2400w`, 'data:image/gif;base64,R0lG'), [large, 'data:image/gif;base64,R0lG'])
})

test('a link is no picture, unless it leads to one or nothing is said of it', () => {
  const link = `<a href="${AT}/item/7">Чай</a>`
  assert.equal(awayIn(link, `${AT}/item/7`), null)
  assert.deepEqual(awayIn(link, `# Чай\r\n${AT}/tea.PNG?v=2\r\n`), { urls: [`${AT}/tea.PNG?v=2`], alt: '' })
  // Safari gives an address and nothing else.
  assert.deepEqual(awayIn('', `${AT}/item/7`), { urls: [`${AT}/item/7`], alt: '' })
  assert.equal(awayIn('<p>Чай</p>', ''), null)
})
