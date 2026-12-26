// The model of a large project takes megabytes, and an edit changes a single file of it. The editor
// says which answer it has, and gets only the files and components that have changed since.

export class Delta {
  constructor() {
    this.number = 0
    /** JSON of each file's elements and of each component, as last sent. */
    this.parts = new Map()
  }

  /** @param {number} have the number of the answer the editor holds, 0 for none */
  pack({ elements, components, ...rest }, have) {
    const files = new Map()
    for (const id in elements) {
      const { file } = elements[id]
      if (!files.has(file)) files.set(file, {})
      files.get(file)[id] = elements[id]
    }
    const parts = new Map()
    for (const [file, own] of files) parts.set(`files ${file}`, JSON.stringify(own))
    for (const key in components) parts.set(`components ${key}`, JSON.stringify(components[key]))

    const base = have && have === this.number ? have : 0
    const changed = { files: [], components: [] }
    for (const [name, json] of parts) {
      if (base && this.parts.get(name) === json) continue
      const at = name.indexOf(' ')
      changed[name.slice(0, at)].push(`${JSON.stringify(name.slice(at + 1))}:${json}`)
    }
    const gone = base ? [...this.parts.keys()].filter((name) => !parts.has(name)) : []
    this.parts = parts
    this.number++
    return `{"delta":{"number":${this.number},"base":${base},"gone":${JSON.stringify(gone)},"files":{${changed.files}},"components":{${changed.components}}},${JSON.stringify(rest).slice(1)}`
  }
}
