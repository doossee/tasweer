// The Tasweer window: the list of projects, and over it the editor of the open one.
// Each project keeps its own dev server and its own view, so switching loses nothing.
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, net, protocol, session, shell, systemPreferences, webContents as pages, WebContentsView } from 'electron'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { otherIn } from 'tasweer/apps'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readKeys } from 'tasweer/keys'
import { adoptFile } from 'tasweer/legacy'
import { find, loadEnvironment, run } from './environment.js'
import { appMenu, buildMenu, projectMenu, setMenu } from './menu.js'
import { Projects } from './projects.js'
import { RELEASES, Updater } from './updater.js'

const MAC = process.platform === 'darwin'
/** Width of the list of projects: w-64 in packages/editor/src/components/Sidebar.tsx. */
const SIDEBAR = 256
/** In a narrower window the list steps aside while panels are open. Same as in packages/editor/src/lib/list.ts. */
const TIGHT = 1240
const UI = path.join(path.dirname(createRequire(import.meta.url).resolve('tasweer/package.json')), 'dist')
/** Modules do not load from file://, so the window's page has an address of its own. */
const PAGE = 'tasweer://app/desktop.html'

if (process.env.TASWEER_USER_DATA) app.setPath('userData', process.env.TASWEER_USER_DATA)
if (!app.requestSingleInstanceLock()) app.exit()

protocol.registerSchemesAsPrivileged([{ scheme: 'tasweer', privileges: { standard: true, secure: true } }])

const settingsFile = path.join(app.getPath('userData'), 'window.json')
adoptFile(path.join(path.dirname(app.getPath('userData')), 'Tasveer', 'window.json'), settingsFile)
const settings = { light: false, active: null, sidebar: true, bounds: { width: 1440, height: 900 } }
try {
  Object.assign(settings, JSON.parse(fs.readFileSync(settingsFile, 'utf8')))
} catch {}
const saveSettings = () => {
  fs.mkdirSync(path.dirname(settingsFile), { recursive: true })
  fs.writeFileSync(settingsFile, JSON.stringify(settings))
}

/** The list leaves the screen in so many milliseconds: DURATION in packages/editor/src/lib/glide.ts, and a little more. */
const SLIDE = 300

/** What is seen before a page has drawn itself: --background of the editor. On a Mac the pages draw it themselves and leave the glass under the list clear. */
const paper = () => (MAC ? '#00000000' : settings.light ? '#ffffff' : '#1a1a1a')

/** @type {BrowserWindow} */
let window
/** The list of projects, a page over the editors. They keep the place under it free, so both move together. @type {WebContentsView} */
let list
/** The list is on its way out until this time. */
let leaving = 0
let listSeen = false
/** Editors by project folder. */
const views = new Map()
/** A folder with several projects in it, waiting for a choice. */
let choice = null
let notice = null
/** The list has given its room to the panels of the editor. */
let aside = false
/** The editor on screen has panels open. */
let crowded = false
let wasTight = false
const isTight = () => window.getContentSize()[0] < TIGHT
/** The Mac's own buttons are in sight. */
let buttons = true
/** The keyboard was last used in the list, not in the editor. */
let inList = false
/** Shortcuts the person has changed, the same in all projects. */
let keys = readKeys()
/** Claude Code: null until looked at. */
let claude = null
let quitting = false

const WHISPER = path.join(process.resourcesPath, 'whisper-cli')
const environment = loadEnvironment().then((env) => ({ ...env, ...(fs.existsSync(WHISPER) && { TASWEER_WHISPER: WHISPER }) }))
const projects = new Projects({ env: environment, changed: () => update() })
if (!projects.map.has(settings.active)) settings.active = null

const MINUTE = 60_000
/** Only a packed Mac app can be replaced. */
const updater = MAC && app.isPackaged
  ? new Updater({
      version: app.getVersion(),
      arch: process.arch,
      bundle: path.resolve(process.execPath, '../../..'),
      dir: path.join(app.getPath('userData'), 'update'),
      fetch: (...args) => net.fetch(...args),
      changed: () => update(),
      // The smoke test keeps a release of its own on this computer.
      ...(process.env.TASWEER_FEED && { feed: process.env.TASWEER_FEED, files: new URL('.', process.env.TASWEER_FEED).href }),
    })
  : null

