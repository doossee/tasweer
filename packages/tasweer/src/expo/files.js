// Files of an app on React Native as the page in a browser has them: `card.web.tsx` is for that one alone, and takes the place of `card.tsx` there.

/** How a file of code may end, the one that wins first. */
export const ENDS = ['ts', 'tsx', 'mjs', 'js', 'jsx', 'json', 'cjs'].flatMap((end) => [`.web.${end}`, `.${end}`])
