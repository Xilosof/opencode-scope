// A map of the conversation between the text and the scroll bar. Click a row to go there.
//
// There is no slot beside the transcript. The feature widens the right padding of its viewport, so the text wraps
// earlier, and paints the map over the freed columns.
import { onCleanup } from "solid-js"
import type { Feature } from "../../app.ts"
import { hex, mix } from "../../lib/color.ts"
import { ANSWER_COLOR, ERROR_COLOR, USER_COLOR } from "../../lib/icons.ts"
import { covered, EDGE_RIGHT, findSessionPane, findTranscript, inside, type Overlays, type Rect } from "../../lib/screen.ts"
import { answerRows, turnsOf, type Answer, type Turn } from "../../lib/turns.ts"
import { answerRow, createJump, mountedRows, turnRow } from "./jump.ts"
import { paintOverview } from "./overview.ts"
import { STYLES, type Cell } from "./styles.ts"

const MIN_TEXT = 60
const MAP_EASE_MS = 90
const RETRY_MS = 5000

type Hit = { area: Rect; turn: number; answer?: Answer }
type Span = { from: number; to: number }

export const minimap: Feature = (app) => {
  const { context, renderer } = app
  const live = app.liveSwitch()
  const jump = createJump(app, live)
  const owner = Symbol("scope-minimap")
  let scroll: any
  let on = false
  let hits: Hit[] = []
  let turns: Turn[] = []
  let mouse: { x: number; y: number } | undefined
  let overlays: Overlays = { panels: [], dim: 0 }
  // How many of the map's rows are scrolled off its top: the goal, and what is on screen while easing towards it.
  let offset = 0
  let shown: number | undefined
  let paintedAt = 0
  let session = ""

  const style = () => STYLES[app.get("minimapStyle")]
  const width = () => (app.get("minimapStyle") === "marks" ? 1 : (style()?.width ?? app.get("minimapWidth")))
  /** OpenCode's own padding: one column while the scroll bar shows. */
  const ownPadding = () => (scroll?.verticalScrollBar?.visible ? 1 : 0)
  const reserve = () => width() + 1

  // ---------- history ----------

  // OpenCode opens a session with its last page and loads the rest while scrolling up. The map wants all of it. Load
  // only while the chat rests at the end: rows added above then move nothing on screen.
  let loading: { sessionID: string; stop: AbortController } | undefined
  let retryAt = 0
  const loadHistory = (sessionID: string, now: number) => {
    const store = context.data.session.message as any // more() and loadMore() exist but are not in the public types
    if (typeof store.loadMore !== "function" || typeof store.more !== "function") return
    const atEnd = scroll.scrollTop >= scroll.scrollHeight - scroll.viewport.height - 1
    if (loading) {
      if (!atEnd || loading.sessionID !== sessionID) loading.stop.abort()
      return
    }
    if (!atEnd || jump.busy() || now < retryAt || !store.more(sessionID)) return
    const stop = new AbortController()
    loading = { sessionID, stop }
    Promise.resolve(store.loadMore(sessionID, { all: true, signal: stop.signal }))
      .catch(() => (retryAt = performance.now() + RETRY_MS))
      .finally(() => (loading = undefined))
  }

  // ---------- layout ----------

  app.onFrame("minimap", () => {
    const pane = findSessionPane(renderer)
    if (!pane) scroll = undefined
    else if (!scroll || scroll.isDestroyed) scroll = findTranscript(renderer)
    const route = context.ui.router.current()
    if (!scroll || route.type !== "session") return void (on = false)
    const now = performance.now()
    jump.step(scroll, now)
    loadHistory(route.sessionID, now)
    on = scroll.viewport.width - ownPadding() - reserve() >= MIN_TEXT
    // Compare with the real padding every frame: OpenCode may set it again at any time.
    const wanted = ownPadding() + (on ? reserve() : 0)
    if (scroll.viewport.getPadding?.(EDGE_RIGHT)?.value !== wanted) scroll.viewport.paddingRight = wanted
    // On a hot reload the old instance unloads after the new one has started and must not reset its padding.
    scroll.viewport.scopeMinimapOwner = owner
  })
  onCleanup(() => {
    if (!scroll || scroll.isDestroyed || scroll.viewport.scopeMinimapOwner !== owner) return
    scroll.viewport.paddingRight = ownPadding()
    delete scroll.viewport.scopeMinimapOwner
  })

  // ---------- painting ----------

  app.onPaint("minimap", (buffer, windows) => {
    overlays = windows
    hits = []
    if (mouse && covered(overlays, mouse.x, mouse.y)) mouse = undefined
    const route = context.ui.router.current()
    if (!on || !scroll || scroll.isDestroyed || route.type !== "session") return
    const { viewport } = scroll
    const right = Math.trunc(viewport.x + viewport.width) - ownPadding()
    const area: Rect = {
      x: right - width(),
      y: Math.trunc(viewport.y),
      width: width(),
      height: Math.trunc(viewport.height),
    }
    const messages = context.data.session.message.list(route.sessionID) ?? []
    const { theme } = context
    const bg = theme.background.base
    const { base, muted, faint } = theme.text
    const map = style()
    if (!map) {
      const textWidth = Math.max(10, Math.trunc(viewport.width) - ownPadding() - reserve())
      const dots = app.get("minimapStyle") === "braille"
      return paintOverview({ buffer, area, messages, textWidth, scroll, dots, colors: { bg, base, faint } })
    }

    if (session !== route.sessionID) {
      session = route.sessionID
      shown = undefined
      jump.cancel()
    }
    turns = turnsOf(messages)
    if (turns.length === 0) return
    const now = performance.now()
    const left = Math.trunc(viewport.x)
    jump.paintFlash(buffer, { ...area, x: left, width: area.x - 1 - left }, now)

    // Real positions, not text: two messages in a session can start alike.
    const rows = mountedRows(scroll)
    const visible = (row?: { y: number; height: number }) =>
      !!row && row.y < area.y + area.height && row.y + row.height > area.y

    const mode = app.get("minimapAnswers")
    const userRows = map.rows ?? 1
    let total = 0
    const entries = turns.map((turn, index) => {
      const answers = answerRows(turn, mode)
      const gap = map.connected && mode === "off" && index < turns.length - 1 ? 1 : 0
      const entry = { turn, index, answers, gap, start: total, rows: userRows + answers.length + gap }
      total += entry.rows
      return entry
    })

    // The zone: map rows of everything on screen. With only tool calls on screen, the nearest message above.
    let zone: Span | undefined
    let above: Span | undefined
    for (const { turn, answers, start } of entries) {
      const mark = (row: { y: number; height: number } | undefined, span: Span) => {
        if (visible(row)) zone = { from: zone?.from ?? span.from, to: span.to }
        else if (row && row.y < area.y) above = span
      }
      mark(turnRow(rows, turn), { from: start, to: start + userRows - 1 })
      answers.forEach(({ answer }, i) => {
        const at = start + userRows + i
        mark(answerRow(rows, answer), { from: at, to: at })
      })
    }
    zone ??= above

    // Keep the zone in the middle until the map reaches its own start or end.
    if (zone) offset = Math.round((zone.from + zone.to + 1 - area.height) / 2)
    offset = Math.max(0, Math.min(offset, total - area.height))
    if (shown === undefined || !app.animate()) shown = offset
    shown += (offset - shown) * (1 - Math.exp(-(now - paintedAt) / MAP_EASE_MS))
    paintedAt = now
    if (Math.abs(offset - shown) < 0.5) shown = offset
    else renderer.requestRender()
    const origin = area.y - Math.round(shown)

    const zoneBg = mix(bg, base, 0.07)
    const hoverBg = mix(bg, base, 0.14)
    const inZone = (row: number) => !!zone && row >= zone.from && row <= zone.to
    const draw = (text: string, x: number, row: number, fg: typeof bg, back: typeof bg) => {
      const y = origin + row
      if (y >= area.y && y < area.y + area.height) buffer.drawText(text, x, y, fg, back)
    }
    const user = hex(USER_COLOR)
    if (zone)
      for (let row = zone.from; row <= zone.to; row++)
        draw(row === zone.from ? "▶" : "┃", area.x - 1, row, row === zone.from ? user : mix(bg, user, 0.5), bg)

    const colors = { base, muted, faint, error: hex(ERROR_COLOR), user, answer: hex(ANSWER_COLOR) }
    for (const { turn, index, answers, gap, start, rows: height } of entries) {
      if (origin + start + height <= area.y || origin + start >= area.y + area.height) continue
      const seen = visible(turnRow(rows, turn))
      const cellAt = (row: number, count: number, isVisible: boolean, answer?: Answer): Cell => {
        const top = Math.max(area.y, origin + row)
        const bottom = Math.min(area.y + area.height, origin + row + count)
        const hit: Hit = { area: { ...area, y: top, height: bottom - top }, turn: index, answer }
        if (bottom > top) hits.push(hit)
        const hover = !!mouse && inside(hit.area, mouse.x, mouse.y)
        const back = (at: number) => (hover ? hoverBg : inZone(at) ? zoneBg : bg)
        for (let i = 0; i < count; i++) if (back(row + i) !== bg) draw(" ".repeat(area.width), area.x, row + i, base, back(row + i))
        return {
          width: area.width,
          index,
          count: turns.length,
          visible: isVisible,
          hover,
          colors,
          dim: (color, amount) => mix(bg, color, amount),
          put: (text, x, fg, line = 0) => draw(text, area.x + x, row + line, fg, back(row + line)),
        }
      }
      map.user(cellAt(start, userRows, seen), turn)
      answers.forEach((row, i) =>
        map.answer(cellAt(start + userRows + i, 1, visible(answerRow(rows, row.answer)), row.answer), row, seen),
      )
      if (gap) draw("│", area.x, start + userRows, seen ? mix(bg, user, 0.6) : faint, bg)
    }
  })

  onCleanup(
    app.mouse.on((event) => {
      mouse = { x: event.x, y: event.y }
      if (event.button !== 0 || event.type !== "up" || covered(overlays, event.x, event.y)) return
      const hit = hits.find(({ area }) => inside(area, event.x, event.y))
      if (!hit || !scroll || scroll.isDestroyed) return
      jump.to(scroll, turns, hit.turn, hit.answer)
      return true
    }),
  )
}
