import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { Project } from '../src/project.js'
import { routesIn } from '../src/sitemap.js'

const paths = (code, named) => routesIn('router.tsx', code, named).map((r) => r.path)

test('addresses of a router made of objects, with lists and names of their own', () => {
  const found = routesIn('router.tsx', `
    import { ROUTES } from "./paths"
    import { Shell } from "./shell"
    import { List } from "./list"
    const Card = lazy(() => import("./card"))
    const inner = [{ index: true, element: <List /> }, { path: ":id", element: <Card /> }]
    export const router = createBrowserRouter([
      { path: "/", element: <Navigate to={ROUTES.tenants} replace /> },
      { path: ROUTES.tenants, element: <Shell />, children: inner },
      { element: <Shell />, children: [{ path: "reports/:year?", lazy: () => import("./reports") }] },
      { path: "*", element: <List /> },
    ])`, (name) => (name === 'ROUTES' ? { tenants: '/tenants' } : null))
  assert.deepEqual(found.map((r) => r.path), ['/tenants', '/tenants/:id', '/reports'])
  assert.deepEqual(found[1].own, ['./card'])
  assert.ok(found[1].around.includes('./shell'))
  assert.deepEqual(found[2].own, ['./reports'])
})

test('addresses of a router made of tags', () => {
  assert.deepEqual(paths(`
    export const App = () => (
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="users"><Route index element={<Users />} /><Route path=":id" element={<User />} /></Route>
          <Route path="old" element={<Navigate to="/users" />} />
          <Route path="older" element={<ToUser />} />
        </Route>
        <Route path="*" element={<Lost />} />
      </Routes>
    )
    function ToUser() {
      const { id } = useParams()
      return id ? <Navigate to={"/users/" + id} /> : <Navigate to="/users" />
    }`), ['/', '/users', '/users/:id'])
})

test('addresses that files name themselves, and objects that are no routes', () => {
  assert.deepEqual(paths('export const Route = createFileRoute("/_auth/(shop)/orders/$id/")({ component: Page })'), ['/orders/$id'])
  assert.deepEqual(paths('const root = createRootRoute(); const about = createRoute({ getParentRoute: () => root, path: "about", component: About })'), ['/about'])
  assert.deepEqual(paths('const route = { path: "/tmp/file", size: 3 }'), [])
})

/** A small site: two pages in one frame, a phrase by a key, words in the markup and in a list. */
function site() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tasweer-search-'))
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), text)
  }
  put('index.html', '<script type="module" src="/src/main.tsx"></script>')
  put('src/main.tsx', 'import { router } from "./router"; createRoot(document.body).render(<RouterProvider router={router} />)')
  put('src/paths.ts', 'export const PATHS = { tenants: "/tenants" } as const')
  put('src/router.tsx', `import { PATHS } from "./paths"
import { Shell } from "./Shell"
export const router = createBrowserRouter([{ element: <Shell />, children: [
  { path: "/home", lazy: () => import("./pages/Home") },
  { path: PATHS.tenants, lazy: () => import("./pages/Tenants") },
  { path: PATHS.tenants + "/x", lazy: () => import("./pages/Home") },
  { path: \`\${PATHS.tenants}/:id\`, lazy: () => import("./pages/Tenant") },
] }])`)
  put('src/api.ts', 'import { router } from "./router"; export const leave = () => router.navigate("/home")')
  put('src/Shell.tsx', 'export const Shell = () => <main><a className="text-main">Выйти из системы</a><Outlet /></main>')
  put('src/pages/Home.tsx', 'import { leave } from "../api"; import { Card } from "../Card"\nexport const Component = () => <Card title="Выручка за месяц" onClick={leave} />')
  put('src/pages/Tenants.tsx', 'import { t } from "../i18n"\nexport const Component = () => <h1>{t("tenants.title")}</h1>')
  put('src/pages/Tenant.tsx', 'import { Card } from "../Card"\nexport const Component = () => <p>Выручка   одного\n арендатора</p>')
  put('src/Card.tsx', 'const LOOK = "flex items-center gap-2"\nexport const Card = ({ title }) => <div className={LOOK}>{title}<i>Подробнее</i></div>')
  put('src/locales/ru.json', '{"tenants":{"title":"Арендаторы: {{count}}"}}')
  put('src/locales/en.json', '{"tenants":{"title":"Tenants: {{count}}"}}')
  const resolve = async (source, importer) => {
    const base = path.resolve(path.dirname(importer), source)
    return source.startsWith('.') ? (['.tsx', '.ts'].map((end) => base + end).find((file) => fs.existsSync(file)) ?? null) : null
  }
  return new Project({ root, resolve })
}

