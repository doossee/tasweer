// Packs the finished apps into disk images for people. The zip archives stay: installed copies update from them.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { signing } from './signing.js'

const DMGBUILD = 'dmgbuild==2.0.0'

if (process.platform !== 'darwin') throw new Error('Образ .dmg собирается только на Mac')
const desktop = path.join(import.meta.dirname, '..')
const out = path.join(desktop, 'out')
const { version } = JSON.parse(fs.readFileSync(path.join(desktop, 'package.json'), 'utf8'))
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-dmg-'))
const run = (file, ...args) => execFileSync(file, args, { stdio: 'inherit' })

const certificate = await signing()
const python = path.join(temp, 'python')
run('python3', '-m', 'venv', python)
run(path.join(python, 'bin/pip'), 'install', '--quiet', '--disable-pip-version-check', DMGBUILD)

for (const [arch, kind] of [['arm64', 'apple-silicon'], ['x64', 'intel']]) {
  const app = path.join(out, `Tasweer-darwin-${arch}/Tasweer.app`)
  if (!fs.existsSync(app)) continue
  const image = path.join(out, `Tasweer-${version}-${kind}.dmg`)
  run(path.join(python, 'bin/dmgbuild'), '-s', path.join(import.meta.dirname, 'dmg.py'), '-D', `app=${app}`, 'Tasweer', image)

  // What a person would see and drag has to be whole.
  const volume = path.join(temp, arch)
  run('hdiutil', 'attach', '-nobrowse', '-readonly', '-quiet', '-mountpoint', volume, image)
  try {
    if (fs.readlinkSync(path.join(volume, 'Applications')) !== '/Applications') throw new Error('В образе нет папки «Программы»')
    if (!fs.existsSync(path.join(volume, '.DS_Store'))) throw new Error('У окна образа нет разметки')
    const copy = path.join(temp, `${arch}-copy/Tasweer.app`)
    run('ditto', path.join(volume, 'Tasweer.app'), copy)
    run('codesign', '--verify', '--deep', '--strict', copy)
  } finally {
    run('hdiutil', 'detach', '-quiet', '-force', volume)
  }
  if (certificate) {
    const { identity, keychain, api } = certificate
    run('codesign', '--sign', identity, '--keychain', keychain, '--timestamp', image)
    run('xcrun', 'notarytool', 'submit', image, '--wait', '--key', api.appleApiKey, '--key-id', api.appleApiKeyId, '--issuer', api.appleApiIssuer)
    // Fails when Apple has found something wrong.
    run('xcrun', 'stapler', 'staple', image)
  }
  console.log(`ok  ${path.basename(image)}, ${Math.round(fs.statSync(image).size / 1e6)} МБ`)
}
fs.rmSync(temp, { recursive: true, force: true })
