// Flutter makes a class out of the translation files, the one that code asks for `l10n.title`. What it says has to follow them.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
/** A setting of `l10n.yaml`: `arb-dir: lib/l10n`. */
const told = (text, name) => text.match(new RegExp(`^${name}:\\s*["']?([^"'#\\n]+?)["']?\\s*(?:#.*)?$`, 'm'))?.[1]

export const isWords = (file) => file.endsWith('.arb')

/** What was asked last, and the answer: the same is wanted for a look at the changes and for writing them. */
let last = { key: '', made: Promise.resolve(new Map()) }

/**
 * The code that Flutter makes from the translations once they are like this.
 * @param {string} root
 * @param {string | undefined} sdk where Flutter is
 * @param {Map<string, string>} texts translation files by their names in the project. The others are as they are on the disk
 * @returns {Promise<Map<string, string>>} files of code by their names. None when the project does not leave this to Flutter
 */
export function codeOf(root, sdk, texts) {
  const settings = path.join(root, 'l10n.yaml')
  if (!sdk || !fs.existsSync(settings)) return Promise.resolve(new Map())
  const home = path.posix.normalize(told(fs.readFileSync(settings, 'utf8'), 'arb-dir') ?? 'lib/l10n')
  const files = new Map(['pubspec.yaml', 'l10n.yaml', ...fs.readdirSync(path.join(root, home)).filter((name) => !/\.dart$/.test(name) && fs.statSync(path.join(root, home, name)).isFile()).map((name) => path.posix.join(home, name))]
    .map((file) => [file, texts.get(file) ?? fs.readFileSync(path.join(root, file), 'utf8')]))
  const key = JSON.stringify([root, sdk, ...files])
  if (last.key !== key) last = { key, made: make(sdk, files).catch(() => new Map()) }
  return last.made
}

/** It is made in a folder of its own: the project gets nothing that the person has not seen. */
async function make(sdk, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-words-'))
  try {
    for (const [file, text] of files) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
      fs.writeFileSync(path.join(dir, file), text)
    }
    const isWindows = process.platform === 'win32'
    await run(path.join(sdk, 'bin', isWindows ? 'flutter.bat' : 'flutter'), ['--no-version-check', '--suppress-analytics', 'gen-l10n'], { cwd: dir, shell: isWindows, timeout: 60_000, env: { ...process.env, FLUTTER_SUPPRESS_ANALYTICS: 'true' } })
    const made = fs.readdirSync(dir, { recursive: true }).map((name) => name.split(path.sep).join('/')).filter((name) => /\.dart$/.test(name) && !name.startsWith('.'))
    return new Map(made.map((name) => [name, fs.readFileSync(path.join(dir, name), 'utf8')]))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

/** Whether git leaves a file out: the tools of the project make it anew wherever it is needed. */
export const isLeftOut = (root, file) => run('git', ['check-ignore', '-q', '--', file], { cwd: root }).then(() => true, () => false)
