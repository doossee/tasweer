import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { findProse, headingOver, picturesIn, piecesOf, proseAt, saidIn, seamIn, sentencesOf, withoutPicture, writeProse } from '../src/prose.js'
import { open } from './site.js'

const HELP = `---
title: Первые шаги
tag: "Помощь"
---
# Первые шаги

1. Откройте адрес в браузере — появится страница (\`/login\`).
2. В поле **Почта** введите выданную вам почту.
3. В поле **Пароль** введите
   пароль. Кнопка *Войти* рядом.

> Нажмите [Войти](/login "вход"),
> и всё &laquo;заработает&raquo; -- сразу.

| Роль | Доступ |
| --- | --- |
| Гость | A \\| B |

\`\`\`sh
npm run войти
\`\`\`
`
/** The line of the file that has become another one when words of a place are changed. */
const turn = (text, was, now, index = 0, file = 'a.md') => {
  const place = findProse(file, text, was)[index]
  const after = writeProse(file, text, place, now)
  // Written words are read in the same way.
  assert.ok(findProse(file, after, now).some((p) => p.start === place.start || p.start === place.start - 1 || p.start === place.start + 1), after)
  return after.split('\n').filter((l) => !text.split('\n').includes(l))
}

test('слова длинного текста находятся там, где их окружает то же, что на странице', () => {
  const files = [['help.md', HELP], ['other.md', 'Нажмите **Войти** и подождите.\n']]
  const at = (text, before, after, prose = true) => proseAt(files, { text, before, after, prose }).map((p) => `${p.file}:${p.line}`)
  assert.deepEqual(at('Войти', ['пароль. Кнопка', 'введите пароль'], ['рядом.', 'Нажмите']), ['help.md:10'])
  assert.deepEqual(at('Войти', ['Нажмите', 'рядом.'], [', и всё «заработает» — сразу.']), ['help.md:12'])
  assert.deepEqual(at('Войти', ['Нажмите'], ['и подождите.']), ['other.md:1'])
  assert.deepEqual(at('В поле', ['введите выданную вам почту.', 'Почта'], ['Пароль', 'введите пароль. Кнопка']), ['help.md:9'])
  // What goes over the end of a line, a quote, and signs that are written in another way.
  assert.deepEqual(at('введите пароль. Кнопка', ['Пароль', 'В поле'], ['Войти']), ['help.md:9'])
  assert.deepEqual(at(', и всё «заработает» — сразу.', ['Войти', 'Нажмите'], ['Роль', 'Доступ']), ['help.md:12'])
  assert.deepEqual(at('A | B', ['Гость', 'Доступ'], []), ['help.md:17'])
  // A title may stand in the text, and once more in what the file tells of itself.
  const first = ['Первые шаги', ['Помощь'], ['Откройте адрес в браузере — появится страница (', '/login']]
  assert.deepEqual([at(...first), at(...first, false), at('Помощь', [], ['Первые шаги'])], [['help.md:5'], ['help.md:2'], ['help.md:3']])
  // By chance the same, a piece of a word, and what stands nowhere.
  assert.deepEqual([at('Войти', ['Меню'], ['Выйти']), at('Пар', ['В поле'], ['введите пароль']), at('Регистрация', [], [])], [[], [], []])
  assert.deepEqual(at('Откройте адрес в браузере — появится страница (', [], []), ['help.md:7'], 'много слов подряд случайно не повторяются')
})

