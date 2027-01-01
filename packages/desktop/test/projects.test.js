import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-projects-')))
// Tests that run at the same time write to the list they share.
process.env.TASWEER_HOME = temp()
const { register } = await import('tasweer/registry')
const { Sessions } = await import('tasweer/sessions')
const { Projects } = await import('../src/projects.js')

test('проект, который открыли в терминале позже приложения, показывается оттуда', async () => {
  const root = temp()
  register({ name: 'site', root, url: 'http://127.0.0.1:1/' })
  const projects = new Projects({ env: Promise.resolve({}), changed() {} })
  const server = http.createServer((req, res) => res.end(JSON.stringify({ root, pid: 1 })))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}/`
  register({ name: 'site', root, url })
  await projects.start(root)
  server.close()
  const [project] = projects.list()
  assert.deepEqual([project.status, project.url, project.own], ['running', url, false])
})

test('набор правок меняют в файле, а в работающем проекте просят об этом его сервер', async () => {
  const root = temp()
  const kept = new Sessions(root)
  const { id } = kept.create('Первый')
  kept.save()
  register({ name: 'site', root, url: 'http://127.0.0.1:1/' })
  const projects = new Projects({ env: Promise.resolve({}), changed() {} })
  const names = () => {
    projects.refresh()
    return projects.map.get(root).sessions.map((s) => s.name)
  }
  await projects.changeSet(root, 'rename', { id, name: 'Второй' })
  assert.deepEqual(names(), ['Второй'])

  const asked = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    if (body) asked.push([req.url, req.headers.origin === `http://${req.headers.host}`, JSON.parse(body)])
    res.end(JSON.stringify({ root, pid: 1 }))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  register({ name: 'site', root, url: `http://127.0.0.1:${server.address().port}/` })
  await projects.changeSet(root, 'remove', { id })
  server.close()
  assert.deepEqual([asked, names()], [[['/__tasweer/session-remove', true, { id }]], ['Второй']])

  register({ name: 'site', root, url: 'http://127.0.0.1:1/' })
  await projects.changeSet(root, 'remove', { id })
  assert.deepEqual(names(), [])
})

test('зависимости приложения на Flutter ставит его собственный Flutter, а если его нет, об этом сказано', async () => {
  const root = temp()
  fs.mkdirSync(path.join(root, 'lib'))
  fs.writeFileSync(path.join(root, 'lib/main.dart'), '')
  fs.writeFileSync(path.join(root, 'pubspec.yaml'), 'dependencies:\n  flutter:\n    sdk: flutter\n')
  register({ name: 'app', root, url: 'http://127.0.0.1:1/' })
  const projects = new Projects({ env: Promise.resolve({ PATH: '/nowhere' }), changed() {} })
  await projects.install(root)
  const { status, needs, error } = projects.map.get(root)
  assert.deepEqual([status, needs], ['failed', 'flutter'])
  assert.match(error, /не найден Flutter/)

  const own = path.join(root, '.fvm/flutter_sdk/bin')
  fs.mkdirSync(own, { recursive: true })
  fs.writeFileSync(path.join(own, 'flutter'), '#!/bin/sh\necho "$@" > asked.txt\nexit 1\n', { mode: 0o755 })
  await projects.install(root)
  const asked = () => fs.readFileSync(path.join(root, 'asked.txt'), 'utf8')
  assert.deepEqual([projects.map.get(root).needs, asked()], ['install', 'pub get\n'])

  // Code that a program writes comes from there too.
  fs.copyFileSync(path.join(own, 'flutter'), path.join(own, 'dart'))
  const working = projects.install(root, 'generate')
  await Promise.resolve()
  assert.equal(projects.map.get(root).step, 'Делается код, которого не хватает')
  await working
  assert.deepEqual([projects.map.get(root).needs, projects.map.get(root).error, asked()], ['generate', 'Код сделать не получилось.', 'run build_runner build --delete-conflicting-outputs\n'])
})

test('приложению на React Native пакеты для браузера ставит сам Expo, и только те, которых нет', async () => {
  const root = temp()
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'phone', dependencies: { expo: '58.0.0', react: '19.3.0', 'react-dom': '19.3.0', 'react-native': '0.88.0' } }))
  fs.writeFileSync(path.join(root, 'app.json'), '{ "expo": { "name": "phone", "slug": "phone" } }')
  for (const name of ['expo', 'react', 'react-dom']) {
    fs.mkdirSync(path.join(root, 'node_modules', name), { recursive: true })
    fs.writeFileSync(path.join(root, 'node_modules', name, 'package.json'), JSON.stringify({ name, version: '58.0.0' }))
  }
  register({ name: 'phone', root, url: 'http://127.0.0.1:1/' })
  const env = { PATH: '/nowhere' }
  const projects = new Projects({ env: Promise.resolve(env), changed() {} })
  await projects.install(root, 'web')
  assert.equal(projects.map.get(root).needs, 'node')

  const tools = temp()
  fs.writeFileSync(path.join(tools, 'npx'), '#!/bin/sh\necho "$@" > asked.txt\nexit 1\n', { mode: 0o755 })
  env.PATH = tools
  const working = projects.install(root, 'web')
  await Promise.resolve()
  assert.equal(projects.map.get(root).step, 'Ставятся пакеты для браузера')
  await working
  assert.deepEqual([projects.map.get(root).needs, projects.map.get(root).error, fs.readFileSync(path.join(root, 'asked.txt'), 'utf8')], ['web', 'Пакеты не установились.', 'expo install react-native-web\n'])
})
