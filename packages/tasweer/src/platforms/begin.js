// The first look at a site: where its components, its styles and its colours are. All of it can be put right in tasweer.json.
import path from 'node:path'
import { CONFIG, detect, writeConfig } from '../config.js'
import { Project } from '../project.js'

/** Writes tasweer.json. `madeWith` is what the site is made with, for the person to read. */
export async function begin(root, { madeWith, tailwind }) {
  const found = detect(root)
  const project = new Project({ root, options: found, resolve: async () => null })
  await project.loadPalette()
  const css = project.cssFile()
  if (css) found.css = project.rel(css)
  writeConfig(root, found)
  return `
  Проект:      ${path.basename(root)} (${madeWith}${tailwind ? `, Tailwind ${tailwind.version}` : ''})
  Компоненты:  ${found.ui ?? 'папка дизайн-системы не найдена, укажите её в поле "ui"'}
  Стили:       ${found.css ?? 'файл с Tailwind не найден, укажите его в поле "css"'}
  Цвета:       ${Object.keys(project.colors()).length || 'токены не найдены'}
  Настройки записаны в ${path.join(root, CONFIG)}${tailwind ? '' : '\n  Tailwind не найден: текст, варианты и порядок менять можно, вид – нет.'}`
}