test('новые слова остаются словами, а разметка файла прежней', () => {
  assert.deepEqual(turn(HELP, 'Почта', 'Эл. почта'), ['2. В поле **Эл. почта** введите выданную вам почту.'])
  assert.deepEqual(turn(HELP, 'введите пароль. Кнопка', 'введите новый пароль. Кнопка'), ['   новый пароль. Кнопка *Войти* рядом.'], 'строки файла стоят, где стояли')
  assert.deepEqual(turn(HELP, 'Гость', 'Гость | *все* [1] <b> &amp; a_b _c_'), ['| Гость \\| \\*все\\* \\[1\\] \\<b> \\&amp; a_b \\_c\\_ | A \\| B |'])
  assert.deepEqual(turn('Скидка на всё\n', 'Скидка на всё', '- Скидка на всё'), ['\\- Скидка на всё'])
  assert.deepEqual(turn('Скидка\n', 'Скидка', '1. Скидка {x}'), ['1\\. Скидка {x}'])
  assert.deepEqual(turn('Скидка\n', 'Скидка', '# Скидка {x}', 0, 'a.mdx'), ['\\# Скидка \\{x\\}'])
  assert.deepEqual(turn(HELP, 'npm run войти', 'npm run *войти*'), ['npm run *войти*'], 'в примере кода знаки пишутся как есть')
  assert.deepEqual(turn(HELP, '/login', '/log_in*'), ['1. Откройте адрес в браузере — появится страница (`/log_in*`).'])
  // What a file tells of itself is written so that a colon breaks nothing.
  assert.deepEqual(turn(HELP, 'Помощь', 'Помощь: "всё"'), ['tag: "Помощь: \\"всё\\""'])
  const [title] = findProse('a.md', HELP, 'Первые шаги')
  assert.match(writeProse('a.md', HELP, title, 'Шаги: 1'), /^---\ntitle: "Шаги: 1"\ntag/)
  const about = (was, words) => writeProse('a.md', `---\ntitle: ${was}\n---\n`, findProse('a.md', `---\ntitle: ${was}\n---\n`, 'Чай')[0], words).split('\n')[1]
  assert.deepEqual(['Зелёный чай', 'Yes', 'Чай #1', '- чай', '2026', 'Чай:'].map((words) => about('Чай', words)), ['title: Зелёный чай', 'title: "Yes"', 'title: "Чай #1"', 'title: "- чай"', 'title: "2026"', 'title: "Чай:"'], 'кавычки появляются, только когда без них смысл другой')
  assert.deepEqual([about("'Чай'", 'Мята'), about("'Чай'", "Мята 'Луг'"), about('"Чай"', 'Мята')], ["title: 'Мята'", `title: "Мята 'Луг'"`, 'title: "Мята"'], 'кавычки остаются теми же')
})

const HOME = `---
banner:
  title: "Чай **из Кении** прямо к вам"
  content: >-
    Мы везём чай сами,
    без посредников и наценок.
  button: { label: Смотреть чай, link: /shop }
features:
  - title: Быстро
    slug: Свежо
    price: 990
    points:
      - "По городу"
      - Через «Почту»
    button: { label: Подробнее, link: /about }
  - title: Свежо
    price: 1490
    points: [Из Кении, 'It''s fresh']
    button: { label: Подробнее, link: /care }
---

**Подробнее** о чае читайте ниже.
`
const SORTS = '# Сорта\n- name: Улун\n  note: |\n    Мягкий и\n    сладкий.\n  price: 990\n- name: Пуэр\n  note: Мягкий\n  price: 990\n'
test('слова находятся и в том, что статья говорит о себе до начала, как бы глубоко они ни стояли', () => {
  const at = (text, before, after, prose = false, files = [['home.md', HOME], ['sorts.yml', SORTS]]) => proseAt(files, { text, before, after, prose }).map((p) => `${p.file}:${p.line}${p.name ? ` ${p.name}` : ''}`)
  assert.deepEqual([at('Подробнее', ['Через «Почту»', 'По городу'], ['Свежо']), at('Подробнее', ["It's fresh", 'Из Кении'], [])], [['home.md:15 label'], ['home.md:19 label']])
  assert.deepEqual([at('Свежо', ['Подробнее'], ['1490']), at('По городу', ['Быстро'], []), at('Из Кении', ['Свежо'], ["It's fresh"])], [['home.md:16 title'], ['home.md:13 points'], ['home.md:18 points']], 'слова адреса никто не читает')
  assert.deepEqual(at('Мы везём чай сами, без посредников и наценок.', ['прямо к вам'], ['Смотреть чай']), ['home.md:5 content'])
  // The page makes several texts of one that has marks in it, and a few words of a longer text are the same by chance.
  assert.deepEqual([at('из Кении', ['Чай'], ['прямо к вам']), at('прямо к вам', ['из Кении', 'Чай'], []), at('прямо к вам', ['из Кении'], []), at('посредников', ['Чай'], [])], [['home.md:3 title'], ['home.md:3 title'], [], []])
  assert.deepEqual([at('990', ['Быстро'], ['По городу']), at('990', ['Быстро'], [])], [['home.md:11 price'], []], 'число узнаётся по двум соседям')
  // The same words of a long text are meant when they stand in one on the page.
  assert.deepEqual([at('Подробнее', [], ['о чае читайте ниже.'], true), at('Подробнее', ['1490', 'Из Кении'], [], false)], [['home.md:22'], ['home.md:19 label']])
  assert.deepEqual([at('Мягкий и сладкий.', ['Улун'], ['990']), at('Мягкий', ['Пуэр'], ['990']), at('990', ['Мягкий', 'Пуэр'], [])], [['sorts.yml:4 note'], ['sorts.yml:8 note'], ['sorts.yml:9 price']])
})

