/** @jsxImportSource @opentui/solid */
// How full the context is, and what fills it.
import { createEffect, createMemo, createSignal, Index, on, onCleanup, Show } from "solid-js"
import type { App } from "../../app.ts"
import { hex } from "../../lib/color.ts"
import { groupBuckets, percent, splitCells, type Share } from "../../lib/context-groups.ts"
import type { Cell } from "../../lib/strip.ts"
import { compact, cut, size } from "../../lib/text.ts"
import { colors, contextUsage, ends, Line, WIDTH } from "./parts.tsx"

export function ContextBlock(props: { app: App; sessionID: string }) {
  const { context } = props.app
  const { data } = context
  const color = colors(props.app)
  const [view, setView] = context.storage.store("context-block", { initial: { open: false } })
  const toggle = () => void setView((draft) => void (draft.open = !draft.open)).catch(() => {})

  const usage = createMemo(() => contextUsage(props.app, props.sessionID))

  // The server estimates the composition. Ask once per answer, not once per token.
  const [content, setContent] = createSignal<{ shares: Share[]; trigger?: number }>()
  let asked = 0
  createEffect(on(() => props.sessionID, () => setContent(undefined), { defer: true }))
  createEffect(() => {
    const { sessionID } = props
    if (usage()?.used === undefined) return
    const turn = ++asked
    const timer = setTimeout(async () => {
      // Experimental endpoint: without it the block shows the first bar only.
      const info = await Promise.resolve()
        .then(() => context.client.experimental.session.contextUsage({ sessionID }))
        .catch(() => undefined)
      if (turn !== asked) return
      const shares = groupBuckets(info?.buckets ?? [])
      setContent(shares.length > 0 ? { shares, trigger: info?.window.compactionTrigger } : undefined)
    }, 300)
    onCleanup(() => clearTimeout(timer))
  })

  const share = () => Math.min(1, usage()!.used / (usage()!.limit || Infinity))
  const level = () => color.level(share())
  const fill = (): Cell[] => {
    const halves = Math.max(1, Math.round(share() * WIDTH * 2))
    const line = "━".repeat(Math.floor(halves / 2)) + (halves % 2 ? "╸" : "")
    const rest = "─".repeat(WIDTH - size(line))
    // "┊" marks where OpenCode compacts the context by itself.
    const trigger = content()?.trigger
    const mark = trigger ? Math.round((trigger / usage()!.limit!) * WIDTH) - size(line) : -1
    if (mark < 0 || mark >= rest.length) return [[line, level()], [rest, color.faint()]]
    return [
      [line, level()],
      [rest.slice(0, mark), color.faint()],
      ["┊", color.muted()],
      [rest.slice(mark + 1), color.faint()],
    ]
  }
  const composition = (): Cell[] => {
    const { shares } = content()!
    const cells = splitCells(shares.map((part) => part.share), WIDTH)
    const last = cells.findLastIndex((count) => count > 0)
    // Each part ends in a half line, so half a cell stays dark between two groups.
    return shares.map((part, i) => [
      cells[i] === 0 ? "" : i === last ? "━".repeat(cells[i]) : "━".repeat(cells[i] - 1) + "╸",
      hex(part.color),
    ])
  }
  const largest = createMemo(() => [...(content()?.shares ?? [])].sort((a, b) => b.tokens - a.tokens))
  const legend = (): Cell[] => {
    const cells: Cell[] = []
    let room = WIDTH
    for (const part of largest().slice(0, 3)) {
      const mark = cells.length > 0 ? " ■ " : "■ "
      const text = `${part.short} ${percent(part.share)}`
      if (size(mark) + size(text) > room) break
      cells.push([mark, hex(part.color)], [text, color.muted()])
      room -= size(mark) + size(text)
    }
    return cells
  }
  const listed = (part: Share): Cell[] => {
    const right = `${compact(part.tokens).padStart(6)} ${percent(part.share).padStart(4)}`
    const name = cut(part.name, WIDTH - 3 - size(right))
    return [
      ["■ ", hex(part.color)],
      [name, color.base()],
      [" ".repeat(WIDTH - 2 - size(name) - size(right)) + right, color.muted()],
    ]
  }
  const numbers = () => {
    const { used, limit } = usage()!
    return limit ? `${compact(used)} / ${compact(limit)}` : compact(used)
  }
  const extras = () => {
    const cost = data.session.cost(props.sessionID)
    return [`${Math.round(usage()!.cached * 100)}% cached`, ...(cost > 0 ? [`$${cost.toFixed(2)}`] : [])].join(" · ")
  }

  return (
    <Show when={usage()}>
      <box onMouseUp={toggle}>
        <Line cells={ends(["Context", color.base()], [numbers(), color.muted()])} />
        <Show when={usage()!.limit}>
          <Line cells={fill()} />
        </Show>
        <Line cells={ends([usage()!.limit ? percent(share()) : "", level()], [extras(), color.muted()])} />
        <Show when={content()}>
          <Line cells={composition()} />
          <Show when={view.open} fallback={<Line cells={legend()} />}>
            <Index each={largest()}>{(part) => <Line cells={listed(part())} />}</Index>
          </Show>
        </Show>
      </box>
    </Show>
  )
}
