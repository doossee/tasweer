import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { backwards, codeAt, editsAt, isCalledSo, moves, otherwise, placeAt, relativeImport, takenBy } from '../src/renames.js'

const names = (all, aliases) => moves(new Map(Object.entries(all)), aliases && new Map(Object.entries(aliases)))

test('импорты файла ведут туда же, куда вели с прежнего места', () => {
  const code = `import { Card } from './Card'
import { cn } from "../lib/cn"
import './page.css'
import logo from '../assets/logo.svg?react'
import { useState } from 'react'
import { Button } from '@/ui/button'
export * from './parts/index'
const Lazy = lazy(() => import('./Lazy'))
`
  const moved = codeAt(code, 'src/pages/Home.tsx', 'src/pages/home/HomePage.tsx', names({ 'src/pages/Home.tsx': 'src/pages/home/HomePage.tsx' }))
  assert.deepEqual(takenBy(moved), ['../Card', '../../lib/cn', '../page.css', '../../assets/logo.svg?react', 'react', '@/ui/button', '../parts/index', '../Lazy'])
  // The way back is the same way.
  assert.equal(codeAt(moved, 'src/pages/home/HomePage.tsx', 'src/pages/Home.tsx', backwards(names({ 'src/pages/Home.tsx': 'src/pages/home/HomePage.tsx' }))), code)
  // In the same folder nothing changes, and other files have no imports at all.
  assert.equal(codeAt(code, 'src/pages/Home.tsx', 'src/pages/Start.tsx', names({ 'src/pages/Home.tsx': 'src/pages/Start.tsx' })), code)
  assert.equal(codeAt(`{ "a": "import './b'" }`, 'locales/ru.json', 'i18n/ui/ru.json', names({ 'locales/ru.json': 'i18n/ui/ru.json' })), `{ "a": "import './b'" }`)
})

test('тот, кого импортируют, тоже мог получить другое имя', () => {
  const moved = names({ 'src/ui/card.tsx': 'src/cards/Card.tsx', 'src/ui/tabs.tsx': 'src/ui/tabs/index.tsx', 'src/menu/index.tsx': 'src/nav/index.tsx', 'src/a.css': 'src/styles/a.css' }, { '@/ui/card': '@/cards/Card' })
  const at = (source) => takenBy(codeAt(`import x from '${source}'`, 'src/pages/Home.tsx', 'src/pages/Home.tsx', moved))[0]
  assert.deepEqual(['../ui/card', '../ui/card.tsx', '../ui/tabs', '../menu', '../menu/index', '../a.css', '@/ui/card', '@/ui/button', '../ui/cards'].map(at), ['../cards/Card', '../cards/Card.tsx', '../ui/tabs', '../nav', '../nav/index', '../styles/a.css', '@/cards/Card', '@/ui/button', '../ui/cards'])
  assert.deepEqual(['@/ui/card', '~/ui/card', '@/nav', '@/menu', 'ui/card', 'react'].map((source) => otherwise(source, moved.names)?.source ?? null), ['@/cards/Card', '~/cards/Card', null, '@/nav', null, null])
  assert.equal(relativeImport('src/pages/Home.tsx', 'src/pages/parts/Top.tsx'), './parts/Top')
})

test('импорты Dart ведут туда же, а похожее на них в словах остаётся как есть', () => {
  const [old, file] = ['lib/home/home_page.dart', 'lib/features/home/home_page.dart']
  const code = `import 'package:flutter/material.dart';
import 'package:shop/ui/button.dart';
import '../ui/card.dart' as ui show Card;
import 'stub.dart'
    if (dart.library.io) '../io/files.dart'
    if (dart.library.js_interop) "web.dart";
export 'parts/top.dart';

part 'home_page.g.dart';

final said = 'Письмо from "Мария"', note = "import 'card'";
`
  const moved = names({ [old]: file, 'lib/home/home_page.g.dart': 'lib/features/home/home_page.g.dart', 'lib/ui/card.dart': 'lib/design/card.dart', 'lib/ui/button.dart': 'lib/design/button.dart' }, { 'package:shop/ui/button.dart': 'package:shop/design/button.dart' })
  const next = codeAt(code, old, file, moved)
  assert.equal(next, `import 'package:flutter/material.dart';
import 'package:shop/design/button.dart';
import '../../design/card.dart' as ui show Card;
import '../../home/stub.dart'
    if (dart.library.io) '../../io/files.dart'
    if (dart.library.js_interop) "../../home/web.dart";
export '../../home/parts/top.dart';

part 'home_page.g.dart';

final said = 'Письмо from "Мария"', note = "import 'card'";
`)
  assert.equal(codeAt(next, file, old, backwards(moved)), code)
  // A patch has a mark before each line.
  assert.equal(codeAt(` export 'parts/top.dart';\n+part 'x.dart';\n`, old, file, moved), ` export '../../home/parts/top.dart';\n+part '../../home/x.dart';\n`)
  assert.equal(otherwise('package:shop/ui/button.dart', moved.names).source, 'package:shop/design/button.dart')
  // An address from the top of the package stays the same wherever the file goes that has it.
  assert.equal(codeAt("import '/ui/theme.dart';\n", old, file, moved), "import '/ui/theme.dart';\n")
  assert.equal(otherwise('/ui/button.dart', moved.names).source, '/design/button.dart')
})

