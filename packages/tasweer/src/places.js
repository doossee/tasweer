// Where each letter of a file stands. The tree of a file keeps the place of every node in it, whatever language that is written in.

export class Places {
  constructor(code) {
    this.code = code
    this.lines = [0]
    for (let at = code.indexOf('\n'); at >= 0; at = code.indexOf('\n', at + 1)) this.lines.push(at + 1)
  }

  place(index) {
    let [low, high] = [0, this.lines.length - 1]
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (this.lines[middle] <= index) low = middle
      else high = middle - 1
    }
    return { line: low + 1, column: index - this.lines[low], index }
  }
  at = (start, end) => ({ start, end, loc: { start: this.place(start), end: this.place(end) } })

  /** Where code among the markup begins, for Babel. `lead` letters more come before it. */
  how(start, lead = 0) {
    const { line, column } = this.place(start)
    return { sourceType: 'module', plugins: ['typescript'], startIndex: start - lead, startLine: line, startColumn: column - lead }
  }
}
