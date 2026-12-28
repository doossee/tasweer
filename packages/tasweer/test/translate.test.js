import assert from 'node:assert/strict'
import { test } from 'node:test'
import { explain } from '../src/claude.js'
import { open } from './site.js'

const WORDS = {
  ru: { page: { title: 'Платежи', free: 'Свободно {{count}}', save: 'Сохранить', other: 'Отмена', back: 'Назад' } },
  en: { page: { title: 'Payments', free: 'Free {{count}}', save: 'Save', other: 'Cancel', back: 'Back' } },
  uz: { page: { title: 'Toʻlovlar', free: 'Boʻsh {{count}}', save: 'Saqlash', other: 'Bekor qilish', back: 'Orqaga' } },
}
const files = {
  ...Object.fromEntries(Object.entries(WORDS).map(([l, words]) => [`src/locales/${l}.json`, `${JSON.stringify(words, null, 2)}\n`])),
  'src/Page.tsx': `import { t } from './i18n'\nexport function Page() {\n  return (\n    <main>\n      <h1>{t('page.title')}</h1>\n      <p>{t('page.free')}</p>\n      <b>{t('page.save')}</b>\n    </main>\n  )\n}\n`,
}
const change = (locale, name, value, more) => ({ edit: { type: 'locale', space: 'src/locales', path: ['page', name], locale, value, ...more } })
const left = (m) => m.edits.map((e) => [e.locale, e.value, e.left?.join() ?? ''])
const title = (m) => left(m).find(([locale], i) => locale === 'ru' && m.edits[i].path[1] === 'title').slice(1)
const idle = (m) => !m.translation.busy

test('остальные языки отмечены, и Claude переводит их за один раз и одним шагом', async () => {
  const site = await open(
    `await wait(text.includes('Расходы') ? 300 : 0)
    const answer = { 'Выплаты': { en: 'Payouts', uz: 'Toʻlab berish' }, 'Осталось {{count}}': { en: 'Left: {{ count }}', uz: 'Qoldi: {{count}}' }, 'Записать': { en: 'Save', uz: 'Yozish' }, 'Расходы': { en: 'Costs', uz: 'Xarajatlar' } }
    const phrases = [...text.matchAll(/Фраза (\\d+), ключ .*\\nru, новые слова: "(.*)"\\n((?:.*как сейчас.*\\n?)+)/g)].flatMap(([, n, said, rest]) => [...rest.matchAll(/^(\\w+), как/gm)].map(([, language]) => ({ number: Number(n), language, text: answer[said][language] })))
    print({ type: 'result', subtype: 'success', is_error: false, result: '', structured_output: { phrases } })`,
    { files }
  )
  try {
    await site.call('edit', change('ru', 'title', 'Выплаты', { ids: [site.id('h1')] }))
    await site.call('edit', change('ru', 'free', 'Осталось {{count}}'))
    await site.call('edit', change('ru', 'save', 'Записать'))
    // A translation that is put right by hand says nothing about the other languages.
    let model = await site.call('edit', change('uz', 'other', 'Yopish', { aside: true }))
    assert.deepEqual(left(model), [['ru', 'Выплаты', 'en,uz'], ['ru', 'Осталось {{count}}', 'en,uz'], ['ru', 'Записать', 'en,uz'], ['uz', 'Yopish', '']])

    assert.equal((await site.call('translate', {})).translation.busy, true)
    model = await site.until(idle)
    const [asked] = site.told()
    assert.equal(site.told().length, 1)
    assert.equal(asked.args[asked.args.indexOf('--tools') + 1], '')
    assert.match(asked.text, /ru: "Назад", en: "Back", uz: "Orqaga"/, 'фразы рядом говорят, какие слова здесь приняты')
    assert.deepEqual(left(model), [
      ['ru', 'Выплаты', ''], ['ru', 'Осталось {{count}}', 'en'], ['ru', 'Записать', ''], ['uz', 'Yopish', ''],
      ['en', 'Payouts', ''], ['uz', 'Toʻlab berish', ''], ['uz', 'Qoldi: {{count}}', ''], ['uz', 'Yozish', ''],
    ])
    assert.match(model.translation.problem, /не все/, 'перевод, который потерял подстановку, не ставится')
    assert.equal(model.edits[4].id, site.id('h1'))
    assert.equal(model.sessions[0].edits, 4, 'фраза на нескольких языках считается один раз')
    model = await site.call('unstage', { uid: model.edits.map((e) => e.uid).slice(2, 3) })
    assert.deepEqual(left(model).map(([locale, value]) => `${locale} ${value}`), ['ru Выплаты', 'ru Осталось {{count}}', 'uz Yopish', 'en Payouts', 'uz Toʻlab berish', 'uz Qoldi: {{count}}'], 'переводы уходят вместе со словами, с которых сделаны')
    await site.call('undo', {})

    // Other words need another translation.
    model = await site.call('edit', change('ru', 'title', 'Расходы'))
    assert.deepEqual(title(model), ['Расходы', 'en,uz'])
    await site.call('translate', {})
    await site.call('edit', change('ru', 'title', 'Траты'))
    model = await site.until(idle)
    assert.deepEqual(title(model), ['Траты', 'en,uz'], 'пока Claude переводил, слова стали другими')
    for (let i = 0; i < 2; i++) await site.call('undo', {})
    model = await site.call('undo', {})
    assert.deepEqual(title(model), ['Выплаты', 'en,uz'], 'все переводы ушли одним шагом')
    assert.equal(model.edits.length, 4)
  } finally {
    await site.close()
  }
})

