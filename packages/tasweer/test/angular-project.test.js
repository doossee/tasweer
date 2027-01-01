// Проект на Angular целиком: компоненты, модули, страницы и картинки, которые знают друг о друге.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { sharesOf, siteIn } from '../src/angular/workspace.js'
import { detect } from '../src/config.js'
import { EditError } from '../src/errors.js'
import { Project } from '../src/project.js'
import { IconBook } from '../src/iconbook.js'
import { findIcon } from '../src/icons.js'
import { sheetsOf } from '../src/pieces.js'
import { resolver } from '../src/resolve.js'
import { settle } from '../src/settle.js'
import { temp } from './site.js'

const COMPILER = path.dirname(createRequire(import.meta.url).resolve('@angular/compiler/package.json'))
const SHOP = {
  'package.json': '{ "dependencies": { "@angular/core": "^22.0.0" } }',
  'angular.json': JSON.stringify({ projects: { shop: { sourceRoot: 'src', architect: { build: { builder: '@angular/build:application', options: { browser: 'src/main.ts', assets: [{ glob: '**/*', input: 'public' }] } }, serve: { builder: '@angular/build:dev-server' } } } } }),
  'src/index.html': '<!doctype html>\n<html lang="ru">\n  <head>\n    <title>Чай</title>\n    <base href="/">\n  </head>\n  <body><app-root></app-root></body>\n</html>\n',
  'src/app/ui/badge.component.ts': `import { Component, input } from '@angular/core';

@Component({ selector: 'app-badge', template: '<span class="rounded-full px-2"><ng-content /></span>' })
export class BadgeComponent {
  readonly tone = input<'plain' | 'new'>('plain');
}
`,
  'src/app/ui/card.ts': `import { Component, input } from '@angular/core';

@Component({ selector: 'app-card', template: '<h3>{{ title() }}</h3><ng-content />' })
export class Card {
  readonly title = input.required<string>();
}
`,
  'src/app/home.ts': `import { Component } from '@angular/core';
import { Card } from './ui/card';

@Component({ selector: 'app-home', imports: [Card], templateUrl: './home.html' })
export class Home {
  protected readonly items = ['a', 'b'];
}
`,
  'src/app/home.html': `<main>
  <h1>Чай</h1>
  <app-card title="Улун">С гор</app-card>
</main>
`,
  'src/app/about.ts': `import { Component } from '@angular/core';

@Component({
  selector: 'app-about',
  template: \`
    <h1>О нас</h1>
    <p>С 1998 года.</p>
  \`,
})
export class About {}
`,
}

/** A site on Angular in a folder of its own, with what the editor does to it. */
async function shop(t, files = {}) {
  const root = temp('angular')
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const [name, text] of Object.entries({ ...SHOP, ...files })) {
    if (text === null) continue
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  fs.mkdirSync(path.join(root, 'node_modules/@angular'), { recursive: true })
  fs.symlinkSync(COMPILER, path.join(root, 'node_modules/@angular/compiler'), 'dir')
  const site = siteIn(root)
  const configs = () => site.configs
  const find = resolver(root, { configs })
  const project = new Project({ root, resolve: async (source, importer) => find(source, importer), options: { ...detect(root), src: site.src }, known: { configs, shares: sharesOf(site), head: site.index, relative: site.relative, made: () => site.made, addressed: /^/ } })
  let model = await project.model()
  return {
    root, project,
    model: () => model,
    id: (file, tag, n = 0) => Object.values(model.elements).filter((e) => e.file === file && e.tag === tag)[n].id,
    async edit(edit) {
      await project.track(() => project.stage(edit))
      model = await project.model()
    },
    /** Somebody changes files without Tasweer. Null takes one away. */
    async outside(texts) {
      for (const [name, text] of Object.entries(texts)) {
        if (text === null) fs.rmSync(path.join(root, name))
        else fs.writeFileSync(path.join(root, name), text)
      }
      model = await project.model()
    },
    /** What the edits come to, by file. */
    changes: async () => Object.fromEntries((await project.output()).filter(({ after }) => !Buffer.isBuffer(after)).map(({ file, before, after }) => [file, linesOf(before, after)])),
  }
}
/** Lines that are only in one of two versions, "-" or "+" before them. */
function linesOf(before, after) {
  const [a, b] = [before ?? '', after ?? ''].map((text) => text.split('\n').map((line) => line.trim()).filter(Boolean))
  const only = (some, others) => others.reduce((left, line) => (left.includes(line) ? left.toSpliced(left.indexOf(line), 1) : left), some)
  return [...only(a, b).map((line) => `- ${line}`), ...only(b, a).map((line) => `+ ${line}`)]
}
const BADGE = { type: 'insert', componentKey: 'src/app/ui/badge.component.ts#BadgeComponent', name: 'Badge' }

test('компонент встаёт в шаблон, и его класс сам появляется в imports', async (t) => {
  const site = await shop(t)
  await site.edit({ ...BADGE, place: { after: site.id('src/app/home.html', 'h1') } })
  assert.deepEqual(await site.changes(), {
    'src/app/home.html': ['+ <app-badge>Текст</app-badge>'],
    'src/app/home.ts': [
      "- @Component({ selector: 'app-home', imports: [Card], templateUrl: './home.html' })",
      "+ import { BadgeComponent } from './ui/badge.component';",
      "+ @Component({ selector: 'app-home', imports: [Card, BadgeComponent], templateUrl: './home.html' })",
    ],
  })
  // What nothing stands for any more goes from there too: Angular would warn of it.
  await site.edit({ type: 'remove', id: site.id('src/app/home.html', 'Card') })
  assert.deepEqual((await site.changes())['src/app/home.ts'], [
    "- import { Card } from './ui/card';",
    "- @Component({ selector: 'app-home', imports: [Card], templateUrl: './home.html' })",
    "+ import { BadgeComponent } from './ui/badge.component';",
    "+ @Component({ selector: 'app-home', imports: [BadgeComponent], templateUrl: './home.html' })",
  ])
  site.project.edits.toReversed().forEach(({ uid }) => site.project.edits.some((e) => e.uid === uid) && site.project.unstage(uid))
  assert.deepEqual(await site.changes(), {})
})

test('новое правило идёт в стили сайта или своего компонента, а не в чужой файл и не к соседу', async (t) => {
  const pair = ['one', 'two'].map((name) => `@Component({ selector: 'app-${name}', template: '<p class="box">${name}</p>', styles: '.box { color: red }' })\nexport class ${name === 'one' ? 'One' : 'Two'} {}\n`)
  const at = await shop(t, {
    'src/app/pair.ts': `import { Component } from '@angular/core';\n\n${pair.join('\n')}`,
    'src/assets/kit.min.css': '.kit-card{margin:0}', 'src/vendor/kit.css': '.kit-card { margin: 0 }\n', 'src/theme.css': '.kit-card { gap: 0 }\n', 'src/styles.css': 'body { margin: 0 }\n',
  })
  at.project.known = { ...at.project.known, sheets: () => ['src/assets/kit.min.css', 'src/vendor/kit.css', 'src/theme.css', 'src/styles.css'] }
  const { rules, homes, isSigned } = sheetsOf(at.project)
  assert.deepEqual([homes, isSigned], [['src/styles.css', 'src/theme.css'], true])
  assert.deepEqual(rules.filter(({ file }) => file.endsWith('.ts')).map(({ file, selector, sheet, nth }) => [file, selector, sheet, nth]), [['src/app/pair.ts', '.box', undefined, 0], ['src/app/pair.ts', '.box', 1, 1]])

  const press = (key, css, way) => at.edit({ type: 'piece', name: 'Two', piece: 'Подпись', changes: { [key]: { css, ways: [way] } } })
  const place = { to: 'new', file: 'src/app/pair.ts', selector: '.box .mark', after: '.box', sheet: 1 }
  await press('/color', { color: 'blue' }, place)
  await press('/gap', { gap: '4px' }, place)
  // Once it is on the page, the editor knows it as the rule that it is.
  await press('/gap', { gap: '8px' }, { to: 'rule', file: 'src/app/pair.ts', selector: '.box .mark', at: [], nth: 0 })
  const code = at.project.current('src/app/pair.ts')
  assert.equal(at.project.edits.length, 1)
  assert.equal(code, at.project.disk('src/app/pair.ts').replace(/red \}'(?=[^']*$)/, "red } .box .mark { color: blue; gap: 8px; }'"))
  await press('/color', { color: 'blue' }, { ...place, sheet: undefined })
  assert.equal(at.project.edits.length, 2)
  assert.equal(at.project.current('src/app/pair.ts'), code.replace("red }'", "red } .box .mark { color: blue; }'"))
})

test('вид, который записан в самом шаблоне, меняется там же, а блок без класса получает его вместе с правилом', async (t) => {
  const HERO = 'src/app/hero.html'
  const html = '<style>\n  .pill {\n    gap: 4px;\n  }\n</style>\n\n<a class="pill">Чай</a>\n<a class="pill">Кофе</a>\n<p>С гор</p>\n'
  const at = await shop(t, {
    [HERO]: html, 'src/app/hero.ts': "import { Component } from '@angular/core';\n\n@Component({ selector: 'app-hero', templateUrl: './hero.html' })\nexport class Hero {}\n",
    'src/styles.css': 'body { margin: 0 }\n',
  })
  at.project.known = { ...at.project.known, sheets: () => ['src/styles.css'] }
  const { rules, held, takes } = sheetsOf(at.project)
  const HOLDER = `${HERO}#Hero`
  assert.deepEqual(rules.filter(({ file }) => file === HERO).map(({ selector, line, says }) => [selector, line, says]), [['.pill', 2, [['gap', '4px']]]])
  assert.deepEqual([held[`${HERO}?0`], takes[HOLDER]], [[HOLDER], [`${HERO}?0`]])

  const press = (key, css, way, id) => at.edit({ type: 'piece', name: 'Текст', piece: '', ...(id && { id }), changes: { [key]: { css, ways: [way] } } })
  await press('/gap', { gap: '8px' }, { to: 'rule', file: HERO, selector: '.pill', at: [], nth: 0 }, at.id(HERO, 'a'))
  await press('/color', { color: 'red' }, { to: 'own', selector: '&', file: HERO }, at.id(HERO, 'p'))
  const now = at.project.current(HERO)
  const [, name] = now.match(/<p class="([\w-]+)">С гор<\/p>/) ?? []
  assert.ok(name, now)
  assert.equal(now, html.replace('gap: 4px', 'gap: 8px').replace('<p>', `<p class="${name}">`).replace('</style>', `\n  .${name} {\n    color: red;\n  }\n</style>`))
})

test('известно, у каких компонентов какие стили, и какие есть на всём сайте', async (t) => {
  const part = (name, said) => `@Component({ selector: 'app-${name.toLowerCase()}', ${said} })\nexport class ${name} {}\n`
  const at = await shop(t, {
    'src/styles.scss': "@use 'app/look/tones';\nbody { margin: 0 }\n", 'src/app/look/_tones.scss': '.tone { margin: 0 }\n', 'src/app/look/_line.scss': '.line { margin: 0 }\n', 'src/app/look/_alone.scss': '.alone { margin: 0 }\n',
    'src/app/row.scss': '.row { gap: 0 }\n', 'src/app/both.scss': "@import '../app/look/line';\n.both { gap: 0 }\n", 'src/app/row.html': '<p class="row">Ряд</p>\n',
    'src/app/rows.ts': `import { Component } from '@angular/core';\n\n${part('Row', "templateUrl: './row.html', styleUrls: ['./row.scss', './both.scss']")}\n${part('Bar', "template: '<p>Полоса</p>', styleUrl: './both.scss', styles: `.bar { gap: 0 }`")}\n${part('Plain', "template: '<p>Без стилей</p>'")}\n${part('End', "template: '<p>Конец</p>', styles: ['@use \"./look/alone\"; .end { gap: 0 }', '.end { margin: 0 }']")}`,
  })
  const [row, bar, end] = ['row.html#Row', 'rows.ts#Bar', 'rows.ts#End'].map((key) => `src/app/${key}`)
  at.project.known = { ...at.project.known, sheets: () => ['src/styles.scss'] }
  const { held, rules } = sheetsOf(at.project)
  assert.deepEqual(held, {
    'src/styles.scss': [''], 'src/app/look/_tones.scss': [''], 'src/app/row.scss': [row], 'src/app/both.scss': [row, bar], 'src/app/look/_line.scss': [row, bar],
    // Those between quotes are counted through the file, as their rules are.
    'src/app/rows.ts?0': [bar], 'src/app/rows.ts?1': [end], 'src/app/rows.ts?2': [end], 'src/app/look/_alone.scss': [end],
  })
  assert.deepEqual(rules.filter(({ file }) => file.endsWith('.ts')).map(({ selector, sheet = 0 }) => [selector, sheet]), [['.bar', 0], ['.end', 1], ['.end', 2]])
})