/** The editor on screen shows nothing but the site. */
const bare = () => Boolean(views.get(settings.active)?.bare)

// With no project on screen the list is all there is to press.
const sidebarShown = () => (settings.sidebar && !aside && !bare()) || !settings.active || Boolean(choice)

/** The Mac's own buttons stand in the corner of the window, but not in full screen. */
const lights = () => MAC && !window.isFullScreen()

const state = () => ({ lights: lights(), update: updater?.offer ?? null, version: app.getVersion(), sidebar: sidebarShown(), list: inList, keys, light: settings.light, active: settings.active, projects: projects.list(), choice, notice, claude })

let updating = null
function update() {
  // Several changes in a row are one redraw.
  updating ??= setImmediate(() => {
    updating = null
    if (!window || window.isDestroyed()) return
    for (const [root, view] of views) if (projects.map.get(root)?.status !== 'running') closeView(root, view)
    layout()
    for (const { webContents } of [window, list]) webContents.send('state', state())
  })
}

function layout() {
  const [width, height] = window.getContentSize()
  const shown = sidebarShown()
  if (listSeen && !shown) {
    leaving = Date.now() + SLIDE
    setTimeout(() => !window.isDestroyed() && layout(), SLIDE)
  }
  listSeen = shown
  list.setBounds({ x: 0, y: 0, width: SIDEBAR, height })
  list.setVisible(shown || Date.now() < leaving)
  for (const [root, view] of views) {
    view.setBounds({ x: 0, y: 0, width, height })
    view.setVisible(root === settings.active && !choice)
    tellFrame(view)
  }
  if (MAC && buttons === bare()) window.setWindowButtonVisibility((buttons = !buttons))
}

/** What the editor's top line has to know: it is the title bar of the window. */
function tellFrame({ webContents }) {
  // The percents of a download would redraw the whole editor.
  const offered = updater?.offer && updater.offer.status !== 'loading' ? updater.offer : null
  const frame = JSON.stringify({ sidebar: sidebarShown(), lights: lights(), list: inList, tight: isTight(), update: offered })
  if (webContents.isLoading() || webContents.tasweerFrame === frame) return
  webContents.tasweerFrame = frame
  webContents.executeJavaScript(`window.tasweerFrame = ${frame}; window.dispatchEvent(new Event('tasweer-frame'))`).catch(() => {})
}

/** The few words an editor may say to the window. */
const words = {
  // Packages that the project itself lists, after its files came from another commit.
  install: () => calls.renew({ root: settings.active }),
  update: () => calls.update(),
  claude: () => calls.claude(),
  /** Claude has finished while the person was busy with something else. */
  ready() {
    if (window.isFocused()) return
    app.dock?.bounce('informational')
    app.dock?.setBadge('•')
  },
  front: () => comeForward(),
  sidebar: () => calls.sidebar(),
  'list/enter': () => enterList(),
  'list/leave': () => enterEditor(),
  'room/on'() {
    crowded = true
    aside = isTight()
  },
  'room/off'() {
    crowded = false
    aside = false
  },
  'bare/on'() {
    views.get(settings.active).bare = true
  },
  'bare/off'() {
    views.get(settings.active).bare = false
  },
}

/** Something has been let go here out of another app. That one still has the keyboard, but the next key is meant for what has just come. */
function comeForward() {
  if (window.isFocused()) return
  app.focus({ steal: true })
  window.focus()
  views.get(settings.active)?.webContents.focus()
}

/** Brings the list into sight, with the keyboard in it. */
function enterList() {
  aside = false
  settings.sidebar = true
  saveSettings()
  inList = true
  // Out of sight it would not take the keyboard.
  layout()
  list.webContents.focus()
  update()
}

function enterEditor() {
  inList = false
  views.get(settings.active)?.webContents.focus()
  update()
}

/** On a Mac the right button leaves the keyboard where it was: a new name, asked for in its menu, would be typed somewhere else. */
function followRightButton(webContents) {
  if (!MAC) return
  webContents.on('before-mouse-event', (_, { type, button }) => {
    if (type === 'mouseDown' && button === 'right') webContents.focus()
  })
}

/** Larger pictures Claude sees no better. */
const SHOT = 1600

