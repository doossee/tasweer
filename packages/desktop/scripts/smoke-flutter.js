// The first minutes with an app of Flutter in the packed app, on a computer where nobody has made an app for the web yet:
// a new app asks for its packages, opens, answers to a click, its words are changed and written into the code.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { check, servers, shot, until } from './packed.js'

// Where the instructions of Flutter have it put.
const flutter = path.join(os.homedir(), 'develop/flutter/bin/flutter')
const minutes = (n) => n * 60_000
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-first-app-'))
const project = path.join(root, 'first_app')
const code = path.join(project, 'lib/main.dart')
execFileSync(flutter, ['create', '--no-pub', '--platforms', 'ios,android', project], { stdio: 'inherit' })

const failed = await check(async ({ window, open, editor: opened }) => {
  await open(project)
  const install = window.getByRole('button', { name: 'Установить зависимости' })
  await until('приложению не хватает пакетов', () => install.isVisible())
  await install.click()
  // Flutter fetches what it needs for a browser only when the first app asks for it.
  const editor = await opened(minutes(6))
  // An app paints itself on one canvas, and these boxes lie over what it has painted.
  const page = editor.frameLocator('iframe[data-device]').first()
  const app = page.locator('#tasweer-mirror')
  const words = (text) => app.getByText(text, { exact: true })
  const first = 'You have pushed the button this many times:'
  await until('приложение видно в редакторе', () => words(first).isVisible(), minutes(3))
  await shot(editor, 'flutter')

  const press = async (place, how = 'click') => {
    const { x, y, width, height } = await place.boundingBox()
    await editor.mouse[how](x + width / 2, y + height / 2)
  }
  await press(app.locator('[data-tsv]').filter({ has: page.locator('svg') }).last())
  await until('кнопка приложения нажимается', () => words('1').isVisible())

  await editor.keyboard.press('v')
  await until('V включает правку', () => editor.locator('[data-overlay]').isVisible())
  await press(words(first), 'dblclick')
  await until('слова открыты для правки', () => app.locator('[contenteditable=plaintext-only]').count())
  await editor.keyboard.press('ControlOrMeta+a')
  await editor.keyboard.type('Проверка на Mac')
  await editor.keyboard.press('Enter')
  await until('правка видна в приложении', () => words('Проверка на Mac').isVisible())
  await until('приложение осталось каким было', () => words('1').isVisible())
  if (fs.readFileSync(code, 'utf8').includes('Проверка на Mac')) throw new Error('Правка попала в файл раньше, чем её применили')
  await shot(editor, 'flutter-edit')
  await editor.getByRole('button', { name: 'Применить' }).click()
  await until('правка записана в код', () => fs.readFileSync(code, 'utf8').includes("Text('Проверка на Mac')"))

  // As from the editor of the developer.
  fs.writeFileSync(code, fs.readFileSync(code, 'utf8').replace('Flutter Demo Home Page', 'Правка из другой программы'))
  await until('видно, что поменяли в другой программе', () => words('Правка из другой программы').isVisible())
  await shot(editor, 'flutter-applied')
  console.log(`    серверы:\n${servers().map((l) => `      ${l.slice(0, 160)}`).join('\n')}`)
})
if (!failed) fs.rmSync(root, { recursive: true, force: true })
process.exit(failed)
