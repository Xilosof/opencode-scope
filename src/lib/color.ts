import { RGBA } from "@opentui/core"

export const hex = (value: string) => RGBA.fromHex(value)
export const WHITE = "#ffffff"

export const mix = (a: RGBA, b: RGBA, t: number) =>
  RGBA.fromValues(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, 1)

export const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

const PULSE_MS = 1100
/** 0..1 and back, for everything that shows "still running". Steady at 1 without animations. */
export const pulse = (now: number, animate = true) =>
  animate ? 0.5 + 0.5 * Math.sin((now * 2 * Math.PI) / PULSE_MS) : 1
