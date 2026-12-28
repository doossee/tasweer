// The editor's own way to name its files, for tests that run without its build.
import { registerHooks } from 'node:module'

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('@/') ? new URL(`../src/${name.slice(2)}.ts`, import.meta.url).href : /^\.\/\w+$/.test(name) && context.parentURL?.endsWith('.ts') ? `${name}.ts` : name, context),
})
