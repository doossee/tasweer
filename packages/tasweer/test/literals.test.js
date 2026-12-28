import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findLiterals, stringsIn, writeLiteral } from '../src/literals.js'

const code = `import { Orders } from 'Orders'
type T = 'Orders'
export const menu = [{ title: 'Orders', id: 'Orders', Orders: 1 }, { title: "Don't", note: \`Orders\` }]
export const Page = () => <Header title="Orders" className={cn('Orders')}>Orders</Header>
`

test('находит только те строки, которые видит человек', () => {
  assert.deepEqual(findLiterals('a.tsx', code, 'Orders').map((l) => [l.line, l.name]), [[3, 'title'], [3, 'note'], [4, 'title']])
  assert.deepEqual(findLiterals('a.tsx', code, 'Nothing'), [])
  assert.deepEqual(findLiterals('a.ts', 'const a = <T>(x: T) => x\nconst b = "Orders"', 'Orders').length, 1)
})

test('подсказки обычного тега не становятся словами на странице', () => {
  const row = `export const Row = () => <li><Button aria-label="Новый" title="Новый" {...{ note: "Новый" }}>{note}</Button><i title={on ? 'Новый' : ''} /><Ui.Img alt="Новый" /></li>`
  assert.deepEqual(findLiterals('a.tsx', row, 'Новый').map((l) => l.name), ['title', 'note', 'alt'])
  assert.equal(stringsIn('a.tsx', row).filter((s) => s.value === 'Новый').length, 5)
})

test('пишет новые слова в тех же кавычках', () => {
  const [title, note, attribute] = findLiterals('a.tsx', code, 'Orders')
  assert.match(writeLiteral(code, title, `It's "new" \\ here`), /title: 'It\\'s "new" \\\\ here'/)
  assert.match(writeLiteral(code, note, 'a `b` ${c}'), /note: `a \\`b\\` \\\$\{c\}`/)
  assert.match(writeLiteral(code, attribute, 'Новое'), /title="Новое"/)
  assert.match(writeLiteral(code, attribute, 'a "b"'), /title=\{"a \\"b\\""\}/)
  for (const at of [title, note, attribute]) assert.equal(findLiterals('a.tsx', writeLiteral(code, at, 'x\'"`${}\\y'), 'x\'"`${}\\y').length, 1)
})

test('пробелы по краям строки остаются', () => {
  const row = 'export const Row = () => <p>{"Всего: "}{n}{`\\u00a0шт`}</p>'
  const [total] = findLiterals('a.tsx', row, 'Всего:')
  assert.match(writeLiteral(row, total, 'Итого:'), /<p>\{"Итого: "\}\{n\}/)
  const [unit] = findLiterals('a.tsx', row, 'шт')
  assert.match(writeLiteral(row, unit, 'кг'), /\{`\u00a0кг`\}<\/p>/)
})

test('значение рядом с подписью никто не читает, а число бывает и частью вызова', () => {
  const code = `const pad = (n) => String(n).padStart(2, '0')
const days = [{ value: '7', label: 'Неделя' }, { value: '24/7' }]
export const Row = ({ note = '7', size = '7' }) => <Stat value={on ? '7' : pad('7')} id="7">{'7'}</Stat>`
  assert.deepEqual(findLiterals('a.tsx', code, '7').map((l) => [l.name, l.own]), [['note', true], ['value', true], ['value', false], ['Row', true]])
  assert.deepEqual(findLiterals('a.tsx', code, '0').map((l) => l.own), [false])
  assert.deepEqual(findLiterals('a.tsx', code, '24/7').map((l) => l.own), [true])
})
