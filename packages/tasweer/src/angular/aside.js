// Bundles something for a site on Angular in a process of its own, with the drafts: whoever asks for it cannot wait but by standing still. It gets
// what is to be made, and gives back what has come of it.
import { createRequire } from 'node:module'
import { buffer } from 'node:stream/consumers'
import { deserialize, serialize } from 'node:v8'
import { drafts } from './bundler.js'

const { tool, options } = deserialize(await buffer(process.stdin))
const { build } = createRequire(import.meta.url)(tool)
const told = await build({ ...options, plugins: [drafts({ isAlone: true })] }).then(
  // The text of a file is made of its contents when somebody asks for it.
  (made) => ({ made: { ...made, outputFiles: made.outputFiles?.map(({ path, contents, hash, text }) => ({ path, contents, hash, text })) } }),
  ({ message, errors = [], warnings = [] }) => ({ failed: { message, errors, warnings } }),
)
process.stdout.write(serialize(told), () => process.exit())
