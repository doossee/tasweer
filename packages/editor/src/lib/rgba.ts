// Colours come from the page in every way that styles have. Drawn once, they are plain numbers.
let brush: CanvasRenderingContext2D | null = null

/** Red, green and blue up to 255, and how much of what is behind it a colour covers, up to 1. */
export function rgba(color: string): number[] {
  brush ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!
  brush.clearRect(0, 0, 1, 1)
  brush.fillStyle = color
  brush.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data
  return [r, g, b, a / 255]
}
