import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sizeOfSvg } from '../src/assets.js'
import { fold, output } from '../src/draft.js'
import { drawnFrom, goneFrom, inColorAround, kindOf, readCode, readSvg, sizeAsIcon } from '../src/drawings.js'
import { parseModule } from '../src/parse.js'
import { open } from './site.js'

/** Exports of the programs that people draw in, shortened. */
const FIGMA = `<svg width="200" height="48" viewBox="0 0 200 48" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_12_345)">
<rect width="48" height="48" rx="14" fill="url(#paint0_linear_12_345)"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M12 26C12 19H30Z" fill="white"/>
</g>
<defs>
<linearGradient id="paint0_linear_12_345" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
<stop stop-color="#EA580C"/>
<stop offset="1" stop-color="#7C2D12"/>
</linearGradient>
<clipPath id="clip0_12_345">
<rect width="200" height="48" fill="white"/>
</clipPath>
</defs>
</svg>
`
const ILLUSTRATOR = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Adobe Illustrator 28.0.0, SVG Export Plug-In . -->
<svg id="Layer_1" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" version="1.1" viewBox="0 0 120 120">
  <defs>
    <style>
      .cls-1 { fill: #0f766e; }
      .cls-1, .cls-2 { stroke-width: 0px; }
      .cls-2 { fill: #fde68a; }
    </style>
  </defs>
  <g id="Layer_1-2" data-name="Layer 1">
    <circle class="cls-1" cx="60" cy="60" r="56"/>
    <path class="cls-2" d="M30,70c10-30
      ,50-30,60,0Z"/>
  </g>
</svg>`
const INKSCAPE = `<?xml version="1.0" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="24px" height="16" version="1.1" id="svg8" inkscape:version="1.0">
  <title>cup</title>
  <metadata id="m"><rdf:RDF>{ any > thing }</rdf:RDF></metadata>
  <sodipodi:namedview id="base" pagecolor="#ffffff" inkscape:zoom="2"/>
  <g inkscape:label="Layer 1" inkscape:groupmode="layer" id="layer1" style="display:inline">
    <path style="opacity:1;fill:#000000;fill-opacity:1;stroke:none;stroke-width:0.26;stroke-linecap:butt;stroke-miterlimit:4;stroke-dasharray:none" d="M0 0h24v16z" id="path10" inkscape:connector-curvature="0"/>
  </g>
</svg>`
const LINE = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 8H17" stroke="#292D32" stroke-width="1.5" stroke-linecap="round"/></svg>`
const BLACK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M0 0h512z"/></svg>`
const ORANGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="#f60" d="M0 0h512z"/></svg>`

/** The code with a file in the place of its first drawing. */
function drawn(code, file, { on, tag = 'svg', name = 'cup', isTaken = () => false } = {}) {
  const mod = parseModule('src/A.tsx', code)
  const element = [...mod.elements.values()].find((el) => el.tag === tag)
  const next = drawnFrom(readSvg(file), { mod, element, on, name, isTaken, old: tag === 'svg' ? readCode(mod, element.node) : null })
  const { draft, failed } = fold(mod, [{ type: 'picture', drawn: {}, id: element.id, was: goneFrom(mod, element), code: next, needs: [], uid: 'x' }])
  assert.equal(failed.size, 0)
  return output(mod, draft)
}
const icon = (attrs, inside = '<path d="M1 1h2" />') => `export const Icon = (props) => <svg ${attrs}>${inside}</svg>\n`
/** The tags of a drawing, without the component around it. */
const tags = (code) => code.slice(code.indexOf('<svg'), code.indexOf('</svg>')).split('\n').map((line) => line.trim()).filter(Boolean)

test('файл из программы становится чистым кодом, а тег помнит, что сказано о его месте', () => {
  const logo = `export function Logo(props) {
  return (
    <svg
      width="132"
      height="32"
      viewBox="0 0 132 32"
      strokeWidth={2}
      fill="none"
      role="img"
      aria-label="Угол"
      {...props}
    >
      <title>Угол</title>
      <rect width="32" height="32" rx="9" fill="#8a5a44" />
    </svg>
  )
}
`
  assert.equal(
    drawn(logo, FIGMA, { name: 'logo', isTaken: (id) => id === 'logo-gradient' }),
    `export function Logo(props) {
  return (
    <svg
      width="133"
      height="32"
      viewBox="0 0 200 48"
      fill="none"
      role="img"
      aria-label="Угол"
      {...props}
    >
      <title>Угол</title>
      <rect width="48" height="48" rx="14" fill="url(#logo-gradient-2)" />
      <path fillRule="evenodd" d="M12 26C12 19H30Z" fill="white" />
      <defs>
        <linearGradient
          id="logo-gradient-2"
          x1="0"
          y1="0"
          x2="48"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#EA580C" />
          <stop offset="1" stopColor="#7C2D12" />
        </linearGradient>
      </defs>
    </svg>
  )
}
`
  )
  assert.equal(
    drawn(icon('className="h-8"'), ILLUSTRATOR),
    `export const Icon = (props) => <svg viewBox="0 0 120 120" className="h-8">
  <circle cx="60" cy="60" r="56" fill="#0f766e" />
  <path d="M30,70c10-30 ,50-30,60,0Z" fill="#fde68a" />
</svg>
`
  )
  // Without a box of its own a file says it by its size, and a black shape says no more than that it is one.
  assert.deepEqual(tags(drawn(icon('viewBox="0 0 8 8" fill="#123"'), INKSCAPE)), ['<svg viewBox="0 0 24 16">', '<path d="M0 0h24v16z" fill="#000000" />'])
})

test('простой рисунок берёт цвет текста там, где его брал прежний, а цветной остаётся собой', () => {
  const line = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}'
  assert.deepEqual(tags(drawn(icon(line), LINE)), ['<svg viewBox="0 0 24 24" fill="none">', '<path', 'd="M4 8H17"', 'stroke="currentColor"', 'strokeWidth="1.5"', 'strokeLinecap="round"', '/>'])
  assert.deepEqual(tags(drawn(icon(line), BLACK)), ['<svg viewBox="0 0 512 512" fill="currentColor">', '<path d="M0 0h512z" />'])
  assert.deepEqual(tags(drawn(icon(line), ORANGE)), ['<svg viewBox="0 0 512 512">', '<path fill="#f60" d="M0 0h512z" />'])
  // The old one had a colour of its own, and so does the new one.
  assert.deepEqual(tags(drawn(icon('viewBox="0 0 8 8" fill="#111"'), LINE)), ['<svg viewBox="0 0 24 24" fill="none">', '<path d="M4 8H17" stroke="#292D32" strokeWidth="1.5" strokeLinecap="round" />'])
  // A setting of the component paints the new one too.
  const set = `export const Icon = ({ color = 'red', ...props }) => <svg viewBox="0 0 8 8" stroke={color} fill="none" {...props}><path d="M1 1h2" /></svg>\n`
  assert.deepEqual(tags(drawn(set, LINE)), ['<svg viewBox="0 0 24 24" fill="none" {...props}>', '<path d="M4 8H17" stroke={color} strokeWidth="1.5" strokeLinecap="round" />'])

  // Classes and styles of the page go before what the tag says, so for its shapes the new one says it closer to them.
  const by = (classes, file, on) => tags(drawn(icon(`className="${classes}" viewBox="0 0 8 8"`), file, { on }))
  assert.deepEqual(by('fill-clay', BLACK, { fill: 'rgb(138, 90, 68)' }), ['<svg className="fill-clay" viewBox="0 0 512 512">', '<path d="M0 0h512z" />'])
  assert.deepEqual(by('fill-clay', ORANGE, { fill: 'rgb(138, 90, 68)' }), ['<svg className="fill-clay" viewBox="0 0 512 512">', '<path fill="#f60" d="M0 0h512z" />'])
  assert.deepEqual(by('fill-none stroke-current', BLACK, { fill: 'none', stroke: 'currentColor' }), ['<svg className="fill-none stroke-current" viewBox="0 0 512 512">', '<g fill="currentColor" stroke="none">', '<path d="M0 0h512z" />', '</g>'])
  assert.deepEqual(by('fill-current', LINE, { fill: 'currentColor' }).slice(0, 5), ['<svg className="fill-current" viewBox="0 0 24 24">', '<g fill="none">', '<path', 'd="M4 8H17"', 'stroke="currentColor"'])
})

test('что повторяет каждая линия, рисунок говорит один раз за всех', () => {
  const lines = (around = ['', '']) => `<svg viewBox="0 0 24 24" fill="none">${around[0]}<path d="M4 8H17" stroke="#292D32" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 3V5" stroke="#292D32" stroke-width="1.5"/>${around[1]}</svg>`
  const by = (file, on) => tags(drawn(icon('viewBox="0 0 8 8" fill="none" stroke="currentColor"'), file, { on }))
  assert.deepEqual(by(lines()), ['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">', '<path d="M4 8H17" strokeLinejoin="round" />', '<path d="M8 3V5" />'])
  // A class of the page would make all of its lines wider, and a group would paint them in its own colour.
  assert.deepEqual(by(lines(), { strokeWidth: '2px' }), ['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">', '<path d="M4 8H17" strokeWidth="1.5" strokeLinejoin="round" />', '<path d="M8 3V5" strokeWidth="1.5" />'])
  assert.deepEqual(by(lines(['<g stroke="red">', '</g>'])).filter((tag) => tag[1] !== '/'), ['<svg viewBox="0 0 24 24" fill="none" strokeWidth="1.5">', '<g stroke="red">', '<path d="M4 8H17" stroke="currentColor" strokeLinejoin="round" />', '<path d="M8 3V5" stroke="currentColor" />'])
})

