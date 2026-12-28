// Pictures of a talk: those that Claude only looks at, and those that it puts on the site.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { open } from './site.js'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const jpg = (n) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 0, 255, 254])
const svg = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${fill}" /></svg>\n`
const page = (inside, imports = '') => `${imports}export function Page() {\n  return (\n    <main>\n${inside}      <h1>Кофе</h1>\n    </main>\n  )\n}\n`
const idle = (m) => m.tasks.length > 0 && m.tasks.every((t) => !['running', 'waiting'].includes(t.status))

/** For Claude's stand-in: `given` are the files it has been told of, and `put` shows one of them at the end of the block it was asked about. */
const HANDS = `
    const given = [...text.matchAll(/^  \\.tasweer\\/(\\S+) \\([^)]+\\): ([^,\\n]+)(?:, в коде её адрес ([^,\\n]+))?/gm)].map(([, shown, file, address]) => ({ shown, file, address }))
    const [, here] = text.match(/Место: ([^:]+)/)
    const put = ({ file, address }) => {
      const name = 'photo' + fs.readFileSync(here, 'utf8').split('photo').length
      swap('    </main>', '      <img src=' + (address ? '"' + address + '"' : '{' + name + '}') + ' alt="" />\\n    </main>', here)
      if (!address) fs.writeFileSync(here, 'import ' + name + ' from ".' + file.slice(3) + '"\\n' + fs.readFileSync(here, 'utf8'))
    }`

/** A project with a chat that takes pictures, as the editor does. */
async function chat(t, script, options) {
  const site = await open(`${HANDS}\n${script}`, options)
  t.after(() => site.close())
  const attach = (pictures) => Promise.all(pictures.map(async ([name, bytes]) => ({ data: PNG, name, width: 1600, height: 900, kept: (await site.call('picture-keep', { data: bytes.toString('base64') })).kept })))
  return {
    ...site,
    attach,
    ask: async (text, pictures = [], more = {}) => site.call('task-new', { id: site.id('h1'), text, label: 'Заголовок', pictures: await attach(pictures), ...more }),
    more: async (id, text, pictures = []) => site.call('task-more', { id, text, pictures: await attach(pictures) }),
    /** What the page gets at an address. */
    async at(address) {
      const res = await fetch(site.url + address)
      return { type: res.headers.get('content-type'), bytes: Buffer.from(await res.arrayBuffer()) }
    },
    pictures: async () => (await site.call('diff')).files.filter((f) => f.picture).map((f) => f.file).sort(),
    file: (name) => path.join(site.root, name),
  }
}
/** The address that an import of a picture gives. */
const addressOf = async (site, file) => (await (await fetch(`${site.url}/${file}?import`)).text()).match(/export default "([^"]+)"/)?.[1]

test('картинка из чата встаёт на сайт вместе с ответом Claude', async (t) => {
  const site = await chat(t, `
    if (text.includes('Поставь')) put(given[0])
    say(given.map((g) => g.file + ' ' + fs.statSync(g.file).size + ' ' + fs.existsSync('.tasweer/' + g.shown)).join('; '))`, {
    files: { 'src/Page.tsx': page('      <img src={hero} alt="" />\n', 'import hero from "./assets/hero.jpg"\n'), 'src/assets/hero.jpg': jpg(1) },
  })
  await site.ask('Поставь это фото', [['Летний баннер.jpg', jpg(2)]])
  let model = await site.until(idle)
  const [task] = model.tasks
  assert.deepEqual([task.status, task.turns[0].answer], ['done', 'src/assets/letniy-banner.jpg 8 true'], task.problem)
  assert.deepEqual(task.turns[0].files, [{ file: 'src/Page.tsx', added: 2, removed: 0 }, { file: 'src/assets/letniy-banner.jpg', added: 0, removed: 0 }])
  assert.deepEqual(Object.keys(task.turns[0]).sort(), ['answer', 'files', 'pictures', 'place', 'text'])
  assert.equal(model.edits.filter((e) => !e.quiet).length, 1, 'о картинке отдельно не говорится')
  assert.match(site.told()[0].text, /\.tasweer\/\S+\.png \(«Летний баннер\.jpg»\): src\/assets\/letniy-banner\.jpg, 1600 × 900/)
  const address = await addressOf(site, 'src/assets/letniy-banner.jpg')
  assert.deepEqual(await site.at(address), { type: 'image/jpeg', bytes: jpg(2) })
  const { files } = await site.call('task-code', { id: task.id, turn: 0 })
  assert.deepEqual(files.map((f) => [f.file, f.picture?.bytes]), [['src/Page.tsx', undefined], ['src/assets/letniy-banner.jpg', 8]])

  // It goes and comes with the answer.
  await site.call('task-hide', { id: task.id, turn: 0 })
  assert.deepEqual(await site.pictures(), [])
  await site.call('task-show', { id: task.id, turn: 0 })
  assert.deepEqual(await site.pictures(), ['src/assets/letniy-banner.jpg'])
  await site.call('apply', {})
  assert.deepEqual(fs.readFileSync(site.file('src/assets/letniy-banner.jpg')), jpg(2))
  await site.call('undo', {})
  assert.ok(!fs.existsSync(site.file('src/assets/letniy-banner.jpg')))

  // One that was sent before can be asked for later, and by then the project has it.
  await site.call('redo', {})
  await site.more(task.id, 'Поставь её ещё раз')
  model = await site.until((m) => idle(m) && m.tasks[0].turns[1]?.answer)
  assert.equal(model.tasks[0].turns[1].place, 'page')
  assert.deepEqual(model.tasks[0].turns[1].files.map((f) => f.file), ['src/Page.tsx'])
})

