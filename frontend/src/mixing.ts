// Turns a color like #4FA3FF into the parts that the color panel shows, and back.

export interface ColorParts {
  /** From 0 to 360, around the color wheel. */
  hue: number
  /** From 0 (gray) to 1. */
  saturation: number
  /** From 0 (black) to 1. */
  brightness: number
}

export function mix({ hue, saturation, brightness }: ColorParts): string {
  const channel = (offset: number) => {
    const at = (offset + hue / 60) % 6
    const value = brightness * (1 - saturation * Math.max(0, Math.min(at, 4 - at, 1)))
    return Math.round(255 * value).toString(16).padStart(2, '0')
  }
  return `#${channel(5)}${channel(3)}${channel(1)}`.toUpperCase()
}

export function partsOf(color: string): ColorParts {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255) as [number, number, number]
  const brightness = Math.max(red, green, blue)
  const range = brightness - Math.min(red, green, blue)
  const sixth = !range
    ? 0
    : brightness === red
      ? (green - blue) / range
      : brightness === green
        ? 2 + (blue - red) / range
        : 4 + (red - green) / range
  return { hue: ((sixth + 6) % 6) * 60, saturation: brightness && range / brightness, brightness }
}
