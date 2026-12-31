// The page of the editor that is drawn by the Svelte of the project: components on their own.
import { shownIn } from './stage.js'

/** Source of a component that shows others side by side. `store` is how the editor tells it which. */
const stage = (components, wraps, isGuarded) => `<script module>
${components.map((c, i) => `import * as m${i} from ${c.from}`).join('\n')}
${wraps.map((from, i) => `import Wrap${i} from ${from}`).join('\n')}
const components = {
${components.map((c, i) => `  ${JSON.stringify(c.key)}: m${i}.default,`).join('\n')}
}
const caption = 'font: 12px/16px system-ui; opacity: 0.65'
// The editor writes a class as React does.
const given = ({ className, ...rest }) => ({ ...rest, ...(className && { class: className }) })
</script>
<script>
let { store } = $props()
let spec = $state.raw(store.spec ?? { sections: [] })
store.render = (next) => void (spec = store.spec = next)
$effect(() => void (store.ready = true))
</script>
<div data-scroll class="bg-background" style="position: fixed; inset: 0; z-index: 2147483647; overflow: auto; text-align: start; background-color: var(--color-background, Canvas)">
${wraps.map((_, i) => `<Wrap${i}>`).join('')}
<div style="padding: 32px; display: grid; gap: 32px">
{#each spec.sections as section (section.title)}
<section>
{#if section.title}<div style="{caption}; font-weight: 600; padding: 0 12px 4px">{section.title}</div>{/if}
<div style="display: flex; flex-wrap: wrap; align-items: end; gap: 4px">
{#each section.cells as cell (cell.id)}
{@const Component = components[cell.component]}
{#if Component}
<div data-cell={cell.id} style="display: grid; gap: 8px; justify-items: start; padding: 12px; border-radius: 6px">
{#key JSON.stringify(cell.props)}
${isGuarded ? '<svelte:boundary>' : ''}
{#if cell.children === null}<Component {...given(cell.props)} />{:else}<Component {...given(cell.props)}>{#if cell.icon}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" /></svg>{:else}{cell.children}{/if}</Component>{/if}
${isGuarded ? '{#snippet failed()}<span style={caption}>Не показать без данных</span>{/snippet}</svelte:boundary>' : ''}
{/key}
{#if cell.label}<span style={caption}>{cell.label}</span>{/if}
</div>
{/if}
{/each}
</div>
</section>
{/each}
</div>
${wraps.map((_, i) => `</Wrap${wraps.length - 1 - i}>`).join('')}
</div>
`

/**
 * Source of the page with system components. The app itself may be on it too, for the sake of its styles.
 * @param {{ css: string, wrap?: string[], fileAt?(file: string): string, compile(code: string): string, isGuarded: boolean }} how `compile` makes a module for the browser of a component,
 *   and with `isGuarded` one that breaks leaves the others as they are
 */
export function stageOfSvelte(model, { css, wrap = [], fileAt = (file) => `/${file}`, compile, isGuarded }) {
  const at = (file) => JSON.stringify(fileAt(file))
  const components = shownIn(model).map((c) => ({ key: c.key, from: at(c.file) }))
  const code = compile(stage(components, wrap.map((one) => at(one.split('#')[0])), isGuarded))
  const [exported, made, name] = code.match(/\bexport default (function )?(\w+)/)
  return `
${css.endsWith('.css') ? `import ${JSON.stringify(css)}` : ''}
import { mount, unmount } from 'svelte'
${code.replace(exported, made ? `function ${name}` : `const TasweerMade = ${name}`)}
const store = (window.tasweerStage ??= {})
if (store.shown) unmount(store.shown)
store.box ??= document.getElementById('stage') ?? document.body.appendChild(document.createElement('div'))
store.shown = mount(${name}, { target: store.box, props: { store } })
import.meta.hot?.accept()
`
}
