import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { children, parseSource } from '../src/nodes.js'

const DIRS = ['../src', '../src/dart', '../src/flutter', '../src/angular', '../../desktop/src']

test('no class has two members of one name: the later one would take the place of the other without a word', () => {
  const twice = []
  let classes = 0
  for (const dir of DIRS) {
    const url = new URL(`${dir}/`, import.meta.url)
    for (const file of fs.readdirSync(url).filter((name) => /\.[cm]?js$/.test(name))) {
      const visit = (node) => {
        if (node.type === 'ClassBody') {
          classes++
          const seen = new Set()
          for (const { key, kind, static: isStatic, computed } of node.body) {
            if (!key || computed) continue
            const name = `${isStatic ? 'static ' : ''}${key.id ? `#${key.id.name}` : (key.name ?? key.value)}`
            // What is read and what is written may share a name.
            const [own, other] = kind === 'get' ? [`get ${name}`, `set ${name}`] : kind === 'set' ? [`set ${name}`, `get ${name}`] : [name, null]
            const same = [name, `get ${name}`, `set ${name}`].filter((one) => one !== other)
            if (same.some((one) => seen.has(one))) twice.push(`${file}: ${name}`)
            seen.add(own)
          }
        }
        for (const child of children(node)) visit(child)
      }
      visit(parseSource(fs.readFileSync(new URL(file, url), 'utf8'), file).program)
    }
  }
  assert.ok(classes > 10)
  assert.deepEqual(twice, [])
})
