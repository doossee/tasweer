import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { changeIconIn, isSet, saidIn, setsOf } from '../src/icons.js'
import { parseModule } from '../src/parse.js'
import { Project } from '../src/project.js'
import { temp } from './site.js'

const SHELL = `import { Link } from "react-router"
import { Card, Category, Key, Moon, type Icon } from "iconsax-react"

const LOOK = { size: 16, variant: "Linear" } as const

const ICONS: Record<string, Icon> = {
  "/home": Category,
  "/payments": Card,
  "/access": Key,
  "/vpn": Key,
}

function navIcon(path: string) {
  const Glyph = ICONS[path] ?? Category
  return <Glyph {...LOOK} />
}

export function Shell({ items }) {
  return (
    <nav>
      {items.map((item) => (
        <Link key={item.to} to={item.to}>{navIcon(item.to)}</Link>
      ))}
      <button type="button"><Moon {...LOOK} /></button>
    </nav>
  )
}
`
const LIST = `import { Badge } from "@/ui/badge"
import { ArrowIcon } from "@/ui/arrow"
import { LINKS } from "@/links"
import { Moon, Wifi } from "iconsax-react"

export function List() {
  return (
    <main>
      <Badge icon={Wifi} title="Сеть" />
      <Moon size={18} className="text-primary" />
      <ArrowIcon className="ml-2" kind="up" />
      <svg width="20" height="20" viewBox="0 0 24 24" className="size-5" onClick={go}>
        <path d="M0 0h1" />
      </svg>
      {LINKS.map(({ to, icon: Own }) => <Own key={to} />)}
    </main>
  )
}
`
const LINKS = `import { Gift, Key } from 'iconsax-react'

export const LINKS = [
  { to: '/bonus', icon: Gift },
  { to: '/keys', icon: Key },
]
`

const BADGE = `export function Badge({ icon: Icon, title }) {
  return <span title={title}><Icon size={12} /></span>
}
`
const ARROW = `export function ArrowIcon({ className }) {
  return <svg viewBox="0 0 8 8" className={className}><path d="M0 0h1" /></svg>
}
`

/** A project of these files, and ways to do with it what the editor does. */
function project(t) {
  const root = temp('icons')
  t.after(() => fs.rmSync(root, { recursive: true }))
  for (const [name, text] of Object.entries({ 'package.json': '{"name":"x"}', 'src/Shell.tsx': SHELL, 'src/List.tsx': LIST, 'src/links.ts': LINKS, 'src/ui/badge.tsx': BADGE, 'src/ui/arrow.tsx': ARROW })) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  const resolve = async (source) => (source.startsWith('@/') ? ['.tsx', '.ts'].map((end) => path.join(root, 'src', source.slice(2)) + end).find((file) => fs.existsSync(file)) : null)
  const project = new Project({ root, resolve })
  const code = (file) => project.drafted().find((d) => d.file === file)?.code ?? project.disk(file)
  return {
    project,
    code,
    at: (file, tag) => [...project.live(project.read(file)).elements.values()].find((e) => e.tag === tag).id,
    /** Lines that are gone and that are new. */
    changed(file) {
      const [was, now] = [project.disk(file), code(file)].map((text) => text.split('\n'))
      return [...was.filter((l) => !now.includes(l)).map((l) => `- ${l.trim()}`), ...now.filter((l) => !was.includes(l)).map((l) => `+ ${l.trim()}`)]
    },
    /** Asks where the icon is, and puts another one there. */
    async swap(ids, was, name, said = []) {
      const { places } = await project.findIcon({ ids, source: 'iconsax-react', names: [was], said })
      await project.stageAll(places.map(({ file, id, way, was }) => ({ type: 'icon', ...(id ? { id } : { file, way }), was, name, source: 'iconsax-react' })))
      return places
    },
  }
}

