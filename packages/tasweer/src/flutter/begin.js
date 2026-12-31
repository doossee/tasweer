// The first look at an app: where its widgets and its colours are. All of it can be put right in tasweer.json.
import path from 'node:path'
import { CONFIG, writeConfig } from '../config.js'
import { FlutterProject } from './project.js'

/** Writes tasweer.json. */
export async function beginFlutter(root, { version }) {
  const project = new FlutterProject({ root, options: {}, resolve: async () => null })
  await project.loadPalette()
  const { colors, sizes } = project.constants()
  const ui = project.foundUi
  writeConfig(root, ui ? { ui } : {})
  return `
  Проект:   ${path.basename(root)} (Flutter ${version})
  Виджеты:  ${ui ?? 'папка с общими виджетами не найдена, укажите её в поле "ui"'}
  Цвета:    ${Object.keys(colors).length || 'своих нет, есть цвета темы'}
  Отступы:  ${Object.keys(sizes.spacing).length || 'своих нет'}
  Настройки записаны в ${path.join(root, CONFIG)}`
}
