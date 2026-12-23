// OpenTUI delivers mouse events only to the node under the pointer. Features that paint without nodes need the raw
// events, so this wraps the renderer's private dispatcher once and shares it between them.

export type MouseEvent = { type: string; button: number; x: number; y: number }
/** Returns true to keep the event from OpenCode. */
type Handler = (event: MouseEvent) => boolean | void
export type Mouse = ReturnType<typeof createMouse>

export function createMouse(renderer: any) {
  const handlers = new Set<Handler>()
  const original = renderer.processSingleMouseEvent
  const own = Object.prototype.hasOwnProperty.call(renderer, "processSingleMouseEvent")
  const wrapped = function (this: any, event: MouseEvent) {
    for (const handler of handlers) if (handler(event)) return true
    return original.call(this, event)
  }
  if (typeof original === "function") renderer.processSingleMouseEvent = wrapped
  return {
    on(handler: Handler) {
      handlers.add(handler)
      return () => void handlers.delete(handler)
    },
    dispose() {
      handlers.clear()
      // After a hot reload the new instance has wrapped ours: leave the chain alone, we only pass events through.
      if (renderer.processSingleMouseEvent !== wrapped) return
      if (own) renderer.processSingleMouseEvent = original
      else delete renderer.processSingleMouseEvent
    },
  }
}
