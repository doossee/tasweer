import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.location = { origin: 'http://localhost:5173' }
const { misnamed, tongueOf } = await import('../src/lib/tongues.ts')
const { linesOf } = await import('../src/lib/words.ts')

const RU = 'Маленькая кофейня в старом дворе. Зёрна обжариваем сами, пироги печём утром. Menu, Instagram.'
const page = (text, lang = 'en') => ({ body: { innerText: text }, documentElement: { lang } })

test('the language of a text is told by what only it has, and a doubtful one is not told', () => {
  assert.equal(tongueOf(RU), 'ru')
  assert.equal(tongueOf('Кичик қаҳвахона. Биз ўзимиз қовурамиз, ҳар куни очиқмиз.'), 'uz')
  assert.equal(tongueOf("Biz har kuni ochiqmiz. Do'stlar uchun, oila bilan, biz haqida."), 'uz')
  assert.equal(tongueOf('Їжа, кава та випічка щодня. Є місця, їдальня.'), 'uk')
  assert.equal(tongueOf('Small coffee shop in an old yard. We roast the beans ourselves, every day from 8 to 22.'), null)
  assert.equal(tongueOf("O'Reilly's guide to the dog's life. It's 7 o'clock, let's go! The app's settings and the shop's catalog."), null)
  assert.equal(tongueOf('Меню'), null)
  assert.equal(tongueOf(`${RU.repeat(20)} Ҳамза, Ҳилола, Ўткир, Ўғилой`), 'ru')
  assert.equal(tongueOf('Dashboard, Orders, Customers, Settings, Reports, Billing, Integrations. Язык: русский, украинский, казахский, узбекский'), null)
})

test('only a page that is called an English one by mistake is spoken of', () => {
  assert.equal(misnamed(page(RU), { lang: 'en' }), 'ru')
  assert.equal(misnamed(page(RU, 'en-US'), { lang: 'en-US' }), 'ru')
  assert.equal(misnamed(page(RU, ''), { lang: '' }), 'ru')
  assert.equal(misnamed(page(RU, 'ru'), { lang: 'ru' }), null)
  // The code of the site knows better.
  assert.equal(misnamed(page(RU, 'ru'), { lang: 'en' }), null)
  assert.equal(misnamed(undefined, { lang: 'en' }), null)
})

test('changes of what the site is called are told in words', () => {
  const said = (edit) => linesOf({ skin: { corners: [], colors: [] } }, { type: 'head', uid: '1', file: 'index.html', ...edit }).map(({ text }) => text).join()
  assert.equal(said({ name: 'title', value: 'Тёплый угол' }), 'Название сайта: «Тёплый угол»')
  assert.equal(said({ name: 'description', value: '', was: 'Кофейня' }), 'Описание сайта: убрано')
  assert.equal(said({ name: 'icon', value: '/favicon.svg' }), 'Значок сайта')
  assert.equal(said({ name: 'image', value: '/og-image.jpg', was: '' }), 'Картинка для ссылки')
  assert.equal(said({ name: 'image', value: '/og-image.jpg', was: '/og-image.jpg' }), 'Адрес сайта в ссылке')
  assert.equal(said({ name: 'image', value: '', was: '/og-image.jpg' }), 'Ссылка без картинки')
  assert.equal(said({ name: 'lang', value: 'ru' }), 'Язык сайта: русский')
})