test('у пункта меню настройки из типа, который класс даёт списку, а цвета меняются прямо в шаблоне', async (t) => {
  const MENU = 'src/app/menu.html'
  const at = await shop(t, {
    'src/app/menu.ts': `import { Component, signal } from '@angular/core';
import { Row } from './types';

type Line = { title: string; to: string; badge?: string; tone?: 'plain' | 'new' };

@Component({ selector: 'app-menu', templateUrl: './menu.html' })
export class Menu {
  protected readonly lines: Line[] = [
    { title: 'Чай', to: '/tea' },
    { title: 'Кофе', to: '/coffee', tone: 'new' },
  ];
  protected readonly rows = signal<Row[]>([{ name: 'Набор' }, { name: 'Улун' }]);
}
`,
    'src/app/types.ts': "export interface Row { name: string; state?: 'new' | 'done' }\n",
    [MENU]: `<nav>@for (line of lines; track line.to) { <a [href]="line.to">{{ line.title }}</a> }</nav>
<ul>@for (row of rows(); track row.name) { <li>{{ row.name }}</li> }</ul>
<svg><path fill="#10b981" [attr.stroke]="on ? '#111' : '#222'" /><path fill="url(#fade)" /><linearGradient id="fade"><stop stop-color="#abc" /></linearGradient></svg>
<p [style]="{ 'background-color': '#9c27b0' }">Вид</p>
`,
    // Between such quotes every other one of them has a slash before it.
    'src/app/note.ts': "import { Component } from '@angular/core';\n\n@Component({ selector: 'app-note', template: '<p [style]=\"{ color: \\'#9c27b0\\' }\">Вид</p>' })\nexport class Note {}\n",
  })
  const listOf = async (...names) => (await at.project.findLists({ groups: [{ items: names.map((name) => [name]), at: 0 }], files: [MENU] })).lists[0]
  const settings = ({ settings }) => settings.map(({ name, kind, values }) => [name, values ?? kind])
  const lines = await listOf('Чай', 'Кофе')
  assert.deepEqual([settings(lines), settings(await listOf('Набор', 'Улун'))], [[['to', 'text'], ['badge', 'text'], ['tone', ['plain', 'new']]], [['state', ['new', 'done']]]])
  await at.edit({ type: 'list', file: lines.file, path: lines.path, index: 0, was: lines.things[0].was, act: 'set', key: 'tone', value: 'new', name: 'Чай' })

  const paint = async (id, name, n = 0) => {
    const [place] = (await at.project.findPaints({ id })).paints.find((one) => one.name === name).colors[n].places
    await at.edit({ type: 'paint', name, by: id, ...place, text: '#0b0b0b' })
  }
  for (const [name, n] of [['fill'], ['stroke', 1]]) await paint(at.id(MENU, 'path'), name, n)
  await paint(at.id(MENU, 'path', 1), 'fill')
  await paint(at.id(MENU, 'p'), 'style.background-color')
  await paint(at.id('src/app/note.ts', 'p'), 'style.color')
  assert.deepEqual(await at.changes(), {
    'src/app/note.ts': [`- @Component({ selector: 'app-note', template: '<p [style]="{ color: \\'#9c27b0\\' }">Вид</p>' })`, `+ @Component({ selector: 'app-note', template: '<p [style]="{ color: \\'#0b0b0b\\' }">Вид</p>' })`],
    'src/app/menu.ts': ["- { title: 'Чай', to: '/tea' },", "+ { title: 'Чай', to: '/tea', tone: 'new' },"],
    [MENU]: [
      `- <svg><path fill="#10b981" [attr.stroke]="on ? '#111' : '#222'" /><path fill="url(#fade)" /><linearGradient id="fade"><stop stop-color="#abc" /></linearGradient></svg>`,
      `- <p [style]="{ 'background-color': '#9c27b0' }">Вид</p>`,
      `+ <svg><path fill="#0b0b0b" [attr.stroke]="on ? '#111' : '#0b0b0b'" /><path fill="url(#fade)" /><linearGradient id="fade"><stop stop-color="#0b0b0b" /></linearGradient></svg>`,
      `+ <p [style]="{ 'background-color': '#0b0b0b' }">Вид</p>`,
    ],
  })
})

test('карточка встаёт вместе с заголовком и текстом, а её части по одной не предлагаются', async (t) => {
  const part = (name, selector) => `import { Component } from '@angular/core';\n\n@Component({ selector: '${selector}', host: { class: 'block' }, template: '<ng-content />' })\nexport class ${name} {}\n`
  const kit = { 'src/app/ui/card.ts': null, 'src/app/home.ts': SHOP['src/app/about.ts'].replaceAll('About', 'Home').replaceAll('about', 'home'), 'src/app/home.html': null }
  for (const [name, folder] of [['CardComponent', 'src/app/ui/card'], ['HlmCard', 'src/app/ui/card/src/lib']]) {
    const own = (tail) => name.replace('Card', `Card${tail}`)
    const files = Object.fromEntries(['', 'Title', 'Content'].map((tail) => [`${folder}/card${tail.toLowerCase()}.ts`, part(own(tail), `app-card${tail && `-${tail.toLowerCase()}`}`)]))
    // What opens the menu has no look, and so nobody sees the whole of it.
    const site = await shop(t, { ...kit, ...files, 'src/app/ui/menu/menu-item.ts': part(name.replace('Card', 'MenuItem'), 'app-menu-item') })
    assert.deepEqual(site.model().insertable.map((one) => one.name), ['BadgeComponent', name])
    await site.edit({ type: 'insert', componentKey: `${folder}/card.ts#${name}`, name: 'Card', place: { after: site.id('src/app/about.ts', 'h1') } })
    const added = (await site.changes())['src/app/about.ts']
    assert.deepEqual(added.slice(-5), [`+ imports: [${[own(''), own('Title'), own('Content')].join(', ')}],`, '+ <app-card>', '+ <app-card-title>Заголовок</app-card-title>', '+ <app-card-content>Текст</app-card-content>', '+ </app-card>'])
  }
})

test('с придуманными данными компоненты Angular не предлагаются: тег в шаблоне узнаёт о них иначе, чем в React', async (t) => {
  const site = await shop(t, { 'src/app/ui/note.ts': `import { Component, input } from '@angular/core';\n\n@Component({ selector: 'app-note', template: '<p>{{ title() }}</p>' })\nexport class Note {\n  title = input.required<string>();\n}\n` })
  const keys = Object.keys(site.model().components)
  assert.ok(keys.includes('src/app/ui/note.ts#Note'))
  const { shapes } = await site.project.findShapes({ keys })
  assert.deepEqual(shapes, Object.fromEntries(keys.map((key) => [key, null])))
})

test('рядом со страницей в её папке лежат и другие компоненты: они ставятся сами по себе', async (t) => {
  const site = await shop(t, {
    'src/app/app.ts': made('App', 'app-root', '<main><h1>Чай</h1></main>'),
    'src/app/users/users.component.ts': made('UsersComponent', 'app-users', '<h2>Люди</h2>'),
    'src/app/users/avatar.component.ts': made('AvatarComponent', 'app-avatar', '<i>Лицо</i>'),
    'src/app/menu.ts': made('Menu', 'app-menu', '<nav>Меню</nav>'),
  })
  assert.deepEqual(site.model().insertable.map(({ name }) => name).toSorted(), ['BadgeComponent'])
  const at = { after: site.id('src/app/app.ts', 'h1') }
  for (const [file, name] of [['users/avatar.component', 'AvatarComponent'], ['menu', 'Menu']]) await site.edit({ type: 'insert', componentKey: `src/app/${file}.ts#${name}`, name, place: at })
  assert.equal(pageOf((await site.changes())['src/app/app.ts']).at(-1), "+ @Component({ selector: 'app-root', imports: [AvatarComponent, Menu], template: '<main><h1>Чай</h1><app-menu /><app-avatar /></main>' })")
})

test('у шаблона внутри кода всё это происходит в одном файле', async (t) => {
  const site = await shop(t)
  await site.edit({ ...BADGE, place: { after: site.id('src/app/about.ts', 'h1') } })
  assert.deepEqual(await site.changes(), {
    'src/app/about.ts': ["+ import { BadgeComponent } from './ui/badge.component';", '+ imports: [BadgeComponent],', '+ <app-badge>Текст</app-badge>'],
  })
})

test('список imports остаётся таким, каким его ведут в этом файле', async (t) => {
  const home = (settings, before = '') => `import { NgIf } from '@angular/common';\nimport { Component } from '@angular/core';\nimport { Card } from './ui/card';\n${before}\n@Component(${settings})\nexport class Home {}\n`
  const changes = async (code, ...edits) => {
    const site = await shop(t, { 'src/app/home.ts': code })
    for (const edit of edits) await site.edit(edit(site))
    return (await site.changes())['src/app/home.ts'].filter((line) => !/^. import /.test(line))
  }
  const insert = (site) => ({ ...BADGE, place: { after: site.id('src/app/home.html', 'h1') } })
  const remove = (site) => ({ type: 'remove', id: site.id('src/app/home.html', 'Card') })
  const rows = "{\n  selector: 'app-home',\n  imports: [\n    Card,\n    NgIf,\n  ],\n  templateUrl: './home.html',\n}"
  // In the order of the alphabet, and a line for each of them.
  assert.deepEqual(await changes(home(rows), insert), ['+ BadgeComponent,'])
  assert.deepEqual(await changes(home(rows), insert, remove), ['- Card,', '+ BadgeComponent,'])
  assert.deepEqual(await changes(home("{ selector: 'app-home', imports: ALL, templateUrl: './home.html' }", 'const ALL = [Card, NgIf];\n'), insert), ["- @Component({ selector: 'app-home', imports: ALL, templateUrl: './home.html' })", "+ @Component({ selector: 'app-home', imports: [ALL, BadgeComponent], templateUrl: './home.html' })"])
  // With nothing left in it the list goes.
  assert.deepEqual(await changes(home("{\n  selector: 'app-home',\n  imports: [Card],\n  templateUrl: './home.html',\n}"), remove), ['- imports: [Card],'])
})

test('файл с правками исчез, не читается или назван иначе: правки ждут его, а не ломаются', async (t) => {
  const site = await shop(t)
  const { project, id, edit, outside, changes } = site
  await edit({ type: 'text', id: id('src/app/home.html', 'h1'), index: 0, value: 'Кофе' })
  await edit({ type: 'text', id: id('src/app/about.ts', 'h1'), index: 0, value: 'Мы' })
  const all = { 'src/app/home.html': ['- <h1>Чай</h1>', '+ <h1>Кофе</h1>'], 'src/app/about.ts': ['- <h1>О нас</h1>', '+ <h1>Мы</h1>'] }
  assert.deepEqual(await changes(), all)

  // Another branch, where the pages are not there.
  await outside({ 'src/app/home.html': null, 'src/app/home.ts': null, 'src/app/about.ts': null })
  assert.equal(project.stale().size, 2)
  assert.deepEqual(project.lost(), ['src/app/home.html', 'src/app/about.ts'])
  await outside({ 'src/app/home.html': SHOP['src/app/home.html'], 'src/app/home.ts': SHOP['src/app/home.ts'], 'src/app/about.ts': SHOP['src/app/about.ts'] })
  assert.deepEqual([project.stale().size, await changes()], [0, all])

  // While the class cannot be read, nobody knows what its template is.
  await outside({ 'src/app/home.ts': SHOP['src/app/home.ts'].replace("['a', 'b']", '[') })
  assert.deepEqual([project.stale().size, await changes()], [0, all])
  await outside({ 'src/app/home.ts': SHOP['src/app/home.ts'] })

  // Called otherwise in the version that is about to come, and so not there yet.
  const names = new Map([['src/app/home.html', 'src/app/pages/start.html'], ['src/app/home.ts', 'src/app/pages/start.ts'], ['src/app/about.ts', 'src/app/pages/about.ts']])
  const moved = await project.moved(names)
  assert.deepEqual([...moved.names], [...names])
  const next = SHOP['src/app/home.html'].replace('С гор', 'С севера')
  const drafts = project.forecast(new Map([['src/app/pages/start.html', next]]), { moved, pick: () => undefined })
  assert.deepEqual([drafts.disputes, drafts.texts.get('src/app/pages/start.html')], [[], next.replace('Чай', 'Кофе')])
  assert.deepEqual(drafts.edits.map((e) => e.file), ['src/app/pages/start.html', 'src/app/pages/about.ts'])
  // A file that is no part of the code any more has nothing to edit.
  assert.equal(await project.moved(new Map([['src/app/about.ts', 'docs/about.ts']])), null)
})

const MODULES = {
  'src/app/app.module.ts': `import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { AppComponent } from './app.component';

@NgModule({
  declarations: [AppComponent],
  imports: [BrowserModule],
  bootstrap: [AppComponent],
})
export class AppModule {}
`,
  'src/app/app.component.ts': `import { Component } from '@angular/core';

@Component({ selector: 'app-root', standalone: false, templateUrl: './app.component.html' })
export class AppComponent {}
`,
  'src/app/app.component.html': '<main>\n  <h1>Чай</h1>\n</main>\n',
  'src/app/shared/shared.module.ts': `import { NgModule } from '@angular/core';
import { TagComponent } from './tag.component';

@NgModule({ declarations: [TagComponent], exports: [TagComponent] })
export class SharedModule {}
`,
  'src/app/shared/tag.component.ts': `import { Component } from '@angular/core';

@Component({ selector: 'app-tag', standalone: false, template: '<b><ng-content></ng-content></b>' })
export class TagComponent {}
`,
}
test('в проекте на модулях компонент подключается к модулю, а чужой приходит со своим', async (t) => {
  const site = await shop(t, MODULES)
  await site.edit({ ...BADGE, place: { after: site.id('src/app/app.component.html', 'h1') } })
  assert.deepEqual(await site.changes(), {
    'src/app/app.component.html': ['+ <app-badge>Текст</app-badge>'],
    'src/app/app.module.ts': ['- imports: [BrowserModule],', "+ import { BadgeComponent } from './ui/badge.component';", '+ imports: [BrowserModule, BadgeComponent],'],
  })
  await site.edit({ type: 'insert', componentKey: 'src/app/shared/tag.component.ts#TagComponent', name: 'Tag', place: { after: site.id('src/app/app.component.html', 'h1') } })
  assert.deepEqual((await site.changes())['src/app/app.module.ts'].at(-1), '+ imports: [BrowserModule, BadgeComponent, SharedModule],')
})
test('то, что модули держат в списках, находится, а чего модуль не отдаёт, на другую страницу не встаёт', async (t) => {
  const TAG = { type: 'insert', componentKey: 'src/app/shared/tag.component.ts#TagComponent', name: 'Tag' }
  const [app, shared] = ['src/app/app.module.ts', 'src/app/shared/shared.module.ts']
  const put = async (files, edit) => {
    const site = await shop(t, { ...MODULES, ...files })
    await site.edit({ ...edit, place: { after: site.id('src/app/app.component.html', 'h1') } })
    return (await site.changes())[app]
  }
  assert.equal((await put({ [shared]: MODULES[shared].replace('exports: [TagComponent]', 'exports: [...ALL]').replace('@NgModule(', 'const ALL = [TagComponent];\n\n@NgModule(') }, TAG)).at(-1), '+ imports: [BrowserModule, SharedModule],')
  assert.equal((await put({ [app]: MODULES[app].replace('declarations: [AppComponent]', 'declarations: [...PAGES]').replace('@NgModule(', 'const PAGES = [AppComponent];\n\n@NgModule(') }, BADGE)).at(-1), '+ imports: [BrowserModule, BadgeComponent],')
  await assert.rejects(put({ [shared]: MODULES[shared].replace(', exports: [TagComponent]', '') }, TAG), { message: 'Tag есть только внутри модуля SharedModule: другим страницам модуль его не отдаёт. Попросите Claude.' })
  await assert.rejects(put({ [app]: MODULES[app].replace('declarations: [AppComponent]', 'declarations: pages()') }, BADGE), { message: 'По коду не видно, к какому модулю относится App, поэтому Badge сюда не подключить. Попросите Claude.' })
})

