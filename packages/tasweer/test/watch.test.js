import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { watch, watchPackages } from '../src/watch.js'
import { temp } from './site.js'

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

test('о каждом файле сайта известно, когда он появился, изменился или исчез', async (t) => {
  const root = temp('watch')
  const put = (name, text = '') => (fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }), fs.writeFileSync(path.join(root, name), text))
  for (const name of ['package.json', 'src/page.tsx', 'src/ui/card.tsx', 'node_modules/a/index.js', '.git/HEAD', '.next/build.js']) put(name)
  const seen = []
  const watcher = watch(root, (event, file) => seen.push(`${event} ${path.relative(root, file)}`))
  t.after(() => watcher.close())
  const files = () => watcher.files().map((file) => path.relative(root, file)).sort()
  assert.deepEqual(files(), ['package.json', 'src/page.tsx', 'src/ui/card.tsx'])
  /** What it says of something that is done. */
  const said = async (what) => {
    seen.length = 0
    what()
    for (let i = 0; i < 40 && !seen.length; i++) await wait(25)
    await wait(120)
    return seen.toSorted()
  }
  assert.deepEqual(await said(() => put('src/page.tsx', 'другое')), ['change src/page.tsx'])
  assert.deepEqual(await said(() => put('src/new.tsx', 'новый')), ['add src/new.tsx'])
  assert.deepEqual(await said(() => put('next.config.mjs', 'export default {}')), ['add next.config.mjs'])
  // A folder that has just come right in the project is watched from then on.
  assert.deepEqual(await said(() => put('content/about.md', 'О нас')), ['add content/about.md'])
  assert.deepEqual(await said(() => put('content/about.md', 'О нас и чае')), ['change content/about.md'])
  assert.deepEqual(await said(() => fs.renameSync(path.join(root, 'src/ui'), path.join(root, 'src/parts'))), ['add src/parts/card.tsx', 'unlink src/ui/card.tsx'])
  assert.deepEqual(await said(() => fs.rmSync(path.join(root, 'content'), { recursive: true })), ['unlink content/about.md'])
  // The same folder comes back with another branch, and is another one.
  assert.deepEqual(await said(() => put('content/about.md', 'О нас')), ['add content/about.md'])
  assert.deepEqual(await said(() => put('content/about.md', 'О нас и кофе')), ['change content/about.md'])
  assert.deepEqual(await said(() => (fs.rmSync(path.join(root, 'content'), { recursive: true }), put('content/about.md', 'Мы'))), ['change content/about.md'])
  assert.deepEqual(await said(() => put('content/teas/green.md', 'Зелёный')), ['add content/teas/green.md'])
  assert.deepEqual(await said(() => put('content/teas/green.md', 'Белый чай')), ['change content/teas/green.md'])
  // Git and many editors of code put another file in the place of one, and do so again and again.
  for (const text of ['Чёрный чай', 'Красный чай!']) {
    put('../beside.md', text)
    assert.deepEqual(await said(() => fs.renameSync(path.join(root, '../beside.md'), path.join(root, 'content/teas/green.md'))), ['change content/teas/green.md'])
  }
  assert.deepEqual(await said(() => fs.rmSync(path.join(root, 'content'), { recursive: true })), ['unlink content/about.md', 'unlink content/teas/green.md'])
  assert.deepEqual(await said(() => (put('node_modules/a/index.js', '1'), put('.next/build.js', '1'), put('src/.cache/a.js', '1'))), [], 'это не сайт')
  assert.deepEqual(files(), ['next.config.mjs', 'package.json', 'src/new.tsx', 'src/page.tsx', 'src/parts/card.tsx'])
  watcher.close()
  assert.deepEqual(await said(() => put('src/page.tsx', 'ещё другое')), [])
})