test('слова до начала статьи и в YAML пишутся так, как были записаны', () => {
  assert.deepEqual(turn(HOME, 'Чай', 'Кофе'), ['  title: "Кофе **из Кении** прямо к вам"'])
  assert.deepEqual(turn(HOME, 'прямо к вам', 'прямо *к вам* <всем>'), ['  title: "Чай **из Кении** прямо &#42;к вам&#42; &lt;всем>"'], 'знаки остаются словами и в Markdown, и в HTML')
  assert.deepEqual(turn(HOME, 'Мы везём чай сами, без посредников и наценок.', 'Мы везём кофе сами, без посредников.'), ['    Мы везём кофе сами,', '    без посредников.'])
  assert.deepEqual([turn(HOME, 'Из Кении', 'Из Кении, Уганды'), turn(HOME, "It's fresh", "It's not fresh")], [[`    points: ["Из Кении, Уганды", 'It''s fresh']`], ["    points: [Из Кении, 'It''s not fresh']"]])
  assert.deepEqual([turn(HOME, '990', '1090'), turn(HOME, '990', '990 ₽'), turn(HOME, 'Подробнее', 'Ещё', 2)], [['    price: 1090'], ['    price: "990 ₽"'], ['**Ещё** о чае читайте ниже.']])
  assert.deepEqual([turn(SORTS, 'Мягкий и сладкий.', 'Мягкий и *сладкий*: да.', 0, 'sorts.yml'), turn(SORTS, 'Пуэр', 'Пуэр: шу', 0, 'sorts.yml')], [['    *сладкий*: да.'], ['- name: "Пуэр: шу"']])
})

test('длинный текст читается словами, без знаков разметки', () => {
  assert.equal(saidIn(HELP.slice(HELP.indexOf('# Первые'), HELP.indexOf('| Роль'))), [
    'Первые шаги', 'Откройте адрес в браузере — появится страница (/login).', 'В поле Почта введите выданную вам почту.', 'В поле Пароль введите пароль. Кнопка Войти рядом.', 'Нажмите Войти, и всё «заработает» -- сразу.',
  ].join('\n'))
  assert.equal(saidIn('Файл my_file_name, _курсив_, 2 * 3, \\*звезда\\*, ![схема](a.png) и <https://a.b/c>&nbsp;<br/>~~старое~~'), 'Файл my_file_name, курсив, 2 * 3, *звезда*, схема и https://a.b/c старое')
  assert.deepEqual(sentencesOf('Привет. **Как дела?** «Хорошо!» Версия 1.5 готова, т. е. вышла… Всё.\n'), ['Привет.', ' ', '**Как дела?**', ' ', '«Хорошо!»', ' ', 'Версия 1.5 готова, т. е. вышла…', ' ', 'Всё.', '\n'])
  const code = `${HELP}\n## Дальше\n\nКонец.\n`
  const lineOf = (text) => code.split('\n').findIndex((line) => line.includes(text)) + 1
  assert.deepEqual([lineOf('# Первые'), lineOf('Почта'), lineOf('Конец')].map((line) => headingOver(code, line)), ['Первые шаги', 'Первые шаги', 'Дальше'])
  assert.deepEqual([headingOver('---\ntitle: "Помощь"\n---\nТекст.\n', 4), headingOver('```\n# не заголовок\n```\nТекст.\n', 4)], ['Помощь', null])
})

