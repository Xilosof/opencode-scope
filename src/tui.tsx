/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { createEffect, createRoot, onCleanup } from "solid-js"
import { createApp, type App, type Feature } from "./app.ts"
import { activityStrip } from "./features/activity-strip.ts"
import { adaptiveLayout } from "./features/adaptive-layout.ts"
import { minimap } from "./features/minimap/index.ts"
import { extraPanels, panelBlocks } from "./features/panel/index.tsx"
import { smoothScroll } from "./features/smooth-scroll.ts"
import { workingTabs } from "./features/working-tabs.tsx"
import { iconSet } from "./lib/icons.ts"
import { createMouse } from "./lib/mouse.ts"
import { SettingsDialog } from "./settings-dialog.tsx"
import { step, type SettingKey } from "./settings.ts"

const ALWAYS = () => true

export default Plugin.define({
  id: "opencode-scope",
  setup(context) {
    const mouse = createMouse(context.renderer)
    const app = createApp(context, mouse)
    const is = (key: SettingKey) => () => app.get(key) === true
    // The panel features read their own settings, block by block.
    const features: [on: () => boolean, feature: Feature][] = [
      [is("strip"), activityStrip],
      [is("minimap"), minimap],
      [is("smoothScroll"), smoothScroll],
      [is("tabs"), workingTabs],
      [ALWAYS, panelBlocks],
      [ALWAYS, extraPanels],
      [is("adaptiveLayout"), adaptiveLayout],
    ]
    // Outside the root below: OpenCode finds its keymap through the owner that setup runs under.
    commands(app)
    const dispose = createRoot((dispose) => {
      // Switching a setting starts or stops its feature at once; onCleanup inside the feature undoes everything.
      for (const [on, feature] of features)
        createEffect(() => {
          if (!on()) return
          const stop = createRoot((stop) => {
            feature(app)
            return stop
          })
          onCleanup(stop)
        })
      return dispose
    })
    const welcome = setTimeout(() => void askForIcons(app), 1500)
    return () => {
      clearTimeout(welcome)
      dispose()
      mouse.dispose()
    }
  },
})

function commands(app: App) {
  const { ui, keymap } = app.context
  const cycle = (key: SettingKey, name: string) => () => {
    ui.dialog.clear()
    app.set(key, step(key, app.get(key), 1))
    // The store updates a moment later.
    setTimeout(() => ui.toast.show({ message: `${name}: ${app.label(key)}`, duration: 1500 }), 100)
  }
  keymap.layer(() => ({
    mode: "global",
    commands: [
      {
        id: "scope.settings",
        title: "Scope settings",
        group: "Scope",
        palette: true,
        slash: { name: "scope" },
        run() {
          ui.dialog.show(() => <SettingsDialog app={app} />)
          ui.dialog.set({ size: "large" })
        },
      },
      {
        id: "scope.minimap.style",
        title: "Minimap: next style",
        group: "Scope",
        palette: true,
        slash: { name: "minimap" },
        run: cycle("minimapStyle", "Minimap"),
      },
      {
        id: "scope.minimap.answers",
        title: "Minimap: next agent answers mode",
        group: "Scope",
        palette: true,
        slash: { name: "minimap-agent" },
        run: cycle("minimapAnswers", "Agent answers"),
      },
    ],
  }))
}

/** A plugin cannot tell which font the terminal uses, so ask once, on the first start. */
async function askForIcons(app: App) {
  const { ui, options } = app.context
  if (app.stored.icons !== undefined || options.icons !== undefined) return
  const { glyph } = iconSet("nerd")
  const icons = [glyph.shell, glyph.read, glyph.search, glyph.edit, glyph.web].join("   ")
  const answer = await ui.dialog.select({
    title: `Scope: do you see five icons here?   ${icons}`,
    options: [
      { title: "Yes, icons", value: "nerd", description: "a Nerd Font is active" },
      { title: "No, boxes or question marks", value: "plain", description: "use plain symbols" },
    ],
  })
  // Closing the question also answers it: plain symbols work everywhere, and /scope can change it.
  app.set("icons", answer ?? "plain")
  ui.toast.show({ message: "Scope is ready. Type /scope for settings." })
}