test('не всякий файл можно записать кодом, и не всякий рисунок в коде можно заменить', () => {
  const file = (inside, attrs = 'viewBox="0 0 8 8"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inside}</svg>`
  const path = '<path d="M0 0h1"/>'
  for (const inside of [
    '<text x="0" y="1">Угол</text>',
    '<image href="data:image/png;base64,AAAA"/>',
    `<a href="https://example.com">${path}</a>`,
    `<path d="M0 0h1"><animate attributeName="x"/></path>`,
    `<script>alert(1)</script>${path}`,
    '<path d="M0 0h1" fill="url(https://example.com/a.svg#b)"/>',
    '<use href="other.svg#a"/>',
    '<use href="#gone"/>',
    `<style>@media (prefers-color-scheme: dark) { path { fill: #fff } }</style>${path}`,
    `<style>.a .b { fill: #fff }</style>${path}`,
    '<path d="M0 0h1" style="fill:var(--brand)"/>',
    '<g/>',
    '',
  ]) assert.equal(readSvg(file(inside)), null, inside)
  assert.equal(readSvg(file(path, '')), null)
  assert.equal(readSvg('<svg viewBox="0 0 1 1"><path'), null)
  // Handlers in a file do nothing on the page, and stay out of the code.
  assert.deepEqual(readSvg(file('<path d="M0 0h1" onclick="alert(1)" foo="1"/>', 'viewBox="0 0 8 8" onload="alert(1)"')).root, { tag: 'svg', attrs: { viewBox: '0 0 8 8' }, style: {}, children: [{ tag: 'path', attrs: { d: 'M0 0h1' }, style: {}, children: [] }] })

  const kind = (tag, head = '') => {
    const mod = parseModule('src/A.tsx', `${head}\nexport const A = ({ rows, color, name, ...props }) => ${tag}`)
    return kindOf(mod, [...mod.elements.values()][0])
  }
  for (const tag of [
    '<svg viewBox="0 0 1 1">{rows.map((d) => <path key={d} d={d} />)}</svg>',
    '<svg viewBox="0 0 1 1"><path d="M0 0h1" fill={color} /></svg>',
    '<svg viewBox="0 0 1 1"><path d="M0 0h1" onClick={() => {}} /></svg>',
    '<svg viewBox="0 0 1 1"><use href={`/icons.svg#${name}`} /></svg>',
    '<svg viewBox="0 0 1 1"><motion.path d="M0 0h1" /></svg>',
    '<svg {...props} />',
    '<svg viewBox="0 0 1 1">{props.children}</svg>',
    '<Logo />',
  ]) assert.equal(kind(tag), null, tag)
  assert.equal(kind('<svg viewBox="0 0 1 1" fill={color}>{/* круг */}<title>{name}</title><circle r={1} style={{ opacity: 0.5 }} /></svg>'), 'code')
  assert.equal(kind('<svg viewBox="0 0 1 1"><image href={photo} width="1" height="1" /></svg>', `import photo from './a.png'`), 'code')
  // A name without a value says nothing, and the drawing is read all the same.
  assert.equal(kind('<svg viewBox="0 0 1 1" stroke><path d="M0 0h1" fill strokeWidth style className /></svg>'), 'code')
  assert.equal(kind('<Logo />', `import Logo from './logo.svg?react'`), 'file')
  assert.equal(kind('<Logo />', `import { ReactComponent as Logo } from './logo.svg'`), 'file')
  assert.equal(kind('<Coffee />', `import { Coffee } from 'lucide-react'`), 'icon')
})

test('файл рисунка берёт цвет текста вокруг, если его брал прежний, и больше ни в чём не меняется', () => {
  const [stroked, filled] = [LINE.replace('#292D32', 'currentColor'), BLACK.replace('<svg', '<svg fill="currentColor"')]
  assert.equal(inColorAround(LINE, stroked), stroked)
  assert.equal(inColorAround(BLACK, stroked), filled)
  assert.equal(inColorAround(INKSCAPE, filled), INKSCAPE.replace('fill:#000000', 'fill:currentColor'))
  // The classes of the page may be what gives the old one its colour.
  assert.equal(inColorAround(LINE, BLACK, { fill: 'currentColor' }), stroked)
  for (const [next, old] of [[LINE, BLACK], [ORANGE, stroked], [stroked, filled], [FIGMA, stroked], [LINE, FIGMA]]) assert.equal(inColorAround(next, old), null)
  // Black in a mask is what hides.
  assert.equal(inColorAround(`<svg viewBox="0 0 9 9"><mask id="a"><path fill="#000" d="M0 0h9"/></mask><path mask="url(#a)" d="M0 0h9v9"/></svg>`, stroked), null)
})

const png = (n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n, 0, 255, 254])
const SITE = {
  'src/Logo.tsx': `export function Logo({ small, ...props }) {
  if (small) return <svg viewBox="0 0 32 32" {...props}><path d="M9 20c2-6" /></svg>
  return <svg width={132} height={32} viewBox="0 0 132 32" {...props}><path d="M44 10h12" /></svg>
}
`,
  'src/Page.tsx': `import { Coffee, Moon } from 'lucide-react'
import Bell from './assets/bell.svg?react'
import Mark from './assets/mark.svg?react'
import { Logo } from './Logo'

export function Page({ look, color }) {
  return (
    <main>
      <Logo className="shrink-0" />
      <Coffee className="text-clay" />
      <Moon {...look} />
      <Mark className="size-16" />
      <Bell className="text-clay" />
      <svg className="w-full" viewBox="0 0 320 200" fill="currentColor" aria-label="Чашка">
        <circle cx="160" cy="80" r="46" />
      </svg>
      <svg viewBox="0 0 8 8" stroke={color}>
        <path d="M1 1h2" />
      </svg>
      <svg viewBox="0 0 6 6">
        <path d="M2 2h2" />
      </svg>
    </main>
  )
}
`,
  'src/assets/bell.svg': LINE.replace('#292D32', 'currentColor').replace('M4 8H17', 'M4 4H8'),
  'src/assets/mark.svg': BLACK,
}

