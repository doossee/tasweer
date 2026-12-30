import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { parse } from '@babel/parser'
import * as compiler from 'svelte/compiler'
import { vite } from '../src/platforms/vite.js'
import { readWith } from '../src/sveltefile.js'
import { open, temp } from './site.js'

readWith(compiler)

/** As much of the plugin of Svelte as matters here. */
const svelte = {
  name: 'vite-plugin-svelte',
  transform(code, id, options) {
    if (!id.split('?')[0].endsWith('.svelte')) return
    const { js } = compiler.compile(code, { filename: id, dev: true, css: 'injected', generate: options?.ssr ? 'server' : 'client' })
    return js
  },
}
const PAGE = `<script>
  import Card from './ui/card.svelte'

  let on = $state(false)
</script>

<main class="p-4">
  <h1>Чай</h1>
  <Card title="Чашка">Белая</Card>
  <button onclick={() => (on = !on)}>{on ? 'Да' : 'Нет'}</button>
</main>
`
const CARD = '<script>\n  let { title, children } = $props()\n</script>\n\n<div class="rounded-xl border p-4"><h2>{title}</h2>{@render children?.()}</div>\n'
const BADGE = '<script>\n  let { children } = $props()\n</script>\n\n<span class="rounded px-2">{@render children?.()}</span>\n'

async function site(t) {
  const files = {
    'package.json': '{ "type": "module", "devDependencies": { "svelte": "^5" } }',
    'index.html': '<!doctype html>\n<html>\n  <head><title>Лавка</title></head>\n  <body><script type="module" src="/src/main.js"></script></body>\n</html>\n',
    'src/Page.svelte': PAGE, 'src/ui/card.svelte': CARD, 'src/ui/badge.svelte': BADGE,
  }
  const made = await open('', { files, plugins: [svelte] })
  t.after(() => made.close())
  fs.mkdirSync(path.join(made.root, 'node_modules'), { recursive: true })
  fs.symlinkSync(path.join(import.meta.dirname, '../../../node_modules/svelte'), path.join(made.root, 'node_modules/svelte'))
  const text = async (address, headers = {}) => (await fetch(`${made.url}${address}`, { headers })).text()
  return { ...made, text }
}

test('страница Svelte приходит с метками и помнит то, что было в компоненте', async (t) => {
  const { text, server } = await site(t)
  const page = await text('/', { accept: 'text/html' })
  assert.match(page, /<script>window\.tasweerMarks = true<\/script>/)
  // What is typed into a page has to stay also where no component holds anything.
  assert.match(page, /<script type="module" src="\/@id\/__x00__virtual:tasweer-keep"><\/script>/)
  const code = await text('/src/Page.svelte')
  assert.match(code, /<!--tsv:src\/Page\.svelte:9:3 Card-->/)
  assert.match(code, /tsvKeep\("src\/Page\.svelte", '\w{12}', \{\s*on: \[/)
  assert.match(code, /virtual:tasweer-keep/)
  assert.match(await text('/@id/__x00__virtual:tasweer-keep'), /export const keep = /)
  // A server that makes pages draws each of them once.
  const { code: made, map } = await server.transformRequest('/src/Page.svelte', { ssr: true })
  assert.deepEqual(map.sources, ['Page.svelte'], 'по карте место ошибки ищут рядом с самим файлом')
  assert.match(made, /data-tsv/)
  assert.doesNotMatch(made, /tsvKeep/)
})

test('правки доходят до страницы Svelte, пока файл на диске прежний', async (t) => {
  const { text, call, id, root } = await site(t)
  await call('edit', { edit: { type: 'insert', componentKey: 'src/ui/badge.svelte#Badge', place: { after: id('h1') } } })
  await call('edit', { edit: { type: 'text', id: id('h1'), index: 0, value: 'Кофе' } })
  const code = await text('/src/Page.svelte')
  assert.match(code, /Кофе/)
  assert.match(code, /import Badge from "\/src\/ui\/badge\.svelte"/)
  assert.equal(fs.readFileSync(path.join(root, 'src/Page.svelte'), 'utf8'), PAGE)
})

test('компоненты Svelte показываются отдельно от страниц', async (t) => {
  const { text } = await site(t)
  const code = await text('/@id/__x00__virtual:tasweer-stage')
  for (const name of ['card', 'badge']) assert.match(code, new RegExp(`from "/src/ui/${name}\\.svelte"`))
  assert.match(code, /mount\(TasweerStage,/)
  assert.doesNotMatch(code, /export default/)
  assert.doesNotThrow(() => parse(code, { sourceType: 'module' }))
})

test('у проекта на Svelte проверяется его собственная версия', async (t) => {
  const root = temp('svelte')
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const put = (name, value) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), JSON.stringify(value))
  }
  const install = (name, version) => put(`node_modules/${name}/package.json`, { name, version })
  put('package.json', { devDependencies: { svelte: '^5', vite: '^7' } })
  await assert.rejects(vite.check(root), { code: 'install' })
  install('vite', '7.1.0')
  await assert.rejects(vite.check(root), { code: 'install' })
  install('svelte', '4.2.19')
  await assert.rejects(vite.check(root), /нужен Svelte 5, а в проекте 4\.2\.19/)
  install('svelte', '5.40.0')
  // Another project of a shared repository may have brought it.
  install('react', '19.0.0')
  assert.equal((await vite.check(root)).madeWith, 'Svelte 5.40.0, Vite 7.1.0')
  put('package.json', { devDependencies: { vite: '^7', 'solid-js': '^1' } })
  fs.rmSync(path.join(root, 'node_modules/react'), { recursive: true })
  await assert.rejects(vite.check(root), /поддерживаются проекты на React, Vue 3 и Svelte 5/)
})
