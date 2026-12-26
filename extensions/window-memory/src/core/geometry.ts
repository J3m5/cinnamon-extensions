interface Size {
  readonly width: number
  readonly height: number
}

interface Position {
  readonly x: number
  readonly y: number
}

type Rectangle = Position & Size

const clampOffset = (offset: number, available: number): number =>
  Math.max(0, Math.min(offset, available))

// Coordinates are in logical pixels relative to the monitor's usable area.
export const rememberPosition = (
  frame: Rectangle,
  area: Rectangle
): Position => ({
  x: frame.x - area.x,
  y: frame.y - area.y,
})

// Keep the application's current size. Anchor oversized windows at the origin.
export const restorePosition = (
  offset: Position,
  size: Size,
  area: Rectangle
): Position => ({
  x: area.x + clampOffset(offset.x, area.width - size.width),
  y: area.y + clampOffset(offset.y, area.height - size.height),
})
