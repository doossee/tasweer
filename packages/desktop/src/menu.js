import { app, Menu } from 'electron'

const MAC = process.platform === 'darwin'
const line = { type: 'separator' }

export function buildMenu(actions) {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(MAC
        ? [{
            label: app.name,
            submenu: [
              { role: 'about', label: 'О программе Tasweer' }, line,
              { role: 'hide', label: 'Скрыть Tasweer' }, { role: 'hideOthers', label: 'Скрыть остальные' }, { role: 'unhide', label: 'Показать все' }, line,
              { role: 'quit', label: 'Завершить Tasweer' },
            ],
          }]
        : []),
      {
        label: 'Файл',
        submenu: [
          { label: 'Открыть проект…', accelerator: 'CmdOrCtrl+O', click: () => actions.pick() },
          { label: 'Новая сессия', accelerator: 'CmdOrCtrl+N', click: () => actions.newSession() },
          line,
          { role: 'close', label: 'Закрыть окно' },
          ...(MAC ? [] : [{ role: 'quit', label: 'Выйти' }]),
        ],
      },
      {
        // The editor takes ⌘Z, ⌘D and the rest first; these serve text fields.
        label: 'Правка',
        submenu: [
          { role: 'undo', label: 'Отменить' }, { role: 'redo', label: 'Повторить' }, line,
          { role: 'cut', label: 'Вырезать' }, { role: 'copy', label: 'Копировать' }, { role: 'paste', label: 'Вставить' }, { role: 'selectAll', label: 'Выбрать все' },
        ],
      },
      {
        label: 'Вид',
        submenu: [
          { label: 'Боковая панель', accelerator: MAC ? 'Ctrl+Cmd+S' : 'Ctrl+B', click: () => actions.sidebar() },
          { label: 'Обновить', accelerator: 'CmdOrCtrl+R', click: () => actions.reload() },
          { role: 'togglefullscreen', label: 'Во весь экран' }, line,
          { label: 'Инструменты разработчика', accelerator: MAC ? 'Alt+Cmd+I' : 'Ctrl+Shift+I', click: () => actions.devTools() },
        ],
      },
      { label: 'Окно', role: 'window', submenu: [{ role: 'minimize', label: 'Свернуть' }, { role: 'zoom', label: 'Изменить масштаб' }] },
    ])
  )
}

export const projectMenu = ({ root, status, own }, actions) => {
  const running = status === 'running'
  return Menu.buildFromTemplate([
    { label: 'Новая сессия', click: () => actions.open({ root, home: true }) },
    { label: 'Открыть сайт в браузере', enabled: running, click: () => actions.outside({ root }) },
    { label: MAC ? 'Показать в Finder' : 'Открыть папку', click: () => actions.reveal({ root }) },
    line,
    running || status === 'starting' ? { label: own ? 'Остановить' : 'Запущен не из Tasweer', enabled: own, click: () => actions.stop({ root }) } : { label: 'Запустить', click: () => actions.open({ root }) },
    { label: 'Убрать из списка', click: () => actions.remove({ root }) },
  ])
}
