// Runs in the page of a Flutter app that is open in Tasweer. Dart asks a thing only for what it knows the name of. Here each thing of the app is an object that has all its fields on it, those as well that
// only its own file may see. This is the part of told.dart that only this language can do.
(() => {
  /** A field stands on its object under a symbol that says the class and the name, `ProductCard.price`, or under its name alone where nobody else can have such a class. One that gets its value later has more before its name. */
  const NAME = /(?:^|[.#])([A-Za-z_]\w*)$/
  /** A thing gets that from the browser's Dart as soon as somebody asks which one it is. */
  const NUMBER = '_identityHashCode'

  window.tasweerTold = {
    /**
     * @param {object} thing
     * @param {(name: string, value: any) => void} tell is told all that the thing has. What a class has anew goes before what it has from others
     */
    each(thing, tell) {
      const seen = new Set([NUMBER])
      for (const key of Reflect.ownKeys(thing)) {
        const [, name] = (key.description ?? String(key)).match(NAME) ?? []
        if (!name || seen.has(name)) continue
        seen.add(name)
        tell(name, thing[key])
      }
    },
  }
})()
