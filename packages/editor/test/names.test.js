import assert from 'node:assert/strict'
import { test } from 'node:test'

import './alias.js'
const { colorWords, isInk, namesake, paintName, propName, propWords, valueName, valueOf, wordsAmong } = await import('../src/lib/names.ts')

test('settings of a component are called by words, and what nobody but its developers knows keeps its name', () => {
  assert.deepEqual(['title', 'isLoading', 'isNew', 'emptyMessage', 'pageSize'].map(propName), ['Заголовок', 'Загрузка', 'Новое', 'Текст, когда пусто', 'Строк на странице'])
  assert.deepEqual(['tenantId', 'island', 'shown'].map(propName), ['tenantId', 'island', 'shown'])
  assert.equal(propWords('tenantId'), null)
  // What a widget of Flutter is told.
  assert.deepEqual(['onPressed', 'hintText', 'runSpacing', 'crossAxisAlignment'].map(propName), ['Что делает нажатие', 'Подсказка в поле', 'Промежуток между рядами', 'crossAxisAlignment'])
})

test('what the tags of an app on React Native are told goes by words as well', () => {
  assert.deepEqual(['themeColor', 'numberOfLines', 'secureTextEntry', 'keyboardType', 'onChangeText'].map(propName), ['Цвет из темы', 'Строк не больше', 'Скрывать буквы', 'Клавиатура', 'Что делает ввод'])
  assert.deepEqual([valueOf('email-address', 'keyboardType'), valueOf('number-pad', 'keyboardType'), valueOf('url', 'keyboardType'), valueOf('fill', 'contentFit')], ['Для почты', 'Для чисел', 'Для адресов', 'Растянуто'])
  // On a site the same words may mean something else.
  assert.deepEqual([valueOf('url', 'from'), valueOf('fill', 'variant'), propName('source')], ['url', 'fill', 'Источник'])
})

test('a switch that puts something in says so', () => {
  assert.deepEqual(['showIcon', 'withTime', 'hasOldPrice', 'showFooter', 'showLabel', 'showControls', 'showLoadingIndicator', 'showBackButton'].map(propName), ['Показать иконку', 'Показать время', 'Показать старую цену', 'Показать нижнюю часть', 'Показать подпись', 'Показать кнопки управления', 'Показать значок загрузки', 'Показать кнопку назад'])
  // "Показать не больше" would be no Russian.
  assert.deepEqual(['showMax', 'withStatusMark', 'showroom', 'show'].map(propName), ['showMax', 'withStatusMark', 'showroom', 'show'])
})

test('a setting of one thing in a component names both', () => {
  assert.deepEqual(['reasonRequired', 'footerAlign', 'titleSuffix', 'linkHref', 'saveDisabled', 'showReset', 'oldPriceColor'].map(propName), ['Причина: обязательно', 'Нижняя часть: выравнивание', 'Заголовок: что после него', 'Ссылка: куда ведёт', 'Кнопка сохранения: недоступно', 'Показать кнопку сброса', 'Старая цена: цвет'])
  // One word that nobody knows is enough to leave it as it is.
  assert.deepEqual(['guestOptional', 'reasonOf', 'timeZone', 'titleId'].map(propName), ['guestOptional', 'reasonOf', 'timeZone', 'titleId'])
})

test('a value of several words is told only when all of them are known', () => {
  assert.deepEqual(['asc', 'icon-sm', 'icon-huge', 3].map(valueName), ['По возрастанию', 'Под иконку, маленький', 'icon-huge', '3'])
})

test('a value says what is meant by it in its setting', () => {
  assert.deepEqual([valueOf('lg', 'hideBelow'), valueOf('fixed', 'tableLayout'), valueOf('auto', 'tableLayout'), valueOf('auto', 'width')], ['На планшете и меньше', 'Как задано', 'По содержимому', 'Авто'])
})

test('a colour goes by words, and one of the palette by its hue and its step', () => {
  assert.deepEqual(['primary', 'primary-foreground', 'primary/90', 'white', 'black/50', 'transparent'].map(colorWords), ['Главный', 'Главный, текст', 'Главный 90%', 'Белый', 'Чёрный 50%', 'Прозрачный'])
  assert.deepEqual(['blue-600', 'lightBlue', 'navy', 'whiteboard', '[#ff5500]'].map(colorWords), ['Синий 600', 'Голубой', 'Тёмно-синий', 'whiteboard', '#ff5500'])
  // Things that have colours of their own.
  assert.deepEqual(['button-border', 'danger-button-hover', 'alert-success-bg', 'plate-white', 'icon'].map(colorWords), ['Кнопка, рамка', 'Опасность, кнопка, при наведении', 'Сообщение, успех, фон', 'plate-white', 'Иконка'])
  // The same in one word, as code has it.
  assert.deepEqual(['textSecondary', 'successLight', 'onSuccess', 'onSale', 'textHuge'].map(colorWords), ['Текст, второстепенный', 'Успех, светлый', 'Текст на «Успех»', 'onSale', 'textHuge'])
  // A theme of an app itself, with parts or without.
  assert.deepEqual(['AppTheme.secondaryText', 'AppTheme.accent1', 'AppTheme.colors.primary', 'AppTheme.dark.primary', 'AppTheme.whiteA700', 'Shades.red.shade100'].map(colorWords), ['Второстепенный текст', 'Акцент 1', 'Главный', 'dark.primary', 'whiteA700', 'Красный 100'])
  // Those that Material has for everybody.
  assert.deepEqual(['Colors.teal', 'Colors.grey.shade600', 'Colors.redAccent', 'Colors.redAccent.shade400/50', 'Colors.white', 'Colors.black87', 'Colors.white70/50', 'Colors.lightBlue'].map(colorWords), ['Бирюзовый', 'Серый 600', 'Красный, яркий', 'Красный, яркий 400 50%', 'Белый', 'Чёрный 87%', 'Белый 70% 50%', 'Голубой'])
})