test('шаблон, который показывают два класса, приносит новый компонент обоим', async (t) => {
  const made = (name) => `import { Component } from '@angular/core';\n\n@Component({ selector: 'app-${name.toLowerCase()}', templateUrl: './form.html' })\nexport class ${name} {}\n`
  const site = await shop(t, { 'src/app/form.html': '<form>\n  <h2>Чай</h2>\n</form>\n', 'src/app/create.ts': made('Create'), 'src/app/edit.ts': made('Edit') })
  await site.edit({ ...BADGE, place: { after: site.id('src/app/form.html', 'h2') } })
  const changes = await site.changes()
  assert.deepEqual(Object.keys(changes).toSorted(), ['src/app/create.ts', 'src/app/edit.ts', 'src/app/form.html'])
  for (const name of ['create', 'edit']) assert.deepEqual(changes[`src/app/${name}.ts`].slice(1), ["+ import { BadgeComponent } from './ui/badge.component';", `+ @Component({ selector: 'app-${name}', imports: [BadgeComponent], templateUrl: './form.html' })`])
  await site.edit({ type: 'remove', id: site.id('src/app/form.html', 'BadgeComponent') })
  assert.deepEqual(await site.changes(), {})
})

test('компонент, который узнают по его же свойству, получает это свойство один раз и не теряет', async (t) => {
  const file = 'src/app/ui/button.ts'
  const button = (type, usual) => ({ [file]: `import { Component, input } from '@angular/core';\n\n@Component({ selector: 'button[appButton]', template: '<ng-content />' })\nexport class Button {\n  readonly appButton = input<${type}>(${usual});\n}\n`, 'src/app/about.ts': SHOP['src/app/about.ts'].replace('<p>С 1998 года.</p>', '<button class="p-2">Звонок</button>') })
  const written = async (site) => (await site.changes())['src/app/about.ts'].filter((line) => /^\+ <button/.test(line))
  const put = (site, props) => site.edit({ type: 'replace', id: site.id('src/app/about.ts', 'button'), componentKey: `${file}#Button`, name: 'Button', props })
  const insert = (site) => site.edit({ type: 'insert', componentKey: `${file}#Button`, name: 'Button', place: { after: site.id('src/app/about.ts', 'h1') } })
  const set = async (site, value) => {
    await site.edit({ type: 'prop', id: site.id('src/app/about.ts', 'Button'), name: 'appButton', value })
    return written(site)
  }
  // Its type leaves no place for nothing, so it comes with the value that it has when nobody gives one.
  const strict = await shop(t, button("'primary' | 'plain'", "'plain'"))
  await insert(strict)
  assert.deepEqual(await written(strict), ['+ <button appButton="plain">Кнопка</button>'])
  assert.deepEqual(await set(strict, 'primary'), ['+ <button appButton="primary">Кнопка</button>'])
  assert.deepEqual(await set(strict, null), ['+ <button appButton="plain">Кнопка</button>'])
  const loose = await shop(t, button("'' | 'primary'", "''"))
  await insert(loose)
  assert.deepEqual(await written(loose), ['+ <button appButton>Кнопка</button>'])
  assert.deepEqual(await set(loose, 'primary'), ['+ <button appButton="primary">Кнопка</button>'])
  assert.deepEqual(await set(loose, null), ['+ <button appButton>Кнопка</button>'])
  for (const [props, said] of [[{ appButton: 'primary' }, 'primary'], [{}, 'plain']]) {
    const site = await shop(t, button("'primary' | 'plain'", "'plain'"))
    await put(site, props)
    assert.deepEqual(await written(site), [`+ <button appButton="${said}">Звонок</button>`])
  }
})

test('компонент не встаёт внутрь того, что показывает он сам, а дерево из самого себя остаётся деревом', async (t) => {
  const made = (name, template, more = '') => `import { Component } from '@angular/core';\n${more}\n@Component({ selector: 'app-${name.toLowerCase()}', ${more && `imports: [${more.match(/\w+(?= \})/)[0]}], `}template: '${template}' })\nexport class ${name} {}\n`
  const site = await shop(t, {
    'src/app/ui/card.ts': made('Card', '<div><app-logo /></div>', "import { Logo } from './logo';\n"),
    'src/app/ui/logo.ts': made('Logo', '<b>Чай</b>'),
    'src/app/ui/tree.ts': made('Tree', '<ul><li>@if (false) {<app-tree />}</li></ul>'),
    'src/app/home.html': '<main>\n  <h1>Чай</h1>\n  <app-card />\n</main>\n',
  })
  const [CARD, LOGO] = ['src/app/ui/card.ts', 'src/app/ui/logo.ts']
  const insert = (key, place) => site.edit({ type: 'insert', componentKey: key, name: 'x', place })
  const round = { message: 'Card сюда не положить: внутри него уже есть Logo, и они показывали бы друг друга без конца.' }
  await assert.rejects(insert(`${CARD}#Card`, { after: site.id(CARD, 'Logo') }), { message: 'Card нельзя положить внутрь него самого.' })
  await assert.rejects(insert(`${CARD}#Card`, { after: site.id(LOGO, 'b') }), round)
  await assert.rejects(site.edit({ type: 'replace', id: site.id(LOGO, 'b'), componentKey: `${CARD}#Card`, name: 'Card', props: {} }), round)
  await assert.rejects(site.edit({ type: 'move', id: site.id('src/app/home.html', 'Card'), place: { after: site.id(LOGO, 'b') } }), round)
  assert.deepEqual(await site.changes(), {})
  await insert('src/app/ui/tree.ts#Tree', { into: site.id('src/app/ui/tree.ts', 'ul') })
  await insert(`${LOGO}#Logo`, { after: site.id('src/app/home.html', 'h1') })
  assert.deepEqual(Object.keys(await site.changes()), ['src/app/ui/tree.ts', 'src/app/home.html', 'src/app/home.ts'])
})

/** What Claude has written, as a draft: whole files, null for one that was not there. */
const wrote = (site, files) => {
  const changes = Object.entries(files).map(([file, after]) => ({ file, before: site.project.exists(file) || site.project.created().includes(file) ? site.project.current(file) : null, after }))
  return site.project.track(() => site.project.stagePatches(changes, 'talk', 'Claude'))
}
test('новый компонент от Claude, который объявлен в своём модуле, второй раз ему не достаётся', async (t) => {
  const site = await shop(t, MODULES)
  const note = MODULES['src/app/shared/tag.component.ts'].replaceAll('Tag', 'Note').replaceAll('app-tag', 'app-note')
  const module = MODULES['src/app/shared/shared.module.ts'].replace("import { TagComponent } from './tag.component';", "$&\nimport { NoteComponent } from './note.component';").replaceAll('[TagComponent]', '[TagComponent, NoteComponent]')
  const app = MODULES['src/app/app.module.ts'].replace("import { AppComponent }", "import { SharedModule } from './shared/shared.module';\n$&").replace('[BrowserModule]', '[BrowserModule, SharedModule]')
  await wrote(site, {
    'src/app/shared/note.component.ts': note,
    'src/app/shared/shared.module.ts': module,
    'src/app/app.module.ts': app,
    'src/app/app.component.html': '<main>\n  <h1>Чай</h1>\n  <app-note>Новинка</app-note>\n</main>\n',
  })
  const texts = Object.fromEntries((await site.project.output()).map(({ file, after }) => [file, after]))
  assert.equal(texts['src/app/app.module.ts'], app)
  assert.equal(texts['src/app/shared/shared.module.ts'], module)
  // Right in the module of the page, and by way of a new file that hands it on.
  const own = MODULES['src/app/app.module.ts'].replace("import { AppComponent }", "import { NoteComponent } from './notes';\n$&").replace('[AppComponent],\n  imports', '[AppComponent, NoteComponent],\n  imports')
  const other = await shop(t, MODULES)
  await wrote(other, {
    'src/app/notes/note.component.ts': note,
    'src/app/notes/index.ts': "export * from './note.component';\n",
    'src/app/app.module.ts': own,
    'src/app/app.component.html': '<main>\n  <h1>Чай</h1>\n  <app-note>Новинка</app-note>\n</main>\n',
  })
  assert.equal(Object.fromEntries((await other.project.output()).map(({ file, after }) => [file, after]))['src/app/app.module.ts'], own)
})

test('написанное Claude не отвергается, даже если по коду не видно, откуда страница берёт компонент', async (t) => {
  const html = '<main>\n  <h1>Чай</h1>\n  <app-tag>Новинка</app-tag>\n</main>\n'
  const inside = await shop(t, { ...MODULES, 'src/app/app.module.ts': MODULES['src/app/app.module.ts'].replace('declarations: [AppComponent]', 'declarations: pages()') })
  await wrote(inside, { 'src/app/app.component.html': html })
  assert.deepEqual(await inside.changes(), { 'src/app/app.component.html': ['+ <app-tag>Новинка</app-tag>'] })
  // What was missing before keeps nobody from going on with that template.
  await inside.project.model()
  await inside.edit({ type: 'text', id: inside.id('src/app/app.component.html', 'h1'), index: 0, value: 'Кофе' }).catch((error) => assert.fail(error.message))
  // Settings of a class that are made elsewhere cannot be read, and what is there is there.
  const made = await shop(t, { 'src/app/home.ts': "import { Component } from '@angular/core';\nimport { BadgeComponent } from './ui/badge.component';\n\nconst how = { selector: 'app-home', templateUrl: './home.html', imports: [BadgeComponent] };\n@Component(how)\nexport class Home {}\n" })
  await wrote(made, { 'src/app/home.html': '<main>\n  <app-badge>Новинка</app-badge>\n</main>\n' })
  assert.deepEqual(Object.keys(await made.changes()), ['src/app/home.html'])
})

test('компонент находится и по пути, который назван только в настройках самого сайта', async (t) => {
  const config = JSON.parse(SHOP['angular.json'])
  config.projects.shop.architect.build.options.tsConfig = 'tsconfig.app.json'
  const site = await shop(t, {
    'angular.json': JSON.stringify(config),
    'tsconfig.json': '{ "compilerOptions": {} }',
    'tsconfig.app.json': '{ "extends": "./tsconfig.json", "compilerOptions": { "paths": { "@ui/*": ["./src/app/ui/*"] } } }',
    'src/app/home.ts': SHOP['src/app/home.ts'].replace("from './ui/card';", "from '@ui/card';\nimport { BadgeComponent } from '@ui/badge.component';").replace('[Card]', '[Card, BadgeComponent]'),
  })
  await site.edit({ ...BADGE, place: { after: site.id('src/app/home.html', 'h1') } })
  assert.deepEqual(Object.keys(await site.changes()), ['src/app/home.html'], 'этот класс его уже знает')
  // Another one gets it by the same way.
  await site.edit({ ...BADGE, place: { after: site.id('src/app/about.ts', 'h1') } })
  assert.ok((await site.changes())['src/app/about.ts'].includes("+ import { BadgeComponent } from '@ui/badge.component';"))
})

test('страницы одного модуля просят одно и то же, а получает он это один раз', async (t) => {
  const pages = Object.fromEntries(['home', 'about'].flatMap((name) => {
    const made = `${name[0].toUpperCase()}${name.slice(1)}Component`
    return [
      [`src/app/${name}.ts`, `import { Component } from '@angular/core';\n\n@Component({ selector: 'app-${name}', standalone: false, templateUrl: './${name}.html' })\nexport class ${made} {}\n`],
      [`src/app/${name}.html`, `<main>\n  <h1>${name}</h1>\n</main>\n`],
    ]
  }))
  const module = MODULES['src/app/app.module.ts'].replace('[AppComponent],\n  imports', '[AppComponent, HomeComponent, AboutComponent],\n  imports').replace("import { AppComponent } from './app.component';\n", "import { AboutComponent } from './about';\nimport { AppComponent } from './app.component';\nimport { HomeComponent } from './home';\n")
  const site = await shop(t, { ...MODULES, ...pages, 'src/app/app.module.ts': module })
  const put = (file, componentKey) => site.edit({ type: 'insert', componentKey, name: 'x', place: { after: site.id(file, 'h1') } })
  for (const file of ['src/app/home.html', 'src/app/about.html']) await put(file, BADGE.componentKey)
  await put('src/app/about.html', 'src/app/shared/tag.component.ts#TagComponent')
  assert.deepEqual((await site.changes())['src/app/app.module.ts'], [
    '- imports: [BrowserModule],', "+ import { SharedModule } from './shared/shared.module';", "+ import { BadgeComponent } from './ui/badge.component';", '+ imports: [BrowserModule, BadgeComponent, SharedModule],',
  ])
  // It goes when the last of them has gone.
  for (const file of ['src/app/home.html', 'src/app/about.html']) await site.edit({ type: 'remove', id: site.id(file, 'BadgeComponent') })
  assert.deepEqual((await site.changes())['src/app/app.module.ts'].at(-1), '+ imports: [BrowserModule, SharedModule],')
})