const PLANS = JSON.stringify([{ id: 'Выбрать', name: 'Один', price: 990, perks: ['Чат'], cta: 'Выбрать' }, { id: 2, name: 'Два "ряда"', price: 2, perks: ['Чат', 'Звонок'], cta: 'Выбрать' }], null, 2)
test('слова из файла с данными правятся в своей записи', () => {
  const at = (text, before, after) => proseAt([['plans.json', PLANS]], { text, before, after }).map((p) => `${p.name}:${p.index}`)
  assert.deepEqual(at('Выбрать', ['Чат', 'Один'], ['Два "ряда"', 'Чат']), ['cta:0'], 'номер записи не читают на странице')
  assert.deepEqual(at('Выбрать', ['Звонок', 'Чат'], []), ['cta:1'])
  // The last thing of a list, with nothing of the file after it on the page.
  const cards = [['One', 890], ['Two', 1490], ['Three', 2490]].map(([name, price], id) => ({ id, name, price, cta: 'Choose' }))
  const read = cards.flatMap((card) => [card.name, String(card.price), card.cta])
  for (const [i, text] of [...read.entries()].filter(([, text]) => text === 'Choose')) {
    const [before, after] = [read.slice(Math.max(0, i - 4), i).reverse(), read.slice(i + 1, i + 5)]
    for (const code of [JSON.stringify(cards), JSON.stringify(cards, null, 2)]) assert.deepEqual(proseAt([['a.json', code]], { text, before, after }).map((p) => p.index), [(i - 2) / 3])
  }
  assert.deepEqual(at('Два "ряда"', ['Выбрать'], ['Чат']), ['name:0'])
  assert.deepEqual([at('Чат', ['Нет такого'], []), at('cta', ['Чат'], [])], [[], []])
  // In a long list the search takes no time to speak of, and a word that is everywhere is nobody's.
  const rows = (many) => [['rows.json', JSON.stringify(Array.from({ length: many }, (_, id) => ({ id, name: `Row ${id}`, state: 'Active', note: 'x'.repeat(200) })))]]
  const start = performance.now()
  assert.deepEqual(proseAt(rows(290), { text: 'Active', before: ['Row 7', 'Active', 'Row 6'], after: ['Row 8', 'Active'] }).map((p) => p.index), [7])
  assert.deepEqual(proseAt(rows(4000), { text: 'Active', before: ['Row 7'], after: ['Row 8'] }), [])
  assert.ok(performance.now() - start < 1500)
  // A number stays one for as long as it is one, and is known only by what stands around it.
  assert.deepEqual([at('990', ['Один'], ['Чат']), at('990', [], ['Чат']), at('2', ['Два "ряда"'], ['Чат'])], [['price:0'], [], ['price:0']])
  const [price] = findProse('plans.json', PLANS, '990')
  assert.deepEqual(['890', '890 ₽', '007'].map((now) => JSON.parse(writeProse('plans.json', PLANS, price, now))[0].price), [890, '890 ₽', '007'])
  const [name] = findProse('plans.json', PLANS, 'Два "ряда"')
  assert.equal(JSON.parse(writeProse('plans.json', PLANS, name, 'Три \\ "ряда"'))[1].name, 'Три \\ "ряда"')
})

