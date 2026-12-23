// Two layouts and nothing in between. Wide: tabs in a column on the left, side panel on the right. Narrow: tabs on
// top, no side panel. OpenCode switches each side at its own width, which leaves sizes where only one is visible.
//
// OpenCode reads both choices from cli.json and reloads it on change, and plugins have no other way to set them.
// The width decides, not what is on screen: otherwise the two sides would keep toggling each other.
//
// All windows share cli.json, so each writes only when its own width class changes. Enforcing it all the time would
// make a wide and a narrow window overwrite each other forever.
import { readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"
import { onCleanup } from "solid-js"
import type { Feature } from "../app.ts"

// OpenCode shows its side panel when more than 120 columns remain beside 42-column tabs.
const WIDE_FROM = 42 + 120 + 1
const SETTLE_MS = 300

export const adaptiveLayout: Feature = (app) => {
  const { context, renderer } = app
  const file = path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config"), "opencode", "cli.json")
  let pending: { wide: boolean; since: number } | undefined
  let applied: boolean | undefined

  const apply = (wide: boolean) => {
    const config = JSON.parse(readFileSync(file, "utf8"))
    const layout = wide ? "vertical" : "horizontal"
    const sidebar = wide ? "auto" : "hide"
    if (config.tabs?.layout === layout && config.session?.sidebar === sidebar) return
    config.tabs = { ...config.tabs, layout }
    config.session = { ...config.session, sidebar }
    writeFileSync(file, JSON.stringify(config, null, 2) + "\n")
  }

  const check = app.guard("adaptive layout", () => {
    // An open plugin panel takes the right side, so the left one belongs there too.
    const wide = renderer.terminalWidth >= WIDE_FROM || context.ui.panel.current() !== undefined
    if (pending?.wide !== wide) pending = { wide, since: Date.now() }
    else if (applied !== wide && Date.now() - pending.since >= SETTLE_MS) {
      apply(wide)
      applied = wide
    }
  })
  const timer = setInterval(check, 100)
  onCleanup(() => clearInterval(timer))
}