/** A picture of a part of the editor, which the person shows to Claude. The place is in the editor's own pixels. */
async function shoot(webContents, id, place) {
  const zoom = webContents.getZoomFactor()
  const [x, y, width, height] = place.map((n) => Math.round(n * zoom))
  const image = await webContents.capturePage({ x, y, width, height }).catch(() => null)
  const small = image && image.getSize().width > SHOT ? image.resize({ width: SHOT }) : image
  const data = small && !small.isEmpty() ? small.toJPEG(88).toString('base64') : null
  await webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('tasweer-shot', { detail: ${JSON.stringify({ id, data })} }))`).catch(() => {})
}

function closeView(root, view) {
  views.delete(root)
  window.contentView.removeChildView(view)
  view.webContents.close()
}

const isLocal = (host) => /^(localhost|.+\.localhost|127\.0\.0\.1|\[?::1\]?)$/.test(host)
const openOutside = (url) => /^(https?|mailto):/.test(url) && shell.openExternal(url)

function createView(root) {
  // Sites on localhost would otherwise share cookies and storage with each other.
  const partition = session.fromPartition(`persist:${createHash('sha1').update(root).digest('hex').slice(0, 16)}`)
  // Self-signed certificates are normal for a local server, and only for it.
  partition.setCertificateVerifyProc(({ hostname }, done) => done(isLocal(hostname) ? 0 : -3))
  partition.setPermissionRequestHandler((_, permission, done, details) => {
    if (permission !== 'media') return done(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(permission))
    // The microphone is for dictating to Claude. The site inside the editor does not get it, and nobody gets the camera.
    const editor = details.isMainFrame && /\/__tasweer\/$/.test(new URL(details.requestingUrl).pathname) && details.mediaTypes?.join() === 'audio'
    if (!editor || !MAC) return done(editor)
    systemPreferences.askForMediaAccess('microphone').then(done, () => done(false))
  })
  const view = new WebContentsView({ webPreferences: { session: partition, sandbox: true, contextIsolation: true } })
  view.setBackgroundColor(paper())
  const { webContents } = view
  webContents.setUserAgent(webContents.getUserAgent().replace(/ Electron\/\S+/, '').replace(/ \S*tasweer\S*\/\S+/i, '') + ` Tasweer/${app.getVersion()}`)
  webContents.setWindowOpenHandler(({ url }) => {
    const word = url.match(/^tasweer:\/\/(.+?)\/?$/)?.[1]
    const shot = word?.match(/^shot\/(shot-\d+)((?:\/\d+){4})$/)
    if (!word) openOutside(url)
    // Only the editor on screen: the others are loading or waiting out of sight.
    else if (root !== settings.active) return { action: 'deny' }
    else if (shot) shoot(webContents, shot[1], shot[2].slice(1).split('/').map(Number))
    else if (Object.hasOwn(words, word)) {
      words[word]()
      update()
    }
    return { action: 'deny' }
  })
  // Nothing but the editor opens here. The site in it could put a page of its own in this place.
  webContents.on('will-navigate', (event) => {
    const { url } = projects.map.get(root) ?? {}
    if (url && event.url.startsWith(new URL('__tasweer/', url).href)) return
    event.preventDefault()
    openOutside(event.url)
  })
  webContents.on('focus', () => {
    inList = false
    update()
  })
  followRightButton(webContents)
  webContents.on('did-stop-loading', () => {
    webContents.tasweerFrame = null
    tellFrame(view)
  })
  views.set(root, view)
  // Under the list.
  window.contentView.addChildView(view, 0)
  return view
}

/** Shows a project, right on its site. With an id it opens that set of edits, with "fresh" a new one. */
async function open(root, { id, fresh } = {}) {
  const project = projects.map.get(root)
  if (!project) return
  choice = null
  notice = null
  if (settings.active !== root) aside = false
  settings.active = root
  saveSettings()
  update()
  await projects.start(root)
  if (project.status !== 'running') return
  const existing = views.get(root)
  const view = existing ?? createView(root)
  if (existing && (id || fresh)) {
    // Already open: it changes the set by itself, without loading the site again.
    if (fresh || id !== project.session) await view.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('tasweer-session', { detail: ${JSON.stringify({ id })} }))`).catch(() => {})
  } else if (!existing) {
    const url = new URL('__tasweer/', project.url)
    if (settings.light) url.searchParams.set('theme', 'light')
    if (id) url.searchParams.set('session', id)
    if (fresh) url.searchParams.set('new', '')
    await view.webContents.loadURL(url.href).catch(() => {})
  }
  update()
  if (settings.active === root) view.webContents.focus()
}

