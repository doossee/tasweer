// Builds Tasweer.app for both kinds of Mac and packs each into a zip. Works on a Mac and on Linux.
// On Linux the signature is made with rcodesign (https://github.com/indygreg/apple-platform-rs).
import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { whisper } from './whisper.js'

const desktop = path.join(import.meta.dirname, '..')
const out = path.join(desktop, 'out')
const stage = path.join(out, 'app')
const readPackage = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
const own = readPackage(desktop)
const archs = process.argv[2]?.split(',') ?? ['arm64', 'x64']

fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(stage, { recursive: true })
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: 'tasweer-desktop', productName: own.productName, version: own.version, type: 'module', main: own.main }, null, 2))
fs.cpSync(path.join(desktop, 'src'), path.join(stage, 'src'), { recursive: true })

/** Only what runs goes in: the plugin, the built interface and their few dependencies. */
const packed = new Set()
function pack(name, from) {
  if (packed.has(name)) return
  packed.add(name)
  const dir = createRequire(path.join(from, 'package.json')).resolve.paths(name).map((d) => path.join(d, name)).find((d) => fs.existsSync(d))
  const root = fs.realpathSync(dir)
  fs.cpSync(root, path.join(stage, 'node_modules', name), { recursive: true, filter: (f) => !/^(node_modules|test)$/.test(path.relative(root, f).split(path.sep)[0]) })
  for (const next of Object.keys(readPackage(root).dependencies ?? {})) pack(next, root)
}
pack('tasweer', desktop)
if (!fs.existsSync(path.join(stage, 'node_modules/tasweer/dist/desktop.html'))) throw new Error('Сначала соберите интерфейс: npm run build:editor')

const id = 'dev.tasweer.desktop'
const why = 'Tasweer открывает проекты, которые лежат в этой папке.'
for (const arch of archs) {
  const [dir] = await packager({
    dir: stage,
    out,
    platform: 'darwin',
    arch,
    name: own.productName,
    electronVersion: readPackage(path.dirname(createRequire(import.meta.url).resolve('electron/package.json'))).version,
    appBundleId: id,
    appCategoryType: 'public.app-category.developer-tools',
    icon: path.join(desktop, 'assets/icon.icns'),
    // The developer's own Node runs the plugin, and it cannot read inside an archive.
    asar: false,
    // Built by whisper.js. Without it the app has no microphone button.
    extraResource: [whisper(arch), `${whisper(arch)}.LICENSE`].filter((f) => fs.existsSync(f)),
    prune: false,
    extendInfo: {
      CFBundleDocumentTypes: [{ CFBundleTypeName: 'Folder', CFBundleTypeRole: 'Editor', LSHandlerRank: 'None', LSItemContentTypes: ['public.folder'] }],
      NSDocumentsFolderUsageDescription: why,
      NSDesktopFolderUsageDescription: why,
      NSDownloadsFolderUsageDescription: why,
      NSMicrophoneUsageDescription: 'Чтобы диктовать задачи для Claude. Речь распознаётся на этом Mac.',
    },
  })
  const app = path.join(dir, `${own.productName}.app`)
  // Packing changes the bundle, and Apple silicon starts nothing with a broken signature.
  if (process.platform === 'darwin') {
    const sign = (...options) => execFileSync('codesign', ['--force', '--sign', '-', ...options, app], { stdio: 'inherit' })
    sign('--deep')
    // Without a certificate macOS would take every version for another app and forget what this one was allowed, the microphone too.
    sign(`-r=designated => identifier "${id}"`)
  }
  else execFileSync(process.env.RCODESIGN ?? 'rcodesign', ['sign', app], { stdio: ['ignore', 'ignore', 'inherit'] })
  const zip = path.join(out, `Tasweer-${own.version}-${arch === 'arm64' ? 'apple-silicon' : 'intel'}.zip`)
  if (process.platform === 'darwin') execFileSync('ditto', ['-c', '-k', '--keepParent', app, zip])
  else execFileSync('zip', ['-qry', zip, `${own.productName}.app`], { cwd: dir })
  console.log(zip)
}