test('картинка уходит со страницы и возвращается без её перезагрузки', async (t) => {
  const sent = []
  const listen = ({ ws }) => {
    const send = ws.send.bind(ws)
    ws.send = (...args) => (sent.push(args[0]?.type ?? args[0]), send(...args))
  }
  const site = await chat(t, `put(given[0]); say('Готово')`, {
    plugins: [{ name: 'listen', configureServer: listen }],
    files: {
      'src/Page.tsx': `${page('')}import.meta.hot?.accept()\n`,
      'node_modules/react/package.json': '{"name":"react","type":"module"}',
      'node_modules/react/jsx-dev-runtime.js': 'export const jsxDEV = () => null',
    },
  })
  /** The page asks for its code again, and for the picture if that is there. */
  const load = async () => {
    const [, file] = (await (await fetch(`${site.url}/src/Page.tsx`)).text()).match(/from "\/([^"]+\.jpg)/) ?? []
    return file && addressOf(site, file)
  }
  assert.equal(await load(), undefined)
  await site.ask('Поставь это фото', [['Веранда.jpg', jpg(2)]])
  const { tasks: [task] } = await site.until(idle)
  const address = await load()
  assert.match(address, /^\/src\/assets\/veranda\.jpg\?v=/)
  await site.call('task-hide', { id: task.id, turn: 0 })
  assert.equal(await load(), undefined)
  await site.call('task-show', { id: task.id, turn: 0 })
  assert.equal(await load(), address)
  assert.deepEqual([sent.includes('update'), sent.includes('full-reload')], [true, false])
})

test('образец остаётся образцом, а картинку без файла Claude только видит', async (t) => {
  const site = await chat(t, `say(given.length + ' ' + fs.readdirSync('.tasweer').length)`, { files: { 'src/Page.tsx': page('') } })
  await site.ask('Сделай похоже', [['Образец.jpg', jpg(1)]])
  let { tasks: [task], edits } = await site.until(idle)
  assert.deepEqual([task.status, task.turns[0].answer, edits], ['answered', '1 1', []])
  assert.match(site.told()[0].text, /Если картинка только образец/)
  await site.call('task-new', { id: site.id('h1'), text: 'Что здесь?', label: 'Заголовок', pictures: [{ data: PNG }] })
  ;({ tasks: [task] } = await site.until((m) => idle(m) && m.tasks.length === 2))
  assert.equal(task.turns[0].answer, '0 1')
  assert.doesNotMatch(site.told()[1].text, /саму приложенную картинку/)
})

test('у картинок разных разговоров разные имена', async (t) => {
  const site = await chat(t, `await wait(300); for (const one of given) put(one); say(given.map((g) => g.file + ' ' + g.address).join('; '))`, {
    files: { 'src/Page.tsx': page(''), 'src/Side.tsx': page('').replace('h1>Кофе</h1', 'h2>Рядом</h2').replace('Page', 'Side'), 'src/Foot.tsx': page('      <img src="/images/a.jpg" alt="" />\n').replace('h1>Кофе</h1', 'h3>Внизу</h3').replace('Page', 'Foot'), 'public/images/a.jpg': jpg(1) },
  })
  await Promise.all([site.ask('Сюда', [['Фото.jpg', jpg(2)], ['logo.svg', Buffer.from(svg('red'))]]), site.ask('И сюда', [['logo.svg', Buffer.from(svg('blue'))]], { id: site.id('h2') })])
  await site.until((m) => m.tasks.every((task) => task.step === 'Думает'))
  // Neither does a picture that the person puts there meanwhile take a name of theirs.
  const [mine] = await site.attach([['logo.svg', Buffer.from(svg('green'))]])
  await site.call('edit', { edit: { type: 'insert', place: { before: site.id('img') }, pictures: [mine] } })
  const model = await site.until(idle)
  assert.deepEqual(model.tasks.map((task) => task.status), ['done', 'done'], model.tasks.map((task) => task.problem).join())
  const found = await site.pictures()
  assert.deepEqual(found, ['public/images/logo-2.svg', 'public/images/logo-3.svg', 'public/images/logo.svg', 'public/images/page.jpg'])
  assert.deepEqual((await Promise.all(['logo', 'logo-2', 'logo-3'].map((name) => site.at(`/images/${name}.svg`)))).map(({ bytes }) => String(bytes).match(/red|green|blue/)[0]).sort(), ['blue', 'green', 'red'])
})

