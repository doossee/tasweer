// Tasweer opened in Tasweer: the built editor edits the source of the editor.
// The copy being edited needs a site to show, so the demo runs behind it under /demo/.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { createServer } from 'vite'

const at = (dir) => path.join(import.meta.dirname, '..', dir)

const start = async (root, options) => {
  // Plugins resolve files from the working directory in places, as they do under `vite`.
  process.chdir(root)
  const server = await createServer({ root, ...options })
  await server.listen()
  return server
}

await start(at('apps/demo'), { base: '/demo/', logLevel: 'warn', server: { port: 5274, open: false } })
const editor = await start(at('packages/editor'), { base: '/', server: { open: process.env.CI ? false : '/__tasweer/' } })

// What gets applied here is the editor's own source, so the running editor is rebuilt after it.
// The servers above have set NODE_ENV for themselves.
const build = spawn(process.execPath, [at('node_modules/vite/bin/vite.js'), 'build', '--watch', '--logLevel', 'warn'], {
  cwd: at('packages/editor'),
  env: { ...process.env, NODE_ENV: 'production' },
  stdio: 'inherit',
})
process.on('exit', () => build.kill())
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit())

editor.printUrls()
