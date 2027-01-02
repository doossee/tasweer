// A small project of Flutter, with a made-up Flutter that only tells what its widgets take: code is read and written without the real one.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import os from 'node:os'
import { openDesk } from '../src/desk.js'
import { FlutterProject } from '../src/flutter/project.js'
import { stuck } from '../src/flutter/troubles.js'

const HERE = fileURLToPath(new URL('./flutter/', import.meta.url))

/**
 * A copy of the shop, with other files put into it.
 * @param {Record<string, string | Buffer | null>} [files] by their names in the project, and null for one that is not there
 */
export async function shop(files = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-flutter-')))
  fs.cpSync(path.join(HERE, 'shop'), root, { recursive: true })
  const put = (file, text) => {
    const full = path.join(root, file)
    if (text === null) return fs.rmSync(full, { force: true })
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, text)
  }
  put('.dart_tool/package_config.json', JSON.stringify({ configVersion: 2, packages: [
    ...fs.readdirSync(path.join(HERE, 'packages')).map((name) => ({ name, rootUri: pathToFileURL(path.join(HERE, 'packages', name)).href, packageUri: 'lib/', languageVersion: '3.8' })),
    { name: 'shop', rootUri: '../', packageUri: 'lib/', languageVersion: '3.8' },
  ] }))
  for (const [file, text] of Object.entries(files)) put(file, text)
  const project = new FlutterProject({ root, options: {}, base: '/__tasweer', publicDir: '', resolve: async () => null })
  await project.loadPalette()
  const elements = (file) => [...project.live(project.read(file)).elements.values()]
  const widget = (file, tag, nth = 0) => elements(file).filter((el) => el.tag === tag)[nth].id
  return {
    root, project, put, elements,
    /** The id of a widget in the code: the nth with this name in the file, as it is now. */
    widget,
    /** The id by which the editor knows a widget: that of the block which it is, or is a part of. */
    at: (file, tag, nth) => project.coreOf(widget(file, tag, nth)),
    /** The code with the drafts, as it would be written. */
    code: (file) => project.drafted().find((d) => d.file === file)?.code ?? fs.readFileSync(path.join(root, file), 'utf8'),
    onDisk: (file) => fs.readFileSync(path.join(root, file), 'utf8'),
  }
}

/** The editor's server for a project of Flutter, with nothing in the place of the running app. */
export async function deskFor(t, root, more = {}) {
  let listen
  /** @type {import('../src/desk.js').Host} */
  const host = {
    platform: 'flutter', title: 'Flutter', root, base: '/', logger: { info() {}, error: console.error },
    listening: new Promise((done) => (listen = done)), resolve: async () => null, makeProject: (about) => new FlutterProject(about),
    refresh: async () => {}, reload() {}, send() {}, modules: () => [], loaded: () => [], stuck: (start) => stuck(start, true), ...more,
  }
  const desk = await openDesk(host)
  const server = http.createServer((req, res) => desk.handle(req, res, () => res.writeHead(404).end('app')))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => {
    desk.close()
    server.close()
  })
  const url = `http://127.0.0.1:${server.address().port}`
  listen(`${url}/`)
  const call = async (name, body) => (await fetch(`${url}/__tasweer/${name}`, body && { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body: JSON.stringify(body) })).json()
  return { desk, call, url }
}

/** One widget in a page of its own, and all that is needed to speak of it. */
export const pageWith = (widget, { before = '', imports = '' } = {}) => `import 'package:flutter/material.dart';
${imports}
class Page extends StatelessWidget {
  const Page({super.key});

  @override
  Widget build(BuildContext context) {
${before}    return ${widget};
  }
}
`

/** The page that a test edits. */
export const PAGE = 'lib/trial.dart'
/** Makes edits of a page in a project of its own. Every edit gets `at(tag, nth)` for the place of a widget in the page as it is by then. */
export async function edited(code, makes, { files, ...more } = {}) {
  const lab = await shop({ [PAGE]: code.includes('class ') ? code : pageWith(code, more), ...files })
  for (const make of [makes].flat()) await lab.project.stage(make((tag, nth) => lab.at(PAGE, tag, nth), lab), 'правка')
  return lab
}
/** What the page gives after that, on one line. */
export async function shownBy(...told) {
  const now = (await edited(...told)).code(PAGE)
  return now.slice(now.indexOf('return ') + 7, now.lastIndexOf(';\n  }\n}')).replace(/\s*\n\s*/g, ' ').replace(/([([]) /g, '$1').replace(/,? ([)\]])/g, '$1')
}
export const wrap = (tag, nth = 0, direction = 'row') => (at) => ({ type: 'wrap', id: at(tag, nth), direction, name: 'ряд' })
export const move = (tag, nth, place) => (at) => ({ type: 'move', id: at(tag, nth), place: place(at) })
export const remove = (tag, nth = 0) => (at) => ({ type: 'remove', id: at(tag, nth) })
export const copy = (tag, nth = 0) => (at) => ({ type: 'duplicate', id: at(tag, nth) })
export const dress = (tag, changes, nth = 0) => (at) => ({ type: 'class', target: at(tag, nth), changes })
