// Helpers for features that paint over the finished frame (renderer.addPostProcessFn). That paint lands on top of
// everything, dialogs and popups included, so it has to find them and keep off.
//
// OpenCode offers no slot inside the transcript or the tabs, so this file reads OpenTUI's node tree. Everything here
// relies on internals and is written to find nothing, rather than break, when a new version moves them.
import { RGBA } from "@opentui/core"

export type Rect = { x: number; y: number; width: number; height: number }
/** panels: areas covered by windows. dim: opacity of a dialog's dark backdrop, 0 without one. */
export type Overlays = { panels: Rect[]; dim: number }
export type Buffer = ReturnType<typeof clipBuffer>
export type TranscriptRow = { id: string; y: number; height: number }

/** Edge.Right in OpenTUI's Yoga bindings. */
export const EDGE_RIGHT = 2
// Autocomplete uses 100, dialogs 3000. Smaller values occur inside the ordinary layout.
const OVERLAY_Z = 100

const children = (node: any): any[] => node?.getChildren?.() ?? []
const isScroll = (node: any) => !!node.viewport && !!node.verticalScrollBar && typeof node.scrollTo === "function"
const rect = (node: any): Rect => ({ x: node.x, y: node.y, width: node.width, height: node.height })
export const inside = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height

/** The box that holds the session's transcript and prompt, or undefined outside a session. */
export const findSessionPane = (renderer: any) => renderer.root?.findDescendantById("session-pane")

/** The transcript's scroll box. */
export function findTranscript(renderer: any): any {
  const find = (node: any): any => {
    if (!node || node.isDestroyed) return
    if (isScroll(node)) return node
    for (const child of children(node)) {
      const found = find(child)
      if (found) return found
    }
  }
  return find(findSessionPane(renderer))
}

/**
 * Mounted transcript rows, top to bottom. The ids are OpenCode's (sessionRowID in routes/session/rows.ts): a message's
 * first row carries the message id, its other parts "session-part:<message>:<part>". Other rows have arbitrary ids.
 */
export function transcriptRows(scroll: any): TranscriptRow[] {
  return children(scroll?.content)
    .filter((node) => !node.isDestroyed && node.visible !== false)
    .map((node) => ({ id: String(node.id), y: Math.trunc(node.y), height: Math.trunc(node.height) }))
}

/** Columns that hold transcript text: the viewport without its right padding, which the minimap enlarges. */
export function textBounds(scroll: any, width: number) {
  const viewport = scroll?.viewport
  if (!viewport) return { left: 0, right: width }
  const padding = Number(viewport.getPadding?.(EDGE_RIGHT)?.value)
  const left = Math.trunc(viewport.x)
  return { left, right: Math.trunc(viewport.x + viewport.width - (Number.isFinite(padding) ? padding : 0)) }
}

export function findOverlays(renderer: any): Overlays {
  const result: Overlays = { panels: [], dim: 0 }
  const visit = (node: any) => {
    for (const child of children(node)) {
      if (child.isDestroyed || child.visible === false) continue
      // Scroll boxes hold hundreds of rows and no windows.
      if (!((child.zIndex ?? 0) >= OVERLAY_Z)) {
        if (!isScroll(child)) visit(child)
        continue
      }
      const alpha = child.backgroundColor?.a ?? 0
      const full = child.width >= renderer.terminalWidth && child.height >= renderer.terminalHeight
      if (full && alpha > 0 && alpha < 1) {
        // A dialog: a translucent full-screen backdrop with the window as its child.
        result.dim = Math.max(result.dim, alpha)
        result.panels.push(...children(child).filter((panel) => panel.visible !== false).map(rect))
        continue
      }
      if (!full || alpha > 0) result.panels.push(rect(child))
      // Dialogs sit inside a permanent wrapper of zero size, so keep looking.
      if (!isScroll(child)) visit(child)
    }
  }
  if (renderer.root) visit(renderer.root)
  return result
}

/** True where a window covers the cell. An open dialog owns the mouse everywhere. */
export const covered = (overlays: Overlays, x: number, y: number) =>
  overlays.dim > 0 || overlays.panels.some((panel) => inside(panel, x, y))

/** A buffer that skips cells under windows and darkens colours under a dialog's backdrop. */
export function clipBuffer(frame: any, overlays: Overlays) {
  const shade = (color: RGBA) => {
    const k = 1 - overlays.dim
    return k === 1 ? color : RGBA.fromValues(color.r * k, color.g * k, color.b * k, 1)
  }
  const on = (row: number) => overlays.panels.filter((panel) => row >= panel.y && row < panel.y + panel.height)
  return {
    width: frame.width as number,
    height: frame.height as number,
    lines: () => new TextDecoder().decode(frame.getRealCharBytes(true)).split("\n"),
    drawText(text: string, x: number, y: number, fg: RGBA, bg: RGBA) {
      const panels = on(y)
      const front = shade(fg)
      const back = shade(bg)
      if (panels.length === 0) return void frame.drawText(text, x, y, front, back)
      Array.from(text).forEach((char, i) => {
        if (!panels.some((panel) => inside(panel, x + i, y))) frame.drawText(char, x + i, y, front, back)
      })
    },
    /** Tints an area with a translucent colour; the letters stay. Not drawn under a dialog. */
    tint(area: Rect, color: RGBA) {
      if (overlays.dim) return
      for (let row = area.y; row < area.y + area.height; row++) {
        const panels = on(row)
        if (panels.length === 0) frame.fillRect(area.x, row, area.width, 1, color)
        else
          for (let col = area.x; col < area.x + area.width; col++)
            if (!panels.some((panel) => inside(panel, col, row))) frame.fillRect(col, row, 1, 1, color)
      }
    },
  }
}