async function gallery(t) {
  const site = await open('', { files: SITE })
  t.after(() => site.close())
  const model = await site.call('model')
  const all = Object.values(model.elements).filter((el) => el.file === 'src/Page.tsx')
  const asked = async (tag, bytes, { n = 0, size = [24, 24], ...more } = {}) => ({
    ids: [all.filter((el) => el.tag === tag)[n].id],
    drawn: { size },
    ...(bytes && { kept: (await site.call('picture-keep', { data: Buffer.from(bytes).toString('base64') })).kept, width: 800, height: 400 }),
    ...more,
  })
  return {
    ...site,
    model,
    by: (tag, n = 0) => all.filter((el) => el.tag === tag)[n],
    ask: async (...args) => site.call('image', await asked(...args)),
    replace: async (...args) => site.call('edit', { edit: { type: 'picture', ...(await asked(...args)) } }),
    /** Lines of the code that are new, and names of the pictures that come with them. */
    async changes() {
      const { files } = await site.call('diff')
      return { lines: files.filter((f) => f.patch).flatMap((f) => f.patch.split('\n').filter((l) => /^\+(?!\+)/.test(l)).map((l) => l.slice(1).trim())), pictures: files.filter((f) => f.picture).map((f) => f.file) }
    },
  }
}

test('рисунок находится в компоненте, который его рисует, и меняется там', async (t) => {
  const site = await gallery(t)
  assert.deepEqual(['Logo', 'Coffee', 'Mark', 'svg'].map((tag) => [site.by(tag).drawing, site.by(tag).icon]), [[undefined, undefined], [undefined, 'lucide-react'], [true, undefined], [true, undefined]])
  // Of the two drawings of the component the page shows the second.
  const lines = 'M4410h12'
  assert.deepEqual(await site.ask('Logo', null, { lines }), { why: null, places: [{ file: 'src/Logo.tsx', line: 3, name: 'svg', about: null }] })
  let model = await site.replace('Logo', ORANGE, { lines, name: 'Новый логотип.svg' })
  assert.deepEqual(model.edits.map((e) => [e.type, e.file, e.picture]), [['picture', 'src/Logo.tsx', { name: 'Новый логотип.svg' }]])
  assert.deepEqual(await site.changes(), { lines: ['return <svg width={32} height={32} viewBox="0 0 512 512" {...props}>', '<path fill="#f60" d="M0 0h512z" />', '</svg>'], pictures: [] })
  // The next one comes instead of it, and fits the room of the very first.
  model = await site.replace('Logo', FIGMA, { lines: 'M00h512z', name: 'logo.svg' })
  assert.equal(model.edits.length, 1)
  assert.equal((await site.changes()).lines[0], 'return <svg width={133} height={32} viewBox="0 0 200 48" fill="none" {...props}>')
  model = await site.call('undo', {})
  model = await site.call('undo', {})
  assert.deepEqual(model.edits, [])
})

