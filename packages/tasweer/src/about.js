// The name, the icon and the words that a site goes by outside of its own pages: what they are now, with the files behind
// them, and what becomes of them when the person gives others.
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { EditError } from './errors.js'
import { plainSite, readHead, routesOf, siteOf, spokenSite } from './head.js'
import { Images } from './images.js'

const newId = () => randomBytes(4).toString('hex')
/** Browsers ask for this one when the page names none. */
const USUAL = '/favicon.ico'
/** Names and icons that a new project comes with, and nobody has meant them. */
const [NAMES, ICONS] = [/^(vite( \+ .*| app)?|(react|vue|svelte) app|document|untitled)$/i, /^\/(vite|react|logo192)\.(svg|png)$/]
/** Vite gives its own mark the name that everybody gives to theirs, so it goes by the way it is drawn. */
const MARK = 'M25.946 44.938c'

/** Where the site is going to be, if anything in the project tells. */
function siteIn(project, said) {
  const { shared } = project
  const jsonOf = (file) => {
    try {
      return JSON.parse(project.disk(file) || '{}')
    } catch {
      return {} // Somebody may be in the middle of changing it.
    }
  }
  const told = said ?? jsonOf('package.json').homepage ?? (shared && (project.disk(`${shared}/CNAME`).trim() || project.disk(`${shared}/robots.txt`).match(/^sitemap:\s*(\S+)/im)?.[1]))
  return typeof told === 'string' && told ? plainSite(told, project.base) : null
}

/** The address of a picture as it goes after that of the site. In the code of some sites it counts from there, and begins with no sign. */
const routeOf = (images, file) => images.addressOf(file).replace(/^(?!\/|[a-z]+:)/i, '/')

/**
 * What the site says of itself. Null for one that has no page of its own to say it on.
 * @param {import('./project.js').Project} project
 * @returns {null | ReturnType<typeof readHead> & { icon: Shown | null, image: (Shown & { whole: boolean }) | null, site: string | null, spare: string[] }} `whole`: the address of the picture
 *   tells where the site is, so that a message finds it. `spare` are those that are left from the beginning
 * @typedef {{ address: string, file: string | null, version?: string, bytes?: number }} Shown `file` is null for one from elsewhere
 */
export function aboutOf(project) {
  const html = project.text(project.head)
  if (!html) return null
  const images = new Images(project)
  const { icon, image, site, ...said } = readHead(html)
  const shown = (address, routes) => {
    const file = routes.map((route) => images.fileAt(route.replace(/^%BASE_URL%\/?/, '/'))).find(Boolean) ?? null
    return { address, file, ...(file && images.about(file)) }
  }
  const tab = icon ?? (images.fileAt(USUAL) && USUAL)
  const link = image && shown(image, [image, ...routesOf(image)])
  const at = (link?.file && images.isShared(link.file) ? siteOf(image, routeOf(images, link.file)) : null) ?? siteIn(project, site)
  const own = tab && shown(tab, [tab])
  const isMark = own && (ICONS.test(tab) || (/\.svg$/i.test(own.file ?? '') && project.bytes(own.file).includes(MARK)))
  const spare = [NAMES.test(said.title) && 'title', isMark && 'icon'].filter(Boolean)
  return { ...said, spare, icon: own, image: link && { ...link, whole: /^https?:/i.test(image) }, site: at && spokenSite(at) }
}

/**
 * Another name, icon, description or picture of the site. Changing the same one again goes on with the same edit.
 * @param {import('./project.js').Project} project
 * @param {{ type: 'head', name: string, value?: string, photo?: { kept: string, file?: string } | null, touch?: string, site?: string }} input
 *   `photo` is for the icon and for a link, null to have none there, and `touch` the same icon for a phone. `site` is the address of the site, as the person writes it
 */
export async function stageAbout(project, { type, name, value = '', photo, touch, site }) {
  project.writable(project.head)
  const before = project.edits
  const at = before.findLastIndex((e) => e.type === type && e.name === name)
  // What has been written over it since stands on it.
  const last = at >= 0 && !before.slice(at).some((e) => e.file === project.head && e.type === 'patch') ? before[at] : null
  const now = aboutOf(project)
  if (!now) throw new EditError('У этого сайта нет файла index.html.')
  const pair = last?.pair ?? newId()
  const images = new Images(project)
  /** Its address says everything there is to say of a picture here, so it has to lie where the site gives files out as they are. */
  const bring = async (kept, given, chosen) => {
    const folder = project.sharedFor(path.extname(kept ?? '').slice(1))
    if (!folder) throw new EditError('У сайта нет папки public, где лежат такие картинки. Попросите об этом Claude в чате.')
    const { file, fresh } = await images.place({ kept, name: given + path.extname(kept ?? ''), file: chosen }, { from: project.head, folder, only: 'address' })
    if (fresh) project.bring({ file, kept, pair })
    return file
  }
  const edit = { type, uid: last?.uid ?? newId(), rev: '', pair, file: project.head, name, ...(last && { v: (last.v ?? 0) + 1 }) }
  const isPicture = name === 'icon' || name === 'image'
  try {
    // With another picture the one that has come for it before goes.
    project.edits = before.filter((e) => e !== last && !(photo !== undefined && e.type === 'asset' && e.pair === pair))
    if (name === 'icon') Object.assign(edit, { value: images.addressOf(await bring(photo.kept, 'favicon', photo.file)), was: now.icon?.address ?? '', ...(touch && { touch: images.addressOf(await bring(touch, 'apple-touch-icon')) }) })
    else if (name === 'image') {
      const { image } = now
      const own = image?.file && images.isShared(image.file) ? routeOf(images, image.file) : (image?.address ?? '')
      const address = site === undefined ? now.site : site.trim() && plainSite(site, project.base)
      if (address === null && site !== undefined) throw new EditError('Это не похоже на адрес сайта. Он выглядит так: https://example.uz')
      const known = image?.whole && own !== image.address ? image.address.slice(0, -own.length) : ''
      const value = photo ? routeOf(images, await bring(photo.kept, 'og-image', photo.file)) : photo === null ? '' : own
      // One from another site has an address of its own.
      Object.assign(edit, { value, site: (value.startsWith('/') && address && plainSite(address, project.base)) || '', was: own, wasSite: known })
    } else Object.assign(edit, { value: value.replace(/\s+/g, ' ').trim(), was: (name.startsWith('link') ? now.link[name.slice(4).toLowerCase()] : now[name]) ?? '' })
    if (last) Object.assign(edit, { was: last.was, ...(last.wasSite !== undefined && { wasSite: last.wasSite }) })
    const isSame = edit.value === edit.was && (edit.site ?? '') === (edit.wasSite ?? '')
    const rest = project.edits
    const place = last ? before.slice(0, at).filter((e) => rest.includes(e)).length : rest.length
    project.edits = isSame ? rest : rest.toSpliced(place, 0, edit)
    if (!isSame && project.stale().has(edit)) throw new EditError('Файл index.html изменился. Обновите страницу редактора.')
    return { files: [project.head, ...(isPicture ? [...before, ...project.edits].filter((e) => e.type === 'asset' && e.pair === pair).map((e) => e.file) : [])], select: null }
  } catch (error) {
    project.edits = before
    throw error
  }
}
