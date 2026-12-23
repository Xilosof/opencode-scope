// Replaces the "+ 6 commands, 1 edit" line in the chat with an icon for every call, in order.
import type { RGBA } from "@opentui/core"
import { onCleanup } from "solid-js"
import type { Feature } from "../app.ts"
import type { Item } from "../lib/activity.ts"
import { easeOut, hex, mix, pulse, WHITE } from "../lib/color.ts"
import { COLOR, ERROR_COLOR } from "../lib/icons.ts"
import { buildRuns, locate, type Placement, type Run } from "../lib/runs.ts"
import { covered, findTranscript, textBounds, transcriptRows, type Buffer } from "../lib/screen.ts"
import { FLASH_MS, SHIFT_MS, SLOT, spin } from "../lib/strip.ts"
import { oneLine, preciseDuration, size } from "../lib/text.ts"

const MAX_WIDTH = 80
const FLY_MS = 380
const TOOLTIP_WIDTH = 100

export const activityStrip: Feature = (app) => {
  const { context, renderer } = app
  const live = app.liveSwitch()
  const born = new Map<string, number>()
  const opened = new Set<string>()
  let transcript: any
  let placed: { at: string; placements: Placement[] } | undefined
  let mouse: { x: number; y: number } | undefined
  let hovered: { item: Item; x: number; y: number } | undefined

  onCleanup(app.mouse.on((event) => void (mouse = { x: event.x, y: event.y })))

  const drawTooltip = (buffer: Buffer, target: NonNullable<typeof hovered>, bounds: { left: number; right: number }) => {
    const { theme } = context
    const { item } = target
    const bg = theme.background.raised.high
    const end = item.ended ?? (item.status === "active" ? Date.now() : undefined)
    const time = item.started !== undefined && end !== undefined ? preciseDuration(end - item.started) : ""
    const segments: [string, RGBA][] = [
      [` ${item.name} `, hex(item.status === "error" ? ERROR_COLOR : COLOR[item.kind])],
      [oneLine(item.detail), theme.text.base],
      [time ? `  ${time}${item.status === "active" ? "…" : ""}` : "", theme.text.muted],
      [item.error ? `  ✗ ${oneLine(item.error)}` : "", hex(ERROR_COLOR)],
      [" ", theme.text.base],
    ]
    const length = () => segments.reduce((sum, [text]) => sum + size(text), 0)
    const room = Math.min(TOOLTIP_WIDTH, bounds.right - bounds.left)
    // Shorten the command or path first, and keep the rest.
    if (length() > room) {
      const detail = Array.from(segments[1][0])
      segments[1][0] = detail.slice(0, Math.max(0, detail.length - (length() - room + 1))).join("") + "…"
    }
    const y = target.y > 0 ? target.y - 1 : target.y + 1
    let x = Math.max(bounds.left, Math.min(target.x - 1, bounds.right - length()))
    for (const [text, fg] of segments) {
      const visible = Array.from(text).slice(0, Math.max(0, bounds.right - x)).join("")
      if (visible) buffer.drawText(visible, x, y, fg, bg)
      x += size(text)
    }
  }

  const drawRun = (buffer: Buffer, { run, x, y, width }: Placement, now: number) => {
    const { theme } = context
    const bg = theme.background.base
    const dim = theme.text.muted
    const icons = app.icons()
    const animate = app.animate()
    const fly = animate && app.get("stripEntrance") === "fly"
    const { items } = run
    buffer.drawText(" ".repeat(width), x, y, dim, bg)

    const age = (item: Item) => (animate ? now - (born.get(item.key) ?? -Infinity) : Infinity)
    const capacity = Math.max(1, Math.floor((width - 2) / SLOT))
    const first = Math.max(0, items.length - capacity)
    const latest = items[items.length - 1]
    const shift = first > 0 ? Math.round(SLOT * (1 - easeOut(age(latest) / SHIFT_MS))) : 0

    for (let index = Math.max(0, first - 1); index < items.length; index++) {
      const item = items[index]
      let offset = (index - first) * SLOT + shift
      if (fly && age(item) < FLY_MS)
        offset = Math.round(offset + (width - 2 - offset) * (1 - easeOut(age(item) / FLY_MS)))
      if (offset < 0 || offset > width - 2) continue

      const full = hex(item.status === "error" ? ERROR_COLOR : COLOR[item.kind])
      let color = mix(hex(WHITE), full, easeOut(age(item) / FLASH_MS))
      if (item.status === "active") color = mix(mix(bg, color, 0.35), color, pulse(now, animate))
      // The left edge fades when older icons are cut off.
      if (first > 0 && offset < SLOT * 2) color = mix(bg, color, 0.25 + 0.75 * (offset / (SLOT * 2)))
      const at = x + offset
      if (mouse && mouse.y === y && mouse.x >= at && mouse.x <= at + 1) {
        color = full
        hovered = { item, x: at, y }
      }
      buffer.drawText(icons.glyph[item.kind], at, y, color, bg)
      if (item !== latest && offset + 2 <= width - 1) buffer.drawText("›", at + 2, y, dim, bg)
      if (item === latest && item.status === "active" && offset + 3 <= width - 1)
        buffer.drawText(spin(icons, now, animate), at + 2, y, color, bg)
    }
  }

  const animating = (runs: readonly Run[], now: number) =>
    runs.some((run) => run.items.at(-1)?.status === "active" || now - (born.get(run.items.at(-1)!.key) ?? 0) < FLASH_MS)

  app.onPaint("activity strip", (buffer, overlays) => {
    const now = performance.now()
    hovered = undefined
    if (mouse && covered(overlays, mouse.x, mouse.y)) mouse = undefined
    const route = context.ui.router.current()
    if (route.type !== "session") return live(false)
    if (!transcript || transcript.isDestroyed) transcript = findTranscript(renderer)
    if (!transcript) return live(false)

    // Rebuilt for every frame: the runs and the text on screen must come from the same state.
    const messages = context.data.session.message.list(route.sessionID) ?? []
    const runs = buildRuns(messages)
    // Icons that were there when the session opened do not animate.
    const opening = !opened.has(route.sessionID)
    if (messages.length > 0) opened.add(route.sessionID)
    for (const run of runs)
      for (const item of run.items) if (!born.has(item.key)) born.set(item.key, opening ? -Infinity : now)
    live(app.animate() && animating(runs.slice(-1), now))

    const order = new Map(messages.map((message, index) => [message.id as string, index]))
    const bounds = textBounds(transcript, buffer.width)
    const rows = transcriptRows(transcript)
    const at = rows.map((row) => `${row.id}@${row.y}`).join()
    // A dialog covers part of the lines this looks for. While nothing moves below it, keep the places found before.
    const placements =
      overlays.dim > 0 && placed?.at === at
        ? placed.placements
        : locate({
            lines: buffer.lines(),
            runs,
            rows,
            order: (id) => order.get(/^session-part:([^:]+):/.exec(id)?.[1] ?? id),
            maxWidth: MAX_WIDTH,
          })
    placed = { at, placements }
    for (const placement of placements)
      drawRun(buffer, { ...placement, width: Math.min(placement.width, bounds.right - placement.x) }, now)
    if (hovered && app.get("stripTooltip")) drawTooltip(buffer, hovered, bounds)
  })
}
