import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

globalThis.location = { origin: 'http://localhost:5173' }
const { partsOf } = await import('../src/lib/typing.ts')
const { asShown, likeness } = await import('../src/lib/search.ts')

/** What a person may write in, with the parts of the code in brackets. */
const written = (phrase, shown, isTurned) => partsOf(phrase, shown, isTurned)?.map((part) => (typeof part === 'string' ? part : `[${part.code}=${part.shown}]`)).join('|') ?? null

test('what the code puts into a phrase stays apart from its words', () => {
  assert.equal(written('Осталось {{n}} мест', 'Осталось 5 мест'), 'Осталось |[{{n}}=5]| мест')
  assert.equal(written('Привет, {name}', 'Привет, Анна'), 'Привет, |[{name}=Анна]')
  // Apps of Flutter write it in other ways, too.
  assert.equal(written('Привет, @name!', 'Привет, Анна!'), 'Привет, |[@name=Анна]|!')
  assert.equal(written('{} из {}', '3 из 5'), '[{}=3]| из |[{}=5]')
  assert.equal(written('Товаров: %s', 'Товаров: 25'), 'Товаров: |[%s=25]')
  assert.equal(written('%1$s, %.2f км', 'Чорсу, 2.50 км'), '[%1$s=Чорсу]|, |[%.2f=2.50]| км')
  assert.equal(written('Привет, @name', 'Здравствуйте, Анна'), null)
})

test('a phrase that the code puts into large letters keeps its own', () => {
  assert.equal(written('Осталось {{n}} мест', 'ОСТАЛОСЬ 5 МЕСТ'), null)
  assert.equal(written('Осталось {{n}} мест', 'ОСТАЛОСЬ 5 МЕСТ', true), 'Осталось |[{{n}}=5]| мест')
  assert.equal(written('Привет, {name}', 'ПРИВЕТ, АННА', true), 'Привет, |[{name}=АННА]')
})

test('a sign that only looks like it is a word', () => {
  assert.equal(written('Пишите @tasweer, ответим', 'Пишите @tasweer, ответим'), 'Пишите @tasweer, ответим')
  assert.equal(written('Скидка 50% сегодня', 'Скидка 50% сегодня'), 'Скидка 50% сегодня')
  assert.equal(written('info@tasweer.uz', 'info@tasweer.uz'), 'info@tasweer.uz')
  assert.equal(asShown('Пишите @tasweer, осталось %d'), 'Пишите @tasweer, осталось …')
})

test('a phrase is found on the page whatever is in it', () => {
  assert.equal(asShown('Осталось {{n}} мест'), 'Осталось … мест')
  for (const phrase of ['Осталось {{n}} мест', 'Осталось {} мест', 'Осталось %d мест', 'Осталось @n мест']) assert.ok(likeness(phrase)('Осталось 5 мест'), phrase)
  assert.ok(!likeness('Осталось {} мест')('Осталось 5 дней'))
})
