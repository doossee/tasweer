// A picture of the page as it is on screen, for Claude. Only the app's window can take one: it gets
// the place on screen in an address that never opens, and answers with an event.
import { CAPTURING } from "@/lib/desktop"

let count = 0

const ask = (rect: DOMRect) =>
  new Promise<string | null>((resolve) => {
    const id = `shot-${++count}`
    const done = (data: string | null) => {
      clearTimeout(timer)
      window.removeEventListener(CAPTURING, onShot)
      resolve(data)
    }
    const onShot = (e: Event) => {
      const { detail } = e as CustomEvent<{ id: string; data: string | null }>
      if (detail.id === id) done(detail.data)
    }
    const timer = setTimeout(done, 3000, null)
    window.addEventListener(CAPTURING, onShot)
    window.open(`tasweer://shot/${id}/${[rect.x, rect.y, rect.width, rect.height].map(Math.round).join("/")}`)
  })

/** The screen of the device of this width, with the selected element outlined and nothing of the editor over it. */
export async function shootPage(canvas: HTMLElement, width: number): Promise<File | null> {
  // The frame may be brought closer, and what holds it shows only a part of it.
  const frame = canvas.querySelector(`iframe[data-device="${width}"]`)?.parentElement
  if (!frame) return null
  document.documentElement.toggleAttribute("data-shooting", true)
  try {
    // Two frames: the first one draws the page without what has just been hidden.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    const [at, room] = [frame.getBoundingClientRect(), canvas.getBoundingClientRect()]
    const x = Math.max(at.left, room.left)
    const y = Math.max(at.top, room.top)
    const data = await ask(new DOMRect(x, y, Math.min(at.right, room.right) - x, Math.min(at.bottom, room.bottom) - y))
    if (!data) return null
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    return new File([bytes], "Снимок страницы.jpg", { type: "image/jpeg" })
  } finally {
    document.documentElement.toggleAttribute("data-shooting", false)
  }
}