test('у отдельной фразы копии свои переводы, и каждый снимается сам', async () => {
  const site = await open(`print({ type: 'result', subtype: 'success', is_error: false, result: 'Вот: {"phrases":[{"number":1,"language":"en","text":"Print"},{"number":1,"language":"uz","text":"Chop etish"}]}' })`, { files })
  try {
    const { select } = await site.call('edit', { edit: { type: 'duplicate', id: site.id('b'), name: 'Сохранить' } })
    let model = await site.call('edit', change('ru', 'save', 'Печать', { ids: [select] }))
    const seen = (m) => m.edits.filter((e) => e.type === 'locale' && !e.quiet).map((e) => [e.path[1], e.locale, e.value, e.left?.join() ?? ''])
    assert.deepEqual(seen(model), [['save2', 'ru', 'Печать', 'en,uz']])
    await site.call('translate', {})
    model = await site.until(idle)
    assert.deepEqual(seen(model), [['save2', 'ru', 'Печать', ''], ['save2', 'en', 'Print', ''], ['save2', 'uz', 'Chop etish', '']])
    model = await site.call('unstage', { uid: model.edits.find((e) => e.value === 'Print').uid })
    assert.deepEqual(seen(model), [['save2', 'ru', 'Печать', 'en'], ['save2', 'uz', 'Chop etish', '']])
    assert.equal(model.edits.find((e) => e.locale === 'en').value, 'Save')
    model = await site.call('unstage', { uid: model.edits.find((e) => e.value === 'Печать').uid })
    assert.deepEqual(model.edits.map((e) => e.type), ['duplicate'])
  } finally {
    await site.close()
  }
})

test('лимит Claude назван по-русски и со временем этого компьютера', () => {
  const said = (when) => explain(`You've hit your limit · resets ${when}`)
  assert.equal(said('5pm'), 'Лимит Claude исчерпан. Снова заработает в 17:00.')
  assert.equal(said('12:30am (Asia/Tashkent)'), 'Лимит Claude исчерпан. Снова заработает в 0:30.')
  assert.equal(said('Oct 9 at 9am (Asia/Tashkent)'), 'Лимит Claude исчерпан. Снова заработает 9 октября в 9:00.')
  assert.equal(said('Jan 2, 2027, 12pm'), 'Лимит Claude исчерпан. Снова заработает 2 января в 12:00.')
  assert.equal(explain('API Error: 429 rate_limit_error'), 'Лимит Claude исчерпан. Попробуйте позже.')
  assert.equal(explain('Request timed out'), 'Request timed out')
})
