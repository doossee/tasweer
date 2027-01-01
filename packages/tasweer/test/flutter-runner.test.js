// How the editor talks with the tool of Flutter. The tool is made up here: a script that says what the real one says.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { Runner } from '../src/flutter/runner.js'

const skip = process.platform === 'win32' && 'здесь инструмент – это скрипт с первой строкой #!'

/**
 * @param {import('node:test').TestContext} t
 * @param {{ start?: string, answers?: string[][] }} [about] `start` is why the app does not start. `answers` are what the tool says to
 *   each new code, one after another: lines, and at the end why it has not worked. `[]` is when all is well. A line that begins with
 *   `late: ` comes after the answer, and where errors do. One with `error: ` is what it says when it stumbles itself.
 */
function tool(t, { start = '', answers = [] } = {}) {
  const sdk = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-tool-')))
  const heard = path.join(sdk, 'heard')
  fs.mkdirSync(path.join(sdk, 'bin'))
  fs.writeFileSync(path.join(sdk, 'bin', 'flutter'), `#!${process.execPath}
const say = (event, params) => console.log(JSON.stringify([{ event, params: { appId: 'one', ...params } }]))
const [start, answers] = ${JSON.stringify([start, answers])}
say('app.start')
if (start) say('app.stop', { error: start })
else say('app.started')
if (!start) require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const [{ id, params }] = JSON.parse(line)
  require('node:fs').appendFileSync(${JSON.stringify(heard)}, params.fullRestart ? 'restart ' : 'reload ')
  const said = answers.shift() ?? []
  const isLate = (one) => one.startsWith('late: ')
  for (const one of said.slice(0, -1)) if (!isLate(one)) console.log(one)
  const [, error] = /^error: (.+)$/.exec(said.at(-1)) ?? []
  console.log(JSON.stringify([error ? { id, error } : { id, result: { code: said.length ? 1 : 0, message: said.at(-1) ?? '' } }]))
  setTimeout(() => said.filter(isLate).forEach((one) => console.error(one.slice(6))), 10)
})
`, { mode: 0o755 })
  const runner = new Runner({ sdk, dir: sdk, start: path.join(sdk, 'main.dart'), port: 1 })
  t.after(() => {
    runner.close()
    fs.rmSync(sdk, { recursive: true, force: true })
  })
  return { runner, heard: () => fs.readFileSync(heard, 'utf8').trim() }
}

test('новый код попадает в приложение, а сначала оно начинает, только когда об этом просят', { skip }, async (t) => {
  const { runner, heard } = tool(t)
  await runner.open()
  assert.equal(await runner.reload(), null)
  assert.equal(await runner.reload({ isFull: true }), null)
  assert.equal(heard(), 'reload restart')
  assert.equal(runner.starts, 1)
})

test('что не так с кодом, говорит Flutter, а код, который подходит только новому запуску, показывает новый запуск', { skip }, async (t) => {
  const { runner, heard } = tool(t, { answers: [['lib/a.dart:3:7: Error: Expected an identifier.', 'Hot reload failed'], ['Const class cannot become non-const'], []] })
  await runner.open()
  assert.match(await runner.reload(), /^lib\/a\.dart:3:7: Error: Expected an identifier\./)
  assert.equal(heard(), 'reload', 'код с ошибкой не соберётся и для нового запуска')
  assert.equal(await runner.reload(), null)
  assert.equal(heard(), 'reload reload restart')
})

test('о файл, которого больше нет, Flutter спотыкается один раз, и код здесь ни при чём', { skip }, async (t) => {
  const lost = ['error: Flutter failed to copy /app/fonts/A.ttf to /app/build/fonts/A.ttf due to source location error. The file or directory could not be found.']
  const { runner, heard } = tool(t, { answers: [lost, [], lost, [], lost, lost] })
  await runner.open()
  assert.equal(await runner.reload(), null)
  assert.equal(await runner.reload({ isFull: true }), null)
  assert.equal(heard(), 'reload reload restart restart')
  // It is said when it does not end.
  assert.match(await runner.reload({ isFull: true }), /^Flutter failed to copy/)
})

test('что не так, Flutter может договорить и после ответа', { skip }, async (t) => {
  const lacking = ['Error detected in pubspec.yaml:', 'late: No file or variants found for asset: assets/menu.json.', 'Failed to recompile application.']
  const { runner } = tool(t, { answers: [lacking] })
  await runner.open()
  assert.equal(await runner.reload({ isFull: true }), 'Error detected in pubspec.yaml:\nNo file or variants found for asset: assets/menu.json.')
})

test('страница, которая не ответила вовремя, ничего не говорит о коде', { skip }, async (t) => {
  const late = (what, seconds) => `Hot ${what} failed: TimeoutException after 0:00:${seconds}.000000: Hot ${what} timed out - received 1/2 responses`
  const { runner, heard } = tool(t, { answers: [[late('reload', 10)], [late('restart', 15), `s1.hotRestart: (-32603) ${late('restart', 15)}`]] })
  await runner.open()
  assert.equal(await runner.reload(), null)
  assert.equal(await runner.reload({ isFull: true }), null)
  assert.equal(heard(), 'reload restart')
})

test('страница, которая споткнулась о конец прежнего запуска, ничего не говорит о коде, а код с ошибкой остаётся кодом с ошибкой', { skip }, async (t) => {
  const stumbled = 'Hot restart failed: Hot restart failed in some clients: Bad state: Cannot add new events after calling close'
  const { runner, heard } = tool(t, { answers: [[stumbled], ['lib/a.dart:3:7: Error: Expected an identifier.', stumbled]] })
  await runner.open()
  assert.equal(await runner.reload({ isFull: true }), null)
  assert.match(await runner.reload({ isFull: true }), /Expected an identifier/)
  assert.equal(heard(), 'restart restart')
})

test('почему приложение не запустилось, говорит и тот, кто сказал об этом только словом о конце', { skip }, async (t) => {
  const { runner } = tool(t, { start: '/project/.dart_tool/package_graph.json does not exist.' })
  await assert.rejects(runner.open(), /package_graph\.json does not exist/)
  assert.equal(runner.isOpen, false)
})
