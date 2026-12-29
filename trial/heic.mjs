// Temporary: a photo of an iPhone on its way to the site, on a real Mac.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const desktop = path.resolve(process.argv[2])
const { Assets, kindOf } = await import(path.join(desktop, '../tasweer/src/assets.js'))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'heic-'))
const run = (f, ...a) => execFileSync(f, a.map(String), { encoding: 'utf8', timeout: 60_000 }).trim()
const heic = path.join(import.meta.dirname, 'heic')
run('swiftc', path.join(import.meta.dirname, 'heic.swift'), '-o', heic)
const photos = fs.readdirSync(path.join(import.meta.dirname, 'pics')).filter((f) => /\.jpe?g$/.test(f)).slice(0, 2)
let bad = 0
for (const photo of photos) for (const turned of [1, 6]) {
  const from = path.join(dir, `IMG_${turned}.HEIC`)
  console.log(photo, turned, run(heic, path.join(import.meta.dirname, 'pics', photo), from, turned), run(heic, 'say', from))
  const assets = new Assets(path.join(dir, 'site' + turned))
  try {
    const { kept, bytes } = await assets.keep(fs.readFileSync(from).toString('base64'))
    const said = run(heic, 'say', assets.file(kept))
    const [, width, height, way, place] = said.match(/ (\d+)x(\d+) turned (\d) place (\w+)/)
    const [, w, h] = run(heic, 'say', from).match(/ (\d+)x(\d+)/)
    // On its side: either the pixels are turned, or the mark of it is still there.
    const upright = turned === 1 ? width === w && height === h && way === '1' : (way === '6' && width === w && height === h) || (way === '1' && width === h && height === w)
    if (!upright || place !== 'false' || kindOf(assets.read(kept))[0] !== 'jpg') bad++, console.log(`FAIL  ${kept} ${said}`)
    else console.log(`ok    ${bytes} байт, ${said}`)
  } catch (e) { bad++; console.log('FAIL ', e.message) }
}
console.log(bad ? `не прошло: ${bad}` : 'всё прошло')
process.exit(bad ? 1 : 0)
