// Tailwind looks for classes in the files of an app. Those that only the drafts have so far lie in a file beside it, and whoever makes the styles is shown that one too:
// Expo itself, NativeWind and Uniwind each do that in a way of their own, and all of them ask Tailwind.
import Module from 'node:module'
import path from 'node:path'

/** Tailwind 4: what goes through the files. */
export const withSource = (oxide, file) =>
  Object.create(oxide, {
    Scanner: {
      enumerable: true,
      value: function Scanner(how) {
        return new oxide.Scanner({ ...how, sources: [...(how?.sources ?? []), { base: path.dirname(file), pattern: path.basename(file), negated: false }] })
      },
    },
  })
/** Tailwind 3: its settings say which files there are. */
export const withContent = (loader, file) =>
  Object.create(loader, {
    loadConfig: {
      enumerable: true,
      value(...given) {
        const config = loader.loadConfig(...given)
        const content = Array.isArray(config.content) ? { files: config.content } : config.content
        return content?.files ? { ...config, content: { ...content, files: [...content.files, file] } } : config
      },
    },
  })

const { classFile } = JSON.parse(process.env.TASWEER_SITE ?? '{}')
if (classFile) {
  const { _load } = Module
  const known = new WeakMap()
  const once = (made, make) => known.get(made) ?? known.set(made, make(made, classFile)).get(made)
  Module._load = function (name, ...rest) {
    const made = _load.call(this, name, ...rest)
    if (name === '@tailwindcss/oxide') return once(made, withSource)
    return /(^|\/)lib\/load-config$/.test(name) && typeof made.loadConfig === 'function' ? once(made, withContent) : made
  }
}
