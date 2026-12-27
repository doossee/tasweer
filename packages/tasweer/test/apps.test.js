import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { findApps } from '../src/apps.js'

test('монорепозиторий может назвать своё главное приложение', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-apps-'))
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
