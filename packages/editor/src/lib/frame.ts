/** The address a frame shows, or null when that is not a page of the site: nothing yet, another site, or the browser's own page about an error. */
export function addressIn(frame: HTMLIFrameElement): string | null {
  try {
    const { href, pathname, search } = frame.contentWindow!.location
    return href === 'about:blank' ? null : pathname + search
  } catch {
    return null
  }
}

/** An anchor is another place on the same page. */
export const pageOf = (path: string) => path.replace(/#.*/, '')