test('текст из файла правится на сайте, виден сразу и пишется в файл', async () => {
  const files = {
    'src/help.md': HELP,
    'src/plans.json': PLANS,
    'src/sorts.yml': SORTS,
    'src/fold.ts': "export const FOLD = ['Пуэр', 'Свернуть']\n",
    'src/locales/ru.json': '{"enter":"Войти"}',
    'src/Help.tsx': `import help from './help.md?raw'\nimport plans from './plans.json'\nimport sorts from './sorts.yml?raw'\nexport const Help = ({ Markdown }) => <main><Markdown>{help}</Markdown>{plans.map((p) => <b>{p.name}</b>)}</main>\n`,
    'public/news.md': '# Новости\n\nМы открылись **вчера** утром.\n',
  }
  const site = await open('', { files })
  try {
    const { url, root, call } = site
    const text = async (address) => (await fetch(url + address)).text()
    await text('/src/Help.tsx')
    await Promise.all([text('/src/help.md?import&raw'), text('/src/plans.json?import'), text('/src/sorts.yml?import&raw'), text('/src/locales/ru.json?import')])
    const about = { keys: [], files: ['src/Help.tsx'], page: [] }
    const { phrases, literals } = await call('words', { ...about, text: 'Войти', prose: true, before: ['Нажмите', 'рядом.'], after: [', и всё «заработает» — сразу.'] })
    assert.deepEqual([phrases, literals], [[], [{ file: 'src/help.md', index: 1, name: null, line: 12 }]], 'такое же слово в переводах ни при чём')
    const edit = (at, was, value) => call('edit', { edit: { type: 'literal', ...at, was, value }, title: 'Справка' })
    await edit({ file: 'src/help.md', index: 1 }, 'Войти', 'Вход')
    assert.match(await text('/src/help.md?import&raw'), /Нажмите \[Вход\]/)
    assert.match(await text('/src/help.md'), /^---\ntitle: [^]*Нажмите \[Вход\]/, 'и по своему адресу')
    // The same words once more are the same edit.
    const again = await edit({ file: 'src/help.md', index: 0 }, 'Вход', 'Вход в кабинет')
    assert.deepEqual(again.edits.map((e) => e.literal.value), ['Вход в кабинет'])
    const [plan] = (await call('words', { ...about, text: 'Один', before: ['сразу.'], after: ['Два "ряда"'] })).literals
    assert.deepEqual([plan.file, plan.name], ['src/plans.json', 'name'])
    await edit(plan, 'Один', 'Первый')
    assert.match(await text('/src/plans.json?import'), /Первый/)
    // The code has the same word elsewhere, and what is read around it tells that this one is from the data.
    const puer = async (before, after) => (await call('words', { ...about, text: 'Пуэр', before, after })).literals.map(({ file, line }) => `${file}:${line}`)
    assert.deepEqual([await puer(['990', 'Мягкий и сладкий.'], ['Мягкий']), await puer([], ['Свернуть'])], [['src/sorts.yml:7'], ['src/fold.ts:1']])
    await edit({ file: 'src/sorts.yml', index: 0 }, 'Пуэр', 'Шу пуэр')
    assert.match(await text('/src/sorts.yml?import&raw'), /name: Шу пуэр/)
    const [news] = (await call('words', { ...about, text: 'вчера', prose: true, before: ['Мы открылись', 'Новости'], after: ['утром.'] })).literals
    assert.equal(news.file, 'public/news.md')
    await edit(news, 'вчера', 'сегодня')
    assert.match(await text('/news.md'), /\*\*сегодня\*\*/)
    assert.match(fs.readFileSync(path.join(root, 'src/help.md'), 'utf8'), /\[Войти\]/, 'до «Применить» файл прежний')
    await call('apply', {})
    assert.match(fs.readFileSync(path.join(root, 'src/help.md'), 'utf8'), /> Нажмите \[Вход в кабинет\]\(\/login "вход"\),\n/)
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'src/plans.json'), 'utf8'))[0].name, 'Первый')
    assert.equal(fs.readFileSync(path.join(root, 'src/sorts.yml'), 'utf8'), SORTS.replace('Пуэр', 'Шу пуэр'))
    assert.equal(fs.readFileSync(path.join(root, 'public/news.md'), 'utf8'), '# Новости\n\nМы открылись **сегодня** утром.\n')
  } finally {
    await site.close()
  }
})