test('варианты приносят картинку каждый со своей страницей, остаётся одна', async (t) => {
  const site = await chat(t, `put(given[0]); swap('Кофе', 'Кофе ' + text.match(/Это вариант (\\d)/)[1]); say('Готово')`, { files: { 'src/Page.tsx': page('') } })
  await site.ask('Поставь фото', [['Гора.jpg', jpg(1)]], { variants: true })
  let model = await site.until((m) => m.tasks.length === 3 && m.tasks.every((task) => task.status === 'review'))
  const { group } = model.tasks[0]
  for (const task of model.tasks) {
    model = await site.call('variant-try', { group, id: task.id })
    assert.deepEqual([model.elements[site.id('h1')]?.text ?? '', await site.pictures()].flat().filter((x) => /gora/.test(x)), ['src/assets/gora.jpg'])
  }
  await site.call('variant-keep', { group })
  await site.call('apply', {})
  assert.deepEqual(fs.readdirSync(site.file('src/assets')), ['gora.jpg'])
})

test('рисунок SVG, который Claude сделал или изменил, виден до записи в файлы', async (t) => {
  /** As vite-plugin-svgr does it: the file is read by its address. */
  const drawings = { name: 'drawings', enforce: 'pre', load: (id) => (/\.svg\?react$/.test(id) ? `export default () => ${JSON.stringify(fs.readFileSync(id.split('?')[0], 'utf8'))}` : null) }
  const site = await chat(t, `
    if (text.includes('Комментарий:\\nСиний')) {
      swap('red', 'blue', 'src/logo.svg')
      swap('red', 'blue', 'public/mark.svg')
      fs.writeFileSync('src/wave.svg', fs.readFileSync('src/logo.svg'))
      swap('import logo', 'import wave from "./wave.svg"\\nimport Wave from "./wave.svg?react"\\nimport logo')
      swap('</main>', '  <img src={wave} alt="" /><Wave />\\n    </main>')
    } else swap('green', 'gold', given[0].file)
    say('Готово')`, {
    plugins: [drawings],
    files: { 'src/Page.tsx': page('      <img src={logo} alt="" />\n      <img src="/mark.svg" alt="" />\n', 'import logo from "./logo.svg"\n'), 'src/logo.svg': svg('red'), 'public/mark.svg': svg('red') },
  })
  const fill = async (address) => String((await site.at(address)).bytes).match(/fill=\\?"(\w+)/)?.[1]
  await site.ask('Синий')
  let model = await site.until(idle)
  assert.equal(model.tasks[0].status, 'done', model.tasks[0].problem)
  for (const file of ['src/logo.svg', 'src/wave.svg']) assert.equal(await fill(await addressOf(site, file)), 'blue', file)
  assert.deepEqual(await site.at('/mark.svg').then(({ type, bytes }) => [type, String(bytes)]), ['image/svg+xml', svg('blue')])
  assert.equal(await fill('/src/wave.svg?import&react'), 'blue')
  // One of the person can come in beside a drawing that is not on the disk yet.
  const [photo] = await site.attach([['Гора.jpg', jpg(1)]])
  await site.call('edit', { edit: { type: 'insert', place: { after: site.id('h1') }, pictures: [photo] } })
  assert.equal((await site.pictures()).length, 1)
  await site.call('undo', {})
  // Without the edits the page has what is on the disk.
  await site.call('original', { on: true })
  assert.deepEqual([await fill('/mark.svg'), await fill('/src/logo.svg')], ['red', 'red'])
  await site.call('original', { on: false })
  await site.call('apply', {})
  assert.deepEqual(['src/logo.svg', 'src/wave.svg', 'public/mark.svg'].map((file) => fs.readFileSync(site.file(file), 'utf8')), Array(3).fill(svg('blue')))

  // One that waits for the edits can be changed as well, and goes back to what it was.
  const [mine] = await site.attach([['Знак.svg', Buffer.from(svg('green'))]])
  model = await site.call('edit', { edit: { type: 'insert', place: { before: site.id('h1') }, pictures: [mine] } })
  const file = (await site.pictures())[0]
  await site.ask('Золотой', [['Знак.svg', Buffer.from(svg('green'))]])
  model = await site.until((m) => idle(m) && m.tasks.length === 2)
  assert.deepEqual([model.tasks[0].status, model.tasks[0].turns[0].files.map((f) => f.file)], ['done', [file]], model.tasks[0].problem)
  assert.equal(await fill(await addressOf(site, file)), 'gold')
  await site.call('task-hide', { id: model.tasks[0].id, turn: 0 })
  assert.equal(await fill(await addressOf(site, file)), 'green')
})
