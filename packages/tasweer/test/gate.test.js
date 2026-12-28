import assert from 'node:assert/strict'
import test from 'node:test'
import { preview } from '../src/draft.js'
import { entryOf, findGate } from '../src/gate.js'
import { parseModule } from '../src/parse.js'

/** Files by name, without folders: "./providers" is providers.tsx. */
async function gate(files) {
  const mods = new Map(Object.entries(files).map(([name, code]) => [`src/${name}.tsx`, parseModule(`src/${name}.tsx`, code)]))
  const found = await findGate('src/main.tsx', mods, async (tag, mod) => {
    const name = tag.split('.')[0]
    if (mod.components.has(name)) return `${mod.file}#${name}`
    const from = mod.imports.find((i) => i.local === name)?.source
    return from?.startsWith('./') && mods.has(`src/${from.slice(2)}.tsx`) ? `src/${from.slice(2)}.tsx#${name}` : null
  })
  if (!found) return null
  const mod = mods.get(found.file)
  const { node } = mod.elements.get(found.id)
  const at = found.content ? [node.children[0].start, node.children.at(-1).end] : [node.start, node.end]
  return { file: found.file, code: mod.code.slice(...at).trim(), router: found.router, page: preview(mod, found).code }
}
const main = (jsx, head = `import { App } from './App'`) => `${head}\ncreateRoot(document.getElementById('root')!).render(${jsx})\n`

test('страницы начинаются с роутера, а всё вокруг него остаётся', async () => {
  const found = await gate({
    main: main('<React.StrictMode><App /></React.StrictMode>'),
    App: `import { RouterProvider } from 'react-router-dom'\nimport { Providers } from './Providers'\nimport { Toaster } from 'sonner'
export function App() { return <Providers><RouterProvider router={router} /><Toaster /></Providers> }`,
    Providers: `export function Providers({ children }) {
  const [client] = useState(() => new Client())
  if (!client) return <p>Загрузка</p>
  return <ThemeProvider theme={{ a: 1 }}><QueryProvider client={client}><AuthProvider>{children}</AuthProvider></QueryProvider></ThemeProvider>
}`,
  })
  assert.deepEqual([found.file, found.code, found.router], ['src/App.tsx', '<RouterProvider router={router} />', 'react-router-dom'])
  assert.match(found.page, /\{globalThis\.tasweerInside \? <globalThis\.tasweerInside \/> : <RouterProvider data-tsv="[^"]+" router=\{router\} \/>\}<Toaster/)
})

test('меню и шапка сайта в окно компонента не попадают', async () => {
  const files = {
    main: main('<BrowserRouter basename="/"><App /></BrowserRouter>', `import { BrowserRouter } from 'react-router'\nimport { App } from './App'`),
    App: `import { Layout } from './Layout'\nexport const App = () => <Theme><Layout><Routes /></Layout></Theme>`,
    Layout: `export function Layout({ children }) { return <div className="flex"><Sidebar /><main>{children}</main></div> }`,
  }
  assert.equal((await gate(files)).code, '<Layout><Routes /></Layout>')
  // One that only paints what is in it is a part of the look.
  const painted = await gate({ ...files, Layout: `export function Layout({ children }) { return <Ctx.Provider value={1}><div className="dark">{children}</div></Ctx.Provider> }` })
  assert.deepEqual([painted.code, painted.router], ['<Routes />', undefined])
})

test('у сайта без роутера место компонента занимает вся страница', async () => {
  const one = await gate({ main: main('<App />'), App: 'export function App() {\n  return (\n    <main className="p-4"><Hero /></main>\n  )\n}' })
  assert.equal(one.code, '<main className="p-4"><Hero /></main>')
  assert.match(one.page, /\(globalThis\.tasweerInside \? <globalThis\.tasweerInside \/> : <main /)
  const several = await gate({ main: main('<Theme><Header /><App /><Footer /></Theme>', `import { App } from './App'\nimport { Header } from './Header'`), App: 'export const App = () => <p>1</p>', Header: 'export const Header = () => <p>2</p>' })
  assert.equal(several.code, '<Header /><App /><Footer />')
  assert.match(several.page, /<Theme data-tsv="[^"]+">\{globalThis\.tasweerInside \? <globalThis\.tasweerInside \/> : <><Header .*<Footer [^>]*\/><\/>\}<\/Theme>/)
  const hooked = await gate({ main: main('<Theme><App /></Theme>'), App: 'export const App = () => useRoutes(routes)' })
  assert.deepEqual([hooked.file, hooked.code], ['src/main.tsx', '<App />'])
  const fragment = await gate({ main: main('<App />'), App: 'export const App = () => <><Header /><Hero /></>' })
  assert.deepEqual([fragment.file, fragment.code], ['src/main.tsx', '<App />'])
})

test('страница с местом для компонента остаётся разбираемым кодом', async () => {
  for (const app of ['() => ready ? <Router /> : null', '() => <Theme>{ready && <Router />}</Theme>', '() => <Theme>\n    <Router />\n  </Theme>', '() => (<Router a="1">text</Router>)']) {
    const { page } = await gate({ main: main('<App />'), App: `import { Router } from 'wouter'\nexport const App = ${app}` })
    assert.match(page, /tasweerInside/)
    parseModule('src/App.tsx', page)
  }
})

test('вход сайта берётся из его страницы', () => {
  assert.equal(entryOf('<!-- <script type="module" src="/old.js"></script> --><script src="/a.js"></script><script type="module" src="https://cdn.x/y.js"></script><script defer type=\'module\' src="./src/main.tsx?x=1"></script>').file, 'src/main.tsx')
  assert.equal(entryOf('<body></body>'), null)
})
