// The first minutes with a site on Angular in the packed app: a site that has just been made with `ng new` asks for its packages,
// is built by its own builder, its words are changed and written into the template.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { check, servers, shot, until } from './packed.js'

const minutes = (n) => n * 60_000
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-first-site-'))
const project = path.join(root, 'first-site')
const code = path.join(project, 'src/app/app.html')
execFileSync('npx', ['-y', '@angular/cli@22', 'new', 'first-site', '--defaults', '--skip-git', '--skip-install'], { cwd: root, env: { ...process.env, NG_CLI_ANALYTICS: 'false' }, stdio: 'inherit' })

const failed = await check(async ({ window, open, editor: opened }) => {
  await open(project)
  const install = window.getByRole('button', { name: 'Установить зависимости' })
  await until('сайту не хватает пакетов', () => install.isVisible())
  await install.click()
  const editor = await opened(minutes(5))
  const page = editor.frameLocator('iframe[data-device]').first()
  const words = page.locator('main p').first()
  await until('сайт виден в редакторе', () => words.isVisible(), minutes(2))
  await until('и он помечен', () => page.locator('main p[data-tsv]').count())
  await shot(editor, 'angular')

  await editor.keyboard.press('v')
  await until('V включает правку', () => editor.locator('[data-overlay]').isVisible())
  const { x, y, width, height } = await words.boundingBox()
  await editor.mouse.dblclick(x + width / 2, y + height / 2)
  await until('слова открыты для правки', () => page.locator('[contenteditable=plaintext-only]').count())
  await editor.keyboard.press('ControlOrMeta+a')
  await editor.keyboard.type('Проверка на Mac')
  await editor.keyboard.press('Enter')
  await until('правка видна на сайте', async () => (await words.innerText()) === 'Проверка на Mac')
  if (fs.readFileSync(code, 'utf8').includes('Проверка на Mac')) throw new Error('Правка попала в файл раньше, чем её применили')
  await shot(editor, 'angular-edit')
  await editor.getByRole('button', { name: 'Применить' }).click()
  await until('правка записана в шаблон', () => fs.readFileSync(code, 'utf8').includes('<p>Проверка на Mac</p>'))

  // As from the editor of the developer.
  fs.writeFileSync(code, fs.readFileSync(code, 'utf8').replace('Hello, {{', 'Правка из другой программы, {{'))
  await until('видно, что поменяли в другой программе', async () => (await page.locator('main h1').innerText()) === 'Правка из другой программы, first-site')
  await shot(editor, 'angular-applied')
  console.log(`    серверы:\n${servers().map((l) => `      ${l.slice(0, 160)}`).join('\n')}`)
})
if (!failed) fs.rmSync(root, { recursive: true, force: true })
process.exit(failed)