test('вместо иконки набора встаёт свой рисунок того же размера, а компонент из файла SVG получает другой файл', async (t) => {
  const site = await gallery(t)
  await site.replace('Coffee', LINE, { size: [16, 16] })
  const [line, ...shapes] = (await site.changes()).lines
  assert.equal(line, "import { Moon } from 'lucide-react'")
  assert.equal(shapes.join(' '), '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" className="text-clay" > <path d="M4 8H17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /> </svg>')
  await site.call('undo', {})
  assert.match((await site.ask('Moon', LINE)).why, /настроек/)
  await site.replace('Mark', LINE, { name: 'cup.svg' })
  assert.deepEqual(await site.changes(), { lines: ["import Cup from './assets/cup.svg?react'", '<Cup className="size-16" />'], pictures: ['src/assets/cup.svg'] })
  // With the file of the project itself nothing is left to change.
  assert.deepEqual((await site.replace('Mark', BLACK)).edits, [])
  // The words around it give it their colour, as they did to the old one. A file that the project has already stays as it is.
  let model = await site.replace('Bell', BLACK, { name: 'bell.svg' })
  const { file, kept } = model.edits.find((e) => e.type === 'asset')
  assert.equal(file, 'src/assets/bell-2.svg')
  assert.equal(await (await fetch(`${site.url}/__tasweer/kept/${kept}`)).text(), BLACK.replace('<svg', '<svg fill="currentColor"'))
  model = await site.replace('Bell', BLACK, { file: 'src/assets/mark.svg' })
  assert.deepEqual(model.edits.map((e) => [e.type, e.picture.file]), [['picture', 'src/assets/mark.svg']])
  assert.deepEqual((await site.changes()).lines, ['<Mark className="text-clay" />'])
})

