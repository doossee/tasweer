// What a page of Astro remembers of how it was made, so that it can be made anew from there. This stands in the page as text, before the scripts
// of the site, so neither function may use anything from this file.

/**
 * Goes into the head. Some components come later than their page: a script stands there and asks for them, and before it what is shown until then.
 * Astro takes that away up to the next comment, and one of our marks may be that comment: so the rest goes here. Whatever comes is kept the way it was then.
 */
export function pageLater() {
  const came = new Map()
  const plain = document.implementation.createHTMLDocument('')
  const isAsker = (node) => node?.nodeType === 1 && node.hasAttribute('data-island-id')
  const isComment = (node) => node?.nodeType === 8
  const isMark = (node) => isComment(node) && /^\/?tsv\b/.test(node.data)
  const isOurs = (node) => node.nodeType === 1 && node.hasAttribute('data-tasweer')

  /** What stands in each node now. */
  const childrenIn = (root, all = new Map()) => {
    const own = [...root.childNodes].filter((one) => !isOurs(one))
    all.set(root, own)
    own.forEach((one) => childrenIn(one, all))
    return all
  }
  /** Takes away what is shown until then, up to the next comment that is not ours. `open` components have lost their last mark already. */
  const clear = (parent, next, open = 0) => {
    for (let [one, isLeft] = [next ? next.previousSibling : parent.lastChild, true]; one && isLeft; ) {
      const before = one.previousSibling
      isLeft = !isComment(one) || isMark(one)
      if (isMark(one)) open += one.data[0] === '/' ? 1 : -1
      one.remove()
      one = before
    }
    // Those that begin before that comment need one.
    for (; open > 0; open--) parent.insertBefore(document.createComment('/tsv'), next)
  }
  const take = (records) => {
    let [nodes, last] = [[], null]
    for (const { target, addedNodes, removedNodes, nextSibling } of records) {
      const [gone = null] = removedNodes
      if (addedNodes.length && isAsker(nextSibling)) nodes = [...addedNodes]
      else if (!isAsker(gone)) last = gone
      else {
        if (isMark(last)) clear(target, nodes[0] ?? nextSibling, 1)
        const all = new Map()
        nodes.forEach((one) => childrenIn(one, all))
        came.set(gone.getAttribute('data-island-id'), { nodes, copies: nodes.map((one) => plain.importNode(one, true)), all })
        nodes = []
        last = null
      }
    }
  }
  const watch = new MutationObserver(take)
  const look = () => take(watch.takeRecords())
  const follow = () => watch.observe(document, { childList: true, subtree: true })
  follow()
  const isNeeded = () => {
    look()
    document.querySelector('script[data-island-id]') ? follow() : watch.disconnect()
  }
  for (const event of ['DOMContentLoaded', 'astro:after-swap']) document.addEventListener(event, isNeeded)
  window.tasweerLater = { came, clear, look, skip: () => void watch.takeRecords(), childrenIn }
}

/** Goes to the end, before any script that waits for that. `number` is the one that the text of this page is kept under. */
export function pageMade(number) {
  document.currentScript.remove()
  window.tasweerMade = { number, all: window.tasweerLater.childrenIn(document), url: location.href }
}
