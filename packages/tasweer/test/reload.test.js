import assert from 'node:assert/strict'
import { test } from 'node:test'
import { needsReload } from '../src/reload.js'

const graph = (links, accepting) => {
  const mods = Object.fromEntries([...new Set(links.flat())].map((file) => [file, { file, importers: new Set(), importedModules: new Set(), isSelfAccepting: accepting.includes(file) }]))
  for (const [a, b] of links) mods[a].importedModules.add(mods[b]), mods[b].importers.add(mods[a])
  return mods
}

test('страница перезагружается, только когда контекст в кругу импортов', () => {
  const read = (file) => (file === 'provider' ? 'export const C = createContext(null)' : 'export const x = 1')
  const circle = graph([['app', 'provider'], ['provider', 'menu'], ['menu', 'provider'], ['menu', 'data'], ['app', 'page'], ['page', 'provider']], ['app', 'provider', 'menu', 'page'])
  assert.equal(needsReload(circle.data, read), true)
  assert.equal(needsReload(circle.menu, read), true)
  assert.equal(needsReload(circle.page, read), false)
  assert.equal(needsReload(circle.menu, () => ''), false)
})