test('картинки длинного текста читаются так, как их пишут в Markdown', () => {
  const text = `---
title: "Как мы варим"
cover: /images/cover.jpg
gallery:
  - '/images/one.jpg'
  - /images/two.jpg
---
# Кофе

![Зерно \\[свежее\\]](/images/grain.jpg "Зерно") и [![](/thumbs/cup.jpg)](/photos/cup.jpg)

![Чай с мятой](</images/green tea.jpg>) ![](/images/a_(1).jpg) ![](images/my\\_photo.jpg) ![][map]

<figure><img alt="Карта" src="https://a.example/map?w=1&amp;h=2" /></figure>
<Shot image='/images/shot.png' href="/images/big.png" />

[map]: ../map.png "Карта"

Пишется так: \`![](/images/no.jpg)\`.

\`\`\`md
![](/images/neither.jpg)
\`\`\`
`
  const found = picturesIn(text, 'a.md')
  assert.deepEqual(found.map((p) => [p.address, p.about]), [
    ['/images/cover.jpg', 'Как мы варим'], ['/images/one.jpg', 'Как мы варим'], ['/images/two.jpg', 'Как мы варим'],
    ['/images/grain.jpg', 'Зерно \\[свежее\\]'], ['/thumbs/cup.jpg', null], ['/images/green tea.jpg', 'Чай с мятой'], ['/images/a_(1).jpg', null], ['images/my_photo.jpg', null],
    ['https://a.example/map?w=1&h=2', null], ['/images/shot.png', null], ['../map.png', null],
  ])
  assert.deepEqual(found.map((p) => text.slice(p.start, p.end)).filter((words, i) => words !== found[i].address), ['images/my\\_photo.jpg', 'https://a.example/map?w=1&amp;h=2'])
})

test('длинный текст делится на те же куски, что видны на странице', () => {
  const text = `---
title: Кофе
---
# Кофе
Сразу под заголовком,
в две строки.
- зерно
- вода
  и соль

1. Мелем.

   Не спеша.

Подзаголовок
---
> Цитата
> дальше
***
<!-- заметка -->

\`\`\`sh
npm run

кофе
\`\`\`
| а | б |
| - | - |

[map]: /map.png
`
  assert.deepEqual(piecesOf(text).map(({ start, end }) => text.slice(start, end)), [
    '# Кофе', 'Сразу под заголовком,\nв две строки.', '- зерно\n- вода\n  и соль', '1. Мелем.', '   Не спеша.', 'Подзаголовок\n---', '> Цитата\n> дальше', '***', '\`\`\`sh\nnpm run\n\nкофе\n\`\`\`', '| а | б |\n| - | - |',
  ])
  assert.equal(piecesOf('<!-- a -->\n'.repeat(60) + 'Кофе').length, 1, 'много заметок подряд читаются сразу')
})

test('место между кусками текста узнаётся по словам и картинкам вокруг', () => {
  const isIt = (file, address, src) => address === src
  const files = [['help.md', HELP], ['b.md', '# Меню\n\nНажмите [Войти](/login).\n\n![](/a.png)\n\n![](/b.png)\n\nГотово\n\nНажмите [Войти](/login).\n']]
  const at = (seam) => {
    const found = seamIn(files, seam, isIt)
    return found && `${found.file} ${JSON.stringify(found.code.slice(Math.max(0, found.at - 8), found.at))} ${JSON.stringify(found.code.slice(found.at, found.at + 8))}${found.isFirst ? ' первое' : ''}`
  }
  const words = (words) => ({ words })
  // Between a heading and a list, before a quote and after a block of code, which ends the text.
  assert.deepEqual([at({ prev: words('Первые шаги'), next: words('Откройте адрес в браузере — появится страница (') }), at({ prev: words('рядом.'), next: words('Нажмите') }), at({ prev: words('npm run войти'), before: ['npm run войти', 'A | B'] })], ['help.md "вые шаги" "\\n\\n1. Отк"', 'help.md "* рядом." "\\n\\n> Нажм"', 'help.md "ойти\\n\`\`\`" "\\n"'])
  // The page may show the title in another place.
  assert.equal(at({ next: words('Первые шаги'), after: ['Первые шаги', 'Откройте адрес в браузере — появится страница ('] }), 'help.md "щь\\"\\n---\\n" "# Первые" первое')
  assert.deepEqual([at({ prev: { src: '/a.png' }, next: { src: '/b.png' } }), at({ prev: { src: '/b.png' }, next: words('Готово') }), at({ prev: words('Войти'), next: { src: '/a.png' } })], ['b.md "(/a.png)" "\\n\\n![](/b"', 'b.md "(/b.png)" "\\n\\nГотово"', 'b.md "/login)." "\\n\\n![](/a"'])
  // The words around tell which of two is meant, and without them nobody can.
  assert.deepEqual([at({ prev: words('Войти'), before: ['Войти', 'Нажмите', 'Готово'] }), at({ prev: words('Войти') })], ['b.md "/login)." "\\n"', null])
  // A few words may be the same by chance, and what shows the text may add some of its own to it.
  const [title, button] = [words('Меню'), words('Скопировать')]
  assert.deepEqual([at({ prev: title }), at({ prev: title, next: button }), at({ prev: words('рядом.'), next: button, before: ['рядом.', 'Войти', 'введите пароль. Кнопка'] })], [null, null, 'help.md "* рядом." "\\n\\n> Нажм"'])
  // In the middle of a piece, and between pieces that do not stand side by side, there is no place.
  assert.deepEqual([at({ prev: words('Почта'), next: words('введите выданную вам почту.') }), at({ prev: words('Меню'), next: words('Готово') }), at({}), at({ prev: {}, next: {} })], [null, null, null, null])
})

