import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { findApps, openedIn } from '../src/apps.js'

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
