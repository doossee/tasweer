// The editor's own way to name its files, and what its build puts into them, for tests that run without the build.
import { registerHooks } from 'node:module'

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('@/') ? new URL(`../src/${name.slice(2)}.ts`, import.meta.url).href : /^\.\/\w+$/.test(name) && context.parentURL?.endsWith('.ts') ? `${name}.ts` : name, context),
  load(url, context, next) {
    const file = next(url, context)
    return url.includes('/editor/src/') ? { ...file, source: String(file.source).replaceAll('import.meta.env', '({ DEV: false })') } : file
  },
})
