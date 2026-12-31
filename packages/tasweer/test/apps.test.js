import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { findApps, openedIn, otherIn } from '../src/apps.js'
import { platformOf } from '../src/platforms/index.js'

test('монорепозиторий может назвать своё главное приложение', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-apps-')))
  const [web, docs] = ['apps/web', 'apps/docs'].map((dir) => path.join(root, dir))
  for (const dir of [web, docs]) {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'vite.config.js'), '')
  }
  assert.deepEqual(findApps(root).sort(), [docs, web])
  fs.writeFileSync(path.join(root, 'tasweer.json'), '{ "app": "apps/web" }')
  assert.deepEqual(findApps(root), [web])
  assert.deepEqual(findApps(docs), [docs])
  fs.writeFileSync(path.join(root, 'tasweer.json'), '{ "app": "apps/gone" }')
  assert.equal(findApps(root).length, 2)
  fs.rmSync(root, { recursive: true })
})

test('приложение на Flutter узнаётся по своим файлам, а пакет без приложения нет', async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-apps-')))
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  const spec = 'name: shop\ndependencies:\n  flutter:\n    sdk: flutter\n'
  put('packages/ui/pubspec.yaml', spec)
  put('packages/ui/lib/ui.dart', '')
  assert.deepEqual(findApps(root), [])
  assert.match(otherIn(path.join(root, 'packages/ui')), /^нет файла lib\/main\.dart, .+ Подходят .*Flutter 3\.\d+ или новее/)
  put('apps/shop/pubspec.yaml', spec)
  put('apps/shop/lib/main_dev.dart', '')
  const app = path.join(root, 'apps/shop')
  assert.deepEqual(findApps(root), [app])
  const flutter = platformOf(app)
  assert.equal(flutter.name, 'flutter')

  // Nobody has brought its packages yet. They are brought by the Flutter that the project has been built with.
  await assert.rejects(flutter.check(app), (error) => error.code === 'install')
  put('apps/shop/android/local.properties', 'sdk.dir=/x\nflutter.sdk=/opt/own flutter\n')
  const { name, args, dir, near } = flutter.install(app)
  assert.deepEqual([name, ...args, dir], ['flutter', 'pub', 'get', app])
  assert.deepEqual(near, [path.join(app, '.fvm/flutter_sdk/bin'), '/opt/own flutter/bin'])

  // An older one does not write down where it is, and may be too old.
  const sdk = path.join(root, 'sdk')
  put('apps/shop/.dart_tool/package_config.json', JSON.stringify({ packages: [{ name: 'flutter', rootUri: `file://${sdk}/packages/flutter` }] }))
  await assert.rejects(flutter.check(app), (error) => error.code === 'install')
  put('sdk/version', '3.24.5\n')
  await assert.rejects(flutter.check(app), /нужен Flutter 3\.\d+ или новее, а в проекте 3\.24\.5/)
  put('sdk/bin/cache/flutter.version.json', '{ "frameworkVersion": "3.50.4" }')
  assert.deepEqual(await flutter.check(app), { version: '3.50.4', sdk })
  fs.rmSync(root, { recursive: true })
})

test('из нескольких проектов открывается тот, что здесь уже открывали', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-apps-')))
  const dirs = ['apps/docs', 'apps/web'].map((dir) => path.join(root, dir))
  for (const [i, dir] of dirs.entries()) {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, ['next.config.js', 'vite.config.js'][i]), '')
  }
  assert.equal(openedIn(findApps(root)), null)
  fs.writeFileSync(path.join(dirs[1], 'tasweer.json'), '{}')
  assert.equal(openedIn(findApps(root)), dirs[1])
  fs.writeFileSync(path.join(dirs[0], 'tasweer.json'), '{}')
  assert.equal(openedIn(findApps(root)), null, 'открывали оба')
  // A folder may be opened by another name, and the site knows only the true one.
  const link = path.join(root, 'link')
  fs.symlinkSync(dirs[1], link)
  assert.deepEqual(findApps(link), [dirs[1]])
  assert.deepEqual(findApps(path.join(root, 'gone')), [])
  fs.rmSync(root, { recursive: true })
})
