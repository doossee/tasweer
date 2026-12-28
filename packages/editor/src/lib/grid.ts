// Things that lie in rows, gone through with the arrows of the keyboard.

/** Above the first row, where nothing is pointed at. */
export const OUT = -1

/** Where a key leads from a place in the rows, or from outside of them: null when it is no arrow. The last row may be shorter than the others. */
export function stepFrom(from: number, key: string, count: number, columns: number): number | null {
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[key]
  if (!step || !count) return null
  if (from === OUT) return step > 0 ? 0 : OUT
  const [to, last] = [from + step, count - 1]
  if (to < 0) return key === "ArrowUp" ? OUT : from
  const isBelow = Math.floor(last / columns) > Math.floor(from / columns)
  return to <= last ? to : key === "ArrowDown" && isBelow ? last : from
}
