import { useEffect, type RefObject } from 'react'

/** The address a frame shows, or null when that is not a page of the site: nothing yet, another site, or the browser's own page about an error. */
export function addressIn(frame: HTMLIFrameElement): string | null {
  try {
    const { href, pathname, search } = frame.contentWindow!.location
    return href === 'about:blank' ? null : pathname + search
  } catch {
    return null
  }
}

/** Told to the window when the server is there again. */
export const RETURNED = 'tasweer-returned'
/** While the server was away, the browser may have put a page of its own into a frame. That one never loads anything again by itself. */
export function useReturn(frame: RefObject<HTMLIFrameElement | null>, address: () => string) {
  useEffect(() => {
    const again = () => void (frame.current && !addressIn(frame.current) && frame.current.contentWindow!.location.replace(address()))
    window.addEventListener(RETURNED, again)
    return () => window.removeEventListener(RETURNED, again)
  }, [])
}

/** An anchor is another place on the same page. */
export const pageOf = (path: string) => path.replace(/#.*/, '')