test('наборы иконок узнаются по именам пакетов', () => {
  for (const source of ['iconsax-react', 'lucide-react', 'react-icons/fa', '@phosphor-icons/react', '@heroicons/react/24/outline', '@tabler/icons-react', 'react-feather']) assert.ok(isSet(source), source)
  for (const source of ['react', './icons', '@/icons/home', '~/icons', 'react-router']) assert.ok(!isSet(source), source)
  const mods = [SHELL, LIST, `import { Home } from 'lucide-react'\nimport type { Icon } from 'react-feather'`].map((code, i) => parseModule(`src/${i}.tsx`, code))
  assert.deepEqual(setsOf(mods), ['iconsax-react', 'lucide-react'])
})

test('места, где код называет иконки, со словами вокруг', () => {
  const found = saidIn(parseModule('src/Shell.tsx', SHELL), 'iconsax-react')
  assert.deepEqual(found.map(({ was, way, words }) => [was, way, words]), [
    ['Category', 'ICONS//home', ['/home']],
    ['Card', 'ICONS//payments', ['/payments']],
    ['Key', 'ICONS//access', ['/access']],
    ['Key', 'ICONS//vpn', ['/vpn']],
    ['Category', 'navIcon/Glyph', []],
  ])
})

test('иконка в разметке: меняется имя, остальное остаётся', async (t) => {
  const { at, changed, swap } = project(t)
  await swap([at('src/List.tsx', 'Moon')], 'Moon', 'Sun1')
  assert.deepEqual(changed('src/List.tsx'), ['- import { Moon, Wifi } from "iconsax-react"', '- <Moon size={18} className="text-primary" />', '+ import { Sun1, Wifi } from "iconsax-react"', '+ <Sun1 size={18} className="text-primary" />'])
})

test('иконка меню: место в коде находится по адресу ссылки', async (t) => {
  const { project: p, at, changed, swap } = project(t)
  const ids = [at('src/Shell.tsx', 'Glyph'), at('src/Shell.tsx', 'Link')]
  assert.deepEqual((await swap(ids, 'Card', 'Wallet')).map((o) => o.way), ['ICONS//payments'])
  // Two pages have the same icon, and only the address tells which one is meant.
  assert.equal((await p.findIcon({ ids, source: 'iconsax-react', names: ['Key'], said: [] })).places.length, 2)
  await swap(ids, 'Key', 'Shield', ['Доступ', '/vpn?tab=1'])
  assert.deepEqual(changed('src/Shell.tsx'), [
    '- import { Card, Category, Key, Moon, type Icon } from "iconsax-react"', '- "/payments": Card,', '- "/vpn": Key,',
    '+ import { Category, Key, Moon, type Icon, Shield, Wallet } from "iconsax-react"', '+ "/payments": Wallet,', '+ "/vpn": Shield,',
  ])
})

test('иконка, которую отдают компоненту, меняется там, где её отдали', async (t) => {
  const { at, changed, swap } = project(t)
  await swap([at('src/ui/badge.tsx', 'Icon'), at('src/ui/badge.tsx', 'span'), at('src/List.tsx', 'Badge')], 'Wifi', 'Global')
  assert.deepEqual(changed('src/ui/badge.tsx'), [])
  assert.deepEqual(changed('src/List.tsx').filter((l) => /Badge/.test(l)), ['- <Badge icon={Wifi} title="Сеть" />', '+ <Badge icon={Global} title="Сеть" />'])
})

test('иконка из данных в соседнем файле', async (t) => {
  const { project: p, at, code, swap } = project(t)
  const ids = [at('src/List.tsx', 'Own')]
  await swap(ids, 'Key', 'Lock1', ['/keys'])
  await swap(ids, 'Lock1', 'Shield', ['/keys'])
  assert.equal(code('src/links.ts'), LINKS.replace('Gift, Key', 'Gift, Shield').replace('icon: Key', 'icon: Shield'))
  assert.equal(p.edits.length, 1)
  await swap(ids, 'Shield', 'Key', ['/keys'])
  assert.equal(p.edits.length, 0)
})

