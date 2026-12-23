/** @jsxImportSource @opentui/solid */
// While a session works, its vertical tab shows a strip of tool calls instead of the folder, a pulsing bar and a
// spinner. OpenCode's own light sweep is switched off for that time. Idle tabs, and tabs that wait for an answer,
// keep OpenCode's look.
import { onCleanup } from "solid-js"
import type { Feature } from "../app.ts"
import { sessionItems } from "../lib/activity.ts"
import { hex, mix, pulse } from "../lib/color.ts"
import { USER_COLOR } from "../lib/icons.ts"
import { spin, strip } from "../lib/strip.ts"

const TEXT_AT = 3 // the column where OpenCode writes the title and the folder

export const workingTabs: Feature = (app) => {
  const { context, renderer } = app
  const live = app.liveSwitch()
  const requested = new Set<string>()
  const shown = new Set<string>()
  const born = new Map<string, number>()
  const silenced = new Set<any>() // sweep nodes that we switched off
  let anchor: any

  const restore = (keep = new Set<any>()) => {
    for (const node of silenced) {
      if (keep.has(node)) continue
      silenced.delete(node)
      if (!node.isDestroyed) node.enabled = true
    }
  }
  const sweeps = (node: any): any[] =>
    (node.getChildren?.() ?? []).flatMap((child: any) =>
      String(child.id).startsWith("tab_pulse") ? [child] : sweeps(child),
    )

  /** The tab boxes in order, with their busy state; undefined unless the tabs are a vertical column. */
  const readTabs = () => {
    const column = anchor?.parent
    const rail = column?.parent?.getChildren()[0]
    if (!rail || rail === column) return
    const scroll = rail.getChildren().find((node: any) => node.viewport && node.content)
    const boxes: any[] = (scroll?.content.getChildren()[0]?.getChildren() ?? []).filter((node: any) => sweeps(node).length)
    const tabs = context.ui.tabs.list()
    // Mid-change the counts can differ for a frame.
    if (boxes.length === 0 || boxes.length !== tabs.length) return
    return { boxes, tabs, busy: tabs.map((tab) => tab.busy && !tab.attention), viewport: scroll.viewport }
  }

  app.onFrame("working tabs", () => {
    const state = readTabs()
    const keep = new Set<any>()
    state?.boxes.forEach((box, i) => {
      for (const node of sweeps(box)) {
        // The line above a tab carries its own sweep and the previous tab's.
        const above = node.y < box.y
        if (!state.busy[i] && !(above && state.busy[i - 1])) continue
        if (!silenced.has(node) && node._enabled === false) continue // off already: the user has no animations
        silenced.add(node)
        keep.add(node)
        node.enabled = false
      }
    })
    restore(keep)
    live(!!state?.busy.some(Boolean))
  })

  app.onPaint("working tabs", (buffer) => {
    const state = readTabs()
    if (!state) return
    const now = Date.now()
    const animate = app.animate()
    const { theme } = context
    const accent = hex(USER_COLOR)
    const { y: top, height } = state.viewport
    state.tabs.forEach(({ sessionID }, i) => {
      if (!state.busy[i]) return
      const box = state.boxes[i]
      const own = box.backgroundColor
      const bg = own?.a > 0 ? own : theme.background.raised.base
      const put = (text: string, x: number, row: number, fg = accent) => {
        const y = box.y + row
        if (y >= top && y < top + height) buffer.drawText(text, box.x + x, y, fg, bg)
      }
      // OpenCode keeps no messages for sessions that are not open until someone asks.
      if (!requested.has(sessionID)) {
        requested.add(sessionID)
        context.data.session.message.sync(sessionID).catch(() => requested.delete(sessionID))
      }
      const items = sessionItems(context.data.session.message.list(sessionID) ?? [], true)
      for (const item of items) if (!born.has(item.key)) born.set(item.key, shown.has(sessionID) ? now : 0)
      if (items.length > 0) shown.add(sessionID)

      const bar = mix(mix(bg, accent, 0.35), accent, pulse(now, animate))
      put("┃", 0, 0, bar)
      put("┃", 0, 1, bar)
      const icons = app.icons()
      put(spin(icons, now, animate) + " ", 1, 0)
      if (items.length === 0) return
      const separator = mix(bg, theme.text.muted, 0.5)
      const width = box.width - TEXT_AT - 1
      strip({ items, born, now, width, bg, separator, icons, animate }).forEach(([text, fg], x) =>
        put(text, TEXT_AT + x, 1, fg),
      )
    })
  })

  onCleanup(
    context.ui.slot({
      append: "app",
      render: () => <box ref={(node: any) => (anchor = node)} position="absolute" width={0} height={0} />,
    }),
  )
  onCleanup(() => restore())
}
