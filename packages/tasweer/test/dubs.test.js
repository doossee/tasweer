// Свой вид блока на сайте без Tailwind: блок получает класс, а правило для него встаёт в стили проекта.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import * as svelte from 'svelte/compiler'
import { classesAsked } from '../src/cssmodules.js'
import { sheetsOf } from '../src/pieces.js'
import { parseModule } from '../src/parse.js'
import { Project } from '../src/project.js'
import { editAt, moves } from '../src/renames.js'
import { apply } from '../src/render.js'
import { readWith } from '../src/sveltefile.js'
import { temp } from './site.js'

/** What the project itself calls a file, the way a tool would find it. */
const resolveIn = (root) => async (source, from) => {
  if (!source.startsWith('.')) return null
  const full = path.join(path.dirname(from), source)
  return ['', '.tsx', '.ts'].map((end) => full + end).find((one) => fs.existsSync(one)) ?? null
}
async function projectWith(files) {
  const root = temp('dubs')
  for (const [name, text] of Object.entries({ 'package.json': '{ "type": "module" }', ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  const project = new Project({ root, resolve: resolveIn(root) })
  await project.loadPalette()
  const idOf = (file, tag, n = 0) => [...project.live(project.read(file)).elements.values()].filter((el) => el.tag === tag)[n].id
  const stage = (id, changes, more = {}) => project.stage({ type: 'piece', name: 'Заголовок', piece: '', id, changes, ...more })
  return { project, idOf, stage }
}
const size = (px, ...ways) => ({ '/fontSize': { css: { 'font-size': `${px}px` }, ways } })
const red = (...ways) => ({ '/color': { css: { color: '' }, color: '[#ff0000]', ways } })
const none = (...ways) => ({ '/fontSize': { css: { 'font-size': null }, ways }, '/color': { css: { color: null }, ways } })

const APP = `import './App.css'

export default function App() {
  return (
    <main className="hero">
      <h1>Кофе</h1>
      <p className="lead">Каждый день</p>
    </main>
  )
}
`
const CSS = `.hero {
  gap: 8px;
}

.lead {
  color: gray;
}
`
const SITE = { 'src/App.tsx': APP, 'src/App.css': CSS }
const own = (file, selector = '&', more = {}) => ({ to: 'own', file, selector, ...more })

test('блок без класса получает его вместе с правилом, и следующая правка идёт туда же', async () => {
  const { project, idOf, stage } = await projectWith(SITE)
  const id = idOf('src/App.tsx', 'h1')
  const done = await stage(id, size(40, own('src/App.css')))
  assert.deepEqual(done.files.sort(), ['src/App.css', 'src/App.tsx'])
  assert.equal(project.current('src/App.tsx'), APP.replace('<h1>', '<h1 className="hero-title">'))
  assert.equal(project.current('src/App.css'), `${CSS}\n.hero-title {\n  font-size: 40px;\n}\n`)
  // Пока страница не показала новый класс, редактор просит о том же самом ещё раз.
  await stage(id, red(own('src/App.css', 'h1&')))
  await stage(id, red(own('src/App.css')))
  assert.equal(project.current('src/App.css'), `${CSS}\n.hero-title {\n  font-size: 40px;\n  color: #ff0000;\n}\n\nh1.hero-title {\n  color: #ff0000;\n}\n`)
  assert.deepEqual(project.edits.map(({ type, quiet, pair }) => [type, quiet, pair === project.edits[0].pair]), [['dub', true, true], ['rule', undefined, true], ['rule', undefined, true]])
  assert.equal(project.stale().size, 0)
})

test('вид для телефона записывается в правило для узких экранов, а вид для компьютера встаёт перед ним', async () => {
  const { project, idOf, stage } = await projectWith(SITE)
  const id = idOf('src/App.tsx', 'h1')
  const at = ['@media (max-width: 767px)']
  await stage(id, size(24, own('src/App.css', '&', { at })))
  await stage(id, red(own('src/App.css', '&', { at })))
  const phone = '@media (max-width: 767px) {\n  .hero-title {\n    font-size: 24px;\n    color: #ff0000;\n  }\n}\n'
  assert.equal(project.current('src/App.css'), `${CSS}\n${phone}`)
  const ahead = { to: 'new', file: 'src/App.css', selector: '.hero-title', before: '.hero-title' }
  await stage(id, size(40, ahead))
  await stage(id, { '/align': { css: { 'text-align': 'center' }, util: 'text-center', ways: [ahead] } })
  const wide = '.hero-title {\n  font-size: 40px;\n  text-align: center;\n}\n'
  assert.equal(project.current('src/App.css'), `${CSS}\n${wide}\n${phone}`)
  // Ещё одному блоку место в том же блоке для узких экранов.
  await stage(idOf('src/App.tsx', 'p'), size(14, { to: 'new', file: 'src/App.css', selector: '.lead', after: '.lead', at }))
  assert.equal(project.current('src/App.css'), `${CSS}\n${wide}\n${phone.replace(/\}\n$/, '\n  .lead {\n    font-size: 14px;\n  }\n}\n')}`)
  assert.equal(project.stale().size, 0)
  for (const { uid } of project.edits.toReversed()) project.unstage(uid)
  assert.deepEqual([project.current('src/App.css'), project.current('src/App.tsx')], [CSS, APP])
})

test('несколько похожих блоков, которые меняют вместе, получают один класс на всех', async () => {
  const cards = APP.replace('      <p className="lead">Каждый день</p>\n', '      <p className="lead">Эспрессо</p>\n      <p className="lead">Латте</p>\n      <p>Раф</p>\n      <a>Мокко</a>\n')
  const { project, idOf } = await projectWith({ ...SITE, 'src/App.tsx': cards, 'src/More.tsx': "export const More = () => <p>Ещё</p>\n" })
  const [first, second, third] = [0, 1, 2].map((n) => idOf('src/App.tsx', 'p', n))
  const [other, far] = [idOf('src/App.tsx', 'a'), idOf('src/More.tsx', 'p')]
  const stage = (ids, changes) => project.stageAll([{ type: 'pieces', of: ids.map((id) => ({ name: 'Текст', piece: '', id, changes })) }])
  const done = await stage([first, second, far, other], size(20, own('src/App.css')))
  assert.deepEqual(done.files.sort(), ['src/App.css', 'src/App.tsx', 'src/More.tsx'])
  // Другой по смыслу блок называется по-своему.
  const both = cards.replace('"lead">Эспрессо', '"lead hero-text">Эспрессо').replace('"lead">Латте', '"lead hero-text">Латте').replace('<a>', '<a className="hero-link">')
  assert.equal(project.current('src/App.tsx'), both)
  assert.equal(project.current('src/More.tsx'), 'export const More = () => <p className="hero-text">Ещё</p>\n')
  assert.equal(project.current('src/App.css'), `${CSS}\n.hero-text {\n  font-size: 20px;\n}\n\n.hero-link {\n  font-size: 20px;\n}\n`)
  // Пока страница не показала новый класс, о тех же блоках просят ещё раз.
  await stage([first, second, far], size(22, own('src/App.css')))
  assert.equal(project.current('src/App.css'), `${CSS}\n.hero-text {\n  font-size: 22px;\n}\n\n.hero-link {\n  font-size: 20px;\n}\n`)
  // Один из них теперь другой, и общий класс для этого не годится.
  await stage([second], size(30, own('src/App.css')))
  await stage([second, third], red(own('src/App.css')))
  assert.equal(project.current('src/App.tsx'), both.replace('"lead hero-text">Латте', '"lead hero-text app-text">Латте').replace('<p>Раф', '<p className="hero-text-2">Раф'))
  assert.equal(project.current('src/App.css').slice(CSS.length), '\n.hero-text {\n  font-size: 22px;\n}\n\n.hero-link {\n  font-size: 20px;\n}\n\n.app-text {\n  font-size: 30px;\n  color: #ff0000;\n}\n\n.hero-text-2 {\n  color: #ff0000;\n}\n')
  assert.equal(project.stale().size, 0)
  // Одно правило без своих блоков ничего не значит, и блоки без него тоже.
  project.unstage(project.edits.find((e) => e.selector === '.hero-text').uid)
  assert.equal(project.current('src/More.tsx'), 'export const More = () => <p>Ещё</p>\n')
  assert.ok(!project.current('src/App.tsx').includes('hero-text"'))
})

test('правка нескольких блоков удаётся целиком или никак', async () => {
  const { project, idOf } = await projectWith(SITE)
  const [title, text] = [idOf('src/App.tsx', 'h1'), idOf('src/App.tsx', 'p')]
  const of = [{ name: 'Заголовок', piece: '', id: title, changes: size(40, own('src/App.css')) }, { name: 'Текст', piece: '', id: text, changes: size(20, { to: 'rule', file: 'src/App.css', selector: '.gone' }) }]
  await assert.rejects(project.stage({ type: 'pieces', of }), /нет места/)
  assert.deepEqual(project.edits, [])
})

test('класс уходит вместе с последним из правил о нём', async () => {
  const { project, idOf, stage } = await projectWith(SITE)
  const id = idOf('src/App.tsx', 'h1')
  await stage(id, size(40, own('src/App.css')))
  await stage(id, { 'hover/color': { css: { color: '' }, color: '[#ff0000]', ways: [{ to: 'new', file: 'src/App.css', selector: '.hero-title:hover', after: '.hero-title' }] } })
  const [dub, first, second] = project.edits
  assert.deepEqual([dub.type, first.selector, second.selector, second.pair === dub.pair], ['dub', '.hero-title', '.hero-title:hover', true], 'правило о таком классе без него ничего не значит')
  const before = project.edits
  project.unstage(first.uid)
  assert.deepEqual(project.edits, [dub, second])
  project.unstage(second.uid)
  assert.deepEqual(project.edits, [])
  // Без класса правилам не о чем говорить.
  project.edits = before
  project.unstage(dub.uid)
  assert.deepEqual(project.edits, [])
  // Правка, которая вернула всё как было, тоже его забирает.
  await stage(id, size(40, own('src/App.css')))
  await stage(id, none({ to: 'rule', file: 'src/App.css', selector: '.hero-title' }))
  assert.deepEqual([project.edits, project.current('src/App.tsx')], [[], APP])
})

test('вид, который записан в самом теге, там и меняется, а чего в нём не прочитать, идёт в правило', async () => {
  const app = APP.replace('<h1>', '<h1 style={{ gap: 8, color: tone }}>')
  const { project, idOf, stage } = await projectWith({ ...SITE, 'src/App.tsx': app })
  const [id, tag] = [idOf('src/App.tsx', 'h1'), { to: 'style' }]
  assert.deepEqual((await project.model()).elements[id].inline, { gap: '8px', color: null })
  assert.deepEqual((await stage(id, size(40, tag, own('src/App.css')))).files, ['src/App.tsx'])
  await stage(id, { '/opacity': { css: { opacity: '0.5' }, util: 'opacity-50', ways: [tag] } })
  assert.equal(project.current('src/App.tsx'), app.replace('color: tone', 'color: tone, fontSize: 40, opacity: 0.5'))
  assert.deepEqual(project.edits.map(({ type, changes }) => [type, Object.keys(changes)]), [['inline', ['/fontSize', '/opacity']]], 'это одна правка')
  // Файл поправили рядом, и вид остаётся у своего блока.
  const next = app.replace('Каждый день', 'Каждое утро').replace("import './App.css'\n", "import './App.css'\nimport './more.css'\n")
  fs.writeFileSync(path.join(project.root, 'src/App.tsx'), next)
  await project.model()
  assert.equal(project.current('src/App.tsx'), next.replace('color: tone', 'color: tone, fontSize: 40, opacity: 0.5'))
  assert.equal(project.stale().size, 0)
  // Всё как было, и правки больше нет.
  await stage(idOf('src/App.tsx', 'h1'), { '/fontSize': { css: { 'font-size': null }, ways: [tag] }, '/opacity': { css: { opacity: null }, ways: [tag] } })
  assert.deepEqual([project.edits, project.current('src/App.tsx')], [[], next])

  await stage(idOf('src/App.tsx', 'h1'), red(tag, own('src/App.css')))
  await stage(idOf('src/App.tsx', 'p'), size(20, { to: 'rule', file: 'src/App.css', selector: '.lead' }))
  const dressed = next.replace('<h1 style', '<h1 className="hero-title" style')
  assert.equal(project.current('src/App.tsx'), dressed, 'цвет считает код, и в теге его не поменять')
  assert.match(project.current('src/App.css'), /\.lead \{\n {2}color: gray;\n {2}font-size: 20px;\n\}\n\n\.hero-title \{\n {2}color: #ff0000;/)
  await assert.rejects(() => stage(idOf('src/App.tsx', 'h1'), red(tag)), /нет места/)
  // У абзаца в теге ещё ничего нет, и это там первая строка.
  await stage(idOf('src/App.tsx', 'p'), size(21, tag))
  assert.equal(project.current('src/App.tsx'), dressed.replace('<p ', '<p style={{ fontSize: 21 }} '))
})

test('правила ждут, когда блока с их классом в коде больше нет', async () => {
  const { project, idOf, stage } = await projectWith(SITE)
  await project.model()
  await stage(idOf('src/App.tsx', 'h1'), size(40, own('src/App.css')))
  // Кто-то поправил файл рядом: класс остаётся у своего блока.
  const next = APP.replace('Каждый день', 'Каждое утро').replace("import './App.css'\n", "import './App.css'\nimport './more.css'\n")
  fs.writeFileSync(path.join(project.root, 'src/App.tsx'), next)
  await project.model()
  assert.equal(project.current('src/App.tsx'), next.replace('<h1>', '<h1 className="hero-title">'))
  assert.equal(project.stale().size, 0)
  fs.writeFileSync(path.join(project.root, 'src/App.tsx'), next.replace('      <h1>Кофе</h1>\n', ''))
  await project.model()
  assert.equal(project.stale().size, 2)
  assert.deepEqual(await project.output(), [])
})

test('имя класса берётся от блока и того, в чём он стоит, и нигде больше не встречается', async () => {
  const files = {
    ...SITE,
    'src/App.tsx': `export function Shop() {\n  return (\n    <div>\n      <h2>А</h2>\n      <section className="card-list"><img src="a.png" /><div>Слова</div><div><b>Б</b></div></section>\n      <ul className="flex"><li>В</li></ul>\n      <Icon.Star />\n    </div>\n  )\n}\n`,
    'src/Other.tsx': 'export const Other = () => <i className="shop-item" />\n', 'src/other.css': '.card-image, .shop-title:hover { gap: 0 }\n.shop-title-2 { gap: 0 }\n',
  }
  const { project, idOf, stage } = await projectWith(files)
  const nameOf = async (tag, n) => {
    await stage(idOf('src/App.tsx', tag, n), size(20, own('src/App.css')))
    return project.edits.findLast((e) => e.type === 'dub').name
  }
  assert.equal(await nameOf('h2'), 'shop-title-3', 'первые два заняты в другом файле')
  assert.equal(await nameOf('img'), 'shop-image', 'имя от блока вокруг занято, и берётся имя компонента')
  assert.equal(await nameOf('div', 1), 'card-text', 'список в имени ничего не говорит')
  assert.equal(await nameOf('div', 2), 'card-block')
  assert.equal(await nameOf('li'), 'shop-item-2', 'flex значит что-то своё')
  assert.equal(await nameOf('Icon.Star'), 'shop-star')
  assert.equal(project.stale().size, 0)
})

test('имя находится и тогда, когда похожие слова значат что-то своё', async () => {
  // `top-…` is a place on the page, `text-2` a size of letters, and `border-box-…` a colour of a frame.
  const page = (name) => `export function ${name}() {\n  return <><h2>А</h2><h2>Б</h2><p>В</p><p>Г</p><p>Д</p></>\n}\n`
  for (const [name, said] of [
    ['TopBar', ['topbar-title', 'topbar-title-2', 'topbar-text', 'topbar-text-2', 'topbar-text-3']],
    ['TextBlock', ['textblock-title', 'textblock-title-2', 'textblock-text', 'textblock-text-2', 'textblock-text-3']],
    ['Text', ['title2', 'title3', 'text', 'text2', 'text3']],
  ]) {
    const { project, idOf, stage } = await projectWith({ 'src/App.tsx': page(name), 'src/App.css': 'a {\n  gap: 0;\n}\n' })
    for (const [tag, n] of [['h2', 0], ['h2', 1], ['p', 0], ['p', 1], ['p', 2]]) await stage(idOf('src/App.tsx', tag, n), size(20, own('src/App.css')))
    assert.deepEqual(project.edits.filter((e) => e.type === 'dub').map((e) => e.name), said, name)
  }
  const vue = await projectWith({ 'src/Page.vue': '<template>\n  <p>А</p>\n  <p>Б</p>\n  <p>В</p>\n</template>\n\n<style scoped>\na { gap: 0 }\n</style>\n' })
  for (const n of [0, 1, 2]) await vue.stage(vue.idOf('src/Page.vue', 'p', n), size(20, own('src/Page.vue')))
  assert.deepEqual(vue.project.edits.filter((e) => e.type === 'dub').map((e) => e.name), ['text', 'page-text', 'page-text-2'])
})

test('слова, о которых что-то говорят другие стили страницы, своему блоку не подходят', async () => {
  const page = { 'src/Home.vue': '<template>\n  <nav>А</nav>\n  <nav>Б</nav>\n</template>\n\n<style scoped>\na { gap: 0 }\n</style>\n' }
  const nameWith = async (busy) => {
    const { project, idOf, stage } = await projectWith(page)
    await stage(idOf('src/Home.vue', 'nav'), size(20, own('src/Home.vue', '&', { busy })))
    return project.edits[0].name
  }
  assert.deepEqual([await nameWith(undefined), await nameWith(['row', 'nav', 'table']), await nameWith(['row']), await nameWith(true)], ['nav', 'home-nav', 'nav', 'home-nav'])
  // In a CSS module every name becomes another one on the page.
  const { project, idOf, stage } = await projectWith({ 'src/Home.tsx': "import styles from './home.module.css'\nexport const Home = () => <nav className={styles.a}>А</nav>\n", 'src/home.module.css': '.a { gap: 0 }\n' })
  await stage(idOf('src/Home.tsx', 'nav'), size(20, own('src/home.module.css', '&', { busy: ['nav'] })))
  assert.equal(project.edits[0].name, 'nav')
})

test('класс получает только сам блок, даже если его слова стоят в коде под общим именем', () => {
  readWith(svelte)
  const put = (file, code, tag = 'h1') => {
    const mod = parseModule(file, code)
    return apply(mod, { type: 'dub', id: [...mod.elements.values()].find((one) => one.tag === tag).id, name: 'title' })
  }
  const react = (head, value) => `${head}export const A = ({ on }) => <><h1 className={${value}}>А</h1><p className={${value}}>Б</p></>\n`
  const told = (head, value) => put('a.jsx', react(head, value)).slice(head.length).match(/<h1 className=([^]*)>А/)[1]
  for (const [head, value, said] of [
    ["const box = 'box'\n", 'box', "{`${box} title`}"],
    ["const KINDS = { a: 'x', b: 'y' }\n", "KINDS[on ? 'a' : 'b']", "{[KINDS[on ? 'a' : 'b'], \"title\"].filter(Boolean).join(\" \")}"],
    ["const box = 'box'\n", 'on && box', '{[on && box, "title"].filter(Boolean).join(" ")}'],
    ["import clsx from 'clsx'\nconst box = 'box'\n", "clsx(box, on && 'on')", "{clsx('title', box, on && 'on')}"],
    ["import clsx from 'clsx'\nconst look = clsx('box')\n", 'look', "{`${look} title`}"],
  ]) {
    const next = put('a.jsx', react(head, value))
    assert.equal(next.slice(0, head.length), head, 'общее имя осталось как было')
    assert.equal(told(head, value), said)
    assert.ok(next.endsWith(`<p className={${value}}>Б</p></>\n`))
  }
  const script = "<script>\n  const box = 'box'\n</script>\n"
  assert.equal(put('a.svelte', `${script}<h1 class={box}>А</h1><p class={box}>Б</p>`), `${script}<h1 class="title {box}">А</h1><p class={box}>Б</p>`)
  const setup = "<script setup>\nconst box = 'box'\n</script>\n"
  assert.equal(put('a.vue', `${setup}<template><h1 :class="box">А</h1><p :class="box">Б</p></template>`), `${setup}<template><h1 class="title" :class="box">А</h1><p :class="box">Б</p></template>`)
  const front = "---\nconst box = 'box'\n---\n"
  assert.equal(put('a.astro', `${front}<h1 class={box}>А</h1><p class={box}>Б</p>`), `${front}<h1 class:list={["title", box]}>А</h1><p class={box}>Б</p>`)
})

test('в стилях самого компонента хватает одного слова, а без стилей они появляются', async () => {
  readWith(svelte)
  const at = (file, code, after) => ({ file, code, after })
  for (const { file, code, after } of [
    at('src/Vue.vue', '<script setup>\nconst a = 1\n</script>\n\n<template>\n  <h1>Кофе</h1>\n</template>\n', '<script setup>\nconst a = 1\n</script>\n\n<template>\n  <h1 class="title">Кофе</h1>\n</template>\n\n<style scoped>\n.title {\n  font-size: 40px;\n}\n</style>\n'),
    at('src/Has.vue', '<template>\n  <h1 class="big">Кофе</h1>\n</template>\n\n<style scoped>\n.title a {\n  gap: 0;\n}\n</style>\n', '<template>\n  <h1 class="big has-title">Кофе</h1>\n</template>\n\n<style scoped>\n.title a {\n  gap: 0;\n}\n\n.has-title {\n  font-size: 40px;\n}\n</style>\n'),
    at('src/One.svelte', '<script>\n\tlet a = 1\n</script>\n\n<h1>Кофе</h1>\n', '<script>\n\tlet a = 1\n</script>\n\n<h1 class="title">Кофе</h1>\n\n<style>\n\t.title {\n\t\tfont-size: 40px;\n\t}\n</style>\n'),
    at('src/Two.svelte', '<h1 class:on={a}>Кофе</h1>', '<h1 class="title" class:on={a}>Кофе</h1>\n\n<style>\n  .title {\n    font-size: 40px;\n  }\n</style>\n'),
    at('src/pages/index.astro', "---\nimport A from './a.astro'\n---\n<h1>Кофе</h1>\n", "---\nimport A from './a.astro'\n---\n<h1 class=\"title\">Кофе</h1>\n\n<style>\n  .title {\n    font-size: 40px;\n  }\n</style>\n"),
  ]) {
    const { project, idOf, stage } = await projectWith({ [file]: code })
    await stage(idOf(file, 'h1'), size(40, own(file)))
    assert.equal(project.current(file), after, file)
    await stage(idOf(file, 'h1'), size(50, own(file)))
    assert.equal(project.current(file), after.replace('40px', '50px'), file)
    assert.equal(project.edits.length, 2, file)
  }
  // Стили без scoped видны всему сайту, и одного слова там мало.
  const { project, idOf, stage } = await projectWith({ 'src/Card.vue': '<template>\n  <h1>Кофе</h1>\n</template>\n\n<style>\na { gap: 0 }\n</style>\n' })
  await stage(idOf('src/Card.vue', 'h1'), size(40, own('src/Card.vue', '&', { sheet: 0 })))
  assert.equal(project.edits[0].name, 'card-title')
})

test('в файле с несколькими стилями место для своего класса выбирается по тому, о чём они', async () => {
  const styles = (...tags) => `<template>\n  <h1>Кофе</h1>\n</template>\n${tags.map((tag) => `\n<style${tag}>\n.a {\n  gap: 0;\n}\n</style>\n`).join('')}`
  const vue = async (...tags) => {
    const { project, idOf, stage } = await projectWith({ 'src/Card.vue': styles(...tags) })
    const { rooms } = sheetsOf(project)
    await stage(idOf('src/Card.vue', 'h1'), size(40, own('src/Card.vue')))
    const said = project.current('src/Card.vue').split('\n<style').slice(1).map((one) => one.match(/\.([\w-]+) \{\n {2}font-size/)?.[1] ?? null)
    return [rooms['src/Card.vue'], said]
  }
  assert.deepEqual(await vue(' scoped', ''), [{ sheet: 0 }, ['title', null]])
  assert.deepEqual(await vue('', ' lang="scss" scoped'), [{ sheet: 1 }, [null, 'title']])
  assert.deepEqual(await vue(''), [{ sheet: 0, isOpen: true }, ['card-title']])
  // Модуль в том же файле годится там, где других стилей у компонента нет, а общие на весь сайт хуже его.
  assert.deepEqual(await vue(' module'), [{ sheet: 0, isByName: true }, ['title']])
  assert.deepEqual(await vue(' module', ' scoped'), [{ sheet: 1 }, [null, 'title']])
  assert.deepEqual(await vue('', ' module'), [{ sheet: 1, isByName: true }, [null, 'title']])
  // В Sass без скобок правило не написать: стили появляются рядом.
  assert.deepEqual(await vue(' lang="sass" scoped'), [undefined, [null, 'title']])

  const { project, idOf, stage } = await projectWith({ 'src/Card.svelte': '<h1>Кофе</h1>\n\n<style lang="sass">\n.a\n  gap: 0\n</style>\n', 'src/App.tsx': "import './a.sass'\nexport const App = () => <h1>Кофе</h1>\n", 'src/a.sass': '.a\n  gap: 0\n' })
  assert.deepEqual(sheetsOf(project).rooms, { 'src/Card.svelte': { isNone: true } })
  await assert.rejects(stage(idOf('src/Card.svelte', 'h1'), size(40, own('src/Card.svelte'))), /нет места/)
  await assert.rejects(stage(idOf('src/App.tsx', 'h1'), size(40, own('src/a.sass'))), /нет места/)
  assert.deepEqual(project.edits, [])
})

test('в Astro правило своего блока идёт в стили самого компонента, а не в те, что встают на страницу как есть', async () => {
  const file = 'src/pages/index.astro'
  const page = (...styles) => `---\nconst css = 'a { gap: 0 }'\n---\n<h1>Кофе</h1>\n${styles.map((tag) => `\n<style${tag}>\na {\n  gap: 0;\n}\n</style>\n`).join('')}`
  for (const after of [' is:inline', ' set:html={css}', ' is:global']) {
    const { project, idOf, stage } = await projectWith({ [file]: page('', after) })
    await stage(idOf(file, 'h1'), size(40, own(file)))
    const [, first, last] = project.current(file).split('<style')
    assert.deepEqual([project.edits[0].name, /font-size: 40px/.test(first), /font-size/.test(last)], ['title', true, false], after)
  }
  // Where there is nothing but those, one word would be too little for all of the page.
  const { project, idOf, stage } = await projectWith({ [file]: page(' is:inline') })
  await stage(idOf(file, 'h1'), size(40, own(file, '&', { sheet: 0 })))
  assert.notEqual(project.edits[0].name, 'title')
})

const PAGE = `import styles from './page.module.css'
import { cn } from './cn'

const TONES = { ok: styles.ok }

export default function Home({ tone, className }: { tone: keyof typeof styles }) {
  return (
    <main className={styles.page}>
      <h1>Кофе</h1>
      <p className={styles.lead}>Каждый день</p>
      <a className="link">А</a>
      <b className={\`x \${styles.big}\`}>Б</b>
      <i className={cn(styles.a, tone && styles[tone])}>В</i>
      <u className={tone ? styles.on : styles.off}>Г</u>
      <s className={className}>Д</s>
      <q className={({ isOn }) => (isOn ? styles.on : '')}>Е</q>
    </main>
  )
}
`
const MODULE = '.page {\n  gap: 8px;\n}\n\n.leadText {\n  color: gray;\n}\n'

test('модель говорит, какие классы блок берёт из CSS-модуля', async () => {
  const { project, idOf } = await projectWith({ 'src/page.tsx': PAGE, 'src/page.module.css': MODULE, 'src/cn.ts': 'export const cn = (...all) => all.join(" ")\n' })
  const { elements, components } = await project.model()
  const of = (tag) => elements[idOf('src/page.tsx', tag)].byName?.map((one) => one.replace('src/page.module.css#', ''))
  assert.deepEqual(['main', 'h1', 'p', 'a', 'b', 'i', 'u', 's'].map(of), [['page'], undefined, ['lead'], undefined, ['big'], ['a', '*?'], ['on?', 'off?'], undefined])
  assert.deepEqual(components['src/page.tsx#Home'].byName, ['src/page.module.css#ok'], 'таблица видов может достаться любому блоку файла, а имя в типе ничего не значит')
  assert.deepEqual(sheetsOf(project).takes, { 'src/page.tsx': ['src/page.module.css'] })
  assert.equal(classesAsked(parseModule('a.tsx', 'export const A = () => <p className="b" />\n')).blocks.size, 0)
})

test('класс из CSS-модуля встаёт рядом с тем, что у блока уже есть', async () => {
  const { project, idOf, stage } = await projectWith({ 'src/page.tsx': PAGE, 'src/page.module.css': MODULE, 'src/cn.ts': 'export const cn = (...all) => all.join(" ")\n' })
  const way = own('src/page.module.css')
  for (const [tag, was, now] of [
    ['h1', '<h1>', '<h1 className={styles.title}>'],
    ['p', '{styles.lead}', '{`${styles.lead} ${styles.text}`}'],
    ['a', '"link"', '{`link ${styles.link}`}'],
    ['b', '`x ${styles.big}`', '`x ${styles.big} ${styles.pageText}`'],
    ['i', 'cn(styles.a, tone && styles[tone])', 'cn(styles.a, tone && styles[tone], styles.homeText)'],
    ['u', '{tone ? styles.on : styles.off}', '{`${tone ? styles.on : styles.off} ${styles.text2}`}'],
    ['s', '{className}', '{cn(className, styles.text3)}'],
  ]) {
    const before = project.current('src/page.tsx')
    await stage(idOf('src/page.tsx', tag), size(20, way))
    assert.equal(project.current('src/page.tsx'), before.replace(was, () => now), tag)
  }
  assert.match(project.current('src/page.module.css'), /\n\.title \{\n  font-size: 20px;\n\}\n\n\.text \{/)
  assert.equal(project.stale().size, 0)
  await assert.rejects(stage(idOf('src/page.tsx', 'q'), size(20, way)), /Поручите это Claude/)
  // Файл, который такого листа не берёт, его класса не получит.
  await assert.rejects(stage(idOf('src/page.tsx', 'main'), size(20, own('src/other.module.css'))), /Поручите это Claude/)
})

test('файлы, которые теперь называются иначе, свой класс не теряют', () => {
  const edit = { type: 'dub', file: 'src/page.tsx', id: 'src/page.tsx:3:4', name: 'title', sheet: 'src/page.module.css', from: './page.module.css' }
  const [both, one] = [{ 'src/page.tsx': 'src/home/index.tsx', 'src/page.module.css': 'src/home/home.module.css' }, { 'src/page.tsx': 'src/home/index.tsx' }].map((all) => editAt(edit, moves(new Map(Object.entries(all)))))
  assert.deepEqual([both.id, both.sheet, both.from], ['src/home/index.tsx:3:4', 'src/home/home.module.css', './home.module.css'])
  assert.deepEqual([one.sheet, one.from], ['src/page.module.css', '../page.module.css'])
})

test('слово из общих стилей встаёт рядом с кодом', () => {
  const put = (value) => {
    const mod = parseModule('a.tsx', `import styles from './a.module.css'\nexport const A = ({ on, className }) => <p className=${value} />\n`)
    return apply(mod, { type: 'dub', id: [...mod.elements.keys()][0], name: 'lead' }).match(/className=([^]*) \/>/)[1]
  }
  assert.equal(put('"a b"'), '"a b lead"')
  assert.equal(put('{styles.card}'), '{`${styles.card} lead`}')
  assert.equal(put('{`${styles.card} ${styles.big}`}'), '{`${styles.card} ${styles.big} lead`}')
  assert.equal(put('{on ? styles.card : undefined}'), '{[on ? styles.card : undefined, \'lead\'].filter(Boolean).join(\' \')}')
  assert.equal(put('{[styles.a, on && styles.b].filter(Boolean).join(" ")}'), '{[styles.a, on && styles.b, \'lead\'].filter(Boolean).join(" ")}')
  assert.equal(put('{on ? "a" : "b"}'), '{on ? "a lead" : "b lead"}')
  assert.equal(put('{className}'), '{`lead ${className ?? \'\'}`}')
  assert.equal(put('{styles.a + (on ? " x" : "")}'), '{"lead " + styles.a + (on ? " x" : "")}')
  assert.equal(put('{styles[on ? "a" : "b"]}'), '{`${styles[on ? "a" : "b"]} lead`}')
})

test('a rule for a new class stays behind the one that it is like, where others about the block come later', async () => {
  const phone = '@media (max-width: 600px)'
  const sheet = (about) => `.btn {\n  padding: 8px;\n}\n\n@media (prefers-color-scheme: dark) {\n  ${about} {\n    color: gold;\n  }\n}\n\n${phone} {\n  .page {\n    margin: 0;\n  }\n}\n`
  const put = async (css, more) => {
    const { project, idOf, stage } = await projectWith({ 'src/App.css': css, 'src/App.jsx': `import './App.css'\n\nexport default function App() {\n  return <i className="card"><b className="btn">Ok</b></i>\n}\n` })
    await stage(idOf('src/App.jsx', 'b'), red(own('src/App.css', '&', { after: '.btn', behind: { at: [], nth: 0 }, ...more })))
    const name = project.current('src/App.jsx').match(/className="btn ([\w-]+)"/)[1]
    return project.current('src/App.css').replaceAll(`.${name}`, '.new')
  }
  const near = `.btn {\n  padding: 8px;\n}\n\n${phone} {\n  .new {\n    color: #ff0000;\n  }\n}\n`
  assert.equal(await put(sheet('.btn'), { at: [phone] }), sheet('.btn').replace('.btn {\n  padding: 8px;\n}\n', near))
  // What is about others is no reason for a block of its own.
  assert.equal(await put(sheet('.card'), { at: [phone] }), sheet('.card').replace('margin: 0;\n  }', 'margin: 0;\n  }\n\n  .new {\n    color: #ff0000;\n  }'))
  const layered = (rule = '') => `@layer parts {\n  .btn {\n    padding: 8px;\n  }\n${rule}\n  .btn:hover {\n    color: gold;\n  }\n}\n`
  assert.equal(await put(layered(), { isInside: true }), layered('\n  .new {\n    color: #ff0000;\n  }\n'))
})

test('компонент Vue берёт классы из своего же файла по имени: `$style.note`', async () => {
  const file = 'src/Card.vue'
  const script = "<script setup>\nimport { useCssModule } from 'vue'\n\nconst look = useCssModule()\nconst { note: words } = useCssModule()\n</script>\n\n"
  const sheet = '<style module>\n.card { gap: 0 }\n.note { color: navy }\n</style>\n'
  const template = (...tags) => `<template>\n  <div :class="$style.card">\n${tags.map((tag) => `    ${tag}\n`).join('')}  </div>\n</template>\n\n`
  const from = (tag, css = sheet) => `${script}${template(tag)}${css}`
  const byName = async (code) => {
    const { project, idOf } = await projectWith({ [file]: code })
    return [(await project.model()).elements[idOf(file, 'p')].byName, sheetsOf(project).rules.map(({ selector, isByName }) => [selector, isByName])]
  }
  const named = [['.card', true], ['.note', true]]
  for (const [tag, names] of [
    ['<p :class="$style.note">А</p>', ['note']], ['<p :class="look.note">А</p>', ['note']], ['<p :class="words">А</p>', ['note']], ["<p :class=\"$style['note']\">А</p>", ['note']],
    ['<p :class="[look.card, { [$style.note]: on }]">А</p>', ['card', 'note?']], ['<p :class="$style[tone]">А</p>', ['*']], ['<p class="note">А</p>', undefined],
  ]) assert.deepEqual(await byName(from(tag)), [names?.map((name) => `${file}#${name}`), named], tag)
  // Имя самого модуля в скрипте ещё никому класса не даёт.
  const { project: plain } = await projectWith({ [file]: from('<p>А</p>') })
  assert.equal((await plain.model()).components[`${file}#Card`].byName, undefined)

  // Новый класс встаёт в тот же лист, а блок спрашивает его так же.
  const put = async (code, ...more) => {
    const { project, idOf, stage } = await projectWith({ [file]: code })
    await stage(idOf(file, 'p'), size(20, own(file, '&', ...more)))
    return project.current(file)
  }
  const title = (code, css = sheet) => `${code}${css.replace('</style>', '\n.text {\n  font-size: 20px;\n}\n</style>')}`
  for (const [tag, next] of [
    ['<p>А</p>', '<p :class="$style.text">А</p>'], ['<p class="plain">А</p>', '<p class="plain" :class="$style.text">А</p>'], ['<p :class="$style.note">А</p>', '<p :class="[$style.note, $style.text]">А</p>'],
    ['<p class="plain" :class="[look.note, on && words]">А</p>', '<p class="plain" :class="[look.note, on && words, $style.text]">А</p>'], ["<p :class='on ? $style.note : \"\"'>А</p>", "<p :class='[on ? $style.note : \"\", $style.text]'>А</p>"],
    ['<p :class="{ [$style.note]: on }">А</p>', '<p :class="[{ [$style.note]: on }, $style.text]">А</p>'],
  ]) assert.equal(await put(from(tag)), title(`${script}${template(next)}`), tag)
  // У листа может быть своё имя, а рядом с обычными стилями компонента класс остаётся словом.
  const box = '<style module="box">\n.card { gap: 0 }\n</style>\n'
  assert.match(await put(from('<p>А</p>', box)), /<p :class="box\.text">А<\/p>[^]*<style module="box">[^]*\.text \{\n {2}font-size: 20px;/)
  assert.match(await put(from('<p>А</p>', `<style scoped>\na { gap: 0 }\n</style>\n\n${sheet}`)), /<p class="text">А<\/p>[^]*<style scoped>\na \{ gap: 0 \}\n\n\.text \{/)
  // Черновик уходит в код целиком и ещё раз к тому же блоку добавляется в то же правило.
  const { project, idOf, stage } = await projectWith({ [file]: from('<p>А</p>') })
  await stage(idOf(file, 'p'), size(20, own(file)))
  await stage(idOf(file, 'p'), red(own(file)))
  assert.match(project.current(file), /\.text \{\n {2}font-size: 20px;\n {2}color: #ff0000;\n\}/)
  assert.deepEqual(project.edits.map(({ type, from }) => [type, from]), [['dub', '?$style'], ['rule', undefined]])
})
