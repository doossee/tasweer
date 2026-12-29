import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { reads } from '../src/blobs.js'
import { git } from '../src/git.js'
import { temp } from './site.js'

Object.assign(process.env, { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@localhost', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@localhost', GIT_CONFIG_GLOBAL: '/dev/null' })

const FILES = {
  'страница один.tsx': 'export const A = 1\n',
  'пусто.txt': '',
  'без конца строки.txt': 'раз\nдва',
  'windows.bat': 'echo 1\necho 2\n',
  'снимок.png': Buffer.from([137, 80, 0, 255, 10, 10, 0, 13]),
}
/** A repository with these files in its only commit, and a git that remembers what it was asked. */
const repo = (files, attributes = '') => {
  const root = temp('blobs')
  const run = (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
  run('init', '-q', '-b', 'main')
  for (const [name, content] of Object.entries({ ...files, '.gitattributes': attributes })) fs.writeFileSync(path.join(root, name), content)
  run('add', '-A')
  run('commit', '-qm', 'start')
  const asked = []
  return { asked, call: (args, options) => (asked.push(args), git(root).call(args, options)) }
}

test('много файлов коммита читаются одним запуском git', async () => {
  const { call, asked } = repo(FILES, '*.bat text eol=crlf\n')
  const names = Object.keys(FILES)
  const wanted = names.map((name) => Buffer.from(FILES[name]))
  const blob = reads(call)
  assert.deepEqual(await Promise.all([...names.map((name) => blob(`HEAD:${name}`)), blob('HEAD:нет такого'), blob('HEAD:')]), [...wanted, null, null])
  assert.equal(asked.length, 2)
  // In the folder a file may be longer than in the commit.
  const inFolder = reads(call, true)
  assert.deepEqual(await Promise.all([...names, 'нет такого'].map((name) => inFolder(`HEAD:${name}`, name))), [...names.map((name, i) => (name === 'windows.bat' ? Buffer.from('echo 1\r\necho 2\r\n') : wanted[i])), null])
  assert.equal(asked.length, 4)
  assert.deepEqual(await inFolder(`HEAD:${names[0]}`, names[0]), wanted[0])
  assert.equal(asked.length, 5)
})

test('большие файлы коммита идут частями', async () => {
  const files = Object.fromEntries([9, 9, 1, 20, 2].map((size, i) => [`${i}.bin`, Buffer.alloc(size * 1_000_000, `${i}`)]))
  const { call, asked } = repo(files)
  const blob = reads(call)
  const found = await Promise.all(Object.keys(files).map((name) => blob(`HEAD:${name}`)))
  assert.ok(Object.values(files).every((content, i) => content.equals(found[i])))
  assert.deepEqual(asked.map((args) => args[1].split('=')[0]), ['--batch-check', '--batch', '--batch', '--batch', '--batch'])
})

test('файл коммита, который не прочитать, не мешает прочитать остальные', async () => {
  const { call } = repo({ 'a.txt': 'а\n', 'b.lost': 'б\n', 'в\nдве строки.txt': 'в\n', 'г.txt': 'г\n' })
  // git stops at a file whose filter is not installed, as it is with Git LFS on a new computer.
  const isLost = (args, { input = '' } = {}) => !args[1].startsWith('--batch-check') && [...args, input].join().includes('b.lost')
  const inFolder = reads((args, options) => (isLost(args, options) ? Promise.reject(new Error('b.lost: smudge filter lost failed')) : call(args, options)), true)
  const found = await Promise.all(['a.txt', 'b.lost', 'в\nдве строки.txt', 'г.txt'].map((name) => inFolder(`HEAD:${name}`, name)))
  assert.deepEqual(found.map((bytes) => bytes?.toString() ?? null), ['а\n', null, 'в\n', 'г\n'])
})
