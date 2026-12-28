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
              { role: 'about', label: 'О программе Tasweer' }, { label: 'Проверить обновления…', click: () => actions.checkUpdates() }, line,
              { role: 'hide', label: 'Скрыть Tasweer' }, { role: 'hideOthers', label: 'Скрыть остальные' }, { role: 'unhide', label: 'Показать все' }, line,
              { role: 'quit', label: 'Завершить Tasweer' },
            ],
          }]
        : []),
      {
        label: 'Файл',
        submenu: [
          { label: 'Открыть проект…', accelerator: 'CmdOrCtrl+O', click: () => actions.pick() },
          { label: 'Новый набор правок', accelerator: 'CmdOrCtrl+N', click: () => actions.newSession() },
          line,
          { role: 'close', label: 'Закрыть окно' },
          ...(MAC ? [] : [{ role: 'quit', label: 'Выйти' }]),
        ],
      },
      {
        // The editor takes ⌘Z, ⌘D and the rest first; their keys here serve text fields.
        label: 'Правка',
        submenu: [
          { label: 'Отменить', accelerator: 'CmdOrCtrl+Z', click: () => actions.back('undo') },
          { label: 'Повторить', accelerator: 'Shift+CmdOrCtrl+Z', click: () => actions.back('redo') }, line,
          { role: 'cut', label: 'Вырезать' }, { role: 'copy', label: 'Копировать' }, { role: 'paste', label: 'Вставить' }, { role: 'selectAll', label: 'Выбрать все' },
        ],
      },
      {
        label: 'Вид',
        submenu: [
          // Their keys can be changed, so they are taken by the pages and not by this menu.
          { label: 'Список проектов', click: () => actions.sidebar() },
          { label: 'Панель справа', click: () => actions.key({ id: 'panel' }) },
          { label: 'Только сайт', click: () => actions.key({ id: 'bare' }) },
          { label: 'Клавиши…', click: () => actions.key({ id: 'keys' }) }, line,
          { label: 'Приблизить сайт', click: () => actions.key({ id: 'closer' }) },
          { label: 'Отдалить сайт', click: () => actions.key({ id: 'farther' }) },
          { label: 'Обычный размер', click: () => actions.key({ id: 'whole' }) }, line,
          { label: 'Обновить', accelerator: 'CmdOrCtrl+R', click: () => actions.reload() },
          { role: 'togglefullscreen', label: 'Во весь экран' }, line,
          { label: 'Инструменты разработчика', accelerator: MAC ? 'Alt+Cmd+I' : 'Ctrl+Shift+I', click: () => actions.devTools() },
        ],
      },
      { label: 'Окно', role: 'window', submenu: [{ role: 'minimize', label: 'Свернуть' }, { role: 'zoom', label: 'Изменить масштаб' }] },
    ])
  )
}

/** What belongs to the app and not to a project. */
export const appMenu = ({ claude, light, version }, actions) =>
  Menu.buildFromTemplate([
    claude?.signedIn
      ? { label: 'Claude Code подключён', enabled: false }
      : { label: claude?.busy ? 'Войдите в браузере' : claude?.installed ? 'Войти в Claude Code…' : 'Установить Claude Code…', enabled: Boolean(claude) && !claude.busy, click: () => actions.claude() },
    line,
    { label: light ? 'Тёмная тема' : 'Светлая тема', click: () => actions.theme() },
    { label: 'Клавиши…', enabled: actions.opened(), click: () => actions.key({ id: 'keys' }) },
    line,
    { label: `Tasweer ${version}`, enabled: false },
    { label: 'Проверить обновления…', click: () => actions.checkUpdates() },
  ])

export const projectMenu = ({ root, status, own }, actions) => {
  const running = status === 'running'
  return Menu.buildFromTemplate([
    { label: 'Новый набор правок', click: () => actions.open({ root, fresh: true }) },
    { label: 'Открыть сайт в браузере', enabled: running, click: () => actions.outside({ root }) },
    { label: MAC ? 'Показать в Finder' : 'Открыть папку', click: () => actions.reveal({ root }) },
    line,
    running || status === 'starting' ? { label: own ? 'Остановить' : 'Запущен не из Tasweer', enabled: own, click: () => actions.stop({ root }) } : { label: 'Запустить', click: () => actions.open({ root }) },
    { label: 'Убрать из списка', click: () => actions.remove({ root }) },
  ])
}

/** What can be done to a set of edits. */
export const setMenu = (choose) =>
  Menu.buildFromTemplate([
    { label: 'Переименовать', click: () => choose('rename') },
    { label: 'Удалить', click: () => choose('remove') },
  ])
