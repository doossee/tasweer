// Apps on React Native that nobody has thought up: their code is put together at random, of all the ways to say how a block looks. The same number gives the same app every time.
const SAYS = {
  padding: [4, 8, 12], paddingHorizontal: [5, 10], paddingVertical: [6], paddingLeft: [3, 14], paddingTop: [2], margin: [4, 6], marginTop: [5], marginVertical: [7],
  borderRadius: [6, 9], borderTopLeftRadius: [3], borderWidth: [1, 2], borderLeftWidth: [4], backgroundColor: ["'gold'", "'#eeeeee'"], opacity: [0.5, 0.9],
  width: [50, "'50%'"], gap: [8], rowGap: [5], fontSize: [12, 20], lineHeight: [24, 30], color: ["'red'", "'#123456'"],
}
const TAGS = ['View', 'View', 'Text', 'Text', 'Pressable']
/** The styles that components have for themselves, and those that whoever uses them has: the same one seldom stands in both. The last of them comes from another file. */
const [WITHIN, AROUND] = [['card', 'title', 'row', 'quiet'], ['note', 'loud', 'wide', 'strong']]

/**
 * @param {number} seed
 * @returns {Record<string, string>} the files of an app, where "App.tsx" is the page
 */
export function appBy(seed) {
  let at = seed * 7919 + 17
  const random = () => (at = (at * 1103515245 + 12345) % 2147483648) / 2147483648
  const pick = (...all) => all[Math.floor(random() * all.length)]
  const chance = (part) => random() < part
  const some = (least, more, make) => Array.from({ length: least + Math.floor(random() * more) }, make)

  const object = () => {
    const says = some(1, 3, () => {
      const [name, values] = pick(...Object.entries(SAYS))
      return [name, chance(0.1) ? `isBig ? ${pick(...values)} : ${pick(...values)}` : name.startsWith('padding') && chance(0.15) ? `Space.${pick('one', 'two')}` : pick(...values)]
    })
    return `{ ${[...new Map(says)].map(([name, value]) => `${name}: ${value}`).join(', ')} }`
  }
  const entry = (names) => (chance(0.2) ? `shared.${names[3]}` : `styles.${pick(...names.slice(0, 3))}`)
  const one = (names) => {
    const its = () => entry(names)
    return pick(its, its, its, object, () => `isOn && ${its()}`, () => `isOn ? ${its()} : ${its()}`, () => `isBig && ${object()}`, () => `[${its()}, ${object()}]`)()
  }
  /** What stands in `style=…`. Nobody puts on the same one twice. */
  const styles = (names) => {
    for (;;) {
      const all = some(1, 2, () => one(names))
      const named = all.join().match(/(styles|shared)\.\w+/g) ?? []
      if (new Set(named).size === named.length) return all.join(', ')
    }
  }
  const dress = (names, prop = 'style') => { const all = styles(names); return ` ${prop}={${/^(\[|is\w+ &&)|, (?![^{]*\})/.test(all) || chance(0.5) ? `[${all}]` : all}}` }
  /** The same where a component puts on what it is given as well, `style`. */
  const given = () => pick(`[${styles(WITHIN)}, style]`, `[${styles(WITHIN)}, style]`, `[style, ${styles(WITHIN)}]`, `StyleSheet.flatten([${styles(WITHIN)}, style])`, `StyleSheet.compose(${entry(WITHIN)}, style)`, 'style')

  const components = some(1, 3, (_, i) => {
    const [tag, takes] = [pick(...TAGS), pick('style', 'style', '...rest', null)]
    const children = tag === 'Text' ? '{children}' : `<Text${chance(0.5) ? dress(WITHIN) : ''}>{children}</Text>`
    const own = takes === 'style' ? ` style={${given()}}` : takes ? `${chance(0.6) ? dress(WITHIN) : ''} {...rest}` : dress(WITHIN)
    return { name: `C${i}`, takes, code: `function C${i}({ children, isOn${takes ? `, ${takes}` : ''} }) {\n  return <${tag}${own}>${children}</${tag}>\n}` }
  })

  let count = 0
  const block = (isDeep) => {
    const word = `w${count++}`
    if (chance(0.45)) { const { name, takes } = pick(...components); return `<${name}${chance(0.4) ? ' isOn' : ''}${takes && chance(0.6) ? dress(AROUND) : ''}>${word}</${name}>` }
    const tag = pick(...TAGS, 'ScrollView', 'Animated.View', 'Link')
    const style = chance(0.8) ? dress(AROUND) : ''
    if (tag === 'Link') {
      if (chance(0.5)) return `<Link href="/"${style}>${word}</Link>`
      // What gives its place away and what takes it are dressed as one.
      const its = chance(0.6) ? entry(AROUND) : object()
      return `<Link href="/" asChild${style.includes(its) ? '' : style}><Pressable${chance(0.8) ? ` style={${its}}` : ''}><Text>${word}</Text></Pressable></Link>`
    }
    if (tag === 'Text') return `<Text${style}>${word}${isDeep && chance(0.3) ? ` <Text${chance(0.6) ? dress(AROUND) : ''}>in</Text>` : ''}</Text>`
    return `<${tag}${style}${tag === 'ScrollView' && chance(0.7) ? dress(AROUND, 'contentContainerStyle') : ''}>${isDeep && chance(0.6) ? `\n        ${block(false)}\n        ${block(false)}\n      ` : ''}</${tag}>`
  }
  const table = (names) => names.map((name) => `  ${name}: ${object()},\n`).join('')
  const [open, close] = chance(0.85) ? ['StyleSheet.create({', '})'] : ['{', '}']
  return {
    'App.tsx': `import { Link } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { shared, Space } from './src/shared'

const isBig = ${chance(0.5)}
${components.map(({ code }) => code).join('\n')}

export default function App() {
  const isOn = ${chance(0.5)}
  return (
    <View>
${some(4, 4, () => `      ${block(true)}\n`).join('')}    </View>
  )
}

const styles = ${open}
${table([...WITHIN.slice(0, 3), ...AROUND.slice(0, 3)])}${close}
`,
    'src/shared.ts': `import { StyleSheet } from 'react-native'

const isBig = true
export const Space = { one: 4, two: 8 } as const
export const shared = StyleSheet.create({
${table([WITHIN[3], AROUND[3]])}})
`,
  }
}