/** Packages with their types, as short as they can be. */
const pack = (name, types) => ({ [`node_modules/@angular/${name}/package.json`]: `{ "name": "@angular/${name}", "types": "./index.d.ts" }`, [`node_modules/@angular/${name}/index.d.ts`]: types })
const PACKS = {
  ...pack('router', `declare class RouterLink { static ɵdir: i0.ɵɵDirectiveDeclaration<RouterLink, "[routerLink]", never, {}, {}, never, never, true, never>; }
export { RouterLink };
`),
  ...pack('common', `declare class AsyncPipe { static ɵpipe: i0.ɵɵPipeDeclaration<AsyncPipe, "async", true>; }
declare class CurrencyPipe { static ɵpipe: i0.ɵɵPipeDeclaration<CurrencyPipe, "currency", true>; }
declare class NgForOf<T> { static ɵdir: i0.ɵɵDirectiveDeclaration<NgForOf<any>, "[ngFor][ngForOf]", never, {}, {}, never, never, true, never>; }
declare class NgIf { static ɵdir: i0.ɵɵDirectiveDeclaration<NgIf, "[ngIf]", never, {}, {}, never, never, true, never>; }
declare class CommonModule { static ɵmod: i0.ɵɵNgModuleDeclaration<CommonModule, never, [typeof NgForOf, typeof NgIf, typeof AsyncPipe], [typeof NgForOf, typeof NgIf, typeof AsyncPipe]>; }
export { AsyncPipe, CommonModule, CurrencyPipe, NgForOf, NgForOf as NgFor, NgIf };
`),
}
const SHORT = `import { Pipe } from '@angular/core';

@Pipe({ name: 'short' })
export class ShortPipe {
  transform = (text: string) => text.slice(0, 9);
}
`
test('блок приносит на другую страницу всё, что ему нужно от класса: ссылки, фильтры и условия', async (t) => {
  const site = await shop(t, {
    ...PACKS,
    'src/app/short.pipe.ts': SHORT,
    'src/app/home.ts': `import { CommonModule, CurrencyPipe } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ShortPipe } from './short.pipe';

@Component({
  selector: 'app-home',
  imports: [CommonModule, CurrencyPipe, RouterLink, ShortPipe],
  templateUrl: './home.html',
})
export class Home {}
`,
    'src/app/home.html': `<main>
  <h1>Чай</h1>
  <p *ngIf="true"><a routerLink="/tea">{{ 4.5 | currency }}</a></p>
  <ul>
    <li *ngFor="let one of ['a', 'b']">{{ one | short }}</li>
  </ul>
  <form>Просто форма</form>
</main>
`,
  })
  const carry = async (tag, place) => {
    site.project.copy([site.id('src/app/home.html', tag)], 'c1')
    await site.edit({ type: 'remove', id: site.id('src/app/home.html', tag) })
    await site.project.track(() => site.project.paste(place, 'c1', 'Блок'))
    await site.project.model()
  }
  await carry('p', { after: site.id('src/app/about.ts', 'p') })
  // It goes the way that the first page had it. What nobody there needs any more is gone.
  assert.deepEqual(await site.changes(), {
    'src/app/home.html': ['- <p *ngIf="true"><a routerLink="/tea">{{ 4.5 | currency }}</a></p>'],
    'src/app/home.ts': ["- import { CommonModule, CurrencyPipe } from '@angular/common';", "- import { RouterLink } from '@angular/router';", '- imports: [CommonModule, CurrencyPipe, RouterLink, ShortPipe],', "+ import { CommonModule } from '@angular/common';", '+ imports: [CommonModule, ShortPipe],'],
    'src/app/about.ts': [
      "+ import { CommonModule, CurrencyPipe } from '@angular/common';", "+ import { RouterLink } from '@angular/router';", '+ imports: [CommonModule, CurrencyPipe, RouterLink],',
      '+ <p *ngIf="true"><a routerLink="/tea">{{ 4.5 | currency }}</a></p>',
    ],
  })
  await carry('ul', { after: site.id('src/app/about.ts', 'p') })
  const changes = await site.changes()
  // A module may give more than what stands in the template.
  assert.equal(changes['src/app/home.ts'].at(-1), '+ imports: [CommonModule],')
  assert.ok(changes['src/app/about.ts'].includes("+ import { ShortPipe } from './short.pipe';"))
  assert.ok(changes['src/app/about.ts'].includes('+ imports: [CommonModule, CurrencyPipe, RouterLink, ShortPipe],'))
  // Back, one by one.
  while (site.project.edits.length) site.project.unstage(site.project.edits.at(-1).uid)
  assert.deepEqual(await site.changes(), {})
})

test('блок из списка один на другую страницу не переходит, и причина названа', async (t) => {
  const site = await shop(t, { 'src/app/home.html': '<main>\n  <h1>Чай</h1>\n  @for (one of items; track one) {\n    <b>{{ one }}</b>\n  }\n  @for (one of items; track one) {\n    <i>и</i>\n  }\n</main>\n' })
  const move = (tag) => site.edit({ type: 'move', id: site.id('src/app/home.html', tag), place: { after: site.id('src/app/about.ts', 'p') } })
  await assert.rejects(move('b'), /показывает данные, которых здесь нет/)
  await assert.rejects(move('i'), /повторяется из списка/)
  assert.equal(site.project.edits.length, 0)
})

/** The same with modules: what one of them gives may be of another package, and may be kept by the module itself. */
const KITS = {
  ...PACKS,
  ...pack('router', `declare class RouterLink { static ɵdir: i0.ɵɵDirectiveDeclaration<RouterLink, "[routerLink]", never, {}, {}, never, never, true, never>; }
declare class RouterModule { static ɵmod: i0.ɵɵNgModuleDeclaration<RouterModule, never, [typeof RouterLink], [typeof RouterLink]>; }
export { RouterLink, RouterModule };
`),
  ...pack('platform-browser', `import * as i0 from '@angular/core';
import * as i1 from '@angular/common';
declare class BrowserModule { static ɵmod: i0.ɵɵNgModuleDeclaration<BrowserModule, never, never, [typeof i1.CommonModule, typeof i0.ApplicationModule]>; }
export { BrowserModule };
`),
  ...pack('forms', `declare class ɵNgNoValidate { static ɵdir: i0.ɵɵDirectiveDeclaration<ɵNgNoValidate, "form:not([ngNoForm])", never, {}, {}, never, never, false, never>; }
declare class NgModel { static ɵdir: i0.ɵɵDirectiveDeclaration<NgModel, "[ngModel]:not([formControl])", ["ngModel"], {}, {}, never, never, false, never>; }
declare class ɵInner { static ɵmod: i0.ɵɵNgModuleDeclaration<ɵInner, [typeof ɵNgNoValidate], never, [typeof ɵNgNoValidate]>; }
declare class FormsModule { static ɵmod: i0.ɵɵNgModuleDeclaration<FormsModule, [typeof NgModel], never, [typeof ɵInner, typeof NgModel]>; }
export { FormsModule, NgModel };
`),
}
test('из общих модулей сайта блок берёт только то, что ему нужно: сам модуль пакета', async (t) => {
  const files = {
    ...KITS, ...MODULES,
    'src/app/app.routes.module.ts': `import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';

@NgModule({ imports: [RouterModule.forRoot([])], exports: [RouterModule] })
export class AppRoutesModule {}
`,
    'src/app/app.module.ts': MODULES['src/app/app.module.ts'].replace('imports: [BrowserModule]', 'imports: [BrowserModule, AppRoutesModule, FormsModule]').replace("import { NgModule } from '@angular/core';\n", "import { NgModule } from '@angular/core';\nimport { FormsModule } from '@angular/forms';\n").replace("import { AppComponent } from './app.component';\n", "import { AppComponent } from './app.component';\nimport { AppRoutesModule } from './app.routes.module';\n"),
    'src/app/app.component.html': '<main>\n  <h1>Чай</h1>\n  <a routerLink="/tea">Чай</a>\n  <b *ngIf="true">Новое</b>\n  <form><input name="q" [ngModel]="1" /></form>\n</main>\n',
  }
  const site = await shop(t, files)
  const carry = async (tag) => {
    site.project.copy([site.id('src/app/app.component.html', tag)], 'c1')
    await site.project.track(() => site.project.paste({ after: site.id('src/app/about.ts', 'p') }, 'c1', 'Блок'))
    const added = pageOf((await site.changes())['src/app/about.ts'])
    site.project.unstage(site.project.edits.at(-1).uid)
    return added.filter((line) => /import/.test(line))
  }
  assert.deepEqual(await carry('a'), ["+ import { RouterModule } from '@angular/router';", '+ imports: [RouterModule],'])
  assert.deepEqual(await carry('b'), ["+ import { CommonModule } from '@angular/common';", '+ imports: [CommonModule],'])
  assert.deepEqual(await carry('form'), ["+ import { FormsModule } from '@angular/forms';", '+ imports: [FormsModule],'])

  // A module with the routes of the whole site is there once. What only that one gives stays with it.
  const once = 'src/app/once.component.ts'
  const alone = await shop(t, {
    ...files,
    [once]: made('OnceComponent', 'app-once', '<b>Один раз</b>', { how: 'standalone: false, ' }),
    'src/app/app.routes.module.ts': files['src/app/app.routes.module.ts'].replace('exports: [RouterModule]', 'declarations: [OnceComponent], exports: [RouterModule, OnceComponent]').replace("'@angular/router';\n", "'@angular/router';\nimport { OnceComponent } from './once.component';\n"),
  })
  await assert.rejects(alone.edit({ type: 'insert', componentKey: `${once}#OnceComponent`, name: 'Once', place: { after: alone.id('src/app/about.ts', 'p') } }), /По коду не видно, какой модуль отдаёт Once|есть только внутри модуля AppRoutesModule/)
})

test('страницу сохранили в редакторе кода: всё, что принёс с собой блок, у неё остаётся', async (t) => {
  const about = SHOP['src/app/about.ts']
  const site = await shop(t, {
    ...PACKS,
    'src/app/home.ts': SHOP['src/app/home.ts'].replace("import { Card } from './ui/card';", "import { RouterLink } from '@angular/router';").replace('[Card]', '[RouterLink]'),
    'src/app/home.html': '<main>\n  <a routerLink="/tea">Чай</a>\n</main>\n',
  })
  site.project.copy([site.id('src/app/home.html', 'a')], 'c1')
  await site.project.track(() => site.project.paste({ after: site.id('src/app/about.ts', 'p') }, 'c1', 'Ссылка'))
  const mine = ["+ import { RouterLink } from '@angular/router';", '+ imports: [RouterLink],', '+ <a routerLink="/tea">Чай</a>']
  assert.deepEqual((await site.changes())['src/app/about.ts'], mine)
  await site.outside({ 'src/app/about.ts': about.replace('About {}', 'About {\n  readonly year = 1998;\n}') })
  assert.deepEqual((await site.changes())['src/app/about.ts'], mine)
  // Somebody takes one of the same package by hand meanwhile.
  await site.outside({ 'src/app/about.ts': about.replace("import { Component } from '@angular/core';", "import { Component } from '@angular/core';\nimport { Card } from './ui/card';").replace("'app-about',", "'app-about',\n  imports: [Card],").replace('<h1>О нас</h1>', '<h1>О нас</h1><app-card title="Улун" />') })
  const both = (await site.changes())['src/app/about.ts']
  assert.ok(both.includes('+ imports: [Card, RouterLink],'), both.join('\n'))
  assert.equal(both.filter((line) => line.includes('import {')).length, 1)
})

test('две стороны подключили к странице разное: остаётся и то и другое', () => {
  const page = (names, template) => made('Page', 'app-page', template, { uses: names.map((name) => [name, `./${name.toLowerCase()}`]) })
  const listOf = (code) => code.match(/imports: (\[[^\]]*\])/)?.[1]
  for (const [base, mine, theirs, both] of [
    [[], ['Badge'], ['Card'], '[Card, Badge]'],
    [['Tea'], ['Tea', 'Badge'], ['Tea', 'Card'], '[Tea, Badge, Card]'],
    [['Tea', 'Milk'], ['Milk', 'Badge'], ['Tea', 'Milk', 'Card'], '[Milk, Badge, Card]'],
    [[], ['Badge'], ['Badge'], '[Badge]'],
  ]) {
    const { text, disputes } = settle('src/app/page.ts', { base: page(base, '<h1>Чай</h1>'), mine: page(mine, '<h1>Чай</h1><app-badge />'), theirs: page(theirs, '<h1>Чай</h1>') })
    assert.deepEqual([disputes, listOf(text)], [[], both])
    for (const name of both.slice(1, -1).split(', ')) assert.equal(text.split(`import { ${name} } from './${name.toLowerCase()}'`).length, 2)
    assert.match(text, /<app-badge \/>/)
  }
})

