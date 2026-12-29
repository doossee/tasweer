// A small project of Flutter, with a made-up Flutter that only tells what its widgets take: code is read and written without the real one.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import os from 'node:os'
import { FlutterProject } from '../src/flutter/project.js'

const HERE = fileURLToPath(new URL('./flutter/', import.meta.url))

/**
 * A copy of the shop, with other files put into it.
 * @param {Record<string, string | null>} [files] by their names in the project, and null for one that is not there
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
  return {
    root, project, put, elements,
    /** The id of a widget: the nth with this name in the file, as the code is now. */
    at: (file, tag, nth = 0) => elements(file).filter((el) => el.tag === tag)[nth].id,
    /** The code with the drafts, as it would be written. */
    code: (file) => project.drafted().find((d) => d.file === file)?.code ?? fs.readFileSync(path.join(root, file), 'utf8'),
    onDisk: (file) => fs.readFileSync(path.join(root, file), 'utf8'),
  }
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
