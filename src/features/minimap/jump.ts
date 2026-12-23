// Clicking the map: glide to the message, then flash it.
import { RGBA } from "@opentui/core"
import type { App } from "../../app.ts"
import { easeInOut, hex } from "../../lib/color.ts"
import { ANSWER_COLOR, USER_COLOR } from "../../lib/icons.ts"
import { transcriptRows, type Buffer, type Rect, type TranscriptRow } from "../../lib/screen.ts"
import { walkTo, type Answer, type Turn } from "../../lib/turns.ts"

export type Rows = Map<string, TranscriptRow>
export const mountedRows = (scroll: any): Rows => new Map(transcriptRows(scroll).map((row) => [row.id, row]))
export const turnRow = (rows: Rows, turn: Turn) => rows.get(turn.id)
/** A message's id sits on its first row, so a text carries it only when nothing comes before the text. */
export const answerRow = (rows: Rows, { message, part }: Answer) =>
  rows.get(`session-part:${message}:text:${part}`) ?? (part === 0 ? rows.get(message) : undefined)

const FLASH_MS = 800
const FLASH_ALPHA = 0.35
const LOAD_TIMEOUT_MS = 2000
/** After OpenCode mounts older rows it moves the scroll position itself; wait until that settles. */
const CALM_FRAMES = 4

type Glide = {
  target: () => TranscriptRow | undefined
  fallback: string[]
  load: string
  margin: number
  asked?: number
  calm: number
  seen?: number
  run?: { from: number; to: number; start: number; duration: number }
}

export function createJump(app: App, live: (on: boolean) => void) {
  const { keymap } = app.context
  let glide: Glide | undefined
  let flash: { target: Glide["target"]; color: RGBA; start?: number } | undefined
  let steps: string[] = [] // commands to send, one per frame, so OpenCode finishes each before the next

  const busy = () => !!glide || steps.length > 0

  return {
    busy,
    cancel() {
      glide = undefined
      flash = undefined
      steps = []
    },
    to(scroll: any, turns: readonly Turn[], index: number, answer?: Answer) {
      const turn = turns[index]
      const find = (rows: Rows) => (answer ? answerRow(rows, answer) : turnRow(rows, turn))
      const target = () => find(mountedRows(scroll))
      const fallback = walkTo(index, turns.length, answer)
      steps = []
      glide = undefined
      flash = { target, color: hex(answer ? ANSWER_COLOR : USER_COLOR) }
      live(true)
      if (!app.animate() && !target()) return void (steps = fallback)
      const rows = mountedRows(scroll)
      const firstMounted = turns.findIndex((each) => turnRow(rows, each))
      // These two mount the whole transcript as a side effect. Pick the one that moves towards the target.
      const up = firstMounted < 0 || index < firstMounted
      const load = up ? "session.message.user.previous" : "session.message.user.next"
      glide = { target, fallback, load, margin: answer ? 1 : 0, calm: 0 }
    },

    step(scroll: any, now: number) {
      const command = steps.shift()
      if (command) keymap.dispatch(command)
      if (!glide) return
      const at = scroll.scrollTop
      const moved = glide.seen !== undefined && glide.seen !== at
      if (!glide.run) {
        glide.seen = at
        const target = glide.target()
        if (!target && glide.asked === undefined) {
          glide.asked = now
          return keymap.dispatch(glide.load)
        }
        if (!target) {
          if (now - glide.asked! < LOAD_TIMEOUT_MS) return
          steps = glide.fallback
          glide = undefined
          return
        }
        glide.calm = moved ? 0 : glide.calm + 1
        if (glide.asked !== undefined && glide.calm < CALM_FRAMES) return
        const end = Math.max(0, scroll.scrollHeight - scroll.viewport.height)
        const to = Math.max(0, Math.min(end, at + target.y - Math.trunc(scroll.viewport.y) - glide.margin))
        const duration = app.animate() ? Math.min(450, 200 + Math.abs(to - at) * 3) : 0
        glide.run = { from: at, to, start: now, duration }
      } else if (moved) {
        // The wheel, a key or OpenCode took over.
        glide = undefined
        flash = undefined
        return
      }
      const { from, to, start, duration } = glide.run
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration)
      scroll.scrollTop = Math.round(from + (to - from) * easeInOut(t))
      glide.seen = scroll.scrollTop
      if (t >= 1) glide = undefined
    },

    /** Tints the message once the chat has arrived. */
    paintFlash(buffer: Buffer, area: Rect, now: number) {
      if (!flash || busy()) return
      flash.start ??= now
      const left = 1 - (now - flash.start) / FLASH_MS
      if (left <= 0) {
        flash = undefined
        return live(false)
      }
      const row = flash.target()
      if (!row) return
      const top = Math.max(area.y, row.y)
      const height = Math.min(area.y + area.height, row.y + row.height) - top
      const { r, g, b } = flash.color
      const alpha = FLASH_ALPHA * (app.animate() ? left : 1)
      if (height > 0) buffer.tint({ ...area, y: top, height }, RGBA.fromValues(r, g, b, alpha))
    },
  }
}
