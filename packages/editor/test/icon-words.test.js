import assert from 'node:assert/strict'
import { test } from 'node:test'
import './alias.js'

const { findIcons, iconsAbout } = await import('../src/lib/icon-words.ts')

const ALL = ['Add', 'ArrowLeft', 'ArrowLeft2', 'Car', 'CarCrash', 'Card', 'CardAdd', 'Clock', 'Cup', 'Edit', 'Edit2', 'EyeSlash', 'Home', 'Key', 'Location', 'Lock', 'Map', 'Moon', 'Trash', 'Wallet', 'Wallet2', 'WalletAdd'].map((name) => [name])
const names = (found) => found.map(([name]) => name)

test('an icon is found by its name and by a Russian word', () => {
  assert.deepEqual(names(findIcons(ALL, 'wal')), ['Wallet', 'Wallet2', 'WalletAdd'])
  assert.deepEqual(names(findIcons(ALL, 'кошелёк')), ['Wallet', 'Wallet2', 'WalletAdd'])
  assert.deepEqual(names(findIcons(ALL, 'Карта')).slice(0, 3), ['Card', 'CardAdd', 'Map'])
  assert.deepEqual(names(findIcons(ALL, 'стрелка влево')), ['ArrowLeft', 'ArrowLeft2'])
  assert.deepEqual(names(findIcons(ALL, 'маш')), ['Car', 'CarCrash'], 'the word is not finished yet, and a card is no car')
  assert.deepEqual(names(findIcons(ALL, 'правка')), ['Edit', 'Edit2'], 'and not everything on the right')
  assert.deepEqual(names(findIcons(ALL, 'ьщщт')), ['Moon'], 'in the other layout')
  assert.deepEqual(findIcons(ALL, 'абракадабра'), [])
})

test('an icon with several names is found by any of them', () => {
  assert.deepEqual(findIcons([['Home', 'HomeIcon', 'LucideHome'], ['House']], 'lucide home'), [['Home', 'HomeIcon', 'LucideHome']])
})

test('icons about the words that stand beside, and about the same as the one that is there', () => {
  const about = (text, now, most) => names(iconsAbout(ALL, text, now, most))
  assert.deepEqual(about('Платежи', undefined, 3), ['Card', 'Wallet', 'CardAdd'], 'of everything that it may be called one')
  assert.deepEqual(about('Ключи и доступ', undefined, 2), ['Key', 'Lock'])
  assert.deepEqual(about('Кар', undefined, 5), [], 'a word that stands there is whole')
  assert.deepEqual(about('', 'Lock', 5), ['Lock', 'Key'])
  assert.deepEqual(about('', 'ArrowLeft2', 2), ['ArrowLeft', 'ArrowLeft2'])
  assert.deepEqual(about('Integro #17', undefined, 5), [])
  assert.deepEqual(about('', undefined, 5), [])
})
