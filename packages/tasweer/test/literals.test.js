import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findLiterals, writeLiteral } from '../src/literals.js'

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

test('пишет новые слова в тех же кавычках', () => {
  const [title, note, attribute] = findLiterals('a.tsx', code, 'Orders')
  assert.match(writeLiteral(code, title, `It's "new" \\ here`), /title: 'It\\'s "new" \\\\ here'/)
  assert.match(writeLiteral(code, note, 'a `b` ${c}'), /note: `a \\`b\\` \\\$\{c\}`/)
  assert.match(writeLiteral(code, attribute, 'Новое'), /title="Новое"/)
  assert.match(writeLiteral(code, attribute, 'a "b"'), /title=\{"a \\"b\\""\}/)
  for (const at of [title, note, attribute]) assert.equal(findLiterals('a.tsx', writeLiteral(code, at, 'x\'"`${}\\y'), 'x\'"`${}\\y').length, 1)
})
