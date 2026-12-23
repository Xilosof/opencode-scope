// A one-line strip of tool-call icons, for the side panel and the tabs.
import type { RGBA } from "@opentui/core"
import type { Item } from "./activity.ts"
import { easeOut, hex, mix, pulse, WHITE } from "./color.ts"
import { COLOR, ERROR_COLOR, type IconSet } from "./icons.ts"

export type Cell = [text: string, fg: RGBA]

export const SLOT = 4 // icon, the cell a wide icon spills into, "›", blank
export const FLASH_MS = 600
export const SHIFT_MS = 260

/** When each icon first appeared. Icons that were there before we looked get 0 and do not flash. */
export type Born = Map<string, number>

export function strip(input: {
  items: readonly Item[]
  born: Born
  now: number
  width: number
  bg: RGBA
  separator: RGBA
  icons: IconSet
  animate: boolean
  /** Adds a spinner after an active last call. */
  spinner?: boolean
}): Cell[] {
  const { items, born, now, width, bg, separator, icons, animate } = input
  const cells: Cell[] = Array.from({ length: width }, () => [" ", bg])
  const latest = items.at(-1)
  if (!latest) return cells
  const capacity = Math.max(1, Math.floor((width - 1) / SLOT))
  const first = Math.max(0, items.length - capacity)
  const age = (item: Item) => (animate ? now - (born.get(item.key) ?? 0) : Infinity)
  // When the strip is full it slides left by one slot for every new icon.
  const shift = first > 0 ? Math.round(SLOT * (1 - easeOut(age(latest) / SHIFT_MS))) : 0
  items.slice(first).forEach((item, slot) => {
    const x = slot * SLOT + shift
    if (x > width - 2) return
    let color = mix(hex(WHITE), hex(item.status === "error" ? ERROR_COLOR : COLOR[item.kind]), easeOut(age(item) / FLASH_MS))
    if (item.status === "active") color = mix(mix(bg, color, 0.35), color, pulse(now, animate))
    // The left edge fades when older icons are cut off.
    if (first > 0 && x < SLOT * 2) color = mix(bg, color, 0.25 + 0.75 * (x / (SLOT * 2)))
    cells[x] = [icons.glyph[item.kind], color]
    if (x + 2 >= width) return
    if (item !== latest) cells[x + 2] = ["›", separator]
    else if (input.spinner && item.status === "active") cells[x + 2] = [spin(icons, now, animate), color]
  })
  return cells
}

export const spin = (icons: IconSet, now: number, animate = true) =>
  icons.spinner[animate ? Math.floor(now / 83) % icons.spinner.length : 0]
