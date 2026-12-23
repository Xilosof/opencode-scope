/** @jsxImportSource @opentui/solid */
// The settings menu: every setting on one screen, changed in place and applied at once.
import { createMemo, createSignal, For, Show } from "solid-js"
import type { App } from "./app.ts"
import { mix } from "./lib/color.ts"
import { fit, size } from "./lib/text.ts"
import { SETTINGS, step, type Setting, type SettingKey } from "./settings.ts"

const WIDTH = 88 // the "large" dialog
const INNER = WIDTH - 6 // padding, the scroll bar and a gap before it
const CHROME = 9 // rows of the dialog that are not the list

type Entry = Setting & { key: SettingKey }
const ENTRIES = SETTINGS as readonly Entry[]

export function SettingsDialog(props: { app: App }) {
  const { app } = props
  const { context } = app
  const theme = () => context.theme
  const accent = () => theme().text.feedback.info.base
  const [focus, setFocus] = createSignal(0)
  const current = () => ENTRIES[focus()]
  let list: any

  const enabled = (entry: Entry) => !entry.needs || app.get(entry.needs as SettingKey) === true
  const move = (by: number) => {
    setFocus((focus() + by + ENTRIES.length) % ENTRIES.length)
    // The first entry also brings its section title into view.
    if (focus() === 0) list?.scrollTo(0)
    else list?.scrollChildIntoView(`scope-${current().key}`, { inset: 1 })
  }
  const change = (direction: 1 | -1, entry = current()) => {
    if (enabled(entry)) app.set(entry.key, step(entry.key, app.get(entry.key), direction))
  }

  const command = (bind: string, title: string, run: () => void) => ({ bind, title, group: "Scope", run })
  context.keymap.layer(() => ({
    mode: "modal",
    priority: 1,
    commands: [
      command("up,k", "Previous setting", () => move(-1)),
      command("down,j", "Next setting", () => move(1)),
      command("right,l,return,space", "Next value", () => change(1)),
      command("left,h", "Previous value", () => change(-1)),
      command("r", "Reset all settings", app.reset),
    ],
  }))

  const height = createMemo(() => {
    const sections = new Set(ENTRIES.map((entry) => entry.section)).size
    const rows = ENTRIES.length + sections * 2 - 1
    // OpenCode places a dialog a quarter of the way down.
    return Math.max(4, Math.min(rows, Math.floor(app.renderer.terminalHeight * 0.75) - CHROME))
  })

  function Row(row: { entry: Entry; index: number }) {
    const { entry } = row
    const focused = () => focus() === row.index
    const on = () => app.get(entry.key) !== false
    const value = () => app.label(entry.key)
    const back = () => (focused() ? mix(theme().background.raised.max, accent(), 0.12) : undefined)
    const color = () => (!enabled(entry) ? theme().text.faint : focused() ? theme().text.base : theme().text.muted)
    const marker = () => (typeof entry.default === "boolean" ? (on() ? "● " : "○ ") : "")
    const right = () => (focused() && enabled(entry) ? `‹ ${marker()}${value()} ›` : `${marker()}${value()}  `)
    return (
      <box
        id={`scope-${entry.key}`}
        width={INNER}
        flexDirection="row"
        backgroundColor={back()}
        onMouseMove={() => setFocus(row.index)}
        onMouseUp={() => {
          setFocus(row.index)
          change(1)
        }}
      >
        <text wrapMode="none" fg={color()}>
          {fit(`${entry.needs ? "    " : "  "}${entry.title}`, INNER - size(right()))}
        </text>
        <text wrapMode="none" fg={enabled(entry) && on() ? accent() : theme().text.faint}>
          {right()}
        </text>
      </box>
    )
  }

  return (
    <box paddingLeft={2} paddingRight={2} paddingBottom={1}>
      <box flexDirection="row" justifyContent="space-between" paddingBottom={1}>
        <text fg={theme().text.base}>
          <b>Scope settings</b>
        </text>
        <text fg={theme().text.muted} onMouseUp={() => context.ui.dialog.clear()}>
          esc
        </text>
      </box>
      <scrollbox ref={(node: any) => (list = node)} height={height()} horizontalScrollbarOptions={{ visible: false }}>
        <For each={ENTRIES}>
          {(entry, index) => (
            <>
              <Show when={entry.section !== ENTRIES[index() - 1]?.section}>
                <text marginTop={index() === 0 ? 0 : 1} fg={theme().text.faint}>
                  {entry.section}
                </text>
              </Show>
              <Row entry={entry} index={index()} />
            </>
          )}
        </For>
      </scrollbox>
      <box height={3} paddingTop={1}>
        <text fg={theme().text.muted} wrapMode="word">
          {current().description}
        </text>
      </box>
      <text wrapMode="none" fg={theme().text.faint}>
        {"↑↓ move   ←→ change   r reset all"}
      </text>
    </box>
  )
}
