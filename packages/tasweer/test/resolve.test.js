import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { looseJson, resolver } from '../src/resolve.js'
import { temp } from './site.js'

function folder(files) {
  const root = temp('resolve')
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  return root
}

test('настройки TypeScript читаются с пояснениями и лишними запятыми', () => {
  assert.deepEqual(looseJson('\uFEFF{ // раз\n "a": "// не пояснение, а слово", /* два\n */ "b": [1, 2,], "c": "/* и это */", }'), { a: '// не пояснение, а слово', b: [1, 2], c: '/* и это */' })
})

test('файл за импортом находится по правилам проекта', () => {
  const root = folder({
    'tsconfig.json': '{ "extends": "./tsconfig.base.json", "compilerOptions": { "paths": { "@/*": ["./src/*"], "@/ui/*": ["./kit/*", "./src/ui/*"], "teas": ["./src/lib/teas.ts"], }, }, }',
    'tsconfig.base.json': '{ "compilerOptions": { "baseUrl": "./src", "paths": { "~/*": ["./*"] } } }',
    'src/app/page.tsx': '', 'src/lib/teas.ts': '', 'src/lib/index.ts': '', 'src/ui/card.tsx': '', 'kit/button.tsx': '', 'src/app/photo.png': '', 'src/helpers/a.mts': '',
    'node_modules/pack/package.json': '{ "main": "main.js" }', 'node_modules/pack/main.js': '',
    'node_modules/for-browsers/package.json': '{ "exports": { ".": { "browser": "./a.js" } } }',
    'names/one.ts': '',
  })
  let isNew = false
  const find = resolver(root, { isThere: (file) => isNew && file.endsWith('src/ui/new.tsx'), names: () => ({ '#one': path.join(root, 'names/one.ts'), '#names': path.join(root, 'names') }) })
  const at = (source, from = 'src/app/page.tsx') => {
    const file = find(source, path.join(root, from))
    return file && path.relative(root, file)
  }
  assert.equal(at('./photo.png?url'), 'src/app/photo.png')
  assert.equal(at('../lib/teas'), 'src/lib/teas.ts')
  assert.equal(at('../lib/teas.js'), 'src/lib/teas.ts', 'в TypeScript называют то, что получится')
  assert.equal(at('../lib'), 'src/lib/index.ts')
  assert.equal(at('../helpers/a.mjs'), 'src/helpers/a.mts')
  assert.equal(at('@/lib/teas'), 'src/lib/teas.ts')
  assert.equal(at('@/ui/button'), 'kit/button.tsx', 'самое длинное правило сильнее')
  assert.equal(at('@/ui/card'), 'src/ui/card.tsx', 'второе место, если в первом нет')
  assert.equal(at('teas'), 'src/lib/teas.ts')
  assert.equal(at('lib/teas'), 'src/lib/teas.ts', 'от baseUrl')
  assert.equal(at('#one'), 'names/one.ts')
  assert.equal(at('#names/one'), 'names/one.ts')
  assert.equal(at('pack'), 'node_modules/pack/main.js')
  assert.equal(at('for-browsers'), 'node_modules/for-browsers', 'пакет, который дают не всем')
  assert.match(at('node:fs'), /^node_modules/)
  assert.equal(at('nowhere'), null)
  assert.equal(at('./none'), null)
  assert.equal(at('@/ui/new'), null)
  isNew = true
  assert.equal(at('@/ui/new'), 'src/ui/new.tsx', 'файл, который есть только в черновиках')

  fs.writeFileSync(path.join(root, 'tsconfig.json'), '{ "compilerOptions": { "paths": { "@/*": ["./kit/*"] } } }')
  assert.equal(at('@/button'), null, 'настройки прочитаны один раз')
  find.renew()
  assert.equal(at('@/button'), 'kit/button.tsx')
})

test('${configDir} в общих настройках это папка проекта, который их берёт', () => {
  const root = folder({
    'packages/tsconfig/base.json': '{ "compilerOptions": { "baseUrl": "${configDir}", "paths": { "@/*": ["${configDir}/src/*"] } } }',
    'apps/web/tsconfig.json': '{ "extends": "../../packages/tsconfig/base.json" }',
    'apps/web/src/card.tsx': '', 'apps/web/lib/a.ts': '',
  })
  const web = path.join(root, 'apps/web')
  const find = resolver(web)
  assert.equal(find('@/card', path.join(web, 'src/page.tsx')), path.join(web, 'src/card.tsx'))
  assert.equal(find('lib/a', path.join(web, 'src/page.tsx')), path.join(web, 'lib/a.ts'))
})

test('каждый сайт одного проекта может называть папки по-своему', () => {
  const root = folder({
    'tsconfig.json': '{ "compilerOptions": { "paths": { "@shared/*": ["./shop/shared/*"] } } }',
    'admin/tsconfig.app.json': '{ "extends": "../tsconfig.json", "compilerOptions": { "paths": { "@shared/*": ["./shared/*"] } } }',
    'shop/shared/card.ts': '', 'admin/shared/card.ts': '',
  })
  let site = 'admin'
  const find = resolver(root, { configs: () => [`${site}/tsconfig.app.json`, 'tsconfig.json'] })
  const at = () => path.relative(root, find('@shared/card', path.join(root, site, 'main.ts')))
  assert.equal(at(), 'admin/shared/card.ts')
  site = 'shop'
  find.renew()
  assert.equal(at(), 'shop/shared/card.ts', 'своих настроек у него нет')
})
