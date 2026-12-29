import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { aimOf, allTheirs, colorIn, compared, headOf, optionsOf, saidIn, sharedAim, storyOf, titleOf } = await import('../src/lib/disputes.ts')

const H1 = 'src/Page.tsx:4:7'
const model = {
  theme: { any: true, max: true, spacing: {}, text: { xl: 20, '2xl': 24, '3xl': 30 }, radius: {}, leading: {}, tracking: {}, weight: { bold: 700 }, maxW: {}, shadow: {}, font: {}, screens: {} },
  elements: { [H1]: { id: H1, file: 'src/Page.tsx', tag: 'h1', texts: [{ index: 0, value: 'Выплаты' }], owner: null, component: null, className: null } },
  components: {},
}
const maria = { name: 'Мария Петрова', at: '2026-12-28T10:00:00Z' }
const about = (more) => ({ key: 'k', file: 'src/Page.tsx', line: 4, side: 'mine', id: null, base: null, mine: null, theirs: null, who: maria, ...more })
const said = (value) => ({ said: value, code: String(value) })
const code = (text) => ({ code: text })
const block = (tag, text) => ({ blocks: [{ tag, text }], code: `<${tag}>${text}</${tag}>` })
const update = (...disputes) => ({ about: 'update', disputes })
/** What a card says: its title, its story, and what there is to choose from. */
const card = (d, choice = update(d)) => ({ title: titleOf(model, d).text, story: storyOf(choice, d), options: optionsOf(model, choice, d).map((o) => [o.side, o.text, o.whose]) })

test('a card tells what it is about in the words of the page', () => {
  assert.deepEqual(card(about({ kind: 'text', id: H1, base: said('Платежи'), mine: said('Выплаты'), theirs: said('Приходы') })), {
    title: 'Заголовок 1: текст', story: null, options: [['mine', 'Выплаты', 'ваше'], ['theirs', 'Приходы', 'Мария']],
  })
  const size = about({ kind: 'class', id: H1, changes: { base: { '/fontSize': 'text-xl' }, mine: { '/fontSize': 'text-3xl' }, theirs: { '/fontSize': null } }, mine: code(''), theirs: code('') })
  assert.deepEqual([card(size).title, card(size).options.map((o) => o[1]), saidIn(model, size, 'base')], ['Заголовок 1 «Выплаты»: размер', ['30', 'Убрано'], '20'])
  const phrase = about({ kind: 'value', file: 'locales/ru.json', phrase: { key: 'title', locale: 'ru' }, way: ['title'], mine: said('Акции'), theirs: said('Предложения') })
  assert.deepEqual([titleOf(model, phrase), card(phrase).options.map((o) => o[1])], [{ text: 'Текст', mark: 'ru' }, ['Акции', 'Предложения']])
  assert.deepEqual(card(about({ kind: 'code', mine: code('go(2)'), theirs: code('go(3)') })), { title: 'Код в Page.tsx', story: null, options: [['mine', null, 'ваше'], ['theirs', null, 'Мария']] })
  assert.equal(card(about({ kind: 'lines', file: 'src/index.css', line: 12, mine: code('a {}'), theirs: code('b {}') })).title, 'index.css, строка 12')
})

test('a sentence of an article is told in words, under its heading', () => {
  const words = (text) => ({ said: text, code: `**${text}**` })
  const sentence = about({ kind: 'lines', file: 'src/help.md', line: 8, thing: 'Вход', base: words('Нажмите Войти.'), mine: words('Нажмите Вход.'), theirs: words('') })
  assert.deepEqual([card(sentence), saidIn(model, sentence, 'base')], [{ title: '«Вход»: текст', story: null, options: [['mine', 'Нажмите Вход.', 'ваше'], ['theirs', 'Убрано', 'Мария']] }, 'Нажмите Войти.'])
  assert.deepEqual([titleOf(model, { ...sentence, thing: undefined }).text, saidIn(model, { ...sentence, base: words('') }, 'base')], ['Текст в help.md', null])
  // Only the marks are other ones.
  assert.deepEqual(card(about({ kind: 'lines', file: 'src/help.md', line: 8, thing: 'Вход', mine: code('**Войти**'), theirs: code('_Войти_') })).title, 'help.md, строка 8')
})