test('адреса Vue Router записаны так же, как у остальных', () => {
  const routes = (code) => routesIn('src/router.ts', `import Tea from './Tea.vue'\nexport default createRouter({ routes: [${code}] })`).map((r) => r.path)
  assert.deepEqual(routes("{ path: '/teas/:id(\\\\d+)', component: Tea }, { path: '/me/:tab(all|new)?', component: Tea }, { path: '/docs/:slug(.*)*', component: Tea }, { path: '/files/:name(.+)', component: Tea }"), ['/teas/:id', '/me', '/docs/:slug*', '/files/:name+'])
  // Страница о том, что такой страницы нет, адреса не имеет, а сайт с одной страницей на все адреса так и записан.
  assert.deepEqual(routes("{ path: '/', component: Tea }, { path: '/:pathMatch(.*)*', component: () => import('./views/NotFound.vue') }"), ['/'])
  assert.deepEqual(routes("{ path: '/:slug(.*)*', component: Tea }"), ['/:slug*'])
})

test('words are found on the pages that say them', async () => {
  const project = site()
  const find = async (text, page) => (await project.search({ text, page })).found.map((f) => [f.text, f.pages])
  assert.deepEqual((await project.pages()).pages, ['/home', '/tenants', '/tenants/:id'])
  // A file is seen on the pages that are made of it, first on its own.
  assert.deepEqual((await project.pages({ file: 'src/pages/Tenant.tsx' })).pages, ['/tenants/:id'])
  assert.deepEqual((await project.pages({ file: 'src/Card.tsx' })).pages, ['/home', '/tenants/:id'])
  assert.deepEqual((await project.pages({ file: 'src/nowhere.tsx' })).pages, [])
  // The page of the closest place comes first, and a part of a word is enough.
  assert.deepEqual(await find('выручк'), [['Выручка за месяц', ['/home']], ['Выручка одного арендатора', ['/tenants/:id']]])
  // A phrase is found in any language and told in the one the page speaks.
  assert.deepEqual(await find('аренд', ['Арендаторы: {{count}}']), [['Арендаторы: {{count}}', ['/tenants']], ['Выручка одного арендатора', ['/tenants/:id']]])
  assert.deepEqual(await find('tenants:', ['Арендаторы: {{count}}']), [['Tenants: {{count}}', ['/tenants']]])
  // What stands around the pages is on each of them, and what they share on those that have it.
  assert.deepEqual(await find('выйти'), [['Выйти из системы', ['/home', '/tenants', '/tenants/:id']]])
  assert.deepEqual(await find('подробнее'), [['Подробнее', ['/home', '/tenants/:id']]])
  // The blocks that say them are told too: by those a closed window is opened.
  const saying = async (text) => (await project.search({ text })).found.flatMap((f) => f.ids.map((id) => id.split(':')[0]))
  assert.deepEqual(await saying('выручк'), ['src/pages/Home.tsx', 'src/pages/Tenant.tsx'])
  assert.deepEqual(await saying('арендаторы:'), ['src/pages/Tenants.tsx'])
  // Classes, keys and addresses are no words of the site.
  assert.deepEqual([await find('flex'), await find('tenants.title'), await find('/ho'), await find('')], [[], [], [], []])
})