/** A page or a part of one in a file of its own. */
const made = (name, tag, template, { uses = [], how = '' } = {}) => `import { Component } from '@angular/core';\n${uses.map(([one, from]) => `import { ${one} } from '${from}';\n`).join('')}\n@Component({ selector: '${tag}', ${how}${uses.length ? `imports: [${uses.map(([one]) => one).join(', ')}], ` : ''}template: '${template}' })\nexport class ${name} {}\n`
const pageOf = (lines) => lines.filter((line) => /^\+/.test(line))
test('компоненты с одним именем и с одним тегом не путаются', async (t) => {
  const [ADMIN, SHOW] = ['src/app/admin/header.ts', 'src/app/show/header.ts']
  const site = await shop(t, {
    [ADMIN]: made('Header', 'admin-header', '<b>Свои</b>'),
    [SHOW]: made('Header', 'show-header', '<b>Гости</b>'),
    'src/app/first.ts': made('First', 'app-first', '<h1>Первая</h1>'),
    'src/app/second.ts': made('Second', 'app-second', '<h1>Вторая</h1>'),
  })
  await site.edit({ type: 'insert', componentKey: `${SHOW}#Header`, name: 'Header', place: { after: site.id('src/app/first.ts', 'h1') } })
  await site.edit({ type: 'replace', id: site.id('src/app/second.ts', 'h1'), componentKey: `${SHOW}#Header`, component: 'Header', props: {}, name: 'h1' })
  const changes = await site.changes()
  assert.deepEqual(pageOf(changes['src/app/first.ts']), ["+ import { Header } from './show/header';", "+ @Component({ selector: 'app-first', imports: [Header], template: '<h1>Первая</h1><show-header />' })"])
  assert.deepEqual(pageOf(changes['src/app/second.ts']), ["+ import { Header } from './show/header';", "+ @Component({ selector: 'app-second', imports: [Header], template: '<show-header>Вторая</show-header>' })"])

  // Both of them on one page: each is still the one it is.
  await site.edit({ type: 'insert', componentKey: `${ADMIN}#Header`, name: 'Header', place: { after: site.id('src/app/first.ts', 'Header') } })
  const both = Object.values(site.model().elements).filter((e) => e.file === 'src/app/first.ts').map(({ component }) => component)
  assert.deepEqual(both, [null, `${SHOW}#Header`, `${ADMIN}#Header`])
  assert.deepEqual(pageOf((await site.changes())['src/app/first.ts']), [
    "+ import { Header as UiHeader } from './admin/header';", "+ import { Header } from './show/header';", "+ @Component({ selector: 'app-first', imports: [Header, UiHeader], template: '<h1>Первая</h1><show-header /><admin-header />' })",
  ])

  // One tag for two: which of them it is tells the class of the page, and both at once are not to be.
  const [OLD, NEW] = ['src/app/old/button.ts', 'src/app/ui/button.ts']
  const twins = await shop(t, {
    [OLD]: made('OldButton', 'app-button', '<button>Старая</button>'),
    [NEW]: made('Button', 'app-button', '<button>Новая</button>'),
    'src/app/first.ts': made('First', 'app-first', '<h1>Первая</h1><app-button />', { uses: [['Button', './ui/button']] }),
    'src/app/second.ts': made('Second', 'app-second', '<h1>Вторая</h1>'),
    'src/app/third.ts': made('Third', 'app-third', '<h1>Третья</h1><app-button />', { uses: [['OldButton', './old/button']] }),
  })
  assert.deepEqual(['first', 'third'].map((name) => Object.values(twins.model().elements).find((e) => e.file === `src/app/${name}.ts` && e.component).component), [`${NEW}#Button`, `${OLD}#OldButton`])
  await twins.edit({ type: 'insert', componentKey: `${NEW}#Button`, name: 'Button', place: { after: twins.id('src/app/second.ts', 'h1') } })
  assert.deepEqual(pageOf((await twins.changes())['src/app/second.ts']), ["+ import { Button } from './ui/button';", "+ @Component({ selector: 'app-second', imports: [Button], template: '<h1>Вторая</h1><app-button />' })"])
  await assert.rejects(twins.edit({ type: 'insert', componentKey: `${OLD}#OldButton`, name: 'Button', place: { after: twins.id('src/app/first.ts', 'h1') } }), { message: 'Тег <app-button> здесь уже занят другим компонентом, и вдвоём Angular их на одной странице не соберёт.' })
  await twins.edit({ type: 'move', id: twins.id('src/app/third.ts', 'OldButton'), name: 'Button', place: { after: twins.id('src/app/about.ts', 'p') } })
  assert.ok((await twins.changes())['src/app/about.ts'].includes("+ import { OldButton } from './old/button';"))
})

test('страница, которую зовут как компонент, получает его, а не саму себя', async (t) => {
  const site = await shop(t, { 'src/app/page.ts': made('BadgeComponent', 'app-page', '<h1>Значки</h1>') })
  await site.edit({ ...BADGE, place: { after: site.id('src/app/page.ts', 'h1') } })
  assert.deepEqual(pageOf((await site.changes())['src/app/page.ts']), ["+ import { BadgeComponent as UiBadgeComponent } from './ui/badge.component';", "+ @Component({ selector: 'app-page', imports: [UiBadgeComponent], template: '<h1>Значки</h1><app-badge>Текст</app-badge>' })"])
})

test('компонент подключается так, как его отдаёт файл: по умолчанию, под именем или никак', async (t) => {
  const site = await shop(t, {
    'src/app/ui/note.ts': made('Note', 'app-note', '<i>Заметка</i>').replace('export class', 'export default class'),
    'src/app/rows.ts': `${made('Rows', 'app-rows', '<p>Строки</p><app-row />', { how: 'imports: [Row], ' })}\n@Component({ selector: 'app-row', template: '<i>Строка</i>' })\nclass Row {}\n`,
  })
  await site.edit({ type: 'insert', componentKey: 'src/app/ui/note.ts#Note', name: 'Note', place: { after: site.id('src/app/about.ts', 'p') } })
  assert.equal((await site.changes())['src/app/about.ts'][0], "+ import Note from './ui/note';")
  site.project.copy([site.id('src/app/rows.ts', 'Row')], 'c1')
  await assert.rejects(site.project.track(() => site.project.paste({ after: site.id('src/app/about.ts', 'h1') }, 'c1', 'Строка')), { message: 'Row есть только в своём файле: другим он его не отдаёт. Попросите Claude.' })
})

test('сосед по папке не подключается через общий index, в котором стоит и он сам', async (t) => {
  const page = (name, at) => ({ [`src/app/${name.toLowerCase()}.ts`]: made(name, `app-${name.toLowerCase()}`, '<h1>Чай</h1><app-note />', { uses: [['Note', at]] }) })
  const site = await shop(t, {
    'src/app/ui/note.ts': made('Note', 'app-note', '<i>Заметка</i>'),
    'src/app/ui/panel.ts': made('Panel', 'app-panel', '<h2>Панель</h2>'),
    'src/app/ui/index.ts': "export * from './panel';\nexport * from './note';\n",
    ...page('One', './ui'),
    ...page('Two', './ui'),
  })
  const note = { type: 'insert', componentKey: 'src/app/ui/note.ts#Note', name: 'Note' }
  await site.edit({ ...note, place: { after: site.id('src/app/ui/panel.ts', 'h2') } })
  await site.edit({ ...note, place: { after: site.id('src/app/about.ts', 'p') } })
  const changes = await site.changes()
  assert.deepEqual(['src/app/ui/panel.ts', 'src/app/about.ts'].map((file) => pageOf(changes[file])[0]), ["+ import { Note } from './note';", "+ import { Note } from './ui';"])
})

test('фильтр уходит из imports вместе с последним, кто им пользуется', async (t) => {
  const site = await shop(t, {
    ...PACKS,
    'src/app/home.ts': `import { AsyncPipe, CurrencyPipe, NgFor } from '@angular/common';
import { Component } from '@angular/core';

@Component({ selector: 'app-home', imports: [AsyncPipe, CurrencyPipe, NgFor], templateUrl: './home.html' })
export class Home {}
`,
    'src/app/home.html': '<main>\n  <h1>{{ price | async }}</h1>\n  <ul>\n    <li *ngFor="let one of list | async">{{ `${one | currency} за чашку` }}</li>\n  </ul>\n  <b>{{ 1 | currency }}</b>\n</main>\n',
  })
  for (const tag of ['h1', 'b']) await site.edit({ type: 'remove', id: site.id('src/app/home.html', tag) })
  assert.deepEqual(Object.keys(await site.changes()), ['src/app/home.html'])
  await site.edit({ type: 'remove', id: site.id('src/app/home.html', 'ul') })
  assert.deepEqual((await site.changes())['src/app/home.ts'], ["- import { AsyncPipe, CurrencyPipe, NgFor } from '@angular/common';", "- @Component({ selector: 'app-home', imports: [AsyncPipe, CurrencyPipe, NgFor], templateUrl: './home.html' })", "+ @Component({ selector: 'app-home', templateUrl: './home.html' })"])
})

test('блок, часть которого знают только на прежнем месте, не переезжает', async (t) => {
  const site = await shop(t, {
    ...MODULES,
    'src/app/hint.directive.ts': "import { Directive } from '@angular/core';\n\n@Directive({ selector: '[appHint]', standalone: false })\nexport class HintDirective {}\n",
    'src/app/app.module.ts': MODULES['src/app/app.module.ts'].replace('[AppComponent],\n  imports', '[AppComponent, HintDirective],\n  imports').replace("'./app.component';\n", "'./app.component';\nimport { HintDirective } from './hint.directive';\n"),
    'src/app/app.component.html': '<main>\n  <h1>Чай</h1>\n  <p appHint>Подсказка</p>\n</main>\n',
  })
  site.project.copy([site.id('src/app/app.component.html', 'p')], 'c1')
  await assert.rejects(site.project.track(() => site.project.paste({ after: site.id('src/app/about.ts', 'h1') }, 'c1', 'Блок')), /есть только на прежнем месте/)
  assert.deepEqual(site.project.edits, [])
  // Where it is known it may be twice.
  await site.project.track(() => site.project.paste({ after: site.id('src/app/app.component.html', 'h1') }, 'c1', 'Блок'))
  assert.deepEqual(await site.changes(), { 'src/app/app.component.html': ['+ <p appHint>Подсказка</p>'] })
})

const FORM = {
  'src/app/home.ts': `import { NgIf } from '@angular/common';
import { Component } from '@angular/core';
import { Base } from './base';

@Component({ selector: 'app-home', imports: [NgIf], templateUrl: './home.html' })
export class Home extends Base {
  protected rows = [{ id: 1, price: 2 }];
  protected isOpen = true;
  protected delete(row: object) {}
}
`,
  'src/app/base.ts': "export class Base {\n  title = 'Чай';\n}\n",
  'src/app/home.html': `<main>
  <h1>{{ title }}</h1>
  <input #field>
  <p><button (click)="field.focus()">Искать</button></p>
  <div>
    @let total = rows.length * 2;
    <b>Итог</b>
  </div>
  <em>{{ total }}</em>
  @if (isOpen) {
    <section>
      <i>{{ total }}</i>
    </section>
  }
  <s *ngIf="isOpen; else closed">Открыто</s>
  <ng-template #closed><u>Закрыто</u></ng-template>
  <ul>
    @for (row of rows; track row.id) {
      <li>
        <a (click)="delete(row)">Убрать</a>
        <span>{{ row.price }}</span>
      </li>
    }
  </ul>
</main>
`,
}
test('блок не уходит оттуда, где есть его данные, а сам по себе ходит свободно', async (t) => {
  const site = await shop(t, { ...PACKS, ...FORM })
  const [HERE, THERE] = ['src/app/home.html', 'src/app/about.ts']
  const id = (tag, n) => site.id(HERE, tag, n)
  /** What is said to a move, and null when it is made. Nothing stays of it. */
  const said = async (tag, place) => site.project.refusal(() => site.project.stage({ type: 'move', id: id(tag), place }))
  const [below, away] = [{ after: id('ul') }, { after: site.id(THERE, 'h1') }]
  const missing = 'Этот блок показывает данные, которых здесь нет.'
  // What a class has from another one is there all over its template, and nowhere else.
  assert.equal(await said('h1', below), null)
  assert.equal(await said('h1', away), missing)
  assert.equal(await said('p', below), null)
  assert.equal(await said('p', { after: id('i') }), null)
  assert.equal(await said('p', away), missing)
  // `delete` is a word of JavaScript, and in a template a name like any other.
  assert.equal(await said('a', { after: id('span') }), null)
  assert.equal(await said('a', below), missing)
  assert.equal(await said('s', below), null)
  assert.equal(await said('s', away), missing)
  // A value can be shown only below the line that makes it. A part that is made on its own, as that of `@if`, comes later anyway.
  assert.equal(await said('em', { before: id('b') }), null)
  assert.equal(await said('em', { before: id('div') }), missing)
  assert.equal(await said('section', { before: id('h1') }), null)
})

test('блок, к которому другие обращаются по имени, без них не уходит', async (t) => {
  const site = await shop(t, { ...PACKS, ...FORM })
  const id = (tag, n) => site.id('src/app/home.html', tag, n)
  const [place, inside] = [{ after: site.id('src/app/about.ts', 'h1') }, { after: id('i') }]
  const refused = (...edits) => site.project.refusal(() => site.project.stageAll(edits))
  const move = (tag, place) => ({ type: 'move', id: id(tag), place })
  const remove = (tag) => ({ type: 'remove', id: id(tag) })
  const isAsked = (name, rest) => new RegExp(`К этому обращаются по имени ${name}, ${rest}`)
  assert.match(await refused(remove('input')), isAsked('field', 'и без него страница работать не будет'))
  assert.match(await refused(move('input', inside)), isAsked('field', 'а на новом месте его не найдут'))
  assert.match(await refused(move('input', place)), isAsked('field', 'а на новом месте его не найдут'))
  assert.match(await refused(move('div', { after: id('ul') })), isAsked('total', 'а на новом месте'))
  assert.equal(await refused(move('input', { after: id('ul') })), null)
  await assert.rejects(site.edit(remove('input')), isAsked('field', 'и без него'))
  assert.deepEqual([site.project.edits, site.project.past], [[], []])
  // Together with all that name it.
  assert.equal(await refused(remove('input'), remove('p')), null)
  assert.equal(await refused(move('input', inside), move('p', { after: id('input') })), null)
  assert.equal(await refused(move('p', inside), move('input', { before: id('p') })), null)
  await site.project.track(() => site.project.stageAll([move('input', place), move('p', { after: id('input') })]))
  assert.deepEqual((await site.changes())['src/app/about.ts'], ['+ <input #field>', '+ <p><button (click)="field.focus()">Искать</button></p>'])
})

