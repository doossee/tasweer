// What is being edited is a site or an app, and Russian words change with what is said about them.

const SITE = { it: 'сайт', of: 'сайта', for: 'сайту', by: 'сайтом', at: 'на сайте', to: 'на сайт', from: 'с сайта' }
const APP = { it: 'приложение', of: 'приложения', for: 'приложению', by: 'приложением', at: 'в приложении', to: 'в приложение', from: 'из приложения' }

/** @param {string | undefined} platform the kind of the project */
export const called = (platform) => (platform === 'flutter' ? APP : SITE)
export const capital = (text) => text[0].toUpperCase() + text.slice(1)
