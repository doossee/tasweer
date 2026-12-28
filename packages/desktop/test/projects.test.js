import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-projects-')))
// Tests that run at the same time write to the list they share.
process.env.TASWEER_HOME = temp()
const { register } = await import('tasweer/registry')
const { Projects } = await import('../src/projects.js')

test('проект, который открыли в терминале позже приложения, показывается оттуда', async () => {
  const root = temp()
  register({ name: 'site', root, url: 'http://127.0.0.1:1/' })
  const projects = new Projects({ env: Promise.resolve({}), changed() {} })
  const server = http.createServer((req, res) => res.end(JSON.stringify({ root, pid: 1 })))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}/`
  register({ name: 'site', root, url })
  await projects.start(root)
  server.close()
  const [project] = projects.list()
  assert.deepEqual([project.status, project.url, project.own], ['running', url, false])
})
