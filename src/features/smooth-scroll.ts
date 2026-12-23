// The mouse wheel glides through the transcript row by row. OpenCode moves three rows per notch at once.
//
// Replaces ScrollBox.scrollByWheel on the transcript only. OpenCode still sees the wheel event, so older messages
// load as before. If a new OpenTUI renames the method, the wheel simply works the ordinary way.
import { onCleanup } from "solid-js"
import type { Feature } from "../app.ts"
import { findTranscript } from "../lib/screen.ts"

const MIN_ROWS_PER_MS = 1 / 25 // slower than this, the last rows would drag
const MAX_FRAME_MS = 50 // after a pause, do not count the idle time as movement

export const smoothScroll: Feature = (app) => {
  const live = app.liveSwitch()
  let scroll: any
  let pending = 0 // rows left to travel, signed
  let carry = 0 // fraction of a row collected so far
  let last = 0
  const stop = () => {
    pending = 0
    carry = 0
    live(false)
  }

  function scrollByWheel(this: any, event: any): boolean {
    const original = Object.getPrototypeOf(this).scrollByWheel
    const direction = event.scroll?.direction
    if ((direction !== "up" && direction !== "down") || event.modifiers?.shift || !app.animate())
      return original.call(this, event)
    const sign = direction === "up" ? -1 : 1
    const max = Math.max(0, this.scrollHeight - this.viewport.height)
    if (sign < 0 ? this.scrollTop <= 0 : this.scrollTop >= max) {
      stop()
      return false
    }
    if (pending * sign < 0) pending = 0 // turned around: drop what is left of the old direction
    if (pending === 0) {
      carry = 1 // the first row moves in the next frame, without delay
      last = performance.now()
    }
    // The step and acceleration are the user's own scroll.speed and scroll.acceleration.
    pending += sign * (event.scroll?.delta ?? 1) * this.scrollAccel.tick(Date.now())
    live(true)
    return true
  }

  app.onFrame("smooth wheel", () => {
    if (!scroll || scroll.isDestroyed) {
      stop()
      scroll = findTranscript(app.renderer)
    }
    if (!scroll) return
    if (typeof scroll.scrollByWheel === "function" && scroll.scrollByWheel !== scrollByWheel)
      scroll.scrollByWheel = scrollByWheel
    if (pending === 0) return

    const now = performance.now()
    carry += Math.min(MAX_FRAME_MS, now - last) * Math.max(Math.abs(pending) / app.get("scrollGlide"), MIN_ROWS_PER_MS)
    last = now
    const rows = Math.min(Math.trunc(carry), Math.ceil(Math.abs(pending)))
    if (rows === 0) return
    carry -= rows
    const sign = Math.sign(pending)
    // Relative, because OpenCode moves the position itself when it loads older messages.
    const before = scroll.scrollTop
    scroll.scrollTop = before + sign * rows
    pending = sign * Math.max(0, Math.abs(pending) - rows)
    if (pending === 0 || scroll.scrollTop === before) stop()
  })

  onCleanup(() => {
    if (scroll && !scroll.isDestroyed && scroll.scrollByWheel === scrollByWheel) delete scroll.scrollByWheel
  })
}
