/** @jsxImportSource @opentui/solid */
// Building blocks shared by everything in the side panel.
import type { RGBA } from "@opentui/core"
import { createEffect, createSignal, Index, onCleanup, type Accessor } from "solid-js"
import type { App } from "../../app.ts"
import { mix } from "../../lib/color.ts"
import type { Cell } from "../../lib/strip.ts"
import { cut, oneLine, size } from "../../lib/text.ts"

/** The width of OpenCode's own side panel. */
export const PANEL = 42
/** Minus two columns on each side, one for the scroll bar and a gap before it. */
export const WIDTH = PANEL - 6

export type Colors = ReturnType<typeof colors>
export function colors(app: App) {
  const theme = () => app.context.theme
  return {
    base: () => theme().text.base,
    muted: () => theme().text.muted,
    faint: () => mix(theme().background.raised.base, theme().text.muted, 0.5),
    good: () => theme().text.feedback.success.base,
    warn: () => theme().text.feedback.warning.base,
    bad: () => theme().text.feedback.error.base,
    /** For a context that is `share` full, 0..1. */
    level(share: number) {
      return share >= 0.9 ? this.bad() : share >= 0.7 ? this.warn() : this.good()
    },
  }
}

const total = (tokens: any): number =>
  tokens ? tokens.input + tokens.output + tokens.reasoning + tokens.cache.read + tokens.cache.write : 0

/** Context size after the latest answer; undefined before the first one. The session's messages must be loaded. */
export function contextUsage({ context: { data } }: App, sessionID: string) {
  const last = data.session.message
    .list(sessionID)
    ?.findLast((message: any) => message.type === "assistant" && total(message.tokens) > 0) as any
  if (!last) return
  const model = data.location.model
    .list(data.session.get(sessionID)?.location)
    ?.find((item) => item.id === last.model.id && item.providerID === last.model.providerID)
  const { input, cache } = last.tokens
  const prompt = input + cache.read + cache.write
  return { used: total(last.tokens), limit: model?.limit.context, cached: prompt > 0 ? cache.read / prompt : 0 }
}

/** A line of coloured pieces. Index updates the pieces in place instead of rebuilding them every frame. */
export function Line(props: { cells: readonly Cell[]; onMouseUp?: () => void }) {
  return (
    <text wrapMode="none" onMouseUp={props.onMouseUp}>
      <Index each={props.cells}>{(cell) => <span style={{ fg: cell()[1] }}>{cell()[0]}</span>}</Index>
    </text>
  )
}

/** "icon  label ........ right", exactly `width` columns. */
export function row(
  input: { icon: Cell; label: Cell; right?: Cell },
  width = WIDTH,
): Cell[] {
  const { icon, label, right } = input
  const room = width - 3 - (right?.[0] ? size(right[0]) + 1 : 0)
  const text = cut(oneLine(label[0]), room)
  return [[icon[0] + "  ", icon[1]], [text, label[1]], ...(right ? [[" ".repeat(room - size(text) + 1) + right[0], right[1]] as Cell] : [])]
}

/** "left ........ right" across the panel. */
export const ends = (left: Cell, right: Cell): Cell[] => [
  left,
  [" ".repeat(Math.max(1, WIDTH - size(left[0]) - size(right[0]))) + right[0], right[1]],
]

/** The current time, ticking only while `every` returns an interval. */
export function useNow(every: () => number | undefined): Accessor<number> {
  const [now, setNow] = createSignal(Date.now())
  createEffect(() => {
    const interval = every()
    if (interval === undefined) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), interval)
    onCleanup(() => clearInterval(timer))
  })
  return now
}

/** Milliseconds between redraws of something that is running. */
export const frameOf = (app: App) => (app.animate() ? 50 : 1000)