test('копии двух блоков, которые знают друг друга, вставляются вместе, а условие и список остаются на прежнем месте', async (t) => {
  const site = await shop(t, { ...PACKS, ...FORM })
  const paste = async (tags, place, clip) => {
    site.project.copy(tags.map((tag) => site.id('src/app/home.html', tag)), clip)
    return site.project.track(() => site.project.paste(place, clip, 'Блок'))
  }
  const place = { after: site.id('src/app/about.ts', 'p') }
  await paste(['input', 'p'], place, 'c1')
  assert.deepEqual(await site.changes(), { 'src/app/about.ts': ['+ <input #field>', '+ <p><button (click)="field.focus()">Искать</button></p>'] })
  await assert.rejects(paste(['p'], { after: site.id('src/app/ui/card.ts', 'h3') }, 'c2'), /показывает данные, которых здесь нет/)
  site.project.edits = []
  assert.equal((await paste(['s'], place, 'c3')).left, 'isOpen')
  assert.deepEqual(await site.changes(), { 'src/app/about.ts': ['+ <s>Открыто</s>'] })
  // Data of the same component are there also beside what has just come.
  site.project.edits = []
  await paste(['h1', 'em', 'b'], { after: site.id('src/app/home.html', 'ul') }, 'c4')
  assert.deepEqual(await site.changes(), { 'src/app/home.html': ['+ <h1>{{ title }}</h1>', '+ <em>{{ total }}</em>', '+ <b>Итог</b>'] })
})

/** A page with such a template, and with what else its class has. */
const paged = (template, members = '') => ({
  ...PACKS,
  'src/app/home.ts': `import { Component, viewChild, ViewChild } from '@angular/core';\n\n@Component({ selector: 'app-home', templateUrl: './home.html' })\nexport class Home {\n  protected rows = [{ id: 1, name: 'Улун' }];\n  protected isOpen = true;\n${members}}\n`,
  'src/app/home.html': template,
})
const PAGE = 'src/app/home.html'
/** The same, with short ways to do things to it and to see the whole of what comes out. */
async function paper(t, template, members) {
  const site = await shop(t, paged(template, members))
  const id = (tag, n) => site.id(PAGE, tag, n)
  const all = (edits) => site.project.track(() => site.project.stageAll(edits))
  return {
    ...site, id, all, elsewhere: site.id,
    move: (tag, place) => all([{ type: 'move', id: id(tag), place }]),
    refused: (...edits) => site.project.refusal(() => site.project.stageAll(edits)),
    async copy(tags, place) {
      site.project.copy(tags.map((tag) => id(tag)), 'c')
      return site.project.track(() => site.project.paste(place, 'c', 'Блок'))
    },
    async text(file = PAGE) {
      const { after } = (await site.project.output()).find((one) => one.file === file) ?? {}
      return after?.replace(/\s*\n\s*/g, '\n').trim()
    },
  }
}

test('копия блока, у которого внутри свои имена, получает для них свободные', async (t) => {
  const site = await paper(t, `<main>
  <section>
    @let total = rows.length;
    <p [class]="{ total }" title="всего {{ total }}, total">{{ total + rows.length }}</p>
    @if (total > 1) {
      <b>{{ total }}</b>
    } @else {
      @let total = 5;
      <i>{{ total }}</i>
    }
    <input #field><button (click)="field.focus()">Искать</button>
  </section>
</main>
`)
  await site.edit({ type: 'duplicate', id: site.id('section') })
  await site.edit({ type: 'duplicate', id: site.id('section') })
  const copy = (n) => `<section>
@let total${n} = rows.length;
<p [class]="{ ${n ? `total: total${n}` : 'total'} }" title="всего {{ total${n} }}, total">{{ total${n} + rows.length }}</p>
@if (total${n} > 1) {
<b>{{ total${n} }}</b>
} @else {
@let total = 5;
<i>{{ total }}</i>
}
<input #field${n}><button (click)="field${n}.focus()">Искать</button>
</section>`
  assert.equal(await site.text(), `<main>\n${copy('')}\n${copy('3')}\n${copy('2')}\n</main>`)
  assert.equal(site.project.past.length, 2)
})

test('блоки, которые знают друг друга, и копируются под новым общим именем', async (t) => {
  const twice = async (tags, template) => {
    const site = await paper(t, template)
    await site.copy(tags, { after: site.id(tags.at(-1)) })
    return site.text()
  }
  const [field, button] = ['<input #field>', '<button (click)="field.focus()">Искать</button>']
  const others = [field, button].map((line) => line.replace('field', 'field2'))
  assert.equal(await twice(['input', 'button'], `<main>\n  ${field}\n  ${button}\n</main>\n`), ['<main>', field, button, ...others, '</main>'].join('\n'))
  assert.equal(await twice(['button', 'input'], `<main>\n  ${button}\n  ${field}\n</main>\n`), ['<main>', button, field, ...others.toReversed(), '</main>'].join('\n'))
  // Of two tags with one name Angular means the first one, so a copy after it may keep the name.
  assert.equal(await twice(['input'], `<main>\n  ${field}\n  ${button}\n</main>\n`), ['<main>', field, field, button, '</main>'].join('\n'))
  const site = await paper(t, `<main>\n  ${field}\n  ${button}\n</main>\n`)
  await site.copy(['input'], { before: site.id('input') })
  assert.equal(await site.text(), ['<main>', others[0], field, button, '</main>'].join('\n'))
})

test('имя, которое на новом месте занято, переехавший блок меняет, а несколько блоков туда не идут', async (t) => {
  const page = `<main>
  @if (isOpen) {
    <section>
      @let total = 1;
      <p>{{ total }}</p>
    </section>
    <input #field>
    <button (click)="field.focus()">Искать</button>
    <s>Конец</s>
  }
  <div>
    @let total = 2;
    <b>{{ total }}</b>
    <em #field>Поле</em>
  </div>
  <ul>
    @for (row of rows; track row.id) {
      <li>{{ row.name }}</li>
      <li>
        @let count = 7;
        <i>{{ count }}</i>
      </li>
    }
  </ul>
</main>
`
  const site = await paper(t, page)
  await site.move('section', { after: site.id('div') })
  assert.match(await site.text(), /<\/div>\n<section>\n@let total2 = 1;\n<p>\{\{ total2 \}\}<\/p>\n<\/section>\n<ul>/)
  // Somebody else at the old place asks for the name.
  const other = await paper(t, page.replace('Конец', '{{ total }}'))
  assert.match(await other.refused({ type: 'move', id: other.id('section'), place: { after: other.id('div') } }), /К этому обращаются по имени total, а на новом месте его не найдут/)
  const both = (place) => ['input', 'button'].map((tag) => ({ type: 'move', id: site.id(tag), place }))
  assert.match(await site.refused(...both({ after: site.id('div') })), /Эти блоки знают друг друга по имени field, а на новом месте так называется другое/)
  assert.equal(await site.refused(...both({ after: site.id('li') })), null)
  // A list gives its row a name, and what stands in it may not take that one for something else.
  const rows = await paper(t, page.replaceAll('count', 'row'))
  await rows.edit({ type: 'move', id: rows.id('section'), place: { into: rows.id('li') } })
  assert.match(await rows.text(), /<li>\n\{\{ row\.name \}\}\n<section>\n@let total = 1;/)
  const named = await paper(t, '<main>\n  <section>@let row = 1; {{ row }}</section>\n  @for (row of rows; track row.id) {\n    <b>{{ row.name }}</b>\n    <i>и</i>\n  }\n</main>\n')
  await named.move('section', { after: named.id('b') })
  assert.match(await named.text(), /<b>\{\{ row\.name \}\}<\/b>\n<section>@let row2 = 1; \{\{ row2 \}\}<\/section>/)
})

test('блок с именем только для себя уходит свободно, а имя в недописанном коде не меняется', async (t) => {
  const own = await paper(t, '<main>\n  <h1>Чай</h1>\n  <section>\n    @let total = 1;\n    <p>{{ total }}</p>\n  </section>\n</main>\n')
  assert.equal(await own.refused({ type: 'remove', id: own.id('section') }), null)
  assert.equal(await own.refused({ type: 'move', id: own.id('section'), place: { before: own.id('h1') } }), null)
  const plural = await paper(t, '<main>\n  <section>@let total = 1; <p i18n>{total, plural, =1 {один} other {их {{ total }}}}</p></section>\n</main>\n')
  await plural.edit({ type: 'duplicate', id: plural.id('section') })
  assert.match(await plural.text(), /<section>@let total2 = 1; <p i18n>\{total2, plural, =1 \{один\} other \{их \{\{ total2 \}\}\}\}<\/p><\/section>/)
  // Somebody is still writing this one.
  const half = await paper(t, '<main>\n  <section>@let total = 1; <p>{{ total + }}</p></section>\n</main>\n')
  assert.match(await half.refused({ type: 'duplicate', id: half.id('section') }), /Имя total здесь уже занято/)
})

test('то, до чего ждёт @defer, остаётся на месте', async (t) => {
  const site = await paper(t, `<main>
  @defer (on viewport; prefetch on idle) {
    <p>Готово</p>
  } @placeholder {
    <b>Скоро</b>
  }
  <i>Ещё</i>
  @defer (on hover(more); prefetch on viewport({trigger: far, rootMargin: '10px'})) {
    <u>Видно</u>
  }
  <button #more>Ещё</button>
  <a #far href="#">Дальше</a>
  <section>
    @defer (when isOpen) {
      <s>Открыто</s>
    }
  </section>
  @defer (hydrate on viewport) {
    <em>Быстро</em>
  } @placeholder {
    <strong>Пусто</strong>
    <small>Совсем</small>
  }
</main>
`)
  const { id, refused } = site
  const one = /Здесь может стоять только один блок: страница ждёт/
  assert.match(await refused({ type: 'move', id: id('i'), place: { after: id('b') } }), one)
  assert.match(await refused({ type: 'duplicate', id: id('b') }), one)
  assert.match(await refused({ type: 'remove', id: id('b') }), /Без этого блока остальное не покажется/)
  assert.match(await refused({ type: 'move', id: id('b'), place: { after: id('i') } }), /Без этого блока остальное не покажется/)
  // Something around it, or something in it, does no harm. Neither does another one in what comes later, or where nobody waits for it.
  assert.equal(await refused({ type: 'wrap', id: id('b'), direction: 'row' }), null)
  assert.equal(await refused({ type: 'move', id: id('i'), place: { into: id('b') } }), null)
  assert.equal(await refused({ type: 'move', id: id('i'), place: { after: id('p') } }), null)
  assert.equal(await refused({ type: 'remove', id: id('small') }), null)
  assert.match(await refused({ type: 'remove', id: id('button') }), /К этому обращаются по имени more, и без него страница работать не будет/)
  assert.match(await refused({ type: 'remove', id: id('a') }), /К этому обращаются по имени far/)
  assert.match(await refused({ type: 'move', id: id('section'), place: { after: site.elsewhere('src/app/about.ts', 'h1') } }), /показывает данные, которых здесь нет/)
})

test('то, что класс страницы просит у шаблона по имени, из него не уходит', async (t) => {
  const site = await paper(t, '<main>\n  <h1>Чай</h1>\n  <input #field>\n  <p #note>Сноска</p>\n  <i #mark>1</i>\n</main>\n', "  protected field = viewChild.required<unknown>('field');\n  protected note = viewChild<unknown>('note');\n  @ViewChild('mark', { static: true }) mark!: unknown;\n")
  const removed = (tag) => site.refused({ type: 'remove', id: site.id(tag) })
  assert.match(await removed('input'), /К этому обращаются по имени field/)
  assert.match(await removed('i'), /К этому обращаются по имени mark/)
  // Without this one it goes on as well.
  assert.equal(await removed('p'), null)
  assert.equal(await site.refused({ type: 'move', id: site.id('input'), place: { before: site.id('h1') } }), null)
})

test('в шаблоне, который стоит в кавычках кода, видно и то, что в нём названо рядом с другими кавычками', async (t) => {
  const site = await shop(t, {
    ...PACKS,
    'src/app/about.ts': `import { CurrencyPipe } from '@angular/common';
import { Component } from '@angular/core';

@Component({ selector: 'app-about', imports: [CurrencyPipe], template: '<div><h1>О нас</h1><b>{{ isNew ? \\'Новый\\' : \\'Старый\\' }}</b><i>{{ 5 | currency: \\'EUR\\' }}</i></div>' })
export class About {
  protected isNew = true;
}
`,
  })
  const [ABOUT, HOME] = ['src/app/about.ts', 'src/app/home.html']
  const place = { after: site.id(HOME, 'h1') }
  assert.match(await site.project.refusal(() => site.project.stage({ type: 'move', id: site.id(ABOUT, 'b'), place })), /показывает данные, которых здесь нет/)
  await site.edit({ type: 'move', id: site.id(ABOUT, 'i'), place })
  const changes = await site.changes()
  assert.deepEqual(changes['src/app/home.html'], ["+ <i>{{ 5 | currency: 'EUR' }}</i>"])
  assert.ok(changes['src/app/home.ts'].includes("+ import { CurrencyPipe } from '@angular/common';"))
  assert.ok(changes[ABOUT].includes("- import { CurrencyPipe } from '@angular/common';"))
  // Its classes are still not to be told from here, so nobody changes them by halves.
  await site.edit({ type: 'duplicate', id: site.id(ABOUT, 'b') })
  assert.match((await site.project.output()).find(({ file }) => file === ABOUT).after, /(<b>\{\{ isNew \? \\'Новый\\' : \\'Старый\\' \}\}<\/b>){2}/)
})

