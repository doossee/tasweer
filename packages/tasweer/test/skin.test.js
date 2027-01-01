// The skin of a site: how its colours and corners are read from the code, and how an edit of them gets back there.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { nameFor, sameColor } from '../src/hues.js'
import { Project } from '../src/project.js'
import { changeOf, colorsNamed, readSkin, valuesIn } from '../src/skin.js'
import { temp } from './site.js'

const CSS = `@import "tailwindcss";
@theme inline {
  --color-background: var(--background);
  --color-primary: var(--primary);
  --color-ring: var(--ring);
  --radius-lg: var(--radius);
}
:root {
  --radius: 0.5rem;
  --blue-700: oklch(0.42 0.13 265);
  --background: #fff;
  --primary: var(--blue-700); /* --primary: green; */
  --ring: var(--primary);
}
.dark { --background: #000; --primary: #89f; }
@media (prefers-color-scheme: dark) {
  :root:not(.light) { --background: #000; --primary: #89f }
}
`
const PAGE = 'export default function App() { return <p className="bg-primary">Кофе</p> }\n'
const TOKENS = `export const palette = {
  white: "#ffffff",
  "yellow-500": "#edba00", // the brand
  "ink-900": "#161b22"
}
export const radii = { card: 12, control: 8 }
const dark = {
  background: "ink-900",
  primary: "yellow-500",
  ring: "yellow-500",
}
const light = { ...dark, background: "white" }
export const themes = { dark, light }
`
const CONFIG = 'export default { theme: { colors: { background: "rgb(var(--background) / <alpha-value>)", primary: "rgb(var(--primary) / <alpha-value>)", ring: "rgb(var(--ring) / <alpha-value>)" } } }'
const NAMES = { background: 'rgb(var(--background) / 1)', primary: 'rgb(var(--primary) / 1)', ring: 'rgb(var(--ring) / 1)' }