test('картинка уходит из длинного текста вместе с тем, что было только ради неё', () => {
  const without = (code) => {
    const place = picturesIn(code, 'a.md').find(({ address }) => address === '/a.jpg')
    return place && withoutPicture(code, place)
  }
  // A paragraph of its own goes with one of the gaps beside it, in the middle, at the beginning and at the end.
  assert.deepEqual(['Раз.\n\n![х](/a.jpg "т")\n\nДва.\n', '---\ntitle: х\n---\n![х](/a.jpg)\n\nДва.\n', 'Раз.\n\n![х](/a.jpg)\n', 'Раз.\r\n\r\n![х](/a.jpg)\r\n\r\nДва.\r\n'].map(without), ['Раз.\n\nДва.\n', '---\ntitle: х\n---\nДва.\n', 'Раз.\n', 'Раз.\r\n\r\nДва.\r\n'])
  // So do a link, a frame with its words and a tag that hold nothing but the picture.
  assert.deepEqual(['[![х](/a.jpg)](https://a.uz/b_(c))', '<figure>\n  <img src="/a.jpg" alt="х">\n  <figcaption>Слова</figcaption>\n</figure>', '<p align="center">\n  <a href="/b"><img src="/a.jpg" width="200" /></a>\n</p>', '<picture>\n<source srcset="/a.webp">\n<img src="/a.jpg">\n</picture>', '![х](/a.jpg){width=300}', '> ![х](/a.jpg)', '# ![х](/a.jpg)'].map((code) => without(`${code}\n\nДва.`)), Array(7).fill('Два.'))
  // What stands beside it stays.
  assert.deepEqual(['Раз ![х](/a.jpg) два.', 'Раз ![х](/a.jpg), два.', '![х](/a.jpg) Раз.', '# ![х](/a.jpg) Раз', '[![х](/a.jpg) Раз](/b)', '| ![х](/a.jpg) | раз |', '![х](/a.jpg)\n![у](/b.jpg)\n', '![у](/b.jpg)\n![х](/a.jpg)\n'].map(without), ['Раз два.', 'Раз, два.', 'Раз.', '# Раз', '[Раз](/b)', '| | раз |', '![у](/b.jpg)\n', '![у](/b.jpg)\n'])
  // A thing of a list goes too, unless it says something under the picture.
  assert.deepEqual(['- раз\n- ![х](/a.jpg)\n- три\n', '- раз\n- ![х](/a.jpg)\n  под ней\n- три\n', '1. ![х](/a.jpg)\n\n   Под ней.\n2. два\n', '- раз\n  ![х](/a.jpg)\n- три\n'].map(without), ['- раз\n- три\n', '- раз\n- под ней\n- три\n', '1. Под ней.\n2. два\n', '- раз\n- три\n'])
  // A cover stands for the text itself, one address may serve several pictures, and a tag of the project's own nobody knows.
  assert.deepEqual(['---\ncover: /a.jpg\n---\n\nРаз.', '![х][a] Раз.\n\n[a]: /a.jpg\n', '<Photo src="/a.jpg" />\n\nРаз.'].map(without), [null, null, null])
})