test('фото вместо рисунка становится обычной картинкой, а в маленьком рисунке остаётся рисунком', async (t) => {
  const site = await gallery(t)
  let model = await site.replace('svg', png(1), { size: [600, 375], name: 'чашка.png' })
  assert.deepEqual(await site.changes(), { lines: ["import chashka from './assets/chashka.png'", '<img src={chashka} alt="Чашка" className="w-full" />'], pictures: ['src/assets/chashka.png'] })
  // From now on it is a picture like any other, and the drawing is still what gives way to the next one.
  model = await site.call('edit', { edit: { type: 'picture', ids: [site.by('svg').id], src: '/src/assets/chashka.png', kept: (await site.call('picture-keep', { data: png(2).toString('base64') })).kept, name: 'кофе.png', width: 10, height: 10 } })
  assert.deepEqual(model.edits.map((e) => [e.type, e.file]).sort(), [['asset', 'src/assets/kofe.png'], ['picture', 'src/Page.tsx']])
  assert.deepEqual((await site.changes()).lines[1], '<img src={kofe} alt="Чашка" className="w-full" />')
  await site.call('clear', {})
  await site.replace('svg', png(1), { size: [24, 15], name: 'чашка.png' })
  assert.deepEqual((await site.changes()).lines, ["import chashka from './assets/chashka.png'", '<svg className="w-full" viewBox="0 0 800 400" aria-label="Чашка">', '<image href={chashka} width="800" height="400" />'])
  // Nothing says how wide the old one is, so it takes all the room, and the new one does the same.
  await site.call('clear', {})
  await site.replace('svg', png(1), { n: 2, drawn: { size: [600, 600], loose: true }, name: 'чашка.png' })
  assert.deepEqual((await site.changes()).lines[1], '<img src={chashka} alt="" width="100%" />')
  await site.call('clear', {})
  assert.match((await site.ask('svg', png(1), { n: 1, size: [600, 600] })).why, /настроек/)
})