test('a colour that stands in the code by itself is called by what it is there', () => {
  assert.deepEqual(['fill', 'stroke', 'tick.fill', 'style.background', 'headline.color', 'glow'].map(paintName), ['Заливка', 'Цвет линии', 'Цвет подписей', 'Фон', 'Цвет', 'glow'])
})

test('a colour that a theme had before its scheme is not taken for one of the scheme', () => {
  assert.deepEqual(['primary', 'primaryColor', 'cardColor', 'hintColor/50', 'AppTheme.primaryColorDark'].map(colorWords), ['Главный', 'Главный цвет темы', 'Фон карточек', 'Подсказки 50%', 'Главный цвет темы, тёмный'])
})

test('a part of the theme of an app says what it is, and where it has the colour', () => {
  const said = {
    'appBarTheme.backgroundColor': 'Шапка: фон', 'cardTheme.color': 'Карточка: фон', 'inputDecorationTheme.enabledBorder.borderSide.color': 'Поле: рамка', 'elevatedButtonTheme.style.foregroundColor': 'Кнопка с тенью: текст',
    'bottomNavigationBarTheme.selectedItemColor': 'Нижнее меню: выбранный пункт', 'dividerTheme.color': 'Линия', 'iconTheme.color': 'Иконка', 'textTheme.bodyLarge.color': 'Текст, крупный', scaffoldBackgroundColor: 'Фон страниц',
    // Nobody but the app itself knows what that is.
    'strangeTheme.color': 'strangeTheme.color',
  }
  assert.deepEqual(Object.fromEntries(Object.keys(said).map((name) => [name, colorWords(name)])), said)
  // What words and icons are painted with, and what they stand on.
  assert.deepEqual(Object.keys(said).filter(isInk), ['elevatedButtonTheme.style.foregroundColor', 'bottomNavigationBarTheme.selectedItemColor', 'iconTheme.color', 'textTheme.bodyLarge.color'])
})

test('a colour that a file has without any class goes by the same words', () => {
  assert.deepEqual(['kPrimaryColor', 'kBackgroundColor', 'kTextColor', 'kDefaultPadding', 'kitchen'].map(colorWords), ['Главный', 'Фон страницы', 'Текст', 'kDefaultPadding', 'kitchen'])
})

test('the colours of an app on React Native go by the same words, however its code writes them', () => {
  const said = {
    'theme.textSecondary': 'Текст, второстепенный', 'theme.backgroundElement': 'Фон блоков', 'Colors.tabIconSelected': 'Иконка открытой вкладки', tintColorLight: 'Акцентный, светлый', 'theme.colors.onPrimary': 'Текст на главном',
    'COLORS.lightGray': 'Светло-серый', 'colors.light-gray': 'Светло-серый', dark_blue: 'Тёмно-синий', 'COLORS.gray.900': 'Серый 900', 'colors.palette.neutral.100': 'Нейтральный 100', PRIMARY_COLOR: 'Главный', DANGER: 'Опасность', 'colors.textDim': 'Текст, приглушённый',
  }
  assert.deepEqual(Object.fromEntries(Object.keys(said).map((name) => [name, colorWords(name)])), said)
  assert.deepEqual(Object.keys(said).filter(isInk), ['theme.textSecondary', 'theme.colors.onPrimary', 'colors.textDim'])
})

test('two colours of one project never go by the same words', () => {
  const said = (names) => names.map(wordsAmong(names))
  assert.deepEqual(said(['primary', 'primary-color', 'text', 'text-color', 'line']), ['Главный', 'Главный (primary-color)', 'Текст', 'Текст (text-color)', 'Линии'])
  // One of them alone needs no more than the words.
  assert.deepEqual(said(['primary-color', 'card']), ['Главный', 'Карточка'])
  // The theme of an app, and a class or an object of the project itself.
  assert.deepEqual(said(['surface', 'AppColors.surface']), ['Поверхность', 'Поверхность (AppColors)'])
  assert.deepEqual(said(['theme.primary', 'Colors.primary', 'Colors.primaryColor']), ['Главный (theme)', 'Главный (Colors.primary)', 'Главный (Colors.primaryColor)'])
  assert.equal(wordsAmong(['primary', 'primary-color'])('primary/90'), 'Главный 90%')
})

test('of colours that look the same the name is one that fits what it is for', () => {
  const white = ['onPrimary', 'surfaceContainerLowest', 'Colors.white']
  assert.deepEqual([namesake(white, false), namesake(white, true)], ['surfaceContainerLowest', 'onPrimary'])
  assert.deepEqual([namesake(['background', 'primary-foreground'], true), namesake(['AppTheme.primaryBackground', 'AppTheme.primaryText'], true), namesake(['AppColors.textSecondary', 'AppColors.line'], false)], ['primary-foreground', 'AppTheme.primaryText', 'AppColors.line'])
  // Better one that is meant for something else than none.
  assert.deepEqual([namesake(['card'], true), namesake(['onError'], false), namesake([], true)], ['card', 'onError', undefined])
})
