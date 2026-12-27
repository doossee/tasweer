// Temporary: the whole window with the Mac's own buttons, and whether it can be dragged by the editor's top line.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron } from 'playwright-core'

const desktop = path.join(import.meta.dirname, '..')
const demo = path.join(desktop, '../../apps/demo')
const shots = path.join(desktop, 'out/smoke')
fs.mkdirSync(shots, { recursive: true })
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-look-'))
const run = (file, ...args) => {
  try {
    return execFileSync(file, args, { encoding: 'utf8' })
  } catch (e) {
    console.log(`${file}: ${e.message}`)
  }
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const app = await _electron.launch({ executablePath: path.join(desktop, 'out/Tasweer-darwin-arm64/Tasweer.app/Contents/MacOS/Tasweer'), args: [], env: { ...process.env, TASWEER_HOME: home, TASWEER_USER_DATA: path.join(home, 'app') } })
const window = await app.firstWindow()
const shot = async (name) => {
  await wait(800)
  run('screencapture', '-x', path.join(shots, `${name}.png`))
  run('sips', '-Z', '1100', '-s', 'format', 'jpeg', '-s', 'formatOptions', '45', path.join(shots, `${name}.png`), '--out', path.join(shots, `${name}.jpg`))
  console.log(`PIC ${name} ${fs.readFileSync(path.join(shots, `${name}.jpg`)).toString('base64')}`)
}
const bounds = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds())
const dragAt = async (name, dx, dy) => {
  const { x, y } = await bounds()
  run('cliclick', '-e', '200', `dd:${x + dx},${y + dy}`, `dm:${x + dx + 30},${y + dy + 20}`, `du:${x + dx + 60},${y + dy + 40}`)
  await wait(500)
  const now = await bounds()
  console.log(`drag ${name}: ${JSON.stringify([x, y])} -> ${JSON.stringify([now.x, now.y])}`)
}
await app.evaluate(({ dialog, BrowserWindow }, folder) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  BrowserWindow.getAllWindows()[0].setBounds({ x: 40, y: 60, width: 1280, height: 760 })
}, demo)
await wait(1500)
await shot('1-welcome')
await window.getByRole('button', { name: 'Открыть проект' }).last().click()
let editor
for (let i = 0; i < 120 && !editor; i++, await wait(500)) editor = app.windows().find((p) => p.url().includes('/__tasweer/'))
await editor.locator('iframe[data-device]').first().waitFor()
await wait(3000)
await shot('2-list')
await dragAt('list', 110, 20)
await dragAt('editor, list shown', 470, 20)
await window.getByRole('button', { name: 'Скрыть список' }).click()
await shot('3-no-list')
const bar = await editor.locator('[data-bar]').boundingBox()
const address = await editor.locator('[data-address]').boundingBox()
await dragAt('editor, no list', Math.round(address.x - 14), 20)
await dragAt('editor, near the edge', Math.round(address.x + address.width + 12), 3)
console.log(JSON.stringify({ bar, address }))
await editor.getByRole('button', { name: 'Показать список' }).click()
await wait(500)
console.log('list back:', await window.locator('[data-sidebar]').isVisible())
await editor.keyboard.press('Meta+Backslash')
await shot('4-bare')
await app.close().catch(() => {})
process.exit()