test('what is gone, new or a file as a whole is told by what has happened', () => {
  const gone = { kind: 'gone', base: block('section', 'Скидки') }
  assert.deepEqual(card(about({ ...gone, by: 'mine', theirs: block('section', 'Скидки') })), { title: 'Секция «Скидки»', story: 'Вы убрали этот блок, а у коллег он изменился.', options: [['mine', 'Убрать', 'ваше'], ['theirs', 'Оставить', 'Мария']] })
  assert.deepEqual(card(about({ ...gone, by: 'theirs', mine: block('section', 'Акции') })).options, [['mine', 'Оставить', 'ваше'], ['theirs', 'Убрать', 'Мария']])
  assert.deepEqual(card(about({ kind: 'added', mine: block('p', 'Моё'), theirs: block('p', 'Новое') })), {
    title: 'Новое в одном месте', story: 'Здесь новое и у вас, и у коллег.', options: [['both', 'Оставить всё', ''], ['mine', 'Абзац «Моё»', 'ваше'], ['theirs', 'Абзац «Новое»', 'Мария']],
  })
  // Both have put something else in the place of one block.
  assert.deepEqual(card(about({ kind: 'added', base: block('section', 'Скидки'), mine: block('p', 'Моё'), theirs: block('p', 'Новое') })), {
    title: 'Секция «Скидки»', story: 'Вместо этого теперь другое и у вас, и у коллег.', options: [['mine', 'Абзац «Моё»', 'ваше'], ['theirs', 'Абзац «Новое»', 'Мария'], ['both', 'Оставить всё', '']],
  })
  assert.deepEqual(card(about({ kind: 'file', file: 'src/Card.tsx', by: 'theirs' })), { title: 'Файл Card.tsx', story: 'Вы меняли этот файл, а у коллег его уже нет.', options: [['mine', 'Оставить', 'ваше'], ['theirs', 'Убрать', 'Мария']] })
  const picture = about({ kind: 'file', file: 'public/tea.png', picture: true })
  assert.deepEqual([card(picture).title, card(picture).options.map((o) => o[1])], ['Картинка tea.png', [null, null]])
})

test('an order is told by the names of what stands in it', () => {
  const row = (...names) => ({ blocks: names.map((name) => (typeof name === 'string' ? { tag: '', text: name } : name)), code: '' })
  const image = { tag: 'img', text: '' }
  const columns = about({ kind: 'order', base: row('№', 'Имя', 'Почта', 'Статус', 'Ещё'), mine: row('№', 'Почта', 'Имя', 'Статус', 'Ещё'), theirs: row('№', 'Почта', 'Статус', 'Имя', 'Ещё') })
  assert.deepEqual([card(columns), saidIn(model, columns, 'base')], [{ title: 'Порядок в списке', story: null, options: [['mine', 'Имя, Статус', 'ваше'], ['theirs', 'Статус, Имя', 'Мария']] }, 'Почта, Статус'])
  const blocks = about({ kind: 'order', id: H1, base: row('Чай', image), mine: row(image, 'Чай'), theirs: row('Чай', image, 'Кофе') })
  assert.deepEqual([card(blocks).title, card(blocks).options.map((o) => o[1])], ['Заголовок 1 «Выплаты»: порядок', ['Картинка, Чай', 'Чай, Картинка, Кофе']])
  // A thing of a list is no block.
  assert.deepEqual(card(about({ kind: 'gone', by: 'mine', theirs: row('Почта') })), { title: '«Почта»', story: 'Вы это убрали, а у коллег оно изменилось.', options: [['mine', 'Убрать', 'ваше'], ['theirs', 'Оставить', 'Мария']] })
})

test('a colour is told by its name and can be shown', () => {
  const paint = about({ kind: 'class', id: H1, changes: { base: {}, mine: { '/color': 'text-primary' }, theirs: { '/color': 'text-muted-foreground' } } })
  assert.deepEqual([colorIn(paint, 'mine'), colorIn(paint, 'base')], [{ name: 'primary' }, null])
  const token = about({ kind: 'lines', file: 'src/index.css', mine: code('--color-brand: #0b0;'), theirs: code('--color-brand: oklch(0.5 0.1 30);') })
  assert.deepEqual([colorIn(token, 'theirs'), card(token).options.map((o) => o[1]), / на всём сайте$/.test(card(token).title)], [{ value: 'oklch(0.5 0.1 30)' }, ['#0b0', 'oklch(0.5 0.1 30)'], true])
  assert.equal(colorIn(about({ kind: 'lines', mine: code('--gap: 1px;'), theirs: code('--row: 2px;') }), 'mine'), null)
})

