import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.location = { origin: 'http://localhost:5173' }
const { SITE } = await import('../src/lib/api.ts')
const { isAmong, learnPages, learnRoutes, pageName, pageOf, pagesOf, placeName } = await import('../src/lib/search.ts')

/** An element with one phrase, which is as many texts as there are parts in it. */
const said = (phrase) => {
  const childNodes = phrase.split('|').map((nodeValue) => ({ nodeType: 3, nodeValue }))
  childNodes.forEach((text, i) => (text.previousSibling = childNodes[i - 1] ?? null))
  return { nodeType: 1, childNodes }
}
/** A page with links, as much of it as is looked at. The parts of a heading follow each other, and a line is a new one after "\n". */
const page = (at, parts, links) => ({
  location: { pathname: SITE + at.slice(1) },
  querySelector: () => (parts ? { nodeType: 1, innerText: parts.join('').replaceAll('|', ''), childNodes: parts.map(said) } : null),
  querySelectorAll: () => links.map(([pathname, textContent, menu = false, { ariaLabel = null, title = '' } = {}]) => ({
    origin: location.origin, pathname: SITE + pathname.slice(1), textContent, ariaLabel, title, hasAttribute: () => false, closest: () => (menu ? {} : null),
  })),
})

test('a page is called as in the menus, then by its own heading, then by a link to it', () => {
  learnPages(page('/board', ['  Main board '], [['/board', 'Money →'], ['/orders', '+ All orders'], ['/orders', 'Orders', true], ['/map', '', true, { ariaLabel: 'Map' }], ['/log', '→']]))
  assert.equal(pageName('/board?tab=1'), 'Main board')
  assert.equal(pageName('/orders'), 'Orders')
  assert.equal(pageName('/map'), 'Map')
  assert.equal(pageName('/log'), undefined)
  // The heading comes with the data, and the last one is the right one.
  learnPages(page('/orders/7', ['Loading'], []))
  learnPages(page('/orders/7', ['Order', '#|7', '\nLate'], [['/orders/8', 'Order 8 ›']]))
  assert.equal(pageName('/orders/7'), 'Order #7')
  assert.equal(pageName('/orders/8'), 'Order 8')
  assert.deepEqual(pagesOf([], '/orders/7'), ['/orders', '/map', '/board', '/orders/7', '/orders/8'])
})

test('a page that is being loaded anew has no address, and still tells what its links are called', () => {
  learnPages({ ...page('/plans', ['Plans'], [['/plans/3', 'Third plan']]), location: null })
  assert.deepEqual([pageName('/plans'), pageName('/plans/3')], [undefined, 'Third plan'])
})

test('an address without a name is told without its keys', () => {
  assert.equal(placeName('/people/11111111-1111-4111-8111-111111111111/bills/cm5x0k3zt0001la08h2d9f3qv?tab=2'), '/people/…/bills/…')
  assert.equal(placeName('/orders/120045/print'), '/orders/…/print')
  assert.equal(placeName('/settings/notifications-of-the-team/42'), '/settings/notifications-of-the-team/42')
  assert.equal(placeName('/board'), 'Main board')
})

test('страница с открытым концом адреса открывается там, где её уже видели', () => {
  const all = (...routes) => pagesOf(routes, '/')
  assert.ok(all('/docs/:slug*').includes('/docs'), 'начало раздела есть и без продолжения')
  assert.ok(!all('/blog/:slug+').some((path) => path.startsWith('/blog')), 'а такой страницы самой по себе нет')
  learnPages(page('/', ['Дом'], [['/blog/2026/tea', 'Чай'], ['/docs/start', 'Начало']]))
  assert.ok(all('/blog/:slug+').includes('/blog/2026/tea'))
  assert.deepEqual([pageName('/blog/2026/tea'), pageName('/docs/start')], ['Чай', 'Начало'])
})

test('адрес принадлежит той странице, которая названа точнее', () => {
  learnPages(page('/', null, [['/contacts', 'Контакты'], ['/teas/new', 'Новый чай'], ['/about/team', 'Команда']]))
  // Пока о сайте ничего не известно, подходит любая.
  assert.equal(isAmong(['/teas/:id'], '/teas/new'), true)
  learnRoutes(['/', '/contacts', '/teas/new', '/teas/:id', '/docs', '/docs/:slug*', '/:slug*'])
  assert.deepEqual([isAmong(['/teas/:id'], '/teas/new'), isAmong(['/teas/:id'], '/teas/7'), isAmong(['/teas/:id', '/teas/new'], '/teas/new')], [false, true, true])
  assert.deepEqual(['/', '/contacts', '/teas/7', '/about/team', '/a/b/c'].map((at) => isAmong(['/:slug*'], at)), [false, false, false, true, true])
  assert.deepEqual([isAmong(['/docs/:slug*'], '/docs'), isAmong(['/docs/:slug*'], '/docs/a/b')], [false, true])
  const to = pageOf(['/:slug*'], '/contacts')
  assert.ok(to !== '/contacts' && isAmong(['/:slug*'], to), 'на странице контактов этого нет, а на той, что открывается, есть')
  assert.equal(pageOf(['/docs/:slug*', '/docs'], '/contacts'), '/docs/start')
  learnRoutes([])
})
