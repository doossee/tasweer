// Runs in the page of a Flutter app that is open in Tasweer. A look that somebody tries on may need a box that the code does not have yet: room around some words, or a ground behind them. In an app that runs
// nothing can go between two widgets without making the inner one anew, and that forgets what has been written in it, or how far it was scrolled. So a box of the app answers as if the new one were around it
// already, see shell.dart. This is the part of it that only this language can do: a thing of Dart is an object here, and what such a thing has itself goes before what its class has.
(() => {
  /** What the class of a thing has by a name. */
  function inClass(thing, name) {
    for (let at = Object.getPrototypeOf(thing); at; at = Object.getPrototypeOf(at)) {
      const own = Object.getOwnPropertyDescriptor(at, name)
      if (own) return own
    }
    return null
  }
  const SIZES = ['getMinIntrinsicWidth', 'getMaxIntrinsicWidth', 'getMinIntrinsicHeight', 'getMaxIntrinsicHeight']
  const ASKED = ['layout', 'performLayout', 'performResize', 'paint', 'applyPaintTransform', 'getDryLayout', 'getDryBaseline', 'getDistanceToActualBaseline', ...SIZES]

  window.tasweerShell = {
    /**
     * @param {object} box a render box of the app
     * @param {object} hand what answers for it from now on, see `_Hand` in shell.dart
     * @returns {object | null} the box itself, for the hand to ask. Null where it is none that this knows
     */
    put(box, hand) {
      const size = inClass(box, 'size')
      const room = inClass(box, 'constraints')
      if (!size?.get || !size.set || !room?.get || !ASKED.every((name) => typeof inClass(box, name)?.value === 'function')) return null
      /** As long as the box is busy with itself it knows nothing of what is around it. */
      let inside = 0
      /** For everybody else it is as large as this, and has got the room that they gave it. A row on a line of letters asks for that once more. */
      let whole = null
      let given = null
      const own = (name, ...told) => {
        inside++
        try {
          return inClass(box, name).value.apply(box, told)
        } finally {
          inside--
        }
      }
      const answers = {
        layout: (room) => void (whole = hand.layout((given = room))),
        performLayout: () => own('performLayout'),
        performResize: () => own('performResize'),
        paint: (context, at) => hand.paint(context, at),
        applyPaintTransform: (child, matrix) => (hand.move(matrix), own('applyPaintTransform', child, matrix)),
        getDryLayout: (room) => hand.dry(room),
        getDryBaseline: (room, line) => hand.dryLine(room, line),
        getDistanceToActualBaseline: (line) => hand.line(line),
        ...Object.fromEntries(SIZES.map((name) => [name, (extent) => hand.least(name, extent)])),
      }
      for (const name of ASKED) Object.defineProperty(box, name, { value: answers[name], configurable: true })
      Object.defineProperty(box, 'size', { configurable: true, get: () => (inside || !whole ? size.get.call(box) : whole), set: (next) => size.set.call(box, next) })
      Object.defineProperty(box, 'constraints', { configurable: true, get: () => (inside || !given ? room.get.call(box) : given) })
      return {
        layout: (room) => (own('layout', room, { parentUsesSize: true }), size.get.call(box)),
        paint: (context, at) => own('paint', context, at),
        dry: (room) => own('getDryLayout', room),
        dryLine: (room, line) => own('getDryBaseline', room, line),
        line: (line) => own('getDistanceToActualBaseline', line),
        least: (name, extent) => own(name, extent),
      }
    },
    /** The box speaks for itself again. */
    take(box) {
      for (const name of [...ASKED, 'size', 'constraints']) delete box[name]
    },
  }
})()