test('an icon is told by its name and by what it stands in', () => {
  const icon = (name) => ({ icon: { source: 'lucide-react', name }, code: `<${name} />` })
  const [link, svg] = ['src/Page.tsx:6:3', 'src/Page.tsx:7:5']
  const here = { ...model, elements: { [link]: { id: link, tag: 'a', texts: [{ index: 0, value: 'Зерно' }], owner: null, component: null, className: null }, [svg]: { id: svg, tag: 'Wheat', icon: 'lucide-react', parent: link, texts: [], owner: null, component: null, className: null } } }
  const told = (d) => [titleOf(here, d).text, saidIn(here, d, 'base'), ...optionsOf(here, update(d), d).map((o) => o.text)]
  const three = { base: icon('Wheat'), mine: icon('Leaf'), theirs: icon('Bean') }
  assert.deepEqual(told(about({ kind: 'tag', id: svg, ...three })), ['Ссылка «Зерно»: иконка', 'Wheat', 'Leaf', 'Bean'])
  // In the data, by the thing that has it, or by its name there.
  assert.deepEqual(told(about({ kind: 'value', way: ['icon'], thing: 'Заказы', ...three })), ['«Заказы»: иконка', 'Wheat', 'Leaf', 'Bean'])
  assert.equal(titleOf(here, about({ kind: 'value', way: ['/orders'], ...three })).text, '«/orders»: иконка')
  assert.equal(titleOf(here, about({ kind: 'value', way: ['icon'], ...three })).text, 'Иконка')
  // Anything else that a thing of a list says is told by that thing too.
  assert.equal(titleOf(here, about({ kind: 'value', way: ['to'], thing: 'Заказы', mine: said('/a'), theirs: said('/b') })).text, '«Заказы»: куда ведёт')
})

test('the other side has a name when it is one person', () => {
  const text = { kind: 'text', mine: said('а'), theirs: said('б') }
  const by = (...names) => update(...names.map((name) => about({ ...text, who: name === undefined ? null : { name, at: maria.at } })))
  const whose = (choice) => choice.disputes.map((d) => optionsOf(model, choice, d)[1].whose)
  assert.deepEqual([headOf(by('Мария Петрова')), whose(by('Мария Петрова')), allTheirs(by('Мария Петрова'))], ['Вы и Мария Петрова меняли одно и то же', ['Мария'], 'Везде от коллег'])
  // Two of the same first name.
  assert.deepEqual([headOf(by('Мария Петрова', 'Мария Ли')), whose(by('Мария Петрова', 'Мария Ли'))], ['Вы и коллеги меняли одно и то же', ['Мария Петрова', 'Мария Ли']])
  assert.deepEqual([headOf(by(undefined)), whose(by(undefined))], ['Вы и коллеги меняли одно и то же', ['от коллег']])
  // The person has done it too, on another computer.
  assert.deepEqual([headOf(by(null)), whose(by(null)), allTheirs(by(null))], ['Одно и то же изменилось здесь и на сервере', ['с сервера'], 'Везде с сервера'])
  const waiting = { about: 'edits', disputes: [about({ ...text, who: null })] }
  assert.deepEqual([headOf(waiting), whose(waiting), allTheirs(waiting)], ['Правки ждут вашего решения', ['сейчас в коде'], 'Везде как в коде'])
})

test('what the others changed it for is told once when that was one change, and in each place when it was not', () => {
  const now = new Date(2026, 11, 29, 9, 0)
  const by = (title, hour = 14) => about({ kind: 'text', mine: said('а'), theirs: said('б'), who: { name: 'Мария Петрова', at: new Date(2026, 11, 28, hour, 20).toISOString(), title } })
  const [hero, prices] = [by('feat(home): новый заголовок (#12)'), by('fix: Цены как в магазине', 11)]
  assert.deepEqual([sharedAim(update(hero, hero), now), sharedAim(update(hero, prices), now)], ['«Новый заголовок», вчера в 14:20', null])
  assert.deepEqual([hero, prices].map(aimOf), ['«Новый заголовок»', '«Цены как в магазине»'])
  // Somebody has worked on the file alone, and nobody knows what this very line was for.
  assert.deepEqual([sharedAim(update(hero, by(null)), now), aimOf(by(null)), sharedAim(update(about({ who: null })), now)], [null, null, null])
})

test('in a long text only the new words stand out', () => {
  const was = 'Заказ приедет завтра утром, если вы оформите его до полуночи.'
  const parts = compared('Заказ приедет сегодня утром, если вы оформите его до полудня.', was)
  assert.deepEqual(parts.filter((p) => !p.same).map((p) => p.text.trim()), ['сегодня', 'полудня.'])
  assert.equal(parts.map((p) => p.text).join(''), 'Заказ приедет сегодня утром, если вы оформите его до полудня.')
  // Nothing to look for in a short one, or where hardly a word is left.
  assert.deepEqual(compared('Выплаты за год', 'Платежи за год').length, 1)
  assert.deepEqual(compared('Совсем другие слова о чём-то ещё', was).map((p) => p.same), [false])
})
