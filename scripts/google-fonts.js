// Writes down anew what there is at Google Fonts: node scripts/google-fonts.js
import fs from 'node:fs'
import { SCRIPTS } from '../packages/tasweer/src/flutter/alphabets.js'

const LIST = 'https://fonts.google.com/metadata/fonts'
const KINDS = { 'Sans Serif': 's', Serif: 'e', Display: 'd', Handwriting: 'h', Monospace: 'm' }
/** Signs, and words that nobody can read. */
const SIGNS = /Barcode|Emoji|Symbols/

const answer = await fetch(LIST)
const { familyMetadataList: all } = JSON.parse((await answer.text()).replace(/^\)\]\}'\n?/, ''))
const lines = all
  .toSorted((a, b) => a.popularity - b.popularity)
  .flatMap(({ family, category, fonts, subsets }) => {
    const scripts = Object.keys(SCRIPTS).filter((script) => SCRIPTS[script].subsets.some((one) => subsets.includes(one)))
    const weights = (isItalic) => Object.keys(fonts).filter((name) => name.endsWith('i') === isItalic).map((name) => name[0]).sort().join('')
    return scripts.length && !SIGNS.test(family) ? [family, KINDS[category], weights(false), weights(true), scripts.join(' ')].join('|') : []
  })
fs.writeFileSync(new URL('../packages/tasweer/src/flutter/google.txt', import.meta.url), `${lines.join('\n')}\n`)
console.log(`${lines.length} families`)