test('туда, где Angular показывает код как есть, работающий блок не встаёт', async (t) => {
  const site = await paper(t, '<main>\n  <pre ngNonBindable><b>{{ title }}</b></pre>\n  <i>{{ isOpen }}</i>\n  <em>Слова</em>\n  <button (click)="isOpen = false">Закрыть</button>\n</main>\n')
  const into = (tag) => site.refused({ type: 'move', id: site.id(tag), place: { after: site.id('b') } })
  for (const tag of ['i', 'button']) assert.match(await into(tag), /Здесь Angular показывает код как есть/)
  assert.equal(await into('em'), null)
  assert.match(await site.refused({ ...BADGE, place: { into: site.id('pre') } }), /Здесь Angular показывает код как есть/)
})

test('новый вариант называют и типы, которые лежат отдельно от него, а отмена убирает его отовсюду', async (t) => {
  const looks = `export const badge = cva('rounded px-2', { variants: { tone: { plain: 'bg-white', bold: 'bg-black' } }, defaultVariants: { tone: 'plain' } });\n`
  const [LOOKS, BADGE_TS, TYPES] = ['src/app/ui/badge.variants.ts', 'src/app/ui/badge.component.ts', 'src/app/ui/tones.ts']
  const badge = (type, from) => `import { Component, computed, input } from '@angular/core';\n${from}\n@Component({ selector: 'app-badge', host: { '[class]': 'classes()' }, template: '<ng-content />' })\nexport class BadgeComponent {\n  readonly tone = input<${type}>('plain');\n  protected readonly classes = computed(() => look({ tone: this.tone() }));\n}\n`
  const said = async (files) => {
    const site = await shop(t, files)
    await site.edit({ type: 'insert', componentKey: `${BADGE_TS}#BadgeComponent`, name: 'Badge', place: { after: site.id('src/app/home.html', 'h1') } })
    const before = await site.changes()
    await site.edit({ type: 'variant', cva: `${LOOKS}#badge`, group: 'tone', name: 'loud', classes: 'bg-red-500' })
    const after = await site.changes()
    // Only the look itself is told of. What had to follow goes away with it.
    assert.deepEqual(site.project.edits.filter((e) => !e.quiet).map((e) => e.type), ['insert', 'variant'])
    await site.edit({ type: 'prop', id: site.id('src/app/home.html', 'BadgeComponent'), name: 'tone', value: 'loud' })
    assert.ok((await site.changes())['src/app/home.html'].includes('+ <app-badge tone="loud">Текст</app-badge>'))
    site.project.unstage(site.project.edits.find((e) => e.type === 'variant').uid)
    assert.deepEqual(await site.changes(), before)
    return Object.fromEntries(Object.entries(after).filter(([file]) => !before[file]).map(([file, lines]) => [file, lines.filter((line) => line.startsWith('+')).map((line) => line.slice(2))]))
  }
  const LOUD = looks.trim().replace("bold: 'bg-black'", "bold: 'bg-black', loud: 'bg-red-500'")
  assert.deepEqual(await said({ [LOOKS]: looks, [BADGE_TS]: badge("'plain' | 'bold'", "import { badge as look } from './badge.variants';\n") }), { [LOOKS]: [LOUD], [BADGE_TS]: ["readonly tone = input<'plain' | 'bold' | 'loud'>('plain');"] })
  assert.deepEqual(await said({ [LOOKS]: `${looks}export type Tone = 'plain' | 'bold';\n`, [BADGE_TS]: badge('Tone', "import { badge as look, type Tone } from './badge.variants';\n") }), { [LOOKS]: [LOUD, "export type Tone = 'plain' | 'bold' | 'loud';"] })
  assert.deepEqual(await said({ [LOOKS]: looks, [TYPES]: "export type Tone = 'plain' | 'bold';\nexport type Size = 'plain' | 'bold';\n", [BADGE_TS]: badge('Tone | undefined', "import { badge as look } from './badge.variants';\nimport type { Tone } from './tones';\n") }), { [LOOKS]: [LOUD], [TYPES]: ["export type Tone = 'plain' | 'bold' | 'loud';"] })
  // A type that is made of the looks knows the new one by itself.
  assert.deepEqual(await said({ [LOOKS]: `${looks}export type Tone = NonNullable<VariantProps<typeof badge>['tone']>;\n`, [BADGE_TS]: badge('Tone', "import { badge as look, type Tone } from './badge.variants';\n") }), { [LOOKS]: [LOUD] })
})

test('текст, который переводится целиком, не берёт внутрь другой такой же', async (t) => {
  const site = await shop(t, { 'src/app/home.html': '<main>\n  <p i18n>Чай <b>с гор</b></p>\n  <h2 i18n="@@title">Улун</h2>\n  <em>Просто слова</em>\n</main>\n' })
  const id = (tag) => site.id('src/app/home.html', tag)
  const said = (tag) => site.project.refusal(() => site.project.stage({ type: 'move', id: id(tag), place: { after: id('b') } }))
  assert.match(await said('h2'), /переводится на другие языки одним текстом/)
  assert.equal(await said('em'), null)
})

test('между двумя компонентами одного файла блок переезжает со всем, что ему нужно', async (t) => {
  const one = (name, imports, inner) => `@Component({\n  selector: 'app-${name.toLowerCase()}',${imports}\n  template: \`<main><h1>${name}</h1>${inner}</main>\`,\n})\nexport class ${name} {}\n`
  const site = await shop(t, { ...PACKS, 'src/app/two.ts': `import { Component } from '@angular/core';\nimport { RouterLink } from '@angular/router';\n\n${one('First', '\n  imports: [RouterLink],', '<p><a routerLink="/tea">Чай</a></p>')}\n${one('Second', '', '')}` })
  await site.edit({ type: 'move', id: site.id('src/app/two.ts', 'p'), place: { after: site.id('src/app/two.ts', 'h1', 1) } })
  const { after } = (await site.project.output())[0]
  assert.match(after, /selector: 'app-first',\n {2}template[^]*selector: 'app-second',\n {2}imports: \[RouterLink\],/)
})

test('класс, который называет компонент сам, не остаётся без его импорта', async (t) => {
  const site = await shop(t, {
    'src/app/about.ts': `import { Component, ViewChild } from '@angular/core';
import { Card } from './ui/card';

@Component({
  selector: 'app-about',
  imports: [Card],
  template: \`
    <h1>О нас</h1>
    <app-card title="Улун">С гор</app-card>
  \`,
})
export class About {
  @ViewChild(Card) card?: Card;
}
`,
  })
  await site.edit({ type: 'remove', id: site.id('src/app/about.ts', 'Card') })
  assert.deepEqual(await site.changes(), { 'src/app/about.ts': ['- imports: [Card],', '- <app-card title="Улун">С гор</app-card>'] })
})

test('правка, которая не удалась на полпути, не оставляет ничего', async (t) => {
  const { project, id, edit } = await shop(t)
  await edit({ type: 'text', id: id('src/app/home.html', 'h1'), index: 0, value: 'Кофе' })
  const before = JSON.stringify([project.edits, project.past])
  const half = async () => {
    await project.stage({ ...BADGE, place: { after: id('src/app/home.html', 'h1') } })
    await project.stage({ type: 'text', id: id('src/app/home.html', 'h1'), index: 7, value: 'Нет такого' })
  }
  await assert.rejects(project.track(half), EditError)
  assert.equal(JSON.stringify([project.edits, project.past]), before)
})

test('два компонента в одном файле, и каждому нужен один и тот же', async (t) => {
  const one = (name) => `@Component({\n  selector: 'app-${name.toLowerCase()}',\n  template: \`<h1>${name}</h1>\`,\n})\nexport class ${name} {}\n`
  const site = await shop(t, { 'src/app/two.ts': `import { Component } from '@angular/core';\n\n${one('First')}\n${one('Second')}` })
  for (const n of [0, 1]) await site.edit({ ...BADGE, place: { after: site.id('src/app/two.ts', 'h1', n) } })
  const { after } = (await site.project.output())[0]
  assert.equal(after.match(/import \{ BadgeComponent \}/g).length, 1)
  assert.equal(after.match(/imports: \[BadgeComponent\],/g).length, 2)
})

test('класс изменили снаружи: шаблону всё равно достаётся то, что ему нужно', async (t) => {
  const site = await shop(t)
  const { outside, changes } = site
  const home = SHOP['src/app/home.ts']
  await site.edit({ ...BADGE, place: { after: site.id('src/app/home.html', 'h1') } })
  const steps = site.project.past.length
  await outside({ 'src/app/home.ts': home.replace('imports: [Card]', 'imports: [Card, About]').replace("import { Card }", "import { About } from './about';\nimport { Card }") })
  assert.deepEqual(await changes(), {
    'src/app/home.html': ['+ <app-badge>Текст</app-badge>'],
    'src/app/home.ts': ["- @Component({ selector: 'app-home', imports: [Card, About], templateUrl: './home.html' })", "+ import { BadgeComponent } from './ui/badge.component';", "+ @Component({ selector: 'app-home', imports: [Card, About, BadgeComponent], templateUrl: './home.html' })"],
  })
  // Somebody has written the import by hand, and later has taken it back.
  const own = home.replace('imports: [Card]', 'imports: [Card, BadgeComponent]').replace("import { Card }", "import { BadgeComponent } from './ui/badge.component';\nimport { Card }")
  await outside({ 'src/app/home.ts': own })
  assert.deepEqual(Object.keys(await changes()), ['src/app/home.html'])
  await outside({ 'src/app/home.ts': home })
  assert.deepEqual((await changes())['src/app/home.ts'].at(-1), "+ @Component({ selector: 'app-home', imports: [Card, BadgeComponent], templateUrl: './home.html' })")
  assert.deepEqual([site.project.past.length, site.project.stale().size], [steps, 0])

  // An update from the server brings another version of both files, and nobody is asked about what they have never touched.
  const html = SHOP['src/app/home.html'].replace('С гор', 'С севера')
  const drafts = site.project.forecast(new Map([['src/app/home.ts', home.replace('imports: [Card]', 'imports: []')], ['src/app/home.html', html]]), { pick: () => undefined })
  assert.deepEqual(drafts.disputes, [])
})

test('список imports меняется построчно, а заметки в нём остаются', async (t) => {
  const rows = (...lines) => `import { Component } from '@angular/core';\nimport { About } from './about';\nimport { Card } from './ui/card';\n\n@Component({\n  selector: 'app-home',\n  imports: [\n${lines.map((line) => `    ${line}\n`).join('')}  ],\n  templateUrl: './home.html',\n})\nexport class Home {}\n`
  const site = await shop(t, { 'src/app/home.ts': rows('// Страницы', 'About, // нужна в меню', '// Наше', 'Card // карточка'), 'src/app/home.html': '<h1>Чай</h1>\n<app-about />\n<app-card title="Улун">С гор</app-card>\n' })
  const list = async () => (await site.project.output()).find(({ file }) => file.endsWith('home.ts')).after.match(/imports: \[\n([^\]]*)\n  \]/)[1].split('\n').map((line) => line.trim())
  await site.edit({ ...BADGE, place: { after: site.id('src/app/home.html', 'h1') } })
  assert.deepEqual(await list(), ['// Страницы', 'About, // нужна в меню', 'BadgeComponent,', '// Наше', 'Card // карточка'])
  await site.edit({ type: 'remove', id: site.id('src/app/home.html', 'Card') })
  assert.deepEqual(await list(), ['// Страницы', 'About, // нужна в меню', 'BadgeComponent', '// Наше'])
})

