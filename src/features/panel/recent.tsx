/** @jsxImportSource @opentui/solid */
// The start screen has no session, so its panel lists recent ones in the same folder.
import { createEffect, createSignal, For, onCleanup, Show } from "solid-js"
import type { App } from "../../app.ts"
import { hex } from "../../lib/color.ts"
import { COLOR } from "../../lib/icons.ts"
import { ago, cut } from "../../lib/text.ts"
import { colors, Line, row, WIDTH } from "./parts.tsx"

const SHOWN = 8

export function RecentSessions(props: { app: App }) {
  const { context } = props.app
  const { data, ui } = context
  const color = colors(props.app)
  const location = () => context.location ?? data.location.default()
  const [recent, setRecent] = createSignal<any[]>([])
  createEffect(() => {
    let current = true
    onCleanup(() => (current = false))
    context.client.session
      .list({ limit: SHOWN, order: "desc", parentID: null, directory: location()?.directory })
      .then((page) => current && setRecent([...page.data]))
      .catch(() => {})
  })
  const folder = () => String(location()?.directory ?? "").split(/[\\/]/).filter(Boolean).at(-1) ?? ""
  const cells = (session: any) => {
    const running = data.session.status(session.id) === "running"
    return row({
      icon: running ? ["●", hex(COLOR.agent)] : ["·", color.faint()],
      label: [session.title ?? "New session", color.muted()],
      right: [running ? "running" : ago(session.time.updated), color.faint()],
    })
  }
  return (
    <>
      <box>
        <text fg={color.base()}>
          <b>New session</b>
        </text>
        <text wrapMode="none" fg={color.muted()}>
          {cut(folder(), WIDTH)}
        </text>
      </box>
      <Show when={recent().length > 0}>
        <box>
          <text fg={color.base()}>Recent</text>
          <For each={recent()}>
            {(session) => (
              <Line
                cells={cells(session)}
                onMouseUp={() => ui.router.navigate({ type: "session", sessionID: session.id })}
              />
            )}
          </For>
        </box>
      </Show>
    </>
  )
}