test('ещё одна замена продолжает прежнюю, а возврат к первой иконке убирает правку', async (t) => {
  const { project: p, at, code, swap } = project(t)
  const id = at('src/List.tsx', 'Moon')
  await swap([id], 'Moon', 'Sun1')
  await swap([id], 'Sun1', 'Star')
  assert.equal(p.edits.length, 1)
  assert.equal(p.edits[0].was, 'Moon')
  await swap([id], 'Star', 'Moon')
  assert.equal(p.edits.length, 0)
  assert.equal(code('src/List.tsx'), LIST)
})

test('на место рисунка из кода встаёт иконка набора', async (t) => {
  const { project: p, at, changed } = project(t)
  const props = { size: 20, variant: 'Linear', color: 'currentColor' }
  await p.stage({ type: 'icon', id: at('src/List.tsx', 'svg'), was: null, name: 'Star', source: 'iconsax-react', props })
  await p.stage({ type: 'icon', id: at('src/List.tsx', 'ArrowIcon'), was: null, name: 'ArrowUp', source: 'iconsax-react', props })
  const lines = changed('src/List.tsx')
  assert.ok(lines.includes('+ <Star size={20} variant="Linear" color="currentColor" className="size-5" onClick={go} />'))
  assert.ok(lines.includes('+ <ArrowUp size={20} variant="Linear" color="currentColor" className="ml-2" />'))
  assert.ok(!lines.some((l) => /^\+.*(path|svg)/.test(l)))
  assert.ok(lines.includes('- import { ArrowIcon } from "@/ui/arrow"'))
})

test('имя, занятое в файле, не мешает иконке', async (t) => {
  const { project: p, at, code } = project(t)
  await p.stage({ type: 'icon', id: at('src/Shell.tsx', 'Moon'), was: 'Moon', name: 'Link', source: 'iconsax-react' })
  assert.match(code('src/Shell.tsx'), /Link as LinkIcon/)
  assert.match(code('src/Shell.tsx'), /<LinkIcon \{\.\.\.LOOK\} \/>/)
})

test('новая иконка рядом с блоком', async (t) => {
  const { project: p, at, changed } = project(t)
  const { select } = await p.stage({ type: 'insert', icon: { name: 'Star', source: 'iconsax-react', props: { size: 18 } }, place: { after: at('src/List.tsx', 'Badge') } })
  assert.ok(select)
  assert.deepEqual(changed('src/List.tsx'), ['- import { Moon, Wifi } from "iconsax-react"', '+ import { Moon, Star, Wifi } from "iconsax-react"', '+ <Star size={18} />'])
})

test('набор, взятый целиком', () => {
  const code = 'import * as Icons from "lucide-react"\nexport const Page = () => <Icons.Home size={20}></Icons.Home>\n'
  const [id] = parseModule('src/Page.tsx', code).elements.keys()
  assert.equal(changeIconIn('src/Page.tsx', code, { id, was: 'Home', name: 'Star', source: 'lucide-react' }), code.replaceAll('Icons.Home', 'Icons.Star'))
})

test('в списке по строкам новое имя получает свою строку', () => {
  const code = `import {
  Card,
  Moon,
} from 'iconsax-react'

export const Page = () => <><Card /><Moon /></>
`
  const id = [...parseModule('src/Page.tsx', code).elements.keys()].at(-1)
  const swap = (name) => changeIconIn('src/Page.tsx', code, { id, was: 'Moon', name, source: 'iconsax-react' }).split(' from')[0]
  assert.equal(swap('Star'), 'import {\n  Card,\n  Star,\n}')
  assert.equal(swap('Add'), 'import {\n  Add,\n  Card,\n}')
})

test('чужое имя вместо иконки не пройдёт', async (t) => {
  const { project: p, at } = project(t)
  const id = at('src/List.tsx', 'Moon')
  await assert.rejects(p.stage({ type: 'icon', id, was: 'Moon', name: 'x />', source: 'iconsax-react' }), /нет/)
  await assert.rejects(p.stage({ type: 'icon', id, was: 'Moon', name: 'Star', source: './own' }), /нет/)
  await assert.rejects(p.stage({ type: 'icon', id, was: 'Sun1', name: 'Star', source: 'iconsax-react' }), /другая/)
})