const ROUTED = {
  'src/main.ts': "import { bootstrapApplication } from '@angular/platform-browser';\nimport { appConfig } from './app/app.config';\nimport { App } from './app/app';\n\nbootstrapApplication(App, appConfig);\n",
  'src/app/app.ts': "import { Component } from '@angular/core';\nimport { RouterOutlet } from '@angular/router';\n\n@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<header>Лавка</header><router-outlet />' })\nexport class App {}\n",
  'src/app/app.config.ts': "import { ApplicationConfig } from '@angular/core';\nimport { provideRouter } from '@angular/router';\nimport { routes } from './app.routes';\n\nexport const appConfig: ApplicationConfig = { providers: [provideRouter(routes)] };\n",
  'src/app/app.routes.ts': `import { Routes } from '@angular/router';
import { Home } from './home';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'about', loadComponent: () => import('./about').then((m) => m.About) },
  { path: 'admin', loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN) },
  { path: 'old', redirectTo: 'about' },
  { path: '**', component: Home },
];
`,
  'src/app/admin/admin.routes.ts': "import { Routes } from '@angular/router';\nimport { Orders } from './orders';\n\nexport const ADMIN: Routes = [\n  { path: '', redirectTo: 'orders', pathMatch: 'full' },\n  { path: 'orders', component: Orders },\n  { path: 'orders/:id', loadComponent: () => import('./order').then((m) => m.Order) },\n];\n",
  'src/app/admin/orders.ts': "import { Component } from '@angular/core';\n\n@Component({ selector: 'app-orders', templateUrl: './orders.html' })\nexport class Orders {}\n",
  'src/app/admin/orders.html': '<h1>Заказы за неделю</h1>\n',
  'src/app/admin/order.ts': "import { Component } from '@angular/core';\nimport { BadgeComponent } from '../ui/badge.component';\n\n@Component({ selector: 'app-order', imports: [BadgeComponent], template: '<h1>Заказ</h1><app-badge>Новый</app-badge>' })\nexport class Order {}\n",
}
test('новая картинка стоит в шаблоне по своему адресу, а если сайт её не отдаст, об этом сказано', async (t) => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  const settings = (assets, options = {}) => ({ 'angular.json': JSON.stringify({ projects: { shop: { sourceRoot: 'src', architect: { build: { builder: '@angular/build:application', options: { browser: 'src/main.ts', assets, ...options } }, serve: { builder: '@angular/build:dev-server' } } } } }) })
  const put = async (site, kind = 'png') => {
    const kept = site.project.assets.put(PNG, kind)
    await site.edit({ type: 'insert', pictures: [{ kept, name: `new.${kind}`, width: 1, height: 1 }], look: {}, name: 'new', place: { after: site.id('src/app/home.html', 'h1') } })
    return site.project.edits.map((e) => [e.type, e.file])
  }
  const drawing = { 'src/app/home.html': SHOP['src/app/home.html'].replace('  <app-card', '  <svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 4h16v16H4z" /></svg>\n  <app-card') }

  const whole = await shop(t, settings([{ glob: '**/*', input: 'public' }]))
  assert.deepEqual(await put(whole), [['asset', 'public/images/new.png'], ['insert', 'src/app/home.html']])
  assert.deepEqual((await whole.changes())['src/app/home.html'], ['+ <img src="images/new.png" alt="" />'])

  // Only some files of the folder go out, and none from the ones in it.
  const some = await shop(t, { ...settings([{ glob: '*.{png,svg}', input: 'src/pictures', output: 'art' }]), ...drawing })
  assert.deepEqual(await put(some), [['asset', 'src/pictures/new.png'], ['insert', 'src/app/home.html']])
  assert.deepEqual((await some.changes())['src/app/home.html'], ['+ <img src="art/new.png" alt="" />'])
  await assert.rejects(put(some, 'jpg'), /Сайт не отдаёт файлы \.jpg по адресу/)

  // A photo in the place of a drawing needs an address as well.
  const none = await shop(t, { ...settings(['src/favicon.ico']), ...drawing })
  await assert.rejects(put(none), /Сайт не отдаёт файлы \.png по адресу/)
  const kept = none.project.assets.put(PNG, 'png')
  const instead = (site) => site.edit({ type: 'picture', ids: [site.id('src/app/home.html', 'svg')], kept, name: 'tea.png', width: 100, height: 100, drawn: { size: [24, 24] } })
  await assert.rejects(instead(none), /Сайт не отдаёт файлы \.png по адресу/)
  assert.deepEqual(none.project.edits, [])
  await instead(some)
  assert.ok((await some.changes())['src/app/home.html'].some((line) => /<image href="art\/new\.png"/.test(line)))
})

test('картинка в классе меняется на месте, какие бы кавычки ни стояли вокруг шаблона', async (t) => {
  const back = (template) => SHOP['src/app/about.ts'].replace(/template: `[^`]*`/, () => `template: ${template}`)
  const [tea, oolong] = [1, 2].map((n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 0, 255, 254]))
  for (const [was, now] of [
    [`'<p class="p-1 bg-[url(\\'/images/tea.png\\')]">Чай</p>'`, `'<p class="p-1 bg-[url(\\'/images/ulun.png\\')]">Чай</p>'`],
    [`"<p class=\\"p-1 bg-[url('/images/tea.png')]\\">Чай</p>"`, `"<p class=\\"p-1 bg-[url('/images/ulun.png')]\\">Чай</p>"`],
    ['`<p class="p-1 bg-[url(/images/tea.png)]">Чай</p>`', '`<p class="p-1 bg-[url(/images/ulun.png)]">Чай</p>`'],
  ]) {
    const site = await shop(t, { 'src/app/about.ts': back(was), 'public/images/tea.png': tea })
    await site.edit({ type: 'picture', src: '/images/tea.png', ids: [site.id('src/app/about.ts', 'p')], kept: site.project.assets.put(oolong, 'png'), name: 'Улун.png', width: 8, height: 8 })
    const files = await site.project.output()
    assert.deepEqual([files.map(({ file }) => file).toSorted(), files.find(({ file }) => file.endsWith('.ts')).after], [['public/images/ulun.png', 'src/app/about.ts'], back(now)])
  }
})

test('страницы находятся по маршрутам, и те, что лежат в отдельных файлах, тоже', async (t) => {
  const { project } = await shop(t, ROUTED)
  const pages = async (file) => (await project.pages({ file })).pages
  assert.deepEqual((await pages()).toSorted(), ['/', '/about', '/admin/orders', '/admin/orders/:id'])
  assert.deepEqual([await pages('src/app/home.html'), await pages('src/app/admin/orders.html'), await pages('src/app/ui/badge.component.ts')], [['/'], ['/admin/orders'], ['/admin/orders/:id']])
  assert.deepEqual((await project.search({ text: 'неделю' })).found, [{ text: 'Заказы за неделю', pages: ['/admin/orders'], files: ['src/app/admin/orders.html'], ids: ['src/app/admin/orders.html:1:1'] }])
})

test('у модуля маршруты лежат ещё в одном файле, и страницы находятся и там', async (t) => {
  const { project } = await shop(t, {
    ...MODULES,
    'src/main.ts': "import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';\nimport { AppModule } from './app/app.module';\n\nplatformBrowserDynamic().bootstrapModule(AppModule);\n",
    'src/app/app-routing.module.ts': "import { NgModule } from '@angular/core';\nimport { RouterModule, Routes } from '@angular/router';\n\nconst routes: Routes = [{ path: 'shop', loadChildren: () => import('./shared/shop.module').then((m) => m.ShopModule) }];\n\n@NgModule({ imports: [RouterModule.forRoot(routes)], exports: [RouterModule] })\nexport class AppRoutingModule {}\n",
    'src/app/shared/shop.module.ts': "import { NgModule } from '@angular/core';\nimport { ShopRoutingModule } from './shop-routing.module';\n\n@NgModule({ imports: [ShopRoutingModule] })\nexport class ShopModule {}\n",
    'src/app/shared/shop-routing.module.ts': "import { NgModule } from '@angular/core';\nimport { RouterModule, Routes } from '@angular/router';\nimport { TagComponent } from './tag.component';\n\nconst routes: Routes = [{ path: 'tags', component: TagComponent }];\n\n@NgModule({ imports: [RouterModule.forChild(routes)], exports: [RouterModule] })\nexport class ShopRoutingModule {}\n",
  })
  assert.deepEqual(await project.pages({ file: 'src/app/shared/tag.component.ts' }), { pages: ['/shop/tags'], all: ['/shop/tags'] })
})

const ICONS = [['House', 'M1 1h2', 'Home'], ['Leaf', 'M5 5h5'], ['Truck', 'M8 8h1']]
/** A set of icons laid out as Lucide for Angular is: classes with the drawing beside them, and a file with what their tags are. */
const LUCIDE = {
  'node_modules/@lucide/angular/package.json': '{ "name": "@lucide/angular", "version": "1.96.0", "type": "module", "module": "index.js", "typings": "index.d.ts", "exports": { ".": { "types": "./index.d.ts", "default": "./index.js" } } }',
  'node_modules/@lucide/angular/index.js': `${ICONS.map(([name, d, old]) => `export class Lucide${name} {\n  static icon = { name: '${name.toLowerCase()}', node: [['path', { d: '${d}', key: 'a' }]] }\n}\n${old ? `export const Lucide${old} = Lucide${name}\n` : ''}`).join('')}export class LucideDynamicIcon {}\nexport const provideLucideIcons = () => []\n`,
  'node_modules/@lucide/angular/index.d.ts': `import * as i0 from '@angular/core';\n${ICONS.map(([name, , old]) => `export declare class Lucide${name} {\n    static ɵcmp: i0.ɵɵComponentDeclaration<Lucide${name}, "svg[lucide${name}]${old ? `, svg[lucide${old}]` : ''}", never, {}, {}, never, ["title", "*"], true, never>;\n}\n`).join('')}export declare class LucideDynamicIcon {\n    static ɵcmp: i0.ɵɵComponentDeclaration<LucideDynamicIcon, "svg[lucideIcon]", never, { "lucideIcon": { "alias": "lucideIcon"; "required": true; "isSignal": true; }; }, {}, never, ["title", "*"], true, never>;\n}\n`,
}
test('набор иконок для Angular рисуется без страницы', async (t) => {
  const { root } = await shop(t, LUCIDE)
  const book = new IconBook(() => path.join(root, 'package.json'), 'angular')
  t.after(() => book.close())
  assert.deepEqual(await book.all('@lucide/angular'), [['LucideHome', 'LucideHouse'], ['LucideLeaf'], ['LucideTruck']])
  const [leaf, none] = await book.draw('@lucide/angular', ['LucideLeaf', 'Nothing'], { size: 16 })
  assert.match(leaf, /^<svg [^>]*width="16"[^>]*class="lucide lucide-leaf"><path d="M5 5h5"><\/path><\/svg>$/)
  assert.equal(none, null)
  const [{ source, names }] = await book.find({ sources: ['@lucide/angular'], svg: '<svg class="lucide"><path d="M8 8h1"></path></svg>', makers: [] })
  assert.deepEqual([source, names[0]], ['@lucide/angular', 'LucideTruck'])
})

test('иконка меняется и в шаблоне, и там, где код отдаёт её как значение', async (t) => {
  const menu = `import { Component } from '@angular/core';
import { LucideDynamicIcon, LucideHouse, LucideLeaf, provideLucideIcons } from '@lucide/angular';

@Component({
  selector: 'app-menu',
  imports: [LucideDynamicIcon, LucideHouse],
  providers: [provideLucideIcons(LucideLeaf)],
  templateUrl: './menu.html',
})
export class Menu {
  protected readonly items = [{ name: 'Чай', icon: LucideLeaf }];
}
`
  const html = `<nav>
  <svg lucideHouse *ngIf="isOn" [class.big]="isBig" class="size-4"></svg>
  @for (item of items; track item.name) {
    <a><svg [lucideIcon]="item.icon"></svg>{{ item.name }}</a>
  }
</nav>
`
  const site = await shop(t, { ...LUCIDE, 'src/app/menu.ts': menu, 'src/app/menu.html': html })
  const source = '@lucide/angular'
  const { project } = site
  const [house, leaf] = [0, 1].map((n) => Object.values(site.model().elements).filter((e) => e.file === 'src/app/menu.html' && /svg|Lucide/.test(e.tag))[n].id)
  assert.deepEqual(await findIcon(project, { ids: [house], source, names: ['LucideHouse', 'LucideHome'] }), [{ file: 'src/app/menu.html', id: house, line: 2, was: 'LucideHouse', words: [] }])
  // What a template may draw is only told to it by the list, and that shows none of them.
  const [{ file, way, line, ...others }, ...more] = await findIcon(project, { ids: [leaf], source, names: ['LucideLeaf'], said: ['Чай'] })
  assert.deepEqual([file, way, line, others.was, more], ['src/app/menu.ts', 'items/0/icon', 11, 'LucideLeaf', []])

  await site.edit({ type: 'icon', id: house, was: 'LucideHouse', name: 'LucideTruck', source })
  assert.deepEqual(await site.changes(), {
    'src/app/menu.html': [`- <svg lucideHouse *ngIf="isOn" [class.big]="isBig" class="size-4"></svg>`, `+ <svg lucideTruck *ngIf="isOn" [class.big]="isBig" class="size-4"></svg>`],
    'src/app/menu.ts': [
      "- import { LucideDynamicIcon, LucideHouse, LucideLeaf, provideLucideIcons } from '@lucide/angular';",
      '- imports: [LucideDynamicIcon, LucideHouse],',
      "+ import { LucideDynamicIcon, LucideLeaf, LucideTruck, provideLucideIcons } from '@lucide/angular';",
      '+ imports: [LucideDynamicIcon, LucideTruck],',
    ],
  })
  await site.edit({ type: 'icon', file, way, was: 'LucideLeaf', name: 'LucideHouse', source })
  assert.deepEqual((await site.changes())['src/app/menu.ts'].filter((l) => /items/.test(l)), ["- protected readonly items = [{ name: 'Чай', icon: LucideLeaf }];", "+ protected readonly items = [{ name: 'Чай', icon: LucideHouse }];"])
})

test('рисунок становится иконкой из набора, а то, когда он виден, остаётся', async (t) => {
  const html = `<nav>
  <svg #mark *ngIf="isOn" [class.big]="isBig" class="size-4" viewBox="0 0 24 24"><path d="M5 5h5" /></svg>
  <b>Чай</b>
</nav>
`
  const site = await shop(t, { ...LUCIDE, 'src/app/home.html': html })
  await site.edit({ type: 'icon', id: site.id('src/app/home.html', 'svg'), was: null, name: 'LucideLeaf', source: '@lucide/angular', props: { size: 16 } })
  await site.edit({ type: 'insert', place: { after: site.id('src/app/home.html', 'b') }, icon: { name: 'LucideTruck', source: '@lucide/angular', props: {} } })
  assert.deepEqual(await site.changes(), {
    'src/app/home.html': [`- ${html.split('\n')[1].trim()}`, '+ <svg lucideLeaf [size]="16" #mark *ngIf="isOn" [class.big]="isBig" class="size-4"></svg>', '+ <svg lucideTruck></svg>'],
    'src/app/home.ts': [
      "- @Component({ selector: 'app-home', imports: [Card], templateUrl: './home.html' })",
      "+ import { LucideLeaf, LucideTruck } from '@lucide/angular';",
      "+ @Component({ selector: 'app-home', imports: [Card, LucideLeaf, LucideTruck], templateUrl: './home.html' })",
    ],
  })
})
