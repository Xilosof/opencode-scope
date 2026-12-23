/** @jsxImportSource @opentui/solid */
// Running background commands and jobs. A finished one stays for a minute with its result.
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import type { App } from "../../app.ts"
import { hex, mix, pulse } from "../../lib/color.ts"
import { COLOR } from "../../lib/icons.ts"
import type { Cell } from "../../lib/strip.ts"
import { duration } from "../../lib/text.ts"
import { colors, frameOf, Line, row, useNow } from "./parts.tsx"

const LINGER_MS = 60_000

export function BackgroundBlock(props: { app: App; sessionID: string }) {
  const { app } = props
  const { data } = app.context
  const color = colors(app)
  const jobs = createMemo(() => (data.job.list(props.sessionID) as any[]).filter((job) => job.kind !== "subagent"))

  // OpenCode forgets a job as soon as it ends, and reports a command's exit code only in this event.
  const [exits, setExits] = createSignal<Record<string, { status: string; exit?: number }>>({})
  onCleanup(
    data.on("shell.exited", ({ data: shell }) =>
      setExits((all) => ({ ...all, [shell.id]: { status: shell.status, exit: shell.exit } })),
    ),
  )
  const [ended, setEnded] = createSignal<{ job: any; at: number }[]>([])
  let previous: { sessionID: string; jobs: any[] } | undefined
  createEffect(() => {
    const { sessionID } = props
    const list = jobs().map((job) => ({ ...job }))
    const gone = previous?.sessionID === sessionID ? previous.jobs.filter((job) => !list.some((item) => item.id === job.id)) : []
    if (previous && previous.sessionID !== sessionID) setEnded([])
    previous = { sessionID, jobs: list }
    if (gone.length > 0) setEnded((items) => [...items, ...gone.map((job) => ({ job, at: Date.now() }))])
  })
  const now = useNow(() => (jobs().length > 0 ? frameOf(app) : ended().length > 0 ? 1000 : undefined))
  createEffect(() => {
    const at = now()
    if (ended().some((item) => at - item.at > LINGER_MS))
      setEnded((items) => items.filter((item) => at - item.at <= LINGER_MS))
  })

  const label = (job: any): string =>
    job.command ?? job.title ?? (job.path ? String(job.path).split(/[\\/]/).at(-1) : job.kind)
  const kind = (job: any) => (job.kind === "shell" ? "shell" : "tool")
  const result = (job: any): [mark: Cell, text: string] => {
    const shell = exits()[job.shellID]
    if (shell?.status === "killed" || shell?.status === "timeout") return [["■", color.warn()], shell.status]
    // Unknown result: do not pass it off as success.
    if (shell?.exit === undefined) return [["·", color.muted()], "ended"]
    return shell.exit === 0 ? [["✓", color.good()], "done"] : [["✗", color.bad()], `exit ${shell.exit}`]
  }

  return (
    <Show when={jobs().length + ended().length > 0}>
      <box>
        <text fg={color.base()}>Background</text>
        <For each={jobs().map((job) => job.id as string)}>
          {(id) => {
            const job = createMemo((last: any) => jobs().find((item) => item.id === id) ?? last)
            const alive = () => mix(color.faint(), hex(COLOR[kind(job())]), 0.4 + 0.6 * pulse(now(), app.animate()))
            return (
              <Line
                cells={row({
                  icon: [app.icons().glyph[kind(job())], alive()],
                  label: [label(job()), color.base()],
                  right: [duration(now() - job().time.started), color.muted()],
                })}
              />
            )
          }}
        </For>
        <For each={ended()}>
          {({ job }) => (
            <Line
              cells={row({
                icon: result(job)[0],
                label: [label(job), color.muted()],
                right: [result(job)[1], color.muted()],
              })}
            />
          )}
        </For>
      </box>
    </Show>
  )
}