test('иконка узнаётся по своему размеру, что бы о нём ни говорил сайт, с которого она скопирована', () => {
  const sizeOf = (attrs, inside = '<path d="M0 0h1z"/>') => {
    const text = `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inside}</svg>`
    return sizeAsIcon(readSvg(text), sizeOfSvg(text))
  }
  assert.deepEqual(sizeOf('width="20" height="20" viewBox="0 0 24 24"'), [20, 20])
  assert.deepEqual(sizeOf('viewBox="0 0 24 24"'), [24, 24])
  // SVG Repo asks for 800 pixels, and Font Awesome says nothing and draws on a large sheet.
  assert.deepEqual(sizeOf('width="800px" height="800px" viewBox="0 0 48 48"', '<path fill="#f60" d="M0 0h1z"/><path fill="#06f" d="M1 0h1z"/>'), [48, 48])
  assert.deepEqual(sizeOf('width="800px" height="800px" viewBox="0 0 512 512"'), [24, 24])
  assert.deepEqual(sizeOf('viewBox="0 0 640 512"'), [30, 24])
  // A picture, a wide logo and what has been made large on purpose are no icons.
  assert.equal(sizeOf('viewBox="0 0 512 512"', '<path fill="#f60" d="M0 0h1z"/>'), null)
  assert.equal(sizeOf('viewBox="0 0 512 512"', '<path d="M0 0h1z"/>'.repeat(9)), null)
  assert.equal(sizeOf('width="200" height="48" viewBox="0 0 200 48"'), null)
  assert.equal(sizeOf('width="300" height="300" viewBox="0 0 24 24"'), null)
})

test('скопированная иконка встаёт на страницу кодом и берёт цвет слов рядом', async (t) => {
  const site = await gallery(t)
  const keep = (bytes) => site.call('picture-keep', { data: Buffer.from(bytes).toString('base64') })
  const add = async (place, bytes, more, look) => site.call('edit', { edit: { type: 'insert', place, look, pictures: [{ kept: (await keep(bytes)).kept, name: 'чашка.svg', width: 800, height: 400, ...more }] } })
  assert.deepEqual([(await keep(LINE)).icon, (await keep(BLACK)).icon, (await keep(FIGMA)).icon, (await keep(png(1))).icon], [true, true, undefined, undefined])

  const { select, edits, elements } = await add({ after: site.by('Mark').id }, LINE, { written: true })
  assert.deepEqual([edits[0].picture, elements[select].tag], [{ name: 'чашка.svg' }, 'svg'])
  assert.deepEqual(await site.changes(), {
    lines: ['<svg', 'width="24"', 'height="24"', 'aria-hidden="true"', 'viewBox="0 0 24 24"', 'fill="none"', '>', '<path', 'd="M4 8H17"', 'stroke="currentColor"', 'strokeWidth="1.5"', 'strokeLinecap="round"', '/>', '</svg>'],
    pictures: [],
  })
  // Before the words of a button it is as high as they are, also when it comes as a file.
  await site.call('clear', {})
  await add({ into: site.by('main').id, first: true }, BLACK, {}, { side: 16 })
  assert.deepEqual((await site.changes()).lines.join(' '), '<svg width="16" height="16" aria-hidden="true" viewBox="0 0 512 512" fill="currentColor" > <path d="M0 0h512z" /> </svg>')
  // Parts of a drawing get names that nobody on the page has, those beside it included.
  await site.call('clear', {})
  const SHINY = FIGMA.replace('width="200" height="48"', 'width="50" height="12"')
  for (const n of [1, 2]) await add({ after: site.by('Mark').id }, SHINY, { written: true })
  assert.deepEqual((await site.changes()).lines.filter((l) => /^id=/.test(l)).sort(), ['id="chashka-gradient"', 'id="chashka-gradient-2"'])
  // What is no icon is a file with a tag, however it has come.
  await site.call('clear', {})
  await add({ after: site.by('Mark').id }, FIGMA, { written: true })
  assert.deepEqual(await site.changes(), { lines: ["import chashka from './assets/chashka.svg'", '<img src={chashka} alt="" />'], pictures: ['src/assets/chashka.svg'] })
  // And so is an icon that is brought as a file and gets a place of its own.
  await site.call('clear', {})
  await add({ after: site.by('Mark').id }, LINE)
  assert.deepEqual((await site.changes()).pictures, ['src/assets/chashka.svg'])
})