/** Renames a set of edits or removes it. In an open project its editor does that, and shows it at once. */
async function changeSet(act, { root, id, name }) {
  const page = views.get(root)?.webContents
  if (page) await page.executeJavaScript(`new Promise((done) => window.dispatchEvent(new CustomEvent('tasweer-session', { detail: { ...${JSON.stringify({ act, id, name })}, done } })))`).catch(() => {})
  else await projects.changeSet(root, act, { id, name })
  projects.refresh()
}

function add(folder) {
  notice = null
  const apps = projects.add(folder)
  if (apps.length === 1) return open(apps[0])
  if (apps.length) choice = { folder, apps }
  else {
    settings.active = null
    notice = `В папке ${path.basename(folder)} ${otherIn(folder)}`
  }
  update()
}

async function checkClaude() {
  const env = await environment
  const file = find('claude', env)
  let signedIn = false
  try {
    signedIn = JSON.parse(await run(file, ['auth', 'status'], { env })).loggedIn
  } catch {} // Not installed, or a version without this command.
  claude = { installed: Boolean(file), signedIn: Boolean(signedIn), busy: false }
  update()
}

const calls = {
  async pick() {
    const { filePaths } = await dialog.showOpenDialog(window, { title: 'Папка проекта', buttonLabel: 'Открыть', properties: ['openDirectory'] })
    if (filePaths[0]) return add(filePaths[0])
  },
  add: ({ folder }) => {
    if (fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return add(folder)
  },
  /** Pictures that were let go beside the editor: wherever in the window that is, they are for Claude. */
  show({ pictures }) {
    comeForward()
    const page = views.get(settings.active)?.webContents
    if (page && !choice) {
      const list = pictures.map(({ name, type, data }) => ({ name, type, data: Buffer.from(data).toString('base64') }))
      return page.executeJavaScript(`window.dispatchEvent(new CustomEvent('tasweer-pictures', { detail: ${JSON.stringify(list)} }))`).then(() => {})
    }
    notice = 'Картинки смотрит Claude в открытом проекте. Откройте проект и перетащите картинку ещё раз, в любое место окна.'
    update()
  },
  open: ({ root, id, fresh }) => open(root, { id, fresh }),
  renameSet: (set) => changeSet('rename', set),
  removeSet: (set) => changeSet('remove', set),
  stop: ({ root }) => projects.stop(root),
  async renew({ root }) {
    await projects.stop(root)
    return calls.install({ root })
  },
  upgrade: ({ root }) => calls.install({ root, what: 'upgrade' }),
  generate: ({ root }) => calls.install({ root, what: 'generate' }),
  async install({ root, what }) {
    await projects.install(root, what)
    if (projects.map.get(root)?.status === 'running' && settings.active === root) return open(root)
  },
  cancel() {
    choice = null
    notice = null
    update()
  },
  menu: ({ root, id }) => {
    const project = projects.map.get(root)
    // The list does that itself, right in the line of the set. A menu may say that it is closed before it says what was chosen.
    if (id) return new Promise((done) => setMenu(done).popup({ window, callback: () => setTimeout(done, 200) }))
    if (project) projectMenu(project, calls).popup({ window })
  },
  reveal: ({ root }) => shell.openPath(root),
  outside: ({ root }) => projects.map.get(root)?.url && shell.openExternal(projects.map.get(root).url),
  async remove({ root }) {
    await projects.remove(root)
    if (settings.active === root) settings.active = null
    saveSettings()
    update()
  },
  sidebar() {
    if (!sidebarShown()) return enterList()
    aside = false
    settings.sidebar = false
    saveSettings()
    enterEditor()
  },
  /** A shortcut pressed in the list, but meant for the editor beside it. */
  key({ id }) {
    enterEditor()
    return views.get(settings.active)?.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('tasweer-key', { detail: ${JSON.stringify({ id: String(id) })} }))`).catch(() => {})
  },
  theme() {
    settings.light = !settings.light
    nativeTheme.themeSource = settings.light ? 'light' : 'dark'
    for (const view of views.values()) view.webContents.executeJavaScript(`document.documentElement.classList.toggle('light', ${settings.light})`)
    saveSettings()
    update()
  },
  async update() {
    const { status } = updater?.offer ?? {}
    if (status === 'loading') return
    if (status === 'move') return app.moveToApplicationsFolder()
    if (status !== 'ready') return shell.openExternal(RELEASES)
    // Edits are saved as they are made. Only Claude would be cut short.
    if (projects.list().some((p) => p.own && p.sessions.some((s) => s.working))) {
      const { response } = await dialog.showMessageBox(window, { message: 'Claude ещё работает над задачей', detail: 'После перезапуска её придётся запустить снова. Правки сохранятся.', buttons: ['Подождать', 'Обновить сейчас'], defaultId: 0, cancelId: 0 })
      if (response !== 1) return
    }
    updater.swap()
    app.quit()
  },
  about: () => appMenu({ claude, light: settings.light, version: app.getVersion() }, menuActions).popup({ window }),
  node: () => shell.openExternal('https://nodejs.org/'),
  flutter: () => shell.openExternal('https://docs.flutter.dev/install'),
  async claude() {
    if (claude && !claude.installed) return shell.openExternal('https://code.claude.com/docs/en/setup')
    if (claude?.busy) return
    const env = await environment
    claude = { ...claude, busy: true }
    update()
    // Opens the sign-in page in the browser and ends when that is done.
    const child = spawn(find('claude', env), ['auth', 'login'], { env, stdio: ['ignore', 'ignore', 'ignore'] })
    app.once('will-quit', () => child.kill())
    child.on('error', checkClaude)
    child.on('exit', checkClaude)
  },
}

/** Is the keyboard in a text, on the page or on the site in it? One that has been given already does not count, as in packages/editor/src/screens/EditorScreen.tsx. */
const TYPING = `(() => {
  let at = document.activeElement
  while (at?.contentDocument) at = at.contentDocument.activeElement
  return Boolean(at?.isContentEditable || at?.matches('input:not([data-given]), textarea:not([data-given])'))
})()`

/** What the menu needs of the open project. */
const menuActions = {
  ...calls,
  /** «Отменить» and «Повторить» are about the text that is being typed, and with no such text about the edits. */
  async back(id) {
    const page = pages.getFocusedWebContents()
    if (await page?.executeJavaScript(TYPING).catch(() => false)) page[id]()
    else calls.key({ id })
  },
  sidebar() {
    // The editor has to bring back its own panels too.
    if (bare()) return calls.key({ id: 'list' })
    if (!sidebarShown()) views.get(settings.active)?.webContents.executeJavaScript("window.dispatchEvent(new Event('tasweer-list'))").catch(() => {})
    calls.sidebar()
  },
  opened: () => projects.map.get(settings.active)?.status === 'running',
  newSession: () => (settings.active ? open(settings.active, { fresh: true }) : calls.pick()),
  reload: () => (views.get(settings.active)?.webContents ?? window.webContents).reload(),
  async checkUpdates() {
    if (!updater) return shell.openExternal(RELEASES)
    const found = await updater.check()
    if (found === 'offered') return
    const message = found === 'latest' ? 'У вас последняя версия' : 'Не получилось проверить обновления'
    dialog.showMessageBox(window, { message, detail: found === 'latest' ? `Tasweer ${app.getVersion()}` : 'Проверьте соединение и попробуйте ещё раз.', buttons: ['Понятно'] })
  },
  devTools: () => (views.get(settings.active)?.webContents ?? window.webContents).toggleDevTools(),
}

function createWindow() {
  const webPreferences = { preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)), sandbox: true, contextIsolation: true }
  window = new BrowserWindow({
    ...settings.bounds,
    minWidth: 960,
    minHeight: 600,
    title: 'Tasweer',
    backgroundColor: paper(),
    // The glass under the list.
    ...(MAC && { vibrancy: 'sidebar', visualEffectState: 'followWindow' }),
    titleBarStyle: MAC ? 'hidden' : 'default',
    trafficLightPosition: { x: 16, y: 15 },
    webPreferences,
  })
  list = new WebContentsView({ webPreferences })
  // Where the list has already gone, the editor shows through.
  list.setBackgroundColor('#00000000')
  window.contentView.addChildView(list)
  for (const [part, { webContents }] of [['window', window], ['list', list]]) {
    const page = new URL(PAGE)
    page.searchParams.set('part', part)
    if (settings.light) page.searchParams.set('theme', 'light')
    webContents.loadURL(page.href)
    webContents.on('focus', () => {
      inList = true
      update()
    })
    followRightButton(webContents)
    // The window's own pages never leave: a folder dropped beside the target would replace them.
    webContents.on('will-navigate', (event) => event.preventDefault())
    webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  }
  window.webContents.once('did-finish-load', () => updater?.started())
  layout()
  wasTight = isTight()
  window.on('resize', () => {
    // A window that has grown narrow has no room for both any more, and one that has grown wide has it again.
    if (wasTight !== isTight()) {
      wasTight = !wasTight
      aside = wasTight && crowded
      update()
    }
    layout()
  })
  for (const name of ['enter-full-screen', 'leave-full-screen']) window.on(name, update)
  window.on('focus', () => {
    app.dock?.setBadge('')
    projects.refresh()
    views.get(settings.active)?.webContents.executeJavaScript("window.dispatchEvent(new Event('tasweer-back'))").catch(() => {})
    // Asking starts Claude Code, so it stops once the answer is yes.
    if (!claude?.busy && !claude?.signedIn) checkClaude()
  })
  window.on('close', (event) => {
    settings.bounds = window.getNormalBounds()
    saveSettings()
    if (quitting) return
    event.preventDefault()
    // As usual on a Mac, a closed window waits in the Dock.
    if (MAC) window.hide()
    else app.quit()
  })
}

/** What other processes write: the servers of the projects keep their sessions and the shortcuts in files. */
function refresh() {
  projects.refresh()
  const now = readKeys()
  if (JSON.stringify(now) === JSON.stringify(keys)) return
  keys = now
  for (const { webContents } of views.values()) webContents.executeJavaScript("window.dispatchEvent(new Event('tasweer-keys'))").catch(() => {})
  update()
}

const only = (handler) => (event, ...args) => {
  // Pages of the sites never get here: they have no preload. This is a second lock.
  if (event.sender !== window.webContents && event.sender !== list.webContents) throw new Error('Forbidden')
  return handler(...args)
}
ipcMain.handle('state', only(state))
ipcMain.handle('call', only((name, body = {}) => (Object.hasOwn(calls, name) ? Promise.resolve(calls[name](body)).then((answer) => (typeof answer === 'string' ? answer : null)) : null)))

let dropped = null
app.on('open-file', (event, folder) => {
  event.preventDefault()
  if (window) calls.add({ folder })
  else dropped = folder
})
const show = () => {
  if (!window || window.isDestroyed()) return
  if (window.isMinimized()) window.restore()
  window.show()
}
app.on('second-instance', show)
app.on('activate', show)
app.on('before-quit', (event) => {
  if (quitting) return
  quitting = true
  event.preventDefault()
  // Not from inside this event: quitting that begins before the first attempt has been called off gets lost.
  projects.stopAll().finally(() => setImmediate(() => app.quit()))
  // Whatever holds the app, an update waits for it to go. Everything is saved by now.
  setTimeout(() => app.exit(), 6000)
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.quit())

// Electron gets ready only after this module has been read to the end, so it cannot be awaited here.
app.whenReady().then(() => {
  nativeTheme.themeSource = settings.light ? 'light' : 'dark'
  protocol.handle('tasweer', ({ url }) => {
    const file = path.join(UI, path.normalize(decodeURIComponent(new URL(url).pathname)))
    return file.startsWith(UI + path.sep) ? net.fetch(pathToFileURL(file).href) : new Response(null, { status: 404 })
  })
  buildMenu(menuActions)
  createWindow()
  // The app outlives its window for a moment, and an error in that moment would keep it from quitting.
  setInterval(() => !window.isDestroyed() && window.isVisible() && refresh(), 1500)
  checkClaude()
  if (updater) {
    let asked = 0
    const check = () => {
      asked = Date.now()
      updater.check()
    }
    setTimeout(check, 5000)
    setInterval(check, 30 * MINUTE)
    // Whoever comes back to the window for the new version finds it there.
    app.on('browser-window-focus', () => asked && Date.now() - asked > 5 * MINUTE && check())
  }
  if (dropped) calls.add({ folder: dropped })
  else if (settings.active) open(settings.active)
})
