// A picture that has been dragged here out of a browser. All that comes with it is its address, so it is fetched from there.
import path from 'node:path'
import { kindOf, LIMIT, speaks, stemOf, typeOf } from './assets.js'
import { EditError } from './errors.js'

const PATIENCE = 20_000
const CLOSED = 'Сайт не отдал эту картинку. Сохраните её на компьютер и перетащите файл.'
const NO_PICTURE = 'Это ссылка на страницу, а не картинка. Перетащите саму картинку.'

/** The names that its address gives it. A site that makes pictures smaller on the way tells there which one is meant: `/image?url=/photos/hero.jpg`. */
function namesIn({ pathname, searchParams }) {
  const plain = (text) => {
    try {
      return decodeURIComponent(text)
    } catch {
      return text
    }
  }
  return [pathname, ...[...searchParams.values()].filter((value) => /[/.]/.test(value))].map((text) => path.posix.basename(plain(text).replace(/[?#].*$/, '')))
}

/** All that comes, unless that is too much. */
async function bytesOf(answer) {
  const parts = []
  let size = 0
  for await (const part of answer.body ?? []) {
    size += part.length
    if (size > LIMIT) throw new EditError('Картинка больше 40 МБ. Для сайта это слишком много, найдите её поменьше.')
    parts.push(part)
  }
  return Buffer.concat(parts)
}

async function download(address, { alt, agent }) {
  const url = URL.canParse(address) ? new URL(address) : null
  if (!/^https?:$/.test(url?.protocol ?? '')) throw new EditError(CLOSED)
  const headers = { accept: 'image/avif,image/webp,image/*,*/*;q=0.8', ...(agent && { 'user-agent': agent }) }
  const signal = AbortSignal.timeout(PATIENCE)
  const closed = (error) => {
    throw error instanceof EditError ? error : new EditError(CLOSED)
  }
  const answer = await fetch(url, { headers, signal }).catch(closed)
  if (!answer.ok) throw new EditError(CLOSED)
  const bytes = await bytesOf(answer).catch(closed)
  const [kind, alien] = kindOf(bytes)
  if (!kind && !alien) throw new EditError(/html/.test(answer.headers.get('content-type') ?? '') ? NO_PICTURE : CLOSED)
  const said = [...namesIn(url).map(stemOf), alt].find((stem) => stem && speaks(stem)) ?? 'картинка'
  const name = `${said.replace(/[/\\]/g, ' ')}.${kind ?? alien.toLowerCase()}`
  return { name, type: typeOf(name) ?? `image/${alien.toLowerCase()}`, data: bytes.toString('base64') }
}

/**
 * The picture at the first of these addresses that gives one.
 * @param {{ urls: string[], alt?: string, agent?: string }} asked `alt` is what the page says of it, and `agent` the browser that it is fetched for
 * @returns {Promise<{ name: string, type: string, data: string }>}
 */
export async function pictureFrom({ urls, ...about }) {
  let failed = new EditError(CLOSED)
  for (const [i, url] of urls.entries()) {
    try {
      return await download(url, about)
    } catch (error) {
      if (!(error instanceof EditError)) throw error
      if (!i) failed = error
    }
  }
  throw failed
}
