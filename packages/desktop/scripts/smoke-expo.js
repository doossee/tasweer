// The first minutes with an app on React Native in the packed app: one that has just been made with Expo asks for its packages, and then for those
// that show it in a browser. Its words and their look are changed and written into the code.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { check, servers, shot, until } from './packed.js'

const minutes = (n) => n * 60_000
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-first-expo-'))
const project = path.join(root, 'first-expo')
const code = path.join(project, 'App.tsx')
execFileSync('npx', ['-y', 'create-expo-app@latest', 'first-expo', '--template', 'blank-typescript@sdk-58', '--no-install'], { cwd: root, env: { ...process.env, EXPO_NO_TELEMETRY: '1' }, stdio: 'inherit' })

const failed = await check(async ({ window, open, editor: opened }) => {
  await open(project)
  const button = (name) => window.getByRole('button', { name })
  await until('приложению не хватает пакетов', () => button('Установить зависимости').isVisible())
  await button('Установить зависимости').click()
  // A new app is made for phones, and nothing in it shows it in a browser.
  await until('и тех, что показывают его в браузере', () => button('Установить эти пакеты').isVisible(), minutes(4))
  await shot(window, 'expo-packages')
  await button('Установить эти пакеты').click()
  const editor = await opened(minutes(5))
  const page = editor.frameLocator('iframe[data-device]').first()
  const words = (text) => page.getByText(text, { exact: true })
  const first = 'Open up App.tsx to start working on your app!'
  await until('приложение видно в редакторе', () => words(first).isVisible(), minutes(3))
  await shot(editor, 'expo')

  const press = async (text, how = 'click') => {
    const { x, y, width, height } = await words(text).boundingBox()
    await editor.mouse[how](x + width / 2, y + height / 2)
  }
  await editor.keyboard.press('v')
  await until('V включает правку', () => editor.locator('[data-overlay]').isVisible())
  await press(first, 'dblclick')
  await until('слова открыты для правки', () => page.locator('[contenteditable=plaintext-only]').count())
  await editor.keyboard.press('ControlOrMeta+a')
  await editor.keyboard.type('Проверка на Mac')
  await editor.keyboard.press('Enter')
  await until('правка видна в приложении', () => words('Проверка на Mac').isVisible())
  await press('Проверка на Mac')
  await editor.locator('[data-quick]').getByRole('button', { name: 'Размер' }).click()
  await editor.locator('[data-slot=popover-content] button').filter({ hasText: /^24/ }).first().click()
  await until('слова стали больше', async () => (await words('Проверка на Mac').evaluate((dom) => getComputedStyle(dom).fontSize)) === '24px')
  const now = () => fs.readFileSync(code, 'utf8')
  if (/Проверка на Mac|fontSize/.test(now())) throw new Error('Правка попала в файл раньше, чем её применили')
  await shot(editor, 'expo-edit')
  await editor.getByRole('button', { name: 'Применить' }).click()
  await until('правка записана в код', () => /<Text style=\{styles\.text\}>Проверка на Mac<\/Text>/.test(now()) && /text: \{\s*fontSize: 24,?\s*\}/.test(now()))

  // As from the editor of the developer.
  fs.writeFileSync(code, now().replace('Проверка на Mac', 'Правка из другой программы'))
  await until('видно, что поменяли в другой программе', () => words('Правка из другой программы').isVisible())
  await shot(editor, 'expo-applied')
  console.log(`    серверы:\n${servers().map((l) => `      ${l.slice(0, 160)}`).join('\n')}`)
})
if (!failed) fs.rmSync(root, { recursive: true, force: true })
process.exit(failed)
