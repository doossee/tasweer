import assert from 'node:assert/strict'
import { test } from 'node:test'
import { valuesIn, withWords } from '../src/yaml.js'

const PAGE = `# Главная
title: Лавка   # заметка
hero:
  heading: "Чай \\"Улун\\" \\u2014 рядом"
  about: >-
    Свежий чай
    каждый день.

    Заходите.
  note: 'Д''Артаньян: чай'
  links:
    - text: Каталог
      href: /catalog
    - { text: О нас, href: "/about" }
  tags: [чай, "кофе, какао", 'мята']
long: Строка, которая
  идёт дальше
price: 1490
empty:
seen: &tea !!str Улун
again: *tea
"имя в кавычках": |2
    с отступом
  и без
sizes:
- S
- - M
  - L
`

test('в YAML читается каждое значение: как называется, что говорит и как записано', () => {
  const said = (code) => valuesIn(code).map(({ name, text, way }) => [name, text, way])
  assert.deepEqual(said(PAGE), [
    ['title', 'Лавка', ''], ['heading', 'Чай "Улун" — рядом', '"'], ['about', 'Свежий чай каждый день. Заходите.', '|'], ['note', "Д'Артаньян: чай", "'"],
    ['text', 'Каталог', ''], ['href', '/catalog', ''], ['text', 'О нас', ''], ['href', '/about', '"'], ['tags', 'чай', ''], ['tags', 'кофе, какао', '"'], ['tags', 'мята', "'"],
    ['long', 'Строка, которая идёт дальше', ''], ['price', '1490', ''], ['seen', 'Улун', ''], ['имя в кавычках', 'с отступом и без', '|'], ['sizes', 'S', ''], ['sizes', 'M', ''], ['sizes', 'L', ''],
  ])
  // Each sign of a value is known by its place in the file, whatever stands between them there.
  for (const { text, at, start, end } of valuesIn(PAGE)) {
    assert.equal(at.length, text.length + 1, text)
    assert.ok(at.every((place, i) => place >= start && place <= end && (!i || place >= at[i - 1])), text)
    if (!/["'—]/.test(text)) assert.equal(text.split('').every((sign, i) => sign === ' ' || PAGE[at[i]] === sign), true, text)
  }
  // Things of a list are told apart, and what one of them says of itself belongs together.
  const [catalog, address, about, other] = valuesIn(PAGE).slice(4)
  assert.deepEqual([catalog.of === address.of, about.of === other.of, catalog.of === about.of], [true, true, false])
})

test('чего в YAML прочесть нельзя, то пропускается, а остальное читается', () => {
  const said = (code) => valuesIn(code).map(({ text }) => text)
  assert.deepEqual(said('---\na: Чай\n---\nb: Кофе\n...\n'), ['Чай', 'Кофе'])
  assert.deepEqual(said('a: "не закрыто\nb: Чай\n'), ['Чай'])
  assert.deepEqual(said('a: { tea }\nb: {{ price }}\nc: [*tea, Кофе]\n'), ['Кофе'], 'имя без значения и ссылка — не слова')
  assert.deepEqual(said('url: https://a.example/b#c\ntime: 10:30\ntext: a #b\n'), ['https://a.example/b#c', '10:30', 'a'])
  assert.deepEqual(said('\r\na: Чай\r\nb: >\r\n  Два\r\n  слова\r\nc: Три\r\n'), ['Чай', 'Два слова', 'Три'])
  assert.deepEqual([said(''), said('# только заметка\n'), said('просто слова')], [[], [], ['просто слова']])
  // A piece of a file is read on its own.
  const [from, to] = [PAGE.indexOf('hero:'), PAGE.indexOf('  note:')]
  assert.deepEqual(valuesIn(PAGE, from, to).map(({ name }) => name), ['heading', 'about'])
  // Many brackets, quotes and marks are read at once.
  const start = performance.now()
  for (const one of ['[', '{', '"', "'", '- ', 'a: ', '&a ', '# ', '|\n', 'a: "\\']) said(one.repeat(20_000))
  assert.ok(performance.now() - start < 3000)
})

test('новые слова пишутся в YAML тем же способом, каким были записаны прежние', () => {
  /** The value with other words from one of its signs to another. */
  const turn = (code, words, from = 0, to = valuesIn(code)[0].text.length) => {
    const made = withWords(code, valuesIn(code)[0], [{ from, to, words }])
    const [value] = valuesIn(code)
    // Whoever reads the file next reads just that.
    assert.equal(valuesIn(made)[0].text, (value.text.slice(0, from) + words + value.text.slice(to)).replace(/\s+/g, ' ').trim(), made)
    return made
  }
  assert.equal(turn('a: Чай # заметка\n', 'Кофе'), 'a: Кофе # заметка\n')
  assert.deepEqual(['Чай: свежий', '- чай', 'yes', '2026', 'a #b', '*чай*', '"чай"', 'Чай,'].map((words) => turn('a: Чай\n', words)), [
    'a: "Чай: свежий"\n', 'a: "- чай"\n', 'a: "yes"\n', 'a: "2026"\n', 'a: "a #b"\n', 'a: "*чай*"\n', 'a: "\\"чай\\""\n', 'a: Чай,\n',
  ], 'без кавычек остаётся только то, что и так читается словами')
  assert.equal(turn('a: [Чай, Кофе]\n', 'Чай, мята'), 'a: ["Чай, мята", Кофе]\n', 'в скобках запятая кончает слова')
  assert.deepEqual(['1590', '1590 ₽', '15:90'].map((words) => turn('a: 1490\n', words)), ['a: 1590\n', 'a: "1590 ₽"\n', 'a: "15:90"\n'], 'число остаётся числом')
  assert.equal(turn("a: 'Чай'\n", 'Мята'), "a: 'Мята'\n")
  assert.equal(turn('a: "Чай \\u2014 да"\n', 'Кофе "и" \\', 0, 3), 'a: "Кофе \\"и\\" \\\\ \\u2014 да"\n', 'остальное записано, как было')
  // The lines of a long text stay where they were.
  assert.equal(turn('a: >-\n  Свежий чай\n  каждый день: да.\nb: 1\n', 'кофе', 7, 10), 'a: >-\n  Свежий кофе\n  каждый день: да.\nb: 1\n')
  assert.equal(turn('a: Свежий чай\n  каждый день\n', 'кофе', 7, 10), 'a: Свежий кофе\n  каждый день\n')
  assert.equal(withWords(PAGE, valuesIn(PAGE)[3], []), PAGE)
})