test('то, о чём система промолчала, пока готовилась следить за папками, находится само', async (t) => {
  const root = temp('watch-late')
  for (const name of ['a.txt', 'b.txt', 'c.txt']) fs.writeFileSync(path.join(root, name), name)
  t.mock.method(fs, 'watch', () => ({ on() {}, close() {} }))
  const seen = []
  const watcher = watch(root, (event, file) => seen.push(`${event} ${path.relative(root, file)}`))
  t.after(() => watcher.close())
  fs.writeFileSync(path.join(root, 'a.txt'), 'другое')
  fs.rmSync(path.join(root, 'b.txt'))
  fs.writeFileSync(path.join(root, 'd.txt'), 'новый')
  for (let i = 0; i < 40 && !seen.length; i++) await wait(25)
  assert.deepEqual(seen.toSorted(), ['add d.txt', 'change a.txt', 'unlink b.txt'])
  assert.deepEqual(watcher.files().map((file) => path.basename(file)).sort(), ['a.txt', 'c.txt', 'd.txt'])

  // Nobody has to wait for that.
  seen.length = 0
  fs.writeFileSync(path.join(root, 'c.txt'), 'третий')
  fs.rmSync(path.join(root, 'd.txt'))
  watcher.look()
  assert.deepEqual(seen, ['unlink d.txt', 'change c.txt'])
  watcher.look()
  assert.equal(seen.length, 2, 'об одном и том же дважды не говорят')
})

test('папки, в которые проект собирают, не просматриваются, а нужный файл с точкой виден', async (t) => {
  const root = temp('watch-made')
  const put = (name, text = '') => (fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }), fs.writeFileSync(path.join(root, name), text))
  for (const name of ['App.tsx', 'ios/Pods/a.h', 'android/app/build/b.txt', 'src/ios/tab.tsx', '.babelrc', '.git/HEAD']) put(name)
  const open = t.mock.method(fs, 'watch')
  const seen = []
  const watcher = watch(root, (event, file) => seen.push(`${event} ${path.relative(root, file)}`), { besides: /^\.babelrc$/, made: ['ios', 'android', 'dist'] })
  t.after(() => watcher.close())
  assert.deepEqual(watcher.files().map((file) => path.relative(root, file)).sort(), ['.babelrc', 'App.tsx', 'src/ios/tab.tsx'])
  put('ios/Pods/a.h', '//')
  put('dist/index.html', '<html>')
  put('.babelrc', '{}')
  for (let i = 0; i < 40 && !seen.length; i++) await wait(25)
  await wait(120)
  assert.deepEqual(seen, ['change .babelrc'])
  const watched = open.mock.calls.map(({ arguments: [dir] }) => path.relative(root, dir))
  assert.ok(watched.every((dir) => !/^(ios|android|dist)/.test(dir)), watched.join())
})

test('о новых пакетах известно, когда их поставили до конца', (t) => {
  const top = temp('watch-packages')
  const root = path.join(top, 'apps/phone')
  const put = (name, text = '') => (fs.mkdirSync(path.dirname(path.join(top, name)), { recursive: true }), fs.writeFileSync(path.join(top, name), text))
  put('apps/phone/App.tsx')
  put('node_modules/.package-lock.json', '{}')
  /** Two things that are done at once may have one time. */
  const touch = (name, seconds) => fs.utimesSync(path.join(top, name), seconds, seconds)
  t.mock.timers.enable({ apis: ['setInterval'] })
  let count = 0
  const watcher = watchPackages(root, () => count++)
  const look = () => (t.mock.timers.tick(2000), count)
  assert.deepEqual([look(), look()], [0, 0])
  // Пакет большого репозитория встаёт наверху.
  put('node_modules/tea/index.js')
  touch('node_modules', 1000)
  assert.equal(look(), 0)
  put('node_modules/.package-lock.json', '{ "packages": {} }')
  touch('node_modules/.package-lock.json', 2000)
  assert.deepEqual([look(), look(), look()], [0, 1, 1])
  // А здесь своей папки с пакетами ещё не было.
  put('apps/phone/node_modules/mint/index.js')
  assert.deepEqual([look(), look()], [1, 2])
  watcher.close()
  touch('node_modules', 3000)
  assert.deepEqual([look(), look()], [2, 2])
})