async function projectWith(files) {
  const root = temp('skin')
  for (const [name, text] of Object.entries({ 'package.json': '{}', 'src/App.tsx': PAGE, ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  const project = new Project({ root, resolve: async () => null })
  await project.loadPalette()
  // A small project has no Tailwind 3 to ask what its settings are.
  if ('tailwind.config.js' in files) project.colors = () => NAMES
  const colorOf = (name) => project.skin().colors.find((color) => color.name === name)
  return {
    project,
    root,
    colorOf,
    textOf: (file) => project.text(file),
    /** Changes a colour the way the panel does. */
    paint(name, theme, value) {
      const [place, ...also] = colorOf(name).values[theme].at
      return project.stage({ type: 'token', file: place.file, way: place.way, also: also.map(({ file, way }) => ({ file, way })), value, name, ...(theme && { theme }) })
    },
  }
}

test('цвета сайта читаются из стилей: обычная тема, тёмная и та, что стоит в двух местах', async () => {
  const { project, colorOf } = await projectWith({ 'src/index.css': CSS })
  const { themes, colors, raw, corners } = project.skin()
  assert.deepEqual(themes, [{ id: '', name: 'Светлая' }, { id: 'dark', name: 'Тёмная' }])
  assert.deepEqual(colors.map(({ name, prop }) => [name, prop]), [['background', '--background'], ['primary', '--primary'], ['ring', '--ring']])
  const { values } = colorOf('primary')
  assert.equal(values[''].color, 'oklch(0.42 0.13 265)')
  assert.equal(values[''].of, '--blue-700')
  assert.deepEqual(values.dark.at.map(({ way }) => way), [['.dark', '--primary'], ['@media (prefers-color-scheme: dark)', ':root:not(.light)', '--primary']])
  // What stands behind a colour in the end is told, and one that has a name of its own in the site is no colour of the palette.
  assert.deepEqual([colorOf('ring').values[''].of, raw.map(({ name }) => name)], ['--blue-700', ['--blue-700']])
  assert.deepEqual(corners.map(({ name, value }) => [name, value]), [['', '0.5rem']])
})

test('цвета, записанные одними числами, и адрес картинки внутри стилей', () => {
  const css = '.a { background: url("data:image/svg+xml;utf8,<svg>{}</svg>") } :root { --card: 210 40% 98%; --line: 0 0 0 }'
  const { colors } = readSkin({ card: 'hsl(var(--card))', line: 'rgb(var(--line) / 0.2)' }, { files: ['a.css'], text: () => css })
  assert.deepEqual(colors.map(({ name, within, values }) => [name, within, values[''].color]), [['card', 'hsl', '210 40% 98%'], ['line', 'rgb', '0 0 0']])
})

test('примечание над цветами им не мешает, и в Sass оно может начинаться с двух косых черт', () => {
  const named = (file, css) => valuesIn(file, css).all.map(({ way }) => way.join(' '))
  assert.deepEqual(named('a.scss', "// Colours of the site\n:root {\n  --card: #fff; // it's white\n  --text: #000;\n}\n"), [':root --card', ':root --text'])
  assert.deepEqual(named('a.css', ':root {\n  --logo: url(//x.test/a.png);\n  --text: #000; /* { */\n}\n'), [':root --logo', ':root --text'])
})

test('цвета сайта читаются из кода: темы называют цвета палитры по именам', async () => {
  const { project, colorOf } = await projectWith({ 'tailwind.config.js': CONFIG, 'src/theme.ts': TOKENS })
  const { themes, raw, corners } = project.skin()
  assert.deepEqual(themes.map(({ id }) => id), ['dark', 'light'])
  assert.deepEqual([colorOf('primary').values.dark.color, colorOf('primary').values.dark.of], ['#edba00', 'yellow-500'])
  // A theme that takes the rest from another one has only what is its own.
  assert.deepEqual([colorOf('background').values.light.color, colorOf('ring').values.light], ['#ffffff', undefined])
  assert.deepEqual(raw.map(({ name }) => name), ['white', 'yellow-500', 'ink-900'])
  assert.deepEqual(corners.map(({ name, value }) => [name, value]), [['card', '12'], ['control', '8']])
})

test('цвет темы меняется сразу во всех её местах, идёт одной правкой и пропадает, когда вернулся', async () => {
  const { project, paint, textOf, colorOf } = await projectWith({ 'src/index.css': CSS })
  await paint('primary', 'dark', '#f00')
  assert.equal(textOf('src/index.css').match(/--primary: #f00/g).length, 2)
  assert.deepEqual(project.edits.map(({ quiet, was }) => [Boolean(quiet), was]), [[false, '#89f'], [true, '#89f']])
  const { uid } = project.edits[0]
  await paint('primary', 'dark', '#0f0')
  assert.deepEqual(project.edits.map(({ value }) => value), ['#0f0', '#0f0'])
  assert.deepEqual([project.edits[0].uid, colorOf('primary').values.dark.was], [uid, '#89f'])
  assert.match(textOf('src/index.css'), /--primary: var\(--blue-700\); \/\* --primary: green; \*\//)
  await paint('primary', 'dark', '#89f')
  assert.equal(project.edits.length, 0)
  await paint('primary', 'dark', '#f00')
  project.unstage(project.edits[0].uid)
  assert.equal(project.edits.length, 0)
})

test('тема с палитрой берёт из неё такой же цвет, а нового добавляет рядом со старым', async () => {
  const { project, paint, textOf, colorOf } = await projectWith({ 'tailwind.config.js': CONFIG, 'src/theme.ts': TOKENS })
  const file = 'src/theme.ts'
  await paint('primary', 'dark', '#fff')
  assert.match(textOf(file), /primary: "white"/)
  await paint('primary', 'dark', '#2563eb')
  assert.match(textOf(file), /"yellow-500": "#edba00", \/\/ the brand\n  "blue-600": "#2563eb",\n  "ink-900"/)
  assert.match(textOf(file), /primary: "blue-600",\n  ring: "yellow-500"/)
  assert.deepEqual(project.edits.map(({ value, quiet }) => [value, Boolean(quiet)]), [['blue-600', false], ['#2563eb', true]])
  // Another one is chosen a moment later: the first one leaves no trace.
  await paint('primary', 'dark', '#16a34a')
  assert.doesNotMatch(textOf(file), /blue/)
  assert.equal(project.edits.length, 2)
  // Once something else has taken the new one, it stays.
  await paint('ring', 'dark', '#16a34a')
  const name = colorOf('ring').values.dark.of
  assert.equal(colorOf('primary').values.dark.of, name)
  await paint('primary', 'dark', '#ffffff')
  assert.deepEqual([colorOf('primary').values.dark.of, colorOf('ring').values.dark.color], ['white', '#16a34a'])
  await paint('ring', 'dark', 'yellow-500')
  await paint('primary', 'dark', 'yellow-500')
  assert.equal(textOf(file), TOKENS)
})

test('цвет палитры и скругление меняются там, где записаны, и доходят до файлов', async () => {
  const { project, root, colorOf } = await projectWith({ 'tailwind.config.js': CONFIG, 'src/theme.ts': TOKENS })
  const [corner] = project.skin().corners
  await project.stage({ type: 'token', file: corner.file, way: corner.way, value: '20', name: 'card' })
  const yellow = project.skin().raw.find(({ name }) => name === 'yellow-500')
  await project.stage({ type: 'token', file: yellow.file, way: yellow.way, value: '#ff0000', name: 'yellow-500' })
  assert.deepEqual([colorOf('primary').values.dark.color, colorOf('primary').values.dark.was], ['#ff0000', '#edba00'])
  assert.deepEqual(project.skin().corners.map(({ value, was }) => [value, was]), [['20', '12'], ['8', undefined]])
  assert.deepEqual(await project.write(), ['src/theme.ts'])
  assert.equal(fs.readFileSync(path.join(root, 'src/theme.ts'), 'utf8'), TOKENS.replace('#edba00', '#ff0000').replace('card: 12', 'card: 20'))
  assert.equal(project.edits.length, 0)
  assert.equal(project.skin().corners[0].was, undefined)
})

test('тема в файле с разметкой меняется вместе с другими правками этого файла', async () => {
  const code = `const themes = { dark: { background: '#000', primary: '#111', ring: '#222' } }\n${PAGE}`
  const { project, paint } = await projectWith({ 'tailwind.config.js': CONFIG, 'src/App.tsx': code })
  await project.stage({ type: 'class', target: Object.keys((await project.model()).elements)[0], changes: { color: 'text-ring' } })
  await paint('primary', 'dark', '#333')
  assert.equal(project.edits.length, 2)
  const [{ after }] = await project.output()
  assert.match(after, /primary: '#333'/)
  assert.match(after, /className="text-ring bg-primary"|className="bg-primary text-ring"/)
})

test('правка цвета, которого в коде больше нет, остаётся видна как устаревшая и не портит файл', async () => {
  const { project, root, paint } = await projectWith({ 'src/index.css': CSS })
  await paint('primary', '', '#f00')
  const changed = CSS.replace('  --primary: var(--blue-700); /* --primary: green; */\n', '')
  fs.writeFileSync(path.join(root, 'src/index.css'), changed)
  assert.equal(project.stale().size, 1)
  assert.equal(project.text('src/index.css'), changed)
  await assert.rejects(project.stage({ type: 'token', file: 'src/index.css', way: [':root', '--nothing'], value: '#f00', name: 'nothing' }), /больше нет/)
})

test('где нет Tailwind, цвета сайта берутся из его собственных имён', () => {
  const FILES = {
    'a.css': `:root {
  --vt-white: #ffffff;
  --vt-black: hsl(0 0% 9%);
  --color-text: var(--vt-black);
  --text: teal;
  --accent: light-dark(#a3f, rgb(from #c8f r g b / 50%));
  --code-bg: color-mix(in srgb, var(--accent) 10%, transparent);
  --shadow: rgb(0 0 0 / 10%) 0 10px 15px, rgb(0 0 0 / 5%);
  --font: system-ui; --gap: 8px; --mode: auto; --rgb: 136, 58, 234; --base: #111; --left: red; --link: var(--nowhere);
}
@media (prefers-color-scheme: dark) { :root { --color-text: var(--vt-white); --only-dark: #222 } }
.card, .note { --local: #333 }
html, [data-theme="light"] { --page: Linen }
:host { --own: #444 }
`,
    'App.vue': '<template><p>Hi</p></template>\n<style>\n:root { --brand: #42b883 }\n.card { --near: #555 }\n</style>\n<style scoped>\n:root { --mine: #666 }\n</style>\n',
    'Page.svelte': '<p>Hi</p>\n<style>\n:root { --ink: #111827 }\n:global(html) { --paper: ivory }\nhtml { --unused: #777 }\n</style>\n',
  }
  const named = (...files) => colorsNamed(files, (file) => FILES[file])
  // То, на что ссылаются другие цвета, само по себе говорит меньше и стоит в конце.
  assert.deepEqual(named('a.css'), {
    'color-text': 'var(--color-text)', text: 'var(--text)', 'code-bg': 'var(--code-bg)', page: 'var(--page)', 'vt-white': 'var(--vt-white)', 'vt-black': 'var(--vt-black)', accent: 'var(--accent)',
  })
  assert.deepEqual(named('App.vue', 'Page.svelte'), { brand: 'var(--brand)', ink: 'var(--ink)', paper: 'var(--paper)' }, 'то, что компонент говорит о себе, другим не видно')
})

test('цвет, который назван в стилях компонента, меняется там для всего сайта', async () => {
  const app = '<script setup>\nconst a = 1\n</script>\n\n<template>\n  <h1>Кофе</h1>\n</template>\n\n<style>\n:root {\n  --brand: #42b883;\n  --ink: var(--brand);\n}\n@media (prefers-color-scheme: dark) {\n  :root {\n    --brand: #64d8a3;\n  }\n}\n.card {\n  --brand: red;\n}\n</style>\n'
  const { project, colorOf, textOf, paint } = await projectWith({ 'src/App.vue': app, 'src/look.module.css': ':root { --brand: blue }\n' })
  assert.deepEqual([project.theme().mute, project.colors()], [true, { ink: 'var(--ink)', brand: 'var(--brand)' }])
  assert.deepEqual(project.skin().themes.map(({ id }) => id), ['', 'dark'])
  assert.deepEqual(colorOf('brand').values.dark, { color: '#64d8a3', at: [{ file: 'src/App.vue', way: ['@media (prefers-color-scheme: dark)', ':root', '--brand'], value: '#64d8a3' }] })
  await paint('brand', 'dark', '#0f0')
  await paint('brand', '', '#00f')
  assert.equal(textOf('src/App.vue'), app.replace('--brand: #64d8a3', '--brand: #0f0').replace('--brand: #42b883', '--brand: #00f'))
  // Блок получает цвет по имени.
  const id = Object.keys((await project.model()).elements)[0]
  await project.stage({ type: 'piece', name: 'Заголовок', piece: '', id, changes: { '/color': { css: { color: '' }, color: 'brand/50', ways: [{ to: 'own', selector: '&', file: 'src/App.vue' }] } } })
  assert.match(textOf('src/App.vue'), /\{\n {2}color: color-mix\(in srgb, var\(--brand\) 50%, transparent\);\n\}/)
})

test('то, что блок говорит о себе для тёмного экрана, не тёмная тема', () => {
  const css = ':root { --back: #fff; --ink: #000 }\n.card { --back: #eee }\n@media (prefers-color-scheme: dark) { :root { --back: #000; --ink: #fff } .card { --back: #222 } }\n'
  const skin = readSkin({ back: 'var(--back)', ink: 'var(--ink)' }, { files: ['a.css'], text: () => css })
  assert.deepEqual([skin.themes.map(({ id }) => id), skin.colors[0].values.dark.at.map(({ value }) => value)], [['', 'dark'], ['#000']])
  const flat = readSkin({ back: 'var(--back)', ink: 'var(--ink)' }, { files: ['a.css'], text: () => ':root { --back: #fff; --ink: #000 }\n.dark { --back: #000; --ink: #fff }\n.dark .card { --back: #222 }\n' })
  assert.deepEqual(flat.colors[0].values.dark.at.map(({ value }) => value), ['#000'])
})

test('цвета сайта могут стоять на классе или на #app, и тёмные от светлых отличаются и там', () => {
  const names = ['back', 'ink', 'accent']
  const say = (value) => names.map((name) => `--${name}: ${value}`).join('; ')
  const themesOf = (css) => {
    const skin = readSkin(Object.fromEntries(names.map((name) => [name, `var(--${name})`])), { files: ['a.css'], text: () => css })
    return Object.fromEntries(skin.themes.map(({ id }) => [id, skin.colors[0].values[id].at.map(({ value }) => value)]))
  }
  const [light, dark] = [say('#fff'), say('#000')]
  for (const scope of ['.shell', '#app', 'body.shell']) {
    const id = scope.replace('body.', 'body ').replace(/[.#]/, '')
    assert.deepEqual(themesOf(`${scope} { ${light} }\n@media (prefers-color-scheme: dark) { ${scope} { ${dark} } }`), { [id]: ['#fff'], dark: ['#000'] }, scope)
    assert.deepEqual(themesOf(`${scope} { ${light}; &.dark { ${dark} } }`), { [id]: ['#fff'], dark: ['#000'] }, scope)
  }
  assert.deepEqual(themesOf(`:root { ${light} }\n@media (prefers-color-scheme: dark) { .shell { ${dark} } }`), { '': ['#fff'], dark: ['#000'] })
  // A part of the site with colours of its own has them for the dark too.
  assert.deepEqual(themesOf(`:root { ${light} }\n.dark { ${dark} }\n.promo { ${say('#fee')} }\n.dark .promo { ${say('#200')} }`), { '': ['#fff'], dark: ['#000'], promo: ['#fee'], 'promo dark': ['#200'] })
})

test('слово, в котором только есть буквы темы, не тема', () => {
  const app = '<template><p class="highlight">Hi</p></template>\n<style>\n:root { --back: #fff; --ink: #000; --pale: #eee }\n.highlight { --back: #ff0 }\n.lightbox { --back: #111 }\n.app-light { --pale: #ddd }\n.appDark { --back: #000 }\n</style>\n'
  assert.deepEqual(valuesIn('App.vue', app).all.map(({ way }) => way[0]), [':root', ':root', ':root', '.app-light', '.appDark'])
  const names = { back: 'var(--back)', ink: 'var(--ink)', pale: 'var(--pale)' }
  const themesOf = (css) => readSkin(names, { files: ['a.css'], text: () => css }).themes.map(({ id }) => id)
  assert.deepEqual(themesOf(':root { --back: #fff; --ink: #000; --pale: #eee }\n.highlight { --back: #ff0 }\n.darken { --back: #111 }'), [''])
  assert.deepEqual(themesOf(':root { --back: #fff; --ink: #000; --pale: #eee }\nhtml.darkmode { --back: #000 }'), ['', 'dark'])
})

test('новое имя в палитре пишется так, как пишут остальные', () => {
  const put = (code) => {
    const { start, end, text } = changeOf('a.ts', code, { way: ['p', 'blue-600'], value: '#00f', beside: 'red' })
    return code.slice(0, start) + text + code.slice(end)
  }
  assert.equal(put("const p = { red: '#f00' }"), "const p = { red: '#f00', 'blue-600': '#00f' }")
  assert.equal(put('const p = {\n  red: "#f00", // brand\n  green: "#0f0",\n}'), 'const p = {\n  red: "#f00", // brand\n  "blue-600": "#00f",\n  green: "#0f0",\n}')
  assert.equal(put('const p = {\n  red: "#f00" // brand\n}'), 'const p = {\n  red: "#f00", // brand\n  "blue-600": "#00f"\n}')
  // Nobody sees where a property ends in a file that cannot be read.
  assert.deepEqual(valuesIn('b.ts', 'const p = {').all, [])
})

test('цвет называется по оттенку и яркости, а занятое имя остаётся за своим', () => {
  assert.deepEqual(['#2563eb', '#1d4ed8', '#eab308', '#16a34a', '#ffffff', '#1f2937', '#fee2e2'].map((hex) => nameFor(hex, [])), ['blue-600', 'blue-700', 'yellow-500', 'green-600', 'gray-50', 'gray-800', 'red-100'])
  assert.equal(nameFor('#2563eb', ['blue-600']), 'blue-610')
  assert.equal(nameFor('#2563eb', ['red500', 'red600']), 'blue600')
  assert.ok(sameColor('#FFF', '#ffffff') && !sameColor('#fff', '#fffffe'))
})