test('правка переезжает вместе с файлом, а слова человека в ней остаются как есть', () => {
  const [old, file] = ['src/Home.tsx', 'src/pages/Home.tsx']
  const moved = names({ [old]: file, 'src/Card.tsx': 'src/ui/Card.tsx' })
  const code = `import { Card } from './Card'\n`
  const state = {
    sources: { r1: code },
    edits: [
      { uid: 'a', type: 'text', file: old, rev: 'r1', id: `${old}:4:7`, index: 0, was: 'Чай', value: old },
      { uid: 'b', type: 'insert', file: old, rev: 'r1', place: { after: `${old}:+a:0` }, componentKey: 'src/Card.tsx#Card', needs: [{ component: 'Card', importPath: './Card', resolved: ['./Card'] }], code: '<Card />', from: old, of: `${old}:9:3` },
      { uid: 'c', type: 'remove', file: 'src/Other.tsx', rev: 'r2', id: 'src/Other.tsx:1:1', to: old, name: old },
      { uid: 'd', type: 'patch', file: old, rev: 'r1', patch: ` import { Card } from './Card'\n+import { Top } from './Top'\n`, like: { type: 'class', file: old, target: `${old}#cva:button`, changes: { '/p': 'p-4' } } },
      { uid: 'e', type: 'list', file: old, rev: 'r1', to: 2, index: 0 },
    ],
    past: [{ edits: [{ uid: 'a', type: 'text', file: old, rev: 'r1', id: `${old}:4:7` }], files: { [old]: { before: code, after: `${code}//\n`, first: true }, 'public/a.png': { before: null, after: { kept: 'x.png' } } } }],
    future: [],
  }
  const { edits, sources, past, future } = editsAt(state, moved, (text) => (text === code ? 'r1' : 'r3'))
  assert.deepEqual(edits[0], { uid: 'a', type: 'text', file, rev: 'r3', id: `${file}:4:7`, index: 0, was: 'Чай', value: old })
  assert.deepEqual(edits[1], { uid: 'b', type: 'insert', file, rev: 'r3', place: { after: `${file}:+a:0` }, componentKey: 'src/ui/Card.tsx#Card', needs: [{ component: 'Card', importPath: '../ui/Card', resolved: ['../ui/Card'] }], code: '<Card />', from: file, of: `${file}:9:3` })
  assert.deepEqual(edits[2], { uid: 'c', type: 'remove', file: 'src/Other.tsx', rev: 'r2', id: 'src/Other.tsx:1:1', to: file, name: old })
  assert.deepEqual([edits[3].patch, edits[3].like.target], [` import { Card } from '../ui/Card'\n+import { Top } from '../Top'\n`, `${file}#cva:button`])
  assert.deepEqual([edits[4].to, sources.r3], [2, `import { Card } from '../ui/Card'\n`])
  assert.deepEqual(past[0].files, { [file]: { before: `import { Card } from '../ui/Card'\n`, after: `import { Card } from '../ui/Card'\n//\n`, first: true }, 'public/a.png': { before: null, after: { kept: 'x.png' } } })
  assert.deepEqual([past[0].edits[0].id, future, placeAt(`${file}:1:1`, backwards(moved))], [`${file}:4:7`, [], `${old}:1:1`])
})

test('имя файла сравнивают до буквы, даже если диску всё равно', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-names-'))
  fs.mkdirSync(path.join(root, 'src/Ui'), { recursive: true })
  fs.writeFileSync(path.join(root, 'src/Ui/card.tsx'), '')
  assert.deepEqual(['src/Ui/card.tsx', 'src/Ui/Card.tsx', 'src/ui/card.tsx', 'src/Ui/tabs.tsx', 'src/Menu/tabs.tsx'].map((file) => isCalledSo(root, file)), [true, false, false, false, false])
})
