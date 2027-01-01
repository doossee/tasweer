// Pictures of an app on React Native: files that the code asks for, shown by a tag of a library that has to be told how large they are.
import { posix } from 'node:path'
import { asked } from '../packages.js'
import { calledThere, isPhoto } from './tags.js'

const [OWN, EXPO] = ['react-native', 'expo-image']
const sourceOf = (mod, tag) => (calledThere(mod, tag).from?.source === EXPO ? EXPO : OWN)
/** The narrowest phones are so wide. What fits there fits everywhere. */
const NARROW = 320
/** From here on a picture is as wide as any page of an app. */
const WIDE = 1000
/** A size for one that does not say any. */
const UNKNOWN = 200

/** Where Metro gives out the pictures of an app. */
export const ASSETS = '/assets/'
/** Metro has the place of a picture behind a question mark, `/assets/?unstable_path=./assets/images/logo.png`, and we have it in the path. */
export function plainAddress(address) {
  const { pathname, searchParams } = new URL(address, 'http://localhost')
  const at = pathname === ASSETS && searchParams.get('unstable_path')
  return at ? ASSETS + encodeURI(posix.normalize(at)) : address
}
/** `logo@2x.png` is what a sharper screen gets in the place of `logo.png`, and the code speaks only of that one. */
export const unscaled = (file) => file.replace(/@\d+(\.\d+)?x(?=\.\w+$)/, '')
/** `{ uri: 'https://…' }`: a picture from elsewhere. @returns {object | null} the code of its address */
export const uriIn = (node) => (node?.type === 'ObjectExpression' && node.properties.find((p) => p.type === 'ObjectProperty' && !p.computed && (p.key.name ?? p.key.value) === 'uri')?.value) || null

/** How many tags of an app show pictures by each of the two. */
function usesOf(project) {
  const uses = { [OWN]: 0, [EXPO]: 0 }
  for (const mod of project.scan().mods.values()) for (const { tag } of mod.elements.values()) if (isPhoto(mod, tag)) uses[sourceOf(mod, tag)]++
  return uses
}
/** Whether an SVG is seen on a phone where a picture stands. Of one in the data of an app, and of one that goes into a component, it is not known who shows it. */
export function drawsVectors(project, mod, element) {
  const source = element && calledThere(mod, element.tag).from?.source
  return source === EXPO || !(/^(@d11\/)?react-native(-|$)/.test(source) || usesOf(project)[OWN])
}
/** What the app shows pictures with: the `Image` that it uses the most, and otherwise the one that it has. Only that of Expo draws an SVG on a phone. @returns {{ component: string, importPath: string, draws: boolean }} */
export function imageTag(project, isVector) {
  const uses = usesOf(project)
  const has = EXPO in asked(project.root)
  const importPath = (isVector && has) || uses[EXPO] > uses[OWN] || (!uses[OWN] && has) ? EXPO : OWN
  return { component: 'Image', importPath, other: 'Picture', draws: importPath === EXPO }
}

const shared = (a, b) => (b ? shared(b, a % b) : a)
/** Its shape the way a person would write it: `4 / 3`, or a number where that says nothing. */
function shapeOf(width, height) {
  const by = shared(width, height)
  const [across, down] = [width / by, height / by]
  return Math.max(across, down) < 100 ? (down === 1 ? String(across) : `${across} / ${down}`) : String(Number((width / height).toFixed(3)))
}
/**
 * The style of a new picture. One that is wider than a phone takes the whole width of its place, and no more than it has itself.
 * @param {{ room?: number, side?: number }} look how wide it may be in a row of blocks, and how high that row is
 */
export function sizeStyle([w, h], { room, side }, quote) {
  const [width, height] = w > 0 && h > 0 ? [w, h].map(Math.round) : [UNKNOWN, UNKNOWN]
  if (room === undefined && width > NARROW) return `{ width: ${quote}100%${quote}, ${width < WIDE ? `maxWidth: ${width}, ` : ''}aspectRatio: ${shapeOf(width, height)} }`
  const scale = Math.min(1, (room ?? width) / width, (side ?? height) / height)
  return `{ width: ${Math.round(width * scale)}, height: ${Math.round(height * scale)} }`
}
