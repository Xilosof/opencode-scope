/** @jsxImportSource @opentui/solid */
// A live card for each running subagent, then the latest finished ones as a plain list.
import { createMemo, createSignal, For, Show } from "solid-js"
import type { App } from "../../app.ts"
import { sessionItems } from "../../lib/activity.ts"
import { hex, mix, pulse } from "../../lib/color.ts"
import { COLOR } from "../../lib/icons.ts"
import { strip, type Born, type Cell } from "../../lib/strip.ts"
import { cut, duration, fit, oneLine, rounded, size } from "../../lib/text.ts"
import { colors, contextUsage, frameOf, Line, row, useNow, WIDTH } from "./parts.tsx"

const FINISHED_SHOWN = 3
const COMPACT_FROM = 4
const CARD = WIDTH - 3 // the bar on the left and one blank on each side

// Outlive the component: switching sessions must not replay animations or ask for messages again.
const born: Born = new Map()
const requested = new Set<string>()

/** `current` is the subagent whose session is open. */
export function SubagentsBlock(props: { app: App; sessionID: string; current?: string }) {
  const { app } = props
  const { data, ui } = app.context
  const color = colors(app)
  const accent = hex(COLOR.agent)

  const jobs = createMemo(() => data.job.list(data.session.root(props.sessionID)))
  const jobOf = (id: string) => jobs().find((job) => job.kind === "subagent" && job.childSessionID === id)
  const children = createMemo(() =>
    data.session.list().filter((session) => {
      const seen = new Set<string>()
      for (let id = session.parentID; id && !seen.has(id); id = data.session.get(id)?.parentID) {
        if (id === props.sessionID) return true
        seen.add(id)
      }
      return false
    }),
  )
  const isRunning = (id: string) => data.session.status(id) === "running" || !!jobOf(id)
  // Lists of ids, so rows are not rebuilt whenever a session's data changes.
  const running = createMemo(() =>
    children()
      .filter((session) => isRunning(session.id))
      .sort((a, b) => a.time.created - b.time.created)
      .map((session) => session.id as string),
  )
  const finished = createMemo(() =>
    children()
      .filter((session) => !isRunning(session.id))
      .sort((a, b) => (b.time.idle ?? b.time.updated) - (a.time.idle ?? a.time.updated))
      .map((session) => session.id as string),
  )
  const listed = createMemo(() => {
    const list = finished().slice(0, FINISHED_SHOWN)
    const { current } = props
    return current && finished().includes(current) && !list.includes(current) ? [...list, current] : list
  })
  const compact = () => {
    const cards = app.get("subagentCards")
    return cards === "compact" || (cards === "auto" && running().length >= COMPACT_FROM)
  }
  const now = useNow(() => (running().length > 0 ? frameOf(app) : undefined))
  const open = (sessionID: string) => ui.router.navigate({ type: "session", sessionID })
  const title = (id: string) => {
    const session = data.session.get(id)
    const job = jobOf(id)
    const named = (session?.title ?? "").replace(/\s*\(?@\w+ subagent\)?/, "")
    return (job?.kind === "subagent" && job.description) || named || session?.agent || "subagent"
  }

  function Card(card: { id: string }) {
    // OpenCode neither stores nor updates messages of a session nobody asked for.
    if (!requested.has(card.id)) {
      requested.add(card.id)
      data.session.message.sync(card.id).catch(() => requested.delete(card.id))
    }
    const session = createMemo(() => data.session.get(card.id))
    let shown = false
    const items = createMemo(() => {
      const list = sessionItems(data.session.message.list(card.id) ?? [])
      for (const item of list) if (!born.has(item.key)) born.set(item.key, shown ? Date.now() : 0)
      shown ||= list.length > 0
      return list
    })
    const action = () => {
      const last = items().at(-1)
      if (!last) return "starting…"
      if (last.status === "active") return `${last.name} ${last.detail}`
      const message = data.session.message.list(card.id)?.at(-1) as any
      return message?.content?.at(-1)?.type === "text" ? "writing…" : "waiting for the model…"
    }
    const [hover, setHover] = createSignal(false)
    const background = () => {
      const { high } = app.context.theme.background.raised
      return hover() ? mix(high, color.base(), 0.06) : high
    }
    const alive = () => mix(color.faint(), accent, 0.4 + 0.6 * pulse(now(), app.animate()))
    const started = () => session()!.time.busy ?? session()!.time.created
    const usage = createMemo(() => contextUsage(app, card.id))
    /** "5K / 200K", the caption of the line under the card. It ends the card's last row. */
    const filled = () => {
      const { used, limit } = usage() ?? {}
      if (used === undefined) return ""
      return limit ? `${rounded(used)} / ${rounded(limit)}` : rounded(used)
    }
    const beside = () => CARD - (filled() ? size(filled()) + 1 : 0)
    const caption = (): Cell => [filled() ? ` ${filled()}` : "", color.muted()]
    // A thin line under the card shows how full the subagent's context is. The rest of its row is the gap.
    const gauge = (): Cell[] => {
      const { used = 0, limit } = usage() ?? {}
      const share = limit ? Math.min(1, used / limit) : 0
      const cells = share > 0 ? Math.max(1, Math.round(share * WIDTH)) : 0
      return [
        ["▔".repeat(cells), color.level(share)],
        ["▔".repeat(WIDTH - cells), mix(app.context.theme.background.raised.high, color.muted(), 0.3)],
      ]
    }
    return (
      <Show when={session()}>
        <box>
          <box
            border={["left"]}
            borderStyle="heavy"
            borderColor={alive()}
            backgroundColor={background()}
            paddingLeft={1}
            paddingRight={1}
            onMouseUp={() => open(card.id)}
            onMouseOver={() => setHover(true)}
            onMouseOut={() => setHover(false)}
          >
            <Line
              cells={row(
                {
                  icon: [app.icons().glyph.agent, alive()],
                  label: [title(card.id), card.id === props.current ? accent : color.base()],
                  right: [duration(now() - started()), color.muted()],
                },
                CARD,
              )}
            />
            <Show when={items().length > 0 || (compact() && filled())}>
              <Line
                cells={[
                  ...strip({
                    items: items(),
                    born,
                    now: now(),
                    width: compact() ? beside() : CARD,
                    bg: background(),
                    separator: color.faint(),
                    icons: app.icons(),
                    animate: app.animate(),
                    spinner: true,
                  }),
                  ...(compact() ? [caption()] : []),
                ]}
              />
            </Show>
            <Show when={!compact()}>
              <Line cells={[[fit(oneLine(action()), beside()), color.muted()], caption()]} />
            </Show>
          </box>
          <Line cells={gauge()} />
        </box>
      </Show>
    )
  }

  function Finished(item: { id: string }) {
    const session = createMemo(() => data.session.get(item.id))
    const mark = (): Cell => {
      if (session()!.outcome === "failed") return ["✗", color.bad()]
      if (session()!.outcome === "interrupted") return ["■", color.warn()]
      return ["✓", color.good()]
    }
    const spent = () => {
      const { busy, created, idle } = session()!.time
      return idle ? duration(idle - (busy ?? created)) : ""
    }
    return (
      <Show when={session()}>
        <Line
          onMouseUp={() => open(item.id)}
          cells={row({
            icon: mark(),
            label: [title(item.id), item.id === props.current ? color.base() : color.muted()],
            right: [spent(), color.faint()],
          })}
        />
      </Show>
    )
  }

  return (
    <Show when={children().length > 0}>
      <box>
        <Line
          cells={[
            ["Subagents", color.base()],
            [running().length > 0 ? `  ${running().length} running` : "", color.muted()],
          ]}
        />
        <box marginTop={running().length > 0 ? 1 : 0}>
          <Show when={running().length > 0}>
            <box>
              <For each={running()}>{(id) => <Card id={id} />}</For>
            </box>
          </Show>
          <Show when={finished().length > 0}>
            <box>
              <For each={listed()}>{(id) => <Finished id={id} />}</For>
              <Show when={finished().length > listed().length}>
                <text fg={color.faint()}>{`   +${finished().length - listed().length} earlier`}</text>
              </Show>
            </box>
          </Show>
        </box>
      </box>
    </Show>
  )
}
