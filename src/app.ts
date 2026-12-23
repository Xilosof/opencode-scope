// What every feature gets: OpenCode's plugin context, live settings and a safe way to hook into rendering.
import type { Plugin } from "@opencode/plugin/tui"
import { onCleanup } from "solid-js"
import { iconSet } from "./lib/icons.ts"
import type { Mouse } from "./lib/mouse.ts"
import { clipBuffer, findOverlays, type Buffer, type Overlays } from "./lib/screen.ts"
import { labelOf, resolve, type Choice, type SettingKey, type SettingValue, type Stored } from "./settings.ts"

export type Context = Plugin.Context
export type App = ReturnType<typeof createApp>
/** Runs inside a reactive owner that lives as long as the feature is on: clean up with onCleanup. */
export type Feature = (app: App) => void

const GIVE_UP_AFTER = 30

export function createApp(context: Context, mouse: Mouse) {
  const renderer = context.renderer as any
  const [stored, save] = context.storage.store<Stored>("settings", { initial: {} })
  const get = <Key extends SettingKey>(key: Key): SettingValue<Key> => resolve(key, stored, context.options)

  /** Reports a failing feature once, and stops calling it when it keeps failing: a new OpenCode may have moved things. */
  const guard = <Args extends unknown[]>(name: string, run: (...args: Args) => void) => {
    let failures = 0
    return (...args: Args) => {
      if (failures >= GIVE_UP_AFTER) return
      try {
        run(...args)
        failures = 0
      } catch (error) {
        if (++failures !== GIVE_UP_AFTER) return
        const reason = error instanceof Error ? error.message : String(error)
        context.ui.toast.show({ variant: "warning", message: `Scope turned off the ${name}: ${reason}` })
      }
    }
  }

  return {
    context,
    renderer,
    mouse,
    guard,
    stored,
    get,
    /** Reactive when read in a Solid computation. */
    icons: () => iconSet(get("icons")),
    animate: () => get("animations"),
    label: (key: SettingKey) => labelOf(key, get(key)),
    set(key: SettingKey, value: Choice["value"]) {
      save((draft) => void (draft[key] = value)).catch((error) =>
        context.ui.toast.show({ variant: "error", message: `Scope could not save the setting: ${String(error)}` }),
      )
    },
    reset() {
      save((draft) => {
        for (const key of Object.keys(draft)) delete draft[key as SettingKey]
      }).catch(() => {})
    },

    /** Runs before each frame is laid out. */
    onFrame(name: string, run: () => void) {
      const guarded = guard(name, run)
      const callback = async () => guarded()
      renderer.setFrameCallback(callback)
      onCleanup(() => renderer.removeFrameCallback(callback))
    },
    /** Runs on each finished frame, with a buffer that keeps off dialogs and popups. */
    onPaint(name: string, run: (buffer: Buffer, overlays: Overlays) => void) {
      const guarded = guard(name, (frame: any) => {
        const overlays = findOverlays(renderer)
        run(clipBuffer(frame, overlays), overlays)
      })
      renderer.addPostProcessFn(guarded)
      onCleanup(() => renderer.removePostProcessFn(guarded))
    },
    /** Keeps frames coming while `live(true)`; OpenTUI otherwise draws only when something changes. */
    liveSwitch() {
      let on = false
      const live = (value: boolean) => {
        if (on === value) return
        on = value
        if (value) renderer.requestLive()
        else renderer.dropLive()
      }
      onCleanup(() => live(false))
      return live
    },
  }
}
